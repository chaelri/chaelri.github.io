// Hand-drawn white lines over the picture, the kind that wiggle: they draw themselves on, follow what they are
// stuck to, and wipe off again. Times are seconds into the clip, places are fractions of the frame (0,0 = top left).

import CoreImage
import AppKit

struct Doodle: Codable, Equatable {
    var at: Double, to: Double          // on screen from, until
    var draw = 0.12                     // seconds to draw it on
    var width = 11.0                    // line width in a 1080 wide frame
    var points: [[Double]]              // [x, y]
    var when: [Double]?                 // a trail: the moment the pen passes each point
    var lag: Double?                    // a trail: how much of the past stays visible
    var move: [[Double]]?               // [t, dx, dy], what the drawing is stuck to
    var loose: Bool?                    // corners stay sharp
    var hard: Bool?                     // one pose of many: gone at once, no wipe
}

enum Doodles {
    static func add(_ list: [Doodle], to frame: CIImage, out: CGSize, at t: Double) -> CIImage {
        let live = list.enumerated().filter { $0.element.at <= t && t < $0.element.to }
        guard !live.isEmpty, let g = CGContext(data: nil, width: Int(out.width), height: Int(out.height), bitsPerComponent: 8, bytesPerRow: 0,
                                               space: CGColorSpace(name: CGColorSpace.sRGB)!, bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue) else { return frame }
        let unit = min(out.width, out.height) / 1080
        g.setLineCap(.round); g.setLineJoin(.round)
        g.setStrokeColor(CGColor(gray: 1, alpha: 1))
        // The court is nearly white in places, so the ink carries its own shade.
        g.setShadow(offset: CGSize(width: 0, height: -2 * unit), blur: 13 * unit, color: CGColor(gray: 0, alpha: 0.75))
        g.beginTransparencyLayer(auxiliaryInfo: nil)
        for (n, d) in live {
            let p = path(d, seed: n, at: t, out: out, unit: unit)
            guard p.count > 1 else { continue }
            g.setLineWidth(d.width * unit)
            g.addLines(between: p)
            g.strokePath()
        }
        g.endTransparencyLayer()
        guard let img = g.makeImage() else { return frame }
        return CIImage(cgImage: img).composited(over: frame)
    }

    /// The part of the line that is on the page right now.
    private static func path(_ d: Doodle, seed: Int, at t: Double, out: CGSize, unit: Double) -> [CGPoint] {
        guard d.points.count > 1 else { return [] }
        let push = shift(d.move, t), redraw = Int(t * 9)       // a new wobble nine times a second
        let raw = d.points.enumerated().map { i, q -> CGPoint in
            let a = noise(seed, i, redraw), b = noise(seed + 71, i, redraw), w = min(3.0, 1.2 + d.width * 0.14) * unit
            return CGPoint(x: (q[0] + push.0) * out.width + a * w, y: out.height - (q[1] + push.1) * out.height + b * w)
        }
        // Smooth line through the points, each sample knowing how far along (or how late) it is.
        let when = d.when ?? []
        var pts: [CGPoint] = [], key: [Double] = [], run = 0.0
        for i in 0..<(raw.count - 1) {
            let p0 = raw[max(0, i - 1)], p1 = raw[i], p2 = raw[i + 1], p3 = raw[min(raw.count - 1, i + 2)], steps = d.loose == true ? 1 : 8
            for s in (i == 0 ? 0 : 1)...steps {
                let u = Double(s) / Double(steps), u2 = u * u, u3 = u2 * u
                func mix(_ a: Double, _ b: Double, _ c: Double, _ e: Double) -> Double { 0.5 * (2 * b + (c - a) * u + (2 * a - 5 * b + 4 * c - e) * u2 + (3 * b - a - 3 * c + e) * u3) }
                let q = d.loose == true ? CGPoint(x: p1.x + (p2.x - p1.x) * u, y: p1.y + (p2.y - p1.y) * u) : CGPoint(x: mix(p0.x, p1.x, p2.x, p3.x), y: mix(p0.y, p1.y, p2.y, p3.y))
                if let l = pts.last { run += hypot(q.x - l.x, q.y - l.y) }
                pts.append(q)
                key.append(when.count == raw.count ? when[i] + (when[i + 1] - when[i]) * u : run)
            }
        }
        let from: Double, upto: Double
        if when.count == raw.count { upto = t; from = max(t - (d.lag ?? 0.4), t > d.to - 0.15 ? (key.last ?? 0) - (d.lag ?? 0.4) * (d.to - t) / 0.15 : -1) }
        else {
            let on = min(1, max(0.02, (t - d.at) / max(0.01, d.draw))), off = d.hard == true ? 0 : max(0, 1 - (d.to - t) / 0.13)
            upto = run * (1 - (1 - on) * (1 - on)); from = run * off * off
        }
        return cut(pts, key, from, upto)
    }

    private static func cut(_ p: [CGPoint], _ k: [Double], _ a: Double, _ b: Double) -> [CGPoint] {
        var out: [CGPoint] = []
        for i in 0..<(p.count - 1) where k[i + 1] > a && k[i] < b {
            let span = max(1e-9, k[i + 1] - k[i]), u = max(0, (a - k[i]) / span), v = min(1, (b - k[i]) / span)
            func on(_ w: Double) -> CGPoint { CGPoint(x: p[i].x + (p[i + 1].x - p[i].x) * w, y: p[i].y + (p[i + 1].y - p[i].y) * w) }
            if out.isEmpty { out.append(on(u)) }
            out.append(on(v))
        }
        return out
    }

    private static func shift(_ m: [[Double]]?, _ t: Double) -> (Double, Double) {
        guard let m, let first = m.first, let last = m.last else { return (0, 0) }
        if t <= first[0] { return (first[1], first[2]) }
        guard let i = m.firstIndex(where: { $0[0] > t }) else { return (last[1], last[2]) }
        let a = m[i - 1], b = m[i], u = (t - a[0]) / max(1e-9, b[0] - a[0])
        return (a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u)
    }

    private static func noise(_ a: Int, _ b: Int, _ c: Int) -> Double {
        let v = sin(Double(a) * 12.9898 + Double(b) * 78.233 + Double(c) * 37.719) * 43758.5453
        return (v - v.rounded(.down)) * 2 - 1
    }
}
