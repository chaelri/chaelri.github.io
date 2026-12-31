#!/bin/sh
# End-to-end verification for Phases 1-3 (AX upgrades, SkyLight --bg, Chrome --cdp).
# Runs 100% in the background: never moves the hardware cursor and never steals focus.
cd "$(dirname "$0")/.." || exit 1
bad=0
T="${TMPDIR:-/tmp}"
FIX_SRC="$T/sky-bg-fixture.swift"
FIX_BIN="$T/sky-bg-fixture"
FIX_PID=""

cleanup() {
  [ -n "$FIX_PID" ] && kill "$FIX_PID" 2>/dev/null || true
  ./skydive cdp-close >/dev/null 2>&1 || true
  rm -f "$FIX_SRC" "$FIX_BIN" "$T/skydive-cdp-test.png"
}
trap cleanup EXIT

has() {
  n=$1; w=$2; shift 2
  r=$("$@" 2>&1)
  case "$r" in
    *"$w"*) echo "ok   $n" ;;
    *) bad=1; echo "FAIL $n: $r" | head -6 ;;
  esac
}

front_app() {
  osascript -e 'tell application "System Events" to get name of first application process whose frontmost is true' 2>/dev/null
}

mouse_pos() {
  swift -e 'import CoreGraphics; let p = CGEvent(source: nil)!.location; print("\(Int(p.x)),\(Int(p.y))")'
}

FRONT_BEFORE=$(front_app)
MOUSE_BEFORE=$(mouse_pos)

echo "=== 1. CLI, Checker, and Refusal Guards ==="
has "help lists --bg/--cdp/insert" "cdp-close" ./skydive
has "COMET_CHECKER blocks click" "read-only commands only" env COMET_CHECKER=1 ./skydive click "Send it"
has "bg blocks front" "REFUSED (requires_foreground)" ./skydive --bg front
has "bg blocks phone" "REFUSED (requires_foreground)" ./skydive --bg phone "Notes"

echo "=== 2. Phase 1 & 2: Native AppKit Covered Window (AX + SkyLight --bg) ==="
cat > "$FIX_SRC" <<'SWIFT'
import AppKit

final class AppDelegate: NSObject, NSApplicationDelegate {
    var win: NSPanel!
    var statusLabel: NSTextField!
    var check: NSButton!
    var input: NSTextField!
    var clicks = 0

    func applicationDidFinishLaunching(_ notification: Notification) {
        NSApp.setActivationPolicy(.accessory)
        win = NSPanel(
            contentRect: NSRect(x: 140, y: 140, width: 420, height: 340),
            styleMask: [.titled, .closable, .resizable, .nonactivatingPanel],
            backing: .buffered,
            defer: false
        )
        win.title = "Skydive BG Fixture"
        win.hidesOnDeactivate = false
        win.collectionBehavior = [.canJoinAllSpaces, .fullScreenAuxiliary]
        let cv = win.contentView!

        statusLabel = NSTextField(labelWithString: "Clicks: 0")
        statusLabel.frame = NSRect(x: 20, y: 290, width: 360, height: 24)
        cv.addSubview(statusLabel)

        let btn = NSButton(title: "Bump Counter", target: self, action: #selector(bump))
        btn.frame = NSRect(x: 20, y: 246, width: 150, height: 32)
        cv.addSubview(btn)

        let sendBtn = NSButton(title: "Send Now", target: self, action: #selector(bump))
        sendBtn.frame = NSRect(x: 185, y: 246, width: 120, height: 32)
        cv.addSubview(sendBtn)

        check = NSButton(checkboxWithTitle: "Auto Sync", target: self, action: #selector(toggled))
        check.frame = NSRect(x: 20, y: 208, width: 160, height: 24)
        cv.addSubview(check)

        input = NSTextField(frame: NSRect(x: 20, y: 166, width: 360, height: 28))
        input.placeholderString = "Note Box"
        cv.addSubview(input)

        let scroll = NSScrollView(frame: NSRect(x: 20, y: 20, width: 360, height: 130))
        scroll.hasVerticalScroller = true
        let tv = NSTextView(frame: NSRect(x: 0, y: 0, width: 340, height: 130))
        tv.string = (1...60).map { "Line \($0) of background scrollable content" }.joined(separator: "\n")
        scroll.documentView = tv
        cv.addSubview(scroll)

        // Order to the very back so it never steals focus or covers Charlie's active window.
        win.orderBack(nil)
    }

    @objc func bump() {
        clicks += 1
        statusLabel.stringValue = "Clicks: \(clicks)"
    }

    @objc func toggled() {
        statusLabel.stringValue = check.state == .on ? "Sync: ON" : "Sync: OFF"
    }
}

let app = NSApplication.shared
let del = AppDelegate()
app.delegate = del
app.run()
SWIFT

swiftc "$FIX_SRC" -o "$FIX_BIN" 2>/dev/null
"$FIX_BIN" >/dev/null 2>&1 &
FIX_PID=$!
sleep 0.9

FIX_APP="sky-bg-fixture"
has "bg read sees checkbox [off]" "Auto Sync [off]" env COMET_SIDE=1 ./skydive --app "$FIX_APP" read
has "bg click Send Now LOCKED" "LOCKED" env COMET_SIDE=1 ./skydive --app "$FIX_APP" click "Send Now"
has "bg click Bump Counter" "Bump Counter" env COMET_SIDE=1 ./skydive --app "$FIX_APP" click "Bump Counter"
has "bg click incremented counter" "Clicks: 1" env COMET_SIDE=1 ./skydive --app "$FIX_APP" read --text
# Pure SkyLight coordinate click on Bump Counter (bypasses AXPress!)
BUMP_XY=$(env COMET_SIDE=1 ./skydive --app "$FIX_APP" find "Bump Counter" | sed -n 's/.*center=\([0-9]*\),\([0-9]*\).*/\1 \2/p')
has "bg clickxy via SkyLight" "route=skylight" env COMET_SIDE=1 ./skydive --app "$FIX_APP" clickxy $BUMP_XY
has "SkyLight clickxy landed (Clicks: 2)" "Clicks: 2" env COMET_SIDE=1 ./skydive --app "$FIX_APP" read --text
has "bg checkbox toggle" "Auto Sync" env COMET_SIDE=1 ./skydive --app "$FIX_APP" click "Auto Sync"
has "bg read sees checkbox [on]" "Auto Sync [on]" env COMET_SIDE=1 ./skydive --app "$FIX_APP" read
has "bg set Note Box" "set and read back" env COMET_SIDE=1 ./skydive --app "$FIX_APP" set "Note Box" "hello"
has "bg insert AXSelectedText" "inserted and read back" env COMET_SIDE=1 ./skydive --app "$FIX_APP" insert "Note Box" " world"
has "bg scroll AppKit scrollbar" "route=ax_scrollbar" env COMET_SIDE=1 ./skydive --app "$FIX_APP" scroll down 300
kill "$FIX_PID" 2>/dev/null || true
wait "$FIX_PID" 2>/dev/null || true
FIX_PID=""

if [ "$(osascript -e 'application "Google Chrome" is running' 2>/dev/null)" = "true" ]; then
  has "bg real Chrome scroll refuses cleanly" "chromium_drops_background_scroll" env COMET_SIDE=1 ./skydive scroll down 200
fi

echo "=== 3. Phase 3: Background Chrome CDP E2E ==="
PAGE="file://$PWD/test/page.html"
has "bg open URL -> auto CDP" "(cdp)" env COMET_SIDE=1 ./skydive open "$PAGE"
has "cdp read" "button:" ./skydive --cdp read
has "cdp click Send it LOCKED" "LOCKED" ./skydive --cdp click "Send it"
has "cdp fill Write here" "filled and read back (cdp)" ./skydive --cdp fill "Write here" "hello from cdp"
has "cdp Enter in textarea LOCKED" "LOCKED" ./skydive --cdp key enter
has "cdp Enter allowed" "key enter (cdp)" ./skydive --cdp key enter --allow send
has "cdp saw ENTER SENT" "ENTER SENT" ./skydive --cdp wait "ENTER SENT"
has "cdp money refused in bg" "refused in background mode" ./skydive --cdp click "Pay now" --allow pay
has "cdp click Add one" "click AXButton" ./skydive --cdp click "Add one"
has "cdp read --new" "+ button: Fresh one" ./skydive --cdp read --new
has "cdp scroll down" "scrolled down (cdp)" ./skydive --cdp scroll down 400
has "cdp shot --grid" "1px = 1pt, cdp" ./skydive --cdp shot "$T/skydive-cdp-test.png" --grid
[ -s "$T/skydive-cdp-test.png" ] && echo "ok   cdp screenshot file exists" || { bad=1; echo "FAIL cdp screenshot empty"; }
has "cdp run multi-step sticky" "all steps passed" sh -c 'printf "%s\n" "open \"'"$PAGE"'\"" "read" "fill \"Full name\" \"Charlie BG\"" "assert \"Charlie BG\"" "scroll down 300" "done" | COMET_SIDE=1 ./skydive run'
has "cdp-close" "closed background Chrome" ./skydive cdp-close
sleep 0.3
LEFTOVER=$(pgrep -f "Skydive/bg-chrome" | wc -l | tr -d ' ')
[ "$LEFTOVER" = "0" ] && echo "ok   zero leftover bg-chrome processes" || { bad=1; echo "FAIL leftover bg-chrome: $LEFTOVER"; }

FRONT_AFTER=$(front_app)
MOUSE_AFTER=$(mouse_pos)
[ "$FRONT_BEFORE" = "$FRONT_AFTER" ] && echo "ok   frontmost app untouched ($FRONT_AFTER)" || { bad=1; echo "FAIL frontmost changed: $FRONT_BEFORE -> $FRONT_AFTER"; }
[ -n "$MOUSE_BEFORE" ] && [ "$MOUSE_BEFORE" = "$MOUSE_AFTER" ] && echo "ok   hardware cursor untouched ($MOUSE_AFTER)" || echo "note cursor moved during test ($MOUSE_BEFORE -> $MOUSE_AFTER)"

[ "$bad" = 0 ] && echo "ALL BG TESTS PASS"
exit "$bad"
