// The bubble itself: clear liquid glass, drawn by macOS behind the words.
import SwiftUI

final class GlassState: ObservableObject {
    @Published var rect = CGRect.zero
    @Published var on = false
    @Published var stop = false
    @Published var flip = false
    @Published var tip: CGFloat = 0     // where the arrow points, from the box's left edge
    @Published var mood: String?        // what he feels colours the light on the box
    @Published var left: CGFloat = -1   // time left before the box closes, drawn along its rim
}
// The box and its arrow to Comet are one shape, so glass, light and growing all treat them as one piece.
// The outline starts at the arrow's tip, so the countdown on the rim drains back toward Comet.
struct Bubble: Shape {
    static let tail: CGFloat = 11
    var x: CGFloat      // the arrow tip, from the box's left edge
    var flip: Bool      // Comet is below: the arrow points down
    var animatableData: CGFloat { get { x } set { x = newValue } }
    func path(in rect: CGRect) -> Path {
        let w = rect.width, t = Bubble.tail, b = rect.height, h = max(0, b - t)
        let r = max(0, min(39, h / 2, w / 2)), k = r * 0.36
        let m = w > 2 * r + 40 ? min(max(x, r + 20), w - r - 20) : w / 2
        func P(_ px: CGFloat, _ py: CGFloat) -> CGPoint { CGPoint(x: rect.minX + px, y: rect.minY + py) }
        var p = Path()
        p.move(to: P(m, 0))
        p.addCurve(to: P(m + 20, t), control1: P(m + 6, 0), control2: P(m + 10, t))
        p.addLine(to: P(w - r, t))
        p.addCurve(to: P(w, t + r), control1: P(w - k, t), control2: P(w, t + k))
        p.addLine(to: P(w, b - r))
        p.addCurve(to: P(w - r, b), control1: P(w, b - k), control2: P(w - k, b))
        p.addLine(to: P(r, b))
        p.addCurve(to: P(0, b - r), control1: P(k, b), control2: P(0, b - k))
        p.addLine(to: P(0, t + r))
        p.addCurve(to: P(r, t), control1: P(0, t + k), control2: P(k, t))
        p.addLine(to: P(m - 20, t))
        p.addCurve(to: P(m, 0), control1: P(m - 10, t), control2: P(m - 6, 0))
        p.closeSubpath()
        return flip ? p.applying(CGAffineTransform(a: 1, b: 0, c: 0, d: -1, tx: 0, ty: 2 * rect.midY)) : p
    }
}
struct Glass: View {
    @ObservedObject var s: GlassState
    var body: some View {
        let shape = Bubble(x: s.tip, flip: s.flip), w = s.rect.width, h = s.rect.height + Bubble.tail
        let anchor = UnitPoint(x: w > 1 ? s.tip / w : 0.5, y: s.flip ? 1 : 0)
        let small = s.rect.height < 90      // a one-line box has no room for clear edges: darker all over
        ZStack(alignment: .topLeading) {
            Color.clear
            ZStack {
                if s.on, w > 1 {
                    Color.clear
                        .glassEffect(.clear.tint(s.stop ? Color(red: 0.32, green: 0.05, blue: 0.04).opacity(0.8) : .black.opacity(small ? 0.74 : 0.3)), in: shape)
                        .overlay { pad(small).clipShape(shape) }
                        .overlay { if !s.stop { light(h).clipShape(shape) } }
                        // always there, so it stretches with the box even when the countdown starts in that same moment
                        .overlay { shape.trim(from: 0, to: max(0, s.left)).stroke(Color(red: 0.98, green: 0.74, blue: 0.02), style: StrokeStyle(lineWidth: 2.5, lineCap: .round)).opacity(s.left > 0 ? 1 : 0) }
                        // grows out of the arrow's tip, and is sucked back into it
                        .transition(.asymmetric(insertion: .scale(scale: 0.12, anchor: anchor).combined(with: .opacity), removal: .scale(scale: 0.05, anchor: anchor).combined(with: .opacity)))
                }
            }
            .frame(width: w, height: h)
            .offset(x: s.rect.minX, y: s.rect.minY - (s.flip ? 0 : Bubble.tail))
        }
        .environment(\.colorScheme, .dark)
        .ignoresSafeArea()
    }
    // the edges stay clear; only the middle is darkened, so the words stay easy to read
    private func pad(_ small: Bool) -> some View {
        let i: CGFloat = small ? 6 : 12
        return RoundedRectangle(cornerRadius: 24, style: .continuous)
            .fill(s.stop ? Color(red: 0.25, green: 0.02, blue: 0.02).opacity(0.7) : .black.opacity(0.62))
            .padding(EdgeInsets(top: i + (s.flip ? 0 : Bubble.tail), leading: i, bottom: i + (s.flip ? Bubble.tail : 0), trailing: i))
            .blur(radius: small ? 5 : 9)
            .allowsHitTesting(false)
    }
    // Comet's colours falling on the box, strongest on the arrow that touches it; his mood changes them
    private func light(_ h: CGFloat) -> some View {
        let gold = Color(red: 0.98, green: 0.74, blue: 0.02), orange = Color(red: 1, green: 0.42, blue: 0.24), pink = Color(red: 1, green: 0.36, blue: 0.60)
        let felt: Color? = ["proud": gold, "joy": gold, "excited": gold, "worried": orange, "sorry": orange, "love": pink, "shy": pink][s.mood ?? ""]
        let near = felt ?? Color(red: 0.26, green: 0.52, blue: 0.96), far = felt ?? Color(red: 0.61, green: 0.45, blue: 0.80)
        return Color.clear.overlay {
            Ellipse().fill(EllipticalGradient(stops: [.init(color: near.opacity(0.85), location: 0), .init(color: far.opacity(0.36), location: 0.55), .init(color: far.opacity(0), location: 1)]))
                .frame(width: 360, height: 168)
                .position(x: s.tip, y: s.flip ? h : 0)
                .phaseAnimator([1.0, 0.7]) { v, o in v.opacity(o) } animation: { _ in .easeInOut(duration: 0.8) }
        }.allowsHitTesting(false)
    }
}
