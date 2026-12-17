'use strict';
/* ================= Facet Academy grounds: the story battle background =================
   Same look as the meadow (flat gem shading, thick dark outlines, warm golden-hour colours, same ground, grass and trees), but the
   hedge ring becomes a low stone wall with crenellations and the academy rises behind it: halls with rose roofs, round towers, the
   Crown Hall dome, banners, lantern posts, flower beds and a worn stone path. Everything is merged per material (a handful of draw
   calls), and the dark outline is one merged inflated copy drawn behind it. academySet(true) in story, false in survival and menus. */
const ACAD={g:null,on:false};
function academyBuild(){
  const Y=new THREE.Vector3(0,1,0),ONE=new THREE.Vector3(1,1,1),W=.14;
  const mats={stone:gemMat('#f1e4c4','#b9a07a',.35),stoneD:gemMat('#d9c7a0','#9c855f',.3),roof:gemMat('#eb9a80','#a9503f',.5),trim:gemMat('#d9bc8c','#9a7f55',.35),dark:gemMat('#6f5b4b','#3a2e26',.15),
    gold:gemMat('#fbd36f','#b9801e',1),teal:gemMat('#74cdb9','#2f7d70',.35),rose:gemMat('#f3a0ab','#b04a60',.35),path:gemMat('#c9b68a','#9e8b62',.1),bed:gemMat('#8a6a48','#523a26',.1)};
  const fill={},out=[],M=new THREE.Matrix4(),Q=new THREE.Quaternion();
  const put=(m,geo,og,x,y,z,ry=0)=>{M.compose(new THREE.Vector3(x,y,z),Q.setFromAxisAngle(Y,ry),ONE);(fill[m]=fill[m]||[]).push(geo.applyMatrix4(M));if(og)out.push(og.applyMatrix4(M))};
  const box=(m,w,h,d,x,y,z,ry=0,ol=true)=>put(m,new THREE.BoxGeometry(w,h,d),ol&&new THREE.BoxGeometry(w+2*W,h+2*W,d+2*W),x,y+h/2,z,ry);
  const cyl=(m,r,h,x,y,z,seg=10,rt=r)=>put(m,new THREE.CylinderGeometry(rt,r,h,seg),new THREE.CylinderGeometry(rt+W,r+W,h+2*W,seg),x,y+h/2,z);
  const cone=(m,r,h,x,y,z,seg=10,ry=0)=>put(m,new THREE.ConeGeometry(r,h,seg),new THREE.ConeGeometry(r+W*1.5,h+W*2.4,seg),x,y+h/2,z,ry);
  const gemf=(m,r,x,y,z)=>put(m,new THREE.OctahedronGeometry(r),new THREE.OctahedronGeometry(r+W),x,y,z);
  const dome=(m,r,x,y,z)=>put(m,new THREE.SphereGeometry(r,18,9,0,Math.PI*2,0,Math.PI/2),new THREE.SphereGeometry(r+W,18,9,0,Math.PI*2,0,Math.PI/2),x,y,z);
  const COLS=[];let sd=21;const rr=()=>{sd=(sd*16807)%2147483647;return sd/2147483647};
  const R=ARENA+.9;
  // low stone wall, crenellated like the scalloped hedge, with a pillar every 8 units
  for(const [ax,az,len] of [[0,-1,R*2],[0,1,R*2],[-1,0,R*2],[1,0,R*2]]){
    const alongX=ax===0;for(let t=-R;t<R;t+=4){const x=alongX?t+2:ax*R,z=alongX?az*R:t+2;box('stone',alongX?4:1.1,1.5,alongX?1.1:4,x,0,z)}
    for(let t=-R+1;t<R;t+=2.2){const x=alongX?t:ax*R,z=alongX?az*R:t;box('stoneD',1,.5,1,x,1.5,z,0,false)}
    for(let t=-R;t<=R;t+=8){const x=alongX?t:ax*R,z=alongX?az*R:t;box('trim',1.6,2.6,1.6,x,0,z);cone('gold',.5,.8,x,2.6,z,4,Math.PI/4);COLS.push({x,z,r:1.3})}}
  // a hall: body, pyramid roof, windows, banners
  const hall=(x,z,w,d,h,ry=0,front=1)=>{const c=Math.cos(ry),s=Math.sin(ry),at=(lx,lz)=>[x+lx*c+lz*s,z-lx*s+lz*c];
    box('stone',w,h,d,x,0,z,ry);const r=Math.hypot(w,d)/2*.98;cone('roof',r,h*.42,x,h,z,4,ry+Math.PI/4);
    box('trim',w+.8,.6,d+.8,x,h-.2,z,ry);
    const nW=Math.max(2,Math.floor(w/4));for(let i=0;i<nW;i++){const lx=(i-(nW-1)/2)*(w/nW),p=at(lx,d/2*front+.01*front);box('dark',1.3,2.2,.2,p[0],h*.42,p[1],ry,false);box('dark',1.3,2.2,.2,p[0],h*.74,p[1],ry,false)}
    const p0=at(0,d/2*front+.1*front);box('dark',2.2,3.2,.3,p0[0],0,p0[1],ry,false);
    for(const sx of [-1,1]){const p=at(sx*w*.34,d/2*front+.3*front);box(sx>0?'teal':'rose',.9,3.4,.12,p[0],h*.5,p[1],ry,false)}};
  const tower=(x,z,r=2.6,h=14)=>{cyl('stone',r,h,x,0,z,10);cyl('trim',r+.5,.7,x,h-.4,z,10);cone('roof',r+.9,h*.36,x,h,z,10);cone('gold',.35,1.2,x,h+h*.36,z,6);
    for(let i=0;i<3;i++){const a=i*2.09+.5;box('dark',.7,1.9,.7,x+Math.cos(a)*(r+.02),3+i*3.6,z+Math.sin(a)*(r+.02),-a,false)}};
  // behind the back (-z) and left (-x) walls, away from the camera; the camera side stays open
  hall(-9,-31,16,8,8);hall(11,-32,13,8,7);hall(-28,-17,8,16,8,0,1);hall(-31,5,8,12,7,Math.PI/2,1);
  tower(-31,-31);tower(1,-33,2.4,12);tower(-33,-5,2.4,12);tower(24,-33,2.4,11);tower(-33,22,2.6,13);
  // crown hall: the gold dome
  box('stone',14,6,14,-28,0,-34,0);dome('gold',7.2,-28,6,-34);cone('gold',.6,2,-28,13.1,-34,6);
  // lantern posts just inside the wall, a banner pole at each corner
  for(let i=0;i<16;i++){const a=i/16*Math.PI*2,x=Math.max(-18.8,Math.min(18.8,Math.cos(a)*27)),z=Math.max(-18.8,Math.min(18.8,Math.sin(a)*27));
    cyl('dark',.16,3.2,x,0,z,6);cone('gold',.38,.9,x,3.2,z,6);cone('gold',.38,.9,x,4.1,z,6,0);COLS.push({x,z,r:.35})}
  // flower beds and training dummies near the edges
  for(const [x,z,w,d] of [[-12,-18,6,1.6],[12,-18,6,1.6],[-18,10,1.6,6],[-18,-8,1.6,6],[16,18.4,6,1.4]]){box('bed',w,.5,d,x,0,z);COLS.push({x,z,hw:w/2,hd:d/2});
    for(let i=0;i<5;i++){const fx=x+(w>d?(i-2)*(w/5):0),fz=z+(w>d?0:(i-2)*(d/5)),c=['rose','gold','teal'][i%3];gemf(c,.34,fx,.9,fz)}}
  for(const [x,z] of [[-16,-15],[16,-14],[-17,15]]){COLS.push({x,z,r:.7});cyl('dark',.18,2.6,x,0,z,6);box('trim',1.7,.28,.28,x,1.8,z,0.4);cyl('roof',.7,1.2,x,.7,z,8,.55);cone('trim',.5,.45,x,2.6,z,6)}
  // worn stone path: a thin strip of flat tiles from the back gate toward the centre
  for(let i=0;i<9;i++){box('path',1.5+rr()*.3,.06,1.1+rr()*.3,(rr()-.5)*.7,0,-20+i*2,rr()*.25,false)}
  const g=new THREE.Group();
  for(const k in fill){const m=new THREE.Mesh(mergeGeometries(fill[k].map(g=>g.index?g.toNonIndexed():g),false),mats[k]);m.castShadow=k!=='path';m.receiveShadow=true;g.add(m)}
  const ol=new THREE.Mesh(mergeGeometries(out.map(g=>g.index?g.toNonIndexed():g),false),new THREE.MeshBasicMaterial({color:0x1c1315,side:THREE.BackSide}));g.add(ol);
  scene.add(g);ACAD.g=g;ACAD.col=COLS;
}
function academySet(on){
  if(!on&&typeof routeOff==='function')routeOff();
  if(on&&!ACAD.g)academyBuild();ACAD.on=on;
  if(ACAD.g)ACAD.g.visible=on;
  if(window.ENV)for(let i=ENV.h0;i<ENV.h1;i++){const o=ENV.world.children[i];if(o)o.visible=!on}
}

/* props block the hero: circles for posts and dummies, boxes for the flower beds (push the hero out along the shallower side) */
function academyColl(){
  if(!ACAD.on||NAV||!ACAD.col||G.title)return;
  for(const c of ACAD.col){
    if(c.r){const dx=P.x-c.x,dz=P.z-c.z,d=Math.hypot(dx,dz),m=c.r+.45;if(d<m){if(d>1e-4){P.x=c.x+dx/d*m;P.z=c.z+dz/d*m}else P.x+=m}}
    else{const dx=P.x-c.x,dz=P.z-c.z,ox=c.hw+.45-Math.abs(dx),oz=c.hd+.45-Math.abs(dz);if(ox>0&&oz>0){if(ox<oz)P.x+=(dx<0?-1:1)*ox;else P.z+=(dz<0?-1:1)*oz}}}
}
