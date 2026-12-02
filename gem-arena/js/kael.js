'use strict';
/* ================= Kael's kit (?kael=A|B|C|D) and the preview lab (?lab=1) =================
   Built on the swordsman's own systems so it plays and looks like the game. Story mode has no level-ups and no dash (every hero already rolls).
   Shared: the basic attack cycles fire, water, nature (applyEl). Each kit = passive + E skill + R skill + ultimate:
   A spectrum lens : spectrum passive, prism beam, gem lance, sunrise slash
   B crown caller  : echo passive, write it down (marks), chain orb, crown fall
   C gravity gem   : underdog passive, gravity gem (pull + burst), oath ring (zone), prism lighthouse
   D chain reaction: spectrum passive, chain orb, gravity gem, crown fall
   The lab posts messages from the tlw page: {kael:'set',set:'B'} and {kael:'cast',what:'E'|'R'|'ult'}. Skill damage is scaled by KDM so skills stay below the basic's rhythm. */
const _qk=new URLSearchParams(location.search),KAEL=_qk.has('kael'),LAB=_qk.has('lab'),KDM=.6;
const KSETS={A:{pas:'spectrum',e:'beam',r:'lance',ult:'sun'},B:{pas:'echo',e:'mark',r:'orb',ult:'crown'},C:{pas:'underdog',e:'anchor',r:'oath',ult:'lh'},D:{pas:'spectrum',e:'orb',r:'anchor',ult:'crown'}};
const KA={run:-1,i:0,was:-1,sw:0,ult:null,ELS:['fire','water','nature'],busy:false,fl:null,set:KSETS[(_qk.get('kael')||'A').toUpperCase()]?(_qk.get('kael')||'A').toUpperCase():'A',saved:false,
  lances:[],orbs:[],anch:[],marks:[],zone:null,drops:[],inw:[],beams:null};
const KP=[],KR=[],KG=new THREE.OctahedronGeometry(.28),KRG=new THREE.RingGeometry(.85,1,56).rotateX(-Math.PI/2);
const K_SK={
  beam:['prism beam','sword skill: a beam of light splits into fire, water and nature in a narrow fan','<path d="M4 12h6M10 12l10-6M10 12h10M10 12l10 6"/>'],
  lance:['gem lance','sword skill: throw a crystal lance that sticks in the ground and bursts a moment later','<path d="M4 20L18 6M18 6l-5 1M18 6l-1 5"/>'],
  mark:['write it down','sword skill: mark nearby enemies, they take 30% more damage for 6 seconds','<path d="M5 5l14 14M19 5L5 19"/>'],
  orb:['chain orb','sword skill: a gem orb jumps between up to four enemies','<circle cx="6" cy="17" r="2"/><circle cx="12" cy="7" r="2"/><circle cx="18" cy="15" r="2"/><path d="M7 15l4-6M14 8l3 5"/>'],
  anchor:['gravity gem','sword skill: plant a gem that pulls enemies in, then bursts','<path d="M12 4v16M5 12h14M8 8l8 8M16 8l-8 8"/>'],
  oath:['oath ring','sword skill: a ring on the ground slows enemies inside and makes your hits stronger','<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3"/>']};
function kaelDefs(){const s=KSETS[KA.set];
  UPS.kE=[K_SK[s.e][0],K_SK[s.e][1],3,1,1];UPS.kR=[K_SK[s.r][0],K_SK[s.r][1],3,1,1];ACI.kE=K_SK[s.e][2];ACI.kR=K_SK[s.r][2];ACD.kE=l=>7-(l-1);ACD.kR=l=>9-(l-1);U.kE=U.kR=1}
if(KAEL){kaelDefs();const f=document.createElement('div');f.id='kflash';f.style.cssText='position:fixed;inset:0;background:#fff;opacity:0;pointer-events:none;z-index:30';document.body.appendChild(f);KA.fl=f}
const kcol=el=>EL[el].hex;
function kPart(x,y,z,vx,vy,vz,el,life,size=1){const m=new THREE.Mesh(KG,new THREE.MeshBasicMaterial({color:kcol(el),transparent:true,opacity:1,blending:THREE.AdditiveBlending,depthWrite:false}));
  m.position.set(x,y,z);m.scale.setScalar(size);m.rotation.set(rnd(0,6),rnd(0,6),0);scene.add(m);KP.push({m,vx,vy,vz,t:0,life,s:size})}
function kRing(x,z,el,R,life,y=.2){const m=new THREE.Mesh(KRG,new THREE.MeshBasicMaterial({color:kcol(el),transparent:true,opacity:.9,blending:THREE.AdditiveBlending,depthWrite:false,depthTest:false,side:THREE.DoubleSide}));
  m.renderOrder=6;m.position.set(x,y,z);scene.add(m);KR.push({m,t:0,life,R})}
function kStreak(x,z,ang,len,w,el,life=.5,y=1.15){streakFx(x,y,z,ang,len,{life,w});const f=fx[fx.length-1];if(f&&f.mat)f.mat.color.setHex(kcol(el))}
function kFlash(a=.5){if(!KA.fl)return;KA.fl.animate([{opacity:a},{opacity:0}],{duration:420,easing:'ease-out'})}
function kBurst(x,z,el,n=22,sp=9){for(let i=0;i<n;i++){const a=Math.random()*6.283,s=sp*(.4+Math.random()*.6);kPart(x,.8+Math.random()*.8,z,Math.cos(a)*s,3+Math.random()*5,Math.sin(a)*s,el,.7+Math.random()*.4,.8+Math.random()*1.2)}}
const kHit=(e,dmg,o)=>{KA.busy=true;hitEnemy(e,dmg*KDM,o);KA.busy=false};
const kAlive=e=>e&&e.state!=='spawn'&&e.state!=='dead';
const kNear=(x,z,R,skip)=>{let b=null,bd=R;for(const e of enemies){if(!kAlive(e)||(skip&&skip.has(e)))continue;const d=Math.hypot(e.x-x,e.z-z);if(d<bd){bd=d;b=e}}return b};
const kAim=()=>{const t=P.tgt&&P.tgt.state!=='dead'?P.tgt:kNear(P.x,P.z,16);const a=t?Math.atan2(t.x-P.x,t.z-P.z):P.face;P.face=a;return{a,t}};
const kEl=()=>P.el==='gem'?KA.ELS[KA.i]:P.el;
function kMesh(geo,el,op=.9){const m=new THREE.Mesh(geo,new THREE.MeshBasicMaterial({color:kcol(el),transparent:true,opacity:op,blending:THREE.AdditiveBlending,depthWrite:false,depthTest:false,side:THREE.DoubleSide}));m.renderOrder=6;scene.add(m);return m}
const kDrop=m=>{scene.remove(m);m.geometry&&m.geometry!==KG&&m.geometry!==KRG&&m.geometry.dispose();m.material.dispose()};

/* ---- the running effects ---- */
function kaelFx(dt){
  for(let i=KP.length-1;i>=0;i--){const p=KP[i];p.t+=dt;p.vy-=11*dt;p.m.position.x+=p.vx*dt;p.m.position.y=Math.max(.1,p.m.position.y+p.vy*dt);p.m.position.z+=p.vz*dt;p.m.rotation.x+=dt*5;p.m.rotation.y+=dt*4;
    const k=p.t/p.life;p.m.material.opacity=Math.max(0,1-k);p.m.scale.setScalar(p.s*(1-k*.5));if(k>=1){kDrop(p.m);KP.splice(i,1)}}
  for(let i=KR.length-1;i>=0;i--){const r=KR[i];r.t+=dt;const k=r.t/r.life;r.m.scale.setScalar(.5+cEase(k)*r.R);r.m.material.opacity=.9*(1-k);if(k>=1){kDrop(r.m);KR.splice(i,1)}}
  for(let i=KA.inw.length-1;i>=0;i--){const r=KA.inw[i];r.t+=dt;const k=r.t/r.life;r.m.scale.setScalar(Math.max(.3,r.R*(1-cEase(k))));r.m.material.opacity=.2+.7*k;if(k>=1){kDrop(r.m);KA.inw.splice(i,1)}}
  if(G.title||G.paused)return;
  // gem lance: flies, sticks, then bursts
  for(let i=KA.lances.length-1;i>=0;i--){const l=KA.lances[i];l.t+=dt;
    if(l.t<.22){const k=cEase(l.t/.22);l.m.position.set(cLerp(l.x0,l.x,k),cLerp(1.2,.7,k),cLerp(l.z0,l.z,k))}
    else{l.m.position.set(l.x,.7,l.z);l.ring.material.opacity=.4+.4*Math.sin(l.t*30);l.ring.scale.setScalar(3.2*(.8+.2*Math.sin(l.t*20)))}
    if(l.t>=1.0){kRing(l.x,l.z,l.el,5,.5);kBurst(l.x,l.z,l.el,16,9);shake=Math.max(shake,.25);sfx('nova');
      for(const e of enemies)if(kAlive(e)&&Math.hypot(e.x-l.x,e.z-l.z)<3.2+e.T.r){kHit(e,70,{x:l.x,z:l.z,kb:7,el:l.el,bonus:1,kind:'sword'});e.stun=Math.max(e.stun||0,.5)}
      kDrop(l.m);kDrop(l.ring);KA.lances.splice(i,1)}}
  // chain orb: jumps to the next nearest enemy, a new element each jump
  for(let i=KA.orbs.length-1;i>=0;i--){const o=KA.orbs[i];o.t+=dt;if(!kAlive(o.tg)){o.tg=kNear(o.x,o.z,9,o.hit);if(!o.tg){kDrop(o.m);KA.orbs.splice(i,1);continue}}
    const dx=o.tg.x-o.x,dz=o.tg.z-o.z,d=Math.hypot(dx,dz)||1,st=34*dt;o.x+=dx/d*Math.min(st,d);o.z+=dz/d*Math.min(st,d);o.m.position.set(o.x,1.2,o.z);o.m.rotation.y+=dt*9;
    kPart(o.x,1.2,o.z,rnd(-1,1),rnd(0,2),rnd(-1,1),o.el,.35,.8);
    if(d<1.1+o.tg.T.r){o.hit.add(o.tg);kHit(o.tg,42,{x:o.x,z:o.z,kb:4,el:o.el,bonus:1,kind:'sword'});kRing(o.tg.x,o.tg.z,o.el,2.6,.35);kBurst(o.tg.x,o.tg.z,o.el,8,6);sfx('hit');o.n++;o.el=KA.ELS[(KA.ELS.indexOf(o.el)+1)%3];o.m.material.color.setHex(kcol(o.el));
      o.tg=o.n>=4?null:kNear(o.x,o.z,9,o.hit);if(!o.tg){kDrop(o.m);KA.orbs.splice(i,1)}}}
  // gravity gem: plants, pulls, bursts
  for(let i=KA.anch.length-1;i>=0;i--){const a=KA.anch[i];a.t+=dt;a.m.rotation.y+=dt*3;a.m.position.y=.9+.15*Math.sin(a.t*8);
    if(a.t>.3&&a.t<1.2){a.rt-=dt;if(a.rt<=0){a.rt=.18;const m=kMesh(KRG,'water',.2);m.position.set(a.x,.25,a.z);KA.inw.push({m,t:0,life:.5,R:7})}
      for(const e of enemies)if(kAlive(e)){const dx=a.x-e.x,dz=a.z-e.z,d=Math.hypot(dx,dz);if(d<8&&d>.9){const s=Math.min(10*dt,d-.9);e.x+=dx/d*s;e.z+=dz/d*s}}}
    if(a.t>=1.2){kRing(a.x,a.z,'water',6,.55);kRing(a.x,a.z,'fire',4,.5);kBurst(a.x,a.z,'water',18,9);shake=Math.max(shake,.35);hs(.06);sfx('nova');
      for(const e of enemies)if(kAlive(e)&&Math.hypot(e.x-a.x,e.z-a.z)<4+e.T.r){kHit(e,58,{x:a.x,z:a.z,kb:6,el:'water',bonus:1,kind:'sword'});e.stun=Math.max(e.stun||0,.7)}
      kDrop(a.m);KA.anch.splice(i,1)}}
  // write it down: a marker floats over each marked enemy, and breaks when it dies or runs out
  for(let i=KA.marks.length-1;i>=0;i--){const k=KA.marks[i];k.m.position.set(k.e.x,2.7+.15*Math.sin(G.time*6+i),k.e.z);k.m.rotation.y+=dt*4;
    if(!kAlive(k.e)||G.time>k.e.kMark){if(!kAlive(k.e)){kBurst(k.e.x,k.e.z,'gem',8,7);kRing(k.e.x,k.e.z,'gem',3,.4)}kDrop(k.m);KA.marks.splice(i,1)}}
  // oath ring: slows and chills inside, our hits are stronger there
  const z=KA.zone;if(z){z.t-=dt;z.tk-=dt;z.ring.rotation.y+=dt*.6;z.ring.material.opacity=.45+.15*Math.sin(G.time*5)*(z.t>1?1:z.t);
    if(z.tk<=0){z.tk=.5;for(let j=0;j<8;j++){const a=Math.random()*6.283,r=Math.random()*z.r;kPart(z.x+Math.cos(a)*r,.2,z.z+Math.sin(a)*r,0,rnd(2,4),0,'gem',.8,1)}
      for(const e of enemies)if(kAlive(e)&&Math.hypot(e.x-z.x,e.z-z.z)<z.r+e.T.r)kHit(e,8,{x:z.x,z:z.z,kb:0,el:'water',bonus:1,kind:'prism'})}
    if(z.t<=0){kDrop(z.ring);KA.zone=null}}
  // crown fall: shards drop on marked spots
  for(let i=KA.drops.length-1;i>=0;i--){const d=KA.drops[i];d.t+=dt;
    if(d.t<d.delay){d.warn.material.opacity=.3+.4*Math.sin(d.t*24);d.warn.scale.setScalar(3.4)}
    else{const k=Math.min(1,(d.t-d.delay)/.16);d.m.visible=true;d.m.position.set(d.x,cLerp(15,1.6,k*k),d.z);d.warn.material.opacity=.4;
      if(k>=1){kRing(d.x,d.z,d.el,5,.5);kBurst(d.x,d.z,d.el,16,10);shake=Math.max(shake,.35);hs(.05);sfx('nova');
        for(const e of enemies)if(kAlive(e)&&Math.hypot(e.x-d.x,e.z-d.z)<3.3+e.T.r){kHit(e,85,{x:d.x,z:d.z,kb:8,el:d.el,bonus:1,kind:'sword'});e.stun=Math.max(e.stun||0,.5)}
        kDrop(d.m);kDrop(d.warn);KA.drops.splice(i,1)}}}
}
function kaelInit(){P.slots=['kE','kR'];kaelDefs();P.acd.kE=P.acd.kR=0;P.elMode='cycle';KA.i=0;KA.was=-1;KA.sw=0;KA.ult=null;KA.saved=false;applyEl('fire');renderActs();
  if(KA.zone){kDrop(KA.zone.ring);KA.zone=null}
  if(!KA.beams){KA.beams=[0,1,2].map(i=>{const m=kMesh(new THREE.PlaneGeometry(11,1.5).translate(5.5,0,0).rotateX(-Math.PI/2),KA.ELS[i],.55);m.visible=false;return m})}}
function kaelSet(s){if(!KSETS[s])return;KA.set=s;kaelInit()}
/* ---- passives and damage modifiers ---- */
{const _hit=hitEnemy;hitEnemy=function(e,base,o){
  if(KAEL&&o&&(o.kind==='sword'||o.kind==='prism')){
    if(KSETS[KA.set].pas==='underdog'){const f=P.hp/P.max;if(f<.6)base*=1+.6*(.6-f)/.6}
    if(e&&e.kMark>G.time)base*=1.3;
    if(KA.zone&&Math.hypot(P.x-KA.zone.x,P.z-KA.zone.z)<KA.zone.r)base*=1.25}
  const r=_hit.call(this,e,base,o);
  if(KAEL&&!KA.busy&&KSETS[KA.set].pas==='spectrum'&&o&&o.el&&EL[o.el]&&o.kind==='sword'&&e&&e.state!=='dead'&&!e.isRock&&e.x!==undefined)kaelSpec(e,o.el);return r}}
function kaelSpec(e,el){
  if(!KA.ELS.includes(el))return;e.kS=e.kS||{};e.kS[el]=G.time;
  if(KA.ELS.every(x=>e.kS[x]!==undefined&&G.time-e.kS[x]<4)){
    e.kS=null;kRing(e.x,e.z,'fire',6,.6);kRing(e.x,e.z,'water',4.5,.7);kRing(e.x,e.z,'nature',3,.8);
    KA.ELS.forEach((x,i)=>kBurst(e.x,e.z,x,10,8+i*2));kFlash(.12);shake=Math.max(shake,.25);hs(.06);popNum(e.x,3,e.z,'full spectrum','dot','#ffffff');sfx('nova');
    for(const o of [...enemies])if(kAlive(o)&&Math.hypot(o.x-e.x,o.z-e.z)<4.5+o.T.r)kHit(o,55,{x:e.x,z:e.z,kb:7,el:'gem',bonus:1,kind:'prism'})}}
{const _hurt=hurtPlayer;hurtPlayer=function(dmg,fx_,fz,el,noStatus){
  if(KAEL&&KSETS[KA.set].pas==='underdog'&&!KA.saved&&P.alive&&dmg>=P.hp){KA.saved=true;dmg=Math.max(0,P.hp-1);popNum(P.x,3,P.z,'not yet!','dot','#ffffff');kRing(P.x,P.z,'gem',7,.6);kBurst(P.x,P.z,'gem',16);kFlash(.22)}
  return _hurt.call(this,dmg,fx_,fz,el,noStatus)}}
function kaelEcho(){const a=P.face,el=KA.ELS[KA.i];kStreak(P.x+Math.sin(a)*3.2,P.z+Math.cos(a)*3.2,a,9,2.2,el,.35);kBurst(P.x+Math.sin(a)*3,P.z+Math.cos(a)*3,el,6,6);popNum(P.x,2.8,P.z,'echo','dot','#ffffff');
  for(const e of enemies){if(!kAlive(e))continue;const dx=e.x-P.x,dz=e.z-P.z,d=Math.hypot(dx,dz);if(d<7&&angDiff(a,Math.atan2(dx,dz))<.55)kHit(e,40,{x:P.x,z:P.z,kb:3,el,bonus:1,kind:'sword'})}}
/* ---- skills ---- */
{const _cast=castActive;castActive=function(k){
  if(!KAEL||(k!=='kE'&&k!=='kR'))return _cast.apply(this,arguments);
  if(!P.alive||G.paused||P.roll>0||KA.ult)return;if((P.acd[k]||0)>0)return;if(skBusy()){P.qk=k;return}tallyStart();
  P.acd[k]=ACD[k](U[k])*CDM();P.acdMax=P.acdMax||{};P.acdMax[k]=P.acd[k];P.atkT=-1;P.p0=poseRead();
  const s=KSETS[KA.set][k==='kE'?'e':'r'];({beam:kBeam,lance:kLance,mark:kMark,orb:kOrb,anchor:kAnchor,oath:kOath})[s]()}}
function kBeam(){const{a}=kAim();sfx('nova');shake=Math.max(shake,.2);
  KA.ELS.forEach((el,i)=>{const b=a+(i-1)*.34;kStreak(P.x+Math.sin(b)*5,P.z+Math.cos(b)*5,b,10,1.5,el,.55);for(let j=0;j<8;j++){const d=1+j*1.1;kPart(P.x+Math.sin(b)*d,1.1,P.z+Math.cos(b)*d,0,rnd(.5,2),0,el,.5,.9)}});
  for(const e of enemies){if(!kAlive(e))continue;const dx=e.x-P.x,dz=e.z-P.z,d=Math.hypot(dx,dz);if(d<10+e.T.r&&angDiff(a,Math.atan2(dx,dz))<.62)KA.ELS.forEach(el=>kHit(e,22,{x:P.x,z:P.z,kb:2,el,bonus:1,kind:'sword'}))}}
function kLance(){const{a,t}=kAim(),el=kEl(),d=t?Math.min(10,Math.hypot(t.x-P.x,t.z-P.z)):6;
  const m=kMesh(new THREE.ConeGeometry(.28,2.6,6).rotateX(Math.PI/2),el,.95),ring=kMesh(KRG,el,.5);ring.position.set(P.x+Math.sin(a)*d,.25,P.z+Math.cos(a)*d);m.rotation.y=a;
  KA.lances.push({m,ring,x0:P.x,z0:P.z,x:P.x+Math.sin(a)*d,z:P.z+Math.cos(a)*d,t:0,el});sfx('swing');m.rotation.set(0,a,0)}
function kMark(){kRing(P.x,P.z,'gem',8,.6);sfx('nova');kFlash(.1);
  for(const e of enemies){if(!kAlive(e)||Math.hypot(e.x-P.x,e.z-P.z)>8+e.T.r)continue;e.kMark=G.time+6;if(!KA.marks.some(k=>k.e===e)){const m=kMesh(new THREE.OctahedronGeometry(.5),'gem',.95);KA.marks.push({e,m})}}}
function kOrb(){const{t}=kAim();const tg=t&&kAlive(t)?t:kNear(P.x,P.z,12);if(!tg)return;const el=kEl(),m=kMesh(new THREE.OctahedronGeometry(.45),el,.95);m.position.set(P.x,1.2,P.z);
  KA.orbs.push({m,x:P.x,z:P.z,tg,hit:new Set(),n:0,el,t:0});sfx('swing')}
function kAnchor(){const{a,t}=kAim(),d=t?Math.min(9,Math.hypot(t.x-P.x,t.z-P.z)):6,x=P.x+Math.sin(a)*d,z=P.z+Math.cos(a)*d;
  const m=kMesh(new THREE.OctahedronGeometry(.7),'water',.95);m.position.set(x,.9,z);KA.anch.push({m,x,z,t:0,rt:0});kRing(x,z,'water',3,.35);sfx('swing')}
function kOath(){if(KA.zone){kDrop(KA.zone.ring);KA.zone=null}const ring=kMesh(new THREE.RingGeometry(.88,1,64).rotateX(-Math.PI/2),'gem',.5);ring.position.set(P.x,.12,P.z);ring.scale.setScalar(5);
  KA.zone={x:P.x,z:P.z,r:5,t:5,tk:0,ring};kRing(P.x,P.z,'gem',6,.5);kBurst(P.x,P.z,'gem',14,7);sfx('nova')}
/* ---- ultimates: each is bounded and earned, not a screen clear ---- */
{const _tn=tryNova;tryNova=function(){
  if(!KAEL||P.weapon!=='sword'||G.title)return _tn.apply(this,arguments);
  if(!P.alive||P.charge<1||G.paused||KA.ult)return;if(skBusy()||P.roll>0){P.qk='ULT';return}
  const u=KSETS[KA.set].ult;P.charge=0;tallyStart(1);sfx('levelUp');P.inv=Math.max(P.inv,u==='lh'?2:1.4);const{a}=kAim();
  KA.ult={t:0,type:u,a,n:0,done:false};
  if(u==='sun'||u==='lh')G.slowmo=u==='sun'?.5:0;
  if(u==='crown')kaelCrown();
  const name=u==='sun'?'sunrise':u==='crown'?'crown fall':'prism lighthouse';popNum(P.x,3.6,P.z,name,'dot','#ffffff');
  if(typeof bannerShow==='function')bannerShow('<b>'+name.replace(/(\w+)$/,'<i>$1</i>')+'</b>')}}
function kaelCrown(){
  const used=new Set(),spots=[];for(let i=0;i<5;i++){const e=kNear(P.x,P.z,13,used);if(e){used.add(e);spots.push([e.x,e.z])}else{const a=KA.ult.a+rnd(-.9,.9),d=rnd(4,8);spots.push([P.x+Math.sin(a)*d,P.z+Math.cos(a)*d])}}
  spots.forEach(([x,z],i)=>{const el=KA.ELS[i%3],m=kMesh(new THREE.ConeGeometry(.9,4,5).rotateX(Math.PI),el,.95),warn=kMesh(KRG,el,.5);m.visible=false;warn.position.set(x,.25,z);
    KA.drops.push({m,warn,x,z,t:0,delay:.55+i*.2,el})})}
function kaelTick(dt,raw){
  kaelFx(raw||dt);
  if(G.title||G.paused||!P.alive||P.weapon!=='sword')return;
  if(KA.run!==G.runId){KA.run=G.runId;kaelInit()}
  if(G.mode==='story'||LAB){G.pendingLv=0;document.body.classList.add('nolv')}
  if(LAB){P.hp=P.max;if(!KA.ult&&P.charge<1)P.charge=1;for(const k of['kE','kR'])if((P.acd[k]||0)>1.5)P.acd[k]=1.5}
  if(P.atkT>=0&&KA.was<0){KA.i=(KA.i+1)%3;applyEl(KA.ELS[KA.i]);KA.sw++;if(KSETS[KA.set].pas==='echo'&&KA.sw%4===0)kaelEcho()}KA.was=P.atkT;
  const u=KA.ult;if(u){u.t+=(raw||dt);const s=KSETS[KA.set].ult;
    if(u.type==='sun'){ // charge in slow motion, gather light into the blade, then one clean cut down a line
      if(u.t<.9){G.slowmo=Math.max(G.slowmo||0,.12);for(let i=0;i<2;i++){const a=Math.random()*6.283,r=3.5;kPart(P.x+Math.cos(a)*r,.4+Math.random()*2,P.z+Math.sin(a)*r,-Math.cos(a)*7,rnd(-1,3),-Math.sin(a)*7,KA.ELS[Math.floor(Math.random()*3)],.5,1.1)}}
      else if(!u.done){u.done=true;const a=u.a;kFlash(.4);shake=Math.max(shake,.55);hs(.14);sfx('nova');
        kStreak(P.x+Math.sin(a)*9,P.z+Math.cos(a)*9,a,19,4.6,'gem',.7,1.3);KA.ELS.forEach((el,i)=>kStreak(P.x+Math.sin(a)*9,P.z+Math.cos(a)*9,a+(i-1)*.06,18,1.4,el,.8,1.4));kRing(P.x,P.z,'gem',8,.6);
        for(let j=0;j<10;j++)kBurst(P.x+Math.sin(a)*(j*1.8+1),P.z+Math.cos(a)*(j*1.8+1),KA.ELS[j%3],3,5);
        for(const e of enemies){if(!kAlive(e))continue;const dx=e.x-P.x,dz=e.z-P.z,al=dx*Math.sin(a)+dz*Math.cos(a),pe=Math.abs(dx*Math.cos(a)-dz*Math.sin(a));if(al>-1&&al<17&&pe<2+e.T.r)kHit(e,150,{x:P.x,z:P.z,kb:10,el:'gem',bonus:1,kind:'sword'})}}
      if(u.t>1.6)KA.ult=null}
    else if(u.type==='lh'){ // three beams sweep a full turn around Kael
      const T=2.4,th=u.t/T*Math.PI*2+u.a;KA.beams.forEach((b,i)=>{b.visible=u.t<T;b.position.set(P.x,.9,P.z);b.rotation.y=th+i*2.094});
      if(u.t<T){if(Math.random()<.5)kPart(P.x+rnd(-4,4),.5,P.z+rnd(-4,4),0,rnd(1,3),0,KA.ELS[Math.floor(Math.random()*3)],.5,.9);
        for(const e of enemies){if(!kAlive(e)||Math.hypot(e.x-P.x,e.z-P.z)>11+e.T.r||(e.kLh&&G.time-e.kLh<.45))continue;const ang=Math.atan2(-(e.z-P.z),e.x-P.x);
          for(let i=0;i<3;i++){let d=Math.abs(((ang-(th+i*2.094))%6.2832+9.4248)%6.2832-3.1416);d=3.1416-d;if(d<.22){e.kLh=G.time;kHit(e,38,{x:P.x,z:P.z,kb:5,el:KA.ELS[i],bonus:1,kind:'sword'});kBurst(e.x,e.z,KA.ELS[i],4,5);break}}}}
      else{KA.beams.forEach(b=>b.visible=false);KA.ult=null;kRing(P.x,P.z,'gem',8,.5)}}
    else if(u.type==='crown'){if(u.t>1.9)KA.ult=null}}
  else if(KA.beams&&KA.beams[0].visible)KA.beams.forEach(b=>b.visible=false);
}
/* the ultimate's camera: a short move that serves the moment, then eases back */
function kaelCam(LK,dt){
  const u=KA.ult;if(!KAEL||!u)return;const t=u.t;let w,yaw,pit,D,fov=30;
  if(u.yaw===undefined)u.yaw=Math.atan2(camera.position.x-P.x,camera.position.z-P.z);
  if(u.type==='sun'){w=cEase(t/.5)*(1-cEase((t-1.1)/.5));yaw=u.yaw+.35*cEase(t/1.5);pit=cLerp(.32,.5,cEase(t/1.4));D=cLerp(10,13,cEase(t/1.4));fov=26}
  else if(u.type==='lh'){w=cEase(t/.4)*(1-cEase((t-2)/.6));yaw=u.yaw+1.2*cEase(t/2.4);pit=cLerp(.5,.8,cEase(t/1.5));D=cLerp(12,16,cEase(t/1.5))}
  else{w=cEase(t/.5)*(1-cEase((t-1.4)/.5));yaw=u.yaw+.3*cEase(t/1.8);pit=.7;D=cLerp(13,17,cEase(t/1.2))}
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
    if(d.kael==='cast'){if(d.what==='E')castActive('kE');else if(d.what==='R')castActive('kR');else if(d.what==='ult'){P.charge=1;tryNova()}}})}
