/* Full-bleed vertical biome journey roadmap for Squishy Smash.
   6 real full-width biome bands (440px each = 2640px total) so every stage ALWAYS sits inside its
   exact matching world on both iPhone and widescreen desktop — zero aspect-ratio cropping. */
import { WORLDS } from './worlds.js';
import { ICON, face } from './icons.js';

const BAND_H = 440;
const H = BAND_H * 6; // 2640px
const COLS = ['#FF9FB8', '#FFD166', '#8FDCC2', '#C3AEFF', '#9FD3FF'];

// Stage points in % X (15%..85% of center lane) and exact pixel Y (Stage 1 at bottom -> Stage 30 at top)
export function stagePoints() {
  const pts = [];
  for (let i = 0; i < 30; i++) {
    const n = i + 1;
    const wi = Math.floor(i / 5);
    const local = i % 5; // 0..4 within world
    const bandBottom = H - wi * BAND_H;
    const y = Math.round(bandBottom - 56 - local * 82);
    const xPct = 50 + Math.sin(i * 0.78 + 0.35) * 21;
    pts.push({ n, xPct, y, boss: local === 4, wi });
  }
  return pts;
}

const tree = (s = 1) => `<svg viewBox="0 0 90 110" width="${Math.round(90 * s)}" height="${Math.round(110 * s)}" class="rm-prop" aria-hidden="true">
  <ellipse cx="45" cy="100" rx="28" ry="8" fill="rgba(22,52,18,.22)"/>
  <rect x="38" y="64" width="14" height="36" rx="6" fill="#8C5B38"/>
  <circle cx="28" cy="58" r="21" fill="#3C9A4A"/>
  <circle cx="62" cy="58" r="20" fill="#358E43"/>
  <circle cx="45" cy="40" r="28" fill="#5BC964"/>
  <circle cx="34" cy="28" r="11" fill="rgba(255,255,255,.22)"/>
</svg>`;

const pine = (s = 1, snow = false) => `<svg viewBox="0 0 88 124" width="${Math.round(88 * s)}" height="${Math.round(124 * s)}" class="rm-prop" aria-hidden="true">
  <ellipse cx="44" cy="116" rx="28" ry="7" fill="rgba(0,0,0,.22)"/>
  <rect x="38" y="92" width="12" height="24" rx="4" fill="#5A3924"/>
  <polygon points="44,34 8,96 80,96" fill="${snow ? '#2A6D68' : '#134A34'}"/>
  <polygon points="44,34 44,96 80,96" fill="${snow ? '#1F5753' : '#0E3928'}" opacity=".5"/>
  <polygon points="44,14 16,66 72,66" fill="${snow ? '#3B8A82' : '#1D6648'}"/>
  <polygon points="44,0 24,42 64,42" fill="${snow ? '#50A69B' : '#28825D'}"/>
  ${snow ? '<path d="M44,0 L30,28 Q38,34 44,28 Q50,34 58,28 Z" fill="#FFFFFF"/><path d="M22,52 Q33,61 44,54 Q55,61 66,52 L72,66 Q58,72 44,66 Q30,72 16,66 Z" fill="#F4FBFF"/>' : ''}
</svg>`;

const cloud = (s = 1) => `<svg viewBox="0 0 110 56" width="${Math.round(110 * s)}" height="${Math.round(56 * s)}" class="rm-prop" aria-hidden="true">
  <circle cx="30" cy="34" r="19" fill="#FFFFFF" opacity=".92"/>
  <circle cx="56" cy="24" r="24" fill="#FFFFFF" opacity=".96"/>
  <circle cx="84" cy="34" r="18" fill="#FFFFFF" opacity=".92"/>
  <rect x="28" y="34" width="56" height="19" rx="9" fill="#FFFFFF" opacity=".94"/>
</svg>`;

const mush = (s = 1, cap = '#E8455B') => `<svg viewBox="0 0 56 54" width="${Math.round(56 * s)}" height="${Math.round(54 * s)}" class="rm-prop" aria-hidden="true">
  <ellipse cx="28" cy="48" rx="16" ry="5" fill="rgba(0,0,0,.22)"/>
  <path d="M21,28 L19,46 Q28,50 37,46 L35,28 Z" fill="#F6E9D5"/>
  <path d="M6,30 Q28,2 50,30 Q28,36 6,30 Z" fill="${cap}"/>
  <circle cx="19" cy="20" r="3.6" fill="#FFF7EE"/><circle cx="35" cy="23" r="2.9" fill="#FFF7EE"/><circle cx="28" cy="13" r="2.4" fill="#FFF7EE"/>
</svg>`;

const snowman = () => `<svg viewBox="0 0 84 110" width="84" height="110" class="rm-prop" aria-hidden="true">
  <ellipse cx="42" cy="100" rx="28" ry="8" fill="rgba(40,90,120,.2)"/>
  <circle cx="42" cy="72" r="26" fill="#FFFFFF"/>
  <circle cx="42" cy="36" r="19" fill="#FFFFFF"/>
  <polygon points="42,36 64,40 42,44" fill="#FF8A2A"/>
  <circle cx="35" cy="31" r="3" fill="#3A2233"/><circle cx="48" cy="31" r="3" fill="#3A2233"/>
  <path d="M26,52 Q42,61 58,52" stroke="#E8455B" stroke-width="7" fill="none" stroke-linecap="round"/>
</svg>`;

const volcano = () => `<svg viewBox="0 0 210 170" width="210" height="170" class="rm-prop" aria-hidden="true">
  <circle cx="106" cy="26" r="16" fill="#704B46" opacity=".4"/>
  <circle cx="128" cy="14" r="20" fill="#704B46" opacity=".26"/>
  <ellipse cx="105" cy="156" rx="96" ry="13" fill="rgba(0,0,0,.3)"/>
  <polygon points="10,158 105,36 200,158" fill="#381412"/>
  <polygon points="105,36 200,158 105,158" fill="#2A0F0D" opacity=".55"/>
  <ellipse cx="105" cy="36" rx="26" ry="9" fill="#FF7A1F"/>
  <path d="M86,42 Q98,74 90,104 Q104,84 112,118 Q120,76 122,42" fill="#FF9626" opacity=".92"/>
</svg>`;

const cactus = (s = 1) => `<svg viewBox="0 0 68 88" width="${Math.round(68 * s)}" height="${Math.round(88 * s)}" class="rm-prop" aria-hidden="true">
  <ellipse cx="34" cy="80" rx="18" ry="5" fill="rgba(0,0,0,.26)"/>
  <rect x="26" y="18" width="16" height="62" rx="8" fill="#378B52"/>
  <path d="M26,46 h-11 a6,6 0 0 1 -6,-6 v-12" fill="none" stroke="#378B52" stroke-width="11" stroke-linecap="round"/>
  <path d="M42,40 h11 a6,6 0 0 0 6,-6 v-10" fill="none" stroke="#378B52" stroke-width="11" stroke-linecap="round"/>
  <circle cx="34" cy="16" r="5" fill="#FF7FA6"/>
</svg>`;

const schoolhouse = () => `<svg viewBox="0 0 160 130" width="156" height="126" class="rm-prop" aria-hidden="true">
  <ellipse cx="80" cy="118" rx="70" ry="10" fill="rgba(122,82,54,.2)"/>
  <rect x="18" y="42" width="124" height="76" rx="8" fill="#FFF8EE"/>
  <polygon points="8,44 80,6 152,44" fill="#E85A6F"/>
  <rect x="66" y="80" width="28" height="38" rx="5" fill="#A86E44"/>
  <rect x="32" y="58" width="22" height="22" rx="4" fill="#A6DCFA"/>
  <rect x="106" y="58" width="22" height="22" rx="4" fill="#A6DCFA"/>
  <circle cx="80" cy="28" r="11" fill="#FFFFFF"/>
  <path d="M80,28 v-6 m0,6 l4,3" stroke="#3A2233" stroke-width="2.4" stroke-linecap="round"/>
</svg>`;

const books = () => `<svg viewBox="0 0 110 72" width="104" height="68" class="rm-prop" aria-hidden="true">
  <ellipse cx="54" cy="64" rx="48" ry="7" fill="rgba(122,82,54,.2)"/>
  <rect x="10" y="44" width="88" height="19" rx="6" fill="#FF7FA6"/>
  <rect x="16" y="25" width="76" height="19" rx="6" fill="#5FD6B0"/>
  <rect x="22" y="7" width="64" height="18" rx="6" fill="#FFD166"/>
</svg>`;

const moon = () => `<svg viewBox="0 0 110 110" width="104" height="104" class="rm-prop" aria-hidden="true">
  <circle cx="55" cy="55" r="52" fill="#FFF3B0" opacity=".12"/>
  <circle cx="55" cy="55" r="38" fill="#FFF3B0" opacity=".2"/>
  <circle cx="55" cy="55" r="28" fill="#FFF1A8"/>
  <circle cx="68" cy="44" r="23" fill="#1D1740"/>
</svg>`;

const pumpkin = (s = 1) => `<svg viewBox="0 0 64 56" width="${Math.round(64 * s)}" height="${Math.round(56 * s)}" class="rm-prop" aria-hidden="true">
  <ellipse cx="32" cy="49" rx="22" ry="6" fill="rgba(0,0,0,.35)"/>
  <rect x="29" y="10" width="6" height="10" rx="2" fill="#4B7D3B"/>
  <ellipse cx="32" cy="32" rx="22" ry="17" fill="#E86E14"/>
  <ellipse cx="32" cy="32" rx="14" ry="17" fill="#FF8C24"/>
  <polygon points="22,29 27,22 30,30" fill="#FFF080"/>
  <polygon points="42,29 37,22 34,30" fill="#FFF080"/>
  <path d="M22,38 Q32,45 42,38" fill="none" stroke="#FFF080" stroke-width="3" stroke-linecap="round"/>
</svg>`;

function bandDecor(id) {
  if (id === 'meadow') return `
    <div class="rm-p" style="left:6%;top:10%">${cloud(1.05)}</div>
    <div class="rm-p" style="right:8%;top:14%">${cloud(.85)}</div>
    <div class="rm-p" style="left:4%;bottom:16%">${tree(1.15)}</div>
    <div class="rm-p" style="right:4%;bottom:24%">${tree(1.1)}</div>
    <div class="rm-p" style="right:13%;bottom:6%">${tree(.82)}</div>
    <div class="rm-pond" style="left:11%;bottom:7%"></div>`;
  if (id === 'forest') return `
    <div class="rm-p" style="left:3%;top:14%">${pine(1.12)}</div>
    <div class="rm-p" style="left:11%;bottom:12%">${pine(.86)}</div>
    <div class="rm-p" style="right:3%;top:12%">${pine(1.15)}</div>
    <div class="rm-p" style="right:12%;bottom:16%">${mush(1.05, '#E8455B')}</div>
    <div class="rm-p" style="left:16%;bottom:18%">${mush(.85, '#FF8C42')}</div>
    <span class="rm-ff" style="left:18%;top:32%"></span>
    <span class="rm-ff" style="right:20%;top:44%;animation-delay:.7s"></span>
    <span class="rm-ff" style="left:28%;bottom:24%;animation-delay:1.2s"></span>
    <span class="rm-ff" style="right:28%;bottom:30%;animation-delay:.4s"></span>`;
  if (id === 'snow') return `
    <div class="rm-p" style="left:4%;bottom:18%">${pine(1.05, true)}</div>
    <div class="rm-p" style="right:4%;bottom:12%">${pine(1.1, true)}</div>
    <div class="rm-p" style="right:13%;top:22%">${snowman()}</div>
    <div class="rm-lake" style="left:10%;top:26%"></div>
    <span class="rm-flake" style="left:16%;top:14%"></span>
    <span class="rm-flake" style="right:24%;top:34%"></span>
    <span class="rm-flake" style="left:26%;bottom:30%"></span>`;
  if (id === 'lava') return `
    <div class="rm-p" style="right:3%;top:14%">${volcano()}</div>
    <div class="rm-p" style="left:5%;bottom:18%">${cactus(1.05)}</div>
    <div class="rm-p" style="right:16%;bottom:12%">${cactus(.82)}</div>
    <div class="rm-lava" style="left:8%;top:30%"></div>
    <span class="rm-ember" style="left:22%;bottom:36%"></span>
    <span class="rm-ember" style="right:26%;top:42%;animation-delay:.5s"></span>`;
  if (id === 'school') return `
    <div class="rm-p" style="right:4%;top:16%">${schoolhouse()}</div>
    <div class="rm-p" style="left:5%;bottom:16%">${books()}</div>
    <div class="rm-p" style="left:10%;top:18%">${cloud(.8)}</div>`;
  return `
    <div class="rm-p" style="right:6%;top:12%">${moon()}</div>
    <div class="rm-p" style="right:5%;bottom:14%">${pumpkin(1.15)}</div>
    <div class="rm-p" style="left:7%;bottom:16%">${pumpkin(.9)}</div>
    <span class="rm-wisp" style="left:18%;top:28%"></span>
    <span class="rm-wisp" style="right:26%;top:40%;animation-delay:.9s"></span>
    <span class="rm-star" style="left:12%;top:16%"></span>
    <span class="rm-star" style="left:28%;top:12%;animation-delay:.6s"></span>
    <span class="rm-star" style="right:24%;top:18%;animation-delay:1.1s"></span>`;
}

function buildRoad(pts, openStage) {
  const toSvg = p => ({ x: p.xPct * 10, y: p.y });
  const curve = arr => {
    if (!arr.length) return '';
    const sp = arr.map(toSvg);
    let d = `M ${sp[0].x} ${sp[0].y}`;
    for (let i = 0; i < sp.length - 1; i++) {
      d += ` Q ${sp[i].x} ${sp[i].y} ${(sp[i].x + sp[i + 1].x) / 2} ${(sp[i].y + sp[i + 1].y) / 2}`;
    }
    const last = sp[sp.length - 1];
    return `${d} L ${last.x} ${last.y}`;
  };
  const full = curve(pts);
  const donePts = pts.slice(0, Math.min(openStage, 30));
  const done = curve(donePts);
  return `<svg class="roadmap-path" viewBox="0 0 1000 ${H}" preserveAspectRatio="none" aria-hidden="true">
    <path d="${full}" fill="none" stroke="rgba(40,22,34,.22)" stroke-width="38" stroke-linecap="round" stroke-linejoin="round" transform="translate(0,6)"/>
    <path d="${full}" fill="none" stroke="#FFF7EE" stroke-width="30" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="${full}" fill="none" stroke="#E5CFC1" stroke-width="22" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="${full}" fill="none" stroke="#FFF9F3" stroke-width="18" stroke-dasharray="18 14" stroke-linecap="round"/>
    ${donePts.length > 1 ? `<path d="${done}" fill="none" stroke="#FFC83D" stroke-width="9" stroke-linecap="round" stroke-linejoin="round" opacity=".94"/>` : ''}
  </svg>`;
}

export function renderRoadmap(container, starsMap, openStage) {
  const pts = stagePoints();

  // Top-to-bottom bands: haunted (wi=5) down to meadow (wi=0)
  const bands = [...WORLDS].reverse().map((w, rIdx) => {
    const wi = 5 - rIdx;
    const start = wi * 5 + 1;
    let total = 0;
    for (let s = 0; s < 5; s++) total += starsMap[start + s] || 0;
    const side = wi % 2 === 0 ? 'left' : 'right';
    const bg = w.id === 'meadow' ? '#3E6E28' : w.id === 'forest' ? '#0D2E20' : w.id === 'snow' ? '#FFFFFF' : w.id === 'lava' ? '#FF7A2F' : w.id === 'school' ? '#FFF6E5' : '#6F42E0';
    const tcol = w.id === 'snow' || w.id === 'school' ? '#3A2233' : '#FFFFFF';
    return `<section class="rm-band rm-${w.id}" style="height:${BAND_H}px">
      ${bandDecor(w.id)}
      <div class="rm-sign ${side}" style="background:${bg};color:${tcol}">
        <strong>${w.name}</strong>
        <small>${w.trick}</small>
        <span class="rm-pill">${total}/15 ★</span>
      </div>
    </section>`;
  }).join('');

  const starSvg = on => `<svg class="${on ? 'on' : 'off'}" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.4l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.3l-5.9 3.1 1.2-6.5-4.8-4.6 6.6-.9z"/></svg>`;

  const nodes = pts.map(p => {
    const w = WORLDS[p.wi];
    const st = starsMap[p.n] || 0;
    const locked = p.n > openStage;
    const isNext = p.n === openStage && !st;
    const col = locked ? '#D4CCD0' : p.boss ? w.boss[1] : COLS[p.n % 5];
    const mood = locked ? 'sleep' : p.boss ? 'sad' : 'happy';
    return `<button class="rm-node${p.boss ? ' boss' : ''}${locked ? ' locked' : ''}${isNext ? ' next' : ''}"
      style="left:${p.xPct.toFixed(2)}%;top:${p.y}px"
      data-n="${p.n}" aria-label="stage ${p.n}" ${locked ? 'disabled' : ''}>
      ${p.boss ? `<span class="rm-crown">${ICON.crown}</span>` : ''}
      ${face(col, mood)}
      <b class="rm-num">${p.n}</b>
      <span class="rm-stars">${[1, 2, 3].map(i => starSvg(i <= st)).join('')}</span>
      ${locked ? `<span class="rm-lock">${ICON.lock}</span>` : ''}
    </button>`;
  }).join('');

  container.innerHTML = `<div class="roadmap" style="height:${H}px">${bands}${buildRoad(pts, openStage)}${nodes}</div>`;
}
