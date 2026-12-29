// The open project and everything you can do to it.

import AppKit
import AVFoundation
import Combine

@MainActor final class Playhead: ObservableObject {
    @Published var time = 0.0
}

@MainActor final class Editor: ObservableObject {
    static let shared = Editor()

    @Published private(set) var project: Project?
    @Published var selection = Set<String>()
    @Published private(set) var playing = false
    @Published private(set) var loading = false
    @Published private(set) var missing = Set<String>()       // asset ids whose file is gone
    @Published private(set) var busy: String?
    @Published var notice: String?
    @Published private(set) var exporting: Double?
    @Published private(set) var lastExport: URL?
    @Published var library: [Project] = []
    @Published var older: [Project] = []

    let playhead = Playhead()
    let stage = StageView()
    let timeline = TimelineView()

    private(set) var starts: [Double] = []
    private(set) var total = 0.0
    private(set) var assets: [String: Asset] = [:]
    private var undoStack: [Project] = []
    private var redoStack: [Project] = []
    private var lastCheckpoint = ""
    private var built: Built?
    private var generation = 0
    private var saveWork: DispatchWorkItem?
    private var noticeWork: DispatchWorkItem?
    private var exportTask: Task<Void, Never>?

    var clips: [Clip] { project?.clips ?? [] }
    var time: Double { playhead.time }
    var canUndo: Bool { !undoStack.isEmpty }
    var canRedo: Bool { !redoStack.isEmpty }

    init() {
        stage.editor = self
        timeline.editor = self
        let redraw = { [weak self] in self?.timeline.needsDisplay = true; return }
        Thumbs.shared.onReady = { [weak self] in redraw(); self?.thumbTick.send() }
        Waves.shared.onReady = redraw
        refreshLibrary()
    }
    let thumbTick = PassthroughSubject<Void, Never>()

    // MARK: library

    func refreshLibrary() {
        library = Store.load(Store.projects)
        older = Store.load(Store.diskscope)
    }

    func open(_ p: Project) {
        close()
        apply(p)
        selection = p.clips.first.map { [$0.id] } ?? []
        checkMissing()
        rebuild(at: 0)
        timeline.fitSoon()
    }

    func create() {
        let day = Date().formatted(.dateTime.month(.abbreviated).day())
        let p = Project(name: "Edit \(day)")
        Store.save(p)
        open(p)
    }

    /// Copies a DiskScope project in. Its own file is only ever read.
    func bringIn(_ old: Project) {
        busy = "Reading \(old.assets.count) files"
        Task {
            let fresh = await Media.probeAll(old.assets.map { ($0.path, $0.id) }) { self.busy = "Reading \($0) of \(old.assets.count) files" }
            var p = old
            p.id = Project(name: "").id
            p.updated = Date().timeIntervalSince1970
            for (i, a) in fresh.enumerated() { if let a { p.assets[i] = a } }
            busy = nil
            Store.save(p)
            open(p)
        }
    }

    func delete(_ p: Project) {
        do { try Store.trash(p) } catch { say("Could not delete: \(error.localizedDescription)") }
        refreshLibrary()
    }

    func close() {
        guard project != nil else { return }
        pause()
        saveNow()
        generation += 1
        stage.clear()
        built = nil
        starts = []
        total = 0
        assets = [:]
        missing = []
        project = nil
        selection = []
        undoStack = []
        redoStack = []
        lastCheckpoint = ""
        playhead.time = 0
        loading = false
        refreshLibrary()
    }

    // MARK: model plumbing

    private func apply(_ p: Project) {
        project = p
        assets = Dictionary(p.assets.map { ($0.id, $0) }, uniquingKeysWith: { a, _ in a })
        starts = []
        starts.reserveCapacity(p.clips.count)
        var at = 0.0
        for c in p.clips {
            starts.append(at)
            at += c.length
        }
        total = at
        LiveClips.shared.set(p.clips)
        timeline.needsDisplay = true
    }

    /// Remember the state before a change. Repeats of the same named gesture collapse into one step.
    func checkpoint(_ gesture: String = UUID().uuidString) {
        guard let p = project, gesture != lastCheckpoint else { return }
        lastCheckpoint = gesture
        undoStack.append(p)
        if undoStack.count > 200 { undoStack.removeFirst() }
        redoStack = []
    }
    func endGesture() { lastCheckpoint = "" }

    enum Change { case cut, framing, sound, name }

    func edit(_ change: Change, at t: Double? = nil, _ body: (inout Project) -> Void) {
        guard var p = project else { return }
        body(&p)
        p.updated = Date().timeIntervalSince1970
        apply(p)
        saveSoon()
        switch change {
        case .cut: rebuild(at: t ?? time)
        case .framing: stage.refresh()
        case .sound: if let built { stage.setMix(built.mix(p)) }
        case .name: break
        }
    }

    func undo() { step(from: &undoStack, to: &redoStack) }
    func redo() { step(from: &redoStack, to: &undoStack) }
    private func step(from: inout [Project], to: inout [Project]) {
        // Never pull clips out from under a drag that is still holding one.
        guard NSEvent.pressedMouseButtons == 0, let now = project, let p = from.popLast() else { return }
        to.append(now)
        lastCheckpoint = ""
        apply(p)
        selection = selection.filter { id in p.clips.contains { $0.id == id } }
        checkMissing()
        saveSoon()
        rebuild(at: min(time, total))
    }

    private func saveSoon() {
        saveWork?.cancel()
        let w = DispatchWorkItem { [weak self] in self?.saveNow(wait: false) }
        saveWork = w
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.6, execute: w)
    }
    func saveNow(wait: Bool = true) {
        saveWork?.cancel()
        if let project { Store.save(project, wait: wait) { [weak self] in self?.say("Could not save: \($0)") } }
    }

    func say(_ s: String) {
        notice = s
        noticeWork?.cancel()
        let w = DispatchWorkItem { [weak self] in self?.notice = nil }
        noticeWork = w
        DispatchQueue.main.asyncAfter(deadline: .now() + 3.5, execute: w)
    }

    private func checkMissing() {
        let list = project?.assets ?? []
        Task.detached {
            let gone = Set(list.filter { !$0.exists }.map(\.id))
            await MainActor.run { self.missing = gone; self.timeline.needsDisplay = true }
        }
    }

    private func rebuild(at t: Double) {
        generation += 1
        let mine = generation
        guard let p = project, !p.clips.isEmpty else {
            built = nil
            pause()
            stage.clear()
            playhead.time = 0
            loading = false
            return
        }
        playhead.time = max(0, min(t, total))
        loading = built == nil
        Task {
            do {
                let b = try await Engine.build(p, live: true)
                guard mine == generation else { return }
                built = b
                loading = false
                stage.show(b, mix: b.mix(project ?? p), at: min(playhead.time, max(0, total - 0.04)), play: playing)
            } catch {
                guard mine == generation else { return }
                loading = false
                say("Could not build the preview: \(error.localizedDescription)")
            }
        }
    }

    // MARK: lookup

    func index(at t: Double) -> Int? {
        guard !starts.isEmpty, starts.count == clips.count else { return nil }
        var lo = 0, hi = starts.count - 1
        while lo < hi {
            let mid = (lo + hi + 1) / 2
            if starts[mid] <= t + 1e-6 { lo = mid } else { hi = mid - 1 }
        }
        return lo
    }
    func index(of id: String) -> Int? { clips.firstIndex { $0.id == id } }

    /// The one clip the inspector talks about: under the playhead if selected, else the first selected.
    var focus: Int? {
        if let i = index(at: time), selection.contains(clips[i].id) { return i }
        return clips.firstIndex { selection.contains($0.id) }
    }
    func sourceTime(_ i: Int) -> Double { clips[i].source(max(0, min(clips[i].length, time - starts[i]))) }

    // MARK: transport

    func togglePlay() { playing ? pause() : play() }
    func play() {
        guard total > 0 else { return }
        if time >= total - 0.06 { seek(0) }
        playing = true
        stage.play()
    }
    func pause() {
        playing = false
        stage.pause()
    }
    func seek(_ t: Double, select: Bool = true) {
        playhead.time = max(0, min(total, t))
        stage.seek(min(playhead.time, max(0, total - 0.04)))
        if select, let i = index(at: time), selection.count < 2, !selection.contains(clips[i].id) { selection = [clips[i].id] }
        timeline.playheadMoved(follow: true)
        warmPhotos()
    }
    func step(frames: Int) {
        guard let r = project?.frameRate else { return }
        pause()
        seek(time + Double(frames) * Double(r.den) / Double(r.num))
    }
    /// Called by the stage about sixty times a second while playing.
    func played(to t: Double) {
        playhead.time = min(t, total)
        timeline.playheadMoved(follow: true)
        if t >= total - 0.045 {
            pause()
            playhead.time = total
        }
        warmPhotos()
    }
    private var warmedFrom = -1
    private func warmPhotos() {
        guard let i = index(at: time), i != warmedFrom else { return }
        warmedFrom = i
        Stills.shared.warm(clips[i..<min(clips.count, i + 5)].compactMap { assets[$0.asset] }.filter(\.still).map(\.path))
    }

    // MARK: cutting

    func split() {
        guard let i = index(at: time) else { return }
        let c = clips[i], cut = c.source(time - starts[i])
        guard cut - c.start > 0.05, c.end - cut > 0.05 else { return say("Move the playhead inside a clip first") }
        checkpoint()
        var left = c, right = c
        right.id = Clip.newID()
        left.end = cut
        right.start = cut
        right.enter = .cut
        right.title = ""
        right.keepExtras(from: left.length)
        let half = left.length
        left.sounds.removeAll { $0.at >= half }
        if !c.keys.isEmpty {      // each half keeps its own keys, plus one at the seam so neither jumps
            let f = c.framing(at: cut)
            let seam = Key(t: cut, scale: f.scale, x: f.x, y: f.y)
            left.keys = c.keys.filter { $0.t < cut } + [seam]
            right.keys = [seam] + c.keys.filter { $0.t > cut }
        }
        selection = [right.id]
        edit(.cut) { $0.clips.replaceSubrange(i...i, with: [left, right]) }
    }

    func removeSelected() {
        guard let first = clips.firstIndex(where: { selection.contains($0.id) }) else { return }
        checkpoint()
        let gone = selection
        let at = starts[first]
        let next = clips[first...].first { !gone.contains($0.id) } ?? clips[..<first].last
        selection = next.map { [$0.id] } ?? []
        edit(.cut, at: gone.contains(clips[index(at: time)!].id) ? at : nil) { $0.clips.removeAll { gone.contains($0.id) } }
    }

    func duplicate() {
        guard let last = clips.lastIndex(where: { selection.contains($0.id) }) else { return }
        checkpoint()
        let copies = clips.filter { selection.contains($0.id) }.map { c -> Clip in
            var n = c
            n.id = Clip.newID()
            return n
        }
        selection = Set(copies.map(\.id))
        edit(.cut) { $0.clips.insert(contentsOf: copies, at: last + 1) }
    }

    /// Move clips so they sit before whatever is at `slot` now.
    func move(_ ids: Set<String>, to slot: Int) {
        let moving = clips.filter { ids.contains($0.id) }
        let before = clips[..<slot].filter { !ids.contains($0.id) }
        let after = clips[slot...].filter { !ids.contains($0.id) }
        let next = before + moving + after
        guard next.map(\.id) != clips.map(\.id) else { return }
        checkpoint()
        let at = before.reduce(0) { $0 + $1.length }
        edit(.cut, at: at) { $0.clips = Array(next) }
        timeline.playheadMoved(follow: true)
    }
    func nudge(_ dir: Int) {
        guard let i = focus, clips.indices.contains(i + dir) else { return }
        move([clips[i].id], to: dir < 0 ? i - 1 : i + 2)
    }

    /// Trim without rebuilding; the stage shows the exact frame at the edge meanwhile.
    func trim(_ i: Int, head: Bool, to t: Double) {
        guard let a = assets[clips[i].asset] else { return }
        let c = clips[i]
        checkpoint("trim-\(c.id)-\(head)")
        edit(.name) {
            if head { $0.clips[i].start = max(0, min(c.end - 0.1, t)) }
            else { $0.clips[i].end = min(a.still ? 3600 : max(a.dur, c.end), max(c.start + 0.1, t)) }
        }
        stage.peek(clips[i], asset: a, at: head ? clips[i].start : clips[i].end - 0.03)
    }
    func endTrim(_ i: Int, head: Bool) {
        endGesture()
        edit(.cut, at: head ? starts[i] : max(starts[i], starts[i] + clips[i].length - 0.04)) { _ in }
        timeline.playheadMoved(follow: false)
    }
    /// Cut away everything before (or after) the playhead in the clip under it.
    func trimToPlayhead(head: Bool) {
        guard let i = index(at: time) else { return }
        let t = clips[i].source(time - starts[i])
        guard t - clips[i].start > 0.05, clips[i].end - t > 0.05 else { return }
        checkpoint()
        edit(.cut, at: head ? starts[i] : time - 0.04) { if head { $0.clips[i].start = t } else { $0.clips[i].end = t } }
    }

    // MARK: framing

    /// On a clip with keyframes this writes the key under the playhead, adding one if needed.
    func reframe(_ i: Int, gesture: String, scale: Double? = nil, x: Double? = nil, y: Double? = nil) {
        guard clips.indices.contains(i) else { return }
        let t = sourceTime(i)
        checkpoint(gesture + clips[i].id)
        edit(.framing) { p in
            let clamp = { (v: Double, lo: Double, hi: Double) in max(lo, min(hi, v)) }
            var c = p.clips[i]
            let f = c.framing(at: t)
            let next = (clamp(scale ?? f.scale, 1, 4), clamp(x ?? f.x, 0, 1), clamp(y ?? f.y, 0, 1))
            if c.keys.isEmpty { (c.scale, c.x, c.y) = next }
            else {
                let k = Key(t: t, scale: next.0, x: next.1, y: next.2)
                if let j = c.keyIndex(at: t) { c.keys[j] = Key(t: c.keys[j].t, scale: k.scale, x: k.x, y: k.y) }
                else {
                    c.keys.append(k)
                    c.keys.sort { $0.t < $1.t }
                }
            }
            p.clips[i] = c
        }
    }
    func toggleKey() {
        guard let i = focus else { return }
        let t = sourceTime(i)
        checkpoint()
        edit(.framing) { p in
            let f = p.clips[i].framing(at: t)
            if let j = p.clips[i].keyIndex(at: t) {
                p.clips[i].keys.remove(at: j)
                if p.clips[i].keys.isEmpty { (p.clips[i].scale, p.clips[i].x, p.clips[i].y) = f }
            } else {
                p.clips[i].keys.append(Key(t: t, scale: f.scale, x: f.x, y: f.y))
                p.clips[i].keys.sort { $0.t < $1.t }
            }
        }
    }
    func jumpKey(_ dir: Int) {
        guard let i = focus else { return }
        let t = sourceTime(i)
        let hit = dir > 0 ? clips[i].keys.first { $0.t > t + 0.02 } : clips[i].keys.last { $0.t < t - 0.02 }
        if let hit { seek(starts[i] + clips[i].local(hit.t)) }
    }
    func clearKeys(reset: Bool) {
        guard let i = focus else { return }
        let f = reset ? (scale: 1.0, x: 0.5, y: 0.5) : clips[i].framing(at: sourceTime(i))
        checkpoint()
        edit(.framing) { p in
            p.clips[i].keys = []
            (p.clips[i].scale, p.clips[i].x, p.clips[i].y) = f
        }
    }

    func setAspect(_ a: Aspect) {
        guard project?.aspect != a else { return }
        checkpoint()
        edit(.cut) { $0.aspect = a }
    }

    func pickMusic() {
        let o = NSOpenPanel()
        o.allowedContentTypes = [.audio]
        o.message = "Choose the background music"
        guard o.runModal() == .OK, let url = o.url else { return }
        checkpoint()
        edit(.cut) { $0.music = Music(path: url.path) }
    }

    // MARK: bin

    func add(_ urls: [URL]) {
        let known = Set((project?.assets ?? []).map(\.path))
        let paths = Media.expand(urls).filter { !known.contains($0) }
        guard !paths.isEmpty else { return say("Nothing new to add there") }
        if project == nil { create() }
        let id = project!.id
        busy = "Reading \(paths.count) files"
        Task {
            let found = await Media.probeAll(paths.map { ($0, Asset.newID()) }) { self.busy = "Reading \($0) of \(paths.count) files" }
            busy = nil
            guard project?.id == id else { return }
            let good = found.compactMap { $0 }
            let bad = paths.count - good.count
            if !good.isEmpty {
                checkpoint()
                let wasEmpty = clips.isEmpty
                let fresh = good.map { Clip(asset: $0) }
                selection = [fresh[0].id]
                edit(.cut, at: total) {
                    $0.assets += good
                    $0.clips += fresh
                }
                if wasEmpty { timeline.fit() } else { timeline.playheadMoved(follow: true) }
                checkMissing()
            }
            say(bad > 0 ? "Added \(good.count). macOS cannot play \(bad) of them." : "Added \(good.count)")
        }
    }
    func pickFiles() {
        let o = NSOpenPanel()
        o.allowsMultipleSelection = true
        o.canChooseDirectories = true
        o.message = "Choose videos, photos or whole folders"
        if o.runModal() == .OK { add(o.urls) }
    }
    func insert(_ a: Asset) {
        checkpoint()
        let c = Clip(asset: a)
        let slot = index(at: time).map { $0 + 1 } ?? 0
        selection = [c.id]
        edit(.cut, at: slot < starts.count ? starts[slot] : total) { $0.clips.insert(c, at: slot) }
    }
    func reveal(_ a: Asset) {
        guard let i = clips.firstIndex(where: { $0.asset == a.id }) else { return insert(a) }
        pause()
        selection = [clips[i].id]
        seek(starts[i])
    }
    func removeAsset(_ a: Asset) {
        checkpoint()
        edit(.cut) {
            $0.assets.removeAll { $0.id == a.id }
            $0.clips.removeAll { $0.asset == a.id }
        }
    }

    /// Files moved? Point at the folder they went to and match them by name.
    func relink() {
        let o = NSOpenPanel()
        o.canChooseDirectories = true
        o.canChooseFiles = false
        o.message = "Choose the folder the missing files are in now"
        guard o.runModal() == .OK, let dir = o.url else { return }
        let gone = missing, list = project?.assets ?? [], id = project?.id
        busy = "Looking for \(gone.count) files"
        Task {
            let hits = await Task.detached { () -> [(path: String, id: String)] in
                let byName = Dictionary(Media.expand([dir]).map { (($0 as NSString).lastPathComponent, $0) }, uniquingKeysWith: { a, _ in a })
                return list.filter { gone.contains($0.id) }.compactMap { a in byName[a.name].map { ($0, a.id) } }
            }.value
            let found = await Media.probeAll(hits).compactMap { $0 }
            busy = nil
            guard project?.id == id else { return }
            if !found.isEmpty {
                let byID = Dictionary(found.map { ($0.id, $0) }, uniquingKeysWith: { a, _ in a })
                checkpoint()
                edit(.cut) { p in p.assets = p.assets.map { byID[$0.id] ?? $0 } }
                checkMissing()
            }
            say("Found \(found.count) of \(gone.count) missing files")
        }
    }

    // MARK: export

    func export(fourK: Bool, hevc: Bool) {
        guard let p = project, !p.clips.isEmpty, exporting == nil else { return }
        pause()
        saveNow()
        let dir = Store.exports
        let safe = p.name.components(separatedBy: CharacterSet(charactersIn: "/:\\")).joined(separator: " ")
        var url = dir.appendingPathComponent(safe + ".mp4"), n = 2
        while FileManager.default.fileExists(atPath: url.path) {
            url = dir.appendingPathComponent("\(safe) \(n).mp4")
            n += 1
        }
        exporting = 0
        lastExport = nil
        let awake = ProcessInfo.processInfo.beginActivity(options: [.userInitiated, .idleSystemSleepDisabled], reason: "Exporting video")
        exportTask = Task {
            do {
                try FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
                try await Engine.export(p, to: url, fourK: fourK, hevc: hevc) { self.exporting = $0 }
                lastExport = url
            } catch {
                try? FileManager.default.removeItem(at: url)
                say(Task.isCancelled ? "Export cancelled" : "Export failed: \(error.localizedDescription)")
            }
            exporting = nil
            ProcessInfo.processInfo.endActivity(awake)
        }
    }
    func cancelExport() { exportTask?.cancel() }
    func dismissExport() { lastExport = nil }

    // MARK: keyboard

    /// Returns true when the key was ours.
    func key(_ e: NSEvent) -> Bool {
        guard project != nil else { return false }
        guard NSEvent.pressedMouseButtons == 0 else { return true }
        let mods = e.modifierFlags.intersection([.command, .shift, .option, .control])
        let cmd = mods.contains(.command), shift = mods.contains(.shift)
        switch e.keyCode {
        case 123: if cmd { nudge(-1) } else { shift ? seek(time - 1) : step(frames: -1) }; return true
        case 124: if cmd { nudge(1) } else { shift ? seek(time + 1) : step(frames: 1) }; return true
        case 126: jumpKey(-1); return true
        case 125: jumpKey(1); return true
        case 115: seek(0); return true
        case 119: seek(total); return true
        case 51, 117: removeSelected(); return true
        default: break
        }
        guard !cmd, !mods.contains(.control) else { return false }
        switch e.charactersIgnoringModifiers?.lowercased() {
        case " ": togglePlay()
        case "s": split()
        case "d": duplicate()
        case "k": toggleKey()
        case "i": trimToPlayhead(head: true)
        case "o": trimToPlayhead(head: false)
        case "f": timeline.fit()
        case "=", "+": timeline.zoom(1.5)
        case "-", "_": timeline.zoom(1 / 1.5)
        default: return false
        }
        return true
    }
}
