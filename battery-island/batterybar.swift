// Menu bar battery that goes green while on the charger, like the iPhone. Replaces Apple's icon, which can't be tinted.
import AppKit
// Build: swiftc -O batterybar.swift -o ~/Applications/batterybar (run by LaunchAgent com.charlie.batterybar)
import IOKit.ps

func battery() -> [String: Any] {
    let blob = IOPSCopyPowerSourcesInfo().takeRetainedValue()
    let list = IOPSCopyPowerSourcesList(blob).takeRetainedValue() as [CFTypeRef]
    return list.lazy.compactMap { IOPSGetPowerSourceDescription(blob, $0)?.takeUnretainedValue() as? [String: Any] }.first ?? [:]
}

func icon(_ level: Int, _ plugged: Bool) -> NSImage {
    let image = NSImage(size: NSSize(width: 25, height: 14), flipped: false) { _ in
        let ink = NSColor.labelColor   // follows a light or dark menu bar
        let body = NSRect(x: 0.5, y: 1.5, width: 21, height: 11)
        ink.withAlphaComponent(0.4).set()
        NSBezierPath(roundedRect: body, xRadius: 3.5, yRadius: 3.5).stroke()
        NSBezierPath(roundedRect: NSRect(x: 22.5, y: 5, width: 2, height: 4), xRadius: 1, yRadius: 1).fill()
        let fill = plugged ? NSColor.systemGreen : level <= 20 ? .systemRed
            : ProcessInfo.processInfo.isLowPowerModeEnabled ? .systemYellow : ink
        fill.set()
        let inner = body.insetBy(dx: 2, dy: 2)
        NSBezierPath(roundedRect: inner, xRadius: 2, yRadius: 2).addClip()
        NSRect(x: inner.minX, y: inner.minY, width: inner.width * CGFloat(level) / 100, height: inner.height).fill()
        NSGraphicsContext.current?.cgContext.resetClip()
        if plugged {
            let bolt = NSBezierPath()
            let points: [(CGFloat, CGFloat)] = [(13, 12.5), (7.5, 6.2), (10.5, 6.2), (9, 1.5), (14.5, 7.8), (11.5, 7.8)]
            bolt.move(to: NSPoint(x: points[0].0, y: points[0].1))
            points.dropFirst().forEach { bolt.line(to: NSPoint(x: $0.0, y: $0.1)) }
            bolt.close()
            NSColor.black.withAlphaComponent(0.55).set()
            bolt.lineWidth = 1.5
            bolt.stroke()
            NSColor.white.set()
            bolt.fill()
        }
        return true
    }
    image.isTemplate = false
    return image
}

final class Bar: NSObject, NSApplicationDelegate, NSMenuDelegate {
    var item: NSStatusItem!
    let menu = NSMenu()

    func applicationDidFinishLaunching(_ note: Notification) {
        item = NSStatusBar.system.statusItem(withLength: NSStatusItem.variableLength)
        item.autosaveName = "charlieBattery"
        item.button?.imagePosition = .imageTrailing
        item.button?.font = .menuBarFont(ofSize: 12)
        menu.delegate = self
        item.menu = menu
        let source = IOPSNotificationCreateRunLoopSource({ _ in (NSApp.delegate as? Bar)?.draw() }, nil).takeRetainedValue()
        CFRunLoopAddSource(CFRunLoopGetMain(), source, .defaultMode)
        NotificationCenter.default.addObserver(forName: .NSProcessInfoPowerStateDidChange, object: nil, queue: .main) { [weak self] _ in self?.draw() }
        draw()
    }

    var level: Int { battery()[kIOPSCurrentCapacityKey] as? Int ?? 0 }
    var plugged: Bool { battery()[kIOPSPowerSourceStateKey] as? String == kIOPSACPowerValue }

    func draw() {
        item.button?.title = "\(level)% "
        item.button?.image = icon(level, plugged)
    }

    func menuNeedsUpdate(_ menu: NSMenu) {
        let info = battery()
        let minutes = info[plugged ? kIOPSTimeToFullChargeKey : kIOPSTimeToEmptyKey] as? Int ?? -1
        let time = minutes > 0 ? "\(minutes / 60)h \(minutes % 60)m \(plugged ? "until full" : "left")"
            : plugged && level >= 100 ? "Fully charged" : plugged && minutes == 0 ? "Not charging" : "Calculating…"
        menu.removeAllItems()
        menu.addItem(withTitle: plugged ? "Power Adapter" : "On Battery", action: nil, keyEquivalent: "")
        menu.addItem(withTitle: time, action: nil, keyEquivalent: "")
        menu.addItem(.separator())
        menu.addItem(withTitle: "Battery Settings…", action: #selector(settings), keyEquivalent: "").target = self
    }

    @objc func settings() {
        NSWorkspace.shared.open(URL(string: "x-apple.systempreferences:com.apple.Battery-Settings.extension")!)
    }
}

let app = NSApplication.shared
let bar = Bar()
app.delegate = bar
app.setActivationPolicy(.accessory)
app.run()
