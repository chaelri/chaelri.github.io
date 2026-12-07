// Draws one frame of the game state into a Skia picture. Faceted "gem" look: every shape is a
// fan of triangles, each lit by how much it faces the top-left light.
import { Skia, PaintStyle, matchFont } from '@shopify/react-native-skia';
import { bladePositions } from './engine';

export const BG = '#12131F';

const PAL = {
  hero:  ['#FFB3C9', '#A8305C'],
  shard: ['#5FD9C4', '#12625C'],
  dart:  ['#C29BFF', '#4A2488'],
  brute: ['#FF8A7A', '#7E1F2E'],
  titan: ['#9BE37A', '#1F5A33'],
  xp:    ['#B8F3FF', '#1A8FB8'],
  gold:  ['#FFE39A', '#B77A12'],
  white: ['#FFFFFF', '#D9D4EC'],
};

const mix = (a, b, k) => {
  const n = (h, i) => parseInt(h.slice(1 + i * 2, 3 + i * 2), 16);
  return `rgb(${[0, 1, 2].map((i) => Math.round(n(a, i) + (n(b, i) - n(a, i)) * k)).join(',')})`;
};

const paint = (color, stroke) => {
  const p = Skia.Paint();
  p.setAntiAlias(true);
  p.setColor(Skia.Color(color));
  if (stroke) {
    p.setStyle(PaintStyle.Stroke);
    p.setStrokeWidth(stroke);
  }
  return p;
};

// A gem is built once at radius 1 and reused with translate + scale.
function gem(sides, pal, stretch = 1, turn = 0) {
  const outer = [], inner = [];
  for (let i = 0; i < sides; i++) {
    const a = turn + (i / sides) * Math.PI * 2;
    outer.push([Math.cos(a), Math.sin(a) * stretch]);
    inner.push([Math.cos(a) * 0.5, Math.sin(a) * 0.5 * stretch - 0.06]);
  }
  const faces = [];
  const poly = (pts, color) => {
    const b = Skia.PathBuilder.Make();
    b.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) b.lineTo(pts[i][0], pts[i][1]);
    b.close();
    faces.push([b.build(), paint(color)]);
  };
  for (let i = 0; i < sides; i++) {
    const j = (i + 1) % sides, a = turn + ((i + 0.5) / sides) * Math.PI * 2;
    const lit = (Math.cos(a) * -0.55 + Math.sin(a) * -0.83 + 1) / 2;
    poly([outer[i], outer[j], inner[j], inner[i]], mix(pal[1], pal[0], lit * 0.85));
  }
  poly(inner, mix(pal[1], pal[0], 0.72));
  return faces;
}

let A = null; // assets, built on first frame (Skia must be ready)
function assets() {
  if (A) return A;
  const flat = (faces, color) => faces.map(([p]) => [p, paint(color)]);
  const enemy = {
    shard: gem(6, PAL.shard, 1.15, -Math.PI / 2),
    dart: gem(4, PAL.dart, 1.5, -Math.PI / 2),
    brute: gem(8, PAL.brute, 0.95),
    titan: gem(10, PAL.titan, 1.05),
  };
  const font = (size) => matchFont({ fontFamily: 'Helvetica', fontSize: size, fontWeight: 'bold' });
  A = {
    enemy,
    white: Object.fromEntries(Object.entries(enemy).map(([k, v]) => [k, flat(v, '#FFFFFF')])),
    head: gem(10, PAL.hero, 0.92),
    body: gem(8, PAL.hero, 0.9),
    foot: gem(6, PAL.hero, 0.8),
    hurt: flat(gem(10, PAL.hero, 0.92), '#FF4D5E'),
    xp: gem(4, PAL.xp, 1.35, -Math.PI / 2),
    big: gem(4, PAL.gold, 1.35, -Math.PI / 2),
    bolt: gem(4, PAL.xp, 0.38),
    blade: gem(4, PAL.white, 0.42),
    chip: Object.fromEntries(Object.entries(PAL).map(([k, v]) => [k, gem(3, v)])),
    grid: paint('#1D1F33', 1.5),
    star: paint('#2A2D48'),
    shadow: paint('rgba(0,0,0,0.35)'),
    ring: paint('#B8F3FF', 5),
    arc: paint('#FFE39A', 3),
    zone: paint('rgba(155,227,122,0.12)'),
    barBg: paint('rgba(0,0,0,0.55)'),
    barFg: paint('#9BE37A'),
    eye: paint('#2A0F1C'),
    text: paint('#F4EFFB'),
    crit: paint('#FFE39A'),
    textShadow: paint('rgba(0,0,0,0.7)'),
    font: font(14),
    fontBig: font(20),
    stickBase: paint('rgba(244,239,251,0.16)', 2),
    stickKnob: paint('rgba(244,239,251,0.35)'),
  };
  return A;
}

function put(c, faces, x, y, sx, sy = sx, rot = 0) {
  c.save();
  c.translate(x, y);
  if (rot) c.rotate((rot * 180) / Math.PI, 0, 0);
  c.scale(sx, sy);
  for (const [path, p] of faces) c.drawPath(path, p);
  c.restore();
}

function hero(c, a, g) {
  const p = g.p, t = g.t;
  const bob = p.moving ? Math.abs(Math.sin(t * 11)) * 4 : Math.sin(t * 2.6) * 1.5;
  const step = p.moving ? Math.sin(t * 11) * 4 : 0;
  c.drawOval({ x: p.x - 15, y: p.y + 14, width: 30, height: 9 }, a.shadow);
  if (p.inv > 0 && Math.floor(t * 18) % 2) return;
  put(c, a.foot, p.x - 7, p.y + 14 - Math.max(0, step), 5.5);
  put(c, a.foot, p.x + 7, p.y + 14 - Math.max(0, -step), 5.5);
  put(c, a.body, p.x, p.y + 6 - bob, 10);
  const hurtNow = p.inv > 0.45;
  put(c, hurtNow ? a.hurt : a.head, p.x, p.y - 12 - bob, 15);
  c.drawCircle(p.x - 4 + p.face * 3, p.y - 9 - bob, 2.2, a.eye);
  c.drawCircle(p.x + 4 + p.face * 3, p.y - 9 - bob, 2.2, a.eye);
}

export function drawFrame(g, w, h, stick) {
  const a = assets();
  const rec = Skia.PictureRecorder();
  const c = rec.beginRecording(Skia.XYWHRect(0, 0, w, h));
  const p = g.p;
  const sx = g.shake ? (Math.random() - 0.5) * g.shake : 0;
  const sy = g.shake ? (Math.random() - 0.5) * g.shake : 0;
  const ox = w / 2 - p.x + sx, oy = h / 2 - p.y + sy;
  c.save();
  c.translate(ox, oy);

  // floor: a diamond lattice that scrolls under the hero, so movement is felt
  const S = 96, x0 = Math.floor((p.x - w / 2) / S) * S, y0 = Math.floor((p.y - h / 2) / S) * S;
  for (let x = x0 - S; x < p.x + w / 2 + S; x += S) {
    for (let y = y0 - S; y < p.y + h / 2 + S; y += S) {
      c.drawLine(x, y + S / 2, x + S / 2, y, a.grid);
      c.drawLine(x + S / 2, y, x + S, y + S / 2, a.grid);
      c.drawCircle(x + S / 2, y + S / 2, 2, a.star);
    }
  }

  const seen = (e, m) => Math.abs(e.x - p.x) < w / 2 + m && Math.abs(e.y - p.y) < h / 2 + m;

  for (const x of g.gems) {
    if (!seen(x, 20)) continue;
    put(c, x.v >= 5 ? a.big : a.xp, x.x, x.y + Math.sin(g.t * 4 + x.x) * 2, x.v >= 5 ? 8 : 5);
  }

  for (const e of g.enemies) {
    if (!seen(e, 70)) continue;
    const wob = 1 + Math.sin(g.t * 8 + e.max + e.x * 0.05) * 0.07;
    if (e.kind === 'titan') c.drawCircle(e.x, e.y, e.r * 1.7, a.zone);
    c.drawOval({ x: e.x - e.r * 0.8, y: e.y + e.r * 0.75, width: e.r * 1.6, height: e.r * 0.5 }, a.shadow);
    put(c, e.flash > 0 ? a.white[e.kind] : a.enemy[e.kind], e.x, e.y, e.r * (2 - wob), e.r * wob);
    if (e.kind === 'titan') {
      c.drawRect(Skia.XYWHRect(e.x - 40, e.y - e.r - 20, 80, 7), a.barBg);
      c.drawRect(Skia.XYWHRect(e.x - 40, e.y - e.r - 20, 80 * Math.max(0, e.hp / e.max), 7), a.barFg);
    }
  }

  for (const r of g.rings) {
    a.ring.setAlphaf(1 - r.t / 0.35);
    c.drawCircle(r.x, r.y, r.r * Math.min(1, 0.25 + r.t / 0.2), a.ring);
  }
  for (const b of g.bolts) put(c, a.bolt, b.x, b.y, 13, 13, b.a);
  if (!g.over) {
    hero(c, a, g);
    for (const b of bladePositions(g)) put(c, a.blade, b.x, b.y, 15, 15, b.a + Math.PI / 2);
  }
  for (const arc of g.arcs) {
    for (let i = 1; i < arc.pts.length; i++) {
      const s = arc.pts[i - 1], e = arc.pts[i];
      const mx = (s.x + e.x) / 2 + (Math.random() - 0.5) * 24, my = (s.y + e.y) / 2 + (Math.random() - 0.5) * 24;
      c.drawLine(s.x, s.y, mx, my, a.arc);
      c.drawLine(mx, my, e.x, e.y, a.arc);
    }
  }
  for (const q of g.parts) {
    const k = 1 - q.t / q.life;
    put(c, a.chip[q.kind] || a.chip.white, q.x, q.y, q.s * k, q.s * k, q.t * 14);
  }
  for (const n of g.nums) {
    const f = n.crit ? a.fontBig : a.font, s = String(n.v);
    const x = n.x - s.length * (n.crit ? 6 : 4);
    c.drawText(s, x + 1, n.y + 1.5, a.textShadow, f);
    c.drawText(s, x, n.y, n.crit ? a.crit : a.text, f);
  }
  c.restore();

  if (stick) {
    c.drawCircle(stick.x, stick.y, 52, a.stickBase);
    c.drawCircle(stick.x + stick.dx * 36, stick.y + stick.dy * 36, 22, a.stickKnob);
  }
  return rec.finishRecordingAsPicture();
}
