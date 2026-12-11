#!/usr/bin/env python3
"""Siri -> Mac Claude bridge (same Wi-Fi only).

The "Ask Island" Shortcut POSTs the spoken question to /ask; Claude runs on the Mac
(with cic) and the answer comes back as plain text for Siri to read. Answers that
take longer than WAIT seconds keep running; "What did Island say" GETs /latest later.

Token: ~/bling/secrets/siri-bridge-token, sent as ?t= on every call.
"""
import hmac, json, os, subprocess, tempfile, threading, time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlparse, parse_qs

PORT = 8797
WAIT = 20            # seconds Siri waits before "still working"
FOLLOW_UP = 15 * 60  # questions within this window continue the same Claude chat
HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.dirname(os.path.dirname(HERE))
TOKEN = open(os.path.expanduser("~/bling/secrets/siri-bridge-token")).read().strip()
CLAUDE = os.path.expanduser("~/.local/bin/claude")
STYLE = ("You are answering through Siri: your reply is read aloud on Charlie's iPhone. "
         "Reply in English, plain spoken sentences, no markdown, no lists, no code, no URLs. "
         "Keep it to 1-3 short sentences unless he asks for detail. "
         "You can use Claude in Chrome and the Mac to do the work first. "
         "His message is Siri dictation and is often mis-heard, especially Tagalog/Taglish and tech words: "
         "read it by sound, not spelling (e.g. 'DCI', 'CIC', 'CAC', 'see I see', 'sick' = cic = Claude in Chrome; "
         "'TLW', 'tea LW' = tlw; 'Carla' = Karla; garbled Filipino words = the closest Tagalog that makes sense). "
         "Act on the most likely meaning. If two readings lead to different actions, or the action is risky "
         "(sending, deleting, buying, posting), do nothing and ask one short question naming your best guess.")

WHISPER_MODEL = os.path.expanduser("~/whisper-models/ggml-large-v3-turbo-q5_0.bin")
# Biases Whisper toward his words; Taglish stays as spoken.
WHISPER_HINT = "Claude in Chrome, cic, tlw, Karla, island, YouTube, Taglish: buksan mo, i-play, paki, ano, sige."


def transcribe(audio):
    with tempfile.TemporaryDirectory() as d:
        src, wav = os.path.join(d, "in"), os.path.join(d, "in.wav")
        open(src, "wb").write(audio)
        subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", src, "-ar", "16000", "-ac", "1", wav], check=True, timeout=60)
        out = subprocess.run(["whisper-cli", "-m", WHISPER_MODEL, "-f", wav, "-l", "auto", "-nt", "-np",
                              "--prompt", WHISPER_HINT], capture_output=True, text=True, timeout=120)
        return " ".join(out.stdout.split()).strip()


lock = threading.Lock()
job = {"q": "", "answer": "", "running": False, "done_at": 0, "session": None, "seen": True}


def run(q):
    args = [CLAUDE, "-p", "--chrome", "--dangerously-skip-permissions", "--output-format", "json",
            "--append-system-prompt", STYLE]
    if job["session"] and time.time() - job["done_at"] < FOLLOW_UP:
        args += ["--resume", job["session"]]
    try:
        out = subprocess.run(args + [q], cwd=REPO, capture_output=True, text=True, timeout=30 * 60)
        data = json.loads(out.stdout or "{}")
        answer = (data.get("result") or out.stderr.strip()[-300:] or "Claude gave no answer.").strip()
        session = data.get("session_id")
    except subprocess.TimeoutExpired:
        answer, session = "Claude took over 30 minutes and I stopped it.", None
    except Exception as e:
        answer, session = f"Something broke on the Mac: {e}", None
    with lock:
        job.update(answer=answer, running=False, done_at=time.time(), session=session or job["session"])
        if not job["seen"]:  # Siri already said "still working": tell him it's ready
            subprocess.Popen(["swift", os.path.join(REPO, "battery-island/push.swift"), "Claude",
                              answer[:180] + " (say: What did Island say)", "siri"], cwd=REPO)


def ask(q):
    with lock:
        if job["running"]:
            return "Claude is still busy with: " + job["q"] + ". Say What did Island say in a bit."
        job.update(q=q, answer="", running=True, seen=True)
    t = threading.Thread(target=run, args=(q,), daemon=True)
    t.start()
    t.join(WAIT)
    with lock:
        if job["running"]:
            job["seen"] = False
            return "Claude is still working on it. I'll notify you, then say What did Island say."
        return job["answer"]


def latest():
    with lock:
        if job["running"]:
            return "Still working on: " + job["q"]
        if not job["answer"]:
            return "No Claude answer yet."
        job["seen"] = True
        return job["answer"]


class H(BaseHTTPRequestHandler):
    def reply(self, code, text, ctype="text/plain; charset=utf-8"):
        body = text.encode() if isinstance(text, str) else text
        self.send_response(code)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def authed(self):
        t = parse_qs(urlparse(self.path).query).get("t", [""])[0]
        return hmac.compare_digest(t, TOKEN)

    def do_GET(self):
        path = urlparse(self.path).path
        if not self.authed():
            return self.reply(403, "Wrong token.")
        if path == "/latest":
            return self.reply(200, latest())
        names = {"/install/ask": "Ask Island", "/install/update": "What did Island say", "/install/talk": "Talk to Island"}
        if path in names:
            name = names[path]
            with open(os.path.join(HERE, "build", name + ".shortcut"), "rb") as f:
                data = f.read()
            self.send_response(200)
            self.send_header("Content-Type", "application/octet-stream")
            self.send_header("Content-Disposition", f'attachment; filename="{name}.shortcut"')
            self.send_header("Content-Length", str(len(data)))
            self.end_headers()
            return self.wfile.write(data)
        self.reply(404, "Not found.")

    def do_POST(self):
        if not self.authed():
            return self.reply(403, "Wrong token.")
        path = urlparse(self.path).path
        raw = self.rfile.read(int(self.headers.get("Content-Length") or 0))
        if path == "/ask-audio":
            open("/tmp/siri-last-audio", "wb").write(raw)
            print("audio:", self.headers.get("Content-Type"), len(raw), raw[:64], flush=True)
            try:
                q = transcribe(raw)
            except Exception as e:
                return self.reply(200, f"I couldn't transcribe that: {e}")
            print("heard:", q, flush=True)
            return self.reply(200, ask(q) if q else "I didn't hear anything.")
        if path != "/ask":
            return self.reply(404, "Not found.")
        try:
            q = json.loads(raw).get("q", "")
        except Exception:
            q = raw.decode(errors="ignore")
        q = str(q).strip()
        self.reply(200, ask(q) if q else "I didn't catch a question.")

    def log_message(self, fmt, *a):
        print(time.strftime("%H:%M:%S"), self.address_string(), urlparse(self.path).path, flush=True)


if __name__ == "__main__":
    ThreadingHTTPServer(("0.0.0.0", PORT), H).serve_forever()
