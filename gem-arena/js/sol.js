'use strict';

const SOL_RALLY={duration:9,damage:1.20,haste:1.28,color:0xff485a};
const SOL_HEAL={duration:6,initial:.23,tick:.05,shield:.08,color:0x75ff9a};
const SOL_MOVES={basic:{hit:.21,length:.47},slash:{hit:.34,length:.83},flag:{hit:.52,length:1.08},ult:{hit:1.04,length:1.65}};
const SOL={action:null,rally:0,heal:0,slashCD:0,nextPlus:0,nextHeal:0,hand:1,cine:null};
const solMotion=matchMedia('(prefers-reduced-motion: reduce)');
const solPoint=new THREE.Vector3(),solView=new THREE.Vector3(),solLook=new THREE.Vector3();
const solPlusShape=new THREE.Shape();
solPlusShape.moveTo(-.09,-.30);solPlusShape.lineTo(.09,-.30);solPlusShape.lineTo(.09,-.09);solPlusShape.lineTo(.30,-.09);
solPlusShape.lineTo(.30,.09);solPlusShape.lineTo(.09,.09);solPlusShape.lineTo(.09,.30);solPlusShape.lineTo(-.09,.30);
solPlusShape.lineTo(-.09,.09);solPlusShape.lineTo(-.30,.09);solPlusShape.lineTo(-.30,-.09);solPlusShape.lineTo(-.09,-.09);solPlusShape.closePath();
const solPlusGeo=new THREE.ShapeGeometry(solPlusShape);
const solOutline=new THREE.Color(0x0a0a12),solRed=new THREE.Color(0xff304d);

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

let solCastingAllies=null;
function solShowAllies(cine){
  if(solMotion.matches)return;
  if(!solCastingAllies){
    solCastingAllies=[buildGemChibi({palette:'rose',joints:true}),buildGemChibi({palette:'cyan',joints:true})];
    dressKnight(solCastingAllies[0]);dressScout(solCastingAllies[1]);
    for(const {g} of solCastingAllies){
      const shapes=[];g.traverse(o=>{if(o.isMesh&&o.material.isShaderMaterial)shapes.push(o)});
      for(const o of shapes)addHull(o,.10,OL_BLACK);
      g.userData.solOutline=solTintOutline(g,solOutline);
      scene.add(g);
    }
  }
  const sideX=Math.cos(cine.face),sideZ=-Math.sin(cine.face),frontX=Math.sin(cine.face),frontZ=Math.cos(cine.face);
  cine.allies=[];
  for(const [i,h] of solCastingAllies.entries()){
    const member=TEAM.members[i===0?'sword':'bow'];
    const side=i===0?-1.65:1.65;
    h.g.visible=member.hp>0;
    h.g.position.set(P.x+sideX*side-frontX*.7,0,P.z+sideZ*side-frontZ*.7);
    h.g.rotation.y=cine.face;
    if(h.g.visible)cine.allies.push(h);
  }
}
function solEndCamera(){
  if(solCastingAllies)for(const h of solCastingAllies)h.g.visible=false;
  SOL.cine=null;
}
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

function solActive(){return TEAM.enabled&&TEAM.active==='support'&&!G.demo}
function solLocked(){return !!SOL.action&&SOL.action.kind!=='basic'}
function solAction(kind,target){
  const hand=kind==='basic'?(SOL.hand*=-1):1;
  const face=target?Math.atan2(target.x-P.x,target.z-P.z):P.face;
  SOL.action={kind,hand,face,time:0,hit:false};
  P.atkT=-1;
  if(kind==='ult'){
    P.charge=0;
    P.inv=Math.max(P.inv,SOL_MOVES.ult.length);
    SOL.cine={time:0,face,x:P.x,z:P.z,allies:[]};
  }else if(kind==='slash')SOL.slashCD=2.5;
  sfx(kind==='ult'?'levelUp':'swing');
}
function supportCast(kind){
  if(!solActive()||G.title||G.paused||!P.alive||P.hurtT>0||heroLocked())return;
  if((kind==='flag'&&SOL.rally>0)||(kind==='slash'&&SOL.slashCD>0)||(kind==='ult'&&(P.charge<1||SOL.heal>0)))return;
  if(P.roll>0||skBusy()||(SOL.action&&SOL.action.kind!=='basic')){P.qk=kind==='ult'?'ULT':'sol:'+kind;return}
  const tgt=P.tgt?.state!=='dead'?P.tgt:null;
  solAction(kind,kind==='slash'?tgt:null);
  teamRender();
}
function solStrike(action){
  const strong=action.kind==='slash',range=strong?4.4:2.8;
  battleWarden.pole.localToWorld(solPoint.set(0,strong?1.08:.88,0));
  streakFx(solPoint.x,solPoint.y,solPoint.z,action.face+action.hand*.29,strong?2.75:1.75,{life:.31,w:strong?.24:.14});
  const trail=fx.at(-1);
  trail.mat.color.setHex(strong?0xbd86fb:0xffdea9);
  for(const e of [...enemies,...rocks]){
    if(e.state==='spawn'||e.state==='dead')continue;
    const dx=e.x-P.x,dz=e.z-P.z,d=Math.hypot(dx,dz);
    if(d>range+e.T.r||d>e.T.r+.45&&angDiff(action.face,Math.atan2(dx,dz))>1.30)continue;
    if(e.isRock){hitRock(e,strong?32:15);continue}
    if(strong&&!(e===G.boss&&G.bossIntro?.lair)){
      e.stun=Math.max(e.stun||0,1.2);
      if(e.state==='wind'||e.state==='dash'||e.state==='charge'){
        e.state='recover';e.t=0;e.cd=Math.max(0,e.cd||0);
        if(e.slamRing){scene.remove(e.slamRing);e.slamRing=null}
        if(e.tele){scene.remove(e.tele.g);e.tele=null}
      }
    }
    hitEnemy(e,strong?32:15,{x:P.x,z:P.z,kb:strong?12:3,el:'gem',kind:strong?'skill':'sword',basic:!strong});
  }
}
function solImpact(action){
  if(action.kind==='flag'){
    battleWarden.pole.localToWorld(solPoint.set(0,-.55,0));
    solGround.flag.position.set(solPoint.x,.55,solPoint.z);
    SOL.rally=SOL_RALLY.duration;SOL.nextPlus=1.25;
    ringFx(solPoint.x,solPoint.z,SOL_RALLY.color,.22,2.5,.55,.84);
    solPulse(P.x,P.z,SOL_RALLY.color);sfx('slam');
  }else if(action.kind==='ult'){
    SOL.heal=SOL_HEAL.duration;SOL.nextHeal=1;
    solSky.flag.position.set(P.x,2.55,P.z);
    if(SOL.cine)solShowAllies(SOL.cine);
    solHeal(true);
    ringFx(P.x,P.z,SOL_HEAL.color,.28,2.5,.60,.82);sfx('heal');
  }else solStrike(action);
}
function solPose(dt,raw,t,moving){
  if(!solActive())return;
  if(P.hurtT>0||P.roll>0||!P.alive){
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
  P.face=action.face;hero.g.rotation.y=P.face;
  if(action.kind==='flag'){
    battleWarden.plant(elapsed,t);
    battleWarden.pole.visible=!action.hit||elapsed>.76;
  }else if(action.kind==='ult'){
    battleWarden.raise(elapsed/move.length);
    battleWarden.pole.visible=!action.hit||elapsed>1.44;
  }else battleWarden.swing(elapsed/move.length,action.hand,action.kind==='slash');
  if(!action.hit&&previous<=move.hit&&action.time>=move.hit){action.hit=true;solImpact(action)}
  if(action.time>=move.length){
    battleWarden.pole.visible=true;
    if(action.kind==='basic')P.cd=.13;
    SOL.action=null;
  }
}
function solHaste(){return SOL.rally>0?SOL_RALLY.haste:1}
function solDamage(){return SOL.rally>0?SOL_RALLY.damage:1}
function solSlow(){return SOL.action?.kind==='ult'&&!solMotion.matches?.34:1}
function solReset(){
  Object.assign(SOL,{action:null,rally:0,heal:0,slashCD:0,nextPlus:0,nextHeal:0,hand:1});
  solEndCamera();
  solDial(solGround,0,SOL_RALLY.duration);
  solDial(solSky,0,SOL_HEAL.duration);
  battleWarden.pole.visible=TEAM.active==='support';
}
const solHeroOutline=solTintOutline(hero.g,solOutline);
function solTick(dt,raw){
  SOL.slashCD=Math.max(0,SOL.slashCD-raw);
  if(SOL.rally>0){
    SOL.rally=Math.max(0,SOL.rally-raw);SOL.nextPlus-=raw;
    if(SOL.rally>0&&SOL.nextPlus<=0){SOL.nextPlus+=1.25;if(P.alive)solPulse(P.x,P.z,SOL_RALLY.color);for(const h of SOL.cine?.allies||[])solPulse(h.g.position.x,h.g.position.z,SOL_RALLY.color)}
  }
  if(SOL.heal>0){
    SOL.heal=Math.max(0,SOL.heal-raw);SOL.nextHeal-=raw;
    if(SOL.heal>0&&SOL.nextHeal<=0){SOL.nextHeal+=1;solHeal(false)}
    if(SOL.heal===0){for(const m of Object.values(TEAM.members))m.guard=0;renderHp()}
  }
  const pulse=SOL.rally>0?(solMotion.matches?.32:Math.pow(.5+.5*Math.sin(G.time*8),2)*.88):0;
  solHeroOutline.color.copy(solOutline).lerp(solRed,pulse);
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
      const shift=Math.sin(shot.face+Math.PI/2)*(time-1.43)*1.65;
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
