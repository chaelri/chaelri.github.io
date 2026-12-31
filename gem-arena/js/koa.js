'use strict';
/* ================= Koa: Riptide (fighter), a shark in the ground =================
   Basic   : Undertow: hook, hook, then a two-fisted breaker that rolls forward and soaks whoever it washes over.
   Passive : Blood in the water: every punch on a soaked foe hits harder and heals him.
   E       : Shark Dive: under the ground, only the fin shows and nothing can touch him. Steer it. He comes up under the first hero he reaches, or press E again: no damage, it bumps everybody away and leaves them stunned.
   Dash    : he throws himself flat and cuts through the water, fins back (koDash).
   R       : Riptide: rides a wave and takes everyone in front of it along. If the ride ends on a wall, it breaks on top of them.
   F (Ult) : Megalodon: the ground turns to water, something circles under it, and then it jumps.
   One set of rules for you, the rivals and the other phone: u is P (you) or a rival. Only the owner of a hit deals damage; js/koa-iris.js runs the clock. */
const KO={sink:.15,swim:2.3,speed:13.4,turn:8,breachR:2.7,bump:13,stun:.75,ride:8.2,soak:4.5,wet:1.35,bite:.022,wave:4.9,ultR:3.85,ultReach:8.6,
  under:.5,lock:.52,leap:1.35,fall:2.32};
const KOA_KIT={basic:'jab',range:2.7,cycle:3,cd:.55,slots:['dive','surf'],aim:{dive:11,surf:7.5},reach:KO.ultReach+.6,vig:'4,44,58',
  dmg:{jab:9,third:15,surf:18,wipe:17,ult:40,fall:11},color:0x7fe3ee};
const KOA_TIME={jab:[.37,.14],dive:[2.7,9],breach:[.56,.07],surf:[1,.16],ultkoa:[2.75,1.52]};
const KOA_UPS=[
  ['koa','dive','shark dive','swim underground, untouchable; come up under a foe to bump them away, stunned for a moment. no damage. press again to surface early',10,'M2 17.5C5 15.6 7.2 19.4 10.2 17.5 13.2 15.6 15.4 19.4 18.4 17.5 19.8 16.6 21 16.8 22 17.4M5.6 13.6C7.6 7.8 11.4 4.2 17 3 15 6.6 15.2 10.4 17.4 13.6Z'],
  ['koa','surf','riptide','ride a wave and drag foes along; slam them into a wall to stun for 0.8s',9,'M2 20H22M2.6 16.4C3.6 8.4 8.4 3.6 14.6 3.8 19.4 4 21.8 7.4 21.2 11 20.2 8.8 17.6 8 15.6 9.4 13.2 11.2 13.8 14.8 17 16.4Z']];
const KOA_ULT={name:'Megalodon',title:'megalodon: something huge circles under your target, then jumps. every third punch soaks, and punching soaked foes heals you',
  i:'<path d="M2 6.4C6 2.6 18 2.6 22 6.4L19.6 11.4 17.4 7.6 14.8 11.8 12 7.8 9.2 11.8 6.6 7.6 4.4 11.4Z"/><path d="M3.6 16.2 6.2 13.8 8.6 17 12 13.6 15.4 17 17.8 13.8 20.4 16.2C17.6 21.6 6.4 21.6 3.6 16.2Z"/>'};

/* ---- cut-stone shapes: a swept fin, and a wave that curls over ---- */
const koTris=t=>{const p=[],f=[];t.forEach((q,i)=>{for(const v of q){p.push(...v);f.push(i)}});const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));g.setAttribute('fid',new THREE.Float32BufferAttribute(f,1));return g};
let KO_G=null;
function koGeo(){
  if(KO_G)return KO_G;
  /* fin: foot from z .5 to -.42, tip swept back over the heel, a notch under the tip */
  const F=[0,0,.5],B=[0,0,-.42],T=[0,1,-.62],N=[0,.42,-.3],R=[.13,.1,.02],L=[-.13,.1,.02];
  const fin=koTris([[F,T,R],[T,N,R],[N,B,R],[B,F,R],[F,L,T],[T,L,N],[N,L,B],[B,L,F]]);
  /* wave: a profile (forward, up) swept across x, lower toward the shoulders */
  const pr=[[-1.25,0],[-.72,.42],[-.26,.86],[.16,1.04],[.52,.94],[.68,.66],[.4,.72],[.16,.5],[.1,.22],[.3,0]],C=6,at=(i,j)=>{const x=-1+2*(i+(j%2)*.5*(i>0&&i<C?1:0))/C,h=1-.5*x*x;return[x,pr[j][1]*h,pr[j][0]*h-.34*x*x]},t=[];
  for(let i=0;i<C;i++)for(let j=0;j<pr.length-1;j++){const a=at(i,j),b=at(i+1,j),c=at(i,j+1),d=at(i+1,j+1);t.push([a,c,b],[b,c,d])}
  /* flat shark seen from above, for the shadow under the water */
  const s=new THREE.Shape();[[0,1.5],[.26,1.05],[.34,.5],[.86,.02],[.34,.06],[.24,-.62],[.1,-1.15],[.46,-1.62],[0,-1.36],[-.46,-1.62],[-.1,-1.15],[-.24,-.62],[-.34,.06],[-.86,.02],[-.34,.5],[-.26,1.05]].forEach(([x,y],i)=>i?s.lineTo(x,y):s.moveTo(x,y));
  const flat=new THREE.ShapeGeometry(s);flat.rotateX(-Math.PI/2);flat.rotateY(Math.PI);
  return KO_G={fin,curl:koTris(t),flat,tooth:gemGeo([[.5,0],[.34,.5],[0,1]],4),snout:gemGeo([[0,-.1],[.56,0],[.54,.3],[.4,.62],[.2,.84],[0,.9]],8),tail:gemGeo([[0,0],[.34,.06],[.3,.34],[.17,.74],[.07,1]],7)}}
const koUp=new THREE.Vector3(),koFw=new THREE.Vector3(),koRt=new THREE.Vector3(),koMx=new THREE.Matrix4();
/* point a piece: its y goes along up, its z leans toward fw */
const koAim=(m,up,fw)=>{koUp.set(...up).normalize();koRt.crossVectors(koUp,koFw.set(...fw)).normalize();koFw.crossVectors(koRt,koUp);m.quaternion.setFromRotationMatrix(koMx.makeBasis(koRt,koUp,koFw));return m};

/* ---- the hero: a shark for a hood, jaws for gloves ---- */
function dressKoa(h){
  const list=[],g=h2Geo(),G2=koGeo(),{neck,spine,hips,arms,legs,elbows}=h.parts;if(h.hip0==null)h.hip0=hips.position.y;
  const hide=hlM('#5fa9c6','#103a5a',.95),deep=hlM('#2f6f94','#0a2138',.8),belly=hlM('#f4fbf6','#7fb2c2',.4),tooth=hlM('#ffffff','#b9cdd0',.7),gum=hlM('#ff8f86','#8e2440',.6),dark=hlM('#1d2c3d','#050a12',.4),glow=hlM('#e6ffff','#63f0f2',.5),wrap=hlM('#ff9d8d','#a8324a',.5);
  const put=(p,ge,m,a,r=[0,0,0],s=[1,1,1],ink=.065)=>hlPut(list,p,ge,m,a,r,s,ink),fin=(p,m,a,up,fw,s,ink=.07)=>koAim(put(p,G2.fin,m,a,[0,0,0],s,ink),up,fw);
  /* hood: the skull, a snout out over the face, a white jaw under it, the hero's own dark face in between */
  put(neck,gemGeo([[0,-.08],[.48,-.05],[.63,.22],[.66,.54],[.52,.88],[0,1.02]],10),hide);
  put(neck,G2.snout,hide,[0,.78,.16],[Math.PI/2+.16,0,0],[1.18,1.28,.6],.075);
  for(const s of[-1,1])put(neck,g.shard,dark,[s*.13,.87,1.18],[0,0,s*.5],[.05,.03,.04],0);
  put(neck,g.box,gum,[0,.575,.66],[.16,0,0],[.9,.06,.6],0);
  put(neck,g.box,dark,[0,.36,.5],[0,0,0],[.9,.4,.22],0);
  put(neck,gemGeo([[.44,0],[.6,.05],[.6,.2],[.5,.24]],10),belly,[0,-.08,.05],[0,0,0],[1.04,1,1.04],.06);
  for(let i=0;i<7;i++){const a=(i-3)*.33,s=1-.07*Math.abs(i-3);put(neck,G2.tooth,tooth,[Math.sin(a)*.62,.56,.22+Math.cos(a)*.74],[Math.PI,a,0],[.17*s,.23*s,.14],.035)}
  for(let i=0;i<6;i++){const a=(i-2.5)*.33;put(neck,G2.tooth,tooth,[Math.sin(a)*.6,.13,.09+Math.cos(a)*.57],[0,a,0],[.13,.14,.11],.03)}
  for(const s of[-1,1]){
    put(neck,g.shard,glow,[s*.2,.35,.63],[0,0,s*.3],[.15,.075,.05],0);
    put(neck,g.shard,dark,[s*.52,.88,.62],[0,s*.9,0],[.12,.12,.07],.04);put(neck,g.shard,tooth,[s*.53,.92,.69],[0,0,0],[.035,.035,.03],0);
    for(let i=0;i<3;i++)put(neck,g.box,dark,[s*(.625-.02*i),.4,-.02-i*.13],[0,-s*(.1+i*.22),s*.1],[.05,.26-.03*i,.045],0)}
  fin(neck,hide,[0,.9,-.02],[0,1,-.3],[0,.3,1],[2.1,1.02,1.3],.085);
  fin(neck,deep,[0,.62,-.52],[0,.55,-1],[0,1,.4],[1.2,.42,.5],.06);
  /* trunk: hide on the back, white belly, a coral sash */
  put(spine,gemGeo([[.46,.32],[.6,.78],[.46,1.02],[0,1.1]],9),hide,[0,0,0],[0,0,0],[1.08,.92,1.04]);
  put(spine,gemGeo([[0,0],[.34,.08],[.42,.42],[.3,.74],[0,.8]],8),belly,[0,.12,.27],[-.06,0,0],[1.06,1,.8],.055);
  for(const s of[-1,1])for(let i=0;i<3;i++)put(spine,g.box,deep,[s*(.36+.05*i),.62-.1*i,.5-.09*i],[0,s*.7,-s*.35],[.18,.035,.04],0);
  put(hips,g.drum,wrap,[0,.14,0],[0,0,0],[.53,.13,.53],.06);
  put(hips,g.shard,wrap,[.36,-.02,.42],[.15,.4,.18],[.11,.27,.06],.045);put(hips,g.shard,wrap,[.2,-.05,.5],[.1,.2,-.15],[.09,.23,.05],.045);
  for(const a of arms){const e=a.userData.lower,s=a.userData.s;
    hlArm(list,a,deep,dark);
    put(a,gemGeo([[.36,0],[.47,.1],[.4,.28],[.2,.42],[0,.46]],8),hide,[s*.03,-.06,0],[0,0,-s*.22],[.94,.9,.94],.08);
    fin(a,hide,[s*.16,.24,-.05],[s*.75,.85,-.35],[0,.2,1],[1.1,.44,.52],.06);
    fin(e,hide,[s*.13,-.1,-.12],[s*.55,.35,-1],[0,-1,-.2],[1.1,.44,.42],.055)}
  /* gloves: an open shark's mouth on each fist, so every punch is a bite */
  for(const[i,e]of elbows.entries()){const s=i?1:-1;
    put(e,g.drum,wrap,[0,HAND+.26,0],[0,0,0],[.3,.12,.3],.055);
    put(e,g.block,hide,[0,HAND-.04,-.03],[0,0,0],[1.04,.84,1.0],.08);
    put(e,g.block,belly,[0,HAND-.1,.12],[0,0,0],[.82,.56,.74],.05);
    put(e,g.drum,gum,[0,HAND-.36,0],[0,0,0],[.29,.1,.29],0);put(e,g.drum,dark,[0,HAND-.4,0],[0,0,0],[.21,.06,.21],0);
    for(let j=0;j<7;j++){const a=j*.898;put(e,G2.tooth,tooth,[Math.sin(a)*.27,HAND-.35,Math.cos(a)*.27],[Math.PI-.22*Math.cos(a),0,.22*Math.sin(a)],[.15,.25,.15],.035)}
    for(const q of[-1,1])put(e,g.shard,dark,[q*.36,HAND+.04,.16],[0,0,0],[.07,.08,.08],.03);
    fin(e,deep,[0,HAND+.02,.3],[0,.5,1],[0,-1,0],[1.1,.34,.4],.05)}
  for(const l of legs){const j=l.userData.lower,lo=l.userData.lowerLen,s=l===legs[1]?1:-1;
    put(j,gemGeo([[0,0],[.24,0],[.31,.07],[.28,.2],[.22,.3],[0,.3]],6),deep,[0,-lo,.06],[0,0,0],[1,1,1.35]);
    for(let i=-1;i<=1;i++)put(j,G2.tooth,belly,[i*.12,-lo+.05,.42],[Math.PI/2,0,0],[.08,.1,.08],0);
    fin(j,hide,[s*.1,-lo+.24,-.18],[s*.3,.6,-1],[0,-1,-.2],[1,.3,.32],.05)}
  /* tail: it swings on its own joint (kiPose) */
  const tail=h.parts.koTail=hlGroup(hips,[0,.1,-.34]);
  koAim(put(tail,G2.tail,hide,[0,0,0],[0,0,0],[1,.92,1],.075),[0,-.22,-1],[0,1,-.2]);
  fin(tail,hide,[0,-.12,-.78],[0,1,-.55],[0,.3,1],[1.1,.66,.56],.065);fin(tail,deep,[0,-.2,-.76],[0,-1,-.6],[0,-.3,1],[1.1,.4,.46],.06);
  koPose(h,{k:'idle',t:0});return list}

/* ---- how he stands and moves. s = {k,t,n,moving,clock}, plus ride (0..1) on the wave ---- */
const koPulse=(t,at,up,down)=>easeOut(clamp((t-at+up)/up))*(1-ease(clamp((t-at)/down)));
function koPose(h,s){
  const{arms:A,elbows:E,spine,neck,hips,air,knees,legs,koTail:tail}=h.parts,t=s.t||0,k=s.k,c=s.clock||0,idle=k==='idle';
  air.position.y=0;tail.rotation.set(.05*Math.sin(c*3),(s.moving?.5:.26)*Math.sin(c*(s.moving?11:3.2)),0);
  const guard=(i,r=0)=>{const q=i?1:-1;A[i].rotation.set(-.62+r,0,q*.34);E[i].rotation.set(-1.42,0,0)};guard(0);guard(1);
  const low=v=>{hips.position.y=h.hip0-.17*v;legs[0].rotation.set(-.5*v,0,-.16*v);legs[1].rotation.set(.3*v,0,.16*v);knees[0].rotation.x=.72*v;knees[1].rotation.x=.46*v};
  if(idle){
    if(s.moving){spine.rotation.x=.3;neck.rotation.x=-.24;return}
    low(1);const b=Math.sin(c*4.2);hips.position.y+=.03*b;spine.rotation.set(.16,.22,0);neck.rotation.set(-.12,-.2,0);A[0].rotation.x+=.05*b;A[1].rotation.x-=.05*b;return}
  if(k==='jab'&&s.n===2){ /* both fists back, then everything forward */
    const w=easeOut(clamp(t/.11)),d=ease(clamp((t-.1)/.07)),r=ease(clamp((t-.27)/.12)),b=1-r;low(1+.5*b);
    for(let i=0;i<2;i++){const q=i?1:-1;A[i].rotation.set(h2Mix(-.62,h2Mix(.75*w,-1.5,d),b),0,h2Mix(q*.34,h2Mix(q*.7*w,-q*.16,d),b));E[i].rotation.x=h2Mix(-1.42,h2Mix(-1.7,-.08,d),b)}
    spine.rotation.x=.16+(h2Mix(-.42*w,.5,d))*b;neck.rotation.x=-spine.rotation.x*.7;hips.position.y-=.08*d*b;return}
  if(k==='jab'){const i=s.n===1?0:1,q=i?1:-1,w=easeOut(clamp(t/.08)),d=ease(clamp((t-.07)/.07)),r=ease(clamp((t-.21)/.14)),b=1-r;low(1);
    spine.rotation.set(.24,-q*h2Mix(.62*w,-.72,d)*b,0);hips.rotation.y=q*h2Mix(-.2*w,.3,d)*b;neck.rotation.set(-.14,q*h2Mix(.4*w,-.5,d)*b,0);
    A[i].rotation.set(h2Mix(-.62,h2Mix(-.3,-1.52,d),b),0,q*h2Mix(.34,h2Mix(1.05*w,-.42,d),b));E[i].rotation.x=h2Mix(-1.42,h2Mix(-1.5,-.2,d),b);return}
  if(k==='dive'){const j=clamp(t/KO.sink);air.position.y=.9*Math.sin(Math.PI*Math.min(1,j*1.15))-1.6*Math.max(0,j-.6);hips.rotation.x=1.9*ease(j);
    for(let i=0;i<2;i++){A[i].rotation.set(-2.9,0,(i?-1:1)*.12);E[i].rotation.x=-.1}return}
  if(k==='dash'){ /* flat on the water, head first, fists swept back like fins, the tail doing the work. t runs 0 to 1 */
    const b=easeOut(clamp(t/.16))*(1-ease(clamp((t-.76)/.24))),w=Math.sin(t*19);low(1-b);air.position.y=(-.34+.3*Math.sin(Math.PI*t))*b;
    hips.rotation.set(1.38*b,0,.15*w*b);spine.rotation.set(.1*b,0,-.2*w*b);neck.rotation.set(-.95*b,0,.12*w*b);
    for(let i=0;i<2;i++){const q=i?1:-1;A[i].rotation.set(h2Mix(-.62,.75,b),0,q*h2Mix(.34,.95+.1*w*q,b));E[i].rotation.x=h2Mix(-1.42,-.12,b);legs[i].rotation.set(.2*b+.16*w*q*b,0,-q*.02);knees[i].rotation.x=.3*b}
    tail.rotation.set(-1.15*b,.95*w*b,0);return}
  if(k==='winleap'){ /* out of the water, two turns, one fist first, then both open. t runs 0 to 1 */
    const up=1-ease(clamp((t-.5)/.4)),out=ease(clamp((t-.34)/.2))*(1-ease(clamp((t-.84)/.16)));low(.6*clamp((t-.8)/.2));air.position.y=2.1*Math.sin(Math.PI*clamp(t*1.04))-1.3*(1-easeOut(clamp(t/.12)));hips.rotation.y=-12.566*(1-easeOut(clamp(t/.86)));
    spine.rotation.x=-.42*up;neck.rotation.x=-.4*up;A[1].rotation.set(h2Mix(-3,-1.9,out),0,h2Mix(.06,1.2,out));A[0].rotation.set(h2Mix(.6,-1.9,out),0,h2Mix(-.4,-1.2,out));E[0].rotation.x=E[1].rotation.x=-.15;
    legs[0].rotation.x=-1*(1-clamp((t-.8)/.2));legs[1].rotation.x=.45*(1-t);knees[0].rotation.x=1.3*(1-clamp((t-.8)/.2));knees[1].rotation.x=.9*(1-t);tail.rotation.x=.7*up;return}
  if(k==='cheer'){const b=Math.abs(Math.sin(t*5)),w=Math.sin(t*10);air.position.y=.6*b;low(.5*(1-b));spine.rotation.x=-.12;neck.rotation.x=-.16; /* fists up, one after the other */
    for(let i=0;i<2;i++){const q=i?1:-1,v=.5+.5*w*q;A[i].rotation.set(-2.5-.3*v,0,q*.35);E[i].rotation.x=h2Mix(-1.35,-.15,v)}return}
  if(k==='breach'){const u=clamp(t/.42),b=1-ease(clamp((t-.36)/.18));air.position.y=(s.low?.7:2.1)*Math.sin(Math.PI*u);hips.rotation.y=(1-easeOut(u))*-3.6;spine.rotation.x=-.4*b*(1-u)+.34*u*b;neck.rotation.x=-.3*b;
    A[1].rotation.set(h2Mix(-.62,-2.95+1.7*u,b),0,h2Mix(.34,.02,b));E[1].rotation.x=h2Mix(-1.42,-.12,b);A[0].rotation.set(h2Mix(-.62,.6,b),0,-.5);
    legs[0].rotation.x=-.9*b;legs[1].rotation.x=.5*b;knees[0].rotation.x=1.2*b;knees[1].rotation.x=.9*b;tail.rotation.x=.6*b;return}
  if(k==='surf'){const on=easeOut(clamp(t/.14)),off=ease(clamp((t-(s.end??.7))/.2)),b=on*(1-off);air.position.y=.74*b+.05*Math.sin(c*16)*b;
    hips.rotation.y=1.15*b;low(1.35*b+.4);legs[0].rotation.z=-.5*b;legs[1].rotation.z=.5*b;spine.rotation.set(.3*b,-.5*b,.1*Math.sin(c*9)*b);neck.rotation.y=-.6*b;
    A[0].rotation.set(-.35,0,h2Mix(-.34,-1.45,b));A[1].rotation.set(-.35,0,h2Mix(.34,1.3,b));E[0].rotation.x=E[1].rotation.x=h2Mix(-1.42,-.35,b);return}
  if(k==='ult'){
    if(t<KO.under){const r=easeOut(clamp(t/.2)),d=ease(clamp((t-.33)/.17));low(1.2);spine.rotation.x=-.34*r+.9*d;neck.rotation.x=-.42*r+.3*d;
      for(let i=0;i<2;i++){const q=i?1:-1;A[i].rotation.set(h2Mix(-.4*r,-2.9,d),0,q*h2Mix(1.35*r,-.1,d));E[i].rotation.x=h2Mix(-.95,-.1,d)}air.position.y=.8*Math.sin(Math.PI*Math.min(1,d*1.1))-2*Math.max(0,d-.7);hips.rotation.x=1.5*d}
    else{const b=1-ease(clamp((t-KO.fall-.3)/.26));low(1+.9*b);hips.position.y-=.12*b;spine.rotation.x=.5*b+.16;neck.rotation.x=-.5*b;A[0].rotation.set(h2Mix(-.62,.7,b),0,-.34-.7*b);A[1].rotation.set(h2Mix(-.62,-1.0,b),0,.34-.3*b);E[1].rotation.x=h2Mix(-1.42,-.1,b)}}
}

/* ================= water, cut from stone like everything else ================= */
let KOM=null;
const koM=()=>KOM||(KOM={sea:gemMat('#7fdbe6','#125a7e',1),teal:gemMat('#4fb4cc','#0d3f60',1),foam:gemMat('#ffffff','#a6dbe6',.5),hide:gemMat('#5fa9c6','#103a5a',.95),deep:gemMat('#2f6f94','#0a2138',.8),belly:gemMat('#f4fbf6','#7fb2c2',.4),gum:gemMat('#ff8f86','#8e2440',.5),dark:gemMat('#1d2c3d','#050a12',.6)});
/* an effect that lasts for as long as what it belongs to: fn returns true when that is over */
const koLive=(g,fn)=>{let f=null,end=false;f=kfx(g,60,(t,dt)=>{if(end||fn(t,dt)){end=true;g.visible=false;if(f)f.life=f.t}},{raw:false});if(end)f.life=0;return f};
const koDrops=(x,z,n,v,up)=>{for(let i=0;i<n;i++){const a=rnd(0,6.28),s=rnd(.4,1)*v;iceShard(x+Math.sin(a)*.4,rnd(.2,.8),z+Math.cos(a)*.4,i%3?['#a9ecf3','#1a6e94']:['#ffffff','#a6dbe6'],rnd(.6,1.4),Math.sin(a)*s,rnd(.5,1)*up,Math.cos(a)*s,rnd(.4,.7))}};
/* a crown of water: a ring of waves curling outward, foam on their lips, one plume up the middle */
function koSplash(x,z,r,h,n=9,life=.55,plume=true){
  const A=k2(),M=koM(),G2=koGeo(),g=new THREE.Group(),m=Math.max(5,Math.round(n*.7));g.position.set(x,0,z);
  for(let i=0;i<m;i++){const a=i/m*6.283+rnd(-.1,.1),q=new THREE.Group(),k=h*rnd(.62,.86),w=Math.max(.42,r*2.7/m);q.rotation.y=a;g.add(q);const b=new THREE.Group();q.add(b);kPart(b,G2.curl,i%2?M.sea:M.teal,[0,0,0],[0,0,0],[w,k,k*.72],.055);
    for(let j=-1;j<=1;j++)kPart(b,A.shard,M.foam,[j*w*.46,k*(1-.12*j*j),k*(.3-.1*j*j)],[j,j*2,.4],[w*.24,k*.16,k*.16],.03)}
  const pl=new THREE.Group();g.add(pl);if(plume&&h>1.1)for(let i=0;i<4;i++){const a=i*1.6,k=h*rnd(.9,1.3);kPart(pl,A.spire,i%2?M.sea:M.teal,[Math.sin(a)*r*.16,0,Math.cos(a)*r*.16],[.16*Math.cos(a),i,-.16*Math.sin(a)],[k*.27,k,k*.27],.06);kPart(pl,A.dome,M.foam,[Math.sin(a)*(r*.16+k*.15),k*.98,Math.cos(a)*(r*.16+k*.15)],[i,i,0],[k*.14,k*.14,k*.14],.04)}
  kfx(g,life,t=>{const q=clamp(t/life),up=easeOut(clamp(t/.12)),dn=ease(clamp((q-.4)/.6));for(let i=0;i<m;i++){const b=g.children[i].children[0];b.position.z=r*(.34+.72*easeOut(q));b.rotation.x=.5*q;b.scale.set(.75+.5*q,Math.max(.001,up*(1-dn)),up)}
    pl.scale.set(1-.35*dn,Math.max(.001,easeOut(clamp(t/.16))*(1-ease(clamp((q-.45)/.5)))),1-.35*dn)});
  ringFx(x,z,0xffffff,.4,r*1.15,.32,.9);ringFx(x,z,0x4fc4d8,.4,r*1.5,.5,.8)}
/* a puddle left on the ground */
function koPuddle(x,z,r,life=.8,op=.5){const A=k2(),g=new THREE.Group();g.position.set(x,0,z);const d=kFloor(g,A.disc,A.mkFlat(0x1f7898,op),.045,r),e=kFloor(g,A.ring,A.mk(0xc8fbff,op*.6),.055,r);
  kfx(g,life,t=>{const q=t/life,s=r*(.5+.5*easeOut(clamp(t/.15)));d.scale.setScalar(s);e.scale.setScalar(s*(1+.25*q));d.material.opacity=op*(1-q);e.material.opacity=op*.6*(1-q)})}
/* the rolling wave: w wide, h high, white along the lip */
function koWaveMesh(w,h){const M=koM(),A=k2(),g=new THREE.Group();kPart(g,koGeo().curl,M.sea,[0,0,0],[0,0,0],[w,h,h*.9],.07);
  for(let i=0;i<7;i++){const x=-.84+i*.28,q=1-.5*x*x;kPart(g,A.shard,M.foam,[x*w,h*q*(.98+.05*(i%2)),h*.9*(.42*q-.34*x*x)],[0,i,.4],[w*.13,h*.15,h*.17],.04)}return g}
function koRoll(x,z,face,len,w,h,life){const g=koWaveMesh(w,h);g.rotation.y=face;let last=0;
  kfx(g,life,t=>{const q=clamp(t/life),d=.7+(len-.7)*easeOut(q),s=easeOut(clamp(t/.07))*(1-ease(clamp((q-.62)/.38)));g.position.set(x+Math.sin(face)*d,-.1*(1-s),z+Math.cos(face)*d);g.scale.set(.7+.4*q,Math.max(.001,s),1);
    if(t-last>.045&&q<.8){last=t;koPuddle(g.position.x,g.position.z,w*.62,.6,.36);koDrops(g.position.x,g.position.z,2,3,4)}})}
/* the fin that gives him away: shape, wake, and the water it cuts */
function koFin(u,a,cur){
  const A=k2(),M=koM(),G2=koGeo(),me=u===P,g=new THREE.Group(),fin=kPart(g,G2.fin,M.hide,[0,-.1,0],[0,0,0],[2.6,1.9,2.1],.1),back=kPart(g,A.shard,M.deep,[0,.02,-.1],[0,0,0],[.44,.24,1.35],.07),tl=kPart(g,G2.fin,M.deep,[0,-.12,-1.75],[0,0,0],[1.6,.95,.9],.08),
    ring=kFloor(g,A.ring,A.mk(me?0xc8fbff:0xff4a5e,.85),.07,1.2),dk=kFloor(g,A.disc,A.mkFlat(me?0x15607e:0x8a2440,.42),.05,1.2);
  const foam=[-1,1].map(s=>kPart(g,A.shard,M.foam,[s*.34,.1,-.5],[0,s*.42,0],[.09,.13,.95]));let step=0,snd=0;void back;
  koLive(g,(t,dt)=>{if(cur()!==a)return true;if(a.t<KO.sink*.8){g.visible=false;return}
    const up=easeOut(clamp((a.t-KO.sink*.8)/.12));g.visible=me||!u.g||!brHid(BR.me,u);g.position.set(u.x,-.9*(1-up),u.z);g.rotation.y=a.face;const w=Math.sin(a.t*17);fin.rotation.z=.12*w;tl.rotation.y=.5*w;ring.scale.setScalar(1.15+.12*w);dk.scale.setScalar(1.15);foam.forEach((m,i)=>m.scale.z=.95+.2*Math.sin(a.t*24+i*2));
    if((step-=dt)<=0&&g.visible){step=.055;koPuddle(u.x-Math.sin(a.face)*.9,u.z-Math.cos(a.face)*.9,rnd(.55,.8),.62,.42);koDrops(u.x,u.z,1,2.4,3.4)}
    if((snd-=dt)<=0&&(me||u.shown)){snd=.42;sfx('koSwim')}})}
/* soaked: drops hang around them; Koa's punches heal him while they do */
const koSoaked=(u,e)=>!!e.soak&&e.soak.by===u&&e.soak.until>G.time;
function koSoak(u,e){
  if(e.isBox||e.isRock||e.isMe&&u.isPeer)return;const had=e.soak&&e.soak.until>G.time&&e.soakOn;e.soak={by:u,until:G.time+KO.soak};if(had)return;
  const A=k2(),M=koM(),g=new THREE.Group();for(let i=0;i<5;i++)kPart(g,A.shard,i%2?M.foam:M.sea,[0,0,0],[0,0,0],[.09,.17,.09],.04);e.soakOn=true;
  koLive(g,t=>{const left=e.soak?e.soak.until-G.time:0,up=e.isMe?P.alive:e.state!=='dead'&&e.hp>0;if(left<=0||!up){e.soakOn=false;return true}
    g.visible=e.isMe||e.g.visible;g.position.set(e.x,0,e.z);const s=clamp(left/.4)*clamp(t/.15+.2);g.children.forEach((m,i)=>{const q=(t*.85+i*.2)%1,b=i*1.257+t*.7;m.position.set(Math.sin(b)*.78,2.3-2.1*q*q,Math.cos(b)*.78);m.scale.set(.09*s,.19*s*(1+q*.5),.09*s)})})}
/* coming up under somebody: they are knocked up and away and land dizzy. It never hurts anyone */
function koBump(u,e,x,z){
  if(e.isBox||e.isRock||u.isPeer)return;const d=Math.hypot(e.x-x,e.z-z),a=d>.25?Math.atan2(e.x-x,e.z-z):u.face;
  if(u===P){
    if(G.mode==='royale'){if(e.isBot){if(brBlocked(e))return;e.hitBy=BR.me;e.hitT=G.time;brOpen(e,.8)}else e.angry=e.lastBy=BR.me}
    e.stun=Math.max(e.stun||0,KO.stun);if(e.net)netSend({bp:[e.id,Math.round(a*100),KO.bump]});else{e.kx=Math.sin(a)*KO.bump;e.kz=Math.cos(a)*KO.bump}}
  else{if(brBlocked(e)||!brUp(e))return;const m=e.isMe?BR.me:e;if(e.isMe||e.isBot){m.hitBy=u;m.hitT=G.time;brOpen(m,.8)}else e.angry=e.lastBy=u;brStunned(e,KO.stun);brShove(e,a,KO.bump)}
  dzBump(e)}
/* the dash: two bow waves peel off him, a trail of water behind, a splash where he stands up again */
function koDash(u){
  const me=u===P,on=()=>me?P.alive&&P.roll>0:u.state!=='dead'&&u.rollT>0;if(u.dashFx||!on()||!koVis(u))return;u.dashFx=true;
  const A=k2(),M=koM(),G2=koGeo(),g=new THREE.Group(),face=me?Math.atan2(P.rdx,P.rdz):u.rollA,T=me?.34:.32,s=Math.sin(face),c=Math.cos(face);let last=0;g.rotation.y=face;
  const bow=[-1,1].map(q=>{const b=new THREE.Group();b.position.set(q*.62,-.05,.35);b.rotation.y=q*.95;g.add(b);kPart(b,G2.curl,M.sea,[0,0,0],[0,0,0],[.62,.62,.6],.06);for(let i=-1;i<=1;i++)kPart(b,A.shard,M.foam,[i*.34,.62-.08*i*i,.16],[0,i,.4],[.12,.1,.11],.03);return b}),
    sheet=kFloor(g,A.disc,A.mkFlat(0x1f7898,.5),.05,1),foam=kFloor(g,A.ring,A.mk(0xc8fbff,.6),.06,1);
  koSplash(u.x,u.z,1,.75,6,.36,false);
  koLive(g,t=>{const k=clamp((me?T-P.roll:T-u.rollT)/T),b=Math.sin(Math.PI*clamp(k*1.05+.05));if(!on()){u.dashFx=false;koSplash(u.x+s*.3,u.z+c*.3,1.2,.9,7,.4,false);koDrops(u.x,u.z,6,4,5);return true}
    g.position.set(u.x,0,u.z);bow.forEach((m,i)=>{m.scale.set(1,Math.max(.01,b*(1+.12*Math.sin(t*46+i*2))),1);m.rotation.y=(i?1:-1)*(.95+.25*k)});sheet.scale.set(.95*b+.01,1.7*b+.01,1);foam.scale.set(1.05*b+.01,1.85*b+.01,1);
    if(t-last>.035){last=t;koPuddle(u.x-s*.9,u.z-c*.9,rnd(.6,.85),.7,.44);koDrops(u.x-s*.5,u.z-c*.5,2,3,4)}})}

/* swirling water wrap on enemies hit/dragged by Riptide */
function koRideFx(e,a,cur){
  if(e.isBox||e.isRock)return;
  const A=k2(),g=new THREE.Group(),r1=kFloor(g,A.ring,A.mk(0x9ff3fa,.9),.09,1.25),r2=kFloor(g,A.ring,A.mk(0xffffff,.75),.12,.9),
    jets=[0,1,2,3].map(i=>kPart(g,A.shard,A.mk(i%2?0x7fe3ee:0xffffff,.85),[0,.8,0],[.35,0,0],[.1,.45,.1]));
  koLive(g,t=>{const up=e.isMe?P.alive:e.state!=='dead'&&e.hp>0;if(cur()!==a||a.done||!up||t>.85)return true;
    g.visible=e.isMe||e.g.visible;g.position.set(e.x,0,e.z);
    r1.scale.setScalar(1.15+.2*Math.sin(t*22));r2.scale.setScalar(.85+.18*Math.cos(t*22));
    jets.forEach((m,i)=>{const an=t*10+i*1.571;m.position.set(Math.sin(an)*.78,.65+.35*Math.sin(t*14+i),Math.cos(an)*.78);m.rotation.y=an})})}

/* ---- the big one: twelve units of cut stone, nose along +y ---- */
function koMeg(){
  const M=koM(),A=k2(),G2=koGeo(),g=new THREE.Group(),b=new THREE.Group();g.add(b);b.position.y=-2.7;
  const fin=(m,a,up,fw,s)=>koAim(kPart(b,G2.fin,m,a,[0,0,0],s,.11),up,fw);
  kPart(b,gemGeo([[0,0],[.2,.4],[.55,1.4],[.92,2.6],[1,3.4],[.9,4.15],[.6,4.2]],9),M.hide,[0,0,0],[0,0,0],[1,1,1],.12);
  kPart(b,gemGeo([[0,.5],[.42,1.5],[.78,2.6],[.86,3.4],[.8,4.1],[0,4.15]],9),M.belly,[0,0,.2],[0,0,0],[1,1,1],.05);
  kPart(b,A.disc,M.gum,[0,4.17,0],[-Math.PI/2,0,0],[.82,.82,1]);kPart(b,A.disc,M.dark,[0,4.2,0],[-Math.PI/2,0,0],[.5,.5,1]);
  fin(M.hide,[0,2.7,-.78],[0,-.25,-1],[0,1,-.2],[2.2,1.5,1.6]);for(const s of[-1,1])fin(M.deep,[s*.8,2.75,.2],[s,-.45,.25],[0,1,0],[1.5,1.7,1.2]);
  fin(M.hide,[0,.3,-.05],[0,-.6,-1],[0,1,-.4],[1.6,1.5,1.0]);fin(M.deep,[0,.3,.05],[0,-.6,1],[0,1,.4],[1.6,1.0,.85]);
  for(const s of[-1,1])for(let i=0;i<4;i++)kPart(b,h2Geo().box,M.dark,[s*(.9-.012*i*i),3.62-i*.2,.12],[0,s*.2,s*.12],[.09,.05,.5]);
  const jaw=(z,sg,m,len)=>{const j=new THREE.Group();j.position.set(0,4.1,z);b.add(j);kPart(j,gemGeo([[.92,-.1],[.86,.45],[.62,1.05],[.3,1.42],[0,1.5]],9),m,[0,0,0],[0,0,0],[1,len,.5],.11);kPart(j,gemGeo([[.8,0],[.7,.5],[.44,1.02],[0,1.3]],8),M.gum,[0,0,sg*.2],[0,0,0],[1,len,.36]);
    for(let i=0;i<9;i++){const a=(i-4)*.36,k=1-.05*Math.abs(i-4);kPart(j,G2.tooth,M.foam,[Math.sin(a)*.76,(.1+Math.cos(a)*1.12)*len,sg*.3],[sg*Math.PI/2,0,0],[.2*k,.42*k,.2*k],.04)}return j};
  const top=jaw(-.36,1,M.hide,1.06),bot=jaw(.36,-1,M.belly,.86);for(const s of[-1,1]){kPart(top,A.shard,M.dark,[s*.76,.42,-.1],[0,0,0],[.15,.17,.15],.04);kPart(top,A.shard,M.foam,[s*.84,.5,-.12],[0,0,0],[.05,.06,.05])}
  g.userData.jaw=o=>{top.rotation.x=-.78*o;bot.rotation.x=.86*o};g.userData.jaw(1);return g}
/* the water over the target, the shadow under it, the jump. a.to moves with the target until it locks */
function koHunt(u,a,cur){
  const A=k2(),M=koM(),G2=koGeo(),me=u===P,R=KO.ultR,g=new THREE.Group(),pool=kFloor(g,A.disc,A.mkFlat(0x10506e,.64),.05,R),rim=kFloor(g,A.ring,A.mk(me?0xc8fbff:0xff4a5e,.95),.075,R),snap=kFloor(g,A.ring,A.mk(0xff4a5e,.9),.085,1),in1=kFloor(g,A.ring,A.mk(0x7fe3ee,.5),.07,1),in2=kFloor(g,A.ring,A.mk(0x7fe3ee,.5),.07,1),
    orb=new THREE.Group(),sh=kPart(orb,G2.flat,A.mkFlat(0x04161f,.75),[0,.065,0],[0,0,0],[1.5,1,1.5]),fin=kPart(orb,G2.fin,M.hide,[0,-.05,0],[0,0,0],[2.6,1.7,1.9],.1);g.add(orb);
  const meg=koMeg();meg.visible=false;g.add(meg);let drop=0;
  koLive(g,()=>{const t=a.t,k=easeOut(clamp((t-.22)/.26)),out=ease(clamp((t-KO.fall-.1)/.45));if(cur()!==a)return true;
    g.position.set(a.to.x,0,a.to.z);pool.scale.setScalar(Math.max(.001,R*k*(1-out)));rim.scale.setScalar(Math.max(.001,R*k*(1-out*.3)));rim.material.opacity=.95*(1-out);
    if(t>=KO.lock&&t<a.at){const w=clamp((t-KO.lock)/(a.at-KO.lock));snap.visible=true;snap.scale.setScalar(Math.max(.1,R*(1-w*.88)));snap.material.opacity=.45+.55*w}else snap.visible=false;
    for(const[i,m]of[in1,in2].entries()){const q=(t*1.1+i*.5)%1;m.scale.setScalar(Math.max(.001,R*q*k));m.material.opacity=.55*(1-q)*(1-out)}
    /* it circles, tighter and tighter, then goes under */
    const s=clamp((t-.34)/(KO.leap-.34)),an=a.face+2.2+s*7.8,r=R*.66*(1-s*s);orb.visible=t>.34&&t<KO.leap+.04;orb.position.set(Math.sin(an)*r,0,Math.cos(an)*r);orb.rotation.y=an+Math.PI/2+s*.5;fin.position.y=-.05-1.5*ease(clamp((s-.74)/.26));sh.scale.setScalar(1.5*(1+.5*ease(clamp((s-.7)/.3))));fin.rotation.z=.1*Math.sin(t*18);
    if(orb.visible&&t-drop>.05){drop=t;koDrops(a.to.x+orb.position.x,a.to.z+orb.position.z,1,2,3)}
    /* rise with jaws wide open at target; at a.at clamp shut -> abyss drag on kill, side lunge if they live */
    meg.visible=t>=KO.leap&&t<KO.fall+.06;if(meg.visible){const rise=easeOut(clamp((t-KO.leap)/(a.at-KO.leap))),dive=ease(clamp((t-a.at-.06)/(KO.fall-a.at-.06))),open=t<a.at?1:Math.max(.02,1-(t-a.at)/.08),killed=!!a.killed;
      if(killed){const y=-2.6+3.3*rise-5.2*dive;meg.position.set(0,y,0);meg.rotation.set(0,a.face+dive*.7,0,'YXZ');meg.rotation.x=0;meg.rotation.z=.2*Math.sin((t-a.at)*28);meg.scale.setScalar(1.34)}
      else{const fw=t<a.at?-1.1*(1-rise):2.9*dive,y=-2.3+3.1*rise-3.7*dive;meg.position.set(Math.sin(a.face)*fw,y,Math.cos(a.face)*fw);meg.rotation.set(0,a.face,0,'YXZ');meg.rotation.x=h2Mix(.42,2.45,dive);meg.rotation.z=.12*Math.sin(dive*8);meg.scale.setScalar(1.28)}
      meg.userData.jaw(open)}})}

/* ================= the rules ================= */
const koVis=u=>u===P||u.shown,koCur=u=>u===P?KIT.koa.S.cine||KIT.koa.S.act:u.act;
/* out of sight: under the ground */
const koGone=a=>!!a&&(a.k==='dive'&&a.t>KO.sink||a.k==='ult'&&a.t>KO.under&&a.t<KO.fall-.02);
const koPrey=(u,x,z,r)=>(u===P?kNear({x,z},r+.7).filter(e=>G.mode!=='royale'||!BR.can||BR.can(e)):brPrey(u)).filter(e=>Math.hypot(e.x-x,e.z-z)<=r+(e.isMe?.35:(e.T?.r||.5)*.7)&&(G.mode!=='royale'||brClear(x,z,e.x,e.z)&&!brBlocked(e,true)&&!(e.rollT>0)&&!(e.isMe&&P.roll>0)));
function koHit(u,e,n,{kb=2,stun=0,...o}={}){
  if(u===P)bmHit(e,n,kb,{x:u.x,z:u.z,stun,...o});
  else{brStrike(u,e,brDmg(u,n),u.x,u.z,u.el);if(!u.isPeer&&brUp(e)&&(e.isMe||e.isBot)){if(stun)brStunned(e,stun);if(kb>4)brShove(e,Math.atan2(e.x-u.x,e.z-u.z),kb)}}}
function koStep(u,dx,dz){const x=u.x,z=u.z,A=(u===P?ARENA:BR_ARENA)-.8;u.x=clamp(x+dx,-A,A);u.z=clamp(z+dz,-A,A);if(u===P&&NAV)navClamp(P,.6);if(G.mode==='royale')royaleCollide(u,.55);return Math.hypot(u.x-x,u.z-z)}
/* your stick while he swims: the same mapping as running */
function koStick(){let x=(keys.has('KeyD')||keys.has('ArrowRight')?1:0)-(keys.has('KeyA')||keys.has('ArrowLeft')?1:0)+joy.x,y=(keys.has('KeyW')||keys.has('ArrowUp')?1:0)-(keys.has('KeyS')||keys.has('ArrowDown')?1:0)+joy.y;
  if(Math.hypot(x,y)<.2)return null;const s=Math.sin(YAW),c=Math.cos(YAW);return Math.atan2(x*c-y*s,-x*s-y*c)}

function koStart(u,a){
  const me=u===P,vis=koVis(u),k=a.k;
  if(k==='jab'){if(a.n===2){a.len=.46;a.at=.16}if(vis)sfx('koJab');return}
  if(k==='dive'){if(me)KIT.koa.S.dash=a;if(vis){sfx('koDive');koSplash(u.x+Math.sin(a.face)*.5,u.z+Math.cos(a.face)*.5,1.3,.9,7,.42)}koFin(u,a,()=>koCur(u));return}
  if(k==='breach'){a.x=u.x;a.z=u.z;if(vis){koSplash(u.x,u.z,2,2.1,10,.6);koPuddle(u.x,u.z,KO.breachR,.9);sfx('koBreach')}return}
  if(k==='surf'&&(me?a.vr:skv(u,'koa'))){vrWave(u,a);return}
  if(k==='surf'){
    const far=KO.ride+1.4,e=me?kitWallEnd(u.x,u.z,a.face,far,40):brPath2(u,a.face,far,40),free=Math.hypot(e.x-u.x,e.z-u.z),d=clamp(free-1.4,0,KO.ride),to={x:u.x+Math.sin(a.face)*d,z:u.z+Math.cos(a.face)*d}; /* room for whoever is in front of him: they stop at the wall, not behind it */
    Object.assign(a,{from:{x:u.x,z:u.z},to,wall:free<far-.4,dur:Math.max(.16,d*.058),took:new Set(),ride:[]});a.end=a.at+a.dur;a.len=a.end+.24;
    if(me)KIT.koa.S.dash=a;else brTeleLane(u.x,u.z,a.face,d+1,a.at+.12,.72);
    if(vis){sfx('koSurf');const g=koWaveMesh(1.75,1.7);let s=0;koLive(g,t=>{if(koCur(u)!==a)return true;const up=easeOut(clamp(a.t/a.at)),dn=ease(clamp((a.t-a.end)/.2));g.position.set(u.x+Math.sin(a.face)*.55,-1.2*(1-up),u.z+Math.cos(a.face)*.55);g.rotation.y=a.face;g.scale.set(up*(1+.35*dn),Math.max(.001,up*(1-dn)),1+.3*dn);
      if(t-s>.05&&a.t<a.end){s=t;koPuddle(u.x,u.z,1.3,.75,.42);koDrops(u.x+rnd(-1,1),u.z+rnd(-1,1),2,3.4,4.6)}return dn>=1})}return}
  /* megalodon */
  a.to={x:u.x,z:u.z};a.from={x:u.x,z:u.z};koTrack(u,a,1);u.inv=Math.max(u.inv||0,KO.fall+.3);
  if(vis||brNear(a.to.x,a.to.z)){sfx('koRoar');koHunt(u,a,()=>koCur(u));ringFx(u.x,u.z,0xc8fbff,.4,3.2,.4,.9)}}
function koTrack(u,a,k){
  const f=a.f,ok=f&&!f.isRock&&(u===P?rkLive(f):brUp(f)),face=ok?Math.atan2(f.x-a.from.x,f.z-a.from.z):a.face,d=ok?Math.min(KO.ultReach,Math.hypot(f.x-a.from.x,f.z-a.from.z)):4.5,q=u===P?kitWallEnd(a.from.x,a.from.z,face,d,24):brPath2({x:a.from.x,z:a.from.z},face,d,24);
  a.face=face;a.to.x+=(q.x-a.to.x)*k;a.to.z+=(q.z-a.to.z)*k}

function koAdvance(u,a,dt){
  const me=u===P,t=a.t,vis=koVis(u),D=KOA_KIT.dmg,k=a.k;u.face=a.face;
  if(k==='jab'){
    const f=a.f;if(t<a.at&&f&&(f.isRock?f.state!=='dead':me?rkLive(f):brUp(f))){a.face=kiAngle(u,f);u.face=a.face}
    if(t<a.at)return;
    const third=a.n===2,s=Math.sin(a.face),c=Math.cos(a.face);
    if(!a.fired){a.fired=true;a.took=new Set();if(me)KIT.koa.S.swings++;else u.swings++;
      if(vis){if(third){koRoll(u.x,u.z,a.face,KO.wave,1.15,1.25,.34);sfx('koBreak');if(me)shake=Math.max(shake,.16)}else slashFx(false,a.n?.2:-.2,1.02,a.n?-1:1,{ang:a.face,x:u.x,z:u.z,y:1.05,mat:koM().foam,hex:0x7fe3ee,el:'gem',life:.24,rev:.07})}
      if(f&&f.isRock){a.done=true;if(rocks.includes(f)&&Math.hypot(f.x-u.x,f.z-u.z)<KOA_KIT.range+1)hitRock(f,D[third?'third':'jab']*2);return}}
    if(a.done)return;if(!third)a.done=true;
    const reach=third?Math.min(KO.wave,1.6+(t-a.at)*20):KOA_KIT.range;let n=0,fed=false;
    for(const e of koPrey(u,u.x,u.z,reach)){if(a.took.has(e))continue;const x=e.x-u.x,z=e.z-u.z,r=e.isMe?.35:(e.T?.r||.5)*.7;
      if(third?x*s+z*c<-.4||Math.abs(x*c-z*s)>1.2+r:Math.hypot(x,z)>1&&angDiff(a.face,Math.atan2(x,z))>1.1)continue;
      a.took.add(e);n++;const wet=koSoaked(u,e);if(wet)fed=true;koHit(u,e,D[third?'third':'jab']*(wet?KO.wet:1),{basic:true,kb:third?4:2});if(third)koSoak(u,e)}
    if(n&&vis)sfx('koHit');
    if(fed&&!a.fed){a.fed=true;if(me)healPlayer(Math.round(P.max*KO.bite));else if(!u.net)brMend(u,KO.bite);if(vis){sfx('koBite');ringFx(u.x,u.z,0xff8f86,.3,1.5,.26,.8)}}
    return}
  if(k==='dive'){
    if(t<KO.sink*.6)return;if(t>=KO.sink)if(me)P.inv=Math.max(P.inv,.2);else if(!u.net)u.inv=Math.max(u.inv||0,.1);if(u.net)return;
    const f=a.f&&(me?rkLive(a.f)&&(G.mode!=='royale'||royaleCanTarget(a.f)):brUp(a.f))?a.f:null,st=me?koStick():null,want=st??(f?kiAngle(u,f):a.face);
    a.face=angLerp(a.face,want,1-Math.exp(-KO.turn*dt));u.face=a.face;const v=KO.speed*clamp((t-KO.sink*.6)/.12);koStep(u,Math.sin(a.face)*v*dt,Math.cos(a.face)*v*dt);
    if(t>KO.sink+.06){const e=koPrey(u,u.x,u.z,1.05).find(e=>e===a.f||e.isBot||e.isMe||G.mode!=='royale');if(e||t>=KO.swim||a.out&&t>.3)koSurface(u,a,e)}return}
  if(k==='breach'){
    if(!a.fired&&t>=a.at){a.fired=true;const l=koPrey(u,a.x,a.z,KO.breachR);for(const e of l){koBump(u,e,a.x,a.z);koSoak(u,e);if(vis){ringFx(e.x,e.z,0xffffff,.3,1.9,.28,.9);koDrops(e.x,e.z,5,3,6)}}if(vis){koDrops(a.x,a.z,14,6,10);shake=Math.max(shake,me?.36:.18);if(l.length){sfx('koHit');if(me)hs(.07)}}}return}
  if(k==='surf'){
    const q=clamp((t-a.at)/a.dur);if(t<a.at||a.done)return;const s=Math.sin(a.face),c=Math.cos(a.face);
    if(!u.net){u.x=h2Mix(a.from.x,a.to.x,q);u.z=h2Mix(a.from.z,a.to.z,q);if(G.mode==='royale')royaleCollide(u,.55)}
    for(const e of koPrey(u,u.x+s*.8,u.z+c*.8,1.55)){if(a.took.has(e))continue;a.took.add(e);koHit(u,e,D.surf,{kb:0,stun:.4});koSoak(u,e);if(vis){sfx('koHit');koSplash(e.x,e.z,1.2,1.1,7,.38);ringFx(e.x,e.z,0x7fe3ee,.3,1.6,.28,.9);koDrops(e.x,e.z,6,4,6);koRideFx(e,a,()=>koCur(u));if(me)hs(.05)}
      if(!e.net&&!u.isPeer&&!e.isBox&&!e.isGuardian&&!e.T?.boss&&!(e.inv>0))a.ride.push({o:e.isMe?P:e,e,lat:clamp((e.x-u.x)*c-(e.z-u.z)*s,-1,1)})}
    for(const r of a.ride){if(!(r.e.isMe?P.alive:brUp(r.e)))continue;r.o.x=u.x+s*1.35+c*r.lat;r.o.z=u.z+c*1.35-s*r.lat;if(G.mode==='royale')royaleCollide(r.o,.55);if(r.o.vx!=null)r.o.vx=r.o.vz=0}
    if(q>=1){a.done=true;if(me)KIT.koa.S.dash=null;const x=u.x+s*1.2,z=u.z+c*1.2,hit=a.wall?koPrey(u,x,z,2).filter(e=>a.took.has(e)):[];
      for(const e of hit){koHit(u,e,D.wipe,{kb:0,stun:.8});if(vis){ringFx(e.x,e.z,0xffffff,.4,2.1,.34,.95);koDrops(e.x,e.z,8,5,7)}}
      if(vis){koSplash(x,z,hit.length?2.6:1.9,hit.length?2.4:1.3,hit.length?12:8,.6);koDrops(x,z,hit.length?18:8,6,9);if(hit.length){popNum(x,3.2,z,'wipeout!','say','#9ff3fa');sfx('koWipe');shake=Math.max(shake,me?.5:.25);if(me)hs(.09)}}}return}
  /* megalodon */
  if(t<KO.lock)koTrack(u,a,1-Math.exp(-11*dt));
  else if(!a.locked){a.locked=true;if(!me)brTele(a.to.x,a.to.z,0,Math.PI,KO.ultR,a.at-t);if(vis)sfx('koCircle')}
  if(!a.sunk&&t>=KO.under-.04){a.sunk=true;if(vis)koSplash(u.x,u.z,1.5,1.2,8,.45)}
  if(!u.net&&t>KO.under&&t<KO.fall){const q=ease(clamp((t-KO.under)/(KO.fall-.2-KO.under)));u.x=h2Mix(a.from.x,a.to.x,q);u.z=h2Mix(a.from.z,a.to.z,q)}
  const{x,z}=a.to,near=me||brNear(x,z);
  if(!a.up&&t>=KO.leap){a.up=true;if(near){sfx('koMega');koSplash(x,z,3.1,2.1,12,.8,false);koDrops(x,z,20,8,15);shake=Math.max(shake,me?.5:.25)}}
  if(!a.fired&&t>=a.at){a.fired=true;let killed=false;for(const e of koPrey(u,x,z,KO.ultR)){koHit(u,e,D.ult,{kb:3,stun:.75,ult:true});koSoak(u,e);if(e.isMe?!P.alive:(e.hp<=0||e.state==='dead'))killed=true}
    a.killed=killed;
    if(near){ringFx(x,z,killed?0xff3b5f:0xffffff,.65,KO.ultR*1.2,.4,1);ringFx(x,z,killed?0xff8f86:0x4fc4d8,.55,KO.ultR*1.6,.6,.9);shake=Math.max(shake,me?(killed?1:.8):.38);
      if(killed){for(let i=0;i<18;i++){const an=rnd(0,6.28),sp=rnd(4,11);iceShard(x+Math.sin(an)*.5,rnd(.5,1.8),z+Math.cos(an)*.5,['#ff4d6d','#9b1b3c'],rnd(.9,1.7),Math.sin(an)*sp,rnd(4,11),Math.cos(an)*sp,rnd(.45,.8))}if(me){kitFlash('#ff3b5f',.34,320);hs(.14);popNum(x,4.4,z,'devoured!','say','#ff8f86')}}
      else if(me){kitFlash('#e2fbff',.3,260);hs(.1);popNum(x,4.2,z,'megalodon!','say','#9ff3fa')}}}
  if(!a.down&&t>=KO.fall){a.down=true;for(const e of koPrey(u,x,z,KO.ultR+.4))koHit(u,e,D.fall,{kb:7,ult:true});if(near){sfx('koFall');koSplash(x,z,3.9,1.9,14,.8,false);koPuddle(x,z,KO.ultR*1.1,1.5,.6);koDrops(x,z,24,10,12);shake=Math.max(shake,me?.7:.3);if(me)hs(.06)}}}
/* up he comes: a new move, so the other phone sees it too */
function koSurface(u,a,e){
  if(u===P){const S=KIT.koa.S;S.dash=S.act=null;kitCD('dive',ACD.dive()*CDM());KIT.koa.begin('breach',null);S.act.f=e||null}
  else{u.inv=0;brAct(u,'breach',e||a.f||{x:u.x+Math.sin(a.face),z:u.z+Math.cos(a.face)})}}
function koShot(c){const t=c.t,x=c.to?c.to.x:P.x,z=c.to?c.to.z:P.z;
  if(t<KO.under+.05)return{x:P.x,z:P.z,a:c.sa??=kSide(c.face),d:9.6-3.4*t,h:1.2,y:1.6,fov:29,k:14};
  if(t<KO.leap-.06)return{x,z,a:(c.sb??=kSide(c.face,x,z,13))*.6+(t-.5)*.5,d:14,h:10,y:0,fov:33,k:11}; /* over the water: the shadow going round */
  if(t<KO.fall+.05)return{x:x+Math.sin(c.face)*.9,z:z+Math.cos(c.face)*.9,a:c.sc??=koBeam(c.face,x,z),d:17.5,h:2.1,y:3.5,fov:40,k:17}; /* from the side and low: all of it out of the water */
  const q=clamp((t-KO.fall)/.5);return{x,z,a:.15*(1-q),d:15+2*q,h:9+2*q,y:.8,fov:34,k:12}}
/* square on to the jump, from whichever side is open */
const koBeam=(face,x,z)=>kiClear(face,x,z,[1.45,-1.45,1.2,-1.2,1.75,-1.75],17);

/* ================= he won =================
   Down he goes, the fin goes round and round and tighter, out he comes, and then the fists. The results wait for it, and it goes on behind them. */
const KOW={t0:.4,sink:.56,up:1.9,land:2.85,punch:2.95,loop:9,jabs:[[0,.27],[1,.27],[0,.24],[1,.24],[0,.24],[1,.24],[2,.5]],hid:false,run:null,n:-1,done:new Set(),face:0};
const koWinHide=v=>{if(KOW.hid!==v){KOW.hid=v;hero.g.visible=!v}};
function koWinPool(a0){
  const A=k2(),M=koM(),G2=koGeo(),g=new THREE.Group(),n=KOW.n,run=G.runId,R=2.9,x=P.x,z=P.z,pool=kFloor(g,A.disc,A.mkFlat(0x10506e,.62),.05,R),rim=kFloor(g,A.ring,A.mk(0xc8fbff,.9),.075,R),rip=[0,1].map(()=>kFloor(g,A.ring,A.mk(0x7fe3ee,.5),.07,1)),
    orb=new THREE.Group(),sh=kPart(orb,G2.flat,A.mkFlat(0x04161f,.7),[0,.065,0],[0,0,0],[1.15,1,1.15]),fin=kPart(orb,G2.fin,M.hide,[0,-.1,0],[0,0,0],[2.6,1.75,2],.1),tl=kPart(orb,G2.fin,M.deep,[0,-.12,-1.6],[0,0,0],[1.6,.85,.9],.08);let last=0;void sh;g.add(orb);g.position.set(x,0,z);
  koLive(g,t=>{const T=KOW.T;if(!BR.on||!BR.won||G.runId!==run||KOW.n!==n||T>KOW.land+.7)return true;
    const k=easeOut(clamp((T-KOW.t0)/.3)),out=ease(clamp((T-KOW.land)/.6)),q=clamp((T-KOW.sink)/(KOW.up-KOW.sink)),an=a0+4.5*q+9.5*q*q,r=2.25*(1-.82*q*q);
    pool.scale.setScalar(Math.max(.001,R*k*(1-out)));rim.scale.setScalar(Math.max(.001,R*k*(1+.12*out)));rim.material.opacity=.9*(1-out);rip.forEach((m,i)=>{const w=(T*1.2+i*.5)%1;m.scale.setScalar(Math.max(.001,R*w*k));m.material.opacity=.55*(1-w)*(1-out)});
    orb.visible=T>KOW.sink&&T<KOW.up;orb.position.set(Math.sin(an)*r,-1.3*ease(clamp((q-.86)/.14))-.9*(1-easeOut(clamp(q/.08))),Math.cos(an)*r);orb.rotation.y=an+Math.PI/2;fin.rotation.z=.12*Math.sin(T*18);tl.rotation.y=.5*Math.sin(T*18);
    if(orb.visible&&t-last>.045){last=t;koDrops(x+orb.position.x,z+orb.position.z,2,2.4,3.4);koPuddle(x+orb.position.x,z+orb.position.z,.6,.6,.4)}})}
function koWin(t,raw){
  if(KOW.run!==G.runId){KOW.run=G.runId;KOW.n=-1}const n=Math.floor(t/KOW.loop),T=KOW.T=t-n*KOW.loop,first=n===0;if(n!==KOW.n){KOW.n=n;KOW.done.clear();KOW.from=hero.g.rotation.y}
  const at=(k,when,fn)=>{if(T>=when&&!KOW.done.has(k)){KOW.done.add(k);fn()}},say=k=>{if(first)sfx(k)},x=P.x,z=P.z,F=YAW+.3; /* the sounds once: after that he plays behind the results */
  let s={k:'idle',clock:t},key='w-idle';koWinHide(T>=KOW.sink&&T<KOW.up);
  hero.g.position.y=0;hero.g.rotation.y=T<KOW.up?KOW.from:F;P.face=hero.g.rotation.y;
  at('pool',KOW.t0-.12,()=>{koWinPool(KOW.from);say('koDive')});at('in',KOW.t0+.1,()=>{koSplash(x,z,1.7,1.4,9,.5);koDrops(x,z,8,4,7)});at('round',KOW.sink+.1,()=>say('koCircle'));at('swim',KOW.sink+.7,()=>say('koSwim'));
  at('out',KOW.up,()=>{koSplash(x,z,2.4,2.5,12,.7);koDrops(x,z,18,6,13);say('koBreach');if(first)shake=Math.max(shake,.36)});
  at('land',KOW.land,()=>{koSplash(x,z,2.6,1.2,11,.6,false);koDrops(x,z,10,6,6);say('koFall');if(first)shake=Math.max(shake,.3)});
  if(T>=KOW.t0&&T<KOW.up)s={k:'dive',t:(T-KOW.t0)*KO.sink/(KOW.sink-KOW.t0)},key='w-dive';
  else if(T>=KOW.up&&T<KOW.land)s={k:'winleap',t:(T-KOW.up)/(KOW.land-KOW.up)},key='w-leap';
  else if(T>=KOW.punch){let q=KOW.punch,i=0;for(;i<KOW.jabs.length&&T>=q+KOW.jabs[i][1];i++)q+=KOW.jabs[i][1];
    if(i<KOW.jabs.length){const[m,len]=KOW.jabs[i];s={k:'jab',n:m,t:(T-q)*(m===2?.46:.37)/len};key='w-jab'+i;
      at('jab'+i,q+.07,()=>{const o={ang:F,x,z,y:1.05,mat:koM().foam,hex:0x7fe3ee,el:'gem',life:.24,rev:.07};if(m===2){koRoll(x,z,F,3.4,1.2,1.35,.42);say('koBreak');if(first)shake=Math.max(shake,.2)}else{slashFx(false,m?.2:-.2,1.02,m?-1:1,o);say('koJab')}})}
    else if(T<KOW.loop-.5)s={k:'cheer',t:T-q},key='w-cheer'}
  s.clock=t;kiPose(hero,s,'koa');kitBlend(key,[hero.parts.koTail],raw,key==='w-leap'?.02:.08);
  if(T>KOW.land){if(Math.random()<raw*22)trail(x+rnd(-2,2),rnd(.4,3.4),z+rnd(-2,2),'gold',.8,2);if((BR.ringT=(BR.ringT||0)-raw)<=0){BR.ringT=.8;ringFx(x,z,0xf5c76b,.4,4,.6,.9)}}}
Object.assign(KOA_KIT,{start:koStart,advance:koAdvance,pose:koPose,shot:koShot,gone:koGone,win:koWin,winT:5000,reset:()=>koWinHide(false)});
