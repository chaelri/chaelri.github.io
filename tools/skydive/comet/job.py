#!/usr/bin/env python3
"""Run a long command on its own and let Comet's partner show it.
usage: job.py "Short name" command args...      (or one quoted shell line)
Returns at once. The output goes to /tmp/comet-job-<id>.log; a "42%" or "3/10" in it becomes the progress bar."""
import json, os, re, signal, subprocess, sys, time
if len(sys.argv) < 3: sys.exit(__doc__)
label, cmd = sys.argv[1], sys.argv[2:]
at = int(time.time() * 1000); me = "job-%s-%d" % (re.sub(r"\W+", "_", label)[:40], at % 100000000)
home = os.path.expanduser("~/Library/Application Support/Comet/handoffs"); os.makedirs(home, exist_ok=True)
path, log = f"{home}/{me}.json", f"/tmp/comet-{me}.log"
if os.fork(): print(f"started, output in {log}"); sys.exit()
os.setsid(); null = os.open(os.devnull, os.O_RDWR); [os.dup2(null, i) for i in range(3)]
j = dict(id=me, kind="job", label=label, pid=os.getpid(), state="running", started=at, doing="Working on it", files=[])
def save(**k):
    j.update(k, updated=int(time.time() * 1000))
    with open(path + ".tmp", "w") as f: json.dump(j, f)
    os.replace(path + ".tmp", path)
for f in os.listdir(home):   # old finished ones
    if f.startswith("job-") and time.time() - os.path.getmtime(f"{home}/{f}") > 7 * 86400: os.remove(f"{home}/{f}")
save(); out = open(log, "wb")
p = subprocess.Popen(cmd[0] if len(cmd) == 1 else cmd, shell=len(cmd) == 1, stdin=null, stdout=out, stderr=subprocess.STDOUT, start_new_session=True)
def stop(*_):
    try: os.killpg(p.pid, signal.SIGTERM)
    except OSError: pass
    save(state="stopped", ended=int(time.time() * 1000)); os._exit(0)
signal.signal(signal.SIGTERM, stop)
while p.poll() is None:
    time.sleep(1)
    with open(log, "rb") as f: f.seek(max(0, os.path.getsize(log) - 4000)); t = f.read().decode("utf-8", "ignore")
    m = re.findall(r"(?<![\d.])(\d{1,3}(?:\.\d+)?) ?%", t)
    c = [(int(a), int(b)) for a, b in re.findall(r"(?<![\d/])(\d+)\s*/\s*(\d+)(?![\d/])", t) if 0 < int(b) <= 1_000_000 and 0 <= int(a) <= int(b)]
    if m and float(m[-1]) <= 100:
        save(done=float(m[-1]), total=100, unit="%")
    elif c:
        d, tot = c[-1]
        save(done=d, total=tot, unit="items", doing=f"{d} of {tot}")
    else:
        save()
ok = p.returncode == 0
save(state="done" if ok else "failed", ended=int(time.time() * 1000), doing="Finished" if ok else "Stopped by a problem", **({"done": 100, "total": 100, "unit": "%"} if ok else {"error": f"It ended with an error (code {p.returncode})."}))
