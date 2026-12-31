'use strict';
let BOWARM=null;
// ================= input =================
const keys=new Set();
addEventListener('keydown',e=>{if(e.metaKey||e.ctrlKey||e.key==='Meta'||e.key==='Control'){keys.clear();return}if(e.target.closest&&e.target.closest('textarea'))return;audio();if(G.title){if(G.pick){pickKey(e);return}SCR.key(e);return}if(e.code==='Tab'){e.preventDefault();if(G.mode!=='royale')toggleMe();return} /* the stats sheet talks about waves */if($('me').classList.contains('on')){if(e.code==='Escape')closeMe();return}if((!P.alive||G.mode==='royale'&&BR.over)&&e.code==='Escape'&&$('over').style.display==='grid'){toLobby();return}if(e.code==='Escape'||e.code==='KeyP'){togglePause();return}if($('pause').style.display==='grid')return;if(G.paused&&$('lvl').style.display==='grid'){const i=['Digit1','Digit2','Digit3'].indexOf(e.code);if(i>=0){const b=$('cards').children[i];if(b)choose(b.dataset.u)}return}keys.add(e.code);
  
  if(e.code==='KeyB'&&G.mode==='royale'&&!e.repeat){brSetAuto(!BR.auto);return}
  if(solActive()&&(e.code==='KeyQ'||e.code==='KeyE'||e.code==='KeyR')){
    const sk=e.code==='KeyR'?P.slots[1]:P.slots[0];if(!e.repeat&&sk)supportCast(sk);
    return;
  }
  if((veyaActive()||rookActive()||kitOn())&&e.code==='KeyQ'&&!e.repeat&&P.alive&&P.slots[0]){castActive(P.slots[0]);return}
  if(e.code==='Space'){tryRoll();e.preventDefault()}if(e.code==='KeyF')tryNova();{const si=['KeyE','KeyR','KeyC','KeyX','KeyV','KeyG'].indexOf(e.code);if(si>=0&&P.alive&&P.slots[si])castActive(P.slots[si])}if(e.code==='KeyM')setMute(!muted);
  if((!P.alive||G.mode==='royale'&&BR.over)&&(e.code==='Enter'||e.code==='KeyR')&&$('over').style.display==='grid')$('again').click();
  if(e.code.startsWith('Arrow'))e.preventDefault()});
// macOS drops the keyup of any key released while Cmd is held, so a held W would stay stuck: clear on Cmd/Ctrl, on blur, on tab hide
addEventListener('keyup',e=>{keys.delete(e.code);if(e.key==='Meta'||e.key==='Control'||e.metaKey)keys.clear()});addEventListener('blur',()=>keys.clear());document.addEventListener('visibilitychange',()=>{if(document.hidden)keys.clear()});addEventListener('contextmenu',()=>keys.clear());
addEventListener('pointerdown',()=>audio(),{once:true});
const joy={x:0,y:0},joyEl=$('joy'),knob=joyEl.querySelector('span');let joyId=null;
const joyC={x:0,y:0};
function joyMove(e){const s=toStage(e);let dx=s.x-joyC.x,dy=s.y-joyC.y;const m=Math.hypot(dx,dy);if(m>44){dx*=44/m;dy*=44/m}knob.style.transform=`translate(${dx}px,${dy}px)`;joy.x=dx/44;joy.y=-dy/44}
const probe=$('salProbe'),joyOk=()=>getComputedStyle(joyEl).display!=='none'&&!G.title&&!G.paused&&!G.demo&&P.alive&&$('lvl').style.display!=='grid'&&$('pause').style.display!=='grid';
addEventListener('pointerdown',e=>{if(joyId!==null||!joyOk())return;const s0=toStage(e);if(s0.x<probe.offsetWidth+8||s0.x>VW()*.45)return; // floating stick: left zone only, clear of the notch
  if(e.target.closest('button,.panel,.rb,.ib,#skills,#stats,#mm,#hud,#pz,#snd,#stB,#acts,#roll,#nova,#me,#cards'))return;
  e.stopImmediatePropagation();e.preventDefault();joyId=e.pointerId;joyC.x=s0.x;joyC.y=s0.y;joyEl.style.left=(s0.x-72)+'px';joyEl.style.top=(s0.y-72)+'px';joyEl.style.bottom='auto';joyEl.classList.add('on');document.body.classList.add('joyOn');joyMove(e)},true);
addEventListener('pointermove',e=>{if(e.pointerId===joyId)joyMove(e)});
const joyEnd=e=>{if(e.pointerId!==joyId)return;joyId=null;joy.x=joy.y=0;knob.style.transform='';joyEl.classList.remove('on');document.body.classList.remove('joyOn')};
addEventListener('pointerup',joyEnd);addEventListener('pointercancel',joyEnd);

let YAW=Math.PI/4;const SLOWER=1.3; /* every monster tell lasts this much longer: time to read it and react */
const POUNCE=5,STALK=3.6,LOCK=.2; // monster melee: pounce from this far, circle at this distance, aim locks this long before the lunge
const PKE=()=>ease(clamp(G.pk||0)),PITCH=.86,camT=new THREE.Vector3(),camDist=()=>G.look?7.5:G.demo?(VW()<VH()?24:17):G.title?(VW()<VH()?19+PKE():14-4*PKE()+(shortStage()?3.2*PKE():0)):(VW()<VH()?(APP?44:34):24)*(G.mode==='royale'?royaleZoom():1)*(1+.22*(G.eagleZ||0))*(G.intro<1?(G.intro0??.42)+(1-(G.intro0??.42))*ease(G.intro):1);
const ONE=new THREE.Vector3(1,1,1),GRIP=new THREE.Vector3(),GRIP2=new THREE.Vector3();

// ================= update =================
// ---- target highlight: gold ground ring on who you're hitting; tap/click an enemy to lock it (chevron above it) ----
const TM=(()=>{const g=new THREE.Group(),mk=(o)=>new THREE.MeshBasicMaterial({color:0xf0506b,transparent:true,opacity:o,depthWrite:false}); // depth-tested so the hero/enemies stand in front of it
  const ring=new THREE.Mesh(new THREE.RingGeometry(.86,1,48),mk(.6));ring.rotation.x=-Math.PI/2;g.add(ring);
  const ticks=new THREE.Group();for(let i=0;i<4;i++){const t=new THREE.Mesh(new THREE.CircleGeometry(.2,3),mk(.9));t.rotation.x=-Math.PI/2;const a=i*Math.PI/2;t.position.set(Math.sin(a)*1.22,0,Math.cos(a)*1.22);t.rotation.z=-a-Math.PI/2;ticks.add(t)}g.add(ticks);
  const chev=new THREE.Mesh(new THREE.ConeGeometry(.32,.6,4),gemMat('#ff8a9e','#b3123a',1.4));chev.rotation.x=Math.PI;
  g.renderOrder=chev.renderOrder=5;g.traverse(o=>o.renderOrder=5);g.visible=chev.visible=false;scene.add(g);scene.add(chev);return{g,ring,ticks,chev,t:0}})();
function tgtMark(dt){bossOutlineTick(TM.t);const e=P.lock||(P.tgt&&(enemies.includes(P.tgt)||rocks.includes(P.tgt))?P.tgt:null); // enemies and gem rocksTM.t+=dt;
  if(!e||!P.alive||e.pose||G.title||G.starCine){TM.g.visible=TM.chev.visible=false;return}const L=e===P.lock,r=e.T.r*1.3+.4,pu=L?1+.06*Math.sin(TM.t*6):1;
  TM.g.visible=true;TM.g.position.set(e.x,.22,e.z);TM.g.scale.setScalar(r*pu);TM.ticks.rotation.y=TM.t*(L?1.6:.8);TM.ticks.visible=true;
  TM.ring.material.opacity=L?.95:.85;TM.ring.material.color.setHex(L?0xff3b5c:0xf0506b);
  TM.chev.visible=true;{const s=e.T.boss?1.9:1;TM.chev.position.set(e.x,(e.isRock?2.75*e.sz-2.4*(1-e.rise):e.T.size*1.2+.6)+(e.T.boss?1.2:1.1)+.18*Math.sin(TM.t*5),e.z);TM.chev.scale.setScalar(s);TM.chev.rotation.y=TM.t*2}}
{const v=new THREE.Vector3();renderer.domElement.addEventListener('pointerdown',ev=>{if(G.title||G.paused||G.demo||document.body.classList.contains('training')||!P.alive||G.mode==='royale')return; /* royale: no lock, a tap could give away someone in a bush */
  const R={left:0,top:0,width:VW(),height:VH()},es=toStage(ev);let b=null,bd=1e9;
  for(const e of [...enemies,...rocks]){if(e.state==='dead'||e.state==='spawn')continue;if(e.isRock)e.T.size=e.T.size||1.1*e.sz;const h=e.T.size*(e.T.boss?.9:.6);v.set(e.x,h,e.z).project(camera);
    const sx=(v.x+1)/2*R.width+R.left,sy=(1-v.y)/2*R.height+R.top,d=Math.hypot(sx-es.x,sy-es.y),lim=Math.max(44,e.T.size*(e.T.boss?42:36)*(24/camera.position.distanceTo(camT)));
    if(d<lim&&d<bd){bd=d;b=e}}
  if(b){P.lock=P.lock===b?null:b;if(P.lock){sfx('swing');ringFx(b.x,b.z,0xff3b5c,.3,b.T.r*1.6+.6,.35,.7)}}else P.lock=null})}
function step(dt,t,raw=dt){teamTick(dt,raw);if(typeof veyaTick==='function')veyaTick(dt,raw,t);if(typeof rookTick==='function')rookTick(dt,raw,t);kitTick(dt,raw,t);if(G.demo)demoTick(dt);if(KAEL)kaelTick(dt,raw);else if(KA.lanes.length||KA.cracks.length)kaelFx(raw);if(ACAD.on)academyColl();if(G.mode==='story'||G.mode==='royale'){G.pendingLv=0;document.body.classList.add('nolv')}else if(!LAB)document.body.classList.remove('nolv');
  if((P.alive||MP.on)&&!G.demo)G.time+=raw;if(G.mode==='story')storyTick();
  /* waves (skipped in royale mode, which uses shrinking zone + rival heroes) */
  if(G.mode!=='royale'&&P.alive&&!G.demo&&!G.boss&&G.wl<=0&&!G.title&&!(NAV&&NAV.hold)){G.wnext=(G.wnext??.5)-raw;if(G.wnext<=0){G.wnext=null;G.mode==='story'?storyNext():startWave(G.wave+1)}}
  if(G.mode!=='royale'&&G.wGo){const w=G.wGo;G.wGo=0;placeRocks();if(G.mode==='story')storyGo();else if(w%10===0)spawnBoss();
    else if(w%3===0){if(Math.random()<.5){G.event={type:'gold',t:20};toast('gold <b>rush</b>');sfx('levelUp')}
      else{toast('swarm <b>wave</b>');sfx('roar');for(let i=0;i<12&&G.wsp<G.wq;i++){const a=i/12*Math.PI*2;spawnEnemy('shard',clamp(P.x+Math.cos(a)*12,-ARENA+1,ARENA-1),clamp(P.z+Math.sin(a)*12,-ARENA+1,ARENA-1),undefined,{mini:true});waveTag()}}}
    else sfx('wave')}
  if(G.event){G.event.t-=dt;if(G.event.t<=0)G.event=null}
  if(G.mode!=='royale'&&P.alive&&!G.demo){G.spawnT-=dt;if(G.spawnT<=0){G.spawnT=APP?Math.max(.22,.4-G.wave*.01):Math.max(.3,.8-G.wave*.02);const cap=G.mode==='story'||G.boss||G.wsp>=G.wq?0:Math.min(APP?8+G.wave:5+Math.floor(G.wave/3),APP?18:10,enemies.length+G.wq-G.wsp);
    let n=enemies.length<cap?(APP?Math.min(2,cap-enemies.length):1+(Math.random()<.5?1:0)):0;
    for(let i=0;i<n;i++){let x=0,z=0;for(let k=0;k<12;k++){if(APP){const q=rnd(0,6.28),d=rnd(14,22);x=clamp(P.x+Math.sin(q)*d,-ARENA+2,ARENA-2);z=clamp(P.z+Math.cos(q)*d,-ARENA+2,ARENA-2)}else{x=rnd(-1,1)*(ARENA-2);z=rnd(-1,1)*(ARENA-2)}if(Math.hypot(x-P.x,z-P.z)>8)break}
      const r=Math.random(),ty=G.wave>=2&&r<.1+G.wave*.025?'golem':G.wave>=2&&r<.28?'spitter':G.wave>=3&&r<.38?'ram':G.wave>=3&&r<.46?'mage':G.wave>=4&&r<.56?'caster':r<.66?'bouncer':'shard';
      const fast=(ty==='shard'||ty==='bouncer')&&G.wave>=2&&Math.random()<Math.min(.22,.06+.02*G.wave);
      if(fast&&G.wave>=5&&Math.random()<.2){const el=ELS[Math.floor(Math.random()*3)];for(let j=0;j<3&&G.wsp<G.wq;j++){spawnEnemy('shard',clamp(x+rnd(-1.5,1.5),-ARENA+2,ARENA-2),clamp(z+rnd(-1.5,1.5),-ARENA+2,ARENA-2),el,{fast:true});waveTag()}}
      else{spawnEnemy(ty,x,z,undefined,{fast});waveTag()}}}}

  /* ---- player movement ---- */
  let ix=0,iz=0;
  if(P.alive&&!(P.stormT>1.2||(G.starCine&&G.starCine.t<1.25))){ix=(keys.has('KeyD')||keys.has('ArrowRight')?1:0)-(keys.has('KeyA')||keys.has('ArrowLeft')?1:0)+joy.x;iz=(keys.has('KeyW')||keys.has('ArrowUp')?1:0)-(keys.has('KeyS')||keys.has('ArrowDown')?1:0)+joy.y}
  if(G.mode==='royale'&&Math.hypot(ix,iz)<.05){const bi=royaleAuto(dt);if(bi){ix=bi.ix;iz=bi.iz}}
  const il=Math.hypot(ix,iz);if(il>1){ix/=il;iz/=il}
  const s=Math.sin(YAW),c=Math.cos(YAW),SP=moveSP(),k=1-Math.exp(-14*raw*(G.mode==='royale'?royaleGrip(P):1));P.wx=ix*c-iz*s;P.wz=-ix*s-iz*c;
  P.vx+=((ix*c-iz*s)*SP-P.vx)*k;P.vz+=((-ix*s-iz*c)*SP-P.vz)*k;
  P.kx*=Math.exp(-9*raw);P.kz*=Math.exp(-9*raw);
  let mx=P.vx+P.kx,mz=P.vz+P.kz;if(P.roll>0){mx=P.rdx*(P.rsp||12);mz=P.rdz*(P.rsp||12)}if(P.whirlT>0){const w=(G.mode==='royale'?KL_CFG.whirlSpd:.75)*(P.whirlVar?.8:1);mx*=w;mz*=w}if(P.dashT>0){const go=P.dashT<=.28?24:0;mx=P.ddx*go;mz=P.ddz*go}if(P.xT>0){const xa=.7-P.xT;const v2=xa<.45?6.5:0;mx=P.xdx*v2;mz=P.xdz*v2}if(P.mv&&P.mv.k==='kpoke'){if(Math.hypot(mx,mz)>.5){if(P.mv.t>.2)P.mv=null /* stick held: the thrust cancels into running once it has landed */}else{mx=P.mv.vx;mz=P.mv.vz}}else if(P.mv&&P.mv.k!=='triplex'){mx=P.mv.vx;mz=P.mv.vz}  /* triple x: you keep moving (Charlie 2026-12-02) */
  P.lockT=Math.max(0,(P.lockT||0)-raw);if(heroLocked(true)||(typeof RK!=='undefined'&&RK.dash)||kitDash()){P.vx=P.vz=P.kx=P.kz=0;if(!(P.mv&&P.mv.k==='kstab'&&!(SS.end))){mx=mz=0}} /* rooted for the ultimate and for a stage's last hit */
  P.x=clamp(P.x+mx*raw,-ARENA+.6,ARENA-.6);P.z=clamp(P.z+mz*raw,-ARENA+.6,ARENA-.6);if(NAV)navClamp(P,.6);if(G.mode==='royale')royaleCollide(P,.55);
  if(P.roll<=0&&P.dashT<=0)for(const e of enemies){if(e.state==='spawn'||e.hopY>.5)continue;const dx=P.x-e.x,dz=P.z-e.z,d=Math.hypot(dx,dz),m=e.T.r+.5;if(d<m&&d>1e-4){P.x=e.x+dx/d*m;P.z=e.z+dz/d*m}}
  for(const r of rocks){const dx=P.x-r.x,dz=P.z-r.z,d=Math.hypot(dx,dz),m=r.T.r+.5;if(d<m&&d>1e-4){P.x=r.x+dx/d*m;P.z=r.z+dz/d*m}}
  if(NAV?.lair)navClamp(P,.6);
  P.inv=Math.max(0,P.inv-raw);P.hurtT=Math.max(0,P.hurtT-raw);P.roll=Math.max(0,P.roll-raw);P.dashT=Math.max(0,P.dashT-raw);P.whirlT=Math.max(0,P.whirlT-raw);P.quakeT=Math.max(0,P.quakeT-raw);P.xT=Math.max(0,(P.xT||0)-raw);for(const k in P.acd)P.acd[k]=Math.max(0,P.acd[k]-raw);
  if(P.rollCD>0){P.rollCD-=raw;$('roll').style.setProperty('--p',1-Math.max(P.rollCD,0)/P.rollMax);if(P.rollCD<=0)$('roll').classList.add('ready')}
  // the ultimate no longer fills with time: only landing basic attacks and skills charges it (see ultGain)
  bowGlow.visible=!!P.tumble;if(P.tumble)BOWGLOW_M.opacity=.45+.3*Math.sin(t*12);
  if(P.tumble&&P.alive&&Math.random()<raw*34)ember(P.x+rnd(-.45,.45),rnd(.3,1.9),P.z+rnd(-.45,.45)); // tumble shot charged: embers, heat wisps, a pulsing gold ring
  if(P.tumble&&P.alive&&Math.random()<raw*14)trail(P.x+rnd(-.3,.3),rnd(.8,2.2),P.z+rnd(-.3,.3),'gold',.45,1.3);
  {if(!HEAT_R){HEAT_R=new THREE.Mesh(ringG,new THREE.MeshBasicMaterial({color:0xffb347,transparent:true,opacity:0,blending:THREE.AdditiveBlending,depthWrite:false,depthTest:false}));HEAT_R.renderOrder=4;HEAT_R.rotation.x=-Math.PI/2;scene.add(HEAT_R)}
   const on=P.tumble&&P.alive&&!G.title;HEAT_R.visible=on;if(on){const k=(t*1.6)%1;HEAT_R.position.set(P.x,.25,P.z);HEAT_R.scale.setScalar(.8+1.4*k);HEAT_R.material.opacity=.9*(1-k)}}
  if(P.burn>0){P.burn-=raw;P.burnTick-=raw;if(P.alive){for(let i=0;i<2;i++)if(Math.random()<raw*30)ember(P.x+rnd(-.45,.45),rnd(.3,2),P.z+rnd(-.45,.45));if(Math.random()<raw*18)trail(P.x+rnd(-.4,.4),rnd(.2,1.6),P.z+rnd(-.4,.4),'fire',.4,1.3);P.burnRing=(P.burnRing||0)-raw;if(P.burnRing<=0){P.burnRing=.3;ringFx(P.x,P.z,0xff7a45,.5,1.1,.35,.55)}} // burning: embers rise off the hero
    if(P.burnTick<=0&&P.alive){P.burnTick=.5;const bd=teamAbsorb(P.burnDmg||3);P.hp=Math.max(1,P.hp-bd);hpGhostWait=.3;if(bd>0)popNum(P.x,2.4,P.z,'-'+bd,'dot',EL.fire.c);renderHp();
      ringFx(P.x,P.z,0xff7a45,.4,1.3,.3,.7);for(let i=0;i<5;i++)ember(P.x+rnd(-.5,.5),rnd(.3,1.4),P.z+rnd(-.5,.5));burnV.animate([{opacity:.85},{opacity:.35}],{duration:450,easing:'ease-out',fill:'forwards'})}}
  burnV.style.display=P.burn>0&&P.alive?'block':'none';
  if(P.chill>0)P.chill-=raw;setStatusChips();
  if(P.comboT>0){P.comboT-=raw;$('combo').style.setProperty('--ct',Math.max(0,P.comboT/2.6));if(P.comboT<=0){G.best=Math.max(G.best,P.combo);P.combo=0;showCombo()}}else G.best=Math.max(G.best,P.combo);
  const moving=Math.hypot(P.vx,P.vz)>.6;
  // white chunk on the HP bar drains after a beat
  if(hpGhostWait>0)hpGhostWait-=dt;else if(hpGhost>P.hp){hpGhost=Math.max(P.hp,hpGhost-P.max*.9*dt);renderHp()}
  lowHealth(dt,raw);

  // ---- auto target + element + attack (no pull toward the target) ----
  const W=WEAP[P.weapon],RNG=(solActive()&&G.mode!=='royale'?2.8:veyaActive()&&G.mode!=='royale'?VY_CFG.range:rookActive()&&G.mode!=='royale'?RK_CFG.range:kitOn()?kitOn().range():rangeOf());let best=null,bd=1e9;
  for(const e of enemies){if(e.state==='spawn'||e.state==='dead')continue;if(G.mode==='royale'&&!royaleCanTarget(e))continue;const d=Math.hypot(e.x-P.x,e.z-P.z)-e.T.r;if(d<RNG&&d<bd){bd=d;best=e}}
  {let mg=null,md=1e9;for(const e of enemies){if(!e.T.mage||e.state==='spawn'||e.state==='dead')continue;if(G.mode==='royale'&&!royaleCanTarget(e))continue;const d=Math.hypot(e.x-P.x,e.z-P.z)-e.T.r;if(d<RNG&&d<md){md=d;mg=e}}if(mg)best=mg}
  {if(best)bd=Math.hypot(best.x-P.x,best.z-P.z)-best.T.r;for(const r of rocks){if(r.state==='dead')continue;const d=Math.hypot(r.x-P.x,r.z-P.z)-r.T.r;if(d<RNG&&d<bd){bd=d;best=r}}} /* gem rocks compete by distance: the nearest thing gets hit, enemy or rock */
  if(P.lock&&(P.lock.state==='dead'||!(enemies.includes(P.lock)||rocks.includes(P.lock))||(G.mode==='royale'&&!royaleCanTarget(P.lock))))P.lock=null;
  if(P.lock&&P.lock.state!=='spawn'&&Math.hypot(P.lock.x-P.x,P.lock.z-P.z)-P.lock.T.r<RNG)best=P.lock;
  P.tgt=best;tgtMark(dt);P.cd-=dt*solHaste()*(1+.15*U.speed)*(P.buff&&P.buff.type==='haste'?1.4:1);
  if(false)applyEl(counterOf(best.el));
  if(P.alive&&P.hurtT<=0&&P.roll<=0&&P.stormT<=0&&P.dashT<=0&&P.whirlT<=0&&P.quakeT<=0&&!(P.xT>0)&&!P.mv&&!G.noAttack&&!P.pose&&P.atkT<0&&P.cd<=0&&best&&!(G.mode==='royale'&&(BR.stunT>0||brHeldBy(BR.me)))){if(solActive()){if(!SOL.action&&!heroLocked())solAction('basic',best)}else if(veyaActive()){if(!VY.cine&&!heroLocked()){vyBasic(best);P.cd=VY_CFG.autoCD}}else if(rookActive()){if(!RK.cine&&!RK.dash&&!heroLocked()){rkBasic(best);P.cd=RK_CFG.autoCD}}else if(kitOn()){if(!heroLocked()&&kitOn().basic(best))P.cd=kitOn().cd()}else if(KAEL&&P.weapon==='sword'&&P.swings%3===2)kPoke(best);else{P.atkT=0;P.fired=false;P.atkTgt=best;P.p0=poseRead();P.bk=P.swings%3===1;if(P.weapon==='sword')sfx('swing')}}
  if(P.atkT>=0){
    P.atkT+=dt*solHaste()*(1+.15*U.speed)*(P.buff&&P.buff.type==='haste'?1.4:1);const tg=P.atkTgt;
    if(P.weapon==='sword'){
      if(!P.fired&&P.atkT>=.15){P.fired=true;P.swings++;const spin=U.spin>0&&P.swings%3===0;if(spin){P.spinT=.35;P.p0s=poseRead()}
        if(tg&&tg.state!=='dead')P.face=Math.atan2(tg.x-P.x,tg.z-P.z); // swing lands where the target is now
        for(const e of [...enemies,...rocks]){if(e.state==='spawn'||e.state==='dead')continue;const dx=e.x-P.x,dz=e.z-P.z,d=Math.hypot(dx,dz);
          if((e===tg&&d<RNG+e.T.r+1.2)||d<W.reach+.5*U.arc+e.T.r&&(spin||d<e.T.r+.6||angDiff(P.face,Math.atan2(dx,dz))<1.25+.25*U.arc))(e.isRock?hitRock(e,W.dmg):hitEnemy(e,W.dmg,{x:P.x,z:P.z,kb:6,el:P.el,bonus:d<1.5+e.T.r?1.5:1,kind:'sword',basic:true}))}
        if(spin)slashFx(true,0,1,1,{ang:P.face+Math.PI*1.5,rev:.3,life:.4});else slashFx(false,P.bk?-.35:.35,1,P.bk?1:-1)}
    }else if(!P.fired&&P.atkT>=.27){P.fired=true;const at=tg&&tg.state!=='dead'?tg:best;if(at)fireArrow(at)}
    if(P.atkT>=W.len){P.atkT=-1;P.cd=W.cd}
  }
  if(P.dashT>0&&P.dashT<=.28){for(const e of [...enemies,...rocks]){if(e.state==='spawn'||e.state==='dead'||P.dHit.has(e))continue;if(Math.hypot(e.x-P.x,e.z-P.z)<1.3+e.T.r){P.dHit.add(e);if(e.isRock)hitRock(e,60);else hitEnemy(e,45+20*U.dashs,{x:P.x-P.ddx,z:P.z-P.ddz,kb:9,el:P.el,bonus:1,kind:'sword'})}}if(Math.random()<.7)trail(P.x,1,P.z,P.el,.35,1.2)}
  if(P.whirlT>0){P.wtick-=dt;if(P.wtick<=0){P.wtick=.15;const RW=2.6+.3*U.whirl,VO=!!P.whirlVar;if(VO)vrDraw(RW);for(const e of [...enemies,...rocks]){if(e.state==='spawn'||e.state==='dead')continue;if(Math.hypot(e.x-P.x,e.z-P.z)<RW+e.T.r){if(e.isRock)hitRock(e,14+6*U.whirl);else hitEnemy(e,((G.mode==='royale'?15.5:14)+6*U.whirl),{x:P.x,z:P.z,kb:VO?vrPull(e):4,el:P.el,bonus:1,kind:'skill',acc:1})}}}P.wfx-=dt;if(P.wfx<=0){P.wfx=.06;slashFx(false,0,1,1,{ang:P.face+(P.wa||0)+Math.PI/2-1,rev:.05,life:.2})}P.wsnd-=dt;if(P.wsnd<=0){P.wsnd=.3;sfx('swing')}}
  if(P.leapShot>0){P.leapShot-=dt;if(P.leapShot<=0){const tg=P.tgt&&P.tgt.state!=='dead'?P.tgt:null,a0=tg?Math.atan2(tg.x-P.x,tg.z-P.z):P.leapAng;for(let i=-1;i<=1;i++)shootArrow(a0+i*.14,i?null:tg,45+15*U.leap,1);sfx('bow')}}
  P.poseT=Math.max(0,(P.poseT||0)-raw);if(P.poseT>0&&P.atkT>.24)P.atkT=.24; /* a finishing blow is held: the swing or lunge freezes fully extended */
  if(P.mv&&!(P.poseT>0&&P.mv.t>=.24))moveTick(dt);
  if(P.quakeT>0&&!P.quakeFired&&P.quakeT<.2){P.quakeFired=true;quakeLine()}
  if(P.xT>0){P.face=Math.atan2(P.xdx,P.xdz);const xa=.7-P.xT;if(!P.x1&&xa>=.2){P.x1=true;cutStreak(.75);arcHit(40+15*U.xslash,3);sfx('swing')}if(!P.x2&&xa>=.4){P.x2=true;cutStreak(-.75);arcHit(40+15*U.xslash,3);sfx('swing')}if(!P.x3&&xa>=.5){P.x3=true;xBurst()}}
  const aim=P.atkT>=0&&P.atkTgt&&P.atkTgt.state!=='dead'?P.atkTgt:best;
  if(P.alive&&!(P.poseT>0)){if(P.roll>0)P.face=Math.atan2(P.rdx,P.rdz);else if(P.aimPt){if(!P.mv&&!(P.xT>0)&&!(P.dashT>0)&&!(P.whirlT>0))P.face=angLerp(P.face,Math.atan2(P.aimPt.x-P.x,P.aimPt.z-P.z),1-Math.exp(-18*dt))}else if(aim)P.face=angLerp(P.face,Math.atan2(aim.x-P.x,aim.z-P.z),1-Math.exp(-18*dt));else if(moving)P.face=angLerp(P.face,Math.atan2(P.vx,P.vz),1-Math.exp(-14*dt))}

  // ---- hero animation ----
  const loco=!P.alive||P.hurtT>0?'hurt':moving||P.roll>0?'run':'idle';if(hero.current!==loco)hero.play(loco);
  sword.rotation.set(0,0,0);legs.forEach(l=>{l.rotation.y=0;l.rotation.z=0});hips.rotation.set(0,0,0);hips.position.y=HIPY;spine.rotation.set(0,0,0);neck.rotation.set(0,0,0);air.position.y=0;knees.forEach(k=>k.rotation.x=0);elbows.forEach(k=>k.rotation.set(-.12,0,0));arms.forEach(a=>a.rotation.set(0,0,a.userData.s*.1));
  sword.userData.r.rotation.set(Math.PI/2-.5,0,0);hero.update(raw);
  const shJ=P.alive&&P.shock>0?Math.sin(t*95)*.095:0;
  hero.g.position.set(P.x+shJ*Math.cos(YAW),P.hopY||0,P.z-shJ*Math.sin(YAW));
  if(shJ){spine.rotation.z+=Math.sin(t*115)*.14;arms[0].rotation.z-=.25;arms[1].rotation.z+=.25}
  if(P.stormT>1.2||(G.starCine&&G.starCine.t<1.25))P.face=P.stormFace;hero.g.rotation.y=P.face;bwPose(P,hero.g); // starfall: facing locked
  if(P.roll>0&&P.weapon!=='sword'){const rk=1-P.roll/.34;flip.rotation.x=Math.PI*2*ease(rk);air.position.y=.35*Math.sin(Math.PI*rk);legs.forEach(l=>l.rotation.x=-1.2);arms.forEach(a=>a.rotation.x=-1);knees.forEach(k=>k.rotation.x=1.6);elbows.forEach(k=>k.rotation.x=-1.2)}
  else if(P.alive&&P.hurtT<=0){
    if(P.weapon==='sword'){
      P.combatT=best?.6:Math.max(0,(P.combatT||0)-raw);
      if(P.atkT<0){const sr=sword.userData.r;
        if(moving){ // dash: low lean, sword trailing behind, half the chibi bounce
          spine.scale.set(1+(spine.scale.x-1)*.3,1+(spine.scale.y-1)*.3,1+(spine.scale.z-1)*.3);hips.position.y=HIPY+(hips.position.y-HIPY)*.3;neck.rotation.z*=.3;
          spine.rotation.x=.45;neck.rotation.x=-.32;armR.rotation.set(.95,0,.3);elR.rotation.set(-.15,0,0);sword.rotation.set(0,0,0);sr.rotation.set(Math.PI/2-.5+1.6,0,0);armL.rotation.x*=.6;
        }else if(P.combatT>0){ // still fighting: feet set, sword up, ready for the next swing (no pop back to the shoulder between slashes)
          poseOn({...GUARD,sx:.06,hd:.06,k0:.25,k1:.25,l0:-.12,l1:.12,bx:-.35,bz:-.3,fx:-.6},true);spine.scale.y=1+Math.sin(t*6)*.012;
        }else{ // at rest: sword goes on the back (see sheath below), arms hang from the idle animation, weight on one leg
          legs[0].rotation.z=-.12;legs[1].rotation.z=.04;hips.rotation.z=-.06;spine.rotation.z=.05;neck.rotation.z+=.06}}
    }else{
      if(P.atkT>=0||best){const a=Math.max(P.atkT,0),draw=P.atkT<0?.15:a<.27?ease(seg(a,0,.27)):0,rec=P.atkT>=.27?1-seg(a,.27,W.len):0;
        armL.rotation.set(-1.5,0,0);elL.rotation.set(0,0,0);armR.rotation.set(-1.45+rec*.3,0,-.2-draw*.15);elR.rotation.set(0,0,-(.35+2.1*draw)*(1-rec*.6));spine.rotation.y=.35;neck.rotation.y=-.3;setString(draw)}
      else setString(0);
    }
  }else setString(0);
  if(!(typeof VIC!=='undefined'&&VIC.on)){if(P.weapon==='bow')P.combatT=best?.6:Math.max(0,(P.combatT||0)-raw);const idleNow=P.alive&&!moving&&P.roll<=0&&P.atkT<0&&!P.mv&&!(P.xT>0||P.dashT>0||P.whirlT>0||P.quakeT>0||P.spinT>0||P.novaT>0||P.stormT>0||P.combatT>0);
    P.idleT=idleNow?(P.idleT||0)+raw:0;const k=clamp((P.idleT-.5)/.45),sh=k>=.5; // standing still and not fighting: reach over the shoulder, weapon goes on the back
    if(k>0&&k<1&&P.alive){const w=Math.sin(Math.PI*k),L=(o,x,z)=>{o.rotation.x+=(x-o.rotation.x)*w;o.rotation.z+=(z-o.rotation.z)*w};
      if(P.weapon==='sword'){L(armR,-2.5,.55);L(elR,-1.3,0);const sr=sword.userData.r;sr.rotation.x+=(2.8-sr.rotation.x)*w;neck.rotation.y+=.25*w}
      else{L(armL,-2.5,-.55);L(elL,-1.3,0);neck.rotation.y-=.25*w}}
    const armedSword=P.weapon==='sword'&&TEAM.active!=='support'&&!veyaActive()&&!rookActive()&&!kitOn(),armedBow=P.weapon==='bow'&&!veyaActive()&&!rookActive()&&!kitOn();sword.visible=armedSword&&!sh;backSword.visible=armedSword&&sh;bow.visible=armedBow&&!sh;backBow.visible=armedBow&&sh}
  if(P.roll>0&&rollCue(G.cls)==='roll'){P.ghostT=(P.ghostT||0)-raw;if(P.ghostT<=0){P.ghostT=.05;afterimage()}}
  {let posed=false;const run=(T,t,S)=>{poseOn(samp(T,t,S));posed=true};
    if(P.weapon==='sword'&&P.atkT>=0&&P.alive&&P.hurtT<=0&&P.roll<=0)run(P.bk?SK_T.basic2:SK_T.basic,P.atkT,P.p0);
    if(P.spinT>0){P.spinT-=dt;run(SK_T.spin,.35-P.spinT,P.p0s)}
    if(P.mv){const m=P.mv;if(m.k==='blink'&&m.list&&!m.T)m.T=blinkTL(m.list.length);const T=m.T||MV_T[m.k];if(T)run(T,m.t,m.p0)}
    if(P.xT>0)run(SK_T.xslash,.7-P.xT,P.p0);
    if(P.roll>0&&P.weapon==='sword'){run(SK_T.dash,Math.min(.34,Math.max(0,.34-P.roll)),P.p0||(P.p0=poseRead()))} /* swordsman tumble = crystal dash lunge (2026-12-02) */
    if(P.dashT>0){P.face=Math.atan2(P.ddx,P.ddz);run(SK_T.dash,.35-P.dashT,P.p0);P.gT2=(P.gT2||0)-raw;if(P.gT2<=0&&P.dashT<=.28){P.gT2=.045;afterimage()}}
    if(P.whirlT>0){const a=1.2-P.whirlT;P.wa=(P.wa||0)+dt*20*Math.min(1,a/.15,P.whirlT/.2);run(SK_T.whirl,a,P.p0);hero.g.rotation.y=P.face+P.wa;P.lastPose.ry=P.wa}
    if(P.quakeT>0)run(SK_T.quake,.4-P.quakeT,P.p0);
    // blend out: no move snaps back to idle; the last pose eases into whatever the legs are doing over .2s
    if(!posed&&P.lastPose&&P.poseAge<.2&&P.alive&&P.roll<=0){P.poseAge+=raw;const k=1-ease(clamp(P.poseAge/.2)),c=poseRead(),L=P.lastPose,o={};for(const j in c)o[j]=c[j]+(L[j]-c[j])*k;o.ry=wrapA(L.ry)*k;poseOn(o,true)}}
  // ---- transitions: any change of state cross-fades from what was on screen over ~.12s (.06s into a slash); turning is smoothed ----
  {const stNow=P.roll>0?'roll':(!P.alive||P.hurtT>0)?'hurt':(P.weapon==='bow'&&!P.mv&&!(P.stormT>0)&&(P.atkT>=0||P.tgt))?'aim':(P.atkT>=0||P.spinT>0||P.mv||P.xT>0||P.dashT>0||P.whirlT>0||P.quakeT>0||P.stormT>0)?'atk':moving?'move':(P.weapon==='sword'&&P.combatT>0)?'guard':'idle';
   const J=[legs[0],legs[1],knees[0],knees[1],armL,armR,elL,elR,spine,neck,hips,sword,sword.userData.r];
   const snapP=()=>{const o=[];for(const j of J)o.push(j.rotation.x,j.rotation.y,j.rotation.z);o.push(hips.position.y,spine.scale.x,spine.scale.y,spine.scale.z,air.position.y);return o};
   if(XF.st!==stNow){const d=stNow==='roll'||XF.st==='roll'||stNow==='hurt'?0:stNow==='aim'||XF.st==='aim'?.22:stNow==='atk'?.06:.12;XF.from=d>0&&XF.shown?XF.shown:null;XF.d=d;XF.t=0;XF.st=stNow}
   if(XF.from){XF.t+=raw;const k=ease(clamp(XF.t/XF.d)),c=snapP(),f=XF.from;let i=0;for(const j of J){j.rotation.set(f[i]+(c[i]-f[i])*k,f[i+1]+(c[i+1]-f[i+1])*k,f[i+2]+(c[i+2]-f[i+2])*k);i+=3}
     hips.position.y=f[i]+(c[i]-f[i])*k;spine.scale.set(f[i+1]+(c[i+1]-f[i+1])*k,f[i+2]+(c[i+2]-f[i+2])*k,f[i+3]+(c[i+3]-f[i+3])*k);air.position.y=f[i+4]+(c[i+4]-f[i+4])*k;if(k>=1)XF.from=null}
   XF.shown=snapP();
   if(P.stormT>1.2||(G.starCine&&G.starCine.t<1.25))P.face=P.stormFace;const off=hero.g.rotation.y-P.face;XF.fs=XF.fs===undefined?P.face:XF.fs+wrapA(P.face-XF.fs)*(1-Math.exp(-16*raw));hero.g.rotation.y=(P.roll>0?P.face:XF.fs)+off}
  if(EVO.aura)EVO.aura.rotation.z+=dt*1.5;evoTick(t);
  if(P.stormT>0&&P.alive){const ch=ease(clamp((2.3-P.stormT)/1.1)),rel=P.stormT<=1.2,k=rel?Math.max(0,(P.stormT-.6)/.6):1; // starfall: draw hard at the sky, hold, release one big shot
    P.stormDraw=rel?0:.3+.7*ch;const d=P.stormDraw,th=APOSE.th*(.55+.45*ease(clamp((2.3-P.stormT)/.35))); // archer stance tilted up at the sky (?apose=A..D while Charlie picks)
    armL.rotation.set(-1.5-th,0,0);elL.rotation.set(0,0,0);armR.rotation.set(-1.45-th,0,-.2-d*.15);elR.rotation.set(0,0,-(.35+2.1*d));
    spine.rotation.set(-th*.3+(rel?0:rnd(-.012,.012)*ch),.35,0);neck.rotation.set(-th*.35,-.3,0);setString(d);
    if(APOSE.sil&&G.starCine){const fl=hero.mats;if(fl&&fl.length){for(const[m]of fl)m.uniforms.uFC.value.setRGB(.06,.05,.09);fl[0][0].uniforms.uFlash.value=.85}}if(!rel)chargeFx(ch,raw);else chargeFxEnd()}else chargeFxEnd();
  // bow: a tiny solve moves the drawing arm so the right hand sits on the string (rest point + draw); the string and nocked arrow follow the hand
  if(!BOWARM)BOWARM={r:armR.position.clone(),l:armL.position.clone()};armR.position.copy(BOWARM.r);armL.position.copy(BOWARM.l);
  if(P.weapon==='bow'&&P.alive&&P.hurtT<=0&&P.roll<=0&&!(P.atkT<0&&BR.me&&BR.me.dzOn)&&(P.atkT>=0||P.tgt||P.stormT>0)){
    const a=Math.max(P.atkT,0),draw=P.stormT>0?(P.stormDraw??.5):P.atkT<0?.25:a<.27?.25+.75*ease(seg(a,0,.27)):.25*(1-seg(a,.27,.42));
    // shared with the victory cutscene: arms reach out in front so the drawing hand and string never sit on the torso, limb flexes with the draw
    const reach=Math.min(1,.45+draw*.55);armR.position.z+=.22*reach;armL.position.z+=.22*reach;armR.position.x-=.1*reach;
    for(let i=0;i<limbPos.count;i++){const k=i*3,z=limbRest[k+2],bd=Math.pow(Math.min(1,Math.abs(z)/.58),2);limbPos.array[k+1]=limbRest[k+1]+draw*.19*bd}limbPos.needsUpdate=true;
    {const sp=stringGeo.attributes.position;sp.setXYZ(0,bowPts[0].x,bowPts[0].y+draw*.19,bowPts[0].z);sp.setXYZ(2,bowPts[12].x,bowPts[12].y+draw*.19,bowPts[12].z);sp.needsUpdate=true}
    hero.g.updateMatrixWorld(true);
    const tw=GRIP2.set(0,bowPts[0].y+.06+draw*.5+draw*.1,0);bow.localToWorld(tw);
    const prm=[[armR.rotation,'x'],[armR.rotation,'z'],[elR.rotation,'x'],[elR.rotation,'z']],err=()=>{armR.updateMatrixWorld(true);const h=GRIP.set(0,HAND+.04,0);elR.localToWorld(h);return h.distanceToSquared(tw)};
    if(P.ik&&P.ikOn)prm.forEach(([o,k],i)=>o[k]=o[k]+(P.ik[i]-o[k])*.7);let e0=err();
    for(const st of[.25,.1,.04])for(const[o,k]of prm)for(const sg of[1,-1]){o[k]+=st*sg;const e1=err();if(e1<e0)e0=e1;else o[k]-=st*sg}
    P.ik=prm.map(([o,k])=>o[k]);P.ikOn=true;err();const h=GRIP.set(0,HAND+.04,0);elR.localToWorld(h);bow.worldToLocal(h);const L=h.length();if(L>1)h.multiplyScalar(1/L);
    const p=stringGeo.attributes.position;p.setXYZ(1,h.x,h.y,h.z);p.needsUpdate=true;nock.position.copy(h);nock.visible=draw>.2}else{P.ikOn=false;if(limbPos.array[1]!==limbRest[1]){limbPos.array.set(limbRest);limbPos.needsUpdate=true}}
  solPose(dt,raw,t,moving);if(typeof veyaPose==='function')veyaPose(dt,raw,t,moving);if(typeof rookPose==='function')rookPose(dt,raw,t,moving);if(kitOn())kitOn().pose(dt,raw,t,moving);if(typeof arPose==='function')arPose(P,hero.parts,null,hero.g,P.face);if(typeof dazeHero==='function')dazeHero(raw);
  if(P.novaT>0){P.novaT-=dt;const nk=1-P.novaT/.45;air.position.y=.8*Math.sin(Math.PI*nk);hero.g.rotation.y=P.face+nk*Math.PI*2;arms.forEach(a=>a.rotation.z=a.userData.s*2.2*Math.sin(Math.PI*nk))}
  if(P.alive&&P.inv>0&&P.hurtT<=0&&P.roll<=0&&!(P.stormT>0)&&!(G.mode==='royale'&&brInvul(BR.me)))FLASH.value=Math.sin(t*34)>0?.35:0;
  if(!P.alive){P.deadT+=dt;flip.rotation.x=-1.45*easeOut(clamp(P.deadT*2.5));air.position.y=.4*Math.sin(Math.PI*clamp(P.deadT*2.5))}

  // ---- enemies ----
  for(const e of [...enemies]){
    if(e.isBot||(e.isGuardian||e.isPest)&&royaleGuard(e,dt))continue;
    if(e===G.boss&&G.bossIntro?.lair){mossTitanReveal(e,G.bossIntro);continue}
    e.t+=dt;e.ph+=dt;const T=e.T,dx=P.x-e.x,dz=P.z-e.z,d=Math.hypot(dx,dz);
    if(e.state==='spawn'){const k2=easeOut(clamp(e.t/.7));e.g.position.y=-1.6+1.6*k2;if(e.t>=.7){e.state='chase';e.t=0}}
    else{
      if(!tickStatuses(e,dt))continue;
      e.g.position.y=0;if(e.lift>0){e.lift-=dt;e.g.position.y=2.2*Math.sin(Math.PI*clamp(1-e.lift));e.stun=Math.max(e.stun||0,.05)}if(e.stag>0){e.stag-=dt;e.body.rotation.x=-.55*clamp(e.stag/.3);e.body.rotation.z=Math.sin(e.stag*55)*.16*clamp(e.stag/.4)}else if(e.body.rotation.z)e.body.rotation.z=0;
      const stuck=e.frozen>0||e.stun>0||e.stag>0,slow=(e.chill>0?.55:1)*e.sp;
      if(e.state!=='dash'&&e.state!=='charge'&&!(e.state==='wind'&&e.atk==='charge')&&!(e.state==='wind'&&e.atk==='dash')&&!stuck)e.face=angLerp(e.face,Math.atan2(dx,dz),1-Math.exp(-8*dt));
      if(e.state==='wind'&&e.atk==='dash'){if(!e.aimed){e.aimed=true;e.face=Math.atan2(dx,dz)}}else e.aimed=false; // a lunge aims once, when it is decided
      let mv=0;
      if(stuck){if(e.slamRing){scene.remove(e.slamRing);e.slamRing=null}if(e.tele){scene.remove(e.tele.g);e.tele=null}}
      else if(e.state==='chase'){e.cd-=dt*(e.haste||1);
        if(T.ranged){mv=d>8?T.speed*slow:d<5.5?-T.speed*.8*slow:0;if(d<T.reach&&e.cd<=0&&P.alive){e.state='wind';e.t=0;e.atk='spit'}}
        else if(T.boss){mv=d>3.5?T.speed*slow*(e.rage?1.3:1):0;
          if(!e.rage&&e.hp<e.max*.5){e.face=Math.atan2(dx,dz);e.rage=true;e.haste=(e.haste||1)*1.4;e.flash.value=1;shake=Math.max(shake,.5);sfx('roar');toast('the titan <b>enrages</b>');$('flash').animate([{opacity:.35},{opacity:0}],{duration:500});ringFx(e.x,e.z,0xf0506b,.5,9,.6,.8)}
          if(!e.rage2&&e.hp<e.max*.2){e.face=Math.atan2(dx,dz);e.rage2=true;e.haste=(e.haste||1)*1.12;e.flash.value=1;shake=Math.max(shake,.6);bossCry('last');toast('the titan is <b>desperate</b>');$('flash').animate([{opacity:.5,background:'#ff3b1f'},{opacity:0,background:'#ff3b1f'}],{duration:700});ringFx(e.x,e.z,WARN,.5,11,.8,.9);e.aura=2.4}
          const ph=bossPhase(e);if(ph>(e.phase||0)){e.phase=ph;e.callNow=true;e.li=0;e.cd=Math.min(e.cd,.4)} // a new phase opens with a golem call, then the loop starts over, faster
          if(e.cd<=0&&P.alive)bossNext(e)}
        else if(T.mage){mv=d>8.5?T.speed*slow:d<6?-T.speed*slow:0;
          if(e.cd<=0){const al=enemies.filter(o=>o!==e&&o.state!=='spawn'&&o.state!=='dead'&&o.hp<o.max&&Math.hypot(o.x-e.x,o.z-e.z)<7).sort((a,b)=>a.hp/a.max-b.hp/b.max).slice(0,3);
            if(al.length){e.cd=4;e.flash.value=.6;for(const a of al){const h=Math.round(a.max*.25);a.hp=Math.min(a.max,a.hp+h);a.ghost=Math.max(a.ghost,a.hp);boltFx(e,a,'nature');popNum(a.x,a.T.size*1.3+.7,a.z,'+'+h,'dot','#5fd3a5');ringFx(a.x,a.z,0x5fd3a5,.3,1.2*a.T.size,.3,.7)}sfx('spark')}else e.cd=1}}
        else if(T.tele){mv=d>8?T.speed*slow:d<5?-T.speed*.7*slow:0;if(d<T.reach&&e.cd<=0&&P.alive){e.state='wind';e.t=0;e.atk='tele';e.tele=teleMake(e,dx,dz);sfx('rumble')}}
        else if(T.ram){mv=d>9?T.speed*slow:d<4?-T.speed*.6*slow:0;if(d<T.reach&&e.cd<=0&&P.alive){const L=d||1;e.state='wind';e.t=0;e.atk='charge';e.cdx=dx/L;e.cdz=dz/L;e.face=Math.atan2(dx,dz);e.line=lineFx(e);sfx('rumble')}}
        else{const R=T.slam?T.reach:POUNCE,small=T.r<.8; /* shards and bouncers: slower to strike, and they take turns */
          if(e.cd>0){ // waiting for an opening: hold at arm's length and circle the hero instead of walking into him
            mv=d>STALK+1?T.speed*1.25*slow:d<STALK-.8?-T.speed*slow:0;
            if(!e.side||Math.random()<dt*.35)e.side=Math.random()<.5?-1:1;
            if(d<STALK+2&&!(e.root>0)){const q=e.side*T.speed*.85*slow*dt/(d||1);e.x-=dz*q;e.z+=dx*q}}
          else{mv=d>R*.8?T.speed*(small?1.35:1.7)*slow:0; // ready: rush in
            if(d<R&&P.alive&&!(small&&enemies.some(o=>o!==e&&o.T.r<.8&&(o.state==='wind'||o.state==='dash')))){e.state='wind';e.t=0;e.atk=T.slam?'slam':'dash';e.quick=false;e.combo=e.elite?(T.slam||small?1:2):!small&&Math.random()<.4?1:0;if(T.slam){e.slamRing=dangerDisc(e.x,e.z,slamR(T),SLOWER*T.wind/slow);sfx('rumble')}}}}}
      else if(e.state==='wind'){const wl=SLOWER*T.wind/slow/(T.boss?bossFast(e):1)*(T.boss?(e.atk==='dash'?(e.quick?.65:1.15):e.quick?.9:1.4):(T.r<.8&&e.atk==='dash'?1.7:1)*(e.quick?.65:1)),k3=(e.wl=wl,clamp(e.t/wl));e.body.rotation.x=-.3*ease(k3);e.body.position.x=Math.sin(e.t*60)*.05*k3*T.size;
        if(e.atk==='spit'||e.atk==='burst'||e.atk==='spiral'||e.atk==='rain'||e.atk==='summon')e.flash.value=Math.max(e.flash.value,.4*k3);if(e.line)lineTick(e.line,k3,e.t);if(e.tele)teleTick(e.tele,k3,e.t);
        if(e.t>=wl){e.body.position.x=0;
          if(e.atk==='slam'){const R=slamR(T),c=e.slamRing?e.slamRing.position:e;if(Math.hypot(P.x-c.x,P.z-c.z)<R)hurtPlayer(Math.round(T.dmg*e.dm),c.x,c.z,e.el); /* ground attack: his feet inside the drawn circle, nothing else */
            slamBlast(c.x,c.z,R,T.boss);if(T.boss&&e.rage2)for(let i=0;i<10;i++)spit(e,i/10*6.283,6.5);if(e.slamRing){scene.remove(e.slamRing);e.slamRing=null}
            if(T.boss&&e.combo2&&P.alive){e.combo2=0;e.quick=true;e.t=0;e.slamRing=dangerDisc(e.x,e.z,slamR(T),SLOWER*T.wind*.9/slow/bossFast(e))} // titan: double slam
            else if(!T.boss&&e.combo>0&&P.alive){e.combo--;e.quick=true;e.t=0;e.slamRing=dangerDisc(e.x,e.z,slamR(T),SLOWER*T.wind*.65/slow)} // golem: a second slam right behind the first
            else{e.quick=false;e.state='recover';e.t=0;e.cd=T.boss?1.6:1.7}}
          else if(e.atk==='spit'){const a=Math.atan2(dx,dz);spit(e,a);if(e.elite){spit(e,a-.3);spit(e,a+.3)}e.state='recover';e.t=0;e.cd=2.2}
          else if(e.atk==='burst'){const n=14,o0=e.o0??Math.random();e.o0=undefined;for(let i=0;i<n;i++)spit(e,(i+o0)/n*Math.PI*2,7);shake=Math.max(shake,.2);e.state='recover';e.t=0;e.cd=1.8}
          else if(e.atk==='spiral'){e.state='spiral';e.t=0;e.sa=Math.random()*6.28;e.sacc=0;sfx('roar')}
          else if(e.atk==='rain'){e.rain=null; /* its bombs are already on the ground (see the wind-up) */shake=Math.max(shake,.25);sfx('slam');e.state='recover';e.t=0;e.cd=2}
          else if(e.atk==='summon'){e.sumCD=e.rage?9:13;const n=e.rage?4:3;for(let i=0;i<n;i++){const a=i/n*6.28+rnd(0,.5),x=clamp(e.x+Math.sin(a)*4,-ARENA+2,ARENA-2),z=clamp(e.z+Math.cos(a)*4,-ARENA+2,ARENA-2);spawnEnemy(i%2?'bouncer':'shard',x,z,e.el);enemies[enemies.length-1].wv=G.wave;ringFx(x,z,0xb388ff,.3,1.6,.5,.8)}ringFx(e.x,e.z,0xb388ff,.5,6,.6,.8);shake=Math.max(shake,.3);sfx('roar');e.state='recover';e.t=0;e.cd=1.6}
          else if(e.atk==='golems'){golemRise(e);e.state='recover';e.t=0;e.cd=2}
          else if(e.atk==='tele'){teleHit(e);e.state='recover';e.t=0;e.cd=2.4}
          else if(e.atk==='charge'){e.state='charge';e.t=0;e.hit=false;if(e.line){scene.remove(e.line);e.line=null}sfx('roll')}
          else{e.state='dash';e.t=0;e.dx=Math.sin(e.face);e.dz=Math.cos(e.face);e.face=Math.atan2(e.dx,e.dz);e.hit=false;if(!T.boss)sfx('roll')}}}
      else if(e.state==='dash'){const sp=e.root>0?0:(T.boss?15:T.r<.8?14:17)*LUNGE*slow; /* lane length = this x dashDur */ e.x+=e.dx*sp*dt;e.z+=e.dz*sp*dt;e.body.rotation.x=.35;
        if(!e.hit&&Math.hypot(P.x-e.x,P.z-e.z)<T.r+.5+.15){e.hit=true;hurtPlayer(Math.round(T.dmg*e.dm),e.x,e.z,e.el,1)}
        if(e.t>=dashDur(T)){if(T.boss&&e.dashN>0){e.dashN--;e.quick=true;e.state='wind';e.atk='dash';e.t=0}else if(!T.boss&&e.combo>0&&P.alive){e.combo--;e.quick=true;e.state='wind';e.atk='dash';e.t=0}else{e.quick=false;e.state='recover';e.t=0;e.cd=T.boss?1.4:T.r<.8?2.4:1.2}}}
      else if(e.state==='spiral'){mv=0;e.sacc+=dt;const step=e.rage?.06:.08;while(e.sacc>=step){e.sacc-=step;e.sa+=.42;for(let k=0;k<(e.rage?3:2);k++)spit(e,e.sa+k*Math.PI*2/(e.rage?3:2),7.5)}e.face=e.sa;if(e.t>=1.7){e.state='recover';e.t=0;e.cd=1.8}}
      else if(e.state==='charge'){const sp=e.root>0?0:16*slow;e.x+=e.cdx*sp*dt;e.z+=e.cdz*sp*dt;e.body.rotation.x=.45;if(Math.random()<dt*25)ringFx(e.x,e.z,0xffffff,.2,.9,.25,.35);
        if(!e.hit&&Math.hypot(P.x-e.x,P.z-e.z)<T.r+.55){e.hit=true;hurtPlayer(Math.round(T.dmg*e.dm),e.x-e.cdx,e.z-e.cdz,e.el,1)}
        let stop=e.t>1.9||Math.abs(e.x)>ARENA-1||Math.abs(e.z)>ARENA-1;
        for(const r of rocks)if(Math.hypot(e.x-r.x,e.z-r.z)<T.r+r.T.r){hitRock(r,999);e.frozen=1.4;stop=true;popNum(e.x,2.6,e.z,'stunned','dot','#f5c76b');break}
        if(stop){e.state='recover';e.t=0;e.cd=2.6;shake=Math.max(shake,.15);sfx('slam')}}
      else if(e.state==='recover'){mv=T.speed*.3*slow;e.body.rotation.x*=Math.exp(-8*dt);if(e.t>=.5)e.state='chase'}
      if(!P.alive&&e.state!=='dash')mv=d>T.r+1.6?T.speed*.6:0;
      if(e.root>0)mv=0;
      if(mv!==0&&d>.01&&!stuck){e.x+=dx/d*mv*dt;e.z+=dz/d*mv*dt}
      for(const o of enemies){if(o===e||o.state==='spawn')continue;const ox=e.x-o.x,oz=e.z-o.z,od=Math.hypot(ox,oz),m=e.T.r+o.T.r;if(od<m&&od>1e-4){const p=(m-od)*.5;e.x+=ox/od*p;e.z+=oz/od*p}}
      for(const r of rocks){const ox=e.x-r.x,oz=e.z-r.z,od=Math.hypot(ox,oz),m=e.T.r+r.T.r;if(od<m&&od>1e-4){e.x=r.x+ox/od*m;e.z=r.z+oz/od*m;const sd=(ox*dz-oz*dx)>0?1:-1;e.x+=-oz/od*sd*T.speed*dt;e.z+=ox/od*sd*T.speed*dt}}
      e.kx*=Math.exp(-8*dt);e.kz*=Math.exp(-8*dt);e.x+=e.kx*dt;e.z+=e.kz*dt;
      e.x=clamp(e.x,-ARENA+.6,ARENA-.6);e.z=clamp(e.z,-ARENA+.6,ARENA-.6);if(NAV)navClamp(e,.6);
      const bob=T.hop?Math.abs(Math.sin(e.ph*5*slow))*.45:Math.abs(Math.sin(e.ph*T.speed*2.4*slow))*.12*T.size;
      if(e.state==='chase')e.body.position.y=mv>0&&!stuck?bob:0;
      e.body.scale.lerp(ONE,1-Math.exp(-10*dt));
      {const ud=e.body.userData;if(ud.arms){const sw=e.state==='chase'&&mv!==0?Math.sin(e.ph*5)*.4:0,lift=e.state==='wind'?clamp(e.t/T.wind):0;ud.arms[0].rotation.x=sw-1.6*lift;ud.arms[1].rotation.x=-sw-1.6*lift;ud.arms.forEach(a=>a.position.y=(.3+.6*lift)*T.size)}
        if(ud.orb){ud.orb.rotation.y+=dt*3;if(T.ranged){const a=e.ph*3;ud.orb.position.set(Math.cos(a)*.5*T.size,1.2*T.size,Math.sin(a)*.5*T.size)}else ud.orb.position.y=(2.3+Math.sin(e.ph*3)*.1)*T.size}
        if(T.mage)e.body.position.y=.35+Math.sin(e.ph*2.5)*.12}
      if(e.state==='chase'&&!stuck)e.body.rotation.x=angLerp(e.body.rotation.x,mv>0?.12:0,1-Math.exp(-6*dt));
    }
    e.g.position.x=e.x;e.g.position.z=e.z;e.flash.value=Math.max(0,e.flash.value-(e.bf||0)-dt*5);e.bf=e.burn>0?Math.random()*.08:0;e.flash.value+=e.bf; // burn flicker replaces last frame's instead of stacking (it used to build up to solid white)
    if(!inView(e.x,e.z,(e.T?.r||1)*2+2.5)){e.bar.visible=false;continue}
    e.body.rotation.y=e.face;if(e.fast&&e.state!=='spawn'&&Math.random()<.5)trail(e.x,.6,e.z,e.el,.3,.7);
    if(e.slamRing)e.slamRing.position.set(e.x,.03,e.z);
    if(e.aura&&e.state!=='spawn'){e.smT=(e.smT||0)-dt;if(e.smT<=0){e.smT=.17/e.aura;smoke(e)}}
    sigTick(e);
    // health bar: always on, shakes when hit, white chunk drains after a beat, pops in size
    const f=clamp(e.hp/e.max);if(e.ghostWait>0)e.ghostWait-=dt;else e.ghost=Math.max(e.hp,e.ghost-e.max*1.2*dt);
    const g2=clamp(e.ghost/e.max),bu=e.fill.material.uniforms;drawEnemyLayers(e,f,g2,e.pmark>0?Math.max(0,(e.hp-e.pmark)/e.max):2);bu.uPop.value=e.pop>.5?1:0;bu.uStyle.value=HPS;bu.uN.value=HPS===7?Math.min(14,Math.max(3,Math.round(e.max/20))):HPS===5?7:8;
    e.shakeT=Math.max(0,e.shakeT-dt);e.pop=Math.max(0,e.pop-dt*6);
    e.inner.position.set(e.shakeT>0?rnd(-1,1)*.12*e.shakeT*4:0,e.shakeT>0?rnd(-1,1)*.06*e.shakeT*4:0,0);e.inner.scale.setScalar(1+e.pop*.25);
    e.bar.quaternion.copy(camera.quaternion);e.bar.visible=!G.starCine; // starfall side shot: no HP bars over the archer
  }

  // ---- arrows ----
  for(const a of [...arrows]){a.t+=dt;if(a.tcrit){ember(a.m.position.x,a.m.position.y,a.m.position.z);if(Math.random()<.6)ember(a.m.position.x,a.m.position.y,a.m.position.z)}
    if(a.tgt&&a.tgt.state!=='dead'){const want=Math.atan2(a.tgt.x-a.x,a.tgt.z-a.z),cur=Math.atan2(a.vx,a.vz),nh=angLerp(cur,want,clamp(7*dt/Math.max(angDiff(cur,want),1e-3)));a.vx=Math.sin(nh)*26;a.vz=Math.cos(nh)*26}
    const px=a.x,pz=a.z;a.x+=a.vx*dt;a.z+=a.vz*dt;let hitE=null;
    if(G.mode==='royale'&&royalePointInWall(a.x,a.z,.12)){ringFx(a.x,a.z,EL[a.el].hex,.15,.8,.2,.7);scene.remove(a.m);arrows=arrows.filter(o=>o!==a);continue}
    for(const e of [...enemies,...rocks]){if(e.state==='spawn'||a.hit.has(e))continue;const sx=a.x-px,sz=a.z-pz,L2=sx*sx+sz*sz||1,u=clamp(((e.x-px)*sx+(e.z-pz)*sz)/L2),cx=px+sx*u,cz=pz+sz*u;
      if(Math.hypot(e.x-cx,e.z-cz)<e.T.r+(a.hitR??(a.big?.8:.15))){hitE=e;break}}
    a.m.position.set(a.x,1,a.z);a.m.rotation.y=Math.atan2(a.vx,a.vz);if(Math.random()<(arrows.length>12?.35:.8))trail(a.x-a.vx*.012,1,a.z-a.vz*.012,a.el);
    if(hitE){a.hit.add(hitE);(hitE.isRock?hitRock(hitE,a.dmg||WEAP.bow.dmg):(hitEnemy(hitE,a.dmg||WEAP.bow.dmg,{x:px,z:pz,kb:a.big?7:2.5,el:a.el,bonus:a.bonus,kind:'bow',basic:!a.skill,crit:a.tcrit,ult:a.ult}),a.tcrit&&(ringFx(hitE.x,hitE.z,0xf5c76b,.4,2.6,.35,.95),ringFx(hitE.x,hitE.z,0xffffff,.2,1.4,.2,.9),streakFx(hitE.x,1.1,hitE.z,.75,3.6,{life:.35,w:1.2}),streakFx(hitE.x,1.1,hitE.z,-.75,3.6,{life:.35,w:1.2}),shake=Math.max(shake,.25),hs(.07),sfx('slam'))));sfx('arrowHit');ringFx(a.x,a.z,EL[a.el].hex,.2,1,.22,.8);if(a.pierce>0){a.pierce--;a.tgt=null}else{scene.remove(a.m);arrows=arrows.filter(o=>o!==a)}}
    else if(a.t>(a.big?1.4:1)||Math.abs(a.x)>ARENA+2||Math.abs(a.z)>ARENA+2){scene.remove(a.m);arrows=arrows.filter(o=>o!==a)}
  }
  skillsStep(dt);tallyTick();if(P.qk&&!skBusy()&&P.alive&&P.roll<=0){const k=P.qk;P.qk=null;if(k==='ULT')tryNova();else if(k.startsWith('sol:'))supportCast(k.slice(4));else castActive(k)}
  // ---- bow ultimate: starfall ----
  if(P.stormT>0)P.stormT-=raw;for(const sm of storms){if(sm.delay>0){sm.delay-=raw;sm.acc=0;if(sm.delay<=0){skyShot();sm.post=G.starCine?FA_T[FA]:.25}continue}if(sm.post>0){sm.post-=raw;sm.acc=0;if(sm.post<=0)skyBurst();continue} /* rain waits for the arrow to burst in the sky */sm.acc+=raw;while(sm.acc>=.075&&sm.n<22+2*U.multi){sm.acc-=.075;sm.n++;
    const pool=[...enemies,...rocks].filter(e=>e.state!=='spawn'&&e.state!=='dead'&&Math.hypot(e.x-P.x,e.z-P.z)<17);let tx,tz; // gem rocks get arrows too
    if(pool.length){const e=pool[Math.floor(Math.random()*pool.length)];tx=e.x+rnd(-.6,.6);tz=e.z+rnd(-.6,.6)}else{tx=P.x+rnd(-6,6);tz=P.z+rnd(-6,6)}
    tx=clamp(tx,-ARENA+.5,ARENA-.5);tz=clamp(tz,-ARENA+.5,ARENA-.5);
    const m=new THREE.Mesh(arrowG,ARROW_M[P.el]);m.rotation.x=Math.PI/2;m.scale.setScalar(1.7);m.position.set(tx,14,tz);m.castShadow=true;scene.add(m);arrowOL(m);
    falls.push({m,x:tx,z:tz,y:14,el:P.el,dmg:30,r:1.6,star:1});ringFx(tx,tz,EL[P.el].hex,1.6,1.6,.36,.75);if(sm.n%4===1)sfx('bow');
    if(RFX==='B')m.scale.setScalar(2.1);
    if(RFX==='E'){const bm=new THREE.Mesh(BEAM_G,new THREE.MeshBasicMaterial({color:0xfff1c4,transparent:true,opacity:.55,blending:THREE.AdditiveBlending,depthWrite:false}));bm.position.set(tx,7,tz);bm.scale.set(.18,14,.18);scene.add(bm);falls[falls.length-1].beam=bm}
    if(RFX==='D'&&sm.n>=22+2*U.multi){const pool=enemies.filter(e=>e.state!=='spawn'&&e.state!=='dead'&&!e.T.boss);let bx=P.x,bz=P.z,bc=-1;for(const a of pool){const c=pool.filter(b=>Math.hypot(a.x-b.x,a.z-b.z)<4).length;if(c>bc){bc=c;bx=a.x;bz=a.z}}
      const bm=new THREE.Mesh(arrowG,ARROW_M.gem);bm.rotation.x=Math.PI/2;bm.scale.setScalar(5);bm.position.set(bx,26,bz);scene.add(bm);falls.push({m:bm,x:bx,z:bz,y:26,el:P.el,dmg:140,r:4,big:1,star:1,fin:1});ringFx(bx,bz,0xf5c76b,3,4,.9,.9)}}}
  {const done=storms.some(sm=>sm.n>=22+2*U.multi&&sm.delay<=0&&!(sm.post>0));storms=storms.filter(sm=>sm.n<22+2*U.multi);if(done&&ULTF!=='O')ultFinale()}
  for(const f of [...falls]){f.y-=(f.fin?30:40)*dt;f.m.position.y=f.y;trail(f.x,f.y+.6,f.z,f.el,.25,1.2);
    if(f.star&&RFX==='B')for(let i=1;i<4;i++)trail(f.x+rnd(-.1,.1),f.y+.6+i*.7,f.z+rnd(-.1,.1),'gold',.45,2-.3*i);
    if(f.fin)for(let i=0;i<3;i++)trail(f.x+rnd(-.3,.3),f.y+1+i,f.z+rnd(-.3,.3),'gold',.5,3);
    if(f.beam)f.beam.material.opacity=.25+.45*Math.min(1,(14-f.y)/12);
    if(f.y<=.3){scene.remove(f.m);falls=falls.filter(o=>o!==f);if(f.beam)scene.remove(f.beam);
      if(f.star&&RFX==='B')starImpact(f.x,f.z);
      if(f.star&&!f.fin)IMPS.push([f.x,f.z]);
      if(f.crown){for(let i=0;i<18;i++){const a=i/18*6.28,d=rnd(2,5.5),m=new THREE.Mesh(quakeG,ARROW_M[f.el]);m.position.set(f.x+Math.sin(a)*d,-2,f.z+Math.cos(a)*d);m.rotation.set(rnd(-.3,.3),rnd(0,6),rnd(-.3,.3));m.scale.setScalar(rnd(.7,1.1));scene.add(m);fx.push({m,t:-d*.03,life:.9,kind:'qspike',x:m.position.x,z:m.position.z,set:new Set(),el:f.el,up:false,dmg:0})}ringFx(f.x,f.z,0xffffff,.3,10,.7,.9);ringFx(f.x,f.z,0xf5c76b,.3,7,.9,.8);ultShards(f.x,f.z,20,3,9)}
      if(f.star&&RFX==='C'){ringFx(f.x,f.z,0xf5c76b,.5,3,.45,.85);ringFx(f.x,f.z,0xffe7a8,1.4,1.5,1.1,.55);shake=Math.max(shake,.14)}
      if(f.star&&RFX==='E'){ringFx(f.x,f.z,0xffffff,.3,2.2,.22,.9)}
      if(f.fin){ringFx(f.x,f.z,0xf5c76b,.6,7,.6,.95);ringFx(f.x,f.z,0xffffff,.4,4.5,.4,.8);shake=Math.max(shake,.6);hs(.12);$('flash').animate([{opacity:.4},{opacity:0}],{duration:400});for(let i=0;i<24;i++)ember(f.x+rnd(-2.5,2.5),rnd(.2,2),f.z+rnd(-2.5,2.5))}ringFx(f.x,f.z,EL[f.el].hex,.3,1.9,.25,.9);ringFx(f.x,f.z,0xffffff,.2,1.1,.18,.6);sfx('arrowHit');shake=Math.max(shake,.08);
      if(f.big){ringFx(f.x,f.z,EL[f.el].hex,.5,f.r*1.3,.4,.9);shake=Math.max(shake,.3);sfx('slam');for(let i=0;i<10;i++)ember(f.x+rnd(-1,1)*f.r*.6,rnd(.2,1.2),f.z+rnd(-1,1)*f.r*.6)}
      for(const e of [...enemies]){if(e.state==='spawn'||e.state==='dead')continue;if(Math.hypot(e.x-f.x,e.z-f.z)<(f.r||1.4)+e.T.r)hitEnemy(e,f.dmg||28,{x:f.x,z:f.z,kb:f.big?8:3,el:f.el,bonus:1,kind:f.kind2||'storm'})}
      for(const r of [...rocks])if(r.state!=='dead'&&Math.hypot(r.x-f.x,r.z-f.z)<(f.r||1.4)+r.T.r)hitRock(r,f.dmg||28)}}
  // ---- enemy projectiles ----
  for(const p of [...eproj]){p.t+=dt;p.x+=p.vx*dt;p.z+=p.vz*dt;p.m.position.set(p.x,p.y,p.z);p.m.rotation.x+=dt*8;p.m.rotation.y+=dt*6;
    let gone=p.t>4||Math.abs(p.x)>ARENA+1||Math.abs(p.z)>ARENA+1||(G.mode==='royale'&&royalePointInWall(p.x,p.z,.12));
    if(!gone)for(const r of rocks)if(Math.hypot(p.x-r.x,p.z-r.z)<r.T.r){gone=true;ringFx(p.x,p.z,0xd8cbff,.2,.8,.2,.6);r.shakeT=.12;break}
    if(!gone&&P.alive&&P.roll<=0&&Math.hypot(P.x-p.x,P.z-p.z)<.75){hurtPlayer(p.dmg,p.x-p.vx*.1,p.z-p.vz*.1,p.el);if(p.snow&&G.mode==='royale')bwSnowed(P,1.9);gone=true;ringFx(p.x,p.z,EL[p.el].hex,.2,1,.2,.8)}
    if(gone){scene.remove(p.m);eproj=eproj.filter(o=>o!==p)}}
  if(G.boss)drawBossBar(G.boss);
  // ---- rocks ----
  for(const r of rocks){r.rise=Math.min(1,r.rise+dt*1.5);r.shakeT=Math.max(0,r.shakeT-dt);r.g.position.set(r.x+(r.shakeT>0?rnd(-.08,.08):0),-2.4*(1-easeOut(r.rise)),r.z);r.flash.value=Math.max(0,r.flash.value-dt*5);if(r.crT){const u=r.g.children[0].material.uniforms.uCrack;u.value+=(r.crT-u.value)*(1-Math.exp(-10*dt))}if(r.bar.visible){r.bar.quaternion.copy(camera.quaternion);const f=clamp(r.hp/r.max);r.fl.scale.x=1.4*Math.max(.001,f);r.fl.position.x=-.7*(1-f)}}
  // ---- hazards ----
  for(const h of [...hazards]){h.t+=dt;
    if(h.kind==='bomb'){if(!h.m&&h.t>=0){const g=new THREE.Group(),mk=o=>new THREE.MeshBasicMaterial({color:0xff3b1f,transparent:true,opacity:o,depthWrite:false,depthTest:false});const rg=new THREE.Mesh(BOMB_RG,mk(1)),dk=new THREE.Mesh(DISK_G,mk(.35));rg.rotation.x=dk.rotation.x=-Math.PI/2;rg.scale.setScalar(h.r);rg.renderOrder=dk.renderOrder=4;g.add(rg,dk);g.position.set(h.x,.15,h.z);scene.add(g);h.m=g;h.dk=dk;h.rg=rg}
      if(h.m){const k=clamp(h.t/(h.dur||BOMB_T));bombTele(h,k,dt);h.dk.scale.setScalar(Math.max(.01,h.r*k));h.dk.material.opacity=.35+.35*k;h.rg.material.opacity=.75+.25*Math.abs(Math.sin(h.t*(8+14*k)))}}
    if(h.kind==='bomb'&&h.t>=(h.dur||BOMB_T)){if(h.m)scene.remove(h.m);bombBoom(h);if(P.alive&&P.roll<=0&&Math.hypot(P.x-h.x,P.z-h.z)<h.r+.4)hurtPlayer(h.dmg,h.x,h.z,'fire');ringFx(h.x,h.z,0xffb070,.4,h.r*1.15,.3,.8);for(let i=0;i<8;i++)ember(h.x+rnd(-1,1)*h.r*.6,rnd(.2,1),h.z+rnd(-1,1)*h.r*.6);shake=Math.max(shake,.18);sfx('slam');hazards=hazards.filter(o=>o!==h)}
    else if(h.kind==='puddle'){if(Math.hypot(P.x-h.x,P.z-h.z)<h.r)P.chill=Math.max(P.chill,.3);const out=seg(h.t,2.5,3);
      h.disc.material.opacity=.16*(1-out);h.edge.material.opacity=(.4+.25*Math.sin(h.t*6))*(1-out);
      h.ice.forEach((m,i)=>{m.position.y=-.8*(1-easeOut(clamp((h.t-i*.02)/.15)))-.8*out});
      if(Math.random()<dt*6){const a=rnd(0,6.28),d=Math.random()*h.r;trail(h.x+Math.sin(a)*d,rnd(.1,.6),h.z+Math.cos(a)*d,'water',.5,.8)}puddleTick(h,dt,out);
      if(h.t>=3){scene.remove(h.m);hazards=hazards.filter(o=>o!==h)}}}
  // ---- loot: xp gems fly to you, buffs tick ----
  for(const o of [...xpOrbs]){o.t+=dt;if(o.t<.35){o.vy-=14*dt;o.x+=o.vx*dt;o.z+=o.vz*dt;o.y=Math.max(.3,o.y+o.vy*dt)}else if(APP&&!o.pull&&!(o.pull=Math.hypot(P.x-o.x,P.z-o.z)<2.8+1.2*U.magnet)){o.y=.45+Math.sin(o.t*4)*.08}else{if(APP)o.t=Math.min(o.t,1.2);const dx=P.x-o.x,dz=P.z-o.z,d=Math.hypot(dx,dz)||1,sp=Math.min(d,(8+o.t*20)*dt);o.x+=dx/d*sp;o.z+=dz/d*sp;o.y+=(1.2-o.y)*Math.min(1,dt*6);
      if(d<.6&&P.alive){scene.remove(o.m);xpOrbs=xpOrbs.filter(q=>q!==o);gainXp(o.v||1);trail(P.x,1.4,P.z,'fire',.25,.9);if(APP)xpPing();else tone({f:1200+rnd(0,400),dur:.08,vol:.05});continue}}
    o.m.position.set(o.x,o.y,o.z);o.m.rotation.y+=dt*6}
  if(G.mode==='royale')royaleTick(dt,raw);
  if(P.buff){P.buff.t-=dt;if(P.buff.t<=0)P.buff=null}
  buffRing.visible=!!P.buff;if(P.buff){buffRing.material.color.setHex(BUFFS[P.buff.type][2]);buffRing.rotation.z+=dt*2;buffRing.material.opacity=P.buff.t<2&&Math.sin(t*20)>0?.2:.8}
  bubble.visible=P.shield>0;if(P.shield>0){bubble.rotation.y+=dt*.8;const pu=1+.03*Math.sin(t*4),a=P.shield>1?1:.6;bubble.scale.setScalar(pu);SHU.uA.value=a;shEdge.material.opacity=.9*a;shRing.material.opacity=(.55+.2*Math.sin(t*4))*a;shRing.rotation.z=-bubble.rotation.y}SHU.uF.value=Math.max(0,SHU.uF.value-dt*3);
  for(const r of rocks)if(Math.random()<dt*1.2)trail(r.x+rnd(-.6,.6),rnd(.5,2),r.z+rnd(-.6,.6),'gold',.5,.8);
  // ---- heal drops ----
  for(const d2 of [...drops]){d2.t+=dt;const dx=P.x-d2.x,dz=P.z-d2.z,d=Math.hypot(dx,dz);
    const MR=3.5+2*U.magnet;if(d<MR&&P.alive){const sp=Math.min(d,14*dt*(1+(MR-d)));d2.x+=dx/(d||1)*sp;d2.z+=dz/(d||1)*sp}
    d2.m.position.set(d2.x,.5+Math.sin(d2.t*4)*.15,d2.z);d2.m.rotation.y=d2.t*2.5;
    if(d<.8&&P.alive){healPlayer(15);scene.remove(d2.m);drops=drops.filter(o=>o!==d2)}else if(d2.t>12){scene.remove(d2.m);drops=drops.filter(o=>o!==d2)}}
  tickFx(dt)}
// fx + shards tick (also runs on the hero-pick screen while the game is paused)
function tickFx(dt){
  for(const f of [...fx]){f.t+=dt;if(f.kind==='qspike'&&f.m.isMesh&&!f.m.userData.hull)addHull(f.m,.07,OL_BLACK); /* skill crystal spikes (moon cleave, gem quake, x mark): black silhouette */const k4=clamp(f.t/f.life);
    if(f.kind==='ubeam'){const k=clamp(f.t/f.life),w=1.3*(1-.8*k);f.m.scale.set(w,30,w);f.m.material.opacity=.85*(1-k)}
    else if(f.kind==='ddisc'){const k=clamp(f.t/f.life);if(f.grow)f.dk.scale.setScalar(Math.max(.01,f.R*k));f.dk.material.opacity=(.3+.4*k)*WQ();f.rg.material.opacity=(.7+.3*Math.abs(Math.sin(f.t*(8+14*k))))*WQ()}
    else if(f.kind==='ring'){f.m.scale.setScalar(f.r0+(f.r1-f.r0)*easeOut(k4));f.mat.opacity=f.op*(f.life>.5?.5+.5*k4:1-k4)}
    else if(f.kind==='xm'){const a=k4<.1?k4/.1:1-seg(k4,.6,1);for(const[mt,o]of f.mats)mt.opacity=o*a}
    else if(f.kind==='xproj'){const sp=TXV==='G'?11:16;if(TXV==='G'){f.sc=(f.sc||0)-dt;if(f.sc<=0){f.sc=.07;for(const a of[.73,-.73]){const l=new THREE.Mesh(PLINE_G,new THREE.MeshBasicMaterial({color:new THREE.Color(EL[f.el].hex).lerp(new THREE.Color(0xffffff),.4),transparent:true,opacity:.8,blending:THREE.AdditiveBlending,depthWrite:false}));l.position.set(f.x,.08,f.z);l.rotation.y=Math.atan2(f.dx,f.dz)+a;l.scale.set(.16,.05,2.4);scene.add(l);fx.push({m:l,mat:l.material,t:0,life:.6,kind:'fade',s0:1,s1:1,o:.8})}}}
      if(f.idx===2&&!f.boom&&k4>.86){f.boom=1;txBoom(f)}
      if(TXV==='H'&&f.idx===2&&!f.hb&&k4>.88){f.hb=1;const w=new THREE.Mesh(BOMB_RG,HZM(new THREE.Color(EL[f.el].hex).getHex(),.95));w.rotation.x=-Math.PI/2;w.position.set(f.x,.2,f.z);fadeFx(w,.45,.5,5,.95);for(let i=0;i<8;i++)streakFx(f.x,1.1,f.z,i*Math.PI/4,4,{w:1.2,life:.4});shake=Math.max(shake,.4);hs(.08);for(const e of [...enemies]){if(e.state!=='dead'&&!e.T.boss&&Math.hypot(e.x-f.x,e.z-f.z)<4.5)hitEnemy(e,60+20*f.lv,{x:f.x,z:f.z,kb:7,el:f.el,bonus:1,kind:'sword'})}}f.x+=f.dx*sp*dt;f.z+=f.dz*sp*dt;f.m.position.set(f.x,1.1,f.z);const L=3.6*(1+.2*k4)*(k4>.85?1-seg(k4,.85,1):1),pu=1+.08*Math.sin(f.t*40);for(const c of f.m.children){if(c.userData.gem)continue;c.quaternion.copy(camera.quaternion);c.rotateZ(c.userData.a+(TXV==='C'?f.t*9:0));c.scale.set(L*pu*(c.userData.glow?1.3:1.1),L*(TXV==='A'?2.2:TXG?(c.userData.glow?5:3.2):2.6),1);c.scale.multiplyScalar(f.sz||1)} /* fat belly, tapered tips; C spins */txTick(f,dt);for(const mt of f.mats)mt.opacity=1-seg(k4,.7,1);ember(f.x+rnd(-.3,.3),1.1+rnd(-.3,.3),f.z+rnd(-.3,.3));
      for(const e of [...enemies,...rocks]){if(e.state==='spawn'||e.state==='dead'||f.set.has(e))continue;if(Math.hypot(e.x-f.x,e.z-f.z)<1.6+e.T.r){f.set.add(e);if(e.isRock)hitRock(e,60);else{hitEnemy(e,130+50*f.lv,{x:f.x-f.dx*2,z:f.z-f.dz*2,kb:f.idx===2?14:10,el:f.el,bonus:1,kind:'sword'});streakFx(e.x,1.1,e.z,.75,2.6,{life:.3});streakFx(e.x,1.1,e.z,-.75,2.6,{life:.3});ringFx(e.x,e.z,0xf5c76b,.3,1.8,.3,.9);hs(.04);
        if(TXV==='F'){streakFx(e.x,1.1,e.z,.73,5,{life:.4,w:1.6});streakFx(e.x,1.1,e.z,-.73,5,{life:.4,w:1.6});hs(.1);shake=Math.max(shake,.3);for(let i=0;i<9;i++){const m2=new THREE.Mesh(shardG,ARROW_M[f.el]),a=Math.random()*6.28,sp2=rnd(4,8);m2.position.set(e.x,rnd(.6,1.6),e.z);m2.scale.setScalar(rnd(1,1.6));scene.add(m2);shards.push({m:m2,vx:Math.cos(a)*sp2,vz:Math.sin(a)*sp2,vy:rnd(3,7),rx:rnd(-9,9),rz:rnd(-9,9),t:0,life:rnd(.5,.8)})}const w=new THREE.Mesh(BOMB_RG,HZM(0xffffff,.95));w.rotation.x=-Math.PI/2;w.position.set(e.x,.2,e.z);fadeFx(w,.3,.4,2.8,.95)}}}}}
    else if(f.kind==='cwave'){const sp=18;f.x+=f.dx*sp*dt;f.z+=f.dz*sp*dt;f.m.position.set(f.x,.2,f.z);f.sp-=dt;
      if(f.sp<=0){f.sp=.05;const m2=new THREE.Mesh(quakeG,ARROW_M[f.el]);const x2=clamp(f.x,-ARENA+.5,ARENA-.5),z2=clamp(f.z,-ARENA+.5,ARENA-.5);m2.position.set(x2,-2,z2);m2.rotation.set(rnd(-.3,.3),rnd(0,6),rnd(-.3,.3));m2.scale.setScalar(rnd(.5,.75));scene.add(m2);fx.push({m:m2,t:0,life:.6,kind:'qspike',x:x2,z:z2,set:f.set,el:f.el,up:false,dmg:0});for(const o of[-1.6,1.6]){const m3=new THREE.Mesh(quakeG,ARROW_M[f.el]),x3=clamp(x2+f.dz*o,-ARENA+.5,ARENA-.5),z3=clamp(z2-f.dx*o,-ARENA+.5,ARENA-.5);m3.position.set(x3,-2,z3);m3.rotation.set(rnd(-.4,.4),rnd(0,6),rnd(-.4,.4));m3.scale.setScalar(rnd(.35,.5));scene.add(m3);fx.push({m:m3,t:0,life:.55,kind:'qspike',x:x3,z:z3,set:f.set,el:f.el,up:false,dmg:0})}}
      for(const e of [...enemies,...rocks]){if(e.state==='spawn'||e.state==='dead'||f.set.has(e))continue;if(Math.hypot(e.x-f.x,e.z-f.z)<2.7+e.T.r){f.set.add(e);if(e.isRock)hitRock(e,60);else hitEnemy(e,55+25*f.lv,{x:f.x-f.dx,z:f.z-f.dz,kb:8,el:f.el,bonus:1,kind:'sword'})}}}
    else if(f.kind==='qspike'){const q=f.t;f.m.position.y=q<0?-2:-2*(1-easeOut(clamp(q/.07)))-2*clamp((q-.45)/.25);
      if(!f.up&&q>=0){f.up=true;if(f.dmg!==0)for(const e of [...enemies]){if(e.state==='spawn'||e.state==='dead'||f.set.has(e))continue;if(Math.hypot(e.x-f.x,e.z-f.z)<1.2+e.T.r){f.set.add(e);e.stun=Math.max(e.stun||0,.9);hitEnemy(e,f.dmg??(40+20*U.quake),{x:f.x,z:f.z-1,kb:3,el:f.el,bonus:1,kind:'skill'})}}
        if(f.dmg!==0)for(const rk of [...rocks])if(!f.set.has(rk)&&Math.hypot(rk.x-f.x,rk.z-f.z)<1.2+rk.T.r){f.set.add(rk);hitRock(rk,50)}
        for(let j=0;j<3;j++){const cm=bp(shardG,ARROW_M[f.el]);cm.position.set(f.x,.3,f.z);shards.push({m:cm,vx:rnd(-2,2),vz:rnd(-2,2),vy:rnd(3,5),rx:rnd(-8,8),rz:rnd(-8,8),t:0,life:.5})}trail(f.x,.3,f.z,f.el,.4,1.5)}}
    else if(f.kind==='nwave'){const r=.8+(f.R-.8)*easeOut(k4);f.m.scale.setScalar(r);f.m.material.opacity=.8*(1-k4);
      for(const q of f.ms){q.m.position.set(f.x+Math.sin(q.a)*r,.2+q.h*Math.sin(Math.PI*Math.min(1,k4*1.4)),f.z+Math.cos(q.a)*r);q.m.scale.setScalar(q.s*(.6+.6*Math.sin(Math.PI*k4)+.2));q.m.rotation.x+=dt*6}
      for(const e of [...enemies]){if(e.state==='spawn'||e.state==='dead'||f.hit.has(e))continue;if(Math.hypot(e.x-f.x,e.z-f.z)<r+e.T.r){f.hit.add(e);hitEnemy(e,f.dmg||90,{x:f.x,z:f.z,kb:12,el:f.el,bonus:1,kind:'nova'})}}
      for(const rk of [...rocks]){if(!f.hit.has(rk)&&Math.hypot(rk.x-f.x,rk.z-f.z)<r+rk.T.r){f.hit.add(rk);hitRock(rk,60)}}
      if(f.t>=f.life){for(const q of f.ms){const p2=q.m.position;shards.push({m:q.m,vx:Math.sin(q.a)*rnd(3,6),vz:Math.cos(q.a)*rnd(3,6),vy:rnd(2,5),rx:rnd(-8,8),rz:rnd(-8,8),t:0,life:rnd(.4,.7)});if(Math.random()<.4)trail(p2.x,p2.y,p2.z,f.el,.3,1.3)}f.ms=[]}}
    else if(f.kind==='cres'){f.m.scale.setScalar(f.base*(.85+.15*easeOut(clamp(f.t/f.rev))));f.blade.scale.y=1-.85*seg(f.t,f.life-.14,f.life);f.gl.material.opacity=(.32*clamp(f.t/f.rev)*(1-k4))*AQ()}
    else if(f.kind==='streak'){if(f.t<0){f.m.visible=false;continue}f.m.visible=true;const g2=easeOut(clamp(f.t/.07)),k2=clamp(f.t/f.life);f.m.quaternion.copy(camera.quaternion);f.m.rotateZ(f.ang);
      f.m.scale.set(f.len*(g2+.08*k2),f.len*f.w*(1.35-.35*g2)*(1-.65*seg(k2,.35,1)),1);f.mat.opacity=g2*(1-seg(k2,.45,1))*AQ()}
    else if(f.kind==='pline'){if(f.t<0){f.mat.opacity=0}else{f.mat.opacity=(f.t<.08?f.t/.08:1-seg(k4,.3,1))*AQ();f.m.scale.x=f.m.scale.y=.12+.1*Math.sin(f.t*30)}}
    else if(f.kind==='pgrow'){f.m.scale.setScalar(.2+(f.m.userData.s-.2)*easeOut(k4))}
    else if(f.kind==='ppop'){if(!f.p1&&f.t>=.16){f.p1=1;prismShatter(f.list);for(const e of f.list)prismPop(e,1,false);shake=Math.max(shake,.35);hs(.08);sfx('shatter');sfx('slam')}
      if(f.lv>=3&&!f.p2&&f.t>=.44){f.p2=1;for(const e of f.list)prismPop(e,.6,true);shake=Math.max(shake,.4);sfx('shatter')}
      if(f.t>=f.life||(f.p1&&f.lv<3)){for(const e of f.list){if(e.pmk){e.g.remove(e.pmk);e.pmk=null}e.pmark=0}if(f.p1&&f.lv<3)f.t=f.life}}
    else if(f.kind==='burst'){f.m.scale.setScalar(f.r0+(f.r1-f.r0)*easeOut(k4));f.mat.opacity=(1-k4)*(1-k4)}
    else if(f.kind==='suck'){const k=ease(clamp(f.t/f.life)),p=f.m.position;p.x+=(f.tx-p.x)*k*.35;p.y+=(f.ty-p.y)*k*.35;p.z+=(f.tz-p.z)*k*.35;f.m.scale.setScalar(1-k*.6)}
    else if(f.kind==='solPlus'){f.m.quaternion.copy(camera.quaternion);f.m.position.y=f.y+1.52*easeOut(k4);f.m.scale.setScalar(.50+.59*Math.sin(k4*Math.PI));f.mat.opacity=.94*(1-k4)}
    else if(f.kind==='echo'){for(const c of f.m.children)c.material.opacity=.45*(1-k4)}
    else if(f.kind==='fade'){if(f.spin){const S=f.spin,a=S.a+f.t*9;f.m.position.set(S.x+Math.sin(a)*S.d,S.y+f.t*3,S.z+Math.cos(a)*S.d)}const s2=f.s0+(f.s1-f.s0)*ease(k4);if(f.s0!==f.s1)f.m.scale.set(s2,s2,s2);f.mat.opacity=f.o*(1-k4)}
    else if(f.kind==='sky'){const p=f.m.position,d=f.dir;p.addScaledVector(d,48*dt);for(let i=0;i<3;i++){const b=1.2+i*.8;trail(p.x-d.x*b+rnd(-.15,.15),p.y-d.y*b,p.z-d.z*b+rnd(-.15,.15),'gold',.5,2.4)}}
    else if(f.kind==='bolt'){f.jt-=dt;if(f.jt<=0&&k4<.7){f.jt=.045;boltLay(f.m,f.gen())}const o=(1-k4)*(.75+.25*Math.random());f.m.children.forEach((m,i)=>m.material.opacity=i&1?o*.75:o);if(f.br){f.br.children.forEach(m=>m.material.opacity=o*.6);if(k4>=.98){scene.remove(f.br);f.br=null}}}
    else if(f.kind==='ghost'){f.mat.opacity=.4*(1-k4)*(1-k4)}
    else if(f.kind==='trail'){f.m.scale.setScalar(f.s0*(1-k4));f.m.rotation.y+=dt*8}
    else if(f.kind==='smoke'){f.m.position.y+=f.vy*dt;f.m.scale.setScalar(f.s0*(1+1.3*k4));f.mat.opacity=f.op*Math.sin(Math.PI*k4)}
    else if(f.kind==='kslash'){f.mat.opacity=1-k4;f.m.scale.set(f.sc*(1+k4*.75),f.sc*(1-k4*.85),1)}
    else if(f.kind==='kcollapse'){if(f.t<f.hold){if(f.isBot&&typeof brWhite==='function')brWhite(f.e,1)}else{const u=clamp((f.t-f.hold)/(f.life-f.hold)),sc=1-u*.78;f.target.scale.set(sc,sc*(1+u*.35),sc);f.target.rotation.y+=dt*18;f.ring.scale.setScalar(f.r0*(1-u)+.18)}
      if(f.t>=f.life){scene.remove(f.ring);f.ringMat.dispose();sfx('shatter');if(f.isBot){G.slowmo=Math.max(G.slowmo||0,.2);sfx('slam')}shake=Math.max(shake,f.isBot?.42:.22);
        const cnt=f.isBot?(shards.length>160?12:30):(shards.length>160?5:14);
        for(let i=0;i<cnt;i++){const a=(i/cnt)*Math.PI*2+rnd(-.25,.25),sp=rnd(3.5,9.5)*(f.isBot?1.35:1.1);
          if(f.isBot){const pair=i%3===0?['#ffffff',f.cols[0]]:f.cols;iceShard(f.x+rnd(-.25,.25),1.1+rnd(-.2,.6),f.z+rnd(-.25,.25),pair,rnd(1,1.95),Math.cos(a)*sp,rnd(3.6,8.2),Math.sin(a)*sp,rnd(.9,1.4))}
          else{const m=bp(shardG,shardMat(f.cols));m.position.set(f.x,.55*f.sz+rnd(0,.6*f.sz),f.z);m.scale.setScalar(f.sz*rnd(.8,1.45));shards.push({m,vx:Math.cos(a)*sp,vz:Math.sin(a)*sp,vy:rnd(3.5,7.8),rx:rnd(-8,8),rz:rnd(-8,8),t:0,life:rnd(.85,1.25)})}}
        ringFx(f.x,f.z,f.isBot?0xff4d6d:EL[f.el].hex,.3,f.isBot?4.4:2.8*f.sz,.5,.95);ringFx(f.x,f.z,0xffffff,.25,f.isBot?2.9:2*f.sz,.34,.9);
        for(let j=0,tn=f.isBot?14:6;j<tn;j++)trail(f.x+rnd(-.9,.9),rnd(.4,2.2),f.z+rnd(-.9,.9),f.isBot?'gold':f.el,f.isBot?.85:.5,f.isBot?1.75:1.4)}}
    else if(f.kind==='ember'){f.m.position.y+=f.vy*dt;f.m.scale.setScalar(1-k4)}
    else{f.mat.opacity=f.op*(1-k4);f.m.scale.setScalar((f.m.userData.base||1)*(1+.25*k4))}
    if(f.t>=f.life){if(!bfree(f.m))scene.remove(f.m);if(f.kind==='bolt'||f.kind==='echo'){if(f.br)scene.remove(f.br);f.m.children.forEach(m=>m.material.dispose())}if(f.mat&&(f.kind==='ring'||f.kind==='smoke'||f.kind==='fade'||f.kind==='solPlus'||f.kind==='kslash'))f.mat.dispose();f.dead=1}}
  fx=fx.filter(f=>!f.dead);
  for(const s2 of [...shards]){s2.t+=dt;s2.vy-=18*dt;const m=s2.m;if(m.isMesh&&!m.userData.hull)addHull(m,.06,OL_BLACK); /* shatter pieces: black silhouette */m.position.x+=s2.vx*dt;m.position.z+=s2.vz*dt;m.position.y=Math.max(.05,m.position.y+s2.vy*dt);
    if(m.position.y<=.05){s2.vx*=.85;s2.vz*=.85;s2.vy=Math.abs(s2.vy)*.3}m.rotation.x+=s2.rx*dt;m.rotation.z+=s2.rz*dt;
    const k5=seg(s2.t,s2.life*.6,s2.life);if(k5>0)m.scale.multiplyScalar(1-k5*.2);if(s2.t>=s2.life){if(!bfree(m))scene.remove(m);s2.dead=1}}
  shards=shards.filter(s2=>!s2.dead);
}
// crystal crescent slash: the swing becomes a band of faceted gem for a beat, then shatters into chunky shards
function crescentGeo(r=2.1,span=2.3,N=20,full=false,inn){const Pp=[],F=[];let id=0;
  const sec=k=>{const a=-span/2+span*k,w=SW(k,full),d=[Math.sin(a),0,Math.cos(a)],at=(rr,y)=>[d[0]*rr,y,d[2]*rr];
    const o2=r+.18*w,i2=inn==null?r-.5*w:r-(r-inn)*Math.pow(w,.5),m2=(o2+i2)/2;return[at(o2,0),at(m2,.14*w),at(i2,0),at(m2,-.14*w)]};
  for(let i=0;i<N;i++){const A=sec(i/N),B=sec((i+1)/N);for(let j=0;j<4;j++){const j2=(j+1)%4;Pp.push(...A[j],...B[j],...B[j2],...A[j],...B[j2],...A[j2]);F.push(id,id,id,id+1,id+1,id+1);id+=2}}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(Pp,3));g.setAttribute('fid',new THREE.Float32BufferAttribute(F,1));return g}
// glow under the slash: a flat fan with the same taper (thin tail, thick head), drawn on the ground plane like the blade
const SW=(k,full)=>full?.2+.8*k:Math.max(.04,Math.sin(Math.PI/2*k)**1.6*Math.min(1,(1-k)*7)**.5);
function fanGeo(R,inn,span,N,full){const P2=[];const pt=(k,rr)=>{const a=-span/2+span*k;return[Math.sin(a)*rr,0,Math.cos(a)*rr]};
  for(let i=0;i<N;i++){const k0=i/N,k1=(i+1)/N,i0=R-(R-inn)*SW(k0,full),i1=R-(R-inn)*SW(k1,full),o0=pt(k0,R),o1=pt(k1,R),n0=pt(k0,i0),n1=pt(k1,i1);P2.push(...o0,...n1,...o1,...o0,...n0,...n1)}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(P2,3));return g}
const FAN_S=fanGeo(2.35,.45,2.3,40,false),FAN_FULL=fanGeo(2.5,.6,Math.PI*2,64,true);
const CRES=crescentGeo(),CRES_S=crescentGeo(2.1,2.3,20,false,.45),CRES_FULL=crescentGeo(2.2,Math.PI*2,40,true,.6),chunkG=gemGeo([[0,0],[.16,.08],[.2,.22],[.13,.36],[0,.42]],5);
// dir -1: reveal starts on the sword side (forehand), 1: from the off side (backhand / spins). tilt lifts the sword side.
function slashFx(spin,tilt,scl,dir=1,o={}){const EK=o.el||P.el,MAT=o.mat||ARROW_M[EK],HX=o.hex??EL[EK].hex,g=new THREE.Group(),inner=new THREE.Group(),span=spin?Math.PI*2:2.3,sc=(WEAP.sword.reach+.5*U.arc)/2.4*(scl||1),geo=spin?CRES_FULL:CRES_S,n=geo.attributes.position.count;
  const blade=new THREE.Mesh(geo,MAT);inner.add(blade);
  const gl=new THREE.Mesh(spin?FAN_FULL:FAN_S,new THREE.MeshBasicMaterial({color:HX,transparent:true,opacity:0,blending:THREE.AdditiveBlending,depthWrite:false,side:THREE.DoubleSide}));
  inner.add(gl);const tl=spin?0:(tilt??.22);inner.rotation.z=dir<0?tl+Math.PI:tl;g.add(inner);
  const ang=o.ang??P.face,OX=o.x??P.x,OZ=o.z??P.z;g.position.set(OX,o.y??1.05+air.position.y*.85,OZ);g.rotation.y=ang;scene.add(g);
  const f={m:g,gl,blade,t:0,life:o.life||.36,rev:o.rev||.075,kind:'cres',base:sc,span,face:ang,x:OX,z:OZ,el:EK,spin,mat:o.mat};
  // fade: the tail dissolves along the swing and the band thins; nothing shrinks back toward the hero
  blade.onBeforeRender=()=>{const r=easeOut(clamp(f.t/f.rev)),e=ease(seg(f.t,f.life-.14,f.life)),a=Math.floor(e*n/24)*24,b=Math.max(a+24,Math.ceil(r*n/24)*24);geo.setDrawRange(a,Math.min(n,b)-a)};
  const gg=gl.geometry,gn=gg.attributes.position.count;gl.onBeforeRender=()=>{const r=easeOut(clamp(f.t/f.rev)),e=ease(seg(f.t,f.life-.2,f.life)),a=Math.floor(e*gn/6)*6,b=Math.max(a+6,Math.ceil(r*gn/6)*6);gg.setDrawRange(a,Math.min(gn,b)-a)};fx.push(f)}
// gem nova wave: a ring of crystal chunks rolls out from the hero, hits enemies as it reaches them, shatters at the edge
function novaWave(el,R,dmg=90){const n=40,ms=[];for(let i=0;i<n;i++){const m=new THREE.Mesh(chunkG,ARROW_M[el]);m.rotation.set(rnd(0,6),rnd(0,6),rnd(0,6));m.castShadow=true;scene.add(m);ms.push({m,a:i/n*Math.PI*2+rnd(-.04,.04),s:rnd(1,1.6),h:rnd(.3,1)})}
  const lead=new THREE.Mesh(new THREE.RingGeometry(.94,1,64),new THREE.MeshBasicMaterial({color:0xffffff,transparent:true,opacity:.8,blending:THREE.AdditiveBlending,depthWrite:false}));lead.rotation.x=-Math.PI/2;lead.position.set(P.x,.06,P.z);scene.add(lead);
  fx.push({m:lead,t:0,life:.5,kind:'nwave',ms,x:P.x,z:P.z,R,el,dmg,hit:new Set()})}
function shatterCres(f){const n=f.spin?28:18;
  for(let i=0;i<n;i++){const la=-f.span/2+f.span*i/(n-1),a=la+f.face,rr=rnd(1.75,2.3)*f.base,x=f.x+Math.sin(a)*rr,z=f.z+Math.cos(a)*rr;
    const m=new THREE.Mesh(chunkG,ARROW_M[f.el]);m.position.set(x,1.05+rnd(-.15,.15),z);m.rotation.set(rnd(0,6),rnd(0,6),rnd(0,6));m.scale.setScalar(rnd(.8,1.4)*f.base);m.castShadow=true;scene.add(m);
    shards.push({m,vx:Math.sin(a)*rnd(2,4.5),vz:Math.cos(a)*rnd(2,4.5),vy:rnd(1,3.5),rx:rnd(-8,8),rz:rnd(-8,8),t:0,life:rnd(.45,.7)});if(i%2)trail(x,1.1,z,f.el,.3,1.2)}}
// Boss HP is shown as stacked colour layers (x4 -> x1): each one empties fast and reveals the next, so hits feel like progress.
const BOSS_LAYERS=['#f0506b','#ff9f2e','#3fa9f5','#a66cff']; // bottom (last) -> top (first)
function drawBossBar(b){const n=BOSS_LAYERS.length,left=clamp(b.hp/b.max)*n,i=Math.max(0,Math.ceil(left-1e-6)-1),bar=$('bossBar'),fill=$('bossFill'),tag=$('bossE');
  fill.style.width=clamp(left-i)*100+'%';$('bossGhost').style.width=clamp(clamp(b.ghost/b.max)*n-i)*100+'%';
  if(b.topLayer===i&&tag.firstChild)return;const broke=b.topLayer>i;b.topLayer=i;
  fill.style.setProperty('background',BOSS_LAYERS[i],'important');bar.style.setProperty('background',i?BOSS_LAYERS[i-1]:'rgba(28,19,21,.3)','important');
  tag.innerHTML=i?'<b>\u00d7'+(i+1)+'</b>':'<b></b>';
  if(broke){tag.firstChild.animate([{scale:2},{scale:1}],{duration:380,easing:'ease-out'});bar.animate([{filter:'brightness(2.6)'},{filter:'brightness(1)'}],{duration:320})}}
