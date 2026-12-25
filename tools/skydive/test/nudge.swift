// Pretends to be Charlie: unmarked mouse movement for about a second.
import CoreGraphics
import Foundation
for i in 0..<25 {
    let at = CGEvent(source: nil)!.location
    let e = CGEvent(mouseEventSource: nil, mouseType: .mouseMoved, mouseCursorPosition: CGPoint(x: at.x + 6, y: at.y + (i % 2 == 0 ? 6 : -4)), mouseButton: .left)!
    e.setIntegerValueField(.mouseEventDeltaX, value: 6); e.setIntegerValueField(.mouseEventDeltaY, value: 5)
    e.post(tap: .cghidEventTap); usleep(40000)
}
