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

const MOSS_ENTRY_Z=MOSS_ROUTE[2].z+Math.sqrt(MOSS_ROUTE[2].r**2-MOSS_ROUTE[1].r**2);
function routeEdge(s,x,z){
  const dx=s.bx-s.ax,dz=s.bz-s.az,t=clamp(((x-s.ax)*dx+(z-s.az)*dz)/(dx*dx+dz*dz||1));
  const cx=s.ax+dx*t,cz=s.az+dz*t,r=s.ar+(s.br-s.ar)*t;
  return {cx,cz,r,edge:Math.hypot(x-cx,z-cz)-r};
}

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
    const {cx,cz,r,edge}=routeEdge(s,o.x,o.z);
    if(edge<best){best=edge;bx=cx;bz=cz;br=r;if(o===P)NAV.near=s}}
  const room=NAV.lair;
  if(room&&NAV.k===NAV.n-1){
    const edge=Math.hypot(o.x-room.x,o.z-room.z)-room.r;
    if(edge<best||NAV.inLair){best=edge;bx=room.x;bz=room.z;br=room.r;if(o===P)NAV.near=NAV.segs[NAV.n-1]}
  }
  if(best+m>0){const dx=o.x-bx,dz=o.z-bz,d=Math.hypot(dx,dz)||1,r=Math.max(1,br-m);o.x=bx+dx/d*r;o.z=bz+dz/d*r}
  const g=NAV.gate;if(g&&!g.seal){const s=(o.x-g.x)*g.ux+(o.z-g.z)*g.uz+m;if(s>0){o.x-=g.ux*s;o.z-=g.uz*s}} // the closed gate is a flat plane across the whole path, so there is no gap beside it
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
  if(lair){
    const [start,turn]=NAV.pts;
    GU.uMossStart.value.set(start.x,start.z,start.r);
    GU.uMossTurn.value.set(turn.x,turn.z,turn.r);
  }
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

  if(!NAV&&ARENA===ARENA0)return;NAV=null;ARENA=ARENA0;YAW=Math.PI/4;
  for(const k in RT_GROUPS)RT_GROUPS[k].visible=false;
  if(RT_GATE){RT_GATE.visible=false;RT_OUT.visible=false}
  if(RT_SEAL)RT_SEAL.visible=false;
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
      N.inLair=true;N.hold=false;
      N.gate={x:N.lair.x,z:MOSS_ENTRY_Z,ry:0,seal:true};
      routeGate();storyWave(false);
    }
    return;
  }
  /* the next section must start however he gets there. The old gate spans the whole path, so crossing its line cannot be missed
     (a spot near the corner could be: cutting inside it skipped the titan). Last resort: it starts by itself after 8 seconds. */
  if((g&&(P.x-g.x)*g.ux+(P.z-g.z)*g.uz>0)||Math.hypot(P.x-a.x,P.z-a.z)<11.5||G.time-N.since>8){N.hold=false;storyWave(false)}
}

let RT_GATE=null,RT_OUT=null,RT_SEAL=null,RT_LAST=null;
function gateMake(curved=false){ // the hero shield's look as a wall: a faceted pane (jittered triangles), additive blue glow and light facet edges
  const W=8.9,geo=new THREE.PlaneGeometry(W*2,5,8,3),pos=geo.attributes.position;
  for(let i=0;i<pos.count;i++){const x=pos.getX(i),y=pos.getY(i),edge=Math.abs(x)>=W-.01||Math.abs(y)>=2.49;
    if(!edge){pos.setX(i,x+Math.sin(i*12.9)*.55);pos.setY(i,y+Math.sin(i*7.3)*.5)}pos.setZ(i,Math.sin(i*4.1)*.2)}
  if(curved){
    const room=MOSS_ROUTE[2],width=MOSS_ROUTE[1].r,halfAngle=Math.asin(width/room.r);
    for(let i=0;i<pos.count;i++){
      const angle=pos.getX(i)/W*halfAngle,radius=room.r+pos.getZ(i)*.35;
      pos.setX(i,Math.sin(angle)*radius);
      pos.setZ(i,Math.cos(angle)*radius+room.z-MOSS_ENTRY_Z);
    }
  }
  geo.translate(0,2.5,0);
  const a=new THREE.MeshBasicMaterial({color:0x7ec4ff,transparent:true,opacity:.42,blending:THREE.AdditiveBlending,depthWrite:false,side:THREE.DoubleSide}),
    b=new THREE.LineBasicMaterial({color:0xcfe9ff,transparent:true,opacity:.85,depthWrite:false}),g=new THREE.Group();
  g.add(new THREE.Mesh(geo,a),new THREE.LineSegments(new THREE.WireframeGeometry(geo),b));g.userData={mats:[a,b],base:[.42,.85],t0:0};g.visible=false;scene.add(g);return g;
}
const gateFade=(g,k)=>{g.userData.mats.forEach((m,i)=>m.opacity=g.userData.base[i]*k)};
function routeGate(){
  if(!RT_GATE){RT_GATE=gateMake();RT_OUT=gateMake()}
  const g=NAV&&NAV.gate;
  if(g?.seal&&!RT_SEAL)RT_SEAL=gateMake(true);
  const active=g?.seal?RT_SEAL:RT_GATE;
  RT_GATE.visible=!!g&&!g.seal;if(RT_SEAL)RT_SEAL.visible=!!g?.seal;
  if(!g){RT_LAST=null;return}
  active.position.set(g.x,0,g.z);active.rotation.y=g.ry;
  active.userData.mats[0].color.setHex(g.seal?0xff3650:0x7ec4ff);
  active.userData.mats[1].color.setHex(g.seal?0xffa1a8:0xcfe9ff);
  if(RT_LAST!==g){RT_LAST=g;active.userData.t0=performance.now();gateFade(active,0)}
}
/* the cleared gate melts away: it fades and sinks, then goes */
function routeGateOut(){
  if(!RT_GATE||!RT_GATE.visible)return;
  RT_OUT.position.copy(RT_GATE.position);RT_OUT.rotation.copy(RT_GATE.rotation);RT_OUT.scale.copy(RT_GATE.scale);RT_OUT.userData.mats.forEach((m,i)=>m.color.copy(RT_GATE.userData.mats[i].color));gateFade(RT_OUT,1);RT_OUT.visible=true;RT_OUT.userData.t0=performance.now();
}
function gateAnim(){
  if(!RT_GATE)return;const now=performance.now(),e=k=>k*k*(3-2*k);
  if(RT_OUT.visible){const k=Math.min(1,(now-RT_OUT.userData.t0)/1200),v=e(k);gateFade(RT_OUT,1-v);RT_OUT.scale.y=1-.9*v;if(k>=1)RT_OUT.visible=false}
  for(const gate of [RT_GATE,RT_SEAL])if(gate?.visible){const k=Math.min(1,(now-gate.userData.t0)/900);gateFade(gate,e(k))}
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
  for(const k in fill){const m=new THREE.Mesh(mergeGeometries(fill[k].map(q=>q.index?q.toNonIndexed():q),false),mats[k]);m.castShadow=k!=='path'&&k!=='lairFloor'&&k!=='inlay'&&!k.startsWith('slate');m.receiveShadow=true;g.add(m)}
  g.add(new THREE.Mesh(mergeGeometries(out.map(q=>q.index?q.toNonIndexed():q),false),new THREE.MeshBasicMaterial({color:0x1c1315,side:THREE.BackSide})));
  if(N.lair)ENV.mossFoliage(g,N.pts);
  return g;
}

/* Follow the same capsule and room edges used by collision. */
function buildMossLair(N,{put,box,cyl,mats,rr}){
  const [start,turn,room]=N.pts;
  const {x,z,r}=room;
  Object.assign(mats,{
    lairFloor:gemMat('#263735','#141d24',.12),
    slate:gemMat('#30443f','#1b272b',.12),
    slateD:gemMat('#293a39','#18242a',.12),
    ruin:gemMat('#314940','#182628',.25),
    moss:gemMat('#53735a','#263e37',.3),
    nature:gemMat('#81c49c','#345b52',.8),
    inlay:gemMat('#9b9869','#4d654d',.25)
  });
  const ring=(radius,width)=>{
    put('inlay',new THREE.RingGeometry(radius-width,radius,64).rotateX(-Math.PI/2),null,x,.065,z);
  };
  put('lairFloor',new THREE.CircleGeometry(r+.6,64).rotateX(-Math.PI/2),null,x,.025,z);
  for(const [inner,outer,count] of [[1,4.7,9],[4.82,8.1,14],[8.22,11.25,20],[11.38,14.65,28]]){
    for(let i=0;i<count;i++){
      const span=2*Math.PI/count,a=(i+.32*inner)*span,gap=.035+rr()*.024;
      const tile=new THREE.RingGeometry(inner,outer,4,1,a+gap,span-2*gap).rotateX(-Math.PI/2);
      put(rr()<.35?'slateD':'slate',tile,null,x,.042+rr()*.014,z);
    }
  }
  ring(14.8,.15);ring(8.2,.08);ring(4.81,.12);
  for(let i=0;i<8;i++){
    const a=i*Math.PI/4;
    put('inlay',new THREE.CircleGeometry(.36,4).rotateX(-Math.PI/2),null,x+Math.sin(a)*5.3,.066,z+Math.cos(a)*5.3,a);
  }

  const segments=[
    {ax:start.x,az:start.z,ar:start.r,bx:turn.x,bz:turn.z,br:turn.r},
    {ax:turn.x,az:turn.z,ar:turn.r,bx:x,bz:z,br:turn.r}
  ];
  const edge=(px,pz)=>Math.min(...segments.map(s=>routeEdge(s,px,pz).edge),Math.hypot(px-x,pz-z)-r);
  const wall=(a,b)=>{
    const dx=b[0]-a[0],dz=b[1]-a[1],px=(a[0]+b[0])/2,pz=(a[1]+b[1])/2;
    const w=Math.hypot(dx,dz)+.22,yaw=Math.atan2(-dz,dx),h=.82+.38*clamp((18-pz)/25);
    box('ruin',w,h,.94,px,0,pz,yaw,false);
    box('moss',w,.13,1.01,px,h,pz,yaw,false);
  };
  const pillar=(px,pz,height)=>{
    cyl('ruin',.86,height,px,0,pz,6);
    cyl('moss',.95,.22,px,height,pz,6);
    cyl('inlay',.52,.25,px,height+.2,pz,6);
    put('nature',new THREE.OctahedronGeometry(1).scale(.52,1,.52),null,px,height+.94,pz,Math.PI/6);
  };
  const banks=[];
  for(const side of [-1,1]){
    const zs=Array.from({length:65},(_,i)=>z-r+(start.z+start.r-z+r)*i/64);
    zs.push(MOSS_ENTRY_Z);
    zs.sort((a,b)=>a-b);
    const points=zs.map(pz=>{
      const cx=start.x*clamp((pz-turn.z)/(start.z-turn.z));
      let lo=0,hi=r+2;
      for(let i=0;i<16;i++){
        const d=(lo+hi)/2;
        if(edge(cx+side*d,pz)<=0)lo=d;else hi=d;
      }
      return [cx+side*(lo+.36),pz];
    });
    banks.push(points);
    for(let i=1;i<points.length;i++)wall(points[i-1],points[i]);
    for(let i=4;i<points.length-4;i+=7){
      const [px,pz]=points[i];
      if(Math.abs(pz-MOSS_ENTRY_Z)>2)pillar(px,pz,1.65+rr()*.55);
    }
    pillar(x+side*(turn.r+.36),MOSS_ENTRY_Z,3.6);
  }
  // Pave all walkable ground on the approach from wall to wall.
  for(let i=1;i<banks[0].length;i++){
    const [a,b,c,d]=[banks[0][i-1],banks[1][i-1],banks[1][i],banks[0][i]];
    if(d[1]<=MOSS_ENTRY_Z)continue;
    const tile=new THREE.BufferGeometry();
    tile.setAttribute('position',new THREE.Float32BufferAttribute([a,c,b,a,d,c].flatMap(([px,pz])=>[px,.018,pz]),3));
    tile.setAttribute('uv',new THREE.Float32BufferAttribute([0,0,1,1,1,0,0,0,0,1,1,1],2));
    tile.computeVertexNormals();
    put(i%4===0?'slate':'slateD',tile,null,0,0,0);
  }
  for(const [px,pz] of [[x,z-r],[start.x,start.z+start.r]])box('ruin',1,.88,1,px,0,pz,0,false);
  const rear=new THREE.RingGeometry(r+.4,r+19,32,3,.10,Math.PI-.20).rotateX(-Math.PI/2);
  put('lairFloor',rear,null,x,.02,z);
  for(let i=0;i<11;i++){
    const a=Math.PI*.58+i*Math.PI*.084,dist=r+2.5+rr()*2;
    const px=x+Math.sin(a)*dist,pz=z+Math.cos(a)*dist;
    const rock=new THREE.DodecahedronGeometry(1,0).scale(1.9+rr()*1.4,1.25+rr()*1.3,1.5+rr());
    put(i%3===0?'moss':'ruin',rock,null,px,.7,pz,rr()*Math.PI);
  }
  for(const [a,b] of [[start,turn],[turn,{x,z:MOSS_ENTRY_Z-.6}]]){
    const dx=b.x-a.x,dz=b.z-a.z,len=Math.hypot(dx,dz),yaw=Math.atan2(dx,dz);
    for(let d=0;d<len;d+=1.2){
      const px=a.x+dx*d/len,pz=a.z+dz*d/len,w=3.1+clamp((16-pz)/28)*2.6;
      box('slate',w,.055,1.16,px,0,pz,yaw,false);
      if(Math.floor(d/1.2)%3===0)box('inlay',w*.58,.011,.075,px,.055,pz,yaw,false);
    }
  }
}
