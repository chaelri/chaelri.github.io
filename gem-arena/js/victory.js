'use strict';
/* ================= winning a story stage: the walk-off (Charlie picked B) =================
   No cut and no fade: straight out of the last hit Kael flicks the blade, walks off, stops and looks back over his shoulder,
   while one continuous camera move carries on from the finisher's own framing and the results slide in beside him.
   He never snaps to a new facing: only the camera travels. */
const VIC={on:false,t0:0,timers:[],el:null,last:0,c0:null,face:0,cue:{}};
const STAND={hd:0,k0:0,k1:0,l0:-.06,l1:.1,w:.14,sy:0,sx:0,hy:0,ry:0,y:0};
const OFF={...STAND,...CUT.low,bx:.12,bz:-.42,fx:-.22,sx:.05};
MV_T.vicWalk=TL([[0,{}],[.4,{},'s'],[1.05,{...STAND,ax:-1.15,az:.25,ex:-.9,wx:.5,bx:.1,bz:-.3,fx:-.3,sy:.35},'s'],[1.2,{ax:-1.9,az:1,ex:-.35,wx:0,sy:.75},'o'],[1.45,{ax:-.25,az:-.55,ex:-.1,wx:1.3,sy:-.55,hd:.14,k0:.4,k1:.35,l0:-.2,l1:.15},'i'],
  [2.3,OFF,'s'],[4.9,{}],[5.7,{sy:-1,hy:-.3,sx:-.04},'s'],[8,{sy:-.95}]]);MOVES.vicWalk={len:999};
MV_T.vicBow=TL([[0,{}],[.45,{...STAND,bx:-1.3,bz:-.15,fx:-.2,ax:-.9,az:-.2,ex:-.4,sy:.25},'s'],[1.15,{...STAND,bx:-2.3,bz:-.45,fx:-1.1,ax:-.2,az:.18,ex:-.25,sy:.2,sx:-.04},'o'],[1.55,{...STAND,bx:.1,bz:-.3,fx:-.2,ax:.12,az:.2,ex:-.18,sy:0,sx:.03},'s'],
  [2.1,{...STAND,bx:.12,bz:-.28,fx:-.22,ax:.12,az:.22,ex:-.2,sx:.05},'s'],[4.9,{}],[5.7,{sy:-.95,hy:-.28,sx:-.03},'s'],[8,{sy:-.9}]]);MOVES.vicBow={len:999};
MV_T.vicSol=TL([[0,{}],[.45,{...STAND,ax:-1.2,az:.25,ex:-.5,bx:.1,bz:-.3,fx:-.2,sy:.18},'s'],[1.15,{...STAND,ax:-2.25,az:.2,ex:-.25,bx:-.2,bz:-.35,fx:-.3,sx:-.06,sy:.1},'o'],[1.65,{...STAND,ax:-.95,az:.28,ex:-.55,bx:.1,bz:-.28,fx:-.2,sx:.03,sy:0},'s'],
  [2.1,{...STAND,ax:-.92,az:.28,ex:-.55,bx:.12,bz:-.28,fx:-.2,sx:.05},'s'],[4.9,{}],[5.7,{sy:-.92,hy:-.26,sx:-.03},'s'],[8,{sy:-.88}]]);MOVES.vicSol={len:999};
const VWALK=[2.1,4.9,1.25]; // from s, to s, units a second
/* where the camera ends up: angle from his facing (a bit past straight behind), distance, height, look height, lens; dip is the low point of the move */
const VCAM={rel:Math.PI+.35,r:8.2,h:2.1,ly:1.35,fov:32,dip:{r:-2,h:-1.1,fov:-3},dur:4.4};
const smooth=k=>{k=clamp(k);return k*k*k*(k*(k*6-15)+10)};
const vicAt=(fn,s)=>VIC.timers.push(setTimeout(fn,s*1000));
function vicClear(){vicFxClear();VIC.timers.forEach(clearTimeout);VIC.timers=[];if(!VIC.on&&!VIC.el)return;VIC.on=false;if(VIC.el){VIC.el.remove();VIC.el=null}
  document.body.classList.remove('vic');$('lbox').classList.remove('on');if(P.mv&&MOVES[P.mv.k]&&P.mv.k.startsWith('vic'))P.mv=null;P.lockT=0}
/* wren and sol stay where they are and have their own finishers (Charlie's picks): wren shoots an arrow to the sky and light rains down, sol raises the banner into a purple pillar */
const VFX=[],vicSpan=(t,a,d)=>{const k=clamp((t-a)/d);return k*k*(3-2*k)};
const vicGlow=(color,opacity=1)=>new THREE.MeshBasicMaterial({color,transparent:true,opacity,blending:THREE.AdditiveBlending,depthWrite:false,toneMapped:false});
const vicAdd=(geo,mat,d)=>{const m=new THREE.Mesh(geo,mat);m.visible=false;scene.add(m);VFX.push(Object.assign({m},d))};
function vicFxClear(){for(const s of VFX){scene.remove(s.m);s.m.geometry.dispose();s.m.material.dispose()}VFX.length=0}
function vicFxTick(t){for(const s of VFX){const m=s.m;
  if(s.kind==='mote'){const k=(t*.4*s.sp+s.o)%1;m.visible=true;m.position.set(P.x+Math.sin(s.a+t*.5)*s.r,k*3.4,P.z+Math.cos(s.a+t*.5)*s.r);m.material.opacity=Math.sin(Math.PI*k)}
  else if(s.kind==='pillar'){const k=vicSpan(t,s.at,.4)*(1-vicSpan(t,s.at+1.2,.8));m.visible=k>0;m.position.set(P.x,6,P.z);m.scale.set(k+.001,1,k+.001)}
  else if(s.kind==='arrow'){const k=clamp((t-s.at)/.5);m.visible=k>0&&k<1;m.position.set(P.x,2+k*k*14,P.z)}
  else if(s.kind==='rain'){const k=clamp((t-s.at)/.7);m.visible=k>0;m.position.set(P.x+s.x,Math.max(.1,9*(1-k*k)),P.z+s.z);m.scale.set(1,k<1?3:.6,1);m.material.opacity=k<1?1:1-clamp((t-s.at-.7)/.6)}}}
function vicPose(t,once){const h=hero.parts;
  if(VIC.role==='bow'){const up=vicSpan(t,1.2,.5),loose=vicSpan(t,2.3,.15),a=up*(1-vicSpan(t,3,.6));
    hero.g.rotation.y=VIC.face+.4*up;armL.rotation.set(-2.85*a,0,-.1);elL.rotation.x=-.1*a;armR.rotation.set((-2.3*(1-loose)-.5*loose)*a,0,.5*a);elR.rotation.x=-2*(1-loose)*a;
    h.spine.rotation.x=-.3*a;h.neck.rotation.x=-.4*a;h.legs[0].rotation.x=-.35*a;h.legs[1].rotation.x=.35*a;
    once('shot',2.3,()=>{sfx('bow');vicAdd(new THREE.CylinderGeometry(.09,.02,1.6,6),vicGlow(0xbff4ff),{kind:'arrow',at:t})});
    once('rain',2.8,()=>{sfx('levelUp');for(let i=0;i<34;i++)vicAdd(new THREE.OctahedronGeometry(.13),vicGlow(i%3?0x35c9e2:0xf5c76b),{kind:'rain',at:t+i*.035,x:Math.sin(i*2.4)*(1+i*.11),z:Math.cos(i*2.4)*(1+i*.11)})});
  }else{const up=vicSpan(t,1.2,.7);if(typeof battleWarden!=='undefined')battleWarden.raise(.6*up);
    hero.g.rotation.y=VIC.face+Math.PI*.8*vicSpan(t,1.2,1);h.neck.rotation.x=-.3*up;h.air.position.y+=.25*up+Math.sin(t*2.4)*.05*up;
    once('sky',1.75,()=>{sfx('heal');ringFx(P.x,P.z,0xd8b4fe,.3,4,.7,.95);vicAdd(new THREE.CylinderGeometry(.9,.9,12,20,1,true),vicGlow(0xb98cff,.5),{kind:'pillar',at:t});
      for(let i=0;i<26;i++)vicAdd(new THREE.OctahedronGeometry(.09),vicGlow(0xd8b4fe),{kind:'mote',a:i/26*6.28,r:.5+Math.random()*2,sp:.5+Math.random(),o:Math.random()})})}
  vicFxTick(t)}
/* the stage is banked the moment it is won, so leaving early loses nothing */
function vicBank(){const st=SS.st,res=SS.res,prev=doneOf(st.id);res.first=!(prev&&prev.n);res.rw=storyReward(st,res,prev);res.gain=grant(SV.s,res.rw.shards,'story '+st.id,G.runId,Date.now());
  recordStage(SV.s,st.id,st,res);const i=stIdx(st.id);if(STAGES[i+1]){SS.sel=i+1;SV.s.story.cur=STAGES[i+1].id}persist();renderWallet()}
/* leaving the victory shot: a short dip while the world is rebuilt behind it, then the first-clear scene if this stage has one */
function vicLeave(then){const st=SS.st,res=SS.res,v=cutVeil();if(VIC.leaving)return;VIC.leaving=true;
  v.animate([{opacity:0},{opacity:1}],{duration:380,easing:'ease-in',fill:'forwards'});
  setTimeout(async()=>{vicClear();finClear();enterMenus();const out=()=>v.animate([{opacity:1},{opacity:0}],{duration:600,easing:'ease-out',fill:'forwards'}).onfinish=()=>v.remove();
    if((res.first||SS.replay)&&SCENES[st.id+'.post']){const p=playAfter(st.id+'.post');out();await p;then()}else{then();out()}VIC.leaving=false},420)}
function vicPanel(){
  const st=SS.st,res=SS.res,rw=res.rw,i=stIdx(st.id),nx=STAGES[i+1],next=nx&&isOpen(i+1),el=VIC.el=document.createElement('div');el.id='vicP';
  el.innerHTML=`<div class="vw"><h2>stage <b>clear</b></h2><p class="vn">${st.id} · ${st.name}</p><div class="vs">${st.stars.map((g,k)=>`<div class="${rw.met[k]?'on':''}"><span class="mg">${STAR_SVG(rw.met[k])}</span><span>${goalText(g)}</span></div>`).join('')}</div>
    <div class="vt"><span>time <b>${fmt(res.time)}</b></span><span>kills <b>${res.kills}</b></span></div>${res.gain?`<div class="vg">${shardsHTML(res.gain)}</div>`:''}<button class="gb pri" data-a="${next?'next':'stages'}">${next?'next stage':'stages'}</button><div class="vb"><button class="gb" data-a="retry">retry</button><button class="gb" data-a="lobby">lobby</button></div></div>`;
  el.addEventListener('click',e=>{const a=e.target.closest('[data-a]');if(!a)return;const k=a.dataset.a;sfx('swing');
    vicLeave(k==='next'?()=>storyPlay(nx.id,true,SS.replay):k==='retry'?()=>storyPlay(st.id,false):k==='stages'?()=>SCR.go('story'):()=>SCR.go('lobby'))});
  $('stage').appendChild(el);el.animate([{background:'rgba(20,12,8,0)'},{}],{duration:1400});
  [...el.querySelectorAll('.vw>h2,.vw>p,.vs>div,.vt,.vg,.vw>button,.vb')].forEach((n,j)=>n.animate([{translate:'96px 0',opacity:0},{translate:'-8px 0',opacity:1,offset:.75},{translate:'0 0',opacity:1}],{duration:620,delay:j*230,easing:'cubic-bezier(.2,.8,.2,1)',fill:'backwards'}))}
function vicStart(){ // just after the lethal blow: everything starts from exactly what is on screen, so nothing cuts
  VIC.on=true;VIC.leaving=false;VIC.t0=performance.now();VIC.last=VIC.t0;VIC.cue={};P.lockT=999;P.poseT=0;P.atkT=-1;if(typeof KA!=='undefined')KA.ult=null;vicBank();
  VIC.face=P.face;const dx=camera.position.x-P.x,dz=camera.position.z-P.z,lk=new THREE.Vector3(0,0,-1).applyQuaternion(camera.quaternion),d=Math.hypot(dx,dz);
  VIC.c0={ang:Math.atan2(dx,dz),r:d,h:camera.position.y,fov:camera.fov,look:camera.position.clone().addScaledVector(lk,d/Math.max(.3,Math.hypot(lk.x,lk.z)))};
  const role=typeof TEAM!=='undefined'&&TEAM.enabled?TEAM.active:(G.cls==='bow'?'bow':'sword');
  VIC.role=role;const mvKey=role==='bow'?'vicBow':role==='support'?'vicSol':'vicWalk';
  P.mv={k:mvKey,t:0,dx:Math.sin(VIC.face),dz:Math.cos(VIC.face),ev:{},set:new Set(),p0:poseRead(),lv:1,vx:0,vz:0,ox:P.x,oz:P.z};
  sword.visible=role==='sword';backSword.visible=false;bow.visible=role==='bow';backBow.visible=false;
  if(typeof battleWarden!=='undefined')battleWarden.pole.visible=role==='support';
  document.body.classList.add('vic');$('lbox').classList.add('on');if(RT_GATE)RT_GATE.visible=false;if(RT_OUT)RT_OUT.visible=false; /* no gate pane across the lens */
  vicAt(vicPanel,VCAM.dur*.72)}
function vicCam(LK){
  if(!VIC.on)return;vicClean();const now=performance.now(),t=(now-VIC.t0)/1000,rdt=Math.min(.05,(now-VIC.last)/1000);VIC.last=now;
  const c=VCAM,C=VIC.c0;if(P.mv&&P.mv.k.startsWith('vic'))P.mv.t=t; // the pose runs on real time, whatever the slow-mo is doing
  const once=(k,when,fn)=>{if(t>=when&&!VIC.cue[k]){VIC.cue[k]=1;fn()}};
  if(VIC.role==='bow'){
    once('flick',1.15,()=>{sfx('swing');ringFx(P.x,P.z,0x35c9e2,.22,2.2,.35,.7)});
  }else if(VIC.role==='support'){
    once('flick',1.15,()=>{sfx('heal');if(typeof solPulse==='function')solPulse(P.x,P.z,0xf5c76b);ringFx(P.x,P.z,0xd8b4fe,.24,2.4,.4,.75)});
  }else{
    once('flick',1.2,()=>{sfx('swing');slashFx(false,.35,1.3,-1)});
    if(t>1.2)applyEl('gem'); /* the fight is over: his chest and waist gems cool from fire back to their own pink (Kael's tick re-lights them every frame, so this runs after it) */
  }
  once('bars',c.dur*.72,()=>$('lbox').classList.remove('on'));
  const w=VWALK;
  const walks=VIC.role!=='bow'&&VIC.role!=='support';
  if(walks&&t>w[0]&&t<w[1]+.4){const g=smooth((t-w[0])/.6)*(1-smooth((t-w[1])/.4)),ph=(t-w[0])*6.4,o={x:P.x+Math.sin(VIC.face)*w[2]*g*rdt,z:P.z+Math.cos(VIC.face)*w[2]*g*rdt};navClamp(o,.8);P.x=o.x;P.z=o.z;hero.g.position.x=P.x;hero.g.position.z=P.z;
    const sw=Math.sin(ph)*.52*g;legs[0].rotation.x+=sw;legs[1].rotation.x-=sw;knees[0].rotation.x+=Math.max(0,-Math.cos(ph))*.7*g;knees[1].rotation.x+=Math.max(0,Math.cos(ph))*.7*g;air.position.y+=Math.abs(Math.cos(ph))*.07*g;armL.rotation.x-=sw*.5;
    const step=Math.floor(ph/Math.PI);if(step!==VIC.cue.step&&g>.6){VIC.cue.step=step;try{if(audio())playS('footstep_grass',.55,.9)}catch(e){}}}
  if(!walks)vicPose(t,(k,when,fn)=>once(k,when,fn));
  // one continuous camera move: from the finisher's own framing, dipping low and close past his side, to rest behind him
  const k=smooth((t-.25)/c.dur),bell=Math.sin(Math.PI*k),endAng=VIC.face+c.rel;let da=wrapA(endAng-C.ang);const after=Math.max(0,t-c.dur-.25);
  const ang=C.ang+da*k+.2*t*Math.exp(-t*1.6)+after*.028,r=C.r+(c.r-C.r)*k+c.dip.r*bell+after*.09,h=C.h+(c.h-C.h)*k+c.dip.h*bell+after*.04,fov=C.fov+(c.fov-C.fov)*k+c.dip.fov*bell;
  const wide=camera.aspect>1,slide=smooth((t-c.dur*.5)/2),side=wide?slide*r*.2:0;
  const goal=new THREE.Vector3(P.x+Math.cos(ang)*side,c.ly-(wide?0:slide*r*.2),P.z-Math.sin(ang)*side),look=C.look.clone().lerp(goal,smooth(t/1.5));
  camera.position.set(P.x+Math.sin(ang)*r,Math.max(.55,h),P.z+Math.cos(ang)*r);LK.copy(look);camera.lookAt(LK);if(Math.abs(camera.fov-fov)>.005){camera.fov=fov;camera.updateProjectionMatrix()}}
/* nothing from the fight stays on him: burns, chill and hit flashes tint his gem parts, and they froze there once the pose took over his animation */
function vicClean(){P.burn=P.chill=P.hurtT=0;P.root=0;if(typeof vyClearSelf==='function')vyClearSelf();if(typeof rkClearSelf==='function')rkClearSelf();for(const[m]of hero.mats||[])if(m.uniforms.uFlash)m.uniforms.uFlash.value=0}
{const _st=statusFx;statusFx=function(){const r=_st.apply(this,arguments);if(VIC.on)vicClean();return r}} // runs after every other tint in the frame, just before the next one is drawn
{const _wc=winCam;winCam=function(LK){if(VIC.on){vicCam(LK);return}_wc(LK)}}
/* anything that starts or leaves a run takes the victory shot down first */
{const _em=enterMenus;enterMenus=function(){vicClear();return _em.apply(this,arguments)};const _sp=storyPlay;storyPlay=function(){vicClear();return _sp.apply(this,arguments)};const _sr=storyRetry;storyRetry=function(){vicClear();return _sr.apply(this,arguments)}}
document.head.insertAdjacentHTML('beforeend',`<style>body.vic :is(#teamSwitch,#toast,#wvB,#hud,#stats,#acts,#nova,#roll,#pz,#snd,#stB,#skills,#combo,#mm,#edges,#joy,#boss,#bossMk){visibility:hidden!important}
#vicP{position:fixed;inset:0;z-index:45;display:flex;align-items:center;justify-content:flex-end;box-sizing:border-box;padding:calc(var(--sa-t,0px) + 8px) calc(var(--sa-r,0px) + 24px) calc(var(--sa-b,0px) + 8px) calc(var(--sa-l,0px) + 24px);background:linear-gradient(90deg,rgba(20,12,8,0) 42%,rgba(20,12,8,.72));pointer-events:none;color:#FFF8EC;font-family:Fredoka,sans-serif;text-shadow:0 2px 10px rgba(30,20,12,.6)}
#vicP .vw>button,#vicP .vb{pointer-events:auto}
#vicP .vw{width:min(360px,44cqw);display:flex;flex-direction:column;gap:8px;align-items:stretch;text-align:center}
#vicP h2{font:italic 400 61px/1 'Gem Title',serif;letter-spacing:-.02em}#vicP h2 b{color:#f5c76b;font-weight:400}#vicP .vn{font:500 15px/1 Fredoka}
#vicP .vs{display:flex;flex-direction:column;gap:4px}#vicP .vs div{display:flex;align-items:center;gap:8px;height:40px;padding:0 16px;border-radius:13px;background:rgba(255,248,236,.12);font:600 15px Fredoka;opacity:.55}#vicP .vs div.on{opacity:1}#vicP .vs .mg{position:relative;width:24px;height:24px}#vicP .vs .mg svg{width:100%;height:100%}#vicP .vs .mg path{fill:#f5c76b;stroke:none}#vicP .vs div:not(.on) path{fill:rgba(255,248,236,.35)}
#vicP .vt{display:flex;justify-content:center;gap:24px;font:500 15px Fredoka}#vicP .vg{display:flex;justify-content:center;align-items:center;gap:8px;font:700 24px Fredoka}#vicP .vg .wg{width:24px;height:24px;position:relative;display:inline-block}#vicP .vg .wg svg{width:100%;height:100%}
#vicP .vw>.gb.pri{height:56px}#vicP .vb{display:grid;grid-template-columns:1fr 1fr;gap:8px}
@container stage (orientation:landscape) and (max-height:540px){#vicP .vw{gap:4px;width:min(320px,42cqw)}#vicP h2{font-size:38px}#vicP .vs div{height:28px;font-size:12px;border-radius:8px}#vicP .vt,#vicP .vn{font-size:12px}#vicP .vg{font-size:15px}#vicP .vw>.gb.pri{height:40px;font-size:15px}#vicP .vb .gb{height:32px;font-size:12px}}
@container stage (orientation:portrait){#vicP{align-items:flex-end;justify-content:center;padding:16px;background:linear-gradient(180deg,rgba(20,12,8,0) 38%,rgba(20,12,8,.78))}#vicP .vw>button,#vicP .vb{pointer-events:auto}
#vicP .vw{width:100%;max-width:420px}#vicP h2{font-size:38px}#vicP .vs div{height:32px}}</style>`);
