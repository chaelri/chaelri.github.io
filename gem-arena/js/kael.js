'use strict';
/* ================= Kael's kit (?kael=A|B|C|D) and the preview lab (?lab=1) =================
   Kael is a sword fighter, so every skill is a sword technique that uses the swordsman's own full-body animations (rising slash, cleave,
   cross slash, ground quake, whirl, crescent rush). What makes Kael his own: the blade cycles fire, water, nature on every swing, so every
   technique hits in whatever element is up, plus a passive and an ultimate of his own. Story mode has no level-ups and no dash (every hero rolls).
   A duelist     : spectrum passive, rising slash, cross slash, ultimate rank one (the crescent rush, one element per cut)
   B berserker   : underdog passive, cleave, ground quake, ultimate blade storm (a 4s whirl)
   C knight      : echo passive, cleave, rising slash, ultimate mountain splitter (a huge ground quake that cracks the earth)
   D prism blade : spectrum passive, cross slash, shard whirl, ultimate rank one
   The lab posts messages from the tlw page: {kael:'set',set:'B'} and {kael:'cast',what:'E'|'R'|'ult'}. */
const _qk=new URLSearchParams(location.search),KAEL=_qk.has('kael'),LAB=_qk.has('lab');
const KSETS={A:{pas:'spectrum',e:'rising',r:'xslash',ult:'cut'},B:{pas:'underdog',e:'whirl',r:'quake',ult:'storm'},C:{pas:'echo',e:'cleave',r:'rising',ult:'split'},D:{pas:'spectrum',e:'whirl',r:'cleave',ult:'cut'}};
/* skill combos: a setter technique tags every enemy it hits, and the next technique that lands on a tagged enemy pays off (x1.6 and a crush) */
const KTAG={whirl:'pulled',rising:'launched',cleave:'cracked'},KPAY={quake:['pulled','cracked'],cleave:['pulled'],xslash:['launched'],rising:['cracked']};
const KA={run:-1,i:0,was:-1,sw:0,ult:null,ELS:['fire','water','nature'],busy:false,fl:null,set:KSETS[(_qk.get('kael')||'A').toUpperCase()]?(_qk.get('kael')||'A').toUpperCase():'A',saved:false,cracks:[],dust:[],qf:false,cur:null,curT:-9};
const KP=[],KG=new THREE.OctahedronGeometry(.24);
if(KAEL){const f=document.createElement('div');f.id='kflash';f.style.cssText='position:fixed;inset:0;background:#fff;opacity:0;pointer-events:none;z-index:30';document.body.appendChild(f);KA.fl=f}
const kcol=el=>EL[el].hex;
function kPart(x,y,z,vx,vy,vz,el,life,size=1){const m=new THREE.Mesh(KG,new THREE.MeshBasicMaterial({color:kcol(el),transparent:true,opacity:1,blending:THREE.AdditiveBlending,depthWrite:false}));
  m.position.set(x,y,z);m.scale.setScalar(size);m.rotation.set(rnd(0,6),rnd(0,6),0);scene.add(m);KP.push({m,vx,vy,vz,t:0,life,s:size})}
function kStreak(x,z,ang,len,w,el,life=.5,y=1.15){streakFx(x,y,z,ang,len,{life,w});const f=fx[fx.length-1];if(f&&f.mat)f.mat.color.setHex(kcol(el))}
function kFlash(a=.5){if(!KA.fl)return;KA.fl.animate([{opacity:a},{opacity:0}],{duration:360,easing:'ease-out'})}
const kSpark=(x,z,el,n=8,sp=7)=>{for(let i=0;i<n;i++){const a=Math.random()*6.283,s=sp*(.4+Math.random()*.6);kPart(x,.7+Math.random()*.7,z,Math.cos(a)*s,2+Math.random()*4,Math.sin(a)*s,el,.45+Math.random()*.3,.7+Math.random()*.8)}};
/* ground dust: soft beige puffs that rise, swell and fade */
const KDG=new THREE.SphereGeometry(.5,8,6);
function kDust(x,z,n=8,spread=1.6,sz=1){for(let i=0;i<n;i++){const m=new THREE.Mesh(KDG,new THREE.MeshBasicMaterial({color:0xd9c8a6,transparent:true,opacity:.55,depthWrite:false}));m.position.set(x+rnd(-spread,spread),.3,z+rnd(-spread,spread));m.scale.setScalar(.4*sz);scene.add(m);KA.dust.push({m,t:0,life:.7+Math.random()*.4,vy:1+Math.random()*1.5,s:sz})}}
/* a crack in the ground: a dark jagged strip that stays a moment, then fades */
function kCrack(x,z,ang,len){let cx=x,cz=z,a=ang;const g=new THREE.Group();
  for(let i=0;i<Math.ceil(len/1.6);i++){const seg=1.2+Math.random()*.6,m=new THREE.Mesh(new THREE.BoxGeometry(.28+Math.random()*.2,.04,seg),new THREE.MeshBasicMaterial({color:0x2a1d14,transparent:true,opacity:.9,depthWrite:false}));
    m.position.set(cx+Math.sin(a)*seg/2,.06,cz+Math.cos(a)*seg/2);m.rotation.y=a;g.add(m);cx+=Math.sin(a)*seg;cz+=Math.cos(a)*seg;a+=rnd(-.35,.35)}
  scene.add(g);KA.cracks.push({g,t:0,life:2.6})}
const kHit=(e,dmg,o)=>{KA.busy=true;hitEnemy(e,dmg*.6,o);KA.busy=false};
const kAlive=e=>e&&e.state!=='spawn'&&e.state!=='dead';
const kAim=()=>{const t=P.tgt&&P.tgt.state!=='dead'?P.tgt:null;return t?Math.atan2(t.x-P.x,t.z-P.z):P.face};
function kaelFx(dt){
  for(let i=KP.length-1;i>=0;i--){const p=KP[i];p.t+=dt;p.vy-=11*dt;p.m.position.x+=p.vx*dt;p.m.position.y=Math.max(.1,p.m.position.y+p.vy*dt);p.m.position.z+=p.vz*dt;p.m.rotation.x+=dt*5;p.m.rotation.y+=dt*4;
    const k=p.t/p.life;p.m.material.opacity=Math.max(0,1-k);p.m.scale.setScalar(p.s*(1-k*.5));if(k>=1){scene.remove(p.m);p.m.material.dispose();KP.splice(i,1)}}
  for(let i=KA.dust.length-1;i>=0;i--){const d=KA.dust[i];d.t+=dt;const k=d.t/d.life;d.m.position.y+=d.vy*dt;d.m.scale.setScalar(d.s*(.4+k*1.3));d.m.material.opacity=.55*(1-k);if(k>=1){scene.remove(d.m);d.m.material.dispose();KA.dust.splice(i,1)}}
  for(let i=KA.cracks.length-1;i>=0;i--){const c=KA.cracks[i];c.t+=dt;const k=c.t/c.life;c.g.children.forEach(m=>m.material.opacity=.9*Math.min(1,(1-k)*2.5));if(k>=1){c.g.children.forEach(m=>{m.geometry.dispose();m.material.dispose()});scene.remove(c.g);KA.cracks.splice(i,1)}}
}
function kaelInit(){const s=KSETS[KA.set];P.slots=[s.e,s.r];for(const k of P.slots)U[k]=Math.max(1,U[k]||0);P.acd={};P.elMode='cycle';KA.i=0;KA.was=-1;KA.sw=0;KA.ult=null;KA.saved=false;KA.qf=false;applyEl('fire');renderActs()}
function kaelSet(s){if(!KSETS[s])return;KA.set=s;P.whirlT=0;P.quakeT=0;kaelInit()}
/* ---- passives ---- */
{const _hit=hitEnemy;hitEnemy=function(e,base,o){
  if(KAEL&&e&&!KA.busy&&o&&o.x!==undefined&&!e.isRock&&e.state!=='dead'){
    const live=e.kTag&&e.kTag.until>G.time?e.kTag.t:null;
    if(KA.cur&&G.time-KA.curT<2.4){
      if(live&&KPAY[KA.cur]&&KPAY[KA.cur].includes(live)){base*=1.6;e.kTag=null;kCrush(e,live)}
      else if(KTAG[KA.cur]&&!live){e.kTag={t:KTAG[KA.cur],until:G.time+3.5};kTagFx(e)}}
    if(e.kTag&&e.kTag.t==='cracked'&&e.kTag.until>G.time)base*=1.25}
  if(KAEL&&o&&o.kind==='sword'&&KSETS[KA.set].pas==='underdog'){const f=P.hp/P.max;if(f<.6)base*=1+.6*(.6-f)/.6}
  const r=_hit.call(this,e,base,o);
  if(KAEL&&!KA.busy&&KSETS[KA.set].pas==='spectrum'&&o&&o.el&&EL[o.el]&&o.kind==='sword'&&e&&e.state!=='dead'&&!e.isRock&&e.x!==undefined)kaelSpec(e,o.el);return r}}
function kTagFx(e){popNum(e.x,2.8,e.z,e.kTag.t,'dot','#ffffff');kDust(e.x,e.z,3,.6,.7)}
function kCrush(e,tg){const a=Math.atan2(e.x-P.x,e.z-P.z);popNum(e.x,3.2,e.z,tg==='launched'?'juggle!':'crush!','dot','#ffffff');kDust(e.x,e.z,8,1.2,1.2);kSpark(e.x,e.z,KA.ELS[KA.i],10,8);
  kStreak(e.x,e.z,a+.8,6,1.8,KA.ELS[KA.i],.3,1.2);kStreak(e.x,e.z,a-.8,6,1.8,KA.ELS[KA.i],.3,1.2);kCrack(e.x,e.z,a+rnd(-1,1),5);shake=Math.max(shake,.4);hs(.08);sfx('nova')}
/* the skill the player just cast, so the hits it lands know which technique they belong to */
{const _cast=castActive;castActive=function(k){const b=(P.acd&&P.acd[k])||0;const r=_cast.apply(this,arguments);if(KAEL&&P.acd&&(P.acd[k]||0)>b){KA.cur=k;KA.curT=G.time}return r}}
function kaelSpec(e,el){ // spectrum: fire, water and nature on one enemy within 4s breaks it open
  if(!KA.ELS.includes(el))return;e.kS=e.kS||{};e.kS[el]=G.time;
  if(KA.ELS.every(x=>e.kS[x]!==undefined&&G.time-e.kS[x]<4)){
    e.kS=null;KA.ELS.forEach((x,i)=>{kSpark(e.x,e.z,x,10,8+i*2);kStreak(e.x,e.z,i*2.09,4.5,1.2,x,.35,1.2)});kFlash(.12);shake=Math.max(shake,.3);hs(.07);popNum(e.x,3,e.z,'full spectrum','dot','#ffffff');sfx('nova');
    for(const o of [...enemies])if(kAlive(o)&&Math.hypot(o.x-e.x,o.z-e.z)<4+o.T.r)kHit(o,55,{x:e.x,z:e.z,kb:7,el:'gem',bonus:1,kind:'prism'})}}
{const _hurt=hurtPlayer;hurtPlayer=function(dmg,fx_,fz,el,noStatus){
  if(KAEL&&KSETS[KA.set].pas==='underdog'&&!KA.saved&&P.alive&&dmg>=P.hp){KA.saved=true;dmg=Math.max(0,P.hp-1);popNum(P.x,3,P.z,'not yet!','dot','#ffffff');kSpark(P.x,P.z,'gem',16,9);kFlash(.2)}
  return _hurt.call(this,dmg,fx_,fz,el,noStatus)}}
function kaelEcho(){const a=P.face,el=KA.ELS[KA.i];kStreak(P.x+Math.sin(a)*3.2,P.z+Math.cos(a)*3.2,a,9,2.2,el,.35);popNum(P.x,2.8,P.z,'echo','dot','#ffffff');
  for(const e of enemies){if(!kAlive(e))continue;const dx=e.x-P.x,dz=e.z-P.z,d=Math.hypot(dx,dz);if(d<7&&angDiff(a,Math.atan2(dx,dz))<.55)kHit(e,40,{x:P.x,z:P.z,kb:3,el,bonus:1,kind:'sword'})}}
/* ---- ultimates: sword techniques, bounded, earned ---- */
{const _tn=tryNova;tryNova=function(){
  if(!KAEL||P.weapon!=='sword'||G.title)return _tn.apply(this,arguments);
  if(!P.alive||P.charge<1||G.paused||KA.ult)return;if(skBusy()||P.roll>0){P.qk='ULT';return}
  const u=KSETS[KA.set].ult;P.charge=0;tallyStart(1);sfx('levelUp');shake=Math.max(shake,.2);
  KA.ult={t:0,type:u,n:0,a:kAim()};
  if(u==='cut'){startMove('rush');P.mv.lv=2;P.inv=Math.max(P.inv,1.5)}
  if(u==='storm'){P.whirlT=4.2;P.wtick=0;P.wfx=0;P.wsnd=0;P.wa=0;P.inv=Math.max(P.inv,.6)}
  if(u==='split'){P.face=KA.ult.a;P.quakeT=.55;P.quakeFired=false;P.inv=Math.max(P.inv,1.2);sfx('rumble');G.slowmo=.25;KA.qf=false}
  const name=u==='cut'?'rank one':u==='storm'?'blade storm':'mountain splitter';popNum(P.x,3.6,P.z,name,'dot','#ffffff');
  if(typeof bannerShow==='function')bannerShow('<b>'+name.replace(/(\w+)$/,'<i>$1</i>')+'</b>')}}
function kaelTick(dt,raw){
  kaelFx(raw||dt);
  if(G.title||G.paused||!P.alive||P.weapon!=='sword')return;
  if(KA.run!==G.runId){KA.run=G.runId;kaelInit()}
  if(G.mode==='story'||LAB){G.pendingLv=0;document.body.classList.add('nolv')}
  if(LAB){P.hp=P.max;if(!KA.ult&&P.charge<1)P.charge=1;for(const k of P.slots)if((P.acd[k]||0)>1.5)P.acd[k]=1.5}
  if(P.atkT>=0&&KA.was<0){KA.i=(KA.i+1)%3;applyEl(KA.ELS[KA.i]);KA.sw++;if(KSETS[KA.set].pas==='echo'&&KA.sw%4===0)kaelEcho()}KA.was=P.atkT;
  if(P.whirlT>0&&(KA.cur==='whirl'||(KA.ult&&KA.ult.type==='storm'))){ // the whirl drags enemies in toward you
    for(const e of enemies){if(!kAlive(e))continue;const dx=P.x-e.x,dz=P.z-e.z,d=Math.hypot(dx,dz);if(d<8+e.T.r&&d>1.5){const st=Math.min(8*dt,d-1.5);e.x+=dx/d*st;e.z+=dz/d*st}}
    if(Math.random()<.5)kDust(P.x+rnd(-3,3),P.z+rnd(-3,3),1,.4,.7)}
  const u=KA.ult;if(u){u.t+=(raw||dt);
    if(u.type==='cut'){for(const[tt,i]of[[.18,0],[.42,1],[.66,2]])if(u.n===i&&u.t>=tt){u.n=i+1;const el=KA.ELS[i];applyEl(el);kSpark(P.x,P.z,el,10,8);kStreak(P.x,P.z,P.face+(i-1)*.9,10,2.6,el,.5,1.2);shake=Math.max(shake,.25)}
      if(!P.mv&&u.t>.5){kFlash(.25);KA.ELS.forEach((el,i)=>kStreak(P.x,P.z,P.face+i*2.09,8,2.2,el,.5,1.2));kSpark(P.x,P.z,'gem',14,9);shake=Math.max(shake,.45);hs(.1);KA.ult=null}}
    else if(u.type==='storm'){if(u.t>=u.n*.32){const el=KA.ELS[u.n%3];u.n++;kStreak(P.x,P.z,u.n*2.1,9,2.4,el,.4,1.1);kSpark(P.x,P.z,el,5,8)}if(P.whirlT<=0&&u.t>.5)KA.ult=null}
    else if(u.type==='split'){ // the ground quake, but huge: the strike, then the earth splits along the line
      if(P.quakeFired&&!KA.qf){KA.qf=true;const a=u.a,fx_=P.x+Math.sin(a)*1.6,fz_=P.z+Math.cos(a)*1.6;kFlash(.35);shake=Math.max(shake,.7);hs(.14);sfx('nova');
        kCrack(fx_,fz_,a,16);kCrack(fx_,fz_,a+.35,9);kCrack(fx_,fz_,a-.35,9);kDust(fx_,fz_,10,1.4,1.3);for(let j=1;j<8;j++)kDust(P.x+Math.sin(a)*j*2,P.z+Math.cos(a)*j*2,3,1,1.1);
        kStreak(P.x+Math.sin(a)*8,P.z+Math.cos(a)*8,a,17,3.8,'gem',.6,.9);
        for(const e of enemies){if(!kAlive(e))continue;const dx=e.x-P.x,dz=e.z-P.z,al=dx*Math.sin(a)+dz*Math.cos(a),pe=Math.abs(dx*Math.cos(a)-dz*Math.sin(a));if(al>-1&&al<16&&pe<2.4+e.T.r){kHit(e,150,{x:P.x,z:P.z,kb:9,el:KA.ELS[KA.i],bonus:1,kind:'sword'});e.stun=Math.max(e.stun||0,.9)}}}
      if(u.t>1.7)KA.ult=null}}
}
/* the ultimate's camera: a short move that serves the moment, then eases back */
function kaelCam(LK,dt){
  const u=KA.ult;if(!KAEL||!u)return;const t=u.t;let w,yaw,pit,D,fov=30;
  if(u.yaw===undefined)u.yaw=Math.atan2(camera.position.x-P.x,camera.position.z-P.z);
  if(u.type==='cut'){w=cEase(t/.3)*(1-cEase((t-.9)/.5));yaw=u.yaw+.5*cEase(t/1.2);pit=cLerp(.4,.65,cEase(t/1.1));D=cLerp(9,13,cEase(t/1.1));fov=26}
  else if(u.type==='storm'){w=cEase(t/.5)*(1-cEase((t-3.4)/.7));yaw=u.yaw+1.4*cEase(t/4);pit=cLerp(.55,.95,cEase(t/2));D=cLerp(12,18,cEase(t/2))}
  else{w=cEase(t/.4)*(1-cEase((t-1.1)/.5));yaw=u.yaw+.3*cEase(t/1.3);pit=cLerp(.28,.5,cEase(t/1.2));D=cLerp(8.5,13,cEase(t/1.2));fov=25}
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
    if(d.kael==='cast'){if(d.what==='E')castActive(P.slots[0]);else if(d.what==='R')castActive(P.slots[1]);else if(d.what==='ult'){P.charge=1;tryNova()}}})}
