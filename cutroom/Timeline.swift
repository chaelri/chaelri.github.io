// The timeline. One view the size of the window that draws only the clips you can
// see, so 600 clips scroll as smoothly as six. The playhead is its own layer.

import AppKit

enum Look {
    static func hex(_ v: Int) -> NSColor {
        NSColor(srgbRed: CGFloat(v >> 16 & 255) / 255, green: CGFloat(v >> 8 & 255) / 255, blue: CGFloat(v & 255) / 255, alpha: 1)
    }
    static let paper = hex(0x1B1917), stage = hex(0x141210), shape = hex(0x2A2622), raised = hex(0x38332E)
    static let ink = hex(0xF3EEE6), muted = hex(0xB5AB9E), accent = hex(0xFFA24B)
    static let sound = hex(0x23413D), wave = hex(0x7CC4B8), bad = hex(0x5A2A22)
}

@MainActor final class TimelineView: NSView {
    weak var editor: Editor?
    private(set) var trimming = false

    private var pps = 40.0            // points per second, the zoom
    private var scroll = 0.0
    private let head = CALayer()
    private let rulerH = 28.0, barH = 16.0, pad = 16.0
    private enum Grab {
        case none, scrub
        case bar(offset: Double)
        case trim(i: Int, head: Bool, from: Double, x: Double, scroll: Double)
        case clip(i: Int, x: Double, moved: Bool, collapse: Bool)
    }
    private var grab = Grab.none
    private var dragX = 0.0
    private var needsFit = false

    override init(frame: NSRect) {
        super.init(frame: frame)
        wantsLayer = true
        layerContentsRedrawPolicy = .onSetNeedsDisplay
        head.backgroundColor = Look.accent.cgColor
        head.cornerRadius = 1
        let knob = CAShapeLayer()
        knob.path = CGPath(roundedRect: CGRect(x: -6, y: 4, width: 14, height: 16), cornerWidth: 5, cornerHeight: 5, transform: nil)
        knob.fillColor = Look.accent.cgColor
        head.addSublayer(knob)
        layer?.addSublayer(head)
    }
    required init?(coder: NSCoder) { fatalError() }
    override var isFlipped: Bool { true }
    override var isOpaque: Bool { true }
    override var mouseDownCanMoveWindow: Bool { false }
    override func acceptsFirstMouse(for event: NSEvent?) -> Bool { true }

    private var span: Double { max(1, bounds.width - pad * 2) }
    private var track: CGRect { CGRect(x: 0, y: rulerH + 4, width: bounds.width, height: max(20, bounds.height - rulerH - barH - 12)) }
    private func x(_ t: Double) -> Double { pad + t * pps - scroll }
    private func t(_ x: Double) -> Double { (x - pad + scroll) / pps }
    private var minZoom: Double { min(40, span / max(1, editor?.total ?? 1)) }

    override func setFrameSize(_ s: NSSize) {
        let first = bounds.width < 50
        super.setFrameSize(s)
        if needsFit || first { fit() } else { settle() }
    }

    // MARK: zoom and scroll

    func fitSoon() {
        needsFit = true
        fit()
    }
    func fit() {
        guard bounds.width > 50 else { return }
        needsFit = false
        pps = min(200, span / max(0.5, editor?.total ?? 1))
        scroll = 0
        settle()
    }
    func zoom(_ k: Double, at px: Double? = nil) {
        let head = x(editor?.time ?? 0)
        let anchor = px ?? (head > 0 && head < bounds.width ? head : bounds.midX)
        let keep = t(anchor)
        pps = max(minZoom, min(600, pps * k))
        scroll = keep * pps - anchor + pad
        settle()
    }
    private func settle() {
        pps = max(minZoom, pps)
        scroll = max(0, min(scroll, (editor?.total ?? 0) * pps - span))
        if scroll < 0 { scroll = 0 }
        needsDisplay = true
        playheadMoved(follow: false)
    }
    override func scrollWheel(with e: NSEvent) {
        let k = e.hasPreciseScrollingDeltas ? 1.0 : 12
        if e.modifierFlags.contains(.command) {
            zoom(exp(e.scrollingDeltaY * k * 0.01), at: convert(e.locationInWindow, from: nil).x)
        } else {
            let d = abs(e.scrollingDeltaX) > abs(e.scrollingDeltaY) ? e.scrollingDeltaX : e.scrollingDeltaY
            scroll -= d * k
            settle()
        }
    }
    override func magnify(with e: NSEvent) { zoom(1 + e.magnification, at: convert(e.locationInWindow, from: nil).x) }

    func playheadMoved(follow: Bool) {
        guard let e = editor else { return }
        if follow, !trimming {
            let px = x(e.time)
            if px < 8 || px > bounds.width - 8 {
                scroll = max(0, min(e.time * pps - span * (e.playing ? 0.1 : 0.5), max(0, e.total * pps - span)))
                needsDisplay = true
            }
        }
        CATransaction.begin()
        CATransaction.setDisableActions(true)
        head.isHidden = e.clips.isEmpty || trimming
        head.frame = CGRect(x: x(e.time) - 1, y: 4, width: 2, height: max(0, track.maxY - 4))
        CATransaction.commit()
    }

    // MARK: drawing

    private func text(_ s: String, _ p: CGPoint, _ color: NSColor, bold: Bool = false, width: Double = 400) {
        let style = NSMutableParagraphStyle()
        style.lineBreakMode = .byTruncatingTail
        (s as NSString).draw(with: CGRect(x: p.x, y: p.y, width: width, height: 16), options: [.usesLineFragmentOrigin, .truncatesLastVisibleLine], attributes: [
            .font: bold ? NSFont.systemFont(ofSize: 12, weight: .semibold) : .monospacedDigitSystemFont(ofSize: 12, weight: .regular),
            .foregroundColor: color, .paragraphStyle: style])
    }

    override func draw(_ dirty: NSRect) {
        guard let g = NSGraphicsContext.current?.cgContext else { return }
        g.setFillColor(Look.shape.cgColor)
        g.fill(bounds)
        guard let e = editor, !e.clips.isEmpty else { return }
        drawRuler(g, e.total)

        let from = max(0, t(0)), to = t(bounds.width)
        var i = e.index(at: from) ?? 0
        while i < e.clips.count, e.starts[i] < to {
            drawClip(g, e, i, at: x(e.starts[i]), ghost: false)
            i += 1
        }
        if case .clip(let i, let x0, true, _) = grab, e.clips.indices.contains(i) {
            let slot = dropSlot(dragX)
            let mark = x(slot < e.starts.count ? e.starts[slot] : e.total)
            g.setFillColor(Look.accent.cgColor)
            g.fill(CGRect(x: mark - 2, y: track.minY - 2, width: 4, height: track.height + 4))
            g.saveGState()
            g.setAlpha(0.7)
            drawClip(g, e, i, at: x(e.starts[i]) + dragX - x0, ghost: true)
            g.restoreGState()
        }
        let bar = barRect
        if bar.width < span - 1 {
            g.setFillColor(Look.raised.cgColor)
            g.addPath(CGPath(roundedRect: bar, cornerWidth: 4, cornerHeight: 4, transform: nil))
            g.fillPath()
        }
    }

    private var barRect: CGRect {
        let all = max(span, (editor?.total ?? 0) * pps)
        let w = max(40, span * span / all)
        let at = all > span ? min(1, scroll / (all - span)) : 0
        return CGRect(x: pad + (span - w) * at, y: bounds.height - 12, width: w, height: 8)
    }

    private func drawRuler(_ g: CGContext, _ total: Double) {
        let steps = [0.5, 1, 2, 5, 10, 15, 30, 60, 120, 300, 600, 1800]
        let step = steps.first { $0 * pps >= 90 } ?? 3600
        var tick = max(0, (t(0) / step).rounded(.down) * step)
        while tick <= total + 0.001, x(tick) < bounds.width {
            g.setFillColor(Look.raised.cgColor)
            g.fill(CGRect(x: x(tick), y: rulerH - 8, width: 1, height: 8))
            text(clock(tick) + (step < 1 && tick != tick.rounded() ? ".5" : ""), CGPoint(x: x(tick) + 12, y: 8), Look.muted)
            tick += step
        }
    }

    private func drawClip(_ g: CGContext, _ e: Editor, _ i: Int, at left: Double, ghost: Bool) {
        let c = e.clips[i]
        guard let a = e.assets[c.asset] else { return }
        let w = max(1, c.length * pps - (c.length * pps > 6 ? 2 : 0.5))
        let r = CGRect(x: left, y: track.minY, width: w, height: track.height)
        let on = e.selection.contains(c.id), gone = e.missing.contains(a.id)
        let radius = min(8, w / 3)
        let shape = CGPath(roundedRect: r, cornerWidth: radius, cornerHeight: min(radius, r.height / 2), transform: nil)
        g.saveGState()
        g.addPath(shape)
        g.clip()
        g.setFillColor((gone ? Look.bad : Look.raised).cgColor)
        g.fill(r)

        let film = CGRect(x: r.minX, y: r.minY, width: r.width, height: a.still ? r.height : (r.height * 0.66).rounded())
        if !gone, w >= 4 { drawFilm(g, a, c, film) }
        if !a.still {
            let snd = CGRect(x: r.minX, y: film.maxY, width: r.width, height: r.maxY - film.maxY)
            g.setFillColor(Look.sound.cgColor)
            g.fill(snd)
            if !gone, w >= 6 { drawWave(g, a, c, snd) }
        }
        if w > 72 {
            let edge = max(r.minX, 0), room = r.maxX - edge - 16
            if room > 48 {
                var label = gone ? "Missing: \(a.name)" : a.name
                let zoom = c.framing(at: c.start).scale
                if zoom > 1.001 { label += String(format: "  %.1f×", zoom) }
                if c.speed != 1 { label += String(format: "  %.3g× speed", c.speed) }
                if c.mute { label += "  muted" }
                let need = min(room, (label as NSString).size(withAttributes: [.font: NSFont.systemFont(ofSize: 12, weight: .semibold)]).width + 2)
                g.setFillColor(Look.stage.withAlphaComponent(0.78).cgColor)
                g.addPath(CGPath(roundedRect: CGRect(x: edge + 4, y: r.minY + 4, width: need + 8, height: 20), cornerWidth: 5, cornerHeight: 5, transform: nil))
                g.fillPath()
                text(label, CGPoint(x: edge + 8, y: r.minY + 6), Look.ink, bold: true, width: need)
            }
        }
        for k in c.keys where k.t >= c.start && k.t <= c.end {
            let p = CGPoint(x: left + c.local(k.t) * pps, y: r.maxY - 10)
            g.move(to: CGPoint(x: p.x, y: p.y - 6))
            g.addLine(to: CGPoint(x: p.x + 6, y: p.y))
            g.addLine(to: CGPoint(x: p.x, y: p.y + 6))
            g.addLine(to: CGPoint(x: p.x - 6, y: p.y))
            g.closePath()
            g.setFillColor(Look.accent.cgColor)
            g.fillPath()
        }
        g.restoreGState()
        if on {
            g.addPath(CGPath(roundedRect: r.insetBy(dx: min(1, w / 4), dy: 1), cornerWidth: max(0, radius - 1), cornerHeight: max(0, radius - 1), transform: nil))
            g.setStrokeColor(Look.accent.cgColor)
            g.setLineWidth(w > 8 ? 2.5 : 1)
            g.strokePath()
        }
    }

    /// Frames sit on a fixed grid in source time, so trimming slides over them instead of reloading.
    private func drawFilm(_ g: CGContext, _ a: Asset, _ c: Clip, _ r: CGRect) {
        let shape = a.w > 0 && a.h > 0 ? a.w / a.h : 16.0 / 9
        let want = max(36, r.height * shape)
        if a.still {
            guard let img = Thumbs.shared.get(a, time: 0, slack: 0) else { return }
            var px = r.minX + max(0, ((-r.minX) / want).rounded(.down)) * want
            while px < min(r.maxX, bounds.width) {
                cover(g, img, CGRect(x: px, y: r.minY, width: want, height: r.height))
                px += want
            }
            return
        }
        let pps = self.pps / c.speed       // points per source second
        let step = pow(2, (log2(want / pps)).rounded(.up))
        var k = ((c.start + max(0, -r.minX) / pps) / step).rounded(.down)
        while true {
            let left = r.minX + (k * step - c.start) * pps
            if left >= min(r.maxX, bounds.width) { break }
            let cell = CGRect(x: left, y: r.minY, width: step * pps, height: r.height)
            if let img = Thumbs.shared.get(a, time: k * step, slack: step / 2) { cover(g, img, cell) }
            k += 1
        }
    }
    private func cover(_ g: CGContext, _ img: CGImage, _ r: CGRect) {
        let k = max(r.width / Double(img.width), r.height / Double(img.height))
        let w = Double(img.width) * k, h = Double(img.height) * k
        g.saveGState()
        g.clip(to: r)
        g.translateBy(x: r.midX - w / 2, y: r.midY + h / 2)
        g.scaleBy(x: 1, y: -1)
        g.interpolationQuality = .low
        g.draw(img, in: CGRect(x: 0, y: 0, width: w, height: h))
        g.restoreGState()
    }

    private func drawWave(_ g: CGContext, _ a: Asset, _ c: Clip, _ r: CGRect) {
        guard let peaks = Waves.shared.get(a), !peaks.isEmpty else { return }
        let level = c.mute ? 0 : c.volume
        g.setFillColor(Look.wave.withAlphaComponent(c.mute ? 0.3 : 1).cgColor)
        let stride = 3.0
        var px = max(0, r.minX.rounded(.up)), bars: [CGRect] = []
        let stop = min(r.maxX, bounds.width)
        while px < stop {
            let t0 = c.source((px - r.minX) / pps)
            let lo = Int(t0 * Waves.rate), hi = max(lo + 1, Int((t0 + stride / pps * c.speed) * Waves.rate))
            var p = 0
            if lo < peaks.count { for v in peaks[lo..<min(hi, peaks.count)] { p = max(p, Int(v)) } }
            let h = max(1, Double(p) / 255 * (r.height - 6) * max(level, c.mute ? 0.4 : 0.05))
            bars.append(CGRect(x: px, y: r.maxY - h - 2, width: 2, height: h))
            px += stride
        }
        g.fill(bars)
    }

    // MARK: mouse

    private func edge(at p: CGPoint) -> (i: Int, head: Bool)? {
        guard let e = editor, !e.clips.isEmpty, track.contains(p), t(p.x) <= e.total + 8 / pps, let i = e.index(at: max(0, t(p.x))) else { return nil }
        let left = x(e.starts[i]), right = left + e.clips[i].length * pps
        guard right - left > 14 else { return nil }
        let reach = min(8, (right - left) / 4)
        if p.x > right - reach { return (i, false) }
        if p.x < left + reach { return (i, true) }
        return nil
    }
    private func dropSlot(_ px: Double) -> Int {
        guard let e = editor else { return 0 }
        let at = t(px)
        guard let i = e.index(at: max(0, at)) else { return 0 }
        return at > e.starts[i] + e.clips[i].length / 2 ? i + 1 : i
    }

    override func updateTrackingAreas() {
        super.updateTrackingAreas()
        trackingAreas.forEach(removeTrackingArea)
        addTrackingArea(NSTrackingArea(rect: .zero, options: [.mouseMoved, .cursorUpdate, .activeInKeyWindow, .inVisibleRect], owner: self))
    }
    override func cursorUpdate(with e: NSEvent) { mouseMoved(with: e) }
    override func mouseMoved(with e: NSEvent) {
        (edge(at: convert(e.locationInWindow, from: nil)) != nil ? NSCursor.resizeLeftRight : .arrow).set()
    }

    override func mouseDown(with ev: NSEvent) {
        guard let e = editor, !e.clips.isEmpty else { return }
        window?.makeFirstResponder(nil)
        let p = convert(ev.locationInWindow, from: nil)
        dragX = p.x
        if p.y > bounds.height - barH {
            let b = barRect
            if !b.contains(CGPoint(x: p.x, y: b.midY)) { scrollBar(to: p.x - b.width / 2) }
            grab = .bar(offset: p.x - barRect.minX)
        } else if p.y < rulerH || t(p.x) > e.total + 8 / pps || t(p.x) < 0 {
            e.pause()
            grab = .scrub
            e.seek(t(p.x))
        } else if let hit = edge(at: p) {
            e.pause()
            let c = e.clips[hit.i]
            e.selection = [c.id]
            trimming = true
            grab = .trim(i: hit.i, head: hit.head, from: hit.head ? c.start : c.end, x: p.x, scroll: scroll)
            playheadMoved(follow: false)
        } else if let i = e.index(at: t(p.x)) {
            let id = e.clips[i].id
            var collapse = false
            if ev.modifierFlags.contains(.command) { e.selection.formSymmetricDifference([id]) }
            else if ev.modifierFlags.contains(.shift), let a = e.clips.firstIndex(where: { e.selection.contains($0.id) }) {
                e.selection = Set(e.clips[min(a, i)...max(a, i)].map(\.id))
            } else if e.selection.contains(id) { collapse = true }
            else { e.selection = [id] }
            grab = .clip(i: i, x: p.x, moved: false, collapse: collapse)
        }
        needsDisplay = true
    }

    override func mouseDragged(with ev: NSEvent) {
        guard let e = editor else { return }
        let p = convert(ev.locationInWindow, from: nil)
        dragX = p.x
        switch grab {
        case .none: return
        case .scrub:
            pushEdges(p.x)
            e.seek(t(p.x))
        case .bar(let off): scrollBar(to: p.x - off)
        case .trim(let i, let isHead, let from, let x0, let s0):
            e.trim(i, head: isHead, to: from + (p.x - x0) / pps * e.clips[i].speed)
            // Everything after the cut moves, so keep the handle under the pointer instead.
            if isHead { scroll = s0 - (e.clips[i].start - from) / e.clips[i].speed * pps }
        case .clip(let i, let x0, let moved, _):
            guard moved || abs(p.x - x0) > 5 else { return }
            e.pause()
            NSCursor.closedHand.set()
            pushEdges(p.x)
            grab = .clip(i: i, x: x0, moved: true, collapse: false)
        }
        needsDisplay = true
    }

    override func mouseUp(with ev: NSEvent) {
        guard let e = editor else { return }
        let was = grab
        grab = .none
        switch was {
        case .trim(let i, let isHead, _, _, _):
            trimming = false
            e.endTrim(i, head: isHead)
            settle()
        case .clip(let i, _, true, _):
            NSCursor.arrow.set()
            e.move(e.selection.union([e.clips[i].id]), to: dropSlot(dragX))
        case .clip(let i, _, false, let collapse):
            if collapse { e.selection = [e.clips[i].id] }
            if ev.modifierFlags.intersection([.command, .shift]).isEmpty { e.seek(t(dragX), select: false) }
        default: break
        }
        needsDisplay = true
    }

    private func pushEdges(_ px: Double) {
        if px < 24 { scroll -= 16 } else if px > bounds.width - 24 { scroll += 16 } else { return }
        settle()
    }
    private func scrollBar(to left: Double) {
        let room = span - barRect.width
        guard room > 0, let e = editor else { return }
        scroll = (left - pad) / room * (e.total * pps - span)
        settle()
    }
}
