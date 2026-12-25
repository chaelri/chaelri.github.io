'use strict';
/* ================= Vex: Red Falcon (assassin) =================
   Basic   : Talons: slash, slash, then a spinning kick that leaves a feather standing in the ground behind the foe.
   Passive : Prey: a feather that cuts a foe marks them. Diving through somebody marked mends him a little.
   R       : Feather Fan: five feathers in a fan. They stay where they land. R again calls every feather home, through whoever is in the way; three through the same foe pins them.
   E       : Stoop: a dash straight through. Through a marked foe it cuts much deeper and is ready again at once.
   F (Ult) : Skyfall: up out of reach, five cuts across the ground below, then the dive. It leaves a ring of feathers to call home.
   The loop: R, E through them, R again to drag the feathers back through them, E again.

   ================= Lumi: Moon Moth (support) =================
   Basic   : Moths: a moth of light bites a foe, hops to the next one, then flies home and heals the friend who needs it most. Every third one hops three times.
   E       : Moon Lantern: hangs a lantern that heals friends and sends moths at foes. E again: she flits to it and it bursts.
   R       : Silk: a thread that wraps the first foe it meets. Shot through the lantern, it wraps everyone around it.
   F (Ult) : Moonrise: a moon over her for 7 s: shields, healing, beams on the foes below. E and R are ready again.
   The loop: lantern on them, silk through the lantern, E to burst it on everyone in a cocoon.
   One set of rules for you, the rivals and the other phone (u is P or a rival); js/koa-iris.js runs the clock. */
const VX={fan:8.6,spread:.24,n:5,quill:34,home:36,stay:6,mark:5,dash:7.6,pin:.9,ultR:4.5,ultReach:9,lock:.52,gone:.44,cuts:[.62,.75,.88,1.01,1.14],land:1.46};
const LU={moth:17,hop:5.6,home:9,cast:8.2,hang:6.5,auraR:3.7,burstR:3.7,silk:9.6,silkV:32,wrap:1.25,cocoon:1.6,moon:7,moonR:6.6,blastR:6.4};
const VL_TIME={talon:[.36,.12],stoop:[.44,.09],quills:[.42,.15],recall:[.4,.08],ultvex:[2.15,VX.land],
  mote:[.5,.17],lantern:[.46,.16],flit:[.5,.24],cocoon:[.5,.17],ultlumi:[2.05,1.08]};
const VL_UPS=[
  ['vex','stoop','stoop','dash through your target. through a marked foe it cuts deeper, heals you a little and is ready again at once',7,'M2.6 5.2C8 4.4 12.4 6 15.6 9.6L21.6 8.4 17.2 13c.8 1.6 1.2 3.4 1.2 5.6-3-3.6-6.2-5.2-10-5l3.4-2.4C8.6 10.6 5.4 8.8 2.6 5.2Z'],
  ['vex','quills','feather fan','throw five feathers that stay where they land and mark who they cut. press again to call them home; three through one foe pins them',8,'M12 21.4 4 9.2C3.2 6.2 4.4 4 7 3l5 9 5-9c2.6 1 3.8 3.2 3 6.2ZM12 2.2l1.7 5L12 10.4 10.3 7.2Z'],
  ['lumi','lantern','moon lantern','hang a lantern that heals friends and sends moths at foes. press again to flit to it and burst it',9,'M9.4 2.4h5.2v2.2l3 3v8.2l-3 3.2H9.4l-3-3.2V7.6l3-3ZM11.2 20h1.6v2h-1.6ZM14.6 8.2a4 4 0 1 0 0 6.8 4.6 4.6 0 0 1 0-6.8Z'],
  ['lumi','cocoon','silk','wrap the first foe in a cocoon. shoot it through your lantern to wrap everyone around it; a burst hits them harder',8,'M12 2.4c4.6 2.4 6.8 5.6 6.8 9.6s-2.2 7.2-6.8 9.6C7.4 19.2 5.2 16 5.2 12S7.4 4.8 12 2.4ZM7.4 9.4l9.2-2.6.6 1.8-9.8 2.8ZM7 13.6l10.2-2.9.1 1.9L7.6 15.4ZM9 17.4l7-2-1.4 2.6-4 1.2Z']
];
const VL_ULT={
  vex:{name:'Skyfall',title:'skyfall: rise out of reach, cut across the ground five times, then dive. leaves a ring of feathers to call home',
    i:'<path d="M12 21 2 5l8 4 2-6 2 6 8-4-10 16ZM12 12v9"/>'},
  lumi:{name:'Moonrise',title:'moonrise: a moon over you for 7 seconds. it shields and heals your side and burns foes below. both skills are ready again',
    i:'<path d="M18 3a9 9 0 1 0 3 14A10 10 0 0 1 18 3ZM7 7v8M3 11h8"/>'}
};
const VEX_KIT={basic:'talon',range:2.8,cycle:3,cd:.42,slots:['stoop','quills'],aim:{stoop:8.6,quills:9.5},reach:VX.ultReach+.6,vig:'66,8,35',hold:['quills'],
  dmg:{talon:12,third:17,quill:7,graze:3,recall:5,stoop:14,prey:15,cut:4,ult:22},color:0xff4268,start:vexStart,advance:vexAdvance,shot:vexShot,again:vexAgain,pick:vexPick,reset:()=>{KIT.vex.S.quills=[];KIT.vex.S.fan=false},speed:()=>1.06,
  gone:a=>!!a&&a.k==='ult'&&a.t>VX.gone&&a.t<VX.land-.14};
const LUMI_KIT={basic:'mote',range:8.4,cycle:3,cd:.66,slots:['lantern','cocoon'],aim:{lantern:10.5,cocoon:LU.silk},reach:8,vig:'9,54,57',hold:['lantern'],
  dmg:{mote:13,hop:.6,lamp:4,burst:22,silk:10,ult:28,beam:8},color:0x88ffcd,start:lumiStart,advance:lumiAdvance,shot:lumiShot,again:lumiAgain,pick:lumiPick,reset:()=>{KIT.lumi.S.lamp=null;KIT.lumi.S.moon=0},
  gone:a=>!!a&&a.k==='flit'&&a.fly&&a.t>.03&&a.t<.22};
/* mixed from the recorded samples the game already ships */
Object.assign(SND,{
  vxSlash:[[['knifeSlice',.7,1.25],['cloth',.4,1.5]]],vxKick:[[['cloth',.8,1],['knifeSlice',.6,.95,0,.04]]],
  vxFan:[[['drawKnife',.6,1.5],['cloth',.8,1.3]]],vxStick:[[['impactWood_light',.35,1.7]]],
  vxCall:[[['drawKnife',.5,1.9],['thrusterFire',.25,2.2,.3]]],vxPin:[[['impactPlate_light',.7,1.2],['knifeSlice',.6,.8]]],
  vxStoop:[[['cloth',.9,.8],['knifeSlice',.7,.75,0,.05]]],vxPrey:[[['knifeSlice',.8,.65],['impactGlass_medium',.45,1.3,0,.03]]],
  vxRise:[[['cloth',1,.55],['thrusterFire',.4,1.1,.7]]],vxDive:[[['explosionCrunch',.6,.8],['impactPlate_heavy',.5,.7],['knifeSlice',.7,.5]]],
  luMoth:[[['pluck',.4,1.6],['cloth',.25,2]]],luBite:[[['impactGlass_light',.35,1.7]]],luHome:[[['confirmation',.22,1.7]]],
  luHang:[[['impactBell_heavy',.35,1.7,.9],['maximize',.3,1.4]]],luBurst:[[['impactBell_heavy',.55,1.1,1.2],['impactGlass_heavy',.55,1.1],['forceField',.3,1.6,.5]]],
  luFlit:[[['cloth',.9,1.7],['maximize',.25,1.8]]],luSilk:[[['cloth',.7,1.5],['pluck',.35,.8]]],luWrap:[[['cloth',.8,.8],['impactSoft_medium',.5,1.1]]],
  luMoon:[[['impactBell_heavy',.6,.65,1.8],['forceField',.35,.7,1.2],['lowFrequency_explosion',.4,1.3,.8]]],luBeam:[[['impactGlass_light',.4,1.3],['laserSmall',.12,1.6,.12]]]});
/* a petal hanging down and out at angle a round the waist */
const vlPetal=a=>{const e=new THREE.Euler().setFromRotationMatrix(new THREE.Matrix4().makeRotationY(a).multiply(new THREE.Matrix4().makeRotationX(Math.PI-.62)));return[e.x,e.y,e.z]};
const vlS=u=>u===P?KIT[G.cls].S:u,vlUp=e=>e.isMe?P.alive:brUp(e);

/* ================= cut-stone pieces they share ================= */
let VLG=null;
function vlGeo(){
  if(VLG)return VLG;
  /* a feather lying along +y: a spine ridge, one swept edge, a notch */
  const T=[0,1,0],B=[0,0,0],L=[-.22,.34,0],L2=[-.2,.72,0],R=[.17,.3,0],R2=[.13,.74,0],F=[0,.45,.07],K=[0,.45,-.07],quill=[];
  for(const M of[F,K]){const e=[[B,L],[L,L2],[L2,T],[T,R2],[R2,R],[R,B]];for(const[p,q]of e)quill.push([p,q,M])}
  /* a moth's upper wing, root at 0, reaching out along +x and up; and the round lower one */
  const wing=(pts,c)=>{const t=[];for(const z of[.05,-.05])for(let i=0;i<pts.length;i++){const p=pts[i],q=pts[(i+1)%pts.length];t.push([[...p,0],[...q,0],[...c,z]])}return koTris(t)};
  return VLG={quill:koTris(quill),fore:wing([[0,0],[.12,.5],[.5,.98],[1.05,1.28],[1.3,1.12],[1.16,.74],[1.02,.34],[.62,.02],[.2,-.1]],[.62,.58]),hind:wing([[0,.1],[.5,.06],[.86,-.16],[.94,-.5],[.7,-.86],[.44,-.82],[.36,-1.14],[.2,-.72],[.04,-.34]],[.48,-.38]),
    crescent:new THREE.TorusGeometry(.34,.075,5,14,4.3),tooth:gemGeo([[.5,0],[.3,.5],[0,1]],4)}}
const vlM=(()=>{let m=null;return()=>m||(m={red:gemMat('#ff5a7c','#8c1236',1.2),ink:gemMat('#4a3560','#150c22',1),gold:gemMat('#ffe9a0','#b5681c',1.1),bone:gemMat('#fff4e4','#b39aa8',.9),mint:gemMat('#a6ffdb','#118a72',1.2),cream:gemMat('#eef3e2','#8fb5a8',.7),moon:gemMat('#fffbe0','#d8b765',.7),silk:gemMat('#ffffff','#a9d6cc',.9)})})();

/* ================= Vex: how he looks ================= */
function dressWing(h,cls){return cls==='vex'?dressVex(h):dressLumi(h)}
function dressVex(h){
  const list=[],g=h2Geo(),V=vlGeo(),{neck,spine,hips,arms,legs,elbows}=h.parts;if(h.hip0==null)h.hip0=hips.position.y;
  const ink=hlM('#4a3862','#130b20',1),red=hlM('#ff5177','#8c1236',1.2),deep=hlM('#c42250','#4d0a26',1),gold=hlM('#ffe7a0','#b5681c',1.15),bone=hlM('#fff4e6','#a993a6',.95),glow=hlM('#fff0b0','#ff7a1a',.8);
  const put=(p,geo,m,pos,scale,rot,k=.055)=>hlPut(list,p,geo,m,pos,rot,scale,k);
  /* head: a dark hood drawn down to a point between the eyes, a short hooked beak, long plumes swept back */
  put(neck,gemGeo([[0,-.04],[.36,-.02],[.51,.22],[.52,.5],[.38,.8],[0,.92]],9),ink,[0,0,0],[1,1,1.05],[0,0,0],.07);
  put(neck,gemGeo([[.3,0],[.42,.06],[.44,.16],[.36,.2]],9),red,[0,-.05,.03],[1,1,1.02],[0,0,0],.045);
  put(neck,g.kite,red,[0,.7,.4],[.34,.36,.16],[-.62,0,0],.045);
  for(const s of[-1,1]){put(neck,g.shard,glow,[s*.21,.4,.52],[.19,.07,.06],[0,s*.38,s*.34],.03);put(neck,g.shard,bone,[s*.34,.2,.38],[.1,.17,.08],[0,s*.7,-s*.3],.035)}
  put(neck,gemGeo([[.16,0],[.13,.16],[.07,.28],[0,.34]],6),gold,[0,.27,.46],[1,1,.95],[Math.PI/2+.34,0,0],.05);put(neck,V.tooth,gold,[0,.21,.76],[.12,.2,.13],[Math.PI-.1,0,0],.04);
  for(const s of[-1,1]){put(neck,V.quill,red,[s*.3,.66,-.02],[1.05,1.25,1.5],[-.95,0,-s*.5],.055);put(neck,V.quill,ink,[s*.38,.5,-.1],[1,1.0,1.5],[-1.2,0,-s*.8],.055)}put(neck,V.quill,gold,[0,.8,-.02],[1,1.0,1.5],[-1.12,0,0],.05);
  /* chest: a dark breastplate cut to a V, feathers over the shoulders */
  put(spine,gemGeo([[.3,.2],[.5,.5],[.6,.78],[.46,1.0],[0,1.06]],9),ink,[0,0,0],[1.0,.95,1],[0,0,0],.07);
  for(const s of[-1,1]){put(spine,V.quill,red,[s*.03,.16,.5],[1.3,.86,1.5],[-.2,0,-s*.52],.045);put(spine,V.quill,gold,[s*.02,.14,.55],[.6,.52,1.3],[-.16,0,-s*.5],0)}put(spine,g.shard,glow,[0,.3,.6],[.09,.13,.06],[0,0,0],.035);
  for(const s of[-1,1])for(let j=0;j<2;j++)put(spine,V.quill,j?ink:red,[s*(.3+.06*j),.98-.03*j,-.05],[1.2,.62,1.5],[-.5,0,-s*(1.05+.32*j)],.045);
  put(hips,g.drum,gold,[0,.1,0],[.43,.09,.41],[0,Math.PI/8,0],.045);put(hips,V.quill,red,[0,.1,.42],[1.25,.56,1.3],[Math.PI-.1,0,0],.045);for(const s of[-1,1])put(hips,V.quill,ink,[s*.3,.12,.2],[1.3,.6,1.4],[Math.PI,0,s*.42],.045);
  /* tail */
  for(let i=0;i<5;i++)put(hips,V.quill,i%2?ink:red,[(i-2)*.09,.06,-.36],[1.2,1.0-.1*Math.abs(i-2),1.4],[-2.05,0,-(i-2)*.24],.05);
  /* wings: four long feathers a side on a gold joint, folded down his back until he moves */
  const wings=h.parts.vexWings=hlGroup(spine,[0,.8,-.4]);
  for(const d of[-1,1]){const w=hlGroup(wings,[d*.24,0,0]);put(w,g.shard,gold,[d*.06,.03,.02],[.2,.17,.15],[0,0,0],.045);
    for(let j=0;j<5;j++)put(w,V.quill,[red,ink,red,ink,deep][j],[d*(.08+.02*j),0,-.03*j],[1.5,1.72-.17*j,1.6],[0,0,-d*(.42+j*.36)],.06);
    for(let j=0;j<3;j++)put(w,V.quill,j===1?gold:deep,[d*.08,.02,.07],[1.2,.9-.12*j,1.4],[0,0,-d*(.5+j*.46)],.045)}
  for(const[i,a]of arms.entries()){const s=i?1:-1,e=elbows[i];hlArm(list,a,ink,gold);
    put(a,gemGeo([[.33,0],[.38,.09],[.3,.22],[0,.3]],7),ink,[s*.02,-.04,0],[.86,.86,.9],[0,0,-s*.24],.06);
    put(e,gemGeo([[.15,0],[.22,.14],[.2,.26],[.14,.3]],7),red,[0,-.32,0],[1,1,1],[0,0,0],.045);put(e,V.quill,ink,[s*.12,-.2,-.1],[.9,.52,1.4],[-.7,0,-s*.9],.04);
    /* three curved talons on each hand */
    for(let j=-1;j<=1;j++){put(e,V.tooth,bone,[j*.12,-.44,.08],[.11,.34,.13],[Math.PI-.35,0,j*.16],.04);put(e,V.tooth,bone,[j*.15,-.72,.2],[.085,.24,.1],[Math.PI-1.0,0,j*.1],.035)}}
  for(const[i,l]of legs.entries()){const s=i?1:-1,j=l.userData.lower,lo=l.userData.lowerLen;put(l,gemGeo([[.12,0],[.26,.1],[.29,.26],[.2,.36]],7),ink,[0,-.3,0],[1,1,1.05],[0,0,0],.05);
    put(j,gemGeo([[.13,0],[.16,.1],[.22,.24]],6),gold,[0,-lo+.03,0],[1,1,1],[0,0,0],.045);
    for(let q=-1;q<=1;q++)put(j,V.tooth,gold,[q*.13+s*.02,-lo+.07,.14],[.15,.34,.15],[Math.PI/2+.12,0,-q*.42],.04);put(j,V.tooth,gold,[0,-lo+.07,-.1],[.13,.22,.13],[-Math.PI/2-.12,0,0],.035)}
  vexPose(h,{k:'idle'});return list
}
/* open 0..1: wings from folded to full spread */
function vexWingSet(h,open,flap=0,back=0){for(const[i,d]of[-1,1].entries()){const w=h.parts.vexWings.children[i];w.rotation.set(-.1-.45*back,d*(.42-.36*open+.4*back),d*(-.62+.98*open+flap))}}
function wingPose(h,s,cls){(cls==='vex'?vexPose:lumiPose)(h,s)}
function vexPose(h,s){
  const{arms:A,elbows:E,spine,neck,hips,legs,knees,air}=h.parts,t=s.t||0,k=s.k,c=s.clock||0,mix=h2Mix,seg=(a,b)=>clamp((t-a)/(b-a)),arm=(i,x,z,e)=>{A[i].rotation.set(x,0,(i?1:-1)*z);E[i].rotation.set(e,0,0)};
  const low=v=>{hips.position.y=h.hip0-.15*v;legs[0].rotation.set(-.6*v,0,-.12*v);legs[1].rotation.set(.42*v,0,.12*v);knees[0].rotation.x=.72*v;knees[1].rotation.x=.5*v};
  air.position.y=0;
  if(k==='idle'){
    if(s.moving){spine.rotation.x=.42;neck.rotation.x=-.34;arm(0,.75,.4,-.2);arm(1,.75,.4,-.2);vexWingSet(h,.34,.07*Math.sin(c*14),.7);return}
    const b=Math.sin(c*3);low(.8);hips.position.y+=.02*b;spine.rotation.set(.2,.2,0);neck.rotation.set(-.16,-.2+.12*Math.sin(c*.9),0);arm(0,-.3,.42,-.8-.05*b);arm(1,-.1,.5,-.9+.05*b);vexWingSet(h,.16+.04*b);return}
  if(k==='talon'&&s.n===2){ /* a full turn, heel out, wings wide */
    const u=ease(seg(.02,.3)),b=Math.sin(Math.PI*seg(0,.36));hips.rotation.y=-6.283*u;air.position.y=.55*b;spine.rotation.set(-.2*b,0,.25*b);legs[1].rotation.set(-1.35*b,0,.7*b);legs[0].rotation.set(.3*b,0,0);knees[0].rotation.x=1.1*b;arm(0,-.4,1.3*b+.3,-.3);arm(1,-.4,1.3*b+.3,-.3);vexWingSet(h,.3+.7*b);return}
  if(k==='talon'){
    const i=s.n===1?0:1,q=i?1:-1,w=easeOut(seg(0,.08)),d=ease(seg(.07,.14)),r=ease(seg(.2,.36)),b=1-r;low(1);spine.rotation.set(.34,q*mix(.7*w,-.85,d)*b,0);hips.rotation.y=q*mix(-.2*w,.4,d)*b;neck.rotation.set(-.24,q*mix(-.4*w,.45,d)*b,0);
    arm(i,mix(-.2,mix(-1.5*w,-1.25,d),b),mix(.45,mix(1.5*w,-.75,d),b),mix(-.85,mix(-1.2,-.15,d),b));arm(1-i,.5,.6,-1.1);vexWingSet(h,.2+.4*b*d,0,.5);return}
  if(k==='quills'){ /* both arms cross, then open: the fan leaves his wings */
    const w=easeOut(seg(0,.12)),d=ease(seg(.11,.2)),r=ease(seg(.28,.42)),b=1-r;low(1);spine.rotation.x=mix(.2,mix(.55*w,-.2,d),b);neck.rotation.x=-spine.rotation.x*.7;
    for(const i of[0,1])arm(i,mix(-.2,mix(-1.3*w,-1.2,d),b),mix(.45,mix(-.6*w,1.25,d),b),mix(-.85,mix(-1.5,-.1,d),b));vexWingSet(h,.16+(mix(-.1*w,.84,d))*b,.3*d*b);air.position.y=.3*Math.sin(Math.PI*seg(.06,.34));return}
  if(k==='recall'){ /* one hand out, then torn back */
    const w=easeOut(seg(0,.08)),d=ease(seg(.08,.2)),b=1-ease(seg(.28,.4));low(1.1);spine.rotation.set(mix(.2,mix(.4*w,-.24,d),b),mix(-.4*w,.6,d)*b,0);neck.rotation.set(-.2,-spine.rotation.y*.7,0);arm(1,mix(-.2,mix(-1.55*w,.5,d),b),mix(.45,mix(.05,.9,d),b),mix(-.85,mix(-.05,-1.9,d),b));arm(0,-.5,.7,-1);vexWingSet(h,.2+.7*b*w,-.2*d*b);return}
  if(k==='stoop'){ /* flat out, talons first, wings back */
    const w=easeOut(seg(0,.08)),b=1-ease(seg(.32,.44));low(.5+.8*w*b);hips.rotation.x=.95*w*b;air.position.y=.35*w*b;spine.rotation.x=.25*b;neck.rotation.x=-.9*w*b;arm(0,mix(-.2,-2.75,w*b),.14,-.1);arm(1,mix(-.2,-2.75,w*b),.14,-.1);legs[0].rotation.x=legs[1].rotation.x=.35*b;knees[0].rotation.x=knees[1].rotation.x=.25;vexWingSet(h,.62*b,0,1.1*b);return}
  if(k==='ult'){
    if(t<VX.land-.14){const w=easeOut(seg(0,.2)),u=seg(.2,VX.gone+.06);low(1.7*w*(1-u));air.position.y=7*u*u;spine.rotation.x=.55*w*(1-u)-.2*u;neck.rotation.x=-.3*w-.5*u;arm(0,mix(-.4,.7,w),.7+.5*u,-.4);arm(1,mix(-.4,.7,w),.7+.5*u,-.4);vexWingSet(h,mix(1.05,.1,ease(u))*w,.35*Math.sin(t*20)*(1-u)*w);return}
    const u=clamp((t-VX.land+.14)/.14),b=1-ease(seg(VX.land+.38,2.12));air.position.y=6*(1-u*u);low(1.8*b*u);spine.rotation.x=.7*b;neck.rotation.x=-.65*b;arm(0,mix(-.2,.85,b),.45+.8*b,-.3);arm(1,mix(-.2,-1.0,b),.2,-.15);vexWingSet(h,.2+.85*b,.16*Math.sin(t*9)*b)}
}

/* ================= Vex: feathers, cuts and the falcon ================= */
/* a feather on its way out, standing in the ground, or on its way home. All of it is one object */
function vexQuill(u,x,z,face,len,{hits=null,delay=0,first=false}={}){
  const S=vlS(u),V=vlGeo(),M=vlM(),A=k2(),g=new THREE.Group(),m=new THREE.Group(),own=u===P||u.ally,q={u,x,z,t:0,down:false,home:false,dead:false};g.add(m);(S.quills||=[]).push(q);
  kPart(m,V.quill,M.red,[0,-.62,0],[0,0,0],[1.35,1.25,1.7],.07);kPart(m,V.quill,M.gold,[0,-.66,.03],[0,0,0],[.6,.62,1.6]);const ring=kFloor(g,A.ring,A.mk(own?0xffd1a0:0xff3b4e,0),.07,.5),tail=kPart(m,A.shard,A.mk(0xff4268,.7),[0,-1.2,0],[0,0,0],[.07,1.1,.07]);
  let n=0;const life=len/VX.quill,seen=new Set(),sx=x,sz=z;
  koLive(g,(t,dt)=>{t-=delay;if(t<0){g.visible=false;return false}q.t=t;const alive=u===P?P.alive:brUp(u);
    if(q.dead||!alive||vlS(u).quills!==S.quills||!q.home&&t>life+VX.stay){q.dead=true;return true}
    g.visible=u===P||!u.g||u.g.visible||q.down;
    if(q.home){ /* home, faster and faster, cutting on the way */
      const d=Math.hypot(u.x-q.x,u.z-q.z),v=Math.min(d,(q.v=Math.min(VX.home,(q.v||8)+150*dt))*dt),a=Math.atan2(u.x-q.x,u.z-q.z);
      if((q.w=(q.w||0)-dt)>0)return false;q.x+=Math.sin(a)*v;q.z+=Math.cos(a)*v;g.position.set(q.x,1.05,q.z);m.rotation.set(Math.PI/2,0,0);g.rotation.y=a;m.rotation.y=0;tail.material.opacity=.8;ring.visible=false;
      for(const e of koPrey(u,q.x,q.z,.62)){if(seen.has(e))continue;seen.add(e);const c=(q.count.get(e)||0)+1;q.count.set(e,c);if(c<=4)koHit(u,e,VEX_KIT.dmg.recall,{kb:0,stun:c===3?VX.pin:0});vexMark(u,e);
        if(koVis(u)||brNear(e.x,e.z)){kStreak(e.x,e.z,a,2.6,.4,.22,1.2,0xff6a86);if(c===3){vexPin(e);sfx('vxPin');if(u===P){hs(.07);shake=Math.max(shake,.26);popNum(e.x,3.2,e.z,'pinned!','say','#ffb3bf')}}}}
      if(d<1){q.dead=true;if(koVis(u))ringFx(u.x,u.z,0xff8aa0,.3,1.1,.18,.7);return true}return false}
    if(t<life){const d=VX.quill*t;q.x=sx+Math.sin(face)*d;q.z=sz+Math.cos(face)*d;g.position.set(q.x,1.05,q.z);g.rotation.y=face;m.rotation.x=Math.PI/2;
      if(hits)for(const e of koPrey(u,q.x,q.z,.5)){if(seen.has(e))continue;seen.add(e);const c=hits.get(e)||0;hits.set(e,c+1);koHit(u,e,c?VEX_KIT.dmg.graze:VEX_KIT.dmg.quill,{kb:1});vexMark(u,e);if(koVis(u))kStreak(e.x,e.z,face,2.2,.35,.2,1.2,0xff6a86)}
      return false}
    if(!q.down){q.down=true;q.x=sx+Math.sin(face)*len;q.z=sz+Math.cos(face)*len;if(koVis(u)){ringFx(q.x,q.z,0xff6a86,.15,.9,.2,.8);if(first)sfx('vxStick')}}
    n=t-life;const out=clamp((life+VX.stay-t)/.5),w=Math.exp(-7*n)*Math.sin(n*40)*.3;g.position.set(q.x,.62,q.z);g.rotation.y=face;m.rotation.set(Math.PI-.38+w,0,0);m.position.y=.18;tail.material.opacity=0;ring.material.opacity=(own?.45:.85)*out*(.8+.2*Math.sin(t*6));ring.scale.setScalar(.5+.04*Math.sin(t*6));m.scale.setScalar(.6+.4*out);return false});
  return q}
/* red bars through a pinned foe */
function vexPin(e){const M=vlM(),V=vlGeo(),g=new THREE.Group();for(let i=0;i<3;i++){const a=i*2.094+.5,q=new THREE.Group();q.rotation.y=a;g.add(q);kPart(q,V.quill,M.red,[0,.1,.62],[-.55,0,0],[1.5,1.7,1.7],.07)}
  koLive(g,t=>{if(t>VX.pin||!vlUp(e))return true;g.visible=e.isMe||!e.g||e.g.visible;g.position.set(e.x,0,e.z);const k=easeOut(clamp(t/.08))*(1-ease(clamp((t-VX.pin+.15)/.15)));g.scale.set(1.5-.5*k,Math.max(.001,k),1.5-.5*k);return false})}
/* marked: two feathers crossed over their head */
function vexMark(u,e){
  if(e.isBox||e.isRock)return;const had=e.vexMark&&e.vexMark.by===u&&e.vexMark.until>G.time,mark=had?e.vexMark:e.vexMark={by:u};mark.until=G.time+VX.mark;if(had||!koVis(u)&&!e.isMe)return;
  const V=vlGeo(),M=vlM(),g=new THREE.Group();for(const d of[-1,1])kPart(g,V.quill,d>0?M.red:M.gold,[-d*.2,-.3,0],[0,0,-d*.62],[1,.78,1.5],.06);
  koLive(g,t=>{if(e.vexMark!==mark||G.time>mark.until||!vlUp(e))return true;g.visible=e.isMe||!e.g||e.g.visible;const k=1+.7*Math.exp(-9*t);g.scale.setScalar(k);g.position.set(e.x,4.35+.07*Math.sin(t*6),e.z);g.quaternion.copy(camera.quaternion);return false})}
const vexPrey=(u,e)=>!!e.vexMark&&e.vexMark.by===u&&e.vexMark.until>G.time;
/* the trail of a dash: a red blade with feathers falling out of it */
function vexTrail(a,b,w,hot){
  const d=Math.hypot(b.x-a.x,b.z-a.z),f=Math.atan2(b.x-a.x,b.z-a.z),s=Math.sin(f),c=Math.cos(f),V=vlGeo(),M=vlM(),A=k2(),g=new THREE.Group();kStreak((a.x+b.x)/2,(a.z+b.z)/2,f,d*1.15,w*1.5,.3,1.1,hot?0xffd36a:0xff4268);kStreak((a.x+b.x)/2,(a.z+b.z)/2,f,d*.95,w*.5,.22,1.12,0xffffff);
  g.position.set(a.x,.07,a.z);g.rotation.y=f;const m=kPart(g,h2Geo().box,A.mk(hot?0xffc24a:0xff4268,.55),[0,0,d/2],[0,0,0],[w*1.3,.02,d]),p=[...Array(Math.min(9,3+Math.round(d)))].map((_,i,l)=>kPart(g,V.quill,i%3?M.red:M.gold,[rnd(-w,w)*.7,rnd(.6,1.6),d*(i+.5)/l.length],[rnd(0,3),rnd(0,3),rnd(0,3)],[.75,.62,1.4],.05));
  kfx(g,.7,t=>{const q=t/.7;m.scale.x=w*1.3*(1-ease(clamp(q*1.8)));m.material.opacity=.55*(1-clamp(q*1.8));p.forEach((o,i)=>{o.position.y=Math.max(.05,o.position.y-.022-.01*(i%3));o.rotation.x+=.09;o.rotation.y+=.06;o.scale.setScalar(.7*(1-ease(clamp((q-.5)/.5)))+.001)})});void s;void c}
/* the falcon that comes down with him: ten steps from wing to wing */
function vexFalcon(){
  const V=vlGeo(),M=vlM(),g=new THREE.Group(),W=[];kPart(g,gemGeo([[0,-1.5],[.5,-1],[.78,.1],[.56,.9],[.42,1.3],[0,1.6]],8),M.red,[0,0,0],[0,0,0],[1,1.15,.85],.1);kPart(g,V.tooth,M.gold,[0,-1.55,.1],[Math.PI,0,0],[.6,.95,.6],.08);
  for(const s of[-1,1]){kPart(g,k2().shard,M.gold,[s*.34,-1.15,.5],[0,0,s*.6],[.2,.08,.08]);const w=new THREE.Group();w.position.set(s*.55,.1,0);g.add(w);W.push(w);for(let j=0;j<7;j++)kPart(w,V.quill,j%2?M.ink:M.red,[0,-.06*j,-.05*j],[0,0,-s*(1.12-j*.17)],[4.2,4.9-.36*j,3],.1);for(let j=0;j<4;j++)kPart(w,V.quill,j%2?M.gold:M.red,[0,0,.16],[0,0,-s*(1.2-j*.24)],[3,2.5-.3*j,2.5],.08)}
  for(let j=-2;j<=2;j++)kPart(g,V.quill,j%2?M.ink:M.red,[j*.14,1.1,0],[0,0,-j*.22],[2.6,2.4,2],.09);g.userData.flap=k=>W.forEach((w,i)=>{w.rotation.y=(i?-1:1)*k});return g}

/* ================= Vex: the rules ================= */
/* pressing R again: only while the fan (or the ring from the ultimate) is out */
function vexAgain(u,k){if(varBase(k)!=='quills')return null;const S=vlS(u);if(!S.fan||(u===P&&S.fanKey&&S.fanKey!==k&&P.slots.includes(S.fanKey)))return null;return S.quills.some(q=>!q.dead&&q.down)?'recall':'wait'}
function vexPick(k){if(k!=='stoop')return null;return kNear(P,VX.dash+1.2).filter(e=>vexPrey(P,e)&&(G.mode!=='royale'||(!BR.can||BR.can(e))&&brClear(P.x,P.z,e.x,e.z))).sort((a,b)=>Math.hypot(a.x-P.x,a.z-P.z)-Math.hypot(b.x-P.x,b.z-P.z))[0]||null}
/* once the feathers are gone, called or not, the cooldown starts */
function vexWatch(u){const S=vlS(u);if(!S.fan)return;const g=new THREE.Group();S.fanGen=(S.fanGen||0)+1;const gen=S.fanGen;koLive(g,()=>{if(vlS(u)!==S||S.fanGen!==gen)return true;if(S.fan&&S.quills.some(q=>!q.dead&&!q.home))return false;if(S.fan){S.fan=false;if(u===P)kitCD(S.fanKey||'quills',ACD.quills()*CDM())}return true})}
function vexStart(u,a){
  const me=u===P,S=vlS(u),k=a.k,vis=koVis(u);
  if(k==='talon'){if(a.n===2){a.len=.42;a.at=.14}return}
  if(k==='recall'){a.gen=S.quills||[];return}
  if(k==='quills')return;
  a.from={x:u.x,z:u.z};a.took=new Set();
  if(k==='stoop'){const st=me&&!a.f?koStick():null;if(st!=null)a.face=u.face=st;const d=a.f?Math.min(VX.dash,Math.hypot(a.f.x-u.x,a.f.z-u.z)+2.4):VX.dash;a.to=me?kitWallEnd(u.x,u.z,a.face,d,40):brPath2(u,a.face,d,40);a.far=Math.hypot(a.to.x-u.x,a.to.z-u.z);if(me)S.dash=a;else brTeleLane(u.x,u.z,a.face,a.far,a.at+.06,.5);if(vis)sfx('vxStoop');return}
  a.to={x:u.x,z:u.z};vexTrack(u,a,1);if(vis){sfx('vxRise');ringFx(u.x,u.z,0xff4268,.2,3,.5,.9)}
  if(!(vis||brNear(a.to.x,a.to.z)))return;
  /* the ground below him, and his shadow going round it */
  const A=k2(),V=vlGeo(),g=new THREE.Group(),R=VX.ultR,disc=kFloor(g,A.disc,A.mkFlat(0x5a0a24,.42),.05,R),rim=kFloor(g,A.ring,A.mk(me?0xffc2cc:0xff3b4e,.95),.075,R),in1=kFloor(g,A.ring,A.mk(0xff4268,.8),.08,1),sh=new THREE.Group();g.add(sh);
  for(const s of[-1,1])for(let j=0;j<4;j++)kPart(sh,V.quill,A.mkFlat(0x17040c,.7),[0,0,0],[-Math.PI/2,0,-s*(.9+.3*j)],[3,2.3-.25*j,1]);kPart(sh,A.shard,A.mkFlat(0x17040c,.7),[0,0,0],[0,0,0],[.34,.02,1.2]);
  const bird=vexFalcon();bird.visible=false;g.add(bird);
  koLive(g,()=>{const t=a.t,on=easeOut(clamp((t-.24)/.2)),out=ease(clamp((t-VX.land-.05)/.3));if((me?S.cine:u.act)!==a||out>=1)return true;g.position.set(a.to.x,0,a.to.z);disc.scale.setScalar(R*on+.001);disc.material.opacity=.42*(1-out);rim.scale.setScalar(R*on+.001);rim.material.opacity=.95*(1-out);const w=clamp((t-VX.lock)/(VX.land-VX.lock));in1.scale.setScalar(Math.max(.05,R*(1-w)));in1.material.opacity=t<VX.lock?0:.8*(1-out);
    const an=a.face+t*6;sh.visible=t>VX.gone&&t<VX.land-.12;sh.position.set(Math.sin(an)*R*.55,.09,Math.cos(an)*R*.55);sh.rotation.y=an+Math.PI/2;sh.scale.setScalar(1+.5*w);
    const d=clamp((t-VX.land+.2)/.2);bird.visible=t>VX.land-.2&&t<VX.land+.16;bird.position.set(0,1.9+9*(1-d*d),0);bird.rotation.y=a.face;bird.scale.setScalar(1.05*(1-.9*clamp((t-VX.land)/.16)));bird.userData.flap(.75*(1-d)+.1);return false})
}
function vexTrack(u,a,k){
  const f=a.f,ok=f&&!f.isRock&&(u===P?rkLive(f):f.isMe||f.isBot?brUp(f):f.hp>0),face=ok?Math.atan2(f.x-a.from.x,f.z-a.from.z):a.face,d=ok?Math.min(VX.ultReach,Math.hypot(f.x-a.from.x,f.z-a.from.z)):4.5,q=u===P?kitWallEnd(a.from.x,a.from.z,face,d,24):brPath2(a.from,face,d,24);a.face=face;a.to.x+=(q.x-a.to.x)*k;a.to.z+=(q.z-a.to.z)*k}
function vexAdvance(u,a,dt=0){
  const me=u===P,S=vlS(u),vis=koVis(u),D=VEX_KIT.dmg,k=a.k,t=a.t,f=a.f,live=f&&(f.isRock?f.state!=='dead':me?rkLive(f):f.isMe||f.isBot||f.hp!=null?brUp(f):false);S.quills||=[];
  if(k==='talon'){
    if(t<a.at&&live)a.face=kiAngle(u,f);u.face=a.face;if(a.fired||t<a.at)return;a.fired=true;S.swings++;const kick=a.n===2;
    if(vis){slashFx(kick,kick?.05:a.n?.5:-.5,kick?1.05:1.02,a.n?1:-1,{ang:a.face,x:u.x,z:u.z,y:1.05,mat:vlM().red,hex:0xff6a86,el:'gem',life:kick?.3:.2,rev:.06});sfx(kick?'vxKick':'vxSlash')}
    if(f&&f.isRock){if(me&&rocks.includes(f)&&Math.hypot(f.x-u.x,f.z-u.z)<VEX_KIT.range+1)hitRock(f,D[kick?'third':'talon']*2);return}
    let n=0;for(const e of koPrey(u,u.x,u.z,kick?3.1:VEX_KIT.range)){if(!kick&&Math.hypot(e.x-u.x,e.z-u.z)>.9&&angDiff(a.face,kiAngle(u,e))>1.15)continue;n++;koHit(u,e,D[kick?'third':'talon'],{basic:true,kb:kick?3:1})}
    if(n&&vis)sfx('sbHit');
    if(kick&&(n||live)){const old=S.quills.filter(q=>!q.dead);if(old.length<9)vexQuill(u,u.x,u.z,a.face,kiLane(u,a.face,5.4),{hits:new Map(),first:true})}return}
  if(k==='quills'){
    if(t<a.at&&live)a.face=kiAngle(u,f);u.face=a.face;if(a.fired||t<a.at)return;a.fired=true;const hits=new Map(),vr=me?(a.vr!=null?a.vr:skv(u,'vex')):skv(u,'vex');if(vr)for(let i=0;i<8;i++){const w=a.face+i*.785;vexQuill(u,u.x,u.z,w,Math.max(.6,kiLane(u,w,5.2)),{hits,first:!i})}else for(let i=0;i<VX.n;i++){const w=a.face+(i-(VX.n-1)/2)*VX.spread;vexQuill(u,u.x,u.z,w,Math.max(.6,kiLane(u,w,VX.fan-.5*Math.abs(i-2))),{hits,first:i===2})}S.fan=true;S.fanKey=a.sk||'quills';vexWatch(u);
    if(vis){sfx('vxFan');ringFx(u.x,u.z,0xff8aa0,.3,2,.24,.9)}return}
  if(k==='recall'){
    u.face=a.face;if(a.fired||t<a.at)return;a.fired=true;const count=new Map();S.quills.filter(q=>!q.dead&&!q.home).sort((p,q)=>Math.hypot(q.x-u.x,q.z-u.z)-Math.hypot(p.x-u.x,p.z-u.z)).forEach((q,i)=>{q.home=true;q.count=count;q.w=i*.016});
    if(vis){sfx('vxCall');ringFx(u.x,u.z,0xff8aa0,3.4,.4,.3,.9)}return}
  if(k==='stoop'){
    u.face=a.face;if(t<a.at||a.done)return;const q=easeOut(clamp((t-a.at)/.2)),s=Math.sin(a.face),c=Math.cos(a.face);
    if(!u.net){u.x=h2Mix(a.from.x,a.to.x,q);u.z=h2Mix(a.from.z,a.to.z,q);if(G.mode==='royale')royaleCollide(u,.55)}
    for(const e of koPrey(u,a.from.x,a.from.z,a.far+1.1)){const x=e.x-a.from.x,z=e.z-a.from.z,al=x*s+z*c;if(a.took.has(e)||al<-.4||al>a.far*q+.7||Math.abs(x*c-z*s)>1.2)continue;a.took.add(e);const prey=vexPrey(u,e);if(prey){e.vexMark=null;a.hot=true}
      koHit(u,e,D.stoop+(prey?D.prey:0),{kb:1});
      if(prey&&!u.net){lumiHeal(u,.07);if(me){P.acd.stoop=0;popNum(e.x,3.3,e.z,'again!','say','#ffd36a')}else{u.cdE=.18;u.skillCD=Math.min(u.skillCD,.18)}}
      if(vis){kStreak(e.x,e.z,a.face+.8,3.6,.5,.26,1.2,prey?0xffd36a:0xff6a86);if(prey)kStreak(e.x,e.z,a.face-.8,3.6,.5,.26,1.2,0xffd36a);ringFx(e.x,e.z,prey?0xffdc75:0xff4268,.2,prey?2.5:1.4,.3,1);sfx(prey?'vxPrey':'sbCut');if(me){hs(prey?.08:.04);shake=Math.max(shake,prey?.3:.16)}}}
    if(q>=1){a.done=true;if(vis)vexTrail(a.from,u,.5,a.hot);if(me)S.dash=null}return}
  /* skyfall */
  if(t<VX.lock)vexTrack(u,a,1-Math.exp(-12*dt));else if(!a.locked){a.locked=true;if(!me)brTele(a.to.x,a.to.z,0,Math.PI,VX.ultR,VX.land-t)}
  u.face=a.face;if(t>VX.gone*.6&&t<VX.land+.1){if(me)P.inv=Math.max(P.inv,.12);else if(!u.net)u.inv=Math.max(u.inv||0,.12)}
  if(!u.net&&t>VX.gone&&t<VX.land){const q=ease(clamp((t-VX.gone)/(VX.land-.2-VX.gone)));u.x=h2Mix(a.from.x,a.to.x,q);u.z=h2Mix(a.from.z,a.to.z,q)}
  const{x,z}=a.to,near=vis||brNear(x,z);a.cut??=0;
  while(a.cut<VX.cuts.length&&t>=VX.cuts[a.cut]){const w=a.face+a.cut*2.51+.4,R=VX.ultR*1.02,s=Math.sin(w)*R,c=Math.cos(w)*R;a.cut++;if(near){vexTrail({x:x-s,z:z-c},{x:x+s,z:z+c},.6,a.cut%2);sfx('sbCut');shake=Math.max(shake,me?.2:.1)}for(const e of koPrey(u,x,z,VX.ultR)){koHit(u,e,D.cut,{ult:true,kb:0,stun:a.cut===1?.35:0});vexMark(u,e)}}
  if(!a.fired&&t>=VX.land){a.fired=true;for(const e of koPrey(u,x,z,VX.ultR))koHit(u,e,D.ult,{ult:true,kb:4,stun:.6});
    for(let i=0;i<8;i++){const w=i*.785+a.face;vexQuill(u,x,z,w,Math.max(.6,kiLane({x,z},w,VX.ultR-.3)),{first:!i})}S.fan=true;S.fanKey=P.slots.find(sk=>varBase(sk)==='quills')||'quills';vexWatch(u);if(!u.net){if(me){P.acd.stoop=0;P.acd.quills=0;for(const sk of P.slots)P.acd[sk]=0}else u.cdE=u.cdR=0}
    if(near){ringFx(x,z,0xffffff,.5,VX.ultR*1.1,.32,1);ringFx(x,z,0xff4268,.4,VX.ultR*1.45,.5,.95);for(let i=0;i<22;i++){const w=rnd(0,6.28),v=rnd(4,11);iceShard(x,rnd(.3,1.4),z,i%3?['#ff7a92','#8c1236']:['#ffe9a0','#b5681c'],rnd(.9,1.8),Math.sin(w)*v,rnd(4,9),Math.cos(w)*v,rnd(.4,.8))}sfx('vxDive');shake=Math.max(shake,me?.75:.32);if(me){kitFlash('#ffd0d8',.3,260);hs(.1);popNum(x,4.4,z,'skyfall!','say','#ffb3bf')}}}
}
/* his face as the wings open, the sky over the circle, then level with the dive */
function vexShot(c){
  const x=c.to?c.to.x:P.x,z=c.to?c.to.z:P.z,t=c.t;
  if(t<VX.gone)return{x:P.x,z:P.z,a:c.side??=kSide(c.face),d:9.8-2*t,h:1.1,y:1.7+2.6*ease(clamp((t-.22)/.22)),fov:32,k:14};
  if(t<VX.land-.2)return{x,z,a:(c.sb??=kSide(c.face,x,z,13))*.7+(t-.4)*.7,d:12.5,h:10.5,y:.2,fov:35,k:12};
  if(t<VX.land+.24)return{x,z,a:c.sc??=kiClear(c.face,x,z,[1.2,-1.2,.9,-.9,1.5,-1.5],15),d:15,h:2.6,y:2.9,fov:40,k:18};
  const q=clamp((t-VX.land-.24)/.4);return{x,z,a:.15*(1-q),d:14+2*q,h:8+2*q,y:.8,fov:35,k:12}
}

/* ================= Lumi: how she looks ================= */
function dressLumi(h){
  const list=[],g=h2Geo(),V=vlGeo(),{neck,spine,hips,arms,legs,elbows}=h.parts;if(h.hip0==null)h.hip0=hips.position.y;
  const mint=hlM('#8dffd2','#0d7a68',1.2),teal=hlM('#2fa892','#083f41',1),cream=hlM('#fffdf2','#b4c9c0',.75),fluff=hlM('#ffffff','#cfd9cf',.35),gold=hlM('#ffeaa6','#b87f2c',1.1),night=hlM('#1f4650','#04161c',1.5),glow=hlM('#fffbd6','#ffd66a',.8);
  const put=(p,geo,m,pos,scale,rot,k=.055)=>hlPut(list,p,geo,m,pos,rot,scale,k);
  const ORB=gemGeo([[0,-1],[.62,-.78],[1,0],[.62,.78],[0,1]],10);
  /* face: soft hood, a dark face with two lit eyes, like the rest of the cast */
  put(neck,gemGeo([[0,-.08],[.46,-.03],[.61,.24],[.6,.56],[.42,.86],[0,.97]],10),cream,[0,0,0],[1,1,1.02],[0,0,0],.07);
  put(neck,g.box,night,[0,.4,.52],[.82,.4,.2],[0,0,0],0);
  for(const s of[-1,1]){put(neck,g.shard,glow,[s*.2,.42,.64],[.17,.062,.05],[0,0,s*.34],0);
    /* antennae: a curved stem with combs on both sides */
    const an=hlGroup(neck,[s*.24,.84,.14],[.35,0,-s*.42]);h.parts['lumiAnt'+(s>0?1:0)]=an;put(an,g.drum,teal,[0,.25,0],[.036,.54,.036],[0,0,0],.035);put(an,g.drum,teal,[s*.09,.66,-.02],[.03,.36,.03],[0,0,-s*.5],.03);put(an,g.shard,glow,[s*.2,.88,-.03],[.1,.13,.1],[0,0,0],.04);
    for(let j=0;j<4;j++)for(const d of[-1,1])put(an,V.quill,mint,[s*Math.max(0,j-1.5)*.05,.2+j*.15,0],[.3,.33-.05*j,.8],[0,0,-d*(.95-.1*j)],.026)}
  put(neck,V.crescent,gold,[0,.79,.44],[.42,.42,.6],[-.35,0,-.6],.035);
  /* a big fur collar, a bell of petals for a skirt */
  for(let i=0;i<11;i++){const a=i*.5712;put(spine,g.shard,i%2?fluff:cream,[Math.sin(a)*.44,.93-.03*(i%2),Math.cos(a)*.4],[.17,.25,.15],[.95*Math.cos(a),0,-.95*Math.sin(a)],.05)}
  put(spine,gemGeo([[.32,.16],[.47,.5],[.56,.76],[.4,.98]],9),teal,[0,0,0],[1.03,.96,1.03],[0,0,0],.06);put(spine,g.kite,mint,[0,.52,.44],[.4,.36,.26],[-.12,0,0],.045);put(spine,g.shard,glow,[0,.58,.58],[.09,.12,.06],[0,0,0],.035);
  put(hips,gemGeo([[.36,.2],[.44,.04],[.58,-.17],[.5,-.2]].reverse(),9),teal,[0,0,0],[1,1,1],[0,0,0],.055);put(hips,g.drum,gold,[0,.16,0],[.42,.08,.42],[0,Math.PI/8,0],.04);
  for(let i=0;i<9;i++){const a=i*.698,q=vlPetal(a);put(hips,V.quill,i%2?mint:cream,[Math.sin(a)*.36,.12,Math.cos(a)*.36],[1.15,.5,1.4],q,.04)}
  /* wings: tall upper pair with an eye on each, round lower pair with a tail; the frame is what you see from any side */
  const wings=h.parts.lumiWings=hlGroup(spine,[0,.62,-.42]);
  for(const d of[-1,1]){const w=hlGroup(wings,[d*.14,0,0]);
    put(w,V.fore,teal,[0,0,-.02],[d*1.12,1.12,1],[0,0,0],.075);put(w,V.fore,mint,[d*.09,.06,.03],[d*.92,.9,1.6],[0,0,0],0);put(w,V.hind,teal,[0,0,-.06],[d*1.08,1.08,1],[0,0,0],.07);put(w,V.hind,cream,[d*.06,-.03,-.01],[d*.86,.86,1.6],[0,0,0],0);
    put(w,g.shard,gold,[d*.82,.8,.1],[.23,.23,.05],[0,0,d*.2],.03);put(w,g.shard,night,[d*.82,.8,.13],[.14,.14,.05],[0,0,d*.2],0);put(w,g.shard,glow,[d*.85,.85,.17],[.05,.05,.03],[0,0,0],0);put(w,g.shard,mint,[d*.6,-.42,.06],[.15,.17,.05],[0,0,0],0);put(w,g.shard,gold,[d*.42,-1.24,-.05],[.07,.13,.05],[0,0,0],.03)}
  for(const[i,a]of arms.entries()){const s=i?1:-1,e=elbows[i];hlArm(list,a,cream,cream);put(a,gemGeo([[.33,0],[.37,.08],[.3,.24],[0,.32]],8),mint,[s*.02,-.08,0],[.94,.92,.94],[0,0,-s*.22],.055);
    put(e,gemGeo([[.24,0],[.19,.12],[.13,.24]],8),teal,[0,-.33,0],[1,1,1],[0,0,0],.045);put(e,g.drum,fluff,[0,-.33,0],[.22,.08,.22],[0,0,0],.04)}
  for(const[i,l]of legs.entries()){const s=i?1:-1,j=l.userData.lower,lo=l.userData.lowerLen;put(j,gemGeo([[0,0],[.2,0],[.25,.06],[.22,.18],[.18,.24],[0,.25]],7),teal,[s*.01,-lo,.05],[1,1,1.3],[0,0,0],.05);put(j,g.drum,fluff,[0,-lo+.25,0],[.24,.09,.24],[0,0,0],.04)}
  /* staff: a crescent with the lantern hanging in it */
  const st=h.parts.lumiStaff=hlGroup(elbows[1],[0,HAND-.04,.02]);put(st,g.drum,teal,[0,.16,0],[.045,1.9,.045],[0,0,0],.045);put(st,g.shard,gold,[0,-.86,0],[.09,.2,.09],[0,0,0],.04);put(st,g.drum,gold,[0,.98,0],[.09,.12,.09],[0,0,0],.04);
  put(st,V.crescent,gold,[0,1.42,0],[1.15,1.15,1.15],[0,0,.99],.05);const lamp=h.parts.lumiLamp=hlGroup(st,[0,1.66,0]);put(lamp,g.shard,glow,[0,-.22,0],[.16,.21,.16],[0,0,0],.045);put(lamp,g.drum,gold,[0,-.03,0],[.09,.05,.09],[0,0,0],.03);
  lumiPose(h,{k:'idle'});return list
}
function lumiPose(h,s){
  const{arms:A,elbows:E,spine,neck,hips,legs,knees,air,lumiWings:W,lumiStaff:st,lumiLamp:lamp}=h.parts,t=s.t||0,k=s.k,c=s.clock||0,ult=k==='ult',mix=h2Mix,seg=(a,b)=>clamp((t-a)/(b-a)),arm=(i,x,z,e)=>{A[i].rotation.set(x,0,(i?1:-1)*z);E[i].rotation.set(e,0,0)};
  let wide=.2,beat=.13*Math.sin(c*(s.moving?15:5));const float=(s.moving?.2:.13)+.06*Math.sin(c*2.6);air.position.y=float;
  legs[0].rotation.set(s.moving&&k==='idle'?.5:.1,0,-.05);legs[1].rotation.set(s.moving&&k==='idle'?.75:.26,0,.05);knees[0].rotation.x=.3;knees[1].rotation.x=.5; /* she never walks: toes just off the ground */
  hips.position.y=h.hip0;hips.rotation.set(0,0,0);arm(0,-.3+.04*Math.sin(c*2.6),.42,-.6);arm(1,-.5,.6,-.6);
  if(k==='idle'){spine.rotation.set(s.moving?.3:.03,0,.03*Math.sin(c*1.7));neck.rotation.set(s.moving?-.24:.02,0,.07*Math.sin(c*1.3))}
  else if(k==='mote'){const n=s.n===2,w=easeOut(seg(0,.12)),d=ease(seg(.11,.2)),b=1-ease(seg(.3,.5));spine.rotation.set(mix(-.16*w,.24,d)*b,mix(.35*w,-.4,d)*b,0);neck.rotation.set(-.1*b,-spine.rotation.y*.7,0);arm(1,mix(-.6,mix(-1.5*w-.2,-1.62,d),b),mix(.36,mix(.7,-.08,d),b),mix(-.72,mix(-1.3,-.1,d),b));arm(0,-.4,.42+.5*b*d,-.5);wide=.2+(n?.75:.35)*b*d}
  else if(k==='lantern'){const w=easeOut(seg(0,.13)),d=ease(seg(.12,.22)),b=1-ease(seg(.3,.46));spine.rotation.set(mix(-.3*w,.36,d)*b,0,0);neck.rotation.x=-spine.rotation.x*.7;arm(1,mix(-.6,mix(-2.75*w,-1.2,d),b),mix(.36,.12,b),mix(-.72,mix(-.8,-.05,d),b));arm(0,mix(-.3,-1.0,b),.8*b+.3,-.4);wide=.3+.5*b*d}
  else if(k==='cocoon'){const w=easeOut(seg(0,.13)),d=ease(seg(.12,.2)),b=1-ease(seg(.32,.5));spine.rotation.set(mix(.2*w,-.12,d)*b,0,0);for(const i of[0,1])arm(i,mix(i?-.6:-.3,mix(-1.1*w,-1.6,d),b),mix(.38,mix(-.3*w,.05,d),b),mix(-.66,mix(-1.6,-.05,d),b));wide=.2+.7*b*d}
  else if(k==='flit'){const b=1-ease(seg(.34,.5)),o=easeOut(seg(.22,.3));spine.rotation.x=mix(.5,-.3,o)*b;neck.rotation.x=-.3*b;arm(0,mix(-.3,-.6,b),mix(.42,1.6*o+.2,b),-.3);arm(1,mix(-.6,-1.9*o-.4,b),mix(.36,.9,b),-.3);wide=.2+.8*b*o;air.position.y=float+.5*Math.sin(Math.PI*seg(.18,.5))}
  else if(ult){const w=easeOut(seg(0,.45)),o=easeOut(seg(1.02,1.2)),b=1-ease(seg(1.75,2.05));air.position.y=float+1.5*ease(seg(.1,1))*b;spine.rotation.set(mix(.42*w,-.32,o)*b,0,0);neck.rotation.x=mix(.34*w,-.42,o)*b;for(const i of[0,1])arm(i,mix(i?-.6:-.3,mix(-1.3*w,-2.4,o),b),mix(.38,mix(-.4*w,.75,o),b),mix(-.66,mix(-1.7,-.12,o),b));wide=mix(-.12*w,1.1,o)*b+.2*(1-b);beat*=.4;legs[0].rotation.x=.25;legs[1].rotation.x=.45}
  for(const[i,d]of[-1,1].entries()){W.children[i].rotation.set(0,d*(.52-.5*wide+beat),d*(.03+.12*wide))}
  for(const i of[0,1]){const a=h.parts['lumiAnt'+i];a.rotation.x=.35+.07*Math.sin(c*3+i)-(s.moving?.55:0)}
  st.rotation.set(-A[1].rotation.x-E[1].rotation.x-(k==='mote'||k==='lantern'?-.75*Math.sin(Math.PI*clamp(t/.4)):0)-spine.rotation.x+.1,0,-A[1].rotation.z-.3);lamp.rotation.z=.16*Math.sin(c*3.1)
}

/* ================= Lumi: moths, silk and the moon ================= */
function luMoth(big){const V=vlGeo(),M=vlM(),A=k2(),g=new THREE.Group(),s=big?.5:.36,W=[];kPart(g,A.shard,M.moon,[0,0,0],[0,0,0],[s*.2,s*.2,s*.62],.05);for(const d of[-1,1]){const w=new THREE.Group();g.add(w);W.push(w);const f=kPart(w,V.fore,M.mint,[0,0,0],[-Math.PI/2,0,0],[d*s,s,s],.05);f.rotation.z=0;kPart(w,V.hind,M.cream,[0,0,0],[-Math.PI/2,0,0],[d*s*.8,s*.8,s],.045)}
  g.userData.flap=t=>W.forEach((w,i)=>w.rotation.z=(i?1:-1)*(.35+.75*Math.sin(t*34)));return g}
const luDust=(x,y,z,n,v)=>{for(let i=0;i<n;i++){const a=rnd(0,6.28),s=rnd(.3,1)*v;iceShard(x,y+rnd(-.2,.3),z,i%3?['#d4ffee','#2fae90']:['#fffbd6','#e8bf58'],rnd(.4,1),Math.sin(a)*s,rnd(.5,3),Math.cos(a)*s,rnd(.35,.65))}};
/* her side: herself and whoever fights with her */
function lumiFriends(u,r,x=u.x,z=u.z){
  if(G.mode!=='royale')return[u];const from=u===P?BR.me:u;
  return[P,...BR.bots].filter(f=>{const b=f===P?BR.me:f;return brUp(b)&&(b===from||brMate(from,b)||from.isMe&&b.ally||b.isMe&&from.ally||from.ally&&b.ally)&&Math.hypot(f.x-x,f.z-z)<=r&&(f===u||brClear(x,z,f.x,f.z))})}
/* each phone heals only the heroes it owns */
function lumiHeal(f,k,quiet){
  if(!f.net){if(f===P){const n=Math.round(P.max*k*vyHealMult(P));if(n>0&&P.hp<P.max){P.hp=Math.min(P.max,P.hp+n);popNum(P.x,2.9,P.z,'+'+n,'heal');renderHp()}}else if(f.hp<f.max)brMend(f,k)}
  if(!quiet&&koVis(f))ringFx(f.x,f.z,0x88ffcd,.3,1.4,.34,.85)}
/* one moth: at a foe, on to the next, then home */
function lumiSend(u,x,z,e,dmg,hops,{big=false,heal=.014,basic=true,delay=0}={}){
  const g=luMoth(big),seen=new Set();let tgt=e,home=null,px=x,pz=z,y=1.4,t0=0,mul=1,drop=0,side=Math.random()<.5?1:-1;
  koLive(g,(t,dt)=>{t-=delay;if(t<0){g.visible=false;return false}if(!(u===P?P.alive:brUp(u))||t>4)return true;
    if(tgt&&!vlUp(tgt))tgt=null;if(!tgt&&!home){home=lumiFriends(u,LU.home,px,pz).sort((a,b)=>a.hp/a.max-b.hp/b.max)[0]||u;t0=t}
    const to=tgt||home,d=Math.hypot(to.x-px,to.z-pz),v=LU.moth*(home?.9:1)*(1+.5*clamp(t-t0)),a=Math.atan2(to.x-px,to.z-pz)+side*.75*clamp((d-1)/6)*Math.cos((t-t0)*7);px+=Math.sin(a)*Math.min(d,v*dt);pz+=Math.cos(a)*Math.min(d,v*dt);y+=((home?1.3:1.25)-y)*.1;
    g.visible=u===P||!u.g||u.g.visible||brNear(px,pz);g.position.set(px,y+.12*Math.sin(t*11),pz);g.rotation.y=a;g.userData.flap(t);if(t-drop>.05){drop=t;trail(px,y,pz,'gem',.3,big?1.5:1)}
    if(d>.55)return false;
    if(home){lumiHeal(home,heal);if(koVis(home)){luDust(px,1.3,pz,4,1.6);sfx('luHome')}return true}
    const ok=koPrey(u,tgt.x,tgt.z,.7).includes(tgt);seen.add(tgt);
    if(ok){koHit(u,tgt,dmg*mul,{basic,kb:mul===1?1:0});if(koVis(u)){luDust(px,1.3,pz,big?7:4,3);ringFx(px,pz,0x88ffcd,.2,big?1.6:1,.22,.9);sfx('luBite')}}
    mul=LUMI_KIT.dmg.hop;tgt=hops-->0?koPrey(u,px,pz,LU.hop).filter(o=>!seen.has(o)&&!o.isBox).sort((a,b)=>Math.hypot(a.x-px,a.z-pz)-Math.hypot(b.x-px,b.z-pz))[0]||null:null;side*=-1;t0=t;return false})}
/* wrapped: a shell of silk over them, bands turning tight */
const lumiWrapped=(u,e)=>!!e.luWrap&&e.luWrap.by===u&&e.luWrap.until>G.time;
function lumiWrap(u,e,dmg=LUMI_KIT.dmg.silk){
  koHit(u,e,dmg,{kb:0,stun:e.isBox||e.isGuardian?0:LU.wrap});if(e.isBox||e.isRock||!vlUp(e))return;const w=e.luWrap={by:u,until:G.time+LU.wrap+.1};if(!(koVis(u)||e.isMe||brNear(e.x,e.z)))return;sfx('luWrap');
  const M=vlM(),A=k2(),g=new THREE.Group(),s=(e.T?.size||1.25)/1.25,shell=kPart(g,gemGeo([[0,0],[.5,.12],[.86,.75],[.84,1.6],[.5,2.3],[0,2.6]],8),A.mkFlat(0xdffff4,.5),[0,0,0]),bands=[0,1,2,3].map(i=>kPart(g,gemGeo([[.94,-.09],[1,0],[.94,.09]],9),M.silk,[0,.42+i*.52,0],[.24*(i%2?1:-1),i,.2],[.92-.1*Math.abs(i-1.3),1,.92-.1*Math.abs(i-1.3)],.05));
  koLive(g,t=>{const left=w.until-G.time;if(e.luWrap!==w||left<=0||!vlUp(e)){luDust(e.x,1.3,e.z,8,3.5);return true}g.visible=e.isMe||!e.g||e.g.visible;const k=easeOut(clamp(t/.14)),wob=left<.35?Math.sin(t*60)*.05:0;g.position.set(e.x+wob,0,e.z);g.scale.set((1.5-.5*k)*s,s*k,(1.5-.5*k)*s);shell.material.opacity=.5*k;bands.forEach((b,i)=>b.rotation.y=i+(1-k)*8*(i%2?1:-1)+t*.5);return false})}
/* the lantern she leaves hanging */
function lumiHang(u,to,from,follow,sk){
  const S=vlS(u),V=vlGeo(),M=vlM(),A=k2(),g=new THREE.Group(),b=new THREE.Group(),own=u===P||u.ally,L=S.lamp={u,x:to.x,z:to.z,t:0,up:false,dead:false,follow:follow!=null?!!follow:skv(u,'lumi'),sk:sk||'lantern'};g.add(b);
  kPart(b,gemGeo([[.18,-.5],[.42,-.24],[.46,.12],[.24,.46]],8),M.mint,[0,0,0],[0,0,0],[1,1,1],.08);kPart(b,A.shard,A.mk(0xfff3b0,.75),[0,0,0],[0,0,0],[.62,.72,.62]);for(const y of[-.52,.48])kPart(b,h2Geo().drum,M.gold,[0,y,0],[0,0,0],[.26,.1,.26],.05);kPart(b,V.crescent,M.gold,[0,.86,0],[0,0,.99],[.9,.9,.9],.05);for(const i of[-1,0,1])kPart(b,A.shard,i?M.mint:M.gold,[i*.13,-.82-.1*(i?0:1),0],[0,0,0],[.05,.2,.05],.03);
  const disc=kFloor(g,A.disc,A.mkFlat(own?0x2fd0a4:0xc83a55,.16),.05,LU.auraR),rim=kFloor(g,A.ring,A.mk(own?0xa6ffdb:0xff5a70,.8),.07,LU.auraR),hx=kFloor(g,A.hex,A.mk(0xfff0a8,.5),.065,LU.auraR*.6),moths=[0,1,2].map(()=>{const m=luMoth(false);m.scale.setScalar(.62);g.add(m);return m});let tick=.5,shoot=.7,gone=0;
  koLive(g,(t,dt)=>{const f=clamp(t/.34);L.t=t;if(L.follow&&!gone){L.x=u.x;L.z=u.z}if(!gone&&(L.dead||S.lamp!==L||t>LU.hang||!(u===P?P.alive:brUp(u)))){gone=t;const spent=!L.dead;L.dead=true;if(S.lamp===L)S.lamp=null;if(spent&&u===P&&P.alive)kitCD(L.sk||'lantern',ACD.lantern()*CDM());if(L.burst)return true}
    const o=gone?1-clamp((t-gone)/.25):1;if(gone&&o<=0)return true;const x=h2Mix(from.x,L.x,f),z=h2Mix(from.z,L.z,f);g.position.set(x,0,z);b.position.y=f<1?1.4+4*1.5*f*(1-f)+.5*f:1.9+.1*Math.sin(t*2.4);if(L.follow)b.position.set(Math.sin(t*1.3)*1.35*f,b.position.y+.5*f,Math.cos(t*1.3)*1.35*f);b.rotation.set(0,t*.8,.1*Math.sin(t*2));b.scale.setScalar((L.pulse=Math.max(0,(L.pulse||0)-dt*4))*.35+o);
    const k=f<1?0:easeOut(clamp((t-.34)/.2))*o,end=LU.hang-t<1.2?.55+.45*Math.sin(t*20):1;disc.scale.setScalar(LU.auraR*k+.001);rim.scale.setScalar(LU.auraR*k+.001);hx.scale.setScalar(LU.auraR*(.55+.05*Math.sin(t*3))*k+.001);hx.rotation.z=t*.5;rim.material.opacity=.8*end*o;disc.material.opacity=.16*o;
    moths.forEach((m,i)=>{m.visible=f>=1;const a=t*(1.8+.3*i)+i*2.1,r=1+.35*Math.sin(t*1.3+i*2);m.position.set(Math.sin(a)*r,1.7+.5*Math.sin(t*2+i*1.7),Math.cos(a)*r);m.rotation.y=a+Math.PI/2;m.userData.flap(t+i);m.scale.setScalar(.62*o)});
    if(gone||f<1)return false;if(!L.up){L.up=true;if(koVis(u)||brNear(L.x,L.z)){sfx('luHang');ringFx(L.x,L.z,0xfff0a8,.3,LU.auraR,.35,.9);luDust(L.x,1.6,L.z,7,3)}}
    if((tick-=dt)<=0){tick=.8;for(const f of lumiFriends(u,LU.auraR,L.x,L.z))lumiHeal(f,L.follow?.014:.024,false)}
    if((shoot-=dt)<=0){shoot=.75;const e=koPrey(u,L.x,L.z,LU.hop).filter(e=>!e.isBox).sort((a,b)=>Math.hypot(a.x-L.x,a.z-L.z)-Math.hypot(b.x-L.x,b.z-L.z))[0];if(e){L.pulse=1;lumiSend(u,L.x,L.z,e,LUMI_KIT.dmg.lamp,0,{basic:false,heal:.008})}}
    return false})}
/* the moon that stays over her */
function lumiMoon(u){
  const S=vlS(u),V=vlGeo(),M=vlM(),A=k2(),g=new THREE.Group(),m=new THREE.Group(),R=LU.moonR,own=u===P||u.ally;S.moon=G.time+LU.moon;S.moonGen=(S.moonGen||0)+1;const gen=S.moonGen;g.add(m);
  kPart(m,V.crescent,M.moon,[0,0,0],[0,0,.99],[2.6,2.6,2.6],.09);kPart(m,A.disc,A.mk(0xfff3c0,.13),[0,0,-.1],[0,0,0],[1.2,1.2,1]);
  const d=kFloor(g,A.disc,A.mkFlat(own?0x2fb89a:0xb03a5a,.14),.05,R),r=kFloor(g,A.ring,A.mk(own?0xe8ffd8:0xff5a70,.85),.07,R),c=kFloor(g,V.crescent,A.mk(0xfff0a8,.4),.06,5.4),stars=[...Array(8)].map((_,i)=>kPart(g,A.shard,i%2?M.moon:M.mint,[0,0,0],[0,0,0],[.12,.2,.12],.04));let beam=.35,heal=.5;
  koLive(g,(t,dt)=>{const left=S.moon-G.time,up=u===P?P.alive:brUp(u);if(S.moonGen!==gen||left<=0||!up)return true;const k=easeOut(clamp(t/.35))*clamp(left/.35);g.visible=u===P||!u.g||u.g.visible;g.position.set(u.x,0,u.z);
    m.position.set(0,4.9+.12*Math.sin(t*2),0);m.quaternion.copy(camera.quaternion);m.scale.setScalar(.72*k+.001);d.scale.setScalar(R*k+.001);r.scale.setScalar(R*k+.001);r.material.opacity=left<1.4?.5+.35*Math.sin(t*18):.8;c.scale.setScalar(5.4*k+.001);c.rotation.z=t*.35;
    stars.forEach((s,i)=>{const a=i*.785-t*.7;s.position.set(Math.sin(a)*R*k,.6+.3*Math.sin(t*3+i),Math.cos(a)*R*k);s.rotation.y=t*2});
    if((beam-=dt)<=0){beam=.5;const l=koPrey(u,u.x,u.z,R).filter(e=>!e.isBox),e=l.sort((a,b)=>(b.isMe||b.isBot?1:0)-(a.isMe||a.isBot?1:0)||(a.luBeam||0)-(b.luBeam||0))[0];if(e){e.luBeam=G.time;koHit(u,e,LUMI_KIT.dmg.beam,{ult:true,kb:0});if(koVis(u)){luRay(e.x,e.z,.34,.7);sfx('luBeam')}}}
    if((heal-=dt)<=0){heal=1;for(const f of lumiFriends(u,R))lumiHeal(f,.022)}return false})}
function luRay(x,z,life,w){const A=k2(),g=new THREE.Group(),b=kPart(g,A.beam,A.mk(0xffe9a0,.42),[0,2.6,0],[0,0,0],[w*.26,5.2,w*.26]),o=kPart(g,A.beam,A.mk(0x5fe8b4,.2),[0,2.6,0],[0,0,0],[w*.7,5.2,w*.7]);g.position.set(x,0,z);kfx(g,life,t=>{const q=t/life,k=1-q*q;b.scale.x=b.scale.z=w*.26*k+.001;o.scale.x=o.scale.z=w*.7*(1+.5*q)*k+.001;b.material.opacity=.42*k;o.material.opacity=.2*k});ringFx(x,z,0xfff0a8,.3,w*2.4,life*.9,.95);luDust(x,.6,z,4,3)}

/* ================= Lumi: the rules ================= */
/* pressing E again: go to the lantern and burst it */
function lumiAgain(u,k){if(varBase(k)!=='lantern')return null;const L=vlS(u).lamp;if(!L||L.dead||(u===P&&L.sk&&L.sk!==k&&P.slots.includes(L.sk)))return null;return L.up?'flit':'wait'}
/* silk looks for the lantern first when somebody is standing around it */
function lumiSilkAim(u){const L=vlS(u).lamp;if(!L||L.dead||!L.up)return null;const d=Math.hypot(L.x-u.x,L.z-u.z);return d>1&&d<LU.silk&&brSafeClear(u,L)&&koPrey(u,L.x,L.z,LU.burstR-.3).some(e=>!e.isBox)?Math.atan2(L.x-u.x,L.z-u.z):null}
const brSafeClear=(u,o)=>G.mode!=='royale'||brClear(u.x,u.z,o.x,o.z);
function lumiPick(){return null}
function lumiStart(u,a){
  const k=a.k,me=u===P,S=vlS(u),vis=koVis(u);
  if(k==='cocoon'){const w=lumiSilkAim(u);if(w!=null){a.face=u.face=w;a.lock=true}if(!me)brTeleLane(u.x,u.z,a.face,kiLane(u,a.face,LU.silk),a.at+.12,.4);return}
  if(k==='flit'){const L=S.lamp;a.lamp=L;if(!L){a.done=true;return}a.from={x:u.x,z:u.z};a.fly=Math.hypot(L.x-u.x,L.z-u.z)<14;if(me){S.dash=a;kitCD(L.sk||'lantern',ACD.lantern()*CDM())}else brTele(L.x,L.z,0,Math.PI,LU.burstR,a.at,0x88ffcd);
    if(vis){sfx('luFlit');luDust(u.x,1.2,u.z,10,4);if(a.fly){const s=Math.atan2(L.x-u.x,L.z-u.z);for(let i=0;i<5;i++){const g=luMoth(i===2),off=(i-2)*.45;kfx(g,.24,t=>{const q=ease(t/.24),w=Math.sin(Math.PI*q)*off*1.8;g.position.set(h2Mix(a.from.x,L.x,q)+Math.cos(s)*w,1.3+.7*Math.sin(Math.PI*q)+.12*i,h2Mix(a.from.z,L.z,q)-Math.sin(s)*w);g.rotation.y=s;g.userData.flap(t+i)})}}}return}
  if(k!=='ult')return;
  if(G.mode!=='royale')u.inv=Math.max(u.inv||0,a.at+.2);if(!me)brTele(u.x,u.z,0,Math.PI,LU.blastR,a.at,0x88ffcd);if(!vis)return;sfx('luMoon');
  /* the moon comes up behind her, moths spiral in */
  const V=vlGeo(),M=vlM(),A=k2(),g=new THREE.Group(),mo=new THREE.Group(),f=kFloor(g,A.ring,A.mk(0xe8ffd8,.8),.07,LU.blastR),l=[...Array(9)].map((_,i)=>{const m=luMoth(i%3===0);g.add(m);return m});g.position.set(u.x,0,u.z);g.add(mo);kPart(mo,V.crescent,M.moon,[0,0,0],[0,0,.99],[6,6,6],.14);kPart(mo,A.disc,A.mk(0xfff3c0,.16),[0,0,-.1],[0,0,0],[2.5,2.5,1]);
  kfx(g,a.at+.5,t=>{const q=ease(clamp(t/a.at)),o=ease(clamp((t-a.at)/.45));mo.position.set(-Math.sin(a.face)*1.6*(1-o),-2.4+5.6*q+1.7*o,-Math.cos(a.face)*1.6*(1-o));mo.quaternion.copy(camera.quaternion);mo.scale.setScalar(h2Mix(1,.32,o));f.scale.setScalar(LU.blastR*(1.4-.4*q));f.material.opacity=.8*(1-o);
    l.forEach((m,i)=>{const w=i*.698+t*3.2,r=(4.6-3.3*q)*(1+2.4*o);m.position.set(Math.sin(w)*r,.6+2.2*((i*.37+t*.5)%1)+o*2,Math.cos(w)*r);m.rotation.y=w+Math.PI/2;m.userData.flap(t+i);m.scale.setScalar(1-o+.001)})})
}
function lumiAdvance(u,a,dt=0){
  const me=u===P,S=vlS(u),vis=koVis(u),D=LUMI_KIT.dmg,k=a.k,t=a.t,f=a.f,live=f&&(f.isRock?f.state!=='dead':me?rkLive(f):f.isMe||f.isBot||f.hp!=null?brUp(f):false);
  if(k==='mote'){
    if(t<a.at&&live)a.face=kiAngle(u,f);u.face=a.face;if(a.fired||t<a.at)return;a.fired=true;if(!live||Math.hypot(f.x-u.x,f.z-u.z)>LUMI_KIT.range+1.2)return;S.swings++;const x=u.x+Math.sin(a.face)*.9,z=u.z+Math.cos(a.face)*.9;
    if(vis){sfx('luMoth');ringFx(x,z,0x88ffcd,.1,.8,.18,.8)}
    if(f.isRock){if(me&&rocks.includes(f)){hitRock(f,D.mote*2);if(vis)kStreak((x+f.x)/2,(z+f.z)/2,a.face,Math.hypot(f.x-x,f.z-z),.3,.2,1.2,0x88ffcd)}return}
    if(!koPrey(u,u.x,u.z,LUMI_KIT.range+1).includes(f))return;const third=a.n===2;lumiSend(u,x,z,f,D.mote,third?3:1,{big:third,heal:third?.034:.012});return}
  if(k==='lantern'){
    if(t<a.at&&live)a.face=kiAngle(u,f);u.face=a.face;if(a.fired||t<a.at)return;a.fired=true;const vr=me?(a.vr!=null?a.vr:skv(u,'lumi')):skv(u,'lumi'),d=vr?.1:live&&!f.isRock?Math.min(LU.cast,Math.hypot(f.x-u.x,f.z-u.z)):4.6,to=me?kitWallEnd(u.x,u.z,a.face,d,32):brPath2(u,a.face,d,32);if(S.lamp)S.lamp.dead=true;lumiHang(u,to,{x:u.x+Math.sin(a.face)*.7,z:u.z+Math.cos(a.face)*.7},vr,a.sk);if(vis)sfx('luSilk');return}
  if(k==='flit'){
    const L=a.lamp;if(!L)return;if(a.fly&&!u.net){const q=ease(clamp(t/a.at));if(t<a.at){u.x=h2Mix(a.from.x,L.x,q);u.z=h2Mix(a.from.z,L.z,q);if(me)P.inv=Math.max(P.inv,.08);else u.inv=Math.max(u.inv||0,.08)}else if(!a.fired&&G.mode==='royale')royaleCollide(u,.55)}
    if(a.fired||t<a.at)return;a.fired=true;L.burst=L.dead=true;if(S.lamp===L)S.lamp=null;if(me&&S.dash===a)S.dash=null;const near=vis||brNear(L.x,L.z);let pop=0;
    for(const e of koPrey(u,L.x,L.z,LU.burstR)){const w=lumiWrapped(u,e);if(w){e.luWrap=null;pop++;if(near){luRay(e.x,e.z,.45,1.1);luDust(e.x,1.4,e.z,12,6)}}koHit(u,e,D.burst*(w?LU.cocoon:1),{kb:w?2:8,stun:w?.5:.25})}
    for(const fr of lumiFriends(u,LU.burstR+.6,L.x,L.z))lumiHeal(fr,.07);
    if(near){ringFx(L.x,L.z,0xffffff,.4,LU.burstR,.28,1);ringFx(L.x,L.z,0x88ffcd,.4,LU.burstR*1.35,.44,.95);luDust(L.x,1.6,L.z,22,9);sfx('luBurst');shake=Math.max(shake,me?.32+.14*Math.min(2,pop):.16);if(me){hs(pop?.08:.05);if(pop)popNum(L.x,3.6,L.z,'silk burst!','say','#d4ffee')}
      const A=k2(),M=vlM(),g=new THREE.Group();g.position.set(L.x,0,L.z);for(let i=0;i<9;i++){const w=i*.698;kPart(g,A.spire,i%2?M.mint:M.moon,[Math.sin(w)*LU.burstR*.66,0,Math.cos(w)*LU.burstR*.66],[.55*Math.cos(w),0,-.55*Math.sin(w)],[.34,1.3,.34],.055)}kfx(g,.5,t=>{const q=t/.5,w=.4+.7*easeOut(q);g.scale.set(w,Math.max(.001,Math.sin(Math.PI*Math.min(1,q*1.05))),w)})}return}
  if(k==='cocoon'){
    if(t<a.at&&live&&!a.lock)a.face=kiAngle(u,f);u.face=a.face;if(a.fired||t<a.at)return;a.fired=true;const far=kiLane(u,a.face,LU.silk),s=Math.sin(a.face),c=Math.cos(a.face),x=u.x,z=u.z,M=vlM(),A=k2(),g=new THREE.Group(),b=new THREE.Group(),line=kPart(g,h2Geo().box,A.mk(0xe8fff6,.7),[0,0,0],[0,0,0],[.09,.09,1]);g.add(b);if(vis)sfx('luSilk');
    kPart(b,A.shard,M.silk,[0,0,0],[0,0,0],[.26,.26,.55],.07);for(let i=0;i<3;i++)kPart(b,gemGeo([[.3,-.05],[.36,0],[.3,.05]],7),M.silk,[0,0,-.12*i],[Math.PI/2,i,0],[1-.2*i,1,1-.2*i],.04);g.rotation.y=a.face;
    let d=.6,end=0;koLive(g,(q,dt)=>{if(end)return true;d+=LU.silkV*dt;const px=x+s*Math.min(d,far),pz=z+c*Math.min(d,far),L=S.lamp;g.visible=u===P||!u.g||u.g.visible||brNear(px,pz);g.position.set(px,1.3,pz);b.rotation.z=q*22;const l=Math.min(d,far);line.position.z=-l/2;line.scale.z=l;
      if(L&&!L.dead&&L.up&&!L.follow&&Math.hypot(L.x-px,L.z-pz)<1.2){end=1;L.pulse=2;ringFx(L.x,L.z,0xffffff,.4,LU.burstR,.3,1);luDust(L.x,1.5,L.z,14,7);if(koVis(u)){sfx('luWrap');if(me)shake=Math.max(shake,.24)}
        for(const e of koPrey(u,L.x,L.z,LU.burstR)){if(koVis(u))kStreak((L.x+e.x)/2,(L.z+e.z)/2,Math.atan2(e.x-L.x,e.z-L.z),Math.hypot(e.x-L.x,e.z-L.z),.35,.3,1.3,0xe8fff6);lumiWrap(u,e)}return true}
      const e=koPrey(u,px,pz,.75).sort((p,q)=>(q.isBot||q.isMe?1:0)-(p.isBot||p.isMe?1:0))[0];if(e){end=1;lumiWrap(u,e);if(koVis(u)&&me)hs(.05);return true}
      if(d>=far){end=1;luDust(px,1.2,pz,5,2.5);return true}return false});return}
  /* moonrise */
  u.face=a.face;if(a.fired||t<a.at)return;a.fired=true;for(const fr of lumiFriends(u,LU.moonR+1.5)){if(!fr.net){fr.guard=Math.max(fr.guard||0,27);if(fr===P)renderHp()}if(koVis(fr))solPulse(fr.x,fr.z,0xffe398)}
  for(const e of koPrey(u,u.x,u.z,LU.blastR)){koHit(u,e,D.ult,{ult:true,kb:5,stun:.4});if(vis)luRay(e.x,e.z,.5,1.2)}lumiMoon(u);if(!u.net){if(me){for(const sk of P.slots)if(!S.lamp||S.lamp.sk!==sk)P.acd[sk]=0}else u.cdE=u.cdR=0}
  if(vis){ringFx(u.x,u.z,0xffffff,.5,LU.blastR,.34,1);ringFx(u.x,u.z,0x88ffcd,.5,LU.blastR*1.4,.55,.95);luDust(u.x,1.8,u.z,26,10);sfx('luBurst');shake=Math.max(shake,me?.45:.2);if(me){kitFlash('#eafff4',.32,300);hs(.07);popNum(u.x,4.4,u.z,'moonrise!','say','#fff0a8')}}
}
/* low in front of her with the moon coming up behind, then back to see all of it */
function lumiShot(c){
  if(c.t<c.at-.05)return{x:P.x,z:P.z,a:c.side??=c.face-YAW+kSmall(c.face),d:10-1.6*c.t,h:1.2,y:2.1+.9*ease(clamp(c.t/c.at)),fov:36,k:13};
  const q=ease(clamp((c.t-c.at)/.75));return{x:P.x,z:P.z,a:(c.side||0)*(1-q),d:13+5*q,h:3+8*q,y:2.2-1.2*q,fov:38,k:11}
}
/* nearly head on, a little to the side that is open */
const kSmall=face=>{const a=kiClear(face,P.x,P.z,[.35,-.35,.7,-.7,1.1,-1.1],9);return a-Math.atan2(Math.sin(face-YAW),Math.cos(face-YAW))};
