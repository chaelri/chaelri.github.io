# chaelri.github.io — Project Context for Claude

## HARD RULE: reply in English, every session

Always reply in English, even when Charlie writes in Tagalog/Taglish. No Tagalog or Taglish in replies, summaries or status lines. This applies to every session, including ones started from the Claude launch button. (Exception: AI-generated app content that is meant to be Taglish, see Repo-wide conventions.) Charlie has had to repeat this; do not make him do it again.

This file is auto-loaded by Claude Code in every session opened anywhere in this repo. It pulls in the canonical knowledge base via `@-imports` so Claude doesn't have to re-investigate.

## HARD RULE: any local website / page / UI uses the design skill

When Charlie says "create a local website" (or asks for any page, tool, dashboard or UI), invoke the `charlie-design` skill BEFORE writing HTML, then run `design-audit` in Chrome (430px) before delivery. Never hand-roll styles. He has had to repeat this.

## HARD RULE: restarting the Mac island

"Restart the island" means close and reopen ALL of it: build (`battery-island/build.sh`), kill the `island coding` process FIRST (`ps -axo pid,command | grep '[i]sland coding'`), then `launchctl kickstart -k gui/$(id -u)/com.charlie.battery-island`, then check that `watch` and `coding` both have new start times. Kickstart alone only restarts `watch`; the pop-ups live in `coding` and keep running the old build. Charlie has had to repeat this many times.

## Charlie's shorthand (applies on every device)

- **tlw** = temporary local website. A throwaway page served locally (e.g. `python -m http.server` on 127.0.0.1) to compare options or preview something. Follows the design-skill rule above, and must render **production-grade, pixel-accurate UI** matching the real app (exact colors, typography, icons, spacing, radii, surrounding context, and **real orientation/aspect ratio** — landscape for desktop/Mac UIs, portrait for phone UIs; never low-effort wireframes or "vibe" mockups — ready to drop straight in once picked). **One live `tlw` at a time:** before launching a new `tlw`, kill any previous `tools/tlw/serve.py` process (and remove any stale `~/bling/tlw-live/*.json` entries) so the old `tlw` pill is deleted and never piles up alongside the new one. For options/pickers, launch `TLW_CONV=<id> nohup python3 tools/tlw/serve.py <folder> <port> >/tmp/tlw.log 2>&1 &` so the shell command exits immediately and **never** leaves Antigravity/Claude stuck in `Reasoning...` waiting for the server process; `island.swift` watches `~/bling/tlw-answers/` and delivers Charlie's submit automatically. Never serve an options `tlw` with plain `http.server` or `--keep`. For final viewable/downloadable `tlw`s (not a picker), serve detached with `--keep` (`nohup python3 tools/tlw/serve.py <folder> <port> --keep >/tmp/tlw.log 2>&1 &`).
- **cic** = Claude in Chrome (the `mcp__claude-in-chrome__*` tools). "Remain the cic" / "keep the cic" means leave the Chrome tab open so he can look at it; don't close it.
- "Put the before" = include the original/previous version as a panel for comparison.

## Our Skydive (Mac control)

When Charlie says **"skydive"** / **"use our skydive"**, or asks a non-Claude agent (Gemini) to do something in Chrome or a Mac app, read `tools/skydive/README.md` and use that tool. He gives the goal only; work out the steps yourself. Claude keeps using its own Claude in Chrome unless he names Skydive.

## First-time setup on a new machine

If hooks aren't firing or `jq` isn't installed, see [`SETUP.md`](SETUP.md). When Charlie says **"do the claude rules in this repo"** or **"set up the claude system"**, follow `SETUP.md` steps 1–4.

When Charlie says **"restore my setup"** / **"set up this laptop"** / **"i got a new laptop"** — that's a transition from the previous (returned company) laptop. Read [`LAPTOP_HANDOFF.md`](LAPTOP_HANDOFF.md) and walk through the restore checklist with him, confirming before each destructive step. That doc has the full inventory of credentials, OAuth tokens, Claude memory, and external services that needed manual handoff.

## Hub Map (every project at a glance)

`knowledge/hub/INDEX.md`: read on demand when a task needs cross-project orientation.

## PWA push notifications (read on demand)

`knowledge/hub/PWA_PUSH.md`: any PWA push work. On iPhone a notification tap only opens the right screen via Declarative Web Push (`web_push: 8030` + `navigate`); `notificationclick` never fires.

## Agents / Hooks reference (read on demand)

`knowledge/cockpit/AGENTS.md` and `knowledge/cockpit/HOOKS.md` — read only when Charlie asks to create an agent, hook, or cockpit mode.

## Lean usage (Pro plan since 2026-11)

Charlie is on Claude Pro: tight 5-hour and weekly limits. Spend tokens like they're scarce.

- **Read narrowly.** Grep first, then Read with `offset`/`limit`. Never read a whole big file (PROJECTS.md, devo DECISIONS.md, a 3k-line JS chunk) to find one thing.
- **No subagents, Workflows, or parallel fan-out** unless Charlie asks. Do the search yourself; a subagent re-reads everything from scratch.
- **Knowledge MDs are on demand.** Project `CLAUDE.md` files import only `SUMMARY.md`; open the other MDs in `knowledge/<project>/` only when the task needs them.
- **Don't re-read files you just edited**, don't dump long command output (pipe through `tail`/`head`/`grep`), and don't screenshot-verify when a quick check or test suffices.
- **Skip extras he didn't ask for:** no knowledge-MD sync, no README/doc rewrites, no extra polish passes. Update `knowledge/` only when a change makes a doc wrong.
- **Short replies.** Result + what to check, no recap of every step.
- Visible-progress rules (TODO list, progress bars, shell monitor) still apply, but keep them proportionate: a TODO list only for 3+ items, the shell monitor only for jobs over a couple of minutes.

## Prompt prefixes (since 2026-12-17)

Default = current Standard behaviour (root cause, test once, short report). Short prompts are fine; Charlie should not have to write detailed ones.

- **`/deep`** (or `deep:` at start of message) = full steps (still lean-reading: grep first, narrow line ranges) **and make no mistakes**: be critical of every claim and action, verify against real files/command output before stating anything as fact, never guess or assume when it can be checked, and double-check the final answer before sending. Restate the goal + top 3 assumptions, attack the premise ("is this the right problem? fatal flaw?"), and if the premise fails or hits a major fork, stop and surface it before building. Otherwise build, try to break the result (up to 3 concrete failure modes with observed file/command evidence — never invent filler), fix, and re-verify. Render as: 2-line **Verdict**, `---`, **Assumptions & Premise** (short 2–3 line block), `---`, then a compact markdown table (**Break | Evidence | Fix**, or **Issue / Trade-off | Evidence | Recommendation** for analysis-only prompts; no nested numbered lists, no heavy backticking). Offer a Codex/Gemini second-opinion review only for big jobs, and only when asked.
- **`quick:`** = just do it, skip checks, one-line reply.
- Screenshot-only or vague message: open with one line saying what I think he wants, then act. Ask only if truly blocked.

## Models

No model routing (removed 2026-12-02). Do all work inline on the session model (the `sonnet` alias in `.claude/settings.json`, so it follows the latest Sonnet, currently 5.5). Do not use Opus or the old cook agents; only switch models if Charlie asks.

## Project-specific knowledge

When working inside a specific project subdirectory, that project's `CLAUDE.md` will auto-load its deep MDs (architecture, key files, patterns, decisions). The hub map above is the broad orientation — the per-project MDs are loaded on demand.

## Optional per-project files: `LOG.md` + `QUESTIONS.md`

Two opt-in file types live alongside the existing `SUMMARY.md` / `ARCHITECTURE.md` / etc. — borrowed from the `brain-template` system but kept inside this repo's `knowledge/` tree (no `~/brain`, no install scripts).

- **`knowledge/<project>/LOG.md`** — append-only chronological notes (newest first). For things a future reader needs but can't get from the diff: a decision's *why*, a dead end, a vendor email, an outside constraint. Skip "added a button" — git log already has that.
- **`knowledge/<project>/QUESTIONS.md`** — open questions for that project. Close with `[CLOSED YYYY-MM-DD: answer]` markers; never delete. The trail is the value.

Templates: `knowledge/_templates/LOG.md`, `knowledge/_templates/QUESTIONS.md`. Both files are optional — create them only when a project actually has chronology or open questions worth tracking. When you create one, also add an `@../knowledge/<project>/LOG.md` (or `QUESTIONS.md`) line to that project's `CLAUDE.md` so it auto-loads on session start.

## Repo-wide conventions

- **Always commit and push (since 2026-10-23):** When a change is done, commit the files you touched and `git push` without asking. If the push is rejected, `git pull --rebase` and push again. Leave unrelated working-tree changes alone.
- **Dual-repo for `guard-exit-interview/`:** Every change must be pushed to BOTH `chaelri.github.io` AND `guard-exit-tracker` repos.
- **`weddingtest/` is the live wedding invitation** despite the name. Never suggest deleting or renaming.
- **`monthsary/` rebuilt 2026-04-26:** Recently moved from root to `/monthsary/` subdir; Firebase upgraded 9.6.1 → 11.0.2.
- **Aggressive mode:** Charlie often runs `claude --dangerously-skip-permissions` with a destructive-op hook guard. Avoid running `rm -rf`, `git reset --hard <protected-branch>`, or other destructive ops without explicit confirmation.
- **No emoji unless requested:** Charlie's preference per CLAUDE.md guidance.
- **Taglish OK for AI features in devo/tayo/etc.:** Casual Filipino + English mix is the established tone for AI-generated content in those projects.

## Where things are

```
chaelri.github.io/
├── index.html              ← root hub landing page (Tailwind v4)
├── firebase.json           ← Firebase Hosting config (public: weddingbar)
├── CLAUDE.md               ← this file
├── COCKPIT_PLAN.md         ← cockpit design doc (active build)
├── knowledge/              ← MD knowledge base for Claude (this is what you're reading from)
│   ├── _templates/             ← templates for opt-in LOG.md + QUESTIONS.md
│   ├── hub/PROJECTS.md         ← hub map (every project)
│   ├── cockpit/AGENTS.md       ← agent patterns
│   ├── cockpit/HOOKS.md        ← hook patterns
│   ├── devo/                   ← 8 deep MDs for the Bible PWA
│   ├── devo-mobile/            ← 4 MDs for React Native companion
│   ├── guard-exit-interview/   ← 5 MDs for the production tracker
│   ├── tayo/                   ← 5 MDs for the journal app
│   ├── weddingtest/            ← 5 MDs for the LIVE wedding invitation
│   ├── monthsary/              ← 3 MDs for 4th monthsary page
│   ├── autoclicker/            ← 3 MDs for DIY WiFi SwitchBot build reference
│   └── <12 more parked projects>/SUMMARY.md
├── cockpit/                ← local web cockpit (FastAPI + claude -p subprocess)
├── devo/                   ← Bible devotional PWA
├── devo-mobile/            ← React Native companion (parked)
├── guard-exit-interview/   ← Guard offboarding tracker (active)
├── tayo/                   ← Charlie & Karla journal (active)
├── monthsary/              ← 4th monthsary page (active)
├── towa-no-yuugure/        ← Towa no Yuugure episode viewer (sister to anohana)
├── autoclicker/            ← DIY WiFi auto-clicker build reference + live phone remote
├── aircon/                 ← DIY WiFi aircon controller (servo on the original remote)
├── pocket-remote/          ← Battery-powered ESP32-C3+OLED remote for autoclicker + aircon
├── weddingtest/            ← LIVE wedding invitation (despite the name)
├── gemini-proxy/           ← Cloud Run backend (used by devo, pray, others)
├── functions/              ← Firebase Cloud Functions (weddingbar push)
├── vm-management/          ← Sunday volunteer mgmt (has own CLAUDE.md)
├── weddingbar/             ← Firebase Hosting public root
└── <11 more parked projects>/
```

## Quick-action triggers (recognize these and act)

When Charlie says...

- **Valorant / Riot won't connect (PLDT)** → `tools/riot-warp/README.md`. The fix is Cloudflare WARP via `tools/riot-warp/setup.ps1`, not DNS changes.
- **"create an agent for X"** → see `knowledge/cockpit/AGENTS.md` "Create an Agent" section. Decide: built-in, custom subagent, or cockpit mode.
- **"create a hook for X"** → see `knowledge/cockpit/HOOKS.md` "Create a Hook" section. Identify event, write script, register in `.claude/settings.json`.
- **"make a cockpit mode for X"** → write `cockpit/modes/<name>.json`, follow existing modes in `cockpit/modes/` for shape.
- **"sync knowledge"** or `/sync-knowledge` → read `.claude/knowledge-stale.md`, propose patches to listed MDs based on git diffs.
- **"add knowledge for X"** → spawn an Explore agent following the pattern in `knowledge/cockpit/AGENTS.md` (Knowledge-MD Generation).
- **"log this for `<project>`"** or **"add a LOG entry"** → if `knowledge/<project>/LOG.md` doesn't exist yet, copy `knowledge/_templates/LOG.md` to that path and add `@../knowledge/<project>/LOG.md` to the project's `CLAUDE.md`. Then prepend a new `## YYYY-MM-DD — <title>` entry (today's date) above the marker comment.
- **"open question for `<project>`"** or **"add a question"** → same flow with `QUESTIONS.md`. Add the item under `## Open`. Close items in place with `[CLOSED YYYY-MM-DD: answer]` — never delete.

## Memory layer (auto-loaded separately)

There's a separate memory layer at `~/.claude/projects/-Users-ccayno-Documents-chaelri-github-io/memory/` that captures user preferences, project state, and feedback. That auto-loads via Claude's memory system — you don't need to import it here.
