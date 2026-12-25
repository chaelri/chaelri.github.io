// The bubble itself: the island's dark liquid glass, drawn by macOS behind the words.
import SwiftUI

final class GlassState: ObservableObject {
    @Published var rect = CGRect.zero
    @Published var on = false
    @Published var stop = false
    @Published var key = false   // macOS draws the glass lighter while Charlie is in another app
}
struct Glass: View {
    @ObservedObject var s: GlassState
    var body: some View {
        let shape = UnevenRoundedRectangle(topLeadingRadius: 26, bottomLeadingRadius: 6, bottomTrailingRadius: 26, topTrailingRadius: 26, style: .continuous)
        ZStack(alignment: .topLeading) {
            Color.clear
            if s.on, s.rect.width > 1 {
                Color.clear
                    .glassEffect(.regular.tint(s.stop ? Color(red: 0.32, green: 0.05, blue: 0.04).opacity(0.85) : .black.opacity(0.72)), in: shape)
                    // glass alone turns grey over a bright page; this keeps the words on black
                    .overlay(shape.fill((s.stop ? Color(red: 0.25, green: 0.02, blue: 0.02) : .black).opacity(s.key ? 0.4 : 0.7)).padding(0.5))
                    .frame(width: s.rect.width, height: s.rect.height)
                    .offset(x: s.rect.minX, y: s.rect.minY)
                    .transition(.opacity.combined(with: .scale(scale: 0.97, anchor: .bottomLeading)))
            }
        }
        .environment(\.colorScheme, .dark)
        .ignoresSafeArea()
    }
}
