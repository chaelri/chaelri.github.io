'use strict';

const TITLE_SHOT={distance:14.2,fov:35,elapsed:0};
const titleMotion=matchMedia('(prefers-reduced-motion: reduce)');
const titleTarget=new THREE.Vector3();
const titleAxis=new THREE.Vector3();
const titleDown=new THREE.Vector3(0,-1,0);
/* the arena itself is the backdrop: the menus stand on the path between the library and the geode */
const MENU_SPOT={x:-1,z:-11};
/* One looping scene. The warden nods off on guard, the swordsman tiptoes to the purple chest, the archer tracks him,
   then the warden wakes and slams the banner: everyone jumps, and the monsters creeping up behind them run for it. */
const TITLE_LOOP=14,TITLE_SLAM=4.6;
const TITLE_CAST={
  kael:{h:hero,side:-.6,depth:-.7,scale:1.34,turn:.62},
  wren:{h:hero2,side:.62,depth:-.7,scale:1.26,turn:-.95},
  sol:{h:hero3,side:.03,depth:-2.5,scale:1.4,turn:-.08},
};
const TITLE_CHESTS=[
  {tier:3,side:-.23,depth:-.75,scale:1,face:.3,wobble:[3.2,TITLE_SLAM],lamp:{x:0,z:0,c:[.78,.42,1],r:4.6,k:0}},
  {tier:1,side:.36,depth:-.5,scale:1,face:-.25,wobble:[9.2,10],lamp:{x:0,z:0,c:[1,.78,.4],r:4,k:0}},
];
/* A pose is a list of these channels; anything left out is 0. l/k: legs and knees, w: stance width, y: air, s*: spine, n*: head,
   a/b: arm and elbow (0 = left of the body, 1 = weapon side), st: steps forward, wk: how much the legs walk, grip: blade angle / banner lift, rest: bow lowered, draw: bow string */
const TITLE_CH=['hy','l0','l1','k0','k1','w','y','sx','sy','sz','nx','ny','nz','a0x','a0y','a0z','b0x','b0z','a1x','a1y','a1z','b1x','b1z','st','wk','turn','grip','rest','draw'];
const titleKeys=list=>list.map(([at,...poses])=>{const p=Object.assign({},...poses);return[at,TITLE_CH.map(c=>p[c]||0)]});
const HIP_HAND={a0x:.25,a0z:-.85,b0z:1.5,b0x:-.35};

/* Kael: a show-off who cannot leave a shiny thing alone */
const T_KAEL={
  cocky:{hy:.12,l0:-.12,l1:.12,k1:.12,w:.15,sx:-.1,sy:.1,nz:.1,nx:-.05,...HIP_HAND,a1x:-.5,a1z:.3,b1x:-2.15,grip:Math.PI-.55},
  peek:{turn:.35,hy:.2,l0:-.35,l1:.2,k0:.6,k1:.35,w:.1,sx:.25,ny:.25,nz:-.15,a0x:-.6,a0z:-.3,b0x:-1.5,a1x:.35,a1z:.45,b1x:-.5,grip:Math.PI},
  sneak:{turn:.6,l0:-.85,l1:-.45,k0:1.35,k1:1.15,w:.06,sx:.6,nx:-.3,a0x:-1.5,a0z:-.25,b0x:-1.5,a1x:.9,a1z:.5,b1x:-.3,wk:.55,grip:Math.PI},
  reach:{turn:.6,l0:-1.05,l1:.35,k0:1.3,k1:.6,w:.12,sx:.55,sy:.3,nx:-.15,a0x:-1.75,a0z:.05,b0x:-.1,a1x:.7,a1z:.6,b1x:-.4,grip:Math.PI},
  jump:{l0:-.5,l1:.35,k0:.9,k1:.9,w:.3,y:.75,sx:-.28,nx:-.2,a0x:-.5,a0z:-2.2,b0x:-.3,a1x:-.4,a1z:2,b1x:-.3,grip:Math.PI},
  innocent:{hy:-.2,l0:-.05,l1:.05,k1:.05,w:.1,sx:-.06,sy:-.25,nx:-.28,ny:-.55,nz:-.12,a0x:-2.2,a0z:-.75,b0x:-1.9,a1x:.35,a1z:.2,b1x:-.2,grip:Math.PI},
  dare:{hy:.3,l0:-.5,l1:.35,k0:.5,k1:.15,w:.16,sx:.08,sy:-.35,nx:.05,...HIP_HAND,a1x:-1.5,a1z:.1,b1x:-.1,grip:Math.PI,turn:.25},
  dip:{l0:-.7,l1:-.55,k0:1.35,k1:1.2,w:.14,sx:.25,a0x:.4,a0z:-.4,b0x:-.8,a1x:-.7,a1z:.65,b1x:-1.75,grip:Math.PI},
  cheer:{l0:-.7,l1:.2,k0:1.1,k1:.8,w:.12,y:.6,sx:-.12,nx:-.2,a0x:-.6,a0z:-.5,b0x:-1.8,a1x:-2.85,a1z:.25,b1x:-.1,grip:Math.PI},
};
const T_KAEL_KEYS=titleKeys([
  [0,T_KAEL.cocky],[.7,T_KAEL.cocky],[1.1,T_KAEL.peek],[1.6,T_KAEL.peek],[1.95,T_KAEL.sneak],[3.2,T_KAEL.sneak,{st:1.15}],[3.65,T_KAEL.reach,{st:1.2}],[TITLE_SLAM,T_KAEL.reach,{st:1.26}],
  [TITLE_SLAM+.26,T_KAEL.jump,{st:.95}],[TITLE_SLAM+.56,T_KAEL.dip,{st:.55}],[5.6,T_KAEL.innocent,{st:.1}],[7.3,T_KAEL.innocent],
  [7.75,T_KAEL.dare],[9,T_KAEL.dare],[9.4,T_KAEL.dip],[9.62,T_KAEL.cheer],[9.9,T_KAEL.dip],[10.12,T_KAEL.cheer],[10.4,T_KAEL.dip],
  [11,T_KAEL.cocky,{grip:T_KAEL.cocky.grip}],[TITLE_LOOP,T_KAEL.cocky]]);

/* Sol: patient, heavy, and very tired of these two */
const T_SOL={
  guard:{w:.2,sx:-.04,...HIP_HAND,a1x:-.55,a1z:.42,b1x:-.65},
  nod:{w:.2,l0:-.1,l1:-.1,k0:.2,k1:.2,sx:.16,sz:-.1,nx:.42,nz:-.22,a0x:-.2,a0z:-.12,b0x:-.3,a1x:-.75,a1z:.35,b1x:-.65},
  sleep:{w:.2,l0:-.35,l1:-.35,k0:.7,k1:.7,sx:.34,sz:-.24,nx:.75,nz:-.42,a0x:-.3,a0z:-.08,b0x:-.25,a1x:-.8,a1z:.35,b1x:-.7},
  wake:{w:.24,sx:-.2,nx:-.2,ny:-.4,a0x:-.3,a0z:-.8,b0x:-.6,a1x:-1.75,a1z:.35,b1x:-.5,grip:.75,y:.08},
  slam:{w:.32,l0:-.6,l1:-.6,k0:1.2,k1:1.2,sx:.26,nx:-.15,ny:-.5,a0x:.3,a0z:-.95,b0x:-.5,a1x:-.85,a1z:.4,b1x:-.35},
  scold:{w:.24,hy:-.18,sx:.04,sy:-.2,nx:.05,ny:-.4,a0x:-1.45,a0z:-.35,b0x:-.1,a1x:-.55,a1z:.42,b1x:-.65},
};
const T_SOL_KEYS=titleKeys([
  [0,T_SOL.nod],[.8,T_SOL.guard,{nx:.2}],[1.7,T_SOL.nod],[3,T_SOL.sleep],[4,T_SOL.sleep],[4.32,T_SOL.wake],[4.45,T_SOL.wake],[TITLE_SLAM,T_SOL.slam],[5.1,T_SOL.slam],
  [5.6,T_SOL.scold],[7.2,T_SOL.scold],[7.9,T_SOL.guard,{ny:.45}],[9,T_SOL.guard,{ny:.5}],[9.8,T_SOL.guard,{ny:-.4}],[11,T_SOL.guard,{ny:-.1}],[12.3,T_SOL.guard,{nx:.12}],[TITLE_LOOP,T_SOL.nod]]);

/* Wren: all focus, no patience. The bow arms come from the hero-pick pose until rest takes over */
const T_WREN={
  aim:{hy:-.25,l0:-.4,l1:.35,k0:.35,k1:.25,w:.2,sx:.03,sy:.25,draw:.42},
  tense:{hy:-.25,l0:-.6,l1:.4,k0:.7,k1:.4,w:.24,sx:-.04,sy:.25,draw:1.1},
  start:{l0:-.3,l1:.2,k0:.6,k1:.5,w:.26,y:.4,sx:-.18,nx:-.15,draw:.42,a0x:-1,a0z:-.9,b0x:-.4,a1x:-1.2,a1z:1.1,b1x:-.9,rest:1},
  sigh:{hy:.12,l0:-.12,l1:.08,k0:.05,w:.13,sx:.1,nx:.32,a0x:-.12,a0z:-.28,b0x:-.35,a1x:.25,a1z:.85,b1z:-1.5,b1x:-.35,rest:1},
  tap:{hy:.12,l0:-.22,l1:.06,w:.13,sx:-.07,sy:.1,nz:.12,a0x:-.12,a0z:-.28,b0x:-.35,a1x:.25,a1z:.85,b1z:-1.5,b1x:-.35,rest:1},
  hat:{hy:-.1,l0:-.16,l1:.1,k1:.1,w:.13,sx:.1,nx:.3,nz:-.12,a0x:-.12,a0z:-.28,b0x:-.35,a1x:-2.5,a1z:.55,b1x:-.75,b1z:-.55,rest:1},
};
const T_WREN_KEYS=titleKeys([
  [0,T_WREN.aim],[1.9,T_WREN.aim],[3.6,T_WREN.tense],[TITLE_SLAM,T_WREN.tense],[TITLE_SLAM+.2,T_WREN.start],[5.2,T_WREN.sigh],[6.2,T_WREN.sigh],
  [6.8,T_WREN.tap],[9.2,T_WREN.tap],[9.8,T_WREN.hat],[10.9,T_WREN.hat],[11.6,T_WREN.tap],[12.4,T_WREN.aim],[TITLE_LOOP,T_WREN.aim]]);

/* gem monsters behind the heroes. x/z: sideways and depth from the middle of the shot, creep: how far they sneak in before the slam */
const TITLE_MONSTERS=[
  {type:'golem',el:'fire',x:-9.6,z:-5,creep:[1.1,1],pace:2.1,size:1.1},
  {type:'shard',el:'fire',x:-7.9,z:-2.6,creep:[.9,.6],pace:4.2,size:1.1},
  {type:'shard',el:'water',x:-4.1,z:-5.2,creep:[.4,1.2],pace:4.6,size:1.25},
  {type:'mage',el:'fire',x:-3.2,z:-6.6,creep:[.3,.8],pace:0,size:1.1,air:1.5},
  {type:'bouncer',el:'fire',x:3.9,z:-6.6,creep:[-.2,1.3],pace:3.4,size:1.1},
  {type:'spitter',el:'water',x:8.9,z:-3.6,creep:[-.8,.7],pace:3.8,size:1.15},
];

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

const titleSpan=(u,a,b)=>clamp((u-a)/(b-a));
const titleBump=(u,a,b)=>Math.sin(Math.PI*titleSpan(u,a,b));
const titleFit=()=>Math.min(1,VW()/VH()/1.72); // narrow windows: everything shrinks together so nobody overlaps

/* sets the whole body from one pose. The hips drop just enough to keep the lower foot on the ground */
function titleBody(h,p,beat){
  const {arms,elbows,neck,spine}=h.parts,step=p.st*4.6;
  const l0=p.l0+Math.sin(step)*p.wk,l1=p.l1-Math.sin(step)*p.wk;
  const k0=p.k0+Math.max(0,Math.cos(step))*p.wk,k1=p.k1+Math.max(0,-Math.cos(step))*p.wk;
  const reach=(leg,knee)=>Math.cos(p.w)*(.29*Math.cos(leg)+.27*Math.cos(leg+knee));
  h.g.rotation.y+=p.turn;
  lowerBody(h,[p.hy,.56-Math.max(reach(l0,k0),reach(l1,k1)),l0,l1,k0,k1,p.w,p.y,p.sx,p.sy,p.st],1);
  spine.rotation.z+=p.sz+beat*.02;
  neck.rotation.x+=p.nx;neck.rotation.y+=p.ny;neck.rotation.z+=p.nz-p.sz*.5;
  const set=(joint,x,y,z,k)=>{const r=joint.rotation;r.set(r.x+(x-r.x)*k,r.y+(y-r.y)*k,r.z+(z-r.z)*k)};
  const k=h===hero2?p.rest:1;
  set(arms[0],p.a0x+beat*.03,p.a0y,p.a0z-beat*.03,k);set(elbows[0],p.b0x,0,p.b0z,k);
  set(arms[1],p.a1x+beat*.03,p.a1y,p.a1z+beat*.03,k);set(elbows[1],p.b1x,0,p.b1z,k);
}

const titlePose=(keys,u)=>{const v=kfLerp(keys,u),p={};TITLE_CH.forEach((c,i)=>p[c]=v[i]);return p};

function titlePlace(c){
  const {h}=c;
  titlePoint(h.g.position,c.side,0,c.depth);
  h.g.visible=true;
  h.g.scale.setScalar(c.scale*titleFit());
  h.g.rotation.y=Math.atan2(camera.position.x-h.g.position.x,camera.position.z-h.g.position.z)+c.turn;
  if(h.current!=='idle')h.play('idle');
}

function titleKael(u,t,beat){
  const p=titlePose(T_KAEL_KEYS,u);
  if(u>1.95&&u<3.2)p.y+=Math.abs(Math.sin(p.st*4.6))*.07;                     // tiptoe
  if(u>3.65&&u<TITLE_SLAM)p.a0z+=Math.sin(t*22)*.09;                          // itchy fingers
  if(u>5.6&&u<7.3)p.nz+=Math.sin((u-5.6)*7.4)*.12*titleBump(u,5.6,7.3);       // whistling, nothing to see here
  if(u>7.75&&u<9)p.a1x+=Math.sin((u-7.75)*10)*.09*titleBump(u,7.75,9);        // wags the blade at Wren
  if(u<.9||u>11)p.sz+=Math.sin(t*2.6)*.05;
  titleBody(hero,p,beat);
  sword.visible=true;backSword.visible=false;bow.visible=false;backBow.visible=false;
  sword.rotation.set(0,0,0);
  sword.userData.r.rotation.set(p.grip+Math.PI*4*ease(titleSpan(u,10.45,11.5)),0,0); // twirls it back onto the shoulder
}

function titleWren(u,t,beat){
  const p=titlePose(T_WREN_KEYS,u),{arms}=hero2.parts;
  if(u>5.3&&u<6.5)p.ny+=Math.sin((u-5.3)*9)*.3*titleBump(u,5.3,6.5);          // shakes her head at them
  if(u>6.8&&u<9.2)p.l0-=Math.max(0,Math.sin((u-6.8)*13))*.22;                 // taps a foot
  if(u>3.6&&u<TITLE_SLAM)p.sz+=Math.sin(t*30)*.012;                           // string at full draw
  bow2.visible=true;
  pickPose(hero2,'bow',true,t,p.draw);
  arms[0].position.lerp(arm2Home.l,p.rest);arms[1].position.lerp(arm2Home.r,p.rest);
  titleBody(hero2,p,beat);
  nock2.visible=p.rest<.05;
  titleTarget.copy(hero.g.position).setY(1.6);
  titleAim(nock2,titleTarget,titleDown);
}

const titleUp=new THREE.Vector3(0,1,0),titleButt=new THREE.Vector3(),POLE_HOME=pickWarden.pole.position.clone();
function titleSol(u,t,beat){
  const p=titlePose(T_SOL_KEYS,u),pole=pickWarden.pole;
  if(u>1.7&&u<4)p.nx+=Math.sin((u-1.7)*2.6)*.08;                              // snoring
  if(u>5.7&&u<7.1)p.ny+=Math.sin((u-5.7)*9)*.32*titleBump(u,5.7,7.1);         // a slow, firm no
  pickWarden.animate(t);
  titleBody(hero3,p,beat*1.4);
  /* the banner stands on the ground and the hand slides along it, unless the pose lifts it */
  pole.position.copy(POLE_HOME);
  pole.getWorldPosition(titleTarget);
  titleTarget.y+=20;
  titleAim(pole,titleTarget,titleUp);
  pole.updateWorldMatrix(false,false);
  const scale=hero3.g.scale.y,gap=pole.localToWorld(titleButt.set(0,-.55,0)).y/scale-p.grip;
  pole.position.addScaledVector(titleAxis,-gap);
}

/* little signs over their heads, since a gem has no face: [who, sign, from, to, how many, colour] */
const TITLE_SIGNS=[['sol','z',2,4.2,3,'#e9dcff'],['sol','!',4.2,4.75,1,'#ffd873'],['kael','!',TITLE_SLAM,5.2,1,'#ff8d9c'],['kael','\u266a',5.7,7.3,2,'#fff1c9'],['wren','\u2026',5.4,6.8,1,'#d9fff0']];
let titleSigns=null;
function buildTitleSign([who,text,from,to,count,color]){
  const map=sigTex(x=>{x.font="700 92px Fredoka,system-ui,sans-serif";x.textAlign='center';x.textBaseline='middle';x.lineJoin='round';x.lineWidth=20;x.strokeStyle='#1c1315';x.strokeText(text,64,66);x.fillStyle=color;x.fillText(text,64,66)});
  const list=[...Array(count)].map(()=>{const s=new THREE.Sprite(new THREE.SpriteMaterial({map,transparent:true,depthTest:false,depthWrite:false,toneMapped:false}));s.renderOrder=9;s.visible=false;scene.add(s);return s});
  return {who,text,from,to,list};
}
function tickTitleSigns(u){
  if(!titleSigns&&u>1.5)titleSigns=TITLE_SIGNS.map(buildTitleSign); // built late, so the web font is in
  if(!titleSigns)return;
  for(const {who,text,from,to,list} of titleSigns){
    const {h}=TITLE_CAST[who],fit=titleFit();
    list.forEach((s,i)=>{
      const drift=list.length>1,life=drift?1.2:to-from,age=u-from-i*(life/list.length),k=drift?(age%life)/life:age/life;
      s.visible=age>0&&u<to&&k<1;
      if(!s.visible)return;
      h.parts.neck.getWorldPosition(s.position);
      const side=drift?.55+k*.5+Math.sin(k*7+i)*.1:0,pop=Math.min(1,k*(drift?4:9));
      s.position.x+=Math.cos(YAW)*side*fit;s.position.z-=Math.sin(YAW)*side*fit;
      s.position.y+=(drift?1+k*.9:1.75+(1-pop)*-.3)*fit;
      s.scale.setScalar((drift?.45+k*.35:.95)*pop*fit);
      s.material.opacity=Math.min(1,(1-k)*(drift?2.5:5));
    });
  }
}
const hideTitleSigns=()=>{if(titleSigns)for(const {list} of titleSigns)for(const s of list)s.visible=false};

/* the banner lands: a ring, grit, and one hop for everything on the ground */
function titleSlam(){
  const pole=pickWarden.pole;
  pole.updateWorldMatrix(true,false);
  const {x,z}=pole.localToWorld(titleButt.set(0,-.55,0));
  ringFx(x,z,0xfff0c8,.3,3.4,.55,.8);ringFx(x,z,0xc07dff,.2,2.2,.45,.7);
  for(let i=0;i<10;i++){const a=i/10*6.283;trail(x+Math.cos(a)*.7,.15+Math.random()*.3,z+Math.sin(a)*.7,'br3',.6,1.2)}
}

let titleChests=null,titleMonsters=null;
const TITLE_INK=silM(0x2a1a16);
function buildTitleMonster(spec){
  const T=TYPES[spec.type],cols=ECOL[spec.el][spec.type],g=new THREE.Group(),body=new THREE.Group();
  const add=(parent,geo,mat,size)=>{const m=new THREE.Mesh(geo,mat);m.castShadow=true;parent.add(m);addHull(m,.06,TITLE_INK,size);return m};
  g.add(body);
  decorate(spec.type,body,T,cols);
  for(const part of [...body.children])if(part.__eg)add(part,part.__eg,gemMat(cols[0],cols[1],1.2),part.scale.x); // in a run these are instanced
  const core=new THREE.Group();core.scale.setScalar(T.size);body.add(core);
  add(core,tGeo[spec.type],gemMat(cols[0],cols[1],.8),T.size);
  scene.add(g);
  const ph=Math.random()*6.28;
  return {...spec,g,body,ph,hop:ph};
}

/* they inch closer in small hops while the heroes are busy, leap at the slam and bolt home */
function tickTitleMonster(m,u,t,dt){
  const flee=ease(titleSpan(u,TITLE_SLAM+.45,TITLE_SLAM+1.35));
  const near=u<TITLE_SLAM+.45?.45+.55*titleSpan(u,0,TITLE_SLAM-.6):u<7?1-flee:.45*titleSpan(u,7,TITLE_LOOP);
  const run=titleSpan(u,TITLE_SLAM+.35,TITLE_SLAM+.55)*(1-titleSpan(u,TITLE_SLAM+1.3,TITLE_SLAM+1.7)),fit=titleFit();
  m.hop+=dt*(m.pace*.5+(9-m.pace*.5)*run);
  const x=(m.x+m.creep[0]*near)*fit,z=m.z+m.creep[1]*near,sin=Math.sin(YAW),cos=Math.cos(YAW);
  const heavy=m.type==='golem',wave=Math.abs(Math.sin(m.hop));
  const leap=titleBump(u,TITLE_SLAM+.05,TITLE_SLAM+.45)*(heavy?.35:.95);
  const float=m.type==='mage'?m.air+Math.sin(t*1.7+m.ph)*.14:wave*(heavy?.06:.34);
  m.g.position.set(P.x+cos*x+sin*z,float+leap,P.z-sin*x+cos*z);
  m.g.scale.setScalar(m.size*fit);
  m.g.rotation.y=YAW+Math.atan2(-x,-z)*.5+Math.PI*ease(run);
  const squash=m.type==='mage'?Math.sin(t*2.2+m.ph)*.03:(.5-wave)*(heavy?.05:.16)-leap*.12;
  m.body.scale.set(1+squash*.6,1-squash,1+squash*.6);
  m.body.rotation.z=heavy?Math.sin(t*m.pace*.5+m.ph)*.09:Math.sin(t*2.3+m.ph)*.05;
  m.body.rotation.x=near*.12*(1-run)+.25*run;
  if(m.body.userData.arms)m.body.userData.arms.forEach((a,i)=>{a.position.y=(.3+Math.max(0,Math.sin(t*m.pace+i*Math.PI))*.16)*TYPES.golem.size+leap*.8});
  if(m.body.userData.orb&&m.type==='mage')m.body.userData.orb.rotation.y=t*2;
}

function tickTitleChest(c,u,t,reduced){
  const {g}=c,hop=reduced?0:titleBump(u,TITLE_SLAM+.02,TITLE_SLAM+.36)*.32;
  const [from,to]=c.wobble,shake=reduced?0:titleBump(u,from,to)*Math.sin(t*26)*.045;
  titlePoint(g.position,c.side,hop,c.depth);
  g.rotation.set(0,YAW+c.face,shake+hop*.2);
  g.scale.setScalar(c.scale*titleFit());
  c.lamp.x=g.position.x;c.lamp.z=g.position.z;c.lamp.k=.8+(reduced?0:Math.sin(t*2.3+c.side*9)*.18);
  const ring=g.userData.crownRing;
  if(ring){const p=reduced?.3:t*.7%1;ring.scale.setScalar(.92+p*.34);ring.material.opacity=.78*(1-p)}
}

function tickTitleIntro(dt,t){
  const reduced=titleMotion.matches,before=TITLE_SHOT.elapsed%TITLE_LOOP;
  TITLE_SHOT.elapsed+=reduced?0:dt;
  const u=reduced?.4:TITLE_SHOT.elapsed%TITLE_LOOP,beat=reduced?0:Math.sin(t*2.2);
  if(reduced)t=0;
  flyA.visible=false;
  for(const c of Object.values(TITLE_CAST)){titlePlace(c);c.h.update(reduced?0:dt)}
  titleKael(u,t,beat);titleSol(u,t,beat);titleWren(u,t,beat);
  if(titleChests)for(const c of titleChests)tickTitleChest(c,u,t,reduced);
  if(titleMonsters)for(const m of titleMonsters)tickTitleMonster(m,u,t,reduced?0:dt);
  if(before<TITLE_SLAM&&u>=TITLE_SLAM)titleSlam();
  if(!reduced)tickTitleSigns(u);
  tickFx(dt);
}

function resetTitleIntro(){
  hideTitleSigns();
  TITLE_SHOT.elapsed=0;
  for(const {h} of Object.values(TITLE_CAST))h.play('idle');
  hero2.parts.arms[0].position.copy(arm2Home.l);hero2.parts.arms[1].position.copy(arm2Home.r);
  nock2.quaternion.identity();
  pickWarden.pole.position.copy(POLE_HOME);
  flyA.visible=false;
  sword.userData.r.rotation.set(Math.PI/2-.5,0,0);
  PK.onc=null;PK.ik=null;
}

/* menus happen in the arena. Off again before any mode starts, so each one sets up its own ground */
function menuArena(on,chest){
  if(typeof mvOff==='function')mvOff();
  if(typeof pickArena==='function')pickArena(false); /* out of the hero's stadium before the lights change */
  if(typeof brMapShow!=='function')return;
  if(on&&!BR.on){for(const r of rocks)scene.remove(r.g);rocks.length=0;brMapShow(true);brRoomsReset();BRL.arms.rotation.y=.35;brFrame({x:0,z:0,r:999,nx:0,nz:0,nr:0},[]);P.x=MENU_SPOT.x;P.z=MENU_SPOT.z;camT.set(P.x,0,P.z);for(const {lamp} of TITLE_CHESTS)if(!BR_LAMPS.includes(lamp))BR_LAMPS.push(lamp)}
  else if(!on&&!BR.on)brMapShow(false);
  const show=!!(on&&chest);
  if(show&&!titleChests){
    titleChests=TITLE_CHESTS.map(c=>{const g=brChest(new THREE.Group(),c.tier);scene.add(g);return Object.assign(c,{g})});
    titleMonsters=TITLE_MONSTERS.map(buildTitleMonster);
  }
  for(const o of [...titleChests||[],...titleMonsters||[]])o.g.visible=show;
  for(const {lamp} of TITLE_CHESTS)lamp.k=0;
}
