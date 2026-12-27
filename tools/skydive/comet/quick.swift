// What makes Comet quick: which brain a request needs, only the notes that fit it, what is on the screen before it asks,
// and jobs done once that run again without thinking.
import AppKit

private func has(_ t: String, _ p: String) -> Bool { t.range(of: p, options: [.regularExpression, .caseInsensitive]) != nil }

enum Size {
    // About this screen, right now: a picture goes along, so no turn is spent on taking one.
    static func here(_ q: String) -> Bool { has(q, #"\b(this|here|screen|these|that one|ito|itong|eto|etong|dito|yan|nakikita|tingnan|look at|see what|i'?m (looking|seeing|reading))\b"#) }
    // Talk, facts, translations, ideas: the small model answers in about a second, and says so when it is out of its depth.
    static func small(_ q: String) -> Bool {
        let n = q.split(separator: " ").count
        guard n >= 2, n <= 30, !here(q) else { return false }
        if has(q, #"\b(open|close|click|press|type|send|message|post|upload|download|install|run|build|create|make|gawa\w*|gumawa|fix|ayusin|change|baguhin|add|remove|delete|tanggalin|update|push|commit|deploy|play|check|tignan|search|hanap\w*|find|show|pakita|remind|book|order|buy|save|move|rename|restart|test|continue|tuloy|again|ulit|go|do it|gawin)\b"#) { return false }
        if has(q, #"\b(my|our|we|ko|natin|namin|yung|mac|iphone|phone|watch|island|comet|repo|app|apps|site|website|page|file|files|folder|email|gmail|drive|calendar|chrome|tab|claude|gemini|opus|sonnet|karla|today|tonight|tomorrow|yesterday|now|ngayon|latest|news|weather|price|presyo|score|schedule|traffic)\b"#) { return false }
        return has(q, #"^(what|who|when|where|why|how|which|is|are|was|were|does|do|did|can|could|should|would|will|define|translate|explain|tell me|give me|suggest|name|spell|convert|ano|anong|sino|kailan|saan|bakit|paano|magkano|ilan|hello|hi|hey|good (morning|afternoon|evening|night)|thanks|thank you|salamat|kamusta|kumusta)\b"#)
    }
    // About Comet himself: he does not listen, does something odd, why he did it. The small one can only say sorry, so this goes to the half that can look and fix it.
    static func feedback(_ q: String) -> Bool {
        guard !has(q, #"\bwhy (do|did|would) you (think|say|suppose)\b"#) else { return false }
        return has(q, #"\b(hindi|di|'di|ayaw|ba'?t|bakit)\s+(ka|mo)\s+(\w+\s+){0,2}?(naki\w*|nari\w*|suma\w*|sumu\w*|guma\w*|nags?a\w*|nagre\w*|naii\w*|gets|maintindihan|nagegets)\b"#)
            || has(q, #"\b(ang|ba'?t|bakit)\s+(\w+\s+){0,2}?(bagal|kulit|tagal|gulo|daldal|bobo|bingi)\s+(mo|ka)\b|\bna-?st[au]c?k ka\b"#)
            || has(q, #"^\W*(comet\W+)?((bakit|ba'?t)\s+(ka|mo|(hindi|di|ayaw) (ka|mo))|why (do|did|are|were|didn'?t|don'?t|aren'?t|can'?t|won'?t|is|does) (you|comet))\b"#)
            || has(q, #"\b(you|comet)('?re| are| is|'s)?\s+(\w+\s+){0,2}?(not (listening|hearing|working|responding|answering)|(don'?t|didn'?t|can'?t|aren'?t|isn'?t|doesn'?t|never|stopped) (listen\w*|hear\w*|respond\w*|answer\w*|understand|work\w*)|ignor\w+|stuck|too slow|so slow|broken|annoying)\b"#)
    }
    static let aboutYou = "(This is about you, Comet. An apology alone is no use to him. First find out what really happened: `~/Library/Logs/Comet.log` for what you heard and dropped (its times are UTC), `~/Library/Application Support/Comet/chat.jsonl` for what was said, and your own code. Then tell him the real cause in one sentence. If it is plainly a fault, fix it; if it is a matter of taste, ask him first. Never claim something about yourself you did not check.)\n"
    // He turns down what he was just given ("ang pangit", "that's not what I mean"). Not: his own work, calling a job off, a bare "no" to a question.
    static func rejects(_ q: String) -> Bool {
        guard !has(q, #"\b(cancel|stop|huwag|wag|never ?mind|gawa ko|drawing ko|ginawa ko|my (drawing|own))\b"#) else { return false }
        return has(q, #"\b(ang |ang-|sobrang |still |so |looks? )?(pangit|ugly)\b|\bang layo\b|\b(this|that|it)('?s| is) (still )?(so |really |very )?(bad|wrong|not (it|right|what|like|good))\b|\bnot what i (mean|meant|want|wanted|asked|said)\b|\bdoesn'?t look\b|\bhindi (naman |pa rin )?(mukha\w*|ganyan|ganun|ganoon|yan|'?yun|ito)\b|\bhindi pa rin\b|\bmali (pa rin|yan|naman|yung)\b|\bayoko (nito|niyan|nyan|ng ganyan)\b"#)
            || q.split(separator: " ").count >= 4 && has(q, #"^\W*(no|nope|hindi|mali)\b\s*[,.!]"#)
    }
    static let showChoices = "(This is the second time Charlie turned down what you made. This is only for things judged by looking at them, like a design, picture or page; for anything else, just fix it. Do not guess a third time. If he has now said exactly what he wants, do exactly that and nothing else. If not, make 2 or 3 versions that clearly differ, small and quick but real, show them side by side in one place labelled A, B and C, and ask which is closest. Build the full thing only after he picks.)\n"
    // Real work gets Claude's normal, deeper thinking; everything else the quick setting.
    static func deep(_ q: String) -> Bool {
        feedback(q) || q.split(separator: " ").count > 60 || has(q, #"\b(build|code|coding|fix|bug|debug|refactor|design|redesign|improve|implement|feature|app|website|web ?page|page|site|repo|script|analy[sz]e|compare|plan|research|deploy|commit|push|gawa\w*|gumawa|ayusin|baguhin|pagandahin|error|broken|ticket|jira|agentforce|salesforce|apex|poster)\b"#)
    }
}

// MARK: only the notes that fit
enum Notes {
    static let memory = NSHomeDirectory() + "/.claude/projects/-Users-charliecayno-chaelri-github-io/memory/MEMORY.md"
    static func clean(_ p: String) -> [String] {   // passwords stay out of it
        ((try? String(contentsOfFile: p, encoding: .utf8)) ?? "").components(separatedBy: "\n").map { has($0, "password `|api key `|token `") ? ($0.components(separatedBy: " — ").first ?? "") + " (has a secret, look it up only if needed)" : $0 }
    }
    private static let wanted = "reply in English|design skill|restarting the Mac|shorthand|Quick-action|Repo-wide"
    // Always with him: the standing rules, and every note that says what must never be done.
    static var rules: String {
        var out: [String] = [], on = false
        for l in clean(repo + "/CLAUDE.md") { if l.hasPrefix("## ") { on = has(l, wanted) }; if on { out.append(l) } }
        return out.joined(separator: "\n").trimmingCharacters(in: .whitespacesAndNewlines) + "\n\n### Never (from the memory notes)\n" + guarded.joined(separator: "\n")
    }
    private static func isGuard(_ l: String) -> Bool { l.hasPrefix("- [") && has(l, #"\bnever\b|hard rule|read-only|strictly|ask before|no manual|stay within"#) && !has(l, #"design|poster|gem |tlw|outline|stripe|synth|sprinkl|cic\b"#) }
    static var guarded: [String] { clean(memory).filter(isGuard) }
    private static let dull = Set("about after again also been before could does done from have here into just like make more need only open over please should some than that them then there these they this what when where which with would your yung lang kasi naman gusto dapat pwede para nung ulit check comet charlie claude want know".split(separator: " ").map(String.init))
    private static func words(_ s: String) -> Set<String> { Set(s.lowercased().split { !$0.isLetter && !$0.isNumber }.map(String.init).filter { $0.count > 3 && !dull.contains($0) }) }
    static func fitting(_ q: String) -> [String] {
        let w = words(q), all = clean(memory).filter { $0.hasPrefix("- [") && !isGuard($0) }
        guard !w.isEmpty else { return [] }
        let sets = all.map(words)
        var df: [String: Int] = [:]; for s in sets { for x in s where w.contains(x) { df[x, default: 0] += 1 } }
        let scored = zip(all, sets).map { l, s in (l, w.intersection(s).reduce(0.0) { $0 + 1 / Double(df[$1] ?? 1).squareRoot() }) }
        return scored.filter { $0.1 >= 0.3 }.sorted { $0.1 > $1.1 }.prefix(6).map { String($0.0.prefix(260)) }
    }
}

// MARK: a head start: where he is on the Mac, gathered while the words are still on their way
enum Head {
    // Off the main thread; a tenth of a second, a little more with the picture.
    static func look(picture: Bool, _ then: @escaping (String, String?) -> Void) {
        let app = NSWorkspace.shared.menuBarOwningApplication
        DispatchQueue.global(qos: .userInitiated).async {
            var bits: [String] = []
            if let app, app.processIdentifier != getpid(), let n = app.localizedName {
                let ax = AXUIElementCreateApplication(app.processIdentifier); AXUIElementSetMessagingTimeout(ax, 0.25)
                func get(_ e: AXUIElement, _ k: String) -> CFTypeRef? { var v: CFTypeRef?; return AXUIElementCopyAttributeValue(e, k as CFString, &v) == .success ? v : nil }
                func el(_ e: AXUIElement, _ k: String) -> AXUIElement? { guard let v = get(e, k), CFGetTypeID(v) == AXUIElementGetTypeID() else { return nil }; return (v as! AXUIElement) }
                var line = "front app \(n)"
                if let w = el(ax, "AXFocusedWindow") {
                    if let t = get(w, "AXTitle") as? String, !t.isEmpty { line += ", window \"\(t.prefix(90))\"" }
                    if n.contains("Chrome"), let u = chromePage(w, get) { line += ", page \(u.prefix(200))" }
                }
                bits.append(line)
                if picture, let f = el(ax, "AXFocusedUIElement"), get(f, "AXSubrole") as? String != "AXSecureTextField", let s = (get(f, "AXSelectedText") as? String)?.trimmingCharacters(in: .whitespacesAndNewlines), s.count > 1 { bits.append("he has this selected: \"\(s.prefix(1500))\"") }
            }
            let shot = picture ? self.shot() : nil
            DispatchQueue.main.async { then(bits.joined(separator: "; "), shot) }
        }
    }
    // the address of the page in front, without a script or a permission
    private static func chromePage(_ w: AXUIElement, _ get: (AXUIElement, String) -> CFTypeRef?) -> String? {
        var line = [w], n = 0
        while !line.isEmpty, n < 160 {
            let e = line.removeFirst(); n += 1
            if get(e, "AXRole") as? String == "AXWebArea" { return (get(e, "AXURL") as? URL)?.absoluteString.components(separatedBy: "?").first }
            line += get(e, "AXChildren") as? [AXUIElement] ?? []
        }
        return nil
    }
    static func shot() -> String? {
        let raw = NSTemporaryDirectory() + "comet-now.jpg", out = home + "/pastes/screen.jpg"
        let p = Process(); p.executableURL = URL(fileURLWithPath: "/usr/sbin/screencapture"); p.arguments = ["-x", "-m", "-t", "jpg", raw]; p.standardError = FileHandle.nullDevice
        guard (try? p.run()) != nil else { return nil }; p.waitUntilExit()
        defer { try? FileManager.default.removeItem(atPath: raw) }
        let o = [kCGImageSourceCreateThumbnailFromImageAlways: true, kCGImageSourceThumbnailMaxPixelSize: 1512] as CFDictionary
        guard let s = CGImageSourceCreateWithURL(URL(fileURLWithPath: raw) as CFURL, nil), let i = CGImageSourceCreateThumbnailAtIndex(s, 0, o),
              let d = NSBitmapImageRep(cgImage: i).representation(using: .jpeg, properties: [.compressionFactor: 0.6]) else { return nil }
        try? FileManager.default.createDirectory(atPath: home + "/pastes", withIntermediateDirectories: true)
        return FileManager.default.createFile(atPath: out, contents: d, attributes: [.posixPermissions: 0o600]) ? out : nil
    }
}

// MARK: done once, runs again by itself
// Only plain moves on the Mac are kept: open, and clicks and typing by their labels. Never anything that was allowed to send,
// nothing that reads or writes files, and nothing whose answer could be different the next time.
enum Replay {
    struct Job: Codable { var cmds: [String], made: Date, used: Int }
    static let file = home + "/replays.json"
    static var jobs: [String: Job] = (FileManager.default.contents(atPath: file)).flatMap { try? JSONDecoder().decode([String: Job].self, from: $0) } ?? [:] {
        didSet { if let d = try? JSONEncoder().encode(jobs) { FileManager.default.createFile(atPath: file, contents: d, attributes: [.posixPermissions: 0o600]) } }
    }
    static func key(_ q: String) -> String {
        var t = q.lowercased().replacingOccurrences(of: #"[^\p{L}\p{N} ]+"#, with: " ", options: .regularExpression)
        for _ in 0..<3 { t = t.trimmingCharacters(in: .whitespaces).replacingOccurrences(of: #"^(please|paki|okay|ok|sige|hey|can you|could you|comet|the)\s+|\s+(please|po|nga|naman|for me|again|ulit|now|na)$"#, with: "", options: .regularExpression) }
        return t.split(separator: " ").joined(separator: " ")
    }
    static func fits(_ q: String) -> Bool {
        let k = key(q), n = k.split(separator: " ").count
        return n >= 2 && n <= 14 && has(k, #"^(open|play|show|go to|start|launch|close|switch|turn|put|buksan|i ?play|patugtog|pumunta|punta|i ?open)\b"#)
            && !has(k, #"\b(latest|newest|new|today|tonight|unread|next|current|random|another|different|recent|last|this|that|it|here|ito|yan|yun|bago|iba|tell|summari[sz]e|and tell|send|post|delete|buy|pay)\b"#)
    }
    private static let moves: Set<String> = ["open", "do", "click", "clicktext", "dblclick", "press", "set", "fill", "type", "key", "menu", "tab", "front", "use", "wait", "waittext", "gone", "assert", "scroll", "phone", "windows", "done", "sleep", "url"]
    private static let looks: Set<String> = ["read", "shot", "ocr", "find", "tabs", "windows", "page", "tidy", "look", "folder"]
    // The command as it can be run again; "" when it only looked; nil when this job must not be kept.
    static func keep(_ cmd: String) -> String? {
        let c = cmd.trimmingCharacters(in: .whitespacesAndNewlines)
        if c.contains("--allow") || c.contains("$(") || c.contains("`") { return nil }
        let script = Scene.script(c)
        if c.contains("<<") {
            guard has(c, #"^\S*skydive"?\s+run\s+<<"#), let mark = c.components(separatedBy: "\n").first?.range(of: #"\w+['"]?\s*$"#, options: .regularExpression).map({ c.components(separatedBy: "\n")[0][$0].filter { $0.isLetter || $0.isNumber } }), c.hasSuffix("\n" + mark) else { return nil }
            guard script.allSatisfy({ moves.contains($0.first ?? "") || looks.contains($0.first ?? "") }) else { return nil }
            return script.contains { !looks.contains($0.first ?? "") && $0.first != "done" } ? c : ""
        }
        // nothing that writes a file
        guard !c.replacingOccurrences(of: #"\d?>\s*(&\d|/dev/null)"#, with: "", options: .regularExpression).contains(">") else { return nil }
        var acts = false
        for g in Guide.words(c) {
            let p = (g[0] as NSString).lastPathComponent
            if p == "skydive" {
                guard let v = script.first?.first else { return nil }
                if looks.contains(v) { continue }
                guard moves.contains(v) else { return nil }
                acts = true
            } else if p == "open" { guard !g.contains("-e"), !g.contains("-t"), !g.contains("--args") else { return nil }; acts = true }
            else if ["sleep", "true", "screencapture", "sips", "head", "tail", "echo"].contains(p) { continue } else { return nil }
        }
        return acts ? c : ""
    }
    static func learn(_ q: String, _ trail: [(name: String, cmd: String, failed: Bool)]) {
        guard fits(q), !trail.isEmpty, trail.count <= 12 else { return }
        var out: [String] = []
        for t in trail {
            if t.name == "read" { continue }
            guard t.name == "bash", let c = keep(t.cmd) else { return }
            if c.isEmpty { continue }
            if t.failed { return }   // it found its way by trying: not clean enough to repeat
            out.append(c)
        }
        guard !out.isEmpty else { return }
        if jobs.count >= 200, let old = jobs.min(by: { $0.value.made < $1.value.made })?.key { jobs[old] = nil }
        jobs[key(q)] = Job(cmds: out, made: Date(), used: 0); note("kept as a quick job (\(out.count) steps)")
    }
}

// Talk without his name: is it for Comet or for someone in the room? `comet gate "words"` prints what is asked, `comet lovey "words"` the part done here.
enum Gate {
    // "Lovey, anong oras tayo aalis?": said to Karla by name, so it never leaves the Mac. "Karla's birthday" and "Karla sent a file" are about her, not to her.
    static func toSomeone(_ t: String) -> Bool {
        let pet = "lovey|lovie|lovee|luvy|labi|lavi", names = "\(pet)|love|karla|carla|mahal|babe"
        return t.range(of: "^\\W*(?:(?:hey|uy|oy|ay|hi|okay|ok|sige|thanks|thank you)\\W+)?(?:(?:\(pet))\\b(?!['’]s)|(?:\(names))\\s*(?:[,!?.…]|$))|,\\s*(?:\(names))\\W*$", options: [.regularExpression, .caseInsensitive]) != nil
    }
    // A plain short answer to what Comet just asked needs no thinking about.
    static func plainAnswer(_ t: String) -> Bool {
        t.split(whereSeparator: \.isWhitespace).count <= 4 && t.range(of: #"^\W*(yes|yeah|yep|yup|no|nope|sure|okay|ok|go|go ahead|do it|oo|opo|hindi|sige|wag|huwag|please do|not now|later|(the )?(first|second|third|last|left|right)( one)?|yung (una|pangalawa|huli)|both|neither|all of them)\b"#, options: [.regularExpression, .caseInsensitive]) != nil
    }
    // It explained why it was not for him instead of a dash: that is still a no, and nothing to show.
    static func no(_ a: String) -> Bool {
        let t = a.trimmingCharacters(in: CharacterSet(charactersIn: " .\n*"))
        return ["-", "–", "—", ""].contains(t) || t.range(of: #"^[-–—]\s*\n|\b(not (for|to|directed at|addressed to|meant for) (me|comet)|(addressed|directed|said|talking|speaking) to (someone|somebody|a person|karla|his wife|another)|overheard)\b"#, options: [.regularExpression, .caseInsensitive]) != nil
    }
    static func cutIn(_ q: String, doing: String) -> String {
        "(Not a question to answer. Charlie's open mic heard this while you, a program on his Mac, were working on: \"\(doing.suffix(300))\". Heard, without your name: \"\(q.prefix(400))\". His wife Karla may be in the room, or a video may be playing. YES if it is an order or question a Mac assistant can carry out: stop or change that work, open or do something else (\"open mo rin yung mail\" is YES, though he does not say your name), or tell him something. NO if it is chatting with someone, a reaction, a comment or thinking aloud. Reply with exactly YES or NO.)"
    }
    static func prompt(_ q: String, chat: String, asked: String?, active: Bool = false) -> String {
        "(Overheard by an open mic, without your name. Work out who Charlie is talking to.\n"
            + "Often it is not you: his wife Karla is in the room (he calls her Lovey or Love) and they talk in Taglish; or he talks to himself, or it is a video.\n"
            + "You are a program on his Mac. You have no body and no life with him. So it is for a person, not you, when it is about: eating, sleeping, feelings, going somewhere together or leaving (\"tayo\", \"tara\", \"aalis\"), what someone thinks, wants or did, fetching or handing over things, doors, chores and the house, or sending something to him that only a person would have (\"send mo sa akin\"). Questions to a \"you\" with a day, a stomach or an opinion are for a person.\n"
            + "It is for you when it is a thing a Mac assistant does or knows: apps, sites, files, the screen, music, volume, timers, reminders, weather, prices, facts, sums, writing, code, or going on about the chat below.\n"
            + (chat.isEmpty ? "" : "Your chat with him so far:\n\(chat)\n")
            + (asked.map { "You just asked him: \"\($0)\" If this can be his answer to that, even one word, reply with ONLY: BIG .\n" } ?? "")
            + (active ? "Active mode is on: he does not say your name. A question or an order that a Mac could carry out is for you even when you cannot tell who it is to. A comment, reaction or opinion that asks for nothing (\"ang ganda nito\", \"I think this is good\") is NOT for you unless it answers something you just asked: reply - .\n" : "")
            + "Not for you, or you cannot tell: reply with ONLY a single dash: - . Never say why: your words appear on his screen. He can always say your name.\n"
            + "For you and it needs tools, files, Mac or phone actions, screen, camera, or current or personal info, or it is about you yourself (how you hear, look, work or behave, a complaint, why you did something): reply with ONLY: BIG .\n"
            + (asked == nil ? "For you and you simply know it: answer briefly.)" : ")") + "\n\nHeard: \(q)"
    }
}
