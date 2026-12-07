// Headless bot runs: `node tests/sim.mjs`. The bot flees nearby enemies, else collects XP.
import { readFileSync } from 'node:fs';
const src = readFileSync(new URL('../game/engine.js', import.meta.url), 'utf8');
const E = await import('data:text/javascript,' + encodeURIComponent(src));
const rng = (s) => () => ((s = (s * 16807) % 2147483647) / 2147483647);
for (const seed of [1, 7, 42, 99, 1234]) {
  const g = E.createGame(rng(seed));
  let peak = 0, firstLevel = 0;
  const t0 = performance.now(); let frames = 0;
  while (!g.over && g.t < 600) {
    let x = 0, y = 0;
    for (const e of g.enemies) { const dx = g.p.x - e.x, dy = g.p.y - e.y, d = Math.hypot(dx, dy) || 1; if (d < 130) { x += dx / d * (130 - d); y += dy / d * (130 - d); } }
    if (!x && !y && g.gems[0]) { x = g.gems[0].x - g.p.x; y = g.gems[0].y - g.p.y; }
    else { x += -y * 0.6; y += x * 0.3; }
    const m = Math.hypot(x, y) || 1;
    E.step(g, 1 / 60, { x: x / m, y: y / m });
    frames++;
    g.events.length = 0;
    peak = Math.max(peak, g.enemies.length);
    while (g.pending) { firstLevel ||= g.t; E.pick(g, E.choices(g)[0]); }
    if (!Number.isFinite(g.p.x + g.p.hp)) throw new Error('NaN');
  }
  console.log(`seed ${seed}: ${g.t.toFixed(0)}s lv${g.lv} kills ${g.kills} peak ${peak} firstLv ${firstLevel.toFixed(1)}s ${((performance.now() - t0) / frames).toFixed(3)}ms/step`);
}
