#!/usr/bin/env python3
"""Live TLW server for editing Comet's instants.json by hand (zero rebuild needed)."""
import atexit, html as _h, json, os, re, secrets, shutil, socket, subprocess, sys, threading, time
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

ROOT = os.path.dirname(os.path.abspath(__file__))
PORT = int(sys.argv[1]) if len(sys.argv) > 1 and sys.argv[1].isdigit() else 8824
NO_TUNNEL = "--no-tunnel" in sys.argv
REPO = os.path.abspath(os.path.join(ROOT, "..", "..", ".."))
SKY = os.path.join(REPO, "tools", "skydive", "skydive")
COMET_DIR = os.path.expanduser("~/Library/Application Support/Comet")
INSTANTS_PATH = os.path.join(COMET_DIR, "instants.json")
HEARD_PATH = os.path.join(COMET_DIR, "heard.jsonl")
AUDIT_JS = os.path.join(REPO, ".agents", "skills", "design-audit", "audit.js")

KEY = secrets.token_urlsafe(16)
LIVE = os.path.expanduser("~/bling/tlw-live.json")
LIVE_DIR = os.path.expanduser("~/bling/tlw-live")
LIVE_ITEM = os.path.join(LIVE_DIR, f"{os.getpid()}.json")
TUNNEL_PROC = None
VALID_TYPES = {"open", "skydive", "osascript", "shell", "reply"}


def normalize_instant(raw: str) -> str:
    t = raw.lower().strip(" ,.!?")
    t = re.sub(r"^((please|paki|okay|ok|sige|hey|uh+|um+|can you|could you|pwede bang?)[, ]+)+", "", t)
    t = re.sub(r"^i (?=(?:open|launch|go to|close|quit|mute|unmute|pause|play|skip|lock)\b)", "", t)
    t = re.sub(r"^mag[- ]?op[ei]n(?: ng| ang| yung)? ", "open ", t)
    t = re.sub(r"( (please|po|nga|naman|for me|muna))+$", "", t)
    return t.strip()


def load_instants():
    if not os.path.exists(INSTANTS_PATH):
        return []
    try:
        with open(INSTANTS_PATH, "r", encoding="utf-8") as f:
            data = json.load(f)
        return data if isinstance(data, list) else []
    except Exception:
        return []


def save_instants(items):
    os.makedirs(COMET_DIR, exist_ok=True)
    clean = []
    for i, item in enumerate(items):
        if not isinstance(item, dict):
            raise ValueError(f"Row {i + 1} must be an object.")
        pat = str(item.get("pattern", "")).strip()
        typ = str(item.get("type", "")).strip()
        act = str(item.get("action", "")).strip()
        app = str(item.get("app") or "").strip()
        rep = str(item.get("reply") or "").strip()
        if not pat:
            raise ValueError(f"Row {i + 1} needs a trigger phrase or pattern.")
        try:
            re.compile("^(" + pat + ")$")
        except re.error as e:
            raise ValueError(f"Invalid pattern on row {i + 1}: {e}")
        if typ not in VALID_TYPES:
            raise ValueError(f"Unsupported action type on row {i + 1}: {typ}")
        if not act:
            raise ValueError(f"Row {i + 1} needs an action value.")
        entry = {"pattern": pat, "type": typ, "action": act}
        if app:
            entry["app"] = app
        if rep:
            entry["reply"] = rep
        clean.append(entry)
    tmp = INSTANTS_PATH + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(clean, f, indent=2, ensure_ascii=False)
        f.write("\n")
    os.replace(tmp, INSTANTS_PATH)
    return clean


def recent_heard(limit=14):
    if not os.path.exists(HEARD_PATH):
        return []
    seen, out = set(), []
    try:
        with open(HEARD_PATH, "r", encoding="utf-8", errors="ignore") as f:
            lines = f.readlines()[-80:]
        for line in reversed(lines):
            try:
                obj = json.loads(line)
            except Exception:
                continue
            txt = str(obj.get("used") or obj.get("raw") or "").strip()
            norm = normalize_instant(txt)
            if not norm or norm in seen or len(norm) > 64:
                continue
            seen.add(norm)
            out.append({"raw": txt, "norm": norm})
            if len(out) >= limit:
                break
    except Exception:
        pass
    return out


def run_entry(entry):
    typ = entry.get("type", "")
    act = str(entry.get("action", "")).strip()
    rep = str(entry.get("reply") or "Done.").strip()
    if typ == "reply":
        return True, rep or act
    if typ == "open":
        p = subprocess.run([SKY, "open", act], capture_output=True, text=True, timeout=15)
        return p.returncode == 0, (p.stdout or p.stderr or rep).strip()
    if typ == "skydive":
        args = [SKY] + act.split()
        p = subprocess.run(args, capture_output=True, text=True, timeout=15)
        return p.returncode == 0, (p.stdout or p.stderr or rep).strip()
    if typ == "osascript":
        p = subprocess.run(["/usr/bin/osascript", "-e", act], capture_output=True, text=True, timeout=15)
        return p.returncode == 0, (p.stdout or p.stderr or rep).strip()
    if typ == "shell":
        p = subprocess.run(["/bin/zsh", "-c", act], capture_output=True, text=True, timeout=15)
        return p.returncode == 0, (p.stdout or p.stderr or rep).strip()
    return False, f"Unknown type: {typ}"


def port_in_use(port):
    for host in ("127.0.0.1", "::1"):
        try:
            with socket.create_connection((host, port), timeout=0.15):
                return True
        except OSError:
            pass
    return False


def bind_free_server(start_port):
    for p in range(start_port, start_port + 64):
        if port_in_use(p):
            continue
        try:
            srv = ThreadingHTTPServer(("0.0.0.0", p), partial(H, directory=ROOT))
            return srv, srv.server_address[1]
        except OSError:
            continue
    srv = ThreadingHTTPServer(("0.0.0.0", 0), partial(H, directory=ROOT))
    return srv, srv.server_address[1]


def lan_ip():
    try:
        s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        s.connect(("10.255.255.255", 1))
        return s.getsockname()[0]
    except OSError:
        return None


def stop_tunnel():
    global TUNNEL_PROC
    proc, TUNNEL_PROC = TUNNEL_PROC, None
    if not proc:
        return
    try:
        proc.terminate()
        proc.wait(timeout=2)
    except Exception:
        try:
            proc.kill()
        except Exception:
            pass


def cleanup_live():
    stop_tunnel()
    for p in (LIVE_ITEM,):
        try:
            if os.path.exists(p):
                os.remove(p)
        except Exception:
            pass
    try:
        if os.path.exists(LIVE) and json.load(open(LIVE)).get("pid") == os.getpid():
            os.remove(LIVE)
    except Exception:
        pass


class H(SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass

    def allowed(self):
        proxied = bool(self.headers.get("Cf-Connecting-Ip") or self.headers.get("X-Forwarded-For"))
        if not proxied and self.client_address[0] in ("127.0.0.1", "::1", "::ffff:127.0.0.1"):
            return True
        if f"tlw={KEY}" in (self.headers.get("Cookie") or ""):
            return True
        return f"k={KEY}" in self.path

    def end_headers(self):
        self.send_header("Set-Cookie", f"tlw={KEY}; Path=/; SameSite=Lax")
        super().end_headers()

    def send_json(self, code, obj):
        body = json.dumps(obj, ensure_ascii=False).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        if not self.allowed():
            self.send_error(403)
            return
        path = self.path.split("?")[0]
        if path == "/api/state":
            self.send_json(200, {
                "instants": load_instants(),
                "heard": recent_heard(),
                "path": INSTANTS_PATH,
            })
            return
        if path == "/audit.js" and os.path.isfile(AUDIT_JS):
            body = open(AUDIT_JS, "rb").read()
            self.send_response(200)
            self.send_header("Content-Type", "text/javascript; charset=utf-8")
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
            self.wfile.write(body)
            return
        super().do_GET()

    def do_POST(self):
        if not self.allowed():
            self.send_error(403)
            return
        path = self.path.split("?")[0]
        n = int(self.headers.get("Content-Length") or 0)
        try:
            body = json.loads(self.rfile.read(n) or b"{}")
        except Exception as e:
            self.send_json(400, {"ok": False, "error": f"Bad JSON: {e}"})
            return

        if path == "/api/instants":
            try:
                saved = save_instants(body.get("instants", []))
                self.send_json(200, {"ok": True, "instants": saved, "savedAt": time.strftime("%H:%M:%S")})
            except Exception as e:
                self.send_json(400, {"ok": False, "error": str(e)})
            return

        if path == "/api/test":
            phrase = str(body.get("phrase", ""))
            norm = normalize_instant(phrase)
            matches = []
            for idx, entry in enumerate(load_instants()):
                pat = entry.get("pattern", "")
                try:
                    if norm and re.search("^(" + pat + ")$", norm):
                        matches.append({"index": idx, "entry": entry})
                except re.error:
                    pass
            self.send_json(200, {"ok": True, "normalized": norm, "matches": matches})
            return

        if path == "/api/run":
            entry = body.get("entry")
            if not isinstance(entry, dict) or entry.get("type") not in VALID_TYPES:
                self.send_json(400, {"ok": False, "error": "Invalid entry."})
                return
            try:
                ok, out = run_entry(entry)
                self.send_json(200, {"ok": ok, "output": out[:400]})
            except Exception as e:
                self.send_json(500, {"ok": False, "error": str(e)})
            return

        self.send_error(404)


SRV, PORT = bind_free_server(PORT)
IP = lan_ip()

owners, pid, conv = [], os.getppid(), os.environ.get("TLW_CONV")
AGENT_NAMES = {"claude": "Claude", "codex": "Codex", "agy": "Gemini", "antigravity": "Gemini"}
while pid > 1 and len(owners) < 12:
    owners.append(pid)
    try:
        ppid, cmd = subprocess.run(["ps", "-o", "ppid=,command=", "-p", str(pid)], capture_output=True, text=True).stdout.strip().split(None, 1)
    except Exception:
        break
    if not conv:
        cm = re.search(r"--conversation\s+([A-Za-z0-9-]+)", cmd)
        if cm:
            conv = cm.group(1)
    base_cmd = os.path.basename(cmd.split()[0]).lower()
    if base_cmd in AGENT_NAMES:
        break
    pid = int(ppid)
else:
    owners = []

title = "Comet Instants"
try:
    m = re.search(r"<title[^>]*>(.*?)</title>", open(os.path.join(ROOT, "index.html"), encoding="utf-8", errors="ignore").read(), re.S | re.I)
    if m and m.group(1).strip():
        title = " ".join(_h.unescape(m.group(1)).split())
except Exception:
    pass

payload = {
    "url": f"http://{IP}:{PORT}/?k={KEY}" if IP else f"http://127.0.0.1:{PORT}/",
    "pid": os.getpid(),
    "name": "comet-instants",
    "title": title,
    "owners": owners,
    "keep": True,
    "at": int(time.time()),
}
if conv:
    payload["conv"] = conv


def write_live(data):
    if not data.get("url"):
        return
    os.makedirs(os.path.dirname(LIVE), exist_ok=True)
    os.makedirs(LIVE_DIR, exist_ok=True)
    with open(LIVE_ITEM, "w") as f:
        json.dump(data, f)
    with open(LIVE, "w") as f:
        json.dump(data, f)


def start_tunnel(port, base_payload):
    global TUNNEL_PROC
    cf_bin = shutil.which("cloudflared") or ("/opt/homebrew/bin/cloudflared" if os.path.exists("/opt/homebrew/bin/cloudflared") else None)
    if not cf_bin:
        return
    try:
        proc = subprocess.Popen(
            [cf_bin, "tunnel", "--url", f"http://127.0.0.1:{port}", "--no-autoupdate"],
            stdout=subprocess.PIPE,
            stderr=subprocess.STDOUT,
            text=True,
        )
        TUNNEL_PROC = proc
        found = False
        for line in proc.stdout:
            if not found:
                m = re.search(r"https://[a-zA-Z0-9-]+\.trycloudflare\.com", line)
                if m:
                    found = True
                    time.sleep(3)
                    tunnel_url = f"{m.group(0)}/?k={KEY}"
                    base_payload["url"] = tunnel_url
                    write_live(base_payload)
                    print(f"tunnel: {tunnel_url}", flush=True)
        proc.wait()
    except Exception:
        pass


write_live(payload)
atexit.register(cleanup_live)
print(f"local: http://127.0.0.1:{PORT}/", flush=True)
if IP:
    print(f"phone: http://{IP}:{PORT}/?k={KEY}", flush=True)
if not NO_TUNNEL:
    threading.Thread(target=start_tunnel, args=(PORT, payload), daemon=True).start()

try:
    SRV.serve_forever()
finally:
    stop_tunnel()
    SRV.server_close()
