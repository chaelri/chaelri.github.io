#!/bin/sh
# Lock, money dialog, text recognition, read --new, giving way, Stop, recipes. Real mouse, about 30s, hands off.
cd "$(dirname "$0")/.." || exit 1
bad=0; T="${TMPDIR:-/tmp}"; swiftc -O test/nudge.swift -o "$T/sky-nudge" 2>/dev/null; swiftc -O test/fakeclick.swift -o "$T/sky-fake" 2>/dev/null
sky(){ ./skydive --window "Skydive test" "$@" 2>&1; }
has(){ n=$1; w=$2; shift 2; r=$("$@" 2>&1); case "$r" in *"$w"*) echo "ok   $n";; *) bad=1; echo "FAIL $n: $r" | head -4;; esac; }
osascript -e "tell application \"Google Chrome\"
set w to make new window
set URL of active tab of w to \"file://$PWD/test/page.html\"
end tell" >/dev/null; sleep 1.3
has "click locked" LOCKED sky click "Send it"
has "clicktext locked" LOCKED sky clicktext "Send it"
xy=$(sky find "Send it" | sed -n 's/.*center=\([0-9]*\),\([0-9]*\).*/\1 \2/p')
has "clickxy locked" LOCKED sky clickxy $xy
sky fill "Write here" "hello" >/dev/null
has "enter locked" LOCKED sky key enter
has "nothing was sent" "not found" sky find "ENTER SENT"; has "still nothing" "not found" sky find "Delivered"
has "enter allowed" "key enter" sky key enter --allow send
has "it was sent" "ENTER SENT" sky find "ENTER SENT"
(sleep 1.8; screencapture -x "$T/sky-ask.png"; osascript -e 'tell application "System Events" to key code 36'; "$T/sky-fake") &
export SKYDIVE_ASK_SECS=5; has "money needs a real click" "did not allow" sky click "Pay now" --allow pay; wait
has "not paid" "not found" sky find PAID
has "ocr" "Painted button" sky ocr Painted
sky clicktext "Painted button" >/dev/null; has "canvas clicked" "Canvas ok" sky wait "Canvas ok"
sky read >/dev/null; sky click "Add one" >/dev/null
has "read --new" "+ button: Fresh one" sky read --new; has "read --new again" "nothing changed" sky read --new
(sleep 0.3; "$T/sky-nudge") &
r=$(printf '%s\n' '--window "Skydive test" click "Twin" --nth 1' 'click "Twin" --nth 2' 'click "Twin" --nth 1' 'click "Twin" --nth 2' 'click "Twin" --nth 1' 'click "Twin" --nth 2' | ./skydive run 2>&1); wait
case "$r" in *"all steps passed"*"for Charlie"*) echo "ok   gives way";; *) bad=1; echo "FAIL gives way: $r";; esac
touch ~/bling/skydive-stop; has "stop between commands" "pressed Stop" sky click "Twin" --nth 1
# recipe: do it once, save it, replay with another value
./skydive done
printf '%s\n' '--window "Skydive test" front' 'fill "Full name" "First Value"' 'wait "First Value"' done | ./skydive run >/dev/null 2>&1
has "save" "{who}" ./skydive save "zz test" --desc "test only" --param who="First Value"
has "listed" "zz-test: test only  [who]" ./skydive recipes
has "replay" "all steps passed" ./skydive do "zz test" who="Second Value"
has "new value used" "Second Value" sky find "Second Value"
has "unknown value refused" "has no" ./skydive do "zz test" whom="x"
./skydive forget "zz test" >/dev/null; has "forgotten" "no recipe" ./skydive do "zz test"
./skydive done
osascript -e 'tell application "Google Chrome" to close (every window whose title contains "Skydive test")'
[ $bad = 0 ] && echo "ALL PASS"; exit $bad
