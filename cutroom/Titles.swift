// Words over the picture. First line big, the second smaller in ball yellow.
// A game's name gets its ball, and three lines become the opening poster.

import AppKit
import CoreImage

enum Titles {
    private static let cache = NSCache<NSString, CIImage>()
    private static let cream = 0xFFF8EA, yellow = 0xFFD23F, ink = 0x1B1512

    static func add(_ text: String, to frame: CIImage, out: CGSize, at t: Double, left: Double = .infinity) -> CIImage {
        let lines = Array(text.components(separatedBy: "\n").filter { !$0.trimmingCharacters(in: .whitespaces).isEmpty }.prefix(3))
        guard !lines.isEmpty else { return frame }
        let box = CGRect(origin: .zero, size: out), gone = min(1, max(0, left / 0.25))
        let game = Ball.named(text), poster = lines.count == 3
        var pic = frame
        if poster || game != nil { pic = faded(shade(out, full: poster), min(1, t / 0.3) * gone).composited(over: pic) }

        for (i, l) in layout(lines, game: game != nil, out: out).enumerated() {
            let a = min(1, max(0, (t - Double(i) * (poster ? 0.14 : 0)) / 0.24)), rest = (1 - a) * (1 - a)
            pic = faded(l.transformed(by: .init(translationX: 0, y: -out.height * 0.03 * rest)), a * gone).composited(over: pic)
        }
        // Balls drop in from above and settle on the words.
        let balls = poster ? Ball.allCases : game.map { [$0] } ?? []
        let side = out.width * (poster ? 0.135 : 0.17), gap = poster ? (out.width * 0.84 - side * 5) / 4 : 0
        for (i, b) in balls.enumerated() {
            let s = t - 0.15 - Double(i) * 0.11
            guard s > 0 else { continue }
            let fall = out.height * 0.24 * exp(-4.2 * s) * abs(cos(s * 8.5)), turn = b.rolls ? 2.6 * exp(-3 * s) : 0.5 * exp(-4 * s) * sin(s * 10)
            let x = (out.width - side * Double(balls.count) - gap * Double(balls.count - 1)) / 2 + (side + gap) * Double(i) + side / 2
            let img = sprite(b), k = side / img.extent.width
            pic = faded(img.transformed(by: CGAffineTransform(translationX: -img.extent.midX, y: -img.extent.midY)
                .concatenating(.init(scaleX: k, y: k)).concatenating(.init(rotationAngle: turn))
                .concatenating(.init(translationX: x, y: out.height * (poster ? 0.855 : 0.90) + fall))), min(1, s / 0.08) * gone).composited(over: pic)
        }
        return pic.cropped(to: box)
    }

    private static func faded(_ i: CIImage, _ a: Double) -> CIImage {
        a >= 1 ? i : i.applyingFilter("CIColorMatrix", parameters: [
            "inputRVector": CIVector(x: a, y: 0, z: 0, w: 0), "inputGVector": CIVector(x: 0, y: a, z: 0, w: 0),
            "inputBVector": CIVector(x: 0, y: 0, z: a, w: 0), "inputAVector": CIVector(x: 0, y: 0, z: 0, w: a)])
    }

    private static func draw(_ key: String, _ size: CGSize, _ body: (CGContext) -> Void) -> CIImage {
        let key = "\(key)|\(size.width)x\(size.height)" as NSString
        if let hit = cache.object(forKey: key) { return hit }
        let g = CGContext(data: nil, width: Int(size.width), height: Int(size.height), bitsPerComponent: 8, bytesPerRow: 0,
                          space: CGColorSpace(name: CGColorSpace.sRGB)!, bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)!
        body(g)
        let img = CIImage(cgImage: g.makeImage()!)
        cache.setObject(img, forKey: key)
        return img
    }

    private static func shade(_ out: CGSize, full: Bool) -> CIImage {
        draw("shade\(full)", out) { g in
            let c = Look.hex(ink), stops: [CGFloat] = full ? [0, 0.55, 1] : [0, 0.22, 0.42]
            let colors = (full ? [0.72, 0.6, 0.25] : [0.72, 0.5, 0]).map { c.withAlphaComponent($0).cgColor }
            g.drawLinearGradient(CGGradient(colorsSpace: nil, colors: colors as CFArray, locations: stops)!,
                                 start: CGPoint(x: 0, y: out.height), end: .zero, options: [])
        }
    }

    /// Each line on its own transparent canvas the size of the video, drawn once.
    private static func layout(_ lines: [String], game: Bool, out: CGSize) -> [CIImage] {
        var y = out.height * (lines.count == 3 ? 0.795 : game ? 0.845 : 0.925)
        return lines.enumerated().map { i, s in
            let second = i == 1
            func line(_ size: Double) -> CTLine {
                // The poster keeps the name as it is typed.
                CTLineCreateWithAttributedString(NSAttributedString(string: lines.count == 3 && i == 0 ? s : s.uppercased(), attributes: [
                    .font: NSFont(name: "Futura-CondensedExtraBold", size: size) ?? .systemFont(ofSize: size, weight: .black),
                    .foregroundColor: Look.hex(second ? yellow : cream), .kern: size * (second && !game && lines.count < 3 ? 0.03 : -0.01)]))
            }
            // Short words fill the frame, long ones shrink to fit it.
            let probe = CTLineGetBoundsWithOptions(line(100), .useGlyphPathBounds), short = min(out.width, out.height)
            let most = short * (lines.count == 3 ? 0.6 : game ? 0.24 : second ? 0.13 : 0.30)
            let l = line(min(most, out.width * 0.84 / max(1, probe.width) * 100)), b = CTLineGetBoundsWithOptions(l, .useGlyphPathBounds)
            y -= b.height
            let at = CGPoint(x: (out.width - b.width) / 2 - b.minX, y: y - b.minY)
            y -= out.width * 0.035
            return draw("\(s)|\(i)|\(lines.count)|\(game)|\(at.y)", out) { g in
                g.setShadow(offset: CGSize(width: 0, height: -out.width * 0.004), blur: out.width * 0.03, color: NSColor.black.withAlphaComponent(0.8).cgColor)
                g.textPosition = at
                CTLineDraw(l, g)
            }
        }
    }

    enum Ball: String, CaseIterable {
        case basketball, badminton, lion, pickleball, dodgeball
        var rolls: Bool { self != .badminton && self != .lion }
        static func named(_ title: String) -> Ball? {
            let s = title.lowercased().filter(\.isLetter)
            return allCases.first { s.hasPrefix($0.rawValue) }
        }
    }

    private static func sprite(_ b: Ball) -> CIImage {
        draw("ball\(b.rawValue)", CGSize(width: 256, height: 256)) { g in
            func fill(_ c: Int) { g.setFillColor(Look.hex(c).cgColor) }
            func dot(_ x: Double, _ y: Double, _ r: Double) { g.fillEllipse(in: CGRect(x: x - r, y: y - r, width: r * 2, height: r * 2)) }
            func poly(_ p: [(Double, Double)]) { g.addLines(between: p.map { CGPoint(x: $0.0, y: $0.1) }); g.closePath(); g.fillPath() }
            /// A flat ball with one lit side.
            func ball(_ base: Int, _ light: Int) {
                fill(base); dot(128, 128, 116)
                g.addEllipse(in: CGRect(x: 12, y: 12, width: 232, height: 232)); g.clip()
                fill(light); dot(104, 156, 104)
            }
            g.setStrokeColor(Look.hex(ink).cgColor)
            g.setLineWidth(9)
            switch b {
            case .basketball:
                ball(0xD9641E, 0xF08A32)
                g.strokeLineSegments(between: [CGPoint(x: 128, y: 0), CGPoint(x: 128, y: 256), CGPoint(x: 0, y: 128), CGPoint(x: 256, y: 128)])
                g.strokeEllipse(in: CGRect(x: -118, y: 28, width: 200, height: 200))
                g.strokeEllipse(in: CGRect(x: 174, y: 28, width: 200, height: 200))
            case .pickleball:
                ball(0xC9D62B, 0xE4F04E)
                fill(0x6E7714)
                for (x, y) in [(128, 128), (128, 200), (128, 56), (64, 164), (64, 92), (192, 164), (192, 92)] { dot(Double(x), Double(y), 14) }
            case .dodgeball:
                ball(0xC22F2B, 0xE64B3F)
                g.setStrokeColor(Look.hex(cream).cgColor); g.setLineWidth(12)
                g.strokeEllipse(in: CGRect(x: 78, y: 78, width: 100, height: 100))
            case .badminton:
                // Feathers fan up from the cork.
                for i in 0..<6 {
                    let a = Double(i) * 34 - 85, shut = i % 2 == 0
                    fill(shut ? 0xFFF8EA : 0xDCD3C2)
                    poly([(128 + a * 0.36 - 9, 78), (128 + a * 0.36 + 9, 78), (128 + a * 1.1 + 24, 226), (128 + a * 1.1, 244), (128 + a * 1.1 - 24, 226)])
                }
                fill(0x3F8F5B); g.fill(CGRect(x: 84, y: 72, width: 88, height: 16))
                fill(0xF3C64B); g.addPath(CGPath(roundedRect: CGRect(x: 88, y: 12, width: 80, height: 62), cornerWidth: 34, cornerHeight: 31, transform: nil)); g.fillPath()
            case .lion:
                fill(0xB5561C)
                poly((0..<24).map { i in let r = i % 2 == 0 ? 122.0 : 96.0, a = Double(i) / 24 * 2 * .pi; return (128 + cos(a) * r, 128 + sin(a) * r) })
                fill(0xF3B53F); dot(76, 186, 22); dot(180, 186, 22); dot(128, 124, 76)
                fill(0xFFE3A3); dot(108, 96, 26); dot(148, 96, 26)
                fill(ink); dot(98, 142, 10); dot(158, 142, 10); poly([(110, 118), (146, 118), (128, 98)])
                fill(cream); dot(101, 146, 3.5); dot(161, 146, 3.5)
                g.setLineWidth(7); g.setLineCap(.round)
                g.strokeLineSegments(between: [CGPoint(x: 128, y: 100), CGPoint(x: 128, y: 84)])
                g.addArc(center: CGPoint(x: 114, y: 84), radius: 14, startAngle: .pi, endAngle: 0, clockwise: false); g.strokePath()
                g.addArc(center: CGPoint(x: 142, y: 84), radius: 14, startAngle: .pi, endAngle: 0, clockwise: false); g.strokePath()
            }
        }
    }
}
