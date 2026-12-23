'use strict';
/* ================= Veya: Spore Alchemist (Poison DoT + Combo Burst) =================
   Basic   : Thorn Spit — arcing toxic spore bolt (light poke) that stacks Venom (up to 3, lasts 4s).
   Passive : Bloom Siphon — Venom slows foes by 12%; 3-stack venom ticks siphon health to Veya,
             and defeating a poisoned foe triggers a Spore Burst spreading 2 Venom stacks nearby.
   E       : Briar Bed — plant a toxic pollen bloom that roots foes (1.1s) and primes them with Venom.
   R       : Seed Burst — light standalone puff, but MASSIVE combo payoff: detonates Venom stacks and
             triggers BLOOM CRUSH! (x1.85 burst + hit-stop) on rooted/in-bloom foes, or GARDEN BURST! during ult.
   F (Ult) : Night Garden — 3-beat cinematic moonlit ascension & staff plunge that fires 3 glowing vine-lances
             erupting into giant double-crowned Nightshade Lotuses with sky pillars and 2x Venom tick speed. */

const VY_CFG={
  briarCD:6.5,seedCD:7.5,
  range:10.2,autoCD:.64,
  venomDur:4,venomTick:.65,venomMax:3,venomSlow:.88,
  siphonShare:.018,sporeR:3.2,
  gardenDur:5.2,
  cineRise:.82,cineTotal:2.05,
};

UPS.briar=['briar bed','plant a toxic bloom that roots foes and primes them for seed burst',1,1,3,1];
UPS.seed=['seed burst','detonate venom stacks; massive bloom crush on rooted or in-bloom foes. passive: 3-stack venom siphons health',1,1,3,1];
ACI.briar='<path d="M12 22V11M12 20Q3 20 3 13Q10 13 12 20Q14 13 21 13Q21 20 12 20M12 12Q4 11 5 4L9 6L12 2L15 6L19 4Q20 11 12 12Z"/>';
ACI.seed='<path d="M12 3V7M3 12H7M17 12H21M12 17V21M5 5L8 8M16 16L19 19M5 19L8 16M16 8L19 5M12 8L15 13L12 16L9 13Z"/>';
ACD.briar=()=>VY_CFG.briarCD;
ACD.seed=()=>VY_CFG.seedCD;
CLS_ONLY.briar='veya';
CLS_ONLY.seed='veya';

const VY={
  pose:0,garden:0,cine:null,camOut:null,
  fx:[],blooms:[],poisons:new Map(),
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
    rim:new THREE.RingGeometry(.945,1,52),
    ring2:new THREE.RingGeometry(.52,.60,36),
    pillar:new THREE.CylinderGeometry(.55,1.25,1,12,1,true),
    jade:gem('#a6ff78','#07764b',1.15),
    berry:gem('#ff7ab8','#9c1457',1.15),
    violet:gem('#ae86ff','#3b1c70',1.05),
    brass:gem('#ffdd71','#ae4615',1.25),
    mintM:new THREE.MeshBasicMaterial({color:0x92fba5,transparent:true,opacity:.92,depthWrite:false,side:THREE.DoubleSide,toneMapped:false}),
    poolM:new THREE.MeshBasicMaterial({color:0x154e56,transparent:true,opacity:.50,depthWrite:false,side:THREE.DoubleSide}),
    ultPoolM:new THREE.MeshBasicMaterial({color:0x2b1652,transparent:true,opacity:.56,depthWrite:false,side:THREE.DoubleSide}),
    pinkM:new THREE.MeshBasicMaterial({color:0xff65a6,transparent:true,opacity:.92,depthWrite:false,side:THREE.DoubleSide,toneMapped:false}),
    beamM:new THREE.MeshBasicMaterial({color:0x38f29c,transparent:true,opacity:.36,blending:THREE.AdditiveBlending,depthWrite:false,side:THREE.DoubleSide}),
    beamPinkM:new THREE.MeshBasicMaterial({color:0xff4da6,transparent:true,opacity:.42,blending:THREE.AdditiveBlending,depthWrite:false,side:THREE.DoubleSide}),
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

function vyFlower(parent,x,y,z,r,ink=.055,ult=false){
  const A=vyAssets(),g=new THREE.Group();
  parent.add(g);g.position.set(x,y,z);g.scale.setScalar(r);
  const petals=ult?9:7;
  for(let i=0;i<petals;i++){
    const a=i*Math.PI*2/petals;
    const p=vyPart(g,A.shard,i%2?A.berry:A.violet,Math.sin(a)*.52,.12,Math.cos(a)*.52,.36,.24,.72,0,ink);
    p.rotation.set(-.30,a,0,'YXZ');
  }
  if(ult){
    /* second elevated luminous petal crown + floating golden spore gem */
    for(let i=0;i<7;i++){
      const a=i*Math.PI*2/7+.22;
      const p=vyPart(g,A.shard,i%2?A.jade:A.berry,Math.sin(a)*.34,.38,Math.cos(a)*.34,.24,.22,.50,0,ink);
      p.rotation.set(-.58,a,0,'YXZ');
    }
    vyPart(g,A.shard,A.brass,0,.78,0,.38,.52,.38,0,ink);
  }else{
    vyPart(g,A.shard,A.brass,0,.32,0,.40,.44,.40,0,ink);
  }
  return g;
}

/* shared bloom mesh builder (player & rival bots); ult=true builds giant Night Garden lotus */
function vyBloomGroup(x,z,r,ult=false){
  const A=vyAssets(),g=new THREE.Group();
  g.position.set(x,.06,z);
  const d=vyPart(g,A.disc,(ult?A.ultPoolM:A.poolM).clone(),0,0,0,r,r,1);d.rotation.x=-Math.PI/2;
  const rm=vyPart(g,A.rim,(ult?A.pinkM:A.mintM).clone(),0,.02,0,r,r,1);rm.rotation.x=-Math.PI/2;
  let rm2=null;
  if(ult){
    rm2=vyPart(g,A.ring2,A.mintM.clone(),0,.03,0,r*.92,r*.92,1);rm2.rotation.x=-Math.PI/2;
  }
  const bud=vyFlower(g,0,.22,0,ult?1.52:1.05,.055,ult);
  const thorns=ult?14:10;
  for(let i=0;i<thorns;i++){
    const a=i*Math.PI*2/thorns;
    const th=vyPart(g,A.shard,i%2?A.jade:A.berry,Math.sin(a)*r,.14,Math.cos(a)*r,ult?.18:.13,ult?.46:.26,ult?.18:.13,0,.045);
    th.rotation.set(.26,a,0,'YXZ');
  }
  scene.add(g);
  return{g,bud,d,rm,rm2};
}

/* dramatic vertical emerald-pink light beam + petal fountain when a Night Garden bloom erupts */
function vyPillarBurst(x,z,r){
  const A=vyAssets(),g=new THREE.Group();
  g.position.set(x,0,z);
  const outer=vyPart(g,A.pillar,A.beamM.clone(),0,7,0,r*.24,14,r*.24);
  const inner=vyPart(g,A.pillar,A.beamPinkM.clone(),0,6.5,0,r*.11,13,r*.11);
  const petals=[];
  for(let i=0;i<8;i++){
    const a=i*Math.PI*2/8;
    const p=vyPart(g,A.shard,i%2?A.berry:A.jade,Math.sin(a)*.8,.5,Math.cos(a)*.8,.20,.36,.20,0,.04);
    petals.push({m:p,a,sp:rnd(3.2,5.6),vy:rnd(6,10)});
  }
  scene.add(g);
  VY.fx.push({g,t:0,life:.72,fn:(t,dt,o)=>{
    const k=clamp(t/.72),fade=1-ease(k);
    outer.scale.set(r*.24*(1+.45*k),14*(1-k*.3),r*.24*(1+.45*k));outer.material.opacity=.36*fade;outer.rotation.y=t*3.5;
    inner.scale.set(r*.11*(1-k*.4),13,r*.11*(1-k*.4));inner.material.opacity=.44*fade;inner.rotation.y=-t*5;
    for(const p of petals){
      p.m.position.set(Math.sin(p.a)*(.8+p.sp*t),Math.max(.15,.5+p.vy*t-8*t*t),Math.cos(p.a)*(.8+p.sp*t));
      p.m.rotation.set(t*8,p.a,t*6);p.m.scale.setScalar(Math.max(.001,1-k));
    }
  }});
  ringFx(x,z,0x92fba5,.4,r*1.35,.55,.95);
  ringFx(x,z,0xff65a6,.25,r*.95,.45,.92);
}

/* glowing vine-lance shooting along the ground from Veya's plunge to an erupting Night Garden bloom */
function vyVineLance(sx,sz,tx,tz,onArrive){
  const A=vyAssets(),g=new THREE.Group();
  const head=vyPart(g,A.shard,A.jade,0,.45,0,.32,.75,.32,0,.05);
  const core=vyPart(g,A.shard,A.berry,0,.45,0,.22,.50,.22,0,.04);
  const ang=Math.atan2(tx-sx,tz-sz);
  head.rotation.set(Math.PI/2,ang,0,'YXZ');
  core.rotation.set(Math.PI/2,ang,0,'YXZ');
  scene.add(g);
  let arrived=false;
  VY.fx.push({g,t:0,life:.22,fn:(t,dt,o)=>{
    const k=clamp(t/.22),e=easeOut(k);
    const x=sx+(tx-sx)*e,z=sz+(tz-sz)*e;
    o.position.set(x,0,z);
    if(Math.random()<.85)trail(x,.45,z,'nature',.38,1.5);
    if(k>=1&&!arrived){arrived=true;onArrive&&onArrive()}
  }});
}

function vyDispose(g){
  if(!g)return;
  const A=VY_G;
  scene.remove(g);
  g.traverse?.(o=>{
    if(!o.isMesh)return;
    if(A&&o.geometry&&o.geometry!==A.shard&&o.geometry!==A.disc&&o.geometry!==A.rim&&o.geometry!==A.ring2&&o.geometry!==A.pillar&&!HG.has(o.geometry))o.geometry.dispose?.();
    if(o.material&&o.material!==OL_BLACK&&o.material!==OL_RED&&(!A||(o.material!==A.jade&&o.material!==A.berry&&o.material!==A.violet&&o.material!==A.brass&&o.material!==A.mintM&&o.material!==A.poolM&&o.material!==A.ultPoolM&&o.material!==A.pinkM&&o.material!==A.beamM&&o.material!==A.beamPinkM&&o.material!==A.markM)))o.material.dispose?.();
  });
}

function vyVig(on){
  if(!VY.vig){
    const v=document.createElement('div');v.id='vyvig';
    v.style.cssText='position:fixed;inset:0;pointer-events:none;z-index:29;opacity:0;background:radial-gradient(ellipse at center,rgba(0,0,0,0) 36%,rgba(8,52,44,.72) 100%)';
    document.body.appendChild(v);VY.vig=v;
  }
  VY.vig.animate([{opacity:on?0:1},{opacity:on?1:0}],{duration:on?240:440,fill:'forwards',easing:'ease-out'});
}

function vyBanner(text){
  const n=$('cinT');if(!n||vyMotion.matches)return;
  n.textContent=text;n.style.color='#c8ffda';
  n.getAnimations().forEach(a=>a.cancel());
  n.animate([{opacity:0,letterSpacing:'.55em'},{opacity:1,letterSpacing:'.22em',offset:.2},{opacity:1,offset:.72},{opacity:0}],{duration:1450,easing:'ease-out'});
}

function veyaActive(){return (G.mode==='royale'&&G.cls==='veya'||!G.title&&G.cls==='veya'&&!TEAM.enabled)&&!G.demo}
function veyaLocked(){return !!(VY.cine&&VY.cine.t<VY_CFG.cineRise+.32)}
function veyaSlow(){return VY.cine&&VY.cine.t<VY_CFG.cineRise+.14&&!vyMotion.matches?.32:1}

function vyLive(e){return e&&!e.isRock&&e.state!=='spawn'&&e.state!=='dead'&&e.hp>0}
function vyNear(p,r){return enemies.filter(e=>vyLive(e)&&Math.hypot(e.x-p.x,e.z-p.z)<=r+(e.T?e.T.r:.6))}
function vyInBloom(e){return VY.blooms.some(b=>Math.hypot(e.x-b.x,e.z-b.z)<=b.r+(e.T?e.T.r:.6))}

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
      hitEnemy(o,8,{x:rx,z:rz,kb:0,el:'nature',kind:'skill',acc:1});
    }
  }
  return r;
}}

/* ---- Player combat: Thorn Spit, Briar Bed, Seed Burst (combo payoff!), Night Garden ---- */
function vyTarget(maxR=10.5){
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
  vyPart(g,A.shard,A.jade,0,0,0,.22,.40,.22,0,.05);
  vyPart(g,A.shard,A.berry,0,.20,0,.13,.18,.13,0,.04);
  scene.add(g);
  const sx=P.x,sz=P.z,tx0=e.x,tz0=e.z;
  VY.fx.push({g,t:0,life:.24,fn:(t,dt,o)=>{
    const f=clamp(t/.24),tx=vyLive(e)?e.x:tx0,tz=vyLive(e)?e.z:tz0;
    o.position.set(sx+(tx-sx)*f,1.35+Math.sin(Math.PI*f)*1.2,sz+(tz-sz)*f);
    o.rotation.y=t*18;o.rotation.x=t*10;
    if(f>=1&&!o.userData.done){
      o.userData.done=true;
      if(e.isRock){hitRock(e,18);ringFx(tx,tz,0x92fba5,.15,1,.22,.8)}
      else if(vyLive(e)){
        vyVenom(e,1);
        /* light standalone poke — rewards stacking Venom + Briar Bed -> Seed Burst combo */
        hitEnemy(e,14,{x:sx,z:sz,kb:.9,el:'nature',kind:'skill',basic:true});
        ringFx(tx,tz,0x92fba5,.15,1.0,.22,.78);
      }
      sfx('arrowHit');
    }
  }});
  sfx('bow');
}

function vySpawnBloom(x,z,r,dur,ult=false){
  const cx=clamp(x,-ARENA+1.4,ARENA-1.4),cz=clamp(z,-ARENA+1.4,ARENA-1.4);
  const b=vyBloomGroup(cx,cz,r,ult);
  VY.blooms.push({...b,x:cx,z:cz,r,t:0,dur,tick:0,ult,rooted:new Set()});
  if(ult)vyPillarBurst(cx,cz,r);
  else ringFx(cx,cz,0x92fba5,.25,r,.48,.85);
}

function veyaCast(k){
  if(!veyaActive()||G.title||G.paused||!P.alive||P.hurtT>0||heroLocked()||veyaLocked()||P.roll>0)return;
  if(k==='briar'){
    if((P.acd.briar||0)>0)return;
    const t=vyTarget(10.5),face=t?Math.atan2(t.x-P.x,t.z-P.z):P.face;
    P.face=face;
    const px=t?t.x:P.x+Math.sin(face)*5.2,pz=t?t.z:P.z+Math.cos(face)*5.2;
    const cd=ACD.briar()*CDM();P.acd.briar=cd;P.acdMax=P.acdMax||{};P.acdMax.briar=cd;
    VY.pose=.44;
    vySpawnBloom(px,pz,3.0,4.2,false);
    sfx('root');
    return;
  }
  if(k==='seed'){
    if((P.acd.seed||0)>0)return;
    const cd=ACD.seed()*CDM();P.acd.seed=cd;P.acdMax=P.acdMax||{};P.acdMax.seed=cd;
    VY.pose=.44;
    const marked=[];
    for(const [e,p] of VY.poisons.entries()){
      if(vyLive(e)&&Math.hypot(e.x-P.x,e.z-P.z)<15)marked.push({e,x:e.x,z:e.z,n:p.n,combo:e.root>0||vyInBloom(e)});
    }
    if(marked.length){
      const hits=new Map(),crushed=new Set();
      const gBonus=VY.garden>0;
      const rad=gBonus?4.0:3.2;
      for(const q of marked){
        /* combo payoff: low base without stacks, HUGE burst on rooted/in-bloom (Bloom Crush!) or 3-stack Venom */
        const raw=(10+12*q.n)*(q.combo?1.85:1)*(gBonus?1.2:1);
        ringFx(q.x,q.z,0xff65a6,.18,rad,.45,.95);
        ringFx(q.x,q.z,0x92fba5,.12,rad*.72,.32,.85);
        if(q.combo){
          crushed.add(q.e);
          streakFx(q.x,1.1,q.z,.6,3.8,{life:.34,w:1.1});streakFx(q.x,1.1,q.z,-.6,3.8,{life:.34,w:1.1});
        }
        for(const o of vyNear(q,rad))hits.set(o,Math.min(115,(hits.get(o)||0)+(o===q.e?raw:raw*.62)));
      }
      for(const [o,v] of hits){
        if(crushed.has(o)){vyClearVenom(o);vyVenom(o,1)} /* consume stacks on crush, leave 1 fresh seed */
        else vyVenom(o,1);
        hitEnemy(o,v,{x:P.x,z:P.z,kb:crushed.has(o)?5:2.5,el:'nature',kind:'skill'});
      }
      if(crushed.size){
        const first=[...crushed][0];
        popNum(first.x,3.2,first.z,gBonus?'garden crush!':'bloom crush!','dot','#ff85c0');
        hs(.07);shake=Math.max(shake,.36);sfx('slam');sfx('nova');
      }else{
        popNum(P.x,2.9,P.z,'seed burst!','dot','#ff9cc9');
        shake=Math.max(shake,.18);sfx('nova');
      }
    }else{
      /* standalone un-combo'd Seed Burst: intentionally modest poke that primes 1 Venom */
      const t=vyTarget(9.5),face=t?Math.atan2(t.x-P.x,t.z-P.z):P.face;
      P.face=face;
      const cx=t?t.x:P.x+Math.sin(face)*5.0,cz=t?t.z:P.z+Math.cos(face)*5.0;
      ringFx(cx,cz,0xff65a6,.2,2.6,.38,.78);
      for(const o of vyNear({x:cx,z:cz},2.6)){
        vyVenom(o,1);
        hitEnemy(o,14,{x:P.x,z:P.z,kb:1.5,el:'nature',kind:'skill'});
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
    P.inv=Math.max(P.inv,1.65);
    P.lockT=Math.max(P.lockT||0,VY_CFG.cineRise+.32);
    const tx=t?(P.x+t.x)/2:P.x+Math.sin(face)*4.4,tz=t?(P.z+t.z)/2:P.z+Math.cos(face)*4.4;
    /* cinematic moonlit circle + counter-rotating sigils + 12 spiraling crystals + gathering spire beam */
    const A=vyAssets(),sig=new THREE.Group();
    sig.position.set(P.x,.08,P.z);
    const r1=vyPart(sig,A.rim,A.mintM.clone(),0,0,0,2.6,2.6,1);r1.rotation.x=-Math.PI/2;
    const r2=vyPart(sig,A.ring2,A.pinkM.clone(),0,.02,0,3.8,3.8,1);r2.rotation.x=-Math.PI/2;
    const r3=vyPart(sig,A.rim,A.pinkM.clone(),0,.03,0,1.4,1.4,1);r3.rotation.x=-Math.PI/2;
    const spire=vyPart(sig,A.pillar,A.beamM.clone(),0,4.5,0,.35,9,.35);
    const orbs=[];
    for(let i=0;i<12;i++){
      const o=vyPart(sig,A.shard,i%2?A.berry:A.jade,0,1,0,.20,.38,.20,0,.05);
      orbs.push({m:o,a:i*Math.PI*2/12,h:(i%3)*.45});
    }
    scene.add(sig);
    VY.cine={t:0,erupted:false,face,x:P.x,z:P.z,tx,tz,sig,r1,r2,r3,spire,orbs,oldNoAttack:G.noAttack};
    G.noAttack=true;
    cinBars(true);
    vyBanner('night garden');
    if(!vyMotion.matches)vyVig(true);
    sfx('levelUp');sfx('rumble');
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
  /* staff slam shockwave at Veya's feet + 3 vine-lances streaking outward to erupt the 3 giant Night Garden blooms */
  ringFx(P.x,P.z,0xffffff,.3,4.2,.35,.95);
  ringFx(P.x,P.z,0x92fba5,.4,8.2,.60,.92);
  ringFx(P.x,P.z,0xff65a6,.3,5.8,.48,.88);
  for(let j=0;j<3;j++){
    const ang=c.face+j*Math.PI*2/3;
    const bx=clamp(c.tx+3.4*Math.sin(ang),-ARENA+1.6,ARENA-1.6),bz=clamp(c.tz+3.4*Math.cos(ang),-ARENA+1.6,ARENA-1.6);
    vyVineLance(P.x,P.z,bx,bz,()=>{
      vySpawnBloom(bx,bz,3.5,VY_CFG.gardenDur,true);
      shake=Math.max(shake,.36);sfx('root');
    });
  }
  for(let i=0;i<22;i++)trail(P.x+rnd(-2.8,2.8),rnd(.4,2.8),P.z+rnd(-2.8,2.8),'nature',.75,2.0);
  const fl=$('flash');if(fl)fl.animate([{opacity:.42,background:'#d8ffe6'},{opacity:0,background:'#d8ffe6'}],{duration:420});
  hs(.08);shake=Math.max(shake,.62);
  if(!MP.on)G.slowmo=Math.max(G.slowmo||0,.26);
  sfx('slam');sfx('nova');
  popNum(P.x,3.3,P.z,'night garden!','dot','#92fba5');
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

  /* tick spore projectiles, vine-lances, and eruption pillars */
  for(let i=VY.fx.length-1;i>=0;i--){
    const f=VY.fx[i];f.t+=dt;
    f.fn(Math.min(f.t,f.life),dt,f.g);
    if(f.t>=f.life){vyDispose(f.g);VY.fx.splice(i,1)}
  }

  /* tick active Briar Bed / Night Garden blooms (with per-enemy ICD so overlapping ult blooms never triple-burst) */
  for(let i=VY.blooms.length-1;i>=0;i--){
    const b=VY.blooms[i];b.t+=dt;
    /* punchy spring overshoot bloom-open on spawn, smooth shrink on exit */
    const openK=clamp(b.t/.28),spring=openK<1?1+2.2*Math.pow(openK-1,3)+1.2*Math.pow(openK-1,2):1;
    const sc=Math.min(spring,(b.dur-b.t)*4);
    b.g.scale.setScalar(Math.max(.001,sc));
    b.bud.rotation.y=b.t*(b.ult?2.4:1.7);
    b.bud.position.y=.24+.16*Math.sin(b.t*5);
    if(b.rm2)b.rm2.rotation.z=-b.t*1.6;
    b.tick-=dt;
    if(b.tick<=0&&b.t<b.dur-.1){
      b.tick+=b.ult?.72:.75;
      ringFx(b.x,b.z,b.ult?0xff7ac0:0x92fba5,.3,b.r,.52,.72);
      for(const e of vyNear(b,b.r)){
        if(!b.rooted.has(e)&&b.t<.85){
          b.rooted.add(e);
          if(!(G.mode==='royale'&&brInvul(e))){e.root=Math.max(e.root||0,b.ult?1.35:1.1);popNum(e.x,3.0,e.z,'rooted','say')}
        }
        vyVenom(e,1,b.ult);
        if(G.time-(e.vyBloomT||-9)>.55){
          e.vyBloomT=G.time;
          hitEnemy(e,b.ult?7:5,{x:b.x,z:b.z,kb:0,el:'nature',kind:'skill',ult:b.ult,acc:1});
        }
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
    /* passive 12% slow on venomed foes */
    if(e.vyPx!==undefined){e.x-=(e.x-e.vyPx)*(1-VY_CFG.venomSlow);e.z-=(e.z-e.vyPz)*(1-VY_CFG.venomSlow)}
    e.vyPx=e.x;e.vyPz=e.z;
    if(p.tick<=0){
      p.tick+=VY_CFG.venomTick;
      hitEnemy(e,p.n*3.5,{x:e.x,z:e.z,kb:0,el:'nature',kind:'skill',ult:p.ult&&VY.garden>0,acc:1});
      trail(e.x,1.1,e.z,'nature',.32,1.3);
      if(p.n>=VY_CFG.venomMax&&P.alive&&P.hp<P.max&&veyaActive()){
        const heal=Math.max(1,Math.round(P.max*VY_CFG.siphonShare));
        P.hp=Math.min(P.max,P.hp+heal);renderHp();
        if(G.time-(VY.siphPop||-9)>1.4){VY.siphPop=G.time;popNum(P.x,2.6,P.z,'+'+heal,'heal');ringFx(P.x,P.z,0x92fba5,.25,1.4,.28,.6)}
      }
    }
    if(p.left<=0){e.vyPx=undefined;vyClearVenom(e)}
  }

  /* tick Night Garden 3-beat cinematic */
  if(VY.cine){
    const c=VY.cine;
    if(!P.alive){vyEndCine();return}
    c.t+=raw;P.inv=Math.max(P.inv,.3);P.atkT=-1;
    const rise=clamp(c.t/VY_CFG.cineRise);
    c.sig.position.set(P.x,.08,P.z);
    c.r1.rotation.z=c.t*2.8;c.r2.rotation.z=-c.t*3.8;c.r3.rotation.z=c.t*5.0;
    const grow=c.erupted?Math.max(0,1-(c.t-VY_CFG.cineRise)/.45):easeOut(rise);
    c.r1.scale.setScalar(2.8*grow+.01);c.r2.scale.setScalar(4.0*grow+.01);c.r3.scale.setScalar(1.6*grow+.01);
    c.spire.scale.set((.2+.9*rise)*(c.erupted?Math.max(0,1-(c.t-VY_CFG.cineRise)/.25):1),10*(.3+.7*rise),(.2+.9*rise)*(c.erupted?Math.max(0,1-(c.t-VY_CFG.cineRise)/.25):1));
    c.spire.material.opacity=(c.erupted?Math.max(0,1-(c.t-VY_CFG.cineRise)/.25):(.25+.55*rise))*.7;
    for(const o of c.orbs){
      const ang=o.a+c.t*6.8,rad=c.erupted?2.0+(c.t-VY_CFG.cineRise)*11:3.0*(1-rise*.52);
      o.m.position.set(Math.sin(ang)*rad,.45+o.h+rise*2.2,Math.cos(ang)*rad);
      o.m.rotation.set(c.t*7,ang,c.t*4);
      o.m.visible=!c.erupted||c.t<VY_CFG.cineRise+.38;
    }
    if(!c.erupted&&Math.random()<.8)trail(P.x+rnd(-1.8,1.8),rnd(.4,2.8),P.z+rnd(-1.8,1.8),'nature',.45,1.5);
    if(!c.erupted&&c.t>=VY_CFG.cineRise)vyErupt(c);
    if(c.t>=VY_CFG.cineTotal)vyEndCine();
  }
}

function veyaPose(dt,raw,t,moving){
  if(!veyaActive()||(typeof VIC!=='undefined'&&VIC.on))return;
  if(!P.alive||P.hurtT>0||P.roll>0)return;
  if(VY.cine){
    const c=VY.cine,r=clamp(c.t/VY_CFG.cineRise),drop=c.erupted?clamp((c.t-VY_CFG.cineRise)/.22):0;
    const lift=c.erupted?Math.max(0,.88*(1-ease(drop))):easeOut(r)*.88;
    hero.g.rotation.y=c.face+(c.erupted?0:ease(r)*Math.PI*2);
    air.position.y=lift;
    if(!c.erupted){
      armR.rotation.set(-2.75*easeOut(r),0,.52*r);elR.rotation.set(-.2,0,0);
      armL.rotation.set(-1.5*easeOut(r),0,-.85*r);elL.rotation.set(-.45,0,0);
      spine.rotation.set(-.26*r,0,0);neck.rotation.set(-.22*r,0,0);
    }else{
      const plunge=easeOut(drop);
      armR.rotation.set(-2.75+2.95*plunge,0,.4*(1-plunge));elR.rotation.set(-.35,0,0);
      armL.rotation.set(-1.2+1.4*plunge,0,-.7);elL.rotation.set(-.5,0,0);
      spine.rotation.set(-.2+.62*plunge,0,0);hips.position.y=HIPY-.2*plunge;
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
    o.t+=dt;const w=1-cEase(o.t/.52);
    if(w<=0){VY.camOut=null;if(Math.abs(camera.fov-30)>.05){camera.fov=30;camera.updateProjectionMatrix()}return}
    camera.position.lerp(o.cp,w);LK.lerp(o.cl,w);
    const f=cLerp(30,o.cf,w);if(Math.abs(camera.fov-f)>.01){camera.fov=f;camera.updateProjectionMatrix()}
    camera.lookAt(LK);return;
  }
  const c=VY.cine;if(!c||vyMotion.matches)return;
  const t=c.t,rise=clamp(t/VY_CFG.cineRise);
  let targetPos,targetLook,fov;
  if(!c.erupted){
    /* Beat 1: sweeping low hero orbit pushing in as she levitates inside the moonlit spire */
    const ang=YAW-.68+rise*.75,dist=9.2-rise*1.6;
    targetPos=vyView.set(P.x+Math.sin(ang)*dist,2.5+rise*1.4,P.z+Math.cos(ang)*dist);
    targetLook=vyLook.set(P.x,1.35+rise*.65,P.z);
    fov=30-4*ease(rise);
  }else{
    /* Beat 2 & 3: crane high & wide to showcase the vine-lances and 3 erupting giant Night Garden lotuses */
    const k=clamp((t-VY_CFG.cineRise)/(VY_CFG.cineTotal-VY_CFG.cineRise));
    const mx=(P.x+c.tx)*.5,mz=(P.z+c.tz)*.5,ang=YAW+.18*(1-k);
    targetPos=vyView.set(mx+Math.sin(ang)*(15.0+k*2.5),10.5+k*2.8,mz+Math.cos(ang)*(15.0+k*2.5));
    targetLook=vyLook.set(mx,1.2,mz);
    fov=33;
  }
  const damp=1-Math.exp(-8.5*dt);
  if(!c.cp){c.cp=camera.position.clone();c.cl=LK.clone();c.cf=30}
  c.cp.lerp(targetPos,damp);c.cl.lerp(targetLook,damp);c.cf+=(fov-c.cf)*damp;
  const w=cEase(t/.24);
  camera.position.lerp(c.cp,w);LK.lerp(c.cl,w);
  const nf=cLerp(30,c.cf,w);if(Math.abs(camera.fov-nf)>.01){camera.fov=nf;camera.updateProjectionMatrix()}
  camera.lookAt(LK);
}
