// "Show me directions to ...": the Mac works out the place (finder.swift) and plans it from where the watch is, the watch walks it (watch/Nav.swift).
// where.json (the island writes it) holds the last place of the watch, the phone and this Mac; nav.json is the trip under way.
// Both are private files that only leave the Mac sealed, through the island.
import MapKit

enum Nav {
    struct Fix: Decodable { let lat: Double, lon: Double, acc: Double?, at: Double, left: Double?, secs: Double?, trip: String?
        var c: CLLocationCoordinate2D { .init(latitude: lat, longitude: lon) }
        var age: Double { Date().timeIntervalSince1970 - at / 1000 }
    }
    struct Ask: Equatable { var to: String, from = "", by: By? }
    enum Want: Equatable { case go(Ask), stop, by(By), left, whereIs(String), save(String) }
    private struct Book: Codable { var v: Double; var trip: Trip? }
    private static let file = home + "/nav.json", spots = home + "/places.json"
    private static var book = FileManager.default.contents(atPath: file).flatMap { try? JSONDecoder().decode(Book.self, from: $0) } ?? Book(v: 0, trip: nil)
    static var v: Double { book.v }
    static var trip: Trip? { book.trip.flatMap { Date().timeIntervalSince1970 - $0.made / 1000 < 6 * 3600 ? $0 : nil } }
    static func keep(_ t: Trip?) {
        if let t { By.ride = t.by }
        book = Book(v: (Date().timeIntervalSince1970 * 1000).rounded(), trip: t)
        if let d = try? JSONEncoder().encode(book) { _ = FileManager.default.createFile(atPath: file, contents: d, attributes: [.posixPermissions: 0o600]) }
        app?.live.set("nv", book.v)
    }
    static var fixes: [String: Fix] { FileManager.default.contents(atPath: home + "/where.json").flatMap { try? JSONDecoder().decode([String: Fix].self, from: $0) } ?? [:] }
    // the watch is on him; the phone nearly always; the Mac only when he is at it
    static func here() -> (who: String, fix: Fix)? {
        let f = fixes
        for (who, limit) in [("watch", 600.0), ("phone", 600), ("mac", 86400), ("watch", 86400), ("phone", 86400)] { if let x = f[who], x.age < limit { return (who, x) } }
        return nil
    }
    static func title(_ who: String) -> String { who == "mac" ? "Mac" : who }

    // MARK: what he said
    static func read(_ raw: String) -> Want? {
        var t = raw.lowercased().replacingOccurrences(of: "’", with: "'").trimmingCharacters(in: CharacterSet(charactersIn: " ,.!?"))
        func cut(_ p: String) { t = t.replacingOccurrences(of: p, with: "", options: .regularExpression) }
        func has(_ p: String) -> Bool { t.range(of: "^(?:" + p + ")$", options: .regularExpression) != nil }
        func groups(_ p: String) -> [String]? {
            guard let x = try? NSRegularExpression(pattern: "^" + p + "$"), let m = x.firstMatch(in: t, range: NSRange(t.startIndex..., in: t)) else { return nil }
            return (1..<m.numberOfRanges).map { Range(m.range(at: $0), in: t).map { String(t[$0]).trimmingCharacters(in: CharacterSet(charactersIn: " ,.")) } ?? "" }
        }
        cut("^(?:(?:please|paki|okay|ok|sige|hey|uh+|um+|so|now|comet|can you|could you|will you|i want to|i need to|gusto ko(?:ng)?|pwede bang?)[, ]+)+"); cut("(?:[, ]+(?:please|po|nga|naman|muna|for me|now|na|on my watch|on the watch|sa watch(?: ko)?))+$")
        if has("(?:stop|end|cancel|close|itigil(?: mo)?|tapusin(?: mo)?)(?: the| my| ang| yung)? (?:directions?|navigation|navigating|route|trip|map|maps)|(?:we'?re|i'?m) here(?: already)?|(?:nandito|andito) na (?:ako|tayo|kami)") { return trip == nil && t.range(of: "direction|navigat", options: .regularExpression) == nil ? nil : .stop }
        if trip != nil {
            if has("(?:how (?:far|long|much (?:longer|further))|what'?s the eta|eta|malayo pa(?: ba)?|gaano pa(?: ba)?(?: katagal| kalayo)?|are we there yet)(?: (?:is it|to go|left|until (?:we|i) (?:arrive|get there)|(?:am i|are we)|pa|ba|tayo|ako))*") { return .left }
            if let g = groups("(?:make (?:it|that) |switch to |change (?:it )?to |i'?ll |(?:show |give )(?:me )?)?(?:the )?(\\w*(?:walk|driv|riding|ride)\\w*(?: (?:a |the |my )?(?:motorcycle|motorbike|motor|vehicle|car))?|(?:by |naka-?)?(?:motorcycle|motorbike|motor|vehicle|car|kotse|sasakyan)|angkas|joyride|on foot|maglalakad|lakad)(?: mode)?(?: directions?)?(?: instead| (?:na )?lang| ako| tayo)*") { return .by(by(g[0])!) }
        }
        if let g = groups("(?:where(?:'?s| is| are)|nasa?an(?: na)?(?: ang| yung)?|find|locate|hanapin mo(?: ang| yung)?) (?:my |the )?(watch|apple watch|phone|iphone|mac|macbook|laptop)(?: ko)?") {
            return .whereIs(g[0].contains("watch") ? "watch" : g[0].contains("phone") ? "phone" : "mac")
        }
        if has("where am i(?: right)?|nasa?an(?: na)? ako(?: ngayon)?") { return .whereIs("") }
        if let g = groups("(?:save|remember|mark|set|i-?save mo|tandaan mo)(?: ang| yung)? (?:this place|this spot|this location|my location|where i am|here|lugar na (?:ito|to)) (?:as|bilang) (?:my |the )?(.{2,40})") { return .save(g[0]) }
        // the way he wants to go can be at the start or the end
        var way: By?
        if let g = groups("(.+?) (?:(?:by|riding|on) (?:a |the |my )?(?:car|foot|motor|motorcycle|motorbike|vehicle|grab|taxi|angkas|joyride)|naka-?(?:motor|angkas|sasakyan)|on foot|walking|driving|naka-?kotse|(?:mag)?lalakad(?: lang)?|lakad(?: lang)?)"), let r = t.range(of: g[0]) { way = by(String(t[r.upperBound...])); t = g[0] }
        let how = "(?:(walking|driving|walk|drive|car) )?"
        let asks: [(String, Int, Int, Int)] = [   // pattern, where the way, the place and the start are
            ("(?:(?:show|give|get|find|open|start|pull up|pakita|ipakita|bigyan)(?: mo)?(?: me| us| ako)?(?: ng| ang)? )?(?:the |a )?\(how)(?:directions?|direksyon|route|way|navigation|map)(?: ng)? from (.+?) (?:to|papunta(?:ng)?(?: sa)?) (.+)", 0, 2, 1),
            ("(?:(?:show|give|get|find|open|start|pull up|pakita|ipakita|bigyan)(?: mo)?(?: me| us| ako)?(?: ng| ang)? )?(?:the |a )?\(how)(?:directions?|direksyon|route|navigation)(?: ng)? (?:to|for|going to|papunta(?:ng)?(?: sa| kay| kina)?|pa(?:puntang)?|sa) (.+)", 0, 1, -1),
            ("(?:show|find)(?: me| us)? the way (?:to )?(.+)", -1, 0, -1), ("(?:show me |give me )?(?:the )?directions? (home)", -1, 0, -1),
            ("(?:navigate|guide me|mag-?navigate)(?: me| us)?(?: to| papunta(?: sa)?| sa)? (.+)", -1, 0, -1), ("(?:take|bring|walk|drive|lead) (?:me|us) to (.+)", -1, 0, -1), ("(?:take|bring|walk|drive|lead) (?:me|us) (home)", -1, 0, -1),
            ("how (?:do|can|will|would|to)(?: i| we)? (?:get|go|walk|drive)(?: to)? (.+)", -1, 0, -1), ("(?:pa+no|papaano)(?: ba)?(?: ako| tayo)? (?:pumunta|papunta|makakapunta|makapunta|makarating|pumuntang)(?: ako| tayo)?(?: sa| ng| kay| kina)? (.+)", -1, 0, -1),
            ("(?:dalhin|ihatid|samahan)(?: mo)?(?: ako| kami| tayo)? (?:sa|papunta(?:ng)?(?: sa)?) (.+)", -1, 0, -1)]
        for (p, h, to, from) in asks {
            guard let g = groups(p) else { continue }
            var place = g[to], start = from < 0 ? "" : g[from]
            if h >= 0, way == nil { way = by(g[h]) }
            if way == nil { way = t.hasPrefix("walk ") || t.contains(" walk ") ? .walk : t.hasPrefix("drive ") || t.contains(" drive ") ? .drive : nil }
            place = place.replacingOccurrences(of: "^(?:the |a |an |ang |yung )?(?:(?:nearest|closest|pinakamalapit(?: na)?) )?", with: "", options: .regularExpression)
            if start.range(of: "^(?:here|my location|where i am|dito|my watch|current location)$", options: .regularExpression) != nil { start = "" }
            // "take me to my downloads", "how do I get to the settings page": not a place on the map
            guard place.count > 1, place.split(separator: " ").count <= 10,
                  place.range(of: #"\b(folders?|files?|page|tab|website|site|chat|inbox|settings|screen|channel|video|playlist|repo|branch|ticket|desktop|downloads|documents|youtube|messenger|gmail|github|jira|confluence|teams|next level|it|that|this|there|sleep|rid|better)\b|\.(com|io|ph)\b"#, options: .regularExpression) == nil else { return nil }
            return .go(Ask(to: place, from: start, by: way))
        }
        return nil
    }
    private static func by(_ t: String) -> By? {
        t.isEmpty ? nil : ["walk", "foot", "lakad"].contains(where: t.contains) ? .walk : ["motor", "angkas", "joyride"].contains(where: t.contains) ? .moto : .drive
    }

    // MARK: places he named himself ("save this place as home")
    private static var named: [String: [Double]] { FileManager.default.contents(atPath: spots).flatMap { try? JSONDecoder().decode([String: [Double]].self, from: $0) } ?? [:] }
    private static func own(_ q: String) -> String { let k = q.replacingOccurrences(of: "^(?:my|our|the) ", with: "", options: .regularExpression); return ["bahay", "house", "our house", "amin", "bahay namin", "bahay natin"].contains(k) ? "home" : k }
    // Might these words be about a place, without being one of the plain orders above? Claude decides; this only says when to ask it.
    static func maybe(_ t: String) -> Bool {
        let w = t.split(separator: " ").count; guard w > (Finder.shared.asked ? 0 : 1), w <= 22 else { return false }
        if t.range(of: #"\b(directions?|direksyon|navigat\w*|papunta\w*|pumunta|makapunta|ihatid|way to|location (to|of|ng)|punta (tayo|ako)|nearest|pinakamalapit)\b"#, options: [.regularExpression, .caseInsensitive]) != nil { return true }
        return Date().timeIntervalSince(Finder.shared.talkedAt) < 180   // he may be correcting the last one
    }
    // His words to one place and the way there. nil: it was not about a place.
    static func talk(_ words: String, sure: Bool, by: By? = nil) async -> String? {
        guard let h = here() else { return sure ? "I don't know where you are yet. Open Comet on the watch and allow **location**, then ask me again." : nil }
        let own = named.compactMapValues { $0.count == 2 ? CLLocationCoordinate2D(latitude: $0[0], longitude: $0[1]) : nil }
        switch await Finder.shared.find(words, me: h.fix.c, street: await street(h.fix.c), trip: trip, saved: own, sure: sure) {
        case .notMap: return sure ? "Which place do you want to go to?" : nil
        case .say(let t): return t
        case .go(let to, let how, let from):
            learn(to.name)
            do { return try await go(Planner.item(to.c, to.name), how ?? by, sub: to.about, from: from.map { ($0.c, $0.name) }) }
            catch { return (error as? Planner.Lost)?.say ?? "I couldn't reach the map. Try again in a moment." }
        }
    }
    // names for the ear: where he went lately, and his own places. Only used for recordings from the watch and the phone.
    private static func learn(_ n: String) { prefs.set(Array(([n] + (prefs.stringArray(forKey: "wentTo") ?? []).filter { $0 != n }).prefix(10)), forKey: "wentTo") }
    static var names: [String] { prefs.stringArray(forKey: "wentTo") ?? [] }
    static func street(_ c: CLLocationCoordinate2D) async -> String {
        let p = try? await CLGeocoder().reverseGeocodeLocation(CLLocation(latitude: c.latitude, longitude: c.longitude), preferredLocale: Locale(identifier: "en_US")).first
        return [p?.name ?? p?.thoroughfare, p?.locality].compactMap { $0 }.joined(separator: ", ")
    }
    static func ago(_ s: Double) -> String { s < 60 ? "just now" : s < 5400 ? "\(Int(s / 60)) min ago" : s < 129_600 ? "\(Int((s / 3600).rounded())) hr ago" : "\(Int(s / 86400)) days ago" }

    // MARK: doing it. Returns what to say.
    static func run(_ w: Want, _ words: String) async -> String {
        do {
            switch w {
            case .stop:
                guard let t = trip else { return "No directions are on." }
                await MainActor.run { keep(nil) }; return "Directions to **\(t.name)** are off."
            case .left:
                guard let t = trip else { return "No directions are on." }
                if let w = fixes["watch"], w.trip == t.id, w.age < 120, let l = w.left, let s = w.secs { return "**\(mins(s))** to go, \(far(l)). You'll be at \(t.name) by \(clock(s))." }
                return "\(t.name) is **\(mins(t.secs))** from where you started, \(far(t.dist)). Open Comet on the watch to follow it live."
            case .by(let by):
                guard let t = trip else { return "No directions are on." }
                return try await go(Planner.item(t.end, t.name), by, sub: t.sub)
            case .go(let a):
                let k = own(a.to)
                if a.from.isEmpty, let p = named[k], p.count == 2 { return try await go(Planner.item(.init(latitude: p[0], longitude: p[1]), k.prefix(1).uppercased() + k.dropFirst()), a.by) }
                if a.from.isEmpty, ["home", "work", "office"].contains(k) { return "I don't know where **\(k)** is yet. When you are there, say \"save this place as \(k)\"." }
                return await talk(words, sure: true, by: a.by) ?? ""
            case .save(let name):
                guard let h = here(), h.fix.age < 600 else { return "I need your location first. Open Comet on the watch and say it there." }
                var all = named; all[own(name)] = [h.fix.lat, h.fix.lon]
                if let d = try? JSONEncoder().encode(all) { _ = FileManager.default.createFile(atPath: spots, contents: d, attributes: [.posixPermissions: 0o600]) }
                return "Saved. This is **\(own(name))** now, from your \(title(h.who))'s location."
            case .whereIs(let who):
                guard let (w, f) = who.isEmpty ? here().map({ ($0.who, $0.fix) }) : fixes[who].map({ (who, $0) }) else {
                    return who.isEmpty ? "I don't know yet. Open Comet on the watch and allow **location**." : "Your \(title(who)) hasn't sent its location yet."
                }
                let at = await street(f.c), place = at.isEmpty ? "on the island's map" : "near **\(at)**"
                if who.isEmpty { return "You're \(place), from your \(title(w)), \(ago(f.age))." }
                var more = ""; if w != "mac", let m = fixes["mac"] { let d = metres(m.c, f.c); more = d < 60 ? " It's right by this Mac." : " That's \(far(d)) from this Mac." }
                return "Your \(title(w)) is \(place), seen \(ago(f.age)).\(more)"
            }
        } catch { return (error as? Planner.Lost)?.say ?? "I couldn't reach the map. Try again in a moment." }
    }
    private static func clock(_ s: Double) -> String { let f = DateFormatter(); f.locale = Locale(identifier: "en_US"); f.dateFormat = "h:mm a"; return f.string(from: Date().addingTimeInterval(s)) }
    private static func go(_ to: MKMapItem, _ by: By?, sub: String? = nil, from: (CLLocationCoordinate2D, String)? = nil) async throws -> String {
        guard let h = from.map({ (who: $0.1, c: $0.0, age: 0.0) }) ?? here().map({ (who: $0.who, c: $0.fix.c, age: $0.fix.age) }) else { throw Planner.Lost(say: "I don't know where you are yet.") }
        var t = try await Planner.plan(from: h.c, to: to, by: by, sub: sub); t.start = from?.1
        await MainActor.run { keep(t) }
        let at = t.sub.isEmpty || t.name.localizedCaseInsensitiveContains(t.sub) ? "" : " It's on \(t.sub)."
        let first = t.steps.first.map { " First, \($0.t.prefix(1).lowercased() + $0.t.dropFirst())." } ?? ""
        let start = from != nil ? " From \(h.who)." : h.who != "watch" ? " That's from your \(title(h.who)); the watch takes over once Comet is open on it." : h.age > 600 ? " That's from where your watch was \(ago(h.age))." : ""
        return "**\(t.name)** is **\(mins(t.secs))** \(t.by.words), \(far(t.dist)).\(at)\(from == nil ? first : "")\(start)"
    }
}
