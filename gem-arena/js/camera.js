'use strict';
// prism step camera (toggle in pause, ?cine=0/1 overrides): drops low and close, swings to a 3/4 side view of each blink, then eases back
let CINE=true;try{CINE=localStorage.getItem('gemArenaCine')!=='0'}catch(e){}{const q=new URLSearchParams(location.search).get('cine');if(q!==null)CINE=q!=='0'}
const cine={c:0,yaw:YAW};
function setHp(i){HPS=i;document.body.classList.remove('hpS1','hpS2','hpS3','hpS4','hpS5','hpS6','hpS7');if(i)document.body.classList.add('hpS'+i);try{localStorage.setItem('gemArenaHp',HP_STYLES[i])}catch(e){}}setHp(HPS);
function setCine(on){CINE=on;try{localStorage.setItem('gemArenaCine',on?'1':'0')}catch(e){}}
setCine(CINE);
let stWas=null;
function drawSettings(){$('stHp').innerHTML=HP_STYLES.map((h,i)=>`<button data-hp="${i}" class="${i===HPS?'on':''}">${h}</button>`).join('');
  $('stFps').innerHTML=[['auto','auto'],['120','120'],['60','60']].map(([t,v])=>`<button data-fps="${v}" class="${v===FPS_MODE?'on':''}">${t}${v==='auto'&&FPS_MODE==='auto'&&FPS_CAP?' · 60 now':''}</button>`).join('');
  $('stCam').innerHTML=[['on',1],['off',0]].map(([t,v])=>`<button data-cam="${v}" class="${!!v===CINE?'on':''}">${t}</button>`).join('');
  $('stRotS').style.display=canFlip()?'':'none';$('stRot').innerHTML=[['off',0],['on',1]].map(([t,v])=>`<button data-rot="${v}" class="${!!v===isFlipped()?'on':''}">${t}</button>`).join('');
  $('stSnd').innerHTML=Object.keys(SND).map(n=>`<div class="sr"><span>${n}</span>${SND[n].map((_,i)=>`<button data-n="${n}" data-i="${i}" class="${(sndPick[n]??0)===i?'on':''}" aria-label="${n} ${'ABC'[i]}">${'ABC'[i]}</button>`).join('')}</div>`).join('');report()}
function openSettings(){stWas=G.paused;G.paused=true;$('settings').style.display='grid';drawSettings();$('stDone').focus({preventScroll:true})}
function closeSettings(){$('settings').style.display='none';if(stWas!==null)G.paused=stWas;stWas=null}
$('settings').addEventListener('click',e=>{if(e.target.id==='settings'){closeSettings();return}const b=e.target.closest('button');if(!b)return;audio();
  if(b.id==='stDone')return closeSettings();if(b.dataset.hp)setHp(+b.dataset.hp);if(b.dataset.cam)setCine(b.dataset.cam==='1');if(b.dataset.fps)setFps(b.dataset.fps);if(b.dataset.rot)setFlip(b.dataset.rot==='1');
  if(b.dataset.n){const n=b.dataset.n,i=+b.dataset.i;sndPick[n]=i;try{localStorage.setItem('gemArenaSnd',JSON.stringify(sndPick))}catch(er){}playMix(n,i,n==='hit')}drawSettings()});
$('pSet').onclick=openSettings;
const FC_HURT=new THREE.Color('#ff526b'),FC_BURN=new THREE.Color('#ff6a00'),FC_HEAT=new THREE.Color('#ff9a2e');
function burnTint(t){if(APOSE.sil&&G.starCine)return;const on=P.burn>0&&P.alive&&!G.title,ms=hero.mats;if(!ms||!ms.length)return;const fl=ms[0][0].uniforms.uFlash;for(const[m]of ms)m.uniforms.uFC.value.copy(on&&fl.value<.75?FC_BURN:FC_HURT);if(on)fl.value=Math.max(fl.value,.5+.2*Math.sin(t*14))} // burning: hero glows orange
// burn / chill visuals on the hero (?st=A..D while Charlie picks; A = current)
const ST=new URLSearchParams(location.search).get('st')||'A',FC_CHILL=new THREE.Color('#7fd8ff');
const SF={flames:null,col:null,ice:null,shell:null,frost:null};
function sfMake(){if(SF.flames)return;const add=c=>new THREE.MeshBasicMaterial({color:c,transparent:true,opacity:.85,blending:THREE.AdditiveBlending,depthWrite:false});
  SF.flames=new THREE.Group();const cg=new THREE.ConeGeometry(.16,.8,6);for(let i=0;i<7;i++){const m=new THREE.Mesh(cg,add(i%2?0xffd04a:0xff6a1f));m.userData.a=i/7*6.28;SF.flames.add(m)}
  SF.col=new THREE.Group();const c1=new THREE.Mesh(new THREE.ConeGeometry(.75,2.6,16,1,true),add(0xff5a1a)),c2=new THREE.Mesh(new THREE.ConeGeometry(.45,2,16,1,true),add(0xffd36a));c1.material.opacity=.35;c2.material.opacity=.45;c1.position.y=1.3;c2.position.y=1;SF.col.add(c1,c2);
  SF.ice=new THREE.Group();for(let i=0;i<6;i++){const m=new THREE.Mesh(shardG,gemMat('#e6f8ff','#4aa8e0',1.2));m.userData.a=i/6*6.28;m.scale.setScalar(1.6);SF.ice.add(m)}
  const fr=new THREE.Mesh(ringG,new THREE.MeshBasicMaterial({color:0xbfefff,transparent:true,opacity:.8,depthWrite:false,depthTest:false}));fr.rotation.x=-Math.PI/2;fr.renderOrder=4;SF.frost=fr;
  SF.shell=new THREE.Mesh(new THREE.IcosahedronGeometry(1.05,0),new THREE.MeshBasicMaterial({color:0xaee6ff,transparent:true,opacity:.28,blending:THREE.AdditiveBlending,depthWrite:false,side:THREE.DoubleSide}));
  for(const k in SF){SF[k].visible=false;scene.add(SF[k])}}
function statusFx(t,raw){if(ST==='A'){$('frostV').style.display='none';return}sfMake();const B=P.burn>0&&P.alive&&!G.title,C=P.chill>0&&P.alive&&!G.title;
  SF.flames.visible=B&&ST==='B';if(SF.flames.visible){SF.flames.position.set(P.x,0,P.z);SF.flames.children.forEach((m,i)=>{const a=m.userData.a+t*1.5,f=.8+.5*Math.abs(Math.sin(t*(11+i)+i));m.position.set(Math.sin(a)*.55,.5+.3*f,Math.cos(a)*.55);m.scale.set(1,f*1.4,1)})}
  SF.col.visible=B&&ST==='C';if(SF.col.visible){SF.col.position.set(P.x,0,P.z);const f=1+.15*Math.sin(t*17)+.1*Math.sin(t*29);SF.col.scale.set(1,f,1);SF.col.rotation.y=t*2}
  if(B&&(ST==='B'||ST==='C')&&Math.random()<raw*10)trail(P.x+rnd(-.3,.3),rnd(1.8,2.6),P.z+rnd(-.3,.3),'fire',.6,1.6);
  if(ST==='D'){burnV.style.opacity=B?.55+.25*Math.sin(t*12):.35}
  SF.ice.visible=C&&ST==='B';if(SF.ice.visible){SF.ice.position.set(P.x,0,P.z);SF.ice.children.forEach((m,i)=>{const a=m.userData.a+t*.8;m.position.set(Math.sin(a)*.7,.6+.5*((i%3)/2),Math.cos(a)*.7);m.rotation.set(t+i,t*1.3,i)})}
  SF.frost.visible=C&&(ST==='B'||ST==='C');if(SF.frost.visible){SF.frost.position.set(P.x,.2,P.z);SF.frost.scale.setScalar(1.3+.08*Math.sin(t*4))}
  SF.shell.visible=C&&ST==='C';if(SF.shell.visible){SF.shell.position.set(P.x,1,P.z);SF.shell.rotation.y=t*.4;SF.shell.scale.setScalar(1+.04*Math.sin(t*6))}
  if(C&&(ST==='B'||ST==='C')&&Math.random()<raw*12)trail(P.x+rnd(-.8,.8),rnd(.5,2.4),P.z+rnd(-.8,.8),'water',.7,1);
  $('frostV').style.display=C&&ST==='D'?'block':'none';
  if(C&&!B&&ST!=='A'){const ms=hero.mats;if(ms&&ms.length){for(const[m]of ms)m.uniforms.uFC.value.copy(FC_CHILL);ms[0][0].uniforms.uFlash.value=Math.max(ms[0][0].uniforms.uFlash.value,.4+.1*Math.sin(t*5))}}}
function heatTint(t){const ms=hero.mats;if(!ms||!ms.length||!P.tumble||!P.alive||P.burn>0||G.title)return;const fl=ms[0][0].uniforms.uFlash; // tumble shot charged: the archer heats up gold
  for(const[m]of ms)m.uniforms.uFC.value.copy(FC_HEAT);fl.value=Math.max(fl.value,.42+.16*Math.sin(t*9))}
// starfall camera (archer ultimate): low hero shot circling as the archer fires into the sky, cranes up to a high wide view of the rain, eases back
function starYaw(){let best=YAW,bs=-1; // start the shot from the side with nothing (rocks, enemies) between camera and archer
  for(let i=0;i<12;i++){const a=YAW+i*Math.PI/6,dx=Math.sin(a),dz=Math.cos(a);let cl=9;
    for(const o of [...rocks,...enemies]){if(o.state==='dead')continue;const rx=o.x-P.x,rz=o.z-P.z,along=rx*dx+rz*dz;if(along<.5||along>8)continue;cl=Math.min(cl,Math.abs(rx*dz-rz*dx)-o.T.r)}
    const sc=cl-.15*Math.abs(wrapA(a-YAW));if(sc>bs){bs=sc;best=a}}return best-.35}
const FA=new URLSearchParams(location.search).get('fa')||'B', /* Charlie picked B: ride the arrow */FA_T={A:.7,B:.75,C:.6}; /* follow-the-arrow variants while Charlie picks; seconds (real) of tracking before the burst */
function skyBurst(){const f=G.skyFx;if(!f)return;const p=f.m.position.clone();f.t=f.life;G.skyFx=null;G.skyBurstAt={p,t:0}; // the big arrow bursts into the starfall
  for(let i=0;i<40;i++)trail(p.x+rnd(-2.5,2.5),p.y+rnd(-1.5,1.5),p.z+rnd(-2.5,2.5),'gold',.7,2.6);for(let i=0;i<12;i++)ember(p.x+rnd(-1,1),p.y+rnd(-1,1),p.z+rnd(-1,1));
  $('flash').animate([{opacity:.45},{opacity:0}],{duration:420});shake=Math.max(shake,.3);sfx('levelUp')}
const CIN=new URLSearchParams(location.search).get('cin')||'C'; /* Charlie picked C: follow the arrow */ /* cinematic variants A-D while Charlie picks; 0 = current */
function cinBars(on){const b=$('lbox');if(b)b.classList.toggle('on',!!on)}
function starCam(LK,dt){const sc=G.starCine;if(!sc)return;sc.t+=dt;const BACK=CIN==='C'?(sc.rel?sc.rel+FA_T[FA]+(FA==='C'?.75:.35):9):1.25,END=BACK+.5;
  if(sc.t>END||!P.alive||G.title||G.bossIntro){starCamEnd();G.starCine=null;return} // starfall: glide into a low side shot, hold through the release, glide back
  if(sc.yaw==null)sc.yaw=(P.stormFace??P.face)-Math.PI/2; // archer faces screen-right
  const t=sc.t,w=t<.5?ease(t/.5):t>BACK?1-ease(clamp((t-BACK)/.5)):1; // smooth in / out
  const rel=P.stormT<=1.2;if(rel&&!sc.rel){sc.rel=t;cinRelease()}
  if(CIN!=='0')cinBars(w>.3);
  const dN=camDist();let yaw=angLerp(YAW,sc.yaw,w),pitch=PITCH+(.14-PITCH)*w,D=dN+(7.5+.8*clamp(t/1.2)-dN)*w,ly=1.4;
  if(CIN==='B'&&!sc.rel){const k=ease(clamp((t-.4)/.8));camera.fov=30-12*k*w;D*=Math.tan(15*Math.PI/180)/Math.tan(camera.fov*Math.PI/360);camera.updateProjectionMatrix()} /* dolly zoom: background stretches while the archer stays the same size */
  else if(CIN==='B'&&camera.fov!==30){camera.fov+=(30-camera.fov)*Math.min(1,dt*10);D*=Math.tan(15*Math.PI/180)/Math.tan(camera.fov*Math.PI/360);camera.updateProjectionMatrix()}
  let lk=null,cpos=null;
  if(CIN==='C'&&sc.rel){const af=G.skyFx,ap=af?af.m.position:(G.skyBurstAt&&G.skyBurstAt.p);sc.ap=sc.ap||new THREE.Vector3();if(ap)sc.ap.lerp(ap,af?1:0); /* follow the big arrow up into the sky */
    const k=ease(clamp((t-sc.rel)/.25));
    if(FA==='A'){lk=sc.ap;pitch=.14+.35*k} /* A: stay at the side, keep the arrow centred all the way to the burst */
    if(FA==='B'&&af){const d=af.dir;cpos=new THREE.Vector3().copy(ap).addScaledVector(d,-6).add(new THREE.Vector3(Math.sin(sc.yaw)*2.5,1.2,Math.cos(sc.yaw)*2.5));lk=new THREE.Vector3().copy(ap).addScaledVector(d,3);sc.cp=cpos.clone()} /* B: chase cam riding behind the arrow */
    if(FA==='B'&&!af&&sc.cp){cpos=sc.cp;lk=sc.ap}
    if(FA==='C'){if(af){lk=sc.ap;pitch=.14+.35*k}else{const tb=G.skyBurstAt?clamp((t-sc.rel-FA_T.C)/.7):0,e2=ease(tb);lk=new THREE.Vector3().copy(sc.ap).lerp(new THREE.Vector3(P.x,0,P.z),e2);pitch=.14+.35+.5*e2}} /* C: track to the burst, then tilt down with the falling rain */
    if(lk)sc.lk=lk.clone()}
  if(CIN==='A'&&!sc.rel){D-=1.6*ease(clamp((t-.3)/.8))*w} /* slow push-in during the draw */
  camera.position.set(P.x+Math.sin(yaw)*Math.cos(pitch)*D,1.2*w+Math.sin(pitch)*D,P.z+Math.cos(yaw)*Math.cos(pitch)*D);
  if(cpos){sc.ck=Math.min(1,(sc.ck||0)+dt*5);camera.position.lerp(cpos,ease(sc.ck)*w)}else if(sc.ck)camera.position.lerp(sc.cp,ease(sc.ck)*w);
  const lt=lk||(CIN==='C'&&sc.lk&&t>=BACK?sc.lk:null)||new THREE.Vector3(P.x,ly,P.z);LK.lerp(lt,w);
  sc.hid=sc.hid||new Set();if(w<.5){for(const o of sc.hid)o.g.visible=true;sc.hid.clear();return}
  const cx=camera.position.x,cz=camera.position.z,dx=P.x-cx,dz=P.z-cz,L=Math.hypot(dx,dz)||1;
  for(const o of [...enemies,...rocks]){const rx=o.x-cx,rz=o.z-cz,al=(rx*dx+rz*dz)/L,lat=Math.abs(rx*dz-rz*dx)/L,blk=al>0&&al<L-.4&&lat<o.T.r+1.1;o.g.visible=!blk;if(blk)sc.hid.add(o)}}
function cinRelease(){if(CIN==='0')return;
  if(CIN==='A'){G.slowmo=Math.max(G.slowmo||0,.45);const n=$('cinT');n.textContent='starfall';n.getAnimations().forEach(a=>a.cancel());n.animate([{opacity:0,letterSpacing:'.6em'},{opacity:1,letterSpacing:'.25em',offset:.2},{opacity:1,offset:.75},{opacity:0}],{duration:1400,easing:'ease-out'})}
  if(CIN==='B'){G.slowmo=Math.max(G.slowmo||0,.35)}
  if(CIN==='C'){G.slowmo=Math.max(G.slowmo||0,FA_T[FA]+.1)}
  if(CIN==='D'){hitStop=Math.max(hitStop,.32);const c=renderer.domElement;c.style.transition='none';c.style.filter='saturate(.15) contrast(1.15) brightness(1.15)';setTimeout(()=>{c.style.transition='filter .45s ease-out';c.style.filter=''},330);$('flash').animate([{opacity:.7},{opacity:0}],{duration:500})}}
function starCamEnd(){FLASH.value=0;cinBars(0);if(camera.fov!==30){camera.fov=30;camera.updateProjectionMatrix()}
  const sc=G.starCine;if(sc&&sc.hid)for(const o of sc.hid)o.g.visible=true}
let wrenCameraActive=false;
const MENU_CAM=new URLSearchParams(location.search).get('menuCam')||'A';
function camStep(dt){
  document.body.classList.toggle('moss-reveal',!!(G.bossIntro?.lair&&!G.title&&P.alive));
  if(CTS.on){cutCam(dt);return}
  /* lobby and mode select: the hero stands left of centre, the menu sits on the right */
  G.lobK=(G.lobK||0)+((UI.scr==='lobby'||(UI.scr==='modes'||UI.scr==='story'||UI.scr==='sres')&&VW()>=800?1:0)-(G.lobK||0))*(1-Math.exp(-4*dt));
  const lobOff=G.lobK*camDist()*Math.tan(camera.fov*Math.PI/360)*camera.aspect*.42,LOBX=Math.cos(YAW)*lobOff,LOBZ=-Math.sin(YAW)*lobOff;
G.eagleZ=(G.eagleZ||0)+(U.eagle-(G.eagleZ||0))*(1-Math.exp(-2*dt)); // eagle eye: camera eases out so the zoom is visible

  const bc=G.bossCine;if(bc){bc.t+=dt;if(bc.t>2.6||G.title)G.bossCine=null} // boss kill: close, low camera that circles the shatter (like prism step)
  const bi=G.bossIntro;
  if(bi){
    if(!bi.lair||!G.paused)bi.t+=dt;
    if(G.boss){bi.x=G.boss.x;bi.z=G.boss.z}
    if(bi.t>(bi.lair?4.1:3.4)||G.title||!P.alive||bi.lair&&!G.boss)G.bossIntro=null;
  }
  const introFocus=bi?.lair?2.95:2.6,biOn=!!(G.bossIntro&&bi.t<introFocus),bc2=biOn?bi:bc;
  const bcOn=(biOn||CINE&&bc&&bc.t<2),want=(biOn||CINE&&(bcOn||P.mv&&P.mv.k==='blink'))?1:0;cine.c+=(want-cine.c)*(1-Math.exp(-(want?(bcOn?4:7):3.5)*dt));
  if(biOn)cine.yaw=bi.yaw0+.5*Math.sin(Math.min(1,bi.t/introFocus)*Math.PI*.5)+.25;else if(bcOn)cine.yaw+=dt*.55;
  else if(want){const a=P.face+Math.PI*.6,b=P.face-Math.PI*.6,pick=Math.abs(wrapA(a-cine.yaw))<Math.abs(wrapA(b-cine.yaw))?a:b;cine.yaw=angLerp(cine.yaw,pick,1-Math.exp(-5*dt))}
  else if(cine.c<.02)cine.yaw=YAW;
  const c=ease(clamp(cine.c)),yaw=angLerp(YAW,cine.yaw,c),pitch=PITCH+(.42-PITCH)*c;
  camT.lerp(bcOn?new THREE.Vector3(bc2.x,0,bc2.z):new THREE.Vector3(P.x+LOBX,0,P.z+LOBZ),1-Math.exp(-(biOn?3:bcOn?4:6+8*c)*dt));shake=Math.max(0,shake-dt*1.2);
  const D=camDist()*(1-(biOn?(bi.lair?.36:.12):.4)*c),sx2=rnd(-.5,.5)*shake,sy2=rnd(-.5,.5)*shake;
  camera.position.set(camT.x+Math.sin(yaw)*Math.cos(pitch)*D+sx2,Math.sin(pitch)*D+sy2,camT.z+Math.cos(yaw)*Math.cos(pitch)*D);const LK=new THREE.Vector3(camT.x,(G.look?.9:G.title?.4+.6*PKE()-(shortStage()?.7*PKE():0):.8+.2*(1-ease(clamp(G.intro))))+(biOn?1.6:.4)*c,camT.z);starCam(LK,dt);kaelCam(LK,dt);winCam(LK);cutBlend(LK,dt);
  if(!(G.title&&['landing','lobby','modes'].includes(UI.scr))&&[35,38,44].includes(camera.fov)){camera.fov=30;camera.updateProjectionMatrix()}
  if(G.title&&G.pick){
    const distance=pickDistance();
    camera.position.set(P.x+Math.sin(YAW)*distance,3.2,P.z+Math.cos(YAW)*distance);
    camera.lookAt(P.x,1.06,P.z);
    if(camera.fov!==30){camera.fov=30;camera.updateProjectionMatrix()}
  }
  if(G.title&&UI.scr==='landing'){
    const side=new THREE.Vector3(Math.cos(YAW),0,-Math.sin(YAW));
    const front=new THREE.Vector3(Math.sin(YAW),0,Math.cos(YAW));
    const v=MENU_CAM==='B'?[1.1,7.5,1.55,44]:MENU_CAM==='C'?[4,10,3.8,35]:[2.1,9,2.9,38];
    camera.position.copy(new THREE.Vector3(P.x,0,P.z).addScaledVector(side,v[0]).addScaledVector(front,v[1]));camera.position.y=v[2];
    camera.lookAt(P.x+side.x*.7,1.7,P.z+side.z*.7);camera.fov=v[3];camera.updateProjectionMatrix();
  }
  /* Character close-up keeps the live arena and its gem materials behind the menu. */
  if(G.title&&(UI.scr==='lobby'||UI.scr==='modes')&&!G.pick&&!CTS.on&&!DL.on){
    const side=new THREE.Vector3(Math.cos(YAW),0,-Math.sin(YAW));
    const front=new THREE.Vector3(Math.sin(YAW),0,Math.cos(YAW));
    const mode=UI.scr==='modes',p=new THREE.Vector3(P.x,0,P.z);
    const v=MENU_CAM==='B'?[mode?9:7,mode?1.6:.8,mode?2.6:1.6]:MENU_CAM==='C'?[mode?11:9,mode?3.5:2.8,mode?4.2:3.3]:[mode?10:8,mode?2.2:1.2,mode?3.4:2.6];
    camera.position.copy(p).addScaledVector(front,v[0]).addScaledVector(side,v[1]);
    camera.position.y=v[2];
    const look=p.clone().addScaledVector(side,mode?2.3:2.1);look.y=1.3;
    camera.lookAt(look);camera.fov=mode?38:35;camera.updateProjectionMatrix();
  }
  /* Wren's chosen draw-and-release camera, only while her Hunter ultimate is active. */
  if(typeof WS!=='undefined'&&WS.cine){const u=WS.cine,t=u.t,blend=Math.min(1,t/.35,Math.max(0,(2.5-t)/.4)),f=new THREE.Vector3(Math.sin(u.face),0,Math.cos(u.face)),side=new THREE.Vector3(Math.cos(u.face),0,-Math.sin(u.face)),base=new THREE.Vector3(P.x,0,P.z);let cp,cl,fov;
    if(t<1.75){cp=base.clone().addScaledVector(side,-4.6).addScaledVector(f,1.2);cp.y=1.65;cl=base.clone().addScaledVector(f,.1);cl.y=1.38;fov=40}else{const p=Math.min(1,(t-1.75)/.5);cp=base.clone().addScaledVector(side,-3.2).addScaledVector(f,-4+3*p);cp.y=2;cl=base.clone().addScaledVector(f,4+6*p);cl.y=1;fov=45}
    camera.position.lerp(cp,blend);LK.lerp(cl,blend);camera.lookAt(LK);camera.fov=30+(fov-30)*blend;camera.updateProjectionMatrix();wrenCameraActive=true
  }else if(wrenCameraActive){camera.fov=30;camera.updateProjectionMatrix();wrenCameraActive=false}
  sun.position.set(camT.x+16,12,camT.z-4);sun.target.position.copy(camT);
}

