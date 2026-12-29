// Command line, no window:
//   Cutroom --export   <project.json> <out.mp4>
//   Cutroom --condense <project.json> <seconds>    saves a shortened copy, every clip kept

import AVFoundation
import Foundation

enum Tools {
    static func run(_ args: [String]) -> Never {
        Task {
            do {
                if args[0] == "--slow" {
                    guard args.count > 5, let a = Double(args[3]), let b = Double(args[4]), let n = Int(args[5]), n > 1, b > a else {
                        throw SlowMo.Failure("use: --slow in.mov out.mov from to factor")
                    }
                    try await SlowMo.render(URL(fileURLWithPath: args[1]), to: URL(fileURLWithPath: args[2]), from: a, until: b, factor: n)
                    exit(0)
                }
                let p = try JSONDecoder().decode(Project.self, from: Data(contentsOf: URL(fileURLWithPath: args[1])))
                if args[0] == "--export" {
                    var last = -1
                    try await Engine.export(p, to: URL(fileURLWithPath: args[2]), fourK: false, hevc: false) { v in
                        if Int(v * 10) != last { last = Int(v * 10); print("\(last * 10)%"); fflush(stdout) }
                    }
                    print("done", args[2])
                } else if args[0] == "--remix" {
                    let new = await remix(p, seconds: Double(args[2])!, song: args[3], bpm: Double(args[4])!, first: Double(args[5])!)
                    Store.save(new, wait: true) { print("FAIL", $0) }
                    print(Store.projects.appendingPathComponent(new.id + ".json").path)
                    print("\(new.clips.count) clips, \(new.duration)s, flashes \(new.clips.filter { $0.enter == .flash }.count), shortest \(new.clips.map(\.length).min()!), longest \(new.clips.map(\.length).max()!)")
                } else {
                    let short = await condense(p, to: Double(args[2])!)
                    Store.save(short, wait: true) { print("FAIL", $0) }
                    print(Store.projects.appendingPathComponent(short.id + ".json").path)
                    print("\(short.clips.count) clips, \(short.duration)s, shortest \(short.clips.map(\.length).min() ?? 0), longest \(short.clips.map(\.length).max() ?? 0)")
                }
                exit(0)
            } catch {
                print("FAIL", error)
                exit(1)
            }
        }
        RunLoop.main.run()
        exit(1)
    }

    /// Longer clips keep a bit more, none drops under `floor`, and each keeps its liveliest moment.
    static func condense(_ p: Project, to target: Double, floor: Double = 0.4, ceiling: Double = 2) async -> Project {
        func share(_ c: Clip, _ k: Double) -> Double { min(c.length, max(floor, min(ceiling, k * c.length.squareRoot()))) }
        var lo = 0.0, hi = 100.0
        for _ in 0..<60 {
            let k = (lo + hi) / 2
            if p.clips.reduce(0, { $0 + share($1, k) }) > target { hi = k } else { lo = k }
        }
        let assets = Dictionary(p.assets.map { ($0.id, $0) }, uniquingKeysWith: { a, _ in a })
        let r = p.frameRate, frame = Double(r.den) / Double(r.num)
        var out = p, waves: [String: [UInt8]] = [:], wanted = 0.0, used = 0.0
        for i in out.clips.indices {
            let c = out.clips[i]
            // Whole frames, carrying the rounding forward so the total lands on the target.
            wanted += share(c, lo)
            let len = min(c.length, max(1, ((wanted - used) / frame).rounded()) * frame)
            used += len
            let from = await liveliest(c, len, assets[c.asset], &waves)
            out.clips[i].start = from
            out.clips[i].end = from + len
        }
        out.id = Project(name: "").id
        out.name = "\(p.name) · \(clock(target))"
        out.created = Date().timeIntervalSince1970
        out.updated = out.created
        return out
    }

    /// Where in the clip to take `len` seconds from: the loudest stretch, leaning to the middle.
    static func liveliest(_ c: Clip, _ len: Double, _ a: Asset?, _ waves: inout [String: [UInt8]]) async -> Double {
        var from = c.start + (c.length - len) / 2
        guard let a, a.hasAudio else { return from }
        if waves[a.path] == nil { waves[a.path] = await Waves.read(a.path) }
        let w = waves[a.path]!, n = max(1, Int(len * Waves.rate))
        var best = -1.0, s = c.start
        while s + len <= c.end + 1e-6 {
            let at = Int(s * Waves.rate)
            if at + n <= w.count {
                let loud = w[at..<at + n].reduce(0.0) { $0 + Double($1) } / Double(n)
                let score = loud * (1 - 0.5 * abs(s + len / 2 - (c.start + c.end) / 2) / c.length)
                if score > best { best = score; from = s }
            }
            s += 0.1
        }
        return from
    }

    /// Every clip kept, every cut on a beat of the song, with moving zoom and a flash each 16 beats.
    static func remix(_ p: Project, seconds: Double, song: String, bpm: Double, first: Double) async -> Project {
        let beat = 60 / bpm, total = Int(seconds / beat)
        var beats = [Int](repeating: 1, count: p.clips.count), left = total - p.clips.count
        let longest = p.clips.indices.sorted { p.clips[$0].length > p.clips[$1].length }
        var gave = true
        while left > 0, gave {
            gave = false
            for i in longest where left > 0 && Double(beats[i] + 1) * beat <= p.clips[i].length {
                beats[i] += 1
                left -= 1
                gave = true
            }
        }
        let assets = Dictionary(p.assets.map { ($0.id, $0) }, uniquingKeysWith: { a, _ in a })
        let r = p.frameRate, frame = Double(r.den) / Double(r.num)
        var out = p, waves: [String: [UInt8]] = [:], n = 0, used = 0.0, section = 0
        for i in out.clips.indices {
            let c = out.clips[i]
            n += beats[i]
            let end = (Double(n) * beat / frame).rounded() * frame
            let len = end - used
            let from = await liveliest(c, len, assets[c.asset], &waves)
            let drop = (n - beats[i]) / 16 > section
            if drop { section = (n - beats[i]) / 16 }
            used = end
            let zoom: [(Double, Double)] = drop ? [(0, 1.28), (0.35, 1.06), (1, 1.12)] : i % 2 == 0 ? [(0, 1), (1, 1.12)] : [(0, 1.14), (1, 1.02)]
            out.clips[i].start = from
            out.clips[i].end = from + len
            out.clips[i].keys = zoom.map { Key(t: from + $0.0 * len, scale: $0.1, x: 0.5, y: 0.5) }
            out.clips[i].ease = false
            out.clips[i].enter = drop ? .flash : .cut
            out.clips[i].volume = 0.25
        }
        out.music = Music(path: song, start: first)
        out.pop = true
        out.fades = true
        out.id = Project(name: "").id
        out.name = "\(p.name) · \(clock(seconds)) beat"
        out.created = Date().timeIntervalSince1970
        out.updated = out.created
        return out
    }
}
