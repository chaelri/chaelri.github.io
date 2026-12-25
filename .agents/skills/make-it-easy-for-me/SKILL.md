---
name: make-it-easy-for-me
description: Do manual setup yourself instead of listing steps for Charlie ("make it easy for me", "ikaw na", "do it for me").
---

# Make it easy for Charlie (`/make-it-easy-for-me`)

Read and follow `/Users/charliecayno/chaelri.github.io/.agents/skills/make-it-easy/SKILL.md`.

Summary:
- Do the setup yourself using the tools on this Mac (`gcloud`, `firebase`, `gh`, `sf`, REST APIs, `skydive`, `defaults`, `launchctl`) instead of giving Charlie a numbered list of manual steps.
- Bundle any safety-gated approvals (new project, API key, OAuth, billing) into one short question; if his prompt already says "make it easy" / "ikaw na", treat that as approval for the requested items.
- Only hand back things that truly require a human (passwords, 2FA, passkeys, CAPTCHAs, payment, iPhone taps) as a single direct click/URL.
- Verify the result for real and report concisely.
