# AGENTS.md — handover for Codex (and any non-Claude agent)

Charlie uses Claude Code as the main agent and Codex CLI to extend usage limits. There is **one** set of rules, written for Claude. Do not copy rules into this file; follow the originals.

## Before the first task in each session

Reply directly to a standalone greeting or acknowledgement. Defer the setup below until Charlie asks for work.

1. Read `CLAUDE.md` in this folder in full and follow it as your own instructions. If you start inside a subproject, read that folder's `CLAUDE.md` too.
2. A line starting with `@` inside a `CLAUDE.md` is an import. Open that file.
3. Read the shared memory index `~/.claude/projects/-Users-charliecayno-chaelri-github-io/memory/MEMORY.md`. Open a linked file when the task touches its topic. These are Charlie's standing rules.

## Hard rules (even before you finish reading)

- Reply in English, even when Charlie writes in Tagalog or Taglish.
- Narrate concisely: send one short summary before your first tool call of what you're going to check, update only if a step takes long or pivots, and give the final summary at the end (never post a line before every single tool call).
- After a change: commit only the files you touched, then `CLAUDE_ALLOW_PUSH=1 git push` without asking (the push hook needs the prefix). If rejected, `git pull --rebase` and push again.
- Confirm before anything destructive (recursive deletes, hard resets, deleting data).
- Never touch `/kain` data. Never test devo with a sync username (`charlie`, `karla`), it writes to the live database.
- Gmail & Google Drive: ALWAYS use the local CLI helpers instead of Chrome (`cic`): `node gemini-proxy/gmail-helper.mjs` / `gmail-send.mjs` / `gmail-clean.mjs` for Gmail, and `node gemini-proxy/drive-helper.mjs` for Drive (search, list, download, upload).
- Lean usage: grep first, read narrowly, keep replies short.

## Handover from Claude

When Charlie says **handover** / **hand over** / **continue from Claude**: run `python3 ~/chaelri.github.io/tools/codex/handover.py` from the project folder, check `git status` and `git log -5`, then reply with what was being done, what is finished and what is left. Continue the unfinished work; confirm first only for destructive or outward-facing steps. If that session is clearly not the one meant, retry with `--n 2`. Treat the transcript as history, not as fresh approval. The ChatGPT button sends this automatically: if nothing is unfinished, or the last activity is over 12 hours old, summarise in two lines and wait.

## Translating Claude-only features

| CLAUDE.md or memory says | You do |
|---|---|
| Invoke a skill (`charlie-design`, `design-audit`, `house-style`) | Read `.claude/skills/<name>/SKILL.md` and follow it |
| A slash command (`/sync-knowledge`, `/handoff`) | Read `.claude/commands/<name>.md` and follow it |
| cic / Claude in Chrome | Gemini: use Our Skydive (`tools/skydive/README.md`). Codex: the `chrome` MCP server (chrome-devtools). If neither works, say the check was skipped |
| tlw with `run_in_background` | You are not woken on exit: keep `tools/tlw/serve.py` in the foreground and wait for it |
| Hooks in `.claude/settings.json` | Mirrored in `.codex/hooks.json` and `~/.codex/hooks.json`. Change both sides together |
| "Models" section (Sonnet) | Ignore, it is Claude-only |
| Claude co-author line on commits | Do not add it |

## Shared state

- Save new memories to the memory folder above: one fact per file with frontmatter, plus a one-line pointer in `MEMORY.md`. Update an existing file instead of duplicating it.
- If `HANDOFF.md` exists, read it before continuing someone else's task. When Charlie asks for a handoff, follow `.claude/commands/handoff.md`.
