// Windows, panels and buttons.

import SwiftUI
import UniformTypeIdentifiers

extension Color {
    static let paper = Color(nsColor: Look.paper), stage = Color(nsColor: Look.stage), shape = Color(nsColor: Look.shape)
    static let raised = Color(nsColor: Look.raised), ink = Color(nsColor: Look.ink), muted = Color(nsColor: Look.muted)
    static let accent = Color(nsColor: Look.accent)
}

@main struct Main {
    static func main() {
        // A long cut opens hundreds of files at once; the default limit is 256.
        var lim = rlimit()
        getrlimit(RLIMIT_NOFILE, &lim)
        lim.rlim_cur = min(lim.rlim_max, 8192)
        setrlimit(RLIMIT_NOFILE, &lim)
        if CommandLine.arguments.contains("--selftest") { SelfTest.run() }
        if CommandLine.arguments.count > 3, ["--export", "--condense", "--remix", "--slow"].contains(CommandLine.arguments[1]) { Tools.run(Array(CommandLine.arguments.dropFirst())) }
        if let i = CommandLine.arguments.firstIndex(of: "--icon") { Icon.write(CommandLine.arguments[i + 1]); return }
        CutroomApp.main()
    }
}

final class Delegate: NSObject, NSApplicationDelegate {
    func applicationDidFinishLaunching(_ n: Notification) {
        NSApp.appearance = NSAppearance(named: .darkAqua)
        UITest.startIfAsked()
        NSEvent.addLocalMonitorForEvents(matching: .keyDown) { e in
            MainActor.assumeIsolated {
                if let field = e.window?.firstResponder as? NSText {
                    if [36, 53].contains(e.keyCode) { field.window?.makeFirstResponder(nil); return nil }
                    return e
                }
                guard e.window is NSPanel == false else { return e }
                return Editor.shared.key(e) ? nil : e
            }
        }
    }
    func applicationShouldTerminateAfterLastWindowClosed(_ s: NSApplication) -> Bool { true }
    func applicationShouldTerminate(_ s: NSApplication) -> NSApplication.TerminateReply {
        guard Editor.shared.exporting != nil else { return .terminateNow }
        let a = NSAlert()
        a.messageText = "Stop the export?"
        a.informativeText = "The video is still being made. Quitting now throws it away."
        a.addButton(withTitle: "Keep exporting")
        a.addButton(withTitle: "Quit")
        return a.runModal() == .alertFirstButtonReturn ? .terminateCancel : .terminateNow
    }
    func applicationWillTerminate(_ n: Notification) { Editor.shared.saveNow() }
    func application(_ a: NSApplication, open urls: [URL]) { Editor.shared.add(urls) }
}

struct CutroomApp: App {
    @NSApplicationDelegateAdaptor(Delegate.self) var delegate
    @ObservedObject var e = Editor.shared
    var body: some Scene {
        Window("Cutroom", id: "main") { Root() }
            .windowStyle(.hiddenTitleBar)
            .defaultSize(width: 1360, height: 860)
            .commands {
                CommandGroup(replacing: .newItem) {
                    Button("New project") { e.create() }.keyboardShortcut("n")
                    Button("Add files…") { e.pickFiles() }.keyboardShortcut("i")
                    Button("All projects") { e.close() }.keyboardShortcut("0").disabled(e.project == nil)
                }
                CommandGroup(replacing: .undoRedo) {
                    Button("Undo") { e.undo() }.keyboardShortcut("z").disabled(!e.canUndo)
                    Button("Redo") { e.redo() }.keyboardShortcut("z", modifiers: [.command, .shift]).disabled(!e.canRedo)
                }
                CommandMenu("Clip") {
                    Button("Split at playhead (S)") { e.split() }
                    Button("Start clip here (I)") { e.trimToPlayhead(head: true) }
                    Button("End clip here (O)") { e.trimToPlayhead(head: false) }
                    Button("Duplicate (D)") { e.duplicate() }
                    Button("Keyframe (K)") { e.toggleKey() }
                    Button("Remove (Delete)") { e.removeSelected() }
                    Divider()
                    Button("Fit timeline (F)") { e.timeline.fit() }
                }
            }
    }
}

struct Host<V: NSView>: NSViewRepresentable {
    let view: V
    func makeNSView(context: Context) -> NSView {
        let box = NSView()
        view.removeFromSuperview()
        view.frame = box.bounds
        view.autoresizingMask = [.width, .height]
        box.addSubview(view)
        return box
    }
    func updateNSView(_ v: NSView, context: Context) {}
}

struct Solid: ButtonStyle {
    var primary = false
    @Environment(\.isEnabled) var on
    @State private var hover = false
    func makeBody(configuration c: Configuration) -> some View {
        c.label
            .font(.system(size: 12, weight: .semibold))
            .foregroundStyle(primary ? Color.paper : .ink)
            .padding(.horizontal, 16).frame(height: 32)
            .background(primary ? Color.accent : hover ? Color(white: 0.29) : .raised, in: .rect(cornerRadius: 8))
            .brightness(primary && hover ? 0.06 : 0)
            .opacity(!on ? 0.4 : c.isPressed ? 0.75 : 1)
            .contentShape(.rect)
            .onHover { hover = $0 }
    }
}
struct Bare: ButtonStyle {
    @Environment(\.isEnabled) var on
    @State private var hover = false
    func makeBody(configuration c: Configuration) -> some View {
        c.label.font(.system(size: 15)).foregroundStyle(hover ? Color.ink : .muted)
            .frame(width: 32, height: 32)
            .background(hover ? Color.raised : .clear, in: .rect(cornerRadius: 8))
            .opacity(!on ? 0.35 : c.isPressed ? 0.6 : 1)
            .contentShape(.rect)
            .onHover { hover = $0 }
    }
}

/// An empty toolbar makes the title bar tall enough for the window buttons to line up with ours.
struct TallTitle: NSViewRepresentable {
    final class V: NSView {
        override func viewDidMoveToWindow() {
            guard let w = window, w.toolbar == nil else { return }
            w.toolbar = NSToolbar(identifier: "main")
            w.toolbarStyle = .unified
            w.titlebarSeparatorStyle = .none
        }
    }
    func makeNSView(context: Context) -> NSView { V() }
    func updateNSView(_ v: NSView, context: Context) {}
}

struct Root: View {
    @ObservedObject var e = Editor.shared
    var body: some View {
        ZStack(alignment: .bottom) {
            if e.project == nil { Home() } else { Desk() }
            if let s = e.busy ?? e.notice {
                HStack(spacing: 8) {
                    if e.busy != nil { ProgressView().controlSize(.small) }
                    Text(s).font(.system(size: 12, weight: .semibold)).monospacedDigit()
                }
                .foregroundStyle(Color.paper).padding(.horizontal, 16).frame(height: 32)
                .background(Color.ink, in: .rect(cornerRadius: 8))
                .padding(.bottom, e.project == nil ? 32 : 296)
                .allowsHitTesting(false)
            }
        }
        .frame(minWidth: 1040, minHeight: 640)
        .background(Color.paper)
        .background(TallTitle())
        .foregroundStyle(Color.ink)
        .tint(.accent)
        .ignoresSafeArea()
        .dropDestination(for: URL.self) { urls, _ in e.add(urls); return true }
    }
}

// MARK: home

struct Home: View {
    @ObservedObject var e = Editor.shared
    @State private var doomed: Project?
    private let grid = [GridItem(.adaptive(minimum: 208, maximum: 280), spacing: 24)]
    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 32) {
                HStack {
                    Text("Projects").font(.system(size: 38, weight: .bold)).tracking(-0.6)
                    Spacer()
                    Button("New project") { e.create() }.buttonStyle(Solid(primary: true))
                }
                if e.library.isEmpty {
                    Text("Drop videos, photos or a folder anywhere here to start a cut.")
                        .font(.system(size: 15)).foregroundStyle(Color.muted)
                } else {
                    LazyVGrid(columns: grid, alignment: .leading, spacing: 24) {
                        ForEach(e.library) { p in
                            Card(p: p) { e.open(p) }
                                .contextMenu { Button("Move to Trash") { doomed = p } }
                        }
                    }
                }
                if !e.older.isEmpty {
                    VStack(alignment: .leading, spacing: 8) {
                        Text("From DiskScope").font(.system(size: 24, weight: .bold)).tracking(-0.3)
                        Text("Opening one makes a copy here. The original stays as it is.")
                            .font(.system(size: 15)).foregroundStyle(Color.muted)
                    }
                    LazyVGrid(columns: grid, alignment: .leading, spacing: 24) {
                        ForEach(e.older) { p in Card(p: p) { e.bringIn(p) } }
                    }
                }
            }
            .padding(.horizontal, 48).padding(.top, 64).padding(.bottom, 48)
            .disabled(e.busy != nil)
        }
        .alert("Move “\(doomed?.name ?? "")” to the Trash?", isPresented: .init(get: { doomed != nil }, set: { if !$0 { doomed = nil } })) {
            Button("Keep it", role: .cancel) {}
            Button("Move to Trash", role: .destructive) { if let d = doomed { e.delete(d) } }
        } message: { Text("Only the project goes. Your videos and photos are not touched.") }
    }
}

struct Card: View {
    let p: Project
    let open: () -> Void
    @State private var hover = false
    var body: some View {
        Button(action: open) {
            VStack(alignment: .leading, spacing: 8) {
                Thumb(asset: p.clips.lazy.compactMap { c in p.assets.first { $0.id == c.asset } }.first ?? p.assets.first)
                    .frame(height: 128).clipShape(.rect(cornerRadius: 13))
                    .brightness(hover ? 0.05 : 0)
                VStack(alignment: .leading, spacing: 0) {
                    Text(p.name).font(.system(size: 15, weight: .semibold)).lineLimit(1)
                    Text("\(p.clips.count) clips, \(clock(p.duration))").font(.system(size: 12)).foregroundStyle(Color.muted).monospacedDigit()
                }
            }
            .contentShape(.rect)
        }
        .buttonStyle(.plain).onHover { hover = $0 }
    }
}

struct Thumb: View {
    let asset: Asset?
    @State private var tick = 0
    var body: some View {
        let _ = tick       // re-read the cache whenever new frames arrive
        Color.shape.overlay {
            if let a = asset, let img = Thumbs.shared.get(a, time: 0, slack: 1) {
                Image(decorative: img, scale: 1).resizable().scaledToFill()
            }
        }
        .clipped()
        .onReceive(Editor.shared.thumbTick.throttle(for: 0.15, scheduler: RunLoop.main, latest: true)) { _ in tick += 1 }
    }
}

// MARK: desk

struct Desk: View {
    @ObservedObject var e = Editor.shared
    var body: some View {
        VStack(spacing: 0) {
            TopBar()
            HStack(spacing: 0) {
                Bin().frame(width: 232)
                VStack(spacing: 0) {
                    Host(view: e.stage).overlay {
                        if e.clips.isEmpty {
                            VStack(spacing: 16) {
                                Text("Drop videos, photos or a folder here").font(.system(size: 15)).foregroundStyle(Color.muted)
                                Button("Add files") { e.pickFiles() }.buttonStyle(Solid(primary: true))
                            }
                        } else if e.loading {
                            ProgressView().controlSize(.small)
                        }
                    }
                    Transport()
                }
                Inspector().frame(width: 264)
            }
            Host(view: e.timeline).frame(height: 200)
                .clipShape(.rect(cornerRadius: 13)).padding(.horizontal, 16).padding(.bottom, 16)
        }
    }
}

struct TopBar: View {
    @ObservedObject var e = Editor.shared
    @State private var name = ""
    @State private var showExport = false
    @State private var showLook = false
    @AppStorage("export.4k") private var fourK = false
    @AppStorage("export.hevc") private var hevc = false
    var body: some View {
        HStack(spacing: 8) {
            Button { e.close() } label: { Image(systemName: "square.grid.2x2") }.buttonStyle(Bare()).help("All projects")
            TextField("Name", text: $name)
                .textFieldStyle(.plain).font(.system(size: 15, weight: .semibold)).frame(maxWidth: 320)
                .onAppear { name = e.project?.name ?? "" }
                .onChange(of: e.project?.id) { name = e.project?.name ?? "" }
                .onChange(of: name) { if let p = e.project, !name.isEmpty, name != p.name { e.edit(.name) { $0.name = name } } }
            Spacer()
            HStack(spacing: 0) {
                ForEach(Aspect.allCases, id: \.self) { a in
                    let on = e.project?.aspect == a
                    Button { e.setAspect(a) } label: {
                        Text(a.label).font(.system(size: 12, weight: .semibold)).foregroundStyle(on ? Color.paper : .muted)
                            .padding(.horizontal, 12).frame(height: 24)
                            .background(on ? Color.ink : .clear, in: .rect(cornerRadius: 5)).contentShape(.rect)
                    }.buttonStyle(.plain)
                }
            }
            .padding(4).background(Color.shape, in: .rect(cornerRadius: 8))
            Spacer().frame(width: 8)
            Button("Music & look") { showLook = true }.buttonStyle(Solid())
                .popover(isPresented: $showLook, arrowEdge: .bottom) { LookPanel() }
            export
        }
        .padding(.leading, 88).padding(.trailing, 16).frame(height: 56)
    }

    @ViewBuilder private var export: some View {
        if let v = e.exporting {
            HStack(spacing: 8) {
                ProgressView(value: v).frame(width: 120)
                Text("\(Int(v * 100))%").font(.system(size: 12, weight: .semibold)).monospacedDigit().frame(width: 36, alignment: .trailing)
                Button("Cancel") { e.cancelExport() }.buttonStyle(Solid())
            }
        } else if let url = e.lastExport {
            HStack(spacing: 8) {
                Button("Play video") { NSWorkspace.shared.open(url) }.buttonStyle(Solid(primary: true))
                Button("Show in Finder") { NSWorkspace.shared.activateFileViewerSelecting([url]) }.buttonStyle(Solid())
                Button { e.dismissExport() } label: { Image(systemName: "xmark") }.buttonStyle(Bare()).help("Done")
            }
        } else {
            Button("Export") { showExport = true }.buttonStyle(Solid(primary: true)).disabled(e.clips.isEmpty)
                .keyboardShortcut("e")
                .popover(isPresented: $showExport, arrowEdge: .bottom) {
                    VStack(alignment: .leading, spacing: 16) {
                        Picker("Size", selection: $fourK) { Text("1080p").tag(false); Text("4K").tag(true) }
                        Picker("Format", selection: $hevc) { Text("H.264").tag(false); Text("HEVC").tag(true) }
                        Text(hevc ? "Smaller file. Best for Apple devices." : "Plays everywhere.")
                            .font(.system(size: 12)).foregroundStyle(Color.muted)
                        Button("Export \(clock(e.total))") {
                            showExport = false
                            e.export(fourK: fourK, hevc: hevc)
                        }.buttonStyle(Solid(primary: true)).frame(maxWidth: .infinity, alignment: .trailing)
                    }
                    .pickerStyle(.segmented).font(.system(size: 12)).padding(16).frame(width: 272)
                }
        }
    }
}

struct Transport: View {
    @ObservedObject var e = Editor.shared
    var body: some View {
        ZStack {
            HStack(spacing: 8) {
                TimeLabel()
                Spacer()
                Button { e.split() } label: { Image(systemName: "scissors") }.help("Split at playhead (S)")
                Button { e.duplicate() } label: { Image(systemName: "plus.square.on.square") }.help("Duplicate (D)").disabled(e.selection.isEmpty)
                Button { e.removeSelected() } label: { Image(systemName: "trash") }.help("Remove (Delete)").disabled(e.selection.isEmpty)
                Button { e.timeline.zoom(1 / 1.5) } label: { Image(systemName: "minus.magnifyingglass") }.help("Zoom out (-)")
                Button { e.timeline.fit() } label: { Image(systemName: "arrow.left.and.right") }.help("Fit timeline (F)")
                Button { e.timeline.zoom(1.5) } label: { Image(systemName: "plus.magnifyingglass") }.help("Zoom in (+)")
            }
            Button { e.togglePlay() } label: {
                Image(systemName: e.playing ? "pause.fill" : "play.fill").font(.system(size: 15)).foregroundStyle(Color.paper)
                    .frame(width: 40, height: 40).background(Color.ink, in: .circle).contentShape(.circle)
            }.buttonStyle(.plain).help("Play or pause (Space)")
        }
        .buttonStyle(Bare()).disabled(e.clips.isEmpty).padding(.horizontal, 16).frame(height: 56)
    }
}
struct TimeLabel: View {
    @ObservedObject var e = Editor.shared
    @ObservedObject var p = Editor.shared.playhead
    var body: some View {
        (Text(clock(p.time, frames: true)).foregroundStyle(Color.ink) + Text("  \(clock(e.total))").foregroundStyle(Color.muted))
            .font(.system(size: 15, weight: .medium)).monospacedDigit()
    }
}

struct LookPanel: View {
    @ObservedObject var e = Editor.shared
    var body: some View {
        let p = e.project
        VStack(alignment: .leading, spacing: 16) {
            Text(p?.music.map { ($0.path as NSString).lastPathComponent } ?? "No music").font(.system(size: 12, weight: .semibold)).lineLimit(1)
            HStack(spacing: 8) {
                Button("Choose music") { e.pickMusic() }.buttonStyle(Solid())
                if p?.music != nil { Button("Remove") { e.checkpoint(); e.edit(.cut) { $0.music = nil } }.buttonStyle(Solid()) }
            }
            if let m = p?.music {
                Slider(value: .init(get: { m.volume }, set: { v in e.checkpoint("bgm"); e.edit(.sound) { $0.music?.volume = v } }), in: 0...1) { if !$0 { e.endGesture() } } label: { Text("Music") }
                Button("Set all clip volumes to 25%") { e.checkpoint(); e.edit(.sound) { for i in $0.clips.indices { $0.clips[i].volume = 0.25 } } }.buttonStyle(Solid())
            }
            Toggle("Colour pop and blurred fill", isOn: .init(get: { p?.pop ?? false }, set: { v in e.checkpoint(); e.edit(.cut) { $0.pop = v } }))
            Toggle("Fade in and out", isOn: .init(get: { p?.fades ?? false }, set: { v in e.checkpoint(); e.edit(.cut) { $0.fades = v } }))
        }
        .font(.system(size: 12)).padding(16).frame(width: 272, alignment: .leading)
    }
}

// MARK: bin

struct Bin: View {
    @ObservedObject var e = Editor.shared
    var body: some View {
        let assets = e.project?.assets ?? [], used = Set(e.clips.map(\.asset))
        let current = Set(e.clips.filter { e.selection.contains($0.id) }.map(\.asset))
        VStack(spacing: 8) {
            HStack {
                Text("\(assets.count) files").font(.system(size: 12)).foregroundStyle(Color.muted).monospacedDigit()
                Spacer()
                Button { e.pickFiles() } label: { Image(systemName: "plus") }.buttonStyle(Bare()).help("Add files (Cmd I)")
            }
            .padding(.leading, 16).padding(.trailing, 8)
            if !e.missing.isEmpty {
                VStack(alignment: .leading, spacing: 8) {
                    Text("\(e.missing.count) files have moved or are on a drive that is not connected.")
                        .font(.system(size: 12)).fixedSize(horizontal: false, vertical: true)
                    Button("Find them") { e.relink() }.buttonStyle(Solid())
                }
                .padding(16).frame(maxWidth: .infinity, alignment: .leading)
                .background(Color(nsColor: Look.bad), in: .rect(cornerRadius: 13)).padding(.horizontal, 16)
            }
            ScrollView {
                LazyVGrid(columns: [GridItem(.flexible(), spacing: 8), GridItem(.flexible())], spacing: 8) {
                    ForEach(assets) { a in
                        BinTile(a: a, used: used.contains(a.id), current: current.contains(a.id), gone: e.missing.contains(a.id))
                    }
                }
                .padding(.horizontal, 16).padding(.vertical, 4)
            }
            .scrollIndicators(.never)
        }
        .padding(.bottom, 16)
    }
}
struct BinTile: View {
    let a: Asset, used: Bool, current: Bool, gone: Bool
    var body: some View {
        VStack(alignment: .leading, spacing: 4) {
            Group { if gone { Color(nsColor: Look.bad) } else { Thumb(asset: a) } }
                .frame(height: 64).clipShape(.rect(cornerRadius: 8))
                .overlay { if current { RoundedRectangle(cornerRadius: 8).strokeBorder(Color.accent, lineWidth: 2) } }
                .opacity(used ? 1 : 0.45)
            Text(a.still ? "Photo" : clock(a.dur)).font(.system(size: 12)).foregroundStyle(Color.muted).monospacedDigit()
        }
        .contentShape(.rect)
        .onTapGesture { Editor.shared.reveal(a) }
        .help(a.name + (used ? "" : "\nNot on the timeline. Click to add it."))
        .contextMenu {
            Button("Add to timeline at playhead") { Editor.shared.insert(a) }
            Button("Show in Finder") { NSWorkspace.shared.activateFileViewerSelecting([URL(fileURLWithPath: a.path)]) }
            Divider()
            Button("Remove from project") { Editor.shared.removeAsset(a) }
        }
    }
}

// MARK: inspector

struct Inspector: View {
    @ObservedObject var e = Editor.shared
    @ObservedObject var p = Editor.shared.playhead      // keyframed values change as it moves
    var body: some View {
        ScrollView {
            if let i = e.focus, let a = e.assets[e.clips[i].asset] { panel(i, e.clips[i], a) }
        }
        .scrollIndicators(.never)
    }

    private func panel(_ i: Int, _ c: Clip, _ a: Asset) -> some View {
        let t = e.sourceTime(i), f = c.framing(at: t), keyHere = c.keyIndex(at: t) != nil
        return VStack(alignment: .leading, spacing: 24) {
            VStack(alignment: .leading, spacing: 4) {
                Text(a.name).font(.system(size: 15, weight: .semibold)).lineLimit(1).truncationMode(.middle).help(a.name)
                Text("\(Int(a.w)) × \(Int(a.h))" + (a.still ? "" : String(format: ", %.4g fps", a.fps)))
                    .font(.system(size: 12)).foregroundStyle(Color.muted)
            }
            VStack(spacing: 8) {
                if !a.still {
                    row("Starts at", clock(c.start, frames: true))
                    row("Ends at", clock(c.end, frames: true))
                }
                row("Length", clock(c.length, frames: true))
            }
            VStack(alignment: .leading, spacing: 8) {
                row("Zoom", String(format: "%.2f×", f.scale))
                Slider(value: .init(get: { f.scale }, set: { e.reframe(i, gesture: "zoom", scale: $0) }), in: 1...4) { if !$0 { e.endGesture() } }
                HStack(spacing: 8) {
                    Button(keyHere ? "Remove keyframe" : "Add keyframe") { e.toggleKey() }.buttonStyle(Solid()).help("K")
                    Button("Reset") { e.clearKeys(reset: true) }.buttonStyle(Solid())
                        .disabled(c.keys.isEmpty && c.scale == 1 && c.x == 0.5 && c.y == 0.5)
                }
                if !c.keys.isEmpty {
                    HStack(spacing: 0) {
                        Button { e.jumpKey(-1) } label: { Image(systemName: "chevron.left") }.help("Previous keyframe (Up)")
                        Text("\(c.keys.count) keyframe\(c.keys.count == 1 ? "" : "s")").font(.system(size: 12)).monospacedDigit()
                        Button { e.jumpKey(1) } label: { Image(systemName: "chevron.right") }.help("Next keyframe (Down)")
                        Spacer()
                        Toggle("Ease", isOn: .init(get: { c.ease }, set: { v in e.checkpoint(); e.edit(.framing) { $0.clips[i].ease = v } }))
                            .toggleStyle(.switch).controlSize(.mini).font(.system(size: 12))
                    }.buttonStyle(Bare())
                }
            }
            if !a.still {
                VStack(alignment: .leading, spacing: 8) {
                    row("Speed", String(format: "%.2f×", c.speed))
                    // Log scale, so 1× sits in the middle. The preview rebuilds when you let go.
                    Slider(value: .init(get: { log2(c.speed) }, set: { v in
                        e.checkpoint("speed" + c.id)
                        e.edit(.name) { $0.clips[i].speed = abs(v) < 0.08 ? 1 : pow(2, v) }
                    }), in: -2...2) { if !$0 { e.endGesture(); e.edit(.cut) { _ in } } }
                }
            }
            VStack(alignment: .leading, spacing: 8) {
                Text("Starts with").foregroundStyle(Color.muted)
                Picker("Starts with", selection: .init(get: { c.enter }, set: { v in e.checkpoint(); e.edit(.cut) { $0.clips[i].enter = v } })) {
                    ForEach(Enter.allCases, id: \.self) { Text($0.label).tag($0) }
                }.pickerStyle(.segmented).labelsHidden()
                Text("Title").foregroundStyle(Color.muted)
                TextField("Add words over this clip", text: .init(get: { c.title }, set: { v in e.checkpoint("title" + c.id); e.edit(.framing) { $0.clips[i].title = v } }), axis: .vertical)
                    .textFieldStyle(.plain).lineLimit(1...4).padding(8).background(Color.raised, in: .rect(cornerRadius: 8))
                ForEach(c.captions.indices, id: \.self) { k in
                    TextField("Subtitle", text: .init(get: { c.captions.indices.contains(k) ? c.captions[k].text : "" }, set: { v in
                        e.checkpoint("caption\(k)" + c.id)
                        e.edit(.framing) { if $0.clips[i].captions.indices.contains(k) { $0.clips[i].captions[k].text = v } }
                    }), axis: .vertical).textFieldStyle(.plain).lineLimit(1...4).padding(8).background(Color.raised, in: .rect(cornerRadius: 8))
                }
                HStack(spacing: 12) {
                    Button("Add a subtitle") { e.checkpoint(); e.edit(.framing) { $0.clips[i].captions.append(Caption(text: "Subtitle", at: 0, to: $0.clips[i].length)) } }
                    if !c.captions.isEmpty { Button("Remove the last one") { e.checkpoint(); e.edit(.framing) { _ = $0.clips[i].captions.popLast() } } }
                }.buttonStyle(Bare())
            }.font(.system(size: 12))
            if a.hasAudio {
                VStack(alignment: .leading, spacing: 8) {
                    row("Volume", c.mute ? "Muted" : "\(Int((c.volume * 100).rounded()))%")
                    HStack(spacing: 8) {
                        Button { e.checkpoint(); e.edit(.sound) { $0.clips[i].mute.toggle() } } label: {
                            Image(systemName: c.mute ? "speaker.slash.fill" : "speaker.wave.2.fill")
                        }.buttonStyle(Bare()).help(c.mute ? "Unmute" : "Mute")
                        Slider(value: .init(get: { c.mute ? 0 : c.volume }, set: { v in
                            e.checkpoint("volume" + c.id)
                            e.edit(.sound) { $0.clips[i].volume = v; $0.clips[i].mute = false }
                        }), in: 0...1) { if !$0 { e.endGesture() } }
                    }
                    if e.project?.music != nil {
                        Toggle("Lower the music here", isOn: .init(get: { c.duck }, set: { v in e.checkpoint(); e.edit(.sound) { $0.clips[i].duck = v } }))
                            .toggleStyle(.checkbox).font(.system(size: 12)).foregroundStyle(Color.muted).disabled(c.mute)
                        Toggle("No music here", isOn: .init(get: { c.quiet }, set: { v in e.checkpoint(); e.edit(.sound) { $0.clips[i].quiet = v } }))
                            .toggleStyle(.checkbox).font(.system(size: 12)).foregroundStyle(Color.muted)
                    }
                    if !c.doodles.isEmpty {
                        Button("Remove the drawn lines") { e.checkpoint(); e.edit(.framing) { $0.clips[i].doodles = [] } }.buttonStyle(Bare()).font(.system(size: 12))
                    }
                    if !c.sounds.isEmpty {
                        Button("Remove the added sounds") { e.checkpoint(); e.edit(.cut) { $0.clips[i].sounds = [] } }.buttonStyle(Bare()).font(.system(size: 12))
                    }
                }
            }
        }
        .padding(16).frame(maxWidth: .infinity, alignment: .leading)
    }
    private func row(_ k: String, _ v: String) -> some View {
        HStack {
            Text(k).foregroundStyle(Color.muted)
            Spacer()
            Text(v).fontWeight(.semibold).monospacedDigit()
        }.font(.system(size: 12))
    }
}

// MARK: icon

enum Icon {
    /// Two pieces of film with the playhead between them.
    static func write(_ path: String) {
        let g = CGContext(data: nil, width: 1024, height: 1024, bitsPerComponent: 8, bytesPerRow: 0,
                          space: CGColorSpace(name: CGColorSpace.sRGB)!, bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)!
        func box(_ x: Double, _ y: Double, _ w: Double, _ h: Double, _ r: Double, _ c: NSColor) {
            g.setFillColor(c.cgColor)
            g.addPath(CGPath(roundedRect: CGRect(x: x, y: y, width: w, height: h), cornerWidth: r, cornerHeight: r, transform: nil))
            g.fillPath()
        }
        box(100, 100, 824, 824, 185, Look.shape)
        box(212, 352, 264, 320, 42, Look.ink)
        box(548, 352, 264, 320, 42, Look.wave)
        box(494, 248, 36, 528, 18, Look.accent)
        box(456, 712, 112, 100, 34, Look.accent)
        let d = CGImageDestinationCreateWithURL(URL(fileURLWithPath: path) as CFURL, UTType.png.identifier as CFString, 1, nil)!
        CGImageDestinationAddImage(d, g.makeImage()!, nil)
        CGImageDestinationFinalize(d)
    }
}
