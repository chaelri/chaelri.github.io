// Comet's body, face and feelings on the wrist: ../face.js in Swift (the watch has no web view). Change that, change this.
// One set of numbers, each on a spring; a mood is a few of those numbers. Left out: the dark edges for white pages, and being carried.
import SwiftUI

typealias RGB = (Double, Double, Double)
func hex(_ v: Int) -> RGB { (Double(v >> 16 & 255) / 255, Double(v >> 8 & 255) / 255, Double(v & 255) / 255) }
func color(_ c: RGB, _ a: Double = 1) -> Color { Color(red: c.0, green: c.1, blue: c.2).opacity(a) }
func lerp(_ a: Double, _ b: Double, _ t: Double) -> Double { a + (b - a) * t }
func mix(_ a: RGB, _ b: RGB, _ t: Double) -> RGB { (lerp(a.0, b.0, t), lerp(a.1, b.1, t), lerp(a.2, b.2, t)) }
func pt(_ x: Double, _ y: Double) -> CGPoint { CGPoint(x: x, y: y) }
func oval(_ x: Double, _ y: Double, _ rx: Double, _ ry: Double) -> Path { Path(ellipseIn: CGRect(x: x - rx, y: y - ry, width: rx * 2, height: ry * 2)) }
func clamp(_ v: Double, _ a: Double, _ b: Double) -> Double { max(a, min(b, v)) }
let agy = [hex(0x4285F4), hex(0xEA4335), hex(0xFBBC04), hex(0x34A853)]
let grey = hex(0x707892), ink = hex(0x0E1530), tau = Double.pi * 2

enum Q: Int, CaseIterable {
    case eye, wide, lo, hi, lid, slant, uneven, wink, lx, ly, follow, brow, browA, browY, browU, mouth, mw, open, round, skew, squig, tongue, blush, lean, sx, sy
    case hop, sway, shake, sink, warm, grey, breathe, sym, think, ear, type, wig, rk, rx, ry, lk, lax, lay, up, pull
}
enum Bit { case heart, spark, drip, tear, z, note, huh, bang }
enum EyeAs { case heart, squeeze, spiral }

struct Feeling {
    var q: [Q: Double]
    var hands: (Double, Double)? = nil          // both paws at the same place, mirrored
    var gives: [Bit: Double] = [:]              // how many a second
    var burst: (Bit, Int)? = nil
    var eyeAs: EyeAs? = nil
    var jump = false, orbit = false

    static let all: [String: Feeling] = [
        "listen": Feeling(q: [.eye: 1.18, .wide: 1.06, .mouth: 0.45, .mw: 4, .lean: 0.09, .ear: 1, .rk: 1, .rx: 46, .ry: -58, .browY: -2, .brow: 0.35]),
        "notice": Feeling(q: [.eye: 1.36, .wide: 1.12, .brow: 1, .browY: -6, .mouth: 0.95, .mw: 5.4, .open: 0.3, .tongue: 0.4, .sy: 1.06, .sx: 0.97, .blush: 0.35, .follow: 1]),   // "that's me!"
        "aside": Feeling(q: [.follow: 0, .lx: 7, .ly: -2, .mouth: 0.1, .mw: 3, .lean: 0.13, .brow: 0.6, .browY: -3, .rk: 1, .rx: 3, .ry: -30]),
        "think": Feeling(q: [.think: 1, .mouth: 0, .mw: 4.6, .follow: 0, .rk: 1, .rx: 14, .ry: -20]),
        "work": Feeling(q: [.lid: 0.24, .slant: 0.35, .brow: 0.9, .browA: -0.22, .browY: 3, .mouth: 0.12, .mw: 4, .follow: 0.35, .ly: 3, .type: 1], hands: (17, -10)),
        "push": Feeling(q: [.lid: 0.32, .slant: 0.5, .brow: 1, .browA: -0.35, .browY: 3, .mouth: -0.2, .mw: 5, .squig: 0.5, .follow: 0.2, .ly: 3, .type: 1], hands: (17, -10), gives: [.drip: 0.9]),
        "stop": Feeling(q: [.eye: 0.3, .mouth: -0.15, .grey: 0.75, .sx: 1.1, .sy: 0.84, .follow: 0, .ly: 3]),
        "asleep": Feeling(q: [.hi: 0.8, .eye: 0.8, .mouth: 0.2, .mw: 3, .sx: 1.05, .sy: 0.93, .lean: 0.06, .breathe: 2.6, .follow: 0, .ly: 4], gives: [.z: 0.55]),
        "near": Feeling(q: [.mouth: 0.85, .mw: 5.4, .blush: 0.35, .eye: 1.06]),
        "happy": Feeling(q: [.lo: 0.62, .mouth: 1, .mw: 7, .open: 0.25, .blush: 0.7, .sway: 0.5, .sy: 1.02]),
        "joy": Feeling(q: [.lo: 0.74, .mouth: 1, .mw: 8, .open: 0.85, .tongue: 1, .blush: 0.8, .hop: 1, .wig: 0.6, .brow: 0.5, .browY: -4], hands: (51, -70), gives: [.spark: 3], burst: (.spark, 7)),
        "love": Feeling(q: [.sym: 1, .mouth: 1, .mw: 6, .open: 0.4, .tongue: 1, .blush: 1, .warm: 0.5, .sway: 0.8], hands: (27, -33), gives: [.heart: 2.4], burst: (.heart, 4), eyeAs: .heart),
        "proud": Feeling(q: [.lo: 0.84, .mouth: 0.9, .mw: 6.4, .skew: 0.5, .blush: 0.5, .sy: 1.07, .sx: 0.98, .ly: -4, .brow: 0.8, .browY: -3, .follow: 0], hands: (43, -24), gives: [.spark: 0.9], burst: (.spark, 4)),
        "shy": Feeling(q: [.eye: 0.86, .follow: 0, .lx: -6, .ly: 4, .blush: 1, .warm: 0.35, .mouth: 0.6, .mw: 3.4, .squig: 0.25, .lean: -0.1, .sx: 0.97, .sy: 0.97], hands: (7, -12), gives: [.heart: 0.3]),
        "curious": Feeling(q: [.eye: 1.1, .uneven: 0.2, .brow: 1, .browU: 5, .browY: -1, .mouth: 0.1, .round: 0.9, .open: 0.12, .mw: 3, .lean: 0.17], gives: [.huh: 0.45], burst: (.huh, 1)),
        "surprised": Feeling(q: [.eye: 1.34, .wide: 1.14, .mouth: 0, .round: 1, .open: 0.75, .mw: 4.4, .brow: 1, .browY: -6, .sx: 0.95, .sy: 1.08, .follow: 0.4], burst: (.bang, 1), jump: true),
        "worried": Feeling(q: [.brow: 1, .browA: 0.5, .browY: -1, .eye: 1.04, .mouth: -0.4, .mw: 5, .squig: 0.9, .shake: 0.3, .sx: 0.97, .follow: 0.5], hands: (9, -12), gives: [.drip: 1.1]),
        "sorry": Feeling(q: [.brow: 1, .browA: 0.62, .eye: 0.98, .ly: 5, .follow: 0.15, .mouth: -0.7, .mw: 4.6, .sink: 1, .sx: 1.03, .sy: 0.93, .lean: -0.07, .blush: 0.3], hands: (7, -12)),
        "sad": Feeling(q: [.brow: 1, .browA: 0.7, .eye: 1, .ly: 4, .follow: 0.1, .mouth: -1, .mw: 5, .sink: 1.4, .sx: 1.05, .sy: 0.9, .grey: 0.22], gives: [.tear: 0.8]),
        "laugh": Feeling(q: [.sym: 1, .mouth: 1, .mw: 8.6, .open: 1, .tongue: 1, .blush: 0.8, .shake: 0.8, .hop: 0.35, .lean: -0.06, .brow: 0.4, .browY: -3], hands: (14, -11), eyeAs: .squeeze),
        "playful": Feeling(q: [.wink: 1, .mouth: 1, .mw: 6, .skew: 0.8, .open: 0.3, .tongue: 1, .blush: 0.4, .lean: 0.12, .brow: 0.7, .browU: 4, .browY: -1], burst: (.spark, 2)),
        "hello": Feeling(q: [.mouth: 1, .mw: 7, .open: 0.5, .tongue: 1, .blush: 0.55, .lean: -0.07, .sway: 0.3, .wig: 1, .rk: 1, .rx: 54, .ry: -66]),
        "pet": Feeling(q: [.lo: 0.86, .mouth: 1, .mw: 5, .blush: 1, .warm: 0.3, .sx: 1.05, .sy: 0.94, .sway: 0.4, .follow: 0.2], gives: [.heart: 1.1]),
        "dizzy": Feeling(q: [.sym: 1, .mouth: -0.1, .mw: 5.6, .squig: 1, .sway: 1.8, .lean: 0.05], eyeAs: .spiral, orbit: true),
        "sleepy": Feeling(q: [.eye: 0.8, .lid: 0.5, .mouth: 0.1, .mw: 3.6, .sx: 1.03, .sy: 0.95, .sway: 0.4, .follow: 0.3]),
        "yawn": Feeling(q: [.hi: 0.8, .mouth: 0, .round: 1, .open: 1, .mw: 4.6, .sy: 1.08, .sx: 0.96, .brow: 0.7, .browY: -4, .rk: 1, .rx: 16, .ry: -24, .follow: 0]),
        "left": Feeling(q: [.follow: 0, .lx: -7, .ly: -1, .lean: -0.05]),
        "right": Feeling(q: [.follow: 0, .lx: 7, .ly: -2, .lean: 0.05]),
        "hum": Feeling(q: [.lo: 0.7, .mouth: 0.2, .round: 0.8, .open: 0.1, .mw: 2.8, .sway: 1.5, .blush: 0.3], gives: [.note: 1.3]),
        "stretch": Feeling(q: [.lo: 0.8, .sy: 1.13, .sx: 0.93, .mouth: 0.8, .mw: 5], hands: (43, -79)),
        "grin": Feeling(q: [.mouth: 1, .mw: 6.4, .blush: 0.4])
    ]
}

final class Face {
    // what he is told
    var off = false, near = false, low = false       // low: he sits right under the top edge, so nothing flies far
    var tx = 0.0, ty = 0.0, mic = 0.0
    private(set) var st = "rest"

    private static let base: [Double] = {
        var b = [Double](repeating: 0, count: Q.allCases.count)
        let given: [Q: Double] = [.eye: 1, .wide: 1, .follow: 1, .mouth: 0.5, .mw: 4.6, .sx: 1, .sy: 1, .breathe: 1, .rx: 36, .ry: -18, .lax: 36, .lay: -18]
        for (k, v) in given { b[k.rawValue] = v }
        return b
    }()
    private var P = Face.base, V = [Double](repeating: 0, count: Q.allCases.count)
    private var feel: (name: String, at: Double, till: Double, new: Bool)?, act: (name: String, till: Double)?
    private var now = 0.0, last = 0.0, nextAct = 0.0, blinkAt = 0.0, busyAt = 0.0, level = 0.0, side = 1.0, eyeAs = EyeAs.heart
    private var bits: [Fly] = [], owed: [Bit: Double] = [:], orbit = false
    private struct Fly { var k: Bit; var age = 0.0, life = 1.4, x = 0.0, y = 0.0, vx = 0.0, vy = 0.0, r = 0.0, spin = 0.0, size = 1.0; var c: RGB = agy[2] }
    private subscript(_ k: Q) -> Double { P[k.rawValue] }
    private func rnd(_ a: Double, _ b: Double) -> Double { Double.random(in: a...b) }

    private var cur: (name: String, at: Double, hit: Bool)?, bag: [String] = []      // an idle act (Acts.swift)
    private var from = "rest", since = -9.0, noticeAt = -9.0, glint = 0.0
    func play(_ name: String) { cur = Act.all[name] == nil ? nil : (name, now, false) }
    func set(_ name: String, _ secs: Double = 4) {
        if Act.all[name] != nil { feel = nil; act = nil; return play(name) }
        guard Feeling.all[name] != nil else { return }
        cur = nil; feel = (name, now, now + secs, true); act = nil
    }
    // he was called: a small hop, wide eyes and a glint, then he leans in to listen
    func notice() { noticeAt = now; cur = nil; glint = 1; blinkAt = now + 1.1; kick(150, 1.6) }
    func kick(_ up: Double, _ squash: Double = 0) { V[Q.up.rawValue] += up; V[Q.sy.rawValue] += squash; V[Q.sx.rawValue] -= squash * 0.8 }
    func state(_ new: String) {
        guard new != st else { return }
        let was = st; from = was; since = now; st = new; act = nil; cur = nil; nextAct = now + rnd(8, 16)
        if new == "listen" { feel = nil; bits = [] }
        if new == "stop" { feel = nil; kick(0, -3) }
        if new == "think" || new == "work" { if was != "think" && was != "work" { busyAt = now } } else { busyAt = 0 }
    }

    // which mood, right now
    private func aim(_ t: Double) -> ([Double], [Bit: Double]) {
        var T = Face.base, gives: [Bit: Double] = [:]; orbit = false
        func on(_ name: String, _ k: Double = 1) {
            guard let m = Feeling.all[name] else { return }
            var q = m.q
            if let h = m.hands { q[.rk] = 1; q[.lk] = 1; q[.rx] = h.0; q[.lax] = h.0; q[.ry] = h.1; q[.lay] = h.1 }
            for (key, v) in q { T[key.rawValue] = lerp(T[key.rawValue], v, k) }
            if k > 0.5 { for (b, v) in m.gives { gives[b] = v }; if m.orbit { orbit = true }; if let e = m.eyeAs { eyeAs = e } }
        }
        if off, !["listen", "think", "work", "say"].contains(st) { on("asleep") }
        else if st == "listen" { on("listen"); let k = 1 - ease((t - noticeAt - 0.5) / 0.7); if k > 0 { on("notice", k) } }
        else if st == "think" {
            // from listening he does not jump into thought: a little nod, "got it", while the paw slides from his ear to his chin
            let u = t - since, heard = from == "listen", k = ease(heard ? (u - 0.25) / 0.8 : u / 0.45), nod = heard && u < 0.6 ? sin(u / 0.6 * .pi) : 0
            if heard, k < 1 { on("listen", 1 - k) }
            on("think", k)
            if nod > 0 { T[Q.ly.rawValue] += nod * 7; T[Q.sy.rawValue] -= nod * 0.06; T[Q.lo.rawValue] = max(T[Q.lo.rawValue], nod * 0.55); T[Q.mouth.rawValue] = lerp(T[Q.mouth.rawValue], 1, nod); T[Q.mw.rawValue] += nod * 1.4 }
        }
        else if st == "stop" { on("stop") }
        else if st == "work" { on(busyAt > 0 && t - busyAt > 45 && t.truncatingRemainder(dividingBy: 24) < 7 ? "push" : "work") }
        else {
            if let a = act { if t > a.till { act = nil } else { on(a.name) } }
            if near { on("near", 0.9) }
        }
        if let f = feel {
            let life = f.till - f.at, u = t - f.at
            if t > f.till { feel = nil } else {
                on(f.name, life > 5 && u > max(3.5, life * 0.45) ? 0.5 : 1)   // strong at first, then it lingers softly
                if f.new { feel?.new = false; if let b = Feeling.all[f.name]?.burst { shed(b.0, b.1, burst: true) }; if Feeling.all[f.name]?.jump == true { kick(330, 3) } }
            }
        }
        // an idle act stops the moment he is wanted
        if let c = cur, let a = Act.all[c.name] {
            let u = t - c.at
            if u > a.d || feel != nil || act != nil || off || near || st != "rest" { cur = nil } else {
                var P = Pose(v: T); a.pose(u, &P, t); T = P.v
                if let h = a.hit, !c.hit, u > h.at { cur?.hit = true; kick(h.up, h.squash) }
                if a.squeeze?.contains(u) == true { T[Q.sym.rawValue] = 1; eyeAs = .squeeze }
            }
        }
        // now and then he does something small by himself; half the time a whole act, each one before any comes round again
        if feel == nil, act == nil, cur == nil, !near, !off, st == "rest", t > nextAct, Bool.random() {
            if bag.isEmpty { bag = Act.all.keys.shuffled() }
            let hour = Calendar.current.component(.hour, from: Date()), night = hour >= 23 || hour < 5, pick = night && Bool.random() ? "nap" : bag.removeLast()
            if !(low && Act.all[pick]!.tall) { play(pick) }
            nextAct = t + rnd(11, 26)
        } else if feel == nil, act == nil, cur == nil, !near, !off, st == "rest", t > nextAct {
            let hour = Calendar.current.component(.hour, from: Date()), night = hour >= 23 || hour < 5
            let a = (night ? ["yawn", "yawn", "left", "right", "sleepy", "grin"] : ["left", "right", "left", "right", "grin", "hum", "stretch"]).randomElement()!
            act = (a, t + (["hum": 3.6, "yawn": 2.2, "stretch": 1.5, "sleepy": 4][a] ?? rnd(1, 1.8))); nextAct = t + rnd(11, 26)
        }
        return (T, gives)
    }

    // little things that fly off him
    private func shed(_ k: Bit, _ n: Int = 1, burst: Bool = false) {
        for i in 0..<n where bits.count < 20 {
            let a = burst && n > 1 ? -Double.pi * (0.12 + 0.76 * (Double(i) + 0.5) / Double(n)) : -Double.pi / 2 + rnd(-0.5, 0.5), v = burst ? rnd(42, 62) : rnd(16, 26)
            var b = Fly(k: k, life: rnd(1.1, 1.6), x: cos(a) * 34, y: -62 + sin(a) * 34, vx: cos(a) * v, vy: sin(a) * v * 0.75, r: rnd(-0.3, 0.3), spin: rnd(-0.8, 0.8), size: rnd(0.75, 1.15))
            let sideOf = Bool.random() ? 1.0 : -1.0
            switch k {
            case .heart: b.c = [hex(0xFF5C7A), hex(0xFF7D9C), hex(0xEA4335)].randomElement()!; if !burst { b.x = rnd(-34, 34); b.y = -88; b.vx = rnd(-5, 5); b.vy = rnd(-24, -17) }
            case .spark: b.c = [hex(0xFBBC04), hex(0xFFD75E), hex(0xFFC93B)].randomElement()!
            case .drip: b.x = sideOf * 27; b.y = -80; b.vx = 0; b.vy = 6; b.life = 1.1; b.r = 0; b.spin = 0; b.c = hex(0x7CC4FF)
            case .tear: b.x = sideOf * 17; b.y = -42; b.vx = 0; b.vy = 5; b.life = 1.3; b.r = 0; b.spin = 0; b.size = 0.8; b.c = hex(0x9AD4FF)
            case .z: b.x = 22; b.y = -92; b.vx = 11; b.vy = -15; b.life = 2.6; b.spin = 0.1; b.c = hex(0xA9C4FF)
            case .huh: b.x = 36; b.y = -100; b.vx = 3; b.vy = -9; b.life = 1.7; b.r = 0.2; b.spin = 0; b.size = 1.15; b.c = hex(0x8DB2FF)
            case .bang: b.x = 34; b.y = -100; b.vx = 3; b.vy = -9; b.life = 1.7; b.r = 0.12; b.spin = 0; b.size = 1.15; b.c = hex(0xFBBC04)
            case .note: b.x = sideOf * 34; b.y = -84; b.vx = rnd(-8, 8); b.vy = -17; b.life = 1.8; b.c = agy.randomElement()!
            }
            bits.append(b)
        }
    }
    private static let heart: Path = { var p = Path(); p.move(to: pt(0, 6)); p.addCurve(to: pt(0, -4), control1: pt(-11, -1), control2: pt(-6, -9)); p.addCurve(to: pt(0, 6), control1: pt(6, -9), control2: pt(11, -1)); p.closeSubpath(); return p }()
    private static let star: Path = { var p = Path(); for i in 0..<8 { let a = Double(i) * tau / 8, r = i % 2 == 1 ? 2.3 : 7.0, q = pt(sin(a) * r, -cos(a) * r); if i == 0 { p.move(to: q) } else { p.addLine(to: q) } }; p.closeSubpath(); return p }()
    private static let drop: Path = { var p = Path(); p.move(to: pt(0, -7)); p.addQuadCurve(to: pt(4, 3), control: pt(5.4, 0)); p.addArc(center: pt(0, 2.6), radius: 4.1, startAngle: .radians(0.1), endAngle: .radians(.pi - 0.1), clockwise: false); p.addQuadCurve(to: pt(0, -7), control: pt(-5.4, 0)); p.closeSubpath(); return p }()

    private func drawBits(_ g: GraphicsContext, _ dt: Double, _ gives: [Bit: Double]) {
        for k in [Bit.drip, .z, .tear, .spark, .heart, .huh, .note] {
            if let rate = gives[k] { owed[k] = (owed[k] ?? 0.6) + dt * rate; if owed[k]! >= 1 { owed[k] = 0; shed(k) } } else { owed[k] = nil }
        }
        for i in bits.indices {
            bits[i].age += dt; bits[i].x += bits[i].vx * dt; bits[i].y += bits[i].vy * dt; bits[i].r += bits[i].spin * dt
            if bits[i].k == .drip || bits[i].k == .tear { bits[i].vy += 60 * dt } else { bits[i].vx *= 1 - dt * 1.4; bits[i].vy *= 1 - dt * 1.1 }
        }
        bits.removeAll { $0.age >= $0.life }
        let line = StrokeStyle(lineWidth: 3, lineCap: .round, lineJoin: .round)
        for b in bits {
            let u = b.age / b.life, pop = min(1, b.age * 9)
            let S = max(0.01, b.size * (b.k == .z ? 0.55 + u * 0.7 : pop * (1.15 - 0.15 * pop)) * (u > 0.75 && b.k != .drip ? 1 - (u - 0.75) * 1.6 : 1))
            var c = g
            c.translateBy(x: b.x + (b.k == .z || b.k == .heart ? sin(b.age * 3 + b.size * 9) * 3 : 0), y: b.y); c.rotate(by: .radians(b.r)); c.scaleBy(x: S, y: S)
            c.opacity = min(1, b.age * 8) * min(1, (1 - u) * 3.5) * (low ? clamp((b.y + 122) / 14, 0, 1) : 1)
            switch b.k {
            case .heart: c.fill(Face.heart, with: .color(color(b.c)))
            case .spark: c.fill(Face.star, with: .color(color(b.c)))
            case .drip, .tear: c.fill(Face.drop, with: .color(color(b.c)))
            case .z: var p = Path(); p.move(to: pt(-5, -5)); p.addLine(to: pt(5, -5)); p.addLine(to: pt(-5, 5)); p.addLine(to: pt(5, 5)); c.stroke(p, with: .color(color(b.c)), style: line)
            case .note: var p = Path(); p.move(to: pt(2.4, 5)); p.addLine(to: pt(2.4, -7)); p.addQuadCurve(to: pt(7.5, -1.5), control: pt(7, -6)); c.stroke(p, with: .color(color(b.c)), style: line); c.fill(oval(-0.6, 5.4, 3.6, 2.8), with: .color(color(b.c)))
            case .huh, .bang: c.draw(Text(b.k == .huh ? "?" : "!").font(.system(size: 27, weight: .heavy, design: .rounded)).foregroundColor(color(b.c)), at: .zero)
            }
        }
    }

    private func body(_ g: GraphicsContext, _ t: Double, _ lv: Double) {
        let T = clamp(self[.think], 0, 1), G0 = clamp(self[.grey], 0, 1), o = sin(t * 0.9) * 8, speed = 3 + lv * 2 + self[.hop] * 3
        func h(_ i: Int) -> Double { -6 + sin(t * speed + Double(i) * 1.9) * (3 + lv * 7) * (1 - G0 * 0.7) }
        var skin = Path()
        skin.move(to: pt(-50, h(0)))
        skin.addCurve(to: pt(0, -98), control1: pt(-52, -34), control2: pt(-34, -98))
        skin.addCurve(to: pt(50, h(4)), control1: pt(34, -98), control2: pt(52, -34))
        for i in (0...3).reversed() { let x = -50 + Double(i) * 25; skin.addQuadCurve(to: pt(x, h(i)), control: pt(x + 12.5, h(i) + 17)) }
        skin.closeSubpath()
        var paint = g
        paint.clip(to: skin)
        let all = Path(CGRect(x: -70, y: -110, width: 140, height: 140))
        paint.fill(all, with: .color(color(mix(agy[0], grey, G0))))
        func pool(_ p: CGPoint, _ r: Double, _ c: RGB) {
            let k = mix(c, grey, G0)
            paint.fill(all, with: .radialGradient(Gradient(stops: [.init(color: color(k), location: 0), .init(color: color(k, 0.85), location: 0.45), .init(color: color(k, 0), location: 1)]), center: p, startRadius: 0, endRadius: r))
        }
        // the colours turn over inside him while he thinks, and swell with the voice while he listens
        func turn(_ x: Double, _ y: Double, _ k: Double) -> CGPoint { let a = t * 1.7 + k * tau / 4; return pt(lerp(x, cos(a) * 38, T * 0.8), lerp(y, -52 + sin(a) * 42, T * 0.8)) }
        let W = 1 + lv * 0.34 * self[.ear]
        pool(turn(-44, -30 + o, 2), 62 * W, agy[3]); pool(turn(10 + o, -104, 3), 56 * W, agy[1]); pool(turn(-30, -82 - o * 0.5, 2.9), 42 * W, agy[2]); pool(turn(48, -52, 0), 50 * W, hex(0x5B6CF0)); pool(pt(0, 0), 60, agy[0])
        if self[.warm] > 0.02 { paint.fill(all, with: .radialGradient(Gradient(colors: [color(hex(0xFF8AB2), 0.75 * clamp(self[.warm], 0, 1)), color(hex(0xFF8AB2), 0)]), center: pt(0, -42), startRadius: 4, endRadius: 62)) }
        paint.fill(oval(0, 0, 13, 6).applying(CGAffineTransform(rotationAngle: -0.7).concatenating(CGAffineTransform(translationX: -17, y: -80))), with: .color(.white.opacity(0.26)))
    }

    private func eye(_ g: GraphicsContext, _ e: Double, _ X: Double, _ Y: Double, _ blink: Double) {
        let w = e < 0 ? clamp(self[.wink], 0, 1) : 0, think = self[.think] * (e * side < 0 ? 0.42 : 0.04), rx = 6.2 * self[.wide]
        let ry = max(1.3, 9 * self[.eye] * (1 + e * self[.uneven]) * (1 - think) * blink)
        let lo = clamp(max(self[.lo], w * 0.9), 0, 1), hi = clamp(self[.hi], 0, 1), sym = clamp(self[.sym], 0, 1.2), dark = GraphicsContext.Shading.color(color(ink))
        var at = g; at.translateBy(x: X, y: Y)
        if sym < 0.95 {
            var c = at; let k = 1 - min(1, sym); c.scaleBy(x: k, y: k)
            if lo > 0.02 { c.clip(to: oval(0, ry * (2.12 - 1.5 * lo), rx * 1.4, ry * 1.12), options: .inverse) }
            if hi > 0.02 { c.clip(to: oval(0, -ry * (2.12 - 1.5 * hi), rx * 1.4, ry * 1.12), options: .inverse) }
            if self[.lid] > 0.02 {
                let y = -ry + self[.lid] * 2 * ry, d = self[.slant] * 5 * e
                var p = Path(); p.move(to: pt(-14, y + d)); p.addLine(to: pt(14, y - d)); p.addLine(to: pt(14, 30)); p.addLine(to: pt(-14, 30)); p.closeSubpath(); c.clip(to: p)
            }
            c.fill(oval(0, 0, rx, ry), with: dark)
            // one white dot and nothing else: Charlie picked these eyes
            if ry > 4, lo < 0.6, hi < 0.5 { c.fill(oval(-1.8 + self[.think] * 2.6, -ry * 0.45, 2.2 + glint * 1.6, 2.2 + glint * 1.6), with: .color(.white)) }
        }
        if sym > 0.05 {
            var c = at; c.scaleBy(x: sym, y: sym)
            switch eyeAs {
            case .heart: let p = 1.42 + sin(now * 7) * 0.1; c.scaleBy(x: p, y: p); c.stroke(Face.heart, with: dark, style: StrokeStyle(lineWidth: 1.5, lineJoin: .round)); c.fill(Face.heart, with: .color(color(hex(0xFF3F66)))); c.fill(oval(-2.6, -2.6, 1.3, 1.3), with: .color(.white.opacity(0.85)))
            case .squeeze: var p = Path(); p.move(to: pt(e * 5.5, -5.5)); p.addLine(to: pt(-e * 4.5, 0)); p.addLine(to: pt(e * 5.5, 5.5)); c.stroke(p, with: dark, style: StrokeStyle(lineWidth: 3.4, lineCap: .round, lineJoin: .round))
            case .spiral: c.rotate(by: .radians(now.truncatingRemainder(dividingBy: tau) * 5 * e)); var p = Path(); for i in 0...30 { let u = Double(i) / 30, a = u * tau * 2.1, r = 1 + u * 7.4; if i == 0 { p.move(to: pt(cos(a) * r, sin(a) * r)) } else { p.addLine(to: pt(cos(a) * r, sin(a) * r)) } }; c.stroke(p, with: dark, style: StrokeStyle(lineWidth: 2.3, lineCap: .round))
            }
        }
        if self[.brow] > 0.04 {
            var c = g; c.opacity = clamp(self[.brow], 0, 1)
            c.translateBy(x: X + e * 0.5, y: Y - max(8, 9 * self[.eye]) - 5 + self[.browY] - (e > 0 ? self[.browU] : 0)); c.rotate(by: .radians(self[.browA] * e))
            var p = Path(); p.move(to: pt(-5.6, 1)); p.addQuadCurve(to: pt(5.6, 1), control: pt(0, -1.8)); c.stroke(p, with: dark, style: StrokeStyle(lineWidth: 2.7, lineCap: .round))
        }
    }

    private func mouth(_ g: GraphicsContext, _ X: Double, _ Y: Double, _ talk: Double, _ t: Double) {
        let open = clamp(max(self[.open], talk), 0, 1.1), ro = clamp(self[.round], 0, 1), w = self[.mw] * (1 - ro * 0.15), c = self[.mouth] * 5.2
        let dark = GraphicsContext.Shading.color(color(ink)), line = StrokeStyle(lineWidth: 2.7, lineCap: .round, lineJoin: .round)
        var m = g; m.translateBy(x: X, y: Y)
        if ro > 0.5 { m.fill(oval(0, open * 2.5, w * 0.82, 1.8 + open * 6.6), with: dark); return }
        var p = Path()
        if self[.squig] > 0.2, open < 0.3 {
            for i in 0...16 { let u = Double(i) / 8 - 1, q = pt(u * w * 1.15, c * 0.6 * (1 - u * u) + sin(u * 7.5 + t * 6) * 1.7 * self[.squig]); if i == 0 { p.move(to: q) } else { p.addLine(to: q) } }
            m.stroke(p, with: dark, style: line); return
        }
        let k = self[.skew] * 2.4, top = c * (open > 0.1 ? 0.45 : 1), low = c + open * 15
        p.move(to: pt(-w, k * 0.5)); p.addQuadCurve(to: pt(w, -k), control: pt(k, top))
        if open > 0.08 { p.addQuadCurve(to: pt(0, low * 0.66), control: pt(w * 0.75, low * 0.72)); p.addQuadCurve(to: pt(-w, k * 0.5), control: pt(-w * 0.75, low * 0.72)); p.closeSubpath(); m.fill(p, with: dark) }
        m.stroke(p, with: dark, style: line)
        if open > 0.25, self[.tongue] > 0.1 { var tongue = m; tongue.clip(to: p); tongue.opacity = clamp(self[.tongue], 0, 1); tongue.fill(oval(k * 0.3, low * 0.72, w * 0.62, open * 4.6), with: .color(color(hex(0xFF7088)))) }
    }

    private func paw(_ g: GraphicsContext, _ e: Double, _ k: Double, _ hx: Double, _ hy: Double) {
        guard k > 0.04 else { return }
        // a short arm: the shoulder sits on his side, just under the hand
        let sy = clamp(hy + 27, -50, -13), sx = e * 36 * pow(1 - pow(-sy / 98, 2.2), 0.6), x = lerp(sx, e * hx, k), y = lerp(sy, hy, k)
        guard hypot(x - sx, y - sy) >= 6 else { return }
        let c = mix(hex(e > 0 ? 0x8DB2FF : 0x7FD19A), grey, clamp(self[.grey], 0, 1))
        var a = g; a.opacity = clamp(k * 1.4, 0, 1)
        func arm(_ s: Gradient, _ w: Double, _ d: Double) {
            var p = Path(); p.move(to: pt(sx, sy + d)); p.addQuadCurve(to: pt(x, y + d), control: pt((sx + x) / 2 + e * 5, (sy + y) / 2 + 5 + d))
            a.stroke(p, with: .linearGradient(s, startPoint: pt(sx, sy), endPoint: pt(x, y)), style: StrokeStyle(lineWidth: w, lineCap: .round))
        }
        arm(Gradient(colors: [color(ink, 0), color(ink, 0.3)]), 18.5, 1.2)
        arm(Gradient(stops: [.init(color: color(c, 0), location: 0), .init(color: color(c, 0.8), location: 0.45), .init(color: color(c), location: 1)]), 16, 0)
    }

    // g: the middle of his feet, 1 unit = 1 unit of face.js
    func draw(_ given: GraphicsContext, _ t: Double) {
        if last == 0 { nextAct = t + 9; blinkAt = t + 2 }
        let dt = last == 0 ? 0 : clamp(t - last, 0, 0.1); last = t; now = t
        var (T, gives) = aim(t)
        func set(_ k: Q, _ v: Double) { T[k.rawValue] = v }
        glint = lerp(glint, 0, 1 - exp(-dt * 5))
        let chatter = max(0, sin(t * 9) * 0.4 + sin(t * 23) * 0.3 + 0.2)
        level = lerp(level, st == "listen" ? mic : st == "say" ? chatter : 0, 1 - exp(-dt * 20))
        set(.lx, T[Q.lx.rawValue] + tx * 7 * T[Q.follow.rawValue]); set(.ly, T[Q.ly.rawValue] + ty * 5 * T[Q.follow.rawValue])
        side = tanh(sin(t * 0.95) * 5)
        let th = T[Q.think.rawValue]
        if th > 0 { set(.lx, lerp(T[Q.lx.rawValue], 4 + side * 4, th)); set(.ly, lerp(T[Q.ly.rawValue], -7.5, th)); set(.lean, lerp(T[Q.lean.rawValue], -0.1 + sin(t * 1.5) * 0.045, th)) }
        // springs, in small steps so a slow frame cannot throw them
        let n = max(1, Int((dt / 0.016).rounded(.up))), d = dt / Double(n), loose: Set<Int> = [Q.up.rawValue, Q.pull.rawValue, Q.sx.rawValue, Q.sy.rawValue, Q.lean.rawValue]
        for _ in 0..<n { for k in P.indices { let s = loose.contains(k); V[k] += ((T[k] - P[k]) * (s ? 210 : 260) - V[k] * (s ? 13 : 27)) * d; P[k] += V[k] * d } }

        let lv = level, br = sin(t * (2 / self[.breathe].squareRoot())) * 0.02 * self[.breathe], hop = abs(sin(t * 6)) * self[.hop], type = self[.type], ear = self[.ear]
        var g = given
        g.translateBy(x: self[.shake] * sin(t * 38) * 1.7, y: -hop * 13 - max(-6, self[.up] * 0.9) + self[.sink] * 2)
        g.rotate(by: .radians(self[.lean] + sin(t * 1.1) * 0.025 + self[.sway] * sin(t * 3.1) * 0.075 + ear * sin(t * 2.3) * 0.02))
        g.scaleBy(x: self[.sx] * (1 + br + lv * 0.05 - hop * 0.04), y: self[.sy] * (1 - br + lv * 0.09 * (ear > 0.2 ? 1 : 0.6) + hop * 0.05) + type * abs(sin(t * 9)) * 0.012)
        // thoughts: they bud on the head, swell as they drift up and pop
        if self[.think] > 0.05 {
            for i in 0..<3 {
                let turn = t * 0.42 + Double(i) / 3, u = turn.truncatingRemainder(dividingBy: 1), up = 1 - pow(1 - u, 2), R = max(0, (2.5 + 7 * u) * clamp(self[.think], 0, 1) * (u > 0.9 ? (1 - u) * 10 : 1))
                g.fill(oval(14 + up * 46 + sin(t * 2 + Double(i) * 2) * 2, -96 - up * 20 - sin(u * .pi) * 5, R, R), with: .color(color(agy[(Int(turn.truncatingRemainder(dividingBy: 4)) + i) % 4], min(1, u * 6))))
            }
        }
        body(g, t, lv)
        // blinking like someone alive: uneven, sometimes twice
        if t > blinkAt + 0.16 { blinkAt = t + (Double.random(in: 0...1) < 0.18 ? 0.1 : rnd(2.2, 5.6)) }
        let blink = t > blinkAt ? 1 - sin((t - blinkAt) / 0.16 * .pi) * 0.92 : 1, X = self[.lx], Y = -50 + self[.ly], bl = clamp(self[.blush], 0, 1), pink = hex(0xFF80A0)
        if bl > 0.03 {
            for e in [-1.0, 1.0] {
                var c = g; c.translateBy(x: e * 27.5 + X * 0.7, y: Y + 13.5); c.scaleBy(x: 1, y: 0.68)
                c.fill(oval(0, 0, 9, 9), with: .radialGradient(Gradient(stops: [.init(color: color(pink, 0.95 * bl), location: 0), .init(color: color(pink, 0.7 * bl), location: 0.5), .init(color: color(pink, 0), location: 1)]), center: .zero, startRadius: 0, endRadius: 8.5))
            }
        }
        for e in [-1.0, 1.0] { eye(g, e, e * 15 + X, Y, blink) }
        mouth(g, X * 0.75, Y + 17.5 + (self[.think] > 0.5 ? -0.5 : 0), st == "say" ? lv * 0.8 : 0, t)
        // paws: a chin tapped while thinking, a hand behind the ear, typing, waving
        let tap = self[.think] * max(0, sin(t * 5.2)) * 2.5 * (sin(t * 1.3) > -0.2 ? 1 : 0), wave = self[.wig] * sin(t * 11) * 8
        paw(g, 1, self[.rk], self[.rx] + wave + self[.think] * X * 0.6, self[.ry] - tap - type * max(0, sin(t * 13)) * 5 + abs(wave) * 0.25)
        paw(g, -1, self[.lk], self[.lax] + self[.wig] * sin(t * 11 + 1) * 6, self[.lay] - type * max(0, -sin(t * 13)) * 5)
        // what he hears, right at his ear and nowhere else
        if ear > 0.1 {
            for i in 0..<2 {
                let a = ear * clamp(lv * 2.6 - Double(i) * 0.45, 0, 1); if a < 0.03 { continue }
                var p = Path(); p.addArc(center: pt(50, -66), radius: 13 + Double(i) * 8 + lv * 3, startAngle: .radians(-0.95), endAngle: .radians(0.25), clockwise: false)
                g.stroke(p, with: .color(color(agy[i == 0 ? 0 : 2], a)), style: StrokeStyle(lineWidth: 3, lineCap: .round))
            }
        }
        if orbit { for i in 0..<3 { let a = t * 3.4 + Double(i) * tau / 3, z = sin(a), k = 0.72 + z * 0.16; var c = g; c.translateBy(x: cos(a) * 33, y: -98 + z * 6); c.scaleBy(x: k, y: k); c.fill(Face.star, with: .color(color(agy[2]))) } }
        if let c = cur, let a = Act.all[c.name] { a.draw(g, t - c.at, t) }
        drawBits(g, dt, gives)
    }
}
