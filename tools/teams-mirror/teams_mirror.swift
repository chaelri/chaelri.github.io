import Foundation
import Vision
import AppKit
import CoreGraphics

struct OCRLine {
    let text: String
    // Normalized coordinates with origin at TOP-LEFT (0..1)
    let x: CGFloat
    let y: CGFloat
    let w: CGFloat
    let h: CGFloat
    var midX: CGFloat { x + w / 2 }
    var midY: CGFloat { y + h / 2 }
}

struct WindowBounds {
    let id: CGWindowID
    let x: CGFloat
    let y: CGFloat
    let w: CGFloat
    let h: CGFloat
}

struct ChatItem {
    let section: String
    let name: String
    let time: String
    let preview: String
    let normY: CGFloat
    let isRecent: Bool
}

let outputDir = "/tmp/teams-mirror"
let latestImagePath = "\(outputDir)/latest.png"
let latestSummaryPath = "\(outputDir)/latest.txt"

func runShell(_ command: String) -> (status: Int32, output: String) {
    let process = Process()
    process.executableURL = URL(fileURLWithPath: "/bin/zsh")
    process.arguments = ["-c", command]
    let pipe = Pipe()
    process.standardOutput = pipe
    process.standardError = pipe
    do {
        try process.run()
        process.waitUntilExit()
    } catch {
        return (-1, error.localizedDescription)
    }
    let data = pipe.fileHandleForReading.readDataToEndOfFile()
    let out = String(data: data, encoding: .utf8)?.trimmingCharacters(in: .whitespacesAndNewlines) ?? ""
    return (process.terminationStatus, out)
}

func runAppleScript(_ script: String) -> (status: Int32, output: String) {
    let process = Process()
    process.executableURL = URL(fileURLWithPath: "/usr/bin/osascript")
    process.arguments = ["-e", script]
    let pipe = Pipe()
    process.standardOutput = pipe
    process.standardError = pipe
    do {
        try process.run()
        process.waitUntilExit()
    } catch {
        return (-1, error.localizedDescription)
    }
    let data = pipe.fileHandleForReading.readDataToEndOfFile()
    let out = String(data: data, encoding: .utf8)?.trimmingCharacters(in: .whitespacesAndNewlines) ?? ""
    return (process.terminationStatus, out)
}

func activateMirroring() {
    _ = runShell(#"/usr/bin/open -a "iPhone Mirroring""#)
}

func launchMirroringInBackground() {
    _ = runShell(#"/usr/bin/open -g -a "iPhone Mirroring""#)
}

func hideMirroringAndRestore(previousApp: NSRunningApplication?) {
    if let mirrorApp = NSWorkspace.shared.runningApplications.first(where: {
        ($0.localizedName ?? "").lowercased() == "iphone mirroring"
    }) {
        mirrorApp.terminate()
        usleep(400_000)
        if !mirrorApp.isTerminated {
            mirrorApp.forceTerminate()
        }
    }
    if let prev = previousApp, prev.processIdentifier != ProcessInfo.processInfo.processIdentifier {
        prev.activate(options: [])
    }
}

func getWindowBounds() -> WindowBounds? {
    // Primary: CoreGraphics window list (no System Events / Automation permission required)
    if let info = CGWindowListCopyWindowInfo(.optionOnScreenOnly, kCGNullWindowID) as? [[String: Any]] {
        var candidates: [WindowBounds] = []
        for w in info {
            let owner = w[kCGWindowOwnerName as String] as? String ?? ""
            let layer = w[kCGWindowLayer as String] as? Int ?? -1
            let winID = w[kCGWindowNumber as String] as? CGWindowID ?? 0
            guard layer == 0, winID != 0, owner.lowercased() == "iphone mirroring",
                  let dict = w[kCGWindowBounds as String] as? [String: Any],
                  let x = dict["X"] as? CGFloat,
                  let y = dict["Y"] as? CGFloat,
                  let width = dict["Width"] as? CGFloat,
                  let height = dict["Height"] as? CGFloat,
                  width >= 200, height >= 300 else {
                continue
            }
            candidates.append(WindowBounds(id: winID, x: x, y: y, w: width, h: height))
        }
        if let biggest = candidates.max(by: { $0.w * $0.h < $1.w * $1.h }) {
            return biggest
        }
    }

    // Fallback: AppleScript System Events
    let script = #"tell application "System Events" to tell process "iPhone Mirroring" to get {position, size} of window 1"#
    let res = runAppleScript(script)
    guard res.status == 0 else { return nil }
    let nums = res.output
        .replacingOccurrences(of: "{", with: "")
        .replacingOccurrences(of: "}", with: "")
        .split(separator: ",")
        .compactMap { Double($0.trimmingCharacters(in: .whitespaces)) }
    guard nums.count == 4 else { return nil }
    return WindowBounds(id: 0, x: CGFloat(nums[0]), y: CGFloat(nums[1]), w: CGFloat(nums[2]), h: CGFloat(nums[3]))
}

func captureWindow(bounds: WindowBounds, to path: String) -> Bool {
    try? FileManager.default.createDirectory(atPath: outputDir, withIntermediateDirectories: true)
    // Region capture works reliably for iPhone Mirroring (window-ID capture `-l` returns solid black).
    let r = "\(Int(bounds.x)),\(Int(bounds.y)),\(Int(bounds.w)),\(Int(bounds.h))"
    let res = runShell("/usr/sbin/screencapture -x -R\(r) '\(path)'")
    return res.status == 0 && FileManager.default.fileExists(atPath: path)
}

func recognizeText(imagePath: String) -> [OCRLine] {
    guard let image = NSImage(contentsOfFile: imagePath),
          let cgImage = image.cgImage(forProposedRect: nil, context: nil, hints: nil) else {
        return []
    }
    var results: [OCRLine] = []
    let request = VNRecognizeTextRequest { req, _ in
        guard let obs = req.results as? [VNRecognizedTextObservation] else { return }
        for item in obs {
            guard let top = item.topCandidates(1).first else { continue }
            let box = item.boundingBox
            // Vision origin is bottom-left; convert to top-left
            let topY = 1.0 - (box.origin.y + box.size.height)
            results.append(OCRLine(
                text: top.string.trimmingCharacters(in: .whitespacesAndNewlines),
                x: box.origin.x,
                y: topY,
                w: box.size.width,
                h: box.size.height
            ))
        }
    }
    request.recognitionLevel = .accurate
    request.usesLanguageCorrection = true

    let handler = VNImageRequestHandler(cgImage: cgImage, options: [:])
    try? handler.perform([request])
    return results.sorted {
        if abs($0.y - $1.y) > 0.012 { return $0.y < $1.y }
        return $0.x < $1.x
    }
}

func clickInWindow(bounds: WindowBounds, normX: CGFloat, normY: CGFloat) {
    let pt = CGPoint(x: bounds.x + normX * bounds.w, y: bounds.y + normY * bounds.h)
    let source = CGEventSource(stateID: .hidSystemState)
    if let move = CGEvent(mouseEventSource: source, mouseType: .mouseMoved, mouseCursorPosition: pt, mouseButton: .left) {
        move.post(tap: .cghidEventTap)
    }
    usleep(80_000)
    if let down = CGEvent(mouseEventSource: source, mouseType: .leftMouseDown, mouseCursorPosition: pt, mouseButton: .left) {
        down.post(tap: .cghidEventTap)
    }
    usleep(80_000)
    if let up = CGEvent(mouseEventSource: source, mouseType: .leftMouseUp, mouseCursorPosition: pt, mouseButton: .left) {
        up.post(tap: .cghidEventTap)
    }
}

func swipeUpInWindow(bounds: WindowBounds, normX: CGFloat, fromY: CGFloat, toY: CGFloat) {
    let start = CGPoint(x: bounds.x + normX * bounds.w, y: bounds.y + fromY * bounds.h)
    let end = CGPoint(x: bounds.x + normX * bounds.w, y: bounds.y + toY * bounds.h)
    let source = CGEventSource(stateID: .hidSystemState)
    if let move = CGEvent(mouseEventSource: source, mouseType: .mouseMoved, mouseCursorPosition: start, mouseButton: .left) {
        move.post(tap: .cghidEventTap)
    }
    usleep(60_000)
    if let down = CGEvent(mouseEventSource: source, mouseType: .leftMouseDown, mouseCursorPosition: start, mouseButton: .left) {
        down.post(tap: .cghidEventTap)
    }
    let steps = 8
    for s in 1...steps {
        let t = CGFloat(s) / CGFloat(steps)
        let pt = CGPoint(x: start.x, y: start.y + (end.y - start.y) * t)
        if let drag = CGEvent(mouseEventSource: source, mouseType: .leftMouseDragged, mouseCursorPosition: pt, mouseButton: .left) {
            drag.post(tap: .cghidEventTap)
        }
        usleep(8_000)
    }
    if let up = CGEvent(mouseEventSource: source, mouseType: .leftMouseUp, mouseCursorPosition: end, mouseButton: .left) {
        up.post(tap: .cghidEventTap)
    }
}

func closeTeamsViaAppSwitcher(bounds: WindowBounds) {
    let script = """
    tell application "iPhone Mirroring" to activate
    delay 0.25
    tell application "System Events"
        tell process "iPhone Mirroring"
            click menu item "App Switcher" of menu "View" of menu bar 1
        end tell
    end tell
    """
    _ = runAppleScript(script)
    usleep(900_000)

    // Capture the App Switcher and locate the "Teams" label (clipped "Team" on the far right).
    // Since we only call this immediately after confirming isInTeams(lines), the rightmost card
    // at x = 0.84 is Teams even if OCR misses the faint label over a bright wallpaper.
    let switcherPath = "\(outputDir)/switcher.png"
    var cardX: CGFloat = 0.84
    var source = "fallback"
    if captureWindow(bounds: bounds, to: switcherPath) {
        let switcherLines = recognizeText(imagePath: switcherPath)
        if let teamsLabel = switcherLines.first(where: {
            $0.y >= 0.10 && $0.y <= 0.25 && $0.x > 0.55 && $0.text.lowercased().contains("team")
        }) {
            cardX = max(0.76, min(0.88, teamsLabel.x - 0.04))
            source = "ocr(\(teamsLabel.text)@\(String(format: "%.2f", teamsLabel.x)))"
        }
    }
    let logLine = "\(Date()) swipe Teams cardX=\(String(format: "%.2f", cardX)) source=\(source)\n"
    try? logLine.write(toFile: "\(outputDir)/switcher.log", atomically: true, encoding: .utf8)

    swipeUpInWindow(bounds: bounds, normX: cardX, fromY: 0.65, toY: 0.05)
    usleep(650_000)
}

func openTeamsViaSpotlight(bounds: WindowBounds) {
    let script = """
    tell application "iPhone Mirroring" to activate
    delay 0.3
    tell application "System Events"
        tell process "iPhone Mirroring"
            click menu item "Spotlight" of menu "View" of menu bar 1
        end tell
        delay 0.8
        keystroke "Teams"
        delay 0.7
        key code 36
    end tell
    """
    _ = runAppleScript(script)
    usleep(800_000)

    // If Spotlight is still open showing "Teams — Open", click directly on the top hit or icon.
    let spotPath = "\(outputDir)/spotlight.png"
    guard captureWindow(bounds: bounds, to: spotPath) else { return }
    let spotLines = recognizeText(imagePath: spotPath)
    let joined = spotLines.map { $0.text.lowercased() }.joined(separator: " ")
    if joined.contains("teams") && (joined.contains("open") || joined.contains("search in app")) {
        if let hit = spotLines.first(where: { $0.y < 0.20 && $0.text.lowercased().contains("teams") }) {
            clickInWindow(bounds: bounds, normX: hit.midX, normY: hit.midY)
        } else if let iconLabel = spotLines.first(where: { $0.y >= 0.20 && $0.y <= 0.45 && $0.text.lowercased() == "teams" }) {
            // Click slightly above the "Teams" label to tap its app icon
            clickInWindow(bounds: bounds, normX: iconLabel.midX, normY: max(0.18, iconLabel.y - 0.05))
        } else {
            clickInWindow(bounds: bounds, normX: 0.35, normY: 0.14)
        }
    }
}

func isConnectingScreen(_ lines: [OCRLine]) -> Bool {
    let joined = lines.map { $0.text.lowercased() }.joined(separator: " ")
    return joined.contains("connecting to") || joined.contains("connecting…")
}

func isTeamsLockScreen(_ lines: [OCRLine]) -> Bool {
    let joined = lines.map { $0.text.lowercased() }.joined(separator: " ")
    return joined.contains("enter pin")
        || joined.contains("enter your pin")
        || joined.contains("enter passcode")
        || joined.contains("unlock teams")
        || joined.contains("microsoft authenticator")
        || joined.contains("sign in to")
}

func isBlockedScreen(_ lines: [OCRLine]) -> String? {
    let joined = lines.map { $0.text.lowercased() }.joined(separator: " ")
    if joined.contains("iphone in use") {
        return "iPhone is currently in use. Lock it to resume iPhone Mirroring."
    }
    if joined.contains("unlock iphone") || joined.contains("enter passcode") {
        return "iPhone needs to be unlocked to continue."
    }
    if joined.contains("unable to connect") || joined.contains("connection failed") {
        return "iPhone Mirroring could not connect to your iPhone."
    }
    return nil
}

func tabBarItems(_ lines: [OCRLine]) -> [OCRLine] {
    lines.filter { $0.y > 0.88 }
}

func isInTeams(_ lines: [OCRLine]) -> Bool {
    let known: Set<String> = ["activity", "chat", "calendar", "calls", "files", "more", "teams"]
    let bottom = tabBarItems(lines)
    let matches = bottom.filter { known.contains($0.text.lowercased()) }
    return matches.count >= 2
}

func isOnChatTab(_ lines: [OCRLine]) -> Bool {
    let header = lines.filter { $0.y >= 0.08 && $0.y <= 0.18 && $0.x < 0.5 }
    return header.contains { $0.text.lowercased() == "chat" }
}

func findChatTab(_ lines: [OCRLine]) -> OCRLine? {
    tabBarItems(lines).first { $0.text.lowercased() == "chat" }
}

func looksLikeTimestamp(_ text: String) -> Bool {
    let t = text.trimmingCharacters(in: .whitespaces)
    let patterns = [
        #"^\d{1,2}:\d{2}\s*(AM|PM)?$"#,
        #"^(Yesterday|Today|Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday|Mon|Tue|Wed|Thu|Fri|Sat|Sun)$"#,
        #"^\d{1,2}/\d{1,2}(/\d{2,4})?$"#
    ]
    for p in patterns {
        if t.range(of: p, options: [.regularExpression, .caseInsensitive]) != nil {
            return true
        }
    }
    return false
}

func isSectionHeader(_ text: String) -> Bool {
    let clean = text.trimmingCharacters(in: CharacterSet.whitespaces.union(CharacterSet(charactersIn: "v^<>•….")))
    let sections: Set<String> = ["favorites", "chats", "unread", "muted", "pinned", "recent", "channels", "meeting chats"]
    return sections.contains(clean.lowercased())
}

func isBlockedDialogText(_ text: String) -> Bool {
    let lower = text.lowercased()
    return lower.contains("action not allowed")
        || lower.contains("doesn't allow screen")
        || lower.contains("does not allow screen")
        || lower.contains("screen capture")
        || lower.contains("organization doesn")
}

func isTodayTimestamp(_ time: String) -> Bool {
    let t = time.trimmingCharacters(in: .whitespaces)
    return t.range(of: #"^\d{1,2}:\d{2}\s*(AM|PM)?$"#, options: [.regularExpression, .caseInsensitive]) != nil
        || t.lowercased() == "today"
}

func parseChatSummary(_ lines: [OCRLine]) -> (items: [ChatItem], badges: [String]) {
    let body = lines.filter { line in
        if line.y < 0.22 || line.y > 0.89 { return false }
        // Stay strictly inside the iPhone screen bezel (exclude text bleeding behind the rounded edges)
        if line.x < 0.06 || line.x > 0.94 || (line.x + line.w) > 0.97 { return false }
        let t = line.text.trimmingCharacters(in: .whitespaces)
        if t.isEmpty || t == "..." || t == "…" || t == "v" { return false }
        if isBlockedDialogText(t) { return false }
        // Ignore floating compose button icon noise or single-char avatar initials
        if t.count <= 2 && line.x < 0.18 { return false }
        return true
    }

    var currentSection = "Chats"
    var items: [ChatItem] = []

    // Walk top-to-bottom; cluster lines by y to form logical rows
    var i = 0
    while i < body.count {
        let line = body[i]
        if isSectionHeader(line.text) {
            currentSection = line.text.trimmingCharacters(in: CharacterSet.whitespaces.union(CharacterSet(charactersIn: "v^<>•….")))
            i += 1
            continue
        }

        // Collect all lines on roughly the same Y band (name + timestamp)
        var sameBand: [OCRLine] = [line]
        var j = i + 1
        while j < body.count && abs(body[j].y - line.y) < 0.013 {
            sameBand.append(body[j])
            j += 1
        }
        sameBand.sort { $0.x < $1.x }

        // Separate timestamp (on the right) from name (left)
        var time = ""
        var nameParts: [String] = []
        for part in sameBand {
            if part.x > 0.65 && looksLikeTimestamp(part.text) {
                time = part.text
            } else if part.x >= 0.14 && !isSectionHeader(part.text) {
                nameParts.append(part.text)
            }
        }

        let name = nameParts.joined(separator: " ").trimmingCharacters(in: .whitespaces)
        if name.isEmpty {
            i = j
            continue
        }

        // Check next band for preview text (within ~0.045 below)
        var previewParts: [String] = []
        if j < body.count {
            let nextY = body[j].y
            let gap = nextY - line.y
            if gap > 0.012 && gap < 0.045 && !isSectionHeader(body[j].text) {
                // Make sure next band isn't another chat row with a timestamp on the right
                var nextBand: [OCRLine] = []
                var k = j
                while k < body.count && abs(body[k].y - nextY) < 0.013 {
                    nextBand.append(body[k])
                    k += 1
                }
                let nextHasTime = nextBand.contains { $0.x > 0.65 && looksLikeTimestamp($0.text) }
                if !nextHasTime {
                    previewParts = nextBand
                        .filter { $0.x >= 0.14 }
                        .sorted { $0.x < $1.x }
                        .map { $0.text }
                    j = k
                }
            }
        }

        // Only keep rows that look like real chat entries (have a timestamp or a preview)
        var cleanName = name
        var cleanPreview = previewParts.joined(separator: " ").trimmingCharacters(in: .whitespaces)
        // If OCR merged a "You: ..." / "Alex: ..." preview onto the same line as the title, split it back out.
        if cleanPreview.isEmpty, let range = cleanName.range(of: #"\s+(You|[A-Z][a-z]+):\s+"#, options: .regularExpression) {
            cleanPreview = String(cleanName[range.lowerBound...]).trimmingCharacters(in: .whitespaces)
            cleanName = String(cleanName[..<range.lowerBound]).trimmingCharacters(in: .whitespaces)
        }
        // Ignore noisy stray dot/punctuation fragments (e.g. "•••" menu icon or "C.")
        let alnumCount = cleanName.filter { $0.isLetter || $0.isNumber }.count
        if alnumCount < 2 || (cleanName.count <= 2 && cleanName.hasSuffix(".")) {
            i = j
            continue
        }
        if !time.isEmpty || !cleanPreview.isEmpty {
            let isFav = currentSection.lowercased() == "favorites" || cleanName.lowercased().contains("(you)")
            let recent = !isFav && isTodayTimestamp(time)
            items.append(ChatItem(section: currentSection, name: cleanName, time: time, preview: cleanPreview, normY: line.y, isRecent: recent))
        }
        i = j
    }

    // Check badges in bottom bar (single/double digit numbers positioned near a tab label)
    var badges: [String] = []
    let bottom = tabBarItems(lines)
    let tabNames = bottom.filter { ["activity", "chat", "calendar", "calls", "files", "more"].contains($0.text.lowercased()) }
    let nums = bottom.filter { $0.text.range(of: #"^\d{1,3}\+?$"#, options: .regularExpression) != nil }
    for num in nums {
        if let nearest = tabNames.min(by: { abs($0.midX - num.midX) < abs($1.midX - num.midX) }),
           abs(nearest.midX - num.midX) < 0.12 {
            badges.append("\(num.text) badge on \(nearest.text)")
        }
    }

    return (items, badges)
}

func formatSummary(items: [ChatItem], badges: [String], note: String) -> String {
    var out: [String] = []
    out.append(note)
    out.append("")
    if items.isEmpty {
        out.append("No chat rows detected on screen.")
    } else {
        out.append("Top visible items on the Chat tab:")
        var lastSection = ""
        for item in items {
            let prefix: String
            if item.section != lastSection && item.section.lowercased() == "favorites" {
                prefix = "**\(item.section):** "
            } else {
                prefix = ""
            }
            lastSection = item.section
            let timePart = item.time.isEmpty ? "" : " — \(item.time)"
            let previewPart = item.preview.isEmpty ? "" : " (`\(item.preview)`)"
            out.append("- \(prefix)**\(item.name)**\(timePart)\(previewPart)")
        }
    }
    if !badges.isEmpty {
        out.append("")
        out.append("Badges: " + badges.joined(separator: ", ") + ".")
    }
    return out.joined(separator: "\n")
}

func copyToClipboard(_ text: String) {
    let pb = NSPasteboard.general
    pb.clearContents()
    pb.setString(text, forType: .string)
}

// MARK: - Main

let args = CommandLine.arguments
let copyEnabled = !args.contains("--no-copy")
let notifyEnabled = args.contains("--notify")
let dumpOCR = args.contains("--dump-ocr")

if let idx = args.firstIndex(of: "--dry-run-image"), idx + 1 < args.count {
    let imgPath = args[idx + 1]
    let lines = recognizeText(imagePath: imgPath)
    if dumpOCR {
        for l in lines {
            print(String(format: "[%.3f, %.3f, %.3f, %.3f] %@", l.x, l.y, l.w, l.h, l.text))
        }
    }
    let parsed = parseChatSummary(lines)
    let note = isInTeams(lines)
        ? (isOnChatTab(lines) ? "iPhone Mirroring is open on Microsoft Teams → Chat." : "iPhone Mirroring is open on Microsoft Teams (not on Chat tab).")
        : "Screen does not appear to be Microsoft Teams."
    print(formatSummary(items: parsed.items, badges: parsed.badges, note: note))
    exit(0)
}

let previousApp = NSWorkspace.shared.frontmostApplication
activateMirroring()

var bounds: WindowBounds? = nil
for _ in 0..<15 {
    usleep(300_000)
    if let b = getWindowBounds() {
        bounds = b
        break
    }
}

guard let winBounds = bounds else {
    hideMirroringAndRestore(previousApp: previousApp)
    fputs("Error: Could not find iPhone Mirroring window.\n", stderr)
    exit(1)
}

var lines: [OCRLine] = []
var connected = false
for _ in 0..<20 {
    guard captureWindow(bounds: winBounds, to: latestImagePath) else {
        fputs("Error: Failed to capture iPhone Mirroring window.\n", stderr)
        exit(1)
    }
    lines = recognizeText(imagePath: latestImagePath)
    if let blocked = isBlockedScreen(lines) {
        fputs("Blocked: \(blocked)\n", stderr)
        exit(2)
    }
    if !isConnectingScreen(lines) && !lines.isEmpty {
        connected = true
        break
    }
    sleep(1)
}

guard connected else {
    fputs("Error: Timed out waiting for iPhone Mirroring to connect.\n", stderr)
    exit(1)
}

var note = ""
var leaveMirroringOpen = false
if isInTeams(lines) {
    if isOnChatTab(lines) {
        note = "iPhone Mirroring is active and already open on **Microsoft Teams → Chat**."
    } else if let chatTab = findChatTab(lines) {
        usleep(200_000)
        clickInWindow(bounds: winBounds, normX: chatTab.midX, normY: chatTab.midY)
        usleep(900_000)
        _ = captureWindow(bounds: winBounds, to: latestImagePath)
        lines = recognizeText(imagePath: latestImagePath)
        note = "Opened **Microsoft Teams → Chat** on iPhone Mirroring."
    } else {
        note = "iPhone Mirroring is in Microsoft Teams, but the Chat tab was not found."
    }
} else {
    openTeamsViaSpotlight(bounds: winBounds)
    // Poll up to 10s for Teams to finish launching (or stop if it asks for a PIN/login).
    var reachedTeams = false
    for _ in 0..<10 {
        sleep(1)
        _ = captureWindow(bounds: winBounds, to: latestImagePath)
        lines = recognizeText(imagePath: latestImagePath)
        if isTeamsLockScreen(lines) {
            leaveMirroringOpen = true
            break
        }
        if isInTeams(lines) {
            reachedTeams = true
            break
        }
    }
    if leaveMirroringOpen {
        let jsonPath = "\(outputDir)/error.json"
        let payload: [String: Any] = [
            "title": "Teams Locked",
            "subtitle": "Enter your PIN in iPhone Mirroring, then run again.",
            "error": true,
            "items": []
        ]
        if let data = try? JSONSerialization.data(withJSONObject: payload, options: []) {
            try? data.write(to: URL(fileURLWithPath: jsonPath))
            let islandBin = NSHomeDirectory() + "/Applications/Island.app/Contents/MacOS/island"
            if FileManager.default.isExecutableFile(atPath: islandBin) {
                let proc = Process()
                proc.executableURL = URL(fileURLWithPath: islandBin)
                proc.arguments = ["teams", jsonPath]
                proc.standardOutput = FileHandle.nullDevice
                proc.standardError = FileHandle.nullDevice
                try? proc.run()
            }
        }
        fputs("Blocked: Teams is locked. Enter your PIN in iPhone Mirroring.\n", stderr)
        exit(0)
    }
    if reachedTeams && !isOnChatTab(lines), let chatTab = findChatTab(lines) {
        clickInWindow(bounds: winBounds, normX: chatTab.midX, normY: chatTab.midY)
        usleep(900_000)
        _ = captureWindow(bounds: winBounds, to: latestImagePath)
        lines = recognizeText(imagePath: latestImagePath)
    }
    if reachedTeams && isOnChatTab(lines) {
        note = "Opened **Microsoft Teams → Chat** via iPhone Mirroring Spotlight."
    } else if reachedTeams {
        note = "Opened Microsoft Teams, but the Chat tab was not active."
    } else {
        leaveMirroringOpen = true
        fputs("Error: Teams did not finish opening. Leaving iPhone Mirroring open.\n", stderr)
        exit(1)
    }
}

// Close Teams via the iPhone App Switcher and quit Mirroring only after a valid Teams capture.
if !leaveMirroringOpen && isInTeams(lines) {
    closeTeamsViaAppSwitcher(bounds: winBounds)
    hideMirroringAndRestore(previousApp: previousApp)
}

let parsed = parseChatSummary(lines)
let summary = formatSummary(items: parsed.items, badges: parsed.badges, note: note)

try? FileManager.default.createDirectory(atPath: outputDir, withIntermediateDirectories: true)
try? summary.write(toFile: latestSummaryPath, atomically: true, encoding: .utf8)

if copyEnabled {
    copyToClipboard(summary)
}

func cropAvatars(from imagePath: String, items: [ChatItem], dir: String) -> [String] {
    guard let image = NSImage(contentsOfFile: imagePath),
          let cgImage = image.cgImage(forProposedRect: nil, context: nil, hints: nil) else {
        return items.map { _ in "" }
    }
    let imgW = CGFloat(cgImage.width)
    let imgH = CGFloat(cgImage.height)
    let side = imgW * 0.118
    let cropX = max(0, imgW * 0.052)

    var paths: [String] = []
    for (idx, item) in items.enumerated() {
        let centerY = (item.normY + 0.017) * imgH
        let cropY = max(0, min(imgH - side, centerY - side / 2))
        let rect = CGRect(x: cropX, y: cropY, width: side, height: side).integral
        let outPath = "\(dir)/avatar-\(idx).png"
        if let cropped = cgImage.cropping(to: rect) {
            let rep = NSBitmapImageRep(cgImage: cropped)
            if let png = rep.representation(using: .png, properties: [:]) {
                try? png.write(to: URL(fileURLWithPath: outPath))
                paths.append(outPath)
                continue
            }
        }
        paths.append("")
    }
    return paths
}

if notifyEnabled {
    let avatarPaths = cropAvatars(from: latestImagePath, items: parsed.items, dir: outputDir)
    let jsonPath = "\(outputDir)/latest.json"
    let jsonItems: [[String: Any]] = parsed.items.enumerated().map { idx, item in
        [
            "section": item.section,
            "name": item.name,
            "time": item.time,
            "preview": item.preview,
            "isRecent": item.isRecent,
            "avatarPath": avatarPaths[idx]
        ]
    }
    let payload: [String: Any] = [
        "title": "Teams Chat",
        "subtitle": parsed.items.isEmpty ? "No chats detected" : "Copied to clipboard",
        "error": false,
        "items": jsonItems
    ]
    if let jsonData = try? JSONSerialization.data(withJSONObject: payload, options: []) {
        try? jsonData.write(to: URL(fileURLWithPath: jsonPath))
        let islandBin = NSHomeDirectory() + "/Applications/Island.app/Contents/MacOS/island"
        if FileManager.default.isExecutableFile(atPath: islandBin) {
            let proc = Process()
            proc.executableURL = URL(fileURLWithPath: islandBin)
            proc.arguments = ["teams", jsonPath]
            proc.standardOutput = FileHandle.nullDevice
            proc.standardError = FileHandle.nullDevice
            try? proc.run()
        }
    }
}

print(summary)
