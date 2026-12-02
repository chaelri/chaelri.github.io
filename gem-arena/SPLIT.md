# Gem Arena split: low-cost, parity-tested instructions

**Status 2026-12-02: done.** Phase 0 harness is in `tests/`. Phases 1-5 were replaced by a byte-for-byte line-range cut into deferred classic scripts (not ES modules); see `SPLIT_MAP.md` for why and for the file map. Rollback tag: `gem-arena-pre-split`.

Goal: split `index.html` (2957 lines, one big `<script type="module">` at lines 714-2944) into ES modules with NO behavior change, spending as little as possible. Works the same in Cursor or Claude Code. Model: Sonnet only, no subagents.

## Cost rules (read first)

1. ONE phase per chat. Start a fresh chat for each phase; paste "Read gem-arena/SPLIT.md, do Phase N only".
2. Never read `index.html` whole. `grep -n` for boundaries, then Read with offset/limit.
3. Move code with a SCRIPT (python/sed line-range cut), never by pasting code back out. Output tokens are the expensive part.
4. Thinking: low/off for phases 2, 3, 5. Normal only for phase 4 (engine).
5. Do not re-read a file you just edited. Do not screenshot when a check script suffices.
6. If a phase fails the same check twice: stop, `git checkout -- gem-arena`, report. Do not keep burning tokens.
7. Commit + push after each passing phase (one commit per phase, so any phase can be reverted alone).

## Phase 0: safety net (do this before moving any code)

Build the parity harness. Without it "works the same" is a guess.

1. `git tag gem-arena-pre-split` (rollback point).
2. Add a seeded RNG hook: when URL has `?seed=123`, replace `Math.random` with a seeded PRNG (mulberry32) before the module runs. Default behavior (no param) must be untouched.
3. Add `?smoke=1`: after boot, the game exposes `window.__smoke()` which returns JSON:
   - screens visited and reached (landing, lobby, character select, mode select),
   - for each hero: start a survival run, advance 600 frames (call the existing update function in a loop, no real-time wait), record `{hp, xp, level, enemyCount, score, shards}`,
   - story chapter 1: start, advance 600 frames, record dialogue state + shards,
   - save.js round trip: write a save, reload it, deep-compare,
   - list of any `console.error` / `window.onerror` captured during the run.
4. Write `gem-arena/tests/parity.mjs` (Node, no new dependency if `puppeteer-core` or `playwright` is already installed; check with `ls ~/node_modules ../node_modules 2>/dev/null`, otherwise use Chrome headless via `--remote-debugging-port` and plain `fetch`). It serves the folder on 127.0.0.1, opens `index.html?seed=123&smoke=1` in headless Chrome at 844x390 (landscape phone) with `--mute-audio`, runs `__smoke()`, prints the JSON.
5. Run it on the untouched code and save the output as `gem-arena/tests/baseline.json`. Run it twice: the two runs must be identical (proves the seed makes it deterministic). If they differ, fix the nondeterminism (Date.now, performance.now, requestAnimationFrame timing) in the hook before going on.
6. `node --check` every inline script (extract each `<script>` body to a temp file first).

Pass = baseline.json is stable across 2 runs and has zero errors. Commit "gem-arena: parity harness + baseline".

## Per-phase check (run after EVERY phase)

1. `node --check` on every new `.js` module and every remaining inline script block.
2. `node gem-arena/tests/parity.mjs > /tmp/after.json` then diff against `baseline.json`. Must be byte-identical (ignore nothing). Any diff = the split changed behavior; fix before committing.
3. Zero console errors and zero 404s in the harness output (a missing module path shows as a 404).
4. `sw.js` `CORE_ASSETS` lists every new file (an uncached module breaks offline play). Check by grep, not by eye.
5. Real-browser spot check, once per phase, in Chrome at 844x390 and 430x932 (portrait rotated stage): load, tap through landing -> lobby -> survival -> move the joystick, level up once, die once. No console errors. Mute audio.

## Phase 1: map (read-only, no edits)

1. `grep -n -E "^(function|const|let|class) |^// ---|^/\* ---" ` inside lines 714-2944 to list top-level declarations and the existing section comments.
2. Write `gem-arena/SPLIT_MAP.md`: a table of `section | line range | what it exports | which globals it reads/writes`. Mark every global that is shared across sections (`G`, scene, renderer, hero, enemies, ui refs). Shared mutable globals go into one `state.js` that exports a single object; modules import it and mutate its fields, so no section needs rewriting.
3. Decide the module list (target 8-12 files, not 40):
   `data/` (enemy + skill tables, story text), `ui/` (lobby, HUD, cards, dialogue), `engine/` (loop, input, render, camera), `heroes/`, `enemies/`, `skills/`, `story/`, `meta/` (already exists), `state.js`.
4. Commit only the map. Do not touch game code.

## Phase 2: pure data (lowest risk)

Move constants and tables that have no side effects (stats, skill definitions, story text, color palettes) to `data/*.js` as `export const`. Replace the originals in `index.html` with `import { ... } from "./data/x.js"`. Because the main script is already `type="module"`, imports work in place.
Script the cut: python reads the line ranges from SPLIT_MAP.md, writes the files with `export` added, and deletes the ranges from index.html. Run the per-phase check. Commit.

## Phase 3: UI

Move lobby, landing, character select, mode select, HUD, level-up cards, dialogue box, pause and results to `ui/*.js`. They import `state.js` and `data/`. Anything they call in the engine goes through functions exported from engine modules (add the export, do not copy the function). Per-phase check. Commit.

## Phase 4: engine, heroes, enemies, skills (riskiest, normal thinking)

Move one module per commit inside this phase: `engine/input.js`, `engine/render.js`, `heroes/*`, `enemies/*`, `skills/*`, `story/director.js`, last `engine/loop.js`. After each module run the per-phase check; the diff against baseline must stay empty. Watch for: circular imports (use `state.js` as the meeting point), top-level code that depends on declaration order (`const` used before assignment shows up as a ReferenceError in the harness), and `this`/closures that captured a moved variable.

## Phase 5: wrap-up

1. `index.html` should now be the shell: markup, CSS, import map, one `<script type="module" src="./main.js">`.
2. Update `sw.js` `CORE_ASSETS`; bump the cache version so installed PWAs fetch the new files; confirm the offline load works (harness: load once, go offline in DevTools protocol, reload).
3. Final full parity run + the real-browser spot check from the per-phase check, plus a second device width (360px).
4. Update `knowledge/` only if a doc is now wrong. Push. Keep the `gem-arena-pre-split` tag.

## Rules that stay true

- No game behavior, balance numbers or visuals change in this split. If you notice a bug, write it in `SPLIT_MAP.md` under "found while splitting" and leave it.
- No emoji in code, UI or commits. English only. Commit + push per phase. Live PWA: never leave `main` broken between commits (each commit must pass the per-phase check).
- Never test with a sync username (see devo memory) and never touch `/kain` data.
