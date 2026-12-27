// Doing it the way a person would, in the real apps: a Finder window for a folder, a Chrome window for a page, and closing both again.
// Only windows and tabs opened here are ever closed.
import AppKit
import ApplicationServices

@_silgen_name("_AXUIElementGetWindow") func axWindowID(_ e: AXUIElement, _ id: UnsafeMutablePointer<CGWindowID>) -> AXError
func winID(_ e: AXUIElement) -> Int { var i: CGWindowID = 0; return axWindowID(e, &i) == .success ? Int(i) : 0 }

// Comet shows its work with this: if Charlie is busy it lets go quickly instead of waiting two minutes.
let guiding = ProcessInfo.processInfo.environment["SKYDIVE_GUIDE"] != nil
func charlieTyping() -> Bool { guiding && CGEventSource.secondsSinceLastEventType(.hidSystemState, eventType: .keyDown) < 1.2 && Date().timeIntervalSince1970 - keyedAt > 1.4 }
var keyedAt = 0.0   // our own last key
func politely() throws { guard poll(5, { charlieTyping() ? nil : true }) != nil else { throw Fail(msg: "Charlie is typing, so this was not shown") } }

let tourFile = NSTemporaryDirectory() + "skydive-tour.json"
var tour: [String: Any] {
    get { (try? Data(contentsOf: URL(fileURLWithPath: tourFile))).flatMap { try? JSONSerialization.jsonObject(with: $0) as? [String: Any] } ?? [:] }
    set { if let d = try? JSONSerialization.data(withJSONObject: newValue) { try? d.write(to: URL(fileURLWithPath: tourFile)) } }
}
func appWindows() -> [AXUIElement] { (try? targetApp()).map { els($0.1, "AXWindows") } ?? [] }
func ours(_ k: String) -> AXUIElement? { guard let id = tour[k] as? Int, id > 0 else { return nil }; return appWindows().first { winID($0) == id } }
func raise(_ w: AXUIElement) throws {
    let (a, ax) = try targetApp()
    AXUIElementSetAttributeValue(w, "AXMain" as CFString, kCFBooleanTrue); AXUIElementPerformAction(w, "AXRaise" as CFString)
    AXUIElementSetAttributeValue(ax, "AXFrontmost" as CFString, kCFBooleanTrue); a.activate()
    guard poll(2, { el(ax, "AXFocusedWindow").map(winID) == winID(w) && (attr(ax, "AXFrontmost") as? Bool) == true ? true : nil }) != nil else { throw Fail(msg: "\(appName) did not come to the front") }
}
func tap(_ k: String) throws { keyedAt = Date().timeIntervalSince1970; ownKeys = true; defer { ownKeys = false; keyedAt = Date().timeIntervalSince1970 }; try key(k) }

// MARK: Finder
// The selected thing in the file area, never the sidebar.
func selectedFile(_ w: AXUIElement, _ name: String) -> CGRect? {
    var out: CGRect?
    func look(_ e: AXUIElement, _ d: Int) {
        guard out == nil, d < 14 else { return }
        if str(e, "AXDescription").lowercased().contains("sidebar") || str(e, "AXRole") == "AXToolbar" { return }
        for s in els(e, "AXSelectedChildren") + els(e, "AXSelectedRows") where out == nil {
            func label(_ x: AXUIElement, _ n: Int) -> CGRect? {
                if [str(x, "AXFilename"), str(x, "AXTitle"), str(x, "AXValue"), str(x, "AXDescription")].contains(name), let f = frame(x), f.width > 1 { return f }
                return n > 3 ? nil : els(x, "AXChildren").lazy.compactMap { label($0, n + 1) }.first
            }
            out = label(s, 0)
        }
        // never through the rows themselves: a folder can hold thousands
        if ["AXOutline", "AXTable", "AXList"].contains(str(e, "AXRole")) { return }
        for c in els(e, "AXChildren") { look(c, d + 1) }
    }
    look(w, 0); return out
}
// Never leave a shown file open for renaming, whatever opened it: the box holding its name is closed with Esc, which keeps the old name.
func endRename(_ name: String) throws {
    let (_, ax) = try targetApp()
    guard let f = el(ax, "AXFocusedUIElement"), str(f, "AXRole") == "AXTextField", [name, (name as NSString).deletingPathExtension].contains(str(f, "AXValue")) else { return }
    try tap("esc"); usleep(150000)
}
func folder(_ raw: String, pick: String?, enter: Bool) throws {
    let dir = (NSString(string: raw).expandingTildeInPath as NSString).standardizingPath
    var isDir: ObjCBool = false
    guard FileManager.default.fileExists(atPath: dir, isDirectory: &isDir), isDir.boolValue else { throw Fail(msg: "no folder \(dir)") }
    try politely()
    appName = "Finder"; windowTitle = nil
    let was = tour["finderDir"] as? String, name = FileManager.default.displayName(atPath: dir), old = ours("finder")
    let first = pick.flatMap { $0.components(separatedBy: "/").first }
    func title(_ w: AXUIElement) -> Bool { str(w, "AXTitle") == name || str(w, "AXTitle") == (dir as NSString).lastPathComponent }
    // already looking at the folder that holds it: point at it and open it
    if let old, was != dir, (dir as NSString).deletingLastPathComponent == was {
        try raise(old)
        NSWorkspace.shared.activateFileViewerSelecting([URL(fileURLWithPath: dir)])
        if let r = poll(1.5, { selectedFile(old, (dir as NSString).lastPathComponent) }) { glide(CGPoint(x: r.midX, y: r.midY)); try tap("cmd+down"); _ = poll(1.5) { title(old) ? true : nil } }
    }
    let before = Set(appWindows().map(winID))
    if let first { NSWorkspace.shared.activateFileViewerSelecting([URL(fileURLWithPath: dir + "/" + first)]) } else if !(old.map(title) ?? false) { NSWorkspace.shared.open(URL(fileURLWithPath: dir)) }
    guard let w = poll(4, { () -> AXUIElement? in (try? targetApp()).flatMap { el($0.1, "AXFocusedWindow") }.flatMap { title($0) ? $0 : nil } ?? appWindows().first(where: title) }) else { throw Fail(msg: "Finder did not open \(name)") }
    var t = tour
    if !before.contains(winID(w)) {
        t["finder"] = winID(w)
        if let old, winID(old) != winID(w) { try? closeWindow(old) }
    }
    if winID(w) == t["finder"] as? Int { t["finderDir"] = dir }
    tour = t
    try raise(w)
    if let first, let r = poll(2, { selectedFile(w, first) }) {
        // it is already selected, and a click on a selected name starts renaming it: only point, and at its icon, never its name
        usleep(80000); glide(CGPoint(x: r.minX - 12, y: r.midY)); usleep(140000); try endRename(first)
        let inside = dir + "/" + first
        if enter, FileManager.default.fileExists(atPath: inside, isDirectory: &isDir), isDir.boolValue, !inside.hasSuffix(".app") {
            try folder(inside, pick: pick.map { $0.components(separatedBy: "/").dropFirst().joined(separator: "/") }.flatMap { $0.isEmpty ? nil : $0 }, enter: enter)
        }
    } else if let f = frame(w) { glide(CGPoint(x: f.midX, y: f.midY)) }
}
// Space bar on a picture or PDF, a look, and space again.
func quickLook(_ path: String) throws {
    let p = NSString(string: path).expandingTildeInPath
    try folder((p as NSString).deletingLastPathComponent, pick: (p as NSString).lastPathComponent, enter: false)
    try tap("space"); usleep(1_200_000); try tap("space")
}

// MARK: Chrome
func webPage(_ url: String, look: Bool) throws {
    try politely()
    appName = "Google Chrome"; windowTitle = nil
    // an app-like site he already has open is looked at where it is, and never closed afterwards
    if url.range(of: #"^https://(www\.)?(messenger\.com|mail\.google\.com|calendar\.google\.com|shopee\.ph|facebook\.com)/?$"#, options: .regularExpression) != nil, showTab(url) { if look { try skim() }; return }
    let running = (try? targetApp()) != nil
    if !running { try open("Google Chrome") }
    var t = tour
    let local = url.contains("://127.0.0.1")
    // only a tab we put the page in may be typed over: any other one is Charlie's
    func onOurs() -> Bool { (t["at"] as? String).map { $0 == (try? pageURL()) } ?? false }
    func normal(_ w: AXUIElement) -> Bool { str(w, "AXSubrole") == "AXStandardWindow" && !str(w, "AXTitle").contains("Incognito") }
    if let w = ours("chrome") {
        try raise(w)
        if onOurs(), t["url"] as? String == url { if !local { try tap("cmd+r") } }
        else {
            // the page being built keeps its tab; anything else is looked up in the same one
            if !onOurs() || (t["url"] as? String ?? "").contains("://127.0.0.1") { try newTab(); t["tabs"] = (t["tabs"] as? Int ?? 1) + 1 }
            try goTo(url)
        }
    } else {
        // the browser he is using gets a new tab; a window of our own only when he has none
        let focused = (try? targetApp()).flatMap { el($0.1, "AXFocusedWindow") }
        let his = focused.flatMap { normal($0) ? $0 : nil } ?? appWindows().first(where: normal)
        if let w = his {
            t["chrome"] = winID(w); t["mine"] = !running; t["tabs"] = 1; t["url"] = nil; tour = t
            try raise(w); if running { try newTab() }
        } else {
            let before = Set(appWindows().map(winID))
            try front(); try tap("cmd+n")
            guard let w = poll(4, { appWindows().first { !before.contains(winID($0)) && winID($0) > 0 && normal($0) } }) else { throw Fail(msg: "Chrome did not open a new window") }
            t["chrome"] = winID(w); t["mine"] = true; t["tabs"] = 1; t["url"] = nil; tour = t
            try raise(w)
        }
        try goTo(url)
    }
    t["url"] = url; t["at"] = try? pageURL(); tour = t
    if look { try skim() } else if let w = ours("chrome"), let f = frame(w) { glide(CGPoint(x: f.midX, y: f.midY + 40)) }
}
// The address is only typed once the empty tab is really there, or it would replace what he is reading.
func newTab() throws {
    let had = try tabs().count
    for byMenu in [false, true] {
        usleep(byMenu ? 300000 : 120000)
        if byMenu { try menu("File > New Tab") } else { try tap("cmd+t") }
        if poll(2, { ((try? tabs().count) ?? 0) > had ? true : nil }) != nil { usleep(120000); return }
    }
    throw Fail(msg: "no new tab came up, so nothing was typed")
}
func goTo(_ url: String) throws {
    guard let (bar, p) = Optional(try reach("Address and search bar", role: "AXTextField", nth: 1, wait: 4)) else { return }
    press(.left, p); try tap("cmd+a")
    let s = url.replacingOccurrences(of: #"^https?://(www\.)?"#, with: "", options: .regularExpression)
    keyedAt = Date().timeIntervalSince1970 + 3; try type(s)
    try tap("fwddelete")   // drops Chrome's own ending, so it goes exactly there
    guard str(bar.e, "AXValue").contains(s) else { throw Fail(msg: "the address bar reads something else") }
    try tap("enter")
    let host = s.components(separatedBy: "/").first ?? s
    _ = poll(8) { (try? pageURL())?.contains(host) == true ? true : nil }
    usleep(150000)
}
// A quick read: down the page and back up.
func skim() throws { usleep(300000); try scroll("down", 700, over: nil); usleep(350000); try scroll("down", 700, over: nil); usleep(350000); try scroll("up", 1600, over: nil) }

// MARK: closing up
func closeWindow(_ w: AXUIElement) throws {
    try raise(w)
    guard let b = el(w, "AXCloseButton"), let f = frame(b) else { return }
    try clickAt(CGPoint(x: f.midX, y: f.midY), .left); usleep(200000)
}
func tidy(keepPage: Bool, back: String?) throws {
    try politely()
    windowTitle = nil
    var t = tour
    appName = "Finder"; if let w = ours("finder") { try closeWindow(w) }
    t["finder"] = nil; t["finderDir"] = nil; tour = t
    appName = "Google Chrome"
    if keepPage { if let w = ours("chrome") { try raise(w) } }
    // his own tabs in it mean it is his window now
    else if let w = ours("chrome") {
        try raise(w)
        // in his window only our own tab closes, and only while it is the one showing
        if t["mine"] as? Bool != true { if let at = t["at"] as? String, at == (try? pageURL()) { try tap("cmd+w") } }
        else if try tabs().count <= t["tabs"] as? Int ?? 1 { try closeWindow(w) }
    }
    try? FileManager.default.removeItem(atPath: tourFile)
    if !keepPage, let back { NSWorkspace.shared.runningApplications.first { $0.bundleIdentifier == back }?.activate() }
}
