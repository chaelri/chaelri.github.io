// The friends for chats Charlie runs by hand in the island: one for Claude, one for Gemini. They stand beside Comet. Drawn in friend.js.
// The island writes ~/bling/friends.json: [{ai, id, name, state: working|waiting|done, since}]. No chats of that AI, no friend.
import SwiftUI
import WebKit

private final class Friend: NSObject, WKScriptMessageHandler {
    static let size = NSSize(width: 720, height: 290), middle = NSPoint(x: 360, y: 70)   // the friend's middle, from the bottom left
    let ai: String
    var order: Int
    private let pill = PillState()
    private var panel: NSPanel?, web: WKWebView?, ready = false, up = false, leaving = false, open = false, overAt = Date.distantPast, sent = "", list: [[String: Any]] = []
    private var doneAt: Date?, doneKey = "", tucked = false
    var visible: Bool { up && !leaving }
    private var grabbed: (mouse: NSPoint, at: NSPoint, moved: Bool)?
    private var at = NSPoint.zero, screen = NSRect.zero, side: CGFloat = 1, builder = 0
    var below: () -> NSPanel? = { nil }
    // where Charlie put it; nil means it stays beside Comet
    private var pin: NSPoint? {
        get { prefs.object(forKey: "friend.\(ai).x") == nil ? nil : NSPoint(x: prefs.double(forKey: "friend.\(ai).x"), y: prefs.double(forKey: "friend.\(ai).y")) }
        set { if let p = newValue { prefs.set(Double(p.x), forKey: "friend.\(ai).x"); prefs.set(Double(p.y), forKey: "friend.\(ai).y") } else { prefs.removeObject(forKey: "friend.\(ai).x"); prefs.removeObject(forKey: "friend.\(ai).y") } }
    }
    init(_ ai: String, _ order: Int) { self.ai = ai; self.order = order }

    private func js(_ s: String) { web?.evaluateJavaScript(s) }
    private func build() {
        let cfg = WKWebViewConfiguration(), f = NSRect(origin: .zero, size: Self.size); cfg.userContentController.add(self, name: "friend")
        let w = WKWebView(frame: f, configuration: cfg), p = Panel(contentRect: f, styleMask: [.borderless, .nonactivatingPanel], backing: .buffered, defer: false)
        w.setValue(false, forKey: "drawsBackground")
        p.isOpaque = false; p.backgroundColor = .clear; p.hasShadow = false; p.level = .statusBar; p.hidesOnDeactivate = false; p.isReleasedWhenClosed = false
        p.collectionBehavior = [.canJoinAllSpaces, .fullScreenAuxiliary, .stationary, .ignoresCycle]
        p.ignoresMouseEvents = true; p.appearance = NSAppearance(named: .darkAqua)
        let back = NSView(frame: f), pane = NSHostingView(rootView: Pill(s: pill)); pane.frame = f; back.addSubview(pane); back.addSubview(w)
        let grip = Grip(frame: f); grip.grab = { [weak self] in self?.grab() }; grip.drag = { [weak self] in self?.drag() }; grip.drop = { [weak self] in self?.letGo() }; back.addSubview(grip); p.contentView = back
        let page = URL(fileURLWithPath: repo + "/tools/skydive/comet/friend.html")
        var u = URLComponents(url: page, resolvingAgainstBaseURL: false)!; u.fragment = ai
        w.loadFileURL(u.url!, allowingReadAccessTo: page.deletingLastPathComponent())
        panel = p; web = w
    }
    private func hide() {
        if up, !leaving { leaving = true; if pin == nil { place(at, animate: true) }; js("leave()") }
    }
    private func key(_ chats: [[String: Any]]) -> String {
        chats.compactMap { c -> String? in
            guard let id = c["id"] as? String else { return nil }
            return "\(id)@\((c["since"] as? NSNumber)?.intValue ?? 0)"
        }.sorted().joined(separator: ",")
    }
    func wake() {
        if !list.isEmpty, doneAt == nil, !doneKey.isEmpty { doneAt = Date(); update(list) }
    }
    func tuck(_ on: Bool) {
        guard tucked != on else { return }
        tucked = on
        if on { hide() } else if !list.isEmpty { update(list) }
    }
    func update(_ chats: [[String: Any]]) {
        list = chats
        if chats.isEmpty || tucked { doneAt = nil; doneKey = ""; hide(); return }
        if chats.allSatisfy({ ($0["state"] as? String) == "done" }) {
            let k = key(chats)
            if k != doneKey { doneKey = k; doneAt = Date() }
            if doneAt == nil { hide(); return }
            if let at = doneAt, Date().timeIntervalSince(at) >= 6, !open, grabbed == nil, Date().timeIntervalSince(overAt) >= 1 {
                doneAt = nil; hide(); return
            }
        } else {
            doneAt = nil; doneKey = ""
        }
        if panel == nil { build() }
        guard ready, !leaving else { return }
        if let d = try? JSONSerialization.data(withJSONObject: list, options: .sortedKeys), let s = String(data: d, encoding: .utf8), s != sent { sent = s; js("show(\(s))") }
        guard !up else { return }
        up = true; place(pin ?? at); panel?.orderFrontRegardless(); if let b = below(), b.isVisible { b.orderFrontRegardless() }
        js("come()"); DispatchQueue.main.asyncAfter(deadline: .now() + 0.05) { [weak self] in self?.settle() }
    }
    private func place(_ p: NSPoint, animate: Bool = false) {
        guard let panel else { return }
        let o = NSPoint(x: p.x - Self.middle.x, y: p.y - Self.middle.y)
        guard animate else { panel.setFrameOrigin(o); return }
        NSAnimationContext.runAnimationGroup { c in c.duration = 0.45; c.timingFunction = CAMediaTimingFunction(controlPoints: 0.2, 1.3, 0.4, 1); panel.animator().setFrame(NSRect(origin: o, size: Self.size), display: true) }
    }
    private var here: NSPoint { NSPoint(x: (panel?.frame.minX ?? 0) + Self.middle.x, y: (panel?.frame.minY ?? 0) + Self.middle.y) }
    // beside Comet, after Builder if he is out on that side
    private var spot: NSPoint {
        let first: CGFloat = builder != 0 && CGFloat(builder) == side ? 290 : 128
        return NSPoint(x: at.x + side * (first + CGFloat(order) * 116), y: at.y - 11)
    }
    private func settle() {
        guard up, !leaving, grabbed == nil else { return }
        var p = pin ?? spot
        let vf = NSScreen.screens.first { $0.frame.contains(p) }?.visibleFrame ?? screen
        if vf.width > 0 { p.x = max(vf.minX + 50, min(vf.maxX - 50, p.x)); p.y = max(vf.minY + 70, min(vf.maxY - 60, p.y)) }
        if hypot(p.x - here.x, p.y - here.y) > 2 { place(p, animate: true) }
    }
    func follow(_ p: NSPoint, on vf: NSRect) {
        let moved = at != p; at = p; screen = vf
        let right = vf.maxX - p.x, left = p.x - vf.minX, need: CGFloat = 480
        if (side > 0 ? right : left) < need { side = right >= need || right >= left ? 1 : -1 }
        if moved, up, !leaving, pin == nil, grabbed == nil { place(spot) }
    }
    func beat(_ m: NSPoint, robot: Bool, builder b: Int, order o: Int) {
        if b != builder || o != order { builder = b; order = o; settle() }
        guard up, !leaving, let f = panel?.frame else { return }
        let x = m.x - f.minX, y = m.y - f.minY, on = CGRect(x: 320, y: 14, width: 80, height: 100).contains(CGPoint(x: x, y: y))
        let onHim = !robot && (grabbed != nil || on)
        if panel?.ignoresMouseEvents == onHim { panel?.ignoresMouseEvents = !onHim }
        guard grabbed == nil else { return }
        if !robot, on || open && pill.rect.contains(CGPoint(x: x, y: Self.size.height - y)) { overAt = Date() }
        let want = Date().timeIntervalSince(overAt) < 0.2
        if want != open {
            open = want
            if want {
                let vf = NSScreen.screens.first { $0.frame.contains(here) }?.visibleFrame ?? screen
                let minX = vf.width > 0 ? vf.minX + 12 - f.minX : 0
                let maxX = vf.width > 0 ? vf.maxX - 12 - f.minX - 344 : Self.size.width - 344
                let px = Int(round(max(minX, min(maxX, Self.middle.x - 172))))
                js("open(true, \(px))")
                panel?.orderFrontRegardless()
            } else {
                js("open(false)")
            }
        }
    }
    private func grab() { grabbed = (NSEvent.mouseLocation, here, false); overAt = .distantPast; note("\(ai) friend picked up") }
    private func drag() {
        guard var g = grabbed else { return }
        let m = NSEvent.mouseLocation, dx = m.x - g.mouse.x, dy = m.y - g.mouse.y
        if !g.moved { guard hypot(dx, dy) > 4 else { return }; g.moved = true; grabbed = g; if open { open = false; js("open(false)") } }
        place(NSPoint(x: g.at.x + dx, y: g.at.y + dy))
    }
    private func letGo() {
        let moved = grabbed?.moved == true; grabbed = nil
        guard moved else { return }
        let p = here; note("\(ai) friend put down at \(Int(p.x)),\(Int(p.y))")
        pin = hypot(p.x - at.x, p.y - at.y) < 150 ? nil : p   // put back next to Comet: it follows him again
        settle()
    }
    func userContentController(_ c: WKUserContentController, didReceive m: WKScriptMessage) {
        guard let b = m.body as? [String: Any] else { return }
        func n(_ k: String) -> Double { (b[k] as? NSNumber)?.doubleValue ?? 0 }
        switch b["t"] as? String {
        case "ready": ready = true; sent = ""; up = false; leaving = false; update(list)
        case "gone": up = false; leaving = false; sent = ""; panel?.orderOut(nil); if !list.isEmpty, !tucked { update(list) }
        case "pill":
            let on = b["on"] as? Bool ?? false
            if on { pill.rect = CGRect(x: n("x"), y: n("y"), width: n("w"), height: n("h")); pill.tip = n("tip") }
            withAnimation(on ? .timingCurve(0.2, 1.35, 0.4, 1, duration: 0.42) : .timingCurve(0.55, -0.1, 0.9, 0.5, duration: 0.22)) { pill.on = on }
        default: break
        }
    }
}

final class Friends {
    private let all = [Friend("claude", 0), Friend("gemini", 1)]
    private var readAt = Date.distantPast, chats: [[String: Any]] = [], helloTill = Date.distantPast
    // "show me your partners": out to say hello even with nothing running; a friend with real chats keeps showing those
    func hello() { helloTill = Date().addingTimeInterval(6); readAt = .distantPast; for f in all { f.wake() } }
    var below: () -> NSPanel? = { nil } { didSet { for f in all { f.below = below } } }
    func follow(_ p: NSPoint, on vf: NSRect) { for f in all { f.follow(p, on: vf) } }
    func beat(_ m: NSPoint, robot: Bool, builder: Int, hidden: Bool = false) {
        for f in all { f.tuck(hidden) }
        if Date().timeIntervalSince(readAt) > 0.7 {
            readAt = Date()
            let data = FileManager.default.contents(atPath: NSHomeDirectory() + "/bling/friends.json")
            chats = data.flatMap { try? JSONSerialization.jsonObject(with: $0) as? [[String: Any]] } ?? []
            if Date() < helloTill { for f in all where !chats.contains(where: { $0["ai"] as? String == f.ai }) { chats.append(["ai": f.ai, "id": "hello", "name": "Just saying hi", "state": "hello", "since": 0]) } }
            for f in all { f.update(chats.filter { $0["ai"] as? String == f.ai && ($0["state"] as? String) != "done" }) }
        }
        // the one friend that is out takes the first place
        let claude = all[0].visible
        for (i, f) in all.enumerated() { f.beat(m, robot: robot, builder: builder, order: i == 1 && claude ? 1 : 0) }
    }
}
