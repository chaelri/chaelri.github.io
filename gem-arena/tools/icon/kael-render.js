window.__kaelShot = (p) => {
  const sz = p.size || 768;
  const rt = new THREE.WebGLRenderTarget(sz, sz, { samples: 8, stencilBuffer: true });
  const sc = new THREE.Scene(), cam = new THREE.PerspectiveCamera(p.fov || 30, 1, .1, 50);
  sc.add(new THREE.AmbientLight(0xffffff, .8));
  const h = buildGemChibi({ palette: skinOf('sword'), joints: true });
  dressKnight(h);
  const { arms, elbows, neck, spine, hips, legs, knees } = h.parts;
  // the real sword, in his right hand
  const sw = new THREE.Group(); sw.position.set(0, -arms[1].userData.lowerLen - .02, 0); elbows[1].add(sw);
  const blade = sword.userData.r.clone(); blade.scale.setScalar(1.35 * (p.swordScale || 1)); sw.add(blade);
  sw.rotation.set(...(p.sw || [0, 0, 0]));
  h.g.children.forEach(o => { if (o.isMesh && Math.abs(o.rotation.x + Math.PI / 2) < 1e-3 && o.position.y < .01) o.visible = false });
  const set = (o, r) => r && o.rotation.set(r[0] || 0, r[1] || 0, r[2] || 0);
  set(arms[1], p.armR); set(elbows[1], p.elR); set(arms[0], p.armL); set(elbows[0], p.elL);
  set(neck, p.neck); set(spine, p.spine); set(hips, p.hips);
  if (p.legL) set(legs[0], p.legL); if (p.legR) set(legs[1], p.legR);
  if (p.kneeL && knees) set(knees[0], p.kneeL); if (p.kneeR && knees) set(knees[1], p.kneeR);
  const ms = []; h.g.traverse(o => { if (o.isMesh && o.material.isShaderMaterial) ms.push(o) }); ms.forEach(o => addHull(o, p.ink ?? .05, OL_BLACK));
  blade.traverse(o => { if (o.isMesh && o.material.isShaderMaterial) addHull(o, .04, OL_BLACK) });
  if (p.only === 'sword') { const keep = new Set(); blade.traverse(o => keep.add(o)); h.g.traverse(o => { if (o.isMesh && !keep.has(o)) o.visible = false }) }
  h.g.rotation.y = p.yaw ?? .45; sc.add(h.g); h.g.updateMatrixWorld(true);
  const wp = new THREE.Vector3(); neck.getWorldPosition(wp);
  const c = p.cam || [1.2, 1.2, 6.5], l = p.look || [0, 1.4, 0];
  cam.position.set(...c); cam.lookAt(...l);
  const bg = renderer.getClearColor(new THREE.Color()), ba = renderer.getClearAlpha();
  renderer.setClearColor(0x000000, 0);
  // two renders so the cape's onBeforeRender settles
  for (let i = 0; i < 3; i++) { renderer.setRenderTarget(rt); renderer.clear(); renderer.render(sc, cam) }
  const buf = new Uint8Array(sz * sz * 4); renderer.readRenderTargetPixels(rt, 0, 0, sz, sz, buf);
  renderer.setRenderTarget(null); renderer.setClearColor(bg, ba); rt.dispose(); sc.remove(h.g);
  const cv = document.createElement('canvas'); cv.width = cv.height = sz; const cx = cv.getContext('2d'), im = cx.createImageData(sz, sz);
  for (let y = 0; y < sz; y++) im.data.set(buf.subarray((sz - 1 - y) * sz * 4, (sz - y) * sz * 4), y * sz * 4);
  // un-premultiply is not needed: three writes straight alpha with clear 0
  cx.putImageData(im, 0, 0);
  return p.canvas ? cv : cv.toDataURL('image/png');
};
0
