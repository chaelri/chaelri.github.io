// The first layer: Comet's own small model on this Mac (local.py). It knows the jobs he keeps asking for, names the one a
// sentence means in about 40 ms, and Comet does it without Claude. Not sure, not known or stuck: Claude does it, and Comet
// learns the clean steps from what Claude did. The jobs are in `jobs.json` next to the chat, only on this Mac.
import AppKit

private func has(_ t: String, _ p: String) -> Bool { t.range(of: p, options: [.regularExpression, .caseInsensitive]) != nil }

enum Jobs {
    // cmds: shell lines, or a move Comet makes itself: "as:volume {t}" (instant.swift), "play:{t}", "full:".
    // {t} is the value as plain words, {v} the same ready for a web address, {sky} is Skydive.
    struct Job: Codable {
        var name: String, about: String, value = "", cmds: [String], own = false   // own: came with Comet, not learned
        var phrases: [String] = [], used = 0, fails = 0, made = Date()
    }
    struct Book: Codable { var jobs: [Job], nots: [String], songs: [String]? = nil, here: [Here.Way]? = nil, links: [String: Int]? = nil, quick: [String: Int]? = nil }   // nots: said once, done wrong
    static let file = home + "/jobs.json"
    static let own: [Job] = [
        Job(name: "youtube", about: "open the YouTube home page", cmds: ["as:open youtube"], own: true),
        Job(name: "messenger", about: "open Messenger", cmds: ["as:open messenger"], own: true),
        Job(name: "open_app", about: "open another app or website by its name", value: "name", cmds: ["as:open {t}"], own: true),
        Job(name: "devo", about: "open Devo, his devotion app", cmds: ["{sky} open https://chaelri.github.io/devo/"], own: true),
        Job(name: "ascend", about: "open Ascend, Karla's calisthenics app", cmds: ["{sky} open https://chaelri.github.io/ascend/"], own: true),
        Job(name: "gem_arena", about: "open the game Gem Arena (Last Rank)", cmds: ["{sky} open https://chaelri.github.io/gem-arena/"], own: true),
        Job(name: "my_website", about: "open his own website", cmds: ["{sky} open https://chaelri.github.io/"], own: true),
        Job(name: "finder", about: "open Finder", cmds: ["open -a Finder"], own: true),
        Job(name: "camera", about: "open the camera", cmds: ["as:open camera"], own: true),
        Job(name: "fullscreen", about: "make the window or video full screen", cmds: ["full:"], own: true),
        Job(name: "play_song", about: "play a song by its title, on YouTube", value: "title", cmds: ["play:{t}"], own: true),
        Job(name: "pause_music", about: "pause or resume the music or video", cmds: ["as:pause"], own: true),
        Job(name: "next_song", about: "skip to the next song", cmds: ["as:next song"], own: true),
        Job(name: "volume", about: "set the sound volume to a number", value: "number", cmds: ["as:volume {t}"], own: true),
        Job(name: "louder", about: "make the sound louder", cmds: ["as:louder"], own: true),
        Job(name: "quieter", about: "make the sound quieter", cmds: ["as:quieter"], own: true),
        Job(name: "brighter", about: "make the Mac's screen brighter", cmds: ["as:brighter"], own: true),
        Job(name: "dimmer", about: "make the Mac's screen dimmer", cmds: ["as:dimmer"], own: true),
        Job(name: "wikipedia", about: "open the Wikipedia page about a topic", value: "topic", cmds: ["{sky} open \"https://en.wikipedia.org/w/index.php?search={v}\""], own: true),
        Job(name: "images", about: "show Google Images of a topic", value: "topic", cmds: ["{sky} open \"https://www.google.com/search?udm=2&q={v}\""], own: true),
        Job(name: "open_item", about: "open the Nth item in the list on screen (first, second, third, unread...)", value: "place", cmds: ["item:{t}"], own: true),
        Job(name: "youtube_search", about: "search YouTube for a topic", value: "topic", cmds: ["{sky} open \"https://www.youtube.com/results?search_query={v}\""], own: true),
    ]
    static let examples = [["buksan mo yung messages ko", "messenger"], ["patugtog ka ng Beer by Itchyworms", "play_song Beer by Itchyworms"], ["make it 30 percent volume", "volume 30"],
                           ["pakibukas yung Notes", "open_app Notes"], ["hinaan mo konti", "quieter"], ["what is a messenger RNA", "NONE"], ["open the pull request and fix the bug", "NONE"],
                           ["open first", "open_item first"], ["open the second one", "open_item second"], ["ang ganda ng website nila", "NONE"], ["kumain ka na ba", "NONE"]]
    static var book: Book = load() { didSet { save(); share(); Map.share() } }
    private static func save() {
        let e = JSONEncoder(); e.outputFormatting = [.prettyPrinted, .withoutEscapingSlashes, .sortedKeys]
        guard let d = try? e.encode(book) else { return }
        try? d.write(to: URL(fileURLWithPath: file), options: .atomic); try? FileManager.default.setAttributes([.posixPermissions: 0o600], ofItemAtPath: file)
    }
    private static func load() -> Book {
        var b = Book(jobs: [], nots: [])
        if let d = FileManager.default.contents(atPath: file) {
            if let x = try? JSONDecoder().decode(Book.self, from: d) { b = x }
            else { try? FileManager.default.copyItem(atPath: file, toPath: file + ".broken"); note("jobs.json could not be read, kept as jobs.json.broken") }
        }
        // learned ones stay as they are; what came with Comet follows the code
        for j in own { if let i = b.jobs.firstIndex(where: { $0.name == j.name }) { b.jobs[i].own = true; b.jobs[i].about = j.about; b.jobs[i].value = j.value; b.jobs[i].cmds = j.cmds } else { b.jobs.append(j) } }
        b.jobs.removeAll { j in j.own && !own.contains { $0.name == j.name } }
        return b
    }
    // The ear listens for the names in his jobs and the songs he plays, newest first; short, or Whisper starts hearing them in noise.
    static func share() {
        var names: [String] = []
        for j in book.jobs.filter({ !$0.own }).sorted(by: { ($0.used, $0.made) > ($1.used, $1.made) }) {
            let about = j.about.replacingOccurrences(of: #"\(.*?\)"#, with: "", options: .regularExpression)
            guard let r = about.range(of: #"(?<=\s)\p{Lu}[\w']*(\s\p{Lu}[\w']*)*"#, options: .regularExpression) else { continue }
            names.append(String(about[r]))
        }
        names = Array(names.prefix(8)) + (book.songs ?? []).suffix(6).reversed()
        let have = Whisper.names.lowercased(); var seen = Set<String>()
        let hereSaid = (book.here ?? []).flatMap { $0.used > 0 ? $0.heard : [] }.filter { !$0.contains("#") && $0.contains(" ") }
        Personal.set(names: names.filter { !have.contains($0.lowercased()) && seen.insert($0.lowercased()).inserted },
                     said: Set(book.jobs.flatMap { $0.used > 0 ? $0.phrases : [] }.filter { $0.contains(" ") } + hereSaid))
    }
    static func played(_ title: String) {   // as YouTube spells it, so a misheard title teaches the right one
        let t = title.replacingOccurrences(of: #"\s*[(\[|].*$"#, with: "", options: .regularExpression).trimmingCharacters(in: .whitespaces)
        guard t.count > 2, t.count <= 45 else { return }
        book.songs = ((book.songs ?? []).filter { $0 != t } + [t]).suffix(20)
    }
    // He said it again and now it was understood: "Open my finger" then "Open Messenger". The first way of hearing it means the same from now on.
    static func sameSaid(_ a: String, _ b: String) -> Bool {
        func tail(_ q: String) -> (String, String) {
            let k = Replay.key(q), verb = k.split(separator: " ").first.map(String.init) ?? ""
            return (verb, k.dropFirst(verb.count).replacingOccurrences(of: #"\b(mo|ang|yung|the|to|page|app|now)\b|\s"#, with: "", options: .regularExpression))
        }
        let x = tail(a), y = tail(b)
        guard x.0 == y.0, x.1 != y.1, min(x.1.count, y.1.count) >= 4, order(a), order(b), Replay.key(a).split(separator: " ").count <= 6 else { return false }
        return far(x.1, y.1) * 2 < max(x.1.count, y.1.count)
    }
    static func alias(_ heard: String, _ name: String) {
        let k = Replay.key(heard)
        var b = book
        for i in b.jobs.indices { b.jobs[i].phrases.removeAll { $0 == k }; if b.jobs[i].name == name, b.jobs[i].value.isEmpty { b.jobs[i].phrases = (b.jobs[i].phrases + [k]).suffix(40); b.jobs[i].used = max(1, b.jobs[i].used) } }
        book = b; note("learned a way of hearing: means \(name)")
    }
    static func exact(_ q: String) -> Job? { let k = Replay.key(q); return book.jobs.first { $0.phrases.contains(k) } }
    static func edit(_ name: String, _ f: (inout Job) -> Void) { if let i = book.jobs.firstIndex(where: { $0.name == name }) { f(&book.jobs[i]) } }
    // It worked: next time these very words need no model at all.
    static func worked(_ name: String, _ q: String) {
        defer { Map.done(name) }
        if name.hasPrefix("here:") { return Here.worked(name, q) }
        let k = Replay.key(q)
        edit(name) { $0.used += 1; $0.fails = 0; if $0.value.isEmpty, !$0.phrases.contains(k) { $0.phrases = ($0.phrases + [k]).suffix(40) } }
    }
    static func wrong(_ name: String, _ q: String) {
        if name.hasPrefix("here:") { return Here.wrong(name, q) }
        let k = Replay.key(q)
        edit(name) { $0.phrases.removeAll { $0 == k } }
        if !book.nots.contains(k) { book.nots = (book.nots + [k]).suffix(200) }
        LocalAI.shared.teach()
    }
    static func forget(_ name: String) {
        if name.hasPrefix("here:") { return Here.ways.removeAll { $0.id == name } }
        if name.hasPrefix("say:") { book.quick?[String(name.dropFirst(4))] = nil; return }
        book.jobs.removeAll { $0.name == name && !$0.own }; LocalAI.shared.teach()
    }

    // MARK: what may be asked of it
    // Never a job: work, messages, anything that changes or removes something, or that hangs on what is on the screen.
    static func may(_ q: String) -> Bool {
        let k = Replay.key(q), n = k.split(separator: " ").count
        return n >= 1 && n <= 14 && !q.contains("\n") && !q.contains("?") && !book.nots.contains(k)
            && !has(k, #"\b(fix|add|build|create|change|send|delete|remove|tanggalin|write|update|check|tell|summari[sz]e|why|how|bakit|paano|gawin|gawan|ayusin|download|install|buy|pay|post|remember|tandaan|and then|tapos|again|ulit|latest|newest|repo|folder|file|files|code|bug|pull request|pr|close|isara|quit)\b"#)
    }
    // Said without his name: it has to sound like an order too.
    static func order(_ q: String) -> Bool {
        has(q, #"^\W*((ok|okay|oke|please|and|now|then|no|tapos|paki|can you|could you|let'?s|sige)\W+)*(open|hope in|hoping|opin|up in|pop in|poppin|papa and|papa new|papa|play|pause|resume|go to|show me|launch|start|search|put on|volume|set|full ?screen|louder|lakasan|hinaan|liwanagan|buksan|paki-?bukas|paki-?buksan|(i-?)?(open|play)|lay|pley|plei|blay|patugtog\w*|pumunta|punta)\b"#)
    }
    // Near misses seen in his own history: right place, wrong thing. "next episode" is not the next song, a chat is not all of Messenger.
    static func near(_ name: String, _ q: String) -> Bool {
        switch name {
        case "next_song": return !has(q, #"\b(songs?|kanta|track|music|tugtog)\b"#)
        case "messenger": return has(q, #"\bchats? (with|ni|namin|natin|kay|sa|of)\b|\b(chat|convo|conversation)\W*$|'s (chat|messages?)\b"#)
        case "my_website": return has(q, #"\b(local|temporary|tlw|preview|staging)\b"#)
        default: return false
        }
    }
    // "Play na para bang", "No, play ... song?": a song by name. The small model did not take a Tagalog title for one.
    static func song(_ q: String) -> String? {
        guard !book.nots.contains(Replay.key(q)), let r = q.range(of: #"^\W*((no|hindi|ok|okay|please|and|now|then|tapos|paki|can you|could you|sige)\W+)*(i-?play|play|pl?ey|plei|blay|lay|patugtog( mo)?)\b( mo)?( ang| yung)?\W*"#, options: [.regularExpression, .caseInsensitive]) else { return nil }
        let t = String(q[r.upperBound...]).replacingOccurrences(of: #"(\s+(song|music|please|po|nga|for me|on youtube|sa youtube))*[\s?.!,]*$"#, with: "", options: [.regularExpression, .caseInsensitive])
        // anything that points at something else, or is not a song, is for the model or Claude
        guard t.count > 2, t.split(separator: " ").count <= 10, !has(t, #"^(it|this|that|the|a|an|my|some|one|music|song|video)\b|\b(next|previous|last|first|second|third|episode|show|movie|video|game|netflix|mentalist|gem arena|ulit|again|yan|ito|and|tapos)\b"#) else { return nil }
        return t
    }
    // The value has to be in what he said, give or take how it was spelled.
    static func grounded(_ v: String, _ q: String) -> Bool {
        func words(_ s: String) -> [String] { s.lowercased().split { !$0.isLetter && !$0.isNumber }.map(String.init) }
        let said = words(q), w = words(v)
        guard !w.isEmpty, v.count <= 80 else { return false }
        return w.allSatisfy { w in said.contains { s in w == s || !w.contains(where: \.isNumber) && far(w, s) * 3 <= max(w.count, s.count) } }
    }
    private static func far(_ a: String, _ b: String) -> Int {
        let a = Array(a), b = Array(b); var row = Array(0...b.count)
        for i in 0..<a.count { var last = row[0]; row[0] = i + 1; for j in 0..<b.count { let x = min(row[j + 1] + 1, row[j] + 1, last + (a[i] == b[j] ? 0 : 1)); last = row[j + 1]; row[j + 1] = x } }
        return row[b.count]
    }
    // No quotes, $ or backticks get through: this goes into a shell line.
    static func plainValue(_ v: String) -> String { String(v.filter { $0.isLetter || $0.isNumber || " .,&-".contains($0) }.prefix(80)).trimmingCharacters(in: CharacterSet(charactersIn: " -")) }
    static func fill(_ c: String, _ value: String) -> String {
        let t = plainValue(value)
        return c.replacingOccurrences(of: "{sky}", with: sky).replacingOccurrences(of: "{v}", with: t.addingPercentEncoding(withAllowedCharacters: .alphanumerics) ?? "").replacingOccurrences(of: "{t}", with: t)
    }

    // MARK: doing one move (off the main thread); the answer to show, or nil when it did not work
    static func move(_ c: String, _ value: String, started: (Process) -> Void) -> String? {
        let c = fill(c, value)
        if c.hasPrefix("as:") { return DispatchQueue.main.sync { instant(String(c.dropFirst(3)))?() } }
        if c.hasPrefix("play:") { return play(String(c.dropFirst(5)), started) }
        if c.hasPrefix("full:") { return full(started) }
        if c.hasPrefix("item:") { return item(String(c.dropFirst(5)), started) }
        return sh(c, started) ? "Done." : nil
    }
    private static func item(_ place: String, _ started: (Process) -> Void) -> String? {
        let low = place.lowercased()
        let words: [(String, Int)] = [
            ("first", 1), ("1st", 1), ("una", 1), ("one", 1),
            ("second", 2), ("2nd", 2), ("pangalawa", 2), ("ikalawa", 2), ("two", 2),
            ("third", 3), ("3rd", 3), ("pangatlo", 3), ("ikatlo", 3), ("three", 3),
            ("fourth", 4), ("4th", 4), ("pang apat", 4), ("pangapat", 4), ("four", 4),
            ("fifth", 5), ("5th", 5), ("panlima", 5), ("five", 5),
            ("sixth", 6), ("6th", 6), ("panganim", 6), ("six", 6),
            ("seventh", 7), ("7th", 7), ("pampito", 7), ("seven", 7),
            ("eighth", 8), ("8th", 8), ("pangwalo", 8), ("eight", 8),
            ("ninth", 9), ("9th", 9), ("pansiyam", 9), ("nine", 9),
            ("tenth", 10), ("10th", 10), ("pangsampu", 10), ("ten", 10),
        ]
        var n = words.first { has(low, #"\b\#($0.0)\b"#) }?.1
        if n == nil, let r = low.range(of: #"\b\d+\b"#, options: .regularExpression) { n = Int(low[r]) }
        guard let n, n > 0 else { return nil }
        let unread = has(low, #"\b(unread|hindi pa nababasa)\b"#) ? " unread" : ""
        return sh("\(sky) item \(n)\(unread)", started) ? "Done." : nil
    }
    private static func sh(_ c: String, _ started: (Process) -> Void) -> Bool {
        let p = Process(); p.executableURL = URL(fileURLWithPath: "/bin/sh"); p.arguments = ["-c", c]; p.currentDirectoryURL = URL(fileURLWithPath: NSHomeDirectory())
        p.standardOutput = FileHandle.nullDevice; p.standardError = FileHandle.nullDevice
        var env = ProcessInfo.processInfo.environment; env["PATH"] = "/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin"; p.environment = env
        guard (try? p.run()) != nil else { return false }
        started(p)
        let late = DispatchWorkItem { p.terminate() }; DispatchQueue.global().asyncAfter(deadline: .now() + 60, execute: late)
        p.waitUntilExit(); late.cancel(); return p.terminationStatus == 0
    }
    // The first real result on YouTube, opened straight away: no results page in between.
    static func found(_ song: String) -> (id: String, title: String)? {
        guard let u = URL(string: "https://www.youtube.com/results?search_query=" + (song.addingPercentEncoding(withAllowedCharacters: .alphanumerics) ?? "")) else { return nil }
        var r = URLRequest(url: u, timeoutInterval: 5); r.setValue("Mozilla/5.0", forHTTPHeaderField: "User-Agent"); r.setValue("en", forHTTPHeaderField: "Accept-Language")
        var page = ""; let wait = DispatchSemaphore(value: 0)
        URLSession.shared.dataTask(with: r) { d, _, _ in page = d.map { String(decoding: $0, as: UTF8.self) } ?? ""; wait.signal() }.resume()
        guard wait.wait(timeout: .now() + 6) == .success, let a = page.range(of: #""videoRenderer":{"videoId":""#) else { return nil }
        let rest = page[a.upperBound...].prefix(8000), id = String(rest.prefix(11))
        guard has(id, #"^[\w-]{11}$"#) else { return nil }
        var title = song
        if let t = rest.range(of: #""title":{"runs":[{"text":"#) {
            let s = rest[t.upperBound...]
            if let e = s.range(of: #"[^\\]""#, options: .regularExpression), let x = try? JSONDecoder().decode(String.self, from: Data(s[..<e.upperBound].utf8)) { title = x }
        }
        return (id, title)
    }
    private static func play(_ song: String, _ started: (Process) -> Void) -> String? {
        guard song.count > 1, let v = found(song), alike(song, v.title) else { return nil }
        let url = "https://www.youtube.com/watch?v=\(v.id)"
        // the YouTube tab he already has plays it; a new tab only when there is none
        guard sh("osascript -e '\(reuse.replacingOccurrences(of: "URL_HERE", with: url))' | grep -q reused", started) || sh("\(sky) open \"\(url)\"", started) else { return nil }
        DispatchQueue.main.async { played(v.title) }
        return "Playing **\(v.title.replacingOccurrences(of: "*", with: "").prefix(70))**."
    }
    private static let reuse = """
        tell application "Google Chrome"
            repeat with w in windows
                set i to 0
                repeat with t in tabs of w
                    set i to i + 1
                    if URL of t contains "youtube.com/watch" then
                        set URL of t to "URL_HERE"
                        set active tab index of w to i
                        set index of w to 1
                        activate
                        return "reused"
                    end if
                end repeat
            end repeat
        end tell
        """
    // YouTube always returns something. A title with none of his words means he was misheard: that is for Claude, not a random video.
    static func alike(_ asked: String, _ title: String) -> Bool {
        func words(_ s: String) -> [String] { s.folding(options: .diacriticInsensitive, locale: nil).lowercased().split { !$0.isLetter && !$0.isNumber }.map(String.init).filter { $0.count > 2 && !["the", "and", "song", "music"].contains($0) } }
        let a = words(asked), t = words(title)
        return a.isEmpty || a.contains { w in t.contains { far(w, $0) * 4 <= max(w.count, $0.count) } }
    }
    // A video page takes its own key; any other window is made full screen, never switched back out of it.
    private static func full(_ started: (Process) -> Void) -> String? {
        guard let app = DispatchQueue.main.sync(execute: { NSWorkspace.shared.menuBarOwningApplication }), app.processIdentifier != getpid() else { return nil }
        if app.localizedName?.contains("Chrome") == true {
            let p = Process(), o = Pipe(); p.executableURL = URL(fileURLWithPath: sky); p.arguments = ["url"]; p.standardOutput = o; p.standardError = FileHandle.nullDevice
            if (try? p.run()) != nil, has(String(decoding: o.fileHandleForReading.readDataToEndOfFile(), as: UTF8.self), #"(youtube|netflix)\.com/watch"#) { return sh("\(sky) key f", started) ? "Done." : nil }
        }
        let ax = AXUIElementCreateApplication(app.processIdentifier); var w: CFTypeRef?
        guard AXUIElementCopyAttributeValue(ax, "AXFocusedWindow" as CFString, &w) == .success, let w, CFGetTypeID(w) == AXUIElementGetTypeID() else { return nil }
        return AXUIElementSetAttributeValue(w as! AXUIElement, "AXFullScreen" as CFString, kCFBooleanTrue) == .success ? "Done." : nil
    }

    // MARK: learning from what Claude did
    typealias Step = (name: String, cmd: String, failed: Bool)
    // Only steps that really worked and only moved things on the screen; one send, file or script in it and nothing is learned.
    static func clean(_ trail: [Step]) -> [String]? {
        var out: [String] = []
        for t in trail where !["read", "read_file", "view_file", "list_dir", "grep_search", "find_by_name"].contains(t.name) {
            guard ["bash", "run_command"].contains(t.name), !t.cmd.contains("--allow") else { return nil }
            guard let c = Replay.keep(t.cmd) else { if t.failed { continue }; return nil }
            if !c.isEmpty, !t.failed { out.append(c) }
        }
        return out.isEmpty || out.count > 12 ? nil : out
    }
    static func worth(_ q: String) -> Bool {
        let k = Replay.key(q)
        return k.split(separator: " ").count >= 2 && may(q) && order(k) && !has(k, #"\b(new|today|tonight|next|current|random|another|different|recent|last|this|that|it|here|ito|yan|yun|bago|iba|click|unread|first|second|third|una|pangalawa)\b"#)
    }
    // every step as plain words, so "%20", "+" and quotes do not matter
    private static func steps(_ c: String) -> [String] {
        let s = Scene.script(c), l = s.isEmpty ? [c] : s.map { $0.joined(separator: " ") }
        return l.map { ($0.replacingOccurrences(of: "+", with: " ").removingPercentEncoding ?? $0).lowercased().replacingOccurrences(of: "\"", with: "") }.filter { !["done", "tidy"].contains($0) }
    }
    // What Haiku wrote down is only taken when every step in it is one that Claude really did.
    static func accept(_ d: [String: Any], _ q: String, _ did: [String], as fixed: String?) -> Job? {
        guard let name = fixed ?? d["name"] as? String, has(name, #"^[a-z][a-z0-9_]{2,29}$"#), !own.contains(where: { $0.name == name }),
              let about = d["about"] as? String, about.count > 5, about.count < 100, !about.contains("\n"), let cmds = d["cmds"] as? [String], !cmds.isEmpty else { return nil }
        let value = d["value"] as? String ?? "", said = d["said"] as? String ?? "", open = cmds.contains { $0.contains("{t}") || $0.contains("{v}") }
        guard open == !value.isEmpty, value.isEmpty || has(value, #"^[a-z]{2,12}$"#) && grounded(said, q) && !plainValue(said).isEmpty else { return nil }
        let real = Set(did.flatMap(steps))
        for c in cmds {
            let f = fill(c, said)
            guard let k = Replay.keep(f), !k.isEmpty, steps(f).allSatisfy({ real.contains($0) }) else { return nil }
        }
        return Job(name: name, about: about, value: value, cmds: cmds, phrases: value.isEmpty ? [Replay.key(q)] : [])
    }
    static func learn(_ q: String, _ trail: [Step], fixing: String? = nil, then: ((Job?) -> Void)? = nil) {
        guard fixing != nil || worth(q), let did = clean(trail) else { then?(nil); return }
        let known = book.jobs.filter { $0.value.isEmpty }.map { "\($0.name): \($0.about)" }.joined(separator: "\n")
        let ask = "Charlie said: \"\(q)\"\nThese steps did it, in order:\n\(did.map { $0.replacingOccurrences(of: sky, with: "{sky}") }.joined(separator: "\n---\n"))\n\nJobs known before:\n\(known.isEmpty ? "(none)" : known)\n"
        DispatchQueue.global(qos: .utility).async {
            let p = Process(), i = Pipe(), o = Pipe()
            p.executableURL = URL(fileURLWithPath: NSHomeDirectory() + "/.local/bin/claude"); p.currentDirectoryURL = URL(fileURLWithPath: home)
            p.arguments = ["-p", "--model", "haiku", "--tools", "", "--setting-sources", "", "--strict-mcp-config", "--disable-slash-commands", "--no-session-persistence", "--system-prompt", teacher]
            var env = ProcessInfo.processInfo.environment; env["COMET"] = "1"; p.environment = env
            p.standardInput = i; p.standardOutput = o; p.standardError = FileHandle.nullDevice
            guard (try? p.run()) != nil else { DispatchQueue.main.async { then?(nil) }; return }
            try? i.fileHandleForWriting.write(contentsOf: Data(ask.utf8)); try? i.fileHandleForWriting.close()
            DispatchQueue.global().asyncAfter(deadline: .now() + 40) { if p.isRunning { p.terminate() } }
            let out = String(decoding: o.fileHandleForReading.readDataToEndOfFile(), as: UTF8.self)
            DispatchQueue.main.async {
                let d = out.firstIndex(of: "{").flatMap { a in out.lastIndex(of: "}").flatMap { z in a < z ? try? JSONSerialization.jsonObject(with: Data(out[a...z].utf8)) as? [String: Any] : nil } }
                // one that came with Comet, said another way
                if let n = d?["name"] as? String, let o = own.first(where: { $0.name == n }), o.value.isEmpty, !near(n, q) { if then == nil { alias(q, n) }; then?(o); return }
                guard let d, let j = accept(d, q, did, as: fixing) else { note("nothing to learn from that one"); then?(nil); return }
                if then == nil { keep(j) }
                note("learned a job: \(j.name) (\(j.cmds.count) step\(j.cmds.count == 1 ? "" : "s"))"); then?(j)
            }
        }
    }
    static func keep(_ j: Job) {
        var j = j
        if let i = book.jobs.firstIndex(where: { $0.name == j.name }) { j.phrases = Array(Set(book.jobs[i].phrases + j.phrases)); j.used = book.jobs[i].used; book.jobs[i] = j }
        else {
            // the list is read on every ask, so it stays short: the least used one makes room
            if book.jobs.filter({ !$0.own }).count >= 40, let out = book.jobs.filter({ !$0.own }).min(by: { ($0.used, $0.made) < ($1.used, $1.made) }) { book.jobs.removeAll { $0.name == out.name } }
            book.jobs.append(j)
        }
        LocalAI.shared.teach()
    }
    private static let teacher = """
        You turn something an assistant just did on a Mac into a job it can repeat without thinking. Reply with one JSON object and nothing else:
        {"name": "short_snake_case", "about": "what it does, under 12 words, with the names Charlie uses", "value": "", "said": "", "cmds": ["..."]}
        - cmds: the fewest of the given steps that do the job again from any screen. Copy them exactly, {sky} included. Leave out looking around and detours. Never invent or change a step.
        - Only when a word he said is plainly something he will swap next time (a title, topic or place), set "value" to one lowercase word for what it is, "said" to that word as it appears in the steps, and put {t} in its place in the cmds, or {v} inside a web address. A fixed app, site, show or person has no value.
        - It does exactly the same as a job known before: use that name.
        - Reply {} when repeating these steps would not do the same thing on another day, or if they depend on what was on the screen.
        """
}

// The model itself: one quiet child process, started when somebody speaks and gone again when the Mac needs the memory.
final class LocalAI {
    static let shared = LocalAI()
    static let model = NSHomeDirectory() + "/local-ai-test/large-model/Qwen3.5-4B-MLX-4bit", kit = "/Applications/oMLX.app/Contents/Resources"
    static let sure = 0.85, surer = 0.93   // by name, and without it
    private var p: Process?, into: FileHandle?, buf = Data(), n = 0, waiting: [Int: ([String: Any]?) -> Void] = [:]
    private var usedAt = Date.distantPast, notBefore = Date.distantPast, crashes = 0, pressure: DispatchSourceMemoryPressure?, timer: Timer?
    private(set) var ready = false
    var onReady: (() -> Void)?
    static var free: Int { var v: Int32 = 0, s = MemoryLayout<Int32>.size; return sysctlbyname("kern.memorystatus_level", &v, &s, nil, 0) == 0 ? Int(v) : 100 }

    // Somebody is talking, or the type box opened: have it ready by the time the words are in.
    func wake() {
        usedAt = Date()
        guard p == nil, crashes < 3, Date() >= notBefore else { return }
        guard Self.free >= 25 else { notBefore = Date().addingTimeInterval(120); return note("local: waiting, the Mac is short on memory (\(Self.free)% free)") }
        let py = Self.kit + "/Python/cpython-3.11/bin/python3"
        guard FileManager.default.isExecutableFile(atPath: py), FileManager.default.fileExists(atPath: Self.model + "/config.json") else { crashes = 3; return note("local: the model or oMLX is missing, Claude does everything") }
        let c = Process(), i = Pipe(), o = Pipe(); c.executableURL = URL(fileURLWithPath: py); c.arguments = [repo + "/tools/skydive/comet/local.py", Self.model]
        c.environment = ["HOME": NSHomeDirectory(), "PATH": "/usr/bin:/bin", "HF_HUB_OFFLINE": "1", "PYTHONDONTWRITEBYTECODE": "1", "PYTHONHOME": Self.kit + "/Python/cpython-3.11", "PYTHONPATH": Self.kit + ":" + Self.kit + "/Python/framework-mlx-base/lib/python3.11/site-packages"]
        c.standardInput = i; c.standardOutput = o; c.standardError = FileHandle.nullDevice; c.qualityOfService = .userInitiated
        signal(SIGPIPE, SIG_IGN)
        o.fileHandleForReading.readabilityHandler = { [weak self, weak c] h in
            let d = h.availableData
            if d.isEmpty { h.readabilityHandler = nil }
            DispatchQueue.main.async { guard let self, let c, self.p === c else { return }; if d.isEmpty { self.gone() } else { self.read(d) } }
        }
        guard (try? c.run()) != nil else { crashes += 1; return }
        p = c; into = i.fileHandleForWriting; buf = Data(); teach()
        if pressure == nil {
            let s = DispatchSource.makeMemoryPressureSource(eventMask: [.critical], queue: .main)
            s.setEventHandler { [weak self] in guard let self, self.p != nil else { return }; self.notBefore = Date().addingTimeInterval(60); note("local: made room, the Mac is short on memory"); self.stop() }
            s.resume(); pressure = s
            timer = Timer.scheduledTimer(withTimeInterval: 60, repeats: true) { [weak self] _ in guard let self, self.p != nil, Date().timeIntervalSince(self.usedAt) > 20 * 60 else { return }; note("local: resting, nobody spoke for 20 minutes"); self.stop() }
        }
    }
    func stop() { let c = p; p = nil; ready = false; try? into?.close(); into = nil; c?.terminate(); let w = waiting; waiting = [:]; w.values.forEach { $0(nil) } }
    private func gone() { crashes += 1; note("local: stopped by itself (\(crashes))"); stop() }
    private func write(_ o: [String: Any]) { guard var d = try? JSONSerialization.data(withJSONObject: o) else { return }; d.append(10); try? into?.write(contentsOf: d) }
    // The list changed, or it just started.
    func teach() {
        guard p != nil else { return }
        write(["jobs": Jobs.book.jobs.map { [$0.name, $0.about, $0.value] }, "ex": Jobs.examples + Jobs.book.nots.suffix(8).map { [$0, "NONE"] }])
    }
    private func read(_ d: Data) {
        buf.append(d)
        while let e = buf.firstIndex(of: 10) {
            let line = Data(buf[buf.startIndex..<e]); buf = Data(buf[buf.index(after: e)...])
            guard let j = try? JSONSerialization.jsonObject(with: line) as? [String: Any] else { continue }
            if j["ready"] != nil { if !ready { ready = true; crashes = 0; onReady?() } } else if let id = j["id"] as? Int, let w = waiting.removeValue(forKey: id) { w(j) } else if let err = j["error"] { note("local: \(err)") }
        }
    }
    struct Hit { let job: Jobs.Job, value: String, p: Double, ms: Int }
    enum Stitch: String { case cont = "CONTINUE", replace = "REPLACE", fresh = "NEW", ignore = "IGNORE" }
    // The job he means, or nil: then it is for Claude. Never later than it is worth.
    func match(_ q: String, sure: Double = LocalAI.sure, raw: (([String: Any]) -> Void)? = nil, _ then: @escaping (Hit?) -> Void) {
        wake()
        // still starting (about 3 s): only worth waiting for when it is plainly an order, as Claude takes longer than that
        guard p != nil, ready || Jobs.order(q) else { return then(nil) }
        n += 1; let id = n
        waiting[id] = { r in
            if let r { raw?(r) }
            guard let r, let name = r["job"] as? String, let p = r["p"] as? Double, p >= sure, let job = Jobs.book.jobs.first(where: { $0.name == name }), !Jobs.near(name, q) else { return then(nil) }
            let v = r["value"] as? String ?? ""
            guard job.value.isEmpty || Jobs.grounded(v, q) else { return then(nil) }
            then(Hit(job: job, value: v, p: p, ms: r["ms"] as? Int ?? 0))
        }
        write(["id": id, "q": q])
        DispatchQueue.main.asyncAfter(deadline: .now() + (ready ? 0.7 : 3.5)) { [weak self] in if let w = self?.waiting.removeValue(forKey: id) { note("local: too slow, asking Claude"); w(nil) } }
    }
    // 1-token end-of-turn check (~35 ms): probability [0, 1] that the utterance is complete. Non-blocking; returns nil if cold/slow.
    func eot(_ q: String, timeout: Double = 0.18, _ then: @escaping (Double?) -> Void) {
        DispatchQueue.main.async {
            guard self.p != nil, self.ready else { return then(nil) }
            self.usedAt = Date()
            self.n += 1; let id = self.n
            self.waiting[id] = { r in
                guard let r, let p = r["p"] as? Double else { return then(nil) }
                then(p)
            }
            self.write(["id": id, "eot": q])
            DispatchQueue.main.asyncAfter(deadline: .now() + timeout) { [weak self] in
                if let w = self?.waiting.removeValue(forKey: id) { w(nil) }
            }
        }
    }
    // 1-token continuation stitcher (~40 ms): does `next` continue, replace, start fresh, or ignore `prev`?
    func stitch(prev: String, done: Bool, next: String, timeout: Double = 0.25, _ then: @escaping (Stitch?, Double, Int) -> Void) {
        DispatchQueue.main.async {
            guard self.p != nil, self.ready else { return then(nil, 0, 0) }
            self.usedAt = Date()
            self.n += 1; let id = self.n
            self.waiting[id] = { r in
                guard let r, let s = r["stitch"] as? String, let kind = Stitch(rawValue: s), let p = r["p"] as? Double else { return then(nil, 0, 0) }
                then(kind, p, r["ms"] as? Int ?? 0)
            }
            self.write(["id": id, "stitch": ["prev": prev, "done": done, "next": next]])
            DispatchQueue.main.asyncAfter(deadline: .now() + timeout) { [weak self] in
                if let w = self?.waiting.removeValue(forKey: id) { w(nil) }
            }
        }
    }
}
