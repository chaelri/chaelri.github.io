import { initializeApp } from 'https://www.gstatic.com/firebasejs/11.0.2/firebase-app.js';
import * as F from 'https://www.gstatic.com/firebasejs/11.0.2/firebase-database.js';

export const DB_URL = 'https://chaelri-hub-2612-default-rtdb.asia-southeast1.firebasedatabase.app';

export function rng(str) {
  let h = 2166136261;
  for (const c of str) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    return ((h ^= h >>> 16) >>> 0) / 4294967296;
  };
}

export function mix(a, r = Math.random) {
  const out = [...a];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

export function uid() {
  return Math.random().toString(36).slice(2, 9);
}

export function esc(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

/* Unseen-first shuffled deck helper persisted in localStorage */
export function makeDeck(byCat, mixLabel, storageKey, count = 60, idFn = (x) => x) {
  function readUsed() {
    try { return JSON.parse(localStorage.getItem(storageKey) || '[]'); } catch { return []; }
  }
  function markSeen(item) {
    const id = idFn(item);
    const u = readUsed();
    if (!u.includes(id)) {
      try { localStorage.setItem(storageKey, JSON.stringify([...u.slice(-600), id])); } catch {}
    }
  }
  function pile(cat) {
    const used = readUsed();
    const all = byCat[cat] || [];
    const fresh = all.filter((x) => !used.includes(idFn(x)));
    if (fresh.length < Math.min(12, Math.ceil(all.length * 0.3))) {
      const keep = used.filter((id) => !all.some((x) => idFn(x) === id));
      try { localStorage.setItem(storageKey, JSON.stringify(keep)); } catch {}
    }
    const rest = all.filter((x) => !fresh.includes(x));
    return [...mix(fresh), ...mix(rest)].map((item) => ({ item, cat }));
  }
  function draw(cat) {
    if (cat !== mixLabel) return pile(cat).slice(0, count);
    const piles = Object.keys(byCat).map(pile);
    const out = [];
    const seenIds = new Set();
    for (let n = 0; out.length < count; n++) {
      let added = false;
      for (const p of mix(piles)) {
        const entry = p[n];
        if (!entry) continue;
        const id = idFn(entry.item);
        if (!seenIds.has(id)) {
          seenIds.add(id);
          out.push(entry);
          added = true;
          if (out.length >= count) break;
        }
      }
      if (!added) break;
    }
    return out;
  }
  return { draw, markSeen };
}

/* Animated letter-by-letter display for Gulo and auto-fitted big words */
const pen = document.createElement('canvas').getContext('2d');
const widthCache = {};
const charWidth = (c) => (widthCache[c] ??= ((pen.font = '800 100px Archivo'), pen.measureText(c).width / 100));

function jumbleWord(ids, ch, r, prev) {
  const say = (a) => a.map((id) => ch[id]).join('');
  const ban = [say(ids), prev && say(prev)];
  let best = prev || ids;
  let low = 1e9;
  for (let n = 0; n < 40 && low; n++) {
    const t = mix(ids, r);
    if (ban.includes(say(t))) continue;
    const same = t.filter((id, k) => ch[id] === ch[ids[k]]).length;
    if (same < low) { low = same; best = t; }
  }
  return best;
}

export function Word(host) {
  let key = '', solved = null, turn = 0, r = null, ch = [], els = [], inOrder = [], mixed = [];
  const run = (rows, gap) => {
    const at = {};
    let max = 0;
    rows.forEach((row, rowIdx) => {
      let x = 0;
      row.forEach((ids, k) => {
        if (k) x += 0.35;
        ids.forEach((id) => {
          at[id] = [x, rowIdx];
          x += charWidth(ch[id]) + gap;
        });
      });
      x -= gap;
      max = Math.max(max, x);
      for (const ids of row) for (const id of ids) at[id][0] -= x / 2;
    });
    return { at, max };
  };
  const place = () => {
    if (!key) return;
    const W = host.clientWidth, H = host.clientHeight;
    if (!W || !H) return;
    let fit = null;
    for (const cut of [(a) => [a], (a) => a.map((x) => [x])]) {
      const a = run(cut(mixed), 0.12);
      const b = run(cut(inOrder), 0);
      const n = cut(mixed).length;
      const size = Math.min(W / Math.max(a.max, b.max), H / (n * 0.95), H * 0.62);
      if (!fit || size > fit.size * 1.05) fit = { a, b, n, size };
    }
    host.style.fontSize = fit.size + 'px';
    const at = (solved ? fit.b : fit.a).at;
    els.forEach((e, i) => {
      const [x, rowIdx] = at[i];
      e.style.transform = `translate(${x}em,calc(-50% + ${(rowIdx - (fit.n - 1) / 2) * 0.95}em))`;
    });
  };
  return {
    place,
    set(text, seed, done, again = 0) {
      const k = text + seed;
      if (k === key && done === solved && again === turn) return;
      const fresh = k !== key;
      solved = done;
      if (fresh) {
        key = k;
        turn = 0;
        r = rng(k);
        ch = [];
        inOrder = text.split(' ').map((t) => [...t].map((c) => ch.push(c) - 1));
        mixed = inOrder.map((ids) => jumbleWord(ids, ch, r));
        for (; turn < again; turn++) mixed = inOrder.map((ids, w) => jumbleWord(ids, ch, r, mixed[w]));
        els = ch.map((c, i) => {
          const e = document.createElement('span');
          e.textContent = c;
          e.style.animationDelay = mixed.flat().indexOf(i) * 25 + 'ms';
          return e;
        });
        host.replaceChildren(...els);
        host.classList.add('still');
      }
      for (; turn < again; turn++) mixed = inOrder.map((ids, w) => jumbleWord(ids, ch, r, mixed[w]));
      place();
      if (fresh) {
        host.offsetWidth;
        host.classList.remove('still');
      }
    },
  };
}

/* Recorded SFX on big screen only (never oscillator synths) */
export function createAudio(isPhone) {
  const map = {
    hit: '../gulo/sfx/hit.mp3',
    pass: '../gulo/sfx/pass.mp3',
    tick: '../gulo/sfx/tick.mp3',
    time: '../gulo/sfx/time.mp3',
    buzz: './sfx/buzz.mp3',
    flip: './sfx/flip.mp3',
    cue: './sfx/cue.mp3',
  };
  const snd = isPhone
    ? {}
    : Object.fromEntries(Object.entries(map).map(([k, src]) => [k, Object.assign(new Audio(src), { preload: 'auto' })]));
  return (name) => {
    const a = snd[name];
    if (!a) return;
    a.currentTime = 0;
    a.play().catch(() => {});
  };
}

export function keepAwake() {
  let lock = null;
  const grab = async () => {
    if (!lock || lock.released) {
      try { lock = await navigator.wakeLock.request('screen'); } catch {}
    }
  };
  addEventListener('pointerdown', grab);
  document.addEventListener('visibilitychange', () => document.hidden || grab());
  grab();
}

export function connectParty(room, isPhone, onChange) {
  const db = F.getDatabase(initializeApp({ databaseURL: DB_URL }));
  const base = `party/${room}`;
  const ref = (p = '') => F.ref(db, p ? `${base}/${p}` : base);
  const me = isPhone ? 'phone' : 'tv';
  const other = isPhone ? 'tv' : 'phone';
  const sid = uid();

  const ctx = {
    room,
    isPhone,
    skew: 0,
    up: false,
    mate: false,
    loaded: false,
    data: null,
    now: () => Date.now() + ctx.skew,
    ref,
    set: (p, val) => F.set(ref(p), val),
    update: (p, val) => F.update(ref(p), val),
    remove: (p) => F.remove(ref(p)),
    tx: (p, fn) => F.runTransaction(ref(p), fn),
  };

  const notify = () => queueMicrotask(onChange);
  F.onValue(F.ref(db, '.info/serverTimeOffset'), (s) => { ctx.skew = s.val() || 0; });
  F.onValue(F.ref(db, '.info/connected'), (s) => {
    ctx.up = !!s.val();
    if (ctx.up) {
      const seat = ref(`seat/${me}/${sid}`);
      F.onDisconnect(seat).remove();
      F.set(seat, true);
    }
    notify();
  });
  addEventListener('pagehide', () => F.remove(ref(`seat/${me}/${sid}`)));
  addEventListener('pageshow', (e) => { if (e.persisted && ctx.up) F.set(ref(`seat/${me}/${sid}`), true); });
  F.onValue(ref(`seat/${other}`), (s) => { ctx.mate = s.exists(); notify(); });
  F.onValue(ref(''), (s) => {
    ctx.data = s.val() || {};
    ctx.loaded = true;
    notify();
  });

  return ctx;
}
