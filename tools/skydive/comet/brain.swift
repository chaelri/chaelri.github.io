// The two agents. Each stays open between requests, which is what makes Comet quick.
import CryptoKit
import Foundation

let repo = NSHomeDirectory() + "/chaelri.github.io", sky = repo + "/tools/skydive/skydive"
let home = NSHomeDirectory() + "/Library/Application Support/Comet"
let notes = home + "/notes.md"
// Read fresh each time, so what it learned yesterday and any edit to brief.md count without a rebuild.
var brief: String {
    let m = NSHomeDirectory() + "/.claude/projects/-Users-charliecayno-chaelri-github-io/memory/MEMORY.md"
    let learned = ((try? String(contentsOfFile: notes, encoding: .utf8)) ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
    // the same two files every island chat starts with; passwords stay out of it
    func file(_ p: String) -> String {
        ((try? String(contentsOfFile: p, encoding: .utf8)) ?? "").components(separatedBy: "\n").map { $0.range(of: "password `|api key `|token `", options: [.regularExpression, .caseInsensitive]) == nil ? $0 : ($0.components(separatedBy: " — ").first ?? "") + " (has a secret, look it up only if needed)" }.joined(separator: "\n")
    }
    let rules = "### CLAUDE.md\n" + file(repo + "/CLAUDE.md") + "\n\n### Memory index\n" + file(m)
    var t = (try? String(contentsOfFile: repo + "/tools/skydive/comet/brief.md", encoding: .utf8)) ?? "You are Comet, Charlie's assistant on this Mac."
    for (k, v) in ["{sky}": sky, "{repo}": repo, "{memory}": m, "{notes}": notes, "{rules}": rules, "{learned}": learned.isEmpty ? "(none yet)" : String(learned.suffix(4000))] { t = t.replacingOccurrences(of: k, with: v) }
    return t
}
// It gave up in words. Comet sends it back to work instead of Charlie having to.
func gaveUp(_ a: String) -> Bool {
    a.range(of: #"\b(i (can(no|')?t|can not|am unable|'?m unable|am not able|'?m not able|do(n't| not) have (access|the ability|a way|permission))|(it|that)('s| is) not possible|you('ll| will)? (need|have) to .{0,60}(yourself|manually))"#, options: [.regularExpression, .caseInsensitive]) != nil
        && a.range(of: #"locked|captcha|password|passcode|your (ok|permission|approval)|stopped|\?\s*$"#, options: [.regularExpression, .caseInsensitive]) == nil
}

final class Brain {
    let claude: Bool
    var name: String { claude ? "Claude" : "Gemini" }
    private var p: Process?, input: FileHandle?, buf = Data(), briefed = false, speaking = -1, said = "", turn = 0, thoughtSeq = 0, lastTool = ""
    private var done: ((String?, String?) -> Void)?, hard = false, tries = 0
    var onRetry: () -> Void = {}, onThought: (String) -> Void = { _ in }
    // every step with its real content, for the work window
    var onWork: ([String: Any]) -> Void = { _ in }
    private var typed: (id: String, json: [UInt8], at: Date)?, talk = "", planned = false
    private var thread: String? { didSet { if thread != oldValue { prefs.set(thread, forKey: name) } } }
    private var briefKey: String { "\(name)Brief" }
    private func digest(_ s: String) -> String { SHA256.hash(data: Data(s.utf8)).map { String(format: "%02x", $0) }.joined() }
    init(claude: Bool) { self.claude = claude; thread = prefs.string(forKey: claude ? "Claude" : "Gemini"); briefed = thread != nil }
    func fresh() { stop(); thread = nil; briefed = false; prefs.removeObject(forKey: briefKey) }
    var busy: Bool { done != nil }

    func warm() {
        guard p?.isRunning != true else { return }
        try? FileManager.default.createDirectory(atPath: home, withIntermediateDirectories: true)
        let c = Process(), i = Pipe(), o = Pipe()
        if claude {
            c.executableURL = URL(fileURLWithPath: NSHomeDirectory() + "/.local/bin/claude")
            c.arguments = ["-p", "--input-format", "stream-json", "--output-format", "stream-json", "--verbose", "--include-partial-messages", "--model", "sonnet", "--append-system-prompt", brief,
                           "--allowedTools", "Bash(\(sky):*)", "Bash(open:*)", "Read", "WebSearch", "WebFetch", "--permission-mode", "auto"] + (thread.map { ["--resume", $0] } ?? [])
        } else {
            c.executableURL = URL(fileURLWithPath: "/opt/homebrew/bin/agy")
            c.arguments = ["--model", hard ? "gemini-4-neon-medium" : "gemini-4-hydrogen-medium", "--input-format", "stream-json", "--output-format", "stream-json", "--dangerously-skip-permissions"] + (thread.map { ["--conversation", $0] } ?? []) + ["-p="]
        }
        var env = ProcessInfo.processInfo.environment
        env["PATH"] = "/opt/homebrew/bin:\(NSHomeDirectory())/.local/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin"
        for k in env.keys where k.hasPrefix("CLAUDE") { env[k] = nil }
        env["COMET"] = "1"   // the island hooks stay quiet for Comet's own chats
        c.environment = env; c.currentDirectoryURL = URL(fileURLWithPath: home)
        c.standardInput = i; c.standardOutput = o; c.standardError = FileHandle.nullDevice
        buf = Data()
        o.fileHandleForReading.readabilityHandler = { [weak self, weak c] h in
            let d = h.availableData
            if d.isEmpty { h.readabilityHandler = nil }
            DispatchQueue.main.async { guard let self, let c, c === self.p else { return }; d.isEmpty ? self.end(nil, "\(self.name) closed") : self.read(d) }
        }
        do { try c.run(); p = c; input = i.fileHandleForWriting } catch { end(nil, "\(name) did not start") }
    }
    // done(answer, error)
    func ask(_ text: String, images: [String] = [], done: @escaping (String?, String?) -> Void) {
        self.done = done; turn += 1; tries = 0; planned = false
        if hard { hard = false; let c = p; p = nil; c?.terminate() }   // back to the quick one
        send(text, images: images)
    }
    private func send(_ text: String, images: [String] = []) {
        said = ""; lastTool = ""; talk = ""; typed = nil
        warm()
        guard p != nil else { return }
        let b = claude ? "" : brief, h = claude ? "" : digest(b)
        let stale = !claude && prefs.string(forKey: briefKey) != h
        var q = (briefed && !stale) || claude ? text : b + "\n\nCharlie: " + text
        if !claude && !images.isEmpty { q += "\n" + images.map { "[image: \($0)]" }.joined(separator: "\n") }
        // Claude keeps to the plan rule only when it sits next to the request; Gemini has its own plan tool
        if claude { q += "\n\n(Shown on screen as you work: if this takes more than one tool call, first write `Plan:` and 2 to 6 short numbered steps in plain words, then open each step with one short line starting with its number. Final answer: one short sentence first with the key words in **bold**, then at most 4 bullets under 12 words each, starting with the **bold** thing; no long sentences, line numbers or function names unless asked. Do not mention this note.)" }
        briefed = true
        if stale { prefs.set(h, forKey: briefKey) }
        var content: [[String: Any]] = claude ? images.compactMap { path in
            guard let data = FileManager.default.contents(atPath: path) else { return nil }
            let jpeg = data.starts(with: [0xFF, 0xD8])
            return ["type": "image", "source": ["type": "base64", "media_type": jpeg ? "image/jpeg" : "image/png", "data": data.base64EncodedString()]]
        } : []
        content.append(["type": "text", "text": q])
        let m: [String: Any] = claude ? ["type": "user", "message": ["role": "user", "content": content]] : ["event": "user", "message": ["content": content]]
        guard var d = try? JSONSerialization.data(withJSONObject: m) else { return }
        d.append(10)
        do { try input?.write(contentsOf: d) } catch { end(nil, "\(name) closed") }
    }
    private func emitThought(_ s: String) {
        let clean = s.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !clean.isEmpty else { return }
        thoughtSeq += 1
        onThought(clean)
    }
    private func scheduleNextThought() {
        let myTurn = turn, mySeq = thoughtSeq
        DispatchQueue.main.asyncAfter(deadline: .now() + 2.5) { [weak self] in
            guard let self, self.busy, self.turn == myTurn, self.thoughtSeq == mySeq else { return }
            if let line = Self.shortLine(self.said) {
                self.emitThought(line)
            } else if !self.lastTool.isEmpty {
                self.emitThought("Checking the result…")
            } else {
                self.emitThought("Working on your request…")
            }
        }
    }
    private static func clip(_ s: String, _ n: Int = 44) -> String {
        let c = s.replacingOccurrences(of: #"\s+"#, with: " ", options: .regularExpression).trimmingCharacters(in: .whitespacesAndNewlines)
        return c.count <= n ? c : String(c.prefix(n - 1)).trimmingCharacters(in: .whitespaces) + "…"
    }
    private static func shortLine(_ raw: String) -> String? {
        let cleaned = raw.replacingOccurrences(of: #"[*`#]+"#, with: "", options: .regularExpression)
            .components(separatedBy: "\n").map { $0.trimmingCharacters(in: .whitespaces) }
            .first { !$0.isEmpty && !["-", "–", "—"].contains($0) } ?? ""
        guard cleaned.count >= 4, cleaned.range(of: "skydive", options: .caseInsensitive) == nil else { return nil }
        let first = cleaned.components(separatedBy: ". ").first ?? cleaned
        return clip(first, 56)
    }
    static func thought(tool: String, params: [String: Any]) -> String {
        func str(_ keys: [String]) -> String {
            keys.lazy.compactMap { params[$0] as? String }.first { !$0.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty }?.trimmingCharacters(in: .whitespacesAndNewlines) ?? ""
        }
        func base(_ p: String) -> String { p.isEmpty ? "" : (p as NSString).lastPathComponent }
        func host(_ u: String) -> String? { URL(string: u)?.host?.replacingOccurrences(of: "^www\\.", with: "", options: .regularExpression) }
        let name = tool.components(separatedBy: "__").last?.lowercased() ?? tool.lowercased()
        switch name {
        case "read_file", "view_file", "read":
            let p = str(["Path", "AbsolutePath", "file_path", "TargetFile"])
            if p.contains("/Comet/pastes/") { return "Looking at your image…" }
            if p.contains("comet-look") { return "Looking at your screen…" }
            let b = base(p)
            return b.isEmpty ? "Reading a file…" : "Reading \(clip(b, 32))…"
        case "edit_file", "replace_file_content", "multi_replace_file_content", "edit", "write_file", "write_to_file", "write":
            let b = base(str(["Path", "AbsolutePath", "TargetFile", "file_path"]))
            return b.isEmpty ? "Updating a file…" : "Updating \(clip(b, 32))…"
        case "grep_search", "grep":
            let q = str(["Query", "Pattern", "pattern"])
            return q.isEmpty ? "Searching files…" : "Looking for \"\(clip(q, 26))\"…"
        case "find_by_name", "list_dir", "glob":
            let b = base(str(["DirectoryPath", "SearchDirectory", "path", "Pattern", "pattern"]))
            return b.isEmpty ? "Looking through files…" : "Checking \(clip(b, 30))…"
        case "search_web", "websearch":
            let q = str(["Query", "query"])
            return q.isEmpty ? "Searching the web…" : "Searching \"\(clip(q, 28))\"…"
        case "read_url_content", "webfetch", "open_browser_url", "read_browser_page":
            let u = str(["Url", "url"])
            return host(u).map { "Checking \($0)…" } ?? "Reading a page…"
        case "run_command", "bash":
            let cmd = str(["CommandLine", "command"]).lowercased()
            if cmd.contains("answer.json") { return "Waiting for your choice…" }
            let sum = str(["toolSummary", "description"])
            if !sum.isEmpty, sum.range(of: "skydive", options: .caseInsensitive) == nil {
                let c = clip(sum, 46)
                return c.hasSuffix("…") ? c : c + "…"
            }
            if cmd.contains("skydive") {
                return Self.skydiveThought(for: cmd)
            }
            if cmd.contains("screencapture") { return "Looking at your screen…" }
            if cmd.contains("build.sh") || cmd.contains("swiftc") || cmd.contains("npm run build") || cmd.contains("xcodebuild") { return "Building…" }
            if cmd.contains("comet restart") || cmd.contains("launchctl kickstart") { return "Restarting…" }
            if cmd.contains("git push") { return "Pushing changes…" }
            if cmd.contains("git commit") { return "Committing changes…" }
            if cmd.contains("git ") { return "Checking git…" }
            if cmd.contains("gmail-") { return "Checking Gmail…" }
            if cmd.contains("drive-helper") { return "Checking Google Drive…" }
            if cmd.contains("osascript") { return "Talking to the app…" }
            if cmd.contains("pbcopy") { return "Copying to clipboard…" }
            if cmd.contains("curl ") || cmd.contains("wget ") { return "Fetching from the web…" }
            if cmd.contains("pytest") || cmd.contains("jest") || cmd.contains("vitest") || cmd.contains("npm test") { return "Running tests…" }
            if cmd.contains("mdfind ") || cmd.contains("find ") || cmd.contains("rg ") || cmd.contains("grep ") { return "Searching files…" }
            if cmd.hasPrefix("open ") || cmd.contains(" open ") { return "Opening…" }
            if cmd.contains("python") || cmd.contains("node ") || cmd.contains("swift ") { return "Running a script…" }
            return "Running a quick check…"
        case "browser_click_element", "browser_input", "browser_scroll", "click_browser_pixel":
            return "Working in the browser…"
        case "generate_image":
            return "Making an image…"
        default:
            return "Working on it…"
        }
    }

    private static let skydiveStatuses: [(Set<String>, String)] = [
        (["open"], "Opening the browser…"),
        (["phone"], "Checking your iPhone…"),
        (["read", "ocr", "shot"], "Looking at the screen…"),
        (["find", "assert", "url"], "Checking the screen…"),
        (["wait", "waittext", "gone", "sleep"], "Waiting for the screen…"),
        (["click", "clicktext", "dblclick", "rightclick", "clickxy"], "Clicking on screen…"),
        (["hover"], "Hovering on screen…"),
        (["drag"], "Dragging on screen…"),
        (["fill", "type"], "Typing…"),
        (["key"], "Pressing a key…"),
        (["menu"], "Opening a menu…"),
        (["scroll"], "Scrolling…"),
        (["tabs", "tab"], "Switching tabs…"),
        (["windows", "front", "use"], "Switching apps…"),
        (["pickfile"], "Picking a file…"),
        (["do", "run", "recipes", "save", "forget"], "Running a screen action…"),
    ]

    private static func skydiveThought(for cmd: String) -> String {
        let tokens = cmd.split { $0.isWhitespace || $0 == ";" || $0 == "&" || $0 == "|" }.map(String.init)
        var subcmd: String?
        for i in tokens.indices {
            let clean = tokens[i].trimmingCharacters(in: CharacterSet(charactersIn: "\"'"))
            if clean == "skydive" || clean.hasSuffix("/skydive") {
                for j in (i + 1)..<tokens.count {
                    let next = tokens[j].trimmingCharacters(in: CharacterSet(charactersIn: "\"'"))
                    if !next.hasPrefix("-") {
                        subcmd = next
                        break
                    }
                }
            }
        }
        if let sub = subcmd {
            for (cmds, label) in skydiveStatuses where cmds.contains(sub) && sub != "run" {
                return label
            }
            if sub == "run" || sub.hasPrefix("<<") {
                for line in cmd.components(separatedBy: "\n").reversed() {
                    let word = line.trimmingCharacters(in: .whitespaces).split(whereSeparator: { $0.isWhitespace }).first.map(String.init) ?? ""
                    for (cmds, label) in skydiveStatuses where cmds.contains(word) {
                        return label
                    }
                }
                return "Running a screen action…"
            }
        }
        return "Controlling the screen…"
    }
    // What the agent writes between steps: its plan first ("Plan:" and numbered lines), then "2. ..." as it reaches each step.
    static func planSteps(_ t: String) -> [[String: String]] {
        var n = 0, over = false
        return t.components(separatedBy: "\n").compactMap { l in
            guard !over, let r = l.range(of: #"^\s*\d+[.)]\s+"#, options: .regularExpression), let k = Int(l[r].filter(\.isNumber)) else { return nil }
            if k <= n { over = true; return nil }   // the count starts again: that is the first step beginning, not more plan
            n = k
            let s = l[r.upperBound...].replacingOccurrences(of: #"[*`]+"#, with: "", options: .regularExpression).trimmingCharacters(in: .whitespaces)
            return s.isEmpty ? nil : ["title": s.count > 90 ? String(s.prefix(89)) + "…" : s]
        }
    }
    private func heardTalk(_ t: String, live: Bool) {
        if !planned || live, t.range(of: #"^\W*plan\b"#, options: [.regularExpression, .caseInsensitive]) != nil {
            let s = Self.planSteps(live ? t.components(separatedBy: "\n").dropLast().joined(separator: "\n") : t)
            if s.count > 1 || !live { onWork(["t": "plan", "steps": s, "live": live]) }
            if !live {
                planned = s.count > 1
                let at = t.components(separatedBy: "\n").compactMap { l in l.range(of: #"^\s*\d+[.)]\s"#, options: .regularExpression).flatMap { Int(l[$0].filter(\.isNumber)) } }
                if planned { onWork(["t": "step", "n": at.count > s.count ? at.last! : 1]) }
            }
        } else if !live {
            if planned, let r = t.range(of: #"^\W*(step )?\d+"#, options: [.regularExpression, .caseInsensitive]), let n = Int(t[r].filter(\.isNumber)) { onWork(["t": "step", "n": n]) }
            if let l = Self.shortLine(t.replacingOccurrences(of: #"^\W*(step )?\d+[.):]\s*"#, with: "", options: [.regularExpression, .caseInsensitive])) { emitThought(l) }
        }
    }
    // A value out of JSON that is still arriving.
    static func partial(_ j: [UInt8], _ key: String) -> String? {
        let k = Array("\"\(key)\"".utf8)
        guard j.count > k.count, var i = (0...(j.count - k.count)).first(where: { j[$0] == k[0] && Array(j[$0..<($0 + k.count)]) == k }).map({ $0 + k.count }) else { return nil }
        while i < j.count, j[i] == 0x3A || j[i] == 0x20 { i += 1 }
        guard i < j.count, j[i] == 0x22 else { return nil }
        let a = i + 1; i = a
        while i < j.count, j[i] != 0x22 { if j[i] == 0x5C { if i + 1 >= j.count { break }; if j[i + 1] == 0x75 { if i + 5 >= j.count { break }; i += 6 } else { i += 2 } } else { i += 1 } }
        for cut in 0..<4 where i - cut >= a {   // a letter may be split in half at the end
            if let v = try? JSONSerialization.jsonObject(with: Data([0x5B, 0x22] + j[a..<(i - cut)] + [0x22, 0x5D])) as? [String] { return v.first }
        }
        return nil
    }
    private func streaming(_ e: [String: Any]) {
        switch e["type"] as? String {
        case "message_start": talk = ""; typed = nil
        case "content_block_start":
            talk = ""; typed = nil
            if let b = e["content_block"] as? [String: Any], b["type"] as? String == "tool_use", b["name"] as? String == "Write" { typed = (b["id"] as? String ?? "", [], .distantPast) }
        case "content_block_delta":
            guard let x = e["delta"] as? [String: Any] else { return }
            if let t = x["text"] as? String { talk += t; if t.contains("\n") { heardTalk(talk, live: true) } }
            if let p = x["partial_json"] as? String, typed != nil {
                typed!.json += Array(p.utf8)
                if Date().timeIntervalSince(typed!.at) > 0.12, let path = Self.partial(typed!.json, "file_path"), let c = Self.partial(typed!.json, "content") { typed!.at = Date(); onWork(["t": "write", "id": typed!.id, "path": path, "text": c]) }
            }
        default: break
        }
    }
    func read(_ d: Data) {
        buf.append(d)
        while let n = buf.firstIndex(of: 10) {
            let line = buf.prefix(upTo: n); buf.removeSubrange(...n)
            guard let e = try? JSONSerialization.jsonObject(with: line) as? [String: Any] else { continue }
            if claude {
                if let s = e["session_id"] as? String { thread = s }
                let mine = !(e["parent_tool_use_id"] is String)   // a helper's own steps stay out of the window
                if mine, e["type"] as? String == "stream_event", let ev = e["event"] as? [String: Any] { streaming(ev); continue }
                if mine, let blocks = (e["message"] as? [String: Any])?["content"] as? [[String: Any]] {
                    for b in blocks {
                        switch b["type"] as? String {
                        case "text" where e["type"] as? String == "assistant": heardTalk(b["text"] as? String ?? "", live: false)
                        case "tool_use": onWork(["t": "tool", "id": b["id"] as? String ?? "", "name": b["name"] as? String ?? "", "input": b["input"] as? [String: Any] ?? [:]])
                        case "tool_result":
                            let out = b["content"] as? String ?? (b["content"] as? [[String: Any]] ?? []).compactMap { $0["text"] as? String }.joined(separator: "\n")
                            onWork(["t": "done", "id": b["tool_use_id"] as? String ?? "", "out": out, "failed": b["is_error"] as? Bool ?? false, "extra": e["tool_use_result"] ?? NSNull()])
                        default: break
                        }
                    }
                }
                if e["type"] as? String == "assistant", let m = e["message"] as? [String: Any], let blocks = m["content"] as? [[String: Any]] {
                    if let t = blocks.last(where: { $0["type"] as? String == "tool_use" }) {
                        let msg = Self.thought(tool: t["name"] as? String ?? "", params: t["input"] as? [String: Any] ?? [:])
                        lastTool = msg
                        emitThought(msg)
                    } else if let th = blocks.last(where: { $0["type"] as? String == "thinking" })?["thinking"] as? String, let line = Self.shortLine(th) {
                        emitThought(line)
                    }
                } else if e["type"] as? String == "user" {
                    scheduleNextThought()
                }
                if e["type"] as? String == "result" { (e["is_error"] as? Bool ?? false) ? end(nil, e["result"] as? String ?? "Claude had a problem") : end(e["result"] as? String, nil) }
            } else {
                if let s = e["conversation_id"] as? String { thread = s }
                if e["event"] as? String == "step_update", let s = e["step_update"] as? [String: Any] {
                    let stType = s["step_type"] as? String ?? "", stState = s["state"] as? String ?? ""
                    // only its last words are the answer, not what it muttered on the way
                    if let n = s["step_index"] as? Int, n != speaking, s["text_delta"] != nil || stType == "tool" { speaking = n; said = "" }
                    if let t = s["text_delta"] as? String { said += t }
                    if stType == "tool" {
                        let info = s["tool_info"] as? [String: Any] ?? [:], ps = info["parameters"] as? [String: Any] ?? [:], id = "g\(s["step_index"] as? Int ?? 0)", tool = s["tool_name"] as? String ?? ""
                        if tool == "update_steps" { if stState == "ACTIVE" { onWork(["t": "plan", "steps": (ps["steps"] as? [[String: Any]] ?? []).map { ["title": $0["title"] as? String ?? "", "status": $0["status"] as? String ?? ""] }]) } }
                        else if stState == "ACTIVE" { onWork(["t": "tool", "id": id, "name": tool, "input": ps]) }
                        else { onWork(["t": "done", "id": id, "out": info["output"] as? String ?? "", "failed": stState != "DONE"]) }
                    }
                    if stType == "tool", stState == "ACTIVE" {
                        let params = (s["tool_info"] as? [String: Any])?["parameters"] as? [String: Any] ?? [:]
                        let msg = Self.thought(tool: s["tool_name"] as? String ?? "", params: params)
                        lastTool = msg
                        emitThought(msg)
                    } else if stType == "tool", stState == "DONE" {
                        scheduleNextThought()
                    } else if let td = s["thought_delta"] as? String, let line = Self.shortLine(td) {
                        emitThought(line)
                    } else if stType == "agent_response", stState == "DONE", let line = Self.shortLine(said) {
                        let myTurn = turn, mySeq = thoughtSeq
                        DispatchQueue.main.asyncAfter(deadline: .now() + 0.15) { [weak self] in
                            guard let self, self.busy, self.turn == myTurn, self.thoughtSeq == mySeq else { return }
                            self.emitThought(line)
                        }
                    } else if stType == "agent_response", (said.contains(". ") || said.contains("\n")), let line = Self.shortLine(said) {
                        emitThought(line)
                    }
                }
                if e["event"] as? String == "result", let r = e["result"] as? [String: Any] {
                    let a = said.trimmingCharacters(in: .whitespacesAndNewlines), full = r["response"] as? String ?? ""
                    r["status"] as? String == "SUCCESS" ? end(a.isEmpty ? full : a, nil) : end(nil, r["error"] as? String ?? "Gemini had a problem")
                }
            }
        }
    }
    private func end(_ a: String?, _ err: String?) {
        // first the same one again, then one that thinks harder, then Charlie hears what was tried
        if err == nil, done != nil, tries < 2, let a, gaveUp(a) {
            tries += 1; onRetry()
            if tries == 2, !claude { hard = true; let c = p; p = nil; c?.terminate() }
            return send("That is giving up. You have a full shell, the screen and the web on this Mac, so find another way and do it now: a command, AppleScript, a script you write, or looking at the screen and clicking. Do not get around a lock or anything that needs Charlie's own OK. When it works, add the trick to your notes.")
        }
        if err != nil { p?.terminate(); p = nil; thread = nil; briefed = false }   // an old chat that will not reopen must not block new ones
        let d = done; done = nil; d?(a, err)
    }
    func stop() { done = nil; turn += 1; let c = p; p = nil; c?.terminate(); if thread == nil { briefed = false } }
}
