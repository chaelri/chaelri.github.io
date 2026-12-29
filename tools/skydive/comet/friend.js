// One friend for one AI's chats: Spark for Claude, Star for Gemini (Charlie's picks, 2026-12-28). Comet's face and feelings on a body of their own.
// The window is 720 x 290 (friends.swift); the middle of the friend is at (360, 220).
const post = o => window.webkit?.messageHandlers.friend.postMessage(o), $ = i => document.getElementById(i), TAU = Math.PI * 2;
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), back = u => (u = clamp(u), 1 + 2.7 * (u - 1) ** 3 + 1.7 * (u - 1) ** 2);
const ai = location.hash == '#gemini' ? 'gemini' : 'claude', X = 360, Y = 220, K = .56;
const lin = (g, a, b, ...c) => { const q = g.createLinearGradient(...a, ...b); c.forEach((v, i) => q.addColorStop(i / (c.length - 1), v)); return q };
const rad = (g, x, y, r, ...c) => { const q = g.createRadialGradient(x, y, 0, x, y, r); c.forEach((v, i) => q.addColorStop(i / (c.length - 1), v)); return q };
const shine = (g, x, y, w, h) => { g.fillStyle = 'rgba(255,255,255,.42)'; g.beginPath(); g.ellipse(x, y, w, h, -.65, 0, TAU); g.fill() };
const LOOK = {
  claude: { name: 'Claude', arm: '#EC8E66', c: ['#E07E5C', '#F2A25F', '#FFD2B0', '#D9694B'], p: ['#FFBE98', '#FFCBA8'], body(g, t) {
    g.fillStyle = rad(g, -14, -72, 92, '#FFC59B', '#F08C64', '#D05F3C'); g.beginPath();
    for (let i = 0; i < 180; i++) { const a = i / 180 * TAU, n = Math.round(a / TAU * 9) % 9, r = 36 + (19 + Math.sin(t * 2 + n * 2.1) * 2) * Math.pow((1 + Math.cos(9 * a)) / 2, 1.25), b = a - TAU / 4 + Math.sin(t * .7) * .05; g.lineTo(Math.cos(b) * r, -50 + Math.sin(b) * r) }
    g.closePath(); g.fill(); shine(g, -17, -74, 8, 4) } },
  gemini: { name: 'Gemini', arm: '#4F86F4', c: ['#2F7BF6', '#6A5CF0', '#8FD6FF', '#1FA0F0'], p: ['#9CC8FF', '#9CC8FF'], body(g, t) {
    const R = 58 + Math.sin(t * 1.8) * 1.5, k = .2; g.save(); g.translate(0, -50); g.rotate(Math.sin(t * 1.1) * .05); g.beginPath();
    for (let i = 0; i < 4; i++) { const a = i * TAU / 4 - TAU / 4, b = a + TAU / 4, m = a + TAU / 8; if (!i) g.moveTo(Math.cos(a) * R, Math.sin(a) * R); g.quadraticCurveTo(Math.cos(m) * R * k * 1.414, Math.sin(m) * R * k * 1.414, Math.cos(b) * R, Math.sin(b) * R) }
    g.closePath(); g.fillStyle = g.strokeStyle = lin(g, [-38, -46], [36, 46], '#9ADCFF', '#4B8DF8', '#5F62EE'); g.lineWidth = 15; g.lineJoin = 'round'; g.stroke(); g.fill(); g.restore(); shine(g, -8, -86, 6, 3) } } }[ai];
const face = makeFace(LOOK); face.s.boxed = true; face.state('idle');
const EASY = { lid: 0, slant: 0, brow: 0, browA: 0, mouth: .7, mw: 4.6 };   // busy, but not cross

let chats = [], born = 0, gone = 0, isOpen = false, pillX = 188, mood = '', again = 0;
const main = () => chats.find(c => c.state == 'waiting') || chats.find(c => c.state == 'working') || chats[0];
const clock = s => { s = Math.max(0, Math.floor(s)); const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60; return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(s % 60).padStart(2, '0') };
const TONE = { working: '#8DB2FF', waiting: '#FFC45C', done: '#5FD68A', hello: '#8DB2FF' }, says = c => c.state == 'hello' ? LOOK.name : c.state == 'working' ? clock(Date.now() / 1000 - c.since) : c.state == 'waiting' ? 'Needs you' : 'Done';
const esc = t => String(t ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;');
function fill() {
  const h = `<b>${LOOK.name}</b>` + chats.slice(0, 4).map(c => `<div class="row"><span>${esc(c.name)}</span><i style="color:${TONE[c.state]}">${says(c)}</i></div>`).join(''), P = $('p');
  if (h != P.was) P.innerHTML = P.was = h; P.style.left = pillX + 'px'; P.classList.toggle('on', isOpen);
  const H = P.offsetHeight, k = [H, isOpen, pillX] + ''; if (k != fill.was) { fill.was = k; post({ t: 'pill', x: pillX, y: 290 - 118 - H, w: 344, h: H, on: isOpen, tip: Math.max(24, Math.min(320, X - pillX)) }) } }

// ---- called by friends.swift
const show = l => { chats = l; fill() }, come = () => { born = performance.now(); gone = 0; mood = ''; face.set('happy', 2) }, leave = () => { if (born && !gone) { gone = performance.now(); open(false) } };
const open = (on, px) => { isOpen = on; if (px !== undefined) pillX = px; fill() };

const g = $('c').getContext('2d'); let last = 0;
function chip() {
  const c = main(); if (!c) return; const text = says(c); g.font = '700 13px ui-rounded,-apple-system,system-ui'; const w = Math.round(g.measureText(text).width) + 40;
  g.save(); g.translate(X - w / 2, Y + 34); g.beginPath(); g.roundRect(0, 0, w, 26, 13); g.fillStyle = 'rgba(20,20,24,.9)'; g.fill(); g.strokeStyle = 'rgba(255,255,255,.16)'; g.lineWidth = 1; g.stroke();
  g.fillStyle = TONE[c.state]; g.beginPath(); g.arc(16, 13, 4, 0, TAU); g.fill(); g.fillStyle = '#fff'; g.textBaseline = 'middle'; g.fillText(text, 27, 13.5); g.restore();
  if (chats.length > 1) { g.save(); g.beginPath(); g.arc(X + 30, Y - 32, 12, 0, TAU); g.fillStyle = '#fff'; g.fill(); g.fillStyle = '#14151c'; g.font = '700 14px ui-rounded,system-ui'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(chats.length, X + 30, Y - 31.5); g.restore() } }
function frame(now) {
  requestAnimationFrame(frame); if (!born) return; const c = main(), calm = c?.state != 'working' && !isOpen && now - born > 3000; if (now - last < (calm ? 48 : 14)) return;
  const dt = Math.min(.1, (now - last) / 1000), t = now / 1000; last = now; g.setTransform(2, 0, 0, 2, 0, 0); g.clearRect(0, 0, 720, 290);
  const away = gone ? (now - gone) / 1000 : 0; if (away > .45) { born = 0; gone = 0; post({ t: 'gone' }); return }
  const st = c?.state; if (st && (st != mood || (st != 'working' && now > again))) { const fresh = st != mood; mood = st; again = now + 5200; if (fresh) { face.state(st == 'working' ? 'work' : 'idle'); face.s.pose = st == 'working' ? EASY : null } if (st == 'done') face.set('joy', 3); if (st == 'waiting' || st == 'hello') face.set('hello', 5) }
  const u = gone ? 1 - clamp(away / .45) : back((now - born) / 600), hop = gone || now - born > 700 ? 0 : Math.abs(Math.sin((now - born) / 700 * Math.PI * 2)) * 18;
  g.fillStyle = 'rgba(20,10,30,.24)'; g.beginPath(); g.ellipse(X, Y + 29, 24 * clamp(u), 4.5 * clamp(u), 0, 0, TAU); g.fill();
  g.save(); g.translate(X, Y - hop + Math.sin(t * 2.2 + (ai == 'gemini' ? 2 : 0)) * 1.4); g.scale(K * u, K * u); face.draw(g, t, dt); g.restore();
  if (!gone && now - born > 500 && !isOpen) chip() }
requestAnimationFrame(frame); setInterval(() => { if (born && !gone) fill() }, 1000); post({ t: 'ready' });
