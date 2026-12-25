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
    if poll(1, { want() }) == nil, let t = windowTitle?.lowercased(), let bar = el(ax, "AXMenuBar") {
        // still elsewhere: the app's Window menu lists every window and jumps to its Space
        for m in els(bar, "AXChildren") where str(m, "AXTitle") == "Window" {
            let items = els(m, "AXChildren").flatMap { els($0, "AXChildren") }
            if let i = items.first(where: { str($0, "AXTitle").lowercased().contains(t) }) { AXUIElementPerformAction(i, "AXPress" as CFString) }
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
func readPage(text: Bool, max: Int) throws -> String {
    let w = try reachWindow()
    let win = frame(w) ?? .infinite
    var root = w, url = ""
    walk(w) { e, r, _ in if r == "AXWebArea" { root = e; url = (attr(e, "AXURL") as? URL)?.absoluteString ?? ""; return false }; return true }
    var order: [String] = [], groups: [String: [String]] = [:]
    walk(root) { e, r, labels in
        guard actionable.contains(r) || r == "AXHeading" || (text && r == "AXStaticText") else { return true }
        guard let l = labels.first(where: { !$0.trimmingCharacters(in: .whitespaces).isEmpty }), let f = frame(e), r == "AXHeading" || (f.width > 1 && f.height > 1), win.intersects(f) else { return true }
        let t = String(l.replacingOccurrences(of: "\n", with: " ").prefix(60)), k = String(r.dropFirst(2)).lowercased()
        if groups[k] == nil { order.append(k); groups[k] = [] }
        if !groups[k]!.contains(t) { groups[k]!.append(t) }
        return true
    }
    order = order.filter { !["link", "statictext"].contains($0) } + order.filter { ["link", "statictext"].contains($0) } // long lists last, so a cut loses the least
    let out = (url.isEmpty ? [] : ["url: \(url)"]) + order.map { "\($0): " + groups[$0]!.joined(separator: " | ") }
    let all = out.joined(separator: "\n")
    return all.count > max ? all.prefix(max) + "\n... cut at \(max) characters" : all
}
func one(_ text: String, role: String?, nth: Int?, wait: Double) throws -> Hit {
    let hits = try poll(wait) { () -> [Hit]? in let h = try search(text, role: role); return h.isEmpty ? nil : h } ?? []
    if hits.isEmpty { throw Fail(msg: "not found in \(appName): \"\(text)\"") }
    if let nth { guard nth >= 1, nth <= hits.count else { throw Fail(msg: "only \(hits.count) matches for \"\(text)\"") }; return hits[nth - 1] }
    if hits.count > 1 { throw Fail(msg: "\(hits.count) matches for \"\(text)\", add --nth or --role:\n" + hits.prefix(12).enumerated().map { "  \($0 + 1). \(show($1))" }.joined(separator: "\n")) }
    return hits[0]
}

// MARK: input
func mouse(_ t: CGEventType, _ p: CGPoint) {
    CGEvent(mouseEventSource: nil, mouseType: t, mouseCursorPosition: p, mouseButton: .left)!.post(tap: .cghidEventTap)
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
        if let expect, !related(hit, expect) { why = "covered by \(str(hit, "AXRole")) \"\(str(hit, "AXTitle"))\(str(hit, "AXDescription"))\""; return nil }
        return true
    }
    if ok == nil { throw Fail(msg: "refusing to click \(Int(p.x)),\(Int(p.y)): \(why)") }
}
func clickAt(_ p: CGPoint, expect: AXUIElement?, hoverOnly: Bool = false) throws {
    try front()
    try guardPoint(p, expect: expect)
    mouse(.mouseMoved, p); usleep(20000)
    if hoverOnly { return }
    mouse(.leftMouseDown, p); usleep(20000); mouse(.leftMouseUp, p)
}
func settle(_ h: Hit) throws -> CGRect {
    let (_, ax) = try targetApp()
    let main = frame(try targetWindow(ax)) ?? .infinite
    // in full screen Chrome draws its tabs and toolbar as separate windows above the main one
    let areas = [main] + els(ax, "AXWindows").compactMap(frame).filter { $0.minX == main.minX && $0.width == main.width }
    func visible(_ r: CGRect) -> Bool { areas.contains { $0.contains(CGPoint(x: r.midX, y: r.midY)) } }
    var r = frame(h.e) ?? h.rect
    if !visible(r) || r.width <= 1 || r.height <= 1 {
        AXUIElementPerformAction(h.e, "AXScrollToVisible" as CFString); usleep(250000)
        r = frame(h.e) ?? r
    }
    var still = 0 // wait out animations; Chrome reports positions in bursts, so one equal sample proves nothing
    for _ in 0..<40 where still < 3 { usleep(40000); let n = frame(h.e) ?? r; still = n == r ? still + 1 : 0; r = n }
    guard visible(r), r.width > 1, r.height > 1 else { throw Fail(msg: "off screen: \(show(h))") }
    return r
}
let codes: [String: CGKeyCode] = ["enter": 36, "return": 36, "tab": 48, "space": 49, "delete": 51, "esc": 53, "left": 123, "right": 124, "down": 125, "up": 126,
    "a": 0, "s": 1, "d": 2, "f": 3, "h": 4, "g": 5, "z": 6, "x": 7, "c": 8, "v": 9, "b": 11, "q": 12, "w": 13, "e": 14, "r": 15, "y": 16, "t": 17,
    "o": 31, "u": 32, "i": 34, "p": 35, "l": 37, "j": 38, "k": 40, "n": 45, "m": 46]
func key(_ combo: String) throws {
    try front()
    var parts = combo.lowercased().split(separator: "+").map(String.init)
    guard let k = parts.popLast(), let code = codes[k] else { throw Fail(msg: "unknown key: \(combo)") }
    var fl: CGEventFlags = []
    for m in parts {
        switch m { case "cmd": fl.insert(.maskCommand); case "shift": fl.insert(.maskShift); case "alt", "opt": fl.insert(.maskAlternate); case "ctrl": fl.insert(.maskControl)
        default: throw Fail(msg: "unknown modifier: \(m)") }
    }
    for down in [true, false] {
        let e = CGEvent(keyboardEventSource: nil, virtualKey: code, keyDown: down)!
        e.flags = fl; e.post(tap: .cghidEventTap); usleep(15000)
    }
}
func focused() throws -> AXUIElement? { let (_, ax) = try targetApp(); return el(ax, "AXFocusedUIElement") }
let editable: Set<String> = ["AXTextField", "AXTextArea", "AXComboBox", "AXSearchField"]
// Types as unicode, so the clipboard is never touched.
func type(_ s: String) throws {
    try front()
    guard let f = poll(1, { () -> AXUIElement? in if let e = try? focused(), editable.contains(str(e, "AXRole")) { return e }; return nil }) else {
        throw Fail(msg: "no text box is focused; nothing typed")
    }
    for ch in s {
        let u = Array(String(ch).utf16)
        for down in [true, false] {
            let e = CGEvent(keyboardEventSource: nil, virtualKey: 0, keyDown: down)!
            e.flags = []; e.keyboardSetUnicodeString(stringLength: u.count, unicodeString: u); e.post(tap: .cghidEventTap)
        }
        usleep(3000)
    }
    guard poll(2, { str(f, "AXValue").contains(s) ? true : nil }) != nil else { throw Fail(msg: "typed, but the box reads \"\(str(f, "AXValue").prefix(80))\"") }
}

// Wheel events go to whatever is under the pointer, so put it over the target window first.
func scroll(_ dir: String, _ amount: Double) throws {
    try front()
    let f = frame(try reachWindow()) ?? .zero
    let p = CGPoint(x: f.midX, y: f.midY)
    try guardPoint(p, expect: nil)
    mouse(.mouseMoved, p); usleep(20000)
    guard ["up", "down"].contains(dir) else { throw Fail(msg: "scroll up|down [points]") }
    var left = Int32(amount)
    while left > 0 {
        let d = min(left, 120); left -= d
        CGEvent(scrollWheelEvent2Source: nil, units: .pixel, wheelCount: 1, wheel1: dir == "down" ? -d : d, wheel2: 0, wheel3: 0)!.post(tap: .cghidEventTap)
        usleep(12000)
    }
    usleep(250000)
}
func open(_ target: String) throws {
    let p = Process(); p.executableURL = URL(fileURLWithPath: "/usr/bin/open")
    if target.contains("://") { p.arguments = ["-a", appName, target] }
    else { appName = target; windowTitle = nil; p.arguments = ["-a", target] }
    try p.run(); p.waitUntilExit()
    guard p.terminationStatus == 0 else { throw Fail(msg: "could not open \(target)") }
    guard poll(8, { (try? front()) != nil && (try? reachWindow()) != nil ? true : nil }) != nil else { throw Fail(msg: "\(appName) has no window after opening") }
}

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
func shot(_ out: String, grid: Bool) throws {
    do { try shotOnce(out, grid: grid) } catch is Fail {
        // window on another Space or still sliding: bring it back, then try again
        try front()
        var last: Error?
        for _ in 0..<4 { usleep(250000); do { try shotOnce(out, grid: grid); return } catch { last = error } }
        throw last!
    }
}
func shotOnce(_ out: String, grid: Bool) throws {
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

// MARK: commands
func run(_ raw: [String]) throws {
    var a: [String] = [], role: String?, nth: Int?, wait = 3.0, grid = false, text = false, i = 0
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
        if h.isEmpty { throw Fail(msg: "not found in \(appName): \"\(a[1])\"") }
        h.prefix(30).enumerated().forEach { print("\($0 + 1). \(show($1))") }
    case "click", "hover":
        try front()
        // lists re-sort while loading: a refused click sent nothing, so look the label up again and retry
        var h = try one(try arg(1), role: role, nth: nth, wait: wait)
        for left in (0..<5).reversed() {
            do {
                let r = try settle(h)
                try clickAt(CGPoint(x: r.midX, y: r.midY), expect: h.e, hoverOnly: c == "hover")
                break
            } catch let f as Fail {
                if left == 0 { throw f }
                usleep(200000)
                h = try one(try arg(1), role: role, nth: nth, wait: wait)
            }
        }
        print("\(c) \(show(h))")
    case "clickxy": try clickAt(CGPoint(x: try num(1), y: try num(2)), expect: nil); print("clicked \(a[1]),\(a[2])")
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
    case "scroll": try scroll(try arg(1), a.count > 2 ? try num(2) : 600); print("scrolled \(a[1])")
    case "open": try open(try arg(1)); print("opened \(a[1])")
    case "sleep": usleep(UInt32(min(try num(1), 30) * 1_000_000))
    case "read": print(try readPage(text: text, max: 4000))
    case "gone":
        let t = try arg(1)
        guard try poll(wait, { try search(t, role: role).isEmpty ? true : nil }) != nil else { throw Fail(msg: "still there: \"\(t)\"") }
        print("gone \"\(t)\"")
    case "type": try type(try arg(1)); print("typed and read back")
    case "key": try key(try arg(1)); print("key \(a[1])")
    case "pickfile": try pickFile(try arg(1)); print("picked \(a[1])")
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
var step = "", inRun = false
do {
    guard AXIsProcessTrusted() else { throw Fail(msg: "no Accessibility permission for this terminal") }
    let args = Array(CommandLine.arguments.dropFirst())
    if args.isEmpty { print("commands: open scroll read assert url find click hover clickxy wait gone type key pickfile front shot sleep run   (see README.md)"); exit(0) }
    if args[0] == "run" {
        inRun = true
        setvbuf(stdout, nil, _IOLBF, 0)
        while let l = readLine() {
            let line = l.trimmingCharacters(in: .whitespaces)
            if line.isEmpty || line.hasPrefix("#") { continue }
            step = " at step: \(line)"
            let s = Date(), parts = split(line), quiet = !["read", "find", "url", "shot"].contains { parts.contains($0) }
            // steps that return data print it; the rest only need their time
            let keep = dup(1)
            if quiet { fflush(stdout); let null = open("/dev/null", O_WRONLY); dup2(null, 1); close(null) }
            defer { close(keep) }
            do { try run(parts) } catch { fflush(stdout); dup2(keep, 1); throw error }
            fflush(stdout); dup2(keep, 1)
            print(String(format: "ok %.2fs ", Date().timeIntervalSince(s)) + line.prefix(70))
        }
        print(String(format: "all steps passed in %.2fs", Date().timeIntervalSince(t0)))
    } else { try run(args) }
} catch {
    fflush(stdout)
    var m = "STOPPED\(step)\n\((error as? Fail)?.msg ?? "\(error)")\n"
    // say what is on screen, so the next move needs no screenshot
    if inRun, let page = try? readPage(text: false, max: 1500) { m += "--- on screen now\n\(page)\n" }
    FileHandle.standardError.write(m.data(using: .utf8)!); exit(1)
}
