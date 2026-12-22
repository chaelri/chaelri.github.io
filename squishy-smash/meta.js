import * as G from './game.js';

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
  use: { weapons: 'mallet', trays: 'strawberry', hats: 'none', bursts: 'classic' }, up: { power: 0, greed: 0, charge: 0 }, goals: null, gift: '', streak: 0, sound: true };
let S;
try { S = { ...structuredClone(fresh), ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { S = structuredClone(fresh); }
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
      { duration: 620 + i * 70, easing: 'cubic-bezier(.4,0,.6,1)' }).onfinish = () => { c.remove(); if (!i) G.play('pop', 2.1, .25); };
  }
}

hooks.pop = ({ type, combo, pos }) => {
  const base = type === 'gold' ? 25 : type === 'big' ? 10 : type === 'bomb' ? 5 : 2;
  const n = Math.round((base + Math.min(5, Math.floor(combo / 3))) * (1 + load.greed * .25));
  round.coins += n; round.pops++; round.combo = Math.max(round.combo, combo);
  progress('pop', 1); progress('combo', combo); if (type !== 'normal' && type !== 'mini') progress(type, 1);
  if (++S.xp >= xpNeed()) {
    S.xp = 0; S.level++; const bonus = 50 + S.level * 10; S.coins += bonus; round.coins += bonus;
    toast(`level ${S.level}! +${bonus}`); G.play('up', 1.2, .8);
  }
  earn(n); flyCoins(pos, Math.min(6, 1 + Math.floor(n / 4))); store();
};
hooks.mega = () => { progress('mega', 1); store(); };

/* ---------- tools in play ---------- */
const nameOf = (tab, id) => SHOP[tab].find(i => i[0] === id)[1];
function toolbar() {
  const owned = SHOP.weapons.filter(w => S.own.weapons.includes(w[0]));
  // at most three fit a phone: the equipped one plus the two best others
  const show = owned.filter(w => w[0] === S.use.weapons);
  for (const w of [...owned].reverse()) if (show.length < 3 && !show.includes(w)) show.push(w);
  show.sort((a, b) => a[2] - b[2]);
  $('tools').innerHTML = show.map(w => `<button class="tool" data-tool="${w[0]}" aria-pressed="${w[0] === S.use.weapons}">${w[1]}</button>`).join('');
  G.setTool(S.use.weapons);
}
$('tools').onclick = e => {
  const b = e.target.closest('button'); if (!b) return;
  S.use.weapons = b.dataset.tool; G.setTool(S.use.weapons); G.play('pop', 1.2, .5); store();
  for (const o of $('tools').children) o.setAttribute('aria-pressed', o === b);
};
function sound() { load.sound = S.sound; $('snd').textContent = S.sound ? 'sound on' : 'sound off'; }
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
  document.querySelectorAll('.scr').forEach(s => s.classList.toggle('on', s.id === id));
  document.body.classList.toggle('playing', !id);
  G.setMode(id ? 'menu' : 'play'); paint();
}

/* ---------- modal ---------- */
function modal(html, onClose) {
  $('card').innerHTML = html; $('modal').classList.add('on');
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
  $('tabs').innerHTML = Object.keys(SHOP).map(t => `<button data-t="${t}" aria-pressed="${t === tab}">${t}</button>`).join('');
  $('items').className = 'list' + (tab === 'upgrades' ? ' rows' : '');
  $('items').innerHTML = SHOP[tab].map(([id, name, cost, note]) => {
    if (tab === 'upgrades') {
      const lv = S.up[id], p = cost * (lv + 1), max = lv >= MAXLV;
      return `<div class="item"><div><h3>${name}</h3><p>${note}</p><div class="track"><i style="width:${lv / MAXLV * 100}%"></i></div></div><button data-id="${id}" class="${max ? 'used' : S.coins >= p ? 'buy' : 'poor'}">${max ? 'max' : price(p)}</button></div>`;
    }
    const own = S.own[tab].includes(id), used = S.use[tab] === id;
    return `<div class="item"><img alt="" src="${thumb(KIND[tab], id)}"><h3>${name}</h3>${note ? `<p>${note}</p>` : ''}<button data-id="${id}" class="${used ? 'used' : own ? '' : S.coins >= cost ? 'buy' : 'poor'}">${used ? 'equipped' : own ? 'equip' : price(cost)}</button></div>`;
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
    G.play('win', 1.1, .9); toast(up ? 'upgraded!' : `${item[1]}!`);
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
    return `<div class="item"><div><h3>${def(g).text(need(g))}</h3><div class="track"><i style="width:${g.have / need(g) * 100}%"></i></div><p>${g.have} of ${need(g)}</p></div><button data-k="${g.key}" class="${done ? 'buy' : 'poor'}">${price(pay(g))}</button></div>`;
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

/* ---------- navigation ---------- */
$('play').onclick = () => { G.audio(); go(() => { round = { coins: 0, pops: 0, combo: 0 }; screen(null); G.newRound(); }); };
$('openShop').onclick = () => { G.audio(); go(() => { renderShop(); screen('shop'); }); };
$('openGoals').onclick = () => { G.audio(); go(() => { renderGoals(); screen('goals'); }); };
document.querySelectorAll('.back').forEach(b => b.onclick = () => go(() => screen('menu')));
$('home').onclick = () => {
  if (!round.pops) return go(() => screen('menu'));
  G.play('win', 1.1, .7);
  modal(`<h2>nice smashing</h2><div class="stats"><div><b>${round.pops}</b>squished</div><div><b>${round.combo}</b>best combo</div><div><b>${round.coins}</b>coins</div></div><button class="solid" data-v="home">go home</button><button data-v="stay">keep smashing</button>`,
    v => v === 'home' && go(() => screen('menu')));
};

for (const id of ['logo']) $(id).querySelectorAll('span').forEach((s, row) => s.innerHTML = [...s.textContent].map((ch, i) => `<b style="animation-delay:${(i + row * 7) * .08}s">${ch}</b>`).join(''));

apply(); sound(); toolbar(); G.start(); paint(); rise();
