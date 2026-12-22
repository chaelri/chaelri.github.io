/* Six worlds, five stages each. Scenery, weather and outfits are all built from simple shapes. */
import * as THREE from 'three';

export const WORLDS = [
  { id: 'meadow', name: 'sunny meadow', trick: 'warm up', boss: ['King Mochi', '#FF7FA6'], ground: '#9BD77B', floor: '#FFFCEF', tile: '#E9F6D3', rim: '#C98F55', dark: false, outfit: 'flower', air: ['petal', '#FFB7D0', -.7] },
  { id: 'forest', name: 'deep forest', trick: 'they hide underground', boss: ['Queen Moss', '#7BC86C'], ground: '#1F4A39', floor: '#7A9B62', tile: '#6B8C57', rim: '#6B4A33', dark: true, outfit: 'sprout', air: ['firefly', '#F6FF8A', .25] },
  { id: 'snow', name: 'snow peak', trick: 'ice is slippery, some are frozen', boss: ['Emperor Frost', '#6FC3FF'], ground: '#DCEEFA', floor: '#F7FCFF', tile: '#D3ECFA', rim: '#8CC4E8', dark: false, outfit: 'beanie', air: ['snow', '#FFFFFF', -1.4] },
  { id: 'lava', name: 'lava desert', trick: 'too hot, they dash', boss: ['Lord Mango', '#FF9A33'], ground: '#5A2320', floor: '#E9B272', tile: '#DDA05F', rim: '#8A3B28', dark: true, outfit: 'shades', air: ['ember', '#FF8A1F', 1.6] },
  { id: 'school', name: 'jelly school', trick: 'recess: they jump high', boss: ['Principal Plum', '#A98BFF'], ground: '#F3D9A4', floor: '#C98F55', tile: '#BE8249', rim: '#7A5236', dark: false, outfit: 'glasses', air: ['paper', '#FFFFFF', -.5] },
  { id: 'haunted', name: 'haunted night', trick: 'they turn into ghosts', boss: ['Count Grape', '#8B5CF6'], ground: '#1B1636', floor: '#4B4272', tile: '#423A66', rim: '#2E2752', dark: true, outfit: 'witch', air: ['wisp', '#A8F5E0', .4] },
];

const mats = new Map();
const mat = (color, extra) => {
  const k = color + JSON.stringify(extra || '');
  if (!mats.has(k)) mats.set(k, new THREE.MeshStandardMaterial({ color, roughness: .6, ...extra }));
  return mats.get(k);
};
const G = {
  ball: new THREE.SphereGeometry(1, 16, 12), cone: new THREE.ConeGeometry(1, 1, 12), cyl: new THREE.CylinderGeometry(1, 1, 1, 14),
  box: new THREE.BoxGeometry(1, 1, 1), rock: new THREE.IcosahedronGeometry(1, 0), ring: new THREE.TorusGeometry(1, .18, 8, 24),
};
function add(g, geo, color, x, y, z, sx, sy = sx, sz = sx, extra) {
  const m = new THREE.Mesh(G[geo], mat(color, extra)); m.position.set(x, y, z); m.scale.set(sx, sy, sz); g.add(m); return m;
}
const rand = (a, b) => a + Math.random() * (b - a);

const PROPS = {
  meadow(g, i) {
    if (i % 3 === 0) { add(g, 'cyl', '#9A6B3F', 0, .6, 0, .18, 1.2); add(g, 'ball', '#4FAE5A', 0, 1.6, 0, .85); add(g, 'ball', '#63C36A', .45, 1.3, .2, .55); }
    else if (i % 3 === 1) { add(g, 'cyl', '#3F8F4A', 0, .3, 0, .05, .6); for (let k = 0; k < 6; k++) add(g, 'ball', '#FFFFFF', Math.cos(k) * .2, .65, Math.sin(k) * .2, .16, .07, .16); add(g, 'ball', '#FFC940', 0, .7, 0, .13); }
    else for (let k = 0; k < 4; k++) add(g, 'cone', '#5DB355', rand(-.4, .4), .25, rand(-.3, .3), .09, .5);
  },
  forest(g, i) {
    if (i % 3 !== 2) { add(g, 'cyl', '#4A3426', 0, .7, 0, .22, 1.4); for (let k = 0; k < 3; k++) add(g, 'cone', ['#1E6B47', '#27805A', '#2F9466'][k], 0, 1.4 + k * .65, 0, 1 - k * .22, 1.1); }
    else { add(g, 'cyl', '#F1E3CF', 0, .3, 0, .18, .6); add(g, 'ball', '#E8455B', 0, .66, 0, .55, .32, .55); for (let k = 0; k < 4; k++) add(g, 'ball', '#FFFFFF', Math.cos(k * 1.6) * .3, .9, Math.sin(k * 1.6) * .3, .09, .04, .09); }
  },
  snow(g, i) {
    if (i % 3 === 0) { add(g, 'ball', '#FFFFFF', 0, .5, 0, .6); add(g, 'ball', '#FFFFFF', 0, 1.3, 0, .42); add(g, 'cone', '#FF8A2A', 0, 1.32, .55, .09, .4).rotation.x = Math.PI / 2; for (const x of [-.15, .15]) add(g, 'ball', '#2B2340', x, 1.45, .38, .06); }
    else if (i % 3 === 1) { add(g, 'cyl', '#6B4A33', 0, .3, 0, .16, .6); for (let k = 0; k < 3; k++) { add(g, 'cone', '#2F7D73', 0, .9 + k * .55, 0, .9 - k * .2, .9); add(g, 'cone', '#FFFFFF', 0, 1.2 + k * .55, 0, .42 - k * .1, .34); } }
    else { add(g, 'rock', '#BFE6FF', 0, .4, 0, .5, .8, .5, { roughness: .1 }); add(g, 'rock', '#DDF3FF', .5, .25, .2, .3, .5, .3, { roughness: .1 }); }
  },
  lava(g, i) {
    if (i % 3 === 0) { add(g, 'cyl', '#3E8E55', 0, .9, 0, .28, 1.8); add(g, 'ball', '#3E8E55', 0, 1.8, 0, .28); for (const s of [-1, 1]) { add(g, 'cyl', '#3E8E55', s * .45, .9 + s * .15, 0, .16, .55).rotation.z = Math.PI / 2; add(g, 'cyl', '#3E8E55', s * .68, 1.2 + s * .15, 0, .16, .65); } }
    else if (i % 3 === 1) { add(g, 'cone', '#3A1E22', 0, .7, 0, 1.1, 1.4); add(g, 'ball', '#FF6A1F', 0, 1.36, 0, .28, .14, .28, { emissive: '#FF5A00', emissiveIntensity: 1.2 }); }
    else { add(g, 'rock', '#7A3B30', 0, .35, 0, .6, .45, .55); add(g, 'ball', '#FF8A1F', .7, .03, .2, .45, .04, .3, { emissive: '#FF5A00', emissiveIntensity: 1 }); }
  },
  school(g, i) {
    if (i % 3 === 0) { add(g, 'box', '#A86F3E', 0, .75, 0, 1.5, .14, .9); for (const x of [-.65, .65]) for (const z of [-.35, .35]) add(g, 'cyl', '#5B5470', x, .35, z, .06, .7); add(g, 'ball', '#E8455B', .35, 1.0, 0, .17); }
    else if (i % 3 === 1) ['#E8455B', '#4A90E2', '#5FD6B0', '#FFC940'].forEach((c, k) => add(g, 'box', c, rand(-.08, .08), .11 + k * .2, rand(-.08, .08), .9, .18, .62).rotation.y = rand(-.3, .3));
    else { add(g, 'box', '#7A5236', 0, 1.1, 0, 2.1, 1.35, .12); add(g, 'box', '#2F6B52', 0, 1.1, .08, 1.9, 1.15, .02); for (let k = 0; k < 3; k++) add(g, 'box', '#FFFFFF', -.3 + k * .12, 1.4 - k * .28, .11, 1 - k * .2, .05, .01); }
  },
  haunted(g, i) {
    if (i % 3 === 0) { add(g, 'box', '#7C7699', 0, .5, 0, .75, 1, .22); add(g, 'cyl', '#7C7699', 0, 1, 0, .375, .22, .375).rotation.x = Math.PI / 2; add(g, 'box', '#3D3860', 0, .75, .13, .1, .42, .02); add(g, 'box', '#3D3860', 0, .83, .13, .32, .1, .02); }
    else if (i % 3 === 1) { add(g, 'ball', '#FF8A1F', 0, .42, 0, .55, .45, .55); add(g, 'cyl', '#4A7A3A', 0, .92, 0, .07, .2); for (const x of [-.18, .18]) add(g, 'cone', '#FFE066', x, .52, .52, .09, .14, .04, { emissive: '#FFC400' }); add(g, 'box', '#FFE066', 0, .28, .53, .3, .06, .04, { emissive: '#FFC400' }); }
    else { add(g, 'cyl', '#2A2140', 0, .9, 0, .16, 1.8); for (let k = 0; k < 4; k++) { const b = add(g, 'cyl', '#2A2140', (k % 2 ? .35 : -.35), 1.1 + k * .28, 0, .06, .8); b.rotation.z = k % 2 ? -.9 : .9; } }
  },
};

export function scenery(world, AW, AD) {
  const g = new THREE.Group(), w = WORLDS.find(x => x.id === world);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(160, 160), mat(w.ground, { roughness: .95 }));
  ground.rotation.x = -Math.PI / 2; ground.position.y = -.1; g.add(ground);
  const put = (i, x, z, s) => { const p = new THREE.Group(); PROPS[world](p, i); p.position.set(x, -.1, z); p.scale.setScalar(s); g.add(p); };
  const back = -AD / 2 - 1.6;
  for (let i = 0, x = -AW / 2 - 4; x <= AW / 2 + 4; x += 1.9, i++) put(i + (world === 'school' ? 2 : 0), x + rand(-.3, .3), back - (i % 2) * .9, rand(.8, 1.05));
  for (let i = 0, z = -AD / 2 + 1; z < AD / 2 + 6; z += 2.4, i++) for (const s of [-1, 1]) put(i + (s > 0 ? 1 : 0), s * (AW / 2 + 1.9 + rand(0, .8)), z, rand(.7, 1));
  for (let i = 0; i < 26; i++) put(i, rand(-22, 22), rand(-AD / 2 - 14, -AD / 2 - 4), rand(1, 1.5));
  return g;
}

/* weather: one instanced cloud of drifting bits */
export function weather(world) {
  const [kind, color, vy] = WORLDS.find(x => x.id === world).air;
  const geo = kind === 'petal' || kind === 'paper' ? new THREE.PlaneGeometry(.22, .14) : new THREE.SphereGeometry(kind === 'snow' ? .08 : .055, 8, 6);
  const m = new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide }), 110);
  m.frustumCulled = false;
  const bits = Array.from({ length: 110 }, () => ({ x: rand(-9, 9), y: rand(0, 8), z: rand(-11, 8), p: rand(0, 6), s: rand(.6, 1.4) }));
  const d = new THREE.Object3D();
  let t = 0;
  m.userData.step = dt => {
    t += dt;
    bits.forEach((b, i) => {
      b.y += vy * b.s * dt; if (b.y < 0) b.y += 8; if (b.y > 8) b.y -= 8;
      d.position.set(b.x + Math.sin(t * .8 + b.p) * .6, b.y, b.z + Math.cos(t * .6 + b.p) * .4);
      d.rotation.set(t * b.s + b.p, t * .7, b.p);
      d.scale.setScalar(kind === 'firefly' || kind === 'wisp' ? b.s * (.6 + Math.abs(Math.sin(t * 2 + b.p)) * .8) : b.s);
      d.updateMatrix(); m.setMatrixAt(i, d.matrix);
    });
    m.instanceMatrix.needsUpdate = true;
  };
  return m;
}
