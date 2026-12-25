// What Charlie sees while Skydive is in control: a thin agy border, the agy arrow with an afterimage, a round click pulse.
// Same look as chrome-mcp/extension (option B). Click-through, one process, leaves by itself.
import AppKit
import QuartzCore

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
    let ghosts: [CGImage] = (0..<32).map { i in
        let t = Double(i) / 8, a = agy[Int(t) % 4], b = agy[(Int(t) + 1) % 4], f = t - floor(t)
        func mix(_ s: Int) -> Int { Int(Double(a >> s & 255) * (1 - f) + Double(b >> s & 255) * f) << s }
        let c = mix(16) | mix(8) | mix(0)
        return arrowImage([c, c], stroke: false)
    }
    let stages: [Stage]
    var owner: pid_t, acting = false, lastSeen = Date(), last = NSEvent.mouseLocation, hue = 0, hidden = false
    var link: CADisplayLink?, monitor: Any?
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
        lastSeen = Date()
        switch p[0] {
        case "act": owner = who; set(true)
        case "think": set(false)
        default: leave()
        }
    }
    func check() {
        if acting, kill(owner, 0) != 0 { lastSeen = Date(); set(false) }        // command was killed: give the mouse back
        if !acting, Date().timeIntervalSince(lastSeen) > 25 { leave() }          // nothing more came
    }
    func set(_ on: Bool) {
        acting = on
        if on != hidden { if on { CGDisplayHideCursor(CGMainDisplayID()) } else { CGDisplayShowCursor(CGMainDisplayID()) }; hidden = on }
        last = NSEvent.mouseLocation
        for s in stages {
            s.arrow.opacity = on ? 1 : 0
            s.border.opacity = on ? 1 : 0.55
            s.border.removeAnimation(forKey: "breathe")
            if !on { // between commands: slow breathing = still in control, thinking
                let a = CABasicAnimation(keyPath: "opacity"); a.fromValue = 0.65; a.toValue = 0.25; a.duration = 1.3
                a.autoreverses = true; a.repeatCount = .infinity; a.timingFunction = CAMediaTimingFunction(name: .easeInEaseOut)
                s.border.add(a, forKey: "breathe")
            }
        }
    }
    func leave() {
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
        // afterimage: arrows left along the path, further apart the faster it moves
        let gap = max(5, d / 10), n = Int(d / gap)
        if n > 0 {
            for i in 0..<n {
                let t = CGFloat(i) / CGFloat(n), q = CGPoint(x: last.x + (p.x - last.x) * t, y: last.y + (p.y - last.y) * t)
                hue += 1
                for s in stages { ghost(s, q, ghosts[hue / 2 % ghosts.count]) }
            }
            last = p
        }
        for s in stages { s.arrow.position = CGPoint(x: p.x - s.origin.x, y: p.y - s.origin.y) }
        CATransaction.commit()
    }
    func ghost(_ s: Stage, _ q: CGPoint, _ img: CGImage) {
        let g = CALayer(); g.contents = img; g.bounds = s.arrow.bounds; g.anchorPoint = tip
        g.position = CGPoint(x: q.x - s.origin.x, y: q.y - s.origin.y); g.opacity = 0
        s.root.insertSublayer(g, below: s.arrow)
        run(g, 0.5, [("opacity", 0.3, 0), ("transform.scale", 1, 0.6)])
    }
    func pulse(_ p: CGPoint) {
        for s in stages {
            s.arrow.position = CGPoint(x: p.x - s.origin.x, y: p.y - s.origin.y)
            for i in 0..<2 {
                let r = CAShapeLayer(); r.bounds = CGRect(x: 0, y: 0, width: 32, height: 32); r.path = CGPath(ellipseIn: r.bounds, transform: nil)
                r.fillColor = nil; r.strokeColor = hex(agy[i]); r.lineWidth = 2; r.opacity = 0
                r.position = s.arrow.position; s.root.insertSublayer(r, below: s.arrow)
                run(r, 0.42, [("opacity", 0.95, 0), ("transform.scale", 0.35, 2.4)], delay: Double(i) * 0.07)
            }
            let a = CAKeyframeAnimation(keyPath: "transform.scale"); a.values = [1, 0.8, 1]; a.duration = 0.2; s.arrow.add(a, forKey: "press")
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
