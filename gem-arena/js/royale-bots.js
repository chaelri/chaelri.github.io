'use strict';
/* ================= royale: rivals =================
   Every fighter (rivals, and your own hero on auto) runs the same brain: brSense() looks and listens, brPlan() picks a goal and a move.
   Rivals wear the real hero outfits and play the real swing poses; every heavy hit draws its area on the floor first, so it can be dodged. */
const BR_HERO={
  sword:{name:'kael',role:'close range',hp:150,see:13,reach:2.6,speed:7.2,keep:1.7,el:'fire',ink:'#A3245C',lit:'#ff8fc0',gem:['#ffd6e7','#f9a8d4','#f472b6','#db2777','#9d174d']},
  bow:{name:'wren',role:'long range',hp:115,see:16,reach:14,speed:7,keep:9,el:'nature',ink:'#0B6072',lit:'#7fe6f5',gem:['#e6fbff','#a5ecf7','#4fd6ea','#0b8fa8','#075870']},
  support:{name:'sol',role:'heals and pulls',hp:135,see:14,reach:2.7,speed:7.1,keep:1.9,el:'gem',ink:'#5B3AA8',lit:'#cdbbff',gem:['#ede6ff','#c4b5fd','#a78bfa','#7c5cd6','#4a3386']},
};
const BR_KEYS=['sword','bow','support'];

/* ---- body ---- */
function brCopy(o,swap){ // light copy of a weapon: shares geometry, skips the outline shells (they are rebuilt in the rival colour)
  const c=o.isMesh?new THREE.Mesh(o.geometry,swap&&swap.get(o.material)||o.material):o.isLine?new THREE.Line(o.geometry,o.material):new THREE.Group();
  c.position.copy(o.position);c.quaternion.copy(o.quaternion);c.scale.copy(o.scale);c.castShadow=o.castShadow;
  for(const k of o.children)if(k!==o.userData.hull&&k!==bowGlow&&k!==nock)c.add(brCopy(k,swap));
  return c}
let brBlade=null;
function brBody(cls){
  const ch=buildGemChibi({palette:skinOf(cls),joints:true}),pt=ch.parts,out={ch,warden:null,sword:null,nock:null};
  if(cls==='sword'){dressKnight(ch);brBlade=brBlade||gemMat(EL.fire.blade[0],EL.fire.blade[1],1.5);const s=out.sword=brCopy(sword,new Map([[bladeM,brBlade]]));out.tip=s.children[0];pt.elbows[1].add(s)}
  else if(cls==='bow'){dressScout(ch);const b=brCopy(bow);out.nock=new THREE.Mesh(nock.geometry,ARROW_M.nature);out.nock.visible=false;b.add(out.nock);pt.elbows[0].add(b)}
  else{out.warden=buildDuskWarden(ch);out.warden.show(true)}
  const ms=[];ch.g.traverse(o=>{if(o.isMesh&&o.material.isShaderMaterial)ms.push(o)});ms.forEach(o=>addHull(o,.1,OL_RED));
  return out}
function brPose(b,p){
  const h=b.ch.parts,s=b.sword;if(s){s.rotation.set(p.wx,0,p.wz)}
  h.arms[1].rotation.set(p.ax,0,p.az);h.elbows[1].rotation.set(p.ex,0,0);h.arms[0].rotation.set(p.bx,0,p.bz);h.elbows[0].rotation.set(p.fx,0,0);
  h.spine.rotation.set(p.sx,p.sy,p.sz);h.hips.rotation.set(0,p.hy,0);h.hips.position.y=HIPY-p.hd;
  h.legs[0].rotation.set(p.l0,-p.hy*.8,-p.w);h.legs[1].rotation.set(p.l1,-p.hy*.8,p.w);h.knees[0].rotation.x=p.k0;h.knees[1].rotation.x=p.k1;
  h.neck.rotation.set(-p.sx*.5,-(p.sy+p.hy)*.6,0);h.air.position.y=p.y;b.spinY=p.ry}
function brTag(text,color){
  const cv=document.createElement('canvas');cv.width=256;cv.height=64;const c=cv.getContext('2d');
  c.font="600 40px Fredoka,sans-serif";c.textAlign='center';c.textBaseline='middle';c.fillStyle=color;c.shadowColor='rgba(30,20,12,.95)';c.shadowBlur=10;c.shadowOffsetY=2;c.fillText(text,128,34);c.fillText(text,128,34);
  const t=new THREE.CanvasTexture(cv);t.generateMipmaps=false;t.minFilter=THREE.LinearFilter;return t}
const brPlaneG=new THREE.PlaneGeometry(1,1),brFlat=(color,z,order)=>{const m=new THREE.Mesh(brPlaneG,new THREE.MeshBasicMaterial({color,depthTest:false,transparent:true,depthWrite:false,toneMapped:false}));m.position.z=z;m.renderOrder=order;return m};
function brSpawnBot(cls,n,x,z){
  const cfg=BR_HERO[cls],g=new THREE.Group(),body=brBody(cls),bar=new THREE.Group(),tex=brTag(cfg.name+' '+n,cfg.lit);
  g.position.set(x,0,z);g.add(body.ch.g);
  const back=brFlat(0x1c1315,0,8),fill=brFlat(0xf0506b,.002,9),shield=brFlat(0x6fd8ff,.003,10),tag=new THREE.Mesh(brPlaneG,new THREE.MeshBasicMaterial({map:tex,transparent:true,depthTest:false,depthWrite:false,toneMapped:false}));
  back.scale.set(1.84,.32,1);fill.scale.set(1.68,.16,1);shield.scale.set(.01,.16,1);tag.scale.set(2.1,.525,1);tag.position.y=.4;tag.renderOrder=10;bar.add(back,fill,shield,tag);bar.position.y=2.95;g.add(bar);
  const ice=new THREE.Mesh(tGeo.golem,new THREE.MeshBasicMaterial({color:0xcfefff,transparent:true,opacity:0,depthWrite:false}));ice.scale.set(1.5,2.2,1.5);ice.visible=false;g.add(ice);
  const rootM=new THREE.Mesh(ringG,new THREE.MeshBasicMaterial({color:0x5fe08f,transparent:true,opacity:0,depthWrite:false}));rootM.rotation.x=-Math.PI/2;rootM.position.y=.06;rootM.scale.setScalar(1.1);rootM.visible=false;g.add(rootM);
  scene.add(g);
  const face=Math.atan2(-x,-z),b=Object.assign(body,{isBot:true,cls,name:cfg.name+' '+n,cfg,g,body:body.ch.g,bar,fill,shield,tex,ice,rootM,flash:{value:0},type:'bouncer',el:cfg.el,T:{r:.62,size:1.25},
    x,z,vx:0,vz:0,kx:0,kz:0,face,hp:cfg.hp,max:cfg.hp,guard:0,gear:{armor:0,power:0,visor:0,boots:0},ult:0,state:'chase',t:0,
    burn:0,burnTick:0,chill:0,chillN:0,frozen:0,stun:0,root:0,natN:0,stag:0,lift:0,shakeT:0,pop:0,ghostWait:0,
    act:null,cd:0,skillCD:rnd(1,2),cdE:rnd(1,3),cdR:rnd(3,6),rollCD:rnd(1,3),rollT:0,rally:0,swings:0,hurtT:0,spinY:0,shown:false},brMind());
  enemies.push(b);BR.bots.push(b);return b}
const brMind=()=>({foe:null,foeT:0,lx:0,lz:0,react:0,think:rnd(0,.2),goal:null,goalT:0,path:null,pathT:0,px:0,pz:0,side:Math.random()<.5?1:-1,sideT:0,heard:null,stuck:0,sx:0,sz:0,look:rnd(0,6)});

/* balance, tuned on simulated matches: me = your basic hits, skills and ultimate on rivals, cap = the biggest single hit of each, duel = rivals on each other, in = rivals on you, calm = seconds of looting before rivals hunt */
const BR_T={me:{sword:[.25,.6,.13],bow:[.18,.22,.45],support:[.58,1,.7]},cap:[26,60,90],duel:.24,in:1.15,calm:28};

/* ---- telegraphs: the danger area on the floor, same red as the other monsters' warnings ---- */
const brTeleG=new Map(),brTeleGeo=arc=>{const k=arc.toFixed(2);if(!brTeleG.has(k)){const g=new THREE.CircleGeometry(1,40,-arc,arc*2);g.rotateX(-Math.PI/2);g.rotateY(-Math.PI/2);brTeleG.set(k,g)}return brTeleG.get(k)};
function brTele(x,z,face,arc,r,life,color=0xff304d){
  const mk=o=>{const m=new THREE.Mesh(brTeleGeo(arc),new THREE.MeshBasicMaterial({color,transparent:true,opacity:o,depthWrite:false,side:THREE.DoubleSide,toneMapped:false}));m.rotation.y=face+Math.PI;m.position.set(x,.09,z);m.renderOrder=4;scene.add(m);return m};
  const base=mk(.22),grow=mk(.38);base.scale.setScalar(r);BR.teles.push({base,grow,r,t:0,life,x,z})}
function brTickTeles(dt){
  for(const q of BR.teles){q.t+=dt;const k=clamp(q.t/q.life);q.grow.scale.setScalar(Math.max(.01,q.r*k));q.base.visible=q.grow.visible=brNear(q.x,q.z,q.r);
    if(q.t>=q.life){scene.remove(q.base,q.grow);q.base.material.dispose();q.grow.material.dispose();q.dead=1}}
  BR.teles=BR.teles.filter(q=>!q.dead)}

/* ---- senses ---- */
/* the bush rule, the same for everybody: inside a bush you cannot be seen, unless the other hero is right next to you or you just attacked or got hit */
const brSpotR=u=>BR_LOOT.visor.v[u.gear?u.gear.visor:0],brOpen=(u,t)=>{u.openT=Math.max(u.openT||0,G.time+t)};
const brHid=(v,u)=>!!u.cls&&G.time>=(u.openT||0)&&brBushAt(u.x,u.z)>=0&&Math.hypot(u.x-v.x,u.z-v.z)>brSpotR(v);
const brSees=(u,f)=>Math.hypot(f.x-u.x,f.z-u.z)<BR_HERO[u.cls].see&&!brHid(u,f)&&brClear(u.x,u.z,f.x,f.z);
const brUp=e=>e&&(e.isMe?P.alive:e.state!=='dead'&&e.hp>0);
const brReach=u=>BR_HERO[u.cls].reach;
function brFoes(u){const l=BR.bots.filter(b=>b!==u&&b.state!=='dead');if(!u.isMe&&P.alive&&!BR.over)l.push(BR.me);return l}
function brSense(u){
  let best=null,score=1e9;
  const calm=G.time<BR_T.calm&&!u.isMe; /* the opening is for looting: only fight someone who is right there or who hit you */
  for(const f of brFoes(u)){if(calm&&f!==u.hitBy&&f!==u.foe&&Math.hypot(f.x-u.x,f.z-u.z)>5.5||!brSees(u,f))continue;const s=Math.hypot(f.x-u.x,f.z-u.z)-(f===u.foe?3:0)-(f===u.hitBy?2.5:0)+f.hp/f.max*3;if(s<score){score=s;best=f}}
  for(const e of enemies){if(!e.isGuardian||e.state==='dead'||!brSees(u,e))continue;const s=Math.hypot(e.x-u.x,e.z-u.z)+(u.hp>u.max*.65?7:20);if(s<score&&s<18){score=s;best=e}}
  if(best){if(best!==u.foe)u.react=u.isMe?.05:rnd(.28,.55);u.foe=best;u.foeT=G.time;u.lx=best.x;u.lz=best.z}
  else if(u.foe&&(!brUp(u.foe)||G.time-u.foeT>3.2))u.foe=null}
/* a fight makes noise: rivals nearby may come looking */
function brNoise(src,x,z,r){for(const b of BR.bots)if(b!==src&&!b.foe&&Math.hypot(b.x-x,b.z-z)<r&&(BR.bots.length<4||b.gear.power+b.gear.armor>1&&b.hp>b.max*.7)&&Math.random()<.14)b.heard={x:x+rnd(-2,2),z:z+rnd(-2,2),t:G.time}}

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
  if(u.why==='hide'&&u.hideT>0&&!u.isMe){ // lying in wait: let them walk up to the bush
    if(!(u.hitBy&&G.time-u.hitT<.6)&&(!f||!seen||d>(u.cls==='bow'?8:4.5))&&brBushAt(u.x,u.z)>=0){u.hideT-=dt;if(f&&seen)out.face=Math.atan2(f.x-u.x,f.z-u.z);return out}
    u.hideT=0}
  if(f&&seen){
    const a=Math.atan2(f.x-u.x,f.z-u.z),keep=BR_HERO[u.cls].keep+(f.T?f.T.r-.6:0);out.foe=f;out.face=a;out.go=true;u.why='fight';
    u.sideT-=dt;if(u.sideT<=0){u.sideT=rnd(.7,1.7);u.side=Math.random()<.5?1:-1}
    const med=weak&&f.hp>f.max*.25?brBestLoot(u,16,o=>o.kind==='medkit'||o.kind==='armor'):null;
    if(med){out.x=med.x;out.z=med.z;if(d>5)out.face=null}
    else if(weak&&u.cls==='bow'||d<keep-1.6&&u.cls==='bow'){out.x=u.x-Math.sin(a)*5+Math.cos(a)*u.side*3;out.z=u.z-Math.cos(a)*5-Math.sin(a)*u.side*3;if(brInWall(out.x,out.z,.7)||!safe(out.x,out.z)){out.x=u.x+Math.cos(a)*u.side*4;out.z=u.z-Math.sin(a)*u.side*4}}
    else if(d>keep+.7){out.x=f.x;out.z=f.z}
    else{out.x=u.x+Math.cos(a)*u.side*3;out.z=u.z-Math.sin(a)*u.side*3;out.slow=.55;if(brInWall(out.x,out.z,.6))u.side*=-1}
    return out}
  if(f){Object.assign(out,{x:u.lx,z:u.lz,go:true});if(Math.hypot(u.lx-u.x,u.lz-u.z)<1.6)u.foe=null;u.why='chase';return out}
  if(u.hitBy&&G.time-u.hitT<1.2){out.face=Math.atan2(u.hitBy.x-u.x,u.hitBy.z-u.z)} // shot from behind: turn round
  const loot=brBestLoot(u,u.gear.power+u.gear.armor<4?17:10);
  if(loot){u.why='loot';return Object.assign(out,{x:loot.x,z:loot.z,go:true})}
  if(u.heard&&G.time-u.heard.t<6&&!weak&&safe(u.heard.x,u.heard.z)){if(Math.hypot(u.heard.x-u.x,u.heard.z-u.z)<2)u.heard=null;else{u.why='noise';return Object.assign(out,{x:u.heard.x,z:u.heard.z,go:true})}}
  if(u.why==='tohide'){if(brBushAt(u.x,u.z)>=0&&Math.hypot(u.goal.x-u.x,u.goal.z-u.z)<.9){u.why='hide';u.hideT=u.hp<u.max*.7?rnd(5,9):rnd(2.5,6);return out}
    if(u.goalT>0)return Object.assign(out,{x:u.goal.x,z:u.goal.z,go:true})}
  if(!u.isMe&&u.why!=='roam'&&(u.hp<u.max*.6||Math.random()<.4)){ // nothing to loot: get into a bush, heal, wait for someone
    const l=BR_BUSH.filter(q=>Math.hypot(q.x-s.nx,q.z-s.nz)<s.nr+(s.closing?-1:2)&&safe(q.x,q.z)&&Math.hypot(q.x-u.x,q.z-u.z)<24);
    if(l.length){const q=l[Math.floor(Math.random()*l.length)];u.goal={x:q.x+rnd(-.6,.6)*q.hw,z:q.z+rnd(-.6,.6)*q.hd};u.goalT=9;u.why='tohide';return Object.assign(out,{x:u.goal.x,z:u.goal.z,go:true})}}
  if(!u.goal||u.why!=='roam'||u.goalT<=0||Math.hypot(u.goal.x-u.x,u.goal.z-u.z)<1.6){
    u.why='roam';u.goalT=rnd(5,8);const few=brFoes(u);
    /* few fighters left: drift toward somebody so the match always ends in a fight */
    if(few.length&&(few.length<=3||Math.random()<.3)){const q=few[Math.floor(Math.random()*few.length)];u.goal=brSpot(q.x,q.z,7)}else u.goal=brSpot(s.nx,s.nz,Math.max(2,Math.min(26,s.nr*.95)))}
  return Object.assign(out,{x:u.goal.x,z:u.goal.z,go:true})}
function brBestLoot(u,max,ok){let b=null,bd=max;const s=BR.storm;
  for(const o of BR.loot){if(ok&&!ok(o)||!brWants(u,o)||Math.hypot(o.x-s.x,o.z-s.z)>s.r-2)continue;const d=Math.hypot(o.x-u.x,o.z-u.z)-(o.tier-1)*3;if(d<bd){bd=d;b=o}}return b}

/* goal -> a direction that goes round walls */
function brSteer(u,x,z,dt){
  const d=Math.hypot(x-u.x,z-u.z);if(d<.3)return null;
  u.pathT-=dt;u.sideStep=Math.max(0,(u.sideStep||0)-dt);
  if(Math.hypot(u.x-u.sx,u.z-u.sz)<.35)u.stuck+=dt;else{u.stuck=0;u.sx=u.x;u.sz=u.z}
  if(u.stuck>.8){u.stuck=0;u.path=null;u.pathT=0;u.sideStep=.35;u.sideA=rnd(0,Math.PI*2);if(u.why==='roam')u.goalT=0}
  if(u.sideStep>0)return u.sideA;
  if(brClear(u.x,u.z,x,z,.6)){u.path=null;return Math.atan2(x-u.x,z-u.z)}
  if(!u.path||!u.path.length||u.pathT<=0&&Math.hypot(x-u.px,z-u.pz)>1.5){u.path=brPath(u.x,u.z,x,z)||[[x,z]];u.pathT=.5;u.px=x;u.pz=z}
  while(u.path.length>1&&(Math.hypot(u.path[0][0]-u.x,u.path[0][1]-u.z)<.7||brClear(u.x,u.z,u.path[1][0],u.path[1][1],.6)))u.path.shift();
  return Math.atan2(u.path[0][0]-u.x,u.path[0][1]-u.z)}

/* ---- rival attacks: [seconds, when it lands] ---- */
const BR_ACT={swing:[.46,.18],whirl:[1.2,.12],cleave:[.78,.5],shot:[.62,.36],snipe:[.95,.62],snare:[.8,.6],sweep:[.52,.24],pull:[.95,.5],rally:[.7,.4],ult:[1.15,.8]};
const BR_SKILL={whirl:'whirl',cleave:'cleave',snipe:'piercing shot',snare:'snare',rally:'rally flag',pull:'vortex',ultsword:'gem nova',ultbow:'arrow storm',ultsupport:'healing standard'};
const brDmg=(b,n)=>Math.round(n*BR_LOOT.power.v[b.gear.power]*(b.rally>0?1.2:1)); /* shared by every rival attack */
function brAct(b,k,f){
  const face=Math.atan2(f.x-b.x,f.z-b.z),[len,at]=BR_ACT[k];brOpen(b,len+.5);if(b.shown&&k!=='swing'&&k!=='sweep'&&k!=='shot')popNum(b.x,3.4,b.z,BR_SKILL[k==='ult'?'ult'+b.cls:k],'dot',b.cfg.lit);b.act={k,t:0,len,at,f,face,hit:false,tx:f.x,tz:f.z,tick:0};b.face=face;
  if(k==='cleave')brTele(b.x+Math.sin(face)*.3,b.z+Math.cos(face)*.3,face,.62,4.6,at);
  else if(k==='snipe'){brTele(b.x,b.z,face,.05,brReach(b)+2,at,0x5fe08f)}
  else if(k==='snare'){b.act.tx+=(f.vx||0)*.3;b.act.tz+=(f.vz||0)*.3;brTele(b.act.tx,b.act.tz,0,Math.PI,1.7,at,0x5fe08f)}
  else if(k==='pull'){b.act.tx=b.x+Math.sin(face)*2.2;b.act.tz=b.z+Math.cos(face)*2.2;brTele(b.act.tx,b.act.tz,0,Math.PI,4.8,at,0xb48cff)}
  else if(k==='ult'){b.ult=0;const far=b.cls==='bow';b.act.tx=far?f.x:b.x;b.act.tz=far?f.z:b.z;b.act.r=far?3.8:5;if(b.cls!=='support')brTele(b.act.tx,b.act.tz,0,Math.PI,b.act.r,at);if(b.shown)sfx('sigRed')}
  if(b.shown&&(k==='swing'||k==='sweep'||k==='whirl'||k==='cleave'))sfx('swing')}
/* everyone in an area takes the hit (walls stop it) */
function brArea(b,x,z,r,dmg,{face=null,arc=0,el=b.el,then}={}){
  for(const f of [...brFoes(b),...enemies.filter(e=>e.isGuardian&&e.state!=='dead')]){const dx=f.x-x,dz=f.z-z,d=Math.hypot(dx,dz);
    if(d>r+(f.isMe?.35:f.T.r*.6)||face!==null&&d>.9&&angDiff(face,Math.atan2(dx,dz))>arc||!brClear(x,z,f.x,f.z))continue;brStrike(b,f,dmg,x,z,el);if(then&&brUp(f))then(f)}}
function brStrike(b,f,dmg,x,z,el){b.ult=Math.min(1,b.ult+dmg/220);if(f.isMe)brHurtMe(Math.round(dmg*BR_T.in),b,x,z,el);else brHurt(f,dmg,b)}
function brActTick(b,dt){
  const a=b.act;a.t+=dt;const p=a.t/a.len,sn=Math.sin(b.face),cs=Math.cos(b.face);
  if(a.k==='whirl'){a.tick-=dt;if(a.t>a.at&&a.tick<=0&&a.t<1.1){a.tick=.24;brArea(b,b.x,b.z,2.7,brDmg(b,7));if(b.shown){ringFx(b.x,b.z,EL.fire.hex,1.2,2.9,.22,.55);if(Math.random()<.5)sfx('swing')}}}
  else if(!a.hit&&a.t>=a.at){a.hit=true;
    if(a.k==='swing'){brArea(b,b.x,b.z,2.7,brDmg(b,17),{face:b.face,arc:1.1});brSlash(b,b.swings%2?-1:1,EL.fire.hex);b.swings++}
    else if(a.k==='sweep'){brArea(b,b.x,b.z,2.8,brDmg(b,13),{face:b.face,arc:1.25});brSlash(b,b.swings%2?-1:1,0x9a78dd);if(++b.swings%3===0)brMend(b,.05)}
    else if(a.k==='cleave'){brArea(b,b.x,b.z,4.8,brDmg(b,30),{face:a.face,arc:.68});if(b.shown){for(let i=1;i<4;i++)ringFx(b.x+sn*i*1.3,b.z+cs*i*1.3,EL.fire.hex,.3,1.5,.3,.8);sfx('slam');shake=Math.max(shake,.12)}}
    else if(a.k==='shot')brShoot(b,a.f);
    else if(a.k==='snipe')brShoot(b,a.f,a.face);
    else if(a.k==='snare'){brArea(b,a.tx,a.tz,1.7,brDmg(b,14),{el:'nature',then:f=>{if(f.isMe){BR.rootT=1.1;popNum(P.x,2.9,P.z,'rooted','dot','#5fe08f')}else f.root=1.2}});if(brNear(a.tx,a.tz,1.7)){ringFx(a.tx,a.tz,0x5fe08f,.3,1.9,.45,.9);sfx('root')}}
    else if(a.k==='pull'){brArea(b,a.tx,a.tz,4.8,brDmg(b,16),{el:'gem',then:f=>{const o=f.isMe?P:f,dx=a.tx-f.x,dz=a.tz-f.z;o.kx+=dx*3.2;o.kz+=dz*3.2}});if(b.shown){ringFx(a.tx,a.tz,0xd8b4fe,4.8,.4,.45,.9);sfx('slam')}}
    else if(a.k==='rally'){b.rally=6;if(b.hp<b.max*.6)brMend(b,.22);if(b.shown){solPulse(b.x,b.z,SOL_RALLY.color);ringFx(b.x,b.z,SOL_RALLY.color,.4,3,.5,.8);sfx('levelUp')}}
    else if(a.k==='ult'){
      if(b.cls==='support'){brMend(b,.45);b.guard=Math.max(b.guard,40);if(b.shown){ringFx(b.x,b.z,SOL_HEAL.color,.4,4,.6,.9);sfx('heal')}}
      else{brArea(b,a.tx,a.tz,a.r,brDmg(b,40));if(brNear(a.tx,a.tz,a.r)){ringFx(a.tx,a.tz,0xf5c76b,.5,a.r,.5,.9);ringFx(a.tx,a.tz,0xffffff,.3,a.r*.7,.35,.8);sfx('nova');shake=Math.max(shake,.3)}}}
    brNoise(b,b.x,b.z,16)}
  if(a.t>=a.len)b.act=null}
/* out of a fight for four seconds: wounds close slowly, which is what the bushes are for */
function brRegen(u,dt){if(u.hp>=u.max||u.hp<=0||G.time-(u.hitT||0)<4||G.time<(u.openT||0)+3||BR.over)return;const n=u.max*.045*dt;if(u.isMe){P.hp=Math.min(P.max,P.hp+n);renderHp()}else u.hp=Math.min(u.max,u.hp+n)}
function brMend(b,k){b.hp=Math.min(b.max,b.hp+Math.round(b.max*k));if(b.shown){popNum(b.x,3,b.z,'+'+Math.round(b.max*k),'heal');solPulse(b.x,b.z,SOL_HEAL.color)}}
function brSlash(b,dir,color){if(!b.shown)return;const m=new THREE.Mesh(brTeleGeo(1.05),new THREE.MeshBasicMaterial({color,transparent:true,opacity:.55,blending:THREE.AdditiveBlending,depthWrite:false,side:THREE.DoubleSide}));
  m.position.set(b.x,1,b.z);m.rotation.set(0,b.face+Math.PI,dir*.18);m.scale.setScalar(2.5);scene.add(m);fx.push({m,mat:m.material,t:0,life:.2,kind:'fade',s0:2.1,s1:2.9,o:.55})}

/* arrows */
function brShoot(b,f,lock){ // lock = the piercing shot: aimed where the warning line was, goes through everyone
  const d=Math.hypot(f.x-b.x,f.z-b.z),lead=d/24*.7,aim=lock??Math.atan2(f.x+(f.vx||0)*lead-b.x,f.z+(f.vz||0)*lead-b.z)+rnd(-.05,.05),m=new THREE.Mesh(arrowG,ARROW_M.nature);
  b.face=aim;m.rotation.y=aim;m.scale.setScalar(lock!==undefined?2:1.15);scene.add(m);BR.shots.push({b,m,x:b.x+Math.sin(aim)*.9,z:b.z+Math.cos(aim)*.9,vx:Math.sin(aim)*24,vz:Math.cos(aim)*24,left:brReach(b)+2,dmg:brDmg(b,lock!==undefined?32:17),hit:lock!==undefined?new Set():null});if(b.shown)sfx('bow')}
function brTickShots(dt){
  for(const s of BR.shots){const ox=s.x,oz=s.z,step=24*dt;s.x+=s.vx*dt;s.z+=s.vz*dt;s.left-=step;s.m.position.set(s.x,1.05,s.z);s.m.visible=brNear(s.x,s.z,.3);
    let gone=s.left<=0;const k=brHit(ox,oz,s.x,s.z);if(k<1||brInWall(s.x,s.z,0)){gone=true;if(s.m.visible)ringFx(s.x,s.z,EL.nature.hex,.15,.8,.2,.7)}
    else for(const f of [...brFoes(s.b),...enemies.filter(e=>e.isGuardian&&e.state!=='dead')]){const u=clamp(((f.x-ox)*s.vx+(f.z-oz)*s.vz)*dt/(step*step)),cx=ox+(s.x-ox)*u,cz=oz+(s.z-oz)*u;
      if(s.hit&&s.hit.has(f)||Math.hypot(f.x-cx,f.z-cz)>(f.isMe?.62:f.T.r+.12)||f.isMe&&P.roll>0||f.rollT>0)continue;brStrike(s.b,f,s.dmg,ox,oz,'nature');if(s.hit)s.hit.add(f);else gone=true;if(s.m.visible){ringFx(s.x,s.z,EL.nature.hex,.2,1,.22,.8);sfx('arrowHit')}if(!s.hit)break}
    if(gone){scene.remove(s.m);s.dead=1}else if(s.m.visible&&Math.random()<.6)trail(s.x,1.05,s.z,'nature')}
  BR.shots=BR.shots.filter(s=>!s.dead)}

/* ---- one rival, one frame ---- */
function brTickBot(b,dt,raw){
  if(!tickStatuses(b,dt))return;
  b.cd-=dt;b.skillCD-=dt;b.cdE-=dt;b.cdR-=dt;if(BR.hold<=0)b.ult=Math.min(1,b.ult+dt/34);b.rollCD-=dt;b.rally=Math.max(0,b.rally-dt);b.hurtT=Math.max(0,b.hurtT-dt);b.stag=0;b.lift=0;
  b.flash.value=Math.max(0,b.flash.value-dt*6);for(const[m]of b.ch.mats)if(m.uniforms.uFlash)m.uniforms.uFlash.value=b.flash.value*.8;
  const held=b.frozen>0||b.stun>0,sp=BR_HERO[b.cls].speed*.92*BR_LOOT.boots.v[b.gear.boots]*(b.rally>0?1.18:1)*(b.chill>0?.65:1);let vx=0,vz=0,moving=false;
  if(held){b.act=null}
  else if(BR.hold>0||BR.over){b.look+=dt;b.face+=Math.sin(b.look*1.3)*.3*dt}
  else{
    const pl=brPlan(b,dt),f=pl.foe,d=f?Math.hypot(f.x-b.x,f.z-b.z)-(f.T?f.T.r-.6:0):99;
    if(b.rollT>0){b.rollT-=dt;vx=Math.sin(b.rollA)*13;vz=Math.cos(b.rollA)*13}
    else if(b.act){brActTick(b,dt);if(b.act&&b.act.k==='whirl'&&f){const a=Math.atan2(f.x-b.x,f.z-b.z);vx=Math.sin(a)*sp*.7;vz=Math.cos(a)*sp*.7}else if(b.act&&b.act.k==='shot'&&f)b.face=angLerp(b.face,Math.atan2(f.x-b.x,f.z-b.z),1-Math.exp(-12*dt))}
    else{
      if(f&&b.react<=0&&BR.hold<=0){ /* F when charged, then E and R whenever each is ready and in reach, basic attacks between */
        const w=b.cls==='bow',h=b.cls==='support',E=b.skillCD<=0&&b.cdE<=0&&d<(w?13:h?9:3.2),R=b.skillCD<=0&&b.cdR<=0&&d<(w?11:h?6.5:4.6);
        if(b.ult>=1&&d<(w?12:h?7:4.5)&&(!h||b.hp<b.max*.75)){brAct(b,'ult',f)}
        else if(E){b.cdE=rnd(7,9);b.skillCD=1.4;brAct(b,w?'snipe':h?'rally':'whirl',f)}
        else if(R){b.cdR=rnd(9,11);b.skillCD=1.4;brAct(b,w?'snare':h?'pull':'cleave',f)}
        else if(b.cd<=0&&d<=brReach(b)&&(w||d<2.5)){b.cd=w?1.05:.72;brAct(b,w?'shot':h?'sweep':'swing',f)}}
      if(pl.go&&!(b.root>0)&&!(b.act&&b.act.k!=='shot')){const a=brSteer(b,pl.x,pl.z,dt);if(a!==null){const k=pl.slow||1;vx=Math.sin(a)*sp*k;vz=Math.cos(a)*sp*k;moving=true;if(pl.face===null)pl.face=a+Math.sin((b.look+=dt)*1.7)*.22}}
      if(pl.face!==null)b.face=angLerp(b.face,pl.face,1-Math.exp(-(f?11:6.5)*dt))}}
  const k=1-Math.exp(-13*dt);b.vx+=(vx-b.vx)*k;b.vz+=(vz-b.vz)*k;b.kx*=Math.exp(-9*dt);b.kz*=Math.exp(-9*dt);b.x+=(b.vx+b.kx)*dt;b.z+=(b.vz+b.kz)*dt;
  for(const o of BR.bots){if(o===b)continue;const dx=b.x-o.x,dz=b.z-o.z,d=Math.hypot(dx,dz);if(d<1.2&&d>1e-3){b.x+=dx/d*(1.2-d)*.5;b.z+=dz/d*(1.2-d)*.5}}
  brWallPush(b,b.T.r);b.g.position.set(b.x,0,b.z);
  brRegen(b,dt);
  const hid=P.alive&&!BR.over&&brHid(BR.me,b);b.g.visible=!hid;b.shown=!hid&&brNear(b.x,b.z);if(hid)return; /* shown = in view and close enough to hear */
  brDraw(b,raw,moving)}
function brDraw(b,raw,moving){
  const loco=b.hurtT>0&&!b.act?'hurt':moving?'run':'idle';if(b.ch.current!==loco)b.ch.play(loco);b.spinY=0;const keepFlash=b.ch.mats[0][0].uniforms.uFlash.value;b.ch.update(raw);b.ch.mats[0][0].uniforms.uFlash.value=keepFlash;
  const h=b.ch.parts,a=b.act,t=G.time;
  if(b.warden)b.warden.pose(t,0,moving);
  if(b.sword){b.tip.rotation.set(Math.PI/2-.5,0,0);if(moving&&!a){h.spine.rotation.x=.4;h.neck.rotation.x=-.3;h.arms[1].rotation.set(.95,0,.3);h.elbows[1].rotation.set(-.15,0,0);b.sword.rotation.set(0,0,0);b.tip.rotation.set(Math.PI/2+1.1,0,0)}else if(!a&&b.foe)brPose(b,GUARD)}
  if(b.nock)b.nock.visible=false;
  if(a){const p=a.t/a.len;
    if(a.k==='swing')brPose(b,samp(b.swings%2!==(a.hit?1:0)?SK_T.basic2:SK_T.basic,a.t*.9));
    else if(a.k==='whirl'){brPose(b,samp(SK_T.whirl,a.t));b.spinY=a.t*17}
    else if(a.k==='cleave'||a.k==='ult'&&b.cls==='sword')brPose(b,samp(SK_T.quake,a.t<a.at-.06?Math.min(.14,a.t*.4):.14+(a.t-a.at+.06)));
    else if(a.k==='sweep')b.warden.swing(p,b.swings%2?1:-1);
    else if(b.warden)b.warden.raise(p);
    else{const dr=clamp(a.t/a.at)*(a.hit?0:1);h.arms[0].rotation.set(-1.5-(a.k==='ult'?.8:0),0,0);h.elbows[0].rotation.set(0,0,0);h.arms[1].rotation.set(-1.45,0,-.2-dr*.15);h.elbows[1].rotation.set(0,0,-(.35+2.1*dr));h.spine.rotation.y=.35;h.neck.rotation.y=-.3;b.nock.position.y=bowPts[0].y+dr*.42;b.nock.visible=dr>.05}}
  if(b.rollT>0){h.flip.rotation.x=Math.PI*2*ease(1-b.rollT/.32);h.air.position.y=.35*Math.sin(Math.PI*(1-b.rollT/.32))}
  b.ch.g.rotation.y=(b.rollT>0?b.rollA:b.face)+b.spinY;
  const q=clamp(b.hp/b.max),s=clamp(b.guard/b.max,0,.7);b.bar.quaternion.copy(camera.quaternion);b.fill.scale.x=Math.max(.001,1.68*q);b.fill.position.x=-.84*(1-q);
  b.shield.visible=s>.01;b.shield.scale.x=1.68*s;const l=Math.min(q,1-s);b.shield.position.x=-.84+1.68*(l+s/2)}

/* ---- damage between rivals (yours goes through hitEnemy) ---- */
function brDodge(b,from){if(b.rollCD>0||b.act||b.root>0||b.stun>0||Math.random()>.3)return;b.rollCD=rnd(4,6.5);b.rollT=.32;b.rollA=Math.atan2(from.x-b.x,from.z-b.z)+b.side*Math.PI/2;if(b.shown)sfx('roll')}
function brHurt(e,dmg,src){
  if(e.state==='dead')return;let n=e.isBot&&src&&src.isBot?Math.max(1,Math.round(dmg*BR_T.duel)):dmg;
  if(e.isBot){if(e.rollT>0)return;const g=Math.min(e.guard,n);e.guard-=g;n-=g;e.hitBy=src;e.hitT=G.time;brOpen(e,.8);brDodge(e,src||e)}else if(e.isGuardian)e.angry=src;
  e.hp-=n;e.flash.value=1;e.hurtT=.12;e.by=src;
  if(brNear(e.x,e.z,.3))popNum(e.x,e.isBot?2.9:e.T.size*1.3+.7,e.z,n||'shield',n?'':'dot',n?null:'#6fd8ff');
  if(e.hp<=0)brFell(e,src)}
function brFell(e,src){ // killed by a rival or the zone: only plays the shatter if you can see it
  e.by=src;if(brNear(e.x,e.z)){killEnemy(e,true);return}
  e.state='dead';scene.remove(e.g);enemies=enemies.filter(o=>o!==e);for(const k of['tele','slamRing','line'])if(e[k]){scene.remove(k==='tele'?e.tele.g:e[k]);e[k]=null}royaleOnKill(e,true)}
