// Comet: the little agy hill at the top middle. Say "Hey Comet", press Option-C, or point at the top middle to type.
import AppKit
import AVFoundation
import Carbon.HIToolbox
import SwiftUI
import WebKit

setbuf(stdout, nil)
let args = Array(CommandLine.arguments.dropFirst()), center = DistributedNotificationCenter.default(), channel = Notification.Name("com.charlie.comet")
let prefs = Bundle.main.bundleIdentifier == "com.charlie.comet" ? UserDefaults.standard : (UserDefaults(suiteName: "com.charlie.comet") ?? UserDefaults.standard)
let bling = NSHomeDirectory() + "/bling", pidFile = bling + "/comet.pid", logFile = NSHomeDirectory() + "/Library/Logs/Comet.log"
func note(_ s: String) {
    // what was done, never what was overheard
    guard let d = "\(Date().formatted(.iso8601)) \(s)\n".data(using: .utf8) else { return }
    if let h = FileHandle(forWritingAtPath: logFile) { h.seekToEndOfFile(); h.write(d); try? h.close() } else { try? d.write(to: URL(fileURLWithPath: logFile)) }
}

// The chat history Island shows: only what Comet answered, never what it ignored.
func logChat(_ q: String, _ a: String, _ who: String) {
    let file = home + "/chat.jsonl"
    guard var d = try? JSONSerialization.data(withJSONObject: ["t": Date().timeIntervalSince1970, "q": q, "a": a, "who": who]) else { return }
    d.append(10)
    if let h = FileHandle(forWritingAtPath: file) { h.seekToEndOfFile(); h.write(d); try? h.close() }
    else { FileManager.default.createFile(atPath: file, contents: d, attributes: [.posixPermissions: 0o600]) }
}

// How sure we are that a request was meant for Comet.
// passed: heard without the name, and the quick half thought it was for him. answer: the same, right after he asked Charlie something.
enum Why { case asked, named, followUp, passed, answer }
// Things Comet does itself, without asking an agent.
enum Local: Equatable { case restart, new, stay, leave, cancel, stop, stopSides, side(String), type, aloud(Bool), pause, work(Bool), defaultBrain(Bool), use(claude: Bool, rest: String), opus(String), enroll(String), eyes(Eyes.Mode), dock(Bool), hide(Bool), moods, active(Bool), ask(String) }
func route(_ raw: String) -> Local {
    let t = raw.trimmingCharacters(in: CharacterSet(charactersIn: " ,.!?")).replacingOccurrences(of: "^(thanks|thank you|salamat|okay|ok|sige|please|hey), ", with: "$1 ", options: [.regularExpression, .caseInsensitive]), n = t.split(separator: " ").count
    func m(_ p: String) -> Range<String.Index>? { t.range(of: p, options: [.regularExpression, .caseInsensitive]) }
    if m("^(please |okay |ok |sige |hey )*(cancel|never ?mind|wag na|huwag na)( it| that| na| muna| please)*$") != nil { return .cancel }
    if m("^(please |okay |ok |sige |hey )*(stop|tama na|itigil mo)( it| that| na| muna| please)*$") != nil { return .stop }
    if m("^(please )?(stop|cancel|kill)( the| all| all the| my)? (side ?jobs?|background (jobs?|work|tasks?))$") != nil { return .stopSides }
    if m("^(ok(ay)?,? |sige,? |please )*((put|move|send|keep) (this|that|it) (to |in |on |into )?(the )?(background|side)|(do|finish|continue) (this|that|it) (in the background|on the side)|i-?background mo( na)?( yan| to| yun)?|(sa gilid|itabi|isantabi|i-?side)( mo)?( na| muna)*( lang)?( yan| to| yun| iyan| ito)?|sa background( na)?( lang| muna)?( yan| to| yun)?)( please| na| muna)*$") != nil { return .side("") }
    if let r = m("[ ,.]+(in the background|on the side|as a side ?job|sa background|sa likod|sa gilid)( please| muna| na| lang)*$") { return .side(String(t[..<r.lowerBound])) }
    if let r = m("^((hey |ok(ay)? |please )?(comet|komet)[ ,:]+)?(in the background|on the side|side ?job|as a side ?job|sa background|sa gilid)[ ,:]+(?=\\S)") { return .side(String(t[r.upperBound...])) }
    if let rest = opusAsk(t) { return .opus(rest) }
    if m(#"^(please |okay |ok |sige )*(learn|enroll|record|remember) (my|charlie'?s) voice(print)?( now| na| please)*$"#) != nil { return .enroll("charlie") }
    if m(#"^(please |okay |ok |sige )*(learn|enroll|record|remember) (karla'?s|lovey'?s|her) voice(print)?( now| na| please)*$"#) != nil { return .enroll("karla") }
    if m(#"^(please |okay |ok |sige )*(turn off|close|disable) (your )?eyes( now| na| please)*$|^eyes off$"#) != nil { return .eyes(.off) }
    if m(#"^(please |okay |ok |sige )*(eyes (on )?glance|glance (only|mode) eyes)( now| na| please)*$"#) != nil { return .eyes(.glance) }
    if m(#"^(please |okay |ok |sige )*(live eyes|eyes live|watch me( closely)?|keep watching( me)?)( now| na| please)*$"#) != nil { return .eyes(.live) }
    if m(#"^(please |okay |ok |sige )*(turn on|open|enable) (your )?eyes( now| na| please)*$|^eyes (on|auto)$"#) != nil { return .eyes(.auto) }
    if m(#"^(please |okay |ok |sige )*(dock( to top)?|tuck( away)?)( now| na| please)*$"#) != nil { return .dock(true) }
    if m(#"^(please |okay |ok |sige )*(hide( yourself| comet)?|magtago ka|tago ka)( muna| now| na| please| comet)*$"#) != nil { return .hide(true) }
    if m(#"^(please |okay |ok |sige )*(show yourself|show up|unhide|come back|labas ka|magpakita ka)( muna| now| na| please| comet)*$"#) != nil { return .hide(false) }
    if m(#"^(please |okay |ok |sige )*(undock|float( free)?|come out)( now| na| please)*$"#) != nil { return .dock(false) }
    if m(#"^(please |okay |ok |sige )*(show( me| us)?|pakita( mo)?|patingin( ng)?)( all)?( your| ang| mga| mo)* (emotions?|feelings?|moods?|faces|emosyon)( mo| comet| please| na| nga)*$"#) != nil { return .moods }
    if m(#"^(please |okay |ok |sige |hey )*(set |switch |change )?(the )?(default|brain|model)( to| as)? (claude|claud|cloud|clod|gemini|jiminy)( now| please)*$"#) != nil
        || m(#"^(please |okay |ok |sige |hey )*(default|use|switch)( to)? (claude|claud|cloud|clod|gemini|jiminy) (by|as)( the)? default( now| please)*$"#) != nil
        || m(#"^(please |okay |ok |sige |hey )*(claude|claud|cloud|clod|gemini|jiminy) (by|as)( the)? default( now| please)*$"#) != nil {
        return .defaultBrain(m("gemini|jiminy") == nil)
    }
    if let r = m(#"^(please |paki ?)?(use|switch to|gamitin mo( si| ang)?|gamit ka ng) (claude|claud|cloud|clod|gemini|jiminy)\b( now| na| muna| please)*[ ,.:]*"#) {
        return .use(claude: t[r].range(of: "gemini|jiminy", options: [.regularExpression, .caseInsensitive]) == nil, rest: String(t[r.upperBound...]))
    }
    if m(#"^(please |okay |ok |sige )*((turn on |switch to |go |use )?(active|open mic) mode( on| ka)?|active ka( lang)?|i-?on mo( ang| yung)? active mode)( muna| na| please| comet| ka)*$"#) != nil { return .active(true) }
    if m(#"^(please |okay |ok |sige )*((turn off |exit |stop |off )(active|open mic) mode|(active|open mic) mode off|(normal|name) mode|i-?off mo( ang| yung)? active mode)( muna| na| please| comet)*$"#) != nil { return .active(false) }
    if m("^(please |can you |just )*(stay( here)?( with me)?|dito ka lang|stay ka( lang)?( dito)?|samahan mo( muna)? ako|keep listening|(wag|huwag) kang aalis)( muna| lang| na| po| please| for now| here| with me)*$") != nil { return .stay }
    if m("^(okay |ok |sige |thanks |thank you |salamat )*(that'?s (all|it)|you can (go|rest|leave)|go (away|rest|to sleep)|bye|goodbye|good night|pahinga ka( na)?|tapos na tayo|(don'?t|no need to) stay)( na| now| muna| for now| then| thanks| thank you| salamat| comet)*$") != nil { return .leave }
    if m("^(let'?s )?(start |open )?(a )?(new|fresh) (chat|conversation|topic)( na| tayo| please)*$|^(bagong|new) (usapan|chat)( na| tayo)*$|^forget (that|this) (chat|conversation)$") != nil { return .new }
    if m("^(please |ok |okay )*(restart|reboot|i-?restart mo)( yourself| comet| ka| ang sarili mo| mo sarili mo)?( na| now| please)*$") != nil { return .restart }
    if m(#"^(please |okay |ok |sige )*(hide|show|(wag|huwag) mo( na)?( munang| muna)? (ipakita|i-?show)|ipakita mo( na)?)( me)?( ang| yung)? (your work|the work|the work window|your steps|what you('re| are) doing|ginagawa mo)( window)?( again| na| muna| please| lang)*$"#) != nil { return .work(m("hide|wag|huwag") == nil) }
    if n <= 8 {
        if m(#"\btype\b.*\b(ko|ako|lang|muna)\b"#) != nil || m(#"^(i'?ll|let me|i will|i want to|i'd rather|magta-?type|mag-?type)( just)?( type| ako)?( it| for now| instead| muna| lang| na)*$"#) != nil && m("type") != nil { return .type }
        if m(#"\b(captions? only|stop (talking|reading|speaking)|(don'?t|wag|huwag).*(read|talk|speak|basahin|magsalita))"#) != nil { return .aloud(false) }
        if m(#"\b(out loud|aloud|talk to me|magsalita ka|basahin mo nang malakas)\b"#) != nil { return .aloud(true) }
        if m(#"\b(stop|pause) listening|(wag|huwag) ka muna(ng)? makinig"#) != nil { return .pause }
    }
    return .ask(t)
}

final class Panel: NSPanel {
    override func constrainFrameRect(_ r: NSRect, to s: NSScreen?) -> NSRect { r }   // he can slide right off an edge
    var typing = false
    override var canBecomeKey: Bool { typing }
    // macOS flattens liquid glass in a window that is not in front; these private checks keep it liquid
    @objc func _hasActiveAppearance() -> Bool { true }
    @objc func _hasActiveAppearanceIgnoringKeyFocus() -> Bool { true }
    @objc func _hasActiveControls() -> Bool { true }
    @objc func _hasKeyAppearance() -> Bool { true }
    @objc func hasKeyAppearance() -> Bool { true }
    @objc func hasMainAppearance() -> Bool { true }
    @objc func undo(_ sender: Any?) { undoManager?.undo() }
    @objc func redo(_ sender: Any?) { undoManager?.redo() }
    override func performKeyEquivalent(with e: NSEvent) -> Bool {
        let m = e.modifierFlags.intersection(.deviceIndependentFlagsMask)
        if m == .command, let k = e.charactersIgnoringModifiers?.lowercased(),
           let a = ["x": #selector(NSText.cut(_:)), "c": #selector(NSText.copy(_:)), "v": #selector(NSText.paste(_:)), "a": #selector(NSText.selectAll(_:)), "z": #selector(undo(_:))][k] {
            if let r = firstResponder, r.tryToPerform(a, with: self) { return true }
            return NSApp.sendAction(a, to: nil, from: self)
        }
        if m == [.command, .shift], e.charactersIgnoringModifiers?.lowercased() == "z" {
            if let r = firstResponder, r.tryToPerform(#selector(redo(_:)), with: self) { return true }
            return NSApp.sendAction(#selector(redo(_:)), to: nil, from: self)
        }
        return super.performKeyEquivalent(with: e)
    }
}
final class App: NSObject, WKScriptMessageHandler, AVSpeechSynthesizerDelegate, AVAudioPlayerDelegate, NSMenuDelegate {
    let panel: Panel, web: WKWebView, ear = Ear(), voice = AVSpeechSynthesizer(), size = NSSize(width: 600, height: 500)
    var player: AVAudioPlayer?, ttsTask: URLSessionDataTask?, speakingText = ""
    lazy var wakeSound: NSSound? = NSSound(contentsOfFile: repo + "/tools/skydive/comet/sfx/wake_hm.m4a", byReference: false)
    var isSpeaking: Bool { voice.isSpeaking || player?.isPlaying == true || ttsTask != nil }
    lazy var mic = Mic(ear)
    let glass = GlassState(), guide = Guide(), live = Live(), voiceID = VoiceID(), eyes = Eyes()
    var phoneBig = false, lastMove = "", lastSecond = 0
    var phoneSince: Date?, phoneAt = Date.distantPast, phoneAsks = Set<String>()   // phone.swift
    var gemini = Brain(.gemini); let small = Brain(.small)
    var claude = Brain(.claude)
    // jobs that run behind the main one; done ones wait here until Charlie has seen them
    final class Side { let id = String(UUID().uuidString.prefix(8)), brain: Brain, q: String, at = Date(); var now = "Starting", answer: String?, bad = false, end: Date?, checks: String?, told = false; init(_ b: Brain, _ q: String) { brain = b; self.q = q } }
    var sides: [Side] = []
    let partner = Partner()   // shows what goes on without Comet
    let friends = Friends()   // the chats Charlie runs by hand in the island
    let picker = Picker(); var snapping = false, snapRun = 0, mineToClose = false, picAsked: String?, boxShift: CGFloat = 0   // held.swift
    var begun = 0, starting = false, readied = false, script: [[String]] = [], cwd = NSHomeDirectory(), growing = Date.distantPast
    var trail: [(name: String, cmd: String, failed: Bool)] = [], open: [String: Int] = [:]   // this request's own steps, for Replay
    var replaying: Process?, replayed: (q: String, job: String, at: Date)?, redo: (q: String, job: String)?, judging = false, dropLearn: String?, freshJob: (name: String, q: String, at: Date, isNew: Bool)?, unsure: (q: String, at: Date)?, seen: Here.Seen?, fresh: (id: String, q: String, at: Date)?
    var useClaude = true, usedAt = Date()
    var brain: Brain { useClaude ? claude : gemini }
    var state = "stay", rects: [CGRect] = [], typing = false, byHover = false, keep = false, doing = "", recent: [(who: String, q: String, a: String)] = [], quietSince = Date(), folded = false, bare = false, expectUntil = Date.distantPast, robot = false, clickedDone = false   // he clicked me to end a voice request: no "go" needed
    var followTill = Date.distantPast
    // He paused in the middle of a sentence: kept until he goes on. / The last thing he asked out loud: what he says right after may belong to it.
    var held: (text: String, named: Bool, rms: Float, pcm: [Float], till: Date)?, lastVoice: (q: String, why: Why, at: Date)?, lastDone: (q: String, reply: String, at: Date)?
    // Active mode: he does not need to say the name. Said to Karla by name, her voice and videos are still left out.
    var active: Bool {
        get { prefs.object(forKey: "active") as? Bool ?? true }
        set { prefs.set(newValue, forKey: "active"); live.set("active", newValue) }
    }
    var staying: Bool {
        get { prefs.object(forKey: "staying") as? Bool ?? true }
        set { prefs.set(newValue, forKey: "staying") }
    }
    var docked: Bool {
        get { prefs.object(forKey: "docked") as? Bool ?? false }
        set { prefs.set(newValue, forKey: "docked"); applyPosition() }
    }
    var buddyPos = NSPoint.zero, flipped = false, dragStartMouse: NSPoint?, dragStartBuddy = NSPoint.zero, dragging = false
    private var lastSavedPos: (Int, Int)? = nil
    var roomChatUntil = Date.distantPast, roomUI = false, enrolling: String?, awayPaused = false, screenLocked = false, screenOff = false, gating = false, refused = 0, sinceNo = 0, stillOn = "", enrollLeft = 0, enrollTill = Date.distantPast
    var misses = 0, gateNext: String?, gateAsked = false   // room talk that was not for him, in a row
    var petX: CGFloat = 0, petAt = Date.distantPast, petWay: CGFloat = 0, petTurns = 0, petDir: CGFloat = 0, petted = 0
    var shakes: [Date] = [], shakeDir: CGFloat = 0, lastDrag = NSPoint.zero, laid = "", micSent = Date.distantPast, micLow = true
    var holding: (at: Date, work: DispatchWorkItem)?
    var click: DispatchWorkItem?, restarting = false, restartNote: String?, busySince: Date?, lastMeta = ""
    var hideAt: Date? { didSet { hideSpan = max(0.1, hideAt?.timeIntervalSinceNow ?? 0.1) } }
    let hillX: CGFloat = 220
    var hideSpan = 0.1, lastBeat = Date(), lastLeft = -1.0
    var inCorner: Date?, awayAt: Date?, seenStop = Date(), lastStep = "", tick: Timer?, key: EventHotKeyRef?, ready = false, looked = NSPoint.zero
    var busy: Bool { starting || gemini.busy || claude.busy || (small.busy && !gating) }
    var defaultClaude: Bool {
        get { prefs.object(forKey: "defaultClaude") as? Bool ?? true }
        set {
            prefs.set(newValue, forKey: "defaultClaude")
            useClaude = newValue
            usedAt = Date()
            brain.warm()
            js("brain('\(brain.name)')")
            live.set("brain", newValue ? "claude" : "gemini")
        }
    }
    // Hidden: off the screen but still hearing. He peeks out while there is something to hear, say or show, then tucks away again.
    var hidden: Bool { get { prefs.bool(forKey: "hidden") } set { prefs.set(newValue, forKey: "hidden") } }
    var wantedAt = Date(), ducked = false
    private var away: CGFloat = 0, awayBy = CGPoint.zero, slider: Timer?   // away: 0 is his own spot, 1 is past the edge
    func peekaboo(_ now: Date) {
        let wanted = !hidden || busy || typing || dragging || robot || partner.moving || hideAt != nil || !rects.isEmpty || ["listen", "think", "work", "say", "stop"].contains(state)
        if wanted {
            wantedAt = now
            guard ducked else { return }
            ducked = false; applyPosition(); panel.orderFrontRegardless(); js("notice()"); slide(to: 0)
        } else if !ducked, now.timeIntervalSince(wantedAt) > 1.6 {
            ducked = true
            // out through the nearest of the left, right and top edges, far enough that not even his hem or a prop shows
            let f = screenFor(buddyPos).frame, p = buddyPos, gone: CGFloat = 100
            let ways = [(p.x - f.minX, CGPoint(x: f.minX - gone - p.x, y: 0)), (f.maxX - p.x, CGPoint(x: f.maxX + gone - p.x, y: 0)), (f.maxY - p.y, CGPoint(x: 0, y: f.maxY + gone - p.y))]
            awayBy = ways.min { $0.0 < $1.0 }!.1
            slide(to: 1)
        }
    }
    private func slide(to end: CGFloat) {
        slider?.invalidate()
        let from = away, start = Date()
        slider = Timer.scheduledTimer(withTimeInterval: 1.0 / 60, repeats: true) { [weak self] t in
            guard let self else { return t.invalidate() }
            let u = min(1, CGFloat(Date().timeIntervalSince(start)) / 0.5), v = u - 1
            // leaving: gathers speed. coming back: a small overshoot, then settles
            let k = end > from ? u * u * (2.4 * u - 1.4) : 1 + 2.2 * v * v * v + 1.2 * v * v
            self.away = from + (end - from) * k; self.applyPosition()
            if u >= 1 { t.invalidate(); if self.ducked { self.panel.orderOut(nil) } }
        }
    }
    var paused: Bool { get { prefs.bool(forKey: "paused") } set { prefs.set(newValue, forKey: "paused"); live.set("off", newValue) } }
    var aloud: Bool { get { prefs.bool(forKey: "aloud") } set { prefs.set(newValue, forKey: "aloud") } }

    override init() {
        let cfg = WKWebViewConfiguration()
        web = WKWebView(frame: NSRect(origin: .zero, size: size), configuration: cfg)
        panel = Panel(contentRect: NSRect(origin: .zero, size: size), styleMask: [.borderless, .nonactivatingPanel], backing: .buffered, defer: false)
        super.init()
        cfg.userContentController.add(self, name: "comet")
        web.setValue(false, forKey: "drawsBackground")
        panel.isOpaque = false; panel.backgroundColor = .clear; panel.hasShadow = false; panel.level = .statusBar; panel.hidesOnDeactivate = false
        panel.collectionBehavior = [.canJoinAllSpaces, .fullScreenAuxiliary, .stationary, .ignoresCycle]; panel.ignoresMouseEvents = true
        let back = NSView(frame: NSRect(origin: .zero, size: size)), pane = NSHostingView(rootView: Glass(s: glass))
        pane.frame = back.bounds; web.frame = back.bounds; back.addSubview(pane); back.addSubview(web)
        panel.appearance = NSAppearance(named: .darkAqua); panel.contentView = back; panel.isReleasedWhenClosed = false
        let ui = URL(fileURLWithPath: repo + "/tools/skydive/comet/ui.html")
        web.loadFileURL(ui, allowingReadAccessTo: ui.deletingLastPathComponent())
        partner.onSplit = { [weak self] d in self?.js("pass(\(d))") }; partner.onBack = { [weak self] in self?.js("gulp()") }; partner.below = { [weak self] in self?.panel }; Partner.visit = { [weak self] in self?.partner.hello(); self?.friends.hello() }; friends.below = { [weak self] in self?.panel }
        place(); panel.orderFrontRegardless()
        useClaude = defaultClaude
        live.set("brain", defaultClaude ? "claude" : "gemini")
        live.set("active", active); live.set("off", paused); live.set("lv", Log.v); live.set("nv", Nav.v); live.set("pv", Nav.placesV)
        voice.delegate = self
        NotificationCenter.default.addObserver(forName: NSApplication.didChangeScreenParametersNotification, object: nil, queue: .main) { [weak self] _ in self?.place() }
        // Pause open-mic & camera cleanly when the Mac locks or sleeps, and wake immediately on return.
        let ws = NSWorkspace.shared.notificationCenter
        ws.addObserver(forName: NSWorkspace.screensDidSleepNotification, object: nil, queue: .main) { [weak self] _ in self?.setAway(off: true) }
        ws.addObserver(forName: NSWorkspace.willSleepNotification, object: nil, queue: .main) { [weak self] _ in self?.setAway(off: true) }
        ws.addObserver(forName: NSWorkspace.screensDidWakeNotification, object: nil, queue: .main) { [weak self] _ in self?.setAway(off: false) }
        ws.addObserver(forName: NSWorkspace.didWakeNotification, object: nil, queue: .main) { [weak self] _ in self?.setAway(off: false) }
        center.addObserver(forName: Notification.Name("com.apple.screenIsLocked"), object: nil, queue: .main) { [weak self] _ in self?.setAway(locked: true) }
        center.addObserver(forName: Notification.Name("com.apple.screenIsUnlocked"), object: nil, queue: .main) { [weak self] _ in self?.setAway(locked: false) }
        // Skydive marks its own mouse, so its clicks pass straight through Comet
        NSEvent.addGlobalMonitorForEvents(matching: [.mouseMoved, .leftMouseDragged]) { [weak self] e in self?.robot = e.cgEvent?.getIntegerValueField(.eventSourceUserData) == 0x5D1BE }
        NSEvent.addLocalMonitorForEvents(matching: [.rightMouseDown, .leftMouseDown, .leftMouseDragged, .leftMouseUp]) { [weak self] e in
            guard let self else { return e }
            switch e.type {
            case .leftMouseDragged: return self.dragged(e) ?? e
            case .leftMouseUp: return self.release(e) ?? e
            default: return self.press(e) ?? e
            }
        }
        // Esc anywhere on the Mac stops me: thinking, working, speaking or listening. Skydive's own Esc is marked and ignored.
        let esc: (NSEvent) -> Void = { [weak self] e in
            if e.keyCode == 53, let self, self.snapping { return self.stopSnap() }
            guard e.keyCode == 53, e.cgEvent?.getIntegerValueField(.eventSourceUserData) != 0x5D1BE, let self, self.busy || self.isSpeaking || self.state == "listen" else { return }
            self.stop()
        }
        NSEvent.addGlobalMonitorForEvents(matching: .keyDown, handler: esc)
        NSEvent.addLocalMonitorForEvents(matching: .keyDown) { e in esc(e); return e }
        ear.onWake = { [weak self] in DispatchQueue.main.async { self?.woke() } }
        ear.onNotice = { [weak self] in DispatchQueue.main.async { guard let self, !self.busy, !self.typing, !self.paused else { return }; note("noticed his name"); self.woke(quiet: true) } }
        ear.onPartial = { [weak self] t, peak in VoiceLog.live(t); DispatchQueue.main.async {
            // talk in the room: he only perks up. "listen" is for when he was called, or a click and Esc would act on what others say
            guard let self, self.staying, self.state == "stay", !self.typing, !self.busy, peak >= 0.014, Date() >= self.roomChatUntil else { return }
            self.js("hear()")
        } }
        ear.trace = { s in DispatchQueue.main.async { note("called: \(s)") } }
        ear.onKeep = { [weak self] pcm, raw, used, how, rms in self?.keep(pcm, raw, used, how, rms) }
        ear.onOverheard = { [weak self] pcm, rms in DispatchQueue.global(qos: .utility).async {
            guard let self, !FileManager.default.fileExists(atPath: VoiceLog.off) else { return }
            let v = self.voiceID.identify(pcm)
            guard v.speaker != .karla, v.speaker != .other || v.charlie >= 0.5 else { return }   // clearly the TV or other people: not kept
            Whisper.text(Clean.up(pcm), port: Whisper.best) { t in if let t { self.keep(pcm, t, Fixes.apply(t), "overheard", rms) } }
        } }
        ear.onState = { [weak self] s in DispatchQueue.main.async {
            guard let self else { return }
            if s != self.earState { self.earState = s; note("ear: \(s)") }
            if s == "silent" { return self.mic.silent() }
            // active mode says he need not say the name, so the ear may not stay shut behind his back
            if s == "name only", self.staying, !self.paused, !self.typing, !self.isSpeaking, !self.busy, !self.awayPaused, !Mic.drowned() { note("ear was shut in active mode, opened again"); self.hold() }
        } }
        // the live guesses only tell the ear when he is done; Charlie does not want to see them
        ear.onFinal = { [weak self] c, t, rms, pcm, frag in DispatchQueue.main.async { self?.heard(c, t, rms: rms, pcm: pcm, fragment: frag) } }
        ear.onSent = { [weak self] explicit in DispatchQueue.main.async {
            guard let self, explicit, self.state == "listen" else { return }
            self.show("think"); self.thought("", "Thinking…")
        } }
        ear.onNothing = { [weak self] in DispatchQueue.main.async { guard let self else { return }
            let clicked = self.clickedDone; self.clickedDone = false
            if let h = self.held, !clicked, Date() < h.till { return self.ear.open(max(1, h.till.timeIntervalSinceNow)) }   // only a noise: he is still thinking
            if let h = self.held {
                self.held = nil
                // there is something in it to work with: send it. "I want you to" alone is not worth an answer.
                if !Talk.opener(h.text) { return self.act(h.named ? .direct(h.text) : .none, h.text) }
                note("unfinished, let go")
            }
            self.eyes.cancelGlance(); if self.enrolling != nil { self.enrolling = nil; return self.toast("I did not hear a full sentence. Try again when it is quiet.", "stop", secs: 5, phone: false) }; if self.staying, !self.paused, !self.typing, !self.isSpeaking, !self.busy, !self.awayPaused { self.hold(); return self.settle() }; guard self.state == "listen" || self.state == "think" else { return }; self.busy ? self.show("think") : self.rest() } }
        ear.onAlive = { [weak self] v in DispatchQueue.main.async { note("mic level \(String(format: "%.4f", v))"); if v < 0.00001 { self?.toast("The microphone is on but silent. Check it in System Settings, Sound.", "stop", secs: 10, phone: false) } } }
        ear.onLevel = { [weak self] v in DispatchQueue.main.async { self?.heardLevel(v) } }
        ear.onVoice = { [weak self] v in DispatchQueue.main.async { self?.voice(v) } }
        eyes.onModeChange = { [weak self] m in self?.js("setEyes(\(m))") }
        eyes.onGlint = { [weak self] in self?.js("glint()") }
        eyes.onDenied = { [weak self] in self?.toast("Allow Camera access for Island in System Settings, Privacy to use Eyes.", "stop", secs: 10, phone: false) }
        eyes.onProactiveShow = { [weak self] path in
            guard let self, !self.busy, !self.typing, !self.isSpeaking, !self.paused, !self.awayPaused else { return }
            self.askAgent("(Charlie just held something up to the Mac camera for you to see without speaking. Comment briefly and naturally on what he is showing you in 1-2 short sentences.)", .asked, images: [path])
        }
        let t = Timer(timeInterval: 0.05, repeats: true) { [weak self] _ in self?.beat() }
        RunLoop.main.add(t, forMode: .common); tick = t
        hotKey()
        center.addObserver(forName: channel, object: nil, queue: .main) { [weak self] n in self?.remote(n.userInfo as? [String: String] ?? [:]) }
        Whisper.start(); VoiceLog.page()
        if !paused { listen(); if staying { DispatchQueue.main.asyncAfter(deadline: .now() + 0.6) { [weak self] in self?.hold(); self?.rest() } } }
        eyes.reconfigure()
        brain.warm()
        small.warm()
        Jobs.share(); Map.share(); LocalAI.shared.wake()
        for b in [gemini, claude] { follow(b) }
        guide.onSee = { [weak self] s in self?.live.step(s) }
        Timers.onChange = { [weak self] in self?.live.set("timers", Timers.json) }; Timers.onChange()
        live.publish(again: true)
    }
    func screenFor(_ pt: NSPoint) -> NSScreen { NSScreen.screens.first { $0.frame.contains(pt) } ?? NSScreen.screens.first ?? NSScreen.main! }
    func place() {
        guard let s = NSScreen.screens.first else { return }
        if !docked, prefs.object(forKey: "buddyX") != nil, prefs.object(forKey: "buddyY") != nil {
            buddyPos = NSPoint(x: prefs.double(forKey: "buddyX"), y: prefs.double(forKey: "buddyY"))
        } else {
            buddyPos = NSPoint(x: s.frame.midX, y: s.visibleFrame.maxY - 76)
        }
        applyPosition()
    }
    private func lay(_ l: String) { if ready, l != laid { laid = l; js(l) } }
    private func savePos() {
        guard !dragging, let mainMaxY = NSScreen.screens.first?.frame.maxY else { return }
        let x = Int(buddyPos.x.rounded()), y = Int((mainMaxY - buddyPos.y).rounded())
        if let prev = lastSavedPos, prev.0 == x, prev.1 == y { return }
        lastSavedPos = (x, y)
        if let d = try? JSONSerialization.data(withJSONObject: ["x": x, "y": y]) {
            try? d.write(to: URL(fileURLWithPath: bling + "/comet-pos.json"), options: .atomic)
        }
    }
    func applyPosition() {
        let s = screenFor(buddyPos), vf = s.visibleFrame
        if docked {
            buddyPos = NSPoint(x: s.frame.midX, y: vf.maxY - 76)
            flipped = false
            panel.setFrame(NSRect(x: s.frame.midX - size.width / 2 + awayBy.x * away, y: vf.maxY - size.height + awayBy.y * away, width: size.width, height: size.height), display: true)
            boxShift = 0; lay("layout(false,0,true)"); partner.follow(buddyPos, on: vf); friends.follow(buddyPos, on: vf)
            savePos()
            return
        }
        // Keep buddy comfortably inside visible screen bounds
        buddyPos.x = max(vf.minX + 84, min(vf.maxX - 84, buddyPos.x))   // as near a side as Charlie wants him (2026-12-28)
        buddyPos.y = max(vf.minY + 64, min(vf.maxY - 64, buddyPos.y))
        // Above or below him: chosen when he is put down, not while he is carried, so he never jumps under the pointer
        if !dragging {
            let midLine = vf.minY + vf.height * 0.44
            if !flipped && buddyPos.y < midLine - 24 { flipped = true } else if flipped && buddyPos.y > midLine + 24 { flipped = false }
        }
        let px = buddyPos.x - (hillX + 80) + awayBy.x * away
        let py = (flipped ? (buddyPos.y - 80) : (buddyPos.y + 80 - size.height)) + awayBy.y * away
        panel.setFrame(NSRect(x: px, y: py, width: size.width, height: size.height), display: true)
        partner.follow(buddyPos, on: vf); friends.follow(buddyPos, on: vf)
        // Shift bubble horizontally if buddy sits near left/right edge so answers never clip
        let halfBubble: CGFloat = 204
        var dx: CGFloat = 0
        if buddyPos.x - halfBubble < vf.minX + 12 { dx = (vf.minX + 12) - (buddyPos.x - halfBubble) }
        else if buddyPos.x + halfBubble > vf.maxX - 12 { dx = (vf.maxX - 12) - (buddyPos.x + halfBubble) }
        dx = max(-132, min(132, dx))
        boxShift = dx.rounded(); lay("layout(\(flipped),\(Int(dx.rounded())),false)")
        savePos()
    }
    // The display lights up before Charlie unlocks it, so both have to be clear before the mic opens again.
    func setAway(locked: Bool? = nil, off: Bool? = nil) {
        if let locked { screenLocked = locked }; if let off { screenOff = off }
        if screenLocked || screenOff {
            awayPaused = true; ear.cancel(); ear.setDeaf(true); eyes.setActiveAllowed(false); js("setOff(true)")
            note("screen locked/asleep — mic & eyes paused")
        } else if awayPaused {
            awayPaused = false
            if !isSpeaking && phoneSince == nil { ear.setDeaf(false) }
            back(); note("screen woke — listening resumed")
        }
    }
    func back() {
        eyes.setActiveAllowed(!paused); js("setOff(\(paused))")
        if staying && !paused && !busy && !typing && !isSpeaking { hold(); settle() }
        if !paused, !busy { feel("hello", 2.8) }
    }
    func js(_ s: String) { web.evaluateJavaScript(s) }
    func lit(_ s: String) -> String { String(data: try! JSONSerialization.data(withJSONObject: [s]), encoding: .utf8)! + "[0]" }

    // MARK: looks
    func show(_ s: String) {
        state = s
        let earOn = s == "listen" || (staying && !paused && !typing && !isSpeaking && !busy && !awayPaused && !Mic.drowned())
        // only when he was called: being ready to hear all day is not "listening", and the phone and watch would sit in that pose forever
        // (perked: somebody is talking near the Mac, and it is not known yet if it is for him; that is the Mac's business only)
        let near = s == "listen" && perked && phoneSince == nil
        live.set("ear", phoneSince != nil ? "phone" : s == "listen" && !near ? "mac" : "")
        live.set("st", near ? "stay" : s)
        js("state('\(s)',\(busy),\(earOn))")
    }   // "st": the watch copies the mood
    func caption(_ who: String, _ t: String) { hideAt = nil; quietSince = Date(); folded = false; bare = false; js("cap(\(lit(who)),\(lit(t)))") }
    func thought(_ who: String, _ t: String, own: Bool = true) { if busy, own { live.say(t) }; if state == "listen" { return }; hideAt = nil; quietSince = Date(); bare = true; js("thought(\(lit(who)),\(lit(t)))"); if !typing { folded = true; js("fold(true)") } }
    // Always-ready stay listening while awake & idle (never opens open-mic while busy working).
    func hold() {
        ear.setAllowStop(busy)
        guard !busy else { ear.cancel(); return }
        if staying, !paused, !typing, !isSpeaking, !awayPaused, !Mic.drowned() { ear.open(60) }
        else if Date() < followTill, !paused, !typing, !isSpeaking, !awayPaused, !Mic.drowned() { ear.open(max(1, followTill.timeIntervalSinceNow)) }
    }
    // Three in a row that were not for him: people are talking to each other. He stops passing it on to Haiku for half a minute, then a minute
    // at a time (never longer: it feels like he is deaf), with a paw over his mouth, until his name is said or an answer was wanted after all.
    func notForMe() {
        if active { return }
        misses += 1
        if misses >= 3 { let s = misses == 3 ? 30.0 : 60; setRoomCooldown(s); note("room is talking — only my name for \(Int(s))s") }
    }
    func setRoomCooldown(_ seconds: Double = 25) {
        roomChatUntil = Date().addingTimeInterval(seconds)
        if !roomUI { roomUI = true; js("setRoom(true)") }
    }
    func clearRoomCooldown() {
        roomChatUntil = .distantPast; misses = 0
        if roomUI { roomUI = false; js("setRoom(false)") }
    }
    func isCorrection(_ q: String) -> Bool {
        q.range(of: #"^(no\b|nope|wait|actually|instead|never ?mind|stop|cancel|change (that|it)|don'?t|mali|hindi|sandali|teka|wag|huwag|palitan)"#, options: [.regularExpression, .caseInsensitive]) != nil
    }
    // How loud the talking itself was: the loudest third of the sound, so the pauses around it do not water it down.
    func voiced(_ pcm: [Float], or rms: Float) -> Float {
        let p = stride(from: 0, to: pcm.count - 479, by: 480).map { i in pcm[i..<i + 480].reduce(0) { $0 + $1 * $1 } / 480 }.sorted(by: >)
        guard p.count >= 3 else { return rms }
        return (p.prefix(p.count / 3).reduce(0, +) / Float(p.count / 3)).squareRoot()
    }
    // Option C: natural pause auto-sends without a "go" keyword.
    func heard(_ c: Call, _ t: String, rms: Float = 0.05, pcm: [Float] = [], fragment: Bool = false) {
        var words: String
        switch c {
        case .direct(let q): words = q
        case .mid(let all): words = Name.sentence(all)
        default: words = t
        }
                if words.hasPrefix("Taglish:") { words = "" }   // the listener inventing its own hint out of noise
        let clean = words.trimmingCharacters(in: .whitespacesAndNewlines)

        // Learning a voice: three clear sentences, each at least two seconds, then it is over. Nothing said later counts.
        if let who = enrolling, Date() < enrollTill {
            guard rms >= 0.012, pcm.count >= 32000, voiceID.enroll(who, pcm: pcm).ok else {
                caption("Comet", "That was a bit short or quiet. **Say a full sentence** near the Mac."); return ear.open(15, explicit: true)
            }
            enrollLeft -= 1
            if enrollLeft > 0 { feel("happy", 1.6); caption("Comet", "Got it. **\(enrollLeft == 1 ? "One more sentence" : "Two more sentences")**, anything you like."); return ear.open(15, explicit: true) }
            enrolling = nil; note("enrolled \(who): \(who == "charlie" ? voiceID.charlieCount : voiceID.karlaCount) samples")
            return finish("**Learned \(who == "charlie" ? "your" : "Karla's") voice.**")
        }
        enrolling = nil

        if clean.isEmpty {
            if held != nil { return }   // onNothing decides
            eyes.cancelGlance()
            if staying, !busy { hold(); return settle() }
            if !busy { ear.cancel(); return rest() }
            return
        }
        let clicked = clickedDone; clickedDone = false
        // the rest of a sentence he left open
        if let h = held {
            if c == .none, Gate.toSomeone(clean) || strangers(pcm) || voiced(pcm, or: rms) < 0.007 { return ear.open(max(1, h.till.timeIntervalSinceNow)) }
            held = nil
            if case .ask = route(clean) {
                note("went on after a pause, one sentence")
                let all = h.text + " " + clean
                return heard(h.named || c != .none ? .direct(all) : .none, all, rms: max(rms, h.rms), pcm: h.pcm + pcm, fragment: false)
            }
        }

        let explicit = (c != .none)
        let localRoute = route(clean)

        // While busy working, unnamed talk NEVER interrupts progress (only bare stop/cancel or explicit "Comet, ...").
        if busy, !explicit {
            if localRoute == .stop { ear.cancel(); return stop() }
            if localRoute == .cancel { ear.cancel(); return stop() }
            // he only took a breath: this belongs to what he just asked
            if let v = lastVoice, began(pcm) < v.at.addingTimeInterval(5) { return goesOn(v, clean, rms, pcm) }
            if active, !testWav { return cutIn(clean, rms, pcm) }
            note("busy quiet drop (unnamed)")
            return
        }

        if !explicit, !isSpeaking, Mic.drowned() {
            eyes.cancelGlance(); ear.cancel(); return settle()
        }

        switch localRoute {
        case .cancel:
            eyes.cancelGlance(); ear.cancel()
            if busy { return stop() }
            if staying { hold(); return toast("Cancelled.", "stay", secs: 2, phone: false) }
            return rest()
        case .stop:
            eyes.cancelGlance(); ear.cancel(); return stop()
        default: break
        }

        if !explicit {
            // Said to Karla by name: dropped right here
            if Gate.toSomeone(clean) {
                note("said to someone by name — dropped here"); notForMe(); glance()
                eyes.cancelGlance(); hold(); settle(); return shrug()
            }
            let answering = Date() < expectUntil && Gate.plainAnswer(clean)   // "yes" to what he just asked
            // An answer is still in front of him: he is talking with Comet. Softer talk counts (the echo canceller shrinks
            // his voice while a video plays), and looking at the screen or earlier room chat does not shut him out.
            let replying = Date() < followTill
            // Gate 1: Near-field loudness & min words (filters ambient room noise & 1-word Whisper hallucinations)
            let wordCount = clean.split(whereSeparator: \.isWhitespace).count
            let isControl = (localRoute != .ask(clean))
            if replying || active ? voiced(pcm, or: rms) < 0.007 : rms < 0.014 {
                note("quiet unnamed drop (level \(String(format: "%.4f", rms)))")
                eyes.cancelGlance(); hold(); settle(); return shrug()
            }
            if wordCount < 2, Date() >= expectUntil, !isControl {
                note("short unnamed drop (\(wordCount)w)")
                eyes.cancelGlance(); hold(); settle(); return shrug()
            }

            // Gate 2: Local Charlie vs Karla voiceprint + 25s two-person conversation cooldown
            if !pcm.isEmpty {
                let vid = voiceID.identify(pcm)
                if vid.speaker == .karla || vid.speaker == .other && !active {
                    note("room voice (\(vid.speaker.rawValue) c=\(String(format: "%.2f", vid.charlie)) k=\(String(format: "%.2f", vid.karla)) f0=\(Int(vid.f0))Hz) — stepping back 25s")
                    setRoomCooldown(25)
                    eyes.cancelGlance(); hold(); settle(); return shrug()
                }
            }
            if !active, Date() < roomChatUntil, !answering, !replying {
                note("room cooldown active — ignoring unnamed speech")
                eyes.cancelGlance(); hold(); settle(); return shrug()
            }

            // Gate 3: the camera. Turned away, or nobody in front of a Mac nobody is touching: not for him.
            if !active, !answering, !replying, !testWav, eyes.turnedAway || eyes.nobody && idleFor() > 60 {
                note("eyes: \(eyes.nobody ? "nobody there" : "looking away") — ignoring unnamed speech")
                eyes.cancelGlance(); hold(); settle(); return shrug()
            }

            if replying || Date() < expectUntil, !clicked, (fragment || Talk.unfinished(clean)), instantTier(clean) == .none { return wait(clean, named: false, rms, pcm) }
            // Immediate continuation right after a Tier 0 instant ("Open YouTube" -> "and play Multo"): stitch locally (~40 ms), while standalone instants ("Open third") skip straight through.
            if !gating, let d = lastDone, began(pcm) < d.at.addingTimeInterval(6) {
                lastDone = nil
                if instantTier(clean) == .none, !Personal.knows(clean) {
                    return stitchAfterInstant(d, clean, rms, pcm)
                }
            }
            // the answer was quicker than he was: still part of what he asked a moment ago, so it is not judged like talk out of nowhere
            // A clear new order ("open YouTube") is its own request, not more of the last one: it keeps the fast path.
            if !gating, instantTier(clean) == .none, !Jobs.order(clean), let v = lastVoice, began(pcm) < v.at.addingTimeInterval(8) { return goesOn(v, clean, rms, pcm) }
            // A clear order, said up close in active mode, is not put up for judgement: the quick gate turned down "Open Mentalist".
            if active, voiced(pcm, or: rms) >= 0.012, Snap.want(clean) != nil || pic != nil && Snap.down(clean) { return act(.direct(clean), clean) }
            if active, voiced(pcm, or: rms) >= 0.012, clean.range(of: #"^\W*((ok|okay|please|and|now|then|tapos|paki)\W+)*(open|play|pause|resume|close|search|go to|go back|scroll|buksan|isara|i-?play|hanapin)\b\W+\w"#, options: [.regularExpression, .caseInsensitive]) != nil { return act(.direct(clean), clean) }
            // Gate 4: Route unnamed stay-mode speech as .followUp (never .direct) so the fast gate filters side talk
            return act(.none, clean)
        }

        // Explicit "Comet, ..." always wakes cleanly and clears any room-chat cooldown
        clearRoomCooldown()
        if case .direct = c, !pcm.isEmpty, rms >= 0.018, voiceID.charlieCount > 0 {
            DispatchQueue.global(qos: .utility).async { [voiceID] in voiceID.adaptCharlie(pcm) }
        }
        if case .mid = c { return act(.mid(t), t) }
        if !clicked, (fragment || Talk.unfinished(clean)), instantTier(clean) == .none { return wait(clean, named: true, rms, pcm) }
        return act(.direct(clean), clean)
    }
    // "I want you to...": he is still thinking. Nothing is sent; Comet keeps listening for the rest.
    func wait(_ t: String, named: Bool, _ rms: Float, _ pcm: [Float]) {
        note("unfinished, waiting for the rest")
        held = (t, named, rms, pcm, Date().addingTimeInterval(6))
        ear.open(6); if !busy { show("listen") }
    }
    func began(_ pcm: [Float]) -> Date { Date().addingTimeInterval(-Double(pcm.count) / 16000 - 0.5) }   // when he started saying it
    func strangers(_ pcm: [Float]) -> Bool { guard !pcm.isEmpty else { return false }; let v = voiceID.identify(pcm); return v.speaker == .karla || v.speaker == .other && v.charlie < 0.5 }   // his own voice came out as "other" in 15 of 83 clips, mostly just under the line
    // Continuation right after an instant ("Open YouTube" -> "and play Multo"): local Qwen3.5 decides in ~40 ms so step 1 is never repeated.
    func stitchAfterInstant(_ d: (q: String, reply: String, at: Date), _ clean: String, _ rms: Float, _ pcm: [Float]) {
        let age = max(1, Int(Date().timeIntervalSince(d.at)))
        LocalAI.shared.stitch(prev: d.q, done: true, next: clean) { [weak self] kind, p, ms in
            guard let self else { return }
            guard let kind else { return self.act(.none, clean) }
            note("stitch after instant: \(kind.rawValue) (p=\(String(format: "%.2f", p)), \(ms) ms)")
            switch kind {
            case .cont:
                let stripped = clean.replacingOccurrences(of: #"^\W*(and|then|tapos|tas|saka|tsaka|also|then also)\b[, ]*"#, with: "", options: [.regularExpression, .caseInsensitive]).trimmingCharacters(in: .whitespacesAndNewlines)
                if !stripped.isEmpty {
                    if let run = instant(stripped) {
                        let a = run(); self.lastDone = (stripped, self.plain(a), Date())
                        self.finish(a); Map.quick(stripped); logChat(stripped, a, "Comet"); self.recent = (self.recent + [("Comet", stripped, a)]).suffix(12); return
                    }
                    if let title = Jobs.song(stripped), let job = Jobs.book.jobs.first(where: { $0.name == "play_song" }) {
                        return self.again(stripped, job, title, .asked)
                    }
                }
                self.askAgent(clean, .passed, images: [], pre: "(Just done \(age)s ago: \"\(d.q)\" -> \"\(d.reply)\". Charlie immediately continued his request. Do only the remaining part — do not repeat what is already open or done.)\n")
            case .replace:
                self.askAgent(clean, .passed, images: [], pre: "(Just done \(age)s ago: \"\(d.q)\" -> \"\(d.reply)\". Charlie corrected it immediately. Handle the correction.)\n")
            case .fresh:
                self.act(.none, clean)
            case .ignore:
                self.eyes.cancelGlance(); self.hold(); self.settle(); self.shrug()
            }
        }
    }
    // More words while the answer to the first ones is being worked on. One request, unless it was said to someone else.
    func goesOn(_ v: (q: String, why: Why, at: Date), _ t: String, _ rms: Float, _ pcm: [Float]) {
        ear.open(6)
        guard !Gate.toSomeone(t), !strangers(pcm), voiced(pcm, or: rms) >= 0.012 else { return note("said while busy, not for Comet") }
        let me = begun, why: Why = v.why == .followUp ? .passed : v.why
        let join: (LocalAI.Stitch) -> Void = { [weak self] kind in
            guard let self else { return }
            // the answer came in the meantime: then it is the next thing he says
            self.expectUntil = .distantPast
            let all = kind == .replace ? "\(v.q) — correction: \(t)" : "\(v.q) \(t)"
            guard self.begun == me, self.starting || self.claude.busy || self.gemini.busy || self.small.busy else { return self.askAgent(t, .passed, images: [], big: true) }
            // Still in pre-flight Head.look before agent subprocess received the prompt: update cleanly with ZERO process kill!
            if self.starting && !self.claude.busy && !self.gemini.busy && !self.small.busy {
                note("stitched before agent started (no interrupt)")
                self.begun += 1; self.starting = false
                self.lastVoice = (all, v.why, Date())
                return self.askAgent(all, why, images: [])
            }
            note("went on after a pause, joined to the request")
            let doneSteps = self.trail.filter { !$0.failed }.prefix(4).map { "\($0.name): \($0.cmd.prefix(80))" }.joined(separator: "; ")
            self.interrupt(keepEar: true)
            self.lastVoice = (all, v.why, Date())
            let pre = doneSteps.isEmpty
                ? "(Charlie paused while talking and then went on, so you had already started. This is all of it.)\n"
                : "(Charlie paused while talking and then went on while you were already moving. Completed steps so far: \(doneSteps). Continue from here without repeating completed steps.)\n"
            self.askAgent(all, why, images: [], pre: pre)
        }
        if Talk.unfinished(v.q) { return join(.cont) }
        // Fast local Qwen3.5 stitcher (~40 ms); falls back to cloud Haiku only if LocalAI is cold/busy
        LocalAI.shared.stitch(prev: v.q, done: false, next: t) { [weak self] kind, p, ms in
            guard let self else { return }
            if let kind {
                note("local stitch (busy): \(kind.rawValue) (p=\(String(format: "%.2f", p)), \(ms) ms)")
                switch kind {
                case .cont, .replace: return join(kind)
                case .fresh:
                    if instantTier(t) == .safe, let run = instant(t) {
                        let a = run(); self.toast(self.plain(a), self.busy ? "think" : "say", secs: 3, phone: false); return
                    }
                    if self.active { return self.cutIn(t, rms, pcm) }
                    return
                case .ignore: return
                }
            }
            if self.small.busy { return join(.cont) }
            self.small.ask("(Not a question to answer. Charlie said to you, a program on his Mac: \"\(v.q.suffix(400))\". He paused, and then came, without your name: \"\(t.prefix(400))\". His wife Karla may be in the room, or a video may be playing. Is the second part Charlie going on with you: the rest of it, a detail, a correction, or one more thing for you to do? Reply with only YES, or with only a single dash - if it is said to someone else or not for you.)") { a, _ in
                if (a ?? "").range(of: #"\bYES\b"#, options: .regularExpression) != nil { join(.cont) } else { note("said while busy, not for Comet") }
            }
        }
    }
    // Said without the name while he works: only an order or a question for him gets through, and it still asks before sending anything.
    func cutIn(_ t: String, _ rms: Float, _ pcm: [Float]) {
        let karla = !pcm.isEmpty && voiceID.identify(pcm).speaker == .karla
        guard !Gate.toSomeone(t), !karla, !small.busy, voiced(pcm, or: rms) >= 0.012, t.split(separator: " ").count >= 3 else { return note("said while busy, not for Comet") }
        small.ask(Gate.cutIn(t, doing: doing)) { [weak self] a, _ in
            guard let self else { return }
            guard (a ?? "").range(of: #"\bYES\b"#, options: .regularExpression) != nil else { self.glance(); return note("said while busy, not for Comet") }
            note("cut in while busy")
            self.askAgent(t, .passed, images: [], cutting: true)
        }
    }
    func act(_ c: Call, _ t: String) {
        if c != .none { perked = false }
        // still listening while it starts: he may only have taken a breath
        if case .ask = route(t) { lastVoice = (t, c == .none ? .followUp : .asked, Date()); ear.open(6) } else { lastVoice = nil; ear.cancel() }
        let expecting = Date() < expectUntil
        if c != .none { expectUntil = .distantPast }
        let dispatch: (String, Why) -> Void = { q, why in
            if why != .followUp, self.eyes.mode != .off, Eyes.visualCue(q), Snap.want(q) == nil, self.pic == nil, case .ask = route(q) {   // overheard talk is judged first, the picture comes after
                self.eyes.snap { path in
                    self.take(q, why, images: path.map { [$0] } ?? [])
                }
            } else {
                self.eyes.cancelGlance()
                self.take(q, why)
            }
        }
        switch c {
        case .direct(let q): dispatch(q, .asked)
        case .mid(let all):
            // "okay stop na, Comet": Comet knows that by itself. Anything else, the agent works out from the words around the name.
            let own = Name.sentence(all)
            if case .ask = route(own) { dispatch(all, .named) } else { eyes.cancelGlance(); take(own) }
        default:
            if expecting, Gate.plainAnswer(t) { expectUntil = .distantPast; dispatch(t, .asked) }
            else if case .ask = route(t) { t.split(separator: " ").count < 2 ? rest() : dispatch(t, .followUp) }
            else { eyes.cancelGlance(); take(t) }
        }
    }
    // Back to waiting, but an answer he is still reading stays where it is.
    func settle() { if hideAt == nil { rest() } }
    func rest() {
        if busy { show("think"); return }
        hideAt = nil; live.away(); caption("", "")
        if staying, !keep, !typing { return show("stay") }
        if keep { show("idle"); if !typing { openType(hover: false) } }
        else if typing || !docked { show("idle") }
        else { show("rest") }
    }
    func toast(_ t: String, _ st: String = "say", secs: Double = 3.5, phone: Bool = true) { if phone, Date().timeIntervalSince(phoneAt) < 30 { live.answer(t, brief: true) }; show(st); caption("", t); hideAt = Date().addingTimeInterval(secs) }
    func openType(hover: Bool) {
        LocalAI.shared.wake()
        typing = true; byHover = hover; awayAt = nil; held = nil; ear.cancel()
        if state == "rest" || state == "listen" || state == "stay" { show(busy ? "think" : "idle"); if !busy { caption("", "") } }
        js("brain('\(brain.name)')"); panel.typing = true; panel.ignoresMouseEvents = false
        if !hover { NSApp.activate(ignoringOtherApps: true) }
        panel.makeKeyAndOrderFront(nil); panel.makeFirstResponder(web); js("typing(true)")
        for d in [0.05, 0.18] {
            DispatchQueue.main.asyncAfter(deadline: .now() + d) { [weak self] in
                guard let self, self.typing else { return }
                if !hover { NSApp.activate(ignoringOtherApps: true) }
                self.panel.makeKey(); self.panel.makeFirstResponder(self.web); self.js("T.focus();T.select()")
            }
        }
    }
    func closeType() {
        typing = false; byHover = false; js("typing(false)"); panel.typing = false
        // hand the keyboard back to the app Charlie was in without flashing the panel
        if panel.isKeyWindow { NSApp.deactivate() }
        if !busy, hideAt == nil, state != "listen" { rest(); hold() }
    }

    // MARK: hearing
    // The mic reports 33 times a second; the face needs a third of that, and nothing at all while it is quiet.
    func heardLevel(_ v: Float) {
        guard phoneSince == nil else { return }
        let low = v < 0.05
        guard low ? !micLow : Date().timeIntervalSince(micSent) > 0.08 else { return }
        micLow = low; micSent = Date(); js("mic(\(low ? 0 : v))")
    }
    var earState = ""
    func keep(_ pcm: [Float], _ raw: String, _ used: String, _ how: String, _ rms: Float) {
        DispatchQueue.global(qos: .utility).async { [voiceID] in
            let v = voiceID.identify(pcm)
            VoiceLog.keep(pcm, raw: raw, used: used, how: how, who: v.speaker.rawValue, sure: v.charlie, rms: rms)
        }
    }
    func listen() {
        AVCaptureDevice.requestAccess(for: .audio) { ok in DispatchQueue.main.async {
            guard ok else { note("mic not allowed"); return self.toast("I can't hear you yet. Allow the microphone for Island in System Settings, Privacy.", "stop", secs: 12) }
            do { self.ear.check(); try self.mic.start(); note("listening on \(self.mic.engine.inputNode.inputFormat(forBus: 0).sampleRate) Hz") } catch { note("mic: \(error.localizedDescription)"); self.toast("The microphone did not start.", "stop", secs: 8) }
        } }
    }
    // Charlie picked "hand to ear, then verdict": he perks up and bounces while someone talks close by, and looks away when it was not for him.
    var perked = false, heardAt = Date.distantPast, kickedAt = Date.distantPast
    func voice(_ v: Float?) {
        guard !paused, !busy, !typing, !isSpeaking, phoneSince == nil else { return }
        if v != nil { LocalAI.shared.wake() }
        guard let v else {
            guard perked else { return }
            js("mic(0)")
            let at = heardAt   // no verdict came (nothing was written down): back to how he was
            return DispatchQueue.main.asyncAfter(deadline: .now() + 4) { [weak self] in
                guard let self, self.perked, self.heardAt == at else { return }
                self.perked = false; if self.state == "listen" { self.settle() }
            }
        }
        if perked, state != "listen" { perked = false }   // something else took over since
        if !perked {
            guard ["rest", "idle", "stay", "say"].contains(state) else { return }
            perked = true; js("notice()"); show("listen")
        }
        heardAt = Date(); js("mic(\(v))")
        if v > 0.7, Date().timeIntervalSince(kickedAt) > 0.22 { kickedAt = Date(); js("kick(70,1.4)") }
    }
    func shrug() {
        guard perked else { return }
        perked = false; if state == "listen" { rest() }; feel("aside", 2.4)
    }
    // quiet: he is still talking, so no sound over his words; the face says it
    func woke(quiet: Bool = false) {
        perked = false
        clickedDone = false
        if isSpeaking { stopSpeaking() }
        if !quiet { if let s = wakeSound { s.stop(); s.play() } else { NSSound(named: "Tink")?.play() } }
        eyes.prewarmForGlance()
        js("mic(0)"); show("listen"); js("notice()"); caption("", "")
    }
    func setPaused(_ p: Bool) {
        held = nil; paused = p; js("setOff(\(p))")
        eyes.setActiveAllowed(!p && !awayPaused)
        if p { ear.cancel(); mic.stop(); toast("Listening paused. Click me or press Option-C to type.") }
        else { listen(); if staying && !busy { DispatchQueue.main.asyncAfter(deadline: .now() + 0.4) { [weak self] in self?.hold() } }; toast("Listening again.") }
    }
    func startEnroll(_ who: String) {
        guard !paused else { return toast("Turn listening back on first to enroll a voice.", "stop", secs: 4, phone: false) }
        enrolling = who; enrollLeft = 3; enrollTill = Date().addingTimeInterval(75)
        show("listen"); caption("Comet", who == "charlie" ? "**Say three sentences**, one at a time, the way you normally talk." : "**Karla, say three sentences**, one at a time, the way you normally talk.")
        ear.open(15, explicit: true)
    }

    // MARK: doing
    func take(_ t: String, _ why: Why = .asked, images: [String] = [], elsewhere: Bool = false) {   // elsewhere: it turned out not to be about a place
        // Revert temporary switches back to the persisted default after ten quiet minutes
        if useClaude != defaultClaude, Date().timeIntervalSince(usedAt) > 600 { useClaude = defaultClaude }
        usedAt = Date()
        if why != .followUp { feel(Feel.hearing(t), 2.6) }
        if !images.isEmpty {
            let q = t.trimmingCharacters(in: .whitespacesAndNewlines)
            let prompt = q.isEmpty ? "Look at the attached image." : q
            return askAgent(prompt, why, images: images)
        }
        if pictures(t, why) { return }   // even while other work runs
        let ofPic = pic != nil && Snap.about(t)   // needs eyes, so it goes to the agent
        // the camera window opens and closes even while other work runs
        if why == .asked, busy, t.range(of: #"\b(camera|cam|mirror)\W*$"#, options: [.regularExpression, .caseInsensitive]) != nil, let run = instant(t) {
            phoneAsks.remove(t); let a = run(); toast(a.replacingOccurrences(of: "**", with: "")); return
        }
        // directions, and where his things are: also while other work runs, he may be out on the road
        if why == .asked, !elsewhere {
            if let want = Nav.read(t) { return onTheMap(want, t) }
            if images.isEmpty, Nav.maybe(t), instant(t) == nil, case .ask = route(t) { return onTheMap(nil, t) }
        }
        if why == .asked || why == .followUp { compare(t) }
        if (why == .asked || why == .followUp && (active || Date() < followTill) && Jobs.order(t)), !busy {
            // the tiny ones are done here, in about a second; never over work in progress or on overheard talk
            if let run = instant(t) {
                phoneAsks.remove(t); lastVoice = nil; usedAt = Date()
                let a = run(); lastDone = (t, plain(a), Date())
                finish(a); Map.quick(t); logChat(t, a, "Comet"); recent = (recent + [("Comet", t, a)]).suffix(12); return
            }
            // the quick way was wrong: forget it and think this time
            if let r = replayed, Date().timeIntervalSince(r.at) < 180, t.range(of: #"^\W*(no\b|mali|wrong|not (that|this|it)|that'?s (not|wrong)|hindi (yan|ganyan|yun|ito))"#, options: [.regularExpression, .caseInsensitive]) != nil {
                Jobs.wrong(r.job, r.q); redo = nil; replayed = nil; note("job \(r.job) was wrong for that")
                return askAgent(r.q + "\n(You did this the way it was done last time and Charlie says: " + t + ")", why, images: [], big: true)
            }
            if !ofPic, let job = Jobs.exact(t) { return again(t, job, "", why) }   // these very words worked before
        }
        switch route(t) {
        case .cancel:
            held = nil; ear.cancel()
            if staying { hold(); toast("Cancelled.", "stay", secs: 2, phone: false) } else { rest() }
        case .stop: stop()
        case .stopSides: let n = sides.filter { $0.answer == nil && $0.checks == nil }.count + stopHandoffs(); sides.forEach { $0.brain.stop() }; sides = []; showSides(); finish(n == 0 ? "Nothing is running on the side." : "**Stopped** \(n) side job\(n == 1 ? "" : "s").")
        case .side(let more): aside(more)
        case .active(let on):
            active = on
            if on { staying = true; keep = false; clearRoomCooldown() }
            finish(on ? "**Active mode on.** Just talk, no need to say my name." : "**Active mode off.** Say my name when you need me.")
        case .stay:
            guard !paused else { return finish("I'm paused. Right-click me and turn listening back on first.") }
            staying = true; keep = false; finish("I'm staying right here and listening.")
        case .leave: let was = staying; staying = false; ear.cancel(); toast(was ? "Okay. Say my name whenever you need me." : "Okay.")
        case .restart: restart()
        case .new: interrupt(); startNew(); finish("New chat.")
        case .type: keep = true; busy ? show("think") : rest(); openType(hover: false)
        case .aloud(let on): aloud = on; finish(on ? "Okay, I'll read my answers out loud." : "Okay, captions only.")
        case .pause: setPaused(true)
        case .work(let on): guide.enabled = on; finish(on ? "Okay, I'll show you my work." : "Okay, I'll work quietly.")
        case .defaultBrain(let c): defaultClaude = c; finish("Defaulting to **\(c ? "Claude" : "Gemini")**.")
        case .use(let c, let more):
            useClaude = c; js("brain('\(brain.name)')")
            if more.isEmpty { finish("\(brain.name) is on.") } else { take(more, why) }
        case .opus(let more):
            useClaude = true; claude.wantOpus = true; js("brain('\(brain.name)')")
            if more.isEmpty { finish("**Opus** is on for your next request.") } else { take(more, why) }
        case .enroll(let who): startEnroll(who)
        case .eyes(let mode):
            eyes.mode = mode
            let msg: String = mode == .off ? "**Eyes off.** Camera closed." : mode == .glance ? "**Eyes on glance.** I'll only look when you ask." : mode == .live ? "**Live Eyes on.** I can see you and watch what you hold up." : "**Eyes on Auto.** Live when plugged in, glance-only on battery."
            finish(msg)
        case .hide(let on):
            finish(on ? "Hiding. Say my name and I'll peek." : "I'm back.")
            hidden = on
        case .dock(let on):
            docked = on
            if !on { hidden = false }
            finish(on ? "**Docked** at the top." : "**Floating free.** Drag me anywhere on your screen.")
        case .moods: showMoods()
        case .ask(let q):
            guard !q.isEmpty else { return rest() }
            // the small model on this Mac first: a job it knows is done without Claude
            let mayLocal = !busy && !judging && (why == .asked || why == .followUp && (active || Date() < followTill) && Jobs.order(q)) && !Mirror.shared.isOpen && !claude.wantOpus && !ofPic
            // "play <title>" needs no model: the title is what comes after "play"
            if mayLocal, let title = Jobs.song(q), let job = Jobs.book.jobs.first(where: { $0.name == "play_song" }) { return again(q, job, title, why) }
            // "open the first": means something only on the page he is on
            guard mayLocal, Here.maybe(q) else { return known(q, why, mayLocal) }
            begun += 1; let mine = begun; judging = true
            Here.page { [weak self] on in
                guard let self else { return }
                self.judging = false
                guard self.begun == mine, !self.busy else { return self.askAgent(q, why, images: []) }
                if let job = Here.job(q, on: on) { self.again(q, job, "", why) } else { self.known(q, why, mayLocal) }
            }
        }
    }
    func onGoPlace(_ id: String, by: By?) {
        usedAt = Date()
        let free = !busy; begun += free ? 1 : 0; let mine = begun
        if free { live.begin(); show("think"); thought("", "Looking at the map…") }
        let label = Nav.places.first { $0.id == id }?.name ?? id
        Task {
            let a = await Nav.goPlace(id: id, by: by)
            await MainActor.run {
                logChat("directions to \(label)", a, "Comet"); self.recent = (self.recent + [("Comet", "directions to \(label)", a)]).suffix(12)
                if free, self.begun == mine { self.finish(a) } else { self.toast(a.replacingOccurrences(of: "**", with: ""), self.busy ? "think" : "say", secs: 8) }
            }
        }
    }
    private func onTheMap(_ want: Nav.Want?, _ t: String) {
        usedAt = Date()
        let free = !busy; begun += free ? 1 : 0; let mine = begun
        if free { live.begin(); show("think"); thought("", want == nil ? "Thinking…" : "Looking at the map…") }
        Task { let a = want == nil ? await Nav.talk(t, sure: false) : await Nav.run(want!, t)
            await MainActor.run {
                guard let a else { if !free || self.begun == mine { self.live.idle(); self.take(t, elsewhere: true) }; return }
                self.phoneAsks.remove(t)
                logChat(t, a, "Comet"); self.recent = (self.recent + [("Comet", t, a)]).suffix(12)
                if free, self.begun == mine { self.finish(a) } else { self.toast(a.replacingOccurrences(of: "**", with: ""), self.busy ? "think" : "say", secs: 8) }
            }
        }
    }
    private func known(_ q: String, _ why: Why, _ mayLocal: Bool) {
            guard mayLocal, Jobs.may(q) else { return askAgent(q, why, images: []) }
            begun += 1; let me = begun; judging = true
            LocalAI.shared.match(q, sure: why == .asked ? LocalAI.sure : LocalAI.surer) { [weak self] hit in
                guard let self else { return }
                self.judging = false
                guard self.begun == me, !self.busy else { return self.askAgent(q, why, images: []) }   // something came in between: judged the usual way
                guard let hit else { return self.askAgent(q, why, images: []) }
                note("local: \(hit.job.name), sure \(String(format: "%.2f", hit.p)), \(hit.ms) ms")
                self.again(q, hit.job, hit.value, why)
            }
    }
    private func askQuickWhileBusy(_ q: String, named: Bool = false) {
        let missed = recent.suffix(4).map { "Charlie: \($0.q.prefix(200))\n\($0.who): \($0.a.prefix(400))" }.joined(separator: "\n")
        let pre = missed.isEmpty ? "" : "(Recent:\n\(missed)\n)\n\n"
        let judge = named ? "(Overheard while you were working: your name came up, and this is everything around it. If your name is only mentioned and nothing is asked of you, reply with only a single dash: - .)\n" : ""
        small.ask(pre + judge + q) { [weak self] a, err in
            guard let self else { return }
            let txt = (a ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
            if named, ["-", "–", "—"].contains(txt.trimmingCharacters(in: CharacterSet(charactersIn: " ."))) { return note("not for Comet (while busy)") }
            if err != nil || txt.isEmpty || txt.range(of: #"\bBIG\W*$"#, options: .regularExpression) != nil || gaveUp(txt) {
                // Needs tools: queue as a side job instead of touching the main running task
                self.aside(q)
                return
            }
            self.toast(txt, self.busy ? "think" : "say", secs: min(12, self.readTime(txt)), phone: false); self.feel(self.small.mood, 4)
            self.recent = (self.recent + [("Quick", q, txt)]).suffix(12)
            logChat(q, txt, "Comet")
        }
    }
    // The working brain goes on behind with its job, and a new one takes its place in front.
    private func handOver() {
        let b = claude.busy ? claude : gemini, s = Side(b, doing); b.moveAside(); sides.append(s); stillOn = s.q
        let n = b.forked(); if b === claude { claude = n } else { gemini = n }
        follow(n); n.warm()
    }
    private func moveCurrentToSide() -> Bool {
        guard claude.busy || gemini.busy, sides.filter({ $0.answer == nil && $0.checks == nil }).count < 3 else { return false }
        handOver()
        begun += 1; starting = false; busySince = nil; js("meta('')"); guide.stop(); live.idle(); showSides()
        note("auto-moved busy task to side job")
        return true
    }
    private func askAgent(_ q: String, _ why: Why, images: [String], big: Bool = false, pre: String = "", cutting: Bool = false) {
        var cut = pre
        if busy {
            if !cutting, why == .passed || why == .answer { return }
            // Overheard talk never throws real work away or overwrites current progress
            if why == .followUp { return }
            if why == .named { if !small.busy { askQuickWhileBusy(q, named: true) }; return }
            // Quick question while busy: answer via Haiku in parallel without touching the active task
            if !big, images.isEmpty, Size.small(q), !small.busy, claude.busy || gemini.busy {
                return askQuickWhileBusy(q)
            }
            // New big request while busy: move the current task to a side job instead of killing it (unless correcting/cancelling)
            if !isCorrection(q), moveCurrentToSide() {
                cut = ""
            } else {
                let again = restarting
                cut = "(You were still working on \"\(doing.prefix(1500))\" when Charlie said this. This is what counts now: act on it right away. Go back to the earlier one only if this adds to it or asks for it.)\n"
                interrupt(); restarting = again
            }
        }
        // Silent Haiku gate for unnamed stay-mode speech: drops side talk in ~0.4s with 0 main-brain tokens & 0 UI flicker.
        let silentGate = !big && why == .followUp && images.isEmpty && cut.isEmpty && !(useClaude && claude.wantOpus) && !Mirror.shared.isOpen   // the small one has no eyes
        if silentGate {
            // one at a time: a second question sent before the first came back would get the first one's answer
            if gating, small.busy { gateNext = gateNext.map { $0 + " " + q } ?? q; return }
            gating = true
            begun += 1; let me = begun, at = Date()
            let chat = recent.suffix(4).map { "Charlie: \($0.q.prefix(200))\n\($0.who): \($0.a.prefix(350))" }.joined(separator: "\n")
            // what he asked last, while its answer may still come; talk to Karla in between does not use it up
            gateAsked = at < expectUntil
            let gatePrompt = Gate.prompt(q, chat: chat + (pic.map { "\n(You are holding the \($0.what). Something to do with it, like \"send it\", \"i-post mo\" or \"what does it say\", is for you.)" } ?? ""), asked: gateAsked ? recent.last.map { String($0.a.suffix(300)) } : nil, active: active)
            small.ask(gatePrompt) { [weak self] a, err in self?.answered(self!.small, me, q, why, at, false, a, err) }
            return
        }
        gating = false
        doing = q; begun += 1; let me = begun, at = Date()
        if !readied, at.timeIntervalSince(prefs.object(forKey: "talked") as? Date ?? .distantPast) > 10 * 60 { startNew() }   // a long chat costs tokens on every ask
        readied = false; prefs.set(at, forKey: "talked")
        // the camera window is open: what he is showing goes along with what he says
        var images = images
        // the picture in his hands goes along when this may be about it
        let withPic = images.isEmpty && Snap.about(q) ? pic : nil; picAsked = withPic?.path
        if let withPic, FileManager.default.fileExists(atPath: withPic.look) { images = [withPic.look] }
        if images.isEmpty, !(big ? phoneBig : phoneAsks.contains(q)), let shown = Mirror.shared.snap() { images = [shown] }
        let quick = !big && why == .asked && images.isEmpty && cut.isEmpty && !(useClaude && claude.wantOpus) && Size.small(q) && !Size.feedback(q) && !Size.rejects(q), b = quick ? small : brain
        // turned down twice within a few turns: no third guess, he picks from a few
        var about = Size.feedback(q) ? Size.aboutYou : ""
        if !quick {
            if Size.rejects(q) { refused += 1; sinceNo = 0 } else { sinceNo += 1; if sinceNo >= 3 { refused = 0 } }
            if refused >= 2 { refused = 0; about += Size.showChoices; note("turned down twice, showing choices") }
        }
        if !quick, !stillOn.isEmpty { about += "(\"\(stillOn.prefix(300))\" is still being worked on separately, on the side. You are told so you know what he means: do not do it again.)\n"; stillOn = "" }
        let phone = big ? phoneBig : phoneAsks.remove(q) != nil; phoneBig = quick && phone
        busySince = at; lastMeta = ""; js("meta('')")
        trail = []; open = [:]; script = []; cwd = NSHomeDirectory(); seen = nil
        if !quick, Here.may(q) { lookAgain(at) }
        if !quick, why == .asked || why == .passed { unsure = (q, at) }
        guide.begin(); if !big || !live.isBusy { live.begin(quiet: why != .asked) }
        // he wants to see the screen on his phone: it opens there by itself
        if q.range(of: #"screen ?shar|(patingin|pakita|makita|tingnan|show|see)\b.{0,30}screen"#, options: [.regularExpression, .caseInsensitive]) != nil { live.set("scr", true) }
        b.onRetry = { [weak self] in note("\(b.name) gave up, sent back"); self?.show("think"); self?.thought(b.name, "Trying another way…") }
        // what was said to the other ones since this one last spoke
        let missed = recent.reversed().prefix { !b.old || $0.who != b.name }.reversed().suffix(6).map { "Charlie: \($0.q.prefix(300))\n\($0.who): \($0.a.prefix(700))" }.joined(separator: "\n")
        let before = missed.isEmpty ? "" : "(Since you last spoke, Charlie had this with \(quick ? "your other half" : "your quick half or the other assistant"):\n\(missed)\n)\n\n"
        let answered: (String?, String?) -> Void = { [weak self] a, err in self?.answered(b, me, q, why, at, !images.isEmpty, a, err) }
        if quick { b.ask(before + q, done: answered) } else {
            let careful = " If it is not for you, reply with only a single dash: - . If it is, do it, but before sending, posting, deleting, buying or changing any setting or account, ask first and wait for Charlie's yes.)\n"
            let judge = why == .asked ? "" : why == .answer ? "(Heard without your name, right after you asked him something. Take it as his answer if it fits. If it is plainly said to someone else, such as his wife Karla (Lovey), reply with only a single dash: - .)\n"
                : why == .passed ? "(Overheard without your name. It is probably for you, but it may be said to his wife Karla (he calls her Lovey), who is often in the room." + careful
                : why == .named ? "(Overheard: your name came up while Charlie was talking, and this is everything around it, other voices or a video included. Work out whether Charlie is talking to you and what he wants; the request may come before your name. If your name is only mentioned, it is not for you. If he only called you, reply: Yes?" + careful
                : "(Said right after your last answer, without your name. It may be Charlie going on with you, or talking to someone else, or a video." + careful
            let away = phone ? "(From Charlie's phone: he cannot see this Mac's screen, so say in the answer what you found or did.)\n" : ""
            let phoneCam = images.contains { $0.contains("/phonecam-") }
            let macCam = images.contains { $0.contains("/cam-") }
            let camera = phoneCam || macCam
            let cameraNote = phoneCam ? "(The pictures are from his phone's camera, oldest first, taken while he was saying this: it is what is in front of him now. Answer about what you see, short and plain, because it is read out to him. Do not open anything on the Mac for it.)\n"
                : images.contains { $0.contains("/cam-mirror-") } ? "(His camera window is open: the picture is what the camera sees as he says this. Use it if he means it, otherwise ignore it.)\n"
                : macCam ? "(The picture is from Charlie's Mac front camera right now — he is looking at you or showing you something. Answer directly, naturally, and concisely about what you see. Do not open anything on the Mac for it.)\n" : ""
            let known = why == .asked || why == .passed || why == .answer   // enough to give it what it needs to do the job
            let notes = known ? Notes.fitting(q) : []
            let fit = notes.isEmpty ? "" : "\n\n(Your memory notes that may fit; open one next to `\(Notes.memory)` only if you need more:\n" + notes.joined(separator: "\n") + ")"
            b.effort = (useClaude && claude.wantOpus) || Size.deep(q) ? nil : "low"
            let hands = known ? picNote(withPic != nil) : ""
            // the look at his screen is taken now, so no turn is spent on it
            let aboutHim = about, see = images.isEmpty && known && (phone ? q.range(of: #"\bscreen\b"#, options: [.regularExpression, .caseInsensitive]) != nil : Size.here(q))
            starting = true
            Head.look(picture: see) { [weak self] now, shot in
                guard let self, self.begun == me else { return }
                self.starting = false
                let head = !known || camera || now.isEmpty ? "" : "(On his Mac right now: \(now)." + (shot != nil ? " The picture is his screen as he asked; look at it before taking your own." : "") + ")\n"
                b.ask(away + hands + cameraNote + cut + judge + aboutHim + head + before + q + fit, images: images + (shot.map { [$0] } ?? []), done: answered)
            }
        }
        // Quiet working mode: switch mic to wake-word + stop only so room conversation never interrupts progress.
        ear.setAllowStop(true); ear.setCutIn(active); eyes.setBusy(true)
        if let v = lastVoice, Date().timeIntervalSince(v.at) < 6, !typing, !paused { ear.open(6) } else { ear.cancel() }
        show("think")
        if why == .asked { thought(b.name, "Thinking…") } else { caption(b.name, ""); bare = true; folded = true }
    }
    // What a working brain does, for the screen, the phone and the quick jobs. A brain on the side only says where it is.
    private func follow(_ b: Brain) {
        b.onThought = { [weak self, weak b] t, own in
            guard let self, let b else { return }
            if let s = self.sides.first(where: { $0.brain === b }) { if own { s.now = t; self.showSides() }; return }
            guard self.busy, b === self.claude || b === self.gemini else { return }
            if self.state == "rest" { self.show("think") }
            self.thought(b.name, t, own: own)
        }
        b.onWork = { [weak self, weak b] e in
            guard let self, let b, b.busy else { return }
            let id = e["id"] as? String ?? "", name = (e["name"] as? String ?? "").lowercased(), input = e["input"] as? [String: Any] ?? [:]
            if let s = self.sides.first(where: { $0.brain === b }) {
                if e["t"] as? String == "tool", let l = Scene.of(name, input, NSHomeDirectory()).last?["t"] as? String { s.now = l; self.showSides() }
                return
            }
            guard b === self.claude || b === self.gemini else { return }
            switch e["t"] as? String {
            case "write": if let f = e["path"] as? String, let t = e["text"] as? String, Date().timeIntervalSince(self.growing) > 0.5 { self.growing = Date(); self.live.grow(id, f, t.utf8.reduce(1) { $0 + ($1 == 10 ? 1 : 0) }) }
            case "tool":
                let cmd = input["command"] as? String ?? input["CommandLine"] as? String ?? ""
                if cmd.contains("skydive") { self.script = Scene.script(cmd); self.lastMove = "" }
                for s in Scene.of(name, input, self.cwd) { self.live.step(s, tool: id) }
                if name == "read" || name == "view_file" || name == "read_file" { self.showPicture(input["file_path"] as? String ?? input["AbsolutePath"] as? String ?? "") }
                var c = self.cwd; _ = Guide.shell(cmd, &c); self.cwd = c
                self.open[id] = self.trail.count; self.trail.append((name, cmd, false))
            case "done":
                let bad = e["failed"] as? Bool ?? false
                if bad, let i = self.open[id], i < self.trail.count { self.trail[i].failed = true }
                self.live.result(id, e["out"] as? String ?? "", failed: bad)
                // it went somewhere or only looked: the list he means is the one there now
                if Here.may(self.doing), Here.moves(self.trail)?.isEmpty == true, let t = self.busySince { self.lookAgain(t) }
            default: break
            }
            self.guide.work(e)
        }
    }
    private func answered(_ b: Brain, _ me: Int, _ q: String, _ why: Why, _ at: Date, _ pictures: Bool, _ a: String?, _ err: String?) {
        if let s = sides.first(where: { $0.brain === b }) { return sideDone(s, a, err) }
        guard me == begun else { return }
        let wasGating = gating; gating = false
        let took = String(format: "%.1f", Date().timeIntervalSince(at))
        // Silent stay-mode gate via small: drop "-" with zero UI flash, or escalate "BIG" to Sonnet
        if wasGating, b === small {
            // he said more while the first piece was being judged: judge it as one, nothing gets lost
            if let more = gateNext { gateNext = nil; if Date() >= roomChatUntil { return askAgent(q + " " + more, .followUp, images: []) } }
            if err != nil || Gate.no(plain(a ?? "")) {
                note("not for Comet (quick gate, \(took)s)"); glance()
                lastVoice = nil
                if err == nil { notForMe() }
                hold(); shrug(); return
            }
            // it may still be wrong, so the main half hears how it came in, and asks before it sends or changes anything
            let how: Why = gateAsked ? .answer : .passed
            expectUntil = .distantPast
            if Size.feedback(q) || gaveUp(a ?? "") || (a ?? "").range(of: #"^\W*BIG\W*$|\bBIG\W*$"#, options: .regularExpression) != nil {
                note("quick gate -> BIG after \(took)s")
                if eyes.mode != .off, Eyes.visualCue(q) {
                    eyes.snap { path in self.askAgent(q, how, images: path.map { [$0] } ?? [], big: true) }
                } else {
                    askAgent(q, how, images: [], big: true)
                }
                return
            }
            misses = 0
            note("Quick answered (stay) in \(took)s")
            let text = (a ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
            finish(text, who: b.name, mood: b.mood)
            recent = (recent + [(b.name, q, text)]).suffix(12)
            logChat(q, text, "Comet")
            return
        }
        // the small one passes on what is too much for it, and so does any trouble it has
        if b === small, err != nil || gaveUp(a ?? "") || (a ?? "").range(of: #"^\W*BIG\W*$|\bBIG\W*$"#, options: .regularExpression) != nil {
            note("small passed it on after \(took)s"); return askAgent(q, why, images: [], big: true)
        }
        ear.setAllowStop(false); eyes.setBusy(false)
        busySince = nil; lastMeta = ""; js("meta('')"); guide.finish()
        if why != .asked, err == nil, ["-", "–", "—", ""].contains(plain(a ?? "").trimmingCharacters(in: CharacterSet(charactersIn: " ."))) { note("not for Comet"); glance(); if why == .passed || why == .answer { notForMe() }; live.drop(); live.publish(); rest(); hold(); shrug(); return }
        note("\(b.name) \(err == nil ? "answered" : "failed: \(err!)") in \(took)s")
        // said first, checked after: the line for the check is not for Charlie
        var text = (a ?? "Done.").trimmingCharacters(in: .whitespacesAndNewlines), check = ""
        if let r = text.range(of: #"\n*\s*[*`]*CHECK:[*`]*\s*([^\n]+)\s*$"#, options: .regularExpression) { check = text[r].replacingOccurrences(of: #"^[\s*`]*CHECK:[\s*`]*"#, with: "", options: .regularExpression).trimmingCharacters(in: CharacterSet(charactersIn: " *`\n")); text = String(text[..<r.lowerBound]) }
        if let err { let say = err.count > 160 ? "\(b.name) had a problem. Try again." : err; live.answer(say, bad: true); show("stop"); caption(b.name, say); hideAt = Date().addingTimeInterval(6); feel("sorry", 5); hold() }
        else {
            finish(text.isEmpty ? "Done." : text, who: b.name, mood: b.mood)
            // done with it: his hands are free again. After a question he keeps it, there may be another; a new version he was given stays too.
            if let used = picAsked, plain(text).range(of: #"^\W*(done|sent|saved|posted|copied|uploaded|shared|printed|emailed)\b"#, options: [.regularExpression, .caseInsensitive]) != nil { DispatchQueue.main.asyncAfter(deadline: .now() + 1.5) { [weak self] in if let self, self.pic?.path == used, !self.busy { self.putDown() } } }
            if why == .asked || why == .passed, !pictures, b === claude || b === gemini, tries(q) {
                if let w = Here.learn(q, trail, seen) { redo = nil; Here.keep(w); Map.done(w.id); fresh = (w.id, q, Date()); note("learned what that means on \(w.on)") } else { learnt(q) }
            }
            if !check.isEmpty { verify(check, q, text) }
        }
        misses = 0
        recent = (recent + [(b.name, q, a == nil ? "(did not finish)" : text)]).suffix(12)
        logChat(pictures ? "[image] " + q : q, a == nil ? err ?? "(did not finish)" : text, b === small ? "Comet" : b.name)
    }
    private func tries(_ q: String) -> Bool { !q.contains("\n") }
    // Claude did it: keep the steps right away. If he repeats or turns it down within 45 s, forget it.
    private func learnt(_ q: String) {
        let old = redo.flatMap { $0.q == q ? $0.job : nil }, did = trail; redo = nil
        dropLearn = nil
        Jobs.learn(q, did, fixing: old) { [weak self] j in
            guard let self, let j, self.dropLearn != q else { return }
            let isNew = !Jobs.book.jobs.contains { $0.name == j.name }
            if j.own { Jobs.alias(q, j.name) } else { Jobs.keep(j) }
            self.freshJob = (j.name, q, Date(), isNew)
        }
    }
    private func lookAgain(_ at: Date) { Here.look { [weak self] s in if let self, let s, self.busySince == at { self.seen = s } } }
    // A request he makes right after another one: was the first one misheard?
    private func compare(_ q: String) {
        if let f = fresh, Date().timeIntervalSince(f.at) < 60, Size.rejects(q) || q.range(of: #"^\W*(no|not|mali|wrong|hindi)\b"#, options: [.regularExpression, .caseInsensitive]) != nil { Here.wrong(f.id, f.q); fresh = nil; note("that was not what he meant, forgotten") }
        let rejected = Size.rejects(q) || q.range(of: #"^\W*(no|not|mali|wrong|hindi|undo|balik mo|ibalik)\b"#, options: [.regularExpression, .caseInsensitive]) != nil
        if let f = freshJob, Date().timeIntervalSince(f.at) < 45, rejected {
            Jobs.wrong(f.name, f.q); if f.isNew { Jobs.forget(f.name) }
            freshJob = nil; note("forgot the job just learned")
        }
        guard let u = unsure, Date().timeIntervalSince(u.at) < 45 else { return }
        if Jobs.sameSaid(u.q, q) {
            dropLearn = u.q; unsure = nil
            if let f = freshJob, f.q == u.q { Jobs.wrong(f.name, f.q); if f.isNew { Jobs.forget(f.name) }; freshJob = nil }
            if busy { note("said again, dropping the misheard one"); interrupt(keepEar: true) }
            LocalAI.shared.match(q) { h in if let h, h.job.value.isEmpty { Jobs.alias(u.q, h.job.name) } }
        } else if rejected {
            dropLearn = u.q; unsure = nil
            if let f = freshJob, f.q == u.q { Jobs.wrong(f.name, f.q); if f.isNew { Jobs.forget(f.name) }; freshJob = nil }
        }
    }

    // MARK: again, without thinking: the moves that worked last time
    private func again(_ q: String, _ job: Jobs.Job, _ value: String, _ why: Why) {
        begun += 1; let me = begun, at = Date(); starting = true; busySince = at; doing = q; usedAt = at
        unsure = job.value.isEmpty ? nil : (q, at)   // a guess at a name may have been a misheard job
        let phone = phoneAsks.remove(q) != nil
        let shown = job.cmds.map { Jobs.fill($0, value) }.first { !$0.hasPrefix("as:") && !$0.hasPrefix("play:") && !$0.hasPrefix("full:") }
        guide.begin(); live.begin(quiet: why != .asked)
        if let c = shown { for s in Scene.of("bash", ["command": c], cwd) { live.step(s) } }
        if job.cmds != ["full:"], shown != nil || job.cmds[0].hasPrefix("play:") { show("work") }
        DispatchQueue.global(qos: .userInitiated).async { [weak self] in
            var said: String? = "Done."
            for c in job.cmds where said != nil {
                guard let self, DispatchQueue.main.sync(execute: { () -> Bool in guard self.begun == me else { return false }; self.script = Scene.script(Jobs.fill(c, value)); self.lastMove = ""; return true }) else { return }
                said = Jobs.move(c, value) { p in DispatchQueue.main.async { if self.begun == me { self.replaying = p } else { p.terminate() } } }
            }
            DispatchQueue.main.async {
                guard let self, self.begun == me else { return }
                self.starting = false; self.replaying = nil; self.busySince = nil; self.js("meta('')")
                guard let a = said else {
                    // stuck: Claude does it now, and the job gets what he did
                    note("job \(job.name) got stuck, \(self.brain.name) takes over"); if job.name.hasPrefix("here:") { Here.stuck(job.name) }; Jobs.edit(job.name) { $0.fails += 1 }
                    if !job.own, job.fails >= 2 { Jobs.forget(job.name) }
                    self.redo = job.own || !job.value.isEmpty || job.name.hasPrefix("here:") ? nil : (q, job.name)
                    self.phoneBig = phone; return self.askAgent(q, why == .followUp ? .passed : why, images: [], big: true)
                }
                note("job \(job.name) done in \(String(format: "%.1f", Date().timeIntervalSince(at)))s")
                Jobs.worked(job.name, q); self.replayed = (q, job.name, Date())
                self.finish(a); logChat(q, a, "Comet"); self.recent = (self.recent + [("Comet", q, a)]).suffix(12)
            }
        }
    }

    // MARK: on the side
    func showSides() { live.set("side", sides.filter { $0.checks == nil }.map { s -> [String: Any] in var o: [String: Any] = ["id": s.id, "now": s.now, "t0": s.at.timeIntervalSince1970 * 1000]; if let a = s.answer { o["a"] = String(a.prefix(2500)); o["t1"] = (s.end ?? Date()).timeIntervalSince1970 * 1000; o["bad"] = s.bad }; return o }) }
    private func aside(_ more: String) {
        if more.isEmpty {
            // what it is doing now goes on behind; the screen is free again
            guard claude.busy || gemini.busy else { return finish(busy ? "That one can't move to the side." : "I'm not working on anything right now.") }
            handOver()
            begun += 1; starting = false; busySince = nil; js("meta('')"); guide.stop(); live.idle(); showSides()
            return finish("**On the side now.** Ask me anything else; I'll tell you when it's done.")
        }
        phoneAsks.remove(more)
        if more.range(of: #"\b(tabs?|battery|time|date|day)\b"#, options: [.regularExpression, .caseInsensitive]) != nil, let fn = instant(more) {
            DispatchQueue.global(qos: .userInitiated).async {
                let ans = fn()
                DispatchQueue.main.async { [weak self] in self?.finish(ans) }
            }
            return
        }
        guard sides.filter({ $0.answer == nil }).count < 3 else { return finish("**Three side jobs** are already running. Ask again when one is done.") }
        let b = Brain(.side, useClaude: useClaude), s = Side(b, more), notes = Notes.fitting(more)
        b.effort = Size.deep(more) ? nil : "low"
        let about = Size.feedback(more) ? Size.aboutYou : ""
        sides.append(s); follow(b); showSides()
        b.ask(about + more + (notes.isEmpty ? "" : "\n\n(Your memory notes that may fit:\n" + notes.joined(separator: "\n") + ")")) { [weak self, weak s] a, err in if let self, let s { self.sideDone(s, a, err) } }
        if !busy { finish("**On it, on the side.** Keep going, I'll tell you when it's done.") }
    }
    private func sideDone(_ s: Side, _ a: String?, _ err: String?) {
        let text = plainCheck(a ?? err ?? "It did not finish.")
        if let of = s.checks {
            sides.removeAll { $0 === s }; s.brain.stop()
            let said = text.range(of: #"\b(WRONG|UNSURE|OK)\b"#, options: .regularExpression).map { String(text[$0]) } ?? "UNSURE", ok = err != nil || said != "WRONG"
            note("checked after the answer: \(err != nil ? "could not" : ok ? "fine" : "not fine")")
            if err != nil || said == "UNSURE" { if live.id == of { live.set("check", nil) }; return }
            if live.id == of { live.set("check", ok ? "ok" : "bad") }
            if ok {
                if said == "OK", Date().timeIntervalSince(s.at) > 30, !busy, !typing, hideAt == nil, state != "listen" { toast("**Checked, it's working.**", secs: 6); feel("proud", 4) }
                return
            }
            let bad = Side(s.brain, s.q); bad.answer = "**I checked again, and something is off.**\n" + text.replacingOccurrences(of: #"^\W*WRONG\W*"#, with: "", options: .regularExpression); bad.bad = true; bad.end = Date(); sides.append(bad)
            recent = (recent + [("Side job", s.q, text)]).suffix(12); showSides(); return tellSides()
        }
        s.answer = text; s.bad = err != nil; s.end = Date(); s.brain.stop()
        note("side job \(err == nil ? "done" : "failed") in \(Int(Date().timeIntervalSince(s.at)))s")
        logChat(s.q, text, "Side job"); recent = (recent + [("Side job", s.q, text)]).suffix(12)
        showSides(); tellSides()
    }
    private func plainCheck(_ t: String) -> String { Self.answerOnly(t.replacingOccurrences(of: #"\n*\s*[*`]*CHECK:[^\n]*\s*$"#, with: "", options: .regularExpression)) }
    // "Checking how far the upload got." above the answer is him talking to himself
    static func answerOnly(_ t: String) -> String {
        t.trimmingCharacters(in: .whitespacesAndNewlines).replacingOccurrences(of: #"^(Checking|Looking (at|for|into|up|through)|Reading|Searching|Let me|I'll (check|look|see))\b[^\n]{0,110}[.…:]\n\s*\n\s*(?=\S)"#, with: "", options: .regularExpression)
    }
    // What he reads when a side job comes back. Never "side job done": the job may only have been a look at something that still runs
    // (Charlie, 2026-12-28: an upload at 3 of 16 was announced as done). A bare "Done." says what was done, an old answer says when it was true.
    static func told(_ a: String, about q: String, at: Date, now: Date = Date()) -> String {
        let bare = a.trimmingCharacters(in: CharacterSet.letters.inverted).lowercased() == "done"
        let t = bare ? "**Done:** " + (q.count > 90 ? q.prefix(88).trimmingCharacters(in: .whitespaces) + "…" : q) : a
        guard now.timeIntervalSince(at) > 120 else { return t }
        let f = DateFormatter(); f.locale = Locale(identifier: "en_US"); f.dateFormat = "h:mm a"
        return "**As of \(f.string(from: at)):**\n" + t
    }
    // Only when Charlie is not in the middle of something. The phone keeps its own card for it, so an answer he is reading there stays.
    func tellSides() {
        sides.removeAll { $0.answer != nil && Date().timeIntervalSince($0.end ?? Date()) > 1800 }
        guard !busy, !typing, hideAt == nil, !isSpeaking, state != "listen", phoneSince == nil, let s = sides.first(where: { $0.answer != nil && !$0.told }) else { return }
        s.told = true
        let t = Self.told(s.answer ?? "", about: s.q, at: s.end ?? Date())
        show("say"); caption("Comet", t); feel(s.bad ? "worried" : "proud", 5); hideAt = Date().addingTimeInterval(readTime(t))
        if aloud { speak(plain(t)) }
    }
    private func verify(_ what: String, _ q: String, _ a: String) {
        let b = Brain(.checker), s = Side(b, q); s.checks = live.id; b.effort = "low"
        sides.append(s); follow(b); live.set("check", "run")
        b.ask("Quietly check one thing that was just done for Charlie, and change nothing: \(what)\nHe asked: \(q.prefix(400))\nHe was told: \(a.prefix(600))\nWait for it if it is still on its way, up to 5 minutes. If it is fine reply with exactly OK. If you cannot tell, reply with exactly UNSURE. If it did not work, reply with WRONG: and one short sentence saying what is wrong. The first word of your reply is always OK, UNSURE or WRONG, and OK stands alone.") { [weak self, weak s] a, err in if let self, let s { self.sideDone(s, a, err) } }
    }
    // MARK: timers
    private func ring(_ t: Timers.One) {
        for i in 0..<3 { DispatchQueue.main.asyncAfter(deadline: .now() + Double(i) * 1.1) { NSSound(named: "Glass")?.play() } }
        let a = t.label.isEmpty ? "**Time's up!** Your \(Timers.say(t.to.timeIntervalSince(t.from)).replacingOccurrences(of: "s$", with: "", options: .regularExpression)) timer is done." : "**Reminder:** \(t.label)."
        note("timer rang")
        guard !busy else { let s = Side(Brain(.side), t.label); s.answer = a; s.end = Date(); sides.append(s); return showSides() }
        live.answer(a); live.set("rang", t.id); show("say"); caption("Comet", a); feel("joy", 5); hideAt = Date().addingTimeInterval(25)
        if aloud { speak(plain(a)) }
    }
    func idleFor() -> Double { CGEventSource.secondsSinceLastEventType(.combinedSessionState, eventType: CGEventType(rawValue: ~0)!) }
    // once a second: timers, side jobs, room cooldown, idle auto-pause, and next chat prep
    private func second() {
        Timers.due().forEach(ring)
        partnerBeat()
        tellSides()
        headsUp()
        if roomUI, Date() >= roomChatUntil { roomUI = false; js("setRoom(false)") }
        let idle = idleFor()
        // in case the "unlocked" message never came
        if screenLocked, idle < 2, (CGSessionCopyCurrentDictionary() as? [String: Any])?["CGSSessionScreenIsLocked"] == nil { setAway(locked: false, off: false) }
        if !screenLocked, !screenOff {
            if !awayPaused, !busy, idle > 20 * 60, Date().timeIntervalSince(usedAt) > 20 * 60 {
                awayPaused = true; ear.cancel(); eyes.setActiveAllowed(false); js("setOff(true)")
                note("20m idle — open-mic & eyes paused")
            } else if awayPaused, idle < 2.0 {
                awayPaused = false; eyes.wakeFromInput(); back()
                note("input resumed — listening active")
            } else if idle < 2.0 {
                eyes.wakeFromInput()
            }
        }
        guard !busy, !typing, state != "listen" else { return }
        if !readied, claude.old, Date().timeIntervalSince(prefs.object(forKey: "talked") as? Date ?? .distantPast) > 10 * 60 { readied = true; startNew(show: false) }
        claude.refresh()
    }
    func startNew(show: Bool = true) { gemini.fresh(); claude.fresh(); small.fresh(); recent = []; refused = 0; stillOn = ""; claude.effort = "low"; gemini.effort = "low"; brain.warm(); small.warm(); if show { js("burst()") } }
    // The agent lives inside Comet, so a restart waits for its answer; the chat carries on after.
    func restart(_ why: String? = nil) {
        if let why, !why.isEmpty { restartNote = why }
        guard !busy, hideAt == nil else { restarting = true; return }   // an answer still up is read first
        note("restarting")
        show("say"); caption("", "Be right back.")
        prefs.set(restartNote ?? "Back from a restart.", forKey: "restartedNote"); prefs.synchronize()
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.9) {
            self.gemini.stop(); self.claude.stop(); self.small.stop(); self.sides.forEach { $0.brain.stop() }
            let p = Process(); p.executableURL = URL(fileURLWithPath: "/bin/launchctl"); p.arguments = ["kickstart", "-k", "gui/\(getuid())/com.charlie.comet"]; try? p.run()
        }
    }
    func plain(_ s: String) -> String { s.replacingOccurrences(of: #"[`#]+|\*\*"#, with: "", options: .regularExpression).trimmingCharacters(in: .whitespacesAndNewlines) }
    // Long enough to read once. What does not fit the box is scrolled, and pointing at it stops the clock.
    func readTime(_ t: String) -> Double {
        if plain(t).trimmingCharacters(in: CharacterSet.letters.inverted).lowercased() == "done" { return 2 }   // nothing to read
        return min(30, max(8, 4.0 + Double(t.split(whereSeparator: { $0.isWhitespace }).count) * 0.4))
    }
    func dismiss() { stopSpeaking(); if !staying { ear.cancel() }; expectUntil = .distantPast; rest() }
    func finish(_ t: String, who: String = "", mood: String? = nil) {
        live.answer(t)
        show("say"); caption(who, t); feel(mood ?? Feel.of(t), min(8, readTime(t)))
        hideAt = Date().addingTimeInterval(readTime(t))
        let words = plain(t)
        followTill = Date().addingTimeInterval(readTime(t) + 18)   // he may talk back while the answer is up
        expectUntil = words.hasSuffix("?") ? Date().addingTimeInterval(20) : .distantPast
        if aloud { speak(words) } else { asked(words) }
        // the mouth stops after a moment when it is captions only
        if !aloud { DispatchQueue.main.asyncAfter(deadline: .now() + 1.2) { if self.state == "say" { self.show(self.staying ? "stay" : "idle") } } }
        if keep { openType(hover: false) }
    }
    // Keep stay listening ready after an answer without forcing staying on if Charlie turned it off.
    func asked(_ t: String) { hold() }
    private func interrupt(keepEar: Bool = false) {
        held = nil; lastVoice = nil; lastDone = nil
        busySince = nil; lastMeta = ""; restarting = false; gating = false; gateNext = nil; js("meta('')")
        begun += 1; starting = false; replaying?.terminate(); replaying = nil
        ear.setAllowStop(false); eyes.setBusy(false)
        guide.stop(); stopSpeaking(); live.idle(); gemini.stop(); claude.stop(); small.stop(); if !keepEar { ear.cancel() }
        seenStop = Date().addingTimeInterval(2)   // the hands stopped here are not Charlie pressing Stop
        if let d = FileManager.default.contents(atPath: bling + "/skydive.json"), let j = try? JSONSerialization.jsonObject(with: d) as? [String: Any], let p = j["pid"] as? Int, p > 1, isSkydive(pid_t(p)) { kill(pid_t(p), SIGUSR1) }
    }
    func stop() {
        enrolling = nil
        let was = busy || isSpeaking
        interrupt()
        toast(was ? "Stopped." : "Okay.", "stop", secs: 2.5); brain.warm(); small.warm()
        if staying && !paused && !awayPaused { DispatchQueue.main.asyncAfter(deadline: .now() + 0.5) { [weak self] in self?.hold() } }
    }
    func isSkydive(_ p: pid_t) -> Bool { var b = [CChar](repeating: 0, count: 4096); return proc_pidpath(p, &b, 4096) > 0 && String(cString: b).hasSuffix("/skydive") }

    // MARK: speaking, always a man's voice
    static let msVoices = [("en-US-BrianNeural", "Brian (Microsoft)"), ("en-US-AndrewNeural", "Andrew (Microsoft)"), ("en-US-ChristopherNeural", "Christopher (Microsoft)")]
    static var men: [AVSpeechSynthesisVoice] {
        AVSpeechSynthesisVoice.speechVoices().filter { $0.language.hasPrefix("en") && $0.gender == .male && !$0.voiceTraits.contains(.isNoveltyVoice) && !$0.identifier.contains("eloquence") && !["Fred", "Ralph", "Junior", "Albert"].contains($0.name) }
            .sorted { ($0.quality.rawValue, $0.name == "Daniel" ? 1 : 0) > ($1.quality.rawValue, $1.name == "Daniel" ? 1 : 0) }
    }
    func stopSpeaking() {
        ttsTask?.cancel(); ttsTask = nil
        player?.stop(); player = nil
        if voice.isSpeaking { voice.stopSpeaking(at: .immediate) }
        ear.setDeaf(false)
    }
    func speak(_ raw: String) {
        let t = raw.replacingOccurrences(of: "**", with: "")
        stopSpeaking()
        let vid = prefs.string(forKey: "voice") ?? "en-US-BrianNeural"
        guard vid.hasSuffix("Neural"), let url = URL(string: "https://gemini-proxy-668755364170.asia-southeast1.run.app/edge-tts"),
              let body = try? JSONSerialization.data(withJSONObject: ["text": t, "voice": vid]) else {
            return speakLocal(t)
        }
        ear.setDeaf(true); hideAt = nil; speakingText = t
        var req = URLRequest(url: url); req.httpMethod = "POST"; req.timeoutInterval = 8
        req.setValue("application/json", forHTTPHeaderField: "Content-Type"); req.httpBody = body
        let task = URLSession.shared.dataTask(with: req) { [weak self] data, resp, _ in
            DispatchQueue.main.async {
                guard let self, self.ttsTask != nil else { return }
                self.ttsTask = nil
                if let http = resp as? HTTPURLResponse, http.statusCode == 200,
                   let data, let json = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
                   let b64 = json["audioBase64"] as? String, let mp3 = Data(base64Encoded: b64),
                   let p = try? AVAudioPlayer(data: mp3) {
                    p.delegate = self; self.player = p; p.play()
                } else {
                    self.speakLocal(t)
                }
            }
        }
        ttsTask = task; task.resume()
    }
    private func speakLocal(_ t: String) {
        let u = AVSpeechUtterance(string: t)
        u.voice = prefs.string(forKey: "voice").flatMap { AVSpeechSynthesisVoice(identifier: $0) } ?? App.men.first ?? AVSpeechSynthesisVoice(language: "en-GB")
        ear.setDeaf(true); hideAt = nil; voice.speak(u)
    }
    func finishSpeaking(_ text: String) {
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.25) { guard !self.isSpeaking else { return }
            self.ear.setDeaf(false); if self.state == "say" { self.show(self.staying ? "stay" : "idle"); self.hideAt = Date().addingTimeInterval(2.5); self.asked(text) } }
    }
    func audioPlayerDidFinishPlaying(_ player: AVAudioPlayer, successfully flag: Bool) { self.player = nil; finishSpeaking(speakingText) }
    func speechSynthesizer(_ s: AVSpeechSynthesizer, didFinish u: AVSpeechUtterance) { finishSpeaking(u.speechString) }
    func speechSynthesizer(_ s: AVSpeechSynthesizer, didCancel u: AVSpeechUtterance) { ear.setDeaf(false) }

    // MARK: every 50 ms: click-through, eye tracking, Skydive's steps
    func hillRect() -> CGRect {
        if flipped { return CGRect(x: hillX + 26, y: 16, width: 108, height: 144) }
        let top: CGFloat = (docked && state == "rest") ? 34 : 144
        return CGRect(x: hillX + 26, y: size.height - top, width: 108, height: top)
    }
    func beat() {
        let m = NSEvent.mouseLocation, f = panel.frame, x = m.x - f.minX, y = m.y - f.minY, now = Date()
        peekaboo(now); partner.beat(m, robot: robot, hidden: ducked); friends.beat(m, robot: robot, builder: partner.out, hidden: ducked)
        let hill = hillRect()
        let over = hill.contains(CGPoint(x: x, y: y)) || rects.contains { $0.insetBy(dx: -4, dy: -4).contains(CGPoint(x: x, y: f.height - y)) }
        let pass = !dragging && (robot || !over)
        if panel.ignoresMouseEvents != pass { panel.ignoresMouseEvents = pass }
        if m != looked, state != "rest" || Int(now.timeIntervalSince1970 * 20) % 4 == 0 {
            looked = m
            let eyeY = flipped ? 110 : (f.height - 50)
            js("look(\(max(-1, min(1, (x - hillX - 80) / 600))),\(max(-1, min(1, (eyeY - y) / 500))),\(!robot && hill.contains(CGPoint(x: x, y: y))))")
        }
        stroke(m, over: hill.contains(CGPoint(x: x, y: y)), now: now)
        // Top-edge hover-to-type only when docked at the top; when floating free, click Comet or press Option-C.
        if docked, !robot, !typing, !busy, state != "listen", abs(x - f.width / 2) < 60, y > f.height - 30, y <= f.height + 1 {
            if inCorner == nil { inCorner = now } else if now.timeIntervalSince(inCorner!) > 0.04, awayAt == nil { openType(hover: true) }
        } else { inCorner = nil; if !typing, abs(x - f.width / 2) > 120 || y < f.height - 140 { awayAt = nil } }
        if typing, byHover, !busy, hideAt == nil {
            if x < -20 || x > f.width + 20 || y < f.height - 260 {
                if awayAt == nil { awayAt = now } else if now.timeIntervalSince(awayAt!) > 0.7 { awayAt = now.addingTimeInterval(60); web.evaluateJavaScript("T.value.length") { v, _ in if (v as? Int ?? 0) == 0 { self.closeType() } else { self.byHover = false } } }
            } else { awayAt = nil }
        }
        // the ring around the x runs down with the time left; pointing at the answer holds it, and there is always a moment after
        if let h = hideAt, over { let span = hideSpan; hideAt = max(h.addingTimeInterval(now.timeIntervalSince(lastBeat)), now.addingTimeInterval(2)); hideSpan = max(span, 2) }
        lastBeat = now; phoneBeat()
        let left = hideAt.map { max(0, min(1, $0.timeIntervalSince(now) / hideSpan)) } ?? -1
        // glides from one beat to the next at the screen's own rate; a fresh countdown just appears
        if left != lastLeft { let glide = left >= 0 && left < lastLeft; lastLeft = left; withAnimation(glide ? .linear(duration: 0.06) : nil) { glass.left = left } }
        if let h = hideAt, now > h, !over { rest() }
        // keep thoughts tucked away while thinking/working unless hovered
        if busy, !typing, state == "think" || state == "work" {
            let want = !over
            if want != folded { folded = want; js("fold(\(want))") }
        }
        if busy, let since = busySince {
            let sec = Int(now.timeIntervalSince(since))
            let m = sec < 3 ? "" : sec < 60 ? "\(sec)s" : "\(sec / 60)m \(sec % 60)s"
            if m != lastMeta { lastMeta = m; js("meta(\(lit(m)))") }
        }
        let sec = Int(now.timeIntervalSince1970); if sec != lastSecond { lastSecond = sec; second() }
        if busy { step() } else if restarting, hideAt == nil { restarting = false; DispatchQueue.main.asyncAfter(deadline: .now() + 3) { self.restart() } }
        if let d = (try? FileManager.default.attributesOfItem(atPath: bling + "/skydive-stopped"))?[.modificationDate] as? Date, d > seenStop { seenStop = d; if busy { stop() } }
    }
    func step() {
        guard state == "think" || state == "work", let d = FileManager.default.contents(atPath: bling + "/skydive.json"), let j = try? JSONSerialization.jsonObject(with: d) as? [String: Any],
              let s = j["step"] as? String, let at = j["at"] as? Double, Date().timeIntervalSince1970 - at < 6 else { return }
        // the phone gets the move itself, with what it is on
        let move = "\(j["pid"] ?? 0) \(j["i"] ?? 0) \(s)"
        if move != lastMove { lastMove = move; if let m = Scene.move(j, script) { live.step(m) } }
        guard s != lastStep else { return }
        lastStep = s; if state != "work" { show("work") }; thought(brain.name, s, own: false)
    }

    // MARK: input
    func press(_ e: NSEvent) -> NSEvent? {
        let p = e.locationInWindow
        guard e.window === panel, hillRect().contains(p) else { return e }
        if e.type == .rightMouseDown { NSMenu.popUpContextMenu(menu(), with: e, for: web); return nil }
        click?.cancel(); click = nil
        // clicked while I'm listening: that is "I'm done", so act on what he said
        if state == "listen", !typing, phoneSince == nil { clickedDone = true; ear.done(); return nil }
        if e.clickCount >= 2 {
            // twice: voice.
            dragStartMouse = nil; dragging = false
            if keep || typing { keep = false; closeType() }
            if paused { toast("I'm paused. Right-click me and turn listening back on first.") } else { ear.open(8, explicit: true); woke() }
            return nil
        }
        // Start tracking drag AND hold-for-new-chat; dragging > 5px cancels the hold cleanly.
        dragStartMouse = NSEvent.mouseLocation; dragStartBuddy = buddyPos; dragging = false
        let w = DispatchWorkItem { [weak self] in
            guard let self, self.holding != nil, !self.dragging else { return }
            self.holding = nil; self.dragStartMouse = nil; self.newChat()
        }
        holding = (Date(), w); js("hold(true)"); DispatchQueue.main.asyncAfter(deadline: .now() + 0.7, execute: w)
        return nil
    }
    func dragged(_ e: NSEvent) -> NSEvent? {
        guard let start = dragStartMouse else { return e }
        let m = NSEvent.mouseLocation
        if !dragging {
            guard hypot(m.x - start.x, m.y - start.y) > 5 else { return nil }
            dragging = true
            holding?.work.cancel(); holding = nil; click?.cancel(); click = nil
            js("hold(false);setDrag(true)"); shakes = []; shakeDir = 0; lastDrag = m
            if docked { prefs.set(false, forKey: "docked") }
        }
        buddyPos = NSPoint(x: dragStartBuddy.x + (m.x - start.x), y: dragStartBuddy.y + (m.y - start.y))
        applyPosition()
        let at = e.cgEvent?.location ?? m, dx = at.x - lastDrag.x; lastDrag = at   // where it was then, not where the pointer is by now
        if abs(dx) > 1 { js("sway(\(Int(dx)))") }
        if abs(dx) > 5, (dx > 0 ? 1 : -1) != shakeDir { shakeDir = dx > 0 ? 1 : -1; let now = Date(); shakes = shakes.filter { now.timeIntervalSince($0) < 1.6 } + [now] }
        return nil
    }
    func release(_ e: NSEvent) -> NSEvent? {
        if dragging {
            dragging = false; dragStartMouse = nil; js("setDrag(false)"); applyPosition()
            shakes.count >= 5 ? feel("dizzy", 3.4, tell: false) : feel("grin", 1.4, tell: false)
            prefs.set(Double(buddyPos.x), forKey: "buddyX")
            prefs.set(Double(buddyPos.y), forKey: "buddyY")
            return nil
        }
        dragStartMouse = nil
        guard let h = holding else { return e }
        holding = nil; h.work.cancel(); js("hold(false)")
        let held = Date().timeIntervalSince(h.at), wait = min(0.35, NSEvent.doubleClickInterval)
        guard held < wait else { return nil }   // let go halfway through a hold: nothing
        // once: type (stays open until tapped again). Wait a moment, it may be the first of two.
        let w = DispatchWorkItem { [weak self] in
            guard let self else { return }
            if self.typing, !self.byHover { self.keep = false; self.closeType() } else { self.keep = true; self.openType(hover: false) }
        }
        click = w; DispatchQueue.main.asyncAfter(deadline: .now() + wait - held, execute: w)
        return nil
    }
    func newChat() {
        interrupt(); held = nil; if typing { keep = false; closeType() }
        startNew(); finish("New chat.")
    }
    func userContentController(_ c: WKUserContentController, didReceive m: WKScriptMessage) {
        guard let b = m.body as? [String: Any], let t = b["t"] as? String else { return }
        switch t {
        case "ready":
            js("brain('\(brain.name)')")
            ready = true; laid = ""; js("setOff(\(paused))")
            applyPosition(); holdAgain()
            js("setEyes(\(eyes.mode == .off ? 0 : eyes.isLiveActive ? 2 : 1))")
            if let note = prefs.string(forKey: "restartedNote") {
                prefs.removeObject(forKey: "restartedNote")
                show("say"); caption("Comet", note); feel("hello", 4); hideAt = Date().addingTimeInterval(max(8, readTime(note)))
                if aloud { speak(note) }
            } else {
                rest()
            }
        case "rects": rects = (b["r"] as? [[Double]] ?? []).map { CGRect(x: $0[0], y: $0[1], width: $0[2], height: $0[3]) }
        case "glass":
            func n(_ k: String) -> Double { (b[k] as? NSNumber)?.doubleValue ?? 0 }
            let r = CGRect(x: n("x"), y: n("y"), width: n("w"), height: n("h")), on = b["on"] as? Bool ?? false
            glass.stop = b["stop"] as? Bool ?? false
            glass.flip = b["flip"] as? Bool ?? false
            // a box that is already up stretches into its new size; the same curve as the words in ui.html
            let stretch: Animation? = b["morph"] as? Bool == true && glass.on ? .timingCurve(0.25, 1.35, 0.4, 1, duration: 0.56) : nil
            if on { withAnimation(stretch) { glass.rect = r; glass.tip = b["tip"] as? Double ?? r.width / 2 } }   // keeps its size while it melts
            withAnimation(on ? .timingCurve(0.2, 1.45, 0.4, 1, duration: 0.48) : .timingCurve(0.55, -0.25, 0.9, 0.5, duration: 0.32)) { glass.on = on }
            if !on { DispatchQueue.main.asyncAfter(deadline: .now() + 0.4) { [weak self] in if let g = self?.glass, !g.on { g.mood = nil } } }
        case "send":
            byHover = false; closeType()
            let text = b["text"] as? String ?? ""
            let paths = savePastes(b["images"] as? [String] ?? [])
            take(text, images: paths)
        case "close": keep = false; closeType()
        case "stop": stop()
        case "dismiss": snapping ? stopSnap() : dismiss()
        case "drop": putDown()
        case "open": if let p = pic { NSWorkspace.shared.open(URL(fileURLWithPath: p.path)) }
        case "brain": useClaude.toggle(); usedAt = Date(); js("brain('\(brain.name)')"); brain.warm()
        default: break
        }
    }
    private func savePastes(_ raw: [String]) -> [String] {
        guard !raw.isEmpty else { return [] }
        let dir = home + "/pastes"
        try? FileManager.default.createDirectory(atPath: dir, withIntermediateDirectories: true)
        return raw.compactMap { uri in
            guard let comma = uri.firstIndex(of: ","), let data = Data(base64Encoded: String(uri[uri.index(after: comma)...])) else { return nil }
            let ext = uri[..<comma].contains("jpeg") ? "jpg" : "png"
            let path = "\(dir)/\(UUID().uuidString).\(ext)"
            return (try? data.write(to: URL(fileURLWithPath: path))) != nil ? path : nil
        }
    }
    func hotKey() {
        var spec = EventTypeSpec(eventClass: OSType(kEventClassKeyboard), eventKind: UInt32(kEventHotKeyPressed))
        InstallEventHandler(GetApplicationEventTarget(), { _, _, me in
            let a = Unmanaged<App>.fromOpaque(me!).takeUnretainedValue()
            DispatchQueue.main.async { if a.typing { a.keep = false; a.closeType() } else { a.openType(hover: false) } }
            return noErr
        }, 1, &spec, Unmanaged.passUnretained(self).toOpaque(), nil)
        let r = RegisterEventHotKey(UInt32(kVK_ANSI_C), UInt32(optionKey), EventHotKeyID(signature: 0x434F4D54, id: 1), GetApplicationEventTarget(), 0, &key)
        if r != noErr { note("Option-C is taken (\(r))") }
    }
    func menu() -> NSMenu {
        let m = NSMenu()
        func add(_ t: String, _ on: Bool = false, to: NSMenu? = nil, _ f: @escaping () -> Void) { let i = Item(t, f); i.state = on ? .on : .off; (to ?? m).addItem(i) }
        add("Type (Option-C)") { self.openType(hover: false) }
        add("Read answers out loud", aloud) { self.aloud.toggle(); self.finish(self.aloud ? "I'll read my answers out loud." : "Captions only.") }
        let v = NSMenu(), vi = NSMenuItem(title: "Voice", action: nil, keyEquivalent: ""), now = prefs.string(forKey: "voice") ?? "en-US-BrianNeural"
        for (id, label) in App.msVoices { add(label, id == now, to: v) { prefs.set(id, forKey: "voice"); self.show("say"); self.caption("", "Hi, this is \(label)."); self.speak("Hi, this is \(label).") } }
        v.addItem(.separator())
        for x in App.men { add(x.name, x.identifier == now, to: v) { prefs.set(x.identifier, forKey: "voice"); self.show("say"); self.caption("", "Hi, this is \(x.name)."); self.speak("Hi, this is \(x.name).") } }
        vi.submenu = v; m.addItem(vi); m.addItem(.separator())
        add("Gemini", !defaultClaude) { self.defaultClaude = false }; add("Claude", defaultClaude) { self.defaultClaude = true }
        m.addItem(.separator())
        add("Show my work", guide.enabled) { self.guide.enabled.toggle() }
        add("Active mode (no name needed)", active) { self.take(self.active ? "normal mode" : "active mode") }
        add("Stay listening", staying) { self.take(self.staying ? "that's all" : "stay with me") }
        add("Show your emotions") { self.showMoods() }
        let vp = NSMenu(), vpi = NSMenuItem(title: "Voiceprints", action: nil, keyEquivalent: "")
        add("Enroll Charlie's voice (\(voiceID.charlieCount))", voiceID.charlieCount > 0, to: vp) { self.startEnroll("charlie") }
        add("Enroll Karla's voice (\(voiceID.karlaCount))", voiceID.karlaCount > 0, to: vp) { self.startEnroll("karla") }
        vp.addItem(.separator())
        add("Clear voiceprints", false, to: vp) { self.voiceID.clear(); self.clearRoomCooldown(); self.toast("Voiceprints cleared.", "say", secs: 2.5, phone: false) }
        vpi.submenu = vp; m.addItem(vpi)
        let em = NSMenu(), emi = NSMenuItem(title: "Eyes", action: nil, keyEquivalent: "")
        add("Off", eyes.mode == .off, to: em) { self.eyes.mode = .off; self.toast("Eyes off.", "say", secs: 2.5, phone: false) }
        add("Glance on speak (battery-safe)", eyes.mode == .glance, to: em) { self.eyes.mode = .glance; self.toast("Eyes set to Glance on speak.", "say", secs: 2.5, phone: false) }
        add("Auto (Live on AC, Glance on battery)", eyes.mode == .auto, to: em) { self.eyes.mode = .auto; self.toast("Eyes set to Auto.", "say", secs: 2.5, phone: false) }
        add("Live companion", eyes.mode == .live, to: em) { self.eyes.mode = .live; self.toast("Live Eyes on.", "say", secs: 2.5, phone: false) }
        em.addItem(.separator())
        add("Proactive show & tell", eyes.proactive, to: em) { self.eyes.proactive.toggle() }
        emi.submenu = em; m.addItem(emi)
        m.addItem(.separator())
        add("Hide (still listening)", hidden) { self.hidden.toggle() }
        add("Dock to top", docked) { self.docked.toggle() }
        add("Reset position") { prefs.removeObject(forKey: "buddyX"); prefs.removeObject(forKey: "buddyY"); self.docked = false; self.place() }
        add("New chat") { self.startNew(); self.finish("New chat.") }
        add("Pause listening", paused) { self.setPaused(!self.paused) }
        add("Quit Comet") { quit() }
        add("Turn off completely") { turnOffCompletely() }
        return m
    }
    var testWav = false   // a test recording has nobody in front of the camera; the mic is off meanwhile
    func remote(_ d: [String: String]) {
        if let f = d["forget"] { Jobs.forget(f); return note("forgot the job \(f)") }
        if d["phone"] != nil || d["phoneAsk"] != nil || d["phoneVoice"] != nil { return fromPhone(d) }
        if let t = d["ask"] { take(t) }
        if let t = d["map"] { onTheMap(.go(.init(to: t, by: nil)), t) }   // his own words, from an agent
        if let r = d["restart"] { restart(r == "1" ? nil : r) }
        if let f = d["stand"] { Mirror.shared.stand = Snap.load(f) }   // stand=picture.jpg, then `comet photo`: the whole way without a camera; stand= ends it
        if let s = d["shoot"] { shootFor(s) }
        if let p = d["pic"] { holdFile(p) }
        if d["type"] != nil { openType(hover: false) }
        if let f = d["hear"], let c0 = try? AVAudioFile(forReading: URL(fileURLWithPath: f)), let c = Mic.converter(c0.processingFormat), let b = AVAudioPCMBuffer(pcmFormat: c0.processingFormat, frameCapacity: AVAudioFrameCount(c0.length)) {
            // a recording instead of the mic, at real speed, to test the whole way
            try? c0.read(into: b); mic.stop(); testWav = true; if state != "idle" { ear.cancel() }
            let s = Mic.convert(b, c) + [Float](repeating: 0.0002, count: 48000), ear = ear
            Thread.detachNewThread { for i in stride(from: 0, to: s.count, by: 1600) { ear.feed(Array(s[i..<min(i + 1600, s.count)])); usleep(100000) }; DispatchQueue.main.async { self.testWav = false; if !self.paused { try? self.mic.start() } } }
        }
        if d["wake"] != nil { woke() }
        if let v = d["level"] { js("mic(\(Double(v) ?? 0))") }   // to look at the wave without talking
        if d["close"] != nil { js("$('x').click()") }
        if let a = d["answer"] { finish(a, who: "Comet") }   // to look at an answer without asking anything
        if d["caption"] != nil { caption(d["who"] ?? "", d["caption"]!) }
        if let f = d["feel"] { feel(f, 5) }   // to look at a mood
        if let v = d["partner"] { v.hasPrefix("/") ? partner.snap(v) : partner.peek(Double(v) ?? 5) }   // to look at his progress without pointing at him
        if let h = d["hold"] { js("hold(\(h != "0"))") }   // to look at the ring without a finger
        if d["newchat"] != nil { newChat() }
        if let p = d["snap"] { web.takeSnapshot(with: nil) { i, _ in if let r = i?.tiffRepresentation, let b = NSBitmapImageRep(data: r) { try? b.representation(using: .png, properties: [:])?.write(to: URL(fileURLWithPath: p)) } } }
        if d["idle"] != nil { prefs.set(Date.distantPast, forKey: "talked") }   // as if ten quiet minutes went by
        if d["quit"] != nil { quit() }
    }
}
final class Item: NSMenuItem {
    let run: () -> Void
    init(_ t: String, _ f: @escaping () -> Void) { run = f; super.init(title: t, action: #selector(go), keyEquivalent: ""); target = self }
    required init(coder: NSCoder) { fatalError() }
    @objc func go() { run() }
}
func quit() -> Never { app?.eyes.stopSession(); LocalAI.shared.stop(); app?.gemini.stop(); app?.claude.stop(); app?.small.stop(); app?.sides.forEach { $0.brain.stop() }; try? FileManager.default.removeItem(atPath: pidFile); exit(0) }
func turnOffCompletely() -> Never {
    app?.eyes.stopSession(); LocalAI.shared.stop(); app?.gemini.stop(); app?.claude.stop(); app?.small.stop(); app?.sides.forEach { $0.brain.stop() }
    try? FileManager.default.removeItem(atPath: pidFile)
    func sh(_ args: [String]) {
        let p = Process(); p.executableURL = URL(fileURLWithPath: args[0]); p.arguments = Array(args.dropFirst())
        p.standardOutput = FileHandle.nullDevice; p.standardError = FileHandle.nullDevice
        try? p.run(); p.waitUntilExit()
    }
    sh(["/usr/bin/pkill", "-x", "whisper-server"])
    let p = Process(); p.executableURL = URL(fileURLWithPath: "/bin/launchctl")
    p.arguments = ["bootout", "gui/\(getuid())/com.charlie.comet"]
    p.standardOutput = FileHandle.nullDevice; p.standardError = FileHandle.nullDevice
    try? p.run()
    exit(0)
}
func running() -> pid_t? {
    guard let s = try? String(contentsOfFile: pidFile, encoding: .utf8), let p = pid_t(s.trimmingCharacters(in: .whitespacesAndNewlines)) else { return nil }
    var b = [CChar](repeating: 0, count: 4096)
    return proc_pidpath(p, &b, 4096) > 0 && String(cString: b).hasSuffix("/comet") ? p : nil
}
// Plays audio files into the ear at real speed, to test hearing without a microphone.
func hear(_ files: [String]) -> Never {
    let ear = Ear(), t0 = Date(), left = DispatchGroup()
    func say(_ s: String) { print(String(format: "%5.1f ", Date().timeIntervalSince(t0)) + s) }
    ear.log = { say($0) }; ear.onWake = { say("WAKE") }; ear.onNotice = { say("NOTICE") }; ear.onPartial = { t, p in say("  … \(t) (\(String(format: "%.3f", p)))") }; ear.onNothing = { say("nothing") }; ear.onVoice = { v in say(v.map { String(format: "VOICE %.2f", $0) } ?? "VOICE stopped") }; ear.onSent = { say($0 ? "SENT, thinking" : "SENT") }; ear.onFinal = { c, _, r, _, f in say("FINAL \(c)\(f ? " [frag]" : "") rms=\(String(format: "%.3f", r))") }
    left.enter()
    Thread.detachNewThread {
        for f in files {
            if f == "-o" { ear.open(60); continue }   // as when he is staying: no name needed
            guard let a = try? AVAudioFile(forReading: URL(fileURLWithPath: f)), let c = Mic.converter(a.processingFormat), let b = AVAudioPCMBuffer(pcmFormat: a.processingFormat, frameCapacity: AVAudioFrameCount(a.length)) else { say("cannot read \(f)"); continue }
            try? a.read(into: b); say("[\((f as NSString).lastPathComponent)]")
            let s = Mic.convert(b, c) + (0..<32000).map { _ in Float.random(in: -0.0008...0.0008) }
            var i = 0
            while i < s.count { ear.feed(Array(s[i..<min(i + 1600, s.count)])); i += 1600; usleep(100000) }
        }
        usleep(4500000); left.leave()
    }
    left.wait(); exit(0)
}
func testVoice(_ args: [String]) -> Never {
    // test-voice charlie.wav karla.wav probe1.wav probe2.wav ...
    guard args.count >= 3 else { print("usage: comet test-voice <charlie.wav> <karla.wav> <probe.wav>..."); exit(1) }
    func loadPCM(_ path: String) -> [Float] {
        guard let a = try? AVAudioFile(forReading: URL(fileURLWithPath: path)),
              let c = Mic.converter(a.processingFormat),
              let b = AVAudioPCMBuffer(pcmFormat: a.processingFormat, frameCapacity: AVAudioFrameCount(a.length)) else { return [] }
        try? a.read(into: b)
        return Mic.convert(b, c)
    }
    let v = VoiceID(path: "/tmp/comet-test-voices.json")
    v.clear()
    let cRes = v.enroll("charlie", pcm: loadPCM(args[0]))
    let kRes = v.enroll("karla", pcm: loadPCM(args[1]))
    print("Enrolled charlie: ok=\(cRes.ok) f0=\(Int(cRes.f0))Hz | karla: ok=\(kRes.ok) f0=\(Int(kRes.f0))Hz")
    for p in args.dropFirst(2) {
        let r = v.identify(loadPCM(p))
        print("\((p as NSString).lastPathComponent) -> \(r.speaker.rawValue) (charlie=\(String(format: "%.3f", r.charlie)) karla=\(String(format: "%.3f", r.karla)) f0=\(Int(r.f0))Hz)")
    }
    v.clear()
    exit(0)
}

var app: App?
switch args.first {
case "brief": print(brief)
case "gaveup": for a in args.dropFirst() { print(gaveUp(a), a) }
case "hear": hear(Array(args.dropFirst()))
case "test-voice": testVoice(Array(args.dropFirst()))
case "route": for a in args.dropFirst() { print("\(a) -> \(route(a))") }
case "name": for a in args.dropFirst() { print("\(Name.call(a))".padding(toLength: 62, withPad: " ", startingAt: 0), "|", route(Name.sentence(a)), "|", a) }
case "voices": for v in App.men { print(v.name, v.language, v.quality.rawValue) }
case "instant": for a in args.dropFirst() { print(instant(a) == nil ? "agent  " : "instant", "|", a) }   // which ones never reach an agent (nothing is run)
case "map":   // comet map "words" ...: one talk, in order, from where he is. Finds and picks for real, but starts nothing.
    guard let h = Nav.here() else { print("no place for him yet"); break }
    Task {
        for w in args.dropFirst() {
            if w.hasPrefix("?") { let q = w.dropFirst().components(separatedBy: "@"); print(await Finder.shared.look(q[0], near: q.count > 1 ? q[1] : "", me: h.fix.c)); continue }   // "?Jollibee@De Castro": only what it would see
            let t = Date(); var out = ""
            switch await Finder.shared.find(w, me: h.fix.c, street: await Nav.street(h.fix.c), trip: nil, saved: Nav.places, sure: Nav.read(w) != nil) {
            case .go(let to, let by, let from): out = "GO \(to.name) | \(to.about) | \(String(format: "%.5f,%.5f", to.c.latitude, to.c.longitude)) | \(far(metres(h.fix.c, to.c)))" + (by.map { " | \($0)" } ?? "") + (from.map { " | FROM \($0.name)" } ?? "")
            case .say(let a): out = "ASKS \(a)"
            case .notMap: out = "not a place"
            }
            print(String(format: "%4.1fs", Date().timeIntervalSince(t)), w, "->", out)
        }
        exit(0)
    }
    RunLoop.main.run()
case "nav": for a in args.dropFirst() { print(Nav.read(a).map { "\($0)" } ?? "-", "|", a) }   // what a sentence means on the map (nothing is run)
case "places":
    if args.dropFirst().first == "resolve", let raw = args.dropFirst(2).first {
        Task { print(await Nav.resolveMapURL(raw) as Any); exit(0) }
        RunLoop.main.run()
    } else {
        for p in Nav.places { print("\(p.id) | \(p.name) | \(p.sub) | \(p.lat),\(p.lon) | \(p.icon)") }
    }
case "sum": for a in args.dropFirst() { print(sum(a).map { "\($0)" } ?? "-", "|", a) }
case "cutin": print(Gate.cutIn(args.dropFirst().first ?? "", doing: args.count > 2 ? args[2] : ""))
case "gate": print(Gate.prompt(args.dropFirst().first ?? "", chat: args.count > 2 ? args[2] : "", asked: args.count > 3 ? args[3] : nil, active: true))
case "unfinished": for a in args.dropFirst() { print(Talk.opener(a) ? "opener" : "      ", Talk.unfinished(a) ? "waits" : "done ", Talk.pause(a), "|", a) }
case "gateno": for a in args.dropFirst() { print(Gate.no(a) ? "silent" : "shown ", "|", a) }
case "lovey": for a in args.dropFirst() { print(Gate.toSomeone(a) ? "to someone" : "open      ", Gate.plainAnswer(a) ? "answer" : "      ", "|", a) }
case "smallbrief": print(Brain.smallBrief)
case "feel": for a in args.dropFirst() { let f = Feel.take(a); print(f.mood ?? "-", "| hearing:", Feel.hearing(a) ?? "-", "| reads as:", Feel.of(f.text), "|", f.text.replacingOccurrences(of: "\n", with: " / ")) }
case "bold": for a in args.dropFirst() { print(Bold.tidy(a)) }
case "feedback": for a in args.dropFirst() { print(Size.feedback(a) ? "about him" : "         ", Size.rejects(a) ? "turned down" : "           ", "|", a) }
case "size": for a in args.dropFirst() { print(Size.small(a) ? "small" : Size.deep(a) ? "deep " : "low  ", Size.here(a) ? "+screen" : "       ", Jobs.may(a) ? "+local" : "      ", "|", a) }
case "fits": for a in args.dropFirst() { print("==", a); Notes.fitting(a).forEach { print("  ", $0.prefix(110)) } }
case "local":   // local "words" ...: what the small model makes of it, nothing is run. No words: one sentence per line from the input.
    var qs = Array(args.dropFirst()); if qs.isEmpty { while let l = readLine() { qs.append(l) } }
    LocalAI.shared.wake()
    func next(_ i: Int) {
        guard i < qs.count else { LocalAI.shared.stop(); exit(0) }
        var r: [String: Any] = [:]
        let known = Jobs.exact(qs[i])
        if known != nil || !Jobs.may(qs[i]) { print(known.map { "KNOWN \($0.name)" } ?? "claude (not a job)", "|", qs[i]); return next(i + 1) }
        LocalAI.shared.match(qs[i], raw: { r = $0 }) { h in
            print(h.map { "DO \($0.job.name) \($0.value)" } ?? "claude (\(r["job"] ?? "-") \(r["value"] ?? ""))", "\(r["p"] ?? "-")", "\(r["ms"] ?? "-")ms", Jobs.order(qs[i]) ? "order" : "", "|", qs[i]); next(i + 1)
        }
    }
    LocalAI.shared.onReady = { next(0) }; RunLoop.main.run()
case "jobs": for j in Jobs.book.jobs.sorted(by: { $0.used > $1.used }) { print("\(j.name)\(j.value.isEmpty ? "" : " <\(j.value)>")", j.own ? "" : "(learned)", "| used \(j.used) |", j.about, "|", j.cmds.joined(separator: " ; ").replacingOccurrences(of: "\n", with: " / ")) }
case "forget": for a in args.dropFirst() { center.postNotificationName(channel, object: nil, userInfo: ["forget": a], deliverImmediately: true) }; print("Forgotten, if it was a learned one.")
case "form": for a in args.dropFirst() { let s = Here.read(a); print(Here.may(a) ? "may" : "-  ", s.form, s.simple ? "(simple)" : "", s.n.map { "n=\($0)" } ?? "", s.site ?? "", "|", a) }
case "teach":   // comet teach FILE "words" "command" ...: what would be learned from that, on the page written in FILE (skydive items)
    let w = Here.learn(args[2], args.dropFirst(3).map { ("run_command", $0.replacingOccurrences(of: "{sky}", with: sky), false) }, Here.seen((try? String(contentsOfFile: args[1], encoding: .utf8)) ?? ""))
    print(w.map { "\($0.on) | \($0.says) | \($0.cmds) | \($0.about)" } ?? "nothing learned", "<-", args[2])
case "here": for a in args.dropFirst(2) { print(Here.job(a, on: args[1] == "-" ? nil : args[1]).map { "DO \($0.cmds)" } ?? "agent", Here.maybe(a) ? "" : "(no look)", "|", a) }
case "map": Map.write(); print(Map.nodes().map { "\($0.kind)\t\($0.on)\t\($0.say.prefix(60))\t\($0.used)" }.joined(separator: "\n"))
case "title": for a in args.dropFirst() { print(Jobs.song(a) ?? "-", "|", a) }
case "who":   // who clip.wav ...: whose voice it sounds like, against the real profile (nothing is saved)
    let v = VoiceID()
    for f in args.dropFirst() {
        guard let a = try? AVAudioFile(forReading: URL(fileURLWithPath: f)), let c = Mic.converter(a.processingFormat), let b = AVAudioPCMBuffer(pcmFormat: a.processingFormat, frameCapacity: AVAudioFrameCount(a.length)) else { continue }
        try? a.read(into: b); let r = v.identify(Mic.convert(b, c))
        print((f as NSString).lastPathComponent, r.speaker.rawValue, String(format: "%.2f %.0f", r.charlie, r.f0))
    }
case "same": for i in stride(from: 1, to: args.count - 1, by: 2) { print(Jobs.sameSaid(args[i], args[i + 1]) ? "misheard" : "-       ", "|", args[i], "->", args[i + 1]) }
case "hint": Jobs.share(); print(Personal.hint); for a in args.dropFirst() { print(Personal.echo(a) ? "echo" : "said", "|", a) }
case "voiceadd":   // voiceadd list.txt: learn his voice from clips known to be his (stop Comet first)
    let v = VoiceID()
    for f in ((try? String(contentsOfFile: args[1], encoding: .utf8)) ?? "").split(separator: "\n") {
        guard let a = try? AVAudioFile(forReading: URL(fileURLWithPath: String(f))), let c = Mic.converter(a.processingFormat), let b = AVAudioPCMBuffer(pcmFormat: a.processingFormat, frameCapacity: AVAudioFrameCount(a.length)) else { continue }
        try? a.read(into: b); v.adaptCharlie(Mic.convert(b, c))
    }
    print("done")
case "voicetest":   // voicetest mine.txt others.txt: would his own confirmed clips make him easier to know? Each clip is left out of its own test.
    let v = VoiceID()
    func prints(_ list: String) -> [[Float]] { ((try? String(contentsOfFile: list, encoding: .utf8)) ?? "").split(separator: "\n").compactMap { f in
        guard let a = try? AVAudioFile(forReading: URL(fileURLWithPath: String(f))), let c = Mic.converter(a.processingFormat), let b = AVAudioPCMBuffer(pcmFormat: a.processingFormat, frameCapacity: AVAudioFrameCount(a.length)) else { return nil }
        try? a.read(into: b); return v.print(of: Mic.convert(b, c)) } }
    let me = prints(args[1]), them = prints(args[2]), base = v.mine
    for floor in [Float(2), 0.7, 0.6, 0.5, 0.4] {
        let ok = me.indices.filter { v.compare(me[$0], base) >= floor }
        let a = me.indices.map { i in v.compare(me[i], base + ok.filter { $0 != i }.map { me[$0] }) }, b = them.map { t in v.compare(t, base + ok.map { me[$0] }) }
        print(floor == 2 ? "today      " : "learn >=\(floor)", "added", ok.count, "| his: known", a.filter { $0 >= 0.78 }.count, "called someone else", a.filter { $0 < 0.68 }.count, "of", a.count, "| dropped ones: now let in", b.filter { $0 >= 0.78 }.count, "unsure", b.filter { $0 >= 0.68 && $0 < 0.78 }.count, "of", b.count)
    }
case "song": for a in args.dropFirst() { print(Jobs.found(a).map { "\(Jobs.alike(a, $0.title) ? "play  " : "claude") \($0.id) \($0.title)" } ?? "not found", "|", a) }
case "learn":   // learn "words" "step" ...: what would be learned from these steps, nothing is kept
    Jobs.learn(args[1], args.dropFirst(2).map { ("bash", $0.replacingOccurrences(of: "{sky}", with: sky), false) }) { j in print(j.map { "\($0.name) <\($0.value)> | \($0.about) | \($0.cmds)" } ?? "nothing"); exit(0) }
    RunLoop.main.run()
case "keep": for a in args.dropFirst() { print(Replay.keep(a).map { $0.isEmpty ? "only looks" : "kept" } ?? "refused", "|", a.replacingOccurrences(of: "\n", with: " / ")) }
case "scene": for a in args.dropFirst() { for s in Scene.of("bash", ["command": a], home) { print(String(data: try! JSONSerialization.data(withJSONObject: s, options: .sortedKeys), encoding: .utf8)!.prefix(300), "| icon:", Scene.icon(s)?["n"] ?? "-") } }
case "sights": // sights "command": which real windows Comet would open for it
    for a in args.dropFirst() { var c = home; print(Guide.shell(a, &c), "|", a) }
case "restart":
    let why = args.dropFirst().joined(separator: " ")
    center.postNotificationName(channel, object: nil, userInfo: ["restart": why.isEmpty ? "1" : why], deliverImmediately: true)
    print("Comet restarts itself once you have answered. Do not kill it.")
case "told": // told "answer" "request" minutes: how a side job's answer would read
    print(App.told(App.answerOnly(args[1]), about: args[2], at: Date().addingTimeInterval(-60 * (Double(args.count > 3 ? args[3] : "0") ?? 0))))
case "want": for a in args.dropFirst() { print(Snap.want(a).map { "\($0.want)" + ($0.then.isEmpty ? "" : "  then: \($0.then)") } ?? (Snap.down(a) ? "put down" : Snap.again(a) ? "again" : Snap.about(a) ? "- (about it)" : "-"), "|", a) }
case "find":   // find "the error" picture.png out.png: the part of a picture that shows it
    let img = Snap.load(args[2])!, t0 = Date()
    Snap.find(args[1], in: img) { r in
        print(r.map { "\($0)" } ?? "not found", String(format: "%.1fs", Date().timeIntervalSince(t0)))
        if let r, args.count > 3, let c = img.cropping(to: r) { try? Snap.data(c)?.write(to: URL(fileURLWithPath: args[3])) }; exit(0)
    }
    RunLoop.main.run()
case "photo", "screenshot":   // photo | screenshot [full | window NAME | the part to look for]: he takes it and holds it; prints where it is
    let kind = args[0] == "photo" ? "photo" : args.count < 2 ? "pick" : args[1] == "full" ? "full" : args[1] == "window" ? "window\t" + args.dropFirst(2).joined(separator: " ") : "thing\t" + args.dropFirst().joined(separator: " ")
    let told = NSTemporaryDirectory() + "comet-held"; try? FileManager.default.removeItem(atPath: told)
    center.postNotificationName(channel, object: nil, userInfo: ["shoot": kind], deliverImmediately: true)
    for _ in 0..<600 { usleep(100_000); if let p = try? String(contentsOfFile: told, encoding: .utf8) { print(p.isEmpty ? "No picture was taken: it was called off or did not work." : p); exit(p.isEmpty ? 1 : 0) } }
    print("Comet did not answer."); exit(1)
case "hold", "drop":   // hold FILE | drop
    let path = args[0] == "drop" || args.count < 2 ? "" : URL(fileURLWithPath: args[1]).path
    if !path.isEmpty, Snap.load(path) == nil { print("Not a picture: \(path)"); exit(1) }
    center.postNotificationName(channel, object: nil, userInfo: ["pic": path], deliverImmediately: true)
case "off": center.postNotificationName(channel, object: nil, userInfo: ["quit": "1"], deliverImmediately: true)
case "send": // send ask="..." | type=1 | snap=/tmp/a.png
    var d: [String: String] = [:]
    for a in args.dropFirst() { if let i = a.firstIndex(of: "=") { d[String(a[..<i])] = String(a[a.index(after: i)...]) } }
    center.postNotificationName(channel, object: nil, userInfo: d, deliverImmediately: true)
default:
    if running() != nil { print("Comet is already here"); exit(0) }
    signal(SIGPIPE, SIG_IGN)
    let a = NSApplication.shared; a.setActivationPolicy(.accessory)
    setupEditMenu(for: a)
    try? "\(getpid())".write(toFile: pidFile, atomically: true, encoding: .utf8)
    app = App(); a.run()
}

private func setupEditMenu(for app: NSApplication) {
    let mainMenu = NSMenu()
    mainMenu.addItem(NSMenuItem())
    let editItem = NSMenuItem()
    let editMenu = NSMenu(title: "Edit")
    editMenu.addItem(withTitle: "Undo", action: #selector(Panel.undo(_:)), keyEquivalent: "z")
    let redo = editMenu.addItem(withTitle: "Redo", action: #selector(Panel.redo(_:)), keyEquivalent: "z")
    redo.keyEquivalentModifierMask = [.command, .shift]
    editMenu.addItem(.separator())
    editMenu.addItem(withTitle: "Cut", action: #selector(NSText.cut(_:)), keyEquivalent: "x")
    editMenu.addItem(withTitle: "Copy", action: #selector(NSText.copy(_:)), keyEquivalent: "c")
    editMenu.addItem(withTitle: "Paste", action: #selector(NSText.paste(_:)), keyEquivalent: "v")
    editMenu.addItem(withTitle: "Select All", action: #selector(NSText.selectAll(_:)), keyEquivalent: "a")
    editItem.submenu = editMenu
    mainMenu.addItem(editItem)
    app.mainMenu = mainMenu
}

extension App {
    // A picture Comet opens is shown in the box, so Charlie sees what is being studied.
    func showPicture(_ path: String) {
        guard ["png", "jpg", "jpeg", "gif", "webp", "heic"].contains((path as NSString).pathExtension.lowercased()), let img = NSImage(contentsOfFile: path), img.size.width > 0, img.size.height > 0 else { return }
        let k = min(1, 480 / img.size.width, 320 / img.size.height), w = Int(img.size.width * k), h = Int(img.size.height * k)
        guard w > 0, h > 0, let rep = NSBitmapImageRep(bitmapDataPlanes: nil, pixelsWide: w, pixelsHigh: h, bitsPerSample: 8, samplesPerPixel: 4, hasAlpha: true, isPlanar: false, colorSpaceName: .deviceRGB, bytesPerRow: 0, bitsPerPixel: 0) else { return }
        NSGraphicsContext.saveGraphicsState()
        NSGraphicsContext.current = NSGraphicsContext(bitmapImageRep: rep)
        img.draw(in: NSRect(x: 0, y: 0, width: w, height: h))
        NSGraphicsContext.restoreGraphicsState()
        guard let d = rep.representation(using: .jpeg, properties: [.compressionFactor: 0.8]) else { return }
        js("see('data:image/jpeg;base64,\(d.base64EncodedString())')")
    }
}
