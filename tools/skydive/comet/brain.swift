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
    private var p: Process?, input: FileHandle?, buf = Data(), briefed = false, speaking = -1, said = "", turn = 0
    private var done: ((String?, String?) -> Void)?, hard = false, tries = 0
    var onRetry: () -> Void = {}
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
            c.arguments = ["-p", "--input-format", "stream-json", "--output-format", "stream-json", "--verbose", "--model", "sonnet", "--append-system-prompt", brief,
                           "--allowedTools", "Bash(\(sky):*)", "Bash(open:*)", "Read", "WebSearch", "WebFetch", "--permission-mode", "auto"] + (thread.map { ["--resume", $0] } ?? [])
        } else {
            c.executableURL = URL(fileURLWithPath: "/opt/homebrew/bin/agy")
            c.arguments = ["--model", hard ? "gemini-4-hydrogen-high" : "gemini-4-hydrogen-medium", "--input-format", "stream-json", "--output-format", "stream-json", "--dangerously-skip-permissions"] + (thread.map { ["--conversation", $0] } ?? []) + ["-p="]
        }
        var env = ProcessInfo.processInfo.environment
        env["PATH"] = "/opt/homebrew/bin:\(NSHomeDirectory())/.local/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin"
        for k in env.keys where k.hasPrefix("CLAUDE") { env[k] = nil }
        c.environment = env; c.currentDirectoryURL = URL(fileURLWithPath: home)
        c.standardInput = i; c.standardOutput = o; c.standardError = FileHandle.nullDevice
        buf = Data()
        o.fileHandleForReading.readabilityHandler = { h in
            let d = h.availableData
            if d.isEmpty { h.readabilityHandler = nil }
            DispatchQueue.main.async { [weak self, weak c] in guard let self, let c, c === self.p else { return }; d.isEmpty ? self.end(nil, "\(self.name) closed") : self.read(d) }
        }
        do { try c.run(); p = c; input = i.fileHandleForWriting } catch { end(nil, "\(name) did not start") }
    }
    // done(answer, error)
    func ask(_ text: String, done: @escaping (String?, String?) -> Void) {
        self.done = done; turn += 1; tries = 0
        if hard { hard = false; let c = p; p = nil; c?.terminate() }   // back to the quick one
        send(text)
    }
    private func send(_ text: String) {
        said = ""
        warm()
        guard p != nil else { return }
        let b = claude ? "" : brief, h = claude ? "" : digest(b)
        let stale = !claude && prefs.string(forKey: briefKey) != h
        let q = (briefed && !stale) || claude ? text : b + "\n\nCharlie: " + text
        briefed = true
        if stale { prefs.set(h, forKey: briefKey) }
        let content: [[String: Any]] = [["type": "text", "text": q]]
        let m: [String: Any] = claude ? ["type": "user", "message": ["role": "user", "content": content]] : ["event": "user", "message": ["content": content]]
        guard var d = try? JSONSerialization.data(withJSONObject: m) else { return }
        d.append(10)
        do { try input?.write(contentsOf: d) } catch { end(nil, "\(name) closed") }
    }
    private func read(_ d: Data) {
        buf.append(d)
        while let n = buf.firstIndex(of: 10) {
            let line = buf.prefix(upTo: n); buf.removeSubrange(...n)
            guard let e = try? JSONSerialization.jsonObject(with: line) as? [String: Any] else { continue }
            if claude {
                if let s = e["session_id"] as? String { thread = s }
                if e["type"] as? String == "result" { (e["is_error"] as? Bool ?? false) ? end(nil, e["result"] as? String ?? "Claude had a problem") : end(e["result"] as? String, nil) }
            } else {
                if let s = e["conversation_id"] as? String { thread = s }
                if e["event"] as? String == "step_update", let s = e["step_update"] as? [String: Any] {
                    // only its last words are the answer, not what it muttered on the way
                    if let n = s["step_index"] as? Int, n != speaking, s["text_delta"] != nil || s["step_type"] as? String == "tool" { speaking = n; said = "" }
                    if let t = s["text_delta"] as? String { said += t }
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
