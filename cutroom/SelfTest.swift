// ./cutroom --selftest <project.json> <out dir>
// Builds, seeks and exports a real project without a window. Reads the project, writes only to out dir.

import AVFoundation
import AppKit
import CoreImage

enum SelfTest {
    static func run() -> Never {
        let args = CommandLine.arguments, i = args.firstIndex(of: "--selftest")!
        let file = args[i + 1], out = URL(fileURLWithPath: args[i + 2])
        Task {
            do { try await go(file, out); exit(0) } catch { print("FAIL", error); exit(1) }
        }
        RunLoop.main.run()
        exit(1)
    }

    static func ms(_ t: ContinuousClock.Instant) -> String { "\(Int((ContinuousClock.now - t) / .milliseconds(1))) ms" }

    static func shot(_ b: Built, _ t: Double, _ url: URL) async throws {
        let g = AVAssetImageGenerator(asset: b.composition)
        g.videoComposition = b.video
        g.requestedTimeToleranceBefore = .zero
        g.requestedTimeToleranceAfter = .zero
        let img = try await g.image(at: Engine.time(t)).image
        try NSBitmapImageRep(cgImage: img).representation(using: .jpeg, properties: [:])!.write(to: url)
    }

    static func go(_ file: String, _ out: URL) async throws {
        try FileManager.default.createDirectory(at: out, withIntermediateDirectories: true)
        var p = try JSONDecoder().decode(Project.self, from: Data(contentsOf: URL(fileURLWithPath: file)))
        var t0 = ContinuousClock.now
        let fresh = await Media.probeAll(p.assets.map { ($0.path, $0.id) })
        print("probe \(p.assets.count) files: \(ms(t0)), unreadable \(fresh.filter { $0 == nil }.count)")
        for (i, a) in fresh.enumerated() { if let a { p.assets[i] = a } }
        t0 = .now
        var b = try await Engine.build(p, live: false)
        print("first build \(p.clips.count) clips: \(ms(t0)), \(clock(b.duration)), size \(b.video.renderSize), fps \(p.frameRate), missing \(b.missing)")
        t0 = .now
        b = try await Engine.build(p, live: false)
        print("rebuild after an edit: \(ms(t0))")
        print("composition length off by \(b.composition.duration.seconds - b.duration)")
        let valid = try await b.video.isValid(for: b.composition, timeRange: CMTimeRange(start: .zero, duration: b.composition.duration), validationDelegate: nil)
        print("video composition valid: \(valid)")

        // A short cut that covers the hard cases: video, photo, zoom, moving keyframes, mute, 9:16.
        let by = Dictionary(p.assets.map { ($0.id, $0) }, uniquingKeysWith: { a, _ in a })
        let vids = p.clips.filter { by[$0.asset]!.still == false && by[$0.asset]!.exists && $0.length > 3 }
        let pics = p.clips.filter { by[$0.asset]!.still && by[$0.asset]!.exists }
        var q = p
        q.clips = []
        for (n, c) in vids.prefix(3).enumerated() {
            var c = c
            c.end = c.start + 2
            if n == 1 { c.keys = [Key(t: c.start, scale: 1, x: 0, y: 0.5), Key(t: c.end, scale: 2.5, x: 1, y: 0.5)]; c.ease = true }
            if n == 2 { c.mute = true }
            q.clips.append(c)
        }
        if var s = pics.first { s.id = "still"; s.start = 0; s.end = 2; s.scale = 1.5; s.x = 0; s.y = 0; q.clips.insert(s, at: min(1, q.clips.count)) }
        for aspect in [Aspect.source, .tall, .wide] {
            q.aspect = aspect
            let qb = try await Engine.build(q, live: false)
            let tag = aspect.rawValue.replacingOccurrences(of: ":", with: "x")
            for t in stride(from: 0.5, to: qb.duration, by: 1.0) { try await shot(qb, t, out.appendingPathComponent(String(format: "%@-%03.1f.jpg", tag, t))) }
            let url = out.appendingPathComponent("export-\(tag).mp4")
            try? FileManager.default.removeItem(at: url)
            t0 = .now
            try await Engine.export(q, to: url, fourK: false, hevc: false) { _ in }
            print("export \(tag) \(qb.duration)s: \(ms(t0))")
        }
    }
}

// CUTROOM_DIR=<scratch> CUTROOM_UITEST=<out dir> ./cutroom
// CUTROOM_PART=edit, play or files runs one part of it, so they can run side by side.
// Drives the real window with real events (never the user's pointer) and photographs it.
@MainActor enum UITest {
    static var bad = 0
    static func check(_ what: String, _ ok: Bool, _ note: String = "") {
        if !ok { bad += 1 }
        print(ok ? "ok  " : "FAIL", what, note)
    }
    static func wait(_ s: Double) async { try? await Task.sleep(for: .seconds(s)) }

    static func startIfAsked() {
        guard let out = ProcessInfo.processInfo.environment["CUTROOM_UITEST"] else { return }
        setlinebuf(stdout)
        Task { await run(URL(fileURLWithPath: out)); print("failures: \(bad)"); fflush(stdout); exit(bad == 0 ? 0 : 1) }
    }

    static func files(_ e: Editor, _ snap: (String) -> Void) async {
        func settle() async { while e.busy != nil || e.exporting != nil || e.loading { await wait(0.05) } }
        if let old = e.older.first(where: { p in p.assets.first.map { !$0.exists } ?? false }) {
            let before = try? Data(contentsOf: Store.diskscope.appendingPathComponent(old.id + ".json"))
            e.bringIn(old)
            await settle()
            await wait(1.5)
            check("DiskScope project comes in whole", e.clips.count == old.clips.count && e.project?.id != old.id, "\(e.clips.count) clips")
            check("missing files are counted", !e.missing.isEmpty, "\(e.missing.count) of \(e.assets.count)")
            check("the original is untouched", before == (try? Data(contentsOf: Store.diskscope.appendingPathComponent(old.id + ".json"))))
            snap("9-missing")
        }
        guard let small = e.library.first(where: { $0.name == "small" }) else { return check("test project", false) }
        let paths = small.clips.prefix(3).compactMap { c in small.assets.first { $0.id == c.asset }?.path }
        e.close()
        e.create()
        e.add(paths.map { URL(fileURLWithPath: $0) } + [URL(fileURLWithPath: "/etc/hosts")])
        await settle()
        await wait(1)
        check("adding files fills the timeline", e.clips.count == 3 && e.assets.count == 3)
        e.trim(0, head: false, to: 3)
        e.endTrim(0, head: false)
        e.trim(1, head: false, to: 3)
        e.endTrim(1, head: false)
        await wait(0.5)
        snap("10-added")
        let id = e.project!.id, want = e.total
        e.export(fourK: false, hevc: true)
        await settle()
        if let url = e.lastExport, let s = await Source(path: url.path) {
            check("export from the app", abs(s.duration - want) < 0.1 && s.audio != nil, "\(s.duration)s of \(want), \(url.path)")
        } else { check("export from the app", false, e.notice ?? "") }
        e.close()
        check("saved to disk", e.library.first { $0.id == id }?.clips.count == 3)
    }

    static func run(_ out: URL) async {
        try? FileManager.default.createDirectory(at: out, withIntermediateDirectories: true)
        await wait(1.5)
        let e = Editor.shared
        guard let w = NSApp.windows.first(where: { $0.isVisible }) else { return check("window", false) }
        w.setContentSize(NSSize(width: 1360, height: 860))
        func snap(_ n: String) {
            let p = Process()
            p.executableURL = URL(fileURLWithPath: "/usr/sbin/screencapture")
            p.arguments = ["-x", "-o", "-l\(w.windowNumber)", out.appendingPathComponent(n + ".png").path]
            try? p.run()
            p.waitUntilExit()
        }
        func mouse(_ v: NSView, _ type: NSEvent.EventType, _ p: CGPoint) {
            w.sendEvent(NSEvent.mouseEvent(with: type, location: v.convert(p, to: nil), modifierFlags: [], timestamp: ProcessInfo.processInfo.systemUptime,
                                           windowNumber: w.windowNumber, context: nil, eventNumber: 0, clickCount: 1, pressure: 1)!)
        }
        func drag(_ v: NSView, _ a: CGPoint, _ b: CGPoint, mid: () async -> Void = {}) async {
            mouse(v, .leftMouseDown, a)
            for i in 1...20 {
                let k = Double(i) / 20
                mouse(v, .leftMouseDragged, CGPoint(x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k))
                await wait(0.016)
            }
            await mid()
            mouse(v, .leftMouseUp, b)
        }
        func key(_ s: String, _ code: UInt16) {
            _ = e.key(NSEvent.keyEvent(with: .keyDown, location: .zero, modifierFlags: [], timestamp: 0, windowNumber: w.windowNumber, context: nil,
                                       characters: s, charactersIgnoringModifiers: s, isARepeat: false, keyCode: code)!)
        }
        await wait(1.5)
        snap("1-home")
        guard let small = e.library.first(where: { $0.name == "small" }), let big = e.library.first(where: { $0.name == "big" }) else { return check("test projects", false) }

        let part = ProcessInfo.processInfo.environment["CUTROOM_PART"]
        let tl = e.timeline, y0 = 100.0
        if part == "files" { return await files(e, snap) }
        if part != "play" {
        e.open(small)
        await wait(2.5)
        snap("2-open")
        let y = y0
        func mid(_ i: Int) -> Double { 16 + (e.starts[i] + e.clips[i].length / 2) * (tl.bounds.width - 32) / e.total }
        let ids = e.clips.map(\.id)

        mouse(tl, .leftMouseDown, CGPoint(x: mid(1), y: y))
        mouse(tl, .leftMouseUp, CGPoint(x: mid(1), y: y))
        await wait(0.4)
        check("click selects and seeks", e.selection == [ids[1]] && e.index(at: e.time) == 1)

        await drag(tl, CGPoint(x: mid(1), y: y), CGPoint(x: mid(3) + 20, y: y)) { snap("3-reorder") }
        await wait(0.6)
        check("drag reorders", e.clips.map(\.id) == [ids[0], ids[2], ids[3], ids[1]] + ids[4...], "\(e.clips.map { ids.firstIndex(of: $0.id)! })")
        e.undo()
        await wait(0.5)
        check("undo restores order", e.clips.map(\.id) == ids)

        let len = e.clips[0].length, right = 16 + len * (tl.bounds.width - 32) / e.total
        await drag(tl, CGPoint(x: right - 4, y: y), CGPoint(x: right - 64, y: y)) { await wait(0.4); snap("4-trim") }
        await wait(0.6)
        check("trim end shortens", e.clips[0].length < len - 0.2, "\(len) -> \(e.clips[0].length)")
        e.undo()
        check("trim is one undo step", abs(e.clips[0].length - len) < 0.001)
        await wait(0.5)

        e.seek(len / 2)
        key("s", 1)
        await wait(0.5)
        check("S splits", e.clips.count == ids.count + 1 && abs(e.total - e.clips.reduce(0) { $0 + $1.length }) < 0.001)
        key("\u{7f}", 51)
        await wait(0.5)
        check("Delete removes", e.clips.count == ids.count && abs(e.clips[0].length - len / 2) < 0.02)

        e.seek(0.5)
        e.setAspect(.tall)
        await wait(1)
        let st = e.stage, c = CGPoint(x: st.canvas.midX, y: st.canvas.midY)
        let x0 = e.clips[0].x
        print("     stage hit:", w.contentView!.hitTest(w.contentView!.superview!.convert(st.convert(c, to: nil), from: nil)).map { "\(type(of: $0))" } ?? "nil", "canvas", st.canvas)
        await drag(st, c, CGPoint(x: c.x + 50, y: c.y))
        check("dragging the picture reframes", e.clips[0].x < x0, "\(x0) -> \(e.clips[0].x)")
        e.seek(0.1)
        key("k", 40)
        e.seek(0.8)
        await drag(st, c, CGPoint(x: c.x - 80, y: c.y))
        check("second keyframe lands on its own", e.clips[0].keys.count == 2)
        await wait(0.5)
        snap("5-tall-keys")
        }
        if part == "edit" { return }

        e.open(big)
        await wait(3)
        e.selection = [e.clips[2].id]
        e.seek(e.starts[2] + 1)
        await wait(1)
        snap("6-big-fit")
        for _ in 0..<12 { tl.zoom(1.6) }
        await wait(4)
        snap("7-big-zoomed")
        var worst = 0.0, sum = 0.0
        for _ in 0..<60 {
            let t0 = CACurrentMediaTime()
            tl.zoom(0.93)
            tl.display()
            let d = (CACurrentMediaTime() - t0) * 1000
            worst = max(worst, d)
            sum += d
        }
        check("timeline redraw under 8 ms with \(e.clips.count) clips", sum / 60 < 8, String(format: "avg %.1f, worst %.1f ms", sum / 60, worst))

        // Play straight through a cut and watch for stalls.
        e.seek(e.starts[3] - 1.5)
        await wait(1)
        e.play()
        var last = e.time, stall = 0.0, since = CACurrentMediaTime(), began = since
        let from = e.time
        began = CACurrentMediaTime()
        while e.time == from, CACurrentMediaTime() - began < 1 { await wait(0.004) }
        print("     starts playing after", Int((CACurrentMediaTime() - began) * 1000), "ms")
        began = CACurrentMediaTime()
        since = began
        while CACurrentMediaTime() - began < 4 {
            await wait(0.008)
            if e.time != last { stall = max(stall, CACurrentMediaTime() - since); since = CACurrentMediaTime(); last = e.time }
        }
        check("plays across a 4K cut", e.time - from > 3.6 && stall < 0.15, String(format: "moved %.2fs in 4s, longest gap %.0f ms", e.time - from, stall * 1000))
        e.pause()

        // The buttons in the title bar strip must still take clicks.
        let root = w.contentView!
        let home = CGPoint(x: 104, y: root.isFlipped ? 28 : root.bounds.height - 28)
        mouse(root, .leftMouseDown, home)
        mouse(root, .leftMouseUp, home)
        await wait(1.2)
        check("All projects button works", e.project == nil)
        snap("8-home-after")
    }
}
