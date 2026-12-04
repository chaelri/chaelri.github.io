'use strict';
/* Three heroes share the arena position. Each keeps health and ultimate charge; the standard bearer's effects stay active while another hero fights. */
const TEAM={active:'sword',members:{sword:{hp:100,max:100,charge:0},bow:{hp:100,max:100,charge:0},support:{hp:125,max:125,charge:0}},flag:null,flagTime:0,rootCD:0,ultTime:0,healTick:0,swapCD:0,swapAnim:0,pending:null,swordSlots:[]};
const teamEl=document.createElement('div');teamEl.id='teamSwitch';teamEl.innerHTML='<button data-team="sword">1 <b>kael</b><i></i></button><button data-team="bow">2 <b>wren</b><i></i></button><button data-team="support">3 <b>standard bearer</b><i></i></button>';document.querySelector('#stage').append(teamEl);
const skillEl=document.createElement('div');skillEl.id='supportSkills';skillEl.innerHTML='<button data-support="flag">E · rally flag</button><button data-support="root">R · binding roots</button><button data-support="ult">F · rally cry</button>';document.querySelector('#stage').append(skillEl);
const pole=new THREE.Group();pole.position.set(0,HAND,0);elR.add(pole);const shaft=new THREE.Mesh(new THREE.CylinderGeometry(.045,.045,2,6),new THREE.MeshStandardMaterial({color:0x76552a}));shaft.position.y=.7;pole.add(shaft);const cloth=new THREE.Mesh(new THREE.PlaneGeometry(.8,.55),new THREE.MeshStandardMaterial({color:0xf5c76b,side:THREE.DoubleSide,roughness:1}));cloth.position.set(.38,1.4,0);pole.add(cloth);pole.visible=false;const pickPole=pole.clone();hero3.parts.elbows[1].add(pickPole);pickPole.visible=true;const worldFlag=pole.clone();worldFlag.position.set(0,0,0);worldFlag.visible=false;scene.add(worldFlag);
const flagDisc=new THREE.Mesh(new THREE.RingGeometry(3.7,3.84,64),new THREE.MeshBasicMaterial({color:0xf5c76b,transparent:true,opacity:.7,depthWrite:false,side:THREE.DoubleSide}));flagDisc.rotation.x=-Math.PI/2;flagDisc.visible=false;scene.add(flagDisc);
const teamButtons=[...teamEl.querySelectorAll('button')];
for(const button of teamButtons){
  button.setAttribute('aria-label',button.querySelector('b').textContent);
  button.setAttribute('aria-keyshortcuts',button.textContent.trim()[0]);
}
const SWAP_ANIM=.22;
function teamRender(){
  teamEl.style.display=G.title||G.demo?'none':'flex';
  skillEl.style.display=!G.title&&TEAM.active==='support'?'flex':'none';
  for(const b of teamButtons){
    const k=b.dataset.team,m=TEAM.members[k],active=k===TEAM.active;
    b.classList.toggle('on',active);
    b.setAttribute('aria-pressed',active);
    b.disabled=m.hp<=0;
    b.querySelector('i').style.width=Math.max(0,m.hp/m.max*100)+'%';
  }
  skillEl.querySelector('[data-support=flag]').disabled=TEAM.flagTime>0;
  skillEl.querySelector('[data-support=root]').disabled=TEAM.rootCD>0;
  skillEl.querySelector('[data-support=ult]').disabled=P.charge<1;
}
function swapBlocked(){
  return TEAM.swapCD>0||heroLocked()||skBusy()||P.roll>0||P.novaT>0||P.stormT>0||KA.ult;
}
function teamSwitch(k,force=false){
  if(G.title||G.paused||!P.alive||(!force&&G.demo))return;
  if(k===TEAM.active){TEAM.pending=null;return}
  if(!(TEAM.members[k]?.hp>0))return;
  // Finish committed moves before swapping. A knockout still brings in a teammate immediately.
  if(!force&&swapBlocked()){
    TEAM.pending={hero:k,run:G.runId,time:1};
    return;
  }
  TEAM.pending=null;
  const old=TEAM.members[TEAM.active];
  old.hp=P.hp;old.max=P.max;old.charge=P.charge;
  if(TEAM.active==='sword')TEAM.swordSlots=P.slots.slice();

  TEAM.active=k;
  const m=TEAM.members[k];
  P.max=m.max;P.hp=m.hp;P.charge=m.charge;
  hpGhost=P.hp;hpGhostWait=0;
  P.inv=Math.max(P.inv,.45);
  P.qk=null;P.mv=null;P.atkT=-1;P.cd=.15;P.hurtT=0;
  if(force)P.roll=P.dashT=P.xT=P.whirlT=P.quakeT=P.spinT=P.novaT=P.stormT=0;
  G.cls=k==='support'?'sword':k;
  wrenMode(k==='bow');
  if(k==='bow'){
    Object.assign(WEAP.bow,WK.B.bow);
    P.slots=['snipe','snare'];
    U.snipe=Math.max(U.snipe,1);
  }else{
    P.slots=k==='support'?[]:TEAM.swordSlots.slice();
  }
  renderActs();
  hero.setPalette(skinOf(k));
  setWeapon(G.cls);
  if(k==='support'){
    setKnight(false);setScout(false);sword.visible=false;backSword.visible=false;
  }
  pole.visible=k==='support';
  TEAM.swapCD=.55;TEAM.swapAnim=SWAP_ANIM;
  hero.g.scale.setScalar(.9);
  ringFx(P.x,P.z,k==='support'?0xf5c76b:k==='bow'?0x35c9e2:0xf472b6,.35,2.6,.28,.75);
  sfx('roll');
  renderHp();teamRender();
}
function supportCast(k){if(TEAM.active!=='support'||G.title||G.paused||!P.alive)return;if(k==='flag'&&TEAM.flagTime<=0){TEAM.flagTime=9;flagDisc.position.set(P.x,.1,P.z);flagDisc.visible=true;worldFlag.position.set(P.x,0,P.z);worldFlag.visible=true;ringFx(P.x,P.z,0xf5c76b,.4,4,.4,.8);sfx('levelUp')}if(k==='root'&&TEAM.rootCD<=0){TEAM.rootCD=9;for(const e of enemies)if(e.state!=='dead'&&Math.hypot(e.x-P.x,e.z-P.z)<6){e.root=Math.max(e.root||0,2.2);ringFx(e.x,e.z,0x4ade9f,.3,1.7,.3,.8)}sfx('root')}if(k==='ult'&&P.charge>=1){P.charge=0;TEAM.ultTime=8;TEAM.healTick=0;ringFx(P.x,P.z,0xf5c76b,.5,6,.4,.9);sfx('levelUp')}teamRender()}
document.querySelector('#nova').addEventListener('pointerdown',e=>{if(TEAM.active==='support'){e.preventDefault();e.stopImmediatePropagation();supportCast('ult')}},true);
// The global double-tap guard suppresses synthetic clicks after rapid touch taps.
teamEl.addEventListener('touchend',e=>{
  const b=e.target.closest('button');
  if(!b||b.disabled)return;
  e.preventDefault();
  teamSwitch(b.dataset.team);
},{passive:false});
teamEl.addEventListener('click',e=>{const b=e.target.closest('button');if(b)teamSwitch(b.dataset.team)});skillEl.addEventListener('click',e=>{const b=e.target.closest('button');if(b)supportCast(b.dataset.support)});
addEventListener('keydown',e=>{if(G.title||G.paused||e.repeat)return;if(['Digit1','Digit2','Digit3'].includes(e.code)){teamSwitch({Digit1:'sword',Digit2:'bow',Digit3:'support'}[e.code]);return}if(TEAM.active==='support'&&['KeyE','KeyR','KeyF'].includes(e.code)){e.preventDefault();e.stopImmediatePropagation();supportCast({KeyE:'flag',KeyR:'root',KeyF:'ult'}[e.code])}},true);
function teamTick(dt,raw){
  if(G.title){TEAM.pending=null;return}
  TEAM.swapCD=Math.max(0,TEAM.swapCD-raw);
  const req=TEAM.pending;
  if(req){
    req.time-=raw;
    if(req.run!==G.runId||req.time<=0||!P.alive||G.demo||TEAM.members[req.hero].hp<=0){
      TEAM.pending=null;
    }else if(!swapBlocked()){
      teamSwitch(req.hero);
    }
  }
  TEAM.flagTime=Math.max(0,TEAM.flagTime-dt);TEAM.rootCD=Math.max(0,TEAM.rootCD-dt);TEAM.ultTime=Math.max(0,TEAM.ultTime-dt);if(TEAM.swapAnim>0){TEAM.swapAnim=Math.max(0,TEAM.swapAnim-raw);hero.g.scale.setScalar(1-.1*Math.pow(TEAM.swapAnim/SWAP_ANIM,2))}flagDisc.visible=TEAM.flagTime>0;worldFlag.visible=TEAM.flagTime>0;if(TEAM.flagTime>0){flagDisc.material.opacity=.45+.2*Math.sin(G.time*5);flagDisc.rotation.z+=dt*.15}if(TEAM.ultTime>0){TEAM.healTick-=dt;if(TEAM.healTick<=0){TEAM.healTick=1;for(const m of Object.values(TEAM.members))m.hp=Math.min(m.max,m.hp+3);P.hp=Math.min(P.max,P.hp+3);renderHp()}}TEAM.members[TEAM.active].hp=P.hp;TEAM.members[TEAM.active].max=P.max;TEAM.members[TEAM.active].charge=P.charge;teamRender()}
const teamStart=startGame;startGame=function(){const supportStart=G.cls==='support';if(supportStart)G.cls='sword';teamStart.apply(this,arguments);TEAM.active=G.cls==='bow'?'bow':'sword';TEAM.swordSlots=G.cls==='bow'?[]:P.slots.slice();for(const [k,m] of Object.entries(TEAM.members)){m.max=k===TEAM.active?P.max:k==='support'?125:100;m.hp=m.max;m.charge=0}TEAM.flagTime=TEAM.rootCD=TEAM.ultTime=TEAM.swapCD=TEAM.swapAnim=0;TEAM.pending=null;pole.visible=false;flagDisc.visible=false;worldFlag.visible=false;if(supportStart)teamSwitch('support');teamRender()};
if(new URLSearchParams(location.search).has('review'))window.gemReview={go(id){if(!G.title){enterMenus();SCR.go('lobby')}if(id==='arena'){SCR.go('modes');startSurvival();return}screenWash(()=>{if(id==='chars')showClass('modes');else if(id==='story')openStory();else SCR.go(id)})}};
