import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { WORLDS, weather } from './worlds.js';
import { makeSetting, biome, tick as tickSetting } from './roadmap.js?v=36';

const $ = id => document.getElementById(id);
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const rand = (a, b) => a + Math.random() * (b - a);
const pick = a => a[Math.random() * a.length | 0];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const INK = 0x3A2233;
const COLORS = ['#FF7FA6', '#FFC940', '#5FD6B0', '#A98BFF', '#6FC3FF', '#FF9A66'];

export const THEMES = {
  strawberry: { bg: '#FFF1E6', floor: '#FFFBF7', tile: '#F8E6EC', rim: '#FFB7C9' },
  mint: { bg: '#EAF8EF', floor: '#FBFFFB', tile: '#D6F1E2', rim: '#86D9B8' },
  ocean: { bg: '#E6F4FF', floor: '#F6FCFF', tile: '#CFE9FB', rim: '#76C4F2' },
  galaxy: { bg: '#EFE9FF', floor: '#3B2D63', tile: '#4A3A78', rim: '#8E74E8' },
  royal: { bg: '#FFF6D9', floor: '#FFFDF2', tile: '#FBE7A8', rim: '#E9B52E' },
};
/* set by meta.js */
export const load = { theme: 'strawberry', hat: 'none', fx: 'classic', pet: 'none', power: 0, greed: 0, charge: 0, speedy: 0, longer: 0, sound: true };
export const hooks = { pop() {}, mega() {}, hud() {}, tick() {}, boss() {}, bossDown() {}, grump() {}, swing() {} };
const ZEN = { zen: true, speed: 1, weights: { bomb: .08, gold: .06, big: .08 }, count: 0, frozen: 0, boss: null };
let rules = { ...ZEN }, paused = false;
export const pause = v => { paused = v; holding = false; };
let mode = 'menu';
let world = null, land = null, sky = null, dressed = -1, camDist = 24;
const lands = new Map();
/* the world you are in; on the menu and in zen, the world you have reached */
const here = () => world ? WORLDS.findIndex(w => w.id === world) : load.home || 0;     // world = null means the player's own zen tray
const look = () => world ? WORLDS.find(w => w.id === world) : THEMES[load.theme];
function dress() {
  if (land) scene.remove(land);
  if (sky) { scene.remove(sky); sky.geometry.dispose(); sky.material.dispose(); sky.dispose(); }
  const i = here(), key = [i, AW.toFixed(1), AD.toFixed(1)].join();
  if (!lands.has(key)) { if (lands.size > 6) lands.clear(); lands.set(key, makeSetting(i, AW, AD)); }
  land = lands.get(key); sky = weather(WORLDS[i].id); scene.add(land, sky);
  dressed = i;
  const bg = biome(i).fog;
  scene.background.set(bg);
  scene.fog = new THREE.Fog(bg, camDist + 9, camDist + 48);
  document.documentElement.style.setProperty('--sign', biome(i).sign);
  document.querySelector('meta[name=theme-color]').content = bg;
}

/* ---------- renderer ---------- */
const cv = $('c');
const renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
renderer.toneMapping = THREE.NeutralToneMapping;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene();
scene.background = new THREE.Color('#FFF1E6');
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), .04).texture;
scene.environmentIntensity = .55;
scene.add(new THREE.HemisphereLight(0xffffff, 0xffc9d6, .9));
const sun = new THREE.DirectionalLight(0xffffff, 1.6); sun.position.set(-9, 18, 9); sun.castShadow = true; sun.shadow.mapSize.setScalar(1024); sun.shadow.bias = -.0006; sun.shadow.normalBias = .03;
Object.assign(sun.shadow.camera, { left: -26, right: 26, top: 26, bottom: -26, near: 1, far: 70 }); scene.add(sun);
const camera = new THREE.PerspectiveCamera(38, 1, .1, 200);
const camBase = V(), camLook = V();

/* ---------- textures ---------- */
function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
const radial = (inner, outer) => canvasTex(128, 128, g => {
  const r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  r.addColorStop(0, inner); r.addColorStop(1, outer);
  g.fillStyle = r; g.fillRect(0, 0, 128, 128);
});
const shadowTex = radial('rgba(58,34,51,.38)', 'rgba(58,34,51,0)');
const glowTex = radial('rgba(255,255,255,1)', 'rgba(255,255,255,0)');

/* ---------- arena: tray + paintable floor ---------- */
let AW = 8, AD = 12;                       // arena width and depth
let paint, pctx, floor, tray, paintDirty = false, PX = 1, slots = [];
function buildSlots() {
  slots = [];
  const cols = Math.max(3, Math.round(AW / 2.25));
  const rows = Math.max(4, Math.round(AD / 2.25));
  const padX = Math.max(1.05, AW / (cols + 1) * .65);
  const padZ = Math.max(1.05, AD / (rows + 1) * .65);
  const uw = AW - padX * 2, ud = AD - padZ * 2;
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    slots.push({
      x: cols > 1 ? -uw / 2 + c * (uw / (cols - 1)) : 0,
      z: rows > 1 ? -ud / 2 + r * (ud / (rows - 1)) : 0,
    });
  }
}
function freeSlots(exclude) {
  const used = new Set(critters.filter(c => c !== exclude && !c.dead && c.slot >= 0).map(c => c.slot));
  return slots.map((_, i) => i).filter(i => !used.has(i));
}
function buildArena() {
  if (floor) { scene.remove(floor, tray); floor.geometry.dispose(); floor.material.map.dispose(); floor.material.dispose(); }
  buildSlots();
  const fw = AW + 1, fd = AD + 1;
  PX = 1024 / Math.max(fw, fd);
  paint = document.createElement('canvas'); paint.width = fw * PX; paint.height = fd * PX;
  pctx = paint.getContext('2d');
  clearFloor(); /* never carry the old floor over: its pads are laid out for the old size */
  /* move whoever is already standing on a pad to where that pad is now */
  for (const c of [...critters]) {
    if (c.slot < 0) continue;
    if (c.slot >= slots.length) c.slot = freeSlots(c)[0] ?? -1;
    if (c.slot >= 0) { c.x = c.homeX = slots[c.slot].x; c.z = c.homeZ = slots[c.slot].z; }
    else removeCritter(c); /* a smaller tray has no pad left for them */
  }
  const tex = new THREE.CanvasTexture(paint); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  floor = new THREE.Mesh(new THREE.PlaneGeometry(fw, fd), new THREE.MeshStandardMaterial({ map: tex, roughness: .45, envMapIntensity: .25 }));
  floor.rotation.x = -Math.PI / 2; scene.add(floor);
  tray = new THREE.Group();
  const mat = new THREE.MeshLambertMaterial({ color: world ? biome(here()).edge : look().rim });
  const bar = (len, x, z, along) => {
    const m = new THREE.Mesh(new THREE.CapsuleGeometry(.32, len, 6, 16), mat);
    m.rotation.z = along ? Math.PI / 2 : 0; if (!along) m.rotation.x = Math.PI / 2;
    m.position.set(x, .12, z); tray.add(m);
  };
  bar(fw, 0, -fd / 2, true); bar(fw, 0, fd / 2, true); bar(fd, -fw / 2, 0, false); bar(fd, fw / 2, 0, false);
  scene.add(tray);
}
function clearFloor(a = 1) {
  /* in a stage the floor is a stretch of the map's road, with its stepping pads */
  const road = world ? biome(here()) : null;
  pctx.globalAlpha = a; pctx.fillStyle = road ? road.path : look().floor; pctx.fillRect(0, 0, paint.width, paint.height);
  pctx.fillStyle = look().tile;
  if (!road) for (let y = 0; y < paint.height; y += PX) for (let x = 0; x < paint.width; x += PX)
    if ((x / PX + y / PX) % 2 < 1) pctx.fillRect(x, y, PX, PX);
  // visible slot pads so players can aim precisely at each position
  if (slots.length) {
    const r = .8 * PX;
    for (const s of slots) {
      const [cx, cy] = toPaint(s.x, s.z);
      if (road) {
        pctx.globalAlpha = a; pctx.fillStyle = road.edge; pctx.beginPath(); pctx.arc(cx, cy, r, 0, 7); pctx.fill();
        pctx.fillStyle = '#FFF8EE'; pctx.globalAlpha = a * .9; pctx.beginPath(); pctx.arc(cx, cy, r * .76, 0, 7); pctx.fill();
        continue;
      }
      pctx.globalAlpha = a * .45;
      pctx.fillStyle = look().rim;
      pctx.beginPath(); pctx.arc(cx, cy, r, 0, 7); pctx.fill();
      pctx.globalAlpha = a * .4;
      pctx.strokeStyle = '#3A2233';
      pctx.lineWidth = Math.max(2.5, PX * .05);
      pctx.beginPath(); pctx.arc(cx, cy, r * .92, 0, 7); pctx.stroke();
    }
    pctx.globalAlpha = 1;
  }
  paintDirty = true;
}
const toPaint = (x, z) => [(x + (AW + 1) / 2) * PX, (z + (AD + 1) / 2) * PX];
function splat(x, z, r, color) {
  const [cx, cy] = toPaint(x, z), R = r * PX;
  const dark = '#' + new THREE.Color(color).multiplyScalar(.82).getHexString();
  const n = 12 + Math.random() * 6 | 0, pts = [];
  for (let i = 0; i < n; i++) { const a = i / n * 6.283 + rand(-.1, .1); pts.push([a, R * (i % 2 ? rand(.65, .9) : rand(1.1, 1.75))]); }
  const blob = (k, fill) => {
    pctx.fillStyle = fill; pctx.beginPath();
    pts.forEach(([a, d], i) => {
      const [pa, pd] = pts[(i + n - 1) % n], mid = (a + (pa > a ? pa - 6.283 : pa)) / 2, md = Math.min(d, pd) * .62;
      if (!i) pctx.moveTo(cx + Math.cos(pa) * pd * k, cy + Math.sin(pa) * pd * k);
      pctx.quadraticCurveTo(cx + Math.cos(mid) * md * k, cy + Math.sin(mid) * md * k, cx + Math.cos(a) * d * k, cy + Math.sin(a) * d * k);
    });
    pctx.fill();
    pts.forEach(([a, d], i) => { if (!(i % 2)) { pctx.beginPath(); pctx.arc(cx + Math.cos(a) * d * k, cy + Math.sin(a) * d * k, R * .12 * k, 0, 7); pctx.fill(); } });
  };
  pctx.globalAlpha = .85; blob(1.06, dark); blob(.96, color);
  for (let i = 0; i < 14; i++) { const a = rand(0, 6.28), d = R * rand(1.7, 3); dot(cx + Math.cos(a) * d, cy + Math.sin(a) * d, R * rand(.04, .17), color); }
  pctx.globalAlpha = .7; pctx.fillStyle = '#fff';
  for (let i = 0; i < 4; i++) { pctx.beginPath(); pctx.ellipse(cx + rand(-R, R) * .5, cy + rand(-R, R) * .5, R * rand(.05, .16), R * rand(.03, .08), -.6, 0, 7); pctx.fill(); }
  pctx.globalAlpha = 1; paintDirty = true;
}
function dot(px, py, r, color) { pctx.fillStyle = color; pctx.beginPath(); pctx.arc(px, py, r, 0, 7); pctx.fill(); }

/* ---------- particle pools ---------- */
function shape(path) { const g = new THREE.ExtrudeGeometry(path, { depth: .25, bevelEnabled: true, bevelSize: .1, bevelThickness: .1, bevelSegments: 2 }); g.center(); return g; }
const starPath = new THREE.Shape();
for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2 + Math.PI / 2, r = i % 2 ? .45 : 1; starPath[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); }
const heart = new THREE.Shape();
heart.moveTo(0, -.9); heart.bezierCurveTo(-1.6, .1, -.8, 1.3, 0, .45); heart.bezierCurveTo(.8, 1.3, 1.6, .1, 0, -.9);

const dummy = new THREE.Object3D(), UP = V(0, 1, 0);
function pool(geo, mat, max, opt) {
  const mesh = new THREE.InstancedMesh(geo, mat, max);
  mesh.frustumCulled = false; scene.add(mesh);
  const list = [], col = new THREE.Color();
  mesh.setColorAt(0, col); mesh.count = 0;
  return {
    add(p, v, size, color, life) {
      if (list.length >= max) list.shift();
      list.push({ p: p.clone(), v, size, color, life, t: 0, rx: rand(0, 6), ry: rand(0, 6), spin: rand(-9, 9) });
    },
    step(dt) {
      let n = 0;
      for (let i = 0; i < list.length; i++) {
        const q = list[i]; q.t += dt;
        if (q.t > q.life) continue;
        q.v.y -= opt.g * dt; q.v.multiplyScalar(Math.pow(opt.drag, dt)); q.p.addScaledVector(q.v, dt);
        const floorY = q.size * .4;
        if (q.p.y < floorY) {
          if (opt.stick) {
            if (Math.abs(q.p.x) < AW / 2 && Math.abs(q.p.z) < AD / 2) { const [x, y] = toPaint(q.p.x, q.p.z); pctx.globalAlpha = .8; dot(x, y, q.size * PX * rand(1, 1.9), q.color); pctx.globalAlpha = 1; paintDirty = true; }
            continue;
          }
          q.p.y = floorY; q.v.y *= -.45; q.v.x *= .7; q.v.z *= .7; q.spin *= .7;
        }
        const k = q.size * Math.min(1, (q.life - q.t) / (q.life * .3));
        dummy.position.copy(q.p);
        if (opt.stretch) {
          const sp = q.v.length();
          dummy.quaternion.setFromUnitVectors(UP, q.v.clone().normalize());
          const s = 1 + Math.min(2.2, sp * .12);
          dummy.scale.set(k / Math.sqrt(s), k * s, k / Math.sqrt(s));
        } else {
          dummy.rotation.set(q.rx + q.spin * q.t * .6, q.ry + q.spin * q.t, 0); dummy.scale.setScalar(k);
        }
        dummy.updateMatrix(); mesh.setMatrixAt(n, dummy.matrix); mesh.setColorAt(n, col.set(q.color));
        list[n] = q; n++;
      }
      list.length = n; mesh.count = n;
      mesh.instanceMatrix.needsUpdate = true; if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    },
  };
}
const gloss = () => new THREE.MeshPhysicalMaterial({ roughness: .18, clearcoat: 1, clearcoatRoughness: .1 });
const drops = pool(new THREE.SphereGeometry(1, 10, 8), gloss(), 900, { g: 22, drag: .6, stick: true, stretch: true });
const chunks = pool(new THREE.IcosahedronGeometry(1, 2), gloss(), 220, { g: 20, drag: .7 });
const stars = pool(shape(starPath), new THREE.MeshStandardMaterial({ roughness: .3, emissive: '#6b4700' }), 200, { g: 9, drag: .35 });
const hearts = pool(shape(heart), new THREE.MeshStandardMaterial({ roughness: .3, emissive: '#5a1028' }), 160, { g: -1.5, drag: .12 });
const confetti = pool(new THREE.PlaneGeometry(1.6, 1), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), 500, { g: 5, drag: .25 });
const bubbles = pool(new THREE.SphereGeometry(1, 16, 12), new THREE.MeshPhysicalMaterial({ roughness: .05, clearcoat: 1, transparent: true, opacity: .55, depthWrite: false }), 200, { g: -2.5, drag: .15 });
const POOLS = [drops, chunks, stars, hearts, confetti, bubbles];

/* rings and flashes */
const fx = [];
function ring(p, color, size, dur = .45) {
  const m = new THREE.Mesh(new THREE.RingGeometry(.82, 1, 48), new THREE.MeshBasicMaterial({ color, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
  m.rotation.x = -Math.PI / 2; m.position.set(p.x, .06, p.z); scene.add(m);
  fx.push({ t: 0, dur, run: k => { const e = 1 - (1 - k) ** 3; m.scale.setScalar(.2 + e * size); m.material.opacity = 1 - k; }, end: () => { scene.remove(m); m.geometry.dispose(); m.material.dispose(); } });
}
function glow(p, color, size) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color, transparent: true, depthWrite: false }));
  s.position.copy(p); scene.add(s);
  fx.push({ t: 0, dur: .22, run: k => { s.scale.setScalar(size * (.5 + k)); s.material.opacity = 1 - k; }, end: () => { scene.remove(s); s.material.dispose(); } });
}

/* ---------- sound (recorded samples) ---------- */
let ac, out;
const buf = {};
export function audio() {
  if (ac) { if (ac.state !== 'running') ac.resume(); return; }
  ac = new (window.AudioContext || window.webkitAudioContext)();
  out = ac.createDynamicsCompressor(); out.connect(ac.destination);
  for (const s of ['slime1', 'slime2', 'slime3', 'splash', 'bubble', 'thud', 'punch', 'boom', 'sub', 'pop', 'up', 'win', 'bonk', 'pan', 'coin', 'clink', 'anvil_es', 'donut_es', 'pan_es', 'punch_es', 'pop_es', 'thud_es', 'bomb_es'])
    fetch('sfx/' + s + '.mp3?v=3').then(r => r.arrayBuffer()).then(a => ac.decodeAudioData(a)).then(b => buf[s] = b).catch(() => {});
  loadBgm(bgmWant);
}
const bgmBuf = {}, bgmLoading = new Set();
let bgmWant = 'menu', bgmRate = 1, bgmVol = .48, bgmCur = null, bgmSrc = null, bgmGain = null;
function loadBgm(name) {
  if (!ac || bgmBuf[name] || bgmLoading.has(name)) return;
  bgmLoading.add(name);
  fetch('sfx/bgm/' + name + '.webm?v=6').then(r => r.arrayBuffer()).then(a => ac.decodeAudioData(a))
    .then(d => { bgmBuf[name] = d; bgmLoading.delete(name); if (bgmWant === name) syncBgm(); })
    .catch(() => bgmLoading.delete(name));
}
export function syncBgm() {
  if (!ac || !out) return;
  const target = load.sound ? bgmVol : 0;
  if (!load.sound) {
    if (bgmGain) bgmGain.gain.setTargetAtTime(0, ac.currentTime, .15);
    return;
  }
  const b = bgmBuf[bgmWant];
  if (!b) { loadBgm(bgmWant); return; }
  if (bgmCur === bgmWant && bgmSrc) {
    bgmSrc.playbackRate.setTargetAtTime(bgmRate, ac.currentTime, .2);
    bgmGain?.gain.setTargetAtTime(target, ac.currentTime, .2);
    return;
  }
  if (bgmSrc && bgmGain) {
    const oldSrc = bgmSrc, oldGain = bgmGain;
    oldGain.gain.setTargetAtTime(0, ac.currentTime, .18);
    setTimeout(() => { try { oldSrc.stop(); } catch {} }, 600);
  }
  const s = ac.createBufferSource(), g = ac.createGain();
  s.buffer = b; s.loop = true; s.playbackRate.value = bgmRate;
  g.gain.setValueAtTime(0, ac.currentTime);
  g.gain.setTargetAtTime(target, ac.currentTime, .3);
  s.connect(g).connect(ac.destination); s.start();
  bgmSrc = s; bgmGain = g; bgmCur = bgmWant;
}
export function setBgm(name, rate = 1, vol = .22) {
  bgmWant = name; bgmRate = rate; bgmVol = vol;
  syncBgm();
}
const lastPlay = {};
export function play(name, rate = 1, vol = 1) {
  if (!load.sound || !ac || !buf[name]) return;
  if (ac.currentTime - (lastPlay[name] || 0) < .045) return;
  lastPlay[name] = ac.currentTime;
  const s = ac.createBufferSource(), g = ac.createGain();
  s.buffer = buf[name]; s.playbackRate.value = rate; g.gain.value = vol;
  s.connect(g).connect(out); s.start();
}

/* ---------- critters ---------- */
const bodyGeo = new THREE.SphereGeometry(1, 40, 30);
{ const p = bodyGeo.attributes.position;            // gumdrop: flat bottom, soft top
  for (let i = 0; i < p.count; i++) { const y = p.getY(i), w = y < 0 ? 1.08 - .1 * y * y : 1.08 - .2 * y * y; p.setXYZ(i, p.getX(i) * w, y < 0 ? y * .78 : y, p.getZ(i) * w); }
  bodyGeo.computeVertexNormals(); }
const ball = new THREE.SphereGeometry(1, 20, 16);
const basic = c => new THREE.MeshBasicMaterial({ color: c });
const eyeMat = new THREE.MeshPhysicalMaterial({ color: INK, roughness: .05, clearcoat: 1 });
const white = basic(0xffffff), blushMat = new THREE.MeshBasicMaterial({ color: '#E8366B', transparent: true, opacity: .45, depthWrite: false });
const inkMat = basic(INK), beakMat = new THREE.MeshStandardMaterial({ color: '#FF8A2A', roughness: .35 });
const arc = new THREE.TorusGeometry(.075, .022, 8, 16, Math.PI);
const lidGeo = new THREE.TorusGeometry(.12, .03, 8, 16, Math.PI);
const shadowGeo = new THREE.PlaneGeometry(1, 1);

function part(parent, geo, mat, x, y, z, sx = 1, sy = sx, sz = sx) {
  const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.scale.set(sx, sy, sz); parent.add(m); return m;
}
export function makeHat(name) {
  const g = new THREE.Group(), m = (c, extra) => new THREE.MeshPhysicalMaterial({ color: c, roughness: .3, clearcoat: 1, ...extra });
  if (name === 'party') {
    part(g, new THREE.ConeGeometry(.36, .75, 24), m('#FF4F81'), 0, .34, 0);
    part(g, ball, m('#FFD166'), 0, .76, 0, .13);
    part(g, new THREE.TorusGeometry(.33, .06, 8, 24), m('#FFD166'), 0, 0, 0).rotation.x = Math.PI / 2;
  }
  if (name === 'crown') {
    const gold = m('#FFC940', { metalness: .7, side: THREE.DoubleSide });
    part(g, new THREE.CylinderGeometry(.42, .36, .24, 24, 1, true), gold, 0, .1, 0);
    for (let i = 0; i < 6; i++) { const a = i / 6 * 6.283; part(g, new THREE.ConeGeometry(.11, .26, 12), gold, Math.cos(a) * .4, .34, Math.sin(a) * .4); }
    part(g, ball, m('#E8366B'), 0, .1, .41, .09);
  }
  if (name === 'flower') {
    for (let i = 0; i < 6; i++) { const a = i / 6 * 6.283; part(g, ball, m('#FFFFFF'), Math.cos(a) * .25, .08, Math.sin(a) * .25, .19, .08, .19); }
    part(g, ball, m('#FFC940'), 0, .13, 0, .16);
  }
  if (name === 'phones') {
    part(g, new THREE.TorusGeometry(.86, .09, 10, 32, Math.PI), m('#3A2233'), 0, -.62, 0);
    for (const x of [-1, 1]) part(g, ball, m('#FF4F81'), x * .9, -.62, 0, .2, .3, .3);
  }
  return g;
}
export function makeOutfit(name) {
  const g = new THREE.Group(), m = (c, extra) => new THREE.MeshPhysicalMaterial({ color: c, roughness: .35, clearcoat: .6, ...extra });
  if (name === 'flower') { const h = makeHat('flower'); h.scale.setScalar(.8); h.position.set(.35, .92, .2); h.rotation.z = -.4; g.add(h); }
  if (name === 'sprout') { part(g, new THREE.CylinderGeometry(.04, .05, .4, 8), m('#3F8F4A'), 0, 1.1, 0); for (const x of [-1, 1]) part(g, ball, m('#5FD66B'), x * .24, 1.32, 0, .28, .07, .17).rotation.z = x * .5; }
  if (name === 'beanie') {
    part(g, new THREE.SphereGeometry(.6, 24, 12, 0, 6.29, 0, Math.PI / 2), m('#E8455B'), 0, .66, 0);
    part(g, new THREE.TorusGeometry(.6, .11, 10, 32), m('#FFFFFF'), 0, .68, 0).rotation.x = Math.PI / 2; part(g, ball, m('#FFFFFF'), 0, 1.3, 0, .17);
    part(g, new THREE.TorusGeometry(1.02, .15, 10, 40), m('#4A90E2'), 0, -.42, 0).rotation.x = Math.PI / 2;
  }
  if (name === 'shades') { const f = new THREE.Group(); f.rotation.x = -.42; g.add(f); for (const x of [-1, 1]) part(f, new THREE.BoxGeometry(.48, .3, .08), m('#1C1430', { roughness: .05 }), x * .34, .15, 1.13); part(f, new THREE.BoxGeometry(.24, .06, .06), m('#1C1430'), 0, .24, 1.14); }
  if (name === 'glasses') {
    const f = new THREE.Group(); f.rotation.x = -.42; g.add(f);
    for (const x of [-1, 1]) part(f, new THREE.TorusGeometry(.23, .035, 8, 24), m('#3A2233'), x * .34, .14, 1.13);
    part(f, new THREE.BoxGeometry(.24, .04, .04), m('#3A2233'), 0, .17, 1.14);
    part(g, new THREE.BoxGeometry(.9, .07, .9), m('#2B2340'), 0, 1.06, 0).rotation.y = .6; part(g, new THREE.CylinderGeometry(.35, .4, .22, 20), m('#2B2340'), 0, .93, 0); part(g, ball, m('#FFC940'), .34, 1.02, .34, .09);
  }
  if (name === 'witch') { const t = part(g, new THREE.ConeGeometry(.42, 1, 24), m('#3B2066'), .05, 1.42, 0); t.rotation.z = -.2; part(g, new THREE.CylinderGeometry(.75, .75, .07, 32), m('#3B2066'), 0, .93, 0); part(g, new THREE.TorusGeometry(.4, .055, 8, 24), m('#FF8A1F'), .01, 1.04, 0).rotation.x = Math.PI / 2; }
  return g;
}
/* a still critter for the stage map: same jelly body and face as the ones you squish */
export function makeDoll(color, { kind = 'mochi', sleep = false, boss = false, envMap = null } = {}) {
  const g = new THREE.Group(), skin = new THREE.Group(); g.add(skin);
  const gloss = o => new THREE.MeshPhysicalMaterial({ clearcoat: 1, clearcoatRoughness: .08, envMap, envMapIntensity: .55, ...o });
  const mat = gloss({ color, roughness: .2, emissive: color, emissiveIntensity: .1 }), footMat = gloss({ color: sleep ? '#B9AEBB' : '#FF8A5B', roughness: .8, clearcoat: 0 });
  part(skin, bodyGeo, mat, 0, 0, 0);
  if (kind === 'bear') for (const s of [-1, 1]) part(skin, ball, mat, s * .62, .75, 0, .3, .3, .2);
  if (kind === 'bunny') for (const s of [-1, 1]) part(skin, ball, mat, s * .34, 1.2, -.05, .2, .55, .14).rotation.z = -s * .18;
  if (kind === 'cat') for (const s of [-1, 1]) part(skin, new THREE.ConeGeometry(.32, .55, 20), mat, s * .55, .88, 0).rotation.z = -s * .45;
  if (kind === 'chick') for (const s of [-1, 0, 1]) part(skin, ball, mat, s * .15, 1.05 + (s ? 0 : .08), 0, .08, .22, .08).rotation.z = -s * .5;
  if (kind === 'frog') for (const s of [-1, 1]) part(skin, ball, mat, s * .42, .85, .3, .28);
  const face = new THREE.Group(); face.rotation.x = -.58; skin.add(face);
  for (const s of [-1, 1]) {
    if (sleep) part(face, lidGeo, inkMat, s * .34, .12, 1.09).rotation.z = Math.PI;
    else { const e = new THREE.Group(); e.position.set(s * .34, .14, 1.0); face.add(e);
      part(e, ball, eyeMat, 0, 0, 0, .14, .19, .09); part(e, ball, white, .045, .07, .085, .05); part(e, ball, white, -.04, -.07, .085, .024); }
    part(face, ball, blushMat, s * .6, -.1, .87, .17, .1, .04).rotation.y = s * .6;
    part(face, arc, inkMat, s * .075, -.08, 1.09).rotation.z = Math.PI;
    part(skin, ball, mat, s * 1.08, -.14, .25, .2, .3, .2);
    part(skin, ball, footMat, s * .44, -.66, .72, .28, .17, .36);
    if (boss && !sleep) part(face, new THREE.BoxGeometry(.34, .07, .05), inkMat, s * .34, .42, 1.02).rotation.z = s * .35;
  }
  if (boss) { const h = makeHat('crown'); h.scale.setScalar(1.15); h.position.set(0, .94, .1); skin.add(h); h.traverse(o => { if (o.isMesh) Object.assign(o.material, { envMap, metalness: .35, emissive: o.material.color.clone(), emissiveIntensity: .25 }); }); }
  g.traverse(o => { if (o.isMesh && o.material !== blushMat) o.castShadow = true; });
  return g;
}
function makeCritter(type, color) {
  const g = new THREE.Group(), body = new THREE.Group(); g.add(body);
  const mat = new THREE.MeshPhysicalMaterial({ color, roughness: .16, clearcoat: 1, clearcoatRoughness: .08, emissive: color, emissiveIntensity: .12, sheen: .4, sheenColor: '#ffffff' });
  if (type === 'gold') { mat.metalness = .75; mat.roughness = .22; }
  const wob = { uT: { value: rand(0, 9) }, uA: { value: 0 } };
  mat.onBeforeCompile = s => {
    Object.assign(s.uniforms, wob);
    s.vertexShader = 'uniform float uT,uA;\n' + s.vertexShader.replace('#include <begin_vertex>',
      `#include <begin_vertex>
       float h = clamp(position.y + .78, 0., 1.8);
       transformed.x += sin(uT*17. + position.y*3.) * uA * h;
       transformed.z += cos(uT*13. + position.y*3.) * uA * h;
       transformed.xz *= 1. + sin(uT*21. + position.y*7.) * uA * .5;`);
  };
  const skin = new THREE.Group(); skin.position.y = .78; body.add(skin);
  part(skin, bodyGeo, mat, 0, 0, 0);
  const kind = type === 'spike' ? 'mochi' : pick(['bear', 'bunny', 'cat', 'chick', 'mochi', 'frog']); /* no beak or ears under the spikes */
  if (kind === 'bear') for (const s of [-1, 1]) part(skin, ball, mat, s * .62, .75, 0, .3, .3, .2);
  if (kind === 'bunny') for (const s of [-1, 1]) { const e = part(skin, ball, mat, s * .34, 1.3, -.05, .2, .62, .14); e.rotation.z = -s * .18; }
  if (kind === 'cat') for (const s of [-1, 1]) { const e = part(skin, new THREE.ConeGeometry(.32, .55, 20), mat, s * .55, .88, 0); e.rotation.z = -s * .45; }
  if (kind === 'chick') for (const s of [-1, 0, 1]) { const e = part(skin, ball, mat, s * .15, 1.05 + (s ? 0 : .08), 0, .08, .22, .08); e.rotation.z = -s * .5; }
  if (kind === 'frog') for (const s of [-1, 1]) part(skin, ball, mat, s * .42, .85, .3, .28);
  // face, tilted up so it reads from the camera
  const face = new THREE.Group(); face.rotation.x = -.42; skin.add(face);
  const eyes = [], lids = [];
  for (const s of [-1, 1]) {
    const e = new THREE.Group(); e.position.set(s * .34, .14, 1.0); face.add(e);
    part(e, ball, eyeMat, 0, 0, 0, .13, .17, .09);
    part(e, ball, white, .045, .06, .085, .045); part(e, ball, white, -.04, -.06, .085, .022);
    eyes.push(e);
    const l = part(face, lidGeo, inkMat, s * .34, .12, 1.09); l.rotation.z = -s * Math.PI / 2; l.visible = false; lids.push(l);
    const b = part(face, ball, blushMat, s * .6, -.1, .87, .17, .1, .04); b.rotation.y = s * .6;
  }
  if (kind === 'chick') { const b = part(face, new THREE.ConeGeometry(.14, .22, 16), beakMat, 0, -.08, 1.14); b.rotation.x = Math.PI / 2; }
  else for (const s of [-1, 1]) part(face, arc, inkMat, s * .075, -.08, 1.09).rotation.z = Math.PI;
  const mouthO = part(face, ball, inkMat, 0, -.14, 1.07, .11, .14, .05); mouthO.visible = false;
  if (type === 'bomb') {
    const f = part(skin, new THREE.CylinderGeometry(.06, .06, .5, 8), inkMat, 0, 1.2, 0); f.rotation.z = .3;
    g.userData.spark = part(skin, ball, basic('#FFB300'), -.09, 1.48, 0, .14);
  }
  if (type === 'gold') { const c = part(skin, new THREE.CylinderGeometry(.34, .26, .28, 6, 1, true), new THREE.MeshStandardMaterial({ color: '#FFD84A', metalness: .8, roughness: .2, side: THREE.DoubleSide }), 0, 1.08, 0); c.rotation.z = .18; }
  if (type === 'spike') {
    /* spikes all over the top, sides and back; none anywhere near the face */
    const front = V(0, .3, .95).normalize();
    for (let i = 0; i < 40; i++) { const y = 1 - (i + .5) / 40 * 1.45, r = Math.sqrt(1 - y * y), a = i * 2.39996, d = V(Math.cos(a) * r, y, Math.sin(a) * r);
      if (d.dot(front) > .4) continue;
      const sp = part(skin, new THREE.ConeGeometry(.13, .48, 10), inkMat, d.x * 1.08, d.y * 1.08, d.z * 1.08); sp.quaternion.setFromUnitVectors(UP, d); }
    for (const x of [-1, 1]) part(face, new THREE.BoxGeometry(.38, .09, .06), inkMat, x * .34, .4, 1.02).rotation.z = x * .45;
    const tongue = new THREE.Group(); tongue.position.set(0, -.16, 1.08); tongue.visible = false; face.add(tongue); g.userData.tongue = tongue;
    const pink = new THREE.MeshPhysicalMaterial({ color: '#FF7AA2', roughness: .35, clearcoat: 1 });
    part(tongue, ball, inkMat, 0, 0, -.03, .24, .11, .06);
    part(tongue, ball, pink, 0, -.2, .05, .17, .27, .08);
    part(tongue, ball, inkMat, 0, -.19, .128, .012, .17, .012);
  }
  if (type === 'boss') { const h = makeHat('crown'); h.scale.setScalar(1.15); h.position.set(0, .94, .1); skin.add(h);
    for (const x of [-1, 1]) part(face, new THREE.BoxGeometry(.34, .07, .05), inkMat, x * .34, .4, 1.02).rotation.z = x * .35; }
  const solid = c => new THREE.MeshStandardMaterial({ color: c, roughness: .35, metalness: .3 });
  let armor = null;
  if (type === 'helmet') {
    armor = new THREE.Group(); skin.add(armor);
    part(armor, new THREE.SphereGeometry(1.14, 24, 12, 0, 6.29, 0, Math.PI * .34), solid('#8D93A8'), 0, .02, 0);
    part(armor, new THREE.TorusGeometry(1.0, .09, 8, 32), solid('#FFD166'), 0, .56, 0).rotation.x = Math.PI / 2;
    part(armor, new THREE.ConeGeometry(.14, .4, 12), solid('#FFD166'), 0, 1.3, 0);
  }
  if (type === 'runner') { part(skin, new THREE.TorusGeometry(.93, .1, 8, 32), solid('#E8203F'), 0, .45, 0).rotation.x = Math.PI / 2; for (const x of [-.2, .2]) part(skin, ball, solid('#E8203F'), x, .55, -.95, .14, .34, .08); }
  if (type === 'splitter') { part(skin, new THREE.SphereGeometry(1.1, 24, 16, 0, Math.PI), solid('#FF7FB0'), 0, 0, 0).rotation.y = -Math.PI / 2; part(skin, new THREE.TorusGeometry(1.11, .05, 8, 40), white, 0, 0, 0).rotation.y = Math.PI / 2; }
  if (type === 'healer') for (const [w, h] of [[.6, .2], [.2, .6]]) part(skin, new THREE.BoxGeometry(w, .16, h), solid('#22B35E'), 0, 1.04, .1);
  if (type === 'ninja') { part(skin, new THREE.TorusGeometry(.9, .14, 8, 32), solid('#E8203F'), 0, .56, 0).rotation.x = Math.PI / 2; part(skin, new THREE.BoxGeometry(.7, .12, .1), solid('#E8203F'), .75, .62, -.7).rotation.y = .9; }
  if (type === 'normal' || type === 'big' || type === 'mini') {
    if (world && load.hat === 'none') skin.add(makeOutfit(look().outfit));
    else { const hat = makeHat(load.hat); hat.position.set(0, .94, .05); hat.rotation.z = -.12; skin.add(hat); }
  }
  const arms = [], feet = [];
  const footMat = new THREE.MeshPhysicalMaterial({ color: type === 'spike' ? '#5E1E2E' : '#FF8A5B', roughness: .85 });
  for (const x of [-1, 1]) {
    const arm = new THREE.Group(); arm.position.set(x * .96, -.05, .25); skin.add(arm); arms.push(arm);
    part(arm, ball, mat, x * .14, -.08, 0, .2, .3, .2);
    const foot = new THREE.Group(); foot.position.set(x * .44, -.64, .58); skin.add(foot); feet.push(foot);
    part(foot, ball, footMat, 0, 0, .14, .28, .17, .36);
  }
  let ice = null;
  if (rules.frozen && type === 'normal' && Math.random() < rules.frozen) ice = part(skin, new THREE.IcosahedronGeometry(1.45, 0), new THREE.MeshPhysicalMaterial({ color: '#CDEEFF', transparent: true, opacity: .45, roughness: .05, clearcoat: 1, depthWrite: false }), 0, .1, 0);
  const shadow = new THREE.Mesh(shadowGeo, new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false }));
  shadow.rotation.x = -Math.PI / 2; scene.add(shadow);
  scene.add(g);
  return { g, body, mat, wob, eyes, lids, mouthO, shadow, arms, feet, ice: ice || armor, skin };
}

const critters = [];
const CAP = { big: 1, spike: 3, bomb: 2, healer: 1, ninja: 2, runner: 3, splitter: 3, helmet: 4 };
const TINT = { bomb: '#5B4B78', gold: '#FFC21A', spike: '#8E2F45', helmet: '#8FB8FF', runner: '#FF7A45', splitter: '#4FD3C4', healer: '#F4FFF6', ninja: '#4A4466' };
function spawn(forced, x, z, scale) {
  let type = forced;
  if (!type) {
    let roll = Math.random(); type = 'normal';
    for (const [k, p] of Object.entries(rules.weights)) { if ((roll -= p) < 0) { type = k; break; } }
    if (CAP[type] && critters.filter(c => c.type === type).length >= CAP[type]) type = 'normal';
  }
  const color = type === 'boss' ? rules.boss.color : TINT[type] || pick(COLORS);
  const r = scale || (type === 'boss' ? 2.1 : type === 'big' ? 1.3 : type === 'runner' ? .62 : rand(.62, .74));
  let slot = -1;
  if (x === undefined) {
    if (type !== 'boss' && slots.length) {
      const open = freeSlots();
      if (open.length) { slot = pick(open); x = slots[slot].x; z = slots[slot].z; }
    }
    if (x === undefined) {
      let i = 0;
      do { x = rand(-AW / 2 + r, AW / 2 - r); z = rand(-AD / 2 + r, AD / 2 - r); }
      while (i++ < 30 && critters.some(c => Math.hypot(c.x - x, c.z - z) < c.r + r + .3));
    }
  } else if (type !== 'boss' && slots.length) {
    const open = freeSlots();
    if (open.length) slot = open.sort((a, b) => Math.hypot(slots[a].x - x, slots[a].z - z) - Math.hypot(slots[b].x - x, slots[b].z - z))[0];
  }
  const c0 = makeCritter(type, color);
  const c = Object.assign(c0, { type, color, r, x, z, slot, homeX: slot >= 0 ? slots[slot].x : x, homeZ: slot >= 0 ? slots[slot].z : z,
    y: forced === 'mini' ? .5 : rand(3, 5), vx: 0, vy: 0, vz: 0,
    sq: 0, sqv: 0, hp: type === 'boss' ? rules.boss.hp : type === 'big' ? 3 : c0.ice || type === 'ninja' ? 2 : 1, chill: 0, heal: rand(3, 5), act: 'idle', actT: rand(1, 4), trick: rand(2, 6), hide: 0, atk: 3.5, tele: 0, stun: 0, next: rand(.4, 2.5), blink: rand(1, 4), dead: 0, safe: forced === 'mini' ? .45 : 0, t: rand(0, 9) });
  if (forced === 'mini') { c.vy = rand(5, 8); c.vx = rand(-2.5, 2.5); c.vz = rand(-2.5, 2.5); }
  if (type === 'spike') {
    const warn = new THREE.Mesh(new THREE.RingGeometry(.95, 1.18, 32), new THREE.MeshBasicMaterial({ color: '#E8203F', transparent: true, opacity: .75, side: THREE.DoubleSide, depthWrite: false }));
    warn.rotation.x = -Math.PI / 2; warn.position.set(x, .04, z); scene.add(warn); c.warn = warn;
    c.life = rand(4.5, 6.5);
  }
  c.g.scale.setScalar(r);
  critters.push(c);
}
function removeCritter(c) {
  scene.remove(c.g, c.shadow); if (c.warn) { scene.remove(c.warn); c.warn.geometry.dispose(); c.warn.material.dispose(); }
  c.mat.dispose(); c.shadow.material.dispose();
  c.g.traverse(o => { if (o.geometry && o.geometry !== bodyGeo && o.geometry !== ball && o.geometry !== arc && o.geometry !== lidGeo) o.geometry.dispose(); });
  critters.splice(critters.indexOf(c), 1);
}
const wanted = () => rules.count || clamp(slots.length ? Math.round(slots.length * .62) : Math.round(AW * AD / 8.5), 6, Math.max(6, slots.length - 2));

function bossMove(c, dt) {
  const sfx = mode === 'play' && !paused;
  c.stun -= dt;
  if (c.stun > 0) { c.next = .5; return; }
  if (c.tele > 0) {
    c.tele -= dt; c.next = 1; c.sq = Math.sin(c.t * 40) * .1 - .12;
    if (c.tele <= 0) { c.vy = 11; c.slam = true; c.vx = rand(-2, 2); c.vz = rand(-2, 2); }
  } else if ((c.atk -= dt) < 0 && c.y <= 0) {
    c.atk = rand(4, 6) / rules.speed; c.tele = 1.3; ring(V(c.x, 0, c.z), '#E8203F', 6, 1.2);
    if (sfx) { say(V(c.x, 4.5, c.z), 'hit it now!'); play('bonk', .5, .8); }
  }
  if (c.slam && c.y <= 0 && c.vy <= 0) {
    c.slam = false; if (sfx) { shake = .7; play('boom', .8, .8); play('sub', .9, .8); } ring(V(c.x, 0, c.z), '#E8203F', AW, .7);
    for (const o of critters) if (o !== c) { o.vy = rand(5, 9); o.sqv -= 5; }
    for (let i = 0; i < 2; i++) if (critters.length < 8) spawn();
  }
}
/* the red spiky one mocks you, taking turns: tongue and waving hands, a raspberry in your face,
   a butt wiggle with a look back, and pulling its eyelid down. No speech bubbles: they cover the tray. */
function tease(c) {
  const t = c.t, turn = Math.floor(t / 1.8), p = t % 1.8, on = p < 1.5;
  /* a random one each time, never the same twice in a row */
  if (turn !== c.turn) { c.turn = turn; c.tease = ((c.tease ?? Math.random() * 4 | 0) + 1 + (Math.random() * 3 | 0)) % 4; }
  const act = c.tease;
  const tongue = c.g.userData.tongue, [L, R] = c.arms;
  const wink = i => { c.eyes[i].visible = false; c.lids[i].visible = true; };
  const out = (x, y, z) => { tongue.visible = true; c.mouthO.visible = false; tongue.scale.set(x, y, z); };
  c.arms.forEach((a, i) => { a.position.set((i ? 1 : -1) * .96, -.05, .25); a.scale.setScalar(1); });
  tongue.visible = false; tongue.rotation.z = 0;
  if (!on) return;
  if (act === 0) { /* bleh: wink, hands flapping by its head */
    out(1.5, 1.5 + Math.sin(t * 13) * .25, 1.4); tongue.rotation.z = Math.sin(t * 16) * .35; wink(1);
    c.arms.forEach((a, i) => { const s = i ? 1 : -1; a.position.set(s * 1.12, .5, .35); a.scale.setScalar(1.6); a.rotation.z = s * (1.9 + Math.sin(t * 22) * .7); });
    c.g.rotation.z += Math.sin(t * 11) * .26; c.g.rotation.y = Math.sin(t * 5.5) * .4; c.g.position.y = c.y + Math.abs(Math.sin(t * 11)) * .22;
  } else if (act === 1) { /* raspberry: leans in, buzzing tongue, spit */
    out(1.7, 1.5 + Math.sin(t * 70) * .2, 1.5); tongue.rotation.z = Math.sin(t * 55) * .22; wink(0); wink(1);
    c.g.position.z = c.z + .45; c.g.rotation.x = .2; c.g.rotation.y = Math.sin(t * 9) * .3; c.body.scale.x *= 1.1 + Math.sin(t * 60) * .02;
    if (!paused && Math.random() < .5) drops.add(V(c.x + rand(-.3, .3), .75 * c.r, c.z + 1.5 * c.r), V(rand(-3, 3), rand(.5, 3), rand(1, 4)), .07, '#BFE9FF', .5);
  } else if (act === 2) { /* butt wiggle, then looks back */
    if (p < .95) {
      c.g.rotation.set(-.3, Math.PI + Math.sin(t * 15) * .45, Math.sin(t * 15) * .22); c.g.position.y = c.y + Math.abs(Math.sin(t * 15)) * .2;
      c.arms.forEach((a, i) => { a.position.set((i ? 1 : -1) * .9, -.35 + Math.abs(Math.sin(t * 15 + i * 1.57)) * .2, -.6); a.scale.setScalar(1.5); });
    } else { c.g.rotation.y = .75; out(1.5, 1.6, 1.4); tongue.rotation.z = Math.sin(t * 16) * .3; wink(1); }
  } else { /* pulls its eyelid down */
    out(1.6, 1.9, 1.4); tongue.rotation.z = Math.sin(t * 6) * .15; wink(1); c.eyes[0].scale.set(1.5, 1.75, 1.3);
    R.rotation.z = 2.4 + Math.sin(t * 18) * .5; R.scale.setScalar(1.5);
    L.position.set(-.42, -.3, 1.2); L.scale.setScalar(1.4 + Math.sin(t * 8) * .1); L.rotation.z = -.3;
    c.g.position.z = c.z + .5; c.g.rotation.z = .2 + Math.sin(t * 6) * .1;
  }
}
function live(c, dt) {
  const mortal = c.type !== 'boss';
  if ((c.actT -= dt) < 0) { c.act = c.act === 'idle' ? pick(['wave', 'dance', 'sleep', 'spin']) : 'idle'; c.actT = c.act === 'idle' ? rand(1.5, 4) : rand(1.2, 2.6); if (!mortal && c.act === 'sleep') c.act = 'dance'; }
  if (c.hide > 0) c.hide -= dt;
  if ((c.trick -= dt) < 0 && mortal && c.y <= 0) {
    c.trick = rand(3, 7) / rules.speed;
    if (world === 'forest') { c.hide = 1.3; for (let i = 0; i < 10; i++) chunks.add(V(c.x, .15, c.z), V(rand(-3, 3), rand(2, 5), rand(-3, 3)), rand(.07, .14), '#6B4A33', .7); }
    if (world === 'haunted') { c.hide = 1.4; glow(V(c.x, 1, c.z), '#A8F5E0', 3); }
    if (world === 'lava') { const a = rand(0, 6.28); c.vx = Math.cos(a) * 9; c.vz = Math.sin(a) * 9; c.sqv += 4; }
    if (world === 'school') { c.vy = rand(10, 12); c.sqv += 5; }
  }
  if (world === 'lava' && Math.random() < dt * .8) drops.add(V(c.x + c.r * .7, c.r * 1.7, c.z), V(rand(.5, 1.5), rand(1, 2), 0), .06, '#9FE0FF', .6);
  if (c.act === 'sleep' && Math.random() < dt * 2.2) stars.add(V(c.x + .3, c.r * 2, c.z), V(rand(.2, .6), 7, 0), .09, '#BFD8FF', 1);
  const t = c.t, dance = c.act === 'dance', wave = c.act === 'wave', fly = c.y > 0;
  c.arms.forEach((a, i) => {
    const side = i ? 1 : -1;
    a.rotation.z = side * (fly ? 2.2 : wave && i ? 2.3 + Math.sin(t * 14) * .5 : dance ? 1.4 + Math.sin(t * 9 + i * 3.14) * .9 : Math.sin(t * 3 + i * 3) * .15);
  });
  c.feet?.forEach((f, i) => {
    const s = i ? 1 : -1;
    f.rotation.x = fly ? Math.sin(t * 18 + s * 1.4) * .45 : dance ? Math.sin(t * 10 + i * 3.14) * .28 : 0;
  });
  if (dance) { c.g.rotation.z += Math.sin(t * 9) * .22; c.sqv += Math.sin(t * 18) * 3 * dt; }
  if (c.act === 'spin') c.g.rotation.y = (t * 7) % 6.283;
  if (c.act === 'sleep') { c.next = Math.max(c.next, .5); c.body.scale.y *= .9 + Math.sin(t * 2.5) * .05; for (let i = 0; i < 2; i++) { c.eyes[i].visible = false; c.lids[i].visible = true; } }
  if (c.type === 'spike') tease(c);
  if (world === 'forest') c.g.position.y = c.y - (c.hide > 0 ? Math.min(1, c.hide * 4, (1.3 - c.hide) * 4) * c.r * 1.9 : 0);
  if (world === 'haunted') {
    const ghost = c.hide > 0;
    if (ghost !== c.ghost) { c.ghost = ghost; c.g.traverse(o => { if (o.material) { if (o.material.userData.o === undefined) { o.material = o.material.clone(); o.material.userData.o = o.material.opacity; if (o.parent && o.material.color) c.mat2 = 1; } o.material.transparent = ghost || o.material.userData.o < 1; o.material.opacity = ghost ? .14 : o.material.userData.o; o.material.needsUpdate = true; } }); }
    if (ghost) c.g.position.y = c.y + .5;
  }
}
function stepCritter(c, dt) {
  c.t += dt; c.safe -= dt;
  if (c.chill > 0) {                                  // frozen by a weapon or booster
    c.chill -= dt; c.mat.emissive.set('#8FDcFF'); c.mat.emissiveIntensity = .7; c.hide = 0;
    if (c.y > 0 || c.vy > 0) { c.vy -= 24 * dt; c.y = Math.max(0, c.y + c.vy * dt); }
    c.g.position.set(c.x, c.y, c.z); c.shadow.position.set(c.x, .02, c.z); c.shadow.scale.setScalar(c.r * 3.2);
    if (c.chill <= 0) { c.mat.emissive.set(c.color); c.mat.emissiveIntensity = .12; }
    return;
  }
  if (c.type === 'runner') {
    c.dodgeT = (c.dodgeT || 0) - dt;
    if (aim && c.y <= 0 && c.dodgeT <= 0 && Math.hypot(c.x - aim.x, c.z - aim.z) < 1.35) {
      const open = freeSlots(c);
      if (open.length) {
        c.slot = pick(open); c.homeX = slots[c.slot].x; c.homeZ = slots[c.slot].z;
        c.vy = 4.2; c.sqv += 3.5; c.dodgeT = rand(1.4, 2.2);
      }
    }
    if (Math.random() < dt * 8) drops.add(V(c.x, .3, c.z), V(-c.vx * .2, 1, -c.vz * .2), .05, '#ffffff', .4);
  }
  if (c.type === 'healer' && (c.heal -= dt) < 0) {
    c.heal = 4.5;
    const o = critters.find(o => o !== c && !o.dead && !o.ice && (o.type === 'normal' || o.type === 'mini'));
    if (o) {
      o.hp = 2; o.ice = part(o.skin, new THREE.IcosahedronGeometry(1.4, 1), new THREE.MeshPhysicalMaterial({ color: '#7DF0A8', transparent: true, opacity: .4, roughness: .05, depthWrite: false }), 0, .05, 0);
      for (let i = 0; i < 10; i++) hearts.add(V(c.x + (o.x - c.x) * i / 10, 1.4, c.z + (o.z - c.z) * i / 10), V(0, 1.5, 0), .14, '#3FD67A', .7);
      if (mode === 'play' && !paused) { play('bubble', 1.4, .8); say(V(o.x, 2.6, o.z), 'shielded'); }
    }
  }
  if (c.type === 'boss') bossMove(c, dt);
  const flying = c.y > 0 || c.vy > 0;
  if (flying) {
    c.vy -= 24 * dt; c.y += c.vy * dt;
    if (c.y <= 0) {
      const v = -c.vy; c.y = 0; c.vy = 0; c.sqv -= Math.min(7, v * .45);
      if (v > 9) { ring(V(c.x, 0, c.z), '#ffffff', c.r * 2, .35); if (mode === 'play' && !paused) play('thud', rand(1.5, 1.9), .25); }
    }
  } else {
    const grip = world === 'snow' ? .8 : .15; c.vx *= Math.pow(grip, dt); c.vz *= Math.pow(grip, dt);
    if ((c.next -= dt) < 0) {                       // lively in-slot hop (bosses still roam)
      c.next = rand(.9, 2.6) / rules.speed; c.vy = rand(3.2, 5.2); c.sqv += 3.5;
      if (c.type === 'boss') { const a = rand(0, 6.28), s = rand(.8, 2.4) * rules.speed; c.vx = Math.cos(a) * s; c.vz = Math.sin(a) * s; }
      else if (c.type !== 'spike' && slots.length && Math.random() < (world === 'lava' ? .65 : .28)) {
        const open = freeSlots(c);
        if (open.length) { c.slot = pick(open); c.homeX = slots[c.slot].x; c.homeZ = slots[c.slot].z; }
      }
    }
  }
  if (c.type !== 'boss' && c.slot >= 0) {
    // crisp slot anchor so critters always settle cleanly onto their pad
    const dx = c.homeX - c.x, dz = c.homeZ - c.z;
    c.x += dx * Math.min(1, dt * 8);
    c.z += dz * Math.min(1, dt * 8);
  } else {
    c.x += c.vx * dt; c.z += c.vz * dt;
  }
  const mx = AW / 2 - c.r, mz = AD / 2 - c.r;
  if (Math.abs(c.x) > mx) { c.x = clamp(c.x, -mx, mx); c.vx *= -1; }
  if (Math.abs(c.z) > mz) { c.z = clamp(c.z, -mz, mz); c.vz *= -1; }
  if (c.warn) { c.warn.position.set(c.x, .04, c.z); c.warn.scale.setScalar(c.r * (1 + Math.sin(c.t * 8) * .06)); }
  if (c.type === 'spike' && c.life !== undefined) {
    c.life -= dt;
    if (c.life < .5) {
      const k = Math.max(.01, c.life / .5);
      c.g.scale.setScalar(c.r * k);
      if (c.warn) c.warn.material.opacity = .75 * k;
    }
    if (c.life <= 0) {
      if (mode === 'play' && !paused) ring(V(c.x, 0, c.z), '#E8203F', c.r * 1.8, .3);
      removeCritter(c); return;
    }
  }
  // jelly spring
  c.sqv += (-260 * c.sq - 9 * c.sqv) * dt; c.sq += c.sqv * dt; c.sq = clamp(c.sq, -.6, .6);
  const breathe = Math.sin(c.t * 4) * .025;
  const sy = 1 + c.sq + breathe + (flying ? clamp(c.vy * .018, -.1, .16) : 0);
  c.body.scale.set(1 / Math.sqrt(sy), sy, 1 / Math.sqrt(sy));
  c.wob.uT.value += dt; c.wob.uA.value = Math.min(.09, Math.abs(c.sqv) * .014 + .008);
  c.g.position.set(c.x, c.y, c.z);
  c.g.rotation.z = clamp(-c.vx * .07, -.3, .3); c.g.rotation.x = clamp(c.vz * .07, -.3, .3);
  c.g.rotation.y = Math.sin(c.t * .9) * .22;
  const blink = (c.blink -= dt) < 0; if (c.blink < -.12) c.blink = rand(1.5, 4.5);
  const scared = aim && Math.hypot(c.x - aim.x, c.z - aim.z) < 2.4;
  const dizzy = c.type === 'big' && c.hp < 3 && c.safe > -.6;
  for (let i = 0; i < 2; i++) {
    c.eyes[i].visible = !dizzy; c.lids[i].visible = dizzy;
    c.eyes[i].scale.set(scared ? 1.3 : 1, blink ? .1 : scared ? 1.3 : 1, 1);
  }
  c.mouthO.visible = scared || flying && c.vy < -6;
  live(c, dt);
  c.shadow.position.set(c.x, .02, c.z);
  c.shadow.scale.setScalar(c.r * 3.2 * (1 / (1 + c.y * .2)));
  if (c.type === 'bomb') {
    c.g.userData.spark.scale.setScalar(.1 + Math.random() * .1);
    if (Math.random() < dt * 14) stars.add(c.g.userData.spark.getWorldPosition(V()), V(rand(-1, 1), rand(1, 3), rand(-1, 1)), .06, '#FFB300', .35);
  }
  if (c.type === 'gold' && Math.random() < dt * 9) stars.add(V(c.x + rand(-1, 1) * c.r, c.y + rand(.3, 1.8) * c.r, c.z + rand(-1, 1) * c.r), V(0, 1, 0), .1, '#FFD84A', .5);
}

/* ---------- game feel ---------- */
let shake = 0, hitstop = 0, slow = 0, punch = 0;
let count = 0, stress = 100, combo = 0, lastHit = 0, mega = 0;
const flashEl = $('flash');
const flash = o => flashEl.animate([{ opacity: o }, { opacity: 0 }], { duration: 220 });
function screen(v) { const p = v.clone().project(camera); return { x: (p.x + 1) / 2 * innerWidth, y: (1 - p.y) / 2 * innerHeight }; }
function say(pos, text, big) {
  const el = document.createElement('div'); el.className = 'pop' + (big ? ' big' : ''); el.textContent = text;
  document.body.append(el);
  const p = pos.clone().project(camera), w = el.offsetWidth;
  const x = clamp((p.x + 1) / 2 * innerWidth, w / 2 + 16, innerWidth - w / 2 - 16) - w / 2;
  const y = clamp((1 - p.y) / 2 * innerHeight, 160, innerHeight - 240);
  const at = (dy, s) => `translate(${x}px,${y + dy}px) scale(${s})`;
  el.animate([{ transform: at(0, .3), opacity: 0 }, { transform: at(-24, 1.25), opacity: 1, offset: .18 }, { transform: at(-32, 1), opacity: 1, offset: .7 }, { transform: at(-72, 1), opacity: 0 }],
    { duration: big ? 1300 : 800, easing: 'ease-out' }).onfinish = () => el.remove();
}
function hud() {
  $('n').textContent = count;
  hooks.hud();
  if (rules.zen) {
  $('fill').style.width = stress + '%';
  $('fill').style.background = stress > 33 ? '#B52F55' : '#1F6F60';
  $('pct').textContent = Math.round(stress) + '%';
  $('mood').textContent = 'stress level: ' + (stress > 75 ? 'very high' : stress > 50 ? 'high' : stress > 25 ? 'melting' : stress > 0 ? 'almost zen' : 'totally calm');
  }
  const b = $('mega'); b.style.setProperty('--p', mega);
  b.classList.toggle('ready', mega >= 100);
  b.querySelector('span').textContent = mega >= 100 ? 'SMASH!' : Math.round(mega) + '%';
}

function burst(c, power = 1) {
  if (c.dead) return;
  c.dead = .07;                                    // one squashed frame before it pops
  c.body.scale.set(1.75, .28, 1.75); c.shadow.scale.setScalar(c.r * 5);
  for (let i = 0; i < 2; i++) { c.eyes[i].visible = false; c.lids[i].visible = true; }
  c.mouthO.visible = true; c.power = power;
  hitstop = Math.max(hitstop, .045);
  play('thud', rand(.9, 1.2), .9);
}
function explode(c) {
  const p = V(c.x, c.r * .7, c.z), r = c.r, gold = c.type === 'gold', big = c.type === 'big' || c.type === 'boss', bomb = c.type === 'bomb', pw = c.power || 1;
  const col = c.color;
  if (c.type === 'spike' && !c.silent) {
    for (let i = 0; i < 40; i++) { const a = rand(0, 6.283); drops.add(p, V(Math.cos(a) * rand(2, 8), rand(2, 9), Math.sin(a) * rand(2, 8)), rand(.06, .13), '#3A2233', 3); }
    splat(c.x, c.z, r, '#3A2233'); ring(p, '#E8203F', 5); shake = .5; flash(.4); play('boom', 1.5, .7); play('bonk', .5, 1);
    combo = 0; say(V(c.x, 2.5, c.z), 'ouch! grumpy', true); navigator.vibrate?.([40, 30, 60]); hooks.grump(); return;
  }
  splat(c.x, c.z, r * (big ? 1.5 : 1.05), col);
  const out = (s0, s1, u0, u1) => { const a = rand(0, 6.283), s = rand(s0, s1) * pw; return V(Math.cos(a) * s, rand(u0, u1), Math.sin(a) * s); };
  for (let i = 0; i < (big ? 130 : 65); i++) drops.add(p, out(1.5, 9, 2, 11), rand(.05, .15) * (big ? 1.3 : 1), Math.random() < .12 ? '#ffffff' : col, 3);
  for (let i = 0; i < (big ? 22 : 11); i++) chunks.add(p, out(2, 7, 3, 10), rand(.14, .34) * r, col, rand(1.1, 2));
  if (load.fx === 'classic') for (let i = 0; i < 9; i++) stars.add(p, out(2, 6, 3, 9), rand(.12, .26), pick(['#FFD84A', '#ffffff', '#FFB300']), rand(.7, 1.2));
  if (load.fx !== 'classic') extraFx(p, out, big);
  else for (let i = 0; i < 6; i++) hearts.add(p, out(.5, 3, 3, 8), rand(.16, .32), pick(['#FF4F81', '#FF8FB1']), rand(.9, 1.5));
  for (let i = 0; i < (gold || big ? 120 : 14); i++) confetti.add(p, out(1, 8, 5, 13), rand(.07, .13), gold ? pick(['#FFD84A', '#FFC21A', '#fff1b8']) : pick(COLORS), rand(1.4, 2.6));
  ring(p, col, r * 4.2); ring(p, '#ffffff', r * 2.8, .3); glow(p, '#ffffff', r * 5);
  shake = Math.max(shake, big || bomb ? .55 : .2); punch = Math.max(punch, big || bomb || gold ? .07 : .02);
  play(pick(['slime1', 'slime2', 'slime3']), rand(.85, 1.25), 1);
  play('punch', rand(1.1, 1.4), .5);
  play('bubble', rand(.8, 1.3), .7);
  if (big || bomb) play('splash', rand(.85, 1), 1);

  const now = performance.now(); combo = now - lastHit < 1100 + (load.longer || 0) * 200 ? combo + 1 : 1; lastHit = now;
  play('pop_es', 1 + Math.min(combo, 14) * .06, .65);
  count += gold ? 5 : 1;
  hooks.pop({ type: c.type === 'spike' ? 'normal' : c.type, combo, pos: screen(V(c.x, c.r, c.z)) });
  if (combo > 2) say(V(c.x, 2.4, c.z), `combo x${combo}`, combo % 5 === 0);
  else say(V(c.x, 1.8, c.z), pick(['squish!', 'splat!', 'plop!', 'boop!', 'sploosh!']));
  if (combo % 10 === 0) { play('up', 1, .8); rain(90); }
  navigator.vibrate?.(big || bomb ? 45 : 15);

  if (gold) { say(V(c.x, 3, c.z), 'golden! +5', true); play('win', 1.2, .8); slow = .5; mega = Math.min(100, mega + 25); }
  if (big) { say(V(c.x, 3, c.z), 'KA-SPLOOSH!', true); play('bomb_es', .8, 1); play('splash', .95, .75); slow = .45; flash(.55);
    if (c.type === 'big') for (let i = 0; i < 4; i++) spawn('mini', c.x, c.z, .45); }
  if (c.type === 'splitter' && !c.wiped) { say(V(c.x, 3, c.z), 'split!'); for (let i = 0; i < 2; i++) spawn('mini', c.x, c.z, .48); }
  if (bomb) {
    play('bomb_es', rand(.96, 1.08), 1); play('pop_es', .85, .6); flash(.7); say(V(c.x, 3, c.z), 'boom!', true); slow = .55;
    ring(p, '#FFB300', 8, .6);
    for (const o of [...critters]) if (o !== c && !o.dead) {
      const d = Math.hypot(o.x - c.x, o.z - c.z);
      if (d < 3.6) later(.09 + d * .07, () => damage(o, 3));
      else { o.vy = 6; o.vx = (o.x - c.x) / d * 3; o.vz = (o.z - c.z) / d * 3; }
    }
  }
  const before = stress; if (rules.zen) stress = Math.max(0, stress - (gold ? 6 : 2)); mega = Math.min(100, mega + (rules.zen ? 5 : 2.5) + load.charge * .6);
  if (before > 0 && stress === 0) { play('win', 1, 1); rain(350); say(V(0, 3, 0), 'ahh... so calm', true); }
  hud();
}
function extraFx(p, out, big) {
  const n = big ? 2 : 1;
  if (load.fx === 'party') for (let i = 0; i < 60 * n; i++) confetti.add(p, out(2, 9, 5, 14), rand(.08, .15), pick(COLORS), rand(1.6, 2.8));
  if (load.fx === 'love') for (let i = 0; i < 26 * n; i++) hearts.add(p, out(.5, 5, 2, 9), rand(.18, .42), pick(['#FF4F81', '#FF8FB1', '#E8366B']), rand(1, 1.8));
  if (load.fx === 'bubble') for (let i = 0; i < 28 * n; i++) bubbles.add(p, out(.5, 4, 1, 6), rand(.1, .34), pick(['#BFE9FF', '#E4D4FF', '#C9FFEA']), rand(1.2, 2.4));
  if (load.fx === 'galaxy') { for (let i = 0; i < 34 * n; i++) stars.add(p, out(2, 9, 3, 12), rand(.14, .34), pick(['#FFD84A', '#A98BFF', '#6FC3FF', '#FF7FA6']), rand(.9, 1.7)); ring(p, '#A98BFF', 7, .7); }
}
function damage(c, n = 1) {
  if (c.dead || c.safe > 0 || c.hide > 0 || !critters.includes(c)) return;
  if (c.type === 'boss') return hurtBoss(c, n);
  if (c.ice && n < 9) {
    c.ice.parent.remove(c.ice); c.ice.traverse(o => o.geometry?.dispose()); c.ice = null;
    for (let i = 0; i < 26; i++) { const a = rand(0, 6.28); chunks.add(V(c.x, 1, c.z), V(Math.cos(a) * rand(2, 7), rand(3, 9), Math.sin(a) * rand(2, 7)), rand(.08, .2), c.type === 'helmet' ? pick(['#8D93A8', '#FFD166']) : pick(['#CDEEFF', '#FFFFFF']), 1.4); }
    play('pan', 1.5, .8); n = 1;
  }
  c.hp -= n; c.act = 'idle';
  if (c.hp <= 0) return burst(c);
  if (c.type === 'ninja') {
    glow(V(c.x, 1, c.z), '#ffffff', 4); for (let i = 0; i < 14; i++) bubbles.add(V(c.x, .8, c.z), V(rand(-3, 3), rand(0, 3), rand(-3, 3)), rand(.2, .4), '#6B6488', .9);
    c.x = rand(-AW / 2 + 1, AW / 2 - 1); c.z = rand(-AD / 2 + 1, AD / 2 - 1); c.safe = .35; play('up', 1.8, .7); say(V(c.x, 2.4, c.z), 'poof!'); return;
  }
  c.safe = .18; c.sq = -.55; c.sqv = -2; hitstop = .06; shake = .22;
  for (let i = 0; i < 24; i++) { const a = rand(0, 6.28); drops.add(V(c.x, 1, c.z), V(Math.cos(a) * rand(2, 6), rand(2, 7), Math.sin(a) * rand(2, 6)), rand(.05, .11), c.color, 3); }
  for (let i = 0; i < 5; i++) stars.add(V(c.x, 2.2, c.z), V(rand(-3, 3), rand(2, 5), rand(-3, 3)), .18, '#FFD84A', .8);
  splat(c.x, c.z, c.r * .6, c.color);
  play(pick(['slime2', 'slime3']), .8, .9); play('bonk', .9, .5);
  say(V(c.x, 2.8, c.z), c.type === 'helmet' ? 'helmet off!' : c.type !== 'big' ? 'cracked!' : c.hp === 2 ? 'again!' : 'one more!');
}
function hurtBoss(c, n) {
  if (c.tele > 0) { c.tele = 0; c.stun = 1.8; n *= 3; say(V(c.x, 4.5, c.z), 'interrupted! x3', true); play('up', 1.4, .8); slow = .35; }
  else if (c.stun > 0) n *= 2;
  c.hp -= n; c.safe = .14; c.sq = -.4; c.sqv = -3; hitstop = .05; shake = Math.max(shake, .3);
  const p = V(c.x, 2.4, c.z);
  for (let i = 0; i < 30; i++) { const a = rand(0, 6.283); drops.add(p, V(Math.cos(a) * rand(3, 9), rand(3, 10), Math.sin(a) * rand(3, 9)), rand(.07, .16), c.color, 3); }
  for (let i = 0; i < 6; i++) stars.add(p, V(rand(-5, 5), rand(3, 8), rand(-3, 5)), rand(.15, .3), '#FFD84A', .9);
  splat(c.x + rand(-2, 2), c.z + rand(-2, 2), .7, c.color); glow(p, '#ffffff', 4);
  play(pick(['slime2', 'slime3']), rand(.7, .9), 1); play('punch', .8, .7); say(V(c.x + rand(-1, 1), 3.6, c.z), `-${n}`);
  hooks.boss(Math.max(0, c.hp) / rules.boss.hp);
  if (c.hp <= 0) {
    c.dead = 1.1; slow = 1.6; flash(.8); play('sub', .7, 1);
    for (let i = 0; i < 9; i++) later(i * .11, () => {
      const q = V(c.x + rand(-2, 2), rand(.5, 3), c.z + rand(-2, 2)), col = pick(COLORS);
      for (let k = 0; k < 40; k++) { const a = rand(0, 6.283); drops.add(q, V(Math.cos(a) * rand(2, 10), rand(3, 12), Math.sin(a) * rand(2, 10)), rand(.06, .18), col, 3); }
      splat(q.x, q.z, rand(1, 1.8), col); ring(q, col, 5); glow(q, col, 6); shake = .6; play(pick(['slime1', 'slime2', 'boom']), rand(.8, 1.2), .8);
    });
    rain(400); hooks.bossDown();
  }
}
function rain(n) { for (let i = 0; i < n; i++) confetti.add(V(rand(-AW / 2, AW / 2), rand(5, 11), rand(-AD / 2, AD / 2)), V(rand(-1, 1), rand(-1, 2), rand(-1, 1)), rand(.09, .15), pick(COLORS), rand(2, 4)); }

const timers = [];
const later = (t, fn) => timers.push({ t, fn });

/* ---------- tools ---------- */
const std = (color, extra) => new THREE.MeshPhysicalMaterial({ color, roughness: .25, clearcoat: 1, ...extra });
const cyl = (rt, rb, h) => new THREE.CylinderGeometry(rt, rb, h, 32);
const TOOLS = {
  mallet: { radius: .55, dur: .11, sound: () => { play('thud_es', rand(.95, 1.15), .9); play('pop_es', rand(.9, 1.1), .4); }, build() {
    const g = new THREE.Group(), h = new THREE.Group(); g.add(h);
    const head = part(h, cyl(.68, .68, 1.25), std('#E0476F'), 0, .66, 0); head.name = 'head';
    for (const y of [1.3, .1]) part(h, cyl(.72, .72, .2), std('#FFD166'), 0, y, 0);
    const stick = part(h, cyl(.15, .18, 2.6), std('#FFD166'), 1.75, .68, 0); stick.rotation.z = -Math.PI / 2;
    return g;
  }, pose(m, k) { m.rotation.z = -1.5 * (1 - k * k * k); m.position.y = 1.1 * (1 - k); }, pivot: 2.6 },
  pan: { radius: 1.45, dur: .14, sound: () => { play('pan_es', rand(.95, 1.1), .95); play('thud_es', 1.1, .5); }, build() {
    const g = new THREE.Group(), h = new THREE.Group(); g.add(h);
    const iron = std('#4A3852', { metalness: .55 });
    part(h, cyl(1.45, 1.3, .3), iron, 0, .18, 0);
    const rim = part(h, new THREE.TorusGeometry(1.43, .1, 12, 48), iron, 0, .34, 0); rim.rotation.x = Math.PI / 2;
    const stick = part(h, new THREE.CapsuleGeometry(.19, 1.7, 8, 16), std('#FF7FA6'), 2.5, .26, 0); stick.rotation.z = Math.PI / 2;
    return g;
  }, pose(m, k) { m.rotation.z = -1.3 * (1 - k * k); m.position.y = .9 * (1 - k); }, pivot: 2.6 },
  anvil: { radius: 1.1, dur: .26, cool: .5, sound: () => { play('anvil_es', rand(.95, 1.05), 1); play('thud_es', .8, .85); }, build() {
    const g = new THREE.Group(), h = new THREE.Group(); g.add(h);
    const iron = std('#6F6385', { metalness: .7, roughness: .3 });
    const box = (w, hh, d, y, x = 0) => part(h, new THREE.BoxGeometry(w, hh, d), iron, x, y, 0);
    box(1.7, .4, 1.3, .2); box(.9, .55, .8, .66); box(1.9, .55, 1.15, 1.2, .1);
    const horn = part(h, new THREE.ConeGeometry(.29, 1, 24), iron, -1.33, 1.22, 0); horn.rotation.z = Math.PI / 2;
    return g;
  }, pose(m, k) { m.rotation.z = 0; m.position.y = 11 * (1 - k * k); }, pivot: 0 },
  glove: { radius: .9, dur: .09, sound: () => { play('punch_es', rand(.95, 1.12), 1); play('thud_es', 1.15, .6); }, build() {
    const g = new THREE.Group(), h = new THREE.Group(); g.add(h);
    const red = std('#E8364F');
    part(h, ball, red, -.1, .8, 0, .95, .8, .85); part(h, ball, red, .15, .75, .72, .42);
    part(h, cyl(.55, .6, .55), std('#FFFFFF'), 1.0, .8, 0).rotation.z = Math.PI / 2;
    part(h, cyl(.63, .63, .18), std('#FFD166'), 1.3, .8, 0).rotation.z = Math.PI / 2;
    return g;
  }, pose(m, k) { m.rotation.z = -.5 * (1 - k); m.position.x += 0; m.position.y = 4.5 * (1 - k * k); }, pivot: 1.4 },
  donut: { radius: 1.55, dur: .3, cool: .55, sound: () => { play('donut_es', rand(.96, 1.08), 1); play('pop_es', 1.15, .75); later(.06, () => play('coin', 1.3, .45)); }, build() {
    const g = new THREE.Group(), h = new THREE.Group(); g.add(h);
    const flat = (geo, mat, y) => { const m = part(h, geo, mat, 0, y, 0); m.rotation.x = Math.PI / 2; return m; };
    flat(new THREE.TorusGeometry(1.15, .62, 24, 48), std('#E7A35A'), .62);
    flat(new THREE.TorusGeometry(1.15, .57, 24, 48), std('#FF7FA6'), .8);
    for (let i = 0; i < 60; i++) { const a = rand(0, 6.283), r = rand(.8, 1.5); const sp = part(h, cyl(.04, .04, .22), std(pick(['#FFFFFF', '#FFD166', '#5FD6B0', '#6FC3FF'])), Math.cos(a) * r, .8 + Math.sqrt(Math.max(0, .34 - (r - 1.15) ** 2)) + .02, Math.sin(a) * r); sp.rotation.set(Math.PI / 2, 0, rand(0, 3)); }
    return g;
  }, pose(m, k) { m.rotation.z = 0; m.rotation.y = k * 7; m.position.y = 10 * (1 - k * k); }, pivot: 0 },
};
function hammer(headColor, bandColor, deco) {
  const g = new THREE.Group(), h = new THREE.Group(); g.add(h);
  part(h, cyl(.68, .68, 1.25), std(headColor, headColor === '#FFC21A' ? { metalness: .8 } : {}), 0, .66, 0);
  for (const y of [1.3, .1]) part(h, cyl(.73, .73, .2), std(bandColor), 0, y, 0);
  part(h, cyl(.15, .18, 2.6), std(bandColor), 1.75, .68, 0).rotation.z = -Math.PI / 2;
  deco(h); return g;
}
const swingPose = TOOLS.mallet.pose;
Object.assign(TOOLS, {
  frost: { radius: .8, dur: .12, power: 'freeze', sound: () => { play('thud', 1.1, .8); play('pan', 2, .7); }, pose: swingPose, pivot: 2.6,
    build: () => hammer('#9FDCFF', '#FFFFFF', h => { for (const [x, z] of [[0, .7], [-.7, 0], [0, -.7]]) part(h, new THREE.ConeGeometry(.2, .6, 6), std('#E8F8FF', { roughness: .05 }), x, .7, z).rotation.set(z * 2.2, 0, -x * 2.2); }) },
  thunder: { radius: .7, dur: .1, power: 'chain', sound: () => { play('thud', 1.2, .8); play('up', 2, .8); }, pose: swingPose, pivot: 2.6,
    build: () => hammer('#7A5CF0', '#FFD84A', h => { const b = part(h, shape(starPath), std('#FFD84A', { emissive: '#FFB300', emissiveIntensity: .6 }), 0, .66, .75, .42); b.rotation.z = .3; }) },
  golden: { radius: .7, dur: .1, sound: () => { play('thud', 1, .9); play('clink', 1.2, .7); }, pose: swingPose, pivot: 2.6,
    build: () => hammer('#FFC21A', '#FFF1B8', h => part(h, ball, std('#E8366B'), 0, .66, .7, .2)) },
});
/* stage weapons need time to recover, so every swing counts */
const COOL = { mallet: .3, pan: .75, glove: .42, anvil: 1.3, donut: 1.7, frost: .55, thunder: .6, golden: .32 };
const cooldown = () => rules.zen ? TOOLS[tool].cool || .09 : COOL[tool] * (1 - (load.speedy || 0) * .07);
function bolt(a, b) {
  const pts = [V(a.x, 1, a.z)];
  for (let i = 1; i < 6; i++) pts.push(V(a.x + (b.x - a.x) * i / 6 + rand(-.3, .3), 1 + rand(-.3, .8), a.z + (b.z - a.z) * i / 6 + rand(-.3, .3)));
  pts.push(V(b.x, 1, b.z));
  const m = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0), 24, .09, 6), new THREE.MeshBasicMaterial({ color: '#FFE94A', transparent: true }));
  scene.add(m);
  fx.push({ t: 0, dur: .3, run: k => m.material.opacity = 1 - k, end: () => { scene.remove(m); m.geometry.dispose(); m.material.dispose(); } });
}
const open4 = () => critters.filter(c => !c.dead && !(c.hide > 0) && c.type !== 'spike');
function zap(from, n) {
  const list = open4().filter(c => Math.hypot(c.x - from.x, c.z - from.z) > .1).sort((a, b) => Math.hypot(a.x - from.x, a.z - from.z) - Math.hypot(b.x - from.x, b.z - from.z)).slice(0, n);
  list.forEach((c, i) => later(.08 * (i + 1), () => { bolt(from, c); glow(V(c.x, 1, c.z), '#FFE94A', 3); c.safe = 0; damage(c, c.type === 'boss' ? 2 : 1); }));
}
const chill = (at, radius, secs) => { for (const c of critters) if (!c.dead && c.type !== 'boss' && Math.hypot(c.x - at.x, c.z - at.z) < radius) c.chill = secs; };
export function booster(kind) {
  if (kind === 'freeze') { chill({ x: 0, z: 0 }, 99, 5); flash(.6); play('pan', 2, 1); say(V(0, 3, 0), 'FREEZE!', true); }
  if (kind === 'zap') { zap({ x: 0, z: -AD / 2 }, 6); flash(.5); play('boom', 1.5, .7); say(V(0, 3, 0), 'ZAP!', true); }
  if (kind === 'time') { rain(60); play('win', 1.4, .9); say(V(0, 3, 0), '+10 seconds', true); }
}

/* pets fly around the tray and help out */
export function makePet(id) {
  const g = new THREE.Group(), m = c => std(c);
  const eyes = () => { for (const x of [-.18, .18]) part(g, ball, eyeMat, x, .1, .5, .09); };
  if (id === 'bee') { part(g, ball, m('#FFD84A'), 0, 0, 0, .55, .5, .55); for (const z of [-.18, .12]) part(g, new THREE.TorusGeometry(.5, .08, 8, 24), m('#3A2233'), 0, 0, z - .1); for (const x of [-.5, .5]) part(g, ball, std('#FFFFFF', { transparent: true, opacity: .75 }), x, .5, 0, .34, .1, .24); eyes(); }
  if (id === 'turtle') { part(g, new THREE.SphereGeometry(.65, 20, 12, 0, 6.29, 0, Math.PI / 2), m('#3FAE6A'), 0, -.15, -.1); part(g, ball, m('#A8E38A'), 0, 0, .55, .34); for (const x of [-.45, .45]) for (const z of [-.45, .3]) part(g, ball, m('#A8E38A'), x, -.2, z, .18); eyes(); g.children.slice(-2).forEach(e => e.position.z = .86); }
  if (id === 'cat') { part(g, ball, m('#FFFFFF'), 0, 0, 0, .55); for (const x of [-.3, .3]) part(g, new THREE.ConeGeometry(.18, .35, 12), m('#FF9A66'), x, .55, 0); part(g, ball, m('#FFC21A'), 0, -.35, .5, .18); eyes(); }
  if (id === 'dragon') { part(g, ball, m('#E8486E'), 0, 0, 0, .58); for (const x of [-1, 1]) { part(g, new THREE.ConeGeometry(.12, .4, 10), m('#FFD166'), x * .25, .6, 0); part(g, new THREE.ConeGeometry(.35, .8, 3), m('#A8324F'), x * .75, .15, -.1).rotation.z = -x * 1.3; } part(g, ball, m('#FF7A93'), 0, -.12, .5, .28, .2, .25); eyes(); }
  return g;
}
let pet = null, petId = 'none', petT = 0;
function stepPet(dt, now) {
  if (petId !== load.pet) { if (pet) scene.remove(pet); petId = load.pet; pet = petId === 'none' ? null : makePet(petId); if (pet) scene.add(pet); petT = 5; }
  if (!pet) return;
  const t = now / 1000;
  pet.position.set(Math.sin(t * .7) * (AW / 2 - .4), 2.1 + Math.sin(t * 3) * .25, -AD / 2 + 1 + Math.cos(t * .9));
  pet.rotation.y = Math.cos(t * .7) * .5;
  if (mode !== 'play' || paused || (petId !== 'bee' && petId !== 'dragon') || (petT -= dt) > 0) return;
  petT = petId === 'bee' ? 6 : 9;
  if (petId === 'bee') zap(pet.position, 1); else zap(pet.position, 3);
}
for (const t of Object.values(TOOLS)) t.proto = t.build();
let tool = 'mallet', coolUntil = 0;
export const setTool = n => tool = n;
const aimGroup = new THREE.Group();
const aimFill = new THREE.Mesh(new THREE.CircleGeometry(.92, 40), new THREE.MeshBasicMaterial({ color: '#E8366B', transparent: true, opacity: .16, side: THREE.DoubleSide, depthWrite: false }));
const aimOuter = new THREE.Mesh(new THREE.RingGeometry(.86, 1.04, 40), new THREE.MeshBasicMaterial({ color: '#3A2233', transparent: true, opacity: .88, side: THREE.DoubleSide, depthWrite: false }));
const aimInner = new THREE.Mesh(new THREE.RingGeometry(.76, .88, 40), new THREE.MeshBasicMaterial({ color: '#E8366B', transparent: true, opacity: .95, side: THREE.DoubleSide, depthWrite: false }));
aimGroup.add(aimFill, aimOuter, aimInner);
aimGroup.rotation.x = -Math.PI / 2; aimGroup.visible = false; scene.add(aimGroup);
const hoverPad = new THREE.Mesh(new THREE.RingGeometry(.78, .96, 40), new THREE.MeshBasicMaterial({ color: '#E8366B', transparent: true, opacity: .78, side: THREE.DoubleSide, depthWrite: false }));
hoverPad.rotation.x = -Math.PI / 2; hoverPad.visible = false; scene.add(hoverPad);
const swings = [];
function swing(p, name = tool, scale = 1) {
  const T = TOOLS[name], root = new THREE.Group(), model = T.proto.clone(true), pivot = new THREE.Group();
  // pivot sits at the hand so the head arcs down onto the target
  pivot.position.x = T.pivot; model.children[0].position.x = -T.pivot; pivot.add(model); root.add(pivot);
  scale *= 1 + load.power * .1;
  root.position.set(p.x, .15, p.z); root.scale.setScalar(scale); scene.add(root);
  const mark = new THREE.Mesh(shadowGeo, new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false }));
  mark.rotation.x = -Math.PI / 2; mark.position.set(p.x, .03, p.z); scene.add(mark);
  T.pose(pivot, 0);
  swings.push({ T, root, pivot, mark, t: 0, hit: false, p: p.clone(), scale });
}
function stepSwing(s, dt) {
  s.t += dt;
  const k = Math.min(1, s.t / s.T.dur);
  s.mark.scale.setScalar(s.T.radius * s.scale * 3.4 * k);
  if (!s.hit) {
    s.T.pose(s.pivot, k);
    if (k >= 1) { s.hit = true; impact(s); }
  } else {
    const a = s.t - s.T.dur, rest = .16;
    s.pivot.position.y = a < rest ? 0 : (a - rest) * 16;
    const sq = a < rest ? Math.sin(a / rest * Math.PI) * .18 : 0;
    s.root.scale.set(s.scale * (1 + sq), s.scale * (1 - sq), s.scale * (1 + sq));
    if (a > rest) s.root.scale.multiplyScalar(Math.max(0, 1 - (a - rest) * 5));
    s.mark.material.opacity = Math.max(0, 1 - a * 4);
    if (a > .36) { scene.remove(s.root, s.mark); s.mark.material.dispose(); return false; }
  }
  return true;
}
function impact(s) {
  const R = s.T.radius * s.scale;
  s.T.sound();
  ring(s.p, '#FF8FB1', R * 2.6, .35);
  shake = Math.max(shake, s.T === TOOLS.anvil || s.T === TOOLS.donut ? .45 : .14);
  let hit = 0;
  for (const c of [...critters]) if (!c.dead && c.y < 2.5) {
    const d = Math.hypot(c.x - s.p.x, c.z - s.p.z);
    // tighter hitboxes: regular squishies need a clean hit, grumpy spike (-4s) needs a direct slot hit
    const hitR = c.type === 'spike' ? R * .62 + c.r * .36 : R * .88 + c.r * .42;
    if (d < hitR) { damage(c, s.T === TOOLS.anvil || s.T === TOOLS.donut ? 3 : s.T === TOOLS.glove ? 2 : 1); hit++; }
    else if (d < R + 2.4 && c.type !== 'spike') { const f = 1 - (d - R) / 2.4; c.vy = Math.max(c.vy, 4.5 * f); c.sqv -= 3.5 * f; }
  }
  if (s.T.power === 'freeze') { chill(s.p, R + 3.2, 2.5); ring(s.p, '#8FDCFF', 7, .5); }
  if (s.T.power === 'chain') zap(s.p, hit ? 3 : 0);
  if (!hit && !rules.zen) combo = 0;
  if (!hit) for (let i = 0; i < 10; i++) { const a = i / 10 * 6.28; chunks.add(V(s.p.x, .2, s.p.z), V(Math.cos(a) * 4, 2, Math.sin(a) * 4), .09, '#FFD9E2', .5); }
}

function megaSmash() {
  if (mega < 100) return;
  mega = 0; hud(); slow = 1.4; hooks.mega();
  play('up', .7, 1); say(V(0, 3, 0), 'MEGA SMASH!', true);
  swing(V(0, 0, 0), 'anvil', Math.min(AW, AD) / 2.6);
  later(TOOLS.anvil.dur, () => {
    flash(.85); shake = 1; punch = .12; play('boom', .7, 1); play('sub', .8, 1);
    ring(V(), '#FFB300', AD, .8); ring(V(), '#FF4F81', AD * .7, .6);
    [...critters].forEach((c, i) => later(.05 + i * .06, () => { c.safe = 0; c.hide = 0; c.wiped = true; if (c.ice) { c.ice.parent.remove(c.ice); c.ice = null; } if (c.type === 'spike') { c.type = 'normal'; } damage(c, c.type === 'boss' ? 12 : 9); }));
    rain(250);
  });
}

/* ---------- input ---------- */
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), ground = new THREE.Plane(V(0, 1, 0), -.6);
let aim = null, holding = false, lastSwing = 0;
function target(e) {
  ndc.set(e.clientX / innerWidth * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
  ray.setFromCamera(ndc, camera);
  // snap to the critter under the finger, otherwise the floor
  let best = null, bd = 1e9;
  for (const c of critters) if (!c.dead) {
    const p = V(c.x, c.y + c.r * .8, c.z);
    if (ray.ray.distanceToPoint(p) < c.r * 1.25 && ray.ray.origin.distanceTo(p) < bd) { best = c; bd = ray.ray.origin.distanceTo(p); }
  }
  if (best) return V(best.x, 0, best.z);
  const p = ray.ray.intersectPlane(ground, V());
  if (!p) return null;
  p.x = clamp(p.x, -AW / 2, AW / 2); p.z = clamp(p.z, -AD / 2, AD / 2); p.y = 0; return p;
}
function attack() {
  const now = performance.now() / 1000;
  if (mode !== 'play' || paused || !aim || now < coolUntil) return;
  const cd = cooldown(); coolUntil = now + cd; lastSwing = now; hooks.swing(cd);
  swing(aim);
}
cv.addEventListener('pointerdown', e => { e.preventDefault(); audio(); cv.setPointerCapture(e.pointerId); holding = true; aim = target(e);
  if (mode !== 'play' || paused) { for (const c of critters) if (aim && Math.hypot(c.x - aim.x, c.z - aim.z) < c.r * 1.4) { c.vy = 7; c.sqv = -7; play('pop', rand(1.1, 1.5), .5); } holding = false; return; }
  attack(); });
cv.addEventListener('pointermove', e => { if (holding || e.pointerType === 'mouse') aim = target(e); });
const release = e => { holding = false; if (e.pointerType !== 'mouse') aim = null; };
cv.addEventListener('pointerup', release); cv.addEventListener('pointercancel', release);
cv.addEventListener('pointerleave', () => { if (!holding) aim = null; });
document.addEventListener('contextmenu', e => e.preventDefault());
$('mega').onclick = () => { audio(); if (mega >= 100) megaSmash(); else say(V(0, 1, AD / 4), 'squish more to charge'); };
$('wipe').onclick = () => { audio(); clearFloor(); play('up', .9, .5); flash(.5); };

export function applyTheme() {
  buildArena(); clearFloor(); dress();
}
export function setMode(m) {
  mode = m; holding = false; aim = null;
  if (dressed !== here()) dress();
  resize();
}
export function leaveWorld() {
  if (!world) return;
  for (const c of [...critters]) removeCritter(c);
  world = null; rules = { ...ZEN }; timers.length = 0;
  applyTheme(); hud(); for (let i = 0; i < 6; i++) spawn('normal');
}
export function newRound(r) {
  rules = { ...ZEN, ...(r.zen ? {} : { zen: false }), ...r }; paused = false; shake = 0; hitstop = 0;
  const moved = (rules.world || null) !== world; world = rules.world || null;
  for (const c of [...critters]) removeCritter(c);
  timers.length = 0; count = 0; stress = 100; combo = 0; mega = 0; slow = 0;
  if (moved) { applyTheme(); resize(); }
  clearFloor(); hud();
  coolUntil = 0;
  if (rules.intro) spawn(rules.intro);
  for (let i = 0; i < (rules.boss ? 2 : Math.min(6, wanted()) - (rules.intro ? 1 : 0)); i++) spawn();
  if (rules.boss) spawn('boss', 0, -1);
}
export const state = () => ({ count, stress });

/* ---------- shop thumbnails: real renders of the real models ---------- */
let thumbR;
export function thumbnail(kind, id) {
  if (!thumbR) { thumbR = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }); thumbR.setSize(240, 240, false); thumbR.toneMapping = THREE.NeutralToneMapping; }
  const sc = new THREE.Scene(), cam = new THREE.PerspectiveCamera(30, 1, .1, 100);
  if (!thumbR.env) thumbR.env = new THREE.PMREMGenerator(thumbR).fromScene(new RoomEnvironment(), .04).texture;
  sc.environment = thumbR.env; sc.environmentIntensity = .6;
  sc.add(new THREE.HemisphereLight(0xffffff, 0xffc9d6, 1));
  const sun2 = new THREE.DirectionalLight(0xffffff, 1.6); sun2.position.set(-3, 6, 5); sc.add(sun2);
  const g = new THREE.Group(); sc.add(g);
  if (kind === 'tool') { g.add(TOOLS[id].proto.clone(true)); if (id === 'pan' || id === 'donut') g.rotation.x = .5; g.rotation.y = -.5; }
  if (kind === 'hat' || kind === 'fx') {
    const prev = load.hat; load.hat = kind === 'hat' ? id : 'none';
    const c = makeCritter('normal', kind === 'hat' ? '#6FC3FF' : '#A98BFF'); load.hat = prev;
    scene.remove(c.g, c.shadow); g.add(c.g); c.g.position.y = 0;
    if (kind === 'fx') {
      c.g.scale.setScalar(.55); c.g.position.y = -.4;
      const sg = id === 'party' ? new THREE.PlaneGeometry(.34, .22) : id === 'bubble' ? new THREE.SphereGeometry(.2, 16, 12) : shape(id === 'love' ? heart : starPath);
      const cols = id === 'bubble' ? ['#7FCBF5', '#B79BFF', '#6FDDB4'] : id === 'love' ? ['#FF4F81', '#FF8FB1'] : COLORS;
      for (let i = 0; i < 16; i++) { const a = i / 16 * 6.283, r = i % 2 ? 1.25 : .9;
        const m = new THREE.Mesh(sg, new THREE.MeshStandardMaterial({ color: id === 'classic' ? (i % 2 ? '#FFC940' : '#FF4F81') : cols[i % cols.length], roughness: .2, side: THREE.DoubleSide, transparent: id === 'bubble', opacity: id === 'bubble' ? .7 : 1 }));
        m.position.set(Math.cos(a) * r, .25 + Math.sin(a) * r, 0); m.rotation.z = a; if (id !== 'party' && id !== 'bubble') m.scale.setScalar(.2); g.add(m); }
    }
  }
  if (kind === 'pet') { if (id !== 'none') { g.add(makePet(id)); g.rotation.y = -.35; } else part(g, ball, std('#E5D9E0', { transparent: true, opacity: .5 }), 0, 0, 0, .5); }
  if (kind === 'theme') {
    const t = THEMES[id], mat = c => new THREE.MeshPhysicalMaterial({ color: c, roughness: .3, clearcoat: 1 });
    part(g, new THREE.BoxGeometry(3, .3, 3), mat(t.rim), 0, 0, 0);
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) part(g, new THREE.BoxGeometry(.64, .08, .64), mat((i + j) % 2 ? t.tile : t.floor), -.96 + i * .64, .17, -.96 + j * .64);
    g.rotation.y = .6;
  }
  const box = new THREE.Box3().setFromObject(g), c = box.getCenter(V()), r = box.getSize(V()).length() / 2;
  cam.position.copy(V(0, kind === 'theme' ? .9 : .32, 1).normalize().multiplyScalar(r * (kind === 'theme' ? 3.5 : 3.6)).add(c)); cam.lookAt(c);
  thumbR.render(sc, cam);
  return thumbR.domElement.toDataURL();
}

/* ---------- layout: fit the tray between the HUD bars ---------- */
function resize() {
  const w = innerWidth, h = innerHeight, aspect = w / h;
  renderer.setSize(w, h, false);
  camera.aspect = aspect; camera.clearViewOffset();
  // wide screens keep navigation in a side panel and give the tray the rest
  const sideways = matchMedia('(min-width:800px) and (orientation:landscape)').matches;
  const left = sideways ? $('top').getBoundingClientRect().right + 16 : 0;
  const top = sideways ? 16 : $('top').offsetHeight + 8, bottom = sideways ? 16 : $('bottom').offsetHeight + 8;
  const freeW = w - left, freeH = Math.max(200, h - top - bottom);
  const ratio = freeW / freeH, wide = ratio > 1.2;
  const nw = wide ? clamp(11 * ratio * .9, 11, 19) : sideways ? 9 : 6.8;
  const nad = wide ? 11 : clamp(nw / ratio * 1.02, 7, 11);
  if (Math.abs(nw - AW) > .2 || Math.abs(nad - AD) > .2 || !floor) { AW = nw; AD = nad; buildArena(); dress(); }
  const dir = V(0, 1, .68).normalize();
  const corners = [];
  for (const x of [-1, 1]) for (const z of [-1, 1]) corners.push(V(x * (AW / 2 + .8), .2, z * (AD / 2 + .8) - (z < 0 && world ? 1.6 : 0)));
  // the menu frames the tray between the title and the button dock, so nothing sits on top of it
  let bandTop = top, bandH = freeH;
  if (mode === 'menu' && !sideways) {
    const logo = $('logo').getBoundingClientRect(), dock = document.querySelector('#menu .stack').getBoundingClientRect();
    if (dock.height) { bandTop = logo.bottom + 8; bandH = Math.max(120, dock.top - bandTop - 8); }
  }
  camLook.set(0, 0, 0);
  let dist = 8;
  for (; dist < 90; dist += .25) {
    camera.position.copy(dir).multiplyScalar(dist); camera.lookAt(camLook);
    camera.updateProjectionMatrix(); camera.updateMatrixWorld();
    const pts = corners.map(c => c.clone().project(camera));
    const ys = pts.map(p => p.y);
    if ((Math.max(...pts.map(p => p.x)) - Math.min(...pts.map(p => p.x))) / 2 * w < freeW * .97 && (Math.max(...ys) - Math.min(...ys)) / 2 * h < bandH) {
      const mid = (1 - (Math.max(...ys) + Math.min(...ys)) / 2) / 2 * h;   // centre it in the free band
      const midX = (1 + (Math.max(...pts.map(p => p.x)) + Math.min(...pts.map(p => p.x))) / 2) / 2 * w;
      camera.setViewOffset(w, h, midX - (left + freeW / 2), mid - (bandTop + bandH / 2), w, h);
      break;
    }
  }
  camDist = dist;
  if (scene.fog) { scene.fog.near = dist + 9; scene.fog.far = dist + 48; }
  camBase.copy(camera.position);
  camera.updateProjectionMatrix();
}

/* ---------- loop ---------- */
let fadeT = 0, prev = performance.now(), spawnT = 0, painted = 0;
function frame(now) {
  const real = Math.min(.033, (now - prev) / 1000); prev = now;
  let dt = real;
  if (mode === 'play' && !paused) hooks.tick(real);
  if (hitstop > 0) { hitstop -= real; dt *= .08; }
  else if (slow > 0) { slow -= real; dt *= .4; }
  for (let i = timers.length - 1; i >= 0; i--) if ((timers[i].t -= real) <= 0) timers.splice(i, 1)[0].fn();
  if (holding && now / 1000 - lastSwing > Math.max(.17, cooldown())) attack();
  for (let i = swings.length - 1; i >= 0; i--) if (!stepSwing(swings[i], real)) swings.splice(i, 1);
  for (const c of [...critters]) {
    if (c.dead) { if (c.type === 'boss') { c.g.scale.setScalar(c.r * (1 + Math.sin(c.dead * 60) * .08 + (1.1 - c.dead) * .35)); if ((c.dead -= real) <= 0) { explode(c); removeCritter(c); } } else if ((c.dead -= real) <= 0) { explode(c); removeCritter(c); } }
    else stepCritter(c, dt);
  }
  const activeCount = critters.filter(c => c.type !== 'spike').length;
  if ((spawnT -= real) <= 0 && activeCount < (rules.boss ? 5 : wanted())) { spawn(); spawnT = activeCount < wanted() - 3 ? .08 : .35; }
  for (const p of POOLS) p.step(dt);
  sky?.userData.step(real);
  if (!rules.zen && !paused && (fadeT -= real) < 0) { fadeT = 1.2; clearFloor(.16); }
  stepPet(dt, now);
  for (let i = fx.length - 1; i >= 0; i--) { const f = fx[i]; f.t += dt; if (f.t >= f.dur) { f.end(); fx.splice(i, 1); } else f.run(f.t / f.dur); }
  if (paintDirty && now - painted > 50) { floor.material.map.needsUpdate = true; paintDirty = false; painted = now; }
  if (mode === 'play' && aim && !paused) {
    const R = TOOLS[tool].radius * (1 + load.power * .1);
    const overSpike = critters.some(c => !c.dead && c.type === 'spike' && Math.hypot(c.x - aim.x, c.z - aim.z) < R * .62 + c.r * .36);
    const col = overSpike ? '#E8203F' : '#E8366B';
    aimGroup.visible = true;
    aimGroup.position.set(aim.x, .08, aim.z);
    aimGroup.scale.setScalar(Math.max(.55, R));
    aimInner.material.color.set(col);
    aimFill.material.color.set(col);
    aimFill.material.opacity = overSpike ? .28 : .16;
    aimOuter.material.color.set(overSpike ? '#7A0A1E' : '#3A2233');
    // highlight the nearest board slot pad directly under the cursor/touch
    let best = null, bd = 1.4;
    for (const s of slots) { const d = Math.hypot(s.x - aim.x, s.z - aim.z); if (d < bd) { bd = d; best = s; } }
    if (best) {
      const slotSpike = critters.some(c => !c.dead && c.type === 'spike' && Math.hypot(c.x - best.x, c.z - best.z) < 1.0);
      hoverPad.visible = true;
      hoverPad.position.set(best.x, .055, best.z);
      hoverPad.material.color.set(slotSpike ? '#E8203F' : '#E8366B');
      hoverPad.material.opacity = slotSpike ? .9 : .72;
    } else hoverPad.visible = false;
  } else {
    aimGroup.visible = false;
    hoverPad.visible = false;
  }
  shake *= Math.pow(.004, real); punch *= Math.pow(.01, real);
  camera.position.copy(camBase).multiplyScalar(1 - punch);
  if (mode === 'menu') camera.position.x += Math.sin(now / 2600) * .35;
  camera.lookAt(camLook);
  camera.position.x += rand(-shake, shake); camera.position.y += rand(-shake, shake); camera.position.z += rand(-shake, shake);
  tickSetting(performance.now() / 1000);
  renderer.render(scene, camera);
}
addEventListener('resize', resize);
export function start() {
  applyTheme(); hud(); resize(); document.fonts.ready.then(resize);
  for (let i = 0; i < 6; i++) spawn('normal');
  renderer.setAnimationLoop(frame);
}
window.game = { get world() { return world; }, critters, camera, set mega(v) { mega = v; hud(); } };
