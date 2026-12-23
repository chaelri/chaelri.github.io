'use strict';
/* Koa wears a sunburst crown and forge gauntlets. Iris has a flight cap,
   a single targeting lens and a shoulder rifle with a split crystal barrel. */
function dressKI(h,cls){
  const iris=cls==='iris',list=[],g=h2Geo(),{neck,spine,hips,arms,legs,elbows}=h.parts;
  h.hip0=hips.position.y;
  const dark=iris?hlM('#346177','#08172d',.8):hlM('#71363a','#220e1d',.8),
    gem=iris?hlM('#64f5d0','#08796c',1.3):hlM('#ff7040','#b42110',1.3),
    trim=iris?hlM('#e5ffff','#7395b6',1.2):hlM('#ffcf64','#a44d10',1.2),
    light=iris?hlM('#eaffff','#49ffe1',.6):hlM('#fff8c4','#ffb128',.6);
  const put=(p,geo,m,pos,scale,rot,ink=.065)=>hlPut(list,p,geo,m,pos,rot,scale,ink);
  put(neck,gemGeo([[0,-.08],[.46,-.04],[.6,.26],[.61,.57],[.45,.86],[0,.98]],10),iris?trim:gem);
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
  if(iris){
    put(neck,g.drum,gem,[0,.75,-.08],[.72,.29,.68],[0,0,-.18]);
    put(neck,g.box,dark,[0,.65,.55],[1.04,.09,.55],[.08,0,0]);
    put(neck,g.drum,gem,[.23,.39,.65],[.21,.14,.21],[Math.PI/2,0,0]);
    put(neck,g.drum,light,[.23,.39,.73],[.14,.04,.14],[Math.PI/2,0,0],0);
    for(let i=0;i<3;i++)put(neck,g.shard,i===1?trim:gem,[-.52,.94,-.18-i*.12],[.12,.39-i*.044,.12],[-.48-i*.38,0,.38]);
    hlCloth(list,spine,{at:[0,.9,-.49],w0:.8,w1:1.18,len:1.3,rows:7,cols:4,mat:gem,wave:.13,back:.22,lift:.78,off:.18,cut:u=>.26*u,ink:.07});
    const r=h.parts.irisGun=hlGroup(elbows[1],[0,HAND,0]);
    put(r,g.box,dark,[0,.12,.31],[.31,.32,1.47]);
    put(r,g.box,trim,[0,.13,.92],[.38,.4,.54]);
    put(r,g.drum,dark,[0,.13,1.44],[.12,1,.12],[Math.PI/2,0,0]);
    for(const s of [-1,1])put(r,g.shard,gem,[s*.16,.14,1.63],[.105,.66,.13],[Math.PI/2,0,0]);
    put(r,g.drum,gem,[0,.43,.35],[.15,.62,.15],[Math.PI/2,0,0]);
    put(r,g.drum,light,[0,.43,.68],[.11,.06,.11],[Math.PI/2,0,0]);
    put(r,g.box,gem,[0,-.16,.39],[.2,.37,.22],[.24,0,0]);
  }else{
    for(let i=-4;i<=4;i++){const a=i*.47;
      put(neck,g.shard,i%2?gem:trim,[.65*Math.sin(a),.41+.65*Math.cos(a),-.22],[.21,.52-.04*Math.abs(i),.23],[-.38,0,-a])}
    put(neck,g.shard,trim,[0,.76,.49],[.21,.27,.11],[-.3,0,0]);
    for(const [i,e] of elbows.entries()){
      put(e,g.block,gem,[0,HAND-.06,0],[1.06,.81,1.04]);
      put(e,g.drum,trim,[0,HAND+.22,0],[.4,.16,.4]);
      for(let j=-1;j<=1;j++)put(e,g.shard,trim,[j*.21,HAND-.39,0],[.13,.19,.24]);
      put(e,g.shard,light,[i?.4:-.4,HAND-.06,0],[.12,.23,.22]);
      hlCloth(list,hips,{at:[i?.28:-.28,.16,-.37],w0:.22,w1:.33,len:.74,rows:5,cols:1,mat:gem,wave:.12,back:.18,lift:.72,side:i?.64:-.64,off:.2,cut:u=>.11*u,ink:.06});
    }
  }
  kiPose(h,{k:'idle'},cls);return list
}
function kiPose(h,s,cls){
  const {arms:A,elbows:E,spine,neck,hips,air,knees,legs,irisGun}=h.parts,t=s.t||0,k=s.k,ult=k==='ult',idle=k==='idle',clock=s.clock||0;
  const pulse=(at,w,r)=>easeOut(clamp((t-at+w)/w))*(1-ease(clamp((t-at)/r)));
  air.position.y=0;
  if(cls==='iris'){
    const aim=idle?.28:ult?pulse(1.24,1.24,.72):1;
    const kick=idle?0:ult?pulse(1.32,.08,.47):k==='salvo'?pulse(.19,.04,.15)+pulse(.43,.04,.19):pulse(.19,.05,.23);
    const pitch=.42*(1-aim)-kick*(ult?.54:.2);
    spine.rotation.set(.1*aim-.17*kick,-.36,0);neck.rotation.set(-.08,.34,-.12*aim);
    A[1].rotation.set(-.7+.35*kick,0,-.17);E[1].rotation.set(-.86,0,0);
    irisGun.rotation.set(1.56+pitch-.35*kick,.38,.04);
    A[0].rotation.set(-1.18+.3*kick,0,.56);E[0].rotation.set(-.46,0,0);
    if(k==='kickshot')air.position.y=.46*pulse(.31,.16,.26);
    if(ult){hips.position.y=h.hip0-.34*aim;legs[0].rotation.x=-1.1*aim;knees[0].rotation.x=1.34*aim;knees[1].rotation.x=.95*aim}
    return
  }
  const rise=k==='upper',side=s.n===1?0:1,hit=idle?0:ult?pulse(1.32,.25,.6):rise?pulse(.26,.2,.32):pulse(k==='rushfist'?.31:.14,.13,.22);
  const wind=ult?pulse(.7,.7,.55):rise?pulse(.09,.09,.16):0;
  for(let i=0;i<2;i++){
    const f=i===side?hit:0,sign=i?1:-1;
    A[i].rotation.set(-.53-(rise?1.85:1.03)*f+.86*wind,0,sign*(.36-.58*f+.66*wind));
    E[i].rotation.set(-1.48+1.39*f,0,0)
  }
  spine.rotation.set(.15+.35*wind+(rise?-.46:.2)*hit,(side?1:-1)*(.65*hit-.42*wind),0);
  neck.rotation.x=-spine.rotation.x*.75;
  if(!s.moving||!idle){hips.position.y=h.hip0-.1-.17*wind+.035*Math.sin(clock*6);legs[0].rotation.x=-.46;knees[0].rotation.x=.64;knees[1].rotation.x=.32}
  if(rise)air.position.y=.7*hit;
  if(ult){hips.rotation.y=Math.PI*4*ease(clamp((t-.54)/.74));air.position.y=1.36*Math.sin(Math.PI*clamp((t-.54)/.78))}
}
