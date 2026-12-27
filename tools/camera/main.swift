// Camera: a live mirrored view and one button. Space or Return also shoots.
// Photos are saved to ~/Pictures/Camera.
import AVFoundation
import Cocoa

final class Shutter: NSButton {
    override var isHighlighted: Bool { didSet { needsDisplay = true } }
    override func draw(_ dirtyRect: NSRect) {
        NSColor.white.setStroke()
        let ring = NSBezierPath(ovalIn: bounds.insetBy(dx: 2, dy: 2))
        ring.lineWidth = 3
        ring.stroke()
        NSColor.white.withAlphaComponent(isHighlighted ? 0.6 : 1).setFill()
        NSBezierPath(ovalIn: bounds.insetBy(dx: 7, dy: 7)).fill()
    }
}

final class App: NSObject, NSApplicationDelegate, AVCapturePhotoCaptureDelegate {
    let session = AVCaptureSession()
    let output = AVCapturePhotoOutput()
    let folder = FileManager.default.urls(for: .picturesDirectory, in: .userDomainMask)[0]
        .appendingPathComponent("Camera")
    var window: NSWindow!
    let flash = NSView()

    func applicationDidFinishLaunching(_ note: Notification) {
        window = NSWindow(contentRect: NSRect(x: 0, y: 0, width: 800, height: 450),
                          styleMask: [.titled, .closable, .miniaturizable, .resizable, .fullSizeContentView],
                          backing: .buffered, defer: false)
        window.title = "Camera"
        window.titleVisibility = .hidden
        window.titlebarAppearsTransparent = true
        window.backgroundColor = .black
        window.contentAspectRatio = NSSize(width: 16, height: 9)

        let view = window.contentView!
        view.wantsLayer = true
        let preview = AVCaptureVideoPreviewLayer(session: session)
        preview.videoGravity = .resizeAspectFill
        preview.frame = view.bounds
        preview.autoresizingMask = [.layerWidthSizable, .layerHeightSizable]
        view.layer!.addSublayer(preview)

        flash.frame = view.bounds
        flash.autoresizingMask = [.width, .height]
        flash.wantsLayer = true
        flash.layer!.backgroundColor = NSColor.white.cgColor
        flash.alphaValue = 0
        view.addSubview(flash)

        let button = Shutter(frame: NSRect(x: 368, y: 20, width: 64, height: 64))
        button.title = ""
        button.isBordered = false
        button.target = self
        button.action = #selector(shoot)
        button.keyEquivalent = " "
        button.autoresizingMask = [.minXMargin, .maxXMargin]
        button.setAccessibilityLabel("Take photo")
        view.addSubview(button)

        NSEvent.addLocalMonitorForEvents(matching: .keyDown) { [weak self] event in
            guard event.keyCode == 36 else { return event }
            self?.shoot()
            return nil
        }

        window.center()
        window.makeKeyAndOrderFront(nil)
        NSApp.activate(ignoringOtherApps: true)

        AVCaptureDevice.requestAccess(for: .video) { granted in
            DispatchQueue.main.async { granted ? self.start(preview) : self.denied() }
        }
    }

    func start(_ preview: AVCaptureVideoPreviewLayer) {
        guard let device = AVCaptureDevice.default(for: .video),
              let input = try? AVCaptureDeviceInput(device: device),
              session.canAddInput(input), session.canAddOutput(output) else { return }
        session.addInput(input)
        session.addOutput(output)
        for connection in [preview.connection, output.connection(with: .video)] {
            guard let c = connection, c.isVideoMirroringSupported else { continue }
            c.automaticallyAdjustsVideoMirroring = false
            c.isVideoMirrored = true
        }
        DispatchQueue.global(qos: .userInitiated).async { self.session.startRunning() }
    }

    func denied() {
        let alert = NSAlert()
        alert.messageText = "Camera access is off"
        alert.informativeText = "Allow it in System Settings > Privacy & Security > Camera."
        alert.runModal()
    }

    @objc func shoot() {
        guard session.isRunning else { return }
        output.capturePhoto(with: AVCapturePhotoSettings(), delegate: self)
    }

    func photoOutput(_ output: AVCapturePhotoOutput, didFinishProcessingPhoto photo: AVCapturePhoto, error: Error?) {
        guard error == nil, let data = photo.fileDataRepresentation() else { return }
        let stamp = DateFormatter()
        stamp.dateFormat = "yyyy-MM-dd HH.mm.ss.SSS"
        try? FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
        guard (try? data.write(to: folder.appendingPathComponent("\(stamp.string(from: Date())).jpg"))) != nil else { return }
        DispatchQueue.main.async {
            self.flash.alphaValue = 1
            NSAnimationContext.runAnimationGroup { $0.duration = 0.35; self.flash.animator().alphaValue = 0 }
        }
    }

    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool { true }
}

let app = NSApplication.shared
let delegate = App()
app.delegate = delegate
app.setActivationPolicy(.regular)
let menu = NSMenu()
let item = NSMenuItem()
menu.addItem(item)
item.submenu = NSMenu()
item.submenu!.addItem(withTitle: "Close", action: #selector(NSWindow.performClose(_:)), keyEquivalent: "w")
item.submenu!.addItem(withTitle: "Quit Camera", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")
app.mainMenu = menu
app.run()
