// Pure game logic, no React or Skia imports, so it runs headless in tests.
// World units are screen points. The renderer reads the state and drains `events`.

export const UPGRADES = {
  bolt:   { name: 'Gem bolt',     text: 'Another shard every volley',          max: 5 },
  rate:   { name: 'Quick facet',  text: 'Fire 18% faster',                     max: 5 },
  power:  { name: 'Hard cut',     text: 'All damage +25%',                     max: 6 },
  blade:  { name: 'Orbit shards', text: 'A shard circles you and slices',      max: 5 },
  nova:   { name: 'Nova pulse',   text: 'A burst around you every few seconds', max: 5 },
  chain:  { name: 'Spark',        text: 'Lightning jumps between enemies',     max: 5 },
  pierce: { name: 'Needle',       text: 'Bolts pass through one more enemy',   max: 3 },
  speed:  { name: 'Light step',   text: 'Move 10% faster',                     max: 4 },
  magnet: { name: 'Magnet',       text: 'Pull XP from much further',           max: 4 },
  heart:  { name: 'Gem heart',    text: '+25 max health and heal fully',       max: 5 },
};

export const KINDS = {
  shard:  { hp: 16,  speed: 62, r: 13, dmg: 8,  xp: 1 },
  dart:   { hp: 11,  speed: 112, r: 10, dmg: 6, xp: 1 },
  brute:  { hp: 90,  speed: 40, r: 22, dmg: 16, xp: 5 },
  titan:  { hp: 900, speed: 46, r: 46, dmg: 28, xp: 40 },
};

export function createGame(rand = Math.random) {
  return {
    rand, t: 0, over: false, kills: 0, score: 0,
    p: { x: 0, y: 0, hp: 100, max: 100, inv: 0, face: 1, moving: false },
    lv: 1, xp: 0, need: 3, pending: 0, up: {},
    enemies: [], bolts: [], gems: [], parts: [], nums: [], rings: [], arcs: [], events: [],
    spawnT: 0.3, fireT: 0.4, novaT: 2, chainT: 1.5, nextTitan: 60,
    shake: 0, combo: 0, comboT: 0, bestCombo: 0, spin: 0,
  };
}

const L = (g, k) => g.up[k] || 0;

function nearest(g, x, y, range, skip) {
  let best = null, bd = range * range;
  for (const e of g.enemies) {
    if (e.dead || (skip && skip.has(e))) continue;
    const d = (e.x - x) ** 2 + (e.y - y) ** 2;
    if (d < bd) { bd = d; best = e; }
  }
  return best;
}

function burst(g, x, y, kind, n, speed) {
  if (g.parts.length > 220) return;
  for (let i = 0; i < n; i++) {
    const a = g.rand() * Math.PI * 2, v = speed * (0.4 + g.rand() * 0.8);
    g.parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, t: 0, life: 0.35 + g.rand() * 0.25, s: 3 + g.rand() * 4, kind });
  }
}

function hurt(g, e, dmg, kx = 0, ky = 0) {
  const crit = g.rand() < 0.12;
  const d = Math.round(dmg * (1 + 0.25 * L(g, 'power')) * (crit ? 2 : 1));
  e.hp -= d;
  e.flash = 0.09;
  if (e.kind !== 'titan') { e.x += kx; e.y += ky; }
  if (g.nums.length < 40) g.nums.push({ x: e.x, y: e.y - e.r, v: d, crit, t: 0 });
  g.events.push('hit');
  if (e.hp <= 0 && !e.dead) kill(g, e);
}

function kill(g, e) {
  e.dead = true;
  g.kills++;
  g.combo++;
  g.comboT = 2.2;
  g.bestCombo = Math.max(g.bestCombo, g.combo);
  g.score += KINDS[e.kind].xp * 10 + g.combo;
  const big = e.kind === 'titan' || e.kind === 'brute';
  burst(g, e.x, e.y, e.kind, big ? 22 : 7, big ? 210 : 140);
  g.gems.push({ x: e.x, y: e.y, v: KINDS[e.kind].xp, pull: false });
  if (e.kind === 'titan') {
    g.shake = 14;
    g.events.push('boom');
    for (const gem of g.gems) gem.pull = true; // the whole floor flies to you
  } else {
    g.events.push('kill');
  }
}

export function spawn(g, kind, dist) {
  const a = g.rand() * Math.PI * 2, k = KINDS[kind];
  const scale = 1 + g.t / 75 + Math.max(0, g.t - 180) / 40;
  const hp = Math.round(k.hp * scale * (kind === 'titan' ? 1 + g.t / 120 : 1));
  const e = { kind, x: g.p.x + Math.cos(a) * dist, y: g.p.y + Math.sin(a) * dist, r: k.r, hp, max: hp, flash: 0, blade: 0, dead: false };
  g.enemies.push(e);
  return e;
}

function director(g, dt, dist) {
  if (g.t >= g.nextTitan) {
    g.nextTitan += 60;
    spawn(g, 'titan', dist);
    g.shake = 8;
    g.events.push('titan');
  }
  g.spawnT -= dt;
  if (g.spawnT > 0 || g.enemies.length >= 140) return;
  g.spawnT = Math.max(0.22, 1.0 - g.t / 240);
  const pack = 1 + Math.floor(g.t / 40) + (g.rand() < 0.08 ? 6 : 0);
  for (let i = 0; i < pack; i++) {
    const roll = g.rand();
    spawn(g, g.t > 45 && roll < 0.08 ? 'brute' : g.t > 20 && roll < 0.3 ? 'dart' : 'shard', dist + g.rand() * 60);
  }
}

function weapons(g, dt) {
  const p = g.p;
  g.fireT -= dt;
  if (g.fireT <= 0) {
    const target = nearest(g, p.x, p.y, 330);
    if (target) {
      g.fireT = 0.62 * Math.pow(0.82, L(g, 'rate'));
      const n = 1 + L(g, 'bolt'), base = Math.atan2(target.y - p.y, target.x - p.x);
      for (let i = 0; i < n; i++) {
        const a = base + (i - (n - 1) / 2) * 0.17;
        g.bolts.push({ x: p.x, y: p.y, vx: Math.cos(a) * 520, vy: Math.sin(a) * 520, a, t: 0, left: 1 + L(g, 'pierce'), hit: new Set() });
      }
      g.events.push('shoot');
    }
  }
  if (L(g, 'nova')) {
    g.novaT -= dt;
    if (g.novaT <= 0) {
      g.novaT = 4.2 - 0.4 * L(g, 'nova');
      const R = 90 + 18 * L(g, 'nova');
      g.rings.push({ x: p.x, y: p.y, r: R, t: 0 });
      g.shake = Math.max(g.shake, 4);
      g.events.push('nova');
      for (const e of g.enemies) {
        const dx = e.x - p.x, dy = e.y - p.y, d = Math.hypot(dx, dy) || 1;
        if (!e.dead && d < R + e.r) hurt(g, e, 14 + 8 * L(g, 'nova'), (dx / d) * 36, (dy / d) * 36);
      }
    }
  }
  if (L(g, 'chain')) {
    g.chainT -= dt;
    if (g.chainT <= 0) {
      const seen = new Set(), pts = [{ x: p.x, y: p.y }];
      let from = p;
      for (let i = 0; i < 2 + L(g, 'chain'); i++) {
        const e = nearest(g, from.x, from.y, i ? 140 : 260, seen);
        if (!e) break;
        seen.add(e);
        pts.push({ x: e.x, y: e.y });
        hurt(g, e, 18 + 5 * L(g, 'chain'));
        from = e;
      }
      if (pts.length > 1) {
        g.chainT = 2.4 - 0.22 * L(g, 'chain');
        g.arcs.push({ pts, t: 0 });
        g.events.push('zap');
      }
    }
  }
}

export function bladePositions(g) {
  const n = L(g, 'blade'), out = [];
  for (let i = 0; i < n; i++) {
    const a = g.spin + (i / n) * Math.PI * 2;
    out.push({ x: g.p.x + Math.cos(a) * 68, y: g.p.y + Math.sin(a) * 68, a });
  }
  return out;
}

// input: { x, y } with length 0..1. view: half the screen diagonal, for off-screen spawns.
export function step(g, dt, input, view = 480) {
  if (g.over || g.pending > 0) return;
  const p = g.p;
  g.t += dt;
  g.spin += dt * 3.4;
  p.inv = Math.max(0, p.inv - dt);
  g.shake = Math.max(0, g.shake - dt * 40);
  g.comboT -= dt;
  if (g.comboT <= 0) g.combo = 0;

  const speed = 150 * (1 + 0.1 * L(g, 'speed'));
  p.x += input.x * speed * dt;
  p.y += input.y * speed * dt;
  p.moving = Math.hypot(input.x, input.y) > 0.1;
  if (Math.abs(input.x) > 0.1) p.face = Math.sign(input.x);

  director(g, dt, view);
  weapons(g, dt);

  const blades = bladePositions(g);
  for (const e of g.enemies) {
    if (e.dead) continue;
    e.flash = Math.max(0, e.flash - dt);
    e.blade = Math.max(0, e.blade - dt);
    const dx = p.x - e.x, dy = p.y - e.y, d = Math.hypot(dx, dy) || 1;
    const sp = KINDS[e.kind].speed * (1 + Math.min(1.1, g.t / 220)); // late game outruns you
    e.x += (dx / d) * sp * dt;
    e.y += (dy / d) * sp * dt;
    if (!e.blade) {
      for (const b of blades) {
        if ((e.x - b.x) ** 2 + (e.y - b.y) ** 2 < (e.r + 10) ** 2) {
          e.blade = 0.35;
          hurt(g, e, 14 + 2 * L(g, 'blade'), (-dx / d) * 14, (-dy / d) * 14);
          break;
        }
      }
    }
    if (!e.dead && !p.inv && d < e.r + 13) {
      p.hp -= KINDS[e.kind].dmg;
      p.inv = 0.6;
      g.shake = 10;
      g.combo = 0;
      g.events.push('hurt');
      if (p.hp <= 0) {
        p.hp = 0;
        g.over = true;
        g.events.push('die');
        burst(g, p.x, p.y, 'hero', 30, 220);
      }
    }
  }

  // push crowded enemies apart so a swarm reads as a swarm, not one blob
  for (let i = 0; i < g.enemies.length; i++) {
    const a = g.enemies[i];
    for (let j = i + 1; j < g.enemies.length; j++) {
      const b = g.enemies[j], min = (a.r + b.r) * 0.85;
      const dx = b.x - a.x, dy = b.y - a.y, d2 = dx * dx + dy * dy;
      if (d2 > 0 && d2 < min * min) {
        const d = Math.sqrt(d2), push = ((min - d) / d) * 0.25;
        a.x -= dx * push; a.y -= dy * push;
        b.x += dx * push; b.y += dy * push;
      }
    }
  }

  for (const b of g.bolts) {
    b.t += dt;
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    for (const e of g.enemies) {
      if (b.left <= 0) break;
      if (e.dead || b.hit.has(e)) continue;
      if ((e.x - b.x) ** 2 + (e.y - b.y) ** 2 < (e.r + 6) ** 2) {
        b.hit.add(e);
        b.left--;
        hurt(g, e, 17, b.vx * 0.012, b.vy * 0.012);
      }
    }
  }

  const reach = 95 + 45 * L(g, 'magnet');
  for (const gem of g.gems) {
    const dx = p.x - gem.x, dy = p.y - gem.y, d = Math.hypot(dx, dy) || 1;
    if (d < reach) gem.pull = true;
    if (!gem.pull) continue;
    const move = Math.min(d, 460 * dt);
    gem.x += (dx / d) * move;
    gem.y += (dy / d) * move;
    if (d < 16) {
      gem.got = true;
      g.xp += gem.v;
      g.events.push('gem');
    }
  }
  while (g.xp >= g.need) {
    g.xp -= g.need;
    g.lv++;
    g.pending++;
    g.need = Math.round(2 + g.lv * 2.6 + g.lv * g.lv * 0.3);
    g.events.push('level');
  }

  for (const q of g.parts) { q.t += dt; q.x += q.vx * dt; q.y += q.vy * dt; q.vx *= 0.9; q.vy *= 0.9; }
  for (const n of g.nums) { n.t += dt; n.y -= 34 * dt; }
  for (const r of g.rings) r.t += dt;
  for (const a of g.arcs) a.t += dt;

  g.enemies = g.enemies.filter((e) => !e.dead);
  g.bolts = g.bolts.filter((b) => b.t < 0.8 && b.left > 0);
  g.gems = g.gems.filter((x) => !x.got);
  g.parts = g.parts.filter((x) => x.t < x.life);
  g.nums = g.nums.filter((x) => x.t < 0.55);
  g.rings = g.rings.filter((x) => x.t < 0.35);
  g.arcs = g.arcs.filter((x) => x.t < 0.18);
}

export function choices(g) {
  const open = Object.keys(UPGRADES).filter((k) => L(g, k) < UPGRADES[k].max);
  for (let i = open.length - 1; i > 0; i--) {
    const j = Math.floor(g.rand() * (i + 1));
    [open[i], open[j]] = [open[j], open[i]];
  }
  return open.slice(0, 3);
}

export function pick(g, key) {
  if (key) {
    g.up[key] = L(g, key) + 1;
    if (key === 'heart') {
      g.p.max += 25;
      g.p.hp = g.p.max;
    }
  }
  g.pending = Math.max(0, g.pending - 1);
  g.p.inv = Math.max(g.p.inv, 0.8); // a moment to re-find your thumb
}
