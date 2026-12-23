'use strict';

const TITLE_SHOT={distance:14.2,fov:35,elapsed:0};
const titleMotion=matchMedia('(prefers-reduced-motion: reduce)');
const titleTarget=new THREE.Vector3();
const titleAxis=new THREE.Vector3();
const titleDown=new THREE.Vector3(0,-1,0);
/* the arena itself is the backdrop: the menus stand on the path between the library and the geode */
const MENU_SPOT={x:-1,z:-11},TITLE_LAMP={x:0,z:0,c:[1,.78,.4],r:4.4,k:0};
/* three rivals, one chest: everyone wants it and nobody has moved yet */
const TITLE_ATTACKERS=[
  {h:hero,side:-.46,depth:-.4,scale:1.4,turn:.72},
  {h:hero2,side:.48,depth:-.6,scale:1.28,turn:-1.05},
  {h:hero3,side:.07,depth:-2.3,scale:1.42,turn:-.12},
];
const TITLE_CHEST={side:.02,depth:-1,scale:1.1};
/* battle stances facing the others, in lowerBody order: [hip turn, hip drop, front leg, back leg, front knee, back knee, stance width, air, lean, twist, step] */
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

function tickTitleIntro(dt,t){
  TITLE_SHOT.elapsed+=dt;
  const reduced=titleMotion.matches;
  const wind=reduced?0:Math.sin(t*2.1)*.032+Math.sin(t*4.7)*.012;
  const target=titlePoint(titleTarget,TITLE_ATTACKERS[0].side,1.7,TITLE_ATTACKERS[0].depth); /* Wren aims at Kael */
  if(titleChest){titlePoint(titleChest.position,TITLE_CHEST.side,0,TITLE_CHEST.depth);titleChest.rotation.y=YAW+.32;titleChest.scale.setScalar(TITLE_CHEST.scale);
    TITLE_LAMP.x=titleChest.position.x;TITLE_LAMP.z=titleChest.position.z;TITLE_LAMP.k=.95+(reduced?0:Math.sin(t*2.3)*.2)}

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
      armL.rotation.set(-1.25,0,-.3-wind*.7); // free hand out toward the chest
      sword.visible=true;backSword.visible=false;bow.visible=false;backBow.visible=false;
      sword.rotation.set(0,0,0);
      sword.userData.r.rotation.set(Math.PI,0,0);
    }else if(h===hero2){
      bow2.visible=true;
      pickPose(h,'bow',true,t,.42);
      titleAim(nock2,target,titleDown);
    }else{
      pickWarden.pose(t,0);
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

/* menus happen in the arena. Off again before any mode starts, so each one sets up its own ground */
let titleChest=null;
function menuArena(on,chest){
  if(typeof brMapShow!=='function')return;
  if(on&&!BR.on){for(const r of rocks)scene.remove(r.g);rocks.length=0;brMapShow(true);brRoomsReset();BRL.arms.rotation.y=.35;brFrame({x:0,z:0,r:999,nx:0,nz:0,nr:0},[]);P.x=MENU_SPOT.x;P.z=MENU_SPOT.z;camT.set(P.x,0,P.z);if(!BR_LAMPS.includes(TITLE_LAMP))BR_LAMPS.push(TITLE_LAMP)}
  else if(!on&&!BR.on)brMapShow(false);
  if(on&&chest&&!titleChest)scene.add(titleChest=brChest(new THREE.Group(),1));
  if(titleChest)titleChest.visible=!!(on&&chest);TITLE_LAMP.k=0;
}
