// Cutroom model: a project is a bin of assets and a flat list of clips.
// A clip is a window (in/out, source seconds) into an asset plus its framing,
// the same shape DiskScope saves, so its projects open here unchanged.

import Foundation
import CoreGraphics

struct Key: Codable, Equatable {
    var t: Double
    var scale: Double
    var x: Double
    var y: Double
}

/// How a clip arrives.
enum Enter: String, Codable, CaseIterable {
    case cut, flash, whip, dip
    var label: String { self == .dip ? "Black" : rawValue.capitalized }
}

/// A sound laid on a moment of a clip: a swish, a racket hit. Times are seconds into the clip as it plays.
struct Sound: Codable, Equatable {
    var path: String
    var at: Double
    var volume = 1.0
}

struct Clip: Codable, Equatable, Identifiable {
    var id: String
    var asset: String
    var start: Double
    var end: Double
    var scale = 1.0
    var x = 0.5
    var y = 0.5
    var keys: [Key] = []
    var ease = false
    var mute = false
    var volume = 1.0
    var enter = Enter.cut
    var speed = 1.0
    var title = ""
    var duck = false      // the music steps back so this clip can be heard
    var quiet = false     // no music at all while this clip plays
    var doodles: [Doodle] = []
    var captions: [Caption] = []
    var sounds: [Sound] = []

    enum CodingKeys: String, CodingKey {
        case id, asset, start = "in", end = "out", scale, x, y, keys, ease, mute, volume, enter, speed, title, duck, quiet, doodles, captions, sounds
    }

    init(asset: Asset) {
        id = Clip.newID()
        self.asset = asset.id
        start = 0
        end = asset.still ? 3 : max(0.1, asset.dur)
    }

    init(from d: Decoder) throws {
        let c = try d.container(keyedBy: CodingKeys.self)
        id = try c.decode(String.self, forKey: .id)
        asset = try c.decode(String.self, forKey: .asset)
        start = try c.decode(Double.self, forKey: .start)
        end = try c.decode(Double.self, forKey: .end)
        scale = max(1, try c.decodeIfPresent(Double.self, forKey: .scale) ?? 1)
        x = try c.decodeIfPresent(Double.self, forKey: .x) ?? 0.5
        y = try c.decodeIfPresent(Double.self, forKey: .y) ?? 0.5
        keys = (try c.decodeIfPresent([Key].self, forKey: .keys) ?? []).sorted { $0.t < $1.t }
        ease = try c.decodeIfPresent(Bool.self, forKey: .ease) ?? false
        mute = try c.decodeIfPresent(Bool.self, forKey: .mute) ?? false
        volume = try c.decodeIfPresent(Double.self, forKey: .volume) ?? 1
        enter = Enter(rawValue: try c.decodeIfPresent(String.self, forKey: .enter) ?? "") ?? .cut
        speed = min(8, max(0.25, try c.decodeIfPresent(Double.self, forKey: .speed) ?? 1))
        title = try c.decodeIfPresent(String.self, forKey: .title) ?? ""
        duck = try c.decodeIfPresent(Bool.self, forKey: .duck) ?? false
        quiet = try c.decodeIfPresent(Bool.self, forKey: .quiet) ?? false
        doodles = try c.decodeIfPresent([Doodle].self, forKey: .doodles) ?? []
        captions = try c.decodeIfPresent([Caption].self, forKey: .captions) ?? []
        sounds = try c.decodeIfPresent([Sound].self, forKey: .sounds) ?? []
    }

    static func newID() -> String { "c" + UUID().uuidString.prefix(8).lowercased() }

    /// Second half of a split: drawings, subtitles and sounds after the cut move along, the rest stay behind.
    mutating func keepExtras(from t: Double) {
        doodles = []
        captions = captions.filter { $0.to > t }.map { var c = $0; c.at = max(0, c.at - t); c.to -= t; return c }
        sounds = sounds.filter { $0.at >= t }.map { var s = $0; s.at -= t; return s }
    }

    /// Seconds on the timeline. Everything else about a clip is in source seconds.
    var length: Double { max(0.02, (end - start) / speed) }
    func source(_ local: Double) -> Double { start + local * speed }
    func local(_ source: Double) -> Double { (source - start) / speed }

    /// Framing at a moment in source seconds. Outside the keys it holds.
    func framing(at t: Double) -> (scale: Double, x: Double, y: Double) {
        guard let first = keys.first, let last = keys.last else { return (scale, x, y) }
        if t <= first.t { return (first.scale, first.x, first.y) }
        if t >= last.t { return (last.scale, last.x, last.y) }
        for (a, b) in zip(keys, keys.dropFirst()) where t >= a.t && t <= b.t {
            let span = b.t - a.t
            var u = span <= 0 ? 0 : (t - a.t) / span
            if ease { u = u * u * (3 - 2 * u) }
            return (a.scale + (b.scale - a.scale) * u, a.x + (b.x - a.x) * u, a.y + (b.y - a.y) * u)
        }
        return (last.scale, last.x, last.y)
    }

    func keyIndex(at t: Double, tolerance: Double = 0.06) -> Int? {
        keys.firstIndex { abs($0.t - t) <= tolerance }
    }
}

struct Asset: Codable, Equatable, Identifiable {
    var id: String
    var path: String
    var name: String
    var dur: Double
    var w: Double
    var h: Double
    var fps: Double
    var still: Bool
    var hasAudio: Bool

    init(id: String, path: String, dur: Double, w: Double, h: Double, fps: Double, still: Bool, hasAudio: Bool) {
        self.id = id
        self.path = path
        name = (path as NSString).lastPathComponent
        self.dur = dur
        self.w = w
        self.h = h
        self.fps = fps
        self.still = still
        self.hasAudio = hasAudio
    }

    init(from d: Decoder) throws {
        let c = try d.container(keyedBy: CodingKeys.self)
        id = try c.decode(String.self, forKey: .id)
        path = try c.decode(String.self, forKey: .path)
        name = try c.decodeIfPresent(String.self, forKey: .name) ?? (path as NSString).lastPathComponent
        dur = try c.decodeIfPresent(Double.self, forKey: .dur) ?? 0
        w = try c.decodeIfPresent(Double.self, forKey: .w) ?? 0
        h = try c.decodeIfPresent(Double.self, forKey: .h) ?? 0
        fps = try c.decodeIfPresent(Double.self, forKey: .fps) ?? 30
        still = try c.decodeIfPresent(Bool.self, forKey: .still) ?? false
        hasAudio = try c.decodeIfPresent(Bool.self, forKey: .hasAudio) ?? false
    }

    static func newID() -> String { "a" + UUID().uuidString.prefix(12).lowercased() }
    var exists: Bool { FileManager.default.fileExists(atPath: path) }
}

enum Aspect: String, Codable, CaseIterable {
    case source, wide = "16:9", tall = "9:16", square = "1:1", portrait = "4:5"
    var label: String { self == .source ? "Source" : rawValue }
    var ratio: Double? {
        switch self {
        case .source: return nil
        case .wide: return 16.0 / 9
        case .tall: return 9.0 / 16
        case .square: return 1
        case .portrait: return 4.0 / 5
        }
    }
}

struct Music: Codable, Equatable {
    var path: String
    var start = 0.0       // seconds into the song, so a beat can sit on zero
    var volume = 0.9
}

struct Project: Codable, Equatable, Identifiable {
    var id: String
    var name: String
    var created: Double
    var updated: Double
    var aspect: Aspect
    var assets: [Asset]
    var clips: [Clip]
    var music: Music?
    var pop: Bool?        // richer colour, blurred fill behind odd shapes
    var fades: Bool?

    init(name: String) {
        id = "p" + UUID().uuidString.prefix(12).lowercased()
        self.name = name
        created = Date().timeIntervalSince1970
        updated = created
        aspect = .source
        assets = []
        clips = []
    }

    init(from d: Decoder) throws {
        let c = try d.container(keyedBy: CodingKeys.self)
        id = try c.decode(String.self, forKey: .id)
        name = try c.decodeIfPresent(String.self, forKey: .name) ?? "Untitled"
        created = try c.decodeIfPresent(Double.self, forKey: .created) ?? 0
        updated = try c.decodeIfPresent(Double.self, forKey: .updated) ?? 0
        aspect = Aspect(rawValue: try c.decodeIfPresent(String.self, forKey: .aspect) ?? "source") ?? .source
        assets = try c.decodeIfPresent([Asset].self, forKey: .assets) ?? []
        let known = Set(assets.map(\.id))
        clips = (try c.decodeIfPresent([Clip].self, forKey: .clips) ?? []).filter { known.contains($0.asset) }
        music = try c.decodeIfPresent(Music.self, forKey: .music)
        pop = try c.decodeIfPresent(Bool.self, forKey: .pop)
        fades = try c.decodeIfPresent(Bool.self, forKey: .fades)
    }

    var fill: Bool { aspect.ratio != nil }
    var duration: Double { clips.reduce(0) { $0 + $1.length } }

    /// The canvas. "Source" follows the first clip on the timeline.
    func outSize(longEdge: Double = 1920) -> CGSize {
        func even(_ v: Double) -> Double { max(2, (v / 2).rounded() * 2) }
        if let r = aspect.ratio {
            return r >= 1 ? CGSize(width: even(longEdge), height: even(longEdge / r))
                          : CGSize(width: even(longEdge * r), height: even(longEdge))
        }
        let byID = Dictionary(assets.map { ($0.id, $0) }, uniquingKeysWith: { a, _ in a })
        let first = clips.lazy.compactMap { byID[$0.asset] }.first { $0.w > 0 && $0.h > 0 }
        let w = first?.w ?? 1920, h = first?.h ?? 1080
        let k = min(1, longEdge / max(w, h))
        return CGSize(width: even(w * k), height: even(h * k))
    }

    /// The rate most of the cut was shot at, so 24p footage is not juddered into 30.
    var frameRate: (num: Int32, den: Int64) {
        let rates: [(Double, Int32, Int64)] = [(23.976, 24000, 1001), (24, 24, 1), (25, 25, 1), (29.97, 30000, 1001),
                                               (30, 30, 1), (50, 50, 1), (59.94, 60000, 1001), (60, 60, 1)]
        let byID = Dictionary(assets.map { ($0.id, $0) }, uniquingKeysWith: { a, _ in a })
        var weight = [Int: Double]()
        for c in clips {
            guard let a = byID[c.asset], !a.still, a.fps > 1 else { continue }
            let i = rates.indices.min { abs(rates[$0].0 - a.fps) < abs(rates[$1].0 - a.fps) }!
            weight[i, default: 0] += c.length
        }
        let best = weight.max { $0.value < $1.value }?.key ?? 4
        return (rates[best].1, rates[best].2)
    }
}

/// Projects on disk, one JSON file each.
enum Store {
    static let root: URL = {
        if let p = ProcessInfo.processInfo.environment["CUTROOM_DIR"] { return URL(fileURLWithPath: p) }
        return FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0].appendingPathComponent("Cutroom")
    }()
    static let projects = root.appendingPathComponent("projects")
    static let diskscope = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
        .appendingPathComponent("diskscope/projects")
    /// Finished videos. A test run keeps its own.
    static let exports = ProcessInfo.processInfo.environment["CUTROOM_DIR"] != nil ? root.appendingPathComponent("exports")
        : FileManager.default.urls(for: .moviesDirectory, in: .userDomainMask)[0].appendingPathComponent("Cutroom")
    private static let queue = DispatchQueue(label: "cutroom.save")

    static func load(_ dir: URL) -> [Project] {
        let files = (try? FileManager.default.contentsOfDirectory(at: dir, includingPropertiesForKeys: nil)) ?? []
        return files.filter { $0.pathExtension == "json" }
            .compactMap { try? JSONDecoder().decode(Project.self, from: Data(contentsOf: $0)) }
            .sorted { $0.updated > $1.updated }
    }

    static func save(_ p: Project, wait: Bool = false, failed: @escaping (String) -> Void = { _ in }) {
        let work = {
            do {
                try FileManager.default.createDirectory(at: projects, withIntermediateDirectories: true)
                try JSONEncoder().encode(p).write(to: projects.appendingPathComponent(p.id + ".json"), options: .atomic)
            } catch {
                let message = error.localizedDescription
                DispatchQueue.main.async { failed(message) }
            }
        }
        if wait { queue.sync(execute: work) } else { queue.async(execute: work) }
    }

    static func trash(_ p: Project) throws {
        try FileManager.default.trashItem(at: projects.appendingPathComponent(p.id + ".json"), resultingItemURL: nil)
    }
}

func clock(_ s: Double, frames: Bool = false) -> String {
    let hundredths = Int((max(0, s) * 100).rounded())
    let total = hundredths / 100
    let h = total / 3600, m = total / 60 % 60, sec = total % 60
    let base = h > 0 ? String(format: "%d:%02d:%02d", h, m, sec) : String(format: "%d:%02d", m, sec)
    return frames ? base + String(format: ".%02d", hundredths % 100) : base
}
