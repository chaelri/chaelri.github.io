// Dynamic Island style battery and Claude reply alerts. Islands on screen at once stack downwards.
// Usage: island low|full|charged|plug|unplug [percent]   (percent defaults to the real battery level)
//        island reply "TITLE" "message" [folder] [session]   (Claude reply alert, see bling/on_stop.py)
//        island coding   (stays on the notch with Claude usage; replies open inside it. Started by the
//                         "Coding mode" switch in the claude-usage VS Code panel)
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

let stackName = "\(mode == "coding" ? "!" : isReply ? "1" : "0")-\(Int(Date().timeIntervalSince1970 * 1000))-\(getpid())"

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
        if let total = Double(kind) { y += CGFloat(total) + 8; continue }   // coding island: its full height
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
        return name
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

// A click on a reply: bring the project's window forward, then the claude-usage extension shows
// the terminal tab whose shell is one of `pids`.
func jumpToSession(folder: String, pids: [Int]) {
    if !pids.isEmpty, let data = try? JSONSerialization.data(withJSONObject: ["pids": pids, "at": Date().timeIntervalSince1970 * 1000]) {
        try? data.write(to: URL(fileURLWithPath: NSHomeDirectory() + "/bling/focus.json"), options: .atomic)
    }
    let open = Process()
    open.executableURL = URL(fileURLWithPath: "/usr/bin/open")
    open.arguments = ["-a", "Visual Studio Code"] + (folder.isEmpty ? [] : [folder])
    try? open.run()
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
            if isReply {   // a click jumps back to that session in VS Code
                let pids = (ProcessInfo.processInfo.environment["ISLAND_PIDS"] ?? "").split(separator: ",").compactMap { Int($0) }
                jumpToSession(folder: replyFolder, pids: pids)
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
        var left = isReply ? 6.0 : compact ? 2.8 : 7.0   // only counts down while the pointer is elsewhere
        Timer.scheduledTimer(withTimeInterval: 0.25, repeats: true) { [weak self] timer in
            guard let self = self else { return }
            let mouse = NSEvent.mouseLocation, frame = self.panel.frame
            let tall = (self.model.floating ? 0 : notch.height) + (compact ? 36 : isReply ? 96 : 80)
            if abs(mouse.x - frame.midX) <= 200 && mouse.y >= frame.maxY - tall && mouse.y <= frame.maxY + 1 { return }
            left -= 0.25
            if left <= 0 { timer.invalidate(); self.dismiss() }
        }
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

// MARK: - coding mode: usage stays on the notch, replies open underneath it

let blingDir = NSHomeDirectory() + "/bling"
let claudeOrange = Color(red: 0.85, green: 0.47, blue: 0.34)

struct Limit: Decodable { let kind: String; let label: String; let percent: Double; let resetsAt: Double? }
struct Usage: Decodable { let at: Double; let limits: [Limit] }
struct Reply: Decodable, Identifiable {
    let id: String; let title: String; let text: String; let folder: String
    var pids: [Int]? = nil
    var name: String? = nil
    var transcript: String? = nil
    var until: Date? = nil
    var arrived: Date? = nil
    enum CodingKeys: String, CodingKey { case id, title, text, folder, pids, name, transcript }
}

// What a session is doing right now, written by bling/status.py.
struct Live: Decodable {
    let id: String; let state: String; let detail: String; let name: String; let folder: String
    let pids: [Int]; let transcript: String; let at: Double
}
struct Chip: Identifiable {
    let id: String; let name: String; let status: String; let color: Color
    let busy: Bool
    let reply: Reply?   // set once the turn is over
    let live: Live?
}

struct Message: Identifiable, Equatable { let id: Int; let mine: Bool; let text: String }
struct Viewing { let id: String; let name: String; let folder: String; let pids: [Int]; let transcript: String }

// The typed and spoken parts of a transcript: your prompts and Claude's text, newest 60.
func history(_ path: String) -> [Message] {
    guard let file = FileHandle(forReadingAtPath: path) else { return [] }
    defer { try? file.close() }
    let end = (try? file.seekToEnd()) ?? 0
    try? file.seek(toOffset: end > 3_000_000 ? end - 3_000_000 : 0)
    var out: [Message] = []
    for (i, line) in String(decoding: (try? file.readToEnd()) ?? Data(), as: UTF8.self).split(separator: "\n").enumerated() {
        guard let row = try? JSONSerialization.jsonObject(with: Data(line.utf8)) as? [String: Any],
              let type = row["type"] as? String, type == "user" || type == "assistant",
              row["isMeta"] as? Bool != true, row["isSidechain"] as? Bool != true, row["isCompactSummary"] as? Bool != true,
              let content = (row["message"] as? [String: Any])?["content"] else { continue }
        let blocks = content as? [[String: Any]] ?? []
        let text = (content as? String ?? blocks.compactMap { $0["type"] as? String == "text" ? $0["text"] as? String : nil }
            .joined(separator: "\n")).trimmingCharacters(in: .whitespacesAndNewlines)
        if text.isEmpty || (type == "user" && (text.hasPrefix("<") || text.hasPrefix("[Request interrupted") || text.hasPrefix("Base directory for this skill"))) { continue }
        out.append(Message(id: i, mine: type == "user", text: String(text.prefix(4000))))
    }
    return Array(out.suffix(60))
}

final class Coding: ObservableObject {
    @Published var viewing: Viewing?   // the session whose conversation is open
    @Published var messages: [Message] = []
    @Published var live: [Live] = []
    @Published var hidden: Set<String> = []   // working chips closed with ×, until that turn ends
    @Published var usage: Usage?
    @Published var replies: [Reply] = []   // cards on screen
    @Published var pending: [Reply] = []   // not handled yet: a chip each once the card is gone
    @Published var hover = false
    @Published var composing: String?   // id of the reply being answered
    @Published var draft = ""
    @Published var failed = false
    @Published var shown = false
    @Published var now = Date()
    @Published var battery = batteryPercent()
    @Published var charging = onAC()
}

// Hands a typed answer to the claude-usage extension, which types it into the session's terminal.
// The window that owns the terminal deletes the file; if it is still there, nobody took it.
func sendToSession(_ reply: Reply, _ text: String, done: @escaping (Bool) -> Void) {
    let path = blingDir + "/send.json"
    let body: [String: Any] = ["pids": reply.pids ?? [], "text": text, "at": Date().timeIntervalSince1970 * 1000]
    guard let data = try? JSONSerialization.data(withJSONObject: body),
          (try? data.write(to: URL(fileURLWithPath: path), options: .atomic)) != nil else { return done(false) }
    var tries = 0
    Timer.scheduledTimer(withTimeInterval: 0.05, repeats: true) { timer in
        let waiting = FileManager.default.fileExists(atPath: path)
        tries += 1
        if waiting && tries < 40 { return }
        timer.invalidate()
        if waiting { try? FileManager.default.removeItem(atPath: path) }
        done(!waiting)
    }
}

struct ChatView: View {
    @ObservedObject var model: Coding
    let session: Viewing
    let send: () -> Void
    let close: () -> Void

    var waiting: Live? { model.live.first { $0.id == session.id && $0.state == "waiting" } }
    var working: Live? { model.live.first { $0.id == session.id && $0.state == "working" } }

    var body: some View {
        VStack(spacing: 8) {
            HStack(spacing: 8) {
                Text(session.name).lineLimit(1)
                    .font(.system(size: 13, weight: .bold, design: .rounded)).foregroundStyle(.white)
                if let l = working ?? waiting {
                    Text(l.detail).lineLimit(1)
                        .font(.system(size: 11, weight: .medium, design: .rounded))
                        .foregroundStyle(l.state == "waiting" ? Color(red: 1.0, green: 0.76, blue: 0.28) : claudeOrange)
                }
                Spacer(minLength: 0)
                Button("Open") { jumpToSession(folder: session.folder, pids: session.pids); close() }
                    .buttonStyle(.plain)
                    .font(.system(size: 12, weight: .bold, design: .rounded)).foregroundStyle(claudeOrange)
                Button(action: close) {
                    Image(systemName: "xmark").font(.system(size: 10, weight: .bold))
                        .foregroundStyle(.white.opacity(0.7))
                        .frame(width: 24, height: 24)
                        .background(Circle().fill(.white.opacity(0.14)))
                }
                .buttonStyle(.plain)
                .accessibilityLabel("Close")
            }
            ScrollViewReader { scroll in
                ScrollView {
                    VStack(alignment: .leading, spacing: 12) {
                        ForEach(model.messages) { m in
                            HStack(spacing: 0) {
                                if m.mine { Spacer(minLength: 80) }
                                Text(styled(m.text))
                                    .font(.system(size: 13))
                                    .foregroundStyle(.white.opacity(m.mine ? 1 : 0.82))
                                    .textSelection(.enabled)
                                    .fixedSize(horizontal: false, vertical: true)
                                    .padding(.horizontal, m.mine ? 12 : 0)
                                    .padding(.vertical, m.mine ? 8 : 0)
                                    .background(RoundedRectangle(cornerRadius: 13, style: .continuous)
                                        .fill(.white.opacity(m.mine ? 0.14 : 0)))
                                if !m.mine { Spacer(minLength: 0) }
                            }
                            .id(m.id)
                        }
                        Color.clear.frame(height: 1).id(-1)
                    }
                    .padding(.trailing, 12)   // clear of the scrollbar
                }
                .defaultScrollAnchor(.bottom)
                .onAppear { DispatchQueue.main.async { scroll.scrollTo(-1, anchor: .bottom) } }
                .onChange(of: model.messages) { DispatchQueue.main.async { scroll.scrollTo(-1, anchor: .bottom) } }
            }
            // Typed text plus Return into a permission prompt would answer it, so no box while one is up.
            if waiting != nil || session.pids.isEmpty {
                Text("Answer this one in the terminal")
                    .font(.system(size: 12, weight: .medium, design: .rounded))
                    .foregroundStyle(.white.opacity(0.6))
                    .frame(height: 28)
            } else {
                ReplyField(model: model, send: send, cancel: close, open: nil)
            }
        }
        .padding(.horizontal, 16)
        .padding(.vertical, 8)
        .environment(\.colorScheme, .dark)
    }
}

struct ReplyField: View {
    @ObservedObject var model: Coding
    let send: () -> Void
    let cancel: () -> Void
    let open: (() -> Void)?
    @FocusState private var focused: Bool

    var body: some View {
        HStack(spacing: 8) {
            TextField(model.failed ? "Not sent. Reload the VS Code window" : "Reply, then press Return", text: $model.draft)
                .textFieldStyle(.plain)
                .font(.system(size: 13))
                .foregroundStyle(.white)
                .focused($focused)
                .onSubmit(send)
                .onExitCommand(perform: cancel)
                .padding(.horizontal, 12)
                .frame(height: 28)
                .background(Capsule().fill(.white.opacity(0.14)))
            if let open = open {
                Button("Open", action: open)
                    .buttonStyle(.plain)
                    .font(.system(size: 12, weight: .bold, design: .rounded))
                    .foregroundStyle(claudeOrange)
                    .padding(.horizontal, 8)
                    .frame(height: 28)
            }
        }
        .environment(\.colorScheme, .dark)
        .onAppear { DispatchQueue.main.asyncAfter(deadline: .now() + 0.1) { focused = true } }
    }
}

// A borderless panel takes the keyboard only if it says so, and has no Edit menu for the shortcuts.
final class KeyPanel: NSPanel {
    override var canBecomeKey: Bool { true }
    override func performKeyEquivalent(with event: NSEvent) -> Bool {
        let actions = ["x": "cut:", "c": "copy:", "v": "paste:", "a": "selectAll:"]
        if event.modifierFlags.contains(.command), let name = actions[event.charactersIgnoringModifiers ?? ""] {
            return NSApp.sendAction(Selector((name)), to: nil, from: self)
        }
        return super.performKeyEquivalent(with: event)
    }
}

// The same logo files as the VS Code usage panel.
func agentLogo(codex: Bool) -> NSImage {
    let path = Bundle.main.bundlePath + "/../claude-usage/vscode/media/" + (codex ? "openai.svg" : "claude.svg")
    var svg = (try? String(contentsOfFile: path, encoding: .utf8)) ?? ""
    svg = codex ? svg.replacingOccurrences(of: "<svg ", with: "<svg fill=\"#FFFFFF\" ")
                : svg.replacingOccurrences(of: "currentColor", with: "#D97757")
    return NSImage(data: Data(svg.utf8)) ?? NSImage()
}

struct Bar: View {
    let fraction: Double
    let color: Color
    let width: CGFloat
    var height: CGFloat = 4
    var body: some View {
        ZStack(alignment: .leading) {
            Capsule().fill(.white.opacity(0.18))
            if fraction > 0 { Capsule().fill(color).frame(width: max(height, width * min(1, fraction))) }
        }
        .frame(width: width, height: height)
    }
}

struct CodingView: View {
    @ObservedObject var model: Coding
    let notch: CGSize

    static let wing: CGFloat = 288

    // A window that has already reset reads 0 until the next fetch.
    func used(_ limit: Limit?) -> Double? {
        guard let l = limit else { return nil }
        if let r = l.resetsAt, r / 1000 < model.now.timeIntervalSince1970 { return 0 }
        return l.percent
    }
    func color(_ p: Double) -> Color {
        p >= 90 ? Color(red: 1.0, green: 0.42, blue: 0.36) : p >= 70 ? Color(red: 1.0, green: 0.76, blue: 0.28) : claudeOrange
    }
    var stale: Bool { model.usage.map { model.now.timeIntervalSince1970 - $0.at / 1000 > 900 } ?? true }
    var limits: [Limit] { Array((model.usage?.limits ?? []).prefix(3)) }
    let menuBar: CGFloat
    // A little short of the menu bar, leaving a gap above the app underneath.
    var strip: CGFloat { min(menuBar, notch.height) - 4 }
    let tap: (Reply?) -> Void
    let send: (Reply) -> Void
    let cancel: () -> Void
    let open: (Reply) -> Void
    let dismiss: (Reply) -> Void
    let view: (Viewing) -> Void
    let sendChat: () -> Void
    let closeChat: () -> Void
    static let chatHeight: CGFloat = 440
    var chips: [Chip] {
        let carded = Set(model.replies.map { $0.id })
        let busy = model.live.filter { !carded.contains($0.id) && !model.hidden.contains($0.id) }.map { l in
            Chip(id: l.id, name: l.name, status: l.detail,
                 color: l.state == "waiting" ? Color(red: 1.0, green: 0.76, blue: 0.28) : claudeOrange,
                 busy: l.state == "working", reply: nil, live: l)
        }
        let done = model.pending.filter { p in !carded.contains(p.id) && !model.live.contains { $0.id == p.id } }.map { r in
            Chip(id: r.id, name: r.name ?? "Session",
                 status: r.title.hasPrefix("QUESTION") ? "Asked you something" : r.title.hasPrefix("HEADS") ? "Done, check it" : "Done",
                 color: Color(red: 0.30, green: 0.87, blue: 0.47), busy: false, reply: r, live: nil)
        }
        return Array((done + busy).prefix(12))
    }
    var chipsHeight: CGFloat { chips.isEmpty ? 0 : CGFloat((chips.count + 3) / 4) * 48 + 12 }

    var chipGrid: some View {
        LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: 8), count: 4), spacing: 8) {
            ForEach(chips) { chip in
                HStack(spacing: 0) {
                    Button {
                        view(Viewing(id: chip.id, name: chip.name, folder: chip.reply?.folder ?? chip.live?.folder ?? "",
                                     pids: chip.reply?.pids ?? chip.live?.pids ?? [],
                                     transcript: chip.reply?.transcript ?? chip.live?.transcript ?? ""))
                    } label: {
                        HStack(spacing: 8) {
                            Circle().fill(chip.color).frame(width: 7, height: 7)
                                .opacity(chip.busy && Int(model.now.timeIntervalSince1970 * 1.6) % 2 == 0 ? 0.25 : 1)
                                .animation(.easeInOut(duration: 0.5), value: model.now)
                            VStack(alignment: .leading, spacing: 1) {
                                Text(chip.name).lineLimit(1)
                                    .font(.system(size: 12, weight: .bold, design: .rounded))
                                    .foregroundStyle(.white)
                                Text(chip.status).lineLimit(1)
                                    .font(.system(size: 11, weight: .medium, design: .rounded))
                                    .foregroundStyle(.white.opacity(0.6))
                            }
                        }
                        .padding(.leading, 12)
                        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
                        .contentShape(Rectangle())
                    }
                    Button { if let r = chip.reply { dismiss(r) } else { model.hidden.insert(chip.id) } } label: {
                        Image(systemName: "xmark")
                            .font(.system(size: 9, weight: .bold))
                            .foregroundStyle(.white.opacity(0.6))
                            .frame(width: 28, height: 28)
                            .contentShape(Rectangle())
                    }
                    .accessibilityLabel("Dismiss")
                }
                .buttonStyle(.plain)
                .frame(height: 40)
                .background(RoundedRectangle(cornerRadius: 13, style: .continuous).fill(.white.opacity(model.viewing?.id == chip.id ? 0.28 : 0.12)))
            }
        }
        .padding(.horizontal, 16)
        .padding(.top, 4)
    }
    // The size of a reply's message when it may be at most `limit` wide.
    func textSize(_ reply: Reply, _ limit: CGFloat) -> CGSize {
        let font = NSFont.systemFont(ofSize: 13)
        let plain = reply.text.replacingOccurrences(of: "**", with: "").replacingOccurrences(of: "`", with: "")
        return (plain as NSString).boundingRect(with: CGSize(width: limit, height: 1000), options: .usesLineFragmentOrigin,
                                                     attributes: [.font: font]).size
    }
    static let tallest: CGFloat = 420   // most height one message may take
    func rowHeight(_ reply: Reply) -> CGFloat { min(textSize(reply, width - 98).height.rounded(.up) + 4, Self.tallest) + 34 + (model.composing == reply.id ? 40 : 0) }

    var width: CGFloat { !model.shown ? notch.width : notch.width + Self.wing * 2 }
    var height: CGFloat {
        if !model.shown { return notch.height }
        return strip + model.replies.reduce(0) { $0 + rowHeight($1) } + (model.replies.isEmpty ? 0 : 8) + chipsHeight
            + (model.viewing == nil ? 0 : Self.chatHeight)
    }

    func left(_ limit: Limit) -> String {
        guard let r = limit.resetsAt else { return "" }
        let s = Int(r / 1000 - model.now.timeIntervalSince1970)
        if s <= 0 { return "reset" }
        let d = s / 86400, h = s % 86400 / 3600, m = s % 3600 / 60
        return d > 0 ? "in \(d)d \(h)h" : h > 0 ? "in \(h)h \(m)m" : "in \(m)m"
    }
    // Time left in the 5-hour window, for the closed strip.
    func countdown(_ limit: Limit?) -> String {
        let t = limit.map { left($0) } ?? ""
        return t.hasPrefix("in ") ? String(t.dropFirst(3)) : "5h"   // not started or already reset: a full window
    }

    // The Mac's own battery: bolt and green while on power, red when low.
    var batteryView: some View {
        let tint = model.charging ? Color(red: 0.30, green: 0.87, blue: 0.47)
            : model.battery <= 20 ? Color(red: 1.0, green: 0.42, blue: 0.36) : .white
        return HStack(spacing: 4) {
            if model.charging { Image(systemName: "bolt.fill").font(.system(size: 10, weight: .bold)).foregroundStyle(tint) }
            Text("\(model.battery)%").monospacedDigit().foregroundStyle(.white).lineLimit(1).fixedSize()
            HStack(spacing: 1) {
                ZStack(alignment: .leading) {
                    RoundedRectangle(cornerRadius: 3).stroke(.white.opacity(0.4), lineWidth: 1)
                    RoundedRectangle(cornerRadius: 1.5).fill(tint).frame(width: max(2, 18 * CGFloat(model.battery) / 100)).padding(2)
                }
                .frame(width: 22, height: 11)
                Capsule().fill(.white.opacity(0.4)).frame(width: 2, height: 4)
            }
        }
        .font(.system(size: 12, weight: .bold, design: .rounded))
    }

    static let clock: DateFormatter = {
        let f = DateFormatter()
        f.locale = Locale(identifier: "en_US_POSIX")
        f.dateFormat = "EEE MMM d h:mm:ss"
        return f
    }()

    func meter(_ name: String, _ limit: Limit?, bar: Bool = true) -> some View {
        let p = used(limit)
        return HStack(spacing: 6) {
            Text(name).foregroundStyle(.white.opacity(0.55))
            Text(p.map { "\(Int($0.rounded()))%" } ?? "--").monospacedDigit().foregroundStyle(.white)
            if bar { Bar(fraction: (p ?? 0) / 100, color: color(p ?? 0), width: 28) }
        }
        .font(.system(size: 12, weight: .bold, design: .rounded))
        .lineLimit(1)
        .opacity(stale ? 0.45 : 1)
    }

    var body: some View {
        VStack(spacing: 0) {
            VStack(spacing: 0) {
                HStack(spacing: 0) {
                    HStack(spacing: 6) {
                        Image(nsImage: agentLogo(codex: false)).resizable().frame(width: 14, height: 14)
                        meter(countdown(limits.first { $0.kind == "session" }), limits.first { $0.kind == "session" })
                        Text(Self.clock.string(from: model.now))
                            .font(.system(size: 12, weight: .bold, design: .rounded))
                            .monospacedDigit().foregroundStyle(.white).lineLimit(1).fixedSize()
                            .padding(.leading, 4)
                    }
                    .padding(.leading, 16)   // same margin as the right side, so the strip looks centred
                    .frame(width: Self.wing, alignment: .leading)
                    Spacer(minLength: 0)
                    HStack(spacing: 10) {
                        meter("Weekly Limit", limits.first { $0.kind == "weekly_all" }, bar: false)
                        batteryView
                    }
                        .padding(.trailing, 16)
                        .frame(width: Self.wing, alignment: .trailing)
                }
                .frame(width: width, height: strip)

                ForEach(model.replies) { reply in
                    HStack(alignment: .top, spacing: 10) {
                        Image(nsImage: agentLogo(codex: reply.title.hasPrefix("CODEX"))).resizable()
                            .frame(width: 18, height: 18)
                        VStack(alignment: .leading, spacing: 2) {
                            Text(replyHeading(reply.title)).lineLimit(1)
                                .font(.system(size: 13, weight: .bold, design: .rounded))
                                .foregroundStyle(.white)
                            Text(styled(reply.text))
                                .font(.system(size: 13))
                                .foregroundStyle(.white.opacity(0.82))
                        }
                        Spacer(minLength: 0)
                        Button { dismiss(reply) } label: {
                            Image(systemName: "xmark")
                                .font(.system(size: 10, weight: .bold))
                                .foregroundStyle(.white.opacity(0.7))
                                .frame(width: 24, height: 24)
                                .background(Circle().fill(.white.opacity(0.14)))
                                .contentShape(Circle())
                        }
                        .buttonStyle(.plain)
                        .accessibilityLabel("Dismiss")
                    }
                    .padding(.horizontal, 16)
                    .padding(.top, 8)
                    .frame(width: width, height: rowHeight(reply) - (model.composing == reply.id ? 40 : 0), alignment: .top)
                    .contentShape(Rectangle())
                    .onTapGesture { tap(reply) }
                    .transition(.opacity)
                    if model.composing == reply.id {
                        ReplyField(model: model, send: { send(reply) }, cancel: cancel, open: { open(reply) })
                            .padding(.horizontal, 16)
                            .frame(width: width, height: 40, alignment: .top)
                    }
                }
                if model.shown && !chips.isEmpty { chipGrid.frame(width: width, height: chipsHeight, alignment: .top) }
                if model.shown, let session = model.viewing {
                    ChatView(model: model, session: session, send: sendChat, close: closeChat)
                        .frame(width: width, height: Self.chatHeight)
                        .id(session.id)
                }
            }
            .frame(width: width, height: height, alignment: .top)
            .background(Color.black)
            .clipShape(UnevenRoundedRectangle(bottomLeadingRadius: height > strip ? 24 : 16,
                                              bottomTrailingRadius: height > strip ? 24 : 16, style: .continuous))
            .shadow(color: .black.opacity(height > strip ? 0.45 : 0), radius: 16, y: 8)
            Spacer(minLength: 0)
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .top)
        .animation(.spring(response: 0.42, dampingFraction: 0.75), value: height)
        .animation(.spring(response: 0.42, dampingFraction: 0.75), value: width)
    }
}

// Inline markdown (bold, code) with the line breaks as written.
func styled(_ text: String) -> AttributedString {
    var out = (try? AttributedString(markdown: text, options: .init(interpretedSyntax: .inlineOnlyPreservingWhitespace)))
        ?? AttributedString(text)
    for run in out.runs {
        if run.inlinePresentationIntent?.contains(.stronglyEmphasized) == true { out[run.range].foregroundColor = .white }
        if run.inlinePresentationIntent?.contains(.code) == true { out[run.range].foregroundColor = claudeOrange }
    }
    return out
}

func replyHeading(_ title: String) -> String {
    let name = title.hasPrefix("CODEX") ? "Codex" : "Claude"
    if title.hasPrefix("HEADS") { return "Heads up" }
    if title.hasPrefix("QUESTION") { return "\(name) has a question" }
    return name
}

final class CodingDelegate: NSObject, NSApplicationDelegate, NSWindowDelegate {
    let model = Coding()
    var panel: NSPanel!
    var ding: NSSound?
    var heldUntil = Date.distantPast
    let pidFile = blingDir + "/coding.pid"
    let inbox = blingDir + "/replies"

    func applicationDidFinishLaunching(_ note: Notification) {
        // Every VS Code window may try to start it: one copy only.
        if let old = try? String(contentsOfFile: pidFile, encoding: .utf8), let pid = pid_t(old), pid > 0, kill(pid, 0) == 0 { exit(0) }
        let files = FileManager.default
        try? files.createDirectory(atPath: stackDir, withIntermediateDirectories: true)
        try? files.removeItem(atPath: inbox)   // nothing old
        try? files.createDirectory(atPath: inbox, withIntermediateDirectories: true)
        try? String(getpid()).write(toFile: pidFile, atomically: true, encoding: .utf8)

        let screen = NSScreen.screens.first { $0.safeAreaInsets.top > 0 } ?? NSScreen.main!
        var notch = CGSize(width: 180, height: 32)
        if screen.safeAreaInsets.top > 0, let l = screen.auxiliaryTopLeftArea, let r = screen.auxiliaryTopRightArea {
            notch = CGSize(width: screen.frame.width - l.width - r.width, height: screen.safeAreaInsets.top)
        }
        let size = CGSize(width: notch.width + CodingView.wing * 2 + 40, height: screen.frame.height * 0.9)
        panel = KeyPanel(contentRect: NSRect(x: screen.frame.midX - size.width / 2, y: screen.frame.maxY - size.height,
                                            width: size.width, height: size.height),
                        styleMask: [.borderless, .nonactivatingPanel], backing: .buffered, defer: false)
        panel.level = .screenSaver
        panel.isOpaque = false
        panel.backgroundColor = .clear
        panel.hasShadow = false
        panel.ignoresMouseEvents = true
        panel.collectionBehavior = [.canJoinAllSpaces, .fullScreenAuxiliary, .stationary]
        let menuBar = screen.frame.maxY - screen.visibleFrame.maxY
        let view = CodingView(model: model, notch: notch, menuBar: menuBar) { [weak self] reply in
            guard let self = self, let reply = reply else { return }
            if (reply.pids ?? []).isEmpty { self.open(reply); return }
            if self.model.composing != reply.id { self.model.draft = ""; self.model.failed = false }
            if !self.model.replies.contains(where: { $0.id == reply.id }) {   // opened from its chip
                self.model.replies.append(reply)
            }
            self.model.viewing = nil
            self.model.composing = reply.id
            self.panel.makeKeyAndOrderFront(nil)
        } send: { [weak self] reply in
            guard let self = self else { return }
            let text = self.model.draft.trimmingCharacters(in: .whitespacesAndNewlines)
            if text.isEmpty { return }
            self.model.draft = ""
            self.model.failed = false
            sendToSession(reply, text) { sent in
                if sent {
                    self.close(reply)
                    self.panel.orderOut(nil)   // hands the keyboard back to the app underneath
                    self.panel.orderFrontRegardless()
                } else { self.model.draft = text; self.model.failed = true }
            }
        } cancel: { [weak self] in
            self?.model.composing = nil
            self?.panel.resignKey()
        } open: { [weak self] reply in
            self?.open(reply)
        } dismiss: { [weak self] reply in
            guard let self = self else { return }
            let typing = self.model.composing == reply.id
            self.close(reply)
            if typing {
                self.panel.orderOut(nil)
                self.panel.orderFrontRegardless()
            }
        } view: { [weak self] session in
            guard let self = self else { return }
            if self.model.viewing?.id == session.id { self.closeChat(); return }
            self.model.composing = nil
            self.model.draft = ""
            self.model.failed = false
            self.model.messages = history(session.transcript)
            self.model.replies.removeAll { $0.id == session.id }
            self.model.viewing = session
            self.panel.makeKeyAndOrderFront(nil)
        } sendChat: { [weak self] in
            guard let self = self, let session = self.model.viewing else { return }
            let text = self.model.draft.trimmingCharacters(in: .whitespacesAndNewlines)
            if text.isEmpty { return }
            self.model.draft = ""
            self.model.failed = false
            let to = Reply(id: session.id, title: "", text: "", folder: session.folder, pids: session.pids)
            sendToSession(to, text) { sent in
                if sent { self.model.pending.removeAll { $0.id == session.id } }   // its working chip takes over
                else { self.model.draft = text; self.model.failed = true }
            }
        } closeChat: { [weak self] in
            self?.closeChat()
        }
        panel.delegate = self
        panel.contentView = ClickThroughFocus(rootView: view)
        panel.orderFrontRegardless()

        var ticks = 0
        let tick = { [weak self] in
            guard let self = self else { return }
            if !files.fileExists(atPath: blingDir + "/coding") { self.quit(); return }
            self.model.now = Date()
            let level = batteryPercent(), power = onAC()
            if self.model.battery != level { self.model.battery = level }
            if self.model.charging != power { self.model.charging = power }
            if ticks % 20 == 0, let data = files.contents(atPath: blingDir + "/usage.json"),
               let usage = try? JSONDecoder().decode(Usage.self, from: data) { self.model.usage = usage }
            if ticks % 4 == 0 {
                self.readLive()
                if let session = self.model.viewing {
                    let messages = history(session.transcript)
                    if messages != self.model.messages { self.model.messages = messages }
                }
            }
            ticks += 1
            self.collect()
            self.markSeen()

            // Mouse position decides hover and click-through: the empty part of the window never blocks clicks.
            let mouse = NSEvent.mouseLocation
            let height = view.height
            let over = abs(mouse.x - screen.frame.midX) <= view.width / 2 && mouse.y >= screen.frame.maxY - height
            if self.model.hover != over { self.model.hover = over }
            self.panel.ignoresMouseEvents = !(over && !(self.model.replies.isEmpty && view.chips.isEmpty && self.model.viewing == nil) && self.panel.alphaValue > 0.5)
            try? String(Double(height)).write(toFile: stackDir + "/" + stackName, atomically: true, encoding: .utf8)
        }
        tick()
        Timer.scheduledTimer(withTimeInterval: 0.25, repeats: true) { _ in tick() }
        // Pointer in the menu bar: get out of the way of whatever is being clicked under the island.
        var away = false
        Timer.scheduledTimer(withTimeInterval: 0.1, repeats: true) { [weak self] _ in
            guard let self = self else { return }
            let mouse = NSEvent.mouseLocation
            let top = mouse.x >= screen.frame.minX && mouse.x <= screen.frame.maxX
                && mouse.y >= screen.frame.maxY - menuBar && mouse.y <= screen.frame.maxY + 1
            if top == away { return }
            away = top
            if top { self.panel.ignoresMouseEvents = true }
            NSAnimationContext.runAnimationGroup { context in
                context.duration = 0.15
                self.panel.animator().alphaValue = top ? 0 : 1
            }
        }
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.15) { self.model.shown = true }
    }

    func closeChat() {
        model.viewing = nil
        model.draft = ""
        panel.orderOut(nil)   // hands the keyboard back
        panel.orderFrontRegardless()
    }

    func close(_ reply: Reply) {
        if model.composing == reply.id { model.composing = nil }
        model.replies.removeAll { $0.id == reply.id }
        model.pending.removeAll { $0.id == reply.id }
    }

    // Sessions in the middle of a turn. Esc fires no hook, so an interrupted one is spotted in its
    // transcript; anything silent for 30 minutes is dropped.
    func readLive() {
        let folder = blingDir + "/status"
        var found: [Live] = []
        for name in ((try? FileManager.default.contentsOfDirectory(atPath: folder)) ?? []).sorted() where name.hasSuffix(".json") {
            let path = folder + "/" + name
            guard let data = FileManager.default.contents(atPath: path),
                  let live = try? JSONDecoder().decode(Live.self, from: data) else { continue }
            var interrupted = false
            if let file = FileHandle(forReadingAtPath: live.transcript) {
                let end = (try? file.seekToEnd()) ?? 0
                try? file.seek(toOffset: end > 1500 ? end - 1500 : 0)
                let tail = String(decoding: (try? file.readToEnd()) ?? Data(), as: UTF8.self)
                interrupted = tail.split(separator: "\n").last?.contains("[Request interrupted by user") == true
                try? file.close()
            }
            if interrupted || Date().timeIntervalSince1970 - live.at > 1800 {
                try? FileManager.default.removeItem(atPath: path)
                continue
            }
            found.append(live)
        }
        model.live = found
        model.hidden.formIntersection(found.map { $0.id })
        // A new turn started after the reply: that reply has been answered.
        model.pending.removeAll { p in found.contains { $0.id == p.id && $0.at > (p.arrived?.timeIntervalSince1970 ?? 0) + 2 } }
    }

    // The claude-usage extension says which terminal is in front. 2s of that counts as handled.
    func markSeen() {
        guard !model.pending.isEmpty, let data = FileManager.default.contents(atPath: blingDir + "/looking.json"),
              let look = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
              let pid = look["pid"] as? Int, let since = look["since"] as? Double, let at = look["at"] as? Double else { return }
        let now = Date().timeIntervalSince1970
        if now - at / 1000 > 3 { return }   // stale: VS Code is not in front
        let seen = model.pending.filter { reply in
            (reply.pids ?? []).contains(pid) && now - max(since / 1000, reply.arrived?.timeIntervalSince1970 ?? 0) >= 2
        }
        if !seen.isEmpty { model.pending.removeAll { p in seen.contains { $0.id == p.id } } }
    }

    func open(_ reply: Reply) {
        jumpToSession(folder: reply.folder, pids: reply.pids ?? [])
        close(reply)
    }

    // Clicking elsewhere with nothing typed gives up on answering.
    func windowDidResignKey(_ notification: Notification) {
        if model.draft.isEmpty { model.composing = nil; model.viewing = nil }
    }

    // Replies dropped by bling/on_stop.py. A session replaces its own row; 3 rows at most, 6s each.
    func collect() {
        for name in ((try? FileManager.default.contentsOfDirectory(atPath: inbox)) ?? []).sorted() where name.hasSuffix(".json") {
            let path = inbox + "/" + name
            guard let data = FileManager.default.contents(atPath: path),
                  var reply = try? JSONDecoder().decode(Reply.self, from: data) else { continue }
            try? FileManager.default.removeItem(atPath: path)
            reply.until = Date().addingTimeInterval(6)
            reply.arrived = Date()
            model.pending.removeAll { $0.id == reply.id }
            model.pending.append(reply)
            if model.pending.count > 12 { model.pending.removeFirst() }
            model.replies.removeAll { $0.id == reply.id }
            if model.viewing?.id != reply.id { model.replies.append(reply) }   // already reading it
            if model.replies.count > 3, let i = model.replies.firstIndex(where: { $0.id != model.composing }) { model.replies.remove(at: i) }
            if !reply.title.hasPrefix("CODEX") {
                let file = reply.title.hasPrefix("HEADS") ? "/System/Library/Sounds/Hero.aiff"
                    : reply.title.hasPrefix("QUESTION") ? "/System/Library/Sounds/Funk.aiff"
                    : "/System/Library/PrivateFrameworks/ToneLibrary.framework/Versions/A/Resources/AlertTones/EncoreInfinitum/Droplet-EncoreInfinitum.caf"
                ding = NSSound(contentsOfFile: file, byReference: true)
                ding?.play()
            }
        }
        // Rows stay while the pointer is on them or an answer is being typed, and 3s after.
        if model.hover || model.composing != nil { heldUntil = Date().addingTimeInterval(3) }
        if Date() > heldUntil && model.replies.contains(where: { ($0.until ?? .distantPast) < Date() }) {
            model.replies.removeAll { ($0.until ?? .distantPast) < Date() }
        }
    }

    func quit() {
        if !model.shown { return }
        model.composing = nil
        model.viewing = nil
        model.replies = []
        model.shown = false
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.5) {
            try? FileManager.default.removeItem(atPath: stackDir + "/" + stackName)
            try? FileManager.default.removeItem(atPath: self.pidFile)
            NSApp.terminate(nil)
        }
    }
}

let app = NSApplication.shared
let delegate: NSApplicationDelegate = mode == "coding" ? CodingDelegate() : AppDelegate()
app.delegate = delegate
app.setActivationPolicy(.accessory)
app.run()
