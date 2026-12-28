// Comet's partner: Builder, in a drop that pinches off Comet and fills up as the job moves (Charlie's pick, 2026-12-28).
// His own window, 600 x 240, behind Comet's. Comet's middle is at x 60 (partner on his right) or 540 (on his left), y 130.
const post = o => window.webkit?.messageHandlers.partner.postMessage(o), $ = i => document.getElementById(i), TAU = Math.PI * 2;
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), lerp = (a, b, u) => a + (b - a) * u, E = u => (u = clamp(u), u * u * (3 - 2 * u)), back = u => (u = clamp(u), 1 + 2.7 * (u - 1) ** 3 + 1.7 * (u - 1) ** 2);
function hat(g) {
  g.save(); g.beginPath(); g.moveTo(-33, -78); g.bezierCurveTo(-31.7, -114, 31.7, -114, 33, -78); g.quadraticCurveTo(0, -71, -33, -78); g.closePath();
  const q = g.createLinearGradient(-26, -108, 28, -74); q.addColorStop(0, '#FFE27A'); q.addColorStop(.5, '#FBBC04'); q.addColorStop(1, '#D98E00'); g.fillStyle = q; g.fill();
  g.beginPath(); g.moveTo(-7, -76); g.bezierCurveTo(-8, -100, -6, -105, 0, -106); g.bezierCurveTo(6, -105, 8, -100, 7, -76); g.closePath(); g.fillStyle = '#FFD84F'; g.fill(); g.strokeStyle = 'rgba(140,84,0,.45)'; g.lineWidth = 1.2; g.stroke();
  g.beginPath(); g.moveTo(-41, -78); g.quadraticCurveTo(0, -74, 41, -78); g.quadraticCurveTo(43, -72, 38, -70); g.quadraticCurveTo(0, -60, -38, -70); g.quadraticCurveTo(-43, -72, -41, -78); g.fillStyle = '#E59F00'; g.fill();
  g.beginPath(); g.ellipse(-17, -95, 7, 3.2, -.7, 0, TAU); g.fillStyle = 'rgba(255,255,255,.6)'; g.fill(); g.restore() }
const mate = makeFace({ c: ['#9B7BEA', '#F07BC0', '#D9CCFF', '#7C9BFF'], c5: '#B06BE0', p: ['#C9A8FF', '#A9BEFF'], wear: hat }), WATER = '165,133,240', R = 44, CY = 130, BY = 104;
mate.s.boxed = true; mate.state('idle');

let dir = 1, bx = 216, list = [], t0 = -1, gone = 0, isOpen = false, p = 0, did = {}, mood = '', again = 0, eta = null, etaAt = 0;
const home = () => dir > 0 ? 60 : 540, place = () => home() + dir * 156, main = () => list.find(j => j.total && j.state == 'running') || list.find(j => j.total) || list[0];
const tone = s => s == 'done' ? '#5FD68A' : s == 'failed' ? '#FFB35C' : '#8DB2FF', share = j => j?.total ? clamp(j.done / j.total) : j?.state == 'done' ? 1 : null;
const clock = j => { const s = Math.max(0, Math.floor(((j.t1 || Date.now()) - j.t0) / 1000)), h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60; return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(s % 60).padStart(2, '0') };
const esc = t => String(t ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'), size = n => n >= 1e9 ? (n / 1e9).toFixed(1) + ' GB' : Math.round(n / 1e6) + ' MB';
// a camera saves a small copy next to each video (.LRF): the two count as one
function parts(j) { const m = new Map(); for (const [n, z, d] of j.files || []) { const k = n.replace(/\.\w+$/, ''), c = m.get(k) || { z: 0, d: 0 }; c.z += z; c.d += d; m.set(k, c) } const l = [...m.values()]; return l.length > 1 && l.length <= 24 ? l : null }
function left(j) { // the speed jumps around, the time shown should not
  if (!j.bps || !j.total) return ''; const s = (j.total - j.done) / j.bps, now = Date.now(); eta = eta == null || now - etaAt > 20000 ? s : lerp(eta - (now - etaAt) / 1000, s, .06); etaAt = now;
  const m = Math.max(1, Math.round(eta / 60)); return m < 60 ? `${m} min left` : `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ''} left` }
function fill() {
  const j = main(); if (!j) return; const q = share(j), c = tone(j.state), l = parts(j), video = (j.files || []).some(f => /\.(mp4|mov|mkv)$/i.test(f[0])), at = l ? l.findIndex(x => x.d < x.z) + 1 : 0, time = j.state == 'running' ? left(j) : '';
  const say = j.state != 'running' ? j.error || j.doing : l && at ? `${video ? 'Video' : 'File'} ${at} of ${l.length}${time ? ', ' + time : ''}` : [j.doing, time].filter(Boolean).join(', ');
  const rest = list.filter(x => x != j), h = `<b>${esc(j.label)}${j.to ? ' to ' + esc(j.to.replace('Google ', '')) : ''}</b><div class="n"><strong>${j.total ? Math.floor(q * 100) + '%' : clock(j)}</strong><span>${j.total ? j.unit ? j.state == 'running' ? clock(j) + ' so far' : 'took ' + clock(j) : `${size(j.done)} of ${size(j.total)}` : j.state == 'running' ? 'so far' : ''}</span></div>`
    + (q == null ? `<div class="bar go"><i><u style="background:${c}"></u></i></div>` : `<div class="bar">${(l || [{ z: 1, d: q }]).map(x => `<i style="flex:${l ? (x.z / j.total * 100 + 2).toFixed(1) : 1}"><u style="width:${(x.z ? x.d / x.z * 100 : 100).toFixed(1)}%;background:${x.d >= x.z ? '#5FD68A' : c}"></u></i>`).join('')}</div>`)
    + `<div class="s">${esc(String(say).replace(/[`*]/g, ''))}</div>` + (rest.length ? `<div class="s">Also: ${esc(rest.map(x => x.label).join(', '))}</div>` : '');
  const P = $('p'); if (h != P.was) { const go = P.querySelector('.go'); P.was = h; if (go && q == null) { const n = document.createElement('div'); n.innerHTML = h; n.querySelector('.go').replaceWith(go); P.replaceChildren(...n.childNodes) } else P.innerHTML = h }   // the moving bar goes on without a jump
  P.className = (dir < 0 ? 'left' : '') + (isOpen ? ' on' : ''); const w = 432, H = P.offsetHeight, x = dir > 0 ? place() - 60 : place() + 60 - w, y = clamp(BY - H / 2, 2, 238 - H); P.style.left = x + 'px'; P.style.top = y + 'px'; const k = [x, y, w, H, isOpen] + ''; if (k != fill.was) { fill.was = k; post({ t: 'pill', x, y, w, h: H, on: isOpen, tip: place() - x }) } }

// ---- called by partner.swift
const jobs = l => { list = l; if (l.length) fill() }, side = (d, snap) => { if (d == dir) return; dir = d; if (t0 < 0 || snap) bx = place(); if (list.length) fill() };
const split = d => { side(d); bx = place(); t0 = performance.now(); gone = 0; p = 0; did = {}; mood = ''; eta = null; mate.s.pose = null }, leave = () => { if (t0 >= 0 && !gone) { gone = performance.now(); open(false) } };
const open = on => { isOpen = on; fill(); $('p').classList.toggle('on', on) };
const once = (k, f) => { if (!did[k]) { did[k] = 1; f() } };

const g = $('c').getContext('2d'); let last = 0, wiped = true;
function chip(x, y, j) {
  const w = 100, q = share(j); g.save(); g.translate(x - w / 2, y); g.beginPath(); g.roundRect(0, 0, w, 26, 13); g.fillStyle = 'rgba(20,20,24,.9)'; g.fill(); g.strokeStyle = 'rgba(255,255,255,.16)'; g.lineWidth = 1; g.stroke();
  g.beginPath(); g.roundRect(12, 10, 38, 6, 3); g.fillStyle = 'rgba(255,255,255,.24)'; g.fill(); g.fillStyle = tone(j.state); g.beginPath();
  if (q == null) { const u = .5 - .5 * Math.cos(performance.now() / 480); g.roundRect(12 + u * 24, 10, 14, 6, 3) } else g.roundRect(12, 10, Math.max(6, 38 * p), 6, 3); g.fill();
  g.font = '700 13px ui-rounded,-apple-system,system-ui'; g.textAlign = 'right'; g.textBaseline = 'middle'; g.fillStyle = '#fff'; g.fillText(j.total ? Math.floor(p * 100 + 1e-6) + '%' : clock(j), w - 10, 13.5); g.restore() }
function frame(now) {
  requestAnimationFrame(frame); if (t0 < 0) { if (!wiped) { g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, 1200, 480); wiped = true } return }
  const T = (now - t0) / 1000, j = main(), calm = T > 3.2 && !gone && !isOpen && Math.abs(bx - place()) < 1; if (now - last < (calm ? 48 : 14)) return;   // an upload can take hours: resting is cheap
  const dt = Math.min(.1, (now - last) / 1000), t = now / 1000; last = now; wiped = false; g.setTransform(2, 0, 0, 2, 0, 0); g.clearRect(0, 0, 600, 240);
  const away = gone ? (now - gone) / 1000 : 0; if (away > .75) { t0 = -1; gone = 0; post({ t: 'gone' }); return }
  const q = share(j) ?? .46 + Math.sin(t * .8) * .05; p = T > 1.9 ? lerp(p, q, 1 - Math.exp(-dt * 5)) : 0; if (Math.abs(p - q) < .004) p = q;
  bx = lerp(bx, place(), 1 - Math.exp(-dt * 9));
  const cx = home(), u = gone ? 1 - E(away / .6) : E((T - .7) / .95), x = lerp(cx + 6 * dir, bx, u), y = lerp(CY, BY, u), r = gone ? lerp(10, R, u) : lerp(12, R, back((T - .7) / 1.2)); if (!gone && T < .7) return;
  if (!gone && T > 1.6) once('snap', () => { mate.kick(-90, -3); mate.set('surprised', .9) });
  if (j && T > 2.6 && (mood != j.state || now > again)) { mood = j.state; again = now + 5200; if (mood == 'done') mate.set('joy', 3); else if (mood == 'failed') mate.set('worried', 5) }
  if (u < .93) { // the neck between them; it starts under Comet, whose window is on top
    const n = lerp(26, 2.5, u / .93), a = cx + 14 * dir, m = (a + x) / 2, my = (CY + y) / 2, w = g.createLinearGradient(cx + 24 * dir, 0, x, 0); w.addColorStop(0, '#5B8CF2'); w.addColorStop(1, `rgb(${WATER})`); g.fillStyle = w;
    g.beginPath(); g.moveTo(a, CY - 20); g.quadraticCurveTo(m, my - n, x, y - r * .8); g.lineTo(x, y + r * .8); g.quadraticCurveTo(m, my + n, a, CY + 28); g.closePath(); g.fill() }
  const wob = 1 + (gone ? 0 : .07 * Math.exp(-Math.max(0, T - 1.6) * 4) * Math.sin(T * 26)); g.save(); g.translate(x, y); g.scale(wob, 2 - wob); g.beginPath(); g.arc(0, 0, r, 0, TAU); g.save(); g.clip();
  const f = T < 1.6 ? 1 : lerp(1, .06 + p * .9, E((T - 1.6) / .7)), lv = r - f * 2 * r, wave = (o, a) => { g.beginPath(); g.moveTo(-r, r); for (let i = -r; i <= r; i += 4) g.lineTo(i, lv + Math.sin(i * .09 + t * 2.6 + o) * (f > .97 ? 0 : 2.6)); g.lineTo(r, lv); g.lineTo(r, r); g.closePath(); g.fillStyle = `rgba(${WATER},${a})`; g.fill() };
  g.fillStyle = 'rgba(18,20,34,.72)'; g.fillRect(-r, -r, 2 * r, 2 * r); wave(1.7, .62);
  if (T > 1.2) { const k = .56 * back((T - 1.2) / .5) * r / R; g.save(); g.translate(0, lerp(35, 17, clamp(f * 2.4)) * r / R - 36.8 * k + Math.sin(t * 2.2) * 1.4); g.rotate(Math.sin(t * 1.7) * .06); g.scale(.8 * k, .8 * k); mate.draw(g, t, dt); g.restore() }
  wave(0, .3); g.restore();
  const s = g.createRadialGradient(-r * .4, -r * .5, r * .1, 0, 0, r); s.addColorStop(0, 'rgba(255,255,255,.34)'); s.addColorStop(.4, 'rgba(255,255,255,.03)'); s.addColorStop(.86, 'rgba(255,255,255,.04)'); s.addColorStop(1, 'rgba(255,255,255,.4)'); g.fillStyle = s; g.beginPath(); g.arc(0, 0, r, 0, TAU); g.fill();
  g.strokeStyle = 'rgba(14,21,48,.35)'; g.lineWidth = 3; g.stroke(); g.strokeStyle = 'rgba(255,255,255,.7)'; g.lineWidth = 1.4; g.stroke();   // the dark edge keeps it readable over a white page
  g.strokeStyle = 'rgba(255,255,255,.85)'; g.lineWidth = 4; g.lineCap = 'round'; g.beginPath(); g.arc(0, 0, Math.max(1, r - 8), -2.55, -2.05); g.stroke(); g.restore();
  if (j && T > 1.9 && !isOpen && !gone) { g.globalAlpha = E((T - 1.9) / .3); chip(x, y + R + 10, j); g.globalAlpha = 1 } }
requestAnimationFrame(frame); setInterval(() => { if (t0 >= 0 && !gone) fill() }, 1000); post({ t: 'ready' });
