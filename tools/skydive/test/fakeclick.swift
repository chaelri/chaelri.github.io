// Software pressing "Allow" on the money popup, without Skydive's mark. It must be ignored.
import AppKit
let s = NSScreen.main!.frame, p = CGPoint(x: s.midX - 220 + 282, y: s.height - (s.midY + 40 + 42))
for t in [CGEventType.mouseMoved, .leftMouseDown, .leftMouseUp] { CGEvent(mouseEventSource: nil, mouseType: t, mouseCursorPosition: p, mouseButton: .left)?.post(tap: .cghidEventTap); usleep(80000) }
