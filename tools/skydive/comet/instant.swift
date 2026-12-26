// Things so small that asking an agent is the slow part. Only a whole, plain request counts; anything more goes to the agent.
import Foundation

private func sh(_ path: String, _ args: [String]) -> String {
    let p = Process(), o = Pipe(); p.executableURL = URL(fileURLWithPath: path); p.arguments = args; p.standardOutput = o; p.standardError = FileHandle.nullDevice
    guard (try? p.run()) != nil else { return "" }
    let d = o.fileHandleForReading.readDataToEndOfFile(); p.waitUntilExit()
    return String(data: d, encoding: .utf8)?.trimmingCharacters(in: .whitespacesAndNewlines) ?? ""
}
private func osa(_ s: String) -> String { sh("/usr/bin/osascript", ["-e", s]) }
private func apps() -> [String: String] {
    var found: [String: String] = [:]
    for dir in ["/System/Applications/Utilities", "/System/Applications", "/Applications", NSHomeDirectory() + "/Applications"] {
        for f in (try? FileManager.default.contentsOfDirectory(atPath: dir)) ?? [] where f.hasSuffix(".app") { found[String(f.dropLast(4)).lowercased()] = dir + "/" + f }
    }
    for (short, long) in ["chrome": "google chrome", "settings": "system settings", "vs code": "visual studio code", "vscode": "visual studio code", "finder": "finder"] { if let p = found[long] { found[short] = p } }
    found["finder"] = "/System/Library/CoreServices/Finder.app"
    return found
}
private func volume() -> Int { Int(osa("output volume of (get volume settings)")) ?? 50 }
private func setVolume(_ n: Int) -> String { let v = min(100, max(0, n)); _ = osa("set volume output volume \(v) without output muted"); return "Volume is **\(v)%**." }

// nil: not one of these. Otherwise the closure does it and returns what to say.
func instant(_ raw: String) -> (() -> String)? {
    var t = raw.lowercased().trimmingCharacters(in: CharacterSet(charactersIn: " ,.!?"))
    t = t.replacingOccurrences(of: "^((please|paki|okay|ok|sige|hey|can you)[, ]+)+", with: "", options: .regularExpression)
    t = t.replacingOccurrences(of: "( (please|po|nga|naman|for me))+$", with: "", options: .regularExpression)
    func m(_ p: String) -> Bool { t.range(of: "^(" + p + ")$", options: .regularExpression) != nil }
    if let r = t.range(of: "^(open|launch|buksan( mo)?( ang| yung)?) (the |my )?", options: .regularExpression), let path = apps()[String(t[r.upperBound...]).replacingOccurrences(of: " app$", with: "", options: .regularExpression)] {
        let name = ((path as NSString).lastPathComponent as NSString).deletingPathExtension
        return { _ = sh("/usr/bin/open", [path]); return "Opened **\(name)**." }
    }
    if m("(turn (the )?)?volume up|(turn (it )?up|lakasan)( mo)?( ang| yung)?( volume| sound)?") { return { setVolume(volume() + 15) } }
    if m("(turn (the )?)?volume down|turn (it )?down( the volume)?|hinaan( mo)?( ang| yung)?( volume| sound)?") { return { setVolume(volume() - 15) } }
    if m("(set )?(the )?volume( to| at)? [0-9]{1,3}( ?%| percent)?"), let n = Int(t.filter(\.isNumber)) { return { setVolume(n) } }
    if m("mute( the)?( mac| sound| volume)?") { return { _ = osa("set volume with output muted"); return "**Muted**." } }
    if m("unmute( the)?( mac| sound| volume)?") { return { _ = osa("set volume without output muted"); return "**Unmuted**." } }
    if m("(what('s| is) )?(my |the )?battery( level| percent(age)?| status)?|how much battery( do i have| is left)?|ilang( percent)?( na)?( ang| yung)? battery( ko)?") {
        return {
            let s = sh("/usr/bin/pmset", ["-g", "batt"])
            guard let r = s.range(of: "[0-9]+%", options: .regularExpression) else { return "I couldn't read the battery." }
            return "Battery is **\(s[r])**, \(s.contains("'AC Power'") ? "plugged in" : "on battery")."
        }
    }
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
