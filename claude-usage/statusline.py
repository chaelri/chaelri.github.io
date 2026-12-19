#!/usr/bin/env python3
"""Claude Code statusLine hook: writes ~/bling/usage.json from the rate_limits Claude Code hands us.
No keychain access, so macOS never asks for a password. The island reads usage.json."""
import json, os, sys, time, datetime

def ms(v):
    if v is None: return None
    if isinstance(v, (int, float)): return v * 1000 if v < 1e11 else v
    try: return datetime.datetime.fromisoformat(str(v).replace("Z", "+00:00")).timestamp() * 1000
    except Exception: return None

def pct(w):
    if not isinstance(w, dict): return None
    p = w.get("used_percentage", w.get("utilization"))
    return None if p is None else float(p)

try: data = json.load(sys.stdin)
except Exception: sys.exit(0)
rl = data.get("rate_limits") or {}
rows = []
def add(kind, label, w):
    p = pct(w)
    if p is None: return
    row = {"kind": kind, "label": label, "percent": p}
    r = ms(w.get("resets_at"))
    if r: row["resetsAt"] = r
    rows.append(row)
add("session", "Session · 5 hr", rl.get("five_hour"))
add("weekly_all", "Weekly · all models", rl.get("seven_day"))
for m in rl.get("model_scoped") or []:
    name = m.get("display_name") or ""
    if "fable" in name.lower(): continue
    add("weekly_model", "Weekly · " + name, m)
if rows:
    path = os.path.expanduser("~/bling/usage.json")
    tmp = path + ".tmp"
    with open(tmp, "w") as f: json.dump({"at": time.time() * 1000, "limits": rows}, f)
    os.replace(tmp, path)
    print(" · ".join("%s %d%%" % (r["label"].split(" · ")[0], r["percent"]) for r in rows[:2]))
