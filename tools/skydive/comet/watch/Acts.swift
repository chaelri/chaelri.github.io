// What he does when nobody asks anything: the idle acts of ../face.js (ACTS) in Swift. Change that, change this.
// Each one bends the pose (T) and may draw a prop. u: seconds since it began, t: the clock.
import SwiftUI

func ease(_ u: Double) -> Double { let u = clamp(u, 0, 1); return u * u * (3 - 2 * u) }
func win(_ u: Double, _ a: Double, _ b: Double, _ f: Double = 0.25) -> Double { ease((u - a) / f) * ease((b - u) / f) }

struct Pose {
    var v: [Double]
    subscript(_ k: Q) -> Double { get { v[k.rawValue] } set { v[k.rawValue] = newValue } }
    mutating func hands(_ rx: Double, _ ry: Double, _ lx: Double, _ ly: Double, _ k: Double = 1) { self[.rk] = k; self[.rx] = rx; self[.ry] = ry; self[.lk] = k; self[.lax] = lx; self[.lay] = ly }
}
struct Act {
    var d: Double
    var tall = false                                  // reaches far above his head
    var hit: (at: Double, up: Double, squash: Double)?
    var squeeze: ClosedRange<Double>?                 // eyes shut tight
    var pose: (Double, inout Pose, Double) -> Void
    var draw: (GraphicsContext, Double, Double) -> Void = { _, _, _ in }

    private static func ball(_ g: GraphicsContext, _ x: Double, _ y: Double, _ r: Double, _ c: RGB) {
        g.fill(oval(x, y, r, r), with: .color(color(c))); g.fill(oval(x - r * 0.3, y - r * 0.35, r * 0.32, r * 0.32), with: .color(.white.opacity(0.8)))
    }
    private static func box(_ g: GraphicsContext, _ x: Double, _ y: Double, _ w: Double, _ h: Double, _ r: Double, _ c: RGB) {
        g.fill(Path(roundedRect: CGRect(x: x, y: y, width: w, height: h), cornerRadius: r), with: .color(color(c)))
    }
    private static func quad(_ start: CGPoint, _ parts: [(CGPoint, CGPoint)]) -> Path { var p = Path(); p.move(to: start); for (c, e) in parts { p.addQuadCurve(to: e, control: c) }; return p }
    private static func fly(_ u: Double) -> (Double, Double) {
        u < 3.2 ? (cos(u * 1.9) * 72, -88 + sin(u * 3.8) * 22)
            : u < 5 ? (lerp(cos(6.08) * 72, 4, ease((u - 3.2) / 0.8)), lerp(-88 + sin(12.16) * 22, -103, ease((u - 3.2) / 0.8)))
            : (4 + (u - 5) * 60, -103 - (u - 5) * 45)
    }

    static let all: [String: Act] = [
        "sneeze": Act(d: 3.4, hit: (1.45, 170, -3.4), squeeze: 1.45...2.05, pose: { u, T, _ in
            let a = win(u, 0, 1.45, 0.7), b = win(u, 1.45, 2.05, 0.08), c = win(u, 2.1, 3.4, 0.3)
            T[.sy] += a * 0.12 - b * 0.16; T[.sx] += -a * 0.05 + b * 0.12; T[.hi] = max(T[.hi], a * 0.5); T[.ly] -= a * 6 - b * 8; T[.round] = a; T[.open] = max(T[.open], a * 0.4 + b * 0.9)
            T[.brow] = max(T[.brow], a + b); T[.browY] -= a * 4; T[.lean] += b * 0.08; T[.blush] = max(T[.blush], c * 0.7 + a * 0.4); T[.lid] = c * 0.3; T[.mouth] = lerp(T[.mouth], -0.2, c)
        }, draw: { g, u, _ in
            let v = (u - 1.45) / 0.7; guard v >= 0, v <= 1 else { return }
            var g = g; g.opacity = 1 - v
            for i in 0..<12 { let a = -0.9 + Double(i) * 0.165, d = 14 + v * (48 + Double(i % 3) * 14); ball(g, sin(a * 1.5) * d, -30 + cos(a * 1.5) * d * 0.6, 2.6 - Double(i % 2), hex(0xBFE0FF)) }
        }),
        "butterfly": Act(d: 6, pose: { u, T, _ in
            let (x, y) = fly(u), land = win(u, 3.8, 5.1, 0.3)
            T[.follow] = 0; T[.lx] = clamp(x / 9, -8, 8) * (1 - land); T[.ly] = clamp((y + 50) / 8, -8, 6) - land * 3; T[.eye] += 0.12; T[.mouth] = 0.7; T[.round] = land; T[.open] = land * 0.3
            T[.brow] = 0.8 * land; T[.browY] -= land * 4; T[.lean] += clamp(x / 500, -0.1, 0.1) * (1 - land)
        }, draw: { g, u, t in
            let (x, y) = fly(u), f = abs(sin(t * (u > 4 && u < 5 ? 5 : 17)))
            var g = g; g.translateBy(x: x, y: y); g.rotate(by: .radians(sin(u * 3) * 0.25))
            for e in [-1.0, 1.0] {
                var w = g; w.scaleBy(x: e * (0.3 + f * 0.7), y: 1)
                w.fill(oval(0, 0, 8.5, 6.5).applying(CGAffineTransform(rotationAngle: -0.5).concatenating(CGAffineTransform(translationX: 8, y: -4))), with: .color(color(hex(0xFFB02E))))
                w.fill(oval(0, 0, 6, 4.6).applying(CGAffineTransform(rotationAngle: 0.5).concatenating(CGAffineTransform(translationX: 6.5, y: 5))), with: .color(color(hex(0xFF6FA5))))
                w.fill(oval(10, -5, 2.2, 2.2), with: .color(.white))
            }
            box(g, -1.6, -8, 3.2, 17, 1.6, ink)
        }),
        "juggle": Act(d: 5, tall: true, pose: { u, T, t in
            let k = win(u, 0.1, 4.9, 0.3), s = sin(t * 7), c = cos(t * 7)
            T.hands(40 + s * 6, -26 - c * 7, 40 - s * 6, -26 + c * 7, k); T[.follow] = 0; T[.lx] = sin(t * 3.5) * 6 * k; T[.ly] = -7 * k; T[.mouth] = 0.9; T[.open] = 0.25 * k; T[.tongue] = 1; T[.mw] = 5
        }, draw: { g, u, t in
            let k = win(u, 0.2, 4.8, 0.25); guard k > 0.02 else { return }
            var g = g; g.opacity = k
            for (i, c) in [0xEA4335, 0xFBBC04, 0x34A853].enumerated() { let p = (t * 1.1 + Double(i) / 3).truncatingRemainder(dividingBy: 1); ball(g, lerp(-42, 42, p), -34 - sin(p * .pi) * 92, 7.5, hex(c)) }
        }),
        "book": Act(d: 6.5, pose: { u, T, _ in
            let k = win(u, 0, 6.5, 0.4)
            T.hands(35, -14, 35, -14, k); T[.follow] = 0; T[.ly] = 6 * k; T[.lx] = ((u * 0.75).truncatingRemainder(dividingBy: 1) * 9 - 4.5) * k; T[.lid] = 0.22 * k; T[.mouth] = u > 4.2 ? 0.9 : 0.2
            T[.open] = win(u, 4.2, 5.4) * 0.35; T[.tongue] = 1; T[.lean] += 0.03
        }, draw: { g, u, _ in
            let k = win(u, 0.15, 6.35, 0.3); guard k > 0.02 else { return }
            var g = g; g.translateBy(x: 0, y: -10 + (1 - k) * 26); g.opacity = k
            var cover = quad(pt(-36, -19), [(pt(-18, -25), pt(0, -16)), (pt(18, -25), pt(36, -19))]); cover.addLine(to: pt(36, 10))
            cover.addQuadCurve(to: pt(0, 13), control: pt(18, 4)); cover.addQuadCurve(to: pt(-36, 10), control: pt(-18, 4)); cover.closeSubpath(); g.fill(cover, with: .color(color(hex(0xB3382C))))
            for e in [-1.0, 1.0] {
                var page = quad(pt(0, -13), [(pt(e * 17, -22), pt(e * 32, -16))]); page.addLine(to: pt(e * 32, 6)); page.addQuadCurve(to: pt(0, 9), control: pt(e * 17, 1)); page.closeSubpath(); g.fill(page, with: .color(color(hex(0xFFF8E8))))
                for i in 0..<3 { let y = Double(i) * 5; g.stroke(quad(pt(e * 6, -10 + y), [(pt(e * 17, -15 + y), pt(e * 27, -12 + y))]), with: .color(color(ink, 0.3)), lineWidth: 1.4) }
            }
            let v = (u - 3) / 0.5
            if v > 0, v < 1 { let x = cos(v * .pi) * 32; var p = quad(pt(0, -13), [(pt(x * 0.5, -30), pt(x, -16))]); p.addLine(to: pt(x, 6)); p.addQuadCurve(to: pt(0, 9), control: pt(x * 0.5, -6)); p.closeSubpath(); g.fill(p, with: .color(color(hex(0xF4E9CF)))) }
        }),
        "music": Act(d: 6.5, pose: { u, T, t in
            let k = win(u, 0.2, 6.3, 0.4), beat = abs(sin(t * 4.2))
            T[.lo] = 0.75 * k; T[.mouth] = 1; T[.mw] = 5.5; T[.blush] = 0.6 * k; T[.sway] = 1.1 * k; T[.sy] += (beat * 0.05 - 0.025) * k; T[.ly] += beat * 2 * k
        }, draw: { g, u, t in
            let k = win(u, 0.1, 6.4, 0.35); guard k > 0.02 else { return }
            let dark = hex(0x1B2138)
            var h = g; h.opacity = k; h.translateBy(x: 0, y: (1 - k) * -26)
            var band = Path(); band.move(to: pt(-47, -58)); band.addCurve(to: pt(47, -58), control1: pt(-52, -122), control2: pt(52, -122))
            // the watch is black: a light edge keeps the headphones in sight
            h.stroke(band, with: .color(.white.opacity(0.3)), style: StrokeStyle(lineWidth: 9, lineCap: .round)); h.stroke(band, with: .color(color(dark)), style: StrokeStyle(lineWidth: 6.5, lineCap: .round))
            for e in [-1.0, 1.0] { box(h, e * 46 - 9, -68, 18, 30, 9, hex(0x3A4468)); box(h, e * 49 - 4.5, -62, 9, 18, 4.5, agy[2]) }
            for i in 0..<3 {
                let p = (t * 0.55 + Double(i) / 3).truncatingRemainder(dividingBy: 1), x = (i % 2 == 1 ? -1.0 : 1) * (56 + p * 20), y = -70 - p * 50
                var n = g; n.opacity = k * sin(p * .pi); ball(n, x, y, 4.4, agy[i]); box(n, x + 2.6, y - 15, 2.6, 15, 1, agy[i])
            }
        }),
        "nap": Act(d: 6, hit: (4.45, 210, 2), pose: { u, T, t in
            let z = win(u, 0, 4.4, 0.5), wake = win(u, 4.45, 5.6, 0.1)
            T[.hi] = max(T[.hi], 0.92 * z); T[.follow] = 0; T[.ly] += 4 * z; T[.sy] += (-0.05 + sin(t * 2.1) * 0.03) * z; T[.sx] += 0.04 * z; T[.lean] += 0.09 * z; T[.mouth] = 0.1; T[.mw] = 3
            T[.eye] += 0.35 * wake; T[.round] = wake; T[.open] = wake * 0.6; T[.brow] = max(T[.brow], wake); T[.browY] -= 5 * wake
        }, draw: { g, u, t in
            if u < 4.45 {
                let r = ease(u) * (8 + sin(t * 2.1) * 4.5); guard r >= 1 else { return }
                let b = oval(9 + r * 0.8, -34 + r * 0.2, r, r)
                g.fill(b, with: .color(color(hex(0xBEE0FF), 0.55))); g.stroke(b, with: .color(color(hex(0xEAF5FF))), lineWidth: 1.6); ball(g, 7 + r * 0.5, -37, max(1, r * 0.18), (1, 1, 1))
            } else if u < 4.75 {
                let v = (u - 4.45) / 0.3; var g = g; g.opacity = 1 - v
                for i in 0..<7 { let a = Double(i) * tau / 7; var p = Path(); p.move(to: pt(17 + cos(a) * (8 + v * 8), -32 + sin(a) * (8 + v * 8))); p.addLine(to: pt(17 + cos(a) * (13 + v * 12), -32 + sin(a) * (13 + v * 12))); g.stroke(p, with: .color(color(hex(0xDDEEFF))), lineWidth: 2.4) }
            }
        }),
        "peek": Act(d: 3.8, hit: (1.8, 230, 2.6), pose: { u, T, _ in
            let hide = win(u, 0, 1.8, 0.35), out = win(u, 1.8, 3.6, 0.15), x = lerp(46, 15, hide) + out * 8, y = lerp(-20, -50, hide) - out * 14
            T.hands(x, y, x, y, max(hide, out)); T[.sy] -= hide * 0.06; T[.eye] += out * 0.25; T[.mouth] = 1; T[.mw] = 5 + out * 3; T[.open] = out * 0.8; T[.tongue] = 1; T[.blush] = max(T[.blush], out * 0.8)
        }),
        "coffee": Act(d: 6, pose: { u, T, _ in
            let k = win(u, 0, 6, 0.35), sip = win(u, 1.3, 3, 0.45), aah = win(u, 3.1, 5.2, 0.25)
            T[.rk] = k; T[.rx] = lerp(40, 17, sip); T[.ry] = lerp(-18, -30, sip); T[.lo] = max(T[.lo], (sip + aah) * 0.72); T[.lean] += -0.06 * sip; T[.mouth] = 0.9; T[.open] = aah * 0.35; T[.tongue] = 1; T[.blush] = max(T[.blush], aah * 0.8)
        }, draw: { g, u, t in
            let k = win(u, 0.15, 5.85, 0.3), sip = win(u, 1.3, 3, 0.45); guard k > 0.02 else { return }
            var c = g; c.opacity = k; c.translateBy(x: lerp(36, 10, sip), y: lerp(-20, -30, sip) + (1 - k) * 24); c.rotate(by: .radians(-0.55 * sip))
            var ear = Path(); ear.addArc(center: pt(12, 1), radius: 6, startAngle: .radians(-1.4), endAngle: .radians(1.4), clockwise: false); c.stroke(ear, with: .color(color(hex(0xEDE6DA))), lineWidth: 4)
            box(c, -12, -11, 24, 24, 6, hex(0xFBF7EF)); box(c, -10, -10, 20, 4.5, 2, hex(0x6B3F27)); box(c, -6, -1, 12, 7, 3, agy[1])
            for i in 0..<2 {
                let p = (t * 0.7 + Double(i) / 2).truncatingRemainder(dividingBy: 1), x = Double(i) * 8
                var s = c; s.opacity = k * sin(p * .pi) * (1 - sip)
                s.stroke(quad(pt(-4 + x, -14 - p * 12), [(pt(x, -21 - p * 12), pt(-4 + x, -28 - p * 12))]), with: .color(color(hex(0xEBF0FA), 0.85)), style: StrokeStyle(lineWidth: 2.2, lineCap: .round))
            }
        })
    ]
}
