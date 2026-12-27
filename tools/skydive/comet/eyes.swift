// Power-aware Eyes for Comet: optional front-camera gaze check + visual "show & tell".
// - Off: camera closed, LED off, 0% battery.
// - Glance: warms camera on wake/visual cue, snaps 1 exposed frame, closes immediately.
// - Auto: Live 1.5 fps when plugged into AC power; automatically steps down to Glance on battery.
// - Live: 1.5 fps local Apple Vision (head yaw gaze + proactive object show-to-talk), sleeps after 60s with no face.
import AppKit
import AVFoundation
import CoreImage
import IOKit.ps
import Vision

final class Eyes: NSObject, AVCaptureVideoDataOutputSampleBufferDelegate {
    enum Mode: String { case off, glance, auto, live }

    var mode: Mode {
        get { Mode(rawValue: prefs.string(forKey: "eyesMode") ?? "off") ?? .off }
        set { prefs.set(newValue.rawValue, forKey: "eyesMode"); reconfigure() }
    }
    var proactive: Bool {
        get { prefs.object(forKey: "eyesProactive") as? Bool ?? true }
        set { prefs.set(newValue, forKey: "eyesProactive") }
    }

    var onModeChange: (Int) -> Void = { _ in }     // 0 off, 1 glance, 2 live active
    var onGlint: () -> Void = {}
    var onProactiveShow: (String) -> Void = { _ in }
    var onDenied: () -> Void = {}

    private let q = DispatchQueue(label: "comet.eyes")
    // frames come in on their own queue: closing the camera waits for the last frame, so the two may never share one
    private let fq = DispatchQueue(label: "comet.eyes.frames")
    private var frameAt = Date.distantPast, frameStep = 0.15   // only touched on fq
    // what the main thread may ask at any moment, without waiting for a camera that is just starting
    private let lock = NSLock()
    private var seen = (live: false, asleep: false, faceAt: Date(), yaw: 0.0)
    private func tell() { lock.lock(); seen = (runningLive, asleepNoFace, lastFaceAt, lastYaw); lock.unlock() }
    private var look: (live: Bool, asleep: Bool, faceAt: Date, yaw: Double) { lock.lock(); defer { lock.unlock() }; return seen }
    private var session: AVCaptureSession?
    private let ci = CIContext(options: [.useSoftwareRenderer: false])
    private var powerSource: CFRunLoopSource?
    private var runningLive = false, warmingGlance = false, asleepNoFace = false
    private var latestImage: CGImage?, latestAt = Date.distantPast
        private var lastFaceAt = Date(), lastYaw: Double = 0, faceCount = 0
    private var baselinePrint: VNFeaturePrintObservation?, changeStreak = 0, lastProactive = Date.distantPast, baselineAt = Date.distantPast, working = false, met = false
    private var glanceWaiters: [(String?) -> Void] = []
    private var glanceCloseWork: DispatchWorkItem?, glanceSnapWork: DispatchWorkItem?
    private var isAC: Bool = true
    private var activeAllowed = true    // false while screen is locked/asleep or Comet is busy/paused

    // A face, but turned to someone or something else.
    var turnedAway: Bool { let l = look; return l.live && Date().timeIntervalSince(l.faceAt) < 4 && abs(l.yaw) >= 0.42 }   // ~24 degrees
    // It watches and there is no one, or it went to sleep because there was no one.
    var nobody: Bool { let l = look; return l.asleep || l.live && Date().timeIntervalSince(l.faceAt) > 10 }
    var isLiveActive: Bool { look.live }

    override init() {
        super.init()
        isAC = Self.readAC()
        watchPower()
    }
    deinit {
        if let src = powerSource { CFRunLoopRemoveSource(CFRunLoopGetMain(), src, .defaultMode) }
        session?.stopRunning()
    }

    static func readAC() -> Bool {
        guard let info = IOPSCopyPowerSourcesInfo()?.takeRetainedValue(),
              let type = IOPSGetProvidingPowerSourceType(info)?.takeRetainedValue() as String? else { return true }
        return type == kIOPSACPowerValue
    }
    private func watchPower() {
        let cb: IOPowerSourceCallbackType = { ctx in
            guard let ctx else { return }
            let me = Unmanaged<Eyes>.fromOpaque(ctx).takeUnretainedValue()
            let ac = Eyes.readAC()
            me.q.async {
                guard ac != me.isAC else { return }
                me.isAC = ac
                DispatchQueue.main.async {
                    note("power changed: \(ac ? "AC" : "battery")")
                    me.reconfigure()
                }
            }
        }
        if let src = IOPSNotificationCreateRunLoopSource(cb, Unmanaged.passUnretained(self).toOpaque())?.takeRetainedValue() {
            powerSource = src
            CFRunLoopAddSource(CFRunLoopGetMain(), src, .defaultMode)
        }
    }

    // Phrases asking Comet to look through the front camera (not the Mac screen).
    static func visualCue(_ t: String) -> Bool {
        let screenWord = t.range(of: #"\b(screen|tab|window|browser|desktop|monitor|code|file|page)\b"#, options: [.regularExpression, .caseInsensitive]) != nil
        if screenWord { return false }
        return t.range(of: #"\b(look at (this|me)|see (this|me)|what (is this|am i holding|do you see|do i look)|how do i look|check this out|show you|showing you|tingnan mo( to| ito| ako)?|anong hawak ko|nakikita mo( ba)?( to| ito| ako)?|bagay ba)\b"#, options: [.regularExpression, .caseInsensitive]) != nil
    }

    func setActiveAllowed(_ ok: Bool) {
        q.async {
            guard ok != self.activeAllowed else { return }
            self.activeAllowed = ok
            if ok { self.asleepNoFace = false; self.lastFaceAt = Date() }
            self.tell()
            self.reconfigureLocked()
        }
    }
    // While he works the camera stays as it is; it only stops offering to comment on what Charlie holds up.
    func setBusy(_ b: Bool) { q.async { self.working = b; self.changeStreak = 0 } }
    func wakeFromInput() {
        q.async {
            guard self.asleepNoFace else { return }
            self.asleepNoFace = false
            self.lastFaceAt = Date(); self.tell()
            self.reconfigureLocked()
        }
    }

    func reconfigure() { q.async { self.reconfigureLocked() } }
    private func wantLive() -> Bool {
        guard activeAllowed, !asleepNoFace else { return false }
        switch mode {
        case .live: return true
        case .auto: return isAC
        case .off, .glance: return false
        }
    }
    private func effectiveVisualState() -> Int {
        switch mode {
        case .off: return 0
        case .glance: return 1
        case .auto: return runningLive ? 2 : 1
        case .live: return runningLive ? 2 : 1
        }
    }
    private func reconfigureLocked() {
        if wantLive() {
            if !runningLive {
                requestPermission { granted in
                    self.q.async {
                        guard granted, self.wantLive() else {
                            if !granted { DispatchQueue.main.async { self.onDenied() } }
                            DispatchQueue.main.async { self.onModeChange(0) }
                            return
                        }
                        self.startSession(live: true)
                    }
                }
            }
        } else {
            if runningLive { stopSessionLocked() }
            DispatchQueue.main.async { self.onModeChange(self.mode == .off ? 0 : 1) }
        }
    }

    // Start warming up the camera while Charlie is still speaking, so snapping has ~0ms delay.
    func prewarmForGlance() {
        q.async {
            guard self.mode != .off, self.activeAllowed else { return }
            if self.runningLive { return }   // already hot
            guard !self.warmingGlance else { self.scheduleGlanceTimeout(); return }
            self.requestPermission { granted in
                self.q.async {
                    guard granted, self.mode != .off, !self.runningLive else { return }
                    self.warmingGlance = true
                    self.startSession(live: false)
                    self.scheduleGlanceTimeout()
                }
            }
        }
    }
    func cancelGlance() {
        q.async {
            self.glanceCloseWork?.cancel(); self.glanceCloseWork = nil
            self.glanceSnapWork?.cancel(); self.glanceSnapWork = nil
            let ws = self.glanceWaiters; self.glanceWaiters = []
            if self.warmingGlance && !self.runningLive { self.warmingGlance = false; self.stopSessionLocked() }
            if !ws.isEmpty { DispatchQueue.main.async { ws.forEach { $0(nil) } } }
        }
    }
    private func scheduleGlanceTimeout() {
        glanceCloseWork?.cancel()
        let w = DispatchWorkItem { [weak self] in
            guard let self, self.warmingGlance, !self.runningLive else { return }
            self.warmingGlance = false; self.stopSessionLocked()
            let ws = self.glanceWaiters; self.glanceWaiters = []
            DispatchQueue.main.async { ws.forEach { $0(nil) } }
        }
        glanceCloseWork = w
        q.asyncAfter(deadline: .now() + 8.0, execute: w)
    }

    // Grab one crisp JPEG from the front camera (instant if Live or pre-warmed; otherwise ~0.45s warmup).
    func snap(allowWhenOff: Bool = false, done: @escaping (String?) -> Void) {
        q.async {
            if self.mode == .off && !allowWhenOff { DispatchQueue.main.async { done(nil) }; return }
            if self.runningLive, let img = self.latestImage, Date().timeIntervalSince(self.latestAt) < 2.0 {
                let path = self.writeJPEG(img)
                DispatchQueue.main.async { self.onGlint(); done(path) }
                return
            }
            self.requestPermission { granted in
                self.q.async {
                    guard granted else { DispatchQueue.main.async { self.onDenied(); done(nil) }; return }
                    self.glanceWaiters.append(done)
                    if !self.warmingGlance && !self.runningLive {
                        self.warmingGlance = true
                        self.latestImage = nil
                        self.startSession(live: false)
                    }
                    self.scheduleGlanceTimeout()
                    // Wait ~0.42s for auto-exposure to settle if just opened, or snap immediately if already warm.
                    let delay: Double = (self.latestImage != nil && Date().timeIntervalSince(self.latestAt) < 1.5) ? 0.05 : 0.45
                    self.glanceSnapWork?.cancel()
                    let s = DispatchWorkItem { self.flushGlanceSnap() }
                    self.glanceSnapWork = s
                    self.q.asyncAfter(deadline: .now() + delay, execute: s)
                }
            }
        }
    }
    private func flushGlanceSnap() {
        guard !glanceWaiters.isEmpty else { return }
        guard let img = latestImage else {
            // One extra retry if first frame hasn't arrived yet
            let s = DispatchWorkItem { [weak self] in
                guard let self, !self.glanceWaiters.isEmpty else { return }
                let path = self.latestImage.flatMap { self.writeJPEG($0) }
                let ws = self.glanceWaiters; self.glanceWaiters = []
                if self.warmingGlance && !self.runningLive { self.warmingGlance = false; self.stopSessionLocked() }
                DispatchQueue.main.async { if path != nil { self.onGlint() }; ws.forEach { $0(path) } }
            }
            glanceSnapWork = s; q.asyncAfter(deadline: .now() + 0.55, execute: s)
            return
        }
        let path = writeJPEG(img)
        let ws = glanceWaiters; glanceWaiters = []
        glanceCloseWork?.cancel(); glanceCloseWork = nil
        if warmingGlance && !runningLive { warmingGlance = false; stopSessionLocked() }
        DispatchQueue.main.async { if path != nil { self.onGlint() }; ws.forEach { $0(path) } }
    }

    private func requestPermission(_ cb: @escaping (Bool) -> Void) {
        switch AVCaptureDevice.authorizationStatus(for: .video) {
        case .authorized: cb(true)
        case .notDetermined: AVCaptureDevice.requestAccess(for: .video) { cb($0) }
        default: cb(false)
        }
    }

    private func startSession(live: Bool) {
        if session?.isRunning == true {
            runningLive = live; warmingGlance = !live; tell(); let step = live ? 0.66 : 0.15; fq.async { self.frameStep = step }
            DispatchQueue.main.async { self.onModeChange(self.effectiveVisualState()) }
            return
        }
        guard let dev = AVCaptureDevice.default(.builtInWideAngleCamera, for: .video, position: .front)
                ?? AVCaptureDevice.default(for: .video) else {
            note("eyes: no camera found")
            DispatchQueue.main.async { self.onModeChange(0) }
            return
        }
        let s = AVCaptureSession()
        guard let inp = try? AVCaptureDeviceInput(device: dev), s.canAddInput(inp) else { return }
        s.addInput(inp)
        // watching is done small, straight from the camera; a picture to look at is sharp enough to read what he holds
        let want: AVCaptureSession.Preset = live ? .vga640x480 : .hd1280x720
        s.sessionPreset = s.canSetSessionPreset(want) ? want : .medium
        let out = AVCaptureVideoDataOutput()
        out.alwaysDiscardsLateVideoFrames = true
        out.videoSettings = [kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_420YpCbCr8BiPlanarVideoRange]
        out.setSampleBufferDelegate(self, queue: fq)
        guard s.canAddOutput(out) else { return }
        s.addOutput(out)
        // the slowest the camera can go is plenty, and keeps the Mac cool
        if live, let slow = dev.activeFormat.videoSupportedFrameRateRanges.map(\.maxFrameDuration).max(by: { $0 < $1 }), (try? dev.lockForConfiguration()) != nil { dev.activeVideoMinFrameDuration = slow; dev.unlockForConfiguration() }
        let step = live ? 0.66 : 0.15; fq.async { self.frameStep = step }
        s.startRunning()
        session = s
        runningLive = live
        lastFaceAt = Date(); met = false; tell()
        baselinePrint = nil
        changeStreak = 0
        note("eyes: camera started (\(live ? "live" : "glance"))")
        DispatchQueue.main.async { self.onModeChange(self.effectiveVisualState()) }
    }
    func stopSession() { q.async { self.stopSessionLocked() } }
    private func stopSessionLocked() {
        session?.stopRunning(); session = nil
        runningLive = false; warmingGlance = false
        baselinePrint = nil; changeStreak = 0; tell()
        DispatchQueue.main.async { self.onModeChange(self.mode == .off ? 0 : 1) }
    }

    func captureOutput(_ output: AVCaptureOutput, didOutput sampleBuffer: CMSampleBuffer, from connection: AVCaptureConnection) {
        let now = Date()
        guard now.timeIntervalSince(frameAt) >= frameStep, let pb = CMSampleBufferGetImageBuffer(sampleBuffer) else { return }
        frameAt = now
        let ciImg = CIImage(cvPixelBuffer: pb)
        guard let cg = ci.createCGImage(ciImg, from: ciImg.extent) else { return }
        q.async {
            guard self.session != nil else { return }
            self.latestImage = cg; self.latestAt = now
            if self.runningLive { self.analyzeLive(cg, now: now) }
        }
    }

    private func analyzeLive(_ cg: CGImage, now: Date) {
        // the face every time; hands only when there is one, and the picture's print only when a hand is up (or the empty view is old)
        let faceReq = VNDetectFaceRectanglesRequest(), handler = VNImageRequestHandler(cgImage: cg, options: [:])
        guard (try? handler.perform([faceReq])) != nil else { return }
        let faces = (faceReq.results ?? []).sorted { ($0.boundingBox.width * $0.boundingBox.height) > ($1.boundingBox.width * $1.boundingBox.height) }
        faceCount = faces.count
        if let main = faces.first {
            if !met { met = true; note("eyes: someone is there (yaw \(String(format: "%.2f", main.yaw?.doubleValue ?? 0)))") }
            lastFaceAt = now
            lastYaw = main.yaw?.doubleValue ?? 0; tell()
        } else if now.timeIntervalSince(lastFaceAt) > 60 {
            // Nobody at the Mac for 60s -> put camera to sleep until mouse/keyboard wakes it
            note("eyes: no face for 60s, sleeping camera")
            asleepNoFace = true
            stopSessionLocked()   // tells the rest too
            return
        }

        // Proactive show-to-talk: Charlie looking at camera + hand raised in frame + visual foreground change held ~1.5s
        guard proactive, activeAllowed, !working, abs(lastYaw) < 0.38, !faces.isEmpty, now.timeIntervalSince(lastProactive) > 18 else { changeStreak = 0; return }
        let handReq = VNDetectHumanHandPoseRequest(); handReq.maximumHandCount = 2
        guard (try? handler.perform([handReq])) != nil else { return }
        let hands = handReq.results ?? []
        let handRaised = hands.contains { obs in
            guard let pts = try? obs.recognizedPoints(.all) else { return false }
            let good = pts.values.filter { $0.confidence > 0.45 }
            guard good.count >= 5 else { return false }
            let avgY = good.map(\.location.y).reduce(0, +) / Double(good.count)
            return avgY > 0.28   // hand raised up in the upper ~72% of camera view (holding something up)
        }
        if !handRaised { changeStreak = 0; if baselinePrint != nil, now.timeIntervalSince(baselineAt) < 8 { return } }
        let printReq = VNGenerateImageFeaturePrintRequest()
        guard (try? handler.perform([printReq])) != nil, let fp = printReq.results?.first as? VNFeaturePrintObservation else { return }
        if !handRaised { baselinePrint = fp; baselineAt = now; return }
        var dist: Float = 0
        if let base = baselinePrint { try? fp.computeDistance(&dist, to: base) }
        if dist > 11.5 {
            changeStreak += 1
            if changeStreak >= 3 {   // held up ~2s steadily
                changeStreak = 0
                lastProactive = now
                baselinePrint = fp; baselineAt = now
                if let path = writeJPEG(cg) {
                    note("eyes: proactive show detected (dist \(String(format: "%.1f", dist)))")
                    DispatchQueue.main.async { self.onGlint(); self.onProactiveShow(path) }
                }
            }
        } else {
            changeStreak = 0
        }
    }

    private func writeJPEG(_ cg: CGImage) -> String? {
        let dir = home + "/pastes", fm = FileManager.default
        try? fm.createDirectory(atPath: dir, withIntermediateDirectories: true)
        // pictures of Charlie are not kept: an hour is enough for the chat they belong to
        for f in (try? fm.contentsOfDirectory(atPath: dir)) ?? [] where f.hasPrefix("cam-") {
            let p = dir + "/" + f
            if let d = (try? fm.attributesOfItem(atPath: p))?[.modificationDate] as? Date, d.timeIntervalSinceNow < -3600 { try? fm.removeItem(atPath: p) }
        }
        let rep = NSBitmapImageRep(cgImage: cg)
        guard let data = rep.representation(using: .jpeg, properties: [.compressionFactor: 0.78]) else { return nil }
        let path = "\(dir)/cam-\(UUID().uuidString).jpg"
        return (try? data.write(to: URL(fileURLWithPath: path))) != nil ? path : nil
    }
}
