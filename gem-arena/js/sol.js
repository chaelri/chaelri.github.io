'use strict';

const SOL_RALLY={duration:9,damage:1.20,haste:1.28,color:0xff485a};
const SOL_HEAL={duration:6,initial:.23,tick:.05,shield:.08,color:0x75ff9a};
const SOL_AEGIS={cd:8,range:7.8,pullDur:.72,markDur:6,vuln:1.35,dmg:22,stun:.75,color:0xd8b4fe,gold:0xf5c76b}; /* key stays 'aegis'; the skill is vortex banner */
const SOL_HUM={every:3,heal:.04,color:0x9fffc0}; /* passive: every third swing that lands heals the squad */
const SOL_MOVES={basic:{hit:.19,length:.46},aegis:{hit:.28,length:.68},flag:{hit:.52,length:1.08},ult:{hit:1.04,length:1.65}};
UPS.flag=['rally flag','plant a banner that boosts team damage and speed',1,1,3,1];
UPS.aegis=['vortex banner','pulls nearby enemies into one cluster and marks them (+35% damage for 6s). passive hum: every third hit heals',1,1,3,1];
ACI.flag='<path d="M5 21V3m0 1c5-4 8 4 14 0v10c-6 4-9-4-14 0M3 21h12"/>';
ACI.aegis='<path d="M12 3a9 9 0 1 1-6.4 2.6"/><path d="M12 7a5 5 0 1 1-3.5 1.5"/><circle cx="12" cy="12" r="2" fill="currentColor"/>';
ACD.flag=()=>SOL_RALLY.duration;
ACD.aegis=()=>SOL_AEGIS.cd;
CLS_ONLY.flag='support';
CLS_ONLY.aegis='support';
const SOL={action:null,rally:0,heal:0,aegisCD:0,nextPlus:0,nextHeal:0,hand:1,cine:null,hum:0,vortex:null,marks:new Map()};
const solMotion=matchMedia('(prefers-reduced-motion: reduce)');
const solPoint=new THREE.Vector3(),solView=new THREE.Vector3(),solLook=new THREE.Vector3();
const solPlusShape=new THREE.Shape();
solPlusShape.moveTo(-.09,-.30);solPlusShape.lineTo(.09,-.30);solPlusShape.lineTo(.09,-.09);solPlusShape.lineTo(.30,-.09);
solPlusShape.lineTo(.30,.09);solPlusShape.lineTo(.09,.09);solPlusShape.lineTo(.09,.30);solPlusShape.lineTo(-.09,.30);
solPlusShape.lineTo(-.09,.09);solPlusShape.lineTo(-.30,.09);solPlusShape.lineTo(-.30,-.09);solPlusShape.lineTo(-.09,-.09);solPlusShape.closePath();
const solPlusGeo=new THREE.ShapeGeometry(solPlusShape);
const solOutline=new THREE.Color(0x0a0a12),solRed=new THREE.Color(0xff304d),solGreen=new THREE.Color(0x4fd97a);

function solTintOutline(group,color){
  let material;
  group.traverse(o=>{
    if(!o.isMesh||o.renderOrder!==3||!o.material.stencilWrite)return;
    if(!material){material=o.material.clone();material.color.copy(color);material.toneMapped=false}
    o.material=material;
  });
  return material;
}
function solStandard(flag,color){
  solTintOutline(flag,new THREE.Color(color));
  const tip=flag.children.find(o=>o.geometry?.type==='OctahedronGeometry');
  if(tip){
    const outline=silM(color);outline.toneMapped=false;
    addHull(tip,.065,outline);
  }
  const pennant=flag.children.find(o=>o.isGroup);
  const points=[[0,0,0],[.70,-.06,.05],[.94,-.23,-.04],[.70,-.43,.03],[0,-.53,0]].map(p=>new THREE.Vector3(...p));
  const seam=new THREE.CurvePath();
  for(let i=0;i<points.length;i++)seam.add(new THREE.LineCurve3(points[i],points[(i+1)%points.length]));
  pennant.add(new THREE.Mesh(new THREE.TubeGeometry(seam,32,.029,5,false),new THREE.MeshBasicMaterial({color,toneMapped:false})));
  scene.add(flag);flag.visible=false;

  const dial=new THREE.Group();
  const backing=new THREE.Mesh(new THREE.RingGeometry(.146,.334,48),new THREE.MeshBasicMaterial({color:0x15101a,depthTest:false}));
  const arc=new THREE.Mesh(new THREE.RingGeometry(.172,.300,48,1,Math.PI/2,Math.PI*2),new THREE.MeshBasicMaterial({color,depthTest:false,toneMapped:false}));
  backing.renderOrder=11;arc.renderOrder=12;dial.add(backing,arc);
  scene.add(dial);dial.visible=false;
  return {flag,dial,arc};
}
const solAirPole=battleWarden.worldPole.clone();
const solGround=solStandard(battleWarden.worldPole,SOL_RALLY.color);
const solSky=solStandard(solAirPole,SOL_HEAL.color);
function solDial(standard,time,duration){
  const {flag,dial,arc}=standard;
  flag.visible=dial.visible=time>0;
  if(!dial.visible)return;
  dial.position.copy(flag.position);dial.position.y+=2.54;
  dial.quaternion.copy(camera.quaternion);
  const total=arc.geometry.index.count,count=Math.ceil(clamp(time/duration)*48)*6;
  arc.geometry.setDrawRange(total-count,count);
}

/* the ultimate frames Sol alone: the other two heroes are not on the field, so they never pop in */
function solEndCamera(){SOL.cine=null}
function solPlus(x,y,z,color){
  const material=new THREE.MeshBasicMaterial({color,transparent:true,depthWrite:false,toneMapped:false,side:THREE.DoubleSide});
  const m=new THREE.Mesh(solPlusGeo,material);m.position.set(x,y,z);scene.add(m);
  fx.push({m,mat:material,t:0,life:.94,kind:'solPlus',y});
}
function solPulse(x,z,color){
  solPlus(x-.25,1.3,z,color);
  solPlus(x+.25,.91,z,color);
}
function solHeal(initial){
  if(!P.alive)return;
  if(!TEAM.enabled){
    P.hp=Math.min(P.max,P.hp+Math.round(P.max*(initial?SOL_HEAL.initial:SOL_HEAL.tick)));
    if(initial)P.guard=Math.max(P.guard||0,Math.round(P.max*SOL_HEAL.shield));
    solPulse(P.x,P.z,SOL_HEAL.color);
    renderHp();
    return;
  }
  const current=TEAM.members[TEAM.active];
  for(const member of Object.values(TEAM.members)){
    const hp=member===current?P.hp:member.hp,max=member===current?P.max:member.max;
    if(hp<=0)continue;
    member.hp=Math.min(max,hp+Math.round(max*(initial?SOL_HEAL.initial:SOL_HEAL.tick)));
    if(initial)member.guard=Math.round(max*SOL_HEAL.shield);
  }
  P.hp=current.hp;
  solPulse(P.x,P.z,SOL_HEAL.color);
  for(const h of SOL.cine?.allies||[])solPulse(h.g.position.x,h.g.position.z,SOL_HEAL.color);
  if(!solMotion.matches){
    for(const button of teamButtons){
      if(TEAM.members[button.dataset.team].hp>0)button.animate([{filter:'brightness(1.35)'},{filter:'none'}],{duration:350});
    }
  }
  renderHp();
}

function solActive(){return (TEAM.enabled&&TEAM.active==='support'||G.mode==='royale'&&G.cls==='support')&&!G.demo}
function solLocked(){return !!SOL.action&&SOL.action.kind!=='basic'}
function solAction(kind,target){
  const hand=kind==='basic'?(SOL.hand*=-1):1;
  const face=target?Math.atan2(target.x-P.x,target.z-P.z):P.face;
  SOL.action={kind,hand,face,time:0,hit:false};
  P.atkT=-1;
  if(kind==='ult'){
    P.charge=0;
    if(G.mode!=='royale')P.inv=Math.max(P.inv,SOL_MOVES.ult.length);
    SOL.cine={time:0,face,x:P.x,z:P.z,allies:[]};
  }else if(kind==='aegis'){const cd=SOL_AEGIS.cd*CDM();SOL.aegisCD=cd;P.acd.aegis=cd;P.acdMax=P.acdMax||{};P.acdMax.aegis=cd}
  sfx(kind==='ult'?'levelUp':'swing');
}
function supportCast(kind){
  if(!solActive()||G.title||G.paused||!P.alive||P.hurtT>0||heroLocked())return;
  const b=varBase(kind);
  if((b==='flag'&&((P.acd[kind]||0)>0||(!P.slots.includes('flag+')&&SOL.rally>0)))||(b==='aegis'&&SOL.aegisCD>0)||(b==='ult'&&(P.charge<1||SOL.heal>0)))return;
  if(P.roll>0||skBusy()||(SOL.action&&SOL.action.kind!=='basic')){P.qk=b==='ult'?'ULT':'sol:'+kind;return}
  if(b==='flag'){SOL.flagVar=isVarKey(kind)||(!P.slots.includes('flag+')&&skv(P,'support'));SOL.flagKey=kind}
  solAction(b,null);
  teamRender();
}
/* the sweep's trail, Charlie picked the banner ribbon: purple cloth with a gold hem that follows the swing */
const solRibbons=[],RIB_N=28;
function solBand(color,opacity){
  const g=new THREE.BufferGeometry(),ix=[];for(let i=0;i<RIB_N;i++){const a=i*2;ix.push(a,a+1,a+2,a+1,a+3,a+2)}
  g.setAttribute('position',new THREE.BufferAttribute(new Float32Array((RIB_N+1)*6),3));g.setIndex(ix);
  const m=new THREE.Mesh(g,new THREE.MeshBasicMaterial({color,transparent:opacity<1,opacity,side:THREE.DoubleSide,depthWrite:opacity>=1,toneMapped:false}));
  m.frustumCulled=false;scene.add(m);return m;
}
function solBandShape(m,x,z,a0,a1,radius,width,y,t){
  const p=m.geometry.attributes.position.array;
  for(let i=0;i<=RIB_N;i++){const u=i/RIB_N,g=a0+(a1-a0)*u,r=radius+Math.sin(u*14-t*40)*.07,w=width(u);
    p.set([x+Math.sin(g)*(r-w),y,z+Math.cos(g)*(r-w),x+Math.sin(g)*r,y,z+Math.cos(g)*r],i*6)}
  m.geometry.attributes.position.needsUpdate=true;
}
function solRibbonClear(){for(const r of solRibbons.splice(0))for(const m of [r.cloth,r.hem]){scene.remove(m);m.geometry.dispose();m.material.dispose()}}
function solRibbonTick(dt){
  for(const r of [...solRibbons]){
    r.t+=dt;const k=clamp(r.t/.14),fade=clamp((r.t-.14)/.22),a0=r.face-r.hand*1.9,a1=a0+r.hand*3.8*(1-Math.pow(1-k,3)),tail=a0+(a1-a0)*fade;
    solBandShape(r.cloth,r.x,r.z,tail,a1,2.35,u=>(.2+.75*u)*(1-fade*.5),1.05,r.t);
    solBandShape(r.hem,r.x,r.z,tail,a1,2.5,()=>.15*(1-fade*.5),1.06,r.t);
    if(r.t>.37){for(const m of [r.cloth,r.hem]){scene.remove(m);m.geometry.dispose();m.material.dispose()}solRibbons.splice(solRibbons.indexOf(r),1)}
  }
}
function solStrike(action){
  solRibbons.push({cloth:solBand(0x8d63c4,.92),hem:solBand(0xf5c76b,1),x:P.x,z:P.z,face:action.face,hand:action.hand,t:0});
  const range=2.8;let landed=false;
  for(const e of [...enemies,...rocks]){
    if(e.state==='spawn'||e.state==='dead')continue;
    const dx=e.x-P.x,dz=e.z-P.z,d=Math.hypot(dx,dz);
    if(d>range+e.T.r||d>e.T.r+.45&&angDiff(action.face,Math.atan2(dx,dz))>1.30)continue;
    if(e.isRock){hitRock(e,15);continue}
    hitEnemy(e,15,{x:P.x,z:P.z,kb:3,el:'gem',kind:'sword',basic:true});landed=true;
  }
  if(landed&&++SOL.hum>=SOL_HUM.every){SOL.hum=0;solMend(SOL_HUM.heal);solPulse(P.x,P.z,SOL_HUM.color);ringFx(P.x,P.z,SOL_HUM.color,.3,2,.45,.7);popNum(P.x,2.9,P.z,'hum \u266a','dot','#9fffc0')}
}
function solMend(share){ /* heal every standing hero, or solo Sol in royale */
  if(!TEAM.enabled){P.hp=Math.min(P.max,P.hp+Math.round(P.max*share));renderHp();return}
  const current=TEAM.members[TEAM.active];
  for(const member of Object.values(TEAM.members)){
    const hp=member===current?P.hp:member.hp,max=member===current?P.max:member.max;
    if(hp>0)member.hp=Math.min(max,hp+Math.round(max*share));
  }
  P.hp=current.hp;renderHp();
}
const solMarkGeo=new THREE.OctahedronGeometry(.30,0);
function solDispose(o){
  if(!o)return;
  scene.remove(o);
  o.traverse?.(c=>{
    if(c.geometry&&c.geometry!==solMarkGeo)c.geometry.dispose?.();
    if(c.material&&c.material!==OL_BLACK){
      if(Array.isArray(c.material))c.material.forEach(m=>m!==OL_BLACK&&m.dispose?.());
      else c.material.dispose?.();
    }
  });
}
function solVortexDrop(){if(SOL.vortex){solDispose(SOL.vortex.group);SOL.vortex=null}}
function solVortexClear(){
  solVortexDrop();
  for(const m of SOL.marks.values()){solDispose(m.mesh);solDispose(m.ring)}
  SOL.marks.clear();
}
function solMarkEnemy(e){
  const prev=SOL.marks.get(e);
  if(prev){prev.t=SOL_AEGIS.markDur;return}
  const mesh=new THREE.Mesh(solMarkGeo,new THREE.MeshBasicMaterial({color:SOL_AEGIS.gold,toneMapped:false}));
  addHull(mesh,.09,OL_BLACK,1,true);
  scene.add(mesh);
  const ring=new THREE.Mesh(new THREE.RingGeometry(e.T.r+.15,e.T.r+.34,24),new THREE.MeshBasicMaterial({color:SOL_AEGIS.color,transparent:true,opacity:.85,side:THREE.DoubleSide,depthWrite:false,toneMapped:false}));
  ring.rotation.x=-Math.PI/2;
  scene.add(ring);
  SOL.marks.set(e,{t:SOL_AEGIS.markDur,mesh,ring});
}
function solMarkMult(e){return SOL.marks.has(e)?SOL_AEGIS.vuln:1}
/* the well on the ground, shared with the rivals' Sol (js/royale-kits.js) */
function solWell(cx,cz,R,dur){
  const group=new THREE.Group();
  group.position.set(cx,.06,cz);
  const disc=new THREE.Mesh(new THREE.CircleGeometry(R,36),new THREE.MeshBasicMaterial({color:0x8d63c4,transparent:true,opacity:.24,depthWrite:false,toneMapped:false}));
  disc.rotation.x=-Math.PI/2;group.add(disc);
  const swirl1=new THREE.Mesh(new THREE.RingGeometry(R*.45,R*.56,36),new THREE.MeshBasicMaterial({color:SOL_AEGIS.color,transparent:true,opacity:.9,side:THREE.DoubleSide,depthWrite:false,toneMapped:false}));
  swirl1.rotation.x=-Math.PI/2;swirl1.position.y=.03;group.add(swirl1);
  const swirl2=new THREE.Mesh(new THREE.RingGeometry(R*.88,R*.98,36),new THREE.MeshBasicMaterial({color:SOL_AEGIS.gold,transparent:true,opacity:.9,side:THREE.DoubleSide,depthWrite:false,toneMapped:false}));
  swirl2.rotation.x=-Math.PI/2;swirl2.position.y=.04;group.add(swirl2);
  scene.add(group);
  return{r:R,t:0,dur,group,disc,swirl1,swirl2,marked:false};
}
function solWellSpin(v,dt){
  v.t+=dt;
  const k=clamp(v.t/v.dur);
  v.swirl1.rotation.z+=dt*9;v.swirl2.rotation.z-=dt*6;
  v.swirl1.scale.setScalar(1-.65*k);v.swirl2.scale.setScalar(1-.55*k);
  v.disc.material.opacity=.24*(1-k*.6);
}
function solAegis(){ /* vortex banner: gravity well pulls enemies into a tight cluster and marks them (+35% damage) */
  P.inv=Math.max(P.inv,.4);
  solVortexDrop();
  const face=P.tgt?Math.atan2(P.tgt.x-P.x,P.tgt.z-P.z):P.face;
  const cx=clamp(P.x+Math.sin(face)*2.4,-ARENA+2.2,ARENA-2.2);
  const cz=clamp(P.z+Math.cos(face)*2.4,-ARENA+2.2,ARENA-2.2);
  const R=SOL_AEGIS.range;
  SOL.vortex={cx,cz,...solWell(cx,cz,R,SOL_AEGIS.pullDur)};
  ringFx(cx,cz,SOL_AEGIS.color,R,.4,.58,.9);
  popNum(cx,2.9,cz,'vortex \u00b7 +35% dmg','dot','#f5c76b');sfx('slam');
}
function solVortexTick(dt){
  const v=SOL.vortex;
  if(v){
    solWellSpin(v,dt);
    for(const e of enemies){
      if(e.state==='spawn'||e.state==='dead'||e===G.boss&&G.bossIntro?.lair)continue;
      const dx=v.cx-e.x,dz=v.cz-e.z,d=Math.hypot(dx,dz);
      if(d<v.r&&d>.75){
        const pull=Math.min(d-.7,(e.T.boss?2.5:13.5)*dt);
        e.x=clamp(e.x+dx/d*pull,-ARENA+1,ARENA-1);
        e.z=clamp(e.z+dz/d*pull,-ARENA+1,ARENA-1);
        e.g.position.set(e.x,e.g.position.y,e.z);
        const vis=G.mode!=='royale'||(!brInvul(e)&&brNear(e.x,e.z)&&e.g.visible);
        if(vis&&G.time-(e.pullPopT??-9)>.8){e.pullPopT=G.time;popNum(e.x,KA.ult?1.8:(G.mode==='royale'?3.15:Math.max(3.15,(e.T.size||1)*1.3+1.4)),e.z,'pulled','say')}
      }
    }
    if(!v.marked&&v.t>=v.dur*.55){
      v.marked=true;
      for(const e of [...enemies,...rocks]){
        if(e.state==='spawn'||e.state==='dead')continue;
        if(Math.hypot(e.x-v.cx,e.z-v.cz)>v.r+e.T.r)continue;
        if(e.isRock){hitRock(e,SOL_AEGIS.dmg);continue}
        hitEnemy(e,SOL_AEGIS.dmg,{x:v.cx,z:v.cz,kb:0,el:'gem',kind:'skill',basic:false});
        if(e.state==='dead'||e===G.boss&&G.bossIntro?.lair||G.mode==='royale'&&brInvul(e))continue;
        e.stun=Math.max(e.stun||0,e===G.boss?.35:SOL_AEGIS.stun);
        solMarkEnemy(e);
      }
      ringFx(v.cx,v.cz,SOL_AEGIS.gold,.3,3.6,.45,.9);
    }
    if(v.t>=v.dur)solVortexDrop();
  }
  for(const [e,m] of [...SOL.marks.entries()]){
    m.t-=dt;
    if(m.t<=0||e.state==='dead'||!enemies.includes(e)){
      solDispose(m.mesh);solDispose(m.ring);SOL.marks.delete(e);continue;
    }
    m.mesh.position.set(e.x,(e.T.size||1)*1.45+.65+Math.sin(G.time*7)*.12,e.z);
    m.mesh.rotation.y+=dt*4.5;
    m.ring.position.set(e.x,.06,e.z);
    m.ring.rotation.z+=dt*2.5;
  }
}
function solImpact(action){
  if(action.kind==='flag'){
    battleWarden.pole.localToWorld(solPoint.set(0,-.55,0));
    solGround.flag.position.set(solPoint.x,.55,solPoint.z);
    const fk=SOL.flagKey||'flag';SOL.rally=SOL_RALLY.duration;SOL.nextPlus=1.25;P.acd[fk]=SOL_RALLY.duration;P.acdMax=P.acdMax||{};P.acdMax[fk]=SOL_RALLY.duration;
    ringFx(solPoint.x,solPoint.z,SOL_RALLY.color,.22,2.5,.55,.84);
    solPulse(P.x,P.z,SOL_RALLY.color);sfx('slam');
  }else if(action.kind==='aegis'){
    solAegis();
  }else if(action.kind==='ult'){
    SOL.heal=SOL_HEAL.duration;SOL.nextHeal=1;
    solSky.flag.position.set(P.x,2.55,P.z);
    solHeal(true);
    ringFx(P.x,P.z,SOL_HEAL.color,.28,2.5,.60,.82);sfx('heal');
  }else solStrike(action);
}
function solPose(dt,raw,t,moving){
  if(!solActive()||(typeof VIC!=='undefined'&&VIC.on))return;
  if(P.hurtT>0||P.roll>0||!P.alive){
    const cut=SOL.action;
    if(cut&&cut.kind!=='basic'&&!cut.hit&&P.alive){cut.hit=true;solImpact(cut)} // a roll or a hit ends the pose early, the skill still lands
    if(SOL.action){SOL.action=null;battleWarden.pole.visible=true}
    battleWarden.animate(t,moving);
    return;
  }
  battleWarden.pose(t,0,moving);
  const action=SOL.action;
  if(!action)return;
  const move=SOL_MOVES[action.kind],previous=action.time;
  const speed=action.kind==='basic'?(1+.15*U.speed)*solHaste():1;
  action.time+=action.kind==='ult'?raw:dt*speed;
  const elapsed=action.hit?action.time:Math.min(action.time,move.hit);
  /* rally flag and prism ward are cast on the move: keep facing where he runs and let the legs keep running, only the upper body casts */
  const free=moving&&(action.kind==='flag'||action.kind==='aegis');
  if(!free){P.face=action.face;hero.g.rotation.y=P.face}
  const {hips,legs,knees}=hero.parts,run=free&&{y:hips.position.y,h:hips.rotation.clone(),l:legs.map(l=>l.rotation.clone()),k:knees.map(k=>k.rotation.clone())};
  if(action.kind==='flag'){
    battleWarden.plant(elapsed,t);
    battleWarden.pole.visible=!action.hit||elapsed>.76;
  }else if(action.kind==='aegis'){
    battleWarden.raise(Math.min(1,elapsed/move.length));
    battleWarden.pole.visible=true;
  }else if(action.kind==='ult'){
    battleWarden.raise(elapsed/move.length);
    battleWarden.pole.visible=!action.hit||elapsed>1.44;
  }else battleWarden.swing(elapsed/move.length,action.hand,false);
  if(run){hips.position.y=run.y;hips.rotation.copy(run.h);legs.forEach((l,i)=>l.rotation.copy(run.l[i]));knees.forEach((k,i)=>k.rotation.copy(run.k[i]))}
  if(!action.hit&&previous<=move.hit&&action.time>=move.hit){action.hit=true;solImpact(action)}
  if(action.time>=move.length){
    battleWarden.pole.visible=true;
    if(action.kind==='basic')P.cd=.13;
    SOL.action=null;
  }
}
function solHaste(){return SOL.rally>0&&!SOL.flagVar?SOL_RALLY.haste:1}
function solDamage(){return SOL.rally>0&&!SOL.flagVar?SOL_RALLY.damage:1}
function solSlow(){return SOL.action?.kind==='ult'&&!solMotion.matches?.34:1}
function solReset(){
  solRibbonClear();solVortexClear();SOL.hum=0;
  Object.assign(SOL,{action:null,rally:0,flagVar:false,flagKey:'flag',heal:0,aegisCD:0,nextPlus:0,nextHeal:0,hand:1});
  solEndCamera();
  solDial(solGround,0,SOL_RALLY.duration);
  solDial(solSky,0,SOL_HEAL.duration);
  battleWarden.pole.visible=TEAM.enabled?TEAM.active==='support':G.cls==='support';
}
const solHeroOutline=solTintOutline(hero.g,solOutline);
function solTick(dt,raw){
  solRibbonTick(dt);solVortexTick(dt);
  SOL.aegisCD=Math.max(0,SOL.aegisCD-raw);
  P.acd.aegis=SOL.aegisCD;
  if(SOL.rally>0){
    SOL.rally=Math.max(0,SOL.rally-raw);SOL.nextPlus-=raw;
    if(SOL.rally>0&&SOL.nextPlus<=0){SOL.nextPlus+=1.25;if(SOL.flagVar){if(P.alive)vrMend()}else{if(P.alive)solPulse(P.x,P.z,SOL_RALLY.color);for(const h of SOL.cine?.allies||[])solPulse(h.g.position.x,h.g.position.z,SOL_RALLY.color)}}
  }
  if(SOL.heal>0){
    SOL.heal=Math.max(0,SOL.heal-raw);SOL.nextHeal-=raw;
    if(SOL.heal>0&&SOL.nextHeal<=0){SOL.nextHeal+=1;solHeal(false)}
    if(SOL.heal===0){for(const m of Object.values(TEAM.members))m.guard=0;renderHp()}
  }
  const pulse=SOL.rally>0?(solMotion.matches?.32:Math.pow(.5+.5*Math.sin(G.time*8),2)*.88):0;
  solHeroOutline.color.copy(solOutline).lerp(SOL.flagVar?solGreen:solRed,pulse);
  if(SOL.heal>0){solSky.flag.position.y=2.92+.11*Math.sin(G.time*3);solSky.flag.rotation.y+=dt*.5}
  if(SOL.cine){
    SOL.cine.time+=raw;
    if(SOL.cine.time>=3.15||!P.alive)solEndCamera();
    else for(const h of SOL.cine.allies){h.update(raw*.55);h.g.userData.solOutline.color.copy(solOutline).lerp(solRed,pulse)}
  }
}
function solCamera(look){
  const shot=SOL.cine;
  if(shot&&!solMotion.matches&&!G.title&&!G.bossIntro?.lair&&!WS.cine&&!KA.ult&&!VIC.on){
    const time=shot.time,close=easeOut(clamp(time/.26))*(1-easeOut(clamp((time-1.03)/.55)));
    const pan=ease(clamp((time-.90)/.51))*(1-ease(clamp((time-2.00)/1.15)));
    if(pan>0){
      const shift=Math.sin(shot.face+Math.PI/2)*(time-1.43)*.35;
      solLook.set(shot.x+shift,1.42,shot.z);
      solView.set(shot.x+Math.sin(YAW)*7.8+shift,5.4,shot.z+Math.cos(YAW)*7.8);
      camera.position.lerp(solView,pan);look.lerp(solLook,pan);
    }
    if(close>0){
      const angle=shot.face-.85+clamp(time/1.10)*.59,rise=easeOut(clamp(time));
      solLook.set(shot.x,1.37+.62*rise,shot.z);
      solView.set(shot.x+Math.sin(angle)*5.1,1.82+rise*.70,shot.z+Math.cos(angle)*5.1);
      camera.position.lerp(solView,close);look.lerp(solLook,close);
    }
    camera.lookAt(look);
  }
  solDial(solGround,SOL.rally,SOL_RALLY.duration);
  solDial(solSky,SOL.heal,SOL_HEAL.duration);
}
