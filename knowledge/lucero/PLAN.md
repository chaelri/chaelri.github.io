# Lucero — Commercial MVP Build Plan & Claude Handover Spec

> **Status:** Plan locked & approved (2026-12-29). Ready for Claude to execute **Track A (M0 -> M4)** cold from this document.
> **Source vault (DO NOT MODIFY):** `~/chaelri.github.io/gem-arena/` stays untouched as the read-only reference and asset vault for post-MVP Seasons.
> **Target new private repo:** `~/lucero` (private GitHub repository, deployed to Cloudflare Pages Free at `lucero.pages.dev`).

---

## 0. Executive Summary & Locked Decisions

Turn the `gem-arena` prototype into **Lucero** — a clean, minimal, addictive, 100%-original commercial multiplayer arena game built in **two tracks** sharing one codebase:

- **Track A — Build & Self-Test Now ($0 Upfront, $0/Month):**
  Ship **Lucero** as a fast, playable, free-to-play **multiplayer PWA** hosted from a **private GitHub repo** on **Cloudflare Pages Free** (unlimited bandwidth, commercial use allowed). Wire **Cloudflare Workers + Durable Objects Free** for real-time authoritative PvP and **Supabase Free** for Auth, Profiles, Lv 1–5 Light Progression, and Real Rankings. Include **full iOS + IAP scaffolding from Day 1** (`platform.ts`, `billing.ts` with `IAP_ENABLED = false`, server-side `wallets.prisms` / `iap_products` / `iap_transactions` / `entitlements` / `ledger` tables, pre-stubbed `revenuecat-webhook`, Credits/Licenses, Privacy/ToS, Delete Account, and Capacitor iOS verified on Charlie's own iPhone via free Xcode Personal Team).
- **Track B — Return Here When $99 Apple Budget Is Ready (Minimal Flip-the-Switch):**
  No paid web IAP before iOS. Once Charlie has the $99 Apple Developer budget, enroll (+ Small Business Program for 15% fee), register App Store Connect SKUs + **RevenueCat Free Tier ($0/mo up to $2,500/mo revenue)**, enable **Sign in with Apple**, set `VITE_IAP_ENABLED=true`, TestFlight verify, and submit straight to the Apple App Store with zero engine rewrite.

### Locked Spec Table

| Decision | Final Lock |
|---|---|
| **Official Title** | **`Lucero`** *(verified zero App Store, Play Store, or Steam commercial game collisions; warm bright-star meaning tied to Star Court; crisp in `Newsreader Italic`)* |
| **Launch Roster (7 Heroes)** | **`Cade`** *(Fighter — sword, formerly `kael`)*, **`Arlo`** *(Fighter — shark wave, formerly `koa`)*, **`Wren`** *(Marksman)*, **`Bram`** *(Tank)*, **`Kest`** *(Assassin — formerly `sable`)*, **`Veya`** *(Controller)*, **`Lumi`** *(Support)* |
| **Vaulted Roster (5 Heroes -> Seasons 1–5)** | **Iris** *(S1)*, **Kiln** *(S2)*, **Saker** *(S3 — purge internal `vex`)*, **Rook** *(S4)*, **Sol** *(S5)* |
| **Launch Arenas (2 Compact 50x50m Maps)** | **`Star Court`** + **`Frozen Bay`** (`BR_ARENA = 25`; open sightlines, bushes, 1 clean gimmick each, zero roof-hiding interiors). *Vaulted:* Hollow Wood *(S1)*, Crooked Fair *(S2)*, Sleeping Sands *(S3)* |
| **Core Modes** | (1) **60s Interactive Tutorial**, (2) **Arena Brawl** (6p FFA, 90–120s, 8s smart bot backfill), (3) **Ranked Duel** (1v1, 60–90s), (4) **The Wilds** (2-min solo escalating boss hunt Tiers 1–10 + daily affix + Sweep + Speedrun board) |
| **PvP Progression Policy** | **Bounded Fair Light Progression** — Hero Power **Lv 1 -> 5** (+3% HP & DMG per level = **max +12% cap**), Lv 3 unlocks Skill Mod (`variants.js`), Lv 5 unlocks 1 of 2 Passive Mastery Perks. Upgraded strictly with gameplay Shards + Wilds Dust (never direct cash-for-stats). |
| **Recommended Build Order** | **M0 + M1 first** (clean repo + IP-clean audio/fonts + live playable PWA on Cloudflare Pages to verify game feel on iPhone) -> **M2** (Supabase Auth, server wallets & real Global/Weekly rankings) -> **M3** (Cloudflare Durable Objects authoritative PvP) -> **M4** (balance sim + free Xcode Personal Team iPhone sideload check) |

### Standing User Constraints (Honor Throughout Build)
- Always reply to Charlie in English, no emojis unless requested.
- Landscape-first on iPhone (verify 932x430 with ~59px Dynamic Island safe-area insets).
- No eyes, pupils, or brows on monsters; no gem shard burst on sword slashes (shards only on monster death).
- No synth oscillator beeps in audio — real/Ear Shot/CC0 samples only.
- Solo/Royale maps are bright and sunlit; hide only in bushes (no fog/flashlight cone); dead-straight paths, simple shape, few props.
- Use `charlie-design` skill rules for any new UI screens (no 1px outlines/borders around cards; squircle/cream-and-obsidian house style).

---

## 1. Commercial IP, Copyright, Trademark & Patent Audit

Every asset in `gem-arena/` was audited directly:

| Layer | Current State in `gem-arena/` | Verdict | Required Action in M0 |
|---|---|---|---|
| **Game Title** | `gem-arena` (active Google Play game + `gem-arena.com`) / `Last Rank` (too close to Capcom's *Last Ranker* with identical bottom-rank-to-#1 premise) | **REPLACED** | Use **`Lucero`** everywhere (manifest, title, icon, repo, Bundle ID `com.<studio>.lucero`). Re-verify App Store Connect & USPTO/WIPO Class 9/41 before Track B submission. |
| **Hero Names** | `kael` (Raid: Shadow Legends/Warcraft SEO clash), `sable` (*Sable* indie game/DbD), `koa`, `vex` (Riot/Bungie) | **CLEANED** | Rename `kael -> Cade`, `koa -> Arlo`, `sable -> Kest`. Keep `Wren`, `Bram`, `Veya`, `Lumi`. Purge all `vex` code/keys (vaulted Saker stays in `gem-arena/`). |
| **Kenney SFX (~100 `.ogg`)** | `sfx/License-kenney.txt` — CC0 1.0 Public Domain | **SAFE** | Copy only the `.ogg` files actually referenced by MVP `SND` / footsteps / UI cues. |
| **Ear Shot SFX (77 `.mp3`)** | Generated via `~/.local/bin/earshot` (verified MIT code + models learned strictly from CC0/public-domain recordings; rendered outputs belong to renderer with zero credit required) | **SAFE** | Copy ONLY shared + 7 launch heroes: `es-*.mp3` (10), `vr-vy*.mp3` (11), `bs-bm*.mp3` + `bs-sb*.mp3` (23), `ki-ko*.mp3` (13). Drop vaulted `vr-rk*.mp3` and `ki-ir*.mp3`. Document Ear Shot MIT in `LICENSES.md`. |
| **Mixkit SFX (11 `.mp3`)** | `mixkit-1966.mp3`, `2155`, `2170`, `2171`, `2173`, `2174`, `2175`, `2197`, `2202`, `2768`, `2793` | **DELETE & REPLACE** | Mixkit forbids raw extractable repo redistribution & risks Content ID. Generate clean replacements via `~/.local/bin/earshot` (recipes using CC0 catalog) or original vocal/foley recordings. |
| **Wren Grunts (6 `.mp3`)** | `wren-grunt1..6.mp3` (SkyRae, OpenGameArt **CC-BY 3.0**) | **DELETE & REPLACE** | Replace with Ear Shot / CC0 / original vocal grunts so zero CC-BY attribution strings attach. |
| **Music (`title.mp3`, `arena.mp3`)** | OpenGameArt CC0 (*SubspaceAudio* — miscredited in `License.txt` — & *CleytonRX*) | **REPLACE** | Legally CC0, but heavily reused OGA tracks trigger false YouTube Content ID claims and sound generic. Replace with **2 original looping tracks** (60–90s Title + 90s Arena — composed with Ear Shot / GarageBand / original buyout). |
| **Fonts (`Newsreader`, `Fredoka`)** | `fonts/newsreader-italic.woff2` (SIL OFL 1.1) + `Fredoka` via Google Fonts CDN (SIL OFL 1.1). Paid `Editor's Note` already gone. | **SELF-HOST BOTH** | Download `Fredoka` variable `.woff2` + `OFL-Fredoka.txt` into `client/public/fonts/` next to `newsreader-italic.woff2` + `OFL-Newsreader.txt`. Remove Google Fonts `<link>` CDN. Render both OFL texts in Settings -> Credits & Licenses. |
| **3D Models, Shaders, Maps, Icons** | 100% custom procedural Three.js (`gem-chibi.js`, `herolooks.js`, `heroes2.js`, `koa.js`, `vex-lumi.js`, `royale-*.js`, `tools/icon/`) | **SAFE (CORE IP)** | Drop unused `assets/kael.glb`. Re-render Lucero app icons (no "999" Last Rank shield!). Keep UI strictly in Charlie's squircle/cream/obsidian language. |
| **Three.js r170** | MIT (currently jsdelivr CDN) | **BUNDLE VIA NPM** | Install `three` via npm and bundle with Vite (works 100% offline in PWA and iOS `.ipa`). Include MIT notice in Credits. |
| **Mechanics Patents** | Joystick, auto-aim, bushes, shrinking ring, chests, cosmetic shop | **SAFE** | Unpatented genre staples. Guardrails: do NOT build dynamic enemy-memory hierarchy systems (WB Nemesis patent) or throw-ball creature capture/summoning (Nintendo/TPC patents). |

---

## 2. Exact Source Extraction Map (`gem-arena/` -> `~/lucero`)

### A. Files to Extract & Refactor Into Modular TS/ES Modules

| Target Module in `~/lucero` | Source Files in `~/chaelri.github.io/gem-arena/` | Notes / Refactor Scope |
|---|---|---|
| `client/src/engine/` | `gem-chibi.js`, `js/world.js`, `js/camera.js`, `js/hero.js`, `js/herolooks.js`, `js/poses.js`, `js/stadium.js`, `js/title.js`, `js/core.js`, `js/sound2.js` | Drop synth fallback, drop `TESTM`, drop Mixkit/Wren-grunt cues, bundle Three.js via npm, update title scene cast to `Cade`, `Wren`, `Lumi`. |
| `client/src/combat/` | `js/combat.js`, `js/moves.js`, `js/skills.js`, `js/update.js`, `js/kits.js`, `js/enemies.js`, `js/map-foes.js` | Strip all survival wave/XP/card/story/route/titan branches. Keep clean Royale + Wilds combat loop. |
| `client/src/heroes/` (7 Launch) | - **Cade:** `js/kael.js`<br>- **Arlo:** `js/koa.js` + Koa parts of `js/koa-iris*.js` & `js/royale-koa-iris.js`<br>- **Wren:** `js/wren.js`<br>- **Bram:** Bram parts of `js/heroes2.js` + `js/bram.js`<br>- **Kest:** Sable parts of `js/heroes2.js` + `js/sable.js`<br>- **Veya:** `js/veya.js`<br>- **Lumi:** Lumi parts of `js/vex-lumi.js` (purge all `vex`/Saker!)<br>- **Mods:** `js/variants.js` (7 launch heroes only) | Export hero stats, hitboxes, cooldowns, and Lv 1–5 scaling curves into `shared/heroes.ts` so client & Cloudflare Durable Objects share identical combat math. |
| `client/src/arenas/` (2 Maps) | - **Star Court:** `js/royale-map.js`, `js/royale-build.js`, `js/royale-world.js`, `js/royale-light.js`, `js/royale-toys.js`, `js/royale-intro.js`, `js/royale-warm.js`<br>- **Frozen Bay:** `js/royale-bay.js`, Bay helpers in `js/royale-more.js` | Shrink both from `BR_ARENA = 40` (80x80m) down to **`BR_ARENA = 25` (50x50m)**. Remove enterable roof-hiding buildings; keep clean cover pillars, bushes, and 1 readable gimmick per map (jump pads on Star Court; speed-ice + slide pad on Frozen Bay). Export wall/bush colliders to `shared/maps.ts`. |
| `client/src/modes/` | `js/royale.js`, `js/royale-bots.js`, `js/royale-kits.js`, `js/royale-kits2.js`, `js/royale-loot.js`, `js/royale-power.js`, `js/royale-icons.js`, `js/royale-anim.js`, `js/royale-cloak.js`, `js/royale-fuse.js`, `js/royale-duel.js`, `js/wilds.js`, `js/royale-wilds.js` | Replace 4x3 gear matrix with **3 simple pickups + Center Crown Chest**. Add **60s Tutorial** (`tutorial.ts`) and **6 Match Mutators** (`mutators.ts`). Streamline `The Wilds` to 2-min Tiers 1–10 + 1 daily boss affix + Sweep + Speedrun timer. |
| `client/src/ui/` | `js/lobby.js`, `js/climb.js`, `js/forge.js`, `js/forge-ui.js`, `meta/save.js`, `meta/economy.js` | Simplify Forge to **Lv 1–5 Light Progression** (Skill Mod at Lv 3, Passive Perk at Lv 5). Add Daily/Weekly Contracts, Global Top 100 + Weekly 50-player Division UI, Shards Shop + scaffolded Prisms/Season Pass slot, Credits/Licenses, Privacy/ToS, Delete Account, Restore Purchases slot. |
| `client/src/net/` | Clock-sync & interpolation helpers (`duoClock`, `duoAt`) from `js/duo.js` | Build new clean WebSocket client talking to Cloudflare Durable Objects (`MatchmakerDO` + `MatchRoomDO`). Discard all Firebase RTDB & `DUO_NAMES = ['charlie', 'karla']` code. |
| `scripts/balance-sim.mjs` | `tests/balance.mjs` | Port headless simulator to `shared/` combat rules for all 7 launch heroes (`Lv 1 vs Lv 1` & `Lv 1 vs Lv 5`). |

### B. Files to Leave Behind in `gem-arena/` (DO NOT COPY TO `~/lucero`)
- **Story / Cutscenes / Academy:** `story/`, `voice/`, `js/story.js`, `js/cutscene.js`, `js/scenes.js`, `js/academy.js`, `js/route.js`, `js/victory.js`, `js/finisher.js`, `js/balert.js`, `js/xray.js`
- **Survival / Cards / Switching / Expo Shim:** `js/cards.js`, `js/app.js`, `js/team.js`
- **Dev / Demo / Training Bloat:** `js/zoo.js`, `js/bosslab.js`, `review.html`, `js/practice.js`, `js/skillroom.js`, `?demo`/`?train`/`?txdemo`/`?ultdemo`, `TESTM`
- **Vaulted Heroes (5):** `js/kiln.js`, `js/rook.js`, `js/sol.js`, `js/warden.js`, Iris portions of `js/koa-iris*.js`, Saker/`vex` portions of `js/vex-lumi.js`
- **Vaulted Maps (3):** `js/royale-forest.js`, `js/forest-foes.js`, `js/royale-fair.js`, `js/royale-sands.js`
- **Cut PvP Clutter & Legacy Net:** `js/royale-hunt.js` (23 monster traits), `js/royale-rise.js` (auto-rise bar), `js/arts.js`, `js/arts-kit.js`, `js/arts-ult.js`, `js/squad.js`, `js/net.js`, `assets/kael.glb`

---

## 3. Core Gameplay Design (Clean, Non-Distracting, Addictive)

### A. Compact Arenas & 3-Pickup Loop
- **Arena Size:** `BR_ARENA = 25` (**50m x 50m**). Fast sightlines, constant action.
- **Match Length:** **90–120s** for 6-player Arena Brawl; **60–90s** for 1v1 Ranked Duel.
- **3 Pickups + 1 Objective:**
  1. **Power Gem** (from chests & fallen rivals): stacks **+10% Max HP & +10% DMG** (visible counter badge above hero).
  2. **Heal Orb:** instant **+35% HP**.
  3. **Ult Crystal:** **+40% Ultimate charge**.
  4. **Center Crown Chest (Spawns at 0:45):** Announces globally, drops **3 Power Gems + Full Ult** to force a thrilling center climax.

### B. 60-Second Interactive Tutorial (`client/src/modes/tutorial.ts`)
Auto-launches on first visit (skippable if signing into an existing account):
1. **Move & Loot (15s):** Thumbstick/WASD -> auto-attack breaks chest -> pick up Power Gem (*"Gems boost Health & Damage"*).
2. **Dodge, Skill & Ult (20s):** Target bot shows red floor telegraph -> *"Roll to dodge"* -> *"Cast Skill"* -> *"Unleash Ultimate!"* -> KO.
3. **Mini Ring Showdown (25s):** Shrinking ring + 2 easy bots + Center Crown Chest -> Win -> awards **200 Shards** -> clean Lobby.

### C. Bounded, Fair Light Progression (Hero Power Lv 1 -> 5)
- **Lv 1:** Full kit (Basic, Skill 1, Skill 2, Ultimate).
- **Lv 2:** **+3% HP & +3% DMG** (Shards + Wilds Dust).
- **Lv 3:** **+6% HP & +6% DMG** + **Unlocks Alternate Skill Mod** (`variants.js`).
- **Lv 4:** **+9% HP & +9% DMG**.
- **Lv 5 (Max):** **+12% HP & +12% DMG** + **Unlocks 1 of 2 Passive Mastery Perks** (*-8% Roll CD* OR *+10% Ult on KO*).
- **Fairness Rule:** Total Lv 1 -> Lv 5 gap is **+12%** (~1 in-match Power Gem), and upgrades use **gameplay currency only** (never direct cash-for-stats).

### D. Replayability Multipliers (Zero Heavy Content Churn)
1. **6 Rotating Match Mutators** (announced on 3s countdown in Arena Brawl): *Standard*, *Overdrive (2x Ult)*, *Fast Crown*, *Bounty Leader*, *Vampiric KOs*, *Tight Ring*.
2. **Solo Grind (`The Wilds`):** 2-minute escalating boss/den hunt (Tiers 1–10) with **1 rotating daily boss affix** (*Ember Trail*, *Frost Nova*, *Speed Frenzy*). Clearing unlocks **Sweep** (fast daily dust farming) and posts **Fastest Clear Time** to a live Wilds Leaderboard.
3. **Daily & Weekly Contracts:** 3 auto-generated short goals (*"Land 3 KOs"*, *"Clear Wilds Tier 2"*, *"Win 1 Duel"*) paying Shards + Season Pass XP.
4. **Two-Layer Real Rankings:**
   - **Global Ranked Tiers & Top 100:** Server-verified RP across *Bronze -> Silver -> Gold -> Platinum -> Diamond -> Lucero Master* (loss protection below Gold).
   - **Weekly 50-Player Real-User Divisions:** Every Monday, active players group into a real 50-person bracket in their tier; Top 10 promote & earn Shards; #1 wins a weekly Crown Title.
   - **Auto-Rotating 30-Day Seasons:** Cloudflare Cron handles soft reset & reward grants automatically.

---

## 4. Technical Architecture ($0 Stack + Full iOS/IAP Scaffolding)

### Repository Structure (`~/lucero`)
```text
lucero/
├── shared/                     # Pure TypeScript shared by client & Cloudflare server
│   ├── heroes.ts               # 7 launch hero base stats, cooldowns, Lv 1-5 curves, Skill Mods, Perks
│   ├── maps.ts                 # 50x50m Star Court & Frozen Bay colliders, bushes, jump/slide pads, spawns
│   ├── mutators.ts             # 6 match mutator definitions
│   ├── protocol.ts             # Binary/JSON WS message schemas (15Hz input, 20Hz snapshot, events)
│   └── sim.ts                  # Shared movement, wall push, bush visibility, hitbox & ring math
├── client/                     # Vite + TypeScript + Three.js + PWA + Capacitor iOS
│   ├── public/
│   │   ├── fonts/              # newsreader-italic.woff2, fredoka-var.woff2, OFL-Newsreader.txt, OFL-Fredoka.txt
│   │   ├── sfx/                # 100% clean Kenney CC0 + Ear Shot (es-*, vr-vy*, bs-*, ki-ko*, new replacements)
│   │   ├── music/              # 2 original loops (title.mp3, arena.mp3)
│   │   └── manifest.webmanifest
│   ├── src/
│   │   ├── platform/
│   │   │   ├── env.ts          # IS_NATIVE_IOS, IAP_ENABLED (= IS_NATIVE_IOS && VITE_IAP_ENABLED==='true')
│   │   │   ├── billing.ts      # BillingAdapter interface + NoopBillingAdapter (Track A) + RevenueCatBillingAdapter stub (Track B)
│   │   │   ├── auth.ts         # Supabase Guest + Email/Google (PWA) + Sign in with Apple hook (iOS)
│   │   │   └── haptics.ts      # No-op on PWA, @capacitor/haptics on native iOS
│   │   ├── engine/             # Three.js, gem-chibi, shaders, camera, lighting, audio
│   │   ├── heroes/             # 7 launch heroes + visual poses/VFX
│   │   ├── arenas/             # Star Court & Frozen Bay 3D builders
│   │   ├── modes/              # tutorial.ts, arena.ts, duel.ts, wilds.ts
│   │   ├── net/                # Cloudflare DO WebSocket client + prediction/interpolation
│   │   └── ui/                 # lobby, heroes, shop, ranked, wilds, contracts, settings (Credits/Licenses/Privacy/ToS/Delete Account/Restore)
│   └── ios/                    # Capacitor iOS project (landscape lock, safe areas, local Vite dist bundle)
├── server/                     # Cloudflare Workers + Durable Objects (wrangler.toml)
│   └── src/
│       ├── index.ts            # Router + 3-day Supabase keep-alive & weekly league Cron
│       ├── matchmaker.ts       # MatchmakerDO (region, MMR bands, 1v1 pairing, 8s bot backfill)
│       └── room.ts             # MatchRoomDO (20Hz authoritative sim, server bots, WebSocket Hibernation, HMAC finalize)
├── supabase/
│   ├── migrations/             # Full Postgres schema + strict RLS (read-only client; writes via RPC/Edge)
│   └── functions/              # match-finalize, hero-upgrade, shop-buy-shards, wilds-claim, account-delete, revenuecat-webhook (pre-stubbed)
├── scripts/
│   ├── audit-assets.mjs        # CI IP/license gate (fails on mixkit, CDN URLs, TESTM, charlie/karla, unlicensed assets)
│   └── balance-sim.mjs         # Headless 7-hero 1v1 & 6p FFA balance simulator
└── LICENSES.md                 # Full attribution & license inventory (SIL OFL 1.1, Three.js MIT, Ear Shot MIT, Kenney CC0)
```

### Cost & Free-Tier Capacity Math (Verified 2026)
- **Cloudflare Pages Free ($0/mo):** Private GitHub repo, unlimited static bandwidth, commercial use allowed, 500 builds/mo.
- **Cloudflare Workers + Durable Objects Free ($0/mo):** 100k req/day + 20:1 incoming WS ratio (**2M incoming WS msgs/day**), **100% free outgoing broadcasts**, 13k GB-sec/day + WebSocket Hibernation (idle = $0) -> supports **~740 live 1v1 matches/day** or **~185 full 6-human matches/day** free; scales to **$5/mo** Workers Paid automatically.
- **Supabase Free ($0/mo):** 50k MAU Auth, 500 MB Postgres, 500k Edge Functions/mo. A 3-day Cloudflare Cron pings a lightweight read endpoint so it never auto-pauses; upgrades to **$25/mo** Pro only once IAP pays for it.
- **RevenueCat Free ($0/mo in Track B):** $0 up to **$2,500/mo** revenue, then 1%.

### Core Supabase Tables (Scaffolded in M2)
- `profiles (id, username, title, selected_hero, rp, tier, best_rp, created_at)`
- `wallets (user_id, shards, prisms, prisms_paid, updated_at)` — **RLS: SELECT own row only; NO client INSERT/UPDATE/DELETE**
- `hero_progress (user_id, hero_id, level_1_to_5, mod_equipped, perk_equipped, mastery_xp)`
- `inventory (user_id, item_key, equipped_on, acquired_at)` — looks, trails, KO bursts, titles, unlocked heroes
- `contracts (user_id, period, quest_id, progress, target, claimed)`
- `weekly_leagues (week_id, league_id, user_id, tier, weekly_rp)`
- `wilds_best_times (user_id, tier_1_to_10, best_ms, best_haul_json, updated_at)`
- `iap_products (sku_id, kind, prisms_grant, price_usd_cents, active)` — pre-seeded for Track B
- `iap_transactions (tx_id PK, user_id, provider, sku_id, status, created_at)` — idempotency lock for Track B
- `entitlements (user_id, key, expires_at)` — e.g. `starter_pack_claimed`, `season_pass_s1`
- `ledger (id, user_id, currency, delta, reason, ref_id, created_at)`

---

## 5. Step-by-Step Build Sequence for Claude

### Track A — Execute Now ($0 Total Cost)

1. **M0 — Private Repo, Clean IP Assets & Cloudflare Pages Setup**
   - Create `~/lucero`, initialize private GitHub repo (`gh repo create lucero --private`), set up npm/pnpm workspaces (`shared`, `client`, `server`, `supabase`).
   - Replace 11 `mixkit-*.mp3` + 6 `wren-grunt*.mp3` + 2 `music/*.mp3` using `~/.local/bin/earshot` (or original loops). Copy only needed Kenney CC0 `.ogg` and launch-hero Ear Shot `.mp3` files.
   - Download & vendor `Fredoka` `.woff2` + `OFL-Fredoka.txt` next to `newsreader-italic.woff2` + `OFL-Newsreader.txt`.
   - Re-render clean **Lucero** app icons (faceted gem emblem + Cade/bright star motif — remove the old "999" Last Rank shield!).
   - Write `LICENSES.md` and `scripts/audit-assets.mjs` (must pass from Commit 1).
   - Connect private repo to Cloudflare Pages Free (`lucero.pages.dev`).

2. **M1 — Lean Playable Lucero PWA + Commercial/iOS Scaffolding**
   - Port Three.js engine, `gem-chibi.js`, **7 launch heroes** (`Cade`, `Arlo`, `Wren`, `Bram`, `Kest`, `Veya`, `Lumi`) + `variants.js` Skill Mods, and **2 tightened 50x50m maps** (`Star Court`, `Frozen Bay`).
   - Implement **3-pickup loot + Center Crown Chest**, **60s Interactive Tutorial**, **6 Match Mutators**, **Lv 1–5 Light Progression**, **The Wilds (Tiers 1–10 + daily affix + Sweep)**, **Daily/Weekly Contracts**, and clean Lobby/Heroes/Shop/Ranked/Settings UI (including Credits/Licenses, Privacy/ToS, Delete Account, Restore Purchases slot).
   - Implement `platform/env.ts`, `platform/billing.ts` (`NoopBillingAdapter` active, `RevenueCatBillingAdapter` typed & ready behind `IAP_ENABLED`), `platform/haptics.ts`, and `platform/auth.ts`.
   - Deploy working bot-playable **Lucero PWA** to Cloudflare Pages so Charlie can playtest the 50x50m loop on his iPhone immediately!

3. **M2 — Supabase Backend (Auth, Authoritative Wallets, Progression & Real Rankings)**
   - Apply Postgres migrations + strict RLS policies + Edge Functions (`hero-upgrade`, `shop-buy-shards`, `wilds-claim`, `match-finalize`, `account-delete`, pre-stubbed `revenuecat-webhook`).
   - Wire Anonymous Guest auto-login + optional Email/Google linking (leave Apple OAuth hook ready for Track B).
   - Wire real **Global Top 100**, **Weekly 50-Player Divisions**, and **Wilds Speedrun Leaderboard** into Lobby/Ranked UI.

4. **M3 — Cloudflare Workers + Durable Objects Authoritative Multiplayer**
   - Implement `MatchmakerDO` (regions, MMR bands, instant 1v1 Duel pairing, 8s bot backfill for 6-player Arena Brawl) and `MatchRoomDO` (20 Hz authoritative `shared/sim.ts` loop, server bots, WebSocket Hibernation, HMAC-signed result posting to Supabase `match-finalize`).
   - Implement Cloudflare Cron (3-day Supabase keep-alive + Monday Weekly League rollover + 30-day Season rollover).
   - Wire `client/src/net/` WebSocket client with local movement prediction, remote interpolation (`duoClock`/`duoAt`), and reconnect handling.

5. **M4 — Balance Tuning, Verification & Free Xcode iPhone Sideload Check**
   - Run `scripts/balance-sim.mjs` across all 7 launch heroes (`Lv 1 vs Lv 1` and `Lv 1 vs Lv 5`) and tune until win rates sit within 45–55%.
   - Run `scripts/audit-assets.mjs` and `vitest` server anti-cheat/idempotency tests.
   - Run `npx cap add ios && npx cap sync ios` and verify sideload on Charlie's iPhone via free **Xcode Personal Team** (confirm 60 FPS WKWebView, landscape lock, native haptics, and Dynamic Island safe areas).
   - Live PWA beta on `lucero.pages.dev` ready for self-testing & friends!

---

### Track B — Return-Later Checklist: Turn On iOS App Store Monetization (When $99 Budget Ready)

> Keep this checklist untouched until Charlie has the **$99 Apple Developer Program** budget. Everything in Track A is already built so Track B is purely configuration + store submission:

1. **Enroll ($99/yr):** Join Apple Developer Program + apply for **Apple Small Business Program** (15% fee under $1M/yr).
2. **Final Brand & ID Check:** Confirm `Lucero` availability in App Store Connect + USPTO TESS / WIPO Class 9 & 41; register App ID with **Sign in with Apple** capability.
3. **Create Store SKUs (Zero Paid Loot Boxes):** Add 6 IAP products in App Store Connect (`starter_pack` $2.99, `season_pass` $4.99, `prisms_100` $0.99, `prisms_500` $4.99, `prisms_1200` $9.99, `prisms_2500` $19.99) and map them in **RevenueCat Free Tier** ($0/mo up to $2,500/mo MTR).
4. **Flip 3 Switches (Zero Engine Rewrite):**
   - Enable **Sign in with Apple** provider in Supabase Auth.
   - Add RevenueCat webhook URL + auth header secret to Supabase `revenuecat-webhook` Edge Function.
   - Build Capacitor iOS with `VITE_IAP_ENABLED=true` + RevenueCat iOS public API key (activates `RevenueCatBillingAdapter`, reveals Prism/Starter/Pass buy buttons + **Restore Purchases** automatically).
5. **TestFlight & App Store Review:** Verify Sandbox StoreKit 2 purchases, Restore Purchases after reinstall, Sign in with Apple, Privacy Nutrition Labels, Credits/Licenses, and Delete Account on real iPhone -> submit **Lucero** to App Store Review!

---

## 6. Post-MVP Low-Effort Seasons Roadmap (Vaulted Assets in `gem-arena/`)

- **Season 1 (Month 1):** Unvault **Iris** (Marksman) + tightened 50x50m **Hollow Wood** + Season 1 procedural Pass.
- **Season 2 (Month 2):** Unvault **Kiln** (Tank) + **Friends List & Private 1v1 Room Codes**.
- **Season 3 (Month 3):** Unvault **Saker** (Assassin) + tightened 50x50m **Crooked Fair** + **2v2 Duo Ranked**.
- **Season 4 (Month 4):** Unvault **Rook** (Controller) + **Weekend 8-Player Cups** + **Android (Google Play)** via Capacitor.
- **Season 5 (Month 5):** Unvault **Sol** (Support) + **Sleeping Sands** + **Guilds/Squads**.
- **Post-Revenue:** 100%-original-IP Story Mode (3D cutscenes) + PC/Steam cross-save.
