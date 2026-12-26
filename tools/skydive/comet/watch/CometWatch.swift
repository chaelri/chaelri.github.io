// Comet on the wrist: the same Comet as the Mac's, live. Speak to it, watch it work, hear the answer.
// The look is a line-for-line port of ../ui.html (the watch has no web view): change that, change this.
// Same sealed relay as the phone's Comet. Pairing is the Island link (…#c=…&k=…), given as pair.txt
// inside the app at build time; never in the repo. Without it the app runs as a demo.
import SwiftUI
import CryptoKit
import AVFoundation
import WatchKit

enum Mood: String { case idle, listen, think, work, say, stop }

struct Moment: Equatable {
    var closed = ""
    var id = "", q = "", answer = "", now = "", ear = "", seen = "", st = ""
    var steps: [String] = []
    var busy = false
    var t0 = 0.0
}

@MainActor final class Comet: NSObject, ObservableObject, AVSpeechSynthesizerDelegate, AVAudioPlayerDelegate, WKExtendedRuntimeSessionDelegate {
    @Published var scene = Moment()
    @Published var pending = ""          // asked here, the Mac has not shown it yet
    @Published var dismissed = ""        // the answer that was closed with the x
    @Published var speaking = false
    @Published var offline = false
    @Published var voiceOn = UserDefaults.standard.object(forKey: "voice") as? Bool ?? true
    @Published var hearing = false       // the watch's mic is on
    var loudness: Double { guard let r = recorder else { return -1 }; r.updateMeters(); return min(1, max(0, (Double(r.averagePower(forChannel: 0)) + 50) / 40)) }
    private var recorder: AVAudioRecorder?, ears: Task<Void, Never>?
    private let clip = FileManager.default.temporaryDirectory.appendingPathComponent("ask.m4a")
    private let db = "https://island-remote-5e1662-default-rtdb.asia-southeast1.firebasedatabase.app"
    private var channel = "", key: SymmetricKey?, cid = "", askedAt = Date(), oldID = ""
    private var poll: Task<Void, Never>?, pretend: Task<Void, Never>?
    private let voice = AVSpeechSynthesizer()
    private var player: AVAudioPlayer?, speech: Task<Void, Never>?
    private let voices = ["en-US-BrianNeural", "en-US-AndrewNeural", "en-US-ChristopherNeural"]   // the Mac's Microsoft voices
    private var first = true, watching = Set<String>()
    private var ended = 0.0, spokeAt = Date()   // when the Mac finished the answer; when this one started talking

    var paired: Bool { key != nil }

    // Keeps the app running with the wrist down while there is something going on, and a while after to read it.
    private var session: WKExtendedRuntimeSession?, needed = Date.distantPast
    func keep() {
        if hearing || speaking || scene.busy || !pending.isEmpty {
            needed = Date()
            if session == nil, WKApplication.shared().applicationState == .active {
                let s = WKExtendedRuntimeSession(); s.delegate = self; s.start(); session = s
            }
        } else if session != nil, Date().timeIntervalSince(needed) > 90 { session?.invalidate(); session = nil }
    }
    var kept: Bool { session != nil }
    nonisolated func extendedRuntimeSessionDidStart(_ s: WKExtendedRuntimeSession) {}
    nonisolated func extendedRuntimeSessionWillExpire(_ s: WKExtendedRuntimeSession) {}
    nonisolated func extendedRuntimeSession(_ s: WKExtendedRuntimeSession, didInvalidateWith reason: WKExtendedRuntimeSessionInvalidationReason, error: Error?) {
        let gone = ObjectIdentifier(s)
        Task { @MainActor in if let now = self.session, ObjectIdentifier(now) == gone { self.session = nil } }
    }
    var mood: Mood {
        if let p = UserDefaults.standard.string(forKey: "pose"), let m = Mood(rawValue: p) { return m }   // `-pose listen` at launch, to look at one
        if hearing { return .listen }
        if speaking { return .say }
        if !pending.isEmpty { return .think }
        if let m = Mood(rawValue: scene.st) { return m }
        if !scene.ear.isEmpty { return .listen }
        return scene.busy && scene.st.isEmpty ? .think : .idle
    }
    var answered: Bool { pending.isEmpty && !scene.busy && !scene.answer.isEmpty && dismissed != scene.id && (scene.closed != scene.id || speaking) }   // gone from the Mac, gone here (once read out)
    // Ducked behind the bottom edge, as on the Mac when there is nothing going on.
    var resting: Bool {
        if let p = UserDefaults.standard.string(forKey: "pose") { return p == "rest" }
        return scene.st == "rest" && !scene.busy && !answered && pending.isEmpty && !speaking
    }

    override init() {
        super.init()
        voice.delegate = self
        guard let file = Bundle.main.url(forResource: "pair", withExtension: "txt"),
              let link = try? String(contentsOf: file, encoding: .utf8),
              let hash = URLComponents(string: link.trimmingCharacters(in: .whitespacesAndNewlines))?.fragment else { return }
        var parts: [String: String] = [:]
        for p in hash.split(separator: "&") { let kv = p.split(separator: "=", maxSplits: 1); if kv.count == 2 { parts[String(kv[0])] = String(kv[1]) } }
        var k = (parts["k"] ?? "").replacingOccurrences(of: "-", with: "+").replacingOccurrences(of: "_", with: "/")
        while k.count % 4 != 0 { k += "=" }
        guard let c = parts["c"], let data = Data(base64Encoded: k), data.count == 32 else { return }
        channel = c; key = SymmetricKey(data: data)
    }

    // Follow the Mac while the app is in front; quicker when something is happening.
    func wake(_ on: Bool) {
        if !on, kept { return }   // wrist down in the middle of something: keep following
        poll?.cancel(); poll = nil
        guard on, paired else { return }
        poll = Task {
            while !Task.isCancelled {
                if let d = await read() { offline = false; take(d) } else if !Task.isCancelled { offline = true }
                expire()
                keep()
                try? await Task.sleep(for: .seconds(scene.busy || !pending.isEmpty || !scene.ear.isEmpty ? 1 : 2.5))
            }
        }
    }

    // Never leave last talk on the wrist: a voice that never reported back is over, and an answer a minute old is put away.
    private func expire() {
        if speaking, Date().timeIntervalSince(spokeAt) > 12, player?.isPlaying != true, !voice.isSpeaking { speaking = false }
        if answered, !speaking, ended > 0, Date().timeIntervalSince1970 * 1000 - ended > 60_000 { dismissed = scene.id }
    }

    private func take(_ d: [String: Any]) {
        ended = d["t1"] as? Double ?? 0
        var s = Moment()
        s.id = d["id"] as? String ?? ""; s.closed = d["closed"] as? String ?? ""; s.q = d["q"] as? String ?? ""; s.answer = d["answer"] as? String ?? ""; s.now = d["now"] as? String ?? ""
        s.ear = d["ear"] as? String ?? ""; s.seen = d["seen"] as? String ?? ""; s.st = d["st"] as? String ?? ""
        s.busy = d["busy"] as? Bool ?? false; s.t0 = d["t0"] as? Double ?? 0
        s.steps = (d["steps"] as? [[String: Any]] ?? []).compactMap { $0["t"] as? String }
        let ms = Date().timeIntervalSince1970 * 1000
        // the Mac went to sleep in the middle of something
        if let at = d["at"] as? Double, ms - at > 900_000 { s.busy = false; s.ear = ""; s.st = "rest" }
        if !pending.isEmpty, (s.seen == cid && s.id != oldID) || (s.seen == cid && !s.busy && Date().timeIntervalSince(askedAt) > 45) || Date().timeIntervalSince(askedAt) > 600 { pending = "" }
        let was = scene
        guard s != was else { return }
        scene = s
        if s.busy { watching.insert(s.id) }
        if first { first = false; if let t1 = d["t1"] as? Double, ms - t1 > 60_000 { dismissed = s.id }; return }   // an old answer stays closed
        if s.answer == "New chat." && !s.busy {
            dismissed = s.id
            if s.id != was.id, Date().timeIntervalSince(freshAt ?? .distantPast) > 8 { burst() }
            return
        }
        if s.id != was.id { hush() }
        if s.busy && !was.busy { WKInterfaceDevice.current().play(.start) }
        if !s.busy, !s.answer.isEmpty, was.busy || s.answer != was.answer || s.id != was.id, watching.contains(s.id) {
            WKInterfaceDevice.current().play(.success)
            if voiceOn { say(s.answer) }
        }
    }

    func say(_ text: String) {
        hush()
        try? AVAudioSession.sharedInstance().setCategory(.playback)
        try? AVAudioSession.sharedInstance().setActive(true)
        let t = text.replacingOccurrences(of: "**", with: "").replacingOccurrences(of: "`", with: "")
        speaking = true; spokeAt = Date()
        speech = Task {
            let mp3 = await microsoft(t)
            if Task.isCancelled { return }
            if let mp3, let p = try? AVAudioPlayer(data: mp3) { p.delegate = self; player = p; if p.play() { return } }
            sayHere(t)   // no internet: the watch's own voice
        }
    }
    private func microsoft(_ t: String) async -> Data? {
        var r = URLRequest(url: URL(string: "https://gemini-proxy-668755364170.asia-southeast1.run.app/edge-tts")!)
        r.httpMethod = "POST"; r.timeoutInterval = 8; r.setValue("application/json", forHTTPHeaderField: "Content-Type")
        r.httpBody = try? JSONSerialization.data(withJSONObject: ["text": t, "voice": UserDefaults.standard.string(forKey: "msVoice") ?? voices[0]])
        guard let (data, resp) = try? await URLSession.shared.data(for: r), (resp as? HTTPURLResponse)?.statusCode == 200,
              let j = (try? JSONSerialization.jsonObject(with: data)) as? [String: Any], let b64 = j["audioBase64"] as? String else { return nil }
        return Data(base64Encoded: b64)
    }
    private func sayHere(_ t: String) {
        let u = AVSpeechUtterance(string: t)
        let english = AVSpeechSynthesisVoice.speechVoices().filter { $0.language.hasPrefix("en") }
        u.voice = english.first { $0.gender == .male && $0.quality != .default } ?? english.first { $0.gender == .male } ?? AVSpeechSynthesisVoice(language: "en-US")
        voice.speak(u)
    }
    func nextVoice() {
        let now = UserDefaults.standard.string(forKey: "msVoice") ?? voices[0]
        let next = voices[((voices.firstIndex(of: now) ?? 0) + 1) % voices.count]
        UserDefaults.standard.set(next, forKey: "msVoice")
        voiceOn = true; UserDefaults.standard.set(true, forKey: "voice")
        WKInterfaceDevice.current().play(.click)
        say("Hi, this is \(next.dropFirst(6).dropLast(6)).")
    }
    func hush() { speech?.cancel(); speech = nil; player?.stop(); player = nil; voice.stopSpeaking(at: .immediate); speaking = false }
    nonisolated func audioPlayerDidFinishPlaying(_ p: AVAudioPlayer, successfully flag: Bool) { Task { @MainActor in self.speaking = false } }
    func toggleVoice() {
        voiceOn.toggle(); UserDefaults.standard.set(voiceOn, forKey: "voice")
        if !voiceOn { hush() }
    }
    func dismiss() { hush(); dismissed = scene.id }
    nonisolated func speechSynthesizer(_ s: AVSpeechSynthesizer, didFinish u: AVSpeechUtterance) { Task { @MainActor in self.speaking = false } }

    var queued: Bool { !pending.isEmpty && scene.seen == cid && scene.busy }

    // Hear it here, send the sound to the Mac, which writes it down (the same road as Phone Island).
    func listen() {
        guard !hearing else { return finishListening() }
        if let at = freshAt, Date().timeIntervalSince(at) < 1.2 { return }   // the finger lifting after a hold
        hush()
        Task {
            guard await AVAudioApplication.requestRecordPermission() else { WKInterfaceDevice.current().play(.failure); return }
            let session = AVAudioSession.sharedInstance()
            try? session.setCategory(.playAndRecord, mode: .default)
            try? session.setActive(true)
            let how: [String: Any] = [AVFormatIDKey: kAudioFormatMPEG4AAC, AVSampleRateKey: 16000, AVNumberOfChannelsKey: 1, AVEncoderBitRateKey: 24000]
            guard let r = try? AVAudioRecorder(url: clip, settings: how) else { WKInterfaceDevice.current().play(.failure); return }
            r.isMeteringEnabled = true
            guard r.record() else { WKInterfaceDevice.current().play(.failure); return }
            recorder = r; hearing = true; cid = UUID().uuidString
            keep()
            WKInterfaceDevice.current().play(.start)
            if paired { Task { await send(["do": "listen"]) } }
            // it stops when tapped again; a forgotten mic sends itself after a minute
            ears = Task {
                try? await Task.sleep(for: .seconds(60))
                if !Task.isCancelled { finishListening() }
            }
        }
    }
    private func closeMic() {
        ears?.cancel(); ears = nil; recorder?.stop(); recorder = nil; hearing = false
        try? AVAudioSession.sharedInstance().setActive(false)
    }
    func cancelListening() {
        guard hearing else { return }
        closeMic(); WKInterfaceDevice.current().play(.stop)
        if paired { Task { await send(["do": "cancel"]) } }
    }
    func finishListening() {
        guard hearing else { return }
        closeMic(); WKInterfaceDevice.current().play(.click)
        oldID = scene.id; askedAt = Date(); pending = "Sending what you said…"
        guard paired else { return demo("What you said") }
        guard let audio = try? Data(contentsOf: clip) else { pending = ""; return }
        Task { if await !send(["do": "voice", "audio": audio.base64EncodedString(), "ext": "m4a"]) { pending = ""; offline = true; WKInterfaceDevice.current().play(.failure) } }
    }

    @Published var holding: Date?        // a finger resting on Comet
    @Published var freshAt: Date?        // it burst and came back: a new chat
    func burst() { freshAt = Date(); WKInterfaceDevice.current().play(.success) }
    // the Mac knows these words: it forgets the talk so far
    func newChat() {
        hush(); dismissed = scene.id; pending = ""; holding = nil; cid = UUID().uuidString; burst()
        guard paired else { return }
        Task { if await !send(["do": "ask", "text": "new chat"]) { offline = true; WKInterfaceDevice.current().play(.failure) } }
    }

    func stop() {
        hush(); pending = ""; pretend?.cancel()
        if paired { Task { await send(["do": "stop"]) } } else { scene.busy = false; scene.st = "stop"; scene.answer = "Stopped." }
    }

    private func demo(_ q: String) {
        first = false
        pretend?.cancel()
        pretend = Task {
            var d: [String: Any] = ["id": cid, "q": q, "busy": true, "seen": cid, "st": "think", "t0": Date().timeIntervalSince1970 * 1000]
            try? await Task.sleep(for: .seconds(1))
            for (i, step) in ["Thinking…", "Opening Chrome…", "Reading the page…"].enumerated() {
                if Task.isCancelled { return }
                d["now"] = step; d["st"] = i == 0 ? "think" : "work"
                take(d)
                try? await Task.sleep(for: .seconds(3))
            }
            if Task.isCancelled { return }
            d["busy"] = false; d["st"] = "say"; d["answer"] = "This is a **demo**.\n- **Pair** the watch to reach your Mac."
            take(d)
            try? await Task.sleep(for: .seconds(4))
            d["st"] = "idle"; take(d)
        }
    }

    @discardableResult private func send(_ more: [String: Any]) async -> Bool {
        var o = more; o["t"] = "comet"; o["cid"] = cid; o["at"] = Date().timeIntervalSince1970 * 1000
        guard let key, let plain = try? JSONSerialization.data(withJSONObject: o), let box = try? AES.GCM.seal(plain, using: key),
              let url = URL(string: "\(db)/ch/\(channel)/p.json") else { return false }
        var r = URLRequest(url: url); r.httpMethod = "POST"
        r.httpBody = try? JSONSerialization.data(withJSONObject: ["iv": Data(box.nonce).base64EncodedString(), "ct": (box.ciphertext + box.tag).base64EncodedString()])
        guard let (_, resp) = try? await URLSession.shared.data(for: r) else { return false }
        return (resp as? HTTPURLResponse)?.statusCode == 200
    }

    private func read() async -> [String: Any]? {
        guard let key, let url = URL(string: "\(db)/ch/\(channel)/m/comet.json"),
              let (data, _) = try? await URLSession.shared.data(from: url),
              let s = (try? JSONSerialization.jsonObject(with: data)) as? [String: String],
              let iv = s["iv"].flatMap({ Data(base64Encoded: $0) }), let ct = s["ct"].flatMap({ Data(base64Encoded: $0) }),
              let box = try? AES.GCM.SealedBox(combined: iv + ct), let plain = try? AES.GCM.open(box, using: key) else { return nil }
        return (try? JSONSerialization.jsonObject(with: plain)) as? [String: Any]
    }
}

// MARK: - The character (ui.html: hill)

typealias RGB = (Double, Double, Double)
private func hex(_ v: Int) -> RGB { (Double(v >> 16 & 255) / 255, Double(v >> 8 & 255) / 255, Double(v & 255) / 255) }
private func color(_ c: RGB, _ a: Double = 1) -> Color { Color(red: c.0, green: c.1, blue: c.2).opacity(a) }
private func lerp(_ a: Double, _ b: Double, _ t: Double) -> Double { a + (b - a) * t }
private func mix(_ a: RGB, _ b: RGB, _ t: Double) -> RGB { (lerp(a.0, b.0, t), lerp(a.1, b.1, t), lerp(a.2, b.2, t)) }
private let agy = [hex(0x4285F4), hex(0xEA4335), hex(0xFBBC04), hex(0x34A853)]
private let grey = hex(0x707892), ink = hex(0x0E1530), tau = Double.pi * 2
private func pt(_ x: Double, _ y: Double) -> CGPoint { CGPoint(x: x, y: y) }
private func oval(_ x: Double, _ y: Double, _ rx: Double, _ ry: Double) -> Path { Path(ellipseIn: CGRect(x: x - rx, y: y - ry, width: rx * 2, height: ry * 2)) }

// How far into each mood it is, eased from frame to frame.
final class Pose { var listen = 0.0, think = 0.0, work = 0.0, say = 0.0, stop = 0.0, level = 0.0, t = 0.0 }

struct Ghost: View {
    var mood: Mood
    @State private var s = Pose()
    var k = 0.64          // points per unit of the drawing
    var holding: Date? = nil, freshAt: Date? = nil

    var body: some View {
        TimelineView(.animation) { line in
            Canvas { g, size in
                let t = line.date.timeIntervalSinceReferenceDate
                let dt = max(0, min(0.1, t - s.t)); s.t = t
                let e = 1 - exp(-dt * 11)
                s.listen = lerp(s.listen, mood == .listen ? 1 : 0, e); s.think = lerp(s.think, mood == .think ? 1 : 0, e)
                s.work = lerp(s.work, mood == .work ? 1 : 0, e); s.say = lerp(s.say, mood == .say ? 1 : 0, e); s.stop = lerp(s.stop, mood == .stop ? 1 : 0, e)
                let chatter = max(0, sin(t * 9) * 0.4 + sin(t * 23) * 0.3 + 0.2)
                s.level = lerp(s.level, mood == .say || mood == .listen ? chatter : 0, 1 - exp(-dt * 20))
                g.translateBy(x: size.width / 2, y: 130 * k + 44)
                g.scaleBy(x: k, y: k)
                fresh(&g, line.date, t)
            }
        }
        .frame(height: 148 * k + 88)
        .padding(.vertical, -44)   // room for the burst without moving anything
        .accessibilityHidden(true)
    }

    // Held: it squashes while a ring closes. Then it bursts into dots and a new one bounces in.
    private func fresh(_ g: inout GraphicsContext, _ now: Date, _ t: Double) {
        let u = freshAt.map { now.timeIntervalSince($0) } ?? 99
        let press = holding.map { min(1, max(0, (now.timeIntervalSince($0) - 0.15) / 0.55)) } ?? 0
        if u < 0.55 {
            let p = u / 0.55, r = p * p * (3 - 2 * p) * 95
            for i in 0..<12 {
                let a = Double(i) * tau / 12 + 0.2, size = (i % 2 == 1 ? 8.0 : 12.0) * (1 - p)
                g.fill(oval(cos(a) * r, -44 + sin(a) * r, size, size), with: .color(color(agy[i % 4])))
            }
            return
        }
        if press > 0 {
            var ring = Path()
            ring.addArc(center: pt(0, -44), radius: 72, startAngle: .radians(-.pi / 2), endAngle: .radians(-.pi / 2 + tau * press), clockwise: false)
            g.stroke(ring, with: .color(.white.opacity(0.8)), style: StrokeStyle(lineWidth: 3.5, lineCap: .round))
            g.translateBy(x: 0, y: press * 8)
            g.scaleBy(x: 1 + press * 0.13, y: 1 - press * 0.15)
        }
        if u < 1.3 {
            let x = min(1, (u - 0.55) / 0.6), pop = 1 + 2.7 * pow(x - 1, 3) + 1.7 * pow(x - 1, 2)
            g.translateBy(x: 0, y: -44); g.scaleBy(x: pop, y: pop); g.translateBy(x: 0, y: 44)
        }
        draw(&g, t, happy: u > 1.3 && u < 2)
    }

    private func draw(_ g: inout GraphicsContext, _ t: Double, happy: Bool) {
        let T = s.think, K = s.work, br = sin(t * 2) * 0.02, lv = s.level, stop = s.stop, hop = abs(sin(t * 5)) * K
        // thoughts: they bud on the head, swell as they drift up and pop
        if T > 0.05 {
            for i in 0..<3 {
                let turn = t * 0.42 + Double(i) / 3, u = turn.truncatingRemainder(dividingBy: 1), up = 1 - pow(1 - u, 2)
                let R = max(0, (2.5 + 7 * u) * T * (u > 0.9 ? (1 - u) * 10 : 1))
                let x = 14 + up * 46 + sin(t * 2 + Double(i) * 2) * 2, y = -50 - up * 20 - sin(u * .pi) * 5 - 46
                g.fill(oval(x, y, R, R), with: .color(color(agy[(Int(turn.truncatingRemainder(dividingBy: 4)) + i) % 4], min(1, u * 6))))
            }
        }
        g.translateBy(x: 0, y: -hop * 5)
        g.rotate(by: .radians(sin(t * 1.1) * 0.03 + T * (-0.1 + sin(t * 1.5) * 0.045) + K * sin(t * 5) * 0.03))
        g.scaleBy(x: 1 + br + lv * 0.07 + stop * 0.12 - T * 0.02 + K * (0.03 - hop * 0.05), y: 1 - br + lv * 0.12 - stop * 0.2 + T * 0.03 - K * (0.04 - hop * 0.07))
        func h(_ i: Int) -> Double { -6 + sin(t * (3 + lv * 2 + K * 4) + Double(i) * 1.9) * (3 + lv * 7 + K * 2) * (1 - stop * 0.7) }
        var skin = Path()
        skin.move(to: pt(-50, h(0)))
        skin.addCurve(to: pt(0, -98), control1: pt(-52, -34), control2: pt(-34, -98))
        skin.addCurve(to: pt(50, h(4)), control1: pt(34, -98), control2: pt(52, -34))
        for i in (0...3).reversed() { let x = -50 + Double(i) * 25; skin.addQuadCurve(to: pt(x, h(i)), control: pt(x + 12.5, h(i) + 17)) }
        skin.closeSubpath()

        var paint = g
        paint.clip(to: skin)
        let all = Path(CGRect(x: -70, y: -110, width: 140, height: 140))
        paint.fill(all, with: .color(color(mix(agy[0], grey, stop * 0.8))))
        let o = sin(t * 0.9) * 8
        func pool(_ p: CGPoint, _ r: Double, _ c: RGB) {
            let k = mix(c, grey, stop * 0.8)
            paint.fill(all, with: .radialGradient(Gradient(stops: [.init(color: color(k), location: 0), .init(color: color(k, 0.85), location: 0.45), .init(color: color(k, 0), location: 1)]), center: p, startRadius: 0, endRadius: r))
        }
        // while it thinks the colours turn over inside it
        func turn(_ x: Double, _ y: Double, _ k: Double) -> CGPoint { let a = t * 1.7 + k * tau / 4; return pt(lerp(x, cos(a) * 38, T * 0.8), lerp(y, -52 + sin(a) * 42, T * 0.8)) }
        pool(turn(-44, -30 + o, 2), 62, agy[3]); pool(turn(10 + o, -104, 3), 56, agy[1]); pool(turn(-30, -82 - o * 0.5, 2.9), 42, agy[2]); pool(turn(48, -52, 0), 50, hex(0x5B6CF0)); pool(pt(0, 0), 60, agy[0])
        paint.fill(oval(0, 0, 13, 6).applying(CGAffineTransform(rotationAngle: -0.7).concatenating(CGAffineTransform(translationX: -17, y: -80))), with: .color(.white.opacity(0.26)))

        // it looks up to one side, then the other, one eye narrowed
        let side = tanh(sin(t * 0.95) * 5), blink = t.truncatingRemainder(dividingBy: 4.2) < 0.12 ? 0.1 : 1.0
        let lx = lerp(lerp(0, 4 + side * 4, T), 0, stop), ly = lerp(lerp(0, -7.5, T), 2, stop), eh = lerp(lerp(9, 11, s.listen), 1.8, stop) * blink
        for eye in [-1.0, 1.0] {
            let H = eh * (1 - T * (eye * side < 0 ? 0.42 : 0.05)), X = eye * 15 + lx
            if happy {
                var arc = Path()
                arc.addArc(center: pt(X, -47 + ly), radius: 7, startAngle: .radians(.pi * 1.15), endAngle: .radians(.pi * 1.85), clockwise: false)
                g.stroke(arc, with: .color(color(ink)), style: StrokeStyle(lineWidth: 4, lineCap: .round))
                continue
            }
            g.fill(oval(X, -50 + ly, 6.2, H), with: .color(color(ink)))
            if H > 4 { g.fill(oval(X - 1.8 + T * 2.6, -50 + ly - H * 0.45, 2.2, 2.2), with: .color(.white)) }
        }
        let mo = s.say * lv * 9
        if mo > 0.6 { g.fill(oval(lx * 0.7, -31 + ly, 5.5, mo * 0.7 + 1), with: .color(color(ink))) }
        guard T > 0.05 else { return }
        // a small crooked mouth and a hand tapping the chin
        var mouth = Path()
        mouth.move(to: pt(lx - 5, -33)); mouth.addQuadCurve(to: pt(lx + 5, -34.5), control: pt(lx, -35.5 + side))
        g.stroke(mouth, with: .color(color(ink, T)), style: StrokeStyle(lineWidth: 2.6, lineCap: .round))
        let tap = max(0, sin(t * 5.2)) * 2.5 * (sin(t * 1.3) > -0.2 ? 1 : 0), hx = 12 + lx * 0.6, hy = -20 + (1 - T) * 16 - tap
        func paw(_ c: RGB, _ r: Double, _ d: Double, _ alpha: Double) {
            var p = Path()
            p.addArc(center: pt(hx, hy + d), radius: r, startAngle: .radians(.pi * 0.75), endAngle: .radians(.pi * 1.85), clockwise: false)
            p.addQuadCurve(to: pt(36, -6), control: pt(hx + 20, hy + 2))
            p.addLine(to: pt(22, -5))
            p.addQuadCurve(to: pt(hx + cos(.pi * 0.75) * r, hy + d + sin(.pi * 0.75) * r), control: pt(hx + 2, hy + r + 6))
            p.closeSubpath()
            var hand = g
            hand.opacity = alpha
            hand.fill(p, with: .linearGradient(Gradient(stops: [.init(color: color(c), location: 0), .init(color: color(c, 0.85), location: 0.3), .init(color: color(c, 0), location: 1)]), startPoint: pt(hx, hy), endPoint: pt(34, -4)))
        }
        paw(ink, 10.5, 1, T * 0.3); paw(hex(0x8DB2FF), 9, 0, T)
    }
}

// Listening: four strands that swell with the voice (ui.html: strands).
struct Strands: View {
    var loud: () -> Double = { -1 }
    var body: some View {
        TimelineView(.animation) { line in
            Canvas { g, size in
                let t = line.date.timeIntervalSinceReferenceDate
                let real = loud(), mic = real >= 0 ? real : max(0, sin(t * 9) * 0.4 + sin(t * 23) * 0.3 + 0.2), amp = 0.3 + min(1, mic * 1.6) * 0.7
                g.scaleBy(x: size.width / 170, y: size.width / 170)
                for (i, c) in agy.enumerated() {
                    var p = Path()
                    let ph = Double(i) * tau / 4
                    for x in stride(from: 3.0, through: 167, by: 2) {
                        let u = x / 170
                        let y = 24 + sin(u * tau * 1.6 - t * 5 + ph) * (0.72 + 0.28 * sin(t * Double(3 + i) + Double(i) * 2)) * pow(sin(u * .pi), 0.9) * amp * 21
                        if x == 3 { p.move(to: pt(x, y)) } else { p.addLine(to: pt(x, y)) }
                    }
                    g.stroke(p, with: .color(color(c)), style: StrokeStyle(lineWidth: 3, lineCap: .round, lineJoin: .round))
                }
            }
        }
        .aspectRatio(170 / 48, contentMode: .fit)
    }
}

// MARK: - The bubble (ui.html: .b, fmt)

private let mono = UIFont(name: "Menlo-Regular", size: 13) != nil ? Font.custom("Menlo-Regular", fixedSize: 13) : Font.system(size: 13, design: .monospaced)
private let monoBold = UIFont(name: "Menlo-Bold", size: 13) != nil ? Font.custom("Menlo-Bold", fixedSize: 13) : Font.system(size: 13, weight: .bold, design: .monospaced)
private let soft = Color.white.opacity(0.88)

struct Line: Identifiable { let id: Int; var mark = ""; var text = AttributedString() }

// bold, `code` and file names stand out on their own
private func inline(_ t: String, heading: Bool = false) -> AttributedString {
    var out = AttributedString(), bold = heading
    let file = #"(~/[\w./-]*\w/?|[\w.-]+(?:/[\w.-]+)*\.(?:html|js|mjs|ts|css|swift|md|json|py|sh|txt|png|jpg|pdf|csv))(?!\w)"#
    func add(_ s: String, code: Bool) {
        var a = AttributedString(s)
        a.font = bold ? monoBold : mono
        a.foregroundColor = code ? color(hex(0xFDD663)) : bold ? .white : soft
        out += a
    }
    for (i, part) in t.components(separatedBy: "`").enumerated() {
        if i % 2 == 1 { add(part, code: true); continue }
        for (j, piece) in part.components(separatedBy: "**").enumerated() {
            if j > 0, !heading { bold.toggle() }
            var rest = Substring(piece)
            while let r = rest.range(of: file, options: .regularExpression) {
                add(String(rest[..<r.lowerBound]), code: false); add(String(rest[r]), code: true); rest = rest[r.upperBound...]
            }
            add(String(rest), code: false)
        }
    }
    return out
}

private func format(_ t: String) -> [Line] {
    var all = t.split(separator: "\n").map { $0.trimmingCharacters(in: .whitespaces) }.filter { !$0.isEmpty }
    // an answer with nothing marked still leads with its first sentence
    if let first = all.first, !t.contains("**"), first.range(of: #"^([-*•#]|\d+[.)])\s"#, options: .regularExpression) == nil {
        if let m = first.wholeMatch(of: #/(.{3,90}?[.!?:])(\s+\S.*)/#) { all[0] = "**\(m.1)**\(m.2)" }
        else if all.count > 1 && first.count <= 90 { all[0] = "**\(first)**" }
    }
    return all.enumerated().map { i, l in
        if let r = l.range(of: #"^#+\s+"#, options: .regularExpression) { return Line(id: i, text: inline(l[r.upperBound...].replacingOccurrences(of: "**", with: ""), heading: true)) }
        if let r = l.range(of: #"^[-*•]\s+"#, options: .regularExpression) { return Line(id: i, mark: "•", text: inline(String(l[r.upperBound...]))) }
        if let r = l.range(of: #"^\d+[.)]\s+"#, options: .regularExpression) { return Line(id: i, mark: l[..<r.upperBound].filter(\.isNumber) + ".", text: inline(String(l[r.upperBound...]))) }
        return Line(id: i, text: inline(l))
    }
}

// the Mac's dark liquid glass, with its small corner pointing down at the character
struct Glass: ViewModifier {
    var stop: Bool
    func body(content: Content) -> some View {
        let shape = UnevenRoundedRectangle(topLeadingRadius: 22, bottomLeadingRadius: 6, bottomTrailingRadius: 22, topTrailingRadius: 22, style: .continuous)
        let tint = stop ? Color(red: 0.22, green: 0.04, blue: 0.03) : Color(white: 0.11)
        if #available(watchOS 26, *) { content.background(tint, in: shape).glassEffect(.regular.tint(tint.opacity(0.85)), in: shape) }
        else { content.background(tint, in: shape) }
    }
}

struct Thought: View {
    var text: String
    var body: some View {
        TimelineView(.animation(minimumInterval: 1 / 20)) { line in
            Text(text).font(mono).foregroundStyle(soft).lineLimit(4)
                .opacity(0.86 - 0.14 * cos(line.date.timeIntervalSinceReferenceDate * tau / 2.2))
        }
        .id(text).transition(.asymmetric(insertion: .opacity.combined(with: .offset(y: 3)), removal: .identity))
        .frame(maxWidth: .infinity, alignment: .leading)
    }
}

struct Bubble: View {
    @ObservedObject var comet: Comet
    var body: some View {
        let s = comet.scene, mood = comet.mood
        let waiting = !comet.pending.isEmpty, busy = s.busy || waiting
        VStack(alignment: .leading, spacing: 6) {
            if busy || comet.answered {
                HStack(spacing: 6) {
                    Text("Comet").font(.system(size: 12, weight: .bold, design: .rounded)).foregroundStyle(mood == .stop ? color(hex(0xFFD2CC)) : .white.opacity(0.68))
                    if s.busy && !waiting && s.t0 > 0 {
                        TimelineView(.periodic(from: .now, by: 1)) { line in
                            let sec = Int(line.date.timeIntervalSince1970 - s.t0 / 1000)
                            Text(sec < 3 ? "" : sec < 60 ? "· \(sec)s" : "· \(sec / 60)m \(sec % 60)s")
                                .font(.system(size: 11, weight: .semibold, design: .rounded)).monospacedDigit().foregroundStyle(.white.opacity(0.55))
                        }
                    }
                    Spacer(minLength: 0)
                    // tap: voice on or off; hold: another voice
                    Image(systemName: comet.voiceOn ? "speaker.wave.2.fill" : "speaker.slash.fill").font(.system(size: 11)).foregroundStyle(.white.opacity(0.6)).frame(width: 28, height: 24).contentShape(Rectangle())
                        .onTapGesture { comet.toggleVoice() }
                        .onLongPressGesture { comet.nextVoice() }
                        .accessibilityLabel(comet.voiceOn ? "Voice on" : "Voice off")
                    if busy {
                        Button { comet.stop() } label: {
                            Text("Stop").font(.system(size: 11, weight: .bold, design: .rounded)).foregroundStyle(color(hex(0xFFA8A1)))
                                .padding(.horizontal, 11).frame(height: 24).background(color(hex(0xFF6B5E), 0.18), in: Capsule())
                        }.buttonStyle(.plain)
                    } else {
                        Button { comet.dismiss() } label: {
                            Image(systemName: "xmark").font(.system(size: 11, weight: .semibold)).foregroundStyle(.white.opacity(0.75)).frame(width: 28, height: 24)
                        }.buttonStyle(.plain)
                    }
                }
            }
            if busy {
                Thought(text: comet.queued ? "Got it, that's next." : waiting ? comet.pending : !s.now.isEmpty ? s.now : s.steps.last ?? "Thinking…")
            } else if comet.answered {
                ForEach(format(s.answer)) { l in
                    HStack(alignment: .firstTextBaseline, spacing: 6) {
                        if !l.mark.isEmpty { Text(l.mark).font(mono).foregroundStyle(.white.opacity(0.6)) }
                        Text(l.text).frame(maxWidth: .infinity, alignment: .leading)
                    }
                }
            }
        }
        .padding(.horizontal, 14).padding(.vertical, 10)
        .modifier(Glass(stop: mood == .stop))
        .animation(.spring(response: 0.22, dampingFraction: 0.7), value: s)
        .animation(.spring(response: 0.22, dampingFraction: 0.7), value: comet.pending)
    }
}

struct Home: View {
    @StateObject private var comet = Comet()
    @Environment(\.scenePhase) private var phase

    var body: some View {
        // nothing to show: just Comet, in the middle
        let alone = comet.hearing || !(comet.scene.busy || !comet.pending.isEmpty || comet.answered)
        ZStack(alignment: alone ? .center : .bottom) {
            if alone {
                if comet.mood == .listen { Strands(loud: { comet.loudness }).transition(.opacity) }   // the voice passes behind it
            } else {
                VStack(spacing: 0) {
                    GeometryReader { room in
                        ScrollViewReader { scroll in
                            ScrollView {
                                Bubble(comet: comet).id("top").padding(.horizontal, 6)
                                    .padding(.bottom, 10)
                                    .frame(minHeight: room.size.height, alignment: .bottom)
                            }
                            // more below fades out, as on the Mac
                            .mask(VStack(spacing: 0) { Color.black; LinearGradient(colors: [.black, .clear], startPoint: .top, endPoint: .bottom).frame(height: 14) })
                            .onChange(of: comet.scene.answer) { scroll.scrollTo("top", anchor: .top) }
                        }
                    }
                    Color.clear.frame(height: comet.mood == .think ? 78 : 64)   // room for its thoughts
                        .animation(.easeOut(duration: 0.2), value: comet.mood)
                }
            }
            Ghost(mood: comet.mood, k: alone ? 0.9 : 0.64, holding: comet.holding, freshAt: comet.freshAt)
                .offset(y: alone ? -12 : 0)
                .opacity(comet.offline ? 0.55 : 1)
                .allowsHitTesting(false)
            // tap Comet to talk, tap again to send, hold for a new chat
            Color.clear.frame(width: alone ? 130 : 100, height: alone ? 120 : 72).contentShape(Rectangle())
                .onTapGesture { comet.listen() }
                .onLongPressGesture(minimumDuration: 0.7) { if !comet.hearing { comet.newChat() } } onPressingChanged: { comet.holding = $0 && !comet.hearing ? Date() : nil }
                .accessibilityLabel(comet.hearing ? "Send" : "Talk to Comet")
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: alone ? .center : .bottom)
        .ignoresSafeArea(edges: alone ? .all : .bottom)
        .animation(.spring(response: 0.3, dampingFraction: 0.75), value: alone)
        .onAppear {
            comet.wake(true)
            if UserDefaults.standard.bool(forKey: "burst") { Task { try? await Task.sleep(for: .seconds(4)); comet.newChat() } }   // `-burst 1`, to look at it
        }
        .onChange(of: phase) { if phase == .background && !comet.kept { comet.cancelListening() }; comet.wake(phase != .background) }
    }
}

@main struct CometWatch: App {
    var body: some Scene { WindowGroup { Home() } }
}
