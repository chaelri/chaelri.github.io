/* Handcrafted vertical biome journey roadmap for Squishy Smash (Stage 1 at bottom -> Stage 30 at top). */
import { WORLDS } from './worlds.js';
import { ICON, face } from './icons.js';

const W = 760, H = 2400;
const COLS = ['#FF9FB8', '#FFD166', '#8FDCC2', '#C3AEFF', '#9FD3FF'];

export function stagePoints() {
  const pts = [];
  for (let i = 0; i < 30; i++) {
    const n = i + 1;
    const x = Math.round(380 + Math.sin(i * 0.72 + 0.35) * 185);
    const y = Math.round(2300 - i * 75);
    pts.push({ n, x, y, boss: n % 5 === 0, wi: Math.floor(i / 5) });
  }
  return pts;
}

function smoothPath(pts) {
  if (!pts.length) return '';
  let d = `M ${pts[0].x} ${pts[0].y}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i], p1 = pts[i + 1];
    d += ` Q ${p0.x} ${p0.y} ${(p0.x + p1.x) / 2} ${(p0.y + p1.y) / 2}`;
  }
  const last = pts[pts.length - 1];
  return `${d} L ${last.x} ${last.y}`;
}

const tree3d = (x, y, s = 1, gId = 'gTree') =>
  `<g transform="translate(${x},${y}) scale(${s})">
    <ellipse cx="4" cy="8" rx="28" ry="9" fill="rgba(22,52,18,.22)"/>
    <rect x="-7" y="-28" width="14" height="36" rx="6" fill="url(#gTrunk)"/>
    <circle cx="-18" cy="-34" r="20" fill="url(#${gId}Dark)"/>
    <circle cx="18" cy="-34" r="19" fill="url(#${gId}Dark)"/>
    <circle cx="0" cy="-48" r="28" fill="url(#${gId})"/>
    <circle cx="-10" cy="-58" r="11" fill="rgba(255,255,255,.22)"/>
  </g>`;

const pine3d = (x, y, s = 1, snow = false) =>
  `<g transform="translate(${x},${y}) scale(${s})">
    <ellipse cx="4" cy="6" rx="28" ry="8" fill="rgba(0,0,0,.22)"/>
    <rect x="-6" y="-18" width="12" height="22" rx="4" fill="#5A3924"/>
    <polygon points="0,-78 -34,-26 34,-26" fill="${snow ? '#2A6D68' : '#124632'}"/>
    <polygon points="0,-78 0,-26 34,-26" fill="${snow ? '#1F5753' : '#0E3828'}" opacity=".55"/>
    <polygon points="0,-102 -26,-52 26,-52" fill="${snow ? '#3B8A82' : '#1B6144'}"/>
    <polygon points="0,-102 0,-52 26,-52" fill="${snow ? '#2C6E68' : '#154E37'}" opacity=".5"/>
    <polygon points="0,-124 -18,-80 18,-80" fill="${snow ? '#50A69B' : '#267D59'}"/>
    ${snow ? `
      <path d="M0,-124 L-12,-96 Q-4,-89 0,-96 Q5,-88 12,-96 Z" fill="#FFFFFF"/>
      <path d="M-20,-66 Q-10,-57 0,-64 Q10,-56 20,-66 L26,-52 Q12,-46 0,-52 Q-12,-46 -26,-52 Z" fill="#F2FAFF" opacity=".95"/>
    ` : ''}
  </g>`;

const bush = (x, y, s = 1, c1 = '#4CA652', c2 = '#6FD172') =>
  `<g transform="translate(${x},${y}) scale(${s})">
    <ellipse cx="2" cy="5" rx="26" ry="7" fill="rgba(22,52,18,.18)"/>
    <circle cx="-15" cy="-4" r="14" fill="${c1}"/>
    <circle cx="15" cy="-3" r="13" fill="${c1}"/>
    <circle cx="0" cy="-10" r="17" fill="${c2}"/>
    <circle cx="-6" cy="-16" r="5" fill="rgba(255,255,255,.25)"/>
  </g>`;

const daisy = (x, y, s = 1, col = '#FFFFFF') =>
  `<g transform="translate(${x},${y}) scale(${s})">
    <circle cx="0" cy="-6" r="4.5" fill="${col}"/><circle cx="6" cy="0" r="4.5" fill="${col}"/>
    <circle cx="0" cy="6" r="4.5" fill="${col}"/><circle cx="-6" cy="0" r="4.5" fill="${col}"/>
    <circle cx="0" cy="0" r="4" fill="#FFC83D"/>
  </g>`;

const mushroom = (x, y, s = 1, cap = '#E8455B') =>
  `<g transform="translate(${x},${y}) scale(${s})">
    <ellipse cx="2" cy="4" rx="16" ry="5" fill="rgba(0,0,0,.22)"/>
    <path d="M-6,-14 L-8,3 Q0,6 8,3 L6,-14 Z" fill="#F6E9D5"/>
    <path d="M-21,-12 Q0,-40 21,-12 Q0,-7 -21,-12 Z" fill="${cap}"/>
    <circle cx="-8" cy="-22" r="3.4" fill="#FFF7EE"/><circle cx="7" cy="-19" r="2.8" fill="#FFF7EE"/><circle cx="0" cy="-29" r="2.4" fill="#FFF7EE"/>
  </g>`;

const boulder = (x, y, s = 1, c1 = '#7E8882', c2 = '#9DA8A1') =>
  `<g transform="translate(${x},${y}) scale(${s})">
    <ellipse cx="3" cy="6" rx="22" ry="7" fill="rgba(0,0,0,.22)"/>
    <path d="M-22,4 Q-20,-18 -2,-20 Q18,-18 22,4 Z" fill="${c1}"/>
    <path d="M-16,-4 Q-10,-16 4,-15 Q12,-14 14,-3 Z" fill="${c2}"/>
  </g>`;

const cactus = (x, y, s = 1) =>
  `<g transform="translate(${x},${y}) scale(${s})">
    <ellipse cx="4" cy="5" rx="20" ry="6" fill="rgba(0,0,0,.26)"/>
    <rect x="-9" y="-60" width="18" height="64" rx="9" fill="#378B52"/>
    <rect x="-4" y="-58" width="5" height="58" rx="2.5" fill="#52AD6E" opacity=".5"/>
    <path d="M-9,-30 h-12 a7,7 0 0 1 -7,-7 v-14" fill="none" stroke="#378B52" stroke-width="12" stroke-linecap="round"/>
    <path d="M9,-36 h12 a7,7 0 0 0 7,-7 v-12" fill="none" stroke="#378B52" stroke-width="12" stroke-linecap="round"/>
    <circle cx="0" cy="-61" r="5" fill="#FF7FA6"/>
  </g>`;

const pumpkin = (x, y, s = 1) =>
  `<g transform="translate(${x},${y}) scale(${s})">
    <ellipse cx="2" cy="5" rx="22" ry="7" fill="rgba(0,0,0,.35)"/>
    <circle cx="0" cy="-12" r="28" fill="#FF9F33" opacity=".16"/>
    <rect x="-3.5" y="-34" width="7" height="11" rx="3" fill="#4B7D3B"/>
    <ellipse cx="0" cy="-12" rx="22" ry="17" fill="#E86E14"/>
    <ellipse cx="0" cy="-12" rx="14" ry="17" fill="#FF8C24"/>
    <ellipse cx="0" cy="-12" rx="7" ry="17" fill="#FFA245"/>
    <polygon points="-10,-14 -4,-21 -1,-13" fill="#FFF080"/>
    <polygon points="10,-14 4,-21 1,-13" fill="#FFF080"/>
    <path d="M-10,-5 Q0,2 10,-5" fill="none" stroke="#FFF080" stroke-width="3" stroke-linecap="round"/>
  </g>`;

function buildBackdrop() {
  const starDots = Array.from({ length: 44 }, (_, i) => {
    const sx = ((i * 193 + 31) % 730) + 15;
    const sy = ((i * 79 + 17) % 360) + 12;
    const r = i % 4 === 0 ? 2.8 : i % 2 === 0 ? 1.8 : 1.2;
    return `<circle cx="${sx}" cy="${sy}" r="${r}" fill="#FFF7C8" opacity="${i % 2 ? '.92' : '.55'}" class="${i % 5 === 0 ? 'twinkle' : ''}"/>`;
  }).join('');

  const snowFlakes = Array.from({ length: 28 }, (_, i) => {
    const sx = ((i * 167 + 29) % 720) + 20;
    const sy = 1210 + ((i * 61) % 370);
    return `<circle cx="${sx}" cy="${sy}" r="${i % 3 === 0 ? 4.5 : 2.8}" fill="#FFFFFF" opacity=".88"/>`;
  }).join('');

  const fireflies = Array.from({ length: 18 }, (_, i) => {
    const sx = ((i * 211 + 55) % 690) + 35;
    const sy = 1615 + ((i * 47) % 360);
    return `<g class="firefly" style="animation-delay:${(i * .23).toFixed(2)}s">
      <circle cx="${sx}" cy="${sy}" r="11" fill="#F6FF8A" opacity=".2"/>
      <circle cx="${sx}" cy="${sy}" r="3.6" fill="#F9FFA8"/>
    </g>`;
  }).join('');

  const embers = Array.from({ length: 18 }, (_, i) => {
    const sx = ((i * 157 + 42) % 700) + 30;
    const sy = 815 + ((i * 53) % 360);
    return `<circle cx="${sx}" cy="${sy}" r="${i % 3 === 0 ? 4.5 : 2.6}" fill="#FFA43B" class="firefly" style="animation-delay:${(i * .19).toFixed(2)}s"/>`;
  }).join('');

  return `<svg class="roadmap-bg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <defs>
      <linearGradient id="rmGrad" x1="0" y1="1" x2="0" y2="0">
        <stop offset="0%" stop-color="#A8E284"/>
        <stop offset="15%" stop-color="#89CE64"/>
        <stop offset="21%" stop-color="#296B50"/>
        <stop offset="35%" stop-color="#174433"/>
        <stop offset="40%" stop-color="#A8D6F2"/>
        <stop offset="56%" stop-color="#EDF7FE"/>
        <stop offset="61%" stop-color="#752C22"/>
        <stop offset="74%" stop-color="#4A1A16"/>
        <stop offset="79%" stop-color="#F7DFAA"/>
        <stop offset="86%" stop-color="#E7C888"/>
        <stop offset="90%" stop-color="#2B2157"/>
        <stop offset="100%" stop-color="#120E28"/>
      </linearGradient>
      <radialGradient id="gTree" cx="35%" cy="28%" r="70%"><stop offset="0%" stop-color="#7CE080"/><stop offset="100%" stop-color="#3FA34D"/></radialGradient>
      <radialGradient id="gTreeDark" cx="35%" cy="30%" r="70%"><stop offset="0%" stop-color="#5AC465"/><stop offset="100%" stop-color="#2E853D"/></radialGradient>
      <linearGradient id="gTrunk" x1="0" y1="0" x2="1" y2="0"><stop offset="0%" stop-color="#A8734A"/><stop offset="100%" stop-color="#6F472B"/></linearGradient>
      <radialGradient id="gLava" cx="50%" cy="50%" r="60%"><stop offset="0%" stop-color="#FFE066"/><stop offset="55%" stop-color="#FF7A1F"/><stop offset="100%" stop-color="#B83214"/></radialGradient>
      <radialGradient id="gMoon" cx="35%" cy="35%" r="65%"><stop offset="0%" stop-color="#FFFFFF"/><stop offset="100%" stop-color="#FFE99E"/></radialGradient>
      <radialGradient id="gPond" cx="40%" cy="35%" r="65%"><stop offset="0%" stop-color="#A8E8FF"/><stop offset="100%" stop-color="#56B4E9"/></radialGradient>
      <linearGradient id="gSunbeam" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#FFFBE0" stop-opacity=".22"/><stop offset="100%" stop-color="#FFFBE0" stop-opacity="0"/></linearGradient>
    </defs>

    <rect width="${W}" height="${H}" fill="url(#rmGrad)"/>

    <!-- Layered rolling hills at biome transitions -->
    <path d="M0,1980 Q190,1915 380,1985 T760,1965 V2400 H0 Z" fill="#95DB70" opacity=".55"/>
    <path d="M0,2060 Q220,2005 420,2070 T760,2040 V2400 H0 Z" fill="#A6E284" opacity=".5"/>
    <path d="M0,1605 Q180,1545 380,1610 T760,1590 V2000 Q540,2045 350,1995 T0,2010 Z" fill="#1F513D" opacity=".55"/>
    <path d="M0,1205 Q200,1155 400,1215 T760,1195 V1615 Q560,1655 360,1605 T0,1620 Z" fill="#DCEFFA" opacity=".48"/>
    <path d="M0,810 Q190,765 390,820 T760,795 V1215 Q560,1255 360,1205 T0,1220 Z" fill="#5E231D" opacity=".46"/>
    <path d="M0,415 Q200,375 400,425 T760,405 V815 Q560,850 380,805 T0,820 Z" fill="#F4D89C" opacity=".46"/>

    <!-- Forest sunbeams -->
    <polygon points="180,1580 310,1580 180,1980 20,1980" fill="url(#gSunbeam)"/>
    <polygon points="480,1590 610,1590 730,1960 560,1960" fill="url(#gSunbeam)"/>

    <!-- ================= HAUNTED NIGHT (y: 0..410) ================= -->
    ${starDots}
    <g transform="translate(625,112)">
      <circle cx="0" cy="0" r="68" fill="#FFF3B0" opacity=".12"/>
      <circle cx="0" cy="0" r="46" fill="#FFF3B0" opacity=".2"/>
      <circle cx="0" cy="0" r="34" fill="url(#gMoon)"/>
      <circle cx="16" cy="-12" r="28" fill="#1D163E"/>
    </g>
    <!-- Manor silhouette -->
    <g transform="translate(46,165)">
      <rect x="0" y="34" width="96" height="82" rx="4" fill="#171133"/>
      <polygon points="-10,36 48,-8 106,36" fill="#120D28"/>
      <rect x="66" y="-20" width="28" height="62" fill="#171133"/>
      <polygon points="58,-18 80,-52 102,-18" fill="#120D28"/>
      <rect x="18" y="54" width="18" height="22" rx="4" fill="#FFE866"/>
      <rect x="54" y="54" width="18" height="22" rx="4" fill="#FFE866"/>
      <rect x="74" y="-6" width="12" height="16" rx="3" fill="#FFE866"/>
    </g>
    <!-- Spooky bare branches -->
    <path d="M685,390 L685,280 M685,320 L655,285 M685,305 L715,270" stroke="#181233" stroke-width="10" stroke-linecap="round"/>
    ${pumpkin(636, 355, 1.15)}
    ${pumpkin(92, 368, .92)}
    <circle cx="215" cy="145" r="5" fill="#A8F5E0" class="firefly"/>
    <circle cx="540" cy="245" r="4.5" fill="#A8F5E0" class="firefly" style="animation-delay:.7s"/>

    <!-- ================= JELLY SCHOOL (y: 410..810) ================= -->
    <!-- School courtyard pastel bunting -->
    <path d="M40,455 Q200,490 360,455 T720,455" fill="none" stroke="rgba(122,82,54,.35)" stroke-width="2.5"/>
    <polygon points="90,464 114,468 100,492" fill="#FF7FA6"/>
    <polygon points="150,473 174,475 162,499" fill="#5FD6B0"/>
    <polygon points="210,474 234,472 222,497" fill="#FFD166"/>
    <polygon points="520,468 544,471 532,495" fill="#9FD3FF"/>
    <polygon points="580,472 604,470 592,494" fill="#C3AEFF"/>
    <!-- Cute schoolhouse -->
    <g transform="translate(555,505)">
      <ellipse cx="64" cy="112" rx="76" ry="12" fill="rgba(122,82,54,.18)"/>
      <rect x="0" y="34" width="128" height="78" rx="8" fill="#FFF8EE"/>
      <polygon points="-12,36 64,-16 140,36" fill="#E85A6F"/>
      <rect x="50" y="72" width="28" height="40" rx="5" fill="#A86E44"/>
      <rect x="16" y="48" width="22" height="22" rx="4" fill="#A6DCFA"/>
      <rect x="90" y="48" width="22" height="22" rx="4" fill="#A6DCFA"/>
      <circle cx="64" cy="14" r="12" fill="#FFFFFF"/>
      <path d="M64,14 v-7 m0,7 l5,3" stroke="#3A2233" stroke-width="2.4" stroke-linecap="round"/>
    </g>
    <!-- Stacked colorful books + pencil -->
    <g transform="translate(58,690)">
      <ellipse cx="44" cy="22" rx="54" ry="8" fill="rgba(122,82,54,.18)"/>
      <rect x="0" y="0" width="88" height="20" rx="6" fill="#FF7FA6"/>
      <rect x="6" y="-19" width="76" height="19" rx="6" fill="#5FD6B0"/>
      <rect x="12" y="-37" width="64" height="18" rx="6" fill="#FFD166"/>
    </g>
    <g transform="translate(88,520) rotate(-18)">
      <rect x="0" y="0" width="18" height="74" rx="4" fill="#FFD166"/>
      <polygon points="0,74 9,94 18,74" fill="#F5D3B3"/>
      <polygon points="6.5,88 9,94 11.5,88" fill="#3A2233"/>
      <rect x="0" y="-12" width="18" height="14" rx="4" fill="#FF8FA3"/>
    </g>
    ${bush(630, 745, .9, '#5EBA66', '#82D985')}

    <!-- ================= LAVA DESERT (y: 810..1210) ================= -->
    <!-- Volcano -->
    <g transform="translate(515,850)">
      <ellipse cx="64" cy="146" rx="108" ry="18" fill="rgba(0,0,0,.28)"/>
      <polygon points="-32,148 64,0 160,148" fill="#381412"/>
      <polygon points="64,0 160,148 64,148" fill="#2A0F0D" opacity=".55"/>
      <ellipse cx="64" cy="0" rx="28" ry="9" fill="#FF7A1F"/>
      <path d="M44,6 Q56,36 48,68 Q62,48 70,84 Q78,42 80,6" fill="#FF9424" opacity=".92"/>
      <circle cx="58" cy="-32" r="18" fill="#6E4A45" opacity=".42"/>
      <circle cx="78" cy="-58" r="24" fill="#6E4A45" opacity=".28"/>
    </g>
    <!-- Glowing magma pools -->
    <ellipse cx="102" cy="1095" rx="78" ry="22" fill="url(#gLava)" opacity=".92"/>
    <ellipse cx="645" cy="1135" rx="64" ry="18" fill="url(#gLava)" opacity=".88"/>
    ${boulder(128, 868, 1.05, '#592520', '#7A362E')}
    ${cactus(86, 985, 1.1)}
    ${cactus(665, 1068, .85)}
    ${embers}

    <!-- ================= SNOW PEAK (y: 1210..1610) ================= -->
    <!-- Distant alpine peaks -->
    <g>
      <polygon points="-10,1430 120,1210 250,1430" fill="#8BC0E0"/>
      <polygon points="120,1210 250,1430 120,1430" fill="#73B0D4" opacity=".5"/>
      <polygon points="84,1270 120,1210 156,1270 138,1286 120,1268 102,1286" fill="#FFFFFF"/>
      <polygon points="510,1455 635,1235 770,1455" fill="#81B8DA"/>
      <polygon points="635,1235 770,1455 635,1455" fill="#6CA5CA" opacity=".5"/>
      <polygon points="596,1304 635,1235 674,1304 652,1322 635,1302 616,1322" fill="#FFFFFF"/>
    </g>
    <!-- Frozen pond -->
    <ellipse cx="115" cy="1535" rx="68" ry="20" fill="#B5E6FF" opacity=".88"/>
    <ellipse cx="98" cy="1530" rx="28" ry="7" fill="#FFFFFF" opacity=".65"/>
    ${pine3d(68, 1480, .92, true)}
    ${pine3d(668, 1545, 1.05, true)}
    <!-- Cute snowman -->
    <g transform="translate(632,1405)">
      <ellipse cx="4" cy="28" rx="30" ry="9" fill="rgba(40,90,120,.2)"/>
      <circle cx="0" cy="0" r="26" fill="#FFFFFF"/>
      <circle cx="0" cy="-35" r="19" fill="#FFFFFF"/>
      <polygon points="0,-35 22,-31 0,-27" fill="#FF8A2A"/>
      <circle cx="-6" cy="-40" r="3" fill="#3A2233"/>
      <circle cx="6" cy="-40" r="3" fill="#3A2233"/>
      <path d="M-16,-19 Q0,-10 16,-19" stroke="#E8455B" stroke-width="7" fill="none" stroke-linecap="round"/>
    </g>
    ${snowFlakes}

    <!-- ================= DEEP FOREST (y: 1610..2000) ================= -->
    ${pine3d(68, 1740, 1.15, false)}
    ${pine3d(132, 1805, .82, false)}
    ${pine3d(665, 1735, 1.18, false)}
    ${pine3d(598, 1935, .92, false)}
    ${pine3d(84, 1955, .95, false)}
    ${boulder(126, 1925, .85, '#4A6E5C', '#678C78')}
    ${mushroom(156, 1880, 1.12)}
    ${mushroom(622, 1825, .92, '#FF8C42')}
    ${mushroom(660, 1855, .72)}
    ${fireflies}

    <!-- ================= SUNNY MEADOW (y: 2000..2400) ================= -->
    <!-- Puffy soft clouds -->
    <g transform="translate(115,2058)" opacity=".9">
      <circle cx="0" cy="0" r="24" fill="#FFFFFF"/>
      <circle cx="28" cy="-8" r="31" fill="#FFFFFF"/>
      <circle cx="60" cy="0" r="23" fill="#FFFFFF"/>
    </g>
    <g transform="translate(610,2030)" opacity=".75">
      <circle cx="0" cy="0" r="18" fill="#FFFFFF"/>
      <circle cx="22" cy="-6" r="24" fill="#FFFFFF"/>
      <circle cx="46" cy="0" r="18" fill="#FFFFFF"/>
    </g>
    <!-- Little pond -->
    <ellipse cx="105" cy="2295" rx="64" ry="20" fill="url(#gPond)" opacity=".88"/>
    <ellipse cx="86" cy="2289" rx="22" ry="6" fill="rgba(255,255,255,.55)"/>
    ${tree3d(662, 2145, 1.12)}
    ${tree3d(642, 2325, .95)}
    ${tree3d(78, 2170, 1.02)}
    ${bush(152, 2225, .95)}
    ${bush(582, 2205, .82)}
    ${daisy(195, 2345, 1.15)}
    ${daisy(535, 2255, .95, '#FFE8F0')}
    ${daisy(140, 2358, .8, '#FFF4B8')}
    ${daisy(578, 2362, .9)}
    ${daisy(700, 2075, .85)}
  </svg>`;
}

export function renderRoadmap(container, starsMap, openStage) {
  const pts = stagePoints();
  const fullPath = smoothPath(pts);
  const donePts = pts.slice(0, Math.min(openStage, 30));
  const donePath = smoothPath(donePts);

  const roadSvg = `<svg class="roadmap-path" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <path d="${fullPath}" fill="none" stroke="rgba(40,22,34,.24)" stroke-width="38" stroke-linecap="round" stroke-linejoin="round" transform="translate(0,6)"/>
    <path d="${fullPath}" fill="none" stroke="#FFF7EE" stroke-width="32" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="${fullPath}" fill="none" stroke="#E8D2C5" stroke-width="24" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="${fullPath}" fill="none" stroke="#FFF9F3" stroke-width="20" stroke-dasharray="18 12" stroke-linecap="round"/>
    ${donePts.length > 1 ? `<path d="${donePath}" fill="none" stroke="#FFC83D" stroke-width="9" stroke-linecap="round" stroke-linejoin="round" opacity=".92"/>` : ''}
  </svg>`;

  const signs = WORLDS.map((w, wi) => {
    const start = wi * 5 + 1;
    let total = 0;
    for (let s = 0; s < 5; s++) total += starsMap[start + s] || 0;
    const midY = 2210 - wi * 380;
    const side = wi % 2 === 0 ? 'left' : 'right';
    const bg = w.id === 'meadow' ? '#3E6E28' : w.id === 'forest' ? '#0D2E20' : w.id === 'snow' ? '#FFFFFF' : w.id === 'lava' ? '#FF7A2F' : w.id === 'school' ? '#FFF6E5' : '#6F42E0';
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
