// Taking a picture or a screenshot from start to end, and holding it. What was asked for is worked out in snap.swift.
import AppKit
import AVFoundation
import QuartzCore

// "3, 2, 1" in his own voice. Kept on this Mac after the first time, so a number never comes late.
enum Count {
    private static var player: AVAudioPlayer?, talker = AVSpeechSynthesizer()
    private static var voice: String { prefs.string(forKey: "voice") ?? "en-US-BrianNeural" }
    private static func file(_ n: Int) -> URL { URL(fileURLWithPath: "\(home)/count/\(voice)-\(n).mp3") }
    static func ready() {
        guard voice.hasSuffix("Neural"), let url = URL(string: "https://gemini-proxy-668755364170.asia-southeast1.run.app/edge-tts") else { return }
        try? FileManager.default.createDirectory(atPath: home + "/count", withIntermediateDirectories: true)
        for n in 1...3 where !FileManager.default.fileExists(atPath: file(n).path) {
            var r = URLRequest(url: url); r.httpMethod = "POST"; r.timeoutInterval = 8; r.setValue("application/json", forHTTPHeaderField: "Content-Type")
            r.httpBody = try? JSONSerialization.data(withJSONObject: ["text": ["One!", "Two.", "Three."][n - 1], "voice": voice]); let to = file(n)
            URLSession.shared.dataTask(with: r) { d, _, _ in
                if let d, let j = try? JSONSerialization.jsonObject(with: d) as? [String: Any], let b = j["audioBase64"] as? String, let mp3 = Data(base64Encoded: b), mp3.count > 500 { try? mp3.write(to: to, options: .atomic) }
            }.resume()
        }
    }
    static func say(_ n: Int) {
        if voice.hasSuffix("Neural"), let p = try? AVAudioPlayer(contentsOf: file(n)) { player = p; p.play(); return }
        let u = AVSpeechUtterance(string: ["One", "Two", "Three"][n - 1]); u.voice = AVSpeechSynthesisVoice(identifier: voice) ?? App.men.first; talker.speak(u)
    }
}
// The Mac's own recorded camera sounds
enum Click {
    private static func load(_ n: String) -> NSSound? { NSSound(contentsOfFile: "/System/Library/Components/CoreAudio.component/Contents/SharedSupport/SystemSounds/system/\(n).aif", byReference: true) }
    private static let camera = load("Shutter"), screen = load("Screen Capture")
    static func play(_ photo: Bool) { let s = photo ? camera : screen; s?.stop(); s?.play() }
}

extension App {
    // A request to take one, to let go of it, or to take it again. true: it was one of these.
    func pictures(_ t: String, _ why: Why) -> Bool {
        guard why != .followUp else { return false }
        if pic != nil, Snap.down(t) { putDown(); logChat(t, "Put the picture down.", "Comet"); toast("Okay.", "stay", secs: 1.5); return true }
        if let p = pic, Snap.again(t) { take(p.photo ? .photo : .shot(phoneAsks.contains(t) ? .full : .pick), asked: t); return true }
        guard let w = Snap.want(t) else { return false }
        take(w.want, then: w.then, asked: t); return true
    }
    func take(_ w: Snap.Want, then: String = "", asked q: String) {
        let phone = phoneAsks.remove(q) != nil
        stopSnap(); snapRun += 1; snapping = true; held = nil; lastVoice = nil; expectUntil = .distantPast
        stopSpeaking(); ear.cancel(); ear.setDeaf(true)   // his own counting is not a request
        wantedAt = Date(); note("taking \(w)")
        let done: (String) -> Void = { [weak self] what in
            guard let self else { return }
            logChat(q, "Holding the \(what).", "Comet"); self.recent = (self.recent + [("Comet", q, "(Took the \(what) and is holding it.)")]).suffix(12)
            if phone { self.live.answer("I'm holding the **\(what)**.", brief: true) }
            if !then.isEmpty { if phone { self.phoneAsks.insert(then) }; self.take(then) }
        }
        switch w {
        case .photo: photo(done)
        case .shot(let p): shot(phone && p == .pick ? .full : p, done)   // nobody at the Mac to point
        }
    }
    // Over, one way or the other: he listens again.
    private func quietEnd() {
        snapping = false; Mirror.shared.onClose = nil
        if phoneSince == nil, !awayPaused { ear.setDeaf(false) }
        caption("", ""); rest(); if staying, !paused, !typing { hold() }
    }
    func stopSnap() {
        guard snapping else { return }
        snapRun += 1; picker.close(); Mirror.shared.onClose = nil; Mirror.shared.count(nil); if mineToClose { _ = Mirror.shared.close() }
        quietEnd(); Snap.tell(nil); note("picture called off")
    }
    private func sorry(_ t: String) { snapping = false; Mirror.shared.onClose = nil; if phoneSince == nil, !awayPaused { ear.setDeaf(false) }; Snap.tell(nil); finish(t) }

    // MARK: the camera
    private func photo(_ done: @escaping (String) -> Void) {
        let me = snapRun, was = Mirror.shared.isOpen, said = Mirror.shared.open()
        guard Mirror.shared.isOpen else { return sorry(said) }
        mineToClose = !was; Count.ready(); feel("joy", 4)
        Mirror.shared.onClose = { [weak self] in self?.mineToClose = false; self?.stopSnap() }
        let from = Date()
        func number(_ n: Int) {
            guard snapRun == me else { return }
            if n == 0 { return shoot() }
            show("say"); caption("", "**\(n)**"); hideAt = Date().addingTimeInterval(5); Mirror.shared.count("\(n)"); Count.say(n)
            DispatchQueue.main.asyncAfter(deadline: .now() + 1) { number(n - 1) }
        }
        func shoot() {
            Mirror.shared.count(nil)
            guard let img = Mirror.shared.still(), let f = Mirror.shared.frame else { stopSnap(); return finish("The camera gave me no picture. Try again.") }
            Click.play(true); Mirror.shared.flash(); Mirror.shared.onClose = nil
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.28) { [weak self] in
                guard let self, self.snapRun == me else { return }
                if self.mineToClose { _ = Mirror.shared.close() }
                self.keepPic(img, photo: true, what: "photo you just took of him with this Mac's camera", from: f, round: 22) { done("photo") }
            }
        }
        // counting starts when he can see himself, not before
        func wait() {
            guard snapRun == me else { return }
            if Mirror.shared.still() != nil, Date().timeIntervalSince(from) > (was ? 0.2 : 0.9) { return number(3) }
            guard Date().timeIntervalSince(from) < 8 else { stopSnap(); return finish("The camera did not start. Another app may be using it.") }
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.1) { wait() }
        }
        wait()
    }

    // MARK: the screen
    // Comet and his partner step out of the picture for the blink it takes.
    private func screens(_ which: [Int], _ then: @escaping ([CGImage?]) -> Void) {
        let mine = NSApp.windows.filter { $0.isVisible && $0.alphaValue > 0 }; mine.forEach { $0.alphaValue = 0 }
        DispatchQueue.global(qos: .userInteractive).asyncAfter(deadline: .now() + 0.07) {
            let got = which.map { Snap.screen($0) }
            DispatchQueue.main.async { mine.forEach { $0.alphaValue = 1 }; then(got) }
        }
    }
    private func shot(_ part: Snap.Part, _ done: @escaping (String) -> Void) {
        let me = snapRun, all = NSScreen.screens, here = all.firstIndex { $0.frame.contains(NSEvent.mouseLocation) } ?? 0
        func got(_ img: CGImage, _ r: CGRect, _ what: String, _ short: String = "screenshot", round: CGFloat = 0) {
            Click.play(false); keepPic(img, photo: false, what: what, from: r, round: round) { done(short) }
        }
        func point(_ shots: [(NSScreen, CGImage)], _ hint: String) {
            guard !shots.isEmpty else { return sorry("I couldn't see the screen. Allow **Screen Recording** for Island in System Settings, Privacy.") }
            show("stay"); caption("", hint); hideAt = Date().addingTimeInterval(45); feel("curious", 3)
            DispatchQueue.main.asyncAfter(deadline: .now() + 45) { [weak self] in guard let self, self.snapRun == me, self.picker.isOpen else { return }; self.stopSnap() }
            picker.open(shots, below: panel) { [weak self] hit in
                guard let self, self.snapRun == me else { return }
                guard let hit else { return self.stopSnap() }
                got(hit.0, hit.1, "screenshot you just took of the part of his screen he pointed at")
            }
        }
        switch part {
        case .pick:
            screens(Array(all.indices)) { [weak self] i in guard self?.snapRun == me else { return }; point(zip(all, i).compactMap { s, i in i.map { (s, $0) } }, "**Click the part** you want, or drag a box around it.") }
        case .full:
            screens([here]) { [weak self] i in
                guard let self, self.snapRun == me else { return }
                guard let img = i[0] else { return self.sorry("I couldn't see the screen. Allow **Screen Recording** for Island in System Settings, Privacy.") }
                got(img, all[here].frame, "screenshot you just took of his whole screen")
            }
        case .window(let name):
            let wins = Snap.windows(), pid = name.isEmpty ? NSWorkspace.shared.frontmostApplication?.processIdentifier : Snap.app(name)?.processIdentifier
            guard let w = wins.first(where: { $0.pid == pid }) ?? (name.isEmpty ? wins.first : nil) else {
                if pid != nil, !name.isEmpty { return sorry("I don't see a **\(Snap.app(name)?.localizedName ?? name)** window on the screen.") }
                return name.isEmpty ? shot(.full, done) : shot(.thing(name), done)
            }
            DispatchQueue.global(qos: .userInteractive).async { let img = Snap.grab(["-o", "-l\(w.id)"]); DispatchQueue.main.async { [weak self] in
                guard let self, self.snapRun == me else { return }
                guard let img else { return self.shot(.full, done) }
                let app = NSRunningApplication(processIdentifier: w.pid)?.localizedName ?? "front"
                got(img, Snap.flip(w.rect), "screenshot you just took of the \(app) window", round: 12)
            } }
        case .thing(let thing):
            screens(Array(all.indices)) { [weak self] i in
                guard let self, self.snapRun == me else { return }
                guard let img = i[here] else { return point([], "") }
                self.show("think"); self.caption("", "Looking for it…"); self.hideAt = Date().addingTimeInterval(30)
                let at = Date(), wins = Snap.windows()
                Snap.find(thing, in: img) { r in
                    guard self.snapRun == me else { return }
                    note("looked for a part of the screen: \(r == nil ? "not found" : "found") in \(String(format: "%.1f", Date().timeIntervalSince(at)))s")
                    guard let r else { return point(zip(all, i).compactMap { s, i in i.map { (s, $0) } }, "I can't find that. **Click it** for me, or drag a box around it.") }
                    let s = all[here], f = Snap.flip(s.frame), k = CGFloat(img.width) / f.width, onScreen = CGRect(x: f.minX + r.minX / k, y: f.minY + r.minY / k, width: r.width / k, height: r.height / k)
                    DispatchQueue.global(qos: .userInitiated).async { let t = Snap.tighten(onScreen, wins).insetBy(dx: -8, dy: -8).intersection(f); DispatchQueue.main.async {
                        guard self.snapRun == me else { return }
                        guard let c = Snap.crop(img, t, of: s) else { return self.stopSnap() }
                        got(c, Snap.flip(t), "screenshot you just took of this part of his screen: \(thing)")
                    } }
                }
            }
        }
    }

    // MARK: in his hands
    private func cardSize(_ img: CGImage) -> NSSize {
        let w = CGFloat(img.width) / 2, h = CGFloat(img.height) / 2, k = min(1, 224 / w, 124 / h)
        return NSSize(width: max(104, (w * k).rounded()) + 8, height: max(40, (h * k).rounded()) + 8)
    }
    private func cardRect(_ z: NSSize) -> NSRect {
        let dx = (boxShift < 0 ? -1 : 1) * max(0, abs(boxShift) - max(0, 204 - z.width / 2)), f = panel.frame
        return NSRect(x: f.minX + 300 + dx - z.width / 2, y: flipped ? f.maxY - 382 : f.maxY - 122 - z.height, width: z.width, height: z.height)
    }
    // It flies from where it was taken into his hands, and is written down meanwhile.
    private func keepPic(_ img: CGImage, photo: Bool, what: String, from r: CGRect?, round: CGFloat = 0, then: @escaping () -> Void = {}) {
        let me = snapRun, z = cardSize(img), path = Snap.file(photo), group = DispatchGroup()
        var card = ""; if pic != nil { js("letGo(true)") }
        caption("", ""); show("stay")
        group.enter()
        DispatchQueue.global(qos: .userInitiated).async {
            let ok = Snap.data(img, jpeg: photo ? 0.92 : nil).map { FileManager.default.createFile(atPath: path, contents: $0, attributes: [.posixPermissions: 0o600]) } ?? false
            let look = Snap.data(Snap.small(img, 1512), jpeg: 0.8).map { FileManager.default.createFile(atPath: Snap.dir + "/look.jpg", contents: $0, attributes: [.posixPermissions: 0o600]) } ?? false
            if ok, look, let d = Snap.data(Snap.small(img, max(z.width, z.height) * 2)) { card = "data:image/png;base64," + d.base64EncodedString() }
            group.leave()
        }
        if let r { group.enter(); Flight.go(img, from: r, round: round, over: panel, to: { [weak self] in self?.cardRect(z) ?? r }) { group.leave() } }
        group.notify(queue: .main) { [weak self] in
            defer { Flight.land() }
            guard let self, self.snapRun == me else { return }
            guard !card.isEmpty else { return self.sorry("I couldn't save that picture.") }
            self.pic = Pic(path: path, what: what, photo: photo)
            self.js("grab('\(card)',\(Int(z.width)),\(Int(z.height)))")
            self.quietEnd(); self.feel("happy", 2.5); Snap.tell(path); note("holding \((path as NSString).lastPathComponent), \(img.width)x\(img.height)")
            then()
        }
    }
    func putDown() { guard pic != nil else { return }; pic = nil; js("letGo()"); note("put the picture down") }
    // after a restart he still has it
    func holdAgain() { if let p = pic, let i = Snap.load(p.path) { let z = cardSize(i); if let d = Snap.data(Snap.small(i, max(z.width, z.height) * 2)) { js("grab('data:image/png;base64,\(d.base64EncodedString())',\(Int(z.width)),\(Int(z.height)))") } } else { pic = nil } }
    var pic: Pic? {
        get { guard let p = prefs.string(forKey: "pic"), FileManager.default.fileExists(atPath: p) else { return nil }; return Pic(path: p, what: prefs.string(forKey: "picWhat") ?? "picture", photo: prefs.bool(forKey: "picPhoto")) }
        set { prefs.set(newValue?.path, forKey: "pic"); prefs.set(newValue?.what, forKey: "picWhat"); prefs.set(newValue?.photo ?? false, forKey: "picPhoto") }
    }
    // What an agent is told about it. along: the picture itself goes with the request.
    func picNote(_ along: Bool) -> String {
        guard let p = pic else { return "" }
        return along ? "(You are holding a picture in your hands for Charlie: the \(p.what). It is attached, a bit smaller; the full one is `\(p.path)`. \"It\", \"this\" and \"the picture\" mean this one. Work on a copy, never on that file, and give a copy a clear name when he wants it saved or sent. If you make a new version of it, put that in your hands with `comet hold FILE`. If what he says has nothing to do with it, ignore it.)\n"
            : "(In case he means it: you are holding the \(p.what), `\(p.path)`.)\n"
    }
    // The agents' own way in: `comet photo`, `comet screenshot [full | window NAME | what to look for]`, `comet hold FILE`, `comet drop`.
    func shootFor(_ s: String) {
        let w = s.components(separatedBy: "\t"), rest = w.count > 1 ? w[1] : ""
        let want: Snap.Want = w[0] == "photo" ? .photo : .shot(w[0] == "full" ? .full : w[0] == "window" ? .window(rest) : w[0] == "thing" ? .thing(rest) : .pick)
        take(want, asked: w[0] == "photo" ? "take a photo" : "take a screenshot")
    }
    func holdFile(_ path: String) {
        guard !path.isEmpty else { return putDown() }
        guard let i = Snap.load(path) else { return note("could not open the picture to hold") }
        stopSnap(); snapRun += 1; keepPic(i, photo: pic?.photo ?? false, what: "new version you made (from `\(path)`)", from: nil)
    }
}
extension Snap {
    // for a waiting `comet photo`: the path of what was taken, or nothing
    static func tell(_ path: String?) { try? (path ?? "").write(toFile: NSTemporaryDirectory() + "comet-held", atomically: true, encoding: .utf8) }
}

// The picture on its way from the camera window or the screen into his hands.
enum Flight {
    private static var win: NSPanel?
    static func go(_ img: CGImage, from a: CGRect, round: CGFloat, over: NSWindow, to: @escaping () -> CGRect, done: @escaping () -> Void) {
        land()
        let s = NSScreen.screens.first { $0.frame.intersects(a) } ?? NSScreen.screens[0], home = NSScreen.screens.first { $0.frame.intersects(over.frame) } ?? s, all = s.frame.union(home.frame)
        let p = NSPanel(contentRect: all, styleMask: [.borderless, .nonactivatingPanel], backing: .buffered, defer: false), v = NSView(frame: NSRect(origin: .zero, size: all.size))
        p.isOpaque = false; p.backgroundColor = .clear; p.hasShadow = false; p.level = over.level; p.ignoresMouseEvents = true; p.hidesOnDeactivate = false; p.isReleasedWhenClosed = false; p.animationBehavior = .none
        p.collectionBehavior = [.canJoinAllSpaces, .fullScreenAuxiliary, .stationary, .ignoresCycle]; p.contentView = v; v.wantsLayer = true
        // paper with the picture on it, like the one he will hold
        let paper = CALayer(), face = CALayer(), at = a.offsetBy(dx: -all.minX, dy: -all.minY)
        paper.backgroundColor = .white; paper.cornerRadius = max(round, 2); paper.shadowOpacity = 0.35; paper.shadowRadius = 18; paper.shadowOffset = CGSize(width: 0, height: -6); paper.frame = at.insetBy(dx: -4, dy: -4)
        face.contents = img; face.contentsGravity = .resizeAspect; face.cornerRadius = round; face.masksToBounds = true; face.frame = CGRect(x: 4, y: 4, width: at.width, height: at.height)
        paper.addSublayer(face); v.layer!.addSublayer(paper); p.setFrame(all, display: true); p.orderFrontRegardless(); win = p
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.12) {   // a beat to see what was taken
            guard win === p else { return done() }
            let b = to().offsetBy(dx: -all.minX, dy: -all.minY), t = 0.5
            func move(_ l: CALayer, _ key: String, _ x: Any, _ y: Any) { let m = CABasicAnimation(keyPath: key); m.fromValue = x; m.toValue = y; m.duration = t; m.timingFunction = CAMediaTimingFunction(controlPoints: 0.5, 0, 0.2, 1); m.fillMode = .forwards; m.isRemovedOnCompletion = false; l.add(m, forKey: key) }
            let inner = CGRect(x: 4, y: 4, width: b.width - 8, height: b.height - 8), hop = CAKeyframeAnimation(keyPath: "position"), path = CGMutablePath()
            let o = CGPoint(x: paper.frame.midX, y: paper.frame.midY), e = CGPoint(x: b.midX, y: b.midY)
            path.move(to: o); path.addQuadCurve(to: e, control: CGPoint(x: (o.x + e.x) / 2, y: max(o.y, e.y) + 60))
            hop.path = path; hop.duration = t; hop.timingFunction = CAMediaTimingFunction(controlPoints: 0.5, 0, 0.2, 1); hop.fillMode = .forwards; hop.isRemovedOnCompletion = false; paper.add(hop, forKey: "position")
            move(paper, "bounds", paper.bounds, CGRect(origin: .zero, size: b.size)); move(paper, "cornerRadius", paper.cornerRadius, 12)
            move(face, "bounds", face.bounds, CGRect(origin: .zero, size: inner.size)); move(face, "position", face.position, CGPoint(x: inner.midX, y: inner.midY)); move(face, "cornerRadius", face.cornerRadius, 8)
            DispatchQueue.main.asyncAfter(deadline: .now() + t) { done() }
        }
    }
    static func land() { guard let p = win else { return }; win = nil; DispatchQueue.main.asyncAfter(deadline: .now() + 0.06) { p.orderOut(nil) } }   // his own copy is up by then
}
