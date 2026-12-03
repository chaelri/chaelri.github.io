'use strict';
/* ================= victory pose: Kael strikes it where the stage ended, the camera sweeps around him and the results slide in beside him.
   Looks to choose from; inert unless ?viclab (the picker page). */
if(new URLSearchParams(location.search).has('viclab')){
const VIC={v:'A',on:false,t0:0,fd:0,from:null,fl:null,timers:[],el:null};
const T2=Math.PI*2;
const VPOSE={
 A:TL([[0,{}],[.22,{...crouch(.2,.8),ax:-1.2,az:1,ex:-.3,sy:.8}],[.72,{hd:0,k0:0,k1:0,l0:0,l1:0,ry:T2,y:.35,ax:-1.6,az:1.1,ex:-.2,sy:0},'o'],[.9,{y:0,hd:.18,k0:.6,k1:.5,l0:-.25,l1:.12},'i'],
   [1.35,{hd:0,k0:0,k1:0,l0:-.12,l1:.16,w:.2,ax:-1.25,az:.38,ex:-1.95,wx:.95,wz:.25,bx:.25,bz:-.75,fx:-1.5,sx:-.12,sy:.22,hy:.3},'o'],[2.6,{sx:-.16,hd:.03}],[3.9,{sx:-.11,hd:0}]]),
 B:TL([[0,{}],[.3,{...crouch(.42,1.4),ax:-.4,az:.4,wx:2.2,sx:.45,bx:.3}],[.62,{hd:0,k0:.9,k1:.9,l0:-.7,l1:-.4,y:1.35,ax:-3.05,az:.12,ex:-.12,wx:0,wz:0,bx:-.4,bz:-.9,fx:-.3,sx:-.3},'o'],[.95,{y:0,hd:.28,k0:.9,k1:.7,l0:-.4,l1:.2},'i'],
   [1.4,{hd:0,k0:0,k1:0,l0:-.15,l1:.18,w:.24,ax:-2.75,az:.85,ex:-.05,wx:-.15,wz:.2,bx:-.35,bz:-.75,fx:-1.4,sx:-.22,sy:-.15},'o'],[2.7,{ax:-2.65,sx:-.26}],[4,{ax:-2.75,sx:-.22}]]),
 C:TL([[0,{}],[.35,{ax:-2.4,az:.9,ex:-.5,sy:.8,wx:0}],[.58,{ax:-.2,az:-.7,ex:-.1,sy:-.7,wx:1.4},'i'],[1.15,{...CUT.low,ry:Math.PI,sy:0,bx:.15,bz:-.4,fx:-.2,w:.2,l0:-.1,l1:.14},'s'],[2.1,{sx:.06,hd:.02}],
   [2.8,{sy:1.05,hy:.35,sx:-.05},'o'],[4.2,{sy:1}]]),
 D:TL([[0,{}],[.3,{ax:-2.8,az:.15,ex:-.7,bx:-2.6,bz:.4,fx:-.8,sx:-.2,y:.25},'o'],[.62,{y:0,hd:.42,l0:-1.35,k0:1.75,l1:.55,k1:1.55,ax:-1.05,az:.1,ex:-.45,wx:2.75,wz:0,bx:-.7,bz:.35,fx:-.8,sx:.5},'i'],
   [1.7,{sx:.48,hd:.44}],[2.6,{sx:.04,hd:.4},'o'],[4,{sx:.07}]])};
for(const k in VPOSE){MV_T['vic'+k]=VPOSE[k];MOVES['vic'+k]={len:999}}
/* camera paths around the pose: [angle from where he faces, distance, height, look height] start -> end */
const VCAM={A:[[1.45,9.5,2,1.3],[.3,7.6,2.3,1.35]],B:[[.15,5.4,.45,2.5],[-.5,9,3.1,1.7]],C:[[-1.5,7,1.5,1.3],[.35,8.4,2.7,1.35]],D:[[-.15,3.9,1.1,1.25],[.8,8.4,3,1.1]]};
const at=(fn,s)=>VIC.timers.push(setTimeout(fn,s*1000));
function vicClear(){VIC.timers.forEach(clearTimeout);VIC.timers=[];VIC.on=false;if(VIC.el){VIC.el.remove();VIC.el=null}}
function vicPanel(){
  const st=SS.st,res=SS.res,rw=storyReward(st,res,doneOf(st.id));const el=VIC.el=document.createElement('div');el.id='vicP';
  el.innerHTML=`<div class="vw"><h2>stage <b>clear</b></h2><p class="vn">${st.id} · ${st.name}</p><div class="vs">${st.stars.map((g,k)=>`<div class="${rw.met[k]?'on':''}"><span class="mg">${STAR_SVG(rw.met[k])}</span><span>${goalText(g)}</span></div>`).join('')}</div>
    <div class="vt"><span>time <b>${fmt(res.time)}</b></span><span>kills <b>${res.kills}</b></span></div><div class="vg">${shardsHTML(rw.shards)}</div><button class="gb pri">next stage</button><div class="vb"><button class="gb">retry</button><button class="gb">lobby</button></div></div>`;
  document.body.appendChild(el);el.animate([{background:'rgba(20,12,8,0)'},{}],{duration:1400});
  [...el.querySelectorAll('.vw>h2,.vw>p,.vs>div,.vt,.vg,.vw>button,.vb')].forEach((n,i)=>n.animate([{translate:'96px 0',opacity:0},{translate:'-8px 0',opacity:1,offset:.75},{translate:'0 0',opacity:1}],{duration:620,delay:i*230,easing:'cubic-bezier(.2,.8,.2,1)',fill:'backwards'}))}
function vicStart(){
  finClear();VIC.on=true;VIC.t0=performance.now();G.slowmo=0;hitStop=0;P.poseT=0;P.lockT=999;P.atkT=-1;KA.ult=null;SS.fin=null;
  VIC.from=camera.position.clone();VIC.fl=new THREE.Vector3(P.x,1.4,P.z);VIC.fd=Math.atan2(camera.position.x-P.x,camera.position.z-P.z);
  P.mv={k:'vic'+VIC.v,t:0,dx:Math.sin(VIC.fd),dz:Math.cos(VIC.fd),ev:{},set:new Set(),p0:poseRead(),lv:1,vx:0,vz:0,ox:P.x,oz:P.z};sword.visible=true;backSword.visible=false;
  $('wvB').getAnimations().forEach(a=>a.cancel());$('wvB').textContent='';sfx('swing');
  at(()=>{sfx(VIC.v==='D'?'slam':'levelUp');ringFx(P.x,P.z,0xf5c76b,.4,VIC.v==='B'?6:4,.8,.9);shake=Math.max(shake,VIC.v==='B'||VIC.v==='D'?.35:.15);if(VIC.v==='B')pillar(P.x,P.z,.9,9,0xffd27a)},VIC.v==='D'?.62:.95);
  at(vicPanel,1.5)}
function vicCam(LK){
  if(!VIC.on)return;const t=(performance.now()-VIC.t0)/1000,[a,b]=VCAM[VIC.v],k=ease(clamp(t/3.4)),drift=Math.max(0,t-3.4)*.035,
    L=(i)=>a[i]+(b[i]-a[i])*k,ang=VIC.fd+L(0)+drift,r=L(1),h=L(2),ly=L(3),wide=camera.aspect>1,slide=ease(clamp((t-1.2)/1.6));
  const px=P.x+Math.sin(ang)*r,pz=P.z+Math.cos(ang)*r,side=wide?slide*r*.2:0;           // push the look point to screen-right, so he stands left of the results
  const pos=new THREE.Vector3(px,h,pz),look=new THREE.Vector3(P.x+Math.cos(ang)*side,ly-(wide?0:slide*r*.2),P.z-Math.sin(ang)*side),w=ease(clamp(t/.8));
  camera.position.copy(VIC.from).lerp(pos,w);LK.copy(VIC.fl).lerp(look,w);camera.lookAt(LK);if(Math.abs(camera.fov-32)>.01){camera.fov=32;camera.updateProjectionMatrix()}}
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
{const _w=storyWin;storyWin=function(e){_w(e);at(vicStart,2.3)}}
let loop=[],first=true;
const run=()=>{loop.forEach(clearTimeout);loop=[];vicClear();finClear();P.mv=null;P.lockT=0;
  if(first){first=false;storyPlay('1-1',false)}else storyRetry();
  const L8=(fn,s)=>loop.push(setTimeout(fn,s*1000));
  L8(()=>{SS.i=SS.st.waves.length-1;NAV.k=Math.min(SS.i,NAV.n-1);navRefresh();enemies.forEach(e=>scene.remove(e.g));enemies=[];rocks.forEach(r=>scene.remove(r.g));rocks=[];G.wGo=0;
    const a=NAV.pts[NAV.k],b=NAV.pts[NAV.k+1],D=Math.hypot(b.x-a.x,b.z-a.z),ux=(b.x-a.x)/D,uz=(b.z-a.z)/D;P.x=a.x+ux*9;P.z=a.z+uz*9;P.face=Math.atan2(ux,uz);YAW=routeYaw(NAV.segs[NAV.segs.length-1]);NAV.near=NAV.segs[NAV.segs.length-1];camT.set(P.x,0,P.z);
    G.wq=G.wsp=G.wl=1;G.noAttack=true;P.inv=999;spawnEnemy('golem',P.x+ux*3.2,P.z+uz*3.2,'nature',{elite:false});const e=enemies[enemies.length-1];e.wv=G.wave;e.cd=99;e.stun=99;
    L8(()=>{e.hp=1;kPoke(e)},1.4)},.6);
  L8(run,15)};
addEventListener('message',m=>{if(m.data&&m.data.vic){VIC.v=m.data.vic;run()}});
addEventListener('load',()=>setTimeout(run,1500));
}
