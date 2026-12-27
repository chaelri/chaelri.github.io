// The bubble itself: the island's dark liquid glass, drawn by macOS behind the words.
import SwiftUI

final class GlassState: ObservableObject {
    @Published var rect = CGRect.zero
    @Published var on = false
    @Published var stop = false
    @Published var flip = false
    @Published var tip: CGFloat = 0   // where the arrow points, from the box's left edge
    @Published var key = false   // macOS draws the glass lighter while Charlie is in another app
}
// The box and its arrow to Comet are one shape, so glass, light and growing all treat them as one piece.
struct Bubble: Shape {
    static let tail: CGFloat = 11
    var x: CGFloat      // the arrow tip, from the box's left edge
    var flip: Bool      // Comet is below: the arrow points down
    func path(in r: CGRect) -> Path {
        let t = Bubble.tail, body = CGRect(x: r.minX, y: r.minY + (flip ? 0 : t), width: r.width, height: max(0, r.height - t))
        let edge = flip ? body.maxY : body.minY, up: CGFloat = flip ? 1 : -1, m = r.minX + x
        var tip = Path()
        tip.move(to: CGPoint(x: m - 20, y: edge))
        tip.addCurve(to: CGPoint(x: m, y: edge + up * t), control1: CGPoint(x: m - 10, y: edge), control2: CGPoint(x: m - 6, y: edge + up * t))
        tip.addCurve(to: CGPoint(x: m + 20, y: edge), control1: CGPoint(x: m + 6, y: edge + up * t), control2: CGPoint(x: m + 10, y: edge))
        tip.addLine(to: CGPoint(x: m + 20, y: edge - up * 10))
        tip.addLine(to: CGPoint(x: m - 20, y: edge - up * 10))
        tip.closeSubpath()
        return RoundedRectangle(cornerRadius: 32, style: .continuous).path(in: body).union(tip)
    }
}
struct Glass: View {
    @ObservedObject var s: GlassState
    var body: some View {
        let shape = Bubble(x: s.tip, flip: s.flip), w = s.rect.width, h = s.rect.height + Bubble.tail
        let anchor = UnitPoint(x: w > 1 ? s.tip / w : 0.5, y: s.flip ? 1 : 0)
        ZStack(alignment: .topLeading) {
            Color.clear
            ZStack {
                if s.on, w > 1 {
                    Color.clear
                        .glassEffect(.regular.tint(s.stop ? Color(red: 0.32, green: 0.05, blue: 0.04).opacity(0.85) : .black.opacity(0.72)), in: shape)
                        // glass alone turns grey over a bright page; this keeps the words on black
                        .overlay(shape.fill((s.stop ? Color(red: 0.25, green: 0.02, blue: 0.02) : .black).opacity(s.key ? 0.4 : 0.7)).padding(0.5))
                        .overlay { if !s.stop { light(w, h).clipShape(shape) } }
                        .transition(.scale(scale: 0.12, anchor: anchor).combined(with: .opacity))
                }
            }
            .frame(width: w, height: h)
            .offset(x: s.rect.minX, y: s.rect.minY - (s.flip ? 0 : Bubble.tail))
        }
        .environment(\.colorScheme, .dark)
        .ignoresSafeArea()
    }
    // Comet's colours falling on the box, strongest on the arrow that touches it
    private func light(_ w: CGFloat, _ h: CGFloat) -> some View {
        let blue = Color(red: 0.26, green: 0.52, blue: 0.96), violet = Color(red: 0.61, green: 0.45, blue: 0.80)
        return Color.clear.overlay {
            Ellipse().fill(EllipticalGradient(stops: [.init(color: blue.opacity(0.85), location: 0), .init(color: violet.opacity(0.36), location: 0.55), .init(color: violet.opacity(0), location: 1)]))
                .frame(width: 360, height: 168)
                .position(x: s.tip, y: s.flip ? h : 0)
                .phaseAnimator([1.0, 0.7]) { v, o in v.opacity(o) } animation: { _ in .easeInOut(duration: 0.8) }
        }.allowsHitTesting(false)
    }
}
