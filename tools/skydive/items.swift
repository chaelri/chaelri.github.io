// The list a page is about, in the order he sees it: chats on Messenger, videos on YouTube, results on Google.
// "open the first" means a place in that list, never a name, so `item 1` still works tomorrow when the names have changed.
import AppKit
import ApplicationServices

struct Item { let e: AXUIElement; let role: String; let label: String; let key: String; var rect: CGRect }

// What kind of address it is: /t/123 and /t/456 are both "t/*". Different kinds are different lists.
private func shape(_ u: URL) -> String {
    let parts = u.path.split(separator: "/").suffix(2).map { p in p.hasPrefix("@") ? "@" : p.count >= 24 || p.contains(where: \.isNumber) ? "*" : String(p) }
    return (u.host ?? "") + "/" + parts.joined(separator: "/")
}
func pageItems(_ word: String? = nil) throws -> (host: String, items: [Item]) {
    let w = try reachWindow(), win = frame(w) ?? .infinite
    var root = w, host = "", page: URL?
    walk(w) { e, r, _ in if r == "AXWebArea" { root = e; page = attr(e, "AXURL") as? URL; host = page?.host ?? ""; return false }; return true }
    var lists: [String: [Item]] = [:], rows: [Item] = [], titles: [Item] = [], inTitle = Set<String>()
    func has(_ e: AXUIElement, _ role: String, _ deep: Int) -> Bool { deep > 0 && els(e, "AXChildren").contains { str($0, "AXRole") == role || has($0, role, deep - 1) } }
    walk(root) { e, r, labels in
        guard r == "AXLink" || r == "AXRow", let f = frame(e), f.width > 24, f.height > 12, win.contains(CGPoint(x: f.midX, y: f.midY)),
              let l = labels.first(where: { !$0.trimmingCharacters(in: .whitespaces).isEmpty }) ?? (r == "AXRow" ? "row" : nil) else { return true }
        if r == "AXRow" { if f.width > 300 { rows.append(Item(e: e, role: r, label: l, key: "\(rows.count)", rect: f)) }; return true }
        guard let u = attr(e, "AXURL") as? URL, let s = u.scheme, s.hasPrefix("http") else { return true }
        // two links to the same place (picture and title) are one item
        let away = u.path == "/goto" || u.path == "/url"   // Google sends every result through one address
        let v = URLComponents(url: u, resolvingAgainstBaseURL: false)?.queryItems?.first { $0.name == "v" || away && ["url", "q"].contains($0.name) }?.value ?? "", key = (u.host ?? "") + u.path + "?" + v
        let it = Item(e: e, role: r, label: l, key: key, rect: f)
        lists[shape(u), default: []].append(it)
        if u.host != host || away, !inTitle.contains(key), has(e, "AXHeading", 3) { inTitle.insert(key); titles.append(it) }
        return true
    }
    // one list = same width, same left edge or same row; a side rail with the same kind of links is another list
    func split(_ all: [Item]) -> [[Item]] {
        func near(_ a: CGRect, _ b: CGRect) -> Bool { abs(a.minX - b.minX) < 8 && abs(a.height - b.height) < 40 || abs(a.width - b.width) < 8 || abs(a.minY - b.minY) < 4 && min(a.width, b.width) * 2 > max(a.width, b.width) }
        var out: [[Item]] = []
        for i in all {
            let hits = out.indices.filter { out[$0].contains { near($0.rect, i.rect) } }
            let one = hits.flatMap { out[$0] } + [i]
            for h in hits.reversed() { out.remove(at: h) }
            out.append(one)
        }
        return out
    }
    func once(_ all: [Item]) -> [Item] {
        var out: [Item] = []
        for i in all { if let k = out.firstIndex(where: { $0.key == i.key }) { let top = min(out[k].rect.minY, i.rect.minY); if i.label.count > out[k].label.count { out[k] = i }; out[k].rect.origin.y = top } else { out.append(i) } }
        return out
    }
    func size(_ l: [Item]) -> CGFloat { l.reduce(0) { $0 + $1.rect.width * $1.rect.height } }
    // a few small links in a side menu are not what the page is about
    let enough = win.width * win.height * 0.02
    let kinds = lists.filter { $0.key.contains("*") || $0.key.hasSuffix("/watch") }.values.flatMap(split).filter { once($0).count > 1 && size($0) > enough }
    var best = kinds.max { size($0) < size($1) } ?? []
    if once(best).count < 3, titles.count > 1, titles.count > once(best).count { best = titles }
    if best.isEmpty, rows.count > 1 { best = rows }
    // as he counts them: a row from left to right, then the next row
    let sorted = once(best).sorted { $0.rect.minY < $1.rect.minY }
    var lines: [[Item]] = []
    for i in sorted { if let f = lines.last?.first, i.rect.minY - f.rect.minY < 24, i.rect.minX != f.rect.minX { lines[lines.count - 1].append(i) } else { lines.append([i]) } }
    var all = lines.flatMap { $0.sorted { $0.rect.minX < $1.rect.minX } }
    if let word { all = all.filter { $0.label.lowercased().contains(word.lowercased()) } }
    return (host.replacingOccurrences(of: "^www\\.", with: "", options: .regularExpression), all)
}
func oneLine(_ i: Item) -> String { String(i.label.replacingOccurrences(of: "\n", with: " ").prefix(200)) }
func listItems() throws -> String {
    let p = try pageItems()
    return (["on: \(p.host)"] + p.items.prefix(30).enumerated().map { "\($0 + 1). \(oneLine($1))" }).joined(separator: "\n")
}
// item 3, item 1 unread. `on`: only on that site, so a page that changed meanwhile gets no click.
func clickItem(_ n: Int, word: String?, on: String?, wait: Double) throws -> String {
    try front()
    var why = "no list on this page"
    guard n >= 1, let it = try poll(wait, { () -> Item? in
        let p = try pageItems(word)
        if let on, p.host != on { why = "the page is \(p.host), not \(on)"; return nil }
        if p.items.count < n { why = p.items.isEmpty ? "no list on this page" : "only \(p.items.count) in the list"; return nil }
        return p.items[n - 1]
    }) else { throw Fail(msg: why) }
    try lock(it.e, also: it.label)
    let h = Hit(e: it.e, role: it.role, label: it.label, rect: frame(it.e) ?? it.rect, exact: true)
    var p = try reach(h)
    while try giveWay() { p = try reach(h) }
    // a list that re-sorted under the pointer is left alone
    let now = try pageItems(word).items
    guard now.count >= n, now[n - 1].key == it.key else { throw Fail(msg: "the list moved; nothing was clicked") }
    tag("Click number \(n)"); press(.left, p)
    return "clicked number \(n): \(oneLine(it).prefix(80))"
}
