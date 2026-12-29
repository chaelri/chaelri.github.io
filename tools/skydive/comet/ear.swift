// Hears Charlie: cuts the mic into utterances, looks for the name, then turns the request into text.
// All on this Mac, through the same two Whisper servers the island uses.
import AVFoundation
import CoreAudio
import Foundation

// What Comet has picked up about him, for the ear: names worth listening for, and whole sentences that already mean a job.
enum Personal {
    private static let lock = NSLock()
    private static var names = "", said = Set<String>()
    static func set(names n: [String], said s: Set<String>) { lock.lock(); names = n.joined(separator: ", "); said = s; lock.unlock() }
    static var hint: String { lock.lock(); defer { lock.unlock() }; return Whisper.names + (names.isEmpty ? "" : " " + names + ".") }
    // In noise Whisper sometimes gives the list of names back: two or more of them in a row, in the list's own order, were never said.
    static func echo(_ t: String, _ hint: String = Personal.hint) -> Bool {
        func flat(_ s: String) -> String { " " + s.lowercased().split { !$0.isLetter && !$0.isNumber }.joined(separator: " ") + " " }
        return t.dropLast().contains { ",.".contains($0) } && t.split(separator: " ").count >= 2 && flat(hint).contains(flat(t))
    }
    static func knows(_ q: String) -> Bool { let k = Replay.key(q); lock.lock(); defer { lock.unlock() }; return said.contains(k) }
}

enum Whisper {
    static let fast = 8179, best = 8178
    static let dir = NSHomeDirectory() + "/whisper-models/"
    // Leading with commands ("Comet, use Claude now") makes Whisper invent them out of plain noise, so this only teaches spelling.
    static let names = "Hey Comet, Comet, Gem Arena, Netflix, Chrome, Gmail, Google Drive, AirDrop, Claude, Gemini, YouTube, Devo, Multo, Cup of Joe, SB19, BINI, Ben&Ben, Earl Agustin, Arthur Nery, Zack Tabudlo, Dionela, Messenger, Finder."   // names only: any sentence here comes back as words he never said
    static func start() {
        for (port, model) in [(fast, "ggml-small-q5_1.bin"), (best, "ggml-large-v3-turbo-q5_0.bin")] {
            var r = URLRequest(url: URL(string: "http://127.0.0.1:\(port)/")!); r.timeoutInterval = 1
            URLSession.shared.dataTask(with: r) { _, resp, _ in
                guard resp == nil else { return }
                let p = Process(); p.executableURL = URL(fileURLWithPath: "/opt/homebrew/bin/whisper-server")
                p.arguments = ["-m", dir + model, "--host", "127.0.0.1", "--port", "\(port)", "-l", "auto", "-nt", "--prompt", names]
                // a speech detector first: rain, hums and sighs come back empty instead of as made-up words
                let vad = dir + "ggml-silero-v5.1.2.bin"; if FileManager.default.fileExists(atPath: vad) { p.arguments! += ["--vad", "-vm", vad] }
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
    // He speaks English and Tagalog only. Left to guess, Whisper heard him as Indonesian, Japanese or Portuguese
    // (12 of 40 clips), so a guess outside those two is written down again in the likelier one of them.
    static func text(_ s: [Float], port: Int, language: String? = nil, more: [String] = [], allowRetry: Bool = true, done: @escaping (String?) -> Void) {   // more: names worth listening for just now
        let hint = Personal.hint + (more.isEmpty ? "" : " " + more.joined(separator: ", ") + ".")
        let b = "comet-\(UUID().uuidString)"
        var r = URLRequest(url: URL(string: "http://127.0.0.1:\(port)/inference")!); r.httpMethod = "POST"; r.timeoutInterval = 20
        r.setValue("multipart/form-data; boundary=\(b)", forHTTPHeaderField: "Content-Type")
        var body = Data()
        for (k, v) in ["response_format": "verbose_json", "temperature": "0.0", "beam_size": port == best ? "5" : "-1", "prompt": hint, "language": language ?? "auto", "no_language_probabilities": "true"] { body.append(Data("--\(b)\r\nContent-Disposition: form-data; name=\"\(k)\"\r\n\r\n\(v)\r\n".utf8)) }
        body.append(Data("--\(b)\r\nContent-Disposition: form-data; name=\"file\"; filename=\"a.wav\"\r\nContent-Type: audio/wav\r\n\r\n".utf8))
        body.append(wav(s)); body.append(Data("\r\n--\(b)--\r\n".utf8)); r.httpBody = body
        URLSession.shared.dataTask(with: r) { d, _, _ in
            guard let d, let j = try? JSONSerialization.jsonObject(with: d) as? [String: Any], let t = j["text"] as? String else { return done(nil) }
            if allowRetry, language == nil, !t.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty, let heard = j["language"] as? String, !["english", "tagalog", "en", "tl"].contains(heard) {
                return text(s, port: port, language: "en", more: more, allowRetry: false, done: done)
            }
            let c = t.replacingOccurrences(of: #"\bTaglish:|\[[A-Z_ ]+\]|\([a-z ]+\)|\*[a-z ]+\*"#, with: "", options: [.regularExpression, .caseInsensitive]).split(whereSeparator: \.isWhitespace).joined(separator: " ")
            // what Whisper writes when there was nothing to hear
            let empty = c.range(of: #"^(you|thank you|thanks for watching|bye|i-?play mo|www\S*)?[.! ]*$"#, options: [.regularExpression, .caseInsensitive]) != nil
            // "Bye, Ben&Ben.": a nothing-word next to a name from the hint is the same nothing
            let rest = names.split { ",.".contains($0) }.map { $0.trimmingCharacters(in: .whitespaces) }.filter { !$0.hasSuffix("Comet") && !$0.isEmpty }.reduce(c) { $0.replacingOccurrences(of: $1, with: "", options: .caseInsensitive) }
            let padded = rest != c && rest.range(of: #"^\W*(you|thank you|thanks|bye)\W*$"#, options: [.regularExpression, .caseInsensitive]) != nil
            done(empty || padded || Personal.echo(c, hint) ? "" : c)
        }.resume()
    }
}

// Takes fan and wind noise out before the final writing down (DeepFilterNet, on this Mac). Gentle on purpose: full removal cut into his words.
// Off switch: a file named no-denoise in Comet's folder. Anything going wrong, and the sound goes on as it was.
enum Clean {
    static func up(_ s: [Float]) -> [Float] {
        let fm = FileManager.default, tool = Whisper.dir + "deep-filter"
        guard fm.isExecutableFile(atPath: tool), !fm.fileExists(atPath: NSHomeDirectory() + "/Library/Application Support/Comet/no-denoise") else { return s }
        let d = fm.temporaryDirectory.appendingPathComponent("comet-clean-\(UUID().uuidString)")
        defer { try? fm.removeItem(at: d) }
        func run(_ exe: String, _ a: [String]) -> Bool {
            let p = Process(); p.executableURL = URL(fileURLWithPath: exe); p.arguments = a; p.standardOutput = FileHandle.nullDevice; p.standardError = FileHandle.nullDevice
            let done = DispatchSemaphore(value: 0); p.terminationHandler = { _ in done.signal() }
            guard (try? p.run()) != nil else { return false }
            if done.wait(timeout: .now() + 4) == .timedOut { p.terminate(); return false }
            return p.terminationStatus == 0
        }
        let raw = d.appendingPathComponent("raw.wav").path, high = d.appendingPathComponent("a.wav").path, out = d.appendingPathComponent("out"), low = d.appendingPathComponent("low.wav")
        guard (try? fm.createDirectory(at: d, withIntermediateDirectories: true, attributes: [.posixPermissions: 0o700])) != nil, fm.createFile(atPath: raw, contents: Whisper.wav(s)),
              run("/usr/bin/afconvert", ["-f", "WAVE", "-d", "LEI16@48000", raw, high]),
              run(tool, ["-D", "-a", "12", "-o", out.path, high]),
              run("/usr/bin/afconvert", ["-f", "WAVE", "-d", "LEI16@16000", out.appendingPathComponent("a.wav").path, low.path]),
              let f = try? AVAudioFile(forReading: low), let b = AVAudioPCMBuffer(pcmFormat: f.processingFormat, frameCapacity: AVAudioFrameCount(f.length)), (try? f.read(into: b)) != nil, let c = b.floatChannelData else { return s }
        return Array(UnsafeBufferPointer(start: c[0], count: Int(b.frameLength)))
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
    // Whisper often writes Comet as "Comment" or "Commit", which people also really say, so those only count where a name would go
    static let exact = "(?:comet|komet|commet)", like = "(?:comment|commit|comit|komit|komment|kamet|comets)", open = "(?:^|[.!?…-]\\s*)\\W*"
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
        // Charlie: whatever sounds like Comet will do. At the start of a sentence no other proof is asked for.
        if let r = after("\(cut ? "[.!?…-]\\s*\\W*" : open)(?:(?:okay|ok|sige|so)\\W+)?\(like)\\b"), !(r.isEmpty && more) { return direct(r) }
        if after("\\b\(exact)\\b") != nil || !more && after(",\\s*\(like)\\W*$") != nil { return .mid(t) }
        return .none
    }
    // While it is still the last word heard, Whisper writes "Comet" as "Comment". Enough to look up for, not enough to act on.
    static func maybe(_ t: String) -> Bool {
        t.range(of: "(?:^|[.!?…,]|\\b(?:and|so|then|but|okay|ok|hey|now|please|tapos|tas|kasi|pero|saka|oy|uy))\\W*\\b(?:comment|commit|comit|commet|comet)\\W*$", options: [.regularExpression, .caseInsensitive]) != nil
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

// Is he done, or only thinking of the next word? Decides how long a silence may last before a request counts as finished.
enum Talk {
    // Whisper puts a full stop behind anything, so only the last words tell
    static func unfinished(_ t: String) -> Bool {
        let s = t.trimmingCharacters(in: .whitespacesAndNewlines)
        func m(_ p: String) -> Bool { s.range(of: p, options: [.regularExpression, .caseInsensitive]) != nil }
        if m(#"(,|-|–|—|\.\.\.|…)$"#) { return true }
        if m(#"\b(want|need|would like|gusto ko)( you| u)?\W*$|\b(can|could|would|will|pwede|puwede) (you|mo|ka|mo ba|mo bang)\W*$"#) { return true }
        if m(#"\b(you to|can you|could you|please|pls|paki) (go|make|check|use|put|open|find|create|send|change|add|look|get|take|write|tell|show|give|edit|fix|draw)\W*$"#) { return true }
        if s.hasSuffix("?") { return false }
        // "what is it for", "who are you talking to"
        if m(#"^\W*((hey|ok|okay|so|comet)\W+)*(what|who|where|which|when|why|how|ano|anong|sino|saan|nasaan|kanino)\b.*\b(for|from|of|at|about|with|to|by|kay|ba)\W*$"#) { return false }
        return m(#"\b(and|or|but|so|because|cause|if|when|while|then|with|without|to|for|from|of|at|by|about|the|a|an|my|your|his|her|their|our|i|i'?m|we|maybe|also|which|something like|um+|uh+m*|erm*|hm+|yung|'?yong|ung|ang|ng|sa|kay|para|tapos|tas|kasi|pero|saka|tsaka|kung|kapag|pag|parang|mga|si|ni|baka|yung ano|bale|ganito)\W*$"#)
    }
    // only the start of a request, nothing in it to work with
    static func opener(_ t: String) -> Bool {
        t.range(of: #"^\W*((hey|ok|okay|so|um+|uh+m*|omet|comet|please|now|and|then)\W+)*(i (want|need|would like)( you)?( to)?( go)?|(can|could|will|would) you( please)?|pwede( mo| ka)?( ba| bang)?|gusto ko|paki|um+|uh+m*|yung( ano)?|so|and|then|the|tapos|kasi)\W*$"#, options: [.regularExpression, .caseInsensitive]) != nil
    }
    // seconds of silence (0–1s cap; unfinished phrases flush to held buffer around 0.95s instead of stalling)
    static func pause(_ t: String) -> Double {
        let n = t.split(whereSeparator: \.isWhitespace).count
        if unfinished(t) { return 0.95 }
        if n > 12 { return 1.0 }
        return t.hasSuffix("?") || n <= 5 ? 0.65 : 0.85
    }
}

final class Ear {
    let q = DispatchQueue(label: "comet.ear")
    var onWake: () -> Void = {}, onNotice: () -> Void = {}, onPartial: (String, Float) -> Void = { _, _ in }, onFinal: (Call, String, Float, [Float], Bool) -> Void = { _, _, _, _, _ in }, onNothing: () -> Void = {}, onSent: (Bool) -> Void = { _ in }, onLevel: (Float) -> Void = { _ in }
    var onVoice: (Float?) -> Void = { _ in }   // someone is talking close to the Mac, named or not; nil when it stops
    private var close = 0
    private func hushed() { if close >= 8 { onVoice(nil) }; close = 0 }
    var log: (String) -> Void = { _ in }, trace: (String) -> Void = { _ in }, onAlive: (Float) -> Void = { _ in }
    // every piece that was written down, for the voice log: sound, words, words after his corrections, what became of it
    var onKeep: ([Float], String, String, String, Float) -> Void = { _, _, _, _, _ in }
    var onOverheard: ([Float], Float) -> Void = { _, _ in }
    var onState: (String) -> Void = { _ in }   // every ten seconds: is it really listening?
    private var beatAt = 0, beatMax: Float = 0
    private var alive: [Float]? = []
    func check() { q.async { self.alive = [] } }
    private var pre: [[Float]] = [], seg: [Float] = [], rest: [Float] = []
    private var inSeg = false, trimmed = false, loud = 0, quiet = 0, checked = 0, busy = false, id = 0, passiveMisses = 0
    private var command = false, called = false, noticed = false, allowStop = false, cutIn = false, deadline = 0, clock = 0, floor: Float = 0.004, deaf = false
    private var namedTill = 0   // only his name so far: what he says next is the request
    private var words = 0, grewAt = 0, peak: Float = 0, gen = 0, said = ""   // said: the words so far, written down by the fast one
    private var sure: (t: String, tier: InstantTier, at: Int)?   // exact instant command matched by fast Whisper
    private var eot: (said: String, pDone: Double)?, eotBusy = false   // local LLM completeness probability
    private final class Spec {
        let id: Int, at: Int
        var done = false, text: String?, waiters: [(String?) -> Void] = []
        init(_ id: Int, _ at: Int) { self.id = id; self.at = at }
    }
    private var spec: Spec?   // speculative Whisper.best started during silence so finish() has 0 extra transcription lag
    private(set) var pending = 0   // pieces still being written down
    private let sec = 16000, step = 480

    // Listen for a request right now, no name needed.
    func open(_ seconds: Double, explicit: Bool = false) { q.async { self.command = true; self.called = explicit || self.called && self.inSeg; self.deadline = self.clock + Int(seconds * 16000) } }
    func setAllowStop(_ v: Bool) { q.async { self.allowStop = v } }
    // active mode: while he works, a whole sentence without the name is passed on too, to be judged
    func setCutIn(_ v: Bool) { q.async { self.cutIn = v } }
    // Charlie clicked: he is done talking, take what was heard now.
    func done() { q.async {
        if self.command, self.inSeg, self.seg.count > self.sec / 2 { return self.finish(self.seg, clicked: true) }
        self.command = false; self.reset(); if self.pending == 0 { self.onNothing() }
    } }
    func cancel() { q.async { self.gen += 1; self.command = false; self.called = false; self.reset() } }
    func setDeaf(_ d: Bool) { q.async { self.deaf = d; self.reset() } }
    private func reset() { hushed(); inSeg = false; seg = []; pre = []; loud = 0; quiet = 0; checked = 0; trimmed = false; id += 1; busy = false; passiveMisses = 0; words = 0; grewAt = 0; peak = 0; said = ""; noticed = false; sure = nil; eot = nil; eotBusy = false; spec = nil }

    // Tier classification for fast-path instants: safe reversible commands fire at 0.15s; careful ones (close/lock) wait 0.65s.
    static func quickTier(_ t: String) -> InstantTier {
        let q: String
        switch Name.call(t) {
        case .direct(let x): q = x
        case .none: q = t
        case .mid:
            guard t.range(of: #"(?:,|\s)+(?:comet|komet|commet)[.!? ]*$"#, options: [.regularExpression, .caseInsensitive]) != nil else { return .none }
            q = Name.sentence(t)
        case .bare: return .none
        }
        if Personal.knows(q) { return .safe }
        return instantTier(q)
    }
    static func quick(_ t: String) -> Bool { quickTier(t) == .safe }

    private func pauseSpec() -> (wait: Int, fragment: Bool) {
        if let k = sure, k.at >= seg.count - quiet {
            return (k.tier == .safe ? sec * 3 / 20 : Int(0.65 * 16000), false)
        }
        // Trailing ", Comet" is an explicit natural closer
        if !said.isEmpty, Name.call(said) != .bare, !Talk.unfinished(said),
           said.range(of: #"(?:,|\s)+(?:comet|komet|commet)[.!? ]*$"#, options: [.regularExpression, .caseInsensitive]) != nil {
            return (Int(0.35 * 16000), false)
        }
        if let e = eot, e.said == said {
            if Talk.unfinished(said), e.pDone < 0.85 { return (Int(0.95 * 16000), true) }
            if e.pDone >= 0.82 { return (Int(0.45 * 16000), false) }
            if e.pDone >= 0.50 { return (Int(0.75 * 16000), false) }
            return (Int(0.95 * 16000), true)
        }
        return (Int(Talk.pause(said) * 16000), Talk.unfinished(said))
    }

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
        beatMax = max(beatMax, rms)
        if clock - beatAt >= 10 * sec {
            onState(beatMax < 0.000001 ? "silent" : deaf ? "deaf" : command || pending > 0 ? "open" : "name only"); beatAt = clock; beatMax = 0
        }
        if deaf { return }
        // a TV or a fan is much quieter than someone talking to the Mac
        if inSeg { peak = max(peak * 0.9995, rms) }
        let on = rms > max(0.005, floor * 2.6, inSeg && command ? peak * 0.07 : 0)   // his voice gets soft while he thinks: still him
        if command { onLevel(min(1, rms * 9)) }
        guard inSeg else {
            pre.append(f); if pre.count > 12 { pre.removeFirst() }
            loud = on ? loud + 1 : 0
            if loud >= 3 {
                inSeg = true; seg = pre.flatMap { $0 }; quiet = 0; checked = 0; trimmed = false; id += 1; busy = false; passiveMisses = 0; words = 0; grewAt = 0; peak = 0; said = ""; sure = nil; eot = nil; eotBusy = false; spec = nil
                if command { DispatchQueue.main.async { LocalAI.shared.wake() } }
            }
            else if command, clock > deadline { command = false; onNothing() }
            return
        }
        seg += f; quiet = on ? 0 : quiet + step
        if on, rms >= max(0.014, floor * 3.2) { close += 1; if close >= 3, close % 2 == 1 { onVoice(min(1, rms * 16)) } } else if quiet > sec / 2 { hushed() }
        if command {
            // Speculative Whisper.best pre-run at 0.25s silence so non-instant requests have zero extra transcription lag
            if quiet >= sec / 4, words > 0, sure?.tier != .safe, spec == nil || spec!.id != id || spec!.at < seg.count - quiet {
                let sp = Spec(id, seg.count); spec = sp
                let snap = seg, clean = floor >= 0.006 || peak < floor * 6
                DispatchQueue.global(qos: .userInitiated).async {
                    Whisper.text(clean ? Clean.up(snap) : snap, port: Whisper.best) { res in self.q.async {
                        sp.text = res; sp.done = true
                        let ws = sp.waiters; sp.waiters = []; ws.forEach { $0(res) }
                    } }
                }
            }
            let ps = pauseSpec()
            if let k = sure, k.tier == .safe, quiet >= sec * 3 / 20, k.at >= seg.count - quiet { finish(seg, known: k.t) }   // 0.15s: super-instant safe commands
            else if quiet > ps.wait && ((!busy && !eotBusy) || quiet > ps.wait + sec * 2 / 5) || seg.count > 75 * sec { finish(seg, fragment: ps.fragment) }
            // called, but no request came, only noise
            else if words == 0, seg.count > 8 * sec { reset() }   // long sound without words: start clean
            else if words == 0, clock > deadline { command = false; reset(); onNothing() }
            // Immediate fast Whisper check at 0.15s silence (no waiting until 0.40s/0.50s), plus periodic checks while speaking
            else if !busy, (quiet >= sec * 3 / 20 ? checked < seg.count - quiet + sec / 10 : seg.count - checked > sec * 2 / 5) {
                checked = seg.count; busy = true
                let me = id, at = seg.count
                Whisper.text(seg, port: Whisper.fast) { t in self.q.async {
                    guard me == self.id else { return }
                    self.busy = false
                    guard let raw = t, !raw.isEmpty, self.command else { return }
                    let t = Fixes.apply(raw)
                    self.said = t
                    let tier = Ear.quickTier(t)
                    self.sure = tier != .none ? (t, tier, at) : nil
                    // his name, in the middle of whatever is being said: Comet looks up right away, long before the sentence is over
                    if !self.called, self.peak >= 0.01 {
                        let sure = Name.call(t, more: true) != .none
                        if sure { self.called = true }
                        if !self.noticed, sure || Name.maybe(t) { self.noticed = true; self.onNotice() }
                    }
                    let n = t.split(separator: " ").count
                    // Tier 0 safe instant: fire immediately inside callback if already past 0.15s silence!
                    if tier == .safe, self.quiet >= self.sec * 3 / 20, at >= self.seg.count - self.quiet {
                        return self.finish(self.seg, known: t)
                    }
                    // Local LLM 1-token completeness filter (~35 ms) for non-instant utterances
                    if tier == .none, Name.call(t) != .bare, self.eot?.said != t {
                        self.eotBusy = true
                        LocalAI.shared.eot(t) { p in self.q.async {
                            guard me == self.id else { return }
                            self.eotBusy = false
                            if let p { self.eot = (t, p) }
                            guard self.inSeg, self.command, !self.busy else { return }
                            let ps = self.pauseSpec()
                            if self.quiet > ps.wait { self.finish(self.seg, fragment: ps.fragment) }
                        } }
                    }
                    // done when the words stop, even if the room does not
                    if n > self.words { self.words = n; self.grewAt = at }
                    else if n > 0, at - self.grewAt > Int((Talk.pause(t) + 0.5) * 16000), self.quiet > self.sec / 5 || at - self.grewAt > 3 * self.sec {
                        let ps = self.pauseSpec()
                        return self.finish(self.seg, fragment: ps.fragment)
                    }
                    // Already past silence wait once fast Whisper returned (no +1s stall)
                    if !self.eotBusy {
                        let ps = self.pauseSpec()
                        if self.quiet > ps.wait { return self.finish(self.seg, fragment: ps.fragment) }
                    }
                    self.onPartial(t, self.peak)
                } }
            }
            return
        }
        // keep the last breath of talk, so "..., Comet" at the end still has its request
        if seg.count > 15 * sec { let n = seg.count - 12 * sec; seg.removeFirst(n); checked = max(0, checked - n); trimmed = true }
        let ended = quiet > Int(0.45 * 16000), long = seg.count > 4 * sec
        let passiveInterval = (long || passiveMisses >= 2) ? Int(2.5 * 16000) : Int(0.35 * 16000)
        // long unbroken sound is music, a video or a conversation: look less often, and only at the newest part
        if ended || (!busy && seg.count >= sec * 3 / 4 && seg.count - checked > passiveInterval) {
            checked = seg.count; busy = true
            let me = id, snap = seg, was = trimmed, at = clock
            Whisper.text(long ? Array(seg.suffix(4 * sec)) : snap, port: Whisper.fast, allowRetry: false) { t in self.q.async {
                if me == self.id { self.busy = false }
                guard let raw = t, !raw.isEmpty, !self.command, !self.deaf else { return }
                let t = Fixes.apply(raw)
                self.log("heard: \(t)")
                let c = Name.call(t, cut: long || was, more: !ended)
                if c == .none {
                    if me == self.id { self.passiveMisses += 1 }
                    if ended, t.split(separator: " ").count >= 2 {
                        let r = (snap.reduce(0) { $0 + $1 * $1 } / Float(max(1, snap.count))).squareRoot()
                        if r >= 0.012 { self.onOverheard(snap, r) }
                    }
                    // While Comet is busy working quietly, bare "stop"/"cancel" still works without waking on normal talk.
                    if self.allowStop, ended {
                        let clean = t.trimmingCharacters(in: CharacterSet(charactersIn: " ,.!?"))
                        let rms = (snap.reduce(0) { $0 + $1 * $1 } / Float(max(1, snap.count))).squareRoot()
                        if rms >= 0.014, clean.range(of: #"^(please |okay |ok |sige |hey )*(stop|cancel|never ?mind|tama na|itigil mo|wag na|huwag na)( it| that| na| muna| please)*$"#, options: [.regularExpression, .caseInsensitive]) != nil {
                            return self.onFinal(.direct(clean), clean, rms, snap, false)
                        }
                        if self.cutIn, rms >= 0.014, clean.split(separator: " ").count >= 3 {
                            let g = self.gen
                            Whisper.text(snap, port: Whisper.best) { full in self.q.async {
                                guard g == self.gen, self.allowStop, let full, !full.isEmpty else { return }
                                self.onFinal(Name.call(full), full, rms, snap, false)
                            } }
                        }
                    }
                    return
                }
                self.command = true; self.called = true; self.deadline = self.clock + 10 * self.sec
                self.words = c == .bare ? 0 : t.split(separator: " ").count; self.grewAt = me == self.id ? self.seg.count : 0; self.peak = 0
                DispatchQueue.main.async { LocalAI.shared.wake() }
                self.onWake()
                self.said = c == .bare ? "" : t
                // just the name, after a long stretch of room sound: the request is what follows, so the old sound goes
                if c == .bare, !ended, self.inSeg, self.seg.count > 4 * self.sec { self.seg.removeFirst(self.seg.count - 3 * self.sec); self.checked = self.seg.count; self.grewAt = self.seg.count; self.id += 1; self.busy = false }
                guard ended else { return }
                if c == .bare { self.called = false; self.namedTill = self.clock + 10 * self.sec; return }
                let since = self.inSeg && me != self.id
                let tier = Ear.quickTier(t)
                if !since, tier == .safe { return self.finish(snap, known: t) }
                // the gap that ended this piece was only long enough to look for the name: take it up again, with what he said since
                self.seg = snap + (since ? self.seg : []); self.id += 1; self.busy = false; self.checked = snap.count
                if !since { self.inSeg = true; self.quiet = Int(0.45 * 16000) + self.clock - at }
                self.sure = tier != .none ? (t, tier, snap.count) : nil
                self.grewAt = self.seg.count
                if tier == .none, !since {
                    let mid = self.id
                    self.eotBusy = true
                    LocalAI.shared.eot(t) { p in self.q.async {
                        guard mid == self.id else { return }
                        self.eotBusy = false
                        if let p { self.eot = (t, p) }
                    } }
                }
            } }
        }
        if ended { hushed(); inSeg = false; seg = []; pre = []; loud = 0 }
    }
    private func finish(_ s: [Float], clicked: Bool = false, known: String? = nil, fragment: Bool = false) {
        let strip = called, only = said.isEmpty || Name.call(said) == .bare, fastWords = said.split(whereSeparator: \.isWhitespace).count   // just the name: the request is still coming
        let sp = (known == nil && spec?.id == id && (spec?.at ?? 0) >= seg.count - quiet) ? spec : nil
        let cleanNeeded = floor >= 0.006 || peak < floor * 6
        // a pause only ends a piece: keep listening while it is written down, so nothing he says meanwhile is lost
        reset(); command = !clicked; called = false; deadline = clock + 7 * sec
        pending += 1; let g = gen
        if !fragment { onSent(strip && !only || clicked) }
        let rms = (s.reduce(0) { $0 + $1 * $1 } / Float(max(1, s.count))).squareRoot()
        let write: (@escaping (String?) -> Void) -> Void = { done in
            if let known { done(known) }
            else if let sp {
                if sp.done { done(sp.text) } else { sp.waiters.append(done) }
            } else {
                DispatchQueue.global(qos: .userInitiated).async { Whisper.text(cleanNeeded ? Clean.up(s) : s, port: Whisper.best, done: done) }
            }
        }
        write { wrote in self.q.async {
            self.pending -= 1
            let raw = wrote ?? "", t = Fixes.apply(raw)
            self.onKeep(s, raw, t, g == self.gen ? "sent" : "cancelled", rms)
            guard g == self.gen else { return self.trace("cancelled while it was written down") }
            let c = Name.call(t), kind = "\(c)".prefix { $0 != "(" }
            self.trace("\(kind), \(wrote == nil ? "no answer from Whisper" : "\(t.split(separator: " ").count) words"), \(String(format: "%.1f", Double(s.count) / 16000))s of sound, level \(String(format: "%.4f", rms))\(fragment ? " [frag]" : "")")
            // only while this file exists, for finding out why he is not heard
            if FileManager.default.fileExists(atPath: NSHomeDirectory() + "/Library/Application Support/Comet/hear-log") {
                self.trace("heard: \(t)")
            }
            // the small model heard the name but the big one wrote something else: let the agent judge it
            // "Comet." ... "Open YouTube.": the pause split them, so the second piece is still to him. Quiet talk (a video) is not.
            let asked = c == .none && self.clock < self.namedTill && rms >= 0.012
            let isFrag = fragment && (t.split(whereSeparator: \.isWhitespace).count <= fastWords || Talk.unfinished(t))
            if !t.isEmpty, c != .bare { if asked || c != .none { self.namedTill = 0 }; return self.onFinal(asked ? .direct(t) : c == .none && strip ? .mid(t) : c, t, rms, s, isFrag) }
            if c == .bare { self.namedTill = self.clock + 10 * self.sec }
            // only the name so far: wait for the rest
            if clicked { return self.onNothing() }
            guard strip || c == .bare else { if self.inSeg, self.command { return }; self.command = false; return self.onNothing() }
            self.command = true; self.called = false; self.deadline = self.clock + 7 * self.sec
        } }
    }
}

final class Mic {
    var engine = AVAudioEngine(), stalls = 0
    let ear: Ear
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
        // the no-cancel file turns the canceller off, to see whether it is what garbles his words
        let cancel = stalls < 3 && Mic.onSpeakers() && !FileManager.default.fileExists(atPath: NSHomeDirectory() + "/Library/Application Support/Comet/no-cancel")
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
            DispatchQueue.main.async { self?.lastFed = Date(); self?.stalls = 0 }
        }
        engine.prepare(); try engine.start()
        if seen == nil { seen = NotificationCenter.default.addObserver(forName: .AVAudioEngineConfigurationChange, object: engine, queue: .main) { [weak self] _ in
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.5) { if self?.wanted == true { try? self?.start() } } } }
        wanted = true; lastFed = Date()
        // after sleep or a long absence the engine can go quiet without saying so: start it again
        if watch == nil { watch = Timer.scheduledTimer(withTimeInterval: 5, repeats: true) { [weak self] _ in
            guard let self, self.wanted, Date().timeIntervalSince(self.lastFed) > 8 else { return }
            self.stalls += 1; self.lastFed = Date()
            note("mic stalled, starting a fresh audio engine (try \(self.stalls))")
            // a stalled engine does not come back by being restarted: throw it away
            if let o = self.seen { NotificationCenter.default.removeObserver(o); self.seen = nil }
            self.engine.inputNode.removeTap(onBus: 0); self.engine.stop(); self.engine = AVAudioEngine()
            do { try self.start() } catch { note("mic: \(error.localizedDescription)") }
        } }
    }
    var wanted = false, lastFed = Date(), watch: Timer?
    // sound keeps coming but it is pure silence: as good as a stall
    func silent() { guard wanted else { return }; lastFed = .distantPast; watch?.fire() }
    func stop() { wanted = false; engine.inputNode.removeTap(onBus: 0); engine.stop() }
}
