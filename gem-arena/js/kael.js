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
const KA={run:-1,ult:null,busy:false,fl:null,heat:0,heatT:0,cur:null,curT:-9,cracks:[],lanes:[],ph:0,hp:0};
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
    const m=new THREE.Mesh(KRG,mat);m.position.set(px,.12,pz);m.rotation.y=Math.random()*6;m.userData.s=[sc*1.25,sc*.45,sc*1.1];m.userData.ap=.28+d*.06;m.userData.hit=false;m.scale.set(0,0,0);addHull(m,.08,OL_BLACK);scene.add(m);rocks.push(m)}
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
    l.rocks.forEach(r=>{const u=r.userData,k=Math.min(1,Math.max(0,(l.t-u.ap)/.2)),g=1-Math.pow(1-k,3)*1,f=g*fade;r.scale.set(u.s[0]*f,u.s[1]*f,u.s[2]*f);
      if(!u.hit&&l.t>=u.ap){u.hit=true;for(const e of enemies){if(kAlive(e)&&Math.hypot(e.x-r.position.x,e.z-r.position.z)<2+e.T.r)hitEnemy(e,28,{x:l.x,z:l.z,kb:3,el:'fire',bonus:1,kind:'sword'})}}}); // each rock lands in turn and hits whoever is there
    if(l.tk<=0){l.tk=.4;for(const e of enemies){if(!kAlive(e))continue;const dx=e.x-l.x,dz=e.z-l.z,al=dx*Math.sin(l.a)+dz*Math.cos(l.a),pe=Math.abs(dx*Math.cos(l.a)-dz*Math.sin(l.a));
      if(al>-.5&&al<11&&pe<1.7+e.T.r){e.kSlow=G.time+.7;kHit(e,9,{x:l.x,z:l.z,kb:0,el:'fire',bonus:1,kind:'prism'})}}}
    if(l.t>=l.life){l.rocks.forEach(r=>{r.traverse(o=>{if(o!==r&&o.geometry)o.geometry.dispose()});scene.remove(r)});l.mat.dispose();KA.lanes.splice(i,1)}}
}
function kaelInit(){P.slots=['whirl','cleave'];for(const k of P.slots)U[k]=Math.max(1,U[k]||0);P.acd={};P.elMode='cycle';applyEl('fire');KA.ult=null;KA.heat=0;KA.cur=null;KA.lanes.length=0;renderActs()}
function kaelSet(){}
{const _gx=gainXp;gainXp=function(n){if(KAEL&&(G.mode==='story'||LAB))return;return _gx.apply(this,arguments)}} // no xp, so no level-up banner either
/* ---- combos and heat ---- */
function kCrush(e){const a=Math.atan2(e.x-P.x,e.z-P.z);popNum(e.x,3.2,e.z,'crush!','dot','#ffffff');kStreak(e.x,e.z,a+.8,6,1.8,.3);kStreak(e.x,e.z,a-.8,6,1.8,.3);kCrack(e.x,e.z,a+rnd(-1,1),5);shake=Math.max(shake,.35);hs(.07);sfx('nova')}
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
  if(k==='cleave'){const a=P.face;setTimeout(()=>{if(!P.alive)return;shake=Math.max(shake,.3);sfx('nova');KA.lanes.push({x:P.x,z:P.z,a,t:0,life:4,sk:0,tk:0,...kMagma(P.x,P.z,a)})},260)}}
  return r}}
/* the cleave's own thrown crescent and its slam ring are not used: Kael sets the magma rocks one by one instead */
{const _cw=cWave;cWave=function(){if(KAEL&&KA.cur==='cleave'&&G.time-KA.curT<1)return;return _cw.apply(this,arguments)}}
{const _rf=ringFx;ringFx=function(x,z,col,r0,r1){if(KAEL&&KA.cur==='cleave'&&G.time-KA.curT<1&&r1===2.2)return;return _rf.apply(this,arguments)}}
/* ---- the ultimate: inferno rush, no camera moves ----
   wind-up (blade gathers fire, the edges darken, time slows) -> three cuts, each a big crossing fire slash with a white-hot core, speed lines and an X on every enemy it passes
   -> the finish: one huge diagonal slash through him that splits the ground into lava (the same pulsing magma rocks as the cleave) */
{const _tn=tryNova;tryNova=function(){
  if(!KAEL||P.weapon!=='sword'||G.title)return _tn.apply(this,arguments);
  if(!P.alive||P.charge<1||G.paused||KA.ult)return;if(skBusy()||P.roll>0){P.qk='ULT';return}
  P.charge=0;tallyStart(1);sfx('levelUp');P.inv=Math.max(P.inv,.7);G.noAttack=true;G.slowmo=.4;KA.ult={t:0,n:0,pk:0,ph:'wind',wk:0};KA.cur='rush';KA.curT=G.time;kVig(true);popNum(P.x,3.4,P.z,'inferno rush','dot','#ffffff')}}
{const _c2=castActive;castActive=function(k){if(KA.ult&&KA.ult.ph==='wind')return;return _c2.apply(this,arguments)}}
function kCut(i){const a=P.face+(i-2)*.9,sx=Math.sin(a),sz=Math.cos(a);
  kStreak(P.x+sx*4,P.z+sz*4,a,12,2.4,.45,1.2);kStreak(P.x+sx*4,P.z+sz*4,a,12,.7,.4,1.25,0xfff2d0); // fire slash with a white-hot core
  kStreak(P.x+sx*4+Math.cos(a)*.5,P.z+sz*4-Math.sin(a)*.5,a+.35,8,1.1,.3,1.2);
  for(const o of[-1.3,1.3])kStreak(P.x-sx*2.4+Math.cos(a)*o,P.z-sz*2.4-Math.sin(a)*o,a,6,.3,.3,1); // speed lines
  for(const e of enemies){if(!kAlive(e)||Math.hypot(e.x-P.x,e.z-P.z)>5.5)continue;const ea=Math.atan2(e.x-P.x,e.z-P.z);kStreak(e.x,e.z,ea+.8,5,1.3,.3,1.1);kStreak(e.x,e.z,ea-.8,5,1.3,.3,1.1)} // an X on whoever it passes
  hs(.05);shake=Math.max(shake,.32);sfx('swing');sfx('nova')}
function kFinish(){const a=P.face+.8,sx=Math.sin(a),sz=Math.cos(a);G.slowmo=.28;hs(.17);shake=Math.max(shake,.75);sfx('nova');sfx('levelUp');kFlash(.14);
  kStreak(P.x,P.z,a,26,4.6,.7,1.3);kStreak(P.x,P.z,a,26,1.1,.6,1.35,0xfff2d0);kStreak(P.x,P.z,a+1.57,10,.9,.4,1.25,0xffc247);
  for(const dir of[0,Math.PI])KA.lanes.push({x:P.x,z:P.z,a:a+dir,t:0,life:3,sk:0,tk:0,...kMagma(P.x,P.z,a+dir)});
  kCrack(P.x,P.z,a,12);kCrack(P.x,P.z,a+Math.PI,12);
  for(const e of enemies){if(!kAlive(e))continue;const dx=e.x-P.x,dz=e.z-P.z,al=Math.abs(dx*sx+dz*sz),pe=Math.abs(dx*sz-dz*sx);if(al<13&&pe<2.2+e.T.r){kHit(e,110,{x:P.x,z:P.z,kb:9,el:'fire',bonus:1,kind:'sword'});e.stun=Math.max(e.stun||0,.8)}}}
function kaelTick(dt,raw){
  kaelFx(raw||dt);
  if(G.title||G.paused||!P.alive||P.weapon!=='sword')return;
  if(KA.run!==G.runId){KA.run=G.runId;kaelInit()}
  if(G.mode==='story'||LAB){G.pendingLv=0;document.body.classList.add('nolv')}
  if(LAB){P.hp=P.max;if(!KA.ult&&P.charge<1)P.charge=1;for(const k of P.slots)if((P.acd[k]||0)>1.5)P.acd[k]=1.5}
  applyEl('fire');
  if(KA.heat>0){KA.heatT-=dt;if(KA.heatT<=0)KA.heat=0}
  // fire cyclone: fire slash arcs sweep around him and the whirl drags enemies in to just inside the blade's reach
  if(P.whirlT>0&&KA.cur==='whirl'){KA.ph+=dt*9;KA.hp-=dt;if(KA.hp<=0){KA.hp=.13;const a=KA.ph*1.3;kStreak(P.x+Math.sin(a)*2.3,P.z+Math.cos(a)*2.3,a+1.57,5,1.6,.28,1.1)}
    for(const e of enemies){if(!kAlive(e))continue;const dx=P.x-e.x,dz=P.z-e.z,d=Math.hypot(dx,dz);if(d<8+e.T.r&&d>2.6){const st=Math.min(8*dt,d-2.6);e.x+=dx/d*st;e.z+=dz/d*st}}}
  // slow: an enemy in the fire lane keeps only part of the ground it would cover this step
  for(const e of enemies){if(!kAlive(e)){e.kpx=undefined;continue}
    if(e.kSlow>G.time&&e.kpx!==undefined){e.x-=(e.x-e.kpx)*.45;e.z-=(e.z-e.kpz)*.45}e.kpx=e.x;e.kpz=e.z}
  // inferno rush
  const u=KA.ult;if(u){u.t+=(raw||dt);
    if(u.ph==='wind'){u.wk-=dt;if(u.wk<=0){u.wk=.05;for(let j=0;j<3;j++){const a=Math.random()*6.283;kStreak(P.x+Math.sin(a)*3.4,P.z+Math.cos(a)*3.4,a,3,.5,.22,1.1+Math.random()*.6)}} // fire slashes streaming in toward the blade
      if(u.t>=.4){u.ph='run';u.t=0;u.n=0;G.noAttack=false;startMove('rush');P.mv.lv=2;P.inv=Math.max(P.inv,.5)}}
    else{
      if(P.mv){u.pk-=dt;if(u.pk<=0){u.pk=.1;kStreak(P.x-Math.sin(P.face)*2.6,P.z-Math.cos(P.face)*2.6,P.face,5,.8,.3,.6)}}
      for(const tt of[.18,.42,.66]){const i=[.18,.42,.66].indexOf(tt)+1;if(u.t>=tt&&u.n<i){u.n=i;kCut(i)}}
      if(!P.mv&&u.t>.5&&!u.done){u.done=true;kFinish();kVig(false);setTimeout(()=>{KA.ult=null},300)}}}
}
function kaelCam(){} // an A rank ultimate does not take the camera
/* ---- the lab: the tlw page runs the real game, invulnerable with the ultimate always ready, and talks to it by message ---- */
if(LAB){
  const iv=setInterval(()=>{if(typeof startGame!=='function'||!window.ENV||typeof hero==='undefined')return;clearInterval(iv);setTimeout(()=>{
    const t=$('title');if(t)t.style.display='none';document.body.classList.remove('titling');G.mode='survival';startGame()},700)},300);
  addEventListener('message',e=>{const d=e.data;if(!d||!d.kael)return;
    if(d.kael==='cast'){if(d.what==='E')castActive(P.slots[0]);else if(d.what==='R')castActive(P.slots[1]);else if(d.what==='ult'){P.charge=1;tryNova()}}})}
