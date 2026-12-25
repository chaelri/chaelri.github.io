# Our Skydive

Real OS-level clicks and typing on the Mac. Coordinates come from macOS Accessibility, never from eyeballing a screenshot.

Build: `./build.sh`. Test: `test/run.sh 3` (moves the real mouse, hands off).

```
./skydive find "Attach"                      # list matches with exact coordinates, no click
./skydive click "Attach a file"              # fails if missing, ambiguous, or covered
./skydive shot /tmp/a.png --grid             # one window, even if covered; 1px = 1pt, labels = screen coordinates
./skydive run < steps.txt                    # one command per line, stops at the first failure
```

Commands: `find click hover clickxy X Y wait gone type key pickfile front shot run`

Options: `--app NAME` (default Google Chrome), `--window "title part"`, `--role`, `--nth N`, `--wait SECS`, `--grid`. In `run`, `--app` and `--window` stick for later lines.

- Prefer `run` with all steps in one go. That is where the speed comes from.
- `pickfile PATH` only sends Cmd+Shift+G after it sees the file dialog.
- `type` needs a focused text box, reads the text back, and leaves the clipboard alone.
- `clickxy` only checks that the point belongs to the right app, so use it last.
