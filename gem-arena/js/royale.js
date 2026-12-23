'use strict';
/* ================= Gem Arena — Solo Battle Royale (Bullet Echo style) =================
   Pick 1 hero (no mid-match switching), loot tiered upgrades in a walled Facet Academy courtyard,
   track rivals via soft dusk vision cone + footstep/combat sound ripples, outlast the shrinking
   ring of fire, and optionally assign exact bot opponents or toggle AI autopilot test mode. */

const BR_ARENA = 34;
const BR_HERO = {
  sword:   { name: 'Kael', role: 'Ambusher',  hp: 135, visRange: 11.8, visArc: 1.02, atkRange: 3.2,  speed: 7.5, el: 'fire',   col: '#f472b6' },
  bow:     { name: 'Wren', role: 'Sniper',    hp: 105, visRange: 18.2, visArc: 0.48, atkRange: 15.5, speed: 7.2, el: 'nature', col: '#35c9e2' },
  support: { name: 'Sol',  role: 'Tactician', hp: 125, visRange: 14.2, visArc: 0.84, atkRange: 3.1,  speed: 7.3, el: 'gem',    col: '#a78bfa' },
};
const BR_TIERS = [
  null,
  { name: 'Green',  hex: 0x5fd3a5, css: '#5fd3a5' },
  { name: 'Blue',   hex: 0x5cc8ff, css: '#5cc8ff' },
  { name: 'Purple', hex: 0xc084fc, css: '#c084fc' },
];
const BR_LOOT_VAL = {
  armor: [0, 30, 55, 85],
  power: [1, 1.18, 1.36, 1.56],
  visor: [1, 1.18, 1.34, 1.50],
  boots: [1, 1.12, 1.22, 1.34],
};
const BR_LOOT_META = {
  armor:  { label: 'Armor',  color: 0x5cc8ff },
  power:  { label: 'Power',  color: 0xff5a72 },
  visor:  { label: 'Visor',  color: 0x35c9e2 },
  boots:  { label: 'Speed',  color: 0xf5c76b },
  medkit: { label: 'Medkit', color: 0x75ff9a },
  ult:    { label: 'Ult',    color: 0xc084fc },
};
const BR_PHASES = [
  { wait: 16, shrink: 20, r: 24, dps: 6 },
  { wait: 12, shrink: 18, r: 14, dps: 10 },
  { wait: 10, shrink: 16, r: 6,  dps: 14 },
  { wait: 8,  shrink: 14, r: 0,  dps: 20 },
];

const BR = {
  on: false,
  roster: { sword: 3, bow: 3, support: 3 },
  guardiansOn: true,
  autoPlay: false,
  walls: [],        /* [{ x, z, hw, hd, h }] */
  mapGroup: null,
  fogGroup: null,
  visMesh: null,
  beamMesh: null,
  atkMesh: null,
  veilMesh: null,
  stormGroup: null,
  stormRing: null,
  stormWall: null,
  nextRing: null,
  loot: [],         /* [{ id, kind, tier, x, z, mesh, ring, t }] */
  ripples: [],      /* [{ x, z, r0, r1, t, life, mesh, col, combat }] */
  bots: [],         /* subset of enemies with e.isBot = true */
  botProjs: [],     /* [{ x, z, vx, vz, t, dmg, el, owner, m }] */
  gear: { armor: 0, power: 0, visor: 0, boots: 0 },
  maxGuard: 0,
  totalFighters: 10,
  aliveCount: 10,
  botKills: 0,
  lootPicked: 0,
  ended: false,
  placed: 0,
  storm: { cx: 0, cz: 0, r: 38, startR: 38, targetR: 38, phase: 0, timer: 16, shrinking: false, dps: 6, burnAcc: 0 },
  stepAcc: 0,
  mouseAim: null,   /* { x, z, t } */
  botAI: { goal: null, strafe: 1, strafeT: 0, stuckT: 0, lastX: 0, lastZ: 0 },
  feed: [],
  minimapTick: 0,
};

/* ---- Helpers: wall collision, segment intersection, raycasting, vision ---- */
function brWallPush(ent, rad) {
  const lim = BR_ARENA - rad - 0.6;
  ent.x = clamp(ent.x, -lim, lim);
  ent.z = clamp(ent.z, -lim, lim);
  for (const w of BR.walls) {
    const dx = ent.x - w.x, dz = ent.z - w.z;
    const ox = w.hw + rad - Math.abs(dx);
    const oz = w.hd + rad - Math.abs(dz);
    if (ox > 0 && oz > 0) {
      if (ox < oz) ent.x += (dx < 0 ? -1 : 1) * ox;
      else ent.z += (dz < 0 ? -1 : 1) * oz;
    }
  }
}

function brPointInWall(x, z, pad = 0.25) {
  if (Math.abs(x) > BR_ARENA - pad - 0.6 || Math.abs(z) > BR_ARENA - pad - 0.6) return true;
  for (const w of BR.walls) {
    if (Math.abs(x - w.x) < w.hw + pad && Math.abs(z - w.z) < w.hd + pad) return true;
  }
  return false;
}

function brSegHitAABB(x1, z1, x2, z2, minX, maxX, minZ, maxZ) {
  const dx = x2 - x1, dz = z2 - z1;
  let t0 = 0, t1 = 1;
  for (const [p, q] of [[-dx, x1 - minX], [dx, maxX - x1], [-dz, z1 - minZ], [dz, maxZ - z1]]) {
    if (Math.abs(p) < 1e-7) {
      if (q < 0) return null;
    } else {
      const r = q / p;
      if (p < 0) { if (r > t1) return null; if (r > t0) t0 = r; }
      else { if (r < t0) return null; if (r < t1) t1 = r; }
    }
  }
  return t0;
}

function brHasLOS(x1, z1, x2, z2) {
  for (const w of BR.walls) {
    const hit = brSegHitAABB(x1, z1, x2, z2, w.x - w.hw, w.x + w.hw, w.z - w.hd, w.z + w.hd);
    if (hit !== null && hit > 0.001 && hit < 0.999) return false;
  }
  return true;
}

function brRayDist(ox, oz, dx, dz, maxD) {
  let best = maxD;
  const x2 = ox + dx * maxD, z2 = oz + dz * maxD;
  /* Clip against outer arena walls */
  const bHit = brSegHitAABB(ox, oz, x2, z2, -BR_ARENA, BR_ARENA, -BR_ARENA, BR_ARENA);
  for (const w of BR.walls) {
    const t = brSegHitAABB(ox, oz, x2, z2, w.x - w.hw, w.x + w.hw, w.z - w.hd, w.z + w.hd);
    if (t !== null && t * maxD < best) best = t * maxD;
  }
  if (bHit === null) return Math.min(best, maxD);
  return best;
}

function brVisProfile(cls = G.cls, visorTier = BR.gear.visor) {
  const h = BR_HERO[cls] || BR_HERO.sword;
  const mult = BR_LOOT_VAL.visor[visorTier] || 1;
  return { range: h.visRange * mult, arc: h.visArc * (1 + 0.05 * visorTier), close: 2.7 };
}

function brInVision(x, z, ox = P.x, oz = P.z, face = P.face, prof = brVisProfile()) {
  const dx = x - ox, dz = z - oz, d = Math.hypot(dx, dz);
  if (d > prof.range) return false;
  if (d <= prof.close) return brHasLOS(ox, oz, x, z);
  if (angDiff(face, Math.atan2(dx, dz)) > prof.arc) return false;
  return brHasLOS(ox, oz, x, z);
}

function brPowerMult() { return BR.on ? (BR_LOOT_VAL.power[BR.gear.power] || 1) : 1; }
function brBootsMult() { return BR.on ? (BR_LOOT_VAL.boots[BR.gear.boots] || 1) : 1; }
function brRangeMult() { return BR.on ? (BR_LOOT_VAL.visor[BR.gear.visor] || 1) : 1; }

/* ---- Walled Facet Academy Courtyard Map (reuses academy.js craft & palettes) ---- */
function brBuildMap() {
  if (BR.mapGroup) return;
  const Y = new THREE.Vector3(0, 1, 0), ONE = new THREE.Vector3(1, 1, 1), W = 0.14;
  const mats = {
    stone:  gemMat('#f1e4c4', '#b9a07a', 0.35),
    stoneD: gemMat('#d9c7a0', '#9c855f', 0.30),
    roof:   gemMat('#eb9a80', '#a9503f', 0.50),
    trim:   gemMat('#d9bc8c', '#9a7f55', 0.35),
    dark:   gemMat('#6f5b4b', '#3a2e26', 0.15),
    gold:   gemMat('#fbd36f', '#b9801e', 1.00),
    teal:   gemMat('#74cdb9', '#2f7d70', 0.35),
    rose:   gemMat('#f3a0ab', '#b04a60', 0.35),
    hedge:  gemMat('#5aa858', '#2a5a2c', 0.25),
    path:   gemMat('#c9b68a', '#9e8b62', 0.10),
  };
  const fill = {}, out = [], M = new THREE.Matrix4(), Q = new THREE.Quaternion();
  const put = (m, geo, og, x, y, z, ry = 0) => {
    M.compose(new THREE.Vector3(x, y, z), Q.setFromAxisAngle(Y, ry), ONE);
    (fill[m] = fill[m] || []).push(geo.applyMatrix4(M));
    if (og) out.push(og.applyMatrix4(M));
  };
  const box = (m, w, h, d, x, y, z, ry = 0, ol = true) =>
    put(m, new THREE.BoxGeometry(w, h, d), ol && new THREE.BoxGeometry(w + 2 * W, h + 2 * W, d + 2 * W), x, y + h / 2, z, ry);
  const cyl = (m, r, h, x, y, z, seg = 10, rt = r) =>
    put(m, new THREE.CylinderGeometry(rt, r, h, seg), new THREE.CylinderGeometry(rt + W, r + W, h + 2 * W, seg), x, y + h / 2, z);
  const cone = (m, r, h, x, y, z, seg = 10, ry = 0) =>
    put(m, new THREE.ConeGeometry(r, h, seg), new THREE.ConeGeometry(r + W * 1.4, h + W * 2.2, seg), x, y + h / 2, z, ry);

  BR.walls = [];
  const addWall = (x, z, w, d, h = 2.6, mat = 'stone', cap = 'trim') => {
    BR.walls.push({ x, z, hw: w / 2, hd: d / 2, h });
    box(mat, w, h, d, x, 0, z);
    if (cap) box(cap, w + 0.25, 0.28, d + 0.25, x, h, z, 0, false);
  };

  /* Outer crenellated academy perimeter wall at +-34.6 */
  const R = BR_ARENA + 0.6;
  for (const [ax, az] of [[0, -1], [0, 1], [-1, 0], [1, 0]]) {
    const alongX = ax === 0;
    for (let t = -R; t < R; t += 6.8) {
      const cx = alongX ? t + 3.4 : ax * R;
      const cz = alongX ? az * R : t + 3.4;
      box('stone', alongX ? 6.8 : 1.4, 2.2, alongX ? 1.4 : 6.8, cx, 0, cz);
    }
    for (let t = -R; t <= R; t += 11.4) {
      const px = alongX ? t : ax * R;
      const pz = alongX ? az * R : t;
      box('trim', 2.0, 3.3, 2.0, px, 0, pz);
      cone('gold', 0.55, 0.9, px, 3.3, pz, 4, Math.PI / 4);
    }
  }
  /* Corner watchtowers outside the walls */
  for (const [tx, tz] of [[-R - 2.5, -R - 2.5], [R + 2.5, -R - 2.5], [-R - 2.5, R + 2.5], [R + 2.5, R + 2.5]]) {
    cyl('stone', 3.0, 13, tx, 0, tz, 10);
    cyl('trim', 3.5, 0.8, tx, 12.6, tz, 10);
    cone('roof', 4.0, 4.6, tx, 13.1, tz, 10);
    cone('gold', 0.45, 1.3, tx, 17.7, tz, 6);
  }
  /* Academy halls framing the back north & west vistas */
  box('stone', 18, 9, 8, -14, 0, -R - 8); cone('roof', 11.5, 4.2, -14, 9, -R - 8, 4, Math.PI / 4);
  box('stone', 16, 8, 8, 14, 0, -R - 8);  cone('roof', 10.5, 3.8, 14, 8, -R - 8, 4, Math.PI / 4);
  box('stone', 8, 8.5, 18, -R - 8, 0, -10); cone('roof', 11.5, 4.0, -R - 8, 8.5, -10, 4, Math.PI / 4);

  /* ---- Central Crown Courtyard (4 L-brackets forming 4 tactical gates around center vault) ---- */
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      addWall(sx * 7.8, sz * 6.0, 1.8, 5.2, 2.9, 'stone', 'trim');
      addWall(sx * 6.0, sz * 7.8, 5.2, 1.8, 2.9, 'stone', 'trim');
      cone('gold', 0.48, 0.95, sx * 7.8, 3.18, sz * 7.8, 4, Math.PI / 4);
    }
  }
  /* Central stone floor cross paths */
  box('path', 4.2, 0.05, 58, 0, 0, 0, 0, false);
  box('path', 58, 0.05, 4.2, 0, 0, 0, 0, false);
  cyl('path', 6.4, 0.06, 0, 0, 0, 16);

  /* ---- 4 Tactical Quadrants (cover, hallways, corner-peek rooms) ---- */
  /* NW Library Ruins */
  addWall(-20, -18, 9.0, 1.8, 2.8, 'stone', 'trim');
  addWall(-24, -13, 1.8, 9.0, 2.8, 'stone', 'trim');
  addWall(-15, -24, 1.8, 7.0, 2.6, 'stoneD', 'trim');
  addWall(-16, -12, 4.2, 2.0, 2.4, 'hedge', null);

  /* NE Training Yard */
  addWall(20, -18, 9.0, 1.8, 2.8, 'stone', 'trim');
  addWall(24, -13, 1.8, 9.0, 2.8, 'stone', 'trim');
  addWall(15, -24, 1.8, 7.0, 2.6, 'stoneD', 'trim');
  addWall(16, -12, 4.2, 2.0, 2.4, 'hedge', null);

  /* SW Hedge Labyrinth */
  addWall(-20, 18, 9.5, 2.0, 2.5, 'hedge', null);
  addWall(-24, 12, 2.0, 9.0, 2.5, 'hedge', null);
  addWall(-14, 24, 1.8, 7.5, 2.6, 'stone', 'trim');
  addWall(-15, 12, 4.5, 1.8, 2.7, 'stoneD', 'trim');

  /* SE Cloister Pillars & Walls */
  addWall(20, 18, 9.5, 1.8, 2.8, 'stone', 'trim');
  addWall(24, 12, 1.8, 9.0, 2.8, 'stone', 'trim');
  addWall(14, 24, 2.0, 7.5, 2.5, 'hedge', null);
  addWall(15, 12, 4.5, 1.8, 2.7, 'stoneD', 'trim');

  /* Mid-lane cover walls & flank choke pillars */
  for (const [x, z, w, d, m] of [
    [0, -21, 7.6, 1.8, 'stoneD'],
    [0,  21, 7.6, 1.8, 'stoneD'],
    [-21, 0, 1.8, 7.6, 'hedge'],
    [ 21, 0, 1.8, 7.6, 'hedge'],
    [-12, -2, 2.2, 2.2, 'trim'],
    [ 12,  2, 2.2, 2.2, 'trim'],
    [-2, -13, 2.2, 2.2, 'trim'],
    [ 2,  13, 2.2, 2.2, 'trim'],
  ]) {
    addWall(x, z, w, d, 2.5, m, m === 'hedge' ? null : 'trim');
  }

  /* Decorative banners on inner courtyard walls */
  for (const [bx, bz, col] of [[-7.8, -4.5, 'rose'], [7.8, -4.5, 'teal'], [-7.8, 4.5, 'teal'], [7.8, 4.5, 'rose']]) {
    box(col, 0.2, 2.1, 1.1, bx + (bx < 0 ? 1.0 : -1.0), 0.7, bz, 0, false);
  }

  const g = new THREE.Group();
  for (const k in fill) {
    const m = new THREE.Mesh(mergeGeometries(fill[k].map(geo => geo.index ? geo.toNonIndexed() : geo), false), mats[k]);
    m.castShadow = k !== 'path';
    m.receiveShadow = true;
    g.add(m);
  }
  const ol = new THREE.Mesh(
    mergeGeometries(out.map(geo => geo.index ? geo.toNonIndexed() : geo), false),
    new THREE.MeshBasicMaterial({ color: 0x1c1315, side: THREE.BackSide })
  );
  g.add(ol);
  g.visible = false;
  scene.add(g);
  BR.mapGroup = g;
}

/* ---- Stencil Soft Dusk Vision Cone + Attack Arc ---- */
const BR_RAYS = 76;
function brBuildFog() {
  if (BR.fogGroup) return;
  const g = new THREE.Group();

  const mkFanGeo = n => {
    const pos = new Float32Array((n + 2) * 3);
    const ix = [];
    for (let i = 1; i <= n; i++) ix.push(0, i, i + 1);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setIndex(ix);
    return geo;
  };

  /* 1. Stencil writer: stamps bit 2 (0x02) where the hero can see (never collides with bit 1 outlines) */
  const visGeo = mkFanGeo(BR_RAYS);
  const visMat = new THREE.MeshBasicMaterial({
    colorWrite: false, depthWrite: false, side: THREE.DoubleSide,
    stencilWrite: true, stencilRef: 2, stencilWriteMask: 2, stencilFuncMask: 2,
    stencilFunc: THREE.AlwaysStencilFunc, stencilZPass: THREE.ReplaceStencilOp,
  });
  const visMesh = new THREE.Mesh(visGeo, visMat);
  visMesh.frustumCulled = false;
  visMesh.renderOrder = 18;
  g.add(visMesh);

  /* 2. Soft illuminated flashlight beam tint inside the cone */
  const beamMat = new THREE.MeshBasicMaterial({
    color: 0xfff3d4, transparent: true, opacity: 0.13, depthWrite: false, side: THREE.DoubleSide, toneMapped: false,
  });
  const beamMesh = new THREE.Mesh(visGeo, beamMat);
  beamMesh.frustumCulled = false;
  beamMesh.renderOrder = 19;
  g.add(beamMesh);

  /* 3. Subtle crimson weapon attack-reach wedge inside the cone */
  const atkGeo = mkFanGeo(36);
  const atkMat = new THREE.MeshBasicMaterial({
    color: 0xff5a72, transparent: true, opacity: 0.18, depthWrite: false, side: THREE.DoubleSide, toneMapped: false,
  });
  const atkMesh = new THREE.Mesh(atkGeo, atkMat);
  atkMesh.frustumCulled = false;
  atkMesh.renderOrder = 20;
  g.add(atkMesh);

  /* 4. Soft dusk veil everywhere OUTSIDE bit 2 (walls still stick up dimly above y=0.14!) */
  const veilGeo = new THREE.PlaneGeometry(160, 160);
  const veilMat = new THREE.MeshBasicMaterial({
    color: 0x0b0818, transparent: true, opacity: 0.62, depthWrite: false, side: THREE.DoubleSide,
    stencilWrite: true, stencilRef: 2, stencilFuncMask: 2,
    stencilFunc: THREE.NotEqualStencilFunc,
  });
  const veilMesh = new THREE.Mesh(veilGeo, veilMat);
  veilMesh.rotation.x = -Math.PI / 2;
  veilMesh.position.y = 0.46;
  veilMesh.renderOrder = 19;
  g.add(veilMesh);

  g.visible = false;
  scene.add(g);
  BR.fogGroup = g;
  BR.visMesh = visMesh;
  BR.beamMesh = beamMesh;
  BR.atkMesh = atkMesh;
  BR.veilMesh = veilMesh;
}

function brUpdateFog() {
  if (!BR.on || !BR.fogGroup) return;
  const prof = brVisProfile();
  const pos = BR.visMesh.geometry.attributes.position.array;
  const ox = P.x, oz = P.z, y = 0.45;
  pos[0] = ox; pos[1] = y; pos[2] = oz;
  for (let i = 0; i <= BR_RAYS; i++) {
    const a = P.face - Math.PI + (i / BR_RAYS) * Math.PI * 2;
    const diff = angDiff(P.face, a);
    let maxD = prof.close;
    if (diff <= prof.arc) {
      /* Smoothly blend shoulder of cone into close-sense circle */
      const edge = clamp(1 - Math.max(0, diff - prof.arc * 0.84) / Math.max(0.01, prof.arc * 0.16));
      maxD = prof.close + (prof.range - prof.close) * edge;
    }
    const d = brRayDist(ox, oz, Math.sin(a), Math.cos(a), maxD);
    const idx = (i + 1) * 3;
    pos[idx] = ox + Math.sin(a) * d;
    pos[idx + 1] = y;
    pos[idx + 2] = oz + Math.cos(a) * d;
  }
  BR.visMesh.geometry.attributes.position.needsUpdate = true;

  /* Update weapon attack-reach cone */
  const atkPos = BR.atkMesh.geometry.attributes.position.array;
  const h = BR_HERO[G.cls] || BR_HERO.sword;
  const atkR = Math.min(prof.range, h.atkRange * brRangeMult());
  const atkArc = Math.min(prof.arc * 0.92, G.cls === 'bow' ? 0.36 : 0.92);
  atkPos[0] = ox; atkPos[1] = 0.47; atkPos[2] = oz;
  for (let i = 0; i <= 36; i++) {
    const a = P.face - atkArc + (i / 36) * atkArc * 2;
    const d = brRayDist(ox, oz, Math.sin(a), Math.cos(a), atkR);
    const idx = (i + 1) * 3;
    atkPos[idx] = ox + Math.sin(a) * d;
    atkPos[idx + 1] = 0.47;
    atkPos[idx + 2] = oz + Math.cos(a) * d;
  }
  BR.atkMesh.geometry.attributes.position.needsUpdate = true;
}

/* ---- Shrinking Ring of Fire (Storm Zone) ---- */
function brBuildStorm() {
  if (BR.stormGroup) return;
  const g = new THREE.Group();
  const ringGeo = new THREE.RingGeometry(0.985, 1.0, 96);
  const ringMat = new THREE.MeshBasicMaterial({ color: 0xff3b4d, transparent: true, opacity: 0.95, side: THREE.DoubleSide, depthWrite: false, toneMapped: false });
  const stormRing = new THREE.Mesh(ringGeo, ringMat);
  stormRing.rotation.x = -Math.PI / 2;
  stormRing.position.y = 0.22;
  stormRing.renderOrder = 22;
  g.add(stormRing);

  const wallGeo = new THREE.CylinderGeometry(1, 1, 3.6, 64, 1, true);
  const wallMat = new THREE.MeshBasicMaterial({ color: 0xff3b4d, transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthWrite: false, toneMapped: false });
  const stormWall = new THREE.Mesh(wallGeo, wallMat);
  stormWall.position.y = 1.8;
  stormWall.renderOrder = 21;
  g.add(stormWall);

  const nextGeo = new THREE.RingGeometry(0.99, 1.0, 72);
  const nextMat = new THREE.MeshBasicMaterial({ color: 0xf5c76b, transparent: true, opacity: 0.45, side: THREE.DoubleSide, depthWrite: false, toneMapped: false });
  const nextRing = new THREE.Mesh(nextGeo, nextMat);
  nextRing.rotation.x = -Math.PI / 2;
  nextRing.position.y = 0.20;
  nextRing.renderOrder = 21;
  g.add(nextRing);

  g.visible = false;
  scene.add(g);
  BR.stormGroup = g;
  BR.stormRing = stormRing;
  BR.stormWall = stormWall;
  BR.nextRing = nextRing;
}

function brTickStorm(dt) {
  const s = BR.storm;
  const ph = BR_PHASES[Math.min(s.phase, BR_PHASES.length - 1)];
  s.dps = ph.dps;
  s.timer -= dt;
  if (!s.shrinking) {
    if (s.timer <= 0) {
      s.shrinking = true;
      s.startR = s.r;
      s.targetR = ph.r;
      s.timer = ph.shrink;
      toast('zone <b>closing!</b>');
      sfx('roar');
    }
  } else {
    const k = clamp(1 - s.timer / Math.max(0.1, ph.shrink));
    s.r = s.startR + (s.targetR - s.startR) * k;
    if (s.timer <= 0) {
      s.r = s.targetR;
      s.shrinking = false;
      if (s.phase < BR_PHASES.length - 1) {
        s.phase++;
        s.timer = BR_PHASES[s.phase].wait;
      } else {
        s.timer = 999;
      }
    }
  }
  BR.stormRing.position.set(s.cx, 0.22, s.cz);
  BR.stormRing.scale.setScalar(Math.max(0.1, s.r));
  BR.stormWall.position.set(s.cx, 1.8, s.cz);
  BR.stormWall.scale.set(Math.max(0.1, s.r), 1, Math.max(0.1, s.r));
  const nxt = BR_PHASES[Math.min(s.phase, BR_PHASES.length - 1)].r;
  BR.nextRing.visible = nxt > 0.5 && nxt < s.r - 0.5;
  BR.nextRing.position.set(s.cx, 0.20, s.cz);
  BR.nextRing.scale.setScalar(Math.max(0.1, nxt));

  /* Storm damage to player */
  const outP = Math.hypot(P.x - s.cx, P.z - s.cz) > s.r;
  if (outP && P.alive && !BR.ended) {
    s.burnAcc += dt;
    if (s.burnAcc >= 0.75) {
      s.burnAcc = 0;
      const dmg = Math.max(2, Math.round(s.dps * 0.75));
      const rem = teamAbsorb(dmg);
      if (rem > 0) {
        P.hp = Math.max(0, P.hp - rem);
        hpGhostWait = 0.35;
        popNum(P.x, 2.5, P.z, '-' + rem + ' zone', 'me');
        renderHp();
        if (P.hp <= 0) brOnPlayerDeath('the storm');
      } else {
        popNum(P.x, 2.5, P.z, 'armor', 'dot', '#5cc8ff');
      }
      $('vig').animate([{ opacity: 0.7 }, { opacity: 0 }], { duration: 400 });
    }
  } else {
    s.burnAcc = 0;
  }

  /* Storm damage to bots */
  for (const b of [...BR.bots]) {
    if (b.state === 'dead') continue;
    if (Math.hypot(b.x - s.cx, b.z - s.cz) > s.r) {
      b.stormAcc = (b.stormAcc || 0) + dt;
      if (b.stormAcc >= 0.85) {
        b.stormAcc = 0;
        brDamageBot(b, Math.round(s.dps * 0.85), null, 'the storm');
      }
    } else b.stormAcc = 0;
  }
}

/* ---- Sound Ripples (Footsteps & Combat — Visible Through Dusk Fog!) ---- */
const brRipGeo = new THREE.RingGeometry(0.84, 1.0, 32);
function brEmitRipple(x, z, combat = false, maxR = 4.5, col = null) {
  if (!BR.on) return;
  const d = Math.hypot(x - P.x, z - P.z);
  if (d > (combat ? 34 : 21)) return;
  const color = col || (combat ? 0xff5a72 : 0xf7efe6);
  const mat = new THREE.MeshBasicMaterial({
    color, transparent: true, opacity: combat ? 0.88 : 0.48,
    side: THREE.DoubleSide, depthWrite: false, depthTest: false, toneMapped: false,
  });
  const mesh = new THREE.Mesh(brRipGeo, mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(x, 0.50, z);
  mesh.renderOrder = 24;
  scene.add(mesh);
  BR.ripples.push({ x, z, r0: 0.35, r1: maxR, t: 0, life: combat ? 0.85 : 0.65, mesh, mat, combat, col: color });
}

function brTickRipples(dt) {
  for (const r of [...BR.ripples]) {
    r.t += dt;
    const k = clamp(r.t / r.life);
    r.mesh.scale.setScalar(r.r0 + (r.r1 - r.r0) * easeOut(k));
    r.mat.opacity = (r.combat ? 0.88 : 0.48) * (1 - k);
    if (r.t >= r.life) {
      scene.remove(r.mesh);
      r.mat.dispose();
      BR.ripples.splice(BR.ripples.indexOf(r), 1);
    }
  }
}

/* ---- Tiered Floor Loot System ---- */
const brLootGeo = new THREE.OctahedronGeometry(0.42, 0);
const brLootRingGeo = new THREE.RingGeometry(0.55, 0.72, 24);
let brLootId = 1;

function brSpawnLoot(kind, tier, x, z) {
  const isConsumable = kind === 'medkit' || kind === 'ult';
  const col = isConsumable ? BR_LOOT_META[kind].color : BR_TIERS[tier].hex;
  const g = new THREE.Group();
  g.position.set(x, 0, z);

  const gem = new THREE.Mesh(brLootGeo, new THREE.MeshBasicMaterial({ color: col, toneMapped: false }));
  gem.position.y = 0.68;
  gem.scale.set(kind === 'armor' ? 1.15 : 0.9, kind === 'visor' ? 0.7 : 1.15, 0.9);
  addHull(gem, 0.08, OL_BLACK, 1, true);
  g.add(gem);

  const ring = new THREE.Mesh(
    brLootRingGeo,
    new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.8, side: THREE.DoubleSide, depthWrite: false, toneMapped: false })
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.16;
  g.add(ring);

  /* Crisp floating tag sprite */
  const cv = document.createElement('canvas');
  cv.width = 256; cv.height = 64;
  const cx = cv.getContext('2d');
  cx.font = '700 32px Fredoka, system-ui, sans-serif';
  cx.textAlign = 'center'; cx.textBaseline = 'middle';
  const label = isConsumable ? BR_LOOT_META[kind].label : `${BR_LOOT_META[kind].label} T${tier}`;
  cx.lineWidth = 9; cx.strokeStyle = '#140f1f'; cx.lineJoin = 'round';
  cx.strokeText(label, 128, 34);
  cx.fillStyle = isConsumable ? ('#' + col.toString(16).padStart(6, '0')) : BR_TIERS[tier].css;
  cx.fillText(label, 128, 34);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  const tag = new THREE.Mesh(
    new THREE.PlaneGeometry(1.9, 0.48),
    new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthTest: false, depthWrite: false })
  );
  tag.position.y = 1.48;
  tag.renderOrder = 9;
  g.add(tag);

  scene.add(g);
  BR.loot.push({ id: brLootId++, kind, tier, x, z, g, gem, ring, tag, tex, t: rnd(0, 6.28) });
}

function brRemoveLoot(item) {
  scene.remove(item.g);
  item.tex?.dispose();
  item.g.traverse(c => {
    if (c.material && c.material !== OL_BLACK) c.material.dispose?.();
  });
  BR.loot = BR.loot.filter(o => o !== item);
}

function brClearLoot() {
  for (const item of [...BR.loot]) brRemoveLoot(item);
}

function brPopulateLootAndGuardians() {
  brClearLoot();
  /* 1. Central Crown Purple Vault (guaranteed Tier 3 loot + tough Golem guardian) */
  const vaultKinds = ['armor', 'power', 'visor', 'boots'];
  vaultKinds.forEach((k, i) => {
    const a = i * (Math.PI / 2) + Math.PI / 4;
    brSpawnLoot(k, 3, Math.cos(a) * 3.1, Math.sin(a) * 3.1);
  });
  brSpawnLoot('medkit', 1, 0, 0);

  if (BR.guardiansOn) {
    spawnEnemy('golem', 0, -2.2, 'fire');
    const boss = enemies[enemies.length - 1];
    if (boss) { boss.isGuardian = true; boss.guardTier = 3; boss.homeX = 0; boss.homeZ = 0; boss.state = 'chase'; boss.t = 1; boss.g.position.y = 0; }
    for (const [gx, gz, el] of [[-19, -15, 'water'], [19, -15, 'nature'], [-19, 15, 'fire'], [19, 15, 'water']]) {
      spawnEnemy('bouncer', gx, gz, el);
      const g = enemies[enemies.length - 1];
      if (g) { g.isGuardian = true; g.guardTier = 2; g.homeX = gx; g.homeZ = gz; g.state = 'chase'; g.t = 1; g.g.position.y = 0; }
    }
  }

  /* 2. Quadrant Blue Shrines */
  const shrines = [
    [-19, -19, 'armor', 2], [19, -19, 'power', 2], [-19, 19, 'visor', 2], [19, 19, 'boots', 2],
    [-26, 0, 'medkit', 1],  [26, 0, 'medkit', 1],  [0, -27, 'ult', 1],    [0, 27, 'ult', 1],
  ];
  for (const [x, z, k, t] of shrines) {
    if (!brPointInWall(x, z, 0.8)) brSpawnLoot(k, t, x, z);
  }

  /* 3. Scattered Green & Blue floor loot across rooms & corridors */
  const kinds = ['armor', 'power', 'visor', 'boots', 'medkit', 'ult'];
  let placed = 0, tries = 0;
  while (placed < 26 && tries < 240) {
    tries++;
    const x = rnd(-BR_ARENA + 3, BR_ARENA - 3);
    const z = rnd(-BR_ARENA + 3, BR_ARENA - 3);
    if (Math.hypot(x, z) < 9 || brPointInWall(x, z, 1.1)) continue;
    if (BR.loot.some(o => Math.hypot(o.x - x, o.z - z) < 4.5)) continue;
    const k = kinds[placed % kinds.length];
    const t = (k === 'medkit' || k === 'ult') ? 1 : (Math.random() < 0.28 ? 2 : 1);
    brSpawnLoot(k, t, x, z);
    placed++;
  }
}

function brApplyLootToPlayer(item) {
  const k = item.kind, t = item.tier;
  if (k === 'medkit') {
    if (P.hp >= P.max) return false;
    const gain = Math.round(P.max * 0.40);
    P.hp = Math.min(P.max, P.hp + gain);
    hpGhost = Math.min(hpGhost, P.hp);
    popNum(P.x, 2.7, P.z, '+' + gain + ' HP', 'heal');
    sfx('heal');
    renderHp();
    return true;
  }
  if (k === 'ult') {
    if (P.charge >= 1) return false;
    P.charge = Math.min(1, P.charge + 0.42);
    popNum(P.x, 2.7, P.z, '+42% ULT', 'dot', '#c084fc');
    sfx('levelUp');
    return true;
  }
  if (k === 'armor') {
    const cap = BR_LOOT_VAL.armor[t];
    if (t < BR.gear.armor && (P.guard || 0) >= BR.maxGuard) return false;
    if (t === BR.gear.armor && (P.guard || 0) >= cap) return false;
    BR.gear.armor = Math.max(BR.gear.armor, t);
    BR.maxGuard = Math.max(BR.maxGuard, cap);
    P.guard = Math.min(BR.maxGuard, Math.max(P.guard || 0, cap));
    popNum(P.x, 2.8, P.z, `Armor T${BR.gear.armor} +${P.guard}`, 'dot', BR_TIERS[BR.gear.armor].css);
    sfx('freeze');
    renderHp();
    brRenderGearHUD();
    return true;
  }
  if (t <= BR.gear[k]) return false;
  BR.gear[k] = t;
  popNum(P.x, 2.8, P.z, `${BR_LOOT_META[k].label} T${t}`, 'dot', BR_TIERS[t].css);
  sfx('levelUp');
  brRenderGearHUD();
  return true;
}

function brApplyLootToBot(bot, item) {
  const k = item.kind, t = item.tier;
  if (k === 'medkit') {
    if (bot.hp >= bot.max * 0.9) return false;
    bot.hp = Math.min(bot.max, bot.hp + Math.round(bot.max * 0.40));
    return true;
  }
  if (k === 'ult') {
    bot.ultCharge = Math.min(1, (bot.ultCharge || 0) + 0.45);
    return true;
  }
  if (k === 'armor') {
    const cap = BR_LOOT_VAL.armor[t];
    if (t <= bot.gear.armor && (bot.guard || 0) >= cap * 0.9) return false;
    bot.gear.armor = Math.max(bot.gear.armor, t);
    bot.guard = Math.max(bot.guard || 0, cap);
    return true;
  }
  if (t <= bot.gear[k]) return false;
  bot.gear[k] = t;
  return true;
}

function brTickLoot(dt) {
  for (const item of [...BR.loot]) {
    item.t += dt;
    item.gem.rotation.y += dt * 2.4;
    item.gem.position.y = 0.68 + Math.sin(item.t * 3.4) * 0.12;
    item.ring.rotation.z += dt * 1.4;
    item.tag.quaternion.copy(camera.quaternion);
    item.g.visible = brInVision(item.x, item.z);

    /* Player pickup */
    if (P.alive && Math.hypot(P.x - item.x, P.z - item.z) < 1.35) {
      if (brApplyLootToPlayer(item)) {
        BR.lootPicked++;
        ringFx(item.x, item.z, item.gem.material.color.getHex(), 0.25, 1.8, 0.3, 0.85);
        brRemoveLoot(item);
        continue;
      }
    }
    /* Bot pickup */
    for (const b of BR.bots) {
      if (b.state === 'dead') continue;
      if (Math.hypot(b.x - item.x, b.z - item.z) < 1.35) {
        if (brApplyLootToBot(b, item)) {
          brRemoveLoot(item);
          break;
        }
      }
    }
  }
}

/* ---- AI Rival Heroes (Real 3D Chibi Kaels, Wrens & Sols!) ---- */
function brMakeBotBar(name, colHex) {
  const g = new THREE.Group();
  const bk = new THREE.Mesh(barG, new THREE.MeshBasicMaterial({ color: 0x1c1315, depthTest: false, depthWrite: false }));
  const fl = new THREE.Mesh(barG, new THREE.MeshBasicMaterial({ color: 0xf0506b, depthTest: false, depthWrite: false }));
  const sh = new THREE.Mesh(barG, new THREE.MeshBasicMaterial({ color: 0x5cc8ff, depthTest: false, depthWrite: false }));
  bk.scale.set(1.72, 0.24, 1);
  fl.scale.set(1.6, 0.13, 1); fl.position.z = 0.002;
  sh.scale.set(0.001, 0.13, 1); sh.position.z = 0.003;
  bk.renderOrder = 8; fl.renderOrder = 9; sh.renderOrder = 10;
  g.add(bk, fl, sh);

  const cv = document.createElement('canvas');
  cv.width = 256; cv.height = 56;
  const cx = cv.getContext('2d');
  cx.font = '700 32px Fredoka, system-ui, sans-serif';
  cx.textAlign = 'center'; cx.textBaseline = 'middle';
  cx.lineWidth = 9; cx.strokeStyle = '#140f1f'; cx.lineJoin = 'round';
  cx.strokeText(name, 128, 30);
  cx.fillStyle = colHex;
  cx.fillText(name, 128, 30);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  const tag = new THREE.Mesh(
    new THREE.PlaneGeometry(2.1, 0.46),
    new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthTest: false, depthWrite: false })
  );
  tag.position.y = 0.38;
  tag.renderOrder = 10;
  g.add(tag);
  g.position.y = 2.65;
  return { g, fl, sh, tex };
}

function brBuildBotVisual(cls) {
  const ch = buildGemChibi({ palette: skinOf(cls), joints: true });
  const meshes = [];
  ch.g.traverse(o => { if (o.isMesh && o.material.isShaderMaterial) meshes.push(o); });
  for (const o of meshes) addHull(o, 0.08, OL_BLACK);
  let warden = null;
  if (cls === 'support') {
    warden = buildDuskWarden(ch);
    warden.show(true);
  } else if (cls === 'sword') {
    /* Mini fire sword in right hand */
    const blade = new THREE.Mesh(
      new THREE.BoxGeometry(0.14, 1.35, 0.08),
      gemMat('#ff8a5c', '#b3123a', 1.2)
    );
    blade.position.set(0, -0.82, 0.35);
    blade.rotation.x = Math.PI / 2 - 0.35;
    addHull(blade, 0.06, OL_BLACK, 1, true);
    ch.parts.elbows[1].add(blade);
  } else if (cls === 'bow') {
    /* Mini cyan bow in left hand */
    const arc = new THREE.Mesh(
      new THREE.TorusGeometry(0.55, 0.06, 6, 14, Math.PI),
      gemMat('#6de2ff', '#136b8a', 1.1)
    );
    arc.position.set(0, -0.35, 0.25);
    arc.rotation.set(0, Math.PI / 2, -Math.PI / 2);
    addHull(arc, 0.05, OL_BLACK, 1, true);
    ch.parts.elbows[0].add(arc);
  }
  return { ch, warden };
}

function brSpawnBot(cls, index, x, z) {
  const cfg = BR_HERO[cls] || BR_HERO.sword;
  const label = `${cfg.name}-${index}`;
  const { ch, warden } = brBuildBotVisual(cls);
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  g.add(ch.g);

  const bar = brMakeBotBar(label, cfg.col);
  g.add(bar.g);

  /* Dummy status meshes so tickStatuses() works identically */
  const ice = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.01, 0.01), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0 }));
  ice.visible = false;
  g.add(ice);
  const rootM = new THREE.Mesh(
    new THREE.RingGeometry(0.7, 1.05, 18),
    new THREE.MeshBasicMaterial({ color: 0x5fe08f, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false })
  );
  rootM.rotation.x = -Math.PI / 2;
  rootM.position.y = 0.08;
  rootM.visible = false;
  g.add(rootM);

  scene.add(g);

  const bot = {
    isBot: true,
    botCls: cls,
    botName: label,
    ch, warden,
    g,
    body: ch.parts.spine,
    bar: bar.g,
    barFl: bar.fl,
    barSh: bar.sh,
    barTex: bar.tex,
    ice, rootM,
    flash: ch.uFlash || { value: 0 },
    type: 'bouncer',
    el: cfg.el,
    T: { r: 0.68, size: 1.15, speed: cfg.speed * 0.88, dmg: 16 },
    x, z, vx: 0, vz: 0, kx: 0, kz: 0,
    face: rnd(0, Math.PI * 2),
    hp: cfg.hp, max: cfg.hp, ghost: cfg.hp, ghostWait: 0,
    guard: 0,
    gear: { armor: 0, power: 0, visor: 0, boots: 0 },
    state: 'chase',
    t: 1, ph: rnd(0, 6), sp: 1, dm: 1,
    cd: rnd(0.4, 1.0), skillCD: rnd(2.2, 4.0), rallyT: 0,
    burn: 0, burnTick: 0, chill: 0, chillN: 0, frozen: 0, stun: 0, root: 0, natN: 0,
    stag: 0, lift: 0, shakeT: 0, pop: 0,
    stepAcc: 0, wanderT: 0, wx: x, wz: z, strafe: Math.random() < 0.5 ? 1 : -1,
    ultCharge: 0, lastAttacker: null,
  };
  enemies.push(bot);
  BR.bots.push(bot);
  return bot;
}

function brSpawnBotShot(owner, tx, tz, dmg, speed, el, rootOnHit = false) {
  const ang = Math.atan2(tx - owner.x, tz - owner.z);
  const m = new THREE.Mesh(arrowG, ARROW_M[el] || ARROW_M.gem);
  m.position.set(owner.x + Math.sin(ang) * 0.8, 1.05, owner.z + Math.cos(ang) * 0.8);
  m.rotation.y = ang;
  m.scale.setScalar(rootOnHit ? 1.45 : 1.15);
  scene.add(m);
  BR.botProjs.push({
    owner, m,
    x: m.position.x, z: m.position.z,
    vx: Math.sin(ang) * speed, vz: Math.cos(ang) * speed,
    t: 0, dmg, el, rootOnHit,
  });
}

function brDamageBot(bot, dmg, attacker, sourceName) {
  if (!bot || bot.state === 'dead') return;
  let rem = Math.max(1, Math.round(dmg * (typeof solMarkMult === 'function' ? solMarkMult(bot) : 1)));
  if (bot.guard > 0) {
    const used = Math.min(bot.guard, rem);
    bot.guard -= used;
    rem -= used;
  }
  bot.hp -= rem;
  bot.flash.value = 1;
  bot.lastAttacker = sourceName || (attacker ? attacker.botName : 'You');
  if (brInVision(bot.x, bot.z)) {
    popNum(bot.x, 2.2, bot.z, rem > 0 ? rem : 'shield', rem > 0 ? '' : 'dot', rem > 0 ? null : '#5cc8ff');
  }
  if (bot.hp <= 0) {
    bot.killedBy = bot.lastAttacker;
    killEnemy(bot, !attacker && sourceName !== 'You');
  }
}

function brTickBotProjs(dt) {
  for (const p of [...BR.botProjs]) {
    p.t += dt;
    const px = p.x, pz = p.z;
    p.x += p.vx * dt;
    p.z += p.vz * dt;
    p.m.position.set(p.x, 1.05, p.z);
    p.m.visible = brInVision(p.x, p.z);

    let gone = p.t > 1.35 || !brHasLOS(px, pz, p.x, p.z) || brPointInWall(p.x, p.z, 0.15);
    if (!gone && p.owner !== P && P.alive && P.roll <= 0 && Math.hypot(P.x - p.x, P.z - p.z) < 0.78) {
      hurtPlayer(p.dmg, px, pz, p.el);
      if (p.rootOnHit) { P.chill = Math.max(P.chill, 1.6); popNum(P.x, 2.7, P.z, 'snared', 'dot', '#5fe08f'); }
      gone = true;
    }
    if (!gone) {
      for (const b of [...BR.bots]) {
        if (b === p.owner || b.state === 'dead') continue;
        if (Math.hypot(b.x - p.x, b.z - p.z) < b.T.r + 0.35) {
          brDamageBot(b, p.dmg, p.owner, p.owner.botName);
          if (p.rootOnHit) b.root = Math.max(b.root || 0, 1.6);
          gone = true;
          break;
        }
      }
    }
    if (gone) {
      if (brInVision(p.x, p.z)) ringFx(p.x, p.z, EL[p.el]?.hex || 0xffffff, 0.15, 0.85, 0.22, 0.7);
      scene.remove(p.m);
      BR.botProjs.splice(BR.botProjs.indexOf(p), 1);
    }
  }
}

function brPickBotTarget(bot) {
  const prof = brVisProfile(bot.botCls, bot.gear.visor);
  let best = null, bd = 1e9;
  /* Check player */
  if (P.alive) {
    const d = Math.hypot(P.x - bot.x, P.z - bot.z);
    if (d < prof.range && brInVision(P.x, P.z, bot.x, bot.z, bot.face, prof)) {
      best = { isPlayer: true, x: P.x, z: P.z, hp: P.hp, ref: P };
      bd = d;
    }
  }
  /* Check other rival bots */
  for (const other of BR.bots) {
    if (other === bot || other.state === 'dead') continue;
    const d = Math.hypot(other.x - bot.x, other.z - bot.z);
    if (d < bd && d < prof.range && brInVision(other.x, other.z, bot.x, bot.z, bot.face, prof)) {
      best = { isPlayer: false, x: other.x, z: other.z, hp: other.hp, ref: other };
      bd = d;
    }
  }
  return best;
}

function brTickBot(b, dt, raw) {
  if (!tickStatuses(b, dt)) return;
  b.cd = Math.max(0, b.cd - dt);
  b.skillCD = Math.max(0, b.skillCD - dt);
  if (b.rallyT > 0) b.rallyT = Math.max(0, b.rallyT - dt);
  b.flash.value = Math.max(0, b.flash.value - dt * 5);

  const stuck = b.frozen > 0 || b.stun > 0 || b.stag > 0;
  if (b.stag > 0) b.stag -= dt;
  const rooted = b.root > 0;
  const cfg = BR_HERO[b.botCls];
  const spd = cfg.speed * 0.86 * (BR_LOOT_VAL.boots[b.gear.boots] || 1) * (b.rallyT > 0 ? 1.2 : 1) * (b.chill > 0 ? 0.6 : 1);
  const dmgScale = (BR_LOOT_VAL.power[b.gear.power] || 1) * (b.rallyT > 0 ? 1.2 : 1);

  let gx = b.wx, gz = b.wz, wantFace = null, moving = false;
  const tgt = stuck ? null : brPickBotTarget(b);
  const s = BR.storm;
  const distStorm = Math.hypot(b.x - s.cx, b.z - s.cz);

  if (!stuck) {
    if (distStorm > Math.max(2, s.r - 3.5)) {
      /* Priority 1: get back inside the safe ring */
      gx = s.cx + rnd(-2, 2);
      gz = s.cz + rnd(-2, 2);
      b.wx = gx; b.wz = gz; b.wanderT = 1.2;
    } else if (tgt) {
      /* Priority 2: fight spotted rival or player */
      const dx = tgt.x - b.x, dz = tgt.z - b.z, d = Math.hypot(dx, dz) || 1;
      wantFace = Math.atan2(dx, dz);
      const prefDist = b.botCls === 'bow' ? 9.5 : b.botCls === 'support' ? 5.2 : 2.1;
      if (d > prefDist + 1.1) {
        gx = tgt.x; gz = tgt.z;
      } else if (d < prefDist - 1.5 && b.botCls !== 'sword') {
        gx = b.x - (dx / d) * 4; gz = b.z - (dz / d) * 4;
      } else {
        /* Tactical strafe around target */
        gx = b.x + (-dz / d) * b.strafe * 3;
        gz = b.z + (dx / d) * b.strafe * 3;
      }

      /* Basic attack */
      const atkR = cfg.atkRange * (BR_LOOT_VAL.visor[b.gear.visor] || 1);
      if (d <= atkR && b.cd <= 0 && brHasLOS(b.x, b.z, tgt.x, tgt.z)) {
        b.cd = b.botCls === 'bow' ? 0.82 : 0.68;
        brEmitRipple(b.x, b.z, true, 7.5, b.botCls === 'bow' ? 0x35c9e2 : b.botCls === 'support' ? 0xa78bfa : 0xff5a72);
        if (b.botCls === 'bow') {
          brSpawnBotShot(b, tgt.x, tgt.z, Math.round(15 * dmgScale), 22, 'nature', false);
        } else {
          const hitDmg = Math.round((b.botCls === 'sword' ? 18 : 14) * dmgScale);
          if (brInVision(b.x, b.z)) ringFx(b.x, b.z, b.botCls === 'sword' ? 0xff7a45 : 0xa78bfa, 0.4, 2.8, 0.25, 0.75);
          if (tgt.isPlayer) hurtPlayer(hitDmg, b.x, b.z, cfg.el);
          else brDamageBot(tgt.ref, hitDmg, b, b.botName);
        }
      }

      /* Signature Class Skill */
      if (b.skillCD <= 0 && d < (b.botCls === 'bow' ? 13 : 6.8) && brHasLOS(b.x, b.z, tgt.x, tgt.z)) {
        b.skillCD = b.botCls === 'bow' ? 6.5 : 7.5;
        brEmitRipple(b.x, b.z, true, 10, 0xf5c76b);
        if (b.botCls === 'sword') {
          /* Kael bot: fiery whirlwind burst */
          if (brInVision(b.x, b.z)) ringFx(b.x, b.z, 0xff5a1f, 0.4, 3.8, 0.42, 0.9);
          if (d < 3.9) {
            const skDmg = Math.round(24 * dmgScale);
            if (tgt.isPlayer) hurtPlayer(skDmg, b.x, b.z, 'fire');
            else brDamageBot(tgt.ref, skDmg, b, b.botName);
          }
        } else if (b.botCls === 'bow') {
          /* Wren bot: Binding Root snare shot */
          brSpawnBotShot(b, tgt.x, tgt.z, Math.round(20 * dmgScale), 24, 'nature', true);
        } else {
          /* Sol bot: Rally + Vortex pull or self-heal if hurt */
          if (b.hp < b.max * 0.55) {
            b.hp = Math.min(b.max, b.hp + Math.round(b.max * 0.28));
            if (brInVision(b.x, b.z)) ringFx(b.x, b.z, 0x75ff9a, 0.3, 3.2, 0.45, 0.85);
          } else {
            b.rallyT = 5.5;
            if (brInVision(b.x, b.z)) ringFx(tgt.x, tgt.z, 0xd8b4fe, 4.2, 0.4, 0.45, 0.85);
            const skDmg = Math.round(16 * dmgScale);
            if (tgt.isPlayer) hurtPlayer(skDmg, b.x, b.z, 'gem');
            else brDamageBot(tgt.ref, skDmg, b, b.botName);
          }
        }
      }
    } else {
      /* Priority 3: Loot nearby upgrade or patrol inside safe zone */
      let wantLoot = null, ld = 13;
      for (const item of BR.loot) {
        if (Math.hypot(item.x - s.cx, item.z - s.cz) > s.r - 2) continue;
        const useful = (item.kind === 'medkit' && b.hp < b.max * 0.8) ||
          (item.kind === 'armor' && (item.tier > b.gear.armor || b.guard < BR_LOOT_VAL.armor[item.tier] * 0.7)) ||
          (item.kind !== 'medkit' && item.kind !== 'ult' && item.tier > b.gear[item.kind]);
        if (!useful) continue;
        const d = Math.hypot(item.x - b.x, item.z - b.z);
        if (d < ld) { ld = d; wantLoot = item; }
      }
      if (wantLoot) {
        gx = wantLoot.x; gz = wantLoot.z;
      } else {
        b.wanderT -= dt;
        if (b.wanderT <= 0 || Math.hypot(b.wx - b.x, b.wz - b.z) < 1.8) {
          b.wanderT = rnd(2.2, 4.4);
          b.strafe = Math.random() < 0.5 ? 1 : -1;
          for (let tries = 0; tries < 12; tries++) {
            const a = rnd(0, Math.PI * 2), r = rnd(3, Math.max(4, Math.min(s.r - 3, 28)));
            const nx = s.cx + Math.cos(a) * r, nz = s.cz + Math.sin(a) * r;
            if (!brPointInWall(nx, nz, 1.2)) { b.wx = nx; b.wz = nz; break; }
          }
        }
        gx = b.wx; gz = b.wz;
      }
    }
  }

  /* Move & wall-avoidance steering */
  b.kx *= Math.exp(-9 * dt);
  b.kz *= Math.exp(-9 * dt);
  if (!stuck && !rooted) {
    const dx = gx - b.x, dz = gz - b.z, d = Math.hypot(dx, dz);
    if (d > 0.35) {
      let ang = Math.atan2(dx, dz);
      /* Feel ahead for walls and steer around corners */
      if (brRayDist(b.x, b.z, Math.sin(ang), Math.cos(ang), 2.1) < 1.8) {
        const left = brRayDist(b.x, b.z, Math.sin(ang + 1.05), Math.cos(ang + 1.05), 3.0);
        const right = brRayDist(b.x, b.z, Math.sin(ang - 1.05), Math.cos(ang - 1.05), 3.0);
        ang += left >= right ? 1.15 : -1.15;
      }
      b.vx = Math.sin(ang) * spd;
      b.vz = Math.cos(ang) * spd;
      moving = true;
      if (wantFace === null) wantFace = ang;
    } else { b.vx = b.vz = 0; }
  } else { b.vx = b.vz = 0; }

  b.x += (b.vx + b.kx) * dt;
  b.z += (b.vz + b.kz) * dt;
  brWallPush(b, b.T.r);

  if (wantFace !== null) b.face = angLerp(b.face, wantFace, 1 - Math.exp(-10 * dt));
  b.g.position.set(b.x, 0, b.z);
  b.ch.g.rotation.y = b.face;
  const loco = stuck ? 'hurt' : moving ? 'run' : 'idle';
  if (b.ch.current !== loco) b.ch.play(loco);
  b.ch.update(raw);
  if (b.warden) b.warden.animate(G.time, moving);

  /* Footstep sound ripples when running */
  if (moving) {
    b.stepAcc += dt;
    if (b.stepAcc >= 0.62) {
      b.stepAcc = 0;
      brEmitRipple(b.x, b.z, false, 3.2);
    }
  }

  /* Soft dusk fog visibility check */
  const vis = brInVision(b.x, b.z);
  b.g.visible = vis;
  if (vis) {
    b.bar.quaternion.copy(camera.quaternion);
    const hf = clamp(b.hp / b.max);
    b.barFl.scale.x = 1.6 * Math.max(0.001, hf);
    b.barFl.position.x = -0.8 * (1 - hf);
    const sf = clamp((b.guard || 0) / b.max);
    b.barSh.visible = sf > 0.005;
    if (b.barSh.visible) {
      b.barSh.scale.x = 1.6 * sf;
      b.barSh.position.x = -0.8 + 1.6 * Math.min(hf, 1 - sf) + 0.8 * sf;
    }
  }
}

/* ---- Player Auto-Pilot Test Brain (Watch Bot Play toggle!) ---- */
function brComputeAutoInput(dt) {
  const ai = BR.botAI;
  const s = BR.storm;
  const distStorm = Math.hypot(P.x - s.cx, P.z - s.cz);
  const cfg = BR_HERO[G.cls] || BR_HERO.sword;
  let gx = null, gz = null, aimTarget = null;

  /* 1. Storm escape */
  if (distStorm > Math.max(2, s.r - 4)) {
    gx = s.cx; gz = s.cz;
  } else {
    /* 2. Look for visible enemies (bots or guardians) */
    let bestE = null, bd = 1e9;
    for (const e of enemies) {
      if (e.state === 'dead' || e.state === 'spawn') continue;
      if (!brInVision(e.x, e.z)) continue;
      const d = Math.hypot(e.x - P.x, e.z - P.z);
      if (d < bd) { bd = d; bestE = e; }
    }
    if (bestE) {
      aimTarget = bestE;
      const dx = bestE.x - P.x, dz = bestE.z - P.z, d = bd || 1;
      const pref = G.cls === 'bow' ? 9.5 : G.cls === 'support' ? 4.0 : 2.1;
      ai.strafeT -= dt;
      if (ai.strafeT <= 0) { ai.strafeT = rnd(1.0, 2.2); ai.strafe *= -1; }
      if (d > pref + 1.2) { gx = bestE.x; gz = bestE.z; }
      else if (d < pref - 1.6 && G.cls !== 'sword') { gx = P.x - (dx / d) * 4; gz = P.z - (dz / d) * 4; }
      else { gx = P.x + (-dz / d) * ai.strafe * 3; gz = P.z + (dx / d) * ai.strafe * 3; }

      /* Auto-cast skills & ult cleanly */
      if (P.charge >= 1 && (G.cls !== 'support' || P.hp < P.max * 0.7)) {
        tryNova();
      } else if (G.cls === 'support') {
        if (SOL.rally <= 0) supportCast('flag');
        else if (SOL.aegisCD <= 0 && d < 7.5) supportCast('aegis');
      } else {
        if (P.slots[0] && !(P.acd[P.slots[0]] > 0) && d < (G.cls === 'bow' ? 14 : 4.2)) castActive(P.slots[0]);
        else if (P.slots[1] && !(P.acd[P.slots[1]] > 0) && d < (G.cls === 'bow' ? 12 : 4.6)) castActive(P.slots[1]);
      }
      if (P.hp < P.max * 0.4 && P.rollCD <= 0 && d < 4.5) tryRoll();
    } else {
      /* 3. Seek nearest useful loot or patrol toward next safe ring */
      let bestL = null, ld = 18;
      for (const item of BR.loot) {
        if (Math.hypot(item.x - s.cx, item.z - s.cz) > s.r - 2) continue;
        const want = (item.kind === 'medkit' && P.hp < P.max * 0.85) ||
          (item.kind === 'ult' && P.charge < 0.95) ||
          (item.kind === 'armor' && (item.tier > BR.gear.armor || (P.guard || 0) < BR_LOOT_VAL.armor[item.tier] * 0.8)) ||
          (item.kind !== 'medkit' && item.kind !== 'ult' && item.tier > BR.gear[item.kind]);
        if (!want) continue;
        const d = Math.hypot(item.x - P.x, item.z - P.z);
        if (d < ld) { ld = d; bestL = item; }
      }
      if (bestL) {
        gx = bestL.x; gz = bestL.z;
      } else {
        if (!ai.goal || Math.hypot(ai.goal.x - P.x, ai.goal.z - P.z) < 2.2 || ai.stuckT > 1.4) {
          ai.stuckT = 0;
          /* Hunt latest combat ripple if any, else roam inside safe circle */
          const hot = BR.ripples.find(r => r.combat && Math.hypot(r.x - s.cx, r.z - s.cz) < s.r - 2);
          if (hot) {
            ai.goal = { x: hot.x, z: hot.z };
          } else {
            for (let k = 0; k < 12; k++) {
              const a = rnd(0, Math.PI * 2), r = rnd(2, Math.max(3, Math.min(s.r - 3, 24)));
              const nx = s.cx + Math.cos(a) * r, nz = s.cz + Math.sin(a) * r;
              if (!brPointInWall(nx, nz, 1.3)) { ai.goal = { x: nx, z: nz }; break; }
            }
          }
        }
        if (ai.goal) { gx = ai.goal.x; gz = ai.goal.z; }
      }
    }
  }

  /* Unstuck detection */
  if (Math.hypot(P.x - ai.lastX, P.z - ai.lastZ) < 0.05) ai.stuckT += dt;
  else ai.stuckT = 0;
  ai.lastX = P.x; ai.lastZ = P.z;

  if (gx === null) return { ix: 0, iz: 0, aim: null };
  let ang = Math.atan2(gx - P.x, gz - P.z);
  if (brRayDist(P.x, P.z, Math.sin(ang), Math.cos(ang), 2.1) < 1.8) {
    const l = brRayDist(P.x, P.z, Math.sin(ang + 1.05), Math.cos(ang + 1.05), 3.0);
    const r = brRayDist(P.x, P.z, Math.sin(ang - 1.05), Math.cos(ang - 1.05), 3.0);
    ang += l >= r ? 1.15 : -1.15;
  }
  /* Convert world move vector to camera-relative ix/iz (inverse of update.js YAW transform) */
  const wx = Math.sin(ang), wz = Math.cos(ang);
  const sy = Math.sin(YAW), cy = Math.cos(YAW);
  const ix = wx * cy - wz * sy;
  const iz = -(wx * sy + wz * cy);
  return { ix, iz, aim: aimTarget ? { x: aimTarget.x, z: aimTarget.z } : null };
}

/* ---- Kill Feed, Gear Strip, Minimap, End Screen ---- */
function brPushFeed(text, col = '#f7efe6') {
  BR.feed.unshift({ text, col, t: 4.5 });
  if (BR.feed.length > 4) BR.feed.pop();
  brRenderFeed();
}

function brRenderFeed() {
  const el = $('brFeed');
  if (!el) return;
  el.innerHTML = BR.feed.map(f => `<div style="color:${f.col}">${f.text}</div>`).join('');
}

function brRenderGearHUD() {
  const el = $('brGear');
  if (!el) return;
  el.style.display = BR.on && !G.title ? 'flex' : 'none';
  el.innerHTML = ['armor', 'power', 'visor', 'boots'].map(k => {
    const t = BR.gear[k];
    const col = t ? BR_TIERS[t].css : 'rgba(247,239,230,.32)';
    return `<span class="bg-slot" style="--gc:${col}"><i></i><b>${BR_LOOT_META[k].label}${t ? ' T' + t : ''}</b></span>`;
  }).join('');
}

function brDrawMinimap() {
  const cv = $('brMap');
  if (!cv || !BR.on) return;
  const ctx = cv.getContext('2d');
  const W = cv.width, H = cv.height;
  const toM = (x, z) => [(x / (BR_ARENA * 2) + 0.5) * W, (z / (BR_ARENA * 2) + 0.5) * H];
  const sc = W / (BR_ARENA * 2);

  ctx.clearRect(0, 0, W, H);
  ctx.fillStyle = 'rgba(15, 11, 26, 0.86)';
  ctx.fillRect(0, 0, W, H);

  /* Walls */
  ctx.fillStyle = 'rgba(241, 228, 196, 0.34)';
  for (const w of BR.walls) {
    const [mx, mz] = toM(w.x - w.hw, w.z - w.hd);
    ctx.fillRect(mx, mz, w.hw * 2 * sc, w.hd * 2 * sc);
  }

  /* Next safe circle */
  const s = BR.storm;
  const [sx, sz] = toM(s.cx, s.cz);
  const nxt = BR_PHASES[Math.min(s.phase, BR_PHASES.length - 1)].r;
  if (nxt > 0.5 && nxt < s.r - 0.5) {
    ctx.strokeStyle = 'rgba(245, 199, 107, 0.55)';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.arc(sx, sz, nxt * sc, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  /* Current storm circle */
  ctx.strokeStyle = '#ff3b4d';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.arc(sx, sz, Math.max(1, s.r * sc), 0, Math.PI * 2);
  ctx.stroke();

  /* Sound pings (combat ripples) */
  for (const r of BR.ripples) {
    if (!r.combat) continue;
    const [rx, rz] = toM(r.x, r.z);
    ctx.fillStyle = 'rgba(255, 90, 114, 0.85)';
    ctx.beginPath();
    ctx.arc(rx, rz, 3.2, 0, Math.PI * 2);
    ctx.fill();
  }

  /* Visible enemies on radar */
  for (const b of BR.bots) {
    if (b.state === 'dead' || !brInVision(b.x, b.z)) continue;
    const [bx, bz] = toM(b.x, b.z);
    ctx.fillStyle = '#ff5a72';
    ctx.beginPath();
    ctx.arc(bx, bz, 3.4, 0, Math.PI * 2);
    ctx.fill();
  }

  /* Player facing cone + dot */
  const [px, pz] = toM(P.x, P.z);
  const prof = brVisProfile();
  const a0 = Math.atan2(Math.cos(P.face - prof.arc), Math.sin(P.face - prof.arc));
  const a1 = Math.atan2(Math.cos(P.face + prof.arc), Math.sin(P.face + prof.arc));
  ctx.fillStyle = 'rgba(245, 199, 107, 0.25)';
  ctx.beginPath();
  ctx.moveTo(px, pz);
  ctx.arc(px, pz, prof.range * sc, Math.PI / 2 - P.face - prof.arc, Math.PI / 2 - P.face + prof.arc);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#f5c76b';
  ctx.beginPath();
  ctx.arc(px, pz, 4, 0, Math.PI * 2);
  ctx.fill();
  void a0; void a1;
}

function brShowEnd(won, killerName) {
  if (BR.ended) return;
  BR.ended = true;
  const place = won ? 1 : BR.aliveCount;
  BR.placed = place;
  P.alive = false;
  P.inv = 99;
  const ov = $('over');
  ov.querySelector('h2').innerHTML = won ? 'victory <b>royale!</b>' : `finished <b>#${place}</b>`;
  const h = BR_HERO[G.cls] || BR_HERO.sword;
  $('overT').innerHTML =
    `<p class="ob">${won ? `Last hero standing as ${h.name}` : `Eliminated by ${killerName || 'a rival'}`}</p>` +
    `<div class="os">` +
      `<div><b>#${place}</b><small>rank / ${BR.totalFighters}</small></div>` +
      `<div><b>${BR.botKills}</b><small>rivals ko</small></div>` +
      `<div><b>${fmt(G.time)}</b><small>survived</small></div>` +
    `</div>` +
    `<div class="osub"><span>hero <b>${h.name}</b></span><span><b>${BR.lootPicked}</b> loot</span><span><b>${fmtBig(G.dmg)}</b> damage</span></div>`;
  sfx(won ? 'levelUp' : 'die');
  setTimeout(() => { ov.style.display = 'grid'; }, won ? 650 : 900);
}

function brOnPlayerDeath(killerName) {
  if (!BR.on || BR.ended) return;
  brPushFeed(`${killerName || 'Rival'} eliminated You`, '#ff5a72');
  brShowEnd(false, killerName);
}

function royaleOnKill(e, quiet) {
  if (!BR.on) return;
  if (e.isBot) {
    BR.bots = BR.bots.filter(b => b !== e);
    if (e.barTex) e.barTex.dispose();
    BR.aliveCount = (P.alive ? 1 : 0) + BR.bots.length;
    const killer = e.killedBy || e._killerName || 'You';
    if (killer === 'You') BR.botKills++;
    brPushFeed(`${killer} eliminated ${e.botName}`, killer === 'You' ? '#f5c76b' : '#c8bfe0');

    /* Drop rival loot burst */
    if (!quiet) {
      brSpawnLoot('medkit', 1, e.x + 0.6, e.z);
      brSpawnLoot('ult', 1, e.x - 0.6, e.z);
      const bestK = ['armor', 'power', 'visor', 'boots'].sort((a, b) => e.gear[b] - e.gear[a])[0];
      const dropTier = Math.max(1, e.gear[bestK] || 1);
      brSpawnLoot(bestK, dropTier, e.x, e.z + 0.7);
      brEmitRipple(e.x, e.z, true, 12, 0xf5c76b);
    }
    if (P.alive && BR.bots.length === 0 && !BR.ended) {
      brShowEnd(true);
    }
  } else if (e.isGuardian && !quiet) {
    /* Neutral loot guardian drops high-tier Purple/Blue loot! */
    const kinds = ['armor', 'power', 'visor', 'boots'];
    const k = kinds[Math.floor(Math.random() * kinds.length)];
    brSpawnLoot(k, e.guardTier || 3, e.x, e.z);
    brSpawnLoot('medkit', 1, e.x + 0.8, e.z);
    toast('vault guardian <b>cleared!</b>');
  }
}

/* ---- Lifecycle: Start, Clean Stop, Frame Tick ---- */
function royaleStop() {
  BR.on = false;
  document.body.classList.remove('royale');
  if (BR.mapGroup) BR.mapGroup.visible = false;
  if (BR.fogGroup) BR.fogGroup.visible = false;
  if (BR.stormGroup) BR.stormGroup.visible = false;
  if (window.ENV) {
    for (let i = ENV.h0; i < ENV.h1; i++) {
      const o = ENV.world.children[i];
      if (o) o.visible = true;
    }
  }
  ARENA = ARENA0;
  brClearLoot();
  for (const r of [...BR.ripples]) { scene.remove(r.mesh); r.mat.dispose(); }
  BR.ripples = [];
  for (const p of [...BR.botProjs]) scene.remove(p.m);
  BR.botProjs = [];
  for (const b of [...BR.bots]) {
    scene.remove(b.g);
    if (b.barTex) b.barTex.dispose();
  }
  BR.bots = [];
  BR.feed = [];
  brRenderFeed();
  if ($('brMap')) $('brMap').style.display = 'none';
  if ($('brGear')) $('brGear').style.display = 'none';
  if ($('brBotBtn')) $('brBotBtn').style.display = 'none';
  const wSmall = $('stats')?.querySelector('div:first-child small');
  if (wSmall) wSmall.textContent = 'wave';
  const tSmall = $('stats')?.querySelector('div:nth-child(3) small');
  if (tSmall) tSmall.textContent = 'time';
  if ($('over')) $('over').querySelector('h2').innerHTML = 'you <b>fell</b>';
}

function royaleStart() {
  royaleStop();
  brBuildMap();
  brBuildFog();
  brBuildStorm();

  BR.on = true;
  BR.ended = false;
  BR.placed = 0;
  BR.botKills = 0;
  BR.lootPicked = 0;
  BR.gear = { armor: 0, power: 0, visor: 0, boots: 0 };
  BR.maxGuard = 0;
  BR.stepAcc = 0;
  BR.feed = [];
  BR.botAI = { goal: null, strafe: 1, strafeT: 0, stuckT: 0, lastX: 0, lastZ: 0 };

  ARENA = BR_ARENA;
  document.body.classList.add('royale');

  /* Hide classic meadow hedge ring; show walled academy courtyard + fog + storm */
  if (window.ENV) {
    for (let i = ENV.h0; i < ENV.h1; i++) {
      const o = ENV.world.children[i];
      if (o) o.visible = false;
    }
  }
  BR.mapGroup.visible = true;
  BR.fogGroup.visible = true;
  BR.stormGroup.visible = true;

  /* Randomize safe zone center slightly within inner courtyard */
  BR.storm = {
    cx: rnd(-6, 6), cz: rnd(-6, 6),
    r: 39, startR: 39, targetR: 39,
    phase: 0, timer: BR_PHASES[0].wait, shrinking: false, dps: BR_PHASES[0].dps, burnAcc: 0,
  };

  /* Configure player solo hero (NO team switching) */
  const cls = G.cls || 'sword';
  const cfg = BR_HERO[cls] || BR_HERO.sword;
  P.max = cfg.hp;
  P.hp = cfg.hp;
  P.guard = 0;
  hpGhost = cfg.hp;
  P.charge = 0;
  P.lv = 1; P.xp = 0;

  /* Equip the chosen hero cleanly */
  wrenMode(cls === 'bow');
  if (cls === 'bow') {
    Object.assign(WEAP.bow, WK.B.bow);
    P.slots = ['snipe', 'snare'];
    U.snipe = 1; U.snare = 1;
    setWeapon('bow');
    hero.setPalette(skinOf('bow'));
    teamKael(false);
    battleWarden.show(false);
  } else if (cls === 'support') {
    P.slots = ['flag', 'aegis'];
    U.flag = 1; U.aegis = 1;
    setWeapon('sword');
    setKnight(false); setScout(false); sword.visible = false; backSword.visible = false;
    hero.setPalette(skinOf('support'));
    teamKael(false);
    battleWarden.show(true);
  } else {
    P.slots = KAEL_SKILLS.slice();
    for (const k of P.slots) U[k] = 1;
    setWeapon('sword');
    hero.setPalette(skinOf('sword'));
    teamKael(true);
    battleWarden.show(false);
  }
  renderActs();
  renderHp();

  /* Clear any stray survival enemies/rocks */
  for (const e of [...enemies]) scene.remove(e.g);
  enemies.length = 0;
  for (const r of [...rocks]) scene.remove(r.g);
  rocks.length = 0;

  /* Pick evenly spaced perimeter spawn slots around the courtyard */
  const slots = [
    [-28, -28], [0, -30], [28, -28], [30, 0],
    [28,  28],  [0,  30], [-28, 28], [-30, 0],
    [-27, -10], [27, -10], [-27, 10], [27, 10],
  ];
  /* Shuffle slots */
  for (let i = slots.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [slots[i], slots[j]] = [slots[j], slots[i]];
  }
  const pSlot = slots[0];
  P.x = pSlot[0]; P.z = pSlot[1];
  P.face = Math.atan2(-P.x, -P.z);

  /* Spawn assigned opponent roster */
  const counts = { sword: 0, bow: 0, support: 0 };
  const list = [];
  for (const k of ['sword', 'bow', 'support']) {
    const n = Math.max(0, Math.min(8, BR.roster[k] | 0));
    for (let i = 0; i < n; i++) list.push(k);
  }
  if (!list.length) list.push('sword');
  list.forEach((bCls, idx) => {
    counts[bCls]++;
    const sl = slots[(idx + 1) % slots.length];
    const jitter = idx >= slots.length - 1 ? 2.4 : 0.6;
    let sx = clamp(sl[0] + rnd(-jitter, jitter), -BR_ARENA + 2.5, BR_ARENA - 2.5);
    let sz = clamp(sl[1] + rnd(-jitter, jitter), -BR_ARENA + 2.5, BR_ARENA - 2.5);
    if (brPointInWall(sx, sz, 1.0)) { sx = sl[0]; sz = sl[1]; }
    brSpawnBot(bCls, counts[bCls], sx, sz);
  });

  BR.totalFighters = 1 + BR.bots.length;
  BR.aliveCount = BR.totalFighters;

  brPopulateLootAndGuardians();
  if ($('brMap')) $('brMap').style.display = 'block';
  const wSmall = $('stats')?.querySelector('div:first-child small');
  if (wSmall) wSmall.textContent = 'alive';
  const tSmall = $('stats')?.querySelector('div:nth-child(3) small');
  if (tSmall) tSmall.textContent = 'zone';
  brRenderGearHUD();
  brUpdateBotToggleBtn();
  brUpdateFog();
  brDrawMinimap();
  toast(`<b>${BR.totalFighters}</b> heroes dropped in`);
}

function royaleTick(dt, raw) {
  if (!BR.on || G.title) return;
  brWallPush(P, 0.55);

  /* Mouse flashlight facing when manual & cursor moved recently */
  if (!BR.autoPlay && BR.mouseAim && performance.now() - BR.mouseAim.t < 3000 && P.alive && !P.tgt && P.roll <= 0) {
    P.aimPt = BR.mouseAim;
  } else if (P.aimPt && P.aimPt === BR.mouseAim) {
    P.aimPt = null;
  }

  /* Player footstep ripples when sprinting */
  if (P.alive && Math.hypot(P.vx, P.vz) > 3.2) {
    BR.stepAcc += raw;
    if (BR.stepAcc >= 0.58) {
      BR.stepAcc = 0;
      brEmitRipple(P.x, P.z, false, 2.8, 0xf5c76b);
    }
  }

  /* Tick rival bots */
  for (const b of [...BR.bots]) {
    if (b.state !== 'dead') brTickBot(b, dt, raw);
  }

  /* Hide/show neutral guardians by vision cone & keep them near home + wall-clipped */
  for (const e of enemies) {
    if (e.isBot || e.state === 'dead') continue;
    brWallPush(e, e.T.r);
    e.g.visible = brInVision(e.x, e.z);
  }

  brTickBotProjs(dt);
  brTickLoot(dt);
  brTickRipples(dt);
  brTickStorm(dt);
  brUpdateFog();

  /* Tick kill feed */
  let feedChanged = false;
  for (const f of [...BR.feed]) {
    f.t -= raw;
    if (f.t <= 0) { BR.feed.splice(BR.feed.indexOf(f), 1); feedChanged = true; }
  }
  if (feedChanged) brRenderFeed();

  /* Update top stats cleanly for Royale */
  $('waveT').textContent = `${BR.aliveCount}/${BR.totalFighters}`;
  $('killT').textContent = BR.botKills;
  const s = BR.storm;
  const zoneLabel = s.shrinking ? `-${Math.ceil(s.timer)}s` : fmt(Math.max(0, Math.ceil(s.timer)));
  $('timeT').textContent = zoneLabel;

  BR.minimapTick -= raw;
  if (BR.minimapTick <= 0) {
    BR.minimapTick = 0.08;
    brDrawMinimap();
  }
}

/* ---- Mouse cursor flashlight aiming (ground-plane raycast) ---- */
{
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), hit = new THREE.Vector3();
  renderer.domElement.addEventListener('pointermove', ev => {
    if (!BR.on || G.title || G.paused || !P.alive || BR.autoPlay || ev.pointerType === 'touch') return;
    const rect = renderer.domElement.getBoundingClientRect();
    ndc.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
    ndc.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
    ray.setFromCamera(ndc, camera);
    if (ray.ray.intersectPlane(plane, hit)) {
      BR.mouseAim = { x: hit.x, z: hit.z, t: performance.now() };
    }
  });
}

function brUpdateBotToggleBtn() {
  const b = $('brBotBtn');
  if (!b) return;
  b.style.display = BR.on && !G.title ? 'inline-flex' : 'none';
  b.classList.toggle('on', BR.autoPlay);
  b.setAttribute('aria-pressed', String(BR.autoPlay));
  b.textContent = BR.autoPlay ? 'bot: on' : 'bot: off';
}

function brToggleAuto(force) {
  BR.autoPlay = typeof force === 'boolean' ? force : !BR.autoPlay;
  brUpdateBotToggleBtn();
  if (BR.on) toast(BR.autoPlay ? 'bot autopilot <b>on</b>' : 'manual control <b>on</b>');
}

/* ---- Unified Bridge & Solo Battle Royale Match Setup UI ---- */
function royaleSet(on) { if (!on) royaleStop(); }
function royaleBegin() { royaleStart(); }
function royaleCollide(ent, r) { brWallPush(ent, r); }
function royalePointInWall(x, z, pad) { return brPointInWall(x, z, pad); }
function royaleInVision(x, z) { return brInVision(x, z); }
function royalePowerMult() { return brPowerMult(); }
function royaleSpeedMult() { return brBootsMult(); }
function royaleRangeBonus() { return brRangeMult(); }
function royaleRipple(x, z, kind, maxR) { brEmitRipple(x, z, kind !== 'step', maxR); }
function royaleEliminatePlayer(killer) { brOnPlayerDeath(killer); }
function royaleUpdateHud() { brUpdateBotToggleBtn(); }
function royalePlayerBotInput(dt) {
  if (!BR.on || !BR.autoPlay || !P.alive || G.title || G.paused) return null;
  const out = brComputeAutoInput(dt);
  if (out && out.aim) P.aimPt = out.aim;
  return out;
}

/* ---- Solo Match Setup UI (Hero + Custom Opponent Roster + Test Mode) ---- */
function royaleRenderSetup() {
  const host = $('brSetup');
  if (!host) return;
  const totalBots = (BR.roster.sword | 0) + (BR.roster.bow | 0) + (BR.roster.support | 0);
  const heroKey = G.cls === 'bow' || G.cls === 'support' ? G.cls : 'sword';
  G.cls = heroKey;
  host.innerHTML =
    `<div class="br-cols">` +
      `<div class="br-pane">` +
        `<div class="br-head"><b>Your hero</b><span>Solo · no switching</span></div>` +
        `<div class="br-heroes">` +
          ['sword', 'bow', 'support'].map(k => {
            const h = BR_HERO[k];
            const tip = k === 'sword' ? 'Wide close cone · Whirlwind + Cleave' : k === 'bow' ? 'Long corridor beam · Snipe + Root' : 'Wide cone · Rally + Vortex Pull';
            return `<button type="button" class="br-hbtn${heroKey === k ? ' on' : ''}" data-br-hero="${k}" style="--hc:${h.col}">` +
              `<i class="br-dot"></i><span><b>${h.name}</b><em>${h.role}</em><small>${tip}</small></span></button>`;
          }).join('') +
        `</div>` +
      `</div>` +
      `<div class="br-pane">` +
        `<div class="br-head"><b>Assign opponents</b><span>${totalBots} bots · ${totalBots + 1} in arena</span></div>` +
        `<div class="br-presets">` +
          `<button type="button" data-br-pre="bal">Balanced 9</button>` +
          `<button type="button" data-br-pre="duel">1v1 Duel</button>` +
          `<button type="button" data-br-pre="kaels">6 Kaels</button>` +
          `<button type="button" data-br-pre="wrens">6 Wrens</button>` +
          `<button type="button" data-br-pre="sols">6 Sols</button>` +
          `<button type="button" data-br-pre="full">Full 11</button>` +
        `</div>` +
        `<div class="br-roster">` +
          ['sword', 'bow', 'support'].map(k => {
            const h = BR_HERO[k], n = BR.roster[k] | 0;
            return `<div class="br-rrow" style="--hc:${h.col}">` +
              `<span class="br-rname"><i class="br-dot"></i><b>${h.name}</b><small>${h.role}</small></span>` +
              `<span class="br-cnt">` +
                `<button type="button" data-br-adj="${k}:-1" aria-label="Remove ${h.name}">-</button>` +
                `<strong>${n}</strong>` +
                `<button type="button" data-br-adj="${k}:1" aria-label="Add ${h.name}">+</button>` +
              `</span>` +
            `</div>`;
          }).join('') +
        `</div>` +
        `<div class="br-togs">` +
          `<button type="button" class="br-tog${BR.autoPlay ? ' on' : ''}" data-br-tog="auto">Watch bot play: ${BR.autoPlay ? 'ON' : 'OFF'}</button>` +
          `<button type="button" class="br-tog${BR.guardiansOn ? ' on' : ''}" data-br-tog="guard">Loot guardians: ${BR.guardiansOn ? 'ON' : 'OFF'}</button>` +
        `</div>` +
      `</div>` +
    `</div>` +
    `<div class="br-foot">` +
      `<button type="button" class="gb pri" id="brDrop">drop in</button>` +
      `<button type="button" class="back" id="brBack">back</button>` +
    `</div>`;
  if (typeof menuHero === 'function') menuHero();
}

function royaleBindSetup() {
  const host = $('brSetup');
  if (!host || host.dataset.bound) return;
  host.dataset.bound = '1';
  host.addEventListener('click', ev => {
    const b = ev.target.closest('button');
    if (!b) return;
    audio();
    if (b.dataset.brHero) {
      G.cls = b.dataset.brHero;
      SV.s.sel.char = G.cls;
      persist();
      royaleRenderSetup();
      return;
    }
    if (b.dataset.brPre) {
      const p = b.dataset.brPre;
      if (p === 'bal') BR.roster = { sword: 3, bow: 3, support: 3 };
      else if (p === 'duel') BR.roster = { sword: G.cls === 'sword' ? 0 : 1, bow: G.cls === 'sword' ? 1 : 0, support: 0 };
      else if (p === 'kaels') BR.roster = { sword: 6, bow: 0, support: 0 };
      else if (p === 'wrens') BR.roster = { sword: 0, bow: 6, support: 0 };
      else if (p === 'sols') BR.roster = { sword: 0, bow: 0, support: 6 };
      else if (p === 'full') BR.roster = { sword: 4, bow: 4, support: 3 };
      royaleRenderSetup();
      return;
    }
    if (b.dataset.brAdj) {
      const [k, delta] = b.dataset.brAdj.split(':');
      const next = clamp((BR.roster[k] | 0) + (+delta), 0, 8);
      const others = ['sword', 'bow', 'support'].reduce((s, ok) => s + (ok === k ? 0 : (BR.roster[ok] | 0)), 0);
      if (next + others < 1) return;
      BR.roster[k] = next;
      royaleRenderSetup();
      return;
    }
    if (b.dataset.brTog === 'auto') {
      BR.autoPlay = !BR.autoPlay;
      royaleRenderSetup();
      return;
    }
    if (b.dataset.brTog === 'guard') {
      BR.guardiansOn = !BR.guardiansOn;
      royaleRenderSetup();
      return;
    }
    if (b.id === 'brDrop') { startRoyale(); return; }
    if (b.id === 'brBack') { SCR.go('lobby'); }
  });

  const ab = $('brBotBtn');
  if (ab && !ab.dataset.bound) {
    ab.dataset.bound = '1';
    ab.addEventListener('click', () => brToggleAuto());
  }
}
if ($('brBotBtn') && !$('brBotBtn').dataset.bound) {
  $('brBotBtn').dataset.bound = '1';
  $('brBotBtn').addEventListener('click', () => brToggleAuto());
}

function startRoyale() {
  audio();
  academySet(false);
  kaelMode(false);
  G.mode = 'royale';
  SV.s.sel.char = G.cls;
  persist();
  startGame();
}

