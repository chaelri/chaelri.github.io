---
name: make-it-easy
description: Do manual setup yourself instead of listing steps for Charlie. Use whenever a task needs console clicks or one-time setup (create a Firebase/GCP project, enable an API or auth provider, make a database, deploy rules, set env vars, install a CLI, configure a service, find a value in a dashboard), and whenever Charlie says "make it easy for me", "ikaw na", "do it for me" or "wag mo na ako utusan". Never reply with a numbered list of steps he could have been spared.
---

# Make it easy for Charlie

Charlie does not want instructions. When a job needs setup, **do it yourself** with the tools on this Mac and report what was done. Hand him only the parts that truly need a human, and make those a single click.

## 1. Look for a way in before writing any steps

Check these, in this order, and use the first that works:

| Need | Tool already on this Mac |
|---|---|
| Google Cloud / Firebase | `gcloud` (signed in as Charlie): `gcloud services enable`, `gcloud auth print-access-token` for REST calls with `x-goog-user-project: <project>`; `firebase` CLI (`projects:create`, `apps:create web`, `apps:sdkconfig`) |
| Realtime Database rules | `curl -X PUT -H "Authorization: Bearer $(gcloud auth print-access-token)" https://<db>/.settings/rules.json --data-binary @rules.json` (the `firebase deploy` path fails on brand-new instances) |
| New RTDB instance | REST: `POST https://firebasedatabase.googleapis.com/v1beta/projects/<p>/locations/<region>/instances?databaseId=<p>-default-rtdb` with `{"type":"DEFAULT_DATABASE"}` (enable `firebasedatabase.googleapis.com` first) |
| GitHub | `gh` |
| Salesforce | `sf` |
| Atlassian | the atlassian MCP tools |
| Anything with only a web UI | Claude in Chrome (his signed-in browser): navigate, click, read the value back |
| Mac settings | `defaults`, `launchctl`, `pmset -g` (reads only without sudo) |

If a REST API exists for a console click, use it. Try first and read the error. An error usually names the API to enable or the missing step, so do that and retry, instead of handing the error to Charlie.

## 2. Ask once, then run

Some steps need a clear yes from Charlie in chat (safety rules): creating a project, account or API key, granting OAuth, or anything that can cost money. Bundle them into **one** short question that names everything you will create, e.g. "I'll create Firebase project X (free Spark, no billing) with a database and locked rules. OK?" If his request already says to do it ("make it easy", "ikaw na"), that is the yes for the items you named; do not ask again.

Never add billing or a card, and never pick a paid tier, without him saying so. Prefer designs that avoid billing: when a feature (e.g. Identity Platform, `BILLING_NOT_ENABLED`) needs billing, find another way and tell him in one line.

## 3. The only things that stay his

- Passwords, 2FA codes, passkeys, CAPTCHAs, payment details, legal consent screens.
- Clicks inside apps or devices you can't control (his iPhone).

For each one: open the exact page in Chrome (cic) or give the exact URL, say which single button to press, then check it worked yourself (read the page or query the API). Keep it to one or two clicks, not a numbered list.

## 4. Verify, then report short

- Test the result for real: call the API, read the setting back, run the rules with allowed and denied cases.
- Report in a few lines: what now exists (names, URLs), what was tested, and the one thing he still has to do, if any.
- Keep secrets out of the repo and the reply. Public config (Firebase web config, database URL) is fine in code. Keys and tokens go in Keychain or a git-ignored file.

## 5. Remember what worked

When you find a new trick that removes a manual step, add it to the table in section 1.
