'use strict';
/* ================= Kiln: the Walking Foundry (tank) =================
   The tall one: longer legs and arms than anybody else, a furnace for a chest, fists like anvils.
   Basic   : Hammerfall: hook, hook, then both fists down. The slam leaves a pool of lava.
   Passive : Home Fire: his own lava burns everyone else and builds his shield while he stands in it.
   E       : Chain Hook: a chain down a line. The first one it catches is reeled in; dragged through lava, they are scorched.
   R       : Forge Throw: picks up whoever is in front of him and throws them where you steer: up over his head and behind him, a beat of strain, then away.
             They fly, hit the ground, bounce and plough on through it, and the furrow is lava. A wall in the way hurts more.
             Nobody in reach: he tears a slab out of the ground and throws that.
   F (Ult) : Meltdown: the furnace blows and he grows. For 8 s every punch is a slam, he takes a third less, and E and R are ready again.
   The loop: hook them in, slam, throw them into the wall, hook them back through the fire.
   One set of rules for you, the rivals and the other phone (u is P or a rival); js/koa-iris.js runs the clock. */
const KN={lift:.92,arm:1.1,poolR:2.15,poolDur:4.6,poolTick:.7,cap:18,feed:4,hook:10.5,hookV:36,reelV:27,near:1.75,grab:3.2,lob:5.4,far:8.2,crash:2.8,hoist:.52,fly:.46,skid:.5,share:.72,across:2.3,g:36,big:8,bigCut:.25,blast:5.6};
const KILN_TIME={piston:[.56,.2],hook:[1.4,.24],toss:[1.2,.17],ultkiln:[2.05,1.12]};
const KILN_UPS=[
  ['kiln','hook','chain hook','throw a chain and reel in the first foe it catches. dragging them through your lava scorches them',8,'M3.4 5.2a2.6 2.6 0 1 1 3.8 3.4L8.4 10l1.7-1.6 1.7 1.8-1.7 1.6 1.6 1.7a5.4 5.4 0 0 1 7.6-1.9l1.9-1 .2 5.6-5-2.4 1.2-.7a3 3 0 0 0-3.8 4.5 3 3 0 0 0 4.4.4l1.7 1.9a5.6 5.6 0 0 1-8.3-7.1L4.9 7.7a2.6 2.6 0 0 1-1.5-2.5Z'],
  ['kiln','toss','forge throw','grab the foe in front of you and throw them where you steer, into lava. hitting a wall hurts more',9,'M9.2 2.4h5.6l2 3-2 3H9.2l-2-3ZM4 9.4l2.6-1.2 2.6 3.4h5.6l2.6-3.4L20 9.4l-3.2 5V21h-3.4v-4h-2.8v4H7.2v-6.6Z']
];
const KILN_ULT={name:'Meltdown',title:'meltdown: the furnace blows and you grow for 8 seconds. every punch is a slam, you take a third less damage, and both skills are ready again',
  i:'<path d="M12 2Q13 8 7 12L5 8Q0 19 12 22Q24 20 19 9L16 12Z M12 13L9 18L12 21L15 18Z"/>'};
const KILN_KIT={basic:'piston',range:3.2,cycle:3,cd:.74,slots:['hook','toss'],aim:{hook:KN.hook,toss:8.5},reach:5.6,vig:'69,20,8',
  dmg:{piston:8,third:13,pool:2.5,hook:8,scorch:10,grab:4,crash:16,wall:11,ult:27},color:0xffb438,start:kilnStart,advance:kilnAdvance,shot:kilnShot,take:kilnTake,reset:kilnReset,speed:()=>kilnBig(P)?1.06:1,far:()=>kilnBig(P)?4.7:3.2};
/* mixed from the recorded samples the game already ships */
Object.assign(SND,{
  knSwing:[[['cloth',.7,.7],['impactSoft_medium',.4,.7]]],
  knHit:[[['impactPlate_heavy',.5,.8],['impactPunch_heavy',.5,.8]]],
  knSlam:[[['impactPlate_heavy',.6,.55],['explosionCrunch',.4,.75],['slime',.35,.6,0,.05]]],
  knHook:[[['drawKnife',.6,.6],['impactPlate_light',.5,1.5,0,.05],['impactPlate_light',.45,1.7,0,.12]]],
  knCatch:[[['impactPlate_heavy',.6,1.15],['impactPlate_light',.5,.9,0,.06]]],
  knGrab:[[['impactPunch_heavy',.6,.7],['impactPlate_light',.4,.7]]],
  knThrow:[[['cloth',.9,.6],['thrusterFire',.4,1.3,.4]]],
  knCrash:[[['impactMining',.8,.65],['explosionCrunch',.55,.7],['lowFrequency_explosion',.45,1,.9]]],
  knSkid:[[['impactMining',.4,1.2],['cloth',.6,.6]]],
  knSizzle:[[['slime',.5,.7],['thrusterFire',.25,1.8,.3]]],
  knCharge:[[['spaceEngineLow',.6,.8,1.1],['impactPlate_heavy',.35,.5]]],
  knBlow:[[['lowFrequency_explosion',.9,.9,1.4],['explosionCrunch',.8,.55],['impactPlate_heavy',.5,.45]]]});
const knS=u=>u===P?KIT.kiln.S:u,kilnBig=u=>(knS(u).titan||0)>G.time,knBody=u=>u===P?hero:u.ch;
const KN_POOLS=[],knIn=(u,x,z)=>KN_POOLS.some(q=>!q.dead&&q.u===u&&knFar(q,x,z)<q.r+.35);
/* how far a spot is from the middle line of a pool: a thrown body leaves a long one, from where it hit to where it stopped */
const knFar=(q,x,z)=>{const dx=q.bx-q.ax,dz=q.bz-q.az,L=dx*dx+dz*dz,k=L>1e-4?clamp(((x-q.ax)*dx+(z-q.az)*dz)/L):0;return Math.hypot(q.ax+dx*k-x,q.az+dz*k-z)};
const KN_HELD=new Set(),knFree=o=>{KN_HELD.delete(o);o.pose=null;o.hopY=0};

/* ================= his body ================= */
/* long legs and arms: the same joints, moved apart. on=false puts your shared model back to everybody's size */
function kilnStature(h,on){
  const p=h.parts,inner=p.hips.parent,R=h.knRest||(h.knRest={y:inner.position.y,k:-p.elbows[0].position.y,g:-p.knees[0].position.y,x:p.arms.map(a=>a.position.x),ak:p.arms.map(a=>[a.children[0].scale.clone(),a.userData.lower.children[0].scale.clone()]),lk:p.legs.map(a=>[a.children[0].scale.clone(),a.userData.lower.children[0].scale.clone()])});
  const leg=on?1+KN.lift/DIM.LEG:1,arm=on?KN.arm:1,set=(l,k,i,s,w)=>{const[a,b]=k[i];l.children[0].scale.set(a.x*w,a.y*s,a.z*w);l.userData.lower.children[0].scale.set(b.x*w,b.y*s,b.z*w)};
  p.legs.forEach((l,i)=>{set(l,R.lk,i,leg,on?1.02:1);p.knees[i].position.y=-R.g*leg});p.arms.forEach((a,i)=>{set(a,R.ak,i,arm,on?1.1:1);p.elbows[i].position.y=-R.k*arm;a.position.x=R.x[i]+(on?(i?.17:-.17):0)});
  p.neck.scale.setScalar(on?.84:1);h.kn=on;h.knLeg=leg;knSize(h,0)}
/* k 0..1: how much of the giant he is; his feet stay on the ground */
function knSize(h,k){const inner=h.parts.hips.parent,s=1+.38*k;inner.scale.setScalar(s);inner.position.y=h.knRest.y+(h.kn?KN.lift*s:0)}

function dressKiln(h){
  const list=[],g=h2Geo(),{neck,spine,hips,arms,legs,elbows,knees}=h.parts;
  if(h.hip0==null)h.hip0=hips.position.y;kilnStature(h,true);
  const iron=hlM('#6d5a72','#1d1226',.85),dark=hlM('#33253a','#0d0713',.6),copper=hlM('#ff8650','#8e291e',1.1),brass=hlM('#ffdf86','#b85513',1.2),fire=hlM('#fff3b0','#ff6a08',1.5),ember=hlM('#ffb14a','#e8420c',1.3);
  const put=(p,geo,m,pos,scale,rot,ink=.06)=>hlPut(list,p,geo,m,pos,rot,scale,ink),spike=hlGeo().spike;
  /* helm: a tall smith's mask with one lit slit, a jaw guard, and swept horns that vent */
  put(neck,gemGeo([[0,-.06],[.42,-.02],[.55,.2],[.56,.56],[.4,.86],[0,.98]],9),iron,[0,0,0],[1,1,1.02],[0,0,0],.075);
  put(neck,g.box,dark,[0,.42,.46],[.82,.26,.24],[0,0,0],0);
  for(const s of[-1,1]){put(neck,g.box,fire,[s*.19,.43,.585],[.25,.09,.05],[0,0,s*.24],0);
    put(neck,g.block,copper,[s*.27,.13,.43],[.62,.4,.4],[.2,s*.45,-s*.16],.05);
    put(neck,spike,brass,[s*.46,.6,-.04],[.27,.5,.27],[-.25,0,-s*1.12],.055);put(neck,spike,ember,[s*.82,.76,-.16],[.2,.52,.2],[-.3,0,-s*.24],.05)}
  put(neck,g.kite,brass,[0,.72,.5],[.26,.3,.16],[-.3,0,0],.05);
  /* fire where a plume would be; it burns higher when he is the giant */
  const flame=h.parts.kilnFlame=hlGroup(neck,[0,.84,-.06]);
  [[0,0,.52,-.1,.2],[-.13,-.05,.38,-.32,.15],[.13,-.05,.4,-.3,.15],[0,-.22,.44,-.62,.16]].forEach(([x,z,l,r,w],i)=>put(flame,spike,i%2?ember:fire,[x,0,z],[w,l,w],[r,0,-x*1.6],.045));
  /* chest: heavy on top, narrow at the waist, with the furnace door in the middle */
  put(spine,gemGeo([[.34,.3],[.62,.58],[.72,.84],[.56,1.04],[0,1.1]],9),iron,[0,0,-.02],[1.14,1,.98],[0,0,0],.085);
  put(spine,gemGeo([[.44,0],[.52,.08],[.5,.17],[.4,.2]],9),brass,[0,.95,-.02],[1.02,.8,1],[0,0,0],.05);
  const core=h.parts.kilnCore=hlGroup(spine,[0,.68,.55]);
  put(core,g.drum,brass,[0,0,0],[.31,.15,.31],[Math.PI/2,0,0],.055);put(core,g.drum,fire,[0,0,.05],[.23,.14,.23],[Math.PI/2,0,0],0);
  for(const x of[-.11,.11])put(core,g.box,dark,[x,0,.14],[.05,.44,.05],[0,0,0],0);
  for(const s of[-1,1]){put(spine,g.block,copper,[s*.44,.72,.38],[.42,.56,.3],[0,s*.62,s*.14],.05);put(spine,g.shard,ember,[s*.3,.3,.44],[.045,.15,.04],[0,0,s*.4],0);
    /* two stacks up his back, lit inside */
    put(spine,g.drum,dark,[s*.36,1.02,-.5],[.16,.72,.16],[-.3,0,-s*.2],.055);put(spine,g.drum,brass,[s*.43,1.36,-.61],[.21,.12,.21],[-.3,0,-s*.2],.05);put(spine,g.drum,fire,[s*.44,1.42,-.63],[.14,.06,.14],[-.3,0,-s*.2],0)}
  /* hips: a wide belt and a split iron apron */
  put(hips,g.drum,brass,[0,.12,0],[.5,.15,.47],[0,Math.PI/8,0],.055);put(hips,g.shard,fire,[0,.12,.48],[.13,.13,.08],[0,0,0],.04);
  put(hips,g.kite,copper,[0,-.2,.38],[.42,.42,.2],[-.14,0,0],.055);for(const s of[-1,1])put(hips,g.block,iron,[s*.44,-.08,.04],[.3,.44,.58],[0,0,s*.3],.055);
  for(const[i,a]of arms.entries()){const s=i?1:-1,e=elbows[i];
    /* shoulders you could stand on */
    put(a,gemGeo([[.5,-.12],[.58,.02],[.5,.24],[.26,.42],[0,.46]],8),iron,[s*.04,-.03,0],[.84,.9,.9],[0,0,-s*.24],.08);
    put(a,gemGeo([[.5,0],[.56,.05],[.5,.11]],8),brass,[s*.03,-.15,0],[.9,1,.95],[0,0,-s*.24],.045);
    put(a,spike,ember,[s*.2,.28,0],[.24,.42,.24],[0,0,-s*.5],.05);
    /* forearms widen into the fist: iron, a brass cuff, four lit knuckles */
    const y=-.33;put(e,gemGeo([[.17,0],[.27,-.1],[.3,-.27],[.25,-.35]].reverse(),8),copper,[0,.05,0],[1,1,1],[0,0,0],.065);
    put(e,g.drum,brass,[0,y+.02,0],[.3,.09,.3],[0,Math.PI/8,0],.05);
    put(e,g.block,iron,[0,y-.21,.03],[.86,.44,.92],[0,Math.PI/6,0],.08);
    for(let j=0;j<4;j++)put(e,g.shard,fire,[(j-1.5)*.145,y-.41,.1],[.075,.08,.115],[0,0,0],.035);
    put(e,g.block,iron,[-s*.27,y-.17,.18],[.26,.28,.32],[.3,0,s*.4],.05)}
  for(const[i,l]of legs.entries()){const s=i?1:-1,j=knees[i],lo=l.userData.lowerLen*h.knLeg;
    put(l,gemGeo([[.18,-.72],[.23,-.5],[.27,-.16],[.19,0]],7),dark,[0,0,0],[1,1,1.05],[0,0,0],.055);
    put(j,gemGeo([[.19,.04],[.26,-.12],[.2,-.42],[.27,-.66]].reverse(),7),iron,[0,.02,.01],[1,1,1.08],[0,0,0],.06);
    put(j,g.kite,brass,[0,.06,.22],[.2,.2,.15],[-.1,0,0],.045);put(j,g.shard,ember,[0,-.28,.25],[.045,.2,.04],[0,0,0],0);
    put(j,gemGeo([[0,0],[.3,0],[.35,.07],[.28,.2],[0,.24]],7),copper,[s*.02,-lo,.1],[1,1,1.42],[0,0,0],.065);
    for(const x of[-.14,.14])put(j,g.shard,ember,[x+s*.02,-lo+.08,.55],[.08,.08,.1],[0,0,0],.03)}
  kilnPose(h,{k:'idle'});return list
}

/* ---- how he stands and moves. t = seconds into the move ---- */
function kilnPose(h,s){
  const{arms:A,elbows:E,spine,neck,hips,legs,knees,air,kilnCore,kilnFlame}=h.parts,t=s.t||0,k=s.k,c=s.clock||0,big=h.big||0,ult=k==='ult';
  const seg=(a,b)=>clamp((t-a)/(b-a)),mix=h2Mix,arm=(i,x,z,e)=>{A[i].rotation.set(x,0,(i?1:-1)*z);E[i].rotation.set(e,0,0)};
  const low=(v,w=.16)=>{hips.position.y=h.hip0-.2*v;legs[0].rotation.set(-.62*v,0,-w*v);legs[1].rotation.set(.12*v,0,w*v);knees[0].rotation.x=.95*v;knees[1].rotation.x=.62*v};
  knSize(h,big);air.position.y=0;kilnCore.rotation.z=c*(ult||big?3.4:.8);kilnCore.scale.setScalar(1+.05*Math.sin(c*4)+.22*big);
  kilnFlame.rotation.set(.09*Math.sin(c*9)-(s.moving?.4:0),0,.08*Math.sin(c*7.3));kilnFlame.scale.set(1+.35*big,1+.14*Math.sin(c*13)+.75*big,1+.35*big);
  if(k==='idle'){
    if(s.moving){spine.rotation.x=.2;neck.rotation.x=-.14;A.forEach((a,i)=>{a.rotation.z=(i?1:-1)*.3;E[i].rotation.x=-.75});return}
    const b=Math.sin(c*2.4);low(.16,.7);hips.position.y+=.02*b;spine.rotation.set(.1+.02*b,0,0);neck.rotation.set(-.08,0,0);arm(0,-.22+.03*b,.34,-.62);arm(1,-.22-.03*b,.34,-.62);return}
  if(k==='piston'&&s.n===2){ /* both fists up over the horns, then through the floor */
    const w=easeOut(seg(0,.15)),d=seg(.13,.2)**2,r=ease(seg(.34,.56)),b=1-r;low(mix(.5,mix(.1,1.5,d),b),.3);air.position.y=.42*Math.sin(Math.PI*seg(.03,.2));
    for(const i of[0,1])arm(i,mix(-.22,mix(-2.95*w,-.62,d),b),mix(.34,mix(.1,.02,d),b),mix(-.62,mix(-.85*w,-.12,d),b));
    spine.rotation.x=mix(.1,mix(-.34*w,.78,d),b);neck.rotation.x=-spine.rotation.x*.6;return}
  if(k==='piston'){ /* a wide hook with the whole back in it */
    const i=s.n===1?0:1,q=i?1:-1,w=easeOut(seg(0,.12)),d=ease(seg(.11,.2)),r=ease(seg(.3,.54)),b=1-r;low(.75,.26);
    spine.rotation.set(.22,q*mix(-.75*w,.85,d)*b*-1,0);hips.rotation.y=-q*mix(-.25*w,.35,d)*b;neck.rotation.set(-.1,q*mix(-.45*w,.5,d)*b,0);
    arm(i,mix(-.22,mix(-.7,-1.5,d),b),mix(.34,mix(1.35*w,-.3,d),b),mix(-.62,mix(-1.3,-.35,d),b));arm(1-i,-.7,.36,-1.35);return}
  if(k==='hook'){ /* he throws it like an anchor, then hauls */
    const w=easeOut(seg(0,.16)),d=ease(seg(.15,.25)),pull=s.reel?.5+.5*Math.sin(c*26):0;low(.9,.3);
    spine.rotation.set(mix(-.12*w,.34,d)-(s.reel?.62:0),mix(.8*w,-.5,d)*(s.reel?.3:1),0);neck.rotation.set(s.reel?.2:-.18,-spine.rotation.y*.7,0);
    arm(1,mix(-2.6*w,-1.5,d)+.3*pull,mix(.5,-.08,d),s.reel?-1.1-.5*pull:mix(-.9,-.05,d));arm(0,s.reel?-1.35:-.4,s.reel?-.1:.7,s.reel?-1.2+.5*pull:-.8);return}
  if(k==='toss'){ /* down for them, up and over until they hang behind his head, a beat of strain, then the whole back goes into it */
    const g=ease(seg(0,.15)),u=ease(seg(.17,.47)),st=seg(.45,.58),w=seg(.57,.7)**2,f=ease(seg(.7,.86)),r=ease(seg(.94,1.2)),b=1-r,sh=t<.6?Math.sin(t*78)*.03*seg(.24,.45):0;
    low(mix(.5,mix(mix(1.4,.85+.3*st,u),mix(1.05,1.3,f),w),b)*(g*.7+.3),.34);air.position.y=.2*Math.sin(Math.PI*seg(.55,.7));
    for(const i of[0,1])arm(i,mix(-.22,mix(mix(-1.15*g,-3.3-.16*st,u),mix(-1.3,-.6,f),w),b)+sh,mix(.34,mix(mix(.1,.2,u),.08,w),b),mix(-.62,mix(mix(-.25,-.95-.15*st,u),mix(-.08,-.3,f),w),b));
    spine.rotation.set(mix(.1,mix(mix(.72*g,-.46-.14*st,u),mix(.62,.82,f),w),b)-sh,sh,0);neck.rotation.x=mix(-.08,mix(mix(-.4*g,.34,u),-.42,w),b);return}
  if(ult){ /* folds over the furnace, shakes, then opens */
    const w=easeOut(seg(0,.4)),sh=t<1.12?Math.sin(c*70)*.03*seg(.25,1.1):0,o=easeOut(seg(1.08,1.24)),r=ease(seg(1.75,2.05)),b=1-r;low(mix(.5,mix(1.6*w,1.05,o),b),.34);air.position.y=.9*Math.sin(Math.PI*seg(1.05,1.42));
    spine.rotation.set(mix(.1,mix(.85*w,-.42,o),b)+sh,sh,0);neck.rotation.x=mix(-.08,mix(.4*w,-.4,o),b);
    for(const i of[0,1])arm(i,mix(-.22,mix(-1.15*w,-.7,o),b),mix(.34,mix(-.42*w,1.75,o),b),mix(-.62,mix(-1.7,-.75,o),b));kilnCore.scale.multiplyScalar(1+.55*w*b)}
}

/* ================= fire and iron ================= */
let KNM=null;
const knM=()=>KNM||(KNM={lava:gemMat('#ffe07a','#ff5a0a',.7),crust:gemMat('#6a4a55','#1a0d17',.7),iron:gemMat('#8d7a92','#241629',1),copper:gemMat('#ff8650','#8e291e',1),brass:gemMat('#ffdf86','#b85513',1.1)});
const knSpit=(x,z,n,v,up)=>{for(let i=0;i<n;i++){const a=rnd(0,6.28),s=rnd(.4,1)*v;iceShard(x+Math.sin(a)*.4,rnd(.15,.6),z+Math.cos(a)*.4,i%3?['#ffd36a','#f04e08']:['#6a4a55','#1a0d17'],rnd(.6,1.5),Math.sin(a)*s,rnd(.5,1)*up,Math.cos(a)*s,rnd(.4,.75))}};
/* slabs of floor thrown up around a hit, lit from below */
function knRocks(x,z,r,n,h,life=.6){
  const A=k2(),M=knM(),g=new THREE.Group();g.position.set(x,0,z);
  for(let i=0;i<n;i++){const a=i/n*6.283+rnd(-.12,.12),k=h*rnd(.7,1.2);kPart(g,A.spire,i%3?M.crust:M.lava,[Math.sin(a)*r,0,Math.cos(a)*r],[.42*Math.cos(a),i,-.42*Math.sin(a)],[k*.44,k,k*.44],.06)}
  kfx(g,life,t=>{const up=easeOut(clamp(t/.1)),dn=ease(clamp((life-t)/.24)),q=.86+.2*easeOut(t/life);g.scale.set(q,Math.max(.001,up*dn),q)})}
/* a body hits the ground at speed: the floor breaks open ahead of it and to the sides, not in a ring */
function knPlough(x,z,dir,n,h,spread=1.25){
  const A=k2(),M=knM(),g=new THREE.Group(),life=.62;g.position.set(x,0,z);g.rotation.y=dir;
  for(let i=0;i<n;i++){const a=(i/(n-1)*2-1)*spread+rnd(-.1,.1),r=rnd(.75,1.35)+.35*Math.cos(a),k=h*rnd(.65,1.2)*(.7+.3*Math.cos(a));kPart(g,A.spire,i%3?M.crust:M.lava,[Math.sin(a)*r,0,Math.cos(a)*r],[.75*Math.cos(a),i,-.75*Math.sin(a)],[k*.42,k,k*.42],.06)}
  kfx(g,life,t=>{const up=easeOut(clamp(t/.08)),dn=ease(clamp((life-t)/.26));g.scale.set(1,Math.max(.001,up*dn),.8+.35*easeOut(t/life))});knSpray(x,z,dir,n*2,8,1.1)}
const knSpray=(x,z,dir,n,v,spread)=>{for(let i=0;i<n;i++){const a=dir+rnd(-spread,spread),q=rnd(.35,1)*v;iceShard(x+Math.sin(a)*.4,rnd(.1,.4),z+Math.cos(a)*.4,i%3?['#6a4a55','#1a0d17']:['#ffd36a','#f04e08'],rnd(.5,1.4),Math.sin(a)*q,rnd(.35,1)*v*.75,Math.cos(a)*q,rnd(.35,.7))}};
/* spilled lava, not a disc: three ragged outlines, about 1 across, and the same outline as a thin edge */
let KNB=null;
const knBlob=()=>KNB||(KNB=[0,1,2].map(v=>{const n=44,R=[...Array(n)].map((_,i)=>{const a=i/n*6.2832;return 1+.13*Math.sin(3*a+v*2.1)+.09*Math.sin(5*a+v*4.3)+(i%2?.045:-.045)+.05*Math.sin(9*a+v)}),
    geo=(P3,I)=>{const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(P3,3));g.setIndex(I);g.computeVertexNormals();return g},at=(i,k)=>{const a=i/n*6.2832;return[Math.cos(a)*R[i]*k,Math.sin(a)*R[i]*k,0]},F=[0,0,0],fi=[],E=[],ei=[];
  for(let i=0;i<n;i++){const j=(i+1)%n;F.push(...at(i,1));fi.push(0,i+1,j+1);E.push(...at(i,1),...at(i,.93));ei.push(i*2,j*2,i*2+1,j*2,j*2+1,i*2+1)}
  return{fill:geo(F,fi),edge:geo(E,ei)}}));
function knSlamFx(u,x,z,big){
  ringFx(x,z,0xfff0b8,.35,big?4.6:3.1,.3,.95);ringFx(x,z,0xff6a1c,.35,big?5.8:3.9,.46,.9);knRocks(x,z,big?2.2:1.35,big?10:7,big?1.7:1);knSpit(x,z,big?14:8,big?8:5.5,big?9:7);
  shake=Math.max(shake,u===P?big?.42:.26:big?.2:.12)}
/* a pool of lava. It burns the other side and feeds his shield; the fight is meant to move into it */
function kilnPool(u,x,z,r=KN.poolR,life=KN.poolDur,from=null){
  const mine=KN_POOLS.filter(q=>!q.dead&&q.u===u);if(mine.length>4)mine[0].end=true;
  const A=k2(),M=knM(),B=knBlob(),v=Math.floor(rnd(0,3)),g=new THREE.Group(),q={u,x,z,r,ax:x,az:z,bx:x,bz:z,L:0,t:0,tick:.35,dead:false,end:false},own=u===P||u.ally;KN_POOLS.push(q);
  /* the far end moves on while a body is still sliding */
  q.to=(bx,bz)=>{q.bx=bx;q.bz=bz;q.x=(q.ax+bx)/2;q.z=(q.az+bz)/2;q.L=Math.hypot(bx-q.ax,bz-q.az);if(q.L>.05)g.rotation.y=Math.atan2(bx-q.ax,bz-q.az);g.position.set(q.x,.13,q.z)};
  g.rotation.y=rnd(0,6.28);q.to(x,z);if(from){q.ax=from.x;q.az=from.z;q.to(x,z)}
  const crust=kFloor(g,B[v].fill,A.mkFlat(0x2a0f12,.85),.045,r),hot=kFloor(g,B[v].fill,A.mkFlat(0xff5a0c,.95),.055,r*.9),mid=kFloor(g,B[(v+1)%3].fill,A.mkFlat(0xffb02e,.95),.062,r*.6),rim=kFloor(g,B[v].edge,A.mk(own?0xffe39a:0xff3b4e,.9),.075,r);
  const plates=[...Array(7)].map((_,i)=>{const a=i*.9+rnd(-.2,.2),d=r*rnd(.3,.8),m=kPart(g,A.shard,M.crust,[Math.sin(a)*d,.07,Math.cos(a)*d],[0,i,0],[r*rnd(.13,.24),.05,r*rnd(.1,.18)]);m.z0=m.position.z;return m}),
    pops=[0,1,2].map(i=>kPart(g,A.shard,M.lava,[0,0,0],[0,i,0],[.16,.16,.16],.04));
  let off=0;
  koLive(g,(t,dt)=>{q.t=t;const up=u===P?P.alive:brUp(u);if(!off&&(t>life||q.end||!up)){off=t;q.dead=true;const i=KN_POOLS.indexOf(q);if(i>=0)KN_POOLS.splice(i,1)}
    const o=off?1-clamp((t-off)/.35):1,k=easeOut(clamp(t/.16))*(off?.6+.4*o:1),b=1+.03*Math.sin(t*5),half=q.L/2,ln=1+half/r,size=(m,w)=>m.scale.set(w,w+half*Math.min(1,w/r),1);if(off&&o<=0)return true;
    size(crust,r*1.08*k);size(hot,r*.94*k*b);size(mid,r*(.56+.05*Math.sin(t*3.1))*k);size(rim,r*.96*k*(1+.02*Math.sin(t*6)));crust.material.opacity=.85*o;hot.material.opacity=.95*o;mid.material.opacity=.9*o;rim.material.opacity=(own?.45:.9)*o;
    plates.forEach((m,i)=>{m.position.y=.07+.03*Math.sin(t*2.4+i);m.position.z=m.z0*ln;m.scale.y=.05*o});
    pops.forEach((m,i)=>{const w=(t*.8+i*.37)%1,a=i*2.1+Math.floor(t*.8+i*.37)*2.4,d=r*(.25+.17*i);m.position.set(Math.sin(a)*d,1.1*Math.sin(Math.PI*w)-.1,Math.cos(a)*d*ln);m.scale.setScalar(.16*(1-w*.6)*o)});
    if(off)return false;
    if((q.tick-=dt)<=0){q.tick=KN.poolTick;for(const e of koPrey(u,q.x,q.z,half+r-.25)){if(half>.05&&knFar(q,e.x,e.z)>r-.25+(e.isMe?.35:(e.T?.r||.5)*.7))continue;koHit(u,e,KILN_KIT.dmg.pool,{kb:0});if(!e.isMe)e.kSlow=G.time+.4}
      if(!u.net&&knFar(q,u.x,u.z)<r+.35&&(u.guard||0)<KN.cap){u.guard=Math.min(KN.cap,(u.guard||0)+KN.feed);if(u===P)renderHp();if(koVis(u))ringFx(u.x,u.z,0xffdf86,1.4,.5,.3,.8)}}
    return false});
  if(koVis(u)||brNear(x,z))sfx('knSizzle');return q}
/* links and a hook between his fist and a.hd steps down the line */
function knChain(u,a,cur){
  const A=k2(),M=knM(),g=new THREE.Group(),L=[...Array(18)].map((_,i)=>kPart(g,h2Geo().box,i%2?M.brass:M.iron,[0,0,0],[0,0,0],[.3,.13,.34],.05)),hk=new THREE.Group();g.add(hk);
  kPart(hk,h2Geo().block,M.iron,[0,0,.05],[Math.PI/2,0,0],[.6,.6,.5],.07);for(let i=0;i<3;i++){const w=i*2.094+Math.PI/2;kPart(hk,hlGeo().spike,i?M.copper:M.brass,[Math.cos(w)*.2,Math.sin(w)*.2,.18],[Math.PI/2+Math.sin(w)*.5,0,Math.cos(w)*.6],[.24,.62,.24],.055)}
  koLive(g,()=>{if(cur()!==a)return true;const d=a.hd||0;g.visible=a.t>=a.at-.02&&d>.2&&(u===P||!u.g||u.g.visible);const s=Math.sin(a.face),c=Math.cos(a.face),y=(kilnBig(u)?1.9:1.5)-(a.c?.25:0);
    g.position.set(u.x+s*.7+c*.35,y,u.z+c*.7-s*.35);g.rotation.y=a.face;const len=Math.max(.3,d-.7),n=Math.min(L.length,Math.ceil(len/.6));
    L.forEach((m,i)=>{m.visible=i<n;if(i>=n)return;const q=(i+.5)/n;m.position.set((a.c?.03:.12)*Math.sin(q*9+a.t*30)*(1-q),-.25*Math.sin(Math.PI*q)*(a.c?.2:1),len*q);m.rotation.z=i%2?Math.PI/2:0;m.scale.z=Math.min(.42,len/n*.72)});
    hk.position.set(0,0,len+.1);hk.rotation.z=a.c?0:a.t*16})}
/* a foe over and behind his head, or a piece of the floor. Then real falling: thrown at KN.fly seconds to the ground under KN.g, a bounce, and what speed is left goes into the slide */
/* his throw marks the floor with broken stone and lava, so the usual round flash under a hit stays off */
const knHurt=(...q)=>{G.noRing=true;koHit(...q);G.noRing=false};
const knV=new THREE.Vector3(),knV2=new THREE.Vector3();
function knHands(u,a,out){const h=knBody(u),E=h&&h.parts.elbows;if(!E)return false;
  for(const e of E)e.updateWorldMatrix(true,false);E[0].localToWorld(out.set(0,-.55*KN.arm,.05));E[1].localToWorld(knV2.set(0,-.55*KN.arm,.05));out.add(knV2).multiplyScalar(.5);return Math.hypot(out.x-u.x,out.z-u.z)<5}
function knFling(u,a,e){
  const own=e&&!e.net&&!u.net,o=e?e.isMe?P:e:null,A=k2(),M=knM(),g=new THREE.Group(),from=o?{x:o.x,z:o.z}:{x:u.x+Math.sin(a.face)*1.6,z:u.z+Math.cos(a.face)*1.6},vis=()=>koVis(u)||brNear(u.x,u.z),H=KN.hoist,T=KN.fly,low=.5,yaw0=o?o.face:0;
  let done=false,last=0,F=null,pool=null,hold=null;
  if(!e){for(let i=0;i<5;i++){const w=i*1.257;kPart(g,A.spire,i%2?M.crust:M.lava,[Math.sin(w)*.34,-.3,Math.cos(w)*.34],[Math.cos(w)*.5,i,-Math.sin(w)*.5],[.75,1.05,.75],.08)}kPart(g,A.shard,M.crust,[0,.1,0],[0,.4,0],[.85,.6,.85],.09)}
  if(o&&own){o.kx=o.kz=0;e.act=e.isMe?e.act:null;KN_HELD.add(o)}
  const put=(lx,lz,x,y,z,yaw,pitch,limp)=>{g.position.set(x,y,z);if(!own)return;o.x=lx;o.z=lz;o.hopY=Math.max(0,y-1.05);if(o.vx!=null)o.vx=o.vz=0;o.kx=o.kz=0;if(e.isMe)BR.rootT=Math.max(BR.rootT,.12);else e.stun=Math.max(e.stun||0,.12);
      const w=G.time*21,p=o.pose=o.pose||{};p.x=x;p.y=y;p.z=z;p.yaw=yaw;p.pitch=pitch;p.arms=limp?-2.5:-1.1+.7*Math.sin(w);p.legs=limp?.12:.55*Math.sin(w*.8)},
    stop=()=>{done=true;g.visible=false;if(own)knFree(o)};
  kfx(g,H+T+KN.skid+.4,t=>{
    if(done)return;const live=!e||(e.isMe?P.alive:brUp(e)),up=u===P?P.alive:brUp(u);
    if(own&&(!live||brUlting(e)||!up&&t<H)){stop();return}
    if(t<H){ /* on the way up they lie across his hands; where he looks, they swing with him */
      const q=ease(clamp(t/.3)),gp=ease(clamp(t/.13)),s=Math.sin(a.face),c=Math.cos(a.face),lx=h2Mix(from.x,u.x,q),lz=h2Mix(from.z,u.z,q),back=.95*q-.2;hold=hold||{};
      let x=u.x-s*back,z=u.z-c*back,y=(kilnBig(u)?4:3.2)*q+.5;if(koVis(u)&&knHands(u,a,knV)){x=knV.x-s*.12;z=knV.z-c*.12;y=knV.y+.38*q+.1}
      const y0=e?1.05:-.5;x=h2Mix(from.x,x,gp);z=h2Mix(from.z,z,gp);y=h2Mix(y0,y,gp);hold.x=x;hold.y=y;hold.z=z;
      g.rotation.set(.5*q,a.face+KN.across,0);put(lx,lz,x,y,z,yaw0+toyTurn(yaw0,a.face+KN.across)*q,Math.PI/2*q);return}
    if(!F){F=knAim(u,a,e);F.y0=hold?Math.max(1.6,hold.y):3.4;F.vy=(.5*KN.g*T*T-F.y0+low)/T;
      if(vis()){sfx('knThrow');knSpray(u.x,u.z,a.dir,7,5,1);if(u===P)shake=Math.max(shake,.16)}
      if(e&&e.net&&!u.net)knHurt(u,e,KILN_KIT.dmg.grab,{kb:9*Math.hypot(a.to.x-e.x,a.to.z-e.z),x:e.x-Math.sin(a.dir)*2,z:e.z-Math.cos(a.dir)*2});
      if(u!==P)brTele(u.x+F.s*F.d1,u.z+F.c*F.d1,0,Math.PI,KN.crash,F.t1,0xff7a2c)}
    const f=t-H,yaw=a.face+KN.across+toyTurn(a.face+KN.across,a.dir)*ease(clamp(f/.2)),at=d=>[F.ox+F.s*d,F.oz+F.c*d];
    if(f<F.t1){ /* in the air */
      const q=f/T,d=F.d0+(F.D-F.d0)*q,[x,z]=at(d),y=F.y0+F.vy*f-.5*KN.g*f*f,k=hold?1-ease(clamp(f/.12)):0;
      if(vis()&&t-last>.022){last=t;trail(x+rnd(-.3,.3),y+rnd(-.2,.4),z+rnd(-.3,.3),'gem',.35,2)}
      g.rotation.set(f*13,yaw,f*5);put(x,z,x+(hold?hold.x-F.hx:0)*k,y,z+(hold?hold.z-F.hz:0)*k,yaw,Math.PI/2+Math.PI*2*ease(clamp(q)));return}
    if(!pool){ /* down, or into the wall */
      const[x,z]=at(F.d1);F.y1=Math.max(low,F.y0+F.vy*F.t1-.5*KN.g*F.t1*F.t1);knCrash(u,a,e,x,z,F.wall===1);
      if(!e){pool=kilnPool(u,x+F.s*.6,z+F.c*.6,1.75,KN.poolDur,{x:x-F.s*.7,z:z-F.c*.7});stop();return}
      pool=kilnPool(u,x,z,F.wall===1?1.95:1.65);if(e.isMe?!P.alive:!brUp(e)){stop();return}}
    const w=f-F.t1;
    if(F.wall===1){ /* flat against it, then down off it */
      const k=clamp((w-.07)/.3),fall=Math.max(low,F.y1-.5*KN.g*Math.max(0,w-.07)**2),rise=ease(clamp((w-.4)/.16)),d=F.d1-.8*easeOut(k),[x,z]=at(d);
      pool.to(x,z);put(x,z,x,h2Mix(fall,1.05,rise),z,yaw,-Math.PI/2*ease(k)*(1-rise),w>.1);if(w>=.56)stop();return}
    /* the slide: it starts as fast as they came in and grinds to a stop; one bounce, then a small one */
    let q=clamp(w/KN.skid),d=F.d1+F.S*(1-(1-q)*(1-q)),b=0;if(F.wall===2&&d>=F.dE){if(!F.bang){F.bang=w;knWall(u,a,e,...at(F.dE))}b=easeOut(clamp((w-F.bang)/.18));d=F.dE-.4*b}
    const hop=w<.2?.42*Math.sin(Math.PI*w/.2):w<.32?.13*Math.sin(Math.PI*(w-.2)/.12):0,rise=ease(clamp((w-KN.skid+.12)/.18)),[x,z]=at(d);
    if(!(b>0))pool.to(x,z);if(!F.b2&&w>.2){F.b2=true;if(vis()){sfx('knSkid');knSpray(x,z,a.dir,6,5,.9)}}
    if(vis()&&hop<.1&&q<.8&&t-last>.03){last=t;for(const m of[-1,1])knSpray(x+F.c*m*.4,z-F.s*m*.4,a.dir+m*1.1,1,5.5*(1-q)+1,.35)}
    put(x,z,x,h2Mix(low+hop,1.05,rise),z,yaw,(Math.PI/2-.5*hop+.12*Math.sin(w*30)*(1-q))*(1-rise),true);if(w>=KN.skid+.06)stop()},{raw:false})}
/* where it goes: your stick, or straight ahead. Some of the way in the air, the rest along the ground. A wall on the way stops it, and that is the point */
function knAim(u,a,e){
  const st=u===P?koStick():null,f=a.f,aim=!e&&f&&!f.isRock&&(f.isMe||f.isBot||f.hp>0)?f:null;a.dir=st!=null&&e?st:aim?kiAngle(u,aim):a.face;a.face=a.dir;
  const want=e?st!=null?KN.far:u===P?KN.lob:6.2:aim?Math.min(8.4,Math.hypot(aim.x-u.x,aim.z-u.z)):5.4,to=u===P?kitWallEnd(u.x,u.z,a.dir,want,40):brPath2(u,a.dir,want,40),dE=Math.hypot(to.x-u.x,to.z-u.z);
  a.to=to;a.wall=!!e&&dE<want-.45;const D=e?want*KN.share:Math.max(.6,dE),d0=Math.min(1,dE*.5,D*.5),air=e&&a.wall&&dE<D,d1=air?dE:Math.min(D,dE),s=Math.sin(a.dir),c=Math.cos(a.dir);
  return{ox:u.x,oz:u.z,s,c,dE,D,d0,d1,S:a.wall?want-D:Math.max(0,dE-D),wall:air?1:a.wall?2:0,t1:air?Math.max(.08,KN.fly*(d1-d0)/(D-d0)):KN.fly,hx:u.x+s*d0,hz:u.z+c*d0}}
function knCrash(u,a,e,x,z,wall){
  const D=KILN_KIT.dmg,near=koVis(u)||brNear(x,z);
  if(near){knPlough(x,z,a.dir+(wall?Math.PI:0),wall?9:7,wall?1.5:1.15);sfx('knCrash');shake=Math.max(shake,u===P?.3:.14);if(u===P)hs(wall?.1:.06)}
  if(e&&(e.isMe?P.alive:brUp(e)))knHurt(u,e,D.crash,{kb:0,stun:.45});
  for(const o of koPrey(u,x,z,KN.crash))if(o!==e)knHurt(u,o,D.crash*(e?.7:.75),{kb:5,stun:.35});
  if(wall)knWall(u,a,e,x,z)}
function knWall(u,a,e,x,z){
  if(e.isMe?P.alive:brUp(e))knHurt(u,e,KILN_KIT.dmg.wall,{kb:0,stun:.9});
  if(koVis(u)||brNear(x,z)){popNum(x,3.2,z,'wall slam!','say','#ffcf6b');knSpray(x,z,a.dir+Math.PI,12,8,1.2);sfx('knHit');shake=Math.max(shake,u===P?.42:.2)}}
/* the giant: size, embers, and the ground he heats */
function kilnGrow(u){
  const S=knS(u),h=knBody(u),g=new THREE.Group(),A=k2(),r=kFloor(g,A.hex,A.mk(0xffb438,.7),.08,2.1),r2=kFloor(g,A.ring,A.mk(0xff6a1c,.7),.07,2.4);S.titan=G.time+KN.big;let k=0,s=0;S.knGen=(S.knGen||0)+1;const gen=S.knGen;
  koLive(g,(t,dt)=>{if(S.knGen!==gen)return true;const on=kilnBig(u)&&(u===P?P.alive:brUp(u)),left=S.titan-G.time;k=clamp(k+(on?dt/.32:-dt/.3));h.big=k<1&&on?clamp(1+.18*Math.sin(k*Math.PI)-(1-k)):k;if(!on&&k<=0){h.big=0;return true}
    g.visible=u===P||!u.g||u.g.visible;g.position.set(u.x,0,u.z);r.rotation.z=t*.9;r.scale.setScalar(2.1*k);r2.scale.setScalar(k*(2.3+.15*Math.sin(t*6)));r.material.opacity=left<1.5?.7*(.5+.5*Math.sin(t*18)):.7;
    if(g.visible&&(s-=dt)<=0){s=.06;ember(u.x+rnd(-.8,.8),rnd(.6,3.4),u.z+rnd(-.8,.8));if(Math.random()<.3)knSpit(u.x,u.z,1,2,5)}})}

/* ================= the rules ================= */
function kilnTake(n){return kilnBig(P)?n*(1-KN.bigCut):KIT.kiln.S.cine?n*.5:n}
const kilnTough=(e,n)=>n<1?n:Math.max(1,Math.round(n*(kilnBig(e)?1-KN.bigCut:e.act&&e.act.k==='ult'?.5:1)));
function kilnReset(){KN_POOLS.length=0;for(const o of[...KN_HELD])knFree(o);const S=KIT.kiln.S;S.titan=0;if(hero.big||hero.kn){hero.big=0;if(hero.kn)knSize(hero,0)}}
function kilnStart(u,a){
  const k=a.k,vis=koVis(u),me=u===P;
  if(k==='piston'){if(kilnBig(u))a.n=2;if(a.n===2)a.len=.6;if(vis)sfx('knSwing');return}
  if(k==='hook'){a.hd=0;if(me)KIT.kiln.S.dash=a;else brTeleLane(u.x,u.z,a.face,kiLane(u,a.face,KN.hook),a.at+.1,.5);if(vis)sfx('knHook');knChain(u,a,()=>me?KIT.kiln.S.act:u.act);return}
  if(k==='toss'){if(me)KIT.kiln.S.dash=a;return}
  if(!me)brTele(u.x,u.z,0,Math.PI,KN.blast,a.at,0xff8533);
  if(G.mode!=='royale')u.inv=Math.max(u.inv||0,a.at+.3);
  if(!vis)return;sfx('knCharge');
  /* the floor cracks toward him and lights up */
  const A=k2(),M=knM(),g=new THREE.Group(),glow=kFloor(g,A.disc,A.mkFlat(0xff5a0c,.5),.05,.1),edge=kFloor(g,A.ring,A.mk(0xffd36a,.95),.07,KN.blast);g.position.set(u.x,0,u.z);
  const veins=[...Array(9)].map((_,i)=>{const w=i*.698+rnd(-.15,.15),q=new THREE.Group();q.rotation.y=w;g.add(q);let z=.7,x=0;return[0,1,2,3].map(j=>{const l=rnd(.8,1.25),nx=x+rnd(-.35,.35),m=kPart(q,h2Geo().box,A.mkFlat(j%2?0xffb02e:0xff7a1c,.95),[(x+nx)/2,.075,z+l/2],[0,Math.atan2(nx-x,l),0],[.2-.03*j,.02,l*1.08]);z+=l;x=nx;return m})}),
    stones=[...Array(10)].map((_,i)=>{const w=i*.628;return kPart(g,A.shard,i%3?M.crust:M.lava,[Math.sin(w)*2.4,0,Math.cos(w)*2.4],[i,i,0],[.2,.26,.2],.05)});
  kfx(g,a.at+.45,t=>{const q=clamp(t/a.at),o=1-clamp((t-a.at)/.45);glow.scale.setScalar(.2+KN.blast*.95*easeOut(q));glow.material.opacity=(.2+.4*q)*o;edge.material.opacity=.95*o;edge.scale.setScalar(KN.blast*(1+.02*Math.sin(t*30)));
    veins.forEach(v=>v.forEach((m,j)=>{m.visible=q>j*.2;m.material.opacity=o*(.75+.25*Math.sin(t*24+j))}));stones.forEach((m,i)=>{const w=i*.628+t*1.6,r=2.6-1.2*q;m.position.set(Math.sin(w)*r,.2+2.4*q*(.6+.4*Math.sin(i*2.1)),Math.cos(w)*r);m.visible=t<a.at})})
}
function kilnAdvance(u,a,dt=0){
  const me=u===P,S=knS(u),vis=koVis(u),k=a.k,t=a.t,D=KILN_KIT.dmg,f=a.f,live=f&&(f.isRock?f.state!=='dead':me?rkLive(f):f.isMe||f.isBot||f.hp!=null?brUp(f):false);
  if(k==='piston'){
    if(t<a.at&&live)a.face=kiAngle(u,f);u.face=a.face;if(a.fired||t<a.at)return;a.fired=true;S.swings++;
    const slam=a.n===2,big=kilnBig(u),s=Math.sin(a.face),c=Math.cos(a.face),x=u.x+s*(slam?1.7:0),z=u.z+c*(slam?1.7:0),r=slam?big?3.7:2.7:KILN_KIT.range;
    if(vis){if(slam){knSlamFx(u,x,z,big);sfx('knSlam')}else slashFx(false,a.n?.14:-.14,1.2,a.n?-1:1,{ang:a.face,x:u.x,z:u.z,y:1.25,mat:knM().lava,hex:0xff8a3c,el:'gem',life:.27,rev:.07})}
    if(f&&f.isRock){if(me&&rocks.includes(f)&&Math.hypot(f.x-u.x,f.z-u.z)<r+2)hitRock(f,D[slam?'third':'piston']*2);return}
    let n=0;for(const e of koPrey(u,x,z,r)){if(!slam&&Math.hypot(e.x-u.x,e.z-u.z)>.9&&angDiff(a.face,kiAngle(u,e))>1.2)continue;n++;koHit(u,e,D[slam?'third':'piston'],{basic:true,kb:slam?big?6:3:3})}
    if(n&&vis){sfx('knHit');if(me)hs(slam?.06:.03)}
    if(slam&&(n||live))kilnPool(u,x,z);return}
  if(k==='hook'){
    if(t<a.at-.05&&live)a.face=kiAngle(u,f);u.face=a.face;if(t<a.at||a.done)return;const s=Math.sin(a.face),c=Math.cos(a.face);a.far??=kiLane(u,a.face,KN.hook);
    const vr=me?(a.vr!=null?a.vr:skv(u,'kiln')):skv(u,'kiln');
    if((a.c||a.hold)&&vr){vrHaul(u,a,dt);return}
    if(a.c){ /* hauling */
      const e=a.c,o=e.isMe?P:e,up=e.isMe?P.alive:brUp(e);a.reel=true;a.hd=Math.max(KN.near,a.hd-KN.reelV*dt);
      if(up&&!e.net&&!u.net&&!brUlting(e)){o.x=u.x+s*a.hd;o.z=u.z+c*a.hd;if(o.vx!=null)o.vx=o.vz=0;o.kx=o.kz=0;if(G.mode==='royale')royaleCollide(o,.55)}
      const hx=u.x+s*a.hd,hz=u.z+c*a.hd;if(up&&!a.scorch&&knIn(u,hx,hz)){a.scorch=true;koHit(u,e,D.scorch,{kb:0});if(vis){sfx('knSizzle');knSpit(hx,hz,12,6,8);ringFx(hx,hz,0xff6a1c,.4,2.6,.34,.95);popNum(hx,3.1,hz,'scorched!','say','#ffb04a')}}
      if(a.hd<=KN.near||!up){a.done=true;a.len=t+.1;if(me){S.dash=null;P.cd=Math.min(P.cd,.02);S.swings=2}else{u.cd=0;u.swings=2} /* he lands right under the hammer */
        if(vis)ringFx(hx,hz,0xffdf86,.4,1.8,.26,.9)}
      return}
    if(a.back){a.hd-=KN.hookV*1.5*dt;if(a.hd<=.4){a.done=true;a.len=t+.05;if(me)S.dash=null}return}
    a.hd=Math.min(a.far,a.hd+KN.hookV*dt);
    const e=koPrey(u,u.x,u.z,KN.hook+.4).filter(e=>!e.isBox||e===f).map(e=>({e,al:(e.x-u.x)*s+(e.z-u.z)*c,pe:Math.abs((e.x-u.x)*c-(e.z-u.z)*s),h:e.isMe||e.isBot?0:1})).filter(q=>q.al>-.2&&q.al<a.hd+.5&&q.pe<.8+(q.e.isMe?.3:(q.e.T?.r||.5)*.5)).sort((p,q)=>p.al-q.al)[0];
    if(e){const o=e.e,held=!o.isBox&&!o.isGuardian&&!o.T?.boss;a.hd=Math.max(KN.near,e.al);
      koHit(u,o,D.hook,{stun:held?.45:0,kb:held&&o.net&&!vr?-9*Math.max(0,a.hd-KN.near):0});if(vis){sfx('knCatch');ringFx(o.x,o.z,0xffdf86,.3,2,.3,1);if(me){hs(.07);shake=Math.max(shake,.22)}}
      if((held||vr&&!o.isBox)&&(o.isMe?P.alive:brUp(o)))a.c=o;else a.back=true}
    else if(a.hd>=a.far){if(vr&&a.far>2&&a.far<KN.hook-.3)a.hold={x:u.x+s*a.far,z:u.z+c*a.far};else a.back=true;if(vis&&a.far<KN.hook-.3){ringFx(u.x+s*a.far,u.z+c*a.far,0xffdf86,.2,1.2,.24,.9);sfx('knHit')}}
    return}
  if(k==='toss'){
    if(t<a.at&&live)a.face=kiAngle(u,f);if(a.dir!=null)a.face=angLerp(a.face,a.dir,1-Math.exp(-18*dt));else if(me&&a.grab){const st=koStick();if(st!=null)a.face=angLerp(a.face,st,1-Math.exp(-11*dt))} /* he turns to where you steer while they are still over his head */u.face=a.face;
    if(!a.fired&&t>=a.at){a.fired=true;const e=koPrey(u,u.x,u.z,KN.grab).filter(e=>(e.isMe?!P.hop&&!BR.me.ride&&!P.ride:e.isBot&&!e.hop&&!e.ride)&&!brUlting(e)&&!brHeldBy(e)&&(Math.hypot(e.x-u.x,e.z-u.z)<1.6||angDiff(a.face,kiAngle(u,e))<1.45)).sort((p,q)=>(p===f?-9:0)-(q===f?-9:0)+Math.hypot(p.x-u.x,p.z-u.z)-Math.hypot(q.x-u.x,q.z-u.z))[0]||null;
      a.grab=e;if(vis){sfx('knGrab');if(!e){knRocks(u.x+Math.sin(a.face)*1.6,u.z+Math.cos(a.face)*1.6,.8,5,.7,.45);knSpit(u.x+Math.sin(a.face)*1.6,u.z+Math.cos(a.face)*1.6,6,4,6)}else if(me)hs(.05)}
      if(e)knHurt(u,e,D.grab,{kb:0,stun:KN.hoist+KN.fly+.15});knFling(u,a,e&&(e.isMe?P.alive:brUp(e))?e:null)}
    if(t>.88&&me&&S.dash===a)S.dash=null;return}
  /* meltdown */
  u.face=a.face;if(a.fired||t<a.at)return;a.fired=true;S.swings=2;kilnGrow(u);
  if(!u.net){u.guard=Math.max(u.guard||0,KN.cap);if(me){P.acd.hook=P.acd.toss=0;for(const sk of P.slots)P.acd[sk]=0;renderHp()}else u.cdE=u.cdR=0}
  if(vis){knSpit(u.x,u.z,32,12,15);for(const[r,c]of[[KN.blast*1.05,0xfff3b0],[KN.blast*1.4,0xff5a0c]])ringFx(u.x,u.z,c,.5,r,.48,1);sfx('knBlow');shake=Math.max(shake,me?.85:.35);
    /* twin furnace vents + blazing overdrive corona around his chest as he grows */
    const A=k2(),M=knM(),g=new THREE.Group(),jets=[-1,1].map(sd=>kPart(g,A.spire,M.lava,[sd*.55,2.4,-.5],[-.22,0,-sd*.22],[.42,2.8,.42],.05)),
      halo=kPart(g,A.ring,A.mk(0xffdf86,.9),[0,1.8,0],[Math.PI/2,0,0],[1.8,1.8,1]);
    g.position.set(u.x,0,u.z);g.rotation.y=u.face;
    kfx(g,.75,t=>{const q=t/.75;g.position.set(u.x,0,u.z);g.rotation.y=u.face;jets.forEach((m,i)=>{m.scale.set(.42*(1+.5*q),2.8*(1.2-q*.7)+.4*Math.sin(t*36+i),.42*(1+.5*q))});halo.scale.setScalar(1.4+3.6*easeOut(q));halo.material.opacity=.9*(1-q)});
    if(me){kitFlash('#ffd9a0',.34,300);hs(.11);popNum(u.x,4.8,u.z,'meltdown!','say','#ffcf6b')}}
  for(const e of koPrey(u,u.x,u.z,KN.blast))koHit(u,e,D.ult,{ult:true,kb:9,stun:.5});
  kilnPool(u,u.x,u.z,3.2,6)
}
/* his face over the furnace, then from below as he opens up and grows */
function kilnShot(c){
  if(c.t<c.at-.12)return{x:P.x,z:P.z,a:c.side??=kSide(c.face,P.x,P.z,11.5),d:10.4-3*c.t,h:1.3,y:2,fov:30,k:14};
  const q=ease(clamp((c.t-c.at)/.7));return{x:P.x,z:P.z,a:c.sb??=kSide(c.face,P.x,P.z,14),d:15+2*q,h:1.6+6.5*q*q,y:3-1.4*q,fov:38,k:15}
}
