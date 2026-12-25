#!/usr/bin/env python3
import subprocess
"""tlw server: serves a folder and takes Charlie's pick from the page.

usage: python3 tools/tlw/serve.py <folder> [port] [--keep]

GET  /tlw.js  -> the pick/comment/submit widget (this folder's tlw.js)
POST /submit  -> writes <folder>/answer.json, prints ANSWER, then EXITS
                 (Claude must start this with run_in_background so the exit
                 notifies it; --keep stays up after a submit)
"""
import atexit, json, os, re, secrets, shutil, socket, sys, threading, time
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from functools import partial

ROOT = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else ".")
PORT = int(sys.argv[2]) if len(sys.argv) > 2 else 8820
WIDGET = os.path.join(os.path.dirname(os.path.abspath(__file__)), "tlw.js")


# The phone reaches the page over the home Wi-Fi. Anyone else on the network
# needs the key: it comes in the link (?k=) once, then rides a cookie.
KEY = secrets.token_urlsafe(16)
LIVE = os.path.expanduser("~/bling/tlw-live.json")
LIVE_DIR = os.path.expanduser("~/bling/tlw-live")
LIVE_ITEM = os.path.join(LIVE_DIR, f"{os.getpid()}.json")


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
    try:
        if os.path.exists(LIVE_ITEM):
            os.remove(LIVE_ITEM)
    except Exception:
        pass
    try:
        if os.path.exists(LIVE) and json.load(open(LIVE)).get("pid") == os.getpid():
            os.remove(LIVE)
    except Exception:
        pass


def lan_ip():
    try:
        s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        s.connect(("10.255.255.255", 1))  # picks the Wi-Fi address, sends nothing
        return s.getsockname()[0]
    except OSError:
        return None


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

    def do_GET(self):
        if not self.allowed():
            self.send_error(403)
            return
        if self.path.split("?")[0] == "/tlw.js":
            prefix = f"window.TLW_AGENT={json.dumps(AGENT)};\n".encode("utf-8") if AGENT else b""
            body = prefix + open(WIDGET, "rb").read()
            self.send_response(200)
            self.send_header("Content-Type", "text/javascript; charset=utf-8")
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
            self.wfile.write(body)
            return
        range_hdr = self.headers.get("Range")
        path = self.translate_path(self.path)
        if range_hdr and os.path.isfile(path) and range_hdr.startswith("bytes="):
            size = os.path.getsize(path)
            spec = range_hdr[6:].split(",")[0].strip()
            start_s, _, end_s = spec.partition("-")
            start = int(start_s) if start_s else 0
            end = int(end_s) if end_s else size - 1
            end = min(end, size - 1)
            if start > end or start >= size:
                self.send_error(416)
                return
            length = end - start + 1
            self.send_response(206)
            self.send_header("Content-Type", self.guess_type(path))
            self.send_header("Accept-Ranges", "bytes")
            self.send_header("Content-Range", f"bytes {start}-{end}/{size}")
            self.send_header("Content-Length", str(length))
            self.end_headers()
            with open(path, "rb") as f:
                f.seek(start)
                self.wfile.write(f.read(length))
            return
        super().do_GET()

    def do_POST(self):
        if not self.allowed():
            self.send_error(403)
            return
        if self.path != "/submit":
            self.send_error(404)
            return
        n = int(self.headers.get("Content-Length") or 0)
        data = json.loads(self.rfile.read(n) or b"{}")
        data["at"] = time.strftime("%Y-%m-%d %H:%M:%S")
        with open(os.path.join(ROOT, "answer.json"), "w") as f:
            json.dump(data, f, indent=2, ensure_ascii=False)
        try:
            ans_dir = os.path.expanduser("~/bling/tlw-answers")
            os.makedirs(ans_dir, exist_ok=True)
            ans_path = os.path.join(ans_dir, f"{os.getpid()}-{int(time.time() * 1000)}.json")
            with open(ans_path, "w") as f:
                json.dump({"conv": CONV, "owners": OWNERS, "picked": data.get("picked") or [], "comment": data.get("comment") or ""}, f)
        except Exception:
            pass
        print("ANSWER", json.dumps(data, ensure_ascii=False), flush=True)
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.end_headers()
        self.wfile.write(b'{"ok":true}')
        self.wfile.flush()
        # Exit after the answer: Claude runs this as a background job, and the
        # job ending is what wakes Claude to respond (no polling, no waiting).
        if not KEEP:
            cleanup_live()
            threading.Thread(target=SRV.shutdown, daemon=True).start()


KEEP = "--keep" in sys.argv
NO_TUNNEL = "--no-tunnel" in sys.argv
TUNNEL_PROC = None
CONV, OWNERS, AGENT = None, [], (os.environ.get("TLW_AGENT") or "").strip()
SRV, PORT = bind_free_server(PORT)
IP = lan_ip()

# Ancestor pids, so the island shows the bar only in the chat that started this page.
# Stop at the chat's own claude/codex process: higher ones (VS Code, Terminal) are shared by every chat.
owners, pid, conv = [], os.getppid(), os.environ.get("TLW_CONV")
AGENT_NAMES = {"claude": "Claude", "codex": "Codex", "agy": "Gemini", "antigravity": "Gemini"}
while pid > 1 and len(owners) < 12:
    owners.append(pid)
    try: ppid, cmd = subprocess.run(["ps", "-o", "ppid=,command=", "-p", str(pid)], capture_output=True, text=True).stdout.strip().split(None, 1)
    except Exception: break
    if not conv:
        cm = re.search(r"--conversation\s+([A-Za-z0-9-]+)", cmd)
        if cm: conv = cm.group(1)
    base_cmd = os.path.basename(cmd.split()[0]).lower()
    if base_cmd in AGENT_NAMES:
        if not AGENT: AGENT = AGENT_NAMES[base_cmd]
        break
    pid = int(ppid)
else:
    owners = []

# The island names the page by its <title> (falls back to the folder name).
title = os.path.basename(ROOT).replace("-", " ").capitalize()
try:
    import html as _h
    m = re.search(r"<title[^>]*>(.*?)</title>", open(os.path.join(ROOT, "index.html"), encoding="utf-8", errors="ignore").read(), re.S | re.I)
    if m and m.group(1).strip(): title = " ".join(_h.unescape(m.group(1)).split())
except Exception: pass

CONV, OWNERS = conv, owners
payload = {"url": f"http://{IP}:{PORT}/?k={KEY}" if IP else "", "pid": os.getpid(), "name": os.path.basename(ROOT), "title": title, "owners": owners, "keep": KEEP, "at": int(time.time())}
if conv: payload["conv"] = conv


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
if IP:
    print(f"phone: http://{IP}:{PORT}/?k={KEY}", flush=True)
if not NO_TUNNEL:
    threading.Thread(target=start_tunnel, args=(PORT, payload), daemon=True).start()

try:
    SRV.serve_forever()
finally:
    stop_tunnel()
    SRV.server_close()
