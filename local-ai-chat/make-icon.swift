import AppKit
import Foundation
let output = CommandLine.arguments[1]
let sizes = [16, 32, 128, 256, 512]
for size in sizes {
    for scale in [1, 2] {
        let n = size * scale
        let rep = NSBitmapImageRep(bitmapDataPlanes: nil, pixelsWide: n, pixelsHigh: n, bitsPerSample: 8, samplesPerPixel: 4, hasAlpha: true, isPlanar: false, colorSpaceName: .deviceRGB, bytesPerRow: 0, bitsPerPixel: 0)!
        NSGraphicsContext.saveGraphicsState()
        NSGraphicsContext.current = NSGraphicsContext(bitmapImageRep: rep)
        let ctx = NSGraphicsContext.current!.cgContext
        ctx.scaleBy(x: CGFloat(n)/1024, y: CGFloat(n)/1024)
        NSColor.clear.setFill(); NSRect(x:0,y:0,width:1024,height:1024).fill()
        let tile = NSBezierPath(roundedRect: NSRect(x:64,y:64,width:896,height:896), xRadius:220, yRadius:220)
        NSColor(calibratedRed:0.055, green:0.08, blue:0.12, alpha:1).setFill(); tile.fill()
        let bubble = NSBezierPath(roundedRect:NSRect(x:206,y:260,width:612,height:490), xRadius:135,yRadius:135)
        NSColor(calibratedRed:0.56,green:0.75,blue:0.98,alpha:1).setFill(); bubble.fill()
        let tail = NSBezierPath(); tail.move(to:NSPoint(x:282,y:299)); tail.line(to:NSPoint(x:252,y:192)); tail.line(to:NSPoint(x:427,y:266)); tail.close(); tail.fill()
        NSColor(calibratedRed:0.055,green:0.08,blue:0.12,alpha:1).setFill()
        for x in [355,512,669] { NSBezierPath(ovalIn:NSRect(x:x-38,y:470,width:76,height:76)).fill() }
        NSGraphicsContext.restoreGraphicsState()
        let name = "icon_\(size)x\(size)\(scale == 2 ? "@2x" : "").png"
        try rep.representation(using:.png, properties:[:])!.write(to:URL(fileURLWithPath: output).appendingPathComponent(name))
    }
}
