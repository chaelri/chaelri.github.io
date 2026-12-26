// Apps that show only a picture to macOS: iPhone Mirroring, games, remote desktops. There Skydive reads the words on the
// screen (on this Mac) and clicks those, so the same commands keep working.
import AppKit
import ApplicationServices

var actedAt = 0.0   // our last click, key or scroll
private var knownPainted: [String: Bool] = [:]
func painted() -> Bool {
    if appName == phoneApp { return true }
    if let k = knownPainted[appName] { return k }
    guard let w = try? reachWindow() else { return false }
    var labelled = 0
    walk(w) { e, r, labels in
        if r == "AXWebArea" { labelled = 99; return false }
        // the red, yellow and green buttons do not count
        if actionable.contains(r) || r == "AXHeading" || r == "AXStaticText", str(e, "AXSubrole").isEmpty || r != "AXButton", labels.contains(where: { !$0.isEmpty }) { labelled += 1 }
        return labelled < 3
    }
    knownPainted[appName] = labelled < 3
    return labelled < 3
}
let phoneApp = "iPhone Mirroring"
func seenWords(_ q: String? = nil) throws -> String {
    let all = try recognise(q)
    return all.map { "\($0.whole)  @\(Int($0.rect.midX)),\(Int($0.rect.midY))" }.joined(separator: "\n")
}
func readPainted() throws -> String {
    // a phone screen slides in: wait until it holds still, or the old one is read and tapped again
    let since = Date().timeIntervalSince1970 - actedAt
    if since < 1.2 { usleep(UInt32((1.2 - since) * 1_000_000)) }
    var w = try seenWords()
    if since < 6 { for _ in 0..<6 { usleep(300000); let n = try seenWords(); if n == w { break }; w = n } }
    return "\(appName) shows a picture, so these are the words on it with their positions. click \"word\", clickxy X Y (icons), type, scroll and read all work here. For icons without words: shot FILE --grid and look at it.\n"
        + (w.isEmpty ? "(no words on screen; it may still be loading or locked)" : String(w.prefix(4000)))
}
func clickSeen(_ t: String, nth: Int?, wait: Double) throws -> String {
    try front()
    let s = try oneText(t, nth: nth, wait: wait)
    try lock([s.whole, s.text], role: "AXButton")
    try clickAt(CGPoint(x: s.rect.midX, y: s.rect.midY), .left)
    return "clicked the text \"\(s.text)\" at \(Int(s.rect.midX)),\(Int(s.rect.midY))"
}
// A mirrored phone only understands real keys, not the characters they stand for.
private let shifted: [Character: String] = ["!": "1", "@": "2", "#": "3", "$": "4", "%": "5", "^": "6", "&": "7", "*": "8", "(": "9", ")": "0", "_": "-", "+": "=", "{": "[", "}": "]", ":": ";", "\"": "'", "<": ",", ">": ".", "?": "/", "~": "`"]
func typeKeys(_ s: String) throws {
    var plan: [(CGKeyCode, Bool, String)] = []
    for ch in s {
        let low = String(ch).lowercased(), base = ch == " " ? "space" : shifted[ch] ?? low
        guard let code = codes[base] else { throw Fail(msg: "cannot type \"\(ch)\" in \(appName); nothing typed") }
        plan.append((code, shifted[ch] != nil || (ch.isLetter && String(ch) != low), String(ch)))
    }
    try giveWay(); try front()
    for (code, shift, ch) in plan {
        if try giveWay() { throw Fail(msg: "Charlie took over while typing; the text is half typed") }
        press(code, shift ? [(56, .maskShift)] : [], text: ch)
    }
}
// iPhone Mirroring drops fast keys and ignores modifier flags: modifiers must be pressed, and every key held a moment.
func press(_ code: CGKeyCode, _ mods: [(CGKeyCode, CGEventFlags)], text: String? = nil) {
    var fl: CGEventFlags = []
    func send(_ c: CGKeyCode, _ down: Bool, _ t: String?) {
        let e = CGEvent(keyboardEventSource: nil, virtualKey: c, keyDown: down)!
        e.flags = fl
        if let t = t { let u = Array(t.utf16); e.keyboardSetUnicodeString(stringLength: u.count, unicodeString: u) }
        post(e); usleep(35000)
    }
    for (c, f) in mods { fl.insert(f); send(c, true, nil) }
    send(code, true, text); send(code, false, text)
    for (c, f) in mods.reversed() { fl.remove(f); send(c, false, nil) }
}
// Plain letters get lost on a mirrored phone, Cmd+V does not: paste, then give Charlie's clipboard back.
func pasteText(_ s: String) throws {
    let board = NSPasteboard.general
    let old = (board.pasteboardItems ?? []).map { item -> NSPasteboardItem in
        let copy = NSPasteboardItem()
        for t in item.types { if let d = item.data(forType: t) { copy.setData(d, forType: t) } }
        return copy
    }
    board.clearContents(); board.setString(s, forType: .string)
    defer { board.clearContents(); if !old.isEmpty { board.writeObjects(old) } }
    usleep(2_000_000)   // the clipboard needs a moment to reach the phone
    try key("cmd+v")
    usleep(6_000_000)   // the phone fetches the clipboard after the key press
}
func phoneHome() throws { try menu("View > Home Screen"); usleep(700000) }
// Opens an app on the mirrored iPhone through its own search.
func phone(_ app: String) throws {
    if NSWorkspace.shared.runningApplications.first(where: { $0.localizedName == phoneApp }) == nil { try open(phoneApp); usleep(4_000_000) }
    appName = phoneApp; windowTitle = nil
    try front(); try phoneHome()
    try menu("View > Spotlight"); usleep(700000)
    try typeKeys(app); usleep(900000)
    // only when the search really found it: Enter on anything else would search the web
    guard poll(3, { ((try? recognise(app)) ?? []).count > 1 ? true : nil }) != nil else { throw Fail(msg: "no app called \"\(app)\" showed up on the phone:\n" + (try seenWords()).prefix(900)) }
    ownKeys = true; defer { ownKeys = false }
    try key("enter"); usleep(1_800_000)
}
