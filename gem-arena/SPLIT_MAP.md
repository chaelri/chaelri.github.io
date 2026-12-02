# Gem Arena split map (done 2026-12-02)

The old `<script type="module">` in `index.html` was cut by line range into the files below, byte for byte, with `'use strict';` added at the top of each. Nothing was renamed or rewritten.

## How it loads

- `index.html` keeps a small `<script type="module">` with the original imports (three, addons, `gem-chibi.js`, `meta/`, `story/ch1.js`). It copies them onto `window` (`THREE`, `buildGemChibi`, `STAGES`, `STORY_DLG`, ...).
- Then 12 `<script defer src="./js/<name>.js?v=1">` tags. Deferred classic scripts and module scripts run in one queue in document order, before `DOMContentLoaded`, so the import module always finishes first.
- Classic scripts share one global scope, so every top-level `const`, `let` and `function` is still visible to every file, and reassigned globals (`enemies`, `fx`, `rocks`, `setWeapon`, `gainXp`, ...) keep working. Top-level functions are now also `window` properties; none of the 577 names collides with a built-in `window` property (checked 2026-12-02).

Why not ES modules with a shared `state.js` (the original SPLIT.md plan): about 20 top-level `let`s and the `setWeapon` function are reassigned across sections, and imported bindings are read-only, so every one of those references would have needed a rewrite.

## Files (load order)

| file | old lines | what is in it |
|---|---|---|
| `js/core.js` | 725-817 | `$`, save store (`STORE`, `SV`), math helpers, `ARENA`, sound (synth + Kenney samples), mute |
| `js/world.js` | 818-987 | renderer, scene, camera, bloom composer, lights, meadow world (grass, hedges, trees), elements (`EL`, `ELS`, badges) |
| `js/hero.js` | 988-1169 | hero + hero2 chibis, sword, bow, outlines, motes, knight/scout gear, batching/pooling, starfall charge, `WEAP`, `P`, `U`, `setWeapon`, `applyEl` |
| `js/enemies.js` | 1170-1312 | `TYPES`, enemy colours, boss outline, health bars, enemy lists, `spawnEnemy`, caster telegraphs, smoke, `killEnemy` |
| `js/combat.js` | 1313-1532 | hits, statuses, embers, damage numbers, edge markers, boss portrait, waves, fire hazards, minimap, combo/streak, player HP, drops, enemy projectiles |
| `js/moves.js` | 1533-1774 | XP + level-up cards, evolution, bow skills, active-skill slots, sword pose timelines, slash moves, triple X, prism step, light streaks, nova |
| `js/skills.js` | 1775-1922 | titan boss, death effects, afterimage, crystal rocks, ram lanes, auto skills, loot + buffs, shield, arrows, roll |
| `js/game.js` | 1923-2072 | `G`, `reset`, hero-pick poses, `startGame`, menus (landing, lobby, character select, mode select) |
| `js/story.js` | 2073-2305 | story mode: chapter map, director, results, dialogue, character select scene, skins, character sheet, pause |
| `js/update.js` | 2306-2719 | input (keys, joystick), target mark, `step()` (the game update), `tickFx`, crescent slash fx, nova wave |
| `js/camera.js` | 2720-2824 | prism-step camera, HP style + settings panel, burn/chill visuals, starfall camera, `camStep` |
| `js/main.js` | 2825-2928 | clock, dev demos (`?txdemo` ...), fps cap, zoom blocking, the animation loop, phone controls, `?demo` / `?train`, shader warm-up, boot, `window.__arena` |

## Checks used

- `node tests/parity.mjs` (seeded `Math.random`, virtual clock, fake timers; landing > lobby > chars > modes, 600 frames survival per hero with movement, level-ups and a death, story stage 1): byte-identical to `tests/baseline.json`, zero errors, zero 404s.
- `PARITY_SIZE=430x932` and `360x780`: zero errors. `--offline`: boots from the service worker cache with the server stopped.

## Found while splitting

- In the offline check (fresh profile, one online load), sound files and `/devo/assets/EditorsNote-Italic.ttf` came back 504: they were fetched before the service worker took control, so they were never cached. Not caused by the split; `sw.js` sound handling is unchanged.
