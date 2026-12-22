'use strict';

const TITLE_SHOT={distance:14.2,fov:35,elapsed:0};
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
const TITLE_RALLY=1.60;
const TITLE_ENCOUNTER=[
  ['titan',-.48,-.9,1.08],
  ['bouncer',-.72,.6,.88],
  ['golem',-.34,-2.4,.91],
];
const TITLE_ATTACKERS=[
  {h:hero,side:.06,depth:-.5,scale:1.4,turn:-1.15},
  {h:hero2,side:.71,depth:-.9,scale:1.25,turn:-1.2},
  {h:hero3,side:.41,depth:-1.4,scale:1.35,turn:-.95},
];
/* battle stances facing the titan, in lowerBody order: [hip turn, hip drop, front leg, back leg, front knee, back knee, stance width, air, lean, twist, step] */
const TITLE_STANCE=new Map([
  [hero,[.25,.27,-.85,.6,.95,.4,.16,0,.3,-.35,0]],
  [hero2,[-.3,.16,-.55,.45,.5,.25,.22,0,.08,.3,0]],
  [hero3,[.2,.24,-.75,.55,.85,.35,.18,0,.34,-.2,0]],
]);

function titleCamera(){
  const sway=titleMotion.matches?0:Math.sin(TITLE_SHOT.elapsed*.42)*.28;
  const lift=titleMotion.matches?0:Math.sin(TITLE_SHOT.elapsed*.31)*.08;
  camera.position.set(P.x+Math.sin(YAW)*TITLE_SHOT.distance+sway,5.5+lift,P.z+Math.cos(YAW)*TITLE_SHOT.distance-sway*.6);
  camera.lookAt(P.x,1.85+lift*.5,P.z);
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
  TITLE_SHOT.elapsed+=dt;
  const reduced=titleMotion.matches;
  const wind=reduced?0:Math.sin(t*2.1)*.032+Math.sin(t*4.7)*.012;
  const target=titlePoint(titleTarget,TITLE_ENCOUNTER[0][1],1.62,TITLE_ENCOUNTER[0][2]);

  for(const [i,enemy] of titleEnemySet.entries()){
    const [,side,depth]=TITLE_ENCOUNTER[i];
    titlePoint(enemy.g.position,side,0,depth);
    enemy.x=enemy.g.position.x;enemy.z=enemy.g.position.z;
    enemy.g.rotation.y=Math.atan2(P.x-enemy.x,P.z-enemy.z);
    enemy.flash.value=0;
    const pulse=reduced?0:Math.sin(t*2.2+i)*.025;
    enemy.body.scale.set(1-pulse,1+pulse,1-pulse);
    if(i===0){
      enemy.body.rotation.x=reduced?0:Math.sin(t*1.6)*.03;
      for(const arm of enemy.body.userData.arms)arm.rotation.x=-.35+(reduced?0:Math.sin(t*1.9)*.08);
    }
  }

  flyA.visible=false;
  for(const {h,side,depth,scale,turn} of TITLE_ATTACKERS){
    titlePoint(h.g.position,side,0,depth);
    h.g.visible=true;
    h.g.scale.setScalar(scale*(VW()/VH()<1?.82:1));
    if(h.current!=='idle')h.play('idle');
    h.g.rotation.y=Math.atan2(camera.position.x-h.g.position.x,camera.position.z-h.g.position.z)+(turn||0);
    h.update(reduced?0:dt);
    h.parts.spine.rotation.z+=wind;
    h.parts.neck.rotation.z+=wind*.6;
    lowerBody(h,TITLE_STANCE.get(h),1); // before aiming, so weapons aim from the final pose

    if(h===hero){
      armR.rotation.set(-2.45+wind*.5,.15,.75); // sword cocked back over the shoulder, ready to cut
      elR.rotation.set(-1.15,0,0);
      armL.rotation.set(-1.25,0,-.3-wind*.7); // free hand out toward the titan
      sword.visible=true;backSword.visible=false;bow.visible=false;backBow.visible=false;
      sword.rotation.set(0,0,0);
      sword.userData.r.rotation.set(Math.PI,0,0);
    }else if(h===hero2){
      bow2.visible=true;
      pickPose(h,'bow',true,t,.42);
      titleAim(nock2,target,titleDown);
    }else{
      pickWarden.pose(t,0);
      const [lead]=h.parts.arms;
      lead.rotation.set(-1.5,-.15,-.3+wind*.4);
      h.parts.elbows[0].rotation.x=-.2;
      titleAim(pickWarden.pole,target,titleUp); // banner levelled like a spear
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
