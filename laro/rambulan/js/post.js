// Lucero-inspired HDR post-processing: 4x MSAA scene target, dual-octave selective bloom,
// ACES Filmic tone mapping, warm-light / cool-shadow color grading, and dynamic storm vignette.
import * as THREE from "three";

const VERT = `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}`;

const EXTRACT_FRAG = `
uniform sampler2D tDiffuse;
uniform float uThreshold;
uniform float uKnee;
varying vec2 vUv;
void main() {
  vec3 c = texture2D(tDiffuse, vUv).rgb;
  float l = max(c.r, max(c.g, c.b));
  float soft = clamp(l - uThreshold + uKnee, 0.0, 2.0 * uKnee);
  soft = (soft * soft) / (4.0 * uKnee + 1e-5);
  float k = max(soft, l - uThreshold) / max(l, 1e-5);
  gl_FragColor = vec4(c * max(0.0, k), 1.0);
}`;

const BLUR_FRAG = `
uniform sampler2D tDiffuse;
uniform vec2 uStep;
varying vec2 vUv;
void main() {
  vec3 s = texture2D(tDiffuse, vUv).rgb * 0.227027;
  s += texture2D(tDiffuse, vUv + uStep * 1.384615).rgb * 0.316216;
  s += texture2D(tDiffuse, vUv - uStep * 1.384615).rgb * 0.316216;
  s += texture2D(tDiffuse, vUv + uStep * 3.230769).rgb * 0.070270;
  s += texture2D(tDiffuse, vUv - uStep * 3.230769).rgb * 0.070270;
  gl_FragColor = vec4(s, 1.0);
}`;

const COMP_FRAG = `
uniform sampler2D tScene;
uniform sampler2D tBloom1;
uniform sampler2D tBloom2;
uniform float uBloom;
uniform float uExposure;
uniform float uGrade;
uniform float uGloom;
uniform float uPulse;
varying vec2 vUv;

vec3 aces(vec3 x) {
  const float a = 2.51, b = 0.03, c = 2.43, d = 0.59, e = 0.14;
  return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
}

void main() {
  vec3 col = texture2D(tScene, vUv).rgb;
  vec3 b1 = texture2D(tBloom1, vUv).rgb;
  vec3 b2 = texture2D(tBloom2, vUv).rgb;
  col += (b1 * 0.55 + b2 * 0.85) * (uBloom + uPulse * 0.18);

  // ACES filmic tone map + linear-to-sRGB
  col = aces(col * uExposure);
  col = pow(col, vec3(1.0 / 2.2));

  // Lucero color grade: gentle S-curve + warm sunlit highs + cool shadows
  if (uGrade > 0.001) {
    float l = dot(col, vec3(0.3, 0.59, 0.11));
    col = mix(col, col * col * (3.0 - 2.0 * col), 0.25 * uGrade);
    col += uGrade * mix(vec3(-0.015, 0.0, 0.036), vec3(0.026, 0.013, -0.012), smoothstep(0.12, 0.72, l));
  }

  // Atmospheric gloom & cinematic framing vignette (deepens subtly during Storm)
  vec2 q = (vUv - 0.5) * vec2(1.0, 0.88);
  float edge = smoothstep(0.34, 0.80, length(q));
  float vigAmt = mix(0.22, 0.40, uGloom);
  col *= 1.0 - edge * vigAmt;
  col = mix(col, col * vec3(0.86, 0.78, 1.06) + vec3(0.04, 0.01, 0.08), edge * uGloom * 0.36);

  gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}`;

export function createPost(renderer) {
  const isWebGL2 = renderer.capabilities.isWebGL2;
  const rtOpts = (samples = 0) => ({
    type: THREE.HalfFloatType,
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    depthBuffer: samples > 0 || true,
    samples: isWebGL2 ? samples : 0,
  });
  const bloomOpts = {
    type: THREE.HalfFloatType,
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    depthBuffer: false,
    stencilBuffer: false,
  };

  let sceneRT = new THREE.WebGLRenderTarget(1, 1, rtOpts(4));
  let b1A = new THREE.WebGLRenderTarget(1, 1, bloomOpts);
  let b1B = new THREE.WebGLRenderTarget(1, 1, bloomOpts);
  let b2A = new THREE.WebGLRenderTarget(1, 1, bloomOpts);
  let b2B = new THREE.WebGLRenderTarget(1, 1, bloomOpts);

  const fsScene = new THREE.Scene();
  const fsCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), null);
  quad.frustumCulled = false;
  fsScene.add(quad);

  const extractMat = new THREE.ShaderMaterial({
    vertexShader: VERT,
    fragmentShader: EXTRACT_FRAG,
    depthTest: false, depthWrite: false,
    uniforms: {
      tDiffuse: { value: null },
      uThreshold: { value: 0.90 },
      uKnee: { value: 0.22 },
    },
  });
  const blurMat = new THREE.ShaderMaterial({
    vertexShader: VERT,
    fragmentShader: BLUR_FRAG,
    depthTest: false, depthWrite: false,
    uniforms: {
      tDiffuse: { value: null },
      uStep: { value: new THREE.Vector2(1 / 512, 0) },
    },
  });
  const compMat = new THREE.ShaderMaterial({
    vertexShader: VERT,
    fragmentShader: COMP_FRAG,
    depthTest: false, depthWrite: false,
    uniforms: {
      tScene: { value: null },
      tBloom1: { value: null },
      tBloom2: { value: null },
      uBloom: { value: 0.36 },
      uExposure: { value: 1.06 },
      uGrade: { value: 1.0 },
      uGloom: { value: 0.0 },
      uPulse: { value: 0.0 },
    },
  });

  let curW = 0, curH = 0;
  function setSize(w, h) {
    if (w === curW && h === curH) return;
    curW = Math.max(2, w); curH = Math.max(2, h);
    sceneRT.setSize(curW, curH);
    const w2 = Math.max(2, curW >> 1), h2 = Math.max(2, curH >> 1);
    const w4 = Math.max(2, curW >> 2), h4 = Math.max(2, curH >> 2);
    b1A.setSize(w2, h2); b1B.setSize(w2, h2);
    b2A.setSize(w4, h4); b2B.setSize(w4, h4);
  }

  function pass(mat, target) {
    quad.material = mat;
    renderer.setRenderTarget(target);
    renderer.render(fsScene, fsCam);
  }

  function render(scene, cam, opts = {}) {
    if (opts.gloom !== undefined) compMat.uniforms.uGloom.value = opts.gloom;
    if (opts.pulse !== undefined) compMat.uniforms.uPulse.value = opts.pulse;

    // 1. Render 3D scene into 4x MSAA HDR target (linear light, no tone-mapping yet)
    renderer.setRenderTarget(sceneRT);
    renderer.clear();
    renderer.render(scene, cam);

    // 2. Half-res bright pass + separable blur
    const w2 = b1A.width, h2 = b1A.height;
    extractMat.uniforms.tDiffuse.value = sceneRT.texture;
    pass(extractMat, b1A);
    blurMat.uniforms.tDiffuse.value = b1A.texture;
    blurMat.uniforms.uStep.value.set(1.3 / w2, 0);
    pass(blurMat, b1B);
    blurMat.uniforms.tDiffuse.value = b1B.texture;
    blurMat.uniforms.uStep.value.set(0, 1.3 / h2);
    pass(blurMat, b1A);

    // 3. Quarter-res wide glow halo
    const w4 = b2A.width, h4 = b2A.height;
    blurMat.uniforms.tDiffuse.value = b1A.texture;
    blurMat.uniforms.uStep.value.set(1.7 / w4, 0);
    pass(blurMat, b2B);
    blurMat.uniforms.tDiffuse.value = b2B.texture;
    blurMat.uniforms.uStep.value.set(0, 1.7 / h4);
    pass(blurMat, b2A);

    // 4. Composite + ACES + Lucero warm/cool grade + dynamic storm vignette to screen
    compMat.uniforms.tScene.value = sceneRT.texture;
    compMat.uniforms.tBloom1.value = b1A.texture;
    compMat.uniforms.tBloom2.value = b2A.texture;
    pass(compMat, null);
  }

  return { setSize, render, uniforms: compMat.uniforms };
}
