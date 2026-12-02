'use strict';
/* ================= Kael: A rank, fire damage dealer (?kael=1) and the preview lab (?lab=1) =================
   A starter hero: decent, not S rank. Every skill is a sword technique that uses the swordsman's full-body animations; the fire is only the element
   of his attacks (the burn, the flames, the embers), not a gem effect. Story mode has no level-ups and no dash (every hero rolls).
   Basic   : three sword swings, all fire. A hit ignites the enemy (the game's own burn).
   Passive : ember edge. Hits on burning enemies build heat (up to 5): +5% damage per stack, flames lick around his feet. Heat drops after 2.5s of not hitting.
   E       : fire cyclone. The whirl, wreathed in flame, drags enemies in and tags them pulled.
   R       : scorching cleave. The overhead cleave, then a lane of flames along the ground for 4s that slows and burns what stands in it. Crushes pulled enemies.
   Ultimate: inferno rush. The crescent rush (three fast cuts and a spin), each cut leaving burning ground. No camera moves.
   The lab posts messages from the tlw page: {kael:'cast',what:'E'|'R'|'ult'}. */
const _qk=new URLSearchParams(location.search),KAEL=_qk.has('kael'),LAB=_qk.has('lab');
const KA={run:-1,was:-1,ult:null,busy:false,fl:null,heat:0,heatT:0,cur:null,curT:-9,cracks:[],dust:[],fire:[],fl2:[],qk:0,ph:0};
const KP=[],KEG=new THREE.SphereGeometry(.09,5,4),KFG=new THREE.IcosahedronGeometry(.3,0),KDG=new THREE.SphereGeometry(.5,8,6),FIRE=0xff7a2e,FIRE2=0xffc247;
/* skill combos: the cyclone tags what it drags in as pulled, and the cleave that lands on a pulled enemy crushes it (x1.6, dust, a ground crack) */
const KTAG={whirl:'pulled'},KPAY={cleave:['pulled']};
if(KAEL){const f=document.createElement('div');f.id='kflash';f.style.cssText='position:fixed;inset:0;background:#fff;opacity:0;pointer-events:none;z-index:30';document.body.appendChild(f);KA.fl=f}
function kFlash(a=.3){if(!KA.fl)return;KA.fl.animate([{opacity:a},{opacity:0}],{duration:300,easing:'ease-out'})}
function kStreak(x,z,ang,len,w,life=.4,y=1.15){streakFx(x,y,z,ang,len,{life,w});const f=fx[fx.length-1];if(f&&f.mat)f.mat.color.setHex(FIRE)}
/* embers: small glowing sparks that rise and die. flames: little tongues that flicker up from the ground. dust: beige puffs. cracks: dark jagged lines. */
function kEmber(x,y,z,vx,vy,vz,life=.7){if(KP.length>110)return;const m=new THREE.Mesh(chunkG,ARROW_M.fire);m.position.set(x,y,z);const sc=.45+Math.random()*.5;m.scale.setScalar(sc);m.rotation.set(rnd(0,6),rnd(0,6),0);scene.add(m);KP.push({m,vx,vy,vz,t:0,life,g:-6,kind:'ember',s:sc})}
function kFlame(x,z,s=1,life=.7){if(Math.hypot(x-P.x,z-P.z)<2.2||KP.length>110)return; // never on the hero; capped so the screen stays readable
  s=Math.min(s,1.1);const m=new THREE.Mesh(KFG,ARROW_M.fire);m.position.set(x,.45,z);m.scale.set(s*.8,s*1.3,s*.8);scene.add(m);KP.push({m,vx:rnd(-.2,.2),vy:1.3,vz:rnd(-.2,.2),t:0,life,g:0,kind:'flame',s,ph:Math.random()*6})} // a round faceted ember-blob that rises and shrinks, not a spike
const kSparks=(x,z,n=10,sp=7)=>{for(let i=0;i<n;i++){const a=Math.random()*6.283,s=sp*(.4+Math.random()*.6);kEmber(x,.6+Math.random()*.8,z,Math.cos(a)*s,2+Math.random()*4,Math.sin(a)*s,.5+Math.random()*.4)}};
function kDust(x,z,n=8,spread=1.6,sz=1){for(let i=0;i<n;i++){const m=new THREE.Mesh(KDG,new THREE.MeshBasicMaterial({color:0xd9c8a6,transparent:true,opacity:.55,depthWrite:false}));m.position.set(x+rnd(-spread,spread),.3,z+rnd(-spread,spread));m.scale.setScalar(.4*sz);scene.add(m);KA.dust.push({m,t:0,life:.7+Math.random()*.4,vy:1+Math.random()*1.5,s:sz})}}
function kCrack(x,z,ang,len){let cx=x,cz=z,a=ang;const g=new THREE.Group();
  for(let i=0;i<Math.ceil(len/1.6);i++){const seg=1.2+Math.random()*.6,m=new THREE.Mesh(new THREE.BoxGeometry(.28+Math.random()*.2,.04,seg),new THREE.MeshBasicMaterial({color:0x2a1d14,transparent:true,opacity:.9,depthWrite:false}));
    m.position.set(cx+Math.sin(a)*seg/2,.06,cz+Math.cos(a)*seg/2);m.rotation.y=a;g.add(m);cx+=Math.sin(a)*seg;cz+=Math.cos(a)*seg;a+=rnd(-.35,.35)}
  scene.add(g);KA.cracks.push({g,t:0,life:2.2})}
/* burning ground: a dim glowing patch with flames and embers; enemies standing in it are slowed and keep burning */
function kPatch(x,z,r,life){const d=new THREE.Mesh(new THREE.CircleGeometry(r,24).rotateX(-Math.PI/2),new THREE.MeshBasicMaterial({color:0xe8702a,transparent:true,opacity:.22,depthWrite:false})),rg=new THREE.Mesh(new THREE.RingGeometry(r*.92,r,40).rotateX(-Math.PI/2),new THREE.MeshBasicMaterial({color:0xc4491a,transparent:true,opacity:.7,depthWrite:false}));
  d.position.set(x,.07,z);rg.position.set(x,.08,z);scene.add(d,rg);KA.fire.push({d,rg,x,z,r,t:0,life,tk:0,fk:0})}
const kHit=(e,dmg,o)=>{KA.busy=true;hitEnemy(e,dmg*.6,o);KA.busy=false};
const kAlive=e=>e&&e.state!=='spawn'&&e.state!=='dead';
const kAim=()=>{const t=P.tgt&&P.tgt.state!=='dead'?P.tgt:null;return t?Math.atan2(t.x-P.x,t.z-P.z):P.face};
function kaelFx(dt){
  for(let i=KP.length-1;i>=0;i--){const p=KP[i];p.t+=dt;const k=p.t/p.life;p.vy+=p.g*dt;p.m.position.x+=p.vx*dt;p.m.position.y=Math.max(.05,p.m.position.y+p.vy*dt);p.m.position.z+=p.vz*dt;
    if(p.kind==='flame'){const f=1-k*k;p.m.scale.set(p.s*.8*f,p.s*1.3*f,p.s*.8*f)}else{p.m.rotation.x+=dt*7;p.m.rotation.y+=dt*5;p.m.scale.setScalar(Math.max(.02,p.s*(1-k)))}
    if(k>=1){p.m.traverse(o=>{if(o!==p.m&&o.geometry)o.geometry.dispose()});scene.remove(p.m);KP.splice(i,1)}}
  for(let i=KA.dust.length-1;i>=0;i--){const d=KA.dust[i];d.t+=dt;const k=d.t/d.life;d.m.position.y+=d.vy*dt;d.m.scale.setScalar(d.s*(.4+k*1.3));d.m.material.opacity=.55*(1-k);if(k>=1){scene.remove(d.m);d.m.material.dispose();KA.dust.splice(i,1)}}
  for(let i=KA.cracks.length-1;i>=0;i--){const c=KA.cracks[i];c.t+=dt;const k=c.t/c.life;c.g.children.forEach(m=>m.material.opacity=.9*Math.min(1,(1-k)*2.5));if(k>=1){c.g.children.forEach(m=>{m.geometry.dispose();m.material.dispose()});scene.remove(c.g);KA.cracks.splice(i,1)}}
  for(let i=KA.fire.length-1;i>=0;i--){const f=KA.fire[i];f.t+=dt;f.fk-=dt;f.tk-=dt;const k=f.t/f.life;f.d.material.opacity=.22*(1-k*k);f.rg.material.opacity=.7*(1-k*k);
    if(f.fk<=0){f.fk=.15;const a=Math.random()*6.283,r=Math.sqrt(Math.random())*f.r;kFlame(f.x+Math.cos(a)*r,f.z+Math.sin(a)*r,.7+Math.random()*.5,.5);if(Math.random()<.5)kEmber(f.x+Math.cos(a)*r,.4,f.z+Math.sin(a)*r,rnd(-.4,.4),rnd(1.2,2.6),rnd(-.4,.4),.9)}
    if(f.tk<=0&&!G.title&&!G.paused){f.tk=.4;for(const e of enemies)if(kAlive(e)&&Math.hypot(e.x-f.x,e.z-f.z)<f.r+e.T.r){e.kSlow=G.time+.7;kHit(e,9,{x:f.x,z:f.z,kb:0,el:'fire',bonus:1,kind:'prism'})}}
    if(k>=1){scene.remove(f.d,f.rg);f.d.geometry.dispose();f.d.material.dispose();f.rg.geometry.dispose();f.rg.material.dispose();KA.fire.splice(i,1)}}
}
function kaelInit(){P.slots=['whirl','cleave'];for(const k of P.slots)U[k]=Math.max(1,U[k]||0);P.acd={};P.elMode='cycle';applyEl('fire');KA.was=-1;KA.ult=null;KA.heat=0;KA.cur=null;renderActs()}
function kaelSet(){}
{const _gx=gainXp;gainXp=function(n){if(KAEL&&(G.mode==='story'||LAB))return;return _gx.apply(this,arguments)}} // no xp, so no level-up banner either
/* ---- combos, heat, slow ---- */
function kTagFx(e){popNum(e.x,2.8,e.z,e.kTag.t,'dot','#ffffff');kDust(e.x,e.z,3,.6,.7)}
function kCrush(e){const a=Math.atan2(e.x-P.x,e.z-P.z);popNum(e.x,3.2,e.z,'crush!','dot','#ffffff');kDust(e.x,e.z,8,1.2,1.2);kSparks(e.x,e.z,12,8);kStreak(e.x,e.z,a+.8,6,1.8,.3);kStreak(e.x,e.z,a-.8,6,1.8,.3);kCrack(e.x,e.z,a+rnd(-1,1),5);shake=Math.max(shake,.35);hs(.07);sfx('nova')}
{const _hit=hitEnemy;hitEnemy=function(e,base,o){
  if(KAEL&&e&&!KA.busy&&o&&o.x!==undefined&&!e.isRock&&e.state!=='dead'){
    const live=e.kTag&&e.kTag.until>G.time?e.kTag.t:null;
    if(KA.cur&&G.time-KA.curT<2.4){
      if(live&&KPAY[KA.cur]&&KPAY[KA.cur].includes(live)){base*=1.6;e.kTag=null;kCrush(e)}
      else if(KTAG[KA.cur]&&!live){e.kTag={t:KTAG[KA.cur],until:G.time+3.5};kTagFx(e)}}
    if(o.kind==='sword'&&KA.heat>0)base*=1+.05*KA.heat}
  const wasBurning=e&&e.burn>0,r=_hit.call(this,e,base,o);
  if(KAEL&&!KA.busy&&o&&o.kind==='sword'&&wasBurning&&e&&e.state!=='dead'&&!e.isRock){KA.heat=Math.min(5,KA.heat+1);KA.heatT=2.5}
  return r}}
{const _cast=castActive;castActive=function(k){const b=(P.acd&&P.acd[k])||0;const r=_cast.apply(this,arguments);if(KAEL&&P.acd&&(P.acd[k]||0)>b){KA.cur=k;KA.curT=G.time;
  if(k==='cleave'){const a=P.face;setTimeout(()=>{if(!P.alive)return;const ax=P.x,az=P.z;kStreak(ax+Math.sin(a)*4,az+Math.cos(a)*4,a,9,2.4,.45);kFlash(.12);shake=Math.max(shake,.3);sfx('nova');
    for(let j=0;j<6;j++)setTimeout(()=>{kPatch(ax+Math.sin(a)*(1.8+j*1.6),az+Math.cos(a)*(1.8+j*1.6),1.7,4);kDust(ax+Math.sin(a)*(1.8+j*1.6),az+Math.cos(a)*(1.8+j*1.6),2,.8,.9)},j*45)},260)}}
  return r}}
/* ---- the ultimate: inferno rush, no camera moves ---- */
{const _tn=tryNova;tryNova=function(){
  if(!KAEL||P.weapon!=='sword'||G.title)return _tn.apply(this,arguments);
  if(!P.alive||P.charge<1||G.paused||KA.ult)return;if(skBusy()||P.roll>0){P.qk='ULT';return}
  P.charge=0;tallyStart(1);sfx('levelUp');startMove("rush");P.mv.lv=2;P.inv=Math.max(P.inv,.5);KA.ult={t:0,n:0};KA.cur='rush';KA.curT=G.time;popNum(P.x,3.4,P.z,'inferno rush','dot','#ffffff')}}
function kaelTick(dt,raw){
  kaelFx(raw||dt);
  if(G.title||G.paused||!P.alive||P.weapon!=='sword')return;
  if(KA.run!==G.runId){KA.run=G.runId;kaelInit()}
  if(G.mode==='story'||LAB){G.pendingLv=0;document.body.classList.add('nolv')}
  if(LAB){P.hp=P.max;if(!KA.ult&&P.charge<1)P.charge=1;for(const k of P.slots)if((P.acd[k]||0)>1.5)P.acd[k]=1.5}
  applyEl('fire');KA.was=P.atkT;
  // passive: heat fades when you stop hitting, and flames lick around his feet while it is up
  if(KA.heat>0){KA.heatT-=dt;if(KA.heatT<=0)KA.heat=0;else if(Math.random()<dt*4*KA.heat){const a=Math.random()*6.283,r=1.5+Math.random()*.6;kFlame(P.x+Math.cos(a)*r,P.z+Math.sin(a)*r,.4+.05*KA.heat,.45)}}
  // fire cyclone: the whirl wreathed in flame, dragging enemies in
  if(P.whirlT>0&&KA.cur==='whirl'){
    KA.ph+=dt*9;for(let i=0;i<2;i++){const a=KA.ph+i*3.14;if(Math.random()<.5)kFlame(P.x+Math.cos(a)*3.1,P.z+Math.sin(a)*3.1,.6,.4)} // a low ring of flame travelling around him, clear of the body so the blade stays in view
    if(Math.random()<dt*6){const a=KA.ph*1.2;kStreak(P.x+Math.sin(a)*2.5,P.z+Math.cos(a)*2.5,a+1.57,4.5,1.3,.25,.9)}
    for(const e of enemies){if(!kAlive(e))continue;const dx=P.x-e.x,dz=P.z-e.z,d=Math.hypot(dx,dz);if(d<8+e.T.r&&d>2.6){const st=Math.min(8*dt,d-2.6);e.x+=dx/d*st;e.z+=dz/d*st}}} // they gather just inside the blade's reach, not on top of him, so the hit flames stay off his body
  // slow: an enemy in flames keeps only part of the ground it would cover this step
  for(const e of enemies){if(!kAlive(e)){e.kpx=undefined;continue}
    if(e.kSlow>G.time&&e.kpx!==undefined){e.x-=(e.x-e.kpx)*.45;e.z-=(e.z-e.kpz)*.45}e.kpx=e.x;e.kpz=e.z}
  // inferno rush: each cut leaves burning ground and a flare of embers
  const u=KA.ult;if(u){u.t+=(raw||dt);
    if(P.mv){ // while he rushes, the sword and his path burn: a trail of flames, embers streaming off the blade, burning ground along the line
      {const bx=P.x-Math.sin(P.face)*1.8,bz=P.z-Math.cos(P.face)*1.8;kFlame(bx+rnd(-.5,.5),bz+rnd(-.5,.5),.9,.55);if(Math.random()<.4)kEmber(bx+rnd(-.4,.4),.7,bz+rnd(-.4,.4),rnd(-1,1),rnd(1.5,3),rnd(-1,1),.7)}
      u.pk=(u.pk||0)-dt;if(u.pk<=0&&KA.fire.length<14){u.pk=.09;kPatch(P.x,P.z,1.3,2.6)}}
    for(const tt of[.18,.42,.66])if(u.t>=tt&&u.n<[.18,.42,.66].indexOf(tt)+1){u.n=[.18,.42,.66].indexOf(tt)+1;kSparks(P.x,P.z,6,8);kStreak(P.x,P.z,P.face+(u.n-2)*.9,11,2.8,.5,1.2);kStreak(P.x,P.z,P.face+(u.n-2)*.9+1.57,6,1.4,.35,1.2);kFlash(.1);shake=Math.max(shake,.22)}
    if(!P.mv&&u.t>.5&&!u.done){u.done=true; // the finish: a ring of fire pillars erupts around him
      kFlash(.3);shake=Math.max(shake,.5);hs(.1);sfx('nova');kPatch(P.x,P.z,4.2,3.5);kSparks(P.x,P.z,10,10);
      for(let j=0;j<8;j++){const a=j/8*6.283,x=P.x+Math.cos(a)*3.6,z=P.z+Math.sin(a)*3.6;setTimeout(()=>{for(let q=0;q<5;q++)setTimeout(()=>kFlame(x+rnd(-.3,.3),z+rnd(-.3,.3),1.8+q*.3,.7),q*45);kSparks(x,z,3,5)},j*35)}
      for(const e of enemies)if(kAlive(e)&&Math.hypot(e.x-P.x,e.z-P.z)<4.6+e.T.r){kHit(e,95,{x:P.x,z:P.z,kb:8,el:'fire',bonus:1,kind:'sword'});e.stun=Math.max(e.stun||0,.6)}
      setTimeout(()=>KA.ult=null,300)}}
}
function kaelCam(){} // an A rank ultimate does not take the camera
/* ---- the lab: the tlw page runs the real game, invulnerable with the ultimate always ready, and talks to it by message ---- */
if(LAB){
  const iv=setInterval(()=>{if(typeof startGame!=='function'||!window.ENV||typeof hero==='undefined')return;clearInterval(iv);setTimeout(()=>{
    const t=$('title');if(t)t.style.display='none';document.body.classList.remove('titling');G.mode='survival';startGame()},700)},300);
  addEventListener('message',e=>{const d=e.data;if(!d||!d.kael)return;
    if(d.kael==='cast'){if(d.what==='E')castActive(P.slots[0]);else if(d.what==='R')castActive(P.slots[1]);else if(d.what==='ult'){P.charge=1;tryNova()}}})}
