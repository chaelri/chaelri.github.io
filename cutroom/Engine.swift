// Turns a clip list into something AVFoundation can play and export.
// Preview and export share this one path, so what you see is what renders.

import AVFoundation
import CoreImage
import Foundation

enum Frame {
    static let context = CIContext(options: [.cacheIntermediates: false])

    /// Which part of the picture shows (win) and where it lands on the canvas (dest). Top-left origin.
    static func layout(src: CGSize, out: CGSize, fill: Bool, scale: Double, x: Double, y: Double) -> (win: CGRect, dest: CGRect) {
        guard src.width > 0, src.height > 0 else { return (.zero, .zero) }
        var view = src
        var dest = CGRect(origin: .zero, size: out)
        if fill {
            let ar = out.width / out.height
            view.width = min(src.width, src.height * ar)
            view.height = view.width / ar
        } else {
            let k = min(out.width / src.width, out.height / src.height)
            let w = (src.width * k).rounded(), h = (src.height * k).rounded()
            dest = CGRect(x: ((out.width - w) / 2).rounded(), y: ((out.height - h) / 2).rounded(), width: w, height: h)
        }
        let s = max(1, scale)
        let w = view.width / s, h = view.height / s
        return (CGRect(x: (src.width - w) * x, y: (src.height - h) * y, width: w, height: h), dest)
    }

    static func render(_ image: CIImage, clip: Clip, at t: Double, out: CGSize, fill: Bool, pop: Bool = false) -> CIImage {
        let f = clip.framing(at: t)
        let img = image.transformed(by: .init(translationX: -image.extent.minX, y: -image.extent.minY))
        let (win, dest) = layout(src: img.extent.size, out: out, fill: fill, scale: f.scale, x: f.x, y: f.y)
        var black = CIImage(color: .black).cropped(to: CGRect(origin: .zero, size: out))
        if pop, dest.width < out.width - 2 || dest.height < out.height - 2 {
            // A blurred, dimmed copy of the shot instead of black bars. Blurred small: it is far cheaper.
            let k = max(out.width / img.extent.width, out.height / img.extent.height) / 8
            let small = img.transformed(by: .init(scaleX: k, y: k))
            black = small.clampedToExtent().applyingGaussianBlur(sigma: 6).cropped(to: small.extent)
                .applyingFilter("CIColorControls", parameters: [kCIInputBrightnessKey: -0.18])
                .transformed(by: .init(translationX: -small.extent.width / 2, y: -small.extent.height / 2))
                .transformed(by: .init(scaleX: 8, y: 8)).transformed(by: .init(translationX: out.width / 2, y: out.height / 2))
                .cropped(to: CGRect(origin: .zero, size: out))
        }
        guard win.width > 0 else { return black }
        // Core Image counts from the bottom, the model from the top.
        let move = CGAffineTransform(translationX: -win.minX, y: -(img.extent.height - win.maxY))
            .concatenating(.init(scaleX: dest.width / win.width, y: dest.height / win.height))
            .concatenating(.init(translationX: dest.minX, y: out.height - dest.maxY))
        return img.clampedToExtent().transformed(by: move, highQualityDownsample: true).cropped(to:
            CGRect(x: dest.minX, y: out.height - dest.maxY, width: dest.width, height: dest.height)).composited(over: black)
    }
}

/// The current framing of every clip. The preview reads it on each frame, so
/// dragging the picture never has to rebuild the timeline.
final class LiveClips {
    static let shared = LiveClips()
    private let lock = NSLock()
    private var byID: [String: Clip] = [:]
    func set(_ clips: [Clip]) {
        let d = Dictionary(clips.map { ($0.id, $0) }, uniquingKeysWith: { a, _ in a })
        lock.withLock { byID = d }
    }
    func get(_ id: String) -> Clip? { lock.withLock { byID[id] } }
}

final class Instruction: NSObject, AVVideoCompositionInstructionProtocol {
    let timeRange: CMTimeRange
    let enablePostProcessing = false
    let containsTweening = true
    let requiredSourceTrackIDs: [NSValue]?
    let passthroughTrackID = kCMPersistentTrackID_Invalid
    let track: CMPersistentTrackID
    let clip: Clip
    let still: String?
    let orientation: CGImagePropertyOrientation
    let missing: Bool
    let fill: Bool
    let live: Bool
    var pop = false
    var fadeTotal: Double?
    var next = Enter.cut
    var titleFrom = 0.0, titleTo = Double.infinity     // the same words on neighbouring clips stay up across the cut

    init(range: CMTimeRange, track: CMPersistentTrackID, clip: Clip, still: String?,
         orientation: CGImagePropertyOrientation, missing: Bool, fill: Bool, live: Bool) {
        timeRange = range
        self.track = track
        requiredSourceTrackIDs = [NSNumber(value: track)]
        self.clip = clip
        self.still = still
        self.orientation = orientation
        self.missing = missing
        self.fill = fill
        self.live = live
    }
}

final class Compositor: NSObject, AVVideoCompositing {
    let sourcePixelBufferAttributes: [String: any Sendable]? = [
        kCVPixelBufferPixelFormatTypeKey as String: [kCVPixelFormatType_420YpCbCr8BiPlanarVideoRange, kCVPixelFormatType_32BGRA],
        kCVPixelBufferMetalCompatibilityKey as String: true,
    ]
    let requiredPixelBufferAttributesForRenderContext: [String: any Sendable] = [
        kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_32BGRA,
        kCVPixelBufferMetalCompatibilityKey as String: true,
    ]
    private let queue = DispatchQueue(label: "cutroom.compositor", qos: .userInteractive)
    private let space = CGColorSpace(name: CGColorSpace.itur_709)!

    func renderContextChanged(_ c: AVVideoCompositionRenderContext) {}

    func startRequest(_ r: AVAsynchronousVideoCompositionRequest) {
        queue.async {
            autoreleasepool {
                guard let ins = r.videoCompositionInstruction as? Instruction, let dst = r.renderContext.newPixelBuffer() else {
                    return r.finish(with: NSError(domain: "Cutroom", code: 1))
                }
                let out = r.renderContext.size
                let clip = ins.live ? (LiveClips.shared.get(ins.clip.id) ?? ins.clip) : ins.clip
                let local = (r.compositionTime - ins.timeRange.start).seconds, left = ins.timeRange.duration.seconds - local
                let t = ins.clip.source(local)
                var img: CIImage?
                if !ins.missing {
                    if let p = ins.still { img = Stills.shared.image(p) }
                    else if let buf = r.sourceFrame(byTrackID: ins.track) { img = CIImage(cvPixelBuffer: buf).oriented(ins.orientation) }
                }
                let frame = img.map { Frame.render($0, clip: clip, at: t, out: out, fill: ins.fill, pop: ins.pop) }
                    ?? CIImage(color: .black).cropped(to: CGRect(origin: .zero, size: out))
                var shown = frame
                let box = CGRect(origin: .zero, size: out)
                func veil(_ v: CGFloat, _ a: Double) {
                    if a > 0.01 { shown = CIImage(color: CIColor(red: v, green: v, blue: v, alpha: min(1, a))).cropped(to: box).composited(over: shown) }
                }
                if ins.pop { shown = shown.applyingFilter("CIColorControls", parameters: [kCIInputSaturationKey: 1.1, kCIInputContrastKey: 1.02]).cropped(to: box) }
                // A whip needs no overlap: one shot smears out, the next smears in the same way.
                let come = clip.enter == .whip ? max(0, 1 - local / 0.2) : 0, go = ins.next == .whip ? max(0, 1 - left / 0.13) : 0
                if come + go > 0.02 {
                    let push = come * come - go * go
                    shown = shown.clampedToExtent().transformed(by: .init(translationX: out.width * 0.5 * push, y: 0))
                        .applyingFilter("CIMotionBlur", parameters: [kCIInputRadiusKey: out.width * 0.09 * max(come, go), kCIInputAngleKey: 0]).cropped(to: box)
                }
                if !clip.doodles.isEmpty { shown = Doodles.add(clip.doodles, to: shown, out: out, at: local) }
                if !clip.title.isEmpty {
                    let now = r.compositionTime.seconds
                    shown = Titles.add(clip.title, to: shown, out: out, at: now - ins.titleFrom, left: ins.titleTo - now)
                }
                if !clip.captions.isEmpty { shown = Captions.add(clip.captions, to: shown, out: out, at: local) }
                if clip.enter == .flash { veil(1, 0.7 * (1 - local / 0.25)) }
                if clip.enter == .dip { veil(0, 1 - local / 0.4) }
                if ins.next == .dip { veil(0, 1 - (left - 0.03) / 0.35) }
                if let end = ins.fadeTotal {
                    let now = r.compositionTime.seconds
                    veil(0, 1 - min(now / 0.6, (end - now) / 1.5))
                }
                Frame.context.render(shown, to: dst, bounds: CGRect(origin: .zero, size: out), colorSpace: self.space)
                r.finish(withComposedVideoFrame: dst)
            }
        }
    }
}

struct Built {
    let composition: AVMutableComposition
    let video: AVMutableVideoComposition
    let duration: Double
    let missing: Int
    fileprivate let sound: [(clip: String, track: AVMutableCompositionTrack, at: CMTime, len: Double)]

    fileprivate var music: AVMutableCompositionTrack?
    fileprivate var extras: [(clip: String, index: Int, track: AVMutableCompositionTrack, at: CMTime)] = []

    /// Volume lives in the mix, so changing it does not rebuild anything either.
    func mix(_ project: Project) -> AVAudioMix {
        let clips = project.clips
        let level = Dictionary(clips.map { ($0.id, $0.mute ? 0 : Float($0.volume)) }, uniquingKeysWith: { a, _ in a })
        var params: [CMPersistentTrackID: AVMutableAudioMixInputParameters] = [:]
        for s in sound {
            let p = params[s.track.trackID] ?? AVMutableAudioMixInputParameters(track: s.track)
            let v = level[s.clip] ?? 1, edge = min(0.05, s.len / 4)
            // A hair of fade at both ends, so a cut never clicks.
            p.setVolumeRamp(fromStartVolume: 0, toEndVolume: v, timeRange: CMTimeRange(start: s.at, duration: Engine.time(edge)))
            p.setVolumeRamp(fromStartVolume: v, toEndVolume: 0, timeRange: CMTimeRange(start: s.at + Engine.time(s.len - edge), duration: Engine.time(edge)))
            params[s.track.trackID] = p
        }
        let clip = Dictionary(clips.map { ($0.id, $0) }, uniquingKeysWith: { a, _ in a })
        for x in extras {
            let p = params[x.track.trackID] ?? AVMutableAudioMixInputParameters(track: x.track)
            let list = clip[x.clip]?.sounds ?? []
            p.setVolume(list.indices.contains(x.index) ? Float(list[x.index].volume) : 0, at: x.at)
            params[x.track.trackID] = p
        }
        let m = AVMutableAudioMix()
        var all = Array(params.values)
        if let music, let set = project.music {
            let p = AVMutableAudioMixInputParameters(track: music)
            let out = min(1.5, duration / 3), full = Float(set.volume), low = full * 0.28
            p.setVolume(full, at: .zero)
            // Step back a moment before the voice, return after it. Neighbouring voices share one dip.
            var talk: [(Double, Double, Float)] = [], at = 0.0
            for c in clips {
                if c.quiet || c.duck && !c.mute {
                    let low = c.quiet ? 0 : low
                    if let last = talk.last, at - last.1 < 0.9, last.2 == low { talk[talk.count - 1].1 = at + c.length } else { talk.append((at, at + c.length, low)) }
                }
                at += c.length
            }
            for (i, (a, b, low)) in talk.enumerated() where a < duration - out {
                // Taken out completely, the song drops right before the cut and comes back on it.
                let down = max(i > 0 ? talk[i - 1].1 + 0.4 : 0, a - (low == 0 ? 0.12 : 0.25)), up = min(b + (low == 0 ? 0.05 : 0.4), duration - out)
                if a > down { p.setVolumeRamp(fromStartVolume: full, toEndVolume: low, timeRange: CMTimeRange(start: Engine.time(down), end: Engine.time(a))) }
                else { p.setVolume(low, at: .zero) }
                if up > b { p.setVolumeRamp(fromStartVolume: low, toEndVolume: full, timeRange: CMTimeRange(start: Engine.time(b), end: Engine.time(up))) }
            }
            let tail = talk.last.map { $0.1 + 0.05 > duration - out } == true ? talk.last!.2 : full
            p.setVolumeRamp(fromStartVolume: tail, toEndVolume: 0, timeRange: CMTimeRange(start: Engine.time(duration - out), duration: Engine.time(out)))
            all.append(p)
        }
        m.inputParameters = all
        return m
    }
}

enum Engine {
    static func time(_ s: Double) -> CMTime { CMTime(value: Int64((s * 90000).rounded()), timescale: 90000) }

    static func build(_ p: Project, longEdge: Double = 1920, live: Bool) async throws -> Built {
        let comp = AVMutableComposition()
        // Cuts alternate between two tracks so the next shot is decoded before it is needed.
        let v = (0..<2).map { _ in comp.addMutableTrack(withMediaType: .video, preferredTrackID: kCMPersistentTrackID_Invalid)! }
        let a = (0..<2).map { _ in comp.addMutableTrack(withMediaType: .audio, preferredTrackID: kCMPersistentTrackID_Invalid)! }
        let assets = Dictionary(p.assets.map { ($0.id, $0) }, uniquingKeysWith: { a, _ in a })
        let paths = Set(p.clips.compactMap { assets[$0.asset] }.filter { !$0.still }.map(\.path))
        let sources = await withTaskGroup(of: (String, Source?).self) { g -> [String: Source] in
            for path in paths { g.addTask { (path, await Sources.shared.get(path)) } }
            var d: [String: Source] = [:]
            for await (path, s) in g { d[path] = s }
            return d
        }
        let blank = try await Blank.source()

        var at = 0.0, missing = 0
        var steps: [Instruction] = []
        var sound: [(clip: String, track: AVMutableCompositionTrack, at: CMTime, len: Double)] = []
        for (i, c) in p.clips.enumerated() {
            guard let asset = assets[c.asset] else { continue }
            let from = time(at), to = time(at + c.length), len = to - from
            at += c.length
            guard len > .zero else { continue }
            let track = v[i % 2]
            let src = asset.still ? nil : sources[asset.path]
            var gone = asset.still ? !asset.exists : src == nil

            var placed = false
            if let src {
                let want = CMTimeRange(start: src.videoRange.start + time(c.start), duration: time(c.end - c.start)).intersection(src.videoRange)
                if want.duration > .zero {
                    try track.insertTimeRange(want, of: src.video, at: from)
                    // Sound often outlasts picture by a few frames; stretch rather than flash black.
                    if want.duration != len { track.scaleTimeRange(CMTimeRange(start: from, duration: want.duration), toDuration: len) }
                    placed = true
                } else { gone = true }
                if let sa = src.audio {
                    let r = CMTimeRange(start: time(c.start), duration: time(c.end - c.start)).intersection(src.audioRange)
                    if r.duration > .zero {
                        let where_ = from + time((r.start - time(c.start)).seconds / c.speed)
                        try a[i % 2].insertTimeRange(r, of: sa, at: where_)
                        if c.speed != 1 { a[i % 2].scaleTimeRange(CMTimeRange(start: where_, duration: r.duration), toDuration: time(r.duration.seconds / c.speed)) }
                        sound.append((c.id, a[i % 2], from, len.seconds))
                    }
                }
            }
            if !placed {     // photos and missing files ride on a blank clip that only keeps time
                let take = min(len, blank.videoRange.duration)
                try track.insertTimeRange(CMTimeRange(start: .zero, duration: take), of: blank.video, at: from)
                if take < len { track.scaleTimeRange(CMTimeRange(start: from, duration: take), toDuration: len) }
            }
            if gone { missing += 1 }
            steps.append(Instruction(range: CMTimeRange(start: from, end: to), track: track.trackID, clip: c,
                                     still: asset.still ? asset.path : nil, orientation: src?.orientation ?? .up,
                                     missing: gone, fill: p.fill, live: live))
        }
        for t in v + a where t.segments.isEmpty { comp.removeTrack(t) }

        var bgm: AVMutableCompositionTrack?
        if let m = p.music {
            let song = AVURLAsset(url: URL(fileURLWithPath: m.path))
            if let st = try? await song.loadTracks(withMediaType: .audio).first, let range = try? await st.load(.timeRange) {
                let t = comp.addMutableTrack(withMediaType: .audio, preferredTrackID: kCMPersistentTrackID_Invalid)!
                var put = CMTime.zero, from = time(m.start)
                while put < time(at), range.end > from {     // a short song starts over
                    let len = min(time(at) - put, range.end - from)
                    try t.insertTimeRange(CMTimeRange(start: from, duration: len), of: st, at: put)
                    put = put + len
                    from = range.start
                }
                bgm = t
            }
        }
        // Added sounds ring on past the cut, so each goes on the first track that is free again.
        var extras: [(clip: String, index: Int, track: AVMutableCompositionTrack, at: CMTime)] = [], lanes: [(track: AVMutableCompositionTrack, busy: CMTime)] = []
        var began = 0.0
        for c in p.clips where assets[c.asset] != nil {
            for (k, s) in c.sounds.enumerated().sorted(by: { $0.element.at < $1.element.at }) where s.at >= 0 && s.at < c.length {
                let file = AVURLAsset(url: URL(fileURLWithPath: s.path)), put = time(began + s.at)
                guard let st = try? await file.loadTracks(withMediaType: .audio).first, let range = try? await st.load(.timeRange) else { continue }
                let len = min(range.duration, time(at) - put)
                guard len > .zero else { continue }
                let lane = lanes.firstIndex { $0.busy <= put } ?? { lanes.append((comp.addMutableTrack(withMediaType: .audio, preferredTrackID: kCMPersistentTrackID_Invalid)!, .zero)); return lanes.count - 1 }()
                try lanes[lane].track.insertTimeRange(CMTimeRange(start: range.start, duration: len), of: st, at: put)
                lanes[lane].busy = put + len
                extras.append((c.id, k, lanes[lane].track, put))
            }
            began += c.length
        }
        for (s, after) in zip(steps, steps.dropFirst()) { s.next = after.clip.enter }
        for (i, s) in steps.enumerated() {
            let joined = i > 0 && !s.clip.title.isEmpty && steps[i - 1].clip.title == s.clip.title
            s.titleFrom = joined ? steps[i - 1].titleFrom : s.timeRange.start.seconds
        }
        for (i, s) in steps.enumerated().reversed() {
            let joined = i + 1 < steps.count && steps[i + 1].clip.title == s.clip.title
            s.titleTo = joined ? steps[i + 1].titleTo : s.timeRange.end.seconds
        }
        for s in steps {
            s.pop = p.pop ?? false
            s.fadeTotal = p.fades == true ? at : nil
        }

        let vc = AVMutableVideoComposition()
        vc.customVideoCompositorClass = Compositor.self
        vc.renderSize = p.outSize(longEdge: longEdge)
        let rate = p.frameRate
        vc.frameDuration = CMTime(value: rate.den, timescale: rate.num)
        vc.colorPrimaries = AVVideoColorPrimaries_ITU_R_709_2
        vc.colorTransferFunction = AVVideoTransferFunction_ITU_R_709_2
        vc.colorYCbCrMatrix = AVVideoYCbCrMatrix_ITU_R_709_2
        vc.instructions = steps
        return Built(composition: comp, video: vc, duration: at, missing: missing, sound: sound, music: bgm, extras: extras)
    }

    static func export(_ p: Project, to url: URL, fourK: Bool, hevc: Bool, progress: @escaping @MainActor (Double) -> Void) async throws {
        let b = try await build(p, longEdge: fourK ? 3840 : 1920, live: false)
        guard let s = AVAssetExportSession(asset: b.composition, presetName: hevc ? AVAssetExportPresetHEVCHighestQuality : AVAssetExportPresetHighestQuality) else {
            throw NSError(domain: "Cutroom", code: 2, userInfo: [NSLocalizedDescriptionKey: "This Mac could not start an export"])
        }
        s.videoComposition = b.video
        s.audioMix = b.mix(p)
        s.shouldOptimizeForNetworkUse = true
        let watch = Task {
            for await state in s.states(updateInterval: 0.2) {
                if case .exporting(let pr) = state { await progress(pr.fractionCompleted) }
            }
        }
        defer { watch.cancel() }
        try await s.export(to: url, as: .mp4)
    }
}

/// Ten minutes of nothing at one frame a second, about 20 KB, made once.
enum Blank {
    private static let once = Task<Source, Error> {
        let dir = FileManager.default.urls(for: .cachesDirectory, in: .userDomainMask)[0].appendingPathComponent("Cutroom")
        try FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        let url = dir.appendingPathComponent("blank.mov")
        if let s = await Source(path: url.path), s.duration > 590 { return s }
        let tmp = dir.appendingPathComponent("blank-\(UUID().uuidString).mov")
        let w = try AVAssetWriter(outputURL: tmp, fileType: .mov)
        let input = AVAssetWriterInput(mediaType: .video, outputSettings: [AVVideoCodecKey: AVVideoCodecType.h264, AVVideoWidthKey: 64, AVVideoHeightKey: 64])
        let adaptor = AVAssetWriterInputPixelBufferAdaptor(assetWriterInput: input, sourcePixelBufferAttributes: [
            kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_32BGRA])
        w.add(input)
        guard w.startWriting() else { throw w.error ?? NSError(domain: "Cutroom", code: 3) }
        w.startSession(atSourceTime: .zero)
        var px: CVPixelBuffer?
        CVPixelBufferCreate(nil, 64, 64, kCVPixelFormatType_32BGRA, nil, &px)
        CVPixelBufferLockBaseAddress(px!, [])
        memset(CVPixelBufferGetBaseAddress(px!)!, 0, CVPixelBufferGetDataSize(px!))
        CVPixelBufferUnlockBaseAddress(px!, [])
        for i in 0..<600 {
            while !input.isReadyForMoreMediaData { try await Task.sleep(for: .milliseconds(2)) }
            adaptor.append(px!, withPresentationTime: CMTime(value: Int64(i), timescale: 1))
        }
        input.markAsFinished()
        w.endSession(atSourceTime: CMTime(value: 600, timescale: 1))
        await w.finishWriting()
        try? FileManager.default.removeItem(at: url)
        try FileManager.default.moveItem(at: tmp, to: url)
        guard let s = await Source(path: url.path) else { throw NSError(domain: "Cutroom", code: 4) }
        return s
    }
    static func source() async throws -> Source { try await once.value }
}
