// Dynamic Island style battery alert.
// Usage: island low|full [percent]   (percent defaults to the real battery level)
import AppKit
import SwiftUI
import IOKit.ps

func batteryPercent() -> Int {
    let blob = IOPSCopyPowerSourcesInfo().takeRetainedValue()
    let list = IOPSCopyPowerSourcesList(blob).takeRetainedValue() as [CFTypeRef]
    for source in list {
        if let info = IOPSGetPowerSourceDescription(blob, source)?.takeUnretainedValue() as? [String: Any],
           let level = info[kIOPSCurrentCapacityKey] as? Int { return level }
    }
    return 0
}

let args = CommandLine.arguments
let isLow = (args.count > 1 ? args[1] : "low") != "full"
let percent = args.count > 2 ? Int(args[2]) ?? batteryPercent() : batteryPercent()

final class Model: ObservableObject {
    @Published var open = false
    @Published var shown = false
    @Published var fill: CGFloat = 0
}

struct IslandView: View {
    @ObservedObject var model: Model
    let notch: CGSize
    let close: () -> Void

    var accent: Color { isLow ? Color(red: 1.0, green: 0.42, blue: 0.36) : Color(red: 0.30, green: 0.87, blue: 0.47) }
    var width: CGFloat { model.open ? 400 : notch.width }
    var height: CGFloat { model.open ? notch.height + 80 : notch.height }

    var body: some View {
        VStack(spacing: 0) {
            ZStack(alignment: .top) {
                UnevenRoundedRectangle(bottomLeadingRadius: model.open ? 32 : 10,
                                       bottomTrailingRadius: model.open ? 32 : 10,
                                       style: .continuous)
                    .fill(Color.black)

                HStack(spacing: 16) {
                    ZStack {
                        Circle().stroke(accent.opacity(0.22), lineWidth: 5)
                        Circle().trim(from: 0, to: model.fill)
                            .stroke(accent, style: StrokeStyle(lineWidth: 5, lineCap: .round))
                            .rotationEffect(.degrees(-90))
                        Image(systemName: isLow ? "bolt.fill" : "powerplug.fill")
                            .font(.system(size: 18, weight: .bold))
                            .foregroundStyle(accent)
                    }
                    .frame(width: 48, height: 48)

                    VStack(alignment: .leading, spacing: 4) {
                        Text(isLow ? "Please charge now" : "Remove the charger")
                            .font(.system(size: 16, weight: .semibold, design: .rounded))
                            .foregroundStyle(.white)
                        Text(isLow ? "Battery is running low" : "Charged enough")
                            .font(.system(size: 13, weight: .medium, design: .rounded))
                            .foregroundStyle(.white.opacity(0.62))
                    }
                    Spacer(minLength: 8)
                    Text("\(percent)%")
                        .font(.system(size: 26, weight: .bold, design: .rounded))
                        .monospacedDigit()
                        .foregroundStyle(accent)
                }
                .padding(.horizontal, 24)
                .frame(width: 400, height: 80)
                .padding(.top, notch.height - 4)
                .opacity(model.shown ? 1 : 0)
                .blur(radius: model.shown ? 0 : 8)
                .scaleEffect(model.shown ? 1 : 0.9, anchor: .top)
            }
            .frame(width: width, height: height, alignment: .top)
            .clipped(antialiased: false)
            .shadow(color: .black.opacity(model.open ? 0.45 : 0), radius: 16, y: 8)
            .contentShape(Rectangle())
            .onTapGesture(perform: close)
            Spacer(minLength: 0)
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .top)
    }
}

final class AppDelegate: NSObject, NSApplicationDelegate {
    let model = Model()
    var panel: NSPanel!
    var closing = false

    func applicationDidFinishLaunching(_ note: Notification) {
        // Prefer the screen with a notch; otherwise float a pill on the main screen.
        let screen = NSScreen.screens.first { $0.safeAreaInsets.top > 0 } ?? NSScreen.main!
        var notch = CGSize(width: 180, height: 32)
        if screen.safeAreaInsets.top > 0, let l = screen.auxiliaryTopLeftArea, let r = screen.auxiliaryTopRightArea {
            notch = CGSize(width: screen.frame.width - l.width - r.width, height: screen.safeAreaInsets.top)
        }
        let size = CGSize(width: 480, height: 180)
        panel = NSPanel(contentRect: NSRect(x: screen.frame.midX - size.width / 2,
                                            y: screen.frame.maxY - size.height,
                                            width: size.width, height: size.height),
                        styleMask: [.borderless, .nonactivatingPanel], backing: .buffered, defer: false)
        panel.level = .screenSaver
        panel.isOpaque = false
        panel.backgroundColor = .clear
        panel.hasShadow = false
        panel.collectionBehavior = [.canJoinAllSpaces, .fullScreenAuxiliary, .stationary]
        panel.contentView = NSHostingView(rootView: IslandView(model: model, notch: notch) { [weak self] in self?.dismiss() })
        panel.orderFrontRegardless()

        after(0.15) {
            withAnimation(.spring(response: 0.45, dampingFraction: 0.68)) { self.model.open = true }
        }
        after(0.30) {
            withAnimation(.easeOut(duration: 0.3)) { self.model.shown = true }
            withAnimation(.easeInOut(duration: 0.9)) { self.model.fill = CGFloat(percent) / 100 }
        }
        after(7) { self.dismiss() }
    }

    func dismiss() {
        if closing { return }
        closing = true
        withAnimation(.easeIn(duration: 0.18)) { model.shown = false }
        withAnimation(.spring(response: 0.4, dampingFraction: 0.9).delay(0.08)) { model.open = false }
        after(0.6) { NSApp.terminate(nil) }
    }

    func after(_ seconds: Double, _ work: @escaping () -> Void) {
        DispatchQueue.main.asyncAfter(deadline: .now() + seconds, execute: work)
    }
}

let app = NSApplication.shared
let delegate = AppDelegate()
app.delegate = delegate
app.setActivationPolicy(.accessory)
app.run()
