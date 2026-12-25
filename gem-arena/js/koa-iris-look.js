'use strict';
/* Iris: a flight cap, a single targeting lens and a shoulder rifle with a split crystal barrel. Koa is in js/koa.js. */
function dressKI(h,cls){
  if(cls==='vex'||cls==='lumi')return dressWing(h,cls);
  if(cls==='kiln')return dressKiln(h);
  if(cls==='koa')return dressKoa(h);
  const list=[],g=h2Geo(),{neck,spine,hips,arms,legs,elbows}=h.parts;
  if(h.hip0==null)h.hip0=hips.position.y;
  const dark=hlM('#346177','#08172d',.8),
    gem=hlM('#64f5d0','#08796c',1.3),
    trim=hlM('#e5ffff','#7395b6',1.2),
    light=hlM('#eaffff','#49ffe1',.6);
  const put=(p,geo,m,pos,scale,rot,ink=.065)=>hlPut(list,p,geo,m,pos,rot,scale,ink);
  put(neck,gemGeo([[0,-.08],[.46,-.04],[.6,.26],[.61,.57],[.45,.86],[0,.98]],10),trim);
  put(neck,g.box,dark,[0,.39,.51],[.92,.34,.19]);
  for(const s of [-1,1]){
    put(neck,g.shard,light,[s*.21,.4,.62],[.14,.065,.06],[0,0,s*.27],0);
    put(neck,g.drum,trim,[s*.59,.39,0],[.21,.14,.21],[0,0,Math.PI/2]);
    put(spine,g.shard,trim,[s*.25,.65,.49],[.09,.35,.09],[0,0,-s*.91]);
    const a=arms[s>0?1:0],l=legs[s>0?1:0],j=l.userData.lower;
    hlArm(list,a,dark,trim);
    put(a,g.block,gem,[s*.06,.03,0],[.79,.46,.78],[0,0,-s*.32]);
    put(j,g.block,dark,[0,-l.userData.lowerLen+.13,.08],[.59,.38,.82]);
    put(j,g.drum,trim,[0,-l.userData.lowerLen+.31,0],[.24,.09,.24]);
  }
  put(spine,gemGeo([[.46,.3],[.58,.78],[.38,1],[0,1.06]],8),dark);
  put(spine,g.shard,light,[0,.58,.59],[.14,.19,.08]);
  put(hips,g.drum,gem,[0,.12,0],[.51,.16,.51]);
  put(neck,g.drum,gem,[0,.75,-.08],[.72,.29,.68],[0,0,-.18]);
  put(neck,g.box,dark,[0,.65,.55],[1.04,.09,.55],[.08,0,0]);
  put(neck,g.drum,gem,[.23,.39,.65],[.21,.14,.21],[Math.PI/2,0,0]);
  put(neck,g.drum,light,[.23,.39,.73],[.14,.04,.14],[Math.PI/2,0,0],0);
  for(let i=0;i<3;i++)put(neck,g.shard,i===1?trim:gem,[-.52,.94,-.18-i*.12],[.12,.39-i*.044,.12],[-.48-i*.38,0,.38]);
  hlCloth(list,spine,{at:[0,.9,-.49],w0:.8,w1:1.18,len:1.3,rows:7,cols:4,mat:gem,wave:.13,back:.22,lift:.78,off:.18,cut:u=>.26*u,ink:.07});
  const r=h.parts.irisGun=hlGroup(elbows[1],[0,HAND,0]);
  put(r,g.box,dark,[0,.12,.31],[.31,.32,1.47]);
  put(r,gemGeo([[0,0],[.2,.02],[.27,.18],[.24,.5],[.15,.72],[0,.74]],7),trim,[0,.13,.6],[1,1,1],[Math.PI/2,0,0]);
  [['#ff9dbf','#c22e6c'],['#ffe08a','#c98a10'],['#c6aeff','#6238c4']].forEach(([a,b],i)=>put(r,g.shard,hlM(a,b,1.1),[0,.41-.045*i,.8+i*.2],[.075,.085,.095],[0,0,0],.04));
  put(r,g.drum,dark,[0,.13,1.44],[.12,1,.12],[Math.PI/2,0,0]);
  for(const s of [-1,1])put(r,g.shard,gem,[s*.16,.14,1.63],[.105,.66,.13],[Math.PI/2,0,0]);
  put(r,g.drum,gem,[0,.43,.35],[.15,.62,.15],[Math.PI/2,0,0]);
  put(r,g.drum,light,[0,.43,.68],[.11,.06,.11],[Math.PI/2,0,0]);
  put(r,g.box,gem,[0,-.16,.39],[.2,.37,.22],[.24,0,0]);
  kiPose(h,{k:'idle'},cls);return list
}
function kiPose(h,s,cls){
  if(cls==='vex'||cls==='lumi')return wingPose(h,s,cls);
  if(cls==='kiln')return kilnPose(h,s);
  if(cls==='koa'){koPose(h,s);return}
  const {arms:A,elbows:E,spine,neck,hips,air,knees,legs,irisGun}=h.parts,t=s.t||0,k=s.k,ult=k==='ult',idle=k==='idle',clock=s.clock||0;
  const pulse=(at,w,r)=>easeOut(clamp((t-at+w)/w))*(1-ease(clamp((t-at)/r)));
  air.position.y=0;
  const aim=idle?.28:ult?pulse(1.24,1.24,.72):1;
  const kick=idle?0:ult?pulse(1.32,.08,.47):k==='salvo'?pulse(.19,.04,.15)+pulse(.43,.04,.19):pulse(.19,.05,.23);
  const pitch=(idle?(s.moving?-.1:-.62):.42*(1-aim))-kick*(ult?.54:.2);
  spine.rotation.set(.1*aim-.17*kick,-.36,0);neck.rotation.set(-.08,.34,-.12*aim);
  A[1].rotation.set(-.7+.35*kick,0,-.17);E[1].rotation.set(-.86,0,0);
  irisGun.rotation.set(1.56+pitch-.35*kick,.38,.04);
  A[0].rotation.set(-1.18+.3*kick,0,.56);E[0].rotation.set(-.46,0,0);
  if(k==='kickshot')air.position.y=.46*pulse(.31,.16,.26);
  if(ult){hips.position.y=h.hip0-.34*aim;legs[0].rotation.x=-1.1*aim;knees[0].rotation.x=1.34*aim;knees[1].rotation.x=.95*aim}
}
