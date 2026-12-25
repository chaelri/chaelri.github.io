---
name: skydive
description: Control Chrome or any Mac app using Our Skydive (real OS-level clicks and typing via macOS Accessibility).
---

# Our Skydive (`/skydive`)

Use Our Skydive to complete the user's goal in Chrome or a Mac app.

1. Read `/Users/charliecayno/chaelri.github.io/tools/skydive/README.md` for the full command reference and rules.
2. Run `/Users/charliecayno/chaelri.github.io/tools/skydive/skydive` (or `skydive` if on `PATH`).
3. Work in the fast `read` -> `run ... done` loop:
   - Start with `skydive read` (or `skydive open "https://..."` / `skydive open AppName` first) to see headings, buttons, fields, and links.
   - Batch predictable steps in `skydive run <<'END' ... END`, ending with `read` and `done` (to clear the border).
   - Use `assert "<exact label>"` before any irreversible action, and `shot /tmp/a.png --grid` only when text is not enough.
4. Safety:
   - If a command outputs `Charlie pressed Esc`, stop immediately and ask what to do next.
   - Ask Charlie first before anything that sends, posts, deletes, buys, pays, submits, or changes account settings, unless his prompt already explicitly asks for that exact action.
   - Never type passwords or 2FA codes. Remind Charlie to keep hands off the mouse while it runs.
