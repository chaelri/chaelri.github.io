'use strict';
/* ================= royale: rivals =================
   Every fighter (rivals, and your own hero on auto) runs the same brain: brSense() looks and listens, brPlan() picks a goal and a move.
   Rivals wear the real hero outfits and play the real swing poses; every heavy hit draws its area on the floor first, so it can be dodged. */
const BR_HERO={
  sword:{name:'kael',role:'close range',hp:168,see:13,reach:2.6,speed:7.2,keep:1.7,el:'fire',ink:'#A3245C',lit:'#ff8fc0',gem:['#ffd6e7','#f9a8d4','#f472b6','#db2777','#9d174d']},
  bow:{name:'wren',role:'long range',hp:118,see:16,reach:14,speed:7,keep:9,el:'nature',ink:'#0B6072',lit:'#7fe6f5',gem:['#e6fbff','#a5ecf7','#4fd6ea','#0b8fa8','#075870']},
  support:{name:'sol',role:'heals and pulls',hp:150,see:14,reach:2.7,speed:7.1,keep:1.9,el:'gem',ink:'#5B3AA8',lit:'#cdbbff',gem:['#ede6ff','#c4b5fd','#a78bfa','#7c5cd6','#4a3386']},
  veya:{name:'veya',role:'poison and blooms',hp:120,see:15,reach:9,speed:7.05,keep:5.6,el:'nature',ink:'#07764b',lit:'#92fba5',gem:['#dcffe8','#92fba5','#3bd888','#0f9a5c','#064859']},
  rook:{name:'rook',role:'chain bolts and rails',hp:136,see:14,reach:8.5,speed:7.25,keep:4.8,el:'water',ink:'#9c4308',lit:'#ffdf75',gem:['#fff4cc','#ffd966','#ffbf3c','#d47812','#7c2d08']},
  bram:{name:'bram',role:'tank',hp:176,see:13,reach:3.0,speed:6.9,keep:1.8,el:'gem',ink:'#27479f',lit:'#9fc0ff',gem:['#e3ebff','#adc2ff','#6f93ff','#3357d6','#182c80']},
  koa:{name:'koa',role:'fighter',hp:142,see:13,reach:2.7,speed:7.35,keep:1.55,el:'gem',ink:'#1c4a5e',lit:'#a9ecf3',gem:['#f4fdff','#bfe6ee','#6fb4cf','#2f7698','#103a5a']},
  vex:{name:'saker',role:'assassin',hp:156,see:14,reach:2.8,speed:7.7,keep:1.55,el:'gem',ink:'#761337',lit:'#ff9d9f',gem:['#fff0cc','#ff9d9f','#ff4268','#b7134a','#421732']},
  lumi:{name:'lumi',role:'support',hp:134,see:14,reach:8.5,speed:7,keep:6.4,el:'gem',ink:'#125450',lit:'#abffdc',gem:['#fffbe5','#c9ffdb','#88ffcd','#229888','#135452']},
  kiln:{name:'kiln',role:'tank',hp:178,see:13,reach:3,speed:6.8,keep:1.7,el:'gem',ink:'#752a20',lit:'#ffda84',gem:['#fff1ac','#ffb438','#f27a30','#cb5133','#622231']},
  iris:{name:'iris',role:'marksman',hp:122,see:15,reach:12,speed:7.15,keep:8.5,el:'gem',ink:'#124553',lit:'#90ffe2',gem:['#e3fffa','#abffe5','#64f5d0','#108a85','#124553']},
  sable:{name:'sable',role:'assassin',hp:136,see:14,reach:2.5,speed:7.55,keep:1.5,el:'gem',ink:'#4a2a5e',lit:'#ff8aa0',gem:['#f0ecf7','#c9c0dc','#8a7fa8','#453a5e','#1c1529']},
};
const BR_KEYS=['sword','bow','support','veya','rook','bram','sable','koa','iris','kiln','vex','lumi'];
/* the training dummy: a bare steel gem, 150 health */
PALS.steel=['#aab6c2','#505c68','#7f8c99','#3c4650'];BR_HERO.dummy={name:'dummy',hp:150,see:0,reach:0,speed:0,keep:0,el:'gem',ink:'#3a434d',lit:'#dfe7ef',gem:['#f4f8fb','#d5dde5','#aab5c1','#76828f','#4a545f']};

/* ---- body ---- */
function brCopy(o,swap){ // light copy of a weapon: shares geometry, skips the outline shells (they are rebuilt in the rival colour)
  const c=o.isMesh?new THREE.Mesh(o.geometry,swap&&swap.get(o.material)||o.material):o.isLine?new THREE.Line(o.geometry,o.material):new THREE.Group();
  c.position.copy(o.position);c.quaternion.copy(o.quaternion);c.scale.copy(o.scale);c.castShadow=o.castShadow;
  for(const k of o.children)if(k!==o.userData.hull&&k!==bowGlow&&k!==nock)c.add(brCopy(k,swap));
  return c}
let brBlade=null;const BR_INK=0xe0274a; /* rivals' outline */
function brBody(cls){
  const ch=buildGemChibi({palette:skinOf(cls),joints:true}),pt=ch.parts,out={ch,warden:null,sword:null,nock:null};
  if(cls==='sword'){dressKnight(ch);brBlade=brBlade||gemMat(EL.fire.blade[0],EL.fire.blade[1],1.5);const s=out.sword=brCopy(sword,new Map([[bladeM,brBlade]]));out.tip=s.children[0];pt.elbows[1].add(s)}
  else if(cls==='bow'){dressScout(ch);const b=brCopy(bow);out.nock=new THREE.Mesh(nock.geometry,ARROW_M.nature);out.nock.visible=false;b.add(out.nock);pt.elbows[0].add(b)}
  else if(cls==='support'){out.warden=buildDuskWarden(ch);out.warden.show(true)}
  else if(cls==='veya'){dressVeya(ch);out.veya=true}
  else if(cls==='rook'){dressRook(ch);out.rook=true}
  else if(KI[cls]){dressKI(ch,cls);out.ki=true;out.extra=[pt.irisGun||pt.koTail||pt.kilnFlame,...(pt[cls+'Wings']||{children:[]}).children].filter(Boolean)}
  else if(cls==='bram'){dressBram(ch);out.bram=true;out.extra=[pt.maul,pt.shield]}
  else if(cls==='sable'){dressSable(ch);out.sable=true;out.extra=pt.daggers}
  if(cls==='bow'){ch.g.traverse(o=>{if(o.geometry===stringGeo)out.string=o.geometry=stringGeo.clone();else if(o.geometry===bowLimb.geometry)o.geometry=out.limbG=bowLimb.geometry.clone()});out.bow=out.nock.parent;out.armL0=pt.arms[0].position.clone();out.armR0=pt.arms[1].position.clone()}
  brOwn(out);const ms=[];ch.g.traverse(o=>{if(o.isMesh&&o.material.isShaderMaterial)ms.push(o)});ms.forEach(o=>addHull(o,.1,OL_RED));
  out.J=[...pt.legs,...pt.knees,...pt.arms,...pt.elbows,pt.spine,pt.neck,pt.hips,...(out.sword?[out.sword,out.tip]:[]),...(out.extra||[])];out.fuse=brFuse(out,cls+skinOf(cls),o=>o===out.nock||o.geometry===out.limbG);if(out.fuse)out.ink.setHex(BR_INK);out.X={st:'idle',from:null,t:0,d:0,shown:null};
  return out}
function brTag(text,color,gear,hunt=[]){
  const cv=document.createElement('canvas');cv.width=640;cv.height=96;const c=cv.getContext('2d');
  const list=gear&&typeof BR_GEAR!=='undefined'?BR_GEAR.filter(k=>gear[k]>0).map(k=>brLootTex(k,BR_TIER[gear[k]]).image):[];for(const h of hunt.slice(-2))list.push(brFoePic(h.type,h.el).cv);
  c.font="700 62px Fredoka,sans-serif";c.textBaseline='middle';c.fillStyle=color;c.strokeStyle='rgba(28,19,21,.9)';c.lineWidth=8;c.lineJoin='round';c.shadowColor='rgba(30,20,12,.95)';c.shadowBlur=12;c.shadowOffsetY=3;
  if(!list.length){c.textAlign='center';c.strokeText(text,320,50);c.fillText(text,320,50)}
  else{const nw=c.measureText(text).width,gs=58,gg=6,ng=14,tw=nw+ng+list.length*gs+(list.length-1)*gg;let x=Math.max(16,320-tw/2);
    c.textAlign='left';c.strokeText(text,x,50);c.fillText(text,x,50);x+=nw+ng;
    c.shadowBlur=6;list.forEach(im=>{c.drawImage(im,x,50-gs/2,gs,gs);x+=gs+gg})}
  const t=new THREE.CanvasTexture(cv);t.generateMipmaps=false;t.minFilter=THREE.LinearFilter;return t}
function brTagSync(b){if(!b||!b.tag)return;const tex=brTag(b.name,b.tagC||'#ffffff',b.gear,b.hunt);b.tag.material.map=tex;b.tag.material.needsUpdate=true;if(b.tex)b.tex.dispose();b.tex=tex}
const brPlaneG=new THREE.PlaneGeometry(1,1),brFlat=(color,z,order)=>{const m=new THREE.Mesh(brPlaneG,new THREE.MeshBasicMaterial({color,depthTest:false,transparent:true,depthWrite:false,toneMapped:false}));m.position.z=z;m.renderOrder=order;return m};
function brSpawnBot(cls,n,x,z,name=BR_HERO[cls].name+' '+n){
  const cfg=BR_HERO[cls],g=new THREE.Group(),body=brBody(cls),bar=new THREE.Group(),tex=brTag(name,'#ffffff');
  g.position.set(x,0,z);g.add(body.ch.g);if(body.fuse)g.add(body.fuse.holder);
  const back=brFlat(0x1c1315,0,8),fill=brFlat(0xf0506b,.002,9),shield=brFlat(0x6fd8ff,.003,10),tag=new THREE.Mesh(brPlaneG,new THREE.MeshBasicMaterial({map:tex,transparent:true,depthTest:false,depthWrite:false,toneMapped:false}));
  back.scale.set(1.84,.32,1);fill.scale.set(1.68,.16,1);shield.scale.set(.01,.16,1);tag.scale.set(5.6,.84,1);tag.position.y=.56;tag.renderOrder=10;bar.add(back,fill,shield,tag);bar.position.y=cls==='kiln'?4:3.35;g.add(bar);
  const ice=new THREE.Mesh(tGeo.golem,new THREE.MeshBasicMaterial({color:0xcfefff,transparent:true,opacity:0,depthWrite:false}));ice.scale.set(1.5,2.2,1.5);ice.visible=false;g.add(ice);
  const rootM=new THREE.Mesh(ringG,new THREE.MeshBasicMaterial({color:0x5fe08f,transparent:true,opacity:0,depthWrite:false}));rootM.rotation.x=-Math.PI/2;rootM.position.y=.06;rootM.scale.setScalar(1.1);rootM.visible=false;g.add(rootM);
  scene.add(g);
  const face=Math.atan2(-x,-z),b=Object.assign(body,{isBot:true,cls,name,cfg,g,body:body.ch.g,bar,fill,shield,tag,tex,ice,rootM,flash:{value:0},type:'bouncer',el:cfg.el,T:{r:.62,size:1.25},
    x,z,vx:0,vz:0,kx:0,kz:0,face,hp:cfg.hp,max:cfg.hp,guard:0,gear:{armor:0,power:0,visor:0,boots:0},ult:0,state:'chase',t:0,
    burn:0,burnTick:0,chill:0,chillN:0,frozen:0,stun:0,root:0,natN:0,stag:0,lift:0,shakeT:0,pop:0,ghostWait:0,
    act:null,cd:0,skillCD:rnd(1,2),cdE:rnd(1,3),cdR:rnd(3,6),rollCD:rnd(1,3),rollT:0,rally:0,swings:0,shotsN:0,hum:0,healT:0,healN:0,garden:0,staticN:0,staticT:0,inv:0,kSlow:0,focus:new Map(),hurtT:0,spinY:0,shown:false},brMind());
  enemies.push(b);BR.bots.push(b);return b}
const brMind=()=>({foe:null,foeT:0,lx:0,lz:0,react:0,think:rnd(0,.2),goal:null,goalT:0,path:null,pathT:0,px:0,pz:0,side:Math.random()<.5?1:-1,sideT:0,heard:null,stuck:0,sx:0,sz:0,look:rnd(0,6),dashChk:0});

/* balance, tuned on simulated matches: me = your basic hits, skills and ultimate on rivals, cap = the biggest single hit of each, duel = rivals on each other, in = rivals on you, calm = seconds of looting before rivals hunt */
const BR_T={me:{sword:[.33,1.15,.08],bow:[.17,.175,.37],support:[.7,1.1,.7],veya:[.32,.44,.48],rook:[.34,.44,.48],bram:[1,.7,.7],sable:[1,.7,.7],koa:[1,.7,.7],iris:[1,.7,.7],kiln:[1.25,.9,.9],vex:[1,.7,.7],lumi:[1,.7,.7]},cap:[28,60,80],duel:.2,calm:30};

/* ---- telegraphs: the danger area on the floor, same red as the other monsters' warnings ---- */
const brTeleG=new Map(),brTeleGeo=arc=>{const k=arc.toFixed(2);if(!brTeleG.has(k)){const g=new THREE.CircleGeometry(1,40,-arc,arc*2);g.rotateX(-Math.PI/2);g.rotateY(-Math.PI/2);brTeleG.set(k,g)}return brTeleG.get(k)};
function brTele(x,z,face,arc,r,life,color=0xff304d){
  const mk=o=>{const m=new THREE.Mesh(brTeleGeo(arc),new THREE.MeshBasicMaterial({color,transparent:true,opacity:o,depthWrite:false,side:THREE.DoubleSide,toneMapped:false}));m.rotation.y=face+Math.PI;m.position.set(x,.09,z);m.renderOrder=4;scene.add(m);return m};
  const base=mk(.14),grow=mk(.24);base.scale.setScalar(r);BR.teles.push({base,grow,r,t:0,life,x,z})}
/* a straight strip from the caster: the cleave's warning */
const brLaneG=(()=>{const g=new THREE.PlaneGeometry(3.4,1);g.rotateX(-Math.PI/2);g.translate(0,0,.5);return g})();
function brTeleLane(x,z,face,len,life,w=1){
  const mk=o=>{const m=new THREE.Mesh(brLaneG,new THREE.MeshBasicMaterial({color:0xff304d,transparent:true,opacity:o,depthWrite:false,side:THREE.DoubleSide,toneMapped:false}));m.rotation.y=face;m.position.set(x,.09,z);m.renderOrder=4;scene.add(m);return m};
  const base=mk(.14),grow=mk(.24);base.scale.set(w,1,len);grow.scale.x=w;BR.teles.push({base,grow,r:len,lane:true,t:0,life,x:x+Math.sin(face)*len/2,z:z+Math.cos(face)*len/2})}
/* along the strip in front of (x,z): the same ground your own moon cleave burns */
const brInLane=(x,z,face,f)=>{const dx=f.x-x,dz=f.z-z,al=dx*Math.sin(face)+dz*Math.cos(face);return al>-.5&&al<11&&Math.abs(dx*Math.cos(face)-dz*Math.sin(face))<1.7+(f.isMe?0:f.T.r*.6)};
function brTickTeles(dt){
  for(const q of BR.teles){q.t+=dt;const k=clamp(q.t/q.life);if(q.lane)q.grow.scale.z=Math.max(.01,q.r*k);else q.grow.scale.setScalar(Math.max(.01,q.r*k));q.base.visible=q.grow.visible=brNear(q.x,q.z,q.r);
    if(q.t>=q.life){scene.remove(q.base,q.grow);q.base.material.dispose();q.grow.material.dispose();q.dead=1}}
  BR.teles=BR.teles.filter(q=>!q.dead)}

/* ---- senses ---- */
/* the bush rule, the same for everybody: inside a bush you cannot be seen, unless the other hero is right next to you or you just attacked or got hit */
const brSpotR=u=>BR_LOOT.visor.v[u.gear?u.gear.visor:0],brOpen=(u,t)=>{u.openT=Math.max(u.openT||0,G.time+t)};
const brHid=(v,u)=>{if(!u.cls||u.ally&&v.isMe)return false;const d=Math.hypot(u.x-v.x,u.z-v.z),open=G.time<(u.openT||0);
  if(brVeiled(u)&&d>2.4)return true; /* Sable's veil: only somebody right beside her sees her */
  if(brWalled(v,u)&&(!brClear(v.x,v.z,u.x,u.z)||d>5&&!open))return true; /* a roof between you: only through a doorway */
  return !open&&brBushAt(u.x,u.z)>=0&&d>brSpotR(v)};
const brSees=(u,f)=>!(u.snow>1.4)&&Math.hypot(f.x-u.x,f.z-u.z)<BR_HERO[u.cls].see*BR_PERK.zoom[u.gear.visor]&&!brHid(u,f)&&brClear(u.x,u.z,f.x,f.z);
const brUp=e=>e&&(e.isMe?P.alive:e.state!=='dead'&&e.hp>0);
const brMate=(a,b)=>a===b||!!a&&!!b&&a.sq!==undefined&&a.sq===b.sq; /* same team (js/squad.js) */
const brReach=u=>BR_HERO[u.cls].reach;
function brFoes(u){const l=BR.bots.filter(b=>b!==u&&b.state!=='dead'&&!(u.isMe&&b.ally)&&!brMate(u,b));if(!u.isMe&&!u.ally&&P.alive&&!BR.over)l.push(BR.me);return l}
function brSense(u){
  let best=null,score=1e9;
  const calm=G.time<BR_T.calm; /* the opening is for looting: only fight someone who is right there or who hit you */
  const mob=f=>(f.isMe||f.isPeer)&&f!==u.foe&&f!==u.hitBy&&!u.isMe&&BR.bots.filter(b=>b!==u&&b.foe===f&&b.state!=='dead').length>=(SQ.on?Math.min(SQ.size,BR.storm.phase?3:2):BR.storm.phase?2:1); /* nobody joins a pile on you: one at a time early, two later */
  for(const f of brFoes(u)){if(mob(f))continue;if(calm&&f!==u.hitBy&&f!==u.foe&&Math.hypot(f.x-u.x,f.z-u.z)>4||!brSees(u,f))continue;const s=Math.hypot(f.x-u.x,f.z-u.z)-(f===u.foe?3:0)-(f===u.hitBy?2.5:0)+f.hp/f.max*3;if(s<score){score=s;best=f}}
  for(const e of enemies){if(!(e.isGuardian||e.isPest)||e.state==='dead'||!brSees(u,e))continue;const s=Math.hypot(e.x-u.x,e.z-u.z)+(e.isBox?(u.isMe||BR.storm.phase<3?5:20)-(e.tier===3?3:0):u.hp>u.max*(e.isPest?.45:.65)?e.isPest?4:7:20);if(s<score&&s<18){score=s;best=e}}
  if(best){if(best!==u.foe)u.react=u.isMe?.05:rnd(.28,.55)*brSharp();u.foe=best;u.foeT=G.time;u.lx=best.x;u.lz=best.z}
  else if(u.foe&&(!brUp(u.foe)||G.time-u.foeT>3.2))u.foe=null;
  sqShare(u)}
/* a fight makes noise: rivals nearby may come looking */
function brNoise(src,x,z,r){for(const b of BR.bots)if(!brMate(b,src)&&!b.foe&&Math.hypot(b.x-x,b.z-z)<r&&(BR.bots.length<4||b.gear.power+b.gear.armor>1&&b.hp>b.max*.7)&&Math.random()<.14)b.heard={x:x+rnd(-2,2),z:z+rnd(-2,2),t:G.time}}

/* ---- decisions ---- */
function brWants(u,o){
  if(o.kind==='medkit')return u.hp<u.max*.8;if(o.kind==='ult')return u.ult<.95;
  if(o.kind==='armor')return o.tier>u.gear.armor||u.guard<BR_LOOT.armor.v[o.tier]*.6;return o.tier>u.gear[o.kind]}
function brPlan(u,dt){ // -> {mx,mz: where to run, face, foe: in the fight, far}
  const s=BR.storm,out={x:u.x,z:u.z,go:false,face:null,foe:null};
  u.think-=dt;if(u.think<=0){u.think=rnd(.12,.2);brSense(u)}
  u.goalT-=dt;u.react=Math.max(0,u.react-dt);
  const dz=Math.hypot(u.x-s.x,u.z-s.z),dn=Math.hypot(u.x-s.nx,u.z-s.nz),safe=(x,z,m=1.5)=>Math.hypot(x-s.x,z-s.z)<s.r-m;
  const f=u.foe&&brUp(u.foe)?u.foe:null,d=f?Math.hypot(f.x-u.x,f.z-u.z):99,seen=f&&G.time-u.foeT<.45,weak=u.hp<u.max*.34;
  const leave=dz>s.r-1.2||(s.closing||s.t<4)&&dn>s.nr-.8&&(!seen||dz>s.r-3.5);
  if(leave){ // the zone first, always
    if(u.why!=='zone'||u.goalT<=0||!u.goal){const r=Math.max(.5,s.nr*.6);u.goal=brSpot(s.nx,s.nz,r,.9);u.goalT=4;u.why='zone'}
    Object.assign(out,{x:u.goal.x,z:u.goal.z,go:true});if(seen&&d<brReach(u)){out.foe=f;out.face=Math.atan2(f.x-u.x,f.z-u.z)}return out}
  {const q=sqPlan(u,out,f,d,seen);if(q)return q}
  if(u.why==='hide'&&u.hideT>0&&!u.isMe){ // lying in wait: let them walk up to the bush
    if(!(u.hitBy&&G.time-u.hitT<.6)&&(!f||!seen||d>((u.cls==='bow'||u.cls==='iris')?8:4.5))&&brBushAt(u.x,u.z)>=0){u.hideT-=dt;if(f&&seen)out.face=Math.atan2(f.x-u.x,f.z-u.z);return out}
    u.hideT=0}
  if(f&&seen){
    const a=Math.atan2(f.x-u.x,f.z-u.z),keep=BR_HERO[u.cls].keep+(f.T?f.T.r-.6:0);out.foe=f;out.face=a;out.go=true;u.why='fight';
    u.sideT-=dt;if(u.sideT<=0){u.sideT=rnd(.7,1.7);u.side=Math.random()<.5?1:-1}
    const med=weak&&f.hp>f.max*.25?brBestLoot(u,16,o=>o.kind==='medkit'||o.kind==='armor'):null;
    if(med){out.x=med.x;out.z=med.z;if(d>5)out.face=null}
    else if(((weak||d<keep-1.6)&&((u.cls==='bow'||u.cls==='iris')||u.cls==='veya'||u.cls==='lumi')||u.cls==='sable'&&!u.act&&u.hp<u.max*SB_CFG.flee&&f.hp>f.max*SB_CFG.low&&u.cdE>.6&&!(u.ult>=1))){out.x=u.x-Math.sin(a)*5+Math.cos(a)*u.side*3;out.z=u.z-Math.cos(a)*5-Math.sin(a)*u.side*3;if(brBad(out.x,out.z,.7)||!safe(out.x,out.z)){out.x=u.x+Math.cos(a)*u.side*4;out.z=u.z-Math.sin(a)*u.side*4}}
    else if(d>keep+.7){out.x=f.x;out.z=f.z}
    else{out.x=u.x+Math.cos(a)*u.side*3;out.z=u.z-Math.sin(a)*u.side*3;out.slow=.55;if(brBad(out.x,out.z,.6))u.side*=-1}
    return out}
  if(f){Object.assign(out,{x:u.lx,z:u.lz,go:true});if(Math.hypot(u.lx-u.x,u.lz-u.z)<1.6)u.foe=null;u.why='chase';return out}
  if(u.hitBy&&G.time-u.hitT<1.2){out.face=Math.atan2(u.hitBy.x-u.x,u.hitBy.z-u.z)} // shot from behind: turn round
  const loot=brBestLoot(u,u.gear.power+u.gear.armor<4?17:10);
  if(loot){u.why='loot';return Object.assign(out,{x:loot.x,z:loot.z,go:true})}
  if(u.heard&&G.time-u.heard.t<6&&!weak&&safe(u.heard.x,u.heard.z)){if(Math.hypot(u.heard.x-u.x,u.heard.z-u.z)<2)u.heard=null;else{u.why='noise';return Object.assign(out,{x:u.heard.x,z:u.heard.z,go:true})}}
  if(u.why==='tohide'){if(brBushAt(u.x,u.z)>=0&&Math.hypot(u.goal.x-u.x,u.goal.z-u.z)<.9){u.why='hide';u.hideT=u.hp<u.max*.7?rnd(5,9):rnd(2.5,6);return out}
    if(u.goalT>0)return Object.assign(out,{x:u.goal.x,z:u.goal.z,go:true})}
  if(!u.isMe&&!sqStroll(u)&&u.why!=='roam'&&(u.hp<u.max*.6||Math.random()<.4)){ // nothing to loot: get into a bush, heal, wait for someone
    const l=BR_BUSH.filter(q=>Math.hypot(q.x-s.nx,q.z-s.nz)<s.nr+(s.closing?-1:2)&&safe(q.x,q.z)&&Math.hypot(q.x-u.x,q.z-u.z)<24);
    if(l.length){const q=l[Math.floor(Math.random()*l.length)];u.goal={x:q.x+rnd(-.6,.6)*q.hw,z:q.z+rnd(-.6,.6)*q.hd};u.goalT=9;u.why='tohide';return Object.assign(out,{x:u.goal.x,z:u.goal.z,go:true})}}
  if(!u.goal||u.why!=='roam'||u.goalT<=0||Math.hypot(u.goal.x-u.x,u.goal.z-u.z)<1.6){
    u.why='roam';u.goalT=rnd(5,8);const few=brFoes(u);
    /* few fighters left: drift toward somebody so the match always ends in a fight */
    if(few.length&&(few.length<=3||Math.random()<.3)){const q=few[Math.floor(Math.random()*few.length)];u.goal=brSpot(q.x,q.z,7)}else u.goal=brSpot(s.nx,s.nz,Math.max(2,Math.min(26,s.nr*.95)));
    const st=sqStroll(u);if(st){u.goal=st;u.goalT=rnd(1.2,2.4)}}
  return Object.assign(out,{x:u.goal.x,z:u.goal.z,go:true})}
function brBestLoot(u,max,ok){let b=null,bd=max;const s=BR.storm;
  for(const o of BR.loot){if(ok&&!ok(o)||!brWants(u,o)||sqYours(u,o)||Math.hypot(o.x-s.x,o.z-s.z)>s.r-2)continue;const d=Math.hypot(o.x-u.x,o.z-u.z)-(o.tier-1)*3;if(d<bd){bd=d;b=o}}return b}

/* goal -> a direction that goes round walls */
function brSteer(u,x,z,dt){
  const by=brShort(u,x,z);if(by){x=by.x;z=by.z}
  const d=Math.hypot(x-u.x,z-u.z);if(d<.3)return null;
  u.pathT-=dt;u.sideStep=Math.max(0,(u.sideStep||0)-dt);
  if(Math.hypot(u.x-u.sx,u.z-u.sz)<.35)u.stuck+=dt;else{u.stuck=0;u.sx=u.x;u.sz=u.z}
  if(u.stuck>.8){u.stuck=0;u.path=null;u.pathT=0;u.sideStep=.35;u.sideA=rnd(0,Math.PI*2);if(u.why==='roam')u.goalT=0}
  if(u.sideStep>0)return u.sideA;
  if(brWalk(u.x,u.z,x,z,.6)){u.path=null;return Math.atan2(x-u.x,z-u.z)}
  if(!u.path||!u.path.length||u.pathT<=0&&Math.hypot(x-u.px,z-u.pz)>1.5){u.path=brPath(u.x,u.z,x,z)||[[x,z]];u.pathT=.5;u.px=x;u.pz=z}
  while(u.path.length>1&&(Math.hypot(u.path[0][0]-u.x,u.path[0][1]-u.z)<.7||brWalk(u.x,u.z,u.path[1][0],u.path[1][1],.6)))u.path.shift();
  return Math.atan2(u.path[0][0]-u.x,u.path[0][1]-u.z)}

/* out of a fight for four seconds: wounds close slowly, which is what the bushes are for */
function brRegen(u,dt){if(u.hp>=u.max||u.hp<=0||G.time-(u.hitT||0)<4||G.time<(u.openT||0)+3||BR.over)return;const n=u.max*.045*dt*(typeof vyHealMult==='function'?vyHealMult(u):1);if(u.isMe){P.hp=Math.min(P.max,P.hp+n);renderHp()}else u.hp=Math.min(u.max,u.hp+n)}
/* rivals hurt each other at BR_T.duel strength, so healing mid-fight between them shrinks the same way; against you both are full */
function brMend(b,k){if(b.hitBy&&b.hitBy.isBot&&G.time-b.hitT<6)k*=Math.min(1,BR_T.duel*1.8);if(typeof vyHealMult==='function')k*=vyHealMult(b);b.hp=Math.min(b.max,b.hp+Math.round(b.max*k));if(b.shown){popNum(b.x,3,b.z,'+'+Math.round(b.max*k),'heal');solPulse(b.x,b.z,SOL_HEAL.color)}}

/* ---- one rival, one frame ---- */
function brTickBot(b,dt,raw){
  if(b.net){duoBot(b,dt,raw);return} /* somebody else's phone moves this one */
  if(!tickStatuses(b,dt))return;if(b.act&&b.act.k==='ult'||b.inv>0)b.stun=b.frozen=b.root=0;const by=brPin(b,b);
  b.cd-=dt;b.skillCD-=dt;b.cdE-=dt;b.cdR-=dt;brTickPower(b,dt);b.rollCD-=dt;b.rally=Math.max(0,b.rally-dt);b.garden=Math.max(0,(b.garden||0)-dt);if(b.staticN>0){b.staticT-=dt;if(b.staticT<=0)b.staticN=0}b.hurtT=Math.max(0,b.hurtT-dt);b.stag=0;b.lift=0;
  b.flash.value=Math.max(0,b.flash.value-raw*5);if(b.tintT>0)b.tintT=Math.max(0,b.tintT-raw);brWhite(b,Math.min(.6,b.flash.value)); /* real time, so a hit stop holds the white */
  b.inv=Math.max(0,b.inv-dt);if(b.healT>0){b.healT-=dt;if((b.healN-=dt)<=0){b.healN=1;brMend(b,SOL_HEAL.tick)}}
  const held=!!by||!!b.pose||(b.frozen>0||b.stun>0)&&!(b.act&&b.act.k==='ult'),sp=BR_HERO[b.cls].speed*.92*BR_LOOT.boots.v[b.gear.boots]*(1+brHK(b,'spd'))*(b.rally>0?SOL_RALLY.haste:1)*(b.cls==='rook'&&b.staticN>0?1+b.staticN*RK_CFG.staticSpd:1)*(b.veil>0?SB_CFG.veilSpd:1)*(b.act&&b.act.k==='bulwark'?.62:1)*(b.chill>0?.65:1)*(!KAEL&&b.kSlow>G.time?.55:1)*brWade(b);let vx=0,vz=0,moving=false;
  if(held){b.act=null;if(by)b.rollT=0}
  else if(BR.hold>0||BR.over){b.look+=dt;b.face+=Math.sin(b.look*1.3)*.3*dt}
  else{
    const pl=brPlan(b,dt),f=pl.foe,d=f?Math.hypot(f.x-b.x,f.z-b.z)-(f.T?f.T.r-.6:0):99;
    if(b.rollT>0){b.rollT-=dt;vx=Math.sin(b.rollA)*13;vz=Math.cos(b.rollA)*13}
    else{
      const walk=k0=>{if(!pl.go||b.root>0)return;const a=brSteer(b,pl.x,pl.z,dt);if(a===null)return;const k=(pl.slow||1)*k0;vx=Math.sin(a)*sp*k;vz=Math.cos(a)*sp*k;moving=true;if(pl.face===null)pl.face=a+Math.sin((b.look+=dt)*1.7)*.22};
      if(b.act){brActTick(b,dt);const c=b.act;
        if(!c||ART[c.k]&&ART[c.k].stand||c.k==='ult'||c.k==='cleave'||c.k==='dive'||c.k==='breach'||c.k==='surf'||c.k==='kickshot'||c.k==='stoop'||c.k==='hook'||c.k==='toss'||c.k==='flit'||c.k==='charge'||c.k==='shadowstep');
        else if(c.k==='whirl'){if(f&&!(b.root>0)){const a=Math.atan2(f.x-b.x,f.z-b.z);vx=Math.sin(a)*sp*KL_CFG.whirlSpd;vz=Math.cos(a)*sp*KL_CFG.whirlSpd}}
        else if(c.k==='swing'&&c.n===2&&c.t>.03&&c.t<.17&&f&&d>1.1){vx=Math.sin(b.face)*10;vz=Math.cos(b.face)*10} /* the thrust steps in */
        else{walk(.85);if(f&&c.k!=='snipe')b.face=angLerp(b.face,Math.atan2(f.x-b.x,f.z-b.z),1-Math.exp(-12*dt))}}
      else{
      brMaybeDash(b,pl,f,d,dt);
      if(b.rollT<=0){
      if(BOT_AI[b.cls]){if(f&&b.react<=0&&BR.hold<=0)BOT_AI[b.cls](b,f,d,brClear(b.x,b.z,f.x,f.z,.3),f.isMe||f.isBot)}
      else if(f&&b.react<=0&&BR.hold<=0){ /* F when charged, then E and R whenever each is ready and in reach, basic attacks between */
        const w=b.cls==='bow',h=b.cls==='support',v=b.cls==='veya',rk=b.cls==='rook',ranged=w||v||rk,C=BR_CDS[b.cls],see=brClear(b.x,b.z,f.x,f.z,.3),hero=f.isMe||f.isBot;
        const E=b.skillCD<=0&&b.cdE<=0&&(h?hero&&d<9:d<(w?14:v?10.5:rk?9.5:KL_CFG.whirlAt)&&see),R=b.skillCD<=0&&b.cdR<=0&&see&&d<(w?12:v?11:rk?9:h?7:6);
        if(b.ult>=1&&hero&&(h?b.hp<b.max*.65:see&&d<(w?14:v?11:rk?6.5:9)&&(w||v||rk||brCanSeize(f))))brAct(b,'ult',f);
        else if(R&&(!w||hero)){b.cdR=C.R()+rnd(0,1.5);b.skillCD=1.1;brAct(b,w?'snare':h?'pull':v?'seed':rk?'railrush':'cleave',f)}
        else if(E){b.cdE=C.E()+rnd(0,1.5);b.skillCD=1.1;brAct(b,w?'snipe':h?'rally':v?'briar':rk?'tripwire':'whirl',f)}
        else if(b.cd<=0&&d<=brReach(b)&&(ranged||d<2.5)){b.cd=C.b/(b.rally>0?SOL_RALLY.haste:1);brAct(b,w?'shot':h?'sweep':v?'spit':rk?'zap':'swing',f)}}
      if(!b.act)walk(1);
      if(pl.face!==null)b.face=angLerp(b.face,pl.face,1-Math.exp(-(f?11:6.5)*dt))}}}}
  const k=1-Math.exp(-13*dt*royaleGrip(b));b.vx+=(vx-b.vx)*k;b.vz+=(vz-b.vz)*k;b.kx*=Math.exp(-9*dt);b.kz*=Math.exp(-9*dt);b.x+=(b.vx+b.kx)*dt;b.z+=(b.vz+b.kz)*dt;
  for(const o of BR.bots){if(o===b)continue;const dx=b.x-o.x,dz=b.z-o.z,d=Math.hypot(dx,dz);if(d<1.2&&d>1e-3){b.x+=dx/d*(1.2-d)*.5;b.z+=dz/d*(1.2-d)*.5}}
  brWallPush(b,b.T.r);if(by)brPin(b,b); /* not even the orrery's turning arm moves them */b.g.position.set(b.x,b.hopY||0,b.z);
  brRegen(b,dt);brShow(b,raw,moving)}
function brShow(b,raw,moving){
  const hid=P.alive&&!BR.over&&brHid(BR.me,b);b.g.visible=!hid;b.shown=!hid&&brNear(b.x,b.z);if(hid)return; /* shown = in view and close enough to hear */
  if(Math.hypot(b.x-P.x,b.z-P.z)<32&&inView(b.x,b.z,4)){brDraw(b,raw,moving);bwPose(b,b.ch.g,b.g.position.x,b.g.position.y,b.g.position.z);if(b.fuse){b.g.updateMatrixWorld(true);b.fuse.sync()}if(b.sable&&brSbGone(b)||KI[b.cls]?.gone&&KI[b.cls].gone(b.act))b.g.visible=false}else b.g.visible=false}
/* ---- damage between rivals (yours goes through hitEnemy) ---- */
function brDash(b,ang,cd){
  if(b.net||b.rollCD>0||b.rollT>0||b.act||b.root>0||b.stun>0||brHeldBy(b))return false;
  let a=ang;const ok=q=>!brBad(b.x+Math.sin(q)*2.6,b.z+Math.cos(q)*2.6,.6);
  if(!ok(a)){const s=b.side||1;a=ok(ang+s*.7)?ang+s*.7:ok(ang-s*.7)?ang-s*.7:ok(ang+Math.PI/2*s)?ang+Math.PI/2*s:ok(ang-Math.PI/2*s)?ang-Math.PI/2*s:ang}
  b.rollCD=cd??rnd(1.8,3.0);b.rollT=.32;b.p0=brRead(b);b.rollA=a;b.side=-b.side;
  if(MP.on)duoBotAct(b,'roll');if(b.shown)sfx(rollCue(b.cls));return true}
function brMaybeDash(b,pl,f,d,dt){
  b.dashChk=(b.dashChk||0)-dt;if(b.dashChk>0||b.net||b.rollCD>0||b.rollT>0||b.act||b.root>0||b.stun>0||brHeldBy(b))return;
  b.dashChk=.16;{const q=brDanger(b);if(q){brDash(b,Math.atan2(b.x-q.x,b.z-q.z));return}}
  for(const v of BRK.vorts)if(!brMate(v.b,b)&&Math.hypot(v.cx-b.x,v.cz-b.z)<v.r+.5){brDash(b,Math.atan2(b.x-v.cx,b.z-v.cz));return}
  for(const bl of BRK.blooms)if(!brMate(bl.b,b)&&Math.hypot(bl.x-b.x,bl.z-b.z)<bl.r+.4){brDash(b,Math.atan2(b.x-bl.x,b.z-bl.z));return}
  for(const cg of BRK.cages)if(!brMate(cg.b,b)&&Math.hypot(cg.b.x-b.x,cg.b.z-b.z)<RK_CFG.cageR+.6){brDash(b,Math.atan2(b.x-cg.b.x,b.z-cg.b.z));return}
  for(const q of BRK.fields)if(!brMate(q.b,b)&&Math.hypot(q.x-b.x,q.z-b.z)<BM_CFG.fieldR+.3){brDash(b,Math.atan2(b.x-q.x,b.z-q.z));return}
  for(const l of BRK.lanes)if(!brMate(l.b,b)&&brInLane(l.x,l.z,l.face,b)){brDash(b,l.face+b.side*Math.PI/2);return}
  for(const s of BR.shots)if(!brMate(s.b,b)){const dx=b.x-s.x,dz=b.z-s.z,dist=Math.hypot(dx,dz);if(dist<6.5){const dot=(dx*s.vx+dz*s.vz)/s.sp,perp=Math.abs(dx*s.vz-dz*s.vx)/s.sp;if(dot>0&&dot<6&&perp<1.4&&Math.random()<.7){brDash(b,Math.atan2(s.vx,s.vz)+b.side*Math.PI/2);return}}}
  if(f&&b.react<=0){
    const atk=f.isMe?(P.atkT>=0||P.mv||P.dashT>0||P.whirlT>0||P.quakeT>0||P.xT>0||P.stormT>0||P.novaT>0||SOL.action||kitBusy()):f.isBot&&f.act&&(f.act.k==='cleave'||f.act.k==='snipe'||f.act.k==='ult'||f.act.k==='whirl'||f.act.k==='pull'||f.act.k==='swing'||f.act.k==='sweep'||f.act.k==='maul'||f.act.k==='charge');
    const fa=f.isMe?P.face:f.face,far=(f.isMe?P.weapon==='bow':f.cls==='bow')?13:5.2;
    if(atk&&d<far&&angDiff(fa,Math.atan2(b.x-f.x,b.z-f.z))<.9&&Math.random()<.65){brDash(b,Math.atan2(f.x-b.x,f.z-b.z)+b.side*Math.PI/2);return}}
  if(pl.go){
    if(b.why==='zone'&&Math.hypot(b.x-BR.storm.x,b.z-BR.storm.z)>BR.storm.r-2.5){brDash(b,Math.atan2(pl.x-b.x,pl.z-b.z));return}
    if(f&&G.time-b.foeT<.45&&b.react<=0){
      if(b.hp<b.max*.34&&Math.random()<.5){brDash(b,Math.atan2(pl.x-b.x,pl.z-b.z));return}
      if(b.cls==='bow'&&d<4.2&&Math.random()<.65){brDash(b,Math.atan2(b.x-f.x,b.z-f.z));return}
      if(b.cls!=='bow'&&b.why==='fight'&&d>brReach(b)+1.6&&d<9.5&&Math.random()<.45){brDash(b,Math.atan2(f.x-b.x,f.z-b.z));return}}}}
function brDodge(b,from){if(Math.random()<.5*(2-brSharp()))brDash(b,Math.atan2(from.x-b.x,from.z-b.z)+b.side*Math.PI/2)}
function brHurt(e,dmg,src){
  if(e.state==='dead')return;if(e.net){duoHurt(e,dmg,src);return}let n=e.isBot&&src&&src.isBot?Math.max(1,Math.round(dmg*(SQ.on&&(e.ally||src.ally)?Math.max(SQ_CFG.duel,BR_T.duel):BR_T.duel))):dmg;if(e.isBot&&!(e.rollT>0))n=brTough(e,n);
  if(e.isBot){if(e.rollT>0||brBlocked(e,!src))return;const g=Math.min(e.guard,n);e.guard-=g;n=Math.max(0,Math.round(n-g));if(g)brShieldHit(e,e.guard);e.hitBy=src;e.hitT=G.time;brOpen(e,.8);brDodge(e,src||e);brThorns(e,src,n+g)}else if(e.isGuardian||e.isPest)e.angry=e.lastBy=src;
  e.hp-=n;e.flash.value=1;e.hurtT=.12;e.by=src;
  if(brNear(e.x,e.z,.3))popNum(e.x,e.isBot?2.9:e.T.size*1.3+.7,e.z,n||'shield',n?'':'dot',n?null:'#6fd8ff');
  if(e.hp<=0)brFell(e,src)}
function brFell(e,src){ // killed by a rival or the zone: only plays the shatter if you can see it
  if(e.net&&!e.netDead)return;e.by=src;if(brNear(e.x,e.z)){killEnemy(e,true);return}
  e.state='dead';scene.remove(e.g);enemies=enemies.filter(o=>o!==e);for(const k of['tele','slamRing','line'])if(e[k]){scene.remove(k==='tele'?e.tele.g:e[k]);e[k]=null}royaleOnKill(e,true)}
