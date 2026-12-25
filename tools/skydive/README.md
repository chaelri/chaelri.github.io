# Our Skydive

Real OS-level clicks and typing on the Mac. Coordinates come from macOS Accessibility, never from eyeballing a screenshot.

Build: `./build.sh`. Test: `test/run.sh 3` (moves the real mouse, hands off).

```
./skydive read                               # the page as short text
./skydive find "Attach"                      # list matches with exact coordinates, no click
./skydive click "Attach a file"              # fails if missing, ambiguous, or covered
./skydive shot /tmp/a.png --grid             # one window, even if covered; 1px = 1pt, labels = screen coordinates
./skydive run < steps.txt                    # one command per line, stops at the first failure
```

Commands: `read assert url find click hover clickxy X Y wait gone type key pickfile front shot sleep run`

Options: `--app NAME` (default Google Chrome), `--window "title part"`, `--role`, `--nth N`, `--wait SECS`, `--grid`, `--text`. In `run`, `--app` and `--window` stick for later lines.

## Fast way to work (2 calls, no screenshots)

The tool takes seconds; model turns and screenshots take the rest. So:

1. `./skydive read` once: URL plus every visible heading, button, field and link as short text. Add `--text` for body text.
2. One `run` with the whole job, with an `assert` right before anything that cannot be undone.

```
./skydive run <<'END'
front
click "Search Messenger"
type "Full Name"
click "Full Name" --role link --wait 10
assert "Conversation with NAME" --wait 20
click "Attach a file up to 100 MB" --wait 10
pickfile ~/path/video.mp4
wait "Press enter to send" --wait 10
assert "Conversation with NAME"
click "Press enter to send"
wait "Sending" --wait 5
gone "Sending" --wait 90
read
END
```

A failed `run` stops there and prints what is on screen, so fix that step and carry on from it. Do not rerun steps that already passed. Use `shot` only when the text is not enough.

## Rules

- `assert` needs the exact label. Pick one that is only true in the right place: the chat heading `Conversation with NAME`, not a username, which also sits in the account menu on every page. `url "part"` checks the address.
- `wait` and `find` match partial text, so they do not prove you are in the right place.
- `pickfile` only sends Cmd+Shift+G after it sees the file dialog.
- `type` needs a focused text box, reads the text back, and leaves the clipboard alone.
- `clickxy` takes screen coordinates (grid labels, or picture pixel plus the printed origin). It only checks that the point belongs to the right app, so use it last.
