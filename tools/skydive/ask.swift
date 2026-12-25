// "Needs your OK" for money, in Comet's own look. Only a real hand on the mouse can answer it:
// clicks made by software (Skydive included) are ignored, and it is invisible to Accessibility.
import AppKit
import SwiftUI

final class AskView: NSView {
    var answer: Bool?, hot: Int?
    let title: NSAttributedString, note: NSAttributedString
    let no = CGRect(x: 134, y: 22, width: 92, height: 40), yes = CGRect(x: 234, y: 22, width: 96, height: 40)
static func font(_ s: CGFloat, _ w: NSFont.Weight) -> NSFont { let f = NSFont.systemFont(ofSize: s, weight: w); return f.fontDescriptor.withDesign(.rounded).flatMap { NSFont(descriptor: $0, size: s) } ?? f }
    static func text(_ s: String, _ size: CGFloat, _ c: Int, _ w: NSFont.Weight = .semibold) -> NSAttributedString {
        NSAttributedString(string: s, attributes: [.font: font(size, w), .foregroundColor: NSColor(cgColor: hex(c))!])
    }
    init(_ what: String, _ app: String) {
        title = AskView.text("Press “\(what)” in \(app)?", 19, 0xFFFFFF, .bold); note = AskView.text("This can spend money.", 15, 0xC9C9CE)
        super.init(frame: CGRect(x: 0, y: 0, width: 440, height: 150 + max(0, title.boundingRect(with: CGSize(width: 282, height: 200), options: .usesLineFragmentOrigin).height - 24)))
        setAccessibilityElement(false)
    }
    required init?(coder: NSCoder) { fatalError() }
    override func acceptsFirstMouse(for e: NSEvent?) -> Bool { true }
    override func draw(_ r: NSRect) {
        guard let g = NSGraphicsContext.current?.cgContext else { return }
        // the hill, wide-eyed
        g.saveGState(); g.translateBy(x: 70, y: 38); g.scaleBy(x: 0.86, y: -0.86)
        g.move(to: CGPoint(x: -50, y: -4)); g.addCurve(to: CGPoint(x: 0, y: -98), control1: CGPoint(x: -52, y: -34), control2: CGPoint(x: -34, y: -98))
        g.addCurve(to: CGPoint(x: 50, y: -4), control1: CGPoint(x: 34, y: -98), control2: CGPoint(x: 52, y: -34))
        for i in stride(from: 3, through: 0, by: -1) { let x = -50 + CGFloat(i) * 25; g.addQuadCurve(to: CGPoint(x: x, y: -4), control: CGPoint(x: x + 12.5, y: 13)) }
        g.closePath(); g.clip(); g.setFillColor(hex(agy[0])); g.fill(CGRect(x: -70, y: -110, width: 140, height: 140))
        for (x, y, rad, c) in [(-44, -30, 62, agy[3]), (10, -104, 56, agy[1]), (-30, -82, 42, agy[2]), (48, -52, 50, 0x5B6CF0), (0, 0, 60, agy[0])] as [(CGFloat, CGFloat, CGFloat, Int)] {
            let q = CGGradient(colorsSpace: nil, colors: [hex(c), hex(c, 0.85), hex(c, 0)] as CFArray, locations: [0, 0.45, 1])!
            g.drawRadialGradient(q, startCenter: CGPoint(x: x, y: y), startRadius: 0, endCenter: CGPoint(x: x, y: y), endRadius: rad, options: [])
        }
        g.restoreGState(); g.saveGState(); g.translateBy(x: 70, y: 38); g.scaleBy(x: 0.86, y: -0.86)
        for e in [-15, 15] as [CGFloat] {
            g.setFillColor(hex(0x0E1530)); g.fillEllipse(in: CGRect(x: e - 3.2, y: -61, width: 12.4, height: 22)); g.setFillColor(.white); g.fillEllipse(in: CGRect(x: e - 1, y: -56, width: 4.4, height: 4.4))
        }
        g.restoreGState()
        let top = bounds.height - 22, th = title.boundingRect(with: CGSize(width: 282, height: 200), options: .usesLineFragmentOrigin).height
        title.draw(with: CGRect(x: 136, y: top - th, width: 282, height: th), options: .usesLineFragmentOrigin)
        note.draw(with: CGRect(x: 136, y: top - th - 28, width: 282, height: 22), options: [.usesLineFragmentOrigin, .truncatesLastVisibleLine])
        for (i, b, bg, t) in [(0, no, 0xFF6B5E, AskView.text("Stop", 16, 0x2A0703, .bold)), (1, yes, 0x48484E, AskView.text("Allow", 16, 0xFFFFFF, .bold))] {
            g.setFillColor(hex(hot == i ? (i == 0 ? 0xFF8478 : 0x62626A) : bg)); g.addPath(CGPath(roundedRect: b, cornerWidth: 20, cornerHeight: 20, transform: nil)); g.fillPath()
            let s = t.size(); t.draw(at: CGPoint(x: b.midX - s.width / 2, y: b.midY - s.height / 2))
        }
    }
    override func updateTrackingAreas() { trackingAreas.forEach(removeTrackingArea); addTrackingArea(NSTrackingArea(rect: bounds, options: [.mouseMoved, .activeAlways, .mouseEnteredAndExited], owner: self)) }
    override func mouseMoved(with e: NSEvent) { let p = convert(e.locationInWindow, from: nil); hot = no.contains(p) ? 0 : yes.contains(p) ? 1 : nil; needsDisplay = true }
    override func mouseExited(with e: NSEvent) { hot = nil; needsDisplay = true }
    override func mouseUp(with e: NSEvent) {
        // hardware events carry no sender
        guard let c = e.cgEvent, c.getIntegerValueField(.eventSourceUnixProcessID) == 0, c.getIntegerValueField(.eventSourceUserData) == 0 else { return }
        let p = convert(e.locationInWindow, from: nil)
        if no.contains(p) { answer = false } else if yes.contains(p) { answer = true }
    }
}
// Waits for Charlie; silence means no.
func askPanel(_ what: String, _ app: String, seconds: Double = 60) -> Bool {
    let a = NSApplication.shared; a.setActivationPolicy(.accessory); a.finishLaunching()
    let v = AskView(what, app), s = NSScreen.main ?? NSScreen.screens[0]
    let w = NSPanel(contentRect: CGRect(x: s.frame.midX - v.frame.width / 2, y: s.frame.midY + 40, width: v.frame.width, height: v.frame.height), styleMask: [.borderless, .nonactivatingPanel], backing: .buffered, defer: false)
    w.isOpaque = false; w.backgroundColor = .clear; w.hasShadow = false; w.level = .screenSaver; w.hidesOnDeactivate = false; w.isReleasedWhenClosed = false
    w.collectionBehavior = [.canJoinAllSpaces, .fullScreenAuxiliary, .stationary]; w.setAccessibilityElement(false); w.appearance = NSAppearance(named: .darkAqua)
    let back = NSView(frame: v.frame), pane = NSHostingView(rootView: Color.clear.glassEffect(.regular.tint(.black.opacity(0.78)), in: RoundedRectangle(cornerRadius: 26, style: .continuous)).overlay(RoundedRectangle(cornerRadius: 26, style: .continuous).fill(.black.opacity(0.7)).padding(0.5)).environment(\.colorScheme, .dark).ignoresSafeArea())
    pane.frame = back.bounds; back.addSubview(pane); back.addSubview(v); w.contentView = back
    w.orderFrontRegardless()
    let end = Date().addingTimeInterval(seconds)
    while v.answer == nil, Date() < end { autoreleasepool { if let e = a.nextEvent(matching: .any, until: min(end, Date().addingTimeInterval(0.2)), inMode: .default, dequeue: true) { a.sendEvent(e) } } }
    w.orderOut(nil); a.updateWindows()
    return v.answer ?? false
}
