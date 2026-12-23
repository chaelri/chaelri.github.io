'use strict';
/* ================= Veya: Spore Alchemist (Poison DoT) =================
   Basic   : Thorn Spit — arcing toxic spore bolt that deals damage and applies Venom (stacks up to 3, lasts 4s).
   Passive : Bloom Siphon — Venom slows afflicted foes by 18%; every 3-stack venom tick siphons health back to Veya,
             and defeating a poisoned foe triggers a Spore Burst spreading 2 Venom stacks to nearby enemies.
   E       : Briar Bed — plant a toxic pollen bloom that roots nearby foes and pulses Venom for 4.5s.
   R       : Seed Burst — detonate every poisoned enemy (or launch a forward spore burst), dealing stack-scaled burst damage and spreading Venom.
   F (Ult) : Night Garden — cinematic moonlit rise & staff plunge that erupts 3 huge Nightshade Blooms for 6s and doubles Venom tick speed. */

const VY_CFG={
  briarCD:5.5,seedCD:7,
  range:10.5,autoCD:.52,
  venomDur:4,venomTick:.5,venomMax:3,venomSlow:.82,
  siphonShare:.025,sporeR:3.2,
  gardenDur:6,
  cineRise:.72,cineTotal:1.55,
};

UPS.briar=['briar bed','plant a patch of toxic pollen that roots foes and stacks venom',1,1,3,1];
UPS.seed=['seed burst','detonate poisoned foes and spread venom to nearby enemies. passive: 3-stack venom siphons health',1,1,3,1];
ACI.briar='<path d="M12 22V11M12 20Q3 20 3 13Q10 13 12 20Q14 13 21 13Q21 20 12 20M12 12Q4 11 5 4L9 6L12 2L15 6L19 4Q20 11 12 12Z"/>';
ACI.seed='<path d="M12 3V7M3 12H7M17 12H21M12 17V21M5 5L8 8M16 16L19 19M5 19L8 16M16 8L19 5M12 8L15 13L12 16L9 13Z"/>';
ACD.briar=()=>VY_CFG.briarCD;
ACD.seed=()=>VY_CFG.seedCD;
CLS_ONLY.briar='veya';
CLS_ONLY.seed='veya';

const VY={
  pose:0,garden:0,cine:null,camOut:null,
  fx:[],blooms:[],poisons:new Map(),
  sigil:null,orbs:[],
  vig:null,
};
const vyMotion=matchMedia('(prefers-reduced-motion: reduce)');
const vyLook=new THREE.Vector3(),vyView=new THREE.Vector3();

/* shared botanical geometries & materials (also used by royale-kits.js rivals) */
let VY_G=null;
function vyAssets(){
  if(VY_G)return VY_G;
  const gem=(a,b,s=1.1)=>gemMat(a,b,s);
  VY_G={
    shard:new THREE.OctahedronGeometry(1),
    disc:new THREE.CircleGeometry(1,44),
    rim:new THREE.RingGeometry(.955,1,52),
    ring2:new THREE.RingGeometry(.52,.58,36),
    jade:gem('#a6ff78','#07764b',1.1),
    berry:gem('#ff7ab8','#9c1457',1.1),
    violet:gem('#ae86ff','#3b1c70',1.0),
    brass:gem('#ffdd71','#ae4615',1.2),
    mintM:new THREE.MeshBasicMaterial({color:0x92fba5,transparent:true,opacity:.92,depthWrite:false,side:THREE.DoubleSide,toneMapped:false}),
    poolM:new THREE.MeshBasicMaterial({color:0x154e56,transparent:true,opacity:.52,depthWrite:false,side:THREE.DoubleSide}),
    pinkM:new THREE.MeshBasicMaterial({color:0xff65a6,transparent:true,opacity:.9,depthWrite:false,side:THREE.DoubleSide,toneMapped:false}),
    markM:new THREE.MeshBasicMaterial({color:0x92fba5,toneMapped:false}),
  };
  return VY_G;
}

function vyPart(parent,geo,mat,x,y,z,w,h,d,rz=0,ink=0){
  const m=new THREE.Mesh(geo,mat);
  m.position.set(x,y,z);m.scale.set(w,h,d);m.rotation.z=rz;
  parent.add(m);
  if(ink)addHull(m,ink,OL_BLACK,1,true);
  return m;
}

function vyFlower(parent,x,y,z,r,ink=.055){
  const A=vyAssets(),g=new THREE.Group();
  parent.add(g);g.position.set(x,y,z);g.scale.setScalar(r);
  for(let i=0;i<7;i++){
    const a=i*Math.PI*2/7;
    const p=vyPart(g,A.shard,i%2?A.berry:A.violet,Math.sin(a)*.5,.12,Math.cos(a)*.5,.35,.22,.68,0,ink);
    p.rotation.set(-.32,a,0,'YXZ');
  }
  vyPart(g,A.shard,A.brass,0,.32,0,.42,.45,.42,0,ink);
  return g;
}

/* shared bloom mesh builder (player & rival bots) */
function vyBloomGroup(x,z,r){
  const A=vyAssets(),g=new THREE.Group();
  g.position.set(x,.06,z);
  const d=vyPart(g,A.disc,A.poolM.clone(),0,0,0,r,r,1);d.rotation.x=-Math.PI/2;
  const rm=vyPart(g,A.rim,A.mintM.clone(),0,.02,0,r,r,1);rm.rotation.x=-Math.PI/2;
  const bud=vyFlower(g,0,.22,0,1.16,.055);
  for(let i=0;i<12;i++){
    const a=i*Math.PI*2/12;
    vyPart(g,A.shard,i%2?A.jade:A.berry,Math.sin(a)*r,.12,Math.cos(a)*r,.14,.30,.14,0,.045);
  }
  scene.add(g);
  return{g,bud,d,rm};
}

function vyDispose(g){
  if(!g)return;
  const A=VY_G;
  scene.remove(g);
  g.traverse?.(o=>{
    if(!o.isMesh)return;
    if(A&&o.geometry&&o.geometry!==A.shard&&o.geometry!==A.disc&&o.geometry!==A.rim&&o.geometry!==A.ring2&&!HG.has(o.geometry))o.geometry.dispose?.();
    if(o.material&&o.material!==OL_BLACK&&o.material!==OL_RED&&(!A||(o.material!==A.jade&&o.material!==A.berry&&o.material!==A.violet&&o.material!==A.brass&&o.material!==A.mintM&&o.material!==A.poolM&&o.material!==A.pinkM&&o.material!==A.markM)))o.material.dispose?.();
  });
}

function vyVig(on){
  if(!VY.vig){
    const v=document.createElement('div');v.id='vyvig';
    v.style.cssText='position:fixed;inset:0;pointer-events:none;z-index:29;opacity:0;background:radial-gradient(ellipse at center,rgba(0,0,0,0) 40%,rgba(6,54,44,.68) 100%)';
    document.body.appendChild(v);VY.vig=v;
  }
  VY.vig.animate([{opacity:on?0:1},{opacity:on?1:0}],{duration:on?240:420,fill:'forwards',easing:'ease-out'});
}

function veyaActive(){return (G.mode==='royale'&&G.cls==='veya'||!G.title&&G.cls==='veya'&&!TEAM.enabled)&&!G.demo}
function veyaLocked(){return !!(VY.cine&&VY.cine.t<VY_CFG.cineRise+.22)}
function veyaSlow(){return VY.cine&&VY.cine.t<VY_CFG.cineRise+.12&&!vyMotion.matches?.35:1}

function vyLive(e){return e&&!e.isRock&&e.state!=='spawn'&&e.state!=='dead'&&e.hp>0}
function vyNear(p,r){return enemies.filter(e=>vyLive(e)&&Math.hypot(e.x-p.x,e.z-p.z)<=r+(e.T?e.T.r:.6))}

/* ---- Venom status & Bloom Siphon passive ---- */
function vyVenom(e,n=1,ult=false){
  if(!vyLive(e))return;
  const A=vyAssets();
  let p=VY.poisons.get(e);
  if(!p){
    const mark=new THREE.Group();
    e.g.add(mark);
    mark.position.y=(e.T?e.T.size:1.2)*1.2+1.15;
    for(let i=-1;i<=1;i++){
      const s=vyPart(mark,A.shard,A.markM,i*.24,0,0,.12,.19,.12,0,.04);
      s.visible=false;
    }
    p={n:0,left:VY_CFG.venomDur,tick:VY_CFG.venomTick,mark,ult:false};
    VY.poisons.set(e,p);
  }
  p.left=VY_CFG.venomDur;
  p.n=Math.min(VY_CFG.venomMax,p.n+n);
  if(ult)p.ult=true;
  p.mark.children.forEach((m,i)=>{
    m.visible=i<p.n;
    m.position.x=(i-(p.n-1)/2)*.24;
  });
}

function vyClearVenom(e){
  const p=VY.poisons.get(e);
  if(!p)return;
  e.g&&e.g.remove(p.mark);
  VY.poisons.delete(e);
}

/* passive: defeating a poisoned foe bursts spores onto nearby enemies */
{const _ke=killEnemy;killEnemy=function(e,quiet){
  const had=e&&VY.poisons.get(e);
  const rx=e?e.x:0,rz=e?e.z:0;
  if(had)vyClearVenom(e);
  const r=_ke.apply(this,arguments);
  if(had&&!quiet&&veyaActive()&&P.alive){
    ringFx(rx,rz,0x92fba5,.2,VY_CFG.sporeR,.4,.85);
    popNum(rx,2.7,rz,'spore burst!','dot','#92fba5');
    for(const o of vyNear({x:rx,z:rz},VY_CFG.sporeR)){
      if(o===e)continue;
      vyVenom(o,2);
      hitEnemy(o,14,{x:rx,z:rz,kb:0,el:'nature',kind:'skill',acc:1});
    }
  }
  return r;
}}

/* ---- Player combat: Thorn Spit, Briar Bed, Seed Burst, Night Garden ---- */
function vyTarget(maxR=11){
  const pool=vyNear(P,maxR).filter(e=>G.mode!=='royale'||royaleCanTarget(e));
  if(P.lock&&pool.includes(P.lock))return P.lock;
  if(P.tgt&&pool.includes(P.tgt))return P.tgt;
  return pool.sort((a,b)=>vyNear(b,3).length-vyNear(a,3).length||Math.hypot(a.x-P.x,a.z-P.z)-Math.hypot(b.x-P.x,b.z-P.z))[0]||null;
}

function vyBasic(e){
  if(!e)return;
  VY.pose=.26;
  P.face=Math.atan2(e.x-P.x,e.z-P.z);
  const A=vyAssets(),g=new THREE.Group();
  g.position.set(P.x,1.35,P.z);
  vyPart(g,A.shard,A.jade,0,0,0,.24,.44,.24,0,.05);
  vyPart(g,A.shard,A.berry,0,.22,0,.14,.20,.14,0,.04);
  scene.add(g);
  const sx=P.x,sz=P.z,tx0=e.x,tz0=e.z;
  VY.fx.push({g,t:0,life:.24,fn:(t,dt,o)=>{
    const f=clamp(t/.24),tx=vyLive(e)?e.x:tx0,tz=vyLive(e)?e.z:tz0;
    o.position.set(sx+(tx-sx)*f,1.35+Math.sin(Math.PI*f)*1.25,sz+(tz-sz)*f);
    o.rotation.y=t*18;o.rotation.x=t*10;
    if(f>=1&&!o.userData.done){
      o.userData.done=true;
      if(e.isRock){hitRock(e,26);ringFx(tx,tz,0x92fba5,.15,1,.22,.8)}
      else if(vyLive(e)){
        vyVenom(e,1);
        hitEnemy(e,24,{x:sx,z:sz,kb:1.2,el:'nature',kind:'skill',basic:true});
        ringFx(tx,tz,0x92fba5,.15,1.1,.24,.8);
      }
      sfx('arrowHit');
    }
  }});
  sfx('bow');
}

function vySpawnBloom(x,z,r,dur,ult=false){
  const cx=clamp(x,-ARENA+1.4,ARENA-1.4),cz=clamp(z,-ARENA+1.4,ARENA-1.4);
  const b=vyBloomGroup(cx,cz,r);
  VY.blooms.push({...b,x:cx,z:cz,r,t:0,dur,tick:0,ult,rooted:new Set()});
  ringFx(cx,cz,0x92fba5,.25,r,.5,.85);
}

function veyaCast(k){
  if(!veyaActive()||G.title||G.paused||!P.alive||P.hurtT>0||heroLocked()||veyaLocked()||P.roll>0)return;
  if(k==='briar'){
    if((P.acd.briar||0)>0)return;
    const t=vyTarget(11),face=t?Math.atan2(t.x-P.x,t.z-P.z):P.face;
    P.face=face;
    const px=t?t.x:P.x+Math.sin(face)*5.5,pz=t?t.z:P.z+Math.cos(face)*5.5;
    const cd=ACD.briar()*CDM();P.acd.briar=cd;P.acdMax=P.acdMax||{};P.acdMax.briar=cd;
    VY.pose=.44;
    vySpawnBloom(px,pz,3.55,4.5,false);
    sfx('root');
    return;
  }
  if(k==='seed'){
    if((P.acd.seed||0)>0)return;
    const cd=ACD.seed()*CDM();P.acd.seed=cd;P.acdMax=P.acdMax||{};P.acdMax.seed=cd;
    VY.pose=.44;
    const marked=[];
    for(const [e,p] of VY.poisons.entries()){
      if(vyLive(e)&&Math.hypot(e.x-P.x,e.z-P.z)<16)marked.push({e,x:e.x,z:e.z,n:p.n});
    }
    if(marked.length){
      const hits=new Map();
      for(const q of marked){
        ringFx(q.x,q.z,0xff65a6,.15,3.3,.45,.9);
        ringFx(q.x,q.z,0x92fba5,.1,2.2,.3,.8);
        for(const o of vyNear(q,3.3))hits.set(o,Math.min(72,(hits.get(o)||0)+18+10*q.n));
      }
      for(const [o,v] of hits){
        vyVenom(o,2);
        hitEnemy(o,v,{x:P.x,z:P.z,kb:3.5,el:'nature',kind:'skill'});
      }
      popNum(P.x,2.9,P.z,'seed burst!','dot','#ff8ac0');
      shake=Math.max(shake,.22);sfx('nova');
    }else{
      const t=vyTarget(10),face=t?Math.atan2(t.x-P.x,t.z-P.z):P.face;
      P.face=face;
      const cx=t?t.x:P.x+Math.sin(face)*5.5,cz=t?t.z:P.z+Math.cos(face)*5.5;
      ringFx(cx,cz,0xff65a6,.2,3.1,.45,.88);
      for(const o of vyNear({x:cx,z:cz},3.1)){
        vyVenom(o,2);
        hitEnemy(o,28,{x:P.x,z:P.z,kb:2.5,el:'nature',kind:'skill'});
      }
      sfx('root');
    }
    return;
  }
  if(k==='ult'){
    if(P.charge<1||VY.cine)return;
    P.charge=0;
    const t=vyTarget(12),face=t?Math.atan2(t.x-P.x,t.z-P.z):P.face;
    P.face=face;P.atkT=-1;
    P.inv=Math.max(P.inv,1.35);
    P.lockT=Math.max(P.lockT||0,VY_CFG.cineRise+.22);
    const tx=t?(P.x+t.x)/2:P.x+Math.sin(face)*4.2,tz=t?(P.z+t.z)/2:P.z+Math.cos(face)*4.2;
    /* build cinematic moonlit ground sigil & orbiting petal/spore wisps */
    const A=vyAssets(),sig=new THREE.Group();
    sig.position.set(P.x,.08,P.z);
    const r1=vyPart(sig,A.rim,A.mintM.clone(),0,0,0,2.2,2.2,1);r1.rotation.x=-Math.PI/2;
    const r2=vyPart(sig,A.ring2,A.pinkM.clone(),0,.02,0,3.2,3.2,1);r2.rotation.x=-Math.PI/2;
    const orbs=[];
    for(let i=0;i<9;i++){
      const o=vyPart(sig,A.shard,i%2?A.berry:A.jade,0,1,0,.16,.28,.16,0,.04);
      orbs.push({m:o,a:i*Math.PI*2/9});
    }
    scene.add(sig);
    VY.cine={t:0,erupted:false,face,x:P.x,z:P.z,tx,tz,sig,r1,r2,orbs,oldNoAttack:G.noAttack};
    G.noAttack=true;
    cinBars(true);
    if(!vyMotion.matches)vyVig(true);
    sfx('levelUp');
  }
}

function vyEndCine(){
  const c=VY.cine;if(!c)return;
  if(c.cp)VY.camOut={cp:c.cp.clone(),cl:c.cl.clone(),cf:c.cf||30,t:0};
  vyDispose(c.sig);
  G.noAttack=c.oldNoAttack;
  VY.cine=null;
  cinBars(false);
  vyVig(false);
}

function vyErupt(c){
  c.erupted=true;
  VY.garden=VY_CFG.gardenDur;
  for(let j=0;j<3;j++){
    const ang=c.face+j*Math.PI*2/3;
    vySpawnBloom(c.tx+3.1*Math.sin(ang),c.tz+3.1*Math.cos(ang),4.0,VY_CFG.gardenDur,true);
  }
  ringFx(P.x,P.z,0x92fba5,.4,7.5,.55,.92);
  ringFx(P.x,P.z,0xff65a6,.3,5.0,.45,.88);
  for(let i=0;i<16;i++)trail(P.x+rnd(-2.4,2.4),rnd(.4,2.4),P.z+rnd(-2.4,2.4),'nature',.65,1.8);
  const fl=$('flash');if(fl)fl.animate([{opacity:.32,background:'#d9ffea'},{opacity:0,background:'#d9ffea'}],{duration:360});
  shake=Math.max(shake,.52);
  if(!MP.on)G.slowmo=Math.max(G.slowmo||0,.22);
  sfx('slam');sfx('nova');
  popNum(P.x,3.1,P.z,'night garden!','dot','#92fba5');
}

function veyaReset(){
  if(VY.cine)vyEndCine();
  VY.camOut=null;VY.garden=0;VY.pose=0;
  for(const f of VY.fx)vyDispose(f.g);VY.fx=[];
  for(const b of VY.blooms)vyDispose(b.g);VY.blooms=[];
  for(const e of [...VY.poisons.keys()])vyClearVenom(e);
}

function veyaTick(dt,raw,t){
  if(G.title){if(VY.cine||VY.blooms.length||VY.fx.length||VY.poisons.size)veyaReset();return}
  VY.garden=Math.max(0,VY.garden-dt);
  VY.pose=Math.max(0,VY.pose-raw);

  /* tick spore projectiles / transient effects */
  for(let i=VY.fx.length-1;i>=0;i--){
    const f=VY.fx[i];f.t+=dt;
    f.fn(Math.min(f.t,f.life),dt,f.g);
    if(f.t>=f.life){vyDispose(f.g);VY.fx.splice(i,1)}
  }

  /* tick active Briar Bed / Night Garden blooms */
  for(let i=VY.blooms.length-1;i>=0;i--){
    const b=VY.blooms[i];b.t+=dt;
    const sc=Math.min(1,b.t*5,(b.dur-b.t)*4);
    b.g.scale.setScalar(Math.max(.001,sc));
    b.bud.rotation.y=b.t*1.9;
    b.bud.position.y=.24+.14*Math.sin(b.t*5);
    b.tick-=dt;
    if(b.tick<=0&&b.t<b.dur-.1){
      b.tick+=.65;
      ringFx(b.x,b.z,0x92fba5,.3,b.r,.55,.72);
      for(const e of vyNear(b,b.r)){
        if(!b.rooted.has(e)&&b.t<.85){
          b.rooted.add(e);
          if(!(G.mode==='royale'&&brInvul(e))){e.root=Math.max(e.root||0,1.5);popNum(e.x,3.0,e.z,'rooted','say')}
        }
        vyVenom(e,1,b.ult);
        hitEnemy(e,b.ult?14:10,{x:b.x,z:b.z,kb:0,el:'nature',kind:'skill',ult:b.ult,acc:1});
      }
    }
    if(b.t>=b.dur){vyDispose(b.g);VY.blooms.splice(i,1)}
  }

  /* tick Venom stacks & Bloom Siphon passive */
  for(const [e,p] of [...VY.poisons.entries()]){
    if(!vyLive(e)||!enemies.includes(e)){vyClearVenom(e);continue}
    p.left-=dt;
    p.tick-=dt*(VY.garden>0?2:1);
    p.mark.rotation.y=YAW;
    /* passive 18% slow on venomed foes */
    if(e.vyPx!==undefined){e.x-=(e.x-e.vyPx)*(1-VY_CFG.venomSlow);e.z-=(e.z-e.vyPz)*(1-VY_CFG.venomSlow)}
    e.vyPx=e.x;e.vyPz=e.z;
    if(p.tick<=0){
      p.tick+=VY_CFG.venomTick;
      hitEnemy(e,p.n*7,{x:e.x,z:e.z,kb:0,el:'nature',kind:'skill',ult:p.ult&&VY.garden>0,acc:1});
      trail(e.x,1.1,e.z,'nature',.35,1.5);
      /* passive Bloom Siphon: max-stack venom heals Veya */
      if(p.n>=VY_CFG.venomMax&&P.alive&&P.hp<P.max&&veyaActive()){
        const heal=Math.max(2,Math.round(P.max*VY_CFG.siphonShare));
        P.hp=Math.min(P.max,P.hp+heal);renderHp();
        if(G.time-(VY.siphPop||-9)>1.2){VY.siphPop=G.time;popNum(P.x,2.6,P.z,'+'+heal,'heal');ringFx(P.x,P.z,0x92fba5,.25,1.5,.3,.65)}
      }
    }
    if(p.left<=0){e.vyPx=undefined;vyClearVenom(e)}
  }

  /* tick Night Garden ultimate cinematic */
  if(VY.cine){
    const c=VY.cine;
    if(!P.alive){vyEndCine();return}
    c.t+=raw;P.inv=Math.max(P.inv,.3);P.atkT=-1;
    const rise=clamp(c.t/VY_CFG.cineRise);
    c.sig.position.set(P.x,.08,P.z);
    c.r1.rotation.z=c.t*2.4;c.r2.rotation.z=-c.t*3.2;
    const grow=c.erupted?Math.max(0,1-(c.t-VY_CFG.cineRise)/.45):easeOut(rise);
    c.r1.scale.setScalar(2.4*grow+.01);c.r2.scale.setScalar(3.4*grow+.01);
    for(const o of c.orbs){
      const ang=o.a+c.t*5.5,rad=(c.erupted?2.2+(c.t-VY_CFG.cineRise)*9:2.6*(1-rise*.55));
      o.m.position.set(Math.sin(ang)*rad,.5+rise*1.9,Math.cos(ang)*rad);
      o.m.rotation.set(c.t*6,ang,0);
      o.m.visible=!c.erupted||c.t<VY_CFG.cineRise+.35;
    }
    if(!c.erupted&&Math.random()<.65)trail(P.x+rnd(-1.4,1.4),rnd(.4,2.2),P.z+rnd(-1.4,1.4),'nature',.4,1.2);
    if(!c.erupted&&c.t>=VY_CFG.cineRise)vyErupt(c);
    if(c.t>=VY_CFG.cineTotal)vyEndCine();
  }
}

function veyaPose(dt,raw,t,moving){
  if(!veyaActive()||(typeof VIC!=='undefined'&&VIC.on))return;
  if(!P.alive||P.hurtT>0||P.roll>0)return;
  if(VY.cine){
    const c=VY.cine,r=clamp(c.t/VY_CFG.cineRise),drop=c.erupted?clamp((c.t-VY_CFG.cineRise)/.24):0;
    const lift=c.erupted?Math.max(0,.62*(1-ease(drop))):easeOut(r)*.62;
    hero.g.rotation.y=c.face+(c.erupted?0:ease(r)*Math.PI*2);
    air.position.y=lift;
    if(!c.erupted){
      armR.rotation.set(-2.55*easeOut(r),0,.45*r);elR.rotation.set(-.25,0,0);
      armL.rotation.set(-1.35*easeOut(r),0,-.75*r);elL.rotation.set(-.45,0,0);
      spine.rotation.set(-.22*r,0,0);neck.rotation.set(-.18*r,0,0);
    }else{
      const plunge=easeOut(drop);
      armR.rotation.set(-2.55+2.65*plunge,0,.35*(1-plunge));elR.rotation.set(-.35,0,0);
      armL.rotation.set(-1.1+1.3*plunge,0,-.65);elL.rotation.set(-.5,0,0);
      spine.rotation.set(-.18+.56*plunge,0,0);hips.position.y=HIPY-.16*plunge;
    }
    return;
  }
  const swing=Math.sin(Math.PI*clamp(VY.pose/.32));
  armR.rotation.set(-.42-swing*1.25,0,.16+swing*.18);elR.rotation.set(-.55,0,0);
  if(VY.pose>0){armL.rotation.set(-.65*swing,0,-.35);elL.rotation.set(-.55,0,0);spine.rotation.y=-.24*swing}
}

function veyaCam(LK,dt){
  if(!veyaActive()||G.title||G.bossIntro?.lair||VIC.on)return;
  const o=VY.camOut;
  if(o){
    o.t+=dt;const w=1-cEase(o.t/.48);
    if(w<=0){VY.camOut=null;if(Math.abs(camera.fov-30)>.05){camera.fov=30;camera.updateProjectionMatrix()}return}
    camera.position.lerp(o.cp,w);LK.lerp(o.cl,w);
    const f=cLerp(30,o.cf,w);if(Math.abs(camera.fov-f)>.01){camera.fov=f;camera.updateProjectionMatrix()}
    camera.lookAt(LK);return;
  }
  const c=VY.cine;if(!c||vyMotion.matches)return;
  const t=c.t,rise=clamp(t/VY_CFG.cineRise);
  let targetPos,targetLook,fov;
  if(!c.erupted){
    /* swoop in low & close on the open camera side as she levitates and gathers spores */
    const ang=YAW-.55+rise*.55;
    targetPos=vyView.set(P.x+Math.sin(ang)*9.2,2.7+rise*1.0,P.z+Math.cos(ang)*9.2);
    targetLook=vyLook.set(P.x,1.35+rise*.45,P.z);
    fov=30-2.5*ease(rise);
  }else{
    /* snap up & wide to showcase all 3 erupting Nightshade Blooms */
    const k=clamp((t-VY_CFG.cineRise)/(VY_CFG.cineTotal-VY_CFG.cineRise));
    const mx=(P.x+c.tx)*.5,mz=(P.z+c.tz)*.5;
    targetPos=vyView.set(mx+Math.sin(YAW)*15.5,11.2+k*1.8,mz+Math.cos(YAW)*15.5);
    targetLook=vyLook.set(mx,1.0,mz);
    fov=32;
  }
  const damp=1-Math.exp(-8*dt);
  if(!c.cp){c.cp=camera.position.clone();c.cl=LK.clone();c.cf=30}
  c.cp.lerp(targetPos,damp);c.cl.lerp(targetLook,damp);c.cf+=(fov-c.cf)*damp;
  const w=cEase(t/.24);
  camera.position.lerp(c.cp,w);LK.lerp(c.cl,w);
  const nf=cLerp(30,c.cf,w);if(Math.abs(camera.fov-nf)>.01){camera.fov=nf;camera.updateProjectionMatrix()}
  camera.lookAt(LK);
}
