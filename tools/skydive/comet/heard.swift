// The voice log: every piece Charlie said, what was written down for it, and his corrections coming back.
// Stays on this Mac. The page to check it is ears/ (http://127.0.0.1:8791), which also writes fixes.json.
import Foundation

enum VoiceLog {
    static let dir = home + "/heard", file = home + "/heard.jsonl", off = home + "/heard-off"
    private static let q = DispatchQueue(label: "comet.heard", qos: .utility)
    // how: sent (Comet took it up), overheard (no name, not listening for a request), cancelled (dropped while being written down)
    static func keep(_ pcm: [Float], raw: String, used: String, how: String, who: String, sure: Float, rms: Float) {
        live("")
        guard !raw.isEmpty, !FileManager.default.fileExists(atPath: off) else { return }
        let t = Date().timeIntervalSince1970
        q.async {
            let fm = FileManager.default, id = "\(Int(t * 1000))"
            try? fm.createDirectory(atPath: dir, withIntermediateDirectories: true, attributes: [.posixPermissions: 0o700])
            guard fm.createFile(atPath: "\(dir)/\(id).wav", contents: Whisper.wav(pcm), attributes: [.posixPermissions: 0o600]),
                  var d = try? JSONSerialization.data(withJSONObject: ["id": id, "t": t, "raw": raw, "used": used, "how": how, "who": who, "sure": Double(sure), "level": Double(rms), "secs": Double(pcm.count) / 16000]) else { return }
            d.append(10)
            if let h = FileHandle(forWritingAtPath: file) { h.seekToEndOfFile(); h.write(d); try? h.close() }
            else { fm.createFile(atPath: file, contents: d, attributes: [.posixPermissions: 0o600]) }
        }
    }
    // the words so far, while he is still talking
    private static var liveText = ""
    static func live(_ t: String) {
        q.async {
            guard t != liveText else { return }; liveText = t
            let on = !FileManager.default.fileExists(atPath: off)
            guard let d = try? JSONSerialization.data(withJSONObject: ["text": on ? t : "", "t": Date().timeIntervalSince1970]) else { return }
            try? d.write(to: URL(fileURLWithPath: home + "/heard-live.json"), options: .atomic)
        }
    }
    static func page() {   // the review page's little server, only reachable from this Mac
        let script = URL(fileURLWithPath: #filePath).deletingLastPathComponent().path + "/ears/server.py"
        var r = URLRequest(url: URL(string: "http://127.0.0.1:8791/")!); r.timeoutInterval = 1
        URLSession.shared.dataTask(with: r) { _, resp, _ in
            guard resp == nil else { return }
            let p = Process(); p.executableURL = URL(fileURLWithPath: "/usr/bin/python3"); p.arguments = [script]
            p.standardOutput = FileHandle.nullDevice; p.standardError = FileHandle.nullDevice
            try? p.run()
        }.resume()
    }
}

// What Charlie corrected: whole sentences, and words that were wrong the same way more than once.
enum Fixes {
    private static let lock = NSLock(), path = home + "/fixes.json"
    private static var whole: [String: String] = [:], words: [(NSRegularExpression, String)] = [], stamp: Date?
    static func key(_ t: String) -> String { t.lowercased().split { !$0.isLetter && !$0.isNumber }.joined(separator: " ") }
    static func apply(_ t: String) -> String {
        lock.lock(); defer { lock.unlock() }
        let at = (try? FileManager.default.attributesOfItem(atPath: path))?[.modificationDate] as? Date
        if at != stamp {
            stamp = at; whole = [:]; words = []
            if let d = FileManager.default.contents(atPath: path), let j = try? JSONSerialization.jsonObject(with: d) as? [String: [String: String]] {
                whole = j["whole"] ?? [:]
                words = (j["words"] ?? [:]).sorted { $0.key.count > $1.key.count }.compactMap { k, v in
                    let p = k.split(separator: " ").map { NSRegularExpression.escapedPattern(for: String($0)) }.joined(separator: "\\W+")
                    return (try? NSRegularExpression(pattern: "(?<!\\w)\(p)(?!\\w)", options: .caseInsensitive)).map { ($0, NSRegularExpression.escapedTemplate(for: v)) }
                }
            }
        }
        if t.isEmpty { return t }
        let s = whole[key(t)] ?? words.reduce(t) { s, f in f.0.stringByReplacingMatches(in: s, range: NSRange(s.startIndex..., in: s), withTemplate: f.1) }
        // Whisper's usual spelling of the name, only where the name goes: at the very start
        return s.replacingOccurrences(of: #"(?i)^(\W*(?:(?:hey|okay|ok)\W+)?)(?:comment|komet|commet)\b"#, with: "$1Comet", options: .regularExpression)
    }
}
