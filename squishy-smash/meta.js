import * as G from './game.js?v=13';
import { ICON, face } from './icons.js';
import { WORLDS } from './worlds.js';

const $ = id => document.getElementById(id);
const { load, hooks } = G;

/* ---------- catalog ---------- */
const SHOP = {
  weapons: [['mallet', 'mallet', 0, 'quick and simple'], ['pan', 'frying pan', 400, 'wide, slow'], ['glove', 'boxing glove', 900, 'double damage'], ['anvil', 'anvil', 2000, 'breaks anything'],
    ['frost', 'frost hammer', 3000, 'freezes the crowd'], ['donut', 'giant donut', 4500, 'huge sweet slam'], ['thunder', 'thunder mallet', 5500, 'lightning hits 3 more'], ['golden', 'golden mallet', 8000, 'double coins']],
  pets: [['none', 'no pet', 0, ''], ['bee', 'busy bee', 1200, 'pops one every 6s'], ['turtle', 'tick turtle', 1800, '+8 seconds per stage'], ['cat', 'lucky cat', 2600, 'more golden jellies'], ['dragon', 'baby dragon', 7000, 'zaps three every 9s']],
  boosters: [['freeze', 'freeze', 120, 'stops everyone 5s'], ['time', 'extra time', 160, '+10 seconds'], ['zap', 'zap', 200, 'lightning hits 6']],
  upgrades: [['power', 'bigger hits', 500, '+10% hit size'], ['speedy', 'quick hands', 600, '7% faster swings'], ['longer', 'combo keeper', 400, 'combos last longer'], ['greed', 'coin magnet', 700, '+15% coins'], ['charge', 'mega charger', 550, 'mega fills faster']],
  trays: [['strawberry', 'strawberry milk', 0], ['mint', 'mint picnic', 600], ['ocean', 'ocean pop', 1100], ['galaxy', 'night galaxy', 2200], ['royal', 'royal gold', 5000]],
  hats: [['none', 'no hat', 0], ['party', 'party hat', 400], ['flower', 'daisy', 800], ['phones', 'headphones', 1600], ['crown', 'tiny crown', 4000]],
  bursts: [['classic', 'hearts and stars', 0], ['party', 'confetti party', 900], ['bubble', 'bubble pop', 1400], ['love', 'love bomb', 2000], ['galaxy', 'star nova', 3500]],
};
const KIND = { weapons: 'tool', pets: 'pet', trays: 'theme', hats: 'hat', bursts: 'fx' };
const SLOT = { pets: 'pet', trays: 'theme', hats: 'hat', bursts: 'fx' };
const MAXLV = 5;

/* ---------- save ---------- */
const KEY = 'squishy-save-v1';
const fresh = { coins: 0, xp: 0, level: 1, own: { weapons: ['mallet'], trays: ['strawberry'], hats: ['none'], bursts: ['classic'], pets: ['none'] },
  boost: { freeze: 1, time: 1, zap: 1 }, seen: [],
  use: { weapons: 'mallet', trays: 'strawberry', hats: 'none', bursts: 'classic', pets: 'none' }, stars: {}, best: {}, stats: { pop: 0, combo: 0, mega: 0, boss: 0, zen: 0 }, won: [], up: { power: 0, greed: 0, charge: 0, speedy: 0, longer: 0 }, goals: null, gift: '', streak: 0, sound: true };
let S;
try { S = { ...structuredClone(fresh), ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { S = structuredClone(fresh); }
for (const k of ['stats', 'own', 'use', 'up', 'boost']) S[k] = { ...fresh[k], ...S[k] };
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
  // stages pay per pop; zen is for relaxing, so it pays a trickle
  const zen = !run || run.zen;
  const base = type === 'gold' ? (S.use.pets === 'cat' ? 12 : 6) : zen ? (S.stats.pop % 4 ? 0 : 1) : type === 'normal' || type === 'mini' ? 1 : 2;
  const n = Math.round(base * (1 + load.greed * .15) * (S.use.weapons === 'golden' ? 2 : 1));
  round.coins += n; round.pops++; round.combo = Math.max(round.combo, combo);
  S.stats.pop++; S.stats.combo = Math.max(S.stats.combo, combo);
  if (run && !run.zen && !run.over) { if (type === run.hunt) run.got++;
    run.score += Math.round(({ gold: 500, big: 300, bomb: 150, runner: 300, ninja: 300, healer: 250, helmet: 200, splitter: 200 }[type] || 100) * (1 + Math.min(combo, 20) / 10) / 10) * 10;
    if (run.kind === 'hunt' && run.got >= run.need) finish(true); stageHud(); }
  if (run?.zen && G.state().stress <= 2) S.stats.zen = 1;
  if (TROPHIES.some(t => !S.won.includes(t[0]) && stat(t[3]) >= t[4])) queueMicrotask(checkTrophies);
  progress('pop', 1); progress('combo', combo); if (type !== 'normal' && type !== 'mini') progress(type, 1);
  if (++S.xp >= xpNeed()) {
    S.xp = 0; S.level++; const bonus = 20 + S.level * 5; S.coins += bonus; round.coins += bonus;
    toast(`level ${S.level}! +${bonus}`); G.play('up', 1.2, .8);
  }
  earn(n); if (n) flyCoins(pos, Math.min(5, n)); store();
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
  $('tools').innerHTML = show.map((w, i) => `<button class="tool" data-key="${i + 1}" data-tool="${w[0]}" aria-label="${w[1]}" aria-pressed="${w[0] === S.use.weapons}"><img alt="" src="${thumb('tool', w[0])}"><small>${w[1].split(' ')[/(mallet|hammer)$/.test(w[1]) && w[1].includes(' ') ? 0 : w[1].split(' ').length - 1]}</small></button>`).join('');
  G.setTool(S.use.weapons);
}
$('tools').onclick = e => {
  const b = e.target.closest('button'); if (!b) return;
  S.use.weapons = b.dataset.tool; G.setTool(S.use.weapons); G.play('pop', 1.2, .5); store();
  for (const o of $('tools').children) o.setAttribute('aria-pressed', o === b);
};
function sound() { load.sound = S.sound; $('snd').innerHTML = ICON[S.sound ? 'sound' : 'mute']; G.syncBgm?.(); }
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
  if (id) G.setBgm?.('menu', 1, .2);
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
  $('tabs').innerHTML = Object.keys(SHOP).map(t => `<button data-t="${t}" aria-pressed="${t === tab}">${ICON[{ weapons: 'power', upgrades: 'charge', pets: 'pet', boosters: 'zap' }[t] || t]}${t}</button>`).join('');
  $('items').className = 'list' + (tab === 'upgrades' || tab === 'boosters' ? ' rows' : '');
  $('items').innerHTML = SHOP[tab].map(([id, name, cost, note]) => {
    if (tab === 'boosters') return `<div class="item"><span class="badge">${ICON[id]}</span><div><h3>${name} · you have ${S.boost[id]}</h3><p>${note}</p></div><button data-id="${id}" class="${S.coins >= cost ? 'buy' : 'poor'}">${price(cost)}</button></div>`;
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
  if (tab === 'boosters') {
    if (S.coins < item[2]) { G.play('bonk', .7, .6); return toast(`${item[2] - S.coins} more coins`); }
    S.coins -= item[2]; S.boost[id]++; G.play('coin', 1, 1); store(); paint(); return renderShop();
  }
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
  const streak = S.gift === yesterday ? S.streak + 1 : 1, prize = 40 + Math.min(streak, 7) * 10;
  S.gift = today(); S.streak = streak; S.coins += prize; store(); paint();
  G.play('win', 1, 1);
  modal(`<h2>daily gift</h2><div class="prize"><i class="coin"></i>${prize}</div><p>day ${streak} in a row</p><button class="solid">yay</button>`);
};


/* ---------- stages, bosses, trophies ---------- */
const STAGES = 30, worldOf = n => WORLDS[Math.ceil(n / 5) - 1];
/* stage -> the one new thing it introduces */
const INTRO = {
  1: ['normal', 'jelly', 'Tap them before the clock runs out. Quick hits build a combo.'],
  2: ['big', 'chonky jelly', 'Takes three hits, then bursts into babies.'],
  3: ['gold', 'golden jelly', 'Worth a lot of points and coins. Catch them.'],
  4: ['spike', 'grumpy jelly', 'Do not hit it. You lose 4 seconds and your combo.'],
  6: ['hide', 'deep forest', 'Forest jellies dive underground. Wait for them to come back up.'],
  7: ['helmet', 'helmet jelly', 'The first hit only knocks the helmet off.'],
  8: ['runner', 'runner jelly', 'Small and fast. It runs away from your aim.'],
  9: ['bomb', 'bomb jelly', 'Pop it to blow up everyone nearby.'],
  11: ['slide', 'snow peak', 'The floor is ice. Everyone slides.'],
  12: ['frozen', 'frozen jelly', 'Break the ice first, then squish.'],
  13: ['splitter', 'twin jelly', 'Splits into two little ones when popped.'],
  16: ['dash', 'lava desert', 'Too hot to stand still. They dash without warning.'],
  17: ['healer', 'nurse jelly', 'Gives shields to the others. Get it first.'],
  21: ['jump', 'jelly school', 'Recess. They jump too high to hit for a moment.'],
  22: ['ninja', 'ninja jelly', 'Vanishes on the first hit. Find it again.'],
  26: ['ghost', 'haunted night', 'They turn into ghosts you cannot touch.'],
};
const FROM = { big: 2, gold: 3, spike: 4, helmet: 7, runner: 8, bomb: 9, splitter: 13, healer: 17, ninja: 22 };
const SHARE = { big: .07, gold: .05, spike: .1, helmet: .12, runner: .1, bomb: .07, splitter: .1, healer: .05, ninja: .1 };
const HUNT = { 3: 'gold', 8: 'runner', 13: 'splitter', 18: 'helmet', 23: 'ninja', 28: 'runner' };
const NAMES = { gold: 'golden', runner: 'runner', splitter: 'twin', helmet: 'helmet', ninja: 'ninja' };
function rulesFor(n) {
  const boss = n % 5 === 0, w = worldOf(n), intro = INTRO[n];
  const kind = boss ? 'boss' : n % 5 === 3 ? 'hunt' : 'score';
  const weights = {};
  for (const [t, from] of Object.entries(FROM)) if (n >= from) weights[t] = SHARE[t] * Math.min(1.6, 1 + (n - from) * .03);
  if (intro && intro[0] in FROM) weights[intro[0]] = .24;
  if (kind === 'hunt') weights[HUNT[n]] = .42;
  if (S.use.pets === 'cat' && n >= 3) weights.gold = (weights.gold || 0) + .05;
  const score = Math.round((2800 + n * 420) * (w.id === 'snow' || w.id === 'haunted' || w.id === 'forest' ? .85 : 1) / 100) * 100;
  return { n, world: w.id, kind, weights, intro: intro && intro[0] in FROM ? intro[0] : null,
    speed: .75 + n * .04, count: boss ? 3 : Math.min(12, 4 + Math.floor(n / 3)), frozen: n >= 12 && w.id === 'snow' ? .3 : 0,
    time: (boss ? 60 : 40) + (S.use.pets === 'turtle' ? 8 : 0),
    target: kind === 'score' ? score : 0,
    hunt: HUNT[n], need: kind === 'hunt' ? 5 + Math.floor(n / 5) : 0,
    boss: boss ? { name: w.boss[0], color: w.boss[1], hp: 24 + n * 3 } : null };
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
const starSvg = on => `<svg class="${on ? 'on' : 'off'}" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.4l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.3l-5.9 3.1 1.2-6.5-4.8-4.6 6.6-.9z"/></svg>`;
let lastHudScore = -1, lastHudGot = -1;
function stageHud() {
  if (!run || run.zen) return;
  const t = Math.ceil(run.left);
  const clk = $('hudClock'), fill = $('hudFill'), starsEl = $('hudStars'), ptsEl = $('hudPts');
  clk.textContent = `${t}s`;
  clk.classList.toggle('low', t <= 10);
  ptsEl.textContent = run.score.toLocaleString();
  if (run.score !== lastHudScore && lastHudScore >= 0) {
    ptsEl.animate([{ transform: 'scale(1.28)', color: '#FF5F8D' }, { transform: 'scale(1)', color: '#3A2233' }], { duration: 180, easing: 'ease-out' });
  }
  lastHudScore = run.score;
  $('n').textContent = run.score.toLocaleString();
  let curStars = 0, pace = '3-star pace', frac = 0, barCol = '#FF5F8D';
  if (run.boss) {
    const s2 = Math.ceil(run.time * .22), s3 = Math.ceil(run.time * .45);
    curStars = t > s3 ? 3 : t > s2 ? 2 : 1;
    $('hudTitle').textContent = run.boss.name;
    $('hudRatio').textContent = `${Math.ceil(run.hp * run.boss.hp)} hp`;
    frac = run.hp; barCol = '#D63667';
    pace = curStars === 3 ? '3-star pace' : curStars === 2 ? `2-star pace` : '1-star pace';
  } else if (run.kind === 'hunt') {
    const s2 = Math.ceil(run.time * .22), s3 = Math.ceil(run.time * .45);
    curStars = t > s3 ? 3 : t > s2 ? 2 : 1;
    const targetName = NAMES[run.hunt] ? NAMES[run.hunt][0].toUpperCase() + NAMES[run.hunt].slice(1) : 'target';
    $('hudTitle').textContent = `Catch ${targetName}`;
    $('hudRatio').textContent = `${run.got}/${run.need}`;
    if (run.got !== lastHudGot && lastHudGot >= 0) {
      $('hudRatio').animate([{ transform: 'scale(1.35)', color: '#2FA177' }, { transform: 'scale(1)', color: '#3A2233' }], { duration: 240, easing: 'ease-out' });
    }
    lastHudGot = run.got;
    frac = run.got / run.need; barCol = '#FF5F8D';
    pace = curStars === 3 ? '3-star pace' : curStars === 2 ? '2-star pace' : '1-star pace';
  } else {
    const t2 = Math.round(run.target * 1.5), t3 = Math.round(run.target * 2.2);
    curStars = run.score >= t3 ? 3 : run.score >= t2 ? 2 : run.score >= run.target ? 1 : 0;
    const nextGoal = curStars === 0 ? run.target : curStars === 1 ? t2 : t3;
    $('hudTitle').textContent = `Stage ${run.n}`;
    $('hudRatio').textContent = curStars === 3 ? 'MAX' : `${run.score.toLocaleString()}/${nextGoal.toLocaleString()}`;
    frac = Math.min(1, run.score / nextGoal);
    barCol = curStars === 3 ? '#FFC83D' : '#FF5F8D';
    pace = curStars === 3 ? 'All 3 stars!' : `Next: ${nextGoal.toLocaleString()}`;
  }
  fill.style.width = `${Math.round(frac * 100)}%`;
  fill.style.background = barCol;
  $('hudPace').textContent = pace;
  starsEl.innerHTML = [1, 2, 3].map(i => starSvg(i <= curStars)).join('');
}
function startRun(n) {
  const rules = n && rulesFor(n);
  run = n ? { ...rules, left: rules.time, score: 0, got: 0, hp: 1, over: false, shown: 0, used: 0 } : { zen: true };
  lastHudScore = 0; lastHudGot = 0;
  round = { coins: 0, pops: 0, combo: 0 };
  go(() => {
    screen(null); G.newRound(n ? run : { zen: true }); $('wipe').hidden = !!n; $('mood').style.color = '';
    document.body.classList.toggle('in-stage', !!n);
    $('stageHud').hidden = !n;
    document.querySelector('#score').lastChild.textContent = n ? 'score' : 'squished';
    boosterBar(); G.setMode('play');
    if (!n) { G.setBgm?.('zen', 1, .22); return; }
    const wTrack = { meadow: ['play', 1, .19], forest: ['forest', .92, .19], snow: ['snow', 1.06, .19], lava: ['lava', 1.12, .20], school: ['school', 1.04, .19], haunted: ['haunted', .86, .20] }[run.world] || ['play', 1, .19];
    G.setBgm?.(wTrack[0], wTrack[1] + (run.boss ? .08 : 0), wTrack[2] + (run.boss ? .03 : 0));
    stageHud();
    const intro = INTRO[n];
    if (intro && !S.seen.includes(n)) { G.pause(true); setTimeout(() => modal(`<h2>new: ${intro[1]}</h2><p>${intro[2]}</p><button class="solid">got it</button>`, () => { S.seen.push(n); store(); countdown(); }), 700); }
    else countdown();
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
  if (run.left <= 0) { run.left = 0; finish(run.kind === 'score' && run.score >= run.target); }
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
  const spare = run.left / run.time;
  const stars = !win ? 0 : boss || run.kind === 'hunt' ? (spare > .45 ? 3 : spare > .22 ? 2 : 1) : score >= run.target * 2.2 ? 3 : score >= run.target * 1.5 ? 2 : 1;
  const record = score > (S.best[n] || 0);
  // only new stars pay well, so replaying an easy stage is not a coin farm
  const fresh = Math.max(0, stars - (S.stars[n] || 0));
  const bonus = win ? 5 + fresh * 30 + (boss && !S.stars[n] ? 200 : 0) : 0;
  if (record) S.best[n] = score;
  S.stars[n] = Math.max(S.stars[n] || 0, stars); if (!S.stars[n]) delete S.stars[n];
  S.coins += bonus; store(); paint();
  G.play(win ? 'win' : 'bonk', win ? 1 : .5, 1);
  const next = win && n < STAGES;
  const goals = boss || run.kind === 'hunt'
    ? [`clear`, `${Math.ceil(run.time * .22)}s left`, `${Math.ceil(run.time * .45)}s left`]
    : [run.target.toLocaleString(), Math.round(run.target * 1.5).toLocaleString(), Math.round(run.target * 2.2).toLocaleString()];
  modal(`<h2>${win ? (boss ? 'boss down!' : 'stage clear!') : "time's up"}</h2>
    <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px;align-items:center;justify-items:center;margin:4px 0 8px">
      ${[1, 2, 3].map((i, idx) => `<div style="display:flex;flex-direction:column;align-items:center;gap:4px">
        <div class="stars" style="margin:0"><i class="${i <= stars ? 'on' : ''}">★</i></div>
        <span style="font-size:12.5px;font-weight:700;color:${i <= stars ? '#C88500' : '#9B828E'}">${goals[idx]}</span>
      </div>`).join('')}
    </div>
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
    TROPHIES.map(([id, name, how, k, n, coins]) => `<div class="item"><span class="badge${S.won.includes(id) ? '' : ' off'}">${ICON.medal}</span><div><h3>${name}</h3><p>${how}</p><div class="track"><i style="width:${Math.min(1, stat(k) / n) * 100}%"></i></div></div><button class="${S.won.includes(id) ? 'used' : 'poor'}">${S.won.includes(id) ? 'done' : price(coins)}</button></div>`).join('') +
    `<div class="item"><span class="badge">${ICON.home}</span><div><h3>start over</h3><p>play the new stage order from the beginning</p></div><button id="reset">reset</button></div>`;
  $('reset').onclick = startOver;
}

/* ---------- boosters and cooldowns ---------- */
function boosterBar() {
  const on = run && !run.zen;
  $('boosts').innerHTML = on ? SHOP.boosters.map(([id, name]) => `<button data-b="${id}" aria-label="${name}" ${S.boost[id] && run.used < 2 ? '' : 'disabled'}>${ICON[id]}<b>${S.boost[id]}</b></button>`).join('') : '';
}
$('boosts').onclick = e => {
  const b = e.target.closest('button'); if (!b || b.disabled || !run || run.over || $('count').style.display === 'grid') return;
  const id = b.dataset.b; S.boost[id]--; run.used++; if (id === 'time') run.left += 10;
  G.booster(id); store(); boosterBar(); stageHud();
};
hooks.swing = seconds => {
  const b = $('tools').querySelector('[aria-pressed=true]');
  if (b && seconds > .2) b.animate([{ filter: 'brightness(.6)' }, { filter: 'brightness(.85)', offset: .9 }, { filter: 'brightness(1.15)' }], { duration: seconds * 1000 });
};
function startOver() {
  modal(`<h2>start over?</h2><p>Coins, items, stars and trophies go back to zero.</p><button class="solid" data-v="keep">keep my progress</button><button data-v="wipe">erase everything</button>`,
    v => { if (v === 'wipe') { localStorage.removeItem(KEY); location.reload(); } });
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
addEventListener('pointerdown', () => G.audio(), { once: true });
addEventListener('keydown', () => G.audio(), { once: true });
