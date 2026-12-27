// What Charlie sees while Skydive is in control: a thin agy border, the agy arrow with an afterimage, a spark on each click.
// Same look as chrome-mcp/extension (option B). Click-through, one process, leaves by itself.
import AppKit
import QuartzCore
import SwiftUI

let magic: Int64 = 0x5D1BE            // marks our own events, so Charlie's real input is never mistaken for ours
let fxNote = Notification.Name("skydive.fx")
let fxLock = NSTemporaryDirectory() + "skydive-overlay.lock"
let fxOn = ProcessInfo.processInfo.environment["SKYDIVE_NO_FX"] == nil

func hex(_ v: Int, _ a: CGFloat = 1) -> CGColor { CGColor(srgbRed: CGFloat(v >> 16 & 255) / 255, green: CGFloat(v >> 8 & 255) / 255, blue: CGFloat(v & 255) / 255, alpha: a) }
let agy = [0x4285F4, 0xEA4335, 0xFBBC04, 0x34A853]

// MARK: called by the working process
func overlayPid() -> pid_t? {
    guard let s = try? String(contentsOfFile: fxLock, encoding: .utf8), let p = pid_t(s.trimmingCharacters(in: .whitespacesAndNewlines)), kill(p, 0) == 0 else { return nil }
    return p
}
func fx(_ state: String) {
    guard fxOn else { return }
    if overlayPid() != nil {
        DistributedNotificationCenter.default().postNotificationName(fxNote, object: "\(state) \(getpid())", userInfo: nil, deliverImmediately: true)
        return
    }
    guard state == "act" else { return }
    var at: posix_spawnattr_t?; posix_spawnattr_init(&at)
    posix_spawnattr_setflags(&at, Int16(POSIX_SPAWN_SETSID))   // must outlive this command and its shell
    var fa: posix_spawn_file_actions_t?; posix_spawn_file_actions_init(&fa)
    for fd in 0...2 { posix_spawn_file_actions_addopen(&fa, Int32(fd), "/dev/null", O_RDWR, 0) }
    let me = Bundle.main.executablePath ?? CommandLine.arguments[0]
    var argv = [me, "overlay", "\(getpid())"].map { strdup($0) } + [nil]
    var pid: pid_t = 0
    posix_spawn(&pid, me, &fa, &at, &argv, environ)
    for _ in 0..<40 { if overlayPid() != nil { break }; usleep(15000) }   // first time only: let it appear before moving
}

// The name tag riding the pointer: says what is about to be clicked, in the same black liquid glass as Comet's box.
let tagNote = Notification.Name("skydive.tag")
func tag(_ text: String) {
    guard fxOn, overlayPid() != nil else { return }
    DistributedNotificationCenter.default().postNotificationName(tagNote, object: text, userInfo: nil, deliverImmediately: true)
}
struct TagView: View {
    let text: String
    var body: some View {
        let shape = RoundedRectangle(cornerRadius: 14, style: .continuous)
        Text(text).font(.custom("Menlo", size: 12)).foregroundStyle(.white.opacity(0.92)).lineLimit(1)
            .padding(.horizontal, 12).padding(.vertical, 8)
            .glassEffect(.regular.tint(.black.opacity(0.72)), in: shape)
            .overlay(shape.fill(.black.opacity(0.4)).allowsHitTesting(false))
            .overlay(Text(text).font(.custom("Menlo", size: 12)).foregroundStyle(.white).lineLimit(1))
            .padding(6).fixedSize().environment(\.colorScheme, .dark)
    }
}
final class Tag {
    let win = NSPanel(contentRect: .zero, styleMask: [.borderless, .nonactivatingPanel], backing: .buffered, defer: false)
    var timer: Timer?
    init() {
        win.isOpaque = false; win.backgroundColor = .clear; win.hasShadow = false; win.ignoresMouseEvents = true
        win.animationBehavior = .none; win.level = NSWindow.Level(rawValue: NSWindow.Level.screenSaver.rawValue + 1); win.hidesOnDeactivate = false
        win.collectionBehavior = [.canJoinAllSpaces, .fullScreenAuxiliary, .stationary, .ignoresCycle]
        win.setAccessibilityElement(false)
    }
    func show(_ text: String) {
        let v = NSHostingView(rootView: TagView(text: text.count > 48 ? String(text.prefix(47)) + "\u{2026}" : text))
        win.contentView = v; win.setContentSize(v.fittingSize); follow(); win.orderFrontRegardless()
        timer?.invalidate(); timer = Timer.scheduledTimer(withTimeInterval: 2, repeats: false) { [weak self] _ in self?.hide() }
    }
    func follow() {
        let p = NSEvent.mouseLocation, z = win.frame.size
        var o = CGPoint(x: p.x + 14, y: p.y - 24 - z.height)
        if let s = NSScreen.screens.first(where: { $0.frame.contains(p) }) {
            if o.x + z.width > s.frame.maxX { o.x = p.x - z.width - 8 }
            if o.y < s.frame.minY { o.y = p.y + 8 }
        }
        win.setFrameOrigin(o)
    }
    func hide() { win.orderOut(nil) }
}

// MARK: the overlay process
final class Stage {
    let win: NSWindow, root = CALayer(), border = CALayer(), arrow = CALayer(), origin: CGPoint
    init(_ s: NSScreen, _ img: CGImage) {
        origin = s.frame.origin
        win = NSPanel(contentRect: s.frame, styleMask: [.borderless, .nonactivatingPanel], backing: .buffered, defer: false)
        win.isOpaque = false; win.backgroundColor = .clear; win.hasShadow = false; win.ignoresMouseEvents = true
        win.animationBehavior = .none; win.level = .screenSaver; win.hidesOnDeactivate = false
        win.collectionBehavior = [.canJoinAllSpaces, .fullScreenAuxiliary, .stationary, .ignoresCycle]
        win.setAccessibilityElement(false)
        let v = NSView(frame: CGRect(origin: .zero, size: s.frame.size)); v.wantsLayer = true; v.layer = root; win.contentView = v
        let b = CGRect(origin: .zero, size: s.frame.size)
        let g = CAGradientLayer(); g.type = .conic; g.frame = b
        g.startPoint = CGPoint(x: 0.5, y: 0.5); g.endPoint = CGPoint(x: 0.5, y: 1)
        g.colors = (agy + [agy[0]]).map { hex($0) }
        let m = CAShapeLayer(); m.frame = b; m.fillColor = nil; m.strokeColor = .black; m.lineWidth = 3
        m.path = CGPath(roundedRect: b.insetBy(dx: 1.5, dy: 1.5), cornerWidth: 8, cornerHeight: 8, transform: nil)
        g.mask = m; border.frame = b; border.addSublayer(g); border.opacity = 0
        arrow.contents = img; arrow.contentsScale = 2; arrow.bounds = CGRect(x: 0, y: 0, width: 32, height: 32)
        arrow.anchorPoint = tip; arrow.opacity = 0
        arrow.shadowOpacity = 0.45; arrow.shadowRadius = 3; arrow.shadowOffset = CGSize(width: 0, height: -2)
        root.addSublayer(border); root.addSublayer(arrow)
        win.setFrame(s.frame, display: true); win.orderFrontRegardless()
    }
}
let tip = CGPoint(x: 4.5 / 32, y: 1 - 3.5 / 32)
func arrowImage(_ colors: [Int], stroke: Bool) -> CGImage {
    let px = 96, k = CGFloat(px) / 32
    let c = CGContext(data: nil, width: px, height: px, bitsPerComponent: 8, bytesPerRow: 0, space: CGColorSpace(name: CGColorSpace.sRGB)!, bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)!
    c.translateBy(x: 0, y: CGFloat(px)); c.scaleBy(x: k * 1.17, y: -k * 1.17)
    let p = CGMutablePath(); p.move(to: CGPoint(x: 4, y: 3))
    for q in [(19, 11.5), (11.5, 13.5), (8.5, 21)] as [(CGFloat, CGFloat)] { p.addLine(to: CGPoint(x: q.0, y: q.1)) }
    p.closeSubpath()
    c.setLineJoin(.round)
    if stroke { c.addPath(p); c.setLineWidth(3.4); c.setStrokeColor(.white); c.strokePath() }
    c.addPath(p); c.clip()
    let g = CGGradient(colorsSpace: nil, colors: colors.map { hex($0) } as CFArray, locations: nil)!
    c.drawLinearGradient(g, start: CGPoint(x: 4, y: 3), end: CGPoint(x: 15, y: 18), options: [.drawsBeforeStartLocation, .drawsAfterEndLocation])
    return c.makeImage()!
}

final class Overlay: NSObject {
    static let ramp: [Int] = (0..<16).map { i in
        let t = Double(i) / 4, a = agy[Int(t) % 4], b = agy[(Int(t) + 1) % 4], f = t - floor(t)
        func mix(_ s: Int) -> Int { Int(Double(a >> s & 255) * (1 - f) + Double(b >> s & 255) * f) << s }
        return mix(16) | mix(8) | mix(0)
    }
    let hues = ramp.map { hex($0) }, ghosts = ramp.map { arrowImage([$0, $0], stroke: false) }
    var lastGhost = NSEvent.mouseLocation
    let stages: [Stage]
    var owner: pid_t, acting = false, lastSeen = Date(), last = NSEvent.mouseLocation, hue = 0, hidden = false, leaving = false
    var link: CADisplayLink?, monitor: Any?
    let nameTag = Tag()
    init(owner: pid_t) {
        self.owner = owner
        let img = arrowImage([agy[0], agy[1], agy[2]], stroke: true)
        stages = NSScreen.screens.map { Stage($0, img) }
        super.init()
        // lets a background app hide the system arrow; if the call ever disappears both arrows simply show
        if let h = dlopen(nil, RTLD_NOW), let a = dlsym(h, "_CGSDefaultConnection") ?? dlsym(h, "CGSMainConnectionID"), let b = dlsym(h, "CGSSetConnectionProperty") {
            typealias Conn = @convention(c) () -> Int32
            typealias SetP = @convention(c) (Int32, Int32, CFString, CFTypeRef) -> Int32
            let id = unsafeBitCast(a, to: Conn.self)()
            _ = unsafeBitCast(b, to: SetP.self)(id, id, "SetsCursorInBackground" as CFString, kCFBooleanTrue)
        }
        DistributedNotificationCenter.default().addObserver(self, selector: #selector(note(_:)), name: fxNote, object: nil, suspensionBehavior: .deliverImmediately)
        DistributedNotificationCenter.default().addObserver(self, selector: #selector(tagged(_:)), name: tagNote, object: nil, suspensionBehavior: .deliverImmediately)
        monitor = NSEvent.addGlobalMonitorForEvents(matching: [.leftMouseDown, .rightMouseDown]) { [weak self] e in
            if e.cgEvent?.getIntegerValueField(.eventSourceUserData) == magic { self?.pulse(NSEvent.mouseLocation) }
        }
        link = stages[0].win.contentView!.displayLink(target: self, selector: #selector(tick))
        link?.add(to: .main, forMode: .common)
        Timer.scheduledTimer(withTimeInterval: 0.5, repeats: true) { [weak self] _ in self?.check() }
        set(true)
    }
    @objc func note(_ n: Notification) {
        let p = ((n.object as? String) ?? "").split(separator: " ")
        guard p.count == 2, let who = pid_t(p[1]) else { return }
        guard !leaving else { return }
        lastSeen = Date()
        switch p[0] {
        case "act": owner = who; set(true)
        case "think": set(false)
        default: leave()
        }
    }
    @objc func tagged(_ n: Notification) { if !leaving, let t = n.object as? String { nameTag.show(t) } }
    func check() {
        if acting, kill(owner, 0) != 0 { lastSeen = Date(); set(false) }        // command was killed: give the mouse back
        let idle = Date().timeIntervalSince(lastSeen)
        if !acting, idle > 4 { for s in stages { s.border.opacity = 0 } }        // nothing more came: clean screen
        if !acting, idle > 90 { leave() }                                        // stay warm a while so the next command shows at once
    }
    func set(_ on: Bool) {
        acting = on
        if on != hidden { if on { CGDisplayHideCursor(CGMainDisplayID()) } else { CGDisplayShowCursor(CGMainDisplayID()) }; hidden = on }
        last = NSEvent.mouseLocation
        for s in stages {
            s.arrow.opacity = on ? 1 : 0
            s.border.opacity = on ? 1 : 0.4      // steady and faint between commands, never blinking
        }
    }
    func leave() {
        leaving = true; acting = false; nameTag.hide()
        if hidden { CGDisplayShowCursor(CGMainDisplayID()); hidden = false }
        try? FileManager.default.removeItem(atPath: fxLock)
        for s in stages { s.border.removeAllAnimations(); s.border.opacity = 0; s.arrow.opacity = 0 }
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.35) { exit(0) }
    }
    @objc func tick() {
        guard acting else { return }
        let p = NSEvent.mouseLocation, d = hypot(p.x - last.x, p.y - last.y)
        guard d > 0.5 else { return }
        CATransaction.begin(); CATransaction.setDisableActions(true)
        // afterimage: one clean streak that thins out behind the arrow, plus a few arrow ghosts along it
        hue += 1
        let c = hues[hue % hues.count], stamp = hypot(p.x - lastGhost.x, p.y - lastGhost.y) > 36
        for s in stages { streak(s, last, p, c); if stamp { ghost(s, last, ghosts[hue % ghosts.count]) } }
        if stamp { lastGhost = p }
        last = p
        for s in stages { s.arrow.position = CGPoint(x: p.x - s.origin.x, y: p.y - s.origin.y) }
        CATransaction.commit()
        nameTag.follow()
    }
    func streak(_ s: Stage, _ a: CGPoint, _ b: CGPoint, _ c: CGColor) {
        // starts at the arrow's body, not its tip
        let o = CGPoint(x: 5 - s.origin.x, y: -7 - s.origin.y), l = CAShapeLayer(), p = CGMutablePath()
        p.move(to: CGPoint(x: a.x + o.x, y: a.y + o.y)); p.addLine(to: CGPoint(x: b.x + o.x, y: b.y + o.y))
        l.path = p; l.strokeColor = c; l.lineWidth = 7; l.lineCap = .round; l.opacity = 0
        s.root.insertSublayer(l, below: s.arrow)
        run(l, 0.16, [("opacity", 0.6, 0), ("lineWidth", 7, 0.5)])
    }
    func ghost(_ s: Stage, _ q: CGPoint, _ img: CGImage) {
        let g = CALayer(); g.contents = img; g.bounds = s.arrow.bounds; g.anchorPoint = tip
        g.position = CGPoint(x: q.x - s.origin.x, y: q.y - s.origin.y); g.opacity = 0
        s.root.insertSublayer(g, below: s.arrow)
        run(g, 0.16, [("opacity", 0.35, 0), ("transform.scale", 1, 0.7)])
    }
    func pulse(_ p: CGPoint) {
        for s in stages {
            s.arrow.position = CGPoint(x: p.x - s.origin.x, y: p.y - s.origin.y)
            // spark: six short dashes fly out from the tip, none where the arrow's body is
            for (i, deg) in [150.0, 190, 230, 270, 310, 350].enumerated() {
                let l = CALayer(); l.bounds = CGRect(x: 0, y: 0, width: 11, height: 3.5); l.cornerRadius = 1.75; l.backgroundColor = hex(agy[i % 4])
                l.anchorPoint = CGPoint(x: 0, y: 0.5); l.opacity = 0; l.position = s.arrow.position
                s.root.insertSublayer(l, below: s.arrow)
                let t = -deg * .pi / 180   // layer y points up
                func at(_ r: Double, _ k: Double) -> CATransform3D {
                    CATransform3DScale(CATransform3DConcat(CATransform3DMakeRotation(t, 0, 0, 1), CATransform3DMakeTranslation(r * cos(t), r * sin(t), 0)), k, 1, 1)
                }
                let m = CAKeyframeAnimation(keyPath: "transform"); m.values = [at(6, 0.3), at(12, 1), at(22, 0.05)].map { NSValue(caTransform3D: $0) }; m.keyTimes = [0, 0.45, 1]
                let o = CAKeyframeAnimation(keyPath: "opacity"); o.values = [1, 1, 1]
                let g = CAAnimationGroup(); g.animations = [m, o]; g.duration = 0.2; g.timingFunction = CAMediaTimingFunction(name: .easeOut)
                l.add(g, forKey: nil)
                DispatchQueue.main.asyncAfter(deadline: .now() + 0.22) { l.removeFromSuperlayer() }
            }
            let a = CAKeyframeAnimation(keyPath: "transform.scale"); a.values = [1, 0.8, 1]; a.duration = 0.12; s.arrow.add(a, forKey: "press")
        }
    }
    func run(_ l: CALayer, _ secs: Double, _ props: [(String, Double, Double)], delay: Double = 0) {
        let g = CAAnimationGroup(); g.duration = secs; g.beginTime = CACurrentMediaTime() + delay; g.timingFunction = CAMediaTimingFunction(name: .easeOut)
        g.animations = props.map { let a = CABasicAnimation(keyPath: $0.0); a.fromValue = $0.1; a.toValue = $0.2; return a }
        l.add(g, forKey: nil)
        DispatchQueue.main.asyncAfter(deadline: .now() + secs + delay + 0.02) { l.removeFromSuperlayer() }
    }
}
var overlay: Overlay?
func runOverlay(owner: pid_t) -> Never {
    if overlayPid() != nil { exit(0) }
    let app = NSApplication.shared
    app.setActivationPolicy(.accessory)
    overlay = Overlay(owner: owner)
    DispatchQueue.main.async { try? "\(getpid())".write(toFile: fxLock, atomically: true, encoding: .utf8) }
    app.run()
    exit(0)
}
