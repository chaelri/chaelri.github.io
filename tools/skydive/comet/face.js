// Comet's body, face and feelings. One set of numbers (P) describes how he looks; a mood is a few of those numbers.
// Every number is on a spring, so any mood melts into any other. Everything is drawn inside his own 160 px, nothing around him.
// Look at all of them: face-sheet.html, or `comet send feel=love`.
const Face = (() => {
  const TAU = Math.PI * 2, INK = '#0E1530', AGY = ['#4285F4', '#EA4335', '#FBBC04', '#34A853'], GREY = [112, 120, 146];
  const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)), lerp = (a, b, t) => a + (b - a) * t, mix = (a, b, t) => a.map((v, i) => lerp(v, b[i], t)), css = (c, a = 1) => `rgba(${c.map(v => Math.round(v)).join()},${a})`;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), rnd = (a, b) => a + Math.random() * (b - a), pick = l => l[Math.floor(Math.random() * l.length)];

  // eye: how open. lo/hi: lid from below (smiling) or above (sleeping). lid+slant: a straight lid, for focus. uneven: one eye bigger.
  // brow: how visible, browA: inner end up (worried) or down (focus), browU: only the right one up.
  // mouth: smile or frown, mw: width, open, round: an "o", skew: a smirk, squig: wobbly.  r*/l*: the two paws (k: how visible).
  const BASE = { eye: 1, wide: 1, lo: 0, hi: 0, lid: 0, slant: 0, uneven: 0, wink: 0, lx: 0, ly: 0, follow: 1, brow: 0, browA: 0, browY: 0, browU: 0, mouth: .5, mw: 4.6, open: 0, round: 0, skew: 0, squig: 0, tongue: 0, blush: 0, lean: 0, sx: 1, sy: 1, hop: 0, sway: 0, shake: 0, sink: 0, warm: 0, grey: 0, breathe: 1, sym: 0, think: 0, ear: 0, type: 0, wig: 0, rk: 0, rx: 36, ry: -18, lk: 0, lax: 36, lay: -18 };
  const both = (x, y) => ({ rk: 1, rx: x, ry: y, lk: 1, lax: x, lay: y });
  const M = {
    calm: {},
    // what he is doing
    listen: { eye: 1.18, wide: 1.06, mouth: .45, mw: 4, lean: .09, ear: 1, rk: 1, rx: 46, ry: -58, browY: -2, brow: .35 },
    notice: { eye: 1.36, wide: 1.12, brow: 1, browY: -6, mouth: .95, mw: 5.4, open: .3, tongue: .4, sy: 1.06, sx: .97, blush: .35, follow: 1 },   // "that's me!"
    think: { think: 1, mouth: 0, mw: 4.6, follow: 0, rk: 1, rx: 14, ry: -20 },
    work: { lid: .24, slant: .35, brow: .9, browA: -.22, browY: 3, mouth: .12, mw: 4, follow: .35, ly: 3, lean: 0, type: 1, ...both(17, -10) },
    push: { lid: .32, slant: .5, brow: 1, browA: -.35, browY: 3, mouth: -.2, mw: 5, squig: .5, follow: .2, ly: 3, type: 1, ...both(17, -10), drip: .9 },
    stop: { eye: .3, mouth: -.15, grey: .75, sx: 1.1, sy: .84, follow: 0, ly: 3 },
    asleep: { hi: .8, eye: .8, mouth: .2, mw: 3, sx: 1.05, sy: .93, lean: .06, breathe: 2.6, follow: 0, ly: 4, z: .55 },
    hear: { eye: 1.12, wide: 1.04, lean: .05, brow: .25, browY: -2 },
    aside: { follow: 0, lx: 7, ly: -2, mouth: .1, mw: 3, lean: .13, brow: .6, browY: -3, rk: 1, rx: 3, ry: -30 },
    near: { mouth: .85, mw: 5.4, blush: .35, eye: 1.06 },
    held: { eye: 1.25, wide: 1.08, mouth: 0, round: 1, open: .35, mw: 3.6, sx: .92, sy: 1.12, brow: .7, browY: -4, follow: .3, ...both(47, -58) },
    // what he feels
    happy: { lo: .62, mouth: 1, mw: 7, open: .25, blush: .7, sway: .5, sy: 1.02 },
    joy: { lo: .74, mouth: 1, mw: 8, open: .85, tongue: 1, blush: .8, hop: 1, wig: .6, brow: .5, browY: -4, ...both(51, -70), burst: ['spark', 7], spark: 3 },
    love: { sym: 1, eyeAs: 'heart', mouth: 1, mw: 6, open: .4, tongue: 1, blush: 1, warm: .5, sway: .8, ...both(27, -33), burst: ['heart', 4], heart: 2.4 },
    proud: { lo: .84, mouth: .9, mw: 6.4, skew: .5, blush: .5, sy: 1.07, sx: .98, ly: -4, brow: .8, browY: -3, follow: 0, ...both(43, -24), burst: ['spark', 4], spark: .9 },
    shy: { eye: .86, follow: 0, lx: -6, ly: 4, blush: 1, warm: .35, mouth: .6, mw: 3.4, squig: .25, lean: -.1, sx: .97, sy: .97, ...both(7, -12), heart: .3 },
    curious: { eye: 1.1, uneven: .2, brow: 1, browU: 5, browY: -1, mouth: .1, round: .9, open: .12, mw: 3, lean: .17, burst: ['huh', 1], huh: .45 },
    surprised: { eye: 1.34, wide: 1.14, mouth: 0, round: 1, open: .75, mw: 4.4, brow: 1, browY: -6, sx: .95, sy: 1.08, follow: .4, burst: ['bang', 1], jump: 1 },
    worried: { brow: 1, browA: .5, browY: -1, eye: 1.04, mouth: -.4, mw: 5, squig: .9, shake: .3, sx: .97, follow: .5, ...both(9, -12), drip: 1.1 },
    sorry: { brow: 1, browA: .62, eye: .98, ly: 5, follow: .15, mouth: -.7, mw: 4.6, sink: 1, sx: 1.03, sy: .93, lean: -.07, blush: .3, ...both(7, -12) },
    sad: { brow: 1, browA: .7, eye: 1, ly: 4, follow: .1, mouth: -1, mw: 5, sink: 1.4, sx: 1.05, sy: .9, grey: .22, tear: .8 },
    laugh: { sym: 1, eyeAs: 'squeeze', mouth: 1, mw: 8.6, open: 1, tongue: 1, blush: .8, shake: .8, hop: .35, lean: -.06, brow: .4, browY: -3, ...both(14, -11) },
    playful: { wink: 1, mouth: 1, mw: 6, skew: .8, open: .3, tongue: 1, blush: .4, lean: .12, brow: .7, browU: 4, browY: -1, burst: ['spark', 2] },
    hello: { mouth: 1, mw: 7, open: .5, tongue: 1, blush: .55, lean: -.07, sway: .3, wig: 1, rk: 1, rx: 54, ry: -66 },
    pet: { lo: .86, mouth: 1, mw: 5, blush: 1, warm: .3, sx: 1.05, sy: .94, sway: .4, follow: .2, heart: 1.1 },
    dizzy: { sym: 1, eyeAs: 'spiral', mouth: -.1, mw: 5.6, squig: 1, sway: 1.8, lean: .05, orbit: 1 },
    sleepy: { eye: .8, lid: .5, mouth: .1, mw: 3.6, sx: 1.03, sy: .95, sway: .4, follow: .3 },
    // small things he does when nobody asks anything
    yawn: { hi: .8, mouth: 0, round: 1, open: 1, mw: 4.6, sy: 1.08, sx: .96, brow: .7, browY: -4, rk: 1, rx: 16, ry: -24, follow: 0 },
    left: { follow: 0, lx: -7, ly: -1, lean: -.05 }, right: { follow: 0, lx: 7, ly: -2, lean: .05 },
    hum: { lo: .7, mouth: .2, round: .8, open: .1, mw: 2.8, sway: 1.5, blush: .3, note: 1.3 },
    stretch: { lo: .8, sy: 1.13, sx: .93, mouth: .8, mw: 5, ...both(43, -79) },
    grin: { mouth: 1, mw: 6.4, blush: .4 }
  };
  // the words an answer may be marked with, and the ones Swift uses
  const KNOWS = Object.keys(M);
  const DOES = { jump: 1, drip: 1, z: 1, tear: 1, spark: 1, heart: 1, huh: 1, note: 1, orbit: 1, burst: 1, eyeAs: 1 };

  const P = { ...BASE, up: 0, pull: 0 }, V = Object.fromEntries(Object.keys(P).map(k => [k, 0]));
  const s = { st: 'rest', off: false, room: false, eyes: 0, glint: 0, mic: 0, level: 0, tx: 0, ty: 0, near: false, drag: false, hearTill: 0, busyAt: 0, top: -999 };   // top: something sits right above him, what flies off him fades before it
  let feel = null, act = null, nextAct = 9, blinkAt = 2, eyeAs = 'heart', bits = [], owed = {}, now = 0, lively = 1, swayV = 0;

  const set = (name, secs = 4) => { if (!M[name]) return; feel = name == 'calm' ? null : { name, at: now, till: now + secs, new: true }; act = null };
  const kick = (up = 0, squash = 0) => { V.up += up; V.sy += squash; V.sx -= squash * .8 };
  const pull = vx => { swayV = clamp(vx, -40, 40) };
  let from = 'rest', since = -9, noticeAt = -9;
  const ease = u => { u = clamp(u, 0, 1); return u * u * (3 - 2 * u) };
  // he heard his name: a small hop, wide eyes and a glint, then he leans in to listen
  const notice = () => { noticeAt = now; s.glint = 1; blinkAt = now + 1.1; kick(150, 1.6) };
  const state = st => {
    if (st == s.st) return;
    const was = s.st; from = was; since = now; s.st = st; act = null; nextAct = now + rnd(8, 16);
    if (st == 'listen') { feel = null; for (const b of bits) b.life = Math.min(b.life, b.age + .3) }   // called: all ears
    if (st == 'stop') { feel = null; kick(0, -3) }
    if (st == 'think' || st == 'work') { if (was != 'think' && was != 'work') s.busyAt = now } else s.busyAt = 0;
  };

  // --- which mood, right now
  function aim(t) {
    const T = { ...BASE }, does = {};
    const on = (name, k = 1) => { const m = M[name]; for (const key in m) { if (DOES[key]) { if (k > .5) does[key] = m[key] } else T[key] = lerp(T[key], m[key], k) } if (k > .5 && m.sym) eyeAs = m.eyeAs };
    const working = s.st == 'work', long = s.busyAt && t - s.busyAt > 45 && (t % 24) < 7;
    if (s.off && !['listen', 'think', 'work', 'say'].includes(s.st)) on('asleep');
    else if (s.st == 'listen') { on('listen'); const k = 1 - ease((t - noticeAt - .5) / .7); if (k > 0) on('notice', k) }
    else if (s.st == 'think') {
      // from listening he does not jump into thought: a little nod, "got it", while the paw slides from his ear to his chin
      const u = t - since, heard = from == 'listen', k = ease(heard ? (u - .25) / .8 : u / .45), nod = heard && u < .6 ? Math.sin(u / .6 * Math.PI) : 0;
      if (heard && k < 1) on('listen', 1 - k);
      on('think', k);
      if (nod) { T.ly += nod * 7; T.sy -= nod * .06; T.lo = Math.max(T.lo, nod * .55); T.mouth = lerp(T.mouth, 1, nod); T.mw += nod * 1.4 }
    }
    else if (s.st == 'stop') on('stop');
    else if (working) on(long ? 'push' : 'work');
    else {
      if (s.room) on('aside'); else if (t < s.hearTill) on('hear');
      if (act) { if (t > act.till) act = null; else on(act.name) }
      if (s.near) on('near', .9);
    }
    if (feel) {
      const life = feel.till - feel.at, u = t - feel.at;
      if (t > feel.till) feel = null;
      else {
        // strong at first, then it lingers softly; while he works it only passes over his face
        const soft = life > 5 && u > Math.max(3.5, life * .45);
        on(feel.name, soft ? .5 : 1);
        if (feel?.new) { feel.new = false; const m = M[feel.name]; if (m.burst) shed(m.burst[0], m.burst[1], true); if (m.jump) kick(330, 3) }
      }
    }
    if (s.drag) { on('held'); T.lean = 0 }
    // now and then he does something small by himself
    const idle = !feel && !act && !s.drag && !s.near && !s.off && !s.room && ['rest', 'idle', 'stay'].includes(s.st);
    if (idle && t > nextAct) {
      const h = new Date().getHours(), night = h >= 23 || h < 5, a = pick(night ? ['yawn', 'yawn', 'left', 'right', 'sleepy', 'grin'] : ['left', 'right', 'left', 'right', 'grin', 'hum', 'stretch', 'blink']);
      if (a == 'blink') blinkAt = t; else act = { name: a, till: t + ({ hum: 3.6, yawn: 2.2, stretch: 1.5, sleepy: 4 }[a] || rnd(1, 1.8)) };
      nextAct = t + rnd(11, 26);
    }
    return [T, does];
  }

  // --- little things that fly off him
  function shed(k, n = 1, burst) {
    for (let i = 0; i < n && bits.length < 26; i++) {
      const a = burst && n > 1 ? -Math.PI * (.12 + .76 * (i + .5) / n) : -Math.PI / 2 + rnd(-.5, .5), v = burst ? rnd(42, 62) : rnd(16, 26);
      const b = { k, age: 0, life: rnd(1.1, 1.6), x: Math.cos(a) * 34, y: -62 + Math.sin(a) * 34, vx: Math.cos(a) * v, vy: Math.sin(a) * v * .75, r: rnd(-.3, .3), spin: rnd(-.8, .8), size: rnd(.75, 1.15), c: k == 'heart' ? pick(['#FF5C7A', '#FF7D9C', '#EA4335']) : k == 'note' ? pick(AGY) : pick(['#FBBC04', '#FFD75E', '#FFC93B']) };
      if (k == 'drip') Object.assign(b, { x: pick([-1, 1]) * 27, y: -80, vx: 0, vy: 6, life: 1.1, r: 0, spin: 0, c: '#7CC4FF' });
      if (k == 'tear') Object.assign(b, { x: pick([-1, 1]) * 17, y: -42, vx: 0, vy: 5, life: 1.3, r: 0, spin: 0, size: .8, c: '#9AD4FF', on: 1 });
      if (k == 'z') Object.assign(b, { x: 22, y: -92, vx: 11, vy: -15, life: 2.6, spin: .1, c: '#A9C4FF' });
      if (k == 'huh' || k == 'bang') Object.assign(b, { x: k == 'huh' ? 36 : 34, y: -100, vx: 3, vy: -9, life: 1.7, r: k == 'huh' ? .2 : .12, spin: 0, size: 1.15, c: k == 'huh' ? '#8DB2FF' : '#FBBC04' });
      if (k == 'note') Object.assign(b, { x: pick([-1, 1]) * 34, y: -84, vx: rnd(-8, 8), vy: -17, life: 1.8 });
      if (k == 'heart' && !burst) Object.assign(b, { x: rnd(-34, 34), y: -88, vx: rnd(-5, 5), vy: rnd(-24, -17) });
      bits.push(b);
    }
  }
  const shapes = {
    heart(g) { g.beginPath(); g.moveTo(0, 6); g.bezierCurveTo(-11, -1, -6, -9, 0, -4); g.bezierCurveTo(6, -9, 11, -1, 0, 6); g.closePath() },
    spark(g) { g.beginPath(); for (let i = 0; i < 8; i++) { const a = i * TAU / 8, r = i % 2 ? 2.3 : 7; g.lineTo(Math.sin(a) * r, -Math.cos(a) * r) } g.closePath() },
    drip(g) { g.beginPath(); g.moveTo(0, -7); g.quadraticCurveTo(5.4, 0, 4, 3); g.arc(0, 2.6, 4.1, .1, Math.PI - .1); g.quadraticCurveTo(-5.4, 0, 0, -7); g.closePath() }
  };
  shapes.tear = shapes.drip;
  function drawBits(g, dt, does) {
    for (const k of ['drip', 'z', 'tear', 'spark', 'heart', 'huh', 'note']) if (does[k]) { owed[k] = (owed[k] ?? .6) + dt * does[k]; if (owed[k] >= 1) { owed[k] = 0; shed(k) } } else owed[k] = undefined;
    bits = bits.filter(b => (b.age += dt) < b.life);
    for (const b of bits) {
      const u = b.age / b.life;
      b.x += b.vx * dt; b.y += b.vy * dt; if (b.k == 'drip' || b.k == 'tear') b.vy += 60 * dt; else { b.vx *= 1 - dt * 1.4; b.vy *= 1 - dt * 1.1 }
      b.r += b.spin * dt;
      const pop = Math.min(1, b.age * 9), S = b.size * (b.k == 'z' ? .55 + u * .7 : pop * (1.15 - .15 * pop)) * (u > .75 && b.k != 'drip' ? 1 - (u - .75) * 1.6 : 1);
      g.save(); g.translate(b.x + (b.k == 'z' || b.k == 'heart' ? Math.sin(b.age * 3 + b.size * 9) * 3 : 0), b.y); g.rotate(b.r); g.scale(S, S);
      g.globalAlpha = Math.min(1, b.age * 8) * Math.min(1, (1 - u) * 3.5) * clamp((b.y - s.top) / 10, 0, 1); g.fillStyle = b.c; g.lineJoin = g.lineCap = 'round';
      // a thin dark edge keeps them readable over a white page
      g.strokeStyle = 'rgba(14,21,48,.42)'; g.lineWidth = 2;
      if (shapes[b.k]) { shapes[b.k](g); g.stroke(); g.fill() }
      else if (b.k == 'z') { for (const [w, c] of [[5, 'rgba(14,21,48,.42)'], [3, b.c]]) { g.beginPath(); g.moveTo(-5, -5); g.lineTo(5, -5); g.lineTo(-5, 5); g.lineTo(5, 5); g.lineWidth = w; g.strokeStyle = c; g.stroke() } }
      else if (b.k == 'note') { for (const [w, c] of [[4.4, 'rgba(14,21,48,.42)'], [2.4, b.c]]) { g.beginPath(); g.moveTo(2.4, 5); g.lineTo(2.4, -7); g.quadraticCurveTo(7, -6, 7.5, -1.5); g.lineWidth = w; g.strokeStyle = c; g.stroke(); g.beginPath(); g.ellipse(-.6, 5.4, 3.4, 2.6, -.3, 0, TAU); g.lineWidth = w - 2.2; g.stroke(); g.fillStyle = c; g.fill() } }
      else { g.font = '800 27px ui-rounded,system-ui'; g.textAlign = 'center'; g.textBaseline = 'middle'; const c = b.k == 'huh' ? '?' : '!'; g.lineWidth = 4.5; g.strokeText(c, 0, 0); g.fillText(c, 0, 0) }
      g.restore();
    }
    g.globalAlpha = 1;
  }

  // --- the parts
  const hill = (g, h) => { g.beginPath(); g.moveTo(-50, h(0)); g.bezierCurveTo(-52, -34, -34, -98, 0, -98); g.bezierCurveTo(34, -98, 52, -34, 50, h(4)); for (let i = 3; i >= 0; i--) { const x = -50 + i * 25; g.quadraticCurveTo(x + 12.5, h(i) + 17, x, h(i)) } g.closePath() };
  function body(g, t, lv) {
    const T = clamp(P.think, 0, 1), G0 = clamp(P.grey, 0, 1), o = Math.sin(t * .9) * 8, h = i => -6 + Math.sin(t * (3 + lv * 2 + P.hop * 3) + i * 1.9) * (3 + lv * 7) * (1 - G0 * .7);
    hill(g, h); g.save(); g.clip();
    const tone = c => mix(rgb(c), GREY, G0), G = (x, y, r, c) => { const k = tone(c), q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, css(k)); q.addColorStop(.45, css(k, .85)); q.addColorStop(1, css(k, 0)); g.fillStyle = q; g.fillRect(-70, -110, 140, 140) };
    g.fillStyle = css(tone(AGY[0])); g.fillRect(-70, -110, 140, 140);
    // the colours turn over inside him while he thinks, and swell with Charlie's voice while he listens
    const turn = (x, y, k) => { const a = t * 1.7 + k * TAU / 4; return [lerp(x, Math.cos(a) * 38, T * .8), lerp(y, -52 + Math.sin(a) * 42, T * .8)] }, W = 1 + lv * .34 * P.ear;
    G(...turn(-44, -30 + o, 2), 62 * W, AGY[3]); G(...turn(10 + o, -104, 3), 56 * W, AGY[1]); G(...turn(-30, -82 - o * .5, 2.9), 42 * W, AGY[2]); G(...turn(48, -52, 0), 50 * W, '#5B6CF0'); G(0, 0, 60, AGY[0]);
    if (P.warm > .02) { const q = g.createRadialGradient(0, -42, 4, 0, -42, 62); q.addColorStop(0, `rgba(255,138,178,${.75 * P.warm})`); q.addColorStop(1, 'rgba(255,138,178,0)'); g.fillStyle = q; g.fillRect(-70, -110, 140, 140) }
    g.fillStyle = 'rgba(255,255,255,.26)'; g.beginPath(); g.ellipse(-17, -80, 13, 6, -.7, 0, TAU); g.fill(); g.restore();
  }
  function eye(g, e, X, Y, blink) {
    const w = clamp(P.wink, 0, 1) * (e < 0 ? 1 : 0), think = P.think * (e * thinkSide < 0 ? .42 : .04), rx = 6.2 * P.wide, full = 9 * P.eye * (1 + e * P.uneven) * (1 - think), ry = Math.max(1.3, full * blink), lo = clamp(Math.max(P.lo, w * .9), 0, 1), hi = clamp(P.hi, 0, 1), as = clamp(P.sym, 0, 1.2);
    g.save(); g.translate(X, Y);
    if (as < .95) {
      g.save(); const k = 1 - Math.min(1, as); g.scale(k, k);
      const cut = (cy) => { g.beginPath(); g.rect(-30, -30, 60, 60); g.ellipse(0, cy, rx * 1.4, ry * 1.12, 0, 0, TAU); g.clip('evenodd') };
      if (lo > .02) cut(ry * (2.12 - 1.5 * lo)); if (hi > .02) cut(-ry * (2.12 - 1.5 * hi));
      if (P.lid > .02) { const y = -ry + P.lid * 2 * ry, d = P.slant * 5 * e; g.beginPath(); g.moveTo(-14, y + d); g.lineTo(14, y - d); g.lineTo(14, 30); g.lineTo(-14, 30); g.closePath(); g.clip() }
      g.fillStyle = INK; g.beginPath(); g.ellipse(0, 0, rx, ry, 0, 0, TAU); g.fill();
      if (ry > 4 && lo < .6 && hi < .5) {
        // one white dot and nothing else: Charlie picked these eyes (2026-12-27), do not add a second light
        g.fillStyle = '#fff'; g.beginPath(); g.arc(-1.8 + P.think * 2.6, -ry * .45, 2.2 + s.glint * 1.6, 0, TAU); g.fill();
      }
      g.restore();
    }
    if (as > .05) {
      g.scale(as, as);
      if (eyeAs == 'heart') { const p = 1.42 + Math.sin(now * 7) * .1; g.scale(p, p); shapes.heart(g); g.fillStyle = '#FF3F66'; g.strokeStyle = INK; g.lineWidth = 1.5; g.lineJoin = 'round'; g.stroke(); g.fill(); g.fillStyle = 'rgba(255,255,255,.85)'; g.beginPath(); g.arc(-2.6, -2.6, 1.3, 0, TAU); g.fill() }
      else if (eyeAs == 'squeeze') { g.strokeStyle = INK; g.lineWidth = 3.4; g.lineCap = g.lineJoin = 'round'; g.beginPath(); g.moveTo(e * 5.5, -5.5); g.lineTo(-e * 4.5, 0); g.lineTo(e * 5.5, 5.5); g.stroke() }
      else { g.rotate(now * 5 * e); g.strokeStyle = INK; g.lineWidth = 2.3; g.lineCap = 'round'; g.beginPath(); for (let i = 0; i <= 30; i++) { const a = i / 30 * TAU * 2.1, r = 1 + i / 30 * 7.4; g.lineTo(Math.cos(a) * r, Math.sin(a) * r) } g.stroke() }
    }
    g.restore();
    if (P.brow > .04) {
      const y = Y - Math.max(8, 9 * P.eye) - 5 + P.browY - (e > 0 ? P.browU : 0), a = P.browA * e;
      g.save(); g.globalAlpha *= clamp(P.brow, 0, 1); g.translate(X + e * .5, y); g.rotate(a); g.strokeStyle = INK; g.lineWidth = 2.7; g.lineCap = 'round'; g.beginPath(); g.moveTo(-5.6, 1); g.quadraticCurveTo(0, -1.8, 5.6, 1); g.stroke(); g.restore();
    }
  }
  function mouth(g, X, Y, talk, t) {
    const open = clamp(Math.max(P.open, talk), 0, 1.1), ro = clamp(P.round, 0, 1), w = P.mw * (1 - ro * .15), c = P.mouth * 5.2;
    g.save(); g.translate(X, Y); g.strokeStyle = g.fillStyle = INK; g.lineWidth = 2.7; g.lineCap = g.lineJoin = 'round';
    if (ro > .5) { g.beginPath(); g.ellipse(0, open * 2.5, w * .82, 1.8 + open * 6.6, 0, 0, TAU); g.fill() }
    else if (P.squig > .2 && open < .3) { g.beginPath(); for (let i = 0; i <= 16; i++) { const u = i / 16 * 2 - 1; g.lineTo(u * w * 1.15, c * .6 * (1 - u * u) + Math.sin(u * 7.5 + t * 6) * 1.7 * P.squig) } g.stroke() }
    else {
      const k = P.skew * 2.4, top = c * (open > .1 ? .45 : 1), low = c + open * 15;
      g.beginPath(); g.moveTo(-w, k * .5); g.quadraticCurveTo(k, top, w, -k); if (open > .08) { g.quadraticCurveTo(w * .75, low * .72, 0, low * .66); g.quadraticCurveTo(-w * .75, low * .72, -w, k * .5); g.closePath(); g.fill() } g.stroke();
      if (open > .25 && P.tongue > .1) { g.save(); g.clip(); g.fillStyle = '#FF7088'; g.globalAlpha *= clamp(P.tongue, 0, 1); g.beginPath(); g.ellipse(k * .3, low * .72, w * .62, open * 4.6, 0, 0, TAU); g.fill(); g.restore() }
    }
    g.restore();
  }
  function paw(g, e, k, hx, hy) {
    if (k < .04) return;
    // a short arm: the shoulder sits on his side, just under the hand
    const sy = clamp(hy + 27, -50, -13), sx = e * 36 * Math.pow(1 - Math.pow(-sy / 98, 2.2), .6), x = lerp(sx, e * hx, k), y = lerp(sy, hy, k), c = rgb(e > 0 ? '#8DB2FF' : '#7FD19A'), far = Math.hypot(x - sx, y - sy) < 6;
    const c2 = mix(c, GREY, clamp(P.grey, 0, 1)), q = g.createLinearGradient(sx, sy, x, y); q.addColorStop(0, css(c2, 0)); q.addColorStop(.45, css(c2, .8)); q.addColorStop(1, css(c2, 1));
    g.save(); g.globalAlpha *= clamp(k * 1.4, 0, 1); g.lineCap = 'round';
    const arm = (st, w, d) => { g.strokeStyle = st; g.lineWidth = w; g.beginPath(); g.moveTo(sx, sy + d); g.quadraticCurveTo((sx + x) / 2 + e * 5, (sy + y) / 2 + 5 + d, x, y + d); g.stroke() };
    const qs = g.createLinearGradient(sx, sy, x, y); qs.addColorStop(0, 'rgba(14,21,48,0)'); qs.addColorStop(1, 'rgba(14,21,48,.3)');
    if (!far) { arm(qs, 18.5, 1.2); arm(q, 16, 0) }
    g.restore();
  }

  let thinkSide = 1;
  // g: origin in the middle of his 160 px, 1 unit = .8 px
  function draw(g, t, dt) {
    now = t; dt = Math.min(.1, dt); const e11 = 1 - Math.exp(-dt * 11), [T, does] = aim(t);
    s.glint = lerp(s.glint, 0, 1 - Math.exp(-dt * 5));
    s.level = lerp(s.level, s.st == 'listen' ? s.mic : t < s.hearTill ? s.mic * .5 : s.st == 'say' ? Math.max(0, Math.sin(t * 9) * .4 + Math.sin(t * 23) * .3 + .2) : 0, 1 - Math.exp(-dt * 20));
    T.lx += s.tx * 7 * T.follow; T.ly += s.ty * 5 * T.follow;
    thinkSide = Math.tanh(Math.sin(t * .95) * 5);
    { const k = T.think; T.lx = lerp(T.lx, 4 + thinkSide * 4, k); T.ly = lerp(T.ly, -7.5, k); T.lean = lerp(T.lean, -.1 + Math.sin(t * 1.5) * .045, k) }
    // springs, in small steps so a slow frame cannot throw them
    let moving = 0; const n = Math.ceil(dt / .016), d = dt / n; swayV *= Math.exp(-dt * 6);
    for (let i = 0; i < n; i++) for (const k in P) {
      const goal = k == 'up' ? 0 : k == 'pull' ? swayV : T[k], soft = k == 'up' || k == 'pull' || k == 'sx' || k == 'sy' || k == 'lean', K = soft ? 210 : 260, C = soft ? 13 : 27;
      V[k] += ((goal - P[k]) * K - V[k] * C) * d; P[k] += V[k] * d;
    }
    for (const k in P) moving = Math.max(moving, Math.abs(V[k]) / (k == 'rx' || k == 'ry' || k == 'lax' || k == 'lay' || k == 'up' || k == 'pull' ? 30 : k == 'lx' || k == 'ly' || k == 'mw' ? 8 : 1));
    lively = feel || act || bits.length || s.drag || moving > .12 || s.glint > .02 || s.level > .03 || !['rest', 'idle', 'stay'].includes(s.st) ? 1 : 0;

    const lv = s.level, br = Math.sin(t * (2 / Math.sqrt(P.breathe))) * .02 * P.breathe, hop = Math.abs(Math.sin(t * 6)) * P.hop, type = P.type, ear = P.ear;
    g.save(); g.translate(P.shake * Math.sin(t * 38) * 1.7, 46 - hop * 13 - Math.max(-6, P.up * .9) + P.sink * 2);
    g.rotate(P.lean + Math.sin(t * 1.1) * .025 + P.sway * Math.sin(t * 3.1) * .075 - P.pull * .012 + ear * Math.sin(t * 2.3) * .02);
    g.scale(P.sx * (1 + br + lv * .05 - hop * .04), P.sy * (1 - br + lv * .09 * (ear > .2 ? 1 : .6) + hop * .05) + (type * Math.abs(Math.sin(t * 9)) * .012));
    // thoughts: they bud on the head, swell as they drift up and pop
    if (P.think > .05) for (let i = 0; i < 3; i++) { const u = (t * .42 + i / 3) % 1, up = 1 - Math.pow(1 - u, 2), R = (2.5 + 7 * u) * clamp(P.think, 0, 1) * (u > .9 ? (1 - u) * 10 : 1); g.beginPath(); g.arc(14 + up * 46 + Math.sin(t * 2 + i * 2) * 2, -96 - up * 20 - Math.sin(u * Math.PI) * 5, Math.max(0, R), 0, TAU); g.fillStyle = css(rgb(AGY[(Math.floor(t * .42 + i / 3) + i) % 4]), Math.min(1, u * 6)); g.fill() }
    body(g, t, lv);
    // blinking like someone alive: uneven, sometimes twice
    if (t > blinkAt + .16) blinkAt = t + (Math.random() < .18 ? .1 : rnd(2.2, 5.6));
    const b = t > blinkAt ? 1 - Math.sin((t - blinkAt) / .16 * Math.PI) * .92 : 1, X = P.lx, Y = -50 + P.ly;
    if (P.blush > .03) for (const e of [-1, 1]) { const q = g.createRadialGradient(0, 0, 0, 0, 0, 8.5); q.addColorStop(0, `rgba(255,128,160,${.95 * clamp(P.blush, 0, 1)})`); q.addColorStop(.5, `rgba(255,128,160,${.7 * clamp(P.blush, 0, 1)})`); q.addColorStop(1, 'rgba(255,128,160,0)'); g.save(); g.translate(e * 27.5 + X * .7, Y + 13.5); g.scale(1, .68); g.fillStyle = q; g.fillRect(-9, -9, 18, 18); g.restore() }
    for (const e of [-1, 1]) eye(g, e, e * 15 + X, Y, b);
    const talk = s.st == 'say' ? lv * .8 : 0; mouth(g, X * .75, Y + 17.5 + P.think * -.5, talk, t);
    // paws: a chin tapped while thinking, a hand behind the ear, typing, waving
    const tap = P.think * Math.max(0, Math.sin(t * 5.2)) * 2.5 * (Math.sin(t * 1.3) > -.2 ? 1 : 0), wave = P.wig * Math.sin(t * 11) * 8;
    paw(g, 1, P.rk, P.rx + wave + P.think * X * .6, P.ry - tap - type * Math.max(0, Math.sin(t * 13)) * 5 + Math.abs(wave) * .25);
    paw(g, -1, P.lk, P.lax + P.wig * Math.sin(t * 11 + 1) * 6, P.lay - type * Math.max(0, -Math.sin(t * 13)) * 5);
    // what he hears, right at his ear and nowhere else
    if (ear > .1) for (let i = 0; i < 2; i++) { const a = ear * clamp(lv * 2.6 - i * .45, 0, 1); if (a < .03) continue; g.strokeStyle = AGY[i ? 2 : 0]; g.globalAlpha = a; g.lineWidth = 3; g.lineCap = 'round'; g.beginPath(); g.arc(50, -66, 13 + i * 8 + lv * 3, -.95, .25); g.stroke(); g.globalAlpha = 1 }
    if (does.orbit) for (let i = 0; i < 3; i++) { const a = t * 3.4 + i * TAU / 3, z = Math.sin(a); g.save(); g.translate(Math.cos(a) * 33, -98 + z * 6); g.scale(.72 + z * .16, .72 + z * .16); shapes.spark(g); g.strokeStyle = 'rgba(14,21,48,.42)'; g.lineWidth = 2; g.stroke(); g.fillStyle = AGY[2]; g.fill(); g.restore() }
    drawBits(g, dt, does);
    g.restore();
  }
  return { s, draw, state, notice, set, kick, pull, KNOWS, AGY, get lively() { return lively }, hear: v => { s.hearTill = now + 1.6; if (v != null) s.mic = v } };
})();
