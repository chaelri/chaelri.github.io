#!/usr/bin/env python3
"""Local Whisper Large v3 Turbo bridge for gulo.

Listens on 127.0.0.1:8188 (never bound to LAN directly):
  GET  /health      -> bridge + whisper-server status (plus tunnel URL if --tunnel)
  POST /warm        -> lazy-start/reuse shared whisper-server (:8178) in background
  POST /transcribe  -> 16 kHz mono PCM16 WAV -> {"text": "...", "lang": "...", "ms": 240}
  GET  /            -> also serves gulo static files locally (optional offline URL)

Reuses the Mac's existing whisper-server on port 8178 (shared with battery-island and Comet)
so ggml-large-v3-turbo-q5_0.bin (547 MB) is never loaded twice. If we spawned whisper-server
ourselves, we stop it after 30 min of inactivity so idle RAM stays ~10 MB.

Usage:
  python3 gulo/bridge.py             # local bridge (used by com.charlie.gulo-whisper LaunchAgent)
  python3 gulo/bridge.py --tunnel    # also start cloudflared quick tunnel for phone-mic mode
"""
import argparse
import atexit
import http.client
import json
import mimetypes
import os
import re
import secrets
import signal
import socket
import subprocess
import sys
import threading
import time
import urllib.parse
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

HERE = os.path.dirname(os.path.abspath(__file__))
MODEL = os.path.expanduser("~/whisper-models/ggml-large-v3-turbo-q5_0.bin")
VAD_MODEL = os.path.expanduser("~/whisper-models/ggml-silero-v5.1.2.bin")
WHISPER_PORT = 8178
IDLE_WHISPER_SECONDS = 1800  # 30 min before stopping a bridge-owned whisper-server

ALLOWED_STATIC = {
    "index.html", "words.js", "match.js", "voice.js",
    "sfx/hit.mp3", "sfx/pass.mp3", "sfx/tick.mp3", "sfx/time.mp3",
}

# Non-Latin scripts Whisper occasionally hallucinates on short Taglish utterances in auto mode.
NON_LATIN_RE = re.compile(r"[\u0400-\u04FF\u0600-\u06FF\u0900-\u097F\u3040-\u30FF\u4E00-\u9FFF\uAC00-\uD7AF]")
ALLOWED_ORIGIN_RE = re.compile(r"^(?:https://chaelri\.github\.io|http://(?:127\.0\.0\.1|localhost)(?::\d+)?)$")

whisper_lock = threading.Lock()
whisper_proc = None       # Only set if *this* bridge spawned whisper-server
last_activity = 0.0
tunnel_proc = None
tunnel_url = None
tunnel_token = secrets.token_urlsafe(24)


def find_bin(name):
    for d in ("/opt/homebrew/bin/", "/usr/local/bin/"):
        p = d + name
        if os.access(p, os.X_OK):
            return p
    return name


def whisper_healthy(timeout=0.35):
    try:
        conn = http.client.HTTPConnection("127.0.0.1", WHISPER_PORT, timeout=timeout)
        conn.request("GET", "/")
        resp = conn.getresponse()
        resp.read()
        conn.close()
        return resp.status in (200, 404, 405)
    except OSError:
        return False


def ensure_whisper(wait=True):
    """Reuse an already running whisper-server on :8178, or start our own."""
    global whisper_proc, last_activity
    last_activity = time.time()
    if whisper_healthy():
        return True
    with whisper_lock:
        if whisper_healthy():
            return True
        if not os.path.exists(MODEL):
            return False
        bin_path = find_bin("whisper-server")
        if not os.access(bin_path, os.X_OK):
            return False
        if whisper_proc is None or whisper_proc.poll() is not None:
            args = [
                bin_path,
                "-m", MODEL,
                "--host", "127.0.0.1",
                "--port", str(WHISPER_PORT),
                "-l", "auto",
                "-nt",
                "--prompt", " ",
            ]
            if os.path.exists(VAD_MODEL):
                args += ["--vad", "-vm", VAD_MODEL]
            whisper_proc = subprocess.Popen(
                args,
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
            )
    if not wait:
        return whisper_healthy()
    deadline = time.time() + 20.0
    while time.time() < deadline:
        if whisper_healthy():
            return True
        if whisper_proc is not None and whisper_proc.poll() is not None:
            return False
        time.sleep(0.15)
    return whisper_healthy()


def stop_owned_whisper():
    global whisper_proc
    with whisper_lock:
        p = whisper_proc
        whisper_proc = None
    if p is not None and p.poll() is None:
        p.terminate()
        try:
            p.wait(3)
        except subprocess.TimeoutExpired:
            p.kill()


def start_tunnel(port):
    global tunnel_proc, tunnel_url
    cf = find_bin("cloudflared")
    if not os.access(cf, os.X_OK):
        print("gulo-bridge: cloudflared not found, skipping --tunnel", file=sys.stderr, flush=True)
        return
    tunnel_proc = subprocess.Popen(
        [cf, "tunnel", "--url", f"http://127.0.0.1:{port}", "--no-autoupdate"],
        stdout=subprocess.PIPE,
        stderr=subprocess.STDOUT,
        text=True,
    )
    url_re = re.compile(r"https://[a-z0-9-]+\.trycloudflare\.com")

    def reader():
        global tunnel_url
        for line in tunnel_proc.stdout:
            m = url_re.search(line)
            if m and not tunnel_url:
                tunnel_url = m.group(0)
                print(f"gulo-bridge: tunnel ready {tunnel_url}", flush=True)

    threading.Thread(target=reader, daemon=True).start()


def stop_all():
    global tunnel_proc
    stop_owned_whisper()
    if tunnel_proc is not None and tunnel_proc.poll() is None:
        tunnel_proc.terminate()
        try:
            tunnel_proc.wait(2)
        except subprocess.TimeoutExpired:
            tunnel_proc.kill()
        tunnel_proc = None


def idle_reaper():
    while True:
        time.sleep(60)
        if whisper_proc is not None and whisper_proc.poll() is None:
            if last_activity and (time.time() - last_activity > IDLE_WHISPER_SECONDS):
                stop_owned_whisper()


def build_multipart(wav_bytes, language):
    boundary = "gulo-" + secrets.token_hex(8)
    fields = [
        ("response_format", "verbose_json"),
        ("temperature", "0.0"),
        ("temperature_inc", "0.0"),
        ("beam_size", "-1"),
        ("prompt", " "),
        ("language", language),
        ("no_language_probabilities", "true"),
    ]
    parts = []
    for k, v in fields:
        parts.append(
            f"--{boundary}\r\n"
            f'Content-Disposition: form-data; name="{k}"\r\n\r\n'
            f"{v}\r\n".encode("utf-8")
        )
    parts.append(
        f"--{boundary}\r\n"
        f'Content-Disposition: form-data; name="file"; filename="clip.wav"\r\n'
        f"Content-Type: audio/wav\r\n\r\n".encode("utf-8")
    )
    parts.append(wav_bytes)
    parts.append(f"\r\n--{boundary}--\r\n".encode("utf-8"))
    return boundary, b"".join(parts)


def call_whisper(wav_bytes, language):
    boundary, body = build_multipart(wav_bytes, language)
    conn = http.client.HTTPConnection("127.0.0.1", WHISPER_PORT, timeout=15)
    try:
        conn.request(
            "POST",
            "/inference",
            body=body,
            headers={
                "Content-Type": f"multipart/form-data; boundary={boundary}",
                "Content-Length": str(len(body)),
            },
        )
        resp = conn.getresponse()
        raw = resp.read()
        if resp.status != 200:
            raise RuntimeError(f"whisper-server HTTP {resp.status}")
        obj = json.loads(raw.decode("utf-8", errors="replace"))
        text = " ".join((obj.get("text") or "").split())
        lang = str(obj.get("language") or language)
        return text, lang
    finally:
        conn.close()


class Handler(BaseHTTPRequestHandler):
    server_version = "gulo-whisper"

    def log_message(self, *args):
        pass

    def is_proxied(self):
        return bool(
            self.headers.get("CF-Connecting-IP")
            or self.headers.get("X-Forwarded-For")
            or self.headers.get("X-Forwarded-Host")
        )

    def origin_ok(self):
        origin = self.headers.get("Origin", "")
        if not origin:
            return True
        return bool(ALLOWED_ORIGIN_RE.match(origin))

    def send_cors(self):
        origin = self.headers.get("Origin", "")
        if origin and ALLOWED_ORIGIN_RE.match(origin):
            self.send_header("Access-Control-Allow-Origin", origin)
            self.send_header("Vary", "Origin")
        self.send_header("Access-Control-Allow-Headers", "content-type, authorization, x-gulo-lang")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Private-Network", "true")

    def send_json(self, code, obj):
        body = json.dumps(obj).encode("utf-8")
        self.send_response(code)
        self.send_cors()
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def auth_ok(self):
        if not self.origin_ok():
            return False
        if self.is_proxied():
            auth = self.headers.get("Authorization", "")
            return secrets.compare_digest(auth, f"Bearer {tunnel_token}")
        return True

    def do_OPTIONS(self):
        if not self.origin_ok():
            self.send_response(403)
            self.end_headers()
            return
        self.send_response(204)
        self.send_cors()
        self.send_header("Access-Control-Max-Age", "600")
        self.end_headers()

    def do_GET(self):
        path = urllib.parse.urlsplit(self.path).path
        if path == "/health":
            if not self.origin_ok():
                return self.send_json(403, {"ok": False, "error": "origin"})
            info = {
                "ok": True,
                "model": "large-v3-turbo-q5_0",
                "modelExists": os.path.exists(MODEL),
                "whisperBin": os.access(find_bin("whisper-server"), os.X_OK),
                "warm": whisper_healthy(timeout=0.2),
            }
            # Only expose tunnel URL + bearer token to direct local Mac browser requests
            if not self.is_proxied() and tunnel_url:
                info["tunnel"] = tunnel_url
                info["token"] = tunnel_token
            return self.send_json(200, info)

        # Serve local gulo static files on localhost for optional zero-PNA/offline play
        if self.is_proxied():
            return self.send_json(404, {"error": "not found"})
        rel = "index.html" if path in ("/", "") else path.lstrip("/")
        if rel not in ALLOWED_STATIC:
            return self.send_json(404, {"error": "not found"})
        full = os.path.join(HERE, rel)
        if not os.path.isfile(full):
            return self.send_json(404, {"error": "not found"})
        ctype = mimetypes.guess_type(full)[0] or "application/octet-stream"
        if full.endswith(".js"):
            ctype = "text/javascript; charset=utf-8"
        elif full.endswith(".html"):
            ctype = "text/html; charset=utf-8"
        with open(full, "rb") as f:
            data = f.read()
        self.send_response(200)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(data)

    def do_POST(self):
        global last_activity
        path = urllib.parse.urlsplit(self.path).path
        if not self.auth_ok():
            return self.send_json(403, {"error": "forbidden"})

        if path == "/warm":
            last_activity = time.time()
            warm = whisper_healthy(timeout=0.2)
            if not warm:
                threading.Thread(target=ensure_whisper, args=(True,), daemon=True).start()
            return self.send_json(200, {"ok": True, "warm": warm})

        if path != "/transcribe":
            return self.send_json(404, {"error": "not found"})

        try:
            length = int(self.headers.get("Content-Length", "0"))
        except ValueError:
            length = 0
        if length <= 44 or length > 4_000_000:
            return self.send_json(400, {"error": "bad audio size"})

        wav = self.rfile.read(length)
        if not wav.startswith(b"RIFF"):
            return self.send_json(400, {"error": "expected WAV"})

        lang = (self.headers.get("X-Gulo-Lang") or "auto").strip().lower()
        if lang not in ("auto", "en", "tl"):
            lang = "auto"

        t0 = time.monotonic()
        if not ensure_whisper(wait=True):
            return self.send_json(503, {"error": "whisper-server unavailable"})

        try:
            text, detected = call_whisper(wav, lang)
            # If auto-detect produces non-Latin script on a short Taglish clip, retry once in English.
            if lang == "auto" and text and NON_LATIN_RE.search(text):
                text, detected = call_whisper(wav, "en")
            last_activity = time.time()
            ms = int((time.monotonic() - t0) * 1000)
            return self.send_json(200, {"text": text, "lang": detected, "ms": ms})
        except Exception as e:
            return self.send_json(502, {"error": str(e)})


def main():
    ap = argparse.ArgumentParser(description="Local Whisper Turbo bridge for gulo")
    ap.add_argument("--port", type=int, default=8188)
    ap.add_argument("--warm", action="store_true", help="Preload whisper-server immediately")
    ap.add_argument("--tunnel", action="store_true", help="Start cloudflared quick tunnel for phone mic")
    args = ap.parse_args()

    atexit.register(stop_all)
    signal.signal(signal.SIGTERM, lambda *_: sys.exit(0))
    signal.signal(signal.SIGINT, lambda *_: sys.exit(0))

    threading.Thread(target=idle_reaper, daemon=True).start()
    if args.warm:
        threading.Thread(target=ensure_whisper, args=(True,), daemon=True).start()
    if args.tunnel:
        start_tunnel(args.port)

    class ReuseThreadingHTTPServer(ThreadingHTTPServer):
        allow_reuse_address = True

    srv = ReuseThreadingHTTPServer(("127.0.0.1", args.port), Handler)
    print(f"gulo-bridge: listening on http://127.0.0.1:{args.port} (whisper-server :{WHISPER_PORT})", flush=True)
    try:
        srv.serve_forever()
    finally:
        srv.server_close()


if __name__ == "__main__":
    main()
