'use strict';
/* ================= the skill room: pick a skill, watch it =================
   Your hero does the real move, with the real rules, on dummies that never fall (it runs on the practice room, js/practice.js).
   Opened from choose hero (skills) and from mastery (either version of the skill). Locked second versions can be watched too, not worn.
   Every turn: walk back, start clean, do the steps below, wait until the move is over, again. Inert unless SKR.on. */
const SKR={on:false,k:'basic',v:0,t:0,step:0,from:'modes',list:[],home:null,foes:[],used:false,shoot:0,look:''};
/* basic: what the normal attack is called and does. other: the skill that has no second version. ult */
const SKR_SAY={
  sword:{basic:['flame sword','three swings. every hit sets them on fire'],other:['scorching cleave','slam the ground and leave a lane of hot rock that slows and burns'],ult:['inferno rush','eight passes through one foe, then one last thrust']},
  bow:{basic:['hunter’s bow','one arrow at a time, from far away'],other:['piercing shot','one huge arrow through everybody in a line'],ult:['starfall','arrows rain on every foe near you']},
  support:{basic:['banner sweep','wide sweeps. every third hit heals you'],other:['vortex banner','pull them all into one spot and mark them to take more damage'],ult:['healing standard','raise a banner that heals and shields']},
  veya:{basic:['thorn spit','poison that stacks up to three times and slows them'],other:['seed burst','bursts the poison on them. much harder on a rooted foe'],ult:['night garden','three giant blooms, and poison ticks twice as fast']},
  rook:{basic:['live wire','lightning that jumps between foes. five hits charge a stronger one'],other:['tripwire','two pylons that root whoever stands between them and mark them'],ult:['overclock','a spinning cage of electric beams around you']},
  bram:{basic:['maul','two wide sweeps, then a slam'],other:['ram charge','run behind the shield. the first one you hit flies back, stunned'],ult:['earthshatter','split the earth in a wide wedge of sapphire peaks. stuns foes ahead and shields you and nearby allies']},
  sable:{basic:['fang','two quick daggers. they hurt more from behind'],other:['veil','nobody sees you, and you run faster. the first hit out of it is an ambush'],ult:['eclipse','vanish, cut everyone on the black moon seven times, then split it']},
  koa:{basic:['undertow','two hooks, then a breaker that soaks them. hitting soaked foes heals you'],other:['shark dive','swim under the ground where nothing can touch you, and come up under them'],ult:['megalodon','something huge circles under them, then jumps']},
  iris:{basic:['long rifle','steady shots from far away. every fourth one pierces'],other:['kickback','a piercing blast that throws you four steps back'],ult:['prism break','line up one wide beam through everybody']},
  kiln:{basic:['hammerfall','hook, hook, then a slam that leaves lava'],other:['forge throw','pick them up and throw them. a wall behind them hurts more'],ult:['meltdown','you grow for 8 seconds: every punch is a slam, and you take a third less']},
  vex:{basic:['talons','slash, slash, then a kick that leaves a feather in the ground'],other:['stoop','dash straight through them. deeper through a foe your feathers marked'],ult:['skyfall','rise out of reach, cut the ground five times, then dive']},
  lumi:{basic:['moths','a moth of light bites them and brings healing home'],other:['silk','wrap the first foe it meets in a cocoon'],ult:['moonrise','a moon over you for 7 seconds. it heals and shields you and burns foes below']}};
/* how each one is shown. d: how far away they stand. sec: one turn. do: [seconds, what] ('again' presses the same skill, 'hit' lets the normal attack run).
   hurt: start at half health so healing shows. wide: they start spread out. shot: they shoot at you */
const SKR_PLAY={
  basic:{d:2,sec:4.4,do:[[0,'hit']]},'basic:bow':{d:6.5},'basic:iris':{d:7,sec:5},'basic:veya':{d:5.5},'basic:rook':{d:5,sec:5.6},'basic:lumi':{d:5,hurt:1},'basic:support':{hurt:1},'basic:koa':{hurt:1},
  whirl:{d:2.6,sec:2.8},'whirl+':{d:3.4,sec:2.8},cleave:{d:4,sec:5.6},snipe:{d:7,sec:2.8},snare:{d:6.5,sec:3},'snare+':{d:3,sec:4.6,walk:2.2},
  flag:{d:2.2,sec:5,do:[[0,'cast'],[1.1,'hit']]},'flag+':{d:4,sec:5.4,hurt:1},aegis:{d:4.4,sec:3.4,wide:1},
  briar:{d:5.5,sec:4},'briar+':{d:5.5,sec:6},seed:{d:5,sec:4.6,do:[[0,'briar'],[1.5,'cast']]},
  tripwire:{d:4.6,sec:4},railrush:{d:4.4,sec:2.6,r:6.5},'railrush+':{d:4.4,sec:3.2,do:[[0,'cast'],[.95,'again']]},
  charge:{d:5,sec:3,r:7},bulwark:{d:3.2,sec:3.6,shot:1},'bulwark+':{d:3.2,sec:5,shot:1,do:[[0,'cast'],[2.2,'hit']]},
  shadowstep:{d:4.6,sec:2.6},veil:{d:4,sec:4.2,do:[[0,'cast'],[1.2,'near'],[2,'hit']]},dive:{d:5.5,sec:3.4},surf:{d:3.4,sec:3,r:7},'surf+':{r:9},
  salvo:{d:7,sec:2.6},'salvo+':{d:2.6,sec:2.4},kickshot:{d:3.2,sec:2.8},hook:{d:6,sec:3.2},toss:{d:2,sec:3.4,r:6},
  stoop:{d:4,sec:2.4,r:6},quills:{d:4.6,sec:4,do:[[0,'cast'],[1.7,'again']]},'quills+':{d:2.4,sec:4,do:[[0,'cast'],[1.7,'again']]},
  lantern:{d:4.4,sec:5.6,hurt:1,do:[[0,'cast'],[3.4,'again']]},'lantern+':{d:3.4,sec:5.6,hurt:1,do:[[0,'cast'],[3.4,'again']]},cocoon:{d:5,sec:3.4},
  ult:{d:4.4,sec:5},'ult:bram':{d:6.2,r:10.5,wide:1,sec:5.2},'ult:support':{hurt:1,d:3},'ult:kiln':{d:2.2,sec:8.6,do:[[0,'cast'],[2,'hit']]},'ult:lumi':{d:4,sec:8,hurt:1,do:[[0,'cast'],[2,'hit']]},'ult:rook':{d:3,sec:7},'ult:veya':{d:5,sec:7},'ult:bow':{d:5},'ult:iris':{d:7},'ult:sable':{d:4,sec:6},'ult:koa':{d:5,sec:5.4},'ult:vex':{d:4,sec:6.4}};
const skrCfg=()=>{const k=SKR.k,c=G.cls;return{sec:3,d:4,do:[[0,'cast']],...SKR_PLAY[k]||{},...SKR_PLAY[`${k}:${c}`]||{},...SKR.v?SKR_PLAY[k+'+']||{}:{}}};
/* the line they stand on: across the screen, or up it when the phone is upright. a = along it, b = beside it. r: how far the move travels, when that is past the foes */
const skrAt=(a,b)=>SKR.up?prW(-b,a):prW(a,b),skrReach=q=>Math.max(q.d,q.r||0);
const SKR_LEAD=.55; /* a breath before every turn */
PR_LOOK.stage=['#2d2338','#f5c76b'];

/* the skills of a hero, in the order you meet them */
function skrList(c){
  const S=SKR_SAY[c],v=VARS[c],L=[{k:'basic',name:S.basic[0],say:S.basic[1],kind:'attack',i:SKR_I.basic}],slots=(BASE_SLOTS[c]||P.slots.map(varBase)).filter(k=>UPS[k]);
  for(const k of slots)if(k===v.slot){L.push({k,name:UPS[k][0],say:SK_SAY[c],kind:'skill',i:ACI[k]},{k,v:1,name:v.name,say:`${v.info}. ${v.cost}`,kind:'added skill',i:v.i})}else L.push({k,name:S.other[0],say:S.other[1],kind:'skill',i:ACI[k]});
  L.push({k:'ult',name:S.ult[0],say:S.ult[1],kind:'ultimate',i:$('nova').querySelector('svg:not(.gem)').innerHTML});return L}
const SKR_I={basic:'<path d="M20.5 3.5 19 9l-8.6 8.600-4-4L15 5ZM5 12.6l6.400 6.400M7.800 16.200 3.500 20.500"/>',play:'<path d="M8 5.200 18.800 12 8 18.800Z" fill="currentColor"/>',lock:'<path d="M6.500 11h11v8.500h-11ZM8.800 11V8a3.200 3.200 0 0 1 6.400 0v3"/>',ok:'<path d="M5 12.600 10 17.400 19.400 7.200"/>'};
const skrSvg=(d,c='')=>`<svg class="${c}" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;

/* ---- in and out ---- */
function skrOpen(from,k,v){
  if(washBusy||!G.title||MP.room||SKR.on)return;audio();sfx('spark');
  screenWash(()=>{Object.assign(SKR,{on:true,from,k:k||'basic',v:v?1:0,look:PRAC.look,auto:BR.auto});VAR.force=SKR.v;PRAC.on=true;G.mode='royale';startGame();skrDraw()})}
function skrClose(){
  if(washBusy||!SKR.on)return;audio();sfx('spark');const cls=G.cls,from=SKR.from;
  screenWash(()=>{SKR.on=false;VAR.force=null;BR.auto=SKR.auto;cinBars(false);kitVig(false);enterMenus();PRAC.look=SKR.look;if(PRAC.paint)PRAC.g.children[1].visible=true;if(SKR.slab)SKR.slab.visible=false;skrView();document.body.classList.remove('skr');SKR.foes=[];
    G.cls=cls;SCR.go(from);if(from==='lobby')lbView('mastery')})}
function skrBegin(){
  const c=BR_KEYS.includes(G.cls)?G.cls:'sword';prClear();brClean();document.body.classList.add('royale','prac','skr');ARENA=BR_ARENA;
  for(const e of enemies)scene.remove(e.g);enemies.length=0;for(const r of rocks)scene.remove(r.g);rocks.length=0;
  Object.assign(BR,{on:true,over:false,won:false,live:true,src:null,hold:0,count:0,kills:0,looted:0,lastBy:null,rootT:0,zoom:1,combo:0,koT:-99,koLog:[],outside:false,mapT:0,look:{x:0,z:0},gear:{armor:0,power:0,visor:0,boots:0},total:2,
    storm:{x:0,z:0,r:999,nx:0,nz:0,nr:999,phase:0,t:1e9,closing:false,tick:1e9}});
  PRAC.look='stage';prShow(true);prLook('stage');PRAC.g.children[1].visible=false;skrSlab();BR.can=()=>true;BR.auto=false;brEquip(c);G.noAttack=false;
  SKR.up=VH()>VW();SKR.home=skrAt(-2.2,0);SKR.foes=[0,1,2].map(i=>{const b=prBody('dummy',4,(i-1)*2,' ');b.home=skrAt(4,0);b.tag.visible=false;return b});
  P.x=SKR.home.x;P.z=SKR.home.z;camT.set(0,0,0);skrTurn();brFrame(BR.storm,[])}
/* a cut stone to stand on, so the floor is a place */
function skrSlab(){
  if(!SKR.slab){const g=SKR.slab=new THREE.Group(),c=v=>new THREE.Color().setStyle(v,THREE.LinearSRGBColorSpace),mk=(r0,r1,col,y)=>{const m=new THREE.Mesh(r0?new THREE.RingGeometry(r0,r1,8,1):new THREE.CircleGeometry(r1,8),new THREE.MeshLambertMaterial({color:c(col)}));m.rotation.x=-Math.PI/2;m.rotation.z=Math.PI/8;m.position.y=y;m.receiveShadow=true;g.add(m)};
    mk(0,10.4,'#3d3049',.012);mk(10.1,10.4,'#c99a45',.02);mk(6.6,6.72,'#574768',.02);g.rotation.y=YAW;scene.add(g)}
  SKR.slab.visible=true}

/* ---- one turn ---- */
function skrTurn(){
  const q=skrCfg(),H=SKR.home=skrAt(-2.2,0),F=skrAt(-2.2+q.d,0);SKR.t=-SKR_LEAD;SKR.step=0;SKR.hit=false;SKR.shoot=.35;VAR.force=SKR.v;
  clearSnares();solReset();veyaReset();rookReset();kitReset();P.qk=null;P.mv=null;P.atkT=-1;P.roll=P.dashT=P.xT=P.whirlT=P.quakeT=P.spinT=P.novaT=P.stormT=P.lockT=0;P.tgt=P.lock=null;
  brEquip(G.cls);G.noAttack=false;Object.assign(P,{x:H.x,z:H.z,vx:0,vz:0,kx:0,kz:0,alive:true,charge:SKR.k==='ult'?1:0,rollCD:0,face:Math.atan2(F.x-H.x,F.z-H.z)});hero.g.rotation.y=P.face;BR.rootT=0;SOL.aegisCD=0;SOL.rally=0;
  if(q.hurt){P.hp=Math.round(P.max*.45);hpGhost=P.hp;renderHp()}
  const at=q.wide?[[0,0],[1.6,3.2],[1.6,-3.2]]:[[0,0],[1.5,1.7],[1.5,-1.7]];
  SKR.foes.forEach((b,i)=>{b.home=skrAt(-2.2+q.d+at[i][0],at[i][1]);Object.assign(b,{x:b.home.x,z:b.home.z,kx:0,kz:0,stun:0,root:0,hp:b.max,ghost:b.max,act:null,guard:0,face:Math.atan2(H.x-b.home.x,H.z-b.home.z)})});P.lock=SKR.foes[0]}
/* still in the middle of it */
const skrBusy=()=>!!(kitBusy()||KA.ult||P.mv||SOL.action&&SOL.action.kind!=='basic'||VY.cine||RK.cine||RK.dash||P.stormT>0||P.novaT>0||P.whirlT>0||P.quakeT>0||WS.cine);
function skrDo(what){
  if(what==='hit'){SKR.hit=true;return true}
  if(what==='near'){SKR.go=SKR.foes[0];return true}
  if(what==='again'){castActive(SKR.v?SKR.k+'+':SKR.k);return true}
  if(what==='cast'&&SKR.k==='ult'){P.charge=Math.max(P.charge,1);const n=P.charge;tryNova();return P.charge<n||skrBusy()}
  const k=what==='cast'?(SKR.v?SKR.k+'+':SKR.k):what;castActive(k);return P.acd[k]>0||skrBusy()||varBase(k)==='flag'&&SOL.rally>0||k==='aegis'&&SOL.aegisCD>0}
function skrTick(dt){
  const q=skrCfg(),f=SKR.foes[0];SKR.t+=dt;
  if(!SKR.hit)P.cd=Math.max(P.cd,.3);if(!P.lock)P.lock=f;P.rollCD=9;P.inv=q.shot?0:P.inv;
  while(SKR.step<q.do.length&&SKR.t>=q.do[SKR.step][0]){const s=q.do[SKR.step];if(!skrDo(s[1])&&SKR.t<s[0]+1.2)break;SKR.step++}
  if(SKR.go){const g=SKR.go,dx=g.x-P.x,dz=g.z-P.z,d=Math.hypot(dx,dz);if(d>1.7&&SKR.t<4){const v=Math.min(6.5*dt,d-1.6);P.x+=dx/d*v;P.z+=dz/d*v;P.face=Math.atan2(dx,dz)}else SKR.go=null}
  /* the trap waits, so somebody has to walk in */
  if(q.walk&&SKR.t>.9&&SKR.t<q.walk+.9){const g=SKR.home,d=Math.hypot(f.x-g.x,f.z-g.z);if(d>.8&&!(f.root>0)){f.x+=(g.x-f.x)/d*2.4*dt;f.z+=(g.z-f.z)/d*2.4*dt;f.home={x:f.x,z:f.z}}}
  if(q.shot&&SKR.t>.2&&SKR.t<2&&(SKR.shoot-=dt)<=0){SKR.shoot=.42;brHurtMe(12,f,f.x,f.z,'gem');if(P.hp<40)P.hp=P.max}
  for(const e of SKR.foes){e.rollCD=99;e.guard=0;if(e.hp<e.max*.12)e.hp=e.max;if(G.time-(e.hitT||0)>1.2&&!(e.root>0)){const k=1-Math.exp(-4*dt);e.x+=(e.home.x-e.x)*k;e.z+=(e.home.z-e.z)*k}}
  if(SKR.t>q.sec&&!skrBusy()||SKR.t>q.sec+5)skrTurn();
  /* the camera holds the whole scene instead of chasing the hero */
  const R=skrReach(q),m=skrAt(-2.2+R*.5+.3,0);BR.look.x=m.x-P.x;BR.look.z=m.z-P.z;BR.zoom=SKR.up?.74+.05*R:.42+.034*R}

/* ---- the page over it ---- */
document.body.insertAdjacentHTML('beforeend',`<div id="skR" role="dialog" aria-label="skills"><button id="skX" type="button">back</button><div id="skInfo"><p id="skKind"></p><h2 id="skN"></h2><p id="skSay" aria-live="polite"></p><div id="skAct"><button id="skUse" type="button"></button><button id="skUseAlt" type="button" hidden></button></div></div><div id="skL" role="listbox" aria-label="skills"></div></div>`);
$('stage')?.append($('skR'));
function skrDraw(){
  const c=G.cls;SKR.list=skrList(c);const cur=SKR.list.find(s=>s.k===SKR.k&&!!s.v===!!SKR.v)||SKR.list[0],slot=varSavedSlot(c),defIdx=varDefaultIdx(c),open=masLv(c)>=2,otherIdx=defIdx?0:1;
  $('skL').innerHTML=SKR.list.map((s,i)=>{const on=s===cur,inSlot=s.v?(slot===0?'skill 1 · E':slot===1?'skill 2 · R':''):'';const sub=s.v?(!open?'opens at mastery 2':inSlot||'added skill'):(VARS[c].slot===s.k&&slot<0?'in use':s.kind);return`<button type="button" role="option" data-i="${i}" class="${on?'on':''}" aria-selected="${on}">${skrSvg(s.i,'ic')}<span><b>${s.name}</b><small>${sub}</small></span></button>`}).join('');
  $('skKind').textContent=`${BR_HERO[c].name} · ${cur.kind}`;$('skN').textContent=cur.name;$('skSay').textContent=cur.say;
  const u=$('skUse'),u2=$('skUseAlt'),isVar=!!cur.v,isBase=VARS[c].slot===cur.k&&!cur.v;
  if(isVar){
    u.hidden=false;u2.hidden=!open;
    if(!open){u.disabled=true;u.innerHTML=skrSvg(SKR_I.lock)+'opens at mastery 2'}
    else{
      const onDef=slot===defIdx,onAlt=slot===otherIdx,lbl=i=>i===0?'skill 1 (E)':'skill 2 (R)';
      u.disabled=onDef;u.innerHTML=(onDef?skrSvg(SKR_I.ok):'')+(onDef?`on ${lbl(defIdx)}`:`put on ${lbl(defIdx)}`);
      u2.disabled=onAlt;u2.innerHTML=(onAlt?skrSvg(SKR_I.ok):'')+(onAlt?`on ${lbl(otherIdx)}`:`put on ${lbl(otherIdx)}`)}
  }else if(isBase){
    u.hidden=false;u2.hidden=true;const baseOn=slot<0;u.disabled=baseOn;u.innerHTML=baseOn?skrSvg(SKR_I.ok)+'default skills':'use default skills'
  }else{u.hidden=true;u2.hidden=true}}
function skrPick(i){
  const s=SKR.list[i];if(!s||washBusy)return;SKR.k=s.k;SKR.v=s.v?1:0;SKR.go=null;audio();sfx('spark');cinBars(false);kitVig(false);
  if(KA.ult&&typeof kEndFlurry==='function')kEndFlurry();KA.ult=null;skrTurn();skrDraw();$('skInfo').animate([{opacity:0,translate:'0 8px'},{opacity:1,translate:'0 0'}],{duration:260,easing:'cubic-bezier(.2,.8,.2,1)'});$('skL').children[i].scrollIntoView({block:'nearest'})}
$('skL').addEventListener('click',e=>{const b=e.target.closest('button');if(b)skrPick(+b.dataset.i)});
$('skX').onclick=skrClose;
function skrAssign(val){(SV.s.eq.var||(SV.s.eq.var={}))[G.cls]=val;persist();audio();sfx('levelUp');skrDraw()}
$('skUse').onclick=()=>{const c=G.cls;if(!SKR.v){skrAssign(0);return}if(masLv(c)<2)return;skrAssign(varDefaultIdx(c)===0?'s1':'s2')};
$('skUseAlt').onclick=()=>{const c=G.cls;if(!SKR.v||masLv(c)<2)return;skrAssign(varDefaultIdx(c)===0?'s2':'s1')};
addEventListener('keydown',e=>{
  if(!SKR.on||e.metaKey||e.ctrlKey)return;const b=e.target.closest?.('#skR button');if(e.code==='Tab'||b&&(e.code==='Enter'||e.code==='Space')){e.stopImmediatePropagation();return}
  e.stopImmediatePropagation();e.preventDefault();if(e.code==='Escape'||e.code==='Backspace'){skrClose();return}
  const d=e.code==='ArrowDown'||e.code==='ArrowRight'?1:e.code==='ArrowUp'||e.code==='ArrowLeft'?-1:0,n=SKR.list.length;if(d)skrPick((SKR.list.findIndex(s=>s.k===SKR.k&&!!s.v===!!SKR.v)+d+n)%n)},true);

/* the picture sits in the room the page leaves: the lens moves, so every camera (the ultimates too) follows along */
function skrView(){
  if(!SKR.on){camera.clearViewOffset();camera.aspect=VW()/VH();camera.updateProjectionMatrix();return}
  const w=VW(),h=VH(),up=h>w;SKR.up=up;camera.setViewOffset(w,h,up?0:w*.1,up?h*.2:h*.07,w,h);camera.updateProjectionMatrix()}
addEventListener('stagechange',()=>{if(SKR.on)skrView()});

/* ---- where it hooks into the practice room ---- */
{const b=prBegin;prBegin=function(){if(!SKR.on)return b();skrBegin();skrView()};
 const t=prTick;prTick=function(dt){if(SKR.on)skrTick(dt);else t(dt)};
 const h=prHud;prHud=function(){if(!SKR.on)h()}}
$('skGo').onclick=()=>skrOpen('modes');
