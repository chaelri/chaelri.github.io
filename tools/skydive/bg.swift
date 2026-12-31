// Phase 2: Background macOS GUI input via SkyLight SPI (SLEventPostToPid + window-stamped events).
// Moves zero hardware cursor, raises zero windows, and keeps Skydive's LOCKED safety checks intact.
import AppKit
import ApplicationServices
import Darwin
import Foundation

@_silgen_name("_AXUIElementGetWindow")
private func _AXUIElementGetWindow(_ element: AXUIElement, _ outWindow: UnsafeMutablePointer<CGWindowID>) -> AXError

private let kFieldTargetPid: UInt32 = 40
private let kFieldWindowNumber: UInt32 = 51
private let kFieldGestureId: UInt32 = 58
private let kFieldSubtype: UInt32 = 7
private let kFieldWindowUnderPointer: UInt32 = 91
private let kFieldWindowUnderPointerCanHandle: UInt32 = 92

enum SkyLight {
    typealias PostToPidFn = @convention(c) (pid_t, UnsafeMutableRawPointer) -> Void
    typealias SetWindowLocFn = @convention(c) (UnsafeMutableRawPointer, CGPoint) -> Void
    typealias SetIntFieldFn = @convention(c) (UnsafeMutableRawPointer, UInt32, Int64) -> Void

    private static let handle: UnsafeMutableRawPointer? = {
        dlopen("/System/Library/PrivateFrameworks/SkyLight.framework/SkyLight", RTLD_LAZY | RTLD_GLOBAL)
    }()

    private static let _postToPid: PostToPidFn? = {
        _ = handle
        guard let sym = dlsym(UnsafeMutableRawPointer(bitPattern: -2), "SLEventPostToPid") else { return nil }
        return unsafeBitCast(sym, to: PostToPidFn.self)
    }()

    private static let _setWindowLoc: SetWindowLocFn? = {
        _ = handle
        guard let sym = dlsym(UnsafeMutableRawPointer(bitPattern: -2), "CGEventSetWindowLocation") else { return nil }
        return unsafeBitCast(sym, to: SetWindowLocFn.self)
    }()

    private static let _setIntField: SetIntFieldFn? = {
        _ = handle
        guard let sym = dlsym(UnsafeMutableRawPointer(bitPattern: -2), "SLEventSetIntegerValueField") else { return nil }
        return unsafeBitCast(sym, to: SetIntFieldFn.self)
    }()

    static var available: Bool { _postToPid != nil }

    static func postToPid(_ pid: pid_t, _ event: CGEvent) {
        event.setIntegerValueField(.eventSourceUserData, value: magic)
        let raw = Unmanaged.passUnretained(event).toOpaque()
        if let fn = _postToPid {
            fn(pid, raw)
        } else {
            event.postToPid(pid)
        }
    }

    static func setField(_ event: CGEvent, _ field: UInt32, _ value: Int64) {
        let raw = Unmanaged.passUnretained(event).toOpaque()
        if let setInt = _setIntField {
            setInt(raw, field, value)
        } else if let f = CGEventField(rawValue: field) {
            event.setIntegerValueField(f, value: value)
        }
    }

    static func stampWindow(_ event: CGEvent, pid: pid_t, wid: CGWindowID, local: CGPoint, gesture: Int64 = 0, subtype: Int64 = 0) {
        let raw = Unmanaged.passUnretained(event).toOpaque()
        if let setLoc = _setWindowLoc {
            setLoc(raw, local)
        }
        // windowNumber (51), kCGMouseEventWindowUnderMousePointer (91), ...ThatCanHandleThisEvent (92)
        setField(event, kFieldWindowNumber, Int64(wid))
        setField(event, kFieldWindowUnderPointer, Int64(wid))
        setField(event, kFieldWindowUnderPointerCanHandle, Int64(wid))
        setField(event, kFieldTargetPid, Int64(pid))
        if gesture != 0 { setField(event, kFieldGestureId, gesture) }
        if subtype != 0 { setField(event, kFieldSubtype, subtype) }
    }
}

private let keyForwarderBundles: Set<String> = [
    "com.apple.screencontinuity",   // iPhone Mirroring
    "com.apple.screensharing",      // Screen Sharing
    "com.apple.iphonesimulator",    // Xcode iOS Simulator
]

func bgCheckApp(_ app: NSRunningApplication) throws {
    let b = (app.bundleIdentifier ?? "").lowercased()
    let n = (app.localizedName ?? appName).lowercased()
    if keyForwarderBundles.contains(b) || n == phoneApp.lowercased() || n == "screen sharing" || n == "simulator" {
        throw Fail(msg: "REFUSED (key_forwarder_needs_foreground): \(app.localizedName ?? appName) forwards physical input and cannot run in --bg mode.")
    }
}

func windowID(of win: AXUIElement, pid: pid_t) -> CGWindowID? {
    var wid: CGWindowID = 0
    if _AXUIElementGetWindow(win, &wid) == .success, wid != 0 { return wid }
    guard let f = frame(win) else { return nil }
    let list = CGWindowListCopyWindowInfo([.optionAll, .excludeDesktopElements], kCGNullWindowID) as? [[String: Any]] ?? []
    for info in list {
        guard (info[kCGWindowOwnerPID as String] as? pid_t) == pid,
              (info[kCGWindowLayer as String] as? Int) == 0,
              let b = info[kCGWindowBounds as String] as? NSDictionary,
              let r = CGRect(dictionaryRepresentation: b),
              abs(r.minX - f.minX) < 2, abs(r.minY - f.minY) < 2,
              abs(r.width - f.width) < 2, abs(r.height - f.height) < 2,
              let num = info[kCGWindowNumber as String] as? UInt32 else { continue }
        return CGWindowID(num)
    }
    return nil
}

struct BgTarget {
    let app: NSRunningApplication
    let ax: AXUIElement
    let win: AXUIElement
    let wid: CGWindowID
    let rect: CGRect
}

func bgTarget() throws -> BgTarget {
    let (a, ax) = try targetApp()
    try bgCheckApp(a)
    let w = try reachWindow()
    guard let r = frame(w), r.width > 1, r.height > 1 else {
        throw Fail(msg: "REFUSED (window_not_accessible_in_background): \(appName) window has no frame.")
    }
    guard let wid = windowID(of: w, pid: a.processIdentifier) else {
        throw Fail(msg: "REFUSED (window_id_unavailable): could not resolve window ID for \(appName).")
    }
    return BgTarget(app: a, ax: ax, win: w, wid: wid, rect: r)
}

// AppKit activation lease: tells an inactive native app it is active WITHOUT calling WindowServer raise/frontmost.
// Skipped for Chromium (where SLEventPostToPid / AXPress works directly without it).
private func postAppKitActivation(pid: pid_t, wid: CGWindowID, active: Bool) {
    guard let ns = NSEvent.otherEvent(
        with: .appKitDefined,
        location: .zero,
        modifierFlags: [],
        timestamp: 0,
        windowNumber: Int(wid),
        context: nil,
        subtype: active ? 1 : 2,
        data1: 0,
        data2: 0
    ), let cg = ns.cgEvent else { return }
    SkyLight.postToPid(pid, cg)
}

private func withBgActivation<T>(_ t: BgTarget, _ body: () throws -> T) rethrows -> T {
    let need = !t.app.isActive && !isChromiumApp(t.app)
    if need {
        postAppKitActivation(pid: t.app.processIdentifier, wid: t.wid, active: true)
        usleep(20000)
    }
    defer {
        if need {
            usleep(20000)
            postAppKitActivation(pid: t.app.processIdentifier, wid: t.wid, active: false)
        }
    }
    return try body()
}

private func bgMouse(_ t: BgTarget, _ type: CGEventType, screen: CGPoint, clicks: Int64 = 1, gesture: Int64 = 0) {
    let right = type == .rightMouseDown || type == .rightMouseUp
    let local = CGPoint(x: screen.x - t.rect.minX, y: screen.y - t.rect.minY)
    let e: CGEvent
    if !isChromiumApp(t.app), let nsType: NSEvent.EventType = {
        switch type {
        case .mouseMoved: return .mouseMoved
        case .leftMouseDown: return .leftMouseDown
        case .leftMouseUp: return .leftMouseUp
        case .rightMouseDown: return .rightMouseDown
        case .rightMouseUp: return .rightMouseUp
        default: return nil
        }
    }() {
        // AppKit looks up the target NSWindow via NSEvent.windowNumber and bottom-left window coordinates.
        let winPt = NSPoint(x: local.x, y: t.rect.height - local.y)
        let pressure: Float = (type == .leftMouseDown || type == .rightMouseDown) ? 1.0 : 0.0
        guard let ns = NSEvent.mouseEvent(
            with: nsType,
            location: winPt,
            modifierFlags: [],
            timestamp: ProcessInfo.processInfo.systemUptime,
            windowNumber: Int(t.wid),
            context: nil,
            eventNumber: 0,
            clickCount: type == .mouseMoved ? 0 : Int(clicks),
            pressure: pressure
        ), let cg = ns.cgEvent else { return }
        cg.location = screen
        e = cg
    } else {
        guard let cg = CGEvent(mouseEventSource: nil, mouseType: type, mouseCursorPosition: screen, mouseButton: right ? .right : .left) else { return }
        e = cg
    }
    if type != .mouseMoved {
        e.setIntegerValueField(.mouseEventClickState, value: clicks)
        e.setIntegerValueField(.mouseEventButtonNumber, value: right ? 1 : 0)
    }
    let subtype: Int64 = type == .mouseMoved ? 0 : 3
    SkyLight.stampWindow(e, pid: t.app.processIdentifier, wid: t.wid, local: local, gesture: gesture, subtype: subtype)
    SkyLight.postToPid(t.app.processIdentifier, e)
}

private func bgPressAt(_ t: BgTarget, kind: Press, screen: CGPoint) {
    let gesture = Int64(DispatchTime.now().uptimeNanoseconds & 0x7FFF_FFFF)
    withBgActivation(t) {
        bgMouse(t, .mouseMoved, screen: screen, gesture: gesture)
        usleep(15000)
        // Chromium user-activation primer: an off-screen click at (-1, -1) opens Chromium's activation gate without hitting any DOM node.
        if isChromiumApp(t.app), kind != .none {
            let off = CGPoint(x: -1, y: -1)
            let localOff = CGPoint(x: -10000, y: -10000)
            for mt in [CGEventType.leftMouseDown, CGEventType.leftMouseUp] {
                if let pe = CGEvent(mouseEventSource: nil, mouseType: mt, mouseCursorPosition: off, mouseButton: .left) {
                    pe.setIntegerValueField(.mouseEventClickState, value: 1)
                    pe.setIntegerValueField(.mouseEventButtonNumber, value: 0)
                    SkyLight.stampWindow(pe, pid: t.app.processIdentifier, wid: t.wid, local: localOff, gesture: gesture, subtype: 3)
                    SkyLight.postToPid(t.app.processIdentifier, pe)
                }
                usleep(12000)
            }
            usleep(80000)
        }
        switch kind {
        case .none:
            break
        case .left:
            bgMouse(t, .leftMouseDown, screen: screen, clicks: 1, gesture: gesture)
            usleep(25000)
            bgMouse(t, .leftMouseUp, screen: screen, clicks: 1, gesture: gesture)
        case .right:
            bgMouse(t, .rightMouseDown, screen: screen, clicks: 1, gesture: gesture)
            usleep(25000)
            bgMouse(t, .rightMouseUp, screen: screen, clicks: 1, gesture: gesture)
        case .double:
            for n in 1...2 {
                bgMouse(t, .leftMouseDown, screen: screen, clicks: Int64(n), gesture: gesture)
                usleep(20000)
                bgMouse(t, .leftMouseUp, screen: screen, clicks: Int64(n), gesture: gesture)
                usleep(35000)
            }
        }
        // Trailing mouse move wakes toolkits that defer repaint until the next event.
        usleep(15000)
        bgMouse(t, .mouseMoved, screen: screen, gesture: gesture)
    }
}

func bgClickElement(_ text: String, kind: Press, role: String?, nth: Int?, wait: Double) throws -> String {
    let t = try bgTarget()
    let h = try one(text, role: role, nth: nth, wait: wait)
    if kind != .none, kind != .right { try lock(h.e, also: h.label) }
    // AX-first for plain left click: if AXPress succeeds and doesn't look like a silent no-op, we're done.
    if kind == .left {
        if let res = try? pressDirect(text, role: role, nth: nth, wait: 0.2), !res.suspectedNoop {
            return "bg-pressed \(show(res.hit)) (route=ax)"
        }
    }
    var r = frame(h.e) ?? h.rect
    if !t.rect.intersects(r) {
        AXUIElementPerformAction(h.e, "AXScrollToVisible" as CFString)
        usleep(120000)
        r = frame(h.e) ?? r
    }
    guard r.width > 0, r.height > 0 else { throw Fail(msg: "off screen in background: \(show(h))") }
    let p = CGPoint(x: r.midX, y: r.midY)
    bgPressAt(t, kind: kind, screen: p)
    let route = SkyLight.available ? "skylight" : "cg_pid"
    return "bg-clicked \(show(h)) (route=\(route))"
}

func bgClickPoint(_ p: CGPoint, kind: Press) throws -> String {
    let t = try bgTarget()
    guard t.rect.contains(p) else {
        throw Fail(msg: "REFUSED (point_outside_window): \(Int(p.x)),\(Int(p.y)) is outside \(appName) window \(Int(t.rect.minX)),\(Int(t.rect.minY)) \(Int(t.rect.width))x\(Int(t.rect.height))")
    }
    var hit: AXUIElement?
    if kind != .none, kind != .right,
       AXUIElementCopyElementAtPosition(t.ax, Float(p.x), Float(p.y), &hit) == .success,
       let hit {
        try lock(hit)
    }
    bgPressAt(t, kind: kind, screen: p)
    let route = SkyLight.available ? "skylight" : "cg_pid"
    return "bg-clicked \(Int(p.x)),\(Int(p.y)) (route=\(route))"
}

func bgKey(_ combo: String) throws {
    let t = try bgTarget()
    var parts = combo.lowercased().split(separator: "+").map(String.init)
    guard let k = parts.popLast(), let code = codes[k] else { throw Fail(msg: "unknown key: \(combo)") }
    if !ownKeys { try lockKey(k, parts) }
    var fl: CGEventFlags = []
    for m in parts {
        switch m {
        case "cmd": fl.insert(.maskCommand)
        case "shift": fl.insert(.maskShift)
        case "alt", "opt": fl.insert(.maskAlternate)
        case "ctrl": fl.insert(.maskControl)
        default: throw Fail(msg: "unknown modifier: \(m)")
        }
    }
    withBgActivation(t) {
        for down in [true, false] {
            if let e = CGEvent(keyboardEventSource: nil, virtualKey: code, keyDown: down) {
                e.flags = fl
                SkyLight.postToPid(t.app.processIdentifier, e)
            }
            usleep(8000)
        }
    }
}

func bgType(_ s: String) throws -> String {
    if s.contains("\n") { throw Fail(msg: "a line break could send a message; use type, then key shift+enter, then type") }
    let t = try bgTarget()
    // Try AXSelectedText insert first (zero synthetic keys, preserves existing text).
    if let f = try? focused(), editable.contains(str(f, "AXRole")) {
        let before = str(f, "AXValue")
        AXUIElementSetAttributeValue(f, "AXSelectedText" as CFString, s as CFString)
        if poll(0.4, { let cur = str(f, "AXValue"); return (cur != before && cur.contains(s)) || (s.isEmpty && cur == before) ? true : nil }) != nil {
            return "bg-inserted via AXSelectedText"
        }
    }
    withBgActivation(t) {
        for u in utf16Chunks(s) {
            for down in [true, false] {
                if let e = CGEvent(keyboardEventSource: nil, virtualKey: 0, keyDown: down) {
                    e.flags = []
                    e.keyboardSetUnicodeString(stringLength: u.count, unicodeString: u)
                    SkyLight.postToPid(t.app.processIdentifier, e)
                }
            }
            usleep(6000)
        }
    }
    if let f = try? focused(), editable.contains(str(f, "AXRole")) {
        guard poll(1.5, { str(f, "AXValue").contains(s) ? true : nil }) != nil else {
            throw Fail(msg: "bg-typed, but the box reads \"\(str(f, "AXValue").prefix(80))\"")
        }
    }
    return "bg-typed (route=\(SkyLight.available ? "skylight" : "cg_pid"))"
}

func bgFill(_ label: String, _ value: String, role: String?, nth: Int?, wait: Double) throws -> String {
    let t = try bgTarget()
    if (try? setDirect(label, value, role: role, nth: nth, wait: min(wait, 1.0))) != nil {
        return "bg-set and read back (route=ax)"
    }
    let h = try one(label, role: role, nth: nth, wait: wait)
    let r = frame(h.e) ?? h.rect
    let p = CGPoint(x: r.midX, y: r.midY)
    bgPressAt(t, kind: .left, screen: p)
    usleep(50000)
    if let f = try? focused(), editable.contains(str(f, "AXRole")), !str(f, "AXValue").isEmpty {
        try bgKey("cmd+a")
        try bgKey("delete")
        usleep(30000)
    }
    if !value.isEmpty { _ = try bgType(value) }
    return "bg-filled and read back (route=\(SkyLight.available ? "skylight" : "cg_pid"))"
}

func bgScroll(_ dir: String, _ amount: Double, over target: AXUIElement?, point: CGPoint?) throws -> String {
    guard ["up", "down"].contains(dir) else { throw Fail(msg: "scroll up|down [points]") }
    let t = try bgTarget()
    if scrollAX(dir, amount, over: target) {
        return "bg-scrolled \(dir) (route=ax_scrollbar)"
    }
    if isChromiumApp(t.app) {
        throw Fail(msg: "REFUSED (chromium_drops_background_scroll): Chrome drops background scroll wheels. Use --cdp for background browsing, or run without --bg.")
    }
    let p = point ?? CGPoint(x: t.rect.midX, y: t.rect.midY)
    let local = CGPoint(x: p.x - t.rect.minX, y: p.y - t.rect.minY)
    withBgActivation(t) {
        var left = Int32(amount)
        while left > 0 {
            let d = min(left, 120); left -= d
            if let e = CGEvent(scrollWheelEvent2Source: nil, units: .pixel, wheelCount: 1, wheel1: dir == "down" ? -d : d, wheel2: 0, wheel3: 0) {
                e.location = p
                SkyLight.stampWindow(e, pid: t.app.processIdentifier, wid: t.wid, local: local)
                SkyLight.postToPid(t.app.processIdentifier, e)
            }
            usleep(8000)
        }
    }
    return "bg-scrolled \(dir) (route=\(SkyLight.available ? "skylight" : "cg_pid"))"
}
