// Comet on the wrist: the same Comet as the Mac's, live. Speak to it, watch it work, hear the answer.
// Same sealed relay as the phone's Comet. Pairing is the Island link (…#c=…&k=…), given as pair.txt
// inside the app at build time; never in the repo. Without it the app runs as a demo.
import SwiftUI
import CryptoKit
import AVFoundation
import WatchKit

enum Mood { case idle, listen, think, work, speak }

struct Moment: Equatable {
    var id = "", q = "", answer = "", now = "", ear = "", seen = ""
    var steps: [String] = []
    var busy = false
}

@MainActor final class Comet: NSObject, ObservableObject, AVSpeechSynthesizerDelegate {
    @Published var scene = Moment()
    @Published var pending = ""          // asked here, the Mac has not shown it yet
    @Published var shown = 0             // how much of the answer is typed out so far
    @Published var speaking = false
    @Published var offline = false
    @Published var voiceOn = UserDefaults.standard.object(forKey: "voice") as? Bool ?? true
    private let db = "https://island-remote-5e1662-default-rtdb.asia-southeast1.firebasedatabase.app"
    private var channel = "", key: SymmetricKey?, cid = "", askedAt = Date(), oldID = ""
    private var poll: Task<Void, Never>?, typist: Task<Void, Never>?, pretend: Task<Void, Never>?
    private let voice = AVSpeechSynthesizer()
    private var first = true, watching = Set<String>()

    var paired: Bool { key != nil }
    var mood: Mood {
        if speaking { return .speak }
        if !scene.ear.isEmpty { return .listen }
        if !pending.isEmpty { return .think }
        if scene.busy { return scene.steps.isEmpty ? .think : .work }
        return shown < scene.answer.count ? .speak : .idle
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
        poll?.cancel(); poll = nil
        guard on, paired else { return }
        poll = Task {
            while !Task.isCancelled {
                if let d = await read() { offline = false; take(d) } else if !Task.isCancelled { offline = true }
                try? await Task.sleep(for: .seconds(scene.busy || !pending.isEmpty || !scene.ear.isEmpty ? 1 : 2.5))
            }
        }
    }

    private func take(_ d: [String: Any]) {
        var s = Moment()
        s.id = d["id"] as? String ?? ""; s.q = plain(d["q"]); s.answer = plain(d["answer"]); s.now = plain(d["now"])
        s.ear = d["ear"] as? String ?? ""; s.seen = d["seen"] as? String ?? ""
        s.busy = d["busy"] as? Bool ?? false
        s.steps = (d["steps"] as? [[String: Any]] ?? []).compactMap { $0["t"] as? String }
        // the Mac went to sleep in the middle of something
        if let at = d["at"] as? Double, Date().timeIntervalSince1970 * 1000 - at > 900_000 { s.busy = false; s.ear = "" }
        if !pending.isEmpty, (s.seen == cid && s.id != oldID) || Date().timeIntervalSince(askedAt) > 600 { pending = "" }
        let was = scene
        guard s != was else { return }
        scene = s
        if s.busy { watching.insert(s.id) }
        if first { first = false; shown = s.answer.count; return }   // an old answer is simply there
        if s.id != was.id { hush(); shown = 0 }
        if s.busy && !was.busy { WKInterfaceDevice.current().play(.start) }
        if !s.answer.isEmpty, s.answer != was.answer || s.id != was.id, watching.contains(s.id) { reply(s.answer) }
        else if s.answer != was.answer { shown = s.answer.count }
    }

    private func plain(_ v: Any?) -> String {
        (v as? String ?? "").replacingOccurrences(of: "**", with: "").replacingOccurrences(of: "`", with: "")
    }

    // Typed out on the screen while the voice reads it.
    private func reply(_ text: String) {
        WKInterfaceDevice.current().play(.success)
        typist?.cancel(); shown = 0
        typist = Task {
            while !Task.isCancelled, shown < text.count {
                shown = min(text.count, shown + 2)
                try? await Task.sleep(for: .milliseconds(55))
            }
        }
        if voiceOn { say(text) }
    }

    func say(_ text: String) {
        voice.stopSpeaking(at: .immediate)
        try? AVAudioSession.sharedInstance().setCategory(.playback)
        try? AVAudioSession.sharedInstance().setActive(true)
        let u = AVSpeechUtterance(string: text)
        let english = AVSpeechSynthesisVoice.speechVoices().filter { $0.language.hasPrefix("en") }
        u.voice = english.first { $0.gender == .male && $0.quality != .default } ?? english.first { $0.gender == .male } ?? AVSpeechSynthesisVoice(language: "en-US")
        speaking = true
        voice.speak(u)
    }
    func hush() { voice.stopSpeaking(at: .immediate); speaking = false; typist?.cancel(); shown = scene.answer.count }
    func toggleVoice() {
        voiceOn.toggle(); UserDefaults.standard.set(voiceOn, forKey: "voice")
        if !voiceOn { voice.stopSpeaking(at: .immediate); speaking = false }
    }
    nonisolated func speechSynthesizer(_ s: AVSpeechSynthesizer, didFinish u: AVSpeechUtterance) { Task { @MainActor in self.speaking = false } }

    func ask(_ text: String) {
        let q = text.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !q.isEmpty else { return }
        hush(); pending = q; oldID = scene.id; askedAt = Date(); cid = UUID().uuidString
        guard paired else { return demo(q) }
        Task { if await !send(["do": "ask", "text": q]) { pending = ""; offline = true; WKInterfaceDevice.current().play(.failure) } }
    }

    func stop() {
        hush(); pending = ""; pretend?.cancel()
        if paired { Task { await send(["do": "stop"]) } } else { scene.busy = false }
    }

    private func demo(_ q: String) {
        first = false
        pretend?.cancel()
        pretend = Task {
            var d: [String: Any] = ["id": cid, "q": q, "busy": true, "seen": cid]
            try? await Task.sleep(for: .seconds(1))
            for n in 1...3 {
                if Task.isCancelled { return }
                d["steps"] = ["Looking at your screen", "Opening Chrome", "Reading the page"].prefix(n).map { ["t": $0] }
                take(d)
                try? await Task.sleep(for: .seconds(2))
            }
            if Task.isCancelled { return }
            d["busy"] = false; d["answer"] = "This is a demo. Pair the watch to reach your Mac."
            take(d)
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

private let blue = Color(red: 0.26, green: 0.52, blue: 0.96), red = Color(red: 0.92, green: 0.26, blue: 0.21)
private let yellow = Color(red: 0.98, green: 0.74, blue: 0.02), green = Color(red: 0.20, green: 0.66, blue: 0.33)
private let ink = Color(red: 0.05, green: 0.08, blue: 0.19)

// The little alien: floats, ripples, blinks, looks around, and moves its mouth when it talks.
struct Ghost: View {
    var mood: Mood
    var body: some View {
        TimelineView(.animation(minimumInterval: 1 / 30)) { line in
            Canvas { g, size in
                let t = line.date.timeIntervalSinceReferenceDate
                let speed: Double = mood == .work ? 9 : mood == .speak ? 6 : mood == .listen ? 5 : 2.4
                let w = 62.0, h = 68.0
                let cx = size.width / 2 + (mood == .work ? sin(t * 4.5) * 6 : mood == .think ? sin(t * 1.8) * 3 : 0)
                let cy = size.height / 2 - 4 + sin(t * speed * 0.8) * (mood == .work ? 4 : 3)
                if mood == .listen {
                    for i in 0..<3 {
                        let p = (t * 0.9 + Double(i) / 3).truncatingRemainder(dividingBy: 1)
                        let r = 30 + p * 22
                        g.stroke(Path(ellipseIn: CGRect(x: cx - r, y: cy - r, width: r * 2, height: r * 2)), with: .color(blue.opacity(1 - p)), lineWidth: 2)
                    }
                }
                let squash = 1 + sin(t * speed) * (mood == .idle ? 0.025 : 0.06)
                let ww = w / squash, hh = h * squash
                let left = cx - ww / 2, top = cy - hh / 2, foot = top + hh - 6
                var skin = Path()
                skin.move(to: CGPoint(x: left, y: foot))
                skin.addCurve(to: CGPoint(x: cx, y: top), control1: CGPoint(x: left, y: top + hh * 0.2), control2: CGPoint(x: left + ww * 0.14, y: top))
                skin.addCurve(to: CGPoint(x: left + ww, y: foot), control1: CGPoint(x: left + ww * 0.86, y: top), control2: CGPoint(x: left + ww, y: top + hh * 0.2))
                for i in 1...36 {
                    let f = Double(i) / 36
                    skin.addLine(to: CGPoint(x: left + ww * (1 - f), y: foot + abs(sin(f * .pi * 3 + sin(t * speed) * 0.5)) * 7))
                }
                skin.closeSubpath()
                // four soft colour pools turning inside the body (the watch paints a conic gradient as one flat colour)
                var paint = g
                paint.clip(to: skin)
                paint.fill(skin, with: .color(blue))
                let turn = t * (mood == .idle ? 0.25 : 1.4)
                for (i, c) in [green, yellow, red].enumerated() {
                    let a = turn + [-1.57, 3.14, 1.57][i]
                    let p = CGPoint(x: cx + cos(a) * ww * 0.45, y: cy + sin(a) * hh * 0.42)
                    paint.fill(skin, with: .radialGradient(Gradient(colors: [c, c.opacity(0)]), center: p, startRadius: 6, endRadius: 46))
                }
                g.fill(Path(ellipseIn: CGRect(x: left + ww * 0.2, y: top + hh * 0.1, width: ww * 0.22, height: hh * 0.12)), with: .color(.white.opacity(0.35)))

                let blink = t.truncatingRemainder(dividingBy: 3.7) < 0.14 ? 0.15 : 1.0
                var lx = sin(t * 0.7) * 1.5, ly = 0.0
                if mood == .think { lx = sin(t * 1.8) * 2.5; ly = -2.5 }
                if mood == .work { lx = sin(t * 4.5) * 2.5; ly = 2 }
                let big = mood == .listen ? 1.2 : 1.0
                let ey = top + hh * 0.42
                for side in [-1.0, 1.0] {
                    let ex = cx + side * 11
                    let eh = 16 * big * blink, ew = 12 * big
                    g.fill(Path(ellipseIn: CGRect(x: ex - ew / 2, y: ey - eh / 2, width: ew, height: eh)), with: .color(.white))
                    g.fill(Path(ellipseIn: CGRect(x: ex - 3.5 + lx, y: ey - eh * 0.34 + ly * blink, width: 7, height: eh * 0.68)), with: .color(ink))
                }
                if mood == .speak {
                    let m = 3 + abs(sin(t * 11) * sin(t * 4.3)) * 9
                    g.fill(Path(ellipseIn: CGRect(x: cx - 6, y: ey + 13, width: 12, height: m)), with: .color(ink))
                }
                if mood == .think || mood == .work {
                    for i in 0..<3 {
                        let y = size.height - 8 - max(0, sin(t * 6 - Double(i) * 0.8)) * 4
                        g.fill(Path(ellipseIn: CGRect(x: cx - 11 + Double(i) * 9, y: y, width: 5, height: 5)), with: .color(.white.opacity(0.7)))
                    }
                }
            }
        }
        .frame(height: 100)
        .accessibilityHidden(true)
    }
}

struct Home: View {
    @StateObject private var comet = Comet()
    @Environment(\.scenePhase) private var phase

    var body: some View {
        let s = comet.scene, waiting = !comet.pending.isEmpty
        let steps = Array(s.steps.suffix(2))
        ScrollViewReader { scroll in
            ScrollView {
                VStack(spacing: 8) {
                    Ghost(mood: comet.mood).id("top")
                        .onTapGesture { if comet.speaking { comet.hush() } else if !s.answer.isEmpty { comet.say(s.answer) } }
                    if !s.ear.isEmpty { Text("Listening…").font(.headline) }
                    let q = waiting ? comet.pending : s.q
                    if !q.isEmpty {
                        Text(q).font(.footnote).lineLimit(s.busy || waiting ? 1 : 3).padding(8).frame(maxWidth: .infinity, alignment: .leading)
                            .background(blue.opacity(0.35), in: RoundedRectangle(cornerRadius: 12))
                    }
                    if waiting {
                        Text("Sending…").font(.footnote).foregroundStyle(.secondary)
                    } else if s.busy {
                        ForEach(Array(steps.enumerated()), id: \.offset) { i, step in
                            Text(step).font(.footnote).lineLimit(2).foregroundStyle(i == steps.count - 1 ? .primary : .secondary)
                                .frame(maxWidth: .infinity, alignment: .leading)
                        }
                        if !s.now.isEmpty { Text(s.now).font(.footnote).foregroundStyle(.secondary) }
                    } else if !s.answer.isEmpty {
                        Text(String(s.answer.prefix(comet.shown))).frame(maxWidth: .infinity, alignment: .leading)
                    }
                    if comet.offline { Text("Can't reach your Mac.").font(.footnote).foregroundStyle(.orange) }
                    TextFieldLink(prompt: Text("Ask Comet")) { Label("Ask Comet", systemImage: "mic.fill") } onSubmit: { comet.ask($0) }
                        .buttonStyle(.borderedProminent)
                    if s.busy || waiting { Button("Stop", role: .destructive) { comet.stop() } }
                    Button { comet.toggleVoice() } label: { Label(comet.voiceOn ? "Voice on" : "Voice off", systemImage: comet.voiceOn ? "speaker.wave.2.fill" : "speaker.slash.fill") }
                        .font(.footnote)
                }
                .padding(.horizontal, 8)
            }
            .onChange(of: s.id) { withAnimation { scroll.scrollTo("top", anchor: .top) } }
        }
        .onAppear { comet.wake(true) }
        .onChange(of: phase) { comet.wake(phase != .background) }
    }
}

@main struct CometWatch: App {
    var body: some Scene { WindowGroup { Home() } }
}
