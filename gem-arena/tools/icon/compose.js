/* Last Rank app icon: Kael rendered from the game engine, composed on a 2D canvas */
(() => {
const S = 1024; let MASK = false;
const fg = x => { if (MASK) { x.translate(S * .1, S * .1); x.scale(.8, .8) } };
const mk = (w = S, h = S) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c };
function bbox(cv, skip) {
  const w = cv.width, d = cv.getContext('2d').getImageData(0, 0, w, w).data, sd = skip && skip.getContext('2d').getImageData(0, 0, w, w).data;
  let x0 = w, y0 = w, x1 = 0, y1 = 0;
  for (let y = 0; y < w; y++) for (let x = 0; x < w; x++) { const i = (y * w + x) * 4 + 3; if (d[i] > 20 && !(sd && sd[i] > 20)) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y } }
  return { x0, y0, x1, y1, w: x1 - x0, h: y1 - y0 };
}
const tint = (img, col) => { const c = mk(img.width, img.height), x = c.getContext('2d'); x.drawImage(img, 0, 0); x.globalCompositeOperation = 'source-in'; x.fillStyle = col; x.fillRect(0, 0, c.width, c.height); return c };
function rays(x, cx, cy, n, col, rot = 0, spread = .5) {
  x.save(); x.fillStyle = col; for (let i = 0; i < n; i++) { const a = rot + i * Math.PI * 2 / n, b = a + Math.PI * 2 / n * spread;
    x.beginPath(); x.moveTo(cx, cy); x.lineTo(cx + Math.cos(a) * 2000, cy + Math.sin(a) * 2000); x.lineTo(cx + Math.cos(b) * 2000, cy + Math.sin(b) * 2000); x.closePath(); x.fill() } x.restore();
}
function star(x, cx, cy, r, col) { x.save(); x.fillStyle = col; x.beginPath(); for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4 - Math.PI / 2, rr = i % 2 ? r * .22 : r; x.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr) } x.closePath(); x.fill(); x.restore() }
function badge(x, cx, cy, s, rot, txt = '999') {
  x.save(); x.translate(cx, cy); x.rotate(rot); x.scale(s, s);
  // gem-cut shield: ink edge, gold facets, ink numerals
  const pts = [[-120, -70], [120, -70], [150, -20], [0, 105], [-150, -20]];
  const path = () => { x.beginPath(); pts.forEach(([a, b], i) => i ? x.lineTo(a, b) : x.moveTo(a, b)); x.closePath() };
  x.lineJoin = 'round'; path(); x.lineWidth = 34; x.strokeStyle = '#1c1315'; x.stroke();
  path(); const g = x.createLinearGradient(0, -70, 0, 105); g.addColorStop(0, '#ffe08a'); g.addColorStop(.55, '#f5b93a'); g.addColorStop(1, '#c27a12'); x.fillStyle = g; x.fill();
  x.fillStyle = 'rgba(255,255,255,.35)'; x.beginPath(); x.moveTo(-120, -70); x.lineTo(120, -70); x.lineTo(100, -40); x.lineTo(-100, -40); x.closePath(); x.fill();
  x.fillStyle = 'rgba(120,60,0,.25)'; x.beginPath(); x.moveTo(0, 105); x.lineTo(150, -20); x.lineTo(60, -10); x.closePath(); x.fill();
  x.font = '700 118px Fredoka'; x.textAlign = 'center'; x.textBaseline = 'alphabetic';
  x.lineWidth = 14; x.strokeStyle = '#fff4d6'; x.strokeText(txt, 0, 34); x.fillStyle = '#1c1315'; x.fillText(txt, 0, 34);
  x.restore();
}
/* place the kael layer so his body (not the sword) lands at a target box */
function place(x, layer, bb, cx, bottom, height, filter) {
  const k = height / bb.h, dx = cx - (bb.x0 + bb.w / 2) * k, dy = bottom - bb.y1 * k;
  x.save(); if (filter) x.filter = filter; x.drawImage(layer, dx, dy, layer.width * k, layer.height * k); x.restore();
}
function glowSword(x, sw, bb, cx, bottom, height, col, blur, passes = 2) {
  const t = tint(sw, col); x.save(); x.globalCompositeOperation = 'lighter'; x.filter = `blur(${blur}px)`;
  for (let i = 0; i < passes; i++) place(x, t, bb, cx, bottom, height); x.restore();
}

const OPTS = {
  /* A: sunburst. hot pink field, gold rays from behind his head, gold 999 shield */
  A(x, L) {
    const g = x.createRadialGradient(560, 380, 40, 512, 512, 760); g.addColorStop(0, '#ff8fb0'); g.addColorStop(.45, '#e8336f'); g.addColorStop(1, '#5e0f33'); x.fillStyle = g; x.fillRect(0, 0, S, S);
    rays(x, 512, 380, 18, 'rgba(255,214,120,.22)', .08, .45);
    const v = x.createRadialGradient(512, 400, 300, 512, 512, 760); v.addColorStop(0, 'rgba(60,8,30,0)'); v.addColorStop(1, 'rgba(60,8,30,.55)'); x.fillStyle = v; x.fillRect(0, 0, S, S);
    const h = x.createRadialGradient(500, 330, 0, 500, 330, 330); h.addColorStop(0, 'rgba(255,240,200,.75)'); h.addColorStop(1, 'rgba(255,240,200,0)'); x.fillStyle = h; x.fillRect(0, 0, S, S);
    fg(x); const P = [470, 1000, 820];
    x.save(); x.filter = 'blur(26px)'; x.globalAlpha = .55; place(x, tint(L.full, '#3a0618'), L.bb, P[0] + 18, P[1] + 30, P[2]); x.restore();
    glowSword(x, L.sword, L.bb, ...P, '#ffb347', 30, 3);
    place(x, L.full, L.bb, ...P, 'contrast(1.08) saturate(1.2)');
    glowSword(x, L.sword, L.bb, ...P, 'rgba(255,200,120,.55)', 8, 1);
    [[150, 170, 40], [880, 640, 30], [110, 640, 22], [900, 150, 26]].forEach(([a, b, r]) => star(x, a, b, r, '#fff4d6'));
    badge(x, 822, 862, .95, -.12);
  },
  /* B: night of the bottom rank. huge faint 999 behind him, pink rim light, flame sword */
  B(x, L) {
    const g = x.createLinearGradient(0, 0, 0, S); g.addColorStop(0, '#2a1240'); g.addColorStop(1, '#120a1c'); x.fillStyle = g; x.fillRect(0, 0, S, S);
    const h = x.createRadialGradient(512, 560, 0, 512, 560, 560); h.addColorStop(0, 'rgba(219,39,119,.55)'); h.addColorStop(1, 'rgba(219,39,119,0)'); x.fillStyle = h; x.fillRect(0, 0, S, S);
    fg(x); x.save(); x.font = 'italic 400 430px "Gem Title"'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = 'rgba(245,199,107,.16)'; x.fillText('999', 512, 440); x.lineWidth = 6; x.strokeStyle = 'rgba(245,199,107,.55)'; x.strokeText('999', 512, 440); x.restore();
    const P = [500, 990, 800];
    x.save(); x.filter = 'blur(22px)'; place(x, tint(L.full, '#ff4f9a'), L.bb, ...P); place(x, tint(L.full, 'rgba(255,79,154,.6)'), L.bb, ...P); x.restore();
    glowSword(x, L.sword, L.bb, ...P, '#ff7a3d', 34, 3);
    place(x, L.full, L.bb, ...P, 'contrast(1.1) saturate(1.2)');
    glowSword(x, L.sword, L.bb, ...P, 'rgba(255,180,110,.6)', 7, 1);
    [[140, 150, 34], [880, 220, 22], [860, 760, 30], [170, 720, 20], [760, 90, 16]].forEach(([a, b, r]) => star(x, a, b, r, '#ffd6ea'));
  },
  /* C: close up. warm title-screen sunset, his helm huge, sword slashing across */
  C(x, L) {
    const g = x.createLinearGradient(0, 0, S, S); g.addColorStop(0, '#ffcf6b'); g.addColorStop(.55, '#ff7a59'); g.addColorStop(1, '#c4245c'); x.fillStyle = g; x.fillRect(0, 0, S, S);
    rays(x, 420, 460, 26, 'rgba(255,255,255,.14)', 0, .3);
    fg(x); const P = [500, 1160, 1060];
    x.save(); x.filter = 'blur(28px)'; x.globalAlpha = .5; place(x, tint(L.full, '#5e0f33'), L.bb, P[0] + 24, P[1] + 30, P[2]); x.restore();
    x.save(); x.filter = 'blur(26px)'; place(x, tint(L.sword, '#fff6d8'), L.bb, ...P); place(x, tint(L.sword, '#fff6d8'), L.bb, ...P); x.restore();
    place(x, L.full, L.bb, ...P, 'contrast(1.08) saturate(1.15)');
    badge(x, 175, 160, .8, -.14);
  },
};

window.__icon = async (opt, pose, mask = false, S2 = 1600) => {
  await document.fonts.load('700 100px Fredoka'); await document.fonts.load('italic 400 100px "Gem Title"');
  const full = __kaelShot({ ...pose, size: S2, canvas: true }), sword = __kaelShot({ ...pose, size: S2, canvas: true, only: 'sword' });
  const L = { full, sword, bb: bbox(full, sword) };
  const c = mk(), x = c.getContext('2d');
  MASK = mask; OPTS[opt](x, L);
  return c.toDataURL('image/png');
};
})();
0
