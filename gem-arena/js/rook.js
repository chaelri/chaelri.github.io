'use strict';
/* ================= Rook: Arc Engineer (Electric DPS) =================
   Basic   : Live Wire — crackling chain lightning that jumps between up to 3 nearby foes.
   Passive : Static Charge — every basic or skill hit builds Static (up to 5 stacks, 3.5s decay) granting +5% speed & +6% damage per stack.
             At 5 stacks, the next Live Wire discharges a Supercharge Surge (+65% damage, gold shock ring, 0.55s micro-stun).
   E       : Tripwire — deploy two Tesla pylons connected by 3 high-voltage laser wires that root & shock foes for 4.2s.
   R       : Rail Rush — high-speed electric dash through enemies (brief i-frames), leaving a live 3s electrified rail behind.
   F (Ult) : Overclock — cinematic gauntlet slam & dynamo surge that opens a 6-pillar rotating electric laser cage around Rook for 5s. */

const RK_CFG={
  tripCD:5.5,railCD:6.5,
  range:8.5,autoCD:.42,chainR:4.8,
  staticMax:5,staticDur:3.5,staticSpd:.05,staticDmg:.06,
  cageDur:5,cageR:5.0,
  cineCharge:.68,cineTotal:1.45,
};

UPS.tripwire=['tripwire','drop two tesla pylons with a live electric fence that roots and shocks foes',1,1,3,1];
UPS.railrush=['rail rush','dash through foes leaving a live electric rail behind. passive: static stacks boost speed and trigger surge stun',1,1,3,1];
ACI.tripwire='<path d="M4 21V6L7 3V21ZM17 21V6L20 3V21ZM7 13H10L13 8L11 16L15 12H17"/>';
ACI.railrush='<path d="M2 7H10L7 3L21 12L7 21L10 17H2M3 12H14"/>';
ACD.tripwire=()=>RK_CFG.tripCD;
ACD.railrush=()=>RK_CFG.railCD;
CLS_ONLY.tripwire='rook';
CLS_ONLY.railrush='rook';

const RK={
  pose:0,static:0,staticT:0,dash:null,
  cine:null,camOut:null,
  fx:[],wires:[],cages:[],
  vig:null,
};
const rkMotion=matchMedia('(prefers-reduced-motion: reduce)');
const rkLook=new THREE.Vector3(),rkView=new THREE.Vector3();

/* shared electric geometries & materials (also used by royale-kits.js rivals) */
let RK_G=null;
function rkAssets(){
  if(RK_G)return RK_G;
  const gem=(a,b,s=1.15)=>gemMat(a,b,s);
  RK_G={
    shard:new THREE.OctahedronGeometry(1),
    box:new THREE.BoxGeometry(1,1,1),
    drum:new THREE.CylinderGeometry(1,1,1,8),
    ring:new THREE.RingGeometry(.88,1,40),
    steel:gem('#5c638c','#131736',.95),
    brass:gem('#ffdd71','#ae4615',1.15),
    volt:gem('#b8ffff','#0096d6',1.35),
    iceM:new THREE.MeshBasicMaterial({color:0x94faff,toneMapped:false}),
    goldM:new THREE.MeshBasicMaterial({color:0xffcf54,toneMapped:false}),
    whiteM:new THREE.MeshBasicMaterial({color:0xffffff,toneMapped:false}),
  };
  return RK_G;
}

function rkPart(parent,geo,mat,x,y,z,w,h,d,rz=0,ink=0){
  const m=new THREE.Mesh(geo,mat);
  m.position.set(x,y,z);m.scale.set(w,h,d);m.rotation.z=rz;
  parent.add(m);
  if(ink)addHull(m,ink,OL_BLACK,1,true);
  return m;
}

function rkBeam(parent,a,b,width,mat){
  const m=rkPart(parent,rkAssets().box,mat,0,0,0,width,width,1);
  m.position.set((a.x+b.x)/2,(a.y+b.y)/2,(a.z+b.z)/2);
  m.scale.z=Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z)||.001;
  m.lookAt(b.x,b.y,b.z);
  return m;
}

/* shared crackling lightning zap between two points */
function rkZap(a,b,gold=false){
  const A=rkAssets(),g=new THREE.Group();
  scene.add(g);
  let prev={x:a.x,y:1.22,z:a.z};
  for(let i=1;i<=5;i++){
    const j=i===5?0:.24;
    const p={x:a.x+(b.x-a.x)*i/5+rnd(-j,j),y:1.05+rnd(-j,j),z:a.z+(b.z-a.z)*i/5+rnd(-j,j)};
    rkBeam(g,prev,p,.11,i%2?(gold?A.goldM:A.iceM):A.whiteM);
    prev=p;
  }
  RK.fx.push({g,t:0,life:.16,fn:(t,dt,o)=>{for(const m of o.children)m.scale.x=m.scale.y=.11*(1-t/.16)}});
}

/* shared Tripwire / Rail mesh builder */
function rkWireGroup(a,b){
  const A=rkAssets(),g=new THREE.Group();
  for(const p of [a,b]){
    rkPart(g,A.drum,A.steel,p.x,.54,p.z,.25,1.08,.25,0,.06);
    rkPart(g,A.shard,A.volt,p.x,1.26,p.z,.36,.54,.36,0,.055);
  }
  for(const y of [.22,.66,1.10])rkBeam(g,{x:a.x,y,z:a.z},{x:b.x,y,z:b.z},.078,y===.66?A.goldM:A.iceM);
  scene.add(g);
  return g;
}

/* shared Overclock rotating 6-pillar electric cage mesh */
function rkCageGroup(){
  const A=rkAssets(),g=new THREE.Group();
  const pts=Array.from({length:6},(_,i)=>({x:Math.sin(i*Math.PI*2/6),y:.56,z:Math.cos(i*Math.PI*2/6)}));
  pts.forEach((p,i)=>{
    rkPart(g,A.shard,i%2?A.brass:A.volt,p.x,.76,p.z,.086,.78,.086,0,.045);
    rkBeam(g,p,pts[(i+1)%6],.034,A.iceM);
    rkBeam(g,p,{x:0,y:.56,z:0},.042,i%2?A.goldM:A.whiteM);
  });
  scene.add(g);
  return g;
}

function rkDispose(g){
  if(!g)return;
  const A=RK_G;
  scene.remove(g);
  g.traverse?.(o=>{
    if(!o.isMesh)return;
    if(A&&o.geometry&&o.geometry!==A.shard&&o.geometry!==A.box&&o.geometry!==A.drum&&o.geometry!==A.ring&&!HG.has(o.geometry))o.geometry.dispose?.();
    if(o.material&&o.material!==OL_BLACK&&o.material!==OL_RED&&(!A||(o.material!==A.steel&&o.material!==A.brass&&o.material!==A.volt&&o.material!==A.iceM&&o.material!==A.goldM&&o.material!==A.whiteM)))o.material.dispose?.();
  });
}

function rkVig(on){
  if(!RK.vig){
    const v=document.createElement('div');v.id='rkvig';
    v.style.cssText='position:fixed;inset:0;pointer-events:none;z-index:29;opacity:0;background:radial-gradient(ellipse at center,rgba(0,0,0,0) 40%,rgba(12,34,62,.68) 100%)';
    document.body.appendChild(v);RK.vig=v;
  }
  RK.vig.animate([{opacity:on?0:1},{opacity:on?1:0}],{duration:on?220:400,fill:'forwards',easing:'ease-out'});
}

function rookActive(){return (G.mode==='royale'&&G.cls==='rook'||!G.title&&G.cls==='rook'&&!TEAM.enabled)&&!G.demo}
function rookLocked(){return !!(RK.cine&&RK.cine.t<RK_CFG.cineCharge+.22)||!!RK.dash}
function rookSlow(){return RK.cine&&RK.cine.t<RK_CFG.cineCharge+.10&&!rkMotion.matches?.35:1}
function rookSpeed(){return rookActive()&&RK.static>0?1+RK.static*RK_CFG.staticSpd:1}
function rookDmg(){return rookActive()&&RK.static>0?1+RK.static*RK_CFG.staticDmg:1}

function rkLive(e){return e&&!e.isRock&&e.state!=='spawn'&&e.state!=='dead'&&e.hp>0}
function rkNear(p,r){return enemies.filter(e=>rkLive(e)&&Math.hypot(e.x-p.x,e.z-p.z)<=r+(e.T?e.T.r:.6))}
function rkGainStatic(n=1){
  if(!rookActive())return;
  const prev=RK.static;
  RK.static=Math.min(RK_CFG.staticMax,RK.static+n);
  RK.staticT=RK_CFG.staticDur;
  if(RK.static===RK_CFG.staticMax&&prev<RK_CFG.staticMax){
    popNum(P.x,2.9,P.z,'overcharged!','dot','#ffcf54');
    ringFx(P.x,P.z,0xffcf54,.25,1.8,.32,.8);
  }else if(RK.static===3&&prev<3){
    popNum(P.x,2.7,P.z,'static 3','dot','#94faff');
  }
}

/* ---- Player combat: Live Wire, Tripwire, Rail Rush, Overclock ---- */
function rkTarget(maxR=10){
  const pool=rkNear(P,maxR).filter(e=>G.mode!=='royale'||royaleCanTarget(e));
  if(P.lock&&pool.includes(P.lock))return P.lock;
  if(P.tgt&&pool.includes(P.tgt))return P.tgt;
  return pool.sort((a,b)=>Math.hypot(a.x-P.x,a.z-P.z)-Math.hypot(b.x-P.x,b.z-P.z))[0]||null;
}

function rkBasic(e){
  if(!e)return;
  RK.pose=.24;
  P.face=Math.atan2(e.x-P.x,e.z-P.z);
  const surge=RK.static>=RK_CFG.staticMax;
  if(surge){RK.static=0;RK.staticT=0}
  if(e.isRock){
    rkZap(P,e,surge);hitRock(e,surge?40:24);sfx('spark');return;
  }
  const seen=new Set();let from=P,cur=e;
  while(cur&&seen.size<3){
    seen.add(cur);
    rkZap(from,cur,surge);
    const dmg=(seen.size===1?24:15)*(surge?1.65:1);
    hitEnemy(cur,dmg,{x:from.x,z:from.z,kb:surge?4:1.2,el:'water',kind:'skill',basic:true});
    if(surge&&rkLive(cur)&&!(G.mode==='royale'&&brInvul(cur)))cur.stun=Math.max(cur.stun||0,.55);
    from=cur;
    const nexts=rkNear(from,RK_CFG.chainR).filter(o=>!seen.has(o)&&(G.mode!=='royale'||royaleCanTarget(o)));
    cur=nexts.sort((a,b)=>Math.hypot(a.x-from.x,a.z-from.z)-Math.hypot(b.x-from.x,b.z-from.z))[0]||null;
  }
  if(surge){
    ringFx(e.x,e.z,0xffcf54,.3,2.8,.38,.92);
    popNum(e.x,3.0,e.z,'surge!','dot','#ffcf54');
    shake=Math.max(shake,.22);sfx('nova');
  }else{
    rkGainStatic(1);
    sfx('spark');
  }
}

function rkSpawnWire(a,b,dur){
  const g=rkWireGroup(a,b);
  ringFx(a.x,a.z,0xffcf54,.2,1.2,.35,.8);
  ringFx(b.x,b.z,0xffcf54,.2,1.2,.35,.8);
  RK.wires.push({g,a,b,t:0,dur,tick:0});
}

function rkSpawnCage(){
  const g=rkCageGroup();
  g.position.set(P.x,0,P.z);
  RK.cages.push({g,t:0,dur:RK_CFG.cageDur,tick:0});
  ringFx(P.x,P.z,0x94faff,.4,RK_CFG.cageR,.4,.92);
  ringFx(P.x,P.z,0xffcf54,.2,3.4,.35,.85);
}

function rookCast(k){
  if(!rookActive()||G.title||G.paused||!P.alive||P.hurtT>0||heroLocked()||rookLocked()||P.roll>0)return;
  if(k==='tripwire'){
    if((P.acd.tripwire||0)>0)return;
    const t=rkTarget(10.5),face=t?Math.atan2(t.x-P.x,t.z-P.z):P.face;
    P.face=face;
    const dx=Math.sin(face),dz=Math.cos(face);
    const cx=t?t.x:P.x+dx*4.6,cz=t?t.z:P.z+dz*4.6;
    const a={x:clamp(cx-4.2*dz,-ARENA+1,ARENA-1),z:clamp(cz+4.2*dx,-ARENA+1,ARENA-1)};
    const b={x:clamp(cx+4.2*dz,-ARENA+1,ARENA-1),z:clamp(cz-4.2*dx,-ARENA+1,ARENA-1)};
    const cd=ACD.tripwire()*CDM();P.acd.tripwire=cd;P.acdMax=P.acdMax||{};P.acdMax.tripwire=cd;
    RK.pose=.42;
    rkSpawnWire(a,b,4.2);
    sfx('spark');
    return;
  }
  if(k==='railrush'){
    if((P.acd.railrush||0)>0)return;
    const t=rkTarget(10.5),face=t?Math.atan2(t.x-P.x,t.z-P.z):P.face;
    P.face=face;
    const dx=Math.sin(face),dz=Math.cos(face);
    const dist=t?Math.min(9.2,Math.hypot(t.x-P.x,t.z-P.z)+3.0):7.5;
    /* walk forward in small steps so royale walls stop the dash cleanly */
    let ex=P.x,ez=P.z;
    const steps=16;
    for(let s=1;s<=steps;s++){
      const nx=clamp(P.x+dx*dist*s/steps,-ARENA+1,ARENA-1),nz=clamp(P.z+dz*dist*s/steps,-ARENA+1,ARENA-1);
      if(G.mode==='royale'&&royalePointInWall(nx,nz,.55))break;
      ex=nx;ez=nz;
    }
    const cd=ACD.railrush()*CDM();P.acd.railrush=cd;P.acdMax=P.acdMax||{};P.acdMax.railrush=cd;
    RK.dash={a:{x:P.x,z:P.z},b:{x:ex,z:ez},t:0,dur:.24,hit:new Set(),ghostT:0};
    P.inv=Math.max(P.inv,.42);RK.pose=.38;
    sfx('roll');sfx('spark');
    return;
  }
  if(k==='ult'){
    if(P.charge<1||RK.cine)return;
    P.charge=0;P.atkT=-1;
    P.inv=Math.max(P.inv,1.25);
    P.lockT=Math.max(P.lockT||0,RK_CFG.cineCharge+.22);
    /* build 6 rising charge pylons + glowing floor ring for the cinematic */
    const A=rkAssets(),pre=new THREE.Group();
    pre.position.set(P.x,0,P.z);
    const ring=rkPart(pre,A.ring,A.iceM.clone(),0,.08,0,1.6,1.6,1);ring.rotation.x=-Math.PI/2;
    const pylons=[];
    for(let i=0;i<6;i++){
      const ang=i*Math.PI*2/6;
      const py=rkPart(pre,A.shard,i%2?A.brass:A.volt,Math.sin(ang)*2.4,.1,Math.cos(ang)*2.4,.18,.65,.18,0,.05);
      pylons.push({m:py,a:ang});
    }
    scene.add(pre);
    RK.cine={t:0,fired:false,face:P.face,pre,ring,pylons,zapT:0,oldNoAttack:G.noAttack};
    G.noAttack=true;
    cinBars(true);
    if(!rkMotion.matches)rkVig(true);
    sfx('rumble');sfx('spark');
  }
}

function rkEndCine(){
  const c=RK.cine;if(!c)return;
  if(c.cp)RK.camOut={cp:c.cp.clone(),cl:c.cl.clone(),cf:c.cf||30,t:0};
  rkDispose(c.pre);
  G.noAttack=c.oldNoAttack;
  RK.cine=null;
  cinBars(false);
  rkVig(false);
}

function rkDeploy(c){
  c.fired=true;
  rkDispose(c.pre);c.pre=null;
  rkSpawnCage();
  RK.static=RK_CFG.staticMax;RK.staticT=RK_CFG.staticDur; /* Overclock immediately supercharges Rook */
  const fl=$('flash');if(fl)fl.animate([{opacity:.34,background:'#dffeff'},{opacity:0,background:'#dffeff'}],{duration:340});
  shake=Math.max(shake,.55);
  if(!MP.on)G.slowmo=Math.max(G.slowmo||0,.20);
  sfx('levelUp');sfx('slam');sfx('nova');
  popNum(P.x,3.1,P.z,'overclock!','dot','#ffcf54');
}

function rookReset(){
  if(RK.cine)rkEndCine();
  RK.camOut=null;RK.dash=null;RK.pose=0;RK.static=0;RK.staticT=0;
  for(const f of RK.fx)rkDispose(f.g);RK.fx=[];
  for(const w of RK.wires)rkDispose(w.g);RK.wires=[];
  for(const c of RK.cages)rkDispose(c.g);RK.cages=[];
}

function rookTick(dt,raw,t){
  if(G.title){if(RK.cine||RK.wires.length||RK.cages.length||RK.fx.length)rookReset();return}
  RK.pose=Math.max(0,RK.pose-raw);
  if(RK.static>0){RK.staticT-=dt;if(RK.staticT<=0)RK.static=0}

  /* tick Rail Rush dash */
  if(RK.dash){
    const d=RK.dash;d.t+=dt;const u=clamp(d.t/d.dur);
    P.x=d.a.x+(d.b.x-d.a.x)*u;P.z=d.a.z+(d.b.z-d.a.z)*u;
    if(G.mode==='royale')royaleCollide(P,.55);
    if((d.ghostT-=raw)<=0){d.ghostT=.055;afterimage();trail(P.x,1.1,P.z,'water',.35,1.4)}
    for(const e of rkNear(P,1.5)){
      if(d.hit.has(e))continue;d.hit.add(e);
      hitEnemy(e,46,{x:d.a.x,z:d.a.z,kb:4,el:'water',kind:'skill'});
      rkZap(P,e,true);rkGainStatic(1);
    }
    if(u>=1){
      rkSpawnWire(d.a,{x:P.x,z:P.z},3.0);
      RK.dash=null;
    }
  }

  /* tick crackling zap effects */
  for(let i=RK.fx.length-1;i>=0;i--){
    const f=RK.fx[i];f.t+=dt;f.fn(Math.min(f.t,f.life),dt,f.g);
    if(f.t>=f.life){rkDispose(f.g);RK.fx.splice(i,1)}
  }

  /* tick Tripwire / electrified rails */
  for(let i=RK.wires.length-1;i>=0;i--){
    const w=RK.wires[i];w.t+=dt;
    w.g.scale.y=Math.max(.001,Math.min(1,w.t*8,(w.dur-w.t)*6));
    w.tick-=dt;
    if(w.tick<=0&&w.t<w.dur-.1){
      w.tick+=.32;
      const dx=w.b.x-w.a.x,dz=w.b.z-w.a.z,len=dx*dx+dz*dz||1;
      for(const e of enemies.slice()){
        if(!rkLive(e))continue;
        const u=clamp(((e.x-w.a.x)*dx+(e.z-w.a.z)*dz)/len);
        const px=w.a.x+dx*u,pz=w.a.z+dz*u;
        if(Math.hypot(e.x-px,e.z-pz)<1.05+(e.T?e.T.r:.6)){
          if(!(G.mode==='royale'&&brInvul(e)))e.root=Math.max(e.root||0,.45);
          hitEnemy(e,18,{x:px,z:pz,kb:0,el:'water',kind:'skill',acc:1});
          rkZap({x:px,z:pz},e);
          rkGainStatic(1);
        }
      }
    }
    if(w.t>=w.dur){rkDispose(w.g);RK.wires.splice(i,1)}
  }

  /* tick Overclock rotating electric cage */
  for(let i=RK.cages.length-1;i>=0;i--){
    const c=RK.cages[i];c.t+=dt;
    const r=Math.max(.01,Math.min(1,c.t*3.2,(c.dur-c.t)*3)*RK_CFG.cageR);
    c.g.position.set(P.x,0,P.z);
    c.g.rotation.y=c.t*2.2;
    c.g.scale.set(r,1,r);
    c.tick-=dt;
    if(c.tick<=0&&c.t<c.dur-.1){
      c.tick+=.18;
      for(const e of rkNear(P,r)){
        const dist=Math.hypot(e.x-P.x,e.z-P.z);
        const a=Math.atan2(e.x-P.x,e.z-P.z)-c.g.rotation.y;
        if(Math.abs(Math.sin(3*a))*dist<2.6+(e.T?e.T.r:.6)||dist>r-.8){
          hitEnemy(e,19,{x:P.x,z:P.z,kb:1.2,el:'water',kind:'skill',ult:true,acc:1});
          if(Math.random()<.3)rkZap(P,e,true);
        }
      }
    }
    if(c.t>=c.dur){rkDispose(c.g);RK.cages.splice(i,1)}
  }

  /* tick Overclock ultimate cinematic */
  if(RK.cine){
    const c=RK.cine;
    if(!P.alive){rkEndCine();return}
    c.t+=raw;P.inv=Math.max(P.inv,.3);P.atkT=-1;
    const ch=clamp(c.t/RK_CFG.cineCharge);
    if(c.pre){
      c.pre.position.set(P.x,0,P.z);
      c.pre.rotation.y=c.t*3.2;
      c.ring.scale.setScalar(1.4+ch*3.4);
      for(const py of c.pylons){
        const rad=2.1+ch*2.5;
        py.m.position.set(Math.sin(py.a)*rad,.35+ch*.85,Math.cos(py.a)*rad);
        py.m.scale.set(.18,.65+ch*.5,.18);
      }
      if((c.zapT-=raw)<=0){
        c.zapT=.11;
        const a=rnd(0,Math.PI*2),rad=1.6+ch*2.0;
        rkZap(P,{x:P.x+Math.sin(a)*rad,z:P.z+Math.cos(a)*rad},Math.random()<.5);
      }
    }
    if(!c.fired&&c.t>=RK_CFG.cineCharge)rkDeploy(c);
    if(c.t>=RK_CFG.cineTotal)rkEndCine();
  }
}

function rookPose(dt,raw,t,moving){
  if(!rookActive()||(typeof VIC!=='undefined'&&VIC.on))return;
  if(!P.alive||P.hurtT>0||P.roll>0)return;
  if(RK.cine){
    const c=RK.cine,ch=clamp(c.t/RK_CFG.cineCharge),rel=c.fired?clamp((c.t-RK_CFG.cineCharge)/.24):0;
    hero.g.rotation.y=c.face;
    if(!c.fired){
      /* wide athletic stance, smashing twin Tesla gauntlets together in front of chest */
      const slam=easeOut(ch);
      hips.position.y=HIPY-.18*slam;
      legs[0].rotation.set(-.35*slam,0,-.28*slam);legs[1].rotation.set(-.35*slam,0,.28*slam);
      knees[0].rotation.x=.65*slam;knees[1].rotation.x=.65*slam;
      spine.rotation.set(.28*slam,0,Math.sin(c.t*42)*.03*ch);
      armL.rotation.set(-1.35*slam,0,.45*slam);elL.rotation.set(-.85*slam,0,0);
      armR.rotation.set(-1.35*slam,0,-.45*slam);elR.rotation.set(-.85*slam,0,0);
    }else{
      /* arms blast wide open as the electric cage snaps out */
      const open=easeOut(rel);
      hips.position.y=HIPY-.14*(1-open);
      spine.rotation.set(.24-open*.48,0,0);
      armL.rotation.set(-1.1+open*.85,0,-1.55*open);elL.rotation.set(-.2,0,0);
      armR.rotation.set(-1.1+open*.85,0,1.55*open);elR.rotation.set(-.2,0,0);
    }
    return;
  }
  if(RK.dash){
    spine.rotation.x=.62;neck.rotation.x=-.32;
    armR.rotation.set(-1.4,0,.25);elR.rotation.set(-.2,0,0);
    armL.rotation.set(.75,0,-.3);elL.rotation.set(-.4,0,0);
    return;
  }
  const swing=Math.sin(Math.PI*clamp(RK.pose/.28));
  armR.rotation.set(-.58-swing*1.05,0,.18);elR.rotation.set(-.72,0,0);
  armL.rotation.set(-.78+swing*.58,0,-.18);elL.rotation.set(-.72,0,0);
}

function rookCam(LK,dt){
  if(!rookActive()||G.title||G.bossIntro?.lair||VIC.on)return;
  const o=RK.camOut;
  if(o){
    o.t+=dt;const w=1-cEase(o.t/.46);
    if(w<=0){RK.camOut=null;if(Math.abs(camera.fov-30)>.05){camera.fov=30;camera.updateProjectionMatrix()}return}
    camera.position.lerp(o.cp,w);LK.lerp(o.cl,w);
    const f=cLerp(30,o.cf,w);if(Math.abs(camera.fov-f)>.01){camera.fov=f;camera.updateProjectionMatrix()}
    camera.lookAt(LK);return;
  }
  const c=RK.cine;if(!c||rkMotion.matches)return;
  const t=c.t,ch=clamp(t/RK_CFG.cineCharge);
  let targetPos,targetLook,fov;
  if(!c.fired){
    /* dramatic low heroic push-in on the open camera side onto Rook slamming his Tesla gauntlets together */
    const ang=YAW+.50-ch*.50;
    targetPos=rkView.set(P.x+Math.sin(ang)*(9.0-ch*1.1),2.5+.4*ch,P.z+Math.cos(ang)*(9.0-ch*1.1));
    targetLook=rkLook.set(P.x,1.25,P.z);
    fov=30-3*ease(ch);
  }else{
    /* dynamic whip-back high angle framing the spinning 6-pillar Overclock cage */
    const k=clamp((t-RK_CFG.cineCharge)/(RK_CFG.cineTotal-RK_CFG.cineCharge));
    targetPos=rkView.set(P.x+Math.sin(YAW)*(14.5+k*1.5),10.8+k*1.2,P.z+Math.cos(YAW)*(14.5+k*1.5));
    targetLook=rkLook.set(P.x,1.0,P.z);
    fov=32;
  }
  const damp=1-Math.exp(-9*dt);
  if(!c.cp){c.cp=camera.position.clone();c.cl=LK.clone();c.cf=30}
  c.cp.lerp(targetPos,damp);c.cl.lerp(targetLook,damp);c.cf+=(fov-c.cf)*damp;
  const w=cEase(t/.22);
  camera.position.lerp(c.cp,w);LK.lerp(c.cl,w);
  const nf=cLerp(30,c.cf,w);if(Math.abs(camera.fov-nf)>.01){camera.fov=nf;camera.updateProjectionMatrix()}
  camera.lookAt(LK);
}
