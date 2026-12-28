// Our Skydive: real OS-level Mac control with exact coordinates from Accessibility.
// Every action verifies its target first and stops the whole run on the first failure.
import AppKit
import ApplicationServices
import Foundation

struct Fail: Error { let msg: String }
let t0 = Date()
var appName = "Google Chrome"
var windowTitle: String? = nil

// MARK: AX helpers
func attr(_ e: AXUIElement, _ n: String) -> CFTypeRef? {
    var v: CFTypeRef?
    return AXUIElementCopyAttributeValue(e, n as CFString, &v) == .success ? v : nil
}
func str(_ e: AXUIElement, _ n: String) -> String { (attr(e, n) as? String) ?? "" }
func els(_ e: AXUIElement, _ n: String) -> [AXUIElement] { (attr(e, n) as? [AXUIElement]) ?? [] }
func el(_ e: AXUIElement, _ n: String) -> AXUIElement? {
    guard let v = attr(e, n), CFGetTypeID(v) == AXUIElementGetTypeID() else { return nil }
    return (v as! AXUIElement)
}
func frame(_ e: AXUIElement) -> CGRect? {
    guard let v = attr(e, "AXFrame"), CFGetTypeID(v) == AXValueGetTypeID() else { return nil }
    var r = CGRect.zero
    return AXValueGetValue(v as! AXValue, .cgRect, &r) ? r : nil
}
func pidOf(_ e: AXUIElement) -> pid_t { var p: pid_t = 0; AXUIElementGetPid(e, &p); return p }

func targetApp() throws -> (NSRunningApplication, AXUIElement) {
    let q = appName.lowercased()
    if ["osascript", "system events", "securityagent", "usernotificationcenter"].contains(q) { throw Fail(msg: "only Charlie answers that dialog") }
    // .regular skips headless Chromes and helper processes
    let apps = NSWorkspace.shared.runningApplications.filter {
        ($0.localizedName?.lowercased() == q || $0.bundleIdentifier?.lowercased() == q) && $0.activationPolicy != .prohibited
    }
    guard let a = apps.first(where: { $0.activationPolicy == .regular }) ?? apps.first else { throw Fail(msg: "app not running: \(appName)") }
    let ax = AXUIElementCreateApplication(a.processIdentifier)
    AXUIElementSetMessagingTimeout(ax, 3)
    return (a, ax)
}
func targetWindow(_ ax: AXUIElement) throws -> AXUIElement {
    let wins = els(ax, "AXWindows")
    if let t = windowTitle?.lowercased() {
        guard let w = wins.first(where: { str($0, "AXTitle").lowercased().contains(t) }) else {
            throw Fail(msg: "no \(appName) window titled \"\(windowTitle!)\"; open: \(wins.map { str($0, "AXTitle") })")
        }
        return w
    }
    guard let w = el(ax, "AXFocusedWindow") ?? el(ax, "AXMainWindow") ?? wins.first else { throw Fail(msg: "\(appName) has no window") }
    return w
}
func poll<T>(_ secs: Double, _ f: () throws -> T?) rethrows -> T? {
    let end = Date().addingTimeInterval(secs)
    while true {
        if let v = try f() { return v }
        if Date() > end { return nil }
        usleep(40000)
    }
}
// Bring the target to the front and prove it, so keys can never land in another app.
func front() throws {
    let (a, ax) = try targetApp()
    // focus counts when it is on the window itself or on a dialog attached to it
    func holds(_ w: AXUIElement) -> Bool {
        guard let f = el(ax, "AXFocusedWindow") else { return false }
        if CFEqual(f, w) || related(f, w) { return true }
        return str(f, "AXIdentifier") == "open-panel" && (els(w, "AXSheets") + els(w, "AXChildren")).contains { CFEqual($0, f) }
    }
    func isFront() -> Bool { (attr(ax, "AXFrontmost") as? Bool) == true }
    func want() -> AXUIElement? { try? targetWindow(ax) }
    if isFront(), let w = want(), windowTitle == nil || holds(w) { return }
    // windows on another Space are invisible to Accessibility, so activate the app before looking for one
    if !isFront() { AXUIElementSetAttributeValue(ax, "AXFrontmost" as CFString, kCFBooleanTrue); a.activate() }
    guard poll(2, { isFront() ? true : nil }) != nil else { throw Fail(msg: "\(appName) did not come to the front; nothing was sent") }
    if poll(1, { want() }) == nil, let bar = el(ax, "AXMenuBar") {
        // still elsewhere: the app's Window menu ends with a list of its windows, and picking one jumps to its Space
        for m in els(bar, "AXChildren") where str(m, "AXTitle") == "Window" {
            let names = els(m, "AXChildren").flatMap { els($0, "AXChildren") }, last = names.lastIndex { str($0, "AXTitle").isEmpty } ?? -1
            let open = names[(last + 1)...]
            let pick = windowTitle.map { t in names.first { str($0, "AXTitle").lowercased().contains(t.lowercased()) } } ?? open.first
            if let pick { AXUIElementPerformAction(pick, "AXPress" as CFString) }
        }
    }
    guard let w = poll(3, { want() }) else { _ = try targetWindow(ax); return }
    AXUIElementPerformAction(w, "AXRaise" as CFString)
    if windowTitle != nil {
        AXUIElementSetAttributeValue(w, "AXMain" as CFString, kCFBooleanTrue)
        guard poll(2, { holds(w) ? true : nil }) != nil else { throw Fail(msg: "window \"\(windowTitle!)\" did not take focus; nothing was sent") }
    }
    // wait out the Space slide: the window must stop moving
    var last = frame(w); _ = poll(1.5) { () -> Bool? in usleep(60000); let n = frame(w); defer { last = n }; return n == last ? true : nil }
}

// MARK: finding
struct Hit { let e: AXUIElement; let role: String; let label: String; let rect: CGRect; let exact: Bool }
let actionable: Set<String> = ["AXButton", "AXLink", "AXTextField", "AXTextArea", "AXMenuItem", "AXCheckBox", "AXRadioButton",
                               "AXPopUpButton", "AXMenuButton", "AXComboBox", "AXTab", "AXDisclosureTriangle", "AXSlider"]
let labelAttrs = ["AXTitle", "AXDescription", "AXValue", "AXPlaceholderValue", "AXHelp", "AXIdentifier"]

func walk(_ root: AXUIElement, _ visit: (AXUIElement, String, [String]) -> Bool) {
    let names = (["AXRole", "AXChildren"] + labelAttrs) as CFArray
    var stack = [root], n = 0
    while let e = stack.popLast(), n < 40000 {
        n += 1
        var out: CFArray?
        guard AXUIElementCopyMultipleAttributeValues(e, names, [], &out) == .success, let v = out as? [AnyObject], v.count == 8 else { continue }
        if !visit(e, v[0] as? String ?? "", v[2...].compactMap { $0 as? String }) { return }
        if let kids = v[1] as? [AXUIElement] { stack.append(contentsOf: kids.reversed()) }
    }
}
func wakeWebTree(_ ax: AXUIElement) {
    // Chrome and Electron only build the page tree once a client asks for it
    AXUIElementSetAttributeValue(ax, "AXManualAccessibility" as CFString, kCFBooleanTrue)
    if appName.lowercased().contains("chrome"), (attr(ax, "AXEnhancedUserInterface") as? Bool) != true {
        AXUIElementSetAttributeValue(ax, "AXEnhancedUserInterface" as CFString, kCFBooleanTrue)
    }
}
// Another Space hides the window from Accessibility (Island popping up does this), so come back to it once.
func reachWindow() throws -> AXUIElement {
    let (_, ax) = try targetApp()
    wakeWebTree(ax)
    if let w = try? targetWindow(ax) { return w }
    try front()
    return try targetWindow(ax)
}
func search(_ text: String, role: String?) throws -> [Hit] {
    let w = try reachWindow()
    let q = text.lowercased()
    var hits: [Hit] = []
    walk(w) { e, r, labels in
        if let role, r.lowercased() != role.lowercased(), r.lowercased() != "ax" + role.lowercased() { return true }
        if let l = labels.first(where: { $0.lowercased() == q }) ?? labels.first(where: { $0.lowercased().contains(q) }),
           let f = frame(e), !hits.contains(where: { CFEqual($0.e, e) || ($0.role == r && $0.label == l && $0.rect == f) }) {
            hits.append(Hit(e: e, role: r, label: l, rect: f, exact: l.lowercased() == q))
        }
        return true
    }
    if hits.contains(where: { $0.rect.width > 1 && $0.rect.height > 1 }) { hits = hits.filter { $0.rect.width > 1 && $0.rect.height > 1 } }
    // a button beats the text inside it; an exact label beats a partial one
    if hits.contains(where: { actionable.contains($0.role) }) { hits = hits.filter { actionable.contains($0.role) } }
    if hits.contains(where: { $0.exact }) { hits = hits.filter { $0.exact } }
    return hits
}
func show(_ h: Hit) -> String {
    "\(h.role) \"\(h.label.prefix(60))\" center=\(Int(h.rect.midX)),\(Int(h.rect.midY)) rect=\(Int(h.rect.minX)),\(Int(h.rect.minY)) \(Int(h.rect.width))x\(Int(h.rect.height))"
}
func pageURL() throws -> String {
    var u = ""
    walk(try reachWindow()) { e, r, _ in
        if r == "AXWebArea", let v = attr(e, "AXURL") as? URL { u = v.absoluteString; return false }
        return true
    }
    return u
}
// The visible page as short text, grouped by role: a fraction of the tokens of a screenshot.
func readPage(text: Bool, max: Int, onlyNew: Bool = false) throws -> String {
    let w = try reachWindow()
    let win = frame(w) ?? .infinite
    var root = w, url = ""
    walk(w) { e, r, _ in if r == "AXWebArea" { root = e; url = (attr(e, "AXURL") as? URL)?.absoluteString ?? ""; return false }; return true }
    var order: [String] = [], groups: [String: [String]] = [:]
    walk(root) { e, r, labels in
        guard actionable.contains(r) || r == "AXHeading" || (text && r == "AXStaticText") else { return true }
        guard let l = labels.first(where: { !$0.trimmingCharacters(in: .whitespaces).isEmpty }), let f = frame(e), r == "AXHeading" || (f.width > 1 && f.height > 1), win.intersects(f) else { return true }
        let t = String(l.replacingOccurrences(of: "\n", with: " ").prefix(text && r == "AXStaticText" ? 300 : 60)), k = String(r.dropFirst(2)).lowercased()
        if groups[k] == nil { order.append(k); groups[k] = [] }
        if !groups[k]!.contains(t) { groups[k]!.append(t) }
        return true
    }
    order = order.filter { !["link", "statictext"].contains($0) } + order.filter { ["link", "statictext"].contains($0) } // long lists last, so a cut loses the least
    // remember what was shown, so --new can say only what changed on the same page
    let page = appName + " " + (url.components(separatedBy: CharacterSet(charactersIn: "?#")).first ?? ""), seenFile = NSTemporaryDirectory() + "skydive-seen-\(text ? "text" : "plain").json"
    let old = (try? Data(contentsOf: URL(fileURLWithPath: seenFile))).flatMap { try? JSONSerialization.jsonObject(with: $0) } as? [String: Any]
    if let j = try? JSONSerialization.data(withJSONObject: ["page": page, "groups": groups]) { try? j.write(to: URL(fileURLWithPath: seenFile), options: .atomic) }
    var out = url.isEmpty ? [] : ["url: \(url)"]
    if onlyNew, let old, old["page"] as? String == page, let was = old["groups"] as? [String: [String]] {
        for k in order + was.keys.filter({ groups[$0] == nil }).sorted() {
            let now = groups[k] ?? [], before = was[k] ?? [], add = now.filter { !before.contains($0) }, cut = before.filter { !now.contains($0) }
            if !add.isEmpty { out.append("+ \(k): " + add.joined(separator: " | ")) }
            if !cut.isEmpty { out.append("- \(k): " + (cut.count > 8 ? "\(cut.count) gone" : cut.joined(separator: " | "))) }
        }
        if out.count <= 1 { out.append("nothing changed") }
    } else { out += order.map { "\($0): " + groups[$0]!.joined(separator: " | ") } }
    let all = out.joined(separator: "\n")
    return all.count > max ? all.prefix(max) + "\n... cut at \(max) characters" : all
}
func one(_ text: String, role: String?, nth: Int?, wait: Double) throws -> Hit {
    let hits = try poll(wait) { () -> [Hit]? in let h = try search(text, role: role); return h.isEmpty ? nil : h } ?? []
    if hits.isEmpty { throw Fail(msg: "not found in \(appName): \"\(text)\". If it shows on screen it may be painted, not labelled: try ocr, then clicktext") }
    if let nth { guard nth >= 1, nth <= hits.count else { throw Fail(msg: "only \(hits.count) matches for \"\(text)\"") }; return hits[nth - 1] }
    if hits.count > 1 { throw Fail(msg: "\(hits.count) matches for \"\(text)\", add --nth or --role:\n" + hits.prefix(12).enumerated().map { "  \($0 + 1). \(show($1))" }.joined(separator: "\n")) }
    return hits[0]
}

// MARK: input
var held: CGPoint? = nil
func post(_ e: CGEvent) { if e.type != .mouseMoved { actedAt = Date().timeIntervalSince1970 }; e.setIntegerValueField(.eventSourceUserData, value: magic); e.post(tap: .cghidEventTap) }
func mouse(_ t: CGEventType, _ p: CGPoint, clicks: Int64 = 1) {
    let right = t == .rightMouseDown || t == .rightMouseUp
    let e = CGEvent(mouseEventSource: nil, mouseType: t, mouseCursorPosition: p, mouseButton: right ? .right : .left)!
    if t != .mouseMoved { e.setIntegerValueField(.mouseEventClickState, value: clicks) }
    if t == .leftMouseDown { held = p } else if t == .leftMouseUp { held = nil }
    post(e)
}
// A short eased arc instead of a jump: Charlie can follow it, and pages get real hover events.
var startedFromComet = false
func cometOrigin() -> CGPoint? {
    let path = NSHomeDirectory() + "/bling/comet-pos.json"
    guard let d = FileManager.default.contents(atPath: path),
          let j = try? JSONSerialization.jsonObject(with: d) as? [String: Any],
          let x = (j["x"] as? NSNumber)?.doubleValue,
          let y = (j["y"] as? NSNumber)?.doubleValue else { return nil }
    return CGPoint(x: x, y: y)
}
func glide(_ to: CGPoint, drag: Bool = false) {
    var from = CGEvent(source: nil)?.location ?? to
    if !drag, !startedFromComet, let s = NSScreen.screens.first {
        startedFromComet = true
        from = cometOrigin() ?? CGPoint(x: s.frame.midX, y: 74)
        mouse(.mouseMoved, from)
        usleep(16000)
    }
    let d = hypot(to.x - from.x, to.y - from.y), secs = drag ? min(0.09, 0.035 + d / 18000) : min(0.28, 0.10 + d / 6000), n = max(1, Int(secs * 120))
    let bend = min(24, d * 0.03), nx = d > 0 ? -(to.y - from.y) / d : 0, ny = d > 0 ? (to.x - from.x) / d : 0
    for i in 1...n {
        let t = Double(i) / Double(n), e = 1 - pow(1 - t, 2), arc = sin(e * .pi) * bend
        let p = i == n ? to : CGPoint(x: from.x + (to.x - from.x) * e + nx * arc, y: from.y + (to.y - from.y) * e + ny * arc)
        if !drag, charlieBusy { return }
        if d > 1 || i == n { mouse(drag ? .leftMouseDragged : .mouseMoved, p) }
        usleep(UInt32(secs / Double(n) * 1_000_000))
    }
}
func related(_ a: AXUIElement, _ b: AXUIElement) -> Bool {
    func up(_ x: AXUIElement, _ y: AXUIElement) -> Bool {
        var c: AXUIElement? = x
        for _ in 0..<60 { guard let e = c else { return false }; if CFEqual(e, y) { return true }; c = el(e, "AXParent") }
        return false
    }
    return up(a, b) || up(b, a)
}
// What is really under this point right now? Refuse if it is another app or another element.
func guardPoint(_ p: CGPoint, expect: AXUIElement?) throws {
    let (a, _) = try targetApp()
    var why = "nothing there"
    let ok: Bool? = poll(0.8) {
        var hit: AXUIElement?
        guard AXUIElementCopyElementAtPosition(AXUIElementCreateSystemWide(), Float(p.x), Float(p.y), &hit) == .success, let hit else { return nil }
        let hp = pidOf(hit)
        if hp != a.processIdentifier {
            why = "covered by \(NSRunningApplication(processIdentifier: hp)?.localizedName ?? "pid \(hp)")"; return nil
        }
        let anonGroup = str(hit, "AXRole") == "AXGroup" && str(hit, "AXTitle").isEmpty && str(hit, "AXDescription").isEmpty
        if let expect, !anonGroup, !related(hit, expect) { why = "covered by \(str(hit, "AXRole")) \"\(str(hit, "AXTitle"))\(str(hit, "AXDescription"))\""; return nil }
        return true
    }
    if ok == nil { throw Fail(msg: "refusing to click \(Int(p.x)),\(Int(p.y)): \(why)") }
}
enum Press { case none, left, right, double }
func press(_ kind: Press, _ p: CGPoint) {
    switch kind {
    case .none: break
    case .left: mouse(.leftMouseDown, p); usleep(12000); mouse(.leftMouseUp, p)
    case .right: mouse(.rightMouseDown, p); usleep(20000); mouse(.rightMouseUp, p)
    case .double: for n in 1...2 { mouse(.leftMouseDown, p, clicks: Int64(n)); usleep(20000); mouse(.leftMouseUp, p, clicks: Int64(n)); usleep(40000) }
    }
}
func clickAt(_ p: CGPoint, _ kind: Press) throws {
    try front()
    repeat { glide(p) } while try giveWay()
    try guardPoint(p, expect: nil)
    var hit: AXUIElement?
    if kind != .none, AXUIElementCopyElementAtPosition(AXUIElementCreateSystemWide(), Float(p.x), Float(p.y), &hit) == .success, let hit { try lock(hit) }
    press(kind, p)
}
// Moves onto the element and returns the point once it has stopped moving and nothing covers it.
func reach(_ h: Hit) throws -> CGPoint {
    var r = try settle(h)
    for _ in 0..<12 {
        let s = Date()
        glide(CGPoint(x: r.midX, y: r.midY))
        // Chrome's position updates lag up to ~100ms; Mac apps answer at once
        usleep(UInt32(max(0, (appName.contains("Chrome") ? 0.1 : 0.05) - Date().timeIntervalSince(s)) * 1_000_000))
        let gave = try giveWay(), n = frame(h.e) ?? r
        if n == r, !gave { break }
        r = n
    }
    let p = CGPoint(x: r.midX, y: r.midY)
    try guardPoint(p, expect: h.e)
    return p
}
// Lists re-sort while loading: a refused attempt pressed nothing, so look the label up again and retry.
func reach(_ text: String, role: String?, nth: Int?, wait: Double) throws -> (Hit, CGPoint) {
    try front()
    var h = try one(text, role: role, nth: nth, wait: wait)
    for left in (0..<5).reversed() {
        do { return (h, try reach(h)) } catch let f as Fail {
            if left == 0 { throw f }
            usleep(200000); h = try one(text, role: role, nth: nth, wait: wait)
        }
    }
    throw Fail(msg: "unreachable")
}
func settle(_ h: Hit) throws -> CGRect {
    let (_, ax) = try targetApp()
    let main = frame(try targetWindow(ax)) ?? .infinite
    // in full screen Chrome draws its tabs and toolbar as separate windows above the main one
    let areas = [main] + els(ax, "AXWindows").compactMap(frame).filter { $0.minX == main.minX && $0.width == main.width }
    func visible(_ r: CGRect) -> Bool { areas.contains { $0.contains(CGPoint(x: r.midX, y: r.midY)) } }
    var r = frame(h.e) ?? h.rect
    if !visible(r) || r.width <= 1 || r.height <= 1 {
        AXUIElementPerformAction(h.e, "AXScrollToVisible" as CFString)
        var last = r, still = 0
        _ = poll(0.6) { () -> Bool? in let n = frame(h.e) ?? last; still = n == last && visible(n) ? still + 1 : 0; last = n; return still > 1 ? true : nil }
        r = last
    }
    guard visible(r), r.width > 1, r.height > 1 else { throw Fail(msg: "off screen: \(show(h))") }
    return r
}
let codes: [String: CGKeyCode] = ["enter": 36, "return": 36, "tab": 48, "space": 49, "delete": 51, "esc": 53, "left": 123, "right": 124, "down": 125, "up": 126,
    "a": 0, "s": 1, "d": 2, "f": 3, "h": 4, "g": 5, "z": 6, "x": 7, "c": 8, "v": 9, "b": 11, "q": 12, "w": 13, "e": 14, "r": 15, "y": 16, "t": 17,
    "o": 31, "u": 32, "i": 34, "p": 35, "l": 37, "j": 38, "k": 40, "n": 45, "m": 46,
    "1": 18, "2": 19, "3": 20, "4": 21, "5": 23, "6": 22, "7": 26, "8": 28, "9": 25, "0": 29, "-": 27, "=": 24, "[": 33, "]": 30, ";": 41, "'": 39, ",": 43, ".": 47, "/": 44, "`": 50,
    "home": 115, "end": 119, "pageup": 116, "pagedown": 121, "fwddelete": 117]
var ownKeys = false   // set while Skydive uses Enter inside a dialog it opened itself
func key(_ combo: String) throws {
    try front()
    var parts = combo.lowercased().split(separator: "+").map(String.init)
    guard let k = parts.popLast(), let code = codes[k] else { throw Fail(msg: "unknown key: \(combo)") }
    try giveWay()
    if !ownKeys { try lockKey(k, parts) }
    var fl: CGEventFlags = []
    for m in parts {
        switch m { case "cmd": fl.insert(.maskCommand); case "shift": fl.insert(.maskShift); case "alt", "opt": fl.insert(.maskAlternate); case "ctrl": fl.insert(.maskControl)
        default: throw Fail(msg: "unknown modifier: \(m)") }
    }
    if painted() {
        let real: [(CGKeyCode, CGEventFlags)] = [(55, .maskCommand), (56, .maskShift), (58, .maskAlternate), (59, .maskControl)]
        return press(code, real.filter { fl.contains($0.1) })
    }
    for down in [true, false] {
        let e = CGEvent(keyboardEventSource: nil, virtualKey: code, keyDown: down)!
        e.flags = fl; post(e); usleep(8000)
    }
}
func focused() throws -> AXUIElement? { let (_, ax) = try targetApp(); return el(ax, "AXFocusedUIElement") }
let editable: Set<String> = ["AXTextField", "AXTextArea", "AXComboBox", "AXSearchField"]
// Types as unicode, so the clipboard is never touched.
func type(_ s: String) throws {
    if s.contains("\n") { throw Fail(msg: "a line break could send a message; use type, then key shift+enter, then type") }
    try giveWay()
    try front()
    guard let f = poll(1, { () -> AXUIElement? in if let e = try? focused(), editable.contains(str(e, "AXRole")) { return e }; return nil }) else {
        throw Fail(msg: "no text box is focused; nothing typed")
    }
    for ch in s {
        if try giveWay(), try focused().map({ CFEqual($0, f) }) != true { throw Fail(msg: "Charlie took over while typing and the text box lost focus; the text is half typed") }
        let u = Array(String(ch).utf16)
        for down in [true, false] {
            let e = CGEvent(keyboardEventSource: nil, virtualKey: 0, keyDown: down)!
            e.flags = []; e.keyboardSetUnicodeString(stringLength: u.count, unicodeString: u); post(e)
        }
        usleep(1500)
    }
    guard poll(2, { str(f, "AXValue").contains(s) ? true : nil }) != nil else { throw Fail(msg: "typed, but the box reads \"\(str(f, "AXValue").prefix(80))\"") }
}

// Wheel events go to whatever is under the pointer, so put it over the target window first.
func scroll(_ dir: String, _ amount: Double, over: CGPoint?) throws {
    try front()
    let f = frame(try reachWindow()) ?? .zero
    let p = over ?? CGPoint(x: f.midX, y: f.midY)
    glide(p)
    try guardPoint(p, expect: nil)
    guard ["up", "down"].contains(dir) else { throw Fail(msg: "scroll up|down [points]") }
    var left = Int32(amount)
    while left > 0 {
        let d = min(left, 120); left -= d
        post(CGEvent(scrollWheelEvent2Source: nil, units: .pixel, wheelCount: 1, wheel1: dir == "down" ? -d : d, wheel2: 0, wheel3: 0)!)
        usleep(7000)
    }
    usleep(120000)
}
// A tab he already has is shown instead of a second one: the same address, or for a bare site address any tab of that site.
func showTab(_ url: String) -> Bool {
    func plain(_ s: String) -> String { s.replacingOccurrences(of: #"^https?://(www\.)?"#, with: "", options: .regularExpression).replacingOccurrences(of: #"/$"#, with: "", options: .regularExpression) }
    guard appName == "Google Chrome", url.hasPrefix("http"), !NSRunningApplication.runningApplications(withBundleIdentifier: "com.google.Chrome").isEmpty else { return false }
    let script = """
    on run argv
    set want to item 1 of argv
    set bare to want does not contain "/"
    tell application "Google Chrome"
    repeat with w in windows
    if mode of w is "normal" then
    set i to 0
    repeat with t in tabs of w
    set i to i + 1
    set u to URL of t
    repeat with p in {"https://www.", "https://", "http://www.", "http://"}
    if u starts with p then
    if (length of u) > (length of p) then set u to text ((length of p) + 1) thru -1 of u
    exit repeat
    end if
    end repeat
    if u is want or u is (want & "/") or (bare and u starts with (want & "/")) then
    set active tab index of w to i
    set index of w to 1
    activate
    return "yes"
    end if
    end repeat
    end if
    end repeat
    end tell
    return "no"
    end run
    """
    let p = Process(), out = Pipe(); p.executableURL = URL(fileURLWithPath: "/usr/bin/osascript"); p.arguments = ["-e", script, plain(url)]; p.standardOutput = out; p.standardError = FileHandle.nullDevice
    guard (try? p.run()) != nil else { return false }
    let said = out.fileHandleForReading.readDataToEndOfFile(); p.waitUntilExit()
    return String(decoding: said, as: UTF8.self).hasPrefix("yes")
}
func open(_ target: String) throws {
    if showTab(target) { return }
    let p = Process(); p.executableURL = URL(fileURLWithPath: "/usr/bin/open")
    if target.contains("://") { p.arguments = ["-a", appName, target] }
    else { appName = target; windowTitle = nil; p.arguments = ["-a", target] }
    try p.run(); p.waitUntilExit()
    guard p.terminationStatus == 0 else { throw Fail(msg: "could not open \(target)") }
    guard poll(8, { (try? front()) != nil && (try? reachWindow()) != nil ? true : nil }) != nil else { throw Fail(msg: "\(appName) has no window after opening") }
}

// Any menu bar command by name, e.g. "File > Export as PDF". No pointer needed.
func menu(_ path: String) throws {
    try front()
    let (_, ax) = try targetApp()
    func norm(_ t: String) -> String { t.lowercased().replacingOccurrences(of: "...", with: "").replacingOccurrences(of: "…", with: "").trimmingCharacters(in: .whitespaces) }
    guard var at = el(ax, "AXMenuBar") else { throw Fail(msg: "\(appName) has no menu bar") }
    let steps = path.components(separatedBy: ">").map(norm)
    for (i, s) in steps.enumerated() {
        let kids = i == 0 ? els(at, "AXChildren") : els(at, "AXChildren").flatMap { els($0, "AXChildren") }
        guard let k = kids.first(where: { norm(str($0, "AXTitle")) == s }) else {
            throw Fail(msg: "no menu item \"\(s)\"; there is: " + kids.map { str($0, "AXTitle") }.filter { !$0.isEmpty }.joined(separator: " | "))
        }
        at = k
    }
    guard steps.count > 1 else { throw Fail(msg: "use \"Menu > Item\"") }
    guard (attr(at, "AXEnabled") as? Bool) != false else { throw Fail(msg: "menu item is greyed out: \(path)") }
    try giveWay()
    try lock([str(at, "AXTitle")], role: "AXMenuItem")
    AXUIElementPerformAction(at, "AXPress" as CFString)
    usleep(60000)
}
func tabs() throws -> [AXUIElement] {
    var out: [AXUIElement] = [], stack = [try reachWindow()]
    while let e = stack.popLast() {
        if str(e, "AXRole") == "AXWebArea" { continue }
        if str(e, "AXSubrole") == "AXTabButton" { if !out.contains(where: { CFEqual($0, e) }) { out.append(e) }; continue }
        stack.append(contentsOf: els(e, "AXChildren").reversed())
    }
    return out
}
func tabName(_ e: AXUIElement) -> String { [str(e, "AXTitle"), str(e, "AXDescription")].first { !$0.isEmpty } ?? "" }
func tabOn(_ e: AXUIElement) -> Bool { (attr(e, "AXValue") as? NSNumber)?.boolValue ?? false }

// MARK: file dialog
func inWindows(_ match: (AXUIElement, String) -> Bool) throws -> AXUIElement? {
    let (_, ax) = try targetApp()
    var found: AXUIElement?
    for w in els(ax, "AXWindows") {
        // the panel is a window itself or a sheet near the top, so do not walk the page
        for e in [w] + els(w, "AXSheets") + els(w, "AXChildren").filter({ str($0, "AXRole") == "AXSheet" }) where match(e, str(e, "AXIdentifier")) { found = e }
        if found != nil { break }
    }
    return found
}
func openPanel() throws -> AXUIElement? { try inWindows { _, id in id == "open-panel" } }
func inside(_ root: AXUIElement, _ id: String) -> AXUIElement? {
    var f: AXUIElement?
    walk(root) { e, _, _ in if str(e, "AXIdentifier") == id { f = e; return false }; return true }
    return f
}
func pickFile(_ path: String) throws {
    ownKeys = true; defer { ownKeys = false }
    let full = (path as NSString).expandingTildeInPath
    guard FileManager.default.fileExists(atPath: full) else { throw Fail(msg: "no such file: \(full)") }
    guard let panel = try poll(4, { try openPanel() }) else { throw Fail(msg: "file dialog never opened; no shortcut was sent") }
    try key("cmd+shift+g")
    guard let box = poll(3, { inside(panel, "PathTextField") }) else { throw Fail(msg: "Go to Folder box did not open") }
    AXUIElementSetAttributeValue(box, "AXValue" as CFString, full as CFString)
    guard poll(1, { str(box, "AXValue") == full ? true : nil }) != nil else { throw Fail(msg: "path box reads \"\(str(box, "AXValue"))\"") }
    usleep(150000)
    try key("enter")
    guard poll(3, { inside(panel, "PathTextField") == nil ? true : nil }) != nil else { throw Fail(msg: "Go to Folder box did not close") }
    guard let ok = poll(3, { () -> AXUIElement? in if let b = inside(panel, "OKButton"), (attr(b, "AXEnabled") as? Bool) == true { return b }; return nil }) else {
        throw Fail(msg: "Open button stayed disabled")
    }
    AXUIElementPerformAction(ok, "AXPress" as CFString)
    guard try poll(4, { try openPanel() == nil ? true : nil }) != nil else { throw Fail(msg: "file dialog did not close") }
}

// MARK: screenshot of one window, even when something covers it
func grab(_ out: String) throws -> (NSImage, CGRect) {
    do { return try grabOnce(out) } catch is Fail {
        // window on another Space or still sliding: bring it back, then try again
        try front()
        var last: Error?
        for _ in 0..<4 { usleep(250000); do { return try grabOnce(out) } catch { last = error } }
        throw last!
    }
}
func grabOnce(_ out: String) throws -> (NSImage, CGRect) {
    let (a, ax) = try targetApp()
    var f = frame(try targetWindow(ax)) ?? .zero
    let list = CGWindowListCopyWindowInfo([.optionAll, .excludeDesktopElements], kCGNullWindowID) as? [[String: Any]] ?? []
    let mine = list.filter { ($0[kCGWindowOwnerPID as String] as? pid_t) == a.processIdentifier && ($0[kCGWindowLayer as String] as? Int) == 0 }
    guard let w = mine.first(where: {
        guard let b = $0[kCGWindowBounds as String] as? NSDictionary, let r = CGRect(dictionaryRepresentation: b) else { return false }
        return abs(r.minX - f.minX) < 2 && abs(r.minY - f.minY) < 2 && abs(r.width - f.width) < 2 && abs(r.height - f.height) < 2
    }), let id = w[kCGWindowNumber as String] as? Int else { throw Fail(msg: "window not found for capture") }
    let scale = NSScreen.screens.first(where: { $0.frame.width >= f.width })?.backingScaleFactor ?? 2
    func capture(_ extra: [String]) throws -> (NSImage, CGSize) {
        let p = Process(); p.executableURL = URL(fileURLWithPath: "/usr/sbin/screencapture"); p.arguments = ["-x", "-o"] + extra + ["-l\(id)", out]; p.standardError = FileHandle.nullDevice
        try p.run(); p.waitUntilExit()
        guard p.terminationStatus == 0, let d = try? Data(contentsOf: URL(fileURLWithPath: out)), let rep = NSBitmapImageRep(data: d), let img = NSImage(data: d) else { throw Fail(msg: "screencapture failed") }
        return (img, CGSize(width: Double(rep.pixelsWide) / scale, height: Double(rep.pixelsHigh) / scale))
    }
    func same(_ s: CGSize, _ r: CGRect) -> Bool { abs(s.width - r.width) < 2 && abs(s.height - r.height) < 2 }
    var (src, size) = try capture([])
    if !same(size, f) {
        // attached windows (full-screen toolbar, sheets) came along: use their true union, or drop them
        let union = mine.filter { ($0[kCGWindowIsOnscreen as String] as? Bool) == true }
            .compactMap { ($0[kCGWindowBounds as String] as? NSDictionary).flatMap { CGRect(dictionaryRepresentation: $0) } }.reduce(f) { $0.union($1) }
        if same(size, union) { f = union } else { (src, size) = try capture(["-a"]) }
        guard same(size, f) else { throw Fail(msg: "picture is \(size) but the window is \(f.size); coordinates would be wrong") }
    }
    return (src, f)
}
func shot(_ out: String, grid: Bool) throws {
    let (src, f) = try grab(out)
    // redraw at 1 image pixel = 1 screen point, so coordinates read straight off the picture
    let rep = NSBitmapImageRep(bitmapDataPlanes: nil, pixelsWide: Int(f.width), pixelsHigh: Int(f.height), bitsPerSample: 8, samplesPerPixel: 4, hasAlpha: true, isPlanar: false, colorSpaceName: .deviceRGB, bytesPerRow: 0, bitsPerPixel: 0)!
    NSGraphicsContext.current = NSGraphicsContext(bitmapImageRep: rep)
    src.draw(in: CGRect(origin: .zero, size: f.size))
    if grid {
        let at: [NSAttributedString.Key: Any] = [.font: NSFont.boldSystemFont(ofSize: 10), .foregroundColor: NSColor.white, .backgroundColor: NSColor.red]
        let line = NSColor.red.withAlphaComponent(0.45)
        var x = (f.minX / 100).rounded(.up) * 100
        while x < f.maxX { line.setFill(); CGRect(x: x - f.minX, y: 0, width: 1, height: f.height).fill(using: .sourceOver); ("\(Int(x))" as NSString).draw(at: CGPoint(x: x - f.minX + 2, y: f.height - 14), withAttributes: at); x += 100 }
        var y = (f.minY / 100).rounded(.up) * 100
        while y < f.maxY { let v = f.height - (y - f.minY); line.setFill(); CGRect(x: 0, y: v, width: f.width, height: 1).fill(using: .sourceOver); ("\(Int(y))" as NSString).draw(at: CGPoint(x: 2, y: v - 14), withAttributes: at); y += 100 }
    }
    NSGraphicsContext.current?.flushGraphics()
    try rep.representation(using: .png, properties: [:])!.write(to: URL(fileURLWithPath: out))
    print("\(out) origin=\(Int(f.minX)),\(Int(f.minY)) size=\(Int(f.width))x\(Int(f.height)) (1px = 1pt)")
}

// MARK: straight into the page or app: no pointer, no picture, and the window can stay behind others
func pressDirect(_ text: String, role: String?, nth: Int?, wait: Double) throws -> Hit {
    let h = try one(text, role: role, nth: nth, wait: wait)
    try lock(h.e, also: h.label)
    var c: AXUIElement? = h.e
    for _ in 0..<6 {   // the words may sit inside the button
        guard let x = c else { break }
        var acts: CFArray?
        if AXUIElementCopyActionNames(x, &acts) == .success, (acts as? [String])?.contains("AXPress") == true, str(x, "AXRole") != "AXWebArea" {
            guard AXUIElementPerformAction(x, "AXPress" as CFString) == .success else { break }
            return h
        }
        c = el(x, "AXParent")
    }
    throw Fail(msg: "\"\(text)\" does not take a direct press; use click")
}
func setDirect(_ text: String, _ value: String, role: String?, nth: Int?, wait: Double) throws {
    let hits = try poll(wait) { () -> [Hit]? in let h = try search(text, role: role).filter { editable.contains($0.role) }; return h.isEmpty ? nil : h } ?? []
    guard let h = nth.map({ $0 >= 1 && $0 <= hits.count ? hits[$0 - 1] : nil }) ?? (hits.count == 1 ? hits[0] : nil) else { throw Fail(msg: hits.isEmpty ? "no text box called \"\(text)\"; use fill" : "\(hits.count) boxes match \"\(text)\", add --nth") }
    AXUIElementSetAttributeValue(h.e, "AXFocused" as CFString, kCFBooleanTrue)
    AXUIElementSetAttributeValue(h.e, "AXValue" as CFString, value as CFString)
    guard poll(0.8, { str(h.e, "AXValue") == value ? true : nil }) != nil else { throw Fail(msg: "the box did not take it (it reads \"\(str(h.e, "AXValue").prefix(60))\"); use fill") }
}

// MARK: commands
func run(_ raw: [String]) throws {
    var a: [String] = [], role: String?, nth: Int?, wait = 3.0, grid = false, text = false, onlyNew = false, at: String?, on: String?, i = 0
    allowed = []
    func val() throws -> String { i += 1; guard i < raw.count else { throw Fail(msg: "missing value for \(raw[i - 1])") }; return raw[i] }
    while i < raw.count {
        switch raw[i] {
        case "--app": appName = try val(); windowTitle = nil
        case "--window": windowTitle = try val()
        case "--role": role = try val()
        case "--nth": nth = Int(try val())
        case "--wait": wait = Double(try val()) ?? wait
        case "--grid": grid = true
        case "--text": text = true
        case "--at": at = try val()
        case "--on": on = try val()
        case "--new": onlyNew = true
        case "--allow": allowed.insert(try val().lowercased())
        default: a.append(raw[i])
        }
        i += 1
    }
    guard let c = a.first else { return }
    func arg(_ n: Int) throws -> String { guard a.count > n else { throw Fail(msg: "\(c) needs more arguments") }; return a[n] }
    func num(_ n: Int) throws -> Double { guard let d = Double(try arg(n)) else { throw Fail(msg: "not a number: \(a[n])") }; return d }
    switch c {
    case "find":
        let h = try search(try arg(1), role: role)
        if h.isEmpty, painted() { let w = try seenWords(a[1]); if !w.isEmpty { return print(w) } }
        if h.isEmpty { throw Fail(msg: "not found in \(appName): \"\(a[1])\"") }
        h.prefix(30).enumerated().forEach { print("\($0 + 1). \(show($1))") }
    case "click" where try search(try arg(1), role: role).isEmpty && painted(): print(try clickSeen(a[1], nth: nth, wait: wait))
    case "items": print(try listItems())
    case "item":
        guard let n = Int(try arg(1)) else { throw Fail(msg: "item needs a number, like: item 3") }
        print(try clickItem(n, word: a.count > 2 ? a[2] : nil, on: on, wait: wait))
    case "phone": try phone(try arg(1)); print("opened \(a[1]) on the iPhone")
    case "click", "hover", "rightclick", "dblclick":
        if c != "hover", c != "rightclick" { try front(); let h = try one(try arg(1), role: role, nth: nth, wait: wait); try lock(h.e, also: h.label) }
        var (h, p) = try reach(try arg(1), role: role, nth: nth, wait: wait)
        while try giveWay() { (h, p) = try reach(try arg(1), role: role, nth: nth, wait: wait) }
        tag("\(["click": "Click", "rightclick": "Right-click", "dblclick": "Double-click"][c] ?? "Point at") \(a[1])")
        press(["click": .left, "rightclick": .right, "dblclick": .double][c] ?? .none, p)
        print("\(c) \(show(h))")
    case "clickxy": try clickAt(CGPoint(x: try num(1), y: try num(2)), .left); print("clicked \(a[1]),\(a[2])")
    case "dragxy":
        // for things with no words, like a slider or a sticker on the mirrored phone
        let from = CGPoint(x: try num(1), y: try num(2)), to = CGPoint(x: try num(3), y: try num(4))
        try front(); repeat { glide(from) } while try giveWay()
        try guardPoint(from, expect: nil); try guardPoint(to, expect: nil)
        mouse(.leftMouseDown, from); usleep(350000)
        for i in 1...30 { let f = CGFloat(i) / 30; mouse(.leftMouseDragged, CGPoint(x: from.x + (to.x - from.x) * f, y: from.y + (to.y - from.y) * f)); usleep(16000) }
        usleep(150000); mouse(.leftMouseUp, to); usleep(100000)
        print("dragged to \(Int(to.x)),\(Int(to.y))")
    case "drag":
        // drag "thing" "place", or drag "thing" by DX DY
        let (_, from) = try reach(try arg(1), role: role, nth: nth, wait: wait)
        let to: CGPoint
        if try arg(2) == "by" { to = CGPoint(x: from.x + (try num(3)), y: from.y + (try num(4))) }
        else { let r = try settle(try one(try arg(2), role: nil, nth: nil, wait: wait)); to = CGPoint(x: r.midX, y: r.midY) }
        try guardPoint(to, expect: nil)
        if ["trash", "bin"].contains(a[2].lowercased()) { try lock(["Delete"], role: "AXButton") }
        mouse(.leftMouseDown, from); usleep(120000)
        glide(CGPoint(x: from.x + (to.x > from.x ? 6 : -6), y: from.y), drag: true)   // a nudge starts the drag before the long move
        glide(to, drag: true); usleep(150000)
        mouse(.leftMouseUp, to); usleep(100000)
        print("dragged to \(Int(to.x)),\(Int(to.y))")
    case "fill":
        let t = try arg(2), (_, p) = try reach(try arg(1), role: role, nth: nth, wait: wait)
        press(.left, p); usleep(20000)
        guard let f = poll(1, { () -> AXUIElement? in if let e = try? focused(), editable.contains(str(e, "AXRole")) { return e }; return nil }) else { throw Fail(msg: "\"\(a[1])\" is not a text box; nothing typed") }
        if !str(f, "AXValue").isEmpty { try key("cmd+a"); try key("delete") }
        if !t.isEmpty { try type(t) }
        print("filled and read back")
    case "press": print("pressed \(show(try pressDirect(try arg(1), role: role, nth: nth, wait: wait)))")
    case "set": try setDirect(try arg(1), try arg(2), role: role, nth: nth, wait: wait); print("set and read back")
    case "menu": try menu(try arg(1)); print("menu \(a[1])")
    case "tabs": print(try tabs().map { (tabOn($0) ? "* " : "  ") + tabName($0).prefix(80) }.joined(separator: "\n"))
    case "tab":
        try front()
        let q = try arg(1).lowercased(), all = try tabs(), m = all.filter { tabName($0).lowercased().contains(q) }
        guard let t = m.first(where: tabOn) ?? m.first else { throw Fail(msg: "no tab with \"\(a[1])\"") }
        if !tabOn(t) { AXUIElementPerformAction(t, "AXPress" as CFString) }
        guard poll(2, { tabOn(t) ? true : nil }) != nil else { throw Fail(msg: "tab did not switch") }
        print("tab \(tabName(t))")
    case "use": appName = try arg(1); windowTitle = nil
    case "ocr":
        let q = a.count > 1 ? a[1] : nil, all = try recognise(q)
        if all.isEmpty { throw Fail(msg: "no text seen" + (q.map { " matching \"\($0)\"" } ?? "")) }
        let t = all.map { "\($0.whole)  @\(Int($0.rect.midX)),\(Int($0.rect.midY))" }.joined(separator: "\n")
        print(t.count > 4000 ? t.prefix(4000) + "\n... cut" : t)
    case "waittext": print("sees \"\(try oneText(try arg(1), nth: nth ?? 1, wait: wait).whole.prefix(60))\"")
    case "clicktext": print(try clickSeen(try arg(1), nth: nth, wait: wait))
    case "windows": print(els(try targetApp().1, "AXWindows").map { str($0, "AXTitle") }.filter { !$0.isEmpty }.joined(separator: "\n"))
    case "done": fx("done"); clearStatus(); endLog()
    case "wait" where painted(): print("sees \"\(try oneText(try arg(1), nth: nth ?? 1, wait: wait).whole.prefix(60))\"")
    case "wait": print("found \(show(try one(try arg(1), role: role, nth: nth ?? 1, wait: wait)))")
    case "assert":
        // exact label only: a partial match can sit in a sidebar or account menu on every page
        let t = try arg(1), q = t.lowercased()
        guard try poll(wait, { try search(t, role: role).contains { $0.exact && $0.label.lowercased() == q } ? true : nil }) != nil else {
            throw Fail(msg: "assert failed, nothing is labelled exactly \"\(t)\"")
        }
        print("assert ok \"\(t)\"")
    case "url":
        guard a.count > 1 else { print(try pageURL()); return }
        guard try poll(wait, { try pageURL().contains(a[1]) ? true : nil }) != nil else { throw Fail(msg: "page is \(try pageURL()), not \"\(a[1])\"") }
        print("url ok \"\(a[1])\"")
    case "scroll":
        // --at "label" scrolls the pane that label sits in
        var over: CGPoint?
        if let at { let r = try settle(try one(at, role: role, nth: nth ?? 1, wait: wait)); over = CGPoint(x: r.midX, y: r.midY) }
        try scroll(try arg(1), a.count > 2 ? try num(2) : 600, over: over); print("scrolled \(a[1])")
    case "open": try open(try arg(1)); print("opened \(a[1])")
    case "sleep": usleep(UInt32(min(try num(1), 30) * 1_000_000))
    case "read" where painted(): print(try readPainted())
    case "read": print(try readPage(text: text, max: 4000, onlyNew: onlyNew))
    case "gone":
        let t = try arg(1)
        guard try poll(wait, { try search(t, role: role).isEmpty ? true : nil }) != nil else { throw Fail(msg: "still there: \"\(t)\"") }
        print("gone \"\(t)\"")
    case "type" where painted(): try pasteText(try arg(1)); print("pasted; check it with read")
    case "type": try type(try arg(1)); print("typed and read back")
    case "key": try key(try arg(1)); print("key \(a[1])")
    case "pickfile": try pickFile(try arg(1)); print("picked \(a[1])")
    case "folder": try folder(try arg(1), pick: a.count > 2 ? a[2] : nil, enter: true); print("Finder shows \(a[1])")
    case "look": try quickLook(try arg(1)); print("looked at \(a[1])")
    case "page": try webPage(try arg(1), look: text); print("Chrome shows \(a[1])")
    case "skim": try skim()
    case "tidy": try tidy(keepPage: a.count > 1 && a[1] == "keep", back: a.count > 2 ? a[2] : nil); print("closed what was opened")
    case "front": try front(); print("\(appName) is in front")
    case "shot": try shot(try arg(1), grid: grid)
    default: throw Fail(msg: "unknown command: \(c)")
    }
}
func split(_ line: String) -> [String] {
    var out: [String] = [], cur = "", q: Character?, any = false
    for ch in line {
        if let k = q { if ch == k { q = nil } else { cur.append(ch) } }
        else if ch == "\"" || ch == "'" { q = ch; any = true }
        else if ch == " " { if any || !cur.isEmpty { out.append(cur) }; cur = ""; any = false }
        else { cur.append(ch) }
    }
    if any || !cur.isEmpty { out.append(cur) }
    return out
}
let looksOnly: Set<String> = ["read", "items", "find", "assert", "url", "wait", "gone", "shot", "tabs", "windows", "sleep", "ocr", "waittext"]
let noPointer: Set<String> = ["press", "set"]
let printsData: Set<String> = ["read", "items", "find", "url", "shot", "tabs", "windows", "ocr"]
func verb(_ args: [String]) -> String {
    var i = 0
    while i < args.count, args[i].hasPrefix("--") { i += ["--grid", "--text", "--new"].contains(args[i]) ? 1 : 2 }
    return i < args.count ? args[i] : ""
}
if CommandLine.arguments.count == 3, CommandLine.arguments[1] == "overlay", let p = pid_t(CommandLine.arguments[2]) { runOverlay(owner: p) }
var step = "", inRun = false
func runLines(_ lines: [String]) throws {
    inRun = true
    setvbuf(stdout, nil, _IOLBF, 0)
    let real = lines.filter { let t = $0.trimmingCharacters(in: .whitespaces); return !t.isEmpty && !t.hasPrefix("#") }.count
    var nth = 0
    for l in lines {
        let line = l.trimmingCharacters(in: .whitespaces)
        if line.isEmpty || line.hasPrefix("#") { continue }
        nth += 1
        step = " at step: \(line)"
        let s = Date(), parts = split(line), v = verb(parts)
        if v == "use", parts.count > 1 { stepInfo["app"] = parts[1] }
        if v != "use", v != "done" { detail(parts, nth, real); status(true, describe(parts)) }
        // steps that return data print it; the rest only need their time
        let keep = dup(1)
        if !printsData.contains(v) { fflush(stdout); let null = open("/dev/null", O_WRONLY); dup2(null, 1); close(null) }
        defer { close(keep) }
        do { if !looksOnly.contains(v), !noPointer.contains(v) { try giveWay() }; try run(parts) } catch { fflush(stdout); dup2(keep, 1); throw error }
        fflush(stdout); dup2(keep, 1)
        logStep(line, app: appName, verb: v)
        if v != "use" { print(String(format: "ok %.2fs ", Date().timeIntervalSince(s)) + line.prefix(70)) }
    }
    print(String(format: "all steps passed in %.2fs", Date().timeIntervalSince(t0)) + (pausedFor > 0 ? String(format: " (waited %.0fs for Charlie)", pausedFor) : ""))
}
do {
    guard AXIsProcessTrusted() else { throw Fail(msg: "no Accessibility permission for this terminal") }
    let args = Array(CommandLine.arguments.dropFirst()), v = verb(args)
    switch v {
    case "": print("commands: folder look page skim tidy open read find ocr items item assert url wait waittext gone click clicktext dblclick rightclick hover clickxy drag dragxy fill set press type key menu phone scroll tabs tab windows pickfile front use shot sleep done run | save do recipes forget   (see README.md)"); exit(0)
    case "done": fx("done"); clearStatus(); endLog(); exit(0)
    case "recipes": listRecipes(); exit(0)
    case "save": try saveRecipe(Array(args.dropFirst())); exit(0)
    case "forget":
        guard args.count > 1 else { throw Fail(msg: "which recipe?") }
        try FileManager.default.removeItem(atPath: try recipePath(args[1])); print("forgot \(args[1])"); exit(0)
    default: break
    }
    let recipe = v == "do" ? try loadRecipe(Array(args.dropFirst())) : nil
    // looking alone only keeps an existing border alive; acting brings it up
    let acts = !looksOnly.contains(v)
    // a side job must not take the mouse or the screen from Charlie
    if ProcessInfo.processInfo.environment["COMET_SIDE"] != nil, acts, !noPointer.contains(v) { throw Fail(msg: "This is a side job: the screen belongs to Charlie. Work with commands and hidden requests only.") }
    if acts { checkStopFile(); status(true, "Starting"); fx("act"); watchCharlie() } else { fx("think") }
    defer { fx("think"); if acts, FileManager.default.fileExists(atPath: statusFile) { status(false) } }
    if let recipe { try runLines(recipe) }
    else if v == "run" { var l: [String] = []; while let x = readLine() { l.append(x) }; try runLines(l) }
    else {
        if acts { detail(args, 1, 1); status(true, describe(args)) }
        try run(args)
        logStep(args.map { $0.contains(" ") || $0.isEmpty ? "\"\($0)\"" : $0 }.joined(separator: " "), app: appName, verb: v)
    }
} catch {
    fflush(stdout)
    fx("think")
    if let p = held { mouse(.leftMouseUp, p) }
    if FileManager.default.fileExists(atPath: statusFile) { status(false) }
    var m = "STOPPED\(step)\n\((error as? Fail)?.msg ?? "\(error)")\n"
    // say what is on screen, so the next move needs no screenshot
    if inRun, let page = painted() ? try? String(readPainted().prefix(1800)) : try? readPage(text: false, max: 1500) { m += "--- on screen now\n\(page)\n" }
    FileHandle.standardError.write(m.data(using: .utf8)!); exit(1)
}
