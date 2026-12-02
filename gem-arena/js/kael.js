'use strict';
/* ================= Kael: A rank, fire damage dealer (?kael=1) and the preview lab (?lab=1) =================
   A starter hero: decent, not S rank. Every skill is a sword technique that uses the swordsman's full-body animations. The fire is shown only the way
   the game already shows a slash: orange slash streaks, plus the game's own burn status on the enemy. No floating embers, no circles on the ground.
   Basic   : three sword swings, all fire. A hit ignites the enemy (the game's own burn).
   Passive : ember edge. Hits on burning enemies build heat (up to 5): +5% damage per stack. Heat drops after 2.5s of not hitting.
   E       : fire cyclone. The whirl with fire slash arcs; it drags enemies in and tags them pulled.
   R       : scorching cleave. The overhead cleave, then a lane of magma rocks that Kael sets one by one, pulsing for 4s that slows and burns what stands in it. Crushes pulled enemies.
   Ultimate: inferno rush. The crescent rush (three fast cuts and a spin) with fire slash trails and a burst of fire slashes at the end. No camera moves.
   Story mode has no level-ups, no xp and no dash (every hero rolls). The lab posts messages from the tlw page: {kael:'cast',what:'E'|'R'|'ult'}. */
const _qk=new URLSearchParams(location.search),KAEL=_qk.has('kael'),LAB=_qk.has('lab');
const KA={us:(_qk.get('ult')||'A').toUpperCase(),run:-1,ult:null,busy:false,fl:null,heat:0,heatT:0,cur:null,curT:-9,cracks:[],lanes:[],meteors:[],buff:null,base:null,ph:0,hp:0};
/* skill combos: the cyclone tags what it drags in as pulled, and the cleave that lands on a pulled enemy crushes it (x1.6 and a crack in the ground) */
const KTAG={whirl:'pulled'},KPAY={cleave:['pulled']};
if(KAEL){const f=document.createElement('div');f.id='kflash';f.style.cssText='position:fixed;inset:0;background:#fff;opacity:0;pointer-events:none;z-index:30';document.body.appendChild(f);KA.fl=f}
function kFlash(a=.3){if(!KA.fl)return;KA.fl.animate([{opacity:a},{opacity:0}],{duration:300,easing:'ease-out'})}
/* the game's own slash streak, tinted fire: this is the only fire look Kael uses */
function kStreak(x,z,ang,len,w,life=.4,y=1.15,col=0xff7a45){streakFx(x,y,z,ang,len,{life,w});const f=fx[fx.length-1];if(f&&f.mat)f.mat.color.setHex(col)}
/* a dark warm vignette that closes in during the ultimate so the slashes pop, then opens again */
function kVig(on){let v=document.getElementById('kvig');if(!v){v=document.createElement('div');v.id='kvig';v.style.cssText='position:fixed;inset:0;pointer-events:none;z-index:29;opacity:0;background:radial-gradient(ellipse at center,rgba(0,0,0,0) 42%,rgba(46,14,0,.62) 100%)';document.body.appendChild(v)}
  v.animate([{opacity:on?0:1},{opacity:on?1:0}],{duration:on?260:500,fill:'forwards',easing:'ease-out'})}
function kCrack(x,z,ang,len){let cx=x,cz=z,a=ang;const g=new THREE.Group();
  for(let i=0;i<Math.ceil(len/1.6);i++){const seg=1.2+Math.random()*.6,m=new THREE.Mesh(new THREE.BoxGeometry(.28+Math.random()*.2,.04,seg),new THREE.MeshBasicMaterial({color:0x2a1d14,transparent:true,opacity:.9,depthWrite:false}));
    m.position.set(cx+Math.sin(a)*seg/2,.06,cz+Math.cos(a)*seg/2);m.rotation.y=a;g.add(m);cx+=Math.sin(a)*seg;cz+=Math.cos(a)*seg;a+=rnd(-.35,.35)}
  scene.add(g);KA.cracks.push({g,t:0,life:2.2})}
const KC1=new THREE.Color('#c4491a'),KC2=new THREE.Color('#ffa23c'),KRG=new THREE.IcosahedronGeometry(.55,0);
/* magma rocks: low faceted slabs that stay where the cleave landed and pulse like hot lava; whoever steps on them burns */
function kMagma(x,z,a){const mat=gemMat('#ffa23c','#7a2a0e',.3),rocks=[];
  for(let j=0;j<8;j++)for(const side of[-1,1]){if(Math.random()<.25)continue;const d=1.8+j*1.15+rnd(-.2,.2),lat=side*(.35+Math.random()*.9),px=x+Math.sin(a)*d+Math.cos(a)*lat,pz=z+Math.cos(a)*d-Math.sin(a)*lat,sc=.7+Math.random()*.6;
    const m=new THREE.Mesh(KRG,mat);m.position.set(px,.12,pz);m.rotation.y=Math.random()*6;m.userData.s=[sc*1.25,sc*.45,sc*1.1];m.userData.ap=.3+(d-1.8)*.04;m.userData.hit=false;m.scale.set(...m.userData.s);addHull(m,.08,OL_BLACK);m.scale.set(0,0,0);scene.add(m);rocks.push(m)}
  return{mat,rocks}}
/* the ultimate's eruption: magma rocks burst up in rings, spreading outward from him, then stay and pulse like the cleave's rocks */
function kMagmaRing(x,z){const mat=gemMat('#ffa23c','#7a2a0e',.3),rocks=[];
  for(const[R,n]of[[2.4,6],[4.4,9],[6.4,12],[8.4,15]])for(let i=0;i<n;i++){const a=i/n*6.283+Math.random()*.4,d=R+rnd(-.35,.35),sc=.8+Math.random()*.7,
    m=new THREE.Mesh(KRG,mat);m.position.set(x+Math.sin(a)*d,.12,z+Math.cos(a)*d);m.rotation.y=Math.random()*6;m.userData.s=[sc*1.25,sc*.5,sc*1.1];m.userData.ap=.04+R*.055;m.userData.hit=false;m.userData.pop=true;
    m.scale.set(...m.userData.s);addHull(m,.08,OL_BLACK);m.scale.set(0,0,0);scene.add(m);rocks.push(m)}
  return{mat,rocks}}
const kHit=(e,dmg,o)=>{KA.busy=true;hitEnemy(e,dmg*.6,o);KA.busy=false};
const kAlive=e=>e&&e.state!=='spawn'&&e.state!=='dead';
function kaelFx(dt){
  for(let i=KA.cracks.length-1;i>=0;i--){const c=KA.cracks[i];c.t+=dt;const k=c.t/c.life;c.g.children.forEach(m=>m.material.opacity=.9*Math.min(1,(1-k)*2.5));if(k>=1){c.g.children.forEach(m=>{m.geometry.dispose();m.material.dispose()});scene.remove(c.g);KA.cracks.splice(i,1)}}
  if(G.title||G.paused)return;
  // the cleave's lane: fire slash lines lie along the ground for 4s, and what stands in it is slowed and keeps burning
  for(let i=KA.lanes.length-1;i>=0;i--){const l=KA.lanes[i];l.t+=dt;l.sk-=dt;l.tk-=dt;
    l.mat.uniforms.uB.value.lerpColors(KC1,KC2,.5+.5*Math.sin(l.t*5.5)); // magma pulse
    const fade=Math.min(1,Math.max(0,(l.life-l.t)/.5));
    l.rocks.forEach(r=>{const u=r.userData,k=Math.min(1,Math.max(0,(l.t-u.ap)/.2)),g=u.pop?(k<=0?0:1+2.70158*Math.pow(k-1,3)+1.70158*Math.pow(k-1,2)):1-Math.pow(1-k,3),f=g*fade;r.scale.set(u.s[0]*f,u.s[1]*f,u.s[2]*f);
      if(!u.hit&&l.t>=u.ap){u.hit=true;for(const e of enemies){if(kAlive(e)&&Math.hypot(e.x-r.position.x,e.z-r.position.z)<2+e.T.r){hitEnemy(e,u.pop?36:28,{x:l.x,z:l.z,kb:u.pop?7:3,el:'fire',bonus:1,kind:'sword'});if(u.pop)e.stun=Math.max(e.stun||0,.5)}}}}); // each rock lands in turn and hits whoever is there
    if(l.tk<=0){l.tk=.4;for(const e of enemies){if(!kAlive(e))continue;const dx=e.x-l.x,dz=e.z-l.z,al=dx*Math.sin(l.a)+dz*Math.cos(l.a),pe=Math.abs(dx*Math.cos(l.a)-dz*Math.sin(l.a));
      if(l.zr?Math.hypot(dx,dz)<l.zr+e.T.r:(al>-.5&&al<11&&pe<1.7+e.T.r)){e.kSlow=G.time+.7;kHit(e,9,{x:l.x,z:l.z,kb:0,el:'fire',bonus:1,kind:'prism'})}}}
    if(l.t>=l.life){l.rocks.forEach(r=>{r.traverse(o=>{if(o!==r&&o.geometry)o.geometry.dispose()});scene.remove(r)});l.mat.dispose();KA.lanes.splice(i,1)}}
}
function kaelInit(){kUnbuff();P.slots=['whirl','cleave'];for(const k of P.slots)U[k]=Math.max(1,U[k]||0);P.acd={};P.elMode='cycle';applyEl('fire');KA.ult=null;KA.heat=0;KA.cur=null;KA.lanes.length=0;renderActs()}
function kaelSet(){}
{const _gx=gainXp;gainXp=function(n){if(KAEL&&(G.mode==='story'||LAB))return;return _gx.apply(this,arguments)}} // no xp, so no level-up banner either
/* ---- combos and heat ---- */
function kCrush(e){const a=Math.atan2(e.x-P.x,e.z-P.z);popNum(e.x,3.2,e.z,'crush!','dot','#ffffff');shake=Math.max(shake,.35);hs(.07);sfx('nova')}
{const _hit=hitEnemy;hitEnemy=function(e,base,o){
  if(KAEL&&e&&!KA.busy&&o&&o.x!==undefined&&!e.isRock&&e.state!=='dead'){
    const live=e.kTag&&e.kTag.until>G.time?e.kTag.t:null;
    if(KA.cur&&G.time-KA.curT<2.4){
      if(live&&KPAY[KA.cur]&&KPAY[KA.cur].includes(live)){base*=1.6;e.kTag=null;kCrush(e)}
      else if(KTAG[KA.cur]&&!live){e.kTag={t:KTAG[KA.cur],until:G.time+3.5};popNum(e.x,2.8,e.z,e.kTag.t,'dot','#ffffff')}}
    if(o.kind==='sword'&&KA.heat>0)base*=1+.05*KA.heat}
  const wasBurning=e&&e.burn>0,r=_hit.call(this,e,base,o);
  if(KAEL&&!KA.busy&&o&&o.kind==='sword'&&wasBurning&&e&&e.state!=='dead'&&!e.isRock){KA.heat=Math.min(5,KA.heat+1);KA.heatT=2.5;if(KA.heat===3||KA.heat===5)popNum(P.x,2.7,P.z,'heat '+KA.heat,'dot','#ffffff')}
  return r}}
{const _cast=castActive;castActive=function(k){const b=(P.acd&&P.acd[k])||0;const r=_cast.apply(this,arguments);if(KAEL&&P.acd&&(P.acd[k]||0)>b){KA.cur=k;KA.curT=G.time;
  if(k==='cleave'){const a=P.face;KA.lanes.push({x:P.x,z:P.z,a,t:0,life:4,sk:0,tk:0,...kMagma(P.x,P.z,a)});setTimeout(()=>{shake=Math.max(shake,.3);sfx('nova')},300)}}
  return r}}
/* the cleave's own thrown crescent and its slam ring are not used: Kael sets the magma rocks one by one instead */
{const _cw=cWave;cWave=function(){if(KAEL&&KA.cur==='cleave'&&G.time-KA.curT<1)return;return _cw.apply(this,arguments)}}
{const _rf=ringFx;ringFx=function(x,z,col,r0,r1){if(KAEL&&KA.cur==='cleave'&&G.time-KA.curT<1&&r1===2.2)return;return _rf.apply(this,arguments)}}
/* ---- the ultimate: inferno rush, no camera moves ----
   wind-up (blade gathers fire, the edges darken, time slows) -> three cuts, each a big crossing fire slash with a white-hot core, speed lines and an X on every enemy it passes
   -> the finish: one huge diagonal slash through him that splits the ground into lava (the same pulsing magma rocks as the cleave) */
/* ultimate options: A rank, so they power him up or hit a few targets hard, they do not clear the screen. All instant, no camera, no extra effects: the orange blade and the game's own slashes.
   A blazing edge : 8 seconds where his swings are faster and wider (the game's own slash arcs get bigger) and hit harder
   B flurry       : 2.5 seconds of a very fast stream of swings, reaching a little further, each one a normal slash
   C meteor rocks : five magma rocks fall one after another on the nearest enemies, each one a hit, a stun and a burn, then they sink */
function kBuff(o){if(!KA.base)KA.base={...WEAP.sword};const b=KA.base;Object.assign(WEAP.sword,{reach:b.reach*o.reach,cd:o.cd,len:o.len,dmg:b.dmg*o.dmg,range:b.range*(o.range||1)});KA.buff={t:o.t}}
function kUnbuff(){if(KA.base)Object.assign(WEAP.sword,KA.base);KA.buff=null}
function kMeteor(){const used=new Set(),spots=[];for(let i=0;i<5;i++){let e=null,bd=14;for(const o of enemies){if(!kAlive(o)||used.has(o))continue;const d=Math.hypot(o.x-P.x,o.z-P.z);if(d<bd){bd=d;e=o}}
    if(e){used.add(e);spots.push([e.x,e.z])}else{const a=P.face+rnd(-.9,.9),d=rnd(3,8);spots.push([P.x+Math.sin(a)*d,P.z+Math.cos(a)*d])}}
  const mat=gemMat('#ffa23c','#7a2a0e',.3);
  spots.forEach(([x,z],i)=>{const m=new THREE.Mesh(KRG,mat);m.userData.s=[1.9,1.1,1.7];m.scale.set(...m.userData.s);addHull(m,.1,OL_BLACK);m.position.set(x,16,z);m.visible=false;scene.add(m);KA.meteors.push({m,x,z,t:0,delay:.1+i*.16,landed:false,mat})})}
{const _tn=tryNova;tryNova=function(){
  if(!KAEL||P.weapon!=='sword'||G.title)return _tn.apply(this,arguments);
  if(!P.alive||P.charge<1||G.paused||KA.ult||KA.buff)return;if(skBusy()||P.roll>0){P.qk='ULT';return}
  const u=KA.us;P.charge=0;tallyStart(1);sfx('levelUp');P.inv=Math.max(P.inv,.5);KA.ult={t:0,type:u};
  if(u==='A'){kBuff({t:8,reach:1.5,cd:.12,len:.4,dmg:1.25,range:1.1});hs(.06);shake=Math.max(shake,.3);setTimeout(()=>{KA.ult=null},300)}
  if(u==='B'){kBuff({t:2.5,reach:1.3,cd:.02,len:.12,dmg:.85,range:1.25});hs(.06);shake=Math.max(shake,.3);setTimeout(()=>{KA.ult=null},300)}
  if(u==='C'){kMeteor()}
  KA.cur='ult';KA.curT=G.time}}
{const _c2=castActive;castActive=function(k){if(KA.ult&&KA.ult.ph==='wind')return;return _c2.apply(this,arguments)}}
/* each cut is the game's own rush slash (it already follows his body, fire coloured); we only add the impact: a hit stop, a shake and a sound */
function kCut(i){hs(.06);shake=Math.max(shake,.36);sfx('swing');sfx('nova')}
/* the finish: a heavy hit and stun on everything in the cone in front of him, with a long hit stop; no extra effects, the orange blade is the look */
function kFinish(){G.slowmo=.25;hs(.18);shake=Math.max(shake,.8);sfx('nova');sfx('levelUp');
  for(const e of enemies){if(!kAlive(e))continue;if(Math.hypot(e.x-P.x,e.z-P.z)<5.5+e.T.r){kHit(e,120,{x:P.x,z:P.z,kb:10,el:'fire',bonus:1,kind:'sword'});e.stun=Math.max(e.stun||0,.9)}}}
function kaelTick(dt,raw){
  kaelFx(raw||dt);
  if(G.title||G.paused||!P.alive||P.weapon!=='sword')return;
  if(KA.run!==G.runId){KA.run=G.runId;kaelInit()}
  if(G.mode==='story'||LAB){G.pendingLv=0;document.body.classList.add('nolv')}
  if(LAB){P.hp=P.max;if(!KA.ult&&P.charge<1)P.charge=1;for(const k of P.slots)if((P.acd[k]||0)>1.5)P.acd[k]=1.5}
  applyEl('fire');
  if(KA.heat>0){KA.heatT-=dt;if(KA.heatT<=0)KA.heat=0}
  // fire cyclone: fire slash arcs sweep around him and the whirl drags enemies in to just inside the blade's reach
  if(P.whirlT>0&&KA.cur==='whirl'){KA.ph+=dt*9;KA.hp-=dt;
    for(const e of enemies){if(!kAlive(e))continue;const dx=P.x-e.x,dz=P.z-e.z,d=Math.hypot(dx,dz);if(d<8+e.T.r&&d>2.6){const st=Math.min(8*dt,d-2.6);e.x+=dx/d*st;e.z+=dz/d*st}}}
  // slow: an enemy in the fire lane keeps only part of the ground it would cover this step
  for(const e of enemies){if(!kAlive(e)){e.kpx=undefined;continue}
    if(e.kSlow>G.time&&e.kpx!==undefined){e.x-=(e.x-e.kpx)*.45;e.z-=(e.z-e.kpz)*.45}e.kpx=e.x;e.kpz=e.z}
  // the ultimate options
  if(KA.buff){KA.buff.t-=dt;if(KA.buff.t<=0)kUnbuff()}
  for(let i=KA.meteors.length-1;i>=0;i--){const r=KA.meteors[i];r.t+=dt;
    if(r.t>=r.delay&&!r.landed){const k=Math.min(1,(r.t-r.delay)/.18);r.m.visible=true;r.m.position.set(r.x,cLerp(16,.15,k*k),r.z);
      if(k>=1){r.landed=true;r.lt=0;shake=Math.max(shake,.3);hs(.05);sfx('nova');for(const e of enemies)if(kAlive(e)&&Math.hypot(e.x-r.x,e.z-r.z)<2.6+e.T.r){hitEnemy(e,95,{x:r.x,z:r.z,kb:8,el:'fire',bonus:1,kind:'sword'});e.stun=Math.max(e.stun||0,.8)}}}
    if(r.landed){r.lt+=dt;r.mat.uniforms.uB.value.lerpColors(KC1,KC2,.5+.5*Math.sin(r.lt*8));const f=Math.max(0,Math.min(1,(1.4-r.lt)/.4));r.m.scale.set(r.m.userData.s[0]*f,r.m.userData.s[1]*f,r.m.userData.s[2]*f);
      if(r.lt>=1.4){r.m.traverse(o=>{if(o!==r.m&&o.geometry)o.geometry.dispose()});scene.remove(r.m);KA.meteors.splice(i,1)}}}
  if(KA.ult&&KA.ult.type==='C'&&!KA.meteors.length&&KA.ult.t>.3)KA.ult=null;if(KA.ult)KA.ult.t+=(raw||dt);
}
function kaelCam(){} // an A rank ultimate does not take the camera
/* ---- the lab: the tlw page runs the real game, invulnerable with the ultimate always ready, and talks to it by message ---- */
if(LAB){
  const iv=setInterval(()=>{if(typeof startGame!=='function'||!window.ENV||typeof hero==='undefined')return;clearInterval(iv);setTimeout(()=>{
    const t=$('title');if(t)t.style.display='none';document.body.classList.remove('titling');G.mode='survival';startGame()},700)},300);
  addEventListener('message',e=>{const d=e.data;if(!d||!d.kael)return;
    if(d.kael==='ult-set'){KA.us=d.set;KA.ult=null;kUnbuff()}
    if(d.kael==='cast'){if(d.what==='E')castActive(P.slots[0]);else if(d.what==='R')castActive(P.slots[1]);else if(d.what==='ult'){P.charge=1;tryNova()}}})}
