'use strict';
const clock=new THREE.Clock();let hudT=0;const MENU_POSE=new URLSearchParams(location.search).get('menuPose')||'A';
if(new URLSearchParams(location.search).has('txdemo'))setTimeout(()=>{G.cls='sword';startGame();setWeapon('sword');gainXp=()=>{};U.triplex=2;setInterval(()=>{P.hp=P.max;if(G.paused){const b=document.querySelector('#cards button');if(b)b.click()}if(enemies.filter(e=>e.state!=='dead').length<4){const a=rnd(0,6.28);spawnEnemy('golem',clamp(P.x+Math.sin(a)*8,-ARENA+2,ARENA-2),clamp(P.z+Math.cos(a)*8,-ARENA+2,ARENA-2))}P.acd.triplex=0;if(!P.mv)castActive('triplex')},900)},1200);
if(new URLSearchParams(location.search).has('hzdemo'))setTimeout(()=>{startGame();let k=0;gainXp=()=>{};setInterval(()=>{P.hp=P.max;P.inv=9;G.spawnT=99;if(G.paused){const b=document.querySelector('#cards button');if(b)b.click()}k++;if(k%4===1){for(const e of enemies)if(e.state!=='dead')killEnemy(e,true);const el=(k%8===1)?'fire':'water',a=rnd(0,6.28);spawnEnemy('bouncer',P.x+Math.sin(a)*2.5,P.z+Math.cos(a)*2.5,el);setTimeout(()=>{const e=enemies[enemies.length-1];if(e&&e.state!=='dead')killEnemy(e)},700)}},500)},1200);
if(new URLSearchParams(location.search).has('stdemo'))setTimeout(()=>{startGame();let k=0;setInterval(()=>{P.hp=P.max;P.inv=0;G.spawnT=99;for(const e of enemies)if(e.state!=='dead')killEnemy(e,true);if(G.paused){const b=document.querySelector('#cards button');if(b)b.click()}k++;if(k%8===1){P.burn=3;P.burnTick=.5;P.burnDmg=0}if(k%8===5)P.chill=3},500)},1200);
if(new URLSearchParams(location.search).has('mmdemo'))setTimeout(()=>{startGame();setInterval(()=>{P.hp=P.max;if(G.paused){const b=document.querySelector('#cards button');if(b)b.click()}},400)},1200);
if(new URLSearchParams(location.search).has('ultdemo')){const SW=new URLSearchParams(location.search).get('cls')==='sword';setTimeout(()=>{G.cls=SW?'sword':'bow';startGame();setWeapon(G.cls);setInterval(()=>{P.hp=P.max;if(G.paused){const b=document.querySelector('#cards button');if(b)b.click()}if(enemies.filter(e=>e.state!=='dead').length<5){const a=rnd(0,6.28);spawnEnemy('bouncer',clamp(P.x+Math.sin(a)*7,-ARENA+2,ARENA-2),clamp(P.z+Math.cos(a)*7,-ARENA+2,ARENA-2))}if(SW){if(!P.mv){P.charge=1;tryNova()}}else if(!new URLSearchParams(location.search).has('nonova')&&!(P.stormT>0)&&!G.starCine){P.charge=1;tryNova()}},700)},1200)} // tlw preview
const SLOW=+new URLSearchParams(location.search).get('slow')||1; // dev: ?slow=.1 plays everything at 10% speed
const TOUCH=matchMedia('(pointer:coarse)').matches;
let FPS_MODE='auto';try{FPS_MODE=localStorage.getItem('gemArenaFpsMode')||'auto'}catch(e){} // auto = run as fast as the screen allows (120 on ProMotion), drop to 60 when it can't keep up / heats up
let FPS_CAP=FPS_MODE==='60'?60:0,fpsSlow=0;
function fpsAuto(real){if(FPS_MODE!=='auto'||FPS_CAP)return;if(real>1/80)fpsSlow+=real;else fpsSlow=Math.max(0,fpsSlow-real*.5);if(fpsSlow>4){FPS_CAP=60;fpsSlow=0}} // ~4s of frames slower than 80fps: settle at a steady 60
function setFps(m){FPS_MODE=m;FPS_CAP=m==='60'?60:0;fpsSlow=0;try{localStorage.setItem('gemArenaFpsMode',m)}catch(e){}}
// iOS Safari ignores user-scalable=no: block double-tap zoom and pinch zoom by hand
{let lastTE=0;document.addEventListener('touchend',e=>{const now=performance.now();if(now-lastTE<350&&!e.target.closest('input,select,textarea,label'))e.preventDefault();lastTE=now},{passive:false});
 for(const ev of['gesturestart','gesturechange','dblclick'])document.addEventListener(ev,e=>e.preventDefault(),{passive:false})}let acc0=0,frAvg=16,frN=0;
renderer.setAnimationLoop(()=>{let real=clock.getDelta();if(FPS_CAP){acc0+=real;if(acc0<1/FPS_CAP-.002)return;real=acc0;acc0=0}
  if(G.lvOpen>1&&G.paused)return;if(G.lvOpen)G.lvOpen++; // level-up card: keep the last frame on screen, skip the 3D+bloom render (the old frame stays on the canvas)
  if(!G.paused){frAvg+=(real*1000-frAvg)*.05;fpsAuto(real)}if(!G.paused&&++frN>90){frN=0;const np=frAvg>26?Math.max(PR_MIN,PR-.25):G.title&&frAvg<(FPS_CAP===60?15:9)&&PR<PR_MAX?Math.min(PR_MAX,PR+.25):PR;if(np!==PR){PR=np;renderer.setPixelRatio(PR);composer.setPixelRatio&&composer.setPixelRatio(PR);composer.setSize(VW(),VH())}}
  real=Math.min(real,.2)*SLOW;const nSub=Math.max(1,Math.ceil(real/.034)),t=clock.elapsedTime;let raw=real/nSub;
  for(let si=0;si<nSub;si++){const dt=(hitStop>0?raw*.06:raw)*(G.slowmo>0?.3:1);if(G.slowmo>0)G.slowmo-=raw;hitStop=Math.max(0,hitStop-raw);hsCD-=raw; // hit-stop: a short freeze on a solid hit, rate-limited
  if(!G.paused)step(dt,t,raw);else if(G.title&&si===0&&G.pick){tickFx(raw);hero.update(raw);hero2.update(raw);hero3.update(raw);hero3.g.visible=true;{const rx3=Math.cos(YAW),rz3=-Math.sin(YAW);hero3.g.position.set(P.x+rx3*3.3,0,P.z+rz3*3.3);hero3.g.rotation.y=YAW+.35;hero3.g.scale.setScalar(.9)}sword.visible=true;bow.visible=false;backSword.visible=backBow.visible=false;G.pk=Math.min(1,(G.pk||0)+raw/.8);const pe=PKE(),k2=clamp((G.pk-.3)/.5),rx=Math.cos(YAW),rz=-Math.sin(YAW);const ab=G.tCls==='bow';hero2.g.visible=ab||G.pk>.3;hero.g.visible=!ab||G.pk>.3;const sp=VW()<VH()?1.35:1.8; // portrait: heroes closer so neither is cut off at the screen edge
  if(ab){hero2.g.position.set(P.x+rx*sp*pe,0,P.z+rz*sp*pe);hero.g.position.set(P.x-rx*sp,7*(1-k2*k2),P.z-rz*sp)} // archer greeted you: it stays, the swordsman drops in on the left
  else{hero.g.position.set(P.x-rx*sp*pe,0,P.z-rz*sp*pe);hero2.g.position.set(P.x+rx*sp,7*(1-k2*k2),P.z+rz*sp)}
    for(const[h,c]of[[hero,'sword'],[hero2,'bow']]){const on=G.going!=null?G.goOn===c:G.clsHot&&G.cls===c,k=1-Math.exp(-10*raw);h.g.scale.setScalar(h.g.scale.x+((!G.clsHot?1:on?1.12:.88)-h.g.scale.x)*k);h.g.rotation.y=angLerp(h.g.rotation.y,c==='bow'&&on?YAW+Math.PI/2:c==='sword'&&on?YAW-Math.PI/2:YAW+(c==='sword'?-.15:.25)+Math.sin(t*.8+(c==='bow'?2:0))*.08,1-Math.exp(-8*raw));pickPose(h,c,on,t)}
    if(G.going!=null){G.going+=raw;const g=ease(clamp(G.going/.7)),me=G.cls==='bow'?hero2:hero,ot=me===hero?hero2:hero;me.g.position.x+=(P.x-me.g.position.x)*g;me.g.position.z+=(P.z-me.g.position.z)*g;me.g.scale.setScalar(1.12-.12*g);ot.g.scale.setScalar(.88*(1-g));me.g.rotation.y+=(YAW-me.g.rotation.y)*g;if(G.goEnd==null){const L=G.goOn==='sword'?[3.4,2.2]:[2.4,2.4],u=G.goOn?(t-(PK.t0||0))%L[0]:L[1];G.goEnd=Math.max(.7,G.goOn?L[1]-u:0)} // let a running pick animation finish before the arena takes over
      if(G.going>=G.goEnd){G.going=null;G.goOn=null;G.pickTo==='lobby'||G.pickTo==='modes'?pickDone():startGame()}}}
  else if(G.title&&si===0&&CTS.on){cutTick(raw)}else if(G.title&&si===0&&DL.on){dlgTick(raw,t)}else if(G.title&&si===0){hero2.g.visible=UI.scr==='landing';hero3.g.visible=UI.scr==='landing';hero.g.scale.setScalar(1);hero.update(raw);
    if(UI.scr==='landing'){const rx=Math.cos(YAW),rz=-Math.sin(YAW);hero2.g.position.set(P.x+rx*2.6,0,P.z+rz*2.6);hero2.g.rotation.y=YAW+Math.PI-(MENU_POSE==='C'?1.1:MENU_POSE==='B'?.75:.5);hero2.g.scale.setScalar(.9);hero2.update(raw);hero3.g.position.set(P.x-rx*2.6,0,P.z-rz*2.6);hero3.g.rotation.y=YAW+Math.PI+(MENU_POSE==='C'?1:MENU_POSE==='B'?.6:.35);hero3.g.scale.setScalar(.88);hero3.update(raw)}
    if(P.weapon==='sword'){const ar=armR.rotation,er=elR.rotation;armL.rotation.set(ar.x,-ar.y,-ar.z);elL.rotation.set(er.x,-er.y,-er.z);armR.rotation.set(0,0,armR.userData.s*.1);elR.rotation.set(-.12,0,0)}sword.visible=bow.visible=false;backSword.visible=P.weapon==='sword';backBow.visible=P.weapon==='bow';hero.g.position.set(P.x,0,P.z);hero.g.rotation.y=YAW+(['lobby','modes'].includes(UI.scr)?Math.PI:0)+Math.sin(t*.5)*.12;if(UI.scr==='modes'&&P.weapon==='sword'){armR.rotation.x=-.75;elR.rotation.x=-.3;sword.visible=true;backSword.visible=false}if(UI.scr==='landing'){hero.g.rotation.y=YAW+Math.PI+(MENU_POSE==='C'?.8:MENU_POSE==='B'?.3:-.25);pickPose(hero,'sword',true,t)}if(G.look){if(EVO.aura)EVO.aura.rotation.z+=raw*1.5;evoTick(t)}}}
  raw=real;if(G.intro<1)G.intro=Math.min(1,G.intro+raw/1.3);tickGems(t);GU.uT.value=t;motesTick(t);GU.uP.value.set(P.x,P.z);camStep(raw);xrayTick();burnTint(t);heatTint(t);statusFx(t,raw);bflush();ebFlush();composer.render();if(window.__arena&&__arena.onFrame)__arena.onFrame(renderer.domElement);drawNums(raw);drawEdges();
  hudT+=raw;if(hudT>.25){hudT=0;document.body.classList.toggle('sty',G.mode==='story');const pop=(el,v)=>{if(el.textContent!==String(v)){el.textContent=v;el.animate([{transform:'scale(1.45)'},{transform:'scale(1)'}],{duration:260,easing:'cubic-bezier(.2,.8,.2,1.4)'})}};pop($('killT'),G.kills);pop($('waveT'),G.mode==='story'?SS.i+1:G.wave);$('timeT').textContent=fmt(G.time);$('wbF').style.width=(G.wq?(G.wq-G.wl)/G.wq*100:(G.boss?0:100))+'%';{if(G.wl>0&&G.wsp>=G.wq&&!enemies.some(e=>e.wv===G.wave&&(e.state!=='dead'||e.finHeld)))G.wl=0;const t=G.mode==='story'?storyLabel():G.boss?'titan':G.wq?G.wl+' left':'';if($('wvL').textContent!==t)$('wvL').textContent=t}{const cdm={bolt:2.5,pulse:5.5-.75*U.pulse,meteor:6.5-(U.meteor-1),turret:12-1.5*(U.turret-1)},own=['orbit','bolt','pulse','meteor','turret'].filter(k=>U[k]),key=own.map(k=>k+U[k]).join(),box=$('skills');
  if(box.dataset.key!==key){box.dataset.key=key;box.innerHTML=own.map(k=>`<span class="sk" data-k="${k}" title="${UPS[k][0]} · lv ${U[k]}">${GEM_SVG}<svg viewBox="0 0 24 24">${SKI[k]}</svg><b>${U[k]}</b></span>`).join('')}
  box.querySelectorAll('.sk').forEach(el=>{const k=el.dataset.k;el.style.setProperty('--p',k==='orbit'?1:clamp(1-Math.max(0,SKT[k])/cdm[k]))})}$('nova').classList.toggle('full',P.charge>=1)}
  $('nova').style.setProperty('--p',P.charge.toFixed(3));document.querySelectorAll('#acts .act').forEach(b=>{const k=b.dataset.k,mx=(P.acdMax&&P.acdMax[k])||1;b.style.setProperty('--p',1-(P.acd[k]||0)/mx);b.classList.toggle('off',clsOf(k)!==P.weapon)});/* every frame so the ring fills smoothly */});
addEventListener('stagechange',()=>{camera.aspect=VW()/VH();camera.updateProjectionMatrix();renderer.setSize(VW(),VH());composer.setSize(VW(),VH())});
// phones: the thumb buttons live on the page (the HUD's blur would trap position:fixed children)
const PHONE=matchMedia('(pointer:coarse),(max-width:760px)');
function placeControls(){const t=PHONE.matches?$('stage'):$('hud');for(const id of['acts','roll','nova'])t.appendChild($(id))}
placeControls();PHONE.addEventListener('change',placeControls);
// ===== demo mode (?demo=<catalog item>): looping showcase for the catalog page; hero cannot die, dummies stand still =====
const DEMO=new URLSearchParams(location.search).get('demo')||(new URLSearchParams(location.search).has('train')?'train':null),DM={};
const roll1=()=>{P.rollCD=0;tryRoll()},ult=()=>{P.charge=1;tryNova()};
const DEMOS={'auto attack + auto aim':{},'auto element':{mix:1},'roll':{every:[1.1,roll1],move:1},'sword':{},'bow':{w:'bow',far:1},
  'fire → burn':{el:'fire',dEl:'nature'},'water → chill / freeze':{el:'water',dEl:'fire'},'nature → root + heal':{el:'nature',dEl:'water'},'weak / resist':{el:'fire',mix:1},
  'gem nova':{every:[2.6,ult],dummies:6},'starfall':{w:'bow',every:[3.2,ult],dummies:6,far:1},
  'crystal dash':{active:'dashs'},'shard whirl':{active:'whirl'},'gem quake':{active:'quake'},'x slash (new)':{active:'xslash'},'x slash':{active:'xslash'},'x mark':{active:'xmark',dummies:5},'triple x':{active:'triplex',far:1,dummies:4},'crescent rush':{active:'rush'},'rising moon':{active:'rising',dummies:4},'prism step':{active:'blink',dummies:5,spread:1},'moon cleave':{active:'cleave',far:1,dummies:4},
  'prism orbit':{U:{orbit:2},dummies:4},'chain spark':{U:{bolt:2},dummies:5},'frost pulse':{U:{pulse:2},dummies:4},'gem meteor':{U:{meteor:2},dummies:4},'crystal turret':{U:{turret:1},dummies:4},
  'sharper gems':{U:{dmg:3}},'quick hands':{U:{speed:3}},'split arrow':{w:'bow',U:{multi:2},far:1},'piercing arrows':{w:'bow',U:{pierce:2},far:1,dummies:5},'wide slash':{U:{arc:2}},'whirlwind':{U:{spin:1}},
  'hardened core':{},'light step':{U:{move:3},move:1},'facet crit':{U:{crit:5}},'elemental mastery':{U:{status:1},el:'water',dEl:'fire'},'gem magnet':{U:{magnet:2},drops:1,dummies:0},'nimble':{U:{roll:2},every:[.7,roll1],move:1},'nova core':{every:[2.6,ult]},
  'heal gem':{drops:1,dummies:0},'xp gems':{rock:1,dummies:0},'power / haste / shield':{rock:1,dummies:0},
  'evolution':{evo:1},'train':{train:1,dummies:5},'combo + streak callouts':{dummies:5},'hit-stop + screen shake':{},'roll afterimage':{every:[1,roll1],move:1,dummies:0},'bloom glow':{U:{orbit:2}},
  'shard':{enemy:'shard'},'bouncer':{enemy:'bouncer'},'spitter':{enemy:'spitter'},'golem':{enemy:'golem'},'ram':{enemy:'ram'},'prism mage':{enemy:'mage'},'gem titan':{enemy:'titan'},
  'wave scaling':{},'elite':{elite:1},'element on death':{deaths:1,dummies:4},'swarm wave':{swarm:1,dummies:0},'gold rush':{gold:1,dummies:4},'elements':{mix:1}};
function placeRocksAt(x,z){placeRocks(true);rocks.slice(1).forEach(r=>scene.remove(r.g));rocks=rocks.slice(0,1);if(rocks[0]){rocks[0].x=x;rocks[0].z=z;rocks[0].rise=0}}
function runDemo(id){reset(true);document.body.classList.add('demo');document.body.classList.remove('titling');$('title').style.display='none';G.title=false;G.demo=true;
  rocks.forEach(r=>scene.remove(r.g));rocks=[];const S=DEMOS[id]||{};Object.assign(DM,{S,t:0,ev:1.2,sp:0,ac:1.4,dr:0,sw:0});P.x=0;P.z=0;P.face=-2.356;
  setWeapon(S.w||'sword');setElMode(S.el||'auto');Object.assign(U,S.U||{});if(S.active){U[S.active]=2;P.slots=[S.active];renderActs()}
  if(S.active||S.train||(S.every&&!S.move)||(S.U&&['orbit','bolt','pulse','meteor','turret'].some(k=>S.U[k])))G.noAttack=true;S.showcase=G.noAttack&&!S.enemy;
  if(S.evo){P.lv=12;applyEvolve(12,true)}if(S.gold)G.event={type:'gold',t:1e9};
  if(S.enemy){G.noAttack=true;if(S.enemy==='titan'){spawnEnemy('titan',-6.5,-6.5);const e=enemies[enemies.length-1];G.boss=e;e.cd=1.5;$('boss').style.display='flex'}
    else{const dd=S.enemy==='spitter'||S.enemy==='ram'?8:6;spawnEnemy(S.enemy,-.707*dd,-.707*dd,'fire');if(S.enemy==='mage')for(const o of[-1,1])spawnEnemy('bouncer',-3.2+o*1.6,-3.2-o*1.6,'water')}}}
function demoTick(dt){const S=DM.S;if(!S)return;DM.t+=dt;if(P.hp<P.max*.5)P.hp=P.max;
  const alive=enemies.filter(e=>e.state!=='dead').length,want=S.dummies??(S.enemy?0:3);
  if(!S.enemy&&!S.swarm&&alive<want&&(DM.sp-=dt)<=0){DM.sp=.45;const a=-2.356+rnd(-.9,.9),d=S.far?rnd(7,9):rnd(3.5,5.5),el=S.dEl&&!S.mix?S.dEl:ELS[Math.floor(Math.random()*3)];
    spawnEnemy(S.deaths?'bouncer':'shard',Math.sin(a)*d,Math.cos(a)*d,el,{elite:!!S.elite});const e=enemies[enemies.length-1];e.sp=.3;e.cd=1e9;if(S.showcase){e.max*=3;e.hp=e.ghost=e.max}if(S.deaths){e.hp=e.max=1;e.ghost=1}}
  if(!S.move&&!S.train&&!(P.xT>0)&&!(P.dashT>0)&&!(P.roll>0)){const k=Math.min(1,dt*2.5);P.x+=(0-P.x)*k;P.z+=(0-P.z)*k}
  if(S.every&&(DM.ev-=dt)<=0){DM.ev=S.every[0];S.every[1]()}
  if(S.active){P.acd[S.active]=0;const near=nearestFrom(P.x,P.z,20);if((DM.ac-=dt)<=0&&near){DM.ac=2;P.tgt=near;P.face=Math.atan2(near.x-P.x,near.z-P.z);castActive(S.active)}}
  if(S.train){}
  else if(G.noAttack&&!S.enemy){const near=nearestFrom(P.x,P.z,20);if(near&&!(P.xT>0)&&!(P.dashT>0)&&!(P.whirlT>0))P.face=angLerp(P.face,Math.atan2(near.x-P.x,near.z-P.z),Math.min(1,dt*8))}
  if(S.move){const a=DM.t*1.1;joy.x=Math.cos(a)*.75;joy.y=Math.sin(a)*.75}
  if(S.rock&&!rocks.length)placeRocksAt(-2.2,-2.2);
  if(S.drops&&(DM.dr-=dt)<=0){DM.dr=1.6;P.hp=P.max-30;spawnDrop(-3.5+rnd(-2,2),-3.5+rnd(-2,2))}
  if(S.enemy==='mage')for(const e of enemies)if(e.type==='bouncer'&&e.hp>e.max*.5&&Math.random()<dt*.6){e.hp=Math.round(e.max*.3)}
  if(S.swarm&&alive<3&&(DM.sw-=dt)<=0){DM.sw=2;for(let i=0;i<12;i++){const a=i/12*Math.PI*2;spawnEnemy('shard',P.x+Math.cos(a)*9,P.z+Math.sin(a)*9,undefined,{mini:true})}toast('swarm <b>wave</b>')}
  if(S.enemy&&!enemies.some(e=>e.state!=='dead'))runDemo(DEMO)}
// ===== training ground (?train): pick a sword skill, left click performs it toward the mouse; dummies stand still and respawn =====
const TR={k:'basic',mx:0,mz:-3,get x(){return this.mx},get z(){return this.mz}},TSK=[['basic','basic swing'],['wide','wide slash'],['whirlwind','whirlwind'],['dashs','crystal dash'],['whirl','shard whirl'],['quake','gem quake'],['xslash','x slash'],
  ['xmark','x mark'],['triplex','triple x'],['rush','crescent rush'],['rising','rising moon'],['blink','prism step'],['cleave','moon cleave']];
function trainUI(){document.body.classList.add('training');P.aimPt=TR;const bar=document.createElement('div');bar.id='trainBar';bar.className='panel';
  bar.innerHTML=TSK.map(([k,n],i)=>`<button data-k="${k}" class="${k===TR.k?'on':''}">${n}</button>`).join('')+`<button id="trSet">settings</button>`;$('stage').appendChild(bar);
  const sel=k=>{TR.k=k;bar.querySelectorAll('[data-k]').forEach(b=>b.classList.toggle('on',b.dataset.k===k))};
  bar.addEventListener('pointerdown',e=>{e.stopPropagation();const b=e.target.closest('button');if(!b)return;audio();if(b.dataset.k)sel(b.dataset.k);else if(b.id==='trSet')openSettings()});
  addEventListener('wheel',e=>{const i=TSK.findIndex(t=>t[0]===TR.k),j=(i+(e.deltaY>0?1:-1)+TSK.length)%TSK.length;sel(TSK[j][0])},{passive:true});
  report();
  const ray=new THREE.Raycaster(),gp=new THREE.Plane(new THREE.Vector3(0,1,0),0),hit=new THREE.Vector3(),ndc=new THREE.Vector2();
  const aimAt=e=>{const s=toStage(e);ndc.set(s.x/VW()*2-1,-(s.y/VH())*2+1);ray.setFromCamera(ndc,camera);if(ray.ray.intersectPlane(gp,hit)){TR.mx=hit.x;TR.mz=hit.z}};
  addEventListener('pointermove',aimAt);
  renderer.domElement.addEventListener('pointerdown',e=>{if(e.button!==0)return;audio();aimAt(e);trainCast()})}
function report(){try{parent.postMessage({gemSnd:sndPick,gemHp:HP_STYLES[HPS]},'*')}catch(e){}}
function trainCast(){if(!P.alive||G.paused||P.mv||P.xT>0||P.dashT>0||P.whirlT>0||P.quakeT>0||P.atkT>=0||P.roll>0)return;
  P.face=Math.atan2(TR.mx-P.x,TR.mz-P.z);const tg={x:TR.mx,z:TR.mz,state:'aim',T:{r:0}};P.tgt=tg; // exactly where the mouse points
  const k=TR.k;U.arc=k==='wide'?2:0;U.spin=k==='whirlwind'?1:0;
  if(k==='basic'||k==='wide'||k==='whirlwind'){if(k==='whirlwind')P.swings=2;P.atkT=0;P.fired=false;P.atkTgt=tg;P.p0=poseRead();P.bk=P.swings%3===1;sfx('swing');return}
  U[k]=Math.max(U[k]||0,2);P.acd[k]=0;castActive(k)}
// shader warm-up: build one of every effect, draw them once off-screen, throw them away. A shader compiled mid-fight froze prism step for ~1s.
(function warmUp(){const n0=scene.children.length,f0=fx.length,s0=shards.length,h0=hazards.length;
  try{afterimage();slashFx(false,.3,1,-1);slashFx(true);ringFx(0,0,0xffffff,.3,1,.3);for(const el of ELS)trail(0,1,0,el);xProj(0,0,0,1,P.el,1);cWave(0,0,0,1,P.el,1);novaWave(P.el,1);for(const[g2,m2]of[[quakeG,ARROW_M[P.el]],[shardG,shardMat(ECOL.fire.shard)],[dropG,dropM],[xpG,xpM],[barG,barMat('fire',false)],[burstG,burstMat('fire')]]){const q=new THREE.Mesh(g2,m2);q.castShadow=true;scene.add(q)}for(const el of ELS)deathFx({T:{size:1},el,x:0,z:0,dm:1});bflush();const wb=ebMake(tGeo.shard,EB_M,1),wd=ebMake(tGeo.shard,EB_D,1);wb.im.count=wd.im.count=1}catch(e){console.warn('warmUp',e)}
  // draw it all once into a hidden 64px target: the browser only finishes linking a shader (and its shadow pass) on its first real draw
  camStep(.016);renderer.compile(scene,camera);const rt=new THREE.WebGLRenderTarget(64,64);renderer.setRenderTarget(rt);renderer.render(scene,camera);renderer.setRenderTarget(null);rt.dispose();for(const o of scene.children.slice(n0))scene.remove(o);fx=fx.slice(0,f0);shards=shards.slice(0,s0);hazards=hazards.slice(0,h0);bclear()})();
if(DEMO){runDemo(DEMO);if(DM.S&&DM.S.train)trainUI()}
else{let r=null;try{r=sessionStorage.getItem('gaResume');sessionStorage.removeItem('gaResume')}catch(e){}enterMenus();SCR.go(r==='lobby'?'lobby':'landing')}
if(new URLSearchParams(location.search).has('dev'))window.__g={spawnEnemy,P,U,G,hero,hero2,bow2,get fx(){return fx},get rocks(){return rocks},get enemies(){return enemies},get rocks(){return rocks},hitRock,killEnemy,pickClass,choose,castActive,gainXp};
{const q=new URLSearchParams(location.search),L=+q.get('look');if(L&&!DEMO){G.look=true;document.body.classList.add('look');$('title').style.display='none';P.lv=L;applyEvolve(L,true);setWeapon(q.get('w')||'sword')}}
document.documentElement.classList.remove('boot');document.body.classList.add('ready');
window.__arena={story:{SS,DL,STAGES,storyPlay,storyWin,storyNext,playDialogue,dlgNext,dlgEnd,openStory,showStoryResults},hurtPlayer,UI,SCR,SV,P,G,U,spawnEnemy,startGame,togglePause,spawnBoss,gainXp,tryNova,castActive,pose:{poseOn,samp,SK_T,MV_T,blinkTL,GUARD,CUT,TL,sword},snd:{SND,SFILES},renderer,get enemies(){return enemies},get rocks(){return rocks},hitRock,killEnemy,get arrows(){return arrows},setWeapon,setElMode,hero};
