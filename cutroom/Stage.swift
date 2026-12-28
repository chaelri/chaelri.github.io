// The preview. Each rebuilt timeline loads in a layer underneath and is only
// brought up once its first frame is ready, so an edit never flashes black.

import AppKit
import AVFoundation
import CoreImage

@MainActor final class StageView: NSView {
    weak var editor: Editor?

    private final class Deck {
        let player: AVPlayer
        let layer: AVPlayerLayer
        let video: AVVideoComposition
        var watch: [NSKeyValueObservation] = []
        var seeked = false
        init(_ b: Built, mix: AVAudioMix) {
            let item = AVPlayerItem(asset: b.composition)
            item.videoComposition = b.video
            item.audioMix = mix
            video = b.video
            player = AVPlayer(playerItem: item)
            player.automaticallyWaitsToMinimizeStalling = false
            layer = AVPlayerLayer(player: player)
            layer.videoGravity = .resizeAspect
        }
    }

    private var deck: Deck?
    private var next: Deck?
    private let still = CALayer()
    private var size = CGSize(width: 16, height: 9)
    private var timer: Timer?
    private var stale = false
    private var seeking = false
    private var wanted: Double?
    private var wantPlay = false
    private var peekBusy = false
    private var peekNext: (Clip, Asset, Double)?

    override init(frame: NSRect) {
        super.init(frame: frame)
        wantsLayer = true
        layer?.backgroundColor = Look.stage.cgColor
        still.isHidden = true
        still.contentsGravity = .resizeAspect
        still.zPosition = 10
        layer?.addSublayer(still)
        let t = Timer(timeInterval: 1.0 / 60, repeats: true) { [weak self] _ in MainActor.assumeIsolated { self?.tick() } }
        RunLoop.main.add(t, forMode: .common)
        timer = t
    }
    required init?(coder: NSCoder) { fatalError() }
    override var isFlipped: Bool { true }
    override var mouseDownCanMoveWindow: Bool { false }
    override func acceptsFirstMouse(for event: NSEvent?) -> Bool { true }

    var canvas: CGRect {
        let room = bounds.insetBy(dx: 16, dy: 16)
        guard room.width > 0, room.height > 0 else { return .zero }
        let k = min(room.width / size.width, room.height / size.height)
        let w = (size.width * k).rounded(), h = (size.height * k).rounded()
        return CGRect(x: ((bounds.width - w) / 2).rounded(), y: ((bounds.height - h) / 2).rounded(), width: w, height: h)
    }
    override func layout() {
        super.layout()
        CATransaction.begin()
        CATransaction.setDisableActions(true)
        for l in [deck?.layer, next?.layer, still] as [CALayer?] { l?.frame = canvas }
        CATransaction.commit()
        window?.invalidateCursorRects(for: self)
    }

    // MARK: decks

    func show(_ b: Built, mix: AVAudioMix, at t: Double, play: Bool) {
        drop(next)
        let d = Deck(b, mix: mix)
        next = d
        wantPlay = play
        d.layer.frame = canvas
        d.layer.zPosition = -1
        layer?.addSublayer(d.layer)
        d.watch.append(d.player.currentItem!.observe(\.status, options: [.initial, .new]) { [weak self, weak d] item, _ in
            guard item.status != .unknown else { return }
            DispatchQueue.main.async {
                guard let self, let d, self.next === d, !d.seeked else { return }
                if item.status == .failed {
                    self.editor?.say("Preview failed: \(item.error?.localizedDescription ?? "unknown")")
                    return
                }
                d.seeked = true
                let start = self.wanted ?? t
                self.wanted = nil
                d.player.seek(to: Engine.time(start), toleranceBefore: .zero, toleranceAfter: .zero) { _ in
                    DispatchQueue.main.async {
                        if d.layer.isReadyForDisplay { self.promote(d) }
                        else {
                            d.watch.append(d.layer.observe(\.isReadyForDisplay) { [weak self] _, _ in DispatchQueue.main.async { self?.promote(d) } })
                            DispatchQueue.main.asyncAfter(deadline: .now() + 1) { self.promote(d) }
                        }
                    }
                }
            }
        })
        size = b.video.renderSize
    }

    private func promote(_ d: Deck) {
        guard next === d else { return }
        let old = deck
        next = nil
        deck = d
        d.watch = []
        CATransaction.begin()
        CATransaction.setDisableActions(true)
        d.layer.zPosition = 0
        d.layer.frame = canvas
        still.isHidden = true
        CATransaction.commit()
        peekNext = nil
        seeking = false
        drop(old)
        if let w = wanted {
            wanted = nil
            seek(w)
        }
        if wantPlay { d.player.play() }
        window?.invalidateCursorRects(for: self)
    }

    private func drop(_ d: Deck?) {
        d?.watch = []
        d?.player.pause()
        d?.player.replaceCurrentItem(with: nil)
        d?.layer.removeFromSuperlayer()
    }
    func clear() {
        drop(deck)
        drop(next)
        deck = nil
        next = nil
        wanted = nil
        seeking = false
        still.isHidden = true
    }

    // MARK: transport

    func play() {
        wantPlay = true
        deck?.player.play()
    }
    func pause() {
        wantPlay = false
        deck?.player.pause()
    }
    func setMix(_ m: AVAudioMix) { (next ?? deck)?.player.currentItem?.audioMix = m }
    func refresh() { stale = true }

    /// One seek in flight at a time, always chasing the latest request. Scrubbing stays live on 4K.
    func seek(_ t: Double) {
        guard next == nil, let deck, !seeking else { wanted = t; return }
        seeking = true
        deck.player.seek(to: Engine.time(t), toleranceBefore: .zero, toleranceAfter: .zero) { [weak self] _ in
            DispatchQueue.main.async {
                guard let self, self.deck === deck else { return }
                self.seeking = false
                if let w = self.wanted {
                    self.wanted = nil
                    self.seek(w)
                }
            }
        }
    }

    private func tick() {
        guard let deck else { return }
        if stale {
            stale = false
            // Handing the same composition back makes a paused player draw the frame again.
            if deck.player.rate == 0 { deck.player.currentItem?.videoComposition = deck.video.mutableCopy() as? AVVideoComposition }
        }
        if editor?.playing == true, next == nil, !seeking, deck.player.rate != 0 { editor?.played(to: deck.player.currentTime().seconds) }
    }

    /// Shows the exact frame a trim handle is resting on.
    func peek(_ clip: Clip, asset: Asset, at t: Double) {
        guard !asset.still else { return }
        guard !peekBusy else { peekNext = (clip, asset, t); return }
        peekBusy = true
        let out = CGSize(width: (size.width / 2).rounded(), height: (size.height / 2).rounded()), fill = editor?.project?.fill ?? false
        Task {
            let cg = await Task.detached(priority: .userInitiated) { () -> CGImage? in
                guard let s = await Sources.shared.get(asset.path) else { return nil }
                let g = AVAssetImageGenerator(asset: s.asset)
                g.appliesPreferredTrackTransform = true
                g.maximumSize = CGSize(width: 1280, height: 1280)
                g.requestedTimeToleranceBefore = CMTime(value: 1, timescale: 30)
                g.requestedTimeToleranceAfter = CMTime(value: 1, timescale: 30)
                guard let img = try? await g.image(at: Engine.time(t)).image else { return nil }
                return Frame.context.createCGImage(Frame.render(CIImage(cgImage: img), clip: clip, at: t, out: out, fill: fill), from: CGRect(origin: .zero, size: out))
            }.value
            peekBusy = false
            if let cg, editor?.timeline.trimming == true {
                CATransaction.begin()
                CATransaction.setDisableActions(true)
                still.contents = cg
                still.isHidden = false
                CATransaction.commit()
            }
            if let n = peekNext {
                peekNext = nil
                if editor?.timeline.trimming == true { peek(n.0, asset: n.1, at: n.2) }
            }
        }
    }

    // MARK: reframing by hand

    /// How far the picture can slide, in points. Zero means it already fits.
    private func slack(_ i: Int) -> CGSize {
        guard let e = editor, let p = e.project, let a = e.assets[p.clips[i].asset], a.w > 0 else { return .zero }
        let f = p.clips[i].framing(at: e.sourceTime(i)), src = CGSize(width: a.w, height: a.h)
        let (win, dest) = Frame.layout(src: src, out: size, fill: p.fill, scale: f.scale, x: f.x, y: f.y)
        guard win.width > 0 else { return .zero }
        let k = dest.width / win.width * canvas.width / size.width
        return CGSize(width: (src.width - win.width) * k, height: (src.height - win.height) * k)
    }
    private var pan: (i: Int, from: CGPoint, x: Double, y: Double, room: CGSize)?

    override func resetCursorRects() {
        guard let e = editor, let i = e.index(at: e.time) else { return }
        let s = slack(i)
        if s.width >= 1 || s.height >= 1 { addCursorRect(canvas, cursor: .openHand) }
    }
    override func mouseDown(with ev: NSEvent) {
        window?.makeFirstResponder(nil)
        let at = convert(ev.locationInWindow, from: nil)
        guard let e = editor, canvas.contains(at), let i = e.index(at: e.time) else { return }
        e.pause()
        e.selection = [e.clips[i].id]
        let f = e.clips[i].framing(at: e.sourceTime(i))
        pan = (i, at, f.x, f.y, slack(i))
        window?.invalidateCursorRects(for: self)
    }
    override func mouseDragged(with ev: NSEvent) {
        guard let e = editor, let p = pan, p.room.width >= 1 || p.room.height >= 1 else { return }
        let at = convert(ev.locationInWindow, from: nil)
        NSCursor.closedHand.set()
        // The picture follows the hand, so the window over it moves the other way.
        e.reframe(p.i, gesture: "pan", x: p.room.width >= 1 ? p.x - (at.x - p.from.x) / p.room.width : nil,
                  y: p.room.height >= 1 ? p.y - (at.y - p.from.y) / p.room.height : nil)
    }
    override func mouseUp(with ev: NSEvent) {
        pan = nil
        editor?.endGesture()
        window?.invalidateCursorRects(for: self)
    }
    override func magnify(with ev: NSEvent) {
        guard let e = editor, let i = e.index(at: e.time) else { return }
        if ev.phase == .began { e.pause(); e.selection = [e.clips[i].id] }
        e.reframe(i, gesture: "pinch", scale: e.clips[i].framing(at: e.sourceTime(i)).scale * (1 + ev.magnification))
        if ev.phase == .ended || ev.phase == .cancelled { e.endGesture() }
    }
}
