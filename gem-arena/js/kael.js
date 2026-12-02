'use strict';
/* ================= Kael's kit (?kael=1) =================
   Built on the swordsman's own systems so it plays and looks like the game:
   - basic attack: each swing cycles fire, water, nature (applyEl), so the blade and the hit change colour
   - passive, full spectrum: one enemy hit by all three elements within 4s shatters in a prism burst (hitEnemy is wrapped)
   - skill 1, last place dash: the dash fields of crystal dash, plus an element trail of crystals that keeps burning
   - skill 2, underdog counter: a short guard; a hit blocked in the window bursts into shards and refunds the cooldown (hurtPlayer is wrapped)
   - ultimate, rank one: the rising-moon leap, then three element slashes cross over the arena while the camera orbits and cranes */
const KAEL=new URLSearchParams(location.search).has('kael');
const KA={run:-1,i:0,was:-1,par:0,ult:null,dome:null,dashEl:'fire',dashT:0,fields:[],ELS:['fire','water','nature'],busy:false,trailAcc:0,fl:null};
const KP=[],KR=[],KG=new THREE.OctahedronGeometry(.28),KRG=new THREE.RingGeometry(.85,1,56).rotateX(-Math.PI/2);
if(KAEL){
  UPS.kdash=['last place dash','sword skill: dash through enemies and leave an element trail that keeps burning',3,1,1];
  UPS.kparry=['underdog counter','sword skill: block a hit in time to burst into shards and refund the cooldown',3,1,1];
  ACI.kdash='<path d="M4 8h9M4 16h9M10 12h10M16 7l5 5-5 5"/>';ACI.kparry='<path d="M12 3l7 3v6c0 4-3 7-7 9-4-2-7-5-7-9V6z"/>';
  ACD.kdash=l=>6-(l-1);ACD.kparry=l=>8-(l-1);U.kdash=U.kparry=1;
  const f=document.createElement('div');f.id='kflash';f.style.cssText='position:fixed;inset:0;background:#fff;opacity:0;pointer-events:none;z-index:30';document.body.appendChild(f);KA.fl=f;
}
const kcol=el=>EL[el].hex;
function kPart(x,y,z,vx,vy,vz,el,life,size=1){const m=new THREE.Mesh(KG,new THREE.MeshBasicMaterial({color:kcol(el),transparent:true,opacity:1,blending:THREE.AdditiveBlending,depthWrite:false}));
  m.position.set(x,y,z);m.scale.setScalar(size);m.rotation.set(rnd(0,6),rnd(0,6),0);scene.add(m);KP.push({m,vx,vy,vz,t:0,life,s:size})}
function kRing(x,z,el,R,life,y=.2){const m=new THREE.Mesh(KRG,new THREE.MeshBasicMaterial({color:kcol(el),transparent:true,opacity:.9,blending:THREE.AdditiveBlending,depthWrite:false,side:THREE.DoubleSide}));
  m.position.set(x,y,z);scene.add(m);KR.push({m,t:0,life,R})}
function kStreak(x,z,ang,len,w,el,life=.5,y=1.15){streakFx(x,y,z,ang,len,{life,w});const f=fx[fx.length-1];if(f&&f.mat)f.mat.color.setHex(kcol(el))}
function kFlash(a=.5){if(!KA.fl)return;KA.fl.animate([{opacity:a},{opacity:0}],{duration:420,easing:'ease-out'})}
function kBurst(x,z,el,n=22,sp=9){for(let i=0;i<n;i++){const a=Math.random()*6.283,s=sp*(.4+Math.random()*.6);kPart(x,.8+Math.random()*.8,z,Math.cos(a)*s,3+Math.random()*5,Math.sin(a)*s,el,.7+Math.random()*.4,.8+Math.random()*1.2)}}
function kaelFx(dt){
  for(let i=KP.length-1;i>=0;i--){const p=KP[i];p.t+=dt;p.vy-=11*dt;p.m.position.x+=p.vx*dt;p.m.position.y=Math.max(.1,p.m.position.y+p.vy*dt);p.m.position.z+=p.vz*dt;p.m.rotation.x+=dt*5;p.m.rotation.y+=dt*4;
    const k=p.t/p.life;p.m.material.opacity=Math.max(0,1-k);p.m.scale.setScalar(p.s*(1-k*.5));if(k>=1){scene.remove(p.m);p.m.material.dispose();KP.splice(i,1)}}
  for(let i=KR.length-1;i>=0;i--){const r=KR[i];r.t+=dt;const k=r.t/r.life;r.m.scale.setScalar(.5+cEase(k)*r.R);r.m.material.opacity=.9*(1-k);if(k>=1){scene.remove(r.m);r.m.material.dispose();KR.splice(i,1)}}
  if(KA.dome){const d=KA.dome;if(KA.par>0){d.visible=true;d.position.set(P.x,1.1,P.z);d.material.opacity=.22+.12*Math.sin(performance.now()*.03);d.scale.setScalar(1+.04*Math.sin(performance.now()*.02))}else d.visible=false}
  // crystals left by the dash: they stand, burn nearby enemies, then crack away
  for(let i=KA.fields.length-1;i>=0;i--){const f=KA.fields[i];f.t+=dt;f.tk-=dt;const k=f.t/f.life;f.m.scale.set(1,1.6*(1-k*k)+.2,1);f.m.material.opacity=.9*(1-k*k);
    if(f.tk<=0&&!G.title&&!G.paused){f.tk=.3;for(const e of enemies){if(e.state==='spawn'||e.state==='dead')continue;if(Math.hypot(e.x-f.x,e.z-f.z)<1.8+e.T.r){KA.busy=true;hitEnemy(e,16+8*(U.kdash||1),{x:f.x,z:f.z,kb:1,el:f.el,bonus:1,kind:'sword'});KA.busy=false}}}
    if(k>=1){scene.remove(f.m);f.m.material.dispose();KA.fields.splice(i,1)}}
}
function kaelInit(){P.slots=['kdash','kparry'];U.kdash=U.kparry=1;P.acd.kdash=P.acd.kparry=0;P.elMode='cycle';KA.i=0;KA.was=-1;KA.par=0;KA.ult=null;applyEl('fire');renderActs();
  if(!KA.dome){KA.dome=new THREE.Mesh(new THREE.SphereGeometry(1.9,28,18),new THREE.MeshBasicMaterial({color:0xffffff,transparent:true,opacity:.25,blending:THREE.AdditiveBlending,depthWrite:false,side:THREE.DoubleSide}));KA.dome.visible=false;scene.add(KA.dome)}}
/* ---- passive: full spectrum ---- */
{const _hit=hitEnemy;hitEnemy=function(e,base,o){const r=_hit.apply(this,arguments);if(KAEL&&!KA.busy&&o&&o.el&&EL[o.el]&&o.kind==='sword'&&e&&e.state!=='dead'&&!e.isRock&&e.x!==undefined)kaelSpec(e,o.el);return r}}
function kaelSpec(e,el){
  if(!KA.ELS.includes(el))return;e.kS=e.kS||{};e.kS[el]=G.time;
  if(KA.ELS.every(x=>e.kS[x]!==undefined&&G.time-e.kS[x]<4)){
    e.kS=null;KA.busy=true;kRing(e.x,e.z,'fire',6,.6);kRing(e.x,e.z,'water',4.5,.7);kRing(e.x,e.z,'nature',3,.8);
    KA.ELS.forEach((x,i)=>kBurst(e.x,e.z,x,10,8+i*2));kFlash(.18);shake=Math.max(shake,.35);hs(.08);popNum(e.x,3,e.z,'full spectrum','dot','#ffffff');sfx('nova');
    for(const o of [...enemies]){if(o.state==='spawn'||o.state==='dead')continue;if(Math.hypot(o.x-e.x,o.z-e.z)<5+o.T.r)hitEnemy(o,70,{x:e.x,z:e.z,kb:8,el:'gem',bonus:1,kind:'prism'})}
    KA.busy=false}}
/* ---- skills ---- */
{const _cast=castActive;castActive=function(k){
  if(!KAEL||(k!=='kdash'&&k!=='kparry'))return _cast.apply(this,arguments);
  if(!P.alive||G.paused||P.roll>0||KA.ult)return;if((P.acd[k]||0)>0)return;if(skBusy()){P.qk=k;return}tallyStart();
  P.acd[k]=ACD[k](U[k])*CDM();P.acdMax=P.acdMax||{};P.acdMax[k]=P.acd[k];P.atkT=-1;P.p0=poseRead();
  if(k==='kdash')kaelDash();else kaelParry()}}
function kaelDash(){
  const tg=P.tgt;let dx,dz;if(tg&&tg.state!=='dead'){dx=tg.x-P.x;dz=tg.z-P.z}else{dx=Math.sin(P.face);dz=Math.cos(P.face)}const L=Math.hypot(dx,dz)||1;
  P.ddx=dx/L;P.ddz=dz/L;P.dashT=.35;P.inv=Math.max(P.inv,.43);P.dHit=new Set();sfx('roll');sfx('swing');
  KA.dashEl=KA.ELS[(KA.i+1)%3];KA.dashT=.35;KA.trailAcc=0;P.face=Math.atan2(P.ddx,P.ddz);
  kStreak(P.x+P.ddx*2.4,P.z+P.ddz*2.4,P.face,7,1.8,KA.dashEl,.45);kRing(P.x,P.z,KA.dashEl,3,.4)}
function kaelParry(){KA.par=.55;if(KA.dome)KA.dome.material.color.setHex(kcol(P.el==='gem'?'water':P.el));kRing(P.x,P.z,P.el==='gem'?'water':P.el,2.6,.35,1);sfx('swing')}
{const _hurt=hurtPlayer;hurtPlayer=function(dmg,fx_,fz,el,noStatus){
  if(KAEL&&KA.par>0&&P.alive){KA.par=0;P.acd.kparry=0;const e2=KA.ELS[Math.floor(Math.random()*3)];
    kRing(P.x,P.z,'fire',9,.55);kRing(P.x,P.z,'water',6.5,.65);kBurst(P.x,P.z,'fire',10);kBurst(P.x,P.z,'water',10);kBurst(P.x,P.z,'nature',10);
    novaWave(P.el==='gem'?e2:P.el,6.5,110);kFlash(.22);shake=Math.max(shake,.45);hs(.12);popNum(P.x,3,P.z,'counter!','dot','#ffffff');sfx('nova');P.inv=Math.max(P.inv,.4);return}
  return _hurt.apply(this,arguments)}}
/* ---- ultimate: rank one ---- */
{const _tn=tryNova;tryNova=function(){
  if(!KAEL||P.weapon!=='sword'||G.title)return _tn.apply(this,arguments);
  if(!P.alive||P.charge<1||G.paused||KA.ult)return;if(skBusy()||P.roll>0){P.qk='ULT';return}
  P.charge=0;tallyStart(1);startMove('rising');P.mv.lv=3;P.inv=Math.max(P.inv,2.4);KA.ult={t:0,fired:false,yaw:null};sfx('levelUp');shake=Math.max(shake,.2)}}
function kaelUltFire(){
  const base=P.face;kFlash(.55);hs(.14);
  KA.ELS.forEach((el,i)=>setTimeout(()=>{if(!P.alive)return;const a=base+(i-1)*1.05;
    kStreak(P.x,P.z,a,17,3.4,el,.8,1.3);kRing(P.x,P.z,el,10+i*4,.75,.3+i*.1);kBurst(P.x,P.z,el,18,10+i*2);novaWave(el,9+i*3,170);shake=Math.max(shake,.7);sfx('nova')},i*150));
  setTimeout(()=>{popNum(P.x,3.6,P.z,'rank one','dot','#ffffff');if(typeof bannerShow==='function')bannerShow('<b>rank <i>one</i></b><span>last place no more</span>')},200)}
function kaelTick(dt,raw){
  kaelFx(raw||dt);
  if(G.title||G.paused||!P.alive||P.weapon!=='sword')return;
  if(KA.run!==G.runId){KA.run=G.runId;kaelInit()}
  if(G.mode==='story')G.pendingLv=0; // story: the kit is fixed for the whole game, level-up cards are survival only
  // basic attack: a new swing = the next element
  if(P.atkT>=0&&KA.was<0){KA.i=(KA.i+1)%3;applyEl(KA.ELS[KA.i])}KA.was=P.atkT;
  if(KA.par>0)KA.par-=dt;
  if(KA.dashT>0){KA.dashT-=dt;KA.trailAcc-=dt;if(KA.trailAcc<=0){KA.trailAcc=.04;
    for(let i=0;i<3;i++)kPart(P.x+rnd(-.4,.4),.7+Math.random()*.8,P.z+rnd(-.4,.4),rnd(-2,2),rnd(1,4),rnd(-2,2),KA.dashEl,.5,1+Math.random());
    if(KA.fields.length<14){const m=new THREE.Mesh(KG,new THREE.MeshBasicMaterial({color:kcol(KA.dashEl),transparent:true,opacity:.9,blending:THREE.AdditiveBlending,depthWrite:false}));
      m.position.set(P.x,.55,P.z);m.rotation.y=Math.random()*3;scene.add(m);KA.fields.push({m,x:P.x,z:P.z,t:0,life:1.6,tk:.1,el:KA.dashEl})}}}
  const u=KA.ult;if(u){u.t+=dt;if(!u.fired&&u.t>=.5){u.fired=true;kaelUltFire()}if(!P.mv&&u.t>.7)KA.ult=null}
}
/* the ultimate's camera: swing round and low, crane up as the slashes cross, ease back */
function kaelCam(LK,dt){
  const u=KA.ult;if(!KAEL||!u)return;const t=u.t,w=cEase(Math.min(1,t/.45))*(1-cEase((t-1.5)/.7));if(w<=0)return;
  if(u.yaw===null)u.yaw=Math.atan2(camera.position.x-P.x,camera.position.z-P.z);
  const yaw=u.yaw+.9*cEase(t/1.8),pit=cLerp(.32,.95,cEase((t-.4)/1.1)),D=cLerp(10,17,cEase((t-.4)/1.1)),cy=Math.cos(pit);
  const alt=new THREE.Vector3(P.x+Math.sin(yaw)*cy*D,Math.sin(pit)*D+.6,P.z+Math.cos(yaw)*cy*D);
  camera.position.lerp(alt,w);LK.lerp(new THREE.Vector3(P.x,1.3,P.z),w);
  const f=cLerp(30,24,w);if(Math.abs(camera.fov-f)>.01){camera.fov=f;camera.updateProjectionMatrix()}
}
