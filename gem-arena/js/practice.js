'use strict';
/* ================= practice: the training room =================
   An aluminium hall with everything you need to measure a hero. It runs on the solo royale rules (same damage, cooldowns, charge and gear), so a number
   here is the number in a match. Walk onto things to use them:
     pedestals   become that hero            gems      wear that buff; the newest one replaces the old, up or down, and it grows back
     floor pads  health, cooldowns, no buffs  heads     who the sparring partner is
   The dummy never falls: every fight with it is a timed test, and the results are kept per hero and damage buff (the results sheet).
   Places are given as (u, v): u = to the right on screen, v = up the screen. Everything below is inert unless PRAC.on. */
const PRAC={on:false,kept:null,save:null,g:null,buffs:[],pads:[],heroes:{},dummy:null,bot:null,botCls:'bow',awake:false,win:10,test:null,combo:null,spar:null,floats:[],log:[],sheet:false};
const PRR={U:21,V:12.4,dummy:[-12,.6],ring:[12.5,.6],zone:9,sparR:8,spawn:[.6,-6],grow:4};
try{const s=JSON.parse(localStorage.getItem('gemArenaPractice')||'{}');if([5,10,20].includes(s.win))PRAC.win=s.win;if(BR_KEYS.includes(s.bot))PRAC.botCls=s.bot;if(Array.isArray(s.log))PRAC.log=s.log.slice(-600)}catch(e){}
const prStore=()=>{try{localStorage.setItem('gemArenaPractice',JSON.stringify({win:PRAC.win,bot:PRAC.botCls,log:PRAC.log}))}catch(e){}};
const prW=(u,v)=>{const c=Math.cos(YAW),s=Math.sin(YAW);return{x:u*c-v*s,z:-u*s-v*c}},prL=(x,z)=>{const c=Math.cos(YAW),s=Math.sin(YAW);return[x*c-z*s,-x*s-z*c]};
const PR_BUFF=['power','armor','boots','visor'].flatMap((k,i)=>[1,2,3].map(t=>({kind:k,tier:t,u:-17.1+i*9.6+(t-1)*2.7,v:-9.4})));
const PR_HERO={sword:[-4.4,9.4],bow:[.6,9.4],support:[5.6,9.4]},PR_RIVAL={sword:[9.4,10.5],bow:[12.5,10.5],support:[15.6,10.5]};
const PR_PAD=[['hp','full health',[.6,4.6]],['cd','cooldowns',[.6,1.2]],['off','no buffs',[.6,-2.2]]];
const PR_ICON={hp:BR_LOOT.medkit.i,cd:'<path d="M20 12a8 8 0 1 1-3-6.2"/><path d="M20 4v5h-5"/>',off:'<path d="M6 6l12 12M18 6L6 18"/>'};

/* ---- the room ---- */
const prCanvas=(w,h)=>{const c=document.createElement('canvas');c.width=w;c.height=h;return[c,c.getContext('2d')]};
/* one sheet of brushed aluminium: fine streaks, a pressed frame, four screws */
function prSheetTex(floor){
  const N=512,[cv,c]=prCanvas(N,N);c.fillStyle=floor?'#a3adb7':'#b4bdc6';c.fillRect(0,0,N,N);
  for(let i=0;i<2600;i++){c.globalAlpha=.025+Math.random()*.05;c.fillStyle=Math.random()<.5?'#fff':'#4a5560';c.fillRect(Math.random()*N-80,Math.random()*N,60+Math.random()*300,1)}
  c.globalAlpha=1;const line=(q,col,w)=>{c.strokeStyle=col;c.lineWidth=w;c.strokeRect(q,q,N-q*2,N-q*2)};
  line(0,'#4d5864',floor?9:14);line(floor?8:12,'rgba(255,255,255,.55)',3);
  if(floor){c.fillStyle='rgba(60,72,84,.28)';for(let i=1;i<3;i++){c.fillRect(N*i/3-1,8,2,N-16);c.fillRect(8,N*i/3-1,N-16,2)}}
  else{line(46,'rgba(70,82,95,.5)',3);line(50,'rgba(255,255,255,.4)',2);for(const x of[27,N-27])for(const y of[27,N-27]){c.fillStyle='#5b6671';c.beginPath();c.arc(x,y,8,0,7);c.fill();c.fillStyle='#dbe2e8';c.beginPath();c.arc(x-1.5,y-1.5,5,0,7);c.fill()}}
  const t=new THREE.CanvasTexture(cv);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.anisotropy=8;return t}
/* what the metal reflects: a dim studio with long soft lights */
function prEnv(){
  const sc=new THREE.Scene(),gen=new THREE.PMREMGenerator(renderer),add=(col,k,w,h,x,y,z)=>{const m=new THREE.Mesh(new THREE.PlaneGeometry(w,h),new THREE.MeshBasicMaterial({color:new THREE.Color(col).multiplyScalar(k),side:THREE.DoubleSide}));m.position.set(x,y,z);m.lookAt(0,0,0);sc.add(m)};
  sc.add(new THREE.Mesh(new THREE.BoxGeometry(40,24,40),new THREE.MeshBasicMaterial({color:0x7b8792,side:THREE.BackSide})));
  add('#ffffff',2.2,26,4,0,11,-6);add('#ffffff',1.6,26,3,0,11,8);add('#dfeaf5',1.5,5,16,-18,3,0);add('#ffe6b8',1.3,5,14,18,3,4);
  const t=gen.fromScene(sc,.04).texture;gen.dispose();return t}
/* everything painted on the floor, one picture laid flat: zones, pads, names. The room is square to the camera, so it reads straight */
function prPaint(){
  const S=PHONE.matches?48:64,{U,V}=PRR,[cv,c]=prCanvas(U*2*S,V*2*S),X=u=>(u+U)*S,Y=v=>(V-v)*S,ink='#26303a',cream='#fff8ec',gold='#f5c76b';
  const disc=(u,v,r,fill,line,w=.1)=>{c.beginPath();c.arc(X(u),Y(v),r*S,0,7);if(fill){c.fillStyle=fill;c.fill()}if(line){c.strokeStyle=line;c.lineWidth=w*S;c.stroke()}};
  const text=(t,u,v,h,col=ink,w=600)=>{c.font=`${w} ${h*S}px Fredoka,sans-serif`;c.textAlign='center';c.textBaseline='middle';c.fillStyle=col;c.fillText(t,X(u),Y(v))};
  const icon=(svg,u,v,h,col)=>{c.save();c.translate(X(u)-h*S/2,Y(v)-h*S/2);c.scale(h*S/24,h*S/24);c.lineCap=c.lineJoin='round';c.lineWidth=2.6;c.strokeStyle=col;for(const m of svg.matchAll(/d="([^"]+)"/g))c.stroke(new Path2D(m[1]));c.restore()};
  /* the dummy's range: distance rings, so "how far" is something you can see */
  const[du,dv]=PRR.dummy,[ru,rv]=PRR.ring;
  disc(du,dv,PRR.zone,'rgba(38,48,58,.13)',ink,.12);for(const r of[3,6])disc(du,dv,r,null,'rgba(38,48,58,.38)',.05);disc(du,dv,1.3,ink);text('training dummy',du,dv+7.6,.95);
  /* the sparring ring */
  disc(ru,rv,PRR.sparR,'rgba(163,36,72,.17)','#a32448',.18);disc(ru,rv,PRR.sparR-.5,null,'rgba(163,36,72,.5)',.05);text('sparring ring',ru,rv-6.2,.95,'#7d1535');
  for(const[id,name,[u,v]]of PR_PAD){disc(u,v,1.3,ink,gold,.12);icon(PR_ICON[id],u,v,1.35,cream);text(name,u,v-1.75,.62)}
  for(const k in PR_HERO){const[u,v]=PR_HERO[k],h=BR_HERO[k];disc(u,v,1.6,h.ink,h.gem[2],.16);text(h.name,u,v-2.2,.95,ink,700)}
  for(const k in PR_RIVAL){const[u,v]=PR_RIVAL[k],h=BR_HERO[k];disc(u,v,1.1,h.ink,'#a32448',.14);if(PRAC.faces&&PRAC.faces[k]){c.save();c.beginPath();c.arc(X(u),Y(v),1.02*S,0,7);c.clip();c.drawImage(PRAC.faces[k],X(u-1.02),Y(v+1.02),2.04*S,2.04*S);c.restore()}}
  for(const b of PR_BUFF){disc(b.u,b.v,1,'rgba(38,48,58,.85)',BR_TIER[b.tier][2],.12);text('I'.repeat(b.tier),b.u,b.v-1.55,.6,ink,700);if(b.tier===2)text(BR_LOOT[b.kind].name,b.u,b.v+1.75,.85)}
  return cv}
function prBuild(){
  if(PRAC.g)return;
  const g=PRAC.g=new THREE.Group(),{U,V}=PRR,env=prEnv(),mk=(floor,o)=>brPatch(new THREE.MeshStandardMaterial({map:prSheetTex(floor),envMap:env,metalness:.62,roughness:.4,envMapIntensity:.8,...o}),'far');
  const wallM=mk(false),floorM=mk(true,{roughness:.48,metalness:.5});g.rotation.y=YAW;
  floorM.map.repeat.set((U*2+4)/3,(V*2+4)/3);
  const floor=new THREE.Mesh(new THREE.PlaneGeometry(U*2+4,V*2+4).rotateX(-Math.PI/2),floorM);floor.receiveShadow=true;g.add(floor);
  /* paint */
  const paint=new THREE.CanvasTexture(prPaint());paint.anisotropy=8;PRAC.paint=paint;
  const deck=new THREE.Mesh(new THREE.PlaneGeometry(U*2,V*2).rotateX(-Math.PI/2),new THREE.MeshLambertMaterial({map:paint,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2}) /* not brPatch: that one makes everything solid */);deck.position.y=.02;deck.receiveShadow=true;deck.renderOrder=1;g.add(deck);
  /* walls: three-metre sheets, some pushed out, so the wall has steps and shadows. Low at the sides, nothing in front: that is where the camera sits */
  const box=[],M=new THREE.Matrix4(),Q=new THREE.Quaternion(),put=(x,y,z,w,h,d,col)=>box.push({m:new THREE.Matrix4().compose(new THREE.Vector3(x,y,z),new THREE.Quaternion(),new THREE.Vector3(w,h,d)),col});
  const K=ENV.kit;K.seeded(23,()=>{const rand=K.rand,tone=()=>{const q=.82+rand()*.24;return[q,q,q*1.01]};
    for(let i=-8;i<8;i++)for(let j=0;j<4;j++){const out=rand()<.34?1+rand()*2.2:.1+rand()*.5,d=j===0?Math.min(out,.8):out;if(j===3&&rand()<.4)continue;put(i*3+1.5,j*3+1.5,-V-2-1.5+d/2,2.94,2.94,3+d,rand()<.07?[1.25,.93,.42]:tone())}
    for(const s of[-1,1])for(let k=0;k<8;k++){const h=k<2?3:k<5?2:1;for(let j=0;j<h;j++){if(j&&rand()<.2)continue;put(s*(U+2+1.5+rand()*.8),j*3+1.5,-V+.4+k*3,2.94,2.94,2.94,rand()<.08?[1.25,.93,.42]:tone())}}
    /* the edge toward the camera: a low lip */
    for(let i=-8;i<8;i++)put(i*3+1.5,-.9,V+2.6,2.94,2,1.2,tone());
    for(let i=0;i<15;i++){const s=rand()<.28?2.6:1+rand()*1.3;PRAC.floats.push({x:(rand()-.5)*54,y:11+rand()*8,z:-V-4-rand()*13,s,a:rand()*6,b:rand()*6,k:.05+rand()*.12,gold:rand()<.3})}});
  const inst=(list,sh)=>{const m=new THREE.InstancedMesh(new THREE.BoxGeometry(1,1,1),wallM,list.length);m.castShadow=m.receiveShadow=sh;m.frustumCulled=false;g.add(m);return m},C=new THREE.Color();
  const walls=inst(box,true);box.forEach((b,i)=>{walls.setMatrixAt(i,b.m);walls.setColorAt(i,C.setRGB(...b.col))});
  const fl=PRAC.floatM=inst(PRAC.floats,false);PRAC.floats.forEach((f,i)=>fl.setColorAt(i,f.gold?C.setRGB(1.3,.95,.42):C.setRGB(.95,.97,1)));
  /* the ring that marks a choice: your hero's pedestal is empty, the sparring partner's head is circled */
  const mark=col=>{const m=new THREE.Mesh(new THREE.RingGeometry(1.25,1.45,40).rotateX(-Math.PI/2),new THREE.MeshBasicMaterial({color:col,transparent:true,depthWrite:false,toneMapped:false}));m.position.y=.06;m.renderOrder=2;g.add(m);return m};
  PRAC.pick=mark(0xf5c76b);PRAC.here=mark(0xf5c76b);PRAC.here.scale.setScalar(1.35);
  scene.add(g);
  /* real faces on the floor once their pictures have decoded */
  PRAC.faces={};Promise.all(BR_KEYS.map(k=>{const i=new Image();i.src=BR_FACE[k];return i.decode().then(()=>{PRAC.faces[k]=i})})).then(()=>document.fonts?document.fonts.ready:0).then(()=>{paint.image=prPaint();paint.needsUpdate=true}).catch(()=>{})}
/* the courtyard's walls, bushes, rooms and lamps step out while you are in here, and come back exactly as they were */
function prShow(on){
  if(on===!!PRAC.kept)return;
  if(on){prBuild();const L=[BR_WALLS,BR_SEGS,BR_BUSH,BR_ROOMS,BR_LAMPS];PRAC.kept=L.map(a=>[a,a.splice(0)]);BRL.cur=BRL.room=null;BRL.k=0;BRU.uBrJ.value.w=0;
    PRAC.save={bg:scene.background,fog:scene.fog,sky:ENV.sky.visible,calm:BR_T.calm};scene.background=new THREE.Color(0x9fabb6);scene.fog=new THREE.Fog(0x9fabb6,44,96);ENV.sky.visible=false;ENV.world.visible=false;BR_T.calm=0;
    BRU.uBrOn.value=1;brLightSet(true);const c=v=>new THREE.Color().setHex(v,THREE.LinearSRGBColorSpace);hemi.color.copy(c(0xdfe8f2));hemi.groundColor.copy(c(0x7d8893));hemi.intensity=1.5;sun.color.copy(c(0xfff1dc));sun.intensity=2.1;SUN_OFF.set(3.5,14,13.3)} /* the light comes over your left shoulder, so the back wall is lit */
  else{for(const[a,l]of PRAC.kept){a.length=0;a.push(...l)}PRAC.kept=null;const s=PRAC.save;scene.background=s.bg;scene.fog=s.fog;ENV.sky.visible=s.sky;ENV.world.visible=true;BR_T.calm=s.calm;BRU.uBrOn.value=0;brLightSet(false)}
  BRP.block=null;PRAC.g.visible=on}

/* ---- people ---- */
function prBody(cls,u,v,name){const p=prW(u,v),b=brSpawnBot(cls,0,p.x,p.z,name);b.face=YAW;b.home=p;return b}
function prHeroes(){for(const k in PR_HERO){const b=prBody(k,...PR_HERO[k],BR_HERO[k].name);enemies.pop();BR.bots.pop();b.ink&&b.ink.setHex(0x0a0a12);PRAC.heroes[k]=b}} /* stand on the pedestals, belong to no fight */
function prRival(cls){
  if(PRAC.bot){const o=PRAC.bot;scene.remove(o.g);o.tex.dispose();BR.bots=BR.bots.filter(b=>b!==o);enemies=enemies.filter(b=>b!==o);if(o.brMark)o.brMark.until=0;for(const s of BR.shots)if(s.b===o){scene.remove(s.m);s.dead=1}BR.shots=BR.shots.filter(s=>!s.dead);o.state='dead'}
  PRAC.botCls=cls;PRAC.awake=false;PRAC.bot=prBody(cls,...PRR.ring,BR_HERO[cls].name);const[u,v]=PR_RIVAL[cls];PRAC.pick.position.set(u,.06,-v)}
function prBecome(k){
  const from=G.cls;swapShatter(from,k);wrClear();clearSnares();solReset();P.qk=null;P.mv=null;P.atkT=-1;P.cd=.15;P.roll=P.dashT=P.xT=P.whirlT=P.quakeT=P.spinT=P.novaT=P.stormT=0;P.tgt=P.lock=null;
  brEquip(k);BR.rootT=0;if(BR.gear.armor){P.guard=BR_LOOT.armor.v[BR.gear.armor];renderHp()}TEAM.swapAnim=SWAP_ANIM;hero.g.scale.setScalar(.01);sfx('roll');prStand();prArm();toast(`you are <b>${BR_HERO[k].name}</b>`)}
const prStand=()=>{for(const k in PRAC.heroes)PRAC.heroes[k].g.visible=k!==G.cls;const[u,v]=PR_HERO[G.cls];PRAC.here.position.set(u,.06,-v)};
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

/* ---- pads: step on to use. Staying on health or cooldowns keeps them full ---- */
function prPads(){
  const free=()=>!heroLocked()&&!KA.ult&&!(P.stormT>0)&&!(P.novaT>0)&&!SOL.action&&!(TEAM.swapAnim>0),done=(c,x,z)=>{ringFx(x,z,c,.4,2.6,.45,.95);sfx('levelUp')};
  const pad=(id,at,r,fn,stay)=>({id,...prW(...at),r,fn,stay,in:false,t:0});
  PRAC.pads=[
    pad('hp',PR_PAD[0][2],1.3,(p,again)=>{P.hp=P.max;hpGhost=P.max;renderHp();if(!again){done(0x5fe08f,p.x,p.z);toast('health <b>full</b>')}return true},true),
    pad('cd',PR_PAD[1][2],1.3,(p,again)=>{if(ultOn())return false;prReady();if(!again){SOL.rally=0;done(0xf5c76b,p.x,p.z);toast('everything is <b>ready</b>')}return true},true),
    pad('off',PR_PAD[2][2],1.3,p=>{Object.assign(BR.gear,{armor:0,power:0,visor:0,boots:0});P.guard=0;renderHp();brGearHud();prArm();done(0xffffff,p.x,p.z);toast('buffs <b>off</b>');return true}),
    ...BR_KEYS.map(k=>pad('h-'+k,PR_HERO[k],1.5,()=>{if(k===G.cls)return true;if(!free())return false;prBecome(k);return true})),
    ...BR_KEYS.map(k=>pad('r-'+k,PR_RIVAL[k],1.1,p=>{if(k===PRAC.botCls)return true;if(!free())return false;prRival(k);prStore();done(0xf0506b,p.x,p.z);toast(`sparring with <b>${BR_HERO[k].name}</b>`);return true}))]}
function prTickPads(dt){
  for(const p of PRAC.pads){const on=P.alive&&Math.hypot(P.x-p.x,P.z-p.z)<p.r;if(!on){p.in=false;continue}
    if(!p.in){if(p.fn(p,false)){p.in=true;p.t=.5}}else if(p.stay&&(p.t-=dt)<=0){p.t=.5;p.fn(p,true)}}}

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
function prClear(){for(const b of PRAC.buffs)if(b.o)brTake(b.o);for(const k in PRAC.heroes){const b=PRAC.heroes[k];scene.remove(b.g);b.tex.dispose()}Object.assign(PRAC,{buffs:[],pads:[],heroes:{},dummy:null,bot:null,awake:false,spar:null,combo:null})}
function prBegin(){
  const cls=BR_KEYS.includes(G.cls)?G.cls:'sword';prClear();brClean();document.body.classList.add('royale','prac');ARENA=BR_ARENA;
  for(const e of enemies)scene.remove(e.g);enemies.length=0;for(const r of rocks)scene.remove(r.g);rocks.length=0;
  Object.assign(BR,{on:true,over:false,won:false,live:false,src:null,hold:0,count:0,kills:0,looted:0,lastBy:null,rootT:0,zoom:1,combo:0,koT:-99,koLog:[],outside:false,mapT:0,look:{x:0,z:0},gear:{armor:0,power:0,visor:0,boots:0},total:2,
    storm:{x:0,z:0,r:999,nx:0,nz:0,nr:999,phase:0,t:1e9,closing:false,tick:1e9}});
  prShow(true);brEquip(cls);const p=prW(...PRR.spawn);P.x=p.x;P.z=p.z;P.face=YAW+Math.PI;camT.set(P.x,0,P.z);
  PRAC.dummy=prBody('dummy',...PRR.dummy,'dummy');prRival(PRAC.botCls);prHeroes();prStand();PRAC.buffs=PR_BUFF.map(b=>({...b,o:null,t:0}));PRAC.buffs.forEach(prGem);prPads();prArm();
  BR.can=e=>e===PRAC.dummy?Math.hypot(P.x-e.x,P.z-e.z)<PRR.zone+1.5:e!==PRAC.bot||PRAC.awake;
  brGearHud();brAutoBtn();prChips();prKey='';prHud();brFrame(BR.storm,[])}
function prTick(dt){
  const b=PRAC.bot,d=PRAC.dummy,[u,v]=PRR.ring,c=prW(u,v),far=Math.hypot(P.x-c.x,P.z-c.z);
  const up=P.alive&&far<PRR.sparR+(PRAC.awake?2:-.4);
  if(up!==PRAC.awake){PRAC.awake=up;if(up){PRAC.spar={...prNew(),taken:0};b.hp=b.max;b.react=.6;toast(`fight <b>${BR_HERO[PRAC.botCls].name}</b>`)}else{b.act=null;b.foe=null;b.hitBy=null;b.rally=b.healT=0;PRAC.spar=null;b.ult=0;PRAC.combo=null}}
  /* nobody here can be beaten: a rest fills them up */
  for(const e of[d,b])if(e.hp<e.max&&G.time-(e.hitT||0)>(e===d?2.5:4))e.hp=Math.min(e.max,e.hp+e.max*1.5*dt);
  d.rollCD=99;d.guard=0;if(G.time-(d.hitT||0)>1.2){const k=1-Math.exp(-5*dt);d.x+=(d.home.x-d.x)*k;d.z+=(d.home.z-d.z)*k}
  for(const k in PRAC.heroes){const h=PRAC.heroes[k];if(!h.g.visible)continue;brDraw(h,dt,false);h.bar.visible=false;h.g.updateMatrixWorld(true);if(h.fuse)h.fuse.sync()}
  prTickPads(dt);prTickTest(dt);
  const M=new THREE.Matrix4(),E=new THREE.Euler(),Q=new THREE.Quaternion(),A=new THREE.Vector3(),S=new THREE.Vector3(),t=G.time;PRAC.floats.forEach((f,i)=>PRAC.floatM.setMatrixAt(i,M.compose(A.set(f.x,f.y+Math.sin(t*.4+f.a)*.5,f.z),Q.setFromEuler(E.set(f.a+t*f.k,f.b+t*f.k*.8,0)),S.setScalar(f.s))));PRAC.floatM.instanceMatrix.needsUpdate=true;
  const q=1+.05*Math.sin(t*4);PRAC.pick.scale.setScalar(q*.98);PRAC.here.scale.setScalar(q*1.35)}
function startPractice(){if(washBusy||!G.title||MP.room)return;audio();landscapeLock();screenWash(()=>{PRAC.on=true;G.mode='royale';SV.s.sel.char=G.cls;persist();startGame()})}

/* ---- where the room bends the match ---- */
{const _begin=royaleBegin;royaleBegin=function(){if(PRAC.on)prBegin();else _begin()};
 const _set=royaleSet;royaleSet=function(on){if(!on&&PRAC.on){PRAC.on=false;prSheet(false);prClear();BR.can=null;_set(false);prShow(false);document.body.classList.remove('prac');return}_set(on)};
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
document.querySelectorAll('[data-prw]').forEach(b=>b.addEventListener('click',()=>{audio();prSetWin(+b.dataset.prw);b.blur()}));
$('prOpen').onclick=()=>{audio();$('prOpen').blur();prSheet(true)};$('prOk').onclick=()=>prSheet(false);$('prR').addEventListener('pointerdown',e=>{if(e.target===$('prR'))prSheet(false)});
$('prCopy').onclick=()=>navigator.clipboard.writeText(prCsv()).then(()=>{$('prCopy').textContent='copied'},()=>{$('prCopy').textContent='could not copy'});
$('prWipe').onclick=()=>{const b=$('prWipe');if(!b.dataset.sure){b.dataset.sure='1';b.textContent=`clear all ${PRAC.log.length}?`;return}PRAC.log=[];prStore();prTable()};
addEventListener('keydown',e=>{if(!PRAC.on||G.title)return;if(PRAC.sheet){if(e.code==='Escape'||e.code==='Tab'&&!e.shiftKey&&document.activeElement===$('prOk')){e.preventDefault();prSheet(false)}if(!['Tab','Enter','Space'].includes(e.code)||e.defaultPrevented)e.stopImmediatePropagation();else if(e.code!=='Tab')e.stopImmediatePropagation();return}if(e.code==='Tab'){e.preventDefault();e.stopImmediatePropagation();prSheet(true)}},true);
