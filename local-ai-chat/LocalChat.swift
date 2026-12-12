import SwiftUI
import AppKit

struct Message: Codable, Identifiable { var id = UUID(); var role: String; var content: String; var detail: String? = nil }
struct Chat: Codable, Identifiable { var id = UUID(); var title: String = "New chat"; var messages: [Message] = []; var updated = Date() }

@MainActor final class ChatStore: ObservableObject {
    @Published var chats: [Chat] = []
    @Published var selected: UUID?
    @Published var draft = ""
    @Published var busy = false
    @Published var status = "Ready"
    @Published var showChats = false
    @Published var started: Date?
    private var server: Process?
    private let home = FileManager.default.homeDirectoryForCurrentUser
    private var directory: URL { home.appendingPathComponent("Library/Application Support/Local Chat", isDirectory: true) }
    private var file: URL { directory.appendingPathComponent("chats.json") }
    var current: Chat? { chats.first { $0.id == selected } }
    init() {
        try? FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true)
        if let data = try? Data(contentsOf: file), let saved = try? JSONDecoder().decode([Chat].self, from: data) { chats = saved }
        if chats.isEmpty { newChat() } else { selected = chats[0].id }
    }
    func save() { if let data = try? JSONEncoder().encode(chats) { try? data.write(to: file, options: .atomic) } }
    func newChat() { let chat = Chat(); chats.insert(chat, at: 0); selected = chat.id; draft = ""; showChats = false; save() }
    func select(_ id: UUID) { selected = id; showChats = false }
    func shutdown() { if let process = server, process.isRunning { process.terminate() }; server = nil }
    private func launch() throws {
        if let server = server, server.isRunning { return }
        guard let script = Bundle.main.path(forResource: "start-model", ofType: "sh") else { throw NSError(domain: "Local Chat", code: 1, userInfo: [NSLocalizedDescriptionKey: "The local AI launcher is missing."]) }
        guard FileManager.default.isExecutableFile(atPath: script) else { throw NSError(domain: "Local Chat", code: 1, userInfo: [NSLocalizedDescriptionKey: "The local AI launcher is missing."]) }
        let process = Process(); process.executableURL = URL(fileURLWithPath: "/bin/bash"); process.arguments = [script]
        process.standardOutput = FileHandle.nullDevice; process.standardError = FileHandle.nullDevice
        try process.run(); server = process
    }
    func send() {
        let text = draft.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !text.isEmpty, !busy, let id = selected, let index = chats.firstIndex(where: { $0.id == id }) else { return }
        draft = ""; chats[index].messages.append(Message(role: "user", content: text))
        if chats[index].messages.count == 1 { chats[index].title = String(text.prefix(42)) }
        chats[index].updated = Date(); save(); busy = true; started = Date(); status = "Starting local AI…"
        let history = Array(chats[index].messages.filter { $0.role == "user" || $0.role == "assistant" }.suffix(12)).map { ["role": $0.role, "content": $0.content] }
        Task {
            do {
                try launch()
                var ready = false
                for _ in 0..<50 {
                    if server?.isRunning != true { throw NSError(domain: "Local Chat", code: 2, userInfo: [NSLocalizedDescriptionKey: "Local AI stopped to protect your Mac. Try again when more memory is available."]) }
                    if let (_, response) = try? await URLSession.shared.data(from: URL(string:"http://127.0.0.1:18080/v1/models")!), (response as? HTTPURLResponse)?.statusCode == 200 { ready = true; break }
                    try await Task.sleep(nanoseconds: 300_000_000)
                }
                guard ready else { throw NSError(domain: "Local Chat", code: 3, userInfo: [NSLocalizedDescriptionKey: "Local AI took too long to start."]) }
                status = "Thinking…"
                var request = URLRequest(url: URL(string:"http://127.0.0.1:18080/v1/chat/completions")!)
                request.httpMethod = "POST"; request.setValue("application/json", forHTTPHeaderField: "Content-Type"); request.timeoutInterval = 120
                request.httpBody = try JSONSerialization.data(withJSONObject: ["model":"Qwen3.5-0.8B-MLX-4bit", "messages": history, "max_tokens":512, "temperature":0.5, "chat_template_kwargs":["enable_thinking":false]])
                let (data, response) = try await URLSession.shared.data(for: request)
                guard (response as? HTTPURLResponse)?.statusCode == 200, let object = try JSONSerialization.jsonObject(with: data) as? [String: Any], let choices = object["choices"] as? [[String: Any]], let message = choices.first?["message"] as? [String: Any], let answer = message["content"] as? String, !answer.isEmpty else { throw NSError(domain: "Local Chat", code: 4, userInfo: [NSLocalizedDescriptionKey: "The local AI could not complete that response. It may have stopped to protect your Mac."]) }
                let usage = object["usage"] as? [String: Any] ?? [:]
                let input = usage["prompt_tokens"] as? Int ?? 0; let output = usage["completion_tokens"] as? Int ?? 0
                let seconds = Date().timeIntervalSince(started ?? Date())
                let detail = String(format: "%.1f sec · %d input tokens · %d output tokens", seconds, input, output)
                if let i = chats.firstIndex(where: { $0.id == id }) { chats[i].messages.append(Message(role: "assistant", content: answer, detail: detail)); chats[i].updated = Date(); save() }
                status = "Ready"
            } catch { status = "Stopped"; if let i = chats.firstIndex(where: { $0.id == id }) { chats[i].messages.append(Message(role: "error", content: error.localizedDescription)); save() } }
            busy = false; started = nil
        }
    }
}

struct VisualEffect: NSViewRepresentable {
    func makeNSView(context: Context) -> NSVisualEffectView { let view = NSVisualEffectView(); view.material = .hudWindow; view.blendingMode = .behindWindow; view.state = .active; return view }
    func updateNSView(_ nsView: NSVisualEffectView, context: Context) {}
}
struct ContentView: View {
    @ObservedObject var store: ChatStore
    @FocusState private var focused: Bool
    var body: some View {
        HStack(spacing: 0) {
            if store.showChats {
                VStack(alignment: .leading, spacing: 16) {
                    HStack { Text("Chats").font(.system(size: 20, weight: .bold)); Spacer(); Button(action: store.newChat) { Image(systemName: "plus") }.help("New chat") }
                    ScrollView { VStack(alignment: .leading, spacing: 8) { ForEach(store.chats.sorted { $0.updated > $1.updated }) { chat in
                        Button { store.select(chat.id) } label: { Text(chat.title).lineLimit(2).frame(maxWidth: .infinity, alignment: .leading).padding(8).background(chat.id == store.selected ? Color.white.opacity(0.14) : .clear).cornerRadius(8) }.buttonStyle(.plain)
                    } } }
                    Spacer(minLength: 0)
                }.padding(16).frame(width: 200).background(Color.black.opacity(0.24))
            }
            VStack(spacing: 0) {
                HStack(spacing: 12) {
                    Button { withAnimation(.easeInOut(duration: 0.18)) { store.showChats.toggle() } } label: { Image(systemName: "sidebar.left") }.help("Chats")
                    Text(store.current?.title ?? "New chat").font(.system(size: 20, weight: .bold)).lineLimit(1)
                    Text("Local AI").foregroundStyle(Color(red: 0.51, green: 0.73, blue: 1)).font(.system(size: 14, weight: .medium, design: .monospaced))
                    Spacer(minLength: 4)
                    Text(store.status).font(.system(size: 13)).foregroundStyle(.white.opacity(0.75))
                    Button(action: store.newChat) { Image(systemName: "square.and.pencil") }.help("New chat").disabled(store.busy)
                }.buttonStyle(.plain).padding(.horizontal, 24).padding(.vertical, 16)
                Divider().overlay(Color.white.opacity(0.1))
                ScrollViewReader { proxy in
                    ScrollView { LazyVStack(alignment: .leading, spacing: 24) {
                        if store.current?.messages.isEmpty != false { VStack(alignment: .leading, spacing: 8) { Text("What’s on your mind?").font(.system(size: 24, weight: .bold)); Text("Your chats stay on this Mac.").foregroundStyle(.white.opacity(0.72)) }.padding(.top, 32) }
                        ForEach(store.current?.messages ?? []) { msg in
                            VStack(alignment: .leading, spacing: 8) {
                                Text(msg.role == "user" ? "You" : msg.role == "error" ? "Couldn’t reply" : "Local AI").font(.system(size: 13, weight: .semibold)).foregroundStyle(msg.role == "error" ? Color(red:1,green:0.65,blue:0.57) : Color(red:0.6,green:0.78,blue:1))
                                Text(msg.content).font(.system(size: 16, design: .monospaced)).textSelection(.enabled).frame(maxWidth:.infinity, alignment:.leading)
                                if let detail = msg.detail { Text(detail).font(.system(size: 13, design: .monospaced)).foregroundStyle(.white.opacity(0.7)) }
                            }.id(msg.id)
                        }
                        if store.busy { TimelineView(.periodic(from: .now, by: 1)) { context in Text("\(store.status)  \(Int(context.date.timeIntervalSince(store.started ?? context.date)))s").foregroundStyle(.white.opacity(0.72)) }.id("loading") }
                    }.padding(24).frame(maxWidth: .infinity, alignment: .leading) }
                    .onChange(of: store.current?.messages.count ?? 0) { _, _ in if let last = store.current?.messages.last { withAnimation { proxy.scrollTo(last.id, anchor: .bottom) } } }
                }
                HStack(alignment:.bottom, spacing: 12) {
                    TextField("Message local AI…", text: $store.draft, axis: .vertical).textFieldStyle(.plain).font(.system(size: 16, design:.monospaced)).lineLimit(1...5).focused($focused).onSubmit { store.send() }
                    Button(action: store.send) { Image(systemName: "arrow.up").font(.system(size: 15, weight: .bold)).frame(width: 32, height: 32).background(Color(red:0.48,green:0.68,blue:0.93)).foregroundStyle(Color.black).clipShape(Circle()) }.buttonStyle(.plain).disabled(store.busy || store.draft.trimmingCharacters(in:.whitespacesAndNewlines).isEmpty)
                }.padding(16).background(Color.white.opacity(0.12)).cornerRadius(21).padding(24)
            }.frame(minWidth: 420, minHeight: 480)
        }.foregroundStyle(.white).background(VisualEffect().overlay(Color(red:0.025, green:0.04, blue:0.06).opacity(0.78))).frame(minWidth: 460, minHeight: 480)
    }
}
@main struct LocalChatApp: App {
    @NSApplicationDelegateAdaptor(AppDelegate.self) var delegate
    @StateObject var store = ChatStore()
    var body: some Scene { WindowGroup("Local Chat") { ContentView(store: store).onAppear { delegate.store = store } }.defaultSize(width: 760, height: 680) }
}
final class AppDelegate: NSObject, NSApplicationDelegate {
    weak var store: ChatStore?
    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool { true }
    func applicationWillTerminate(_ notification: Notification) { MainActor.assumeIsolated { store?.shutdown() } }
}
