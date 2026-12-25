// Gem chibi (Charlie picked option A, 2026-11-28). Three.js r170 ES module, needs an importmap entry for "three".
// Recipe and history: charlie-design SKILL.md section 19.
//
//   import { buildGemChibi, tickGems, ANIMS } from './gem-chibi.js';
//   THREE.ColorManagement.enabled = false;              // gem colours are mixed as raw sRGB, like GemFx on canvas
//   renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
//   const hero = buildGemChibi({ palette: 'rose' });     // hero.g is the Object3D, feet at y=0, facing +z
//   scene.add(hero.g); hero.play('walk');
//   each frame: tickGems(elapsedSeconds); hero.update(dt);
import * as THREE from 'three';

export const PALS = { // [body light, body dark, limb light, limb dark]
  rose: ['#F472B6', '#9d174d', '#f9a8d4', '#a3245c'],
  cyan: ['#35c9e2', '#0b6d85', '#4fd6ea', '#075870'],
  amethyst: ['#A78BFA', '#4c2fb0', '#c4b5fd', '#5b3bc4'],
  emerald: ['#4ADE9F', '#13704e', '#86efac', '#15803d'],
  gold: ['#FBBF24', '#8a5a08', '#fcd34d', '#9a6a0a'],
  veya: ['#47e2a1', '#064859', '#c4ff76', '#118640'],
  rook: ['#ffc53b', '#ae380b', '#7df8ff', '#17599c'],
  koa: ['#5fa9c6','#103a5a','#2f6f94','#0a2138'],
  vex: ['#ff4268','#261632','#ffe398','#8c1437'],
  lumi: ['#88ffcd','#124542','#fff0ad','#11766b'],
  kiln: ['#cb5133','#322337','#ffb438','#8e291e'],
  iris: ['#64f5d0','#124553','#b9fff0','#19796f'],
  bram: ['#5b8cff', '#1b2f8f', '#9fb8ff', '#2a3f9e'],
  sable: ['#7a7394', '#17121f', '#a49cc0', '#2a2238'],
};
export const ANIMS = ['idle', 'idle2', 'idle3', 'walk', 'run', 'jump', 'jump2', 'doublejump', 'hurt'];

// ---------- gem shading (GemFx): diffuse dark->light, tight specular, per-face twinkle; flat normals from screen derivatives ----------
const U = { uT: { value: 0 }, uL: { value: new THREE.Vector3(-0.45, 0.75, 0.55).normalize() }, uRim: { value: 0 } };
export const GEM_LIGHT = U; // uRim: bright edge from the sun behind (Solo Royale turns it on)
export const tickGems = (t) => { U.uT.value = t; };
const VS = `attribute float fid;varying vec3 vP;varying float vF;void main(){vec4 lp=vec4(position,1.);
#ifdef USE_INSTANCING
lp=instanceMatrix*lp;
#endif
vec4 mv=modelViewMatrix*lp;vP=mv.xyz;vF=fid;gl_Position=projectionMatrix*mv;}`; // instancing: one draw call for many shards / enemy bodies
const FS = `uniform float uRim;uniform float uT;uniform vec3 uL;uniform vec3 uB;uniform vec3 uE;uniform float uSpec;uniform float uFlash;uniform vec3 uFC;varying vec3 vP;varying float vF;
void main(){vec3 n=cross(dFdx(vP),dFdy(vP));n/=max(length(n),1e-20);vec3 v=normalize(-vP);float d=max(0.,dot(n,uL));vec3 h=normalize(uL+v);
float sp=pow(max(0.,dot(n,h)),22.);float tw=pow(max(0.,sin(uT*2.2+vF*1.7)),14.)*.5*step(.001,vF);
vec3 c=mix(uE,uB,clamp(.25+d*1.1,0.,1.));c=mix(c,vec3(1.),clamp((sp*1.1+tw)*uSpec,0.,.9));c+=vec3(1.,.95,.85)*(sp*.9+tw*.8)*uSpec*.28;float rf=max(0.,1.-abs(dot(n,v)));vec3 rm=uRim*step(.01,abs(uSpec))*vec3(1.,.9,.72)*pow(rf,2.5)*clamp(.35+n.y+.4*n.x*sign(uL.x),0.,1.)*.42;c*=mix(1.,.9,uRim*step(.01,abs(uSpec)));c+=rm;c=mix(c,uFC,uFlash);gl_FragColor=vec4(c,1.);}`;
// many gems in one draw call: per-instance colours (iB light, iE dark) and hurt flash (iF) ride on InstancedBufferAttributes
const VSI = `attribute float fid;attribute vec3 iB;attribute vec3 iE;attribute float iF;varying vec3 vP;varying float vF;varying vec3 vB;varying vec3 vE;varying float vFl;
void main(){vec4 mv=modelViewMatrix*instanceMatrix*vec4(position,1.);vP=mv.xyz;vF=fid;vB=iB;vE=iE;vFl=iF;gl_Position=projectionMatrix*mv;}`;
const FSI = FS.replace('uniform vec3 uB;uniform vec3 uE;', '').replace('uniform float uFlash;', '').replace('varying float vF;', 'varying float vF;varying vec3 vB;varying vec3 vE;varying float vFl;')
  .replace('mix(uE,uB,', 'mix(vE,vB,').replace('mix(c,uFC,uFlash)', 'mix(c,uFC,vFl)');
export function gemInstMat(spec = 0.8, flashColor = '#ffffff') {
  return new THREE.ShaderMaterial({ uniforms: { ...U, uSpec: { value: spec }, uFC: { value: new THREE.Color(flashColor) } }, vertexShader: VSI, fragmentShader: FSI, side: THREE.DoubleSide });
}
export function gemMat(b, e, spec = 0.6, flash = { value: 0 }, flashColor = '#ff526b') { // flashColor: hurt tint (enemies use white)
  return new THREE.ShaderMaterial({ uniforms: { ...U, uB: { value: new THREE.Color(b) }, uE: { value: new THREE.Color(e) }, uSpec: { value: spec }, uFlash: flash, uFC: { value: new THREE.Color(flashColor) } }, vertexShader: VS, fragmentShader: FS, side: THREE.DoubleSide });
}

// JarFx lathe: a [radius, y] profile, N sides, every other ring turned half a step, joined by triangles = cut-stone facets
const ringOf = (N, r, y, off) => [...Array(N)].map((_, i) => { const a = ((i + off) / N) * Math.PI * 2; return [Math.cos(a) * r, y, Math.sin(a) * r]; });
export function gemGeo(prof, N = 10) {
  const R = prof.map(([r, y], k) => ringOf(N, r, y, (k % 2) * 0.5)), tris = [];
  for (let k = 0; k < R.length - 1; k++) {
    const A = R[k], B = R[k + 1], o1 = (k % 2) * 0.5, o2 = ((k + 1) % 2) * 0.5;
    for (let i = 0; i < N; i++) { const j = o1 - o2 > 0 ? i + 1 : i; tris.push([A[i], A[(i + 1) % N], B[((j % N) + N) % N]]); }
    for (let j = 0; j < N; j++) { const i = o2 - o1 > 0 ? j + 1 : j; tris.push([B[j], B[(j + 1) % N], A[((i % N) + N) % N]]); }
  }
  const pos = [], fid = []; let id = 0;
  for (const [a, b, c] of tris) {
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], w = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    if (Math.hypot(u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]) < 1e-7) continue;
    pos.push(...a, ...b, ...c); const f = id++; fid.push(f, f, f);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('fid', new THREE.Float32BufferAttribute(fid, 1));
  return g;
}

// the four shapes (all from the "Before" figure Charlie liked)
export const SHAPES = {
  body: [[0, 0], [0.34, 0.06], [0.5, 0.4], [0.6, 0.8], [0.46, 1.02], [0, 1.12]], // wide shoulder line, tapers to the hips
  head: [[0, 0], [0.2, 0.05], [0.33, 0.26], [0.3, 0.48], [0.16, 0.6], [0, 0.64]],  // round gem, scaled x1.45
  limb: [[0, 0], [0.12, 0.1], [0.15, 0.55], [0.1, 0.8], [0, 0.88]],                // 6-sided shard, hangs down
  eye: [[0, 0], [0.07, 0.01], [0.085, 0.035], [0.05, 0.055], [0, 0.06]],
};
export const DIM = { LEG: 0.56, BODY: 0.98, HEAD: 1.45, GAP: 0.07, LEG_FAT: 1.3, ARM: 0.64, ARM_FAT: 1.2 };

const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const seg = (t, a, b) => clamp((t - a) / (b - a));
const bump = (k) => Math.sin(Math.PI * clamp(k));
const ease = (k) => k * k * (3 - 2 * k);
const easeOut = (k) => 1 - (1 - k) * (1 - k);

export function buildGemChibi({ palette = 'rose', eyes = false, gap = DIM.GAP, joints = false } = {}) {
  // joints:true splits each arm/leg into two shards with an elbow/knee pivot (used by the arena game; A stays single-shard by default)
  const flash = { value: 0 }, mats = [], gems = [], wires = [], bones = [];
  const mat = (role, spec) => { const m = gemMat('#fff', '#888', spec, flash); mats.push([m, role]); return m; };
  const body = mat('body'), limbM = mat('limb');
  const wireM = new THREE.MeshBasicMaterial({ color: 0x9fb3ff, wireframe: true, transparent: true, opacity: 0.18, depthWrite: false });
  const boneM = new THREE.LineBasicMaterial({ color: 0xf5c76b, depthTest: false, transparent: true });
  const jointM = new THREE.MeshBasicMaterial({ color: 0xdb2777, depthTest: false, transparent: true });
  const jointG = new THREE.SphereGeometry(0.05, 12, 8);
  const gem = (geo, m, p, x = 0, y = 0, z = 0) => {
    const s = new THREE.Mesh(geo, m); s.position.set(x, y, z); p.add(s); gems.push(s);
    const w = new THREE.Mesh(geo, wireM); s.add(w); w.visible = false; wires.push(w); return s;
  };
  const bone = (p, a, b, end = true) => { // a line from a to b inside a pivot, joints drawn on top of everything
    const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(...a), new THREE.Vector3(...b)]), boneM);
    l.renderOrder = 10; p.add(l); bones.push(l);
    for (const q of end ? [a, b] : [a]) { const j = new THREE.Mesh(jointG, jointM); j.position.set(...q); j.renderOrder = 11; p.add(j); bones.push(j); }
  };

  const { LEG, BODY, HEAD, ARM } = DIM, G = gap, hipY = LEG + 0.02, mid = hipY + G + BODY * 0.5;
  // hierarchy: g (ground) > air (jump height) > flip (spins about the body centre) > inner > hips > legs + spine > neck/head + shoulders/arms
  const g = new THREE.Group(), air = new THREE.Group(), flip = new THREE.Group(), inner = new THREE.Group();
  g.add(air); air.add(flip); flip.position.y = mid; flip.add(inner); inner.position.y = -mid;
  const hips = new THREE.Group(); hips.position.y = hipY; inner.add(hips);
  const spine = new THREE.Group(); spine.position.y = G; hips.add(spine);
  gem(gemGeo(SHAPES.body), body, spine).scale.set(1, BODY / 1.12, 1);
  const neck = new THREE.Group(); neck.position.y = BODY + G; spine.add(neck);
  gem(gemGeo(SHAPES.head), body, neck, 0, -0.02, 0).scale.setScalar(HEAD);
  if (eyes) {
    const em = gemMat('#3a4170', '#0b0f1e', 1.4, flash); mats.push([em, 'eye']); const EG = gemGeo(SHAPES.eye, 8);
    for (const s of [-1, 1]) { const e = gem(EG, em, neck, s * 0.2, 0.3, 0.47); e.rotation.x = Math.PI / 2; e.scale.set(1, 1, 1.45); }
  }
  const LIMB = gemGeo(SHAPES.limb, 6);
  const limb = (p, x, y, len, fat, s) => {
    const q = new THREE.Group(); q.position.set(x, y, 0); p.add(q); q.userData.s = s;
    if (!joints) { gem(LIMB, limbM, q).scale.set(fat, -len / 0.88, fat); bone(q, [0, 0, 0], [0, -len, 0]); q.userData.lower = null; return q; }
    const up = len * 0.5, lo = len * 0.47, gj = len * 0.03;
    gem(LIMB, limbM, q).scale.set(fat, -up / 0.88, fat);
    const j = new THREE.Group(); j.position.y = -up - gj; q.add(j);
    gem(LIMB, limbM, j).scale.set(fat * 0.92, -lo / 0.88, fat * 0.92);
    bone(q, [0, 0, 0], [0, -up - gj, 0]); bone(j, [0, 0, 0], [0, -lo, 0]);
    q.userData.lower = j; q.userData.lowerLen = lo; return q;
  };
  const legs = [-1, 1].map((s) => limb(hips, s * 0.22, G > 0 ? 0 : 0.02, LEG, DIM.LEG_FAT, s));
  const shY = BODY * 0.88, shX = 0.6 + Math.max(G, 0) * 0.6 + 0.04;
  const arms = [-1, 1].map((s) => limb(spine, s * shX, shY, ARM, DIM.ARM_FAT, s));
  const knees = legs.map((l) => l.userData.lower), elbows = arms.map((a) => a.userData.lower);
  const bend = (arr, i, v) => { if (arr[i]) arr[i].rotation.x = v; }; // knee: + bends the shin back; elbow: - bends the forearm forward
  // the rest of the skeleton: root, pelvis, spine, clavicles, neck/head
  bone(inner, [0, 0, 0], [0, hipY, 0], false);
  for (const s of [-1, 1]) bone(hips, [0, 0, 0], [s * 0.22, 0, 0], false);
  bone(spine, [0, 0, 0], [0, BODY + G, 0]);
  for (const s of [-1, 1]) bone(spine, [0, shY, 0], [s * shX, shY, 0], false);
  bone(neck, [0, 0, 0], [0, 0.64 * HEAD, 0]);
  bones.forEach((b) => (b.visible = false));

  const shadow = new THREE.Mesh(new THREE.CircleGeometry(0.72, 40), new THREE.MeshBasicMaterial({ color: 0, transparent: true, opacity: 0.35, depthWrite: false }));
  shadow.rotation.x = -Math.PI / 2; shadow.position.y = 0.005; g.add(shadow);

  // ---------- animation ----------
  const rest = () => {
    air.position.set(0, 0, 0); flip.rotation.set(0, 0, 0);
    hips.position.set(0, hipY, 0); hips.rotation.set(0, 0, 0);
    spine.position.set(0, G, 0); spine.rotation.set(0, 0, 0); spine.scale.set(1, 1, 1);
    neck.rotation.set(0, 0, 0);
    legs.forEach((l) => l.rotation.set(0, 0, 0)); arms.forEach((a) => a.rotation.set(0, 0, a.userData.s * 0.1));
    knees.forEach((k) => k && k.rotation.set(0, 0, 0)); elbows.forEach((k) => k && k.rotation.set(0, 0, 0)); bend(elbows, 0, -0.12); bend(elbows, 1, -0.12);
    flash.value = 0;
  };
  const squash = (k) => spine.scale.set(1 + k * 0.5, 1 - k, 1 + k * 0.5); // k>0 squash, k<0 stretch, volume kept roughly
  const breathe = (t) => { const b = Math.sin(t * 2.2); squash(b * 0.025); neck.rotation.z = Math.sin(t * 0.9) * 0.05; neck.rotation.x = Math.sin(t * 1.3) * 0.03; arms.forEach((a) => (a.rotation.z = a.userData.s * (0.1 + b * 0.03))); };
  const swingStep = (ph, legA, armA, bob) => {
    const s = Math.sin(ph), c = Math.abs(s);
    legs[0].rotation.x = s * legA; legs[1].rotation.x = -s * legA;
    arms.forEach((a) => (a.rotation.x = -a.userData.s * s * armA));
    hips.position.y = hipY + c * bob; squash((1 - c) * 0.06); // bob up while passing, squash on contact
    hips.rotation.z = s * 0.06; hips.rotation.y = s * 0.13;
    neck.rotation.z = Math.sin(ph - 0.7) * 0.07; // the head lags a beat
    const c2 = Math.cos(ph); bend(knees, 0, 0.12 + Math.max(0, -c2) * legA * 1.1); bend(knees, 1, 0.12 + Math.max(0, c2) * legA * 1.1);
    bend(elbows, 0, -0.25 - armA * 0.35); bend(elbows, 1, -0.25 - armA * 0.35);
    return s;
  };
  const jumpArc = (t, t0, t1, peak) => { const u = seg(t, t0, t1); return { u, h: 4 * u * (1 - u) * peak }; };
  const crouch = (k) => { hips.position.y = hipY - 0.12 * k; squash(0.15 * k); arms.forEach((a) => (a.rotation.x = 0.6 * k)); legs.forEach((l) => (l.rotation.x = -0.25 * k - (joints ? 0.4 * k : 0))); bend(knees, 0, 0.9 * k); bend(knees, 1, 0.9 * k); };
  const land = (k) => { const b = bump(k); hips.position.y = hipY - 0.1 * b; squash(0.18 * b); if (joints) { legs.forEach((l) => (l.rotation.x = -0.35 * b)); bend(knees, 0, 0.75 * b); bend(knees, 1, 0.75 * b); } };

  const A = {
    idle: { len: 4, f: breathe },
    idle2: { len: 6, f(t) { // look around
      breathe(t);
      const yaw = t < 1 ? 0 : t < 1.6 ? 0.75 * ease(seg(t, 1, 1.6)) : t < 2.8 ? 0.75 : t < 3.6 ? 0.75 - 1.5 * ease(seg(t, 2.8, 3.6)) : t < 4.8 ? -0.75 : -0.75 * (1 - ease(seg(t, 4.8, 5.4)));
      neck.rotation.y = yaw; hips.rotation.y = yaw * 0.25; neck.rotation.z = -yaw * 0.12;
    } },
    idle3: { len: 4, f(t) { // wave with the right arm
      breathe(t);
      const k = t < 0.4 ? ease(seg(t, 0, 0.4)) : t < 2.4 ? 1 : 1 - ease(seg(t, 2.4, 2.8)), r = arms[1];
      r.rotation.z = 0.1 + k * (joints ? 2.2 : 2.4 + (t > 0.4 && t < 2.4 ? Math.sin((t - 0.4) * 9) * 0.35 : 0));
      if (joints && elbows[1]) elbows[1].rotation.z = k * (0.5 + (t > 0.4 && t < 2.4 ? Math.sin((t - 0.4) * 9) * 0.6 : 0)); // wave from the elbow
      hips.rotation.z = -0.05 * k; neck.rotation.z = 0.12 * k;
    } },
    walk: { len: Math.PI * 2 / 7.5 * 2, f(t) { swingStep(t * 7.5, 0.7, 0.8, 0.08); } },
    run: { len: Math.PI * 2 / 12 * 2, f(t) {
      const s = swingStep(t * 12, 1.05, 1.25, 0.15);
      arms.forEach((a) => (a.rotation.z = a.userData.s * (0.25 + Math.abs(s) * 0.15)));
      spine.rotation.x = 0.22; neck.rotation.x = -0.14; hips.rotation.y = s * 0.2;
    } },
    jump: { len: 1.6, f(t) {
      crouch(t < 0.18 ? ease(seg(t, 0, 0.18)) : 0);
      if (t >= 0.18 && t < 0.98) {
        const { u, h } = jumpArc(t, 0.18, 0.98, 1.5); air.position.y = h;
        squash(-0.12 * (1 - u) + 0.04 * u);
        arms.forEach((a) => (a.rotation.x = -2.2 * (1 - u) - 0.4 * u)); arms.forEach((a) => (a.rotation.z = a.userData.s * 0.3));
        legs[0].rotation.x = -0.6 * bump(u); legs[1].rotation.x = 0.3 * bump(u); bend(knees, 0, 1.1 * bump(u)); bend(knees, 1, 0.6 * bump(u));
      }
      if (t >= 0.98) land(seg(t, 0.98, 1.2));
    } },
    jump2: { len: 1.8, f(t) { // spin jump, arms and legs spread like a star
      crouch(t < 0.18 ? ease(seg(t, 0, 0.18)) : 0);
      if (t >= 0.18 && t < 1.1) {
        const { u, h } = jumpArc(t, 0.18, 1.1, 1.8); air.position.y = h; const b = bump(u);
        flip.rotation.y = Math.PI * 2 * ease(u); squash(-0.08 * b);
        arms.forEach((a) => (a.rotation.z = a.userData.s * (0.1 + 2.1 * b))); legs.forEach((l) => (l.rotation.z = l.userData.s * 0.45 * b));
        neck.rotation.x = -0.15 * b;
      }
      if (t >= 1.1) land(seg(t, 1.1, 1.32));
    } },
    doublejump: { len: 2.1, f(t) {
      crouch(t < 0.15 ? ease(seg(t, 0, 0.15)) : 0);
      if (t >= 0.15 && t < 0.55) { // first jump, rising
        const k = easeOut(seg(t, 0.15, 0.55)); air.position.y = 1.1 * k; squash(-0.1 * (1 - k));
        arms.forEach((a) => (a.rotation.x = -2 * (1 - k))); legs[0].rotation.x = -0.4 * k;
      }
      if (t >= 0.55 && t < 1.5) { // second jump: kick off the air, forward flip, fall
        const u = seg(t, 0.55, 1.5), h = 1.1 + 4 * u * (1 - u) * 1.3 * (u < 0.5 ? 1 : 1) - 1.1 * u * u;
        air.position.y = Math.max(0, h);
        const fl = ease(seg(t, 0.6, 1.08)); flip.rotation.x = Math.PI * 2 * fl; const tuck = bump(seg(t, 0.6, 1.08));
        legs.forEach((l) => (l.rotation.x = -1.3 * tuck)); arms.forEach((a) => (a.rotation.x = -1.1 * tuck)); neck.rotation.x = 0.3 * tuck;
        bend(knees, 0, 1.6 * tuck); bend(knees, 1, 1.6 * tuck); bend(elbows, 0, -1.3 * tuck); bend(elbows, 1, -1.3 * tuck);
        if (t < 0.62) squash(0.1 * bump(seg(t, 0.55, 0.62)));
      }
      if (t >= 1.5) land(seg(t, 1.5, 1.72));
    } },
    hurt: { len: 1.4, f(t) { // knocked back, flashes red, shakes it off
      const p = t < 0.08 ? t / 0.08 : Math.exp(-(t - 0.08) * 4.5);
      spine.rotation.x = -0.45 * p; neck.rotation.x = -0.35 * p; neck.rotation.z = Math.sin(t * 30) * 0.1 * p;
      hips.position.z = -0.3 * p; air.position.y = 0.18 * bump(seg(t, 0, 0.35));
      arms.forEach((a) => { a.rotation.z = a.userData.s * (0.1 + 1.4 * p); a.rotation.x = -0.6 * p; });
      legs[1].rotation.x = -0.45 * p; squash(-0.06 * p); bend(knees, 1, 0.6 * p); bend(elbows, 0, -0.9 * p); bend(elbows, 1, -0.9 * p);
      flash.value = t < 0.5 && Math.sin(t * 40) > 0 ? 0.6 : 0;
    } },
  };

  let cur = 'idle', time = 0;
  const api = {
    g, mats, parts: { air, flip, hips, spine, neck, legs, arms, knees, elbows }, height: hipY + G + BODY + G + 0.64 * HEAD,
    play(name) { if (A[name]) { cur = name; time = 0; } },
    get current() { return cur; },
    update(dt) {
      time = (time + dt) % A[cur].len; rest(); A[cur].f(time);
      const k = clamp(air.position.y / 1.8); shadow.scale.setScalar(1 - 0.45 * k); shadow.material.opacity = 0.35 * (1 - 0.6 * k);
    },
    setView(mode) { // 'gem' | 'skeleton' | 'both'
      gems.forEach((m) => (m.material.visible = mode !== 'skeleton'));
      wires.forEach((w) => (w.visible = mode === 'skeleton'));
      bones.forEach((b) => (b.visible = mode !== 'gem'));
    },
    setPalette(k) { const p = PALS[k]; for (const [m, r] of mats) { if (r === 'eye') continue; const [b, e] = r === 'body' ? [p[0], p[1]] : [p[2], p[3]]; m.uniforms.uB.value.set(b); m.uniforms.uE.value.set(e); } },
  };
  api.setPalette(palette); api.update(0);
  return api;
}
