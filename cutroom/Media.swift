// Everything read from the footage: tracks, photos, filmstrip frames, waveforms.
// All of it is cached and loaded off the main thread, only for what is visible.

import AVFoundation
import AppKit
import CoreImage
import CryptoKit
import ImageIO

final class Source {
    let asset: AVURLAsset
    let video: AVAssetTrack
    let audio: AVAssetTrack?
    let videoRange: CMTimeRange
    let audioRange: CMTimeRange
    let orientation: CGImagePropertyOrientation
    let size: CGSize
    let fps: Double
    let duration: Double

    init?(path: String) async {
        let a = AVURLAsset(url: URL(fileURLWithPath: path))
        guard let v = try? await a.loadTracks(withMediaType: .video).first,
              let (natural, transform, range, rate) = try? await v.load(.naturalSize, .preferredTransform, .timeRange, .nominalFrameRate),
              let dur = try? await a.load(.duration) else { return nil }
        asset = a
        video = v
        videoRange = range
        fps = Double(rate)
        duration = dur.seconds
        audio = try? await a.loadTracks(withMediaType: .audio).first
        audioRange = (try? await audio?.load(.timeRange)) ?? .zero
        // The compositor receives frames as the sensor wrote them, so it has to turn them itself.
        let quarter = (Int((atan2(transform.b, transform.a) * 2 / .pi).rounded()) + 4) % 4
        orientation = [.up, .right, .down, .left][quarter]
        size = quarter % 2 == 1 ? CGSize(width: natural.height, height: natural.width) : natural
    }
}

actor Sources {
    static let shared = Sources()
    private var tasks: [String: Task<Source?, Never>] = [:]

    func get(_ path: String) async -> Source? {
        if let t = tasks[path] { return await t.value }
        let t = Task { await Source(path: path) }
        tasks[path] = t
        let v = await t.value
        if v == nil { tasks[path] = nil }     // a drive may come back, so do not remember failures
        return v
    }
}

enum Media {
    static let stillTypes: Set<String> = ["jpg", "jpeg", "png", "heic", "heif", "webp", "tiff", "tif"]
    static let videoTypes: Set<String> = ["mp4", "mov", "m4v", "mkv", "avi", "webm", "m2ts", "mts", "3gp"]
    static func isStill(_ path: String) -> Bool { stillTypes.contains((path as NSString).pathExtension.lowercased()) }

    static func probe(_ path: String, id: String = Asset.newID()) async -> Asset? {
        if isStill(path) {
            guard let src = CGImageSourceCreateWithURL(URL(fileURLWithPath: path) as CFURL, nil),
                  let p = CGImageSourceCopyPropertiesAtIndex(src, 0, nil) as? [CFString: Any],
                  let w = p[kCGImagePropertyPixelWidth] as? Double, let h = p[kCGImagePropertyPixelHeight] as? Double else { return nil }
            let turned = (p[kCGImagePropertyOrientation] as? Int ?? 1) >= 5
            return Asset(id: id, path: path, dur: 0, w: turned ? h : w, h: turned ? w : h, fps: 0, still: true, hasAudio: false)
        }
        guard let s = await Sources.shared.get(path) else { return nil }
        return Asset(id: id, path: path, dur: s.duration, w: s.size.width, h: s.size.height, fps: s.fps, still: false, hasAudio: s.audio != nil)
    }

    /// Probe many at once, keeping order. Four at a time is what the SSD likes.
    static func probeAll(_ items: [(path: String, id: String)], progress: @escaping @MainActor (Int) -> Void = { _ in }) async -> [Asset?] {
        var out = [Asset?](repeating: nil, count: items.count)
        await withTaskGroup(of: (Int, Asset?).self) { group in
            var next = 0, done = 0
            func add() {
                guard next < items.count else { return }
                let i = next
                next += 1
                group.addTask { (i, await probe(items[i].path, id: items[i].id)) }
            }
            for _ in 0..<8 { add() }
            for await (i, a) in group {
                out[i] = a
                done += 1
                await progress(done)
                add()
            }
        }
        return out
    }

    /// Files and folders dropped on the window, flattened and in name order.
    static func expand(_ urls: [URL]) -> [String] {
        var out: [String] = []
        for u in urls {
            var dir: ObjCBool = false
            guard FileManager.default.fileExists(atPath: u.path, isDirectory: &dir) else { continue }
            if dir.boolValue {
                let all = FileManager.default.enumerator(at: u, includingPropertiesForKeys: nil, options: [.skipsHiddenFiles, .skipsPackageDescendants])
                out += (all?.compactMap { ($0 as? URL)?.path } ?? []).sorted { $0.localizedStandardCompare($1) == .orderedAscending }
            } else { out.append(u.path) }
        }
        return out.filter { stillTypes.union(videoTypes).contains(($0 as NSString).pathExtension.lowercased()) }
    }
}

/// Photos, decoded once at a size that still leaves room to punch in.
final class Stills {
    static let shared = Stills()
    private let cache = NSCache<NSString, CIImage>()
    private let queue = DispatchQueue(label: "cutroom.stills", qos: .userInitiated)
    init() { cache.totalCostLimit = 900 << 20 }

    func image(_ path: String) -> CIImage? {
        if let hit = cache.object(forKey: path as NSString) { return hit }
        guard let cg = Stills.decode(path, max: 3840) else { return nil }
        let img = CIImage(cgImage: cg)
        cache.setObject(img, forKey: path as NSString, cost: cg.bytesPerRow * cg.height)
        return img
    }

    func warm(_ paths: [String]) { queue.async { paths.forEach { _ = self.image($0) } } }

    static func decode(_ path: String, max: Int) -> CGImage? {
        guard let src = CGImageSourceCreateWithURL(URL(fileURLWithPath: path) as CFURL, nil) else { return nil }
        return CGImageSourceCreateThumbnailAtIndex(src, 0, [
            kCGImageSourceCreateThumbnailFromImageAlways: true,
            kCGImageSourceCreateThumbnailWithTransform: true,
            kCGImageSourceShouldCacheImmediately: true,
            kCGImageSourceThumbnailMaxPixelSize: max,
        ] as CFDictionary)
    }
}

/// Filmstrip frames. Newest request first: whatever is on screen now matters most.
final class Thumbs {
    static let shared = Thumbs()
    var onReady: () -> Void = {}
    private let cache = NSCache<NSString, CGImage>()
    private struct Request { let key: String; let asset: Asset; let time: Double; let slack: Double }
    private var pending: [Request] = []
    private var asked = Set<String>()
    private var active = 0
    init() { cache.totalCostLimit = 300 << 20 }

    /// Main thread only.
    func get(_ a: Asset, time: Double, slack: Double) -> CGImage? {
        let key = a.still ? a.path : "\(a.path)@\(Int(time * 1000))"
        if let hit = cache.object(forKey: key as NSString) { return hit }
        if asked.insert(key).inserted {
            pending.append(Request(key: key, asset: a, time: time, slack: slack))
            if pending.count > 240 { asked.remove(pending.removeFirst().key) }
            pump()
        }
        return nil
    }

    private func pump() {
        while active < 5, let r = pending.popLast() {
            active += 1
            Task.detached(priority: .utility) {
                let img = await Thumbs.make(r.asset, r.time, r.slack)
                await MainActor.run {
                    self.active -= 1
                    if let img {
                        self.cache.setObject(img, forKey: r.key as NSString, cost: img.bytesPerRow * img.height)
                        self.asked.remove(r.key)
                        self.onReady()
                    }
                    self.pump()
                }
            }
        }
    }

    private static func make(_ a: Asset, _ t: Double, _ slack: Double) async -> CGImage? {
        if a.still { return Stills.decode(a.path, max: 240) }
        guard let s = await Sources.shared.get(a.path) else { return nil }
        let g = AVAssetImageGenerator(asset: s.asset)
        g.appliesPreferredTrackTransform = true
        g.maximumSize = CGSize(width: 240, height: 240)
        let tol = CMTime(seconds: max(0.5, slack), preferredTimescale: 600)
        g.requestedTimeToleranceBefore = tol
        g.requestedTimeToleranceAfter = tol
        return try? await g.image(at: CMTime(seconds: min(t, max(0, s.duration - 0.1)), preferredTimescale: 600)).image
    }
}

/// Loudness per asset, 25 peaks a second, kept on disk so it is only ever read once.
final class Waves {
    static let shared = Waves()
    static let rate = 25.0
    var onReady: () -> Void = {}
    private var ready: [String: [UInt8]] = [:]
    private var pending: [Asset] = []
    private var asked = Set<String>()
    private var active = 0
    private static let dir = FileManager.default.urls(for: .cachesDirectory, in: .userDomainMask)[0].appendingPathComponent("Cutroom/waves")

    /// Main thread only.
    func get(_ a: Asset) -> [UInt8]? {
        guard a.hasAudio else { return nil }
        if let hit = ready[a.path] { return hit }
        if asked.insert(a.path).inserted {
            pending.append(a)
            pump()
        }
        return nil
    }

    private func pump() {
        while active < 2, let a = pending.popLast() {
            active += 1
            Task.detached(priority: .utility) {
                let w = await Waves.read(a.path)
                await MainActor.run {
                    self.active -= 1
                    self.ready[a.path] = w
                    self.onReady()
                    self.pump()
                }
            }
        }
    }

    static func read(_ path: String) async -> [UInt8] {
        let at = try? FileManager.default.attributesOfItem(atPath: path)
        let stamp = "\(path)|\(at?[.size] ?? 0)|\((at?[.modificationDate] as? Date)?.timeIntervalSince1970 ?? 0)"
        let name = SHA256.hash(data: Data(stamp.utf8)).map { String(format: "%02x", $0) }.joined()
        let file = dir.appendingPathComponent(name)
        if let d = try? Data(contentsOf: file) { return [UInt8](d) }
        guard let s = await Sources.shared.get(path), let track = s.audio, let reader = try? AVAssetReader(asset: s.asset) else { return [] }
        let out = AVAssetReaderTrackOutput(track: track, outputSettings: [
            AVFormatIDKey: kAudioFormatLinearPCM, AVSampleRateKey: 8000, AVNumberOfChannelsKey: 1,
            AVLinearPCMBitDepthKey: 16, AVLinearPCMIsFloatKey: false, AVLinearPCMIsBigEndianKey: false, AVLinearPCMIsNonInterleaved: false,
        ])
        out.alwaysCopiesSampleData = false
        reader.add(out)
        guard reader.startReading() else { return [] }
        let per = Int(8000 / rate)
        var peaks: [UInt8] = [], peak = 0, n = 0
        while let buf = out.copyNextSampleBuffer() {
            guard let block = CMSampleBufferGetDataBuffer(buf) else { continue }
            var bytes = [Int16](repeating: 0, count: CMBlockBufferGetDataLength(block) / 2)
            CMBlockBufferCopyDataBytes(block, atOffset: 0, dataLength: bytes.count * 2, destination: &bytes)
            for v in bytes {
                peak = max(peak, abs(Int(v)))
                n += 1
                if n == per {
                    // Square root: speech stays visible next to one loud wave.
                    peaks.append(UInt8(min(255, 255 * (Double(peak) / 32768).squareRoot())))
                    peak = 0
                    n = 0
                }
            }
        }
        if reader.status == .completed {
            try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
            try? Data(peaks).write(to: file, options: .atomic)
        }
        return peaks
    }
}
