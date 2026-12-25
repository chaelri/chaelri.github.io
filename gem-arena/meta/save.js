/* Gem Arena save data: one versioned JSON object under gemArenaSave, the previous good copy under gemArenaSave.bak.
   Pure module: no DOM, no imports. The caller passes a localStorage-like store ({getItem, setItem}).
   Device settings (sound, hp bars, fps, camera, flip screen) keep their own keys and are not in here.
   Used now: sel, chars, surv, wallet.shards, runId, ledger, story. The other fields are the agreed schema,
   kept ready for the shop, upgrades (they will apply in survival too), gacha and purchases.
   v2 (story v1): story.done[id] = { m: star bitmask, stars, n: clears, t: best seconds, k: best kills }, story.cur = last stage.
   An older cached build opens a v2 save read-only (loadSave -> ro), so it can never overwrite story progress. */

export const SAVE_V = 2;
export const SAVE_KEY = 'gemArenaSave';
const BAK_KEY = SAVE_KEY + '.bak';
const CHARS = ['sword', 'bow', 'support'];
/* everybody you can pick. A hero missing from here goes back to kael on the next visit */
const HEROES = [...CHARS, 'veya', 'rook', 'bram', 'sable', 'koa', 'iris', 'kiln', 'vex', 'lumi'];

export function defaults(now = 0) {
  return {
    v: SAVE_V,
    created: now, updated: now,
    runId: 0,
    wallet: { shards: 0, crystals: 0, crystalsPaid: 0 },
    sel: { char: 'sword' },
    chars: { sword: { owned: true, skin: 'rose' }, bow: { owned: true, skin: 'cyan' }, support: { owned: true, skin: 'gold' } },
    /* every palette that was free on the old title screen stays owned */
    skins: { owned: { rose: 1, cyan: 1, amethyst: 1, emerald: 1, gold: 1 } },
    up: {},
    /* the forge (js/forge.js): skill levels and what is equipped per hero, monster materials, energy for today, how deep into the wilds */
    forge: { lv: {}, eq: {}, bag: { fire: 0, water: 0, nature: 0, fireC: 0, waterC: 0, natureC: 0, crown: 0 }, en: { d: '', n: 0 }, wild: { top: 0, best: {} } },
    /* the shop: what you unlocked (id: 1), and what you have on. Looks are per hero. Nothing in the shop makes anybody stronger; skill levels live in forge */
    own: {},
    eq: { look: {}, trail: '', ko: '', var: {} },
    /* the climb (js/climb.js): place at the academy, points per hero, the title you wear */
    rank: { n: 999, best: 999, got: {} }, mas: {}, title: '',
    story: { done: {}, seen: {}, cur: '1-1' },
    surv: { best: { wave: 0, kills: 0 }, runs: 0 },
    gacha: { std: { n: 0, r: 0 }, pulls: 0 },
    iap: { tx: {}, ent: {} },
    ledger: [],
    flags: {},
  };
}

/* one function per schema step: MIG[n] turns a v-n save into v-(n+1) */
const MIG = {
  1: (s) => { if (s.story && s.story.cur === 'p-1') s.story.cur = '1-1'; s.v = 2; return s; },
};

const isObj = (o) => o !== null && typeof o === 'object' && !Array.isArray(o);
const int0 = (n) => Math.max(0, Math.floor(Number(n) || 0));

/* deep-fill missing fields from the defaults, keep unknown ids (a newer build may have added them) */
function fill(s, d) {
  for (const k of Object.keys(d)) {
    if (Array.isArray(d[k])) { if (!Array.isArray(s[k])) s[k] = d[k].slice(); }
    else if (isObj(d[k])) { if (!isObj(s[k])) s[k] = structuredClone(d[k]); else fill(s[k], d[k]); }
    else if (typeof s[k] !== typeof d[k]) s[k] = d[k];
  }
  return s;
}

export function repair(s, now = 0) {
  fill(s, defaults(now));
  for (const k of ['shards', 'crystals', 'crystalsPaid']) s.wallet[k] = int0(s.wallet[k]);
  s.surv.best.wave = int0(s.surv.best.wave); s.surv.best.kills = int0(s.surv.best.kills); s.surv.runs = int0(s.surv.runs);
  if (!HEROES.includes(s.sel.char)) s.sel.char = 'sword';
  for (const c of CHARS) if (typeof s.chars[c].skin !== 'string') s.chars[c].skin = c === 'bow' ? 'cyan' : c === 'support' ? 'gold' : 'rose';
  for (const k of Object.keys(s.forge.bag)) s.forge.bag[k] = int0(s.forge.bag[k]);
  s.forge.en.n = Math.min(99, int0(s.forge.en.n)); s.forge.wild.top = Math.min(10, int0(s.forge.wild.top));
  for (const c of Object.keys(s.forge.lv)) { if (!isObj(s.forge.lv[c])) { delete s.forge.lv[c]; continue; } for (const k of Object.keys(s.forge.lv[c])) s.forge.lv[c][k] = Math.min(10, int0(s.forge.lv[c][k])); }
  if (s.ledger.length > 100) s.ledger = s.ledger.slice(-100);
  for (const id of Object.keys(s.story.done)) {
    const d = s.story.done[id];
    if (!isObj(d)) { delete s.story.done[id]; continue; }
    for (const k of ['m', 'stars', 'n', 't', 'k']) d[k] = int0(d[k]);
  }
  for (const k of ['n', 'best']) s.rank[k] = Math.min(999, Math.max(1, int0(s.rank[k])));
  for (const c of Object.keys(s.mas)) { const m = s.mas[c]; if (!isObj(m)) { delete s.mas[c]; continue; } m.p = int0(m.p); m.l = Math.min(10, Math.max(1, int0(m.l))); }
  if (typeof s.story.cur !== 'string') s.story.cur = '1-1';
  s.runId = Number(s.runId) || 0;
  return s;
}

function parse(raw) {
  if (!raw) return null;
  try { const s = JSON.parse(raw); return isObj(s) && Number.isInteger(s.v) && s.v >= 1 ? s : null; } catch (e) { return null; }
}

/* first run on a device that played before the save existed: carry over best run, class and colour */
function fromLegacy(store, now) {
  const s = defaults(now), get = (k) => { try { return store.getItem(k); } catch (e) { return null; } };
  try { const b = JSON.parse(get('gemArenaBest') || 'null'); if (isObj(b)) s.surv.best = { wave: int0(b.wave), kills: int0(b.kills) }; } catch (e) { /* keep zero */ }
  const cls = get('gemArenaCls'); if (CHARS.includes(cls)) s.sel.char = cls;
  const pal = get('gemArenaPal'); if (pal && s.skins.owned[pal]) s.chars[s.sel.char].skin = pal;
  return s;
}

/* -> { s, ro }. ro = an older cached build opened a newer save: play, but never write it */
export function loadSave(store, now = 0) {
  let raw = null, bak = null;
  try { raw = store.getItem(SAVE_KEY); bak = store.getItem(BAK_KEY); } catch (e) { /* storage blocked */ }
  let s = parse(raw) || parse(bak);
  if (!s) return { s: repair(fromLegacy(store, now), now), ro: false };
  if (s.v > SAVE_V) return { s: repair(s, now), ro: true };
  while (s.v < SAVE_V) s = MIG[s.v](s);
  return { s: repair(s, now), ro: false };
}

export function writeSave(store, s, now = 0) {
  if (s.v > SAVE_V) return false;
  s.updated = now;
  try {
    const json = JSON.stringify(s), old = store.getItem(SAVE_KEY);
    if (old === json) return true;
    if (old && parse(old)) store.setItem(BAK_KEY, old);
    store.setItem(SAVE_KEY, json);
    return true;
  } catch (e) { return false; }
}
