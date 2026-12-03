'use strict';
/* ================= Story routes: a path through the academy instead of a square arena =================
   A stage is a route of points (x,z,r). Section k is the stretch pts[k]..pts[k+1]; the hero is held inside a corridor of
   radius r around the route, up to a gate at the end of the current section. Monsters trickle in ahead of the hero along that
   stretch (no wave banners). Clearing the section drops the gate, walking into the next stretch starts its monsters.
   The last point is a round room (the Moss Titan's, in 1-6). NAV is null in survival and menus, so those never touch this file. */
let NAV=null;
const RT_BASE=[[-26,30],[-26,2],[0,2],[0,-26],[26,-26]],
  RT_MAP=[(x,z)=>[x,z],(x,z)=>[-x,z],(x,z)=>[z,-x]],RT_HW=8,RT_ROOM=14,RT_GROUPS={};

const MOSS_ROUTE=[{x:-5,z:30,r:8},{x:0,z:4,r:7},{x:0,z:-23,r:15}];

function routeFor(st){
  if(st.id==='1-6')return{pts:MOSS_ROUTE,n:2,k:0,hold:false,segs:[],gate:null,st,lair:MOSS_ROUTE[2]};
  const n=Math.min(st.waves.length,RT_BASE.length-1),f=RT_MAP[stIdx(st.id)%RT_MAP.length];
  const pts=RT_BASE.slice(0,n+1).map((p,i)=>{const q=f(p[0],p[1]);return{x:q[0],z:q[1],r:i===n?RT_ROOM:RT_HW}});
  return{pts,n,k:0,hold:false,segs:[],gate:null,st};
}
/* capsules the hero may stand in right now: every opened stretch, the current one cut short in front of its gate */
function navRefresh(){
  const N=NAV,k=N.k,P0=N.pts,segs=[];
  for(let j=0;j<=k;j++){
    const a=P0[j],b=P0[j+1];let bx=b.x,bz=b.z,br=N.lair&&j===N.n-1?a.r:b.r;
    if(j===k&&k<N.n-1){const dx=b.x-a.x,dz=b.z-a.z,L=Math.hypot(dx,dz);const off=b.r+1.2;N.gate={x:b.x-dx/L*off,z:b.z-dz/L*off,ux:dx/L,uz:dz/L,ry:Math.atan2(dx,dz),w:b.r+.9,off}}
    if(j===k&&k>=N.n-1)N.gate=null;
    segs.push({ax:a.x,az:a.z,ar:a.r,bx:bx,bz:bz,br:br})}
  N.segs=segs;routeGate();
}
function navClamp(o,m){
  if(!NAV)return;let best=1e9,bx=0,bz=0,br=0;
  for(const s of NAV.segs){
    const dx=s.bx-s.ax,dz=s.bz-s.az,L2=dx*dx+dz*dz||1,t=clamp(((o.x-s.ax)*dx+(o.z-s.az)*dz)/L2),cx=s.ax+dx*t,cz=s.az+dz*t,r=s.ar+(s.br-s.ar)*t,d=Math.hypot(o.x-cx,o.z-cz);
    if(d-r<best){best=d-r;bx=cx;bz=cz;br=r;if(o===P)NAV.near=s}}
  const room=NAV.lair;
  if(room&&NAV.k===NAV.n-1){
    const edge=Math.hypot(o.x-room.x,o.z-room.z)-room.r;
    if(edge<best||NAV.inLair){best=edge;bx=room.x;bz=room.z;br=room.r;if(o===P)NAV.near=NAV.segs[NAV.n-1]}
  }
  if(best+m>0){const dx=o.x-bx,dz=o.z-bz,d=Math.hypot(dx,dz)||1,r=Math.max(1,br-m);o.x=bx+dx/d*r;o.z=bz+dz/d*r}
  const g=NAV.gate;if(g){const s=(o.x-g.x)*g.ux+(o.z-g.z)*g.uz+m;if(s>0){o.x-=g.ux*s;o.z-=g.uz*s}} // the closed gate is a flat plane across the whole path, so there is no gap beside it
}
/* the camera turns so the way forward points up the screen (a little off-axis, like the old 45 degree view) */
function routeYaw(s){return Math.atan2(s.ax-s.bx,s.az-s.bz)+.5}
function routeCam(dt){const s=NAV.near;if(!s)return;const d=((routeYaw(s)-YAW+Math.PI)%(Math.PI*2)+Math.PI*2)%(Math.PI*2)-Math.PI,st=d*(1-Math.exp(-1*dt)),mx=.45*dt;YAW+=Math.max(-mx,Math.min(mx,st))} // slow and smooth: eased, and never faster than about 26 degrees a second
function navPick(from,to,lat){ // a point along the stretch, from..to as a fraction, sideways within lat of the radius
  const s=NAV.segs[NAV.segs.length-1],dx=s.bx-s.ax,dz=s.bz-s.az,L=Math.hypot(dx,dz)||1,u=rnd(from,NAV.gate?Math.min(to,(L-NAV.gate.off-2)/L):to),r=s.ar+(s.br-s.ar)*u,off=rnd(-lat,lat)*r;
  return[s.ax+dx*u-dz/L*off,s.az+dz*u+dx/L*off];
}
function navSpawn(){let p=navPick(.35,1,.75);for(let i=0;i<12;i++){if(Math.hypot(p[0]-P.x,p[1]-P.z)>10)break;p=navPick(.35,1,.75)}return p}
function navRock(){const s=NAV.segs[NAV.segs.length-1],u=rnd(.1,.9),r=s.ar+(s.br-s.ar)*u;return[s.ax+(s.bx-s.ax)*u+rnd(-.6,.6)*r,s.az+(s.bz-s.az)*u+rnd(-.6,.6)*r]}

function routeSet(st){
  if(!NAV||NAV.st!==st){NAV=routeFor(st)}else{NAV.k=0;NAV.hold=false}
  const lair=NAV.lair;
  GU.uLair.value.set(lair?.x??0,lair?.z??0,lair?lair.r+.7:-1);
  NAV.k=0;NAV.hold=false;NAV.inLair=false;ARENA=40;SS.win=null;SS.fin=null;if(camera.fov!==30){camera.fov=30;camera.updateProjectionMatrix()}
  if(window.ENV)for(let i=ENV.h0;i<ENV.f1;i++){const o=ENV.world.children[i];if(o)o.visible=false}
  if(ACAD.g)ACAD.g.visible=false;
  let g=RT_GROUPS[st.id];if(!g){g=RT_GROUPS[st.id]=routeBuild(NAV);scene.add(g)}
  for(const k in RT_GROUPS)RT_GROUPS[k].visible=k===st.id;
  navRefresh();
  const a=NAV.pts[0],b=NAV.pts[1];P.x=a.x;P.z=a.z;P.face=Math.atan2(b.x-a.x,b.z-a.z);
  NAV.near=NAV.segs[0];YAW=routeYaw(NAV.near);camT.set(P.x,0,P.z); // camera starts already on the hero, facing down the path: no swing or glide across the map
  placeRocks(true); // reset() laid rocks for the square arena before the route existed: lay them again inside it
}
/* victory shot: the camera eases in and drifts slowly around the hero while the last shards fall */
function winCam(LK){
  const F=SS.fin,w=SS.win;if(!F&&!w)return;
  const now=performance.now(),ez=x=>x*x*(3-2*x),cl=x=>Math.max(0,Math.min(1,x));
  if(F&&F.e.state!=='dead'&&!SS.end){F.x=F.e.x;F.z=F.e.z}
  const k=(now-(F?F.t0:w.t0))/1000,wi=ez(cl(k/(F&&F.e.finHeld?.4:.7))),hk=F?(w?ez(cl(((now-w.t0)/1000-1.6)/2)):0):1; // focus on the enemy and Kael, then drift back to Kael after the kill
  const fx=F?P.x+(F.x-P.x)*.6*(1-hk):P.x,fz=F?P.z+(F.z-P.z)*.6*(1-hk):P.z,dist=F?Math.hypot(F.x-P.x,F.z-P.z):0; // look mostly at the enemy; stay back far enough that Kael never fills the screen
  const side=F&&F.e.finHeld?Math.atan2(F.x-P.x,F.z-P.z)+Math.PI*.4:YAW; // the held last hit is filmed from the side, so the hero never covers it
  const cx=fx,cz=fz,a=side+Math.min(k,7)*.2,r=9.5+dist*.5-1.2*Math.min(1,k/3),h=2.8+.4*Math.min(1,k/3);
  camera.position.lerp(new THREE.Vector3(cx+Math.sin(a)*r,h,cz+Math.cos(a)*r),wi);LK.lerp(new THREE.Vector3(cx,1.4,cz),wi);
  const f=30+2*wi;if(Math.abs(camera.fov-f)>.01){camera.fov=f;camera.updateProjectionMatrix()}
}
function routeOff(){GU.uLair.value.z=-1;if(typeof SS!=='undefined')SS.win=null;SS.fin=null;if(camera.fov!==30){camera.fov=30;camera.updateProjectionMatrix()}

  if(!NAV&&ARENA===20)return;NAV=null;ARENA=20;YAW=Math.PI/4;
  for(const k in RT_GROUPS)RT_GROUPS[k].visible=false;
  if(RT_GATE){RT_GATE.visible=false;RT_OUT.visible=false}
  if(window.ENV)for(let i=ENV.h1;i<ENV.f1;i++){const o=ENV.world.children[i];if(o)o.visible=true}
}
/* called when the section is cleared: open the next stretch and wait for the hero to walk into it */
function routeNext(){
  const N=NAV,old=N.gate;routeGateOut();N.k=Math.min(SS.i,N.n-1);navRefresh();N.passed=old;N.since=G.time;G.wnext=null;
  if(SS.i<N.n){N.hold=true;G.wq=G.wl=G.wsp=0}else storyWave(false);
}
function routeTick(){
  gateAnim();const N=NAV;if(!N||!N.hold)return;const a=N.pts[N.k],g=N.passed;
  if(N.lair){
    if(Math.hypot(P.x-N.lair.x,P.z-N.lair.z)<=N.lair.r-2){
      N.inLair=true;N.hold=false;storyWave(false);
    }
    return;
  }
  /* the next section must start however he gets there. The old gate spans the whole path, so crossing its line cannot be missed
     (a spot near the corner could be: cutting inside it skipped the titan). Last resort: it starts by itself after 8 seconds. */
  if((g&&(P.x-g.x)*g.ux+(P.z-g.z)*g.uz>0)||Math.hypot(P.x-a.x,P.z-a.z)<11.5||G.time-N.since>8){N.hold=false;storyWave(false)}
}

let RT_GATE=null,RT_OUT=null,RT_LAST=null;
function gateMake(){ // the hero shield's look as a wall: a faceted pane (jittered triangles), additive blue glow and light facet edges
  const W=8.9,geo=new THREE.PlaneGeometry(W*2,5,8,3),pos=geo.attributes.position;
  for(let i=0;i<pos.count;i++){const x=pos.getX(i),y=pos.getY(i),edge=Math.abs(x)>=W-.01||Math.abs(y)>=2.49;
    if(!edge){pos.setX(i,x+Math.sin(i*12.9)*.55);pos.setY(i,y+Math.sin(i*7.3)*.5)}pos.setZ(i,Math.sin(i*4.1)*.2)}
  geo.translate(0,2.5,0);
  const a=new THREE.MeshBasicMaterial({color:0x7ec4ff,transparent:true,opacity:.42,blending:THREE.AdditiveBlending,depthWrite:false,side:THREE.DoubleSide}),
    b=new THREE.LineBasicMaterial({color:0xcfe9ff,transparent:true,opacity:.85,depthWrite:false}),g=new THREE.Group();
  g.add(new THREE.Mesh(geo,a),new THREE.LineSegments(new THREE.WireframeGeometry(geo),b));g.userData={mats:[a,b],base:[.42,.85],t0:0};g.visible=false;scene.add(g);return g;
}
const gateFade=(g,k)=>{g.userData.mats.forEach((m,i)=>m.opacity=g.userData.base[i]*k)};
function routeGate(){
  if(!RT_GATE){RT_GATE=gateMake();RT_OUT=gateMake()}
  const g=NAV&&NAV.gate;RT_GATE.visible=!!g;if(!g){RT_LAST=null;return}
  RT_GATE.position.set(g.x,0,g.z);RT_GATE.rotation.y=g.ry;
  if(RT_LAST!==g){RT_LAST=g;RT_GATE.userData.t0=performance.now();gateFade(RT_GATE,0)} // a new gate fades in
}
/* the cleared gate melts away: it fades and sinks, then goes */
function routeGateOut(){
  if(!RT_GATE||!RT_GATE.visible)return;
  RT_OUT.position.copy(RT_GATE.position);RT_OUT.rotation.copy(RT_GATE.rotation);RT_OUT.scale.set(1,1,1);gateFade(RT_OUT,1);RT_OUT.visible=true;RT_OUT.userData.t0=performance.now();
}
function gateAnim(){
  if(!RT_GATE)return;const now=performance.now(),e=k=>k*k*(3-2*k);
  if(RT_OUT.visible){const k=Math.min(1,(now-RT_OUT.userData.t0)/1200),v=e(k);gateFade(RT_OUT,1-v);RT_OUT.scale.y=1-.9*v;if(k>=1)RT_OUT.visible=false}
  if(RT_GATE.visible){const k=Math.min(1,(now-RT_GATE.userData.t0)/900);gateFade(RT_GATE,e(k))}
}

/* ---- the academy along the route: low wall on both sides, halls and towers behind it, a stone path down the middle ---- */
function routeBuild(N){
  const Y=new THREE.Vector3(0,1,0),ONE=new THREE.Vector3(1,1,1),W=.14,pts=N.pts;
  const mats={stone:gemMat('#f1e4c4','#b9a07a',.35),stoneD:gemMat('#d9c7a0','#9c855f',.3),roof:gemMat('#eb9a80','#a9503f',.5),trim:gemMat('#d9bc8c','#9a7f55',.35),dark:gemMat('#6f5b4b','#3a2e26',.15),
    gold:gemMat('#fbd36f','#b9801e',1),teal:gemMat('#74cdb9','#2f7d70',.35),rose:gemMat('#f3a0ab','#b04a60',.35),path:gemMat('#c9b68a','#9e8b62',.1)};
  const fill={},out=[],M=new THREE.Matrix4(),Q=new THREE.Quaternion();let sd=stIdx(N.st.id)*7+13;const rr=()=>{sd=(sd*16807)%2147483647;return sd/2147483647};
  const put=(m,geo,og,x,y,z,ry=0)=>{M.compose(new THREE.Vector3(x,y,z),Q.setFromAxisAngle(Y,ry),ONE);(fill[m]=fill[m]||[]).push(geo.applyMatrix4(M));if(og)out.push(og.applyMatrix4(M))};
  const box=(m,w,h,d,x,y,z,ry=0,ol=true)=>put(m,new THREE.BoxGeometry(w,h,d),ol&&new THREE.BoxGeometry(w+2*W,h+2*W,d+2*W),x,y+h/2,z,ry);
  const cyl=(m,r,h,x,y,z,seg=10)=>put(m,new THREE.CylinderGeometry(r,r,h,seg),new THREE.CylinderGeometry(r+W,r+W,h+2*W,seg),x,y+h/2,z);
  const cone=(m,r,h,x,y,z,seg=10,ry=0)=>put(m,new THREE.ConeGeometry(r,h,seg),new THREE.ConeGeometry(r+W*1.5,h+W*2.4,seg),x,y+h/2,z,ry);
  const dome=(m,r,x,y,z)=>put(m,new THREE.SphereGeometry(r,18,9,0,Math.PI*2,0,Math.PI/2),new THREE.SphereGeometry(r+W,18,9,0,Math.PI*2,0,Math.PI/2),x,y,z);
  const near=(x,z)=>{let best=1e9,cx=0,cz=0;for(let i=0;i<pts.length-1;i++){const a=pts[i],b=pts[i+1],dx=b.x-a.x,dz=b.z-a.z,t=clamp(((x-a.x)*dx+(z-a.z)*dz)/(dx*dx+dz*dz)),px=a.x+dx*t,pz=a.z+dz*t,r=a.r+(b.r-a.r)*t,e=Math.hypot(x-px,z-pz)-r;if(e<best){best=e;cx=px;cz=pz}}return{e:best,x:cx,z:cz}};
  if(N.lair){
    buildMossLair(N,{put,box,cyl,mats,rr});
  }else{
  // the wall: samples along both sides of every stretch and around every end, kept only where no other part of the route is inside
  let wn=0;const wall=(x,z,tx,tz)=>{if(near(x,z).e<.6)return;const ry=Math.atan2(-tz,tx);box('stone',3.7,1.5,1.1,x,0,z,ry);box('stoneD',3.2,.4,.8,x,1.5,z,ry,false);
    if(wn++%3===0){box('trim',1.6,2.6,1.6,x,0,z);cone('gold',.5,.8,x,2.6,z,4,Math.PI/4)}};
  for(let i=0;i<pts.length-1;i++){const a=pts[i],b=pts[i+1],dx=b.x-a.x,dz=b.z-a.z,L=Math.hypot(dx,dz),ux=dx/L,uz=dz/L;
    for(let d=1.8;d<L;d+=3.6){const r=a.r+(b.r-a.r)*d/L,x=a.x+ux*d,z=a.z+uz*d;for(const s of[-1,1])wall(x-uz*s*(r+.9),z+ux*s*(r+.9),ux,uz)}}
  for(const p of pts){const R=p.r+.9,n=Math.ceil(Math.PI*2*R/3.6);for(let i=0;i<n;i++){const a=i/n*Math.PI*2;wall(p.x+Math.cos(a)*R,p.z+Math.sin(a)*R,-Math.sin(a),Math.cos(a))}}
  // a hall: body, pyramid roof, windows, door facing the path, banners
  const hall=(x,z,w,d,h,ry)=>{const c=Math.cos(ry),s=Math.sin(ry),at=(lx,lz)=>[x+lx*c+lz*s,z-lx*s+lz*c];
    box('stone',w,h,d,x,0,z,ry);cone('roof',Math.hypot(w,d)/2*.98,h*.42,x,h,z,4,ry+Math.PI/4);box('trim',w+.8,.6,d+.8,x,h-.2,z,ry);
    const nW=Math.max(2,Math.floor(w/4));for(let i=0;i<nW;i++){const p=at((i-(nW-1)/2)*(w/nW),d/2+.01);box('dark',1.3,2.2,.2,p[0],h*.42,p[1],ry,false);box('dark',1.3,2.2,.2,p[0],h*.74,p[1],ry,false)}
    const p0=at(0,d/2+.1);box('dark',2.2,3.2,.3,p0[0],0,p0[1],ry,false);
    for(const sx of[-1,1]){const p=at(sx*w*.34,d/2+.3);box(sx>0?'teal':'rose',.9,3.4,.12,p[0],h*.5,p[1],ry,false)}};
  const tower=(x,z,r=2.6,h=14)=>{cyl('stone',r,h,x,0,z);cyl('trim',r+.5,.7,x,h-.4,z);cone('roof',r+.9,h*.36,x,h,z);cone('gold',.35,1.2,x,h+h*.36,z,6);
    for(let i=0;i<3;i++){const a=i*2.09+.5;box('dark',.7,1.9,.7,x+Math.cos(a)*(r+.02),3+i*3.6,z+Math.sin(a)*(r+.02),-a,false)}};
  const facing=(x,z)=>{const q=near(x,z);return Math.atan2(q.x-x,q.z-z)};
  for(let i=0;i<pts.length-1;i++){const a=pts[i],b=pts[i+1],dx=b.x-a.x,dz=b.z-a.z,L=Math.hypot(dx,dz),ux=dx/L,uz=dz/L;
    for(let d=8;d<L-4;d+=15)for(const s of[-1,1]){const r=a.r+(b.r-a.r)*d/L,off=r+10+rr()*3,x=a.x+ux*d-uz*s*off,z=a.z+uz*d+ux*s*off;
      if(near(x,z).e<9)continue;if(rr()<.35)tower(x,z,2.4+rr()*.4,11+rr()*4);else hall(x,z,11+rr()*5,7,6+rr()*3,facing(x,z))}}
  // a tower at every bend, and the crown hall's dome behind the last room
  for(let i=0;i<pts.length;i++){const p=pts[i],a=pts[Math.max(0,i-1)],b=pts[Math.min(pts.length-1,i+1)];let vx=2*p.x-a.x-b.x,vz=2*p.z-a.z-b.z;
    if(i===0){vx=a.x-b.x;vz=a.z-b.z}if(i===pts.length-1){vx=b.x-a.x;vz=b.z-a.z}const L=Math.hypot(vx,vz)||1,x=p.x+vx/L*(p.r+7),z=p.z+vz/L*(p.r+7);
    if(near(x,z).e>4){if(i===pts.length-1){box('stone',14,6,14,x,0,z);dome('gold',7.2,x,6,z);cone('gold',.6,2,x,13.1,z,6)}else tower(x,z,2.6,13)}}
  // worn stone path down the middle
  for(let i=0;i<pts.length-1;i++){const a=pts[i],b=pts[i+1],dx=b.x-a.x,dz=b.z-a.z,L=Math.hypot(dx,dz),ry=Math.atan2(-dz,dx);
    for(let d=0;d<L;d+=2.2)box('path',1.6+rr()*.3,.06,1.2+rr()*.3,a.x+dx/L*d+(rr()-.5)*.6,0,a.z+dz/L*d+(rr()-.5)*.6,ry+rr()*.2,false)}
  }
  const g=new THREE.Group();
  for(const k in fill){const m=new THREE.Mesh(mergeGeometries(fill[k].map(q=>q.index?q.toNonIndexed():q),false),mats[k]);m.castShadow=k!=='path'&&k!=='lairFloor'&&k!=='inlay';m.receiveShadow=true;g.add(m)}
  g.add(new THREE.Mesh(mergeGeometries(out.map(q=>q.index?q.toNonIndexed():q),false),new THREE.MeshBasicMaterial({color:0x1c1315,side:THREE.BackSide})));
  return g;
}

/* Academy masonry gives way to stone rings, exposed roots and nature gems. The walkable surface stays at combat height. */
function buildMossLair(N,{put,box,cyl,mats,rr}){
  const [start,turn,room]=N.pts;
  const {x,z,r}=room;
  Object.assign(mats,{
    lairFloor:gemMat('#929578','#535b46',.12),
    ruin:gemMat('#acb58a','#535f42',.25),
    moss:gemMat('#a0bd54','#415826',.3),
    root:gemMat('#846c4b','#463724',.15),
    nature:gemMat(EL.nature.blade[0],EL.nature.blade[1],.55),
    inlay:gemMat('#d9c287','#8b7446',.25)
  });
  const ring=(radius,width,y)=>{
    put('inlay',new THREE.RingGeometry(radius-width,radius,48).rotateX(-Math.PI/2),null,x,y,z);
  };
  put('lairFloor',new THREE.CircleGeometry(r+.7,48).rotateX(-Math.PI/2),null,x,.035,z);
  ring(r-.35,.35,.045);ring(r-1.2,.12,.045);ring(5.5,.16,.045);
  for(let i=0;i<24;i++){
    const a=i*Math.PI/12,px=x+Math.sin(a)*(r+.8),pz=z+Math.cos(a)*(r+.8);
    if(Math.cos(a)>0&&Math.abs(px-x)<turn.r+1)continue;
    const h=.55+rr()*.5;
    box('ruin',3.8,h,1.4,px,0,pz,a);
    box('moss',3.6,.22,1.44,px,h,pz,a,false);
    if(i%3===0){
      const height=2.4+rr()*2.3;
      cyl('ruin',.83,height,px,0,pz,6);
      cyl('moss',.93,.35,px,height,pz,6);
      const gx=px+Math.sin(a)*1.1,gz=pz+Math.cos(a)*1.1;
      put('nature',new THREE.OctahedronGeometry(1).scale(.64,1.8,.64),null,gx,2.15,gz,a);
    }
  }
  for(const [a,b] of [[start,turn],[turn,room]]){
    const dx=b.x-a.x,dz=b.z-a.z,len=Math.hypot(dx,dz),ux=dx/len,uz=dz/len,ry=Math.atan2(ux,uz);
    for(let d=0;d<len-(b===room?r-1:0);d+=2.4){
      const px=a.x+ux*d,pz=a.z+uz*d;
      box('path',b===room?5.4:3.2,.045,1.95,px,0,pz,ry,false);
      for(const side of [-1,1]){
        const sx=px-uz*side*(a.r+1.3),sz=pz+ux*side*(a.r+1.3);
        if(Math.hypot(sx-x,sz-z)<r+2.5)continue;
        const h=(b===room?1.4:.65)+rr()*.9;
        box(b===room?'ruin':'stone',1.7,h,2.23,sx,0,sz,ry);
        if(b===room)box('moss',1.8,.23,2.25,sx,h,sz,ry,false);
      }
    }
  }
  for(const side of [-1,1]){
    // Keep the foreground low so the approach and the Titan stay visible from the gameplay camera.
    for(let i=0;i<6;i++){
      const px=x+side*(r+4+i*.8),pz=z+5-i*3.6,h=2.4+i*.56;
      put('root',new THREE.CylinderGeometry(.25,.8,h,5).rotateZ(side*.5),null,px,h*.41,pz);
      put('moss',new THREE.DodecahedronGeometry(1).scale(1.5,.6,1.2),null,px,h*.68,pz);
    }
    for(let i=0;i<4;i++){
      const px=x+side*(5+i*3.3),pz=z-r-4-rr()*3,h=2.8+rr()*4.6;
      put('nature',new THREE.OctahedronGeometry(1).scale(1.05,h*.55,1.2).rotateZ(side*.16),null,px,h*.43,pz,i*.6);
    }
  }
}
