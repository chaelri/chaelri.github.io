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

    // MARK: saved places (places.json, private, synced sealed as cometPlaces)
    struct PlacesBook: Codable { var v: Double; var items: [SavedPlace] }
    private static var placesCache: (at: Date?, book: PlacesBook) = (nil, PlacesBook(v: 0, items: []))
    private static func loadPlaces() -> PlacesBook {
        let at = (try? FileManager.default.attributesOfItem(atPath: spots))?[.modificationDate] as? Date
        if let at, placesCache.at == at { return placesCache.book }
        guard let d = FileManager.default.contents(atPath: spots) else { placesCache = (nil, PlacesBook(v: 0, items: [])); return placesCache.book }
        if let b = try? JSONDecoder().decode(PlacesBook.self, from: d) {
            placesCache = (at, b); return b
        }
        // migrate legacy [String: [Double]] format if ever present
        if let legacy = try? JSONDecoder().decode([String: [Double]].self, from: d) {
            let items = legacy.compactMap { k, v -> SavedPlace? in
                guard v.count == 2 else { return nil }
                let label = k.prefix(1).uppercased() + k.dropFirst()
                return SavedPlace(id: slug(k), name: label, sub: "", lat: v[0], lon: v[1], url: "", icon: guessIcon(label))
            }.sorted { $0.name < $1.name }
            let b = PlacesBook(v: (at?.timeIntervalSince1970 ?? Date().timeIntervalSince1970) * 1000, items: items)
            placesCache = (at, b); return b
        }
        return placesCache.book
    }
    static var placesV: Double { loadPlaces().v }
    static var places: [SavedPlace] { loadPlaces().items }
    @discardableResult private static func writePlaces(_ items: [SavedPlace]) -> Double {
        let v = (Date().timeIntervalSince1970 * 1000).rounded()
        let b = PlacesBook(v: v, items: items)
        let enc = JSONEncoder(); enc.outputFormatting = [.prettyPrinted]
        if let d = try? enc.encode(b) {
            let tmp = spots + ".new"
            if FileManager.default.createFile(atPath: tmp, contents: d, attributes: [.posixPermissions: 0o600]), rename(tmp, spots) == 0 {
                let at = (try? FileManager.default.attributesOfItem(atPath: spots))?[.modificationDate] as? Date
                placesCache = (at, b)
            }
        }
        DispatchQueue.main.async { app?.live.set("pv", v) }
        return v
    }
    static func slug(_ s: String) -> String {
        let base = Places.plain(s).replacingOccurrences(of: " ", with: "-")
        return base.isEmpty ? String(UUID().uuidString.prefix(8)).lowercased() : base
    }
    static func guessIcon(_ name: String, _ sub: String = "") -> String {
        let t = "\(name) \(sub)".lowercased()
        if ["home", "bahay", "house", "condo", "resid"].contains(where: t.contains) { return "house" }
        if ["office", "work", "tenet", "tower", "hub", "hq"].contains(where: t.contains) { return "building" }
        if ["mall", "sm ", "robinson", "big r", "market", "grocery", "shop", "plaza"].contains(where: t.contains) { return "bag" }
        if ["cafe", "coffee", "resto", "jollibee", "mcdo"].contains(where: t.contains) { return "fork" }
        return "mappin"
    }
    @discardableResult static func upsertPlace(name: String, sub: String = "", lat: Double, lon: Double, url: String = "", icon: String = "", id: String? = nil) -> SavedPlace {
        let clean = name.trimmingCharacters(in: .whitespacesAndNewlines)
        let pid = (id?.isEmpty == false ? id! : slug(clean))
        let ic = icon.isEmpty ? guessIcon(clean, sub) : icon
        let item = SavedPlace(id: pid, name: clean, sub: sub.trimmingCharacters(in: .whitespacesAndNewlines), lat: lat, lon: lon, url: url.trimmingCharacters(in: .whitespacesAndNewlines), icon: ic)
        var list = places
        if let i = list.firstIndex(where: { $0.id == pid || Places.plain($0.name) == Places.plain(clean) }) {
            list[i] = item
        } else {
            list.append(item)
        }
        writePlaces(list)
        return item
    }
    @discardableResult static func removePlace(id: String) -> Bool {
        var list = places
        let before = list.count
        list.removeAll { $0.id == id }
        guard list.count != before else { return false }
        writePlaces(list)
        return true
    }
    // Parses raw "lat, lon", full Google/Apple Maps URLs, or follows redirects on short maps.app.goo.gl links.
    static func resolveMapURL(_ raw: String) async -> (lat: Double, lon: Double, sub: String, url: String)? {
        let s = raw.trimmingCharacters(in: .whitespacesAndNewlines)
        func valid(_ lat: Double, _ lon: Double) -> Bool { lat >= -90 && lat <= 90 && lon >= -180 && lon <= 180 && !(lat == 0 && lon == 0) }
        func capture(_ text: String, _ pat: String) -> [String]? {
            guard let rx = try? NSRegularExpression(pattern: pat), let m = rx.firstMatch(in: text, range: NSRange(text.startIndex..., in: text)) else { return nil }
            return (1..<m.numberOfRanges).compactMap { Range(m.range(at: $0), in: text).map { String(text[$0]) } }
        }
        func coords(in text: String) -> (Double, Double)? {
            for pat in [#"!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)"#, #"[?&](?:q|ll|destination|daddr)=(-?\d+\.\d+)(?:,|%2C)(-?\d+\.\d+)"#, #"@(-?\d+\.\d+),(-?\d+\.\d+)"#, #"center=(-?\d+\.\d+)(?:,|%2C)(-?\d+\.\d+)"#] {
                if let g = capture(text, pat), g.count == 2, let a = Double(g[0]), let b = Double(g[1]), valid(a, b) { return (a, b) }
            }
            return nil
        }
        func placeSub(in urlStr: String) -> String {
            guard let g = capture(urlStr, #"/place/([^/@?]+)"#), let first = g.first else { return "" }
            let dec = first.replacingOccurrences(of: "+", with: " ").removingPercentEncoding ?? first
            if dec.contains("°") || dec.range(of: #"^-?\d+\.\d+"#, options: .regularExpression) != nil { return "" }
            return dec.replacingOccurrences(of: ", Philippines", with: "").trimmingCharacters(in: .whitespacesAndNewlines)
        }
        if let g = capture(s, #"^(-?\d+\.\d+)\s*,\s*(-?\d+\.\d+)$"#), g.count == 2, let a = Double(g[0]), let b = Double(g[1]), valid(a, b) {
            return (a, b, "", "")
        }
        guard let urlStr = capture(s, #"(https?://\S+)"#)?.first, let u = URL(string: urlStr) else { return nil }
        if let (a, b) = coords(in: urlStr) { return (a, b, placeSub(in: urlStr), urlStr) }
        var req = URLRequest(url: u); req.timeoutInterval = 12
        req.setValue("Mozilla/5.0", forHTTPHeaderField: "User-Agent")
        guard let (data, resp) = try? await URLSession.shared.data(for: req) else { return nil }
        let finalStr = resp.url?.absoluteString ?? urlStr
        if let (a, b) = coords(in: finalStr) { return (a, b, placeSub(in: finalStr), urlStr) }
        if let body = String(data: data, encoding: .utf8), let (a, b) = coords(in: body) { return (a, b, placeSub(in: finalStr), urlStr) }
        return nil
    }
    static func saveFromInput(name: String, link: String, lat: Double? = nil, lon: Double? = nil, sub: String = "", icon: String = "") async -> (place: SavedPlace?, say: String) {
        let clean = name.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !clean.isEmpty else { return (nil, "Give this place a name first.") }
        var la = lat, lo = lon, desc = sub.trimmingCharacters(in: .whitespacesAndNewlines), keepUrl = link.trimmingCharacters(in: .whitespacesAndNewlines)
        if la == nil || lo == nil {
            if !keepUrl.isEmpty {
                guard let hit = await resolveMapURL(keepUrl) else { return (nil, "I couldn't read a pin from that map link.") }
                la = hit.lat; lo = hit.lon; keepUrl = hit.url
                if desc.isEmpty { desc = hit.sub }
            } else if let h = here(), h.fix.age < 600 {
                la = h.fix.lat; lo = h.fix.lon
            } else {
                return (nil, "Paste a Google Maps link or share your location first.")
            }
        }
        guard let fLat = la, let fLon = lo else { return (nil, "Missing coordinates for that place.") }
        if desc.isEmpty { desc = await street(.init(latitude: fLat, longitude: fLon)) }
        let saved = upsertPlace(name: clean, sub: desc, lat: fLat, lon: fLon, url: keepUrl, icon: icon)
        return (saved, "Saved **\(saved.name)** to your maps.")
    }
    private static func own(_ q: String) -> String { let k = q.replacingOccurrences(of: "^(?:my|our|the) ", with: "", options: .regularExpression); return ["bahay", "house", "our house", "amin", "bahay namin", "bahay natin"].contains(k) ? "home" : k }
    static func matchSaved(_ raw: String) -> SavedPlace? {
        let list = places; guard !list.isEmpty else { return nil }
        let q = Places.plain(own(raw.lowercased().replacingOccurrences(of: "’", with: "'")))
        guard !q.isEmpty else { return nil }
        if let exact = list.first(where: { Places.plain($0.name) == q || $0.id == q }) { return exact }
        if q == "home" {
            return list.first(where: { Places.plain($0.name).contains("charla") }) ?? list.first(where: { $0.icon == "house" })
        }
        let words = q.split(separator: " ").map(String.init)
        guard q.count >= 4, !words.isEmpty else { return nil }
        let hits = list.filter { p in let hay = " " + Places.plain(p.name + " " + p.sub); return words.allSatisfy { hay.contains(" " + $0) } }
        return hits.count == 1 ? hits[0] : nil
    }
    static func goPlace(id: String, by: By?) async -> String {
        guard let p = places.first(where: { $0.id == id }) ?? matchSaved(id) else { return "I couldn't find that saved place." }
        learn(p.name)
        do { return try await go(Planner.item(p.c, p.name), by, sub: p.sub) }
        catch { return (error as? Planner.Lost)?.say ?? "I couldn't reach the map. Try again in a moment." }
    }
    // Might these words be about a place, without being one of the plain orders above? Claude decides; this only says when to ask it.
    static func maybe(_ t: String) -> Bool {
        let w = t.split(separator: " ").count; guard w > (Finder.shared.asked ? 0 : 1), w <= 22 else { return false }
        if t.range(of: #"\b(directions?|direksyon|navigat\w*|papunta\w*|pumunta|makapunta|ihatid|way to|location (to|of|ng)|punta (tayo|ako)|nearest|pinakamalapit)\b"#, options: [.regularExpression, .caseInsensitive]) != nil { return true }
        return Date().timeIntervalSince(Finder.shared.talkedAt) < 180   // he may be correcting the last one
    }
    // His words to one place and the way there. nil: it was not about a place.
    static func talk(_ words: String, sure: Bool, by: By? = nil) async -> String? {
        guard let h = here() else { return sure ? "I don't know where you are yet. Open Comet on the watch and allow **location**, then ask me again." : nil }
        switch await Finder.shared.find(words, me: h.fix.c, street: await street(h.fix.c), trip: trip, saved: places, sure: sure) {
        case .notMap: return sure ? "Which place do you want to go to?" : nil
        case .say(let t): return t
        case .go(let to, let how, let from):
            learn(to.name)
            do { return try await go(Planner.item(to.c, to.name), how ?? by, sub: to.about, from: from.map { ($0.c, $0.name) }) }
            catch { return (error as? Planner.Lost)?.say ?? "I couldn't reach the map. Try again in a moment." }
        }
    }
    // names for the ear: saved places + where he went lately. Only used for recordings from the watch and the phone.
    private static func learn(_ n: String) { prefs.set(Array(([n] + (prefs.stringArray(forKey: "wentTo") ?? []).filter { $0 != n }).prefix(10)), forKey: "wentTo") }
    static var names: [String] {
        var seen = Set<String>()
        return (places.map(\.name) + (prefs.stringArray(forKey: "wentTo") ?? [])).filter { seen.insert($0).inserted }
    }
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
                if a.from.isEmpty, let p = matchSaved(a.to) {
                    learn(p.name)
                    return try await go(Planner.item(p.c, p.name), a.by, sub: p.sub)
                }
                let k = own(a.to)
                if a.from.isEmpty, ["home", "work", "office"].contains(k), places.isEmpty { return "I don't know where **\(k)** is yet. When you are there, say \"save this place as \(k)\"." }
                return await talk(words, sure: true, by: a.by) ?? ""
            case .save(let name):
                guard let h = here(), h.fix.age < 600 else { return "I need your location first. Open Comet on the watch and say it there." }
                let label = own(name).prefix(1).uppercased() + own(name).dropFirst()
                let desc = await street(h.fix.c)
                let saved = upsertPlace(name: String(label), sub: desc, lat: h.fix.lat, lon: h.fix.lon)
                return "Saved. This is **\(saved.name)** now, from your \(title(h.who))'s location."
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
