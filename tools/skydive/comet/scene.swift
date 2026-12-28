// What Comet is doing, as facts the phone can draw: the real site, the folder's own files, the button being pressed.
// Plain words only, never code or commands; the phone (island-remote) does the drawing.
import AppKit

typealias Step = [String: Any]
enum Scene {
    static func step(_ kind: String, _ text: String, _ label: String = "", _ x: [String: Any] = [:]) -> Step {
        var s: Step = ["k": kind, "t": text]
        if !label.isEmpty { s["l"] = String(label.prefix(80)) }
        if !x.isEmpty { s["x"] = x }
        return s
    }
    private static func short(_ s: String, _ n: Int = 40) -> String { s.count <= n ? s : String(s.prefix(n - 1)) + "…" }
    static func host(_ u: String) -> String { (URL(string: u)?.host ?? u).replacingOccurrences(of: "^www\\.", with: "", options: .regularExpression) }

    // What he calls a site, never its address.
    static func name(_ u: String) -> String {
        if u.contains("chaelri.github.io/devo") { return "Devotion" }
        let h = host(u), known = ["youtube.com": "YouTube", "mail.google.com": "Gmail", "google.com": "Google", "github.com": "GitHub", "facebook.com": "Facebook", "messenger.com": "Messenger", "instagram.com": "Instagram", "netflix.com": "Netflix", "drive.google.com": "Google Drive", "chatgpt.com": "ChatGPT", "claude.ai": "Claude", "calendar.google.com": "Google Calendar"]
        if let n = known[h] { return n }
        let part = h.split(separator: ".")
        return part.count > 1 ? String(part[part.count - 2]).capitalized : "a page"
    }
    static func site(_ u: String) -> Step {
        guard let c = URLComponents(string: u), let h = c.host else { return step("page", "Opening a page", "a page") }
        func q(_ n: String) -> String? { c.queryItems?.first { $0.name == n }?.value?.replacingOccurrences(of: "+", with: " ") }
        let name = host(u)
        if name.hasPrefix("google."), let s = q("q") { return step("search", "Searching Google for \(short(s))", s, ["on": "Google", "site": "google.com"]) }
        if name.hasSuffix("youtube.com"), let s = q("search_query") { return step("search", "Searching YouTube for \(short(s))", s, ["on": "YouTube", "site": "youtube.com"]) }
        if name == "github.com", c.path.contains("/actions") { return step("deploy", "Watching the update go live", c.path.split(separator: "/").dropFirst().first.map(String.init) ?? "") }
        if ["127.0.0.1", "localhost"].contains(h) { let n = (c.path as NSString).lastPathComponent; return step("page", "Looking at the page", n.isEmpty || n == "/" ? "your page" : n, ["local": true]) }
        return step("page", "Opening \(name)", name, ["site": name, "path": String(c.path.prefix(60))])
    }
    static func folder(_ d: String, pick: String? = nil) -> Step {
        var x: [String: Any] = [:]
        let files = ((try? FileManager.default.contentsOfDirectory(atPath: d)) ?? []).filter { !$0.hasPrefix(".") && !Private.file(d + "/" + $0) }.sorted { $0.localizedStandardCompare($1) == .orderedAscending }
        var some = Array(files.prefix(8))
        if let pick, files.contains(pick), !some.contains(pick) { some = Array(some.prefix(5)) + [pick] + some.dropFirst(5).prefix(2) }
        x["files"] = some.map { [String($0.prefix(28)), Guide.isDir(d + "/" + $0) ? "1" : ""] }
        x["n"] = files.count
        if let pick { x["pick"] = String(pick.prefix(28)) }
        let name = (d as NSString).lastPathComponent
        return step("folder", "Looking in \(name)", name, x)
    }
    private static func file(_ verb: String, _ kind: String, _ f: String, _ text: String? = nil) -> Step {
        let name = (f as NSString).lastPathComponent
        var x: [String: Any] = ["in": ((f as NSString).deletingLastPathComponent as NSString).lastPathComponent], body = text
        if body == nil, kind == "read", let n = (try? FileManager.default.attributesOfItem(atPath: f))?[.size] as? Int, n < 800_000 { body = try? String(contentsOfFile: f, encoding: .utf8) }
        if let body, !body.isEmpty { x["n"] = body.utf8.reduce(1) { $0 + ($1 == 10 ? 1 : 0) } }
        if name.hasSuffix(".html") { x["page"] = true }
        return step(kind, "\(verb) \(name)", name, x)
    }

    // MARK: from the agent's own tool calls
    static func of(_ tool: String, _ i: [String: Any], _ cwd: String) -> [Step] {
        func str(_ ks: String...) -> String { ks.lazy.compactMap { i[$0] as? String }.first { !$0.isEmpty } ?? "" }
        let raw = str("file_path", "Path", "AbsolutePath", "TargetFile", "path", "SearchPath", "SearchDirectory", "DirectoryPath"), full = raw.isEmpty ? cwd : Guide.real(raw, cwd)
        switch tool.components(separatedBy: "__").last?.lowercased() ?? "" {
        case "read", "read_file", "view_file":
            if full.contains("/Comet/pastes/") { return [step("look", "Looking at your picture", "your picture", ["photo": true])] }
            if ["png", "jpg", "jpeg", "gif", "webp"].contains((full as NSString).pathExtension.lowercased()) {
                let mine = full.contains("comet"), n = (full as NSString).lastPathComponent
                return [step("look", mine ? "Looking at the screen" : "Looking at this picture", mine ? "the screen" : n)]
            }
            return [Guide.isDir(full) ? folder(full) : Private.file(full) ? step("read", "Reading a private file", "a private file") : file("Reading", "read", full)]
        case "write", "write_file", "write_to_file": return [file("Writing", "write", full, str("content", "CodeContent"))]
        case "edit", "multiedit", "edit_file", "replace_file_content", "multi_replace_file_content":
            var s = file("Changing", "write", full), x = s["x"] as? [String: Any] ?? [:]
            x["edit"] = true; s["x"] = x; return [s]
        case "grep", "grep_search", "glob", "find_by_name":
            let plain = str("pattern", "Pattern", "Query").replacingOccurrences(of: #"[\\^$.*+?()\[\]{}|/]+"#, with: " ", options: .regularExpression).trimmingCharacters(in: .whitespaces)
            return [step("find", "Looking for \(short(plain.isEmpty ? "files" : plain, 26))", plain, ["in": (full as NSString).lastPathComponent])]
        case "list_dir": return [folder(full)]
        case "websearch", "search_web": let q = str("query", "Query"); return [step("search", "Searching the web for \(short(q))", q, ["on": "Web"])]
        case "webfetch", "read_url_content", "open_browser_url", "read_browser_page": return [site(str("url", "Url"))]
        case "generate_image": return [step("make", "Making a picture", "a picture")]
        case "bash", "run_command": return shell(str("command", "CommandLine"), str("description", "toolSummary"), cwd)
        default: return []
        }
    }
    private static func shell(_ c: String, _ about: String, _ cwd: String) -> [Step] {
        let l = c.lowercased()
        func has(_ p: String) -> Bool { l.range(of: p, options: .regularExpression) != nil }
        // the hands report each move themselves; only a plain look is said here
        if has("skydive") { return has(#"skydive"?\s+(--\S+\s+\S+\s+)*(read|items|shot|ocr|find|tabs|windows|url)\b"#) && !has(#"skydive"?\s+run"#) ? [step("look", "Looking at the screen", "the screen")] : [] }
        if has("screencapture") { return [step("look", "Looking at the screen", "the screen")] }
        var out: [Step] = [], dir = cwd
        for x in Guide.shell(c, &dir) {
            switch x {
            case .folder(let d): if Guide.shown(d) { out.append(folder(d)) }
            case .file(let f): if Guide.shown(f), !Private.file(f) { out.append(file("Reading", "read", f)) }
            case .site(let u): out.append(site(u))
            case .pushed(let d): out.append(step("push", "Sending it to the live site", (d as NSString).lastPathComponent))
            case .page, .hands: break
            }
        }
        let say = about.isEmpty || about.range(of: "skydive", options: .caseInsensitive) != nil ? "" : short(about.replacingOccurrences(of: "[`*]", with: "", options: .regularExpression), 60)
        func own(_ k: String, _ t: String, _ l: String = "") { out.append(step(k, say.isEmpty ? t : say, l)) }
        if has(#"gmail-"#) { own("mail", "Checking Gmail", "Gmail") }
        else if has("drive-helper") { own("drive", "Checking Google Drive", "Google Drive") }
        else if has(#"build\.sh|swiftc|npm run build|xcodebuild"#) { own("build", "Building it") }
        else if has(#"pytest|jest|vitest|npm test|node --check|features\.sh"#) { own("test", "Testing it") }
        else if has(#"\bgh run (watch|view|list)"#) { own("deploy", "Waiting for it to go live") }
        else if has(#"git commit"#), !out.contains(where: { $0["k"] as? String == "push" }) { own("save", "Saving the changes") }
        else if has("pbcopy") { own("clip", "Copying it for you", "Clipboard") }
        else if out.isEmpty, let r = c.range(of: #"(^|[;&\n]\s*)open\s+(-[a-zA-Z]+\s+)*("[^"]+"|'[^']+'|\S+)"#, options: .regularExpression) {
            let t = c[r].replacingOccurrences(of: #"^[;&\s]*open\s+(-[a-zA-Z]+\s+)*"#, with: "", options: .regularExpression).trimmingCharacters(in: CharacterSet(charactersIn: "\"'"))
            if t.hasPrefix("http") { out.append(site(t)) } else { let n = ((t as NSString).lastPathComponent as NSString).deletingPathExtension; out.append(step("app", "Opening \(n)", n, ["app": n])) }
        } else if out.isEmpty { has("osascript") ? own("app", "Talking to an app") : own("run", "Doing a quick check") }
        return out
    }
    // What came out of it, in a number.
    static func result(_ s: Step, _ out: String) -> [String: Any] {
        switch s["k"] as? String {
        case "find": return ["hits": out.hasPrefix("No ") ? 0 : out.split(separator: "\n").count]
        case "search": let n = out.components(separatedBy: "\"url\":").count - 1; return n > 0 ? ["hits": n] : [:]
        default: return [:]
        }
    }

    // MARK: from the hands, one move at a time (~/bling/skydive.json)
    static func move(_ j: [String: Any], _ script: [[String]]) -> Step? {
        guard let v = j["v"] as? String, j["guide"] as? Bool != true else { return nil }
        let raw = j["x"] as? String ?? "", app = j["app"] as? String ?? "", said = j["step"] as? String ?? "", i = j["i"] as? Int ?? 1, n = j["n"] as? Int ?? 1
        var x: [String: Any] = ["app": app]; if n > 1 { x["i"] = i; x["of"] = n }
        func made(_ k: String, _ t: String, _ l: String = "") -> Step { step(k, t, l, x) }
        if said.hasPrefix("Waiting for you") { return made("wait", "Waiting for you to finish with the mouse") }
        if said.hasPrefix("Needs your OK") { return made("wait", "Needs your OK on the Mac") }
        switch v {
        case "open", "page":
            if raw.contains("://") { var s = site(raw); s["x"] = (s["x"] as? [String: Any] ?? [:]).merging(x) { a, _ in a }; return s }
            x["app"] = raw; return made("app", "Opening \(raw)", raw)
        case "click", "clicktext", "dblclick", "rightclick", "press": return made("click", "Pressing \(short(raw, 32))", raw)
        case "item": return made("click", "Opening number \(raw)", raw)
        case "hover": return made("click", "Pointing at \(short(raw, 32))", raw)
        case "clickxy": return made("click", "Pressing on the screen")
        case "drag", "dragxy": return made("click", "Dragging it over")
        case "fill", "set", "type":
            let hidden = raw.range(of: #"pass|\bpin\b|code|otp|secret|token|card|cvv"#, options: [.regularExpression, .caseInsensitive]) != nil
            let words = i >= 1 && i <= script.count ? script[i - 1] : [], at = v == "type" ? 1 : 2
            if v != "type", !raw.isEmpty { x["box"] = short(raw, 32) }
            return made("type", v == "type" ? "Typing" : "Filling in \(short(raw, 28))", hidden || words.first != v || words.count <= at ? "" : words[at])
        case "key": return made("key", "Pressing \(raw)", raw)
        case "menu": return made("menu", "Choosing \(raw.components(separatedBy: ">").last?.trimmingCharacters(in: .whitespaces) ?? raw)", raw)
        case "scroll": return made("scroll", raw == "up" ? "Scrolling up" : "Scrolling down", raw)
        case "phone": x["app"] = "iPhone Mirroring"; return made("phone", "Opening \(raw) on your iPhone", raw)
        case "tab": return made("page", "Going to the \(short(raw, 24)) tab", raw)
        case "pickfile": let f = (raw as NSString).lastPathComponent; return made("read", "Choosing \(f)", f)
        case "folder": return folder((raw as NSString).expandingTildeInPath)
        case "look": let f = (raw as NSString).lastPathComponent; return made("look", "Looking at \(f)", f)
        case "read", "items", "find", "ocr", "shot", "tabs", "windows", "wait", "waittext", "assert", "url", "gone": return made("look", "Looking at the screen", "the screen")
        default: return nil
        }
    }
    // The lines of a hands script, cut into words, so a typed step can show what is typed. Same numbering as Skydive's.
    static func script(_ c: String) -> [[String]] {
        func bare(_ g: [String]) -> [String] {
            var w = g, out: [String] = []
            while !w.isEmpty { let a = w.removeFirst(); if a.hasPrefix("--") { if !["--grid", "--text", "--new"].contains(a), !w.isEmpty { w.removeFirst() } } else { out.append(a) } }
            return out
        }
        if let a = c.range(of: #"<<-?\s*['"]?\w+['"]?[^\n]*\n"#, options: .regularExpression), let t = c[a].range(of: #"\w+"#, options: .regularExpression) {
            let tag = String(c[a][t])
            return c[a.upperBound...].components(separatedBy: "\n").map { $0.trimmingCharacters(in: .whitespaces) }.prefix { $0 != tag }.filter { !$0.isEmpty && !$0.hasPrefix("#") }.map { bare(Guide.words($0).first ?? []) }
        }
        guard let g = Guide.words(c).first(where: { ($0[0] as NSString).lastPathComponent == "skydive" }) else { return [] }
        return [bare(Array(g.dropFirst()))]
    }

    // MARK: real icons: the app's own, and the site's as Chrome already keeps it on this Mac
    private static var icons: [String: String] = [:]
    static func icon(_ s: Step) -> [String: String]? {
        let x = s["x"] as? [String: Any] ?? [:], site = x["site"] as? String
        guard let name = site ?? (["folder", "read", "find"].contains(s["k"] as? String ?? "") ? "Finder" : x["app"] as? String), !name.isEmpty else { return nil }
        if icons[name] == nil { icons[name] = (site != nil ? favicon(name) : app(name)) ?? "" }
        return icons[name]!.isEmpty ? nil : ["n": name, "d": icons[name]!]
    }
    private static func app(_ n: String) -> String? {
        let path = NSWorkspace.shared.runningApplications.first { $0.localizedName == n }?.bundleURL?.path ?? ["/Applications", "/System/Applications", "/System/Applications/Utilities", "/System/Library/CoreServices"].map { "\($0)/\(n).app" }.first { FileManager.default.fileExists(atPath: $0) }
        guard let path, let rep = NSBitmapImageRep(bitmapDataPlanes: nil, pixelsWide: 64, pixelsHigh: 64, bitsPerSample: 8, samplesPerPixel: 4, hasAlpha: true, isPlanar: false, colorSpaceName: .deviceRGB, bytesPerRow: 0, bitsPerPixel: 0) else { return nil }
        NSGraphicsContext.saveGraphicsState(); NSGraphicsContext.current = NSGraphicsContext(bitmapImageRep: rep)
        NSWorkspace.shared.icon(forFile: path).draw(in: NSRect(x: 0, y: 0, width: 64, height: 64)); NSGraphicsContext.restoreGraphicsState()
        return rep.representation(using: .png, properties: [:]).flatMap { $0.count < 12000 ? $0.base64EncodedString() : nil }
    }
    private static func favicon(_ h: String) -> String? {
        guard h.range(of: #"^[a-zA-Z0-9.-]+$"#, options: .regularExpression) != nil else { return nil }
        for p in ["Default", "Profile 1"] {
            let f = NSHomeDirectory() + "/Library/Application Support/Google/Chrome/\(p)/Favicons"
            guard FileManager.default.fileExists(atPath: f) else { continue }
            let sql = "select hex(b.image_data) from icon_mapping m join favicon_bitmaps b on b.icon_id=m.icon_id where (m.page_url like 'https://\(h)/%' or m.page_url like 'https://www.\(h)/%') and length(b.image_data) between 100 and 12000 order by b.width desc limit 1"
            let hex = Array(Guide.output("/usr/bin/sqlite3", ["file:\(f.replacingOccurrences(of: " ", with: "%20"))?immutable=1", sql], in: "/tmp").utf8)
            func v(_ c: UInt8) -> UInt8 { c > 57 ? c - 55 : c - 48 }
            let d = Data(stride(from: 0, to: hex.count - 1, by: 2).map { v(hex[$0]) << 4 | v(hex[$0 + 1]) })
            if d.starts(with: [0x89, 0x50]) { return d.base64EncodedString() }
        }
        return nil
    }
}
