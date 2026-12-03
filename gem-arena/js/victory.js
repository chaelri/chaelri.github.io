'use strict';
/* ================= victory pose: Kael strikes it where the stage ended, the camera sweeps around him and the results slide in beside him.
   Looks to choose from; inert unless ?viclab (the picker page). */
if(new URLSearchParams(location.search).has('viclab')){
const VIC={v:'A',on:false,t0:0,timers:[],el:null,last:0,c0:null,face:0,cue:{}};
/* the walk-off, four ways. Kael never snaps to a new facing: he stays turned the way he struck, and only the camera travels. */
const STAND={hd:0,k0:0,k1:0,l0:-.06,l1:.1,w:.14,sy:0,sx:0,hy:0,ry:0,y:0};
const OFF={...STAND,...CUT.low,bx:.12,bz:-.42,fx:-.22,sx:.05};
const PRE=[[0,{}],[.4,{},'s'],[1.05,{...STAND,ax:-1.15,az:.25,ex:-.9,wx:.5,bx:.1,bz:-.3,fx:-.3,sy:.35},'s'],[1.2,{ax:-1.9,az:1,ex:-.35,wx:0,sy:.75},'o'],[1.45,{ax:-.25,az:-.55,ex:-.1,wx:1.3,sy:-.55,hd:.14,k0:.4,k1:.35,l0:-.2,l1:.15},'i']];
const settle=t=>[t,OFF,'s'];
const VPOSE={
 A:TL([...PRE,settle(2.5),[3.5,{sx:.07,hd:.02}],[4.5,{sy:-1,hy:-.3,sx:-.04},'s'],[7,{sy:-.95}]]),
 B:TL([...PRE,settle(2.3),[4.9,{}],[5.7,{sy:-1,hy:-.3,sx:-.04},'s'],[8,{sy:-.95}]]),
 C:TL([...PRE,settle(2.4),[5,{sx:.08}],[9,{sx:.05}]]),
 D:TL([...PRE,[2.15,{...STAND,ax:-2.95,az:.3,ex:-1.5,wx:2.3,bx:.1,bz:-.35,fx:-.25,sx:-.08},'s'],[2.45,{},'l'],[3.2,{ax:.05,az:.2,ex:-.15,wx:0,sx:.03},'s'],[4.6,{}],[5.5,{sy:-1,hy:-.3},'s'],[8,{sy:-.95}]])};
for(const k in VPOSE){MV_T['vic'+k]=VPOSE[k];MOVES['vic'+k]={len:999}}
/* walking: [from s, to s, units a second] */
const VWALK={A:null,B:[2.1,4.9,1.25],C:[2.2,8.5,1.2],D:[2.6,4.7,1.2]};
/* where the camera ends up: angle from his facing (PI = straight behind), distance, height, look height, lens; mid is the low point of the move */
const VCAM={A:{rel:Math.PI+.5,r:7.4,h:2.5,ly:1.45,fov:32,dip:{r:-2.2,h:-1.3,fov:-4},dur:4.2},
 B:{rel:Math.PI+.35,r:8.2,h:2.1,ly:1.35,fov:32,dip:{r:-2,h:-1.1,fov:-3},dur:4.4},
 C:{rel:Math.PI+.12,r:10.5,h:5.2,ly:1.7,fov:34,dip:{r:-3.4,h:-3.2,fov:-4},dur:6},
 D:{rel:Math.PI-.62,r:7,h:1.7,ly:1.4,fov:30,dip:{r:-1.8,h:-.7,fov:-3},dur:4}};
const smooth=k=>{k=clamp(k);return k*k*k*(k*(k*6-15)+10)};
const at=(fn,s)=>VIC.timers.push(setTimeout(fn,s*1000));
function vicClear(){VIC.timers.forEach(clearTimeout);VIC.timers=[];VIC.on=false;if(VIC.el){VIC.el.remove();VIC.el=null}$('lbox').classList.remove('on')}
function vicPanel(){
  const st=SS.st,res=SS.res,rw=storyReward(st,res,doneOf(st.id));const el=VIC.el=document.createElement('div');el.id='vicP';
  el.innerHTML=`<div class="vw"><h2>stage <b>clear</b></h2><p class="vn">${st.id} · ${st.name}</p><div class="vs">${st.stars.map((g,k)=>`<div class="${rw.met[k]?'on':''}"><span class="mg">${STAR_SVG(rw.met[k])}</span><span>${goalText(g)}</span></div>`).join('')}</div>
    <div class="vt"><span>time <b>${fmt(res.time)}</b></span><span>kills <b>${res.kills}</b></span></div><div class="vg">${shardsHTML(rw.shards)}</div><button class="gb pri">next stage</button><div class="vb"><button class="gb">retry</button><button class="gb">lobby</button></div></div>`;
  document.body.appendChild(el);el.animate([{background:'rgba(20,12,8,0)'},{}],{duration:1400});
  [...el.querySelectorAll('.vw>h2,.vw>p,.vs>div,.vt,.vg,.vw>button,.vb')].forEach((n,i)=>n.animate([{translate:'96px 0',opacity:0},{translate:'-8px 0',opacity:1,offset:.75},{translate:'0 0',opacity:1}],{duration:620,delay:i*230,easing:'cubic-bezier(.2,.8,.2,1)',fill:'backwards'}))}
function vicStart(){ // called on the lethal blow's release: everything starts from exactly what is on screen, so nothing cuts
  VIC.on=true;VIC.t0=performance.now();VIC.last=VIC.t0;VIC.cue={};P.lockT=999;P.poseT=0;P.atkT=-1;KA.ult=null;
  VIC.face=P.face;const dx=camera.position.x-P.x,dz=camera.position.z-P.z,lk=new THREE.Vector3(0,0,-1).applyQuaternion(camera.quaternion),d=Math.hypot(dx,dz);
  VIC.c0={ang:Math.atan2(dx,dz),r:d,h:camera.position.y,fov:camera.fov,look:camera.position.clone().addScaledVector(lk,d/Math.max(.3,Math.hypot(lk.x,lk.z)))};
  P.mv={k:'vic'+VIC.v,t:0,dx:Math.sin(VIC.face),dz:Math.cos(VIC.face),ev:{},set:new Set(),p0:poseRead(),lv:1,vx:0,vz:0,ox:P.x,oz:P.z};sword.visible=true;backSword.visible=false;
  $('lbox').classList.add('on');at(vicPanel,VCAM[VIC.v].dur*.72)}
function vicCam(LK){
  if(!VIC.on)return;const now=performance.now(),t=(now-VIC.t0)/1000,rdt=Math.min(.05,(now-VIC.last)/1000);VIC.last=now;
  const c=VCAM[VIC.v],C=VIC.c0;if(P.mv&&P.mv.k==='vic'+VIC.v)P.mv.t=t; // the pose runs on real time, whatever the slow-mo is doing
  const once=(k,when,fn)=>{if(t>=when&&!VIC.cue[k]){VIC.cue[k]=1;fn()}};
  once('flick',1.2,()=>{sfx('swing');slashFx(false,.35,1.3,-1)});
  if(VIC.v==='D')once('sheath',2.45,()=>{sword.visible=false;backSword.visible=true;sfx('swing')});
  once('bars',c.dur*.72,()=>$('lbox').classList.remove('on'));
  const w=VWALK[VIC.v];
  if(w&&t>w[0]&&t<w[1]+.4){const g=smooth((t-w[0])/.6)*(1-smooth((t-w[1])/.4)),ph=(t-w[0])*6.4,o={x:P.x+Math.sin(VIC.face)*w[2]*g*rdt,z:P.z+Math.cos(VIC.face)*w[2]*g*rdt};navClamp(o,.8);P.x=o.x;P.z=o.z;hero.g.position.x=P.x;hero.g.position.z=P.z;
    const sw=Math.sin(ph)*.52*g;legs[0].rotation.x+=sw;legs[1].rotation.x-=sw;knees[0].rotation.x+=Math.max(0,-Math.cos(ph))*.7*g;knees[1].rotation.x+=Math.max(0,Math.cos(ph))*.7*g;air.position.y+=Math.abs(Math.cos(ph))*.07*g;armL.rotation.x-=sw*.5;
    const step=Math.floor(ph/Math.PI);if(step!==VIC.cue.step&&g>.6){VIC.cue.step=step;try{if(audio())playS('footstep_grass',.55,.9)}catch(e){}}}
  // one continuous camera move: from the finisher's own framing, dipping low and close past his side, to rest behind him
  const k=smooth((t-.25)/c.dur),bell=Math.sin(Math.PI*k),endAng=VIC.face+c.rel;let da=wrapA(endAng-C.ang);const after=Math.max(0,t-c.dur-.25);
  const ang=C.ang+da*k+.2*t*Math.exp(-t*1.6)+after*.028,r=C.r+(c.r-C.r)*k+c.dip.r*bell+after*.09,h=C.h+(c.h-C.h)*k+c.dip.h*bell+after*.04,fov=C.fov+(c.fov-C.fov)*k+c.dip.fov*bell;
  const wide=camera.aspect>1,slide=smooth((t-c.dur*.5)/2),side=wide?slide*r*.2:0;
  const goal=new THREE.Vector3(P.x+Math.cos(ang)*side,c.ly-(wide?0:slide*r*.2),P.z-Math.sin(ang)*side),look=C.look.clone().lerp(goal,smooth(t/1.5));
  camera.position.set(P.x+Math.sin(ang)*r,Math.max(.55,h),P.z+Math.cos(ang)*r);LK.copy(look);camera.lookAt(LK);if(Math.abs(camera.fov-fov)>.005){camera.fov=fov;camera.updateProjectionMatrix()}}
{const _wc=winCam;winCam=function(LK){if(VIC.on){vicCam(LK);return}_wc(LK)}}
document.head.insertAdjacentHTML('beforeend',`<style>#toast,#hud,#stats,#acts,#nova,#roll,#pz,#snd,#stB,#skills,#combo,#mm,#edges{visibility:hidden!important}
#vicP{position:fixed;inset:0;z-index:45;display:flex;align-items:center;justify-content:flex-end;padding:24px;background:linear-gradient(90deg,rgba(20,12,8,0) 42%,rgba(20,12,8,.72));pointer-events:none;color:#FFF8EC;font-family:Fredoka,sans-serif;text-shadow:0 2px 10px rgba(30,20,12,.6)}
#vicP .vw{width:min(360px,44vw);display:flex;flex-direction:column;gap:8px;align-items:stretch;text-align:center}
#vicP h2{font:italic 400 61px/1 'Editors Note',serif}#vicP h2 b{color:#f5c76b;font-weight:400}#vicP .vn{font:500 15px/1 Fredoka}
#vicP .vs{display:flex;flex-direction:column;gap:4px}#vicP .vs div{display:flex;align-items:center;gap:8px;height:40px;padding:0 16px;border-radius:13px;background:rgba(255,248,236,.12);font:600 15px Fredoka;opacity:.55}#vicP .vs div.on{opacity:1}#vicP .vs .mg{position:relative;width:24px;height:24px}#vicP .vs .mg svg{width:100%;height:100%}#vicP .vs .mg path{fill:#f5c76b;stroke:none}#vicP .vs div:not(.on) path{fill:rgba(255,248,236,.35)}
#vicP .vt{display:flex;justify-content:center;gap:24px;font:500 15px Fredoka}#vicP .vg{display:flex;justify-content:center;align-items:center;gap:8px;font:700 24px Fredoka}#vicP .vg .wg{width:24px;height:24px;position:relative;display:inline-block}#vicP .vg .wg svg{width:100%;height:100%}
#vicP .vw>.gb.pri{height:56px}#vicP .vb{display:grid;grid-template-columns:1fr 1fr;gap:8px}
@media(max-aspect-ratio:1/1){#vicP{align-items:flex-end;justify-content:center;padding:16px;background:linear-gradient(180deg,rgba(20,12,8,0) 38%,rgba(20,12,8,.78))}#vicP .vw{width:100%;max-width:420px}#vicP h2{font-size:38px}#vicP .vs div{height:32px}}</style>`);
cutVeil=()=>document.createElement('div');storyFinish=()=>{};
{const _w=storyWin;storyWin=function(e){_w(e);at(vicStart,.75)}} // just after the impact frames, while the shards are still in the air
bannerShow=()=>{}; // no "victory" card over the move: the results title says it
let loop=[],first=true;
const run=()=>{loop.forEach(clearTimeout);loop=[];vicClear();finClear();P.mv=null;P.lockT=0;sword.visible=true;backSword.visible=false;
  if(first){first=false;storyPlay('1-1',false)}else storyRetry();
  const L8=(fn,s)=>loop.push(setTimeout(fn,s*1000));
  L8(()=>{SS.i=SS.st.waves.length-1;NAV.k=Math.min(SS.i,NAV.n-1);navRefresh();enemies.forEach(e=>scene.remove(e.g));enemies=[];rocks.forEach(r=>scene.remove(r.g));rocks=[];G.wGo=0;
    const a=NAV.pts[NAV.k],b=NAV.pts[NAV.k+1],D=Math.hypot(b.x-a.x,b.z-a.z),ux=(b.x-a.x)/D,uz=(b.z-a.z)/D;P.x=a.x+ux*9;P.z=a.z+uz*9;P.face=Math.atan2(ux,uz);YAW=routeYaw(NAV.segs[NAV.segs.length-1]);NAV.near=NAV.segs[NAV.segs.length-1];camT.set(P.x,0,P.z);
    G.wq=G.wsp=G.wl=1;G.noAttack=true;P.inv=999;spawnEnemy('golem',P.x+ux*3.2,P.z+uz*3.2,'nature',{elite:false});const e=enemies[enemies.length-1];e.wv=G.wave;e.cd=99;e.stun=99;
    L8(()=>{e.hp=1;kPoke(e)},1.4)},.6);
  L8(run,17)};
addEventListener('message',m=>{if(m.data&&m.data.vic){VIC.v=m.data.vic;run()}});
addEventListener('load',()=>setTimeout(run,1500));
}
