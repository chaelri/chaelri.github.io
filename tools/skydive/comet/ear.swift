// Hears Charlie: cuts the mic into utterances, looks for the name, then turns the request into text.
// All on this Mac, through the same two Whisper servers the island uses.
import AVFoundation
import CoreAudio
import Foundation

enum Whisper {
    static let fast = 8179, best = 8178
    static let dir = NSHomeDirectory() + "/whisper-models/"
    // Leading with commands ("Comet, use Claude now") makes Whisper invent them out of plain noise, so this only teaches spelling.
    static let hint = "Hey Comet. Taglish: buksan mo ang YouTube, i-play mo, paki, tapos, type ko lang muna, Claude, Gemini."
    static func start() {
        for (port, model) in [(fast, "ggml-small-q5_1.bin"), (best, "ggml-large-v3-turbo-q5_0.bin")] {
            var r = URLRequest(url: URL(string: "http://127.0.0.1:\(port)/")!); r.timeoutInterval = 1
            URLSession.shared.dataTask(with: r) { _, resp, _ in
                guard resp == nil else { return }
                let p = Process(); p.executableURL = URL(fileURLWithPath: "/opt/homebrew/bin/whisper-server")
                p.arguments = ["-m", dir + model, "--host", "127.0.0.1", "--port", "\(port)", "-l", "auto", "-nt", "--prompt", hint]
                p.standardOutput = FileHandle.nullDevice; p.standardError = FileHandle.nullDevice
                try? p.run()
            }.resume()
        }
    }
    static func wav(_ s: [Float]) -> Data {
        var d = Data()
        func u32(_ v: Int) { withUnsafeBytes(of: UInt32(v).littleEndian) { d.append(contentsOf: $0) } }
        func u16(_ v: Int) { withUnsafeBytes(of: UInt16(v).littleEndian) { d.append(contentsOf: $0) } }
        d.append(Data("RIFF".utf8)); u32(36 + s.count * 2); d.append(Data("WAVEfmt ".utf8)); u32(16); u16(1); u16(1); u32(16000); u32(32000); u16(2); u16(16)
        d.append(Data("data".utf8)); u32(s.count * 2)
        s.map { Int16(max(-1, min(1, $0)) * 32767).littleEndian }.withUnsafeBytes { d.append(contentsOf: $0) }
        return d
    }
    static func text(_ s: [Float], port: Int, done: @escaping (String?) -> Void) {
        let b = "comet-\(UUID().uuidString)"
        var r = URLRequest(url: URL(string: "http://127.0.0.1:\(port)/inference")!); r.httpMethod = "POST"; r.timeoutInterval = 20
        r.setValue("multipart/form-data; boundary=\(b)", forHTTPHeaderField: "Content-Type")
        var body = Data()
        for (k, v) in ["response_format": "json", "temperature": "0.0", "prompt": hint] { body.append(Data("--\(b)\r\nContent-Disposition: form-data; name=\"\(k)\"\r\n\r\n\(v)\r\n".utf8)) }
        body.append(Data("--\(b)\r\nContent-Disposition: form-data; name=\"file\"; filename=\"a.wav\"\r\nContent-Type: audio/wav\r\n\r\n".utf8))
        body.append(wav(s)); body.append(Data("\r\n--\(b)--\r\n".utf8)); r.httpBody = body
        URLSession.shared.dataTask(with: r) { d, _, _ in
            guard let d, let j = try? JSONSerialization.jsonObject(with: d) as? [String: Any], let t = j["text"] as? String else { return done(nil) }
            let c = t.replacingOccurrences(of: #"\[[A-Z_ ]+\]|\([a-z ]+\)|\*[a-z ]+\*"#, with: "", options: [.regularExpression, .caseInsensitive]).split(whereSeparator: \.isWhitespace).joined(separator: " ")
            // what Whisper writes when there was nothing to hear
            let empty = c.range(of: #"^(you|thank you|thanks for watching|bye|i-?play mo|www\S*)?[.! ]*$"#, options: [.regularExpression, .caseInsensitive]) != nil
            done(empty ? "" : c)
        }.resume()
    }
}

// The name, and what was said after it. nil when it was not called.
enum Name {
    static func find(_ t: String, start: Bool, more: Bool) -> String? {
        func after(_ p: String) -> String? {
            guard let re = try? NSRegularExpression(pattern: p, options: .caseInsensitive), let m = re.firstMatch(in: t, range: NSRange(t.startIndex..., in: t)), let r = Range(m.range, in: t) else { return nil }
            return String(t[r.upperBound...]).trimmingCharacters(in: CharacterSet(charactersIn: " ,.:;!?-"))
        }
        let like = "(?:comet|komet|commet|comment|commit|comit)"
        if let r = after("\\b(?:hey|hi|okay|ok|uy|oy)\\W+\(like)\\b") { return r }
        // in the middle of other sound: only where a sentence starts, and "Comment" only when called out with a pause
        if let r = after("(?:^|[.!?…-])\\W*(?:(?:comet|komet|commet)\\b|(?:comment|commit|comit)[,.!:])") { return r.isEmpty && more && !t.lowercased().contains("comet") ? nil : r }
        guard start else { return nil }
        if let r = after("^\\W*(?:comet|komet|commet)\\b") { return r }
        // "Comment" is how it often hears Comet, but "comment down below" is a YouTuber
        guard let r = after("^\\W*(?:comment|commit|comit)\\b(?!\\W*(?:on|down|below|section|sections|the|to|in|and|this|that|your|if|or|is|was|for|a|with|it|here|what)\\b)") else { return nil }
        return r.isEmpty && more ? nil : r
    }
}

final class Ear {
    let q = DispatchQueue(label: "comet.ear")
    var onWake: () -> Void = {}, onPartial: (String) -> Void = { _ in }, onFinal: (String, Bool) -> Void = { _, _ in }, onNothing: () -> Void = {}, onSent: () -> Void = {}, onLevel: (Float) -> Void = { _ in }
    var log: (String) -> Void = { _ in }, onAlive: (Float) -> Void = { _ in }
    private var alive: [Float]? = []
    func check() { q.async { self.alive = [] } }
    private var pre: [[Float]] = [], seg: [Float] = [], rest: [Float] = []
    private var inSeg = false, trimmed = false, loud = 0, quiet = 0, checked = 0, busy = false, id = 0
    private var command = false, called = false, deadline = 0, clock = 0, floor: Float = 0.004, deaf = false
    private var words = 0, grewAt = 0, peak: Float = 0
    private let sec = 16000, step = 480

    // Listen for a request right now, no name needed.
    func open(_ seconds: Double) { q.async { self.command = true; self.called = false; self.deadline = self.clock + Int(seconds * 16000) } }
    func cancel() { q.async { self.command = false; self.reset() } }
    func setDeaf(_ d: Bool) { q.async { self.deaf = d; self.reset() } }
    private func reset() { inSeg = false; seg = []; pre = []; loud = 0; quiet = 0; checked = 0; trimmed = false; id += 1; busy = false; words = 0; grewAt = 0; peak = 0 }

    func feed(_ s: [Float]) {
        q.async {
            self.rest += s
            var i = 0
            while self.rest.count - i >= self.step { self.frame(Array(self.rest[i..<i + self.step])); i += self.step }
            self.rest.removeFirst(i)
        }
    }
    private func frame(_ f: [Float]) {
        clock += step
        let rms = (f.reduce(0) { $0 + $1 * $1 } / Float(step)).squareRoot()
        if alive != nil { alive!.append(rms); if alive!.count == 70 { onAlive(alive!.max()!); alive = nil } }
        floor = rms < floor ? floor * 0.8 + rms * 0.2 : min(0.03, floor * 1.0008 + 0.0000005)
        if deaf { return }
        // a TV or a fan is much quieter than someone talking to the Mac
        if inSeg { peak = max(peak * 0.9995, rms) }
        let on = rms > max(0.005, floor * 2.6, inSeg && command ? peak * 0.12 : 0)
        if command { onLevel(min(1, rms * 9)) }
        guard inSeg else {
            pre.append(f); if pre.count > 12 { pre.removeFirst() }
            loud = on ? loud + 1 : 0
            if loud >= 3 { inSeg = true; seg = pre.flatMap { $0 }; quiet = 0; checked = 0; trimmed = false; id += 1; busy = false; words = 0; grewAt = 0; peak = 0 }
            else if command, clock > deadline { command = false; onNothing() }
            return
        }
        seg += f; quiet = on ? 0 : quiet + step
        if command {
            if quiet > Int(1.2 * 16000) || seg.count > 40 * sec { finish(seg) }
            // called, but no request came, only noise
            else if words == 0, seg.count > 8 * sec { reset() }   // long sound without words: start clean
            else if words == 0, clock > deadline { command = false; reset(); onNothing() }
            else if seg.count - checked > sec * 2 / 5, !busy, quiet < sec / 2 {
                checked = seg.count; busy = true
                let me = id, strip = called, at = seg.count
                Whisper.text(seg, port: Whisper.fast) { t in self.q.async {
                    guard me == self.id else { return }
                    self.busy = false
                    guard let t, !t.isEmpty, self.command else { return }
                    let said = strip ? Name.find(t, start: true, more: true) ?? t : t, n = said.split(separator: " ").count
                    // done when the words stop, even if the room does not
                    if n > self.words { self.words = n; self.grewAt = at }
                    else if n > 0, at - self.grewAt > self.sec * 5 / 4 { return self.finish(self.seg) }
                    self.onPartial(said)
                } }
            }
            return
        }
        if seg.count > 6 * sec { seg.removeFirst(seg.count - 3 * sec); checked = min(checked, seg.count); trimmed = true }
        let ended = quiet > Int(0.8 * 16000)
        // long unbroken sound is music or a video: look less often
        if ended || (!busy && seg.count >= sec && seg.count - checked > (trimmed ? 3 * sec / 2 : 2 * sec / 3)) {
            checked = seg.count; busy = true
            let me = id, snap = seg, start = !trimmed
            Whisper.text(snap, port: Whisper.fast) { t in self.q.async {
                if me == self.id { self.busy = false }
                guard let t, !t.isEmpty, !self.command, !self.deaf else { return }
                self.log("heard: \(t)")
                guard let r = Name.find(t, start: start, more: !ended) else { return }
                self.command = true; self.called = true; self.deadline = self.clock + 7 * self.sec
                self.words = r.split(separator: " ").count; self.grewAt = snap.count; self.peak = 0
                self.onWake()
                if !r.isEmpty { self.onPartial(r) }
                if ended { if r.isEmpty { self.called = false } else { self.finish(snap) } }
            } }
        }
        if ended { inSeg = false; seg = []; pre = []; loud = 0 }
    }
    private func finish(_ s: [Float]) {
        let strip = called
        command = false; reset(); onSent()
        Whisper.text(s, port: Whisper.best) { t in self.q.async {
            var r = t ?? ""
            let after = Name.find(r, start: true, more: false), named = strip || after != nil
            r = after ?? r
            if !r.isEmpty { return self.onFinal(r, named) }
            // only the name so far: wait for the rest
            guard named else { return self.onNothing() }
            self.command = true; self.called = false; self.deadline = self.clock + 7 * self.sec
        } }
    }
}

final class Mic {
    let engine = AVAudioEngine(), ear: Ear
    var seen: NSObjectProtocol?
    init(_ e: Ear) { ear = e }
    // Always the Mac's own mic: listening through AirPods would drop their music to phone quality.
    static func builtIn() -> AudioDeviceID? {
        var a = AudioObjectPropertyAddress(mSelector: kAudioHardwarePropertyDevices, mScope: kAudioObjectPropertyScopeGlobal, mElement: 0), n: UInt32 = 0
        AudioObjectGetPropertyDataSize(AudioObjectID(kAudioObjectSystemObject), &a, 0, nil, &n)
        var ids = [AudioDeviceID](repeating: 0, count: Int(n) / 4)
        AudioObjectGetPropertyData(AudioObjectID(kAudioObjectSystemObject), &a, 0, nil, &n, &ids)
        return ids.first { d in
            var t: UInt32 = 0, s: UInt32 = 4
            var p = AudioObjectPropertyAddress(mSelector: kAudioDevicePropertyTransportType, mScope: kAudioObjectPropertyScopeGlobal, mElement: 0)
            AudioObjectGetPropertyData(d, &p, 0, nil, &s, &t)
            var i = AudioObjectPropertyAddress(mSelector: kAudioDevicePropertyStreams, mScope: kAudioDevicePropertyScopeInput, mElement: 0), z: UInt32 = 0
            AudioObjectGetPropertyDataSize(d, &i, 0, nil, &z)
            return t == kAudioDeviceTransportTypeBuiltIn && z > 0
        }
    }
    static func converter(_ from: AVAudioFormat) -> (AVAudioConverter, AVAudioFormat)? {
        let to = AVAudioFormat(commonFormat: .pcmFormatFloat32, sampleRate: 16000, channels: 1, interleaved: false)!
        return AVAudioConverter(from: from, to: to).map { ($0, to) }
    }
    static func convert(_ b: AVAudioPCMBuffer, _ c: (AVAudioConverter, AVAudioFormat)) -> [Float] {
        guard let o = AVAudioPCMBuffer(pcmFormat: c.1, frameCapacity: AVAudioFrameCount(Double(b.frameLength) * 16000 / b.format.sampleRate) + 64) else { return [] }
        var given = false
        c.0.convert(to: o, error: nil) { _, s in if given { s.pointee = .noDataNow; return nil }; given = true; s.pointee = .haveData; return b }
        return Array(UnsafeBufferPointer(start: o.floatChannelData![0], count: Int(o.frameLength)))
    }
    func start() throws {
        let i = engine.inputNode
        if var d = Mic.builtIn(), let u = i.audioUnit { AudioUnitSetProperty(u, kAudioOutputUnitProperty_CurrentDevice, kAudioUnitScope_Global, 0, &d, 4) }
        let f = i.inputFormat(forBus: 0)
        guard f.sampleRate > 0, let c = Mic.converter(f) else { throw NSError(domain: "comet", code: 1, userInfo: [NSLocalizedDescriptionKey: "no microphone"]) }
        i.removeTap(onBus: 0)
        i.installTap(onBus: 0, bufferSize: 2048, format: f) { [ear] b, _ in ear.feed(Mic.convert(b, c)) }
        engine.prepare(); try engine.start()
        if seen == nil { seen = NotificationCenter.default.addObserver(forName: .AVAudioEngineConfigurationChange, object: engine, queue: .main) { [weak self] _ in
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.5) { if self?.wanted == true { try? self?.start() } } } }
        wanted = true
    }
    var wanted = false
    func stop() { wanted = false; engine.inputNode.removeTap(onBus: 0); engine.stop() }
}
