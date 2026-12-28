// Local speaker voiceprint (Charlie vs Karla / other voices) using Accelerate (vDSP).
// Runs only on captured 16 kHz speech clips (~1-2 ms on Apple Silicon, 0% idle battery).
import Accelerate
import Foundation

final class VoiceID {
    enum Speaker: String { case charlie, karla, other, uncertain, unenrolled }
    struct Result {
        let speaker: Speaker
        let charlie: Float
        let karla: Float
        let f0: Float
    }

    static let file = home + "/voices.json"
    private let path: String
    private let q = DispatchQueue(label: "comet.voiceid")
    private var samples: [String: [[Float]]] = [:]
    private let fftSize = 512, log2n = vDSP_Length(9), hop = 160, melBands = 26, mfccCount = 13
    private let fft: FFTSetup
    private let window: [Float]
    private let melBank: [[(Int, Float)]]
    private let dct: [[Float]]

    init(path: String = VoiceID.file) {
        self.path = path
        fft = vDSP_create_fftsetup(log2n, FFTRadix(kFFTRadix2))!
        var w = [Float](repeating: 0, count: fftSize)
        vDSP_hann_window(&w, vDSP_Length(fftSize), Int32(vDSP_HANN_NORM))
        window = w
        // 26 triangular Mel filters across 80 Hz .. 7600 Hz (at 16 kHz, 256 FFT bins)
        func hzToMel(_ f: Float) -> Float { 2595 * log10f(1 + f / 700) }
        func melToHz(_ m: Float) -> Float { 700 * (powf(10, m / 2595) - 1) }
        let mLow = hzToMel(80), mHigh = hzToMel(7600), mb = melBands, nfft = fftSize
        let bins = (0...(mb + 1)).map { i -> Int in
            let m = mLow + (mHigh - mLow) * Float(i) / Float(mb + 1)
            return max(1, min(nfft / 2 - 1, Int((melToHz(m) * Float(nfft) / 16000).rounded())))
        }
        var bank: [[(Int, Float)]] = []
        for b in 1...mb {
            let l = bins[b - 1], c = max(l + 1, bins[b]), r = max(c + 1, bins[b + 1])
            var row: [(Int, Float)] = []
            for k in l..<c { row.append((k, Float(k - l) / Float(c - l))) }
            for k in c...min(r, nfft / 2 - 1) {
                let v = Float(r - k) / Float(max(1, r - c))
                if v > 0 { row.append((k, v)) }
            }
            bank.append(row)
        }
        melBank = bank
        var d: [[Float]] = []
        for m in 1...mfccCount {
            d.append((0..<mb).map { b in cosf(.pi * Float(m) * (Float(b) + 0.5) / Float(mb)) })
        }
        dct = d
        load()
    }
    deinit { vDSP_destroy_fftsetup(fft) }

    var charlieCount: Int { q.sync { samples["charlie"]?.count ?? 0 } }
    var karlaCount: Int { q.sync { samples["karla"]?.count ?? 0 } }
    var hasAny: Bool { q.sync { !(samples["charlie"] ?? []).isEmpty || !(samples["karla"] ?? []).isEmpty } }

    private func load() {
        guard let d = try? Data(contentsOf: URL(fileURLWithPath: path)),
              let j = try? JSONSerialization.jsonObject(with: d) as? [String: [[Double]]] else { return }
        for (k, list) in j { samples[k] = list.map { $0.map(Float.init) } }
    }
    private func save() {
        try? FileManager.default.createDirectory(atPath: (path as NSString).deletingLastPathComponent, withIntermediateDirectories: true)
        var out: [String: [[Double]]] = [:]
        for (k, list) in samples { out[k] = list.map { $0.map(Double.init) } }
        guard let d = try? JSONSerialization.data(withJSONObject: out) else { return }
        try? d.write(to: URL(fileURLWithPath: path), options: .atomic)
    }

    func clear() {
        q.sync { samples = [:]; try? FileManager.default.removeItem(atPath: path) }
    }

    @discardableResult
    func enroll(_ name: String, pcm: [Float]) -> (ok: Bool, count: Int, f0: Float) {
        guard let (emb, f0) = embed(pcm) else { return (false, q.sync { samples[name]?.count ?? 0 }, 0) }
        return q.sync {
            var list = samples[name] ?? []
            list.append(emb)
            if list.count > 12 { list.removeFirst(list.count - 12) }
            samples[name] = list
            save()
            return (true, list.count, f0)
        }
    }

    // Gently adapts Charlie's voiceprint when he explicitly says "Comet, ..." with a strong match.
    func adaptCharlie(_ pcm: [Float]) {
        guard let (emb, _) = embed(pcm) else { return }
        q.sync {
            guard let own = samples["charlie"], !own.isEmpty else { return }
            let sc = score(emb, against: own + (samples["charlie+"] ?? []))
            let sk = score(emb, against: samples["karla"] ?? [])
            // The ones he recorded himself stay; the newest 20 from daily use sit next to them, so a cold, another seat or a louder room is learned too.
            // 0.7: on his own clips lower gained nothing and only made other voices look more like him.
            if sc >= 0.7 && (sk == 0 || sc > sk + 0.08) { samples["charlie+"] = ((samples["charlie+"] ?? []) + [emb]).suffix(20); save() }
        }
    }

    // For testing: the raw voiceprint of a clip.
    func print(of pcm: [Float]) -> [Float]? { embed(pcm)?.0 }
    func compare(_ e: [Float], _ list: [[Float]]) -> Float { score(e, against: list) }
    var mine: [[Float]] { q.sync { samples["charlie"] ?? [] } }

    func identify(_ pcm: [Float]) -> Result {
        let (cList, kList) = q.sync { ((samples["charlie"] ?? []) + (samples["charlie"] == nil ? [] : samples["charlie+"] ?? []), samples["karla"] ?? []) }
        guard !cList.isEmpty || !kList.isEmpty else { return Result(speaker: .unenrolled, charlie: 0, karla: 0, f0: 0) }
        guard let (emb, f0) = embed(pcm) else { return Result(speaker: .uncertain, charlie: 0, karla: 0, f0: 0) }
        let sc = score(emb, against: cList), sk = score(emb, against: kList)
        if !cList.isEmpty, !kList.isEmpty {
            if sk > sc + 0.035 && sk > 0.68 { return Result(speaker: .karla, charlie: sc, karla: sk, f0: f0) }
            if sc > sk + 0.035 && sc > 0.68 { return Result(speaker: .charlie, charlie: sc, karla: sk, f0: f0) }
            if max(sc, sk) < 0.62 { return Result(speaker: .other, charlie: sc, karla: sk, f0: f0) }
            return Result(speaker: .uncertain, charlie: sc, karla: sk, f0: f0)
        } else if !cList.isEmpty {
            if sc >= 0.78 { return Result(speaker: .charlie, charlie: sc, karla: 0, f0: f0) }
            // one or two samples do not know all of Charlie's voice yet: too few to call it someone else
            if sc < 0.68, cList.count >= 3 { return Result(speaker: .other, charlie: sc, karla: 0, f0: f0) }
            return Result(speaker: .uncertain, charlie: sc, karla: 0, f0: f0)
        } else {
            if sk >= 0.78 { return Result(speaker: .karla, charlie: 0, karla: sk, f0: f0) }
            return Result(speaker: .uncertain, charlie: 0, karla: sk, f0: f0)
        }
    }

    private func dot(_ a: [Float], _ b: [Float]) -> Float {
        guard a.count == b.count, !a.isEmpty else { return 0 }
        var r: Float = 0; vDSP_dotpr(a, 1, b, 1, &r, vDSP_Length(a.count)); return r
    }
    private func unit(_ v: [Float]) -> [Float] {
        var sq: Float = 0; vDSP_svesq(v, 1, &sq, vDSP_Length(v.count))
        let n = sqrtf(sq); guard n > 1e-8 else { return v }
        var inv = 1 / n, out = [Float](repeating: 0, count: v.count)
        vDSP_vsmul(v, 1, &inv, &out, 1, vDSP_Length(v.count))
        return out
    }
    private func score(_ emb: [Float], against list: [[Float]]) -> Float {
        guard !list.isEmpty else { return 0 }
        var cent = [Float](repeating: 0, count: emb.count)
        for v in list { for i in 0..<emb.count { cent[i] += v[i] } }
        let cSim = dot(emb, unit(cent))
        let bSim = list.map { dot(emb, $0) }.max() ?? cSim
        return 0.65 * cSim + 0.35 * bSim
    }

    // 38-dim unit speaker vector: 4 pitch + 13 MFCC mean + 13 MFCC std + 4 spectral shape + 4 delta MFCC std
    func embed(_ pcm: [Float]) -> ([Float], Float)? {
        guard pcm.count >= fftSize * 4 else { return nil }
        let frameCount = (pcm.count - fftSize) / hop + 1
        var rmsList = [Float](repeating: 0, count: frameCount)
        for i in 0..<frameCount {
            var sq: Float = 0
            pcm.withUnsafeBufferPointer { p in vDSP_svesq(p.baseAddress! + i * hop, 1, &sq, vDSP_Length(fftSize)) }
            rmsList[i] = sqrtf(sq / Float(fftSize))
        }
        let sortedRms = rmsList.sorted()
        let refRms = sortedRms[min(sortedRms.count - 1, Int(Float(sortedRms.count) * 0.85))]
        let thr = max(0.005, refRms * 0.22)

        var f0s: [Float] = [], mfccs: [[Float]] = []
        var centroids: [Float] = [], rolloffs: [Float] = [], flatnesses: [Float] = [], slopes: [Float] = []
        var pre = [Float](repeating: 0, count: fftSize)
        var realp = [Float](repeating: 0, count: fftSize / 2)
        var imagp = [Float](repeating: 0, count: fftSize / 2)
        var power = [Float](repeating: 0, count: fftSize / 2)
        var logMel = [Float](repeating: 0, count: melBands)

        for i in 0..<frameCount {
            guard rmsList[i] >= thr else { continue }
            let start = i * hop
            // Pitch via normalized autocorrelation on raw frame (66..363 Hz -> lags 44..240)
            var frameMean: Float = 0
            pcm.withUnsafeBufferPointer { p in vDSP_meanv(p.baseAddress! + start, 1, &frameMean, vDSP_Length(fftSize)) }
            var centered = [Float](repeating: 0, count: fftSize)
            var negMean = -frameMean
            pcm.withUnsafeBufferPointer { p in vDSP_vsadd(p.baseAddress! + start, 1, &negMean, &centered, 1, vDSP_Length(fftSize)) }
            var bestLag = 0, bestR: Float = 0
            var ac = [Float](repeating: 0, count: 242)
            var e0: Float = 0; vDSP_svesq(centered, 1, &e0, vDSP_Length(fftSize - 240))
            if e0 > 1e-8 {
                for lag in 44...240 {
                    let len = fftSize - lag
                    var num: Float = 0, ea: Float = 0, eb: Float = 0
                    centered.withUnsafeBufferPointer { p in
                        vDSP_dotpr(p.baseAddress!, 1, p.baseAddress! + lag, 1, &num, vDSP_Length(len))
                        vDSP_svesq(p.baseAddress!, 1, &ea, vDSP_Length(len))
                        vDSP_svesq(p.baseAddress! + lag, 1, &eb, vDSP_Length(len))
                    }
                    let denom = sqrtf(ea * eb)
                    let r = denom > 1e-8 ? num / denom : 0
                    ac[lag] = r
                    if r > bestR { bestR = r; bestLag = lag }
                }
            }
            let voiced = bestR >= 0.40 && bestLag > 44 && bestLag < 240
            if voiced {
                // Parabolic interpolation around peak lag
                let y1 = ac[bestLag - 1], y2 = ac[bestLag], y3 = ac[bestLag + 1]
                let denom = y1 - 2 * y2 + y3
                let delta = abs(denom) > 1e-6 ? max(-0.5, min(0.5, 0.5 * (y1 - y3) / denom)) : 0
                f0s.append(16000.0 / (Float(bestLag) + delta))
            }

            // Pre-emphasis + Hann window + 512-pt real FFT
            pre[0] = pcm[start] * window[0]
            for n in 1..<fftSize { pre[n] = (pcm[start + n] - 0.97 * pcm[start + n - 1]) * window[n] }
            realp.withUnsafeMutableBufferPointer { rp in
                imagp.withUnsafeMutableBufferPointer { ip in
                    var split = DSPSplitComplex(realp: rp.baseAddress!, imagp: ip.baseAddress!)
                    pre.withUnsafeBufferPointer { bp in
                        bp.baseAddress!.withMemoryRebound(to: DSPComplex.self, capacity: fftSize / 2) { cp in
                            vDSP_ctoz(cp, 2, &split, 1, vDSP_Length(fftSize / 2))
                        }
                    }
                    vDSP_fft_zrip(fft, &split, 1, log2n, FFTDirection(kFFTDirection_Forward))
                    vDSP_zvmags(&split, 1, &power, 1, vDSP_Length(fftSize / 2))
                }
            }
            power[0] = realp[0] * realp[0]

            // Mel filterbank + DCT-II -> 13 MFCCs
            for b in 0..<melBands {
                var sum: Float = 1e-10
                for (k, w) in melBank[b] { sum += power[k] * w }
                logMel[b] = logf(sum)
            }
            var c = [Float](repeating: 0, count: mfccCount)
            for m in 0..<mfccCount {
                var v: Float = 0; vDSP_dotpr(logMel, 1, dct[m], 1, &v, vDSP_Length(melBands))
                c[m] = v
            }
            mfccs.append(c)

            // Spectral centroid, 85% rolloff, flatness, low-vs-mid chest slope
            var tot: Float = 1e-10, wSum: Float = 0, logSum: Float = 0, lowE: Float = 1e-10, midE: Float = 1e-10
            for k in 1..<(fftSize / 2) {
                let p = max(power[k], 1e-12), f = Float(k) * 16000 / Float(fftSize)
                tot += p; wSum += p * f; logSum += logf(p)
                if f >= 100 && f < 600 { lowE += p } else if f >= 600 && f < 2500 { midE += p }
            }
            centroids.append(log2f(max(100, wSum / tot) / 1000))
            var acc: Float = 0, rollHz: Float = 4000
            for k in 1..<(fftSize / 2) {
                acc += power[k]
                if acc >= tot * 0.85 { rollHz = Float(k) * 16000 / Float(fftSize); break }
            }
            rolloffs.append(rollHz / 4000 - 1)
            flatnesses.append(expf(logSum / Float(fftSize / 2 - 1)) / (tot / Float(fftSize / 2 - 1)))
            slopes.append(log2f(lowE / midE) / 4)
        }

        guard mfccs.count >= 12, f0s.count >= 6 else { return nil }
        let sf0 = f0s.sorted()
        let medF0 = sf0[sf0.count / 2]
        let p20F0 = sf0[Int(Float(sf0.count - 1) * 0.20)]
        let p80F0 = sf0[Int(Float(sf0.count - 1) * 0.80)]
        let logMed = log2f(medF0 / 150.0)
        let logP20 = log2f(p20F0 / 150.0)
        let logP80 = log2f(p80F0 / 150.0)
        let logIqr = logP80 - logP20

        let nF = Float(mfccs.count)
        var meanM = [Float](repeating: 0, count: mfccCount)
        var stdM = [Float](repeating: 0, count: mfccCount)
        for v in mfccs { for j in 0..<mfccCount { meanM[j] += v[j] } }
        for j in 0..<mfccCount { meanM[j] /= nF }
        for v in mfccs { for j in 0..<mfccCount { let d = v[j] - meanM[j]; stdM[j] += d * d } }
        for j in 0..<mfccCount { stdM[j] = sqrtf(stdM[j] / nF) }

        var deltaStd = [Float](repeating: 0, count: 4)
        if mfccs.count > 2 {
            for j in 0..<4 {
                var sq: Float = 0
                for i in 1..<mfccs.count { let d = mfccs[i][j] - mfccs[i - 1][j]; sq += d * d }
                deltaStd[j] = sqrtf(sq / Float(mfccs.count - 1))
            }
        }

        let uMeanM = unit(meanM), uStdM = unit(stdM), uDelta = unit(deltaStd)
        let mC = centroids.reduce(0, +) / nF
        let mR = rolloffs.reduce(0, +) / nF
        let mFl = flatnesses.reduce(0, +) / nF
        let mSl = slopes.reduce(0, +) / nF

        var feat: [Float] = []
        feat.reserveCapacity(38)
        // Strongly weighted pitch (4), vocal tract MFCC mean (13), spread (13), spectral timbre (4), dynamics (4)
        feat += [logMed * 2.4, logP20 * 1.8, logP80 * 1.8, logIqr * 1.0]
        feat += uMeanM.map { $0 * 3.0 }
        feat += uStdM.map { $0 * 1.2 }
        feat += [mC * 0.9, mR * 0.7, mFl * 0.7, mSl * 0.9]
        feat += uDelta.map { $0 * 0.8 }
        return (unit(feat), medF0)
    }
}
