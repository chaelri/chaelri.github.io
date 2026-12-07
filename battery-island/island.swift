// Dynamic Island style battery and Claude reply alerts. Islands on screen at once stack downwards.
// Usage: island low|full|charged|plug|unplug [percent]   (percent defaults to the real battery level)
//        island reply "TITLE" "message" [folder] [session]   (Claude reply alert, see bling/on_stop.py)
//        island watch   (stays running, shows all of them on its own; started by
//                        ~/Library/LaunchAgents/com.charlie.battery-island.plist)
import AppKit
import SwiftUI
import IOKit.ps

func batteryPercent() -> Int {
    let blob = IOPSCopyPowerSourcesInfo().takeRetainedValue()
    let list = IOPSCopyPowerSourcesList(blob).takeRetainedValue() as [CFTypeRef]
    for source in list {
        if let info = IOPSGetPowerSourceDescription(blob, source)?.takeUnretainedValue() as? [String: Any],
           let level = info[kIOPSCurrentCapacityKey] as? Int { return level }
    }
    return 0
}

let args = CommandLine.arguments
let mode = args.count > 1 ? args[1] : "low"
let isLow = mode == "low"
let isCharged = mode == "charged"
let isPlug = mode == "plug"
let compact = isPlug || mode == "unplug"
let isReply = mode == "reply"
let replyTitle = args.count > 2 ? args[2] : "CLAUDE REPLIED!"
let replyText = args.count > 3 ? args[3] : "New response."
let replyFolder = args.count > 4 ? args[4] : ""
let percent = args.count > 2 ? Int(args[2]) ?? batteryPercent() : batteryPercent()

func onAC() -> Bool {
    let blob = IOPSCopyPowerSourcesInfo().takeRetainedValue()
    return IOPSGetProvidingPowerSourceType(blob).takeUnretainedValue() as String == kIOPSACPowerValue
}

var lastAC = onAC()
var child: Process?
var lastPct = batteryPercent()

var toldFull = lastAC && batteryPercent() >= 100

func show(_ mode: String) {
    child?.terminate()
    child = Process()
    child?.executableURL = URL(fileURLWithPath: Bundle.main.executablePath!)
    child?.arguments = [mode]
    try? child?.run()
}

func powerChanged() {   // fires on plug, unplug and every percent tick
    let now = onAC(), pct = batteryPercent()
    defer { lastPct = pct }
    if now != lastAC {
        lastAC = now
        toldFull = now && pct >= 100   // plugged in already full: just the plug island
        show(now ? "plug" : "unplug")
    } else if now && !toldFull && pct >= 100 {
        toldFull = true
        show("charged")
    } else if now && lastPct < 80 && pct >= 80 {
        show("full")
    } else if !now && lastPct > 20 && pct <= 20 {
        show("low")
    }
}

if mode == "watch" {
    let source = IOPSNotificationCreateRunLoopSource({ _ in powerChanged() }, nil).takeRetainedValue()
    CFRunLoopAddSource(CFRunLoopGetMain(), source, .defaultMode)
    CFRunLoopRun()
    exit(0)
}

// Plug / unplug: a short island that only grows sideways from the notch.
// One file per island on screen, so separate processes can line up under each other.
// Battery islands sort first (they belong at the notch), then replies, oldest first.
let stackDir = NSHomeDirectory() + "/bling/islands"
// One system sound per alert (picked 2026-12-07). Codex replies stay silent.
let soundPath: String? = {
    let tones = "/System/Library/PrivateFrameworks/ToneLibrary.framework/Versions/A/Resources/AlertTones/"
    let encore = { (name: String) in tones + "EncoreInfinitum/\(name)-EncoreInfinitum.caf" }
    let mac = { (name: String) in "/System/Library/Sounds/\(name).aiff" }
    switch mode {
    case "reply":
        if replyTitle.hasPrefix("CODEX") { return nil }
        if replyTitle.hasPrefix("HEADS") { return mac("Hero") }
        return replyTitle.hasPrefix("QUESTION") ? mac("Funk") : encore("Droplet")
    case "plug": return mac("Blow")
    case "unplug": return mac("Submarine")
    case "low": return encore("Rattle")
    case "full": return tones + "Modern/Circles.m4r"
    case "charged": return encore("Milestone")
    default: return nil
    }
}()
let sound = soundPath.flatMap { NSSound(contentsOfFile: $0, byReference: true) }

let stackName = "\(isReply ? 1 : 0)-\(Int(Date().timeIntervalSince1970 * 1000))-\(getpid())"

func stackEntries() -> [String] {
    let names = (try? FileManager.default.contentsOfDirectory(atPath: stackDir)) ?? []
    return names.sorted().filter { name in
        let pid = pid_t(name.split(separator: "-").last ?? "") ?? 0
        if pid > 0 && kill(pid, 0) == 0 { return true }
        try? FileManager.default.removeItem(atPath: stackDir + "/" + name)   // left by a killed island
        return false
    }
}

// How far below the top of the screen this island sits (0 = attached to the notch).
func stackOffset(_ entries: [String], notchHeight: CGFloat) -> CGFloat {
    var y: CGFloat = 0
    for (i, name) in entries.enumerated() {
        if name == stackName { break }
        let kind = (try? String(contentsOfFile: stackDir + "/" + name, encoding: .utf8)) ?? "reply"
        let body: CGFloat = kind == "compact" ? (i == 0 ? 4 : 36) : kind == "reply" ? 96 : 80
        y += body + 8 + (i == 0 ? notchHeight : 0)
    }
    return y
}

struct PowerRow: View {
    @ObservedObject var model: Model
    let notch: CGSize

    var accent: Color {
        if isPlug { return Color(red: 0.30, green: 0.87, blue: 0.47) }
        return percent <= 20 ? Color(red: 1.0, green: 0.42, blue: 0.36) : .white
    }

    var body: some View {
        HStack(spacing: 0) {
            HStack(spacing: 8) {
                Image(systemName: isPlug ? "bolt.fill" : "powerplug.fill")
                    .font(.system(size: 14, weight: .bold))
                    .foregroundStyle(accent)
                    .scaleEffect(isPlug && !model.pop ? 0.2 : 1)
                    .rotationEffect(.degrees(isPlug && !model.pop ? -50 : 0))
                    .offset(x: !isPlug && model.pop ? -4 : 0)
                    .shadow(color: accent.opacity(isPlug && model.pop ? 0.9 : 0), radius: 8)
                Text(isPlug ? "Charging" : "Unplugged")
                    .font(.system(size: 13, weight: .semibold, design: .rounded))
                    .foregroundStyle(.white)
            }
            .frame(width: 120)
            Spacer().frame(width: notch.width)
            HStack(spacing: 8) {
                Text("\(percent)%")
                    .font(.system(size: 13, weight: .bold, design: .rounded))
                    .monospacedDigit()
                    .foregroundStyle(accent)
                HStack(spacing: 1) {
                    ZStack(alignment: .leading) {
                        RoundedRectangle(cornerRadius: 4).stroke(.white.opacity(0.4), lineWidth: 1)
                        RoundedRectangle(cornerRadius: 2).fill(accent)
                            .frame(width: max(2, 22 * model.fill))
                            .padding(2)
                    }
                    .frame(width: 26, height: 13)
                    Capsule().fill(.white.opacity(0.4)).frame(width: 2, height: 5)
                }
            }
            .frame(width: 120)
        }
    }
}

struct ReplyRow: View {
    @ObservedObject var model: Model

    var title: String {
        let name = replyTitle.hasPrefix("CODEX") ? "Codex" : "Claude"
        if replyTitle.hasPrefix("HEADS") { return "Heads up" }
        if replyTitle.hasPrefix("QUESTION") { return "\(name) has a question" }
        return "\(name) replied"
    }

    // The same logo files as the VS Code usage panel.
    var logo: NSImage {
        let codex = replyTitle.hasPrefix("CODEX")
        let path = Bundle.main.bundlePath + "/../claude-usage/vscode/media/" + (codex ? "openai.svg" : "claude.svg")
        var svg = (try? String(contentsOfFile: path, encoding: .utf8)) ?? ""
        svg = codex ? svg.replacingOccurrences(of: "<svg ", with: "<svg fill=\"#FFFFFF\" ")
                    : svg.replacingOccurrences(of: "currentColor", with: "#D97757")
        return NSImage(data: Data(svg.utf8)) ?? NSImage()
    }

    var body: some View {
        HStack(spacing: 16) {
            Image(nsImage: logo)
                .resizable()
                .frame(width: 52, height: 52)
                .scaleEffect(model.zoom ? 1.12 : 1)   // idle: a slow zoom in and back
                .scaleEffect(model.pop ? 1 : 0.2)
                .frame(width: 60, height: 60)
            VStack(alignment: .leading, spacing: 4) {
                Text(title)
                    .lineLimit(1)
                    .font(.system(size: 16, weight: .semibold, design: .rounded))
                    .foregroundStyle(.white)
                Text(replyText)
                    .font(.system(size: 13, weight: .medium, design: .rounded))
                    .foregroundStyle(.white.opacity(0.62))
                    .lineLimit(3)
            }
            Spacer(minLength: 0)
        }
        .padding(.horizontal, 24)
    }
}

final class Model: ObservableObject {
    @Published var open = false
    @Published var shown = false
    @Published var fill: CGFloat = isPlug || mode != "unplug" ? 0 : 1
    @Published var pop = false
    @Published var pulse = false
    @Published var zoom = false
    @Published var floating = false   // stacked under another island
}

struct IslandView: View {
    @ObservedObject var model: Model
    let notch: CGSize
    let close: () -> Void

    var accent: Color { isLow ? Color(red: 1.0, green: 0.42, blue: 0.36) : Color(red: 0.30, green: 0.87, blue: 0.47) }
    var width: CGFloat { model.open ? (compact ? notch.width + 240 : 400) : notch.width }
    var inset: CGFloat { model.floating ? 0 : notch.height }
    var height: CGFloat { model.open ? (compact ? inset + (model.floating ? 36 : 4) : inset + (isReply ? 96 : 80)) : notch.height }
    var radius: CGFloat { model.open ? (compact ? 16 : 32) : 10 }

    var body: some View {
        VStack(spacing: 0) {
            ZStack(alignment: .top) {
                UnevenRoundedRectangle(topLeadingRadius: model.floating ? radius : 0,
                                       bottomLeadingRadius: radius,
                                       bottomTrailingRadius: radius,
                                       topTrailingRadius: model.floating ? radius : 0,
                                       style: .continuous)
                    .fill(Color.black)

                Group {
                    if compact {
                        PowerRow(model: model, notch: notch)
                            .frame(height: model.floating ? 36 : notch.height + 4)
                    } else if isReply {
                        ReplyRow(model: model)
                            .frame(width: 400, height: 96)
                            .padding(.top, max(0, inset - 4))
                    } else {
                        HStack(spacing: 16) {
                            ZStack {
                                Circle().stroke(accent.opacity(0.22), lineWidth: 5)
                                Circle().trim(from: 0, to: model.fill)
                                    .stroke(accent, style: StrokeStyle(lineWidth: 5, lineCap: .round))
                                    .rotationEffect(.degrees(-90))
                                Image(systemName: isCharged ? "checkmark" : isLow ? "bolt.fill" : "powerplug.fill")
                                    .font(.system(size: 18, weight: .bold))
                                    .foregroundStyle(accent)
                                    .scaleEffect(isCharged && !model.pop ? 0.2 : 1)
                            }
                            .frame(width: 48, height: 48)
                            .background {
                                if isCharged {   // ripples while it is still plugged in
                                    Circle().stroke(accent, lineWidth: 2)
                                        .scaleEffect(model.pulse ? 1.5 : 1)
                                        .opacity(model.pulse ? 0 : 0.8)
                                }
                            }

                            VStack(alignment: .leading, spacing: 4) {
                                Text(isCharged ? "Fully charged" : isLow ? "Please charge now" : "Remove the charger")
                                    .font(.system(size: 16, weight: .semibold, design: .rounded))
                                    .foregroundStyle(.white)
                                Text(isCharged ? "Safe to unplug now" : isLow ? "Battery is running low" : "Charged enough")
                                    .font(.system(size: 13, weight: .medium, design: .rounded))
                                    .foregroundStyle(.white.opacity(0.62))
                            }
                            Spacer(minLength: 8)
                            Text("\(percent)%")
                                .font(.system(size: 26, weight: .bold, design: .rounded))
                                .monospacedDigit()
                                .foregroundStyle(accent)
                        }
                        .padding(.horizontal, 24)
                        .frame(width: 400, height: 80)
                        .padding(.top, max(0, inset - 4))
                    }
                }
                .opacity(model.shown ? 1 : 0)
                .blur(radius: model.shown ? 0 : 8)
                .scaleEffect(model.shown ? 1 : 0.9, anchor: .top)
            }
            .frame(width: width, height: height, alignment: .top)
            .clipped(antialiased: false)
            .shadow(color: .black.opacity(model.open ? 0.45 : 0), radius: 16, y: 8)
            .opacity(model.floating && !model.open ? 0 : 1)
            .contentShape(Rectangle())
            .onTapGesture(perform: close)
            Spacer(minLength: 0)
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .top)
    }
}

final class ClickThroughFocus<V: View>: NSHostingView<V> {
    override func acceptsFirstMouse(for event: NSEvent?) -> Bool { true }
}

final class AppDelegate: NSObject, NSApplicationDelegate {
    let model = Model()
    var panel: NSPanel!
    var closing = false

    func applicationDidFinishLaunching(_ note: Notification) {
        // Prefer the screen with a notch; otherwise float a pill on the main screen.
        let screen = NSScreen.screens.first { $0.safeAreaInsets.top > 0 } ?? NSScreen.main!
        var notch = CGSize(width: 180, height: 32)
        if screen.safeAreaInsets.top > 0, let l = screen.auxiliaryTopLeftArea, let r = screen.auxiliaryTopRightArea {
            notch = CGSize(width: screen.frame.width - l.width - r.width, height: screen.safeAreaInsets.top)
        }
        let size = CGSize(width: 480, height: 180)
        panel = NSPanel(contentRect: NSRect(x: screen.frame.midX - size.width / 2,
                                            y: screen.frame.maxY - size.height,
                                            width: size.width, height: size.height),
                        styleMask: [.borderless, .nonactivatingPanel], backing: .buffered, defer: false)
        panel.level = .screenSaver
        panel.isOpaque = false
        panel.backgroundColor = .clear
        panel.hasShadow = false
        panel.collectionBehavior = [.canJoinAllSpaces, .fullScreenAuxiliary, .stationary]
        panel.contentView = ClickThroughFocus(rootView: IslandView(model: model, notch: notch) { [weak self] in
            if isReply {   // a click jumps back to that project in VS Code
                let open = Process()
                open.executableURL = URL(fileURLWithPath: "/usr/bin/open")
                open.arguments = ["-a", "Visual Studio Code"] + (replyFolder.isEmpty ? [] : [replyFolder])
                try? open.run()
            }
            self?.dismiss()
        })
        try? FileManager.default.createDirectory(atPath: stackDir, withIntermediateDirectories: true)
        try? (compact ? "compact" : isReply ? "reply" : "card").write(toFile: stackDir + "/" + stackName, atomically: true, encoding: .utf8)
        let place = { [weak self] (animate: Bool) in
            guard let self = self else { return }
            let entries = stackEntries()
            if isReply, let me = entries.firstIndex(of: stackName), entries.count - me > 4 { self.dismiss() }   // keep 4 replies
            let y = stackOffset(entries, notchHeight: notch.height)
            let origin = NSPoint(x: screen.frame.midX - size.width / 2, y: screen.frame.maxY - size.height - y)
            if self.model.floating != (y > 0) { withAnimation(.spring(response: 0.35)) { self.model.floating = y > 0 } }
            if self.panel.frame.origin != origin {
                self.panel.setFrame(NSRect(origin: origin, size: size), display: true, animate: animate)
            }
        }
        place(false)
        Timer.scheduledTimer(withTimeInterval: 0.25, repeats: true) { _ in place(true) }
        panel.orderFrontRegardless()
        sound?.play()

        after(0.15) {
            withAnimation(.spring(response: 0.45, dampingFraction: 0.68)) { self.model.open = true }
        }
        after(0.30) {
            withAnimation(.easeOut(duration: 0.3)) { self.model.shown = true }
            withAnimation(.easeInOut(duration: 0.9)) { self.model.fill = CGFloat(percent) / 100 }
        }
        after(0.45) {
            withAnimation(.spring(response: 0.4, dampingFraction: 0.45)) { self.model.pop = true }
        }
        if isReply {
            after(0.5) { withAnimation(.easeInOut(duration: 1.4).repeatForever(autoreverses: true)) { self.model.zoom = true } }
        }
        after(0.9) {
            withAnimation(.easeOut(duration: 1.3).repeatCount(4, autoreverses: false)) { self.model.pulse = true }
        }
        after(isReply ? 6 : compact ? 2.8 : 7) { self.dismiss() }
    }

    func dismiss() {
        if closing { return }
        closing = true
        withAnimation(.easeIn(duration: 0.18)) { model.shown = false }
        withAnimation(.spring(response: 0.4, dampingFraction: 0.9).delay(0.08)) { model.open = false }
        after(0.6) {
            try? FileManager.default.removeItem(atPath: stackDir + "/" + stackName)
            NSApp.terminate(nil)
        }
    }

    func after(_ seconds: Double, _ work: @escaping () -> Void) {
        DispatchQueue.main.asyncAfter(deadline: .now() + seconds, execute: work)
    }
}

let app = NSApplication.shared
let delegate = AppDelegate()
app.delegate = delegate
app.setActivationPolicy(.accessory)
app.run()
