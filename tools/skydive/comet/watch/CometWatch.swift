// Comet on the wrist: speak, the Mac does it, read the answer. Same sealed relay as the phone's Comet.
// Pairing is the Island link (…#c=…&k=…), given as pair.txt inside the app at build time; never in the repo.
// Without it the app runs as a demo.
import SwiftUI
import CryptoKit

@MainActor final class Comet: ObservableObject {
    @Published var asked = ""
    @Published var answer = ""
    @Published var status = ""
    @Published var busy = false
    private let db = "https://island-remote-5e1662-default-rtdb.asia-southeast1.firebasedatabase.app"
    private var channel = "", key: SymmetricKey?, cid = "", poll: Task<Void, Never>?

    var paired: Bool { key != nil }

    init() {
        guard let file = Bundle.main.url(forResource: "pair", withExtension: "txt"),
              let link = try? String(contentsOf: file, encoding: .utf8),
              let hash = URLComponents(string: link.trimmingCharacters(in: .whitespacesAndNewlines))?.fragment else { return }
        var parts: [String: String] = [:]
        for p in hash.split(separator: "&") { let kv = p.split(separator: "=", maxSplits: 1); if kv.count == 2 { parts[String(kv[0])] = String(kv[1]) } }
        var k = (parts["k"] ?? "").replacingOccurrences(of: "-", with: "+").replacingOccurrences(of: "_", with: "/")
        while k.count % 4 != 0 { k += "=" }
        guard let c = parts["c"], let data = Data(base64Encoded: k), data.count == 32 else { return }
        channel = c; key = SymmetricKey(data: data)
    }

    func ask(_ text: String) {
        let q = text.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !q.isEmpty else { return }
        poll?.cancel(); asked = q; answer = ""; busy = true; status = "Sending…"; cid = UUID().uuidString
        poll = Task { paired ? await relay(q) : await demo() }
    }

    func stop() {
        poll?.cancel(); busy = false; status = ""
        if paired { Task { await send(["do": "stop"]) } }
    }

    private func demo() async {
        for s in ["Comet is thinking…", "Looking at your screen…"] {
            status = s
            try? await Task.sleep(for: .seconds(2))
            if Task.isCancelled { return }
        }
        busy = false; status = ""; answer = "Demo only: the watch is not paired with your Mac yet."
    }

    private func relay(_ q: String) async {
        guard await send(["do": "ask", "text": q]) else { busy = false; status = "Can't reach your Mac."; return }
        let end = Date().addingTimeInterval(600)
        while !Task.isCancelled, Date() < end {
            try? await Task.sleep(for: .seconds(2))
            guard let d = await read(), d["seen"] as? String == cid else { continue }
            if d["busy"] as? Bool == true {
                let steps = d["steps"] as? [[String: String]]
                status = d["now"] as? String ?? steps?.last?["t"] ?? "Working…"
            } else if let a = d["answer"] as? String {
                answer = a.replacingOccurrences(of: "**", with: "").replacingOccurrences(of: "`", with: "")
                busy = false; status = ""
                return
            }
        }
        if !Task.isCancelled { busy = false; status = "No answer from your Mac." }
    }

    @discardableResult private func send(_ more: [String: Any]) async -> Bool {
        var o = more; o["t"] = "comet"; o["cid"] = cid; o["at"] = Date().timeIntervalSince1970 * 1000
        guard let key, let plain = try? JSONSerialization.data(withJSONObject: o), let box = try? AES.GCM.seal(plain, using: key),
              let url = URL(string: "\(db)/ch/\(channel)/p.json") else { return false }
        var r = URLRequest(url: url); r.httpMethod = "POST"
        r.httpBody = try? JSONSerialization.data(withJSONObject: ["iv": Data(box.nonce).base64EncodedString(), "ct": (box.ciphertext + box.tag).base64EncodedString()])
        guard let (_, resp) = try? await URLSession.shared.data(for: r) else { return false }
        return (resp as? HTTPURLResponse)?.statusCode == 200
    }

    private func read() async -> [String: Any]? {
        guard let key, let url = URL(string: "\(db)/ch/\(channel)/m/comet.json"),
              let (data, _) = try? await URLSession.shared.data(from: url),
              let s = (try? JSONSerialization.jsonObject(with: data)) as? [String: String],
              let iv = s["iv"].flatMap({ Data(base64Encoded: $0) }), let ct = s["ct"].flatMap({ Data(base64Encoded: $0) }),
              let box = try? AES.GCM.SealedBox(combined: iv + ct), let plain = try? AES.GCM.open(box, using: key) else { return nil }
        return (try? JSONSerialization.jsonObject(with: plain)) as? [String: Any]
    }
}

struct Ghost: View {
    var body: some View {
        ZStack {
            UnevenRoundedRectangle(topLeadingRadius: 28, bottomLeadingRadius: 8, bottomTrailingRadius: 8, topTrailingRadius: 28)
                .fill(AngularGradient(colors: [Color(red: 0.26, green: 0.52, blue: 0.96), Color(red: 0.92, green: 0.26, blue: 0.21), Color(red: 0.98, green: 0.74, blue: 0.02), Color(red: 0.20, green: 0.66, blue: 0.33), Color(red: 0.26, green: 0.52, blue: 0.96)], center: .center))
            HStack(spacing: 10) { ForEach(0..<2, id: \.self) { _ in Ellipse().fill(Color(red: 0.05, green: 0.08, blue: 0.19)).frame(width: 7, height: 10) } }
        }
        .frame(width: 56, height: 60)
        .accessibilityHidden(true)
    }
}

struct Home: View {
    @StateObject private var comet = Comet()
    var body: some View {
        ScrollView {
            VStack(spacing: 8) {
                Ghost()
                if !comet.asked.isEmpty { Text(comet.asked).font(.footnote).foregroundStyle(.secondary).multilineTextAlignment(.center) }
                if comet.busy {
                    HStack(spacing: 8) { ProgressView().fixedSize(); Text(comet.status).font(.footnote) }
                    Button("Stop", role: .destructive) { comet.stop() }
                } else {
                    if !comet.status.isEmpty { Text(comet.status).font(.footnote) }
                    if !comet.answer.isEmpty { Text(comet.answer).font(.body).frame(maxWidth: .infinity, alignment: .leading) }
                    TextFieldLink(prompt: Text("Ask Comet")) { Label("Ask Comet", systemImage: "mic.fill") } onSubmit: { comet.ask($0) }
                        .buttonStyle(.borderedProminent)
                }
            }
            .padding(.horizontal, 8)
        }
    }
}

@main struct CometWatch: App {
    var body: some Scene { WindowGroup { Home() } }
}
