// The camera window: Charlie sees himself, and whatever he holds up goes to Comet with what he says.
import AppKit
import AVFoundation
import CoreImage

final class Mirror: NSObject, AVCaptureVideoDataOutputSampleBufferDelegate {
    static let shared = Mirror()
    private var panel: NSPanel?, session: AVCaptureSession?
    private let q = DispatchQueue(label: "comet.mirror")
    private let lock = NSLock()
    private var latest: CVImageBuffer?, digit: CATextLayer?
    var onClose: (() -> Void)?
    var isOpen: Bool { panel != nil }
    var stand: CGImage?   // a picture in place of the camera, to test a photo with the lid closed

    func open() -> String {
        if let p = panel { p.orderFrontRegardless(); return "Your **camera window** is already open." }
        let ok = AVCaptureDevice.authorizationStatus(for: .video)
        if ok == .notDetermined { AVCaptureDevice.requestAccess(for: .video) { y in if y { DispatchQueue.main.async { _ = self.open() } } }; return "**Allow the camera** on the box that just showed up." }
        guard ok == .authorized else { return "I need **Camera access** for Island in System Settings, Privacy." }
        let s = AVCaptureSession(), out = AVCaptureVideoDataOutput()
        guard let dev = AVCaptureDevice.default(.builtInWideAngleCamera, for: .video, position: .front) ?? AVCaptureDevice.default(for: .video),
              let inp = try? AVCaptureDeviceInput(device: dev), s.canAddInput(inp), s.canAddOutput(out) else { return "I couldn't open the camera." }
        if dev.isSuspended, stand == nil { return "The **lid is closed**, so the camera can't see you. Open it and ask me again." }
        s.addInput(inp)
        s.sessionPreset = s.canSetSessionPreset(.hd1920x1080) ? .hd1920x1080 : .hd1280x720   // sharp enough to keep as a photo
        out.alwaysDiscardsLateVideoFrames = true
        out.setSampleBufferDelegate(self, queue: q)
        s.addOutput(out)

        let size = NSSize(width: 560, height: 315)
        let screen = NSScreen.main?.visibleFrame ?? NSRect(x: 0, y: 0, width: 1440, height: 900)
        let p = NSPanel(contentRect: NSRect(x: screen.maxX - size.width - 24, y: screen.minY + 24, width: size.width, height: size.height), styleMask: [.borderless, .nonactivatingPanel], backing: .buffered, defer: false)
        p.level = .floating; p.isOpaque = false; p.backgroundColor = .clear; p.hasShadow = true
        p.isMovableByWindowBackground = true; p.isReleasedWhenClosed = false; p.hidesOnDeactivate = false
        p.collectionBehavior = [.canJoinAllSpaces, .fullScreenAuxiliary]

        let view = Drag(frame: NSRect(origin: .zero, size: size))
        view.wantsLayer = true
        view.layer?.backgroundColor = NSColor.black.cgColor
        view.layer?.cornerRadius = 22; view.layer?.masksToBounds = true
        let video = AVCaptureVideoPreviewLayer(session: s)
        video.frame = view.bounds; video.videoGravity = .resizeAspectFill
        // like a mirror; the pictures Comet gets stay the right way round, so writing can be read
        if let c = video.connection, c.isVideoMirroringSupported { c.automaticallyAdjustsVideoMirroring = false; c.isVideoMirrored = true }
        view.layer?.addSublayer(video)
        if let stand { video.contents = stand; video.contentsGravity = .resizeAspectFill }

        let x = NSButton(image: NSImage(systemSymbolName: "xmark.circle.fill", accessibilityDescription: "Close camera")!, target: self, action: #selector(closeClicked))
        x.isBordered = false; x.contentTintColor = .white
        x.symbolConfiguration = .init(pointSize: 22, weight: .regular)
        x.frame = NSRect(x: size.width - 40, y: size.height - 40, width: 28, height: 28)
        view.addSubview(x)

        p.contentView = view; p.orderFrontRegardless()
        panel = p; session = s
        q.async { s.startRunning() }
        return "Your **camera is on**. Show me something and ask."
    }
    @objc private func closeClicked() { _ = close() }
    func close() -> String {
        guard isOpen else { return "The camera window isn't open." }
        let s = session
        q.async { s?.stopRunning() }
        panel?.orderOut(nil); panel = nil; session = nil; digit = nil
        lock.lock(); latest = nil; lock.unlock()
        if let f = onClose { onClose = nil; f() }
        return "**Camera off**."
    }

    func captureOutput(_ output: AVCaptureOutput, didOutput b: CMSampleBuffer, from c: AVCaptureConnection) {
        lock.lock(); latest = CMSampleBufferGetImageBuffer(b); lock.unlock()
    }
    // What the camera sees right now, as a picture for the brain. Eyes clears old cam- pictures; so does this.
    func snap() -> String? {
        lock.lock(); let pb = latest; lock.unlock()
        guard isOpen, let pb else { return nil }
        let full = CIImage(cvPixelBuffer: pb), k = min(1, 1280 / full.extent.width), img = full.transformed(by: CGAffineTransform(scaleX: k, y: k))
        guard let cg = CIContext().createCGImage(img, from: img.extent),
              let data = NSBitmapImageRep(cgImage: cg).representation(using: .jpeg, properties: [.compressionFactor: 0.78]) else { return nil }
        let dir = home + "/pastes", fm = FileManager.default
        try? fm.createDirectory(atPath: dir, withIntermediateDirectories: true)
        for f in (try? fm.contentsOfDirectory(atPath: dir)) ?? [] where f.hasPrefix("cam-") {
            if let d = (try? fm.attributesOfItem(atPath: dir + "/" + f))?[.modificationDate] as? Date, d.timeIntervalSinceNow < -3600 { try? fm.removeItem(atPath: dir + "/" + f) }
        }
        let path = "\(dir)/cam-mirror-\(UUID().uuidString).jpg"
        return (try? data.write(to: URL(fileURLWithPath: path))) != nil ? path : nil
    }

    // MARK: a photo to keep (held.swift)
    var frame: NSRect? { panel?.frame }
    func still() -> CGImage? {
        if let stand, isOpen { return stand }
        lock.lock(); let pb = latest; lock.unlock()
        guard isOpen, let pb else { return nil }
        let img = CIImage(cvPixelBuffer: pb); return CIContext().createCGImage(img, from: img.extent)
    }
    // the number over his own picture
    func count(_ n: String?) {
        digit?.removeFromSuperlayer(); digit = nil
        guard let n, let v = panel?.contentView, let l = v.layer else { return }
        let t = CATextLayer(), size: CGFloat = 178, f = NSFont.systemFont(ofSize: size, weight: .heavy), r = f.fontDescriptor.withDesign(.rounded).flatMap { NSFont(descriptor: $0, size: size) } ?? f
        t.string = NSAttributedString(string: n, attributes: [.font: r, .foregroundColor: NSColor.white]); t.alignmentMode = .center; t.contentsScale = panel?.backingScaleFactor ?? 2
        t.frame = CGRect(x: 0, y: (v.bounds.height - size * 1.2) / 2, width: v.bounds.width, height: size * 1.2)
        t.shadowOpacity = 0.45; t.shadowRadius = 14; t.shadowOffset = .zero
        l.addSublayer(t); digit = t
        let pop = CASpringAnimation(keyPath: "transform.scale"); pop.fromValue = 0.5; pop.toValue = 1; pop.damping = 14; pop.stiffness = 260; pop.duration = pop.settlingDuration; t.add(pop, forKey: "pop")
        let go = CABasicAnimation(keyPath: "opacity"); go.fromValue = 1; go.toValue = 0; go.beginTime = CACurrentMediaTime() + 0.78; go.duration = 0.2; go.fillMode = .forwards; go.isRemovedOnCompletion = false; t.add(go, forKey: "go")
    }
    func flash() {
        guard let v = panel?.contentView, let l = v.layer else { return }
        let w = CALayer(); w.frame = v.bounds; w.backgroundColor = .white; w.opacity = 0; l.addSublayer(w)
        let a = CABasicAnimation(keyPath: "opacity"); a.fromValue = 1; a.toValue = 0; a.duration = 0.45; w.add(a, forKey: "flash")
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.45) { w.removeFromSuperlayer() }
    }

    // grab it anywhere to move it
    private final class Drag: NSView { override var mouseDownCanMoveWindow: Bool { true } }
}
