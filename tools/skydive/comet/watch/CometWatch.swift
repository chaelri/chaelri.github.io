// Comet on the wrist: the same Comet as the Mac's, live. Speak to it, watch it work, hear the answer.
// How he looks and feels is Face.swift, a port of ../face.js; the bubble follows ../ui.html.
// Same sealed relay as the phone's Comet. Pairing is the Island link (…#c=…&k=…), given as pair.txt
// inside the app at build time; never in the repo. Without it the app runs as a demo.
import SwiftUI
import CryptoKit
import AVFoundation
import WatchKit

enum Mood: String { case idle, listen, think, work, say, stop }

struct MacPower { var p: Int, c: Bool, low: Int }

// What he said (the Mac keeps it, comet/phone.swift: Log) and what he can do right away (comet/here.swift: mind).
struct Said: Codable, Equatable, Identifiable { let id: String, a: String, at: Double }
struct Know: Codable, Equatable, Identifiable { let id: String, on: String, say: String, used: Int }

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
    let guide = Guide()                  // directions, Nav.swift
    private var navV = -1.0

    // Keeps the app running with the wrist down while there is something going on, and a while after to read it.
    private var session: WKExtendedRuntimeSession?, needed = Date.distantPast
    func keep() {
        if hearing || speaking || scene.busy || !pending.isEmpty || guide.trip != nil {
            needed = Date()
            if session == nil, WKApplication.shared().applicationState == .active {
                let s = WKExtendedRuntimeSession(); s.delegate = self; s.start(); session = s
            }
        } else if session != nil, Date().timeIntervalSince(needed) > 90 { session?.invalidate(); session = nil }
    }
    var kept: Bool { session != nil || guide.trip != nil }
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
        if scene.ear == "phone" { return .listen }   // the phone's or this watch's mic; the Mac being ready all day is not listening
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
        guide.send = { [weak self] o in guard let self, self.paired else { return }; Task { await self.send(o) } }
        guide.askMac = { [weak self] t in guard let self, self.paired, !self.offline else { return false }; self.ask(t); return true }
        guide.askMacPlace = { [weak self] p, by in
            guard let self, self.paired, !self.offline else { return false }
            self.hush(); self.cid = UUID().uuidString; self.oldID = self.scene.id; self.askedAt = Date(); self.pending = "Routing to \(p.name)…"
            WKInterfaceDevice.current().play(.click)
            Task { if await !self.send(["do": "goPlace", "id": p.id, "by": by?.rawValue ?? ""]) { self.pending = ""; self.offline = true; WKInterfaceDevice.current().play(.failure) } }
            return true
        }
        guide.say = { [weak self] t in guard let self, self.voiceOn, !self.hearing else { return }; self.cue(t) }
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
        guide.wake(on)
        if !on, kept { return }   // wrist down in the middle of something: keep following
        poll?.cancel(); poll = nil; pose()
        guard on, paired else { return }
        poll = Task {
            while !Task.isCancelled {
                if let d = await read() { offline = false; lost = 0; take(d); await catchUp(d) } else if !Task.isCancelled { lost += 1; if lost > 2 { offline = true } }   // one missed read is not being away
                face.off = offline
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

    @Published var log: [Said] = Comet.kept("log")
    @Published var mind: [Know] = Comet.kept("mind")
    @Published var places: [SavedPlace] = Comet.kept("places")
    private var logV = 0.0, mindV = 0.0, placesV = 0.0, cut = UserDefaults.standard.double(forKey: "cut")   // cut: everything up to here was cleared
    private static func kept<T: Codable>(_ k: String) -> [T] { UserDefaults.standard.data(forKey: k).flatMap { try? JSONDecoder().decode([T].self, from: $0) } ?? [] }
    private func keep<T: Codable>(_ list: [T], _ k: String) { UserDefaults.standard.set(try? JSONEncoder().encode(list), forKey: k) }
    // the one on show is not in the log as well
    var earlier: [Said] { answered ? log.filter { $0.id != scene.id } : log }
    private func catchUp(_ d: [String: Any]) async {
        func items<T: Codable>(_ node: String) async -> (Double, [T])? {
            guard let o = await read(node), let v = o["v"] as? Double, let raw = o["items"], let j = try? JSONSerialization.data(withJSONObject: raw) else { return nil }
            return (v, (try? JSONDecoder().decode([T].self, from: j)) ?? [])
        }
        if let v = d["lv"] as? Double, v != logV, let (got, list): (Double, [Said]) = await items("cometLog") {
            logV = got; let l = list.filter { $0.at > cut }; if l != log { log = l; keep(l, "log") }
        }
        if let v = d["nv"] as? Double, v != navV, let o = await read("cometNav") {
            navV = o["v"] as? Double ?? v
            let j = o["trip"].flatMap { $0 is NSNull ? nil : try? JSONSerialization.data(withJSONObject: $0) }
            guide.take(j.flatMap { try? JSONDecoder().decode(Trip.self, from: $0) })
        }
        if let v = d["mv"] as? Double, v != mindV, let (got, list): (Double, [Know]) = await items("cometMind") {
            mindV = got; if list != mind { mind = list; keep(list, "mind") }
        }
        if let v = d["pv"] as? Double, v != placesV, let (got, list): (Double, [SavedPlace]) = await items("cometPlaces") {
            placesV = got; if list != places { places = list; keep(list, "places") }
        }
    }
    func clearLog() {
        cut = max(cut, log.map(\.at).max() ?? 0); UserDefaults.standard.set(cut, forKey: "cut")
        if answered { dismiss() }
        log = []; keep(log, "log"); WKInterfaceDevice.current().play(.click)
        if paired { cid = UUID().uuidString; Task { await send(["do": "clearlog"]) } }
    }
    // words instead of a voice: something from the learned list
    func ask(_ t: String) {
        hush(); cid = UUID().uuidString; oldID = scene.id; askedAt = Date(); pending = "On its way to your Mac…"
        WKInterfaceDevice.current().play(.click)
        guard paired else { return demo(t) }
        Task { if await !send(["do": "ask", "text": t]) { pending = ""; offline = true; WKInterfaceDevice.current().play(.failure) } }
    }

    private var lost = 0, felt = 0.0
    // `-feel love` at launch, to look at one
    private func pose() { if let f = UserDefaults.standard.string(forKey: "feel") { face.set(f, 600) } }
    private func take(_ d: [String: Any]) {
        if let b = d["bat"] as? [String: Any], let p = b["p"] as? Int { bat = MacPower(p: p, c: b["c"] as? Bool ?? false, low: b["low"] as? Int ?? 20) }
        // the face he makes on the Mac, once, and only while it is news
        if let f = d["feel"] as? [String: Any], let at = f["at"] as? Double, at != felt {
            felt = at
            if abs(Date().timeIntervalSince1970 * 1000 - at) < 20_000, !hearing, let m = f["m"] as? String { face.set(m, min(8, f["s"] as? Double ?? 3)) }
        }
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
    // A turn has to be said right away, also without internet: the watch's own voice.
    private func cue(_ t: String) {
        hush(); try? AVAudioSession.sharedInstance().setCategory(.playback, mode: .voicePrompt, options: .duckOthers); try? AVAudioSession.sharedInstance().setActive(true)
        speaking = true; spokeAt = Date(); sayHere(t)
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
            recorder = r; hearing = true; cid = UUID().uuidString; face.notice()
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
    // `-bat 43` at launch, to look at it
    @Published var bat: MacPower? = UserDefaults.standard.object(forKey: "bat") == nil ? nil : MacPower(p: UserDefaults.standard.integer(forKey: "bat"), c: true, low: 25)
    @Published var freshAt: Date?        // it burst and came back: a new chat
    // A finger going back and forth on him: he likes it, and after a while he loves it. His eyes follow it.
    let face = Face()
    private var rubX = 0.0, rubWay = 0.0, rubDir = 0.0, rubTurns = 0, rubs = 0, rubAt = Date.distantPast
    func stroke(_ v: DragGesture.Value, wide: Double) {
        face.near = true; face.tx = max(-1, min(1, v.location.x / wide * 2 - 1)); face.ty = max(-1, min(1, v.location.y / wide * 2 - 1))
        guard !hearing else { return }
        let dx = v.location.x - rubX; guard abs(dx) > 2 else { return }
        rubX = v.location.x; rubWay += abs(dx); let d = dx > 0 ? 1.0 : -1.0; if d != rubDir { rubDir = d; rubTurns += 1 }
        guard rubTurns >= 3, rubWay > 80 else { return }
        rubTurns = 1; rubWay = 20; rubs = Date().timeIntervalSince(rubAt) < 6 ? rubs + 1 : 1; rubAt = Date()
        face.set(rubs > 4 ? "love" : "pet", 2.4); WKInterfaceDevice.current().play(.click)
    }
    func letGo() { face.near = false; face.tx = 0; face.ty = 0; rubTurns = 0; rubWay = 0; rubDir = 0 }
    func burst() { DispatchQueue.main.asyncAfter(deadline: .now() + 1.2) { self.face.set("hello", 2) }; freshAt = Date(); WKInterfaceDevice.current().play(.success) }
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
    func turnOff() {
        hush(); pending = ""; pretend?.cancel()
        if paired { Task { await send(["do": "poweroff"]) } }
        scene.busy = false; scene.st = "say"; scene.answer = "Comet turned off on your Mac."
    }

    // `-demo 1` at launch, without a pairing: a log and a learned list to look at. `-demo 2`: an answer on top of it.
    func sample() {
        guard !paired else { return }
        let ms = Date().timeIntervalSince1970 * 1000
        log = [("**Opened** Netflix and started the next episode.", 4.0), ("It is **28 °C** in Pasig, light rain until 5 PM. Bring an umbrella if you go out before dinner, it gets heavier later tonight.", 31), ("**Standup** starts in 10 min, at 1:30 PM.", 52), ("Done.", 75), ("- Moved the two PDFs to `Documents/karla-cv`\n- Left the photos on the Desktop", 1500)]
            .enumerated().map { Said(id: "s\($0.offset)", a: $0.element.0, at: ms - $0.element.1 * 60000) }
        mind = [("open youtube", "YouTube"), ("open messenger", "Messenger"), ("play …", "YouTube"), ("open the first chat on messenger", "Messenger"), ("open tiktok", "TikTok")].map { Know(id: $0.0, on: $0.1, say: $0.0, used: 1) }
        places = [
            SavedPlace(id: "sm-megamall", name: "SM Megamall", sub: "Ortigas, Mandaluyong", lat: 14.5856693, lon: 121.0566083, icon: "bag"),
            SavedPlace(id: "eastwood-mall", name: "Eastwood Mall", sub: "Eastwood City, QC", lat: 14.6099941, lon: 121.080398, icon: "bag"),
            SavedPlace(id: "sm-east-ortigas", name: "SM East Ortigas", sub: "Pasig", lat: 14.5878272, lon: 121.1052138, icon: "bag")
        ]
        if UserDefaults.standard.integer(forKey: "demo") > 1, UserDefaults.standard.integer(forKey: "demo") < 4 { scene = Moment(id: "now", answer: "Your next meeting is **RACV sprint review** at 2:00 PM, in Teams.", st: "say") }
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
            log.insert(Said(id: cid, a: d["answer"] as! String, at: Date().timeIntervalSince1970 * 1000), at: 0)
            try? await Task.sleep(for: .seconds(4))
            d["st"] = "idle"; take(d)
        }
    }

    @discardableResult private func send(_ more: [String: Any]) async -> Bool {
        var o = more; o["t"] = "comet"; o["cid"] = ["loc", "trip", "tripEnd"].contains(more["do"] as? String ?? "") ? "" : cid
        if ["listen", "ask", "voice", "goPlace"].contains(more["do"] as? String ?? ""), let f = guide.fix { o["loc"] = f }   // "directions to ..." starts from here
         o["at"] = Date().timeIntervalSince1970 * 1000
        guard let key, let plain = try? JSONSerialization.data(withJSONObject: o), let box = try? AES.GCM.seal(plain, using: key),
              let url = URL(string: "\(db)/ch/\(channel)/p.json") else { return false }
        var r = URLRequest(url: url); r.httpMethod = "POST"
        r.httpBody = try? JSONSerialization.data(withJSONObject: ["iv": Data(box.nonce).base64EncodedString(), "ct": (box.ciphertext + box.tag).base64EncodedString()])
        guard let (_, resp) = try? await URLSession.shared.data(for: r) else { return false }
        return (resp as? HTTPURLResponse)?.statusCode == 200
    }

    private func read(_ node: String = "comet") async -> [String: Any]? {
        guard let key, let url = URL(string: "\(db)/ch/\(channel)/m/\(node).json"),
              let (data, _) = try? await URLSession.shared.data(from: url),
              let s = (try? JSONSerialization.jsonObject(with: data)) as? [String: String],
              let iv = s["iv"].flatMap({ Data(base64Encoded: $0) }), let ct = s["ct"].flatMap({ Data(base64Encoded: $0) }),
              let box = try? AES.GCM.SealedBox(combined: iv + ct), let plain = try? AES.GCM.open(box, using: key) else { return nil }
        return (try? JSONSerialization.jsonObject(with: plain)) as? [String: Any]
    }
}

// MARK: - The character (ui.html: hill)

struct Ghost: View {
    var mood: Mood
    var face: Face
    var loud: () -> Double = { -1 }   // the watch's own mic, -1 when it is off
    var k = 0.64          // points per unit of the drawing
    var holding: Date? = nil, freshAt: Date? = nil

    var body: some View {
        // 30 a second is as smooth as he needs, at half the battery
        TimelineView(.animation(minimumInterval: 1 / 30)) { line in
            Canvas { g, size in
                let t = line.date.timeIntervalSinceReferenceDate, real = loud()
                face.state(mood == .idle ? "rest" : mood.rawValue)
                face.mic = real >= 0 ? min(1, real * 1.3) : 0.25 + 0.15 * sin(t * 6)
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
        face.draw(g, t)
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
    let all = t.split(separator: "\n").map { $0.trimmingCharacters(in: .whitespaces) }.filter { !$0.isEmpty }
    return all.enumerated().map { i, l in
        if l.hasPrefix("**"), let m = l.wholeMatch(of: #/\*\*([^*]+)\*\*:?/#) { return Line(id: i, text: inline(String(m.1), heading: true)) }
        if let r = l.range(of: #"^#+\s+"#, options: .regularExpression) { return Line(id: i, text: inline(l[r.upperBound...].replacingOccurrences(of: "**", with: ""), heading: true)) }
        if let r = l.range(of: #"^[-*•]\s+"#, options: .regularExpression) { return Line(id: i, mark: "•", text: inline(String(l[r.upperBound...]))) }
        if let r = l.range(of: #"^\d+[.)]\s+"#, options: .regularExpression) { return Line(id: i, mark: l[..<r.upperBound].filter(\.isNumber) + ".", text: inline(String(l[r.upperBound...]))) }
        return Line(id: i, text: inline(l))
    }
}

// the Mac's black frosted glass (../glass.swift): one shape with its arrow to Comet, who sits above it, and his light falling on it
struct Box: Shape {
    static let tail: CGFloat = 9
    func path(in q: CGRect) -> Path {
        let t = Box.tail, m = q.midX
        var p = Path(roundedRect: CGRect(x: q.minX, y: q.minY + t, width: q.width, height: max(0, q.height - t)), cornerRadius: min(24, max(0, (q.height - t) / 2)), style: .continuous)
        var tip = Path(); tip.move(to: pt(m, q.minY)); tip.addCurve(to: pt(m + 16, q.minY + t + 0.5), control1: pt(m + 5, q.minY), control2: pt(m + 8, q.minY + t + 0.5))
        tip.addLine(to: pt(m - 16, q.minY + t + 0.5)); tip.addCurve(to: pt(m, q.minY), control1: pt(m - 8, q.minY + t + 0.5), control2: pt(m - 5, q.minY)); tip.closeSubpath()
        p = p.union(tip); return p
    }
}
struct Glass: ViewModifier {
    var stop: Bool
    func body(content: Content) -> some View {
        let tint = stop ? Color(red: 0.25, green: 0.04, blue: 0.03) : Color(white: 0.1)
        content.background {
            Box().fill(tint).overlay(alignment: .top) {
                if !stop {
                    Ellipse().fill(EllipticalGradient(stops: [.init(color: color(agy[0], 0.42), location: 0), .init(color: color(hex(0x9C73CC), 0.16), location: 0.55), .init(color: .clear, location: 1)]))
                        .frame(width: 230, height: 120).offset(y: -60)
                }
            }.clipShape(Box())
        }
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

struct Words: View {
    var text: String
    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            ForEach(format(text)) { l in
                HStack(alignment: .firstTextBaseline, spacing: 6) {
                    if !l.mark.isEmpty { Text(l.mark).font(mono).foregroundStyle(.white.opacity(0.6)) }
                    Text(l.text).frame(maxWidth: .infinity, alignment: .leading)
                }
            }
        }
    }
}

struct Bubble: View {
    @ObservedObject var comet: Comet
    var body: some View {
        let s = comet.scene, waiting = !comet.pending.isEmpty
        Group {
            if s.busy || waiting { Thought(text: waiting ? comet.pending : !s.now.isEmpty ? s.now : s.steps.last ?? "Thinking…") }
            else { Words(text: s.answer) }
        }
        .padding(.horizontal, 16).padding(.vertical, 12).padding(.top, Box.tail)
        .modifier(Glass(stop: comet.mood == .stop))
        .animation(.spring(response: 0.22, dampingFraction: 0.7), value: s)
        .animation(.spring(response: 0.22, dampingFraction: 0.7), value: comet.pending)
    }
}

// What he said before, newest first. Long ones show three lines; a tap opens them.
struct Earlier: View {
    @ObservedObject var comet: Comet
    @State private var open: Set<String> = []
    private static let clock: DateFormatter = { let f = DateFormatter(); f.dateFormat = "h:mm a"; return f }()
    private static let day: DateFormatter = { let f = DateFormatter(); f.dateFormat = "EEE h:mm a"; return f }()
    static func when(_ ms: Double) -> String { let d = Date(timeIntervalSince1970: ms / 1000); return (Calendar.current.isDateInToday(d) ? clock : day).string(from: d) }
    private func short(_ t: String) -> AttributedString {
        format(t).enumerated().reduce(into: AttributedString()) { out, l in
            if l.offset > 0 { out += AttributedString("\n") }
            if !l.element.mark.isEmpty { var m = AttributedString(l.element.mark + " "); m.font = mono; m.foregroundColor = .white.opacity(0.6); out += m }
            out += l.element.text
        }
    }
    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            HStack {
                Text("Earlier").font(.system(size: 13, weight: .bold, design: .rounded)).foregroundStyle(.white.opacity(0.68))
                Spacer()
                Button { withAnimation(.spring(response: 0.3, dampingFraction: 0.8)) { comet.clearLog() } } label: {
                    Text("Clear").font(.system(size: 13, weight: .bold, design: .rounded)).foregroundStyle(.white)
                        .padding(.horizontal, 14).frame(height: 30).background(.white.opacity(0.16), in: Capsule())
                        .padding(.vertical, 7).contentShape(Rectangle())
                }.buttonStyle(.plain)
            }
            .padding(.leading, 10).padding(.vertical, -4)
            ForEach(comet.earlier) { e in
                VStack(alignment: .leading, spacing: 4) {
                    if open.contains(e.id) { Words(text: e.a) } else { Text(short(e.a)).lineLimit(3).frame(maxWidth: .infinity, alignment: .leading) }
                    Text(Self.when(e.at)).font(.system(size: 12, weight: .medium, design: .rounded)).monospacedDigit().foregroundStyle(.white.opacity(0.6))
                }
                .padding(.horizontal, 14).padding(.vertical, 10)
                .background(.white.opacity(0.1), in: RoundedRectangle(cornerRadius: 18, style: .continuous))
                .contentShape(Rectangle())
                .onTapGesture { withAnimation(.easeOut(duration: 0.2)) { if open.remove(e.id) == nil { open.insert(e.id) } } }
            }
        }
    }
}

// Things he does right away, most used first. "play …" asks for the rest.
struct Learned: View {
    @ObservedObject var comet: Comet
    @Environment(\.dismiss) private var close
    private func face(_ k: Know) -> some View {
        VStack(alignment: .leading, spacing: 2) {
            Text(k.say.prefix(1).uppercased() + k.say.dropFirst()).font(.system(size: 15, weight: .semibold, design: .rounded)).foregroundStyle(.white)
            Text(k.on).font(.system(size: 12, weight: .medium, design: .rounded)).foregroundStyle(.white.opacity(0.62))
        }.frame(maxWidth: .infinity, alignment: .leading)
    }
    var body: some View {
        List(comet.mind.prefix(24)) { k in
            if k.say.hasSuffix("…") {
                let start = k.say.dropLast().trimmingCharacters(in: .whitespaces)
                TextFieldLink(prompt: Text(k.say)) { face(k) } onSubmit: { t in if !t.isEmpty { comet.ask(start + " " + t); close() } }
            } else { Button { comet.ask(k.say); close() } label: { face(k) } }
        }
        .navigationTitle("Learned")
    }
}

// The Mac's battery, drawn like its menu bar: green on power, red at 20% real.
struct MacBattery: View {
    let pct: Int, on: Bool, low: Int
    var body: some View {
        HStack(spacing: 3) {
            Text("\(pct)%").font(.system(size: 12, weight: .semibold, design: .rounded)).monospacedDigit()
            ZStack(alignment: .leading) {
                RoundedRectangle(cornerRadius: 3.5).stroke(.white.opacity(0.45), lineWidth: 1).frame(width: 19, height: 11)
                RoundedRectangle(cornerRadius: 2).fill(on ? Color.green : pct <= low ? Color.red : Color.white)
                    .frame(width: max(2, 15 * Double(min(100, pct)) / 100), height: 7).padding(.leading, 2)
                if on { Image(systemName: "bolt.fill").font(.system(size: 11, weight: .black)).foregroundStyle(.white).shadow(color: .black, radius: 1).frame(width: 19) }
            }
            .overlay(alignment: .trailing) { Capsule().fill(.white.opacity(0.45)).frame(width: 1.5, height: 4).offset(x: 3) }
        }
        .padding(.trailing, 3)
        .accessibilityElement(children: .ignore).accessibilityLabel("Mac battery \(pct) percent\(on ? ", charging" : "")")
    }
}

struct Home: View {
    @StateObject private var comet: Comet
    @ObservedObject private var guide: Guide
    init() { let c = Comet(); _comet = StateObject(wrappedValue: c); _guide = ObservedObject(wrappedValue: c.guide) }
    @Environment(\.scenePhase) private var phase

    @State private var learned = false
    @State private var whereTo = false

    // the round buttons on both sides of him
    private func side(_ icon: String, _ name: String, red: Bool = false) -> some View {
        Image(systemName: icon).font(.system(size: 14, weight: .bold)).foregroundStyle(red ? color(hex(0xFFA8A1)) : .white.opacity(0.85))
            .frame(width: 34, height: 34).background(red ? color(hex(0xFF6B5E), 0.24) : .white.opacity(0.14), in: Circle())
            .frame(width: 44, height: 44).contentShape(Rectangle()).accessibilityLabel(name)
    }
    // Comet on the map: a tap talks, another sends
    private var buddy: some View {
        Ghost(mood: comet.mood, face: comet.face, loud: { comet.loudness }, k: 0.36).allowsHitTesting(false)
            .overlay { Color.clear.frame(width: 52, height: 52).contentShape(Rectangle()).onTapGesture { comet.listen() } }
            .accessibilityLabel(comet.hearing ? "Send" : "Talk to Comet")
    }
    private var words: String {
        if comet.hearing { return "Listening. Tap me to send." }
        if !comet.pending.isEmpty { return comet.pending }
        if comet.scene.busy { return comet.scene.now.isEmpty ? comet.scene.steps.last ?? "Thinking…" : comet.scene.now }
        return comet.answered ? comet.scene.answer.replacingOccurrences(of: "**", with: "") : ""
    }
    private var pills: some View { HStack(spacing: 0) { pill("Maps", icon: "mappin.and.ellipse") { whereTo = true }; if !comet.mind.isEmpty { pill("Learned") { learned = true } }; pill("Off", icon: "power") { comet.turnOff() } } }
    private func pill(_ name: String, icon: String? = nil, _ go: @escaping () -> Void) -> some View {
        Button(action: go) {
            HStack(spacing: 4) {
                if let icon { Image(systemName: icon).font(.system(size: 11, weight: .bold)) }
                Text(name).font(.system(size: 13, weight: .bold, design: .rounded))
            }
            .foregroundStyle(.white.opacity(0.88))
            .padding(.horizontal, 12).frame(height: 32).background(.white.opacity(0.14), in: Capsule()).padding(.vertical, 6).padding(.horizontal, 3).contentShape(Rectangle())
        }.buttonStyle(.plain)
    }

    var body: some View {
        // nothing to show: just Comet, in the middle. Otherwise he sits at the top, his words under him and what he said before under that.
        let busy = comet.scene.busy || !comet.pending.isEmpty, talk = busy || comet.answered
        let alone = comet.hearing || !(talk || !comet.log.isEmpty || guide.trip != nil), low = 0.71   // low: his size at the top
        GeometryReader { room in
            let h = room.size.height, w = room.size.width, top = alone ? (h - 133) / 2 - 12 : 6, seat = 94.0
            ZStack(alignment: .top) {
                Color.clear
                if !alone {
                    ScrollViewReader { scroll in
                        ScrollView {
                            VStack(spacing: 10) {
                                if talk { Bubble(comet: comet) }
                                if guide.trip != nil { SmallWay(guide: guide) }
                                if !busy, guide.trip == nil { pills }
                                if !comet.earlier.isEmpty { Earlier(comet: comet) }
                                if !busy, guide.trip != nil { pills }
                            }
                            .id("top").padding(.horizontal, 6).padding(.top, seat).padding(.bottom, 20)
                        }
                        .scrollIndicators(.hidden)
                        // what scrolls up fades out before it reaches him
                        .mask(VStack(spacing: 0) { Color.clear.frame(height: seat - 10); LinearGradient(colors: [.clear, .black], startPoint: .top, endPoint: .bottom).frame(height: 10); Color.black })
                        .onChange(of: comet.scene.id) { withAnimation { scroll.scrollTo("top", anchor: .top) } }
                        .onChange(of: comet.scene.answer) { withAnimation { scroll.scrollTo("top", anchor: .top) } }
                        .onChange(of: comet.pending) { withAnimation { scroll.scrollTo("top", anchor: .top) } }
                    }
                }
                let _ = comet.face.low = !alone
                Ghost(mood: comet.mood, face: comet.face, loud: { comet.loudness }, k: 0.9, holding: comet.holding, freshAt: comet.freshAt)
                    .scaleEffect(alone ? 1 : low, anchor: .top)
                    .offset(y: top)
                    .allowsHitTesting(false)
                // tap Comet to talk, tap again to send, hold for a new chat
                Color.clear.frame(width: alone ? 130 : 84, height: alone ? 124 : seat).contentShape(Rectangle())
                    .simultaneousGesture(DragGesture(minimumDistance: 6).onChanged { comet.stroke($0, wide: alone ? 130 : 84) }.onEnded { _ in comet.letGo() })
                    .onTapGesture { comet.listen() }
                    .onLongPressGesture(minimumDuration: 0.7) { if !comet.hearing { comet.newChat() } } onPressingChanged: { comet.holding = $0 && !comet.hearing ? Date() : nil }
                    .accessibilityLabel(comet.hearing ? "Send" : "Talk to Comet")
                    .offset(y: alone ? top + 4 : 0)
                if talk, !alone {
                    // tap: voice on or off; hold: another voice
                    side(comet.voiceOn ? "speaker.wave.2.fill" : "speaker.slash.fill", comet.voiceOn ? "Voice on" : "Voice off")
                        .onTapGesture { comet.toggleVoice() }.onLongPressGesture { comet.nextVoice() }
                        .position(x: 32, y: 68)
                    Button { busy ? comet.stop() : comet.dismiss() } label: { side(busy ? "stop.fill" : "xmark", busy ? "Stop" : "Close answer", red: busy) }
                        .buttonStyle(.plain).position(x: w - 32, y: 68)
                }
                if alone, !comet.hearing { pills.position(x: w / 2, y: h - 30) }
            }
        }
        .ignoresSafeArea()
        // level with the clock, on the other side of it
        .overlay(alignment: .topLeading) {
            if let b = comet.bat, !comet.offline { MacBattery(pct: b.p, on: b.c, low: b.low).padding(.leading, 26).padding(.top, 17).ignoresSafeArea().allowsHitTesting(false) }
        }
        .animation(.spring(response: 0.36, dampingFraction: 0.78), value: alone)
        .overlay { if guide.full, guide.trip != nil { BigWay(guide: guide, words: words, passing: comet.answered) { buddy }.transition(.move(edge: .bottom).combined(with: .opacity)) } }
        .sheet(isPresented: $whereTo) { NavigationStack { WhereTo(guide: guide, places: comet.places) } }
        .sheet(isPresented: $learned) { NavigationStack { Learned(comet: comet) } }
        .onAppear {
            comet.wake(true)
            if UserDefaults.standard.integer(forKey: "demo") > 0 { comet.sample() }
            if UserDefaults.standard.integer(forKey: "demo") > 3 { guide.sample(full: UserDefaults.standard.integer(forKey: "demo") == 4) }
            if UserDefaults.standard.bool(forKey: "to") { whereTo = true }   // `-to 1`, to look at it
            if UserDefaults.standard.integer(forKey: "demo") == 3 { learned = true }
            if UserDefaults.standard.bool(forKey: "burst") { Task { try? await Task.sleep(for: .seconds(4)); comet.newChat() } }   // `-burst 1`, to look at it
        }
        .onChange(of: phase) { if phase == .background && !comet.kept { comet.cancelListening() }; comet.wake(phase != .background) }
    }
}

@main struct CometWatch: App {
    var body: some Scene { WindowGroup { Home() } }
}
