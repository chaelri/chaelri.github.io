// Shows Charlie the work the way a person would do it: real Finder windows, real Chrome pages, Skydive's pointer.
// It follows the agent's own tool calls. The agent never waits for it, and it skips a look when Charlie is busy.
import AppKit
import Network

enum Private {   // never opened or served
    static func file(_ p: String) -> Bool {
        let n = (p as NSString).lastPathComponent
        if n.range(of: #"\.(css|html?|swift|jsx?|tsx?|py|md|sh|cls)$"#, options: [.regularExpression, .caseInsensitive]) != nil { return false }
        return n.hasPrefix(".") || n.range(of: #"cred|secret|token|passw|service.?account|\.(pem|key|p12|p8)$|^id_(rsa|ed25519)"#, options: [.regularExpression, .caseInsensitive]) != nil
    }
}

// MARK: his page while it is being built, in the real Chrome
// http://127.0.0.1:4390/<folder>/ is the file on disk, or what has been written of it so far. It refreshes itself on every change.
// The pages cannot reach the network from here (fonts, images and code libraries only), so a half-built page can never touch live data.
final class Preview {
    static let port: UInt16 = 4390
    private var listener: NWListener?, live: [String: String] = [:], roots: [String: String] = [:]
    private let q = DispatchQueue(label: "comet.preview")
    init() {
        let p = NWParameters.tcp; p.requiredLocalEndpoint = .hostPort(host: "127.0.0.1", port: .init(rawValue: Self.port)!); p.allowLocalEndpointReuse = true
        listener = try? NWListener(using: p)
        listener?.newConnectionHandler = { [weak self] c in guard let self else { return }; c.start(queue: self.q); self.take(c, Data()) }
        listener?.stateUpdateHandler = { if case .failed(let e) = $0 { note("page preview: \(e)") } }
        listener?.start(queue: q)
    }
    func address(_ file: String) -> String {
        var path: String
        if file.hasPrefix(repo + "/") { path = String(file.dropFirst(repo.count + 1)) } else {
            let dir = (file as NSString).deletingLastPathComponent, n = (dir as NSString).lastPathComponent
            q.sync { roots["~" + n] = dir }; path = "~\(n)/" + (file as NSString).lastPathComponent
        }
        if path.hasSuffix("/index.html") { path = String(path.dropLast(10)) }
        return "http://127.0.0.1:\(Self.port)/" + (path.addingPercentEncoding(withAllowedCharacters: .urlPathAllowed) ?? path)
    }
    func writing(_ file: String, _ text: String?) { q.async { self.live[file] = text } }
    private func path(_ url: String) -> String? {
        let u = (url.components(separatedBy: "?").first ?? "").removingPercentEncoding ?? ""
        var parts = u.split(separator: "/").map(String.init), root = repo
        if let f = parts.first, let r = roots[f] { root = r; parts.removeFirst() }
        guard !parts.contains(where: { $0.hasPrefix(".") }) else { return nil }
        var p = ([root] + parts).joined(separator: "/"); var d: ObjCBool = false
        if live[p + "/index.html"] != nil || (FileManager.default.fileExists(atPath: p, isDirectory: &d) && d.boolValue) { p += "/index.html" }
        func plain(_ s: String) -> String { URL(fileURLWithPath: s).resolvingSymlinksInPath().path + "/" }
        return Private.file(p) || !plain((p as NSString).deletingLastPathComponent).hasPrefix(plain(root)) || (live[p] == nil && !plain(p).hasPrefix(plain(root))) ? nil : p
    }
    private func version(_ p: String) -> String {
        if let t = live[p] { return "w\(t.utf8.count)" }
        let dir = (p as NSString).deletingLastPathComponent, fm = FileManager.default
        var newest = 0.0
        for sub in ["", "/js", "/css", "/src", "/assets"] { for f in (try? fm.contentsOfDirectory(atPath: dir + sub)) ?? [] { if let m = (try? fm.attributesOfItem(atPath: dir + sub + "/" + f))?[.modificationDate] as? Date { newest = max(newest, m.timeIntervalSince1970) } } }
        return "d\(newest)"
    }
    private func take(_ c: NWConnection, _ got: Data) {
        c.receive(minimumIncompleteLength: 1, maximumLength: 65536) { [weak self] d, _, end, err in
            guard let self, let d, err == nil else { return c.cancel() }
            let all = got + d
            guard let s = String(data: all, encoding: .utf8), s.contains("\r\n\r\n") else { return end || all.count > 65536 ? c.cancel() : self.take(c, all) }
            self.answer(c, s)
        }
    }
    private func answer(_ c: NWConnection, _ head: String) {
        let first = head.components(separatedBy: "\r\n")[0].components(separatedBy: " "), h = head.lowercased()
        func send(_ code: String, _ type: String, _ body: Data) {
            let csp = "default-src 'self' data: blob:; script-src 'self' 'unsafe-inline' 'unsafe-eval' blob: https://www.gstatic.com https://cdn.tailwindcss.com https://cdn.jsdelivr.net https://unpkg.com https://cdnjs.cloudflare.com; style-src 'self' 'unsafe-inline' https:; font-src 'self' data: https:; img-src 'self' data: blob: https:; media-src 'self' data: blob:; connect-src 'self'; worker-src 'none'; form-action 'none'; frame-src 'self'"
            let r = "HTTP/1.1 \(code)\r\nContent-Type: \(type)\r\nContent-Length: \(body.count)\r\nCache-Control: no-store\r\nContent-Security-Policy: \(csp)\r\nCross-Origin-Resource-Policy: same-origin\r\nConnection: close\r\n\r\n"
            c.send(content: Data(r.utf8) + body, completion: .contentProcessed { _ in c.cancel() })
        }
        // only this Mac's browser asking for this address; a website cannot reach in
        guard first.count > 1, first[0] == "GET", h.contains("\r\nhost: 127.0.0.1:\(Self.port)\r\n") else { return send("403 Forbidden", "text/plain", Data()) }
        if first[1].hasPrefix("/__v?") { return send("200 OK", "text/plain", Data((path(String(first[1].dropFirst(5))).map(version) ?? "-").utf8)) }
        guard let p = path(first[1]) else { return send("404 Not Found", "text/plain", Data("Nothing here".utf8)) }
        let types = ["html": "text/html; charset=utf-8", "js": "text/javascript; charset=utf-8", "mjs": "text/javascript; charset=utf-8", "css": "text/css; charset=utf-8", "json": "application/json", "webmanifest": "application/json", "svg": "image/svg+xml", "png": "image/png", "jpg": "image/jpeg", "jpeg": "image/jpeg", "gif": "image/gif", "webp": "image/webp", "mp3": "audio/mpeg", "mp4": "video/mp4", "woff2": "font/woff2"]
        let ext = (p as NSString).pathExtension.lowercased(), now = live[p]
        guard ext == "html" else {
            guard let d = FileManager.default.contents(atPath: p) else { return send("404 Not Found", "text/plain", Data()) }
            return send("200 OK", types[ext] ?? "application/octet-stream", d)
        }
        guard let html = now ?? (try? String(contentsOfFile: p, encoding: .utf8)) else { return send("404 Not Found", "text/plain", Data("Not written yet".utf8)) }
        let v = version(p)
        var body = html
        if now != nil {   // still being written: close what is open, so what is there already shows
            for t in ["script", "style"] where body.components(separatedBy: "<\(t)").count > body.components(separatedBy: "</\(t)>").count {
                if t == "script", let r = body.range(of: "<script", options: .backwards) { body = String(body[..<r.lowerBound]) } else { body += "</\(t)>" }
            }
            if let a = body.lastIndex(of: "<"), !body[a...].contains(">") { body = String(body[..<a]) }
        }
        let me = first[1].components(separatedBy: "?")[0]
        body += "\n<script>(()=>{const v=\(js(v)),live=\(now != nil);if(live)sessionStorage.cometLive=1;else if(sessionStorage.cometLive){delete sessionStorage.cometLive;history.scrollRestoration='manual';scrollTo(0,0);setTimeout(()=>{scrollTo(0,0);history.scrollRestoration='auto'},150)}if(live){if(!document.body||!document.body.innerText.trim()&&!document.querySelector('svg,canvas,img')){const d=document.createElement('div');d.textContent='Building your page';d.style.cssText='position:fixed;inset:0;display:grid;place-items:center;font:600 24px ui-rounded,system-ui;color:#8a8a8f';document.documentElement.append(d)}else scrollTo(0,1e9)}const t=setInterval(async()=>{try{const n=await(await fetch('/__v?'+\(js(me)))).text();if(n!==v){clearInterval(t);location.reload()}}catch{}},400)})()</script>"
        send("200 OK", types["html"]!, Data(body.utf8))
    }
    private func js(_ s: String) -> String { String(data: (try? JSONSerialization.data(withJSONObject: [s])) ?? Data("[\"\"]".utf8), encoding: .utf8)!.replacingOccurrences(of: "<", with: "\\u003c") + "[0]" }
}

// MARK: what to open for each thing the agent does
final class Guide {
    private let preview = Preview()
    private var queue: [(key: String, line: String)] = [], done = Set<String>(), p: Process?, running = false, opened = false, page: String?, ending = false, seq = 0
    private var cwd = NSHomeDirectory(), tools: [String: (name: String, dir: String?, cmd: String, file: String?)] = [:], back: String?, lastApp: String?
    var onSee: (String, String, String) -> Void = { _, _, _ in }   // what was opened, for the phone's peek
    var enabled: Bool { get { prefs.object(forKey: "showWork") as? Bool ?? true } set { prefs.set(newValue, forKey: "showWork"); if !newValue { stop() } } }

    init() {
        lastApp = NSWorkspace.shared.frontmostApplication?.bundleIdentifier
        NSWorkspace.shared.notificationCenter.addObserver(forName: NSWorkspace.didActivateApplicationNotification, object: nil, queue: .main) { [weak self] n in
            guard let self, !self.running, let a = n.userInfo?[NSWorkspace.applicationUserInfoKey] as? NSRunningApplication, a.processIdentifier != getpid() else { return }
            self.lastApp = a.bundleIdentifier
        }
    }
    func begin() { queue = []; done = []; tools = [:]; page = nil; ending = false; cwd = NSHomeDirectory(); if !opened { back = lastApp } }

    static func real(_ p: String, _ cwd: String) -> String {
        var q = p.replacingOccurrences(of: "$HOME", with: NSHomeDirectory())
        if q.hasPrefix("~") { q = (q as NSString).expandingTildeInPath }
        return ((q.hasPrefix("/") ? q : cwd + "/" + q) as NSString).standardizingPath
    }
    static func isDir(_ p: String) -> Bool { var d: ObjCBool = false; return FileManager.default.fileExists(atPath: p, isDirectory: &d) && d.boolValue }
    // places a person would open; not the Mac's insides or an agent's own scraps
    static func shown(_ p: String) -> Bool { !p.contains("/.") && !p.hasPrefix(NSHomeDirectory() + "/Library") && p != "/" && !["/tmp", "/private/tmp"].contains(p) && !["/tmp", "/private/tmp"].contains((p as NSString).deletingLastPathComponent + (isDir(p) ? "/" : "")) && !p.contains("comet-look") && !p.contains("/node_modules") }

    // One shell command, cut into words the way the shell would.
    static func words(_ c: String) -> [[String]] {
        var out: [[String]] = [[]], w = "", has = false, q: Character?, esc = false
        func word() { if has { out[out.count - 1].append(w) }; w = ""; has = false }
        for ch in c {
            if esc { w.append(ch); has = true; esc = false; continue }
            if ch == "\\", q != "'" { esc = true; continue }
            if let k = q { if ch == k { q = nil } else { w.append(ch) }; continue }
            if ch == "'" || ch == "\"" { q = ch; has = true; continue }
            if ";|&\n()".contains(ch) { word(); if !out[out.count - 1].isEmpty { out.append([]) }; continue }
            if ch.isWhitespace { word(); continue }
            w.append(ch); has = true
        }
        word(); return out.filter { !$0.isEmpty }
    }
    static func github(_ dir: String) -> String? {
        let g = Process(), o = Pipe(); g.executableURL = URL(fileURLWithPath: "/usr/bin/git"); g.arguments = ["-C", dir, "config", "remote.origin.url"]; g.standardOutput = o; g.standardError = FileHandle.nullDevice
        guard (try? g.run()) != nil else { return nil }
        let s = String(data: o.fileHandleForReading.readDataToEndOfFile(), encoding: .utf8) ?? ""; g.waitUntilExit()
        guard let r = s.range(of: #"github\.com[:/][\w.-]+/[\w.-]+"#, options: .regularExpression) else { return nil }
        return "https://" + s[r].replacingOccurrences(of: "github.com:", with: "github.com/").replacingOccurrences(of: #"\.git$"#, with: "", options: .regularExpression)
    }
    enum Sight: Equatable { case hands, folder(String), file(String), page(String), site(String), pushed(String) }
    static func shell(_ cmd: String, _ cwd: inout String) -> [Sight] {
        if cmd.range(of: #"skydive|screencapture|cliclick"#, options: .regularExpression) != nil { return [.hands] }
        var out: [Sight] = [], dirs: [String] = []
        for g in words(cmd) {
            var g = g; while let f = g.first, f == "{" || f.contains("=") && !f.hasPrefix("-") { g.removeFirst() }
            guard let prog = g.first.map({ ($0 as NSString).lastPathComponent }) else { continue }
            let rest = Array(g.dropFirst()), plain = rest.filter { !$0.hasPrefix("-") && !$0.contains(">") }
            let there = plain.map { real($0, cwd) }.filter { FileManager.default.fileExists(atPath: $0) }
            switch prog {
            case "cd": if let d = plain.first.map({ real($0, cwd) }), isDir(d) { cwd = d }
            case "ls", "find", "tree", "fd", "grep", "rg", "egrep", "ag":
                let d = there.map { isDir($0) ? $0 : ($0 as NSString).deletingLastPathComponent }
                let deep = prog == "rg" || prog == "find" || prog == "tree" || rest.contains { $0.range(of: #"^-[a-zA-Z]*[rR]"#, options: .regularExpression) != nil }
                if !d.isEmpty { dirs += d } else if deep || (prog == "ls" && plain.isEmpty) { dirs.append(cwd) }
            case "cat", "head", "tail", "sed", "less", "bat": if let f = there.first(where: { !isDir($0) }) { out.append(.file(f)) }
            case "git" where rest.contains("push"): out.append(.pushed(rest.firstIndex(of: "-C").flatMap { $0 + 1 < rest.count ? real(rest[$0 + 1], cwd) : nil } ?? cwd))
            case "gh":   // runs are not opened as a list: a push opens its own run
                guard let u = github(cwd), plain.first != "run" else { break }
                out.append(.site(u + (["pr": "/pulls", "issue": "/issues", "release": "/releases", "repo": ""][plain.first ?? ""] ?? "/actions")))
            case "curl", "wget":
                // a plain look at a page, nothing with keys, data or an API
                if !rest.contains(where: { ["-X", "-d", "-H", "-u", "-F", "--header", "--request"].contains($0) || $0.hasPrefix("--data") }), let u = plain.first(where: { $0.hasPrefix("http") }), let h = URL(string: u)?.host, !h.hasPrefix("api."), !u.contains("/api/"), !u.contains("?"), h != "127.0.0.1", h != "localhost" { out.append(.site(u)) }
            default: break
            }
        }
        // several folders: the one that holds them all
        let common = dirs.dropFirst().reduce(dirs.first?.components(separatedBy: "/") ?? []) { a, b in zip(a, b.components(separatedBy: "/")).prefix { $0 == $1 }.map { $0.0 } }
        if let d = common.count > 3 ? common.joined(separator: "/") : dirs.first { out.insert(.folder(d), at: 0) }
        return out
    }
    static func sights(_ tool: String, _ i: [String: Any], _ cwd: inout String) -> [Sight] {
        func str(_ ks: String...) -> String { ks.lazy.compactMap { i[$0] as? String }.first { !$0.isEmpty } ?? "" }
        let raw = str("file_path", "Path", "AbsolutePath", "TargetFile", "path", "SearchPath", "SearchDirectory", "DirectoryPath"), full = raw.isEmpty ? cwd : real(raw, cwd)
        switch tool.components(separatedBy: "__").last?.lowercased() ?? "" {
        case "read", "read_file", "view_file": return [isDir(full) ? .folder(full) : .file(full)]
        case "write", "write_file", "write_to_file", "edit", "multiedit", "edit_file", "replace_file_content", "multi_replace_file_content": return [full.hasSuffix(".html") ? .page(full) : .file(full)]
        case "grep", "grep_search", "glob", "find_by_name", "list_dir": return [.folder(isDir(full) ? full : (full as NSString).deletingLastPathComponent)]
        case "bash", "run_command": return shell(str("command", "CommandLine"), &cwd)
        case "websearch", "search_web": return [.site("https://www.google.com/search?q=" + (str("query", "Query").addingPercentEncoding(withAllowedCharacters: .alphanumerics.union(.init(charactersIn: " "))) ?? "").replacingOccurrences(of: " ", with: "+"))]
        case "webfetch", "read_url_content", "open_browser_url", "read_browser_page": let u = str("url", "Url"); return u.hasPrefix("http") ? [.site(u)] : []
        case let n where n.hasPrefix("browser_") || n.contains("chrome"): return [.hands]
        default: return []
        }
    }

    // MARK: following along
    func work(_ e: [String: Any]) {
        guard enabled, let t = e["t"] as? String else { return }
        let id = e["id"] as? String ?? ""
        switch t {
        case "write":   // a page still being written shows up in Chrome as it grows
            let f = Self.real(e["path"] as? String ?? "", cwd), text = e["text"] as? String ?? ""
            guard f.hasSuffix(".html"), Self.shown(f), text.count > 200 else { return }
            preview.writing(f, text); show(page: f)
        case "tool":
            let input = e["input"] as? [String: Any] ?? [:], name = e["name"] as? String ?? ""
            var dir: String?, file: String?
            for x in Self.sights(name, input, &cwd) {
                switch x {
                case .hands: hands()
                case .folder(let d): if Self.shown(d) { dir = d; add("folder \(d)", "folder \"\(d)\"") }
                case .file(let f):
                    file = f
                    guard Self.shown(f), !Private.file(f), FileManager.default.fileExists(atPath: f) else { break }
                    let ext = (f as NSString).pathExtension.lowercased()
                    if ext == "html" { show(page: f, built: false) }
                    else if ["png", "jpg", "jpeg", "gif", "webp", "heic", "pdf", "mp4", "mov"].contains(ext) { add("look \(f)", "look \"\(f)\"") }
                    else { pick(f) }
                case .page(let f): file = f; if Self.shown(f), FileManager.default.fileExists(atPath: f) { show(page: f) }
                case .site(let u): add("page \(u)", "page \"\(u)\"" + (u.contains("google.com/search") ? " --text" : ""))
                case .pushed: break   // once it is through
                }
            }
            tools[id] = (name.lowercased(), dir, input["command"] as? String ?? input["CommandLine"] as? String ?? "", file)
        case "done":
            guard let k = tools.removeValue(forKey: id) else { return }
            if let f = k.file { preview.writing(f, nil) }
            if e["failed"] as? Bool == true { return }
            if let f = k.file, k.cmd.isEmpty, !k.name.contains("read"), !k.name.contains("view"), Self.shown(f), !Private.file(f), FileManager.default.fileExists(atPath: f) { f.hasSuffix(".html") ? show(page: f) : pick(f) }
            if !k.cmd.isEmpty { var c = cwd; for case .pushed(let d) in Self.shell(k.cmd, &c) { deploy(d) } }
            if let d = k.dir, let hit = Self.found(e["out"] as? String ?? "", in: d) { add("folder \(d) \(hit)", "folder \"\(d)\" \"\(hit)\"", replacing: "folder \(d)") }
        default: break
        }
    }
    static func output(_ tool: String, _ args: [String], in dir: String) -> String {
        let p = Process(), o = Pipe(); p.executableURL = URL(fileURLWithPath: tool); p.arguments = args; p.currentDirectoryURL = URL(fileURLWithPath: dir)
        p.standardOutput = o; p.standardError = FileHandle.nullDevice
        guard (try? p.run()) != nil else { return "" }
        let d = o.fileHandleForReading.readDataToEndOfFile(); p.waitUntilExit()
        return (String(data: d, encoding: .utf8) ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
    }
    // After a push: the run of that very commit, not the list of all runs. GitHub takes a moment to make it.
    private func deploy(_ dir: String) {
        DispatchQueue.global().async { [weak self] in
            let sha = Self.output("/usr/bin/git", ["rev-parse", "HEAD"], in: dir)
            guard !sha.isEmpty, let repo = Self.github(dir) else { return }
            let gh = ["/opt/homebrew/bin/gh", "/usr/local/bin/gh"].first { FileManager.default.isExecutableFile(atPath: $0) }
            var url = ""
            for i in 0..<10 where url.isEmpty && gh != nil {
                if i > 0 { Thread.sleep(forTimeInterval: 2) }
                url = Self.output(gh!, ["run", "list", "--commit", sha, "-L", "1", "--json", "url", "-q", ".[0].url"], in: dir)
            }
            let page = url.hasPrefix("https://") ? url : repo + "/commit/" + sha   // no run: the commit itself
            DispatchQueue.main.async { self?.add("page \(page)", "page \"\(page)\"") }
        }
    }
    // The one thing a search found, when it is clearly one: that is what a person would click.
    static func found(_ out: String, in dir: String) -> String? {
        var n: [String: Int] = [:]
        for l in out.replacingOccurrences(of: "\r", with: "").components(separatedBy: "\n").prefix(2000) where !l.isEmpty {
            var p = l.components(separatedBy: ":")[0].trimmingCharacters(in: .whitespaces)
            if p.hasPrefix(dir + "/") { p = String(p.dropFirst(dir.count + 1)) }
            while p.hasPrefix("./") { p = String(p.dropFirst(2)) }
            guard p.contains("/") || l.contains(":"), !p.hasPrefix("/"), !p.isEmpty, !p.contains("/."), !p.hasPrefix("."), FileManager.default.fileExists(atPath: dir + "/" + p) else { continue }
            n[p.components(separatedBy: "/")[0], default: 0] += 1
        }
        return n.count <= 3 ? n.max { $0.value < $1.value }?.key : nil
    }
    private func pick(_ f: String) { let d = (f as NSString).deletingLastPathComponent; add("folder \(d) \(f)", "folder \"\(d)\" \"\((f as NSString).lastPathComponent)\"", replacing: "folder \(d)") }
    private func show(page f: String, built: Bool = true) { if built { page = f }; let u = preview.address(f); add("page \(u)", "page \"\(u)\"") }

    // MARK: one look at a time
    private func add(_ key: String, _ line: String, replacing old: String? = nil) {
        guard !line.contains("\n"), !done.contains(key) else { return }
        done.insert(key); see(line)
        if let old { queue.removeAll { $0.key == old } }
        // the agent is far ahead: keep the pages and the latest folder
        if queue.count > 2, let i = queue.firstIndex(where: { $0.key.hasPrefix("folder") }) { queue.remove(at: i) }
        queue.append((key, line)); next()
    }
    private func see(_ line: String) {
        let q = line.components(separatedBy: "\""), what = q.count > 1 ? q[1] : "", last = q.count > 3 ? q[3] : what, name = (last as NSString).lastPathComponent
        if line.hasPrefix("folder") { return onSee("Opened \(name) in Finder", "folder", name) }
        if line.hasPrefix("look") { return onSee("Looked at \(name)", "look", name) }
        guard let u = URLComponents(string: what), let host = u.host else { return }
        if host.contains("google."), let s = u.queryItems?.first(where: { $0.name == "q" })?.value { return onSee("Searched for \u{201C}\(s)\u{201D}", "page", s) }
        let site = ["127.0.0.1", "localhost"].contains(host) ? (u.path as NSString).lastPathComponent : host.replacingOccurrences(of: "www.", with: "")
        onSee("Opened \(site)", "page", site)
    }
    private func next() {
        guard !running, !queue.isEmpty else { return }
        run([queue.removeFirst().line]) { [weak self] in
            guard let self else { return }
            if self.queue.isEmpty, self.ending { self.wrapUp() } else { self.next() }
        }
    }
    private func run(_ lines: [String], _ then: @escaping () -> Void) {
        let c = Process(), i = Pipe(), e = Pipe(); c.executableURL = URL(fileURLWithPath: sky); c.arguments = ["run"]; c.standardInput = i; c.standardOutput = FileHandle.nullDevice; c.standardError = e
        var env = ProcessInfo.processInfo.environment; env["SKYDIVE_GUIDE"] = "1"; c.environment = env
        seq += 1; let me = seq
        c.terminationHandler = { [weak self] x in
            let why = String(data: e.fileHandleForReading.availableData.prefix(300), encoding: .utf8) ?? ""
            DispatchQueue.main.async {
                guard let self, self.seq == me else { return }
                self.running = false; self.p = nil
                note(x.terminationStatus == 0 ? "showed: \(lines[0].prefix(120))" : "not shown: \(why.replacingOccurrences(of: "\n", with: " ").prefix(200))"); then()
            }
        }
        do { try c.run() } catch { return }
        running = true; opened = true; p = c
        i.fileHandleForWriting.write(Data((lines + [""]).joined(separator: "\n").utf8)); try? i.fileHandleForWriting.close()
    }
    // The agent takes the mouse itself: let go at once.
    private func hands() { queue = []; halt() }
    private func halt() { seq += 1; p?.terminate(); p = nil; running = false }
    // The answer is there: a last look through a page that was built, which stays open; everything else is closed.
    func finish() {
        // the agent may have opened pages itself with the same moves; those close too
        guard enabled, opened || running || !queue.isEmpty || FileManager.default.fileExists(atPath: NSTemporaryDirectory() + "skydive-tour.json") else { return }
        ending = true; if queue.count > 2 { queue = Array(queue.suffix(2)) }; if queue.isEmpty, !running { wrapUp() } }
    private func wrapUp() {
        ending = false
        let first = page.map { "page \"\(preview.address($0))\" --text" } ?? "sleep 2.5"
        run([first, "tidy \(page == nil ? "close" : "keep") \(back ?? "")", "done"]) {}
        opened = false; page = nil
    }
    func stop() { queue = []; ending = false; halt(); opened = false }
}
