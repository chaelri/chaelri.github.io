#!/bin/bash
# Reads Microsoft Teams on the web through Chrome (same Apple Events route as calendar-sync.sh).
#   teams-sync.sh            -> prints {"chats":[...]}            (the Chats list in the sidebar)
#   teams-sync.sh "<chat>"   -> clicks that chat, prints {"msgs":[{a,t,b}...]} (last 5 messages)
# Needs Chrome > View > Developer > Allow JavaScript from Apple Events. The Teams tab is kept open and reused.
CHAT="${1:-}"
JSF=$(mktemp /tmp/teams-sync-js.XXXXXX)
CLK=$(mktemp /tmp/teams-sync-click.XXXXXX)
if [ -z "$CHAT" ]; then
  cat > "$JSF" <<'EOF'
(()=>{const all=[...document.querySelectorAll('[role=treeitem][data-testid=list-item]')];if(!all.length)return '';const g=[...document.querySelectorAll('[role=treeitem]')].find(e=>e.getAttribute('aria-level')==='1'&&/^Chats(\n|$)/.test(e.innerText||''));const items=g?[...g.querySelectorAll('[data-testid=list-item]')]:all;const names=items.map(e=>(e.innerText||'').split('\n')[0].trim()).filter(Boolean).slice(0,12);return names.length?JSON.stringify({chats:names}):''})()
EOF
  echo "" > "$CLK"
else
  python3 -I - "$CHAT" "$JSF" "$CLK" <<'EOF'
import sys, json
name = json.dumps(sys.argv[1])
open(sys.argv[3], "w").write("(()=>{const n=%s;const it=[...document.querySelectorAll('[role=treeitem][data-testid=list-item]')].find(e=>(e.innerText||'').split('\\n')[0].trim()===n);if(!it)return 'nochat';it.click();return 'ok'})()" % name)
open(sys.argv[2], "w").write("(()=>{const n=%s;if(!document.title.includes(n.slice(0,24)))return '';let last='',lt='';const out=[];for(const e of document.querySelectorAll('[data-tid=chat-pane-item]')){const a=e.querySelector('[data-tid=message-author-name]');if(a)last=a.innerText.trim();const b=e.querySelector('[data-tid=chat-pane-message]');if(!b)continue;const tm=e.querySelector('time');if(tm&&tm.innerText.trim())lt=tm.innerText.trim();out.push({a:last,t:lt,b:b.innerText.trim().slice(0,400)})}return out.length?JSON.stringify({msgs:out.slice(-5)}):''})()" % name)
EOF
fi
RAW=$(osascript <<OSA 2>/dev/null
with timeout of 100 seconds
tell application "Google Chrome"
  set theTab to missing value
  repeat with w in windows
    repeat with t in tabs of w
      if URL of t contains "teams.cloud.microsoft" or URL of t contains "teams.microsoft.com" then set theTab to t
    end repeat
  end repeat
  if theTab is missing value then
    if (count of windows) = 0 then make new window
    set prevIdx to active tab index of front window
    tell front window to set theTab to make new tab with properties {URL:"https://teams.cloud.microsoft/v2/"}
    set active tab index of front window to prevIdx
  end if
  -- wait for the sidebar to load (up to 40s)
  repeat 40 times
    if (execute theTab javascript "document.querySelectorAll('[role=treeitem][data-testid=list-item]').length") as integer > 0 then exit repeat
    delay 1
  end repeat
  set clk to do shell script "cat $CLK"
  if clk is not "" then
    set c to execute theTab javascript clk
    if c is not "ok" then return ""
  end if
  set r to ""
  repeat 20 times
    set r to execute theTab javascript (do shell script "cat $JSF")
    if r is not "" then exit repeat
    delay 1
  end repeat
  return r
end tell
end timeout
OSA
)
rm -f "$JSF" "$CLK"
[ -z "$RAW" ] && { echo "no data" >&2; exit 1; }
printf '%s' "$RAW"
