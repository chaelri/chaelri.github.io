// Heads-ups Comet gives without being asked: a meeting on Charlie's calendar that starts soon. Reads the Mac's own Calendar (his Google one is in it), changes nothing.
import AppKit
import EventKit
import IOKit.ps

private let store = EKEventStore()
private var sentBat = ""
private var calOK = false, calAsked = false, calLooked = Date.distantPast

extension App {
    // Called once a second; looks every half minute, and only speaks when he is not busy with Comet or talking.
    func headsUp() {
        macBattery()
        if !calAsked {
            calAsked = true
            store.requestFullAccessToEvents { ok, e in DispatchQueue.main.async { calOK = ok; note("calendar access: \(ok ? "allowed" : "not allowed"), status \(EKEventStore.authorizationStatus(for: .event).rawValue) \(e?.localizedDescription ?? "")") } }
        }
        guard calOK, Date().timeIntervalSince(calLooked) > 30, !paused, !awayPaused, !busy, !typing, hideAt == nil, !isSpeaking, state != "listen", phoneSince == nil else { return }
        calLooked = Date()
        let now = Date(), mine = store.calendars(for: .event).filter { $0.type != .birthday && $0.type != .subscription && !$0.title.localizedCaseInsensitiveContains("holiday") }
        guard !mine.isEmpty else { return }
        var told = (prefs.dictionary(forKey: "headsUp") as? [String: Double] ?? [:]).filter { $0.value > now.timeIntervalSince1970 - 86400 }
        let soon = store.events(matching: store.predicateForEvents(withStart: now, end: now.addingTimeInterval(600), calendars: mine))
            .filter { !$0.isAllDay && $0.startDate > now && $0.status != .canceled }.sorted { $0.startDate < $1.startDate }
        for e in soon {
            let key = "\(e.eventIdentifier ?? e.title ?? "")@\(Int(e.startDate.timeIntervalSince1970))"
            guard told[key] == nil else { continue }
            told[key] = e.startDate.timeIntervalSince1970; prefs.set(told, forKey: "headsUp")
            let f = DateFormatter(); f.dateFormat = "h:mm a"
            let mins = max(1, Int((e.startDate.timeIntervalSince(now) / 60).rounded()))
            let t = "**\(e.title ?? "Something")** starts in \(mins) min, at \(f.string(from: e.startDate))."
            note("calendar heads-up")
            show("say"); caption("Comet", t); feel("curious", 5); live.answer(t, brief: true, log: true)
            hideAt = now.addingTimeInterval(15)
            if aloud { speak(plain(t)) }
            return
        }
    }
    // The Mac's battery for the watch, real %. Sent only when it changes.
    private func macBattery() {
        let blob = IOPSCopyPowerSourcesInfo().takeRetainedValue()
        guard let s = (IOPSCopyPowerSourcesList(blob).takeRetainedValue() as [CFTypeRef]).first,
              let i = IOPSGetPowerSourceDescription(blob, s)?.takeUnretainedValue() as? [String: Any], let pct = i[kIOPSCurrentCapacityKey] as? Int else { return }
        let on = i[kIOPSPowerSourceStateKey] as? String == kIOPSACPowerValue
        let now = "\(pct) \(on)"
        guard now != sentBat else { return }
        sentBat = now
        live.set("bat", ["p": pct, "c": on, "low": 20] as [String: Any])
    }
    // Something he said was not for Comet: a quick look to the side shows it was heard and let go.
    func glance() { feel(Bool.random() ? "left" : "right", 0.9, tell: false) }
}
