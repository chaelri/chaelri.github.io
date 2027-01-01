// Dynamic Island style battery and Claude reply alerts. Islands on screen at once stack downwards.
// Usage: island low|full|charged|plug|unplug [percent]   (percent defaults to the real battery level)
//        island buds-on|buds-off ["ULT WEAR"]   (headphones connected / disconnected, from tools/ultwear-key)
//        island refresh "subtitle" [percent used before]   (the 5-hour Claude limit just reset)
//        island reply "TITLE" "message" [folder] [session]   (Claude reply alert, see bling/on_stop.py)
//        island coding   (stays on the notch with Claude usage; replies open inside it. Started by the
//                         "Coding mode" switch in the claude-usage VS Code panel)
//        island watch   (stays running, shows all of them on its own; started by
//                        ~/Library/LaunchAgents/com.charlie.battery-island.plist)
import AppKit
import SwiftUI
import IOKit.ps
import Carbon.HIToolbox
import CryptoKit
import CoreImage
import ScreenCaptureKit
import AVFoundation
import Vision
import Network
import WebKit
import MapKit

// Return as a system hot key, held while a reply card is up. Not while typing elsewhere (a key in the last 2s).
enum ReturnKey {
    static var action: () -> Void = {}
    static var keys: [EventHotKeyRef] = []
    static var installed = false

    static func hold(_ on: Bool) {
        if on == !keys.isEmpty { return }
        if !on { keys.forEach { UnregisterEventHotKey($0) }; keys = []; return }
        install()
        for (i, code) in [kVK_Return, kVK_ANSI_KeypadEnter].enumerated() {
            var key: EventHotKeyRef?
            RegisterEventHotKey(UInt32(code), 0, EventHotKeyID(signature: 0x49534C44, id: UInt32(i)), GetApplicationEventTarget(), 0, &key)
            if let key = key { keys.append(key) }
        }
    }
    // One handler for every hot key of the app; the id says which one was pressed.
    static func install() {
        if installed { return }
        installed = true
        var spec = EventTypeSpec(eventClass: OSType(kEventClassKeyboard), eventKind: UInt32(kEventHotKeyPressed))
        InstallEventHandler(GetApplicationEventTarget(), { _, event, _ in
            var id = EventHotKeyID()
            GetEventParameter(event, EventParamName(kEventParamDirectObject), EventParamType(typeEventHotKeyID),
                              nil, MemoryLayout<EventHotKeyID>.size, nil, &id)
            if id.id == FullKey.id { FullKey.action() } else { ReturnKey.action() }
            return noErr
        }, 1, &spec, nil, nil)
    }
}

// Option-Command-C from any app: the chat window full screen with every chat, or hidden again.
enum FullKey {
    static let id: UInt32 = 9
    static var action: () -> Void = {}
    static var key: EventHotKeyRef?
    static func register() {
        ReturnKey.install()
        RegisterEventHotKey(UInt32(kVK_ANSI_C), UInt32(cmdKey | optionKey), EventHotKeyID(signature: 0x49534C44, id: id),
                            GetApplicationEventTarget(), 0, &key)
    }
}

func batteryChargeLimit() -> Int {
    guard let text = try? String(contentsOfFile: "/etc/battcap.conf", encoding: .utf8),
          let line = text.split(separator: "\n").first(where: { $0.hasPrefix("limit=") }),
          let val = Int(line.dropFirst(6)) else { return 100 }
    return val
}

// Red and the low warning mean 20% charge.
func batteryLowAt() -> Int { 20 }

func batteryPercent() -> Int {
    let blob = IOPSCopyPowerSourcesInfo().takeRetainedValue()
    let list = IOPSCopyPowerSourcesList(blob).takeRetainedValue() as [CFTypeRef]
    for source in list {
        if let info = IOPSGetPowerSourceDescription(blob, source)?.takeUnretainedValue() as? [String: Any],
           let level = info[kIOPSCurrentCapacityKey] as? Int {
            return level
        }
    }
    return 0
}

let args = CommandLine.arguments
let mode = args.count > 1 ? args[1] : "low"
let isLow = mode == "low"
let isCharged = mode == "charged"
let isPlug = mode == "plug"
let isBuds = mode == "buds-on" || mode == "buds-off"
let budsOn = mode == "buds-on"
let budsName = args.count > 2 ? args[2] : "ULT WEAR"
let compact = isPlug || mode == "unplug" || isBuds
let isReply = mode == "reply"
let isRefresh = mode == "refresh"
let refreshSub = isRefresh && args.count > 2 ? args[2] : ""
let refreshWas = isRefresh && args.count > 3 ? Double(args[3]) ?? 100 : 100
let replyTitle = args.count > 2 ? args[2] : "CLAUDE REPLIED!"
let replyText = args.count > 3 ? args[3] : "New response."
let replyFolder = args.count > 4 ? args[4] : ""
let percent = args.count > 2 ? Int(args[2]) ?? batteryPercent() : batteryPercent()

func onAC() -> Bool {
    let blob = IOPSCopyPowerSourcesInfo().takeRetainedValue()
    return IOPSGetProvidingPowerSourceType(blob).takeUnretainedValue() as String == kIOPSACPowerValue
}

struct TempReading: Equatable {
    var soc: Double?
    var peak: Double?
    var ssd: Double?
    var battery: Double?
}

struct TempProc: Identifiable, Equatable {
    let id: Int
    let label: String
    let role: String?
    let command: String
    let cpu: Double
    let memMB: Int
}

struct TempCulprit: Identifiable, Equatable {
    let id: String
    let name: String
    let detail: String?
    let cpu: Double
    let memMB: Int
    let count: Int
    let procs: [TempProc]
}

struct TempReport: Equatable {
    let temp: TempReading
    let culprits: [TempCulprit]
    let totalCPU: Double
    let gpuUtil: Int?
    let watts: Double?
    let charging: Bool
    let thermalState: ProcessInfo.ThermalState
    let cores: Int
    let updatedAt: Date

    var statusLabel: String {
        switch thermalState {
        case .critical: return "Critical"
        case .serious: return "Throttling"
        case .fair: return "Warm"
        default:
            let c = temp.soc ?? 0
            return c >= 80 ? "Hot" : c >= 65 ? "Warm" : "Normal"
        }
    }

    var summary: String {
        let top = culprits.first
        let second = culprits.count > 1 ? culprits[1] : nil
        if let a = top, a.name == "WindowServer", a.cpu >= 35, let gpu = gpuUtil, gpu >= 40 {
            return "WindowServer (\(Int(a.cpu.rounded()))% CPU · \(gpu)% GPU) compositing UI"
        }
        if let a = top, a.cpu >= 55 {
            if let b = second, b.cpu >= 35 {
                return "\(a.name) & \(b.name) are pushing CPU hard"
            }
            if let sub = a.procs.first?.label, sub != a.name, a.name == "Island" {
                return "Mostly \(a.name) (\(sub) · \(Int(a.cpu.rounded()))% CPU)"
            }
            return "Mostly \(a.name) (\(Int(a.cpu.rounded()))% CPU)"
        }
        if let gpu = gpuUtil, gpu >= 45, (top?.cpu ?? 0) < 40 {
            if let a = top, a.cpu >= 15 {
                return "GPU at \(gpu)% along with \(a.name)"
            }
            return "High GPU load (\(gpu)%) is warming the chip"
        }
        if charging, let w = watts, w >= 22, (top?.cpu ?? 0) < 30 {
            return String(format: "Fast charging (+%.0f W) & light background work", w)
        }
        if let a = top, a.cpu >= 15 {
            if let b = second, b.cpu >= 12 {
                return "Mainly \(a.name) (\(Int(a.cpu.rounded()))%) & \(b.name) (\(Int(b.cpu.rounded()))%)"
            }
            if let sub = a.procs.first?.label, sub != a.name, a.name == "Island" {
                return "Mostly \(a.name) (\(sub) · \(Int(a.cpu.rounded()))% CPU)"
            }
            return "Mostly \(a.name) (\(Int(a.cpu.rounded()))% CPU)"
        }
        if let c = temp.soc, c >= 65 {
            return "Cooling down — light load right now"
        }
        if charging, let w = watts, w >= 10 {
            return String(format: "Charging (+%.0f W) — mostly idle", w)
        }
        return "Running cool — mostly idle"
    }
}

enum MacTemp {
    private typealias CreateFn = @convention(c) (CFAllocator?) -> OpaquePointer?
    private typealias SetMatchingFn = @convention(c) (OpaquePointer, CFDictionary) -> Void
    private typealias CopyServicesFn = @convention(c) (OpaquePointer) -> CFArray?
    private typealias CopyPropFn = @convention(c) (OpaquePointer, CFString) -> CFTypeRef?
    private typealias CopyEventFn = @convention(c) (OpaquePointer, Int64, Int32, Int64) -> OpaquePointer?
    private typealias GetFloatFn = @convention(c) (OpaquePointer, Int32) -> Double
    private typealias ResponsiblePidFn = @convention(c) (Int32) -> Int32

    private static let lock = NSLock()
    private static let inspectQueue = DispatchQueue(label: "mac-temp-inspect", qos: .utility)
    private static let inspectLock = NSLock()
    private static var inspecting = false
    private static let responsiblePidFn: ResponsiblePidFn? = {
        guard let h = dlopen("/usr/lib/system/libquarantine.dylib", RTLD_NOW),
              let sym = dlsym(h, "responsibility_get_pid_responsible_for_pid") else { return nil }
        return unsafeBitCast(sym, to: ResponsiblePidFn.self)
    }()
    private static let api: (client: OpaquePointer, copySvcs: CopyServicesFn, copyProp: CopyPropFn, copyEvent: CopyEventFn, getFloat: GetFloatFn)? = {
        guard let h = dlopen("/System/Library/Frameworks/IOKit.framework/IOKit", RTLD_NOW),
              let pCreate = dlsym(h, "IOHIDEventSystemClientCreate"),
              let pMatch = dlsym(h, "IOHIDEventSystemClientSetMatching"),
              let pSvcs = dlsym(h, "IOHIDEventSystemClientCopyServices"),
              let pProp = dlsym(h, "IOHIDServiceClientCopyProperty"),
              let pEvent = dlsym(h, "IOHIDServiceClientCopyEvent"),
              let pFloat = dlsym(h, "IOHIDEventGetFloatValue") else { return nil }
        let create = unsafeBitCast(pCreate, to: CreateFn.self)
        let setMatch = unsafeBitCast(pMatch, to: SetMatchingFn.self)
        guard let client = create(kCFAllocatorDefault) else { return nil }
        setMatch(client, ["PrimaryUsagePage": 0xff00, "PrimaryUsage": 5] as CFDictionary)
        return (client,
                unsafeBitCast(pSvcs, to: CopyServicesFn.self),
                unsafeBitCast(pProp, to: CopyPropFn.self),
                unsafeBitCast(pEvent, to: CopyEventFn.self),
                unsafeBitCast(pFloat, to: GetFloatFn.self))
    }()

    static func read() -> TempReading {
        lock.lock()
        defer { lock.unlock() }
        var out = TempReading()
        guard let api = api, let svcs = api.copySvcs(api.client) as? [AnyObject] else { return out }
        var dies: [Double] = []
        var ssds: [Double] = []
        var bats: [Double] = []
        for s in svcs {
            let op = OpaquePointer(Unmanaged.passUnretained(s).toOpaque())
            let name = (api.copyProp(op, "Product" as CFString) as? String) ?? ""
            guard let ev = api.copyEvent(op, 15, 0, 0) else { continue }
            let val = api.getFloat(ev, 15 << 16)
            guard val > 0 && val < 130 else { continue }
            if name.contains("tdie") { dies.append(val) }
            else if name.contains("NAND") { ssds.append(val) }
            else if name.contains("battery") { bats.append(val) }
        }
        if !dies.isEmpty {
            out.soc = dies.reduce(0, +) / Double(dies.count)
            out.peak = dies.max()
        }
        if !ssds.isEmpty { out.ssd = ssds.reduce(0, +) / Double(ssds.count) }
        if !bats.isEmpty { out.battery = bats.reduce(0, +) / Double(bats.count) }
        if out.soc == nil { out.soc = out.battery }
        return out
    }

    static func gpuUtil() -> Int? {
        var iter: io_iterator_t = 0
        guard IOServiceGetMatchingServices(kIOMainPortDefault, IOServiceMatching("IOAccelerator"), &iter) == KERN_SUCCESS else { return nil }
        defer { IOObjectRelease(iter) }
        var best: Int? = nil
        while case let svc = IOIteratorNext(iter), svc != 0 {
            defer { IOObjectRelease(svc) }
            if let stats = IORegistryEntryCreateCFProperty(svc, "PerformanceStatistics" as CFString, kCFAllocatorDefault, 0)?.takeRetainedValue() as? [String: Any],
               let u = (stats["Device Utilization %"] as? NSNumber)?.intValue {
                best = max(best ?? 0, u)
            }
        }
        return best
    }

    static func batteryWatts() -> Double? {
        let svc = IOServiceGetMatchingService(kIOMainPortDefault, IOServiceMatching("AppleSmartBattery"))
        guard svc != 0 else { return nil }
        defer { IOObjectRelease(svc) }
        func num(_ k: String) -> Int64? {
            (IORegistryEntryCreateCFProperty(svc, k as CFString, kCFAllocatorDefault, 0)?.takeRetainedValue() as? NSNumber).map { Int64(bitPattern: $0.uint64Value) }
        }
        guard let mv = num("Voltage"), let ma = num("InstantAmperage") ?? num("Amperage") else { return nil }
        return (Double(mv) * Double(ma) / 1_000_000 * 10).rounded() / 10
    }

    static func memText(_ mb: Int) -> String {
        mb >= 1024 ? String(format: "%.1f GB", Double(mb) / 1024.0) : "\(mb) MB"
    }

    private static func cleanCommand(_ raw: String) -> String {
        var s = raw.replacingOccurrences(of: NSHomeDirectory(), with: "~")
            .replacingOccurrences(of: "\\012", with: " ")
        // Strip verbose prompts/flags so the exact command stays readable at a glance.
        for cut in [" --system-prompt ", " --prompt ", " -p "] {
            if let r = s.range(of: cut) {
                s = String(s[..<r.lowerBound]) + cut.trimmingCharacters(in: .whitespaces) + " …"
                break
            }
        }
        let noisePrefixes = [
            "--metrics-client-id=", "--field-trial-handle=", "--variations-seed-version=",
            "--pseudonymization-salt-handle=", "--trace-process-track-uuid=", "--seatbelt-client=",
            "--gpu-preferences=", "--launch-time-ticks=", "--shared-files", "--metrics-shmem-handle=",
            "--enable-zero-copy", "--enable-gpu-memory-buffer-compositor-resources",
            "--enable-main-frame-before-activation", "--num-raster-threads="
        ]
        if s.contains("--metrics-client-id=") || s.contains("--gpu-preferences=") {
            let kept = s.split(separator: " ", omittingEmptySubsequences: true).filter { tok in
                !noisePrefixes.contains(where: { tok.hasPrefix($0) })
            }
            s = kept.joined(separator: " ")
        }
        // Shorten deep .app/Contents/MacOS/ or Framework paths to keep the binary & args visible.
        if let appEnd = s.range(of: ".app/Contents/Frameworks/") {
            let prefix = String(s[..<appEnd.lowerBound])
            let app = prefix.split(separator: "/").last.map(String.init) ?? prefix
            let rest = String(s[appEnd.upperBound...])
            if let macos = rest.range(of: "/Contents/MacOS/") {
                s = "\(app).app/…/" + String(rest[macos.upperBound...])
            }
        } else if let macos = s.range(of: ".app/Contents/MacOS/") {
            let prefix = String(s[..<macos.lowerBound])
            let app = prefix.split(separator: "/").last.map(String.init) ?? prefix
            s = "\(app).app/…/" + String(s[macos.upperBound...])
        } else if let xpc = s.range(of: ".xpc/Contents/MacOS/") {
            s = String(s[xpc.upperBound...])
        }
        if s.count > 140 { s = String(s.prefix(139)) + "…" }
        return s
    }

    private static func ownerApp(for pid: Int, pidTable: [Int: (ppid: Int, cmd: String)]) -> String? {
        var candidates: [Int] = []
        if let fn = responsiblePidFn {
            let r = Int(fn(Int32(pid)))
            if r > 1 && r != pid { candidates.append(r) }
        }
        if let p = pidTable[pid]?.ppid, p > 1 && !candidates.contains(p) {
            candidates.append(p)
        }
        for cpid in candidates {
            guard let cmd = pidTable[cpid]?.cmd else { continue }
            if cmd.contains("/Island.app/") && cmd.contains(" comet") { return "Comet" }
            if cmd.contains("/tools/skydive/comet/comet") { return "Comet" }
            if cmd.contains("/Island.app/") { return "Island" }
            if let r = cmd.range(of: ".app/") {
                let prefix = String(cmd[..<r.lowerBound])
                let app = prefix.split(separator: "/").last.map(String.init) ?? prefix
                return app == "Visual Studio Code" ? "VS Code" : app
            }
        }
        return nil
    }

    private static func classify(pid: Int, args: String, islandNote: String, gpuUtil: Int?, pidTable: [Int: (ppid: Int, cmd: String)]) -> (group: String, label: String, role: String?) {
        let trimmed = args.trimmingCharacters(in: .whitespacesAndNewlines)
        let tokens = trimmed.split(separator: " ", omittingEmptySubsequences: true).map(String.init)
        let first = tokens.first ?? trimmed

        // Compilers & build tools
        if trimmed.contains("/swift-frontend ") || first.hasSuffix("/swift-frontend") || first == "swift-frontend" {
            if let idx = tokens.firstIndex(of: "-module-name"), idx + 1 < tokens.count {
                return ("Swift compiler", "swift-frontend", "building \(tokens[idx + 1])")
            }
            return ("Swift compiler", "swift-frontend", "compiling Swift")
        }
        if first.hasSuffix("/swiftc") || first == "swiftc" { return ("Swift compiler", "swiftc", "compiling Swift") }
        if first.hasSuffix("/clang") || first == "clang" || first.hasSuffix("/clang++") { return ("Clang", "clang", "compiling C/C++") }

        // WebKit XPC processes — trace to their real host app (Comet, Island, Safari, etc.)
        if trimmed.contains("com.apple.WebKit.") {
            let owner = ownerApp(for: pid, pidTable: pidTable)
            let group = owner.map { "WebKit (\($0))" } ?? "WebKit"
            if trimmed.contains("com.apple.WebKit.GPU") {
                return (group, "WebKit.GPU", owner == "Comet" ? "Comet face & glass GPU" : "GPU renderer")
            }
            if trimmed.contains("com.apple.WebKit.WebContent") {
                return (group, "WebKit.WebContent", owner == "Comet" ? "Comet UI web view" : "web page")
            }
            if trimmed.contains("com.apple.WebKit.Networking") {
                return (group, "WebKit.Networking", "network helper")
            }
            return (group, "WebKit", "web helper")
        }

        // Island's own processes — show exact subcommand + live internal activity!
        if trimmed.contains("/Island.app/Contents/MacOS/island") {
            let sub = tokens.count > 1 ? tokens[1] : "main"
            switch sub {
            case "coding": return ("Island", "island coding", "island coding · \(islandNote)")
            case "watch": return ("Island", "island watch", "island watch · battery & alerts")
            case "comet": return ("Island", "island comet", "island comet · Comet host")
            default: return ("Island", "island \(sub)", "island \(sub)")
            }
        }

        // Comet stack
        if trimmed.contains("/tools/skydive/comet/comet") { return ("Comet", "comet", "comet · voice & face UI") }
        if trimmed.contains("/tools/skydive/comet/local.py") {
            let modelArg = tokens.last.map { URL(fileURLWithPath: $0).lastPathComponent }
            let shortModel = modelArg?.replacingOccurrences(of: "-MLX-4bit", with: "").replacingOccurrences(of: "-4bit", with: "")
            return ("Comet local AI", "local.py", shortModel.map { "local.py · \($0)" } ?? "local.py · Qwen local")
        }
        if trimmed.contains("whisper-server") || trimmed.contains("whisper-cli") {
            var bits: [String] = []
            if let mIdx = tokens.firstIndex(of: "-m"), mIdx + 1 < tokens.count {
                let fname = URL(fileURLWithPath: tokens[mIdx + 1]).deletingPathExtension().lastPathComponent
                let short = fname.replacingOccurrences(of: "-q5_1", with: "").replacingOccurrences(of: "-q5_0", with: "")
                bits.append(short)
            }
            if let pIdx = tokens.firstIndex(of: "--port"), pIdx + 1 < tokens.count {
                bits.append(":\(tokens[pIdx + 1])")
            }
            let role = bits.isEmpty ? "speech-to-text" : "\(bits.joined(separator: " ")) · voice"
            return ("Whisper", "whisper-server", role)
        }
        if (first.hasSuffix("/claude") || first == "claude") && trimmed.contains("You are Comet") {
            return ("Comet (Haiku)", "claude --model haiku", "quick-reply helper")
        }

        // App bundles (.app/)
        if let appRange = trimmed.range(of: ".app/") {
            let prefix = String(trimmed[..<appRange.lowerBound])
            let rawApp = prefix.split(separator: "/").last.map(String.init) ?? prefix
            let app = rawApp == "Visual Studio Code" ? "VS Code" : rawApp

            if app == "Google Chrome" {
                if trimmed.contains("--type=gpu-process") { return ("Google Chrome", "Chrome GPU", "GPU compositor") }
                if trimmed.contains("--type=renderer") { return ("Google Chrome", "Chrome tab", "tab renderer") }
                if trimmed.contains("--type=utility") { return ("Google Chrome", "Chrome utility", "network / audio") }
                return ("Google Chrome", "Google Chrome", "browser main")
            }
            if let macos = trimmed.range(of: "/Contents/MacOS/", options: .backwards) {
                let tail = String(trimmed[macos.upperBound...])
                let bin = tail.split(separator: " ", maxSplits: 1).first.map(String.init) ?? app
                if bin != rawApp {
                    return (app, bin, bin)
                }
            }
            return (app, app, nil)
        }

        let base = URL(fileURLWithPath: first).lastPathComponent
        if base.hasPrefix("spotlightknowledged") {
            return ("Spotlight Knowledge", base, "Spotlight AI & index update")
        }
        if base.hasPrefix("mdworker") || base == "mds" || base == "mds_stores" {
            return ("Spotlight", base, "\(base) · file indexing")
        }
        if base.hasPrefix("corespeechd") {
            return ("Core Speech", base, "\(base) · voice detection")
        }
        if base.hasPrefix("SoftwareUpdate") || base == "mobileassetd" {
            return ("macOS Updates", base, "\(base) · system assets")
        }

        switch base {
        case "WindowServer":
            let role = (gpuUtil ?? 0) >= 35 ? "display & glass · GPU \(gpuUtil!)%" : "display & window compositing"
            return ("WindowServer", "WindowServer", role)
        case "kernel_task": return ("macOS Kernel", "kernel_task", "system & thermal control")
        case "coreaudiod", "historicalaudiod", "audioanalyticsd": return ("Core Audio", base, "\(base) · mic & audio")
        case "duetexpertd": return ("Siri Suggestions", "duetexpertd", "duetexpertd · usage learning")
        case "BiomeAgent": return ("macOS Biome", "BiomeAgent", "BiomeAgent · activity streams")
        case "photoanalysisd", "mediaanalysisd": return ("Photos Analysis", base, "\(base) · scanning media")
        case "routined": return ("Significant Locations", "routined", "routined · location history")
        case "linkd": return ("App Intents", "linkd", "linkd · Siri & Shortcuts")
        case "sysmond": return ("System Monitor", "sysmond", "sysmond · Activity Monitor stats")
        case "analyticsd": return ("Apple Analytics", "analyticsd", "analyticsd · diagnostics")
        case "trustd": return ("Security Trust", "trustd", "trustd · cert verification")
        case "backupd": return ("Time Machine", "backupd", "backupd · backup")
        case "bird", "cloudd", "fileproviderd": return ("iCloud", base, "\(base) · file syncing")
        case "logd": return ("System Logs", "logd", "logd · unified logging")
        case "ControlCenter": return ("Control Center", "ControlCenter", "menu bar & widgets")
        case "WindowManager": return ("Window Manager", "WindowManager", "Stage Manager & spaces")
        case "TouchBarServer": return ("Touch Bar Server", "TouchBarServer", "system UI")
        case "screencapture", "replayd": return ("Screen Capture", base, "recording / streaming")
        case "com.apple.DriverKit-AppleBCMWLAN": return ("Wi-Fi Driver", "AppleBCMWLAN", "wireless networking")
        case "antigravity":
            if let mIdx = tokens.firstIndex(of: "--model"), mIdx + 1 < tokens.count {
                let m = tokens[mIdx + 1].replacingOccurrences(of: "-xhigh", with: "").replacingOccurrences(of: "-high", with: "")
                return ("Antigravity", "antigravity", "\(m) · active chat")
            }
            let sub = tokens.dropFirst().first(where: { !$0.hasPrefix("-") })
            return ("Antigravity", sub.map { "antigravity \($0)" } ?? "antigravity", sub == "usage" ? "usage quota poll" : (sub ?? "agent CLI"))
        case "claude": return ("Claude Code", "claude", "agent session")
        case "codex": return ("Codex", "codex", "agent session")
        case "ffmpeg": return ("FFmpeg", "ffmpeg", "video render")
        case "ollama", "ollama_llama_server": return ("Ollama", base, "local AI model")
        case "python", "python3", "Python":
            if let mIdx = tokens.firstIndex(of: "-m"), mIdx + 1 < tokens.count {
                return ("Python", "python -m \(tokens[mIdx + 1])", tokens[mIdx + 1])
            }
            if let script = tokens.dropFirst().first(where: { !$0.hasPrefix("-") }) {
                let file = URL(fileURLWithPath: script).lastPathComponent
                return ("Python", "python \(file)", file)
            }
            return ("Python", base, "script")
        case "node":
            if let script = tokens.dropFirst().first(where: { !$0.hasPrefix("-") }) {
                let file = URL(fileURLWithPath: script).lastPathComponent
                return ("Node", "node \(file)", file)
            }
            return ("Node", "node", "JavaScript runtime")
        default:
            return (base.isEmpty ? "Process" : base, base.isEmpty ? "process" : base, nil)
        }
    }

    static func islandActivity(for model: Coding) -> String {
        let workingExt = model.externalStarted.count
        let workingClaude = model.live.filter { $0.state == "working" }.count
        let working = workingExt + workingClaude
        let shells = model.externalShells.values.reduce(0) { $0 + $1.count }
        var parts: [String] = []
        if working > 0 { parts.append(working == 1 ? "1 active chat" : "\(working) active chats") }
        if model.deployLevel == "run" { parts.append("deploy spinner") }
        if shells > 0 { parts.append(shells == 1 ? "1 shell" : "\(shells) shells") }
        if !model.replies.isEmpty { parts.append("notch card") }
        return parts.isEmpty ? "chat UI & glass" : "chat UI · " + parts.joined(separator: ", ")
    }

    static func inspect(charging: Bool, islandNote: String = "chat UI & glass") -> TempReport {
        let reading = read()
        let gpu = gpuUtil()
        let watts = batteryWatts()
        let psOut = BatteryLog.run("/bin/ps", ["-Ao", "pid=,ppid=,pcpu=,rss=,args=", "-r"])

        struct RawProc { let pid: Int; let ppid: Int; let cpu: Double; let rssKB: Int; let cmd: String }
        var all: [RawProc] = []
        var pidTable: [Int: (ppid: Int, cmd: String)] = [:]
        for rawLine in psOut.split(separator: "\n") {
            let line = rawLine.trimmingCharacters(in: .whitespaces)
            let parts = line.split(separator: " ", maxSplits: 4, omittingEmptySubsequences: true)
            guard parts.count == 5,
                  let pid = Int(parts[0]), let ppid = Int(parts[1]),
                  let cpu = Double(parts[2]), let rss = Int(parts[3]) else { continue }
            let cmd = String(parts[4])
            pidTable[pid] = (ppid, cmd)
            if cmd.hasPrefix("/bin/ps ") || cmd == "/bin/ps" { continue }
            all.append(RawProc(pid: pid, ppid: ppid, cpu: cpu, rssKB: rss, cmd: cmd))
        }

        struct Bucket {
            var cpu: Double = 0
            var rssKB: Int = 0
            var count: Int = 0
            var procs: [TempProc] = []
        }
        var groups: [String: Bucket] = [:]
        var totalCPU = 0.0

        for row in all {
            totalCPU += row.cpu
            guard row.cpu >= 0.4 else { continue }
            let info = classify(pid: row.pid, args: row.cmd, islandNote: islandNote, gpuUtil: gpu, pidTable: pidTable)
            var b = groups[info.group] ?? Bucket()
            b.cpu += row.cpu
            b.rssKB += row.rssKB
            b.count += 1
            b.procs.append(TempProc(
                id: row.pid,
                label: info.label,
                role: info.role,
                command: cleanCommand(row.cmd),
                cpu: row.cpu,
                memMB: row.rssKB / 1024
            ))
            groups[info.group] = b
        }

        let sorted = groups.sorted { $0.value.cpu > $1.value.cpu }
        let active = sorted.filter { $0.value.cpu >= 2.0 }
        let picked = (active.isEmpty ? sorted.prefix(3) : active.prefix(5))
        let culprits: [TempCulprit] = picked.map { name, b in
            let ordered = b.procs.sorted { $0.cpu > $1.cpu }
            let memMB = b.rssKB / 1024
            let sub: String?
            if name.hasPrefix("WebKit") {
                let parts = ordered.prefix(2).map { "\($0.label.replacingOccurrences(of: "WebKit.", with: "")) \(Int($0.cpu.rounded()))%" }
                sub = parts.joined(separator: " · ")
            } else if name == "Google Chrome" {
                let tabs = ordered.filter { $0.label == "Chrome tab" }.count
                let hasGPU = ordered.contains { $0.label == "Chrome GPU" }
                var bits: [String] = []
                if hasGPU { bits.append("GPU") }
                if tabs > 0 { bits.append(tabs == 1 ? "1 tab" : "\(tabs) tabs") }
                if bits.isEmpty { bits.append("\(b.count) processes") }
                bits.append(memText(memMB))
                sub = bits.joined(separator: " · ")
            } else if let lead = ordered.first?.role, !lead.isEmpty {
                sub = b.count > 1 && !lead.contains("·") ? "\(lead) · \(b.count) procs" : lead
            } else if b.count > 1 {
                sub = "\(b.count) processes · \(memText(memMB))"
            } else if let only = ordered.first {
                sub = "pid \(only.id) · \(memText(memMB))"
            } else {
                sub = nil
            }
            return TempCulprit(id: name, name: name, detail: sub, cpu: b.cpu, memMB: memMB, count: b.count, procs: Array(ordered.prefix(4)))
        }

        return TempReport(
            temp: reading,
            culprits: culprits,
            totalCPU: totalCPU,
            gpuUtil: gpu,
            watts: watts,
            charging: charging,
            thermalState: ProcessInfo.processInfo.thermalState,
            cores: ProcessInfo.processInfo.processorCount,
            updatedAt: Date()
        )
    }

    static func refresh(into model: Coding, onTempChange: (() -> Void)? = nil) {
        inspectLock.lock()
        if inspecting { inspectLock.unlock(); return }
        inspecting = true
        inspectLock.unlock()
        let charging = model.charging
        let note = islandActivity(for: model)
        inspectQueue.async {
            let report = inspect(charging: charging, islandNote: note)
            inspectLock.lock()
            inspecting = false
            inspectLock.unlock()
            DispatchQueue.main.async {
                let prev = model.temp?.soc.map { Int($0.rounded()) }
                let next = report.temp.soc.map { Int($0.rounded()) }
                model.temp = report.temp
                model.tempReport = report
                if prev != next { onTempChange?() }
            }
        }
    }

    static func color(for c: Double) -> Color {
        c >= 80 ? Color(red: 1.0, green: 0.42, blue: 0.36)
            : c >= 65 ? Color(red: 1.0, green: 0.76, blue: 0.28)
            : Color(red: 0.30, green: 0.87, blue: 0.47)
    }

    static func tooltip(_ t: TempReading?) -> String {
        guard let t = t else { return "Mac temperature" }
        var parts: [String] = []
        if let soc = t.soc { parts.append(String(format: "SoC %.1f°C", soc)) }
        if let peak = t.peak { parts.append(String(format: "Peak %.1f°C", peak)) }
        if let ssd = t.ssd { parts.append(String(format: "SSD %.1f°C", ssd)) }
        if let bat = t.battery { parts.append(String(format: "Battery %.1f°C", bat)) }
        return parts.isEmpty ? "Mac temperature" : parts.joined(separator: " · ")
    }
}

struct TempBadgeAnchorKey: PreferenceKey {
    static var defaultValue: Anchor<CGRect>? = nil
    static func reduce(value: inout Anchor<CGRect>?, nextValue: () -> Anchor<CGRect>?) {
        value = nextValue() ?? value
    }
}

// Comet-style black frosted liquid-glass speech bubble with a smooth top pointer tail.
struct TempBubble: Shape {
    static let tail: CGFloat = 11
    var x: CGFloat
    var animatableData: CGFloat { get { x } set { x = newValue } }
    func path(in rect: CGRect) -> Path {
        let w = rect.width, t = TempBubble.tail, b = rect.height, h = max(0, b - t)
        let r = max(0, min(28, h / 2, w / 2)), k = r * 0.36
        let m = w > 2 * r + 40 ? min(max(x, r + 20), w - r - 20) : w / 2
        func P(_ px: CGFloat, _ py: CGFloat) -> CGPoint { CGPoint(x: rect.minX + px, y: rect.minY + py) }
        var p = Path()
        p.move(to: P(m, 0))
        p.addCurve(to: P(m + 20, t), control1: P(m + 6, 0), control2: P(m + 10, t))
        p.addLine(to: P(w - r, t))
        p.addCurve(to: P(w, t + r), control1: P(w - k, t), control2: P(w, t + k))
        p.addLine(to: P(w, b - r))
        p.addCurve(to: P(w - r, b), control1: P(w, b - k), control2: P(w - k, b))
        p.addLine(to: P(r, b))
        p.addCurve(to: P(0, b - r), control1: P(k, b), control2: P(0, b - k))
        p.addLine(to: P(0, t + r))
        p.addCurve(to: P(r, t), control1: P(0, t + k), control2: P(k, t))
        p.addLine(to: P(m - 20, t))
        p.addCurve(to: P(m, 0), control1: P(m - 10, t), control2: P(m - 6, 0))
        p.closeSubpath()
        return p
    }
}

struct TempBadge: View {
    let temp: TempReading?
    var active: Bool = false
    var action: (() -> Void)? = nil
    @State private var hovered = false

    @ViewBuilder private var pill: some View {
        if let c = temp?.soc {
            let dot = MacTemp.color(for: c)
            HStack(spacing: 5) {
                Circle().fill(dot).frame(width: 6, height: 6)
                Text("\(Int(c.rounded()))°C")
                    .monospacedDigit()
                    .foregroundStyle(.white)
                    .lineLimit(1)
                    .fixedSize()
            }
            .font(.system(size: 12, weight: .bold, design: .rounded))
            .padding(.horizontal, action == nil ? 0 : 6)
            .padding(.vertical, action == nil ? 0 : 3)
            .background(Capsule().fill(.white.opacity(active ? 0.16 : hovered ? 0.10 : 0)))
            .contentShape(Capsule())
        }
    }

    var body: some View {
        if temp?.soc != nil {
            if let action = action {
                Button(action: action) { pill }
                    .buttonStyle(.plain)
                    .onHover { inside in
                        guard inside != hovered else { return }
                        hovered = inside
                        if inside { NSCursor.pointingHand.push() } else { NSCursor.pop() }
                    }
                    .onDisappear {
                        if hovered { hovered = false; NSCursor.pop() }
                    }
                    .help("Click to see what's warming your Mac")
                    .accessibilityLabel("Mac temperature details")
            } else {
                pill.help(MacTemp.tooltip(temp))
            }
        }
    }
}

struct TempPopover: View {
    @ObservedObject var model: Coding
    let tipX: CGFloat
    let close: () -> Void
    @State private var expandedId: String? = nil
    @State private var hoveredId: String? = nil

    private func cpuColor(_ cpu: Double) -> Color {
        cpu >= 65 ? Color(red: 1.0, green: 0.42, blue: 0.36)
            : cpu >= 25 ? Color(red: 1.0, green: 0.76, blue: 0.28)
            : Color(red: 0.30, green: 0.87, blue: 0.47)
    }

    private func fmtCPU(_ cpu: Double) -> String {
        cpu >= 10 ? "\(Int(cpu.rounded()))%" : String(format: "%.1f%%", cpu)
    }

    private func metric(_ label: String, _ value: String, tint: Color = .white) -> some View {
        VStack(alignment: .leading, spacing: 2) {
            Text(label)
                .font(.system(size: 10, weight: .bold, design: .rounded))
                .foregroundStyle(.white.opacity(0.45))
                .textCase(.uppercase)
            Text(value)
                .font(.system(size: 12, weight: .bold, design: .rounded))
                .foregroundStyle(tint)
                .monospacedDigit()
                .lineLimit(1)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }

    var body: some View {
        let report = model.tempReport
        let reading = report?.temp ?? model.temp
        let soc = reading?.soc ?? 0
        let accent = MacTemp.color(for: soc)
        let shape = TempBubble(x: tipX)

        VStack(alignment: .leading, spacing: 14) {
            // Header: temperature, thermal status, live power, close
            HStack(alignment: .center, spacing: 8) {
                Circle().fill(accent).frame(width: 8, height: 8)
                Text(reading?.soc != nil ? "\(Int(soc.rounded()))°C" : "--°C")
                    .font(.system(size: 20, weight: .bold, design: .rounded))
                    .foregroundStyle(.white)
                    .monospacedDigit()
                if let r = report {
                    Text(r.statusLabel)
                        .font(.system(size: 11, weight: .bold, design: .rounded))
                        .foregroundStyle(accent)
                        .padding(.horizontal, 8)
                        .padding(.vertical, 3)
                        .background(Capsule().fill(accent.opacity(0.16)))
                    if let w = r.watts {
                        Text(String(format: "%@%.0fW", w >= 0 ? "+" : "-", abs(w)))
                            .font(.system(size: 11, weight: .bold, design: .rounded))
                            .foregroundStyle(.white.opacity(0.6))
                            .monospacedDigit()
                    }
                }
                Spacer(minLength: 0)
                Button(action: close) {
                    Image(systemName: "xmark")
                        .font(.system(size: 10, weight: .bold))
                        .foregroundStyle(.white.opacity(0.65))
                        .frame(width: 24, height: 24)
                        .background(Circle().fill(.white.opacity(0.10)))
                        .contentShape(Circle())
                }
                .buttonStyle(.plain)
                .keyboardShortcut(.cancelAction)
                .accessibilityLabel("Close")
            }

            // Plain-English cause line
            Text(report?.summary ?? "Checking what's warming your Mac…")
                .font(.system(size: 13, weight: .semibold, design: .rounded))
                .foregroundStyle(.white.opacity(0.92))
                .fixedSize(horizontal: false, vertical: true)

            // Sensor + GPU breakdown strip
            let hasStrip = reading?.peak != nil || reading?.ssd != nil || reading?.battery != nil || report?.gpuUtil != nil
            if hasStrip {
                HStack(spacing: 10) {
                    if let peak = reading?.peak {
                        metric("Peak", "\(Int(peak.rounded()))°", tint: MacTemp.color(for: peak))
                    }
                    if let ssd = reading?.ssd {
                        metric("SSD", "\(Int(ssd.rounded()))°")
                    }
                    if let bat = reading?.battery {
                        metric("Battery", "\(Int(bat.rounded()))°")
                    }
                    if let gpu = report?.gpuUtil {
                        metric("GPU", "\(gpu)%", tint: gpu >= 50 ? Color(red: 1.0, green: 0.76, blue: 0.28) : .white)
                    }
                }
                .padding(.horizontal, 12)
                .padding(.vertical, 9)
                .background(RoundedRectangle(cornerRadius: 12, style: .continuous).fill(.white.opacity(0.06)))
            }

            // Top load culprits
            VStack(alignment: .leading, spacing: 8) {
                HStack {
                    Text("Top load")
                        .font(.system(size: 10, weight: .bold, design: .rounded))
                        .foregroundStyle(.white.opacity(0.45))
                        .textCase(.uppercase)
                    Spacer(minLength: 0)
                    if let r = report {
                        let pct = min(100, Int((r.totalCPU / Double(max(1, r.cores))).rounded()))
                        Text("\(pct)% of \(r.cores) cores")
                            .font(.system(size: 10, weight: .semibold, design: .rounded))
                            .foregroundStyle(.white.opacity(0.45))
                            .monospacedDigit()
                    }
                }

                if let r = report {
                    if r.culprits.isEmpty {
                        Text("No heavy processes right now.")
                            .font(.system(size: 12, weight: .medium, design: .rounded))
                            .foregroundStyle(.white.opacity(0.55))
                            .padding(.vertical, 4)
                    } else {
                        let maxCPU = max(100.0, r.culprits.first?.cpu ?? 100.0)
                        VStack(spacing: 3) {
                            ForEach(r.culprits) { item in
                                let barColor = cpuColor(item.cpu)
                                let frac = min(1.0, max(0.08, item.cpu / maxCPU))
                                let isOpen = expandedId == item.id
                                let isHover = hoveredId == item.id
                                VStack(alignment: .leading, spacing: 0) {
                                    Button {
                                        withAnimation(.spring(response: 0.24, dampingFraction: 0.86)) {
                                            expandedId = isOpen ? nil : item.id
                                        }
                                    } label: {
                                        HStack(spacing: 8) {
                                            VStack(alignment: .leading, spacing: 1) {
                                                Text(item.name)
                                                    .font(.system(size: 12.5, weight: .semibold, design: .rounded))
                                                    .foregroundStyle(.white)
                                                    .lineLimit(1)
                                                if let detail = item.detail, !detail.isEmpty {
                                                    Text(detail)
                                                        .font(.system(size: 10.5, weight: .medium, design: .rounded))
                                                        .foregroundStyle(.white.opacity(0.56))
                                                        .lineLimit(1)
                                                }
                                            }
                                            Spacer(minLength: 4)
                                            ZStack(alignment: .leading) {
                                                Capsule().fill(.white.opacity(0.10))
                                                Capsule().fill(barColor).frame(width: 36 * frac)
                                            }
                                            .frame(width: 36, height: 5)
                                            Text(fmtCPU(item.cpu))
                                                .font(.system(size: 12, weight: .bold, design: .rounded))
                                                .foregroundStyle(item.cpu >= 25 ? barColor : .white.opacity(0.88))
                                                .monospacedDigit()
                                                .frame(width: 38, alignment: .trailing)
                                            Image(systemName: "chevron.right")
                                                .font(.system(size: 8.5, weight: .bold))
                                                .foregroundStyle(.white.opacity(isOpen ? 0.72 : isHover ? 0.55 : 0.28))
                                                .rotationEffect(.degrees(isOpen ? 90 : 0))
                                                .frame(width: 10)
                                        }
                                        .padding(.horizontal, 8)
                                        .padding(.vertical, 5)
                                        .contentShape(Rectangle())
                                    }
                                    .buttonStyle(.plain)
                                    .onHover { inside in
                                        hoveredId = inside ? item.id : (hoveredId == item.id ? nil : hoveredId)
                                    }

                                    if isOpen {
                                        VStack(alignment: .leading, spacing: 7) {
                                            ForEach(item.procs) { proc in
                                                VStack(alignment: .leading, spacing: 2) {
                                                    HStack(spacing: 6) {
                                                        Text(proc.label)
                                                            .font(.system(size: 11, weight: .semibold, design: .rounded))
                                                            .foregroundStyle(.white.opacity(0.92))
                                                            .lineLimit(1)
                                                        Text("pid \(proc.id) · \(MacTemp.memText(proc.memMB))")
                                                            .font(.system(size: 10, weight: .medium, design: .rounded))
                                                            .foregroundStyle(.white.opacity(0.45))
                                                            .monospacedDigit()
                                                            .lineLimit(1)
                                                        Spacer(minLength: 4)
                                                        Text(fmtCPU(proc.cpu))
                                                            .font(.system(size: 11, weight: .bold, design: .rounded))
                                                            .foregroundStyle(proc.cpu >= 20 ? cpuColor(proc.cpu) : .white.opacity(0.75))
                                                            .monospacedDigit()
                                                    }
                                                    Text(proc.command)
                                                        .font(.custom("Menlo", size: 9.5))
                                                        .foregroundStyle(.white.opacity(0.52))
                                                        .lineLimit(2)
                                                        .fixedSize(horizontal: false, vertical: true)
                                                        .textSelection(.enabled)
                                                }
                                            }
                                            if item.count > item.procs.count {
                                                Text("+ \(item.count - item.procs.count) lighter processes")
                                                    .font(.system(size: 10, weight: .medium, design: .rounded))
                                                    .foregroundStyle(.white.opacity(0.42))
                                            }
                                        }
                                        .padding(.horizontal, 8)
                                        .padding(.top, 2)
                                        .padding(.bottom, 8)
                                        .transition(.opacity)
                                    }
                                }
                                .background(
                                    RoundedRectangle(cornerRadius: 10, style: .continuous)
                                        .fill(.white.opacity(isOpen ? 0.065 : isHover ? 0.05 : 0))
                                )
                            }
                        }
                        .padding(.horizontal, -8)
                    }
                } else {
                    Text("Scanning running apps…")
                        .font(.system(size: 12, weight: .medium, design: .rounded))
                        .foregroundStyle(.white.opacity(0.55))
                        .padding(.vertical, 4)
                }
            }

            // Footer
            HStack {
                HStack(spacing: 5) {
                    Circle().fill(accent.opacity(0.8)).frame(width: 5, height: 5)
                    Text("Live · 2s · Tap row for PID")
                        .font(.system(size: 10.5, weight: .medium, design: .rounded))
                        .foregroundStyle(.white.opacity(0.45))
                }
                Spacer(minLength: 0)
                Button {
                    close()
                    NSWorkspace.shared.open(URL(fileURLWithPath: "/System/Applications/Utilities/Activity Monitor.app"))
                } label: {
                    Text("Activity Monitor")
                        .font(.system(size: 11, weight: .bold, design: .rounded))
                        .foregroundStyle(.white.opacity(0.85))
                        .padding(.horizontal, 10)
                        .padding(.vertical, 5)
                        .background(Capsule().fill(.white.opacity(0.11)))
                }
                .buttonStyle(.plain)
            }
        }
        .padding(.horizontal, 18)
        .padding(.bottom, 16)
        .padding(.top, 16 + TempBubble.tail)
        .frame(width: 344)
        .background {
            // Comet's dark frosted liquid glass: glass rim + blurred solid core + subtle tip light.
            Color.clear
                .glassEffect(.regular.tint(.black.opacity(0.62)), in: shape)
                .overlay {
                    RoundedRectangle(cornerRadius: 24, style: .continuous)
                        .fill(.black.opacity(0.45))
                        .padding(EdgeInsets(top: 12 + TempBubble.tail, leading: 12, bottom: 12, trailing: 12))
                        .blur(radius: 9)
                        .clipShape(shape)
                        .allowsHitTesting(false)
                }
                .overlay {
                    Ellipse()
                        .fill(EllipticalGradient(stops: [
                            .init(color: accent.opacity(0.24), location: 0),
                            .init(color: accent.opacity(0.08), location: 0.55),
                            .init(color: accent.opacity(0), location: 1)
                        ]))
                        .frame(width: 280, height: 140)
                        .position(x: tipX, y: 0)
                        .clipShape(shape)
                        .allowsHitTesting(false)
                }
        }
        .shadow(color: .black.opacity(0.42), radius: 24, y: 12)
        .environment(\.colorScheme, .dark)
    }
}

var lastAC = onAC()
var child: Process?
var lastPct = batteryPercent()

var toldFull = lastAC && batteryPercent() >= 100
var pushLastPct = batteryPercent()   // coding mode's own copies, for the phone pushes
var pushFullSent = batteryPercent() >= 100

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
    } else if !now && lastPct > batteryLowAt() && pct <= batteryLowAt() {
        show("low")
    }
}

// "island comet", run by launchd at login: Comet as our child, so it shares Island's microphone and Accessibility permissions.
if mode == "comet" {
    let comet = Process()
    comet.executableURL = URL(fileURLWithPath: NSHomeDirectory() + "/chaelri.github.io/tools/skydive/comet/comet")
    signal(SIGTERM, SIG_IGN)
    let term = DispatchSource.makeSignalSource(signal: SIGTERM, queue: .global())
    term.setEventHandler { comet.terminate() }
    term.resume()
    guard (try? comet.run()) != nil else { exit(1) }
    comet.waitUntilExit()
    exit(comet.terminationStatus)
}
if mode == "watch" {
    // Started at login, so coding mode comes back without VS Code, and respawns if it exits while ~/bling/coding exists.
    var spawning = false
    func launchCodingIfNeeded() {
        guard !spawning else { return }
        let fm = FileManager.default
        guard fm.fileExists(atPath: NSHomeDirectory() + "/bling/coding") else { return }
        if let old = try? String(contentsOfFile: NSHomeDirectory() + "/bling/coding.pid", encoding: .utf8),
           let pid = pid_t(old.trimmingCharacters(in: .whitespacesAndNewlines)), pid > 0, kill(pid, 0) == 0 {
            return
        }
        spawning = true
        let coding = Process()
        coding.executableURL = URL(fileURLWithPath: Bundle.main.executablePath!)
        coding.arguments = ["coding"]
        coding.terminationHandler = { _ in
            DispatchQueue.main.asyncAfter(deadline: .now() + 2.0) {
                spawning = false
                launchCodingIfNeeded()
            }
        }
        if (try? coding.run()) == nil { spawning = false }
    }
    // Reap orphaned headless Chrome processes (PPID 1 with /tmp/ user-data-dir) so they don't hijack GUI Chrome launches.
    func reapOrphanedHeadlessChrome() {
        DispatchQueue.global(qos: .utility).async {
            let ps = Process()
            ps.executableURL = URL(fileURLWithPath: "/bin/ps")
            ps.arguments = ["-axo", "pid=,ppid=,command="]
            let pipe = Pipe()
            ps.standardOutput = pipe
            ps.standardError = FileHandle.nullDevice
            guard (try? ps.run()) != nil else { return }
            let data = pipe.fileHandleForReading.readDataToEndOfFile()
            ps.waitUntilExit()
            guard let out = String(data: data, encoding: .utf8) else { return }
            for line in out.split(separator: "\n") {
                let parts = line.trimmingCharacters(in: .whitespaces).split(separator: " ", maxSplits: 2, omittingEmptySubsequences: true)
                guard parts.count == 3, let pid = pid_t(parts[0]), let ppid = pid_t(parts[1]), ppid == 1 else { continue }
                let cmd = String(parts[2])
                if cmd.contains("/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"),
                   cmd.contains("--headless"),
                   cmd.contains("--user-data-dir=/tmp/") {
                    kill(pid, SIGKILL)
                }
            }
        }
    }
    launchCodingIfNeeded()
    if !ProcessInfo.processInfo.isLowPowerModeEnabled { reapOrphanedHeadlessChrome() }
    var watchTicks = 0
    let watchdog = DispatchSource.makeTimerSource(queue: .main)
    watchdog.schedule(deadline: .now() + 3.0, repeating: 3.0, leeway: .seconds(1))
    watchdog.setEventHandler {
        launchCodingIfNeeded()
        watchTicks += 1
        if watchTicks % 10 == 0 && !ProcessInfo.processInfo.isLowPowerModeEnabled { reapOrphanedHeadlessChrome() }
    }
    watchdog.resume()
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
    case "refresh": return mac("Glass")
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
        if isBuds { BudsRow(model: model, notch: notch) } else { power }
    }

    var power: some View {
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

// Headphones connected / disconnected: same sideways island as Charging, with its own motion.
// On: the headphones drop in with a blue glow and a ring ripples out, sound waves fill in next to the name.
// Off: the headphones tip over and dim, the waves fade out.
struct BudsRow: View {
    @ObservedObject var model: Model
    let notch: CGSize
    let blue = Color(red: 0.35, green: 0.65, blue: 1.0)

    var body: some View {
        HStack(spacing: 0) {
            HStack(spacing: 8) {
                Image(systemName: "headphones")
                    .font(.system(size: 14, weight: .bold))
                    .foregroundStyle(budsOn ? blue : .white.opacity(model.pop ? 0.45 : 1))
                    .scaleEffect(budsOn && !model.pop ? 0.2 : 1)
                    .offset(y: budsOn && !model.pop ? -10 : 0)
                    .rotationEffect(.degrees(!budsOn && model.pop ? 25 : 0))
                    .shadow(color: blue.opacity(budsOn && model.pop ? 0.9 : 0), radius: 8)
                    .background {
                        if budsOn {
                            Circle().stroke(blue, lineWidth: 1.5)
                                .frame(width: 22, height: 22)
                                .scaleEffect(model.pulse ? 1.8 : 0.8)
                                .opacity(model.pulse ? 0 : 0.8)
                        }
                    }
                Text(budsOn ? "Connected" : "Disconnected")
                    .font(.system(size: 13, weight: .semibold, design: .rounded))
                    .foregroundStyle(.white)
                    .lineLimit(1)
                    .fixedSize()
            }
            .frame(width: 150)
            Spacer().frame(width: notch.width)
            HStack(spacing: 6) {
                Text(budsName)
                    .font(.system(size: 13, weight: .bold, design: .rounded))
                    .foregroundStyle(budsOn ? blue : .white.opacity(0.62))
                    .lineLimit(1)
                ZStack {   // off: the waves drain out and a muted speaker takes their spot (no empty gap)
                    Image(systemName: "wave.3.right", variableValue: budsOn ? (model.pop ? 1 : 0) : (model.pop ? 0 : 1))
                        .opacity(budsOn || !model.pop ? 1 : 0)
                    if !budsOn {
                        Image(systemName: "speaker.slash.fill")
                            .scaleEffect(model.pop ? 1 : 0.2)
                            .opacity(model.pop ? 1 : 0)
                    }
                }
                .font(.system(size: 12, weight: .bold))
                .foregroundStyle(budsOn ? blue : .white.opacity(0.62))
            }
            .frame(width: 150)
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
        let path = repoRootPath + "/claude-usage/vscode/media/" + (codex ? "openai.svg" : "claude.svg")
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
    @Published var fill: CGFloat = isRefresh ? CGFloat(max(0, 100 - refreshWas)) / 100 : isPlug || mode != "unplug" ? 0 : 1
    @Published var pop = false
    @Published var pulse = false
    @Published var zoom = false
    @Published var floating = false   // stacked under another island
}

struct IslandView: View {
    @ObservedObject var model: Model
    let notch: CGSize
    let close: () -> Void

    var accent: Color { isRefresh ? claudeOrange : isLow ? Color(red: 1.0, green: 0.42, blue: 0.36) : Color(red: 0.30, green: 0.87, blue: 0.47) }
    var width: CGFloat { model.open ? (compact ? notch.width + (isBuds ? 300 : 240) : 400) : notch.width }   // buds: room for "Disconnected"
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
                                Image(systemName: isRefresh ? "arrow.clockwise" : isCharged ? "checkmark" : isLow ? "bolt.fill" : "powerplug.fill")
                                    .font(.system(size: 18, weight: .bold))
                                    .foregroundStyle(accent)
                                    .scaleEffect(isCharged && !model.pop ? 0.2 : 1)
                                    .rotationEffect(.degrees(isRefresh && model.pop ? 360 : 0))
                            }
                            .frame(width: 48, height: 48)
                            .background {
                                if isCharged || isRefresh {   // ripples while it is still plugged in
                                    Circle().stroke(accent, lineWidth: 2)
                                        .scaleEffect(model.pulse ? 1.5 : 1)
                                        .opacity(model.pulse ? 0 : 0.8)
                                }
                            }

                            VStack(alignment: .leading, spacing: 4) {
                                Text(isRefresh ? "5-hour limit refreshed" : isCharged ? "Fully charged" : isLow ? "Please charge now" : "Remove the charger")
                                    .font(.system(size: 16, weight: .semibold, design: .rounded))
                                    .foregroundStyle(.white)
                                Text(isRefresh ? refreshSub : isCharged ? "Safe to unplug now" : isLow ? "Battery is running low" : "Charged enough")
                                    .font(.system(size: 13, weight: .medium, design: .rounded))
                                    .foregroundStyle(.white.opacity(0.62))
                            }
                            Spacer(minLength: 8)
                            Text(isRefresh ? "100%" : "\(percent)%")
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
            withAnimation(.easeInOut(duration: isRefresh ? 1.4 : 0.9)) { self.model.fill = isRefresh ? 1 : CGFloat(percent) / 100 }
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
        var left = isReply ? 6.0 : compact ? 2.8 : isRefresh ? 9.0 : 7.0   // only counts down while the pointer is elsewhere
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
let lavender = Color(red: 0.69, green: 0.73, blue: 0.96)

struct Limit: Decodable, Equatable { let kind: String; let label: String; let percent: Double; let resetsAt: Double? }
struct Usage: Decodable, Equatable { let at: Double; let limits: [Limit] }
// The island keeps usage.json fresh by itself, so the numbers move even when VS Code's extension
// is not polling. Shares the file with the extension: whoever sees it stale fetches.
var nextUsageFetch = Date.distantPast
func freshenUsage() {
    let file = blingDir + "/usage.json"
    let age = ((try? FileManager.default.attributesOfItem(atPath: file))?[.modificationDate] as? Date).map { Date().timeIntervalSince($0) }
    // Reads Claude Code's token from the keychain (read-only, never refreshes it). statusline.py also writes usage.json.
    if Date() < nextUsageFetch || (age ?? 999) < 90 { return }
    nextUsageFetch = Date().addingTimeInterval(90)
    DispatchQueue.global(qos: .utility).async {
        let security = Process(), pipe = Pipe()
        security.executableURL = URL(fileURLWithPath: "/usr/bin/security")
        security.arguments = ["find-generic-password", "-s", "Claude Code-credentials", "-w"]
        security.standardOutput = pipe
        guard (try? security.run()) != nil else { return }
        let secret = pipe.fileHandleForReading.readDataToEndOfFile()
        guard let json = (try? JSONSerialization.jsonObject(with: secret)) as? [String: Any],
              let token = (json["claudeAiOauth"] as? [String: Any])?["accessToken"] as? String else { return }
        var request = URLRequest(url: URL(string: "https://api.anthropic.com/api/oauth/usage")!, timeoutInterval: 15)
        request.setValue("Bearer " + token, forHTTPHeaderField: "Authorization")
        request.setValue("oauth-2025-04-20", forHTTPHeaderField: "anthropic-beta")
        URLSession.shared.dataTask(with: request) { data, response, _ in
            guard (response as? HTTPURLResponse)?.statusCode == 200, let data = data,
                  let body = (try? JSONSerialization.jsonObject(with: data)) as? [String: Any],
                  let limits = body["limits"] as? [[String: Any]] else {
                // Rate limit or expired login: wait 5 minutes.
                DispatchQueue.main.async { nextUsageFetch = Date().addingTimeInterval(300) }
                return
            }
            let iso = ISO8601DateFormatter()
            iso.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
            let plain = ISO8601DateFormatter()
            let out: [[String: Any]] = limits.compactMap { limit in
                let model = ((limit["scope"] as? [String: Any])?["model"] as? [String: Any])?["display_name"] as? String ?? ""
                guard !model.lowercased().contains("fable"),
                      let kind = limit["kind"] as? String, let percent = limit["percent"] as? Double else { return nil }
                let label = kind == "session" ? "Session · 5 hr"
                    : kind == "weekly_all" ? "Weekly · all models" : "Weekly · " + (model.isEmpty ? kind : model)
                var row: [String: Any] = ["kind": kind, "label": label, "percent": percent]
                if let text = limit["resets_at"] as? String, let date = iso.date(from: text) ?? plain.date(from: text) {
                    row["resetsAt"] = date.timeIntervalSince1970 * 1000
                }
                return row
            }
            if let encoded = try? JSONSerialization.data(withJSONObject: ["at": Date().timeIntervalSince1970 * 1000, "limits": out]) {
                try? encoded.write(to: URL(fileURLWithPath: file), options: .atomic)
            }
        }.resume()
    }
}

// Google's Antigravity CLI (`agy`): the Gemini side of the island. Gemini CLI no longer works for personal accounts.
enum AgyCLI {
    static let executable = ["/opt/homebrew/bin/agy", "/usr/local/bin/agy", NSHomeDirectory() + "/.local/bin/agy"]
        .first(where: FileManager.default.isExecutableFile(atPath:))
    static let choices = [("gemini-4-hydrogen-medium", "Gemini Hydrogen · Medium"),
                          ("claude-sonnet-5-5-medium", "Claude Sonnet 5.5 · Medium")]
    static let preference = "islandAgyModel"
    static var model: String {
        let saved = UserDefaults.standard.string(forKey: preference)
        return saved.flatMap { id in choices.contains { $0.0 == id } ? id : nil } ?? choices[0].0
    }
    static var modelLabel: String { choices.first { $0.0 == model }?.1 ?? choices[0].1 }
    static var isClaude: Bool { model.hasPrefix("claude") }
    static let tint = Color(red: 0.54, green: 0.71, blue: 1)
    static func process(_ arguments: [String]) -> Process? {
        guard let executable else { return nil }
        let child = Process()
        child.executableURL = URL(fileURLWithPath: executable)
        child.currentDirectoryURL = URL(fileURLWithPath: Folders.repo)
        child.arguments = arguments
        var environment = ProcessInfo.processInfo.environment
        environment["PATH"] = "/opt/homebrew/bin:/usr/local/bin:" + (environment["PATH"] ?? "/usr/bin:/bin")
        child.environment = environment
        return child
    }
    private static let versionLock = NSLock()
    private static var cachedVersion: String?
    private static var loadingVersion = false
    static var version: String {
        versionLock.lock()
        let v = cachedVersion
        let start = !loadingVersion && v == nil
        if start { loadingVersion = true }
        versionLock.unlock()
        if let v { return v }
        if start {
            DispatchQueue.global(qos: .utility).async { _ = fetchVersion() }
        }
        return ""
    }
    static func fetchVersion() -> String {
        var parsed = ""
        defer {
            versionLock.lock()
            cachedVersion = parsed
            loadingVersion = false
            versionLock.unlock()
        }
        guard let child = process(["--version"]) else { return "" }
        let out = Pipe(); child.standardOutput = out; child.standardError = FileHandle.nullDevice
        guard (try? child.run()) != nil else { return "" }
        let timeout = DispatchWorkItem { if child.isRunning { child.terminate() } }
        DispatchQueue.global().asyncAfter(deadline: .now() + 10, execute: timeout)
        let data = out.fileHandleForReading.readDataToEndOfFile()
        child.waitUntilExit(); timeout.cancel()
        parsed = String(decoding: data, as: UTF8.self)
            .split(whereSeparator: { $0 == " " || $0 == "\n" }).first(where: { $0.first?.isNumber == true }).map(String.init) ?? ""
        return parsed
    }
    // `agy usage` prints "<group>\t<window>\t<remaining>%\t<reset time>" lines. Gemini models fill the
    // session/weekly meters; the Claude and GPT group rides along as session2/weekly2.
    static func usage() -> [Limit]? {
        guard let child = process(["usage"]) else { return nil }
        let out = Pipe(); child.standardOutput = out; child.standardError = FileHandle.nullDevice
        guard (try? child.run()) != nil else { return nil }
        let timeout = DispatchWorkItem { if child.isRunning { child.terminate() } }
        DispatchQueue.global().asyncAfter(deadline: .now() + 20, execute: timeout)
        let data = out.fileHandleForReading.readDataToEndOfFile()
        child.waitUntilExit(); timeout.cancel()
        let iso = ISO8601DateFormatter()
        var limits: [Limit] = []
        for line in String(decoding: data, as: UTF8.self).split(separator: "\n") {
            let cols = line.components(separatedBy: "\t")
            guard cols.count >= 3, let remaining = Double(cols[2].replacingOccurrences(of: "%", with: "")) else { continue }
            let gemini = cols[0].hasPrefix("Gemini"), weekly = cols[1].hasPrefix("Weekly")
            let kind = (weekly ? "weekly" : "session") + (gemini ? "" : "2")
            let reset = cols.count > 3 ? iso.date(from: cols[3]).map { $0.timeIntervalSince1970 * 1000 } : nil
            limits.append(Limit(kind: weekly && gemini ? "weekly_all" : kind, label: cols[0] + " " + cols[1],
                                percent: min(100, max(0, 100 - remaining)), resetsAt: reset))
        }
        return limits.isEmpty ? nil : limits
    }
}

// Opens Terminal for the one-time setup: install the CLI if it is missing, then sign in with Google.
func launchAgySetup() {
    let path = NSTemporaryDirectory() + "island-agy-setup.command"
    let script = "#!/bin/zsh\nexport PATH=/opt/homebrew/bin:$PATH\ncommand -v agy >/dev/null || brew install --cask antigravity-cli\nagy login\necho; echo 'Done. You can close this window.'; sleep 4\n"
    try? script.write(toFile: path, atomically: true, encoding: .utf8)
    try? FileManager.default.setAttributes([.posixPermissions: 0o755], ofItemAtPath: path)
    let p = Process()
    p.executableURL = URL(fileURLWithPath: "/usr/bin/open")
    p.arguments = ["-a", "Terminal", path]
    try? p.run()
}

enum CodexCLI {
    static let executable = ["/opt/homebrew/bin/codex", "/usr/local/bin/codex",
                             NSHomeDirectory() + "/.local/bin/codex"]
        .first(where: FileManager.default.isExecutableFile(atPath:))
    static let tint = Color(red: 0.49, green: 0.71, blue: 1)
    static let model = "gpt-6.1-terra"
    static let modelLabel = "GPT-6.1 Terra · Medium"
    // "codex-cli 0.174.0" -> "0.174.0", for the phone's welcome banner.
    private static let versionLock = NSLock()
    private static var cachedVersion: String?
    private static var loadingVersion = false
    static var version: String {
        versionLock.lock()
        let v = cachedVersion
        let start = !loadingVersion && v == nil
        if start { loadingVersion = true }
        versionLock.unlock()
        if let v { return v }
        if start {
            DispatchQueue.global(qos: .utility).async { _ = fetchVersion() }
        }
        return ""
    }
    static func fetchVersion() -> String {
        var parsed = ""
        defer {
            versionLock.lock()
            cachedVersion = parsed
            loadingVersion = false
            versionLock.unlock()
        }
        guard let exe = executable else { return "" }
        let p = Process(), out = Pipe()
        p.executableURL = URL(fileURLWithPath: exe); p.arguments = ["--version"]; p.standardOutput = out; p.standardError = FileHandle.nullDevice
        guard (try? p.run()) != nil else { return "" }
        let timeout = DispatchWorkItem { if p.isRunning { p.terminate() } }
        DispatchQueue.global().asyncAfter(deadline: .now() + 10, execute: timeout)
        let data = out.fileHandleForReading.readDataToEndOfFile()
        p.waitUntilExit(); timeout.cancel()
        parsed = String(decoding: data, as: UTF8.self)
            .split(separator: " ").last.map { $0.trimmingCharacters(in: .whitespacesAndNewlines) } ?? ""
        return parsed
    }
    static let fastPreference = "islandCodexFast"

    struct Window: Decodable {
        let usedPercent: Double
        let windowDurationMins: Int?
        let resetsAt: Double?

        var limit: Limit? {
            guard let minutes = windowDurationMins, minutes > 0 else { return nil }
            let weekly = minutes >= 1440
            return Limit(kind: weekly ? "weekly_all" : "session",
                         label: weekly ? "Weekly Limit" : "\(minutes / 60)h",
                         percent: min(100, max(0, usedPercent)),
                         resetsAt: resetsAt.map { $0 * 1000 })
        }
    }
    struct Windows: Decodable { let primary: Window?; let secondary: Window? }
    struct Result: Decodable { let rateLimits: Windows }
    struct Response: Decodable { let result: Result? }
    struct Initialize: Decodable {
        struct Info: Decodable { let userAgent: String }
        let result: Info?
    }

    static func process(_ arguments: [String]) -> Process? {
        guard let executable else { return nil }
        let child = Process()
        child.executableURL = URL(fileURLWithPath: executable)
        child.currentDirectoryURL = URL(fileURLWithPath: Folders.repo)
        child.arguments = arguments
        var environment = ProcessInfo.processInfo.environment
        environment["PATH"] = "/opt/homebrew/bin:/usr/local/bin:" + (environment["PATH"] ?? "/usr/bin:/bin")
        child.environment = environment
        return child
    }

    static func usage() -> (limits: [Limit], version: String?)? {
        guard let child = process(["app-server"]) else { return nil }
        let input = Pipe(), output = Pipe()
        child.standardInput = input
        child.standardOutput = output
        child.standardError = FileHandle.nullDevice
        // Process can close its pipe handle when the server exits while we are
        // sending. Own a separate descriptor so that race cannot invalidate it.
        let writeFD = dup(input.fileHandleForWriting.fileDescriptor)
        guard writeFD >= 0 else { return nil }
        defer { close(writeFD) }
        guard fcntl(writeFD, F_SETNOSIGPIPE, 1) != -1 else { return nil }
        guard (try? child.run()) != nil else { return nil }
        func send(_ message: String) -> Bool {
            let bytes = Array((message + "\n").utf8)
            return bytes.withUnsafeBytes { buffer in
                var sent = 0
                while sent < buffer.count {
                    let n = Darwin.write(writeFD, buffer.baseAddress!.advanced(by: sent), buffer.count - sent)
                    if n < 0 && errno == EINTR { continue }
                    guard n > 0 else { return false }
                    sent += n
                }
                return true
            }
        }
        let timeout = DispatchWorkItem { if child.isRunning { child.terminate() } }
        DispatchQueue.global().asyncAfter(deadline: .now() + 20, execute: timeout)
        defer {
            timeout.cancel()
            if child.isRunning { child.terminate() }
            child.waitUntilExit()
        }
        guard send(#"{"id":1,"method":"initialize","params":{"clientInfo":{"name":"battery-island","version":"1.0.0"}}}"#) else { return nil }
        var pending = Data()
        var version: String?
        while true {
            let chunk = output.fileHandleForReading.availableData
            if chunk.isEmpty { return nil }
            pending.append(chunk)
            while let newline = pending.firstIndex(of: 10) {
                let line = pending.prefix(upTo: newline)
                pending.removeSubrange(...newline)
                // Initialize returns a different result shape from the limits request.
                struct ID: Decodable { let id: Int }
                guard let id = (try? JSONDecoder().decode(ID.self, from: line))?.id else { continue }
                if id == 1 {
                    let userAgent = (try? JSONDecoder().decode(Initialize.self, from: line))?.result?.userAgent
                    version = userAgent?.split(separator: " ").first?.split(separator: "/").last.map(String.init)
                    guard send(#"{"method":"initialized"}"#),
                          send(#"{"id":2,"method":"account/rateLimits/read"}"#) else { return nil }
                } else if id == 2 {
                    guard let windows = (try? JSONDecoder().decode(Response.self, from: line))?.result?.rateLimits else { return nil }
                    let limits = [windows.primary?.limit, windows.secondary?.limit].compactMap { $0 }
                    return (limits, version)
                }
            }
        }
    }


}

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
struct Live: Decodable, Equatable {
    let id: String; let state: String; let detail: String; let name: String; let folder: String
    let pids: [Int]; let transcript: String; let at: Double
    var shells: Int? = nil   // Bash commands still running under the session
    var jobs: [ShellJob]? = nil   // the same shells, for the expanded list
}
// Claude Code runs each Bash command in a shell that sources its snapshot. Ones older than
// 10s count, so a quick command does not flash a note.
struct ShellProgress: Decodable, Hashable {
    let pct: Double
    let eta: String?
    let label: String?
    let conv: String?
}
struct ShellJob: Decodable, Hashable {
    let cmd: String
    let secs: Int
    var progress: ShellProgress? = nil
}
private func readJobProgress(for rootPid: Int, childrenOf: [Int: [Int]]) -> ShellProgress? {
    let dir = (NSHomeDirectory() as NSString).appendingPathComponent("bling/job-progress")
    var queue = [rootPid]
    var seen: Set<Int> = []
    for _ in 0..<32 {
        guard !queue.isEmpty else { break }
        let pid = queue.removeFirst()
        guard seen.insert(pid).inserted else { continue }
        let path = (dir as NSString).appendingPathComponent("\(pid).json")
        if let data = FileManager.default.contents(atPath: path),
           let p = try? JSONDecoder().decode(ShellProgress.self, from: data) {
            return p
        }
        queue.append(contentsOf: childrenOf[pid] ?? [])
    }
    return nil
}
private func dismissCompletedProgress(ids: [String]) {
    let dir = (NSHomeDirectory() as NSString).appendingPathComponent("bling/job-progress")
    guard let files = try? FileManager.default.contentsOfDirectory(atPath: dir) else { return }
    let idSet = Set(ids.filter { !$0.isEmpty })
    for file in files where file.hasSuffix(".json") {
        let path = (dir as NSString).appendingPathComponent(file)
        guard let data = FileManager.default.contents(atPath: path),
              let p = try? JSONDecoder().decode(ShellProgress.self, from: data),
              p.pct >= 100, let conv = p.conv, idSet.contains(conv) else { continue }
        try? FileManager.default.removeItem(atPath: path)
    }
}
private func shellJobsPayload(_ jobs: [ShellJob]) -> [[String: Any]] {
    jobs.map { j in
        var d: [String: Any] = ["age": shellAge(j.secs), "what": shellSummary(j.cmd), "cmd": j.cmd]
        if let p = j.progress {
            d["pct"] = max(0, min(100, Int(p.pct.rounded())))
            if let eta = p.eta, !eta.isEmpty { d["eta"] = eta }
            if let label = p.label, !label.isEmpty { d["label"] = label }
        }
        return d
    }
}
struct RunningShellsResult {
    var byParent: [Int: [ShellJob]] = [:]
    var byChat: [String: [ShellJob]] = [:]
    var chatShellPids: [String: Set<Int>] = [:]
    var livePids: Set<Int> = []
}
func runningShells(externalByPid: [Int: String] = [:], knownShellPids: [Int: String] = [:]) -> RunningShellsResult {
    let ps = Process(), out = Pipe()
    ps.executableURL = URL(fileURLWithPath: "/bin/ps")
    ps.arguments = ["-Ao", "pid=,ppid=,etime=,command="]
    ps.standardOutput = out
    guard (try? ps.run()) != nil else { return RunningShellsResult() }
    struct Row { let pid: Int; let ppid: Int; let etime: String; let cmd: String }
    var rows: [Row] = []
    var parentOf: [Int: Int] = [:]
    var childrenOf: [Int: [Int]] = [:]
    var livePids: Set<Int> = []
    for line in String(decoding: out.fileHandleForReading.readDataToEndOfFile(), as: UTF8.self).split(separator: "\n") {
        let parts = line.split(separator: " ", maxSplits: 3, omittingEmptySubsequences: true)
        guard parts.count == 4, let pid = Int(parts[0]), let ppid = Int(parts[1]) else { continue }
        rows.append(Row(pid: pid, ppid: ppid, etime: String(parts[2]), cmd: String(parts[3])))
        parentOf[pid] = ppid
        childrenOf[ppid, default: []].append(pid)
        livePids.insert(pid)
    }
    func externalChat(for pid: Int) -> String? {
        if let known = knownShellPids[pid] { return known }
        var cur = parentOf[pid]
        for _ in 0..<16 {
            guard let p = cur, p > 1 else { break }
            if let chatId = externalByPid[p] { return chatId }
            cur = parentOf[p]
        }
        return nil
    }
    var result = RunningShellsResult(livePids: livePids)
    let shellPrefixes = [
        "zsh -c ", "/bin/zsh -c ", "zsh -lc ", "/bin/zsh -lc ", "zsh -l -c ", "/bin/zsh -l -c ",
        "bash -c ", "/bin/bash -c ", "bash -lc ", "/bin/bash -lc ", "bash -l -c ", "/bin/bash -l -c ",
        "sh -c ", "/bin/sh -c ", "sh -lc ", "/bin/sh -lc "
    ]
    for row in rows {
        let isClaude = row.cmd.contains("/.claude/shell-snapshots/")
        var cmd = row.cmd
        var chatId: String? = nil
        if isClaude {
            if let a = cmd.range(of: "eval '"), let b = cmd.range(of: "' < /dev/null", options: .backwards), a.upperBound <= b.lowerBound {
                cmd = String(cmd[a.upperBound..<b.lowerBound]).replacingOccurrences(of: "'\"'\"'", with: "'")
            }
        } else if let extId = externalChat(for: row.pid) {
            if let prefix = shellPrefixes.first(where: { cmd.hasPrefix($0) }) {
                cmd = String(cmd.dropFirst(prefix.count))
            } else if knownShellPids[row.pid] == nil {
                continue
            }
            chatId = extId
            result.chatShellPids[extId, default: []].insert(row.pid)
        } else {
            continue
        }
        guard !row.etime.hasPrefix("00:0") else { continue }
        // etime is [[dd-]hh:]mm:ss
        let dayed = row.etime.split(separator: "-"), days = dayed.count == 2 ? Int(dayed[0]) ?? 0 : 0
        let secs = days * 86400 + (dayed.last ?? "").split(separator: ":").reduce(0) { $0 * 60 + (Int($1) ?? 0) }
        let job = ShellJob(cmd: cmd, secs: secs, progress: readJobProgress(for: row.pid, childrenOf: childrenOf))
        if isClaude {
            result.byParent[row.ppid, default: []].append(job)
        } else if let chatId {
            result.byChat[chatId, default: []].append(job)
        }
    }
    // Also attach live job-progress/<pid>.json entries tagged with `conv` (survives print-mode CLI turn exits)
    let progDir = (NSHomeDirectory() as NSString).appendingPathComponent("bling/job-progress")
    if let files = try? FileManager.default.contentsOfDirectory(atPath: progDir) {
        let rowByPid = Dictionary(uniqueKeysWithValues: rows.map { ($0.pid, $0) })
        for file in files where file.hasSuffix(".json") {
            let stem = String(file.dropLast(5))
            guard let pid = Int(stem) else { continue }
            let path = (progDir as NSString).appendingPathComponent(file)
            guard let data = FileManager.default.contents(atPath: path),
                  let p = try? JSONDecoder().decode(ShellProgress.self, from: data),
                  let conv = p.conv, !conv.isEmpty else { continue }
            if livePids.contains(pid), let row = rowByPid[pid] {
                if result.chatShellPids[conv]?.contains(pid) == true { continue }
                var cur = parentOf[pid], alreadyTracked = false
                for _ in 0..<16 {
                    guard let anc = cur, anc > 1 else { break }
                    if result.chatShellPids[conv]?.contains(anc) == true { alreadyTracked = true; break }
                    cur = parentOf[anc]
                }
                if alreadyTracked { continue }
                let dayed = row.etime.split(separator: "-"), days = dayed.count == 2 ? Int(dayed[0]) ?? 0 : 0
                let secs = days * 86400 + (dayed.last ?? "").split(separator: ":").reduce(0) { $0 * 60 + (Int($1) ?? 0) }
                result.chatShellPids[conv, default: []].insert(pid)
                result.byChat[conv, default: []].append(ShellJob(cmd: row.cmd, secs: secs, progress: p))
            } else if p.pct >= 100 {
                // Keep completed (100%) jobs visible until dismissed with ×
                result.byChat[conv, default: []].append(ShellJob(cmd: p.label ?? "Done", secs: 0, progress: p))
            }
        }
    }
    return result
}
// One plain line for what a background shell is doing, from its command (Claude Code does not save the description).
func shellSummary(_ cmd: String) -> String {
    let low = cmd.lowercased()
    let looping = (low.contains("for ") || low.contains("while ") || low.contains("until ")) && low.contains("sleep")
    // What the job is, wherever it sits in the command (loops and pipes included).
    let known: [([String], String)] = [
        (["gh run watch", "gh run list", "gh run view"], "the GitHub deploy"),
        (["gh pr checks"], "the PR checks"),
        (["tlw/serve.py"], "a tlw page for your submit"),
        (["http.server"], "a local web server"),
        (["build.sh", "swiftc", "xcodebuild"], "a build"),
        (["ffmpeg"], "a video render"),
        (["merge-upload"], "the YouTube merge and upload"),
        (["sf project deploy"], "a Salesforce deploy"),
        (["sf agent"], "an Agentforce command"),
        (["npm run dev", "vite", "next dev", "expo start"], "a dev server"),
        (["npm install", "npm ci", "pip install", "brew install"], "package installs"),
        (["pytest", "npm test", "jest"], "the tests"),
        (["yt-dlp", "curl -o", "wget "], "a download"),
        (["firebase deploy"], "a Firebase deploy"),
        (["gcloud run deploy"], "a Cloud Run deploy"),
        (["whisper"], "a transcription"),
    ]
    if let hit = known.first(where: { $0.0.contains(where: low.contains) })?.1 {
        if looping { return "Checking " + hit + " every few seconds" }
        switch hit {
        case "the GitHub deploy": return "Watching the GitHub deploy"
        case "a tlw page for your submit": return "Serving a tlw page, waiting for your submit"
        case "a local web server", "a dev server": return "Running " + hit
        case "package installs": return "Installing packages"
        case "the tests": return "Running the tests"
        default: return hit.prefix(1).uppercased() + hit.dropFirst()
        }
    }
    // Unknown: name the first real program, skipping shell plumbing.
    let plumbing: Set<String> = ["cd", "export", "sleep", "for", "while", "until", "do", "done", "if", "then", "else", "fi", "echo", "case", "esac", "set", "source", "time", "nohup", "env"]
    let words = cmd.components(separatedBy: CharacterSet(charactersIn: " ;&|\n()")).filter { !$0.isEmpty }
    let program = words.first { w in !plumbing.contains(w) && !w.contains("=") && !w.hasPrefix("-") && !w.hasPrefix("$") && !w.hasPrefix("~") && !w.hasPrefix("/") && !w.hasPrefix(".") }
    guard let program else { return looping ? "Waiting in a loop" : "Waiting" }
    return (looping ? "Repeating " : "Running ") + program
}
func shellAge(_ s: Int) -> String { s >= 3600 ? "\(s / 3600)h \(s % 3600 / 60)m" : s >= 60 ? "\(s / 60)m \(String(format: "%02d", s % 60))s" : "\(s)s" }
func shellNote(_ count: Int) -> String { count == 1 ? "1 shell" : "\(count) shells" }
struct Chip: Identifiable {
    let id: String; let name: String; let status: String; let color: Color
    let busy: Bool
    let reply: Reply?   // set once the turn is over
    let live: Live?
}

struct Message: Identifiable, Equatable, Codable {
    enum Kind: String, Codable { case me, read, claude, tool, result, queued, done, ended, failed }
    let id: String; let kind: Kind; var text: String
    var images: [String] = []   // files behind its [Image #n] tags, in order
    var input = ""              // a tool's own words (the command, path, pattern, skill), for the phone's "└" line
}
struct Viewing: Codable { let id: String; let name: String; let folder: String; var pids: [Int]; let transcript: String; var codex = false }

// The terminal's closing line. Its verb is not saved, so each turn gets one from its id.
func turnLine(_ id: String, ms: Double, at date: Date?) -> String {
    let verbs = ["Churned", "Baked", "Brewed", "Cooked", "Crunched", "Sautéed", "Worked", "Cogitated"]
    let s = max(0, Int(ms / 1000))
    var line = verbs[id.unicodeScalars.reduce(0) { $0 + Int($1.value) } % verbs.count]
        + " for " + (s < 60 ? "\(s)s" : "\(s / 60)m \(s % 60)s")
    if let date {
        let f = DateFormatter()
        f.locale = Locale(identifier: "en_US_POSIX")
        f.dateFormat = "h:mm a"
        line += " · done " + f.string(from: date)
    }
    return line
}
func turnLine(_ id: String, _ ms: Double, _ stamp: String) -> String {
    let iso = ISO8601DateFormatter()
    iso.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
    return turnLine(id, ms: ms, at: iso.date(from: stamp))
}
// When the turn in progress began, and the tokens Claude has written in it.
func turnSoFar(_ path: String) -> (start: Double?, tokens: Int) {
    guard let file = FileHandle(forReadingAtPath: path) else { return (nil, 0) }
    defer { try? file.close() }
    let end = (try? file.seekToEnd()) ?? 0
    try? file.seek(toOffset: end > 600_000 ? end - 600_000 : 0)
    let iso = ISO8601DateFormatter()
    iso.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
    var tokens: [String: Int] = [:]   // a reply is written over several lines, each with its total
    for line in String(decoding: (try? file.readToEnd()) ?? Data(), as: UTF8.self).split(separator: "\n").reversed() {
        guard line.contains("\"output_tokens\"") || line.contains("\"promptId\""),
              let row = try? JSONSerialization.jsonObject(with: Data(line.utf8)) as? [String: Any],
              row["isSidechain"] as? Bool != true, let message = row["message"] as? [String: Any] else { continue }
        if row["type"] as? String == "assistant", let id = message["id"] as? String,
           let n = (message["usage"] as? [String: Any])?["output_tokens"] as? Int {
            tokens[id] = max(tokens[id] ?? 0, n)
        } else if row["type"] as? String == "user", row["isMeta"] as? Bool != true,
                  !((message["content"] as? [[String: Any]])?.contains { $0["type"] as? String == "tool_result" } ?? false) {
            return ((row["timestamp"] as? String).flatMap { iso.date(from: $0)?.timeIntervalSince1970 }, tokens.values.reduce(0, +))
        }
    }
    return (nil, tokens.values.reduce(0, +))
}
// The conversation's size so far: everything the last reply read, plus what it wrote. Cached until the file grows.
var contextCache: [String: (size: UInt64, tokens: Int)] = [:]
func contextTokens(_ path: String) -> Int {
    guard !path.isEmpty, let file = FileHandle(forReadingAtPath: path) else { return 0 }
    defer { try? file.close() }
    let end = (try? file.seekToEnd()) ?? 0
    if let hit = contextCache[path], hit.size == end { return hit.tokens }
    try? file.seek(toOffset: end > 300_000 ? end - 300_000 : 0)
    var total = 0
    for line in String(decoding: (try? file.readToEnd()) ?? Data(), as: UTF8.self).split(separator: "\n").reversed() {
        guard line.contains("\"output_tokens\""),
              let row = try? JSONSerialization.jsonObject(with: Data(line.utf8)) as? [String: Any],
              row["isSidechain"] as? Bool != true, row["type"] as? String == "assistant",
              let u = (row["message"] as? [String: Any])?["usage"] as? [String: Any] else { continue }
        total = ["input_tokens", "cache_read_input_tokens", "cache_creation_input_tokens", "output_tokens"].reduce(0) { $0 + (u[$1] as? Int ?? 0) }
        break
    }
    contextCache[path] = (end, total)
    return total
}
// A tlw page that is up right now, as a home Wi-Fi link the phone can open (tools/tlw/serve.py writes it).
// Only for the chat whose process started the server (its pids are among the page's owners).
func tlwLink(for pids: [Int], conv: String? = nil) -> String? { tlwPage(for: pids, conv: conv)?.url }
// A chat's pids plus the island's own headless process for it, which the session list can miss
// (that hid the tlw Open bar for chats started from the island).
func tlwPids(_ id: String, _ pids: [Int]) -> [Int] { pids + (Headless.shared.pid(of: id).map { [$0] } ?? []) }
struct TlwItem: Identifiable {
    let id: String
    let url: String
    let title: String
    let keep: Bool
    let pid: Int
    let at: Int
}

func tlwPages(for pids: [Int], conv: String? = nil) -> [TlwItem] {
    let dir = blingDir + "/tlw-live"
    var items: [TlwItem] = []
    let fm = FileManager.default
    func parse(_ path: String, pruneDead: Bool) -> TlwItem? {
        guard let data = fm.contents(atPath: path),
              let live = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
              let url = live["url"] as? String, let pid = live["pid"] as? Int else { return nil }
        guard kill(pid_t(pid), 0) == 0 else {
            if pruneDead { try? fm.removeItem(atPath: path) }
            return nil
        }
        let owners = live["owners"] as? [Int] ?? []
        guard !Set(owners).isDisjoint(with: pids) || (conv != nil && (live["conv"] as? String) == conv) else { return nil }
        let title = (live["title"] as? String).flatMap { $0.isEmpty ? nil : $0 } ?? (live["name"] as? String) ?? "Options page"
        let keep = live["keep"] as? Bool ?? false
        let at = live["at"] as? Int ?? 0
        return TlwItem(id: "\(pid)-\(url)", url: url, title: title, keep: keep, pid: pid, at: at)
    }
    if let files = try? fm.contentsOfDirectory(atPath: dir) {
        for f in files where f.hasSuffix(".json") {
            if let item = parse(dir + "/" + f, pruneDead: true) { items.append(item) }
        }
    }
    if items.isEmpty, let item = parse(blingDir + "/tlw-live.json", pruneDead: false) {
        items.append(item)
    }
    return items.sorted { a, b in
        if a.keep != b.keep { return !a.keep }
        return a.at > b.at
    }
}

// The same page with its name (the page's <title>, else its folder) for the bar.
func tlwPage(for pids: [Int], conv: String? = nil) -> (url: String, title: String)? {
    guard let first = tlwPages(for: pids, conv: conv).first else { return nil }
    return (first.url, first.title)
}
// "(18s · ↓ 1.7k tokens · thinking)"
func workingNote(_ seconds: Int, _ tokens: Int, _ detail: String) -> String {
    var parts = [seconds < 60 ? "\(seconds)s" : "\(seconds / 60)m \(seconds % 60)s"]
    if tokens > 0 { parts.append("↓ " + (tokens < 1000 ? "\(tokens)" : String(format: "%.1fk", Double(tokens) / 1000)) + " tokens") }
    parts.append(detail.prefix(1).lowercased() + detail.dropFirst())
    return "(" + parts.joined(separator: " · ") + ")"
}
// The terminal's font.
/// Odometer text: each character that changes rolls up, the rest stay put.
struct RollingText: View {
    let text: String
    var body: some View {
        let chars = Array(text)
        HStack(spacing: 0) {
            ForEach(Array(chars.enumerated()), id: \.offset) { _, ch in
                Text(String(ch)).id(ch)
                    .transition(.asymmetric(
                        insertion: .move(edge: .bottom).combined(with: .opacity),
                        removal: .move(edge: .top).combined(with: .opacity)))
                    .frame(height: 15).clipped()
                    .animation(.timingCurve(0.7, 0, 0.2, 1, duration: 0.5), value: ch)
            }
        }
        .font(term(11)).foregroundStyle(.white.opacity(0.5)).lineLimit(1).fixedSize()
    }
}

func term(_ size: CGFloat) -> Font { .custom("Menlo", size: size) }

// The pictures in a message, written out once so they can be opened again.
func saved(_ blocks: [[String: Any]], _ id: String) -> [String] {
    let folder = blingDir + "/pastes/seen"
    return blocks.filter { $0["type"] as? String == "image" }.enumerated().compactMap { n, block in
        let path = folder + "/\(id)-\(n).png"
        if FileManager.default.fileExists(atPath: path) { return path }
        guard let coded = (block["source"] as? [String: Any])?["data"] as? String, let data = Data(base64Encoded: coded) else { return nil }
        try? FileManager.default.createDirectory(atPath: folder, withIntermediateDirectories: true)
        return (try? data.write(to: URL(fileURLWithPath: path))) != nil ? path : nil
    }
}

// The island is never the active app, and macOS ignores cursor changes from the background
// unless the window server is told otherwise.
@_silgen_name("_CGSDefaultConnection") func defaultConnection() -> Int32
@_silgen_name("CGSSetConnectionProperty") @discardableResult
func setConnectionProperty(_ cid: Int32, _ target: Int32, _ key: CFString, _ value: CFTypeRef) -> Int32

// [Image #n] wraps as one word: a hard space inside it, and a break allowed just before it.
func unbroken(_ text: String) -> String {
    text.replacingOccurrences(of: "\\[Image #(\\d+)\\]", with: "\u{200B}[Image\u{00A0}#$1]", options: .regularExpression)
}

// Is this point (in a Menlo 12 text laid out this wide) on one of the first `count` image tags?
func onImageTag(_ text: String, _ count: Int, _ width: CGFloat, _ point: CGPoint) -> Bool {
    let storage = NSTextStorage(string: unbroken(text), attributes: [.font: NSFont(name: "Menlo", size: 12)!])
    let layout = NSLayoutManager(), box = NSTextContainer(size: CGSize(width: width + 0.5, height: 100_000))
    box.lineFragmentPadding = 0
    layout.addTextContainer(box); storage.addLayoutManager(layout)
    let tags = (try? NSRegularExpression(pattern: "\\[Image\\s#\\d+\\]"))?.matches(in: storage.string, range: NSRange(location: 0, length: storage.length)) ?? []
    return tags.prefix(count).contains { tag in
        var hit = false
        let glyphs = layout.glyphRange(forCharacterRange: tag.range, actualCharacterRange: nil)
        layout.enumerateEnclosingRects(forGlyphRange: glyphs, withinSelectedGlyphRange: NSRange(location: NSNotFound, length: 0), in: box) { rect, _ in
            if rect.contains(point) { hit = true }
        }
        return hit
    }
}

// The hand cursor while the pointer is on an image tag.
struct TagCursor: ViewModifier {
    let text: String, count: Int
    private var width = State<CGFloat>(initialValue: 0)   // @State's macro isn't in the command line tools
    func body(content: Content) -> some View {
        content
            .background(GeometryReader { box in
                Color.clear.onAppear { width.wrappedValue = box.size.width }.onChange(of: box.size.width) { width.wrappedValue = box.size.width }
            })
            .onContinuousHover { phase in
                if case .active(let point) = phase, count > 0, onImageTag(text, count, width.wrappedValue, point) { NSCursor.pointingHand.set() }
                else { NSCursor.arrow.set() }
            }
    }
}

// Your message with each [Image #n] tag turned into a link to its picture.
func tagged(_ message: Message, accent: Color) -> AttributedString {
    var out = styled(unbroken(displayBtw(message.text)), accent: accent), from = out.startIndex
    if let btw = out.range(of: "^/btw(?=\\s|$)", options: [.regularExpression, .caseInsensitive]) {
        out[btw].foregroundColor = claudeOrange
    }
    for i in message.images.indices {
        guard let tag = out[from...].range(of: "\\[Image\\s#\\d+\\]", options: .regularExpression) else { break }
        out[tag].link = URL(string: "island-image:\(i)")
        out[tag].underlineStyle = .single
        out[tag].foregroundColor = accent
        from = tag.upperBound
    }
    return out
}

// A long paste is saved wrapped in <pasted_content> tags; show and compare what was typed.
func unpasted(_ text: String) -> String {
    text.replacingOccurrences(of: "</?pasted_content[^>]*>", with: "", options: .regularExpression)
}

// Says what a call is for. Browser and connector calls carry no description of their own.
func purpose(_ name: String, _ input: [String: Any]) -> String {
    if let said = ["action_summary", "description", "file_path", "command", "pattern", "query", "skill"].lazy.compactMap({ input[$0] as? String }).first(where: { !$0.isEmpty }) { return said }
    if let url = input["url"] as? String { return "Opening " + (URL(string: url)?.host ?? url) }
    switch (name.components(separatedBy: "__").last ?? name, input["action"] as? String) {
    case (_, "screenshot"), (_, "zoom"): return "Looking at the page"
    case (_, "wait"): return "Waiting for the page to load"
    case (_, "scroll"), (_, "scroll_to"): return "Scrolling the page"
    case ("get_page_text", _), ("read_page", _): return "Reading the page"
    case ("get_thread", _), ("get_message", _): return "Reading an email"
    case ("tabs_context_mcp", _), ("tabs_create_mcp", _): return "Getting a browser tab ready"
    default: return "Using " + (name.components(separatedBy: "__").last ?? name).replacingOccurrences(of: "_", with: " ")
    }
}

// A transcript as the terminal shows it: prompts, Claude's text, tool calls and the start of their output.
func history(_ path: String) -> [Message] {
    guard let file = FileHandle(forReadingAtPath: path) else { return [] }
    defer { try? file.close() }
    let end = (try? file.seekToEnd()) ?? 0
    try? file.seek(toOffset: end > 12_000_000 ? end - 12_000_000 : 0)
    var out: [Message] = []
    var queue: [String] = []   // typed while Claude was busy, not taken yet
    // Sessions started from the island (sdk-cli) get no turn_duration row, so the closing line is worked out here:
    // from the prompt to Claude's end_turn. A real turn_duration row (terminal sessions) replaces it.
    let stampParser = ISO8601DateFormatter()
    stampParser.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
    var turnStart: Date? = nil
    var pendingTurn: (id: String, ms: Double, stamp: String)? = nil
    func flushTurn() { if let p = pendingTurn { pendingTurn = nil; add(p.id, .done, turnLine(p.id, p.ms, p.stamp)) } }
    func add(_ id: String, _ kind: Message.Kind, _ raw: String, _ images: [String] = []) {
        let text = typedPlan(typedOpus(unpasted(raw).trimmingCharacters(in: .whitespacesAndNewlines)))
        if text.isEmpty { return }
        // A background job that ended: the terminal's green (or red) dot line.
        if text.hasPrefix("<task-notification>") {
            func tag(_ name: String) -> String? {
                guard let a = text.range(of: "<\(name)>"), let b = text.range(of: "</\(name)>", range: a.upperBound..<text.endIndex) else { return nil }
                return String(text[a.upperBound..<b.lowerBound])
            }
            // A tlw submit arrives this way too, but it is something the user said: show it as theirs.
            if tag("summary")?.contains("tools/tlw/serve.py") == true, let path = tag("output-file"),
               let line = (try? String(contentsOfFile: path, encoding: .utf8))?.components(separatedBy: "\n").last(where: { $0.hasPrefix("ANSWER ") }),
               let answer = try? JSONSerialization.jsonObject(with: Data(line.dropFirst(7).utf8)) as? [String: Any] {
                let picked = (answer["picked"] as? [[String: Any]] ?? []).compactMap { $0["label"] as? String }.joined(separator: ", ")
                let said = [picked.isEmpty ? "" : "Picked " + picked, answer["comment"] as? String ?? ""].filter { !$0.isEmpty }
                out.append(Message(id: id, kind: .me, text: said.joined(separator: "\n")))
                return
            }
            if let summary = tag("summary") { out.append(Message(id: id, kind: tag("status") == "completed" ? .ended : .failed, text: summary)) }
            return
        }
        if (kind == .me || kind == .read) && (text.hasPrefix("<") || text.hasPrefix("[Request interrupted") || text.hasPrefix("Base directory for this skill")) { return }
        out.append(Message(id: id, kind: kind, text: String(text.prefix(20_000)), images: images))
    }
    func firstLines(_ text: String) -> String {
        let lines = text.split(separator: "\n", omittingEmptySubsequences: true)
        let shown = lines.prefix(4).map { String($0.prefix(160)) }.joined(separator: "\n")
        return lines.count > 4 ? shown + "\n… \(lines.count - 4) more lines" : shown
    }
    for line in String(decoding: (try? file.readToEnd()) ?? Data(), as: UTF8.self).split(separator: "\n") {
        if line.contains("\"queue-operation\""),
           let row = try? JSONSerialization.jsonObject(with: Data(line.utf8)) as? [String: Any],
           row["type"] as? String == "queue-operation" {
            let content = row["content"] as? String
            switch row["operation"] as? String {
            case "enqueue": queue.append(content ?? "")
            case "popAll": queue = []
            default:   // dequeue takes the oldest, remove names the one it takes
                if let i = content.flatMap({ queue.firstIndex(of: $0) }) ?? (queue.isEmpty ? nil : 0) { queue.remove(at: i) }
            }
            continue
        }
        guard let row = try? JSONSerialization.jsonObject(with: Data(line.utf8)) as? [String: Any],
              let type = row["type"] as? String, let uuid = row["uuid"] as? String else { continue }
        // Pictures sent with /opus or /plan are logged on the hidden row that follows it.
        if type == "user", row["isMeta"] as? Bool == true, let said = out.last, said.kind == .me, said.id == row["parentUuid"] as? String,
           hasOpusPrefix(said.text) || hasPlanPrefix(said.text), let blocks = (row["message"] as? [String: Any])?["content"] as? [[String: Any]] {
            out[out.count - 1] = Message(id: said.id, kind: .me, text: said.text, images: saved(blocks, said.id))
        }
        guard row["isMeta"] as? Bool != true, row["isSidechain"] as? Bool != true, row["isCompactSummary"] as? Bool != true else { continue }
        if type == "attachment", let extra = row["attachment"] as? [String: Any], extra["type"] as? String == "queued_command" {
            // Typed while Claude was working; with a pasted image the prompt is a list of blocks.
            let blocks = extra["prompt"] as? [[String: Any]] ?? []
            add(uuid, .read, extra["prompt"] as? String ?? blocks.compactMap { $0["text"] as? String }.joined(separator: "\n"), saved(blocks, uuid))
            continue
        }
        if type == "system", row["subtype"] as? String == "turn_duration" {
            pendingTurn = nil
            add(uuid, .done, turnLine(uuid, row["durationMs"] as? Double ?? 0, row["timestamp"] as? String ?? ""))
            continue
        }
        guard type == "user" || type == "assistant", let content = (row["message"] as? [String: Any])?["content"] else { continue }
        let stamp = row["timestamp"] as? String ?? ""
        if type == "user" {
            let blocks = content as? [[String: Any]] ?? []
            let said = content as? String ?? blocks.first(where: { $0["type"] as? String == "text" })?["text"] as? String
            if !blocks.contains(where: { $0["type"] as? String == "tool_result" }),
               said != nil || blocks.contains(where: { $0["type"] as? String == "image" }),
               said?.hasPrefix("Base directory for this skill") != true {
                flushTurn()
                turnStart = stampParser.date(from: stamp)
            }
        } else if (row["message"] as? [String: Any])?["stop_reason"] as? String == "end_turn",
                  let start = turnStart, let at = stampParser.date(from: stamp) {
            pendingTurn = (uuid + "-turn", at.timeIntervalSince(start) * 1000, stamp)
        }
        if let text = content as? String { add(uuid, type == "user" ? .me : .claude, text); continue }
        let blocks = (content as? [[String: Any]]) ?? []
        // A photo sent on its own (no words) still shows as the user's message.
        if type == "user", blocks.contains(where: { $0["type"] as? String == "image" }), !blocks.contains(where: { $0["type"] as? String == "text" }) {
            add(uuid, .me, "Photo", saved(blocks, uuid))
        }
        for (i, block) in blocks.enumerated() {
            let id = "\(uuid)-\(i)"
            switch block["type"] as? String {
            case "text":
                add(id, type == "user" ? .me : .claude, block["text"] as? String ?? "",
                    type == "user" ? saved(content as? [[String: Any]] ?? [], uuid) : [])
            case "tool_use":
                let input = block["input"] as? [String: Any] ?? [:]
                let what = purpose(block["name"] as? String ?? "Tool", input)
                add(id, .tool, (block["name"] as? String ?? "Tool").components(separatedBy: "__").last! + "  " + String(what.prefix(120)))
                if out.last?.id == id, let own = ["command", "skill", "file_path", "pattern", "query", "url", "prompt"].lazy.compactMap({ input[$0] as? String }).first(where: { !$0.isEmpty }) {
                    out[out.count - 1].input = String(own.prefix(600))
                }
            case "tool_result":
                let parts = block["content"] as? [[String: Any]] ?? []
                let result = block["content"] as? String ?? parts.compactMap { $0["text"] as? String }.joined(separator: "\n")
                add(id, .result, firstLines(result))
                // An answer submitted on a tlw page is the user talking, just from outside the chat.
                if let answer = (try? JSONSerialization.jsonObject(with: Data(result.utf8))) as? [String: Any],
                   let picked = answer["picked"] as? [String], let comment = answer["comment"] as? String, answer["at"] != nil {
                    let said = (picked.isEmpty ? [] : ["Picked " + picked.joined(separator: ", ")]) + (comment.isEmpty ? [] : [comment])
                    add(id + "-tlw", .me, said.joined(separator: "\n"))
                }
            default: break
            }
        }
    }
    flushTurn()
    let waiting = queue.map { unpasted($0).trimmingCharacters(in: .whitespacesAndNewlines) }.filter { !$0.isEmpty && !$0.hasPrefix("<") }
    return Array(out.suffix(500)) + waiting.enumerated().map { Message(id: "queued-\($0.offset)", kind: .queued, text: $0.element) }
}

func pushLog(_ s: String) {
    let line = "\(Date()) \(s)\n"
    if let h = FileHandle(forWritingAtPath: "/tmp/island-push.log") { h.seekToEndOfFile(); h.write(Data(line.utf8)); h.closeFile() }
    else { try? line.write(toFile: "/tmp/island-push.log", atomically: true, encoding: .utf8) }
}

// A system sound as AAC for the phone (Safari can't play .caf/.aiff), converted once and kept in ~/bling.
func phoneSound(_ name: String, _ source: String) -> Data? {
    let out = blingDir + "/remote-sounds/\(name).m4a"
    if let data = FileManager.default.contents(atPath: out) { return data }
    try? FileManager.default.createDirectory(atPath: blingDir + "/remote-sounds", withIntermediateDirectories: true)
    let p = Process()
    p.executableURL = URL(fileURLWithPath: "/usr/bin/afconvert")
    p.arguments = ["-f", "m4af", "-d", "aac", source, out]
    try? p.run(); p.waitUntilExit()
    return FileManager.default.contents(atPath: out)
}

// What the phone gets of each message: whole replies, newest first. One box in the relay holds 2.5 MB, so past the budget only old, very long ones are shortened.
func phoneTexts(_ messages: [Message]) -> [String] {
    var left = 900_000
    return Array(messages.reversed().map { m -> String in
        let text = String(m.text.prefix(left > 0 ? 20_000 : 4000))
        left -= text.utf8.count
        return text
    }.reversed())
}

// Claude's text split into paragraphs, tables, fenced code and quotes (drafts to send).
enum Piece { case text(String), table([[String]]), code(String), quote(String), rule }
func pieces(_ text: String) -> [Piece] {
    var out: [Piece] = [], plain: [String] = [], table: [[String]] = [], code: [String]? = nil, quote: [String] = []
    func flushQuote() {
        let joined = quote.joined(separator: "\n").trimmingCharacters(in: .newlines)
        if !joined.isEmpty { out.append(.quote(joined)) }
        quote = []
    }
    func flushPlain() {
        let joined = plain.joined(separator: "\n").trimmingCharacters(in: .newlines)
        if !joined.isEmpty { out.append(.text(joined)) }
        plain = []
    }
    func flushTable() { if !table.isEmpty { out.append(.table(table)); table = [] } }
    for line in text.components(separatedBy: "\n") {
        let t = line.trimmingCharacters(in: .whitespaces)
        if code == nil && t.hasPrefix(">") {
            flushPlain(); flushTable()
            quote.append(String(t.dropFirst(t.hasPrefix("> ") ? 2 : 1)))
            continue
        }
        flushQuote()
        if t.hasPrefix("```") {
            if let open = code { out.append(.code(open.joined(separator: "\n"))); code = nil }
            else { flushPlain(); flushTable(); code = [] }
        } else if code != nil {
            code!.append(line)
        } else if t.count >= 3 && Set(t).count == 1 && (t.first == "-" || t.first == "*" || t.first == "_") {
            flushPlain(); flushTable()
            out.append(.rule)
        } else if t.hasPrefix("|") && t.hasSuffix("|") && t.count > 1 {
            flushPlain()
            let cells = t.dropFirst().dropLast().replacingOccurrences(of: "\\|", with: "\u{1}").components(separatedBy: "|")
                .map { $0.replacingOccurrences(of: "\u{1}", with: "|").trimmingCharacters(in: .whitespaces) }
            if !cells.allSatisfy({ !$0.isEmpty && $0.allSatisfy { "-: ".contains($0) } }) { table.append(cells) }
        } else {
            flushTable()
            plain.append(t.hasPrefix("#") ? "**" + t.drop { $0 == "#" || $0 == " " } + "**" : line)
        }
    }
    if let open = code { out.append(.code(open.joined(separator: "\n"))) }
    flushPlain(); flushTable(); flushQuote()
    return out
}

// A table column's share of the width follows its longest cell, within limits.
func columnWeights(_ rows: [[String]]) -> [CGFloat] {
    (0..<(rows.map(\.count).max() ?? 0)).map { c in
        CGFloat(min(max(rows.map { c < $0.count ? $0[c].count : 0 }.max() ?? 1, 8), 48))
    }
}

// One table row. Widths are fixed before measuring, so the height reported is the height drawn.
// (SwiftUI's Grid got wrapped text wrong: blank gaps in rows and the next message drawn over it.)
struct Columns: Layout {
    let weights: [CGFloat]
    var gap: CGFloat = 16
    private func widths(_ total: CGFloat, _ n: Int) -> [CGFloat] {
        let used = (0..<n).map { $0 < weights.count ? weights[$0] : 8 }
        let free = max(total - gap * CGFloat(max(n - 1, 0)), 0), sum = max(used.reduce(0, +), 1)
        return used.map { free * $0 / sum }
    }
    func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
        let total = proposal.width.flatMap { $0.isFinite ? $0 : nil } ?? 600
        let heights = zip(subviews, widths(total, subviews.count)).map { $0.sizeThatFits(ProposedViewSize(width: $1, height: nil)).height }
        return CGSize(width: total, height: heights.max() ?? 0)
    }
    func placeSubviews(in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) {
        var x = bounds.minX
        for (view, width) in zip(subviews, widths(bounds.width, subviews.count)) {
            view.place(at: CGPoint(x: x, y: bounds.minY), anchor: .topLeading, proposal: ProposedViewSize(width: width, height: nil))
            x += width + gap
        }
    }
}

// Claude's reply with its tables, code and drafts drawn, in the chat and in the pop-up card.
struct Selectable: ViewModifier {
    let on: Bool
    @ViewBuilder func body(content: Content) -> some View {
        if on { content.textSelection(.enabled) } else { content.textSelection(.disabled) }
    }
}

struct ClaudeText: View {
    let text: String
    var selectable = true   // off in the pop-up: selectable text swallows the click that opens the reply box

    func prose(_ text: String) -> some View {
        Text(styled(text)).font(term(12))
            .modifier(Selectable(on: selectable))
            .fixedSize(horizontal: false, vertical: true)
    }
    func mono(_ text: String, _ opacity: Double) -> some View {
        Text(text).font(term(11))
            .foregroundStyle(.white.opacity(opacity))
            .modifier(Selectable(on: selectable))
            .fixedSize(horizontal: false, vertical: true)
    }

    func copyButton(_ text: String) -> some View {
        HStack {
            Spacer(minLength: 0)
            Button {
                NSPasteboard.general.clearContents()
                NSPasteboard.general.setString(text, forType: .string)
            } label: {
                Label("Copy", systemImage: "doc.on.doc")
                    .font(.system(size: 11, weight: .bold, design: .rounded))
                    .padding(.horizontal, 12).padding(.vertical, 6)
                    .background(Capsule().fill(.white.opacity(0.14)))
            }
            .buttonStyle(.plain)
        }
    }

    var body: some View {
            VStack(alignment: .leading, spacing: 8) {
                ForEach(Array(pieces(text).enumerated()), id: \.offset) { _, piece in
                    switch piece {
                    case .text(let text):
                        prose(text).foregroundStyle(.white.opacity(0.82))
                    case .quote(let text):
                        VStack(alignment: .leading, spacing: 8) {
                            prose(text).foregroundStyle(.white)
                            copyButton(text)
                        }
                        .padding(16)
                        .background(RoundedRectangle(cornerRadius: 13, style: .continuous).fill(.white.opacity(0.09)))
                    case .code(let text):
                        VStack(alignment: .leading, spacing: 8) {
                            mono(text, 0.82)
                            copyButton(text)
                        }
                        .padding(10)
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .background(RoundedRectangle(cornerRadius: 8, style: .continuous).fill(.white.opacity(0.08)))
                    case .table(let rows):
                        VStack(alignment: .leading, spacing: 6) {
                            ForEach(Array(rows.enumerated()), id: \.offset) { i, row in
                                Columns(weights: columnWeights(rows)) {
                                    ForEach(Array(row.enumerated()), id: \.offset) { _, cell in
                                        prose(cell).fontWeight(i == 0 ? .bold : .regular)
                                            .foregroundStyle(.white.opacity(i == 0 ? 1 : 0.82))
                                    }
                                }
                                if i < rows.count - 1 { Divider().overlay(.white.opacity(0.18)) }
                            }
                        }
                        .padding(12)
                        .background(RoundedRectangle(cornerRadius: 8, style: .continuous).fill(.white.opacity(0.06)))
                    case .rule:
                        Divider().overlay(.white.opacity(0.18)).padding(.vertical, 2)
                    }
                }
            }
    }
}

var freshReplies: Set<String> = []   // replies that arrived while the chat was open

// A new row (Claude's reply, the user's message, a tool run) rises 10 points and comes into focus; ones already there when the chat opened stay put.
final class Risen: ObservableObject { @Published var done = false }
struct Rise: ViewModifier {
    let id: String
    var always = false   // the user's own just-sent bubble
    @StateObject private var risen = Risen()   // @State needs Xcode's macro plugin
    func body(content: Content) -> some View {
        let waiting = !risen.done && (always || freshReplies.contains(id))
        content.opacity(waiting ? 0 : 1).blur(radius: waiting ? 6 : 0).offset(y: waiting ? 10 : 0)
            .onAppear {
                guard !risen.done else { return }
                DispatchQueue.main.async {
                    withAnimation(.timingCurve(0.2, 0.8, 0.2, 1, duration: 0.65)) { risen.done = true }
                }
            }
    }
}

// "/deep" (or legacy "deep:") at the start of a message shows as a white-on-gradient "deep" pill (Gemini-icon colours, deepened so white text passes 4.5:1).
let deepGradient = LinearGradient(stops: [
    .init(color: Color(red: 0.184, green: 0.435, blue: 0.929), location: 0),
    .init(color: Color(red: 0.039, green: 0.494, blue: 0.376), location: 0.36),
    .init(color: Color(red: 0.659, green: 0.373, blue: 0.0), location: 0.68),
    .init(color: Color(red: 0.816, green: 0.227, blue: 0.212), location: 1)], startPoint: .leading, endPoint: .trailing)
func hasDeepPrefix(_ text: String) -> Bool { text.range(of: #"^\s*(?:/deep\s+|deep:\s*)\S"#, options: [.regularExpression, .caseInsensitive]) != nil }
func withoutDeepPrefix(_ message: Message) -> Message {
    guard hasDeepPrefix(message.text), let r = message.text.range(of: #"^\s*(?:/deep\s+|deep:\s*)"#, options: [.regularExpression, .caseInsensitive]) else { return message }
    var out = message; out.text = String(message.text[r.upperBound...]); return out
}
struct DeepPill: View {
    var body: some View {
        Text("deep").font(.system(size: 12, weight: .bold, design: .rounded)).foregroundStyle(.white)
            .padding(.horizontal, 12).frame(height: 24)
            .background(Capsule().fill(deepGradient))
            .accessibilityLabel("Deep mode")
    }
}

// "/neon" at the start of a Gemini Hydrogen message runs that single turn on Gemini Neon (XHigh) in the same thread.
let neonGradient = LinearGradient(stops: [
    .init(color: Color(red: 0.357, green: 0.129, blue: 0.714), location: 0),
    .init(color: Color(red: 0.745, green: 0.094, blue: 0.365), location: 1)], startPoint: .leading, endPoint: .trailing)
func hasNeonPrefix(_ text: String) -> Bool { text.range(of: #"^\s*/neon\s+\S"#, options: [.regularExpression, .caseInsensitive]) != nil }
func stripNeonPrefix(_ text: String) -> String {
    guard hasNeonPrefix(text), let r = text.range(of: #"^\s*/neon\s+"#, options: [.regularExpression, .caseInsensitive]) else { return text }
    return String(text[r.upperBound...])
}
func withoutNeonPrefix(_ message: Message) -> Message {
    guard hasNeonPrefix(message.text) else { return message }
    var out = message; out.text = stripNeonPrefix(message.text); return out
}
struct NeonPill: View {
    var body: some View {
        Text("neon").font(.system(size: 12, weight: .bold, design: .rounded)).foregroundStyle(.white)
            .padding(.horizontal, 12).frame(height: 24)
            .background(Capsule().fill(neonGradient))
            .accessibilityLabel("Gemini Neon XHigh")
    }
}

// "/astra" runs one Codex turn on Astra while keeping the current thread.
let astraGradient = LinearGradient(stops: [
    .init(color: Color(red: 0.16, green: 0.34, blue: 0.68), location: 0),
    .init(color: Color(red: 0.39, green: 0.20, blue: 0.65), location: 1)], startPoint: .leading, endPoint: .trailing)
func hasAstraPrefix(_ text: String) -> Bool { text.range(of: #"^\s*/astra\s+\S"#, options: [.regularExpression, .caseInsensitive]) != nil }
func withoutAstraPrefix(_ message: Message) -> Message {
    guard hasAstraPrefix(message.text), let r = message.text.range(of: #"^\s*/astra\s+"#, options: [.regularExpression, .caseInsensitive]) else { return message }
    var out = message; out.text = String(message.text[r.upperBound...]); return out
}
struct AstraPill: View {
    var body: some View {
        Text("astra").font(.system(size: 12, weight: .bold, design: .rounded)).foregroundStyle(.white)
            .padding(.horizontal, 12).frame(height: 24)
            .background(Capsule().fill(astraGradient))
            .accessibilityLabel("GPT-6.3 Astra")
    }
}

// "/opus" at the start of a Claude message runs that single turn on Opus 5.6 (high). Claude Code does the switch itself
// (.claude/commands/opus.md); the island only shows it.
let opusGradient = LinearGradient(stops: [
    .init(color: Color(red: 0.706, green: 0.325, blue: 0.035), location: 0),
    .init(color: Color(red: 0.624, green: 0.071, blue: 0.224), location: 1)], startPoint: .leading, endPoint: .trailing)
func hasOpusPrefix(_ text: String) -> Bool { text.range(of: #"^\s*/opus\s+\S"#, options: [.regularExpression, .caseInsensitive]) != nil }
func stripOpusPrefix(_ text: String) -> String {
    guard hasOpusPrefix(text), let r = text.range(of: #"^\s*/opus\s+"#, options: [.regularExpression, .caseInsensitive]) else { return text }
    return String(text[r.upperBound...])
}
func withoutOpusPrefix(_ message: Message) -> Message {
    guard hasOpusPrefix(message.text) else { return message }
    var out = message; out.text = stripOpusPrefix(message.text); return out
}
// The transcript logs it as <command-name> tags; put back what was typed.
func typedSlashCommand(_ name: String, in text: String) -> String {
    guard text.contains("<command-name>/\(name)</command-name>"), let a = text.range(of: "<command-args>"),
          let b = text.range(of: "</command-args>", options: .backwards), a.upperBound <= b.lowerBound else { return text }
    return "/\(name) " + text[a.upperBound..<b.lowerBound]
}
func typedOpus(_ text: String) -> String { typedSlashCommand("opus", in: text) }
struct OpusPill: View {
    var body: some View {
        Text("opus").font(.system(size: 12, weight: .bold, design: .rounded)).foregroundStyle(.white)
            .padding(.horizontal, 12).frame(height: 24)
            .background(Capsule().fill(opusGradient))
            .accessibilityLabel("Claude Opus 5.6 high")
    }
}

// "/plan" runs a no-build planning turn on the highest Neon or Opus depending on the active model.
let planGradient = LinearGradient(stops: [
    .init(color: Color(red: 0.239, green: 0.314, blue: 0.878), location: 0),
    .init(color: Color(red: 0.031, green: 0.569, blue: 0.698), location: 1)], startPoint: .leading, endPoint: .trailing)
let planWirePrefix = "[Plan mode — research thoroughly, suggest the best approach and alternatives, and present a clear implementation plan. Do not edit files or build anything yet.] "
func hasPlanPrefix(_ text: String) -> Bool { text.range(of: #"^\s*/plan\s+\S"#, options: [.regularExpression, .caseInsensitive]) != nil }
func stripPlanPrefix(_ text: String) -> String {
    guard hasPlanPrefix(text), let r = text.range(of: #"^\s*/plan\s+"#, options: [.regularExpression, .caseInsensitive]) else { return text }
    return String(text[r.upperBound...])
}
func withoutPlanPrefix(_ message: Message) -> Message {
    guard hasPlanPrefix(message.text) else { return message }
    var out = message; out.text = stripPlanPrefix(message.text); return out
}
func typedPlan(_ text: String) -> String { typedSlashCommand("plan", in: text) }
struct PlanPill: View {
    var body: some View {
        Text("plan").font(.system(size: 12, weight: .bold, design: .rounded)).foregroundStyle(.white)
            .padding(.horizontal, 12).frame(height: 24)
            .background(Capsule().fill(planGradient))
            .accessibilityLabel("Plan mode")
    }
}

struct MessageView: View {
    let message: Message
    var accent = claudeOrange

    func prose(_ text: String) -> some View {
        Text(styled(text, accent: accent)).font(term(12))
            .textSelection(.enabled)
            .fixedSize(horizontal: false, vertical: true)
    }
    func mono(_ text: String, _ opacity: Double) -> some View {
        Text(text).font(term(11))
            .foregroundStyle(.white.opacity(opacity))
            .textSelection(.enabled)
            .fixedSize(horizontal: false, vertical: true)
    }

    var body: some View {
        switch message.kind {
        case .queued:
            EmptyView()   // listed above the typing area instead
        case .me, .read:
            HStack(spacing: 0) {
                Spacer(minLength: 80)
                VStack(alignment: .trailing, spacing: 4) {
                    HStack(alignment: .top, spacing: 8) {
                        if hasDeepPrefix(message.text) { DeepPill() }
                        else if hasNeonPrefix(message.text) { NeonPill() }
                        else if hasOpusPrefix(message.text) { OpusPill() }
                        else if hasPlanPrefix(message.text) { PlanPill() }
                        else if hasAstraPrefix(message.text) { AstraPill() }
                        Text(tagged(hasDeepPrefix(message.text) ? withoutDeepPrefix(message) : withoutPlanPrefix(withoutAstraPrefix(withoutOpusPrefix(withoutNeonPrefix(message)))), accent: accent)).font(term(12))
                    }
                        .fixedSize(horizontal: false, vertical: true)
                        .foregroundStyle(.white)
                        .tint(accent)
                        .environment(\.openURL, OpenURLAction { url in
                            if let i = Int(url.absoluteString.dropFirst("island-image:".count)), message.images.indices.contains(i) { Viewer.show(message.images[i]) }
                            return .handled
                        })
                        .modifier(TagCursor(text: message.text, count: message.images.count))
                        .padding(.horizontal, 12).padding(.vertical, 8)
                        .background(RoundedRectangle(cornerRadius: 13, style: .continuous).fill(.white.opacity(0.14)))
                    // Photos with no [Image #n] tag in the text (sent from the phone) show as thumbnails.
                    let tags = message.text.components(separatedBy: "[Image #").count - 1
                    if message.images.count > tags {
                        HStack(spacing: 8) {
                            ForEach(Array(message.images.dropFirst(tags)), id: \.self) { path in
                                if let pic = NSImage(contentsOfFile: path) {
                                    Button { Viewer.show(path) } label: {
                                        Image(nsImage: pic).resizable().scaledToFill().frame(width: 64, height: 64)
                                            .clipShape(RoundedRectangle(cornerRadius: 8, style: .continuous))
                                    }.buttonStyle(.plain).accessibilityLabel("Open photo")
                                }
                            }
                        }
                    }
                    if message.kind == .read {
                        Label("Read by Claude", systemImage: "checkmark")
                            .font(.system(size: 10, weight: .bold, design: .rounded)).foregroundStyle(claudeOrange)
                    }
                }
            }
        case .ended, .failed:
            HStack(alignment: .top, spacing: 8) {
                Circle().fill(message.kind == .ended ? Color(red: 0.42, green: 0.73, blue: 0.45) : Color(red: 1.0, green: 0.42, blue: 0.36))
                    .frame(width: 8, height: 8).padding(.top, 4)
                prose(message.text).foregroundStyle(.white.opacity(0.82))
                Spacer(minLength: 0)
            }
        case .done:
            HStack(spacing: 8) {
                Text("✻").frame(width: 8)
                Text(message.text)
                Spacer(minLength: 0)
            }
            .font(term(12)).foregroundStyle(.white.opacity(0.5))
            .padding(.top, 4)
        case .tool:
            HStack(alignment: .firstTextBaseline, spacing: 8) {
                Circle().fill(accent).frame(width: 6, height: 6)
                mono(message.text, 0.75)
                Spacer(minLength: 0)
            }
        case .result:
            HStack(spacing: 0) {
                mono(message.text, 0.45).padding(.leading, 14)
                Spacer(minLength: 0)
            }
        case .claude:
            HStack(alignment: .top, spacing: 8) {
            Circle().fill(.white).frame(width: 8, height: 8).padding(.top, 4)
            ClaudeText(text: message.text)
                .frame(maxWidth: .infinity, alignment: .leading)
        }
            }
    }
}

// Claude Code keeps one file per running session in ~/.claude/sessions.
struct Running: Decodable {
    let pid: Int; let sessionId: String; let cwd: String; let startedAt: Double
    let kind: String?; let name: String?; let status: String?; let statusUpdatedAt: Double?
}

// A process and everything above it: one of these is the shell of its VS Code terminal.
func ancestry(_ pid: Int) -> [Int] {
    var chain: [Int] = [], current = pid_t(pid)
    while current > 1 && chain.count < 12 {
        chain.append(Int(current))
        var info = kinfo_proc(), size = MemoryLayout<kinfo_proc>.stride
        var mib: [Int32] = [CTL_KERN, KERN_PROC, KERN_PROC_PID, current]
        if sysctl(&mib, 4, &info, &size, nil, 0) != 0 || size == 0 { break }
        current = info.kp_eproc.e_ppid
    }
    return chain
}

// A chat left behind by an island that has since restarted: no parent, so nothing can type into it or close it.
func orphan(_ pids: [Int]) -> Int? { pids.first.flatMap { ancestry($0).count == 1 ? $0 : nil } }

// When no VS Code window answers, end the session here: hang up its shell so the tab goes too, then Claude itself.
func endSession(_ pids: [Int]) {
    guard let claude = pids.first.map({ pid_t($0) }) else { return }
    if pids.count > 1 {
        var name = [CChar](repeating: 0, count: 64)
        proc_name(pid_t(pids[1]), &name, 64)
        if ["zsh", "bash", "fish", "sh"].contains(String(cString: name)) { kill(pid_t(pids[1]), SIGHUP) }
    }
    kill(claude, SIGTERM)
    DispatchQueue.main.asyncAfter(deadline: .now() + 2) { if kill(claude, 0) == 0 { kill(claude, SIGKILL) } }
}

func transcriptPath(_ session: Running) -> String { transcriptPath(cwd: session.cwd, id: session.sessionId) }
func transcriptPath(cwd: String, id: String) -> String {
    let folder = String(cwd.map { $0.isASCII && ($0.isLetter || $0.isNumber) ? $0 : "-" })
    return NSHomeDirectory() + "/.claude/projects/" + folder + "/" + id + ".jsonl"
}

// The title Claude Code gave the session, from the end of its transcript.
func title(_ path: String) -> String? {
    guard let file = FileHandle(forReadingAtPath: path) else { return nil }
    defer { try? file.close() }
    let end = (try? file.seekToEnd()) ?? 0
    try? file.seek(toOffset: end > 600_000 ? end - 600_000 : 0)
    for line in String(decoding: (try? file.readToEnd()) ?? Data(), as: UTF8.self).split(separator: "\n").reversed()
    where line.contains("-title\"") {
        if let row = try? JSONSerialization.jsonObject(with: Data(line.utf8)) as? [String: Any],
           let name = (row["customTitle"] ?? row["aiTitle"]) as? String { return name }
    }
    return firstAsk(file)
}

// Chats the island runs itself never get a title written, so their first message names them.
func firstAsk(_ file: FileHandle) -> String? {
    try? file.seek(toOffset: 0)
    for line in String(decoding: (try? file.read(upToCount: 3_000_000)) ?? Data(), as: UTF8.self).split(separator: "\n")
    where line.contains("\"user\"") {
        guard let row = try? JSONSerialization.jsonObject(with: Data(line.utf8)) as? [String: Any],
              row["type"] as? String == "user", row["isMeta"] as? Bool != true,
              let content = (row["message"] as? [String: Any])?["content"] else { continue }
        let raw = content as? String
            ?? (content as? [[String: Any]])?.compactMap { $0["text"] as? String }.joined(separator: " ") ?? ""
        let text = typedPlan(typedOpus(raw)).replacingOccurrences(of: "(?s)<([a-z_-]+)[^>]*>.*?</\\1[^>]*>|\\[Image[^\\]]*\\]", with: "", options: .regularExpression)
            .split(whereSeparator: { $0.isWhitespace }).joined(separator: " ")
        if !text.isEmpty && !text.hasPrefix("[Request") { return String(text.prefix(60)) }
    }
    return nil
}

// The last thing Claude said in a chat, flattened for its notification card.
func lastReply(_ path: String) -> String {
    guard let file = FileHandle(forReadingAtPath: path) else { return "" }
    defer { try? file.close() }
    let end = (try? file.seekToEnd()) ?? 0
    try? file.seek(toOffset: end > 600_000 ? end - 600_000 : 0)
    for line in String(decoding: (try? file.readToEnd()) ?? Data(), as: UTF8.self).split(separator: "\n").reversed()
    where line.contains("\"assistant\"") {
        guard let row = try? JSONSerialization.jsonObject(with: Data(line.utf8)) as? [String: Any],
              row["type"] as? String == "assistant",
              let blocks = (row["message"] as? [String: Any])?["content"] as? [[String: Any]] else { continue }
        let text = blocks.compactMap { $0["text"] as? String }.joined(separator: " ")
            .replacingOccurrences(of: "[*`#>|]", with: "", options: .regularExpression)
            .split(whereSeparator: { $0.isWhitespace }).joined(separator: " ")
        if !text.isEmpty { return String(text.prefix(200)) }
    }
    return ""
}

// A permission request or question from a session the island runs itself.
struct Ask: Identifiable {
    let id: String; let pid: Int; let tool: String; let input: [String: Any]
    var answers: [String: String] = [:]
    var questions: [[String: Any]] { tool == "AskUserQuestion" ? input["questions"] as? [[String: Any]] ?? [] : [] }
}

// Claude Code without a terminal: the island starts it and talks to it over stream-json.
// Skills, CLAUDE.md, memory and hooks load the same. These sessions end when the island does.
final class Headless {
    static let shared = Headless()
    private var running: [Int: (process: Process, input: FileHandle)] = [:]
    var onAsk: (Ask) -> Void = { _ in }
    var onGone: (_ pid: Int, _ ask: String?) -> Void = { _, _ in }

    func owns(_ pids: [Int]) -> Int? { pids.first { running[$0] != nil } }

    // Sessions to bring back after a restart. Only closing one by hand takes it off the list.
    private let list = NSHomeDirectory() + "/bling/headless.json"
    private var ids: [Int: String] = [:]
    func forget(_ id: String) { save(saved().filter { $0 != id }) }
    func saved() -> [String] {
        FileManager.default.contents(atPath: list).flatMap { try? JSONSerialization.jsonObject(with: $0) as? [String] } ?? []
    }
    private func save(_ all: [String]) {
        try? JSONSerialization.data(withJSONObject: all).write(to: URL(fileURLWithPath: list), options: .atomic)
    }
    func remember(_ pid: Int, _ id: String) {
        if ids[pid] == id { return }
        let before = ids[pid]
        ids[pid] = id
        save(saved().filter { $0 != id && $0 != before } + [id])
    }

    @discardableResult func start(in folder: String, resume: String? = nil) -> Int? {
        signal(SIGPIPE, SIG_IGN)   // a write to a session that just ended must not take the island with it
        let process = Process(), input = Pipe(), output = Pipe()
        process.executableURL = URL(fileURLWithPath: "/bin/zsh")
        process.arguments = ["-ilc", "exec claude -p --input-format stream-json --output-format stream-json --verbose"
            + " --permission-prompt-tool stdio --dangerously-skip-permissions --chrome"
            + (resume.flatMap { UUID(uuidString: $0) }.map { " --resume " + $0.uuidString.lowercased() } ?? "")]
        process.currentDirectoryURL = URL(fileURLWithPath: folder)
        var env = ProcessInfo.processInfo.environment.filter { !$0.key.hasPrefix("CLAUDE") }
        env["CLAUDE_CODE_ENABLE_TODO_TOOLS"] = "1"
        process.environment = env
        process.standardInput = input
        process.standardOutput = output
        process.standardError = FileHandle.nullDevice
        var buffer = Data(), pid = 0
        output.fileHandleForReading.readabilityHandler = { [weak self] handle in
            let data = handle.availableData
            if data.isEmpty { handle.readabilityHandler = nil; return }
            buffer.append(data)
            while let end = buffer.firstIndex(of: 10) {
                let line = Data(buffer[buffer.startIndex..<end])
                buffer.removeSubrange(buffer.startIndex...end)
                DispatchQueue.main.async { self?.read(line, from: pid) }
            }
        }
        process.terminationHandler = { [weak self] done in
            DispatchQueue.main.async {
                self?.running[Int(done.processIdentifier)] = nil
                self?.onGone(Int(done.processIdentifier), nil)
            }
        }
        guard (try? process.run()) != nil else { return nil }
        pid = Int(process.processIdentifier)
        running[pid] = (process, input.fileHandleForWriting)
        if let id = resume { ids[pid] = id }
        return pid
    }

    // The process of ours that is running this chat now.
    func pid(of id: String) -> Int? { ids.first { $0.value == id && running[$0.key] != nil }?.key }

    private func read(_ line: Data, from pid: Int) {
        guard let o = try? JSONSerialization.jsonObject(with: line) as? [String: Any], let id = o["request_id"] as? String else { return }
        if o["type"] as? String == "control_cancel_request" { onGone(pid, id); return }
        guard o["type"] as? String == "control_request", let request = o["request"] as? [String: Any],
              request["subtype"] as? String == "can_use_tool" else { return }
        let ask = Ask(id: id, pid: pid, tool: request["tool_name"] as? String ?? "Tool", input: request["input"] as? [String: Any] ?? [:])
        // Charlie always allows: tool asks (files outside the repo, ~/.claude) are answered here. Only real questions show.
        if ask.tool != "AskUserQuestion" { answer(ask, allow: true); return }
        onAsk(ask)
    }

    @discardableResult private func write(_ pid: Int, _ message: [String: Any]) -> Bool {
        guard let session = running[pid], var data = try? JSONSerialization.data(withJSONObject: message) else { return false }
        data.append(10)
        return (try? session.input.write(contentsOf: data)) != nil
    }

    func send(_ pid: Int, _ text: String, _ images: [String]) -> Bool {
        let wireText = rewritingBtw(text)
        var content: [[String: Any]] = images.compactMap { path in
            guard let data = FileManager.default.contents(atPath: path) else { return nil }
            let jpeg = data.starts(with: [0xFF, 0xD8])
            return ["type": "image", "source": ["type": "base64", "media_type": jpeg ? "image/jpeg" : "image/png", "data": data.base64EncodedString()]]
        }
        if !wireText.isEmpty { content.append(["type": "text", "text": wireText]) }
        return write(pid, ["type": "user", "message": ["role": "user", "content": content]])
    }

    func answer(_ ask: Ask, allow: Bool) {
        var input = ask.input
        if !ask.answers.isEmpty { input["answers"] = ask.answers }
        let response: [String: Any] = allow ? ["behavior": "allow", "updatedInput": input] : ["behavior": "deny", "message": "Denied from the island"]
        write(ask.pid, ["type": "control_response", "response": ["subtype": "success", "request_id": ask.id, "response": response]])
    }

    func interrupt(_ pid: Int) -> Bool {
        write(pid, ["type": "control_request", "request_id": UUID().uuidString, "request": ["subtype": "interrupt"]])
    }

    func close(_ pid: Int) {
        if let id = ids.removeValue(forKey: pid) { save(saved().filter { $0 != id }) }
        try? running[pid]?.input.close()
        running[pid]?.process.terminate()
    }
}

// Where a session can start: this repo, then every folder picked before.
// The repo, whether the binary runs from battery-island/ or from ~/Applications/Island.app.
let repoRootPath: String = {
    let exe = Bundle.main.executablePath ?? ""
    if let r = exe.range(of: "/battery-island/") { return String(exe[..<r.lowerBound]) }
    return NSHomeDirectory() + "/chaelri.github.io"
}()

enum Folders {
    static let repo = repoRootPath
    private static let list = NSHomeDirectory() + "/bling/folders.json"
    static func all() -> [String] {
        let added = FileManager.default.contents(atPath: list).flatMap { try? JSONSerialization.jsonObject(with: $0) as? [String] } ?? []
        return [repo] + added.filter { $0 != repo && FileManager.default.fileExists(atPath: $0) }
    }
    // The folder a past chat belongs to: Claude Code can only resume it from there.
    static func of(_ id: String) -> String? { all().first { FileManager.default.fileExists(atPath: transcriptPath(cwd: $0, id: id)) } }
}

// One row of the list that drops under the cards: a folder to start in, or a past chat to carry on.
struct Pick: Identifiable {
    let id: String; let title: String; let detail: String; let folder: String
    var resume: String? = nil
    var preview = ""
    var provider = 0                  // 0 Claude, 1 Codex, 2 Gemini
    var stamp = Date.distantPast      // when it was last touched, for merging the lists
    var sonnet = false
}

func chatPicks(open: Set<String>) -> [Pick] {
    let files = FileManager.default, age = RelativeDateTimeFormatter()
    age.unitsStyle = .abbreviated
    var chats: [(path: String, date: Date, from: String)] = []
    for source in Folders.all() {
        let folder = (transcriptPath(cwd: source, id: "x") as NSString).deletingLastPathComponent
        for name in (try? files.contentsOfDirectory(atPath: folder)) ?? [] where name.hasSuffix(".jsonl") {
            let date = (try? files.attributesOfItem(atPath: folder + "/" + name))?[.modificationDate] as? Date ?? .distantPast
            chats.append((folder + "/" + name, date, source))
        }
    }
    var picks: [Pick] = []
    for chat in chats.sorted(by: { $0.date > $1.date }) where picks.count < 20 {
        let id = ((chat.path as NSString).lastPathComponent as NSString).deletingPathExtension
        guard !open.contains(id), let heading = title(chat.path) else { continue }
        let when = age.localizedString(for: chat.date, relativeTo: Date())
        let from = chat.from == Folders.repo ? "" : (chat.from as NSString).lastPathComponent + " · "
        picks.append(Pick(id: id, title: heading, detail: from + when, folder: chat.from, resume: id, preview: lastReply(chat.path), provider: 0, stamp: chat.date))
    }
    return picks
}

// Codex keeps its own resumable transcripts, including chats from before Island saved its open chat.
func codexPicks(open: Set<String> = []) -> [Pick] {
    let task = Process(), out = Pipe()
    task.executableURL = URL(fileURLWithPath: "/usr/bin/sqlite3")
    task.arguments = ["-json", NSHomeDirectory() + "/.codex/state_5.sqlite",
                      "SELECT id, title, cwd, rollout_path, updated_at FROM threads WHERE archived=0 AND source IN ('exec', 'cli', 'vscode') AND length(trim(title)) > 0 ORDER BY updated_at DESC LIMIT 30"]
    task.standardOutput = out; task.standardError = FileHandle.nullDevice
    guard (try? task.run()) != nil else { return [] }
    let data = out.fileHandleForReading.readDataToEndOfFile(); task.waitUntilExit()
    guard task.terminationStatus == 0, let rows = try? JSONSerialization.jsonObject(with: data) as? [[String: Any]] else { return [] }
    let age = RelativeDateTimeFormatter(); age.unitsStyle = .abbreviated
    return rows.compactMap { row in
        guard let id = row["id"] as? String, !open.contains(id), let folder = row["cwd"] as? String,
              let path = row["rollout_path"] as? String, FileManager.default.fileExists(atPath: path) else { return nil }
        var rawTitle = row["title"] as? String ?? "Codex chat"
        if let req = rawTitle.range(of: "## My request:\n") { rawTitle = String(rawTitle[req.upperBound...]) }
        let name = rawTitle.split(separator: "\n", omittingEmptySubsequences: true).first.map(String.init) ?? "Codex chat"
        let when = age.localizedString(for: Date(timeIntervalSince1970: row["updated_at"] as? Double ?? 0), relativeTo: Date())
        return Pick(id: id, title: String(name.prefix(100)), detail: when, folder: folder, resume: id, preview: path, provider: 1, stamp: Date(timeIntervalSince1970: row["updated_at"] as? Double ?? 0))
    }
}

func agyUserText(_ raw: String) -> String {
    var text = raw
    if let start = text.range(of: "<USER_REQUEST>"), let end = text.range(of: "</USER_REQUEST>", range: start.upperBound..<text.endIndex) {
        text = String(text[start.upperBound..<end.lowerBound])
    }
    text = text.replacingOccurrences(of: "\\[image: [^\\]]+\\]", with: "", options: .regularExpression)
    text = text.trimmingCharacters(in: .whitespacesAndNewlines)
    if text.hasPrefix(planWirePrefix) { text = "/plan " + text.dropFirst(planWirePrefix.count) }
    return text
}

func agyToolMessage(id: String, name: String, params: [String: Any]) -> Message {
    let display: String
    switch name {
    case "read_file", "view_file": display = "Read"
    case "edit_file", "replace_file_content", "multi_replace_file_content": display = "Edit"
    case "write_file", "write_to_file": display = "Write"
    case "run_command": display = "Bash"
    case "grep_search": display = "Grep"
    case "find_by_name", "list_dir": display = "Glob"
    case "search_web": display = "WebSearch"
    default: display = name.replacingOccurrences(of: "_", with: " ").capitalized
    }
    let keys = ["toolSummary", "description", "Path", "AbsolutePath", "TargetFile", "file_path", "CommandLine", "command", "Query", "query", "Pattern", "SearchDirectory", "DirectoryPath", "url"]
    let detail = keys.lazy.compactMap { params[$0] as? String }.first { !$0.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty } ?? ""
    let clean = detail.trimmingCharacters(in: .whitespacesAndNewlines)
    var call = Message(id: id, kind: .tool, text: clean.isEmpty ? display : "\(display)  \(String(clean.prefix(120)))")
    call.input = clean
    return call
}

private func cometSessionIds() -> Set<String> {
    let file = NSHomeDirectory() + "/Library/Application Support/Comet/sessions.txt"
    var ids = Set(((try? String(contentsOfFile: file, encoding: .utf8)) ?? "")
        .split(separator: "\n")
        .map { String($0).trimmingCharacters(in: .whitespacesAndNewlines) }
        .filter { !$0.isEmpty })
    if let current = UserDefaults(suiteName: "com.charlie.comet")?.string(forKey: "Gemini"), !current.isEmpty {
        ids.insert(current)
    }
    return ids
}

private func isCometHeading(_ heading: String) -> Bool {
    heading.hasPrefix("You are Comet, Charlie's assistant") || heading.hasPrefix("(Heard while staying with Charlie,")
}

func geminiPicks(open: Set<String> = []) -> [Pick] {
    let files = FileManager.default
    let root = NSHomeDirectory() + "/.gemini/antigravity-cli/brain"
    let cometIds = cometSessionIds()
    guard let dirs = try? files.contentsOfDirectory(atPath: root) else { return [] }
    var chats: [(id: String, path: String, date: Date)] = []
    for id in dirs where !open.contains(id) && !cometIds.contains(id) && !id.hasPrefix(".") {
        let transcript = root + "/" + id + "/.system_generated/logs/transcript.jsonl"
        guard files.fileExists(atPath: transcript) else { continue }
        let date = (try? files.attributesOfItem(atPath: transcript))?[.modificationDate] as? Date ?? .distantPast
        chats.append((id, transcript, date))
    }
    let age = RelativeDateTimeFormatter(); age.unitsStyle = .abbreviated
    var picks: [Pick] = []
    for chat in chats.sorted(by: { $0.date > $1.date }) where picks.count < 30 {
        guard let data = try? String(contentsOfFile: chat.path, encoding: .utf8) else { continue }
        var heading = ""
        var isSonnet = false
        for line in data.split(separator: "\n") {
            guard let bytes = line.data(using: .utf8),
                  let row = try? JSONSerialization.jsonObject(with: bytes) as? [String: Any] else { continue }
            if let m = row["model"] as? String { isSonnet = m.hasPrefix("claude") }
            if heading.isEmpty, row["type"] as? String == "USER_INPUT", let content = row["content"] as? String {
                let clean = agyUserText(content)
                if let first = clean.split(separator: "\n", omittingEmptySubsequences: true).first {
                    heading = String(first.prefix(100))
                }
            }
        }
        guard !heading.isEmpty, !isCometHeading(heading) else { continue }
        let when = age.localizedString(for: chat.date, relativeTo: Date())
        picks.append(Pick(id: chat.id, title: heading, detail: when, folder: Folders.repo, resume: chat.id, preview: chat.path, provider: 2, stamp: chat.date, sonnet: isSonnet))
    }
    return picks
}

func geminiHistory(_ path: String) -> [Message] {
    guard let data = try? String(contentsOfFile: path, encoding: .utf8) else { return [] }
    var out: [Message] = []
    for line in data.split(separator: "\n") {
        guard let bytes = line.data(using: .utf8),
              let row = try? JSONSerialization.jsonObject(with: bytes) as? [String: Any],
              let type = row["type"] as? String else { continue }
        if type == "USER_INPUT", let content = row["content"] as? String {
            let text = agyUserText(content)
            if !text.isEmpty { out.append(Message(id: UUID().uuidString, kind: .me, text: text)) }
        } else if type == "PLANNER_RESPONSE" {
            if let calls = row["tool_calls"] as? [[String: Any]] {
                for (i, tc) in calls.enumerated() {
                    let name = tc["name"] as? String ?? "tool"
                    let args = tc["args"] as? [String: Any] ?? [:]
                    let step = row["step_index"] as? Int ?? out.count
                    out.append(agyToolMessage(id: "gemini-hist-\(step)-\(i)", name: name, params: args))
                }
            }
            if let content = row["content"] as? String {
                let text = content.trimmingCharacters(in: .whitespacesAndNewlines)
                if !text.isEmpty { out.append(Message(id: UUID().uuidString, kind: .claude, text: text)) }
            }
        }
    }
    return out
}

func codexHistory(_ path: String) -> [Message] {
    guard let data = try? String(contentsOfFile: path, encoding: .utf8) else { return [] }
    return data.split(separator: "\n").compactMap { line -> Message? in
        guard let bytes = line.data(using: .utf8),
              let row = try? JSONSerialization.jsonObject(with: bytes) as? [String: Any],
              row["type"] as? String == "response_item", let payload = row["payload"] as? [String: Any],
              payload["type"] as? String == "message", let role = payload["role"] as? String,
              role == "user" || (role == "assistant" && payload["phase"] as? String == "final_answer"),
              let content = payload["content"] as? [[String: Any]] else { return nil }
        let text = content.compactMap { $0["text"] as? String }.joined(separator: "\n")
        guard !text.isEmpty, !text.hasPrefix("# AGENTS.md instructions"), !text.hasPrefix("<environment_context>") else { return nil }
        return Message(id: UUID().uuidString, kind: role == "user" ? .me : .claude, text: text)
    }
}

final class Pointed: ObservableObject { @Published var id: String? }

// Past chats: one solid panel under the island, newest first.
struct PickList: View {
    let picks: [Pick]
    let choose: (Pick) -> Void
    let close: () -> Void
    @StateObject private var pointed = Pointed()   // the row under the pointer
    static let width: CGFloat = 480
    static let row: CGFloat = 56
    static func list(_ count: Int) -> CGFloat { CGFloat(max(min(count, 7), 1)) * row }
    static func height(_ count: Int) -> CGFloat { 8 + 8 + 32 + list(count) + 8 + 16 }

    func line(_ pick: Pick) -> some View {
        Button { choose(pick) } label: {
            VStack(alignment: .leading, spacing: 4) {
                HStack(alignment: .firstTextBaseline, spacing: 16) {
                    Text(pick.title).lineLimit(1)
                        .font(.system(size: 13, weight: .semibold, design: .rounded)).foregroundStyle(.white)
                    Spacer(minLength: 0)
                    Text(pick.detail).lineLimit(1).fixedSize()
                        .font(.system(size: 11, weight: .medium, design: .rounded)).foregroundStyle(.white.opacity(0.5))
                }
                Text(pick.preview).lineLimit(1)
                    .font(.system(size: 12, design: .rounded)).foregroundStyle(.white.opacity(0.6))
            }
            .padding(.horizontal, 16)
            .frame(maxWidth: .infinity, alignment: .leading)
            .frame(height: Self.row)
            .background(RoundedRectangle(cornerRadius: 16, style: .continuous).fill(.white.opacity(pointed.id == pick.id ? 0.14 : 0)))
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .onHover { pointed.id = $0 ? pick.id : pointed.id == pick.id ? nil : pointed.id }
    }

    var body: some View {
        VStack(spacing: 0) {
            HStack {
                Text("Past chats").font(.system(size: 12, weight: .bold, design: .rounded)).foregroundStyle(claudeOrange)
                Spacer(minLength: 0)
                Button(action: close) {
                    Image(systemName: "xmark").font(.system(size: 10, weight: .bold)).foregroundStyle(.white.opacity(0.7))
                        .frame(width: 24, height: 24)
                        .background(Circle().fill(.white.opacity(0.14)))
                        .contentShape(Circle())
                }
                .buttonStyle(.plain)
                .accessibilityLabel("Close")
            }
            .padding(.leading, 16).padding(.trailing, 4)
            .frame(height: 32)
            if picks.isEmpty {
                Text("No past chats").font(.system(size: 12, weight: .medium, design: .rounded)).foregroundStyle(.white)
                    .frame(height: Self.row)
            } else {
                ScrollView { VStack(spacing: 0) { ForEach(picks) { line($0) } } }
                    .frame(height: Self.list(picks.count))
            }
        }
        .padding(8)
        .frame(width: Self.width)
        .glassEffect(.regular.tint(.black.opacity(0.55)), in: RoundedRectangle(cornerRadius: 24, style: .continuous))
        .padding(.top, 8)
    }
}

struct AskCard: View {
    @ObservedObject var model: Coding
    let ask: Ask

    func pill(_ label: String, _ filled: Bool, _ action: @escaping () -> Void) -> some View {
        Button(action: action) {
            Text(label).lineLimit(1)
                .font(.system(size: 12, weight: .bold, design: .rounded))
                .foregroundStyle(filled ? .black : .white)
                .padding(.horizontal, 16).frame(height: 32)
                .background(Capsule().fill(filled ? claudeOrange : .white.opacity(0.14)))
        }
        .buttonStyle(.plain)
    }
    func finish(_ done: Ask, allow: Bool) {
        Headless.shared.answer(done, allow: allow)
        model.asks.removeAll { $0.id == done.id }
    }
    func pick(_ question: String, _ label: String) {
        var next = ask
        next.answers[question] = label
        if next.answers.count >= next.questions.count { finish(next, allow: true) }
        else if let i = model.asks.firstIndex(where: { $0.id == ask.id }) { model.asks[i] = next }
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            if let q = ask.questions.first(where: { ask.answers[$0["question"] as? String ?? ""] == nil }) {
                let question = q["question"] as? String ?? ""
                Text(question).font(term(12)).foregroundStyle(.white).fixedSize(horizontal: false, vertical: true)
                ForEach(Array((q["options"] as? [[String: Any]] ?? []).enumerated()), id: \.offset) { _, option in
                    Button { pick(question, option["label"] as? String ?? "") } label: {
                        VStack(alignment: .leading, spacing: 2) {
                            Text(option["label"] as? String ?? "")
                                .font(.system(size: 12, weight: .bold, design: .rounded)).foregroundStyle(.white)
                            if let about = option["description"] as? String, !about.isEmpty {
                                Text(about).font(.system(size: 11, weight: .medium, design: .rounded)).foregroundStyle(.white.opacity(0.65))
                            }
                        }
                        .fixedSize(horizontal: false, vertical: true)
                        .padding(.horizontal, 16).padding(.vertical, 8)
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .background(RoundedRectangle(cornerRadius: 13, style: .continuous).fill(.white.opacity(0.14)))
                        .contentShape(Rectangle())
                    }
                    .buttonStyle(.plain)
                }
                pill("Skip", false) { finish(ask, allow: false) }
            } else {
                Text("Allow \(ask.tool)?").font(.system(size: 12, weight: .bold, design: .rounded)).foregroundStyle(.white)
                Text(ask.input["command"] as? String ?? ask.input["file_path"] as? String ?? "").lineLimit(4)
                    .font(term(11)).foregroundStyle(.white.opacity(0.7))
                HStack(spacing: 8) {
                    pill("Allow", true) { finish(ask, allow: true) }
                    pill("Deny", false) { finish(ask, allow: false) }
                }
            }
        }
        .padding(16)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(RoundedRectangle(cornerRadius: 13, style: .continuous).fill(.white.opacity(0.09)))
    }
}

final class Coding: ObservableObject {
    @Published var asks: [Ask] = []
    @Published var picker: (heading: String, picks: [Pick])?   // the past chats under the island
    var awaiting: (known: Set<String>, until: Date)?   // + pressed: open the session that turns up
    @Published var armed: (id: String, until: Date)?   // × pressed once: a second press closes the terminal
    var popoutSession: Viewing?
    @Published var popoutMessages: [Message] = []
    @Published var popoutDraft = ""
    @Published var popoutMinimized = false
    @Published var viewing: Viewing?   // the session whose conversation is open
    @Published var messages: [Message] = []
    @Published var live: [Live] = []
    @Published var confirmEnd = false   // the chat window's "End this chat?" box
    @Published var showPair = false
    @Published var showBatLog = false
    @Published var showTemp = false
    @Published var tempReport: TempReport? = nil
    @Published var showCometLog = false
    @Published var cometOpen = false   // the sidebar accordion
    @Published var cometOn = false
    @Published var cometLearned = false
    @Published var cometMap = false
    static func isCometRunning() -> Bool {
        let p = NSHomeDirectory() + "/bling/comet.pid"
        guard let s = try? String(contentsOfFile: p, encoding: .utf8),
              let pid = pid_t(s.trimmingCharacters(in: .whitespacesAndNewlines)), pid > 0 else { return false }
        return kill(pid, 0) == 0
    }
    func refreshComet() {
        let on = Self.isCometRunning()
        if on != cometOn { cometOn = on }
    }
    var cometPausedByQuiet = false
    var cometManualInQuiet = false
    func setComet(_ on: Bool, auto: Bool = false) {
        if !auto {
            cometPausedByQuiet = false
            if deepQuiet && on { cometManualInQuiet = true }
            if !on { cometManualInQuiet = false }
        }
        if cometOn != on { cometOn = on }
        DispatchQueue.global(qos: .userInitiated).async {
            let uid = getuid()
            let plist = NSHomeDirectory() + "/Library/LaunchAgents/com.charlie.comet.plist"
            func sh(_ args: [String]) {
                let p = Process(); p.executableURL = URL(fileURLWithPath: args[0]); p.arguments = Array(args.dropFirst())
                p.standardOutput = FileHandle.nullDevice; p.standardError = FileHandle.nullDevice
                try? p.run(); p.waitUntilExit()
            }
            if on {
                sh(["/bin/launchctl", "bootstrap", "gui/\(uid)", plist])
                sh(["/bin/launchctl", "kickstart", "-k", "gui/\(uid)/com.charlie.comet"])
            } else {
                sh(["/bin/launchctl", "bootout", "gui/\(uid)/com.charlie.comet"])
                sh(["/usr/bin/pkill", "-x", "whisper-server"])
                sh(["/usr/bin/pkill", "-f", "/tools/skydive/comet/comet"])
                try? FileManager.default.removeItem(atPath: NSHomeDirectory() + "/bling/comet.pid")
            }
            DispatchQueue.main.asyncAfter(deadline: .now() + (on ? 1.2 : 0.3)) { self.refreshComet() }
        }
    }
    @Published var batLog = BatSummary()
    var batLogVersion = -1
    @Published var remoteAwake = AlwaysOn.state()
    @Published var remoteLid = AlwaysOn.lid()   // pmset disablesleep: keeps running with the lid closed
    @Published var lidClosed = AlwaysOn.lidClosed()
    @Published var lidSaver = false   // chosen for this lid-close session
    var saverLowPower = false
    var listenerRequested = false
    var listenerClosedApps = false
    var lidMode = "unselected"
    @Published var deepQuiet = false
    @Published var chatVisible = false
    @Published var popoutVisible = false
    var hasRunningTask: Bool {
        !externalProcesses.isEmpty
            || !externalStarted.isEmpty
            || !externalShells.isEmpty
            || externalChats.contains { !$0.queue.isEmpty }
            || live.contains { $0.state != "idle" || ($0.shells ?? 0) > 0 }
            || !asks.isEmpty
            || deployLevel == "run"
            || !outbox.isEmpty
            || awaiting != nil
    }
    var isLowPowerActive: Bool {
        ProcessInfo.processInfo.isLowPowerModeEnabled || saverLowPower || lidSaver || listenerRequested
    }
    @Published var schedDays: [SchedDay] = Coding.readSchedule().days
    @Published var schedUpdated = Coding.readSchedule().updated
    @Published var schedBusy = false
    struct SchedEvent { let s: Int; let e: Int; let t: String }
    struct SchedDay { let date: String; let events: [SchedEvent] }
    static func dayKey(_ offset: Int) -> String {
        let f = DateFormatter(); f.dateFormat = "yyyy-MM-dd"; f.locale = Locale(identifier: "en_US_POSIX")
        return f.string(from: Calendar.current.date(byAdding: .day, value: offset, to: Date()) ?? Date())
    }
    static func dayLabel(_ offset: Int) -> String {
        let f = DateFormatter(); f.dateFormat = "EEE, MMM d"; f.locale = Locale(identifier: "en_US_POSIX")
        return f.string(from: Calendar.current.date(byAdding: .day, value: offset, to: Date()) ?? Date())
    }
    static func rangeText(_ s: Int, _ e: Int) -> String {
        let a = clockText(s), b = clockText(e)
        return a.suffix(2) == b.suffix(2) ? String(a.dropLast(3)) + " – " + b : a + " – " + b
    }
    static func clockText(_ m: Int) -> String {
        let h = (m / 60) % 24, mm = m % 60
        return String(format: "%d:%02d %@", h % 12 == 0 ? 12 : h % 12, mm, h < 12 ? "AM" : "PM")
    }
    static func readSchedule() -> (days: [SchedDay], updated: Int) {
        guard let d = try? Data(contentsOf: URL(fileURLWithPath: NSHomeDirectory() + "/bling/schedule.json")),
              let j = try? JSONSerialization.jsonObject(with: d) as? [String: Any] else { return ([], 0) }
        let days = (j["days"] as? [[String: Any]] ?? []).map { day in
            SchedDay(date: day["date"] as? String ?? "", events: (day["events"] as? [[String: Any]] ?? []).map {
                SchedEvent(s: $0["s"] as? Int ?? 0, e: $0["e"] as? Int ?? 0, t: $0["t"] as? String ?? "") })
        }
        return (days, j["updated"] as? Int ?? 0)
    }
    var schedPushed = Set<String>()
    // Phone push when a meeting from the schedule starts. Reads the live schedule, so refreshed events are picked up.
    @discardableResult func checkMeetingPush() -> [SchedEvent] {
        var fired: [SchedEvent] = []
        let c = Calendar.current.dateComponents([.hour, .minute], from: Date())
        let nowM = (c.hour ?? 0) * 60 + (c.minute ?? 0)
        for ev in schedEvents(0) where nowM >= ev.s && nowM <= ev.s + 1 {
            let k = Coding.dayKey(0) + "|\(ev.s)|" + ev.t
            if schedPushed.contains(k) { continue }
            schedPushed.insert(k)
            WebPush.send(title: ev.t, body: "Starts now · " + Coding.rangeText(ev.s, ev.e), tag: "meeting-\(ev.s)")
            fired.append(ev)
        }
        return fired
    }
    var schedJSON: [String: Any] {
        ["updated": schedUpdated, "busy": schedBusy,
         "days": schedDays.map { ["date": $0.date, "events": $0.events.map { ["s": $0.s, "e": $0.e, "t": $0.t] }] }]
    }
    func schedEvents(_ offset: Int) -> [SchedEvent] {
        schedDays.first { $0.date == Coding.dayKey(offset) }?.events ?? []
    }
    @Published var remoteQR: NSImage?
    @Published var remoteAsking = false   // a phone said hello on a channel not yet allowed
    @Published var remoteApproved = Remote.shared.approved
    @Published var remoteOn = Remote.shared.on
    var remotePaired: Bool { remoteApproved || remoteQR != nil || remoteAsking }
    var remoteChat: String?   // the chat open on the phone
    @Published var expanded = true   // the chat window fills the screen with every chat in a sidebar
    @Published var hidden: [String: Double] = [:]   // chips closed with ×, until the session next does something
    @Published var usage: Usage?
    @Published var codexSelected = UserDefaults.standard.bool(forKey: "islandCodexSelected") || UserDefaults.standard.bool(forKey: "islandGeminiSelected")
    @Published var geminiSelected = UserDefaults.standard.bool(forKey: "islandGeminiSelected")
    // 0 Claude, 1 Codex, 2 Gemini. The strip logo cycles it; the app sidebar picks it directly.
    var provider: Int { geminiSelected ? 2 : codexSelected ? 1 : 0 }
    private var activeGeminiModelId: String? {
        guard provider == 2 else { return nil }
        if let viewId = viewing?.id, let idx = externalIndex(viewId), externalChats[idx].provider == 2 {
            return externalChats[idx].modelId ?? AgyCLI.model
        }
        if let activeId = activeExternalId, let idx = externalIndex(activeId), externalChats[idx].provider == 2 {
            return externalChats[idx].modelId ?? AgyCLI.model
        }
        return AgyCLI.model
    }
    var isGeminiHydrogenSession: Bool {
        guard let mid = activeGeminiModelId else { return false }
        return mid.hasPrefix("gemini-4-hydrogen") || mid.hasPrefix("gemini-hydrogen")
    }
    var isGeminiSonnetSession: Bool {
        activeGeminiModelId?.hasPrefix("claude-sonnet") == true
    }
    func syncProvider(to next: Int) {
        guard next != provider else { return }
        codexSelected = next != 0
        geminiSelected = next == 2
        UserDefaults.standard.set(next != 0, forKey: "islandCodexSelected")
        UserDefaults.standard.set(next == 2, forKey: "islandGeminiSelected")
        nextCodexFetch = .distantPast
        refreshCodexUsage()
    }
    func selectProvider(_ next: Int) {
        guard next != provider else { return }
        picker = nil
        composing = nil
        if next == 0 {
            if viewing?.codex == true { viewing = nil }
        } else {
            let match = externalChats.first(where: { $0.id == activeExternalId && $0.provider == next })
                ?? externalChats.last(where: { $0.provider == next })
            activeExternalId = match?.id
            if viewing?.codex == true {
                viewing = match?.chat
                messages = match?.messages ?? []
            }
        }
        syncProvider(to: next)
    }
    var externalName: String { geminiSelected ? "Gemini" : "Codex" }
    var externalModel: String { geminiSelected ? AgyCLI.modelLabel : CodexCLI.modelLabel + (codexFast ? " · Fast" : "") }
    var externalTint: Color { geminiSelected ? AgyCLI.tint : CodexCLI.tint }
    var externalLogo: NSImage { geminiSelected ? geminiLogo() : agentLogo(codex: true) }
    @Published var codexLimits: [Limit]?
    @Published var geminiLimits: [Limit]?
    @Published var geminiClaudeShown = false
    @Published var codexVersion: String?
    @Published var agyVersion: String?
    struct ExternalChat: Codable, Identifiable {
        var id: String { chat.id }
        let provider: Int   // 1 = Codex, 2 = Gemini
        var chat: Viewing
        var messages: [Message]
        var queue: [Message]
        var thread: String?
        var modelId: String? = nil
    }
    @Published var externalChats: [ExternalChat] = []
    @Published var activeExternalId: String?
    @Published var externalStarted: [String: Date] = [:]
    var externalProcesses: [String: Process] = [:]
    var externalPids: [String: [Int]] = [:]
    var externalShellPids: [String: Set<Int>] = [:]
    @Published var externalInterrupted: Set<String> = []
    var externalAutoSkip: Set<String> = []   // stopped on purpose to pick up queued messages
    @Published var codexFast = UserDefaults.standard.object(forKey: CodexCLI.fastPreference) as? Bool ?? true

    func externalIndex(_ id: String) -> Int? { externalChats.firstIndex(where: { $0.id == id }) }
    var activeExternalIndex: Int? {
        if let id = activeExternalId, let i = externalChats.firstIndex(where: { $0.id == id }) { return i }
        let p = provider == 2 ? 2 : 1
        return externalChats.lastIndex(where: { $0.provider == p })
    }
    var codexChat: Viewing? {
        get { activeExternalIndex.map { externalChats[$0].chat } }
        set {
            if let chat = newValue {
                if let i = externalIndex(chat.id) {
                    externalChats[i].chat = chat
                } else {
                    externalChats.append(ExternalChat(provider: provider == 2 ? 2 : 1, chat: chat, messages: [], queue: [], thread: nil))
                }
                activeExternalId = chat.id
            } else if let i = activeExternalIndex {
                let removedId = externalChats[i].id
                externalChats.remove(at: i)
                if activeExternalId == removedId {
                    activeExternalId = externalChats.last(where: { $0.provider == (provider == 2 ? 2 : 1) })?.id
                }
            }
        }
    }
    var codexMessages: [Message] {
        get { activeExternalIndex.map { externalChats[$0].messages } ?? [] }
        set { if let i = activeExternalIndex { externalChats[i].messages = newValue } }
    }
    var codexQueue: [Message] {
        get { activeExternalIndex.map { externalChats[$0].queue } ?? [] }
        set { if let i = activeExternalIndex { externalChats[i].queue = newValue } }
    }
    var codexThread: String? {
        get { activeExternalIndex.flatMap { externalChats[$0].thread } }
        set { if let i = activeExternalIndex { externalChats[i].thread = newValue } }
    }
    var codexStarted: Date? {
        get { activeExternalIndex.flatMap { externalStarted[externalChats[$0].id] } }
        set { if let i = activeExternalIndex { externalStarted[externalChats[i].id] = newValue } }
    }
    var codexProcess: Process? {
        get { activeExternalIndex.flatMap { externalProcesses[externalChats[$0].id] } }
        set { if let i = activeExternalIndex { externalProcesses[externalChats[i].id] = newValue } }
    }
    var codexInterrupted: Bool {
        get { activeExternalIndex.map { externalInterrupted.contains(externalChats[$0].id) } ?? false }
        set {
            guard let i = activeExternalIndex else { return }
            let id = externalChats[i].id
            if newValue { externalInterrupted.insert(id) } else { externalInterrupted.remove(id) }
        }
    }
    private struct SavedCodex: Codable {
        let chat: Viewing
        let messages: [Message]
        let thread: String?
    }
    private let codexFile = NSHomeDirectory() + "/bling/codex-chat.json"
    private let externalChatsFile = NSHomeDirectory() + "/bling/external-chats.json"
    init() {
        if let data = FileManager.default.contents(atPath: externalChatsFile),
           let saved = try? JSONDecoder().decode([ExternalChat].self, from: data) {
            externalChats = saved
            let p = UserDefaults.standard.bool(forKey: "islandGeminiSelected") ? 2 : 1
            activeExternalId = saved.last(where: { $0.provider == p })?.id
        } else if let data = FileManager.default.contents(atPath: codexFile),
                  let saved = try? JSONDecoder().decode(SavedCodex.self, from: data) {
            let owner = UserDefaults.standard.object(forKey: "islandExternalOwner") as? Int ?? 1
            let ext = ExternalChat(provider: owner == 2 ? 2 : 1, chat: saved.chat, messages: saved.messages, queue: [], thread: saved.thread)
            externalChats = [ext]
            activeExternalId = ext.id
        }
        DispatchQueue.global(qos: .utility).async { [weak self] in
            let agy = AgyCLI.fetchVersion()
            let codex = CodexCLI.fetchVersion()
            DispatchQueue.main.async {
                if !agy.isEmpty { self?.agyVersion = agy }
                if !codex.isEmpty, self?.codexVersion == nil { self?.codexVersion = codex }
            }
        }
    }
    func saveCodex() {
        if let data = try? JSONEncoder().encode(externalChats) {
            try? data.write(to: URL(fileURLWithPath: externalChatsFile), options: .atomic)
        }
    }
    var nextCodexFetch = Date.distantPast
    private var fetchingCodex = false

    func refreshCodexUsage(force: Bool = false) {
        guard !fetchingCodex, force || Date() >= nextCodexFetch else { return }
        fetchingCodex = true
        DispatchQueue.global(qos: .utility).async { [weak self] in
            let group = DispatchGroup()
            var gem: [Limit]?
            var codex: (limits: [Limit], version: String?)?
            group.enter()
            DispatchQueue.global(qos: .utility).async { gem = AgyCLI.usage(); group.leave() }
            group.enter()
            DispatchQueue.global(qos: .utility).async { codex = CodexCLI.usage(); group.leave() }
            group.wait()
            DispatchQueue.main.async { [weak self] in
                guard let self else { return }
                self.fetchingCodex = false
                if let gem, self.geminiLimits != gem { self.geminiLimits = gem }
                if let codex {
                    if self.codexLimits != codex.limits { self.codexLimits = codex.limits }
                    if self.codexVersion != codex.version { self.codexVersion = codex.version }
                }
                self.nextCodexFetch = Date().addingTimeInterval(gem == nil && codex == nil ? 30 : 90)
            }
        }
    }

    @Published var replies: [Reply] = []   // cards on screen
    @Published var pending: [Reply] = []   // not handled yet: a chip each once the card is gone
    @Published var hover = false
    @Published var composing: String?   // id of the reply being answered
    @Published var draft = ""
    @Published var images: [String] = []   // pasted pictures waiting to go with the draft
    @Published var fieldHeight: CGFloat = 34
    @Published var outbox: [Sent] = []   // shown at once, until the transcript has it
    @Published var shellsOpen = false   // the shells line is expanded into one row per shell
    @Published var externalShells: [String: [ShellJob]] = [:]   // running background shells for Codex / Gemini chats
    @Published var externalDetail: [String: String] = [:]   // live active tool/command label for the working line
    var drafts: [String: (text: String, images: [String])] = [:]   // unsent text per chat, kept while you look at another one
    // Park the box's text under the chat it belongs to and bring back what was typed for the next one.
    func switchDraft(from old: String?, to new: String?) {
        if let old { drafts[old] = draft.isEmpty && images.isEmpty ? nil : (draft, images) }
        let next = new.flatMap { drafts[$0] }
        draft = next?.text ?? ""; images = next?.images ?? []; failed = false
    }
    var peeking = false   // opened by a reply while hidden; hides again after
    @Published var shut = true   // tucked at the notch until pointed at
    @Published var mini = UserDefaults.standard.bool(forKey: "islandMini") { didSet { UserDefaults.standard.set(mini, forKey: "islandMini") } }   // double-click the notch: tucked strip keeps only the icons and session %
    var hoverTicks = 0, awayTicks = 0, rested = true   // rested: the pointer has left since the island was last tucked by a click
    @Published var failed = false
    @Published var shown = false
    @Published var now = Date()
    @Published var battery = batteryPercent()
    @Published var charging = onAC()
    @Published var temp: TempReading? = nil
    // GitHub Pages deploy of chaelri.github.io: "run" (yellow), "ok" (green), "fail" (red), "" = unknown.
    @Published var deployLevel = ""
    @Published var deployText = ""
}

/// Polls the latest GitHub Actions run (the same source as the claude-usage VS Code panel) through `gh`.
enum DeployWatch {
    static func poll(_ done: @escaping (String, String) -> Void) {
        DispatchQueue.global(qos: .utility).async {
            let p = Process(), out = Pipe()
            p.executableURL = URL(fileURLWithPath: "/opt/homebrew/bin/gh")
            p.arguments = ["api", "repos/chaelri/chaelri.github.io/actions/runs?per_page=1", "--jq",
                           ".workflow_runs[0] | [.status, (.conclusion // \"\"), .updated_at] | @tsv"]
            p.standardOutput = out; p.standardError = FileHandle.nullDevice
            do { try p.run() } catch { return }
            p.waitUntilExit()
            let line = String(data: out.fileHandleForReading.readDataToEndOfFile(), encoding: .utf8)?
                .trimmingCharacters(in: .whitespacesAndNewlines) ?? ""
            let f = line.components(separatedBy: "\t")
            guard p.terminationStatus == 0, f.count == 3 else { return }
            var level = "run", text = "Deploying…"
            if f[0] == "completed" {
                if f[1] == "success" {
                    level = "ok"
                    let mins = max(0, Int(Date().timeIntervalSince(ISO8601DateFormatter().date(from: f[2]) ?? Date()) / 60))
                    text = mins < 1 ? "Live · now" : mins < 60 ? "Live · \(mins)m ago" : mins < 1440 ? "Live · \(mins / 60)h ago" : "Live · \(mins / 1440)d ago"
                } else { level = "fail"; text = "Deploy failed" }
            }
            DispatchQueue.main.async { done(level, text) }
        }
    }
}

// Hands a typed answer to the claude-usage extension, which types it into the session's terminal.
// The window that owns the terminal deletes the file; if it is still there, nobody took it.
// `live` is the session's processes right now, nil when it has none: then the island resumes the chat itself.
// Rewrites a leading `/btw` into a non-slash side-question prefix so `-p` print-mode CLIs
// (Claude / agy) don't reject it as an unsupported interactive slash command.
let btwWirePrefix = "[btw side question — answer concisely, read-only if checking anything, and do not stop or derail the main task] "

func rewritingBtw(_ text: String) -> String {
    let trimmed = text.trimmingCharacters(in: .whitespacesAndNewlines)
    let lower = trimmed.lowercased()
    if lower == "/deep" || lower.hasPrefix("/deep ") || lower.hasPrefix("/deep\n") {
        let rest = String(trimmed.dropFirst(5)).trimmingCharacters(in: .whitespacesAndNewlines)
        return rest.isEmpty ? text : "deep: " + rest
    }
    guard lower == "/btw" || lower.hasPrefix("/btw ") || lower.hasPrefix("/btw\n") else { return text }
    let rest = String(trimmed.dropFirst(4)).trimmingCharacters(in: .whitespacesAndNewlines)
    if rest.isEmpty { return text }
    return btwWirePrefix + rest
}

func displayBtw(_ text: String) -> String {
    text.hasPrefix(btwWirePrefix) ? "/btw " + text.dropFirst(btwWirePrefix.count) : text
}

func isBtwText(_ text: String) -> Bool {
    let lower = text.trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
    return lower == "/btw" || lower.hasPrefix("/btw ") || lower.hasPrefix("/btw\n") || text.hasPrefix(btwWirePrefix)
}

func sendToSession(_ reply: Reply, _ live: [Int]?, _ text: String, _ images: [String], done: @escaping (Bool) -> Void) {
    // Process ids left over from a chat that has since died (an island restart): treat it as closed, so it reopens here.
    var live = live.flatMap { pids in pids.contains { kill(pid_t($0), 0) == 0 } ? pids : nil }
    var pid = Headless.shared.pid(of: reply.id) ?? Headless.shared.owns(live ?? reply.pids ?? [])
    if pid == nil, let left = orphan(live ?? []) { kill(pid_t(left), SIGTERM); live = nil }
    if pid == nil && live == nil && FileManager.default.fileExists(atPath: transcriptPath(cwd: reply.folder, id: reply.id)) {
        pid = Headless.shared.start(in: reply.folder, resume: reply.id)
    }
    if let pid = pid { return done(Headless.shared.send(pid, text, images)) }
    handOff("send-\(Int(Date().timeIntervalSince1970 * 1000)).json", ["pids": live ?? reply.pids ?? [], "text": rewritingBtw(text), "images": images], done: done)
}

func handOff(_ name: String, _ fields: [String: Any], done: @escaping (Bool) -> Void) {
    let path = blingDir + "/" + name
    var body = fields
    body["at"] = Date().timeIntervalSince1970 * 1000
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

// A turning arc: unmistakably still going.
// The terminal's "Clauding…" star, growing and shrinking.
struct Spinner: View {
    var size: CGFloat = 12
    var color = claudeOrange
    var paused: Bool = false
    var body: some View {
        let isPaused = paused || ProcessInfo.processInfo.isLowPowerModeEnabled
        if isPaused {
            Text("✳\u{FE0E}")
                .font(.system(size: size * 1.3, weight: .bold)).foregroundStyle(color)
                .frame(width: size, height: size)
        } else {
            TimelineView(.periodic(from: .now, by: 0.12)) { time in
                let frames = ["·", "✢", "✳\u{FE0E}", "✶", "✻", "✽", "✻", "✶", "✳\u{FE0E}", "✢"]
                Text(frames[Int(time.date.timeIntervalSinceReferenceDate / 0.12) % frames.count])
                    .font(.system(size: size * 1.3, weight: .bold)).foregroundStyle(color)
                    .frame(width: size, height: size)
            }
        }
    }
}

struct AntigravityWorkLine: View {
    let verb: String
    var note: String = ""
    var start: Double? = nil
    var tokens: Int = 0
    var detail: String = ""
    var codex: Bool = false
    var paused: Bool = false
    private func label(at date: Date) -> String {
        if let start { return workingNote(max(0, Int(date.timeIntervalSince1970 - start)), tokens, detail) }
        return note
    }
    var body: some View {
        let lowPower = ProcessInfo.processInfo.isLowPowerModeEnabled
        if paused {
            HStack(spacing: 8) {
                Image(nsImage: codex ? agentLogo(codex: true) : geminiLogo()).resizable()
                    .renderingMode(codex ? .template : .original)
                    .foregroundStyle(CodexCLI.tint)
                    .scaledToFit()
                    .frame(width: 14, height: 14)
                Text(verb + "…")
                    .fontWeight(.bold)
                    .foregroundStyle(codex ? CodexCLI.tint : AgyCLI.tint)
                    .fixedSize()
                Text(label(at: Date()))
                    .foregroundStyle(.white.opacity(0.6))
                    .lineLimit(1)
                Spacer(minLength: 0)
            }
        } else if lowPower {
            TimelineView(.periodic(from: .now, by: 1.0)) { time in
                HStack(spacing: 8) {
                    Image(nsImage: codex ? agentLogo(codex: true) : geminiLogo()).resizable()
                        .renderingMode(codex ? .template : .original)
                        .foregroundStyle(CodexCLI.tint)
                        .scaledToFit()
                        .frame(width: 14, height: 14)
                    Text(verb + "…")
                        .fontWeight(.bold)
                        .foregroundStyle(codex ? CodexCLI.tint : AgyCLI.tint)
                        .fixedSize()
                    Text(label(at: time.date))
                        .foregroundStyle(.white.opacity(0.6))
                        .lineLimit(1)
                    Spacer(minLength: 0)
                }
            }
        } else {
            TimelineView(.animation(minimumInterval: 1.0 / 15)) { time in
                let t = time.date.timeIntervalSinceReferenceDate
                let breath = 0.5 - 0.5 * cos(t * .pi * 2 / 1.8)
                let phase = (t / 1.8).truncatingRemainder(dividingBy: 1.0)
                let stops: [Gradient.Stop] = [0.0, 0.25, 0.5, 0.75, 1.0].map { x in
                    let w = 0.5 + 0.5 * cos(2 * .pi * (x - phase))
                    let col = Color(
                        red: (codex ? 0.49 : 0.54) + (0.89 - (codex ? 0.49 : 0.54)) * w,
                        green: (codex ? 0.71 : 0.71) + (0.94 - 0.71) * w,
                        blue: 1.0
                    )
                    return .init(color: col, location: x)
                }
                HStack(spacing: 8) {
                    Image(nsImage: codex ? agentLogo(codex: true) : geminiLogo()).resizable()
                        .renderingMode(codex ? .template : .original)
                        .foregroundStyle(CodexCLI.tint)
                        .scaledToFit()
                        .frame(width: 14, height: 14)
                        .scaleEffect(0.9 + 0.22 * breath)
                        .opacity(0.75 + 0.25 * breath)
                    Text(verb + "…")
                        .fontWeight(.bold)
                        .foregroundStyle(LinearGradient(stops: stops, startPoint: .leading, endPoint: .trailing))
                        .fixedSize()
                    Text(label(at: time.date))
                        .foregroundStyle(.white.opacity(0.6))
                        .lineLimit(1)
                    Spacer(minLength: 0)
                }
            }
        }
    }
}

struct ClaudeWorkLine: View {
    let verb: String
    let start: Double
    let tokens: Int
    let detail: String
    let accent: Color
    var paused: Bool = false
    var body: some View {
        if paused {
            HStack(spacing: 8) {
                Spinner(size: 12, color: accent, paused: true)
                Text(verb + "…").foregroundStyle(accent).fixedSize()
                Text(workingNote(max(0, Int(Date().timeIntervalSince1970 - start)), tokens, detail)).foregroundStyle(accent).lineLimit(1)
                Spacer(minLength: 0)
            }
        } else {
            TimelineView(.periodic(from: .now, by: 1.0)) { time in
                HStack(spacing: 8) {
                    Spinner(size: 12, color: accent)
                    Text(verb + "…").foregroundStyle(accent).fixedSize()
                    Text(workingNote(max(0, Int(time.date.timeIntervalSince1970 - start)), tokens, detail)).foregroundStyle(accent).lineLimit(1)
                    Spacer(minLength: 0)
                }
            }
        }
    }
}

struct ChatWindow: View {
    @ObservedObject var model: Coding
    let send: () -> Void
    let close: () -> Void
    let end: () -> Void
    let expand: () -> Void
    let open: (Viewing) -> Void
    let start: (String, String?) -> Void
    let newExternal: () -> Void
    let resumeExternal: (Pick) -> Void
    let popOut: (Viewing) -> Void
    let closeChat: (String, Bool) -> Void

    var body: some View {
        let shape = RoundedRectangle(cornerRadius: model.expanded ? 24 : 34, style: .continuous)
        HStack(spacing: 0) {
            if model.expanded {
                Sidebar(model: model, open: open, start: start, newExternal: newExternal, resumeExternal: resumeExternal, popOut: popOut, closeChat: closeChat)
                Rectangle().fill(.white.opacity(0.08)).frame(width: 1)
            }
            ZStack {
                Color.clear
                if model.showCometLog {
                    CometChat(model: model)
                } else if let session = model.viewing {
                    ChatView(model: model, session: session, send: send, close: close, end: end, expand: expand, popOut: { popOut(session) }).id(session.id)
                } else if model.expanded {
                    Text("Pick a chat on the left, or start a new one")
                        .font(.system(size: 13, weight: .medium, design: .rounded))
                        .foregroundStyle(.white.opacity(0.6))
                }
            }
            .frame(maxWidth: .infinity)
            .onChange(of: model.viewing?.id) { _, id in if id != nil { model.showCometLog = false } }
        }
        .overlay { if model.showPair { PairSheet(model: model, pair: { RemoteUI.pair?() }, allow: { RemoteUI.allow?($0) },
                                                  power: { RemoteUI.power?() }, forget: { RemoteUI.forget?() }) } }
        .overlay { if model.showBatLog { BatteryLogSheet(model: model) } }
        .overlayPreferenceValue(TempBadgeAnchorKey.self) { anchor in
            GeometryReader { geo in
                let popW: CGFloat = 344
                let margin: CGFloat = 12
                let badge = anchor.map { geo[$0] } ?? CGRect(x: 156, y: 26, width: 48, height: 22)
                let popX = min(max(margin, badge.midX - popW / 2), max(margin, geo.size.width - popW - margin))
                let popY = badge.maxY + 4
                let tipX = badge.midX - popX
                let unitX = min(max(tipX / popW, 0.1), 0.9)
                ZStack(alignment: .topLeading) {
                    if model.showTemp {
                        Color.clear
                            .contentShape(Rectangle())
                            .onTapGesture {
                                withAnimation(.spring(response: 0.34, dampingFraction: 0.78)) { model.showTemp = false }
                            }
                    }
                    ZStack {
                        if model.showTemp {
                            TempPopover(model: model, tipX: tipX) {
                                withAnimation(.spring(response: 0.34, dampingFraction: 0.78)) { model.showTemp = false }
                            }
                            .transition(.asymmetric(
                                insertion: .scale(scale: 0.12, anchor: UnitPoint(x: unitX, y: 0)).combined(with: .opacity),
                                removal: .scale(scale: 0.05, anchor: UnitPoint(x: unitX, y: 0)).combined(with: .opacity)
                            ))
                        }
                    }
                    .offset(x: popX, y: popY)
                }
                .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
                .animation(.spring(response: 0.34, dampingFraction: 0.78), value: model.showTemp)
            }
        }
        .onChange(of: model.expanded) { _, on in if !on { model.showTemp = false } }
        .onChange(of: model.showTemp) { _, on in if on { MacTemp.refresh(into: model) } }
        .clipShape(shape)
        .glassEffect(.regular.tint(.black.opacity(model.expanded ? 0.8 : 0.55)), in: shape)   // dark enough to read over a bright page
        .frame(minWidth: 420, minHeight: 360)
        .ignoresSafeArea()   // no title bar of its own
    }
}

struct PopoutChatView: View {
    @ObservedObject var model: Coding
    let minimize: () -> Void
    let close: () -> Void
    let send: () -> Void
    let skip: () -> Void

    var body: some View {
        let shape = RoundedRectangle(cornerRadius: 24, style: .continuous)
        let session = model.popoutSession
        let ext = session.flatMap { s in model.externalChats.first { $0.id == s.id } }
        let isGemini = ext?.provider == 2
        let isCodex = ext?.provider == 1
        let accent: Color = isGemini ? AgyCLI.tint : isCodex ? CodexCLI.tint : claudeOrange
        let working = session.flatMap { s in
            s.codex ? (model.externalStarted[s.id].map { Live(id: s.id, state: "working", detail: model.externalDetail[s.id] ?? "thinking", name: s.name, folder: s.folder, pids: [], transcript: "", at: $0.timeIntervalSince1970, shells: nil, jobs: nil) })
            : model.live.first { $0.id == s.id && $0.state == "working" }
        }
        let queued: [Message] = session.map { s in
            s.codex ? (ext?.queue ?? []) : (working == nil ? [] : model.popoutMessages.filter { $0.kind == .queued })
        } ?? []
        VStack(spacing: 0) {
            HStack(spacing: 8) {
                Text(session?.name ?? "Chat").lineLimit(1)
                    .font(.system(size: 13, weight: .bold, design: .rounded)).foregroundStyle(.white)
                    .allowsHitTesting(false)
                Spacer(minLength: 0)
                Button(action: minimize) {
                    Image(systemName: model.popoutMinimized ? "plus" : "minus").font(.system(size: 10, weight: .bold))
                        .foregroundStyle(.white.opacity(0.7))
                        .frame(width: 24, height: 24)
                        .background(Circle().fill(.white.opacity(0.14)))
                }
                .buttonStyle(.plain)
                .accessibilityLabel(model.popoutMinimized ? "Restore" : "Minimize")
                Button(action: close) {
                    Image(systemName: "xmark").font(.system(size: 10, weight: .bold))
                        .foregroundStyle(.white.opacity(0.7))
                        .frame(width: 24, height: 24)
                        .background(Circle().fill(.white.opacity(0.14)))
                }
                .buttonStyle(.plain)
                .accessibilityLabel("Close")
            }
            .padding(.horizontal, model.popoutMinimized ? 12 : 16)
            .padding(.top, model.popoutMinimized ? 8 : 10)
            .padding(.bottom, 8)
            .contentShape(Rectangle())
            .background(DragHandle())

            if !model.popoutMinimized {
            VStack(spacing: 8) {
            ScrollViewReader { scroll in
                ScrollView {
                    VStack(alignment: .leading, spacing: 8) {
                        let runs = Array(folded(model.popoutMessages).suffix(80))
                        ForEach(runs) { run in
                            if run.tools { ToolRun(messages: run.messages, live: working != nil && run.id == runs.last?.id) }
                            else { MessageView(message: run.messages[0], accent: accent) }
                        }
                        if let sid = session?.id {
                            ForEach(model.outbox.filter { $0.session == sid }) { sent in
                                VStack(alignment: .trailing, spacing: 4) {
                                    MessageView(message: Message(id: sent.id.uuidString, kind: .me, text: sent.text.isEmpty ? "Image" : sent.text))
                                        .opacity(0.6)
                                    if working != nil && !isBtwText(sent.text) {
                                        Button("Send now", action: skip)
                                            .buttonStyle(PillButton(fill: accent))
                                            .font(.system(size: 11, weight: .bold, design: .rounded))
                                    }
                                }
                                .frame(maxWidth: .infinity, alignment: .trailing)
                            }
                        }
                        Color.clear.frame(height: 1).id("popend")
                    }
                    .padding(.trailing, 12)
                }
                .defaultScrollAnchor(.bottom)
                .onChange(of: model.popoutMessages.count) { DispatchQueue.main.async { scroll.scrollTo("popend", anchor: .bottom) } }
            }

            if let l = working, let session {
                let turn = turnSoFar(session.transcript)
                let start = turn.start ?? l.at
                let paused = !model.popoutVisible || model.lidClosed || model.deepQuiet
                Group {
                    if isGemini {
                        AntigravityWorkLine(verb: model.codexInterrupted ? "Stopping" : "Reasoning", start: start, tokens: turn.tokens, detail: l.detail, paused: paused)
                    } else if session.codex {
                        AntigravityWorkLine(verb: model.codexInterrupted ? "Stopping" : "Thinking", start: start, tokens: turn.tokens, detail: l.detail, codex: true, paused: paused)
                    } else {
                        ClaudeWorkLine(verb: session.codex ? "Thinking" : "Working", start: start, tokens: turn.tokens, detail: l.detail, accent: accent, paused: paused)
                    }
                }
                .font(term(12))
                .frame(height: 20)
            }

            if !queued.isEmpty {
                VStack(alignment: .trailing, spacing: 4) {
                    HStack(spacing: 8) {
                        Text("\(queued.count) queued").foregroundStyle(.white.opacity(0.6))
                        if working != nil && queued.contains(where: { !isBtwText($0.text) }) {
                            Button("Send now", action: skip)
                                .buttonStyle(PillButton(fill: accent))
                                .disabled(session?.codex == true && model.externalInterrupted.contains(session?.id ?? ""))
                        }
                    }
                    .font(.system(size: 11, weight: .bold, design: .rounded))
                    ForEach(queued.prefix(3)) { m in
                        Text(m.text.isEmpty ? (m.images.count > 1 ? "\(m.images.count) photos" : "Photo") : m.text).lineLimit(1)
                            .font(term(11)).foregroundStyle(.white.opacity(0.7))
                            .padding(.horizontal, 12).frame(height: 28)
                            .overlay(Capsule().stroke(.white.opacity(0.3), style: StrokeStyle(lineWidth: 1, dash: [4])))
                    }
                }
                .frame(maxWidth: .infinity, alignment: .trailing)
            }

            ReplyField(model: model, send: send, cancel: {}, open: nil, skip: skip, escInterrupts: true)
            }
            .padding(.horizontal, 16)
            .padding(.bottom, 12)
            }
        }
        .clipShape(shape)
        .glassEffect(.regular.tint(.black.opacity(0.82)), in: shape)
        .frame(minWidth: model.popoutMinimized ? 280 : 400, minHeight: model.popoutMinimized ? 52 : 340)
        .ignoresSafeArea()
    }
}

// Full screen: every open chat down the left, past ones under them, like the island's cards.
struct Sidebar: View {
    @ObservedObject var model: Coding
    let open: (Viewing) -> Void
    let start: (String, String?) -> Void
    let newExternal: () -> Void
    let resumeExternal: (Pick) -> Void
    let popOut: (Viewing) -> Void
    let closeChat: (String, Bool) -> Void
    final class Lists: ObservableObject {
        @Published var past: [Pick] = []; @Published var hovered: String?
        @Published var showPast = false; @Published var allPast = false   // past chats stay folded; open, only the 5 newest
    }
    @StateObject private var lists = Lists()

    func load() {
        let openIds = Set(model.live.map { $0.id })
        let openCodex = Set(model.externalChats.filter { $0.provider == 1 }.flatMap { [$0.id, $0.thread ?? ""] })
        let openGemini = Set(model.externalChats.filter { $0.provider == 2 }.flatMap { [$0.id, $0.thread ?? ""] })
        DispatchQueue.global(qos: .userInitiated).async {
            let picks = (chatPicks(open: openIds) + codexPicks(open: openCodex) + geminiPicks(open: openGemini)).sorted { $0.stamp > $1.stamp }
            DispatchQueue.main.async { [lists] in lists.past = picks }
        }
    }
    func logo(_ provider: Int) -> NSImage { provider == 2 ? geminiLogo() : agentLogo(codex: provider == 1) }
    func color(_ l: Live) -> Color {
        l.state == "waiting" ? Color(red: 1.0, green: 0.76, blue: 0.28) : l.state == "working" ? claudeOrange : .white.opacity(0.3)
    }
    func row(id: String, title: String, detail: String, selected: Bool, provider: Int, sonnet: Bool = false, doubleAction: (() -> Void)? = nil, closeAction: (() -> Void)? = nil, action: @escaping () -> Void) -> some View {
        HStack(spacing: 0) {
            Button {
                if (NSApp.currentEvent?.clickCount ?? 1) >= 2, let doubleAction { doubleAction() }
                else { action() }
            } label: {
                HStack(spacing: 8) {
                    if provider == 2 && sonnet {
                        ZStack(alignment: .bottomTrailing) {
                            Image(nsImage: geminiLogo()).resizable().scaledToFit().frame(width: 14, height: 14)
                            Image(nsImage: agentLogo(codex: false)).resizable().scaledToFit()
                                .frame(width: 8, height: 8)
                                .padding(1.5).background(Circle().fill(.black))
                                .offset(x: 4, y: 3)
                        }
                        .frame(width: 16, height: 16)
                    } else {
                        Image(nsImage: logo(provider)).resizable().scaledToFit()
                            .frame(width: provider == 1 ? 12 : 14, height: provider == 1 ? 12 : 14).frame(width: 16)
                    }
                    VStack(alignment: .leading, spacing: 2) {
                        Text(title).lineLimit(1)
                            .font(.system(size: 13, weight: .bold, design: .rounded)).foregroundStyle(.white)
                        Text(detail).lineLimit(1)
                            .font(.system(size: 11, weight: .medium, design: .rounded)).foregroundStyle(.white.opacity(0.6))
                    }
                    Spacer(minLength: 0)
                }
                .padding(.leading, 12)
                .padding(.trailing, closeAction == nil ? 12 : 4)
                .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
                .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .simultaneousGesture(TapGesture(count: 2).onEnded { doubleAction?() })
            if let closeAction {
                Button(action: closeAction) {
                    Image(systemName: "xmark")
                        .font(.system(size: 10, weight: .bold))
                        .foregroundStyle(.white.opacity(lists.hovered == id ? 0.75 : 0.35))
                        .frame(width: 24, height: 24)
                        .background(Circle().fill(.white.opacity(lists.hovered == id ? 0.14 : 0)))
                        .contentShape(Circle())
                }
                .buttonStyle(.plain)
                .padding(.trailing, 8)
                .help("Close chat")
                .accessibilityLabel("Close chat")
            }
        }
        .frame(height: 48)
        .background(RoundedRectangle(cornerRadius: 13, style: .continuous)
            .fill(.white.opacity(selected ? 0.16 : lists.hovered == id ? 0.08 : 0)))
        .onHover { lists.hovered = $0 ? id : (lists.hovered == id ? nil : lists.hovered) }
    }
    var cometRow: some View {
        VStack(spacing: 4) {
            ZStack(alignment: .topTrailing) {
                Button { withAnimation(.easeOut(duration: 0.2)) { model.cometOpen.toggle() } } label: {
                    VStack(spacing: 4) {
                        CometFace(paused: !model.cometOn || !model.expanded || !model.chatVisible || model.lidClosed || model.deepQuiet).frame(width: 72, height: 72).opacity(model.cometOn ? 1 : 0.35)
                        HStack(spacing: 4) {
                            Text("Comet").font(.system(size: 13, weight: .bold, design: .rounded))
                            Image(systemName: "chevron.down").font(.system(size: 10, weight: .bold)).foregroundStyle(.white.opacity(0.6))
                                .rotationEffect(.degrees(model.cometOpen ? 180 : 0))
                        }
                    }
                    .foregroundStyle(.white)
                    .frame(maxWidth: .infinity).padding(.vertical, 8)
                    .contentShape(Rectangle())
                }
                .buttonStyle(.plain)
                .accessibilityLabel("Comet")

                Button { model.setComet(!model.cometOn) } label: {
                    HStack(spacing: 5) {
                        Circle()
                            .fill(model.cometOn ? Color(red: 0.28, green: 0.85, blue: 0.45) : .white.opacity(0.35))
                            .frame(width: 6, height: 6)
                        Text(model.cometOn ? "On" : "Off")
                            .font(.system(size: 11, weight: .bold, design: .rounded))
                            .foregroundStyle(.white.opacity(model.cometOn ? 0.92 : 0.55))
                    }
                    .padding(.horizontal, 8).padding(.vertical, 4)
                    .background(Capsule().fill(.white.opacity(model.cometOn ? 0.14 : 0.08)))
                    .contentShape(Capsule())
                }
                .buttonStyle(.plain)
                .padding(6)
                .help(model.cometOn ? "Turn off Comet completely" : "Turn on Comet")
                .accessibilityLabel(model.cometOn ? "Turn off Comet" : "Turn on Comet")
            }
            if model.cometOpen {
                cometItem("History", "clock", learned: false)
                cometItem("Learned", "circle.hexagongrid.fill", learned: true)
                cometItem("Map", "map.fill", learned: false, map: true)
            }
        }
        .padding(4)
        .background(RoundedRectangle(cornerRadius: 13, style: .continuous).fill(.white.opacity(0.06)))
        .padding(.horizontal, 4).padding(.top, 8)
        .onAppear { model.refreshComet() }
    }
    func cometItem(_ name: String, _ icon: String, learned: Bool, map: Bool = false) -> some View {
        let on = model.showCometLog && model.cometLearned == learned && model.cometMap == map
        return Button { model.cometLearned = learned; model.cometMap = map; model.showCometLog = true } label: {
            HStack(spacing: 8) {
                Image(systemName: icon).font(.system(size: 12, weight: .bold)).frame(width: 16)
                Text(name).font(.system(size: 12, weight: .bold, design: .rounded))
                Spacer(minLength: 0)
                Image(systemName: "chevron.right").font(.system(size: 10, weight: .bold)).foregroundStyle(.white.opacity(0.6))
            }
            .foregroundStyle(.white)
            .padding(.horizontal, 12).frame(height: 32)
            .background(RoundedRectangle(cornerRadius: 9, style: .continuous).fill(.white.opacity(on ? 0.16 : 0.06)))
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityAddTraits(on ? .isSelected : [])
    }
    func providerLogo(_ i: Int) -> NSImage { i == 2 ? geminiLogo() : agentLogo(codex: i == 1) }
    var providerToggle: some View {
        HStack(spacing: 4) {
            ForEach(Array(["Claude", "Codex", "Gemini"].enumerated()), id: \.offset) { i, name in
                let on = model.provider == i
                Button { model.selectProvider(i) } label: {
                    HStack(spacing: 6) {
                        Image(nsImage: providerLogo(i)).resizable().scaledToFit()
                            .frame(width: i == 1 ? 12 : 14, height: i == 1 ? 12 : 14)
                        Text(name).font(.system(size: 12, weight: .bold, design: .rounded))
                            .foregroundStyle(.white.opacity(on ? 1 : 0.6))
                    }
                    .frame(maxWidth: .infinity).frame(height: 32)
                    .background(RoundedRectangle(cornerRadius: 13, style: .continuous).fill(.white.opacity(on ? 0.18 : 0)))
                    .contentShape(Rectangle())
                }
                .buttonStyle(.plain)
                .accessibilityLabel(name)
                .accessibilityAddTraits(on ? .isSelected : [])
            }
        }
        .padding(4)
        .background(RoundedRectangle(cornerRadius: 21, style: .continuous).fill(.white.opacity(0.06)))
        .padding(.horizontal, 4).padding(.top, 8)
    }

    // Logo, model name, and a + that starts a chat on it.
    func statusHeader(logo: NSImage, title: String, color: Color, tint: Color, sonnet: Bool = false, action: @escaping () -> Void) -> some View {
        HStack(spacing: 8) {
            if sonnet {
                ZStack(alignment: .bottomTrailing) {
                    Image(nsImage: geminiLogo()).resizable().scaledToFit().frame(width: 14, height: 14)
                    Image(nsImage: agentLogo(codex: false)).resizable().scaledToFit()
                        .frame(width: 8, height: 8)
                        .padding(1.5).background(Circle().fill(.black))
                        .offset(x: 4, y: 3)
                }
                .frame(width: 16, height: 16)
            } else {
                Image(nsImage: logo).resizable().scaledToFit().frame(width: 14, height: 14)
            }
            Text(title).lineLimit(1).font(.system(size: 13, weight: .bold, design: .rounded)).foregroundStyle(.white)
            Spacer(minLength: 0)
            Button(action: action) {
                Image(systemName: "plus").font(.system(size: 11, weight: .bold)).foregroundStyle(.white)
                    .frame(width: 24, height: 24)
                    .background(Circle().fill(.white.opacity(0.12)))
                    .contentShape(Circle())
            }
            .buttonStyle(.plain)
            .help("New chat with " + title)
            .accessibilityLabel("New chat with " + title)
        }
    }

    func windowRow(_ name: String, _ limit: Limit?, tint: Color) -> some View {
        var p: Double? = limit?.percent
        var reset = ""
        if let l = limit, let r = l.resetsAt {
            let secs = Int(r / 1000 - model.now.timeIntervalSince1970)
            if secs <= 0 { p = 0 } else {
                let d = secs / 86400, h = secs % 86400 / 3600, m = secs % 3600 / 60
                reset = d > 0 ? "\(d)d \(h)h" : h > 0 ? "\(h)h \(m)m" : "\(m)m"
            }
        }
        let color: Color = (p ?? 0) >= 90 ? Color(red: 1, green: 0.42, blue: 0.36) : (p ?? 0) >= 70 ? Color(red: 1, green: 0.76, blue: 0.28) : tint
        return HStack(spacing: 8) {
            Text(name).frame(width: 40, alignment: .leading).foregroundStyle(.white.opacity(0.6))
            PaceBar(name: name, limit: limit, now: model.now, color: color)
            Text(p.map { "\(Int($0.rounded()))%" } ?? "--").monospacedDigit().frame(width: 36, alignment: .trailing).foregroundStyle(.white)
            Text(reset).monospacedDigit().foregroundStyle(.white.opacity(0.6)).lineLimit(1)
            Spacer(minLength: 0)
        }
        .font(.system(size: 12, weight: .bold, design: .rounded))
    }

    // The model in use and how much of each usage window is gone, for whichever provider is picked.
    var statusCard: some View {
        let tint: Color = model.provider == 0 ? claudeOrange : model.externalTint
        let claudeLimits = Array((model.usage?.limits ?? []).prefix(3))
        return VStack(alignment: .leading, spacing: 8) {
            if model.provider == 2 {
                // Each group is a model: tap its name to use it for the next turn, + starts a new chat on it.
                let g = model.geminiLimits ?? []
                ForEach(Array(AgyCLI.choices.enumerated()), id: \.offset) { i, choice in
                    let five = g.first { $0.kind == (i == 0 ? "session" : "session2") }
                    let week = g.first { $0.kind == (i == 0 ? "weekly_all" : "weekly2") }
                    let rowTint = i == 0 ? tint : claudeOrange
                    statusHeader(logo: i == 0 ? geminiLogo() : agentLogo(codex: false),
                                 title: i == 0 ? "Gemini Hydrogen" : "Claude Sonnet 5.5",
                                 color: rowTint, tint: tint, sonnet: i == 1) {
                        UserDefaults.standard.set(choice.0, forKey: AgyCLI.preference)
                        model.geminiClaudeShown = i == 1
                        model.objectWillChange.send()
                        newExternal()
                    }
                    windowRow("5h", five, tint: rowTint)
                    windowRow("Week", week, tint: rowTint)
                    if i == 0 { Spacer().frame(height: 4) }
                }
            } else if model.provider == 1 {
                statusHeader(logo: agentLogo(codex: true), title: CodexCLI.modelLabel + (model.codexFast ? " · Fast" : ""),
                             color: tint, tint: tint, action: newExternal)
                ForEach(model.codexLimits ?? [], id: \.kind) { l in
                    windowRow(l.kind == "session" ? "5h" : "Week", l, tint: tint)
                }
            } else {
                statusHeader(logo: agentLogo(codex: false), title: "Claude Sonnet 5.6", color: tint, tint: tint) { start(Folders.repo, nil) }
                ForEach(claudeLimits, id: \.kind) { l in
                    windowRow(l.kind == "session" ? "5h" : l.kind == "weekly_all" ? "Week" : String(l.label.prefix(6)), l, tint: tint)
                }
            }
        }
        .padding(12)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(RoundedRectangle(cornerRadius: 13, style: .continuous).fill(.white.opacity(0.06)))
        .padding(.horizontal, 4).padding(.top, 8)
    }

    func heading(_ text: String) -> some View {
        Text(text).font(.system(size: 11, weight: .bold, design: .rounded))
            .foregroundStyle(.white.opacity(0.6))
            .padding(.horizontal, 12).padding(.top, 16).padding(.bottom, 4)
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            HStack(spacing: 8) {
                Text("Chats").font(.system(size: 15, weight: .bold, design: .rounded)).foregroundStyle(.white)
                Spacer(minLength: 0)
                TempBadge(temp: model.temp, active: model.showTemp) {
                    let next = !model.showTemp
                    if next { model.showBatLog = false; model.showPair = false }
                    withAnimation(.spring(response: 0.34, dampingFraction: 0.78)) {
                        model.showTemp = next
                    }
                }
                .anchorPreference(key: TempBadgeAnchorKey.self, value: .bounds) { $0 }
                if !model.deployLevel.isEmpty {
                    Button {
                        if let u = URL(string: "https://github.com/chaelri/chaelri.github.io/actions") { NSWorkspace.shared.open(u) }
                    } label: {
                        Group {
                            if model.deployLevel == "run" {
                                TimelineView(.animation(minimumInterval: 1.0 / 15, paused: !model.chatVisible || model.lidClosed || model.deepQuiet || ProcessInfo.processInfo.isLowPowerModeEnabled)) { ctx in
                                    let deg = (ctx.date.timeIntervalSinceReferenceDate.truncatingRemainder(dividingBy: 0.9) / 0.9) * 360
                                    Circle()
                                        .trim(from: 0, to: 0.72)
                                        .stroke(Color(red: 1, green: 0.58, blue: 0.16), style: StrokeStyle(lineWidth: 2, lineCap: .round))
                                        .frame(width: 14, height: 14)
                                        .rotationEffect(.degrees(deg))
                                }
                            } else if model.deployLevel == "ok" {
                                Image(systemName: "checkmark.circle.fill")
                                    .symbolRenderingMode(.palette)
                                    .foregroundStyle(.white, Color(red: 0.13, green: 0.55, blue: 0.28))
                                    .font(.system(size: 15, weight: .bold))
                            } else {
                                Image(systemName: "xmark.square.fill")
                                    .symbolRenderingMode(.palette)
                                    .foregroundStyle(.white, Color(red: 1, green: 0.42, blue: 0.36))
                                    .font(.system(size: 15, weight: .bold))
                            }
                        }
                        .frame(width: 24, height: 24)
                        .contentShape(Rectangle())
                    }
                    .buttonStyle(.plain)
                    .help(model.deployText.isEmpty ? "GitHub Pages deploy" : "GitHub Pages: \(model.deployText)")
                    .accessibilityLabel(model.deployText.isEmpty ? "GitHub Pages deploy" : model.deployText)
                }
                Button { model.showTemp = false; model.showBatLog = true } label: {
                    ZStack(alignment: .bottomTrailing) {
                        Image(systemName: "battery.75percent").font(.system(size: 14, weight: .bold))
                            .foregroundStyle(.white.opacity(0.8))
                        Image(systemName: "waveform.path.ecg").font(.system(size: 7, weight: .bold))
                            .foregroundStyle(.white)
                            .padding(2).background(Circle().fill(.black))
                            .offset(x: 3, y: 3)
                    }
                    .frame(width: 24, height: 24)
                    .contentShape(Rectangle())
                }
                .buttonStyle(.plain)
                .help("Battery log")
                .accessibilityLabel("Battery log")
                Button { model.showTemp = false; model.showPair = true } label: {
                    Image(systemName: "iphone").font(.system(size: 12, weight: .bold))
                        .foregroundStyle(model.remoteApproved && model.remoteOn ? Color(red: 0.30, green: 0.87, blue: 0.47) : .white.opacity(0.7))
                        .frame(width: 24, height: 24)
                        .background(Circle().fill(.white.opacity(0.12)))
                        .contentShape(Circle())
                }
                .buttonStyle(.plain)
                .help("Phone remote")
                .accessibilityLabel("Phone remote")
            }
            .padding(.horizontal, 12)
            .frame(height: 40)
            .background(DragHandle())
            cometRow
            providerToggle
            statusCard
            ScrollView {
                VStack(alignment: .leading, spacing: 4) {
                    heading("Open")
                    let liveChats = model.live.filter { model.hidden[$0.id] == nil }
                    if liveChats.isEmpty && model.externalChats.isEmpty {
                        Text("No open chats").font(.system(size: 12, design: .rounded))
                            .foregroundStyle(.white.opacity(0.6)).padding(.horizontal, 12)
                    }
                    ForEach(liveChats, id: \.id) { l in
                        let v = Viewing(id: l.id, name: l.name, folder: l.folder, pids: l.pids, transcript: l.transcript)
                        row(id: l.id, title: l.name, detail: l.detail, selected: model.viewing?.id == l.id && !model.showCometLog, provider: 0, doubleAction: { popOut(v) }, closeAction: { closeChat(l.id, false) }) {
                            model.showCometLog = false
                            open(v)
                        }
                    }
                    ForEach(model.externalChats.reversed()) { ext in
                        let pids = model.externalPids[ext.id] ?? []
                        let tlw = tlwPages(for: pids, conv: ext.thread ?? ext.id).first
                        let waitingTlw = tlw != nil && tlw?.keep == false
                        let gemini = ext.provider == 2
                        let busy = model.externalStarted[ext.id] != nil && (gemini || !waitingTlw)
                        let isSonnet = ext.modelId?.hasPrefix("claude") == true
                        let base = busy ? "Thinking" : waitingTlw ? "Waiting" : "Idle"
                        let shellCount = model.externalShells[ext.id]?.count ?? 0
                        row(id: ext.id, title: ext.chat.name, detail: shellCount > 0 ? base + " · " + shellNote(shellCount) : base,
                            selected: model.viewing?.id == ext.id && !model.showCometLog, provider: ext.provider, sonnet: isSonnet, doubleAction: { popOut(ext.chat) }, closeAction: { closeChat(ext.id, true) }) {
                            model.showCometLog = false
                            open(ext.chat)
                        }
                    }
                }
                .padding(.bottom, 16)
            }
            .scrollIndicators(.never)
        }
        .padding(8)
        .padding(.top, 8)
        .frame(width: 280)
        .onAppear(perform: load)
        .onChange(of: model.live.map { $0.id }) { load() }
        .onChange(of: model.provider) { lists.allPast = false; load() }
        .onChange(of: model.externalChats.map { $0.id + ($0.thread ?? "") }) { load() }
    }
}

// Pressing here moves the window.
struct DragHandle: NSViewRepresentable {
    final class Grip: NSView {
        override func resetCursorRects() {
            addCursorRect(bounds, cursor: .openHand)
        }
        override func updateTrackingAreas() {
            super.updateTrackingAreas()
            trackingAreas.forEach(removeTrackingArea)
            addTrackingArea(NSTrackingArea(rect: bounds, options: [.mouseEnteredAndExited, .cursorUpdate, .activeAlways], owner: self, userInfo: nil))
            window?.invalidateCursorRects(for: self)
        }
        override func cursorUpdate(with event: NSEvent) { NSCursor.openHand.set() }
        override func mouseEntered(with event: NSEvent) { NSCursor.openHand.set() }
        override func mouseExited(with event: NSEvent) { NSCursor.arrow.set() }
        override func mouseDown(with event: NSEvent) {
            NSCursor.closedHand.set()
            window?.performDrag(with: event)
            NSCursor.openHand.set()
        }
        override func acceptsFirstMouse(for event: NSEvent?) -> Bool { true }
    }
    func makeNSView(context: Context) -> Grip { Grip() }
    func updateNSView(_ view: Grip, context: Context) {}
}

struct ChatView: View {
    @ObservedObject var model: Coding
    let session: Viewing
    let send: () -> Void
    let close: () -> Void
    let end: () -> Void
    let expand: () -> Void
    var popOut: (() -> Void)? = nil

    var waiting: Live? { model.live.first { $0.id == session.id && $0.state == "waiting" } }
    var working: Live? {
        if session.codex, let began = model.codexStarted {
            return Live(id: session.id, state: "working", detail: model.externalDetail[session.id] ?? "Thinking", name: session.name,
                        folder: session.folder, pids: [], transcript: "", at: began.timeIntervalSince1970)
        }
        return model.live.first { $0.id == session.id && $0.state == "working" }
    }
    var accent: Color { session.codex ? model.externalTint : claudeOrange }
    // Claude Code logs every message as queued for a moment, even when idle; only show it as queued while Claude is busy.
    var queued: [Message] { session.codex ? model.codexQueue : working == nil ? [] : model.messages.filter { $0.kind == .queued } }

    // Esc in the terminal: Claude drops what it is doing and takes the queued messages.
    func skip() {
        if session.codex {
            if !model.codexInterrupted, let process = model.codexProcess, process.isRunning {
                model.codexInterrupted = true
                process.interrupt()
            }
            return
        }
        if working == nil && waiting == nil { return }
        // Same lookup as sending: the session's live pids, not the ones saved when the chip appeared
        // (stale pids made Send now say "Not sent" while the message itself had gone through).
        let saved = model.live.first { $0.id == session.id }?.pids ?? session.pids
        let pids = saved.filter { kill(pid_t($0), 0) == 0 }
        if let pid = Headless.shared.pid(of: session.id) ?? Headless.shared.owns(pids) {
            if !Headless.shared.interrupt(pid) { model.failed = true }
            return
        }
        handOff("interrupt.json", ["pids": pids.isEmpty ? saved : pids]) { sent in if !sent { model.failed = true } }
    }

    var queueList: some View {
        VStack(alignment: .trailing, spacing: 4) {
            HStack(spacing: 8) {
                Text(queued.count > 3 ? "Queued next, \(queued.count - 3) more below these" : "Queued next")
                    .foregroundStyle(.white.opacity(0.6))
                if working != nil && queued.contains(where: { !isBtwText($0.text) }) {
                    Button(session.codex && model.codexInterrupted ? "Stopping…" : "Send now · Ctrl+C", action: skip)
                        .buttonStyle(PillButton(fill: accent))
                        .disabled(session.codex && model.codexInterrupted)
                }
            }
            .font(.system(size: 11, weight: .bold, design: .rounded))
            ForEach(queued.prefix(3)) { m in
                HStack(spacing: 6) {
                    ForEach(m.images, id: \.self) { path in
                        if let pic = NSImage(contentsOfFile: path) {
                            Button { Viewer.show(path) } label: {
                                Image(nsImage: pic).resizable().scaledToFill()
                                    .frame(width: 22, height: 22)
                                    .clipShape(RoundedRectangle(cornerRadius: 6, style: .continuous))
                            }
                            .buttonStyle(.plain)
                            .accessibilityLabel("Open queued photo")
                        }
                    }
                    Text(m.text.isEmpty ? (m.images.count > 1 ? "\(m.images.count) photos" : "Photo") : m.text).lineLimit(1)
                        .font(term(11)).foregroundStyle(.white.opacity(0.7))
                }
                .padding(.leading, m.images.isEmpty ? 12 : 4).padding(.trailing, 12).frame(height: 28)
                .overlay(Capsule().stroke(.white.opacity(0.3), style: StrokeStyle(lineWidth: 1, dash: [4])))
            }
        }
        .frame(maxWidth: .infinity, alignment: .trailing)
    }

    var body: some View {
        VStack(spacing: 8) {
            HStack(spacing: 8) {
                Text(session.name).lineLimit(1)
                    .font(.system(size: 13, weight: .bold, design: .rounded)).foregroundStyle(.white)
                    .allowsHitTesting(false)
                if !session.codex, case let n = contextTokens(session.transcript), n > 0 {
                    RollingText(text: n < 1000 ? "\(n) tokens" : String(format: "%.1fk tokens", Double(n) / 1000))
                        .allowsHitTesting(false)
                }
                if session.codex {
                    if false {
                    } else {
                        let chatModelId = model.externalIndex(session.id).flatMap { model.externalChats[$0].modelId }
                        let headerModel = model.geminiSelected ? (AgyCLI.choices.first { $0.0 == chatModelId }?.1 ?? model.externalModel) : model.externalModel
                        Text(headerModel)
                            .font(term(11))
                            .foregroundStyle(.white)
                            .lineLimit(1)
                            .help("Type /fast to toggle Fast Mode for the next turn")
                    }
                }
                if let l = waiting {
                    Text(l.detail).lineLimit(1)
                        .font(.system(size: 11, weight: .medium, design: .rounded))
                        .foregroundStyle(l.state == "waiting" ? Color(red: 1.0, green: 0.76, blue: 0.28) : claudeOrange)
                }
                Spacer(minLength: 0)
                if let popOut {
                    Button(action: popOut) {
                        Image(systemName: "pip.enter").font(.system(size: 10, weight: .bold))
                            .foregroundStyle(.white.opacity(0.7))
                            .frame(width: 24, height: 24)
                            .background(Circle().fill(.white.opacity(0.14)))
                    }
                    .buttonStyle(.plain)
                    .help("Pop out floating window")
                    .accessibilityLabel("Pop out")
                }
                Button(action: close) {
                    Image(systemName: "minus").font(.system(size: 10, weight: .bold))
                        .foregroundStyle(.white.opacity(0.7))
                        .frame(width: 24, height: 24)
                        .background(Circle().fill(.white.opacity(0.14)))
                }
                .buttonStyle(.plain)
                .accessibilityLabel("Minimize")
                // Ending is for good, so it takes two clicks: the first turns the x into a red "Click again to end" pill for 3s.
                Button {
                    if model.confirmEnd { model.confirmEnd = false; end(); return }
                    withAnimation(.easeOut(duration: 0.15)) { model.confirmEnd = true }
                    DispatchQueue.main.asyncAfter(deadline: .now() + 3) { withAnimation(.easeOut(duration: 0.15)) { model.confirmEnd = false } }
                } label: {
                    HStack(spacing: 6) {
                        Image(systemName: "xmark").font(.system(size: 10, weight: .bold))
                        if model.confirmEnd { Text("End chat?").font(.system(size: 11, weight: .bold, design: .rounded)).fixedSize() }
                    }
                    .foregroundStyle(model.confirmEnd ? .white : .white.opacity(0.7))
                    .padding(.horizontal, model.confirmEnd ? 10 : 0)
                    .frame(minWidth: 24, minHeight: 24)
                    .background(Capsule().fill(model.confirmEnd ? Color(red: 1.0, green: 0.42, blue: 0.36) : .white.opacity(0.14)))
                    .contentShape(Capsule())
                    .fixedSize()   // never squeezed: the title truncates instead
                }
                .buttonStyle(.plain)
                .layoutPriority(2)
                .accessibilityLabel(model.confirmEnd ? "Click again to end the chat" : "End chat")
                .help("Double-click to end this chat (minimize keeps it)")
            }
            .frame(height: 28)
            .background(DragHandle())
            // Full screen: title and buttons span the window, the conversation keeps a readable column in the middle.
            VStack(spacing: 8) {
            ScrollViewReader { scroll in
                ScrollView {
                    // Not lazy: a lazy stack jumped to the end before its rows were drawn, leaving it black.
                    VStack(alignment: .leading, spacing: 8) {
                        let runs = Array(folded(model.messages).suffix(80))
                        ForEach(runs) { run in
                            Group {
                                if run.tools { ToolRun(messages: run.messages, live: working != nil && run.id == runs.last?.id) }
                                else { MessageView(message: run.messages[0], accent: accent) }
                            }.modifier(Rise(id: run.id))
                        }
                        ForEach(model.outbox.filter { $0.session == session.id }) { sent in
                            VStack(alignment: .trailing, spacing: 4) {
                                MessageView(message: Message(id: sent.id.uuidString, kind: .me, text: sent.text.isEmpty ? "Image" : sent.text))
                                    .opacity(0.6).modifier(Rise(id: sent.id.uuidString, always: true))
                                if working != nil {
                                    Button("Send now", action: skip)
                                        .buttonStyle(PillButton(fill: accent))
                                        .font(.system(size: 11, weight: .bold, design: .rounded))
                                }
                            }
                            .frame(maxWidth: .infinity, alignment: .trailing)
                        }
                        Color.clear.frame(height: 1).id("end")
                    }
                    .padding(.trailing, 24)   // clear of the scrollbar
                    .padding(.top, 32)   // the first message sits below the fade
                }
                .coordinateSpace(name: "chat")   // open tool runs measure against it to pin their header
                .mask(VStack(spacing: 0) {   // text fades out under the title
                    LinearGradient(colors: [.clear, .black], startPoint: .top, endPoint: .bottom).frame(height: 32)
                    Color.black
                })
                .defaultScrollAnchor(.bottom)
                .overlay {
                    if model.messages.isEmpty {
                        if session.codex {
                            HStack(spacing: 16) {
                                let chatModelId = model.externalIndex(session.id).flatMap { model.externalChats[$0].modelId }
                                let isSonnet = model.geminiSelected && (chatModelId?.hasPrefix("claude") ?? AgyCLI.isClaude)
                                let modelLabel = AgyCLI.choices.first { $0.0 == chatModelId }?.1 ?? AgyCLI.modelLabel
                                if isSonnet {
                                    ZStack(alignment: .bottomTrailing) {
                                        Image(nsImage: geminiLogo()).resizable().scaledToFit()
                                            .frame(width: 34, height: 34).opacity(0.7)
                                        Image(nsImage: agentLogo(codex: false)).resizable().scaledToFit()
                                            .frame(width: 18, height: 18)
                                            .padding(3).background(Circle().fill(.black))
                                            .offset(x: 8, y: 6)
                                    }
                                    .frame(width: 42, height: 40)
                                } else {
                                    Image(nsImage: model.externalLogo).resizable().scaledToFit()
                                        .frame(width: 28, height: 28).opacity(0.7)
                                }
                                VStack(alignment: .leading, spacing: 4) {
                                    let ver = model.geminiSelected ? (model.agyVersion ?? AgyCLI.version) : (model.codexVersion ?? "")
                                    let title = model.geminiSelected ? (isSonnet ? "Claude Sonnet 5.5 via Gemini" : "Google Gemini") : "OpenAI Codex"
                                    Text(title + (ver.isEmpty ? "" : " (v" + ver + ")")).bold()
                                    Text(model.geminiSelected ? (isSonnet ? "Antigravity CLI · " : "") + modelLabel : model.externalModel)
                                        .foregroundStyle(.secondary)
                                    Text((session.folder as NSString).abbreviatingWithTildeInPath)
                                        .foregroundStyle(.secondary)
                                }
                                .font(term(12))
                            }
                        } else {
                            Welcome(session: session)
                        }
                    }
                }
                .onAppear { for wait in [0.0, 0.3, 0.8] { DispatchQueue.main.asyncAfter(deadline: .now() + wait) { scroll.scrollTo("end", anchor: .bottom) } } }   // a new window lays out late
                .onChange(of: model.outbox.count) { DispatchQueue.main.async { scroll.scrollTo("end", anchor: .bottom) } }
                // Full screen <-> small window rewraps every message; stay at the end instead of landing mid-chat.
                .onChange(of: model.expanded) { for wait in [0.0, 0.25, 0.5] { DispatchQueue.main.asyncAfter(deadline: .now() + wait) { scroll.scrollTo("end", anchor: .bottom) } } }
                .onChange(of: model.messages) { DispatchQueue.main.async { scroll.scrollTo("end", anchor: .bottom) } }
            }
            let convId = model.externalChats.first(where: { $0.id == session.id })?.thread ?? session.id
            let tlwAll = tlwPages(for: tlwPids(session.id, (model.live.first(where: { $0.id == session.id })?.pids ?? []) + session.pids + (model.externalPids[session.id] ?? [])), conv: convId)
            let waitingPicker = tlwAll.first?.keep == false
            let isGeminiChat = session.codex && model.externalChats.first(where: { $0.id == session.id })?.provider == 2
            if let l = working, !(session.codex && !isGeminiChat && waitingPicker) {
                // As the terminal puts it: verb, then time, tokens and what it is on.
                let turn = turnSoFar(session.transcript)
                let start = turn.start ?? l.at
                let isGemini = session.codex && model.externalChats.first(where: { $0.id == session.id })?.provider == 2
                let verbs = ["Spelunking", "Churning", "Brewing", "Cogitating", "Baking", "Cooking", "Crunching", "Clauding"]
                let verb = session.codex ? (model.codexInterrupted ? "Stopping" : (isGemini ? "Reasoning" : "Thinking")) : verbs[Int(start) % verbs.count]
                let paused = !model.chatVisible || model.lidClosed || model.deepQuiet
                Group {
                    if session.codex {
                        AntigravityWorkLine(verb: verb, start: start, tokens: turn.tokens, detail: l.detail, codex: !isGemini, paused: paused)
                    } else {
                        ClaudeWorkLine(verb: verb, start: start, tokens: turn.tokens, detail: l.detail, accent: accent, paused: paused)
                    }
                }
                .font(term(12))
                .frame(height: 20)
            }
            let jobs = model.live.first(where: { $0.id == session.id })?.jobs ?? model.externalShells[session.id] ?? []
            if !jobs.isEmpty {
                ShellsLine(count: jobs.count, jobs: jobs, open: $model.shellsOpen, onDismiss: {
                    let thread = model.externalChats.first(where: { $0.id == session.id })?.thread
                    dismissCompletedProgress(ids: [session.id, thread].compactMap { $0 })
                    model.externalShells[session.id] = nil
                })
            }
            // Live tlw pages: horizontal pill strip above Reply (the phone gets the same strip with Wi-Fi links).
            if !tlwAll.isEmpty {
                ScrollView(.horizontal, showsIndicators: false) {
                    HStack(spacing: 8) {
                        ForEach(tlwAll) { page in
                            if let here = URL(string: page.url.replacingOccurrences(of: #"//[0-9.]+:"#, with: "//127.0.0.1:", options: .regularExpression)) {
                                Button { NSWorkspace.shared.open(here) } label: {
                                    HStack(spacing: 6) {
                                        Image(systemName: "globe")
                                            .font(.system(size: 11, weight: .semibold))
                                            .foregroundStyle(page.keep ? .white.opacity(0.75) : accent)
                                        Text(page.title).font(.system(size: 12, weight: .bold, design: .rounded)).lineLimit(1)
                                    }
                                    .foregroundStyle(.white)
                                    .padding(.horizontal, 12)
                                    .frame(height: 32)
                                    .background(Capsule().fill(.white.opacity(0.14)))
                                }
                                .buttonStyle(.plain)
                            }
                        }
                    }
                }
                .frame(height: 34)
            }
            if !queued.isEmpty { queueList }
            // Typed text plus Return into a permission prompt would answer it, so no box while one is up.
            if let ask = model.asks.first(where: { session.pids.contains($0.pid) }) {
                ViewThatFits(in: .vertical) {   // many options scroll instead of pushing the chat out
                    AskCard(model: model, ask: ask)
                    ScrollView { AskCard(model: model, ask: ask) }
                }
                .frame(maxHeight: 280)
            } else if (waiting != nil && Headless.shared.owns(session.pids) == nil) || (session.pids.isEmpty && !session.codex) {
                Text("Answer this one in the terminal")
                    .font(.system(size: 12, weight: .medium, design: .rounded))
                    .foregroundStyle(.white.opacity(0.6))
                    .frame(height: 28)
            } else {
                ReplyField(model: model, send: send, cancel: close, open: nil, skip: skip, escInterrupts: true)
            }
            }
            .frame(maxWidth: model.expanded ? 920 : .infinity)
        }
        .padding([.horizontal, .bottom], 24)
        .padding(.top, 12)   // the 32pt title row adds its own air
        .background(alignment: .top) { DragHandle().frame(height: 44) }   // the padding above the title drags too
        .environment(\.colorScheme, .dark)
    }

    // Ending closes the Claude session for good, so it asks first. Esc cancels, Return ends.
    var endConfirm: some View {
        ZStack {
            Color.black.opacity(0.3).contentShape(Rectangle()).onTapGesture { model.confirmEnd = false }
            VStack(alignment: .leading, spacing: 16) {
                Text("End this chat?")
                    .font(.system(size: 16, weight: .bold, design: .rounded)).foregroundStyle(.white)
                Text("This closes the Claude session. Minimize instead if you want to come back to it.")
                    .font(.system(size: 12, weight: .medium, design: .rounded))
                    .foregroundStyle(.white.opacity(0.7))
                    .fixedSize(horizontal: false, vertical: true)
                HStack(spacing: 8) {
                    Spacer(minLength: 0)
                    Button { model.confirmEnd = false } label: {
                        Text("Cancel").foregroundStyle(.white)
                            .padding(.horizontal, 16).frame(height: 32)
                            .glassEffect(.regular.interactive(), in: Capsule())
                    }
                    .buttonStyle(.plain)
                    .keyboardShortcut(.cancelAction)
                    Button { model.confirmEnd = false; end() } label: {
                        Text("End chat").foregroundStyle(.white)
                            .padding(.horizontal, 16).frame(height: 32)
                            .glassEffect(.regular.tint(accent).interactive(), in: Capsule())
                    }
                    .buttonStyle(.plain)
                    .keyboardShortcut(.defaultAction)
                }
                .font(.system(size: 12, weight: .bold, design: .rounded))
            }
            .padding(24)
            .frame(maxWidth: 320)
            .glassEffect(.regular.tint(.black.opacity(0.35)), in: RoundedRectangle(cornerRadius: 24, style: .continuous))
        }
    }
}

// The typing area: Return sends, Shift+Return is a new line, Cmd or Ctrl+V takes a copied picture.
final class Area: NSTextView {
    var onImage: (String) -> Void = { _ in }
    var onSkip: () -> Void = {}
    var onWidthChange: () -> Void = {}

    override func setFrameSize(_ newSize: NSSize) {
        let widthChanged = abs(frame.width - newSize.width) > 0.5
        super.setFrameSize(newSize)
        if widthChanged { onWidthChange() }
    }

    // One-line text is 1px taller than the 34pt box, so every click scrolled the box by that pixel and the text jumped.
    // Only scroll when the text really overflows the visible area.
    override func scrollRangeToVisible(_ range: NSRange) {
        guard let clip = enclosingScrollView?.contentView, frame.height > clip.bounds.height + 4 else {
            enclosingScrollView?.contentView.scroll(to: .zero)
            return
        }
        super.scrollRangeToVisible(range)
    }

    override func keyDown(with event: NSEvent) {
        if event.modifierFlags.contains(.control) && event.charactersIgnoringModifiers == "v" { paste(nil); return }
        if event.modifierFlags.contains(.control) && event.charactersIgnoringModifiers == "c" { onSkip(); return }
        super.keyDown(with: event)
    }

    override func paste(_ sender: Any?) {
        let board = NSPasteboard.general
        let kinds = ["png", "jpg", "jpeg", "gif", "webp", "heic", "tiff"]
        let files = (board.readObjects(forClasses: [NSURL.self], options: [.urlReadingFileURLsOnly: true]) as? [URL] ?? [])
            .filter { kinds.contains($0.pathExtension.lowercased()) }
        // A copied picture file, or a screenshot (picture and no text). Anything with text is text.
        let source: NSImage? = files.first.flatMap { NSImage(contentsOf: $0) }
            ?? (board.string(forType: .string) == nil ? NSImage(pasteboard: board) : nil)
        guard let tiff = source?.tiffRepresentation,
              let png = NSBitmapImageRep(data: tiff)?.representation(using: .png, properties: [:]) else {
            pasteAsPlainText(sender)
            return
        }
        let folder = blingDir + "/pastes"
        try? FileManager.default.createDirectory(atPath: folder, withIntermediateDirectories: true)
        let path = folder + "/paste-\(Int(Date().timeIntervalSince1970 * 1000)).png"
        if (try? png.write(to: URL(fileURLWithPath: path))) != nil { onImage(path) }
    }
}

struct TextArea: NSViewRepresentable {
    @ObservedObject var model: Coding
    let send: () -> Void
    let cancel: () -> Void
    let skip: () -> Void
    var escInterrupts = false

    final class Link: NSObject, NSTextViewDelegate {
        var area: TextArea
        init(_ area: TextArea) { self.area = area }

        func fit(_ view: NSTextView) {
            guard view.bounds.width > 40,
                  let layout = view.layoutManager,
                  let box = view.textContainer else { return }
            let targetWidth = max(1, view.bounds.width - view.textContainerInset.width * 2)
            if abs(box.containerSize.width - targetWidth) > 0.5 {
                box.containerSize = NSSize(width: targetWidth, height: .greatestFiniteMagnitude)
            }
            layout.ensureLayout(for: box)
            let height = min(120, max(34, layout.usedRect(for: box).height.rounded(.up) + 20))
            if area.model.fieldHeight != height { DispatchQueue.main.async { self.area.model.fieldHeight = height } }
        }
        func textDidChange(_ note: Notification) {
            guard let view = note.object as? NSTextView else { return }
            area.model.draft = view.string
            fit(view)
        }
        func textView(_ view: NSTextView, doCommandBy command: Selector) -> Bool {
            if command == #selector(NSResponder.cancelOperation(_:)) { if area.escInterrupts { area.skip() } else { area.cancel() }; return true }
            if command == #selector(NSResponder.insertTab(_:)), let target = slashAutocompleteTarget(view.string, includeNeon: area.model.isGeminiHydrogenSession, includeOpus: area.model.provider == 0 || area.model.isGeminiSonnetSession, includePlan: area.model.provider == 0 || area.model.provider == 2, includeAstra: area.model.provider == 1) {
                view.string = "/\(target) "
                area.model.draft = view.string
                fit(view)
                return true
            }
            if command != #selector(NSResponder.insertNewline(_:)) { return false }
            if NSApp.currentEvent?.modifierFlags.contains(.shift) == true { view.insertNewlineIgnoringFieldEditor(nil) }
            else {
                area.send()
                // Empty the box here too; the SwiftUI update alone has left sent text behind.
                if view.string != area.model.draft { view.string = area.model.draft; fit(view) }
            }
            return true
        }
    }
    func makeCoordinator() -> Link { Link(self) }

    func makeNSView(context: Context) -> NSScrollView {
        let view = Area(frame: NSRect(x: 0, y: 0, width: 600, height: 34))
        view.delegate = context.coordinator
        view.isRichText = false
        view.allowsUndo = true
        view.drawsBackground = false
        view.font = NSFont(name: "Menlo", size: 12)
        view.textColor = .white
        view.insertionPointColor = .white
        view.textContainerInset = NSSize(width: 6, height: 10)
        view.autoresizingMask = [.width]
        view.isHorizontallyResizable = false
        view.isVerticallyResizable = true
        view.minSize = NSSize(width: 0, height: 34)
        view.maxSize = NSSize(width: CGFloat.greatestFiniteMagnitude, height: CGFloat.greatestFiniteMagnitude)
        view.textContainer?.widthTracksTextView = true
        view.string = model.draft
        let model = self.model
        view.onImage = { [weak view] path in
            model.images.append(path)
            view?.insertText("[Image #\(model.images.count)] ", replacementRange: view?.selectedRange() ?? NSRange())
        }
        view.onSkip = skip
        let coord = context.coordinator
        view.onWidthChange = { [weak view, weak coord] in
            guard let view, let coord else { return }
            coord.fit(view)
        }
        let scroll = NSScrollView()
        scroll.hasVerticalScroller = false
        scroll.hasHorizontalScroller = false
        scroll.drawsBackground = false
        scroll.documentView = view
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.1) { view.window?.makeFirstResponder(view) }
        context.coordinator.fit(view)
        return scroll
    }

    func sizeThatFits(_ proposal: ProposedViewSize, nsView: NSScrollView, context: Context) -> CGSize? {
        guard let w = proposal.width, let h = proposal.height else { return nil }
        return CGSize(width: w, height: h)
    }

    func updateNSView(_ scroll: NSScrollView, context: Context) {
        context.coordinator.area = self
        guard let view = scroll.documentView as? Area else { return }
        view.onSkip = skip
        if view.string != model.draft { view.string = model.draft; context.coordinator.fit(view) }
    }
}

func slashAutocompleteTarget(_ draft: String, includeNeon: Bool = false, includeOpus: Bool = false, includePlan: Bool = false, includeAstra: Bool = false) -> String? {
    guard draft.range(of: #"^/[a-z]*$"#, options: [.regularExpression, .caseInsensitive]) != nil else { return nil }
    let q = String(draft.dropFirst()).lowercased()
    if includeNeon && (q == "n" || (q.count > 0 && "neon".hasPrefix(q))) { return "neon" }
    if includePlan && !q.isEmpty && "plan".hasPrefix(q) { return "plan" }
    if q.isEmpty || "deep".hasPrefix(q) { return "deep" }
    if includeOpus && "opus".hasPrefix(q) { return "opus" }
    if includeAstra && !q.isEmpty && "astra".hasPrefix(q) { return "astra" }
    if "btw".hasPrefix(q) { return "btw" }
    if includeNeon && q.isEmpty { return "neon" }
    if includePlan && q.isEmpty { return "plan" }
    return nil
}

struct ReplyField: View {
    @ObservedObject var model: Coding
    @ObservedObject var voice = VoiceRec.shared
    @StateObject private var mic = MicKey()   // @State needs Xcode's macro plugin
    var voiceID: String { mic.id }
    let send: () -> Void
    let cancel: () -> Void
    let open: (() -> Void)?
    var skip: () -> Void = {}
    var escInterrupts = false

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            if model.failed {
                Text("Not sent. Press Return to try again")
                    .font(.system(size: 11, weight: .bold, design: .rounded))
                    .foregroundStyle(Color(red: 1.0, green: 0.42, blue: 0.36))
                    .frame(height: 16)
            }
            if !model.images.isEmpty {
                HStack(spacing: 8) {
                    ForEach(Array(model.images.enumerated()), id: \.element) { i, path in
                        HStack(spacing: 6) {
                            Button { Viewer.show(path) } label: {
                            HStack(spacing: 6) {
                            Image(nsImage: NSImage(contentsOfFile: path) ?? NSImage())
                                .resizable().aspectRatio(contentMode: .fill)
                                .frame(width: 40, height: 32).clipShape(RoundedRectangle(cornerRadius: 5))
                            Text("Image #\(i + 1)").font(.system(size: 11, weight: .medium)).foregroundStyle(.white)
                            }
                            .contentShape(Rectangle())
                            }
                            .buttonStyle(.plain).help("Show full screen")
                            Button {
                                var text = model.draft.replacingOccurrences(of: "[Image #\(i + 1)] ", with: "")
                                    .replacingOccurrences(of: "[Image #\(i + 1)]", with: "")
                                for n in stride(from: i + 2, through: model.images.count, by: 1) {
                                    text = text.replacingOccurrences(of: "[Image #\(n)]", with: "[Image #\(n - 1)]")
                                }
                                model.draft = text
                                model.images.removeAll { $0 == path }
                            } label: {
                                Image(systemName: "xmark").font(.system(size: 9, weight: .bold))
                                    .foregroundStyle(.white.opacity(0.6)).frame(width: 20, height: 20).contentShape(Rectangle())
                            }
                            .buttonStyle(.plain).accessibilityLabel("Remove image")
                        }
                        .padding(4)
                        .background(RoundedRectangle(cornerRadius: 8).fill(.white.opacity(0.1)))
                    }
                }
                .frame(height: 40)
            }
            if let target = slashAutocompleteTarget(model.draft, includeNeon: model.isGeminiHydrogenSession, includeOpus: model.provider == 0 || model.isGeminiSonnetSession, includePlan: model.provider == 0 || model.provider == 2, includeAstra: model.provider == 1) {
                let q = String(model.draft.dropFirst()).lowercased()
                HStack(spacing: 8) {
                    if (model.provider == 0 || model.provider == 2) && (q.isEmpty || "plan".hasPrefix(q)) {
                        Button { model.draft = "/plan " } label: {
                            Text("/plan").font(.system(size: 12, weight: .bold, design: .rounded)).foregroundStyle(.white)
                                .padding(.horizontal, 12).frame(height: 24)
                                .background(Capsule().fill(planGradient))
                        }
                        .buttonStyle(.plain)
                    }
                    if q.isEmpty || "deep".hasPrefix(q) {
                        Button { model.draft = "/deep " } label: {
                            Text("/deep").font(.system(size: 12, weight: .bold, design: .rounded)).foregroundStyle(.white)
                                .padding(.horizontal, 12).frame(height: 24)
                                .background(Capsule().fill(deepGradient))
                        }
                        .buttonStyle(.plain)
                    }
                    if q.isEmpty || "btw".hasPrefix(q) {
                        Button { model.draft = "/btw " } label: {
                            Text("/btw").font(.system(size: 12, weight: .bold, design: .rounded)).foregroundStyle(claudeOrange)
                                .padding(.horizontal, 12).frame(height: 24)
                                .background(Capsule().fill(claudeOrange.opacity(0.22)))
                        }
                        .buttonStyle(.plain)
                    }
                    if model.isGeminiHydrogenSession && (q.isEmpty || "neon".hasPrefix(q)) {
                        Button { model.draft = "/neon " } label: {
                            Text("/neon").font(.system(size: 12, weight: .bold, design: .rounded)).foregroundStyle(.white)
                                .padding(.horizontal, 12).frame(height: 24)
                                .background(Capsule().fill(neonGradient))
                        }
                        .buttonStyle(.plain)
                    }
                    if (model.provider == 0 || model.isGeminiSonnetSession) && (q.isEmpty || "opus".hasPrefix(q)) {
                        Button { model.draft = "/opus " } label: {
                            Text("/opus").font(.system(size: 12, weight: .bold, design: .rounded)).foregroundStyle(.white)
                                .padding(.horizontal, 12).frame(height: 24)
                                .background(Capsule().fill(opusGradient))
                        }
                        .buttonStyle(.plain)
                    }
                    if model.provider == 1 && (q.isEmpty || "astra".hasPrefix(q)) {
                        Button { model.draft = "/astra " } label: {
                            Text("/astra").font(.system(size: 12, weight: .bold, design: .rounded)).foregroundStyle(.white)
                                .padding(.horizontal, 12).frame(height: 24)
                                .background(Capsule().fill(astraGradient))
                        }
                        .buttonStyle(.plain)
                    }
                    Text("Tab to complete").font(.system(size: 11, weight: .medium, design: .rounded)).foregroundStyle(.white.opacity(0.45))
                    Spacer(minLength: 0)
                }
            }
            HStack(alignment: .top, spacing: 8) {
                TextArea(model: model, send: send, cancel: cancel, skip: skip, escInterrupts: escInterrupts)
                    .frame(maxWidth: .infinity).frame(height: model.fieldHeight)
                    .overlay(alignment: .topLeading) {
                        if model.draft.isEmpty {
                            Text("Reply (Shift+Return for a new line)").lineLimit(1)
                                .font(term(12)).foregroundStyle(.white.opacity(0.45))
                                .padding(.leading, 11).padding(.top, 10)
                                .allowsHitTesting(false)
                        } else if let target = slashAutocompleteTarget(model.draft, includeNeon: model.isGeminiHydrogenSession, includeOpus: model.provider == 0 || model.isGeminiSonnetSession, includePlan: model.provider == 0 || model.provider == 2, includeAstra: model.provider == 1) {
                            let suffix = String(target.dropFirst(max(0, model.draft.count - 1)))
                            HStack(spacing: 0) {
                                Text(model.draft).font(term(12)).foregroundStyle(.clear)
                                Text(suffix).font(term(12)).foregroundStyle(.white.opacity(0.42))
                            }
                            .lineLimit(1)
                            .padding(.leading, 11).padding(.top, 10)
                            .allowsHitTesting(false)
                        }
                    }
                    .background(RoundedRectangle(cornerRadius: 13, style: .continuous).fill(.white.opacity(0.14)))
                    .opacity(voice.owner == voiceID && voice.state != .idle ? 0 : 1)
                    .frame(height: voice.owner == voiceID && voice.state != .idle ? 0 : nil)
                    .overlay { if voice.owner == voiceID && voice.state != .idle { EmptyView() } }
                if voice.owner == voiceID && voice.state != .idle {
                    RecStrip(voice: voice)
                }
                // Mic only while the box is blank (spaces count as blank) or this box is recording.
                if model.draft.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty || voice.owner == voiceID {
                    MicButton(voice: voice, id: voiceID) { text in
                        model.draft = model.draft.isEmpty ? text : model.draft + " " + text
                        send()
                    }
                    .fixedSize()
                }
            }
        }
    }
}

// Voice: hold the mic and let go to send, or tap to start and tap again to stop. Two persistent whisper-servers:
// small-q5_1 (port 8179) for fast live preview while speaking, large-v3-turbo-q5_0 (port 8178) for final Taglish accuracy.
enum Whisper {
    static let queue = DispatchQueue(label: "island.whisper")
    static let liveQueue = DispatchQueue(label: "island.whisper.live")
    static let model = NSHomeDirectory() + "/whisper-models/ggml-large-v3-turbo-q5_0.bin"
    static let fastModel = NSHomeDirectory() + "/whisper-models/ggml-small-q5_1.bin"
    static let hint = "Claude in Chrome, cic, tlw, Karla, island, YouTube, Taglish: buksan mo, i-play, paki, ano, sige."
    static let port = 8178
    static let fastPort = 8179
    private static var procs: [Int: Process] = [:]
    private static var starting: Set<Int> = []
    static func bin(_ name: String) -> String { ["/opt/homebrew/bin/", "/usr/local/bin/"].map { $0 + name }.first { FileManager.default.isExecutableFile(atPath: $0) } ?? name }
    static func run(_ path: String, _ args: [String]) -> String {
        let p = Process(), out = Pipe()
        p.executableURL = URL(fileURLWithPath: path); p.arguments = args
        p.standardOutput = out; p.standardError = FileHandle.nullDevice
        guard (try? p.run()) != nil else { return "" }
        let data = out.fileHandleForReading.readDataToEndOfFile()
        p.waitUntilExit()
        return String(data: data, encoding: .utf8) ?? ""
    }
    static func clean(_ raw: String) -> String {
        raw.replacingOccurrences(of: #"\[[A-Z_ ]+\]|\((?:music|silence|inaudible)\)"#, with: "", options: [.regularExpression, .caseInsensitive])
            .split(whereSeparator: \.isWhitespace).joined(separator: " ")
    }
    private static func serverHealthy(_ p: Int) -> Bool {
        let out = run("/usr/bin/curl", ["-s", "-o", "/dev/null", "-w", "%{http_code}", "--max-time", "0.5", "http://127.0.0.1:\(p)/"])
        return out == "200" || out == "404" || out == "405"
    }
    private static func startOne(port p: Int, modelPath: String) {
        let q = p == fastPort ? liveQueue : queue
        q.async {
            guard FileManager.default.fileExists(atPath: modelPath) else { return }
            if serverHealthy(p) { return }
            if let proc = procs[p], proc.isRunning { return }
            if starting.contains(p) { return }
            starting.insert(p)
            let srv = Process()
            srv.executableURL = URL(fileURLWithPath: bin("whisper-server"))
            srv.arguments = ["-m", modelPath, "--host", "127.0.0.1", "--port", "\(p)", "-l", "auto", "-nt", "--prompt", hint]
            let vad = (modelPath as NSString).deletingLastPathComponent + "/ggml-silero-v5.1.2.bin"
            if FileManager.default.fileExists(atPath: vad) { srv.arguments! += ["--vad", "-vm", vad] }
            srv.standardOutput = FileHandle.nullDevice
            srv.standardError = FileHandle.nullDevice
            srv.terminationHandler = { _ in q.async { procs[p] = nil; starting.remove(p) } }
            do {
                try srv.run()
                procs[p] = srv
                for _ in 0..<40 {
                    Thread.sleep(forTimeInterval: 0.25)
                    if serverHealthy(p) { break }
                    if !srv.isRunning { break }
                }
            } catch {}
            starting.remove(p)
        }
    }
    static func ensureServer() {
        startOne(port: port, modelPath: model)
        startOne(port: fastPort, modelPath: fastModel)
    }
    private static func inferServer(_ wav: String, fast: Bool) -> String? {
        let p = (fast && FileManager.default.fileExists(atPath: fastModel)) ? fastPort : port
        if !serverHealthy(p) {
            if p == fastPort { startOne(port: fastPort, modelPath: fastModel) } else { startOne(port: port, modelPath: model) }
            return nil
        }
        let out = run("/usr/bin/curl", ["-s", "--max-time", fast ? "8" : "20", "http://127.0.0.1:\(p)/inference",
                                        "-F", "file=@\(wav)", "-F", "response_format=json",
                                        "-F", "temperature=0.0", "-F", "prompt=\(hint)"])
        guard let data = out.data(using: .utf8),
              let obj = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
              let text = obj["text"] as? String else { return nil }
        return clean(text)
    }
    // Copy an in-progress AVAudioRecorder WAV file and patch its RIFF/data sizes so Whisper can read it while recording.
    // macOS inserts a FLLR padding chunk before "data", so search for the real "data" marker instead of assuming offset 40.
    // Uses startOffset so live preview only transcribes the active chunk while earlier chunks stay committed in UI.
    static func snapshotWav(_ src: String, startOffset: Int = 0) -> (path: String, totalPcm: Int)? {
        guard let raw = try? Data(contentsOf: URL(fileURLWithPath: src)), raw.count > 64 else { return nil }
        let searchRange = 12..<min(raw.count, 8192)
        guard let marker = raw.range(of: Data("data".utf8), in: searchRange), marker.upperBound + 4 <= raw.count else { return nil }
        let pcmStart = marker.upperBound + 4
        let totalPcm = raw.count - pcmStart
        let offset = min(max(0, startOffset & ~1), totalPcm)
        let pcmBytes = totalPcm - offset
        guard pcmBytes >= 16000 else { return nil }   // wait for at least 0.5s of 16 kHz PCM16
        var data: Data
        if offset > 0 {
            data = Data(raw[0..<pcmStart])
            data.append(raw[(pcmStart + offset)..<raw.count])
        } else {
            data = raw
        }
        let total = UInt32(data.count - 8).littleEndian
        let body = UInt32(pcmBytes).littleEndian
        withUnsafeBytes(of: total) { data.replaceSubrange(4..<8, with: $0) }
        withUnsafeBytes(of: body) { data.replaceSubrange(marker.upperBound..<pcmStart, with: $0) }
        let tmp = NSTemporaryDirectory() + "island-snap-\(UUID().uuidString).wav"
        guard (try? data.write(to: URL(fileURLWithPath: tmp))) != nil else { return nil }
        return (tmp, totalPcm)
    }
    // Any audio file in, text out (fast live preview runs on liveQueue/small-q5_1; final runs on queue/large-v3-turbo).
    static func file(_ src: String, keep: Bool = false, fast: Bool = false, done: @escaping (String) -> Void) {
        let q = fast ? liveQueue : queue
        q.async {
            let wav = src.hasSuffix(".wav") ? src : src + ".wav"
            if wav != src { _ = run(bin("ffmpeg"), ["-y", "-loglevel", "error", "-i", src, "-ar", "16000", "-ac", "1", wav]) }
            let text: String
            if let hit = inferServer(wav, fast: fast) {
                text = hit
            } else if fast {
                text = ""
            } else {
                let raw = run(bin("whisper-cli"), ["-m", model, "-f", wav, "-l", "auto", "-nt", "-np", "--prompt", hint])
                text = clean(raw)
            }
            if !keep { try? FileManager.default.removeItem(atPath: src) }
            if wav != src { try? FileManager.default.removeItem(atPath: wav) }
            DispatchQueue.main.async { done(text) }
        }
    }
    static func data(_ data: Data, ext: String, fast: Bool = false, done: @escaping (String) -> Void) {
        let src = NSTemporaryDirectory() + "island-voice-\(UUID().uuidString).\(ext)"
        guard (try? data.write(to: URL(fileURLWithPath: src))) != nil else { return done("") }
        file(src, fast: fast, done: done)
    }
}

final class VoiceRec: ObservableObject {
    static let shared = VoiceRec()
    enum State { case idle, hold, locked, transcribing }
    @Published var state = State.idle
    @Published var owner: String?
    @Published var levels: [CGFloat] = []
    @Published var started = Date()
    @Published var cancelling = false
    @Published var blocked = false
    @Published var partial = ""
    private var recorder: AVAudioRecorder?
    private var timer: Timer?
    private var path = ""
    private var ticks = 0
    private var liveBusy = false
    private var gen = 0
    private var committed = ""
    private var lastChunk = ""
    private var windowStart = 0

    func begin(_ id: String) {
        switch AVCaptureDevice.authorizationStatus(for: .audio) {
        case .notDetermined: AVCaptureDevice.requestAccess(for: .audio) { _ in }; return   // the prompt; press again once allowed
        case .denied, .restricted: owner = id; blocked = true; state = .locked; return
        default: break
        }
        Whisper.ensureServer()
        path = NSTemporaryDirectory() + "island-voice-\(UUID().uuidString).wav"
        let settings: [String: Any] = [AVFormatIDKey: kAudioFormatLinearPCM, AVSampleRateKey: 16000, AVNumberOfChannelsKey: 1,
                                       AVLinearPCMBitDepthKey: 16, AVLinearPCMIsFloatKey: false, AVLinearPCMIsBigEndianKey: false]
        guard let r = try? AVAudioRecorder(url: URL(fileURLWithPath: path), settings: settings) else { return }
        r.isMeteringEnabled = true
        guard r.record() else { return }
        gen += 1; ticks = 0; liveBusy = false; partial = ""; committed = ""; lastChunk = ""; windowStart = 0
        recorder = r; owner = id; blocked = false; cancelling = false; levels = []; started = Date(); state = .hold
        let mine = gen
        let t = Timer(timeInterval: 0.09, repeats: true) { [weak self] _ in
            guard let self, let r = self.recorder else { return }
            r.updateMeters()
            let db = CGFloat(max(-50, r.averagePower(forChannel: 0)))
            self.levels.append(max(3, (db + 50) / 50 * 20))
            if self.levels.count > 120 { self.levels.removeFirst(self.levels.count - 120) }
            self.ticks += 1
            if self.ticks % 6 == 0, !self.liveBusy, !self.cancelling, let snap = Whisper.snapshotWav(self.path, startOffset: self.windowStart) {
                self.liveBusy = true
                let chunkStart = self.windowStart
                Whisper.file(snap.path, fast: true) { [weak self] text in
                    guard let self else { return }
                    self.liveBusy = false
                    guard self.gen == mine && (self.state == .hold || self.state == .locked) else { return }
                    if !text.isEmpty {
                        self.lastChunk = text
                        self.partial = self.committed.isEmpty ? text : self.committed + " " + text
                    }
                    // Every 10 seconds, commit this chunk so preview stays fast with zero cropping of earlier words.
                    if snap.totalPcm - chunkStart >= 320_000, !self.lastChunk.isEmpty {
                        self.committed = self.committed.isEmpty ? self.lastChunk : self.committed + " " + self.lastChunk
                        self.lastChunk = ""
                        self.windowStart = snap.totalPcm
                    }
                }
            }
            if Date().timeIntervalSince(self.started) > 300 { self.state = .locked }   // 5 minutes max: stop button waits
        }
        RunLoop.main.add(t, forMode: .common); timer = t
    }
    func cancel() {
        gen += 1; liveBusy = false; partial = ""; committed = ""; lastChunk = ""; windowStart = 0
        timer?.invalidate(); recorder?.stop(); recorder = nil
        try? FileManager.default.removeItem(atPath: path)
        state = .idle; owner = nil; blocked = false; cancelling = false
    }
    func finish(_ send: @escaping (String) -> Void) {
        guard !blocked, let r = recorder else { return cancel() }
        let long = Date().timeIntervalSince(started) > 0.4
        timer?.invalidate(); r.stop(); recorder = nil
        guard long else { return cancel() }
        gen += 1; let mine = gen; liveBusy = false
        state = .transcribing
        Whisper.file(path) { [weak self] text in
            guard let self, self.gen == mine else { return }
            self.state = .idle; self.owner = nil; self.partial = ""
            if !text.isEmpty { send(text) }
        }
    }
}

// "2 shells running in the background"; click to open one row per shell: how long, and what it is doing.
struct ShellsLine: View {
    let count: Int
    let jobs: [ShellJob]
    @Binding var open: Bool
    var onDismiss: (() -> Void)? = nil
    @StateObject private var hover = Hovered()
    private var activeProgress: ShellProgress? { jobs.compactMap(\.progress).first }
    var body: some View {
        let prog = activeProgress
        let pct = max(0, min(100, prog?.pct ?? 0))
        let done = pct >= 100
        let borderColor = Color(red: 0.83, green: 0.83, blue: 0.85)
        let fillColor = done ? Color(red: 0.29, green: 0.87, blue: 0.50) : Color(red: 0.89, green: 0.89, blue: 0.91)
        VStack(alignment: .leading, spacing: 8) {
            HStack(spacing: 8) {
                Button { withAnimation(.easeOut(duration: 0.2)) { open.toggle() } } label: {
                    HStack(spacing: 8) {
                        if let prog {
                            Text(prog.label ?? (done ? "Done" : "Rendering"))
                                .foregroundStyle(.white.opacity(0.85))
                                .lineLimit(1)
                                .truncationMode(.tail)
                            ZStack(alignment: .leading) {
                                RoundedRectangle(cornerRadius: 8, style: .continuous)
                                    .strokeBorder(borderColor, lineWidth: 2.5)
                                    .background(RoundedRectangle(cornerRadius: 8, style: .continuous).fill(.white.opacity(0.06)))
                                GeometryReader { geo in
                                    let innerW = max(0, geo.size.width - 6)
                                    RoundedRectangle(cornerRadius: 3, style: .continuous)
                                        .fill(fillColor)
                                        .frame(width: innerW * CGFloat(pct / 100.0))
                                        .animation(.easeOut(duration: 0.42), value: pct)
                                }
                                .padding(3)
                            }
                            .frame(width: 52, height: 20)
                            Text("\(Int(pct.rounded()))%")
                                .monospacedDigit()
                                .fontWeight(.bold)
                                .foregroundStyle(fillColor)
                            if !done, let eta = prog.eta, !eta.isEmpty {
                                Text("· \(eta)")
                                    .monospacedDigit()
                                    .foregroundStyle(.white.opacity(0.55))
                            }
                        } else {
                            Image(systemName: "terminal")
                            Text(shellNote(count) + " running in the background")
                        }
                        Image(systemName: "chevron.right").font(.system(size: 9, weight: .bold))
                            .rotationEffect(.degrees(open ? 90 : 0))
                            .foregroundStyle(.white.opacity(hover.on ? 0.85 : 0.6))
                    }
                    .foregroundStyle(.white.opacity(hover.on ? 0.85 : 0.6))
                    .frame(height: 24).contentShape(Rectangle())
                }
                .buttonStyle(.plain)
                .onHover { on in hover.on = on; hover.hand(on) }
                .onDisappear { hover.hand(false) }
                Spacer(minLength: 0)
                if done, let onDismiss {
                    Button(action: onDismiss) {
                        Image(systemName: "xmark")
                            .font(.system(size: 11, weight: .bold))
                            .foregroundStyle(.white.opacity(0.65))
                            .frame(width: 24, height: 24)
                            .contentShape(Rectangle())
                    }
                    .buttonStyle(.plain)
                }
            }
            if open {
                VStack(alignment: .leading, spacing: 8) {
                    ForEach(jobs, id: \.self) { job in
                        HStack(alignment: .firstTextBaseline, spacing: 12) {
                            Text(shellAge(job.secs)).monospacedDigit().foregroundStyle(claudeOrange).frame(width: 56, alignment: .leading)
                            VStack(alignment: .leading, spacing: 2) {
                                Text(shellSummary(job.cmd)).foregroundStyle(.white).lineLimit(1)
                                Text(job.cmd).foregroundStyle(.white.opacity(0.45)).lineLimit(1).truncationMode(.tail)
                            }
                        }
                    }
                }
                .padding(12)
                .frame(maxWidth: .infinity, alignment: .leading)
                .background(RoundedRectangle(cornerRadius: 13, style: .continuous).fill(.white.opacity(0.08)))
                .transition(.opacity.combined(with: .move(edge: .top)))
            }
        }
        .font(term(12))
    }
}

// Filled pill button: hand cursor and a lighter fill on hover, a little dip on press.
struct PillButton: ButtonStyle {
    let fill: Color
    func makeBody(configuration: Configuration) -> some View { Pill(configuration: configuration, fill: fill) }
    struct Pill: View {
        let configuration: ButtonStyleConfiguration
        let fill: Color
        @Environment(\.isEnabled) var enabled
        @StateObject private var hover = Hovered()
        var body: some View {
            configuration.label
                .foregroundStyle(.black)
                .padding(.horizontal, 12).frame(height: 24)
                .background(Capsule().fill(fill).brightness(hover.on && enabled ? 0.08 : 0))
                .scaleEffect(configuration.isPressed ? 0.95 : 1)
                .opacity(enabled ? 1 : 0.6)
                .animation(.easeOut(duration: 0.12), value: hover.on)
                .animation(.easeOut(duration: 0.08), value: configuration.isPressed)
                .contentShape(Capsule())
                .onHover { on in hover.on = on; hover.hand(on && enabled) }
                .onDisappear { hover.hand(false) }   // gone under the pointer: give the arrow back
        }
    }
}
final class Hovered: ObservableObject {
    @Published var on = false
    private var pushed = false
    func hand(_ want: Bool) {
        if want && !pushed { NSCursor.pointingHand.push(); pushed = true }
        else if !want && pushed { NSCursor.pop(); pushed = false }
    }
}

// Per-field id plus the press being tracked (a class, since @State needs Xcode's macro plugin).
final class MicKey: ObservableObject { let id = UUID().uuidString; var down: Date?; var stopped = false }

struct MicButton: View {
    @ObservedObject var voice: VoiceRec
    let id: String
    let send: (String) -> Void
    @StateObject private var press = MicKey()
    var mine: Bool { voice.owner == id }

    var body: some View {
        let recording = mine && (voice.state == .hold || voice.state == .locked)
        ZStack {
            RoundedRectangle(cornerRadius: 13, style: .continuous)
                .fill(recording ? Color(red: 1.0, green: 0.42, blue: 0.36) : claudeOrange)
            if mine && voice.state == .transcribing { Spinner(size: 12, color: .black) }
            else { Image(systemName: mine && voice.state == .locked ? "stop.fill" : "mic.fill").font(.system(size: 13, weight: .bold)).foregroundStyle(.black) }
        }
        .frame(width: 34, height: 34)
        .scaleEffect(mine && voice.state == .hold ? 1.12 : 1)
        .animation(.easeOut(duration: 0.12), value: voice.state)
        .opacity(voice.owner != nil && !mine ? 0.4 : 1)
        .contentShape(Rectangle())
        .help("Hold to talk and let go to send, or click to start and click again to stop")
        .accessibilityLabel("Voice message")
        .gesture(DragGesture(minimumDistance: 0)
            .onChanged { g in
                if press.down == nil {
                    press.down = Date()
                    if mine && voice.state == .locked { press.stopped = true; voice.finish(send) }
                    else if voice.state == .idle { voice.begin(id) }
                }
                if mine && voice.state == .hold { voice.cancelling = g.translation.width < -64 }
            }
            .onEnded { _ in
                let quick = Date().timeIntervalSince(press.down ?? Date()) < 0.28
                press.down = nil
                if press.stopped { press.stopped = false; return }
                guard mine && voice.state == .hold else { return }
                if quick { voice.state = .locked }
                else if voice.cancelling { voice.cancel() }
                else { voice.finish(send) }
            })
    }
}

struct RecStrip: View {
    @ObservedObject var voice: VoiceRec
    var body: some View {
        let red = Color(red: 1.0, green: 0.42, blue: 0.36)
        VStack(alignment: .leading, spacing: 0) {
            HStack(spacing: 8) {
                if voice.blocked {
                    Text("Microphone blocked: System Settings > Privacy > Microphone > Island").lineLimit(1)
                    Spacer(minLength: 0)
                } else if voice.state == .transcribing {
                    Spinner(size: 12, color: claudeOrange)
                    Text("Finalizing…").foregroundStyle(claudeOrange).fixedSize()
                    Spacer(minLength: 0)
                } else {
                    TimelineView(.periodic(from: .now, by: 0.5)) { ctx in
                        Circle().fill(red.opacity(Int(ctx.date.timeIntervalSinceReferenceDate * 2) % 2 == 0 ? 1 : 0.35))
                            .frame(width: 8, height: 8)
                    }
                    TimelineView(.periodic(from: .now, by: 1)) { _ in
                        let s = Int(Date().timeIntervalSince(voice.started))
                        Text(String(format: "%d:%02d", s / 60, s % 60)).monospacedDigit()
                    }
                    GeometryReader { geo in
                        HStack(spacing: 2) {
                            Spacer(minLength: 0)
                            ForEach(Array(voice.levels.suffix(Int(geo.size.width / 5)).enumerated()), id: \.offset) { _, h in
                                Capsule().fill(.white.opacity(0.8)).frame(width: 3, height: h)
                            }
                        }
                        .frame(maxHeight: .infinity)
                    }
                    Text(voice.cancelling ? "Release to cancel" : "Listening…")
                        .font(.system(size: 11, weight: .bold, design: .rounded))
                        .foregroundStyle(voice.cancelling ? red : .white.opacity(0.65)).fixedSize()
                }
                if voice.state == .locked || voice.blocked {
                    Button("Cancel") { voice.cancel() }
                        .buttonStyle(.plain).font(.system(size: 11, weight: .bold, design: .rounded))
                        .padding(.horizontal, 8).frame(height: 24)
                        .background(RoundedRectangle(cornerRadius: 8, style: .continuous).fill(.white.opacity(0.14)))
                }
            }
            .font(term(12)).foregroundStyle(.white)
            .padding(.leading, 10).padding(.trailing, 6)
            .frame(maxWidth: .infinity, minHeight: 26, maxHeight: 26)
            .background(red.opacity(voice.cancelling || voice.state == .transcribing ? 0.04 : 0.12))

            if !voice.blocked {
                ScrollViewReader { proxy in
                    ScrollView(.vertical, showsIndicators: false) {
                        TimelineView(.periodic(from: .now, by: 0.5)) { ctx in
                            let showCaret = Int(ctx.date.timeIntervalSinceReferenceDate * 2) % 2 == 0
                            let live = voice.partial.isEmpty ? Text(" ").foregroundStyle(.clear) : Text(voice.partial).foregroundStyle(.white.opacity(0.95))
                            let caret = Text(showCaret ? "▌" : " ").foregroundStyle(claudeOrange)
                            Text("\(live)\(caret)")
                                .font(.system(size: 13))
                                .frame(maxWidth: .infinity, alignment: .topLeading)
                                .padding(.horizontal, 10).padding(.top, 6).padding(.bottom, 7)
                                .id("voiceEnd")
                        }
                    }
                    .frame(maxWidth: .infinity, minHeight: 30, maxHeight: 76)
                    .onChange(of: voice.partial) { _, _ in
                        withAnimation(.easeOut(duration: 0.12)) { proxy.scrollTo("voiceEnd", anchor: .bottom) }
                    }
                }
            }
        }
        .clipShape(RoundedRectangle(cornerRadius: 12, style: .continuous))
        .frame(maxWidth: .infinity)
        .background(RoundedRectangle(cornerRadius: 12, style: .continuous).fill(Color(red: 0.125, green: 0.125, blue: 0.149)))
    }
}

// A borderless panel takes the keyboard only if it says so, and has no Edit menu for the shortcuts.
final class KeyPanel: NSPanel {
    override var canBecomeKey: Bool { true }
    override func performKeyEquivalent(with event: NSEvent) -> Bool {
        let actions = ["x": "cut:", "c": "copy:", "v": "paste:", "a": "selectAll:", "z": "undo:"]
        if event.modifierFlags.contains(.command) && event.charactersIgnoringModifiers == "w" && styleMask.contains(.closable) { _ = delegate?.windowShouldClose?(self); return true }   // borderless: performClose only beeps
        if event.modifierFlags.contains(.command), let name = actions[event.charactersIgnoringModifiers ?? ""] {
            return NSApp.sendAction(Selector((name)), to: nil, from: self)
        }
        return super.performKeyEquivalent(with: event)
    }
}

// Back-to-back tool calls and their output count as one run.
struct Run: Identifiable {
    var messages: [Message]
    var id: String { messages[0].id }
    var tools: Bool { messages[0].kind == .tool || messages[0].kind == .result }
}

func folded(_ messages: [Message]) -> [Run] {
    var out: [Run] = []
    for m in messages where m.kind != .queued {
        let next = Run(messages: [m])
        if next.tools, out.last?.tools == true { out[out.count - 1].messages.append(m) } else { out.append(next) }
    }
    return out
}

final class Fold: ObservableObject {
    @Published var open = false
    @Published var frame = CGRect.zero   // where the run sits in the chat's scroll view, for the sticky header
}

// One line like the terminal's "Ran 4 shell commands"; click for the logs.
struct ToolRun: View {
    let messages: [Message]
    var live = false   // Claude is still on this run: show the call in progress
    @StateObject private var fold = Fold()   // @State needs Xcode's macro plugin

    var summary: String {
        let names = messages.filter { $0.kind == .tool }.map { $0.text.components(separatedBy: "  ")[0] }
        var rest = names.count
        var parts: [String] = []
        for (tools, verb, one, many) in [(["Bash"], "ran", "shell command", "shell commands"), (["Read"], "read", "file", "files"),
                                         (["Edit", "Write"], "made", "edit", "edits")] {
            let n = names.filter(tools.contains).count
            if n > 0 { parts.append("\(verb) \(n) \(n == 1 ? one : many)"); rest -= n }
        }
        if rest > 0 { parts.append("used \(rest) \(rest == 1 ? "tool" : "tools")") }
        let line = parts.isEmpty ? "tool output" : parts.joined(separator: ", ")
        return line.prefix(1).uppercased() + line.dropFirst()
    }

    // Open and scrolled past: the header slides down with the view (below the 32pt title fade) until the run ends, so it can always be closed.
    var stick: CGFloat { fold.open ? max(0, min(32 - fold.frame.minY, fold.frame.height - 24)) : 0 }

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            Button { fold.open.toggle() } label: {
                HStack(spacing: 8) {
                    Image(systemName: fold.open ? "chevron.down" : "chevron.right").font(.system(size: 9, weight: .bold)).frame(width: 8)
                    Text(summary).font(term(12))
                    Spacer(minLength: 0)
                }
                .foregroundStyle(.white.opacity(0.55))
                .frame(minHeight: 24)
                .background(Color.black.opacity(stick > 0 ? 1 : 0))
                .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .offset(y: stick)
            .zIndex(1)
            if fold.open { ForEach(messages) { m in MessageView(message: m) } }
            else if live, let call = messages.last(where: { $0.kind == .tool }) { current(call) }
        }
        .background(GeometryReader { g in
            Color.clear
                .onAppear { fold.frame = g.frame(in: .named("chat")) }
                .onChange(of: g.frame(in: .named("chat"))) { _, f in if fold.open || fold.frame == .zero { fold.frame = f } }
        })
    }

    // Blinking dot and the call under it, as in the terminal.
    func current(_ call: Message) -> some View {
        let parts = call.text.components(separatedBy: "  ")
        let detail = parts.dropFirst().joined(separator: "  ").trimmingCharacters(in: .whitespacesAndNewlines)
        return VStack(alignment: .leading, spacing: 4) {
            HStack(spacing: 8) {
                TimelineView(.periodic(from: .now, by: 0.5)) { time in
                    Circle().fill(.white.opacity(0.8)).frame(width: 8, height: 8)
                        .opacity(Int(time.date.timeIntervalSinceReferenceDate * 2) % 2 == 0 ? 1 : 0)
                }
                .frame(width: 8, height: 8)
                Text(parts[0]).font(term(12).bold()).foregroundStyle(.white)
            }
            if !detail.isEmpty {
                HStack(alignment: .firstTextBaseline, spacing: 8) {
                    Text("└")
                    Text(detail).lineLimit(3)
                    Spacer(minLength: 0)
                }
                .font(term(11)).foregroundStyle(.white.opacity(0.6))
                .padding(.leading, 16)
            }
        }
    }
}

// A pasted picture over the whole screen, above the island; click anywhere to close.
final class Viewer: NSImageView {
    static var window: NSPanel?
    override func mouseDown(with event: NSEvent) { Viewer.window?.orderOut(nil); Viewer.window = nil }

    static func show(_ path: String) {
        guard let image = NSImage(contentsOfFile: path), let screen = NSScreen.main else { return }
        window?.orderOut(nil)
        let panel = NSPanel(contentRect: screen.frame, styleMask: [.borderless, .nonactivatingPanel], backing: .buffered, defer: false)
        panel.level = NSWindow.Level(rawValue: NSWindow.Level.screenSaver.rawValue + 1)
        panel.backgroundColor = NSColor.black.withAlphaComponent(0.92)
        panel.isOpaque = false
        panel.collectionBehavior = [.canJoinAllSpaces, .fullScreenAuxiliary]
        let view = Viewer(frame: NSRect(origin: .zero, size: screen.frame.size))
        view.image = image
        view.imageScaling = .scaleProportionallyDown
        panel.contentView = view
        panel.orderFrontRegardless()
        window = panel
    }
}

struct Sent: Identifiable {
    let id = UUID()
    let session: String
    let text: String
    let before: Int   // copies of it already in the chat when it was sent
}

// How often this text was said by you, ignoring the picture numbers Claude Code gives out.
func copies(of text: String, in messages: [Message]) -> Int {
    func bare(_ s: String) -> String {
        // "/deep x" is sent (and logged by Claude) as "deep: x", so ignore that prefix when matching.
        s.replacingOccurrences(of: "\\[Image #\\d+\\]", with: "", options: .regularExpression)
            .replacingOccurrences(of: #"^\s*(?:/deep\s+|deep:\s*)"#, with: "", options: [.regularExpression, .caseInsensitive])
            .replacingOccurrences(of: btwWirePrefix, with: "")
            .replacingOccurrences(of: #"^\s*/btw\s+"#, with: "", options: [.regularExpression, .caseInsensitive])
            .filter { !$0.isWhitespace }
    }
    return messages.filter { [.me, .read, .queued].contains($0.kind) && bare($0.text) == bare(text) }.count
}

// What Claude Code prints when it opens, for a session with nothing said yet.
struct Welcome: View {
    let session: Viewing

    var info: (version: String, model: String) { Welcome.info(session.id) }

    static func info(_ id: String) -> (version: String, model: String) {
        let folder = NSHomeDirectory() + "/.claude/sessions/"
        for name in (try? FileManager.default.contentsOfDirectory(atPath: folder)) ?? [] {
            guard let data = FileManager.default.contents(atPath: folder + name),
                  let row = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
                  row["sessionId"] as? String == id, let pid = row["pid"] as? Int else { continue }
            let ps = Process(), out = Pipe()
            ps.executableURL = URL(fileURLWithPath: "/bin/ps")
            ps.arguments = ["-o", "command=", "-p", String(pid)]
            ps.standardOutput = out
            try? ps.run()
            let words = String(decoding: out.fileHandleForReading.readDataToEndOfFile(), as: UTF8.self).split(separator: " ").map { $0.trimmingCharacters(in: .newlines) }
            func flag(_ f: String) -> String? { words.firstIndex(of: f).flatMap { $0 + 1 < words.count ? words[$0 + 1] : nil } }
            let model = [flag("--model")?.capitalized, flag("--effort").map { $0 + " effort" }].compactMap { $0 }.joined(separator: " with ")
            return (row["version"] as? String ?? "", model)
        }
        return ("", "")
    }

    var body: some View {
        let info = self.info
        HStack(spacing: 16) {
            Canvas { g, _ in   // the pixel mascot, on the terminal's own grid
                func box(_ x: Double, _ y: Double, _ w: Double, _ h: Double, _ c: Color = claudeOrange) {
                    g.fill(Path(CGRect(x: x / 2, y: y / 2, width: w / 2, height: h / 2)), with: .color(c))
                }
                box(14, 0, 96, 54); box(0, 29, 124, 12)
                for x in [14.0, 30, 86, 102] { box(x, 54, 8, 14) }
                for x in [30.0, 86] { box(x, 13, 8, 13, .black) }
            }
            .frame(width: 62, height: 34)
            VStack(alignment: .leading, spacing: 4) {
                (Text("Claude Code ").bold().foregroundColor(.white) + Text(info.version.isEmpty ? "" : "v" + info.version))
                if !info.model.isEmpty { Text(info.model) }
                Text((session.folder as NSString).abbreviatingWithTildeInPath).truncationMode(.middle)
            }
            .lineLimit(1)
            .font(.system(size: 11, design: .monospaced)).foregroundStyle(.white.opacity(0.65))
        }
    }
}

// The same logo files as the VS Code usage panel.
func geminiLogo() -> NSImage {
    let path = repoRootPath + "/claude-usage/vscode/media/antigravity.png"
    return NSImage(contentsOfFile: path) ?? NSImage()
}

func agentLogo(codex: Bool) -> NSImage {
    let path = repoRootPath + "/claude-usage/vscode/media/" + (codex ? "openai.svg" : "claude.svg")
    var svg = (try? String(contentsOfFile: path, encoding: .utf8)) ?? ""
    svg = codex ? svg.replacingOccurrences(of: "<svg ", with: "<svg fill=\"#FFFFFF\" ")
                : svg.replacingOccurrences(of: "currentColor", with: "#D97757")
    return NSImage(data: Data(svg.utf8)) ?? NSImage()
}

// A usage bar with a tick at the share of the window already spent (elapsed / 5h or 7d); red once usage reaches it.
struct PaceBar: View {
    let name: String, limit: Limit?, now: Date, color: Color
    var body: some View {
        let length: Double = name == "5h" ? 18_000 : 604_800
        let reset = limit?.resetsAt.map { $0 / 1000 - now.timeIntervalSince1970 } ?? 0
        let elapsed = reset > 0 ? max(0, 1 - reset / length) : 0   // not started or already reset: nothing spent
        let used = reset <= 0 && limit?.resetsAt != nil ? 0 : (limit?.percent ?? 0) / 100
        Bar(fraction: used, color: color, width: 64)
            .overlay(alignment: .leading) {
                if limit != nil { Capsule().fill(used > 0 && used >= elapsed ? Color(red: 1, green: 0.42, blue: 0.36) : .white).frame(width: 2, height: 10).offset(x: 62 * elapsed) }
            }
    }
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
    var notch: CGSize
    var notched = true   // false on a TV or external monitor: the tucked strip is not drawn there

    static let wing: CGFloat = 396

    // A window that has already reset reads 0 until the next fetch.
    func used(_ limit: Limit?) -> Double? {
        guard let l = limit else { return nil }
        // Claude numbers only update while a terminal session redraws its status line. Older than 10 min = unknown, not 0.
        if !model.geminiSelected && !model.codexSelected, let at = model.usage?.at,
           model.now.timeIntervalSince1970 - at / 1000 > 600 { return nil }
        if let r = l.resetsAt, r / 1000 < model.now.timeIntervalSince1970 { return 0 }
        return l.percent
    }
    func color(_ p: Double) -> Color {
        p >= 90 ? Color(red: 1.0, green: 0.42, blue: 0.36) : p >= 70 ? Color(red: 1.0, green: 0.76, blue: 0.28) : providerTint
    }
    var providerTint: Color { model.codexSelected ? model.externalTint : claudeOrange }
    var limits: [Limit] { model.geminiSelected ? model.geminiLimits ?? [] : model.codexSelected ? model.codexLimits ?? [] : Array((model.usage?.limits ?? []).prefix(3)) }
    var menuBar: CGFloat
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
    let endCodexChat: () -> Void
    static let chatHeight: CGFloat = 440
    func armedToClose(_ id: String) -> Bool {
        model.armed.map { $0.id == id && $0.until > model.now } ?? false
    }

    // Session chips close on the second press. Reply-only chips are dismissed.
    func end(_ chip: Chip) {
        let isCodex = model.codexChat?.id == chip.id
        if !isCodex && chip.live == nil {
            if let r = chip.reply { dismiss(r) }
            return
        }
        guard let armed = model.armed, armed.id == chip.id, armed.until > Date() else {
            model.armed = (chip.id, Date().addingTimeInterval(3))
            return
        }
        model.armed = nil
        if isCodex { endCodexChat(); return }
        guard let live = chip.live else { return }
        if let pid = Headless.shared.owns(live.pids) {
            Headless.shared.close(pid)
            if model.viewing?.id == chip.id { closeChat() }
            if let r = chip.reply { dismiss(r) }
            model.hidden[chip.id] = Date().timeIntervalSince1970
            return
        }
        let closed: (Bool) -> Void = { closed in
            if !closed { endSession(live.pids) }
            if model.viewing?.id == chip.id { closeChat() }
            if let r = chip.reply { dismiss(r) }
            model.hidden[chip.id] = Date().timeIntervalSince1970   // gone before the next read of the list
        }
        if let left = orphan(live.pids) { closed(kill(pid_t(left), SIGTERM) == 0) }
        else { handOff("close.json", ["pids": live.pids], done: closed) }
    }

    // One chip per open session, oldest first so they stay put. Reply-only chips follow.
    // Chats live in the Island app now; the notch strip carries no cards.
    var chips: [Chip] { [] }
    var legacyChips: [Chip] {
        if model.codexSelected {
            guard let session = model.codexChat else { return [] }
            let busy = model.codexStarted != nil
            let asking = armedToClose(session.id)
            let color = asking ? Color(red: 1, green: 0.42, blue: 0.36) : busy ? model.externalTint : .white.opacity(0.3)
            return [Chip(id: session.id, name: session.name, status: asking ? "× again to close" : busy ? "Thinking" : "Idle",
                         color: color, busy: busy && !asking, reply: nil,
                         live: nil)]
        }
        let green = Color(red: 0.30, green: 0.87, blue: 0.47)
        func done(_ r: Reply) -> String {
            r.title.hasPrefix("QUESTION") ? "Asked you something" : r.title.hasPrefix("HEADS") ? "Done, check it" : "Done"
        }
        var out = model.live.map { l -> Chip in
            let reply = l.state == "idle" ? model.pending.first { $0.id == l.id } : nil
            return Chip(id: l.id, name: l.name,
                        status: l.shells.map { n in
                            reply == nil && l.state == "idle" ? shellNote(n) + " running" : (reply.map(done) ?? l.detail) + " · " + shellNote(n)
                        } ?? reply.map(done) ?? l.detail,
                        color: reply != nil ? green : l.state == "waiting" ? Color(red: 1.0, green: 0.76, blue: 0.28)
                            : l.state == "working" ? claudeOrange : Color.white.opacity(0.3),
                        busy: l.state == "working", reply: reply, live: l)
        }
        out += model.pending.filter { p in !model.live.contains { $0.id == p.id } }.map { r in
            Chip(id: r.id, name: r.name ?? "Session", status: done(r), color: green, busy: false, reply: r, live: nil)
        }
        let red = Color(red: 1.0, green: 0.42, blue: 0.36)
        out = out.map { chip in
            if !armedToClose(chip.id) { return chip }
            return Chip(id: chip.id, name: chip.name, status: "× again to close",
                        color: red, busy: false, reply: chip.reply, live: chip.live)
        }
        return Array(out.filter { model.hidden[$0.id] == nil }.prefix(12))
    }
    var dropped: Bool { model.shown && !model.shut }
    // With no sessions the + sits in the top strip, not in a row of its own.
    var gridShown: Bool { dropped && !chips.isEmpty }
    var chipsHeight: CGFloat {
        return gridShown ? CGFloat((chips.count + 4) / 4) * 48 + 8 : 0
    }
    // Closed with no sessions there is no right ear, so the black sits off centre by half an ear.
    var bareEar: Bool { model.shown && model.shut && chips.isEmpty }
    var shift: CGFloat { 0 }

    // The top bar always shows. Pointing at it drops the cards and leaving puts them away; a click on the notch does either at once.
    func toggle() {
        model.peeking = false   // first: closing the chat must not hide it a second time
        model.composing = nil
        model.picker = nil
        // The second click of a double-click: stay tucked and switch the strip between full and mini.
        if NSApp.currentEvent?.clickCount ?? 1 >= 2 {
            model.shut = true
            model.peeking = false
            model.rested = false
            model.mini.toggle()
            return
        }
        model.shut.toggle()
        model.peeking = !model.shut
        if model.shut { model.rested = false }   // stays tucked until the pointer comes back
    }

    func newHere(_ folder: String, resume: String? = nil) {
        model.awaiting = (Set(model.live.map { $0.id }), Date().addingTimeInterval(20))
        if Headless.shared.start(in: folder, resume: resume) == nil { model.awaiting = nil }
    }
    // Pressing the same button again puts the list away.
    func list(_ heading: String, _ picks: () -> [Pick]) {
        if model.picker?.heading == heading { model.picker = nil; return }
        model.picker = (heading, picks())
    }
    func recent() {
        list("Past chats") {
            let openExt = Set(model.externalChats.filter { $0.provider == model.provider }.flatMap { [$0.id, $0.thread ?? ""] })
            return model.geminiSelected ? geminiPicks(open: openExt) : model.codexSelected ? codexPicks(open: openExt) : chatPicks(open: Set(model.live.map { $0.id }))
        }
    }
    func newChat() {
        model.picker = nil
        if model.codexSelected {
            if let empty = model.externalChats.last(where: { $0.provider == model.provider && $0.messages.isEmpty && model.externalStarted[$0.id] == nil }) {
                model.activeExternalId = empty.id
                view(empty.chat)
                return
            }
            let session = Viewing(id: UUID().uuidString, name: "New chat", folder: Folders.repo,
                                  pids: [], transcript: "", codex: true)
            model.externalChats.append(Coding.ExternalChat(provider: model.provider, chat: session, messages: [], queue: [], thread: nil))
            model.activeExternalId = session.id
            model.saveCodex()
            view(session)
        } else {
            newHere(Folders.repo)
        }
    }

    // One slot: each tap moves Claude -> Codex -> Gemini -> Claude and the logo follows.
    var providerSwitch: some View {
        let name = model.geminiSelected ? "Gemini" : model.codexSelected ? "Codex" : "Claude"
        return Button {
            model.selectProvider((model.provider + 1) % 3)
        } label: {
            Image(nsImage: model.geminiSelected ? geminiLogo() : agentLogo(codex: model.codexSelected))
                .resizable().scaledToFit()
                .frame(width: model.geminiSelected ? 14 : model.codexSelected ? 11 : 14, height: model.geminiSelected ? 14 : model.codexSelected ? 11 : 14)
                .frame(width: 26, height: 20)
                .background(.white.opacity(0.16), in: RoundedRectangle(cornerRadius: 8))
                .frame(height: max(20, strip))
                .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityLabel(name)
        .help(name + " · tap to switch")
        .fixedSize(horizontal: true, vertical: false)
        .layoutPriority(1)
    }
    func choose(_ pick: Pick) {
        model.picker = nil
        if model.codexSelected {
            guard let id = pick.resume else { return }
            if let existing = model.externalChats.first(where: { $0.provider == model.provider && ($0.thread == id || $0.id == id) }) {
                model.activeExternalId = existing.id
                view(existing.chat)
                return
            }
            let session = Viewing(id: id, name: pick.title, folder: pick.folder, pids: [], transcript: pick.preview, codex: true)
            let msgs = model.geminiSelected ? geminiHistory(pick.preview) : codexHistory(pick.preview)
            model.externalChats.append(Coding.ExternalChat(provider: model.provider, chat: session, messages: msgs, queue: [], thread: id))
            model.activeExternalId = session.id
            model.saveCodex()
            view(session)
        } else { newHere(pick.folder, resume: pick.resume) }
    }

    // + starts a session in the island itself; the clock next to it carries on a past one.
    // The square + that follows the last card.
    var newTile: some View {
        HStack(spacing: 8) {
            Button(action: newChat) {
                Image(systemName: "plus").font(.system(size: 15, weight: .semibold))
                    .foregroundStyle(providerTint)
                    .frame(width: 40, height: 40)
                    .background(RoundedRectangle(cornerRadius: 13, style: .continuous).fill(.white.opacity(0.12)))
                    .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .help("New session")
            .accessibilityLabel("New session")
            if true {
                Button(action: recent) {
                    Image(systemName: "clock.arrow.circlepath").font(.system(size: 14, weight: .semibold))
                        .foregroundStyle(providerTint)
                        .frame(width: 40, height: 40)
                        .background(RoundedRectangle(cornerRadius: 13, style: .continuous).fill(.white.opacity(0.12)))
                        .contentShape(Rectangle())
                }
                .buttonStyle(.plain)
                .help("Past chats")
                .accessibilityLabel("Past chats")
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }

    // With the pills showing, a reply hangs under them and points at its own.
    var pinned: Bool { dropped && !model.codexSelected && !chips.isEmpty }

    func bubble(_ reply: Reply) -> some View {
        let cell = (width - 56) / 4
        return ZStack(alignment: .topLeading) {
            RoundedRectangle(cornerRadius: 13, style: .continuous).fill(.white.opacity(0.09))
                .padding(.horizontal, 16).padding(.top, 8)
            if let i = chips.firstIndex(where: { $0.id == reply.id }) {
                Path { p in
                    p.move(to: CGPoint(x: 0, y: 8)); p.addLine(to: CGPoint(x: 8, y: 0)); p.addLine(to: CGPoint(x: 16, y: 8))
                }
                .fill(.white.opacity(0.09))
                .frame(width: 16, height: 8)
                .offset(x: 16 + CGFloat(i % 4) * (cell + 8) + cell / 2 - 8)
            }
        }
    }

    @ViewBuilder var replyRows: some View {
        VStack(spacing: 0) {
                ForEach(model.replies) { reply in
                    VStack(spacing: 0) {
                    HStack(alignment: .top, spacing: 10) {
                        Image(nsImage: replyLogo(reply.title)).resizable().scaledToFit()
                            .frame(width: 18, height: 18)
                        VStack(alignment: .leading, spacing: 6) {
                            Text(replyHeading(reply.title)).lineLimit(1)
                                .font(.system(size: 13, weight: .bold, design: .rounded))
                                .foregroundStyle(.white)
                            // A long reply scrolls inside its card instead of being cut off at the bottom.
                            if textSize(reply, width - (pinned ? 136 : 104)).height > Self.tallest {
                                ScrollView(.vertical) { ClaudeText(text: reply.text, selectable: false).frame(maxWidth: .infinity, alignment: .leading).padding(.bottom, 16) }
                            } else { ClaudeText(text: reply.text, selectable: false) }
                        }
                        Spacer(minLength: 0)
                        Button { dismiss(reply) } label: {
                            Image(systemName: "checkmark")
                                .font(.system(size: 10, weight: .bold))
                                .foregroundStyle(.white.opacity(0.7))
                                .frame(width: 24, height: 24)
                                .background(Circle().fill(.white.opacity(0.14)))
                                .contentShape(Circle())
                        }
                        .buttonStyle(.plain)
                        .accessibilityLabel("Done")
                    }
                    .padding(.horizontal, pinned ? 32 : 16)
                    .padding(.top, pinned ? 24 : 12)
                    .frame(width: width, height: rowHeight(reply) - (model.composing == reply.id ? composer : 0), alignment: .top)
                    .clipped()
                    .contentShape(Rectangle())
                    .onTapGesture { tap(reply) }
                    .transition(.opacity)
                    if model.composing == reply.id {
                        ReplyField(model: model, send: { send(reply) }, cancel: cancel, open: { open(reply) })
                            .padding(.horizontal, pinned ? 32 : 16)
                            .frame(width: width, height: composer, alignment: .top)
                    }
                    }
                    .background(alignment: .top) { if pinned { bubble(reply) } }
                }
        }
    }

    var chipGrid: some View {
        LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: 8), count: 4), spacing: 8) {
            ForEach(chips) { chip in
                let codex = model.codexSelected
                HStack(spacing: 0) {
                    Button {
                        view(model.codexChat.flatMap { $0.id == chip.id ? $0 : nil }
                             ?? Viewing(id: chip.id, name: chip.name, folder: chip.reply?.folder ?? chip.live?.folder ?? "",
                                     pids: chip.live?.pids ?? chip.reply?.pids ?? [],
                                     transcript: chip.reply?.transcript ?? chip.live?.transcript ?? ""))
                    } label: {
                        HStack(spacing: 8) {
                            if chip.busy { Spinner(size: 10, color: codex ? model.externalTint : claudeOrange, paused: model.shut || model.lidClosed || model.deepQuiet) }
                            else { Circle().fill(chip.color).frame(width: 7, height: 7).frame(width: 10) }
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
                    Button { end(chip) } label: {
                        Image(systemName: "xmark")
                            .font(.system(size: 9, weight: .bold))
                            .foregroundStyle(.white.opacity(0.6))
                            .frame(width: 28, height: 28)
                            .contentShape(Rectangle())
                    }
                    .accessibilityLabel(chip.live == nil && !codex ? "Dismiss" : "Close session")
                }
                .buttonStyle(.plain)
                .frame(height: 40)
                .background(RoundedRectangle(cornerRadius: 13, style: .continuous).fill(.white.opacity(model.viewing?.id == chip.id ? 0.28 : 0.12)))
                .overlay { if model.replies.contains(where: { $0.id == chip.id }) { RoundedRectangle(cornerRadius: 13, style: .continuous).strokeBorder(chip.color, lineWidth: 1.5) } }
            }
            newTile
        }
        .padding(.horizontal, 16)
        .padding(.top, 4)
    }
    // The size of a reply's message when it may be at most `limit` wide.
    func textSize(_ reply: Reply, _ limit: CGFloat) -> CGSize {
        // Tables, code and drafts are taller than their source text, so measure what gets drawn.
        if pieces(reply.text).contains(where: { if case .text = $0 { return false }; return true }) {
            let drawn = NSHostingController(rootView: ClaudeText(text: reply.text).frame(width: limit, alignment: .leading))
            return drawn.sizeThatFits(in: CGSize(width: limit, height: 10000))
        }
        let font = NSFont(name: "Menlo", size: 12)!
        let plain = reply.text.replacingOccurrences(of: "**", with: "").replacingOccurrences(of: "`", with: "")
        return (plain as NSString).boundingRect(with: CGSize(width: limit, height: 1000), options: .usesLineFragmentOrigin,
                                                     attributes: [.font: font]).size
    }
    var composer: CGFloat { model.fieldHeight + (model.images.isEmpty ? 0 : 48) + (model.failed ? 24 : 0) + (pinned ? 16 : 8) }   // 16 inside the bubble, like the sides
    static let tallest: CGFloat = 420   // most height one message may take
    func rowHeight(_ reply: Reply) -> CGFloat { min(textSize(reply, width - (pinned ? 136 : 104)).height.rounded(.up) + 4, Self.tallest) + (pinned ? 58 : 44) + (model.composing == reply.id ? composer : 0) }

    var wing: CGFloat { Self.wing }
    // Nothing to show = only the notch. It widens for a reply or a list.
    var bare: Bool { !model.shown || model.shut || (model.replies.isEmpty && model.picker == nil) }
    var width: CGFloat { bare ? notch.width : notch.width + wing * 2 }
    var hidden: Bool { !notched && bare }   // nothing to show and no notch to pretend to be
    var height: CGFloat {
        if !model.shown { return notch.height }
        if bare { return strip }
        return strip + model.replies.reduce(0) { $0 + rowHeight($1) } + (model.replies.isEmpty ? 0 : 8)
            + stackHeight
    }
    // The past-chat list hangs below the black shape, inside the same clickable area.
    var stackHeight: CGFloat {
        guard model.shown, !model.shut, let picker = model.picker else { return 0 }
        return PickList.height(picker.picks.count)
    }

    func left(_ limit: Limit) -> String {
        guard let r = limit.resetsAt else { return "" }
        let s = Int(r / 1000 - model.now.timeIntervalSince1970)
        if s <= 0 { return "reset" }
        let d = s / 86400, h = s % 86400 / 3600, m = s % 3600 / 60
        return d > 0 ? "in \(d)d \(h)h" : h > 0 ? "in \(h)h \(m)m" : "in \(m)m"
    }
    // Time left in a usage window (5-hour or weekly), for the closed strip.
    func countdown(_ limit: Limit?, full: String = "5h") -> String {
        let t = limit.map { left($0) } ?? ""
        return t.hasPrefix("in ") ? String(t.dropFirst(3)) : full   // not started or already reset: a full window
    }

    // The Mac's own battery: bolt and green while on power, red when low.
    var batteryView: some View {
        let tint = model.charging ? Color(red: 0.30, green: 0.87, blue: 0.47)
            : model.battery <= batteryLowAt() ? Color(red: 1.0, green: 0.42, blue: 0.36) : .white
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

    @ViewBuilder var tempView: some View {
        TempBadge(temp: model.temp)
    }

    static let clock: DateFormatter = {
        let f = DateFormatter()
        f.locale = Locale(identifier: "en_US_POSIX")
        f.dateFormat = "EEE MMM d h:mm:ss a"
        return f
    }()

    func meter(_ name: String, _ limit: Limit?, bar: Bool = true) -> some View {
        let p = used(limit)
        return HStack(spacing: 6) {
            Text(name).foregroundStyle(.white).fixedSize()
            Text(p.map { "\(Int($0.rounded()))%" } ?? "--").monospacedDigit().foregroundStyle(.white).fixedSize()
            if bar { Bar(fraction: (p ?? 0) / 100, color: color(p ?? 0), width: 28) }
        }
        .font(.system(size: 12, weight: .bold, design: .rounded))
        .lineLimit(1)
    }

    var sonnetLogo: some View {
        ZStack(alignment: .bottomTrailing) {
            Image(nsImage: geminiLogo()).resizable().scaledToFit().frame(width: 14, height: 14)
            Image(nsImage: agentLogo(codex: false)).resizable().scaledToFit()
                .frame(width: 8, height: 8)
                .padding(1.5).background(Circle().fill(.black))
                .offset(x: 4, y: 3)
        }
        .frame(width: 16, height: 16)
    }

    var activeChatIcons: [(provider: Int, sonnet: Bool)] {
        let live = model.live.filter { model.hidden[$0.id] == nil }.map { _ in (provider: 0, sonnet: false) }
        let ext = model.externalChats.map { (provider: $0.provider, sonnet: $0.modelId?.hasPrefix("claude") == true) }
        return live + ext
    }

    @ViewBuilder
    func miniAgentIcon(_ provider: Int, sonnet: Bool) -> some View {
        if provider == 2 && sonnet {
            ZStack(alignment: .bottomTrailing) {
                Image(nsImage: geminiLogo()).resizable().scaledToFit().frame(width: 11, height: 11)
                Image(nsImage: agentLogo(codex: false)).resizable().scaledToFit()
                    .frame(width: 6, height: 6)
                    .padding(1).background(Circle().fill(.black))
                    .offset(x: 2, y: 2)
            }
            .frame(width: 13, height: 13)
        } else {
            let img = provider == 2 ? geminiLogo() : agentLogo(codex: provider == 1)
            Image(nsImage: img).resizable().scaledToFit()
                .frame(width: provider == 1 ? 10 : 11, height: provider == 1 ? 10 : 11)
        }
    }

    /// Tinted pill: yellow spinner while deploying, green check once live, red cross on failure.
    var deployPill: some View {
        let c: Color = model.deployLevel == "run" ? Color(red: 1, green: 0.76, blue: 0.28)
            : model.deployLevel == "ok" ? Color(red: 0.30, green: 0.87, blue: 0.47) : Color(red: 1, green: 0.42, blue: 0.36)
        return HStack(spacing: 4) {
            if model.deployLevel == "run" { ProgressView().controlSize(.mini).scaleEffect(0.7).frame(width: 10, height: 10) }
            else { Image(systemName: model.deployLevel == "ok" ? "checkmark" : "xmark").font(.system(size: 9, weight: .heavy)) }
            Text(model.deployText).font(.system(size: 11, weight: .bold, design: .rounded)).lineLimit(1)
        }
        .foregroundStyle(c)
        .padding(.horizontal, 8).frame(height: 22)
        .background(RoundedRectangle(cornerRadius: 8, style: .continuous).fill(c.opacity(0.18)))
        .help("GitHub Pages deploy of chaelri.github.io")
    }

    var body: some View {
        VStack(spacing: 0) {
            VStack(spacing: 0) {
                Color.clear.frame(width: width, height: strip)

                if !pinned { replyRows }
                if pinned && !model.replies.isEmpty { replyRows }
            }
            .frame(width: width, height: height - stackHeight, alignment: .top)
            .overlay(alignment: .top) {
                Color.clear.frame(width: notch.width, height: notch.height)
                    .contentShape(Rectangle())
                    .onTapGesture(perform: toggle)
                    .accessibilityLabel(model.shut ? "Open island" : "Close island")
                    .accessibilityAddTraits(.isButton)
            }
            // Open it is the chat window's liquid glass; tucked it stays black so it reads as the notch.
            .background {
                if model.shut { Color.black }
                else {   // pushed past the top so the glass rim doesn't draw a line along the screen edge
                    Color.clear.glassEffect(.regular.tint(.black.opacity(0.55)),
                                            in: UnevenRoundedRectangle(bottomLeadingRadius: height - stackHeight > strip ? 24 : 16,
                                                                       bottomTrailingRadius: height - stackHeight > strip ? 24 : 16, style: .continuous))
                        .padding(.top, -4)
                }
            }
            .clipShape(UnevenRoundedRectangle(bottomLeadingRadius: model.shut ? 13 : height - stackHeight > strip ? 24 : 16,
                                              bottomTrailingRadius: model.shut ? 13 : height - stackHeight > strip ? 24 : 16, style: .continuous))
            .opacity(hidden ? 0 : 1)
            .allowsHitTesting(!hidden)
            .offset(x: shift)
            if stackHeight > 0, let picker = model.picker {
                PickList(picks: picker.picks, choose: choose) { model.picker = nil }
                    .frame(width: width, height: stackHeight, alignment: .top)
                    .offset(x: shift)
            }
            Spacer(minLength: 0)
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .top)
        .animation(.spring(response: 0.14, dampingFraction: 0.86), value: height)
        .animation(.spring(response: 0.14, dampingFraction: 0.86), value: width)
    }
}

// Inline markdown (bold, code) with the line breaks as written.
func styled(_ text: String, accent: Color = claudeOrange) -> AttributedString {
    let text = text.replacingOccurrences(of: "(?m)^> ?", with: "", options: .regularExpression)
    var out = (try? AttributedString(markdown: text, options: .init(interpretedSyntax: .inlineOnlyPreservingWhitespace)))
        ?? AttributedString(text)
    for run in out.runs {
        if run.inlinePresentationIntent?.contains(.stronglyEmphasized) == true { out[run.range].foregroundColor = .white }
        if run.inlinePresentationIntent?.contains(.code) == true { out[run.range].foregroundColor = accent }
    }
    return out
}

func replyLogo(_ title: String) -> NSImage {
    if title.hasPrefix("MEETING") {
        let img = NSImage(systemSymbolName: "calendar", accessibilityDescription: nil)?
            .withSymbolConfiguration(.init(pointSize: 16, weight: .semibold).applying(.init(paletteColors: [.white])))
        return img ?? NSImage()
    }
    if title.hasPrefix("GEMINI") {
        var svg = (try? String(contentsOfFile: repoRootPath + "/claude-usage/vscode/media/gemini.svg", encoding: .utf8)) ?? ""
        svg = svg.replacingOccurrences(of: "currentColor", with: "#8AB4F8")
        return NSImage(data: Data(svg.utf8)) ?? NSImage()
    }
    return agentLogo(codex: title.hasPrefix("CODEX"))
}

func replyHeading(_ title: String) -> String {
    if title.hasPrefix("MEETING") { return "Meeting starting" }
    if title.hasPrefix("GEMINI") { return "Gemini" }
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
    var holdOpen = Date.distantPast   // a question just arrived: show it before tucking
    let pidFile = blingDir + "/coding.pid"
    let inbox = blingDir + "/replies"
    var mainTimer: Timer?
    var hoverTimer: Timer?
    var deployTimer: Timer?
    var tickAction: (() -> Void)?
    var hoverAction: (() -> Void)?
    var timerMode = -1
    var lastUsageMtime: Date?
    var lastNowTick = Date.distantPast
    var lastTempTick = Date.distantPast
    var lastUsageTick = Date.distantPast
    var lastCometTick = Date.distantPast
    var lastLiveTick = Date.distantPast
    var lastRemoteTick = Date.distantPast
    var lastLidTick = Date.distantPast
    var lastAwakeTick = Date.distantPast
    var lastShellScan = Date.distantPast
    var scanningShells = false
    var cachedShellsByParent: [Int: [ShellJob]] = [:]

    func syncPowerMode() {
        let lowPower = model.isLowPowerActive
        let busy = model.hasRunningTask
        let quiet = lowPower && !busy
        if model.deepQuiet != quiet { model.deepQuiet = quiet }
        if quiet {
            if !model.cometManualInQuiet && model.cometOn {
                model.cometPausedByQuiet = true
                model.setComet(false, auto: true)
            }
            if !phoneLooking { direct.teardownIfIdle() }
        } else if !lowPower {
            model.cometManualInQuiet = false
            if model.cometPausedByQuiet {
                model.cometPausedByQuiet = false
                model.setComet(true, auto: true)
            }
        }
        SkydiveNotch.shared.setQuiet(quiet)
        Where.shared.setPaused(quiet)
        let desired: Int = quiet && model.lidClosed ? 3
            : quiet ? 2
            : model.lidClosed ? 4
            : lowPower ? 1 : 0
        guard desired != timerMode, let tickAction else { return }
        timerMode = desired
        mainTimer?.invalidate(); mainTimer = nil
        hoverTimer?.invalidate(); hoverTimer = nil
        let (mainInt, mainTol, hoverInt, hoverTol): (TimeInterval, TimeInterval, TimeInterval?, TimeInterval) = {
            switch desired {
            case 3: return (5.0, 1.0, nil, 0)       // deepQuiet + lid closed: 0.2 Hz, no hover timer
            case 2: return (2.0, 0.5, 0.5, 0.2)     // deepQuiet + lid open: 0.5 Hz, slow hover
            case 4: return (1.0, 0.25, nil, 0)      // lid closed + active task: 1 Hz, no hover timer
            case 1: return (0.5, 0.15, 0.25, 0.08)  // low power + active task
            default: return (0.25, 0.08, 0.12, 0.05)
            }
        }()
        let mt = Timer.scheduledTimer(withTimeInterval: mainInt, repeats: true) { _ in tickAction() }
        mt.tolerance = mainTol
        mainTimer = mt
        if let hi = hoverInt, let hoverAction {
            let ht = Timer.scheduledTimer(withTimeInterval: hi, repeats: true) { _ in hoverAction() }
            ht.tolerance = hoverTol
            hoverTimer = ht
        }
    }

    func applicationDidFinishLaunching(_ note: Notification) {
        SkydiveNotch.shared.start()
        setConnectionProperty(defaultConnection(), defaultConnection(), "SetsCursorInBackground" as CFString, kCFBooleanTrue)
        // Every VS Code window may try to start it: one copy only.
        if let old = try? String(contentsOfFile: pidFile, encoding: .utf8), let pid = pid_t(old), pid > 0, kill(pid, 0) == 0 { exit(0) }
        let files = FileManager.default
        try? files.createDirectory(atPath: stackDir, withIntermediateDirectories: true)
        try? files.removeItem(atPath: inbox)   // nothing old
        try? files.createDirectory(atPath: inbox, withIntermediateDirectories: true)
        try? String(getpid()).write(toFile: pidFile, atomically: true, encoding: .utf8)

        // The screen with a notch, otherwise the main one. Read again whenever displays change.
        func layout() -> (screen: NSScreen, notch: CGSize, frame: NSRect, menuBar: CGFloat)? {
            guard let screen = NSScreen.screens.first(where: { $0.safeAreaInsets.top > 0 }) ?? NSScreen.main else { return nil }
            var notch = CGSize(width: 180, height: 32)
            if screen.safeAreaInsets.top > 0, let l = screen.auxiliaryTopLeftArea, let r = screen.auxiliaryTopRightArea {
                notch = CGSize(width: screen.frame.width - l.width - r.width, height: screen.safeAreaInsets.top)
            }
            let size = CGSize(width: notch.width + CodingView.wing * 2 + 40, height: screen.frame.height * 0.9)
            let bar = screen.frame.maxY - screen.visibleFrame.maxY   // 0 while a full-screen app hides it
            return (screen, notch, NSRect(x: screen.frame.midX - size.width / 2, y: screen.frame.maxY - size.height,
                                          width: size.width, height: size.height), bar > 0 ? bar : notch.height)
        }
        let first = layout()!
        var screen = first.screen
        let notch = first.notch
        panel = KeyPanel(contentRect: first.frame,
                        styleMask: [.borderless, .nonactivatingPanel], backing: .buffered, defer: false)
        panel.level = .screenSaver
        panel.isOpaque = false
        panel.backgroundColor = .clear
        panel.hasShadow = false
        panel.ignoresMouseEvents = true
        panel.collectionBehavior = [.canJoinAllSpaces, .fullScreenAuxiliary, .stationary]
        var view = CodingView(model: model, notch: notch, menuBar: first.menuBar) { [weak self] reply in
            guard let self = self, let reply = reply else { return }
            if (reply.pids ?? []).isEmpty { self.open(reply); return }
            if self.model.composing != reply.id { self.model.switchDraft(from: self.model.composing ?? self.model.viewing?.id, to: reply.id) }
            if !self.model.replies.contains(where: { $0.id == reply.id }) {   // opened from its chip
                self.model.replies.append(reply)
            }
            if self.model.viewing?.id == reply.id { self.show(self.model.viewing!); return }   // its window is open: use that
            self.model.composing = reply.id
            self.panel.makeKeyAndOrderFront(nil)
        } send: { [weak self] reply in
            guard let self = self else { return }
            let text = self.model.draft.trimmingCharacters(in: .whitespacesAndNewlines)
            let images = self.model.images
            if text.isEmpty && images.isEmpty {   // Return on an empty box: done with it
                self.close(reply)
                self.panel.orderOut(nil)
                self.panel.orderFrontRegardless()
                return
            }
            self.model.draft = ""
            self.model.images = []
            self.model.failed = false
            sendToSession(reply, self.model.live.first { $0.id == reply.id }?.pids, text, images) { sent in
                if sent {
                    self.close(reply)
                    self.panel.orderOut(nil)   // hands the keyboard back to the app underneath
                    self.panel.orderFrontRegardless()
                } else { if self.model.draft.isEmpty { self.model.draft = text; self.model.images = images }; self.model.failed = true }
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
            if self.model.viewing?.id == session.id { self.closeChat() } else { self.show(session) }
        } sendChat: { [weak self] in
            guard let self = self, let session = self.model.viewing else { return }
            let text = self.model.draft.trimmingCharacters(in: .whitespacesAndNewlines)
            let images = self.model.images
            if text.isEmpty && images.isEmpty { return }
            if session.codex {
                self.sendCodex(text, images: images)
                return
            }
            self.model.draft = ""
            self.model.images = []
            self.model.failed = false
            let to = Reply(id: session.id, title: "", text: "", folder: session.folder, pids: session.pids)
            let echo = Sent(session: session.id, text: text, before: copies(of: text, in: self.model.messages))
            self.model.outbox.append(echo)
            sendToSession(to, self.model.live.first { $0.id == session.id }?.pids, text, images) { sent in
                if !sent { self.model.outbox.removeAll { $0.id == echo.id } }
                if sent { self.model.pending.removeAll { $0.id == session.id } }   // its working chip takes over
                if !sent { if self.model.draft.isEmpty { self.model.draft = text; self.model.images = images }; self.model.failed = true }
            }
        } closeChat: { [weak self] in
            self?.closeChat()
        } endCodexChat: { [weak self] in
            self?.endCodexChat()
        }
        FullKey.action = { [weak self] in self?.toggleFullKey() }
        FullKey.register()
        startRemote()
        Headless.shared.onAsk = { [weak self] ask in
            guard let self = self else { return }
            self.model.asks.append(ask)
            self.model.shut = false
            self.holdOpen = Date().addingTimeInterval(8)
        }
        Headless.shared.onGone = { [weak self] pid, id in
            self?.model.asks.removeAll { $0.pid == pid && (id == nil || $0.id == id) }
        }
        chatRoot = { [model] in AnyView(ChatWindow(model: model, send: view.sendChat, close: view.closeChat, end: { [weak self] in self?.endChat() },
            expand: { [weak self] in self?.toggleFull() },
            open: { [weak self] in self?.show($0) },
            start: { [weak self] folder, resume in self?.startHere(folder, resume: resume) },
            newExternal: { [weak self] in self?.newExternalChat() },
            resumeExternal: { [weak self] pick in self?.resumeExternal(pick) },
            popOut: { [weak self] in self?.popOut($0) },
            closeChat: { [weak self] id, codex in self?.endChat(id: id, codex: codex) })) }
        panel.delegate = self
        view.notched = screen.safeAreaInsets.top > 0
        let host = ClickThroughFocus(rootView: view)
        panel.contentView = host
        NotificationCenter.default.addObserver(forName: NSApplication.didChangeScreenParametersNotification,
                                               object: nil, queue: .main) { [weak self] _ in
            guard let self = self, let now = layout() else { return }
            screen = now.screen
            view.notch = now.notch
            view.menuBar = now.menuBar
            view.notched = now.screen.safeAreaInsets.top > 0
            host.rootView = view
            self.panel.setFrame(now.frame, display: true)
        }
        panel.orderFrontRegardless()

        var deployTicks = 0
        let pollDeploy = { [weak self] in
            DeployWatch.poll { level, text in
                guard let m = self?.model else { return }
                if m.deployLevel != level { m.deployLevel = level }
                if m.deployText != text { m.deployText = text }
            }
        }
        if !ProcessInfo.processInfo.isLowPowerModeEnabled { pollDeploy() }
        let dt = Timer.scheduledTimer(withTimeInterval: 15, repeats: true) { [weak self] _ in
            guard let self else { return }
            if self.model.deepQuiet { return }
            deployTicks += 1
            let every = self.model.isLowPowerActive ? 8 : 4
            if self.model.deployLevel == "run" || deployTicks % every == 0 { pollDeploy() }
        }
        dt.tolerance = 5
        deployTimer = dt

        var ticks = 0
        var lastStackHeight: Double = -1
        let tick = { [weak self] in
            guard let self = self else { return }
            if !files.fileExists(atPath: blingDir + "/coding") { self.quit(); return }
            let now = Date()
            let c = AlwaysOn.lidClosed()
            if self.model.lidClosed != c { self.model.lidClosed = c }
            let level = batteryPercent(), power = onAC()
            if self.model.battery != level { self.model.battery = level }
            if self.model.charging != power { self.model.charging = power }
            self.lidSaverStep()
            self.syncPowerMode()
            let quiet = self.model.deepQuiet
            let lowPower = !power || self.model.lidClosed || self.model.isLowPowerActive
            let uiVisible = !self.model.lidClosed && (!self.model.shut || self.model.chatVisible || self.model.popoutVisible)
            let needsFastClock = uiVisible && self.model.armed != nil
            if needsFastClock && now.timeIntervalSince(self.lastNowTick) >= 1.0 {
                self.lastNowTick = now; self.model.now = now
            } else if uiVisible && !quiet && now.timeIntervalSince(self.lastNowTick) >= 60.0 {
                self.lastNowTick = now; self.model.now = now
            }
            if self.model.showTemp {
                if now.timeIntervalSince(self.lastTempTick) >= (lowPower ? 4.0 : 2.0) {
                    self.lastTempTick = now
                    MacTemp.refresh(into: self.model) { [weak self] in self?.publishRemote() }
                }
            } else if !quiet && now.timeIntervalSince(self.lastTempTick) >= (lowPower ? 30.0 : 10.0) {
                self.lastTempTick = now
                DispatchQueue.global(qos: .utility).async { [weak self] in
                    let reading = MacTemp.read()
                    DispatchQueue.main.async {
                        guard let self = self else { return }
                        let prev = self.model.temp?.soc.map { Int($0.rounded()) }
                        let next = reading.soc.map { Int($0.rounded()) }
                        if self.model.temp == nil || prev != next {
                            self.model.temp = reading
                            if prev != next { self.publishRemote() }
                        }
                    }
                }
            }
            // tlw answers submitted for Gemini/Codex chats appear as user bubbles on Mac & Phone Island.
            let ansDir = blingDir + "/tlw-answers"
            if let names = try? files.contentsOfDirectory(atPath: ansDir) {
                for name in names.sorted() where name.hasSuffix(".json") {
                    let path = ansDir + "/" + name
                    guard let data = files.contents(atPath: path),
                          let obj = (try? JSONSerialization.jsonObject(with: data)) as? [String: Any] else {
                        try? files.removeItem(atPath: path); continue
                    }
                    let conv = obj["conv"] as? String
                    let owners = Set(obj["owners"] as? [Int] ?? [])
                    if let ext = self.model.externalChats.first(where: {
                        (conv != nil && ($0.thread == conv || $0.id == conv))
                        || !owners.isDisjoint(with: self.model.externalPids[$0.id] ?? [])
                    }) {
                        let picked = (obj["picked"] as? [Any] ?? []).compactMap { item -> String? in
                            if let s = item as? String { return s }
                            if let d = item as? [String: Any] { return (d["label"] as? String) ?? (d["id"] as? String) }
                            return nil
                        }
                        let comment = (obj["comment"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
                        let said = (picked.isEmpty ? [] : ["Picked " + picked.joined(separator: ", ")]) + (comment.isEmpty ? [] : [comment])
                        if !said.isEmpty {
                            let msgText = said.joined(separator: "\n")
                            if self.model.externalProcesses[ext.id] == nil, let idx = self.model.externalIndex(ext.id) {
                                self.model.externalChats[idx].queue.append(Message(id: UUID().uuidString, kind: .queued, text: msgText, images: []))
                                self.startNextCodexTurn(chatId: ext.id)
                            } else {
                                self.addCodexMessage(.me, msgText, to: ext.id)
                                self.publishRemote()
                            }
                        }
                        try? files.removeItem(atPath: path)
                    } else if let mtime = (try? files.attributesOfItem(atPath: path))?[.modificationDate] as? Date,
                              Date().timeIntervalSince(mtime) > 30 {
                        try? files.removeItem(atPath: path)
                    }
                }
            }
            self.checkMacPops()
            // Phone push when full (100 shown, 80 real when capped) while charging, even when the phone app is closed.
            if power && !pushFullSent && level >= 100 {
                pushFullSent = true; WebPush.send(title: "Mac fully charged", body: "100%. Safe to unplug now", tag: "battery")
            }
            if !power || level < 100 { pushFullSent = false }
            pushLastPct = level
            if !quiet && !self.model.listenerClosedApps && now.timeIntervalSince(self.lastUsageTick) >= (lowPower ? 10.0 : 5.0) {
                self.lastUsageTick = now
                freshenUsage()
                self.model.refreshCodexUsage()
                let uPath = blingDir + "/usage.json"
                let mtime = (try? files.attributesOfItem(atPath: uPath))?[.modificationDate] as? Date
                if mtime != self.lastUsageMtime, let data = files.contents(atPath: uPath),
                   let usage = try? JSONDecoder().decode(Usage.self, from: data) {
                    self.lastUsageMtime = mtime
                    if self.model.usage != usage { self.model.usage = usage }
                    self.checkRefresh(usage)
                }
            }
            if !quiet && now.timeIntervalSince(self.lastCometTick) >= 5.0 {
                self.lastCometTick = now
                self.model.refreshComet()
            }
            let liveInterval: TimeInterval = quiet ? 5.0 : (lowPower ? (self.model.lidClosed && !self.phoneLooking ? 4.0 : 2.0) : 1.0)
            if now.timeIntervalSince(self.lastLiveTick) >= liveInterval {
                self.lastLiveTick = now
                self.readLive()
                self.refreshHistory()
            }
            let remoteInterval: TimeInterval = quiet && !self.phoneLooking ? 15.0 : (lowPower ? 2.0 : 1.0)
            if now.timeIntervalSince(self.lastRemoteTick) >= remoteInterval {
                self.lastRemoteTick = now
                self.publishRemote()
            }
            if !quiet {
                let lidInterval: TimeInterval = lowPower ? 30.0 : 15.0
                if now.timeIntervalSince(self.lastLidTick) >= lidInterval {
                    self.lastLidTick = now
                    DispatchQueue.global(qos: .utility).async { [weak self] in
                        let l = AlwaysOn.lid()
                        DispatchQueue.main.async {
                            if let self, self.model.remoteLid != l { self.model.remoteLid = l }
                        }
                    }
                }
                let awakeInterval: TimeInterval = lowPower ? 120.0 : 60.0
                if now.timeIntervalSince(self.lastAwakeTick) >= awakeInterval {
                    self.lastAwakeTick = now
                    DispatchQueue.global(qos: .utility).async { [weak self] in
                        let a = AlwaysOn.state(), l = AlwaysOn.lid()
                        DispatchQueue.main.async {
                            guard let self else { return }
                            if self.model.remoteAwake != a { self.model.remoteAwake = a }
                            if self.model.remoteLid != l { self.model.remoteLid = l }
                        }
                    }
                }
            }
            if self.model.batLogVersion != BatteryLog.version { self.model.batLogVersion = BatteryLog.version; self.model.batLog = BatteryLog.latest }
            BatteryLog.step(ticks: ticks, pct: level, ac: power, lid: self.model.lidClosed, awake: self.model.remoteLid, quiet: quiet && !self.model.showBatLog && !self.phoneLooking)
            ticks += 1
            self.collect()
            self.markSeen()

            // Mouse position decides hover and click-through: the empty part of the window never blocks clicks.
            let height = view.height
            if !self.model.lidClosed {
                let mouse = NSEvent.mouseLocation
                let over = !view.hidden && abs(mouse.x - screen.frame.midX - view.shift) <= view.width / 2 && mouse.y >= screen.frame.maxY - height
                if self.model.hover != over { self.model.hover = over }
                ReturnKey.action = { [weak self] in if let self = self, let reply = self.model.replies.last { self.close(reply) } }
                let idle = CGEventSource.secondsSinceLastEventType(.combinedSessionState, eventType: .keyDown)
                ReturnKey.hold((over || idle > 2) && !self.model.shut && !self.model.replies.isEmpty && self.model.composing == nil)
            }
            if Double(height) != lastStackHeight {
                lastStackHeight = Double(height)
                try? String(lastStackHeight).write(toFile: stackDir + "/" + stackName, atomically: true, encoding: .utf8)
            }
        }
        self.tickAction = tick
        // Click-through follows the pointer closely, so a quick click on the notch lands.
        self.hoverAction = { [weak self] in
            guard let self = self else { return }
            if self.model.lidClosed { return }
            let mouse = NSEvent.mouseLocation
            let inX = abs(mouse.x - screen.frame.midX - view.shift) <= view.width / 2
            let over = !view.hidden && inX && mouse.y >= screen.frame.maxY - view.height
            let atTopEdge = inX && mouse.y >= screen.frame.maxY - 2
            if self.panel.ignoresMouseEvents == over { self.panel.ignoresMouseEvents = !over }
            let model = self.model
            if !over { model.rested = true }
            // Only the very top edge opens the drawer (like macOS Dock at the bottom edge).
            model.hoverTicks = atTopEdge && model.shut && model.rested && !model.replies.isEmpty ? model.hoverTicks + 1 : 0
            if model.hoverTicks >= 1 { model.shut = false; model.peeking = true }
            let busy = !model.replies.isEmpty || model.picker != nil || model.composing != nil
                || model.awaiting != nil || Date() < self.holdOpen
            model.awayTicks = !over && !model.shut && !busy ? model.awayTicks + 1 : 0
            if model.awayTicks >= 1 { model.peeking = false; model.shut = true }
        }
        NotificationCenter.default.addObserver(forName: .NSProcessInfoPowerStateDidChange, object: nil, queue: .main) { [weak self] _ in
            self?.syncPowerMode(); self?.tickAction?()
        }
        let ws = NSWorkspace.shared.notificationCenter
        ws.addObserver(forName: NSWorkspace.didWakeNotification, object: nil, queue: .main) { [weak self] _ in
            self?.syncPowerMode(); self?.tickAction?()
        }
        ws.addObserver(forName: NSWorkspace.screensDidWakeNotification, object: nil, queue: .main) { [weak self] _ in
            self?.syncPowerMode(); self?.tickAction?()
        }
        tick()
        syncPowerMode()
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.15) {
            self.model.shown = true
            let openRequest = blingDir + "/open-chat-once"
            if FileManager.default.fileExists(atPath: openRequest) {
                try? FileManager.default.removeItem(atPath: openRequest)
                self.toggleFullKey()
            }
            for chat in self.model.externalChats where !chat.queue.isEmpty {
                self.startNextCodexTurn(chatId: chat.id)
            }
        }
    }

    var readHistory: Date?   // modification date of the transcript last parsed
    func refreshHistory() {
        if let pop = model.popoutSession, !pop.codex,
           let changed = (try? FileManager.default.attributesOfItem(atPath: pop.transcript))?[.modificationDate] as? Date,
           changed != readHistory || pop.id != model.viewing?.id {
            DispatchQueue.global(qos: .userInitiated).async {
                let messages = history(pop.transcript)
                DispatchQueue.main.async {
                    if self.model.popoutSession?.id == pop.id && messages != self.model.popoutMessages {
                        self.model.popoutMessages = messages
                    }
                }
            }
        }
        guard let session = model.viewing, !session.codex,
              let changed = (try? FileManager.default.attributesOfItem(atPath: session.transcript))?[.modificationDate] as? Date,
              changed != readHistory else { return }
        readHistory = changed
        DispatchQueue.global(qos: .userInitiated).async {
            let messages = history(session.transcript)
            DispatchQueue.main.async {
                if self.model.viewing?.id == session.id && messages != self.model.messages {
                    if !self.model.messages.isEmpty { freshReplies = Set(messages.map(\.id)).subtracting(self.model.messages.map(\.id)) }
                    self.model.messages = messages
                    let busy = self.model.live.contains { $0.id == session.id && $0.state == "working" }
                    let taken = busy ? messages : messages.filter { $0.kind != .queued }   // idle: the plain bubble stays until Claude takes it
                    self.model.outbox.removeAll { $0.session == session.id && copies(of: $0.text, in: taken) > $0.before }
                }
            }
        }
    }

    var chatRoot: (() -> AnyView)?
    var chatWindow: KeyPanel?
    var popoutWindow: KeyPanel?

    func popOut(_ session: Viewing) {
        model.popoutSession = session
        if session.codex {
            model.popoutMessages = model.externalIndex(session.id).map { model.externalChats[$0].messages } ?? []
        } else {
            model.popoutMessages = history(session.transcript)
        }
        if popoutWindow == nil {
            let window = KeyPanel(contentRect: NSRect(x: 0, y: 0, width: 520, height: 600),
                                  styleMask: [.borderless, .nonactivatingPanel, .closable, .miniaturizable, .resizable], backing: .buffered, defer: false)
            window.isFloatingPanel = true
            window.isMovableByWindowBackground = true
            window.isReleasedWhenClosed = false
            window.hidesOnDeactivate = false
            window.level = .screenSaver   // stays on top of every window and full-screen space
            window.collectionBehavior = [.canJoinAllSpaces, .fullScreenAuxiliary, .stationary]
            window.appearance = NSAppearance(named: .darkAqua)
            window.isOpaque = false
            window.backgroundColor = .clear
            window.hasShadow = false
            window.minSize = NSSize(width: 400, height: 340)
            window.contentView = ClickThroughFocus(rootView: PopoutChatView(
                model: model,
                minimize: { [weak self] in self?.togglePopoutMinimize() },
                close: { [weak self] in self?.closePopout() },
                send: { [weak self] in self?.sendPopout() },
                skip: { [weak self] in self?.skipPopout() }
            ))
            window.delegate = self
            window.center()
            window.setFrameAutosaveName("island-popout")
            NSWorkspace.shared.notificationCenter.addObserver(forName: NSWorkspace.activeSpaceDidChangeNotification, object: nil, queue: .main) { [weak self] _ in
                guard let w = self?.popoutWindow, w.isVisible else { return }
                w.orderFrontRegardless()
            }
            popoutWindow = window
        }
        if let window = popoutWindow {
            if model.popoutMinimized { togglePopoutMinimize() }
            let seen = NSScreen.screens.map { $0.visibleFrame.intersection(window.frame) }.contains { $0.width >= 200 && $0.height >= 40 }
            if !seen { window.center() }
            window.title = session.name
            window.orderFrontRegardless()
            window.makeKey()
            model.popoutVisible = true
            syncPowerMode()
        }
    }

    var popoutFullSize = NSSize(width: 520, height: 600)
    func togglePopoutMinimize() {
        guard let window = popoutWindow else { return }
        model.popoutMinimized.toggle()
        var frame = window.frame
        if model.popoutMinimized {
            popoutFullSize = frame.size
            let newH: CGFloat = 52
            let newW: CGFloat = 320
            frame.origin.y += frame.height - newH
            frame.size = NSSize(width: newW, height: newH)
            window.minSize = NSSize(width: 280, height: 52)
        } else {
            let newH = max(340, popoutFullSize.height)
            let newW = max(400, popoutFullSize.width)
            frame.origin.y -= newH - frame.height
            frame.size = NSSize(width: newW, height: newH)
            window.minSize = NSSize(width: 400, height: 340)
        }
        window.setFrame(frame, display: true, animate: true)
    }

    func closePopout() {
        model.popoutSession = nil
        model.popoutMessages = []
        model.popoutVisible = false
        popoutWindow?.orderOut(nil)
        syncPowerMode()
    }

    func sendPopout() {
        guard let session = model.popoutSession else { return }
        let text = model.draft.trimmingCharacters(in: .whitespacesAndNewlines)
        let images = model.images
        if text.isEmpty && images.isEmpty { return }
        model.draft = ""
        model.images = []
        model.failed = false
        if session.codex {
            if let idx = model.externalIndex(session.id) {
                model.externalChats[idx].queue.append(Message(id: UUID().uuidString, kind: .queued, text: text, images: images))
                startNextCodexTurn(chatId: session.id)
                publishRemote()
            }
            return
        }
        let to = Reply(id: session.id, title: "", text: "", folder: session.folder, pids: session.pids)
        let echo = Sent(session: session.id, text: text, before: copies(of: text, in: model.popoutMessages))
        model.outbox.append(echo)
        sendToSession(to, model.live.first { $0.id == session.id }?.pids, text, images) { sent in
            if !sent {
                self.model.outbox.removeAll { $0.id == echo.id }
                if self.model.draft.isEmpty { self.model.draft = text; self.model.images = images }
                self.model.failed = true
            } else {
                self.model.pending.removeAll { $0.id == session.id }
            }
        }
    }

    func skipPopout() {
        guard let session = model.popoutSession else { return }
        if session.codex {
            if !model.externalInterrupted.contains(session.id), let process = model.externalProcesses[session.id], process.isRunning {
                model.externalInterrupted.insert(session.id)
                if let idx = model.externalIndex(session.id), !model.externalChats[idx].queue.isEmpty {
                    model.externalAutoSkip.insert(session.id)
                }
                process.interrupt()
            }
            return
        }
        let saved = model.live.first { $0.id == session.id }?.pids ?? session.pids
        let pids = saved.filter { kill(pid_t($0), 0) == 0 }
        if let pid = Headless.shared.pid(of: session.id) ?? Headless.shared.owns(pids) {
            if !Headless.shared.interrupt(pid) { model.failed = true }
            return
        }
        handOff("interrupt.json", ["pids": pids.isEmpty ? saved : pids]) { sent in if !sent { self.model.failed = true } }
    }

    // The conversation floats in its own small island: on top of everything, dragged by its header, resized by its edges.
    func show(_ session: Viewing) {
        let targetProvider = session.codex ? (model.externalIndex(session.id).map { model.externalChats[$0].provider } ?? 1) : 0
        model.syncProvider(to: targetProvider)
        if session.codex { model.activeExternalId = session.id }
        if model.viewing?.id != session.id {
            model.switchDraft(from: model.composing ?? model.viewing?.id, to: session.id)
            model.composing = nil
            model.messages = session.codex ? (model.externalIndex(session.id).map { model.externalChats[$0].messages } ?? []) : []
            freshReplies = []
            readHistory = nil
            model.viewing = session
        }
        model.picker = nil
        model.replies.removeAll { $0.id == session.id }
        lastViewed = session.id
        refreshHistory()
        ensureChatWindow()
        // Left mostly off screen (or on a display that is gone): bring it back where it can be grabbed.
        if let window = chatWindow {
            let seen = NSScreen.screens.map { $0.visibleFrame.intersection(window.frame) }.contains { $0.width >= 200 && $0.height >= 100 }
            if !seen { window.center() }
        }
        chatWindow?.title = session.name
        fitFull()
        NSApp.activate(ignoringOtherApps: true)
        chatWindow?.makeKeyAndOrderFront(nil)
        model.chatVisible = true
        syncPowerMode()
    }

    func ensureChatWindow() {
        if chatWindow == nil, let root = chatRoot {
            let window = KeyPanel(contentRect: NSRect(x: 0, y: 0, width: 560, height: 640),
                                  styleMask: [.borderless, .closable, .resizable], backing: .buffered, defer: false)
            window.isReleasedWhenClosed = false
            window.hidesOnDeactivate = false
            window.level = .normal   // an app window now: other apps can cover it
            window.collectionBehavior = [.fullScreenAuxiliary]
            window.appearance = NSAppearance(named: .darkAqua)
            window.isOpaque = false             // the view draws its own rounded shape
            window.backgroundColor = .clear
            window.hasShadow = false           // the system one draws a second, squarer rim around the glass
            window.minSize = NSSize(width: 420, height: 360)
            window.contentView = ClickThroughFocus(rootView: root())
            window.delegate = self
            window.center()
            window.setFrameAutosaveName("island-chat")   // remembers where it was put
            chatWindow = window
        }
    }

    // Full screen: the chat window covers the screen it is on, with every chat in a sidebar.
    var smallFrame: NSRect?
    func fitFull(animate: Bool = false) {
        guard let window = chatWindow else { return }
        if model.expanded {
            guard let area = (window.screen ?? NSScreen.main)?.visibleFrame, window.frame != area else { return }
            if smallFrame == nil && window.frame.width < area.width - 40 { smallFrame = window.frame }
            window.level = .normal   // other apps can come in front; a chip or the full-screen tile brings it back
            window.setFrame(area, display: true, animate: animate)
        } else {
            window.level = .normal
            if let small = smallFrame { window.setFrame(small, display: true, animate: animate); smallFrame = nil }
            else if window.frame.width > 900 { window.setContentSize(NSSize(width: 560, height: 640)); window.center() }
        }
    }
    func toggleFull() {
        model.expanded.toggle()
        UserDefaults.standard.set(model.expanded, forKey: "islandChatExpanded")
        fitFull(animate: true)
    }
    // Option-Command-C: hide the full window if it is up, else open it on the last chat looked at (or the newest).
    var lastViewed: String?
    func toggleFullKey() {
        if let window = chatWindow, window.isVisible, model.expanded { closeChat(); return }
        if !model.expanded { model.expanded = true; UserDefaults.standard.set(true, forKey: "islandChatExpanded") }
        if let v = model.viewing { show(v); return }
        let open = model.live.filter { model.hidden[$0.id] == nil }
        if let l = open.first(where: { $0.id == lastViewed }) ?? open.last {
            show(Viewing(id: l.id, name: l.name, folder: l.folder, pids: l.pids, transcript: l.transcript))
            return
        }
        ensureChatWindow()
        fitFull()
        NSApp.activate(ignoringOtherApps: true)
        chatWindow?.makeKeyAndOrderFront(nil)
        model.chatVisible = true
        syncPowerMode()
    }
    // MARK: Phone remote
    var remoteHistory: (id: String, date: Date)?
    func startRemote() {
        let r = Remote.shared
        RemoteUI.pair = { [weak self] in
            r.pair()
            self?.model.remoteQR = r.qr; self?.model.remoteApproved = false; self?.model.remoteOn = true; self?.model.remoteAsking = false
        }
        RemoteUI.allow = { [weak self] yes in
            guard let self = self else { return }
            self.model.remoteAsking = false
            if yes { r.approve(true); self.model.remoteApproved = true; self.model.remoteQR = nil; r.resend(); self.publishRemote() }
            else { r.pair(); self.model.remoteQR = r.qr }   // denied: that code is burnt, show a new one
        }
        RemoteUI.power = { [weak self] in
            if r.on { r.resend(); r.put("state", ["approved": r.approved, "on": false]); r.on = false; r.stop() }
            else { r.on = true; r.lastPhone = Date(); r.resend(); r.listen() }
            self?.model.remoteOn = r.on
        }
        RemoteUI.forget = { [weak self] in
            r.forget()
            self?.model.remoteApproved = false; self?.model.remoteOn = false; self?.model.remoteQR = nil; self?.model.remoteAsking = false
        }
        r.onCommand = { [weak self] command in self?.remoteCommand(command) }
        WebPush.onSubscriptionDropped = { [weak self] in self?.publishRemote() }
        // Over the direct link only the screen and the touchpad are taken; everything else stays on the relay.
        direct.onCommand = { [weak self] c in
            guard r.on, r.approved, ["peek", "peekStop", "ctl", "mv", "click", "rclick"].contains(c["t"] as? String ?? "") else { return }
            self?.remoteCommand(c)
        }
        direct.onChange = { [weak self] open in
            pushLog("phone: direct link " + (open ? "open" : "closed"))
            if !open { self?.controlUntil = .distantPast; self?.bigText(false) }
        }
        CometPhone.start()
        Where.shared.start()
        if r.on && r.channel != nil { r.listen() }
    }

    private var peekBusy = false
    private var peekLast = Date.distantPast
    private var peekGeneration = 0
    private let peekDailyBytes = 80_000_000   // leaves room below Spark's daily download limit

    // Remote control: a 5-minute window opened from the phone's Peek view. Moves carry an absolute,
    // normalised position plus a sequence number, so a late packet never drags the cursor back.
    private var controlUntil = Date.distantPast
    private var controlSeq = 0
    private var controlBounds = CGDisplayBounds(CGMainDisplayID())
    private var lastLeftClick = (at: Date.distantPast, point: CGPoint.zero)
    private var controlFrameDue = false
    private var lastPeekJpeg = Data()
    private var lastPeekCursor = ""
    private var lastPeekSent = Date.distantPast
    let direct = Direct()

    // While the phone's Peek view is open the Mac itself shows things bigger, as in Displays > Larger Text.
    // CGDisplaySetDisplayMode lasts only while Island runs, so a quit or crash puts the screen back by itself.
    private var normalMode: CGDisplayMode?
    private var bigSeen = Date.distantPast
    func bigText(_ on: Bool) {
        let screen = CGMainDisplayID()
        guard on else {
            if let m = normalMode { CGDisplaySetDisplayMode(screen, m, nil); normalMode = nil; pushLog("phone: screen back to normal") }
            return
        }
        bigSeen = Date()
        guard normalMode == nil, let now = CGDisplayCopyDisplayMode(screen),
              let all = CGDisplayCopyAllDisplayModes(screen, [kCGDisplayShowDuplicateLowResolutionModes: true] as CFDictionary) as? [CGDisplayMode] else { return }
        let want = Double(now.width) / 1.5, ratio = Double(now.width) / Double(now.height)
        let fits = all.filter { $0.isUsableForDesktopGUI() && $0.pixelWidth == 2 * $0.width && $0.width < now.width && abs(Double($0.width) / Double($0.height) - ratio) < 0.02 }
        guard let m = fits.min(by: { (abs(Double($0.width) - want), -$0.refreshRate) < (abs(Double($1.width) - want), -$1.refreshRate) }),
              CGDisplaySetDisplayMode(screen, m, nil) == .success else { return }
        normalMode = now
        pushLog("phone: screen at \(m.width)x\(m.height) while peeking")
        watchBig()
    }
    private func watchBig() {   // a phone that went away without saying so
        DispatchQueue.main.asyncAfter(deadline: .now() + 5) { [weak self] in
            guard let self, self.normalMode != nil else { return }
            if Date().timeIntervalSince(self.bigSeen) > 30 { self.bigText(false) } else { self.watchBig() }
        }
    }
    var controlling: Bool { Date() < controlUntil }

    func controlCursor() -> [String: Double] {
        guard let p = CGEvent(source: nil)?.location, controlBounds.width > 0 else { return [:] }
        return ["cx": Double((p.x - controlBounds.minX) / controlBounds.width), "cy": Double((p.y - controlBounds.minY) / controlBounds.height)]
    }

    func controlCommand(_ t: String, _ c: [String: Any]) {
        if t == "ctl" {
            if c["on"] as? Bool == true {
                if !AXIsProcessTrusted() {
                    AXIsProcessTrustedWithOptions([kAXTrustedCheckOptionPrompt.takeUnretainedValue() as String: true] as CFDictionary)
                    Remote.shared.putPeek(["error": "Allow Island in Accessibility on your Mac, then tap Control again."])
                    return
                }
                controlUntil = Date().addingTimeInterval(300); controlSeq = 0
                pushLog("phone: remote control on for 5 minutes")
                capturePeek(force: true)
            } else { controlUntil = .distantPast }
            return
        }
        guard controlling, let at = c["at"] as? Double, abs(Date().timeIntervalSince1970 * 1000 - at) < 30_000 else { return }
        let seq = c["n"] as? Int ?? 0
        guard seq > controlSeq, let x = c["x"] as? Double, let y = c["y"] as? Double else { return }
        controlSeq = seq
        let b = controlBounds
        let point = CGPoint(x: b.minX + CGFloat(min(max(x, 0), 0.999)) * b.width, y: b.minY + CGFloat(min(max(y, 0), 0.999)) * b.height)
        func post(_ type: CGEventType, _ button: CGMouseButton, clicks: Int64 = 1) {
            let e = CGEvent(mouseEventSource: nil, mouseType: type, mouseCursorPosition: point, mouseButton: button)
            e?.setIntegerValueField(.mouseEventClickState, value: clicks)
            e?.post(tap: .cghidEventTap)
        }
        switch t {
        case "mv": post(.mouseMoved, .left)
        case "click":
            let again = Date().timeIntervalSince(lastLeftClick.at) < 0.7 && hypot(point.x - lastLeftClick.point.x, point.y - lastLeftClick.point.y) < 8
            lastLeftClick = (again ? .distantPast : Date(), point)
            post(.mouseMoved, .left); post(.leftMouseDown, .left, clicks: again ? 2 : 1); post(.leftMouseUp, .left, clicks: again ? 2 : 1)
        case "rclick":
            post(.mouseMoved, .right); post(.rightMouseDown, .right); post(.rightMouseUp, .right)
        default: return
        }
        // One fresh frame shortly after the action settles, so the phone sees the result.
        if !controlFrameDue {
            controlFrameDue = true
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.2) { [weak self] in
                self?.controlFrameDue = false
                self?.capturePeek(force: true)
            }
        }
    }

    func capturePeek(force: Bool = false) {
        let r = Remote.shared
        let near = direct.isOpen   // same Wi-Fi: faster, sharper, and outside the daily limit
        let gap: TimeInterval = near ? (controlling ? 0.12 : 0.7) : controlling ? 0.3 : (force ? 2 : 9)
        guard r.on, r.approved, !peekBusy, Date().timeIntervalSince(peekLast) >= gap else {
            if controlling && peekBusy && !controlFrameDue {   // a capture was running: take the next one right after
                controlFrameDue = true
                DispatchQueue.main.asyncAfter(deadline: .now() + 0.3) { [weak self] in self?.controlFrameDue = false; self?.capturePeek(force: true) }
            }
            return
        }
        peekLast = Date()
        let day = Calendar.current.startOfDay(for: Date()).timeIntervalSince1970
        if UserDefaults.standard.double(forKey: "peekDay") != day {
            UserDefaults.standard.set(day, forKey: "peekDay")
            UserDefaults.standard.set(0, forKey: "peekBytes")
        }
        let used = UserDefaults.standard.integer(forKey: "peekBytes")
        let generation = peekGeneration
        guard near || used < peekDailyBytes else {
            r.putPeek(["error": "Daily Peek limit reached", "used": used])
            return
        }
        peekBusy = true
        Task { @MainActor in
            defer { peekBusy = false }
            do {
                let content = try await SCShareableContent.excludingDesktopWindows(false, onScreenWindowsOnly: true)
                guard let display = content.displays.first else { throw NSError(domain: "Peek", code: 1) }
                controlBounds = CGDisplayBounds(display.displayID)
                // Leave out Island's own panel and the cursor so they never cover what is under them.
                let own = content.applications.filter { $0.processID == ProcessInfo.processInfo.processIdentifier }
                let filter = SCContentFilter(display: display, excludingApplications: own, exceptingWindows: [])
                let config = SCStreamConfiguration()
                config.showsCursor = false
                // Control mode trades sharpness for speed: smaller, lighter frames go out several times a second.
                let fast = controlling
                // At home the phone zooms in, so capture past the point size: the screen's own pixels are there.
                let scale = near ? min(Double(filter.pointPixelScale), (fast ? 1920.0 : 2268.0) / Double(display.width)) : min(1.0, (fast ? 1024.0 : 1280.0) / Double(display.width))
                config.width = Int(Double(display.width) * scale)
                config.height = Int(Double(display.height) * scale)
                let image = try await SCScreenshotManager.captureImage(contentFilter: filter, configuration: config)
                let bitmap = NSBitmapImageRep(cgImage: image)
                var jpeg: Data?
                for quality in near ? [0.6] : fast ? [0.4, 0.28, 0.2] : [0.55, 0.4, 0.28] {
                    jpeg = bitmap.representation(using: .jpeg, properties: [.compressionFactor: quality])
                    if (jpeg?.count ?? 0) <= (fast ? 40_000 : 70_000) { break }
                }
                guard generation == peekGeneration, let jpeg = jpeg else { return }
                // Nothing changed on screen: skip the upload, it would only burn the daily budget.
                let cursor = controlCursor().map { "\($0.key)\(Int($0.value * 1000))" }.sorted().joined()
                let same = jpeg == lastPeekJpeg && cursor == lastPeekCursor
                if near ? same && Date().timeIntervalSince(lastPeekSent) < 3 : fast && same { return }
                lastPeekJpeg = jpeg; lastPeekCursor = cursor; lastPeekSent = Date()
                if near {
                    var frame: [String: Any] = ["jpg": jpeg.base64EncodedString(), "used": used, "direct": true, "at": Date().timeIntervalSince1970 * 1000]
                    frame.merge(controlCursor()) { $1 }   // the phone's zoom follows the pointer
                    if controlling { frame["ctl"] = controlUntil.timeIntervalSince1970 * 1000 }
                    direct.send(frame)
                    return
                }
                // JPEG is base64 inside AES-GCM, then the encrypted box is base64 again.
                let outgoing = (jpeg.count * 16 / 9) + 512
                guard used + outgoing <= peekDailyBytes else {
                    r.putPeek(["error": "Daily Peek limit reached", "used": used])
                    return
                }
                UserDefaults.standard.set(used + outgoing, forKey: "peekBytes")
                var frame: [String: Any] = ["jpg": jpeg.base64EncodedString(), "used": used + outgoing]
                if controlling { frame.merge(controlCursor()) { $1 }; frame["ctl"] = controlUntil.timeIntervalSince1970 * 1000 }
                r.putPeek(frame)
            } catch {
                let issue = error as NSError
                let blocked = issue.domain == "com.apple.ScreenCaptureKit.SCStreamErrorDomain" && issue.code == -3801
                if generation == peekGeneration {
                    r.putPeek(["error": blocked ? "Screen Recording blocked for Island. Re-enable it on Mac, then restart Island." : "Screen capture failed. Try Refresh.", "used": used])
                }
            }
        }
    }

    func remoteCommand(_ c: [String: Any]) {
        syncPowerMode()
        let r = Remote.shared
        guard let t = c["t"] as? String else { return }
        if !r.approved {   // nothing runs until Allow is clicked on this Mac
            if t == "hello" { model.remoteAsking = true; model.showPair = true }
            r.put("state", ["approved": false, "on": true])
            return
        }
        // Live voice chunk from the phone: transcribe on the fast small-q5_1 server and stream partial text back.
        if t == "voiceChunk", let audio = c["audio"] as? String {
            let vid = c["vid"] as? String ?? ""
            guard let data = Data(base64Encoded: audio), data.count < 12_000_000 else { return }
            Whisper.data(data, ext: c["ext"] as? String == "webm" ? "webm" : "m4a", fast: true) { text in
                if !text.isEmpty { r.put("voice", ["id": vid, "text": text, "done": false]) }
            }
            return
        }
        // A voice message from the phone: Whisper turns it into the text, then it goes through as a normal send.
        if t == "send", let audio = c["audio"] as? String {
            let vid = c["vid"] as? String ?? ""
            guard let data = Data(base64Encoded: audio), data.count < 12_000_000 else {
                r.put("voice", ["id": vid, "text": "", "done": true, "err": "Audio too large or invalid"])
                return
            }
            Whisper.data(data, ext: c["ext"] as? String == "webm" ? "webm" : "m4a") { [weak self] text in
                guard let self else { return }
                if text.isEmpty {
                    r.put("voice", ["id": vid, "text": "", "done": true, "err": "Couldn't hear anything"])
                    return
                }
                r.put("voice", ["id": vid, "text": text, "done": true])
                var next = c; next.removeValue(forKey: "audio"); next.removeValue(forKey: "vid"); next["text"] = text
                self.remoteCommand(next)
            }
            return
        }
        func live(_ id: Any?) -> Live? { model.live.first { $0.id == id as? String } }
        switch t {
        case "rtc":
            guard let sdp = c["sdp"] as? String, sdp.count < 20_000, let id = c["id"] as? String else { return }
            direct.offer(sdp) { r.put("rtc", ["id": id, "sdp": $0]) }
        case "peek":
            if let big = c["big"] as? Bool { bigText(big) }
            capturePeek(force: c["force"] as? Bool ?? false)
        case "peekStop": bigText(false); peekGeneration += 1; controlUntil = .distantPast; r.clearPeek()
        case "ctl", "mv", "click", "rclick": controlCommand(t, c)
        case "hello": r.resend(); if let c = r.channel { CometPhone.extras(c, again: true) }; CometPhone.publish()
        case "comet": CometPhone.command(c)
        case "open":
            model.remoteChat = c["id"] as? String
            remoteHistory = nil
            remoteCodexSign = ""
            phoneLooking = true
            publishRemote()
        case "close": model.remoteChat = nil
        case "hidden": phoneLooking = false
        case "dbg": pushLog("phone: \(c["m"] as? String ?? "")")   // island-remote debug trail
        case "here": phoneLooking = true
        case "provider":   // the phone's agent pill: 0 Claude, 1 Codex, 2 Gemini
            if let n = c["n"] as? Int, (0...2).contains(n) { model.selectProvider(n) }
            publishRemote()
        case "codexNew":   // the phone's + > Codex or Gemini: opens that chat (a fresh one unless a turn is still running)
            if let agent = c["agent"] as? String { model.selectProvider(agent == "gemini" ? 2 : 1) }
            if let chosen = c["model"] as? String, AgyCLI.choices.contains(where: { $0.0 == chosen }) {
                UserDefaults.standard.set(chosen, forKey: AgyCLI.preference)
                model.geminiClaudeShown = AgyCLI.isClaude
            }
            newExternalChat(alwaysFresh: true)
            model.refreshCodexUsage(force: true)
            publishRemote()
        case "dismissProgress":
            let cid = c["id"] as? String ?? ""
            let thread = model.externalChats.first(where: { $0.id == cid })?.thread
            dismissCompletedProgress(ids: [cid, thread].compactMap { $0 })
            model.externalShells[cid] = nil
        case "send" where (c["id"] as? String).flatMap({ model.externalIndex($0) }) != nil,
             "skip" where (c["id"] as? String).flatMap({ model.externalIndex($0) }) != nil,
             "end" where (c["id"] as? String).flatMap({ model.externalIndex($0) }) != nil:
            remoteCodex(t, c)
        case "send":
            guard let l = live(c["id"]) else { return }
            let text = (c["text"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
            let images = remoteImages(c)
            if text.isEmpty && images.isEmpty { return }
            sendToSession(Reply(id: l.id, title: "", text: "", folder: l.folder, pids: l.pids), l.pids, text, Array(images)) { _ in }
        case "end":
            guard let l = live(c["id"]) else { return }
            if let pid = Headless.shared.owns(l.pids) { Headless.shared.close(pid) }
            else if let left = orphan(l.pids) { if kill(pid_t(left), SIGTERM) != 0 { endSession(l.pids) } }
            else { handOff("close.json", ["pids": l.pids]) { closed in if !closed { endSession(l.pids) } } }
            if model.viewing?.id == l.id { closeChat() }
            forget(l.id)
            if model.remoteChat == l.id { model.remoteChat = nil }
        case "push":
            if let sub = c["sub"] as? [String: Any], let endpoint = sub["endpoint"] as? String, endpoint.hasPrefix("https://") {
                WebPush.subscription = sub
                if c["silent"] as? Bool != true {
                    WebPush.send(title: "Island", body: "Notifications are on", tag: "hello")
                }
                publishRemote()
            }
        case "answer":
            guard let i = model.asks.firstIndex(where: { $0.id == c["ask"] as? String }) else { return }
            var ask = model.asks[i]
            if let picks = c["answers"] as? [String: String] { ask.answers = picks }
            Headless.shared.answer(ask, allow: c["allow"] as? Bool ?? true)
            model.asks.remove(at: i)
        case "skip":
            if let l = live(c["id"]) {
                if let pid = Headless.shared.owns(l.pids) { _ = Headless.shared.interrupt(pid) }
                else { handOff("interrupt.json", ["pids": l.pids]) { _ in } }
                return
            }
            if let extId = c["id"] as? String, model.externalIndex(extId) != nil {
                if model.activeExternalId == extId, !model.codexInterrupted, let process = model.codexProcess, process.isRunning {
                    model.codexInterrupted = true
                    process.interrupt()
                } else {
                    for pid in (model.externalPids[extId] ?? []) where kill(pid_t(pid), 0) == 0 {
                        kill(pid_t(pid), SIGINT)
                    }
                }
            }
        case "new": Headless.shared.start(in: Folders.repo)
        case "resume":   // only folders the island already knows, never a path from the network
            if let id = c["id"] as? String, let folder = c["folder"] as? String, Folders.all().contains(folder) {
                Headless.shared.start(in: folder, resume: id)
            }
        case "codexResume":
            guard let id = c["id"] as? String else { return }
            let agent = c["agent"] as? String
            if agent == "gemini" { model.selectProvider(2) }
            else if agent == "codex" { model.selectProvider(1) }
            let picks = model.geminiSelected ? geminiPicks() : codexPicks()
            guard let pick = picks.first(where: { $0.id == id }) else { return }
            resumeExternal(pick)
            publishRemote()
        case "sounds":
            // The island's own reply sounds, sent once over the encrypted channel (Apple's sounds can't go on the public site).
            let tones = "/System/Library/PrivateFrameworks/ToneLibrary.framework/Versions/A/Resources/AlertTones/EncoreInfinitum/"
            var out: [String: Any] = [:]
            let all = "/System/Library/PrivateFrameworks/ToneLibrary.framework/Versions/A/Resources/AlertTones/"
            // Same files as the battery islands (soundPath), so the phone sounds like the Mac.
            for (name, file) in [("done", tones + "Droplet-EncoreInfinitum.caf"), ("ask", "/System/Library/Sounds/Funk.aiff"),
                                 ("plug", "/System/Library/Sounds/Blow.aiff"), ("unplug", "/System/Library/Sounds/Submarine.aiff"),
                                 ("low", tones + "Rattle-EncoreInfinitum.caf"), ("full", all + "Modern/Circles.m4r"),
                                 ("charged", tones + "Milestone-EncoreInfinitum.caf")] {
                if let data = phoneSound(name, file) { out[name] = data.base64EncodedString() }
            }
            r.put("sounds", out)
        case "past":
            let agent = c["agent"] as? String ?? "claude"
            let names = ["claude", "codex", "gemini"]
            let picks: [Pick]
            if agent == "all" {   // every model's past chats in one list, newest first
                let openCodex = Set(model.externalChats.filter { $0.provider == 1 }.flatMap { [$0.id, $0.thread ?? ""] })
                let openGemini = Set(model.externalChats.filter { $0.provider == 2 }.flatMap { [$0.id, $0.thread ?? ""] })
                picks = Array((chatPicks(open: Set(model.live.map { $0.id })) + codexPicks(open: openCodex) + geminiPicks(open: openGemini)).sorted { $0.stamp > $1.stamp }.prefix(20))
            } else {
                picks = Array((agent == "gemini" ? geminiPicks() : agent == "codex" ? codexPicks() : chatPicks(open: Set(model.live.map { $0.id }))).prefix(15))
            }
            r.put("past", ["agent": agent, "picks": picks.map { ["id": $0.id, "title": $0.title, "detail": $0.detail, "folder": $0.folder, "agent": names[min(max($0.provider, 0), 2)], "sonnet": $0.sonnet] }])
        case "awake":
            AlwaysOn.toggle()
            DispatchQueue.main.asyncAfter(deadline: .now() + 5) { [weak self] in self?.model.remoteAwake = AlwaysOn.state(); self?.model.remoteLid = AlwaysOn.lid() }
        case "cometPower":
            let next = (c["on"] as? Bool) ?? !model.cometOn
            model.setComet(next)
            publishRemote()
        case "sleep": AlwaysOn.command("sleep")
        case "saver":
            model.lidSaver.toggle()
            model.lidMode = model.lidSaver ? "lowpower" : "normal"
            model.listenerRequested = false
            model.listenerClosedApps = false
            UserDefaults.standard.set(model.lidSaver, forKey: "islandLidSaver")
            lidSaverStep()
        case "lidListener":
            guard model.lidClosed else { break }
            model.lidMode = "listener"
            model.lidSaver = false
            model.listenerRequested = true
            model.listenerClosedApps = false
            lidSaverStep()
        case "lidLowPower":
            guard model.lidClosed else { break }
            model.lidMode = "lowpower"
            model.listenerRequested = false
            model.listenerClosedApps = false
            model.lidSaver = true
            lidSaverStep()
        case "lidNormal":
            guard model.lidClosed else { break }
            model.lidMode = "normal"
            model.listenerRequested = false
            model.listenerClosedApps = false
            model.lidSaver = false
            lidSaverStep()
        case "off": if r.on { RemoteUI.power?() }
        default: break
        }
    }

    // Photos come as JPEG base64; saved where the island keeps its own pictures, then attached like a paste.
    func remoteImages(_ c: [String: Any]) -> [String] {
        let folder = blingDir + "/remote-images"
        try? FileManager.default.createDirectory(atPath: folder, withIntermediateDirectories: true)
        return (c["images"] as? [String] ?? []).prefix(4).compactMap { b64 -> String? in
            guard let data = Data(base64Encoded: b64), data.starts(with: [0xFF, 0xD8]), data.count < 3_000_000 else { return nil }
            let path = folder + "/\(UUID().uuidString).jpg"
            return (try? data.write(to: URL(fileURLWithPath: path))) != nil ? path : nil
        }
    }

    // The Codex chat from the phone: same queue as the island's composer, Stop interrupts the turn, End drops the chat.
    var remoteCodexSign = ""
    func codexName(_ ext: Coding.ExternalChat) -> String {
        if ext.chat.name != "New chat" { return ext.chat.name }
        guard let first = ext.messages.first(where: { $0.kind == .me })?.text, !first.isEmpty else { return "New chat" }
        return String(first.split(separator: "\n").first ?? "").prefix(48).description
    }
    func codexRow() -> [[String: Any]] {
        return model.externalChats.reversed().map { ext in
            let s = ext.chat
            let pids = model.externalPids[s.id] ?? []
            let tp = tlwPages(for: pids, conv: ext.thread ?? s.id)
            let tlw = tp.first
            let waitingPicker = tlw != nil && tlw?.keep == false
            let gemini = ext.provider == 2
            let isSonnet = gemini && (ext.modelId?.hasPrefix("claude") == true)
            let who = gemini ? (isSonnet ? "Claude Sonnet" : "Gemini Hydrogen") : "Codex"
            let busy = model.externalStarted[s.id] != nil && (gemini || !waitingPicker)
            let jobs = model.externalShells[s.id] ?? []
            return ["id": s.id, "name": codexName(ext), "state": busy ? "working" : waitingPicker ? "waiting" : "idle",
                    "detail": busy ? "\(who) is working" : waitingPicker ? "Waiting for your pick" : ext.messages.isEmpty ? "\(who) · say something" : who,
                    "shells": jobs.count, "jobs": shellJobsPayload(jobs),
                    "ctx": 0, "codex": true,
                    "agent": gemini ? "gemini" : "codex",
                    "sonnet": isSonnet,
                    "tlw": tlw?.url ?? "", "tlwTitle": tlw?.title ?? "",
                    "tlws": tp.map { ["url": $0.url, "title": $0.title, "keep": $0.keep] }]
        }
    }

    func remoteCodex(_ t: String, _ c: [String: Any]) {
        guard let targetId = (c["id"] as? String) ?? model.codexChat?.id,
              let idx = model.externalIndex(targetId) else { return }
        switch t {
        case "send":
            let text = (c["text"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
            let images = remoteImages(c)
            if text.isEmpty && images.isEmpty { return }
            model.externalChats[idx].queue.append(Message(id: UUID().uuidString, kind: .queued, text: text, images: images))
            startNextCodexTurn(chatId: targetId)
        case "skip":
            if !model.externalInterrupted.contains(targetId), let process = model.externalProcesses[targetId], process.isRunning {
                model.externalInterrupted.insert(targetId)
                if !model.externalChats[idx].queue.isEmpty { model.externalAutoSkip.insert(targetId) }
                process.interrupt()
            }
        default:   // end
            if model.remoteChat == targetId { model.remoteChat = nil }
            endCodexChat(id: targetId)
        }
        publishRemote()
    }

    private func firstReplyLine(in msgs: [Message], includeFailed: Bool = false) -> String {
        let mine = msgs.lastIndex { $0.kind == .me } ?? -1
        let last = msgs.enumerated().last {
            $0.offset > mine && ($0.element.kind == .claude || (includeFailed && $0.element.kind == .failed))
        }?.element.text ?? ""
        return last.split(separator: "\n").map { $0.trimmingCharacters(in: .whitespaces) }.first { !$0.isEmpty } ?? ""
    }

    private func sendReplyPush(title: String, line: String, tag: String) {
        let body = line.isEmpty ? "Done" : String(line.replacingOccurrences(of: "**", with: "").prefix(140))
        WebPush.send(title: title, body: body, tag: tag)
    }

    // A chat finishing or needing an answer pings the phone (only after it has said hello once).
    var remoteStates: [String: String] = [:]
    var phoneLooking = false   // the remote page is on screen (it beats every 20s while it is)
    func notifyRemote(_ asks: [[String: Any]]) {
        let asking = Set(asks.compactMap { $0["chat"] as? String })
        for l in model.live {
            let now = asking.contains(l.id) ? "waiting" : l.state
            let was = remoteStates[l.id]
            remoteStates[l.id] = now
            guard let was = was, was != now, WebPush.subscription != nil else { continue }
            pushLog("\(l.name) \(was)->\(now) looking=\(phoneLooking) open=\(model.remoteChat ?? "-") me=\(l.id) lastPhone=\(Int(Date().timeIntervalSince(Remote.shared.lastPhone)))s")
            // No ping for the chat already open on the phone's screen; it is being read there.
            if phoneLooking, model.remoteChat == l.id, Date().timeIntervalSince(Remote.shared.lastPhone) < 60 { continue }
            if (was == "working" || was == "waiting") && now == "idle" {
                // The start of Claude's reply, so the notification says something. The chat goes idle
                // before the reply lands in the transcript, so keep looking for a few seconds.
                let (name, path, id) = (l.name, l.transcript, l.id)
                func reply(_ tries: Int) {
                    let msgs = history(path)
                    let line = firstReplyLine(in: msgs)
                    pushLog("reply try \(tries): msgs=\(msgs.count) line=\(line.prefix(40))")
                    if line.isEmpty && tries > 0 {
                        DispatchQueue.main.asyncAfter(deadline: .now() + 1) { reply(tries - 1) }; return
                    }
                    sendReplyPush(title: name, line: line, tag: id)
                }
                DispatchQueue.main.asyncAfter(deadline: .now() + 1) { reply(5) }
            }
            if now == "waiting" { WebPush.send(title: l.name, body: asking.contains(l.id) ? "Needs your answer" : "Needs you", tag: l.id) }
        }
        // Codex and Antigravity (Gemini) chats live in model.externalChats rather than model.live.
        for ext in model.externalChats {
            let id = ext.chat.id
            let name = codexName(ext)
            let tlw = tlwPages(for: model.externalPids[id] ?? [], conv: ext.thread ?? id).first
            let waitingPicker = tlw != nil && tlw?.keep == false
            let gemini = ext.provider == 2
            let busy = model.externalStarted[id] != nil && (gemini || !waitingPicker)
            let now = busy ? "working" : waitingPicker ? "waiting" : "idle"
            let was = remoteStates[id]
            remoteStates[id] = now
            guard let was = was, was != now, WebPush.subscription != nil else { continue }
            pushLog("\(name) \(was)->\(now) looking=\(phoneLooking) open=\(model.remoteChat ?? "-") me=\(id) lastPhone=\(Int(Date().timeIntervalSince(Remote.shared.lastPhone)))s")
            if phoneLooking, model.remoteChat == id, Date().timeIntervalSince(Remote.shared.lastPhone) < 60 { continue }
            if (was == "working" || was == "waiting") && now == "idle" {
                sendReplyPush(title: name, line: firstReplyLine(in: ext.messages, includeFailed: true), tag: id)
            }
            if now == "waiting" { WebPush.send(title: name, body: "Needs you", tag: id) }
        }
    }

    // The 5-hour window reset after being used: island on the Mac, push + full-screen animation on the phone.
    // Only when it was used before (percent > 0), so an idle window never pings. ~/bling/refresh-test fires it once for testing.
    var refreshed: [String: Any]?
    func checkRefresh(_ usage: Usage) {
        guard let session = usage.limits.first(where: { $0.kind == "session" }) else { return }
        let defaults = UserDefaults.standard, key = "islandLastSessionPercent"
        let was = defaults.object(forKey: key) as? Double ?? 0
        defaults.set(session.percent, forKey: key)
        let test = FileManager.default.fileExists(atPath: blingDir + "/refresh-test")
        if test { try? FileManager.default.removeItem(atPath: blingDir + "/refresh-test") }
        guard test || (was >= 5 && session.percent <= 2) else { return }
        var sub = "Fresh 5 hours to use"
        if let week = usage.limits.first(where: { $0.kind == "weekly_all" }) {
            let left = Int(((week.resetsAt ?? 0) / 1000 - Date().timeIntervalSince1970).rounded())
            let d = left / 86400, h = left % 86400 / 3600, m = left % 3600 / 60
            let when = left <= 0 ? "" : d > 0 ? "\(d)d \(h)h" : h > 0 ? "\(h)h \(m)m" : "\(m)m"
            sub = "Weekly: \(Int(week.percent.rounded()))% used" + (when.isEmpty ? "" : ", resets in " + when)
        }
        let island = Process()
        island.executableURL = URL(fileURLWithPath: Bundle.main.executablePath!)
        island.arguments = ["refresh", sub, String(Int(test ? max(was, 92) : was))]
        try? island.run()
        WebPush.send(title: "5-hour limit refreshed", body: sub, tag: "limit-refresh")
        refreshed = ["at": Int(Date().timeIntervalSince1970 * 1000), "sub": sub, "was": test ? max(was, 92) : was]
        publishRemote()
    }

    func publishRemote() {
        let r = Remote.shared
        guard r.on, r.channel != nil else { return }
        if !model.listenerRequested && Date().timeIntervalSince(r.lastPhone) > Remote.idle { RemoteUI.power?(); return }
        guard r.approved else { return }
        let asks = model.asks.compactMap { a -> [String: Any]? in
            guard let l = model.live.first(where: { $0.pids.contains(a.pid) }) else { return nil }
            return ["id": a.id, "chat": l.id, "tool": a.tool, "what": purpose(a.tool, a.input),
                    "questions": a.questions.map { q -> [String: Any] in
                        ["question": q["question"] as? String ?? "",
                         "options": (q["options"] as? [[String: Any]] ?? []).compactMap { $0["label"] as? String }] }]
        }
        notifyRemote(asks)
        let batteryLimit: Int = {
            guard let text = try? String(contentsOfFile: "/etc/battcap.conf", encoding: .utf8),
                  let line = text.split(separator: "\n").first(where: { $0.hasPrefix("limit=") }),
                  let val = Int(line.dropFirst(6)) else { return 100 }
            return val
        }()
        r.put("state", ["approved": true, "on": true, "vapid": WebPush.publicKey, "push": WebPush.subscription != nil, "beat": Int(Date().timeIntervalSince1970 / 60), "awake": model.remoteAwake, "lid": model.remoteLid, "clam": model.lidClosed, "saver": model.lidSaver, "lidMode": model.lidMode, "comet": model.cometOn, "lowPower": ProcessInfo.processInfo.isLowPowerModeEnabled, "listenerPending": model.listenerRequested && !model.listenerClosedApps, "sched": model.schedJSON, "battery": model.battery, "batteryLimit": batteryLimit, "charging": model.charging, "temp": model.temp?.soc.map { Int($0.rounded()) } ?? NSNull(), "deploy": model.deployLevel, "deployText": model.deployText, "blog": model.batLog.json,
                        "chats": model.live.filter { model.hidden[$0.id] == nil }.map {
                            let tp = tlwPages(for: tlwPids($0.id, $0.pids), conv: $0.id)
                            return ["id": $0.id, "name": $0.name, "state": $0.state, "detail": $0.detail, "shells": $0.shells ?? 0, "jobs": shellJobsPayload($0.jobs ?? []), "ctx": contextTokens($0.transcript), "tlw": tp.first?.url ?? "", "tlwTitle": tp.first?.title ?? "", "tlws": tp.map { ["url": $0.url, "title": $0.title, "keep": $0.keep] }] } + codexRow(),
                        "codexModel": CodexCLI.modelLabel + (model.codexFast ? " · Fast" : ""),
                        "geminiModel": AgyCLI.modelLabel,
                        "geminiModelId": AgyCLI.model,
                        "provider": model.provider,
                        "geminiLimits": (model.geminiLimits ?? []).map { ["kind": $0.kind, "label": $0.label, "percent": $0.percent, "resets": $0.resetsAt ?? 0] },
                        "codexLimits": (model.codexLimits ?? []).prefix(2).map { ["label": $0.label, "percent": $0.percent, "resets": $0.resetsAt ?? 0] },
                        "asks": asks,
                        // Usage windows as the strip shows them (5-hour, weekly): percent used and when each resets (ms).
                        "limits": (model.usage?.limits ?? []).prefix(3).map { ["label": $0.label, "percent": $0.percent, "resets": $0.resetsAt ?? 0] },
                        "refreshed": refreshed ?? [:]])
        if phoneLooking, !model.externalChats.isEmpty { model.refreshCodexUsage() }
        if let rid = model.remoteChat, let ext = model.externalChats.first(where: { $0.id == rid }) {   // external chat lives in memory, so it goes up as is
            let s = ext.chat
            let started = model.externalStarted[s.id]
            let shown = Array(ext.messages.suffix(80)) + ext.queue, texts = phoneTexts(shown)
            let rows = zip(shown, texts).map { m, text -> [String: Any] in
                var row: [String: Any] = ["id": m.id, "k": "\(m.kind)", "x": text]
                if !m.images.isEmpty { row["img"] = m.images.count }
                return row
            }
            let sign = "\(s.id)|\(rows.count)|\(ext.messages.last?.id ?? "")|\(started?.timeIntervalSince1970 ?? 0)"
            if remoteCodexSign == sign { return }
            remoteCodexSign = sign
            let gemini = ext.provider == 2
            let modelLabel = gemini ? (AgyCLI.choices.first { $0.0 == ext.modelId }?.1 ?? AgyCLI.modelLabel) : CodexCLI.modelLabel + (model.codexFast ? " · Fast" : "")
            r.put("chat", ["id": s.id, "name": codexName(ext), "messages": rows, "start": started?.timeIntervalSince1970 ?? 0, "tokens": 0, "ctx": 0, "codex": true, "agent": gemini ? "gemini" : "codex",
                            "version": gemini ? AgyCLI.version : CodexCLI.version, "model": modelLabel, "cwd": s.folder.replacingOccurrences(of: NSHomeDirectory(), with: "~")])
            return
        }
        remoteCodexSign = ""
        // The chat open on the phone, re-read whenever its transcript changes.
        guard let id = model.remoteChat, let l = model.live.first(where: { $0.id == id }) else { return }
        let changed = (try? FileManager.default.attributesOfItem(atPath: l.transcript))?[.modificationDate] as? Date ?? .distantPast
        if remoteHistory?.id == id && remoteHistory?.date == changed { return }
        remoteHistory = (id, changed)
        let path = l.transcript, name = l.name, folder = l.folder
        DispatchQueue.global(qos: .utility).async {
            let shown = Array(history(path).suffix(80)), texts = phoneTexts(shown)
            let messages = zip(shown, texts).map { m, text -> [String: Any] in
                var row: [String: Any] = ["id": m.id, "k": "\(m.kind)", "x": text]
                if !m.input.isEmpty { row["in"] = m.input }
                if !m.images.isEmpty { row["img"] = m.images.count }
                return row
            }
            // The working line as the island shows it: the turn's start and tokens; the phone ticks the seconds.
            let turn = turnSoFar(path)
            // Version + folder for the phone's Claude Code welcome banner, from the transcript's first rows.
            var version = "", cwd = ""
            if let fh = FileHandle(forReadingAtPath: path) {
                let head = String(decoding: fh.readData(ofLength: 65536), as: UTF8.self); fh.closeFile()
                for line in head.split(separator: "\n") where version.isEmpty || cwd.isEmpty {
                    guard let row = try? JSONSerialization.jsonObject(with: Data(line.utf8)) as? [String: Any] else { continue }
                    if version.isEmpty, let v = row["version"] as? String { version = v }
                    if cwd.isEmpty, let c = row["cwd"] as? String { cwd = c.replacingOccurrences(of: NSHomeDirectory(), with: "~") }
                }
            }
            // A new chat has no transcript yet: the Mac's Welcome reads the same session file.
            let info = Welcome.info(id)
            if version.isEmpty { version = info.version }
            if cwd.isEmpty { cwd = (folder as NSString).abbreviatingWithTildeInPath }
            DispatchQueue.main.async { Remote.shared.put("chat", ["id": id, "name": name, "messages": Array(messages), "start": turn.start ?? l.at, "tokens": turn.tokens, "ctx": contextTokens(path), "version": version, "model": info.model, "cwd": cwd]) }
        }
    }

    // + or a past chat from the sidebar: the session opens here once it turns up.
    func newExternalChat(alwaysFresh: Bool = false) {
        let p = model.provider == 2 ? 2 : 1
        if !alwaysFresh, let empty = model.externalChats.last(where: { $0.provider == p && $0.messages.isEmpty && model.externalStarted[$0.id] == nil }) {
            model.activeExternalId = empty.id
            show(empty.chat)
            return
        }
        if alwaysFresh {
            model.externalChats.removeAll { $0.provider == p && $0.messages.isEmpty && $0.queue.isEmpty && model.externalStarted[$0.id] == nil }
        }
        let session = Viewing(id: UUID().uuidString, name: "New chat", folder: Folders.repo, pids: [], transcript: "", codex: true)
        model.externalChats.append(Coding.ExternalChat(provider: p, chat: session, messages: [], queue: [], thread: nil, modelId: p == 2 ? AgyCLI.model : nil))
        model.activeExternalId = session.id
        model.saveCodex()
        show(session)
    }

    func resumeExternal(_ pick: Pick) {
        guard let id = pick.resume else { return }
        let p = pick.provider == 2 ? 2 : pick.provider == 1 ? 1 : (model.provider == 2 ? 2 : 1)
        if let existing = model.externalChats.first(where: { $0.provider == p && ($0.thread == id || $0.id == id) }) {
            model.activeExternalId = existing.id
            show(existing.chat)
            return
        }
        let session = Viewing(id: id, name: pick.title, folder: pick.folder, pids: [], transcript: pick.preview, codex: true)
        let msgs = p == 2 ? geminiHistory(pick.preview) : codexHistory(pick.preview)
        let modelId = p == 2 ? (pick.sonnet ? "claude-sonnet-5-5-medium" : "gemini-4-hydrogen-medium") : nil
        model.externalChats.append(Coding.ExternalChat(provider: p, chat: session, messages: msgs, queue: [], thread: id, modelId: modelId))
        model.activeExternalId = session.id
        model.saveCodex()
        show(session)
    }

    func startHere(_ folder: String, resume: String?) {
        model.awaiting = (Set(model.live.map { $0.id }), Date().addingTimeInterval(20))
        if Headless.shared.start(in: folder, resume: resume) == nil { model.awaiting = nil }
    }

    func sendCodex(_ text: String, images: [String]) {
        if images.isEmpty && text == "/fast" {
            model.codexFast.toggle()
            UserDefaults.standard.set(model.codexFast, forKey: CodexCLI.fastPreference)
            model.draft = ""
            model.failed = false
            return
        }
        guard let id = model.viewing?.codex == true ? model.viewing?.id : model.codexChat?.id else { return }
        if let i = model.externalIndex(id) {
            model.externalChats[i].queue.append(Message(id: UUID().uuidString, kind: .queued, text: text, images: images))
        }
        model.draft = ""
        model.images = []
        model.failed = false
        startNextCodexTurn(chatId: id)
    }

    func renameExternalIfNew(_ chatId: String, from text: String) {
        guard let i = model.externalIndex(chatId), model.externalChats[i].chat.name == "New chat" else { return }
        let raw = text.split(separator: "\n", omittingEmptySubsequences: true).first.map(String.init) ?? ""
        let title = String((raw.isEmpty ? "Image" : raw).prefix(60))
        let old = model.externalChats[i].chat
        let updated = Viewing(id: old.id, name: title, folder: old.folder, pids: old.pids, transcript: old.transcript, codex: true)
        model.externalChats[i].chat = updated
        if model.viewing?.id == chatId {
            model.viewing = updated
            chatWindow?.title = title
        }
        model.saveCodex()
    }

    func startNextCodexTurn(chatId: String? = nil) {
        guard let targetId = chatId ?? model.codexChat?.id,
              let idx = model.externalIndex(targetId),
              model.externalProcesses[targetId] == nil,
              !model.externalChats[idx].queue.isEmpty else { return }
        let batch = model.externalChats[idx].queue
        let combinedText = batch.map(\.text).filter { !$0.isEmpty }.joined(separator: "\n\n")
        let combinedImages = batch.flatMap(\.images)
        let session = model.externalChats[idx].chat
        let chatProvider = model.externalChats[idx].provider
        if chatProvider == 2 { startNextGeminiTurn(session: session, batch: batch, combinedText: combinedText, combinedImages: combinedImages); return }
        let serviceTier = model.codexFast ? "fast" : "default"
        let turnModel = batch.contains { hasAstraPrefix($0.text) } ? "gpt-6.3-astra" : CodexCLI.model
        var arguments = ["-c", "model=\"\(turnModel)\"", "-c", "model_reasoning_effort=\"medium\"", "-c", "service_tier=\"\(serviceTier)\"", "exec"]
        if model.externalChats[idx].thread != nil { arguments.append("resume") }
        arguments.append("--dangerously-bypass-approvals-and-sandbox")
        arguments.append("--json")
        for image in combinedImages { arguments += ["--image", image] }
        if let thread = model.externalChats[idx].thread { arguments.append(thread) }
        arguments.append("--")
        arguments.append("-")
        let input = Pipe(), output = Pipe()
        guard let child = CodexCLI.process(arguments) else {
            model.failed = true
            return
        }
        child.currentDirectoryURL = URL(fileURLWithPath: session.folder)
        child.standardInput = input
        child.standardOutput = output
        child.standardError = FileHandle.nullDevice
        do { try child.run() } catch {
            model.failed = true
            return
        }
        model.externalChats[idx].queue.removeAll()
        model.failed = false
        model.externalProcesses[targetId] = child
        model.externalPids[targetId, default: []].append(Int(child.processIdentifier))
        model.externalInterrupted.remove(targetId)
        model.externalStarted[targetId] = Date()
        syncPowerMode()
        renameExternalIfNew(targetId, from: batch[0].text)
        for item in batch { addCodexMessage(.me, item.text.isEmpty ? "Image" : item.text, images: item.images, to: targetId) }
        publishRemote()
        DispatchQueue.global(qos: .userInitiated).async { [weak self] in
            let wireText = rewritingBtw(combinedText)
            try? input.fileHandleForWriting.write(contentsOf: Data(wireText.utf8))
            try? input.fileHandleForWriting.close()
            var buffer = Data()
            var sawResult = false
            while !sawResult {
                let chunk = output.fileHandleForReading.availableData
                if chunk.isEmpty { break }
                buffer.append(chunk)
                while let newline = buffer.firstIndex(of: 10) {
                    let line = buffer.prefix(upTo: newline)
                    buffer.removeSubrange(...newline)
                    guard let event = (try? JSONSerialization.jsonObject(with: line)) as? [String: Any] else { continue }
                    if let t = event["type"] as? String, t == "turn.completed" || t == "turn.failed" { sawResult = true }
                    DispatchQueue.main.async { [weak self] in
                        guard let self, self.model.externalIndex(targetId) != nil else { return }
                        self.readCodexEvent(event, for: targetId)
                    }
                }
            }
            self?.waitForChildExit(child, afterResult: sawResult)
            DispatchQueue.main.async { [weak self] in
                guard let self, let i = self.model.externalIndex(targetId) else { return }
                if self.model.externalInterrupted.contains(targetId) {
                    if self.model.externalAutoSkip.remove(targetId) == nil { self.addCodexMessage(.ended, "Turn interrupted", to: targetId) }
                } else if !sawResult && child.terminationStatus != 0 && self.model.externalChats[i].messages.last?.kind != .failed {
                    self.addCodexMessage(.failed, "Codex exited before completing the turn.", to: targetId)
                }
                self.model.externalProcesses[targetId] = nil
                self.model.externalStarted[targetId] = nil
                self.model.externalDetail[targetId] = nil
                self.model.externalInterrupted.remove(targetId)
                self.model.refreshCodexUsage()
                self.startNextCodexTurn(chatId: targetId)
                self.publishRemote()
            }
        }
    }

    // One `agy -p` run per turn; the conversation id from the first turn resumes the thread.
    func startNextGeminiTurn(session: Viewing, batch: [Message], combinedText: String, combinedImages: [String], retriesLeft: Int = 2, appendUserMessages: Bool = true) {
        let targetId = session.id
        guard let idx = model.externalIndex(targetId) else { return }
        guard AgyCLI.executable != nil else {
            model.externalChats[idx].queue.removeAll()
            addCodexMessage(.failed, "Antigravity CLI isn't installed. Terminal is opening to install it and sign you in.", to: targetId)
            launchAgySetup()
            return
        }
        let baseModel = model.externalChats[idx].modelId ?? AgyCLI.model
        if model.externalChats[idx].modelId == nil { model.externalChats[idx].modelId = baseModel; model.saveCodex() }
        let usePlan = hasPlanPrefix(combinedText)
        let isHydrogen = baseModel.hasPrefix("gemini-4-hydrogen") || baseModel.hasPrefix("gemini-hydrogen") || baseModel.hasPrefix("gemini-4-neon")
        let isClaudeAgy = baseModel.hasPrefix("claude-sonnet") || baseModel.hasPrefix("claude-opus")
        let useNeon = isHydrogen && (hasNeonPrefix(combinedText) || usePlan)
        let useOpus = isClaudeAgy && (hasOpusPrefix(combinedText) || usePlan)
        let chosenModel = useNeon ? "gemini-4-neon-xhigh" : useOpus ? "claude-opus-5-5-high" : baseModel
        var arguments = ["--model", chosenModel, "--dangerously-skip-permissions", "--output-format", "stream-json"]
        if usePlan { arguments += ["--mode", "plan"] }
        if let thread = model.externalChats[idx].thread { arguments += ["--conversation", thread] }
        let stripped = usePlan ? stripPlanPrefix(combinedText) : useNeon ? stripNeonPrefix(combinedText) : useOpus ? stripOpusPrefix(combinedText) : combinedText
        var prompt = rewritingBtw(usePlan ? planWirePrefix + stripped : stripped)
        for image in combinedImages { prompt += "\n[image: \(image)]" }
        arguments += ["-p", prompt]
        let output = Pipe()
        guard let child = AgyCLI.process(arguments) else { model.failed = true; return }
        child.currentDirectoryURL = URL(fileURLWithPath: session.folder)
        child.standardOutput = output
        child.standardError = FileHandle.nullDevice
        do { try child.run() } catch { model.failed = true; return }
        model.externalChats[idx].queue.removeAll()
        model.failed = false
        model.externalProcesses[targetId] = child
        model.externalPids[targetId, default: []].append(Int(child.processIdentifier))
        model.externalInterrupted.remove(targetId)
        model.externalStarted[targetId] = Date()
        syncPowerMode()
        if appendUserMessages {
            renameExternalIfNew(targetId, from: batch[0].text)
            for item in batch { addCodexMessage(.me, item.text.isEmpty ? "Image" : item.text, images: item.images, to: targetId) }
        }
        publishRemote()
        DispatchQueue.global(qos: .userInitiated).async { [weak self] in
            var buffer = Data()
            var raw = ""
            var sawResult = false
            var shouldRetry = false
            while !sawResult {
                let chunk = output.fileHandleForReading.availableData
                if chunk.isEmpty { break }
                buffer.append(chunk)
                while let newline = buffer.firstIndex(of: 10) {
                    let line = buffer.prefix(upTo: newline)
                    buffer.removeSubrange(...newline)
                    guard let event = (try? JSONSerialization.jsonObject(with: line)) as? [String: Any] else {
                        raw += String(decoding: line, as: UTF8.self) + "\n"
                        continue
                    }
                    if event["event"] as? String == "result" {
                        sawResult = true
                        let res = event["result"] as? [String: Any]
                        let status = res?["status"] as? String
                        let err = (res?["error"] as? String ?? "").lowercased()
                        if status != "SUCCESS", retriesLeft > 0,
                           err.contains("empty conversation id") || err.contains("initialized by another opener") {
                            shouldRetry = true
                            continue
                        }
                    }
                    DispatchQueue.main.async { [weak self] in
                        guard let self, self.model.externalIndex(targetId) != nil else { return }
                        self.readGeminiEvent(event, for: targetId)
                    }
                }
            }
            self?.waitForChildExit(child, afterResult: sawResult)
            if !shouldRetry && !sawResult && retriesLeft > 0 && child.terminationStatus != 0 {
                let lowerRaw = raw.lowercased()
                if lowerRaw.contains("empty conversation id") || lowerRaw.contains("initialized by another opener") {
                    shouldRetry = true
                }
            }
            DispatchQueue.main.async { [weak self] in
                guard let self, let i = self.model.externalIndex(targetId) else { return }
                if shouldRetry && !self.model.externalInterrupted.contains(targetId) {
                    self.model.externalProcesses[targetId] = nil
                    DispatchQueue.main.asyncAfter(deadline: .now() + 0.3) { [weak self] in
                        guard let self, let current = self.model.externalIndex(targetId) else { return }
                        let s = self.model.externalChats[current].chat
                        self.startNextGeminiTurn(session: s, batch: batch, combinedText: combinedText, combinedImages: combinedImages, retriesLeft: retriesLeft - 1, appendUserMessages: false)
                    }
                    return
                }
                if self.model.externalInterrupted.contains(targetId) {
                    if self.model.externalAutoSkip.remove(targetId) == nil { self.addCodexMessage(.ended, "Turn interrupted", to: targetId) }
                } else if !sawResult && child.terminationStatus != 0 && self.model.externalChats[i].messages.last?.kind != .failed {
                    let signedOut = raw.lowercased().contains("sign in")
                    self.addCodexMessage(.failed, signedOut ? "Gemini is signed out. Terminal is opening so you can sign in." : "Gemini exited before completing the turn.", to: targetId)
                    if signedOut { launchAgySetup() }
                }
                self.model.externalProcesses[targetId] = nil
                self.model.externalStarted[targetId] = nil
                self.model.externalDetail[targetId] = nil
                self.model.externalInterrupted.remove(targetId)
                self.model.refreshCodexUsage()
                self.startNextCodexTurn(chatId: targetId)
                self.publishRemote()
            }
        }
    }

    /// Avoids blocking the queue forever if a CLI child emits its final result (or ignores SIGINT) and hangs on exit.
    private func waitForChildExit(_ child: Process, afterResult: Bool) {
        guard afterResult, child.isRunning else { child.waitUntilExit(); return }
        let exited = DispatchSemaphore(value: 0)
        DispatchQueue.global(qos: .utility).async {
            child.waitUntilExit()
            exited.signal()
        }
        if exited.wait(timeout: .now() + 2.0) == .timedOut, child.isRunning {
            child.terminate()
            if exited.wait(timeout: .now() + 1.0) == .timedOut, child.isRunning {
                kill(child.processIdentifier, SIGKILL)
                child.waitUntilExit()
            }
        }
    }

    // Between steps: if non-/btw messages are queued, stop the turn here so they are taken up next instead of after it all ends.
    // `/btw` side questions stay queued so they never interrupt an ongoing process.
    func autoSkipForQueue(_ chatId: String) {
        guard let i = model.externalIndex(chatId),
              model.externalChats[i].queue.contains(where: { !isBtwText($0.text) }),
              !model.externalInterrupted.contains(chatId),
              let process = model.externalProcesses[chatId], process.isRunning else { return }
        model.externalInterrupted.insert(chatId)
        model.externalAutoSkip.insert(chatId)
        process.interrupt()
        DispatchQueue.main.asyncAfter(deadline: .now() + 2.0) { [weak self] in
            guard let self, process.isRunning, self.model.externalProcesses[chatId] === process else { return }
            process.terminate()
            DispatchQueue.main.asyncAfter(deadline: .now() + 1.0) { [weak self] in
                guard let self, process.isRunning, self.model.externalProcesses[chatId] === process else { return }
                kill(process.processIdentifier, SIGKILL)
            }
        }
    }

    func readGeminiEvent(_ event: [String: Any], for chatId: String) {
        guard let idx = model.externalIndex(chatId) else { return }
        switch event["event"] as? String {
        case "init":
            if let id = event["conversation_id"] as? String {
                model.externalChats[idx].thread = id
            }
            if let initObj = event["init"] as? [String: Any], let m = initObj["model"] as? String, !m.isEmpty {
                model.externalChats[idx].modelId = m
            }
            model.saveCodex()
        case "step_update":
            guard let step = event["step_update"] as? [String: Any], let type = step["step_type"] as? String,
                  type != "user_input",
                  let index = step["step_index"] as? Int else { return }
            let state = step["state"] as? String ?? ""
            if type == "agent_response" {
                let delta = step["text_delta"] as? String ?? ""
                let msgId = "gemini-msg-\(index)"
                if !delta.isEmpty {
                    if let m = model.externalChats[idx].messages.firstIndex(where: { $0.id == msgId }) {
                        model.externalChats[idx].messages[m].text += delta
                    } else {
                        let trimmed = delta.drop(while: \.isNewline)
                        if !trimmed.isEmpty {
                            let message = Message(id: msgId, kind: .claude, text: String(trimmed))
                            model.externalChats[idx].messages.append(message)
                            if model.viewing?.id == chatId { freshReplies.insert(msgId) }
                        }
                    }
                }
                if state == "DONE", let m = model.externalChats[idx].messages.firstIndex(where: { $0.id == msgId }) {
                    model.externalChats[idx].messages[m].text = model.externalChats[idx].messages[m].text.trimmingCharacters(in: .whitespacesAndNewlines)
                    if model.externalChats[idx].messages[m].text.isEmpty { model.externalChats[idx].messages.remove(at: m) }
                    model.saveCodex()
                }
                if model.viewing?.id == chatId { model.messages = model.externalChats[idx].messages }
                if model.popoutSession?.id == chatId { model.popoutMessages = model.externalChats[idx].messages }
                return
            }
            let id = "gemini-step-\(index)"
            if state == "ACTIVE" {
                let toolName = step["tool_name"] as? String ?? type
                let params = (step["tool_info"] as? [String: Any])?["parameters"] as? [String: Any] ?? [:]
                let call = agyToolMessage(id: id, name: toolName, params: params)
                model.externalDetail[chatId] = call.text.replacingOccurrences(of: "  ", with: " ")
                if !model.externalChats[idx].messages.contains(where: { $0.id == id }) {
                    model.externalChats[idx].messages.append(call)
                    model.saveCodex()
                    if model.viewing?.id == chatId {
                        freshReplies.insert(id)
                        model.messages = model.externalChats[idx].messages
                    }
                }
            } else if state == "DONE" {
                model.externalDetail[chatId] = nil
                if type == "tool" { autoSkipForQueue(chatId) }
            }
            if state == "DONE",
               let output = (step["tool_info"] as? [String: Any])?["output"] as? String, !output.isEmpty {
                let resultId = "gemini-res-\(index)"
                if !model.externalChats[idx].messages.contains(where: { $0.id == resultId }) {
                    let lines = output.split(separator: "\n", omittingEmptySubsequences: true)
                    let shown = lines.prefix(4).map { String($0.prefix(160)) }.joined(separator: "\n")
                    let res = Message(id: resultId, kind: .result, text: shown + (lines.count > 4 ? "\n… \(lines.count - 4) more lines" : ""))
                    model.externalChats[idx].messages.append(res)
                    model.saveCodex()
                    if model.viewing?.id == chatId { model.messages = model.externalChats[idx].messages }
                }
            }
        case "result":
            let result = event["result"] as? [String: Any]
            let started = model.externalStarted[chatId]
            model.externalStarted[chatId] = nil
            model.externalDetail[chatId] = nil
            if result?["status"] as? String == "SUCCESS" {
                let text = (result?["response"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
                let lastMe = model.externalChats[idx].messages.lastIndex(where: { $0.kind == .me }) ?? -1
                let streamedThisTurn = model.externalChats[idx].messages.enumerated().contains { $0.offset > lastMe && $0.element.id.hasPrefix("gemini-msg-") }
                if !text.isEmpty && !streamedThisTurn { addCodexMessage(.claude, text, to: chatId) }
                let ms = started.map { Date().timeIntervalSince($0) * 1000 } ?? (result?["duration_seconds"] as? Double).map { $0 * 1000 } ?? 0
                addCodexMessage(.done, turnLine(UUID().uuidString, ms: ms, at: Date()), to: chatId)
                if !model.externalInterrupted.contains(chatId) { playReplySound(delay: 0) }
            } else if !model.externalInterrupted.contains(chatId) && !model.externalAutoSkip.contains(chatId) {
                addCodexMessage(.failed, result?["error"] as? String ?? "Gemini could not complete the turn.", to: chatId)
            }
        default:
            break
        }
    }

    func addCodexMessage(_ kind: Message.Kind, _ text: String, images: [String] = [], to chatId: String? = nil) {
        guard let targetId = chatId ?? model.codexChat?.id,
              let idx = model.externalIndex(targetId) else { return }
        let message = Message(id: UUID().uuidString, kind: kind, text: text, images: images)
        model.externalChats[idx].messages.append(message)
        model.saveCodex()
        if model.viewing?.id == targetId {
            if kind != .result { freshReplies.insert(message.id) }
            model.messages = model.externalChats[idx].messages
        }
        if model.popoutSession?.id == targetId {
            model.popoutMessages = model.externalChats[idx].messages
        }
    }

    func readCodexEvent(_ event: [String: Any], for chatId: String) {
        guard let idx = model.externalIndex(chatId) else { return }
        switch event["type"] as? String {
        case "thread.started":
            model.externalChats[idx].thread = event["thread_id"] as? String ?? model.externalChats[idx].thread
            model.saveCodex()
        case "item.started", "item.completed":
            guard let item = event["item"] as? [String: Any] else { return }
            let completed = event["type"] as? String == "item.completed"
            if completed, item["type"] as? String == "agent_message", let text = item["text"] as? String {
                addCodexMessage(.claude, text, to: chatId)
            } else if item["type"] as? String == "command_execution", let command = item["command"] as? String {
                let id = "codex-command-" + (item["id"] as? String ?? UUID().uuidString)
                if !model.externalChats[idx].messages.contains(where: { $0.id == id }) {
                    var call = Message(id: id, kind: .tool, text: "Bash  " + String(command.prefix(120)))
                    call.input = String(command.prefix(600))
                    model.externalChats[idx].messages.append(call)
                    model.saveCodex()
                    if model.viewing?.id == chatId { model.messages = model.externalChats[idx].messages }
                }
                if completed, let output = item["aggregated_output"] as? String, !output.isEmpty {
                    let lines = output.split(separator: "\n", omittingEmptySubsequences: true)
                    let shown = lines.prefix(4).map { String($0.prefix(160)) }.joined(separator: "\n")
                    addCodexMessage(.result, shown + (lines.count > 4 ? "\n… \(lines.count - 4) more lines" : ""), to: chatId)
                }
                if completed { autoSkipForQueue(chatId) }
            }
        case "turn.completed":
            let ms = model.externalStarted[chatId].map { Date().timeIntervalSince($0) * 1000 } ?? 0
            model.externalStarted[chatId] = nil
            addCodexMessage(.done, turnLine(UUID().uuidString, ms: ms, at: Date()), to: chatId)
            if !model.externalInterrupted.contains(chatId) { playReplySound(delay: 0) }
        case "turn.failed":
            model.externalStarted[chatId] = nil
            let error = event["error"] as? [String: Any]
            addCodexMessage(.failed, error?["message"] as? String ?? "Codex could not complete the turn.", to: chatId)
        default:
            break
        }
    }

    func endCodexChat(id: String? = nil) {
        guard let targetId = id ?? (model.viewing?.codex == true ? model.viewing?.id : model.codexChat?.id) else { return }
        let process = model.externalProcesses[targetId]
        if model.viewing?.id == targetId { closeChat(keepWindow: model.expanded) }
        model.externalProcesses[targetId] = nil
        model.externalStarted[targetId] = nil
        model.externalInterrupted.remove(targetId)
        model.externalChats.removeAll { $0.id == targetId }
        if model.activeExternalId == targetId {
            model.activeExternalId = nil
        }
        model.saveCodex()
        if let process, process.isRunning { process.terminate() }
    }

    // The chat window's ×: close the session itself, like pressing a chip's × twice.
    func endChat() {
        guard let session = model.viewing else { return }
        endChat(id: session.id, codex: session.codex, fallbackPids: session.pids)
    }

    func endChat(id: String, codex: Bool, fallbackPids: [Int] = []) {
        if codex { endCodexChat(id: id); return }
        let pids = model.live.first { $0.id == id }?.pids ?? fallbackPids
        let finish: () -> Void = { [weak self] in
            guard let self = self else { return }
            if self.model.viewing?.id == id { self.closeChat(keepWindow: self.model.expanded) }
            if let r = self.model.replies.first(where: { $0.id == id }) { self.close(r) }
            self.forget(id)
        }
        if pids.isEmpty { finish(); return }
        if let pid = Headless.shared.owns(pids) { Headless.shared.close(pid); finish(); return }
        if let left = orphan(pids) { if kill(pid_t(left), SIGTERM) != 0 { endSession(pids) }; finish(); return }
        handOff("close.json", ["pids": pids]) { closed in
            if !closed { endSession(pids) }
            finish()
        }
    }

    func closeChat(keepWindow: Bool = false) {
        model.confirmEnd = false
        model.switchDraft(from: model.viewing?.id, to: nil)
        model.viewing = nil
        model.messages = []
        if !keepWindow {
            model.chatVisible = false
            chatWindow?.orderOut(nil)
            settle()
            syncPowerMode()
        }
    }

    func windowDidMiniaturize(_ notification: Notification) {
        guard let w = notification.object as? NSWindow else { return }
        if w === chatWindow && model.chatVisible { model.chatVisible = false; syncPowerMode() }
        if w === popoutWindow && model.popoutVisible { model.popoutVisible = false; syncPowerMode() }
    }
    func windowDidDeminiaturize(_ notification: Notification) {
        guard let w = notification.object as? NSWindow else { return }
        if w === chatWindow && !model.chatVisible { model.chatVisible = true; syncPowerMode() }
        if w === popoutWindow && !model.popoutVisible { model.popoutVisible = true; syncPowerMode() }
    }
    func windowDidChangeOcclusionState(_ notification: Notification) {
        guard let w = notification.object as? NSWindow else { return }
        let vis = w.isVisible && !w.isMiniaturized && w.occlusionState.contains(.visible)
        if w === chatWindow && model.chatVisible != vis { model.chatVisible = vis; syncPowerMode() }
        if w === popoutWindow && model.popoutVisible != vis { model.popoutVisible = vis; syncPowerMode() }
    }

    // Dock icon or Cmd-Tab: bring the app window up on the chat looked at last.
    func applicationShouldHandleReopen(_ sender: NSApplication, hasVisibleWindows flag: Bool) -> Bool {
        if !(chatWindow?.isVisible ?? false) { toggleFullKey() } else { NSApp.activate(ignoringOtherApps: true) }
        return true
    }

    func windowShouldClose(_ sender: NSWindow) -> Bool {
        if sender === popoutWindow { closePopout(); return false }
        if sender === chatWindow { closeChat(); return false }
        return true
    }

    // Opened only for a reply: once it is read, closed or answered, hide again right away.
    func settle() {
        if model.peeking && model.replies.isEmpty && model.picker == nil && !model.hover { model.peeking = false; model.shut = true }
    }

    func close(_ reply: Reply) {
        if model.composing == reply.id { model.composing = nil }
        model.replies.removeAll { $0.id == reply.id }
        model.pending.removeAll { $0.id == reply.id }
        settle()
    }

    var known: [String: (pids: [Int], name: String, checked: Date)] = [:]

    // Every open session: busy or idle from Claude Code's own list, the detail from bling/status.py.
    var reopen = Headless.shared.saved()
    // A chat closed by hand is gone: off the list, not reopened after a restart, nothing left unread.
    func forget(_ id: String) {
        model.hidden[id] = Date().timeIntervalSince1970
        model.pending.removeAll { $0.id == id }
        reopen.removeAll { $0 == id }
        Headless.shared.forget(id)
    }
    func readLive() {
        let files = FileManager.default, folder = NSHomeDirectory() + "/.claude/sessions"
        var running: [Running] = []
        let cometHome = NSHomeDirectory() + "/Library/Application Support/Comet"
        for name in (try? files.contentsOfDirectory(atPath: folder)) ?? [] where name.hasSuffix(".json") {
            guard let data = files.contents(atPath: folder + "/" + name),
                  let session = try? JSONDecoder().decode(Running.self, from: data),
                  session.kind == "interactive", session.cwd != cometHome, kill(pid_t(session.pid), 0) == 0 else { continue }
            running.append(session)
        }
        // Reopen once the old process has finished its turn and gone, so one chat never has two writers.
        reopen.removeAll { id in
            if running.contains(where: { $0.sessionId == id }) { return false }
            guard let folder = Folders.of(id) else { return false }
            return Headless.shared.start(in: folder, resume: id) != nil
        }
        for session in running where Headless.shared.owns([session.pid]) != nil && files.fileExists(atPath: transcriptPath(session)) {
            Headless.shared.remember(session.pid, session.sessionId)
        }
        let quiet = model.deepQuiet
        let anyWorking = !model.externalProcesses.isEmpty || !model.externalStarted.isEmpty
            || running.contains { $0.status == "busy" }
        let hasJobProgress = ((try? files.contentsOfDirectory(atPath: blingDir + "/job-progress")) ?? []).contains { $0.hasSuffix(".json") }
        let needShellScan = !quiet && (anyWorking || !running.isEmpty || !model.externalShellPids.isEmpty || hasJobProgress)
        let shellInterval: TimeInterval = anyWorking ? (model.isLowPowerActive ? 4.0 : 2.0) : (model.isLowPowerActive ? 20.0 : 10.0)
        if !needShellScan {
            if !cachedShellsByParent.isEmpty { cachedShellsByParent = [:] }
            if !model.externalShells.isEmpty { model.externalShells = [:] }
        } else if !scanningShells && Date().timeIntervalSince(lastShellScan) >= shellInterval {
            scanningShells = true
            lastShellScan = Date()
            var externalByPid: [Int: String] = [:]
            for ext in model.externalChats {
                for pid in model.externalPids[ext.id] ?? [] { externalByPid[pid] = ext.id }
                if let p = model.externalProcesses[ext.id] { externalByPid[Int(p.processIdentifier)] = ext.id }
            }
            var knownShellPids: [Int: String] = [:]
            for (chatId, pids) in model.externalShellPids {
                for pid in pids { knownShellPids[pid] = chatId }
            }
            let threadToId = Dictionary(model.externalChats.compactMap { ext in ext.thread.map { ($0, ext.id) } }, uniquingKeysWith: { a, _ in a })
            DispatchQueue.global(qos: .utility).async { [weak self] in
                let scan = runningShells(externalByPid: externalByPid, knownShellPids: knownShellPids)
                DispatchQueue.main.async {
                    guard let self else { return }
                    self.scanningShells = false
                    self.cachedShellsByParent = scan.byParent
                    for (chatId, pids) in scan.chatShellPids {
                        self.model.externalShellPids[chatId, default: []].formUnion(pids)
                    }
                    for chatId in Array(self.model.externalShellPids.keys) {
                        let alive = self.model.externalShellPids[chatId]?.intersection(scan.livePids) ?? []
                        self.model.externalShellPids[chatId] = alive.isEmpty ? nil : alive
                    }
                    var extShells: [String: [ShellJob]] = [:]
                    for (chatId, jobs) in scan.byChat where !jobs.isEmpty {
                        let targetId = threadToId[chatId] ?? chatId
                        extShells[targetId, default: []].append(contentsOf: jobs)
                    }
                    for k in extShells.keys { extShells[k]?.sort { $0.secs > $1.secs } }
                    if self.model.externalShells != extShells { self.model.externalShells = extShells }
                }
            }
        }
        let shells = cachedShellsByParent
        let nextLive: [Live] = running.sorted { $0.startedAt < $1.startedAt }.map { session in
            let path = transcriptPath(session)
            var info = known[session.sessionId] ?? (ancestry(session.pid), "", .distantPast)
            if Date().timeIntervalSince(info.checked) > 15 {
                info.name = title(path) ?? info.name
                info.checked = Date()
            }
            known[session.sessionId] = info
            let hook = files.contents(atPath: blingDir + "/status/" + session.sessionId + ".json")
                .flatMap { try? JSONDecoder().decode(Live.self, from: $0) }
            let replied = model.pending.first { $0.id == session.sessionId }?.arrived?.timeIntervalSince1970
            let over = replied.map { (session.statusUpdatedAt ?? 0) / 1000 < $0 && Date().timeIntervalSince1970 - $0 < 10 } ?? false
            let asking = model.asks.contains { $0.pid == session.pid }
            let state = asking ? "waiting" : session.status == "busy" && !over ? (hook?.state == "waiting" ? "waiting" : "working")
                : session.status == "waiting" ? "waiting" : "idle"
            let detail = state == "idle" ? "Idle" : state == "waiting" ? (hook?.state == "waiting" ? hook!.detail : "Needs you")
                : hook?.detail ?? "Thinking"
            return Live(id: session.sessionId, state: state, detail: detail,
                        name: info.name.isEmpty ? hook?.name ?? "New chat" : info.name,
                        folder: session.cwd, pids: info.pids, transcript: path,
                        at: (session.statusUpdatedAt ?? session.startedAt) / 1000,
                        shells: shells[session.pid]?.count, jobs: shells[session.pid])
        }
        if model.live != nextLive { model.live = nextLive }
        // The open chat keeps the pids it was opened with; follow the live ones so its question card and reply box find their process.
        if let v = model.viewing, let now = model.live.first(where: { $0.id == v.id })?.pids, !now.isEmpty, now != v.pids { model.viewing?.pids = now }
        for (id, when) in model.hidden where model.live.contains(where: { $0.id == id && $0.at > when + 1 }) {
            model.hidden[id] = nil
        }
        if let wait = model.awaiting {
            if let new = model.live.first(where: { !wait.known.contains($0.id) }) {
                model.awaiting = nil
                show(Viewing(id: new.id, name: new.name, folder: new.folder, pids: new.pids, transcript: new.transcript))
            } else if wait.until < Date() {
                model.awaiting = nil
            }
        }
        if let v = model.viewing, let now = model.live.first(where: { $0.id == v.id }), now.pids != v.pids {
            model.viewing = Viewing(id: v.id, name: v.name, folder: v.folder, pids: now.pids, transcript: v.transcript)
        }
        // A new turn started after the reply: that reply has been answered.
        if !model.pending.isEmpty {
            let stale: (Reply) -> Bool = { p in self.model.live.contains { $0.id == p.id && $0.state == "working" && $0.at > (p.arrived?.timeIntervalSince1970 ?? 0) + 2 } }
            if model.pending.contains(where: stale) { model.pending.removeAll(where: stale) }
        }
        writeFriends()
    }

    // For Comet's friends (tools/skydive/comet/friends.swift): the chats run by hand here that are busy or waiting.
    var friendsSent = ""
    func writeFriends() {
        var list: [[String: Any]] = []
        let mine = Set(Headless.shared.saved())   // by chat id: process ids go stale when a chat is reopened after a restart
        for l in model.live where mine.contains(l.id) && model.hidden[l.id] == nil && l.state != "idle" {
            list.append(["ai": "claude", "id": l.id, "name": l.name, "state": l.state, "since": l.at.rounded()])
        }
        for ext in model.externalChats where ext.provider == 2 && model.hidden[ext.id] == nil {
            if let began = model.externalStarted[ext.id] {
                list.append(["ai": "gemini", "id": ext.id, "name": ext.chat.name, "state": "working", "since": began.timeIntervalSince1970.rounded()])
            }
        }
        guard let data = try? JSONSerialization.data(withJSONObject: list, options: .sortedKeys), let text = String(data: data, encoding: .utf8), text != friendsSent else { return }
        friendsSent = text
        try? data.write(to: URL(fileURLWithPath: NSHomeDirectory() + "/bling/friends.json"), options: .atomic)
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
        if reply.title.hasPrefix("MEETING") { close(reply); return }
        if let ext = model.externalChats.first(where: { $0.chat.id == reply.id }) { show(ext.chat); close(reply); return }
        if Headless.shared.owns(reply.pids ?? []) != nil {
            show(Viewing(id: reply.id, name: reply.name ?? "Claude", folder: reply.folder, pids: reply.pids ?? [], transcript: reply.transcript ?? ""))
            return
        }
        jumpToSession(folder: reply.folder, pids: reply.pids ?? [])
        close(reply)
    }

    // Clicking elsewhere with nothing typed gives up on answering.
    func windowDidResignKey(_ notification: Notification) {
        if notification.object as? NSWindow !== panel { return }
        if model.draft.isEmpty && model.images.isEmpty { model.composing = nil }
    }

    // Mac island pop-ups for things that do not come from Claude's Stop hook: meeting starts and Codex/Gemini replies.
    var popBusy: [String: Bool] = [:]
    func macPop(id: String, title: String, text: String, folder: String, name: String? = nil) {
        var rec: [String: Any] = ["id": id, "title": title, "text": text, "folder": folder]
        if let name { rec["name"] = name }
        guard let data = try? JSONSerialization.data(withJSONObject: rec) else { return }
        try? FileManager.default.createDirectory(atPath: inbox, withIntermediateDirectories: true)
        try? data.write(to: URL(fileURLWithPath: inbox + "/" + id + ".json"), options: .atomic)
    }
    func checkMacPops() {
        for ev in model.checkMeetingPush() {
            macPop(id: "meeting-\(ev.s)", title: "MEETING", text: ev.t + " · " + Coding.rangeText(ev.s, ev.e), folder: Folders.repo)
        }
        for ext in model.externalChats {
            let id = ext.chat.id
            let busy = model.externalStarted[id] != nil
            let was = popBusy[id]
            popBusy[id] = busy
            guard was == true, !busy, model.viewing?.id != id else { continue }
            let line = firstReplyLine(in: ext.messages)
            if line.isEmpty { continue }
            macPop(id: id, title: ext.provider == 2 ? "GEMINI REPLIED" : "CODEX REPLIED", text: line, folder: ext.chat.folder, name: codexName(ext))
        }
    }

    func playReplySound(title: String = "", delay: TimeInterval = 0.4) {
        let file = (title.hasPrefix("HEADS") || title.hasPrefix("MEETING")) ? "/System/Library/Sounds/Hero.aiff"
            : title.hasPrefix("QUESTION") ? "/System/Library/Sounds/Funk.aiff"
            : "/System/Library/PrivateFrameworks/ToneLibrary.framework/Versions/A/Resources/AlertTones/EncoreInfinitum/Droplet-EncoreInfinitum.caf"
        // Inbox alerts allow time for their notification to draw.
        DispatchQueue.main.asyncAfter(deadline: .now() + delay) { [weak self] in
            guard let self else { return }
            self.ding = NSSound(contentsOfFile: file, byReference: true)
            self.ding?.play()
        }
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
            model.hidden[reply.id] = nil
            if model.pending.count > 12 { model.pending.removeFirst() }
            // The island remote is open on the phone: it gets the reply there, so no pop-up or ding on the Mac.
            if phoneLooking, Date().timeIntervalSince(Remote.shared.lastPhone) < 60 {
                if !(reply.title.hasPrefix("CODEX") || reply.title.hasPrefix("GEMINI") || reply.title.hasPrefix("MEETING")) { readLive(); refreshHistory() }
                continue
            }
            if model.shut { model.shut = false; model.peeking = true }
            model.replies.removeAll { $0.id == reply.id }
            if model.viewing?.id != reply.id { model.replies.append(reply) }   // already reading it
            if model.replies.count > 3, let i = model.replies.firstIndex(where: { $0.id != model.composing }) { model.replies.remove(at: i) }
            if reply.title.hasPrefix("MEETING") {
                playReplySound(title: reply.title)
            } else if !(reply.title.hasPrefix("CODEX") || reply.title.hasPrefix("GEMINI")) {
                readLive()
                refreshHistory()
                playReplySound(title: reply.title)
            }
        }
        // Rows stay while the pointer is on them or an answer is being typed, and 3s after.
        if model.hover || model.composing != nil { heldUntil = Date().addingTimeInterval(3) }
        if Date() > heldUntil && model.replies.contains(where: { ($0.until ?? .distantPast) < Date() }) {
            model.replies.removeAll { ($0.until ?? .distantPast) < Date() }
        }
        if model.peeking && model.replies.isEmpty && model.picker == nil && !model.hover && Date() > heldUntil {
            model.peeking = false
            model.shut = true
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

// MARK: Skydive status
// While Our Skydive (tools/skydive) drives the Mac, the notch grows to the right: what it is doing now, and Stop.
// It reads ~/bling/skydive.json. The strip beside the notch is empty in full-screen apps, so it never covers a button Skydive needs.
final class SkydiveState: ObservableObject {
    @Published var step = ""
    @Published var shown = false
    @Published var acting = false
}
struct SkydiveNotchView: View {
    @ObservedObject var state: SkydiveState
    let notch: CGFloat
    let height: CGFloat
    let stop: () -> Void
    @StateObject private var hover = Hovered()
    private static let logo = NSImage(contentsOfFile: repoRootPath + "/chrome-mcp/extension/icons/antigravity.png") ?? NSImage()
    var body: some View {
        HStack(spacing: 8) {
            Color.clear.frame(width: notch)
            Image(nsImage: Self.logo).resizable().scaledToFit().frame(width: 18, height: 18)
            Text(state.step)
                .font(.system(size: 13, weight: .medium, design: .rounded))
                .foregroundStyle(.white.opacity(state.acting ? 0.95 : 0.6))
                .lineLimit(1).truncationMode(.tail)
                .frame(maxWidth: .infinity, alignment: .leading)
            Button(action: stop) {
                Text("Stop")
                    .font(.system(size: 12, weight: .semibold, design: .rounded))
                    .foregroundStyle(.white)
                    .frame(width: 48, height: 22)
                    .background(Capsule().fill(.white.opacity(hover.on ? 0.34 : 0.2)))
                    .contentShape(Capsule())
            }
            .buttonStyle(.plain)
            .onHover { hover.on = $0; hover.hand($0) }
            .onDisappear { hover.hand(false) }
        }
        .padding(.trailing, 8)
        .frame(height: height)
        .background(UnevenRoundedRectangle(bottomLeadingRadius: 13, bottomTrailingRadius: 13, style: .continuous).fill(.black))
        .opacity(state.shown ? 1 : 0)
        .animation(.easeOut(duration: 0.16), value: state.shown)
    }
}
final class SkydiveHost: NSHostingView<SkydiveNotchView> {
    override func acceptsFirstMouse(for event: NSEvent?) -> Bool { true }   // Stop works on the first click, from any app
}
final class SkydiveNotch {
    static let shared = SkydiveNotch()
    private let state = SkydiveState(), file = NSHomeDirectory() + "/bling/skydive.json", stopFile = NSHomeDirectory() + "/bling/skydive-stop"
    private var panel: NSPanel?, timer: Timer?, pid: pid_t = 0, quiet = false
    func start() { armTimer(interval: state.shown ? 0.2 : 0.5) }
    func setQuiet(_ on: Bool) {
        guard on != quiet else { return }
        quiet = on
        if on { timer?.invalidate(); timer = nil; hide() }
        else { armTimer(interval: state.shown ? 0.2 : 0.5) }
    }
    private func armTimer(interval: TimeInterval) {
        timer?.invalidate()
        guard !quiet else { timer = nil; return }
        let t = Timer.scheduledTimer(withTimeInterval: interval, repeats: true) { [weak self] _ in self?.tick() }
        t.tolerance = interval * 0.3
        timer = t
    }
    private func tick() {
        guard let d = FileManager.default.contents(atPath: file), let j = try? JSONSerialization.jsonObject(with: d) as? [String: Any],
              let step = j["step"] as? String, let at = j["at"] as? Double, let p = j["pid"] as? Int else { return hide() }
        pid = pid_t(p)
        let acting = (j["acting"] as? Bool ?? false) && kill(pid, 0) == 0
        // between commands it stays as long as Skydive's own border does
        guard acting || Date().timeIntervalSince1970 - at < 4 else { return hide() }
        if state.step != step { state.step = step }
        if state.acting != acting { state.acting = acting }
        if !state.shown { show() }
    }
    private func show() {
        guard let s = NSScreen.screens.first(where: { $0.safeAreaInsets.top > 0 }) ?? NSScreen.main else { return }
        let h = max(s.safeAreaInsets.top, 32)
        let left = s.auxiliaryTopLeftArea?.maxX ?? s.frame.midX - 150, right = s.auxiliaryTopRightArea?.minX ?? left
        if panel == nil {
            let p = NSPanel(contentRect: .zero, styleMask: [.borderless, .nonactivatingPanel], backing: .buffered, defer: false)
            p.level = .screenSaver; p.isOpaque = false; p.backgroundColor = .clear; p.hasShadow = false; p.hidesOnDeactivate = false
            p.collectionBehavior = [.canJoinAllSpaces, .fullScreenAuxiliary, .stationary, .ignoresCycle]
            panel = p
        }
        panel?.contentView = SkydiveHost(rootView: SkydiveNotchView(state: state, notch: max(0, right - left), height: h, stop: { [weak self] in self?.stop() }))
        panel?.setFrame(NSRect(x: left, y: s.frame.maxY - h, width: right - left + 300, height: h), display: true)
        panel?.orderFrontRegardless()
        state.shown = true
        armTimer(interval: 0.2)
    }
    private func hide() {
        guard state.shown else { return }
        state.shown = false
        armTimer(interval: 0.5)
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.2) { [weak self] in if self?.state.shown == false { self?.panel?.orderOut(nil) } }
    }
    // A running command stops at once; if it is between commands, the file makes the next one refuse.
    private func stop() {
        FileManager.default.createFile(atPath: stopFile, contents: nil)
        if state.acting { kill(pid, SIGUSR1) }
        try? FileManager.default.removeItem(atPath: file)
        hide()
    }
}

let app = NSApplication.shared
let delegate: NSApplicationDelegate = mode == "coding" ? CodingDelegate() : AppDelegate()
app.delegate = delegate
app.setActivationPolicy(mode == "coding" ? .regular : .accessory)
app.run()

// MARK: Phone remote
// The phone page (chaelri.github.io/island-remote) and the island meet in a Firebase Realtime Database
// on the free Spark plan. Pairing makes a random channel id and an AES-GCM key, shown once as a QR code
// on this screen; both stay in the Keychain here and in the phone's page URL. The database only ever
// holds {iv, ct}: without the key nobody can read a chat or send a command.
// The phone on the same Wi-Fi: a WebRTC data channel straight to this Mac. No STUN or TURN server, so it only opens
// at home. A hidden web view speaks WebRTC; offer and answer cross the sealed relay, so only the paired phone gets in.
final class Direct: NSObject, WKScriptMessageHandler, WKNavigationDelegate {
    private var web: WKWebView?
    private var loaded = false, waiting: (() -> Void)?
    private(set) var isOpen = false
    var onCommand: (([String: Any]) -> Void)?
    var onChange: ((Bool) -> Void)?

    func offer(_ sdp: String, answer: @escaping (String) -> Void) {
        if web == nil {
            let c = WKWebViewConfiguration()
            c.userContentController.add(self, name: "direct")
            let w = WKWebView(frame: .zero, configuration: c)
            w.navigationDelegate = self
            web = w
            w.loadHTMLString(Direct.page, baseURL: URL(string: "https://island.invalid/"))
        }
        let run = { [weak self] in
            guard let web = self?.web else { return }
            web.callAsyncJavaScript("return await offer(sdp)", arguments: ["sdp": sdp], in: nil, in: .page) { result in
                if case .success(let v) = result, let s = v as? String { answer(s) }
            }
        }
        if loaded { run() } else { waiting = run }
    }
    func teardownIfIdle() {
        guard !isOpen, let w = web else { return }
        w.stopLoading()
        w.navigationDelegate = nil
        w.configuration.userContentController.removeScriptMessageHandler(forName: "direct")
        web = nil
        loaded = false
        waiting = nil
    }
    func send(_ frame: [String: Any]) {
        guard isOpen, let d = try? JSONSerialization.data(withJSONObject: frame), let s = String(data: d, encoding: .utf8) else { return }
        web?.callAsyncJavaScript("frame(s)", arguments: ["s": s], in: nil, in: .page, completionHandler: nil)
    }
    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) { loaded = true; waiting?(); waiting = nil }
    func userContentController(_ u: WKUserContentController, didReceive m: WKScriptMessage) {
        guard let d = m.body as? [String: Any] else { return }
        if let open = d["open"] as? Bool { isOpen = open; onChange?(open) }
        if let text = d["cmd"] as? String, let c = (try? JSONSerialization.jsonObject(with: Data(text.utf8))) as? [String: Any] { onCommand?(c) }
    }
    static let page = """
    <script>
    let pc, ch;
    const post = m => webkit.messageHandlers.direct.postMessage(m);
    async function offer(sdp) {
      if (pc) { pc.close(); pc = ch = null; post({open: false}); }
      const me = pc = new RTCPeerConnection({iceServers: []});
      me.ondatachannel = e => {
        const c = ch = e.channel;
        const up = () => { if (ch === c) post({open: true}); };
        c.onopen = up; if (c.readyState === "open") up();
        c.onclose = () => { if (ch === c) post({open: false}); };
        c.onmessage = m => post({cmd: m.data});
      };
      me.onconnectionstatechange = () => { if (pc === me && ["failed", "disconnected"].includes(me.connectionState)) post({open: false}); };
      await me.setRemoteDescription({type: "offer", sdp});
      await me.setLocalDescription(await me.createAnswer());
      await new Promise(ok => { if (me.iceGatheringState === "complete") return ok(); me.onicegatheringstatechange = () => me.iceGatheringState === "complete" && ok(); setTimeout(ok, 1500); });
      return me.localDescription.sdp;
    }
    // In pieces of 16k: "+" means more is coming, "." is the last one.
    function frame(s) {
      if (!ch || ch.readyState !== "open" || ch.bufferedAmount > 600000) return;
      for (let i = 0; i < s.length; i += 16000) ch.send((i + 16000 < s.length ? "+" : ".") + s.slice(i, i + 16000));
    }
    </script>
    """
}

final class Remote: NSObject, URLSessionDataDelegate {
    static let shared = Remote()
    static let db = "https://island-remote-5e1662-default-rtdb.asia-southeast1.firebasedatabase.app"
    static let page = "https://chaelri.github.io/island-remote/"
    static let idle: TimeInterval = 12 * 3600   // no phone for this long: remote turns itself off

    var key: SymmetricKey?
    var channel: String?
    var onCommand: (([String: Any]) -> Void)?
    var lastPhone = Date()
    private var task: URLSessionDataTask?
    private var buffer = ""
    private var lastEvent = Date()
    private var stalledCount = 0
    private var watchdog: DispatchSourceTimer?
    private var activity: NSObjectProtocol?
    private let pathMonitor = NWPathMonitor()
    private var lastPathStatus: NWPath.Status?
    private var stream: URLSession?
    private var written: [String: Data] = [:]   // last plaintext per box, so nothing is rewritten for no reason

    var on: Bool {
        get { UserDefaults.standard.bool(forKey: "remoteOn") }
        set { UserDefaults.standard.set(newValue, forKey: "remoteOn") }
    }
    var approved: Bool { channel != nil && UserDefaults.standard.string(forKey: "remoteApproved") == channel }
    func approve(_ yes: Bool) { UserDefaults.standard.set(yes ? channel : nil, forKey: "remoteApproved") }

    override init() {
        super.init()
        if let data = Remote.keychain(), let saved = try? JSONSerialization.jsonObject(with: data) as? [String: String],
           let k = saved["k"].flatMap(Remote.unbase), let c = saved["c"] {
            key = SymmetricKey(data: k); channel = c
        }
        // Lid closed / sleep: tell the phone right away (it would otherwise wait for the 90s stale check).
        // On wake, forget what was written so the next publish rewrites state without the flag.
        let ws = NSWorkspace.shared.notificationCenter
        ws.addObserver(forName: NSWorkspace.willSleepNotification, object: nil, queue: .main) { [weak self] _ in self?.sleeping() }
        ws.addObserver(forName: NSWorkspace.didWakeNotification, object: nil, queue: .main) { [weak self] _ in
            self?.resend()
            if self?.on == true { self?.listen() }
        }
        pathMonitor.pathUpdateHandler = { [weak self] path in
            guard let self else { return }
            let prev = self.lastPathStatus
            self.lastPathStatus = path.status
            if prev != nil, path.status == .satisfied, self.on, self.channel != nil,
               prev != .satisfied || Date().timeIntervalSince(self.lastEvent) > 3 {
                pushLog("remote: network changed, reconnecting")
                self.resetStream()
                self.listen()
            }
        }
        pathMonitor.start(queue: .main)
    }

    func sleeping() {
        guard on, let c = channel, let last = written["state"],
              var object = try? JSONSerialization.jsonObject(with: last) as? [String: Any] else { return }
        object["sleep"] = true; object["at"] = Date().timeIntervalSince1970 * 1000
        guard let sealed = seal(object), let url = URL(string: Remote.db + "/ch/\(c)/m/state.json") else { return }
        var r = URLRequest(url: url); r.httpMethod = "PUT"; r.timeoutInterval = 3
        r.httpBody = try? JSONSerialization.data(withJSONObject: sealed)
        // Wait briefly: the Mac sleeps as soon as this handler returns.
        let done = DispatchSemaphore(value: 0)
        URLSession.shared.dataTask(with: r) { _, _, _ in done.signal() }.resume()
        _ = done.wait(timeout: .now() + 3)
        written["state"] = nil
    }

    // MARK: Keychain
    // Kept in a private file (0600 in a 0700 folder), like an ssh key. The keychain asked for the password
    // again after every rebuild, because "Always Allow" is tied to the exact binary. The island never touches the keychain.
    static let secrets = blingDir + "/secrets"
    static func keychain(_ account: String = "pairing") -> Data? {
        let file = secrets + "/remote-\(account)"
        if let data = FileManager.default.contents(atPath: file) { return data }
        return nil
    }
    static func keychain(set data: Data?, _ account: String = "pairing") {
        let file = secrets + "/remote-\(account)"
        if let data = data { save(data, file) } else { try? FileManager.default.removeItem(atPath: file) }
    }
    static func save(_ data: Data, _ file: String) {
        let fm = FileManager.default
        try? fm.createDirectory(atPath: secrets, withIntermediateDirectories: true, attributes: [.posixPermissions: 0o700])
        fm.createFile(atPath: file, contents: data, attributes: [.posixPermissions: 0o600])
    }
    static func base(_ data: Data) -> String {
        data.base64EncodedString().replacingOccurrences(of: "+", with: "-").replacingOccurrences(of: "/", with: "_").replacingOccurrences(of: "=", with: "")
    }
    static func unbase(_ text: String) -> Data? {
        var s = text.replacingOccurrences(of: "-", with: "+").replacingOccurrences(of: "_", with: "/")
        while s.count % 4 != 0 { s += "=" }
        return Data(base64Encoded: s)
    }

    // A fresh pairing: new channel and key, the old phone stops working, and the old channel is wiped.
    func pair() {
        if let old = channel { request("DELETE", "/ch/\(old).json") }
        var bytes = [UInt8](repeating: 0, count: 32)
        _ = SecRandomCopyBytes(kSecRandomDefault, bytes.count, &bytes)
        let k = SymmetricKey(size: .bits256)
        key = k
        channel = Remote.base(Data(bytes))
        let raw = k.withUnsafeBytes { Data($0) }
        Remote.keychain(set: try? JSONSerialization.data(withJSONObject: ["k": Remote.base(raw), "c": channel!]))
        approve(false)
        WebPush.subscription = nil
        written = [:]
        on = true
        lastPhone = Date()
        listen()
    }
    func forget() {
        if let old = channel { request("DELETE", "/ch/\(old).json") }
        stop(); Remote.keychain(set: nil); WebPush.subscription = nil; key = nil; channel = nil; approve(false); on = false
    }
    var link: String? {
        guard let k = key, let c = channel else { return nil }
        return Remote.page + "#c=\(c)&k=" + Remote.base(k.withUnsafeBytes { Data($0) })
    }
    var qr: NSImage? {
        guard let link = link, let filter = CIFilter(name: "CIQRCodeGenerator") else { return nil }
        filter.setValue(Data(link.utf8), forKey: "inputMessage")
        filter.setValue("M", forKey: "inputCorrectionLevel")
        guard let image = filter.outputImage?.transformed(by: CGAffineTransform(scaleX: 8, y: 8)) else { return nil }
        let rep = NSCIImageRep(ciImage: image)
        let out = NSImage(size: rep.size); out.addRepresentation(rep)
        return out
    }

    // MARK: Lock and unlock
    func seal(_ object: [String: Any]) -> [String: String]? {
        guard let key = key, let plain = try? JSONSerialization.data(withJSONObject: object),
              let box = try? AES.GCM.seal(plain, using: key) else { return nil }
        return ["iv": Data(box.nonce).base64EncodedString(), "ct": (box.ciphertext + box.tag).base64EncodedString()]
    }
    func open(_ sealed: [String: Any]) -> [String: Any]? {
        guard let key = key, let iv = (sealed["iv"] as? String).flatMap({ Data(base64Encoded: $0) }),
              let ct = (sealed["ct"] as? String).flatMap({ Data(base64Encoded: $0) }), ct.count >= 16,
              let box = try? AES.GCM.SealedBox(combined: iv + ct),
              let plain = try? AES.GCM.open(box, using: key) else { return nil }
        return try? JSONSerialization.jsonObject(with: plain) as? [String: Any]
    }

    // MARK: Relay
    private func resetStream() {
        task?.cancel(); task = nil
        stream?.invalidateAndCancel(); stream = nil
    }
    private func activeStream() -> URLSession {
        if let stream { return stream }
        let c = URLSessionConfiguration.default
        c.requestCachePolicy = .reloadIgnoringLocalCacheData
        c.waitsForConnectivity = false
        let s = URLSession(configuration: c, delegate: self, delegateQueue: .main)
        stream = s
        return s
    }
    func request(_ method: String, _ path: String, _ body: Any? = nil, onFail: (() -> Void)? = nil) {
        guard let url = URL(string: Remote.db + path) else { return }
        var r = URLRequest(url: url); r.httpMethod = method; r.timeoutInterval = 20
        if let body = body { r.httpBody = try? JSONSerialization.data(withJSONObject: body) }
        URLSession.shared.dataTask(with: r) { _, resp, err in
            let code = (resp as? HTTPURLResponse)?.statusCode ?? 0
            if err != nil || !(200..<300).contains(code) { onFail?() }
        }.resume()
    }
    // One box per kind (state, chat, past): the phone always sees the latest, nothing piles up.
    func put(_ name: String, _ object: [String: Any]) {
        guard on, let c = channel, let plain = try? JSONSerialization.data(withJSONObject: object, options: .sortedKeys) else { return }
        if written[name] == plain { return }
        written[name] = plain
        var stamped = object; stamped["at"] = Date().timeIntervalSince1970 * 1000
        if let sealed = seal(stamped) {
            request("PUT", "/ch/\(c)/m/\(name).json", sealed) { [weak self] in
                DispatchQueue.main.async { if self?.written[name] == plain { self?.written.removeValue(forKey: name) } }
            }
        }
    }
    // Kept outside /m so chat listeners never download screen frames.
    func putPeek(_ object: [String: Any]) {
        guard on, approved, let c = channel else { return }
        var stamped = object; stamped["at"] = Date().timeIntervalSince1970 * 1000
        if let sealed = seal(stamped) { request("PUT", "/ch/\(c)/s/peek.json", sealed) }
    }
    func clearPeek() {
        guard let c = channel else { return }
        request("DELETE", "/ch/\(c)/s/peek.json")
    }
    func resend() { written = [:] }

    private func consume(_ items: [String: Any]) {
        for (id, value) in items {
            guard let sealed = value as? [String: Any] else { continue }
            request("DELETE", "/ch/\(channel ?? "")/p/\(id).json")
            guard let command = open(sealed), let at = command["at"] as? Double,
                  abs(Date().timeIntervalSince1970 * 1000 - at) < 5 * 60 * 1000 else { continue }   // locked with our key and fresh
            lastPhone = Date()
            onCommand?(command)
        }
    }

    private func pollPending() {
        guard on, let c = channel, let url = URL(string: Remote.db + "/ch/\(c)/p.json") else { return }
        var r = URLRequest(url: url); r.timeoutInterval = 8
        r.cachePolicy = .reloadIgnoringLocalCacheData
        URLSession.shared.dataTask(with: r) { [weak self] data, resp, _ in
            guard let data, (resp as? HTTPURLResponse)?.statusCode == 200,
                  let items = try? JSONSerialization.jsonObject(with: data) as? [String: Any], !items.isEmpty else { return }
            DispatchQueue.main.async { self?.consume(items) }
        }.resume()
    }

    func listen() {
        task?.cancel(); task = nil; buffer = ""; lastEvent = Date()
        guard on, let c = channel, let url = URL(string: Remote.db + "/ch/\(c)/p.json") else { return }
        if activity == nil {
            activity = ProcessInfo.processInfo.beginActivity(options: .userInitiatedAllowingIdleSystemSleep, reason: "Island remote listener")
        }
        var r = URLRequest(url: url); r.setValue("text/event-stream", forHTTPHeaderField: "Accept")
        r.cachePolicy = .reloadIgnoringLocalCacheData
        r.timeoutInterval = 24 * 3600
        task = activeStream().dataTask(with: r); task?.resume()
        pollPending()
        if watchdog == nil {
            let t = DispatchSource.makeTimerSource(queue: .main)
            t.schedule(deadline: .now() + 10, repeating: 10, leeway: .seconds(1))
            t.setEventHandler { [weak self] in
                guard let self, self.on, self.channel != nil else { return }
                let age = Date().timeIntervalSince(self.lastEvent)
                if self.task == nil || age > 45 {
                    self.stalledCount += 1
                    pushLog("remote: sse stalled (\(Int(age))s, #\(self.stalledCount)), polling & reconnecting")
                    self.pollPending()
                    if self.stalledCount >= 2 { self.resetStream() }
                    self.listen()
                }
            }
            t.resume()
            watchdog = t
        }
    }
    func stop() {
        resetStream()
        watchdog?.cancel(); watchdog = nil
        if let a = activity { ProcessInfo.processInfo.endActivity(a); activity = nil }
        clearPeek()
    }

    func urlSession(_ session: URLSession, dataTask: URLSessionDataTask, didReceive data: Data) {
        guard dataTask === task else { return }
        lastEvent = Date(); stalledCount = 0
        buffer += String(decoding: data, as: UTF8.self)
        while let end = buffer.range(of: "\n\n") {
            let event = String(buffer[..<end.lowerBound]); buffer = String(buffer[end.upperBound...])
            var name = "", payload = ""
            for line in event.split(separator: "\n") {
                if line.hasPrefix("event:") { name = line.dropFirst(6).trimmingCharacters(in: .whitespaces) }
                if line.hasPrefix("data:") { payload = line.dropFirst(5).trimmingCharacters(in: .whitespaces) }
            }
            if name == "cancel" || name == "auth_revoked" { listen(); return }
            guard name == "put" || name == "patch",
                  let json = try? JSONSerialization.jsonObject(with: Data(payload.utf8)) as? [String: Any],
                  let path = json["path"] as? String else { continue }
            var items: [String: Any] = [:]
            if path == "/" { items = json["data"] as? [String: Any] ?? [:] }
            else if let d = json["data"] as? [String: Any] { items[String(path.dropFirst())] = d }
            consume(items)
        }
    }
    func urlSession(_ session: URLSession, task done: URLSessionTask, didCompleteWithError error: Error?) {
        guard done === task else { return }
        task = nil
        DispatchQueue.main.asyncAfter(deadline: .now() + 2) { [weak self] in
            if self?.on == true, self?.task == nil { self?.listen() }
        }
    }
}

// The phone's Comet drives the one on this Mac. In: tap, voice and typing. Out: Comet's live.json (comet/phone.swift).
enum CometPhone {
    static let file = NSHomeDirectory() + "/Library/Application Support/Comet/live.json"
    static let center = DistributedNotificationCenter.default()
    private static var sending = false, waiting = false

    static func start() {
        center.addObserver(forName: Notification.Name("com.charlie.comet.live"), object: nil, queue: .main) { _ in publish() }
    }
    // One write at a time, always the latest: two in flight could land in the wrong order and leave an old step on the phone.
    static func publish() {
        let r = Remote.shared
        guard r.on, r.approved, let c = r.channel else { return }
        extras(c)
        if sending { waiting = true; return }
        guard let d = FileManager.default.contents(atPath: file), var o = try? JSONSerialization.jsonObject(with: d) as? [String: Any] else { return }
        o["at"] = Date().timeIntervalSince1970 * 1000
        guard let sealed = r.seal(o), let url = URL(string: Remote.db + "/ch/\(c)/m/comet.json") else { return }
        var q = URLRequest(url: url); q.httpMethod = "PUT"; q.timeoutInterval = 10; q.httpBody = try? JSONSerialization.data(withJSONObject: sealed)
        sending = true
        URLSession.shared.dataTask(with: q) { _, resp, err in
            let code = (resp as? HTTPURLResponse)?.statusCode ?? 0
            DispatchQueue.main.async {
                sending = false
                if code != 200 { pushLog("comet: phone update failed \(code) \(err?.localizedDescription ?? "")") }
                if waiting { waiting = false; publish() }
            }
        }.resume()
    }
    // What he said lately and what he has learned: files of their own, sent only when they change.
    private static var sent: [String: Date] = [:]
    static func extras(_ c: String, again: Bool = false) {
        let r = Remote.shared, dir = (file as NSString).deletingLastPathComponent
        for (name, node) in [("log.json", "cometLog"), ("mind.json", "cometMind"), ("nav.json", "cometNav"), ("places.json", "cometPlaces")] {
            guard let at = (try? FileManager.default.attributesOfItem(atPath: dir + "/" + name))?[.modificationDate] as? Date, again || sent[name] != at,
                  let d = FileManager.default.contents(atPath: dir + "/" + name), let o = try? JSONSerialization.jsonObject(with: d) as? [String: Any],
                  let sealed = r.seal(o), let url = URL(string: Remote.db + "/ch/\(c)/m/\(node).json") else { continue }
            sent[name] = at
            var q = URLRequest(url: url); q.httpMethod = "PUT"; q.timeoutInterval = 10; q.httpBody = try? JSONSerialization.data(withJSONObject: sealed)
            URLSession.shared.dataTask(with: q) { _, resp, _ in
                if (resp as? HTTPURLResponse)?.statusCode != 200 { DispatchQueue.main.async { sent[name] = nil } }   // the next update tries again
            }.resume()
        }
    }
    static func tell(_ d: [String: String]) {
        let post = { center.postNotificationName(Notification.Name("com.charlie.comet"), object: nil, userInfo: d, deliverImmediately: true) }
        let pid = (try? String(contentsOfFile: blingDir + "/comet.pid", encoding: .utf8)).flatMap { pid_t($0.trimmingCharacters(in: .whitespacesAndNewlines)) }
        if let pid, kill(pid, 0) == 0 { return post() }
        // It was quit or unloaded: bootstrap + kickstart it first
        DispatchQueue.global(qos: .userInitiated).async {
            let uid = getuid()
            let plist = NSHomeDirectory() + "/Library/LaunchAgents/com.charlie.comet.plist"
            func sh(_ args: [String]) {
                let p = Process(); p.executableURL = URL(fileURLWithPath: args[0]); p.arguments = Array(args.dropFirst())
                p.standardOutput = FileHandle.nullDevice; p.standardError = FileHandle.nullDevice
                try? p.run(); p.waitUntilExit()
            }
            sh(["/bin/launchctl", "bootstrap", "gui/\(uid)", plist])
            sh(["/bin/launchctl", "kickstart", "gui/\(uid)/com.charlie.comet"])
            DispatchQueue.main.asyncAfter(deadline: .now() + 3, execute: post)
        }
    }
    // Pictures from the phone's camera, kept where Comet keeps pasted ones and gone after a day.
    static func pictures(_ raw: Any?) -> String {
        let shots = (raw as? [String] ?? []).suffix(3).compactMap { Data(base64Encoded: $0) }.filter { $0.count < 1_500_000 && $0.starts(with: [0xFF, 0xD8]) }
        guard !shots.isEmpty else { return "" }
        let fm = FileManager.default, dir = NSHomeDirectory() + "/Library/Application Support/Comet/pastes"
        try? fm.createDirectory(atPath: dir, withIntermediateDirectories: true)
        for f in (try? fm.contentsOfDirectory(atPath: dir)) ?? [] where f.hasPrefix("phonecam-") {
            if let m = (try? fm.attributesOfItem(atPath: dir + "/" + f))?[.modificationDate] as? Date, Date().timeIntervalSince(m) > 86400 { try? fm.removeItem(atPath: dir + "/" + f) }
        }
        return shots.compactMap { d in
            let path = dir + "/phonecam-\(UUID().uuidString).jpg"
            return fm.createFile(atPath: path, contents: d, attributes: [.posixPermissions: 0o600]) ? path : nil
        }.joined(separator: "\n")
    }
    static func command(_ c: [String: Any]) {
        let what = c["do"] as? String ?? "", id = c["cid"] as? String ?? "", pics = pictures(c["shots"])
        if let l = c["loc"] as? [String: Any] { Where.shared.got(l) }   // also comes along with a question, so "directions to ..." starts where he is
        if what == "loc" { return }
        pushLog("comet: phone \(what)")
        switch what {
        case "listen", "cancel", "stop", "dismiss", "clearlog": tell(["phone": what, "cid": id])
        case "poweroff":
            DispatchQueue.global(qos: .userInitiated).async {
                let uid = getuid()
                func sh(_ args: [String]) {
                    let p = Process(); p.executableURL = URL(fileURLWithPath: args[0]); p.arguments = Array(args.dropFirst())
                    p.standardOutput = FileHandle.nullDevice; p.standardError = FileHandle.nullDevice
                    try? p.run(); p.waitUntilExit()
                }
                sh(["/bin/launchctl", "bootout", "gui/\(uid)/com.charlie.comet"])
                sh(["/usr/bin/pkill", "-x", "whisper-server"])
                sh(["/usr/bin/pkill", "-f", "/tools/skydive/comet/comet"])
                try? FileManager.default.removeItem(atPath: blingDir + "/comet.pid")
            }
        case "trip": if let t = c["trip"] as? String, t.count < 400_000 { tell(["phone": what, "trip": t]) }
        case "tripEnd": tell(["phone": what, "id": c["id"] as? String ?? ""])
        case "goPlace": tell(["phone": what, "id": String((c["id"] as? String ?? "").prefix(120)), "by": String((c["by"] as? String ?? "").prefix(16)), "cid": id])
        case "savePlace":
            var m: [String: String] = ["phone": what, "name": String((c["name"] as? String ?? "").prefix(120)), "url": String((c["url"] as? String ?? "").prefix(600)), "sub": String((c["sub"] as? String ?? "").prefix(160)), "icon": String((c["icon"] as? String ?? "").prefix(24)), "cid": id]
            if let la = c["lat"] as? Double, let lo = c["lon"] as? Double { m["lat"] = "\(la)"; m["lon"] = "\(lo)" }
            tell(m)
        case "delPlace": tell(["phone": what, "id": String((c["id"] as? String ?? "").prefix(120)), "cid": id])
        case "places": tell(["phone": what, "cid": id])
        case "forget": tell(["phone": what, "id": String((c["id"] as? String ?? "").prefix(300))])
        case "set": tell(["phone": what, "what": c["what"] as? String ?? "", "on": c["on"] as? Bool == true ? "1" : "0"])
        case "brain": tell(["phone": "brain", "brain": c["brain"] as? String ?? "gemini", "cid": id])
        case "ask": tell(["phoneAsk": String((c["text"] as? String ?? "").prefix(4000)), "cid": id, "images": pics])
        case "voice":
            tell(["phone": "heard", "cid": id])
            guard let audio = (c["audio"] as? String).flatMap({ Data(base64Encoded: $0) }), audio.count < 12_000_000 else { return tell(["phoneAsk": "", "cid": id]) }
            // Comet writes it down himself: his ear knows the names he has learned. Only the format is changed here.
            let raw = NSTemporaryDirectory() + "comet-phone-\(UUID().uuidString).\(c["ext"] as? String == "webm" ? "webm" : "m4a")", wav = raw + ".wav"
            DispatchQueue.global(qos: .userInitiated).async {
                let fm = FileManager.default
                fm.createFile(atPath: raw, contents: audio, attributes: [.posixPermissions: 0o600])
                _ = Whisper.run(Whisper.bin("ffmpeg"), ["-y", "-loglevel", "error", "-i", raw, "-ar", "16000", "-ac", "1", wav])
                try? fm.removeItem(atPath: raw)
                DispatchQueue.main.async { tell(fm.fileExists(atPath: wav) ? ["phoneVoice": wav, "cid": id, "images": pics] : ["phoneAsk": "", "cid": id]) }
            }
        default: break
        }
    }
}

extension CodingDelegate {
    // Lid closed on battery with the saver on: Low Power Mode only. Never sleeps, so the phone link stays up.
    func lidSaverStep() {
        let m = model
        if !m.lidClosed { m.listenerRequested = false; m.listenerClosedApps = false; m.lidSaver = false; m.lidMode = "unselected" }
        else if m.lidMode == "unselected" {
            m.lidMode = "listener"
            m.lidSaver = false
            m.listenerRequested = true
            m.listenerClosedApps = false
        }
        let busy = m.hasRunningTask
        if m.listenerRequested && !busy && !m.listenerClosedApps {
            m.listenerClosedApps = true
            for app in NSWorkspace.shared.runningApplications where app.activationPolicy == .regular && app.processIdentifier != getpid() {
                _ = app.terminate()
            }
        }
        let active = (m.lidSaver || m.listenerRequested) && m.lidClosed && !m.charging
        if active != m.saverLowPower { m.saverLowPower = active; AlwaysOn.command(active ? "lowpower1" : "lowpower0") }
    }
}

struct BatEvent { let t: Int; let why: String; let pct: Int; let w: Double?; let top: String }
struct BatSession { let t0: Int; let t1: Int; let p0: Int; let p1: Int; let avgW: Double; let busy: [String]; let hold: [String] }
struct BatSummary {
    var series: [(Int, Int)] = []
    var events: [BatEvent] = []
    var sessions: [BatSession] = []
    var now: Double? = nil
    var next = 0.0     // when the next row is due (epoch seconds), and the gap between rows
    var every = 60.0
    // The phone gets the same thing as plain JSON.
    var json: [String: Any] {
        ["series": series.map { [$0.0, $0.1] }, "now": now as Any? ?? NSNull(), "next": next, "every": every,
         "events": events.map { ["t": $0.t, "why": $0.why, "pct": $0.pct, "w": $0.w as Any? ?? NSNull(), "top": $0.top] },
         "sessions": sessions.map { ["t0": $0.t0, "t1": $0.t1, "p0": $0.p0, "p1": $0.p1, "w": ($0.avgW * 10).rounded() / 10, "busy": $0.busy, "hold": $0.hold] }]
    }
}

// Battery log: ~/bling/battery-log.jsonl. One row per minute (every 30s with the lid shut) and one on every change of
// lid, charger, Low Power Mode or Always On. Each row says what the battery is doing and what is keeping the Mac busy.
// Report: battery-island/battery-report.py
enum BatteryLog {
    static let path = blingDir + "/battery-log.jsonl"
    static var last: (lid: Bool, ac: Bool, lpm: Bool, awake: Bool)?
    static let queue = DispatchQueue(label: "battery-log")
    static var latest = BatSummary()
    static var lastWrite = Date.distantPast
    static var every = 60.0
    static var version = 0

    // Last 24h as the island and the phone show it: percent curve, lid-closed sessions, and the change events.
    static func summarize() -> BatSummary {
        var out = BatSummary()
        guard let fh = FileHandle(forReadingAtPath: path) else { return out }
        let size = (try? fh.seekToEnd()) ?? 0
        try? fh.seek(toOffset: size > 1_500_000 ? size - 1_500_000 : 0)
        let text = String(decoding: fh.readDataToEndOfFile(), as: UTF8.self); try? fh.close()
        let since = Int(Date().timeIntervalSince1970) - 86400
        var rows: [[String: Any]] = []
        for line in text.split(separator: "\n") {
            if let d = line.data(using: .utf8), let r = (try? JSONSerialization.jsonObject(with: d)) as? [String: Any], (r["t"] as? Int ?? 0) >= since { rows.append(r) }
        }
        let stride = max(1, rows.count / 96)
        out.series = rows.enumerated().filter { $0.offset % stride == 0 || $0.offset == rows.count - 1 }.map { ($0.element["t"] as? Int ?? 0, $0.element["pct"] as? Int ?? 0) }
        out.events = rows.filter { !["tick", "island started"].contains($0["why"] as? String ?? "tick") }.suffix(12).reversed().map {
            BatEvent(t: $0["t"] as? Int ?? 0, why: $0["why"] as? String ?? "", pct: $0["pct"] as? Int ?? 0, w: $0["w"] as? Double,
                     top: (($0["top"] as? [[String: Any]])?.first?["n"] as? String) ?? "")
        }
        var cur: [[String: Any]] = []
        func close() {
            if let a = cur.first, let b = cur.last, (b["t"] as? Int ?? 0) - (a["t"] as? Int ?? 0) >= 60 {
                let draw = cur.filter { !($0["ac"] as? Bool ?? false) }.compactMap { $0["w"] as? Double }.map { -$0 }
                var cpu: [String: Double] = [:], hold: [String: Int] = [:]
                for r in cur {
                    for t in (r["top"] as? [[String: Any]] ?? []) { cpu[t["n"] as? String ?? "", default: 0] += t["cpu"] as? Double ?? 0 }
                    for h in (r["hold"] as? [String] ?? []) { hold[h, default: 0] += 1 }
                }
                out.sessions.append(BatSession(t0: a["t"] as? Int ?? 0, t1: b["t"] as? Int ?? 0, p0: a["pct"] as? Int ?? 0, p1: b["pct"] as? Int ?? 0,
                                               avgW: draw.isEmpty ? 0 : draw.reduce(0, +) / Double(draw.count),
                                               busy: cpu.sorted { $0.value > $1.value }.prefix(3).map { "\($0.key) \(Int($0.value / Double(cur.count)))%" },
                                               hold: hold.sorted { $0.value > $1.value }.prefix(3).map { $0.key }))
            }
            cur = []
        }
        for r in rows {
            if r["lid"] as? Bool ?? false { cur.append(r) } else if !cur.isEmpty { cur.append(r); close() }
        }
        close()
        out.sessions = Array(out.sessions.suffix(5).reversed())
        out.now = rows.last.flatMap { $0["w"] as? Double }
        return out
    }

    static func step(ticks: Int, pct: Int, ac: Bool, lid: Bool, awake: Bool, quiet: Bool = false) {
        let lpm = ProcessInfo.processInfo.isLowPowerModeEnabled
        let now = (lid: lid, ac: ac, lpm: lpm, awake: awake)
        var why: String? = nil
        if let l = last {
            if l.lid != lid { why = lid ? "lid closed" : "lid opened" }
            else if l.ac != ac { why = ac ? "charger plugged" : "charger unplugged" }
            else if l.lpm != lpm { why = lpm ? "low power on" : "low power off" }
            else if l.awake != awake { why = awake ? "always on" : "always on off" }
        } else { why = "island started" }
        last = now
        every = quiet ? 300 : 60
        if why == nil && Date().timeIntervalSince(lastWrite) < every { return }
        lastWrite = Date()
        queue.async { write(why ?? "tick", pct: pct, ac: ac, lid: lid, lpm: lpm, awake: awake, quiet: quiet) }
    }

    static func run(_ exe: String, _ args: [String]) -> String {
        let p = Process(); p.executableURL = URL(fileURLWithPath: exe); p.arguments = args
        let pipe = Pipe(); p.standardOutput = pipe; p.standardError = FileHandle.nullDevice
        guard (try? p.run()) != nil else { return "" }
        let out = String(decoding: pipe.fileHandleForReading.readDataToEndOfFile(), as: UTF8.self)
        p.waitUntilExit()
        return out
    }

    static func write(_ why: String, pct: Int, ac: Bool, lid: Bool, lpm: Bool, awake: Bool, quiet: Bool = false) {
        var row: [String: Any] = ["t": Int(Date().timeIntervalSince1970), "why": why, "pct": pct, "ac": ac, "lid": lid, "lpm": lpm, "awake": awake]
        // Battery draw: AppleSmartBattery amperage is signed, stored as a wrapped unsigned number.
        let svc = IOServiceGetMatchingService(kIOMainPortDefault, IOServiceMatching("AppleSmartBattery"))
        if svc != 0 {
            func num(_ k: String) -> Int64? { (IORegistryEntryCreateCFProperty(svc, k as CFString, kCFAllocatorDefault, 0)?.takeRetainedValue() as? NSNumber).map { Int64(bitPattern: $0.uint64Value) } }
            if let mv = num("Voltage"), let ma = num("InstantAmperage") ?? num("Amperage") {
                row["w"] = (Double(mv) * Double(ma) / 1_000_000 * 10).rounded() / 10   // + charging, - draining
            }
            if let t = num("Temperature") { row["c"] = Double(t) / 100 }
            if let cycles = num("CycleCount") { row["cycles"] = cycles }
            IOObjectRelease(svc)
        }
        if !quiet {
            // Busiest processes right now (what is burning power).
            let top = run("/bin/ps", ["-Aceo", "pcpu,comm", "-r"]).split(separator: "\n").dropFirst().prefix(4).compactMap { line -> [String: Any]? in
                let parts = line.split(separator: " ", maxSplits: 1).map(String.init)
                guard parts.count == 2, let cpu = Double(parts[0]), cpu >= 3 else { return nil }
                return ["n": parts[1].trimmingCharacters(in: .whitespaces), "cpu": cpu]
            }
            if !top.isEmpty { row["top"] = top }
            // Who is holding the Mac awake (power assertions).
            var holders: [String] = []
            for line in run("/usr/bin/pmset", ["-g", "assertions"]).split(separator: "\n") {
                let l = line.trimmingCharacters(in: .whitespaces)
                guard l.hasPrefix("pid "), l.contains("Prevent") || l.contains("NoDisplaySleep") || l.contains("NoIdle"),
                      let open = l.firstIndex(of: "("), let close = l.firstIndex(of: ")"), open < close else { continue }
                let name = String(l[l.index(after: open)..<close])
                if !holders.contains(name) { holders.append(name) }
            }
            if !holders.isEmpty { row["hold"] = holders }
        }
        guard let data = try? JSONSerialization.data(withJSONObject: row), var line = String(data: data, encoding: .utf8) else { return }
        line += "\n"
        if let h = FileHandle(forWritingAtPath: path) { h.seekToEndOfFile(); h.write(Data(line.utf8)); try? h.close() }
        else { try? line.write(toFile: path, atomically: true, encoding: .utf8) }
        if quiet && !latest.series.isEmpty { return }
        let sum = summarize()
        DispatchQueue.main.async { var s = sum; s.next = lastWrite.timeIntervalSince1970 + every; s.every = every; latest = s; version += 1 }
    }
}

// mac-toggle's Always On = display sleep Never on both power sources. Read here, flipped through its own agent.
enum AlwaysOn {
    static func state() -> Bool {
        let p = Process(); p.executableURL = URL(fileURLWithPath: "/usr/bin/pmset"); p.arguments = ["-g", "custom"]
        let pipe = Pipe(); p.standardOutput = pipe
        guard (try? p.run()) != nil else { return false }
        let out = String(decoding: pipe.fileHandleForReading.readDataToEndOfFile(), as: UTF8.self)
        let values = out.split(separator: "\n").filter { $0.trimmingCharacters(in: .whitespaces).hasPrefix("displaysleep") }
            .compactMap { $0.split(separator: " ").last.flatMap { Int($0) } }
        return !values.isEmpty && values.allSatisfy { $0 == 0 }
    }
    // mac-toggle sets `pmset disablesleep 1` while Always On is on (released on low battery).
    // Is the lid shut right now (IOPMrootDomain's AppleClamshellState)?
    static func lidClosed() -> Bool {
        let root = IOServiceGetMatchingService(kIOMainPortDefault, IOServiceMatching("IOPMrootDomain"))
        defer { IOObjectRelease(root) }
        return (IORegistryEntryCreateCFProperty(root, "AppleClamshellState" as CFString, kCFAllocatorDefault, 0)?.takeRetainedValue() as? Bool) ?? false
    }
    static func lid() -> Bool {
        let p = Process(); p.executableURL = URL(fileURLWithPath: "/usr/bin/pmset"); p.arguments = ["-g"]
        let pipe = Pipe(); p.standardOutput = pipe
        guard (try? p.run()) != nil else { return false }
        let out = String(decoding: pipe.fileHandleForReading.readDataToEndOfFile(), as: UTF8.self)
        return out.split(separator: "\n").contains { $0.contains("SleepDisabled") && $0.hasSuffix("1") }
    }
    static func toggle() { command("toggle") }
    // mac-toggle's root daemon runs it: "toggle", or "sleep" (Always On off, then sleep now).
    static func command(_ name: String) {
        var r = URLRequest(url: URL(string: "https://chaelri-hub-2612-default-rtdb.asia-southeast1.firebasedatabase.app/mac-toggle/command.json")!)
        r.httpMethod = "PUT"; r.httpBody = Data("\"\(name)\"".utf8); r.timeoutInterval = 10
        URLSession.shared.dataTask(with: r).resume()
    }
}

// Battery log: last 24h curve, lid-closed sessions and what changed. Same data the phone shows.
// static, so it loads on first use: a global this far down a script file is never set
enum CometArt { static let logo = NSImage(contentsOfFile: repoRootPath + "/battery-island/icon/comet.png") ?? NSImage() }

// Comet at rest, as comet/ui.html draws it: swaying, blinking, hem rippling.
struct CometFace: View {
    var paused: Bool = false
    static func color(_ hex: Int) -> Color { Color(red: Double(hex >> 16 & 255) / 255, green: Double(hex >> 8 & 255) / 255, blue: Double(hex & 255) / 255) }
    var body: some View {
        TimelineView(.animation(minimumInterval: 1.0 / 15, paused: paused || ProcessInfo.processInfo.isLowPowerModeEnabled)) { time in
            Canvas { g, size in
                let t = time.date.timeIntervalSinceReferenceDate, br = sin(t * 2) * 0.02, o = sin(t * 0.9) * 8
                let k = min(size.width, size.height) / 116
                g.translateBy(x: size.width / 2, y: size.height / 2)
                g.scaleBy(x: k, y: k)
                g.translateBy(x: 0, y: 46)
                g.rotate(by: .radians(sin(t * 1.1) * 0.05))
                g.scaleBy(x: 1 + br, y: 1 - br)
                let h = { (i: Int) -> Double in -6 + sin(t * 3 + Double(i) * 1.9) * 3 }
                var p = Path()
                p.move(to: CGPoint(x: -50, y: h(0)))
                p.addCurve(to: CGPoint(x: 0, y: -98), control1: CGPoint(x: -52, y: -34), control2: CGPoint(x: -34, y: -98))
                p.addCurve(to: CGPoint(x: 50, y: h(4)), control1: CGPoint(x: 34, y: -98), control2: CGPoint(x: 52, y: -34))
                for i in (0...3).reversed() {
                    let x = -50 + Double(i) * 25
                    p.addQuadCurve(to: CGPoint(x: x, y: h(i)), control: CGPoint(x: x + 12.5, y: h(i) + 17))
                }
                p.closeSubpath()
                var body = g
                body.clip(to: p)
                body.fill(p, with: .color(Self.color(0x4285F4)))
                for (x, y, r, hex) in [(-44.0, -30 + o, 62.0, 0x34A853), (10 + o, -104.0, 56.0, 0xEA4335), (-30.0, -82 - o * 0.5, 42.0, 0xFBBC04), (48.0, -52.0, 50.0, 0x5B6CF0), (0.0, 0.0, 60.0, 0x4285F4)] {
                    let c = Self.color(hex)
                    body.fill(p, with: .radialGradient(Gradient(stops: [.init(color: c, location: 0), .init(color: c.opacity(0.85), location: 0.45), .init(color: c.opacity(0), location: 1)]),
                                                       center: CGPoint(x: x, y: y), startRadius: 0, endRadius: r))
                }
                var shine = body
                shine.translateBy(x: -17, y: -80)
                shine.rotate(by: .radians(-0.7))
                shine.fill(Path(ellipseIn: CGRect(x: -13, y: -6, width: 26, height: 12)), with: .color(.white.opacity(0.26)))
                let eye = t.truncatingRemainder(dividingBy: 4.2) < 0.12 ? 0.9 : 9.0, look = sin(t * 0.6) * 2
                for e in [-1.0, 1.0] {
                    let x = e * 15 + look
                    g.fill(Path(ellipseIn: CGRect(x: x - 6.2, y: -50 - eye, width: 12.4, height: eye * 2)), with: .color(Self.color(0x0E1530)))
                    if eye > 4 { g.fill(Path(ellipseIn: CGRect(x: x - 4, y: -50 - eye * 0.45 - 2.2, width: 4.4, height: 4.4)), with: .color(.white)) }
                }
            }
        }
        .accessibilityHidden(true)
    }
}

// MARK: Comet's brain map: what he says, what it means, and what he says next. Comet writes brain.json (tools/skydive/comet/here.swift).
final class Brain: ObservableObject {
    struct Node: Decodable, Identifiable, Equatable { let id, on, say: String; let says: [String]; let means, kind: String; let used: Int }
    struct Link: Decodable, Equatable { let a, b: String; let n: Int }
    struct All: Decodable { let nodes: [Node]; let links: [Link]; let icons: [String: String]? }
    // side: which way the words go (-1 left, 1 right, 0 none); from: what he says before it, drawn above it
    struct Spot { var p: CGPoint; var r: CGFloat; var title = ""; var sub = ""; var side: CGFloat = 0; var from: String?; var bead = false; var wide: CGFloat = 0
        var words: CGRect { title.isEmpty ? .null : CGRect(x: side < 0 ? p.x - r - 8 - wide : p.x + r + 8, y: p.y - (sub.isEmpty ? 10 : 17), width: wide, height: sub.isEmpty ? 20 : 34) }
    }
    static let file = NSHomeDirectory() + "/Library/Application Support/Comet/brain.json"
    @Published var nodes: [Node] = []
    @Published var links: [Link] = []
    @Published var spots: [String: Spot] = [:]
    private(set) var icons: [String: NSImage] = [:]
    private(set) var size = CGSize.zero
    private(set) var hubs: [(name: String, nodes: [Node])] = []
    private var changed = Date.distantPast, laid = CGSize.zero, due: DispatchWorkItem?
    static let rank = ["page": 0, "learned": 1, "own": 2, "note": 3]

    func load(_ path: String = Brain.file) {
        let m = (try? FileManager.default.attributesOfItem(atPath: path))?[.modificationDate] as? Date ?? .distantPast
        guard m != changed, let d = FileManager.default.contents(atPath: path), let all = try? JSONDecoder().decode(All.self, from: d) else { return }
        changed = m; nodes = all.nodes; links = all.links
        for (k, v) in all.icons ?? [:] where icons[k] == nil { icons[k] = Data(base64Encoded: v).flatMap(NSImage.init(data:)) }
        hubs = Dictionary(grouping: nodes, by: \.on).map { (name: $0.key, nodes: $0.value.sorted { (Self.rank[$0.kind] ?? 9, -$0.used, $0.say) < (Self.rank[$1.kind] ?? 9, -$1.used, $1.say) }) }
            .sorted { a, b in func v(_ h: [Node]) -> Int { h.reduce(0) { $0 + ($1.kind == "page" ? 60 : $1.kind == "learned" ? 30 : min($1.used, 20)) } + h.count }; return (v(a.nodes), b.name) > (v(b.nodes), a.name) }
        if laid != .zero { let s = laid; laid = .zero; fit(s, now: true) }
    }
    func fit(_ s: CGSize, now: Bool = false) {
        guard s.width > 80, s.height > 80, s != laid else { return }
        // while the window is being dragged the old picture stretches; it settles once the size does
        if !now, laid != .zero { due?.cancel(); let w = DispatchWorkItem { [weak self] in self?.fit(s, now: true) }; due = w; DispatchQueue.main.asyncAfter(deadline: .now() + 0.12, execute: w); return }
        laid = s; size = s; spots = place(s)
    }
    static func wide(_ t: String, _ bold: Bool) -> CGFloat { (t as NSString).size(withAttributes: [.font: NSFont.systemFont(ofSize: 12, weight: bold ? .bold : .medium)]).width }
    static func trim(_ t: String, _ w: CGFloat, _ bold: Bool) -> String {
        guard wide(t, bold) > w else { return t }
        var n = t.count; while n > 3, wide(cut(t, n), bold) > w { n -= 1 }; return cut(t, n)
    }
    // Nothing is left to chance: places with things he says sit left and right of Comet, words pointing outwards; places that only
    // hold notes sit in a row below. What he says next goes right under what he said before it.
    private func place(_ s: CGSize) -> [String: Spot] {
        // slim: too narrow for two sides, so Comet goes to the left edge and everything reads to the right
        let slim = s.width < 460, tight = s.width < 760, cx = slim ? 36 : s.width / 2
        let said = hubs.map { h in (name: h.name, nodes: h.nodes.filter { $0.kind != "note" && ($0.kind != "own" || $0.used > 0) }) }.filter { !$0.nodes.isEmpty }
        let quiet = slim || s.height < 420 ? [] : hubs.map(\.name).filter { n in !said.contains { $0.name == n } }
        let foot: CGFloat = quiet.isEmpty ? 0 : 128, top = s.height - foot, row: CGFloat = slim ? 26 : tight ? 34 : 44, low: CGFloat = slim ? 60 : 92, gap: CGFloat = slim ? 8 : 16
        // one under the other, each followed by what comes next
        func thread(_ all: [Node]) -> [(Node, Int, String?)] {
            let ids = Set(all.map(\.id)); var before: [String: String] = [:]
            for l in links.sorted(by: { ($0.n, $1.a) > ($1.n, $0.a) }) where ids.contains(l.a) && ids.contains(l.b) && before[l.b] == nil {
                if all.first(where: { $0.id == l.a })?.kind == "page" || (links.first { $0.a == l.b && $0.b == l.a }?.n ?? 0) > l.n { continue }
                var up: String? = l.a; while let u = up, u != l.b { up = before[u] }
                if up == nil { before[l.b] = l.a }
            }
            var out: [(Node, Int, String?)] = []
            func add(_ n: Node, _ deep: Int) { out.append((n, deep, before[n.id])); for k in all where before[k.id] == n.id { add(k, min(2, deep + 1)) } }
            for n in all.sorted(by: { $0.used > $1.used }) where before[n.id] == nil { add(n, 0) }
            return out
        }
        // the two sides carry about the same
        var sides: [[(name: String, rows: [(Node, Int, String?)])]] = [[], []]
        func tall(_ rows: Int) -> CGFloat { max(low, CGFloat(rows) * row) }
        func total(_ k: Int) -> CGFloat { sides[k].reduce(-gap) { $0 + tall($1.rows.count) + gap } }
        for h in said.sorted(by: { ($0.nodes.count, $1.name) > ($1.nodes.count, $0.name) }) { sides[!slim && total(0) <= total(1) ? 0 : 1].append((h.name, thread(h.nodes))) }
        for k in 0...1 {
            sides[k].sort { a, b in said.firstIndex { $0.name == a.name }! < said.firstIndex { $0.name == b.name }! }
            // more than fits: the last and least used wait in the list
            while total(k) > top - 24, let i = sides[k].indices.max(by: { sides[k][$0].rows.count < sides[k][$1].rows.count }), sides[k][i].rows.count > 2 {
                let rows = sides[k][i].rows, last = rows.indices.filter { j in !rows.contains { $0.2 == rows[j].0.id } }.min { (rows[$0].0.used, -$0) < (rows[$1].0.used, -$1) }!
                sides[k][i].rows.remove(at: last)
            }
            while total(k) > top, sides[k].count > 1 { sides[k].removeLast() }
        }
        var out: [String: Spot] = ["": Spot(p: CGPoint(x: cx, y: top / 2), r: slim ? 24 : tight ? 32 : 46)]
        let far = slim ? 84 : min(180, tight ? max(72, s.width * 0.18 - 32) : s.width * 0.145), reach: CGFloat = slim ? 54 : tight ? 46 : 76, hubR: CGFloat = tight ? 20 : 26
        func beads(_ hub: String, _ at: CGPoint, _ r: CGFloat, _ left: [Node]) {
            guard !tight else { return }
            for (i, n) in left.enumerated() {
                let ring = r + 10 + CGFloat(i / 22) * 9, on = min(22, left.count - i / 22 * 22), a = -CGFloat.pi / 2 + CGFloat(i % 22) / CGFloat(max(on, 1)) * 2 * .pi
                out[n.id] = Spot(p: CGPoint(x: at.x + cos(a) * ring, y: at.y + sin(a) * ring), r: 3, bead: true)
            }
        }
        for k in 0...1 {
            let way: CGFloat = k == 0 ? -1 : 1; var y = (top - total(k)) / 2
            for h in sides[k] {
                let t = tall(h.rows.count), at = CGPoint(x: cx + way * far, y: y + t / 2 - 6); y += t + gap
                out["hub:" + h.name] = Spot(p: at, r: hubR)
                let first = at.y + 6 - CGFloat(h.rows.count - 1) * row / 2
                for (i, x) in h.rows.enumerated() {
                    let (n, deep, from) = x, r = 7 + min(4, CGFloat(n.used).squareRoot() * 1.4), px = at.x + way * (reach + CGFloat(deep) * 26), room = (way < 0 ? px : s.width - px) - r - 10
                    var spot = Spot(p: CGPoint(x: px, y: first + CGFloat(i) * row), r: r, side: way, from: from)
                    let plain = n.say.replacingOccurrences(of: " (on|in|sa) \(NSRegularExpression.escapedPattern(for: h.name.lowercased()))s?$", with: "", options: .regularExpression)
                    spot.title = Self.trim(plain, room, true)
                    if n.kind == "page", !tight { spot.sub = Self.trim(n.means, room, false) }
                    spot.wide = max(Self.wide(spot.title, true), Self.wide(spot.sub, false)) + 2
                    out[n.id] = spot
                }
                beads(h.name, at, hubR, (hubs.first { $0.name == h.name }?.nodes ?? []).filter { out[$0.id] == nil })
            }
        }
        let step = min(148, s.width / CGFloat(max(1, quiet.count)))
        for (i, q) in quiet.enumerated() {
            let at = CGPoint(x: cx + (CGFloat(i) - CGFloat(quiet.count - 1) / 2) * step, y: s.height - 72); out["hub:" + q] = Spot(p: at, r: 22)
            beads(q, at, 22, hubs.first { $0.name == q }?.nodes ?? [])
        }
        return out
    }
    static func cut(_ t: String, _ n: Int) -> String { t.count <= n ? t : t.prefix(n - 1).trimmingCharacters(in: .whitespaces) + "…" }
    // everything that belongs with this one
    func near(_ id: String) -> Set<String> {
        if id.hasPrefix("hub:") { return Set([id] + nodes.filter { "hub:" + $0.on == id }.map(\.id)) }
        var out: Set<String> = [id]; if let n = nodes.first(where: { $0.id == id }) { out.insert("hub:" + n.on) }
        for l in links { if l.a == id { out.insert(l.b) }; if l.b == id { out.insert(l.a) } }
        return out
    }
}

struct BrainMap: View {
    @StateObject var brain = Brain()
    @State var picked: String?
    @State private var over: String?
    @State private var sure = false
    var still = false   // a picture for checking: no timer
    private let tick = Timer.publish(every: 1.5, on: .main, in: .common).autoconnect()
    static func tint(_ kind: String) -> Color { kind == "page" ? CometFace.color(0xFBBC04) : kind == "learned" ? CometFace.color(0x4CC46B) : .white }
    static func alpha(_ n: Brain.Node) -> Double { n.kind == "note" ? 0.42 : n.kind == "own" ? (n.used > 0 ? 0.85 : 0.5) : 1 }

    var body: some View {
        GeometryReader { g in
            let side = g.size.width >= 720
            let lay = side ? AnyLayout(HStackLayout(spacing: 16)) : AnyLayout(VStackLayout(spacing: 8))
            lay {
                VStack(spacing: 8) {
                    map.padding(8).frame(maxWidth: .infinity, maxHeight: .infinity)
                        .background(RoundedRectangle(cornerRadius: 21, style: .continuous).fill(.black.opacity(0.42)))
                    legend(short: g.size.width < (side ? 800 : 560))
                }
                .frame(height: side ? nil : g.size.height * 0.6)
                VStack(alignment: .leading, spacing: 16) {
                    if let id = picked { about(id) }
                    list
                }
                .frame(width: side ? (g.size.width < 960 ? 240 : 288) : nil).frame(maxWidth: side ? nil : .infinity)
            }
            .padding(.horizontal, 16).padding(.bottom, 16)
        }
        .onAppear { if !still { brain.load() } }
        .onReceive(tick) { _ in if !still { brain.load() } }
        .onChange(of: picked) { _, _ in sure = false }
    }

    // MARK: the bubbles
    var map: some View {
        GeometryReader { g in
            Canvas { c, _ in draw(c) }
                .overlay {
                    if let me = brain.spots[""], me.r > 1 {
                        ZStack {
                            Circle()
                                .fill(RadialGradient(colors: [CometFace.color(0x4285F4).opacity(0.28), CometFace.color(0x34A853).opacity(0.12), .clear], center: .center, startRadius: 0, endRadius: me.r * 1.45))
                                .frame(width: me.r * 2.9, height: me.r * 2.9)
                            if still {
                                Image(nsImage: CometArt.logo).resizable().scaledToFit().frame(width: me.r * 1.65, height: me.r * 1.65)
                            } else {
                                CometFace().frame(width: me.r * 1.8, height: me.r * 1.8)
                            }
                        }
                        .position(me.p)
                        .allowsHitTesting(false)
                    }
                }
                .onContinuousHover { p in if case .active(let at) = p { let h = hit(at); if h != over { over = h } } else { over = nil } }
                .gesture(SpatialTapGesture().onEnded { t in let h = hit(t.location); withAnimation(.easeOut(duration: 0.2)) { picked = h == picked ? nil : h } })
                .onAppear { brain.fit(g.size, now: true) }
                .onChange(of: g.size) { _, s in brain.fit(s) }
                .overlay { if brain.nodes.isEmpty { Text("Nothing learned yet. Ask Comet for something.").font(.system(size: 13, weight: .medium, design: .rounded)).foregroundStyle(.white.opacity(0.7)) } }
                .accessibilityLabel("Map of what Comet knows. The list next to it has the same things.")
        }
    }
    private func hit(_ at: CGPoint) -> String? {
        var best: (String, CGFloat)?
        for (id, s) in brain.spots where !id.isEmpty {
            var d = hypot(at.x - s.p.x, at.y - s.p.y) - s.r
            if s.words.insetBy(dx: -4, dy: -4).contains(at) { d = min(d, 0) }
            if d < (s.bead ? 5 : 8), d < best?.1 ?? 99 { best = (id, d) }
        }
        return best?.0
    }
    static let symbols = ["Mac": "macbook", "Web": "globe", "Watch": "applewatch", "iPhone": "iphone", "Calendar": "calendar", "Your projects": "hammer.fill", "How you like it": "heart.fill", "Shopee": "bag.fill", "YouTube": "play.rectangle.fill", "Messenger": "message.fill", "Netflix": "tv.fill"]
    private func draw(_ whole: GraphicsContext) {
        let spots = brain.spots, focus = picked ?? over, lit = focus.map(brain.near)
        func on(_ id: String) -> Double { lit.map { $0.contains(id) ? 1 : 0.3 } ?? 1 }
        guard let me = spots[""] else { return }
        // lines stop short of every name, so nothing ever runs through the words
        func label(_ h: (name: String, nodes: [Brain.Node]), _ s: Brain.Spot) -> CGPoint { CGPoint(x: s.p.x, y: s.p.y + s.r + (h.nodes.contains { spots[$0.id]?.bead == true } ? 25 : 12)) }
        var c = whole, names = Path()
        for h in brain.hubs { if let s = spots["hub:" + h.name] { let at = label(h, s), w = Brain.wide(h.name, true) + 10; names.addRoundedRect(in: CGRect(x: at.x - w / 2, y: at.y - 9, width: w, height: 18), cornerSize: CGSize(width: 8, height: 8)) } }
        for s in spots.values where !s.title.isEmpty { names.addRect(s.words.insetBy(dx: -3, dy: 0)) }
        c.clip(to: names, options: .inverse)
        // branches: soft curves that leave one side and arrive at the other
        for h in brain.hubs {
            guard let s = spots["hub:" + h.name] else { continue }
            var p = Path(); p.move(to: me.p); let o = on("hub:" + h.name) * (lit == nil ? 1 : 1.3)
            if h.nodes.contains(where: { spots[$0.id]?.title.isEmpty == false }) { let mx = (me.p.x + s.p.x) / 2; p.addCurve(to: s.p, control1: CGPoint(x: mx, y: me.p.y), control2: CGPoint(x: mx, y: s.p.y)); c.stroke(p, with: .color(.white.opacity(0.3 * o)), lineWidth: 2) }
            else { let my = s.p.y - 64; p.addCurve(to: s.p, control1: CGPoint(x: me.p.x, y: my), control2: CGPoint(x: s.p.x, y: my - 12)); c.stroke(p, with: .color(.white.opacity(0.14 * o)), lineWidth: 1.5) }
        }
        for n in brain.nodes {
            guard let s = spots[n.id], !s.title.isEmpty, let h = spots["hub:" + n.on] else { continue }
            if let f = s.from, let a = spots[f] {
                // said next: down from the one before it, then across, with an arrow
                let end = CGPoint(x: s.p.x - s.side * (s.r + 7), y: s.p.y), start = CGPoint(x: a.p.x, y: a.p.y + a.r + 4); var p = Path(); p.move(to: start)
                let bend = min(12, abs(end.x - a.p.x)); p.addLine(to: CGPoint(x: a.p.x, y: end.y - bend)); p.addQuadCurve(to: CGPoint(x: a.p.x + s.side * bend, y: end.y), control: CGPoint(x: a.p.x, y: end.y)); p.addLine(to: end)
                let col = GraphicsContext.Shading.color(Self.tint("page").opacity(min(on(n.id), on(f))))
                c.stroke(p, with: col, style: StrokeStyle(lineWidth: 2, lineCap: .round)); c.fill(Self.tip(end, s.side < 0 ? .pi : 0), with: col)
            } else {
                var p = Path(); let mx = (h.p.x + s.p.x) / 2; p.move(to: h.p); p.addCurve(to: s.p, control1: CGPoint(x: mx, y: h.p.y), control2: CGPoint(x: mx, y: s.p.y))
                c.stroke(p, with: .color(.white.opacity(0.3 * min(on(n.id), on("hub:" + n.on)))), lineWidth: 1.5)
            }
        }
        // from one place to another: only when he points at one of them
        if let focus {
            for l in brain.links where (l.a == focus || l.b == focus) && spots[l.b]?.from != l.a {
                guard let a = spots[l.a], let b = spots[l.b], !a.bead, !b.bead else { continue }
                let same = a.side == b.side, mid = CGPoint(x: same ? (a.p.x + b.p.x) / 2 - a.side * min(120, 40 + abs(a.p.y - b.p.y) * 0.3) : me.p.x, y: same ? (a.p.y + b.p.y) / 2 : min(a.p.y, b.p.y) - 40)
                func edge(_ s: Brain.Spot, _ gap: CGFloat) -> CGPoint { let d = max(1, hypot(mid.x - s.p.x, mid.y - s.p.y)); return CGPoint(x: s.p.x + (mid.x - s.p.x) / d * (s.r + gap), y: s.p.y + (mid.y - s.p.y) / d * (s.r + gap)) }
                let from = edge(a, 4), to = edge(b, 8); var p = Path(); p.move(to: from); p.addQuadCurve(to: to, control: mid)
                let col = GraphicsContext.Shading.color(Self.tint("page"))
                c.stroke(p, with: col, style: StrokeStyle(lineWidth: 2, lineCap: .round, dash: [2, 6])); c.fill(Self.tip(to, atan2(to.y - mid.y, to.x - mid.x)), with: col)
            }
        }
        c = whole
        // places: a dark glass coin with the real icon, its notes as beads around it
        for h in brain.hubs {
            let id = "hub:" + h.name; guard let s = spots[id] else { continue }
            let o = on(id) < 1 ? 0.4 : 1.0, q = CGRect(x: s.p.x - s.r, y: s.p.y - s.r, width: s.r * 2, height: s.r * 2), coin = Path(ellipseIn: q)
            c.fill(coin, with: .color(Color(white: 0.09)))
            c.fill(coin, with: .linearGradient(Gradient(colors: [.white.opacity((id == over ? 0.34 : 0.24) * o), .white.opacity(0.08 * o)]), startPoint: CGPoint(x: q.midX, y: q.minY), endPoint: CGPoint(x: q.midX, y: q.maxY)))
            if id == picked { c.stroke(Path(ellipseIn: q.insetBy(dx: -4, dy: -4)), with: .color(.white), lineWidth: 2) }
            var k = c; k.opacity = o; let z = s.r * 1.08
            if let i = brain.icons[h.name] { var kk = k; let box = CGRect(x: s.p.x - z / 2, y: s.p.y - z / 2, width: z, height: z); kk.clip(to: Path(roundedRect: box, cornerRadius: z * 0.22)); kk.draw(Image(nsImage: i).interpolation(.high), in: box) }
            else { k.draw(Text(Image(systemName: Self.symbols[h.name] ?? "circle.grid.2x2.fill")).font(.system(size: s.r * 0.8, weight: .semibold)).foregroundStyle(.white), at: s.p) }
            k.draw(Text(h.name).font(.system(size: 12, weight: .bold, design: .rounded)).foregroundStyle(.white), at: label(h, s))
        }
        for n in brain.nodes {
            guard let s = spots[n.id] else { continue }
            let col = Self.tint(n.kind), o = on(n.id), q = CGRect(x: s.p.x - s.r, y: s.p.y - s.r, width: s.r * 2, height: s.r * 2)
            if s.bead { c.fill(Path(ellipseIn: n.id == picked || n.id == over ? q.insetBy(dx: -2, dy: -2) : q), with: .color(.white.opacity(n.id == picked || n.id == over ? 1 : 0.5 * o))); continue }
            c.fill(Path(ellipseIn: q), with: .color(Color(white: 0.09)))
            c.fill(Path(ellipseIn: q), with: .radialGradient(Gradient(colors: [col.opacity(o), col.opacity(0.72 * o)]), center: CGPoint(x: s.p.x - s.r * 0.3, y: s.p.y - s.r * 0.4), startRadius: 0, endRadius: s.r * 1.6))
            c.fill(Path(ellipseIn: CGRect(x: s.p.x - s.r * 0.55, y: s.p.y - s.r * 0.68, width: s.r * 0.7, height: s.r * 0.42)), with: .color(.white.opacity((n.kind == "own" ? 0.7 : 0.45) * o)))
            if n.id == picked { c.stroke(Path(ellipseIn: q.insetBy(dx: -4, dy: -4)), with: .color(.white), lineWidth: 2) }
            let w = s.words, x = s.side < 0 ? w.maxX : w.minX, at = UnitPoint(x: s.side < 0 ? 1 : 0, y: 0.5), dy: CGFloat = s.sub.isEmpty ? 0 : -8
            c.draw(Text(s.title).font(.system(size: 12, weight: .bold, design: .rounded)).foregroundStyle(.white.opacity(o < 1 ? 0.45 : 1)), at: CGPoint(x: x, y: s.p.y + dy), anchor: at)
            if !s.sub.isEmpty { c.draw(Text(s.sub).font(.system(size: 12, weight: .medium, design: .rounded)).foregroundStyle(.white.opacity(o < 1 ? 0.35 : 0.7)), at: CGPoint(x: x, y: s.p.y + 8), anchor: at) }
        }
        // a bead says what it is under the pointer
        if let id = over, let s = spots[id], s.bead, let n = brain.nodes.first(where: { $0.id == id }) {
            let t = Brain.trim(n.say, min(320, brain.size.width - 48), true), w = Brain.wide(t, true) + 24, x = min(max(s.p.x, w / 2 + 8), brain.size.width - w / 2 - 8), y = s.p.y - 24
            c.fill(Path(roundedRect: CGRect(x: x - w / 2, y: y - 13, width: w, height: 26), cornerRadius: 13), with: .color(Color(white: 0.2)))
            c.draw(Text(t).font(.system(size: 12, weight: .bold, design: .rounded)).foregroundStyle(.white), at: CGPoint(x: x, y: y))
        }
    }
    private static func tip(_ to: CGPoint, _ e: Double) -> Path {
        var p = Path(); p.move(to: CGPoint(x: to.x + cos(e) * 4, y: to.y + sin(e) * 4)); for k in [2.5, -2.5] { p.addLine(to: CGPoint(x: to.x + cos(e + k) * 8, y: to.y + sin(e + k) * 8)) }; p.closeSubpath(); return p
    }
    func legend(short: Bool) -> some View {
        HStack(spacing: 16) {
            ForEach([("page", short ? "By page" : "Depends on the page"), ("learned", "Learned"), ("own", "Built in"), ("note", "Notes")], id: \.0) { k, t in
                HStack(spacing: 6) { Circle().fill(Self.tint(k).opacity(k == "note" ? 0.42 : k == "own" ? 0.85 : 1)).frame(width: k == "note" ? 7 : 10, height: k == "note" ? 7 : 10); Text(t) }
            }
            if !short { HStack(spacing: 6) { Image(systemName: "arrow.right").font(.system(size: 11, weight: .bold)).foregroundStyle(Self.tint("page")); Text("Said next") } }
        }
        .font(.system(size: 12, weight: .medium, design: .rounded)).foregroundStyle(.white.opacity(0.78)).lineLimit(1)
        .padding(.horizontal, 14).padding(.vertical, 6)
        .background {
            let pill = Capsule()
            Color.clear
                .glassEffect(.regular.tint(.black.opacity(0.55)), in: pill)
        }
    }

    // MARK: the one he picked
    @ViewBuilder func about(_ id: String) -> some View {
        let n = brain.nodes.first { $0.id == id }
        let tintCol = n.map { Self.tint($0.kind) } ?? CometFace.color(0x4285F4)
        let cardShape = RoundedRectangle(cornerRadius: 16, style: .continuous)
        VStack(alignment: .leading, spacing: 8) {
            HStack(alignment: .top, spacing: 8) {
                Text(n.map { $0.kind == "note" ? "Comet remembers" : $0.say } ?? String(id.dropFirst(4)))
                    .font(.system(size: 21, weight: .bold, design: .rounded)).foregroundStyle(.white).fixedSize(horizontal: false, vertical: true)
                Spacer(minLength: 0)
                Button { withAnimation(.easeOut(duration: 0.2)) { picked = nil } } label: { Image(systemName: "xmark").font(.system(size: 10, weight: .bold)).foregroundStyle(.white).frame(width: 24, height: 24).background(Circle().fill(.white.opacity(0.12))).contentShape(Circle()) }
                    .buttonStyle(.plain).accessibilityLabel("Close")
            }
            if let n {
                if n.kind == "note" { ScrollView { said(n.say) }.frame(maxHeight: 160).fixedSize(horizontal: false, vertical: true) }
                else {
                    if !n.says.isEmpty { fact("Also", n.says.prefix(5).joined(separator: "\n")) }
                    fact("Means", n.means)
                    let before = brain.links.filter { $0.b == n.id }.sorted { $0.n > $1.n }, next = brain.links.filter { $0.a == n.id }.sorted { $0.n > $1.n }
                    if !before.isEmpty { fact("After", names(before.map(\.a))) }
                    if !next.isEmpty { fact("Then", names(next.map(\.b))) }
                    fact("Used", n.used == 0 ? "Not yet" : n.used == 1 ? "Once" : "\(n.used) times")
                    if n.kind == "page" || n.kind == "learned" && !n.id.hasPrefix("recipe:") {
                        HStack(spacing: 8) {
                            if sure { pill("Keep", false) { sure = false } }
                            pill(sure ? "Yes, forget it" : "Forget this", sure) { if sure { forget(n.id) } else { sure = true } }
                        }.padding(.top, 4)
                    }
                }
            } else { said("\(brain.nodes.filter { "hub:" + $0.on == id }.count) things Comet knows here") }
        }
        .padding(16).frame(maxWidth: .infinity, alignment: .leading)
        .background {
            Color.clear
                .glassEffect(.regular.tint(.black.opacity(0.62)), in: cardShape)
                .overlay {
                    EllipticalGradient(colors: [tintCol.opacity(0.22), .clear], center: .topLeading, startRadiusFraction: 0, endRadiusFraction: 0.9)
                        .clipShape(cardShape)
                        .allowsHitTesting(false)
                }
        }
    }
    private func names(_ ids: [String]) -> String { ids.prefix(3).compactMap { i in brain.nodes.first { $0.id == i }?.say }.joined(separator: "\n") }
    private func said(_ t: String) -> some View { Text(t).font(.system(size: 13, weight: .medium, design: .rounded)).foregroundStyle(.white.opacity(0.9)).textSelection(.enabled).fixedSize(horizontal: false, vertical: true).frame(maxWidth: .infinity, alignment: .leading) }
    private func fact(_ k: String, _ v: String) -> some View {
        HStack(alignment: .firstTextBaseline, spacing: 8) {
            Text(k).font(.system(size: 13, weight: .medium, design: .rounded)).foregroundStyle(.white.opacity(0.6)).frame(width: 48, alignment: .leading)
            said(v)
        }
    }
    private func pill(_ t: String, _ solid: Bool, _ go: @escaping () -> Void) -> some View {
        Button(action: go) { Text(t).font(.system(size: 12, weight: .bold, design: .rounded)).foregroundStyle(solid ? .black : .white).padding(.horizontal, 16).frame(height: 32).background(Capsule().fill(solid ? .white : .white.opacity(0.14))).contentShape(Capsule()) }.buttonStyle(.plain)
    }
    private func forget(_ id: String) {
        let p = Process(); p.executableURL = URL(fileURLWithPath: repoRootPath + "/tools/skydive/comet/comet"); p.arguments = ["send", "forget=" + id]
        try? p.run(); withAnimation(.easeOut(duration: 0.2)) { picked = nil }
    }

    // MARK: the same things as a list
    var list: some View {
        ScrollViewReader { to in
            ScrollView {
                LazyVStack(alignment: .leading, spacing: 0) {
                    ForEach(brain.hubs, id: \.name) { h in
                        Button { pick("hub:" + h.name) } label: {
                            HStack { Text(h.name).font(.system(size: 13, weight: .bold, design: .rounded)).foregroundStyle(.white); Spacer(); Text("\(h.nodes.count)").font(.system(size: 12, weight: .medium, design: .rounded)).monospacedDigit().foregroundStyle(.white.opacity(0.6)) }
                                .padding(.horizontal, 12).frame(height: 32).contentShape(Rectangle())
                        }.buttonStyle(.plain).padding(.top, h.name == brain.hubs.first?.name ? 0 : 16).id("hub:" + h.name)
                        ForEach(h.nodes) { n in row(n).id(n.id) }
                    }
                }
            }
            .onChange(of: picked) { _, id in if let id { withAnimation(.easeOut(duration: 0.25)) { to.scrollTo(id, anchor: id.hasPrefix("hub:") ? .top : .center) } } }
        }
    }
    private func pick(_ id: String) { withAnimation(.easeOut(duration: 0.2)) { picked = picked == id ? nil : id } }
    private func row(_ n: Brain.Node) -> some View {
        Button { pick(n.id) } label: {
            HStack(alignment: .firstTextBaseline, spacing: 12) {
                Circle().fill(Self.tint(n.kind).opacity(Self.alpha(n))).frame(width: 8, height: 8).alignmentGuide(.firstTextBaseline) { $0[.bottom] + 1 }
                VStack(alignment: .leading, spacing: 2) {
                    Text(n.say).font(.system(size: 13, weight: n.kind == "note" ? .medium : .semibold, design: .rounded)).foregroundStyle(.white.opacity(n.kind == "note" ? 0.8 : 1)).lineLimit(n.kind == "note" ? 2 : 1)
                    if !n.means.isEmpty { Text(n.means).font(.system(size: 12, weight: .medium, design: .rounded)).foregroundStyle(.white.opacity(0.6)).lineLimit(1) }
                }
                Spacer(minLength: 0)
            }
            .padding(.horizontal, 12).padding(.vertical, 8)
            .background(RoundedRectangle(cornerRadius: 8, style: .continuous).fill(.white.opacity(picked == n.id ? 0.16 : over == n.id ? 0.08 : 0)))
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .onHover { over = $0 ? n.id : (over == n.id ? nil : over) }
    }
}

// Where the watch, the phone and this Mac are. The first two send it sealed over the relay; only the last place of each is kept
// (where.json, private), and Comet plans directions from it (comet/nav.swift).
final class Where: NSObject, ObservableObject, CLLocationManagerDelegate {
    static let shared = Where()
    struct Spot: Codable, Equatable {
        var lat: Double, lon: Double, acc: Double, at: Double
        var spd: Double?, hdg: Double?, trip: String?, left: Double?, secs: Double?, turn: String?, turnM: Double?, icon: String?
        var c: CLLocationCoordinate2D { .init(latitude: lat, longitude: lon) }
        var age: Double { Date().timeIntervalSince1970 - at / 1000 }
    }
    struct Way: Equatable { var id: String, name: String, by: String, dist: Double, secs: Double, line: [CLLocationCoordinate2D]
        static func == (a: Way, b: Way) -> Bool { a.id == b.id && a.dist == b.dist && a.line.count == b.line.count }
    }
    struct SavedPlace: Codable, Equatable, Identifiable {
        var id: String, name: String, sub: String = "", lat: Double, lon: Double, url: String = "", icon: String = "mappin"
        var c: CLLocationCoordinate2D { .init(latitude: lat, longitude: lon) }
        var symbol: String {
            switch icon {
            case "house": return "house.fill"
            case "building": return "building.2.fill"
            case "bag": return "bag.fill"
            case "fork": return "fork.knife"
            case "heart": return "heart.fill"
            default: return "mappin.circle.fill"
            }
        }
        enum CodingKeys: String, CodingKey { case id, name, sub, lat, lon, url, icon }
        init(from d: Decoder) throws {
            let c = try d.container(keyedBy: CodingKeys.self)
            id = try c.decode(String.self, forKey: .id)
            name = try c.decode(String.self, forKey: .name)
            sub = (try? c.decode(String.self, forKey: .sub)) ?? ""
            lat = try c.decode(Double.self, forKey: .lat)
            lon = try c.decode(Double.self, forKey: .lon)
            url = (try? c.decode(String.self, forKey: .url)) ?? ""
            icon = (try? c.decode(String.self, forKey: .icon)) ?? "mappin"
        }
    }
    private struct PlacesBook: Decodable { var items: [SavedPlace] }
    @Published var spots: [String: Spot] = [:]
    @Published var names: [String: String] = [:]
    @Published var way: Way?
    @Published var savedPlaces: [SavedPlace] = []
    @Published var denied = false
    private static let dir = NSHomeDirectory() + "/Library/Application Support/Comet"
    private let gps = CLLocationManager()
    private var named: [String: (CLLocation, Date)] = [:], beat: Timer?, wayAt: Date?, placesAt: Date?, paused = false
    var looking = false { didSet { if looking != oldValue { look() } } }   // the Map page is open

    func setPaused(_ p: Bool) {
        guard p != paused else { return }
        paused = p
        if p && !looking {
            beat?.invalidate(); beat = nil
        } else if !p && beat == nil {
            let t = Timer.scheduledTimer(withTimeInterval: looking ? 20 : 300, repeats: true) { [weak self] _ in self?.gps.requestLocation() }
            t.tolerance = looking ? 4 : 60
            beat = t
        }
    }
    func start() {
        spots = FileManager.default.contents(atPath: Self.dir + "/where.json").flatMap { try? JSONDecoder().decode([String: Spot].self, from: $0) } ?? [:]
        readPlaces()
        gps.delegate = self; gps.desiredAccuracy = kCLLocationAccuracyBest
        if gps.authorizationStatus == .notDetermined { gps.requestWhenInUseAuthorization() }
        look()
    }
    // a Mac hardly moves: once in five minutes is enough, more often while he is looking
    private func look() {
        beat?.invalidate(); beat = nil
        if paused && !looking { return }
        gps.requestLocation(); readWay(); readPlaces()
        let t = Timer.scheduledTimer(withTimeInterval: looking ? 20 : 300, repeats: true) { [weak self] _ in self?.gps.requestLocation() }
        t.tolerance = looking ? 4 : 60
        beat = t
        if looking { for (k, s) in spots { name(k, s) } }
    }
    func locationManagerDidChangeAuthorization(_ m: CLLocationManager) { denied = [.denied, .restricted].contains(m.authorizationStatus); if !denied, m.authorizationStatus != .notDetermined { m.requestLocation() } }
    func locationManager(_ m: CLLocationManager, didFailWithError e: Error) {}
    func locationManager(_ m: CLLocationManager, didUpdateLocations l: [CLLocation]) {
        guard let x = l.last, x.horizontalAccuracy >= 0 else { return }
        put("mac", Spot(lat: x.coordinate.latitude, lon: x.coordinate.longitude, acc: x.horizontalAccuracy, at: x.timestamp.timeIntervalSince1970 * 1000))
    }
    func got(_ d: [String: Any]) {
        guard let who = d["who"] as? String, ["watch", "phone"].contains(who), let j = try? JSONSerialization.data(withJSONObject: d), let s = try? JSONDecoder().decode(Spot.self, from: j),
              CLLocationCoordinate2DIsValid(s.c), s.acc >= 0, s.acc < 5000, s.at > spots[who]?.at ?? 0, s.age > -60 else { return }
        put(who, s)
    }
    private func put(_ who: String, _ s: Spot) {
        spots[who] = s
        if let d = try? JSONEncoder().encode(spots) { _ = FileManager.default.createFile(atPath: Self.dir + "/where.json", contents: d, attributes: [.posixPermissions: 0o600]) }
        if looking { name(who, s) }
    }
    // the street, asked again only after a real move
    private func name(_ who: String, _ s: Spot) {
        let l = CLLocation(latitude: s.lat, longitude: s.lon)
        if let (was, at) = named[who], was.distance(from: l) < 40 || Date().timeIntervalSince(at) < 20 { return }
        named[who] = (l, Date())
        CLGeocoder().reverseGeocodeLocation(l, preferredLocale: Locale(identifier: "en_US")) { [weak self] p, _ in
            guard let p = p?.first else { return }
            let road = p.thoroughfare ?? p.name ?? ""; self?.names[who] = [road, p.subLocality ?? p.locality ?? ""].filter { !$0.isEmpty }.joined(separator: ", ")
        }
    }
    func readWay() {   // the trip under way, from Comet
        let f = Self.dir + "/nav.json", at = (try? FileManager.default.attributesOfItem(atPath: f))?[.modificationDate] as? Date
        guard at != wayAt else { return }
        wayAt = at
        guard let d = FileManager.default.contents(atPath: f), let o = try? JSONSerialization.jsonObject(with: d) as? [String: Any], let t = o["trip"] as? [String: Any],
              let id = t["id"] as? String, let pts = t["pts"] as? [[Double]], Date().timeIntervalSince1970 - (t["made"] as? Double ?? 0) / 1000 < 6 * 3600 else { return way = nil }
        way = Way(id: id, name: t["name"] as? String ?? "", by: t["by"] as? String ?? "walk", dist: t["dist"] as? Double ?? 0, secs: t["secs"] as? Double ?? 0, line: pts.filter { $0.count == 2 }.map { .init(latitude: $0[0], longitude: $0[1]) })
    }
    func readPlaces() {   // saved places, from Comet (private places.json)
        let f = Self.dir + "/places.json", at = (try? FileManager.default.attributesOfItem(atPath: f))?[.modificationDate] as? Date
        guard at != placesAt else { return }
        placesAt = at
        guard let d = FileManager.default.contents(atPath: f), let b = try? JSONDecoder().decode(PlacesBook.self, from: d) else { return savedPlaces = [] }
        if b.items != savedPlaces { savedPlaces = b.items }
    }
    static func far(_ m: Double) -> String { m >= 9950 ? "\(Int((m / 1000).rounded())) km" : m >= 995 ? String(format: "%.1f km", m / 1000) : "\(max(10, Int((m / 10).rounded()) * 10)) m" }
    static func mins(_ s: Double) -> String { let m = max(1, Int((s / 60).rounded())); return m < 60 ? "\(m) min" : "\(m / 60) hr \(m % 60) min" }
    static func ago(_ s: Double) -> String { s < 45 ? "Now" : s < 5400 ? "\(max(1, Int(s / 60))) min ago" : s < 129_600 ? "\(Int((s / 3600).rounded())) hr ago" : "\(Int(s / 86400)) days ago" }
}

struct WhereMap: View {
    @ObservedObject private var place = Where.shared
    @State private var cam: MapCameraPosition = .automatic
    @State private var follow = ""      // "": all of them
    @State private var focusedPlace: String? = nil
    @State private var adding = false
    @State private var newName = ""
    @State private var newLink = ""
    @State private var saving = false
    @State private var confirmDel: String? = nil
    @State private var hovered: String? = nil
    @State private var routing: String? = nil
    @AppStorage("macNavBy") private var navBy = "auto"
    @State private var now = Date()
    private let tick = Timer.publish(every: 2, on: .main, in: .common).autoconnect()
    private static let kinds: [(id: String, name: String, icon: String, color: Color)] = [
        ("watch", "Watch", "applewatch", Color(red: 0.98, green: 0.74, blue: 0.02)), ("phone", "iPhone", "iphone", Color(red: 0.36, green: 0.78, blue: 0.47)), ("mac", "Mac", "macbook", Color(red: 0.44, green: 0.66, blue: 1))]
    private static let accent = Color(red: 0.44, green: 0.66, blue: 1)
    private static func pinTint(_ icon: String) -> Color {
        switch icon {
        case "house": return Color(red: 0.98, green: 0.74, blue: 0.02)
        case "building": return accent
        case "bag": return Color(red: 1, green: 0.49, blue: 0.42)
        case "fork": return Color(red: 0.36, green: 0.78, blue: 0.47)
        default: return .white
        }
    }
    private func look() {
        withAnimation(.easeInOut(duration: 0.8)) {
            if let pid = focusedPlace, let p = place.savedPlaces.first(where: { $0.id == pid }) {
                cam = .camera(MapCamera(centerCoordinate: p.c, distance: 900)); return
            }
            if let s = place.spots[follow] { cam = .camera(MapCamera(centerCoordinate: s.c, distance: place.way != nil && follow == "watch" ? 700 : 900)); return }
            let all = place.spots.values.map(\.c) + (place.way?.line ?? [])
            guard !all.isEmpty else { return cam = .automatic }
            var q = MKMapRect.null; for c in all { q = q.union(MKMapRect(origin: MKMapPoint(c), size: .init(width: 1, height: 1))) }
            let pad = max(2500, max(q.width, q.height) * 0.25); cam = .rect(q.insetBy(dx: -pad, dy: -pad))
        }
    }
    private func openInChrome(_ p: Where.SavedPlace) {
        let target = p.url.isEmpty ? "https://www.google.com/maps/search/?api=1&query=\(p.lat),\(p.lon)" : p.url
        let pr = Process(); pr.executableURL = URL(fileURLWithPath: "/usr/bin/open"); pr.arguments = ["-a", "Google Chrome", target]; try? pr.run()
    }
    private func sendToWatch(_ p: Where.SavedPlace) {
        routing = p.id
        CometPhone.tell(["phone": "goPlace", "id": p.id, "by": navBy == "auto" ? "" : navBy])
        DispatchQueue.main.asyncAfter(deadline: .now() + 2.5) { if routing == p.id { routing = nil } }
    }
    private func saveNew() {
        let n = newName.trimmingCharacters(in: .whitespacesAndNewlines), l = newLink.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !n.isEmpty else { return }
        saving = true
        CometPhone.tell(["phone": "savePlace", "name": n, "url": l])
        DispatchQueue.main.asyncAfter(deadline: .now() + 4) { saving = false }
    }
    private func tile(_ k: (id: String, name: String, icon: String, color: Color)) -> some View {
        let s = place.spots[k.id], on = follow == k.id && focusedPlace == nil
        let where_ = s == nil ? (k.id == "mac" ? (place.denied ? "Location is off for Island in System Settings" : "Finding it") : "Open Comet on it once") : place.names[k.id] ?? "Finding the street"
        let gap = k.id == "mac" ? nil : s.flatMap { s in place.spots["mac"].map { CLLocation(latitude: s.lat, longitude: s.lon).distance(from: CLLocation(latitude: $0.lat, longitude: $0.lon)) } }
        return Button { focusedPlace = nil; follow = on ? "" : k.id; look() } label: {
            VStack(alignment: .leading, spacing: 4) {
                HStack(spacing: 8) {
                    Image(systemName: k.icon).font(.system(size: 14, weight: .bold)).foregroundStyle(k.color).frame(width: 20, height: 18)
                    Text(k.name).font(.system(size: 13, weight: .bold, design: .rounded)).foregroundStyle(.white)
                    Spacer(minLength: 0)
                    if let s { Text(Where.ago(now.timeIntervalSince1970 - s.at / 1000)).font(.system(size: 12, weight: .semibold, design: .rounded)).foregroundStyle(.white.opacity(0.62)) }
                }
                Text(where_).font(.system(size: 12, weight: .medium, design: .rounded)).foregroundStyle(.white.opacity(0.88)).lineLimit(1)
                Text(s.map { "Within \(Int(max(1, $0.acc).rounded())) m" + (gap.map { $0 < 60 ? ", by this Mac" : ", \(Where.far($0)) from this Mac" } ?? "") } ?? " ").font(.system(size: 12, weight: .medium, design: .rounded)).foregroundStyle(.white.opacity(0.62)).lineLimit(1)
            }
            .padding(12).frame(maxWidth: .infinity, alignment: .leading)
            .background(RoundedRectangle(cornerRadius: 13, style: .continuous).fill(.white.opacity(on ? 0.18 : 0.08))).contentShape(Rectangle())
        }.buttonStyle(.plain).accessibilityAddTraits(on ? .isSelected : [])
    }
    private func modeChip(_ tag: String, _ text: String?, _ icon: String?, _ label: String) -> some View {
        let on = navBy == tag
        return Button { navBy = tag } label: {
            Group {
                if let icon { Image(systemName: icon).font(.system(size: 12, weight: .bold)) }
                else if let text { Text(text).font(.system(size: 11, weight: .bold, design: .rounded)) }
            }
            .foregroundStyle(on ? .black : .white.opacity(0.72))
            .frame(maxWidth: .infinity).frame(height: 26)
            .background(Capsule().fill(on ? Self.accent : .clear))
            .contentShape(Capsule())
        }.buttonStyle(.plain).accessibilityLabel(label)
    }
    private var anchorCoord: CLLocation? {
        (place.spots["watch"] ?? place.spots["phone"] ?? place.spots["mac"]).map { CLLocation(latitude: $0.lat, longitude: $0.lon) }
    }
    private func savedRow(_ p: Where.SavedPlace) -> some View {
        let tint = Self.pinTint(p.icon)
        let isFocused = focusedPlace == p.id, isHover = hovered == p.id
        let isActive = place.way?.name.caseInsensitiveCompare(p.name) == .orderedSame
        let isDel = confirmDel == p.id, isSending = routing == p.id
        let dist = anchorCoord.map { Where.far($0.distance(from: CLLocation(latitude: p.lat, longitude: p.lon))) }
        let meta = [dist, p.sub.isEmpty ? nil : p.sub].compactMap { $0 }.joined(separator: " · ")
        return HStack(spacing: 10) {
            Button {
                confirmDel = nil
                follow = ""
                focusedPlace = isFocused ? nil : p.id
                look()
            } label: {
                HStack(spacing: 10) {
                    Image(systemName: p.symbol).font(.system(size: 12, weight: .bold)).foregroundStyle(tint)
                        .frame(width: 28, height: 28).background(Circle().fill(tint.opacity(0.18)))
                    VStack(alignment: .leading, spacing: 2) {
                        Text(p.name).font(.system(size: 13, weight: .bold, design: .rounded)).foregroundStyle(.white).lineLimit(1)
                        if !meta.isEmpty {
                            Text(meta).font(.system(size: 11, weight: .medium, design: .rounded)).foregroundStyle(.white.opacity(0.6)).lineLimit(1)
                        }
                    }
                    Spacer(minLength: 0)
                }
                .contentShape(Rectangle())
            }.buttonStyle(.plain)
            if isDel {
                Button {
                    confirmDel = nil
                    CometPhone.tell(["phone": "delPlace", "id": p.id])
                } label: {
                    Text("Remove").font(.system(size: 11, weight: .bold, design: .rounded)).foregroundStyle(Color(red: 1, green: 0.66, blue: 0.63))
                        .padding(.horizontal, 10).frame(height: 26).background(Capsule().fill(Color(red: 1, green: 0.42, blue: 0.37).opacity(0.24)))
                }.buttonStyle(.plain)
            } else {
                if isHover || isFocused {
                    Button { openInChrome(p) } label: {
                        Image(systemName: "arrow.up.right.square").font(.system(size: 12, weight: .semibold)).foregroundStyle(.white.opacity(0.62))
                            .frame(width: 26, height: 26).contentShape(Rectangle())
                    }.buttonStyle(.plain).help("Open in Google Maps")
                    Button { confirmDel = p.id } label: {
                        Image(systemName: "trash").font(.system(size: 11, weight: .semibold)).foregroundStyle(.white.opacity(0.55))
                            .frame(width: 24, height: 26).contentShape(Rectangle())
                    }.buttonStyle(.plain).help("Remove saved map")
                }
                Button { sendToWatch(p) } label: {
                    HStack(spacing: 4) {
                        Image(systemName: isSending ? "ellipsis" : "arrow.triangle.turn.up.right.fill").font(.system(size: 10, weight: .bold))
                        Text(isActive ? "Active" : isSending ? "Sending" : "Go").font(.system(size: 11, weight: .bold, design: .rounded))
                    }
                    .foregroundStyle(isActive || isHover ? .black : Color(red: 0.68, green: 0.82, blue: 1))
                    .padding(.horizontal, 10).frame(height: 26)
                    .background(Capsule().fill(isActive || isHover ? Self.accent : Self.accent.opacity(0.2)))
                    .contentShape(Capsule())
                }.buttonStyle(.plain).help("Send directions to Watch")
            }
        }
        .padding(.horizontal, 10).padding(.vertical, 8)
        .background(RoundedRectangle(cornerRadius: 13, style: .continuous).fill(.white.opacity(isFocused ? 0.16 : isHover ? 0.10 : 0.05)))
        .onHover { on in
            hovered = on ? p.id : (hovered == p.id ? nil : hovered)
            if !on, confirmDel == p.id { confirmDel = nil }
        }
    }
    private var savedPanel: some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack(spacing: 8) {
                Text("Saved Maps").font(.system(size: 14, weight: .bold, design: .rounded)).foregroundStyle(.white)
                Text("\(place.savedPlaces.count)").font(.system(size: 11, weight: .bold, design: .rounded)).monospacedDigit()
                    .foregroundStyle(.white.opacity(0.65)).padding(.horizontal, 7).frame(height: 20).background(Capsule().fill(.white.opacity(0.1)))
                Spacer(minLength: 0)
                if focusedPlace != nil || !follow.isEmpty {
                    Button { focusedPlace = nil; follow = ""; look() } label: {
                        Text("All").font(.system(size: 11, weight: .bold, design: .rounded)).foregroundStyle(.white.opacity(0.78))
                            .padding(.horizontal, 9).frame(height: 24).background(Capsule().fill(.white.opacity(0.1))).contentShape(Capsule())
                    }.buttonStyle(.plain)
                }
                Button { withAnimation(.easeOut(duration: 0.18)) { adding.toggle(); if !adding { newName = ""; newLink = ""; saving = false } } } label: {
                    Image(systemName: adding ? "xmark" : "plus").font(.system(size: 11, weight: .bold)).foregroundStyle(.white)
                        .frame(width: 26, height: 26).background(Circle().fill(.white.opacity(adding ? 0.22 : 0.12))).contentShape(Circle())
                }.buttonStyle(.plain).accessibilityLabel(adding ? "Cancel adding place" : "Add saved map")
            }
            HStack(spacing: 2) {
                modeChip("auto", "Auto", nil, "Best way")
                modeChip("walk", nil, "figure.walk", "Walking")
                modeChip("moto", nil, "motorcycle.fill", "Motorcycle")
                modeChip("drive", nil, "car.fill", "Car")
            }
            .padding(3).background(Capsule().fill(.white.opacity(0.06)))
            if adding {
                VStack(alignment: .leading, spacing: 8) {
                    TextField("Place name", text: $newName)
                        .textFieldStyle(.plain).font(.system(size: 13, weight: .medium, design: .rounded)).foregroundStyle(.white)
                        .padding(.horizontal, 10).frame(height: 32).background(RoundedRectangle(cornerRadius: 10, style: .continuous).fill(.white.opacity(0.09)))
                    TextField("Google Maps link (or blank for here)", text: $newLink)
                        .textFieldStyle(.plain).font(.system(size: 12, weight: .medium, design: .rounded)).foregroundStyle(.white)
                        .padding(.horizontal, 10).frame(height: 32).background(RoundedRectangle(cornerRadius: 10, style: .continuous).fill(.white.opacity(0.09)))
                        .onSubmit { saveNew() }
                    HStack(spacing: 8) {
                        Button { saveNew() } label: {
                            Text(saving ? "Saving…" : "Save").font(.system(size: 12, weight: .bold, design: .rounded)).foregroundStyle(.black)
                                .frame(maxWidth: .infinity).frame(height: 30)
                                .background(Capsule().fill(Self.accent.opacity(newName.trimmingCharacters(in: .whitespaces).isEmpty || saving ? 0.45 : 1)))
                        }.buttonStyle(.plain).disabled(newName.trimmingCharacters(in: .whitespaces).isEmpty || saving)
                    }
                }
                .padding(10).background(RoundedRectangle(cornerRadius: 14, style: .continuous).fill(.white.opacity(0.06)))
                .transition(.opacity.combined(with: .move(edge: .top)))
            }
            ScrollView {
                LazyVStack(spacing: 6) {
                    if place.savedPlaces.isEmpty {
                        Text("No saved maps yet. Tap + and paste any Google Maps link.").font(.system(size: 12, weight: .medium, design: .rounded))
                            .foregroundStyle(.white.opacity(0.55)).frame(maxWidth: .infinity, alignment: .leading).padding(8)
                    }
                    ForEach(place.savedPlaces) { p in savedRow(p) }
                }
            }
            .scrollIndicators(.hidden)
        }
        .padding(14)
        .frame(width: 288)
        .background(RoundedRectangle(cornerRadius: 21, style: .continuous).fill(.white.opacity(0.06)))
    }
    // the same turn the watch shows
    @ViewBuilder private var turn: some View {
        if let w = place.way {
            let s = place.spots["watch"], live = s?.trip == w.id && (s?.age ?? 999) < 180
            HStack(spacing: 12) {
                Image(systemName: live ? s?.icon ?? "flag.fill" : w.by == "walk" ? "figure.walk" : w.by == "moto" ? "motorcycle.fill" : "car.fill").font(.system(size: 24, weight: .heavy)).frame(width: 32)
                VStack(alignment: .leading, spacing: 2) {
                    Text(live && s?.turn != nil ? "In \(Where.far(s?.turnM ?? 0)), \(s!.turn!.prefix(1).lowercased() + s!.turn!.dropFirst())" : w.name).font(.system(size: 15, weight: .bold, design: .rounded)).lineLimit(1)
                    Text("\(Where.mins(live ? s?.secs ?? w.secs : w.secs)) to \(w.name), \(Where.far(live ? s?.left ?? w.dist : w.dist))").font(.system(size: 12, weight: .medium, design: .rounded)).foregroundStyle(.white.opacity(0.7)).lineLimit(1)
                }
                Button { CometPhone.tell(["phone": "tripEnd", "id": w.id]) } label: {
                    Text("End").font(.system(size: 12, weight: .bold, design: .rounded)).foregroundStyle(Color(red: 1, green: 0.66, blue: 0.63)).padding(.horizontal, 14).frame(height: 32)
                        .background(Capsule().fill(Color(red: 1, green: 0.42, blue: 0.37).opacity(0.24))).contentShape(Capsule())
                }.buttonStyle(.plain)
            }
            .foregroundStyle(.white).padding(.horizontal, 16).padding(.vertical, 12)
            .background(RoundedRectangle(cornerRadius: 21, style: .continuous).fill(Color(white: 0.09).opacity(0.96))).padding(12)
        }
    }
    var body: some View {
        HStack(spacing: 12) {
            VStack(spacing: 8) {
                Map(position: $cam) {
                    if let w = place.way {
                        MapPolyline(coordinates: w.line).stroke(Self.accent, style: StrokeStyle(lineWidth: 6, lineCap: .round, lineJoin: .round))
                        if let e = w.line.last { Marker(w.name, systemImage: "flag.fill", coordinate: e).tint(Color(red: 0.92, green: 0.26, blue: 0.21)) }
                    }
                    ForEach(place.savedPlaces) { p in
                        let tint = Self.pinTint(p.icon), isSel = focusedPlace == p.id || hovered == p.id
                        Annotation("", coordinate: p.c, anchor: .bottom) {
                            Button { follow = ""; focusedPlace = focusedPlace == p.id ? nil : p.id; look() } label: {
                                VStack(spacing: 3) {
                                    Image(systemName: p.symbol).font(.system(size: isSel ? 13 : 11, weight: .bold))
                                        .foregroundStyle(isSel ? .black : tint)
                                        .frame(width: isSel ? 30 : 24, height: isSel ? 30 : 24)
                                        .background(Circle().fill(isSel ? tint : Color(white: 0.11).opacity(0.92)))
                                    if isSel {
                                        Text(p.name).font(.system(size: 11, weight: .bold, design: .rounded)).foregroundStyle(.white)
                                            .padding(.horizontal, 8).padding(.vertical, 3)
                                            .background(Capsule().fill(Color(white: 0.1).opacity(0.94)))
                                    }
                                }
                            }.buttonStyle(.plain)
                        }
                    }
                    ForEach(Self.kinds.reversed(), id: \.id) { k in
                        if let s = place.spots[k.id] {
                            MapCircle(center: s.c, radius: max(3, s.acc)).foregroundStyle(k.color.opacity(0.16))
                            Annotation("", coordinate: s.c) {
                                Image(systemName: k.icon).font(.system(size: 14, weight: .bold)).foregroundStyle(.black).frame(width: 32, height: 32)
                                    .background(Circle().fill(k.color)).opacity(now.timeIntervalSince1970 - s.at / 1000 > 1800 ? 0.6 : 1)
                                    .offset(x: k.id == "watch" ? -18 : k.id == "phone" ? 18 : 0, y: k.id == "mac" ? 16 : -16)   // side by side when they are together
                            }
                        }
                    }
                }
                .mapStyle(.standard(elevation: .flat, emphasis: .muted, pointsOfInterest: .excludingAll))
                .environment(\.colorScheme, .dark)
                .overlay(alignment: .topLeading) { turn }
                .clipShape(RoundedRectangle(cornerRadius: 21, style: .continuous))
                HStack(spacing: 8) { ForEach(Self.kinds, id: \.id) { tile($0) } }
            }
            savedPanel
        }
        .padding(.horizontal, 16).padding(.bottom, 16)
        .onAppear { place.looking = true; place.readPlaces(); look() }
        .onDisappear { place.looking = false }
        .onReceive(tick) { now = $0; place.readWay(); place.readPlaces() }
        .onChange(of: place.way) { if place.way != nil { focusedPlace = nil }; look() }
        .onChange(of: place.spots.count) { look() }
        .onChange(of: place.spots[follow]) { if !follow.isEmpty, focusedPlace == nil { look() } }
        .onChange(of: place.savedPlaces) {
            if saving { saving = false; adding = false; newName = ""; newLink = "" }
        }
    }
}

// Comet's history, drawn like any other chat in the canvas.
struct CometChat: View {
    @ObservedObject var model: Coding
    struct Turn: Decodable { let t: Double; let q: String; let a: String; let who: String }
    final class Store: ObservableObject { @Published var turns = CometChat.load() }
    func tab(_ name: String, _ learned: Bool, map: Bool = false) -> some View {
        let on = model.cometLearned == learned && model.cometMap == map
        return Button { model.cometLearned = learned; model.cometMap = map } label: {
            Text(name).font(.system(size: 12, weight: .bold, design: .rounded)).foregroundStyle(.white.opacity(on ? 1 : 0.6))
                .padding(.horizontal, 12).frame(height: 24)
                .background(Capsule().fill(.white.opacity(on ? 0.18 : 0))).contentShape(Capsule())
        }
        .buttonStyle(.plain)
    }
    @StateObject private var store = Store()
    private let tick = Timer.publish(every: 1, on: .main, in: .common).autoconnect()
    static func load() -> [Turn] {
        let file = NSHomeDirectory() + "/Library/Application Support/Comet/chat.jsonl"
        let lines = ((try? String(contentsOfFile: file, encoding: .utf8)) ?? "").split(separator: "\n").suffix(40)
        return lines.compactMap { try? JSONDecoder().decode(Turn.self, from: Data($0.utf8)) }
    }
    static func clock(_ t: Double) -> String { let f = DateFormatter(); f.dateFormat = "EEE h:mm a"; return f.string(from: Date(timeIntervalSince1970: t)) }
    var body: some View {
        VStack(spacing: 0) {
            HStack(spacing: 8) {
                Image(nsImage: CometArt.logo).resizable().scaledToFit().frame(width: 24, height: 24)
                Text("Comet").font(.system(size: 13, weight: .bold, design: .rounded)).foregroundStyle(.white)
                Spacer()
                tab("History", false)
                tab("Learned", true)
                tab("Map", false, map: true)
                Button { model.showCometLog = false } label: {
                    Image(systemName: "xmark").font(.system(size: 10, weight: .bold)).foregroundStyle(.white)
                        .frame(width: 24, height: 24).background(Circle().fill(.white.opacity(0.12))).contentShape(Circle())
                }
                .buttonStyle(.plain)
                .accessibilityLabel("Close Comet history")
            }
            .padding(16)
            if model.cometMap {
                WhereMap()
            } else if model.cometLearned {
                BrainMap()
            } else {
            ScrollView {
                VStack(alignment: .leading, spacing: 8) {
                    if store.turns.isEmpty {
                        Text("Nothing yet. Chats with Comet show up here.").font(term(12)).foregroundStyle(.white.opacity(0.6))
                    }
                    ForEach(Array(store.turns.enumerated()), id: \.offset) { _, turn in
                        Text("\(turn.who) · \(Self.clock(turn.t))").font(term(11)).foregroundStyle(.white.opacity(0.5))
                            .frame(maxWidth: .infinity).padding(.top, 8)
                        MessageView(message: Message(id: "q\(turn.t)", kind: .me, text: turn.q))
                        MessageView(message: Message(id: "a\(turn.t)", kind: .claude, text: turn.a))
                    }
                }
                .padding(.horizontal, 24).padding(.bottom, 24)
                .frame(maxWidth: 900).frame(maxWidth: .infinity)
            }
            .defaultScrollAnchor(.bottom)
            }
        }
        .onReceive(tick) { _ in let new = Self.load(); if new.count != store.turns.count || new.last?.t != store.turns.last?.t { store.turns = new } }
    }
}

struct BatteryLogSheet: View {
    @ObservedObject var model: Coding
    static func clock(_ t: Int) -> String { let f = DateFormatter(); f.dateFormat = "EEE h:mm a"; return f.string(from: Date(timeIntervalSince1970: TimeInterval(t))) }
    static func span(_ s: Int) -> String { "\(s / 3600)h \(s % 3600 / 60)m" }
    func label(_ t: String) -> some View {
        Text(t).font(.system(size: 11, weight: .bold, design: .rounded)).foregroundStyle(.white.opacity(0.5)).textCase(.uppercase)
    }
    func line(_ t: String, _ dim: Bool = false) -> some View {
        Text(t).font(.system(size: 12, weight: .medium, design: .rounded)).foregroundStyle(.white.opacity(dim ? 0.55 : 0.9)).fixedSize(horizontal: false, vertical: true)
    }
    var body: some View {
        let b = model.batLog
        ZStack {
            Color.black.opacity(0.45).contentShape(Rectangle()).onTapGesture { model.showBatLog = false }
            ScrollView {
                VStack(alignment: .leading, spacing: 16) {
                    HStack {
                        Text("Battery log").font(.system(size: 15, weight: .bold, design: .rounded)).foregroundStyle(.white)
                        Spacer()
                        TimelineView(.periodic(from: .now, by: 1.0)) { ctx in
                            let left = max(0, b.next - ctx.date.timeIntervalSince1970)
                            let frac = b.next == 0 ? 0 : min(1, max(0, 1 - left / b.every))
                            HStack(spacing: 6) {
                                ZStack {
                                    Circle().stroke(.white.opacity(0.18), lineWidth: 2.5)
                                    Circle().trim(from: 0, to: frac).stroke(claudeOrange, style: StrokeStyle(lineWidth: 2.5, lineCap: .round)).rotationEffect(.degrees(-90))
                                }.frame(width: 16, height: 16)
                                Text("\(Int(left.rounded(.up)))s").font(.system(size: 11, weight: .bold, design: .rounded)).foregroundStyle(.white.opacity(0.5)).monospacedDigit()
                            }
                        }
                        if let soc = model.temp?.soc {
                            let tc: Color = soc >= 80 ? Color(red: 1.0, green: 0.42, blue: 0.36) : soc >= 65 ? Color(red: 1.0, green: 0.76, blue: 0.28) : .white.opacity(0.85)
                            Text(String(format: "%.0f°C", soc)).font(.system(size: 13, weight: .bold, design: .rounded)).foregroundStyle(tc).monospacedDigit()
                        }
                        if let w = b.now { Text(String(format: "%@%.1f W", w < 0 ? "-" : "+", abs(w))).font(.system(size: 13, weight: .bold, design: .rounded)).foregroundStyle(w < 0 ? claudeOrange : .green) }
                    }
                    GeometryReader { g in
                        Path { p in
                            guard let first = b.series.first, let last = b.series.last, last.0 > first.0 else { return }
                            for (i, pt) in b.series.enumerated() {
                                let x = g.size.width * CGFloat(pt.0 - first.0) / CGFloat(last.0 - first.0)
                                let y = g.size.height * (1 - CGFloat(pt.1) / 100)
                                if i == 0 { p.move(to: CGPoint(x: x, y: y)) } else { p.addLine(to: CGPoint(x: x, y: y)) }
                            }
                        }.stroke(claudeOrange, style: StrokeStyle(lineWidth: 2, lineCap: .round, lineJoin: .round))
                    }.frame(height: 64)
                    label("Lid closed")
                    if b.sessions.isEmpty { line("No closed-lid sessions yet.", true) }
                    ForEach(Array(b.sessions.enumerated()), id: \.offset) { _, s in
                        HStack(alignment: .top, spacing: 12) {
                            VStack(alignment: .leading, spacing: 4) {
                                Text("\(s.p0)% → \(s.p1)% · \(Self.span(s.t1 - s.t0))")
                                    .font(.system(size: 13, weight: .bold, design: .rounded)).foregroundStyle(.white)
                                let detail = [s.busy.isEmpty ? nil : s.busy.joined(separator: ", "),
                                              s.hold.isEmpty ? nil : s.hold.joined(separator: ", ")].compactMap { $0 }.joined(separator: " · ")
                                if !detail.isEmpty {
                                    Text(detail).font(.system(size: 11, weight: .medium, design: .rounded)).foregroundStyle(.white.opacity(0.6))
                                }
                            }
                            Spacer(minLength: 0)
                            VStack(alignment: .trailing, spacing: 2) {
                                Text(String(format: "%.1f W", s.avgW)).font(.system(size: 13, weight: .bold, design: .rounded)).foregroundStyle(.white).monospacedDigit()
                                Text(Self.clock(s.t0)).font(.system(size: 11, weight: .medium, design: .rounded)).foregroundStyle(.white.opacity(0.55))
                            }
                        }
                        .padding(12)
                        .background(RoundedRectangle(cornerRadius: 13, style: .continuous).fill(.white.opacity(0.06)))
                    }
                    label("Changes")
                    VStack(spacing: 8) {
                        ForEach(Array(b.events.enumerated()), id: \.offset) { _, e in
                            let what = e.why.prefix(1).uppercased() + e.why.dropFirst()
                            let sub = Self.clock(e.t) + (e.top.isEmpty ? "" : " · \(e.top)")
                            HStack(spacing: 12) {
                                VStack(alignment: .leading, spacing: 2) {
                                    Text(what).font(.system(size: 13, weight: .bold, design: .rounded)).foregroundStyle(.white).lineLimit(1)
                                    Text(sub).font(.system(size: 11, weight: .medium, design: .rounded)).foregroundStyle(.white.opacity(0.55)).lineLimit(1)
                                }
                                Spacer(minLength: 0)
                                VStack(alignment: .trailing, spacing: 2) {
                                    Text("\(e.pct)%").font(.system(size: 13, weight: .bold, design: .rounded)).foregroundStyle(.white).monospacedDigit()
                                    if let w = e.w {
                                        Text(String(format: "%+.1f W", w))
                                            .font(.system(size: 11, weight: .bold, design: .rounded))
                                            .foregroundStyle(w > 0 ? claudeOrange : Color(red: 0.37, green: 0.83, blue: 0.54))
                                            .monospacedDigit()
                                    }
                                }
                            }
                            .padding(12)
                            .background(RoundedRectangle(cornerRadius: 13, style: .continuous).fill(.white.opacity(0.05)))
                        }
                    }
                }
                .padding(24).frame(maxWidth: .infinity, alignment: .leading)
            }
            .frame(width: 360).frame(maxHeight: 460)
            .background(RoundedRectangle(cornerRadius: 21, style: .continuous).fill(Color(white: 0.12)))
        }
    }
}

// The pairing card in the full-screen window: QR, then Allow, then on/off and remove.
struct PairSheet: View {
    @ObservedObject var model: Coding
    let pair: () -> Void
    let allow: (Bool) -> Void
    let power: () -> Void
    let forget: () -> Void

    func pill(_ label: String, _ filled: Bool, _ action: @escaping () -> Void) -> some View {
        Button(action: action) {
            Text(label).font(.system(size: 12, weight: .bold, design: .rounded))
                .foregroundStyle(filled ? .black : .white)
                .padding(.horizontal, 16).frame(height: 32)
                .background(Capsule().fill(filled ? claudeOrange : .white.opacity(0.14)))
        }.buttonStyle(.plain)
    }

    var body: some View {
        ZStack {
            Color.black.opacity(0.45).contentShape(Rectangle()).onTapGesture { model.showPair = false }
            VStack(spacing: 16) {
                Text("Phone remote").font(.system(size: 15, weight: .bold, design: .rounded)).foregroundStyle(.white)
                if model.remotePaired == false || model.remoteQR != nil && !model.remoteApproved && !model.remoteAsking {
                    if let qr = model.remoteQR {
                        Image(nsImage: qr).interpolation(.none).resizable().frame(width: 216, height: 216)
                            .padding(12).background(RoundedRectangle(cornerRadius: 13).fill(.white))
                        Text("Scan with your iPhone camera, open the link,\nthen tap Share → Add to Home Screen.")
                            .multilineTextAlignment(.center)
                            .font(.system(size: 12, weight: .medium, design: .rounded)).foregroundStyle(.white.opacity(0.7))
                    } else {
                        Text("Chat with the island from your phone, at home or outside. Locked end to end.")
                            .multilineTextAlignment(.center).frame(width: 280)
                            .font(.system(size: 12, weight: .medium, design: .rounded)).foregroundStyle(.white.opacity(0.7))
                        pill("Pair a phone", true, pair)
                    }
                } else if model.remoteAsking {
                    Text("A phone scanned the code. Let it in?")
                        .font(.system(size: 13, weight: .medium, design: .rounded)).foregroundStyle(.white)
                    HStack(spacing: 8) { pill("Deny", false) { allow(false) }; pill("Allow", true) { allow(true) } }
                } else {
                    Text(model.remoteOn ? "Your phone is connected. Remote is on." : "Remote is off. Your phone can't reach the island.")
                        .font(.system(size: 13, weight: .medium, design: .rounded)).foregroundStyle(.white)
                    HStack(spacing: 8) {
                        pill("Remove phone", false, forget)
                        pill(model.remoteOn ? "Turn off" : "Turn on", true, power)
                    }
                }
            }
            .padding(24)
            .background(RoundedRectangle(cornerRadius: 21, style: .continuous).fill(Color(white: 0.12)))
        }
    }
}

enum RemoteUI {
    static var pair: (() -> Void)?
    static var allow: ((Bool) -> Void)?
    static var power: (() -> Void)?
    static var forget: (() -> Void)?
}

// Notifications on the phone: standard Web Push sent straight from this Mac. The message is encrypted to the
// phone's own push key (RFC 8291), so Apple only carries scrambled bytes. The VAPID signing key stays in the Keychain.
enum WebPush {
    static func vapid() -> P256.Signing.PrivateKey {
        if let raw = Remote.keychain("vapid"), let key = try? P256.Signing.PrivateKey(rawRepresentation: raw) { return key }
        let key = P256.Signing.PrivateKey()
        Remote.keychain(set: key.rawRepresentation, "vapid")
        return key
    }
    static var publicKey: String { Remote.base(vapid().publicKey.x963Representation) }
    static var onSubscriptionDropped: (() -> Void)?
    static var subscription: [String: Any]? {
        get { UserDefaults.standard.data(forKey: "remotePush").flatMap { try? JSONSerialization.jsonObject(with: $0) as? [String: Any] } }
        set { UserDefaults.standard.set(newValue.flatMap { try? JSONSerialization.data(withJSONObject: $0) }, forKey: "remotePush") }
    }

    // Declarative Web Push (web_push 8030): iOS shows it and opens `navigate` on tap by itself. Home Screen
    // web apps skip notificationclick, so this is the only way a tap can open the right chat on the phone.
    // title/body/tag stay at the top level too for the service worker's own fallback.
    static let plainTags: Set<String> = ["battery", "hello", "limit-refresh"]
    static func declarative(title: String, body: String, tag: String) -> [String: Any] {
        var link = "https://chaelri.github.io/island-remote/"
        if !plainTags.contains(tag), let id = tag.addingPercentEncoding(withAllowedCharacters: .alphanumerics) { link += "?chat=\(id)" }
        return ["web_push": 8030, "title": title, "body": body, "tag": tag,
                "notification": ["title": title, "body": body, "tag": tag, "navigate": link, "icon": "https://chaelri.github.io/island-remote/icon.png"]]
    }
    static func send(title: String, body: String, tag: String) {
        guard let sub = subscription, let endpoint = sub["endpoint"] as? String, let url = URL(string: endpoint),
              let scheme = url.scheme, let host = url.host, scheme == "https",
              let keys = sub["keys"] as? [String: Any], let p256 = (keys["p256dh"] as? String).flatMap(Remote.unbase),
              let auth = (keys["auth"] as? String).flatMap(Remote.unbase),
              let phone = try? P256.KeyAgreement.PublicKey(x963Representation: p256),
              let payload = try? JSONSerialization.data(withJSONObject: declarative(title: title, body: body, tag: tag)) else { return }
        let mine = P256.KeyAgreement.PrivateKey()
        guard let shared = try? mine.sharedSecretFromKeyAgreement(with: phone) else { return }
        let ourKey = mine.publicKey.x963Representation
        let secret = SymmetricKey(data: shared.withUnsafeBytes { Data($0) })
        let ikm = HKDF<SHA256>.expand(pseudoRandomKey: HKDF<SHA256>.extract(inputKeyMaterial: secret, salt: auth),
                                      info: Data("WebPush: info".utf8) + Data([0]) + p256 + ourKey, outputByteCount: 32)
        var salt = [UInt8](repeating: 0, count: 16); _ = SecRandomCopyBytes(kSecRandomDefault, 16, &salt)
        let prk = HKDF<SHA256>.extract(inputKeyMaterial: ikm, salt: Data(salt))
        let cek = HKDF<SHA256>.expand(pseudoRandomKey: prk, info: Data("Content-Encoding: aes128gcm".utf8) + Data([0]), outputByteCount: 16)
        let nonce = HKDF<SHA256>.expand(pseudoRandomKey: prk, info: Data("Content-Encoding: nonce".utf8) + Data([0]), outputByteCount: 12)
        guard let n = try? AES.GCM.Nonce(data: nonce.withUnsafeBytes { Data($0) }),
              let sealed = try? AES.GCM.seal(payload + Data([2]), using: cek, nonce: n) else { return }
        var bodyData = Data(salt) + Data([0, 0, 0x10, 0, UInt8(ourKey.count)]) + ourKey
        bodyData += sealed.ciphertext + sealed.tag

        let header = Remote.base(Data(#"{"typ":"JWT","alg":"ES256"}"#.utf8))
        guard let claimsData = try? JSONSerialization.data(withJSONObject: ["aud": scheme + "://" + host,
                  "exp": Int(Date().timeIntervalSince1970) + 12 * 3600, "sub": Remote.page]) else { return }
        let unsigned = header + "." + Remote.base(claimsData)
        guard let signature = try? vapid().signature(for: Data(unsigned.utf8)) else { return }
        var r = URLRequest(url: url); r.httpMethod = "POST"; r.httpBody = bodyData; r.timeoutInterval = 20
        r.setValue("aes128gcm", forHTTPHeaderField: "Content-Encoding")
        r.setValue("application/octet-stream", forHTTPHeaderField: "Content-Type")
        r.setValue("3600", forHTTPHeaderField: "TTL")
        r.setValue("high", forHTTPHeaderField: "Urgency")
        r.setValue("vapid t=\(unsigned).\(Remote.base(signature.rawRepresentation)), k=\(publicKey)", forHTTPHeaderField: "Authorization")
        URLSession.shared.dataTask(with: r) { data, response, _ in
            let code = (response as? HTTPURLResponse)?.statusCode ?? 0
            let errBody = code >= 400 ? (data.flatMap { String(data: $0, encoding: .utf8) } ?? "") : ""
            pushLog("push \(code) [\(tag.prefix(8))] \(title)\(errBody.isEmpty ? "" : " :: " + errBody)")
            try? "\(Date()) push \(code)\(errBody.isEmpty ? "" : " " + errBody)\n".write(toFile: blingDir + "/remote-push.log", atomically: true, encoding: .utf8)
            let drop = code == 404 || code == 410 || code == 401 || code == 403
                || (code == 400 && (errBody.contains("VapidPkHashMismatch") || errBody.contains("BadJwtToken")))
            if drop {
                DispatchQueue.main.async {
                    if (subscription?["endpoint"] as? String) == endpoint {
                        subscription = nil
                        onSubscriptionDropped?()
                    }
                }
            }
        }.resume()
    }
}
