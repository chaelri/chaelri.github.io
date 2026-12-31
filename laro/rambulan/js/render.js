// The island in 3D, seen by one shared camera that keeps every fighter in frame.
import * as THREE from "three";
import { GLTFLoader } from "../../karera/vendor/three/addons/loaders/GLTFLoader.js";
import { mergeGeometries } from "../../karera/vendor/three/addons/utils/BufferGeometryUtils.js";
import { R, SHORE, BOXES, CIRCLES, heightAt } from "./map.js";
import { RARITY_COLOR } from "./icons.js";

function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
function canvasTex(w, h, draw) {
  const c = document.createElement("canvas"); c.width = w; c.height = h;
  draw(c.getContext("2d"), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

export async function createWorld(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.1;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x7cc8f0);
  scene.fog = new THREE.Fog(0x9ad6f5, 120, 320);
  const Rn = rng(77);

  scene.add(new THREE.HemisphereLight(0xe6f6ff, 0x6a8a4a, 1.3));
  const sun = new THREE.DirectionalLight(0xfff0d0, 2.6);
  sun.position.set(40, 80, 30);
  sun.castShadow = true;
  sun.shadow.mapSize.set(4096, 4096);
  Object.assign(sun.shadow.camera, { left: -60, right: 60, top: 60, bottom: -60, near: 10, far: 200 });
  sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.4;
  scene.add(sun);

  // ---------------- ocean ----------------
  const seaGeo = new THREE.PlaneGeometry(420, 420, 90, 90).rotateX(-Math.PI / 2);
  const sea = new THREE.Mesh(seaGeo, new THREE.MeshStandardMaterial({ color: 0x23b5d8, roughness: 0.25, metalness: 0.1, flatShading: true }));
  sea.position.y = -0.95;   // waves peak at -0.6; the island's lowest dip is -0.2
  sea.receiveShadow = true;
  scene.add(sea);
  const foam = new THREE.Mesh(new THREE.RingGeometry(SHORE - 1.2, SHORE + 1.2, 96).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.55 }));
  foam.position.y = -0.7;
  scene.add(foam);

  // ---------------- island ----------------
  {
    const geo = new THREE.PlaneGeometry(2 * (SHORE + 8), 2 * (SHORE + 8), 140, 140).rotateX(-Math.PI / 2);
    const pos = geo.attributes.position, col = new Float32Array(pos.count * 3), c = new THREE.Color();
    const g1 = new THREE.Color(0x7ed957), g2 = new THREE.Color(0x6cc84a), sand = new THREE.Color(0xf3dfa2), wet = new THREE.Color(0xd8c088), dirt = new THREE.Color(0xc9a46a);
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), z = pos.getZ(i), d = Math.hypot(x, z);
      pos.setY(i, heightAt(x, z));
      c.copy(Math.floor((x + z) / 6) % 2 ? g1 : g2);
      if (d < 12) c.lerp(dirt, 0.55 * (1 - d / 12));   // trampled courtyard
      if (d > R - 3) c.lerp(sand, Math.min(1, (d - R + 3) / 4));
      if (d > SHORE - 1) c.copy(wet);
      const n = Math.sin(x * 0.9) * Math.cos(z * 0.7) * 0.025;
      col[i * 3] = c.r + n; col[i * 3 + 1] = c.g + n; col[i * 3 + 2] = c.b + n;
    }
    geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
    geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true }));
    m.receiveShadow = true;
    scene.add(m);
    // grass tufts + flowers
    const tuft = new THREE.InstancedMesh(new THREE.ConeGeometry(0.12, 0.5, 4).translate(0, 0.25, 0), new THREE.MeshLambertMaterial({ color: 0x4fae38 }), 900);
    const flower = new THREE.InstancedMesh(new THREE.SphereGeometry(0.13, 6, 4), new THREE.MeshLambertMaterial(), 220);
    const M = new THREE.Matrix4(), cc = new THREE.Color();
    let ti = 0, fi = 0;
    while (ti < 900) {
      const a = Rn() * 6.28, r = 13 + Rn() * (R - 16), x = Math.cos(a) * r, z = Math.sin(a) * r;
      M.makeTranslation(x, heightAt(x, z), z); tuft.setMatrixAt(ti++, M);
      if (fi < 220 && Rn() < 0.25) { M.makeTranslation(x + 0.3, heightAt(x, z) + 0.3, z); flower.setMatrixAt(fi, M); flower.setColorAt(fi++, cc.setHex([0xff7ac0, 0xffd21f, 0xffffff, 0xc58cff][Math.floor(Rn() * 4)])); }
    }
    flower.count = fi;
    scene.add(tuft, flower);
  }

  // ---------------- obstacles ----------------
  const crateTex = canvasTex(128, 128, (x, w, h) => {
    x.fillStyle = "#c98a4b"; x.fillRect(0, 0, w, h);
    x.strokeStyle = "#8a5526"; x.lineWidth = 6;
    for (let i = 0; i < 4; i++) { x.beginPath(); x.moveTo(0, i * 32 + 16); x.lineTo(w, i * 32 + 16); x.stroke(); }
    x.lineWidth = 12; x.strokeStyle = "#7a4518"; x.strokeRect(6, 6, w - 12, h - 12);
    x.beginPath(); x.moveTo(10, 10); x.lineTo(w - 10, h - 10); x.stroke();
  });
  const stone = new THREE.MeshStandardMaterial({ color: 0xd2c3a3, roughness: 0.9 });
  const stoneTop = new THREE.MeshStandardMaterial({ color: 0x9fb57a, roughness: 0.9 });
  const crateMat = new THREE.MeshStandardMaterial({ map: crateTex, roughness: 0.8 });
  for (const b of BOXES) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(b.w, b.h, b.d), b.kind === "wall" ? stone : crateMat);
    m.position.set(b.x, b.h / 2, b.z);
    m.castShadow = m.receiveShadow = true;
    scene.add(m);
    if (b.kind === "wall") {
      const cap = new THREE.Mesh(new THREE.BoxGeometry(b.w + 0.2, 0.25, b.d + 0.2), stoneTop);
      cap.position.set(b.x, b.h + 0.1, b.z);
      cap.castShadow = true;
      scene.add(cap);
    }
  }
  const rockMat = new THREE.MeshStandardMaterial({ color: 0x9a9fa8, roughness: 0.95, flatShading: true });
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0xa0723f, roughness: 0.9 });
  const leafMat = new THREE.MeshStandardMaterial({ color: 0x36b04a, roughness: 0.7, flatShading: true, side: THREE.DoubleSide });
  for (const c of CIRCLES) {
    if (c.kind === "rock") {
      const m = new THREE.Mesh(new THREE.DodecahedronGeometry(c.r * 1.05, 0), rockMat);
      m.position.set(c.x, c.r * 0.55, c.z);
      m.scale.y = 0.75;
      m.rotation.set(Rn(), Rn() * 6, Rn());
      m.castShadow = m.receiveShadow = true;
      scene.add(m);
    } else {
      const palm = new THREE.Group();
      const lean = (Rn() - 0.5) * 0.5;
      for (let k = 0; k < 6; k++) {
        const seg = new THREE.Mesh(new THREE.CylinderGeometry(0.32 - k * 0.025, 0.38 - k * 0.025, 1.1, 8), trunkMat);
        seg.position.set(Math.sin(lean) * k * 0.35 * k * 0.2, 0.55 + k * 1.0, 0);
        seg.castShadow = true;
        palm.add(seg);
      }
      const top = new THREE.Vector3(Math.sin(lean) * 5 * 0.35 * 5 * 0.2, 6.2, 0);
      for (let k = 0; k < 7; k++) {
        const leaf = new THREE.Mesh(new THREE.ConeGeometry(0.7, 4.2, 4, 1, true).translate(0, 2.1, 0), leafMat);
        leaf.scale.z = 0.25;
        leaf.position.copy(top);
        leaf.rotation.set(0, (k / 7) * Math.PI * 2, 1.9);
        leaf.rotation.order = "YZX";
        leaf.castShadow = true;
        palm.add(leaf);
      }
      for (let k = 0; k < 3; k++) {
        const coco = new THREE.Mesh(new THREE.SphereGeometry(0.28, 8, 6), new THREE.MeshStandardMaterial({ color: 0x6b4a1f }));
        coco.position.set(top.x + Math.cos(k * 2.1) * 0.4, top.y - 0.4, Math.sin(k * 2.1) * 0.4);
        palm.add(coco);
      }
      palm.position.set(c.x, 0, c.z);
      palm.rotation.y = Rn() * 6.28;
      scene.add(palm);
    }
  }
  // distant islets on the horizon
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2 + Rn(), r = 150 + Rn() * 60;
    const m = new THREE.Mesh(new THREE.ConeGeometry(14 + Rn() * 16, 10 + Rn() * 22, 7), new THREE.MeshLambertMaterial({ color: 0x5aa83c, flatShading: true }));
    m.position.set(Math.cos(a) * r, 2, Math.sin(a) * r);
    scene.add(m);
  }

  // ---------------- critters ----------------
  const loader = new GLTFLoader();
  const models = {};
  await Promise.all(["yhon", "axolotl", "capybara", "hedgehog"].map((id) => new Promise((res) => {
    loader.load(`../karera/assets/${id}.glb`, (gl) => {
      const byMat = new Map();
      gl.scene.updateMatrixWorld(true);
      gl.scene.traverse((o) => {
        if (!o.isMesh) return;
        const geo = o.geometry.clone().applyMatrix4(o.matrixWorld);
        for (const k of Object.keys(geo.attributes)) if (!["position", "normal"].includes(k)) geo.deleteAttribute(k);
        if (!byMat.has(o.material.uuid)) byMat.set(o.material.uuid, { mat: o.material, geos: [] });
        byMat.get(o.material.uuid).geos.push(geo.index ? geo.toNonIndexed() : geo);
      });
      const grp = new THREE.Group();
      for (const { mat, geos } of byMat.values()) {
        const merged = mergeGeometries(geos);
        if (!merged) continue;
        const m = new THREE.Mesh(merged, mat);
        m.castShadow = true;
        grp.add(m);
      }
      models[id] = grp;
      res();
    }, undefined, () => res());
  })));
  const ghostMat = new THREE.MeshBasicMaterial({ color: 0xeef2ff, transparent: true, opacity: 0.42, depthWrite: false });

  // ---------------- shared VFX textures + stylized 3D materials ----------------
  const glowDiscTex = canvasTex(128, 128, (x, w, h) => {
    const g = x.createRadialGradient(w / 2, h / 2, 4, w / 2, h / 2, w / 2);
    g.addColorStop(0, "rgba(255,255,255,0.85)");
    g.addColorStop(0.45, "rgba(255,255,255,0.35)");
    g.addColorStop(1, "rgba(255,255,255,0)");
    x.fillStyle = g; x.fillRect(0, 0, w, h);
  });
  const rarityRingTex = canvasTex(128, 128, (x, w, h) => {
    const cx = w / 2, cy = h / 2;
    x.strokeStyle = "#ffffff"; x.lineWidth = 7;
    x.beginPath(); x.arc(cx, cy, 48, 0, Math.PI * 2); x.stroke();
    x.globalCompositeOperation = "destination-out";
    for (let i = 0; i < 4; i++) {
      x.save(); x.translate(cx, cy); x.rotate((i * Math.PI) / 2 + Math.PI / 4);
      x.fillRect(-5, -60, 10, 24);
      x.restore();
    }
    x.globalCompositeOperation = "source-over";
    x.fillStyle = "#ffffff";
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2;
      x.beginPath(); x.arc(cx + Math.cos(a) * 48, cy + Math.sin(a) * 48, 6, 0, Math.PI * 2); x.fill();
    }
  });
  const beamTex = canvasTex(64, 256, (x, w, h) => {
    const g = x.createLinearGradient(0, h, 0, 0);
    g.addColorStop(0, "rgba(255,255,255,0.85)");
    g.addColorStop(0.25, "rgba(255,255,255,0.38)");
    g.addColorStop(0.75, "rgba(255,255,255,0.08)");
    g.addColorStop(1, "rgba(255,255,255,0)");
    x.fillStyle = g; x.fillRect(0, 0, w, h);
    x.fillStyle = "rgba(255,255,255,0.22)";
    x.fillRect(10, 0, 6, h); x.fillRect(36, 0, 10, h);
  });
  const shockRingTex = canvasTex(128, 128, (x, w, h) => {
    const cx = w / 2, cy = h / 2;
    const g = x.createRadialGradient(cx, cy, 34, cx, cy, 62);
    g.addColorStop(0, "rgba(255,255,255,0)");
    g.addColorStop(0.55, "rgba(255,255,255,0.35)");
    g.addColorStop(0.84, "rgba(255,255,255,0.98)");
    g.addColorStop(0.95, "rgba(255,255,255,0.6)");
    g.addColorStop(1, "rgba(255,255,255,0)");
    x.fillStyle = g; x.fillRect(0, 0, w, h);
  });
  const scorchTex = canvasTex(128, 128, (x, w, h) => {
    const cx = w / 2, cy = h / 2;
    const g = x.createRadialGradient(cx, cy, 6, cx, cy, 60);
    g.addColorStop(0, "rgba(18,14,12,0.82)");
    g.addColorStop(0.42, "rgba(32,22,16,0.62)");
    g.addColorStop(0.75, "rgba(45,30,18,0.22)");
    g.addColorStop(1, "rgba(30,20,14,0)");
    x.fillStyle = g; x.fillRect(0, 0, w, h);
    x.strokeStyle = "rgba(12,10,8,0.4)"; x.lineWidth = 3;
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2 + 0.2;
      x.beginPath(); x.moveTo(cx + Math.cos(a) * 14, cy + Math.sin(a) * 14);
      x.lineTo(cx + Math.cos(a) * 50, cy + Math.sin(a) * 50); x.stroke();
    }
  });

  const std = (color, opts = {}) => new THREE.MeshStandardMaterial(Object.assign({ color, roughness: 0.42, metalness: 0.1 }, opts));
  const MAT = {
    olive: std(0x4f7a2f, { roughness: 0.45, metalness: 0.28 }),
    darkMetal: std(0x2e333d, { roughness: 0.35, metalness: 0.65 }),
    steel: std(0x5d6473, { roughness: 0.32, metalness: 0.6 }),
    gold: std(0xffc21a, { roughness: 0.25, metalness: 0.78, emissive: 0x4a2e00, emissiveIntensity: 0.35 }),
    crimson: std(0xe8312b, { roughness: 0.3, metalness: 0.15, emissive: 0x4a0808, emissiveIntensity: 0.25 }),
    wood: std(0x8c5326, { roughness: 0.72, metalness: 0.04 }),
    rattan: std(0xc98a42, { roughness: 0.65, metalness: 0.05 }),
    lime: std(0x2fd158, { roughness: 0.35, emissive: 0x0a3d18, emissiveIntensity: 0.25 }),
    scope: std(0xb06bff, { roughness: 0.25, metalness: 0.4, emissive: 0x5d24b8, emissiveIntensity: 0.6 }),
    lens: new THREE.MeshBasicMaterial({ color: 0xb8f6ff }),
    band: std(0xff3838, { roughness: 0.5 }),
    white: std(0xfafbff, { roughness: 0.35 }),
    cocoGreen: std(0x4db838, { roughness: 0.55 }),
    cocoCream: std(0xfff4d4, { roughness: 0.5 }),
    cocoJuice: new THREE.MeshStandardMaterial({ color: 0xd9fff8, roughness: 0.15, metalness: 0.1, emissive: 0x3ad6c8, emissiveIntensity: 0.2 }),
    strawPink: std(0xff5fa8, { roughness: 0.3, emissive: 0x6b1040, emissiveIntensity: 0.2 }),
    leaf: std(0x2a9436, { roughness: 0.55 }),
    shieldCore: std(0x36b5ff, { roughness: 0.18, metalness: 0.3, emissive: 0x1068cc, emissiveIntensity: 0.65 }),
    shieldGem: new THREE.MeshStandardMaterial({ color: 0xaef6ff, emissive: 0x3fc4ff, emissiveIntensity: 1.1, roughness: 0.1 }),
    bombBody: std(0x1f222b, { roughness: 0.24, metalness: 0.55 }),
    brass: std(0xd99b26, { roughness: 0.28, metalness: 0.78 }),
    wick: std(0xc29258, { roughness: 0.85 }),
    spark: new THREE.MeshBasicMaterial({ color: 0xffe46b }),
    sparkCore: new THREE.MeshBasicMaterial({ color: 0xffffff }),
    shoeRed: std(0xeb2f2b, { roughness: 0.32, emissive: 0x450505, emissiveIntensity: 0.2 }),
    wingGold: std(0xffd21f, { roughness: 0.22, metalness: 0.5, emissive: 0x8a5800, emissiveIntensity: 0.5 }),
    flameOut: new THREE.MeshBasicMaterial({ color: 0xff5500, transparent: true, opacity: 0.92, depthWrite: false }),
    flameIn: new THREE.MeshBasicMaterial({ color: 0xffe85c, transparent: true, opacity: 0.96, depthWrite: false }),
  };

  function addM(parent, geo, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    if (rx || ry || rz) m.rotation.set(rx, ry, rz);
    m.castShadow = true;
    parent.add(m);
    return m;
  }

  // Stylized 3D weapon models (used both in hand and on ground pickups)
  function weaponProp(type, forPickup = false) {
    const g = new THREE.Group();
    if (type === "arnis") {
      const stick = (rz, xOff = 0) => {
        const s = new THREE.Group();
        addM(s, new THREE.CylinderGeometry(0.055, 0.055, 1.32, 10), MAT.rattan, 0, 0, 0, Math.PI / 2 - 0.35);
        addM(s, new THREE.CylinderGeometry(0.064, 0.064, 0.34, 10), MAT.crimson, 0, -0.15, -0.34, Math.PI / 2 - 0.35);
        addM(s, new THREE.CylinderGeometry(0.066, 0.066, 0.07, 10), MAT.gold, 0, -0.08, -0.16, Math.PI / 2 - 0.35);
        s.position.set(xOff, 0.08, forPickup ? 0 : 0.45);
        s.rotation.z = rz;
        g.add(s);
      };
      if (forPickup) { stick(0.55, -0.05); stick(-0.55, 0.05); }
      else stick(0, 0);
    } else if (type === "tirador") {
      addM(g, new THREE.CylinderGeometry(0.055, 0.065, 0.46, 8), MAT.wood, 0, -0.12, 0.25);
      addM(g, new THREE.CylinderGeometry(0.045, 0.05, 0.42, 8), MAT.wood, -0.16, 0.2, 0.25, 0, 0, 0.55);
      addM(g, new THREE.CylinderGeometry(0.045, 0.05, 0.42, 8), MAT.wood, 0.16, 0.2, 0.25, 0, 0, -0.55);
      addM(g, new THREE.CylinderGeometry(0.02, 0.02, 0.44, 6), MAT.band, 0, 0.32, 0.16, 0, 0, Math.PI / 2);
      addM(g, new THREE.SphereGeometry(0.075, 8, 6), MAT.steel, 0, 0.32, 0.1);
      if (forPickup) g.position.z = -0.22;
    } else if (type === "ripple") {
      addM(g, new THREE.BoxGeometry(0.18, 0.22, 0.72), MAT.darkMetal, 0, 0.02, 0.38);
      addM(g, new THREE.CylinderGeometry(0.045, 0.045, 0.28, 8), MAT.steel, 0, 0.04, 0.84, Math.PI / 2);
      addM(g, new THREE.BoxGeometry(0.11, 0.34, 0.13), MAT.lime, 0, -0.2, 0.46, 0.22);
      addM(g, new THREE.BoxGeometry(0.11, 0.22, 0.12), MAT.darkMetal, 0, -0.15, 0.12, -0.2);
      addM(g, new THREE.BoxGeometry(0.08, 0.08, 0.16), MAT.lime, 0, 0.16, 0.32);
      if (forPickup) g.position.z = -0.4;
    } else if (type === "boga") {
      addM(g, new THREE.BoxGeometry(0.19, 0.2, 0.5), MAT.wood, 0, -0.04, 0.06, -0.18);
      addM(g, new THREE.CylinderGeometry(0.062, 0.062, 0.96, 10), MAT.steel, -0.055, 0.05, 0.62, Math.PI / 2);
      addM(g, new THREE.CylinderGeometry(0.062, 0.062, 0.96, 10), MAT.steel, 0.055, 0.05, 0.62, Math.PI / 2);
      addM(g, new THREE.BoxGeometry(0.22, 0.12, 0.32), MAT.wood, 0, -0.03, 0.52);
      addM(g, new THREE.BoxGeometry(0.23, 0.16, 0.08), MAT.gold, 0, 0.04, 0.92);
      if (forPickup) g.position.z = -0.5;
    } else if (type === "paltik") {
      addM(g, new THREE.CylinderGeometry(0.055, 0.065, 1.38, 10), MAT.steel, 0, 0.04, 0.66, Math.PI / 2);
      addM(g, new THREE.CylinderGeometry(0.08, 0.07, 0.14, 10), MAT.darkMetal, 0, 0.04, 1.36, Math.PI / 2);
      addM(g, new THREE.BoxGeometry(0.16, 0.2, 0.54), MAT.wood, 0, -0.05, 0.04, -0.14);
      addM(g, new THREE.CylinderGeometry(0.08, 0.08, 0.44, 10), MAT.scope, 0, 0.2, 0.44, Math.PI / 2);
      addM(g, new THREE.CircleGeometry(0.068, 10), MAT.lens, 0, 0.2, 0.67);
      addM(g, new THREE.BoxGeometry(0.07, 0.12, 0.06), MAT.darkMetal, 0, 0.12, 0.34);
      addM(g, new THREE.BoxGeometry(0.07, 0.12, 0.06), MAT.darkMetal, 0, 0.12, 0.54);
      if (forPickup) g.position.z = -0.55;
    } else if (type === "bazooka") {
      // Shoulder-mounted rocket launcher with flared exhaust bell, gold flange, sight, and visible red warhead!
      addM(g, new THREE.CylinderGeometry(0.165, 0.165, 1.24, 14), MAT.olive, 0, 0.14, 0.22, Math.PI / 2);
      addM(g, new THREE.CylinderGeometry(0.165, 0.25, 0.26, 14), MAT.darkMetal, 0, 0.14, -0.5, Math.PI / 2);
      addM(g, new THREE.CylinderGeometry(0.215, 0.215, 0.13, 14), MAT.gold, 0, 0.14, 0.84, Math.PI / 2);
      addM(g, new THREE.CylinderGeometry(0.175, 0.175, 0.11, 14), MAT.gold, 0, 0.14, 0.12, Math.PI / 2);
      addM(g, new THREE.BoxGeometry(0.11, 0.24, 0.12), MAT.darkMetal, 0, -0.08, 0.28, -0.18);
      addM(g, new THREE.BoxGeometry(0.04, 0.16, 0.04), MAT.gold, 0, 0.36, 0.66);
      const warhead = new THREE.Group();
      addM(warhead, new THREE.ConeGeometry(0.16, 0.36, 12), MAT.crimson, 0, 0, 0.18, Math.PI / 2);
      addM(warhead, new THREE.CylinderGeometry(0.14, 0.14, 0.12, 12), MAT.white, 0, 0, -0.02, Math.PI / 2);
      warhead.position.set(0, 0.14, 0.88);
      g.add(warhead);
      g.userData.warhead = warhead;
      if (forPickup) g.position.set(0, -0.08, -0.2);
    }
    return g;
  }

  // Extruded heater-shield geometries for a crisp, true 3D Kalasag silhouette from every angle
  const shieldShape = (s) => {
    const sh = new THREE.Shape();
    sh.moveTo(0, 0.48 * s);
    sh.lineTo(0.42 * s, 0.34 * s);
    sh.lineTo(0.40 * s, -0.04 * s);
    sh.quadraticCurveTo(0.32 * s, -0.34 * s, 0, -0.54 * s);
    sh.quadraticCurveTo(-0.32 * s, -0.34 * s, -0.40 * s, -0.04 * s);
    sh.lineTo(-0.42 * s, 0.34 * s);
    sh.closePath();
    return sh;
  };
  const kalasagRimGeo = new THREE.ExtrudeGeometry(shieldShape(1.0), { depth: 0.12, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.03, bevelSegments: 2 }).translate(0, 0, -0.06);
  const kalasagCoreGeo = new THREE.ExtrudeGeometry(shieldShape(0.8), { depth: 0.16, bevelEnabled: true, bevelThickness: 0.025, bevelSize: 0.02, bevelSegments: 2 }).translate(0, 0, -0.08);

  // Stylized 3D models for pickable consumable items
  function itemModel3D(type) {
    const g = new THREE.Group();
    if (type === "buko") {
      addM(g, new THREE.SphereGeometry(0.46, 14, 12), MAT.cocoGreen, 0, 0.04, 0);
      addM(g, new THREE.CylinderGeometry(0.31, 0.36, 0.16, 14), MAT.cocoCream, 0, 0.38, 0);
      addM(g, new THREE.CylinderGeometry(0.25, 0.25, 0.05, 14), MAT.cocoJuice, 0, 0.45, 0);
      // Bent pink straw
      addM(g, new THREE.CylinderGeometry(0.05, 0.05, 0.5, 8), MAT.strawPink, 0.09, 0.62, 0, 0, 0, -0.2);
      addM(g, new THREE.CylinderGeometry(0.05, 0.05, 0.28, 8), MAT.strawPink, 0.24, 0.85, 0, 0, 0, -1.05);
      // Little leaf accent
      const leaf = addM(g, new THREE.ConeGeometry(0.15, 0.42, 5), MAT.leaf, -0.28, 0.46, 0.08, 0.2, 0, 0.9);
      leaf.scale.z = 0.35;
    } else if (type === "kalasag") {
      // True extruded 3D heater shield with gold rim, electric-cyan core, and faceted center diamond
      addM(g, kalasagRimGeo, MAT.gold, 0, 0.04, 0);
      addM(g, kalasagCoreGeo, MAT.shieldCore, 0, 0.04, 0);
      addM(g, new THREE.OctahedronGeometry(0.16, 0), MAT.shieldGem, 0, 0.06, 0.12).scale.set(0.85, 1.3, 0.55);
      addM(g, new THREE.OctahedronGeometry(0.16, 0), MAT.shieldGem, 0, 0.06, -0.12).scale.set(0.85, 1.3, 0.55);
    } else if (type === "bomba") {
      addM(g, new THREE.SphereGeometry(0.4, 16, 12), MAT.bombBody, 0, 0, 0);
      addM(g, new THREE.CylinderGeometry(0.14, 0.17, 0.16, 12), MAT.brass, 0, 0.4, 0);
      addM(g, new THREE.CylinderGeometry(0.035, 0.04, 0.26, 8), MAT.wick, 0.06, 0.56, 0, 0, 0, -0.45);
      const spark = new THREE.Group();
      spark.position.set(0.15, 0.68, 0);
      const sOut = new THREE.Mesh(new THREE.OctahedronGeometry(0.14, 0), MAT.spark);
      const sIn = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), MAT.sparkCore);
      spark.add(sOut, sIn);
      g.add(spark);
      g.userData.spark = spark;
    } else if (type === "shoes") {
      // Twin vibrant red arcade sneakers with crisp white soles and golden speed wings!
      const oneShoe = (xOff, zOff, rotY) => {
        const s = new THREE.Group();
        addM(s, new THREE.BoxGeometry(0.28, 0.12, 0.68), MAT.white, 0, -0.14, 0);
        addM(s, new THREE.BoxGeometry(0.26, 0.22, 0.6), MAT.shoeRed, 0, 0.02, -0.02);
        addM(s, new THREE.BoxGeometry(0.24, 0.2, 0.26), MAT.shoeRed, 0, 0.18, -0.18);
        addM(s, new THREE.BoxGeometry(0.28, 0.06, 0.24), MAT.white, 0, 0.06, 0.12);
        // Wing accent on outer heel
        const w1 = addM(s, new THREE.BoxGeometry(0.04, 0.14, 0.34), MAT.wingGold, 0.15, 0.18, -0.28, 0.35, 0.25, 0);
        const w2 = addM(s, new THREE.BoxGeometry(0.04, 0.1, 0.26), MAT.wingGold, -0.15, 0.18, -0.28, 0.35, -0.25, 0);
        w1.castShadow = w2.castShadow = false;
        s.position.set(xOff, 0.05, zOff);
        s.rotation.y = rotY;
        g.add(s);
      };
      oneShoe(-0.2, 0.08, 0.18);
      oneShoe(0.2, -0.08, -0.18);
    }
    return g;
  }

  function makeRocketMesh() {
    const g = new THREE.Group();
    const body = new THREE.Group();
    // Metallic body + crimson warhead + gold collar + 4 fins
    addM(body, new THREE.CylinderGeometry(0.15, 0.13, 0.72, 12), MAT.olive, 0, 0, -0.05, Math.PI / 2);
    addM(body, new THREE.CylinderGeometry(0.16, 0.16, 0.08, 12), MAT.gold, 0, 0, 0.26, Math.PI / 2);
    addM(body, new THREE.ConeGeometry(0.16, 0.44, 12), MAT.crimson, 0, 0, 0.52, Math.PI / 2);
    addM(body, new THREE.CylinderGeometry(0.11, 0.15, 0.12, 10), MAT.darkMetal, 0, 0, -0.44, Math.PI / 2);
    for (let i = 0; i < 4; i++) {
      const fin = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.28, 0.24), MAT.crimson);
      const a = (i * Math.PI) / 2 + Math.PI / 4;
      fin.position.set(Math.cos(a) * 0.16, Math.sin(a) * 0.16, -0.34);
      fin.rotation.z = a + Math.PI / 2;
      body.add(fin);
    }
    // Dual-layer glowing thruster flame cones behind the nozzle
    const flameOut = new THREE.Mesh(new THREE.ConeGeometry(0.24, 1.2, 10).rotateX(-Math.PI / 2).translate(0, 0, -0.6), MAT.flameOut);
    flameOut.position.z = -0.46;
    const flameIn = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.7, 8).rotateX(-Math.PI / 2).translate(0, 0, -0.35), MAT.flameIn);
    flameIn.position.z = -0.46;
    body.add(flameOut, flameIn);
    body.scale.setScalar(1.45);
    g.add(body);
    // Warm dynamic light casting onto the ground below the rocket
    const light = new THREE.PointLight(0xff7714, 24, 12);
    light.position.set(0, 0.3, -0.3);
    g.add(light);
    // Vivid orange ground glow disc underneath so flight path pops in daylight
    const floorGlow = new THREE.Mesh(new THREE.PlaneGeometry(2.5, 2.5).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({
      map: glowDiscTex, color: 0xff6200, transparent: true, opacity: 0.52, depthWrite: false,
    }));
    floorGlow.position.y = -0.92;
    g.add(floorGlow);
    g.userData = { body, flameOut, flameIn, light, floorGlow };
    return g;
  }

  const fighters = new Map();
  function fighter(p) {
    let f = fighters.get(p.id);
    if (f && f.char === p.char) return f;
    if (f) { scene.remove(f.root); fighters.delete(p.id); }
    const root = new THREE.Group(), body = new THREE.Group();
    root.add(body);
    const model = models[p.char] ? models[p.char].clone() : new THREE.Mesh(new THREE.SphereGeometry(0.6), new THREE.MeshStandardMaterial({ color: p.color }));
    model.scale.setScalar(models[p.char] ? 0.031 : 1);
    body.add(model);
    const ghost = models[p.char] ? models[p.char].clone() : model.clone();
    ghost.traverse((o) => { if (o.isMesh) { o.material = ghostMat; o.castShadow = false; } });
    ghost.scale.setScalar(models[p.char] ? 0.031 : 1);
    ghost.visible = false;
    root.add(ghost);
    const ring = new THREE.Mesh(new THREE.RingGeometry(1.0, 1.28, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: p.color, transparent: true, opacity: 0.9 }));
    ring.position.y = 0.06;
    root.add(ring);
    const hand = new THREE.Group();
    hand.position.set(-0.8, 0.85, 0.3);
    hand.scale.setScalar(1.35);
    body.add(hand);
    scene.add(root);
    const myCrown = crown(0.85);
    myCrown.position.y = 2.25;
    myCrown.visible = false;
    body.add(myCrown);
    const aura = new THREE.Mesh(new THREE.RingGeometry(1.35, 1.75, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffd21f, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false }));
    aura.position.y = 0.07;
    root.add(aura);
    // Persistent 3D Kalasag energy shield bubble (NormalBlending so electric cyan pops crisply in bright daylight!)
    const shieldBubble = new THREE.Group();
    const shieldShell = new THREE.Mesh(new THREE.IcosahedronGeometry(1.42, 1), new THREE.MeshBasicMaterial({
      color: 0x169eff, transparent: true, opacity: 0.24, depthWrite: false, side: THREE.DoubleSide,
    }));
    const shieldWire = new THREE.Mesh(new THREE.IcosahedronGeometry(1.45, 1), new THREE.MeshBasicMaterial({
      color: 0x00d9ff, transparent: true, opacity: 0.65, wireframe: true, depthWrite: false,
    }));
    shieldBubble.add(shieldShell, shieldWire);
    shieldBubble.position.y = 1.1;
    shieldBubble.visible = false;
    root.add(shieldBubble);
    // Persistent 3D Rubber Shoes speed aura ring at the fighter's feet
    const speedRing = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 3.2).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({
      map: rarityRingTex, color: 0xff3b1f, transparent: true, opacity: 0.9, depthWrite: false,
    }));
    speedRing.position.y = 0.09;
    speedRing.visible = false;
    root.add(speedRing);
    f = {
      root, body, model, ghost, ring, hand, held: null, prop: null, bob: 0, squash: 0,
      recoil: 0, swingT: 0, shieldFlash: 0, crown: myCrown, aura, shieldBubble, shieldShell, shieldWire, speedRing, char: p.char,
    };
    fighters.set(p.id, f);
    return f;
  }

  // ---------------- chests ----------------
  const chestMeshes = [];
  function chestMesh(gold) {
    const g = new THREE.Group();
    const wood = new THREE.MeshStandardMaterial({ color: gold ? 0xe0a21a : 0x9a5b2a, roughness: 0.6, metalness: gold ? 0.5 : 0 });
    const trim = new THREE.MeshStandardMaterial({ color: gold ? 0xfff1a0 : 0xffc928, roughness: 0.3, metalness: 0.8, emissive: gold ? 0x6a4a00 : 0x2a1c00 });
    const base = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.8, 0.9), wood); base.position.y = 0.4; base.castShadow = true;
    const band = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.14, 0.95), trim); band.position.y = 0.7;
    const lidPivot = new THREE.Group(); lidPivot.position.set(0, 0.8, -0.45);
    const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 1.4, 16, 1, false, 0, Math.PI).rotateZ(Math.PI / 2), wood);
    lid.position.set(0, 0, 0.45); lid.castShadow = true;
    const lock = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.3, 0.1), trim); lock.position.set(0, 0.62, 0.48);
    lidPivot.add(lid);
    g.add(base, band, lidPivot, lock);
    const glow = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.9, 6, 20, 1, true), new THREE.MeshBasicMaterial({ color: gold ? 0xffd21f : 0xfff1c0, transparent: true, opacity: 0.18, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    glow.position.y = 3;
    g.add(glow);
    const prog = new THREE.Mesh(new THREE.RingGeometry(1.3, 1.55, 40, 1, 0, Math.PI * 2).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.95 }));
    prog.position.y = 0.08;
    g.add(prog);
    g.scale.setScalar(1.3);
    scene.add(g);
    return { g, lidPivot, glow, prog };
  }

  // ---------------- loot on the ground (3D stylized pickups + rarity pedestals) ----------------
  const beamGeo = new THREE.CylinderGeometry(0.24, 0.52, 1, 14, 1, true).translate(0, 0.5, 0);
  const lootPlaneGeo = new THREE.PlaneGeometry(2.1, 2.1).rotateX(-Math.PI / 2);
  const lootShadowGeo = new THREE.CircleGeometry(0.55, 16).rotateX(-Math.PI / 2);
  const lootShadowMat = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.28, depthWrite: false });
  const RARITY_BEAM_H = [2.4, 4.0, 5.5, 7.4];
  const RARITY_BEAM_OP = [0.22, 0.32, 0.42, 0.54];
  const lootMeshes = new Map();
  function lootMesh(it) {
    let m = lootMeshes.get(it.id);
    if (m) return m;
    const g = new THREE.Group();
    const rIdx = Math.max(0, Math.min(3, it.rarity));
    const col = new THREE.Color(RARITY_COLOR[rIdx]);
    const beamMat = new THREE.MeshBasicMaterial({
      map: beamTex, color: col, transparent: true, opacity: RARITY_BEAM_OP[rIdx],
      depthWrite: false, side: THREE.DoubleSide,
    });
    const beam = new THREE.Mesh(beamGeo, beamMat);
    beam.scale.set(rIdx >= 3 ? 1.35 : rIdx === 2 ? 1.1 : 0.9, RARITY_BEAM_H[rIdx], rIdx >= 3 ? 1.35 : rIdx === 2 ? 1.1 : 0.9);
    const glow = new THREE.Mesh(lootPlaneGeo, new THREE.MeshBasicMaterial({
      map: glowDiscTex, color: col, transparent: true, opacity: 0.52 + rIdx * 0.1,
      depthWrite: false,
    }));
    glow.position.y = 0.05;
    const ringMat = new THREE.MeshBasicMaterial({
      map: rarityRingTex, color: col, transparent: true, opacity: 0.9,
      depthWrite: false,
    });
    const ring = new THREE.Mesh(lootPlaneGeo, ringMat);
    ring.position.y = 0.07;
    ring.scale.setScalar(rIdx >= 3 ? 1.18 : 0.95);
    let ring2 = null;
    if (rIdx >= 3) {
      ring2 = new THREE.Mesh(lootPlaneGeo, new THREE.MeshBasicMaterial({
        map: rarityRingTex, color: 0xffd21f, transparent: true, opacity: 0.85,
        depthWrite: false,
      }));
      ring2.position.y = 0.09;
      ring2.scale.setScalar(1.48);
      g.add(ring2);
    }
    const shadow = new THREE.Mesh(lootShadowGeo, lootShadowMat);
    shadow.position.y = 0.04;
    const pivot = new THREE.Group();
    const model = it.kind === "weapon" ? weaponProp(it.type, true) : itemModel3D(it.type);
    const baseScale = it.type === "bazooka" ? 1.32 : it.kind === "weapon" ? 1.25 : 1.3;
    model.scale.setScalar(baseScale);
    if (it.kind === "weapon") model.rotation.z = 0.28;
    else if (it.type === "buko") model.rotation.z = 0.12;
    else if (it.type === "shoes") model.rotation.x = 0.18;
    pivot.add(model);
    pivot.position.y = 1.05;
    g.add(beam, glow, ring, shadow, pivot);
    scene.add(g);
    m = { g, pivot, model, beam, ring, ring2, glow, shadow, col, rIdx, baseScale };
    lootMeshes.set(it.id, m);
    return m;
  }

  // ---------------- shots, bombs ----------------
  const shotGeo = new THREE.SphereGeometry(0.16, 8, 6);
  const shotMat = {
    tirador: new THREE.MeshBasicMaterial({ color: 0x8a6a4a }), ripple: new THREE.MeshBasicMaterial({ color: 0xfff3a0 }),
    boga: new THREE.MeshBasicMaterial({ color: 0xffd08a }), paltik: new THREE.MeshBasicMaterial({ color: 0xe0b0ff }), spike: new THREE.MeshBasicMaterial({ color: 0x8a4b1f }),
  };
  const shotMeshes = new Map();
  const bombMeshes = new Map();
  const ghostBombGeo = new THREE.SphereGeometry(0.45, 16, 12);
  const ghostBombMat = new THREE.MeshBasicMaterial({ color: 0xb06bff, transparent: true, opacity: 0.85 });
  const warnFillMat = new THREE.MeshBasicMaterial({ color: 0xff3b3b, transparent: true, opacity: 0.28, depthWrite: false });
  const warnEdgeMat = new THREE.MeshBasicMaterial({ color: 0xff5a5a, transparent: true, opacity: 0.85, depthWrite: false });
  const ghostWarnFillMat = new THREE.MeshBasicMaterial({ color: 0xb06bff, transparent: true, opacity: 0.24, depthWrite: false });
  const ghostWarnEdgeMat = new THREE.MeshBasicMaterial({ color: 0xd9a6ff, transparent: true, opacity: 0.8, depthWrite: false });

  // ---------------- storm ----------------
  const stormTex = canvasTex(256, 64, (x, w, h) => {
    const gr = x.createLinearGradient(0, 0, 0, h);
    gr.addColorStop(0, "rgba(176,107,255,0)"); gr.addColorStop(0.6, "rgba(176,107,255,.55)"); gr.addColorStop(1, "rgba(120,40,220,.9)");
    x.fillStyle = gr; x.fillRect(0, 0, w, h);
    x.strokeStyle = "rgba(255,255,255,.25)"; x.lineWidth = 3;
    for (let i = 0; i < 16; i++) { x.beginPath(); x.moveTo(i * 16, h); x.lineTo(i * 16 + 30, 0); x.stroke(); }
  });
  stormTex.wrapS = THREE.RepeatWrapping; stormTex.repeat.x = 12;
  const stormWall = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 16, 96, 1, true).translate(0, 8, 0), new THREE.MeshBasicMaterial({ map: stormTex, transparent: true, side: THREE.DoubleSide, depthWrite: false }));
  stormWall.renderOrder = 5;
  scene.add(stormWall);
  const stormFloor = new THREE.Mesh(new THREE.RingGeometry(1, 30, 96, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x5a1fa8, transparent: true, opacity: 0.32, depthWrite: false }));
  stormFloor.position.y = 0.12;
  scene.add(stormFloor);

  // ---------------- particles + flashes ----------------
  const PN = 2000;
  const pPos = new Float32Array(PN * 3), pCol = new Float32Array(PN * 3), pSize = new Float32Array(PN), pA = new Float32Array(PN);
  const pVel = new Float32Array(PN * 3), pLife = new Float32Array(PN), pMax = new Float32Array(PN), pGrav = new Float32Array(PN);
  const pGeo = new THREE.BufferGeometry();
  pGeo.setAttribute("position", new THREE.BufferAttribute(pPos, 3));
  pGeo.setAttribute("color", new THREE.BufferAttribute(pCol, 3));
  pGeo.setAttribute("size", new THREE.BufferAttribute(pSize, 1));
  pGeo.setAttribute("alpha", new THREE.BufferAttribute(pA, 1));
  const pMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { scale: { value: 500 } },
    vertexShader: `attribute float size; attribute float alpha; attribute vec3 color; varying vec3 vC; varying float vA; uniform float scale;
      void main(){ vC = color; vA = alpha; vec4 mv = modelViewMatrix * vec4(position,1.); gl_PointSize = min(size * scale / -mv.z, 64.0); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `varying vec3 vC; varying float vA; void main(){ vec2 d = gl_PointCoord - .5; float r = length(d); if (r > .5) discard; gl_FragColor = vec4(vC, vA * smoothstep(.5,.1,r)); }`,
  });
  const points = new THREE.Points(pGeo, pMat);
  points.frustumCulled = false;
  scene.add(points);
  let pNext = 0;
  const tc = new THREE.Color();
  function emit(x, y, z, vx, vy, vz, color, size, life, grav = 0) {
    const i = pNext; pNext = (pNext + 1) % PN;
    pPos.set([x, y, z], i * 3); pVel.set([vx, vy, vz], i * 3);
    tc.setHex(color); pCol.set([tc.r, tc.g, tc.b], i * 3);
    pSize[i] = size; pLife[i] = pMax[i] = life; pGrav[i] = grav; pA[i] = 1;
  }
  function burst(x, y, z, n, colors, speed, size, life, grav = -12) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.28, u = Math.random() * 2 - 1, s = speed * (0.35 + Math.random() * 0.65), r = Math.sqrt(1 - u * u);
      emit(x, y, z, Math.cos(a) * r * s, Math.abs(u) * s + speed * 0.25, Math.sin(a) * r * s, colors[i % colors.length], size, life * (0.6 + Math.random() * 0.4), grav);
    }
  }
  const flashes = [];
  const flashSphereGeo = new THREE.SphereGeometry(1, 20, 14);
  function flash(x, z, r, color, dur = 0.38, power = 65) {
    const m = new THREE.Mesh(flashSphereGeo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.88, depthWrite: false }));
    m.position.set(x, 0.8, z);
    scene.add(m);
    const light = new THREE.PointLight(color, power, r * 6.5);
    light.position.set(x, 2.2, z);
    scene.add(light);
    flashes.push({ m, light, t: 0, r, dur, power });
  }
  const rings = [];
  const ringPlaneGeo = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
  function ringFx(x, z, maxR, color, dur = 0.48, yOff = 0.14) {
    const m = new THREE.Mesh(ringPlaneGeo, new THREE.MeshBasicMaterial({
      map: shockRingTex, color, transparent: true, opacity: 0.95, depthWrite: false,
    }));
    m.position.set(x, heightAt(x, z) + yOff, z);
    m.scale.setScalar(0.25);
    scene.add(m);
    rings.push({ m, t: 0, dur, maxR });
  }
  const scorches = [];
  function scorch(x, z, r) {
    if (scorches.length >= 12) { const old = scorches.shift(); scene.remove(old.m); old.m.material.dispose(); }
    const m = new THREE.Mesh(ringPlaneGeo, new THREE.MeshBasicMaterial({
      map: scorchTex, transparent: true, opacity: 0.85, depthWrite: false,
    }));
    m.position.set(x, heightAt(x, z) + 0.06, z);
    m.rotation.y = Math.random() * Math.PI * 2;
    m.scale.setScalar(r);
    scene.add(m);
    scorches.push({ m, t: 0, hold: 4.5, fade: 3.0 });
  }

  // ---------------- crowns, ult orbs, King Yhon ----------------
  const gold = new THREE.MeshStandardMaterial({ color: 0xffc928, metalness: 0.85, roughness: 0.25, emissive: 0x5a3c00, emissiveIntensity: 0.5, side: THREE.DoubleSide });
  const gem = new THREE.MeshStandardMaterial({ color: 0xe8312b, roughness: 0.2, emissive: 0x500000 });
  function crown(scale = 1) {
    const g = new THREE.Group();
    g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.55, 0.32, 14, 1, true), gold));
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.38, 6), gold);
      spike.position.set(Math.cos(a) * 0.48, 0.32, Math.sin(a) * 0.48);
      const ball = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), gold);
      ball.position.set(Math.cos(a) * 0.48, 0.52, Math.sin(a) * 0.48);
      g.add(spike, ball);
    }
    const jewel = new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 8), gem);
    jewel.position.set(0, 0.02, 0.55);
    g.add(jewel);
    g.scale.setScalar(scale);
    return g;
  }
  const orbMat = new THREE.MeshStandardMaterial({ color: 0x7af0ff, emissive: 0x2a8cff, emissiveIntensity: 1.4, roughness: 0.2, flatShading: true });
  const orbGeo = new THREE.IcosahedronGeometry(0.42, 0);
  const orbBeamMat = new THREE.MeshBasicMaterial({ color: 0x7af0ff, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false });
  const orbMeshes = new Map();
  let king = null;
  function kingMesh() {
    if (king) return king;
    const root = new THREE.Group(), body = new THREE.Group();
    root.add(body);
    const m = models.yhon ? models.yhon.clone() : new THREE.Mesh(new THREE.SphereGeometry(1.6), new THREE.MeshStandardMaterial({ color: 0xff9fb5 }));
    m.scale.setScalar(models.yhon ? 0.031 * 2.4 : 1);
    body.add(m);
    const c = crown(2.1);
    c.position.y = 4.6;
    body.add(c);
    const cape = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 2.0, 2.6, 16, 1, true, Math.PI * 0.6, Math.PI * 0.8), new THREE.MeshStandardMaterial({ color: 0xb3001b, side: THREE.DoubleSide, roughness: 0.6 }));
    cape.position.y = 1.7;
    cape.rotation.y = Math.PI;
    body.add(cape);
    const warn = new THREE.Mesh(new THREE.CircleGeometry(1, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xff2a2a, transparent: true, opacity: 0.35, depthWrite: false }));
    warn.position.y = 0.12;
    root.add(warn);
    const shadow = new THREE.Mesh(new THREE.CircleGeometry(1.8, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.3, depthWrite: false }));
    shadow.position.y = 0.08;
    root.add(shadow);
    body.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    scene.add(root);
    king = { root, body, warn, shadow };
    return king;
  }

  // ---------------- camera ----------------
  const cam = new THREE.PerspectiveCamera(40, 1, 0.5, 900);
  const camT = new THREE.Vector3(0, 0, 0);
  let camDist = 60, shake = 0;
  const TILT = 0.95;   // ~54 degrees down
  function frame(st, dt, focus) {
    const pts = focus || st.players.filter((p) => p.alive);
    if (!focus && st.king && st.king.alive) pts.push(st.king);
    const use = pts.length ? pts : st.players;
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (const p of use) { x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); z0 = Math.min(z0, p.z); z1 = Math.max(z1, p.z); }
    if (!use.length) { x0 = x1 = z0 = z1 = 0; }
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    const aspect = canvas.clientWidth / canvas.clientHeight;
    const span = Math.max((x1 - x0) / aspect * 1.05, (z1 - z0) * 1.15);
    const want = Math.max(22, Math.min(78, span * 1.3 + 16));
    camDist += (want - camDist) * Math.min(1, dt * 2.2);
    camT.x += (cx - camT.x) * Math.min(1, dt * 3);
    camT.z += (cz + 1.5 - camT.z) * Math.min(1, dt * 3);
    const sx = (Math.random() - 0.5) * shake, sz = (Math.random() - 0.5) * shake;
    shake = Math.max(0, shake - dt * 3);
    cam.position.set(camT.x + sx, Math.sin(TILT) * camDist, camT.z + Math.cos(TILT) * camDist + sz);
    cam.lookAt(camT.x + sx * 0.5, 0, camT.z + sz * 0.5);
  }

  // ---------------- per-frame sync ----------------
  let time = 0;
  function update(st, dt) {
    time += dt;
    // waves
    const pos = seaGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), z = pos.getZ(i);
      pos.setY(i, Math.sin(x * 0.12 + time * 1.3) * 0.17 + Math.cos(z * 0.1 + time * 1.1) * 0.17);
    }
    pos.needsUpdate = true;
    foam.material.opacity = 0.4 + Math.sin(time * 2) * 0.15;

    // fighters
    const seen = new Set();
    const nearIds = new Set();
    for (const p of st.players) {
      seen.add(p.id);
      if (p.nearId) nearIds.add(p.nearId);
      const f = fighter(p);
      const ghost = p.ghost;
      f.model.visible = !ghost;
      f.ghost.visible = ghost;
      f.ring.visible = !ghost;
      f.hand.visible = !ghost;
      f.root.position.set(p.x, ghost ? 1.6 + Math.sin(time * 3 + p.slot) * 0.3 : p.y || 0, p.z);
      f.crown.visible = !!p.crown && !ghost;
      const ready = p.alive && p.ult >= 100;
      f.aura.visible = ready;
      if (ready) { f.aura.rotation.y = time * 2; f.aura.material.opacity = 0.45 + Math.sin(time * 8) * 0.3; if (Math.random() < 0.25) emit(p.x + (Math.random() - 0.5) * 2, 0.3, p.z + (Math.random() - 0.5) * 2, 0, 2.5, 0, 0xffd21f, 0.3, 0.6); }
      // Persistent 3D Kalasag energy shield bubble
      const hasShield = p.alive && !ghost && p.shield > 0;
      f.shieldBubble.visible = hasShield;
      if (hasShield) {
        f.shieldFlash = Math.max(0, f.shieldFlash - dt * 5.5);
        const sf = Math.max(0.15, p.shield / 50);
        const pulse = 1 + Math.sin(time * 5 + p.slot) * 0.03 + f.shieldFlash * 0.14;
        f.shieldBubble.scale.setScalar(pulse);
        f.shieldBubble.rotation.y = time * 0.9;
        f.shieldBubble.rotation.x = Math.sin(time * 0.7) * 0.2;
        f.shieldShell.material.opacity = 0.16 + sf * 0.18 + f.shieldFlash * 0.35;
        f.shieldShell.material.color.setHex(f.shieldFlash > 0.2 ? 0xaef6ff : 0x169eff);
        f.shieldWire.material.opacity = 0.48 + sf * 0.3 + f.shieldFlash * 0.22;
      }
      // Persistent Rubber Shoes speed aura + streaks
      const isFast = p.alive && !ghost && p.fast > 0;
      f.speedRing.visible = isFast;
      if (isFast) {
        const blink = p.fast < 2.2 ? (0.35 + Math.abs(Math.sin(time * 18)) * 0.65) : 0.85;
        f.speedRing.rotation.z = -time * 5.5;
        f.speedRing.material.opacity = blink;
        const sc = 1 + Math.sin(time * 12) * 0.07;
        f.speedRing.scale.setScalar(sc);
        if (p.moving && Math.random() < 0.85) {
          const bx = -Math.sin(p.face), bz = -Math.cos(p.face);
          const side = (Math.random() < 0.5 ? -1 : 1) * 0.4;
          const sx = p.x + bx * 0.45 + bz * side, sz = p.z + bz * 0.45 - bx * side;
          emit(sx, 0.25 + Math.random() * 0.35, sz, bx * 3.5, 0.7 + Math.random() * 0.8, bz * 3.5, Math.random() < 0.55 ? 0xffd21f : 0xff4526, 0.48, 0.36);
        }
      }
      // Buko / Hot Spring active healing regen sparkles
      if (p.alive && !ghost && p.regenT > 0 && Math.random() < 0.55) {
        const a = Math.random() * 6.28, rr = 0.5 + Math.random() * 0.7;
        emit(p.x + Math.cos(a) * rr, 0.4 + Math.random() * 0.6, p.z + Math.sin(a) * rr, 0, 2.2 + Math.random(), 0, Math.random() < 0.65 ? 0x5ee35e : 0xfff8d6, 0.4, 0.55);
      }
      if (p.leap) emit(p.x, (p.y || 0) + 0.5, p.z, 0, 0, 0, 0xffffff, 0.6, 0.3);
      f.root.rotation.y = p.face;
      f.bob += dt * (p.moving ? (isFast ? 20 : 14) : 3);
      const hop = p.moving ? Math.abs(Math.sin(f.bob)) * (isFast ? 0.28 : 0.22) : Math.sin(f.bob) * 0.03;
      f.body.position.y = hop;
      f.body.rotation.z = p.moving ? Math.sin(f.bob) * 0.12 : 0;
      f.body.rotation.x = p.moving && isFast ? 0.16 : 0;
      const hurt = p.hurtT > 0 ? 1 + p.hurtT * 0.8 : 1;
      f.body.scale.set(hurt, 2 - hurt, hurt);
      const w = p.slots ? p.slots[p.active] : null, wt = w ? w.type : null;
      if (f.held !== wt) {
        f.hand.clear();
        f.prop = wt ? weaponProp(wt, false) : null;
        if (f.prop) f.hand.add(f.prop);
        f.held = wt;
      }
      // Weapon kickback recoil + melee swing + Bazooka warhead reload pop-in
      f.recoil = Math.max(0, f.recoil - dt * 3.4);
      f.swingT = Math.max(0, f.swingT - dt * 5.2);
      const bazookaHold = wt === "bazooka";
      f.hand.position.set(bazookaHold ? -0.74 : -0.8, bazookaHold ? 1.05 : 0.85, 0.3 - f.recoil * 0.36);
      f.hand.rotation.set(-f.recoil * 0.32, f.swingT > 0 ? Math.sin(f.swingT * Math.PI) * 1.45 : 0, 0);
      if (bazookaHold && f.prop && f.prop.userData.warhead) {
        const wh = f.prop.userData.warhead;
        const loaded = p.cd < 0.45 && w && w.ammo > 0;
        wh.visible = loaded;
        if (loaded) wh.position.z = 0.88 - Math.max(0, p.cd / 0.45) * 0.25;
      }
      if (p.inStorm && p.alive && Math.random() < 0.4) emit(p.x + (Math.random() - 0.5), 1 + Math.random(), p.z + (Math.random() - 0.5), 0, 1.5, 0, 0xb06bff, 0.35, 0.5);
    }
    for (const [id, f] of fighters) if (!seen.has(id)) { scene.remove(f.root); fighters.delete(id); }

    // chests
    while (chestMeshes.length < st.chests.length) chestMeshes.push(chestMesh(st.chests[chestMeshes.length].gold));
    st.chests.forEach((c, i) => {
      const m = chestMeshes[i];
      m.g.position.set(c.x, heightAt(c.x, c.z), c.z);
      const target = c.open ? -1.9 : c.prog > 0 ? -Math.sin(time * 40) * 0.08 * Math.min(1, c.prog * 3) : 0;
      m.lidPivot.rotation.x += (target - m.lidPivot.rotation.x) * Math.min(1, dt * 12);
      m.glow.visible = !c.open;
      m.glow.material.opacity = 0.12 + Math.sin(time * 3 + i) * 0.06;
      m.prog.visible = !c.open && c.prog > 0;
      if (m.prog.visible) { m.prog.geometry.dispose(); m.prog.geometry = new THREE.RingGeometry(1.3, 1.55, 40, 1, Math.PI / 2, (c.prog / 0.7) * Math.PI * 2).rotateX(-Math.PI / 2); }
    });

    // loot (3D rotating pickups + bounce physics + rarity sparkles + proximity highlight)
    const live = new Set(st.loot.map((l) => l.id));
    for (const [id, m] of lootMeshes) if (!live.has(id)) {
      scene.remove(m.g);
      m.beam.material.dispose(); m.glow.material.dispose(); m.ring.material.dispose();
      if (m.ring2) m.ring2.material.dispose();
      lootMeshes.delete(id);
    }
    for (const it of st.loot) {
      const m = lootMesh(it);
      const gh = heightAt(it.x, it.z);
      const arcY = it.y || 0;
      m.g.position.set(it.x, gh, it.z);
      const bob = arcY > 0.02 ? 0 : Math.sin(time * 2.8 + it.id) * 0.16;
      m.pivot.position.y = 1.0 + arcY + bob;
      m.pivot.rotation.y = time * (it.rarity >= 3 ? 2.1 : 1.5) + it.id;
      const near = nearIds.has(it.id);
      const targetScale = near ? 1.24 + Math.sin(time * 10) * 0.06 : 1;
      m.pivot.scale.setScalar(targetScale);
      m.shadow.scale.setScalar(Math.max(0.35, 1 - arcY * 0.12));
      m.ring.rotation.z = time * (near ? 2.4 : 0.9) + it.id;
      m.ring.scale.setScalar((m.rIdx >= 3 ? 1.18 : 0.95) * (near ? 1.28 : 1 + Math.sin(time * 3 + it.id) * 0.06));
      m.ring.material.color.copy(near ? tc.setHex(0xffffff) : m.col);
      m.ring.material.opacity = near ? 1 : 0.72 + Math.sin(time * 3.5 + it.id) * 0.15;
      if (m.ring2) { m.ring2.rotation.z = -time * 1.4; m.ring2.material.opacity = 0.55 + Math.sin(time * 5) * 0.25; }
      m.beam.material.opacity = RARITY_BEAM_OP[m.rIdx] * (near ? 1.45 : 0.85 + Math.sin(time * 3 + it.id) * 0.18);
      if (m.model.userData.spark) {
        const sp = m.model.userData.spark;
        sp.rotation.set(time * 8, time * 10, 0);
        sp.scale.setScalar(0.8 + Math.sin(time * 24 + it.id) * 0.35);
      }
      if (m.rIdx >= 2 && Math.random() < (m.rIdx >= 3 ? 0.28 : 0.1)) {
        const a = Math.random() * 6.28, rr = 0.25 + Math.random() * 0.65;
        emit(it.x + Math.cos(a) * rr, gh + 0.3 + Math.random() * 0.9, it.z + Math.sin(a) * rr, 0, 1.8 + Math.random() * 1.2, 0, m.rIdx >= 3 ? (Math.random() < 0.5 ? 0xffd21f : 0xfff5b8) : 0xd29eff, 0.32, 0.65);
      }
    }

    // ult orbs
    const liveOrbs = new Set((st.orbs || []).map((o) => o.id));
    for (const [id, m] of orbMeshes) if (!liveOrbs.has(id)) { scene.remove(m); orbMeshes.delete(id); }
    for (const o of st.orbs || []) {
      let m = orbMeshes.get(o.id);
      if (!m) {
        m = new THREE.Group();
        const g2 = new THREE.Mesh(orbGeo, orbMat);
        g2.castShadow = true;
        const beam = new THREE.Mesh(beamGeo, orbBeamMat);
        beam.scale.set(0.8, 0.6, 0.8);
        m.add(g2, beam);
        m.userData.gem = g2;
        scene.add(m);
        orbMeshes.set(o.id, m);
      }
      m.visible = !(o.gone > 0);
      m.position.set(o.x, heightAt(o.x, o.z), o.z);
      m.userData.gem.position.y = 1 + Math.sin(time * 3 + o.id) * 0.2;
      m.userData.gem.rotation.set(time * 1.3, time * 2, 0);
    }
    // King Yhon
    const kg = st.king;
    if (kg && kg.spawned) {
      const K = kingMesh();
      K.root.visible = kg.alive;
      K.root.position.set(kg.x, kg.drop > 0 ? kg.drop * 22 : 0, kg.z);
      K.root.rotation.y = kg.face;
      K.shadow.scale.setScalar(kg.drop > 0 ? 0.4 + (1.2 - kg.drop) * 0.5 : 1);
      K.shadow.position.y = 0.08 - K.root.position.y;
      const wind = kg.windup > 0 ? 1 - kg.windup / 0.7 : 0;
      K.body.scale.set(1 + wind * 0.25 + kg.hurtT, 1 - wind * 0.3 - kg.hurtT, 1 + wind * 0.25 + kg.hurtT);
      K.body.position.y = kg.windup <= 0 && kg.drop <= 0 ? Math.abs(Math.sin(time * 6)) * 0.25 : 0;
      K.warn.visible = kg.windup > 0;
      K.warn.scale.setScalar(3.4 * (0.3 + wind * 0.7));
      K.warn.material.opacity = 0.25 + wind * 0.35;
      K.warn.position.y = 0.12 - K.root.position.y;
    } else if (king) king.root.visible = false;

    // shots
    const liveShots = new Set(st.shots.map((s) => s.id));
    for (const [id, m] of shotMeshes) if (!liveShots.has(id)) {
      scene.remove(m);
      if (m.userData && m.userData.floorGlow) m.userData.floorGlow.material.dispose();
      shotMeshes.delete(id);
    }
    for (const s of st.shots) {
      let m = shotMeshes.get(s.id);
      if (!m) {
        m = s.w === "bazooka" ? makeRocketMesh() : new THREE.Mesh(shotGeo, shotMat[s.w] || shotMat.ripple);
        scene.add(m);
        shotMeshes.set(s.id, m);
      }
      const gh = heightAt(s.x, s.z);
      m.position.set(s.x, gh + 1.05, s.z);
      const yaw = Math.atan2(s.vx, s.vz);
      m.rotation.set(0, yaw, 0);
      if (s.w === "bazooka") {
        // Spin warhead around flight axis + flicker thruster flame + dense fire/smoke trail
        m.userData.body.rotation.z = time * 11 + s.id;
        const fl = 0.8 + Math.random() * 0.55;
        m.userData.flameOut.scale.set(0.85 + Math.random() * 0.3, 0.85 + Math.random() * 0.3, fl);
        m.userData.flameIn.scale.set(0.9 + Math.random() * 0.25, 0.9 + Math.random() * 0.25, fl);
        const bx = -Math.sin(yaw), bz = -Math.cos(yaw);
        const tx = s.x + bx * 0.95, tz = s.z + bz * 0.95;
        // Core bright exhaust spark
        emit(tx, gh + 1.05, tz, bx * 4 + (Math.random() - 0.5) * 1.4, (Math.random() - 0.5) * 1.2, bz * 4 + (Math.random() - 0.5) * 1.4, Math.random() < 0.5 ? 0xffd21f : 0xff5500, 0.95, 0.26, 0);
        // Dense charcoal & warm-gray billowing smoke plume drifting upward (pops cleanly in daylight)
        emit(tx + bx * 0.25, gh + 1.02, tz + bz * 0.25, (Math.random() - 0.5) * 1.8, 1.3 + Math.random() * 1.2, (Math.random() - 0.5) * 1.8, Math.random() < 0.55 ? 0x5c5f69 : 0x9fa3ad, 1.15, 0.85, 0.8);
      } else if (s.w === "paltik") emit(s.x, gh + 1.0, s.z, 0, 0, 0, 0xe0b0ff, 0.38, 0.28);
    }
    // bombs (3D detailed bomba with tumbling flight, swelling fuse, and filling danger ring)
    const liveBombs = new Set(st.bombs);
    for (const [b, m] of bombMeshes) if (!liveBombs.has(b)) {
      scene.remove(m.g);
      m.edge.material.dispose(); m.fill.material.dispose();
      bombMeshes.delete(b);
    }
    for (const b of st.bombs) {
      let m = bombMeshes.get(b);
      if (!m) {
        const g = new THREE.Group();
        let body, spark = null;
        if (b.ghost) {
          body = new THREE.Mesh(ghostBombGeo, ghostBombMat);
        } else {
          body = itemModel3D("bomba");
          body.scale.setScalar(1.08);
          spark = body.userData.spark;
        }
        const edge = new THREE.Mesh(new THREE.RingGeometry(Math.max(0.2, b.r - 0.16), b.r, 44).rotateX(-Math.PI / 2), (b.ghost ? ghostWarnEdgeMat : warnEdgeMat).clone());
        edge.position.y = 0.11;
        const fill = new THREE.Mesh(new THREE.CircleGeometry(b.r, 44).rotateX(-Math.PI / 2), (b.ghost ? ghostWarnFillMat : warnFillMat).clone());
        fill.position.y = 0.09;
        fill.scale.setScalar(0.15);
        g.add(body, edge, fill);
        scene.add(g);
        m = { g, body, spark, edge, fill };
        bombMeshes.set(b, m);
      }
      const gh = heightAt(b.x, b.z);
      m.g.position.set(b.x, gh, b.z);
      const air = b.flyT !== undefined && b.flyT < b.fly;
      const by = 0.44 + (b.y || 0) + (b.ghost ? 1.5 * Math.max(0, b.fuse) : 0);
      m.body.position.y = by;
      const fMax = b.fuseMax || 1.0;
      const prog = Math.max(0, Math.min(1, 1 - b.fuse / fMax));
      if (air) {
        m.body.rotation.x += dt * 12;
        m.body.rotation.z += dt * 7;
        m.body.scale.setScalar(1.08);
      } else {
        m.body.rotation.x *= 0.85;
        m.body.rotation.z *= 0.85;
        const swell = 1.08 + prog * 0.28 + Math.sin(time * (14 + prog * 36)) * (0.06 + prog * 0.1);
        m.body.scale.setScalar(b.ghost ? 0.9 + prog * 0.25 : swell);
      }
      if (m.spark) {
        m.spark.rotation.set(time * 14, time * 18, 0);
        m.spark.scale.setScalar(0.9 + Math.random() * 0.7);
      }
      m.fill.scale.setScalar(air ? 0.12 : 0.15 + prog * 0.85);
      m.fill.material.opacity = air ? 0.14 : 0.18 + prog * 0.34;
      m.edge.material.opacity = 0.45 + (Math.sin(time * (b.fuse < 0.45 ? 42 : 16)) * 0.5 + 0.5) * 0.5;
      if (Math.random() < (b.fuse < 0.45 ? 0.9 : 0.55)) {
        emit(b.x, gh + by + 0.55, b.z, (Math.random() - 0.5) * 2.5, 2 + Math.random() * 1.5, (Math.random() - 0.5) * 2.5, b.ghost ? 0xd9a6ff : (Math.random() < 0.5 ? 0xffd21f : 0xff5a1f), 0.35, 0.3);
      }
    }

    // storm
    const s = st.storm;
    if (s) {
      stormWall.visible = s.r < R + 6;
      stormWall.scale.set(s.r, 1, s.r);
      stormWall.position.set(s.x, -1, s.z);
      stormTex.offset.x = (time * 0.05) % 1;
      stormFloor.visible = stormWall.visible;
      stormFloor.position.x = s.x; stormFloor.position.z = s.z;
      stormFloor.geometry.dispose();
      stormFloor.geometry = new THREE.RingGeometry(Math.max(0.01, s.r), s.r + 200, 96, 1).rotateX(-Math.PI / 2);
    }

    // particles + flashes
    for (let i = 0; i < PN; i++) {
      if (pLife[i] <= 0) { pA[i] = 0; continue; }
      pLife[i] -= dt;
      pVel[i * 3 + 1] += pGrav[i] * dt;
      pPos[i * 3] += pVel[i * 3] * dt; pPos[i * 3 + 1] += pVel[i * 3 + 1] * dt; pPos[i * 3 + 2] += pVel[i * 3 + 2] * dt;
      pA[i] = Math.max(0, pLife[i] / pMax[i]);
    }
    for (const k of ["position", "alpha", "color", "size"]) pGeo.attributes[k].needsUpdate = true;
    for (const f of flashes) {
      f.t += dt;
      const k = f.t / f.dur;
      const ease = 1 - Math.pow(1 - Math.min(1, k), 2);
      f.m.scale.setScalar(f.r * (0.28 + ease * 0.95));
      f.m.material.opacity = Math.max(0, 0.85 * (1 - k));
      f.light.intensity = Math.max(0, f.power * (1 - k));
      if (k >= 1) { scene.remove(f.m, f.light); f.m.material.dispose(); f.done = true; }
    }
    for (let i = flashes.length - 1; i >= 0; i--) if (flashes[i].done) flashes.splice(i, 1);
    for (const r of rings) {
      r.t += dt;
      const k = r.t / r.dur;
      const ease = 1 - Math.pow(1 - Math.min(1, k), 3);
      r.m.scale.setScalar(Math.max(0.15, r.maxR * ease));
      r.m.material.opacity = Math.max(0, (1 - k) * 0.95);
      if (k >= 1) { scene.remove(r.m); r.m.material.dispose(); r.done = true; }
    }
    for (let i = rings.length - 1; i >= 0; i--) if (rings[i].done) rings.splice(i, 1);
    for (const sc of scorches) {
      sc.t += dt;
      if (sc.t > sc.hold) {
        const fk = (sc.t - sc.hold) / sc.fade;
        sc.m.material.opacity = Math.max(0, 0.85 * (1 - fk));
        if (fk >= 1) { scene.remove(sc.m); sc.m.material.dispose(); sc.done = true; }
      }
    }
    for (let i = scorches.length - 1; i >= 0; i--) if (scorches[i].done) scorches.splice(i, 1);
  }

  function fx(e, st) {
    const p = e.p && st.players.find((q) => q.id === e.p);
    const f = p && fighters.get(p.id);
    if (e.t === "orb") {
      burst(e.x, 1, e.z, 22, [0x7af0ff, 0xffffff, 0x2a8cff], 6.5, 0.42, 0.6);
      ringFx(e.x, e.z, 2.2, 0x7af0ff, 0.38);
    }
    if (e.t === "ult") {
      flash(e.x, e.z, 3, 0xffd21f);
      ringFx(e.x, e.z, 4.5, 0xffd21f, 0.5);
      if (e.char === "axolotl") for (let i = 0; i < 90; i++) { const a = e.face + (Math.random() - 0.5) * 1.5, sp = 10 + Math.random() * 10; emit(e.x, 0.6 + Math.random(), e.z, Math.sin(a) * sp, 1 + Math.random() * 3, Math.cos(a) * sp, Math.random() < 0.6 ? 0x3fc4ff : 0xffffff, 0.7, 0.7, -8); }
      if (e.char === "capybara") for (let i = 0; i < 70; i++) { const a = Math.random() * 6.28, r = Math.random() * 6; emit(e.x + Math.cos(a) * r, 0.3, e.z + Math.sin(a) * r, 0, 2 + Math.random() * 2, 0, Math.random() < 0.5 ? 0xffffff : 0x5ee35e, 0.8, 1.1, 0); }
      if (e.char === "hedgehog") burst(e.x, 1, e.z, 30, [0x8a4b1f, 0xffd21f], 10, 0.4, 0.5);
      shake = Math.min(1.6, shake + 0.4);
    }
    if (e.t === "slam") {
      ringFx(e.x, e.z, 4.4, 0xffd21f, 0.48);
      burst(e.x, 0.5, e.z, 60, [0xff9fb5, 0xffffff, 0xffd21f], 12, 0.6, 0.8);
      shake = Math.min(2, shake + 1.2);
    }
    if (e.t === "king") flash(0, 0, 6, 0xffd21f);
    if (e.t === "kingland" || e.t === "kingslam") {
      ringFx(e.x, e.z, 4.2, 0xffb703, 0.52);
      burst(e.x, 0.4, e.z, 50, [0xc9a46a, 0xffffff, 0xff9fb5], 11, 0.8, 0.8);
      shake = Math.min(2.2, shake + 1.4);
    }
    if (e.t === "kingdown") {
      flash(e.x, e.z, 7, 0xffd21f, 0.6, 110);
      ringFx(e.x, e.z, 8.5, 0xffd21f, 0.75);
      for (let i = 0; i < 3; i++) burst(e.x, 2 + i, e.z, 60, [0xffd21f, 0xfff1a0, 0xffb703, 0xffffff], 14, 0.6, 1.4, -6);
      shake = 2.2;
    }
    if (e.t === "boom") {
      if (e.w === "bazooka") {
        // Multi-stage cinematic rocket detonation: saturated gold core + fiery orange fireball + dual shockwaves + rising dark smoke + debris + ground scorch
        flash(e.x, e.z, e.r * 0.68, 0xffd21f, 0.22, 115);
        flash(e.x, e.z, e.r * 1.02, 0xff4d0a, 0.48, 85);
        ringFx(e.x, e.z, e.r, 0xffb703, 0.44, 0.16);
        ringFx(e.x, e.z, e.r * 1.18, 0xe8312b, 0.64, 0.12);
        scorch(e.x, e.z, e.r * 0.88);
        burst(e.x, 1.0, e.z, 60, [0xffe85c, 0xff9a1f, 0xff4500, 0xe8312b], 15, 0.92, 0.82, -14);
        burst(e.x, 1.1, e.z, 28, [0x383a42, 0x575a66, 0x808491], 7.5, 1.35, 1.15, 2.4);
        burst(e.x, 0.6, e.z, 18, [0x8c5326, 0x4b5262, 0xc9a46a], 13, 0.45, 0.9, -22);
        shake = Math.min(2.4, shake + 1.45);
      } else if (e.w === "multo") {
        flash(e.x, e.z, e.r * 0.85, 0xb06bff, 0.36, 55);
        ringFx(e.x, e.z, e.r, 0xc792ff, 0.46);
        burst(e.x, 0.9, e.z, 36, [0xeef2ff, 0xb06bff, 0x7af0ff], 10, 0.65, 0.78, -4);
        shake = Math.min(1.4, shake + 0.65);
      } else {
        flash(e.x, e.z, e.r * 0.9, 0xff8c24, 0.38, 75);
        ringFx(e.x, e.z, e.r, 0xff942e, 0.45);
        if (e.w === "bomba") scorch(e.x, e.z, e.r * 0.7);
        burst(e.x, 0.8, e.z, 48, [0xffd21f, 0xff7a1a, 0xe8312b, 0x555555], 12.5, 0.75, 0.82);
        burst(e.x, 1.0, e.z, 16, [0x55575f, 0x858891], 6, 1.0, 0.95, 2.0);
        shake = Math.min(1.9, shake + 1.0);
      }
    }
    if (e.t === "hit") {
      if (e.shield && f) f.shieldFlash = 1;
      burst(e.x, 1.1, e.z, e.shield ? 12 : 8, e.shield ? [0x3fc4ff, 0xaef6ff, 0xffffff] : [0xff4d4d, 0xffffff], 6.5, 0.32, 0.35);
    }
    if (e.t === "shieldbreak") {
      flash(e.x, e.z, 2.2, 0x7af0ff, 0.28, 45);
      ringFx(e.x, e.z, 3.0, 0x3fc4ff, 0.42);
      burst(e.x, 1.1, e.z, 32, [0x3fc4ff, 0xaef6ff, 0xffffff], 10.5, 0.42, 0.65, -14);
      shake = Math.min(1.5, shake + 0.35);
    }
    if (e.t === "spark") burst(e.x, 1, e.z, 5, [0xfff3a0, 0xffffff], 4, 0.25, 0.25);
    if (e.t === "kill") {
      ringFx(e.x, e.z, 3.2, 0xeef2ff, 0.5);
      burst(e.x, 1.2, e.z, 40, [0xffffff, 0xeef2ff, 0xb06bff], 9, 0.6, 0.9, -4);
      shake = Math.min(1.6, shake + 0.5);
    }
    if (e.t === "chest") {
      const c = st.chests[e.i];
      ringFx(c.x, c.z, e.gold ? 4.2 : 2.8, e.gold ? 0xffd21f : 0xfff1a0, 0.5);
      burst(c.x, 1, c.z, e.gold ? 70 : 36, e.gold ? [0xffd21f, 0xfff1a0, 0xffb703] : [0xffd21f, 0xffffff, 0x3fa9ff], 9, 0.45, 0.9);
    }
    if (e.t === "pickup" && p) {
      const rHex = RARITY_COLOR[Math.max(0, e.rarity)].replace("#", "0x") * 1;
      const px = e.x ?? p.x, pz = e.z ?? p.z;
      ringFx(px, pz, e.rarity >= 3 ? 3.2 : 2.1, rHex, 0.38);
      burst(px, 1.1, pz, e.rarity >= 3 ? 32 : 16, e.rarity >= 3 ? [rHex, 0xfff5b8, 0xffffff] : [rHex, 0xffffff], e.rarity >= 3 ? 8.5 : 5.5, 0.38, 0.55);
    }
    if (e.t === "use" && p) {
      if (e.item === "buko") {
        ringFx(p.x, p.z, 3.0, 0x5ee35e, 0.5);
        burst(p.x, 1.0, p.z, 28, [0x5ee35e, 0xa8ff9e, 0xfff8d6], 6.5, 0.48, 0.72, -3);
      } else if (e.item === "kalasag") {
        flash(p.x, p.z, 2.2, 0x3fc4ff, 0.3, 45);
        ringFx(p.x, p.z, 3.1, 0x3fc4ff, 0.46);
        burst(p.x, 1.1, p.z, 30, [0x3fc4ff, 0xaef6ff, 0xffffff], 8, 0.45, 0.65, -2);
        if (f) f.shieldFlash = 1;
      } else if (e.item === "shoes") {
        ringFx(p.x, p.z, 3.0, 0xff5a2b, 0.42);
        burst(p.x, 0.5, p.z, 28, [0xffd21f, 0xff4526, 0xffffff], 9.5, 0.45, 0.55, -5);
      } else if (e.item === "bomba") {
        burst(p.x + Math.sin(p.face) * 0.8, 1.1, p.z + Math.cos(p.face) * 0.8, 10, [0xffd21f, 0xff6e1a], 4.5, 0.35, 0.3);
      }
    }
    if (e.t === "swing" && p) {
      if (f) f.swingT = 1;
      const a = p.face;
      for (let k = -4; k <= 4; k++) emit(p.x + Math.sin(a + k * 0.22) * 1.6, 1, p.z + Math.cos(a + k * 0.22) * 1.6, 0, 0.4, 0, 0xffffff, 0.38, 0.2);
    }
    if (e.t === "shoot" && p) {
      if (f) f.recoil = e.w === "bazooka" ? 1 : (e.w === "boga" || e.w === "paltik") ? 0.65 : 0.25;
      const fx_ = Math.sin(p.face), fz_ = Math.cos(p.face);
      if (e.w === "bazooka") {
        // Front muzzle blast + iconic rear backblast smoke & ember cone!
        flash(p.x + fx_ * 1.1, p.z + fz_ * 1.1, 1.6, 0xffaa33, 0.16, 40);
        for (let i = 0; i < 14; i++) {
          const a = p.face + (Math.random() - 0.5) * 0.55, sp = 6 + Math.random() * 8;
          emit(p.x + fx_ * 1.0, 1.15, p.z + fz_ * 1.0, Math.sin(a) * sp, (Math.random() - 0.3) * 2.5, Math.cos(a) * sp, Math.random() < 0.5 ? 0xfff3a0 : 0xff6e1a, 0.55, 0.26, -4);
        }
        for (let i = 0; i < 18; i++) {
          const a = p.face + Math.PI + (Math.random() - 0.5) * 0.65, sp = 5 + Math.random() * 8;
          emit(p.x - fx_ * 0.85, 1.1, p.z - fz_ * 0.85, Math.sin(a) * sp, 0.8 + Math.random() * 2.2, Math.cos(a) * sp, Math.random() < 0.6 ? 0xdadce0 : 0xff942e, 0.75, 0.55, 0.5);
        }
        shake = Math.min(1.8, shake + 0.38);
      } else {
        emit(p.x + fx_ * 0.9, 1, p.z + fz_ * 0.9, 0, 0, 0, 0xfff3a0, 0.6, 0.06);
      }
    }
  }

  function project(x, y, z) {
    const v = new THREE.Vector3(x, y, z).project(cam);
    return [(v.x * 0.5 + 0.5) * canvas.clientWidth, (-v.y * 0.5 + 0.5) * canvas.clientHeight, v.z < 1];
  }

  function render() {
    const W = canvas.clientWidth, H = canvas.clientHeight, pr = renderer.getPixelRatio();
    if (canvas.width !== Math.floor(W * pr) || canvas.height !== Math.floor(H * pr)) renderer.setSize(W, H, false);
    cam.aspect = W / H; cam.updateProjectionMatrix();
    pMat.uniforms.scale.value = H * pr * 0.9;
    renderer.render(scene, cam);
  }

  function reset() {
    for (const m of chestMeshes) scene.remove(m.g);
    chestMeshes.length = 0;
    for (const m of lootMeshes.values()) scene.remove(m.g);
    lootMeshes.clear();
    for (const m of shotMeshes.values()) scene.remove(m);
    shotMeshes.clear();
    for (const m of bombMeshes.values()) scene.remove(m.g);
    bombMeshes.clear();
    for (const f of fighters.values()) scene.remove(f.root);
    fighters.clear();
    for (const f of flashes) { scene.remove(f.m, f.light); f.m.material.dispose(); }
    flashes.length = 0;
    for (const r of rings) { scene.remove(r.m); r.m.material.dispose(); }
    rings.length = 0;
    for (const sc of scorches) { scene.remove(sc.m); sc.m.material.dispose(); }
    scorches.length = 0;
  }

  return { renderer, update, fx, frame, render, project, reset, cam };
}
