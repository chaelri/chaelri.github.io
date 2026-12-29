// The phone's Comet (island-remote) shows the same moment as this one: listening, the steps so far, the answer.
// Written to a private file; Island picks it up and sends it on, encrypted. Never holds talk that was not for Comet.
import AVFoundation
import Foundation

final class Live {
    static let file = home + "/live.json", changed = Notification.Name("com.charlie.comet.live")
    private var d: [String: Any] = [:], steps: [Step] = [], kept: ([String: Any], [Step])?, last = Data(), due = false
    private static let filler: Set<String> = ["Thinking…", "Working on your request…", "Checking the result…", "Working on it…", "Trying another way…"]
    private var now: Double { (Date().timeIntervalSince1970 * 1000).rounded() }
    var id: String { d["id"] as? String ?? "" }
    var isBusy: Bool { d["busy"] as? Bool == true }

    // quiet: overheard, so nothing shows until it turns out to be for Comet. What Charlie said is not sent: he does not want to read it back.
    func begin(quiet: Bool = false) {
        if quiet { kept = kept ?? (d, steps) } else { kept = nil }
        for k in ["answer", "bad", "brief", "now", "say", "t1", "closed", "check", "ic", "scr"] { d[k] = nil }
        d["id"] = UUID().uuidString; d["busy"] = true; d["t0"] = now; steps = []
        publish()
    }
    private let alive = ["ear", "next", "seen", "side", "timers", "brain", "feel", "bat", "lv", "mv", "nv", "pv", "active", "off"]
    func drop() { if let k = kept { let keep = alive.map { ($0, d[$0]) }; d = k.0; steps = k.1; for (a, b) in keep { d[a] = b }; kept = nil } }
    // Comet's own words while it works
    func say(_ t: String) {
        guard d["busy"] as? Bool == true, !t.isEmpty else { return }
        if Self.filler.contains(t) { d["now"] = t } else { d["say"] = String(t.prefix(160)) }
        publish()
    }
    // tool: the agent's own call, so its result can be put on the same step
    func step(_ given: Step, tool: String = "") {
        guard d["busy"] as? Bool == true, let k = given["k"] as? String else { return }
        d["now"] = nil
        var s = given; s["id"] = tool
        if var l = steps.last, l["k"] as? String == k, l["l"] as? String == s["l"] as? String {
            l["e"] = nil; l["id"] = tool; l["x"] = (l["x"] as? [String: Any] ?? [:]).merging(s["x"] as? [String: Any] ?? [:]) { $1 }; steps[steps.count - 1] = l
        } else {
            close(); s["at"] = now; steps.append(s)
            // the names in a folder are only needed while it is on show
            if steps.count > 1, var x = steps[steps.count - 2]["x"] as? [String: Any], x["files"] != nil { x["files"] = nil; steps[steps.count - 2]["x"] = x }
        }
        if steps.count > 40 { steps.removeFirst() }
        d["ic"] = Scene.icon(s)
        publish()
    }
    private func close() { if !steps.isEmpty, steps[steps.count - 1]["e"] == nil { steps[steps.count - 1]["e"] = now } }
    func result(_ tool: String, _ out: String, failed: Bool) {
        guard !tool.isEmpty, let i = steps.lastIndex(where: { $0["id"] as? String == tool }) else { return }
        if steps[i]["e"] == nil { steps[i]["e"] = now }
        if failed { steps[i]["no"] = true }
        let r = Scene.result(steps[i], out)
        if !r.isEmpty { steps[i]["x"] = (steps[i]["x"] as? [String: Any] ?? [:]).merging(r) { $1 } }
        publish()
    }
    // a file growing while it is written
    func grow(_ tool: String, _ file: String, _ lines: Int) {
        let name = (file as NSString).lastPathComponent
        step(Scene.step("write", "Writing \(name)", name, ["n": lines, "live": true, "page": name.hasSuffix(".html")]), tool: tool)
    }
    // brief: a passing word such as "Stopped.", not an answer to keep. log: a passing word worth finding again later (a heads-up).
    func answer(_ t: String, bad: Bool = false, brief: Bool = false, log: Bool = false) {
        if t.trimmingCharacters(in: .whitespacesAndNewlines) == "-" { return idle() }   // it was not for him: nothing was said
        kept = nil
        if d["busy"] as? Bool != true { d["id"] = UUID().uuidString; d["t0"] = now; steps = [] }
        close()
        for k in ["closed", "now", "say", "check"] { d[k] = nil }
        d["busy"] = false; d["t1"] = now; d["answer"] = String(t.prefix(6000)); d["bad"] = bad; d["brief"] = brief
        if !brief || log { d["lv"] = Log.add(t, id: id) }
        publish()
    }
    func idle() { drop(); if d["busy"] as? Bool == true { close(); d["busy"] = false; d["now"] = nil; d["t1"] = now; publish() } }
    // the Mac put its bubble away: the watch does too
    func away() { if d["busy"] as? Bool != true, let id = d["id"] as? String { set("closed", id) } }
    func set(_ k: String, _ v: Any?) { d[k] = v; publish() }

    func publish(again: Bool = false) {
        if again { last = Data() }
        guard !due else { return }
        due = true
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.1) { [self] in
            due = false
            func plain(_ s: [Step]) -> [Step] { s.map { var a = $0; a["id"] = nil; return a } }
            var o = d; o["steps"] = plain(steps)
            if let k = kept { o = k.0; o["steps"] = plain(k.1); for a in alive { o[a] = d[a] } }
            guard let j = try? JSONSerialization.data(withJSONObject: o, options: .sortedKeys), j != last else { return }
            last = j
            let fm = FileManager.default, tmp = Self.file + ".new"
            guard fm.createFile(atPath: tmp, contents: j, attributes: [.posixPermissions: 0o600]), rename(tmp, Self.file) == 0 else { return }
            center.postNotificationName(Self.changed, object: nil, userInfo: nil, deliverImmediately: true)
        }
    }
}

// What Comet said, newest first, for the watch to look back at. A file of its own (`log.json`), sent only when it changes;
// `lv` in live.json tells the watch there is a new one. What Charlie said is never in it.
enum Log {
    struct Entry: Codable { let id: String, a: String, at: Double }
    private struct Book: Codable { var v: Double; var items: [Entry] }
    private static let file = home + "/log.json"
    private static var book = FileManager.default.contents(atPath: file).flatMap { try? JSONDecoder().decode(Book.self, from: $0) } ?? Book(v: 0, items: [])
    static var v: Double { book.v }
    private static func save() -> Double {
        book.v = (Date().timeIntervalSince1970 * 1000).rounded()
        if let d = try? JSONEncoder().encode(book) { _ = FileManager.default.createFile(atPath: file, contents: d, attributes: [.posixPermissions: 0o600]) }
        return book.v
    }
    static func add(_ t: String, id: String) -> Double {
        let a = String(t.trimmingCharacters(in: .whitespacesAndNewlines).prefix(1500))
        guard !a.isEmpty, a != "New chat." else { return book.v }
        // the same words twice in a row are one line, with the later time
        if book.items.first?.a == a { book.items.removeFirst() }
        book.items = Array(([Entry(id: id, a: a, at: (Date().timeIntervalSince1970 * 1000).rounded())] + book.items).prefix(20))
        return save()
    }
    static func clear() -> Double { book.items = []; return save() }
}

enum Heard {
    static func floats(_ url: URL) -> [Float]? {
        guard let f = try? AVAudioFile(forReading: url), f.length > 0, let c = Mic.converter(f.processingFormat),
              let b = AVAudioPCMBuffer(pcmFormat: f.processingFormat, frameCapacity: AVAudioFrameCount(f.length)), (try? f.read(into: b)) != nil else { return nil }
        return Mic.convert(b, c)
    }
    // a third of a second of anything at all; a silent clip is where Whisper makes things up
    static func loud(_ s: [Float]) -> Bool { s.count > 5000 && s.contains { abs($0) > 0.004 } }
}

extension App {
    // phone=listen|heard|cancel|stop|dismiss|live|clearlog|forget|set, phoneVoice=file.wav, or phoneAsk="words"
    func fromPhone(_ d: [String: String]) {
        if let id = d["cid"], !id.isEmpty { live.set("seen", id) }
        if let f = d["phoneVoice"] { return hearPhone(f, d) }
        if let t = d["phoneAsk"] {
            phoneDone(); phoneAt = Date()
            var q = t.trimmingCharacters(in: .whitespacesAndNewlines)
            if case .direct(let r) = Name.call(q) { q = r }   // "Comet, ..." out of habit
            let pics = (d["images"] ?? "").split(separator: "\n").map(String.init).filter { $0.hasPrefix(home + "/pastes/phonecam-") && FileManager.default.fileExists(atPath: $0) }
            if !pics.isEmpty, !q.contains(where: { $0.isLetter || $0.isNumber }) { q = "What do you see?" }
            guard q.contains(where: { $0.isLetter || $0.isNumber }) else { return toast("I didn't catch that. Tap me and try again.") }
            phoneAsks.insert(q); note("asked from the phone")
            if typing { keep = false; closeType() }
            if !pics.isEmpty, case .ask = route(q) { return take(q, images: pics) }   // "stop" and the like need no picture
            return take(q)
        }
        switch d["phone"] {
        case "listen":
            phoneSince = Date(); phoneAt = Date(); held = nil; ear.cancel()
            if Date().timeIntervalSince(Finder.shared.talkedAt) < 900 { Finder.shared.warm() }
            busy ? stopSpeaking() : woke()
            ear.setDeaf(true); live.set("ear", "phone")   // the phone's microphone has it now
        case "heard":
            phoneDone(); phoneAt = Date()
            if !busy { show("think"); thought("", "Thinking…") }
        case "cancel": let was = phoneSince != nil; phoneDone(); if was, !busy { rest() }
        case "stop": phoneAt = Date(); stop()
        case "dismiss": if !busy { dismiss() }
        case "live": live.publish(again: true)
        case "clearlog": live.set("lv", Log.clear())
        // the watch planned a new way, or is done with it
        case "trip": if let j = d["trip"]?.data(using: .utf8), let t = try? JSONDecoder().decode(Trip.self, from: j), t.sound { Nav.keep(t) }
        case "tripEnd": if Nav.trip?.id == d["id"] { Nav.keep(nil) }
        case "goPlace": onGoPlace(d["id"] ?? "", by: (d["by"] ?? "").isEmpty ? nil : By(rawValue: d["by"]!))
        case "savePlace":
            let name = d["name"] ?? "", url = d["url"] ?? "", sub = d["sub"] ?? "", icon = d["icon"] ?? ""
            let lat = d["lat"].flatMap(Double.init), lon = d["lon"].flatMap(Double.init)
            Task {
                let res = await Nav.saveFromInput(name: name, link: url, lat: lat, lon: lon, sub: sub, icon: icon)
                await MainActor.run { self.toast(res.say.replacingOccurrences(of: "**", with: ""), res.place == nil ? "stop" : "say", secs: 5) }
            }
        case "delPlace": if let id = d["id"], !id.isEmpty { _ = Nav.removePlace(id: id) }
        case "places": live.set("pv", Nav.placesV); live.publish(again: true)
        case "forget": if let id = d["id"], !id.isEmpty { Jobs.forget(id); note("forgot \(id), asked from the phone") }
        case "set":
            let on = d["on"] == "1"
            if d["what"] == "active", on != active { take(on ? "active mode" : "normal mode") }
            if d["what"] == "listening", on == paused { setPaused(!on) }
        case "brain": if let b = d["brain"] { defaultClaude = (b == "claude") }
        default: break
        }
    }
    // A recording from the phone or the watch goes through the same ear as the Mac's own mic: the names Comet has learned,
    // English or Tagalog only, and no words made up out of noise.
    private func hearPhone(_ file: String, _ d: [String: String]) {
        let url = URL(fileURLWithPath: file)
        defer { try? FileManager.default.removeItem(at: url) }
        func ask(_ t: String) { var o = d; o["phoneVoice"] = nil; o["phoneAsk"] = t; fromPhone(o) }
        guard let s = Heard.floats(url) else { note("phone: could not read the recording"); return ask("") }
        guard Heard.loud(s) else { return ask("") }
        let places = Nav.names
        Whisper.text(s, port: Whisper.best, more: places) { t in
            if let t { return DispatchQueue.main.async { ask(t) } }
            Whisper.start()
            Whisper.text(s, port: Whisper.fast, more: places) { t in DispatchQueue.main.async {
                if let t { return ask(t) }
                note("phone: the listener is not up"); self.phoneDone(); self.toast("My hearing is still waking up. Try again in a few seconds.", secs: 6)
            } }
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
