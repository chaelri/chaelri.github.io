// Which place he means. The words of a request go to Claude together with where he is, what was said and picked before, and what the
// maps know; Claude looks things up here (the place book of places.sh, and Apple) until it is sure, or asks. The watch and the phone only
// pass his words along. It never quietly drops a part of what he said ("Jollibee De Castro" is not any Jollibee).
import MapKit

struct Spot { let name: String, alt: String, kind: String, street: String, town: String, pts: [CLLocationCoordinate2D], apple: Bool
    var c: CLLocationCoordinate2D { pts[pts.count / 2] }
    func off(_ p: CLLocationCoordinate2D) -> Double {   // metres, to the nearest bit of a street
        let kx = 111_320 * cos(p.latitude * .pi / 180), ky = 110_950.0, q = pts.map { (($0.longitude - p.longitude) * kx, ($0.latitude - p.latitude) * ky) }
        guard q.count > 1 else { return (q[0].0 * q[0].0 + q[0].1 * q[0].1).squareRoot() }
        return zip(q, q.dropFirst()).map { a, b in
            let dx = b.0 - a.0, dy = b.1 - a.1, l = dx * dx + dy * dy, u = l == 0 ? 0 : min(1, max(0, -(a.0 * dx + a.1 * dy) / l)), x = a.0 + u * dx, y = a.1 + u * dy
            return (x * x + y * y).squareRoot()
        }.min()!
    }
    func off(_ o: Spot) -> Double { min(o.pts.map(off).min()!, pts.map { o.off($0) }.min()!) }
}

enum Places {
    private static let file = home + "/places.tsv"
    private static let lock = NSLock()
    private static var rows: [Substring] = [], keys: [String] = [], usedAt = Date.distantPast
    static func plain(_ t: String) -> String { t.folding(options: [.caseInsensitive, .diacriticInsensitive], locale: nil).replacingOccurrences(of: "['’`]", with: "", options: .regularExpression).split { !$0.isLetter && !$0.isNumber }.joined(separator: " ") }
    private static let small: Set<String> = ["the", "of", "and", "ng", "sa", "avenue", "ave", "street", "st", "road", "rd", "city", "branch"]
    // read when needed, given back to the Mac after ten quiet minutes
    static func open() {
        lock.lock(); defer { lock.unlock() }
        usedAt = Date()
        guard rows.isEmpty, let t = try? String(contentsOfFile: file, encoding: .utf8) else { return }
        rows = t.split(separator: "\n"); keys = rows.map { r in let p = r.split(separator: "\t", maxSplits: 2, omittingEmptySubsequences: false); return " " + String(p[0] + " " + (p.count > 1 ? p[1] : "")).lowercased().replacingOccurrences(of: "'", with: "") }
        DispatchQueue.global().asyncAfter(deadline: .now() + 660) { close() }
    }
    private static func close() {
        lock.lock(); let quiet = Date().timeIntervalSince(usedAt); if quiet > 600 { rows = []; keys = [] }; lock.unlock()
        if quiet <= 600 { DispatchQueue.global().asyncAfter(deadline: .now() + 300) { close() } }
    }
    private static func spot(_ r: Substring) -> Spot? {
        let p = r.split(separator: "\t", omittingEmptySubsequences: false).map(String.init); guard p.count == 6 else { return nil }
        let pts = p[5].split(separator: " ").compactMap { s -> CLLocationCoordinate2D? in let v = s.split(separator: ",").compactMap { Double($0) }; return v.count == 2 ? .init(latitude: v[0], longitude: v[1]) : nil }
        return pts.isEmpty ? nil : Spot(name: p[0], alt: p[1], kind: p[2], street: p[3], town: p[4], pts: pts, apple: false)
    }
    static func book(_ name: String) -> [Spot] {
        open(); lock.lock(); defer { usedAt = Date(); lock.unlock() }
        let all = plain(name).split(separator: " ").map(String.init), w = all.filter { !small.contains($0) }, words = w.isEmpty ? all : w
        guard let rare = words.max(by: { $0.count < $1.count }) else { return [] }
        return keys.indices.filter { keys[$0].contains(rare) || !keys[$0].utf8.allSatisfy { $0 < 128 } }.compactMap { i in
            guard let s = spot(rows[i]) else { return nil }
            let k = " " + plain(s.name + " " + s.alt); return words.allSatisfy { k.contains(" " + $0) } ? s : nil
        }
    }
    static func apple(_ q: String, _ near: CLLocationCoordinate2D, _ wide: Double) async -> [Spot] {
        let r = MKLocalSearch.Request(); r.naturalLanguageQuery = q; r.region = MKCoordinateRegion(center: near, latitudinalMeters: wide * 2, longitudinalMeters: wide * 2)
        return ((try? await MKLocalSearch(request: r).start())?.mapItems ?? []).map { i in
            let p = i.placemark; return Spot(name: i.name ?? q, alt: "", kind: i.pointOfInterestCategory?.rawValue.replacingOccurrences(of: "MKPOICategory", with: "") ?? "", street: p.title?.replacingOccurrences(of: ", Philippines", with: "") ?? "", town: "", pts: [p.coordinate], apple: true)
        }
    }
}

final class Finder {
    static let shared = Finder()
    struct Hit { let name: String, c: CLLocationCoordinate2D, about: String }
    enum Answer { case go(Hit, By?, from: Hit?), say(String), notMap }
    private var p: Process?, into: FileHandle?, buf = Data(), wait: CheckedContinuation<String?, Never>?, turn = 0
    private var listed: [Int: Spot] = [:], usedAt = Date.distantPast
    private let q = DispatchQueue(label: "comet.finder"), lock = NSLock()
    private(set) var talkedAt = Date.distantPast   // the last time it was about a place
    private(set) var asked = false                 // it is waiting for his answer: even a "yes" is for it

    static let brief = """
        You find the exact place Charlie means, for directions on his watch. He lives in Metro Manila and speaks English, Tagalog or both. You get his words as a speech recogniser wrote them, so names are often misspelled or turned into other words that only sound alike ("Mark Donald Shah Bully Bard" is "McDonald's Shaw Boulevard", "Mercy Rey Drag" is "Mercury Drug"). Work out what he really said from the sound, from where he is and from the talk so far.
        Answer with ONE JSON object and nothing else, one of:
        {"search": [{"name": "McDonald's", "near": "Shaw Boulevard"}]}   look up 1 to 4 things at once. name: the place, brand or kind as a map would have it. near: the street, mall, area or landmark he used to say which one ("" if none).
        {"go": 12, "called": "McDonald's Shaw", "by": "", "from": null}   the place, by its number in a list you were given. called: what he calls it, spelled right. by: walk, moto or drive, only when he said how, else "". from: a number, only when he clearly asked to start somewhere else than where he is ("from X to Y", "galing X").
        {"ask": "..."}   one short question in plain English, naming the choices with something to tell them apart, when two places fit equally or nothing fits.
        {"no": true}   this is not about finding, going to or correcting a place.
        How to choose:
        - Every word he used to say which one counts. Branches are nearly always just "McDonald's" on the map, without the branch's name: a branch is known by the street, mall or area it is at, so search the brand with that as near, and take the one right at it (up to about 250 m from a street or landmark, inside or beside a mall). Never settle for another branch because it is closer to him or the only one listed.
        - Nothing right at it: search again in another way (another spelling, the street, the subdivision, the barangay) before you ask. Do not give up after one search.
        - Only a name, no branch or area: the closest one to him. The two maps also list some places twice, one of them badly placed: of the same name at two spots, take the one nearer to him unless what he said points at the other. Take the place itself, not its parking, its stop, a shop inside it or a small outlet of it: a hospital, school, mall, church or terminal by name means the main one, not its clinic or office in a mall nearby.
        - He corrects you ("hindi X, sa Y", "no, the other one", "mali", "not X"): X is what he does NOT want, and never a place to start from. Do not pick again what he just turned down. Asking for the same place again without a word of correction is only asking again: give the same place.
        - Saved places are his own; always prefer a matching saved place (his saved homes, offices, or frequent spots) over searching for a generic one. If multiple saved places fit equally (e.g. two offices), ask which one.
        """

    private func start() {
        guard p?.isRunning != true else { return }
        let c = Process(), i = Pipe(), o = Pipe()
        c.executableURL = URL(fileURLWithPath: NSHomeDirectory() + "/.local/bin/claude"); c.currentDirectoryURL = URL(fileURLWithPath: home)
        c.arguments = ["-p", "--input-format", "stream-json", "--output-format", "stream-json", "--verbose", "--model", "sonnet", "--effort", "low", "--tools", "", "--setting-sources", "", "--strict-mcp-config", "--disable-slash-commands", "--no-session-persistence", "--system-prompt", Self.brief]
        var env = ProcessInfo.processInfo.environment; for k in env.keys where k.hasPrefix("CLAUDE") { env[k] = nil }
        env["PATH"] = "/opt/homebrew/bin:\(NSHomeDirectory())/.local/bin:/usr/bin:/bin"; env["COMET"] = "1"; c.environment = env
        c.standardInput = i; c.standardOutput = o; c.standardError = FileHandle.nullDevice; buf = Data()
        o.fileHandleForReading.readabilityHandler = { [weak self, weak c] h in
            let d = h.availableData; if d.isEmpty { h.readabilityHandler = nil }
            self?.q.async { guard let self, let c, c === self.p else { return }; d.isEmpty ? self.finish(nil) : self.read(d) }
        }
        guard (try? c.run()) != nil else { return }
        p = c; into = i.fileHandleForWriting
    }
    private func read(_ d: Data) {
        buf.append(d)
        while let e = buf.firstIndex(of: 10) {
            let line = buf[buf.startIndex..<e]; buf = Data(buf[(e + 1)...])
            if let o = try? JSONSerialization.jsonObject(with: line) as? [String: Any], o["type"] as? String == "result" { finish(o["is_error"] as? Bool == true ? nil : o["result"] as? String) }
        }
    }
    private func finish(_ t: String?) { let w = wait; wait = nil; w?.resume(returning: t) }
    // somebody is about to ask: have it and the book ready
    func warm() { q.async { self.usedAt = Date(); self.start(); self.rest() } }
    private func rest() { q.asyncAfter(deadline: .now() + 900) { if Date().timeIntervalSince(self.usedAt) > 890 { let c = self.p; self.p = nil; c?.terminate() } } }
    private func ask(_ text: String) async -> [String: Any]? {
        let t: String? = await withCheckedContinuation { k in q.async {
            self.finish(nil); self.usedAt = Date(); self.start(); self.wait = k; self.turn += 1; let mine = self.turn
            guard self.p != nil, var d = try? JSONSerialization.data(withJSONObject: ["type": "user", "message": ["role": "user", "content": [["type": "text", "text": text]]]]) else { return self.finish(nil) }
            d.append(10); if (try? self.into?.write(contentsOf: d)) == nil { return self.finish(nil) }
            self.q.asyncAfter(deadline: .now() + 25) { if self.turn == mine, self.wait != nil { let c = self.p; self.p = nil; c?.terminate(); self.finish(nil) } }
        } }
        guard let t, let a = t.firstIndex(of: "{"), let z = t.lastIndex(of: "}"), a < z else { return nil }
        return try? JSONSerialization.jsonObject(with: Data(t[a...z].utf8)) as? [String: Any]
    }

    // MARK: looking things up
    private func number(_ s: Spot) -> Int {
        lock.lock(); defer { lock.unlock() }
        if let k = listed.first(where: { $0.value.name == s.name && metres($0.value.c, s.c) < 5 })?.key { return k }
        let k = (listed.keys.max() ?? 0) + 1; listed[k] = s; return k
    }
    private func spot(_ n: Int) -> Spot? { lock.lock(); defer { lock.unlock() }; return listed[n] }
    private func line(_ s: Spot, me: CLLocationCoordinate2D, mark: [Spot]?) -> String {
        var t = "\(number(s)). \(s.name)" + (s.alt.isEmpty ? "" : " (\(s.alt))") + (s.kind.isEmpty ? "" : ", \(s.kind)")
        let at = [s.street, s.town].filter { !$0.isEmpty }.joined(separator: ", "); if !at.isEmpty { t += ", at \(at)" }
        if let mark { t += ", \(Int(mark.map(s.off).min()!)) m from \(mark[0].name)" }
        return t + ", \(far(s.off(me))) from him"
    }
    // the same shop from both maps counts once
    private func tidy(_ l: [Spot]) -> [Spot] { l.reduce(into: [Spot]()) { o, s in if !o.contains(where: { $0.c.latitude == s.c.latitude && $0.c.longitude == s.c.longitude || Places.plain($0.name) == Places.plain(s.name) && ($0.pts.count > 1 || s.pts.count > 1 ? $0.off(s) < 400 : metres($0.c, s.c) < 45) }) { o.append(s) } } }
    func look(_ name: String, near: String, me: CLLocationCoordinate2D) async -> String {
        let head = "\"\(name)\"" + (near.isEmpty ? "" : " near \"\(near)\"") + ":\n"
        func close(_ l: [Spot]) -> [Spot] { tidy(l.sorted { $0.off(me) < $1.off(me) }) }
        if near.isEmpty {
            let by = await Places.apple(name, me, 1500), a = await Places.apple(name, me, 15_000), l = close(Places.book(name) + by + a)
            // the closest ones on either map, and Apple's own first choices for a name that is far away
            let show = tidy(Array(l.prefix(12)) + a.prefix(3))
            return head + (show.isEmpty ? "  nothing\n" : show.map { "  " + line($0, me: me, mark: nil) }.joined(separator: "\n") + "\n")
        }
        let appleMarks = await Places.apple(near, me, 15_000)
        let key = Places.plain(near)
        let named = Places.book(near)
        // the very name first, then what is close to him
        let sorted = named.sorted { a, b in
            let x = Places.plain(a.name) == key, y = Places.plain(b.name) == key
            return x == y ? a.off(me) < b.off(me) : x }
        let marks = Array(tidy(Array(sorted.prefix(4)) + Array(appleMarks.prefix(3))).filter { $0.off(me) < 60_000 }.prefix(4))
        guard !marks.isEmpty else { return head + "  no place called \"\(near)\" on the map\n" }
        let known = Places.book(name); var out = head
        for m in marks {
            // a street comes in pieces: all of them count
            let whole = [m] + named.filter { $0.name == m.name && $0.off(m) < 600 }
            func away(_ s: Spot) -> Double { whole.map(s.off).min()! }
            let l = tidy((known + (await Places.apple(name, m.c, 1500))).filter { away($0) < 1500 }.sorted { away($0) < away($1) })
            out += "  by \(line(m, me: me, mark: nil)):\n" + (l.isEmpty ? "    nothing within 1.5 km\n" : l.prefix(5).map { "    " + line($0, me: me, mark: whole) }.joined(separator: "\n") + "\n")
        }
        return out
    }

    // MARK: a request, from his words to one place
    func find(_ words: String, me: CLLocationCoordinate2D, street: String, trip: Trip?, saved: [SavedPlace], sure: Bool) async -> Answer {
        let mine = saved.isEmpty ? "none" : saved.map { p in
            let n = number(Spot(name: p.name, alt: "", kind: p.icon, street: p.sub, town: "", pts: [p.c], apple: false))
            return "\(n). \(p.name)" + (p.sub.isEmpty ? "" : " (\(p.sub))")
        }.joined(separator: "; ")
        var say = "He is at: \(street.isEmpty ? "unknown street" : street)\nSaved places: \(mine)\nDirections on now: \(trip.map { "\($0.name), \($0.sub)" } ?? "none")\nHe said: \"\(words)\"" + (sure ? "" : "\n(This may not be about a place at all.)")
        asked = false
        for _ in 0..<5 {
            guard let a = await ask(say) else { return .say("My map brain didn't answer. Say it once more.") }
            if a["no"] as? Bool == true { return .notMap }
            if let t = a["ask"] as? String { talkedAt = Date(); asked = true; return .say(t) }
            if let n = a["go"] as? Int {
                guard let s = spot(n) else { say = "There is no number \(n). Pick from the lists, or search."; continue }
                let f = (a["from"] as? Int).flatMap(spot); talkedAt = Date()
                func hit(_ s: Spot, _ called: String?) -> Hit { Hit(name: called.flatMap { $0.isEmpty ? nil : $0 } ?? s.name, c: s.c, about: s.street.split(separator: ",").first.map(String.init) ?? "") }
                return .go(hit(s, a["called"] as? String), (a["by"] as? String).flatMap(By.init), from: f.map { hit($0, nil) })
            }
            guard let l = a["search"] as? [[String: Any]], !l.isEmpty else { say = "Answer with one of the JSON objects."; continue }
            say = ""
            for x in l.prefix(4) { say += await look(x["name"] as? String ?? "", near: x["near"] as? String ?? "", me: me) }
        }
        talkedAt = Date(); return .say("I couldn't pin that one down. Tell me the street or mall it's in.")
    }
}
