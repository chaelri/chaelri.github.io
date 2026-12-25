'use strict';
/* ================= Rook: Arc Engineer (Electric DPS + Circuit Combos) =================
   Basic   : Live Wire — crackling chain lightning (light poke, jumps to 3 foes) that builds Static.
   Passive : Static Charge — hits build Static (up to 5 stacks, 3.5s decay) granting +4% speed & +4% dmg each;
             at 5 stacks, the next Live Wire unleashes Surge! (+50% dmg, gold ring, 0.4s micro-stun).
   E       : Tripwire — deploy twin Tesla pylons with live wires that shock, root (0.35s), and mark foes Conductive (3s).
   R       : Rail Rush — light standalone dash leaving a live rail; dashing through a Conductive foe triggers
             SHORT CIRCUIT! (x2.1 burst + 0.7s stun + hit-stop + +2 Static!).
   F (Ult) : Overclock — 3-beat cinematic gauntlet slam where 6 giant Tesla pylons DROP FROM THE SKY with vertical
             lightning pillars, snapping into a spinning hexagonal Overclock laser cage (+55% OVERDRIVE on Conductive foes!). */

const RK_CFG={
  tripCD:6.5,railCD:8.5,
  range:8.2,autoCD:.6,chainR:3.8,
  staticMax:5,staticDur:3.5,staticSpd:.04,staticDmg:.04,
  condDur:3.2,wireHold:.5, /* the wire holds you once, on the first touch; after that it only burns */
  cageDur:4.6,cageR:4.4,
  cineCharge:.76,cineTotal:1.95,
};

UPS.tripwire=['tripwire','drop twin tesla pylons that root and mark foes conductive for short circuit combos',1,1,3,1];
UPS.railrush=['rail rush','dash leaving a live rail; hitting conductive foes triggers short circuit burst! passive: static surge',1,1,3,1];
ACI.tripwire='<path d="M4 21V6L7 3V21ZM17 21V6L20 3V21ZM7 13H10L13 8L11 16L15 12H17"/>';
ACI.railrush='<path d="M2 7H10L7 3L21 12L7 21L10 17H2M3 12H14"/>';
ACD.tripwire=()=>RK_CFG.tripCD;
ACD.railrush=()=>RK_CFG.railCD;
CLS_ONLY.tripwire='rook';
CLS_ONLY.railrush='rook';

const RK={
  pose:0,static:0,staticT:0,dash:null,
  cine:null,camOut:null,
  fx:[],wires:[],cages:[],rigs:new Map(),selfRig:null,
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
    hex:new THREE.RingGeometry(.90,1,6),
    pillar:new THREE.CylinderGeometry(.22,.55,1,8,1,true),
    steel:gem('#5c638c','#131736',.95),
    brass:gem('#ffdd71','#ae4615',1.2),
    volt:gem('#b8ffff','#0096d6',1.4),
    iceM:new THREE.MeshBasicMaterial({color:0x94faff,toneMapped:false}),
    goldM:new THREE.MeshBasicMaterial({color:0xffcf54,toneMapped:false}),
    whiteM:new THREE.MeshBasicMaterial({color:0xffffff,toneMapped:false}),
    boltBeamM:new THREE.MeshBasicMaterial({color:0x94faff,transparent:true,opacity:.85,blending:THREE.AdditiveBlending,depthWrite:false,side:THREE.DoubleSide,toneMapped:false}),
    goldBeamM:new THREE.MeshBasicMaterial({color:0xffdf6b,transparent:true,opacity:.78,blending:THREE.AdditiveBlending,depthWrite:false,side:THREE.DoubleSide,toneMapped:false}),
    gridM:new THREE.MeshBasicMaterial({color:0x4ce4ff,transparent:true,opacity:.55,depthWrite:false,side:THREE.DoubleSide,toneMapped:false}),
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

/* sky-to-ground vertical lightning strike bolt (for Overclock pylon drop & Overdrive combo hits!) */
function rkSkyBolt(x,z,gold=false){
  const A=rkAssets(),g=new THREE.Group();
  g.position.set(x,0,z);
  const col=rkPart(g,A.pillar,(gold?A.goldBeamM:A.boltBeamM).clone(),0,8,0,.52,16,.52);
  let prev={x:0,y:15,z:0};
  for(let i=1;i<=6;i++){
    const j=i===6?0:.42;
    const p={x:rnd(-j,j),y:15*(1-i/6),z:rnd(-j,j)};
    rkBeam(g,prev,p,.14,i%2?A.whiteM:(gold?A.goldM:A.iceM));
    prev=p;
  }
  scene.add(g);
  RK.fx.push({g,t:0,life:.42,fn:(t,dt,o)=>{
    const k=clamp(t/.42),fade=1-ease(k);
    col.material.opacity=.85*fade;col.scale.x=col.scale.z=.52*(1+.6*k);
    for(let i=1;i<o.children.length;i++){o.children[i].scale.x=o.children[i].scale.y=.14*fade}
  }});
  ringFx(x,z,gold?0xffcf54:0x94faff,.2,2.1,.35,.92);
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

/* upgraded Overclock rotating 6-pillar electric cage: sky-drop animation + hex floor grid + upper/lower beams */
function rkCageGroup(){
  const A=rkAssets(),g=new THREE.Group();
  const hex1=rkPart(g,A.hex,A.gridM.clone(),0,.07,0,1.02,1.02,1);hex1.rotation.x=-Math.PI/2;
  const hex2=rkPart(g,A.hex,A.goldBeamM.clone(),0,.09,0,.56,.56,1);hex2.rotation.x=-Math.PI/2;
  const pts=Array.from({length:6},(_,i)=>({x:Math.sin(i*Math.PI*2/6),y:.56,z:Math.cos(i*Math.PI*2/6)}));
  const pylons=[],beams=[];
  pts.forEach((p,i)=>{
    const py=new THREE.Group();
    py.position.set(p.x,0,p.z);
    rkPart(py,A.drum,A.steel,0,.55,0,.065,1.1,.065,0,.045);
    rkPart(py,A.drum,A.brass,0,.85,0,.078,.14,.078,0,0);
    rkPart(py,A.shard,i%2?A.brass:A.volt,0,1.32,0,.095,.56,.095,0,.045);
    g.add(py);pylons.push({g:py,p,slammed:false});
    const next=pts[(i+1)%6];
    beams.push(rkBeam(g,{x:p.x,y:.35,z:p.z},{x:next.x,y:.35,z:next.z},.034,A.iceM));
    beams.push(rkBeam(g,{x:p.x,y:.95,z:p.z},{x:next.x,y:.95,z:next.z},.042,A.goldM));
    beams.push(rkBeam(g,{x:p.x,y:.64,z:p.z},{x:0,y:.64,z:0},.038,i%2?A.goldM:A.whiteM));
  });
  beams.forEach(m=>m.visible=false);
  g.userData={pylons,beams,hex1,hex2};
  scene.add(g);
  return g;
}

function rkAnimateCage(g,t,dur,cx,cz,rMax,showBolts){
  const u=g.userData,dropT=.24;
  const r=Math.max(.01,Math.min(1,(dur-t)*3)*rMax);
  g.position.set(cx,0,cz);
  g.rotation.y=t<dropT?0:(t-dropT)*2.35;
  g.scale.set(r,1,r);
  if(u&&u.pylons){
    for(let i=0;i<u.pylons.length;i++){
      const py=u.pylons[i],delay=i*.028,k=clamp((t-delay)/.16);
      py.g.position.y=14*(1-easeOut(k));
      if(k>=1&&!py.slammed){
        py.slammed=true;
        if(showBolts){
          const wx=cx+py.p.x*r,wz=cz+py.p.z*r;
          rkSkyBolt(wx,wz,i%2===0);
          sfx('rkPylon');
        }
      }
    }
    const gridOn=t>=dropT;
    for(const m of u.beams)m.visible=gridOn;
    if(u.hex1)u.hex1.visible=gridOn;
    if(u.hex2)u.hex2.visible=gridOn;
  }
  return r;
}

function rkDispose(g){
  if(!g)return;
  const A=RK_G;
  scene.remove(g);
  g.traverse?.(o=>{
    if(!o.isMesh)return;
    if(A&&o.geometry&&o.geometry!==A.shard&&o.geometry!==A.box&&o.geometry!==A.drum&&o.geometry!==A.ring&&o.geometry!==A.hex&&o.geometry!==A.pillar&&!HG.has(o.geometry))o.geometry.dispose?.();
    if(o.material&&o.material!==OL_BLACK&&o.material!==OL_RED&&(!A||(o.material!==A.steel&&o.material!==A.brass&&o.material!==A.volt&&o.material!==A.iceM&&o.material!==A.goldM&&o.material!==A.whiteM&&o.material!==A.boltBeamM&&o.material!==A.goldBeamM&&o.material!==A.gridM)))o.material.dispose?.();
  });
}

function rkVig(on){
  if(!RK.vig){
    const v=document.createElement('div');v.id='rkvig';
    v.style.cssText='position:fixed;inset:0;pointer-events:none;z-index:29;opacity:0;background:radial-gradient(ellipse at center,rgba(0,0,0,0) 36%,rgba(10,32,64,.74) 100%)';
    document.body.appendChild(v);RK.vig=v;
  }
  RK.vig.animate([{opacity:on?0:1},{opacity:on?1:0}],{duration:on?220:420,fill:'forwards',easing:'ease-out'});
}

function rkBanner(text){
  const n=$('cinT');if(!n||rkMotion.matches)return;
  n.textContent=text;n.style.color='#c4f6ff';
  n.getAnimations().forEach(a=>a.cancel());
  n.animate([{opacity:0,letterSpacing:'.55em'},{opacity:1,letterSpacing:'.22em',offset:.2},{opacity:1,offset:.72},{opacity:0}],{duration:1400,easing:'ease-out'});
}

function rookActive(){return (G.mode==='royale'&&G.cls==='rook'||!G.title&&G.cls==='rook'&&!TEAM.enabled)&&!G.demo}
function rookLocked(){return !!(RK.cine&&RK.cine.t<RK_CFG.cineCharge+.30)||!!RK.dash}
function rookSlow(){return RK.cine&&RK.cine.t<RK_CFG.cineCharge+.14&&!rkMotion.matches?.32:1}
function rookSpeed(){return rookActive()&&RK.static>0?1+RK.static*RK_CFG.staticSpd:1}
function rookDmg(){return rookActive()&&RK.static>0?1+RK.static*RK_CFG.staticDmg:1}

function rkLive(e){return e&&!e.isRock&&e.state!=='spawn'&&e.state!=='dead'&&e.hp>0}
function rkNear(p,r){return enemies.filter(e=>rkLive(e)&&Math.hypot(e.x-p.x,e.z-p.z)<=r+(e.T?e.T.r:.6))}
function rkMarkCond(e,dur=RK_CFG.condDur){
  if(!rkLive(e))return;
  const was=rkIsCond(e);
  e.rkCond=Math.max(e.rkCond||0,G.time+dur);
  if(!was&&G.time-(e.rkCondPop||-9)>1.2){
    e.rkCondPop=G.time;
    popNum(e.x,(e.T?e.T.size:1.2)*1.2+1.0,e.z,'conductive','say','#ffdf6b');
    sfx('rkCond');
    ringFx(e.x,e.z,0x94faff,.2,1.6,.28,.85);
  }
}
function rkIsCond(e){return !!(e&&(e.rkCond>G.time||(e.brCond&&e.brCond.until>G.time)))}

function rkShock(e,dur=.65,gold=false){
  if(!rkLive(e))return;
  const was=(e.rkShock||0)>0;
  e.rkShock=Math.max(e.rkShock||0,dur);
  e.rkShockGold=!!(gold||(was&&e.rkShockGold));
  e.shakeT=Math.max(e.shakeT||0,Math.min(dur,.45));
  if(e.flash)e.flash.value=Math.max(e.flash.value,.85);
  if(e.isBot&&typeof brTint==='function')brTint(e,gold?0xffdf6b:0x8ef7ff,.65);
  if((gold||!was)&&G.time-(e.rkShockPop||-9)>(gold?.8:1.5)){
    e.rkShockPop=G.time;
    popNum(e.x,(e.T?e.T.size:1.2)*1.2+2.15,e.z,gold?'overloaded!':'shocked!','say',gold?'#ffdf6b':'#94faff');
  }
}

const RK_Z=new THREE.Vector3(0,0,1),RK_DIR=new THREE.Vector3();
function rkSetSeg(m,a,b,w){
  m.position.set((a.x+b.x)/2,(a.y+b.y)/2,(a.z+b.z)/2);
  RK_DIR.set(b.x-a.x,b.y-a.y,b.z-a.z);
  const len=RK_DIR.length()||.001;
  m.scale.set(w,w,len);
  RK_DIR.multiplyScalar(1/len);
  m.quaternion.setFromUnitVectors(RK_Z,RK_DIR);
}

function rkStatusRig(parent,h,rad){
  const A=rkAssets(),g=new THREE.Group();
  /* Conductive: spinning cyan floor hex + angled gold-cyan waist hex + 3 orbiting spark nodes + badge */
  const condG=new THREE.Group();condG.visible=false;g.add(condG);
  const hexF=rkPart(condG,A.hex,A.gridM.clone(),0,.08,0,rad*1.75,rad*1.75,1);hexF.rotation.x=-Math.PI/2;
  const hexW=rkPart(condG,A.hex,A.goldBeamM.clone(),0,h*.62,0,rad*1.38,rad*1.38,1);hexW.rotation.set(-Math.PI/2+.26,0,0);
  const nodes=[];
  for(let i=0;i<3;i++){
    nodes.push(rkPart(condG,A.shard,i%2?A.volt:A.brass,0,h*.62,0,.20,.34,.20,0,.05));
  }
  const badge=rkPart(condG,A.shard,A.goldM,0,h+1.45,0,.18,.32,.18,0,.05);
  /* Shocked ("nakuryente"): 5 bold jagged lightning arcs snapping around & outward off the body + crackling electric ring */
  const shockG=new THREE.Group();shockG.visible=false;g.add(shockG);
  const foot=rkPart(shockG,A.ring,A.boltBeamM.clone(),0,.12,0,rad*1.65,rad*1.65,1);foot.rotation.x=-Math.PI/2;
  const segs=[];
  for(let i=0;i<15;i++){
    segs.push(rkPart(shockG,A.box,i%3===1?A.whiteM:A.iceM,0,h*.5,0,.10,.10,.5,0,.035));
  }
  parent.add(g);
  return{g,parent,condG,hexF,hexW,nodes,badge,shockG,foot,segs,h,rad,arcT:0,spT:0};
}

function rkAnimRig(rig,cond,shock,gold,t,dt,wx,wz){
  const A=rkAssets();
  rig.condG.visible=cond;
  if(cond){
    rig.hexF.rotation.z=t*2.4;
    rig.hexW.rotation.z=-t*3.8;
    const p=1+.09*Math.sin(t*8);
    rig.hexW.scale.set(rig.rad*1.38*p,rig.rad*1.38*p,1);
    for(let i=0;i<rig.nodes.length;i++){
      const a=t*4.5+i*Math.PI*2/3;
      rig.nodes[i].position.set(Math.sin(a)*rig.rad*1.36,rig.h*.62+Math.sin(t*7+i*2)*.18,Math.cos(a)*rig.rad*1.36);
      rig.nodes[i].rotation.set(t*5,a,t*4);
    }
    rig.badge.rotation.y=t*5;
    rig.badge.position.y=rig.h+1.45+.09*Math.sin(t*8);
  }
  rig.shockG.visible=shock;
  if(shock){
    rig.foot.rotation.z=-t*14;
    const fp=1+.24*Math.sin(t*45);
    rig.foot.scale.set(rig.rad*1.65*fp,rig.rad*1.65*fp,1);
    rig.foot.material.color.setHex(gold?0xffdf6b:0x94faff);
    rig.foot.material.opacity=.55+.42*Math.abs(Math.sin(t*38));
    rig.arcT-=dt;
    if(rig.arcT<=0){
      rig.arcT=.055;
      const r=rig.rad*1.32,h=rig.h;
      for(let b=0;b<5;b++){
        const fork=b>=3;
        const a0=rnd(0,Math.PI*2),a1=fork?a0+rnd(-.4,.4):a0+rnd(1.3,2.7);
        const r0=fork?rig.rad*.55:r,r1=fork?rig.rad*2.05:r;
        const y0=fork?rnd(h*.35,h*.95):rnd(.18,h*.55),y1=fork?rnd(h*.6,h+0.78):rnd(h*.55,h+0.68);
        const p0={x:Math.sin(a0)*r0,y:y0,z:Math.cos(a0)*r0};
        const p3={x:Math.sin(a1)*r1,y:y1,z:Math.cos(a1)*r1};
        const p1={x:p0.x+(p3.x-p0.x)*.35+rnd(-.42,.42),y:y0+(y1-y0)*.35+rnd(-.32,.32),z:p0.z+(p3.z-p0.z)*.35+rnd(-.42,.42)};
        const p2={x:p0.x+(p3.x-p0.x)*.70+rnd(-.42,.42),y:y0+(y1-y0)*.70+rnd(-.32,.32),z:p0.z+(p3.z-p0.z)*.70+rnd(-.42,.42)};
        const w=gold?.115:.095,pts=[p0,p1,p2,p3];
        for(let s=0;s<3;s++){
          const m=rig.segs[b*3+s];
          m.material=s===1?A.whiteM:(gold?A.goldM:A.iceM);
          rkSetSeg(m,pts[s],pts[s+1],w);
        }
      }
    }
    rig.spT-=dt;
    if(rig.spT<=0){
      rig.spT=.07;
      trail(wx+rnd(-rig.rad*1.2,rig.rad*1.2),rnd(.25,rig.h+.55),wz+rnd(-rig.rad*1.2,rig.rad*1.2),gold?'gold':'water',.36,gold?1.65:1.35);
    }
  }
}

function rkDropRig(rig){
  if(!rig)return;
  if(rig.parent)rig.parent.remove(rig.g);
  rkDispose(rig.g);
}

function rkSelfCond(dur=RK_CFG.condDur){
  if(!P.alive||G.title)return;
  const was=(P.cond||0)>0;
  P.cond=Math.max(P.cond||0,dur);
  if(!RK.selfRig&&hero&&hero.g)RK.selfRig=rkStatusRig(hero.g,1.55,.78);
  if(!was){
    popNum(P.x,2.35,P.z,'conductive','say','#ffdf6b');
    sfx('rkCond');
    ringFx(P.x,P.z,0x94faff,.22,1.6,.28,.85);
  }
}

function rkSelfShock(dur=.68,gold=false){
  if(!P.alive||G.title)return;
  const was=(P.shock||0)>0;
  P.shock=Math.max(P.shock||0,dur);
  P.shockGold=!!(gold||(was&&P.shockGold));
  if(!RK.selfRig&&hero&&hero.g)RK.selfRig=rkStatusRig(hero.g,1.55,.78);
  if(gold||!was){
    popNum(P.x,3.35,P.z,gold?'overloaded!':'shocked!','say',gold?'#ffdf6b':'#94faff');
    ringFx(P.x,P.z,gold?0xffcf54:0x94faff,.25,1.85,.3,.9);
    for(let i=0;i<(gold?8:5);i++)trail(P.x+rnd(-.65,.65),rnd(.35,2.0),P.z+rnd(-.65,.65),gold?'gold':'water',.38,1.5);
    sfx(gold?'rkOverload':'rkShock');
  }
  const el=window.shockV;
  if(el){
    el.style.display='block';
    el.animate([{opacity:.95},{opacity:.42}],{duration:260,easing:'ease-out',fill:'forwards'});
  }
}

function rkClearSelf(){
  P.shock=0;P.shockGold=false;P.cond=0;
  if(RK.selfRig){rkDropRig(RK.selfRig);RK.selfRig=null}
  if(window.shockV)window.shockV.style.display='none';
}

function rkGainStatic(n=1){
  if(!rookActive())return;
  const prev=RK.static;
  RK.static=Math.min(RK_CFG.staticMax,RK.static+n);
  RK.staticT=RK_CFG.staticDur;
  if(RK.static>prev)sfx('rkStatic');
  if(RK.static===RK_CFG.staticMax&&prev<RK_CFG.staticMax){
    popNum(P.x,2.9,P.z,'overcharged!','dot','#ffcf54');
    ringFx(P.x,P.z,0xffcf54,.25,1.8,.32,.8);
  }else if(RK.static===3&&prev<3){
    popNum(P.x,2.7,P.z,'static 3','dot','#94faff');
  }
}

/* ---- Player combat: Live Wire, Tripwire, Rail Rush (Short Circuit combo!), Overclock ---- */
function rkTarget(maxR=9.8){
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
    rkZap(P,e,surge);hitRock(e,surge?28:16);sfx(surge?'rkSurge':'rkZap');return;
  }
  const seen=new Set();let from=P,cur=e;
  while(cur&&seen.size<3){
    seen.add(cur);
    rkZap(from,cur,surge);
    /* light standalone poke; rewards Surge + Tripwire -> Rail Rush / Overclock combos */
    const condMult=rkIsCond(cur)?1.2:1;
    const dmg=(seen.size===1?15:9)*(surge?1.5:1)*condMult;
    hitEnemy(cur,dmg,{x:from.x,z:from.z,kb:surge?3.2:.9,el:'water',kind:'skill',basic:true});
    rkShock(cur,surge?1.15:.62,surge);
    if(surge&&rkLive(cur)&&!(G.mode==='royale'&&brInvul(cur)))cur.stun=Math.max(cur.stun||0,.4);
    from=cur;
    const nexts=rkNear(from,RK_CFG.chainR).filter(o=>!seen.has(o)&&(G.mode!=='royale'||royaleCanTarget(o)));
    cur=nexts.sort((a,b)=>Math.hypot(a.x-from.x,a.z-from.z)-Math.hypot(b.x-from.x,b.z-from.z))[0]||null;
  }
  if(surge){
    ringFx(e.x,e.z,0xffcf54,.3,2.5,.36,.92);
    popNum(e.x,3.0,e.z,'surge!','say','#ffcf54');
    shake=Math.max(shake,.2);sfx('rkSurge');
  }else{
    rkGainStatic(1);
    sfx('rkZap');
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
  RK.cages.push({g,t:0,dur:RK_CFG.cageDur,tick:.24});
  ringFx(P.x,P.z,0x94faff,.4,RK_CFG.cageR*1.25,.5,.95);
  ringFx(P.x,P.z,0xffcf54,.25,RK_CFG.cageR*.8,.4,.9);
}

function rookCast(k){
  if(!rookActive()||G.title||G.paused||!P.alive||P.hurtT>0||heroLocked()||rookLocked()||P.roll>0)return;
  if(k==='tripwire'){
    if((P.acd.tripwire||0)>0)return;
    const t=rkTarget(10),face=t?Math.atan2(t.x-P.x,t.z-P.z):P.face;
    P.face=face;
    const dx=Math.sin(face),dz=Math.cos(face);
    const cx=t?t.x:P.x+dx*4.5,cz=t?t.z:P.z+dz*4.5;
    const a={x:clamp(cx-4.0*dz,-ARENA+1,ARENA-1),z:clamp(cz+4.0*dx,-ARENA+1,ARENA-1)};
    const b={x:clamp(cx+4.0*dz,-ARENA+1,ARENA-1),z:clamp(cz-4.0*dx,-ARENA+1,ARENA-1)};
    const cd=ACD.tripwire()*CDM();P.acd.tripwire=cd;P.acdMax=P.acdMax||{};P.acdMax.tripwire=cd;
    RK.pose=.42;
    rkSpawnWire(a,b,4.0);
    sfx('rkTrip');
    return;
  }
  if(varBase(k)==='railrush'){
    const second=RK.two>0&&(k===RK.twoKey||k==='railrush');
    const cdKey=second?(RK.twoKey||k):k;
    if(!second&&(P.acd[cdKey]||0)>0)return;
    const t=rkTarget(10),face=t?Math.atan2(t.x-P.x,t.z-P.z):P.face;
    P.face=face;
    const dx=Math.sin(face),dz=Math.cos(face);
    const two=second||isVarKey(k)||(!P.slots.includes('railrush+')&&skv(P,'rook')),dist=(t?Math.min(8.8,Math.hypot(t.x-P.x,t.z-P.z)+2.8):7.2)*(two?.8:1);
    let ex=P.x,ez=P.z;
    const steps=16;
    for(let s=1;s<=steps;s++){
      const nx=clamp(P.x+dx*dist*s/steps,-ARENA+1,ARENA-1),nz=clamp(P.z+dz*dist*s/steps,-ARENA+1,ARENA-1);
      if(G.mode==='royale'&&royalePointInWall(nx,nz,.55))break;
      ex=nx;ez=nz;
    }
    if(two&&!second){RK.two=2.2;RK.twoKey=k}else{RK.two=0;RK.twoKey=null;kitCD(cdKey,ACD.railrush()*CDM())}
    RK.dash={a:{x:P.x,z:P.z},b:{x:ex,z:ez},t:0,dur:.24,hit:new Set(),ghostT:0,k:two?.74:1};
    P.inv=Math.max(P.inv,two?.28:.38);RK.pose=.38;
    sfx('rkRail');
    return;
  }
  if(k==='ult'){
    if(!(P.charge>=1)||RK.cine||RK.cages.length>0)return;
    P.charge=0;P.atkT=-1;
    if(G.mode!=='royale')P.inv=Math.max(P.inv,1.55);
    P.lockT=Math.max(P.lockT||0,RK_CFG.cineCharge+.30);
    /* cinematic hex targeting markers + glowing chest core + swirling electric ring */
    const A=rkAssets(),pre=new THREE.Group();
    pre.position.set(P.x,0,P.z);
    const ring=rkPart(pre,A.hex,A.gridM.clone(),0,.08,0,1.4,1.4,1);ring.rotation.x=-Math.PI/2;
    const core=rkPart(pre,A.shard,A.volt,0,1.15,.45,.22,.22,.22,0,.04);
    const markers=[];
    for(let i=0;i<6;i++){
      const ang=i*Math.PI*2/6;
      const mk=rkPart(pre,A.ring,A.goldBeamM.clone(),Math.sin(ang)*RK_CFG.cageR,.09,Math.cos(ang)*RK_CFG.cageR,.65,.65,1);
      mk.rotation.x=-Math.PI/2;
      markers.push({m:mk,a:ang});
    }
    scene.add(pre);
    RK.cine={t:0,fired:false,face:P.face,pre,ring,core,markers,zapT:0,oldNoAttack:G.noAttack};
    G.noAttack=true;
    cinBars(true);
    if(!rkMotion.matches)rkVig(true);
    sfx('rkUltCharge');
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
  RK.static=RK_CFG.staticMax;RK.staticT=RK_CFG.staticDur;
  const fl=$('flash');if(fl)fl.animate([{opacity:.42,background:'#d8fdff'},{opacity:0,background:'#d8fdff'}],{duration:400});
  hs(.10);shake=Math.max(shake,.64);
  if(!MP.on)G.slowmo=Math.max(G.slowmo||0,.26);
  sfx('rkSlam');
  popNum(P.x,3.3,P.z,'overclock!','dot','#ffcf54');
}

function rookReset(){
  if(RK.cine)rkEndCine();
  RK.camOut=null;RK.dash=null;RK.two=0;RK.pose=0;RK.static=0;RK.staticT=0;
  for(const f of RK.fx)rkDispose(f.g);RK.fx=[];
  for(const w of RK.wires)rkDispose(w.g);RK.wires=[];
  for(const c of RK.cages)rkDispose(c.g);RK.cages=[];
  for(const [e,r] of RK.rigs.entries())rkDropRig(r);RK.rigs.clear();
  rkClearSelf();
}

function rookTick(dt,raw,t){
  if(G.title){if(RK.cine||RK.wires.length||RK.cages.length||RK.fx.length||RK.rigs.size||RK.selfRig||P.shock>0||P.cond>0)rookReset();return}
  RK.pose=Math.max(0,RK.pose-raw);
  if(RK.static>0){RK.staticT-=dt;if(RK.staticT<=0)RK.static=0}

  if(RK.two>0&&!RK.dash&&(RK.two-=dt)<=0){RK.two=0;kitCD('railrush',ACD.railrush()*CDM())}
  /* tick Rail Rush dash (with SHORT CIRCUIT combo payoff on Conductive foes!) */
  if(RK.dash){
    const d=RK.dash;d.t+=dt;const u=clamp(d.t/d.dur);
    P.x=d.a.x+(d.b.x-d.a.x)*u;P.z=d.a.z+(d.b.z-d.a.z)*u;
    if(G.mode==='royale')royaleCollide(P,.55);
    if((d.ghostT-=raw)<=0){d.ghostT=.055;afterimage();trail(P.x,1.1,P.z,'water',.35,1.4)}
    for(const e of rkNear(P,1.5)){
      if(d.hit.has(e))continue;d.hit.add(e);
      const combo=rkIsCond(e);
      const dmg=(combo?41:19)*(d.k||1); /* Tripwire -> Rail Rush = SHORT CIRCUIT x2.1+! */
      hitEnemy(e,dmg,{x:d.a.x,z:d.a.z,kb:combo?6:3,el:'water',kind:'skill'});
      rkZap(P,e,combo);
      if(combo){
        e.rkCond=0;if(e.brCond)e.brCond=null;
        rkShock(e,1.25,true);
        if(rkLive(e)&&!(G.mode==='royale'&&brInvul(e)))e.stun=Math.max(e.stun||0,.7);
        rkSkyBolt(e.x,e.z,true);
        popNum(e.x,3.2,e.z,'short circuit!','say','#ffdf6b');
        hs(.07);shake=Math.max(shake,.36);sfx('rkShort');
        rkGainStatic(2);
      }else{
        if(!(d.k<1))rkMarkCond(e);
        rkShock(e,.72,false);
        rkGainStatic(1);
      }
    }
    if(u>=1){
      if(!(RK.two>0))rkSpawnWire(d.a,{x:P.x,z:P.z},2.4); /* double rail: only the second one stays live */
      RK.dash=null;
    }
  }

  /* tick crackling zap & sky-bolt effects */
  for(let i=RK.fx.length-1;i>=0;i--){
    const f=RK.fx[i];f.t+=dt;f.fn(Math.min(f.t,f.life),dt,f.g);
    if(f.t>=f.life){rkDispose(f.g);RK.fx.splice(i,1)}
  }

  /* tick Tripwire / electrified rails (light damage, roots & marks foes Conductive!) */
  for(let i=RK.wires.length-1;i>=0;i--){
    const w=RK.wires[i];w.t+=dt;
    w.g.scale.y=Math.max(.001,Math.min(1,w.t*8,(w.dur-w.t)*6));
    w.tick-=dt;
    if(w.tick<=0&&w.t<w.dur-.1){
      w.tick+=.48;
      const dx=w.b.x-w.a.x,dz=w.b.z-w.a.z,len=dx*dx+dz*dz||1;
      for(const e of enemies.slice()){
        if(!rkLive(e))continue;
        const u=clamp(((e.x-w.a.x)*dx+(e.z-w.a.z)*dz)/len);
        const px=w.a.x+dx*u,pz=w.a.z+dz*u;
        if(Math.hypot(e.x-px,e.z-pz)<1.0+(e.T?e.T.r:.6)){
          if(!(w.held??=new Set()).has(e)&&!(G.mode==='royale'&&brInvul(e))){w.held.add(e);e.root=Math.max(e.root||0,RK_CFG.wireHold)}
          rkMarkCond(e);
          rkShock(e,.75,false);
          hitEnemy(e,8,{x:px,z:pz,kb:0,el:'water',kind:'skill',acc:1});
          rkZap({x:px,z:pz},e);
          rkGainStatic(1);
        }
      }
    }
    if(w.t>=w.dur){rkDispose(w.g);RK.wires.splice(i,1)}
  }

  /* tick Overclock rotating electric cage (sky-drop pylons + Overdrive bonus on Conductive foes!) */
  for(let i=RK.cages.length-1;i>=0;i--){
    const c=RK.cages[i];c.t+=dt;
    const r=rkAnimateCage(c.g,c.t,c.dur,P.x,P.z,RK_CFG.cageR,true);
    c.tick-=dt;
    if(c.tick<=0&&c.t>=.24&&c.t<c.dur-.1){
      c.tick+=.34;
      for(const e of rkNear(P,r)){
        const dist=Math.hypot(e.x-P.x,e.z-P.z);
        const a=Math.atan2(e.x-P.x,e.z-P.z)-c.g.rotation.y;
        if(Math.abs(Math.sin(3*a))*dist<2.4+(e.T?e.T.r:.6)||dist>r-.85){
          const od=rkIsCond(e);
          hitEnemy(e,od?14:9,{x:P.x,z:P.z,kb:1.2,el:'water',kind:'skill',ult:true,acc:1});
          rkShock(e,od?1.05:.65,od);
          if(od){
            rkSkyBolt(e.x,e.z,true);
            if(G.time-(e.odPop||-9)>1.0){e.odPop=G.time;popNum(e.x,3.1,e.z,'overdrive!','say','#ffcf54')}
          }else if(Math.random()<.35)rkZap(P,e,true);
        }
      }
    }
    if(c.t>=c.dur){rkDispose(c.g);RK.cages.splice(i,1)}
  }

  /* tick Conductive & Shocked ("nakuryente") rigs on enemies/bots */
  const rkSeen=new Set();
  for(const e of enemies){
    if(!rkLive(e))continue;
    if(e.rkShock>0){
      e.rkShock=Math.max(0,e.rkShock-dt);
      if(e.rkShock<=0)e.rkShockGold=false;
      else{
        e.shakeT=Math.max(e.shakeT||0,.14);
        if(e.isBot&&typeof brTint==='function')brTint(e,e.rkShockGold?0xffdf6b:0x8ef7ff,.42+.28*Math.abs(Math.sin(t*42)));
      }
    }
    const cond=rkIsCond(e),shock=(e.rkShock||0)>0;
    if(cond||shock){
      rkSeen.add(e);
      /* static slow on enemies/bots: 22% while Shocked, 10% while Conductive */
      const sl=shock?.78:.90;
      if(e.rkPx!==undefined){e.x-=(e.x-e.rkPx)*(1-sl);e.z-=(e.z-e.rkPz)*(1-sl)}
      e.rkPx=e.x;e.rkPz=e.z;
      let r=RK.rigs.get(e);
      if(!r&&e.g){const h=(e.T?e.T.size:1.2)*1.2,rad=Math.max(.7,e.T?e.T.r*1.15:.78);r=rkStatusRig(e.g,h,rad);RK.rigs.set(e,r)}
      if(r){r.g.visible=!!e.g.visible;if(r.g.visible)rkAnimRig(r,cond,shock,!!e.rkShockGold,t,dt,e.x,e.z)}
    }else{
      e.rkPx=undefined;
    }
  }
  for(const [e,r] of [...RK.rigs.entries()]){
    if(!rkSeen.has(e)||!e.g||e.state==='dead'){rkDropRig(r);RK.rigs.delete(e)}
  }

  /* tick player self-shock & self-conductive visuals + flickering electric vignette */
  if(P.alive&&((P.shock||0)>0||(P.cond||0)>0)){
    if(P.shock>0){P.shock=Math.max(0,P.shock-raw);if(P.shock<=0)P.shockGold=false}
    if(P.cond>0)P.cond=Math.max(0,P.cond-raw);
    const cond=(P.cond||0)>0,shock=(P.shock||0)>0;
    if(cond||shock){
      if(!RK.selfRig&&hero&&hero.g)RK.selfRig=rkStatusRig(hero.g,1.55,.78);
      if(RK.selfRig){RK.selfRig.g.visible=true;rkAnimRig(RK.selfRig,cond,shock,!!P.shockGold,t,raw,P.x,P.z)}
      if(window.shockV){
        window.shockV.style.display=shock?'block':'none';
        if(shock)window.shockV.style.opacity=(.32+.44*Math.abs(Math.sin(t*42))).toFixed(2);
      }
    }else{
      rkClearSelf();
    }
  }else if(RK.selfRig||(window.shockV&&window.shockV.style.display!=='none')){
    rkClearSelf();
  }

  /* tick Overclock 3-beat cinematic */
  if(RK.cine){
    const c=RK.cine;
    if(!P.alive){rkEndCine();return}
    c.t+=raw;if(G.mode!=='royale')P.inv=Math.max(P.inv,.3);P.atkT=-1;
    const ch=clamp(c.t/RK_CFG.cineCharge);
    if(c.pre){
      c.pre.position.set(P.x,0,P.z);
      c.ring.rotation.z=c.t*3.8;
      c.ring.scale.setScalar(1.2+easeOut(ch)*RK_CFG.cageR*.95);
      c.core.scale.setScalar(.22+ch*.45+Math.sin(c.t*36)*.06);
      c.core.rotation.set(c.t*9,c.t*7,0);
      for(const mk of c.markers){
        const pulse=1+.2*Math.sin(c.t*20+mk.a);
        mk.m.scale.setScalar((.3+.55*ch)*pulse);
        mk.m.rotation.z=c.t*4;
      }
      if((c.zapT-=raw)<=0){
        c.zapT=.085;
        const a=rnd(0,Math.PI*2),rad=1.5+ch*RK_CFG.cageR*.85;
        rkZap(P,{x:P.x+Math.sin(a)*rad,z:P.z+Math.cos(a)*rad},Math.random()<.55);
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
    const c=RK.cine,ch=clamp(c.t/RK_CFG.cineCharge),rel=c.fired?clamp((c.t-RK_CFG.cineCharge)/.22):0;
    hero.g.rotation.y=c.face;
    if(!c.fired){
      /* pull fists wide then smash Tesla gauntlets together in front of chest as voltage builds */
      const wind=clamp(ch/.35),slam=clamp((ch-.35)/.25);
      hips.position.y=HIPY-.22*easeOut(ch);
      legs[0].rotation.set(-.38*ch,0,-.32*ch);legs[1].rotation.set(-.38*ch,0,.32*ch);
      knees[0].rotation.x=.72*ch;knees[1].rotation.x=.72*ch;
      spine.rotation.set(.32*ch,0,Math.sin(c.t*48)*.04*ch);
      const spread=-.85*wind*(1-slam)+.52*slam;
      armL.rotation.set(-1.42*ch,0,spread);elL.rotation.set(-.9*slam,0,0);
      armR.rotation.set(-1.42*ch,0,-spread);elR.rotation.set(-.9*slam,0,0);
    }else{
      const open=easeOut(rel);
      hips.position.y=HIPY-.16*(1-open);
      spine.rotation.set(.26-open*.56,0,0);
      armL.rotation.set(-1.2+open*.95,0,-1.7*open);elL.rotation.set(-.18,0,0);
      armR.rotation.set(-1.2+open*.95,0,1.7*open);elR.rotation.set(-.18,0,0);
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
    o.t+=dt;const w=1-cEase(o.t/.50);
    if(w<=0){RK.camOut=null;if(Math.abs(camera.fov-30)>.05){camera.fov=30;camera.updateProjectionMatrix()}return}
    camera.position.lerp(o.cp,w);LK.lerp(o.cl,w);
    const f=cLerp(30,o.cf,w);if(Math.abs(camera.fov-f)>.01){camera.fov=f;camera.updateProjectionMatrix()}
    camera.lookAt(LK);return;
  }
  const c=RK.cine;if(!c||rkMotion.matches)return;
  const t=c.t,ch=clamp(t/RK_CFG.cineCharge);
  let targetPos,targetLook,fov;
  if(!c.fired){
    /* Beat 1: punchy low push-in on the open side as Rook slams his gauntlets and hex markers lock in */
    const ang=YAW+.62-ch*.65,dist=9.0-ch*1.6;
    targetPos=rkView.set(P.x+Math.sin(ang)*dist,2.3+.45*ch,P.z+Math.cos(ang)*dist);
    targetLook=rkLook.set(P.x,1.25,P.z);
    fov=30-4.5*ease(ch);
  }else{
    /* Beat 2 & 3: whip high & wide to frame the 6 orbital sky-drop lightning pylons & spinning Overclock cage */
    const k=clamp((t-RK_CFG.cineCharge)/(RK_CFG.cineTotal-RK_CFG.cineCharge));
    const ang=YAW-.16*(1-k);
    targetPos=rkView.set(P.x+Math.sin(ang)*(14.6+k*2.2),10.4+k*2.4,P.z+Math.cos(ang)*(14.6+k*2.2));
    targetLook=rkLook.set(P.x,1.15,P.z);
    fov=33;
  }
  const damp=1-Math.exp(-9*dt);
  if(!c.cp){c.cp=camera.position.clone();c.cl=LK.clone();c.cf=30}
  c.cp.lerp(targetPos,damp);c.cl.lerp(targetLook,damp);c.cf+=(fov-c.cf)*damp;
  const w=cEase(t/.22);
  camera.position.lerp(c.cp,w);LK.lerp(c.cl,w);
  const nf=cLerp(30,c.cf,w);if(Math.abs(camera.fov-nf)>.01){camera.fov=nf;camera.updateProjectionMatrix()}
  camera.lookAt(LK);
}
