// Directions on the wrist. The Mac plans the way (../nav.swift) and it lands here; from then on the watch follows it with its own
// GPS: the map turns with the road, a tap and a word at every turn, and a new way when he strays. "Where to?" works without the Mac.
// It also tells the island where the watch is, sealed like everything else.
import SwiftUI
import MapKit
import WatchKit
import UserNotifications

@MainActor final class Guide: NSObject, ObservableObject, CLLocationManagerDelegate {
    @Published var trip: Trip? { didSet { track = trip.map(Track.init) } }
    @Published var track: Track?
    @Published var me: CLLocation?
    @Published var compass = -1.0
    @Published var full = false            // the map fills the watch
    @Published var there = false           // arrived
    @Published var finding = ""
    @Published var trouble = ""
    @Published var denied = false
    var askMac: (String) -> Bool = { _ in false }   // true: the Mac has it, and thinks better about places
    var askMacPlace: (SavedPlace, By?) -> Bool = { _, _ in false }
    var send: ([String: Any]) -> Void = { _ in }, say: (String) -> Void = { _ in }
    private let gps = CLLocationManager()
    private var sentAt = Date.distantPast, sentFrom: CLLocation?, plannedAt = Date.distantPast, on = false, rerouting = false, ending: Task<Void, Never>?
    private(set) var over = UserDefaults.standard.string(forKey: "tripOver") ?? ""   // finished here; the Mac may not know yet

    override init() { super.init(); gps.delegate = self; gps.activityType = .fitness }

    // in front, or on the way somewhere: follow. Otherwise the GPS is off.
    func wake(_ front: Bool) {
        on = front
        guard front || trip != nil else { gps.stopUpdatingLocation(); gps.stopUpdatingHeading(); return }
        if gps.authorizationStatus == .notDetermined { if front { gps.requestWhenInUseAuthorization() }; return }
        denied = [.denied, .restricted].contains(gps.authorizationStatus)
        guard !denied else { return }
        gps.desiredAccuracy = trip == nil ? kCLLocationAccuracyNearestTenMeters : kCLLocationAccuracyBest
        gps.distanceFilter = trip == nil ? 5 : kCLDistanceFilterNone
        gps.allowsBackgroundLocationUpdates = trip != nil
        gps.startUpdatingLocation(); if trip != nil { gps.startUpdatingHeading() } else { gps.stopUpdatingHeading() }
    }
    nonisolated func locationManagerDidChangeAuthorization(_ m: CLLocationManager) { Task { @MainActor in self.wake(self.on) } }
    nonisolated func locationManager(_ m: CLLocationManager, didFailWithError e: Error) {}
    nonisolated func locationManager(_ m: CLLocationManager, didUpdateHeading h: CLHeading) { let v = h.trueHeading >= 0 ? h.trueHeading : h.magneticHeading; Task { @MainActor in if abs(self.compass - v) > 4 { self.compass = v } } }
    nonisolated func locationManager(_ m: CLLocationManager, didUpdateLocations l: [CLLocation]) { guard let x = l.last else { return }; Task { @MainActor in self.moved(x) } }

    private func moved(_ l: CLLocation) {
        guard l.horizontalAccuracy >= 0, l.horizontalAccuracy < 200, abs(l.timestamp.timeIntervalSinceNow) < 30 else { return }
        me = l
        if let t = trip, !there, track != nil {
            track!.move(l.coordinate, acc: l.horizontalAccuracy)
            if track!.arrived { arrive(t) } else if track!.lost { again() } else if let c = track!.cue(speed: l.speed) { tell(c.say, c.now) }
        }
        tellMac(l)
    }
    // the next turn: a tap on the wrist and his voice; with the wrist down, a notification (it taps too)
    private func tell(_ t: String, _ now: Bool) {
        if WKApplication.shared().applicationState == .active { WKInterfaceDevice.current().play(now ? (t.lowercased().contains("left") ? .directionDown : .directionUp) : .click); return say(t) }
        let c = UNMutableNotificationContent(); c.title = t; if let n = track?.left { c.body = "\(far(n)) to \(trip?.name ?? "go")" }; c.sound = .default; c.interruptionLevel = .timeSensitive
        UNUserNotificationCenter.current().add(UNNotificationRequest(identifier: "turn", content: c, trigger: nil))
        say(t)
    }
    private func arrive(_ t: Trip) {
        there = true; tell("You're here. \(t.name).", true); WKInterfaceDevice.current().play(.success)
        ending = Task { try? await Task.sleep(for: .seconds(90)); if !Task.isCancelled { self.end() } }
    }

    // MARK: a trip begins, changes, ends
    func take(_ t: Trip?) {   // from the Mac
        guard let t, t.sound else { if trip != nil { quit() }; return }
        guard t.id != over, Date().timeIntervalSince1970 - t.made / 1000 < 6 * 3600 else { return }
        if let now = trip, now.id == t.id, now.rev >= t.rev { return }
        begin(t)
    }
    private func begin(_ t: Trip) {
        let new = trip?.id != t.id
        ending?.cancel(); there = false; finding = ""; trouble = ""; trip = t; plannedAt = Date()
        if new { full = true; WKInterfaceDevice.current().play(.start); if UserDefaults.standard.integer(forKey: "demo") == 0 { UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .sound]) { _, _ in } } }
        wake(on)
        if let l = me { track?.move(l.coordinate, acc: l.horizontalAccuracy) }
    }
    private func quit() { ending?.cancel(); trip = nil; there = false; full = false; UNUserNotificationCenter.current().removeDeliveredNotifications(withIdentifiers: ["turn"]); wake(on) }
    func end() { guard let t = trip else { return }; over = t.id; UserDefaults.standard.set(over, forKey: "tripOver"); WKInterfaceDevice.current().play(.stop); quit(); send(["do": "tripEnd", "id": t.id]) }

    // he strayed: a new way from here, planned on the watch itself
    private func again() {
        guard let t = trip, let l = me, !rerouting, Date().timeIntervalSince(plannedAt) > 15 else { return }
        rerouting = true; plannedAt = Date()
        Task {
            defer { rerouting = false }
            guard var n = try? await Planner.plan(from: l.coordinate, to: Planner.item(t.end, t.name), by: t.by, id: t.id, rev: t.rev + 1, sub: t.sub), trip?.id == t.id else { return }
            n.made = max(n.made, t.made + 1); tell("New way.", false)
            begin(n); up(n)
        }
    }
    @Published var switching = false
    // on foot, motorcycle or car, in the middle of a trip: a new way from here (from the start he named, if he is not on it yet)
    func change(_ by: By) {
        By.ride = by
        guard let t = trip, by != t.by, !switching else { return }
        let start = t.start != nil && track?.joined != true ? t.line.first : nil
        guard let from = start ?? me?.coordinate else { return }
        switching = true; plannedAt = Date()
        Task {
            defer { switching = false }
            guard var n = try? await Planner.plan(from: from, to: Planner.item(t.end, t.name), by: by, id: t.id, rev: t.rev + 1, sub: t.sub), trip?.id == t.id else { return WKInterfaceDevice.current().play(.failure) }
            n.made = max(n.made, t.made + 1); if start != nil { n.start = t.start }
            WKInterfaceDevice.current().play(.success); begin(n); up(n)
        }
    }
    // One-tap saved place: plan directly on the watch to the exact pinned coordinates (instant, works without the Mac).
    // Falls back to the Mac if watch GPS does not have a fix yet.
    func go(_ place: SavedPlace, _ by: By? = nil) {
        if let l = me {
            finding = place.name; trouble = ""
            WKInterfaceDevice.current().play(.click)
            Task {
                do {
                    let t = try await Planner.plan(from: l.coordinate, to: Planner.item(place.c, place.name), by: by, sub: place.sub)
                    begin(t); up(t)
                } catch {
                    finding = ""
                    trouble = ((error as? Planner.Lost)?.say ?? "I couldn't reach the map.").replacingOccurrences(of: "**", with: "")
                    WKInterfaceDevice.current().play(.failure)
                }
            }
            return
        }
        if askMacPlace(place, by) { return }
        trouble = denied ? "Location is off for Comet. Turn it on in the watch's Settings." : "Still finding where you are. Try again in a moment."
        WKInterfaceDevice.current().play(.failure)
    }
    // "Where to?" on the watch: found and planned here
    func go(_ q: String, _ by: By? = nil) {
        if askMac("directions to \(q)" + (by.map { " \($0.words)" } ?? "")) { return }
        guard let l = me else { trouble = denied ? "Location is off for Comet. Turn it on in the watch's Settings." : "Still finding where you are. Try again in a moment."; return }
        finding = q; trouble = ""
        Task {
            do { let t = try await Planner.plan(from: l.coordinate, to: try await Planner.find(q, near: l.coordinate), by: by); begin(t); up(t)
                var r = recent.filter { $0 != t.name }; r.insert(t.name, at: 0); UserDefaults.standard.set(Array(r.prefix(6)), forKey: "went")
            } catch { finding = ""; trouble = ((error as? Planner.Lost)?.say ?? "I couldn't reach the map.").replacingOccurrences(of: "**", with: ""); WKInterfaceDevice.current().play(.failure) }
        }
    }
    var recent: [String] { UserDefaults.standard.stringArray(forKey: "went") ?? [] }
    private func up(_ t: Trip) { if let d = try? JSONEncoder().encode(t), let s = String(data: d, encoding: .utf8) { send(["do": "trip", "trip": s]) } }

    // MARK: where the watch is, for the island
    var fix: [String: Any]? {
        guard let l = me, abs(l.timestamp.timeIntervalSinceNow) < 600 else { return nil }
        var o: [String: Any] = ["who": "watch", "lat": l.coordinate.latitude, "lon": l.coordinate.longitude, "acc": l.horizontalAccuracy, "at": l.timestamp.timeIntervalSince1970 * 1000, "spd": max(0, l.speed)]
        if compass >= 0, trip != nil { o["hdg"] = compass } else if l.course >= 0 { o["hdg"] = l.course }
        if let t = trip, let k = track, k.joined { o["trip"] = t.id; o["left"] = k.left; o["secs"] = k.secs
            if let n = k.next { o["turn"] = n.t; o["turnM"] = n.m; o["icon"] = arrow(n.t) } }
        return o
    }
    private func tellMac(_ l: CLLocation) {
        let gone = sentFrom.map { l.distance(from: $0) } ?? .infinity, s = Date().timeIntervalSince(sentAt)
        guard s > (trip == nil ? 8 : 4), gone > max(4, min(l.horizontalAccuracy / 2, 15)) || s > 60, let f = fix else { return }
        sentAt = Date(); sentFrom = l; send(["do": "loc", "loc": f])
    }

    // `-demo 4` at launch: a way to look at, without a Mac. `-demo 5`: the small one.
    func sample(full f: Bool) {
        let a = CLLocationCoordinate2D(latitude: 14.5869, longitude: 121.0614)
        Task { if let t = try? await Planner.plan(from: a, to: Planner.item(.init(latitude: 14.5845179, longitude: 121.0570407), "SM Megamall"), by: .walk) { begin(t); full = f } }
    }
}

// MARK: - The map

private let road = color(hex(0x6FA8FF)), glass = Color(white: 0.09).opacity(0.97)

// Him on the map: a white-rimmed dot with a cone for the way the watch points.
private struct Me: View {
    var turn: Double?
    var body: some View {
        ZStack {
            if let turn {
                Path { p in p.move(to: .init(x: 26, y: 26)); p.addArc(center: .init(x: 26, y: 26), radius: 25, startAngle: .degrees(-122), endAngle: .degrees(-58), clockwise: false); p.closeSubpath() }
                    .fill(RadialGradient(colors: [.white.opacity(0.75), .white.opacity(0)], center: .center, startRadius: 6, endRadius: 25)).rotationEffect(.degrees(turn))
            }
            Circle().fill(.white).frame(width: 20, height: 20); Circle().fill(color(agy[0])).frame(width: 14, height: 14)
        }.frame(width: 52, height: 52)
    }
}
struct WayMap: View {
    @ObservedObject var guide: Guide
    var small = false
    var zoom = 0.0, turn = 0.0       // his own: steps closer (crown), degrees turned (finger)
    var whole = false                // the whole way at once
    @State private var cam: MapCameraPosition = .automatic
    @State private var heading = 0.0

    private func look(_ slow: Bool = true) {
        guard let t = guide.trip, let k = guide.track else { return }
        guard !whole, let me = guide.me, k.seen, k.off < 400 else { heading = 0; let box = MKPolyline(coordinates: t.line, count: t.pts.count).boundingMapRect, pad = max(900, max(box.width, box.height) * 0.3)
            return cam = .rect(box.insetBy(dx: -pad, dy: -pad * (small ? 1 : 2))) }   // room for the panels over it
        // closer when a turn is near
        let near = (k.next?.m ?? 500) < (t.by == .walk ? 60 : 250), d = (t.by == .walk ? (near ? 260.0 : 420) : (near ? 600 : 1300)) / pow(2, zoom)
        heading = k.way + turn
        // a little under the middle of what the panels leave free
        let up = small ? 0 : d * 0.03, r = heading * .pi / 180, c = me.coordinate
        let mid = CLLocationCoordinate2D(latitude: c.latitude + up * cos(r) / 111_320, longitude: c.longitude + up * sin(r) / (111_320 * cos(c.latitude * .pi / 180)))
        withAnimation(slow ? .easeInOut(duration: 0.9) : nil) { cam = .camera(MapCamera(centerCoordinate: mid, distance: small ? d * 0.8 : d, heading: heading, pitch: 0)) }
    }
    var body: some View {
        Map(position: $cam, interactionModes: []) {
            if let t = guide.trip, let k = guide.track {
                MapPolyline(coordinates: k.ahead).stroke(road, style: StrokeStyle(lineWidth: small ? 6 : 8, lineCap: .round, lineJoin: .round))
                Annotation("", coordinate: t.end, anchor: .bottom) { Image(systemName: "mappin.circle.fill").font(.system(size: small ? 20 : 28, weight: .bold)).foregroundStyle(.white, color(agy[1])) }
            }
            if let m = guide.me { Annotation("", coordinate: m.coordinate) { Me(turn: guide.compass >= 0 ? guide.compass - heading : nil).scaleEffect(small ? 0.8 : 1) } }
        }
        .mapStyle(.standard(elevation: .flat, emphasis: .muted, pointsOfInterest: .excludingAll))
        .mapControlVisibility(.hidden)
        .onAppear { look() }
        .onChange(of: guide.me) { look() }
        .onChange(of: guide.trip) { look() }
        .onChange(of: whole) { look() }
        .onChange(of: zoom) { look(false) }
        .onChange(of: turn) { look(false) }
    }
}

private struct Turn: View {   // "↰ 120 m" and what to do there
    @ObservedObject var guide: Guide
    var big: Bool
    var body: some View {
        let n = guide.track?.next, say = guide.there ? "You're here" : n?.t ?? "Follow the line"
        VStack(alignment: .leading, spacing: 2) {
            HStack(spacing: 8) {
                Image(systemName: guide.there ? "flag.fill" : arrow(say)).font(.system(size: big ? 22 : 18, weight: .heavy))
                if !guide.there, let m = n?.m { Text(far(m)).font(.system(size: big ? 24 : 18, weight: .bold, design: .rounded)).monospacedDigit().contentTransition(.numericText()) }
            }.foregroundStyle(.white)
            Text(guide.there ? guide.trip?.name ?? "" : say).font(.system(size: 15, weight: .semibold, design: .rounded)).foregroundStyle(.white.opacity(0.88)).lineLimit(2).minimumScaleFactor(0.85)
        }.accessibilityElement(children: .combine)
    }
}
private func when(_ s: Double) -> String { Date().addingTimeInterval(s).formatted(date: .omitted, time: .shortened) }

// Under Comet: the next turn and a small live map. A tap opens the whole thing.
struct SmallWay: View {
    @ObservedObject var guide: Guide
    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            WayMap(guide: guide, small: true).frame(height: 92).allowsHitTesting(false)
            VStack(alignment: .leading, spacing: 8) {
                Turn(guide: guide, big: false)
                HStack {
                    Text("\(mins(guide.track?.secs ?? 0)) · \(far(guide.track?.left ?? 0))").font(.system(size: 13, weight: .semibold, design: .rounded)).monospacedDigit().foregroundStyle(.white.opacity(0.7))
                    Spacer(minLength: 4)
                    Button { withAnimation { guide.end() } } label: {
                        Text("End").font(.system(size: 13, weight: .bold, design: .rounded)).foregroundStyle(color(hex(0xFFA8A1))).padding(.horizontal, 14).frame(height: 30)
                            .background(color(hex(0xFF6B5E), 0.24), in: Capsule()).padding(.vertical, 7).contentShape(Rectangle())
                    }.buttonStyle(.plain).padding(.vertical, -7)
                }
            }.padding(.horizontal, 14).padding(.vertical, 10)
        }
        .background(.white.opacity(0.1)).clipShape(RoundedRectangle(cornerRadius: 24, style: .continuous))
        .contentShape(Rectangle()).onTapGesture { withAnimation(.spring(response: 0.36, dampingFraction: 0.85)) { guide.full = true } }
    }
}

// The whole watch: road ahead, next turn on top, Comet at the bottom to talk to.
struct BigWay<Buddy: View>: View {
    @ObservedObject var guide: Guide
    var words: String                    // what Comet is doing or just said
    var passing: Bool                    // an answer: read, then out of the way of the road
    @ViewBuilder var buddy: Buddy
    @State private var zoom = UserDefaults.standard.double(forKey: "zoom")   // `-zoom 1 -turn 90`, to look at them
    @State private var turn = UserDefaults.standard.double(forKey: "turn")
    @State private var whole = UserDefaults.standard.bool(forKey: "whole")
    @State private var last: Double?
    @State private var picking = UserDefaults.standard.bool(forKey: "pick")
    @FocusState private var crown: Bool
    @State private var shown = true
    private var free: Bool { abs(zoom) > 0.05 || abs(turn) > 1 || whole }
    private func home() { zoom = 0; turn = 0; whole = false }
    private func round(_ icon: String, _ name: String, on: Bool = false, _ go: @escaping () -> Void) -> some View {
        Button(action: go) {
            Image(systemName: icon).font(.system(size: 15, weight: .bold)).foregroundStyle(on ? .black : .white).frame(width: 36, height: 36)
                .background(on ? road : glass, in: Circle()).frame(width: 40, height: 40).contentShape(Rectangle())
        }.buttonStyle(.plain).accessibilityLabel(name)
    }
    var body: some View {
        ZStack {
            // the crown zooms, a finger circling the map turns it
            GeometryReader { g in
                WayMap(guide: guide, zoom: zoom, turn: turn, whole: whole).contentShape(Rectangle())
                    .gesture(DragGesture(minimumDistance: 4).onChanged { v in
                        let a = atan2(v.location.y - g.size.height / 2, v.location.x - g.size.width / 2) * 180 / .pi
                        if let l = last { var d = a - l; if d > 180 { d -= 360 }; if d < -180 { d += 360 }; whole = false; turn = (turn - d).truncatingRemainder(dividingBy: 360) }
                        last = a
                    }.onEnded { _ in last = nil })
            }
            .focusable().focused($crown)
            .digitalCrownRotation($zoom, from: -4, through: 2, by: 0.05, sensitivity: .low, isContinuous: false, isHapticFeedbackEnabled: true)
            .onChange(of: zoom) { whole = false }
            .ignoresSafeArea()
            VStack(spacing: 0) {
                Turn(guide: guide, big: true).frame(maxWidth: .infinity, alignment: .leading)
                    .padding(.leading, 22).padding(.trailing, 14).padding(.top, 14).padding(.bottom, 8)
                    .background(UnevenRoundedRectangle(bottomLeadingRadius: 24, bottomTrailingRadius: 24, style: .continuous).fill(glass))
                Spacer(minLength: 0)
                HStack(spacing: 0) {
                    if picking {   // how he is going
                        Spacer(minLength: 0)
                        ForEach(By.allCases, id: \.self) { b in round(b.icon, b.name, on: guide.trip?.by == b) { guide.change(b); withAnimation { picking = false } } }
                        Spacer(minLength: 0)
                    } else {
                        round(guide.switching ? "ellipsis" : guide.trip?.by.icon ?? "figure.walk", "Change how you're going") { withAnimation { picking = true } }
                        Spacer(minLength: 0)
                        // a pinch of the hand that wears the watch (Double Tap) does the same
                        round("point.topleft.down.to.point.bottomright.curvepath", whole ? "Back to me" : "Show the whole way", on: whole) { if whole { home() } else { whole = true } }
                            .handGestureShortcut(.primaryAction)
                    }
                }.padding(.horizontal, 8).padding(.bottom, 2)
                if !words.isEmpty, shown {
                    Text(words).font(.system(size: 13, weight: .medium, design: .rounded)).foregroundStyle(.white).lineLimit(3).frame(maxWidth: .infinity, alignment: .leading)
                        .padding(.horizontal, 12).padding(.vertical, 8).background(glass, in: RoundedRectangle(cornerRadius: 16, style: .continuous)).padding(.horizontal, 10).padding(.bottom, 4)
                        .transition(.opacity)
                }
                HStack(spacing: 4) {
                    Button { withAnimation(.spring(response: 0.36, dampingFraction: 0.85)) { if free { home() } else { guide.full = false } } } label: {
                        Image(systemName: free ? "location.fill" : "chevron.down").font(.system(size: 14, weight: .bold)).foregroundStyle(.white)
                            .frame(width: 36, height: 36).background(.white.opacity(0.16), in: Circle()).frame(width: 44, height: 48).contentShape(Rectangle())
                    }.buttonStyle(.plain).accessibilityLabel(free ? "Back to me" : "Make the map small")
                    VStack(spacing: 0) {
                        Text(mins(guide.track?.secs ?? 0)).font(.system(size: 17, weight: .bold, design: .rounded)).foregroundStyle(.white)
                        Text("\(far(guide.track?.left ?? 0)) · \(when(guide.track?.secs ?? 0))").font(.system(size: 12, weight: .medium, design: .rounded)).foregroundStyle(.white.opacity(0.7)).lineLimit(1).minimumScaleFactor(0.8)
                    }.monospacedDigit().frame(maxWidth: .infinity)
                    buddy.frame(width: 48, height: 48)
                }
                .padding(.horizontal, 12).padding(.top, 2).padding(.bottom, 6)
                .background(UnevenRoundedRectangle(topLeadingRadius: 24, topTrailingRadius: 24, style: .continuous).fill(glass))
            }.ignoresSafeArea()
        }
        .onAppear { crown = true }
        .task(id: picking) { if picking, !UserDefaults.standard.bool(forKey: "pick") { try? await Task.sleep(for: .seconds(6)); if !Task.isCancelled { withAnimation { picking = false } } } }
        .task(id: words) { shown = true; if passing { try? await Task.sleep(for: .seconds(7)); if !Task.isCancelled { withAnimation { shown = false } } } }
    }
}

private func pinTint(_ icon: String) -> Color {
    switch icon {
    case "house": return color(agy[2])
    case "building": return road
    case "bag": return color(hex(0xFF7D6B))
    case "fork": return color(agy[3])
    default: return .white
    }
}

// Saved maps + "Where to?": one tap routes straight from watch GPS, no Mac needed.
struct WhereTo: View {
    @ObservedObject var guide: Guide
    var places: [SavedPlace] = []
    @Environment(\.dismiss) private var close
    @AppStorage("goBy") private var by = "auto"
    private var way: By? { By(rawValue: by) }
    private func modeBtn(_ tag: String, _ text: String?, _ icon: String?, _ name: String) -> some View {
        let on = by == tag
        return Button { by = tag; WKInterfaceDevice.current().play(.click) } label: {
            Group {
                if let icon { Image(systemName: icon).font(.system(size: 13, weight: .bold)) }
                else if let text { Text(text).font(.system(size: 12, weight: .bold, design: .rounded)) }
            }
            .foregroundStyle(on ? .black : .white.opacity(0.85))
            .frame(maxWidth: .infinity).frame(height: 32)
            .background(on ? road : .white.opacity(0.14), in: Capsule())
            .contentShape(Capsule())
        }.buttonStyle(.plain).accessibilityLabel(name)
    }
    var body: some View {
        let savedNames = Set(places.map { $0.name.lowercased() })
        let recents = guide.recent.filter { !savedNames.contains($0.lowercased()) }
        List {
            HStack(spacing: 4) {
                modeBtn("auto", "Auto", nil, "Best way")
                modeBtn("walk", nil, "figure.walk", "Walking")
                modeBtn("moto", nil, "motorcycle.fill", "Motorcycle")
                modeBtn("drive", nil, "car.fill", "Car")
            }
            .listRowInsets(EdgeInsets(top: 0, leading: 0, bottom: 0, trailing: 0))
            .listRowBackground(Color.clear)
            if !guide.finding.isEmpty {
                HStack(spacing: 8) {
                    ProgressView().controlSize(.mini)
                    Text("Routing to \(guide.finding)…").font(.system(size: 13, weight: .semibold, design: .rounded)).foregroundStyle(.white.opacity(0.88)).lineLimit(1)
                }.listRowBackground(Color.clear)
            }
            if !guide.trouble.isEmpty { Text(guide.trouble).font(.system(size: 13, weight: .medium, design: .rounded)).foregroundStyle(color(hex(0xFFA8A1))).listRowBackground(Color.clear) }
            if !places.isEmpty {
                Section("Saved") {
                    ForEach(places) { p in
                        let tint = pinTint(p.icon)
                        let dist = guide.me.map { far(metres($0.coordinate, p.c)) }
                        let detail = [dist, p.sub.isEmpty ? nil : p.sub].compactMap { $0 }.joined(separator: " · ")
                        Button {
                            guide.go(p, way)
                            if guide.finding.isEmpty, guide.trouble.isEmpty { close() }
                        } label: {
                            HStack(spacing: 8) {
                                Image(systemName: p.symbol).font(.system(size: 12, weight: .bold)).foregroundStyle(tint)
                                    .frame(width: 24, height: 24).background(tint.opacity(0.2), in: Circle())
                                VStack(alignment: .leading, spacing: 1) {
                                    Text(p.name).font(.system(size: 14, weight: .semibold, design: .rounded)).foregroundStyle(.white).lineLimit(1)
                                    if !detail.isEmpty {
                                        Text(detail).font(.system(size: 11, weight: .medium, design: .rounded)).foregroundStyle(.white.opacity(0.6)).lineLimit(1)
                                    }
                                }
                                Spacer(minLength: 0)
                            }
                        }
                        .disabled(!guide.finding.isEmpty)
                    }
                }
            }
            Section(places.isEmpty ? "" : "Search") {
                TextFieldLink(prompt: Text("Where to?")) {
                    Label("Where to?", systemImage: "magnifyingglass").font(.system(size: 15, weight: .bold, design: .rounded))
                } onSubmit: { t in let q = t.trimmingCharacters(in: .whitespacesAndNewlines); if !q.isEmpty { guide.go(q, way); if guide.finding.isEmpty, guide.trouble.isEmpty { close() } } }
                ForEach(recents, id: \.self) { p in Button { guide.go(p, way); if guide.finding.isEmpty, guide.trouble.isEmpty { close() } } label: { Label(p, systemImage: "clock").font(.system(size: 14, weight: .semibold, design: .rounded)).lineLimit(1) } }
            }
        }
        .navigationTitle("Maps")
        .onChange(of: guide.trip?.id) { if guide.trip != nil { close() } }
    }
}
