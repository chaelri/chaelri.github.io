#!/usr/bin/env python3
"""Battery log report. Usage: battery-report.py [days=7]. Reads ~/bling/battery-log.jsonl."""
import json, os, sys, time, collections
days = float(sys.argv[1]) if len(sys.argv) > 1 else 7
rows = []
for line in open(os.path.expanduser("~/bling/battery-log.jsonl")):
    try: rows.append(json.loads(line))
    except ValueError: pass
rows = [r for r in rows if r["t"] >= time.time() - days * 86400]
fmt = lambda t: time.strftime("%a %H:%M", time.localtime(t))
dur = lambda s: f"{int(s//3600)}h{int(s%3600//60):02d}m"

print(f"== Lid-closed sessions (last {days:g} days) ==")
sess, cur = [], None
for r in rows:
    if r["lid"] and cur is None: cur = [r]
    elif r["lid"]: cur.append(r)
    elif cur: cur.append(r); sess.append(cur); cur = None
if cur: sess.append(cur)
for s in sess:
    a, b = s[0], s[-1]; secs = b["t"] - a["t"]
    if secs < 60: continue
    drain = [-r["w"] for r in s if r.get("w") is not None and not r["ac"]]
    avg = sum(drain) / len(drain) if drain else 0
    rate = (a["pct"] - b["pct"]) / (secs / 3600)
    flags = ("AC " if a["ac"] else "") + ("LPM " if a["lpm"] else "") + ("AlwaysOn" if a["awake"] else "")
    print(f"{fmt(a['t'])} -> {fmt(b['t'])}  {dur(secs)}  {a['pct']}% -> {b['pct']}%  {rate:+.1f}%/h  avg {avg:.1f}W  {flags}")
    cpu, hold = collections.Counter(), collections.Counter()
    for r in s:
        for p in r.get("top", []): cpu[p["n"]] += p["cpu"]
        for h in r.get("hold", []): hold[h] += 1
    if cpu: print("    busiest:", ", ".join(f"{n} ({c/len(s):.0f}% avg)" for n, c in cpu.most_common(3)))
    if hold: print("    holding awake:", ", ".join(f"{n} ({c}/{len(s)})" for n, c in hold.most_common(3)))

print("\n== Changes ==")
prev = None
for r in rows:
    if r["why"] != "tick":
        w = f"{r['w']:+.1f}W" if r.get("w") is not None else ""
        top = r.get("top", [{}])[0].get("n", "")
        print(f"{fmt(r['t'])}  {r['pct']:>3}%  {r['why']:<18} {w:>8}  {top}")
