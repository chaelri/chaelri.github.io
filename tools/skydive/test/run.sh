#!/bin/sh
# Real clicks on a local page: N full flows with Island in front first, then the refusal cases. Uses the mouse, so hands off (~8s per run).
cd "$(dirname "$0")/.." || exit 1
P="file://$PWD/test/page.html"; bad=0
sky(){ ./skydive --window "Skydive test" "$@" 2>&1; }
osascript -e "tell application \"Google Chrome\"
set w to make new window
set URL of active tab of w to \"$P\"
end tell" >/dev/null; sleep 1.5
i=0; while [ $i -lt "${1:-3}" ]; do i=$((i+1))
 osascript -e 'tell application "Google Chrome" to reload active tab of (first window whose title contains "Skydive test")'; sleep 0.8
 open -a "$HOME/Applications/Island.app"; sleep 0.8
 out=$(./skydive run < test/flow.txt 2>&1) || { bad=1; echo "$out" | tail -3; echo "FAIL run $i"; sky key esc >/dev/null; sky key esc >/dev/null; break; }
 echo "run $i: $(echo "$out" | tail -1)"
done
osascript -e 'tell application "Google Chrome" to reload active tab of (first window whose title contains "Skydive test")'; sleep 0.8
out=$(./skydive run < test/more.txt 2>&1) && echo "new actions: $(echo "$out" | tail -1)" || { bad=1; echo "$out" | head -20; echo "FAIL more.txt"; }
# a real Esc (not sent by skydive) must stop a run; a killed run must give the control border back
(sleep 1; osascript -e 'tell application "System Events" to key code 53') & 
printf -- '--window "Skydive test" hover "Twin" --nth 1\nsleep 4\nclick "Send it"\n' | ./skydive run >/tmp/sky-esc 2>&1; [ $? = 130 ] && echo "esc stops ok" || { bad=1; echo "FAIL esc"; cat /tmp/sky-esc; }
wait; sleep 0.6; pgrep -f 'skydive overlay' >/dev/null && { bad=1; echo "FAIL overlay stayed after esc"; } || echo "overlay gone after esc ok"
no(){ want=$1; shift; r=$(sky "$@"); case "$r" in *STOPPED*"$want"*) echo "refused ok: $*";; *) bad=1; echo "FAIL should refuse: $* -> $r";; esac; }
osascript -e 'tell application "Google Chrome" to reload active tab of (first window whose title contains "Skydive test")'; sleep 0.8
no "2 matches" click Twin
no "covered by" click "Hidden one"
no "not found" click "No such button" --wait 0.3
no "never opened" pickfile /etc/hosts
no "assert failed" assert "Twi" --wait 0.3
no "page is" url "other-page" --wait 0.3
case "$(sky read)" in *"button: "*Twin*) echo "read ok";; *) bad=1; echo "FAIL read";; esac
open -a "$HOME/Applications/Island.app"; sleep 0.8
sky shot /tmp/sky-test.png | grep -q "1px = 1pt" && echo "shot from Island ok" || { bad=1; echo "FAIL shot"; }
sky click Twin --nth 1 >/dev/null; no "no text box" type x
osascript -e 'tell application "Google Chrome" to close (every window whose title contains "Skydive test")'
[ $bad = 0 ] && echo "ALL PASS"; exit $bad
