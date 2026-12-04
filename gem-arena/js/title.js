'use strict';

const TITLE_SHOT={distance:13.2,fov:36,elapsed:0};
const titleMotion=matchMedia('(prefers-reduced-motion: reduce)');
const titleTarget=new THREE.Vector3();
const titleAxis=new THREE.Vector3();
const titleUp=new THREE.Vector3(0,1,0);
const titleDown=new THREE.Vector3(0,-1,0);
const titleArrowStart=new THREE.Vector3();
const titleArrowDirection=new THREE.Vector3();
const TITLE_CYCLE=5.8;
const TITLE_IMPACT=1.12;
const TITLE_RELEASE=.72;
const TITLE_RALLY=1.47;
const TITLE_ENCOUNTER=[
  ['titan',-.55,1.18,1.08],
  ['bouncer',-.76,3.0,.88],
  ['golem',-.29,-.64,.91],
];
const TITLE_ATTACKERS=[
  {h:hero,side:.43,depth:-.8,end:-.15,endDepth:.80,height:1.95,scale:1.13,delay:0},
  {h:hero2,side:.73,depth:-2.5,end:.37,endDepth:-1.8,height:2.23,scale:.96,delay:.16},
  {h:hero3,side:.75,depth:.56,end:.29,endDepth:.95,height:1.39,scale:.98,delay:.31},
];

function titleCamera(){
  camera.position.set(P.x+Math.sin(YAW)*TITLE_SHOT.distance,6.7,P.z+Math.cos(YAW)*TITLE_SHOT.distance);
  camera.lookAt(P.x,2.15,P.z);
  if(camera.fov!==TITLE_SHOT.fov){
    camera.fov=TITLE_SHOT.fov;
    camera.updateProjectionMatrix();
  }
}

function titlePoint(out,side,y,depth){
  const span=TITLE_SHOT.distance*Math.tan(THREE.MathUtils.degToRad(TITLE_SHOT.fov/2))*VW()/VH();
  const sin=Math.sin(YAW),cos=Math.cos(YAW),lateral=side*span;
  return out.set(P.x+cos*lateral+sin*depth,y,P.z-sin*lateral+cos*depth);
}

function titleAim(weapon,target,axis){
  weapon.parent.updateWorldMatrix(true,false);
  weapon.parent.worldToLocal(titleAxis.copy(target));
  titleAxis.sub(weapon.position).normalize();
  weapon.quaternion.setFromUnitVectors(axis,titleAxis);
}

function titleAirPose(h,stretch,altitude,lead){
  lowerBody(h,[.13,.03,-.70-.26*stretch,.64+.22*stretch,.71,.86,.15,altitude,.16+.15*stretch,-.17,0],lead);
}

function tickTitleIntro(dt,t){
  const previous=TITLE_SHOT.elapsed%TITLE_CYCLE;
  TITLE_SHOT.elapsed+=dt;
  const reduced=titleMotion.matches;
  const beat=reduced?.79:TITLE_SHOT.elapsed%TITLE_CYCLE;
  const crossed=mark=>!reduced&&previous<mark&&beat>=mark;
  const target=titlePoint(titleTarget,TITLE_ENCOUNTER[0][1],1.62,TITLE_ENCOUNTER[0][2]);

  for(const [i,enemy] of titleEnemySet.entries()){
    const [,side,depth]=TITLE_ENCOUNTER[i];
    titlePoint(enemy.g.position,side,0,depth);
    enemy.x=enemy.g.position.x;enemy.z=enemy.g.position.z;
    enemy.g.rotation.y=Math.atan2(P.x-enemy.x,P.z-enemy.z);
    const recoil=reduced?0:Math.max(0,1-Math.abs(beat-TITLE_IMPACT-.12)*4);
    const pulse=reduced?0:Math.sin(beat*3+i)*.03;
    enemy.body.scale.set(1-pulse,1+pulse,1-pulse);
    if(i===0){
      enemy.body.rotation.x=-.24*recoil;
      enemy.flash.value=.52*recoil;
      for(const arm of enemy.body.userData.arms)arm.rotation.x=-.35-recoil*.49;
    }
  }

  const reset=ease(clamp((beat-3.0)/2.6));
  const settle=ease(clamp((beat-1.20)/.24));
  for(const {h,side,depth,end,endDepth,height,scale,delay} of TITLE_ATTACKERS){
    const phase=clamp((beat-.14-delay)/1.12);
    const charge=ease(phase);
    const motion=charge*(1-reset);
    const altitude=Math.sin(phase*Math.PI)*height;
    titlePoint(h.g.position,side+(end-side)*motion,0,depth+(endDepth-depth)*motion);
    h.g.visible=true;
    h.g.scale.setScalar(scale*(VW()/VH()<1?.82:1));
    const retreating=reset>0&&reset<.94;
    const animation=retreating?'walk':'idle';
    if(h.current!==animation)h.play(animation);
    h.g.rotation.y=Math.atan2(target.x-h.g.position.x,target.z-h.g.position.z)+(retreating?Math.PI:0);
    h.update(reduced?0:dt);

    const airborne=phase>0&&phase<1;
    if(airborne)titleAirPose(h,charge,altitude,h===hero2?-1:1);
    if(h===hero){
      const follow=beat>=TITLE_IMPACT?Math.sin(Math.PI*clamp((beat-TITLE_IMPACT)/.34)):0;
      armR.rotation.set(-1.26+follow*.87,0,.23-follow*.36);
      elR.rotation.set(-.15,0,0);
      armL.rotation.set(.45,0,-.37);
      sword.visible=true;backSword.visible=false;bow.visible=false;backBow.visible=false;
      sword.rotation.set(0,0,0);
      if(retreating)sword.userData.r.rotation.set(Math.PI/2-.5,0,0);
      else{
        titleAim(sword.userData.r,target,titleUp);
        sword.userData.r.rotateZ(-follow*.96);
      }
    }else if(h===hero2){
      // Use Wren’s existing draw pose and animate the title arrow separately.
      bow2.visible=true;
      pickPose(h,'bow',!retreating,t,reduced||beat<TITLE_RELEASE||beat>5.5||crossed(TITLE_RELEASE)?1.14:.12);
      if(airborne)titleAirPose(h,charge,altitude,-1);
      titleAim(nock2,target,titleDown);
      if(crossed(TITLE_RELEASE))nock2.getWorldPosition(titleArrowStart);
    }else if(beat>=TITLE_RALLY-.52&&beat<TITLE_RALLY-.52+WARDEN_PLANT_TIME){
      pickWarden.plant(beat-TITLE_RALLY+.52,t);
      h.parts.air.position.y=altitude;
    }else{
      pickWarden.pose(t,.36*(1-settle));
      const [lead]=h.parts.arms;
      lead.rotation.set(-1.04-.40*charge,-.2,-.28);
      h.parts.elbows[0].rotation.x=-.36;
    }
  }

  if(!reduced){
    const arrow=clamp((beat-TITLE_RELEASE)/.28);
    flyA.visible=arrow>0&&arrow<1;
    if(flyA.visible){
      flyA.position.copy(titleArrowStart).lerp(target,arrow);
      titleArrowDirection.copy(target).sub(titleArrowStart).normalize();
      flyA.quaternion.setFromUnitVectors(titleDown,titleArrowDirection);
    }
    if(crossed(TITLE_IMPACT)){
      const kael=hero.g.position;
      streakFx(kael.x,1.82,kael.z,hero.g.rotation.y,2.8,{life:.33,w:.21});
      ringFx(target.x,target.z,0xf5c76b,.75,2.8,.42,.65);
    }
    if(crossed(TITLE_RALLY)){
      const sol=hero3.g.position;
      ringFx(sol.x,sol.z,0xb594fa,.45,2.75,.72,.85);
    }
  }
  tickFx(dt);
}

function resetTitleIntro(){
  TITLE_SHOT.elapsed=0;
  for(const {h} of TITLE_ATTACKERS)h.play('idle');
  nock2.quaternion.identity();
  flyA.visible=false;
  sword.userData.r.rotation.set(Math.PI/2-.5,0,0);
  PK.onc=null;PK.ik=null;
}
