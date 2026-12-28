// What his words mean on the page he is on. "Open the first" is nothing by itself; on Messenger it is the first chat.
// Nobody guesses that: Gemini or Claude does it once, and it is only learned when what they clicked really was that place in
// the list (`skydive items`). After that it is done here, for any place in that list. Kept in jobs.json; `Map` draws it.
import AppKit

private func has(_ t: String, _ p: String) -> Bool { t.range(of: p, options: [.regularExpression, .caseInsensitive]) != nil }

enum Here {
    // says: the wording with the place as "#"; heard: how he really said it, for the map
    struct Way: Codable { var on: String, says: [String], heard: [String], cmds: [String], about: String, used = 0, fails = 0, made = Date(); var id: String { "here:" + on + "|" + cmds.joined(separator: ";") } }
    struct Said { var form = "", n: Int?, noun: String?, unread = false, simple = false, site: String? }
    struct Seen { var on: String, list: [String] }

    private static let places = ["first|1st|una|unang|pinakauna", "second|2nd|pangalawa|pangalawang|ikalawa|ikalawang", "third|3rd|pangatlo|pangatlong|ikatlo|ikatlong", "fourth|4th|pang ?apat|pang ?apat na", "fifth|5th|pang ?lima|pang ?limang",
                                 "sixth|6th|pang ?anim|pang ?anim na", "seventh|7th|pang ?pito|pang ?pitong", "eighth|8th|pang ?walo|pang ?walong", "ninth|9th|pang ?siyam", "tenth|10th|pang ?sampu"]
    private static let numbers = ["one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"]
    private static let nouns = ["chat": "chat|chats|message|messages|convo|conversation|gc|group chat|notification|notifications", "video": "video|videos|vid|clip", "result": "result|results|link|links|site|website", "email": "email|emails|mail|mails", "item": "item|post|show|episode|product"]
    private static let sites = ["messenger": "messenger.com", "youtube": "youtube.com", "google": "google.com", "gmail": "mail.google.com", "facebook": "facebook.com", "netflix": "netflix.com", "instagram": "instagram.com"]

    static func read(_ q: String) -> Said {
        var s = Said(), k = " " + Replay.key(q) + " "
        func cut(_ p: String, _ to: String = " ") -> Bool { guard let r = k.range(of: " (?:" + p + ")(?= )", options: .regularExpression) else { return false }; k.replaceSubrange(r, with: " " + to.trimmingCharacters(in: .whitespaces)); return true }
        for (name, host) in sites where cut("(?:on|in|sa|from) (?:my |the )?\(name)s?") { s.site = host; break }
        for (i, p) in places.enumerated() where cut(p, "#") { s.n = i + 1; break }
        if s.n == nil, let r = k.range(of: #" (?:number|no|num) (?:\d{1,2}|"# + numbers.joined(separator: "|") + ")(?= )", options: .regularExpression) {
            let w = String(k[r].split(separator: " ").last ?? ""); s.n = Int(w) ?? numbers.firstIndex(of: w).map { $0 + 1 }; k.replaceSubrange(r, with: " #")
        }
        for (name, p) in nouns.sorted(by: { $0.key < $1.key }) where cut(p, name) { s.noun = name; break }
        if cut("new|unread|bago|bagong", "unread") { s.unread = true }
        _ = cut("open|click|press|tap|select|play|view|show|go to|punta ka sa|buksan|pindutin|puntahan|i ?open|i ?click|i ?play", "open")
        let drop: Set<String> = ["the", "ang", "yung", "mo", "me", "my", "a", "an", "one", "ng", "na", "nga", "i", "that", "then", "and", "now", "tapos", "sa", "on", "in", "list", "natin", "ko"]
        let w = k.split(separator: " ").map(String.init).filter { !drop.contains($0) }
        s.form = w.joined(separator: " ")
        s.simple = w.first == "open" && w.dropFirst().allSatisfy { $0 == "#" || $0 == "unread" || $0 == s.noun }
        return s
    }
    // Short, about what is in front of him, and nothing that sends, removes, buys or asks.
    static func may(_ q: String) -> Bool {
        let k = Replay.key(q), n = k.split(separator: " ").count
        return n >= 2 && n <= 10 && !q.contains("\n") && !q.contains("?")
            && !has(k, #"\b(send|delete|remove|tanggalin|burahin|write|reply|sagutin|type|buy|bilhin|pay|bayaran|order|post|upload|install|download|call|tawagan|fix|add|build|create|change|make|check|tell|summari[sz]e|read|why|how|what|who|when|bakit|paano|ano|close|isara|quit|sign|log|accept|allow|confirm|unsend|block|leave|and then)\b"#)
    }

    // MARK: known
    static var ways: [Way] { get { Jobs.book.here ?? [] } set { Jobs.book.here = newValue } }
    // Could it be one, before looking at the page? The look takes a tenth of a second, so only for wordings he uses.
    static func maybe(_ q: String) -> Bool {
        guard !ways.isEmpty, may(q) else { return false }
        let s = read(q); return ways.contains { fits($0, s) }
    }
    private static func fits(_ w: Way, _ s: Said) -> Bool {
        if w.says.contains(s.form) { return !w.cmds[0].contains("{n}") || s.n != nil || s.unread }
        // another place in the same list, or the same thing said shorter
        guard w.cmds[0].contains("{n}"), s.simple, s.n != nil || s.unread, w.cmds[0].contains(" unread") == s.unread else { return false }
        return s.noun == nil || w.says.contains { $0.split(separator: " ").contains(Substring(s.noun!)) }
    }
    static func job(_ q: String, on: String?) -> Jobs.Job? {
        guard may(q) else { return nil }
        let s = read(q), site = s.site ?? on
        guard let site, let w = ways.first(where: { $0.on == site && fits($0, s) }) else { return nil }
        var cmds = w.cmds.map { $0.replacingOccurrences(of: "{n}", with: "\(s.n ?? 1)") }
        // "open the first chat on Messenger", said from somewhere else: go there first
        if let there = s.site, there != on, let name = sites.first(where: { $0.value == there })?.key { cmds.insert("as:open \(name)", at: 0) }
        return Jobs.Job(name: w.id, about: w.about, cmds: cmds)
    }
    static func worked(_ id: String, _ q: String) {
        guard let i = ways.firstIndex(where: { $0.id == id }) else { return }
        var w = ways[i]; w.used += 1; w.fails = 0; w = with(w, q); ways[i] = w
    }
    private static func with(_ w: Way, _ q: String) -> Way {
        var w = w; let f = read(q).form, k = Replay.key(q)
        if !w.says.contains(f) { w.says = (w.says + [f]).suffix(20) }
        if !w.heard.contains(k) { w.heard = (w.heard + [k]).suffix(12) }
        return w
    }
    static func stuck(_ id: String) { if let i = ways.firstIndex(where: { $0.id == id }) { ways[i].fails += 1; if ways[i].fails >= 3 { note("page wording dropped, it kept getting stuck"); ways.remove(at: i) } } }
    // He turned it down: that wording means something else there, and is not learned again.
    static func wrong(_ id: String, _ q: String) {
        guard let i = ways.firstIndex(where: { $0.id == id }) else { return }
        let f = read(q).form, k = Replay.key(q), no = ways[i].on + "|" + f
        var w = ways[i]; w.says.removeAll { $0 == f }; w.heard.removeAll { $0 == k }
        if w.says.isEmpty { ways.remove(at: i) } else { ways[i] = w }
        if !Jobs.book.nots.contains(no) { Jobs.book.nots = (Jobs.book.nots + [no]).suffix(200) }
    }

    // MARK: looking. Only when Chrome is in front, and only reading.
    static func page(_ then: @escaping (String?) -> Void) {
        guard NSWorkspace.shared.frontmostApplication?.localizedName?.contains("Chrome") == true || NSWorkspace.shared.menuBarOwningApplication?.localizedName?.contains("Chrome") == true else { return then(nil) }
        Head.page { u in then(u.map(Scene.host)) }
    }
    static func look(_ then: @escaping (Seen?) -> Void) {
        guard NSWorkspace.shared.menuBarOwningApplication?.localizedName?.contains("Chrome") == true else { return then(nil) }
        DispatchQueue.global(qos: .userInitiated).async {
            let p = Process(), o = Pipe(); p.executableURL = URL(fileURLWithPath: sky); p.arguments = ["items"]; p.standardOutput = o; p.standardError = FileHandle.nullDevice
            guard (try? p.run()) != nil else { return DispatchQueue.main.async { then(nil) } }
            let late = DispatchWorkItem { p.terminate() }; DispatchQueue.global().asyncAfter(deadline: .now() + 4, execute: late)
            let out = String(decoding: o.fileHandleForReading.readDataToEndOfFile(), as: UTF8.self); p.waitUntilExit(); late.cancel()
            DispatchQueue.main.async { then(seen(out)) }
        }
    }
    static func seen(_ out: String) -> Seen? {
        let l = out.components(separatedBy: "\n").filter { !$0.isEmpty }
        guard let h = l.first, h.hasPrefix("on: "), h.count > 6 else { return nil }
        return Seen(on: String(h.dropFirst(4)), list: l.dropFirst().map { $0.replacingOccurrences(of: #"^\d+\. "#, with: "", options: .regularExpression) })
    }

    // MARK: learning. What did they do, and was it what he said?
    private static let looks: Set<String> = ["read", "items", "find", "ocr", "shot", "tabs", "windows", "url", "wait", "waittext", "gone", "assert", "done", "sleep", "open", "front", "use", "hover"]
    private static let keys: Set<String> = ["space", "esc", "left", "right", "up", "down", "home", "end", "pageup", "pagedown", "f", "k", "j", "l", "m", "t", "c", "i", "n", "shift+n", "shift+p", "cmd+[", "cmd+]", "cmd+r", "alt+left", "alt+right", "cmd+left", "cmd+right"]
    static func moves(_ trail: [Jobs.Step]) -> [[String]]? {
        var out: [[String]] = []
        for t in trail where !["read", "read_file", "view_file", "list_dir", "grep_search", "find_by_name"].contains(t.name) {
            guard ["bash", "run_command"].contains(t.name), !t.cmd.contains("--allow"), !t.cmd.contains("<<") else { return nil }
            for g in Guide.words(t.cmd) {
                let p = (g[0] as NSString).lastPathComponent
                if ["sleep", "true", "echo", "head", "tail", "screencapture"].contains(p) { continue }
                guard p == "skydive", g.count > 1 else { return nil }
                if looks.contains(g[1]) || t.failed { continue }
                out.append(Array(g.dropFirst()))
            }
        }
        return out
    }
    static func learn(_ q: String, _ trail: [Jobs.Step], _ seen: Seen?) -> Way? {
        guard may(q), let seen, let did = moves(trail), did.count == 1, let act = did.first, act.count > 1, !act.contains("--app"), !act.contains("--nth") else { return nil }
        let s = read(q), on = seen.on
        guard s.site == nil || s.site == on, !s.form.isEmpty, !Jobs.book.nots.contains(on + "|" + s.form) else { return nil }
        let list = s.unread ? seen.list.filter { $0.lowercased().contains("unread") } : seen.list
        let kind = s.noun ?? ["messenger.com": "chat", "youtube.com": "video", "google.com": "result", "mail.google.com": "email"][on] ?? "one", where_ = Scene.name("https://" + on)
        var cmds: [String] = [], about = ""
        func place(_ i: Int) {
            if s.simple, s.n == i + 1 || s.n == nil && s.unread && i == 0 {
                cmds = ["{sky} item {n}\(s.unread ? " unread" : "") --on \(on) --wait 6"]
                about = s.unread ? "clicks the unread \(kind) on top" : "clicks that one in the \(kind) list"
            } else if s.n == nil, i == 0, has(s.form, #"\b(latest|newest|top|recent)\b"#) { cmds = ["{sky} item 1 --on \(on) --wait 6"]; about = "clicks the \(kind) on top" }
        }
        switch act[0] {
        case "item": if let n = Int(act[1]) { place(n - 1) }
        case "click", "press", "clicktext":
            let l = act[1].lowercased()
            if let i = list.firstIndex(where: { $0.lowercased() == l }) ?? list.firstIndex(where: { $0.lowercased().contains(l) }) { place(i) }
            // a button he named himself: "click subscribe", "open shorts"
            let said = Set(Replay.key(q).split(separator: " ")), label = Replay.key(act[1]).split(separator: " ")
            if cmds.isEmpty, s.n == nil, !s.unread, !label.isEmpty, label.count <= 4, label.allSatisfy(said.contains), !act[1].contains("\""), !act[1].contains("$"), !act[1].contains("`"), !act[1].contains("\\") {
                cmds = ["{sky} url \(on) && {sky} \(act[0]) \"\(act[1])\""]; about = "clicks \"\(act[1])\" on \(where_)"
            }
        case "key": if s.n == nil, act.count == 2, keys.contains(act[1].lowercased()) { cmds = ["{sky} url \(on) && {sky} key \(act[1].lowercased())"]; about = "presses \(act[1].lowercased()) on \(where_)" }
        case "scroll": if s.n == nil, ["up", "down"].contains(act[1]) { cmds = ["{sky} url \(on) && {sky} scroll \(act[1])" + (act.count > 2 && Int(act[2]) != nil ? " \(act[2])" : "")]; about = "scrolls \(act[1]) on \(where_)" }
        default: break
        }
        guard !cmds.isEmpty else { return nil }
        let new = Way(on: on, says: [s.form], heard: [Replay.key(q)], cmds: cmds, about: about)
        return ways.first { $0.id == new.id }.map { with($0, q) } ?? new
    }
    static func keep(_ w: Way) {
        if let i = ways.firstIndex(where: { $0.id == w.id }) { ways[i] = w } else { ways = (ways + [w]).suffix(120) }
    }
}

// The brain map: everything Comet knows about what he says, for the island to draw (`brain.json`, only on this Mac).
enum Map {
    struct Node: Encodable { let id: String, on: String, say: String, says: [String], means: String, kind: String, used: Int }
    struct Link: Encodable { let a: String, b: String, n: Int }
    private struct All: Encodable { let nodes: [Node], links: [Link], icons: [String: String] }
    // the real icon of each place, as Chrome and the Mac already have it
    private static let faces: [String: Step] = ["YouTube": ["x": ["site": "youtube.com"]], "Messenger": ["x": ["site": "messenger.com"]], "Netflix": ["x": ["site": "netflix.com"]], "Calendar": ["x": ["app": "Calendar"]], "Shopee": ["x": ["site": "shopee.ph"]],
                                               "Web": ["x": ["app": "Google Chrome"]], "Mac": ["x": ["app": "Finder"]], "iPhone": ["x": ["app": "iPhone Mirroring"]]]
    private static var icons: [String: String] = faces.compactMapValues { Scene.icon($0)?["d"] }
    private static var dynamicSites: [String: String] = ["TikTok": "tiktok.com", "Instagram": "instagram.com", "Facebook": "facebook.com", "Devotion": "chaelri.github.io", "AnimeHeaven": "animeheaven.me", "HR Forte": "hrforte.com"]
    private static var last: (id: String, at: Date)?
    // One thing right after another, within three minutes: they belong together in his head.
    static func done(_ id: String) {
        defer { last = (id, Date()) }
        guard let l = last, l.id != id, Date().timeIntervalSince(l.at) < 180 else { return }
        var k = Jobs.book.links ?? [:]; k["\(l.id)>\(id)", default: 0] += 1
        if k.count > 200, let out = k.min(by: { $0.value < $1.value })?.key { k[out] = nil }
        Jobs.book.links = k
    }
    // The ones that need no AI at all: only orders, never questions or sums.
    static func quick(_ q: String) {
        let k = Replay.key(q)
        if let j = Jobs.own.first(where: { $0.cmds == ["as:" + k] }) { Jobs.edit(j.name) { $0.used += 1 }; return done(j.name) }
        guard has(k, #"^(open|launch|buksan|go to)\b"#), k.split(separator: " ").count <= 5 else { return }
        var b = Jobs.book.quick ?? [:]; b[k, default: 0] += 1
        if b.count > 60, let out = b.min(by: { $0.value < $1.value })?.key, out != k { b[out] = nil }
        Jobs.book.quick = b; done("say:" + k)
    }
    private static let like = ["open_app": "open …", "devo": "open devo", "ascend": "open ascend", "gem_arena": "open gem arena", "my_website": "open my website", "finder": "open finder", "fullscreen": "full screen", "play_song": "play …", "pause_music": "pause",
                               "next_song": "next song", "volume": "volume …", "wikipedia": "wikipedia …", "images": "show me …", "youtube_search": "search youtube for …"]
    static func place(_ t: String) -> String {
        for (p, n) in [(#"netflix|mentalist"#, "Netflix"), (#"messenger"#, "Messenger"), (#"youtube|as:(pause|next)|play:|\bsong\b"#, "YouTube"), (#"tiktok"#, "TikTok"), (#"instagram"#, "Instagram"), (#"facebook"#, "Facebook"), (#"\b(devo|divo|devotion)\b"#, "Devotion"), (#"anime ?ribbon|animeheaven"#, "AnimeHeaven"), (#"hr ?forte"#, "HR Forte"), (#"watch app|\bwatch\b.*(key|sim|device|install|speech|bluetooth|comet)|watchos"#, "Watch"), (#"shopee|3d print"#, "Shopee"),
                       (#"iphone|phone|mirroring"#, "iPhone"), (#"calendar"#, "Calendar"), (#"chaelri\.github\.io|github|deploy|commit"#, "Your projects"),
                       (#"\b(charlie|he|him|his)\b.*(wants|pet name|confirmed|corrected|never|means)|after an action|before running tools|voice|highlight|\bcook\b|hindi pantay|nakikinig"#, "How you like it")] where has(t, p) { return n }
        if let r = t.range(of: #"https?://[^\s"']+"#, options: [.regularExpression, .caseInsensitive]) {
            let u = String(t[r]), n = Scene.name(u), h = Scene.host(u)
            if !h.isEmpty, n != "a page" { dynamicSites[n] = h; return n }
        }
        if has(t, #"chrome|tab\b"#) { return "Web" }
        return "Mac"
    }
    // written about him, read by him
    private static func yours(_ t: String) -> String { t.replacingOccurrences(of: #"\bhis\b"#, with: "your", options: .regularExpression).replacingOccurrences(of: "Charlie's", with: "your") }
    static func nodes() -> [Node] {
        var out: [Node] = []
        for j in Jobs.book.jobs {
            let as_ = j.cmds[0].hasPrefix("as:") && !j.cmds[0].contains("{t}") ? String(j.cmds[0].dropFirst(3)) : nil
            let title = j.own ? like[j.name] ?? as_ ?? j.name : j.value.isEmpty ? j.phrases.first ?? j.name.replacingOccurrences(of: "_", with: " ") : j.name.replacingOccurrences(of: "_", with: " ") + " …"
            out.append(Node(id: j.name, on: place(j.cmds.joined(separator: " ") + (j.own ? "" : " " + j.about)), say: title, says: j.phrases.filter { $0 != title }, means: yours(j.about), kind: j.own ? "own" : "learned", used: j.used))
        }
        for w in Here.ways { out.append(Node(id: w.id, on: place("https://" + w.on), say: w.heard.first ?? w.says[0], says: Array(w.heard.dropFirst()), means: w.about, kind: "page", used: w.used)) }
        for (k, n) in (Jobs.book.quick ?? [:]).sorted(by: { ($0.value, $0.key) > ($1.value, $1.key) }) { out.append(Node(id: "say:" + k, on: place(k), say: k, says: [], means: "opens it right away", kind: "own", used: n)) }
        let dir = NSHomeDirectory() + "/Library/Application Support/Skydive/recipes/"
        for f in ((try? FileManager.default.contentsOfDirectory(atPath: dir)) ?? []).filter({ $0.hasSuffix(".txt") }).sorted() {
            let about = String(((try? String(contentsOfFile: dir + f, encoding: .utf8)) ?? "").prefix { $0 != "\n" }.drop { $0 == "#" || $0 == " " })
            out.append(Node(id: "recipe:" + f, on: place(f + about), say: f.dropLast(4).replacingOccurrences(of: "-", with: " "), says: [], means: yours(about), kind: "learned", used: 0))
        }
        let notes = ((try? String(contentsOfFile: home + "/notes.md", encoding: .utf8)) ?? "").split(separator: "\n").map { String($0.drop { $0 == "-" || $0 == " " }) }.filter { !$0.isEmpty }
        for (i, n) in notes.enumerated() { out.append(Node(id: "note:\(i)", on: place(n), say: n, says: [], means: "", kind: "note", used: 0)) }
        return out
    }
    private static var due: DispatchWorkItem?, was = Data()
    static func share() {
        due?.cancel()
        let w = DispatchWorkItem { write() }; due = w; DispatchQueue.main.asyncAfter(deadline: .now() + 0.5, execute: w)
    }
    // The same list for the phone and the watch (`mind.json`): what he can say, most used first. No notes, no pictures.
    private struct Say: Encodable { let id: String, on: String, say: String, means: String, own: Bool, used: Int }
    private static var mindWas = Data()
    private static func mind(_ all: [Node]) {
        // names the way they are written: "open youtube" reads as "open YouTube"
        let names = Set(all.map(\.on)).subtracting(["Mac", "Web", "Your projects", "How you like it", "Watch"])
        func neat(_ t: String) -> String { names.reduce(t) { $0.replacingOccurrences(of: "\\b\(NSRegularExpression.escapedPattern(for: $1))\\b", with: $1, options: [.regularExpression, .caseInsensitive]) } }
        let list = all.filter { $0.kind != "note" }.enumerated().sorted { ($1.element.used, $0.offset) < ($0.element.used, $1.offset) }.map(\.element)
            // "own" cannot be taken away: it came with Comet, or is a recipe of Skydive's
            .map { Say(id: $0.id, on: $0.on, say: neat($0.say), means: $0.means, own: $0.kind == "own" && !$0.id.hasPrefix("say:") || $0.id.hasPrefix("recipe:"), used: $0.used) }
        let e = JSONEncoder(); e.outputFormatting = [.sortedKeys, .withoutEscapingSlashes]
        guard let d = try? e.encode(list), d != mindWas else { return }
        mindWas = d
        let v = (Date().timeIntervalSince1970 * 1000).rounded(), f = home + "/mind.json"
        let o = Data("{\"v\":\(Int(v)),\"items\":".utf8) + d + Data("}".utf8)
        guard FileManager.default.createFile(atPath: f, contents: o, attributes: [.posixPermissions: 0o600]) else { return }
        DispatchQueue.main.async { app?.live.set("mv", v) }
    }
    static func write() {
        let n = nodes(), ids = Set(n.map(\.id))
        var allIcons = icons
        for (name, host) in dynamicSites where allIcons[name] == nil {
            if let d = Scene.icon(["x": ["site": host]])?["d"] { allIcons[name] = d }
        }
        let links = (Jobs.book.links ?? [:]).compactMap { k, v -> Link? in let p = k.components(separatedBy: ">"); return p.count == 2 && ids.contains(p[0]) && ids.contains(p[1]) ? Link(a: p[0], b: p[1], n: v) : nil }.sorted { ($0.a, $0.b) < ($1.a, $1.b) }
        let e = JSONEncoder(); e.outputFormatting = [.sortedKeys, .withoutEscapingSlashes]
        mind(n)
        guard let d = try? e.encode(All(nodes: n, links: links, icons: allIcons)), d != was else { return }
        was = d; let f = home + "/brain.json"
        try? d.write(to: URL(fileURLWithPath: f), options: .atomic); try? FileManager.default.setAttributes([.posixPermissions: 0o600], ofItemAtPath: f)
    }
}
