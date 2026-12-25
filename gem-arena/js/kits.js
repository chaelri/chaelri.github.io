'use strict';
/* ================= what Bram and Sable (and whoever comes next) share =================
   effects list, cinematic camera, coloured vignette, the player's pose blending, and one place that ticks and resets them. */
const KFX=[];
let KRAW=false; /* effects that belong to your cinematic keep its clock: the rest of the world is in slow motion then */
const kfx=(g,life,fn,o)=>{scene.add(g);const f={g,t:0,life,fn,raw:KRAW,...o};KFX.push(f);fn(0,0,g);return f};
let K2=null;
function k2(){
  if(K2)return K2;const add={transparent:true,blending:THREE.AdditiveBlending,depthWrite:false,side:THREE.DoubleSide,toneMapped:false},flat={transparent:true,depthWrite:false,side:THREE.DoubleSide,toneMapped:false},B=(c,o)=>new THREE.MeshBasicMaterial({color:c,...o});
  return K2={shard:new THREE.OctahedronGeometry(1),spire:gemGeo([[0,0],[.46,.02],[.58,.24],[.36,.76],[0,1.05]],6),disc:new THREE.CircleGeometry(1,48),half:new THREE.CircleGeometry(1,28,0,Math.PI),ring:new THREE.RingGeometry(.93,1,56),hex:new THREE.RingGeometry(.92,1,6),dome:new THREE.IcosahedronGeometry(1,1),beam:new THREE.CylinderGeometry(1,1,1,10,1,true),
    sap:gemMat('#8db8ff','#1838b0',1.35),slate:gemMat('#93a5da','#26305e',.9),gold:gemMat('#ffd76e','#96590c',1.15),silver:gemMat('#f6f4ff','#74719c',1.35),obs:gemMat('#63558a','#0f0a1a',1.2),red:gemMat('#ff5d78','#8d0f2c',1.2),
    mk:(c,op=.8)=>Object.assign(B(c,{...add,opacity:op}),{userData:{own:true}}),mkFlat:(c,op=.8)=>Object.assign(B(c,{...flat,opacity:op}),{userData:{own:true}})}}
const kPart=(par,geo,mat,p=[0,0,0],r=[0,0,0],s=[1,1,1],ink=0)=>{const m=new THREE.Mesh(geo,mat);m.position.set(...p);m.rotation.set(...r);m.scale.set(...s);par.add(m);if(ink)addHull(m,ink,OL_BLACK,1,true);return m};
const kFloor=(par,geo,mat,y,s)=>kPart(par,geo,mat,[0,y,0],[-Math.PI/2,0,0],[s,s,1]);
function kDrop(g){scene.remove(g);g.traverse(o=>{if(o.isMesh&&o.material&&o.material.userData.own)o.material.dispose()})}

/* who can be hit: the same rules Rook uses */
const kNear=(p,r)=>rkNear(p,r).filter(e=>G.mode!=='royale'||!(e.isBot&&e.net&&e.state==='dead'));
/* who a skill goes for: a hero before a monster or a chest, from inside a bush too */
function kTarget(r){const L=P.lock;if(L&&L.isBot&&rkNear(P,r).includes(L))return L;const h=G.mode==='royale'?rkNear(P,r).filter(e=>e.isBot&&!(BR.can&&!BR.can(e))&&e.g.visible&&brClear(P.x,P.z,e.x,e.z)).sort((a,b)=>Math.hypot(a.x-P.x,a.z-P.z)-Math.hypot(b.x-P.x,b.z-P.z))[0]:null;return h||rkTarget(r)}
const kitHeld=()=>!P.alive||G.title||G.paused||P.hurtT>0&&G.mode!=='royale'||heroLocked()||P.roll>0;
const kitWallEnd=(x,z,face,dist,steps=16)=>{const dx=Math.sin(face),dz=Math.cos(face);let ex=x,ez=z;for(let s=1;s<=steps;s++){const nx=clamp(x+dx*dist*s/steps,-ARENA+1,ARENA-1),nz=clamp(z+dz*dist*s/steps,-ARENA+1,ARENA-1);if(G.mode==='royale'&&royalePointInWall(nx,nz,.55))break;ex=nx;ez=nz}return{x:ex,z:ez}};
const kitCD=(k,cd)=>{P.acd[k]=cd;P.acdMax=P.acdMax||{};P.acdMax[k]=cd};
const kitFlash=(c,op,ms)=>{const f=$('flash');if(f)f.animate([{opacity:op,background:c},{opacity:0,background:c}],{duration:ms})};

let kVigEl=null;
function kitVig(on,col='10,20,58'){
  if(!kVigEl){kVigEl=document.createElement('div');kVigEl.id='kitvig';kVigEl.style.cssText='position:fixed;inset:0;pointer-events:none;z-index:29;opacity:0';document.body.appendChild(kVigEl)}
  if(on)kVigEl.style.background=`radial-gradient(ellipse at center,rgba(0,0,0,0) 34%,rgba(${col},.8) 100%)`;
  kVigEl.animate([{opacity:on?0:1},{opacity:on?1:0}],{duration:on?200:420,fill:'forwards',easing:'ease-out'})}

/* start and end of an ultimate: bars, vignette, nobody attacks, camera eases home */
function kitCineOn(S,c,col){c.t=0;c.oldNoAttack=G.noAttack;G.noAttack=true;S.cine=c;S.camOut=null;cinBars(true);if(!rkMotion.matches)kitVig(true,col)}
function kitCineOff(S){const c=S.cine;if(!c)return;if(c.cp)S.camOut={cp:c.cp.clone(),cl:c.cl.clone(),cf:c.cf||30,t:0};G.noAttack=c.oldNoAttack;S.cine=null;cinBars(false);kitVig(false)}
/* shot(c) -> {x,z: what it circles, a: angle, d: distance, h: height, y: look height, fov, k: how fast it gets there} */
/* the close-up angle: the hero's face from three quarters, whichever side has nothing (a wall, a bush, another fighter) between the lens and the hero */
function kSide(face,x=P.x,z=P.z,D=8.5){
  let best=0,cost=1e9;for(const o of[1.05,-1.05,.75,-.75,1.4,-1.4,.45,-.45,1.9,-1.9]){const w=face+o,s=Math.sin(w),c=Math.cos(w);let q=Math.abs(Math.abs(o)-1)*.5+Math.abs(Math.atan2(Math.sin(w-YAW),Math.cos(w-YAW)))*.12;
    if(G.mode==='royale')for(let i=1;i<=7;i++){const px=x+s*D*i/7,pz=z+c*D*i/7,m=.5+i*.12;if(brInWall(px,pz,.5)||BR_BUSH.some(b=>Math.abs(px-b.x)<b.hw+m&&Math.abs(pz-b.z)<b.hd+m)||enemies.some(e=>e.state!=='dead'&&Math.hypot(e.x-px,e.z-pz)<1.1))q+=1;if(BR_MAP.id==='court'&&Math.hypot(px,pz)<7.2)q+=.8} /* the star machine's arms turn into the shot */
    if(q<cost){cost=q;best=w}}
  return Math.atan2(Math.sin(best-YAW),Math.cos(best-YAW))}
const kcP=new THREE.Vector3(),kcL=new THREE.Vector3();
function kitCam(S,LK,dt,shot){
  if(G.title||G.bossIntro?.lair||VIC.on)return;const fov=f=>{if(Math.abs(camera.fov-f)>.01){camera.fov=f;camera.updateProjectionMatrix()}},o=S.camOut;
  if(o){o.t+=dt;const w=1-cEase(o.t/.5);if(w<=0){S.camOut=null;fov(30);return}camera.position.lerp(o.cp,w);LK.lerp(o.cl,w);fov(cLerp(30,o.cf,w));camera.lookAt(LK);return}
  const c=S.cine;if(!c||rkMotion.matches)return;const q=shot(c),damp=1-Math.exp(-(q.k||9)*dt);
  kcP.set(q.x+Math.sin(YAW+q.a)*q.d,q.h,q.z+Math.cos(YAW+q.a)*q.d);kcL.set(q.x,q.y,q.z);
  if(!c.cp){c.cp=camera.position.clone();c.cl=LK.clone();c.cf=30}
  c.cp.lerp(kcP,damp);c.cl.lerp(kcL,damp);c.cf+=(q.fov-c.cf)*damp;
  const w=cEase(c.t/.2),j=shake*.35;camera.position.lerp(c.cp,w);camera.position.x+=rnd(-j,j)*.5;camera.position.y+=rnd(-j,j)*.5;LK.lerp(c.cl,w);fov(cLerp(30,c.cf,w));camera.lookAt(LK)}

/* your own hero: the pose is set fresh every frame, and a new move eases out of whatever was on screen */
const KB={key:'',from:null,t:0,shown:null};
function kitBlend(key,extra,raw,d=.09){
  const p=hero.parts,J=[...p.arms,...p.elbows,...p.legs,...p.knees,p.spine,p.neck,p.hips,...extra],snap=()=>{const o=[];for(const j of J)o.push(j.rotation.x,j.rotation.y,j.rotation.z);o.push(p.hips.position.y);return o};
  if(KB.key!==key){KB.from=KB.shown&&KB.shown.length===J.length*3+1?KB.shown:null;KB.t=0;KB.key=key}
  if(KB.from){KB.t+=raw;const k=ease(clamp(KB.t/d)),c=snap(),f=KB.from;let i=0;for(const j of J){j.rotation.set(f[i]+(c[i]-f[i])*k,f[i+1]+(c[i+1]-f[i+1])*k,f[i+2]+(c[i+2]-f[i+2])*k);i+=3}p.hips.position.y=f[i]+(c[i]-f[i])*k;if(k>=1)KB.from=null}
  KB.shown=snap()}

/* a hit is about to reach your hero: a tank takes the edge off it */
const kitTake=dmg=>{if(G.mode==='royale'&&G.cls==='sword'&&P.whirlT>0)return dmg*(1-KL_CFG.whirlCut-(skv(P,'sword')?.15:0));const k=kitOn();return k&&k.take?k.take(dmg):dmg};
const kitDmg=()=>{const k=kitOn();return k&&k.dmg?k.dmg():1},kitSpeed=()=>{const k=kitOn();return k&&k.speed?k.speed():1},kitSlow=()=>{const k=kitOn();return k?k.slow():1};
const kitCine=()=>{const k=kitOn();return!!(k&&k.S.cine)},kitDash=()=>{const k=kitOn();return!!(k&&k.S.dash)},kitBusy=()=>{const k=kitOn();return!!(k&&(k.S.cine||k.S.dash||k.S.act))};
function kitReset(){for(const k in KIT)KIT[k].reset();for(const f of KFX)kDrop(f.g);KFX.length=0;KB.key='';KB.shown=KB.from=null}
let kitDirty=false;
function kitTick(dt,raw,t){
  if(G.title){if(kitDirty){kitReset();kitDirty=false}return}
  if(KIT[G.cls]||KFX.length)kitDirty=true;
  for(let i=KFX.length-1;i>=0;i--){const f=KFX[i];f.t+=f.raw?raw:dt;if(f.t<0)continue;f.fn(Math.min(f.t,f.life),dt,f.g);if(f.t>=f.life){kDrop(f.g);KFX.splice(i,1)}}
  const k=kitOn();if(k){KRAW=!!k.S.cine;k.tick(dt,raw,t);KRAW=false}}
