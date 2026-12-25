'use strict';
/* Wren's Hunter kit is active when she is selected in story or survival.
   ?wren=A|B|C remains an isolated, read-only kit lab with a charged ultimate.
   The Hunter's numbers are provisional and still need play balancing. */
const _wq = new URLSearchParams(location.search);
const WRKIT = (_wq.get('wren') || '').toUpperCase();
let WREN = null;
const WR_BOW_BASE={len:WEAP.bow.len,cd:WEAP.bow.cd,dmg:WEAP.bow.dmg};
const WK = {
  A: { name: 'storm shot', hp: 200, slots: ['fan', 'rain'], U: { fan: 2, rain: 2, eagle: 2, nova: 2, dmg: 2, crit: 2 }, bow: {} },
  B: { name: 'the hunter', hp: 100, slots: ['snipe', 'snare'], U: { snipe: 1, pierce: 1, eagle: 2, nova: 1, dmg: 0, crit: 2 }, bow: { len: .62, cd: .12, dmg: 30 } },
  C: { name: 'the skirmisher', hp: 190, slots: ['leap', 'rain'], U: { leap: 2, rain: 2, eagle: 2, nova: 2, dmg: 2, crit: 2 }, bow: { len: .4, cd: .055, dmg: 30 } },
};
const WS = { snares: [], sid: 0, last: null, stacks: 0, shots: 0, roots: [] };
/* Wren's root: faceted wood, green bark and black silhouettes, in the game's gem style. */
const wrWood=gemMat('#79a85d','#294b30',.55),wrLeaf=gemMat('#b0d77c','#4d813b',.7);
const wrSegGeo=new THREE.CylinderGeometry(.16,.23,1,5),wrThornGeo=new THREE.ConeGeometry(.22,.94,5);
function wrOutlined(geo,mat,w=.045){const m=new THREE.Mesh(geo,mat);addHull(m,w,OL_BLACK);return m}
function wrDropBind(){if(!WS.bind)return;for(const o of [...WS.bind.branches,...WS.bind.thorns.flat()])scene.remove(o);WS.bind=null}
function wrDispose(g){if(!g)return;scene.remove(g);g.traverse(o=>{if(o.isMesh){o.geometry.dispose();if(o.material)o.material.dispose()}})}
function wrClear(){if(WS.cine)P.lockT=0;wrDropBind();for(const r of WS.roots)r.target.g.remove(r.group);WS.roots=[];if(WS.cine){G.noAttack=WS.cine.oldNoAttack;wrDispose(WS.cine.charge);wrDispose(WS.cine.tele);WS.cine=null}cinBars(false)}
function wrRoot(e){
 const group=new THREE.Group(),r=Math.max(.55,e.T.r||.7),h=Math.max(.9,e.T.size||1);
 for(let j=0;j<7;j++){
  const a=j*Math.PI*2/7,base=new THREE.Vector3(Math.cos(a)*r*1.5,.03,Math.sin(a)*r*1.5),tip=new THREE.Vector3(Math.cos(a)*r*.78,h*(.8+(j%3)*.18),Math.sin(a)*r*.78),dir=tip.clone().sub(base);
  const branch=wrOutlined(wrSegGeo,wrWood,.05);branch.position.copy(base).add(tip).multiplyScalar(.5);branch.scale.set(1,dir.length(),1);branch.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),dir.normalize());group.add(branch);
  const thorn=wrOutlined(wrThornGeo,j%2?wrLeaf:wrWood,.04);thorn.position.copy(tip);thorn.quaternion.copy(branch.quaternion);thorn.scale.setScalar(1.14);group.add(thorn);
 }
 group.scale.y=.01;e.g.add(group);WS.roots.push({target:e,group,t:0,life:2.4});e.root=Math.max(e.root||0,2.4);ringFx(e.x,e.z,0x7cac65,.3,r*1.8,.35,.6);
 const isMe=e.g===hero.g,ref=isMe?P:e,vis=G.mode!=='royale'||(brNear(e.x,e.z)&&(isMe||e.g.visible));
 if(vis&&G.time-(ref.rootPopT??-9)>.6){ref.rootPopT=G.time;popNum(e.x,KA.ult?1.8:(G.mode==='royale'?3.15:Math.max(3.15,h*1.3+1.4)),e.z,'rooted','say')}
}
/* ---- only kit B has a skill the game does not ship yet: the thorn snare ---- */
UPS.snare = ['binding root', 'send a thorny vine that damages and roots an enemy', 3, 1, 2, 1];
ACI.snare = '<path d="M12 21V8M12 14l-5-4M12 17l5-4M6 21l1-5M18 21l-1-5M4 6l3 2M20 6l-3 2"/>';
ACD.snare = () => 7;

const thornGeo = new THREE.ConeGeometry(.09, .8, 4);
const thornMat = gemMat('#8fbf5a', '#2f4a1c', .5);
const snareRingGeo = new THREE.RingGeometry(1.5, 2.02, 40);

function wrenInit() {
  const k = WK[WREN]; if (!k) return;
  for (const key in U) U[key] = 0;
  for (const [key, v] of Object.entries(k.U)) U[key] = v;
  P.max = P.hp = k.hp; hpGhost=P.hp; P.charge = WK[WRKIT] ? 1 : 0; P.acd = {}; P.acdMax = {};
  P.slots = [...k.slots];
  for (const s of P.slots) U[s] = Math.max(1, U[s] || 0);
  WEAP.bow.len = k.bow.len || .5;
  WEAP.bow.cd = k.bow.cd || .09;
  WEAP.bow.dmg = k.bow.dmg || 36;
  WS.last = null; WS.stacks = 0; WS.shots = 0;
  wrClear(); clearSnares();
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
      } else if (WREN === 'B') {
        if (Math.hypot(e.x - P.x, e.z - P.z) > 8) base *= 1.1;
        /* passive focus: every monster keeps its own count (the arrows pierce), the fifth bursts into everything beside it */
        if (!e.isRock) {
          const n = e.wrFocus = (e.wrFocus || 0) + 1; WS.stacks = n;
          base *= 1 + .08 * (n - 1);
          if (n >= 5) { e.wrFocus = WS.stacks = 0; WS.burst = e; base *= 1.8; }
          else if (n > 1) popNum(e.x, (e.T.size || 1) + 2.4, e.z, 'focus ' + n, 'dot', '#8ff4ff');
        }
      }
    }
    const b = WS.burst; WS.burst = null;
    if (b) {
      const bx = b.x, bz = b.z;
      popNum(bx, (b.T.size || 1) + 2.4, bz, 'focus burst!', 'dot', '#F5C76B'); ringFx(bx, bz, 0x8ff4ff, .3, 3.4, .4, .95); ringFx(bx, bz, 0xf5c76b, .2, 2.4, .3, .9); shake = Math.max(shake, .35); sfx('nova');
      for (const n of [...enemies]) if (n !== b && n.state !== 'spawn' && n.state !== 'dead' && Math.hypot(n.x - bx, n.z - bz) < 3.4 + n.T.r) _hitEnemy.call(this, n, base * .6, { x: bx, z: bz, kb: 6, el: o.el, kind: 'skill' });
    }
    if (o && o.kind === 'bow' && base >= 1000 && e) {
      ringFx(e.x, e.z, 0xffdb7b, .5, 3.8, .4, .95); ringFx(e.x, e.z, 0xffffff, .3, 2.4, .25, .9);
      streakFx(e.x, 1.2, e.z, P.face + .6, 4.6, { life: .4, w: 1.5 }); streakFx(e.x, 1.2, e.z, P.face - .6, 4.6, { life: .4, w: 1.5 });
      for (let i = 0; i < 8; i++) trail(e.x + rnd(-.8, .8), rnd(.6, 1.8), e.z + rnd(-.8, .8), 'gold', .6, 1.6);
      shake = Math.max(shake, .65); hs(.14); sfx('nova');
    }
    return _hitEnemy.call(this, e, base, o);
  };
}

/* ---- B: thorn snare, cast from the R slot ---- */
{
  const _cast = castActive;
  castActive = function (k) {
    if (WREN === 'B' && varBase(k) === 'snare') {
      if (WS.cine || heroLocked() || !P.alive || G.paused || P.roll > 0) return;
      if ((P.acd[k] || 0) > 0) return;
      const vr = isVarKey(k) || (!P.slots.includes('snare+') && skv(P, 'bow'));
      if (vr) { P.acd[k] = ACD.snare() * CDM(); P.acdMax = P.acdMax || {}; P.acdMax[k] = P.acd[k]; vrTrap(P, P.x, P.z); sfx('root'); if (MP.on) netSend({ vt: [R2(P.x), R2(P.z)] }); return; }
      let tg=null,distance=Infinity;
      for(const enemy of enemies){
        if(enemy.state==='dead'||enemy.state==='spawn')continue;
        const d=Math.hypot(enemy.x-P.x,enemy.z-P.z);
        if(enemy===P.lock){tg=enemy;break}
        if(d<distance){distance=d;tg=enemy}
      }
      if(!tg)return;
      wrDropBind();
      P.acd[k]=ACD.snare()*CDM();
      P.acdMax=P.acdMax||{};P.acdMax[k]=P.acd[k];
      WS.bind={...wrVine(P.x,P.z,tg.x,tg.z),tg,el:P.el};
      sfx('root');
      return;
    }
    return _cast.apply(this, arguments);
  };
}

/* the vine itself, shared with the rivals' Wren (js/royale-kits.js) */
function wrVine(x,z,tx,tz){
  const d=Math.hypot(tx-x,tz-z),piece=(geometry,mat)=>{const m=wrOutlined(geometry,mat,.055);m.visible=false;scene.add(m);return m};
  const branches=Array.from({length:Math.round(clamp(d/1.35,5,18))},()=>piece(wrSegGeo,wrWood));
  return{t:0,start:new THREE.Vector3(x,.18,z),branches,thorns:branches.map((_,i)=>[piece(wrThornGeo,wrLeaf),piece(wrThornGeo,i%2?wrLeaf:wrWood)]),flight:clamp(d/45,.20,.46)};
}
function wrVineDrop(b){for(const o of [...b.branches,...b.thorns.flat()])scene.remove(o)}
/* returns 'hit' on the frame it arrives, 'done' once it has faded */
function wrVineTick(b,dt,tx,tz){
  b.t+=dt;
  const fade=1-clamp((b.t-b.flight)/.18);
  if(fade<=0)return b.hit?'done':(b.hit=true,'hit');
  const progress=clamp(b.t/b.flight),dest=new THREE.Vector3(tx,.20,tz);
  const delta=dest.clone().sub(b.start),length=delta.length();
  const side=new THREE.Vector3(-delta.z,0,delta.x).normalize(),up=new THREE.Vector3(0,1,0);
  const count=b.branches.length,width=clamp(length*.11,.30,1.18);
  function point(i){
    const u=i/count;
    return b.start.clone().lerp(dest,u).addScaledVector(side,i%2?-width*Math.sin(Math.PI*u):width*Math.sin(Math.PI*u)).addScaledVector(up,.25*Math.sin(Math.PI*u));
  }
  for(const [i,branch] of b.branches.entries()){
    const a=point(i),z=point(i+1),grow=clamp(progress*count-i);
    const tip=a.clone().lerp(z,grow),direction=tip.clone().sub(a);
    branch.visible=grow>0;
    branch.position.copy(a).add(tip).multiplyScalar(.5);
    branch.scale.set(fade,Math.max(.01,direction.length()),fade);
    if(grow>0)branch.quaternion.setFromUnitVectors(up,direction.normalize());
    for(const [j,thorn] of b.thorns[i].entries()){
      const sign=j===0?-1:1,spread=side.clone().multiplyScalar(sign*.72).addScaledVector(up,.75+j*.15);
      thorn.visible=grow>.46;
      thorn.position.copy(a).lerp(tip,.62+j*.21).addScaledVector(spread,.17);
      thorn.scale.setScalar(easeOut(grow)*fade);
      thorn.quaternion.setFromUnitVectors(up,spread.normalize());
    }
  }
  if(progress>=1&&!b.hit){b.hit=true;return 'hit'}
  return '';
}
function wrBindTick(dt){
  const b=WS.bind,target=b.tg;
  if(!b.hit&&(target.state==='dead'||!enemies.includes(target))){wrDropBind();return}
  const r=wrVineTick(b,dt,target.x,target.z);
  if(r==='done'){wrDropBind();return}
  if(r==='hit'){
    hitEnemy(target,48,{x:b.start.x,z:b.start.z,kb:0,el:b.el,bonus:1,kind:'skill'});
    if(target.state!=='dead'&&!(G.mode==='royale'&&brInvul(target)))wrRoot(target);
    sfx('root');
  }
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
    if (s.trap && !vrTrapTick(s)) { s.ring.material.opacity = .3 + .15 * Math.sin(s.t * 4); continue; }
    if (s.trap) { scene.remove(s.g); s.ring.material.dispose(); WS.snares.splice(i, 1); continue; }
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
      if (WS.cine || !P.alive || P.charge < 1 || G.paused) return;
      if (skBusy() || P.roll > 0) { P.qk = 'ULT'; return; }
      P.charge=0;if(G.mode!=='royale')P.inv=Math.max(P.inv,2.0);P.lockT=Math.max(P.lockT||0,.95);P.atkT=-1;
      const face=P.aimPt?Math.atan2(P.aimPt.x-P.x,P.aimPt.z-P.z):(P.lock&&P.lock.state!=='dead'&&P.lock.state!=='spawn')?Math.atan2(P.lock.x-P.x,P.lock.z-P.z):(P.tgt&&P.tgt.state!=='dead'&&P.tgt.state!=='spawn')?Math.atan2(P.tgt.x-P.x,P.tgt.z-P.z):P.face;
      P.face=face;
      const charge=new THREE.Group(),orb=new THREE.Mesh(new THREE.IcosahedronGeometry(.18,1),new THREE.MeshBasicMaterial({color:0xffe59b}));const halo=new THREE.Mesh(new THREE.TorusGeometry(.32,.03,6,32),new THREE.MeshBasicMaterial({color:0xffca4d}));charge.add(orb,halo);charge.visible=false;scene.add(charge);
      const tele=new THREE.Group(),tMat=new THREE.MeshBasicMaterial({color:0xffd66b,transparent:true,opacity:.35,depthWrite:false,side:THREE.DoubleSide}),l1=new THREE.Mesh(new THREE.PlaneGeometry(.12,26),tMat),l2=new THREE.Mesh(new THREE.PlaneGeometry(.12,26),tMat);
      l1.rotation.x=l2.rotation.x=-Math.PI/2;l1.position.set(-.9,.08,13);l2.position.set(.9,.08,13);tele.add(l1,l2);tele.userData={l1,l2,tMat};tele.position.set(P.x,0,P.z);tele.rotation.y=face;scene.add(tele);
      WS.cine={t:0,fired:false,charge,orb,halo,tele,face,drawDur:.65,totalDur:1.25,oldNoAttack:G.noAttack};G.noAttack=true;cinBars(true);sfx('levelUp');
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
  gainXp = function () { if (WREN && (G.mode==='story' || WK[WRKIT])) return; return _gain.apply(this, arguments); };
  const _reset = reset;
  reset = function (quiet) {
    const r = _reset.apply(this, arguments);
    if (WREN && (G.mode === 'survival' || G.mode === 'story')) wrenInit();
    return r;
  };
  const _step = step;
  step = function (dt) {
    if(WS.cine){P.face=WS.cine.face;P.aimPt=null;XF.fs=WS.cine.face}
    const r = _step.apply(this, arguments);
    if(WS.cine){P.face=WS.cine.face;hero.g.rotation.y=WS.cine.face;XF.fs=WS.cine.face}
    if ((!P.alive || G.title) && (WS.bind || WS.cine || WS.roots.length)) wrClear();
    if (!G.paused && !G.title && P.alive) {
      snareTick(dt);
      for(let i=WS.roots.length-1;i>=0;i--){const q=WS.roots[i];q.t+=dt;q.group.scale.y=Math.min(1,q.t/.24);if(q.t>q.life-.35)q.group.scale.setScalar(Math.max(0,(q.life-q.t)/.35));if(q.t>=q.life||q.target.state==='dead'){q.target.g.remove(q.group);WS.roots.splice(i,1)}}
      if(WS.bind)wrBindTick(dt);
      if(WREN === 'B' && WS.cine){
        const c=WS.cine;c.t+=dt;if(G.mode!=='royale')P.inv=Math.max(P.inv,.25);P.atkT=-1;const ch=Math.min(1,c.t/c.drawDur),release=c.t>=c.drawDur;
        armL.rotation.set(-1.5,0,0);elL.rotation.set(0,0,0);armR.rotation.set(-1.25-.22*ch,0,-.2-.22*ch);elR.rotation.z=-(.35+1.85*ch);spine.rotation.y=.38*ch;setString(release?0:ch);
        hero.g.updateMatrixWorld(true);nock.getWorldPosition(c.charge.position);c.charge.visible=!release;c.orb.scale.setScalar(.55+ch*1.45);c.halo.rotation.set(Math.PI/2,c.t*5,c.t*6);c.halo.scale.setScalar(.55+ch*1.05);
        if(c.tele){c.tele.visible=!release;if(!release&&c.tele.userData.l1){const off=1.1*(1-ease(ch));c.tele.userData.l1.position.x=-off;c.tele.userData.l2.position.x=off;c.tele.userData.tMat.opacity=.25+.55*ch}}
        if(!release&&Math.random()<.55){const a=Math.random()*Math.PI*2,r=.55+Math.random()*.75;trail(c.charge.position.x+Math.cos(a)*r,c.charge.position.y+rnd(-.4,.4),c.charge.position.z+Math.sin(a)*r,'gold',.45,.85)}
        if(release&&!c.fired){c.fired=true;wrDispose(c.tele);c.tele=null;shootArrow(P.face,null,2200,99,true);const a=arrows[arrows.length-1];if(a){a.tcrit=true;a.ult=true;a.hitR=1.6;a.vx*=1.25;a.vz*=1.25;a.m.scale.multiplyScalar(2.0)}ringFx(P.x,P.z,0xffdb7b,.5,4.2,.45,.95);ringFx(P.x,P.z,0xffffff,.3,2.6,.28,.9);streakFx(P.x+Math.sin(P.face)*2.4,1.1,P.z+Math.cos(P.face)*2.4,P.face,5.2,{life:.32,w:1.4});shake=Math.max(shake,.55);G.slowmo=Math.max(G.slowmo||0,.28);const fl=$('flash');if(fl)fl.animate([{opacity:.35},{opacity:0}],{duration:320});sfx('slam');sfx('bow')}
        if(c.t>c.totalDur){wrDispose(c.charge);wrDispose(c.tele);G.noAttack=c.oldNoAttack;WS.cine=null;cinBars(false)}
      }
    }
    return r;
  };
}

/* Normal character selection activates Wren's Hunter kit; lab URLs keep their explicit kit. */
function wrenMode(on){if(!on){if(WS.cine)wrClear();Object.assign(WEAP.bow,WR_BOW_BASE)}WREN=on?'B':null}
{
 const _start=startGame;
 startGame=function(){if(!WK[WRKIT])wrenMode(G.cls==='bow'&&(G.mode==='story'||G.mode==='survival'));return _start.apply(this,arguments)};
 const _menus=enterMenus;
 enterMenus=function(){if(!WK[WRKIT])wrenMode(false);return _menus.apply(this,arguments)};
}

/* ---- a small lab strip so kits can be flipped without leaving the run ---- */
function wrenTag() {
  let el = $('wrenTag');
  if (!el) {
    el = document.createElement('div'); el.id = 'wrenTag';
    el.innerHTML = '<span>wren lab</span><em id="wrenSt"></em><a data-k="A">A</a><a data-k="B">B</a><a data-k="C">C</a><button type="button" id="wrRefill">refill skills</button><a class="q" href="./">menu</a>';
    (document.getElementById('stage') || document.body).appendChild(el);
    el.addEventListener('click', ev => {
      if(ev.target.closest('#wrRefill')){P.charge=1;P.acd.snare=0;P.acd.snipe=0;return}
      const a = ev.target.closest('a[data-k]'); if (!a) return;
      location.search = '?wren=' + a.dataset.k;
    });
    const st = document.createElement('style');
    st.textContent = `
#wrenTag{position:absolute;left:50%;top:max(16px,env(safe-area-inset-top));transform:translateX(-50%);z-index:9;display:flex;align-items:center;gap:6px;
  padding:6px 8px;border-radius:14px;background:rgba(30,22,12,.78);border:1px solid rgba(245,199,107,.28);
  font:600 13px/1 Fredoka,system-ui,sans-serif;letter-spacing:.02em;color:#f6f0e1}
#wrenTag span{opacity:.6;text-transform:uppercase;font-size:11px;letter-spacing:.12em;margin:0 2px 0 4px}
#wrenTag em{margin-right:4px;font-style:normal;font-size:11px;letter-spacing:.04em;color:#f5c76b;min-width:0}
#wrenTag em:empty{display:none}
#wrenTag button{font:600 13px Fredoka,system-ui;color:#1c1315;background:#f5c76b;border:0;border-radius:8px;padding:8px;cursor:pointer}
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
    B: 'E piercing shot · R binding root · F charged deadeye — every 3rd arrow crits',
    C: 'E backstep volley · R rain runner · F starfall — roll for a guaranteed crit',
  };
  const d = document.createElement('div');
  d.id = 'wrenHint'; d.textContent = say[WREN];
  (document.getElementById('stage') || document.body).appendChild(d);
  const st = document.createElement('style');
  st.textContent = `
#wrenHint{position:absolute;left:max(16px,env(safe-area-inset-left));bottom:max(16px,env(safe-area-inset-bottom));max-width:min(560px,calc(100% - 32px));z-index:9;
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
    if (WS.stacks > 1) t += ` · focus ${WS.stacks}/5`;
    t += (P.acd.snare || 0) > 0 ? ` · root ${Math.ceil(P.acd.snare)}s` : ' · root ready';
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
