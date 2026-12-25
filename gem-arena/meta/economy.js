/* Gem Arena economy: earning shards. Pure module, no DOM, no imports. All numbers are placeholders to tune after playtests.
   Spending (shop, upgrades, gacha) comes later; upgrades will apply in survival too, so they read save.up at run start. */

const int0 = (n) => Math.max(0, Math.floor(Number(n) || 0));

/* survival: kills / 5 + 2 per wave cleared + 25 per titan (one every 10th wave, so a cleared wave 10 means a titan fell) */
export function survivalShards({ wave, kills }) {
  const cleared = Math.max(0, int0(wave) - 1);
  return Math.floor(int0(kills) / 5) + 2 * cleared + 25 * Math.floor(cleared / 10);
}

/* story: which of the three star goals a result meets. res = { win, time, kills, hp } (hp = share of max hp left) */
export function starsMet(stage, res) {
  return stage.stars.map((g) => !!res.win && (
    g.k === 'clear' ? true :
    g.k === 'hp' ? res.hp >= g.v :
    g.k === 'time' ? res.time <= g.v :
    g.k === 'kills' ? res.kills >= g.v : false));
}

export const STAR_SHARDS = 15;

/* -> { shards, first, newStars: [bool x3], parts: [[label, n]] }. prev = save.story.done[id] or undefined. Does not touch the save. */
export function storyReward(stage, res, prev) {
  const met = starsMet(stage, res), had = int0(prev && prev.m);
  const newStars = met.map((m, i) => m && !(had & (1 << i)));
  const parts = [];
  if (!res.win) {
    const k = Math.floor(int0(res.kills) / 5);
    if (k) parts.push(['kills', k]);
    return { shards: k, first: false, newStars, met, parts };
  }
  const first = !prev || !int0(prev.n);
  if (first) parts.push(['first clear', stage.reward.first]);
  else { parts.push(['clear', stage.reward.again]); const k = Math.floor(int0(res.kills) / 5); if (k) parts.push(['kills', k]); }
  const ns = newStars.filter(Boolean).length;
  if (ns) parts.push([ns === 1 ? 'new star' : ns + ' new stars', ns * STAR_SHARDS]);
  return { shards: parts.reduce((a, p) => a + p[1], 0), first, newStars, met, parts };
}

/* record a story result in the save: best time, best kills, star mask, clear count */
export function recordStage(save, id, stage, res) {
  const d = save.story.done[id] || (save.story.done[id] = { m: 0, stars: 0, n: 0, t: 0, k: 0 });
  if (!res.win) return d;
  starsMet(stage, res).forEach((m, i) => { if (m) d.m |= 1 << i; });
  d.stars = [0, 1, 2].filter((i) => d.m & (1 << i)).length;
  d.n = int0(d.n) + 1;
  const t = Math.round(res.time);
  if (!d.t || t < d.t) d.t = t;
  if (res.kills > int0(d.k)) d.k = int0(res.kills);
  return d;
}

/* pay once per run: save.runId blocks a second grant for the same run (re-renders, repeated taps) */
export function grant(save, n, why, runId, now = 0) {
  n = int0(n);
  if (runId && save.runId === runId) return 0;
  if (runId) save.runId = runId;
  if (!n) return 0;
  save.wallet.shards = int0(save.wallet.shards) + n;
  save.ledger.push({ t: now, c: 'shards', d: n, why });
  if (save.ledger.length > 100) save.ledger.splice(0, save.ledger.length - 100);
  return n;
}

/* pay for something: true when there was enough */
export function spend(save, n, why, now = 0) {
  n = int0(n);
  if (int0(save.wallet.shards) < n) return false;
  save.wallet.shards = int0(save.wallet.shards) - n;
  save.ledger.push({ t: now, c: 'shards', d: -n, why });
  if (save.ledger.length > 100) save.ledger.splice(0, save.ledger.length - 100);
  return true;
}

/* a stage is open when it is the first one or the one before it has been cleared */
export function unlocked(stages, done, i) {
  return i === 0 || !!(done[stages[i - 1].id] && int0(done[stages[i - 1].id].n));
}
