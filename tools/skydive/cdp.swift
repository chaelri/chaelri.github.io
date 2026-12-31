// Phase 3: Pure-Swift Chrome DevTools Protocol (CDP) background browser bridge.
// Runs real clicks, scrolling, typing, reads, and screenshots inside Chrome with zero cursor movement or focus steal.
// Isolated profile uses --headless=new --mute-audio and auto-closes after 5 minutes idle.
import AppKit
import Darwin
import Foundation

private let chromeBin = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
private let bgChromeDir = NSHomeDirectory() + "/Library/Caches/Skydive/bg-chrome"
private let bgStateFile = bgChromeDir + "/state.json"
private let mainChromeDir = NSHomeDirectory() + "/Library/Application Support/Google/Chrome"

private struct CDPState: Codable {
    var pid: Int32
    var port: Int
    var targetId: String?
    var lastUsed: Double
    var reaperPid: Int32?
}

private func httpJSON(_ urlStr: String, method: String = "GET", timeout: TimeInterval = 2.0) -> Any? {
    guard let url = URL(string: urlStr) else { return nil }
    var req = URLRequest(url: url, timeoutInterval: timeout)
    req.httpMethod = method
    let sem = DispatchSemaphore(value: 0)
    var out: Any?
    URLSession.shared.dataTask(with: req) { data, _, _ in
        if let data { out = try? JSONSerialization.jsonObject(with: data) }
        sem.signal()
    }.resume()
    _ = sem.wait(timeout: .now() + timeout + 0.3)
    return out
}

private func loadState() -> CDPState? {
    guard let d = try? Data(contentsOf: URL(fileURLWithPath: bgStateFile)) else { return nil }
    return try? JSONDecoder().decode(CDPState.self, from: d)
}

private func saveState(_ s: CDPState) {
    try? FileManager.default.createDirectory(atPath: bgChromeDir, withIntermediateDirectories: true)
    if let d = try? JSONEncoder().encode(s) {
        try? d.write(to: URL(fileURLWithPath: bgStateFile), options: .atomic)
    }
}

private func isAlive(_ pid: Int32) -> Bool { pid > 1 && kill(pid, 0) == 0 }

func cdpHasRunningBG() -> Bool {
    guard let s = loadState(), isAlive(s.pid) else { return false }
    return httpJSON("http://127.0.0.1:\(s.port)/json/version", timeout: 0.6) != nil
}

func cdpClose() {
    if let s = loadState() {
        if let rpid = s.reaperPid, isAlive(rpid) {
            kill(-rpid, SIGTERM)
            kill(rpid, SIGTERM)
        }
        if isAlive(s.pid) {
            kill(s.pid, SIGTERM)
            for _ in 0..<15 { if !isAlive(s.pid) { break }; usleep(40000) }
            if isAlive(s.pid) { kill(s.pid, SIGKILL) }
        }
        try? FileManager.default.removeItem(atPath: bgStateFile)
    }
    // Pre-sweep any orphan headless Chrome tied strictly to our isolated bg-chrome profile.
    let p = Process()
    p.executableURL = URL(fileURLWithPath: "/usr/bin/pkill")
    p.arguments = ["-f", "--user-data-dir=\(bgChromeDir)"]
    p.standardOutput = FileHandle.nullDevice; p.standardError = FileHandle.nullDevice
    try? p.run(); p.waitUntilExit()
}

private func spawnDetached(_ path: String, _ args: [String]) throws -> pid_t {
    var at: posix_spawnattr_t?; posix_spawnattr_init(&at)
    defer { posix_spawnattr_destroy(&at) }
    posix_spawnattr_setflags(&at, Int16(POSIX_SPAWN_SETSID))
    var fa: posix_spawn_file_actions_t?; posix_spawn_file_actions_init(&fa)
    defer { posix_spawn_file_actions_destroy(&fa) }
    for fd in 0...2 { posix_spawn_file_actions_addopen(&fa, Int32(fd), "/dev/null", O_RDWR, 0) }
    let full = [path] + args
    var argv = full.map { strdup($0) } + [nil]
    defer { for p in argv where p != nil { free(p) } }
    var pid: pid_t = 0
    let rc = posix_spawn(&pid, path, &fa, &at, &argv, environ)
    guard rc == 0 else { throw Fail(msg: "failed to spawn \(path): errno \(rc)") }
    return pid
}

private func startIdleReaper(pid: pid_t) -> pid_t? {
    // Auto-terminates the isolated background Chrome after 5 minutes of inactivity.
    let script = """
    while kill -0 \(pid) 2>/dev/null; do
      sleep 30
      [ -f "\(bgStateFile)" ] || { kill \(pid) 2>/dev/null; exit 0; }
      age=$(/usr/bin/python3 -c 'import json,time,sys; d=json.load(open(sys.argv[1])); print(int(time.time()-d.get("lastUsed",0)))' "\(bgStateFile)" 2>/dev/null || echo 999)
      if [ "$age" -ge 300 ]; then kill \(pid) 2>/dev/null; rm -f "\(bgStateFile)"; exit 0; fi
    done
    """
    return try? spawnDetached("/bin/sh", ["-c", script])
}

private func cdpEndpoint() throws -> (port: Int, targetId: String?) {
    if cdpProfile == "main" {
        let portFile = mainChromeDir + "/DevToolsActivePort"
        guard let raw = try? String(contentsOfFile: portFile, encoding: .utf8),
              let first = raw.components(separatedBy: .newlines).first,
              let port = Int(first.trimmingCharacters(in: .whitespaces)),
              httpJSON("http://127.0.0.1:\(port)/json/version", timeout: 1.0) != nil else {
            throw Fail(msg: "REFUSED (browser_requires_setup): main Chrome has no active DevToolsActivePort. Use default --cdp (isolated background Chrome) or start Chrome with --remote-debugging-port.")
        }
        return (port, nil)
    }
    if var s = loadState(), isAlive(s.pid), httpJSON("http://127.0.0.1:\(s.port)/json/version", timeout: 0.8) != nil {
        s.lastUsed = Date().timeIntervalSince1970
        saveState(s)
        return (s.port, s.targetId)
    }
    cdpClose()
    guard FileManager.default.isExecutableFile(atPath: chromeBin) else {
        throw Fail(msg: "Google Chrome binary not found at \(chromeBin)")
    }
    try FileManager.default.createDirectory(atPath: bgChromeDir, withIntermediateDirectories: true)
    let portFile = bgChromeDir + "/DevToolsActivePort"
    try? FileManager.default.removeItem(atPath: portFile)
    let args = [
        "--headless=new",
        "--mute-audio",
        "--no-first-run",
        "--no-default-browser-check",
        "--disable-background-timer-throttling",
        "--disable-renderer-backgrounding",
        "--window-size=1280,900",
        "--remote-debugging-port=0",
        "--user-data-dir=\(bgChromeDir)",
        "about:blank",
    ]
    let pid = try spawnDetached(chromeBin, args)
    var foundPort: Int?
    let deadline = Date().addingTimeInterval(8.0)
    while Date() < deadline {
        if let raw = try? String(contentsOfFile: portFile, encoding: .utf8),
           let first = raw.components(separatedBy: .newlines).first,
           let p = Int(first.trimmingCharacters(in: .whitespaces)), p > 0,
           httpJSON("http://127.0.0.1:\(p)/json/version", timeout: 0.6) != nil {
            foundPort = p
            break
        }
        usleep(80000)
    }
    guard let port = foundPort else {
        kill(pid, SIGKILL)
        throw Fail(msg: "background Chrome did not open a CDP port within 8s")
    }
    let rpid = startIdleReaper(pid: pid)
    saveState(CDPState(pid: pid, port: port, targetId: nil, lastUsed: Date().timeIntervalSince1970, reaperPid: rpid))
    return (port, nil)
}

private struct CDPTarget {
    let id: String
    let title: String
    let url: String
    let wsUrl: String
}

private func cdpPageTargets(port: Int) throws -> [CDPTarget] {
    guard let arr = httpJSON("http://127.0.0.1:\(port)/json/list", timeout: 2.0) as? [[String: Any]] else {
        throw Fail(msg: "could not list background Chrome tabs on port \(port)")
    }
    return arr.compactMap { o in
        guard (o["type"] as? String) == "page",
              let id = o["id"] as? String,
              let ws = o["webSocketDebuggerUrl"] as? String else { return nil }
        return CDPTarget(id: id, title: (o["title"] as? String) ?? "", url: (o["url"] as? String) ?? "", wsUrl: ws)
    }
}

private func activeTarget(port: Int, preferredId: String?) throws -> CDPTarget {
    let pages = try cdpPageTargets(port: port)
    if let preferredId, let hit = pages.first(where: { $0.id == preferredId }) { return hit }
    if let w = windowTitle?.lowercased(), let hit = pages.first(where: { $0.title.lowercased().contains(w) || $0.url.lowercased().contains(w) }) { return hit }
    if let first = pages.first { return first }
    // Open a blank tab if none exist
    if let created = httpJSON("http://127.0.0.1:\(port)/json/new?about:blank", method: "PUT", timeout: 2.0) as? [String: Any],
       let id = created["id"] as? String, let ws = created["webSocketDebuggerUrl"] as? String {
        return CDPTarget(id: id, title: "", url: "about:blank", wsUrl: ws)
    }
    throw Fail(msg: "background Chrome has no page target")
}

private final class CDPSession {
    private let task: URLSessionWebSocketTask
    private var nextId = 1

    init(wsUrl: String) throws {
        guard let url = URL(string: wsUrl) else { throw Fail(msg: "invalid CDP websocket url: \(wsUrl)") }
        task = URLSession.shared.webSocketTask(with: url)
        task.maximumMessageSize = 32 * 1024 * 1024
        task.resume()
    }

    deinit {
        task.cancel(with: .normalClosure, reason: nil)
    }

    @discardableResult
    func call(_ method: String, _ params: [String: Any] = [:], timeout: TimeInterval = 15.0) throws -> [String: Any] {
        let id = nextId; nextId += 1
        let payload: [String: Any] = ["id": id, "method": method, "params": params]
        let data = try JSONSerialization.data(withJSONObject: payload)
        let text = String(decoding: data, as: UTF8.self)
        let sendSem = DispatchSemaphore(value: 0)
        var sendErr: Error?
        task.send(.string(text)) { err in sendErr = err; sendSem.signal() }
        if sendSem.wait(timeout: .now() + timeout) == .timedOut { throw Fail(msg: "CDP send timeout: \(method)") }
        if let sendErr { throw Fail(msg: "CDP send failed (\(method)): \(sendErr.localizedDescription)") }

        let deadline = Date().addingTimeInterval(timeout)
        while Date() < deadline {
            let rem = max(0.1, deadline.timeIntervalSinceNow)
            let recvSem = DispatchSemaphore(value: 0)
            var gotMsg: URLSessionWebSocketTask.Message?
            var recvErr: Error?
            task.receive { res in
                switch res {
                case .success(let m): gotMsg = m
                case .failure(let e): recvErr = e
                }
                recvSem.signal()
            }
            if recvSem.wait(timeout: .now() + rem) == .timedOut { throw Fail(msg: "CDP response timeout: \(method)") }
            if let recvErr { throw Fail(msg: "CDP receive failed (\(method)): \(recvErr.localizedDescription)") }
            guard let gotMsg else { continue }
            let rawData: Data
            switch gotMsg {
            case .string(let s): rawData = Data(s.utf8)
            case .data(let d): rawData = d
            @unknown default: continue
            }
            guard let obj = (try? JSONSerialization.jsonObject(with: rawData)) as? [String: Any] else { continue }
            guard let respId = obj["id"] as? Int, respId == id else { continue }
            if let err = obj["error"] as? [String: Any] {
                throw Fail(msg: "CDP error in \(method): \((err["message"] as? String) ?? "\(err)")")
            }
            return (obj["result"] as? [String: Any]) ?? [:]
        }
        throw Fail(msg: "CDP timed out waiting for \(method)")
    }

    func eval(_ expr: String, awaitPromise: Bool = false) throws -> Any? {
        let res = try call("Runtime.evaluate", [
            "expression": expr,
            "returnByValue": true,
            "awaitPromise": awaitPromise,
        ])
        if let exc = res["exceptionDetails"] as? [String: Any] {
            let txt = (exc["text"] as? String) ?? "JS exception"
            throw Fail(msg: "CDP eval failed: \(txt)")
        }
        return (res["result"] as? [String: Any])?["value"]
    }
}

private func withCDP<T>(_ body: (CDPSession, Int, CDPTarget) throws -> T) throws -> T {
    let (port, pref) = try cdpEndpoint()
    let target = try activeTarget(port: port, preferredId: pref)
    if cdpProfile == "bg", var s = loadState() {
        s.targetId = target.id
        s.lastUsed = Date().timeIntervalSince1970
        saveState(s)
    }
    let session = try CDPSession(wsUrl: target.wsUrl)
    return try body(session, port, target)
}

private func jsQuote(_ s: String) -> String {
    guard let d = try? JSONSerialization.data(withJSONObject: [s]),
          let arr = String(data: d, encoding: .utf8),
          arr.count >= 2 else { return "\"\"" }
    return String(arr.dropFirst().dropLast())
}

// MARK: CDP DOM queries & actions (parity with Skydive verbs + LOCKED safety)

private struct CDPHit {
    let role: String
    let label: String
    let x: Double; let y: Double; let w: Double; let h: Double
    let exact: Bool
    let editable: Bool
    let idx: Int
}

private func cdpFindHits(_ s: CDPSession, _ query: String, role: String?) throws -> [CDPHit] {
    let js = """
    (() => {
      const q = \(jsQuote(query.lowercased()));
      const wantRole = \(role.map { jsQuote($0.lowercased()) } ?? "null");
      const roleOf = el => {
        const ar = (el.getAttribute('role') || '').toLowerCase();
        const tag = el.tagName.toLowerCase();
        const type = (el.getAttribute('type') || '').toLowerCase();
        if (ar === 'button' || tag === 'button' || (tag === 'input' && ['button','submit','reset'].includes(type))) return 'AXButton';
        if (ar === 'link' || (tag === 'a' && el.hasAttribute('href'))) return 'AXLink';
        if (ar === 'checkbox' || (tag === 'input' && type === 'checkbox')) return 'AXCheckBox';
        if (ar === 'radio' || (tag === 'input' && type === 'radio')) return 'AXRadioButton';
        if (ar === 'tab') return 'AXTab';
        if (ar === 'menuitem') return 'AXMenuItem';
        if (ar === 'combobox' || tag === 'select') return 'AXComboBox';
        if (tag === 'textarea' || el.isContentEditable) return 'AXTextArea';
        if (ar === 'textbox' || ar === 'searchbox' || (tag === 'input' && !['hidden','checkbox','radio','button','submit','reset'].includes(type))) return 'AXTextField';
        if (/^h[1-6]$/.test(tag) || ar === 'heading') return 'AXHeading';
        return 'AXStaticText';
      };
      const actionable = new Set(['AXButton','AXLink','AXTextField','AXTextArea','AXMenuItem','AXCheckBox','AXRadioButton','AXComboBox','AXTab']);
      const isEditable = r => r === 'AXTextField' || r === 'AXTextArea' || r === 'AXComboBox';
      const labelOf = el => {
        const bits = [];
        const aria = el.getAttribute('aria-label'); if (aria) bits.push(aria);
        const ph = el.getAttribute('placeholder'); if (ph) bits.push(ph);
        const title = el.getAttribute('title'); if (title) bits.push(title);
        if (el.id) {
          const lb = document.querySelector('label[for="' + CSS.escape(el.id) + '"]');
          if (lb && lb.innerText) bits.push(lb.innerText);
        }
        const wrap = el.closest('label');
        if (wrap && wrap.innerText && isEditable(roleOf(el))) bits.push(wrap.innerText);
        if (typeof el.value === 'string' && el.value && el.type !== 'password') bits.push(el.value);
        const txt = (el.innerText || el.textContent || '').replace(/\\s+/g, ' ').trim();
        if (txt && txt.length <= 200) bits.push(txt);
        return bits.map(x => x.replace(/\\s+/g, ' ').trim()).filter(Boolean);
      };
      const visible = el => {
        const st = getComputedStyle(el);
        if (st.display === 'none' || st.visibility === 'hidden' || parseFloat(st.opacity) === 0) return false;
        const r = el.getBoundingClientRect();
        return r.width > 1 && r.height > 1;
      };
      const all = Array.from(document.querySelectorAll('a,button,input,textarea,select,[role],[contenteditable],h1,h2,h3,h4,h5,h6,p,span,div,li,label'));
      window.__skyNodes = [];
      let hits = [];
      const seen = new Set();
      for (const el of all) {
        if (!visible(el)) continue;
        const r = roleOf(el);
        if (wantRole && r.toLowerCase() !== wantRole && r.toLowerCase() !== 'ax' + wantRole) continue;
        const labels = labelOf(el);
        let best = labels.find(l => l.toLowerCase() === q) || labels.find(l => l.toLowerCase().includes(q));
        if (!best) continue;
        const rect = el.getBoundingClientRect();
        const key = r + '|' + best + '|' + Math.round(rect.left) + ',' + Math.round(rect.top);
        if (seen.has(key)) continue;
        seen.add(key);
        const idx = window.__skyNodes.push(el) - 1;
        hits.push({
          role: r, label: best.slice(0, 120),
          x: rect.left, y: rect.top, w: rect.width, h: rect.height,
          exact: best.toLowerCase() === q, editable: isEditable(r), idx
        });
      }
      if (hits.some(h => actionable.has(h.role))) hits = hits.filter(h => actionable.has(h.role));
      if (hits.some(h => h.exact)) hits = hits.filter(h => h.exact);
      return hits.slice(0, 30);
    })()
    """
    guard let arr = try s.eval(js) as? [[String: Any]] else { return [] }
    return arr.compactMap { o in
        guard let role = o["role"] as? String, let label = o["label"] as? String,
              let x = o["x"] as? Double, let y = o["y"] as? Double,
              let w = o["w"] as? Double, let h = o["h"] as? Double,
              let exact = o["exact"] as? Bool, let ed = o["editable"] as? Bool,
              let idx = o["idx"] as? Int else { return nil }
        return CDPHit(role: role, label: label, x: x, y: y, w: w, h: h, exact: exact, editable: ed, idx: idx)
    }
}

private func showCDP(_ h: CDPHit) -> String {
    "\(h.role) \"\(h.label.prefix(60))\" center=\(Int(h.x + h.w / 2)),\(Int(h.y + h.h / 2)) rect=\(Int(h.x)),\(Int(h.y)) \(Int(h.w))x\(Int(h.h))"
}

private func cdpOne(_ s: CDPSession, _ text: String, role: String?, nth: Int?, wait: Double) throws -> CDPHit {
    let hits = try poll(wait) { () -> [CDPHit]? in
        let h = try cdpFindHits(s, text, role: role)
        return h.isEmpty ? nil : h
    } ?? []
    if hits.isEmpty { throw Fail(msg: "not found in background Chrome: \"\(text)\"") }
    if let nth {
        guard nth >= 1, nth <= hits.count else { throw Fail(msg: "only \(hits.count) matches for \"\(text)\"") }
        return hits[nth - 1]
    }
    if hits.count > 1 {
        throw Fail(msg: "\(hits.count) matches for \"\(text)\", add --nth or --role:\n" + hits.prefix(12).enumerated().map { "  \($0 + 1). \(showCDP($1))" }.joined(separator: "\n"))
    }
    return hits[0]
}

private func cdpDispatchClick(_ s: CDPSession, x: Double, y: Double, kind: Press) throws {
    try s.call("Input.dispatchMouseEvent", ["type": "mouseMoved", "x": x, "y": y, "button": "none", "clickCount": 0])
    if kind == .none { return }
    let btn = kind == .right ? "right" : "left"
    let reps = kind == .double ? 2 : 1
    for n in 1...reps {
        try s.call("Input.dispatchMouseEvent", ["type": "mousePressed", "x": x, "y": y, "button": btn, "clickCount": n])
        usleep(18000)
        try s.call("Input.dispatchMouseEvent", ["type": "mouseReleased", "x": x, "y": y, "button": btn, "clickCount": n])
        if n < reps { usleep(35000) }
    }
}

private func cdpKeySpec(_ k: String) -> (key: String, code: String, vk: Int)? {
    switch k {
    case "enter", "return": return ("Enter", "Enter", 13)
    case "tab": return ("Tab", "Tab", 9)
    case "space": return (" ", "Space", 32)
    case "delete": return ("Backspace", "Backspace", 8)
    case "fwddelete": return ("Delete", "Delete", 46)
    case "esc": return ("Escape", "Escape", 27)
    case "left": return ("ArrowLeft", "ArrowLeft", 37)
    case "up": return ("ArrowUp", "ArrowUp", 38)
    case "right": return ("ArrowRight", "ArrowRight", 39)
    case "down": return ("ArrowDown", "ArrowDown", 40)
    case "home": return ("Home", "Home", 36)
    case "end": return ("End", "End", 35)
    case "pageup": return ("PageUp", "PageUp", 33)
    case "pagedown": return ("PageDown", "PageDown", 34)
    default:
        if k.count == 1, let ch = k.first {
            let up = String(ch).uppercased()
            let ascii = Int(up.unicodeScalars.first?.value ?? 0)
            if ch.isLetter { return (String(ch), "Key\(up)", ascii) }
            if ch.isNumber { return (String(ch), "Digit\(ch)", ascii) }
        }
        return nil
    }
}

// MARK: CDP command dispatcher (handles Skydive verbs in --cdp mode)

func runCDP(_ c: String, args a: [String], role: String?, nth: Int?, wait: Double, grid: Bool, text: Bool, onlyNew: Bool) throws {
    func arg(_ n: Int) throws -> String { guard a.count > n else { throw Fail(msg: "\(c) needs more arguments") }; return a[n] }
    func num(_ n: Int) throws -> Double { guard let d = Double(try arg(n)) else { throw Fail(msg: "not a number: \(a[n])") }; return d }

    switch c {
    case "cdp-close":
        cdpClose()
        print("closed background Chrome")
        return

    case "open", "page":
        let target = try arg(1)
        guard target.contains("://") || target.hasPrefix("about:") else {
            throw Fail(msg: "cdp open expects a URL (e.g. https://...)")
        }
        try withCDP { s, _, _ in
            _ = try? s.call("Page.enable")
            _ = try s.call("Page.navigate", ["url": target])
            _ = poll(min(max(wait, 4.0), 15.0)) { () -> Bool? in
                guard let st = (try? s.eval("document.readyState")) as? String else { return nil }
                return st == "complete" || st == "interactive" ? true : nil
            }
            // Give SPAs / Firebase pages a brief settle for initial text hydration (exits fast once text is stable).
            var prevLen = -1, stable = 0
            let hydrateEnd = Date().addingTimeInterval(1.2)
            while Date() < hydrateEnd {
                let len = ((try? s.eval("document.body ? document.body.innerText.trim().length : 0")) as? Int) ?? 0
                if len > 0, len == prevLen { stable += 1; if stable >= 2 { break } } else { stable = 0 }
                prevLen = len
                usleep(120000)
            }
            let cur = ((try? s.eval("location.href")) as? String) ?? target
            print("opened \(cur) (cdp)")
        }

    case "url":
        try withCDP { s, _, _ in
            if a.count <= 1 {
                print(((try? s.eval("location.href")) as? String) ?? "")
                return
            }
            let want = a[1]
            guard poll(wait, { (((try? s.eval("location.href")) as? String) ?? "").contains(want) ? true : nil }) != nil else {
                let cur = ((try? s.eval("location.href")) as? String) ?? ""
                throw Fail(msg: "page is \(cur), not \"\(want)\"")
            }
            print("url ok \"\(want)\" (cdp)")
        }

    case "read":
        try withCDP { s, _, _ in
            let js = """
            (() => {
              const wantText = \(text ? "true" : "false");
              const vw = window.innerWidth, vh = window.innerHeight;
              const visible = el => {
                const st = getComputedStyle(el);
                if (st.display === 'none' || st.visibility === 'hidden' || parseFloat(st.opacity) === 0) return false;
                const r = el.getBoundingClientRect();
                return r.width > 1 && r.height > 1 && r.bottom >= 0 && r.top <= vh && r.right >= 0 && r.left <= vw;
              };
              const roleOf = el => {
                const ar = (el.getAttribute('role') || '').toLowerCase();
                const tag = el.tagName.toLowerCase();
                const type = (el.getAttribute('type') || '').toLowerCase();
                if (ar === 'button' || tag === 'button' || (tag === 'input' && ['button','submit','reset'].includes(type))) return 'button';
                if (ar === 'link' || (tag === 'a' && el.hasAttribute('href'))) return 'link';
                if (ar === 'checkbox' || (tag === 'input' && type === 'checkbox')) return 'checkbox';
                if (ar === 'radio' || (tag === 'input' && type === 'radio')) return 'radiobutton';
                if (ar === 'tab') return 'tab';
                if (ar === 'combobox' || tag === 'select') return 'combobox';
                if (tag === 'textarea' || el.isContentEditable) return 'textarea';
                if (ar === 'textbox' || ar === 'searchbox' || (tag === 'input' && !['hidden','checkbox','radio','button','submit','reset'].includes(type))) return 'textfield';
                if (/^h[1-6]$/.test(tag) || ar === 'heading') return 'heading';
                return wantText ? 'statictext' : null;
              };
              const order = [], groups = {};
              const add = (k, t) => {
                if (!groups[k]) { order.push(k); groups[k] = []; }
                if (!groups[k].includes(t)) groups[k].push(t);
              };
              const sel = wantText ? 'a,button,input,textarea,select,[role],[contenteditable],h1,h2,h3,h4,h5,h6,p,li,td,th' : 'a,button,input,textarea,select,[role],[contenteditable],h1,h2,h3,h4,h5,h6';
              for (const el of document.querySelectorAll(sel)) {
                if (!visible(el)) continue;
                const k = roleOf(el);
                if (!k) continue;
                let l = (el.getAttribute('aria-label') || el.getAttribute('placeholder') || el.getAttribute('title') || (typeof el.value === 'string' && el.type !== 'password' ? el.value : '') || el.innerText || '').replace(/\\s+/g, ' ').trim();
                if (!l) continue;
                l = l.slice(0, k === 'statictext' ? 300 : 60);
                const tags = [];
                if (k === 'checkbox' || k === 'radiobutton') tags.push(el.checked || el.getAttribute('aria-checked') === 'true' ? 'on' : 'off');
                if (k === 'tab' && el.getAttribute('aria-selected') === 'true') tags.push('on');
                if (el.getAttribute('aria-expanded') === 'true') tags.push('expanded');
                if (el.disabled || el.getAttribute('aria-disabled') === 'true') tags.push('disabled');
                if (tags.length) l += ' [' + tags.join(',') + ']';
                add(k, l);
              }
              return { url: location.href, order, groups };
            })()
            """
            guard let res = try s.eval(js) as? [String: Any] else { throw Fail(msg: "CDP read returned empty") }
            let url = (res["url"] as? String) ?? ""
            var order = (res["order"] as? [String]) ?? []
            let groups = (res["groups"] as? [String: [String]]) ?? [:]
            order = order.filter { !["link", "statictext"].contains($0) } + order.filter { ["link", "statictext"].contains($0) }
            let page = "CDP " + (url.components(separatedBy: CharacterSet(charactersIn: "?#")).first ?? "")
            let seenFile = NSTemporaryDirectory() + "skydive-seen-\(text ? "text" : "plain").json"
            let old = (try? Data(contentsOf: URL(fileURLWithPath: seenFile))).flatMap { try? JSONSerialization.jsonObject(with: $0) } as? [String: Any]
            if let j = try? JSONSerialization.data(withJSONObject: ["page": page, "groups": groups]) { try? j.write(to: URL(fileURLWithPath: seenFile), options: .atomic) }
            var out = url.isEmpty ? [] : ["url: \(url)"]
            if onlyNew, let old, old["page"] as? String == page, let was = old["groups"] as? [String: [String]] {
                for k in order + was.keys.filter({ groups[$0] == nil }).sorted() {
                    let now = groups[k] ?? [], before = was[k] ?? []
                    let added = now.filter { !before.contains($0) }, cut = before.filter { !now.contains($0) }
                    if !added.isEmpty { out.append("+ \(k): " + added.joined(separator: " | ")) }
                    if !cut.isEmpty { out.append("- \(k): " + (cut.count > 8 ? "\(cut.count) gone" : cut.joined(separator: " | "))) }
                }
                if out.count <= 1 { out.append("nothing changed") }
            } else {
                out += order.map { "\($0): " + (groups[$0] ?? []).joined(separator: " | ") }
            }
            let all = out.joined(separator: "\n")
            print(all.count > 4000 ? all.prefix(4000) + "\n... cut at 4000 characters" : all)
        }

    case "find":
        try withCDP { s, _, _ in
            let hits = try cdpFindHits(s, try arg(1), role: role)
            if hits.isEmpty { throw Fail(msg: "not found in background Chrome: \"\(a[1])\"") }
            hits.prefix(30).enumerated().forEach { print("\($0 + 1). \(showCDP($1))") }
        }

    case "wait":
        try withCDP { s, _, _ in
            let h = try cdpOne(s, try arg(1), role: role, nth: nth ?? 1, wait: wait)
            print("found \(showCDP(h)) (cdp)")
        }

    case "assert":
        try withCDP { s, _, _ in
            let t = try arg(1), q = t.lowercased()
            guard try poll(wait, { try cdpFindHits(s, t, role: role).contains { $0.exact && $0.label.lowercased() == q } ? true : nil }) != nil else {
                throw Fail(msg: "assert failed, nothing is labelled exactly \"\(t)\"")
            }
            print("assert ok \"\(t)\" (cdp)")
        }

    case "gone":
        try withCDP { s, _, _ in
            let t = try arg(1)
            guard try poll(wait, { try cdpFindHits(s, t, role: role).isEmpty ? true : nil }) != nil else {
                throw Fail(msg: "still there: \"\(t)\"")
            }
            print("gone \"\(t)\" (cdp)")
        }

    case "click", "press", "dblclick", "rightclick", "hover":
        try withCDP { s, _, _ in
            let h = try cdpOne(s, try arg(1), role: role, nth: nth, wait: wait)
            if c != "hover", c != "rightclick" { try lock([h.label], role: h.role) }
            // Scroll into view and grab fresh viewport center right before clicking
            let pt = try s.eval("""
            (() => {
              const el = window.__skyNodes && window.__skyNodes[\(h.idx)];
              if (!el) return null;
              el.scrollIntoView({block:'center', inline:'center', behavior:'instant'});
              const r = el.getBoundingClientRect();
              return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
            })()
            """) as? [String: Any]
            let x = (pt?["x"] as? Double) ?? (h.x + h.w / 2)
            let y = (pt?["y"] as? Double) ?? (h.y + h.h / 2)
            let kind: Press = c == "rightclick" ? .right : c == "dblclick" ? .double : c == "hover" ? .none : .left
            try cdpDispatchClick(s, x: x, y: y, kind: kind)
            print("\(c) \(showCDP(h)) (cdp)")
        }

    case "clickxy":
        let x = try num(1), y = try num(2)
        try withCDP { s, _, _ in
            if let info = try s.eval("""
            (() => {
              const el = document.elementFromPoint(\(x), \(y));
              if (!el) return null;
              const txt = (el.getAttribute('aria-label') || el.innerText || el.value || '').replace(/\\s+/g,' ').trim();
              return { label: txt, tag: el.tagName.toLowerCase() };
            })()
            """) as? [String: Any], let label = info["label"] as? String, !label.isEmpty {
                try lock([label], role: "AXButton")
            }
            try cdpDispatchClick(s, x: x, y: y, kind: .left)
            print("clicked \(a[1]),\(a[2]) (cdp)")
        }

    case "fill", "set", "insert":
        let label = try arg(1), value = try arg(2)
        try withCDP { s, _, _ in
            let hits = try poll(wait) { () -> [CDPHit]? in
                let h = try cdpFindHits(s, label, role: role).filter { $0.editable }
                return h.isEmpty ? nil : h
            } ?? []
            guard let h = nth.map({ $0 >= 1 && $0 <= hits.count ? hits[$0 - 1] : nil }) ?? (hits.count == 1 ? hits[0] : nil) else {
                throw Fail(msg: hits.isEmpty ? "no text box called \"\(label)\" in background Chrome" : "\(hits.count) boxes match \"\(label)\", add --nth")
            }
            let pt = try s.eval("""
            (() => {
              const el = window.__skyNodes && window.__skyNodes[\(h.idx)];
              if (!el) return null;
              el.scrollIntoView({block:'center', inline:'center', behavior:'instant'});
              el.focus();
              const r = el.getBoundingClientRect();
              return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
            })()
            """) as? [String: Any]
            if let x = pt?["x"] as? Double, let y = pt?["y"] as? Double {
                try cdpDispatchClick(s, x: x, y: y, kind: .left)
            }
            if c != "insert" {
                _ = try s.eval("""
                (() => {
                  const el = window.__skyNodes && window.__skyNodes[\(h.idx)];
                  if (!el) return;
                  if (el.isContentEditable) { el.textContent = ''; }
                  else { el.select && el.select(); el.value = ''; }
                  el.dispatchEvent(new Event('input', {bubbles: true}));
                })()
                """)
            }
            if !value.isEmpty {
                try s.call("Input.insertText", ["text": value])
                _ = try s.eval("""
                (() => {
                  const el = window.__skyNodes && window.__skyNodes[\(h.idx)];
                  if (el) { el.dispatchEvent(new Event('input', {bubbles:true})); el.dispatchEvent(new Event('change', {bubbles:true})); }
                })()
                """)
            }
            let readBack = (try s.eval("""
            (() => {
              const el = window.__skyNodes && window.__skyNodes[\(h.idx)];
              return el ? (el.isContentEditable ? el.textContent : (el.value || '')) : '';
            })()
            """) as? String) ?? ""
            guard value.isEmpty ? readBack.isEmpty : readBack.contains(value) else {
                throw Fail(msg: "CDP \(c) did not stick (box reads \"\(readBack.prefix(60))\")")
            }
            print("\(c == "insert" ? "inserted" : "filled") and read back (cdp)")
        }

    case "type":
        let value = try arg(1)
        if value.contains("\n") { throw Fail(msg: "a line break could send a message; use type, then key shift+enter, then type") }
        try withCDP { s, _, _ in
            let ok = (try s.eval("(() => { const e = document.activeElement; return !!(e && (e.tagName==='INPUT'||e.tagName==='TEXTAREA'||e.isContentEditable)); })()") as? Bool) ?? false
            guard ok else { throw Fail(msg: "no text box is focused in background Chrome; nothing typed") }
            try s.call("Input.insertText", ["text": value])
            print("typed (cdp)")
        }

    case "key":
        let combo = try arg(1)
        var parts = combo.lowercased().split(separator: "+").map(String.init)
        guard let k = parts.popLast(), let spec = cdpKeySpec(k) else { throw Fail(msg: "unknown key: \(combo)") }
        var mods = 0
        for m in parts {
            switch m {
            case "alt", "opt": mods |= 1
            case "ctrl": mods |= 2
            case "cmd": mods |= 4
            case "shift": mods |= 8
            default: throw Fail(msg: "unknown modifier: \(m)")
            }
        }
        try withCDP { s, _, _ in
            // Enforce send-lock parity on Enter/Space in web textareas and focused risky buttons
            if !ownKeys, ["enter", "return", "space"].contains(k), !parts.contains("shift") {
                if let info = try s.eval("""
                (() => {
                  const e = document.activeElement;
                  if (!e) return null;
                  const tag = e.tagName.toLowerCase();
                  return {
                    isArea: tag === 'textarea' || e.isContentEditable,
                    isInput: tag === 'input',
                    label: (e.getAttribute('aria-label') || e.innerText || e.value || '').trim()
                  };
                })()
                """) as? [String: Any] {
                    if (info["isArea"] as? Bool) == true, k != "space" {
                        try lock(["Send with Enter"], role: "AXButton")
                    } else if (info["isInput"] as? Bool) != true, let lbl = info["label"] as? String, !lbl.isEmpty {
                        try lock([lbl], role: "AXButton")
                    }
                }
            }
            var down: [String: Any] = ["type": "rawKeyDown", "modifiers": mods, "key": spec.key, "code": spec.code, "windowsVirtualKeyCode": spec.vk]
            if k == "enter" || k == "return" { down["text"] = "\r" }
            try s.call("Input.dispatchKeyEvent", down)
            usleep(12000)
            try s.call("Input.dispatchKeyEvent", ["type": "keyUp", "modifiers": mods, "key": spec.key, "code": spec.code, "windowsVirtualKeyCode": spec.vk])
            print("key \(combo) (cdp)")
        }

    case "scroll":
        let dir = try arg(1)
        guard ["up", "down"].contains(dir) else { throw Fail(msg: "scroll up|down [points]") }
        let amount = a.count > 2 ? try num(2) : 600
        try withCDP { s, _, _ in
            let dy = dir == "down" ? amount : -amount
            try s.call("Input.dispatchMouseEvent", [
                "type": "mouseWheel",
                "x": 640.0, "y": 450.0,
                "deltaX": 0.0, "deltaY": dy,
            ])
            usleep(120000)
            print("scrolled \(dir) (cdp)")
        }

    case "tabs":
        let (port, pref) = try cdpEndpoint()
        let pages = try cdpPageTargets(port: port)
        let activeId = pref ?? pages.first?.id
        print(pages.map { ($0.id == activeId ? "* " : "  ") + ($0.title.isEmpty ? $0.url : $0.title).prefix(80) }.joined(separator: "\n"))

    case "tab":
        let q = try arg(1).lowercased()
        let (port, _) = try cdpEndpoint()
        let pages = try cdpPageTargets(port: port)
        guard let hit = pages.first(where: { $0.title.lowercased().contains(q) || $0.url.lowercased().contains(q) }) else {
            throw Fail(msg: "no background Chrome tab with \"\(a[1])\"")
        }
        if cdpProfile == "bg", var s = loadState() {
            s.targetId = hit.id; s.lastUsed = Date().timeIntervalSince1970; saveState(s)
        }
        print("tab \(hit.title.isEmpty ? hit.url : hit.title) (cdp)")

    case "shot":
        let out = try arg(1)
        try withCDP { s, _, _ in
            let res = try s.call("Page.captureScreenshot", ["format": "png"])
            guard let b64 = res["data"] as? String, let data = Data(base64Encoded: b64) else {
                throw Fail(msg: "CDP screenshot returned no data")
            }
            if !grid {
                try data.write(to: URL(fileURLWithPath: out), options: .atomic)
                print("\(out) origin=0,0 size=1280x900 (cdp)")
                return
            }
            guard let img = NSImage(data: data) else { throw Fail(msg: "invalid CDP screenshot image") }
            let size = CGSize(width: 1280, height: 900)
            let rep = NSBitmapImageRep(bitmapDataPlanes: nil, pixelsWide: Int(size.width), pixelsHigh: Int(size.height), bitsPerSample: 8, samplesPerPixel: 4, hasAlpha: true, isPlanar: false, colorSpaceName: .deviceRGB, bytesPerRow: 0, bitsPerPixel: 0)!
            NSGraphicsContext.current = NSGraphicsContext(bitmapImageRep: rep)
            img.draw(in: CGRect(origin: .zero, size: size))
            let at: [NSAttributedString.Key: Any] = [.font: NSFont.boldSystemFont(ofSize: 10), .foregroundColor: NSColor.white, .backgroundColor: NSColor.red]
            let line = NSColor.red.withAlphaComponent(0.45)
            var x: CGFloat = 100
            while x < size.width { line.setFill(); CGRect(x: x, y: 0, width: 1, height: size.height).fill(using: .sourceOver); ("\(Int(x))" as NSString).draw(at: CGPoint(x: x + 2, y: size.height - 14), withAttributes: at); x += 100 }
            var y: CGFloat = 100
            while y < size.height { let v = size.height - y; line.setFill(); CGRect(x: 0, y: v, width: size.width, height: 1).fill(using: .sourceOver); ("\(Int(y))" as NSString).draw(at: CGPoint(x: 2, y: v - 14), withAttributes: at); y += 100 }
            NSGraphicsContext.current?.flushGraphics()
            try rep.representation(using: .png, properties: [:])!.write(to: URL(fileURLWithPath: out))
            print("\(out) origin=0,0 size=1280x900 (1px = 1pt, cdp)")
        }

    case "sleep":
        usleep(UInt32(min(try num(1), 30) * 1_000_000))

    case "done":
        // Keep bg Chrome alive for rapid follow-ups (idle reaper cleans up after 5 min); call cdp-close to close immediately.
        break

    default:
        throw Fail(msg: "command \"\(c)\" is not supported in --cdp mode")
    }
}
