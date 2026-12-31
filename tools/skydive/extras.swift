// Recipes, send lock, text recognition, giving way to Charlie, and the status the Mac island shows.
import AppKit
import ApplicationServices
import Vision

// MARK: status for the island (~/bling/skydive.json) and its Stop button
let blingDir = NSHomeDirectory() + "/bling", statusFile = blingDir + "/skydive.json", stopFile = blingDir + "/skydive-stop"
var stepNow = "Working"
func status(_ acting: Bool, _ step: String? = nil) {
    if let step { stepNow = step }
    let d = stepInfo.merging(["pid": Int(getpid()), "step": stepNow, "acting": acting, "at": Date().timeIntervalSince1970, "guide": guiding]) { $1 }
    if let j = try? JSONSerialization.data(withJSONObject: d) { try? j.write(to: URL(fileURLWithPath: statusFile), options: .atomic) }
}
// What Comet's phone card draws: the action, what it is on, in which app, and how far along. Never the typed text.
var stepInfo: [String: Any] = [:]
func detail(_ parts: [String], _ i: Int, _ n: Int) {
    var a: [String] = [], app = stepInfo["app"] as? String ?? appName, k = 0
    while k < parts.count {
        if parts[k] == "--app", k + 1 < parts.count { app = parts[k + 1] }
        if parts[k].hasPrefix("--") { k += boolFlags.contains(parts[k]) ? 1 : 2 } else { a.append(parts[k]); k += 1 }
    }
    stepInfo = ["v": a.first ?? "", "x": a.first == "type" ? "" : String((a.count > 1 ? a[1] : "").prefix(120)), "app": app, "i": i, "n": n]
}
func clearStatus() { try? FileManager.default.removeItem(atPath: statusFile) }
// Plain words for a step. Typed text stays private.
func describe(_ parts: [String]) -> String {
    var a: [String] = [], i = 0
    while i < parts.count { if parts[i].hasPrefix("--") { i += boolFlags.contains(parts[i]) ? 1 : 2 } else { a.append(parts[i]); i += 1 } }
    let x = a.count > 1 ? String((a[1] as NSString).lastPathComponent.prefix(32)) : ""
    switch a.first ?? "" {
    case "click", "clicktext", "dblclick", "rightclick": return "Clicking \(x)"
    case "item": return "Opening number \(x)"
    case "folder": return "Opening \(x) in Finder"
    case "look": return "Looking at \(x)"
    case "page": return a.count > 1 ? "Opening " + (a[1].contains("127.0.0.1") ? "the page" : URL(string: a[1])?.host ?? a[1]) + " in Chrome" : ""
    case "skim": return "Looking through the page"
    case "tidy": return "Closing the windows"
    case "hover": return "Pointing at \(x)"
    case "fill", "set", "insert": return "Filling \(x)"
    case "cdp-close": return "Closing background browser"
    case "press": return "Pressing \(x)"
    case "type": return "Typing"
    case "key": return "Pressing \(x)"
    case "phone": return "Opening \(x) on the iPhone"
    case "menu": return "Menu \(a.count > 1 ? a[1] : "")"
    case "open": return "Opening \(a.count > 1 ? (URL(string: a[1])?.host ?? a[1]) : "")"
    case "tab": return "Going to tab \(x)"
    case "pickfile": return "Choosing \(x)"
    case "scroll": return "Scrolling"
    case "sleep": return "Waiting"
    case "drag": return "Dragging \(x)"
    case "wait", "waittext", "gone", "assert", "url": return "Checking \(x)"
    case "read", "items", "find", "ocr", "shot", "tabs", "windows": return "Reading the screen"
    default: return "Working"
    }
}
func stopNow(_ how: String) -> Never {
    if let p = held { mouse(.leftMouseUp, p) }
    fx("done"); clearStatus()
    try? FileManager.default.removeItem(atPath: stopFile)
    try? how.write(toFile: blingDir + "/skydive-stopped", atomically: true, encoding: .utf8)   // Comet stops its agent too
    FileHandle.standardError.write("STOPPED: Charlie \(how). Do not continue; ask what to do next.\n".data(using: .utf8)!)
    usleep(50000); _exit(130)
}
// Stop pressed while no command was running: the next one refuses.
func checkStopFile() {
    guard let m = (try? FileManager.default.attributesOfItem(atPath: stopFile))?[.modificationDate] as? Date else { return }
    if Date().timeIntervalSince(m) < 180 { stopNow("pressed Stop") }
    try? FileManager.default.removeItem(atPath: stopFile)
}

// MARK: Charlie's own input: Esc stops, anything else makes Skydive wait
var touchedAt = 0.0, moved = 0.0, movedAt = 0.0, stopSource: DispatchSourceSignal?
func watchCharlie() {
    signal(SIGUSR1, SIG_IGN)
    stopSource = DispatchSource.makeSignalSource(signal: SIGUSR1, queue: .global())
    stopSource?.setEventHandler { stopNow("pressed Stop") }
    stopSource?.resume()
    Thread.detachNewThread {
        let cb: CGEventTapCallBack = { _, t, e, _ in
            guard e.getIntegerValueField(.eventSourceUserData) != magic else { return Unmanaged.passUnretained(e) }
            let now = Date().timeIntervalSince1970
            switch t {
            case .keyDown:
                if e.getIntegerValueField(.keyboardEventKeycode) == 53 { stopNow("pressed Esc") }
                touchedAt = now
            case .mouseMoved, .leftMouseDragged:
                // a bumped desk is not a takeover
                if now - movedAt > 0.4 { moved = 0 }
                movedAt = now; moved += hypot(e.getDoubleValueField(.mouseEventDeltaX), e.getDoubleValueField(.mouseEventDeltaY))
                if moved > 12 { touchedAt = now }
            case .leftMouseDown, .rightMouseDown, .scrollWheel: touchedAt = now
            default: break
            }
            return Unmanaged.passUnretained(e)
        }
        let kinds: [CGEventType] = [.keyDown, .mouseMoved, .leftMouseDragged, .leftMouseDown, .rightMouseDown, .scrollWheel]
        guard let tap = CGEvent.tapCreate(tap: .cgSessionEventTap, place: .headInsertEventTap, options: .listenOnly, eventsOfInterest: kinds.reduce(0) { $0 | 1 << $1.rawValue }, callback: cb, userInfo: nil) else { return }
        CFRunLoopAddSource(CFRunLoopGetCurrent(), CFMachPortCreateRunLoopSource(nil, tap, 0), .commonModes)
        CGEvent.tapEnable(tap: tap, enable: true)
        CFRunLoopRun()
    }
}
var charlieBusy: Bool { held == nil && Date().timeIntervalSince1970 - touchedAt < 2 }
var pausedFor = 0.0
// Returns true if it had to wait, so the caller aims again from scratch.
@discardableResult func giveWay() throws -> Bool {
    guard charlieBusy else { return false }
    let s = Date(), was = stepNow
    fx("think"); status(true, "Waiting for you")
    while charlieBusy {
        usleep(100000)
        if guiding, Date().timeIntervalSince(s) > 5 { throw Fail(msg: "Charlie is using the Mac, so this was not shown") }
        if Date().timeIntervalSince(s) > 120 { throw Fail(msg: "Charlie has been using the Mac for 2 minutes, so this step was not done. Ask before trying again.") }
    }
    pausedFor += Date().timeIntervalSince(s)
    fx("act"); status(true, was)
    try front()
    return true
}

// MARK: send lock
let sendWords = ["send", "unsend", "delete", "post", "publish", "submit", "tweet", "discard", "erase", "sign out", "log out", "deactivate", "unfriend",
                 "unfollow", "block", "leave group", "move to trash", "move to bin", "empty trash", "empty bin", "subscribe", "unsubscribe"]
let moneyWords = ["pay", "pay now", "buy", "buy now", "purchase", "place order", "order now", "checkout", "check out", "transfer", "donate", "withdraw", "confirm payment"]
let noLockApps: Set<String> = ["Calculator"]
var allowed: Set<String> = []
func risky(_ labels: [String], role: String) -> (word: String, money: Bool)? {
    if noLockApps.contains(appName) || editable.contains(role) { return nil }
    let cap = role == "AXLink" || role == "AXRow" || role == "AXStaticText" ? 25 : 45
    for l in labels where l.count <= cap {
        let t = l.lowercased().trimmingCharacters(in: .whitespaces)
        if t == "remove" { return ("remove", false) }
        func has(_ w: String) -> Bool { t.range(of: "\\b\(w)\\b", options: .regularExpression) != nil }
        if let w = moneyWords.first(where: has) { return (w, true) }
        if let w = sendWords.first(where: has) { return (w, false) }
    }
    return nil
}
// The label may sit on the text inside a button, so climb to the control that would really be pressed.
func controlLabels(_ e: AXUIElement) -> ([String], String) {
    var c: AXUIElement? = e, out: [String] = [], first = ""
    for _ in 0..<6 {
        guard let x = c else { break }
        let r = str(x, "AXRole")
        if first.isEmpty { first = r }
        out += [str(x, "AXTitle"), str(x, "AXDescription")].filter { !$0.isEmpty }
        if r == "AXStaticText" { out.append(str(x, "AXValue")) }
        if actionable.contains(r) { return (out, r) }
        if r == "AXWebArea" || r == "AXWindow" { break }
        c = el(x, "AXParent")
    }
    return (out, first)
}
func lock(_ labels: [String], role: String) throws {
    guard let r = risky(labels, role: role) else { return }
    guard allowed.contains(r.word) else {
        throw Fail(msg: "LOCKED: this would \"\(r.word)\" (\(labels.first ?? "")). Nothing was pressed. Only if Charlie asked for exactly this, repeat the step with --allow \"\(r.word)\". Otherwise ask first.")
    }
    if r.money { try askCharlie(labels.first ?? r.word) }
}
func lock(_ e: AXUIElement, also: String = "") throws {
    let (l, r) = controlLabels(e)
    try lock(l + (also.isEmpty ? [] : [also]), role: r)
}
// Money always needs Charlie's own click on the Mac.
func askCharlie(_ label: String) throws {
    if bgMode {
        throw Fail(msg: "LOCKED: money action \"\(label)\" requires Charlie's real foreground confirmation; refused in background mode.")
    }
    let safe = label.filter { !"\"\\\n".contains($0) }
    fx("think"); status(true, "Needs your OK: \(safe)")
    guard askPanel(safe, appName, seconds: Double(ProcessInfo.processInfo.environment["SKYDIVE_ASK_SECS"] ?? "").map { min(60, $0) } ?? 60) else { throw Fail(msg: "Charlie did not allow \"\(safe)\". Nothing was pressed. Do not retry; ask.") }
    touchedAt = 0
    fx("act"); try front()
}
let chatApps: Set<String> = ["Messages", "Slack", "Microsoft Teams", "Discord", "WhatsApp", "Telegram", "Messenger", "Viber"]
// Enter in a web or chat message box sends it; Enter on a focused button presses it.
func lockKey(_ k: String, _ mods: [String]) throws {
    if k == "delete", mods.contains("cmd"), appName == "Finder" { return try lock(["Delete"], role: "AXButton") }
    // no way to tell what Enter does on a phone, so treat it as sending
    if ["enter", "return"].contains(k), !mods.contains("shift"), painted() { return try lock(["Send with Enter"], role: "AXButton") }
    guard ["enter", "return", "space"].contains(k), !mods.contains("shift"), let f = try focused() else { return }
    let r = str(f, "AXRole")
    if !editable.contains(r) { return try lock(f) }
    guard k != "space", r == "AXTextArea" else { return }
    var c: AXUIElement? = f, web = chatApps.contains(appName)
    for _ in 0..<60 where !web { guard let x = c else { break }; web = str(x, "AXRole") == "AXWebArea"; c = el(x, "AXParent") }
    if web { try lock(["Send with Enter"], role: "AXButton") }
}

// MARK: text recognition, on this Mac only
struct Seen { let text: String; let rect: CGRect; let whole: String }
func recognise(_ want: String? = nil) throws -> [Seen] {
    let tmp = NSTemporaryDirectory() + "skydive-ocr-\(getpid()).png"
    defer { try? FileManager.default.removeItem(atPath: tmp) }
    let (img, f) = try grab(tmp)
    guard let cg = img.cgImage(forProposedRect: nil, context: nil, hints: nil) else { throw Fail(msg: "no picture to read") }
    let q = VNRecognizeTextRequest(); q.recognitionLevel = .accurate; q.usesLanguageCorrection = false
    try VNImageRequestHandler(cgImage: cg).perform([q])
    var out: [Seen] = []
    for o in q.results ?? [] {
        guard let c = o.topCandidates(1).first else { continue }
        var b = o.boundingBox, t = c.string
        if let want {
            guard let r = t.range(of: want, options: .caseInsensitive) else { continue }
            if let w = try? c.boundingBox(for: r) { b = w.boundingBox }
            t = String(t[r])
        }
        out.append(Seen(text: t, rect: CGRect(x: f.minX + b.minX * f.width, y: f.minY + (1 - b.maxY) * f.height, width: b.width * f.width, height: b.height * f.height), whole: c.string))
    }
    return out.sorted { abs($0.rect.midY - $1.rect.midY) > 8 ? $0.rect.midY < $1.rect.midY : $0.rect.minX < $1.rect.minX }
}
func oneText(_ t: String, nth: Int?, wait: Double) throws -> Seen {
    var all = try poll(wait) { () -> [Seen]? in let s = try recognise(t); return s.isEmpty ? nil : s } ?? []
    if all.isEmpty { throw Fail(msg: "cannot see the text \"\(t)\" in the picture of \(appName)") }
    let exact = all.filter { $0.whole.lowercased() == t.lowercased() }
    if nth == nil, exact.count == 1 { all = exact }
    if let nth { guard nth >= 1, nth <= all.count else { throw Fail(msg: "only \(all.count) matches") }; return all[nth - 1] }
    if all.count > 1 { throw Fail(msg: "\(all.count) places show \"\(t)\", add --nth:\n" + all.prefix(10).enumerated().map { "  \($0 + 1). \"\($1.whole.prefix(50))\" at \(Int($1.rect.midX)),\(Int($1.rect.midY))" }.joined(separator: "\n")) }
    return all[0]
}

// MARK: recipes. Private on this Mac, never in the repo: they hold names and paths.
let recipeDir = NSHomeDirectory() + "/Library/Application Support/Skydive/recipes", sessionFile = NSTemporaryDirectory() + "skydive-session.txt"
var loggedApp: String?
func logStep(_ line: String, app: String, verb: String) {
    if guiding { return }   // Comet showing its work is not part of a recipe
    if ["read", "find", "shot", "tabs", "windows", "ocr", "sleep", "done", "use"].contains(verb) { return }
    let fm = FileManager.default
    var s = (try? String(contentsOfFile: sessionFile, encoding: .utf8)) ?? ""
    // a finished or old task starts a new log
    if s.hasSuffix("# done\n") || Date().timeIntervalSince(((try? fm.attributesOfItem(atPath: sessionFile))?[.modificationDate] as? Date) ?? .distantPast) > 900 { s = "" }
    if loggedApp != app { s += "use \"\(app)\"\n"; loggedApp = app }
    if !(verb == "front" && s.hasSuffix(line + "\n")) { s += line + "\n" }
    try? s.write(toFile: sessionFile, atomically: true, encoding: .utf8)
}
func endLog() {
    guard var s = try? String(contentsOfFile: sessionFile, encoding: .utf8), !s.hasSuffix("# done\n") else { return }
    s += "# done\n"; try? s.write(toFile: sessionFile, atomically: true, encoding: .utf8)
}
func recipePath(_ n: String) throws -> String {
    let ok = n.lowercased().map { $0.isLetter || $0.isNumber ? $0 : "-" }
    guard !n.isEmpty, n.count <= 50 else { throw Fail(msg: "give the recipe a short name") }
    return recipeDir + "/" + String(ok) + ".txt"
}
func pair(_ s: String) throws -> (String, String) {
    guard let i = s.firstIndex(of: "="), i != s.startIndex else { throw Fail(msg: "write it as name=\"value\", not \(s)") }
    let v = String(s[s.index(after: i)...])
    guard !v.isEmpty, !v.contains("\""), !v.contains("\n") else { throw Fail(msg: "a value cannot be empty or hold quotes or line breaks") }
    return (String(s[..<i]), v)
}
func saveRecipe(_ args: [String]) throws {
    var name = "", desc = "", params: [(String, String)] = [], stdin = false, i = 0
    while i < args.count {
        switch args[i] {
        case "--desc": i += 1; desc = i < args.count ? args[i] : ""
        case "--param": i += 1; params.append(try pair(i < args.count ? args[i] : ""))
        case "--stdin": stdin = true
        default: name = args[i]
        }
        i += 1
    }
    let path = try recipePath(name)
    var body = ""
    if stdin { while let l = readLine() { body += l + "\n" } } else { body = (try? String(contentsOfFile: sessionFile, encoding: .utf8)) ?? "" }
    body = body.replacingOccurrences(of: "# done\n", with: "")
    guard body.split(separator: "\n").contains(where: { !$0.hasPrefix("#") }) else { throw Fail(msg: "no steps to save; do the task first, or pass them with --stdin") }
    for (k, v) in params {
        guard body.contains(v) else { throw Fail(msg: "\"\(v)\" is not in the steps, so {\(k)} would do nothing") }
        body = body.replacingOccurrences(of: v, with: "{\(k)}")
    }
    try FileManager.default.createDirectory(atPath: recipeDir, withIntermediateDirectories: true)
    try ("# \(desc.replacingOccurrences(of: "\n", with: " "))\n" + params.map { "# param \($0.0)=\($0.1)\n" }.joined() + body).write(toFile: path, atomically: true, encoding: .utf8)
    print("saved \((path as NSString).lastPathComponent.dropLast(4)):\n\(body)", terminator: "")
}
func loadRecipe(_ args: [String]) throws -> [String] {
    guard let n = args.first else { throw Fail(msg: "which recipe? see: recipes") }
    guard let s = try? String(contentsOfFile: recipePath(n), encoding: .utf8) else { throw Fail(msg: "no recipe \"\(n)\". There is: \(recipeNames().joined(separator: ", "))") }
    var vals: [String: String] = [:], lines: [String] = []
    for l in s.components(separatedBy: "\n") {
        if l.hasPrefix("# param ") { let (k, v) = try pair(String(l.dropFirst(8))); vals[k] = v } else if !l.hasPrefix("#") { lines.append(l) }
    }
    for a in args.dropFirst() {
        let (k, v) = try pair(a)
        guard vals[k] != nil else { throw Fail(msg: "\"\(n)\" has no \(k). It takes: \(vals.keys.sorted().joined(separator: ", "))") }
        vals[k] = v
    }
    if !vals.isEmpty { print("using " + vals.sorted { $0.key < $1.key }.map { "\($0.key)=\($0.value)" }.joined(separator: ", ")) }
    return lines.map { l in vals.reduce(l) { $0.replacingOccurrences(of: "{\($1.key)}", with: $1.value) } }
}
func recipeNames() -> [String] { ((try? FileManager.default.contentsOfDirectory(atPath: recipeDir)) ?? []).filter { $0.hasSuffix(".txt") }.map { String($0.dropLast(4)) }.sorted() }
func listRecipes() {
    let all = recipeNames()
    if all.isEmpty { print("no recipes yet") }
    for n in all {
        let l = ((try? String(contentsOfFile: recipeDir + "/\(n).txt", encoding: .utf8)) ?? "").components(separatedBy: "\n")
        let ps = l.filter { $0.hasPrefix("# param ") }.map { $0.dropFirst(8).prefix(while: { $0 != "=" }) }
        print("\(n): \(l.first.map { $0.dropFirst(2) } ?? "")" + (ps.isEmpty ? "" : "  [\(ps.joined(separator: ", "))]"))
    }
}
