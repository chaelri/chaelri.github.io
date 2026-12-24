'use strict';
/* ================= royale: light =================
   One late-afternoon sun, low and from the back left, so shadows fall across the ground toward you and every hero gets a bright edge.
   The sky fills the shade with cool blue. On top of that, things that burn or shine light the ground and the walls around them:
   brGlow() for a skill's flash, BR_LAMPS for what always shines. The world itself stays matte, so what glows is always something that matters. */
const BRG={list:[],on:false,save:null,dir:new THREE.Vector3(),odd:false},SUN_OFF=new THREE.Vector3(16,12,-4),BR_SUN=new THREE.Vector3(-14,17,4.5);
const BR_LAMPS=[{x:0,z:0,c:[1,.78,.42],r:8,k:.3},{x:-28,z:0,c:[.45,.95,1],r:5.5,k:.4},{x:28,z:0,c:[.45,.95,1],r:5.5,k:.4},{x:0,z:-28.6,c:[.7,.5,1],r:7,k:.45},{x:25,z:-25.6,c:[1,.45,.62],r:7.5,k:.8},{x:-24,z:-24,c:[1,.74,.42],r:8,k:.5},{x:0,z:27,c:[1,.74,.42],r:8,k:.5},{x:-24,z:23,c:[1,.6,.75],r:6,k:.45},
  ...[[-3,-13],[3,-17],[-3,12.6],[3.4,17],[-13,3],[13,-3],[-22,-3],[22,3],[-33.6,-20],[33.6,20],[-20,33.6],[20,-33.8]].map(([x,z])=>({x,z,c:[1,.72,.36],r:4.2,k:.55}))];
/* a skill lights up what is around it for a moment */
const brGC=new THREE.Color();
function brGlow(x,z,hex,r,life=.4,k=1){if(!BRG.on||Math.hypot(x-camT.x,z-camT.z)>24)return;brGC.set(hex);if(BRG.list.length>24)BRG.list.shift();BRG.list.push({x,z,c:[brGC.r,brGC.g,brGC.b],r,k,life,t:0})}
{const _r=ringFx;ringFx=function(x,z,col,r0,r1,life,op){const m=_r(x,z,col,r0,r1,life,op);if(BRG.on&&col!==0xffffff&&Math.max(r0,r1)>1.4)brGlow(x,z,col,Math.min(9,2.2+Math.max(r0,r1)*1.1),life*1.3,.9);return m}}

function brLightSet(on){
  if(on===BRG.on)return;BRG.on=on;const hc=v=>new THREE.Color().setHex(v,THREE.LinearSRGBColorSpace);
  if(on){BRG.save={hc:hemi.color.clone(),hg:hemi.groundColor.clone(),hi:hemi.intensity,sc:sun.color.clone(),si:sun.intensity,off:SUN_OFF.clone(),b:[bloom.strength,bloom.radius,bloom.threshold],box:sun.shadow.camera.right};
    hemi.color.copy(hc(0xaebfe8));hemi.groundColor.copy(hc(0x8f8a6a));hemi.intensity=1.95;sun.color.copy(hc(0xffdfae));sun.intensity=2.75;SUN_OFF.copy(BR_SUN);
    bloom.strength=.34;bloom.radius=.5;bloom.threshold=.93}
  else{const s=BRG.save;hemi.color.copy(s.hc);hemi.groundColor.copy(s.hg);hemi.intensity=s.hi;sun.color.copy(s.sc);sun.intensity=s.si;SUN_OFF.copy(s.off);[bloom.strength,bloom.radius,bloom.threshold]=s.b;BRG.list=[];GEM_LIGHT.uL.value.set(-.45,.75,.55).normalize();GEM_LIGHT.uRim.value=0}
  const c=sun.shadow.camera,b=on?22:BRG.save.box;c.left=c.bottom=-b;c.right=c.top=b;c.updateProjectionMatrix();sun.shadow.bias=on?-.0012:-.0006;sun.shadow.normalBias=on?(MOB?.075:.045):.02;
  GRADE.uGr.value=on?1:0;renderer.shadowMap.autoUpdate=true}

/* each place has its own hour of the day: the court at golden hour, the wood under a big moon (bright enough to read every hero) */
const BR_MOODS={court:{hs:0xaebfe8,hg:0x8f8a6a,hi:1.95,s:0xffdfae,si:2.75},forest:{hs:0xa9c4f2,hg:0x5d7f86,hi:2.05,s:0xdbe8ff,si:2.35,sky:['#1a2748','#6f9aa8'],fog:'#3b5b6c',near:62,far:190},
  bay:{hs:0xd2e2ff,hg:0xb4c4da,hi:2.15,s:0xffe8d0,si:2.5,sky:['#7fb0dc','#f2dcd2'],fog:'#c6d6e4',near:78,far:240},
  sands:{hs:0xfbead0,hg:0xc79c6c,hi:1.95,s:0xffeac6,si:2.75,sky:['#5aa6cf','#f3dcb0'],fog:'#e6cda2',near:80,far:250},
  fair:{hs:0xc0b0ee,hg:0x7f6a92,hi:2.05,s:0xffd2b4,si:2.25,sky:['#46337c','#f0a090'],fog:'#8b6c9e',near:74,far:230}};
let brMoodOld=null;
function brMood(id,on){
  const c=v=>new THREE.Color().setHex(v,THREE.LinearSRGBColorSpace),h=v=>c(parseInt(v.slice(1),16)),m=BR_MOODS[id],u=ENV.sky.material.uniforms;
  if(on){hemi.color.copy(c(m.hs));hemi.groundColor.copy(c(m.hg));hemi.intensity=m.hi;sun.color.copy(c(m.s));sun.intensity=m.si}
  if(m.sky&&brMoodOld)brMoodBack();
  if(m.sky&&!brMoodOld){brMoodOld={bg:scene.background,fog:scene.fog,a:u.a.value.clone(),b:u.b.value.clone()};u.a.value.copy(h(m.sky[0]));u.b.value.copy(h(m.sky[1]));scene.background=h(m.fog);scene.fog=new THREE.Fog(h(m.fog),m.near,m.far)}
  else if(!m.sky&&brMoodOld)brMoodBack()}
function brMoodBack(){const o=brMoodOld,u=ENV.sky.material.uniforms;brMoodOld=null;scene.background=o.bg;scene.fog=o.fog;u.a.value.copy(o.a);u.b.value.copy(o.b)}

/* the shadow box follows the camera in whole texels, so shadow edges do not crawl */
const brLR=new THREE.Vector3(),brLU=new THREE.Vector3(),brLT=new THREE.Vector3(),brMI=new THREE.Matrix4();
function brLightFrame(raw){
  if(!BRG.on)return;
  const d=BRG.dir.copy(SUN_OFF).normalize(),tx=sun.shadow.camera.right*2/sun.shadow.mapSize.x;brLR.set(0,1,0).cross(d).normalize();brLU.copy(d).cross(brLR);
  brLT.copy(sun.target.position);const a=brLT.dot(brLR),b=brLT.dot(brLU);brLT.addScaledVector(brLR,Math.round(a/tx)*tx-a).addScaledVector(brLU,Math.round(b/tx)*tx-b);sun.target.position.copy(brLT);sun.position.copy(brLT).addScaledVector(d,34);
  if(MOB){BRG.odd=!BRG.odd;renderer.shadowMap.autoUpdate=false;if(BRG.odd)renderer.shadowMap.needsUpdate=true} /* phones: shadows every other frame, nobody can tell */
  /* the gems on heroes are cut by the same sun, plus a little from the front so faces read */
  camera.updateMatrixWorld();GEM_LIGHT.uL.value.copy(d).transformDirection(camera.matrixWorldInverse).multiplyScalar(.8).add(brLT.set(-.1,.3,.55)).normalize();GEM_LIGHT.uRim.value=1;
  /* the six strongest lights near the camera */
  for(const g of BRG.list)g.t+=raw;BRG.list=BRG.list.filter(g=>g.t<g.life);
  const t=G.time,L=[];for(const g of BRG.list)L.push([g,g.k*(1-g.t/g.life)]);
  for(const s of BR_LAMPS)if(Math.hypot(s.x-camT.x,s.z-camT.z)<22)L.push([s,s.k*(.93+.07*Math.sin(t*2.1+s.x))]);
  for(const o of enemies)if(o.shine&&o.g.visible&&Math.hypot(o.x-camT.x,o.z-camT.z)<20)L.push([o.shine,o.shine.k*(.85+.15*Math.sin(t*3+o.x))]);
  for(const l of BRK.lanes){const q=l.life-l.t<.5?(l.life-l.t)*2:1;for(const m of[2.5,7.5])L.push([{x:l.x+Math.sin(l.face)*m,z:l.z+Math.cos(l.face)*m,c:[1,.42,.12],r:4.6},1.1*q])}
  for(const l of KA.lanes)for(const m of[2.5,7.5])L.push([{x:l.x+Math.sin(l.a)*m,z:l.z+Math.cos(l.a)*m,c:[1,.42,.12],r:4.6},1.1]);
  const w=([g,k])=>k*g.r/(6+Math.hypot(g.x-camT.x,g.z-camT.z));L.sort((p,q)=>w(q)-w(p));
  for(let i=0;i<6;i++){const q=L[i],u=BRU.uBrL.value[i],c=BRU.uBrC.value[i];if(!q){u.set(0,0,1,0);c.set(0,0,0);continue}u.set(q[0].x,q[0].z,1/(q[0].r*q[0].r),1);c.set(...q[0].c).multiplyScalar(q[1])}}
