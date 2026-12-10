# mac-toggle/ — Project Context for Claude

Firebase-driven remote for Charlie's MacBook Pro lock/sleep settings. Same
architecture as `autoclicker/` and `aircon/`, with macOS in place of the ESP32:
the phone writes to `/mac-toggle/desired`, a root LaunchDaemon reconciles the
machine and mirrors observed truth to `/mac-toggle/state`.

## Quick map

```
mac-toggle/
├── index.html    ← the live remote (GitHub Pages /mac-toggle/) — macOS System Settings look
├── README.md     ← install steps, per-row command table, RTDB security notes
└── agent/
    ├── mac-toggle.py               ← "firmware": RTDB SSE stream → reconcile → publish
    ├── com.chaelri.mactoggle.plist ← root LaunchDaemon (KeepAlive, logs to /var/log/mac-toggle.log)
    └── install.sh                  ← install | uninstall | set-admin-password
```

There is no `phone/` subdir — unlike the hardware projects there's no build doc to
host, so the remote itself lives at `index.html`.

## What to know before editing

- **The remote is ONE toggle on purpose** (rewritten 2026-07-30 at Charlie's
  request — the original settings-grid mirrored the whole macOS pane and he
  didn't want it). Never ↔ 5 minutes, both power sources moved together in a
  single `update()`. The agent still supports every key in `WRITABLE`; they're
  just not on the page. Don't re-add rows unless asked.
- **No Tailwind, no icon font on this page.** The grid version used Tailwind's
  `.hidden` on JS-created `<span class="material-symbols-outlined">` spinners, and
  the Google Material Symbols stylesheet's own `display:inline-block` beat it —
  every row's spinner stuck on. Plain CSS now; keep it that way.
- **Any value the UI sends must be in the agent's choice lists** (`SLEEP_CHOICES` /
  `LOCK_CHOICES`). Anything outside them is dropped — that's the security model,
  not a bug to work around.
- **The Mac is authoritative.** The UI paints from `/mac-toggle/state`, optimistically
  flips the control, and holds a 12 s pending window; if state doesn't echo the
  value it reverts and says "no response". Never make the UI its own source of truth.
- **Never write `/mac-toggle/state` from the phone**, and never let the agent react
  to its own `/state` echo — the SSE handler skips paths starting with `/state`
  specifically to avoid an infinite apply loop.
- **First run seeds, never applies.** Empty `/desired` → agent copies current
  machine state into it. Preserve that on any refactor; it's what makes installing safe.
- **Seed ONLY on a genuinely empty node.** `fb_get()` returns the `FETCH_FAILED`
  sentinel on error precisely so a network hiccup isn't mistaken for "empty
  database" — the original code seeded on any non-dict and re-seeded 17 times in
  one evening, which would silently overwrite a setting made while the Mac was
  offline. A bare string in `/desired` (a client aimed at the wrong path) is run
  as a command if it names one, then the object shape is restored.
- **Menu bar app is `menubar/`, a separate per-user LaunchAgent.** It reads
  `pmset` directly and writes only to Firebase — never let it call `pmset -c/-b`,
  it runs unprivileged and the daemon is the only writer. Build needs
  `swiftc -parse-as-library` (the source uses `@main`).
- **Untrusted input.** Everything from Firebase is hostile: list-args only, no
  `shell=True`, ints clamped to choice lists, `lockMessage` stripped of control
  chars and capped at 200. The DB is world-writable today (see README).
- **The jiggler rides the toggle, it is not its own switch.** While displaysleep
  is Never on both sources, a daemon thread taps F15 every 300 s via
  `sh_as_user(osascript …)` so `HIDIdleTime` keeps resetting — `pmset` alone keeps
  the display lit but leaves the idle counter climbing. Enable/disable is derived
  in `publish_state()` so `/state` can never disagree with the thread. Needs a
  manual Accessibility grant on `/usr/bin/osascript` (TCC; a daemon can't answer a
  prompt); `state.jiggleOk` carries whether the last tap landed and `state.jiggleAt`
  when, and the page says "blocked" rather than faking success.
- **The nudge fails silently — surface it, never infer it.** `pmset` being Never
  says nothing about whether the keystroke landed; the grant is on
  `/usr/bin/osascript` and macOS can drop it (it did on 2026-09-10, unnoticed for
  four days). The menu bar's nudge line reads `/mac-toggle/state` over the network
  for exactly this — it's the one thing the menu bar can't determine locally
  without actually sending a keypress. Don't "optimise" it back to a local check.
- **`keepAwake` is deliberately not a saved setting** — it's a held `caffeinate -dimsu`
  child process, so a crashed agent can't leave the Mac awake forever. Don't
  "simplify" it into `pmset displaysleep 0`.
- **Lid-closed awake rides the toggle too (2026-12-10).** `sync_lid()` in `publish_state()` sets
  `pmset -a disablesleep 1` while Always On is Never on both sources, 0 otherwise or on battery
  <= 10%. Published as `state.lidAwake`; the island phone remote shows it. Unlike `keepAwake`
  it persists if the agent dies, so turn Always On off (or `pmset -a disablesleep 0`) to undo.
- **Root daemon, user GUI.** `pmset` and `/Library/Preferences` writes need root;
  anything touching the window server (screen saver) goes through `sh_as_user()`
  → `launchctl asuser <uid> sudo -u <user>`. `CGSession` no longer exists on
  macOS 26 — `open -a ScreenSaverEngine` is the lock path.
- **`sysadminctl -screenLock` is per-user, both directions.** Reading it as root
  returns root's value (`off`), not Charlie's — that shipped as a bug on day one
  and made the remote report "Never" against a real "After 5 minutes". Keep both
  the status read and the write inside `sh_as_user()`. Unreadable → publish `null`,
  never a guessed default.
- **Not linked from the root hub page** on purpose: the RTDB path is unauthenticated,
  so don't advertise it publicly.
- Reinstall after editing the agent: `sudo ./install.sh` (it re-copies and kickstarts).

## Auto-loaded knowledge

- @../knowledge/mac-toggle/SUMMARY.md
