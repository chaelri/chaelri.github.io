# Gem Arena restructure plan

Plan only (head-chef, 2026-12-02). No game code has changed yet.

Goal: a landscape-only game with a real front door (landing, lobby, character select, play, then story or survival), a story campaign that reuses the arena loop, an earned currency, and data/hook stubs for a shop, a skin gacha and real-money purchases later. Survival plays exactly as today at every phase.

Work in this folder. The old tlw copy at `~/tlw/gem-arena/` is from Nov 30 (228 KB vs 341 KB here), so don't edit it.

## Key decisions

1. **Landscape on iOS:** when a touch device reports a portrait viewport, draw the whole game rotated 90 degrees inside one landscape "stage". iOS gives web apps no other way to stay landscape, and it removes the rotate note for good.
2. **Menus sit on top of the run code:** `G.title` keeps meaning "not in a run" and stays true on every menu screen. The ~30 existing `G.title` guards stay as they are, and phase 1 only changes routing.
3. **New logic gets its own files:** pure logic (save, economy, store) and story data go in small dependency-free modules so node can test them. Screens, CSS and the glue code go in `index.html`.
4. **Story uses a director:** story stages run through a "director" that `step()` asks for wave decisions. The survival director is today's code moved over word for word. Cutscenes run outside the run loop.
5. **Gacha and money:** the gacha sells skins only, and shows odds and pity before every pull. Real money waits until there is cloud save and server-side receipt checks.

## 0. Rules for every phase

- **UI:** invoke `charlie-design` before writing any screen. Match the current look:
  - colours: cream `--card #F6F0E1`, brown `--text #4A3828`
  - type: Editors Note italic headings, Fredoka body text
  - shapes: gem-glass facets, thick `#1c1315` outlines, squircle cards
  - never: left-edge stripes, taglines, hero copy, self-narrating captions
- **Option rounds:** before building the landing, lobby, mode select or story map, run a tlw option round with live HTML rebuilds, not screenshots.
- **Sizes:** design and audit at 932x430, 844x390, 667x375 and 780x360, all landscape. Run `design-audit` in native landscape only, because audit.js reads bounding boxes and those are rotated in rotated mode. Check rotated mode by eye.
- **Edit safety:** `index.html` is minified one-liners. Write new code in readable multi-line blocks and use `/* */` comments only. After every edit, run this check (tested on the current file: 3 blocks, 0 failed), then load the page and read the console:

```sh
cd gem-arena && D=$(mktemp -d) && node -e '
const fs=require("fs"),cp=require("child_process"),D=process.argv[1];let n=0,bad=0;
for(const m of fs.readFileSync("index.html","utf8").matchAll(/<script(\s[^>]*)?>([\s\S]*?)<\/script>/g)){
  const a=m[1]||"";if(/importmap|\ssrc=/.test(a))continue;
  const f=D+"/b"+(n++)+(/module/.test(a)?".mjs":".js");fs.writeFileSync(f,m[2]);
  try{cp.execSync("node --check "+f,{stdio:"pipe"})}catch(e){bad++;console.log("FAIL",f,String(e.stderr).slice(0,300))}}
console.log(n+" blocks, "+bad+" failed")' "$D"; rm -rf "$D"
```

- **Game code** now lives in `js/*.js` (run `node --check` on the file you edited) and `node gem-arena/tests/parity.mjs` plays a seeded session; diff it against `tests/baseline.json` for refactors (re-save the baseline after an intended behavior change).
- **Service worker:** any new file the page loads goes into `CORE_ASSETS` in `sw.js` with its exact URL, including any `?v=`. Then bump `SW_VERSION`. Skip this and the game won't launch offline.
- **Git:** commit and push after each shippable step (repo rule).

## 1. How the game boots today

Line numbers point into `index.html` as of 2026-12-02.

| Area | Where | Notes |
|---|---|---|
| Body DOM: HUD, `#title`, `#cls`, `#pause`, `#settings`, `#lvl`, `#over`, `#joy` | 436-468 | all are direct children of `<body>` |
| Code | split 2026-12-02: a small import module in `index.html` + 12 deferred classic scripts in `js/` (see `SPLIT_MAP.md`) | also an inline script (437) and the SW/orientation script (2399-2407) |
| Renderer sizing | 572, 576, 578, 580, 2296; resize at 2311 | all read `innerWidth/innerHeight`; the canvas is prepended to `body` (574) |
| Run state | `G` (1675), `P` (902), `U` (904), `reset(quiet)` (1678) | `G.title` = not in a run (HUD hiding, camera, tints, input) |
| Title | `showTitle()` 1687, markup 457 | random hero, palette swatches, "tap to play", `body.titling` hides the HUD |
| Hero pick | `showClass()` 1736, `pickClass()` 1738, pick scene in the render loop 2299-2304 | the pick pose finishes, then `startGame()` (2304) |
| Run start | `startGame()` 1732 | intro zoom, `reset()`, wave banner |
| Waves | `waveQuota` 1128, `startWave` 1130, director logic inside `step()` 1810-1821 | titan every 10th wave, gold rush or swarm every 3rd. `G.wave` also drives enemy scaling (1004), rock hp (1554) and the spawn mix (1816-1821) |
| Death and results | 1263-1267 | writes `gemArenaBest`, fills `#over`; "play again" calls `reset()` (1686) |
| Pause | `togglePause` 1763 | the "title" button calls `showTitle` (1764) |
| Keyboard | 1768 | has a title branch and a pick branch |
| Joystick | 1777-1783 | uses `getBoundingClientRect` + `clientX/Y`; the left zone stays clear of `#salProbe` (the left safe inset, CSS line 108) |
| Tap to lock | 1801-1805 | projects enemies to screen with the canvas rect |
| Orientation | `#rotate` note 2382-2384, `screen.orientation.lock` 2400-2401 | the note only shows in the installed app; in a Safari tab the game plays in portrait |
| Service worker | `sw.js`, `SW_VERSION = 4` | network-first with a 6 s timeout, then cache; reloads on update only while `body.titling` (2402-2406) |
| Device settings (localStorage) | `gemArenaMute`, `gemArenaSnd`, `gemArenaHp`, `gemArenaEvo`, `gemArenaCine`, `gemArenaFpsMode` | leave these as they are |
| Progress (localStorage) | `gemArenaBest` {wave, kills}, `gemArenaCls` sword/bow, `gemArenaPal` | `gemArenaPal` is written (1741) but never read: `palKey` is forced to `'rose'` (740) and `startGame` forces rose or cyan by class (1734). Skins don't persist today. |
| Characters | `hero` (741) and `hero2` (744) from `buildGemChibi`; class gear `setKnight` (797) / `setScout` (822) | palettes live in `PALS` in gem-chibi.js: rose, cyan, amethyst, emerald, gold. gem-chibi.js is a copy of the skill's file, so add palettes with `Object.assign(PALS, {...})` in index.html |
| Dev modes to keep working | `?demo=`, `?train`, `?look=N`, `?ultdemo`, `?dev`, `?slow`, `?cine`, `?evo` | boot at 2377: `if(DEMO)...else showTitle()` |

## 2. Landscape everywhere

### What each platform allows

| | Android (Chrome) | iOS / iPadOS (Safari tab or home-screen app) |
|---|---|---|
| Manifest `orientation: landscape` | honored by the installed app (WebAPK), so the page never sees portrait | ignored |
| `screen.orientation.lock()` | works in the installed app, and in a tab after `requestFullscreen()` | not supported (caniuse: unsupported through iOS 26.3); `screen.orientation` is read-only |
| Hide the status bar / defer edge gestures | fullscreen display hides the bars | not possible for web apps |
| Phone held sideways with Portrait Orientation Lock on | n/a (the app locks itself) | the page stays portrait, so today's rotate note never goes away |

On iOS, the only way to "never be portrait, no rotate note" is to draw the game sideways ourselves. On Android, nothing new is needed for the installed app. The same fallback covers other Android browsers and tabs.

### Approach: one virtual landscape stage

**Step 1. Wrap the page.** Put everything inside `<body>` except the scripts into `<div id="stage">`. The canvas (574), `placeControls` (2314) and the training bar (2357) append to `#stage` instead of `body`.

**Step 2. Add a stage script in `<head>`.** A tiny classic script there runs before first paint and before the module. It defines `layoutStage()`, `VW()`, `VH()`, `toStage(e)` and `ROT`:

- **`ROT = 0`:** desktop (fine pointer) or a landscape viewport.
- **`ROT = 1`:** coarse pointer, portrait viewport, and `screen.orientation.type` is not landscape (that last check skips iPad split view).
- **`ROT = -1`:** same as `ROT = 1` with the "flip screen" setting on.
- **Testing:** `?rot=1` or `?rot=-1` forces rotation on desktop.

Stage size is always landscape (`VW = ROT ? innerHeight : innerWidth`), written to `--vw/--vh` in px. Transforms use origin 0 0:

| ROT | Transform | Grip | `toStage(e)` |
|---|---|---|---|
| 1 | `translateX(<innerWidth>px) rotate(90deg)` | phone turned counter-clockwise: Dynamic Island left, home indicator right (the usual game grip) | `{x: clientY, y: innerWidth - clientX}` |
| -1 | `translateY(<innerHeight>px) rotate(-90deg)` | the opposite grip | `{x: innerHeight - clientY, y: clientX}` |
| 0 | `translateZ(0)` | native | `{x: clientX, y: clientY}` |

`translateZ(0)` keeps fixed children contained by the stage in every mode. Put the classes on `<html>`: `html.rot` and `html.rotF`. Re-run the layout on `resize` and `orientationchange`, then again on the next frame and after 300 ms, because iOS reports stale sizes right after a rotation.

**Step 3. Add the stage CSS.**

```css
#stage{position:fixed;left:0;top:0;width:var(--vw);height:var(--vh);overflow:hidden;transform-origin:0 0;transform:var(--rot);container:stage/size}
```

Every `position:fixed` HUD element now resolves against the stage. The renderer uses `VW()` x `VH()`.

**Step 4. Swap viewport reads.** Replace all 37 `innerWidth/innerHeight` reads in the module with `VW()/VH()` (572-580, 587, 1107, 1113, 1246, 1734, 1779, 1786, 2296, 2299, 2311, 2363). The portrait branches (`VW()<VH()`) remain for narrow desktop windows only.

**Step 5. Route pointer math through `toStage`.**
- Joystick (1777-1783): store the centre at pointerdown instead of reading `getBoundingClientRect`.
- Tap to lock (1801): use `toStage(ev)` and a `{0, 0, VW, VH}` rect.
- Training aim (2363).

That covers all 10 `clientX/Y` and both `getBoundingClientRect` uses.

**Step 6. Map the safe areas.** Define `--sa-l/-r/-t/-b`:

| Mode | `--sa-l` | `--sa-r` | `--sa-t` | `--sa-b` |
|---|---|---|---|---|
| native | env left | env right | env top | env bottom |
| `html.rot` | env top | env bottom | env right | env left |
| `html.rotF` | env bottom | env top | env left | env right |

Replace the 22 `env(safe-area-inset-*)` uses with these vars (CSS lines 106-108, 364-368, 416-431). `#salProbe` width becomes `var(--sa-l)`.

**Step 7. Convert viewport units and queries.**
- The 13 `vh/vw` uses (147, 322-330, 402-403, 416-431) become `cqh/cqw`.
- The 9 size-only media blocks become `@container stage (...)`: `max-width:760px` (6 blocks), 600px, 400px, and the phone-landscape block at 415. All 9 target descendants only, so this is safe.
- The block at 415 becomes `@media (pointer:coarse){@container stage (orientation:landscape) and (max-height:540px){...}}`.
- The ten `(pointer:coarse),(max-width:760px)` blocks can stay, because pointer:coarse already matches on phones.

**Step 8. Remove the note, keep the Android lock.**
- Delete `#rotate` and its CSS (2382-2384).
- Keep the Android `screen.orientation.lock` (2401).
- On the landing tap in an Android browser tab, call `requestFullscreen()` then `screen.orientation.lock('landscape')`. Feature-detect both and fail silently. The manifest needs no change.

**Step 9. Add a flip setting.** Add a "flip screen" row to settings (touch devices only), saved as `gemArenaRot`. A later option: auto-flip from the motion sensor, which costs a one-time iOS motion permission prompt.

### Limits of rotated mode on iOS

A web page can't fix any of these:
- **Status bar and home indicator:** the time and battery show sideways along the left edge, and the home indicator sits on the right short edge.
- **Edge gestures:** system swipes start from the short edges. Notification/Control Center comes from the left (joystick side) and the home swipe from the right (button side). The mapped insets keep controls clear by 34-59 px. Test with real thumbs.
- **Grip:** with Portrait Orientation Lock on, only the chosen grip is upright until "flip" is toggled. With the lock off, iOS rotates the viewport and the stage drops back to native landscape for both grips.
- **Safari tab:** it works rotated too, but the toolbar ends up on one side. The installed app is the target. Safari and the installed app also keep separate storage.
- **Scrolling:** scrollable panels (settings, stats, results on small screens) must scroll along their visual axis in rotated mode. Add this to the test list.

## 3. Screens and the state machine

```
landing --tap--> lobby --characters--> chars --pick/back--> lobby
                 lobby --play--> modes --survival--> RUN(survival) --death--> results --again--> RUN
                                                                                       \--lobby--> lobby
                                 modes --story--> map --stage--> intro dialogue --> RUN(story)
                                     RUN(story) --clear--> outro dialogue --> results --> map
                                     RUN(story) --death--> results (retry / map)
                 lobby --shop--> shop (phase 4)        any menu --> settings (overlay, returns)
RUN --pause--> pause --> resume / restart / lobby
```

### State flags
- `G.title` stays true on every menu screen, so the existing guards and the title render branch keep working.
- `UI.scr` names the current menu screen, and `document.body.dataset.scr` mirrors it for CSS.
- `G.mode` is `'survival'` or `'story'`, set at run start. `G.stage` holds the story stage definition.

### Router
- Each screen is one `div.overlay.scr`, added after `#cls` (line 461). New CSS goes in a new readable `<style>` block.
- New JS is one multi-line block after the title section (about line 1744).
- `SCR.go(id)` hides the other screens, shows the target, sets `UI.scr`, and handles Enter, Space and Escape per screen. It hooks into the title branch of the keydown handler (1768).
- `showTitle()` splits into two parts:
  - `enterMenus()` takes the state half: `reset(true)`, `closeMe()`, `G.title=true`, `body.titling`, `G.paused=true`, idle hero.
  - `SCR.go('landing'|'lobby')` shows the screen.
- Pause "title" (1764) and a new results "lobby" button both call `enterMenus(); SCR.go('lobby')`.

### Screens

**Landing**
- Reuse the current `#title` element by id, because other code hides it by id. Rebuild it as the logo plus "tap to start".
- The head script adds `html.boot` when no dev param is set, so the landing is plain HTML that shows before three.js loads. "tap to start" appears once the module adds `body.ready`.
- The tap unlocks audio, runs the Android fullscreen and lock, then goes to the lobby.
- The keyboard legend stays here for fine pointers only.

**Lobby**
- The 3D arena stays behind it, using the title render branch. The hero is the selected class and skin.
- The hero is framed left of centre by a camera target offset in `camStep` (2263) while `UI.scr==='lobby'`.
- Right column: play (primary), characters, settings. Shop arrives in phase 4, and a wallet chip top right in phase 2.

**Character select**
- This is the existing `#cls` 3D pick scene.
- A new flag `G.pickTo='lobby'` makes the pick animation end in the lobby instead of `startGame()`. That is a one-token change at 2304.
- Back (1740) goes to the lobby. Phase 2 moves the title's palette swatches here as skins.

**Mode select**
- Two cards. Story shows progress ("chapter 1 · 2/6"). Survival shows the best wave and kills from `gemArenaBest`.
- Survival sets `G.mode='survival'` and calls `startGame()` with the saved class.

**Results**
- `#over` keeps the survival content and gains, by phase:
  - phase 1: a "lobby" button
  - phase 2: "+N shards"
  - phase 3: a story variant (stars, rewards, next/retry/map)

### Service worker reload and dev modes
- Reload only when `UI.scr` is landing or lobby and no pick animation is running.
- Set `sessionStorage.gaResume='lobby'` before reloading so the player lands back in the lobby.
- `?look`, `?demo` and `?train` keep bypassing the screens.

## 4. Save data

One versioned key holds progress. Device settings keep their current keys.

The key is `gemArenaSave` (JSON), and the previous good copy goes in `gemArenaSave.bak`. The logic lives in `meta/save.js` (pure, no DOM, no imports).

```js
{
  v: 1,                                     // schema version
  created: 0, updated: 0,                   // ms
  runId: 0,                                 // last run that paid out (no double grants)
  wallet: { shards: 0, crystals: 0, crystalsPaid: 0 },   // paid premium tracked apart for refunds/restores
  sel: { char: 'sword' },                   // 'sword' | 'bow'
  chars: { sword: { owned: true, skin: 'rose' }, bow: { owned: true, skin: 'cyan' } },
  skins: { owned: { rose: 1, cyan: 1 } },   // skin id -> count (dupes counted)
  up: {},                                   // meta upgrade ranks, e.g. { hp: 2, dmg: 1 }
  story: { done: {}, seen: {}, cur: 'p-1' },// done['1-3'] = { stars: 2, best: 212 }; seen[dialogueId] = 1
  surv: { best: { wave: 0, kills: 0 }, runs: 0 },
  gacha: { std: { n: 0, r: 0 }, pulls: 0 }, // pulls since last legendary / since last rare+
  iap: { tx: {}, ent: {} },                 // granted transaction ids (idempotency), entitlements
  ledger: [],                               // last 100 wallet changes { t, c, d, why }
  flags: {}
}
```

### Load and migrate
1. Read `gemArenaSave`. If that fails, read `.bak`. If neither exists, migrate from the legacy keys:
   - `gemArenaBest` becomes `surv.best`.
   - `gemArenaCls` becomes `sel.char`.
   - `gemArenaPal` is ignored, because it never worked.
2. Upgrade one version at a time: `while (s.v < SAVE_V) s = MIG[s.v](s)`, with one function per step.
3. Run `repair(s)`:
   - deep-fill missing fields from defaults, so additive changes need no version bump
   - clamp currencies to integers of 0 or more
   - keep unknown ids, because a newer build may have added them
4. If `s.v > SAVE_V`, an older cached build has opened a newer save. The network-first service worker can do this on a weak connection. Run read-only and never write.

### Write
- Write the whole object at run end, on a purchase or pull, on a screen change, and on `visibilitychange` to hidden. Copy the old value to `.bak` first.
- Leave the legacy keys in place. The survival death code keeps writing `gemArenaBest` (dual write), so an old cached build still shows the right best.
- Pay out once per run: `startGame` sets a run id, and `save.runId === id` blocks double grants from re-renders or repeated taps.

### Storage notes
- Call `navigator.storage.persist()` once.
- iOS home-screen apps are exempt from Safari's 7-day storage cap. But the Safari tab and the installed app don't share storage, and a lost phone loses progress until there is cloud save. That is fine for shards. Real money needs cloud save first (section 6).

## 5. Story mode

### Structure
- A prologue (1 stage) plus 5 chapters of 6 stages each (5 normal stages and a boss). Phase 3 ships the prologue and chapter 1 only.
- Stage ids look like `'1-3'`. The data lives in `story/ch1.js` (stages plus dialogue), imported by the module.

```js
{ id: '1-3', name: 'the quiet grove',
  tier: 3,                     // G.wave for the first wave: drives enemy hp, mix, cadence
  el: 'nature',                // element bias for spawns (null = random like survival)
  obj: { type: 'waves' },      // 'waves' | 'survive' { t: 90 } | 'boss'
  waves: [ { q: 6,  mix: { shard: 3, bouncer: 1 } },
           { q: 8,  mix: { shard: 2, bouncer: 2, spitter: 1 } },
           { q: 10, mix: { bouncer: 2, spitter: 2, golem: 1 }, swarm: true } ],
  boss: null,                  // or { name: 'moss titan', el: 'nature', hp: .7 }
  stars: [ 'clear', { hp: .5 }, { time: 150 } ],
  dlg: { pre: '1-3.pre', boss: '1-3.boss', post: '1-3.post' },
  reward: { first: { shards: 120, crystals: 5 }, again: { shards: 30 } } }
```

### Reusing the arena loop: a director

`step()` makes five wave decisions inline. Each one moves behind `DIR()`, which returns either the survival director (current expressions, moved word for word) or the story director:

| Decision | Line | Survival (unchanged) | Story |
|---|---|---|---|
| quota | 1128 / 1130 | `waveQuota(w)` | `stage.waves[i].q` |
| next wave | 1810 | `startWave(G.wave+1)` | the next stage wave, or `victory()` after the last |
| wave-start events | 1811-1814 | titan on %10, gold or swarm on %3 | `boss`, `swarm`, `gold` flags on the wave definition |
| enemy type roll | 1819 | current `ty=` chain | weighted pick from `mix`, element from `el` |
| HUD wave label and banner | 2307, 1131 | `G.wave` | "wave 2/3" and the stage name |

- **Difficulty:** in story, `G.wave` stays the difficulty tier (`tier + i`). Enemy scaling, rock hp and wave tagging (1004, 1050, 1129, 1554) keep working with no edits.
- **Boss:** `spawnBoss()` (1527) gains an optional `{name, el, hp}`. Today's behaviour stays the default.
- **Objectives:**
  - `waves`: the last wave is cleared and no boss is alive.
  - `boss`: the boss is dead.
  - `survive`: `G.time >= t`. Leftover enemies then shatter with `killEnemy(e, true)`, the same path the titan's arrival uses.
- **Defeat:** death in story branches into the story results at the top of the death timeout (1263). The survival code below it is untouched.
- **Victory:** short slow-mo (`G.slowmo`), a "stage clear" banner in the waveBanner style, xp orbs pulled in, the outro dialogue, then results with stars and rewards.
- **Levels:** each stage starts at level 1 like survival, so the upgrade cards stay the core loop. Meta upgrades (phase 4) give a small head start.

### Dialogue and cutscenes
- **Data:** `DLG['1-3.pre'] = [{ who: 'rose', anim: 'jump2', text: '...' }, { who: 'cyan', text: '...' }, { cam: 'boss' }, ...]`.
- **Runner:** `playDialogue(id)` returns a Promise and runs in a menu-like state (`G.title=true`, `G.cine=true`). A new render-loop branch, `cineTick`, sits before the title branch (2305), animates the speakers and moves the camera. `step()` doesn't change.
- **Pre and post dialogue:** both happen outside the run (before `startGame`, after victory), so no gameplay code pauses for story.
- **Layout:** letterbox bars use the existing `#lbox`/`cinBars`. A new `#dlg` box sits at the bottom: a cream card, the speaker's name in Editors Note italic, coloured from their palette.
- **Controls:** tap, Enter or Space finishes the current line, then advances. "skip" (top right) ends the scene. `story.seen[id]` is recorded, and replays offer skip right away.
- **Speakers:** the 3D chibis in the arena. Rose is `hero` with knight gear, Cyan is `hero2` with scout gear, and NPCs use a lazily built third chibi with another palette. No eyes or faces; emotion comes from the 9 existing animations and small hops.
- **Mid-run lines** (for example, when the boss appears) are non-blocking one-liners in `#cinT`.

### Draft premise: "the shattered crown"
For Charlie to approve or replace.

Facet is a meadow world grown from living gem. The prism crown on the heartspire keeps fire, water and nature in balance. One night it cracks. Its pieces rain across the land, and each piece wakes up as a monster coloured by the element where it landed. That is why everything you fight shatters into shards. The biggest pieces grew into gem titans.

- **Heroes:** Rose (the swordsman, a knight in training) and Cyan (the archer, a scout from the shore) gather the pieces. You play your selected class, and both appear in the story.
- **Evolution in the fiction:** the in-run evolution (crown, spikes, aura) is the crown's power waking in whoever carries the shards. Survival is "the endless arena", a training ground where the shards never stop.
- **Chapters:**
  - **Prologue, the night it fell:** a tutorial for moving, auto attack, roll and ultimate.
  - **1, verdant meadow** (nature, today's arena): shard swarms and the moss titan. Rose and Cyan meet Emerald, a grove ranger.
  - **2, ember hollow** (fire): golems, rams and the ember titan. They meet Gold, the old crown-smith who can reforge the crown.
  - **3, tideglass shore** (water): spitters, casters and the tide titan. The twist: the prism mages are collecting shards on purpose.
  - **4, moonfacet peaks** (gem; fits moon cleave, rising moon and crescent rush): Amethyst, a prism mage, changes sides. Twin titans.
  - **5, the heartspire:** the Hollow, a dull colourless gem that wants every gem to stop shining. The hollow titan cycles all three elements. In the ending the crown is reforged and becomes a permanent crown cosmetic.
- **Allies:** Emerald, Gold and Amethyst become skins (their palettes already exist), or later classes.
- **Art work needed:** chapters 2-5 need biome work (ground tint, rock colours, motes) and new boss behaviour. Chapter 1 needs neither.

## 6. Economy and store

There are two currencies:
- **Shards:** earned by playing. Enemies already burst into shards, so the name fits.
- **Crystals:** premium. Small free amounts come from the story.

### Earning
All numbers are placeholders to tune after playtests.
- **Survival:** `floor(kills/5) + 2 x waves cleared + 25 x titans`, plus 1 per golden enemy during gold rush.
  - A wave-20 run (about 180 kills, 2 titans) pays about 125 shards, roughly 25-35 per minute.
  - Quitting from pause pays the same as dying.
- **Story:**
  - first clear: 120 shards (plus 40 per chapter) and 5 crystals
  - repeat clear: 30 shards plus kills/5
  - each star, the first time: 15 shards
  - each chapter clear: 30 crystals
- **Optional:** the first run of the day pays double.

### Spending
- **Skins:** common palette skins can be bought directly for 400 shards. Rare and legendary skins come only from the gacha.
- **Upgrades:** 6 stats (max hp, damage, move speed, magnet, xp gain, roll cooldown), 5 ranks each.
  - Ranks cost 150 / 300 / 500 / 800 / 1200 shards and give +4% each.
  - Maxing everything costs about 17,700 shards, roughly 10 hours.
  - Whether upgrades apply in survival is an open question.
- **Gacha:**
  - 1 pull costs 300 shards or 60 crystals.
  - 10 pulls cost 2,700 shards or 540 crystals, with a rare or better guaranteed.

### Gacha (skins only, one standard banner)
- **Rates:** common 80%, rare 17%, legendary 3%.
- **Pity:**
  - From pull 41 on, the legendary rate rises 5 points per pull, and pull 60 is a guaranteed legendary.
  - A rare or better is guaranteed whenever the last 9 pulls had none.
  - The counters live in `save.gacha.std` and reset on a hit.
- **Duplicates** refund shards: common 60, rare 200, legendary 800.
- **Disclosure:** the odds and the pity rule show on the banner before every pull. Apple guideline 3.1.1 and Google Play both require disclosed odds for paid random items.
- **Testing:** `meta/economy.js` exports a pure `pull(state, rng)`. A node self-test with a seeded RNG runs 100k pulls and checks: no gap over 60 between legendaries, no gap over 10 between rares or better, and rates near the table.

### Store abstraction (`meta/store.js`, no payments yet)

```js
export const PRODUCTS = [
  { id: 'crystals_60',   type: 'consumable',    grant: { crystals: 60 } },
  { id: 'crystals_330',  type: 'consumable',    grant: { crystals: 330 } },
  { id: 'double_shards', type: 'nonconsumable', grant: { ent: 'doubleShards' } },
  { id: 'starter_pack',  type: 'nonconsumable', grant: { crystals: 120, skin: 'sword.amethyst' } },
];
/* provider interface:
   { name, init(ids), products() -> [{ id, title, price }],   price label always comes from the provider
     purchase(id) -> { status: 'ok' | 'cancel' | 'error', txId, receipt },
     finish(txId), restore() -> [{ id, txId }] }
   providers: 'none'  (production now: IAP rows hidden)
              'mock'  (?dev or localhost only: instant fake success)
              later: 'web' (Stripe or PayMongo/GCash checkout), 'play' (TWA + Digital Goods API),
                     'appstore' (Capacitor + StoreKit) */
export async function buy(id) {
  const r = await provider.purchase(id);
  if (r.status !== 'ok') return r;
  if (!(await verify(r))) return { status: 'error' };   /* server check in production; mock returns true */
  grant(id, r.txId);                                    /* idempotent: skips txIds already in save.iap.tx, writes the ledger */
  await provider.finish(r.txId);
  return r;
}
```

### Real money: the constraints (phase 5, after the decisions)
- **iOS:** a home-screen web app can't use Apple in-app purchase. StoreKit needs an App Store app (a Capacitor wrapper, an Apple developer account, and review, where a thin wrapper can be rejected under guideline 4.2). A web app outside the App Store may sell through web checkout.
- **Google Play:** a Play listing (TWA) must use Play Billing (Digital Goods API) for digital items.
- **Needed before any real money:**
  - an account with cloud save (Firebase anonymous auth, linkable later)
  - server-side receipt checks that write the grant (a Cloud Function or the Cloud Run proxy). A receipt service such as RevenueCat can replace most of this.
  - restore purchases
  - refunds that claw back `crystalsPaid` (the balance may go negative and block spending)
  - a privacy policy, merchant and tax setup, odds disclosure, and an age rating that lists random items

## 7. Build order

Each phase ships on its own and keeps survival identical.

### Phase 1a: landscape stage (no new screens)
- **Scope:** section 2, steps 1-9.
- **Test:**
  - Desktop 1440x900 is unchanged: play to wave 3, level up, pause, die, play again.
  - Chrome device mode at 932x430 and 430x932 with touch, plus `?rot=1` on desktop. Check that the joystick direction, tap-to-lock, level-up cards, edge arrows, damage numbers, boss marker, settings, results and scrollable panels all line up.
  - `?demo=gem%20nova`, `?train` and `?look=8` still work.
  - Charlie, on the installed iPhone app: rotation lock on and off, both grips, the flip toggle.
- **Done when:** no rotate note anywhere, nothing renders portrait on a phone, and survival plays the same.

### Phase 1b: landing, lobby, character select, mode select
- **Scope:**
  - a tlw option round for the landing, lobby and mode cards first
  - section 3: `SCR` router, `enterMenus()`, landing (static HTML plus `body.ready`), lobby, `#cls` with `G.pickTo`, mode select (story card per open question 2)
  - pause to lobby, results to lobby, keyboard per screen, the service worker reload rule
- **Test:**
  - the full flow by touch and by keyboard
  - the survival regression list: titan at wave 10, gold rush and swarm, level-up, ultimate, roll, stats panel, pause and restart, death, best saved, play again
  - design-audit at the four sizes

### Phase 2: save and shards
- **Scope:**
  - `meta/save.js` and `meta/economy.js` (earning only), a node self-test, the sw.js entries and version bump
  - "+N shards" on results, a wallet chip in the lobby
  - skin swatches in character select: owned palettes, saved per character. This fixes the dead `gemArenaPal`.
- **Test:**
  - a fresh install
  - an upgrade from the legacy keys: best and class carry over
  - a corrupt save falls back to `.bak`
  - the newer-version guard works
  - no double grants

### Phase 3: story v1 (prologue and chapter 1)
- **Scope:**
  - the `DIR()` refactor, with survival moved word for word, as its own commit; run the survival regression list right after it
  - then the story director, objectives, victory and defeat, `spawnBoss(opts)`
  - the dialogue system, the story map screen (tlw round), the results variants, the story card unlocked, and `story/ch1.js` content
- **Test:**
  - every chapter 1 stage won and lost
  - stars, first-clear vs repeat rewards, skip
  - a reload in the middle of a chapter

### Phase 4: shop, upgrades, gacha (no real money)
- **Scope:**
  - the shop screen
  - upgrades applied at run start
  - the gacha with its odds sheet and pity display
  - `meta/store.js` with the `none` and `mock` providers
- **Test:**
  - the gacha self-test
  - spending, and the insufficient-funds case
  - a mock purchase sent twice with the same txId grants once

### Phase 5: real money
Only after the answers in section 9: platform, account and cloud save, the receipt-check server, restore and refunds, compliance.

### Phase 6: chapters 2-5
Biomes, boss variants, then maybe a third class.

## 8. Risks

1. **Rotated-mode taps land in the wrong place:** a coordinate path gets missed.
   - Mitigation: the full inventory above (37 size reads, 10 `clientX/Y`, 2 rects), `?rot=1` for desktop testing, and a Chrome pass that taps every control.
2. **CSS that reads the viewport silently:** media queries, `vh/vw` and `env()` look right in native landscape and wrong when rotated.
   - Mitigation: convert all of them in phase 1a and check both modes at every size.
3. **iOS rotated-mode limits:** sideways status bar, home indicator on the side, edge gestures, one upright grip while rotation lock is on.
   - Mitigation: accept them, ship the flip toggle, and consider auto-flip later.
4. **Survival breaks during the menu or director refactors.**
   - Mitigation: phase 1 only changes routing. The director refactor lands alone, with survival moved word for word. Run the regression list every phase.
5. **Version skew:** the service worker can serve an older cached build on a weak network.
   - Mitigation: the read-only guard stops it overwriting a newer save. New module URLs must be in `CORE_ASSETS`.
6. **Progress loss:** localStorage only, one device, and separate storage for Safari and the installed app on iOS.
   - Fine for shards. Not acceptable once money is involved.
7. **Edit safety:** the minified one-liners broke three times on 2026-12-01.
   - Mitigation: new code in multi-line blocks and separate modules, plus the check after every edit.
8. **Performance:** the 3D scene renders behind every menu, and the rotated canvas adds compositing on iOS.
   - Mitigation: watch heat and FPS on the iPhone. Cap the menus at 60 fps if needed.
9. **Scope:** story content (dialogue, 30 stages, biomes, bosses) is the biggest cost.
   - Mitigation: ship chapter 1, then decide.
10. **Payments and legal:** store rules, loot-box rules in some countries, tax.
    - Mitigation: phase 5 doesn't start without answers.

## 9. Open questions for Charlie

1. **iOS grip:** the plan defaults to "turn the phone left" (Dynamic Island on the left), with a flip toggle in settings. Do you also want auto-flip from the motion sensor? It costs one iOS permission prompt.
2. **Story card in phase 1:** show Story as a locked card in mode select until chapter 1 ships, or hide it?
3. **Story direction:** is "the shattered crown" OK, or should the gem chibi go to the devo / Bible-walk idea instead?
   - Should the dialogue be English lowercase like the UI, or Taglish?
   - Are the names Rose and Cyan OK?
4. **Upgrades in survival:** do bought upgrades (from shards or real money) apply in survival, or does survival stay pure with its own best?
5. **Currency names:** shards and crystals?
6. **Gacha scope:** skins only? Can players pull with earned shards too?
7. **Real money:** is it really wanted, or is a pretend store enough? If real: web checkout (GCash or cards), Google Play, or the App Store? All three need an account and cloud save first.
8. **Roster:** keep two classes plus skins for now, or plan a third class (for example an Amethyst mage) as a chapter 4 unlock?

Source for iOS orientation lock support: https://caniuse.com/mdn-api_screenorientation_lock
