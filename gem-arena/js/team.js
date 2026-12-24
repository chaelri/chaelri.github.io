'use strict';
/* Three heroes share the arena position. Each keeps health and ultimate charge; the standard bearer's effects stay active while another hero fights. */
const TEAM_BASE={sword:100,bow:100,support:125};
const TEAM={active:'sword',enabled:false,members:Object.fromEntries(Object.entries(TEAM_BASE).map(([k,max])=>[k,{hp:max,max,charge:0,guard:0}])),swapCD:0,swapAnim:0,pending:null,slots:{sword:[],bow:[],support:[]}};
const teamEl=document.createElement('div');teamEl.id='teamSwitch';teamEl.innerHTML='<button data-team="sword"><span class="tm"><b>kael</b></span><span class="av"><img alt=""></span><i></i><em></em></button><button data-team="bow"><span class="tm"><b>wren</b></span><span class="av"><img alt=""></span><i></i><em></em></button><button data-team="support"><span class="tm"><b>sol</b></span><span class="av"><img alt=""></span><i></i><em></em></button>';document.querySelector('#stage').append(teamEl);
function teamAvatars(){
  try{
    const sz=192,rt=new THREE.WebGLRenderTarget(sz,sz),sc=new THREE.Scene(),cam=new THREE.PerspectiveCamera(28,1,.1,20),wp=new THREE.Vector3();
    sc.add(new THREE.AmbientLight(0xffffff,.7));
    const dl=new THREE.DirectionalLight(0xffffff,.9);dl.position.set(1.5,3,2.5);sc.add(dl);
    const cv=document.createElement('canvas');cv.width=cv.height=sz;
    const cx=cv.getContext('2d'),img=cx.createImageData(sz,sz),buf=new Uint8Array(sz*sz*4);
    const oldBg=renderer.getClearColor(new THREE.Color()),oldA=renderer.getClearAlpha();
    renderer.setClearColor(0x000000,0);
    for(const k of['sword','bow','support']){
      const h=buildGemChibi({palette:skinOf(k),joints:true});
      if(k==='support')buildDuskWarden(h,{plain:true}).show(true); // Charlie: every icon like sol's, a clean gem head in the hero's colour
      const meshes=[];h.g.traverse(o=>{if(o.isMesh&&o.material.isShaderMaterial)meshes.push(o)});
      for(const o of meshes)addHull(o,.08,OL_BLACK);
      h.g.rotation.y=.26;sc.add(h.g);
      h.g.updateMatrixWorld(true);h.parts.neck.getWorldPosition(wp);
      cam.position.set(.52,wp.y+.48,2.55);cam.lookAt(0,wp.y+.40,0);
      renderer.setRenderTarget(rt);renderer.clear();renderer.render(sc,cam);
      renderer.readRenderTargetPixels(rt,0,0,sz,sz,buf);
      for(let y=0;y<sz;y++)img.data.set(buf.subarray((sz-1-y)*sz*4,(sz-y)*sz*4),y*sz*4);
      cx.putImageData(img,0,0);
      teamEl.querySelector(`[data-team="${k}"] .av img`).src=cv.toDataURL('image/png');
      sc.remove(h.g);
    }
    renderer.setRenderTarget(null);renderer.setClearColor(oldBg,oldA);rt.dispose();
  }catch(e){}
}
teamAvatars();
const SOL_SKILLS=[
  ['flag','Q','Rally Flag','<path d="M5 21V3m0 1c5-4 8 4 14 0v10c-6 4-9-4-14 0M3 21h12"/>'],
  ['aegis','R','Vortex Banner','<path d="M12 3a9 9 0 1 1-6.4 2.6"/><path d="M12 7a5 5 0 1 1-3.5 1.5"/><circle cx="12" cy="12" r="2" fill="currentColor"/>'],
  ['ult','F','Healing Standard','<path d="M12 21S4 16 4 10a4 4 0 0 1 8 0 4 4 0 0 1 8 0c0 6-8 11-8 11Zm0-12v7m-3-3h6m-3-11v2"/>'],
];
const skillEl=document.createElement('div');
skillEl.id='supportSkills';
skillEl.innerHTML=SOL_SKILLS.map(([id,key,name,icon])=>`<button type="button" data-support="${id}" aria-label="${name}" aria-keyshortcuts="${key}" title="${name}"><svg viewBox="0 0 24 24" aria-hidden="true">${icon}</svg><span>${name}</span><kbd>${key}</kbd></button>`).join('');
document.querySelector('#stage').append(skillEl);
const teamButtons=[...teamEl.querySelectorAll('button')];
for(const button of teamButtons){
  button.setAttribute('aria-label',button.querySelector('b').textContent);
  button.setAttribute('aria-keyshortcuts',{sword:'1',bow:'2',support:'3'}[button.dataset.team]);
}
const SWAP_ANIM=.55;
/* hero switch, Charlie picked the gem shatter: the old hero bursts into shards in their colour, the new one's shards gather; black outline on every shard */
const SWAP_COL={sword:0xf472b6,bow:0x35c9e2,support:0xa78bfa,veya:0x47e2a1,rook:0xffbf3c,bram:0x5b8cff,sable:0xff3b5f,koa:0x5fa9c6,vex:0xff4268,lumi:0x88ffcd,kiln:0xff8533,iris:0x64f5d0},swapGeo=new THREE.OctahedronGeometry(.2);
let swapShards=[];
function swapClear(){for(const s of swapShards)scene.remove(s.m);swapShards=[]}
function swapShatter(from,to){
  swapClear();
  for(const [k,neu] of [[from,false],[to,true]])for(let i=0;i<18;i++){
    const m=new THREE.Mesh(swapGeo,new THREE.MeshBasicMaterial({color:SWAP_COL[k]}));addHull(m,.1,OL_BLACK,1,true);scene.add(m);
    swapShards.push({m,neu,a:i/18*6.28+Math.random(),y:(neu?.2:.3)+Math.random()*1.8,s:neu?1.6+Math.random():2+Math.random()*2});
  }
}
function swapTick(t){ /* t = seconds since the switch */
  for(const s of swapShards){
    if(!s.neu){const k=clamp(t/.34),o=1-Math.pow(1-k,3);s.m.position.set(P.x+Math.sin(s.a)*s.s*o,s.y+o*.6-k*k*1.4,P.z+Math.cos(s.a)*s.s*o);s.m.scale.setScalar(1.3*(1-k));s.m.rotation.set(t*9,s.a,t*7);s.m.visible=k<1}
    else{const k=clamp((t-.04)/.24),r=s.s*(1-k*k);s.m.position.set(P.x+Math.sin(s.a+k*2)*r,s.y,P.z+Math.cos(s.a+k*2)*r);s.m.rotation.set(t*8,s.a,0);s.m.visible=k>0&&k<1}
  }
  const q=clamp((t-.1)/.24),back=1+2.7*Math.pow(q-1,3)+1.7*Math.pow(q-1,2);
  hero.g.scale.setScalar(Math.max(.01,back));
  if(t>=.34){hero.g.scale.setScalar(1);swapClear()}
}
let teamKey='';
function teamRender(){
  /* runs every frame: touch the page only when something on it changed */
  const key=[TEAM.enabled,G.title,G.demo,TEAM.active,solLocked(),SOL.rally>0,SOL.aegisCD>0,SOL.heal>0,P.charge<1,...Object.values(TEAM.members).flatMap(m=>[m.hp,m.max,m.guard])].join();
  if(key===teamKey)return;teamKey=key;
  teamEl.style.display=!TEAM.enabled||G.title||G.demo?'none':'flex';
  skillEl.style.display='none';
  $('nova').style.display='';
  for(const b of teamButtons){
    const k=b.dataset.team,m=TEAM.members[k],active=k===TEAM.active;
    b.classList.toggle('on',active);
    b.setAttribute('aria-pressed',active);
    b.disabled=m.hp<=0;
    const health=Math.max(0,m.hp/m.max*100),sw=Math.min(100,100*m.guard/m.max);
    b.querySelector('i').style.width=health+'%';
    b.style.setProperty('--hp',health);b.style.setProperty('--sh',Math.min(100,health+100*m.guard/m.max));
    const guard=b.querySelector('em');
    guard.style.left=Math.min(health,100-sw)+'%';guard.style.width=sw+'%';
  }
  const locked=solLocked();
  skillEl.querySelector('[data-support=flag]').disabled=locked||SOL.rally>0;
  skillEl.querySelector('[data-support=aegis]').disabled=locked||SOL.aegisCD>0;
  skillEl.querySelector('[data-support=ult]').disabled=locked||P.charge<1||SOL.heal>0;
}
function swapBlocked(){
  return TEAM.swapCD>0||solLocked()||heroLocked()||skBusy()||P.roll>0||P.novaT>0||P.stormT>0||KA.ult;
}
function teamSwitch(k,force=false){
  if(!TEAM.enabled||G.title||G.paused||!P.alive||(!force&&G.demo))return;
  if(k===TEAM.active){TEAM.pending=null;return}
  if(!(TEAM.members[k]?.hp>0))return;
  // Finish committed moves before swapping. A knockout still brings in a teammate immediately.
  if(!force&&swapBlocked()){
    TEAM.pending={hero:k,run:G.runId,time:1};
    return;
  }
  TEAM.pending=null;SOL.action=null;solEndCamera();
  const old=TEAM.members[TEAM.active];
  old.hp=P.hp;old.max=P.max;old.charge=P.charge;
  if(TEAM.active==='sword'||TEAM.active==='bow')TEAM.slots[TEAM.active]=P.slots.slice();

  swapShatter(TEAM.active,k);
  TEAM.active=k;
  const m=TEAM.members[k];
  P.max=m.max;P.hp=m.hp;P.charge=m.charge;
  hpGhost=P.hp;hpGhostWait=0;
  P.inv=Math.max(P.inv,.45);
  P.qk=null;P.mv=null;P.atkT=-1;P.cd=.15;P.hurtT=0;
  if(force)P.roll=P.dashT=P.xT=P.whirlT=P.quakeT=P.spinT=P.novaT=P.stormT=0;
  equipTeamHero(k);
  TEAM.swapCD=.55;TEAM.swapAnim=SWAP_ANIM;
  hero.g.scale.setScalar(.01);
  ringFx(P.x,P.z,k==='support'?0xf5c76b:k==='bow'?0x35c9e2:0xf472b6,.35,2.6,.28,.75);
  sfx('roll');
  renderHp();teamRender();
}
function equipTeamHero(k){
  G.cls=k==='support'?'sword':k;
  wrenMode(k==='bow');
  if(k==='bow'){
    Object.assign(WEAP.bow,WK.B.bow);
    P.slots=TEAM.slots.bow.slice();
    U.snipe=Math.max(U.snipe||0,1);
    U.snare=Math.max(U.snare||0,1);
  }else if(k==='support'){
    P.slots=TEAM.slots.support.slice();
    U.flag=Math.max(U.flag||0,1);
    U.aegis=Math.max(U.aegis||0,1);
  }else{
    P.slots=TEAM.slots.sword.slice();
  }
  hero.setPalette(skinOf(k));
  setWeapon(G.cls);
  teamKael(k==='sword');
  renderActs();
  if(k==='support'){
    setKnight(false);setScout(false);sword.visible=false;backSword.visible=false;
  }
  battleWarden.show(k==='support');
}
// The global double-tap guard suppresses synthetic clicks after rapid touch taps.
teamEl.addEventListener('touchend',e=>{
  const b=e.target.closest('button');
  if(!b||b.disabled)return;
  e.preventDefault();
  teamSwitch(b.dataset.team);
},{passive:false});
teamEl.addEventListener('click',e=>{const b=e.target.closest('button');if(b)teamSwitch(b.dataset.team)});skillEl.addEventListener('pointerdown',e=>{const b=e.target.closest('button');if(b){e.preventDefault();supportCast(b.dataset.support)}});
addEventListener('keydown',e=>{
  if(G.title||G.paused||e.repeat||e.metaKey||e.ctrlKey)return;
  const k={Digit1:'sword',Digit2:'bow',Digit3:'support'}[e.code];
  if(k)teamSwitch(k);
},true);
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
  if(TEAM.swapAnim>0){
    TEAM.swapAnim=Math.max(0,TEAM.swapAnim-raw);
    swapTick(SWAP_ANIM-TEAM.swapAnim);
    if(!TEAM.swapAnim){swapClear();hero.g.scale.setScalar(1)}
  }
  const current=TEAM.members[TEAM.active];
  if(current){current.hp=P.hp;current.max=P.max;current.charge=P.charge}
  solTick(dt,raw);
  teamRender();
}
function teamShield(){return TEAM.enabled&&TEAM.members[TEAM.active]?TEAM.members[TEAM.active].guard:(P.guard||0)}
function teamAbsorb(dmg){
  if(!TEAM.enabled||!TEAM.members[TEAM.active]){
    const used=Math.min(P.guard||0,dmg);
    if(used){P.guard-=used;renderHp();if(G.mode==='royale')brShieldHit(BR.me,P.guard)}
    return Math.max(0,Math.round(dmg-used));
  }
  const member=TEAM.members[TEAM.active],used=Math.min(teamShield(),dmg);
  if(used){member.guard-=used;renderHp()}
  return Math.max(0,Math.round(dmg-used));
}
function teamBegin(k){
  if(G.mode==='royale'){
    TEAM.enabled=false;TEAM.pending=null;TEAM.swapCD=TEAM.swapAnim=0;
    swapClear();hero.g.scale.setScalar(1);wrClear();clearSnares();solReset();if(typeof veyaReset==='function')veyaReset();if(typeof rookReset==='function')rookReset();if(typeof kitReset==='function')kitReset();
    royaleBegin();
    return;
  }
  TEAM.enabled=G.mode==='story'||G.mode==='survival';
  swapClear();hero.g.scale.setScalar(1);
  TEAM.active=k;TEAM.slots={sword:KAEL_SKILLS.slice(),bow:['snipe','snare'],support:['flag','aegis']};TEAM.pending=null;TEAM.swapCD=TEAM.swapAnim=0;
  wrClear();clearSnares();solReset();
  for(const [id,m] of Object.entries(TEAM.members)){
    const base=id===k&&k!=='support'?P.max:TEAM_BASE[id];
    m.max=Math.round(base*(TEAM.enabled?1.10:1));m.hp=m.max;m.charge=0;m.guard=0;
  }
  const member=TEAM.members[k];
  P.max=member.max;P.hp=member.hp;member.charge=P.charge;
  hpGhost=P.hp;hpGhostWait=0;
  if(TEAM.enabled&&!WK[WRKIT])equipTeamHero(k);
  renderHp();teamRender();
}
let teamStarting=false;
const teamReset=reset;
reset=function(quiet){
  const k=TEAM.active;
  teamReset.apply(this,arguments);
  if(quiet){
    swapClear();TEAM.enabled=false;TEAM.pending=null;P.guard=0;
    for(const m of Object.values(TEAM.members))m.guard=0;
    solReset();if(typeof veyaReset==='function')veyaReset();if(typeof rookReset==='function')rookReset();if(typeof kitReset==='function')kitReset();if(typeof royaleSet==='function')royaleSet(false);renderHp();
  }else if(G.mode==='royale'&&!teamStarting){
    royaleBegin();
  }else if(TEAM.enabled&&!teamStarting)teamBegin(k);
};
const teamStart=startGame;
startGame=function(){
  const k=G.cls;
  if(bareHero(k))G.cls='sword';
  teamStarting=true;
  try{teamStart.apply(this,arguments)}finally{teamStarting=false}
  if(G.mode==='royale')G.cls=k;
  teamBegin(k);
};
if(new URLSearchParams(location.search).has('review'))window.gemReview={go(id){if(!G.title){enterMenus();SCR.go('lobby')}if(id==='arena'){SCR.go('modes');startSurvival();return}screenWash(()=>{if(id==='chars')SCR.go('modes');else if(id==='story')openStory();else SCR.go(id)})}};
