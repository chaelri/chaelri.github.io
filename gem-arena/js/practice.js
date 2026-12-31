'use strict';
/* ================= practice: the training room =================
   A plain, seamless floor with everything you need to measure a hero. It runs on the solo royale rules (same damage, cooldowns, charge and gear), so a number
   here is the number in a match. Buffs are walked onto (one row per kind; the newest one replaces the old, up or down, and it grows back).
   Hero, sparring partner and the resets are buttons behind the "controls" toggle.
   The dummy never falls: every fight with it is a timed test, and the results are kept per hero and damage buff (the results sheet).
   Places are given as (u, v): u = to the right on screen, v = up the screen. Everything below is inert unless PRAC.on. */
const PRAC={on:false,kept:null,save:null,g:null,buffs:[],look:'graphite',dummy:null,bot:null,botCls:'bow',awake:false,win:10,test:null,combo:null,spar:null,log:[],sheet:false};
const PRR={U:21,V:12.4,dummy:[-13,.4],ring:[14,.4],zone:8,sparR:7,spawn:[5.8,.7],grow:4};
/* the floor, edge to edge, and the ink drawn on it */
const PR_LOOK={white:['#e9ebee','#2b333d'],graphite:['#2a2e35','#dfe5ec'],grid:['#dde1e6','#2b333d'],cream:['#efe8da','#4a3828']};
try{const s=JSON.parse(localStorage.getItem('gemArenaPractice')||'{}');if([5,10,20].includes(s.win))PRAC.win=s.win;if(BR_KEYS.includes(s.bot))PRAC.botCls=s.bot;if(Array.isArray(s.log))PRAC.log=s.log.slice(-600)}catch(e){}
const prStore=()=>{try{localStorage.setItem('gemArenaPractice',JSON.stringify({win:PRAC.win,bot:PRAC.botCls,log:PRAC.log}))}catch(e){}};
const prW=(u,v)=>{const c=Math.cos(YAW),s=Math.sin(YAW);return{x:u*c-v*s,z:-u*s-v*c}},prL=(x,z)=>{const c=Math.cos(YAW),s=Math.sin(YAW);return[x*c-z*s,-x*s-z*c]};
/* a tidy block in the middle: one row per kind, tiers I II III side by side */
const PR_KIND_ROW=['power','armor','boots','visor'],PR_COL=[-.6,1.6,3.8],PR_ROW=[4.6,2,-.6,-3.2];
const PR_BUFF=PR_KIND_ROW.flatMap((k,i)=>[1,2,3].map(t=>({kind:k,tier:t,u:PR_COL[t-1],v:PR_ROW[i]})));

/* ---- the room: nothing but a floor that runs into the distance, and the few lines you need on it ---- */
function prPaint(){
  const S=PHONE.matches?48:64,{U,V}=PRR,[floor,ink]=PR_LOOK[PRAC.look],cv=document.createElement('canvas'),c=cv.getContext('2d'),X=u=>(u+U)*S,Y=v=>(V-v)*S;cv.width=U*2*S;cv.height=V*2*S;
  const line=(a,w)=>{c.globalAlpha=a;c.strokeStyle=ink;c.lineWidth=w*S;c.stroke()},disc=(u,v,r,a,w)=>{c.beginPath();c.arc(X(u),Y(v),r*S,0,7);line(a,w)};
  const text=(t,u,v,h,align='center')=>{c.globalAlpha=.75;c.fillStyle=ink;c.font=`600 ${h*S}px Fredoka,sans-serif`;c.textAlign=align;c.textBaseline='middle';c.fillText(t,X(u),Y(v))};
  if(PRAC.look==='grid'){for(let u=-U;u<=U;u+=2){c.beginPath();c.moveTo(X(u),0);c.lineTo(X(u),cv.height);line(.1,.04)}for(let v=-12;v<=V;v+=2){c.beginPath();c.moveTo(0,Y(v));c.lineTo(cv.width,Y(v));line(.1,.04)}}
  c.beginPath();c.rect(.1*S,.1*S,cv.width-.2*S,cv.height-.2*S);line(.3,.08); /* where the room ends */
  const[du,dv]=PRR.dummy,[ru,rv]=PRR.ring;
  disc(du,dv,PRR.zone,.45,.07);for(const r of[2,4,6])disc(du,dv,r,.16,.05);text('dummy',du,dv-PRR.zone+1.2,.85);
  disc(ru,rv,PRR.sparR,.45,.07);text('sparring',ru,rv-PRR.sparR+1.2,.85);
  PR_KIND_ROW.forEach((k,i)=>text(BR_LOOT[k].name,PR_COL[0]-1.1,PR_ROW[i],.7,'right'));
  ['I','II','III'].forEach((t,i)=>text(t,PR_COL[i],PR_ROW[0]+2,.7));
  for(const b of PR_BUFF){c.beginPath();c.arc(X(b.u),Y(b.v),.8*S,0,7);c.globalAlpha=1;c.strokeStyle=BR_TIER[b.tier][2];c.lineWidth=.1*S;c.stroke()}
  return cv}
function prBuild(){
  if(PRAC.g)return;
  const g=PRAC.g=new THREE.Group(),{U,V}=PRR;g.rotation.y=YAW;
  const flat=(w,h,m,y)=>{const q=new THREE.Mesh(new THREE.PlaneGeometry(w,h).rotateX(-Math.PI/2),m);q.position.y=y;q.receiveShadow=true;g.add(q);return q};
  PRAC.floorM=new THREE.MeshLambertMaterial();flat(400,400,PRAC.floorM,0);
  const paint=PRAC.paint=new THREE.CanvasTexture(prPaint());paint.anisotropy=8;
  flat(U*2,V*2,new THREE.MeshLambertMaterial({map:paint,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2}),.02).renderOrder=1;
  scene.add(g);if(document.fonts)document.fonts.ready.then(prRepaint)}
const prRepaint=()=>{if(PRAC.paint){PRAC.paint.image=prPaint();PRAC.paint.needsUpdate=true}};
/* the same colour on the floor, behind it and in the haze, so there is no horizon to look at */
function prLook(id){
  if(PR_LOOK[id])PRAC.look=id;const[floor]=PR_LOOK[PRAC.look],col=new THREE.Color().setStyle(floor,THREE.LinearSRGBColorSpace);PRAC.floorM.color.copy(col);scene.background=col.clone();scene.fog=new THREE.Fog(col.clone(),40,90);prRepaint()}
/* the courtyard's walls, bushes, rooms and lamps step out while you are in here, and come back exactly as they were */
function prShow(on){
  if(on===!!PRAC.kept)return;
  if(on){prBuild();const L=[BR_WALLS,BR_SEGS,BR_BUSH,BR_ROOMS,BR_LAMPS];PRAC.kept=L.map(a=>[a,a.splice(0)]);BRL.cur=BRL.room=null;BRL.k=0;BRU.uBrJ.value.w=0;
    PRAC.save={bg:scene.background,fog:scene.fog,sky:ENV.sky.visible,calm:BR_T.calm};ENV.sky.visible=false;ENV.world.visible=false;BR_T.calm=0;motes.visible=false;prLook();
    BRU.uBrOn.value=1;brLightSet(true);const c=v=>new THREE.Color().setHex(v,THREE.LinearSRGBColorSpace);hemi.color.copy(c(0xffffff));hemi.groundColor.copy(c(0xb8bec6));hemi.intensity=2.2;sun.color.copy(c(0xffffff));sun.intensity=1.1;SUN_OFF.set(3.5,14,13.3)}
  else{for(const[a,l]of PRAC.kept){a.length=0;a.push(...l)}PRAC.kept=null;const s=PRAC.save;scene.background=s.bg;scene.fog=s.fog;ENV.sky.visible=s.sky;ENV.world.visible=true;motes.visible=true;BR_T.calm=s.calm;BRU.uBrOn.value=0;brLightSet(false)}
  BRP.block=null;PRAC.g.visible=on}

/* ---- people ---- */
function prBody(cls,u,v,name){const p=prW(u,v),b=brSpawnBot(cls,0,p.x,p.z,name);b.face=YAW;b.home=p;return b}
function prRival(cls){
  if(PRAC.bot){const o=PRAC.bot;scene.remove(o.g);o.tex.dispose();BR.bots=BR.bots.filter(b=>b!==o);enemies=enemies.filter(b=>b!==o);if(o.brMark)o.brMark.until=0;for(const s of BR.shots)if(s.b===o){scene.remove(s.m);s.dead=1}BR.shots=BR.shots.filter(s=>!s.dead);o.state='dead'}
  PRAC.botCls=cls;PRAC.awake=false;PRAC.bot=prBody(cls,...PRR.ring,BR_HERO[cls].name);prMenu()}
function prBecome(k){
  const from=G.cls;swapShatter(from,k);wrClear();clearSnares();solReset();veyaReset();rookReset();kitReset();P.qk=null;P.mv=null;P.atkT=-1;P.cd=.15;P.roll=P.dashT=P.xT=P.whirlT=P.quakeT=P.spinT=P.novaT=P.stormT=0;P.tgt=P.lock=null;
  brEquip(k);BR.rootT=BR.stunT=0;if(BR.gear.armor){P.guard=BR_LOOT.armor.v[BR.gear.armor];renderHp()}TEAM.swapAnim=SWAP_ANIM;hero.g.scale.setScalar(.01);sfx('roll');prMenu();prArm();toast(`you are <b>${BR_HERO[k].name}</b>`)}
const prReady=()=>{P.acd={};P.rollCD=0;P.charge=1;SOL.aegisCD=0};

/* ---- buffs: the newest one is the one you wear, even when it is weaker ---- */
const prGem=b=>{const p=prW(b.u,b.v);brDrop(b.kind,b.tier,p.x,p.z,true);b.o=BR.loot.pop()};
function prWear(b){
  const{kind:k,tier:t}=b;BR.gear[k]=t;if(k==='armor'){P.guard=BR_LOOT.armor.v[t];renderHp()}
  brPowerUp(BR.me,k,t);brPick(k,t);sfx('pw_'+k);brGearHud(k);prArm()}
function prTickBuffs(dt){
  brTickPops(dt);
  for(const b of PRAC.buffs){if(!b.o){if((b.t-=dt)<=0)prGem(b);continue}
    const o=b.o;o.t+=dt;const h=Math.abs(Math.sin(o.t*3)),k=o.t*.9%1,p=clamp(o.t/.35);
    o.gem.position.y=.75+h*.28+(1-p)*1.1;o.gem.quaternion.copy(camera.quaternion);o.ring.scale.setScalar(.8+k*.9);o.ring.material.opacity=.95*(1-k);
    if(o.t>.35&&P.alive&&Math.hypot(P.x-o.x,P.z-o.z)<1.2){prWear(b);brPop(o);brTake(o);b.o=null;b.t=PRR.grow}}}

/* ---- controls: who you are, who you spar with, and the resets ---- */
function prMenu(){document.querySelectorAll('#prBox [data-prh]').forEach(b=>b.classList.toggle('on',b.dataset.prh===G.cls));document.querySelectorAll('#prBox [data-prs]').forEach(b=>b.classList.toggle('on',b.dataset.prs===PRAC.botCls))}
function prOpenC(on){document.body.classList.toggle('prCtl',on);$('prT0').setAttribute('aria-expanded',on)}
function prDo(d){
  if(!PRAC.on||G.title||G.paused)return;
  if(d.prdo==='hp'){P.hp=P.max;hpGhost=P.max;renderHp();toast('health <b>full</b>');sfx('levelUp');return}
  if(d.prdo==='off'){Object.assign(BR.gear,{armor:0,power:0,visor:0,boots:0});P.guard=0;renderHp();brGearHud();prArm();toast('buffs <b>off</b>');return}
  if(heroLocked()||KA.ult||P.stormT>0||P.novaT>0||SOL.action||VY.cine||RK.cine||RK.dash||kitBusy()||TEAM.swapAnim>0){toast('wait, <b>mid move</b>');return}
  if(d.prdo==='cd'){prReady();SOL.rally=0;toast('everything is <b>ready</b>');sfx('levelUp')}
  else if(d.prh&&d.prh!==G.cls)prBecome(d.prh);
  else if(d.prs&&d.prs!==PRAC.botCls){prRival(d.prs);prStore();toast(`sparring with <b>${BR_HERO[d.prs].name}</b>`)}}

/* ---- the meter ---- */
const prNew=()=>({st:'ready',t:0,total:0,n:0,best:0,split:[0,0,0],ko:0,last:0});
function prArm(){PRAC.test=prNew();PRAC.combo=null}
function prHit(e,n){ // every bit of damage you land, just before it is taken off
  const k=BR.hitK||0,c=PRAC.combo;PRAC.combo=c&&G.time-c.t<1.5?Object.assign(c,{n:c.n+1,d:c.d+n,t:G.time}):{n:1,d:n,t:G.time};
  if(e.hp-n<=0){e.hp=e.max;e.ghost=e.max} /* it never falls: the bar starts over */
  let q=e===PRAC.dummy?PRAC.test:PRAC.spar;if(!q)return;
  if(e===PRAC.dummy){if(q.st==='done'){if(G.time-q.last<1.5){q.last=G.time;return}prArm();PRAC.combo={n:1,d:n,t:G.time};q=PRAC.test}if(q.st==='ready'){q.st='run';q.gear={...BR.gear};q.auto=BR.auto}}
  q.total+=n;q.n++;q.best=Math.max(q.best,n);q.split[k]+=n;q.last=G.time;if(!q.ko&&q.total>=e.max)q.ko=Math.max(q.t,.1)}
function prTickTest(dt){
  const q=PRAC.test;if(q.st==='run'){q.t+=dt;
    if(G.time-q.last>3&&q.t<PRAC.win-.05)prArm(); /* you stopped: not a test, nothing saved */
    else if(q.t>=PRAC.win){q.t=PRAC.win;q.st='done';
      PRAC.log.push({at:Date.now(),h:G.cls,w:PRAC.win,d:q.total,s:q.split,b:q.best,n:q.n,ko:+q.ko.toFixed(1),g:BR_GEAR.map(k=>q.gear[k]),a:q.auto?1:0});if(PRAC.log.length>600)PRAC.log.shift();prStore();
      sfx('sigGold');$('prN').animate([{scale:1.5},{scale:1}],{duration:380,easing:'cubic-bezier(.2,.8,.2,1.4)'})}}
  if(PRAC.spar)PRAC.spar.t+=dt}
const PR_KIND=['basic','skills','ultimate'];
let prKey='';
function prHud(){
  const s=PRAC.spar,q=s||PRAC.test;if(!q)return;const t=s?Math.max(q.t,1):q.st==='run'?Math.max(q.t,1):PRAC.win,c=PRAC.combo&&G.time-PRAC.combo.t<4?PRAC.combo:null,put=(id,v)=>{const el=$(id);if(el.textContent!==String(v))el.textContent=v};
  const key=s?'spar':q.st;if(key!==prKey){prKey=key;$('prM').dataset.st=key}
  put('prS',s?'vs '+BR_HERO[PRAC.botCls].name:q.st==='ready'?'hit the dummy':q.st==='run'?'testing':'result');put('prT',s?fmt(q.t):(q.st==='ready'?PRAC.win:q.st==='run'?Math.max(0,PRAC.win-q.t):PRAC.win).toFixed(q.st==='run'?1:0)+' s');
  put('prN',q.total);put('prD',(q.total/t).toFixed(1));put('prB',q.best);put('prC',c?c.d:0);put('prCn',c&&c.n>1?'combo ×'+c.n:'combo');
  put('prK',s?s.taken:q.ko?q.ko.toFixed(1)+' s':'–');put('prKn',s?'damage taken':`to beat ${PRAC.dummy?PRAC.dummy.max:150} hp`);
  q.split.forEach((v,i)=>{const w=q.total?v/q.total*100:0,el=$('prX'+i);el.style.flexGrow=w;put('prY'+i,Math.round(w)+'%')})}
const prChips=()=>document.querySelectorAll('[data-prw]').forEach(b=>{const on=+b.dataset.prw===PRAC.win;b.classList.toggle('on',on);b.setAttribute('aria-pressed',on)});
function prSetWin(w){PRAC.win=w;prStore();prChips();if(PRAC.on)prArm();if(PRAC.sheet)prTable();prHud()}

/* ---- results: average damage per second, hero by damage buff ---- */
function prTable(){
  const rows=PRAC.log.filter(r=>r.w===PRAC.win),cell=(h,p)=>{const l=rows.filter(r=>r.h===h&&r.g[BR_GEAR.indexOf('power')]===p);return l.length?{v:l.reduce((a,r)=>a+r.d/r.w,0)/l.length,n:l.length}:null};
  const T=[0,1,2,3].map(p=>BR_KEYS.map(h=>cell(h,p))),top=T.map(c=>{const l=c.filter(Boolean);return l.length>1?Math.max(...l.map(q=>q.v)):0});
  $('prTb').innerHTML=`<thead><tr><th scope="col">damage buff</th>${['none','I','II','III'].map(x=>`<th scope="col">${x}</th>`).join('')}</tr></thead><tbody>`+BR_KEYS.map((h,i)=>`<tr><th scope="row"><span>${brHead(h)}${BR_HERO[h].name}</span></th>${[0,1,2,3].map(p=>{const q=T[p][i];return q?`<td class="${q.v===top[p]?'top':''}"><b>${q.v.toFixed(1)}</b><small>${q.v===top[p]?'highest':top[p]?'−'+Math.round((1-q.v/top[p])*100)+'%':q.n+(q.n>1?' runs':' run')}</small></td>`:'<td><b class="no">–</b></td>'}).join('')}</tr>`).join('')+'</tbody>';
  $('prCopy').disabled=$('prWipe').disabled=!PRAC.log.length;$('prWipe').textContent='clear';$('prWipe').dataset.sure='';$('prCopy').textContent='copy all'}
function prSheet(on){if(on===PRAC.sheet||on&&(!PRAC.on||G.paused))return;PRAC.sheet=on;G.paused=on;keys.clear();joy.x=joy.y=0;if(on)prTable();$('prR').classList.toggle('on',on);if(on){$('prR').querySelector('.brC').animate([{opacity:0,translate:'0 16px'},{opacity:1,translate:'0 0'}],{duration:260,easing:'cubic-bezier(.2,.8,.2,1)'});$('prOk').focus({preventScroll:true})}}
const prCsv=()=>['date,hero,seconds,damage,per second,basic,skills,ultimate,best hit,hits,seconds to beat 150 hp,'+BR_GEAR.map(k=>BR_LOOT[k].name+' buff').join(',')+',auto play',...PRAC.log.map(r=>[new Date(r.at).toISOString(),BR_HERO[r.h].name,r.w,r.d,(r.d/r.w).toFixed(1),...r.s,r.b,r.n,r.ko||'',...r.g,r.a?'yes':'no'].join(','))].join('\n');

/* ---- start, stop, frame ---- */
function prClear(){for(const b of PRAC.buffs)if(b.o)brTake(b.o);Object.assign(PRAC,{buffs:[],dummy:null,bot:null,awake:false,spar:null,combo:null})}
function prBegin(){
  const cls=BR_KEYS.includes(G.cls)?G.cls:'sword';prClear();brClean();document.body.classList.add('royale','prac');ARENA=BR_ARENA;
  for(const e of enemies)scene.remove(e.g);enemies.length=0;for(const r of rocks)scene.remove(r.g);rocks.length=0;
  Object.assign(BR,{on:true,over:false,won:false,live:false,src:null,hold:0,count:0,kills:0,looted:0,lastBy:null,rootT:0,stunT:0,zoom:1,combo:0,koT:-99,koLog:[],outside:false,mapT:0,look:{x:0,z:0},gear:{armor:0,power:0,visor:0,boots:0},total:2,
    storm:{x:0,z:0,r:999,nx:0,nz:0,nr:999,phase:0,t:1e9,closing:false,tick:1e9}});
  prShow(true);brEquip(cls);const p=prW(...PRR.spawn);P.x=p.x;P.z=p.z;P.face=YAW+Math.PI;camT.set(P.x,0,P.z);
  PRAC.dummy=prBody('dummy',...PRR.dummy,'dummy');prRival(PRAC.botCls);prMenu();prOpenC(false);PRAC.buffs=PR_BUFF.map(b=>({...b,o:null,t:0}));PRAC.buffs.forEach(prGem);prArm();
  BR.can=e=>e===PRAC.dummy?Math.hypot(P.x-e.x,P.z-e.z)<PRR.zone+1.5:e!==PRAC.bot||PRAC.awake;
  brGearHud();brAutoBtn();prChips();prKey='';prHud();brFrame(BR.storm,[])}
function prTick(dt){
  const b=PRAC.bot,d=PRAC.dummy,[u,v]=PRR.ring,c=prW(u,v),far=Math.hypot(P.x-c.x,P.z-c.z);
  const up=P.alive&&far<PRR.sparR+(PRAC.awake?2:-.4);
  if(up!==PRAC.awake){PRAC.awake=up;if(up){PRAC.spar={...prNew(),taken:0};b.hp=b.max;b.react=.6;toast(`fight <b>${BR_HERO[PRAC.botCls].name}</b>`)}else{b.act=null;b.foe=null;b.hitBy=null;b.rally=b.healT=0;PRAC.spar=null;b.ult=0;PRAC.combo=null}}
  /* nobody here can be beaten: a rest fills them up */
  for(const e of[d,b])if(e.hp<e.max&&G.time-(e.hitT||0)>(e===d?2.5:4))e.hp=Math.min(e.max,e.hp+e.max*1.5*dt);
  d.rollCD=99;d.guard=0;if(G.time-(d.hitT||0)>1.2){const k=1-Math.exp(-5*dt);d.x+=(d.home.x-d.x)*k;d.z+=(d.home.z-d.z)*k}
  prTickTest(dt);}
function startPractice(){if(washBusy||!G.title||MP.room)return;audio();landscapeLock();screenWash(()=>{PRAC.on=true;G.mode='royale';SV.s.sel.char=G.cls;persist();startGame()})}

/* ---- where the room bends the match ---- */
{const _begin=royaleBegin;royaleBegin=function(){if(PRAC.on)prBegin();else _begin()};
 const _set=royaleSet;royaleSet=function(on){if(!on&&PRAC.on){PRAC.on=false;prSheet(false);prClear();BR.can=null;_set(false);prShow(false);document.body.classList.remove('prac','prCtl');return}_set(on)};
 const _rooms=brTickRooms;brTickRooms=function(...a){if(!PRAC.on)_rooms(...a)};
 const _zone=brTickZone;brTickZone=function(dt){if(!PRAC.on)_zone(dt)};
 const _loot=brTickLoot;brTickLoot=function(dt){if(PRAC.on)prTickBuffs(dt);else _loot(dt)};
 const _hud=royaleHud;royaleHud=function(){if(!PRAC.on)_hud()};
 const _tick=royaleTick;royaleTick=function(dt,raw){_tick(dt,raw);if(PRAC.on&&BR.on&&!G.title){prTick(dt);prHud()}};
 const _in=brInWall;brInWall=function(x,z,pad=0,still){if(!PRAC.on)return _in(x,z,pad,still);const[u,v]=prL(x,z);return Math.abs(u)>PRR.U-pad||Math.abs(v)>PRR.V-pad};
 const _push=brWallPush;brWallPush=function(o,r){if(!PRAC.on)return _push(o,r);const[u,v]=prL(o.x,o.z),a=PRR.U-r,b=PRR.V-r,p=prW(clamp(u,-a,a),clamp(v,-b,b));o.x=p.x;o.z=p.z};
 /* who fights whom: the partner wants you and only while you are in the ring; the dummy wants nobody */
 const _foes=brFoes;brFoes=function(u){if(!PRAC.on)return _foes(u);if(u.isMe)return BR.bots.filter(b=>BR.can(b));return u===PRAC.bot&&P.alive?[BR.me]:[]};
 const _plan=brPlan;brPlan=function(u,dt){if(!PRAC.on||u.isMe||u===PRAC.bot&&PRAC.awake)return _plan(u,dt);const h=u.home,far=Math.hypot(h.x-u.x,h.z-u.z)>.5;return{x:h.x,z:h.z,go:u===PRAC.bot&&far,face:u===PRAC.bot&&far?null:Math.atan2(P.x-u.x,P.z-u.z),foe:null}};
 const _hit=royaleHit;royaleHit=function(e,dmg,o){const n=_hit(e,dmg,o);if(PRAC.on&&n&&e.isBot)prHit(e,n);return n};
 /* you cannot lose either: at zero your health starts over */
 const _hurt=brHurtMe;brHurtMe=function(...a){if(!PRAC.on)return _hurt(...a);const h=P.hp+(P.guard||0);_hurt(...a);const n=Math.round(h-P.hp-(P.guard||0));if(PRAC.spar&&n>0)PRAC.spar.taken+=n;if(P.hp<=0){P.hp=P.max;hpGhost=P.max;P.inv=Math.max(P.inv,1);renderHp();toast('beaten, health <b>full</b> again')}};
 const _down=royaleDown;royaleDown=function(){if(!PRAC.on)_down()}}
$('prGo').onclick=startPractice;
$('prT0').onclick=()=>{audio();$('prT0').blur();prOpenC(!document.body.classList.contains('prCtl'))};
$('prBox').addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;audio();b.blur();prDo(b.dataset)});
for(const id of['prBox','prT0'])for(const t of['pointerdown','touchstart'])$(id).addEventListener(t,e=>e.stopPropagation(),{passive:true});
/* ?prpreview: straight into the room, for the page that compares floors (it sends {prbg:'white'}) */
if(new URLSearchParams(location.search).has('prpreview')){addEventListener('message',e=>{const id=e.data&&e.data.prbg;if(PR_LOOK[id]){PRAC.look=id;if(PRAC.on&&PRAC.kept)prLook(id)}});
  addEventListener('load',()=>setTimeout(()=>{const q=new URLSearchParams(location.search).get('prbg');if(PR_LOOK[q])PRAC.look=q;PRAC.on=true;G.cls='sword';G.mode='royale';startGame();parent.postMessage({prready:1},'*')},1800))}
document.querySelectorAll('[data-prw]').forEach(b=>b.addEventListener('click',()=>{audio();prSetWin(+b.dataset.prw);b.blur()}));
$('prOpen').onclick=()=>{audio();$('prOpen').blur();prSheet(true)};$('prOk').onclick=()=>prSheet(false);$('prR').addEventListener('pointerdown',e=>{if(e.target===$('prR'))prSheet(false)});
$('prCopy').onclick=()=>navigator.clipboard.writeText(prCsv()).then(()=>{$('prCopy').textContent='copied'},()=>{$('prCopy').textContent='could not copy'});
$('prWipe').onclick=()=>{const b=$('prWipe');if(!b.dataset.sure){b.dataset.sure='1';b.textContent=`clear all ${PRAC.log.length}?`;return}PRAC.log=[];prStore();prTable()};
addEventListener('keydown',e=>{if(!PRAC.on||G.title)return;if(PRAC.sheet){if(e.code==='Escape'||e.code==='Tab'&&!e.shiftKey&&document.activeElement===$('prOk')){e.preventDefault();prSheet(false)}if(!['Tab','Enter','Space'].includes(e.code)||e.defaultPrevented)e.stopImmediatePropagation();else if(e.code!=='Tab')e.stopImmediatePropagation();return}if(e.code==='Tab'){e.preventDefault();e.stopImmediatePropagation();prSheet(true)}},true);
