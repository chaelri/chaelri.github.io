// The phone's Comet (island-remote) shows the same moment as this one: listening, the steps so far, the answer.
// Written to a private file; Island picks it up and sends it on, encrypted. Never holds talk that was not for Comet.
import Foundation

final class Live {
    static let file = home + "/live.json", changed = Notification.Name("com.charlie.comet.live")
    private var d: [String: Any] = [:], steps: [[String: String]] = [], kept: ([String: Any], [[String: String]])?, last = Data(), due = false
    var chain = false   // the next one was waiting in line: the answer before it stays on the phone
    private static let filler: Set<String> = ["Thinking…", "Working on your request…", "Checking the result…", "Working on it…", "Trying another way…"]
    private var now: Double { (Date().timeIntervalSince1970 * 1000).rounded() }

    // quiet: overheard, so nothing shows until it turns out to be for Comet
    func begin(_ q: String, quiet: Bool = false) {
        if quiet { kept = kept ?? (d, steps) } else { kept = nil }
        let before = chain && !quiet && d["brief"] as? Bool != true ? [d["prior"], d["answer"]].compactMap { $0 as? String }.joined(separator: "\n\n") : ""
        chain = false; d["prior"] = before.isEmpty ? nil : String(before.suffix(6000))
        for k in ["answer", "bad", "brief", "now", "t1"] { d[k] = nil }
        d["id"] = UUID().uuidString; d["q"] = String(q.prefix(400)); d["busy"] = true; d["t0"] = now; steps = []
        publish()
    }
    func drop() { if let k = kept { let keep = ["ear", "next", "seen"].map { ($0, d[$0]) }; d = k.0; steps = k.1; for (a, b) in keep { d[a] = b }; kept = nil } }
    func step(_ t: String, _ kind: String = "", _ label: String = "") {
        guard d["busy"] as? Bool == true, !t.isEmpty else { return }
        if Self.filler.contains(t) { d["now"] = t } else {
            d["now"] = nil
            let same = { (x: String) in x.replacingOccurrences(of: "Opening ", with: "Opened ").trimmingCharacters(in: CharacterSet(charactersIn: ".… ")) }
            if !["Starting", "Done", "Closing the windows"].contains(same(t)), !steps.contains(where: { same($0["t"] ?? "") == same(t) && (kind.isEmpty || $0["k"] == kind) }) { steps.append(["t": t, "k": kind, "l": label]) }
            if steps.count > 24 { steps.removeFirst() }
        }
        publish()
    }
    // brief: a passing word such as "Stopped.", not an answer to keep
    func answer(_ t: String, bad: Bool = false, brief: Bool = false) {
        kept = nil
        if d["busy"] as? Bool != true { d["id"] = UUID().uuidString; d["q"] = ""; d["t0"] = now; steps = []; d["prior"] = nil }
        // its own first words of the answer are not a step
        let said = t.replacingOccurrences(of: #"[*`#]+"#, with: "", options: .regularExpression)
        if let l = steps.last?["t"]?.trimmingCharacters(in: CharacterSet(charactersIn: "…. ")), l.count > 3, said.contains(l) { steps.removeLast() }
        d["busy"] = false; d["now"] = nil; d["t1"] = now; d["answer"] = String(t.prefix(6000)); d["bad"] = bad; d["brief"] = brief
        publish()
    }
    func idle() { drop(); if d["busy"] as? Bool == true { d["busy"] = false; d["now"] = nil; d["t1"] = now; publish() } }
    func set(_ k: String, _ v: Any) { d[k] = v; publish() }

    func publish(again: Bool = false) {
        if again { last = Data() }
        guard !due else { return }
        due = true
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.1) { [self] in
            due = false
            var o = d; o["steps"] = steps
            if let k = kept { o = k.0; o["steps"] = k.1; for a in ["ear", "next", "seen"] { o[a] = d[a] } }
            guard let j = try? JSONSerialization.data(withJSONObject: o, options: .sortedKeys), j != last else { return }
            last = j
            let fm = FileManager.default, tmp = Self.file + ".new"
            guard fm.createFile(atPath: tmp, contents: j, attributes: [.posixPermissions: 0o600]), rename(tmp, Self.file) == 0 else { return }
            center.postNotificationName(Self.changed, object: nil, userInfo: nil, deliverImmediately: true)
        }
    }
}

extension App {
    // phone=listen|heard|cancel|stop|dismiss|live, or phoneAsk="words"
    func fromPhone(_ d: [String: String]) {
        if let id = d["cid"] { live.set("seen", id) }
        if let t = d["phoneAsk"] {
            phoneDone(); phoneAt = Date()
            var q = t.trimmingCharacters(in: .whitespacesAndNewlines)
            if case .direct(let r) = Name.call(q) { q = r }   // "Comet, ..." out of habit
            guard q.contains(where: { $0.isLetter || $0.isNumber }) else { return toast("I didn't catch that. Tap me and try again.") }
            phoneAsks.insert(q); note("asked from the phone")
            if typing { keep = false; closeType() }
            return take(q)
        }
        switch d["phone"] {
        case "listen":
            phoneSince = Date(); phoneAt = Date(); draft = ""; ear.cancel()
            busy ? stopSpeaking() : woke()
            ear.setDeaf(true); live.set("ear", "phone")   // the phone's microphone has it now
        case "heard":
            phoneDone(); phoneAt = Date()
            if !busy { show("think"); wave("think") }
        case "cancel": let was = phoneSince != nil; phoneDone(); if was, !busy { rest() }
        case "stop": phoneAt = Date(); stop()
        case "dismiss": if !busy { dismiss() }
        case "live": live.publish(again: true)
        default: break
        }
    }
    func phoneDone() { guard phoneSince != nil else { return }; phoneSince = nil; if !isSpeaking { ear.setDeaf(false) }; live.set("ear", "") }
    // The wave moves while the phone listens; a phone that went away does not hold the Mac's ear.
    func phoneBeat() {
        guard let since = phoneSince else { return }
        let s = Date().timeIntervalSince(since)
        if s > 150 { phoneDone(); if !busy { rest() }; return }
        js("mic(\(max(0, 0.22 + 0.2 * sin(s * 7) * sin(s * 2.3) + 0.12 * sin(s * 13))))")
    }
}
