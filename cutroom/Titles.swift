// Words over the picture. First line big, the second smaller in ball yellow.

import AppKit
import CoreImage

enum Titles {
    private static let cache = NSCache<NSString, CIImage>()

    /// Drawn once per text and size, on a transparent canvas the size of the video.
    static func image(_ text: String, out: CGSize) -> CIImage {
        let key = "\(text)|\(out.width)x\(out.height)" as NSString
        if let hit = cache.object(forKey: key) { return hit }
        let g = CGContext(data: nil, width: Int(out.width), height: Int(out.height), bitsPerComponent: 8, bytesPerRow: 0,
                          space: CGColorSpace(name: CGColorSpace.sRGB)!, bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)!
        g.setShadow(offset: CGSize(width: 0, height: -out.width * 0.004), blur: out.width * 0.03, color: NSColor.black.withAlphaComponent(0.8).cgColor)
        let lines = text.components(separatedBy: "\n").prefix(2)
        var y = out.height * 0.925
        for (i, s) in lines.enumerated() {
            func line(_ size: Double) -> CTLine {
                CTLineCreateWithAttributedString(NSAttributedString(string: s.uppercased(), attributes: [
                    .font: NSFont(name: "Futura-CondensedExtraBold", size: size) ?? .systemFont(ofSize: size, weight: .black),
                    .foregroundColor: Look.hex(i == 0 ? 0xFFF8EA : 0xFFD23F), .kern: size * (i == 0 ? -0.01 : 0.03)]))
            }
            // Short words fill the frame, long ones shrink to fit it.
            let probe = CTLineGetBoundsWithOptions(line(100), .useGlyphPathBounds)
            let room = out.width * 0.84, most = min(out.width, out.height) * (i == 0 ? 0.30 : 0.13)
            let size = min(most, room / max(1, probe.width) * 100)
            let l = line(size), b = CTLineGetBoundsWithOptions(l, .useGlyphPathBounds)
            y -= b.height
            g.textPosition = CGPoint(x: (out.width - b.width) / 2 - b.minX, y: y - b.minY)
            CTLineDraw(l, g)
            y -= out.width * 0.035
        }
        let img = CIImage(cgImage: g.makeImage()!)
        cache.setObject(img, forKey: key)
        return img
    }

    static func add(_ text: String, to frame: CIImage, out: CGSize, at t: Double) -> CIImage {
        let a = min(1, max(0, t / 0.22)), rest = (1 - a) * (1 - a)
        return image(text, out: out)
            .transformed(by: .init(translationX: 0, y: -out.height * 0.03 * rest))
            .applyingFilter("CIColorMatrix", parameters: [
                "inputRVector": CIVector(x: a, y: 0, z: 0, w: 0), "inputGVector": CIVector(x: 0, y: a, z: 0, w: 0),
                "inputBVector": CIVector(x: 0, y: 0, z: a, w: 0), "inputAVector": CIVector(x: 0, y: 0, z: 0, w: a)])
            .composited(over: frame).cropped(to: CGRect(origin: .zero, size: out))
    }
}
