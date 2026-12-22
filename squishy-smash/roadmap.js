/* Stage map as a real 3D world, built the way gem-arena builds its setting: noise-blended ground,
   instanced swaying grass, scalloped foliage, one soft sun with shadows, fog. Six biomes in a row,
   five stages each. Stage buttons are DOM, projected onto the 3D stepping pads. */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { WORLDS } from './worlds.js';

const N = 30, STEP = 4.4, SPAN = STEP * 5;
const COLS = ['#FF7FA6', '#FFC940', '#5FD6B0', '#A98BFF', '#6FC3FF'];
const KINDS = ['chick', 'bear', 'mochi', 'bunny', 'cat', 'frog'];
const TOP = .4; /* height of a stepping pad */
const at = i => new THREE.Vector3(Math.sin(i * .78 + .35) * 3.3, 0, -i * STEP);
const pathX = z => Math.sin(-z / STEP * .78 + .35) * 3.3;

/* per world: ground patches, grass, path, fog, drifting bits */
const BIOME = {
  meadow: { g: ['#86bd45', '#b4d65c'], grass: 1, path: '#f1d9a4', edge: '#b98d55', fog: '#cfe8b4', air: '#FFB7D0', sign: '#3E6E28' },
  forest: { g: ['#2c6a46', '#458a52'], grass: 1, path: '#c9ab7a', edge: '#6b4a33', fog: '#3d7a63', air: '#F6FF8A', sign: '#0D2E20' },
  snow: { g: ['#dcecf8', '#ffffff'], grass: .08, path: '#a9cfe8', edge: '#6f9fc4', fog: '#d8ecfa', air: '#FFFFFF', sign: '#2D6F96' },
  lava: { g: ['#8a3a2a', '#b35a35'], grass: .1, path: '#e9b272', edge: '#4a1c18', fog: '#a4503a', air: '#FFB03A', sign: '#8A2E16' },
  school: { g: ['#e3bd7c', '#f4d9a0'], grass: .14, path: '#d9764f', edge: '#8a4a32', fog: '#f6e2bd', air: '#FFFFFF', sign: '#7A5236' },
  haunted: { g: ['#2d2456', '#453877'], grass: .7, path: '#8b80b8', edge: '#1c1636', fog: '#2e255c', air: '#A8F5E0', sign: '#5B35C4' },
};
const IDS = WORLDS.map(w => w.id);

/* ---------- seeded noise (gem-arena) ---------- */
let seed = 7;
const rand = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
const DENSITY = 1.25;
const rnd = (a, b) => a + rand() * (b - a);
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const hash = (x, z) => { const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return s - Math.floor(s); };
function vnoise(x, z) {
  const xi = Math.floor(x), zi = Math.floor(z), xf = x - xi, zf = z - zi, u = xf * xf * (3 - 2 * xf), v = zf * zf * (3 - 2 * zf);
  const a = hash(xi, zi) + (hash(xi + 1, zi) - hash(xi, zi)) * u, b = hash(xi, zi + 1) + (hash(xi + 1, zi + 1) - hash(xi, zi + 1)) * u;
  return a + (b - a) * v;
}
const fbm = (x, z) => vnoise(x, z) * .6 + vnoise(x * 2.1 + 5, z * 2.1 + 9) * .3 + vnoise(x * 4.3, z * 4.3) * .1;
/* neighbouring worlds melt into each other: at any point, [world a, world b, how far into b].
   BLEND is the half-width of the transition, as a fraction of one world's depth. */
const BLEND = .38;
function mixAt(x, z) {
  const u = (-z + STEP / 2 + (fbm(x * .14, z * .14) - .5) * 7) / SPAN;
  const k = Math.round(u), t = clamp((u - k + BLEND) / (BLEND * 2));
  return [clamp(k - 1, 0, 5), clamp(k, 0, 5), t * t * (3 - 2 * t)];
}
/* for things that can't be half and half (a tree, a blade): dice roll between the two */
const zoneAt = (x, z) => { const [a, b, t] = mixAt(x, z); return rand() < t ? b : a; };
const blendHex = (x, z, key, out) => { const [a, b, t] = mixAt(x, z); return out.set(BIOME[IDS[a]][key]).lerp(TMP.set(BIOME[IDS[b]][key]), t); };
const TMP = new THREE.Color();

/* ---------- vertex-coloured parts ---------- */
function paint(g, top, bot = top) {
  g = g.index ? g.toNonIndexed() : g;
  g.deleteAttribute('uv');
  g.computeBoundingBox();
  const { min, max } = g.boundingBox, p = g.attributes.position, c = [], T = new THREE.Color(top), B = new THREE.Color(bot), t = new THREE.Color();
  for (let i = 0; i < p.count; i++) { t.copy(B).lerp(T, clamp((p.getY(i) - min.y) / (max.y - min.y || 1))); c.push(t.r, t.g, t.b); }
  g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
  return g;
}
function part(geo, color, x = 0, y = 0, z = 0, sx = 1, sy = sx, sz = sx, rz = 0, rx = 0) {
  geo.scale(sx, sy, sz); geo.rotateX(rx); geo.rotateZ(rz); geo.translate(x, y, z);
  return paint(geo, ...(Array.isArray(color) ? color : [color]));
}
const ball = (d = 2) => new THREE.IcosahedronGeometry(1, d);
const cyl = (a, b, h, n = 10) => new THREE.CylinderGeometry(a, b, h, n);
const cone = (r, h, n = 9) => new THREE.ConeGeometry(r, h, n);
const box = (x, y, z) => new THREE.BoxGeometry(x, y, z);

/* scalloped foliage: many small leaf blobs on an ellipsoid, normals from its centre (gem-arena) */
function blob(rx, ry, rz, top, bot, cx, cy, cz, n = 44, leaf = .34) {
  const geos = [], C = new THREE.Vector3(cx, cy, cz), ga = Math.PI * (3 - Math.sqrt(5));
  const add = g => {
    g = g.index ? g.toNonIndexed() : g; g.deleteAttribute('uv');
    const p = g.attributes.position, nr = [], col = [], T = new THREE.Color(top), B = new THREE.Color(bot), t = new THREE.Color(), v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).sub(C); v.set(v.x / rx, v.y / ry, v.z / rz).normalize(); nr.push(v.x, v.y, v.z);
      const k = clamp(v.y * .55 + .5); t.copy(B).lerp(T, k * k * (3 - 2 * k)); col.push(t.r, t.g, t.b);
    }
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nr, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); geos.push(g);
  };
  add(ball(2).scale(rx * .92, ry * .92, rz * .92).translate(cx, cy, cz));
  for (let i = 0; i < n; i++) {
    const y = 1 - (i / (n - 1)) * 1.7, r = Math.sqrt(1 - y * y), th = i * ga, s = leaf * rnd(.8, 1.2);
    add(ball(1).scale(s, s * .75, s).translate(cx + Math.cos(th) * r * rx * .95, cy + y * ry * .95, cz + Math.sin(th) * r * rz * .95));
  }
  return mergeGeometries(geos);
}
const leafTree = (top, bot, trunk) => mergeGeometries([
  part(cyl(.18, .34, 1.8, 7), trunk, 0, .9, 0),
  blob(1.35, 1.05, 1.3, top, bot, 0, 2.3, 0, 52, .36), blob(.8, .7, .8, top, bot, .85, 1.9, .3, 24, .28), blob(.75, .65, .75, top, bot, -.85, 1.95, -.2, 24, .28),
]);
const pine = (snow) => {
  const P = [part(cyl(.18, .26, .8, 7), '#6B4A33', 0, .4, 0)];
  [0, 1, 2].forEach(k => {
    P.push(part(cone(1.25 - k * .3, 1.35, 11), snow ? ['#4aa396', '#245c5a'] : ['#2f8a5e', '#14503a'], 0, 1.25 + k * .65, 0));
    if (snow) P.push(part(cone((1.25 - k * .3) * .55, .72, 11), ['#ffffff', '#dceefa'], 0, 1.6 + k * .65, 0));
  });
  return mergeGeometries(P);
};
const rock = (top, bot) => mergeGeometries([part(ball(0), [top, bot], 0, .3, 0, .75, .55, .65), part(ball(0), [top, bot], .65, .18, .25, .38, .34, .38)]);
const flower = (petal) => mergeGeometries([part(cyl(.03, .03, .4, 5), '#3F8F4A', 0, .2, 0),
  ...[0, 1, 2, 3, 4].map(k => part(ball(1), petal, Math.cos(k * 1.256) * .14, .42, Math.sin(k * 1.256) * .14, .11, .05, .11)), part(ball(1), '#FFC940', 0, .47, 0, .08)]);
const mushroom = () => mergeGeometries([part(cyl(.16, .22, .6, 8), '#F6E9D5', 0, .3, 0),
  part(new THREE.SphereGeometry(1, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), ['#ff6a7d', '#c22e47'], 0, .52, 0, .6, .48, .6),
  ...[[0, 1, 0], [.34, .86, .2], [-.3, .84, .26], [.1, .8, -.42]].map(([x, y, z]) => part(ball(1), '#FFF7EE', x, y, z, .09, .05, .09))]);
const snowman = () => mergeGeometries([part(ball(), ['#ffffff', '#cfe4f4'], 0, .55, 0, .65), part(ball(), ['#ffffff', '#dceefa'], 0, 1.42, 0, .45),
  part(cone(.09, .45), '#FF8A2A', 0, 1.42, .6, 1, 1, 1, 0, Math.PI / 2), part(ball(1), '#2B2340', -.16, 1.56, .4, .07), part(ball(1), '#2B2340', .16, 1.56, .4, .07),
  part(new THREE.TorusGeometry(.38, .1, 8, 18), '#E8455B', 0, 1.06, 0, 1, 1, 1, 0, Math.PI / 2)]);
const crystal = () => mergeGeometries([part(ball(0), ['#eafaff', '#7cc4ee'], 0, .6, 0, .34, .85, .34), part(ball(0), ['#eafaff', '#7cc4ee'], .45, .35, .15, .24, .55, .24, -.35), part(ball(0), ['#eafaff', '#7cc4ee'], -.42, .3, .1, .2, .45, .2, .4)]);
const cactus = () => mergeGeometries([part(new THREE.CapsuleGeometry(.28, 1.4, 4, 10), ['#5cb368', '#2f7a45'], 0, .95, 0),
  ...[-1, 1].flatMap(s => [part(new THREE.CapsuleGeometry(.15, .35, 4, 8), '#3f9455', s * .45, .85 + s * .2, 0, 1, 1, 1, Math.PI / 2), part(new THREE.CapsuleGeometry(.15, .5, 4, 8), '#4ca25d', s * .66, 1.18 + s * .2, 0)]),
  part(ball(1), '#FF7FA6', 0, 1.95, 0, .14)]);
const volcano = () => mergeGeometries([part(cyl(.8, 3, 3, 11), ['#6e2a22', '#3a1614'], 0, 1.5, 0), part(cyl(.72, .72, .12, 11), ['#ffd04a', '#ff7a1f'], 0, 3.02, 0),
  part(box(.3, 1.9, .08), ['#ffb02e', '#ff5a14'], -.2, 2.2, 1.62, 1, 1, 1, 0, -.63), part(box(.2, 1.2, .08), ['#ffb02e', '#ff5a14'], .55, 2.5, 1.4, 1, 1, 1, .2, -.63),
  ...[0, 1, 2].map(k => part(ball(1), ['#9c7b76', '#6e514d'], k * .45, 3.75 + k * .62, -k * .2, .4 + k * .14))]);
const schoolhouse = () => mergeGeometries([part(box(3, 1.7, 2), ['#FFF8EE', '#efdcc4'], 0, .85, 0), part(cyl(.02, 1.55, 1.15, 4).rotateY(Math.PI / 4), ['#f4768a', '#c2435a'], 0, 2.28, 0, 1.55, 1, 1.1),
  part(box(.6, 1, .08), '#A86E44', 0, .5, 1.02), ...[-1, 1].map(s => part(box(.55, .55, .08), ['#cbeeff', '#7fc4ef'], s * .95, .95, 1.02)),
  part(ball(), '#FFFFFF', 0, 1.82, 1.05, .28, .28, .1), part(cyl(.04, .04, 1.2, 6), '#5B5470', 1.2, 2.6, 0), part(box(.6, .35, .05), '#FFC940', 1.52, 3, 0)]);
const books = () => mergeGeometries([['#FF7FA6', 0, .14], ['#5FD6B0', .12, .4], ['#4A90E2', -.08, .66], ['#FFC940', .04, .92]].map(([c, x, y], k) => part(box(1.4 - k * .14, .24, .95 - k * .08).rotateY((k % 2 ? .22 : -.18)), c, x, y, 0)));
const pencil = () => mergeGeometries([part(cyl(.22, .22, 1.8, 6), ['#ffd95a', '#e8a81e'], 0, 1.15, 0), part(cone(.22, .42, 6), '#f0d0a8', 0, 2.26, 0), part(cone(.08, .16, 6), '#3A2233', 0, 2.45, 0), part(cyl(.23, .23, .28, 6), '#FF7FA6', 0, .14, 0)]);
const bareTree = () => mergeGeometries([part(cyl(.14, .34, 2.4, 7), ['#3d2f5e', '#1d1636'], 0, 1.2, 0),
  ...[[-.55, 1.7, .75], [.55, 2.05, -.8], [-.4, 2.45, .5], [.38, 2.7, -.45]].map(([x, y, r]) => part(cyl(.04, .1, 1.3, 5), '#32264f', x, y, 0, 1, 1, 1, r))]);
const pumpkin = () => mergeGeometries([...[0, 1, 2, 3, 4, 5].map(k => part(ball(2), ['#ff9d33', '#cc5208'], Math.cos(k * 1.047) * .24, .45, Math.sin(k * 1.047) * .24, .38, .45, .38)),
  part(cyl(.07, .1, .34, 6), '#4B7D3B', 0, .95, 0, 1, 1, 1, .25), ...[-1, 1].map(s => part(cone(.11, .2, 3), '#fff080', s * .2, .57, .59, 1, 1, .35)), part(box(.36, .08, .06), '#fff080', 0, .3, .6)]);
const grave = () => mergeGeometries([part(box(.9, 1, .28), ['#a49dc6', '#5f5888'], 0, .5, 0), part(cyl(.45, .45, .28, 16), '#a49dc6', 0, 1, 0, 1, 1, 1, 0, Math.PI / 2),
  part(box(.1, .5, .04), '#3D3860', 0, .85, .16), part(box(.34, .1, .04), '#3D3860', 0, .94, .16)]);

/* [geometry maker, count per world, min distance from the path, max, scale] */
const DECOR = {
  meadow: [[() => leafTree('#a9d44c', '#3f7a2a', '#7a5033'), 30, 3.6, 24, [.75, 1.15]], [() => blob(.8, .55, .75, '#b9dc58', '#4b8a30', 0, .4, 0, 34, .24), 26, 2.3, 14, [.6, 1.1]], [() => flower('#FFFFFF'), 70, 1.5, 9, [.8, 1.2]], [() => flower('#FF9FBE'), 50, 1.5, 9, [.8, 1.2]]],
  forest: [[() => pine(false), 80, 3.2, 24, [.8, 1.35]], [() => leafTree('#5ea862', '#154a35', '#4A3426'), 22, 4, 20, [.9, 1.25]], [mushroom, 30, 1.7, 9, [.45, .85]], [() => rock('#8fa592', '#4c6357'), 14, 2, 12, [.6, 1]]],
  snow: [[() => pine(true), 50, 3.3, 24, [.8, 1.3]], [snowman, 8, 2.6, 6.5, [.9, 1.15]], [crystal, 22, 2.1, 10, [.7, 1.3]], [() => mergeGeometries([part(ball(3), ['#ffffff', '#d3e6f6'], 0, 0, 0, 1.1, .3, .85), part(ball(3), ['#ffffff', '#d3e6f6'], .7, 0, .3, .6, .22, .5)]), 22, 2, 16, [.6, 1.2]]],
  lava: [[cactus, 26, 2.6, 12, [.7, 1.15]], [volcano, 7, 7.5, 20, [.8, 1.2]], [() => rock('#a85440', '#4a1c18'), 46, 1.9, 18, [.7, 1.6]]],
  school: [[() => leafTree('#ffc2d6', '#d96a94', '#8a5a3c'), 20, 4, 22, [.75, 1.05]], [schoolhouse, 4, 6.4, 9, [1, 1.1]], [books, 16, 2.3, 9, [.7, 1.1]], [pencil, 14, 2.2, 10, [.8, 1.15]], [() => flower('#C3AEFF'), 26, 1.6, 8, [.8, 1.1]]],
  haunted: [[bareTree, 34, 3, 22, [.8, 1.35]], [pumpkin, 30, 1.8, 10, [.65, 1.15]], [grave, 22, 2.4, 11, [.7, 1.05]], [() => blob(.8, .5, .75, '#6a58a8', '#231b47', 0, .35, 0, 28, .26), 20, 2.3, 16, [.7, 1.2]]],
};

const time = { value: 0 };
const PHONE = matchMedia('(pointer:coarse)').matches;

let NUBS = null;
function nubs() {
  if (NUBS) return NUBS;
  /* grass: short plump nubs (a low-poly dome), softly lit, gently swaying */
  const blade = new THREE.SphereGeometry(1, 9, 4, 0, Math.PI * 2, 0, Math.PI / 2), bp = blade.attributes.position, nr = blade.attributes.normal, bc = [];
  for (let i = 0; i < bp.count; i++) {
    const b = .84 + .28 * bp.getY(i); bc.push(b, b, b);
    const n = new THREE.Vector3().fromBufferAttribute(nr, i).multiplyScalar(.55); n.y += .45; n.normalize(); nr.setXYZ(i, n.x, n.y, n.z);
  }
  blade.setAttribute('color', new THREE.Float32BufferAttribute(bc, 3));
  const gm = new THREE.MeshLambertMaterial({ vertexColors: true });
  gm.onBeforeCompile = sh => {
    sh.uniforms.uT = time;
    sh.vertexShader = 'uniform float uT;\n' + sh.vertexShader
      .replace('#include <project_vertex>', `vec4 wpos=modelMatrix*instanceMatrix*vec4(transformed,1.);
        wpos.x+=sin(uT*1.9+wpos.x*.6+wpos.z*.35)*wpos.y*.14;
        vec4 mvPosition=viewMatrix*wpos; gl_Position=projectionMatrix*mvPosition;`);
  };
  return NUBS = { geo: blade, mat: gm };
}

/* the same countryside around a level's tray (and behind the main menu), so play looks like the map */
export const biome = i => BIOME[IDS[i]];
export const tick = t => { time.value = t; };
export function makeSetting(w, AW, AD) {
  seed = 11 + w * 17;
  const id = IDS[w], B = BIOME[id], group = new THREE.Group(), A = new THREE.Color(B.g[0]), C = new THREE.Color(B.g[1]), t = new THREE.Color();
  const M = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), taken = [];
  const patch = (x, z) => t.copy(A).lerp(C, clamp((fbm(x * .11, z * .11) - .3) * 1.8));
  const inTray = (x, z, m) => Math.abs(x) < AW / 2 + m && Math.abs(z) < AD / 2 + m;

  const gg = new THREE.PlaneGeometry(140, 140, 200, 200).rotateX(-Math.PI / 2), gp = gg.attributes.position, gc = [];
  for (let i = 0; i < gp.count; i++) { patch(gp.getX(i), gp.getZ(i)); gc.push(t.r, t.g, t.b); }
  gg.setAttribute('color', new THREE.Float32BufferAttribute(gc, 3));
  const ground = new THREE.Mesh(gg, new THREE.MeshLambertMaterial({ vertexColors: true }));
  ground.position.y = -.12; ground.receiveShadow = true; group.add(ground);

  const { geo, mat: gm } = nubs(), count = PHONE ? 7000 : 14000, grass = new THREE.InstancedMesh(geo, gm, count);
  let n = 0;
  for (let k = 0; k < count; k++) {
    const x = rnd(-26, 26), z = rnd(-30, 20);
    if (inTray(x, z, .9) || rand() > B.grass) continue;
    const wd = .17 * rnd(.8, 1.25), h = .09 + .38 * rand() ** 1.5; /* short and long mixed, all plump */
    M.compose(new THREE.Vector3(x, -.12, z), q.setFromAxisAngle(up, rnd(0, 6.28)), new THREE.Vector3(wd, h, wd));
    grass.setMatrixAt(n, M); grass.setColorAt(n, patch(x, z).multiplyScalar(rnd(.96, 1.08))); n++;
  }
  grass.count = n; grass.receiveShadow = true; if (n) group.add(grass);

  const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
  DECOR[id].forEach(([make, count, near, , [a, b]]) => {
    const big = near >= 2.6, total = count * 2, mesh = new THREE.InstancedMesh(make(), mat, total);
    let n = 0;
    for (let guard = 0; guard < total * 30 && n < total; guard++) {
      const x = rnd(-28, 28), z = rnd(-36, 20), rad = big ? 1.1 : .5;
      /* nothing on the tray, and nothing tall in front of it */
      if (inTray(x, z, big ? 2.8 : 1.5) || (big && z > AD / 2 && Math.abs(x) < AW / 2 + 4.5)) continue;
      if (taken.some(o => Math.hypot(o[0] - x, o[1] - z) < o[2] + rad)) continue;
      taken.push([x, z, rad]);
      const sc = rnd(a, b);
      M.compose(new THREE.Vector3(x, -.12, z), q.setFromAxisAngle(up, rnd(-.45, .45)), new THREE.Vector3(sc, sc, sc));
      mesh.setMatrixAt(n++, M);
    }
    mesh.count = n; mesh.castShadow = true; mesh.receiveShadow = true; if (n) group.add(mesh);
  });
  return group;
}

function buildScene() {
  seed = 7;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(BIOME.meadow.fog);
  scene.fog = new THREE.Fog(scene.background.clone(), 24, 58);
  scene.add(new THREE.HemisphereLight('#fff4ea', '#6d6a78', 1.9));
  const sun = new THREE.DirectionalLight('#fff0d4', 2.1);
  sun.castShadow = true; sun.shadow.mapSize.setScalar(PHONE ? 1024 : 2048);
  Object.assign(sun.shadow.camera, { left: -24, right: 24, top: 24, bottom: -24, near: 1, far: 80 });
  sun.shadow.bias = -.0006; sun.shadow.normalBias = .03;
  scene.add(sun, sun.target);

  const colors = IDS.map(id => BIOME[id].g.map(c => new THREE.Color(c)));
  const tone = new THREE.Color();
  const patch = (x, z, t) => {
    const [a, b, m] = mixAt(x, z), k = clamp((fbm(x * .11, z * .11) - .3) * 1.8);
    return t.copy(colors[a][0]).lerp(colors[a][1], k).lerp(tone.copy(colors[b][0]).lerp(colors[b][1], k), m);
  };
  const M = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), t = new THREE.Color();

  /* ground */
  const length = SPAN * 6 + 70, mid = -SPAN * 3 + 2;
  const gg = new THREE.PlaneGeometry(120, length, 240, Math.round(length * 2)).rotateX(-Math.PI / 2).translate(0, 0, mid);
  const gp = gg.attributes.position, gc = [];
  for (let i = 0; i < gp.count; i++) { patch(gp.getX(i), gp.getZ(i), t); gc.push(t.r, t.g, t.b); }
  gg.setAttribute('color', new THREE.Float32BufferAttribute(gc, 3));
  const ground = new THREE.Mesh(gg, new THREE.MeshLambertMaterial({ vertexColors: true }));
  ground.receiveShadow = true; scene.add(ground);

  const taken = [];
  /* water and lava pools */
  const pool = (w, color, glow, count) => {
    for (let k = 0, guard = 0; k < count && guard < 400; guard++) {
      const z = rnd(-(w + 1) * SPAN + 3, -w * SPAN - 2), x = pathX(z) + (rand() < .5 ? -1 : 1) * rnd(3, 6.5), r = rnd(1, 1.7);
      if (taken.some(o => Math.hypot(o[0] - x, o[1] - z) < o[2] + r * .7)) continue;
      const m = new THREE.Mesh(new THREE.CircleGeometry(r, 28).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color, emissive: glow || '#000', roughness: .15 }));
      m.position.set(x, .06, z); m.scale.z = .65; m.receiveShadow = true; scene.add(m);
      /* a soft bank around it, so it sits in the ground instead of on it */
      const bank = new THREE.Mesh(new THREE.TorusGeometry(r, .17, 8, 36).rotateX(Math.PI / 2), new THREE.MeshLambertMaterial({ color: w === 3 ? '#4a1c18' : w === 2 ? '#ffffff' : '#d9c48a' }));
      bank.position.set(x, .03, z); bank.scale.z = .65; bank.castShadow = bank.receiveShadow = true; scene.add(bank); taken.push([x, z, r + .2]); k++;
    }
  };
  pool(0, '#63c4ec', null, 3); pool(2, '#9fd8f7', null, 3); pool(3, '#ff8a1f', '#c23a00', 5);

  const { geo: blade, mat: gm } = nubs();
  /* one instanced mesh per world, so off-screen worlds are culled */
  const per = PHONE ? 5000 : 9000;
  IDS.forEach((id, w) => {
    const mesh = new THREE.InstancedMesh(blade, gm, w ? per : per * 1.5);
    let n = 0;
    for (let guard = 0; guard < per * (w ? 1 : 1.5); guard++) {
      const x = rnd(-22, 22), z = rnd(-(w + 1) * SPAN, -w * SPAN + (w ? 0 : 16));
      if (Math.abs(x - pathX(z)) < 1.25 + fbm(x, z) * .5) continue;
      const [ma, mb, mt] = mixAt(x, z), density = BIOME[IDS[ma]].grass * (1 - mt) + BIOME[IDS[mb]].grass * mt;
      if (rand() > density) continue;
      const s = Math.round(clamp(-z / STEP, 0, N - 1)), pad = at(s); /* keep the stepping pads clear */
      if (Math.hypot(x - pad.x, z - pad.z) < (s % 5 === 4 ? 1.85 : 1.35)) continue;
      if (taken.some(o => Math.hypot(o[0] - x, (o[1] - z) / .7) < o[2])) continue;
      const wd = .17 * rnd(.8, 1.25), h = .09 + .38 * rand() ** 1.5; /* short and long mixed, all plump */
      q.setFromAxisAngle(up, rnd(0, 6.28));
      M.compose(new THREE.Vector3(x, 0, z), q, new THREE.Vector3(wd, h, wd));
      mesh.setMatrixAt(n, M); mesh.setColorAt(n, patch(x, z, t).multiplyScalar(rnd(.96, 1.08))); n++;
    }
    mesh.count = n; mesh.receiveShadow = true;
    if (n) { mesh.computeBoundingSphere(); scene.add(mesh); }
  });

  /* props */
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
  IDS.forEach((id, w) => DECOR[id].forEach(([make, count, near, far, [a, b]]) => {
    const mesh = new THREE.InstancedMesh(make(), mat, Math.round(count * DENSITY));
    const big = near >= 3;
    let n = 0;
    for (let guard = 0; guard < count * 50 && n < Math.round(count * DENSITY); guard++) {
      const spill = SPAN * BLEND, z = rnd(-(w + 1) * SPAN - (w < 5 ? spill : 0), -w * SPAN + (w ? spill : 12)), side = rand() < .5 ? -1 : 1;
      /* lean toward the path so the middle of the screen is never bare */
      const x = pathX(z) + side * (near + (far - near) * rand() ** 1.5);
      if (Math.abs(x - pathX(z)) < near || Math.abs(x - pathX(z + 2.2)) < near * .85) continue;
      if (zoneAt(x, z) !== w) continue;
      const rad = big ? 1.1 : .5;
      if (taken.some(o => Math.hypot(o[0] - x, o[1] - z) < o[2] + rad)) continue;
      taken.push([x, z, rad]);
      const sc = rnd(a, b);
      q.setFromAxisAngle(up, rnd(-.45, .45));
      M.compose(new THREE.Vector3(x, 0, z), q, new THREE.Vector3(sc, sc, sc));
      mesh.setMatrixAt(n++, M);
    }
    mesh.count = n; mesh.castShadow = true; mesh.receiveShadow = true;
    if (n) { mesh.computeBoundingSphere(); scene.add(mesh); }
  }));

  /* drifting bits */
  const bits = IDS.map((id, w) => {
    const pts = [];
    for (let k = 0; k < 70; k++) pts.push(rnd(-11, 11), rnd(.4, 5), rnd(-(w + 1) * SPAN, -w * SPAN));
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    const p = new THREE.Points(g, new THREE.PointsMaterial({ color: BIOME[id].air, size: id === 'snow' ? .16 : .12, transparent: true, opacity: .9 }));
    scene.add(p); return p;
  });

  return { scene, sun, bits };
}

/* ---------- the road ---------- */
function ribbon(curve, from, to, width, y, color) {
  const n = Math.max(2, Math.round((to - from) * 500)), pos = [], col = [], idx = [], p = new THREE.Vector3(), d = new THREE.Vector3(), c = new THREE.Color();
  for (let i = 0; i <= n; i++) {
    const u = from + (to - from) * i / n;
    curve.getPoint(u, p); curve.getTangent(u, d);
    const nx = -d.z, nz = d.x, l = Math.hypot(nx, nz), w = width / 2;
    pos.push(p.x + nx / l * w, y, p.z + nz / l * w, p.x - nx / l * w, y, p.z - nz / l * w);
    color(p.x, p.z, c);
    col.push(c.r, c.g, c.b, c.r, c.g, c.b);
    if (i < n) { const a = i * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
  }
  const g = new THREE.BufferGeometry(); g.setIndex(idx);
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }));
  m.receiveShadow = true;
  return m;
}
function buildRoad(open) {
  const road = new THREE.Group();
  const curve = new THREE.CatmullRomCurve3(Array.from({ length: N + 2 }, (_, i) => at(i - 1)), false, 'centripetal');
  road.add(ribbon(curve, 1 / (N + 1), N / (N + 1), 1.75, .09, (x, z, c) => blendHex(x, z, 'edge', c)), ribbon(curve, 1 / (N + 1), N / (N + 1), 1.35, .11, (x, z, c) => blendHex(x, z, 'path', c)));
  if (open > 1) road.add(ribbon(curve, 1 / (N + 1), Math.min(open, N) / (N + 1), .4, .13, (x, z, c) => c.set('#FFC83D')));
  for (let i = 0; i < N; i++) {
    const boss = i % 5 === 4, r = boss ? 1.5 : 1.02, b = BIOME[IDS[i / 5 | 0]], p = at(i);
    const g = mergeGeometries([part(cyl(r, r * 1.14, .3, 28), b.edge, 0, .15, 0), part(cyl(r * .8, r * .84, .12, 28), i < open ? (boss ? '#FFC83D' : '#FFF8EE') : '#b9b2bd', 0, .34, 0)]);
    const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true }));
    m.position.copy(p); m.castShadow = m.receiveShadow = true; road.add(m);
  }
  return road;
}

/* ---------- view ---------- */
let V = null;
const starSvg = on => `<svg class="${on ? 'on' : 'off'}" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.4l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.3l-5.9 3.1 1.2-6.5-4.8-4.6 6.6-.9z"/></svg>`;

function createView(box) {
  box.innerHTML = '<div class="m3d"><div class="m3d-view"><canvas></canvas><div class="m3d-ui"></div></div></div>';
  const el = box.firstChild, view = el.firstChild, canvas = view.firstChild, ui = view.lastChild;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const camera = new THREE.PerspectiveCamera(34, 1, 1, 120);
  const v = { box, el, view, ui, renderer, camera, ...buildScene(), road: null, dolls: null, nodes: [], signs: [], envMap: new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), .04).texture, w: 0, h: 0, len: 0, dist: 20, raf: 0, open: 1, jump: true };

  for (let i = 0; i < N; i++) { const b = document.createElement('button'); ui.append(b); v.nodes.push({ el: b, i, pos: at(i), s: i % 5 === 4 ? 1.15 : .86 }); }
  WORLDS.forEach((w, i) => {
    const d = document.createElement('div'); d.className = 'rm-sign'; ui.append(d);
    /* sits between the first two stages of its world, on the side the road leaves free */
    const z = -(i * SPAN + STEP * .5), side = pathX(z) > 0 ? -1 : 1;
    v.signs.push({ el: d, pos: new THREE.Vector3(pathX(z) + side * 4.2, 1.2, z), side });
  });

  const tmp = new THREE.Vector3(), fog = new THREE.Color();
  const place = o => {
    tmp.copy(o.pos).project(camera);
    const x = (tmp.x + 1) / 2 * v.w, y = (1 - tmp.y) / 2 * v.h, on = y > -120 && y < v.h + 120;
    o.el.style.visibility = on ? '' : 'hidden';
    return on && [x, y];
  };
  const aim = z => {
    const p = .9; /* camera pitch */
    camera.position.set(0, Math.sin(p) * v.dist, z + Math.cos(p) * v.dist);
    camera.lookAt(0, 0, z); camera.updateMatrixWorld();
  };
  const layout = () => {
    const w = box.clientWidth, h = box.clientHeight;
    if (!w || !h) return false;
    if (w === v.w && h === v.h && !v.jump) return true;
    v.w = w; v.h = h;
    renderer.setSize(w, h, false);
    camera.aspect = w / h; camera.updateProjectionMatrix();
    /* phones: far enough that the whole road width fits; wide screens: close enough to feel big */
    v.dist = Math.max(h > w ? 27 : 29, 5.3 / (Math.tan(17 * Math.PI / 180) * camera.aspect));
    scene_fog(v.dist);
    aim(0);
    const a = tmp.set(0, 0, 0).project(camera).y, b = tmp.set(0, 0, -STEP).project(camera).y;
    v.len = Math.round((b - a) / 2 * h * (N - 1));
    view.style.height = h + 'px'; el.style.height = h + v.len + 'px';
    if (v.jump) { box.scrollTop = v.len * (1 - (Math.min(v.open, N) - 1) / (N - 1)); v.jump = false; }
    return true;
  };
  const scene_fog = d => { v.scene.fog.near = d + 6; v.scene.fog.far = d + 38; camera.far = d + 70; camera.updateProjectionMatrix(); };

  const frame = now => {
    v.raf = 0;
    if (!box.clientHeight || !layout()) return; /* map closed: stop drawing */
    v.raf = requestAnimationFrame(frame);
    const k = v.len ? clamp(box.scrollTop / v.len) : 0;
    const stage = (1 - k) * (N - 1), z = -stage * STEP;
    time.value = now / 1000;
    aim(z);
    const here = clamp((stage + .5) / 5 - .5, 0, 5), i0 = Math.floor(here), i1 = Math.min(5, i0 + 1);
    fog.set(BIOME[IDS[i0]].fog).lerp(tmp2.set(BIOME[IDS[i1]].fog), here - i0);
    v.scene.background.copy(fog); v.scene.fog.color.copy(fog);
    v.sun.position.set(-9, 18, z + 9); v.sun.target.position.set(0, 0, z - 3);
    v.bits.forEach((p, i) => { p.position.set(Math.sin(time.value * .5 + i) * .7, Math.sin(time.value * .9 + i) * .3, 0); });
    renderer.render(v.scene, camera);
    for (const n of v.nodes) {
      const { s, i } = n, boss = i % 5 === 4;
      /* the button spans from just above the head to the front lip of the pad */
      const head = place({ el: n.el, pos: head3.set(n.pos.x, TOP + s * (boss ? 2.6 : 2.3), n.pos.z - s * .3) });
      if (!head) continue;
      const foot = head3.set(n.pos.x, TOP, n.pos.z + (boss ? 1.45 : 1.05)).project(camera);
      const fy = (1 - foot.y) / 2 * v.h, h = fy - head[1];
      n.el.style.left = head[0] + 'px'; n.el.style.top = head[1] + 'px';
      if (n.next) { /* keep the play button on screen when its pad is near an edge */
        const chip = n.el.querySelector('.rm-num'), half = chip.offsetWidth * .54 + 8;
        chip.style.translate = clamp(head[0], half, v.w - half) - head[0] + 'px';
      } n.el.style.height = h + 'px'; n.el.style.width = h * .85 + 'px';
      const d = v.dolls.children[i];
      if (n.alive) {
        const t = time.value * (n.next ? 5 : 2) + i, hop = n.next ? Math.abs(Math.sin(t)) * .45 : 0, sq = Math.sin(t * (n.next ? 2 : 1)) * .03;
        d.position.y = TOP + s * .82 + hop; d.scale.set(s * (1 - sq), s * (1 + sq), s * (1 - sq));
      }
    }
    if (v.halo) { const k = 1 + Math.sin(time.value * 4) * .07; v.halo.scale.set(k, 1, k); }
    for (const s of v.signs) {
      const p = place(s); if (!p) continue;
      const half = s.el.offsetWidth / 2;
      s.el.style.left = clamp(p[0], half + 12, v.w - half - 12) + 'px'; s.el.style.top = p[1] + 'px';
    }
  };
  const tmp2 = new THREE.Color(), head3 = new THREE.Vector3();
  v.start = () => { if (!v.raf) v.raf = requestAnimationFrame(frame); };
  new ResizeObserver(() => v.start()).observe(box);
  return v;
}

export function renderRoadmap(container, starsMap, openStage, makeDoll) {
  V ||= createView(container);
  V.open = openStage; V.jump = true;
  if (V.road) { V.scene.remove(V.road); V.road.traverse(o => { o.geometry?.dispose(); o.material?.dispose(); }); }
  V.road = buildRoad(openStage); V.scene.add(V.road);

  if (V.dolls) V.scene.remove(V.dolls); /* geometry is shared with the game, so nothing to dispose */
  V.dolls = new THREE.Group(); V.scene.add(V.dolls); V.halo = null;

  V.nodes.forEach((node, i) => {
    const { el, s: size } = node, n = i + 1, w = WORLDS[i / 5 | 0], st = starsMap[n] || 0, boss = i % 5 === 4;
    const locked = n > openStage, next = n === openStage && !st;
    const col = locked ? '#CFC7D4' : boss ? w.boss[1] : COLS[n % 5];
    const doll = makeDoll(col, { kind: boss ? 'mochi' : KINDS[i % 6], sleep: locked, boss, envMap: V.envMap });
    doll.position.copy(node.pos).setY(TOP + size * .82); doll.scale.setScalar(size); V.dolls.add(doll);
    node.alive = !locked; node.next = next;
    if (next) {
      V.halo = new THREE.Mesh(new THREE.TorusGeometry(boss ? 1.7 : 1.3, .12, 10, 48).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#FFE070' }));
      V.halo.position.copy(node.pos).setY(.16); V.road.add(V.halo);
    }
    el.className = `rm-node${boss ? ' boss' : ''}${locked ? ' locked' : ''}${next ? ' next' : ''}`;
    el.dataset.n = n; el.disabled = locked; el.setAttribute('aria-label', 'stage ' + n);
    el.innerHTML = `<b class="rm-num">${n}${st ? `<span class="rm-stars">${[1, 2, 3].map(s => starSvg(s <= st)).join('')}</span>` : ''}</b>`;
  });
  /* the stage you are on wears its own play button */
  if (!starsMap[openStage]) V.nodes[openStage - 1].el.innerHTML = `<b class="rm-num"><i class="go"></i>stage ${openStage}</b>`;
  V.signs.forEach(({ el }, i) => {
    let total = 0;
    for (let s = 1; s <= 5; s++) total += starsMap[i * 5 + s] || 0;
    el.style.background = BIOME[IDS[i]].sign;
    el.innerHTML = `<strong>${WORLDS[i].name}</strong><small>${WORLDS[i].trick}</small><span class="rm-pill">${total}/15 ★</span>`;
  });
  V.start();
}
