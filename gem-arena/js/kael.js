'use strict';
/* ================= Kael's kit (?kael=A|B|C) and the preview lab (?lab=1) =================
   Built on the swordsman's own systems so it plays and looks like the game. Story mode has no level-ups: the kit is fixed.
   Shared: the basic attack cycles fire, water, nature (applyEl), the dash is the crystal-dash fields plus an element trail of burning crystals (E).
   Set A  prism cycle: passive full spectrum, R moon throw (a crescent that flies out and returns), ultimate rank one (the crescent-rush cuts, one element each)
   Set B  last stand : passive underdog (stronger when low, survives one lethal hit), R never back down (shout blast + stun), ultimate the promise (7s gold mode)
   Set C  blade storm: passive full spectrum, R never back down, ultimate blade storm (a 4s spin with element rings)
   The lab posts messages from the tlw page: {kael:'set',set:'B'} and {kael:'cast',what:'E'|'R'|'ult'}. */
const _qk=new URLSearchParams(location.search),KAEL=_qk.has('kael'),LAB=_qk.has('lab');
const KSETS={A:{pas:'spectrum',s2:'throw',ult:'cut'},B:{pas:'underdog',s2:'shout',ult:'promise'},C:{pas:'spectrum',s2:'shout',ult:'storm'}};
const KA={run:-1,i:0,was:-1,ult:null,dashEl:'fire',dashT:0,fields:[],ELS:['fire','water','nature'],busy:false,trailAcc:0,fl:null,set:KSETS[(_qk.get('kael')||'A').toUpperCase()]?(_qk.get('kael')||'A').toUpperCase():'A',gold:0,saved:false,boom:[],aura:null,goldAcc:0};
const KP=[],KR=[],KG=new THREE.OctahedronGeometry(.28),KRG=new THREE.RingGeometry(.85,1,56).rotateX(-Math.PI/2);
const K_S2={throw:['moon throw','sword skill: fling a crescent that flies out and returns, cutting everything it passes','<path d="M7 4a9 9 0 0 0 0 16M7 4a5 9 0 0 1 0 16"/>'],
  shout:['never back down','sword skill: a shout that blasts nearby enemies away and stuns them','<path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l3 3M15 15l3 3M18 6l-3 3M9 15l-3 3"/>']};
function kaelDefs(){const d=K_S2[KSETS[KA.set].s2];
  UPS.kdash=['last place dash','sword skill: dash through enemies and leave an element trail that keeps burning',3,1,1];UPS.kskill=[d[0],d[1],3,1,1];
  ACI.kdash='<path d="M4 8h9M4 16h9M10 12h10M16 7l5 5-5 5"/>';ACI.kskill=d[2];ACD.kdash=l=>6-(l-1);ACD.kskill=l=>7-(l-1);U.kdash=U.kskill=1}
if(KAEL){kaelDefs();const f=document.createElement('div');f.id='kflash';f.style.cssText='position:fixed;inset:0;background:#fff;opacity:0;pointer-events:none;z-index:30';document.body.appendChild(f);KA.fl=f}
const kcol=el=>EL[el].hex;
function kPart(x,y,z,vx,vy,vz,el,life,size=1){const m=new THREE.Mesh(KG,new THREE.MeshBasicMaterial({color:kcol(el),transparent:true,opacity:1,blending:THREE.AdditiveBlending,depthWrite:false}));
  m.position.set(x,y,z);m.scale.setScalar(size);m.rotation.set(rnd(0,6),rnd(0,6),0);scene.add(m);KP.push({m,vx,vy,vz,t:0,life,s:size})}
function kRing(x,z,el,R,life,y=.2){const m=new THREE.Mesh(KRG,new THREE.MeshBasicMaterial({color:kcol(el),transparent:true,opacity:.9,blending:THREE.AdditiveBlending,depthWrite:false,side:THREE.DoubleSide}));
  m.position.set(x,y,z);scene.add(m);KR.push({m,t:0,life,R})}
function kStreak(x,z,ang,len,w,el,life=.5,y=1.15){streakFx(x,y,z,ang,len,{life,w});const f=fx[fx.length-1];if(f&&f.mat)f.mat.color.setHex(kcol(el))}
function kFlash(a=.5){if(!KA.fl)return;KA.fl.animate([{opacity:a},{opacity:0}],{duration:420,easing:'ease-out'})}
function kBurst(x,z,el,n=22,sp=9){for(let i=0;i<n;i++){const a=Math.random()*6.283,s=sp*(.4+Math.random()*.6);kPart(x,.8+Math.random()*.8,z,Math.cos(a)*s,3+Math.random()*5,Math.sin(a)*s,el,.7+Math.random()*.4,.8+Math.random()*1.2)}}
const kHit=(e,dmg,o)=>{KA.busy=true;hitEnemy(e,dmg,o);KA.busy=false};
function kaelFx(dt){
  for(let i=KP.length-1;i>=0;i--){const p=KP[i];p.t+=dt;p.vy-=11*dt;p.m.position.x+=p.vx*dt;p.m.position.y=Math.max(.1,p.m.position.y+p.vy*dt);p.m.position.z+=p.vz*dt;p.m.rotation.x+=dt*5;p.m.rotation.y+=dt*4;
    const k=p.t/p.life;p.m.material.opacity=Math.max(0,1-k);p.m.scale.setScalar(p.s*(1-k*.5));if(k>=1){scene.remove(p.m);p.m.material.dispose();KP.splice(i,1)}}
  for(let i=KR.length-1;i>=0;i--){const r=KR[i];r.t+=dt;const k=r.t/r.life;r.m.scale.setScalar(.5+cEase(k)*r.R);r.m.material.opacity=.9*(1-k);if(k>=1){scene.remove(r.m);r.m.material.dispose();KR.splice(i,1)}}
  if(KA.aura){const a=KA.aura;if(KA.gold>0){a.visible=true;a.position.set(P.x,.25,P.z);a.rotation.y+=dt*2;a.scale.setScalar(1.9+.2*Math.sin(performance.now()*.012))}else a.visible=false}
  // crystals left by the dash: they stand, burn nearby enemies, then crack away
  for(let i=KA.fields.length-1;i>=0;i--){const f=KA.fields[i];f.t+=dt;f.tk-=dt;const k=f.t/f.life;f.m.scale.set(1,1.6*(1-k*k)+.2,1);f.m.material.opacity=.9*(1-k*k);
    if(f.tk<=0&&!G.title&&!G.paused){f.tk=.3;for(const e of enemies){if(e.state==='spawn'||e.state==='dead')continue;if(Math.hypot(e.x-f.x,e.z-f.z)<1.8+e.T.r)kHit(e,16+8*(U.kdash||1),{x:f.x,z:f.z,kb:1,el:f.el,bonus:1,kind:'sword'})}}
    if(k>=1){scene.remove(f.m);f.m.material.dispose();KA.fields.splice(i,1)}}
  // moon throw: the crescent flies out, turns, and comes back
  for(let i=KA.boom.length-1;i>=0;i--){const b=KA.boom[i];b.t+=dt;const out=b.t<.5;let dx,dz;
    if(out){dx=Math.sin(b.a);dz=Math.cos(b.a)}else{dx=P.x-b.x;dz=P.z-b.z;const L=Math.hypot(dx,dz)||1;dx/=L;dz/=L}
    const sp=out?24:22;b.x+=dx*sp*dt;b.z+=dz*sp*dt;b.m.position.set(b.x,1.1,b.z);b.m.rotation.y=Math.atan2(dx,dz)-Math.PI/2;
    if(Math.random()<dt*60)kPart(b.x+rnd(-.3,.3),1+Math.random()*.5,b.z+rnd(-.3,.3),0,rnd(.5,2),0,b.el,.4,.8);
    const set=out?b.hit:b.hit2;if(!G.title&&!G.paused)for(const e of enemies){if(e.state==='spawn'||e.state==='dead'||set.has(e))continue;if(Math.hypot(e.x-b.x,e.z-b.z)<1.7+e.T.r){set.add(e);kHit(e,60+10*(U.kskill||1),{x:b.x,z:b.z,kb:4,el:b.el,bonus:1,kind:'sword'})}}
    if(!out&&Math.hypot(P.x-b.x,P.z-b.z)<1.2||b.t>2){scene.remove(b.m);b.m.geometry.dispose();b.m.material.dispose();KA.boom.splice(i,1)}}
}
function kaelInit(){P.slots=['kdash','kskill'];kaelDefs();P.acd.kdash=P.acd.kskill=0;P.elMode='cycle';KA.i=0;KA.was=-1;KA.ult=null;KA.gold=0;KA.saved=false;applyEl('fire');renderActs();
  if(!KA.aura){KA.aura=new THREE.Mesh(new THREE.RingGeometry(.8,1,40).rotateX(-Math.PI/2),new THREE.MeshBasicMaterial({color:kcol('gem'),transparent:true,opacity:.7,blending:THREE.AdditiveBlending,depthWrite:false,side:THREE.DoubleSide}));KA.aura.visible=false;scene.add(KA.aura)}}
function kaelSet(s){if(!KSETS[s])return;KA.set=s;KA.ult=null;KA.gold=0;KA.saved=false;P.whirlT=0;kaelInit()}
/* ---- passives ---- */
{const _hit=hitEnemy;hitEnemy=function(e,base,o){
  if(KAEL&&o&&o.kind==='sword'){const pas=KSETS[KA.set].pas;if(pas==='underdog'){const f=P.hp/P.max;if(f<.6)base*=1+.7*(.6-f)/.6}if(KA.gold>0)base*=1.5}
  const r=_hit.call(this,e,base,o);
  if(KAEL&&!KA.busy&&KSETS[KA.set].pas==='spectrum'&&o&&o.el&&EL[o.el]&&o.kind==='sword'&&e&&e.state!=='dead'&&!e.isRock&&e.x!==undefined)kaelSpec(e,o.el);return r}}
function kaelSpec(e,el){
  if(!KA.ELS.includes(el))return;e.kS=e.kS||{};e.kS[el]=G.time;
  if(KA.ELS.every(x=>e.kS[x]!==undefined&&G.time-e.kS[x]<4)){
    e.kS=null;kRing(e.x,e.z,'fire',6,.6);kRing(e.x,e.z,'water',4.5,.7);kRing(e.x,e.z,'nature',3,.8);
    KA.ELS.forEach((x,i)=>kBurst(e.x,e.z,x,10,8+i*2));kFlash(.16);shake=Math.max(shake,.3);hs(.08);popNum(e.x,3,e.z,'full spectrum','dot','#ffffff');sfx('nova');
    for(const o of [...enemies]){if(o.state==='spawn'||o.state==='dead')continue;if(Math.hypot(o.x-e.x,o.z-e.z)<5+o.T.r)kHit(o,70,{x:e.x,z:e.z,kb:8,el:'gem',bonus:1,kind:'prism'})}}}
{const _hurt=hurtPlayer;hurtPlayer=function(dmg,fx_,fz,el,noStatus){
  if(KAEL&&KSETS[KA.set].pas==='underdog'&&!KA.saved&&P.alive&&dmg>=P.hp){KA.saved=true;dmg=Math.max(0,P.hp-1);popNum(P.x,3,P.z,'not yet!','dot','#ffffff');kRing(P.x,P.z,'gem',7,.6);kBurst(P.x,P.z,'gem',16);kFlash(.25)}
  return _hurt.call(this,dmg,fx_,fz,el,noStatus)}}
/* ---- skills ---- */
{const _cast=castActive;castActive=function(k){
  if(!KAEL||(k!=='kdash'&&k!=='kskill'))return _cast.apply(this,arguments);
  if(!P.alive||G.paused||P.roll>0||KA.ult)return;if((P.acd[k]||0)>0)return;if(skBusy()){P.qk=k;return}tallyStart();
  P.acd[k]=ACD[k](U[k])*CDM();P.acdMax=P.acdMax||{};P.acdMax[k]=P.acd[k];P.atkT=-1;P.p0=poseRead();
  if(k==='kdash')kaelDash();else if(KSETS[KA.set].s2==='throw')kaelThrow();else kaelShout()}}
function kaelDash(){
  const tg=P.tgt;let dx,dz;if(tg&&tg.state!=='dead'){dx=tg.x-P.x;dz=tg.z-P.z}else{dx=Math.sin(P.face);dz=Math.cos(P.face)}const L=Math.hypot(dx,dz)||1;
  P.ddx=dx/L;P.ddz=dz/L;P.dashT=.35;P.inv=Math.max(P.inv,.43);P.dHit=new Set();sfx('roll');sfx('swing');
  KA.dashEl=KA.ELS[(KA.i+1)%3];KA.dashT=.35;KA.trailAcc=0;P.face=Math.atan2(P.ddx,P.ddz);
  kStreak(P.x+P.ddx*2.4,P.z+P.ddz*2.4,P.face,7,1.8,KA.dashEl,.45);kRing(P.x,P.z,KA.dashEl,3,.4)}
function kaelThrow(){
  const tg=P.tgt&&P.tgt.state!=='dead'?P.tgt:nearestFrom(P.x,P.z,16);let a=P.face;if(tg)a=Math.atan2(tg.x-P.x,tg.z-P.z);P.face=a;const el=P.el==='gem'?KA.ELS[KA.i]:P.el;
  const m=new THREE.Mesh(new THREE.RingGeometry(.95,1.3,32,1,-1.15,2.3).rotateX(-Math.PI/2),new THREE.MeshBasicMaterial({color:kcol(el),transparent:true,opacity:.95,blending:THREE.AdditiveBlending,depthWrite:false,side:THREE.DoubleSide}));
  m.scale.setScalar(1.7);m.position.set(P.x,1.1,P.z);scene.add(m);KA.boom.push({m,x:P.x,z:P.z,a,t:0,el,hit:new Set(),hit2:new Set()});sfx('swing');kRing(P.x,P.z,el,3,.35)}
function kaelShout(){
  kFlash(.2);shake=Math.max(shake,.4);hs(.1);sfx('nova');KA.ELS.forEach((el,i)=>setTimeout(()=>{if(P.alive){kRing(P.x,P.z,el,7+i*1.5,.5+i*.1);kBurst(P.x,P.z,el,10,9)}},i*90));
  for(const e of enemies){if(e.state==='spawn'||e.state==='dead')continue;if(Math.hypot(e.x-P.x,e.z-P.z)<7+e.T.r){kHit(e,35,{x:P.x,z:P.z,kb:14,el:'gem',bonus:1,kind:'prism'});e.stun=Math.max(e.stun||0,1.2)}}}
/* ---- ultimates: each one is bounded and earned, not a screen clear ---- */
{const _tn=tryNova;tryNova=function(){
  if(!KAEL||P.weapon!=='sword'||G.title)return _tn.apply(this,arguments);
  if(!P.alive||P.charge<1||G.paused||KA.ult)return;if(skBusy()||P.roll>0){P.qk='ULT';return}
  const u=KSETS[KA.set].ult;P.charge=0;tallyStart(1);sfx('levelUp');shake=Math.max(shake,.2);
  if(u==='cut'){startMove('rush');P.mv.lv=2;P.inv=Math.max(P.inv,1.5);KA.ult={t:0,type:'cut',n:0}}
  if(u==='promise'){KA.gold=7;KA.goldAcc=0;P.inv=Math.max(P.inv,.8);KA.ult={t:0,type:'promise'};kFlash(.35);kRing(P.x,P.z,'gem',8,.7);kRing(P.x,P.z,'gem',5,.5);kBurst(P.x,P.z,'gem',30,9);hs(.1)}
  if(u==='storm'){P.whirlT=4.2;P.wtick=0;P.wfx=0;P.wsnd=0;P.wa=0;P.inv=Math.max(P.inv,.6);KA.ult={t:0,type:'storm',n:0}}
  popNum(P.x,3.6,P.z,u==='cut'?'rank one':u==='promise'?'the promise':'blade storm','dot','#ffffff');
  if(typeof bannerShow==='function')bannerShow(u==='cut'?'<b>rank <i>one</i></b><span>last place no more</span>':u==='promise'?'<b>the <i>promise</i></b><span>hold the line</span>':'<b>blade <i>storm</i></b><span>spin</span>')}}
function kaelTick(dt,raw){
  kaelFx(raw||dt);
  if(G.title||G.paused||!P.alive||P.weapon!=='sword')return;
  if(KA.run!==G.runId){KA.run=G.runId;kaelInit()}
  if(G.mode==='story'||LAB)G.pendingLv=0; // story has no level-ups: the kit is fixed for the whole game
  if(LAB){P.hp=P.max;if(!KA.ult&&P.charge<1)P.charge=1;for(const k of['kdash','kskill'])if((P.acd[k]||0)>1.5)P.acd[k]=1.5}
  if(P.atkT>=0&&KA.was<0){KA.i=(KA.i+1)%3;applyEl(KA.ELS[KA.i]);
    if(KA.gold>0){const a=P.face,el=KA.ELS[KA.i];kStreak(P.x+Math.sin(a)*3.4,P.z+Math.cos(a)*3.4,a,8,2.2,'gem',.35);
      for(const e of enemies){if(e.state==='spawn'||e.state==='dead')continue;const dx=e.x-P.x,dz=e.z-P.z,d=Math.hypot(dx,dz);if(d<7&&angDiff(a,Math.atan2(dx,dz))<.5)kHit(e,40,{x:P.x,z:P.z,kb:3,el,bonus:1,kind:'sword'})}}}
  KA.was=P.atkT;
  if(KA.gold>0){KA.gold-=dt;if(P.cd>0)P.cd-=dt*.7;KA.goldAcc-=dt;if(KA.goldAcc<=0){KA.goldAcc=.05;kPart(P.x+rnd(-.6,.6),.3,P.z+rnd(-.6,.6),rnd(-1,1),rnd(2,5),rnd(-1,1),'gem',.7,1.1)}
    if(KA.gold<=0){kRing(P.x,P.z,'gem',6,.5);kBurst(P.x,P.z,'gem',16,8)}}
  if(KA.dashT>0){KA.dashT-=dt;KA.trailAcc-=dt;if(KA.trailAcc<=0){KA.trailAcc=.04;
    for(let i=0;i<3;i++)kPart(P.x+rnd(-.4,.4),.7+Math.random()*.8,P.z+rnd(-.4,.4),rnd(-2,2),rnd(1,4),rnd(-2,2),KA.dashEl,.5,1+Math.random());
    if(KA.fields.length<14){const m=new THREE.Mesh(KG,new THREE.MeshBasicMaterial({color:kcol(KA.dashEl),transparent:true,opacity:.9,blending:THREE.AdditiveBlending,depthWrite:false}));
      m.position.set(P.x,.55,P.z);m.rotation.y=Math.random()*3;scene.add(m);KA.fields.push({m,x:P.x,z:P.z,t:0,life:1.6,tk:.1,el:KA.dashEl})}}}
  const u=KA.ult;if(u){u.t+=dt;
    if(u.type==='cut'){for(const[tt,i]of[[.18,0],[.42,1],[.66,2]])if(u.n===i&&u.t>=tt){u.n=i+1;const el=KA.ELS[i];applyEl(el);kRing(P.x,P.z,el,5,.5);kBurst(P.x,P.z,el,12,8);kStreak(P.x,P.z,P.face+(i-1)*.9,10,2.6,el,.5,1.2);shake=Math.max(shake,.25)}
      if(!P.mv&&u.t>.5){kFlash(.3);KA.ELS.forEach((el,i)=>{kRing(P.x,P.z,el,6+i*2,.6);kBurst(P.x,P.z,el,10,9)});shake=Math.max(shake,.5);hs(.1);KA.ult=null}}
    else if(u.type==='promise'){if(u.t>1.1)KA.ult=null}
    else if(u.type==='storm'){if(u.t>=u.n*.45){const el=KA.ELS[u.n%3];u.n++;kRing(P.x,P.z,el,6,.55);kBurst(P.x,P.z,el,9,9)}if(P.whirlT<=0&&u.t>.5){KA.ult=null}}}
}
/* the ultimate's camera: a short move that serves the moment, then eases back */
function kaelCam(LK,dt){
  const u=KA.ult;if(!KAEL||!u)return;const t=u.t;let w,yaw,pit,D,fov=30;
  if(u.yaw===undefined)u.yaw=Math.atan2(camera.position.x-P.x,camera.position.z-P.z);
  if(u.type==='cut'){w=cEase(t/.3)*(1-cEase((t-.9)/.5));yaw=u.yaw+.5*cEase(t/1.2);pit=cLerp(.4,.65,cEase(t/1.1));D=cLerp(9,13,cEase(t/1.1));fov=26}
  else if(u.type==='promise'){w=cEase(t/.3)*(1-cEase((t-.7)/.4));yaw=u.yaw+.25*cEase(t);pit=.3;D=7.5;fov=24}
  else{w=cEase(t/.5)*(1-cEase((t-3.4)/.7));yaw=u.yaw+1.4*cEase(t/4);pit=cLerp(.55,.95,cEase(t/2));D=cLerp(12,18,cEase(t/2))}
  if(w<=0)return;const cy=Math.cos(pit),alt=new THREE.Vector3(P.x+Math.sin(yaw)*cy*D,Math.sin(pit)*D+.6,P.z+Math.cos(yaw)*cy*D);
  camera.position.lerp(alt,w);LK.lerp(new THREE.Vector3(P.x,1.3,P.z),w);
  const f=cLerp(30,fov,w);if(Math.abs(camera.fov-f)>.01){camera.fov=f;camera.updateProjectionMatrix()}
}
/* ---- the lab: the tlw page runs the real game, invulnerable with the ultimate always ready, and talks to it by message ---- */
if(LAB){
  const iv=setInterval(()=>{if(typeof startGame!=='function'||!window.ENV||typeof hero==='undefined')return;clearInterval(iv);setTimeout(()=>{
    const t=$('title');if(t)t.style.display='none';document.body.classList.remove('titling');G.mode='survival';startGame()},700)},300);
  addEventListener('message',e=>{const d=e.data;if(!d||!d.kael)return;
    if(d.kael==='set')kaelSet(d.set);
    if(d.kael==='cast'){if(d.what==='E')castActive('kdash');else if(d.what==='R')castActive('kskill');else if(d.what==='ult'){P.charge=1;tryNova()}}})}
