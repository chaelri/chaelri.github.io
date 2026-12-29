// Menu bar battery: real %, bolt + live watts when idle on AC, and clean NSPopover UI.
// Build: swiftc -O batterybar.swift -o ~/Applications/batterybar (run by LaunchAgent com.charlie.batterybar)
import AppKit
import IOKit
import IOKit.ps

struct Telemetry {
    var watts: Double = 0
    var health: Int = 100
    var cycles: Int = 0
}

func battery() -> [String: Any] {
    let blob = IOPSCopyPowerSourcesInfo().takeRetainedValue()
    let list = IOPSCopyPowerSourcesList(blob).takeRetainedValue() as [CFTypeRef]
    return list.lazy.compactMap { IOPSGetPowerSourceDescription(blob, $0)?.takeUnretainedValue() as? [String: Any] }.first ?? [:]
}

private var cachedHealth: (value: Int, at: Date)?

func systemBatteryHealth() -> Int? {
    if let c = cachedHealth, Date().timeIntervalSince(c.at) < 600 { return c.value }
    let task = Process()
    task.executableURL = URL(fileURLWithPath: "/usr/sbin/system_profiler")
    task.arguments = ["SPPowerDataType", "-json"]
    let pipe = Pipe()
    task.standardOutput = pipe
    task.standardError = FileHandle.nullDevice
    guard (try? task.run()) != nil else { return cachedHealth?.value }
    let data = pipe.fileHandleForReading.readDataToEndOfFile()
    task.waitUntilExit()
    guard let json = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
          let items = json["SPPowerDataType"] as? [[String: Any]],
          let bat = items.first(where: { $0["sppower_battery_health_info"] != nil }),
          let info = bat["sppower_battery_health_info"] as? [String: Any],
          let raw = info["sppower_battery_health_maximum_capacity"] as? String,
          let pct = Int(raw.replacingOccurrences(of: "%", with: "").trimmingCharacters(in: .whitespaces)) else {
        return cachedHealth?.value
    }
    cachedHealth = (pct, Date())
    return pct
}

func readTelemetry(plugged: Bool) -> Telemetry {
    var t = Telemetry()
    let service = IOServiceGetMatchingService(kIOMainPortDefault, IOServiceMatching("AppleSmartBattery"))
    guard service != 0 else { return t }
    defer { IOObjectRelease(service) }
    var propsRef: Unmanaged<CFMutableDictionary>?
    guard IORegistryEntryCreateCFProperties(service, &propsRef, kCFAllocatorDefault, 0) == KERN_SUCCESS,
          let props = propsRef?.takeRetainedValue() as? [String: Any] else { return t }

    if let cycles = props["CycleCount"] as? Int { t.cycles = cycles }
    if let sysHealth = systemBatteryHealth() {
        t.health = sysHealth
    } else if let nom = props["NominalChargeCapacity"] as? Int,
       let des = props["DesignCapacity"] as? Int, des > 0 {
        t.health = min(100, Int(round(Double(nom) / Double(des) * 100.0)))
    }
    if let pt = props["PowerTelemetryData"] as? [String: Any] {
        if plugged, let sysIn = pt["SystemPowerIn"] as? Int, sysIn > 0 {
            t.watts = Double(sysIn) / 1000.0
        } else if let sysLoad = pt["SystemLoad"] as? Int, sysLoad > 0 {
            t.watts = Double(sysLoad) / 1000.0
        } else if let batPow = pt["BatteryPower"] as? Int {
            t.watts = Double(abs(batPow)) / 1000.0
        }
    }
    return t
}

// Red means 20% real charge.
var lowAt: Int { 20 }

func batteryIcon(_ level: Int, _ plugged: Bool, scale: CGFloat = 1.0) -> NSImage {
    let w = 25 * scale, h = 14 * scale
    let image = NSImage(size: NSSize(width: w, height: h), flipped: false) { _ in
        let ctx = NSGraphicsContext.current?.cgContext
        ctx?.saveGState()
        ctx?.scaleBy(x: scale, y: scale)
        let ink = NSColor.labelColor
        let body = NSRect(x: 0.5, y: 0.5, width: 21, height: 13)
        ink.withAlphaComponent(0.4).set()
        NSBezierPath(roundedRect: body, xRadius: 4, yRadius: 4).stroke()
        NSBezierPath(roundedRect: NSRect(x: 22.5, y: 4.5, width: 2, height: 5), xRadius: 1, yRadius: 1).fill()
        let fill = plugged ? NSColor.systemGreen : level <= lowAt ? .systemRed
            : ProcessInfo.processInfo.isLowPowerModeEnabled ? .systemYellow : ink
        fill.set()
        let inner = body.insetBy(dx: 2, dy: 2)
        NSBezierPath(roundedRect: inner, xRadius: 2, yRadius: 2).addClip()
        NSRect(x: inner.minX, y: inner.minY, width: inner.width * CGFloat(max(0, min(100, level))) / 100, height: inner.height).fill()
        ctx?.resetClip()
        if plugged {
            let bolt = NSBezierPath()
            let points: [(CGFloat, CGFloat)] = [(13, 13), (7, 6), (10.5, 6), (9, 1), (15, 8), (11.5, 8)]
            bolt.move(to: NSPoint(x: points[0].0, y: points[0].1))
            points.dropFirst().forEach { bolt.line(to: NSPoint(x: $0.0, y: $0.1)) }
            bolt.close()
            NSColor.black.withAlphaComponent(0.55).set()
            bolt.lineWidth = 1.5
            bolt.stroke()
            NSColor.white.set()
            bolt.fill()
        }
        ctx?.restoreGState()
        return true
    }
    image.isTemplate = false
    return image
}

func boltIcon() -> NSImage {
    let image = NSImage(size: NSSize(width: 12, height: 14), flipped: false) { _ in
        let bolt = NSBezierPath()
        let points: [(CGFloat, CGFloat)] = [(8.5, 13.5), (1.5, 6.2), (5.5, 6.2), (3.5, 0.5), (10.5, 7.8), (6.5, 7.8)]
        bolt.move(to: NSPoint(x: points[0].0, y: points[0].1))
        points.dropFirst().forEach { bolt.line(to: NSPoint(x: $0.0, y: $0.1)) }
        bolt.close()
        NSColor.systemGreen.set()
        bolt.fill()
        return true
    }
    image.isTemplate = false
    return image
}

final class PopoverVC: NSViewController {
    weak var bar: Bar?
    let sourceLabel = NSTextField(labelWithString: "")
    let wattsLabel = NSTextField(labelWithString: "")
    let pctLabel = NSTextField(labelWithString: "")
    let batView = NSImageView()
    let barTrack = NSView()
    let barFill = NSView()
    var barFillWidth: NSLayoutConstraint?
    let capSwitch = NSSwitch()
    let lpmSwitch = NSSwitch()
    let healthLabel = NSTextField(labelWithString: "")

    override func loadView() {
        preferredContentSize = NSSize(width: 280, height: 226)
        let root = NSVisualEffectView(frame: NSRect(x: 0, y: 0, width: 280, height: 226))
        root.material = .popover
        root.state = .active
        root.blendingMode = .behindWindow
        self.view = root

        sourceLabel.font = .systemFont(ofSize: 14, weight: .semibold)
        sourceLabel.textColor = .labelColor

        wattsLabel.font = .monospacedDigitSystemFont(ofSize: 12, weight: .medium)
        wattsLabel.textColor = .secondaryLabelColor
        wattsLabel.alignment = .right

        pctLabel.font = .monospacedDigitSystemFont(ofSize: 36, weight: .bold)
        pctLabel.textColor = .labelColor

        batView.imageScaling = .scaleProportionallyDown

        barTrack.wantsLayer = true
        barTrack.layer?.backgroundColor = NSColor.labelColor.withAlphaComponent(0.12).cgColor
        barTrack.layer?.cornerRadius = 3

        barFill.wantsLayer = true
        barFill.layer?.backgroundColor = NSColor.systemGreen.cgColor
        barFill.layer?.cornerRadius = 3
        barTrack.addSubview(barFill)
        barFill.translatesAutoresizingMaskIntoConstraints = false
        let wCons = barFill.widthAnchor.constraint(equalTo: barTrack.widthAnchor, multiplier: 0.8)
        barFillWidth = wCons
        NSLayoutConstraint.activate([
            barFill.leadingAnchor.constraint(equalTo: barTrack.leadingAnchor),
            barFill.topAnchor.constraint(equalTo: barTrack.topAnchor),
            barFill.bottomAnchor.constraint(equalTo: barTrack.bottomAnchor),
            wCons,
        ])

        let capLbl = NSTextField(labelWithString: "Limit Charge to 80%")
        capLbl.font = .systemFont(ofSize: 14, weight: .regular)
        capSwitch.controlSize = .small
        capSwitch.target = self
        capSwitch.action = #selector(onCapToggle)

        let lpmLbl = NSTextField(labelWithString: "Low Power Mode")
        lpmLbl.font = .systemFont(ofSize: 14, weight: .regular)
        lpmSwitch.controlSize = .small
        lpmSwitch.target = self
        lpmSwitch.action = #selector(onLpmToggle)

        healthLabel.font = .monospacedDigitSystemFont(ofSize: 12, weight: .regular)
        healthLabel.textColor = .secondaryLabelColor

        let settingsBtn = NSButton(title: "Settings…", target: self, action: #selector(onSettings))
        settingsBtn.isBordered = false
        settingsBtn.font = .systemFont(ofSize: 12, weight: .semibold)
        settingsBtn.contentTintColor = .labelColor

        let topRow = NSStackView(views: [sourceLabel, NSView(), wattsLabel])
        topRow.orientation = .horizontal

        let heroRow = NSStackView(views: [pctLabel, NSView(), batView])
        heroRow.orientation = .horizontal
        heroRow.alignment = .centerY

        let div1 = NSBox(); div1.boxType = .separator
        let capRow = NSStackView(views: [capLbl, NSView(), capSwitch])
        capRow.orientation = .horizontal
        let lpmRow = NSStackView(views: [lpmLbl, NSView(), lpmSwitch])
        lpmRow.orientation = .horizontal

        let div2 = NSBox(); div2.boxType = .separator
        let footRow = NSStackView(views: [healthLabel, NSView(), settingsBtn])
        footRow.orientation = .horizontal

        let stack = NSStackView(views: [topRow, heroRow, barTrack, div1, capRow, lpmRow, div2, footRow])
        stack.orientation = .vertical
        stack.alignment = .leading
        stack.spacing = 12
        stack.setCustomSpacing(6, after: heroRow)
        stack.setCustomSpacing(14, after: barTrack)
        stack.translatesAutoresizingMaskIntoConstraints = false
        root.addSubview(stack)

        NSLayoutConstraint.activate([
            stack.topAnchor.constraint(equalTo: root.topAnchor, constant: 16),
            stack.leadingAnchor.constraint(equalTo: root.leadingAnchor, constant: 16),
            stack.trailingAnchor.constraint(equalTo: root.trailingAnchor, constant: -16),
            stack.bottomAnchor.constraint(equalTo: root.bottomAnchor, constant: -14),
            topRow.widthAnchor.constraint(equalTo: stack.widthAnchor),
            heroRow.widthAnchor.constraint(equalTo: stack.widthAnchor),
            barTrack.widthAnchor.constraint(equalTo: stack.widthAnchor),
            barTrack.heightAnchor.constraint(equalToConstant: 6),
            div1.widthAnchor.constraint(equalTo: stack.widthAnchor),
            capRow.widthAnchor.constraint(equalTo: stack.widthAnchor),
            lpmRow.widthAnchor.constraint(equalTo: stack.widthAnchor),
            div2.widthAnchor.constraint(equalTo: stack.widthAnchor),
            footRow.widthAnchor.constraint(equalTo: stack.widthAnchor),
        ])
    }

    func refresh() {
        guard let bar = bar else { return }
        let plugged = bar.plugged
        let limit = bar.chargeLimit
        let disp = bar.displayLevel
        let tel = readTelemetry(plugged: plugged)

        sourceLabel.stringValue = plugged ? "AC Power" : "On Battery"
        let wStr = String(format: "%.1f W", tel.watts)
        wattsLabel.stringValue = plugged ? "\(wStr) · Wall" : wStr

        pctLabel.stringValue = "\(disp)%"
        batView.image = batteryIcon(disp, plugged, scale: 1.35)

        let fillColor: NSColor = plugged ? .systemGreen : disp <= lowAt ? .systemRed
            : ProcessInfo.processInfo.isLowPowerModeEnabled ? .systemYellow : .labelColor
        barFill.layer?.backgroundColor = fillColor.cgColor

        if let old = barFillWidth { old.isActive = false }
        let frac = max(0.02, min(1.0, CGFloat(disp) / 100.0))
        let next = barFill.widthAnchor.constraint(equalTo: barTrack.widthAnchor, multiplier: frac)
        next.isActive = true
        barFillWidth = next

        capSwitch.state = limit < 100 ? .on : .off
        lpmSwitch.state = ProcessInfo.processInfo.isLowPowerModeEnabled ? .on : .off
        healthLabel.stringValue = "\(tel.health)% health · \(tel.cycles) cycles"
    }

    @objc func onCapToggle() {
        bar?.setChargeLimit(capSwitch.state == .on ? 80 : 100)
    }
    @objc func onLpmToggle() { bar?.toggleLowPower() }
    @objc func onSettings() { bar?.openSettings() }
}

final class Bar: NSObject, NSApplicationDelegate, NSPopoverDelegate {
    var item: NSStatusItem!
    let popover = NSPopover()
    let popVC = PopoverVC()
    var timer: Timer?

    func applicationDidFinishLaunching(_ note: Notification) {
        item = NSStatusBar.system.statusItem(withLength: NSStatusItem.variableLength)
        item.autosaveName = "charlieBattery"
        item.button?.font = .monospacedDigitSystemFont(ofSize: 12, weight: .medium)
        item.button?.target = self
        item.button?.action = #selector(togglePopover)
        item.button?.sendAction(on: [.leftMouseUp, .rightMouseUp])

        popVC.bar = self
        popover.contentViewController = popVC
        popover.behavior = .transient
        popover.delegate = self

        let source = IOPSNotificationCreateRunLoopSource({ _ in (NSApp.delegate as? Bar)?.draw() }, nil).takeRetainedValue()
        CFRunLoopAddSource(CFRunLoopGetMain(), source, .defaultMode)
        NotificationCenter.default.addObserver(forName: .NSProcessInfoPowerStateDidChange, object: nil, queue: .main) { [weak self] _ in self?.draw() }

        timer = Timer.scheduledTimer(withTimeInterval: 10, repeats: true) { [weak self] _ in
            self?.draw()
            if self?.popover.isShown == true { self?.popVC.refresh() }
        }
        draw()
    }

    var rawLevel: Int { battery()[kIOPSCurrentCapacityKey] as? Int ?? 0 }
    var plugged: Bool { battery()[kIOPSPowerSourceStateKey] as? String == kIOPSACPowerValue }
    var isCharging: Bool { (battery()[kIOPSIsChargingKey] as? Bool) ?? false }

    var chargeLimit: Int {
        guard let text = try? String(contentsOfFile: "/etc/battcap.conf", encoding: .utf8),
              let line = text.split(separator: "\n").first(where: { $0.hasPrefix("limit=") }),
              let val = Int(line.dropFirst(6)) else { return 100 }
        return val
    }

    var displayLevel: Int { rawLevel }

    func draw() {
        let limit = chargeLimit
        let pausedOnAC = plugged && limit < 100 && !isCharging && rawLevel >= limit
        if pausedOnAC {
            let tel = readTelemetry(plugged: true)
            item.button?.imagePosition = .imageLeading
            item.button?.image = boltIcon()
            item.button?.title = " \(Int(round(tel.watts)))W"
        } else {
            let disp = displayLevel
            item.button?.imagePosition = .imageTrailing
            item.button?.title = "\(disp)% "
            item.button?.image = batteryIcon(disp, plugged)
        }
        if popover.isShown { popVC.refresh() }
    }

    @objc func togglePopover() {
        if popover.isShown {
            popover.performClose(nil)
        } else if let btn = item.button {
            _ = popVC.view
            popVC.refresh()
            NSApp.activate(ignoringOtherApps: true)
            popover.show(relativeTo: btn.bounds, of: btn, preferredEdge: .minY)
            popover.contentViewController?.view.window?.makeKey()
        }
    }

    func setChargeLimit(_ target: Int) {
        let args = target < 100 ? ["limit", "\(target)"] : ["off"]
        let task = Process()
        task.executableURL = URL(fileURLWithPath: "/usr/bin/sudo")
        task.arguments = ["-n", "/usr/local/bin/battcap"] + args
        task.terminationHandler = { [weak self] _ in
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.25) {
                self?.draw()
            }
        }
        try? task.run()
    }

    @objc func toggleLowPower() {
        let cmd = ProcessInfo.processInfo.isLowPowerModeEnabled ? "lowpower0" : "lowpower1"
        var r = URLRequest(url: URL(string: "https://chaelri-hub-2612-default-rtdb.asia-southeast1.firebasedatabase.app/mac-toggle/command.json")!)
        r.httpMethod = "PUT"
        r.httpBody = Data("\"\(cmd)\"".utf8)
        r.timeoutInterval = 10
        URLSession.shared.dataTask(with: r).resume()
    }

    func openSettings() {
        popover.performClose(nil)
        NSWorkspace.shared.open(URL(string: "x-apple.systempreferences:com.apple.Battery-Settings.extension")!)
    }
}

let app = NSApplication.shared
let bar = Bar()
app.delegate = bar
app.setActivationPolicy(.accessory)
app.run()
