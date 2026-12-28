// Command line, no window:
//   Cutroom --export   <project.json> <out.mp4>
//   Cutroom --condense <project.json> <seconds>    saves a shortened copy, every clip kept

import AVFoundation
import Foundation

enum Tools {
    static func run(_ args: [String]) -> Never {
        Task {
            do {
                let p = try JSONDecoder().decode(Project.self, from: Data(contentsOf: URL(fileURLWithPath: args[1])))
                if args[0] == "--export" {
                    var last = -1
                    try await Engine.export(p, to: URL(fileURLWithPath: args[2]), fourK: false, hevc: false) { v in
                        if Int(v * 10) != last { last = Int(v * 10); print("\(last * 10)%"); fflush(stdout) }
                    }
                    print("done", args[2])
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
            var from = c.start + (c.length - len) / 2
            if let a = assets[c.asset], a.hasAudio {
                if waves[a.path] == nil { waves[a.path] = await Waves.read(a.path) }
                let w = waves[a.path]!, n = max(1, Int(len * Waves.rate))
                var best = -1.0, s = c.start
                while s + len <= c.end + 1e-6 {
                    let at = Int(s * Waves.rate)
                    if at + n <= w.count {
                        let loud = w[at..<at + n].reduce(0.0) { $0 + Double($1) } / Double(n)
                        let off = abs(s + len / 2 - (c.start + c.end) / 2) / c.length      // lean to the middle
                        if loud * (1 - 0.5 * off) > best { best = loud * (1 - 0.5 * off); from = s }
                    }
                    s += 0.1
                }
            }
            out.clips[i].start = from
            out.clips[i].end = from + len
        }
        out.id = Project(name: "").id
        out.name = "\(p.name) · \(clock(target))"
        out.created = Date().timeIntervalSince1970
        out.updated = out.created
        return out
    }
}
