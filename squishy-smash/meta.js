import * as G from './game.js';
import { ICON, face } from './icons.js';
import { WORLDS } from './worlds.js';

const $ = id => document.getElementById(id);
const { load, hooks } = G;

/* ---------- catalog ---------- */
const SHOP = {
  weapons: [['mallet', 'mallet', 0, 'the classic'], ['pan', 'frying pan', 150, 'wide hit'], ['glove', 'boxing glove', 400, 'double damage'], ['anvil', 'anvil', 900, 'crushes big ones'], ['donut', 'giant donut', 2000, 'huge sweet slam']],
  trays: [['strawberry', 'strawberry milk', 0], ['mint', 'mint picnic', 200], ['ocean', 'ocean pop', 350], ['galaxy', 'night galaxy', 700], ['royal', 'royal gold', 1500]],
  hats: [['none', 'no hat', 0], ['party', 'party hat', 120], ['flower', 'daisy', 250], ['phones', 'headphones', 500], ['crown', 'tiny crown', 1200]],
  bursts: [['classic', 'hearts and stars', 0], ['party', 'confetti party', 300], ['bubble', 'bubble pop', 450], ['love', 'love bomb', 600], ['galaxy', 'star nova', 1000]],
  upgrades: [['power', 'bigger hits', 200, '+10% hit size per level'], ['greed', 'coin magnet', 250, '+25% coins per level'], ['charge', 'mega charger', 220, 'mega fills faster']],
};
const KIND = { weapons: 'tool', trays: 'theme', hats: 'hat', bursts: 'fx' };
const SLOT = { trays: 'theme', hats: 'hat', bursts: 'fx' };
const MAXLV = 5;

/* ---------- save ---------- */
const KEY = 'squishy-save-v1';
const fresh = { coins: 0, xp: 0, level: 1, own: { weapons: ['mallet'], trays: ['strawberry'], hats: ['none'], bursts: ['classic'] },
  use: { weapons: 'mallet', trays: 'strawberry', hats: 'none', bursts: 'classic' }, stars: {}, best: {}, stats: { pop: 0, combo: 0, mega: 0, boss: 0, zen: 0 }, won: [], up: { power: 0, greed: 0, charge: 0 }, goals: null, gift: '', streak: 0, sound: true };
let S;
try { S = { ...structuredClone(fresh), ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { S = structuredClone(fresh); }
S.stats = { ...fresh.stats, ...S.stats };
const store = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch {} };

/* ---------- goals ---------- */
const GOALS = [
  { key: 'pop', text: n => `squish ${n} critters`, base: 30, grow: 30, reward: 60 },
  { key: 'combo', text: n => `reach a x${n} combo`, base: 8, grow: 4, reward: 80, best: true },
  { key: 'mega', text: n => `use mega smash ${n} time${n > 1 ? 's' : ''}`, base: 1, grow: 1, reward: 100 },
  { key: 'bomb', text: n => `pop ${n} bomb critters`, base: 3, grow: 2, reward: 90 },
  { key: 'gold', text: n => `catch ${n} golden critters`, base: 2, grow: 2, reward: 120 },
  { key: 'big', text: n => `burst ${n} big critters`, base: 3, grow: 2, reward: 110 },
];
S.goals ||= GOALS.map(g => ({ key: g.key, tier: 0, have: 0 }));
const def = g => GOALS.find(d => d.key === g.key);
const need = g => def(g).base + def(g).grow * g.tier;
const pay = g => def(g).reward + 40 * g.tier;
function progress(key, amount) {
  const g = S.goals.find(x => x.key === key); if (!g || g.have >= need(g)) return;
  g.have = Math.min(need(g), def(g).best ? Math.max(g.have, amount) : g.have + amount);
  if (g.have >= need(g)) { toast('goal complete!'); G.play('win', 1.3, .6); }
}

/* ---------- wallet and level ---------- */
const xpNeed = () => 20 + S.level * 15;
let round = { coins: 0, pops: 0, combo: 0 };
function paint() {
  document.querySelectorAll('.coins').forEach(e => e.textContent = S.coins.toLocaleString());
  $('lv').textContent = S.level; $('xp').style.width = S.xp / xpNeed() * 100 + '%';
  $('goalDot').classList.toggle('on', S.goals.some(g => g.have >= need(g)));
  $('giftDot').classList.toggle('on', S.gift !== today());
  $('rank').textContent = rank(); $('totalStars').textContent = `★ ${starsTotal()} / 90`; $('playN').textContent = `stage ${unlocked()}`;
}
function earn(n) { S.coins += n; paint(); }
function toast(text) {
  const el = document.createElement('div'); el.className = 'pop big fly'; el.textContent = text; document.body.append(el);
  const x = (innerWidth - el.offsetWidth) / 2, y = innerHeight * .32;
  el.animate([{ transform: `translate(${x}px,${y}px) scale(.3)`, opacity: 0 }, { transform: `translate(${x}px,${y}px) scale(1.15)`, opacity: 1, offset: .2 }, { transform: `translate(${x}px,${y}px)`, opacity: 1, offset: .8 }, { transform: `translate(${x}px,${y - 48}px)`, opacity: 0 }], { duration: 1500 }).onfinish = () => el.remove();
}
function flyCoins(from, n) {
  const to = document.querySelector('#top .coin').getBoundingClientRect();
  const z = innerWidth >= 1024 ? .8 : 1;
  for (let i = 0; i < n; i++) {
    const c = document.createElement('i'); c.className = 'coin fly'; document.body.append(c);
    const mx = from.x + (Math.random() - .5) * 120, my = from.y - 20 - Math.random() * 80;
    const at = (x, y, s) => `translate(${x / z - 10}px,${y / z - 10}px) scale(${s})`;
    c.animate([{ transform: at(from.x, from.y, .5) }, { transform: at(mx, my, 1.3), offset: .35 }, { transform: at(to.x + 10 * z, to.y + 10 * z, .9) }],
      { duration: 620 + i * 70, easing: 'cubic-bezier(.4,0,.6,1)' }).onfinish = () => { c.remove(); if (!i) G.play('clink', 1 + Math.random() * .3, .35); };
  }
}

hooks.pop = ({ type, combo, pos }) => {
  const base = type === 'gold' ? 25 : type === 'big' ? 10 : type === 'bomb' ? 5 : 2;
  const n = Math.round((base + Math.min(5, Math.floor(combo / 3))) * (1 + load.greed * .25));
  round.coins += n; round.pops++; round.combo = Math.max(round.combo, combo);
  S.stats.pop++; S.stats.combo = Math.max(S.stats.combo, combo);
  if (run && !run.zen && !run.over) { run.score += Math.round((type === 'gold' ? 500 : type === 'big' ? 300 : type === 'bomb' ? 150 : 100) * (1 + Math.min(combo, 20) / 10) / 10) * 10; stageHud(); }
  if (run?.zen && G.state().stress <= 2) S.stats.zen = 1;
  if (TROPHIES.some(t => !S.won.includes(t[0]) && stat(t[3]) >= t[4])) queueMicrotask(checkTrophies);
  progress('pop', 1); progress('combo', combo); if (type !== 'normal' && type !== 'mini') progress(type, 1);
  if (++S.xp >= xpNeed()) {
    S.xp = 0; S.level++; const bonus = 50 + S.level * 10; S.coins += bonus; round.coins += bonus;
    toast(`level ${S.level}! +${bonus}`); G.play('up', 1.2, .8);
  }
  earn(n); flyCoins(pos, Math.min(6, 1 + Math.floor(n / 4))); store();
};
hooks.mega = () => { S.stats.mega++; progress('mega', 1); store(); };
hooks.hud = () => queueMicrotask(stageHud);

/* ---------- tools in play ---------- */
const nameOf = (tab, id) => SHOP[tab].find(i => i[0] === id)[1];
function toolbar() {
  const owned = SHOP.weapons.filter(w => S.own.weapons.includes(w[0]));
  // at most three fit a phone: the equipped one plus the two best others
  const show = owned.filter(w => w[0] === S.use.weapons);
  for (const w of [...owned].reverse()) if (show.length < 3 && !show.includes(w)) show.push(w);
  show.sort((a, b) => a[2] - b[2]);
  $('tools').innerHTML = show.map((w, i) => `<button class="tool" data-key="${i + 1}" data-tool="${w[0]}" aria-label="${w[1]}" aria-pressed="${w[0] === S.use.weapons}"><img alt="" src="${thumb('tool', w[0])}"><small>${w[1].split(' ').pop()}</small></button>`).join('');
  G.setTool(S.use.weapons);
}
$('tools').onclick = e => {
  const b = e.target.closest('button'); if (!b) return;
  S.use.weapons = b.dataset.tool; G.setTool(S.use.weapons); G.play('pop', 1.2, .5); store();
  for (const o of $('tools').children) o.setAttribute('aria-pressed', o === b);
};
function sound() { load.sound = S.sound; $('snd').innerHTML = ICON[S.sound ? 'sound' : 'mute']; }
$('snd').onclick = () => { S.sound = !S.sound; sound(); store(); };

/* ---------- curtain transitions ---------- */
let moving = false;
const wait = ms => new Promise(r => setTimeout(r, ms));
async function go(swap) {
  if (moving) return; moving = true;
  const c = $('curtain'), ease = 'cubic-bezier(.7,0,.2,1)';
  c.classList.add('busy'); G.play('up', 1.5, .25);
  await c.animate([{ transform: 'translateY(110%)' }, { transform: 'translateY(0)' }], { duration: 440, easing: ease, fill: 'forwards' }).finished;
  swap();
  await $('cbar').animate([{ width: '0%' }, { width: '100%' }], { duration: 420, fill: 'forwards' }).finished;
  const up = c.animate([{ transform: 'translateY(0)' }, { transform: 'translateY(-110%)' }], { duration: 500, easing: ease, fill: 'forwards' });
  await wait(160); rise();
  await up.finished;
  c.getAnimations().forEach(a => a.cancel()); $('cbar').getAnimations().forEach(a => a.cancel());
  c.classList.remove('busy'); moving = false;
}
function rise(sel = '.scr.on .topline, .scr.on .logo, .scr.on .stack>*, .scr.on .tabs, .scr.on .item') {
  document.querySelectorAll(sel).forEach((el, i) => el.animate([{ opacity: 0, transform: 'translateY(32px) scale(.92)' }, { opacity: 1, transform: 'none' }], { duration: 420, delay: Math.min(i, 9) * 55, easing: 'cubic-bezier(.2,1.5,.4,1)', fill: 'backwards' }));
}
function screen(id) {
  if (id) G.leaveWorld();
  document.querySelectorAll('.scr').forEach(s => s.classList.toggle('on', s.id === id));
  document.body.classList.toggle('playing', !id);
  G.setMode(id ? 'menu' : 'play'); paint();
}

/* ---------- modal ---------- */
function modal(html, onClose) {
  $('card').innerHTML = face(/time's up|come back/.test(html) ? '#9FD3FF' : '#FF9FB8', /time's up/.test(html) ? 'sad' : /come back/.test(html) ? 'sleep' : 'happy') + html; $('modal').classList.add('on');
  $('card').animate([{ transform: 'scale(.5)', opacity: 0 }, { transform: 'scale(1)', opacity: 1 }], { duration: 360, easing: 'cubic-bezier(.2,1.6,.4,1)' });
  $('card').querySelectorAll('button').forEach(b => b.onclick = () => { $('modal').classList.remove('on'); onClose?.(b.dataset.v); });
  $('card').querySelector('button').focus();
}

/* ---------- shop ---------- */
let tab = 'weapons';
const thumbs = {};
const thumb = (kind, id) => thumbs[kind + id] ||= G.thumbnail(kind, id);
const price = n => `<i class="coin"></i>${n.toLocaleString()}`;
function renderShop() {
  $('tabs').innerHTML = Object.keys(SHOP).map(t => `<button data-t="${t}" aria-pressed="${t === tab}">${ICON[t === 'weapons' ? 'power' : t === 'upgrades' ? 'charge' : t]}${t}</button>`).join('');
  $('items').className = 'list' + (tab === 'upgrades' ? ' rows' : '');
  $('items').innerHTML = SHOP[tab].map(([id, name, cost, note]) => {
    if (tab === 'upgrades') {
      const lv = S.up[id], p = cost * (lv + 1), max = lv >= MAXLV;
      return `<div class="item"><span class="badge">${ICON[id]}</span><div><h3>${name}</h3><p>${note}</p><div class="track"><i style="width:${lv / MAXLV * 100}%"></i></div></div><button data-id="${id}" class="${max ? 'used' : S.coins >= p ? 'buy' : 'poor'}">${max ? 'max' : price(p)}</button></div>`;
    }
    const own = S.own[tab].includes(id), used = S.use[tab] === id;
    return `<div class="item"><img alt="" src="${thumb(KIND[tab], id)}"><h3>${name}</h3>${note ? `<p>${note}</p>` : ''}<button data-id="${id}" class="${used ? 'used' : own ? '' : S.coins >= cost ? 'buy' : 'poor'}">${used ? ICON.check + 'on' : own ? 'equip' : price(cost)}</button></div>`;
  }).join('');
}
function apply() {
  for (const t in SLOT) load[SLOT[t]] = S.use[t];
  Object.assign(load, S.up);
}
$('tabs').onclick = e => { const b = e.target.closest('button'); if (!b) return; tab = b.dataset.t; G.play('pop', 1.3, .4); renderShop(); rise('#items .item'); };
$('items').onclick = e => {
  const b = e.target.closest('button'); if (!b) return;
  const id = b.dataset.id, item = SHOP[tab].find(i => i[0] === id);
  const up = tab === 'upgrades', own = up ? S.up[id] >= MAXLV : S.own[tab].includes(id);
  const cost = up ? item[2] * (S.up[id] + 1) : item[2];
  if (up && own) return;
  let bought = false;
  if (!own) {
    if (S.coins < cost) {
      G.play('bonk', .7, .6); toast(`${cost - S.coins} more coins`);
      b.animate([{ transform: 'translateX(0)' }, { transform: 'translateX(-8px)' }, { transform: 'translateX(8px)' }, { transform: 'translateX(0)' }], { duration: 240 });
      return;
    }
    S.coins -= cost; bought = true;
    if (up) S.up[id]++; else S.own[tab].push(id);
    G.play('coin', 1, 1); G.play('win', 1.1, .5); toast(up ? 'upgraded!' : `${item[1]}!`);
  } else G.play('pop', 1.1, .6);
  if (!up) S.use[tab] = id;
  const themeChanged = tab === 'trays' && load.theme !== id;
  apply(); if (themeChanged) G.applyTheme();
  toolbar(); store(); paint(); renderShop();
  const card = $('items').querySelector(`[data-id="${id}"]`).closest('.item');
  card.animate([{ transform: 'scale(.9)' }, { transform: 'scale(1.08)' }, { transform: 'scale(1)' }], { duration: 380 });
  if (bought) confetti(card.getBoundingClientRect());
};
function confetti(r) {
  const z = innerWidth >= 1024 ? .8 : 1, cols = ['#FF7FA6', '#FFC940', '#5FD6B0', '#A98BFF', '#6FC3FF'];
  for (let i = 0; i < 40; i++) {
    const c = document.createElement('i'); c.className = 'fly'; c.style.cssText = `width:8px;height:13px;background:${cols[i % 5]}`; document.body.append(c);
    const x = (r.x + r.width / 2) / z, y = (r.y + r.height / 2) / z, a = Math.random() * 6.28, d = 60 + Math.random() * 120;
    c.animate([{ transform: `translate(${x}px,${y}px)` }, { transform: `translate(${x + Math.cos(a) * d}px,${y + Math.sin(a) * d - 60}px) rotate(${a * 100}deg)`, offset: .5 }, { transform: `translate(${x + Math.cos(a) * d * 1.3}px,${y + Math.sin(a) * d + 100}px) rotate(${a * 200}deg)`, opacity: 0 }], { duration: 900, easing: 'ease-out' }).onfinish = () => c.remove();
  }
}

/* ---------- goals and gift ---------- */
function renderGoals() {
  $('goalList').innerHTML = [...S.goals].sort((a, b) => (b.have >= need(b)) - (a.have >= need(a))).map(g => {
    const done = g.have >= need(g);
    return `<div class="item"><span class="badge">${ICON.goals}</span><div><h3>${def(g).text(need(g))}</h3><div class="track"><i style="width:${g.have / need(g) * 100}%"></i></div><p>${g.have} of ${need(g)}</p></div><button data-k="${g.key}" class="${done ? 'buy' : 'poor'}">${price(pay(g))}</button></div>`;
  }).join('');
}
$('goalList').onclick = e => {
  const b = e.target.closest('button'); if (!b) return;
  const g = S.goals.find(x => x.key === b.dataset.k);
  if (g.have < need(g)) { toast('not done yet'); return; }
  confetti(b.getBoundingClientRect()); G.play('win', 1.2, .9); toast(`+${pay(g)} coins`);
  earn(pay(g)); g.tier++; g.have = 0; store(); paint(); renderGoals();
};
const today = () => new Date().toLocaleDateString('en-CA');
$('openGift').onclick = () => {
  G.audio();
  if (S.gift === today()) return modal(`<h2>come back tomorrow</h2><p>Your next gift unlocks at midnight.</p><button class="solid">okay</button>`);
  const yesterday = new Date(Date.now() - 864e5).toLocaleDateString('en-CA');
  const streak = S.gift === yesterday ? S.streak + 1 : 1, prize = 80 + Math.min(streak, 7) * 20;
  S.gift = today(); S.streak = streak; S.coins += prize; store(); paint();
  G.play('win', 1, 1);
  modal(`<h2>daily gift</h2><div class="prize"><i class="coin"></i>${prize}</div><p>day ${streak} in a row</p><button class="solid">yay</button>`);
};


/* ---------- stages, bosses, trophies ---------- */
const STAGES = 30, worldOf = n => WORLDS[Math.ceil(n / 5) - 1];
function rulesFor(n) {
  const boss = n % 5 === 0, w = worldOf(n);
  return { n, world: w.id, speed: 1 + n * .035, bomb: .07, gold: .06, spike: n < 3 ? 0 : Math.min(.24, .06 + n * .007),
    time: boss ? 60 : 40, target: boss ? 0 : Math.round((4500 + n * 420) * (w.id === 'snow' || w.id === 'haunted' || w.id === 'forest' ? .85 : 1) / 100) * 100,
    boss: boss ? { name: w.boss[0], color: w.boss[1], hp: 30 + n * 2 } : null };
}
const starsTotal = () => Object.values(S.stars).reduce((a, b) => a + b, 0);
const unlocked = () => { let n = 1; while (n < STAGES && S.stars[n]) n++; return n; };
const RANKS = [[0, 'rookie squisher'], [10, 'jelly apprentice'], [25, 'splat specialist'], [45, 'goo master'], [70, 'legend of squish'], [90, 'perfect smasher']];
const rank = () => [...RANKS].reverse().find(r => starsTotal() >= r[0])[1];
const TROPHIES = [
  ['first', 'first splat', 'squish 1 critter', 'pop', 1, 20], ['p100', 'warming up', 'squish 100 critters', 'pop', 100, 100],
  ['p1000', 'jelly factory', 'squish 1,000 critters', 'pop', 1000, 500], ['p5000', 'unstoppable', 'squish 5,000 critters', 'pop', 5000, 2000],
  ['c15', 'on a roll', 'reach a x15 combo', 'combo', 15, 150], ['c40', 'frenzy', 'reach a x40 combo', 'combo', 40, 600],
  ['b1', 'king slayer', 'beat your first boss', 'boss', 1, 300], ['b6', 'throne breaker', 'beat 6 bosses', 'boss', 6, 1500],
  ['s15', 'star collector', 'earn 15 stars', 'stars', 15, 300], ['s90', 'flawless', 'earn all 90 stars', 'stars', 90, 5000],
  ['m10', 'show off', 'use mega smash 10 times', 'mega', 10, 250], ['z', 'inner peace', 'reach totally calm in zen', 'zen', 1, 100],
];
const stat = k => k === 'stars' ? starsTotal() : S.stats[k];
function checkTrophies() {
  for (const [id, name, , k, n, coins] of TROPHIES) if (!S.won.includes(id) && stat(k) >= n) {
    S.won.push(id); S.coins += coins; toast(`trophy: ${name}`); G.play('win', .9, .8);
  }
  store(); paint();
}
let run = null;          // the round being played
const bar = (left, right, frac, color) => { $('mood').textContent = left; $('pct').textContent = right; $('fill').style.width = frac * 100 + '%'; $('fill').style.background = color; };
function stageHud() {
  if (!run || run.zen) return;
  const t = Math.ceil(run.left);
  if (run.boss) bar(`${run.boss.name} · ${t}s`, `${Math.ceil(run.hp * run.boss.hp)} hp`, run.hp, '#B52F55');
  else bar(`stage ${run.n} · ${t}s`, `${run.score.toLocaleString()} / ${run.target.toLocaleString()}`, Math.min(1, run.score / run.target), run.score >= run.target ? '#1F6F60' : '#B52F55');
  $('n').textContent = run.score.toLocaleString();
  $('mood').style.color = t <= 10 ? '#B52F55' : '';
}
function startRun(n) {
  run = n ? { ...rulesFor(n), left: rulesFor(n).time, score: 0, hp: 1, over: false, shown: 0 } : { zen: true };
  round = { coins: 0, pops: 0, combo: 0 };
  go(() => {
    screen(null); G.newRound(n ? run : { zen: true }); $('wipe').hidden = !!n; $('mood').style.color = '';
    document.querySelector('#score').lastChild.textContent = n ? 'score' : 'squished';
    if (n) { stageHud(); countdown(); if (n % 5 === 1) toast(worldOf(n).name); }
  });
}
async function countdown() {
  const c = $('count'), mine = run; G.pause(true); c.style.display = 'grid';
  await wait(700);
  for (const t of ['3', '2', '1', run.boss ? 'BOSS!' : 'GO!']) {
    if (run !== mine) break;
    c.textContent = t; G.play('pop', t.length > 1 ? 1.8 : 1, .8);
    c.animate([{ transform: 'scale(2)', opacity: 0 }, { transform: 'scale(1)', opacity: 1, offset: .35 }, { transform: 'scale(.9)', opacity: 1 }], { duration: 550, fill: 'forwards' });
    await wait(560);
  }
  c.style.display = 'none'; if (run === mine) G.pause(false);
}
hooks.tick = dt => {
  if (!run || run.zen || run.over) return;
  run.left -= dt;
  const t = Math.ceil(run.left);
  if (t <= 5 && t !== run.shown) { run.shown = t; G.play('pop', .7, .7); }
  if (run.left <= 0) { run.left = 0; finish(!run.boss && run.score >= run.target); }
  stageHud();
};
hooks.boss = f => { if (run && !run.zen) { run.hp = f; run.score += 150; stageHud(); } };
hooks.bossDown = () => {
  if (!run || run.over) return;
  run.over = true; run.score += 2000 + Math.ceil(run.left) * 100; S.stats.boss++; const mine = run;
  setTimeout(() => { if (run === mine) { run.over = false; finish(true); } }, 2600);
};
hooks.grump = () => { if (run && !run.zen) { run.left = Math.max(.1, run.left - 4); stageHud(); toast('-4 seconds'); } };
function finish(win) {
  if (run.over) return;
  run.over = true; G.pause(true);
  const { n, score, boss } = run;
  const stars = !win ? 0 : boss ? (run.left > 25 ? 3 : run.left > 12 ? 2 : 1) : score >= run.target * 2 ? 3 : score >= run.target * 1.5 ? 2 : 1;
  const record = score > (S.best[n] || 0);
  const bonus = win ? stars * 40 + (boss ? 250 : 0) : 0;
  if (record) S.best[n] = score;
  S.stars[n] = Math.max(S.stars[n] || 0, stars); if (!S.stars[n]) delete S.stars[n];
  S.coins += bonus; store(); paint();
  G.play(win ? 'win' : 'bonk', win ? 1 : .5, 1);
  const next = win && n < STAGES;
  modal(`<h2>${win ? (boss ? 'boss down!' : 'stage clear!') : "time's up"}</h2>
    <div class="stars">${[1, 2, 3].map(i => `<i class="${i <= stars ? 'on' : ''}">★</i>`).join('')}</div>
    <div class="stats"><div><b>${score.toLocaleString()}</b>score</div><div><b>${(S.best[n] || 0).toLocaleString()}</b>${record ? 'new best!' : 'best'}</div><div><b>${round.coins + bonus}</b>coins</div></div>
    <button class="solid" data-v="${next ? 'next' : 'retry'}">${next ? 'next stage' : 'try again'}</button>${next ? '<button data-v="retry">replay for stars</button>' : ''}<button data-v="map">stage map</button>`,
    v => { if (v === 'map') { run = null; go(() => { renderMap(); screen('map'); }); } else startRun(v === 'next' ? n + 1 : n); });
  $('card').querySelectorAll('.stars i.on').forEach((e, i) => e.animate([{ transform: 'scale(3) rotate(-90deg)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 400, delay: 300 + i * 280, fill: 'backwards', easing: 'cubic-bezier(.2,1.6,.4,1)' }));
  if (win) setTimeout(() => confetti($('card').getBoundingClientRect()), 400);
  checkTrophies();
}
function renderMap() {
  const open = unlocked();
  const nodes = Array.from({ length: STAGES }, (_, i) => {
    const n = i + 1, st = S.stars[n] || 0, boss = n % 5 === 0;
    const w = worldOf(n), head = n % 5 === 1 ? `<h3 style="--w:${w.ground};--t:${w.dark ? '#fff' : '#3A2233'}">${w.name}<span>${w.trick}</span></h3>` : '';
    const x = `--x:${Math.round(Math.sin(n * 1.15) * 104)}px`;
    return head + `<button class="stage${boss ? ' boss' : ''}${n === open && !st ? ' next' : ''}" style="${x}" data-n="${n}" aria-label="stage ${n}" ${n > open ? 'disabled' : ''}>${boss ? ICON.crown : ''}${face(boss ? w.boss[1] : ['#FF9FB8', '#FFD166', '#8FDCC2', '#C3AEFF', '#9FD3FF'][n % 5], n > open ? 'sleep' : boss ? 'sad' : 'happy')}<b>${n}</b><small>${'★'.repeat(st)}${'☆'.repeat(3 - st)}</small>${n > open ? `<span class="lock">${ICON.lock}</span>` : ''}</button>` + (boss ? '' : `<i class="dots" style="--x:${Math.round(Math.sin((n + .5) * 1.15) * 104)}px"></i>`);
  });
  // one box per world: invisible on phones, a card per world on wide screens
  $('stageList').innerHTML = WORLDS.map((w, i) => `<div class="world">${nodes.slice(i * 5, i * 5 + 5).join('')}</div>`).join('');
}
$('stageList').onclick = e => { const b = e.target.closest('button'); if (b && !b.disabled) { G.audio(); startRun(+b.dataset.n); } };
function renderTrophies() {
  const best = Object.values(S.best).reduce((a, b) => a + b, 0);
  $('trophyList').innerHTML = `<div class="item"><span class="badge">${ICON.trophy}</span><div><h3>records</h3><p>total high score ${best.toLocaleString()} · best combo x${S.stats.combo} · ${S.stats.pop.toLocaleString()} squished · ${S.stats.boss} bosses</p></div></div>` +
    TROPHIES.map(([id, name, how, k, n, coins]) => `<div class="item"><span class="badge${S.won.includes(id) ? '' : ' off'}">${ICON.medal}</span><div><h3>${name}</h3><p>${how}</p><div class="track"><i style="width:${Math.min(1, stat(k) / n) * 100}%"></i></div></div><button class="${S.won.includes(id) ? 'used' : 'poor'}">${S.won.includes(id) ? 'done' : price(coins)}</button></div>`).join('');
}

/* ---------- navigation ---------- */
$('play').onclick = () => { G.audio(); go(() => { renderMap(); screen('map'); document.querySelector('.stage.next')?.scrollIntoView({ block: 'center' }); }); };
$('zen').onclick = () => { G.audio(); startRun(0); };
$('openTrophies').onclick = () => { G.audio(); go(() => { renderTrophies(); screen('trophies'); }); };
$('openShop').onclick = () => { G.audio(); go(() => { renderShop(); screen('shop'); }); };
$('openGoals').onclick = () => { G.audio(); go(() => { renderGoals(); screen('goals'); }); };
document.querySelectorAll('.back').forEach(b => b.onclick = () => go(() => screen('menu')));
$('home').onclick = () => {
  if (run && !run.zen) {
    if (run.over) return;
    G.pause(true);
    return modal(`<h2>paused</h2><button class="solid" data-v="go">keep going</button><button data-v="retry">restart stage</button><button data-v="quit">quit to map</button>`, v => {
      if (v === 'go') { if ($('count').style.display !== 'grid') G.pause(false); return; }
      const n = run.n; if (v === 'retry') return startRun(n);
      run = null; go(() => { renderMap(); screen('map'); });
    });
  }
  const leave = () => { run = null; go(() => screen('menu')); };
  if (!round.pops) return leave();
  G.pause(true); G.play('win', 1.1, .7);
  modal(`<h2>nice smashing</h2><div class="stats"><div><b>${round.pops}</b>squished</div><div><b>${round.combo}</b>best combo</div><div><b>${round.coins}</b>coins</div></div><button class="solid" data-v="home">go home</button><button data-v="stay">keep smashing</button>`,
    v => v === 'home' ? leave() : G.pause(false));
};

addEventListener('keydown', e => {
  if (e.repeat || e.metaKey || e.ctrlKey) return;
  const open = $('modal').classList.contains('on'), playing = document.body.classList.contains('playing');
  if (e.key === 'Escape' && !open) { if (playing) $('home').click(); else document.querySelector('.scr.on .back')?.click(); }
  if (!playing || open) return;
  if (e.code === 'Space') { e.preventDefault(); $('mega').click(); }
  if (/^[1-9]$/.test(e.key)) $('tools').children[+e.key - 1]?.click();
});

for (const id of ['logo']) $(id).querySelectorAll('span').forEach((s, row) => s.innerHTML = [...s.textContent].map((ch, i) => `<b style="animation-delay:${(i + row * 7) * .08}s">${ch}</b>`).join(''));

document.querySelectorAll('[data-ic]').forEach(e => e.innerHTML = ICON[e.dataset.ic]);
$('mascot').innerHTML = face('#FFD166');
$('mega').innerHTML = ICON.mega + '<span>0%</span>';
apply(); sound(); toolbar(); G.start(); paint(); rise();
