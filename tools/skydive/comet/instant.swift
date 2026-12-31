// Things so small that asking an agent is the slow part. Only a whole, plain request counts; anything more goes to the agent.
import AppKit

private func sh(_ path: String, _ args: [String]) -> String {
    let p = Process(), o = Pipe(); p.executableURL = URL(fileURLWithPath: path); p.arguments = args; p.standardOutput = o; p.standardError = FileHandle.nullDevice
    guard (try? p.run()) != nil else { return "" }
    let d = o.fileHandleForReading.readDataToEndOfFile(); p.waitUntilExit()
    return String(data: d, encoding: .utf8)?.trimmingCharacters(in: .whitespacesAndNewlines) ?? ""
}
private func osa(_ s: String) -> String { sh("/usr/bin/osascript", ["-e", s]) }
private let appsLock = NSLock()
private var appsCached: (at: Date, map: [String: String]) = (.distantPast, [:])
private func apps() -> [String: String] {
    appsLock.lock()
    if Date().timeIntervalSince(appsCached.at) < 60, !appsCached.map.isEmpty { let m = appsCached.map; appsLock.unlock(); return m }
    appsLock.unlock()
    var found: [String: String] = [:]
    for dir in ["/System/Applications/Utilities", "/System/Applications", "/Applications", NSHomeDirectory() + "/Applications"] {
        for f in (try? FileManager.default.contentsOfDirectory(atPath: dir)) ?? [] where f.hasSuffix(".app") { found[String(f.dropLast(4)).lowercased()] = dir + "/" + f }
    }
    for (short, long) in ["chrome": "google chrome", "settings": "system settings", "vs code": "visual studio code", "vscode": "visual studio code", "finder": "finder"] { if let p = found[long] { found[short] = p } }
    found["finder"] = "/System/Applications/Finder.app"
    if !FileManager.default.fileExists(atPath: found["finder"]!) { found["finder"] = "/System/Library/CoreServices/Finder.app" }
    appsLock.lock(); appsCached = (Date(), found); appsLock.unlock()
    return found
}
private func volume() -> Int { Int(osa("output volume of (get volume settings)")) ?? 50 }
private func setVolume(_ n: Int) -> String { let v = min(100, max(0, n)), was = volume(); _ = osa("set volume output volume \(v) without output muted"); return "Volume is **\(v)%**, was \(was)%." }
private func go(_ url: String) { _ = sh(sky, ["open", url]) }   // skydive shows a tab he already has before making one
private func query(_ s: String) -> String { s.addingPercentEncoding(withAllowedCharacters: .alphanumerics) ?? "" }

// the keyboard's own media keys: 16 play or pause, 17 next, 18 previous
private func mediaKey(_ k: Int) {
    for (flag, state) in [(0xa00, 0xa), (0xb00, 0xb)] {
        NSEvent.otherEvent(with: .systemDefined, location: .zero, modifierFlags: NSEvent.ModifierFlags(rawValue: UInt(flag)), timestamp: 0, windowNumber: 0, context: nil, subtype: 8, data1: k << 16 | state << 8, data2: -1)?.cgEvent?.post(tap: .cghidEventTap)
    }
}
private func brightness(_ change: (Float) -> Float) -> String {
    typealias Get = @convention(c) (UInt32, UnsafeMutablePointer<Float>) -> Int32
    typealias Set = @convention(c) (UInt32, Float) -> Int32
    guard let lib = dlopen("/System/Library/PrivateFrameworks/DisplayServices.framework/DisplayServices", RTLD_NOW), let g = dlsym(lib, "DisplayServicesGetBrightness"), let s = dlsym(lib, "DisplayServicesSetBrightness") else { return "I couldn't reach the brightness." }
    var now: Float = 0.5; _ = unsafeBitCast(g, to: Get.self)(CGMainDisplayID(), &now)
    let v = min(1, max(0.02, change(now)))
    guard unsafeBitCast(s, to: Set.self)(CGMainDisplayID(), v) == 0 else { return "This screen's brightness can't be set from here." }
    return "Brightness is **\(Int((v * 100).rounded()))%**, was \(Int((now * 100).rounded()))%."
}
private func lockMac() -> Bool {
    guard let lib = dlopen("/System/Library/PrivateFrameworks/login.framework/Versions/Current/login", RTLD_NOW), let f = dlsym(lib, "SACLockScreenImmediate") else { return false }
    return unsafeBitCast(f, to: (@convention(c) () -> Int32).self)() == 0
}

// MARK: sums. Only numbers and + - x / ^ % brackets; anything else is not a sum.
func sum(_ raw: String) -> Double? {
    var t = " " + raw.lowercased().replacingOccurrences(of: #"(\d),(\d{3})"#, with: "$1$2", options: .regularExpression) + " "
    for (a, b) in [(#"\bplus\b"#, "+"), (#"\bminus\b"#, "-"), (#"\b(times|multiplied by|x)\b"#, "*"), (#"(?<=\d)x(?=\d)"#, "*"), (#"\b(divided by|over)\b"#, "/"), (#"\bto the power of\b"#, "^"), (#"(\d)\s*(percent|%) of\b"#, "$1/100*"), (#"(\d)\s*(percent|%)"#, "$1/100"), ("×", "*"), ("÷", "/")] { t = t.replacingOccurrences(of: a, with: b, options: .regularExpression) }
    let c = Array(t.filter { !$0.isWhitespace }); var i = 0
    guard raw.range(of: #"\d{4}-\d{1,2}-\d{1,2}"#, options: .regularExpression) == nil, raw.split(whereSeparator: { !$0.isNumber && $0 != "." && $0 != "," }).count > 1 else { return nil }
    guard c.contains(where: { "+-*/^".contains($0) }), c.allSatisfy({ $0.isNumber || "+-*/^().".contains($0) }) else { return nil }
    func atom() -> Double? {
        guard i < c.count else { return nil }
        if c[i] == "-" { i += 1; return atom().map { -$0 } }
        if c[i] == "(" { i += 1; guard let v = add(), i < c.count, c[i] == ")" else { return nil }; i += 1; return v }
        let s = i; while i < c.count, c[i].isNumber || c[i] == "." { i += 1 }
        return Double(String(c[s..<i]))
    }
    func power() -> Double? { guard let a = atom() else { return nil }; if i < c.count, c[i] == "^" { i += 1; return power().map { pow(a, $0) } }; return a }
    func times() -> Double? {
        guard var a = power() else { return nil }
        while i < c.count, c[i] == "*" || c[i] == "/" { let o = c[i]; i += 1; guard let b = power() else { return nil }; a = o == "*" ? a * b : a / b }
        return a
    }
    func add() -> Double? {
        guard var a = times() else { return nil }
        while i < c.count, c[i] == "+" || c[i] == "-" { let o = c[i]; i += 1; guard let b = times() else { return nil }; a = o == "+" ? a + b : a - b }
        return a
    }
    guard let v = add(), i == c.count, v.isFinite else { return nil }
    return v
}

// MARK: timers. They survive a restart; Comet rings when one is up.
enum Timers {
    struct One: Codable { let id: String, label: String, from: Date, to: Date }
    static var all: [One] = (prefs.data(forKey: "timers")).flatMap { try? JSONDecoder().decode([One].self, from: $0) } ?? [] {
        didSet { prefs.set(try? JSONEncoder().encode(all), forKey: "timers"); onChange() }
    }
    static var onChange: () -> Void = {}
    static var json: [[String: Any]] { all.map { ["id": $0.id, "l": $0.label, "t0": $0.from.timeIntervalSince1970 * 1000, "t1": $0.to.timeIntervalSince1970 * 1000] } }
    static func due() -> [One] { let now = Date(), up = all.filter { $0.to <= now }; if !up.isEmpty { all.removeAll { $0.to <= now } }; return up }
    static func say(_ s: Double) -> String {
        let n = Int(s.rounded()), h = n / 3600, m = n % 3600 / 60, r = n % 60
        func p(_ v: Int, _ w: String) -> String { v == 0 ? "" : "\(v) \(w)\(v == 1 ? "" : "s")" }
        return [p(h, "hour"), p(m, "minute"), p(r, "second")].filter { !$0.isEmpty }.joined(separator: " ")
    }
    static func seconds(_ t: String) -> Double? {
        let words = ["a": 1.0, "an": 1, "one": 1, "two": 2, "three": 3, "five": 5, "ten": 10, "fifteen": 15, "twenty": 20, "thirty": 30, "half an": 0.5, "isang": 1, "dalawang": 2, "limang": 5, "sampung": 10]
        guard let x = try? NSRegularExpression(pattern: #"\b(\d+(?:\.\d+)?|half an|an?|one|two|three|five|ten|fifteen|twenty|thirty|isang|dalawang|limang|sampung)[ -]*(hours?|hrs?|oras|minutes?|mins?|minuto|seconds?|secs?|segundo)\b"#) else { return nil }
        var total = 0.0
        for m in x.matches(in: t, range: NSRange(t.startIndex..., in: t)) {
            guard let a = Range(m.range(at: 1), in: t), let b = Range(m.range(at: 2), in: t), let v = Double(t[a]) ?? words[String(t[a])] else { continue }
            total += v * (t[b].hasPrefix("h") || t[b] == "oras" ? 3600 : t[b].hasPrefix("m") ? 60 : 1)
        }
        return total >= 1 && total <= 86400 ? total : nil
    }
    static func set(_ secs: Double, _ label: String) -> String {
        all.append(One(id: String(UUID().uuidString.prefix(8)), label: label, from: Date(), to: Date().addingTimeInterval(secs)))
        let f = DateFormatter(); f.dateFormat = "h:mm a"
        return label.isEmpty ? "**\(say(secs))** on the clock, until \(f.string(from: Date().addingTimeInterval(secs)))." : "I'll remind you in **\(say(secs))**, at \(f.string(from: Date().addingTimeInterval(secs))): \(label)."
    }
}

// MARK: user instants. Saved when Charlie says "add to instant" or "make that an instant".
private func normalizeInstant(_ raw: String) -> String {
    var t = raw.lowercased().trimmingCharacters(in: CharacterSet(charactersIn: " ,.!?"))
    t = t.replacingOccurrences(of: "^((please|paki|okay|ok|sige|hey|uh+|um+|can you|could you|pwede bang?)[, ]+)+", with: "", options: .regularExpression)
    t = t.replacingOccurrences(of: #"^i (?=(?:open|launch|go to|close|quit|mute|unmute|pause|play|skip|lock)\b)"#, with: "", options: .regularExpression)
    t = t.replacingOccurrences(of: #"^mag[- ]?op[ei]n(?: ng| ang| yung)? "#, with: "open ", options: .regularExpression)
    return t.replacingOccurrences(of: "( (please|po|nga|naman|for me|muna))+$", with: "", options: .regularExpression)
}
enum UserInstants {
    static var all: [String: String] {
        get { (prefs.dictionary(forKey: "userInstants") as? [String: String]) ?? [:] }
        set { prefs.set(newValue, forKey: "userInstants") }
    }
    static func match(_ t: String) -> String? { all[t] }
    static func saveLast() -> String {
        let isMeta = { (s: String) in s.range(of: "^(add|make|save).{0,20}instant", options: [.regularExpression, .caseInsensitive]) != nil }
        guard let last = app?.recent.last(where: { !isMeta($0.q) && !$0.a.isEmpty && $0.a != "(did not finish)" }) else {
            return "Nothing recent to add to instant."
        }
        let key = normalizeInstant(last.q)
        guard !key.isEmpty else { return "Nothing recent to add to instant." }
        var map = all; map[key] = last.a; all = map
        return "Added **\"\(last.q)\"** to instant."
    }
}

// MARK: dynamic instants from ~/Library/Application Support/Comet/instants.json (no rebuild needed).
enum DynamicInstants {
    struct Entry: Codable {
        let pattern: String
        let app: String?
        let type: String
        let action: String
        let reply: String?
    }
    private static let path = NSHomeDirectory() + "/Library/Application Support/Comet/instants.json"
    private static let lock = NSLock()
    private static var cachedMtime: Date?
    private static var cached: [Entry] = []

    private static func load() -> [Entry] {
        lock.lock(); defer { lock.unlock() }
        guard let attrs = try? FileManager.default.attributesOfItem(atPath: path),
              let mtime = attrs[.modificationDate] as? Date else { return [] }
        if cachedMtime == mtime { return cached }
        guard let data = try? Data(contentsOf: URL(fileURLWithPath: path)),
              let list = try? JSONDecoder().decode([Entry].self, from: data) else { return cached }
        cachedMtime = mtime
        cached = list
        return list
    }

    static func matchesText(_ t: String) -> Bool {
        for e in load() {
            if t.range(of: "^(" + e.pattern + ")$", options: .regularExpression) != nil { return true }
        }
        return false
    }

    static func match(_ t: String) -> (() -> String)? {
        let front = NSWorkspace.shared.frontmostApplication?.localizedName
        for e in load() {
            if let reqApp = e.app, !reqApp.isEmpty, front != reqApp { continue }
            guard t.range(of: "^(" + e.pattern + ")$", options: .regularExpression) != nil else { continue }
            let msg = e.reply ?? "Done."
            switch e.type {
            case "osascript": return { _ = osa(e.action); return msg }
            case "skydive":
                let args = e.action.split(separator: " ").map(String.init)
                return { _ = sh(sky, args); return msg }
            case "open": return { go(e.action); return msg }
            case "shell": return { _ = sh("/bin/zsh", ["-c", e.action]); return msg }
            case "reply": return { e.reply ?? e.action }
            default: continue
            }
        }
        return nil
    }
}

private let instantOrdinals: [(String, Int)] = [
    ("first|1st|una|forst", 1), ("second|2nd|pangalawa|ikalawa", 2), ("third|3rd|3k|turd|pangatlo|ikatlo", 3),
    ("fourth|4th|pang-?apat", 4), ("fifth|5th|panlima", 5), ("sixth|6th|pang-?anim", 6),
    ("seventh|7th|pampito", 7), ("eighth|8th|pangwalo", 8), ("ninth|9th|pansiyam", 9), ("tenth|10th|pangsampu", 10)
]
private let instantDevo = "https://chaelri.github.io/devo/"
private let instantSites: [String: String] = [
    "youtube": "https://www.youtube.com", "yt": "https://www.youtube.com", "netflix": "https://www.netflix.com",
    "gmail": "https://mail.google.com", "my gmail": "https://mail.google.com", "google": "https://www.google.com",
    "github": "https://github.com", "facebook": "https://www.facebook.com", "messenger": "https://www.messenger.com",
    "instagram": "https://www.instagram.com", "google drive": "https://drive.google.com", "chatgpt": "https://chatgpt.com",
    "claude": "https://claude.ai", "google calendar": "https://calendar.google.com",
    "devo": instantDevo, "devo app": instantDevo, "divo": instantDevo, "divo app": instantDevo, "devotion": instantDevo, "devotion app": instantDevo
]

enum InstantTier { case safe, careful, none }

// Pure, thread-safe speed classification for Ear: safe reversible instants fire at 0.15s; destructive/closing ones wait 0.65s.
func instantTier(_ raw: String) -> InstantTier {
    let t = normalizeInstant(raw)
    guard !t.isEmpty else { return .none }
    func m(_ p: String) -> Bool { t.range(of: "^(" + p + ")$", options: .regularExpression) != nil }
    func rest(_ p: String) -> String? { guard let r = t.range(of: "^(" + p + ")", options: .regularExpression) else { return nil }; let s = t[r.upperBound...].trimmingCharacters(in: CharacterSet(charactersIn: " ,.:")); return s.isEmpty ? nil : s }

    // Tier 1 (careful): closing/locking/cancelling actions wait 0.65s so corrections like "...no, just this tab" land first.
    if m("close (all )?other tabs")
        || m("(close|quit|isara( mo)?)( the| this)? (window|app)")
        || m("lock( the| my)?( mac| screen| computer| laptop| macbook)|i-?lock mo( na)?( ang| yung)?( mac| screen| laptop)?")
        || m("(turn off|sleep)( the| my)? (screen|display)")
        || m("(cancel|stop|remove|clear)( the| my| all| all my)* (timers?|reminders?)") { return .careful }
    if let r = rest("(quit|close|isara( mo)?( ang| yung)?) (the |my )?"), apps()[r.replacingOccurrences(of: " app$", with: "", options: .regularExpression)] != nil { return .careful }

    // Tier 0 (safe, reversible, self-contained): fire at 0.15s!
    if let r = rest("(open|hope in|hoping|opin|up in|pop in|poppin|launch|go to|buksan( mo)?( ang| yung)?) (the |my )?"), instantSites[r] != nil { return .safe }
    if let r = rest("(open|hope in|hoping|opin|up in|pop in|poppin|papa and|papa new|papa|launch|click|buksan( mo)?( ang| yung)?) (the )?") {
        let clean = r.replacingOccurrences(of: #"\b(unread|hindi pa nababasa|one|item|chat|video|result)\b"#, with: "", options: .regularExpression).trimmingCharacters(in: .whitespaces)
        if instantOrdinals.contains(where: { clean.range(of: "^(\($0.0))$", options: .regularExpression) != nil }) { return .safe }
    }
    if let r = rest("(open|launch|buksan( mo)?( ang| yung)?) (the |my )?"), apps()[r.replacingOccurrences(of: " app$", with: "", options: .regularExpression)] != nil { return .safe }
    if m("(open|show( me)?( on)?|turn on|buksan( mo)?( ang| yung)?|ipakita( mo)?( ang| yung)?) (the |my )?(mac )?(camera|cam|mirror)( window| screen)?") { return .safe }
    if m("(can you |do you )?hear me|are you (there|listening)|naririnig mo( ba)?( ako| ko)?") { return .safe }
    if m("go back( a page)?|bumalik") { return .safe }
    // Sound/media (exclude bare "play" so "play ... <song>" is never cut off)
    if m("(turn (the )?)?volume up|(turn (it )?up|lakasan)( mo)?( ang| yung)?( the)?( volume| sound)?|louder")
        || m("(turn (the )?)?volume down|turn (it )?down( the volume)?|hinaan( mo)?( ang| yung)?( volume| sound)?|quieter")
        || m("(set )?(the )?volume( to| at)? [0-9]{1,3}( ?%| percent)?")
        || m("mute( the)?( mac| sound| volume)?|unmute( the)?( mac| sound| volume)?")
        || m("(i-?)?(pause|resume)( mo)?( ang| yung)?( it| the| this)?( music| song| video| kanta)?( na)?|(i-?)?play( mo)?( ang| yung)? (it|the|this|music|song|video|kanta)( music| song| video| kanta)?( na)?|(stop|itigil mo)( the| ang| yung)? (music|song|video|kanta)")
        || m("(play )?(the )?next( one| song| track| video)?|skip( this| it)?( song| track| one)?|(sunod|next) na( kanta)?")
        || m("(play )?(the )?(previous|last)( one| song| track)|go back a (song|track)") { return .safe }
    // Screen safe
    if m("(turn (the )?)?brightness up|(make it )?brighter|liwanagan mo( ang| yung)?( screen)?|turn up the brightness")
        || m("(turn (the )?)?brightness down|(make it )?dimmer|dim( the)?( screen| display)?|turn down the brightness|(diliman|dilimin) mo( ang| yung)?( screen)?")
        || m("(set )?(the )?brightness( to| at)? [0-9]{1,3}( ?%| percent)?|(max|full)( the)? brightness")
        || m("(turn on |switch to |use |go )?dark mode( on)?|turn off dark mode|(turn on |switch to |use |go )?light mode( on)?|dark mode off")
        || m("(make( (it|this|the|current))?( window)? |go |enter |i-?)?full ?screen( (it|this|the|current)( window)?| window)?( mo)?") { return .safe }
    // Info
    if m("(what('s| is) )?(my |the )?battery( level| percent(age)?| status)?|how much battery( do i have| is left)?|ilang( percent)?( na)?( ang| yung)? battery( ko)?")
        || m("(what('s| is) the |what )time( is it)?( now)?|time( now)?|anong oras na( ba)?")
        || m("(what('s| is) )?(the |today'?s )?(date|day)( is it)?( today| now)?|what day is (it|today)|anong (araw|petsa)( na)?( ngayon| ba)*") { return .safe }
    if DynamicInstants.matchesText(t) || UserInstants.match(t) != nil { return .safe }
    return .none
}

// nil: not one of these. Otherwise the closure does it and returns what to say.
func instant(_ raw: String) -> (() -> String)? {
    let t = normalizeInstant(raw)
    func m(_ p: String) -> Bool { t.range(of: "^(" + p + ")$", options: .regularExpression) != nil }
    func rest(_ p: String) -> String? { guard let r = t.range(of: "^(" + p + ")", options: .regularExpression) else { return nil }; let s = t[r.upperBound...].trimmingCharacters(in: CharacterSet(charactersIn: " ,.:")); return s.isEmpty ? nil : s }
    if m("(add( (that|this|it))? to|make( (that|this|it))?( as)? an?|save( (that|this|it))?( as| to)?( an?)?) instant") { return { UserInstants.saveLast() } }
    let pals = "( (your|ur|the|my|yung|ang|si|sila|mga))*( (partners?|builder|friends))( mo| niya)?( now| na)?"
    if m("(show( me)?|let me see|can i see|call( out)?|(i)?pakita( mo)?|(i)?labas( mo)?)" + pals) || m("(where('?re| are| is|'s)?|wherte are|(na)?sa?an|asan)( na)?" + pals) { return { DispatchQueue.main.async { Partner.visit() }; return "Here are my partners." } }
    if m("(can you |do you )?hear me|are you (there|listening)|naririnig mo( ba)?( ako| ko)?") { return { "Yes, I can hear you." } }
    // the camera window
    if m("(open|show( me)?( on)?|turn on|buksan( mo)?( ang| yung)?|ipakita( mo)?( ang| yung)?) (the |my )?(mac )?(camera|cam|mirror)( window| screen)?") { return { Mirror.shared.open() } }
    if Mirror.shared.isOpen, m("(close|hide|turn off|stop|isara( mo)?( ang| yung)?|patayin( mo)?( ang| yung)?) (the |my )?(mac )?(camera|cam|mirror)( window| screen)?") { return { Mirror.shared.close() } }
    if m("(go to |open |launch |buksan( mo)?( ang| yung)? )?(the |my )?messages") {
        let u = osa("tell application \"Google Chrome\" to get URL of active tab of front window").lowercased()
        if u.contains("tiktok.com") { return { _ = sh(sky, ["click", "Messages"]); return "TikTok **Messages** is open." } }
        if u.contains("instagram.com") { return { _ = sh(sky, ["click", "Messages"]); return "Instagram **Messages** is open." } }
        if u.contains("facebook.com") { return { go("https://www.messenger.com/"); return "**Messenger** is open." } }
    }

    if let r = t.range(of: #"^close (?:all )?(?:the |other )?tabs(?:,| and)? (?:remain|except|keep|itira(?: mo)?(?: ang| yung)?|matitira(?: lang)?) (.+)$"#, options: .regularExpression) {
        let keep = String(t[r]).replacingOccurrences(of: #"^close (?:all )?(?:the |other )?tabs(?:,| and)? (?:remain|except|keep|itira(?: mo)?(?: ang| yung)?|matitira(?: lang)?) "#, with: "", options: .regularExpression).trimmingCharacters(in: .whitespacesAndNewlines)
        let hosts = ["youtube": "youtube.com", "yt": "youtube.com", "messenger": "messenger.com", "facebook": "facebook.com", "instagram": "instagram.com", "tiktok": "tiktok.com", "netflix": "netflix.com", "gmail": "mail.google.com", "google": "google.com", "github": "github.com", "devo": "chaelri.github.io/devo", "devotion": "chaelri.github.io/devo", "chatgpt": "chatgpt.com", "claude": "claude.ai"]
        let needle = hosts[keep] ?? keep
        return {
            let safe = needle.replacingOccurrences(of: "\"", with: "")
            let res = osa("""
            tell application "Google Chrome"
                set w to front window
                set kept to count of (tabs of w whose URL contains "\(safe)" or title contains "\(safe)")
                if kept > 0 then
                    close (tabs of w whose URL does not contain "\(safe)" and title does not contain "\(safe)")
                    return "ok"
                end if
                return "none"
            end tell
            """)
            return res == "ok" ? "Done." : "No **\(keep)** tab found to keep."
        }
    }
    if m("close (all )?other tabs") {
        return {
            _ = osa("tell application \"Google Chrome\" to tell front window to close (tabs whose index is not (active tab index))")
            return "Done."
        }
    }
    if m("(go )?(back|bap)( a page| please)?|bumalik"), NSWorkspace.shared.frontmostApplication?.localizedName == "Google Chrome" {
        return {
            _ = osa("tell application \"Google Chrome\" to tell active tab of front window to go back")
            return "Done."
        }
    }

    if let r = t.range(of: "^(open|launch|buksan( mo)?( ang| yung)?) (the |my )?", options: .regularExpression), let path = apps()[String(t[r.upperBound...]).replacingOccurrences(of: " app$", with: "", options: .regularExpression)] {
        let name = ((path as NSString).lastPathComponent as NSString).deletingPathExtension
        return { _ = sh("/usr/bin/open", [path]); return "Opened **\(name)**." }
    }
    if m("(close|quit|isara( mo)?)( the| this)? (window|app)") {
        if let a = NSWorkspace.shared.frontmostApplication, !["Finder", "Comet", "Island"].contains(a.localizedName ?? "") {
            return { a.terminate(); return "Closing **\(a.localizedName ?? "app")**." }
        }
    }
    if let r = rest("(quit|close|isara( mo)?( ang| yung)?) (the |my )?"), let a = NSWorkspace.shared.runningApplications.first(where: { $0.activationPolicy == .regular && [$0.localizedName?.lowercased(), $0.localizedName?.lowercased().replacingOccurrences(of: "google ", with: "")].contains(r.replacingOccurrences(of: " app$", with: "", options: .regularExpression)) }), a.localizedName != "Finder" {
        return { a.terminate(); return "Closing **\(a.localizedName ?? r)**. It asks first if something isn't saved." }
    }

    if let r = rest("(open|hope in|hoping|opin|up in|pop in|poppin|papa and|papa new|papa|launch|click|buksan( mo)?( ang| yung)?) (the )?") {
        let unread = r.range(of: #"\b(unread|hindi pa nababasa)\b"#, options: .regularExpression) != nil
        let clean = r.replacingOccurrences(of: #"\b(unread|hindi pa nababasa|one|item|chat|video|result)\b"#, with: "", options: .regularExpression).trimmingCharacters(in: .whitespaces)
        if let hit = instantOrdinals.first(where: { clean.range(of: "^(\($0.0))$", options: .regularExpression) != nil }) {
            return {
                _ = sh(sky, unread ? ["item", "\(hit.1)", "unread"] : ["item", "\(hit.1)"])
                return "Done."
            }
        }
    }

    if let r = rest("(open|hope in|hoping|opin|up in|pop in|poppin|launch|go to|buksan( mo)?( ang| yung)?) (the |my )?"), let u = instantSites[r] { return { go(u); return "**\(Scene.name(u))** is open." } }

    // sound
    if m("(turn (the )?)?volume up|(turn (it )?up|lakasan)( mo)?( ang| yung)?( the)?( volume| sound)?|louder") { return { setVolume(volume() + 15) } }
    if m("(turn (the )?)?volume down|turn (it )?down( the volume)?|hinaan( mo)?( ang| yung)?( volume| sound)?|quieter") { return { setVolume(volume() - 15) } }
    if m("(set )?(the )?volume( to| at)? [0-9]{1,3}( ?%| percent)?"), let n = Int(t.filter(\.isNumber)) { return { setVolume(n) } }
    if m("mute( the)?( mac| sound| volume)?") { return { _ = osa("set volume with output muted"); return "**Muted**." } }
    if m("unmute( the)?( mac| sound| volume)?") { return { _ = osa("set volume without output muted"); return "**Unmuted**." } }
    if m("(i-?)?(play|pause|resume)( mo)?( ang| yung)?( it| the| this)?( music| song| video| kanta)?( na)?|(stop|itigil mo)( the| ang| yung)? (music|song|video|kanta)") { return { mediaKey(16); return "**Play or pause** pressed." } }
    if m("(play )?(the )?next( one| song| track| video)?|skip( this| it)?( song| track| one)?|(sunod|next) na( kanta)?") { return { mediaKey(17); return "**Next** one." } }
    if m("(play )?(the )?(previous|last)( one| song| track)|go back a (song|track)") { return { mediaKey(18); return "**Previous** one." } }

    // screen
    if m("(turn (the )?)?brightness up|(make it )?brighter|liwanagan mo( ang| yung)?( screen)?|turn up the brightness") { return { brightness { $0 + 0.15 } } }
    if m("(turn (the )?)?brightness down|(make it )?dimmer|dim( the)?( screen| display)?|turn down the brightness|(diliman|dilimin) mo( ang| yung)?( screen)?") { return { brightness { $0 - 0.15 } } }
    if m("(set )?(the )?brightness( to| at)? [0-9]{1,3}( ?%| percent)?"), let n = Int(t.filter(\.isNumber)) { return { brightness { _ in Float(n) / 100 } } }
    if m("(max|full)( the)? brightness") { return { brightness { _ in 1 } } }
    if m("(turn on |switch to |use |go )?dark mode( on)?") { return { _ = osa("tell application \"System Events\" to tell appearance preferences to set dark mode to true"); return "**Dark mode** is on." } }
    if m("(turn off dark mode|(turn on |switch to |use |go )?light mode( on)?|dark mode off)") { return { _ = osa("tell application \"System Events\" to tell appearance preferences to set dark mode to false"); return "**Light mode** is on." } }
    if m("lock( the| my)?( mac| screen| computer| laptop| macbook)|i-?lock mo( na)?( ang| yung)?( mac| screen| laptop)?") { return { lockMac() ? "**Locked**." : "I couldn't lock it. Press Control, Command and Q." } }
    if m("(turn off|sleep)( the| my)? (screen|display)") { return { _ = sh("/usr/bin/pmset", ["displaysleepnow"]); return "The **screen is off**." } }
    if m("(make( (it|this|the|current))?( window)? |go |enter |i-?)?full ?screen( (it|this|the|current)( window)?| window)?( mo)?") {
        return {
            _ = osa("""
            tell application "System Events"
                tell (first process whose frontmost is true)
                    try
                        if value of attribute "AXFullScreen" of window 1 is false then set value of attribute "AXFullScreen" of window 1 to true
                    on error
                        keystroke "f" using {command down, control down}
                    end try
                end tell
            end tell
            """)
            return "Done."
        }
    }

    // open Chrome tabs (instant, zero-LLM, background-safe)
    if m("(check |list |show )?(what |which )?(my |all )?(open )?(chrome )?tabs( i have| are)?( open)?( in chrome)?|ano(ng)?( mga)?( open)?( chrome)? tabs( ko| na open)?") {
        return {
            let raw = sh(sky, ["--bg", "tabs"])
            let lines = raw.components(separatedBy: "\n").map { $0.trimmingCharacters(in: .whitespaces) }.filter { !$0.isEmpty }
            if lines.isEmpty || raw.hasPrefix("STOPPED") { return "No **Chrome** tabs are open." }
            let list = lines.prefix(12).map { l -> String in
                let active = l.hasPrefix("*")
                let name = l.trimmingCharacters(in: CharacterSet(charactersIn: "* "))
                return "- \(active ? "**\(name)** (active)" : name)"
            }.joined(separator: "\n")
            return "You have **\(lines.count) Chrome tab\(lines.count == 1 ? "" : "s")** open:\n\(list)"
        }
    }

    // battery, clock, sums
    if m("(what('s| is) )?(my |the )?battery( level| percent(age)?| status)?|how much battery( do i have| is left)?|ilang( percent)?( na)?( ang| yung)? battery( ko)?") {
        return {
            let s = sh("/usr/bin/pmset", ["-g", "batt"])
            guard let r = s.range(of: "[0-9]+%", options: .regularExpression) else { return "I couldn't read the battery." }
            return "Battery is **\(s[r])**, \(s.contains("'AC Power'") ? "plugged in" : "on battery")."
        }
    }
    func clock(_ f: String) -> String { let d = DateFormatter(); d.locale = Locale(identifier: "en_US"); d.dateFormat = f; return d.string(from: Date()) }
    if m("(what('s| is) the |what )time( is it)?( now)?|time( now)?|anong oras na( ba)?") { return { "It's **\(clock("h:mm a"))**." } }
    if m("(what('s| is) )?(the |today'?s )?(date|day)( is it)?( today| now)?|what day is (it|today)|anong (araw|petsa)( na)?( ngayon| ba)*") { return { "It's **\(clock("EEEE, MMMM d"))**." } }
    if let v = sum(t.replacingOccurrences(of: "^(what('s| is)|how much is|magkano( ang)?|ilan( ang)?|compute|calculate) ", with: "", options: .regularExpression)) {
        let f = NumberFormatter(); f.numberStyle = .decimal; f.maximumFractionDigits = 4
        return { "**\(f.string(from: v as NSNumber) ?? "\(v)")**" }
    }

    // timers
    if m("(cancel|stop|remove|clear)( the| my| all| all my)* (timers?|reminders?)"), !Timers.all.isEmpty { return { Timers.all = []; return "**Timer cancelled**." } }
    if m("(how much time( is)? left|how long( is)? left|ilang minuto na lang|(check|show)( the| my)* timers?)( on( the| my) timer)?"), !Timers.all.isEmpty {
        return { Timers.all.map { "**\(Timers.say($0.to.timeIntervalSinceNow))** left" + ($0.label.isEmpty ? "" : ": \($0.label)") }.joined(separator: "\n") + "." }
    }
    if t.range(of: "^(set |start |mag-?set ng |mag-?)?(a |an |the )?.{0,18}\\btimer\\b", options: .regularExpression) != nil, t.split(separator: " ").count <= 10, let s = Timers.seconds(t) { return { Timers.set(s, "") } }
    for p in ["^(remind me|ipaalala mo sa akin|paalala)( na| to)? in (.+?) (to|na|about) (.+)$", "^(remind me|ipaalala mo sa akin) (to|na|about) (.+) in (.+)$"] {
        guard let x = try? NSRegularExpression(pattern: p), let r = x.firstMatch(in: t, range: NSRange(t.startIndex..., in: t)) else { continue }
        func g(_ i: Int) -> String { Range(r.range(at: i), in: t).map { String(t[$0]) } ?? "" }
        let when = p.hasSuffix("in (.+)$") ? g(4) : g(3), what = p.hasSuffix("in (.+)$") ? g(3) : g(5)
        if let s = Timers.seconds(when), when.split(separator: " ").count <= 6 { return { Timers.set(s, what) } }
    }

    // a plain search, opened to stay. With "and play it" or his own things in it, the agent does the job.
    let mine = t.range(of: #"\b(and|then|tapos|saka|repo|folder|files?|downloads|drive|gmail|mac|code|chat|my|ko|natin|history|messages?)\b"#, options: .regularExpression) != nil
    if !mine {
        if let q = rest("(search|look up|hanap(in)?( mo)?( ang| yung)?|i-?search( mo)?( ang| yung)?) (youtube|yt) (for )?") ?? rest("open (youtube|yt) for ") ?? rest("youtube (search )?(for )?") { return { go("https://www.youtube.com/results?search_query=" + query(q)); return "YouTube results for **\(q)** are open." } }
        if let q = rest("(search|look up|hanap(in)?( mo)?( ang| yung)?|i-?search( mo)?( ang| yung)?) google (for )?") ?? rest("(i-?)?google( mo)?( ang| yung)? (search )?(for )?"), q.range(of: "^(chrome|drive|docs|sheets|maps|calendar|photos|play|cloud|meet)\\b", options: .regularExpression) == nil { return { go("https://www.google.com/search?q=" + query(q)); return "Google results for **\(q)** are open." } }
        for (tail, site) in [("(on|in|sa) (youtube|yt)", "YouTube"), ("(on|in|sa) google", "Google")] {
            if let q = rest("(search|look up|look for|find|hanap(in)?( mo)?( ang| yung)?|i-?search( mo)?( ang| yung)?) (for )?"), let r = q.range(of: " " + tail + "$", options: .regularExpression) {
                let w = String(q[..<r.lowerBound])
                return { go((site == "YouTube" ? "https://www.youtube.com/results?search_query=" : "https://www.google.com/search?q=") + query(w)); return "\(site) results for **\(w)** are open." }
            }
        }
    }
    if let fn = DynamicInstants.match(t) { return fn }
    if let reply = UserInstants.match(t) { return { reply } }
    return nil
}

// "use Opus ..." (speech hears "use of bus"): what is left to ask, or nil if Opus was not asked for.
func opusAsk(_ t: String) -> String? {
    let word = "(use|using|switch to|gamitin mo( si| ang| yung)?|gamit ka ng) (opus|o ?pus|opos|of us|of bus|a bus)\\b( for this| dito| now| na| muna| please)*"
    for p in ["^((please|paki|okay|ok|sige|hey)[, ]+)*" + word + "([ ,.:]+(to |and |then )?|$)", "[ ,.]+(and |then )?" + word + "$"] {
        if let r = t.range(of: p, options: [.regularExpression, .caseInsensitive]) { var s = t; s.removeSubrange(r); return s.trimmingCharacters(in: CharacterSet(charactersIn: " ,.")) }
    }
    return nil
}
