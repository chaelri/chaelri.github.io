// The work window: what Comet is doing right now, opened on screen and closed again, step by step.
// It is drawn from the agent's own tool calls and their real results. It never slows the agent down and never takes the mouse or keyboard.
import AppKit
import SwiftUI
import WebKit

// MARK: what must not be shown
enum Hush {
    static func file(_ p: String) -> Bool {
        let n = (p as NSString).lastPathComponent
        if n.range(of: #"\.(css|html?|swift|jsx?|tsx?|py|md|sh|cls)$"#, options: [.regularExpression, .caseInsensitive]) != nil { return false }
        return n.range(of: #"^\.env|cred|secret|token|passw|service.?account|\.(pem|key|p12|p8|keychain.*)$|^id_(rsa|ed25519)|^\.netrc|^\.npmrc"#, options: [.regularExpression, .caseInsensitive]) != nil
    }
    private static let shapes: [(String, String)] = [
        (#"(?i)((?:password|passwd|passcode|api[_-]?key|secret|token|authorization|bearer)[a-z_]*["'`]?\s*[:=]?\s*["'`]?)(?=[^\s"'`]*[0-9@#$%^&*!_-])[^\s"'`,;)]{8,}"#, "$1••••••"),
        (#"AIza[\w-]{20,}|sk-[\w-]{16,}|gh[pousr]_\w{20,}|xox\w-[\w-]{10,}|eyJ[\w-]{10,}\.[\w.-]+|ya29\.[\w.-]+"#, "••••••"),
    ]
    static func text(_ s: String) -> String { shapes.reduce(s) { $0.replacingOccurrences(of: $1.0, with: $1.1, options: .regularExpression) } }
}

// MARK: from a tool call to something to look at
enum Look { case none, realScreen, scene([String: Any]) }

enum Scene {
    static func real(_ p: String, _ cwd: String = NSHomeDirectory()) -> String {
        var q = p.replacingOccurrences(of: "$HOME", with: NSHomeDirectory())
        if q.hasPrefix("~") { q = (q as NSString).expandingTildeInPath }
        if !q.hasPrefix("/") { q = cwd + "/" + q }
        return (q as NSString).standardizingPath
    }
    static func isDir(_ p: String) -> Bool { var d: ObjCBool = false; return FileManager.default.fileExists(atPath: p, isDirectory: &d) && d.boolValue }
    static func isFile(_ p: String) -> Bool { var d: ObjCBool = false; return FileManager.default.fileExists(atPath: p, isDirectory: &d) && !d.boolValue }
    static func short(_ p: String) -> String { p.hasPrefix(NSHomeDirectory()) ? "~" + p.dropFirst(NSHomeDirectory().count) : p }

    // the Mac's own icons, one per kind of file
    private static var icons: [String: String] = [:]
    static func icon(_ p: String) -> String {
        let dir = isDir(p), k = dir && !p.hasSuffix(".app") ? "/" : (p as NSString).pathExtension.lowercased()
        if let i = icons[k], !p.hasSuffix(".app") { return i }
        let img = NSWorkspace.shared.icon(forFile: p), rep = NSBitmapImageRep(bitmapDataPlanes: nil, pixelsWide: 96, pixelsHigh: 96, bitsPerSample: 8, samplesPerPixel: 4, hasAlpha: true, isPlanar: false, colorSpaceName: .deviceRGB, bytesPerRow: 0, bitsPerPixel: 0)!
        NSGraphicsContext.saveGraphicsState(); NSGraphicsContext.current = NSGraphicsContext(bitmapImageRep: rep)
        img.draw(in: NSRect(x: 0, y: 0, width: 96, height: 96)); NSGraphicsContext.restoreGraphicsState()
        let s = "data:image/png;base64," + (rep.representation(using: .png, properties: [:])?.base64EncodedString() ?? "")
        icons[k] = s; return s
    }
    static func clip(_ l: String) -> String { l.count > 220 ? String(l.prefix(220)) + "…" : l }
    static func lines(_ s: String) -> [String] { Hush.text(s).replacingOccurrences(of: "\r", with: "").components(separatedBy: "\n").map(clip) }
    static func text(_ p: String) -> String? {
        guard let n = (try? FileManager.default.attributesOfItem(atPath: p))?[.size] as? Int, n < 3_000_000 else { return nil }
        return try? String(contentsOfFile: p, encoding: .utf8)
    }
    private static func head(_ k: String, _ p: String) -> [String: Any] { ["k": k, "path": p, "title": (p as NSString).lastPathComponent, "sub": short((p as NSString).deletingLastPathComponent), "icon": icon(p)] }

    static func folder(_ dir: String, query: String?) -> [String: Any] {
        var s = head("folder", dir)
        let fm = FileManager.default, all = ((try? fm.contentsOfDirectory(atPath: dir)) ?? []).filter { !$0.hasPrefix(".") }
        let sorted = all.map { ($0, isDir(dir + "/" + $0)) }.sorted { $0.1 != $1.1 ? $0.1 : $0.0.localizedStandardCompare($1.0) == .orderedAscending }.prefix(240)
        var used: [String: String] = [:]
        s["items"] = sorted.map { n, d -> [String: Any] in let k = d ? "/" : (n as NSString).pathExtension.lowercased(); if used[k] == nil { used[k] = icon(dir + "/" + n) }; return ["n": n, "i": k] }
        s["icons"] = used
        if let q = query, !q.isEmpty {   // the words he would search for, not the pattern
            let w = q.components(separatedBy: "|").map { $0.replacingOccurrences(of: "<[^>]*>", with: "", options: .regularExpression).replacingOccurrences(of: #"\[[^\]]*\][?*+]?"#, with: "-", options: .regularExpression).replacingOccurrences(of: #"\\[bsdwBSDW][*+?]?|\.\*|s\?|[\\^$?*+(){}]"#, with: "", options: .regularExpression).trimmingCharacters(in: .whitespaces) }.filter { !$0.isEmpty }
            s["query"] = clip(w.prefix(3).joined(separator: ", "))
        }
        return s
    }
    static func file(_ p: String, from: Int = 1, count: Int? = nil) -> [String: Any] {
        var s = head("file", p)
        if Hush.file(p) { s["k"] = "private"; return s }
        if ["png", "jpg", "jpeg", "gif", "webp", "heic", "svg", "tiff"].contains((p as NSString).pathExtension.lowercased()), let img = NSImage(contentsOfFile: p), img.size.width > 0 {
            let r = min(1, 1400 / max(img.size.width, img.size.height)), z = NSSize(width: max(1, img.size.width * r), height: max(1, img.size.height * r))
            if let rep = NSBitmapImageRep(bitmapDataPlanes: nil, pixelsWide: Int(z.width), pixelsHigh: Int(z.height), bitsPerSample: 8, samplesPerPixel: 4, hasAlpha: true, isPlanar: false, colorSpaceName: .deviceRGB, bytesPerRow: 0, bitsPerPixel: 0) {
                NSGraphicsContext.saveGraphicsState(); NSGraphicsContext.current = NSGraphicsContext(bitmapImageRep: rep)
                img.draw(in: NSRect(origin: .zero, size: z)); NSGraphicsContext.restoreGraphicsState()
                s["k"] = "image"; s["src"] = "data:image/png;base64," + (rep.representation(using: .png, properties: [:])?.base64EncodedString() ?? ""); return s
            }
        }
        guard let t = text(p) else { s["k"] = "private"; s["note"] = "Not a text file"; return s }
        let all = t.components(separatedBy: "\n"), a = max(1, min(from, all.count)), b = min(all.count, a + min(count ?? 400, 400) - 1)
        s["from"] = a; s["lines"] = lines(all[(a - 1)..<max(a, b)].joined(separator: "\n")); s["total"] = all.count
        return s
    }
    static func edit(_ p: String, old: String, new: String) -> [String: Any] {
        var s = head("edit", p)
        if Hush.file(p) { s["k"] = "private"; return s }
        let o = old.components(separatedBy: "\n"), n = new.components(separatedBy: "\n")
        var a = 0; while a < min(o.count, n.count), o[a] == n[a] { a += 1 }
        var z = 0; while z < min(o.count, n.count) - a, o[o.count - 1 - z] == n[n.count - 1 - z] { z += 1 }
        let lo = max(0, a - 7)
        func cut(_ x: ArraySlice<String>) -> [String] { lines(x.prefix(60).joined(separator: "\n")) }
        s["from"] = lo + 1
        s["before"] = lo < a ? cut(o[lo..<a]) : []; s["old"] = a < o.count - z ? cut(o[a..<(o.count - z)]) : []
        s["new"] = a < n.count - z ? cut(n[a..<(n.count - z)]) : []; s["after"] = z > 0 ? cut(o[(o.count - z)..<min(o.count, o.count - z + 8)]) : []
        return s
    }
    static func write(_ p: String, _ content: String, live: Bool) -> [String: Any] {
        var s = head("write", p)
        if Hush.file(p) { s["k"] = "private"; return s }
        let all = content.components(separatedBy: "\n"), keep = live ? 60 : 400, from = live ? max(0, all.count - keep) : 0
        s["from"] = from + 1; s["lines"] = lines(all[from...].prefix(keep).joined(separator: "\n")); s["live"] = live
        return s
    }

    // One shell command, cut into words the way the shell would.
    static func words(_ c: String) -> [[String]] {
        var out: [[String]] = [[]], w = "", has = false, q: Character?, esc = false
        func word() { if has { out[out.count - 1].append(w) }; w = ""; has = false }
        for ch in c {
            if esc { w.append(ch); has = true; esc = false; continue }
            if ch == "\\", q != "'" { esc = true; continue }
            if let k = q { if ch == k { q = nil } else { w.append(ch) }; continue }
            if ch == "'" || ch == "\"" { q = ch; has = true; continue }
            if ch == ";" || ch == "|" || ch == "&" || ch == "\n" || ch == "(" || ch == ")" { word(); if !out[out.count - 1].isEmpty { out.append([]) }; continue }
            if ch.isWhitespace { word(); continue }
            w.append(ch); has = true
        }
        word(); return out.filter { !$0.isEmpty }
    }
    static func shell(_ cmd: String, title: String, cwd: inout String) -> Look {
        // Comet's own hands, or another app coming up: the real screen is the thing to watch
        if cmd.range(of: #"skydive/skydive|\bskydive (run|open|read|click|phone)|screencapture|osascript|cliclick"#, options: .regularExpression) != nil { return .realScreen }
        // cat > file <<'END' is writing a file
        if let r = cmd.range(of: #"(?:cat|tee)\s*>*\s*("[^"]+"|'[^']+'|[^\s<>|;&]+)\s*<<-?\s*['"]?\w+['"]?[^\n]*\n"#, options: .regularExpression) {
            let h = String(cmd[r]), parts = h.components(separatedBy: "<<")
            let tag = parts.last!.trimmingCharacters(in: CharacterSet(charactersIn: "-'\" \n")).prefix { $0.isLetter || $0.isNumber || $0 == "_" }
            let name = parts[0].replacingOccurrences(of: #"^(cat|tee)\s*>*\s*"#, with: "", options: .regularExpression).trimmingCharacters(in: CharacterSet(charactersIn: " '\""))
            for g in words(String(cmd[..<r.lowerBound])) where g[0] == "cd" && g.count > 1 { let d = real(g[1], cwd); if isDir(d) { cwd = d } }
            return .scene(write(real(name, cwd), String(cmd[r.upperBound...]).components(separatedBy: "\n\(tag)").first ?? "", live: false))
        }
        var dirs: [String] = [], query: String?, searching = false, listing = false, seen: [String: Any]?
        for g in words(cmd) {
            var g = g; while let f = g.first, f.contains("="), !f.hasPrefix("-") { g.removeFirst() }
            guard let prog = g.first.map({ ($0 as NSString).lastPathComponent }) else { continue }
            let rest = Array(g.dropFirst()), plain = rest.filter { !$0.hasPrefix("-") && !$0.hasPrefix(">") && !$0.hasPrefix("2>") }
            switch prog {
            case "cd": if let d = plain.first.map({ real($0, cwd) }), isDir(d) { cwd = d }
            case "open":
                return .realScreen
            case "grep", "rg", "ag", "egrep", "fgrep", "git" where rest.first == "grep":
                let p = prog == "git" ? Array(plain.dropFirst()) : plain
                if !searching || query == nil { query = p.first }
                // `ls | grep x` has no folder of its own
                let all = p.dropFirst().map { real($0, cwd) }.filter { FileManager.default.fileExists(atPath: $0) }
                if let at = all.first { searching = true; if let d = all.first(where: isDir) { dirs += [d] + all.filter { $0 != d && isDir($0) } } else if all.count > 1 { dirs += all.map { ($0 as NSString).deletingLastPathComponent } } else if p.count == 2, seen == nil { seen = file(at); seen?["find"] = true } }
                else if rest.contains(where: { $0.range(of: #"^-[a-zA-Z]*[rR]|--recursive"#, options: .regularExpression) != nil }) || prog == "rg" || prog == "git" { searching = true; dirs.append(cwd) } else if listing { searching = true }
            case "find", "fd", "tree":
                searching = true; let d = plain.map { real($0, cwd) }.filter(isDir); dirs += d.isEmpty ? [cwd] : d
                if let i = rest.firstIndex(where: { $0 == "-name" || $0 == "-iname" || $0 == "-path" }), i + 1 < rest.count { query = rest[i + 1].trimmingCharacters(in: CharacterSet(charactersIn: "*")) }
            case "ls": listing = true; let d = plain.map { real($0, cwd) }.filter(isDir); dirs += d.isEmpty && plain.isEmpty ? [cwd] : d
            case "cat", "head", "tail", "sed", "less", "bat", "nl":
                guard seen == nil, !(prog == "sed" && rest.contains { $0.hasPrefix("-i") }), let f = plain.reversed().map({ real($0, cwd) }).first(where: isFile) else { break }
                var a = 1, n: Int?
                if prog == "sed", let m = plain.first(where: { $0.range(of: #"^\d+,\d+p"#, options: .regularExpression) != nil }) { let v = m.dropLast().split(separator: ",").compactMap { Int($0) }; if v.count == 2 { a = v[0]; n = max(1, v[1] - v[0] + 1) } }
                if prog == "head" || prog == "tail", let v = rest.compactMap({ Int($0.trimmingCharacters(in: CharacterSet(charactersIn: "-n"))) }).first(where: { $0 > 0 }) { n = v; if prog == "tail", let c = text(f)?.components(separatedBy: "\n").count { a = max(1, c - v) } }
                seen = file(f, from: a, count: n)
            default: break
            }
        }
        // several folders: open the one that holds them all
        let common = dirs.dropFirst().reduce(dirs.first?.components(separatedBy: "/") ?? []) { a, b in zip(a, b.components(separatedBy: "/")).prefix { $0 == $1 }.map { $0.0 } }
        if let dir = common.count > 3 ? common.joined(separator: "/") : dirs.first { var s = folder(dir, query: searching ? query : nil); s["search"] = searching; return .scene(s) }
        if let seen { return .scene(seen) }
        return .scene(["k": "term", "title": title.isEmpty ? "Running a command" : title, "sub": short(cwd), "cmd": Hush.text(String(cmd.prefix(1200)))])
    }

    static func look(_ tool: String, _ p: [String: Any], cwd: inout String) -> Look {
        func str(_ ks: String...) -> String { ks.lazy.compactMap { p[$0] as? String }.first { !$0.isEmpty } ?? "" }
        func num(_ ks: String...) -> Int? { ks.lazy.compactMap { (p[$0] as? NSNumber)?.intValue }.first }
        let path = str("file_path", "Path", "AbsolutePath", "TargetFile", "path"), full = path.isEmpty ? "" : real(path, cwd)
        switch tool.components(separatedBy: "__").last?.lowercased() ?? "" {
        case "read", "read_file", "view_file":
            if full.contains("comet-look") || full.contains("/Comet/pastes/") { return .realScreen }
            if isDir(full) { return .scene(folder(full, query: nil)) }
            guard isFile(full) else { return .none }
            let a = num("offset", "StartLine") ?? 1
            return .scene(file(full, from: a, count: num("limit") ?? num("EndLine").map { max(1, $0 - a + 1) }))
        case "write", "write_file", "write_to_file":
            guard !full.isEmpty else { return .none }
            return .scene(write(full, str("content", "CodeContent", "Content"), live: false))
        case "edit", "multiedit", "edit_file", "replace_file_content", "multi_replace_file_content":
            guard isFile(full), let was = text(full) else { return .none }
            let old = str("old_string"), new = p["new_string"] as? String ?? ""
            if !old.isEmpty, let r = was.range(of: old) { return .scene(edit(full, old: was, new: was.replacingCharacters(in: r, with: new))) }
            var s = file(full); s["was"] = was; return .scene(s)   // Gemini keeps the text to itself: compare before and after
        case "grep", "grep_search", "glob", "find_by_name", "list_dir":
            let d = real(str("path", "Path", "SearchPath", "SearchDirectory", "DirectoryPath"), cwd), q = str("pattern", "Query", "Pattern", "query")
            if isFile(d) { return .scene(file(d)) }
            guard isDir(d) else { return .none }
            var s = folder(d, query: q); s["search"] = !q.isEmpty; return .scene(s)
        case "bash", "run_command": return shell(str("command", "CommandLine"), title: str("description", "toolSummary"), cwd: &cwd)
        case "websearch", "search_web": return .scene(["k": "search", "title": "Web search", "sub": "", "query": str("query", "Query")])
        case "webfetch", "read_url_content", "open_browser_url", "read_browser_page":
            guard let u = URL(string: str("url", "Url")), let h = u.host, u.scheme?.hasPrefix("http") == true else { return .none }
            return .scene(["k": "page", "title": h.replacingOccurrences(of: "www.", with: ""), "sub": u.path == "/" ? "" : u.path, "url": u.absoluteString])
        case let n where n.hasPrefix("browser_") || n.contains("chrome"): return .realScreen
        default: return .none
        }
    }
    // What came back, put onto the scene it belongs to.
    static func result(_ s: inout [String: Any], out raw: String, extra: Any?, failed: Bool) {
        s["done"] = true; if failed { s["failed"] = true }
        let out = raw.replacingOccurrences(of: "\r", with: "").replacingOccurrences(of: #"^(Duration:.*\n)?(Command exited.*\n)?\s*(Command output:\n)?"#, with: "", options: .regularExpression)
        switch s["k"] as? String ?? "" {
        case "term": s["out"] = lines(String(out.suffix(9000))).suffix(200).map { $0 }
        case "folder" where s["search"] as? Bool == true:
            let dir = s["path"] as! String, names = Set((s["items"] as? [[String: Any]] ?? []).compactMap { $0["n"] as? String })
            var hits: [String] = [], found: [[String: String]] = []
            for l in out.components(separatedBy: "\n").prefix(2000) where !l.isEmpty {
                let c = l.components(separatedBy: ":"); var p = c[0].trimmingCharacters(in: .whitespaces)
                if p.hasPrefix(dir + "/") { p = String(p.dropFirst(dir.count + 1)) }
                while p.hasPrefix("./") { p = String(p.dropFirst(2)) }
                guard let top = p.components(separatedBy: "/").first, names.contains(top) else { continue }
                if !hits.contains(top) { hits.append(top) }
                if found.count < 40, !found.contains(where: { $0["p"] == p }) { found.append(["p": p, "t": Hush.file(p) ? "" : clip(Hush.text((c.count > 2 && Int(c[1]) != nil ? c.dropFirst(2) : c.dropFirst(1)).joined(separator: ":").trimmingCharacters(in: .whitespaces)))]) }
            }
            s["hits"] = hits; s["found"] = Array(found.prefix(4))
        case "search":
            var r: [[String: String]] = []
            for x in ((extra as? [String: Any])?["results"] as? [Any]) ?? [] { for c in ((x as? [String: Any])?["content"] as? [[String: Any]]) ?? [] { if let t = c["title"] as? String, let u = c["url"] as? String { r.append(["t": t, "u": URL(string: u)?.host ?? u]) } } }
            s["found"] = Array(r.prefix(7)); if r.isEmpty { s["out"] = lines(String(out.prefix(1500))) }
        case "file" where s["find"] as? Bool == true:
            let top = s["from"] as? Int ?? 1, n = (s["lines"] as? [String])?.count ?? 0
            s["marks"] = out.components(separatedBy: "\n").compactMap { Int($0.prefix { $0.isNumber }) }.filter { $0 >= top && $0 < top + n }
        case "file":
            if let was = s["was"] as? String, let p = s["path"] as? String, let now = text(p), now != was { s.merge(edit(p, old: was, new: now)) { $1 }; s["was"] = nil }
        case "write":
            if (s["lines"] as? [String] ?? []).joined().isEmpty, let p = s["path"] as? String, let now = text(p) { s.merge(write(p, now, live: false)) { $1 } }
        default: break
        }
    }
}

// MARK: the window
final class StageGlass: ObservableObject { @Published var h: CGFloat = 0; @Published var on = false }
struct StagePane: View {
    @ObservedObject var s: StageGlass
    var body: some View {
        let shape = RoundedRectangle(cornerRadius: 26, style: .continuous)
        ZStack(alignment: .bottomLeading) {
            Color.clear
            if s.on, s.h > 1 {
                Color.clear.glassEffect(.regular.tint(.black.opacity(0.72)), in: shape).overlay(shape.fill(.black.opacity(0.78)).padding(0.5)).frame(height: s.h)
                    .transition(.opacity.combined(with: .scale(scale: 0.94, anchor: .bottomLeading)))
            }
        }.environment(\.colorScheme, .dark).ignoresSafeArea()
    }
}

final class Stage: NSObject, WKScriptMessageHandler, WKNavigationDelegate {
    let panel: NSPanel, web: WKWebView, glass = StageGlass()
    private var page: WKWebView?, pageBox = CGRect.zero, offline: WKContentRuleList?
    private var queue: [[String: Any]] = [], now: [String: Any]?, shownAt = Date.distantPast, resultAt: Date?, ending = false, up = false, tick: Timer?, off = false, moving = false
    private var steps: [Any] = [], cur = 0   // where the job is; each look keeps its own, so the ticks match what is on screen
    private var cwd = NSHomeDirectory(), changed: String?, previewed = Date.distantPast, size = NSSize(width: 820, height: 500)
    var floor: () -> CGFloat = { 0 }, onScene: ((Int) -> Void)?, shown = 0
    var enabled: Bool { get { prefs.object(forKey: "showWork") as? Bool ?? true } set { prefs.set(newValue, forKey: "showWork"); if !newValue { close() } } }

    override init() {
        web = WKWebView(frame: .zero)
        panel = NSPanel(contentRect: .zero, styleMask: [.borderless, .nonactivatingPanel], backing: .buffered, defer: false)
        super.init()
        web.configuration.userContentController.add(self, name: "stage"); web.setValue(false, forKey: "drawsBackground")
        panel.isOpaque = false; panel.backgroundColor = .clear; panel.hasShadow = false; panel.level = .floating; panel.hidesOnDeactivate = false; panel.isReleasedWhenClosed = false
        panel.collectionBehavior = [.canJoinAllSpaces, .fullScreenAuxiliary, .stationary, .ignoresCycle]; panel.ignoresMouseEvents = true; panel.appearance = NSAppearance(named: .darkAqua)
        let back = NSView(), pane = NSHostingView(rootView: StagePane(s: glass))
        for v in [pane, web] as [NSView] { v.autoresizingMask = [.width, .height]; back.addSubview(v) }
        panel.contentView = back; place(true)
        let ui = URL(fileURLWithPath: repo + "/tools/skydive/comet/stage.html")
        web.loadFileURL(ui, allowingReadAccessTo: ui.deletingLastPathComponent())
        // previews of his own pages never reach the network, so looking at one can never touch live data
        let rules = #"[{"trigger":{"url-filter":"^https?://"},"action":{"type":"block"}},{"trigger":{"url-filter":"^wss?://"},"action":{"type":"block"}},{"trigger":{"url-filter":"^https://fonts\\.googleapis\\.com/"},"action":{"type":"ignore-previous-rules"}},{"trigger":{"url-filter":"^https://fonts\\.gstatic\\.com/"},"action":{"type":"ignore-previous-rules"}},{"trigger":{"url-filter":"^https://cdn\\.tailwindcss\\.com/"},"action":{"type":"ignore-previous-rules"}}]"#
        WKContentRuleListStore.default().compileContentRuleList(forIdentifier: "comet-offline", encodedContentRuleList: rules) { [weak self] l, e in self?.offline = l; if let e { note("page previews are off: \(e.localizedDescription)") } }
    }
    // Above the bubble, lined up with it. It stays where Charlie drags it.
    private func place(_ first: Bool = false) {
        guard !moving, let s = NSScreen.screens.first else { return }
        size = NSSize(width: min(820, s.frame.width - 178), height: min(500, s.frame.height - 230))
        var o = NSPoint(x: s.frame.minX + 138, y: s.frame.minY + max(144, floor() + 12))
        if let x = prefs.object(forKey: "stageX") as? Double, let y = prefs.object(forKey: "stageY") as? Double { o = NSPoint(x: x, y: y) }
        o.x = min(max(o.x, s.frame.minX), s.frame.maxX - size.width); o.y = min(max(o.y, s.frame.minY), s.frame.maxY - size.height - 30)
        let f = NSRect(origin: o, size: size)
        if first || f != panel.frame { panel.setFrame(f, display: true) }
    }
    private func js(_ f: String, _ d: [String: Any]) { if let j = try? JSONSerialization.data(withJSONObject: d), let s = String(data: j, encoding: .utf8) { web.evaluateJavaScript("\(f)(\(s))") } }

    // MARK: what the agent says it does
    func begin() { queue = []; now = nil; ending = false; off = false; changed = nil; cwd = NSHomeDirectory(); steps = []; cur = 0; if up { drop() } }
    func work(_ e: [String: Any]) {
        guard enabled, !off, let t = e["t"] as? String else { return }
        let id = e["id"] as? String ?? ""
        switch t {
        case "plan":
            steps = e["steps"] as? [Any] ?? []
            if steps.count > 1, now == nil || now?["k"] as? String == "plan" { put(["k": "plan", "id": "plan", "title": "Plan", "done": e["live"] as? Bool != true]) }
        case "step": cur = e["n"] as? Int ?? cur
        case "write":   // still being written
            let p = Scene.real(e["path"] as? String ?? "", cwd); var s = Scene.write(p, e["text"] as? String ?? "", live: true); s["id"] = id; put(s)
        case "tool":
            switch Scene.look(e["name"] as? String ?? "", e["input"] as? [String: Any] ?? [:], cwd: &cwd) {
            case .none: break
            case .realScreen: queue = []; now = nil; if up { drop() }
            case .scene(var s): s["id"] = id; put(s)
            }
        case "done":
            func fill(_ s: inout [String: Any]) {
                Scene.result(&s, out: e["out"] as? String ?? "", extra: e["extra"], failed: e["failed"] as? Bool ?? false)
                if ["write", "edit"].contains(s["k"] as? String ?? ""), let p = s["path"] as? String, p.hasSuffix(".html"), e["failed"] as? Bool != true { changed = p }
            }
            if now?["id"] as? String == id { fill(&now!); resultAt = Date(); js("scene", now!) }
            else if let i = queue.firstIndex(where: { $0["id"] as? String == id }) { fill(&queue[i]) }
        default: break
        }
    }
    private func put(_ look: [String: Any]) {
        let s = look.merging(["steps": steps, "cur": cur]) { $1 }
        let id = s["id"] as? String
        if now?["id"] as? String == id { now = s; js("scene", s); if s["live"] as? Bool != true { resultAt = Date() }; return }
        if let i = queue.firstIndex(where: { $0["id"] as? String == id }) { queue[i] = s; return }
        queue.append(s); run()
    }
    // The job is over: finish the last look (a changed page gets one), then close.
    func finish() { guard up || !queue.isEmpty else { return }; ending = true; queue = Array(queue.suffix(3)); if enabled, !off, let p = changed { queue.append(preview(p)) }; run() }
    func close() { queue = []; now = nil; if up { drop() }; tick?.invalidate(); tick = nil }

    private func preview(_ p: String) -> [String: Any] { changed = nil; previewed = Date(); return ["k": "page", "id": "look\(Date().timeIntervalSince1970)", "title": (p as NSString).lastPathComponent, "sub": Scene.short((p as NSString).deletingLastPathComponent), "file": p, "icon": Scene.icon(p), "steps": steps, "cur": cur, "done": true] }
    private func run() {
        guard tick == nil else { return }
        let t = Timer(timeInterval: 0.08, repeats: true) { [weak self] _ in self?.beat() }
        RunLoop.main.add(t, forMode: .common); tick = t; beat()
    }
    private func beat() {
        if up {
            place()
            let m = NSEvent.mouseLocation, f = panel.frame, over = m.x > f.minX && m.x < f.maxX && m.y > f.minY && m.y < f.minY + glass.h
            if panel.ignoresMouseEvents == over { panel.ignoresMouseEvents = !over }
        }
        // long enough to read, quicker when it falls behind; the agent never waits for this
        let k = now?["k"] as? String ?? "", base = ["page": 4.2, "edit": 2.6, "folder": 2.2, "plan": 2.0, "file": 2.2, "image": 2.2, "search": 2.4][k] ?? 1.8
        let rush = ending ? 0.6 : queue.count > 4 ? 0.35 : queue.count > 1 ? 0.6 : 1
        let done = now == nil || now?["done"] as? Bool == true, seen = Date().timeIntervalSince(shownAt), since = Date().timeIntervalSince(resultAt ?? shownAt)
        let ready = now == nil || (done ? seen > base * rush && since > 1.1 * rush : seen > base * 2 && !queue.isEmpty)
        guard ready || (ending && queue.isEmpty && seen > base) else { return }
        if !queue.isEmpty { return show(queue.removeFirst()) }
        if ending { ending = false; now = nil; if up { drop() }; tick?.invalidate(); tick = nil; return }
        if let p = changed, Date().timeIntervalSince(previewed) > 12, now != nil { show(preview(p)) }
    }
    private func show(_ s: [String: Any]) {
        let same = up && now?["k"] as? String == s["k"] as? String && now?["path"] as? String == s["path"] as? String && s["path"] != nil
        now = s; shownAt = Date(); resultAt = nil
        if up, !same { drop(); let id = s["id"] as? String; DispatchQueue.main.asyncAfter(deadline: .now() + 0.2) { [weak self] in guard let self, let n = self.now, n["id"] as? String == id else { return }; self.raise(n) } } else { raise(s) }
    }
    private func raise(_ s: [String: Any]) {
        place(); panel.orderFrontRegardless(); up = true; js("scene", s); web.evaluateJavaScript("show(true)")
        withAnimation(.spring(duration: 0.28, bounce: 0.18)) { glass.on = true }
        if s["k"] as? String == "page" { openPage(s) }
        shown += 1; let n = shown; DispatchQueue.main.asyncAfter(deadline: .now() + 1.2) { [weak self] in self?.onScene?(n) }
    }
    private func drop() {
        up = false; web.evaluateJavaScript("show(false)"); page?.removeFromSuperview(); page?.stopLoading(); page = nil; panel.ignoresMouseEvents = true
        withAnimation(.easeIn(duration: 0.14)) { glass.on = false }
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.18) { [weak self] in if let self, !self.up { self.panel.orderOut(nil) } }
    }

    // MARK: real pages
    private func openPage(_ s: [String: Any]) {
        let c = WKWebViewConfiguration(); c.websiteDataStore = .nonPersistent(); c.mediaTypesRequiringUserActionForPlayback = .all
        let file = s["file"] as? String
        if file != nil { guard let offline else { return }; c.userContentController.add(offline) }   // never a preview without the block
        let v = WKWebView(frame: .zero, configuration: c); v.navigationDelegate = self; v.pageZoom = 0.62; v.wantsLayer = true; v.layer?.cornerRadius = 18; v.layer?.masksToBounds = true; v.alphaValue = 0
        page?.removeFromSuperview(); page = v; web.superview?.addSubview(v); fit()
        if let file { v.loadFileURL(URL(fileURLWithPath: file), allowingReadAccessTo: file.hasPrefix(repo + "/") ? URL(fileURLWithPath: repo) : URL(fileURLWithPath: file).deletingLastPathComponent()) }
        else if let u = URL(string: s["url"] as? String ?? "") { v.load(URLRequest(url: u, timeoutInterval: 12)) }
    }
    private func fit() { page?.frame = NSRect(x: pageBox.minX, y: size.height - pageBox.maxY, width: pageBox.width, height: pageBox.height) }
    func webView(_ w: WKWebView, didCommit n: WKNavigation!) { NSAnimationContext.runAnimationGroup { $0.duration = 0.2; w.animator().alphaValue = 1 } }
    func webView(_ w: WKWebView, didFinish n: WKNavigation!) {
        DispatchQueue.main.asyncAfter(deadline: .now() + 1.8) { w.evaluateJavaScript("scrollTo({top:Math.min(document.documentElement.scrollHeight-innerHeight,innerHeight*.9),behavior:'smooth'})") }
    }
    func userContentController(_ c: WKUserContentController, didReceive m: WKScriptMessage) {
        guard let b = m.body as? [String: Any], let t = b["t"] as? String else { return }
        func n(_ k: String) -> Double { (b[k] as? NSNumber)?.doubleValue ?? 0 }
        switch t {
        case "h": glass.h = n("h")
        case "box": pageBox = CGRect(x: n("x"), y: n("y"), width: n("w"), height: n("h")); fit()
        case "close": off = true; close()
        case "move": moving = true; panel.setFrameOrigin(NSPoint(x: panel.frame.minX + n("x"), y: panel.frame.minY - n("y")))
        case "drop": if moving { moving = false; prefs.set(Double(panel.frame.minX), forKey: "stageX"); prefs.set(Double(panel.frame.minY), forKey: "stageY") }
        default: break
        }
    }
}
