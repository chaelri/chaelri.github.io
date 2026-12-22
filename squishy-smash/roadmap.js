/* Detailed vertical biome journey roadmap for Squishy Smash (Stage 1 at bottom -> Stage 30 at top). */
import { WORLDS } from './worlds.js';
import { ICON, face } from './icons.js';

const W = 720, H = 2280;
const COLS = ['#FF9FB8', '#FFD166', '#8FDCC2', '#C3AEFF', '#9FD3FF'];

// Smooth S-curve path coordinates for stages 1..30 (index 0 = stage 1 at bottom)
export function stagePoints() {
  const pts = [];
  for (let i = 0; i < 30; i++) {
    const n = i + 1;
    const x = Math.round(360 + Math.sin(i * 0.78 + 0.4) * 185);
    const y = Math.round(2185 - i * 71);
    pts.push({ n, x, y, boss: n % 5 === 0, wi: Math.floor(i / 5) });
  }
  return pts;
}

function smoothPath(pts) {
  if (!pts.length) return '';
  let d = `M ${pts[0].x} ${pts[0].y}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i], p1 = pts[i + 1];
    const mx = (p0.x + p1.x) / 2, my = (p0.y + p1.y) / 2;
    d += ` Q ${p0.x} ${p0.y} ${mx} ${my}`;
  }
  const last = pts[pts.length - 1];
  d += ` L ${last.x} ${last.y}`;
  return d;
}

const tree = (x, y, s = 1, c1 = '#4BAE58', c2 = '#66C96E') =>
  `<g transform="translate(${x},${y}) scale(${s})">
    <ellipse cx="0" cy="4" rx="22" ry="7" fill="rgba(25,52,20,.16)"/>
    <rect x="-6" y="-26" width="12" height="30" rx="5" fill="#8C5B38"/>
    <circle cx="-12" cy="-34" r="20" fill="${c1}"/>
    <circle cx="14" cy="-32" r="18" fill="${c1}"/>
    <circle cx="0" cy="-48" r="24" fill="${c2}"/>
    <circle cx="-8" cy="-54" r="7" fill="rgba(255,255,255,.18)"/>
  </g>`;

const pine = (x, y, s = 1, c = '#17543B', snow = false) =>
  `<g transform="translate(${x},${y}) scale(${s})">
    <ellipse cx="0" cy="3" rx="22" ry="6" fill="rgba(0,0,0,.18)"/>
    <rect x="-5" y="-16" width="10" height="18" rx="3" fill="#5E3D28"/>
    <polygon points="0,-78 -28,-32 28,-32" fill="${c}"/>
    <polygon points="0,-96 -22,-54 22,-54" fill="${snow ? '#348377' : '#206E4F'}"/>
    <polygon points="0,-112 -16,-78 16,-78" fill="${snow ? '#469A8C' : '#28825E'}"/>
    ${snow ? '<polygon points="0,-112 -12,-88 12,-88" fill="#FFFFFF"/><polygon points="-14,-66 -20,-55 20,-55 14,-66" fill="#FFFFFF" opacity=".9"/>' : ''}
  </g>`;

const daisy = (x, y, s = 1) =>
  `<g transform="translate(${x},${y}) scale(${s})">
    <circle cx="0" cy="-7" r="5" fill="#fff"/><circle cx="7" cy="0" r="5" fill="#fff"/>
    <circle cx="0" cy="7" r="5" fill="#fff"/><circle cx="-7" cy="0" r="5" fill="#fff"/>
    <circle cx="0" cy="0" r="4.5" fill="#FFC83D"/>
  </g>`;

const mushroom = (x, y, s = 1) =>
  `<g transform="translate(${x},${y}) scale(${s})">
    <ellipse cx="0" cy="2" rx="14" ry="4" fill="rgba(0,0,0,.2)"/>
    <rect x="-6" y="-16" width="12" height="18" rx="4" fill="#F4E6D2"/>
    <path d="M-19,-14 Q0,-38 19,-14 Z" fill="#E8455B"/>
    <circle cx="-7" cy="-22" r="3.2" fill="#fff"/><circle cx="6" cy="-19" r="2.6" fill="#fff"/><circle cx="1" cy="-27" r="2.2" fill="#fff"/>
  </g>`;

const cactus = (x, y, s = 1) =>
  `<g transform="translate(${x},${y}) scale(${s})">
    <ellipse cx="0" cy="3" rx="16" ry="5" fill="rgba(0,0,0,.22)"/>
    <rect x="-8" y="-54" width="16" height="56" rx="8" fill="#3D9158"/>
    <path d="M-8,-28 h-10 a6,6 0 0 1 -6,-6 v-12" fill="none" stroke="#3D9158" stroke-width="11" stroke-linecap="round"/>
    <path d="M8,-34 h10 a6,6 0 0 0 6,-6 v-10" fill="none" stroke="#3D9158" stroke-width="11" stroke-linecap="round"/>
    <circle cx="0" cy="-54" r="4" fill="#FF7FA6"/>
  </g>`;

const pumpkin = (x, y, s = 1) =>
  `<g transform="translate(${x},${y}) scale(${s})">
    <ellipse cx="0" cy="3" rx="18" ry="5" fill="rgba(0,0,0,.3)"/>
    <rect x="-3" y="-32" width="6" height="10" rx="2" fill="#4A7A3A"/>
    <ellipse cx="0" cy="-12" rx="19" ry="15" fill="#FF8A1F"/>
    <ellipse cx="0" cy="-12" rx="10" ry="15" fill="#FF9F40"/>
    <polygon points="-8,-14 -3,-19 -1,-13" fill="#FFE866"/>
    <polygon points="8,-14 3,-19 1,-13" fill="#FFE866"/>
    <path d="M-9,-6 Q0,0 9,-6" fill="none" stroke="#FFE866" stroke-width="2.5" stroke-linecap="round"/>
  </g>`;

function buildBackdrop() {
  const starDots = Array.from({ length: 34 }, (_, i) => {
    const sx = ((i * 197 + 41) % 690) + 15;
    const sy = ((i * 83 + 19) % 340) + 12;
    const r = (i % 3 === 0 ? 2.4 : 1.5);
    return `<circle cx="${sx}" cy="${sy}" r="${r}" fill="#FFF7C8" opacity="${i % 2 ? '.9' : '.55'}" class="${i % 4 === 0 ? 'twinkle' : ''}"/>`;
  }).join('');

  const snowFlakes = Array.from({ length: 22 }, (_, i) => {
    const sx = ((i * 173 + 29) % 680) + 20;
    const sy = 1140 + ((i * 61) % 340);
    return `<circle cx="${sx}" cy="${sy}" r="${i % 3 === 0 ? 4 : 2.6}" fill="#FFFFFF" opacity=".82"/>`;
  }).join('');

  const fireflies = Array.from({ length: 14 }, (_, i) => {
    const sx = ((i * 211 + 55) % 650) + 35;
    const sy = 1525 + ((i * 47) % 320);
    return `<circle cx="${sx}" cy="${sy}" r="${i % 2 ? 4.5 : 3}" fill="#F6FF8A" class="firefly" style="animation-delay:${(i * .27).toFixed(2)}s"/>`;
  }).join('');

  const embers = Array.from({ length: 14 }, (_, i) => {
    const sx = ((i * 163 + 48) % 660) + 30;
    const sy = 770 + ((i * 53) % 330);
    return `<circle cx="${sx}" cy="${sy}" r="${i % 3 === 0 ? 4 : 2.5}" fill="#FF9E33" class="firefly" style="animation-delay:${(i * .22).toFixed(2)}s"/>`;
  }).join('');

  return `<svg class="roadmap-bg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <defs>
      <linearGradient id="rmGrad" x1="0" y1="1" x2="0" y2="0">
        <stop offset="0%" stop-color="#A8E082"/>
        <stop offset="16%" stop-color="#8FD16B"/>
        <stop offset="22%" stop-color="#2D6A4F"/>
        <stop offset="36%" stop-color="#1B4A38"/>
        <stop offset="42%" stop-color="#BCE0F5"/>
        <stop offset="56%" stop-color="#E7F5FE"/>
        <stop offset="61%" stop-color="#6E2B24"/>
        <stop offset="74%" stop-color="#4A1B18"/>
        <stop offset="79%" stop-color="#F6DFA7"/>
        <stop offset="87%" stop-color="#EBD094"/>
        <stop offset="91%" stop-color="#2A2252"/>
        <stop offset="100%" stop-color="#14102B"/>
      </linearGradient>
    </defs>
    <rect width="${W}" height="${H}" fill="url(#rmGrad)"/>

    <!-- Soft biome wave dividers -->
    <path d="M0,1890 Q180,1850 360,1895 T720,1880 V2280 H0 Z" fill="#98D872" opacity=".45"/>
    <path d="M0,1510 Q200,1470 400,1520 T720,1500 V1890 Q520,1930 320,1890 T0,1900 Z" fill="#1F4A39" opacity=".45"/>
    <path d="M0,1135 Q180,1095 360,1140 T720,1125 V1515 Q520,1550 340,1510 T0,1525 Z" fill="#DCEEFA" opacity=".4"/>
    <path d="M0,765 Q180,730 380,770 T720,750 V1135 Q540,1175 360,1130 T0,1140 Z" fill="#5A2320" opacity=".42"/>
    <path d="M0,385 Q180,350 360,395 T720,375 V765 Q520,795 360,760 T0,770 Z" fill="#F3D9A4" opacity=".42"/>

    <!-- HAUNTED NIGHT (y: 0..380) -->
    ${starDots}
    <g transform="translate(610,96)">
      <circle cx="0" cy="0" r="44" fill="#FFF3B0" opacity=".18"/>
      <circle cx="0" cy="0" r="32" fill="#FFF3B0"/>
      <circle cx="14" cy="-10" r="26" fill="#211A44"/>
    </g>
    <!-- Manor silhouette -->
    <g transform="translate(64,195)" opacity=".55">
      <rect x="0" y="30" width="76" height="62" rx="4" fill="#15102E"/>
      <polygon points="-8,32 38,-6 84,32" fill="#15102E"/>
      <rect x="52" y="-18" width="22" height="54" fill="#15102E"/>
      <polygon points="46,-16 63,-42 80,-16" fill="#15102E"/>
      <rect x="18" y="46" width="14" height="18" rx="3" fill="#FFE866"/>
      <rect x="44" y="46" width="14" height="18" rx="3" fill="#FFE866"/>
    </g>
    ${pumpkin(612, 316, 1.15)}
    ${pumpkin(96, 336, .9)}
    <circle cx="195" cy="145" r="5" fill="#A8F5E0" class="firefly"/>
    <circle cx="540" cy="215" r="4" fill="#A8F5E0" class="firefly" style="animation-delay:.6s"/>

    <!-- JELLY SCHOOL (y: 380..760) -->
    <g transform="translate(560,475)">
      <rect x="0" y="28" width="110" height="72" rx="6" fill="#FFF6EA"/>
      <polygon points="-10,30 55,-12 120,30" fill="#E85A6F"/>
      <rect x="42" y="64" width="26" height="36" rx="4" fill="#9E6A43"/>
      <rect x="14" y="42" width="18" height="18" rx="3" fill="#A6DCFA"/>
      <rect x="78" y="42" width="18" height="18" rx="3" fill="#A6DCFA"/>
      <circle cx="55" cy="12" r="10" fill="#FFFFFF"/><path d="M55,12 v-6 m0,6 l4,3" stroke="#3A2233" stroke-width="2"/>
    </g>
    <!-- Stacked colorful books -->
    <g transform="translate(76,650)">
      <rect x="0" y="0" width="76" height="18" rx="5" fill="#FF7FA6"/>
      <rect x="6" y="-17" width="68" height="17" rx="5" fill="#5FD6B0"/>
      <rect x="12" y="-33" width="60" height="16" rx="5" fill="#FFD166"/>
    </g>
    <!-- Giant pencil landmark -->
    <g transform="translate(88,490) rotate(-18)">
      <rect x="0" y="0" width="16" height="68" rx="3" fill="#FFD166"/>
      <polygon points="0,68 8,86 16,68" fill="#F5D3B3"/>
      <polygon points="6,81 8,86 10,81" fill="#3A2233"/>
      <rect x="0" y="-10" width="16" height="12" rx="3" fill="#FF8FA3"/>
    </g>

    <!-- LAVA DESERT (y: 760..1140) -->
    <!-- Volcano -->
    <g transform="translate(520,820)">
      <polygon points="-25,130 55,0 135,130" fill="#3A1512"/>
      <ellipse cx="55" cy="0" rx="22" ry="7" fill="#FF7A1F"/>
      <path d="M40,6 Q50,28 45,54 Q55,36 62,62 Q68,28 68,6" fill="#FF8A1F" opacity=".88"/>
      <circle cx="52" cy="-28" r="14" fill="#6E4A45" opacity=".45"/>
      <circle cx="66" cy="-50" r="18" fill="#6E4A45" opacity=".32"/>
    </g>
    <!-- Lava pools -->
    <ellipse cx="105" cy="1030" rx="68" ry="18" fill="#FF7A1F" opacity=".8"/>
    <ellipse cx="105" cy="1030" rx="44" ry="10" fill="#FFD166" opacity=".6"/>
    <ellipse cx="620" cy="1080" rx="54" ry="14" fill="#FF7A1F" opacity=".75"/>
    ${cactus(86, 895, 1.05)}
    ${cactus(635, 1020, .85)}
    ${embers}

    <!-- SNOW PEAK (y: 1140..1520) -->
    <!-- Alpine peaks -->
    <g opacity=".95">
      <polygon points="10,1360 115,1170 220,1360" fill="#9BCBE8"/>
      <polygon points="82,1230 115,1170 148,1230 132,1244 115,1228 98,1244" fill="#FFFFFF"/>
      <polygon points="510,1410 615,1215 720,1410" fill="#89C0E0"/>
      <polygon points="582,1276 615,1215 648,1276 632,1290 615,1274 598,1290" fill="#FFFFFF"/>
    </g>
    ${pine(82, 1465, .95, '#2A6F67', true)}
    ${pine(635, 1485, 1.05, '#2A6F67', true)}
    <!-- Cute snowman -->
    <g transform="translate(612,1342)">
      <ellipse cx="0" cy="24" rx="26" ry="7" fill="rgba(40,90,120,.18)"/>
      <circle cx="0" cy="0" r="24" fill="#FFFFFF"/>
      <circle cx="0" cy="-32" r="17" fill="#FFFFFF"/>
      <polygon points="0,-32 18,-29 0,-26" fill="#FF8A2A"/>
      <circle cx="-6" cy="-36" r="2.6" fill="#3A2233"/>
      <circle cx="5" cy="-36" r="2.6" fill="#3A2233"/>
      <path d="M-15,-18 Q0,-10 15,-18" stroke="#E8455B" stroke-width="6" fill="none" stroke-linecap="round"/>
    </g>
    ${snowFlakes}

    <!-- DEEP FOREST (y: 1520..1900) -->
    ${pine(78, 1650, 1.15, '#134732', false)}
    ${pine(138, 1700, .82, '#1B5E42', false)}
    ${pine(628, 1640, 1.2, '#134732', false)}
    ${pine(572, 1825, .9, '#1B5E42', false)}
    ${pine(96, 1850, .95, '#17543B', false)}
    ${mushroom(148, 1785, 1.05)}
    ${mushroom(598, 1720, .85)}
    ${fireflies}

    <!-- SUNNY MEADOW (y: 1900..2280) -->
    <g transform="translate(96,1980)" opacity=".88">
      <circle cx="0" cy="0" r="22" fill="#FFFFFF"/>
      <circle cx="24" cy="-6" r="28" fill="#FFFFFF"/>
      <circle cx="52" cy="0" r="22" fill="#FFFFFF"/>
    </g>
    ${tree(84, 2115, 1.15)}
    ${tree(632, 2065, 1.1)}
    ${tree(618, 2235, .92, '#419E4E', '#5BC264')}
    ${daisy(155, 2210, 1.1)}
    ${daisy(535, 2145, .9)}
    ${daisy(118, 2165, .75)}
    ${daisy(658, 1985, .85)}
  </svg>`;
}

export function renderRoadmap(container, starsMap, openStage) {
  const pts = stagePoints();
  const fullPath = smoothPath(pts);
  const donePts = pts.slice(0, Math.min(openStage, 30));
  const donePath = smoothPath(donePts);

  const roadSvg = `<svg class="roadmap-path" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <path d="${fullPath}" fill="none" stroke="rgba(40,22,34,.24)" stroke-width="34" stroke-linecap="round" stroke-linejoin="round" transform="translate(0,5)"/>
    <path d="${fullPath}" fill="none" stroke="#FFF7EF" stroke-width="28" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="${fullPath}" fill="none" stroke="#E5D0C3" stroke-width="4" stroke-dasharray="10 14" stroke-linecap="round"/>
    ${donePts.length > 1 ? `<path d="${donePath}" fill="none" stroke="#FFC83D" stroke-width="10" stroke-linecap="round" stroke-linejoin="round" opacity=".88"/>` : ''}
  </svg>`;

  const signs = WORLDS.map((w, wi) => {
    const start = wi * 5 + 1;
    let total = 0;
    for (let s = 0; s < 5; s++) total += starsMap[start + s] || 0;
    const midY = 2045 - wi * 355;
    const side = wi % 2 === 0 ? 'left' : 'right';
    const fg = w.dark || w.id === 'lava' ? '#FFFFFF' : '#3A2233';
    const bg = w.id === 'meadow' ? '#3F6E2A' : w.id === 'forest' ? '#0E2E21' : w.id === 'snow' ? '#FFFFFF' : w.id === 'lava' ? '#FF7B33' : w.id === 'school' ? '#FFF6E5' : '#6D44D9';
    const tcol = w.id === 'snow' || w.id === 'school' ? '#3A2233' : '#FFFFFF';
    return `<div class="rm-sign ${side}" style="top:${(midY / H * 100).toFixed(2)}%;background:${bg};color:${tcol}">
      <strong>${w.name}</strong>
      <small>${w.trick}</small>
      <span class="rm-pill">${total}/15 ★</span>
    </div>`;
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
      style="left:${(p.x / W * 100).toFixed(2)}%;top:${(p.y / H * 100).toFixed(2)}%"
      data-n="${p.n}" aria-label="stage ${p.n}" ${locked ? 'disabled' : ''}>
      ${p.boss ? `<span class="rm-crown">${ICON.crown}</span>` : ''}
      ${face(col, mood)}
      <b class="rm-num">${p.n}</b>
      <span class="rm-stars">${[1, 2, 3].map(i => starSvg(i <= st)).join('')}</span>
      ${locked ? `<span class="rm-lock">${ICON.lock}</span>` : ''}
    </button>`;
  }).join('');

  container.innerHTML = `<div class="roadmap">${buildBackdrop()}${roadSvg}${signs}${nodes}</div>`;
}
