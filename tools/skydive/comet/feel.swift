// What Comet feels, as a mood name for face.js. Three sources, nothing extra is asked of any model:
// what Charlie just said (at once, on this Mac), the FEEL: word the agent ends its answer with, and how the job went.
import SwiftUI
import AppKit

enum Feel {
    // the words an agent may use; Charlie only ever sees the face
    static let words = "happy, excited, proud, love, shy, playful, laugh, curious, surprised, worried, sorry, sad, calm"
    static let ask = "End with one more last line, `FEEL: word`, for the face you make while Charlie reads it. Pick what truly fits what you say, from: \(words). Charlie never sees that line."
    private static let face = ["happy": "happy", "excited": "joy", "joy": "joy", "proud": "proud", "love": "love", "shy": "shy", "playful": "playful", "laugh": "laugh", "curious": "curious", "surprised": "surprised", "worried": "worried", "sorry": "sorry", "sad": "sad", "calm": "grin"]

    // Takes the line out of an answer, wherever the agent put it.
    static func take(_ a: String) -> (text: String, mood: String?) {
        guard let r = a.range(of: #"\s*[*`_(]*\bFEEL:[\s*`_]*[A-Za-z]+[*`_.)]*[ \t]*"#, options: .regularExpression) else { return (a, nil) }
        let w = a[r].components(separatedBy: "FEEL:").last?.trimmingCharacters(in: CharacterSet.letters.inverted).lowercased() ?? ""
        return ((String(a[..<r.lowerBound]) + "\n" + String(a[r.upperBound...])).trimmingCharacters(in: .whitespacesAndNewlines), face[w])
    }
    // No word came with it (his own quick answers): read it off the text.
    static func of(_ answer: String) -> String {
        func m(_ p: String) -> Bool { answer.range(of: p, options: [.regularExpression, .caseInsensitive]) != nil }
        if m(#"\b(sorry|could ?n[o']t|can'?t|failed|did not (work|finish)|problem|went wrong|something is off)\b"#) { return "sorry" }
        if m(#"\?\W*$"#) { return "curious" }
        if m(#"^\W*(done|fixed|sent|saved|finished|pushed|all set|created|added|learned)\b"#) { return "proud" }
        return "grin"
    }
    // The face he makes the moment Charlie says it. Only for things said to him, and only when that is mostly what was said.
    static func hearing(_ said: String) -> String? {
        let n = said.split(whereSeparator: \.isWhitespace).count
        func m(_ p: String) -> Bool { said.range(of: p, options: [.regularExpression, .caseInsensitive]) != nil }
        guard n <= 12 else { return nil }
        if m(#"\b(i )?(love|luv) (you|u)\b|\blabyu\b|\bmahal kita\b"#) { return "love" }
        if m(#"\bgood ?night\b"#) { return "sleepy" }
        guard n <= 7 else { return nil }
        if m(#"\b(ha){2,}h?\b|\blol\b|\bnakakatawa\b|\bthat'?s funny\b"#) { return "laugh" }
        if m(#"\b(you'?re|you are|so|ang|ka)\b.{0,12}\b(cute|adorable|pogi|handsome|sweet)\b"#) { return "shy" }
        if m(#"\b(mali|wrong|bobo|stupid|useless|bad (job|comet)|hindi (yan|ganyan|yun|ito)|that'?s not (it|right|what))\b"#) { return "sorry" }
        if m(#"\b(good (job|work|boy)|well done|great job|nice (one|work|job)|(ang )?galing( mo)?|husay|amazing|awesome|perfect|you did it)\b"#) { return "joy" }
        if m(#"\b(thanks|thank (you|u)|salamat|ty)\b"#) { return "happy" }
        if m(#"^\W*(hi+|hello|hey|good (morning|afternoon|evening)|kumusta|kamusta|what'?s up|musta)\b"#) { return "hello" }
        if m(#"\b(i'?m|i am|ako|feeling)\b.{0,10}\b(sad|tired|stressed|sick|upset|exhausted)\b|\b(pagod|malungkot|stressed|may sakit)\b.{0,6}\bako\b"#) { return "worried" }
        return nil
    }
}

// Bold inside bold ("**I'm **listening** now.**") turns inside out on every screen: the key word is the only part left plain.
// Only the innermost one was meant. Lines without that, and `code`, are left alone.
enum Bold {
    static func tidy(_ t: String) -> String { t.contains("**") ? t.components(separatedBy: "\n").map(line).joined(separator: "\n") : t }
    private static func line(_ l: String) -> String {
        let c = Array(l), side = { (x: Character?) -> Int in x.map { $0.isWhitespace ? 0 : $0.isPunctuation || $0.isSymbol ? 1 : 2 } ?? 0 }
        var open: [(at: Int, inner: Bool)] = [], keep = Set<Int>(), all = Set<Int>(), nested = false, code = false, i = 0
        while i < c.count {
            if c[i] == "`" { code.toggle() }
            guard !code, c[i] == "*", i + 1 < c.count, c[i + 1] == "*" else { i += 1; continue }
            let p = side(i > 0 ? c[i - 1] : nil), n = side(i + 2 < c.count ? c[i + 2] : nil)
            let opens = n == 2 || n == 1 && p < 2, closes = p == 2 || p == 1 && n < 2
            if closes, let o = open.last {
                open.removeLast()
                if !o.inner { keep.formUnion([o.at, i]) }
                if !open.isEmpty { open[open.count - 1].inner = true }
                all.insert(i)
            } else if opens {
                if !open.isEmpty { nested = true }
                open.append((i, false)); all.insert(i)
            }
            i += 2
        }
        guard nested else { return l }
        let drop = all.subtracting(keep)
        return String(c.indices.filter { !drop.contains($0) && !drop.contains($0 - 1) }.map { c[$0] })
    }
}

extension App {
    // tell: the phone and the watch make the same face. Not for a hand on this Mac's screen: that is between the two of them.
    func feel(_ mood: String?, _ secs: Double = 3, tell: Bool = true) {
        guard let mood else { return }
        js("feel('\(mood)',\(secs))")
        withAnimation(.easeInOut(duration: 0.4)) { glass.mood = mood }
        if tell { live.set("feel", ["m": mood, "s": secs, "at": (Date().timeIntervalSince1970 * 1000).rounded()] as [String: Any]) }
    }
    // Stroked with the pointer, back and forth: he likes it, and after a while he loves it.
    func stroke(_ m: NSPoint, over: Bool, now: Date) {
        guard over, !dragging, !robot, NSEvent.pressedMouseButtons == 0, now.timeIntervalSince(petAt) < 0.7 else {
            if over { petX = m.x; petAt = now }
            petWay = 0; petTurns = 0; petDir = 0; if now.timeIntervalSince(petAt) > 3 { petted = 0 }
            return
        }
        let dx = m.x - petX; guard abs(dx) > 2 else { return }
        petX = m.x; petAt = now; petWay += abs(dx)
        let d: CGFloat = dx > 0 ? 1 : -1; if d != petDir { petDir = d; petTurns += 1 }
        guard petTurns >= 4, petWay > 130 else { return }
        petTurns = 2; petWay = 40; petted += 1
        feel(petted > 5 ? "love" : "pet", 2.4, tell: false)
    }
    // "Show me your emotions": all of them, one after the other.
    func showMoods() {
        let all = [("hello", "Hello"), ("happy", "Happy"), ("joy", "Excited"), ("proud", "Proud"), ("love", "In love"), ("shy", "Shy"), ("playful", "Playful"), ("laugh", "Laughing"), ("curious", "Curious"), ("surprised", "Surprised"), ("worried", "Worried"), ("sorry", "Sorry"), ("sad", "Sad"), ("dizzy", "Dizzy"), ("sleepy", "Sleepy")]
        begun += 1; let me = begun
        for (i, (mood, name)) in all.enumerated() {
            DispatchQueue.main.asyncAfter(deadline: .now() + Double(i) * 2) { [weak self] in
                guard let self, self.begun == me, !self.busy, !self.typing, i == 0 || self.hideAt != nil else { return }   // closed or asked something else: enough
                self.show("stay"); self.caption("", name); self.hideAt = Date().addingTimeInterval(2.6); self.feel(mood, 2)
            }
        }
    }
}
