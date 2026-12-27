// Hears Charlie: cuts the mic into utterances, looks for the name, then turns the request into text.
// All on this Mac, through the same two Whisper servers the island uses.
import AVFoundation
import CoreAudio
import Foundation

enum Whisper {
    static let fast = 8179, best = 8178
    static let dir = NSHomeDirectory() + "/whisper-models/"
    // Leading with commands ("Comet, use Claude now") makes Whisper invent them out of plain noise, so this only teaches spelling.
    static let hint = "Hey Comet. Claude, Gemini, YouTube."   // names only: any sentence here comes back as words he never said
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
            let c = t.replacingOccurrences(of: #"\bTaglish:|\[[A-Z_ ]+\]|\([a-z ]+\)|\*[a-z ]+\*"#, with: "", options: [.regularExpression, .caseInsensitive]).split(whereSeparator: \.isWhitespace).joined(separator: " ")
            // what Whisper writes when there was nothing to hear
            let empty = c.range(of: #"^(you|thank you|thanks for watching|bye|i-?play mo|www\S*)?[.! ]*$"#, options: [.regularExpression, .caseInsensitive]) != nil
            done(empty ? "" : c)
        }.resume()
    }
}

// Was it called, and how? The name counts anywhere in a sentence.
enum Call: Equatable {
    case none
    case bare            // "Comet?"
    case direct(String)  // "Comet, open YouTube": what came after
    case mid(String)     // "open YouTube for me, Comet", or only talking about it: everything around the name
}
enum Name {
    // Whisper often writes Comet as "Comment" or "Commit", which people also really say, so those need more proof
    static let exact = "(?:comet|komet|commet)", like = "(?:comment|commit|comit)", open = "(?:^|[.!?…-]\\s*)\\W*"
    static let about = "(?!['’]s\\b|\\s+(?:is|was|has|had|does|did|will|says|said|and|or|ay|yung)\\b)"
    // cut: the sound starts in the middle of something. more: he may still be talking.
    static func call(_ t: String, cut: Bool = false, more: Bool = false) -> Call {
        var before = ""
        func after(_ p: String) -> String? {
            guard let re = try? NSRegularExpression(pattern: p, options: .caseInsensitive), let m = re.firstMatch(in: t, range: NSRange(t.startIndex..., in: t)), let r = Range(m.range, in: t) else { return nil }
            before = String(t[..<r.lowerBound]).trimmingCharacters(in: CharacterSet.alphanumerics.inverted)
            return String(t[r.upperBound...]).trimmingCharacters(in: CharacterSet(charactersIn: " ,.:;!?-…"))
        }
        // "stop comet" and nothing else always counts, also when Whisper writes it as "stop comment"
        if t.range(of: "^\\W*(?:(?:hey|okay|ok|sige)\\W+)?(?:stop|tama na)(?:\\W+na)?\\W+(?:\(exact)|\(like)s?)(?:\\W+(?:please|na))?\\W*$", options: [.regularExpression, .caseInsensitive]) != nil { return .direct("stop") }
        // "What time is it? Comet." is one request, however Whisper puts the full stop
        func direct(_ r: String) -> Call { !r.isEmpty ? .direct(r) : before.isEmpty || more ? .bare : .mid(t) }
        if let r = after("\\b(?:hey|hi|uy|oy|yo)\\W+(?:\(exact)|\(like))\\b") ?? after("\\b(?:ok|okay)\\W+\(exact)\\b") { return direct(r) }
        if let r = after("\(open)\(exact)\\b\(about)") { return direct(r) }
        if let r = after("\(cut ? "[.!?…-]\\s*\\W*" : open)\(like)[,.!:?]"), !(r.isEmpty && more) { return direct(r) }
        if !cut, let r = after("^\\W*\(like)\\b(?!\\W*(?:on|down|below|section|sections|the|to|in|and|this|that|your|if|or|is|was|for|a|with|it|here|what|changes|message)\\b)"), !(r.isEmpty && more) { return direct(r) }
        if after("\\b\(exact)\\b") != nil || !more && after(",\\s*\(like)\\W*$") != nil { return .mid(t) }
        return .none
    }
    // The one sentence that holds the name, without it: "okay stop na, Comet" is still just "okay stop na".
    static func sentence(_ t: String) -> String {
        let parts = t.replacingOccurrences(of: "([.!?…])\\s+", with: "$1\n", options: .regularExpression).components(separatedBy: "\n")
        let one = parts.last { $0.range(of: "\\b(?:\(exact)|\(like))\\b", options: [.regularExpression, .caseInsensitive]) != nil } ?? t
        func bare(_ x: String) -> String { x.replacingOccurrences(of: "\\W*\\b(?:\(exact)|\(like))\\b\\W*", with: " ", options: [.regularExpression, .caseInsensitive]).trimmingCharacters(in: CharacterSet(charactersIn: " ,.:;!?-…")) }
        // "What time is it? Comet.": the name stands alone, so the request is what came before it
        let own = bare(one); return own.isEmpty ? bare(t) : own
    }
}

final class Ear {
    let q = DispatchQueue(label: "comet.ear")
    var onWake: () -> Void = {}, onPartial: (String, Float) -> Void = { _, _ in }, onFinal: (Call, String, Float, [Float]) -> Void = { _, _, _, _ in }, onNothing: () -> Void = {}, onSent: (Bool) -> Void = { _ in }, onLevel: (Float) -> Void = { _ in }
    var log: (String) -> Void = { _ in }, trace: (String) -> Void = { _ in }, onAlive: (Float) -> Void = { _ in }
    private var alive: [Float]? = []
    func check() { q.async { self.alive = [] } }
    private var pre: [[Float]] = [], seg: [Float] = [], rest: [Float] = []
    private var inSeg = false, trimmed = false, loud = 0, quiet = 0, checked = 0, busy = false, id = 0
    private var command = false, called = false, allowStop = false, deadline = 0, clock = 0, floor: Float = 0.004, deaf = false
    private var words = 0, grewAt = 0, peak: Float = 0, gen = 0
    private(set) var pending = 0   // pieces still being written down
    private let sec = 16000, step = 480

    // Listen for a request right now, no name needed.
    func open(_ seconds: Double, explicit: Bool = false) { q.async { self.command = true; self.called = explicit; self.deadline = self.clock + Int(seconds * 16000) } }
    func setAllowStop(_ v: Bool) { q.async { self.allowStop = v } }
    // Charlie clicked: he is done talking, take what was heard now.
    func done() { q.async {
        if self.command, self.inSeg, self.seg.count > self.sec / 2 { return self.finish(self.seg, clicked: true) }
        self.command = false; self.reset(); if self.pending == 0 { self.onNothing() }
    } }
    func cancel() { q.async { self.gen += 1; self.command = false; self.reset() } }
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
                    _ = strip
                    let said = t, n = said.split(separator: " ").count
                    // done when the words stop, even if the room does not
                    if n > self.words { self.words = n; self.grewAt = at }
                    else if n > 0, at - self.grewAt > self.sec * 5 / 4 { return self.finish(self.seg) }
                    self.onPartial(said, self.peak)
                } }
            }
            return
        }
        // keep the last breath of talk, so "..., Comet" at the end still has its request
        if seg.count > 15 * sec { let n = seg.count - 12 * sec; seg.removeFirst(n); checked = max(0, checked - n); trimmed = true }
        let ended = quiet > Int(0.8 * 16000), long = seg.count > 5 * sec
        // long unbroken sound is music, a video or a conversation: look less often, and only at the newest part
        if ended || (!busy && seg.count >= sec && seg.count - checked > (long ? 3 * sec / 2 : 2 * sec / 3)) {
            checked = seg.count; busy = true
            let me = id, snap = seg, was = trimmed
            Whisper.text(long ? Array(seg.suffix(4 * sec)) : snap, port: Whisper.fast) { t in self.q.async {
                if me == self.id { self.busy = false }
                guard let t, !t.isEmpty, !self.command, !self.deaf else { return }
                self.log("heard: \(t)")
                let c = Name.call(t, cut: long || was, more: !ended)
                if c == .none {
                    // While Comet is busy working quietly, bare "stop"/"cancel" still works without waking on normal talk.
                    if self.allowStop, ended {
                        let clean = t.trimmingCharacters(in: CharacterSet(charactersIn: " ,.!?"))
                        let rms = (snap.reduce(0) { $0 + $1 * $1 } / Float(max(1, snap.count))).squareRoot()
                        if rms >= 0.014, clean.range(of: #"^(please |okay |ok |sige |hey )*(stop|cancel|never ?mind|tama na|itigil mo|wag na|huwag na)( it| that| na| muna| please)*$"#, options: [.regularExpression, .caseInsensitive]) != nil {
                            return self.onFinal(.direct(clean), clean, rms, snap)
                        }
                    }
                    return
                }
                self.command = true; self.called = true; self.deadline = self.clock + 7 * self.sec
                self.words = c == .bare ? 0 : t.split(separator: " ").count; self.grewAt = me == self.id ? self.seg.count : 0; self.peak = 0
                self.onWake()
                if ended { if c == .bare { self.called = false } else { self.finish(snap) } }
            } }
        }
        if ended { inSeg = false; seg = []; pre = []; loud = 0 }
    }
    private func finish(_ s: [Float], clicked: Bool = false) {
        let strip = called
        // a pause only ends a piece: keep listening while it is written down, so nothing he says meanwhile is lost
        reset(); command = !clicked; called = false; deadline = clock + 7 * sec
        pending += 1; let g = gen
        onSent(strip || clicked)
        let rms = (s.reduce(0) { $0 + $1 * $1 } / Float(max(1, s.count))).squareRoot()
        Whisper.text(s, port: Whisper.best) { t in self.q.async {
            self.pending -= 1
            guard g == self.gen else { return }
            let c = Name.call(t ?? ""), kind = "\(c)".prefix { $0 != "(" }
            self.trace("\(kind), \(t == nil ? "no answer from Whisper" : "\(t!.split(separator: " ").count) words"), \(String(format: "%.1f", Double(s.count) / 16000))s of sound, level \(String(format: "%.4f", rms))")
            let t = t ?? ""
            // the small model heard the name but the big one wrote something else: let the agent judge it
            if !t.isEmpty, c != .bare { return self.onFinal(c == .none && strip ? .mid(t) : c, t, rms, s) }
            // only the name so far: wait for the rest
            if clicked { return self.onNothing() }
            guard strip || c == .bare else { if self.inSeg, self.command { return }; self.command = false; return self.onNothing() }
            self.command = true; self.called = false; self.deadline = self.clock + 7 * self.sec
        } }
    }
}

final class Mic {
    let engine = AVAudioEngine(), ear: Ear
    var seen: NSObjectProtocol?
    init(_ e: Ear) { ear = e }
    // True when another app (YouTube, Netflix, etc.) is playing audio through the speakers.
    static var cancelling = false
    // The Mac's own sound only gets in the way on the speakers with no canceller.
    static func drowned() -> Bool { !cancelling && onSpeakers() && speakerPlaying() }
    static func speakerPlaying() -> Bool {
        let sys = AudioObjectID(kAudioObjectSystemObject)
        var a = AudioObjectPropertyAddress(mSelector: kAudioHardwarePropertyProcessObjectList, mScope: kAudioObjectPropertyScopeGlobal, mElement: 0), n: UInt32 = 0
        guard AudioObjectGetPropertyDataSize(sys, &a, 0, nil, &n) == noErr, n > 0 else { return false }
        var ids = [AudioObjectID](repeating: 0, count: Int(n) / 4)
        guard AudioObjectGetPropertyData(sys, &a, 0, nil, &n, &ids) == noErr else { return false }
        func read(_ o: AudioObjectID, _ sel: AudioObjectPropertySelector) -> UInt32 {
            var p = AudioObjectPropertyAddress(mSelector: sel, mScope: kAudioObjectPropertyScopeGlobal, mElement: 0), v: UInt32 = 0, z: UInt32 = 4
            return AudioObjectGetPropertyData(o, &p, 0, nil, &z, &v) == noErr ? v : 0
        }
        return ids.contains { read($0, kAudioProcessPropertyIsRunningOutput) != 0 && read($0, kAudioProcessPropertyPID) != UInt32(getpid()) }
    }
    // Echo cancelling takes the Mac's own sound out of the mic. Only for the built-in mic and speakers: with headphones there is no echo.
    static func onSpeakers() -> Bool {
        [kAudioHardwarePropertyDefaultInputDevice, kAudioHardwarePropertyDefaultOutputDevice].allSatisfy { sel in
            var a = AudioObjectPropertyAddress(mSelector: sel, mScope: kAudioObjectPropertyScopeGlobal, mElement: 0), d = AudioObjectID(0), z: UInt32 = 4
            guard AudioObjectGetPropertyData(AudioObjectID(kAudioObjectSystemObject), &a, 0, nil, &z, &d) == noErr else { return false }
            var p = AudioObjectPropertyAddress(mSelector: kAudioDevicePropertyTransportType, mScope: kAudioObjectPropertyScopeGlobal, mElement: 0), t: UInt32 = 0
            z = 4
            return AudioObjectGetPropertyData(d, &p, 0, nil, &z, &t) == noErr && t == kAudioDeviceTransportTypeBuiltIn
        }
    }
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
        let cancel = Mic.onSpeakers()
        if i.isVoiceProcessingEnabled != cancel { engine.stop(); i.removeTap(onBus: 0); try? i.setVoiceProcessingEnabled(cancel) }
        if i.isVoiceProcessingEnabled { i.voiceProcessingOtherAudioDuckingConfiguration = .init(enableAdvancedDucking: false, duckingLevel: .min) }
        else if var d = Mic.builtIn(), let u = i.audioUnit { AudioUnitSetProperty(u, kAudioOutputUnitProperty_CurrentDevice, kAudioUnitScope_Global, 0, &d, 4) }
        Mic.cancelling = i.isVoiceProcessingEnabled
        let f = i.inputFormat(forBus: 0)
        // the canceller hands out several channels; the cleaned voice is the first
        guard f.sampleRate > 0, let one = AVAudioFormat(commonFormat: .pcmFormatFloat32, sampleRate: f.sampleRate, channels: 1, interleaved: false), let c = Mic.converter(one) else { throw NSError(domain: "comet", code: 1, userInfo: [NSLocalizedDescriptionKey: "no microphone"]) }
        i.removeTap(onBus: 0)
        i.installTap(onBus: 0, bufferSize: 2048, format: f) { [weak self, ear] b, _ in
            guard let from = b.floatChannelData, let m = AVAudioPCMBuffer(pcmFormat: one, frameCapacity: b.frameLength), let to = m.floatChannelData else { return }
            m.frameLength = b.frameLength
            to[0].update(from: from[0], count: Int(b.frameLength))
            ear.feed(Mic.convert(m, c))
            DispatchQueue.main.async { self?.lastFed = Date() }
        }
        engine.prepare(); try engine.start()
        if seen == nil { seen = NotificationCenter.default.addObserver(forName: .AVAudioEngineConfigurationChange, object: engine, queue: .main) { [weak self] _ in
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.5) { if self?.wanted == true { try? self?.start() } } } }
        wanted = true; lastFed = Date()
        // after sleep or a long absence the engine can go quiet without saying so: start it again
        if watch == nil { watch = Timer.scheduledTimer(withTimeInterval: 5, repeats: true) { [weak self] _ in
            guard let self, self.wanted, Date().timeIntervalSince(self.lastFed) > 8 else { return }
            note("mic stalled, starting it again"); self.lastFed = Date(); self.engine.stop(); try? self.start()
        } }
    }
    var wanted = false, lastFed = Date(), watch: Timer?
    func stop() { wanted = false; engine.inputNode.removeTap(onBus: 0); engine.stop() }
}
