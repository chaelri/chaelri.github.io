#!/bin/bash
# Reads this week's events from Outlook on the web (same calendar as Teams) via Chrome,
# writes today + tomorrow to ~/bling/schedule.json. Needs Chrome > View > Developer > Allow JavaScript from Apple Events.
OUT="$HOME/bling/schedule.json"
JSF=$(mktemp /tmp/cal-sync-js.XXXXXX)
printf '%s' 'JSON.stringify([...document.querySelectorAll("[role=button][aria-label]")].map(e=>e.getAttribute("aria-label")).map(s=>{const m=s.match(/^(.*?), (\d{1,2}:\d\d [AP]M) to (\d{1,2}:\d\d [AP]M), [A-Za-z]+, ([A-Za-z]+) (\d+), (\d{4})/);return m?[m[1],m[2],m[3],m[4],m[5],m[6]]:null}).filter(Boolean))' > "$JSF"
URL="https://outlook.cloud.microsoft/calendar/view/week"
RAW=$(osascript <<OSA 2>/dev/null
tell application "Google Chrome"
  set theTab to missing value
  repeat with w in windows
    repeat with t in tabs of w
      if URL of t contains "outlook.cloud.microsoft/calendar" or URL of t contains "outlook.office.com/calendar" then set theTab to t
    end repeat
  end repeat
  set opened to false
  if theTab is missing value then
    if (count of windows) = 0 then make new window
    tell front window to set theTab to make new tab with properties {URL:"$URL"}
    set opened to true
    delay 9
  else
    set URL of theTab to "$URL"
    delay 5
  end if
  set r to execute theTab javascript (do shell script "cat $JSF")
  if opened then close theTab
  return r
end tell
OSA
)
rm -f "$JSF"
[ -z "$RAW" ] && { echo "no data" >&2; exit 1; }
printf '%s' "$RAW" | python3 -I -c '
import sys,json,datetime as d
ev=json.load(sys.stdin)
def mins(t):
    h,r=t.split(":");m,ap=r.split();h=int(h)%12+(12 if ap=="PM" else 0);return h*60+int(m)
mon={n:i for i,n in enumerate(["January","February","March","April","May","June","July","August","September","October","November","December"],1)}
today=d.date.today();days={}
for t,s,e,mo,dd,yy in ev:
    if t.startswith("Canceled"):continue
    k=d.date(int(yy),mon[mo],int(dd)).isoformat()
    days.setdefault(k,[])
    x={"s":mins(s),"e":mins(e),"t":t.strip()}
    if x not in days[k]:days[k].append(x)
keep=[today.isoformat(),(today+d.timedelta(days=1)).isoformat()]
out={"updated":int(__import__("time").time()),"days":[{"date":k,"events":sorted(days.get(k,[]),key=lambda z:z["s"])} for k in keep]}
open(sys.argv[1],"w").write(json.dumps(out))
' "$OUT" && cat "$OUT"
