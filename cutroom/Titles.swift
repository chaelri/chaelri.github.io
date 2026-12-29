// Words over the picture. First line big, the second smaller in ball yellow.
// Four lines are a greeting card: three above a wide photo, the signature below it.
// A game's name (or "Winner") gets its 3D icon, and three lines become the opening poster.
// The icons are little animations rendered in Blender: icons3d/render.py.

import AppKit
import CoreImage

enum Titles {
    private static let cache = NSCache<NSString, CIImage>()
    private static let cream = 0xFFF8EA, yellow = 0xFFD23F, blue = 0x6CC4FF, ink = 0x1B1512

    static func add(_ text: String, to frame: CIImage, out: CGSize, at t: Double, left: Double = .infinity) -> CIImage {
        let lines = Array(text.components(separatedBy: "\n").filter { !$0.trimmingCharacters(in: .whitespaces).isEmpty }.prefix(4))
        guard !lines.isEmpty else { return frame }
        let box = CGRect(origin: .zero, size: out), gone = min(1, max(0, left / 0.25))
        let game = Icon.named(text), poster = lines.count == 3, card = lines.count == 4
        var pic = frame
        if poster || game != nil { pic = faded(shade(out, full: poster), min(1, t / 0.3) * gone).composited(over: pic) }

        for (i, l) in layout(lines, game: game, out: out).enumerated() {
            let a = min(1, max(0, (t - Double(i) * (poster || card ? 0.14 : 0)) / 0.24)), rest = (1 - a) * (1 - a)
            pic = faded(l.transformed(by: .init(translationX: 0, y: -out.height * 0.03 * rest)), a * gone).composited(over: pic)
        }
        // Icons drop in from above, spinning, and settle on the words.
        let icons = poster ? Icon.games : game.map { [$0] } ?? []
        let side = out.width * (poster ? 0.165 : 0.28), gap = poster ? (out.width * 0.92 - side * 5) / 4 : 0
        for (i, b) in icons.enumerated() {
            let s = t - 0.12 - Double(i) * 0.11
            guard s > 0, let img = sprite(b, s) else { continue }
            let fall = out.height * 0.24 * exp(-4.2 * s) * abs(cos(s * 8.5)), k = side / img.extent.width * (b == .lion ? 1.2 : 1)   // his mane fades out before the edge
            let x = (out.width - side * Double(icons.count) - gap * Double(icons.count - 1)) / 2 + (side + gap) * Double(i) + side / 2
            let put = img.transformed(by: CGAffineTransform(translationX: -img.extent.midX, y: -img.extent.midY)
                .concatenating(.init(scaleX: k, y: k)).concatenating(.init(translationX: x, y: out.height * (poster ? 0.857 : b == .lion ? 0.905 : 0.887) + fall)))
            let under = put.applyingFilter("CIColorMatrix", parameters: [
                "inputRVector": CIVector(x: 0, y: 0, z: 0, w: 0), "inputGVector": CIVector(x: 0, y: 0, z: 0, w: 0),
                "inputBVector": CIVector(x: 0, y: 0, z: 0, w: 0), "inputAVector": CIVector(x: 0, y: 0, z: 0, w: 0.55)])
                .applyingGaussianBlur(sigma: side * 0.05).transformed(by: .init(translationX: 0, y: -side * 0.05))
            pic = faded(put.composited(over: under), min(1, s / 0.08) * gone).composited(over: pic)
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
    private static func layout(_ lines: [String], game icon: Icon?, out: CGSize) -> [CIImage] {
        let game = icon != nil, card = lines.count == 4
        var y = out.height * (card ? 0.962 : lines.count == 3 ? 0.795 : game ? 0.808 : 0.925)
        return lines.enumerated().map { i, s in
            let second = card ? i == 2 : i == 1, small = card && i % 2 == 1
            if card && i == 3 { y = out.height * 0.185 }
            func line(_ size: Double) -> CTLine {
                // The poster keeps the name as it is typed.
                CTLineCreateWithAttributedString(NSAttributedString(string: lines.count == 3 && i == 0 || small ? s : s.uppercased(), attributes: [
                    .font: NSFont(name: "Futura-CondensedExtraBold", size: size) ?? .systemFont(ofSize: size, weight: .black),
                    .foregroundColor: Look.hex(second ? (icon == .winner && s.lowercased().contains("blue") ? blue : yellow) : cream), .kern: size * (second && !game && lines.count < 3 ? 0.03 : -0.01)]))
            }
            // Short words fill the frame, long ones shrink to fit it.
            let probe = CTLineGetBoundsWithOptions(line(100), .useGlyphPathBounds), short = min(out.width, out.height)
            let most = short * (small ? (i == 3 ? 0.115 : 0.075) : lines.count >= 3 ? 0.6 : game ? 0.24 : second ? 0.13 : 0.30)
            let l = line(min(most, out.width * 0.84 / max(1, probe.width) * 100)), b = CTLineGetBoundsWithOptions(l, .useGlyphPathBounds)
            y -= b.height
            let at = CGPoint(x: (out.width - b.width) / 2 - b.minX, y: y - b.minY)
            y -= out.width * (card ? 0.038 : 0.035)
            return draw("\(s)|\(i)|\(lines.count)|\(game)|\(at.y)", out) { g in
                g.setShadow(offset: CGSize(width: 0, height: -out.width * 0.004), blur: out.width * 0.03, color: NSColor.black.withAlphaComponent(0.8).cgColor)
                g.textPosition = at
                CTLineDraw(l, g)
            }
        }
    }

    enum Icon: String {
        case basketball, badminton, lion, pickleball, dodgeball, winner
        static let games: [Icon] = [.basketball, .badminton, .lion, .pickleball, .dodgeball]
        static func named(_ title: String) -> Icon? {
            let s = title.lowercased().filter(\.isLetter)
            return (games + [.winner]).first { s.hasPrefix($0.rawValue) }
        }
    }

    /// One frame of an icon: 75 of them, 30 a second, ten to a row. After the last one it rests.
    private static func sprite(_ b: Icon, _ t: Double) -> CIImage? {
        let i = min(74, Int(t * 30)), key = "\(b.rawValue)#\(i)" as NSString
        if let hit = cache.object(forKey: key) { return hit }
        guard let sheet = sheets[b], let cut = sheet.cropping(to: CGRect(x: i % 10 * 320, y: i / 10 * 320, width: 320, height: 320)) else { return nil }
        let img = CIImage(cgImage: cut)
        cache.setObject(img, forKey: key)
        return img
    }

    private static let sheets: [Icon: CGImage] = {
        // The bare program (tests, exports from a build folder) borrows the installed app's pictures.
        let homes = [Bundle.main.resourceURL, URL(fileURLWithPath: "/Applications/Cutroom.app/Contents/Resources")].compactMap { $0?.appendingPathComponent("icons3d") }
        return Dictionary(uniqueKeysWithValues: (Icon.games + [.winner]).compactMap { b in
            for h in homes {
                if let src = CGImageSourceCreateWithURL(h.appendingPathComponent(b.rawValue + ".heic") as CFURL, nil),
                   let img = CGImageSourceCreateImageAtIndex(src, 0, [kCGImageSourceShouldCacheImmediately: true] as CFDictionary) { return (b, img) }
            }
            return nil
        })
    }()
}
