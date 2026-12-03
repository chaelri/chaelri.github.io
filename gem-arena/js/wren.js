'use strict';
/* ================= Wren lab: playable samples of the three archer story kits =================
   Open index.html?wren=A|B|C. The normal game is untouched: every patch below is inert unless
   the query names a kit. The lab starts a survival run as the archer with a fixed kit (no xp,
   no level cards), full ult charge, and only the pieces the three kit cards promise.
   It is a feel test, not final tuning: numbers get rescaled when the kit goes into story. */
const _wq = new URLSearchParams(location.search);
const WRKIT = (_wq.get('wren') || '').toUpperCase();
let WREN = null;
const WK = {
  A: { name: 'storm shot', hp: 200, slots: ['fan', 'rain'], U: { fan: 2, rain: 2, eagle: 2, nova: 2, dmg: 2, crit: 2 }, bow: {} },
  B: { name: 'the hunter', hp: 190, slots: ['snipe', 'snare'], U: { snipe: 3, pierce: 1, eagle: 3, nova: 2, dmg: 2, crit: 4 }, bow: { len: .62, cd: .12, dmg: 44 } },
  C: { name: 'the skirmisher', hp: 190, slots: ['leap', 'rain'], U: { leap: 2, rain: 2, eagle: 2, nova: 2, dmg: 2, crit: 2 }, bow: { len: .4, cd: .055, dmg: 30 } },
};
const WS = { snares: [], sid: 0, last: null, stacks: 0, shots: 0 };

/* ---- only kit B has a skill the game does not ship yet: the thorn snare ---- */
UPS.snare = ['thorn snare', 'bow skill: roots the first enemy to step in it', 3, 1, 2, 1];
ACI.snare = '<path d="M12 21V8M12 14l-5-4M12 17l5-4M6 21l1-5M18 21l-1-5M4 6l3 2M20 6l-3 2"/>';
ACD.snare = () => 7;

const thornGeo = new THREE.ConeGeometry(.09, .8, 4);
const thornMat = gemMat('#8fbf5a', '#2f4a1c', .5);
const snareRingGeo = new THREE.RingGeometry(1.5, 2.02, 40);

function wrenInit() {
  const k = WK[WREN]; if (!k) return;
  for (const key in U) U[key] = 0;
  for (const [key, v] of Object.entries(k.U)) U[key] = v;
  P.max = P.hp = k.hp; P.charge = 1; P.acd = {}; P.acdMax = {};
  P.slots = [...k.slots];
  for (const s of P.slots) U[s] = Math.max(1, U[s] || 0);
  WEAP.bow.len = k.bow.len || .5;
  WEAP.bow.cd = k.bow.cd || .09;
  WEAP.bow.dmg = k.bow.dmg || 36;
  WS.last = null; WS.stacks = 0; WS.shots = 0;
  clearSnares();
  setWeapon('bow'); renderHp(); renderActs();
}

/* ---- basics ----
   A: every third draw splits into three (peek at the game's own U.multi)
   B: every third draw always crits (the game's tumble flag is exactly "sure crit") */
{
  const _fireArrow = fireArrow;
  fireArrow = function (tgt) {
    if (!WREN) return _fireArrow.apply(this, arguments);
    WS.shots++;
    if (WREN === 'A') {
      const m = U.multi; U.multi = WS.shots % 3 === 0 ? 2 : 0;
      const r = _fireArrow.call(this, tgt);
      U.multi = m; return r;
    }
    if (WREN === 'B' && WS.shots % 3 === 0) {
      const t = P.tumble; P.tumble = true;
      const r = _fireArrow.call(this, tgt);
      P.tumble = t; return r;
    }
    return _fireArrow.call(this, tgt);
  };
}

/* ---- passives: A's steady draw, B's long-range eye ---- */
{
  const _hitEnemy = hitEnemy;
  hitEnemy = function (e, base, o) {
    if (WREN && P.weapon === 'bow' && o && o.basic && e && e.state !== 'dead') {
      if (WREN === 'A') {
        if (WS.last === e) WS.stacks = Math.min(5, WS.stacks + 1);
        else { WS.last = e; WS.stacks = 1; }
        base *= 1 + .08 * (WS.stacks - 1);
      } else if (WREN === 'B' && Math.hypot(e.x - P.x, e.z - P.z) > 8) base *= 1.2;
    }
    return _hitEnemy.call(this, e, base, o);
  };
}

/* ---- B: thorn snare, cast from the R slot ---- */
{
  const _cast = castActive;
  castActive = function (k) {
    if (WREN === 'B' && k === 'snare') {
      if (heroLocked() || !P.alive || G.paused || P.roll > 0) return;
      if ((P.acd.snare || 0) > 0) return;
      if (skBusy()) { P.qk = k; return; }
      P.acd.snare = ACD.snare(); P.acdMax.snare = P.acd.snare;
      const tg = P.tgt && P.tgt.state !== 'dead' ? P.tgt : null;
      const a = tg ? Math.atan2(tg.x - P.x, tg.z - P.z) : P.face;
      makeSnare(tg ? tg.x : P.x + Math.sin(a) * 6, tg ? tg.z : P.z + Math.cos(a) * 6);
      P.atkT = .27; P.fired = true; P.atkTgt = tg; P.p0 = poseRead();
      sfx('bow'); sfx('root');
      return;
    }
    return _cast.apply(this, arguments);
  };
}

function makeSnare(x, z) {
  const g = new THREE.Group(); g.position.set(x, 0, z);
  for (let i = 0; i < 8; i++) {
    const a = i / 8 * Math.PI * 2, m = new THREE.Mesh(thornGeo, thornMat);
    m.position.set(Math.cos(a) * 1.55, .38, Math.sin(a) * 1.55);
    m.rotation.set(rnd(-.45, .45), -a, rnd(-.55, .55));
    m.castShadow = true; g.add(m);
  }
  const ring = new THREE.Mesh(snareRingGeo,
    new THREE.MeshBasicMaterial({ color: 0x5fe08f, transparent: true, opacity: .5, side: THREE.DoubleSide, depthWrite: false }));
  ring.rotation.x = -Math.PI / 2; ring.position.y = .05; g.add(ring);
  scene.add(g);
  WS.snares.push({ g, ring, x, z, t: 0, life: 7, id: ++WS.sid });
  ringFx(x, z, 0x5fe08f, .4, 2.2, .45, .9);
}

function clearSnares() {
  for (const s of WS.snares) { scene.remove(s.g); s.ring.material.dispose(); }
  WS.snares = [];
}

function snareTick(dt) {
  for (let i = WS.snares.length - 1; i >= 0; i--) {
    const s = WS.snares[i]; s.t += dt;
    s.ring.material.opacity = .32 + .22 * Math.sin(s.t * 6);
    for (const e of enemies) {
      if (!e || e.state === 'dead' || e.state === 'spawn' || e.wrenSnare === s.id) continue;
      if (Math.hypot(e.x - s.x, e.z - s.z) < 2.1 + (e.T ? e.T.r : 0)) {
        e.wrenSnare = s.id;
        e.root = Math.max(e.root || 0, 2.4);
        hitEnemy(e, 22, { x: s.x, z: s.z, kb: 0, el: P.el, bonus: 1, kind: 'skill' });
        popNum(e.x, (e.T ? e.T.size : 1) + 2, e.z, 'snared', 'dot', '#5fe08f');
        sfx('root'); ringFx(e.x, e.z, 0x5fe08f, .3, 1.8, .4, .85);
      }
    }
    if (s.t >= s.life) { scene.remove(s.g); s.ring.material.dispose(); WS.snares.splice(i, 1); }
  }
}

/* ---- ultimates: B is deadeye, C stretches starfall so it follows the run ---- */
{
  const _nova = tryNova;
  tryNova = function () {
    if (WREN === 'B' && P.weapon === 'bow') {
      if (!P.alive || P.charge < 1 || G.paused) return;
      if (skBusy() || P.roll > 0) { P.qk = 'ULT'; return; }
      P.charge = 0; tallyStart(1); P.inv = Math.max(P.inv, 1.6);
      G.slowmo = Math.max(G.slowmo || 0, .8);
      sfx('levelUp');
      setTimeout(() => {
        if (!P.alive || WREN !== 'B' || G.paused) return;
        let b = null, bd = 1e9;
        for (const e of enemies) {
          if (!e || e.state === 'dead' || e.state === 'spawn') continue;
          const d = Math.hypot(e.x - P.x, e.z - P.z);
          if (d < bd) { bd = d; b = e; }
        }
        if (b) { P.tgt = b; P.face = Math.atan2(b.x - P.x, b.z - P.z); }
        bowSkill('snipe');
        const a = arrows[arrows.length - 1];
        if (a) a.tcrit = true;
        shake = Math.max(shake, .45); hs(.08); sfx('slam');
      }, 320);
      return;
    }
    const r = _nova.apply(this, arguments);
    if (WREN === 'C' && P.weapon === 'bow' && P.stormT > 0) P.stormT = 3.6;
    return r;
  };
}

/* ---- no xp in the lab, and every reset puts the kit back ---- */
{
  const _gain = gainXp;
  gainXp = function () { if (WREN) return; return _gain.apply(this, arguments); };
  const _reset = reset;
  reset = function (quiet) {
    const r = _reset.apply(this, arguments);
    if (WREN && G.mode === 'survival') wrenInit();
    return r;
  };
  const _step = step;
  step = function (dt) {
    const r = _step.apply(this, arguments);
    if (WREN === 'B' && !G.paused && !G.title && P.alive) snareTick(dt);
    return r;
  };
}

/* ---- a small lab strip so kits can be flipped without leaving the run ---- */
function wrenTag() {
  let el = $('wrenTag');
  if (!el) {
    el = document.createElement('div'); el.id = 'wrenTag';
    el.innerHTML = '<span>wren lab</span><em id="wrenSt"></em><a data-k="A">A</a><a data-k="B">B</a><a data-k="C">C</a><a class="q" href="./">menu</a>';
    (document.getElementById('stage') || document.body).appendChild(el);
    el.addEventListener('click', ev => {
      const a = ev.target.closest('a[data-k]'); if (!a) return;
      location.search = '?wren=' + a.dataset.k;
    });
    const st = document.createElement('style');
    st.textContent = `
#wrenTag{position:absolute;left:16px;bottom:16px;z-index:9;display:flex;align-items:center;gap:6px;
  padding:6px 8px;border-radius:14px;background:rgba(30,22,12,.78);border:1px solid rgba(245,199,107,.28);
  font:600 13px/1 Fredoka,system-ui,sans-serif;letter-spacing:.02em;color:#f6f0e1}
#wrenTag span{opacity:.6;text-transform:uppercase;font-size:11px;letter-spacing:.12em;margin:0 2px 0 4px}
#wrenTag em{margin-right:4px;font-style:normal;font-size:11px;letter-spacing:.04em;color:#f5c76b;min-width:0}
#wrenTag em:empty{display:none}
#wrenTag a{min-width:28px;height:28px;display:grid;place-items:center;border-radius:9px;
  color:#f6f0e1;text-decoration:none;background:rgba(246,240,225,.08)}
#wrenTag a:hover{background:rgba(246,240,225,.18)}
#wrenTag a.on{background:#f5c76b;color:#3a2b16}
#wrenTag a.q{font-size:11px;padding:0 8px;background:transparent;opacity:.65;text-transform:uppercase;letter-spacing:.1em}`;
    document.head.appendChild(st);
  }
  el.querySelectorAll('a[data-k]').forEach(a => a.classList.toggle('on', a.dataset.k === WREN));
  if (!wrenTag.tick) wrenTag.tick = setInterval(wrenStatus, 150);
}

/* one line of controls above the strip, gone after a few seconds */
function wrenHint() {
  if ($('wrenHint')) return;
  const say = {
    A: 'E arrow fan · R arrow rain · F starfall — every 3rd draw splits into three',
    B: 'E piercing shot · R thorn snare · F deadeye — every 3rd arrow crits',
    C: 'E backstep volley · R rain runner · F starfall — roll for a guaranteed crit',
  };
  const d = document.createElement('div');
  d.id = 'wrenHint'; d.textContent = say[WREN];
  (document.getElementById('stage') || document.body).appendChild(d);
  const st = document.createElement('style');
  st.textContent = `
#wrenHint{position:absolute;left:16px;bottom:66px;max-width:min(560px,calc(100% - 32px));z-index:9;
  padding:7px 11px;border-radius:11px;background:rgba(30,22,12,.78);border:1px solid rgba(245,199,107,.22);
  font:500 12.5px/1.35 Fredoka,system-ui,sans-serif;letter-spacing:.01em;color:#f6f0e1;
  animation:wrenHintOut .8s 12s both}
@keyframes wrenHintOut{to{opacity:0;transform:translateY(4px)}}`;
  document.head.appendChild(st);
  setTimeout(() => d.remove(), 13200);
}

/* live readout so the kit's passive is visible while you play */function wrenStatus() {
  const em = $('wrenSt'); if (!em || !WREN) return;
  let t = '';
  if (WREN === 'A') {
    t = `split in ${3 - WS.shots % 3}`;
    if (WS.stacks > 1) t += ` · steady ×${WS.stacks}`;
  } else if (WREN === 'B') {
    t = `crit in ${3 - WS.shots % 3}`;
    t += (P.acd.snare || 0) > 0 ? ` · snare ${Math.ceil(P.acd.snare)}s` : ' · snare ready';
  } else if (WREN === 'C') {
    t = P.tumble ? 'tumble charged' : `roll ${P.rollCD > 0 ? Math.ceil(P.rollCD) + 's' : 'ready'}`;
  }
  if (em.textContent !== t) em.textContent = t;
}

function wrenBoot() {
  if (!WK[WRKIT]) return;
  WREN = WRKIT;
  G.cls = 'bow'; SV.s.sel.char = 'bow'; SV.ro = true; // a lab never writes the save
  G.mode = 'survival';
  startGame();
  wrenInit();
  wrenTag();
  wrenHint();
  window.WRENLAB = { get kit() { return WREN; }, get state() { return WS; }, WK, P, U, WEAP };
}

if (WK[WRKIT]) window.addEventListener('load', () => setTimeout(wrenBoot, 120), { once: true });
