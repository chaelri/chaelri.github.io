// The partner's window: jobs that go on without Comet, shown next to him. Drawn in partner.js.
import SwiftUI
import WebKit

final class PillState: ObservableObject { @Published var rect = CGRect.zero; @Published var on = false; @Published var tip: CGFloat = 60 }
struct Pill: View {   // the same glass as Comet's box, without the arrow
    @ObservedObject var s: PillState
    var body: some View {
        let shape = RoundedRectangle(cornerRadius: 39, style: .continuous), a = UnitPoint(x: s.rect.width > 1 ? s.tip / s.rect.width : 0.5, y: 0.5)
        ZStack(alignment: .topLeading) {
            Color.clear
            ZStack {
                if s.on {
                    Color.clear.glassEffect(.regular.tint(.black.opacity(0.62)), in: shape)
                        .overlay { RoundedRectangle(cornerRadius: 24, style: .continuous).fill(.black.opacity(0.4)).padding(12).blur(radius: 9).clipShape(shape) }
                        .overlay {   // the same blue light Comet's box catches, from the top
                            Color.clear.overlay {
                                Ellipse().fill(EllipticalGradient(stops: [.init(color: Color(red: 0.26, green: 0.52, blue: 0.96).opacity(0.28), location: 0), .init(color: Color(red: 0.61, green: 0.45, blue: 0.80).opacity(0.10), location: 0.55), .init(color: Color(red: 0.61, green: 0.45, blue: 0.80).opacity(0), location: 1)]))
                                    .frame(width: 360, height: 168).position(x: s.rect.width / 2, y: 0)
                            }.clipShape(shape).allowsHitTesting(false)
                        }
                        .transition(.scale(scale: 0.2, anchor: a).combined(with: .opacity))
                }
            }.frame(width: s.rect.width, height: s.rect.height).offset(x: s.rect.minX, y: s.rect.minY)
        }.environment(\.colorScheme, .dark).ignoresSafeArea()
    }
}

// Sits over the page to take the mouse: the drop can be picked up and put anywhere.
final class Grip: NSView {
    var grab: () -> Void = {}, drag: () -> Void = {}, drop: () -> Void = {}
    override func acceptsFirstMouse(for event: NSEvent?) -> Bool { true }
    override func mouseDown(with e: NSEvent) { grab() }
    override func mouseDragged(with e: NSEvent) { drag() }
    override func mouseUp(with e: NSEvent) { drop() }
}

final class Partner: NSObject, WKScriptMessageHandler {
    private let size = NSSize(width: 600, height: 240), pill = PillState()
    private var panel: NSPanel?, web: WKWebView?, ready = false, up = false, leaving = false, open = false, overAt = Date.distantPast
    private var dir = 1, at = NSPoint.zero, sent = "", list: [[String: Any]] = [], movedAt = Date.distantPast
    static var visit: () -> Void = {}   // "show me your partner"
    private var visiting = false, tucked = false
    var onSplit: (Int) -> Void = { _ in }, onBack: () -> Void = {}
    var below: () -> NSPanel? = { nil }
    // where Charlie put him (the middle of the drop, on screen); nil means he stays beside Comet
    private var pin: NSPoint? {
        get { prefs.object(forKey: "mateX") == nil ? nil : NSPoint(x: prefs.double(forKey: "mateX"), y: prefs.double(forKey: "mateY")) }
        set { if let p = newValue { prefs.set(Double(p.x), forKey: "mateX"); prefs.set(Double(p.y), forKey: "mateY") } else { prefs.removeObject(forKey: "mateX"); prefs.removeObject(forKey: "mateY") } }
    }
    private var grabbed: (mouse: NSPoint, drop: NSPoint, moved: Bool)?
    private var inDrop: CGFloat { dir > 0 ? 216 : 384 }   // the drop's middle inside the window, from the left
    private var dropAt: NSPoint { NSPoint(x: (panel?.frame.minX ?? 0) + inDrop, y: (panel?.frame.minY ?? 0) + 136) }
    var out: Int { up && (pin == nil || visiting) ? dir : 0 }   // which side of Comet he is taking up
    var moving: Bool { visiting || Date().timeIntervalSince(movedAt) < 3 }   // Comet stays in sight while he hands it over or takes it back

    private func js(_ s: String) { web?.evaluateJavaScript(s) }
    private func build() {
        let cfg = WKWebViewConfiguration(), f = NSRect(origin: .zero, size: size); cfg.userContentController.add(self, name: "partner")
        let w = WKWebView(frame: f, configuration: cfg), p = Panel(contentRect: f, styleMask: [.borderless, .nonactivatingPanel], backing: .buffered, defer: false)
        w.setValue(false, forKey: "drawsBackground")
        p.isOpaque = false; p.backgroundColor = .clear; p.hasShadow = false; p.level = .statusBar; p.hidesOnDeactivate = false; p.isReleasedWhenClosed = false
        p.collectionBehavior = [.canJoinAllSpaces, .fullScreenAuxiliary, .stationary, .ignoresCycle]
        p.ignoresMouseEvents = true   // takes the mouse only while it is on the drop, so he never takes a click from the app behind him
        p.appearance = NSAppearance(named: .darkAqua)
        let back = NSView(frame: f), pane = NSHostingView(rootView: Pill(s: pill)); pane.frame = f; back.addSubview(pane); back.addSubview(w)
        let grip = Grip(frame: f); grip.grab = { [weak self] in self?.grab() }; grip.drag = { [weak self] in self?.drag() }; grip.drop = { [weak self] in self?.letGo() }; back.addSubview(grip); p.contentView = back
        let page = URL(fileURLWithPath: repo + "/tools/skydive/comet/partner.html"); w.loadFileURL(page, allowingReadAccessTo: page.deletingLastPathComponent())
        panel = p; web = w
    }
    func tuck(_ on: Bool) {
        guard tucked != on else { return }
        tucked = on
        if on { if up, !leaving, !visiting { leaving = true; js("leave()") } }
        else if !list.isEmpty { update(list) }
    }
    // once a second, with everything that is going on without Comet
    func update(_ jobs: [[String: Any]]) {
        list = jobs
        if jobs.isEmpty || tucked { if up, !leaving, !visiting { leaving = true; if tucked || pin == nil { js("leave()") } else { movedAt = Date(); home() } }; return }
        if panel == nil { build() }
        guard ready, !leaving else { return }
        send(); guard !up else { return }
        split()
        if pin != nil { DispatchQueue.main.asyncAfter(deadline: .now() + 2) { [weak self] in self?.settle() } }   // born beside Comet, then off to his own spot
    }
    private func split() {
        up = true; movedAt = Date(); beside(); move(); panel?.orderFrontRegardless(); if let b = below(), b.isVisible { b.orderFrontRegardless() }
        js("split(\(dir))"); onSplit(dir)
    }
    // out for a moment to say hello, then back into Comet; with jobs going, he is already out, so just open his box
    func hello() {
        if up { peek(3); return }
        visiting = true
        if panel == nil { build() } else if ready { greet() }
    }
    private func greet() {
        sent = ""; js("jobs([])"); split()
        DispatchQueue.main.asyncAfter(deadline: .now() + 5) { [weak self] in
            guard let self else { return }
            self.visiting = false; self.update(self.list)
        }
    }
    private func send() {
        guard let d = try? JSONSerialization.data(withJSONObject: list, options: .sortedKeys), let s = String(data: d, encoding: .utf8), s != sent else { return }
        sent = s; js("jobs(\(s))")
    }
    private var screen = NSRect.zero
    func follow(_ p: NSPoint, on vf: NSRect) {
        at = p; screen = vf
        guard up, pin != nil, !leaving else { if !leaving { beside() }; if up { move() }; return }
    }
    // which side of Comet has room for him
    private func beside() {
        let need: CGFloat = 540, r = screen.maxX - at.x, l = at.x - screen.minX
        if (dir > 0 ? r : l) < need { face(r >= need || r >= l ? 1 : -1) }
    }
    private func face(_ d: Int) { if d != dir { dir = d; if up { js("side(\(d),true)") } } }
    private func move() { panel?.setFrameOrigin(NSPoint(x: at.x - (dir > 0 ? 60 : 540), y: at.y - 110)) }
    private func place(drop p: NSPoint, animate: Bool = false) {
        guard let panel else { return }
        let o = NSPoint(x: p.x - inDrop, y: p.y - 136)
        guard animate else { return panel.setFrameOrigin(o) }
        NSAnimationContext.runAnimationGroup { c in c.duration = 0.45; c.timingFunction = CAMediaTimingFunction(name: .easeInEaseOut); panel.animator().setFrame(NSRect(origin: o, size: panel.frame.size), display: true) }
    }
    // to his own spot, with the box opening toward the side of the screen that has room
    private func settle() {
        guard up, !leaving, grabbed == nil, var p = pin else { return }
        let vf = NSScreen.screens.first { $0.frame.contains(p) }?.visibleFrame ?? screen
        p.x = max(vf.minX + 60, min(vf.maxX - 60, p.x)); p.y = max(vf.minY + 110, min(vf.maxY - 60, p.y))
        let now = dropAt; face(vf.maxX - p.x >= 384 ? 1 : -1); place(drop: now); place(drop: p, animate: true)
    }
    // done: back to Comet first, then into him
    private func home() {
        beside(); let now = dropAt; place(drop: now); movedAt = Date()
        place(drop: NSPoint(x: at.x + CGFloat(dir) * 156, y: at.y + 26), animate: true)
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.5) { [weak self] in self?.movedAt = Date(); self?.js("leave()") }
    }
    private func grab() { grabbed = (NSEvent.mouseLocation, dropAt, false); overAt = .distantPast; note("partner picked up") }
    private func drag() {
        guard var g = grabbed else { return }
        let m = NSEvent.mouseLocation, dx = m.x - g.mouse.x, dy = m.y - g.mouse.y
        if !g.moved { guard hypot(dx, dy) > 4 else { return }; g.moved = true; grabbed = g; if open { open = false; js("open(false)") } }
        place(drop: NSPoint(x: g.drop.x + dx, y: g.drop.y + dy))
    }
    private func letGo() {
        defer { grabbed = nil }
        guard grabbed?.moved == true else { return }
        let p = dropAt; note("partner put down at \(Int(p.x)),\(Int(p.y))")
        // put back next to Comet: he follows him again
        if hypot(p.x - at.x, p.y - at.y) < 190 { pin = nil; grabbed = nil; face(p.x >= at.x ? 1 : -1); place(drop: p); beside(); let o = NSPoint(x: at.x - (dir > 0 ? 60 : 540), y: at.y - 110); place(drop: NSPoint(x: o.x + inDrop, y: o.y + 136), animate: true) }
        else { pin = p; grabbed = nil; settle() }
    }
    func beat(_ m: NSPoint, robot: Bool, hidden: Bool = false) {
        tuck(hidden)
        guard up, !leaving, let f = panel?.frame else { return }
        let x = m.x - f.minX, y = f.maxY - m.y, bx = inDrop, now = Date()
        let onHim = !robot && (grabbed != nil || hypot(x - bx, y - 104) < 50 || CGRect(x: bx - 50, y: 154, width: 100, height: 34).contains(CGPoint(x: x, y: y)))
        if panel?.ignoresMouseEvents == onHim { panel?.ignoresMouseEvents = !onHim }
        guard grabbed == nil else { return }
        if !robot, hypot(x - bx, y - 104) < 50 || CGRect(x: bx - 50, y: 154, width: 100, height: 34).contains(CGPoint(x: x, y: y)) || open && pill.rect.contains(CGPoint(x: x, y: y)) { overAt = now }
        let want = now.timeIntervalSince(overAt) < 0.18 && !moving
        if want != open { open = want; js("open(\(want))") }
    }
    func peek(_ secs: Double) { overAt = Date().addingTimeInterval(secs) }   // to look at it without a mouse
    func snap(_ path: String) { web?.takeSnapshot(with: nil) { i, _ in if let r = i?.tiffRepresentation, let b = NSBitmapImageRep(data: r) { try? b.representation(using: .png, properties: [:])?.write(to: URL(fileURLWithPath: path)) } } }
    func userContentController(_ c: WKUserContentController, didReceive m: WKScriptMessage) {
        guard let b = m.body as? [String: Any] else { return }
        func n(_ k: String) -> Double { (b[k] as? NSNumber)?.doubleValue ?? 0 }
        switch b["t"] as? String {
        case "ready": ready = true; sent = ""; up = false; leaving = false; if visiting { greet() }; update(list)
        case "gone": up = false; leaving = false; sent = ""; panel?.orderOut(nil); onBack(); if !list.isEmpty, !tucked { update(list) }
        case "pill":
            let on = b["on"] as? Bool ?? false, r = CGRect(x: n("x"), y: n("y"), width: n("w"), height: n("h"))
            if on { pill.rect = r; pill.tip = n("tip") }
            withAnimation(on ? .timingCurve(0.2, 1.35, 0.4, 1, duration: 0.42) : .timingCurve(0.55, -0.1, 0.9, 0.5, duration: 0.22)) { pill.on = on }
        default: break
        }
    }
}

// Long work that lives on its own (drive-put-folder.mjs, job.py). Each keeps one small file here; nobody has to wait for it.
enum Handoffs {
    static let dir = NSHomeDirectory() + "/Library/Application Support/Comet/handoffs"
    static func all() -> [[String: Any]] {
        ((try? FileManager.default.contentsOfDirectory(atPath: dir)) ?? []).filter { $0.hasSuffix(".json") }.sorted().compactMap { f in
            guard let d = FileManager.default.contents(atPath: dir + "/" + f), var j = try? JSONSerialization.jsonObject(with: d) as? [String: Any], j["id"] is String else { return nil }
            // it ended without a word (the Mac was off, or it was killed)
            if j["state"] as? String == "running", !alive(j) { j["state"] = "failed"; j["error"] = "It was cut off."; j["ended"] = j["updated"] }
            return j
        }
    }
    static func alive(_ j: [String: Any]) -> Bool {
        guard let p = (j["pid"] as? NSNumber)?.int32Value, p > 1, kill(p, 0) == 0 else { return false }
        var b = [CChar](repeating: 0, count: 4096); guard proc_pidpath(p, &b, 4096) > 0 else { return false }
        let s = String(cString: b); return s.contains("node") || s.lowercased().contains("python")   // the number may belong to something else by now
    }
    static func time(_ j: [String: Any], _ k: String) -> Double { (j[k] as? NSNumber)?.doubleValue ?? 0 }
    static func card(_ j: [String: Any]) -> [String: Any] {
        var o: [String: Any] = ["t0": time(j, "started")]; if j["ended"] != nil { o["t1"] = time(j, "ended") }
        for k in ["id", "label", "to", "doing", "state", "done", "total", "bps", "unit", "error"] where j[k] != nil { o[k] = j[k] }
        o["files"] = (j["files"] as? [[String: Any]] ?? []).map { [$0["name"] ?? "", $0["size"] ?? 0, $0["done"] ?? 0] }
        return o
    }
}
extension App {
    func partnerBeat() {
        let now = Date().timeIntervalSince1970 * 1000; var cards: [[String: Any]] = [], told = prefs.stringArray(forKey: "toldHandoffs") ?? []
        for j in Handoffs.all() {
            let st = j["state"] as? String ?? "", ended = Handoffs.time(j, "ended"), key = "\(j["id"]!)@\(Int(Handoffs.time(j, "started")))"
            if st == "running" || now - ended < (st == "failed" ? 20000 : 8000) { cards.append(Handoffs.card(j)) }
            guard st != "running", !told.contains(key) else { continue }
            told = (told + [key]).suffix(60); prefs.set(told, forKey: "toldHandoffs")
            guard st != "stopped", now - ended < 12 * 3600 * 1000 else { continue }
            let name = j["label"] as? String ?? "It", n = (j["files"] as? [Any])?.count ?? 0, place = (j["to"] as? String).map { " on **\($0)**" } ?? ""
            let s = Side(Brain(.side), name); s.bad = st == "failed"; s.end = Date()
            s.answer = s.bad ? "**\(name) stopped** before the end. \(j["error"] as? String ?? "")" : n > 0 ? "**\(name)**: all \(n) files are\(place) and match the originals. Nothing was deleted." : "**\(name)** is finished."
            sides.append(s); recent = (recent + [("Side job", name, s.answer!)]).suffix(12); logChat(name, s.answer!, "Side job"); note("handoff \(st): \(name)")
        }
        for s in sides where s.checks == nil {
            let end = s.end.map { Date().timeIntervalSince($0) }
            guard s.answer == nil || end! < 5 && s.end!.timeIntervalSince(s.at) > 2 else { continue }
            cards.append(["id": s.id, "label": s.q.prefix(1).uppercased() + s.q.dropFirst().prefix(140), "doing": s.answer == nil ? s.now : s.bad ? "It did not work" : "Finished", "state": s.answer == nil ? "running" : s.bad ? "failed" : "done", "t0": s.at.timeIntervalSince1970 * 1000, "t1": s.end.map { $0.timeIntervalSince1970 * 1000 } ?? 0])
        }
        partner.update(cards)
    }
    // "stop the side jobs" means these too
    func stopHandoffs() -> Int { Handoffs.all().filter { $0["state"] as? String == "running" && Handoffs.alive($0) }.reduce(0) { n, j in kill((j["pid"] as! NSNumber).int32Value, SIGTERM) == 0 ? n + 1 : n } }
}
