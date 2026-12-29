// A way from one place to another, and where somebody is on it. The Mac's Comet (../nav.swift) and the watch (Nav.swift)
// compile this same file: the Mac plans when Charlie asks, the watch follows it with its own GPS and plans again when he strays.
import MapKit

enum By: String, Codable, CaseIterable { case walk, moto, drive   // Apple has no motorcycle routes: the car's way, off expressways and tolls
    var kind: MKDirectionsTransportType { self == .walk ? .walking : .automobile }
    var icon: String { self == .walk ? "figure.walk" : self == .moto ? "motorcycle.fill" : "car.fill" }
    var words: String { self == .walk ? "on foot" : self == .moto ? "by motorcycle" : "by car" }
    var name: String { self == .walk ? "Walking" : self == .moto ? "Motorcycle" : "Car" }
    static var ride: By {   // what he rode last
        get { UserDefaults.standard.string(forKey: "ride").flatMap(By.init) ?? .drive }
        set { if newValue != .walk { UserDefaults.standard.set(newValue.rawValue, forKey: "ride") } }
    }
}

struct Trip: Codable, Equatable {
    struct Step: Codable, Equatable { var t: String, at: Double }   // at: metres from the start where it has to be done
    var id: String, rev = 0
    var name: String, sub = "", by: By
    var to: [Double], pts: [[Double]], steps: [Step]
    var dist: Double, secs: Double, made: Double
    var start: String?       // from a place he named, not from where he is: shown as it is until he gets there
    var end: CLLocationCoordinate2D { .init(latitude: to[0], longitude: to[1]) }
    var line: [CLLocationCoordinate2D] { pts.map { .init(latitude: $0[0], longitude: $0[1]) } }
    var sound: Bool { to.count == 2 && pts.count > 1 && pts.allSatisfy { $0.count == 2 } }
}

struct SavedPlace: Codable, Equatable, Identifiable {
    var id: String
    var name: String
    var sub: String = ""
    var lat: Double
    var lon: Double
    var url: String = ""
    var icon: String = "mappin"
    var c: CLLocationCoordinate2D { .init(latitude: lat, longitude: lon) }
    var symbol: String {
        switch icon {
        case "house": return "house.fill"
        case "building": return "building.2.fill"
        case "bag": return "bag.fill"
        case "fork": return "fork.knife"
        case "heart": return "heart.fill"
        default: return "mappin.circle.fill"
        }
    }
    enum CodingKeys: String, CodingKey { case id, name, sub, lat, lon, url, icon }
    init(id: String, name: String, sub: String = "", lat: Double, lon: Double, url: String = "", icon: String = "mappin") {
        self.id = id; self.name = name; self.sub = sub; self.lat = lat; self.lon = lon; self.url = url; self.icon = icon
    }
    init(from d: Decoder) throws {
        let c = try d.container(keyedBy: CodingKeys.self)
        id = try c.decode(String.self, forKey: .id)
        name = try c.decode(String.self, forKey: .name)
        sub = (try? c.decode(String.self, forKey: .sub)) ?? ""
        lat = try c.decode(Double.self, forKey: .lat)
        lon = try c.decode(Double.self, forKey: .lon)
        url = (try? c.decode(String.self, forKey: .url)) ?? ""
        icon = (try? c.decode(String.self, forKey: .icon)) ?? "mappin"
    }
}

func metres(_ a: CLLocationCoordinate2D, _ b: CLLocationCoordinate2D) -> Double { MKMapPoint(a).distance(to: MKMapPoint(b)) }
func far(_ m: Double) -> String { m >= 9950 ? "\(Int((m / 1000).rounded())) km" : m >= 995 ? String(format: "%.1f km", m / 1000) : "\(max(10, Int((m / 10).rounded()) * 10)) m" }
func mins(_ s: Double) -> String { let m = max(1, Int((s / 60).rounded())); return m < 60 ? "\(m) min" : m % 60 == 0 ? "\(m / 60) hr" : "\(m / 60) hr \(m % 60) min" }

// The arrow for a turn, from Apple's words.
func arrow(_ t: String) -> String {
    let s = t.lowercased(), left = s.contains("left"), right = s.contains("right")
    if s.contains("arrive") || s.contains("destination") { return "flag.fill" }
    if s.contains("u-turn") { return "arrow.uturn.down" }
    if s.contains("roundabout") || s.contains("rotary") { return "arrow.triangle.2.circlepath" }
    guard left != right else { return "arrow.up" }
    if s.contains("slight") || s.contains("keep") || s.contains("bear") || s.contains("exit") || s.contains("ramp") { return left ? "arrow.up.left" : "arrow.up.right" }
    return left ? "arrow.turn.up.left" : "arrow.turn.up.right"
}

// Follows somebody along a trip.
struct Track {
    let trip: Trip
    private let pts: [MKMapPoint], cum: [Double], unit: Double   // unit: map points in a metre here
    private(set) var along = 0.0, off = 0.0, strays = 0, seen = false, joined = false
    private var said: [Int: Int] = [:]   // step: how far its cues are (1 soon, 2 now)
    init(_ t: Trip) {
        trip = t; pts = t.line.map { MKMapPoint($0) }; unit = MKMapPointsPerMeterAtLatitude(t.to[0])
        var c = [0.0]; for i in pts.indices.dropFirst() { c.append(c[i - 1] + pts[i - 1].distance(to: pts[i])) }
        cum = c
    }
    var length: Double { cum.last ?? 0 }
    var left: Double { max(0, length - along) }
    var secs: Double { length > 0 ? trip.secs * left / length : 0 }
    // the next thing to do, and how far it is
    var next: (i: Int, t: String, m: Double)? { trip.steps.firstIndex { $0.at > along + 1 }.map { ($0, trip.steps[$0].t, trip.steps[$0].at - along) } }
    var arrived: Bool { seen && off < 60 && left < (trip.by == .walk ? 18 : 40) }

    private func nearest(_ p: MKMapPoint, _ range: ClosedRange<Double>) -> (along: Double, off: Double) {
        var best = (along: along, off: Double.infinity)
        for i in pts.indices.dropLast() where cum[i + 1] >= range.lowerBound && cum[i] <= range.upperBound {
            let a = pts[i], b = pts[i + 1], dx = b.x - a.x, dy = b.y - a.y, l = dx * dx + dy * dy
            let u = l == 0 ? 0 : min(1, max(0, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l)), ex = p.x - a.x - u * dx, ey = p.y - a.y - u * dy
            let d = (ex * ex + ey * ey).squareRoot() / unit
            if d < best.off { best = (cum[i] + (cum[i + 1] - cum[i]) * u, d) }
        }
        return best
    }
    // near where he was first: a road that passes the same corner twice must not make him jump ahead
    mutating func move(_ c: CLLocationCoordinate2D, acc: Double) {
        let p = MKMapPoint(c), limit = max(trip.by == .walk ? 35 : 50, min(acc, 60) * 1.5)
        var hit = seen ? nearest(p, max(0, along - 40)...(along + (trip.by == .walk ? 250 : 900))) : nearest(p, 0...length)
        if hit.off > limit { let all = nearest(p, 0...length); if all.off < limit { hit = all } }
        off = hit.off; seen = true
        if hit.off <= limit { along = hit.along; strays = 0; joined = true } else if acc < 60 { strays += 1 }
    }
    var lost: Bool { strays >= 3 && (joined || trip.start == nil) }
    // which way the road goes from here, in degrees
    var way: Double {
        func at(_ m: Double) -> MKMapPoint {
            guard let i = cum.firstIndex(where: { $0 >= m }), i > 0 else { return m <= 0 ? pts[0] : pts[pts.count - 1] }
            let u = (m - cum[i - 1]) / max(0.001, cum[i] - cum[i - 1]); return MKMapPoint(x: pts[i - 1].x + (pts[i].x - pts[i - 1].x) * u, y: pts[i - 1].y + (pts[i].y - pts[i - 1].y) * u)
        }
        let a = at(min(along, length - 15)), b = at(min(length, along + 15)); return (atan2(b.x - a.x, a.y - b.y) * 180 / .pi + 360).truncatingRemainder(dividingBy: 360)
    }
    var ahead: [CLLocationCoordinate2D] {   // the part still to go
        guard let i = cum.firstIndex(where: { $0 > along }), i > 0 else { return Array(trip.line.suffix(2)) }
        let u = (along - cum[i - 1]) / max(0.001, cum[i] - cum[i - 1]), a = pts[i - 1], b = pts[i]
        return [MKMapPoint(x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u).coordinate] + trip.line[i...]
    }
    // What to tell him now, each thing once: a word ahead of the turn, and one at it.
    mutating func cue(speed: Double) -> (say: String, now: Bool)? {
        guard seen, strays == 0, let n = next, !arrived else { return nil }
        let v = max(0, speed), here = trip.by == .walk ? 15 : max(35, v * 4), soon = trip.by == .walk ? 50 : max(200, v * 18), was = said[n.i] ?? 0
        if n.m <= here, was < 2 { said[n.i] = 2; return (n.t, true) }
        if n.m <= soon, n.m > here * 1.6, was < 1 { said[n.i] = 1; return ("In \(far(n.m).replacingOccurrences(of: " km", with: " kilometers").replacingOccurrences(of: " m", with: " meters")), \(n.t.prefix(1).lowercased() + n.t.dropFirst())", false) }
        return nil
    }
}

enum Planner {
    private static let kinds: [String: MKPointOfInterestCategory] = ["gas station": .gasStation, "gasoline station": .gasStation, "atm": .atm, "bank": .bank, "hospital": .hospital, "pharmacy": .pharmacy, "botika": .pharmacy,
        "restaurant": .restaurant, "kainan": .restaurant, "cafe": .cafe, "coffee shop": .cafe, "coffee": .cafe, "parking": .parking, "grocery": .foodMarket, "supermarket": .foodMarket, "hotel": .hotel, "police station": .police, "restroom": .restroom, "cr": .restroom, "park": .park, "bakery": .bakery, "gym": .fitnessCenter]
    struct Lost: Error { let say: String }
    static func item(_ c: CLLocationCoordinate2D, _ name: String? = nil) -> MKMapItem { let i = MKMapItem(placemark: MKPlacemark(coordinate: c)); i.name = name; return i }
    // The very name close by; else Apple's best match anywhere, or for a chain or a kind of place ("coffee shop") the closest one.
    static func find(_ q: String, near: CLLocationCoordinate2D) async throws -> MKMapItem {
        func plain(_ t: String) -> String { t.folding(options: [.caseInsensitive, .diacriticInsensitive], locale: nil).split { !$0.isLetter && !$0.isNumber }.joined(separator: " ") }
        let want = plain(q)
        func named(_ i: MKMapItem) -> Bool {   // "Mercury Drug - Ortigas" is a Mercury Drug, "Baguio Country Club" is not Baguio
            let n = i.name ?? ""; return plain(n) == want || n.split(whereSeparator: { "-–,(@".contains($0) }).first.map { plain(String($0)) } == want
        }
        func closest(_ l: [MKMapItem]) -> MKMapItem? { l.min { metres($0.placemark.coordinate, near) < metres($1.placemark.coordinate, near) } }
        func search(_ wide: Double, only: Bool) async throws -> [MKMapItem] {
            let r = MKLocalSearch.Request(); r.naturalLanguageQuery = q
            r.region = MKCoordinateRegion(center: near, latitudinalMeters: wide * 2, longitudinalMeters: wide * 2); if only { r.regionPriority = .required }
            if let k = kinds[want] { r.pointOfInterestFilter = MKPointOfInterestFilter(including: [k]) }
            do { return try await MKLocalSearch(request: r).start().mapItems }
            catch let e as MKError where e.code == .placemarkNotFound { return [] }
            catch let e as MKError where e.code == .loadingThrottled { throw Lost(say: "The map is busy. Try again in a minute.") }
            catch { throw Lost(say: "I couldn't reach the map. Check the internet and try again.") }
        }
        func kind(_ l: [MKMapItem]) -> MKMapItem? {   // nearly everything found is of one kind, and nothing has that name
            if kinds[want] != nil { return closest(l) }
            let kinds = Dictionary(grouping: l.compactMap(\.pointOfInterestCategory)) { $0 }.mapValues(\.count)
            guard l.count >= 4, !l.contains(where: named), let top = kinds.max(by: { $0.value < $1.value }), top.value * 10 >= l.count * 7,
                  !l.prefix(3).contains(where: { i in let n = plain(i.name ?? ""); return want.split(separator: " ").count > 1 && want.split(separator: " ").allSatisfy { n.contains($0) } && top.value < 6 }) else { return nil }
            return closest(l.filter { $0.pointOfInterestCategory == top.key })
        }
        let by = try await search(2_000, only: true)
        if let hit = closest(by.filter(named)) ?? kind(by) { return hit }
        let all = try await search(45_000, only: false)
        if all.filter(named).count >= 4 { return closest((try await search(15_000, only: true)).filter(named)) ?? closest(all.filter(named))! }
        if let hit = kind(all) ?? all.first { return hit }
        throw Lost(say: "I couldn't find **\(q)** on the map.")
    }
    static func plan(from: CLLocationCoordinate2D, to: MKMapItem, by asked: By?, id: String = UUID().uuidString, rev: Int = 0, sub: String? = nil) async throws -> Trip {
        let end = to.placemark.coordinate, by = asked ?? (metres(from, end) < 1500 ? .walk : By.ride)
        let d = MKDirections.Request(); d.source = item(from); d.destination = to; d.transportType = by.kind
        if by == .moto { d.highwayPreference = .avoid; d.tollPreference = .avoid }
        guard let r = try? await MKDirections(request: d).calculate().routes.first, r.polyline.pointCount > 1 else { throw Lost(say: "I found **\(to.name ?? "it")**, but no way there \(by.words).") }
        var c = [CLLocationCoordinate2D](repeating: .init(), count: r.polyline.pointCount); r.polyline.getCoordinates(&c, range: NSRange(location: 0, length: c.count))
        // Apple's words belong to the end of their piece of road
        var at = 0.0; var steps: [Trip.Step] = []
        for s in r.steps { at += s.distance; if at > 2, !s.instructions.isEmpty { steps.append(.init(t: s.instructions, at: at)) } }
        func round6(_ v: Double) -> Double { (v * 1e6).rounded() / 1e6 }
        return Trip(id: id, rev: rev, name: to.name ?? "Your place", sub: sub ?? to.placemark.thoroughfare ?? to.placemark.locality ?? "", by: by, to: [end.latitude, end.longitude],
                    pts: c.map { [round6($0.latitude), round6($0.longitude)] }, steps: steps, dist: r.distance, secs: r.expectedTravelTime, made: Date().timeIntervalSince1970 * 1000)
    }
}
