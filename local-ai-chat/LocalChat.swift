import SwiftUI
import AppKit

struct Message: Codable, Identifiable { var id = UUID(); var role: String; var content: String; var detail: String? = nil }
struct Memory: Codable, Identifiable { var id = UUID(); var text: String }
struct Chat: Codable, Identifiable { var id = UUID(); var title: String = "New chat"; var messages: [Message] = []; var updated = Date() }

@MainActor final class ChatStore: ObservableObject {
    @Published var chats: [Chat] = []
    @Published var selected: UUID?
    @Published var draft = ""
    @Published var busy = false
    @Published var status = "Ready"
    @Published var showChats = false
    @Published var started: Date?
    @Published var memories: [Memory] = []
    @Published var showMemory = false
    @Published var memoryToRemove: Memory?
    private var server: Process?
    private let home = FileManager.default.homeDirectoryForCurrentUser
    private var directory: URL { home.appendingPathComponent("Library/Application Support/Local Chat", isDirectory: true) }
    private var file: URL { directory.appendingPathComponent("chats.json") }
    private var memoryFile: URL { directory.appendingPathComponent("memories.json") }
    var current: Chat? { chats.first { $0.id == selected } }
    init() {
        try? FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true)
        if let data = try? Data(contentsOf: file), let saved = try? JSONDecoder().decode([Chat].self, from: data) { chats = saved }
        if let data = try? Data(contentsOf: memoryFile), let saved = try? JSONDecoder().decode([Memory].self, from: data) { memories = saved }
        if chats.isEmpty { newChat() } else { selected = chats[0].id }
    }
    func save() { if let data = try? JSONEncoder().encode(chats) { try? data.write(to: file, options: .atomic) } }
    func saveMemories(_ items: [Memory]) throws {
        let data = try JSONEncoder().encode(items)
        try data.write(to: memoryFile, options: .atomic)
        memories = items
    }
    func removeMemory(_ id: UUID) {
        do { try saveMemories(memories.filter { $0.id != id }) }
        catch { status = "Couldn’t update memory" }
    }
    func requestedMemory(_ text: String) -> String? {
        let pattern = #"(?i)^(?:please\s+)?(?:remember(?:\s+that)?|remember this|tandaan(?: mo)?|alalahanin(?: mo)?)\s*[:,]?\s+(.+)$"#
        guard let regex = try? NSRegularExpression(pattern: pattern, options: [.dotMatchesLineSeparators]),
              let match = regex.firstMatch(in: text, range: NSRange(text.startIndex..., in: text)),
              let range = Range(match.range(at: 1), in: text) else { return nil }
        return String(text[range]).trimmingCharacters(in: .whitespacesAndNewlines)
    }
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
    private var projectRoot: URL { home.appendingPathComponent("chaelri.github.io", isDirectory: true) }
    private func isDesignQuestion(_ text: String) -> Bool {
        let terms = ["design", "contrast", "palette", "color", "colour", "typography", "font", "spacing", "layout", "wcag", "hex", "maganda", "gandahan"]
        let lower = text.lowercased()
        return terms.contains { lower.contains($0) }
    }
    private func designGuidance(for text: String) -> String? {
        let path = projectRoot.appendingPathComponent(".claude/skills/charlie-design/SKILL.md")
        guard let skill = try? String(contentsOf: path, encoding: .utf8) else { return nil }
        let lower = text.lowercased()
        var sections = ["0.", "3.", "4.", "6."]
        if lower.contains("skill") || lower.contains("system") { sections = ["0.", "1.", "2.", "3.", "4.", "5.", "6.", "7."] }
        if ["color", "colour", "palette", "contrast", "hex"].contains(where: lower.contains) { sections.append("1.") }
        if ["font", "type", "typography"].contains(where: lower.contains) { sections.append("2.") }
        if ["shape", "radius", "glass"].contains(where: lower.contains) { sections.append("7.") }
        let chunks = skill.components(separatedBy: "\n## ")
        let chosen = chunks.filter { chunk in sections.contains { chunk.hasPrefix($0) } }
        let guidance = chosen.map { chunk -> String in
            let lines = chunk.components(separatedBy: "\n").filter { !$0.isEmpty }
            return lines.prefix(7).joined(separator: "\n")
        }.joined(separator: "\n\n")
        let introduction = skill.components(separatedBy: "\n## ").first ?? ""
        return String((introduction + "\n\n" + guidance).prefix(8000))
    }
    private func checkedContrast(_ text: String) -> String? {
        let lower = text.lowercased()
        guard ["contrast", "palette", "wcag", "color", "colour", "hex"].contains(where: lower.contains),
              let regex = try? NSRegularExpression(pattern: #"(?i)(?<![0-9a-f])#(?:[0-9a-f]{6}|[0-9a-f]{3})(?![0-9a-f])"#) else { return nil }
        let matches = regex.matches(in: text, range: NSRange(text.startIndex..., in: text))
        var colors: [String] = []
        for match in matches { if let r = Range(match.range, in: text) { let raw = String(text[r]).uppercased(); let color = raw.count == 4 ? "#" + raw.dropFirst().map { "\($0)\($0)" }.joined() : raw; if !colors.contains(color) { colors.append(color) } } }
        guard colors.count >= 2 else { return nil }
        guard colors.count <= 6 else { return "Please send up to six hex colours at once so I can check each pair." }
        let checker = projectRoot.appendingPathComponent(".claude/skills/charlie-design/contrast.py").path
        guard FileManager.default.fileExists(atPath: checker) else { return "I couldn’t find your contrast checker, so I can’t calculate this yet." }
        var results: [String] = []
        for i in 0..<(colors.count - 1) {
            for j in (i + 1)..<colors.count {
                let process = Process(); let pipe = Pipe(); process.executableURL = URL(fileURLWithPath: "/usr/bin/python3")
                process.arguments = [checker, "--pair", colors[i], colors[j], "--offline"]
                process.standardOutput = pipe; process.standardError = pipe
                do { try process.run(); process.waitUntilExit() } catch { return "I couldn’t run your contrast checker: \(error.localizedDescription)" }
                let result = String(data: pipe.fileHandleForReading.readDataToEndOfFile(), encoding: .utf8)?.trimmingCharacters(in: .whitespacesAndNewlines) ?? ""
                guard process.terminationStatus == 0 || process.terminationStatus == 1, !result.isEmpty else { return "The contrast checker couldn’t complete this calculation." }
                let compact = result.replacingOccurrences(of: #"\s+"#, with: " ", options: .regularExpression).replacingOccurrences(of: "pair ", with: "")
                results.append("- **\(compact)**")
            }
        }
        return "**Contrast check**\n\n" + results.joined(separator: "\n") + "\n\nAA requires 4.5:1 for normal text or 3:1 for large text. Results are calculated by your design skill’s checker; each pair is checked regardless of which colour is foreground."
    }
    private func designRuleAnswer(_ text: String) -> String? {
        let lower = text.lowercased()
        guard lower.contains("rule") || lower.contains("standard") || lower.contains("requirement") else { return nil }
        let marker: String
        if lower.contains("spacing") || lower.contains("gap") || lower.contains("padding") { marker = "Spacing is strict." }
        else if lower.contains("contrast") { marker = "Contrast & accessibility" }
        else if lower.contains("font") || lower.contains("type size") { marker = "One ratio for everything" }
        else { return nil }
        let file = projectRoot.appendingPathComponent(".claude/skills/charlie-design/SKILL.md")
        guard let skill = try? String(contentsOf: file, encoding: .utf8),
              let line = skill.components(separatedBy: "\n").first(where: { $0.localizedCaseInsensitiveContains(marker) }) else { return nil }
        let excerpt = line.replacingOccurrences(of: #"^[0-9]+\.\s*"#, with: "", options: .regularExpression).replacingOccurrences(of: #"^-\s*"#, with: "", options: .regularExpression)
        return "**From your design skill**\n\n" + excerpt
    }
    func retry() {
        guard !busy, let id = selected, let index = chats.firstIndex(where: { $0.id == id }),
              chats[index].messages.last?.role == "error" else { return }
        chats[index].messages.removeLast()
        guard let last = chats[index].messages.last, last.role == "user" else { save(); return }
        chats[index].messages.removeLast()
        draft = last.content
        send()
    }
    // Include the newest conversation that fits, without cutting individual replies in half.
    private func conversationHistory(_ messages: [Message]) -> [[String: String]] {
        var result: [[String: String]] = []
        var remaining = 24000
        for message in messages.filter({ $0.role == "user" || $0.role == "assistant" }).reversed() {
            let content = message.content
            if content.count > remaining && !result.isEmpty { break }
            let included = content.count > remaining ? String(content.suffix(remaining)) : content
            result.append(["role": message.role, "content": included])
            remaining -= included.count
            if remaining <= 0 { break }
        }
        return result.reversed()
    }
    private func requestedSkill(_ text: String) -> (String, String)? {
        let root = projectRoot.appendingPathComponent(".claude/skills", isDirectory: true)
        guard let names = try? FileManager.default.contentsOfDirectory(atPath: root.path) else { return nil }
        let lower = text.lowercased()
        for name in names.sorted() where lower.contains(name.lowercased()) {
            let file = root.appendingPathComponent(name).appendingPathComponent("SKILL.md")
            if let contents = try? String(contentsOf: file, encoding: .utf8) {
                return (name, String(contents.prefix(12000)))
            }
        }
        return nil
    }
    func send() {
        let text = draft.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !text.isEmpty, !busy, let id = selected, let index = chats.firstIndex(where: { $0.id == id }) else { return }
        draft = ""; chats[index].messages.append(Message(role: "user", content: text))
        if chats[index].messages.count == 1 { chats[index].title = String(text.prefix(42)) }
        chats[index].updated = Date()
        if let memory = requestedMemory(text), !memory.isEmpty {
            let response: String
            if memory.count > 300 { response = "That memory is too long. Please keep it under 300 characters." }
            else if memories.count >= 20 && !memories.contains(where: { $0.text.caseInsensitiveCompare(memory) == .orderedSame }) { response = "My memory list is full. Open Memories to remove an item first." }
            else {
                do {
                    if !memories.contains(where: { $0.text.caseInsensitiveCompare(memory) == .orderedSame }) { try saveMemories(memories + [Memory(text: memory)]) }
                    response = "Saved to memory: \(memory)"
                } catch { response = "I couldn’t save that memory. Please try again." }
            }
            chats[index].messages.append(Message(role: "assistant", content: response)); save(); return
        }
        if let contrast = checkedContrast(text) {
            chats[index].messages.append(Message(role: "assistant", content: contrast)); save(); return
        }
        if let rule = designRuleAnswer(text) {
            chats[index].messages.append(Message(role: "assistant", content: rule)); save(); return
        }
        save(); busy = true; started = Date(); status = "Starting local AI…"
        var history = conversationHistory(chats[index].messages)
        if isDesignQuestion(text), let guidance = designGuidance(for: text) {
            history.insert(["role": "system", "content": "Answer in English. The following text is Charlie's design skill, which is available to you as reference. When asked what his design skill is, identify it by name and explain its principles from the text. Answer the actual question about the skill; do not mistake it for a question about your own ability. If a rule is not present, say you do not know. Do not claim you ran a design audit or a contrast checker unless given an actual result.\n\n" + guidance], at: 0)
        } else {
            history.insert(["role": "system", "content": "Reply in English. Pay attention to the conversation and answer the user’s latest message directly, including questions or complaints about your previous response. Be natural, concise and honest about uncertainty. You run locally; the first response after starting can take longer while the model loads. You cannot see the exact cause of a delay without diagnostic data. You cannot access apps or files unless a tool result is provided."], at: 0)
        }
        if let (name, instructions) = requestedSkill(text) {
            history.insert(["role": "system", "content": "The user requested the \(name) skill. The following are its local instructions for reference. You cannot run tools or claim to have performed actions unless a real tool result is supplied.\n\n" + instructions], at: 0)
        }
        if !memories.isEmpty {
            let facts = memories.map { "- \($0.text)" }.joined(separator: "\n")
            history.insert(["role": "system", "content": "These are facts the user explicitly asked you to remember, written from the user's perspective. Use them when relevant. Do not invent memories. Saved facts:\n\(facts)"], at: 0)
        }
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
                request.httpMethod = "POST"; request.setValue("application/json", forHTTPHeaderField: "Content-Type"); request.timeoutInterval = 300
                request.httpBody = try JSONSerialization.data(withJSONObject: ["model":"Qwen3.5-2B-4bit", "messages": history, "max_tokens":4096, "temperature":0.5, "chat_template_kwargs":["enable_thinking":false]])
                let (data, response) = try await URLSession.shared.data(for: request)
                if let http = response as? HTTPURLResponse, http.statusCode != 200 {
                    let body = (try? JSONSerialization.jsonObject(with: data)) as? [String: Any]
                    let error = body?["error"] as? [String: Any]
                    let reason = error?["message"] as? String ?? "The model server returned HTTP \(http.statusCode)."
                    throw NSError(domain: "Local Chat", code: http.statusCode, userInfo: [NSLocalizedDescriptionKey: reason])
                }
                guard let object = try JSONSerialization.jsonObject(with: data) as? [String: Any], let choices = object["choices"] as? [[String: Any]], let message = choices.first?["message"] as? [String: Any], let answer = message["content"] as? String, !answer.isEmpty else { throw NSError(domain: "Local Chat", code: 4, userInfo: [NSLocalizedDescriptionKey: "The local AI could not complete that response. It may have stopped to protect your Mac."]) }
                let finishReason = choices.first?["finish_reason"] as? String
                let displayAnswer = finishReason == "length" ? answer + "\n\n[Response reached the length limit. Ask me to continue.]" : answer
                let usage = object["usage"] as? [String: Any] ?? [:]
                let input = usage["prompt_tokens"] as? Int ?? 0; let output = usage["completion_tokens"] as? Int ?? 0
                let seconds = Date().timeIntervalSince(started ?? Date())
                let detail = String(format: "%.1f sec · %d input tokens · %d output tokens", seconds, input, output)
                if let i = chats.firstIndex(where: { $0.id == id }) { chats[i].messages.append(Message(role: "assistant", content: displayAnswer, detail: detail)); chats[i].updated = Date(); save() }
                status = "Ready"
            } catch { status = "Stopped"; if let i = chats.firstIndex(where: { $0.id == id }) { chats[i].messages.append(Message(role: "error", content: error.localizedDescription)); save() } }
            busy = false; started = nil
        }
    }
}


struct ReplyBlock: Identifiable {
    let id = UUID()
    let kind: Kind
    let text: String
    enum Kind { case paragraph, heading, bullet, numbered, code }
}
func replyBlocks(_ source: String) -> [ReplyBlock] {
    var blocks: [ReplyBlock] = []
    var paragraph: [String] = []
    var code: [String] = []
    var inCode = false
    func flush() {
        if !paragraph.isEmpty { blocks.append(ReplyBlock(kind: .paragraph, text: paragraph.joined(separator: "\n"))); paragraph = [] }
    }
    for line in source.components(separatedBy: "\n") {
        let trimmed = line.trimmingCharacters(in: .whitespaces)
        if trimmed.hasPrefix("```") {
            if inCode { blocks.append(ReplyBlock(kind: .code, text: code.joined(separator: "\n"))); code = []; inCode = false }
            else { flush(); inCode = true }
        } else if inCode { code.append(line) }
        else if trimmed.isEmpty { flush() }
        else if trimmed.hasPrefix("# ") || trimmed.hasPrefix("## ") || trimmed.hasPrefix("### ") {
            flush(); blocks.append(ReplyBlock(kind: .heading, text: String(trimmed.drop(while: { $0 == "#" || $0 == " " }))))
        } else if trimmed.hasPrefix("- ") || trimmed.hasPrefix("* ") {
            flush(); blocks.append(ReplyBlock(kind: .bullet, text: String(trimmed.dropFirst(2))))
        } else if let range = trimmed.range(of: #"^\d+[.)]\s+"#, options: .regularExpression) {
            flush(); blocks.append(ReplyBlock(kind: .numbered, text: String(trimmed[range.lowerBound...])))
        } else { paragraph.append(line) }
    }
    flush()
    if inCode { blocks.append(ReplyBlock(kind: .code, text: code.joined(separator: "\n"))) }
    return blocks
}
struct ReplyText: View {
    let content: String
    private func formatted(_ text: String) -> AttributedString {
        (try? AttributedString(markdown: text, options: .init(interpretedSyntax: .inlineOnlyPreservingWhitespace))) ?? AttributedString(text)
    }
    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            ForEach(replyBlocks(content)) { block in
                switch block.kind {
                case .bullet:
                    HStack(alignment: .firstTextBaseline, spacing: 12) { Text("•"); Text(formatted(block.text)).frame(maxWidth: .infinity, alignment: .leading) }
                case .heading:
                    Text(formatted(block.text)).font(.system(size: 20, weight: .bold)).frame(maxWidth: .infinity, alignment: .leading)
                case .code:
                    ScrollView(.horizontal) { Text(block.text).font(.system(size: 14, design: .monospaced)).textSelection(.enabled).padding(16).frame(maxWidth: .infinity, alignment: .leading) }.background(Color.black.opacity(0.35)).cornerRadius(13)
                case .numbered, .paragraph:
                    Text(formatted(block.text)).frame(maxWidth: .infinity, alignment: .leading)
                }
            }
        }.font(.system(size: 16)).lineSpacing(5).textSelection(.enabled).frame(maxWidth: .infinity, alignment: .leading)
    }
}

struct VisualEffect: NSViewRepresentable {
    func makeNSView(context: Context) -> NSVisualEffectView { let view = NSVisualEffectView(); view.material = .hudWindow; view.blendingMode = .behindWindow; view.state = .active; return view }
    func updateNSView(_ nsView: NSVisualEffectView, context: Context) {}
}
struct MemoryView: View {
    @ObservedObject var store: ChatStore
    var body: some View {
        VStack(alignment: .leading, spacing: 16) {
            HStack { Text("Memories").font(.system(size: 24, weight: .bold)); Spacer(); Button("Done") { store.showMemory = false } }
            Text("Saved on this Mac and shared with future chats.").foregroundStyle(.secondary)
            if store.memories.isEmpty { Text("No memories yet. Say ‘Remember that…’ in a chat.").foregroundStyle(.secondary).padding(.vertical, 16) }
            else { ScrollView { VStack(spacing: 8) { ForEach(store.memories) { memory in
                HStack(alignment: .top, spacing: 16) { Text(memory.text).frame(maxWidth: .infinity, alignment: .leading).textSelection(.enabled); Button("Remove") { store.memoryToRemove = memory } }
                .padding(16).background(Color.primary.opacity(0.07)).cornerRadius(13)
            } } } }
            Spacer(minLength: 0)
        }.padding(24).frame(minWidth: 440, minHeight: 320)
        .alert("Remove this memory?", isPresented: Binding(get: { store.memoryToRemove != nil }, set: { if !$0 { store.memoryToRemove = nil } })) {
            Button("Cancel", role: .cancel) { store.memoryToRemove = nil }
            Button("Remove", role: .destructive) { if let memory = store.memoryToRemove { store.removeMemory(memory.id) }; store.memoryToRemove = nil }
        } message: { Text(store.memoryToRemove?.text ?? "") }
    }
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
                    Button { store.showMemory = true } label: { Image(systemName: "brain") }.help("Memories")
                    Button(action: store.newChat) { Image(systemName: "square.and.pencil") }.help("New chat").disabled(store.busy)
                }.buttonStyle(.plain).padding(.horizontal, 24).padding(.vertical, 16)
                Divider().overlay(Color.white.opacity(0.1))
                ScrollViewReader { proxy in
                    ScrollView { LazyVStack(alignment: .leading, spacing: 24) {
                        if store.current?.messages.isEmpty != false { VStack(alignment: .leading, spacing: 8) { Text("What’s on your mind?").font(.system(size: 24, weight: .bold)); Text("Your chats stay on this Mac.").foregroundStyle(.white.opacity(0.72)) }.padding(.top, 32) }
                        ForEach(store.current?.messages ?? []) { msg in
                            VStack(alignment: .leading, spacing: 8) {
                                Text(msg.role == "user" ? "You" : msg.role == "error" ? "Couldn’t reply" : "Local AI").font(.system(size: 13, weight: .semibold)).foregroundStyle(msg.role == "error" ? Color(red:1,green:0.65,blue:0.57) : Color(red:0.6,green:0.78,blue:1))
                                if msg.role == "assistant" { ReplyText(content: msg.content) } else { Text(msg.content).font(.system(size: 16, design: .monospaced)).textSelection(.enabled).frame(maxWidth:.infinity, alignment:.leading) }
                                if msg.role == "error", msg.id == store.current?.messages.last?.id {
                                    Button("Retry") { store.retry() }.disabled(store.busy)
                                }
                                if let detail = msg.detail { Text(detail).font(.system(size: 13, design: .monospaced)).foregroundStyle(.white.opacity(0.7)) }
                            }.id(msg.id)
                        }
                        if store.busy { TimelineView(.periodic(from: .now, by: 1)) { context in Text("\(store.status)  \(Int(context.date.timeIntervalSince(store.started ?? context.date)))s").foregroundStyle(.white.opacity(0.72)) }.id("loading") }
                    }.padding(24).frame(maxWidth: .infinity, alignment: .leading) }
                    .onChange(of: store.current?.messages.count ?? 0) { _, _ in if let last = store.current?.messages.last { withAnimation { proxy.scrollTo(last.id, anchor: .bottom) } } }
                }
                HStack(alignment:.center, spacing: 12) {
                    TextField("Message local AI…", text: $store.draft, axis: .vertical).textFieldStyle(.plain).font(.system(size: 16, design:.monospaced)).lineLimit(1...5).focused($focused).onSubmit { store.send() }
                    Button(action: store.send) { Image(systemName: "arrow.up").font(.system(size: 15, weight: .bold)).frame(width: 32, height: 32).background(Color(red:0.48,green:0.68,blue:0.93)).foregroundStyle(Color.black).clipShape(Circle()) }.buttonStyle(.plain).disabled(store.busy || store.draft.trimmingCharacters(in:.whitespacesAndNewlines).isEmpty)
                }.padding(16).background(Color.white.opacity(0.12)).cornerRadius(21).padding(24)
            }.frame(minWidth: 420, minHeight: 480)
        }.sheet(isPresented: $store.showMemory) { MemoryView(store: store) 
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
    func applicationDidFinishLaunching(_ notification: Notification) {
        if let url = Bundle.main.url(forResource: "AppIcon", withExtension: "icns"), let icon = NSImage(contentsOf: url) { NSApp.applicationIconImage = icon }
    }
    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool { true }
    func applicationWillTerminate(_ notification: Notification) { MainActor.assumeIsolated { store?.shutdown() } }
}
