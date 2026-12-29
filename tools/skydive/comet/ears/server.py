#!/usr/bin/env python3
"""Voice check: Charlie goes through what Comet heard, and his corrections become overrides.

Reads heard.jsonl (written by heard.swift), appends to labels.jsonl, writes fixes.json (read by Fixes in heard.swift).
Only answers on this Mac. `server.py export` prints the checked clips as a test set.
"""
import collections, difflib, json, os, re, sys, threading, time
from datetime import datetime, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, urlparse

HERE = os.path.dirname(os.path.abspath(__file__))
HOME = os.environ.get("COMET_HOME") or os.path.expanduser("~/Library/Application Support/Comet")
LOG = os.path.expanduser("~/Library/Logs/Comet.log")
PORT = int(os.environ.get("EARS_PORT", 8791))
P = lambda n: os.path.join(HOME, n)
lock = threading.Lock()

def lines(name):
    out = []
    try:
        with open(P(name), encoding="utf-8") as f:
            for l in f:
                try: out.append(json.loads(l))
                except ValueError: pass
    except FileNotFoundError: pass
    return out

def append(name, row):
    fd = os.open(P(name), os.O_WRONLY | os.O_CREAT | os.O_APPEND, 0o600)
    with os.fdopen(fd, "a", encoding="utf-8") as f: f.write(json.dumps(row, ensure_ascii=False) + "\n")

def key(t): return " ".join(re.findall(r"[^\W_]+", t.lower()))

def said(t): return re.sub(r"\b(comment|komet|commet)\b", "comet", key(t))   # the words, not the commas or how the name is spelled

def labels():
    out = {}
    for l in lines("labels.jsonl"):
        if l["verdict"] == "undo": out.pop(l["id"], None)
        else: out[l["id"]] = l
    return out

def learn():
    """Whole sentences he corrected, and words that went wrong the same way in two or more clips."""
    items, lab = {i["id"]: i for i in lines("heard.jsonl")}, labels()
    off = set(json.load(open(P("fixes-off.json")))) if os.path.exists(P("fixes-off.json")) else set()
    fixed = [(items[k]["raw"], l["text"]) for k, l in lab.items() if l["verdict"] == "fixed" and k in items]
    good = [items[k]["raw"] for k, l in lab.items() if l["verdict"] == "right" and k in items]
    truth = [" " + key(t) + " " for t in good + [b for _, b in fixed]]
    whole = collections.defaultdict(collections.Counter); swaps = collections.defaultdict(collections.Counter)
    for raw, text in fixed:
        if len(raw.split()) >= 3: whole[key(raw)][text] += 1
        a, b = key(raw).split(), text.split()
        for op, i, j, k, m in difflib.SequenceMatcher(None, a, [key(x) for x in b], autojunk=False).get_opcodes():
            if op == "replace" and j - i <= 3 and m - k <= 3:
                swaps[" ".join(a[i:j])][" ".join(b[k:m]).strip(".,!?;:")] += 1
    goodkeys = {key(g) for g in good}
    # two words or fewer is what Whisper also writes for plain noise: never overrule those
    w = {k: c.most_common(1)[0][0] for k, c in whole.items() if len(c) == 1 and k not in goodkeys}
    # a wrong word he also really says stays alone; the name itself is Name.call's job, "comment" is a real word
    s = {k: c.most_common(1)[0][0] for k, c in swaps.items() if len(c) == 1 and sum(c.values()) >= 2 and k not in ("comment", "commit", "comit", "komet", "hey comment") and key(next(iter(c))) not in ("comet", "hey comet") and not any(f" {k} " in t for t in truth)}
    use = {"whole": {k: v for k, v in w.items() if k not in off}, "words": {k: v for k, v in s.items() if k not in off}}
    tmp = P("fixes.json.tmp")
    with open(tmp, "w", encoding="utf-8") as f: json.dump(use, f, ensure_ascii=False, indent=1)
    os.replace(tmp, P("fixes.json"))
    return [{"from": k, "to": v, "kind": kind, "on": k not in off} for kind, d in (("word", s), ("sentence", w)) for k, v in d.items()]

WHY = [("quiet unnamed drop", "Ignored: too quiet"), ("short unnamed drop", "Ignored: only one word"), ("room voice", "Ignored: took you for someone else"),
       ("room cooldown", "Ignored: thought you were talking to someone"), ("said to someone", "Ignored: thought it was for someone else"), ("eyes:", "Ignored: you were not facing the Mac"),
       ("busy quiet drop", "Ignored: it was busy"), ("said while busy", "Ignored: it was busy"), ("not for Comet", "Ignored: thought it was not for Comet"),
       ("unfinished", "Waited for the rest"), ("answered in", "Answered")]
def outcomes():
    """What became of each piece, from the lines Comet.log has right after it."""
    out = []
    try:
        with open(LOG, "rb") as f:
            f.seek(0, 2); f.seek(max(0, f.tell() - 1500000)); rows = f.read().decode("utf-8", "ignore").splitlines()[1:]
    except OSError: return out
    cur = None
    for r in rows:
        m = re.match(r"(\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d)Z (.*)", r)
        if not m: continue
        if re.match(r"called: (none|bare|direct|mid),", m[2]):
            cur = [datetime.fromisoformat(m[1]).replace(tzinfo=timezone.utc).timestamp(), ""]; out.append(cur)
        elif cur and not cur[1]:
            cur[1] = next((w for k, w in WHY if k in m[2]), "")
    return out

def first_run():
    """Start with what he already said to Comet by name, so there is something to check on day one."""
    if os.path.exists(P("heard.jsonl")) or not os.path.isdir(P("heard")): return
    clips, rows = {int(f[:-4]) for f in os.listdir(P("heard")) if re.fullmatch(r"\d{10}\.wav", f)}, []
    for l in open(LOG, encoding="utf-8", errors="ignore"):
        m = re.match(r"(\S+)Z called: heard: (.+)", l)
        if not m or not re.search(r"\b(comet|komet|comment|commit)\b", m[2], re.I) or len(m[2].split()) > 40: continue
        t = int(datetime.fromisoformat(m[1]).replace(tzinfo=timezone.utc).timestamp())
        c = next((t + d for d in (0, -1, 1) if t + d in clips), None)
        if c is None: continue
        clips.discard(c)
        n = (os.path.getsize(P(f"heard/{c}.wav")) - 44) / 32000
        rows.append({"id": str(c), "t": c, "raw": m[2].strip(), "used": m[2].strip(), "how": "sent", "who": "", "secs": n})
    for r in rows: append("heard.jsonl", r)

def tidy():
    """Pieces nobody checked in two weeks go, so the log does not eat the disk. Only the log's own files."""
    items, lab, old = lines("heard.jsonl"), labels(), time.time() - 14 * 86400
    gone = {i["id"] for i in items if i["t"] < old and i["id"] not in lab}
    if not gone: return
    tmp = P("heard.jsonl.tmp")
    with open(tmp, "w", encoding="utf-8") as f:
        for i in lines("heard.jsonl"):
            if i["id"] not in gone: f.write(json.dumps(i, ensure_ascii=False) + "\n")
    os.replace(tmp, P("heard.jsonl")); os.chmod(P("heard.jsonl"), 0o600)
    for g in gone:
        try: os.remove(P(f"heard/{g}.wav"))
        except OSError: pass

def listing(view, everyone, before):
    items, lab = lines("heard.jsonl"), labels()
    mine = lambda i: everyone or i["id"] in lab or i.get("who") not in ("other", "karla") or i.get("sure", 0) >= .5
    n = collections.Counter(l["verdict"] for l in lab.values())
    rows = [i for i in items if mine(i) and (i["id"] in lab) == (view == "done")]
    todo = len([i for i in items if mine(i) and i["id"] not in lab])
    rows = sorted((i for i in rows if not before or i["t"] < before), key=lambda i: -i["t"])
    page, outs, by = rows[:30], outcomes(), {i["id"]: i for i in items}
    # right counts what Comet ended up with, so a mistake it has learned is no longer held against it
    good = sum(l["verdict"] == "right" or l["verdict"] == "fixed" and k in by and said(l["text"]) == said(by[k]["used"]) for k, l in lab.items())
    for i in page:
        i["label"] = lab.get(i["id"])
        near = min(outs, key=lambda o: abs(o[0] - i["t"]), default=None) if i["how"] == "sent" else None
        i["why"] = {"overheard": "Not picked up: it did not hear “Comet”", "cancelled": "Dropped while it was being written down"}.get(i["how"]) or (near[1] if near and abs(near[0] - i["t"]) <= 2 else "")
    return {"items": page, "more": len(rows) > 30, "todo": todo, "right": good, "fixed": n["right"] + n["fixed"] - good, "notme": n["notme"], "on": not os.path.exists(P("heard-off"))}

class H(BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def ok(self): return self.headers.get("Host", "") in (f"127.0.0.1:{PORT}", f"localhost:{PORT}")   # no other website may point its name here
    def out(self, body, kind="application/json", code=200):
        b = body if isinstance(body, bytes) else json.dumps(body, ensure_ascii=False).encode()
        self.send_response(code); self.send_header("Content-Type", kind); self.send_header("Content-Length", str(len(b)))
        self.send_header("Cache-Control", "no-store"); self.end_headers(); self.wfile.write(b)
    def do_GET(self):
        if not self.ok(): return self.out({}, code=403)
        u = urlparse(self.path); q = {k: v[0] for k, v in parse_qs(u.query).items()}
        if u.path == "/": return self.out(open(os.path.join(HERE, "index.html"), "rb").read(), "text/html; charset=utf-8")
        m = re.fullmatch(r"/clip/(\d+)\.wav", u.path)
        if m and os.path.exists(P(f"heard/{m[1]}.wav")): return self.out(open(P(f"heard/{m[1]}.wav"), "rb").read(), "audio/wav")
        if u.path == "/api/live":   # asked twice a second, so nothing heavy: the words so far, and whether the log grew
            try: j = json.load(open(P("heard-live.json")))
            except (OSError, ValueError): j = {"text": "", "t": 0}
            size = os.path.getsize(P("heard.jsonl")) if os.path.exists(P("heard.jsonl")) else 0
            return self.out({"text": j["text"] if time.time() - j["t"] < 20 else "", "rev": size})
        with lock:
            if u.path == "/api/items": return self.out(listing(q.get("view", "todo"), q.get("all") == "1", float(q.get("before") or 0)))
            if u.path == "/api/learned": return self.out(learn())
        self.out({}, code=404)
    def do_POST(self):
        if not self.ok() or self.headers.get("Content-Type") != "application/json": return self.out({}, code=403)
        j = json.loads(self.rfile.read(min(int(self.headers.get("Content-Length") or 0), 20000)) or b"{}")
        with lock:
            if self.path == "/api/label" and re.fullmatch(r"\d+", str(j.get("id"))) and j.get("verdict") in ("right", "fixed", "notme", "undo"):
                append("labels.jsonl", {"id": j["id"], "verdict": j["verdict"], "text": str(j.get("text", "")).strip(), "t": time.time()}); learn(); return self.out({"ok": True})
            if self.path == "/api/rule":
                off = set(json.load(open(P("fixes-off.json")))) if os.path.exists(P("fixes-off.json")) else set()
                (off.discard if j["on"] else off.add)(j["from"])
                with open(P("fixes-off.json"), "w") as f: json.dump(sorted(off), f)
                return self.out(learn())
            if self.path == "/api/recording":
                if j["on"]:
                    if os.path.exists(P("heard-off")): os.remove(P("heard-off"))
                else: open(P("heard-off"), "w").close()
                return self.out({"ok": True})
        self.out({}, code=404)

if __name__ == "__main__":
    if sys.argv[1:] == ["export"]:
        items = {i["id"]: i for i in lines("heard.jsonl")}
        for k, l in labels().items():
            if l["verdict"] != "notme" and k in items: print(json.dumps({"wav": P(f"heard/{k}.wav"), "text": l["text"] or items[k]["raw"], "heard": items[k]["raw"]}, ensure_ascii=False))
        sys.exit()
    first_run(); tidy(); learn()
    ThreadingHTTPServer(("127.0.0.1", PORT), H).serve_forever()
