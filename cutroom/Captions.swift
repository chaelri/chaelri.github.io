// Subtitles: plain white words with a soft shadow, no box behind them.

import AppKit
import CoreImage

struct Caption: Codable, Equatable {
    var text: String
    var at: Double, to: Double          // seconds into the clip as it plays
    var x = 0.5, y = 0.84               // middle of the words, fractions of the frame (0,0 = top left)
    var size = 0.054                    // of the frame's short side

    init(text: String, at: Double, to: Double) { self.text = text; self.at = at; self.to = to }
    init(from d: Decoder) throws {
        let c = try d.container(keyedBy: CodingKeys.self)
        text = try c.decode(String.self, forKey: .text)
        at = try c.decode(Double.self, forKey: .at)
        to = try c.decode(Double.self, forKey: .to)
        x = try c.decodeIfPresent(Double.self, forKey: .x) ?? 0.5
        y = try c.decodeIfPresent(Double.self, forKey: .y) ?? 0.84
        size = try c.decodeIfPresent(Double.self, forKey: .size) ?? 0.054
    }
}

enum Captions {
    private static let cache = NSCache<NSString, CIImage>()

    static func add(_ list: [Caption], to frame: CIImage, out: CGSize, at t: Double) -> CIImage {
        var pic = frame
        for c in list where t >= c.at && t < c.to && !c.text.isEmpty {
            let a = min(1, (t - c.at) / 0.12 + 0.2, (c.to - t) / 0.12 + 0.2)
            pic = drawn(c, out).applyingFilter("CIColorMatrix", parameters: [
                "inputRVector": CIVector(x: a, y: 0, z: 0, w: 0), "inputGVector": CIVector(x: 0, y: a, z: 0, w: 0),
                "inputBVector": CIVector(x: 0, y: 0, z: a, w: 0), "inputAVector": CIVector(x: 0, y: 0, z: 0, w: a)]).composited(over: pic)
        }
        return pic.cropped(to: CGRect(origin: .zero, size: out))
    }

    private static func drawn(_ c: Caption, _ out: CGSize) -> CIImage {
        let key = "\(c.text)|\(c.x)|\(c.y)|\(c.size)|\(out.width)x\(out.height)" as NSString
        if let hit = cache.object(forKey: key) { return hit }
        let g = CGContext(data: nil, width: Int(out.width), height: Int(out.height), bitsPerComponent: 8, bytesPerRow: 0,
                          space: CGColorSpace(name: CGColorSpace.sRGB)!, bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)!
        let size = min(out.width, out.height) * c.size, middle = NSMutableParagraphStyle()
        middle.alignment = .center
        middle.lineHeightMultiple = 1.05
        let words = NSAttributedString(string: c.text, attributes: [
            .font: NSFont(name: "AvenirNext-DemiBold", size: size) ?? .systemFont(ofSize: size, weight: .semibold),
            .foregroundColor: NSColor.white, .paragraphStyle: middle])
        let setter = CTFramesetterCreateWithAttributedString(words), wide = out.width * 0.88
        let need = CTFramesetterSuggestFrameSizeWithConstraints(setter, CFRange(), nil, CGSize(width: wide, height: out.height), nil)
        let w = min(wide, ceil(need.width) + 4), h = ceil(need.height) + 4, edge = out.width * 0.05
        let x = min(max(edge, out.width * c.x - w / 2), out.width - edge - w)      // never closer to the side than the margin
        g.setShadow(offset: CGSize(width: 0, height: -size * 0.04), blur: size * 0.28, color: NSColor.black.withAlphaComponent(0.85).cgColor)
        let laid = CTFramesetterCreateFrame(setter, CFRange(), CGPath(rect: CGRect(x: x, y: out.height * (1 - c.y) - h / 2, width: w, height: h), transform: nil), nil)
        for _ in 0..<2 { CTFrameDraw(laid, g) }      // twice: the shadow has to hold on white shirts too
        let img = CIImage(cgImage: g.makeImage()!)
        cache.setObject(img, forKey: key)
        return img
    }
}
