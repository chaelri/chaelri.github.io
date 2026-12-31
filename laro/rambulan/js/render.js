// Lucero-inspired 3D island renderer: golden-hour sky dome, stylized lagoon water,
// texel-snapped PCFSoft shadows, swaying player-parting grass, baked contact AO,
// dynamic ground light pools, soft ink outlines, GPU crystal storm, and HDR selective bloom.
import * as THREE from "three";
import { GLTFLoader } from "../../karera/vendor/three/addons/loaders/GLTFLoader.js";
import { mergeGeometries } from "../../karera/vendor/three/addons/utils/BufferGeometryUtils.js";
import { R, SHORE, BOXES, CIRCLES, heightAt } from "./map.js";
import { RARITY_COLOR } from "./icons.js";
import { createPost } from "./post.js";

function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
function canvasTex(w, h, draw) {
  const c = document.createElement("canvas"); c.width = w; c.height = h;
  draw(c.getContext("2d"), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}
function hdrCol(hex, mult = 1.6) {
  return new THREE.Color(hex).multiplyScalar(mult);
}

export async function createWorld(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NoToneMapping; // post.js handles HDR bloom + ACES + sRGB + grade
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;

  const post = createPost(renderer);
  const scene = new THREE.Scene();
  const DAY_FOG = new THREE.Color(0xdbe8d6);
  const STORM_FOG = new THREE.Color(0x9894b8);
  const curFog = DAY_FOG.clone();
  scene.background = curFog;
  scene.fog = new THREE.Fog(curFog, 92, 260);
  const Rn = rng(77);

  // ---------------- Lucero golden-hour sky dome ----------------
  const SKY_U = {
    uTop: { value: new THREE.Color(0x4b97d6) },
    uHor: { value: new THREE.Color(0xffe7c2) },
    uGloom: { value: 0 },
  };
  const sky = new THREE.Mesh(new THREE.SphereGeometry(320, 32, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false, uniforms: SKY_U,
    vertexShader: "varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader: `uniform vec3 uTop, uHor; uniform float uGloom; varying vec3 vD;
      void main() {
        float t = clamp(vD.y * 1.65, 0.0, 1.0);
        vec3 top = mix(uTop, vec3(0.24, 0.22, 0.44), uGloom * 0.55);
        vec3 hor = mix(uHor, vec3(0.68, 0.58, 0.78), uGloom * 0.5);
        vec3 c = mix(hor, top, pow(t, 0.72));
        float sunD = max(0.0, dot(vD, normalize(vec3(0.52, 0.48, -0.45))));
        c += vec3(0.45, 0.34, 0.16) * pow(sunD, 14.0) * (1.0 - uGloom * 0.5);
        gl_FragColor = vec4(c, 1.0);
      }`,
  }));
  sky.renderOrder = -1;
  scene.add(sky);

  // ---------------- 3-point Lucero outdoor lighting + texel-snapped sun ----------------
  const hemi = new THREE.HemisphereLight(0xb8cff5, 0x8d8864, 1.55);
  scene.add(hemi);
  const sunDir = new THREE.Vector3(24, 38, 16).normalize();
  const sun = new THREE.DirectionalLight(0xffe0b0, 2.55);
  sun.position.copy(sunDir).multiplyScalar(68);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  const SBOX = 38;
  Object.assign(sun.shadow.camera, { left: -SBOX, right: SBOX, top: SBOX, bottom: -SBOX, near: 6, far: 150 });
  sun.shadow.bias = -0.0009;
  sun.shadow.normalBias = 0.05;
  sun.shadow.radius = 3.5;
  scene.add(sun, sun.target);
  // Subtle cool rim fill opposite the sun so characters & 3D pickups separate crisply
  const rim = new THREE.DirectionalLight(0x9ec4ff, 0.45);
  rim.position.set(-28, 18, -22);
  scene.add(rim);

  // ---------------- shared world shader uniforms (dynamic light pools + GPU storm + AO mask) ----------------
  const MASK_SPAN = SHORE + 6;
  const WORLD_U = {
    uT: { value: 0 },
    uMask: { value: null },
    uStorm: { value: new THREE.Vector3(0, 0, 99) },
    uLPos: { value: Array.from({ length: 6 }, () => new THREE.Vector4(0, 0, 1, 0)) },
    uLCol: { value: Array.from({ length: 6 }, () => new THREE.Vector3(0, 0, 0)) },
    uPlayers: { value: Array.from({ length: 4 }, () => new THREE.Vector3(999, 999, 0)) },
  };
  const dynLights = []; // transient glows { x, z, c:[r,g,b], r, k, life, t }
  const lamps = [];     // static warm lanterns { x, z, c:[r,g,b], r, k }
  const glowTmp = new THREE.Color();
  function addGlow(x, z, hex, r = 6, life = 0.45, k = 1.2) {
    glowTmp.setHex(hex);
    if (dynLights.length >= 24) dynLights.shift();
    dynLights.push({ x, z, c: [glowTmp.r, glowTmp.g, glowTmp.b], r, k, life, t: 0 });
  }

  // Bake Lucero ground mask: R = courtyard + 4 straight roads, G = grass cutout, B = soft contact AO
  const maskCanvas = document.createElement("canvas");
  maskCanvas.width = maskCanvas.height = 512;
  {
    const c = maskCanvas.getContext("2d");
    const N = 512, S = N / (MASK_SPAN * 2), toPx = (v) => (v + MASK_SPAN) * S;
    c.fillStyle = "#000"; c.fillRect(0, 0, N, N);
    // Red channel: central courtyard + 4 straight cardinal dirt roads
    c.strokeStyle = c.fillStyle = "#f00";
    c.lineCap = "round"; c.lineWidth = 3.2 * S;
    c.beginPath(); c.moveTo(toPx(-R + 5), toPx(0)); c.lineTo(toPx(R - 5), toPx(0)); c.stroke();
    c.beginPath(); c.moveTo(toPx(0), toPx(-R + 5)); c.lineTo(toPx(0), toPx(R - 5)); c.stroke();
    c.beginPath(); c.arc(toPx(0), toPx(0), 8.2 * S, 0, Math.PI * 2); c.fill();
    // Green channel: no grass on obstacles
    c.globalCompositeOperation = "lighter";
    c.fillStyle = "#0f0";
    for (const b of BOXES) c.fillRect(toPx(b.x - b.w / 2 - 0.35), toPx(b.z - b.d / 2 - 0.35), (b.w + 0.7) * S, (b.d + 0.7) * S);
    for (const o of CIRCLES) { c.beginPath(); c.arc(toPx(o.x), toPx(o.z), (o.r + 0.4) * S, 0, Math.PI * 2); c.fill(); }
    // Blue channel: soft blurred ambient occlusion contact shadows under every obstacle
    c.fillStyle = "#00f"; c.shadowColor = "#00f"; c.shadowBlur = 1.6 * S;
    for (const b of BOXES) c.fillRect(toPx(b.x - b.w / 2 - 0.1), toPx(b.z - b.d / 2 - 0.1), (b.w + 0.2) * S, (b.d + 0.2) * S);
    for (const o of CIRCLES) { c.beginPath(); c.arc(toPx(o.x), toPx(o.z), (o.r + (o.kind === "palm" ? 0.55 : 0.15)) * S, 0, Math.PI * 2); c.fill(); }
    c.shadowBlur = 0;
  }
  const maskTex = new THREE.CanvasTexture(maskCanvas);
  maskTex.flipY = false; maskTex.generateMipmaps = false;
  maskTex.minFilter = maskTex.magFilter = THREE.LinearFilter;
  WORLD_U.uMask.value = maskTex;
  const maskData = maskCanvas.getContext("2d").getImageData(0, 0, 512, 512).data;
  function maskAt(x, z) {
    const u = Math.max(0, Math.min(511, Math.floor(((x + MASK_SPAN) / (MASK_SPAN * 2)) * 512)));
    const v = Math.max(0, Math.min(511, Math.floor(((z + MASK_SPAN) / (MASK_SPAN * 2)) * 512)));
    const i = (v * 512 + u) * 4;
    return [maskData[i] / 255, maskData[i + 1] / 255, maskData[i + 2] / 255];
  }

  // Lucero shader injection: soft ceiling (keeps sunlit faces below bloom threshold),
  // subtle desat so heroes pop, 6 real-time ground light pools, baked contact AO, & GPU storm zone
  const WORLD_GLSL = `
    uniform float uT;
    uniform vec3 uStorm;
    uniform vec4 uLPos[6];
    uniform vec3 uLCol[6];
    uniform sampler2D uMask;
    varying vec3 vWPos;
    float wHash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    float wNoise(vec2 p){
      vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
      return mix(mix(wHash(i), wHash(i + vec2(1.0, 0.0)), f.x), mix(wHash(i + vec2(0.0, 1.0)), wHash(i + vec2(1.0, 1.0)), f.x), f.y);
    }
    vec3 brSoft(vec3 c){
      float m = max(max(c.r, c.g), max(c.b, 0.001));
      float o = max(m - 0.68, 0.0);
      return c * ((min(m, 0.68) + o / (1.0 + o * 2.6)) / m);
    }
    vec3 applyWorldShade(vec3 c, float isLand) {
      vec2 p = vWPos.xz;
      c = mix(vec3(dot(c, vec3(0.3, 0.59, 0.11))), c, 0.88);
      c = brSoft(c);
      vec3 gl = vec3(0.0);
      for (int i = 0; i < 6; i++) {
        vec2 q = p - uLPos[i].xy;
        float a = max(0.0, 1.0 - dot(q, q) * uLPos[i].z);
        gl += uLCol[i] * (a * a) * uLPos[i].w;
      }
      gl = gl / (1.0 + 0.5 * max(gl.r, max(gl.g, gl.b)));
      c += (c * 0.85 + 0.04) * gl;
      // GPU storm tint + glowing crystal edge line on the island
      if (uStorm.z < 44.0) {
        float ds = distance(p, uStorm.xy);
        float onIsl = 1.0 - smoothstep(${(SHORE + 1.5).toFixed(1)}, ${(SHORE + 5.0).toFixed(1)}, length(p));
        float outZ = onIsl * smoothstep(uStorm.z - 0.1, uStorm.z + 0.45, ds);
        vec2 fq = vec2(p.x + p.y, p.x - p.y) * 0.36; fq.x += uT * 0.22;
        float facet = smoothstep(0.92, 1.0, max(abs(fract(fq.x) * 2.0 - 1.0), abs(fract(fq.y) * 2.0 - 1.0)));
        c = mix(c, c * vec3(0.85, 0.42, 1.05) + vec3(0.06, 0.01, 0.12) + vec3(0.32, 0.08, 0.42) * facet, outZ * 0.78);
        float rim = onIsl * (1.0 - smoothstep(0.0, 0.28, abs(ds - uStorm.z)));
        c += vec3(1.55, 0.42, 1.85) * rim * (0.75 + 0.25 * isLand);
      }
      return c;
    }
  `;

  function patchWorldMat(mat, kind) {
    mat.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, WORLD_U);
      const end = (src, add) => { const i = src.lastIndexOf("}"); return src.slice(0, i) + add + "}"; };
      s.vertexShader = "varying vec3 vWPos;\n" + end(s.vertexShader, `
        vec4 wQ = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
        wQ = instanceMatrix * wQ;
        #endif
        vWPos = (modelMatrix * wQ).xyz;
      `);
      let f = WORLD_GLSL + s.fragmentShader;
      if (kind === "land") {
        f = f.replace("#include <color_fragment>", `#include <color_fragment>
          {
            vec2 p = vWPos.xz;
            vec2 muv = (p + ${MASK_SPAN.toFixed(1)}) / ${(MASK_SPAN * 2).toFixed(1)};
            vec4 mq = texture2D(uMask, clamp(muv, 0.0, 1.0));
            vec3 c = diffuseColor.rgb;
            float n1 = wNoise(p * 0.22), n2 = wNoise(p * 0.85);
            c *= mix(0.92, 1.07, smoothstep(0.25, 0.75, n1));
            // 4 straight sunlit roads + inlaid stone courtyard plaza
            float road = smoothstep(0.35, 0.56, mq.r + (n2 - 0.5) * 0.22);
            vec3 dirt = mix(vec3(0.64, 0.54, 0.37), vec3(0.74, 0.64, 0.45), n2);
            float r = length(p);
            if (r < 8.4) {
              vec3 stone = mix(vec3(0.65, 0.61, 0.52), vec3(0.74, 0.70, 0.60), wNoise(p * 0.6));
              float ang = atan(p.y, p.x);
              float ring1 = 1.0 - smoothstep(0.0, 0.11, abs(r - 6.6) - 0.08);
              float ring2 = 1.0 - smoothstep(0.0, 0.09, abs(r - 2.6) - 0.06);
              float spoke = (1.0 - smoothstep(0.02, 0.07, abs(sin(ang * 4.0)) * r * 0.5 - 0.05)) * step(2.6, r) * step(r, 6.6);
              vec3 goldInlay = vec3(0.95, 0.75, 0.26);
              stone = mix(stone, goldInlay, max(ring1 * 0.85, max(ring2 * 0.72, spoke * 0.5)));
              float tileSeam = smoothstep(0.92, 1.0, max(abs(fract(p.x * 0.45) * 2.0 - 1.0), abs(fract(p.y * 0.45) * 2.0 - 1.0)));
              stone *= 1.0 - tileSeam * 0.10;
              c = mix(c, stone, 1.0 - smoothstep(7.2, 8.3, r));
            } else {
              c = mix(c, dirt, road * 0.88 * (1.0 - smoothstep(${(R - 4).toFixed(1)}, ${(R - 1).toFixed(1)}, r)));
            }
            // Baked soft blue-slate ambient occlusion under obstacles
            c *= mix(vec3(1.0), vec3(0.56, 0.60, 0.72), mq.b * 0.82);
            diffuseColor.rgb = c;
          }
        `);
      }
      s.fragmentShader = end(f, `gl_FragColor.rgb = applyWorldShade(gl_FragColor.rgb, ${kind === "land" || kind === "grass" ? "1.0" : "0.0"});`);
    };
    mat.customProgramCacheKey = () => "rb-world-" + kind;
    return mat;
  }

  // ---------------- stylized coastal lagoon ocean shader ----------------
  const SEA_U = { uT: WORLD_U.uT, uGloom: SKY_U.uGloom };
  const sea = new THREE.Mesh(
    new THREE.PlaneGeometry(520, 520, 1, 1).rotateX(-Math.PI / 2),
    new THREE.ShaderMaterial({
      uniforms: SEA_U,
      vertexShader: "varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }",
      fragmentShader: `
        uniform float uT, uGloom;
        varying vec3 vW;
        float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(h(i), h(i + vec2(1.0, 0.0)), f.x), mix(h(i + vec2(0.0, 1.0)), h(i + vec2(1.0, 1.0)), f.x), f.y); }
        void main() {
          vec2 p = vW.xz;
          float d = length(p);
          float w1 = n(p * 0.16 + vec2(uT * 0.28, -uT * 0.19));
          float w2 = n(p * 0.34 - vec2(uT * 0.22, uT * 0.31));
          float wave = w1 * 0.6 + w2 * 0.4;
          vec3 shallow = vec3(0.14, 0.68, 0.78);
          vec3 mid     = vec3(0.07, 0.44, 0.68);
          vec3 deep    = vec3(0.05, 0.24, 0.48);
          float k1 = smoothstep(${(SHORE - 2).toFixed(1)}, ${(SHORE + 16).toFixed(1)}, d);
          float k2 = smoothstep(${(SHORE + 14).toFixed(1)}, ${(SHORE + 90).toFixed(1)}, d);
          vec3 c = mix(mix(shallow, mid, k1), deep, k2);
          c *= 0.90 + wave * 0.22;
          // Sunlit turquoise caustics in the shallow lagoon
          float caust = smoothstep(0.62, 0.84, w1 * 0.5 + w2 * 0.5) * (1.0 - k1);
          c += vec3(0.14, 0.24, 0.22) * caust;
          // Animated shore foam rings lapping the wet sand
          float sd = d - ${(SHORE - 0.8).toFixed(1)};
          float lap = sin(sd * 1.45 - uT * 2.2 + w1 * 2.2);
          float foam1 = (1.0 - smoothstep(0.0, 1.9, abs(sd))) * smoothstep(-0.2, 0.55, lap);
          float foam2 = (1.0 - smoothstep(1.2, 5.5, abs(sd - 2.6))) * smoothstep(0.55, 0.85, lap) * 0.6;
          c = mix(c, vec3(0.95, 0.98, 1.0), clamp(foam1 + foam2, 0.0, 0.88));
          // Gentle golden sun sparkle highlights across the sea
          float glint = smoothstep(0.76, 0.94, w2) * smoothstep(0.58, 0.86, w1) * (1.0 - k2 * 0.6);
          c += vec3(0.55, 0.48, 0.30) * glint * (1.0 - uGloom * 0.6);
          // Blend into atmospheric horizon fog
          float fogF = smoothstep(95.0, 255.0, d);
          vec3 fogC = mix(vec3(0.86, 0.91, 0.84), vec3(0.56, 0.54, 0.72), uGloom * 0.6);
          c = mix(c, fogC, fogF);
          c = mix(c, c * vec3(0.76, 0.72, 0.96), uGloom * 0.35);
          gl_FragColor = vec4(c, 1.0);
        }`,
    }),
  );
  sea.position.y = -0.78;
  scene.add(sea);

  // ---------------- island terrain + Lucero swaying grass blades ----------------
  {
    const geo = new THREE.PlaneGeometry(2 * (SHORE + 8), 2 * (SHORE + 8), 140, 140).rotateX(-Math.PI / 2);
    const pos = geo.attributes.position, col = new Float32Array(pos.count * 3), c = new THREE.Color();
    const g1 = new THREE.Color(0x7cc44c), g2 = new THREE.Color(0x95ce58), sand = new THREE.Color(0xf2dca0), wet = new THREE.Color(0xd2b378);
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), z = pos.getZ(i), d = Math.hypot(x, z);
      pos.setY(i, heightAt(x, z));
      const f = 0.5 + 0.3 * Math.sin(x * 0.14 + Math.sin(z * 0.11) * 1.5) + 0.2 * Math.cos(z * 0.17 - x * 0.08);
      c.copy(g1).lerp(g2, Math.max(0, Math.min(1, f)));
      if (d > R - 3.2) c.lerp(sand, Math.min(1, (d - R + 3.2) / 4.2));
      if (d > SHORE - 1.2) c.lerp(wet, Math.min(1, (d - SHORE + 1.2) / 2.0));
      col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
    }
    geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
    geo.computeVertexNormals();
    const landMat = patchWorldMat(new THREE.MeshLambertMaterial({ vertexColors: true }), "land");
    const m = new THREE.Mesh(geo, landMat);
    m.receiveShadow = true;
    scene.add(m);

    // Lucero "roundy french-fry" swaying grass blades with upward normals & fighter-parting wind shader
    const sh = new THREE.Shape();
    sh.moveTo(-0.5, 0); sh.lineTo(-0.5, 0.9); sh.absarc(0, 0.9, 0.5, Math.PI, 0, true); sh.lineTo(0.5, 0);
    const bladeGeo = new THREE.ShapeGeometry(sh, 4);
    const bp = bladeGeo.attributes.position, bc = [];
    for (let i = 0; i < bp.count; i++) {
      const y = bp.getY(i) / 1.4;
      bp.setZ(i, y * y * 0.32);
      const b = 0.84 + 0.16 * Math.pow(y, 0.8);
      bc.push(b, b, b);
    }
    bladeGeo.setAttribute("color", new THREE.Float32BufferAttribute(bc, 3));
    bladeGeo.computeVertexNormals();

    const grassMat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
    grassMat.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, WORLD_U);
      s.vertexShader = "uniform float uT; uniform vec3 uPlayers[4]; varying vec3 vWPos;\n" + s.vertexShader
        .replace("#include <beginnormal_vertex>", "vec3 objectNormal = vec3(0.0, 1.0, 0.0);")
        .replace("#include <defaultnormal_vertex>", "vec3 transformedNormal = normalMatrix * vec3(0.0, 1.0, 0.0);")
        .replace("#include <project_vertex>", `
          vec4 wpos = modelMatrix * instanceMatrix * vec4(transformed, 1.0);
          vec3 root = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
          float h = max(wpos.y - root.y, 0.0);
          float gust = 0.6 + 0.4 * sin(uT * 0.85 + root.x * 0.09);
          vec2 wind = vec2(sin(uT * 2.1 + root.x * 0.42 + root.z * 0.25), cos(uT * 1.6 + root.z * 0.38) * 0.5) * 0.14 * gust;
          wpos.xz += wind * (h * h * 2.2);
          for (int i = 0; i < 4; i++) {
            vec2 dp = root.xz - uPlayers[i].xy;
            float dist = length(dp);
            float push = uPlayers[i].z * smoothstep(1.55, 0.35, dist);
            wpos.xz += (dp / max(dist, 0.001)) * push * h * 1.15;
            wpos.y -= push * h * 0.4;
          }
          vWPos = wpos.xyz;
          vec4 mvPosition = viewMatrix * wpos;
          gl_Position = projectionMatrix * mvPosition;
        `);
      const end = (src, add) => { const i = src.lastIndexOf("}"); return src.slice(0, i) + add + "}"; };
      s.fragmentShader = WORLD_GLSL + end(
        s.fragmentShader.replace("#include <normal_fragment_begin>", "#include <normal_fragment_begin>\nnormal = normalize(vNormal);"),
        "gl_FragColor.rgb = applyWorldShade(gl_FragColor.rgb, 1.0);",
      );
    };
    grassMat.customProgramCacheKey = () => "rb-grass";

    const BLADE_N = 4600;
    const grass = new THREE.InstancedMesh(bladeGeo, grassMat, BLADE_N);
    grass.receiveShadow = true;
    const flower = new THREE.InstancedMesh(
      new THREE.IcosahedronGeometry(0.11, 0),
      new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }),
      240,
    );
    const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), V = new THREE.Vector3(), S = new THREE.Vector3(), cc = new THREE.Color();
    const gA = new THREE.Color(0x82c74e), gB = new THREE.Color(0xa6d861);
    let bi = 0, fi = 0, guard = 0;
    while (bi < BLADE_N && guard++ < BLADE_N * 6) {
      const a = Rn() * 6.283, rr = 8.4 + Math.sqrt(Rn()) * (R - 11.4);
      const x = Math.cos(a) * rr, z = Math.sin(a) * rr;
      const [rd, cut] = maskAt(x, z);
      if (rd > 0.32 || cut > 0.32) continue;
      const y = heightAt(x, z);
      const w = 0.22 + Rn() * 0.1, h = 0.28 + Rn() * 0.2;
      E.set((Rn() - 0.5) * 0.14, Rn() * 6.283, (Rn() - 0.5) * 0.14);
      Q.setFromEuler(E);
      M4.compose(V.set(x, y - 0.02, z), Q, S.set(w, h, w));
      grass.setMatrixAt(bi, M4);
      const f = 0.5 + 0.35 * Math.sin(x * 0.15 + z * 0.12) + (Rn() - 0.5) * 0.15;
      cc.copy(gA).lerp(gB, Math.max(0, Math.min(1, f)));
      grass.setColorAt(bi, cc);
      if (fi < 240 && Rn() < 0.055) {
        M4.makeTranslation(x + 0.15, y + h * 0.92, z);
        flower.setMatrixAt(fi, M4);
        flower.setColorAt(fi++, cc.setHex([0xfff4c2, 0xffd25a, 0xff8ec8, 0xd4a4ff][Math.floor(Rn() * 4)]).multiplyScalar(1.08));
      }
      bi++;
    }
    grass.count = bi; flower.count = fi;
    scene.add(grass, flower);
  }

  // ---------------- Lucero soft-ink outlines + styled obstacles & courtyard lanterns ----------------
  const outlineMat = new THREE.MeshBasicMaterial({ color: 0x3b2d29, side: THREE.BackSide });
  function addOutline(mesh, thick = 0.075) {
    const g = mesh.geometry.clone();
    g.computeBoundingBox();
    const b = g.boundingBox, sz = new THREE.Vector3(), mid = new THREE.Vector3();
    b.getSize(sz); b.getCenter(mid);
    const sx = (sz.x * 0.5 + thick) / Math.max(sz.x * 0.5, 0.02);
    const sy = (sz.y * 0.5 + thick) / Math.max(sz.y * 0.5, 0.02);
    const sz2 = (sz.z * 0.5 + thick) / Math.max(sz.z * 0.5, 0.02);
    g.translate(-mid.x, -mid.y, -mid.z); g.scale(sx, sy, sz2); g.translate(mid.x, mid.y, mid.z);
    const ol = new THREE.Mesh(g, outlineMat);
    ol.position.copy(mesh.position); ol.rotation.copy(mesh.rotation); ol.scale.copy(mesh.scale);
    mesh.parent.add(ol);
  }

  const crateTex = canvasTex(128, 128, (x, w, h) => {
    x.fillStyle = "#c98a4b"; x.fillRect(0, 0, w, h);
    x.strokeStyle = "#8a5526"; x.lineWidth = 6;
    for (let i = 0; i < 4; i++) { x.beginPath(); x.moveTo(0, i * 32 + 16); x.lineTo(w, i * 32 + 16); x.stroke(); }
    x.lineWidth = 12; x.strokeStyle = "#7a4518"; x.strokeRect(6, 6, w - 12, h - 12);
    x.beginPath(); x.moveTo(10, 10); x.lineTo(w - 10, h - 10); x.stroke();
    x.fillStyle = "#484d59";
    for (const [cx, cy] of [[12, 12], [w - 12, 12], [12, h - 12], [w - 12, h - 12]]) { x.beginPath(); x.arc(cx, cy, 5, 0, 7); x.fill(); }
  });
  const stoneMat = patchWorldMat(new THREE.MeshStandardMaterial({ color: 0xd9c8a6, roughness: 0.85 }), "wall");
  const stoneCapMat = patchWorldMat(new THREE.MeshStandardMaterial({ color: 0x8fb569, roughness: 0.88 }), "wall");
  const crateMat = patchWorldMat(new THREE.MeshStandardMaterial({ map: crateTex, roughness: 0.78 }), "wall");
  const rockMat = patchWorldMat(new THREE.MeshStandardMaterial({ color: 0x9aa0ad, roughness: 0.9, flatShading: true }), "wall");
  const rockDarkMat = patchWorldMat(new THREE.MeshStandardMaterial({ color: 0x767c8a, roughness: 0.92, flatShading: true }), "wall");
  const mossCapMat = patchWorldMat(new THREE.MeshStandardMaterial({ color: 0x89c452, roughness: 0.85, flatShading: true }), "wall");

  for (const b of BOXES) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(b.w, b.h, b.d), b.kind === "wall" ? stoneMat : crateMat);
    m.position.set(b.x, b.h / 2, b.z);
    m.castShadow = m.receiveShadow = true;
    scene.add(m);
    addOutline(m, b.kind === "wall" ? 0.08 : 0.065);
    if (b.kind === "wall") {
      const cap = new THREE.Mesh(new THREE.BoxGeometry(b.w + 0.24, 0.28, b.d + 0.24), stoneCapMat);
      cap.position.set(b.x, b.h + 0.12, b.z);
      cap.castShadow = cap.receiveShadow = true;
      scene.add(cap);
      addOutline(cap, 0.065);
    }
  }

  // 4 warm glowing courtyard lanterns perched on the ruin corners (Lucero signature warm light pools!)
  const lanternPostMat = new THREE.MeshStandardMaterial({ color: 0x3d3632, roughness: 0.5, metalness: 0.5 });
  const lanternGoldMat = new THREE.MeshStandardMaterial({ color: 0xffc83d, roughness: 0.3, metalness: 0.7 });
  const lanternGlowMat = new THREE.MeshBasicMaterial({ color: hdrCol(0xffd27a, 1.55), toneMapped: false });
  const cornerDist = 7.38; // 9 * 0.82
  for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
    const lx = sx * cornerDist, lz = sz * cornerDist;
    const lg = new THREE.Group();
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.3, 0.3, 6), lanternPostMat); base.position.y = 2.85;
    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.36, 0), lanternGlowMat); gem.position.y = 3.35; gem.scale.set(1, 1.35, 1);
    const roof = new THREE.Mesh(new THREE.ConeGeometry(0.45, 0.36, 6), lanternGoldMat); roof.position.y = 3.92;
    lg.add(base, gem, roof);
    lg.position.set(lx, 0, lz);
    scene.add(lg);
    lamps.push({ x: lx, z: lz, c: [1.0, 0.76, 0.36], r: 6.2, k: 0.65 });
  }

  // ---------------- Gem Arena scalloped blobCluster + segmented Bamboo Tree clumps ----------------
  function cullHidden(g, ells) {
    const p = g.attributes.position.array, keep = [], n = p.length / 9;
    for (let t = 0; t < n; t++) {
      let hid = false;
      for (const e of ells) {
        let all = true;
        for (let k = 0; k < 9; k += 3) {
          const x = (p[t * 9 + k] - e[0]) / e[3], y = (p[t * 9 + k + 1] - e[1]) / e[4], z = (p[t * 9 + k + 2] - e[2]) / e[5];
          if (x * x + y * y + z * z >= 1) { all = false; break; }
        }
        if (all) { hid = true; break; }
      }
      if (!hid) keep.push(t);
    }
    const o = new THREE.BufferGeometry();
    for (const k of ["position", "normal", "color"]) {
      const a = g.attributes[k], w = a.itemSize * 3, d = new Float32Array(keep.length * w);
      keep.forEach((t, i) => d.set(a.array.subarray(t * w, t * w + w), i * w));
      o.setAttribute(k, new THREE.BufferAttribute(d, a.itemSize));
    }
    o.userData.ells = ells;
    return o;
  }

  function blobCluster({ n = 56, rx = 1.4, ry = 0.9, rz = 1.4, leaf = 0.4, top = "#b2de56", bot = "#2f6e38", cx = 0, cy = 0, cz = 0, flat = 0, rFn = Math.random }) {
    const geos = [], ells = [[cx, cy, cz, rx * 0.88, ry * 0.88, rz * 0.88]];
    const ico = new THREE.IcosahedronGeometry(1, 1);
    const T = new THREE.Color(top), B = new THREE.Color(bot), tmp = new THREE.Color(), v = new THREE.Vector3();
    const strip = (g) => {
      const q = g.index ? g.toNonIndexed() : g;
      for (const k of Object.keys(q.attributes)) if (k !== "position") q.deleteAttribute(k);
      const p = q.attributes.position, nr = [], cl = [];
      for (let i = 0; i < p.count; i++) {
        v.set((p.getX(i) - cx) / rx, (p.getY(i) - cy) / ry, (p.getZ(i) - cz) / rz).normalize();
        nr.push(v.x, v.y, v.z);
        const t = Math.max(0, Math.min(1, v.y * 0.55 + 0.5 + (rFn() - 0.5) * 0.06));
        tmp.copy(B).lerp(T, t * t * (3 - 2 * t));
        cl.push(tmp.r, tmp.g, tmp.b);
      }
      q.setAttribute("normal", new THREE.Float32BufferAttribute(nr, 3));
      q.setAttribute("color", new THREE.Float32BufferAttribute(cl, 3));
      geos.push(q);
    };
    const core = new THREE.IcosahedronGeometry(1, 2);
    core.scale(rx * 0.9, ry * 0.9, rz * 0.9); core.translate(cx, cy, cz); strip(core);
    const ga = Math.PI * (3 - Math.sqrt(5));
    for (let i = 0; i < n; i++) {
      const y = 1 - (i / Math.max(1, n - 1)) * 2 * (1 - flat * 0.55);
      const r = Math.sqrt(Math.max(0, 1 - y * y)), th = i * ga;
      const s = leaf * (0.8 + rFn() * 0.38);
      const g = ico.clone();
      // Slightly airy, horizontally feathered leaf blobs for breezy bamboo canopies
      g.scale(s * 1.24, s * 0.56, s * 0.92); g.rotateY(th + rFn() * 1.2);
      const X = cx + Math.cos(th) * r * rx * 0.95, Y = cy + y * ry * 0.95, Z = cz + Math.sin(th) * r * rz * 0.95;
      g.translate(X, Y, Z);
      ells.push([X, Y, Z, s * 0.82, s * 0.48, s * 0.78]);
      strip(g);
    }
    return cullHidden(mergeGeometries(geos, false), ells);
  }

  function paintPart(raw, colA, colB, y0, y1) {
    const q = raw.index ? raw.toNonIndexed() : raw;
    for (const k of Object.keys(q.attributes)) if (!["position", "normal"].includes(k)) q.deleteAttribute(k);
    if (!q.attributes.normal) q.computeVertexNormals();
    const p = q.attributes.position, cl = [], A = new THREE.Color(colA), B = new THREE.Color(colB), tmp = new THREE.Color();
    for (let i = 0; i < p.count; i++) {
      const t = Math.max(0, Math.min(1, (p.getY(i) - y0) / Math.max(0.01, y1 - y0)));
      tmp.copy(A).lerp(B, t);
      cl.push(tmp.r, tmp.g, tmp.b);
    }
    q.setAttribute("color", new THREE.Float32BufferAttribute(cl, 3));
    return q;
  }

  function bambooTreeGeo(seed) {
    const rFn = rng(seed);
    const rnd = (a, b) => a + (b - a) * rFn();
    const parts = [];
    const canopySpecs = [];
    const baseA = rnd(0, 6.28);
    // 5 fanned, bold green segmented bamboo canes — tall bare tips poke past airy side-mounted leaf clouds!
    const culms = [
      { ox: 0.0,  oz: 0.0,  segs: 7, segH: rnd(1.04, 1.14), r0: 0.25, r1: 0.16, ang: baseA,       lean: rnd(0.16, 0.24), tipLeaf: false, sideAt: [4, 5], crown: 1.0 },
      { ox: 0.34, oz: -0.18, segs: 6, segH: rnd(0.98, 1.08), r0: 0.23, r1: 0.14, ang: baseA + 1.35, lean: rnd(0.24, 0.34), tipLeaf: true,  sideAt: [3],    crown: 0.85 },
      { ox: -0.32, oz: 0.22, segs: 6, segH: rnd(0.96, 1.06), r0: 0.22, r1: 0.14, ang: baseA + 2.65, lean: rnd(0.26, 0.36), tipLeaf: false, sideAt: [3, 4], crown: 0.8 },
      { ox: -0.26, oz: -0.28, segs: 5, segH: rnd(0.92, 1.02), r0: 0.19, r1: 0.12, ang: baseA + 4.0,  lean: rnd(0.28, 0.38), tipLeaf: true,  sideAt: [],     crown: 0.72 },
      { ox: 0.22, oz: 0.32,  segs: 4, segH: rnd(0.86, 0.96), r0: 0.17, r1: 0.11, ang: baseA + 5.2,  lean: rnd(0.26, 0.36), tipLeaf: false, sideAt: [2],    crown: 0.56 },
    ];
    for (const c of culms) {
      let px = c.ox, py = 0, pz = c.oz;
      const dx = Math.cos(c.ang), dz = Math.sin(c.ang);
      for (let k = 0; k < c.segs; k++) {
        const f0 = k / c.segs, f1 = (k + 1) / c.segs;
        const rBot = c.r0 + (c.r1 - c.r0) * f0;
        const rTop = c.r0 + (c.r1 - c.r0) * f1;
        const tilt = c.lean * (k + 0.5) * 0.24;
        const stepX = dx * Math.sin(tilt) * c.segH;
        const stepZ = dz * Math.sin(tilt) * c.segH;
        const stepY = Math.cos(tilt) * c.segH;
        const mx = px + stepX * 0.5, my = py + stepY * 0.5, mz = pz + stepZ * 0.5;
        const seg = new THREE.CylinderGeometry(rTop, rBot, c.segH * 1.02, 8);
        const dir = new THREE.Vector3(stepX, stepY, stepZ).normalize();
        const quat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
        seg.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(mx, my, mz), quat, new THREE.Vector3(1, 1, 1)));
        // Sunlit jade-green bamboo internode gradient (darker right above each ring, brighter rising up)
        const colLo = k < 2 ? "#4a8734" : "#62a83f";
        const colHi = k < 2 ? "#78be4a" : "#a3de58";
        parts.push(paintPart(seg, colLo, colHi, py, py + stepY));
        // Bold pale-cream protruding bamboo node ring at EVERY joint so stalks read as bamboo from afar!
        const jx = px + stepX, jy = py + stepY, jz = pz + stepZ;
        const ring = new THREE.CylinderGeometry(rTop * 1.34, rTop * 1.34, 0.14, 8);
        ring.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(jx, jy, jz), quat, new THREE.Vector3(1, 1, 1)));
        parts.push(paintPart(ring, "#dfd58c", "#f7f0b8", jy - 0.08, jy + 0.08));
        // Airy side-branch Gem Arena scalloped leaf clouds bursting off upper nodes (keeping canes visible!)
        if (c.sideAt.includes(k)) {
          const sideA = c.ang + (k % 2 ? 0.65 : -0.65);
          const ox = Math.cos(sideA) * (1.05 + 0.3 * c.crown), oz = Math.sin(sideA) * (1.05 + 0.3 * c.crown);
          // Thin green bamboo twig linking node to leaf spray
          const twig = new THREE.CylinderGeometry(0.04, 0.06, 1.0, 5);
          const tDir = new THREE.Vector3(ox, 0.25, oz).normalize();
          const tQ = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), tDir);
          twig.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(jx + ox * 0.45, jy + 0.12, jz + oz * 0.45), tQ, new THREE.Vector3(1, 1, 1)));
          parts.push(paintPart(twig, "#4e8e38", "#7cc44c", jy, jy + 0.3));
          canopySpecs.push({
            x: jx + ox, y: jy + 0.28, z: jz + oz,
            rx: 1.28 * c.crown, ry: 0.62 * c.crown, rz: 1.18 * c.crown,
            leaf: 0.36, n: Math.round(36 * c.crown), top: "#b8e45c", bot: "#2f7038",
          });
        }
        px = jx; py = jy; pz = jz;
      }
      // Some canes hold an airy offset leaf tuft at the top; others leave their iconic hollow-cut bamboo tip exposed!
      if (c.tipLeaf) {
        const s = c.crown;
        canopySpecs.push({
          x: px + dx * 0.72, y: py + 0.18, z: pz + dz * 0.72,
          rx: 1.38 * s, ry: 0.68 * s, rz: 1.26 * s, leaf: 0.36,
          n: Math.round(42 * s), top: "#bce65e", bot: "#31733a",
        });
      }
    }
    // Compact scalloped bamboo-fern bush hugging the base (leaves lower cane joints clearly visible)
    canopySpecs.push({ x: 0, y: 0.32, z: 0, rx: 0.88, ry: 0.44, rz: 0.88, leaf: 0.28, n: 22, top: "#7cc24c", bot: "#285932", flat: 0.5 });

    const foliage = canopySpecs.map((q) => blobCluster({ ...q, cx: q.x, cy: q.y, cz: q.z, rFn }));
    return mergeGeometries([...parts, ...foliage], false);
  }

  // Wind-swaying Gem Arena foliage material patched with world light pools, bloom soft-ceiling & storm tint
  const bambooMat = new THREE.MeshLambertMaterial({ vertexColors: true });
  bambooMat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, WORLD_U);
    const end = (src, add) => { const i = src.lastIndexOf("}"); return src.slice(0, i) + add + "}"; };
    s.vertexShader = "uniform float uT; varying vec3 vWPos;\n" + s.vertexShader.replace("#include <project_vertex>", `
      vec3 posS = transformed;
      float h = max(posS.y, 0.0);
      vec3 root = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
      float gust = 0.65 + 0.35 * sin(uT * 0.9 + root.x * 0.09 + root.z * 0.07);
      float kSway = (h * h) * 0.008;
      posS.x += sin(uT * 1.65 + root.x * 0.28 + root.z * 0.22) * kSway * gust;
      posS.z += cos(uT * 1.35 + root.z * 0.25) * kSway * 0.65 * gust;
      vec4 wpos = modelMatrix * instanceMatrix * vec4(posS, 1.0);
      vWPos = wpos.xyz;
      vec4 mvPosition = viewMatrix * wpos;
      gl_Position = projectionMatrix * mvPosition;
    `);
    s.fragmentShader = WORLD_GLSL + end(s.fragmentShader, "gl_FragColor.rgb = applyWorldShade(gl_FragColor.rgb, 0.0);");
  };
  bambooMat.customProgramCacheKey = () => "rb-bamboo";

  const bambooVariants = [101, 211, 307].map((sd) => bambooTreeGeo(sd));
  const bambooBuckets = [[], [], []];
  const tM = new THREE.Matrix4(), tQ = new THREE.Quaternion(), tV = new THREE.Vector3(), tS = new THREE.Vector3();
  let bambooIdx = 0;

  for (const c of CIRCLES) {
    if (c.kind === "rock") {
      const rg = new THREE.Group();
      const main = new THREE.Mesh(new THREE.DodecahedronGeometry(c.r * 1.04, 0), rockMat);
      main.position.set(0, c.r * 0.52, 0); main.scale.set(1.04, 0.78, 1);
      main.rotation.set(Rn(), Rn() * 6, Rn()); main.castShadow = main.receiveShadow = true;
      rg.add(main);
      addOutline(main, 0.075);
      // Secondary companion rock + moss cap for Lucero compound silhouette
      const sub = new THREE.Mesh(new THREE.DodecahedronGeometry(c.r * 0.58, 0), rockDarkMat);
      sub.position.set(c.r * 0.62, c.r * 0.28, c.r * 0.35); sub.scale.y = 0.72;
      sub.rotation.set(Rn(), Rn() * 6, Rn()); sub.castShadow = sub.receiveShadow = true;
      rg.add(sub);
      addOutline(sub, 0.055);
      const moss = new THREE.Mesh(new THREE.IcosahedronGeometry(c.r * 0.68, 1), mossCapMat);
      moss.position.set(-c.r * 0.06, c.r * 1.05, -c.r * 0.05); moss.scale.set(1.05, 0.34, 1.05);
      moss.castShadow = true;
      rg.add(moss);
      rg.position.set(c.x, heightAt(c.x, c.z), c.z);
      rg.rotation.y = Rn() * 6.28;
      scene.add(rg);
    } else {
      const sc = 0.92 + Rn() * 0.24;
      tQ.setFromAxisAngle(new THREE.Vector3(0, 1, 0), Rn() * 6.283);
      tM.compose(tV.set(c.x, heightAt(c.x, c.z) - 0.04, c.z), tQ, tS.set(sc, sc * (0.94 + Rn() * 0.14), sc));
      bambooBuckets[bambooIdx++ % 3].push(tM.clone());
    }
  }
  bambooVariants.forEach((geo, vi) => {
    const list = bambooBuckets[vi];
    if (!list.length) return;
    const im = new THREE.InstancedMesh(geo, bambooMat, list.length);
    im.castShadow = im.receiveShadow = true;
    list.forEach((mat4, j) => im.setMatrixAt(j, mat4));
    scene.add(im);
  });

  // Layered distant horizon volcanic islets with lush caps & sand rings
  const farRock = new THREE.MeshLambertMaterial({ color: 0x7a8a7e, flatShading: true });
  const farCap = new THREE.MeshLambertMaterial({ color: 0x63a64b, flatShading: true });
  const farSand = new THREE.MeshLambertMaterial({ color: 0xe6d39c, flatShading: true });
  for (let i = 0; i < 11; i++) {
    const a = (i / 11) * Math.PI * 2 + Rn() * 0.35, r = 135 + Rn() * 75;
    const rad = 14 + Rn() * 18, ht = 11 + Rn() * 22;
    const ig = new THREE.Group();
    const base = new THREE.Mesh(new THREE.ConeGeometry(rad * 1.15, 3.2, 8), farSand); base.position.y = 0.6;
    const peak = new THREE.Mesh(new THREE.ConeGeometry(rad * 0.88, ht, 7), farRock); peak.position.y = ht * 0.45;
    const cap = new THREE.Mesh(new THREE.IcosahedronGeometry(rad * 0.56, 1), farCap); cap.position.y = ht * 0.52; cap.scale.set(1.15, 0.55, 1.15);
    ig.add(base, peak, cap);
    ig.position.set(Math.cos(a) * r, -1.2, Math.sin(a) * r);
    ig.rotation.y = Rn() * 6.28;
    scene.add(ig);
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
  const ghostMat = new THREE.MeshBasicMaterial({ color: hdrCol(0xc7d4ff, 1.15), transparent: true, opacity: 0.45, depthWrite: false, toneMapped: false });

  // ---------------- shared VFX textures + stylized 3D materials (with HDR bloom highlights) ----------------
  const glowDiscTex = canvasTex(128, 128, (x, w, h) => {
    const g = x.createRadialGradient(w / 2, h / 2, 4, w / 2, h / 2, w / 2);
    g.addColorStop(0, "rgba(255,255,255,0.88)");
    g.addColorStop(0.45, "rgba(255,255,255,0.34)");
    g.addColorStop(1, "rgba(255,255,255,0)");
    x.fillStyle = g; x.fillRect(0, 0, w, h);
  });
  const contactShadowTex = canvasTex(64, 64, (x, w, h) => {
    const g = x.createRadialGradient(w / 2, h / 2, 4, w / 2, h / 2, w / 2);
    g.addColorStop(0, "rgba(18,16,24,0.44)");
    g.addColorStop(0.65, "rgba(18,16,24,0.18)");
    g.addColorStop(1, "rgba(18,16,24,0)");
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
    g.addColorStop(0, "rgba(255,255,255,0.88)");
    g.addColorStop(0.25, "rgba(255,255,255,0.36)");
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
    g.addColorStop(0.55, "rgba(255,255,255,0.38)");
    g.addColorStop(0.84, "rgba(255,255,255,1.0)");
    g.addColorStop(0.95, "rgba(255,255,255,0.62)");
    g.addColorStop(1, "rgba(255,255,255,0)");
    x.fillStyle = g; x.fillRect(0, 0, w, h);
  });
  const scorchTex = canvasTex(128, 128, (x, w, h) => {
    const cx = w / 2, cy = h / 2;
    const g = x.createRadialGradient(cx, cy, 6, cx, cy, 60);
    g.addColorStop(0, "rgba(18,14,12,0.84)");
    g.addColorStop(0.42, "rgba(32,22,16,0.64)");
    g.addColorStop(0.75, "rgba(45,30,18,0.22)");
    g.addColorStop(1, "rgba(30,20,14,0)");
    x.fillStyle = g; x.fillRect(0, 0, w, h);
    x.strokeStyle = "rgba(12,10,8,0.42)"; x.lineWidth = 3;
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
    gold: std(0xffc21a, { roughness: 0.25, metalness: 0.78, emissive: 0x4a2e00, emissiveIntensity: 0.4 }),
    crimson: std(0xe8312b, { roughness: 0.3, metalness: 0.15, emissive: 0x4a0808, emissiveIntensity: 0.28 }),
    wood: std(0x8c5326, { roughness: 0.72, metalness: 0.04 }),
    rattan: std(0xc98a42, { roughness: 0.65, metalness: 0.05 }),
    lime: std(0x2fd158, { roughness: 0.35, emissive: 0x0a3d18, emissiveIntensity: 0.3 }),
    scope: std(0xb06bff, { roughness: 0.25, metalness: 0.4, emissive: 0x6b2fd0, emissiveIntensity: 0.8 }),
    lens: new THREE.MeshBasicMaterial({ color: hdrCol(0xb8f6ff, 1.45), toneMapped: false }),
    band: std(0xff3838, { roughness: 0.5 }),
    white: std(0xfafbff, { roughness: 0.35 }),
    cocoGreen: std(0x4db838, { roughness: 0.55 }),
    cocoCream: std(0xfff4d4, { roughness: 0.5 }),
    cocoJuice: new THREE.MeshStandardMaterial({ color: 0xd9fff8, roughness: 0.15, metalness: 0.1, emissive: 0x3ad6c8, emissiveIntensity: 0.3 }),
    strawPink: std(0xff5fa8, { roughness: 0.3, emissive: 0x6b1040, emissiveIntensity: 0.25 }),
    leaf: std(0x2a9436, { roughness: 0.55 }),
    shieldCore: std(0x28b0ff, { roughness: 0.18, metalness: 0.3, emissive: 0x1072e0, emissiveIntensity: 0.75 }),
    shieldGem: new THREE.MeshBasicMaterial({ color: hdrCol(0x9ff5ff, 1.5), toneMapped: false }),
    bombBody: std(0x1f222b, { roughness: 0.24, metalness: 0.55 }),
    brass: std(0xd99b26, { roughness: 0.28, metalness: 0.78 }),
    wick: std(0xc29258, { roughness: 0.85 }),
    spark: new THREE.MeshBasicMaterial({ color: hdrCol(0xffd84a, 1.9), toneMapped: false }),
    sparkCore: new THREE.MeshBasicMaterial({ color: hdrCol(0xffffff, 2.2), toneMapped: false }),
    shoeRed: std(0xeb2f2b, { roughness: 0.32, emissive: 0x450505, emissiveIntensity: 0.25 }),
    wingGold: std(0xffd21f, { roughness: 0.22, metalness: 0.5, emissive: 0xa06400, emissiveIntensity: 0.7 }),
    flameOut: new THREE.MeshBasicMaterial({ color: hdrCol(0xff5a0a, 1.85), transparent: true, opacity: 0.94, depthWrite: false, toneMapped: false }),
    flameIn: new THREE.MeshBasicMaterial({ color: hdrCol(0xfff4a8, 2.35), transparent: true, opacity: 0.98, depthWrite: false, toneMapped: false }),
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

  // Extruded heater-shield geometries for a crisp 3D Kalasag silhouette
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

  function itemModel3D(type) {
    const g = new THREE.Group();
    if (type === "buko") {
      addM(g, new THREE.SphereGeometry(0.46, 14, 12), MAT.cocoGreen, 0, 0.04, 0);
      addM(g, new THREE.CylinderGeometry(0.31, 0.36, 0.16, 14), MAT.cocoCream, 0, 0.38, 0);
      addM(g, new THREE.CylinderGeometry(0.25, 0.25, 0.05, 14), MAT.cocoJuice, 0, 0.45, 0);
      addM(g, new THREE.CylinderGeometry(0.05, 0.05, 0.5, 8), MAT.strawPink, 0.09, 0.62, 0, 0, 0, -0.2);
      addM(g, new THREE.CylinderGeometry(0.05, 0.05, 0.28, 8), MAT.strawPink, 0.24, 0.85, 0, 0, 0, -1.05);
      const leaf = addM(g, new THREE.ConeGeometry(0.15, 0.42, 5), MAT.leaf, -0.28, 0.46, 0.08, 0.2, 0, 0.9);
      leaf.scale.z = 0.35;
    } else if (type === "kalasag") {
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
      spark.add(new THREE.Mesh(new THREE.OctahedronGeometry(0.14, 0), MAT.spark), new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), MAT.sparkCore));
      g.add(spark);
      g.userData.spark = spark;
    } else if (type === "shoes") {
      const oneShoe = (xOff, zOff, rotY) => {
        const s = new THREE.Group();
        addM(s, new THREE.BoxGeometry(0.28, 0.12, 0.68), MAT.white, 0, -0.14, 0);
        addM(s, new THREE.BoxGeometry(0.26, 0.22, 0.6), MAT.shoeRed, 0, 0.02, -0.02);
        addM(s, new THREE.BoxGeometry(0.24, 0.2, 0.26), MAT.shoeRed, 0, 0.18, -0.18);
        addM(s, new THREE.BoxGeometry(0.28, 0.06, 0.24), MAT.white, 0, 0.06, 0.12);
        const w1 = addM(s, new THREE.BoxGeometry(0.04, 0.14, 0.34), MAT.wingGold, 0.15, 0.18, -0.28, 0.35, 0.25, 0);
        const w2 = addM(s, new THREE.BoxGeometry(0.04, 0.1, 0.26), MAT.wingGold, -0.15, 0.18, -0.28, 0.35, -0.25, 0);
        w1.castShadow = w2.castShadow = false;
        s.position.set(xOff, 0.05, zOff); s.rotation.y = rotY;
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
    const flameOut = new THREE.Mesh(new THREE.ConeGeometry(0.24, 1.25, 10).rotateX(-Math.PI / 2).translate(0, 0, -0.62), MAT.flameOut);
    flameOut.position.z = -0.46;
    const flameIn = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.72, 8).rotateX(-Math.PI / 2).translate(0, 0, -0.36), MAT.flameIn);
    flameIn.position.z = -0.46;
    body.add(flameOut, flameIn);
    body.scale.setScalar(1.45);
    g.add(body);
    const floorGlow = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 2.6).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({
      map: glowDiscTex, color: hdrCol(0xff6a14, 1.4), transparent: true, opacity: 0.55, depthWrite: false, toneMapped: false,
    }));
    floorGlow.position.y = -0.92;
    g.add(floorGlow);
    g.userData = { body, flameOut, flameIn, floorGlow };
    return g;
  }

  // ---------------- fighters ----------------
  const contactShadowGeo = new THREE.PlaneGeometry(2.3, 2.3).rotateX(-Math.PI / 2);
  const contactShadowMat = new THREE.MeshBasicMaterial({ map: contactShadowTex, transparent: true, depthWrite: false });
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
    const cShadow = new THREE.Mesh(contactShadowGeo, contactShadowMat);
    cShadow.position.y = 0.05;
    root.add(cShadow);
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.98, 1.24, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: p.color, transparent: true, opacity: 0.92 }));
    ring.position.y = 0.07;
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
    const aura = new THREE.Mesh(new THREE.RingGeometry(1.35, 1.75, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: hdrCol(0xe9ff3d, 1.45), transparent: true, opacity: 0.85, depthWrite: false, toneMapped: false }));
    aura.position.y = 0.08;
    root.add(aura);
    const shieldBubble = new THREE.Group();
    const shieldShell = new THREE.Mesh(new THREE.IcosahedronGeometry(1.42, 1), new THREE.MeshBasicMaterial({
      color: 0x169eff, transparent: true, opacity: 0.24, depthWrite: false, side: THREE.DoubleSide,
    }));
    const shieldWire = new THREE.Mesh(new THREE.IcosahedronGeometry(1.45, 1), new THREE.MeshBasicMaterial({
      color: hdrCol(0x36dcff, 1.35), transparent: true, opacity: 0.68, wireframe: true, depthWrite: false, toneMapped: false,
    }));
    shieldBubble.add(shieldShell, shieldWire);
    shieldBubble.position.y = 1.1;
    shieldBubble.visible = false;
    root.add(shieldBubble);
    const speedRing = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 3.2).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({
      map: rarityRingTex, color: hdrCol(0xff4526, 1.35), transparent: true, opacity: 0.9, depthWrite: false, toneMapped: false,
    }));
    speedRing.position.y = 0.09;
    speedRing.visible = false;
    root.add(speedRing);
    f = {
      root, body, model, ghost, cShadow, ring, hand, held: null, prop: null, bob: 0, squash: 0,
      recoil: 0, swingT: 0, shieldFlash: 0, crown: myCrown, aura, shieldBubble, shieldShell, shieldWire, speedRing, char: p.char,
    };
    fighters.set(p.id, f);
    return f;
  }

  // ---------------- chests ----------------
  const chestMeshes = [];
  function chestMesh(gold) {
    const g = new THREE.Group();
    const wood = new THREE.MeshStandardMaterial({ color: gold ? 0xe0a21a : 0x9a5b2a, roughness: 0.55, metalness: gold ? 0.52 : 0.05 });
    const trim = new THREE.MeshStandardMaterial({ color: gold ? 0xfff1a0 : 0xffc928, roughness: 0.28, metalness: 0.82, emissive: gold ? 0x7a5200 : 0x2a1c00 });
    const base = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.8, 0.9), wood); base.position.y = 0.4; base.castShadow = base.receiveShadow = true;
    const band = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.14, 0.95), trim); band.position.y = 0.7;
    const lidPivot = new THREE.Group(); lidPivot.position.set(0, 0.8, -0.45);
    const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 1.4, 16, 1, false, 0, Math.PI).rotateZ(Math.PI / 2), wood);
    lid.position.set(0, 0, 0.45); lid.castShadow = true;
    const lock = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.3, 0.1), trim); lock.position.set(0, 0.62, 0.48);
    lidPivot.add(lid);
    g.add(base, band, lidPivot, lock);
    addOutline(base, 0.06);
    const glow = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.95, 5.6, 18, 1, true), new THREE.MeshBasicMaterial({
      map: beamTex, color: hdrCol(gold ? 0xffd21f : 0xfff1c0, gold ? 1.35 : 1.0), transparent: true, opacity: gold ? 0.34 : 0.2, depthWrite: false, side: THREE.DoubleSide, toneMapped: false,
    }));
    glow.position.y = 2.8;
    g.add(glow);
    const prog = new THREE.Mesh(new THREE.RingGeometry(1.3, 1.58, 40, 1, 0, Math.PI * 2).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: hdrCol(0xe9ff3d, 1.3), transparent: true, opacity: 0.95, toneMapped: false }));
    prog.position.y = 0.1;
    g.add(prog);
    g.scale.setScalar(1.3);
    scene.add(g);
    return { g, lidPivot, glow, prog };
  }

  // ---------------- loot on the ground (3D stylized pickups + HDR rarity pedestals) ----------------
  const beamGeo = new THREE.CylinderGeometry(0.24, 0.52, 1, 14, 1, true).translate(0, 0.5, 0);
  const lootPlaneGeo = new THREE.PlaneGeometry(2.1, 2.1).rotateX(-Math.PI / 2);
  const lootShadowGeo = new THREE.CircleGeometry(0.55, 16).rotateX(-Math.PI / 2);
  const lootShadowMat = new THREE.MeshBasicMaterial({ color: 0x121018, transparent: true, opacity: 0.3, depthWrite: false });
  const RARITY_BEAM_H = [2.4, 4.0, 5.5, 7.4];
  const RARITY_BEAM_OP = [0.22, 0.32, 0.42, 0.56];
  const lootMeshes = new Map();
  function lootMesh(it) {
    let m = lootMeshes.get(it.id);
    if (m) return m;
    const g = new THREE.Group();
    const rIdx = Math.max(0, Math.min(3, it.rarity));
    const col = new THREE.Color(RARITY_COLOR[rIdx]);
    const bloomMult = rIdx >= 3 ? 1.45 : rIdx === 2 ? 1.2 : 1.0;
    const beamMat = new THREE.MeshBasicMaterial({
      map: beamTex, color: col.clone().multiplyScalar(bloomMult), transparent: true, opacity: RARITY_BEAM_OP[rIdx],
      depthWrite: false, side: THREE.DoubleSide, toneMapped: false,
    });
    const beam = new THREE.Mesh(beamGeo, beamMat);
    beam.scale.set(rIdx >= 3 ? 1.35 : rIdx === 2 ? 1.1 : 0.9, RARITY_BEAM_H[rIdx], rIdx >= 3 ? 1.35 : rIdx === 2 ? 1.1 : 0.9);
    const glow = new THREE.Mesh(lootPlaneGeo, new THREE.MeshBasicMaterial({
      map: glowDiscTex, color: col, transparent: true, opacity: 0.52 + rIdx * 0.1, depthWrite: false,
    }));
    glow.position.y = 0.05;
    const ringMat = new THREE.MeshBasicMaterial({
      map: rarityRingTex, color: col.clone().multiplyScalar(bloomMult), transparent: true, opacity: 0.92, depthWrite: false, toneMapped: false,
    });
    const ring = new THREE.Mesh(lootPlaneGeo, ringMat);
    ring.position.y = 0.07;
    ring.scale.setScalar(rIdx >= 3 ? 1.18 : 0.95);
    let ring2 = null;
    if (rIdx >= 3) {
      ring2 = new THREE.Mesh(lootPlaneGeo, new THREE.MeshBasicMaterial({
        map: rarityRingTex, color: hdrCol(0xffd21f, 1.5), transparent: true, opacity: 0.88, depthWrite: false, toneMapped: false,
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
    m = { g, pivot, model, beam, ring, ring2, glow, shadow, col, rIdx, baseScale, bloomMult };
    lootMeshes.set(it.id, m);
    return m;
  }

  // ---------------- shots, bombs ----------------
  const shotGeo = new THREE.SphereGeometry(0.17, 8, 6);
  const shotMat = {
    tirador: new THREE.MeshBasicMaterial({ color: 0x8a6a4a }),
    ripple: new THREE.MeshBasicMaterial({ color: hdrCol(0xfff3a0, 1.5), toneMapped: false }),
    boga: new THREE.MeshBasicMaterial({ color: hdrCol(0xffd08a, 1.45), toneMapped: false }),
    paltik: new THREE.MeshBasicMaterial({ color: hdrCol(0xd89eff, 1.8), toneMapped: false }),
    spike: new THREE.MeshBasicMaterial({ color: 0x8a4b1f }),
  };
  const shotMeshes = new Map();
  const bombMeshes = new Map();
  const ghostBombGeo = new THREE.SphereGeometry(0.45, 16, 12);
  const ghostBombMat = new THREE.MeshBasicMaterial({ color: hdrCol(0xc780ff, 1.45), transparent: true, opacity: 0.88, toneMapped: false });
  const warnFillMat = new THREE.MeshBasicMaterial({ color: 0xff3b3b, transparent: true, opacity: 0.28, depthWrite: false });
  const warnEdgeMat = new THREE.MeshBasicMaterial({ color: hdrCol(0xff4b5c, 1.35), transparent: true, opacity: 0.9, depthWrite: false, toneMapped: false });
  const ghostWarnFillMat = new THREE.MeshBasicMaterial({ color: 0xb06bff, transparent: true, opacity: 0.24, depthWrite: false });
  const ghostWarnEdgeMat = new THREE.MeshBasicMaterial({ color: hdrCol(0xd9a6ff, 1.35), transparent: true, opacity: 0.88, depthWrite: false, toneMapped: false });

  // ---------------- Lucero GPU crystal storm curtain (blooms cleanly!) ----------------
  const stormCurtainU = { uT: WORLD_U.uT, uR: { value: 44 } };
  const stormWall = new THREE.Mesh(
    new THREE.CylinderGeometry(1, 1, 16, 96, 1, true).translate(0, 8, 0),
    new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, toneMapped: false,
      uniforms: stormCurtainU,
      vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
      fragmentShader: `
        uniform float uT, uR;
        varying vec2 vUv;
        void main() {
          float n = max(8.0, floor(uR * 2.1));
          vec2 q = vec2(vUv.x * n + vUv.y * 1.1, vUv.x * n - vUv.y * 1.1);
          q += uT * vec2(0.06, -0.09);
          float edge = smoothstep(0.88, 1.0, max(abs(fract(q.x) * 2.0 - 1.0), abs(fract(q.y) * 2.0 - 1.0)));
          float fade = pow(max(0.0, 1.0 - vUv.y), 1.55);
          vec3 col = mix(vec3(0.75, 0.22, 1.35), vec3(1.55, 0.42, 1.05), edge);
          gl_FragColor = vec4(col * (0.22 + 0.65 * edge) * fade, 1.0);
        }`,
    }),
  );
  stormWall.renderOrder = 5;
  stormWall.frustumCulled = false;
  scene.add(stormWall);

  // ---------------- particles, flashes, shockwaves, scorches ----------------
  const PN = 2200;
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
      void main(){ vC = color; vA = alpha; vec4 mv = modelViewMatrix * vec4(position,1.); gl_PointSize = min(size * scale / -mv.z, 68.0); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `varying vec3 vC; varying float vA; void main(){ vec2 d = gl_PointCoord - .5; float r = length(d); if (r > .5) discard; gl_FragColor = vec4(vC, vA * smoothstep(.5,.1,r)); }`,
  });
  const points = new THREE.Points(pGeo, pMat);
  points.frustumCulled = false;
  scene.add(points);
  let pNext = 0;
  const tc = new THREE.Color();
  function emit(x, y, z, vx, vy, vz, color, size, life, grav = 0, hdr = 1.0) {
    const i = pNext; pNext = (pNext + 1) % PN;
    pPos.set([x, y, z], i * 3); pVel.set([vx, vy, vz], i * 3);
    tc.setHex(color);
    pCol.set([tc.r * hdr, tc.g * hdr, tc.b * hdr], i * 3);
    pSize[i] = size; pLife[i] = pMax[i] = life; pGrav[i] = grav; pA[i] = 1;
  }
  function burst(x, y, z, n, colors, speed, size, life, grav = -12, hdr = 1.0) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.28, u = Math.random() * 2 - 1, s = speed * (0.35 + Math.random() * 0.65), r = Math.sqrt(1 - u * u);
      emit(x, y, z, Math.cos(a) * r * s, Math.abs(u) * s + speed * 0.25, Math.sin(a) * r * s, colors[i % colors.length], size, life * (0.6 + Math.random() * 0.4), grav, hdr);
    }
  }
  const flashes = [];
  const flashSphereGeo = new THREE.SphereGeometry(1, 20, 14);
  function flash(x, z, r, color, dur = 0.38, hdr = 1.75) {
    const m = new THREE.Mesh(flashSphereGeo, new THREE.MeshBasicMaterial({ color: hdrCol(color, hdr), transparent: true, opacity: 0.9, depthWrite: false, toneMapped: false }));
    m.position.set(x, 0.85, z);
    scene.add(m);
    addGlow(x, z, color, Math.max(5.5, r * 2.2), dur * 1.4, 1.5);
    flashes.push({ m, t: 0, r, dur });
  }
  const rings = [];
  const ringPlaneGeo = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
  function ringFx(x, z, maxR, color, dur = 0.48, yOff = 0.14, hdr = 1.55) {
    const m = new THREE.Mesh(ringPlaneGeo, new THREE.MeshBasicMaterial({
      map: shockRingTex, color: hdrCol(color, hdr), transparent: true, opacity: 0.95, depthWrite: false, toneMapped: false,
    }));
    m.position.set(x, heightAt(x, z) + yOff, z);
    m.scale.setScalar(0.25);
    scene.add(m);
    addGlow(x, z, color, Math.min(11, 2.5 + maxR * 1.4), dur * 1.25, 1.0);
    rings.push({ m, t: 0, dur, maxR });
  }
  const scorches = [];
  function scorch(x, z, r) {
    if (scorches.length >= 12) { const old = scorches.shift(); scene.remove(old.m); old.m.material.dispose(); }
    const m = new THREE.Mesh(ringPlaneGeo, new THREE.MeshBasicMaterial({ map: scorchTex, transparent: true, opacity: 0.86, depthWrite: false }));
    m.position.set(x, heightAt(x, z) + 0.06, z);
    m.rotation.y = Math.random() * Math.PI * 2;
    m.scale.setScalar(r);
    scene.add(m);
    scorches.push({ m, t: 0, hold: 4.5, fade: 3.0 });
  }

  // ---------------- crowns, ult orbs, King Yhon ----------------
  const gold = new THREE.MeshStandardMaterial({ color: 0xffc928, metalness: 0.85, roughness: 0.25, emissive: 0x5a3c00, emissiveIntensity: 0.55, side: THREE.DoubleSide });
  const gem = new THREE.MeshStandardMaterial({ color: 0xe8312b, roughness: 0.2, emissive: 0x700000 });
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
  const orbMat = new THREE.MeshBasicMaterial({ color: hdrCol(0x7af0ff, 1.48), toneMapped: false });
  const orbGeo = new THREE.IcosahedronGeometry(0.42, 0);
  const orbBeamMat = new THREE.MeshBasicMaterial({ map: beamTex, color: hdrCol(0x3fc4ff, 1.3), transparent: true, opacity: 0.36, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
  const orbMeshes = new Map();
  let king = null;
  function kingMesh() {
    if (king) return king;
    const root = new THREE.Group(), body = new THREE.Group();
    root.add(body);
    const m = models.yhon ? models.yhon.clone() : new THREE.Mesh(new THREE.SphereGeometry(1.6), new THREE.MeshStandardMaterial({ color: 0xff9fb5 }));
    m.scale.setScalar(models.yhon ? 0.031 * 2.4 : 1);
    body.add(m);
    const c = crown(2.1); c.position.y = 4.6; body.add(c);
    const cape = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 2.0, 2.6, 16, 1, true, Math.PI * 0.6, Math.PI * 0.8), new THREE.MeshStandardMaterial({ color: 0xb3001b, side: THREE.DoubleSide, roughness: 0.55 }));
    cape.position.y = 1.7; cape.rotation.y = Math.PI; body.add(cape);
    const warn = new THREE.Mesh(new THREE.CircleGeometry(1, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xff3b3b, transparent: true, opacity: 0.38, depthWrite: false }));
    warn.position.y = 0.12; root.add(warn);
    const shadow = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 4.2).rotateX(-Math.PI / 2), contactShadowMat);
    shadow.position.y = 0.08; root.add(shadow);
    body.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    scene.add(root);
    king = { root, body, warn, shadow };
    return king;
  }

  // ---------------- camera + texel-snapped shadow tracking ----------------
  const cam = new THREE.PerspectiveCamera(40, 1, 0.5, 900);
  const camT = new THREE.Vector3(0, 0, 0);
  const sunRight = new THREE.Vector3(), sunUp = new THREE.Vector3(), sunTargetSnap = new THREE.Vector3();
  let camDist = 60, shake = 0, bloomPulse = 0, stormGloom = 0;
  const TILT = 0.95;
  function frame(st, dt, focus) {
    const pts = focus || st.players.filter((p) => p.alive);
    if (!focus && st.king && st.king.alive) pts.push(st.king);
    const use = pts.length ? pts : st.players;
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (const p of use) { x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); z0 = Math.min(z0, p.z); z1 = Math.max(z1, p.z); }
    if (!use.length) { x0 = x1 = z0 = z1 = 0; }
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    const aspect = canvas.clientWidth / Math.max(1, canvas.clientHeight);
    const span = Math.max((x1 - x0) / aspect * 1.05, (z1 - z0) * 1.15);
    const want = Math.max(22, Math.min(78, span * 1.3 + 16));
    camDist += (want - camDist) * Math.min(1, dt * 2.2);
    camT.x += (cx - camT.x) * Math.min(1, dt * 3);
    camT.z += (cz + 1.5 - camT.z) * Math.min(1, dt * 3);
    const sx = (Math.random() - 0.5) * shake, sz = (Math.random() - 0.5) * shake;
    shake = Math.max(0, shake - dt * 3.2);
    cam.position.set(camT.x + sx, Math.sin(TILT) * camDist, camT.z + Math.cos(TILT) * camDist + sz);
    cam.lookAt(camT.x + sx * 0.5, 0, camT.z + sz * 0.5);

    // Lucero texel-snapped shadow camera so shadow edges NEVER crawl as the camera pans!
    const tx = (SBOX * 2) / sun.shadow.mapSize.x;
    sunRight.set(0, 1, 0).cross(sunDir).normalize();
    sunUp.copy(sunDir).cross(sunRight);
    sunTargetSnap.set(camT.x, 0, camT.z);
    const pa = sunTargetSnap.dot(sunRight), pb = sunTargetSnap.dot(sunUp);
    sunTargetSnap.addScaledVector(sunRight, Math.round(pa / tx) * tx - pa).addScaledVector(sunUp, Math.round(pb / tx) * tx - pb);
    sun.target.position.copy(sunTargetSnap);
    sun.position.copy(sunTargetSnap).addScaledVector(sunDir, 68);
  }

  // ---------------- per-frame sync ----------------
  let time = 0;
  function update(st, dt) {
    time += dt;
    WORLD_U.uT.value = time;
    bloomPulse = Math.max(0, bloomPulse - dt * 2.2);

    // Smooth atmospheric gloom shift when Storm closes in (keeping playfield crisp & bright)
    const s = st.storm;
    const wantGloom = s && s.closing ? Math.min(1, 0.35 + (1 - Math.min(1, s.r / R)) * 0.65) : 0;
    stormGloom += (wantGloom - stormGloom) * Math.min(1, dt * 1.4);
    SKY_U.uGloom.value = stormGloom;
    curFog.copy(DAY_FOG).lerp(STORM_FOG, stormGloom * 0.55);
    scene.fog.color.copy(curFog);

    // Fighters + grass-parting uniform sync
    const seen = new Set(), nearIds = new Set();
    for (let i = 0; i < 4; i++) WORLD_U.uPlayers.value[i].set(999, 999, 0);
    st.players.forEach((p, idx) => {
      seen.add(p.id);
      if (p.nearId) nearIds.add(p.nearId);
      if (idx < 4 && p.alive && !p.ghost && !p.leap) WORLD_U.uPlayers.value[idx].set(p.x, p.z, 1);
      const f = fighter(p);
      const ghost = p.ghost;
      f.model.visible = !ghost;
      f.ghost.visible = ghost;
      f.cShadow.visible = !ghost;
      f.ring.visible = !ghost;
      f.hand.visible = !ghost;
      const gh = heightAt(p.x, p.z);
      f.root.position.set(p.x, ghost ? gh + 1.6 + Math.sin(time * 3 + p.slot) * 0.3 : gh + (p.y || 0), p.z);
      f.cShadow.position.y = 0.05 - (p.y || 0);
      f.cShadow.scale.setScalar(Math.max(0.45, 1 - (p.y || 0) * 0.12));
      f.crown.visible = !!p.crown && !ghost;
      const ready = p.alive && p.ult >= 100;
      f.aura.visible = ready;
      if (ready) {
        f.aura.rotation.y = time * 2;
        f.aura.material.opacity = 0.48 + Math.sin(time * 8) * 0.3;
        if (Math.random() < 0.25) emit(p.x + (Math.random() - 0.5) * 2, gh + 0.3, p.z + (Math.random() - 0.5) * 2, 0, 2.5, 0, 0xe9ff3d, 0.32, 0.6, 0, 1.5);
      }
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
        const blink = p.fast < 2.2 ? (0.35 + Math.abs(Math.sin(time * 18)) * 0.65) : 0.88;
        f.speedRing.rotation.z = -time * 5.5;
        f.speedRing.material.opacity = blink;
        f.speedRing.scale.setScalar(1 + Math.sin(time * 12) * 0.07);
        if (p.moving && Math.random() < 0.85) {
          const bx = -Math.sin(p.face), bz = -Math.cos(p.face);
          const side = (Math.random() < 0.5 ? -1 : 1) * 0.4;
          const sx = p.x + bx * 0.45 + bz * side, sz = p.z + bz * 0.45 - bx * side;
          emit(sx, gh + 0.25 + Math.random() * 0.35, sz, bx * 3.5, 0.7 + Math.random() * 0.8, bz * 3.5, Math.random() < 0.55 ? 0xe9ff3d : 0xff4526, 0.48, 0.36, 0, 1.4);
        }
      }
      if (p.alive && !ghost && p.regenT > 0 && Math.random() < 0.55) {
        const a = Math.random() * 6.28, rr = 0.5 + Math.random() * 0.7;
        emit(p.x + Math.cos(a) * rr, gh + 0.4 + Math.random() * 0.6, p.z + Math.sin(a) * rr, 0, 2.2 + Math.random(), 0, Math.random() < 0.65 ? 0x5fe0a8 : 0xfff8d6, 0.4, 0.55, 0, 1.35);
      }
      if (p.leap) emit(p.x, gh + (p.y || 0) + 0.5, p.z, 0, 0, 0, 0xffffff, 0.6, 0.3, 0, 1.3);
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
      if (p.inStorm && p.alive && Math.random() < 0.4) emit(p.x + (Math.random() - 0.5), gh + 1 + Math.random(), p.z + (Math.random() - 0.5), 0, 1.5, 0, 0xd478ff, 0.35, 0.5, 0, 1.5);
    });
    for (const [id, f] of fighters) if (!seen.has(id)) { scene.remove(f.root); fighters.delete(id); }

    // Chests
    while (chestMeshes.length < st.chests.length) chestMeshes.push(chestMesh(st.chests[chestMeshes.length].gold));
    st.chests.forEach((c, i) => {
      const m = chestMeshes[i];
      m.g.position.set(c.x, heightAt(c.x, c.z), c.z);
      const target = c.open ? -1.9 : c.prog > 0 ? -Math.sin(time * 40) * 0.08 * Math.min(1, c.prog * 3) : 0;
      m.lidPivot.rotation.x += (target - m.lidPivot.rotation.x) * Math.min(1, dt * 12);
      m.glow.visible = !c.open;
      m.glow.material.opacity = (c.gold ? 0.28 : 0.16) + Math.sin(time * 3 + i) * 0.06;
      m.prog.visible = !c.open && c.prog > 0;
      if (m.prog.visible) { m.prog.geometry.dispose(); m.prog.geometry = new THREE.RingGeometry(1.3, 1.58, 40, 1, Math.PI / 2, (c.prog / 0.7) * Math.PI * 2).rotateX(-Math.PI / 2); }
    });

    // Loot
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
      m.pivot.scale.setScalar(near ? 1.24 + Math.sin(time * 10) * 0.06 : 1);
      m.shadow.scale.setScalar(Math.max(0.35, 1 - arcY * 0.12));
      m.ring.rotation.z = time * (near ? 2.4 : 0.9) + it.id;
      m.ring.scale.setScalar((m.rIdx >= 3 ? 1.18 : 0.95) * (near ? 1.28 : 1 + Math.sin(time * 3 + it.id) * 0.06));
      m.ring.material.color.copy(near ? tc.setHex(0xe9ff3d).multiplyScalar(1.45) : m.col.clone().multiplyScalar(m.bloomMult));
      m.ring.material.opacity = near ? 1 : 0.78 + Math.sin(time * 3.5 + it.id) * 0.14;
      if (m.ring2) { m.ring2.rotation.z = -time * 1.4; m.ring2.material.opacity = 0.62 + Math.sin(time * 5) * 0.25; }
      m.beam.material.opacity = RARITY_BEAM_OP[m.rIdx] * (near ? 1.45 : 0.85 + Math.sin(time * 3 + it.id) * 0.18);
      if (m.model.userData.spark) {
        const sp = m.model.userData.spark;
        sp.rotation.set(time * 8, time * 10, 0);
        sp.scale.setScalar(0.8 + Math.sin(time * 24 + it.id) * 0.35);
      }
      if (m.rIdx >= 2 && Math.random() < (m.rIdx >= 3 ? 0.28 : 0.1)) {
        const a = Math.random() * 6.28, rr = 0.25 + Math.random() * 0.65;
        emit(it.x + Math.cos(a) * rr, gh + 0.3 + Math.random() * 0.9, it.z + Math.sin(a) * rr, 0, 1.8 + Math.random() * 1.2, 0, m.rIdx >= 3 ? (Math.random() < 0.5 ? 0xffd21f : 0xfff5b8) : 0xd29eff, 0.32, 0.65, 0, 1.5);
      }
    }

    // Ult orbs
    const liveOrbs = new Set((st.orbs || []).map((o) => o.id));
    for (const [id, m] of orbMeshes) if (!liveOrbs.has(id)) { scene.remove(m); orbMeshes.delete(id); }
    for (const o of st.orbs || []) {
      let m = orbMeshes.get(o.id);
      if (!m) {
        m = new THREE.Group();
        const g2 = new THREE.Mesh(orbGeo, orbMat); g2.castShadow = true;
        const beam = new THREE.Mesh(beamGeo, orbBeamMat); beam.scale.set(0.75, 4.2, 0.75);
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

    // Shots
    const liveShots = new Set(st.shots.map((s2) => s2.id));
    for (const [id, m] of shotMeshes) if (!liveShots.has(id)) {
      scene.remove(m);
      if (m.userData && m.userData.floorGlow) m.userData.floorGlow.material.dispose();
      shotMeshes.delete(id);
    }
    for (const s2 of st.shots) {
      let m = shotMeshes.get(s2.id);
      if (!m) {
        m = s2.w === "bazooka" ? makeRocketMesh() : new THREE.Mesh(shotGeo, shotMat[s2.w] || shotMat.ripple);
        scene.add(m);
        shotMeshes.set(s2.id, m);
      }
      const gh = heightAt(s2.x, s2.z);
      m.position.set(s2.x, gh + 1.05, s2.z);
      const yaw = Math.atan2(s2.vx, s2.vz);
      m.rotation.set(0, yaw, 0);
      if (s2.w === "bazooka") {
        m.userData.body.rotation.z = time * 11 + s2.id;
        const fl = 0.8 + Math.random() * 0.55;
        m.userData.flameOut.scale.set(0.85 + Math.random() * 0.3, 0.85 + Math.random() * 0.3, fl);
        m.userData.flameIn.scale.set(0.9 + Math.random() * 0.25, 0.9 + Math.random() * 0.25, fl);
        const bx = -Math.sin(yaw), bz = -Math.cos(yaw);
        const tx = s2.x + bx * 0.95, tz = s2.z + bz * 0.95;
        emit(tx, gh + 1.05, tz, bx * 4 + (Math.random() - 0.5) * 1.4, (Math.random() - 0.5) * 1.2, bz * 4 + (Math.random() - 0.5) * 1.4, Math.random() < 0.5 ? 0xffd21f : 0xff5500, 0.95, 0.26, 0, 1.8);
        emit(tx + bx * 0.25, gh + 1.02, tz + bz * 0.25, (Math.random() - 0.5) * 1.8, 1.3 + Math.random() * 1.2, (Math.random() - 0.5) * 1.8, Math.random() < 0.55 ? 0x5c5f69 : 0x9fa3ad, 1.15, 0.85, 0.8, 1.0);
      } else if (s2.w === "paltik") emit(s2.x, gh + 1.0, s2.z, 0, 0, 0, 0xd89eff, 0.38, 0.28, 0, 1.6);
    }

    // Bombs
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
        if (b.ghost) body = new THREE.Mesh(ghostBombGeo, ghostBombMat);
        else { body = itemModel3D("bomba"); body.scale.setScalar(1.08); spark = body.userData.spark; }
        const edge = new THREE.Mesh(new THREE.RingGeometry(Math.max(0.2, b.r - 0.16), b.r, 44).rotateX(-Math.PI / 2), (b.ghost ? ghostWarnEdgeMat : warnEdgeMat).clone());
        edge.position.y = 0.11;
        const fill = new THREE.Mesh(new THREE.CircleGeometry(b.r, 44).rotateX(-Math.PI / 2), (b.ghost ? ghostWarnFillMat : warnFillMat).clone());
        fill.position.y = 0.09; fill.scale.setScalar(0.15);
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
      if (air) { m.body.rotation.x += dt * 12; m.body.rotation.z += dt * 7; m.body.scale.setScalar(1.08); }
      else {
        m.body.rotation.x *= 0.85; m.body.rotation.z *= 0.85;
        const swell = 1.08 + prog * 0.28 + Math.sin(time * (14 + prog * 36)) * (0.06 + prog * 0.1);
        m.body.scale.setScalar(b.ghost ? 0.9 + prog * 0.25 : swell);
      }
      if (m.spark) { m.spark.rotation.set(time * 14, time * 18, 0); m.spark.scale.setScalar(0.9 + Math.random() * 0.7); }
      m.fill.scale.setScalar(air ? 0.12 : 0.15 + prog * 0.85);
      m.fill.material.opacity = air ? 0.14 : 0.18 + prog * 0.34;
      m.edge.material.opacity = 0.45 + (Math.sin(time * (b.fuse < 0.45 ? 42 : 16)) * 0.5 + 0.5) * 0.5;
      if (Math.random() < (b.fuse < 0.45 ? 0.9 : 0.55)) {
        emit(b.x, gh + by + 0.55, b.z, (Math.random() - 0.5) * 2.5, 2 + Math.random() * 1.5, (Math.random() - 0.5) * 2.5, b.ghost ? 0xd9a6ff : (Math.random() < 0.5 ? 0xffd21f : 0xff5a1f), 0.35, 0.3, 0, 1.6);
      }
    }

    // GPU Storm curtain + ground shader uniform
    if (s) {
      const showStorm = s.r < R + 6;
      stormWall.visible = showStorm;
      stormWall.scale.set(s.r, 1, s.r);
      stormWall.position.set(s.x, -1, s.z);
      stormCurtainU.uR.value = s.r;
      WORLD_U.uStorm.value.set(s.x, s.z, showStorm ? s.r : 99);
    }

    // Feed top 6 closest/brightest dynamic ground light pools into WORLD_U (Lucero brLightFrame!)
    for (let i = dynLights.length - 1; i >= 0; i--) {
      dynLights[i].t += dt;
      if (dynLights[i].t >= dynLights[i].life) dynLights.splice(i, 1);
    }
    const pool = [];
    for (const g of dynLights) pool.push([g.x, g.z, g.r, g.c, g.k * (1 - g.t / g.life)]);
    for (const l of lamps) pool.push([l.x, l.z, l.r, l.c, l.k * (0.92 + 0.08 * Math.sin(time * 2.4 + l.x))]);
    for (const s2 of st.shots) if (s2.w === "bazooka") pool.push([s2.x, s2.z, 7.5, [1.0, 0.48, 0.12], 1.35]);
    for (const it of st.loot) if (it.rarity >= 3) pool.push([it.x, it.z, 5.2, [1.0, 0.78, 0.18], 0.7 + 0.15 * Math.sin(time * 4 + it.id)]);
    pool.sort((a, b) => (b[4] * b[2] / (8 + Math.hypot(b[0] - camT.x, b[1] - camT.z))) - (a[4] * a[2] / (8 + Math.hypot(a[0] - camT.x, a[1] - camT.z))));
    for (let i = 0; i < 6; i++) {
      const q = pool[i], up = WORLD_U.uLPos.value[i], uc = WORLD_U.uLCol.value[i];
      if (!q) { up.set(0, 0, 1, 0); uc.set(0, 0, 0); continue; }
      up.set(q[0], q[1], 1 / (q[2] * q[2]), 1);
      uc.set(q[3][0] * q[4], q[3][1] * q[4], q[3][2] * q[4]);
    }

    // Particles + flashes + shockwave rings + scorches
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
      f.m.material.opacity = Math.max(0, 0.9 * (1 - k));
      if (k >= 1) { scene.remove(f.m); f.m.material.dispose(); f.done = true; }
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
        sc.m.material.opacity = Math.max(0, 0.86 * (1 - fk));
        if (fk >= 1) { scene.remove(sc.m); sc.m.material.dispose(); sc.done = true; }
      }
    }
    for (let i = scorches.length - 1; i >= 0; i--) if (scorches[i].done) scorches.splice(i, 1);
  }

  function fx(e, st) {
    const p = e.p && st.players.find((q) => q.id === e.p);
    const f = p && fighters.get(p.id);
    if (e.t === "orb") {
      burst(e.x, 1, e.z, 22, [0x7af0ff, 0xffffff, 0x2a8cff], 6.5, 0.42, 0.6, -10, 1.55);
      ringFx(e.x, e.z, 2.2, 0x7af0ff, 0.38);
    }
    if (e.t === "ult") {
      flash(e.x, e.z, 3.2, 0xe9ff3d, 0.42, 1.9);
      ringFx(e.x, e.z, 4.8, 0xe9ff3d, 0.5);
      bloomPulse = Math.min(1, bloomPulse + 0.65);
      if (e.char === "axolotl") for (let i = 0; i < 90; i++) { const a = e.face + (Math.random() - 0.5) * 1.5, sp = 10 + Math.random() * 10; emit(e.x, 0.6 + Math.random(), e.z, Math.sin(a) * sp, 1 + Math.random() * 3, Math.cos(a) * sp, Math.random() < 0.6 ? 0x3fc4ff : 0xffffff, 0.7, 0.7, -8, 1.4); }
      if (e.char === "capybara") for (let i = 0; i < 70; i++) { const a = Math.random() * 6.28, r = Math.random() * 6; emit(e.x + Math.cos(a) * r, 0.3, e.z + Math.sin(a) * r, 0, 2 + Math.random() * 2, 0, Math.random() < 0.5 ? 0xffffff : 0x5fe0a8, 0.8, 1.1, 0, 1.35); }
      if (e.char === "hedgehog") burst(e.x, 1, e.z, 30, [0x8a4b1f, 0xffd21f], 10, 0.4, 0.5, -10, 1.4);
      shake = Math.min(1.6, shake + 0.4);
    }
    if (e.t === "slam") {
      ringFx(e.x, e.z, 4.4, 0xffd21f, 0.48);
      burst(e.x, 0.5, e.z, 60, [0xff9fb5, 0xffffff, 0xffd21f], 12, 0.6, 0.8, -12, 1.45);
      shake = Math.min(2, shake + 1.2);
    }
    if (e.t === "king") flash(0, 0, 6, 0xffd21f, 0.5, 1.8);
    if (e.t === "kingland" || e.t === "kingslam") {
      ringFx(e.x, e.z, 4.2, 0xffb703, 0.52);
      burst(e.x, 0.4, e.z, 50, [0xc9a46a, 0xffffff, 0xff9fb5], 11, 0.8, 0.8, -12, 1.3);
      shake = Math.min(2.2, shake + 1.4);
    }
    if (e.t === "kingdown") {
      flash(e.x, e.z, 7, 0xffd21f, 0.6, 2.2);
      ringFx(e.x, e.z, 8.5, 0xe9ff3d, 0.75);
      bloomPulse = 1.0;
      for (let i = 0; i < 3; i++) burst(e.x, 2 + i, e.z, 60, [0xffd21f, 0xfff1a0, 0xffb703, 0xffffff], 14, 0.6, 1.4, -6, 1.65);
      shake = 2.2;
    }
    if (e.t === "boom") {
      if (e.w === "bazooka") {
        flash(e.x, e.z, e.r * 0.62, 0xffc83d, 0.22, 1.65);
        flash(e.x, e.z, e.r * 0.96, 0xff450a, 0.46, 1.45);
        ringFx(e.x, e.z, e.r, 0xffb703, 0.44, 0.16, 1.5);
        ringFx(e.x, e.z, e.r * 1.18, 0xe8312b, 0.64, 0.12, 1.35);
        scorch(e.x, e.z, e.r * 0.88);
        burst(e.x, 1.0, e.z, 62, [0xffe85c, 0xff8c1a, 0xff3b00, 0xe8312b], 15, 0.92, 0.82, -14, 1.55);
        burst(e.x, 1.1, e.z, 28, [0x383a42, 0x575a66, 0x808491], 7.5, 1.35, 1.15, 2.4, 1.0);
        burst(e.x, 0.6, e.z, 18, [0x8c5326, 0x4b5262, 0xc9a46a], 13, 0.45, 0.9, -22, 1.0);
        bloomPulse = Math.min(1, bloomPulse + 0.55);
        shake = Math.min(2.4, shake + 1.45);
      } else if (e.w === "multo") {
        flash(e.x, e.z, e.r * 0.85, 0xb06bff, 0.36, 1.8);
        ringFx(e.x, e.z, e.r, 0xc792ff, 0.46, 0.14, 1.65);
        burst(e.x, 0.9, e.z, 36, [0xeef2ff, 0xb06bff, 0x7af0ff], 10, 0.65, 0.78, -4, 1.55);
        shake = Math.min(1.4, shake + 0.65);
      } else {
        flash(e.x, e.z, e.r * 0.9, 0xff841c, 0.38, 1.9);
        ringFx(e.x, e.z, e.r, 0xff942e, 0.45, 0.14, 1.65);
        if (e.w === "bomba") scorch(e.x, e.z, e.r * 0.7);
        burst(e.x, 0.8, e.z, 48, [0xffd21f, 0xff7a1a, 0xe8312b, 0x555555], 12.5, 0.75, 0.82, -12, 1.6);
        burst(e.x, 1.0, e.z, 16, [0x55575f, 0x858891], 6, 1.0, 0.95, 2.0, 1.0);
        bloomPulse = Math.min(1, bloomPulse + 0.5);
        shake = Math.min(1.9, shake + 1.0);
      }
    }
    if (e.t === "hit") {
      if (e.shield && f) f.shieldFlash = 1;
      burst(e.x, 1.1, e.z, e.shield ? 12 : 8, e.shield ? [0x3fc4ff, 0xaef6ff, 0xffffff] : [0xff4b5c, 0xffffff], 6.5, 0.32, 0.35, -10, 1.45);
    }
    if (e.t === "shieldbreak") {
      flash(e.x, e.z, 2.2, 0x7af0ff, 0.28, 1.9);
      ringFx(e.x, e.z, 3.0, 0x3fc4ff, 0.42, 0.14, 1.7);
      burst(e.x, 1.1, e.z, 32, [0x3fc4ff, 0xaef6ff, 0xffffff], 10.5, 0.42, 0.65, -14, 1.7);
      shake = Math.min(1.5, shake + 0.35);
    }
    if (e.t === "spark") burst(e.x, 1, e.z, 5, [0xfff3a0, 0xffffff], 4, 0.25, 0.25, -8, 1.5);
    if (e.t === "kill") {
      ringFx(e.x, e.z, 3.2, 0xeef2ff, 0.5, 0.14, 1.6);
      burst(e.x, 1.2, e.z, 40, [0xffffff, 0xeef2ff, 0xb06bff], 9, 0.6, 0.9, -4, 1.5);
      shake = Math.min(1.6, shake + 0.5);
    }
    if (e.t === "chest") {
      const c = st.chests[e.i];
      ringFx(c.x, c.z, e.gold ? 4.2 : 2.8, e.gold ? 0xe9ff3d : 0xfff1a0, 0.5, 0.14, 1.65);
      burst(c.x, 1, c.z, e.gold ? 70 : 36, e.gold ? [0xffd21f, 0xe9ff3d, 0xffb703] : [0xffd21f, 0xffffff, 0x3fa9ff], 9, 0.45, 0.9, -12, 1.55);
    }
    if (e.t === "pickup" && p) {
      const rHex = RARITY_COLOR[Math.max(0, e.rarity)].replace("#", "0x") * 1;
      const px = e.x ?? p.x, pz = e.z ?? p.z;
      ringFx(px, pz, e.rarity >= 3 ? 3.2 : 2.1, rHex, 0.38, 0.14, e.rarity >= 3 ? 1.75 : 1.35);
      burst(px, 1.1, pz, e.rarity >= 3 ? 32 : 16, e.rarity >= 3 ? [rHex, 0xfff5b8, 0xffffff] : [rHex, 0xffffff], e.rarity >= 3 ? 8.5 : 5.5, 0.38, 0.55, -10, e.rarity >= 3 ? 1.7 : 1.3);
    }
    if (e.t === "use" && p) {
      if (e.item === "buko") {
        ringFx(p.x, p.z, 3.0, 0x5fe0a8, 0.5, 0.14, 1.55);
        burst(p.x, 1.0, p.z, 28, [0x5fe0a8, 0xa8ff9e, 0xfff8d6], 6.5, 0.48, 0.72, -3, 1.45);
      } else if (e.item === "kalasag") {
        flash(p.x, p.z, 2.2, 0x3fc4ff, 0.3, 1.85);
        ringFx(p.x, p.z, 3.1, 0x3fc4ff, 0.46, 0.14, 1.65);
        burst(p.x, 1.1, p.z, 30, [0x3fc4ff, 0xaef6ff, 0xffffff], 8, 0.45, 0.65, -2, 1.6);
        if (f) f.shieldFlash = 1;
      } else if (e.item === "shoes") {
        ringFx(p.x, p.z, 3.0, 0xff4526, 0.42, 0.14, 1.65);
        burst(p.x, 0.5, p.z, 28, [0xe9ff3d, 0xff4526, 0xffffff], 9.5, 0.45, 0.55, -5, 1.6);
      } else if (e.item === "bomba") {
        burst(p.x + Math.sin(p.face) * 0.8, 1.1, p.z + Math.cos(p.face) * 0.8, 10, [0xffd21f, 0xff6e1a], 4.5, 0.35, 0.3, -10, 1.6);
      }
    }
    if (e.t === "swing" && p) {
      if (f) f.swingT = 1;
      const a = p.face;
      for (let k = -4; k <= 4; k++) emit(p.x + Math.sin(a + k * 0.22) * 1.6, 1, p.z + Math.cos(a + k * 0.22) * 1.6, 0, 0.4, 0, 0xffffff, 0.38, 0.2, 0, 1.45);
    }
    if (e.t === "shoot" && p) {
      if (f) f.recoil = e.w === "bazooka" ? 1 : (e.w === "boga" || e.w === "paltik") ? 0.65 : 0.25;
      const fx_ = Math.sin(p.face), fz_ = Math.cos(p.face);
      if (e.w === "bazooka") {
        flash(p.x + fx_ * 1.1, p.z + fz_ * 1.1, 1.6, 0xffaa33, 0.16, 2.0);
        for (let i = 0; i < 14; i++) {
          const a = p.face + (Math.random() - 0.5) * 0.55, sp = 6 + Math.random() * 8;
          emit(p.x + fx_ * 1.0, 1.15, p.z + fz_ * 1.0, Math.sin(a) * sp, (Math.random() - 0.3) * 2.5, Math.cos(a) * sp, Math.random() < 0.5 ? 0xfff3a0 : 0xff6e1a, 0.55, 0.26, -4, 1.8);
        }
        for (let i = 0; i < 18; i++) {
          const a = p.face + Math.PI + (Math.random() - 0.5) * 0.65, sp = 5 + Math.random() * 8;
          emit(p.x - fx_ * 0.85, 1.1, p.z - fz_ * 0.85, Math.sin(a) * sp, 0.8 + Math.random() * 2.2, Math.cos(a) * sp, Math.random() < 0.6 ? 0xdadce0 : 0xff942e, 0.75, 0.55, 0.5, 1.25);
        }
        bloomPulse = Math.min(1, bloomPulse + 0.35);
        shake = Math.min(1.8, shake + 0.38);
      } else {
        emit(p.x + fx_ * 0.9, 1, p.z + fz_ * 0.9, 0, 0, 0, 0xfff3a0, 0.6, 0.06, 0, 1.65);
      }
    }
  }

  function project(x, y, z) {
    const v = new THREE.Vector3(x, y, z).project(cam);
    return [(v.x * 0.5 + 0.5) * canvas.clientWidth, (-v.y * 0.5 + 0.5) * canvas.clientHeight, v.z < 1];
  }

  function render() {
    const W = canvas.clientWidth, H = canvas.clientHeight, pr = renderer.getPixelRatio();
    const rw = Math.max(2, Math.floor(W * pr)), rh = Math.max(2, Math.floor(H * pr));
    if (canvas.width !== rw || canvas.height !== rh) renderer.setSize(W, H, false);
    post.setSize(rw, rh);
    cam.aspect = W / Math.max(1, H);
    cam.updateProjectionMatrix();
    pMat.uniforms.scale.value = H * pr * 0.9;
    post.render(scene, cam, { gloom: stormGloom, pulse: bloomPulse });
  }

  function reset() {
    for (const m of chestMeshes) scene.remove(m.g);
    chestMeshes.length = 0;
    for (const m of lootMeshes.values()) {
      scene.remove(m.g);
      m.beam.material.dispose(); m.glow.material.dispose(); m.ring.material.dispose();
      if (m.ring2) m.ring2.material.dispose();
    }
    lootMeshes.clear();
    for (const m of shotMeshes.values()) {
      scene.remove(m);
      if (m.userData && m.userData.floorGlow) m.userData.floorGlow.material.dispose();
    }
    shotMeshes.clear();
    for (const m of bombMeshes.values()) {
      scene.remove(m.g);
      m.edge.material.dispose(); m.fill.material.dispose();
    }
    bombMeshes.clear();
    for (const f of fighters.values()) scene.remove(f.root);
    fighters.clear();
    for (const f of flashes) { scene.remove(f.m); f.m.material.dispose(); }
    flashes.length = 0;
    for (const r of rings) { scene.remove(r.m); r.m.material.dispose(); }
    rings.length = 0;
    for (const sc of scorches) { scene.remove(sc.m); sc.m.material.dispose(); }
    scorches.length = 0;
    dynLights.length = 0;
    bloomPulse = 0; stormGloom = 0;
  }

  return { renderer, update, fx, frame, render, project, reset, cam };
}
