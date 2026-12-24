'use strict';
/* ================= the hero's own stadium =================
   Choosing a hero happens in a place of its own: a round floor, a gate, stands full of gem people, floodlights at dusk. While it is up, the courtyard and
   everything else in the scene steps out, and comes back exactly as it was (pickArena(false)). It wears the colour of whoever is standing in it.
   Local frame: the dais is the origin, +z looks at the camera. Four merged meshes, one instanced crowd: far lighter than the courtyard it replaces. */
const STAD={g:null,on:false,save:null,crowd:null,people:[],acc:[],col:null,want:null,hop:0,gems:[],beam:null};
const STAD_COL={sword:0xf5508a,bow:0x2fc4e0,support:0xa07cff,veya:0x3fdc97,rook:0xffb02e,bram:0x5b8cff,sable:0x8c6cf0,koa:0x3aa2dc,iris:0x4fe6c4};
const stadC=v=>new THREE.Color().setHex(v,THREE.LinearSRGBColorSpace);
function stadBuild(){
  const g=STAD.g=new THREE.Group(),PI=Math.PI,OL=.05,fill=[],ink=[],accent=[],glow=[];let sd=41;const rnd1=()=>(sd=sd*16807%2147483647)/2147483647;
  const M=(x,y,z,rx=0,ry=0,rz=0)=>new THREE.Matrix4().compose(new THREE.Vector3(x,y,z),new THREE.Quaternion().setFromEuler(new THREE.Euler(rx,ry,rz,'YXZ')),new THREE.Vector3(1,1,1));
  const raw=q=>{const n=q.index?q.toNonIndexed():q;n.deleteAttribute('uv');return n};
  const tint=(q,hex,j=0)=>{const c=stadC(hex),n=q.attributes.position.count,a=new Float32Array(n*3),k=1+(rnd1()-.5)*j;for(let i=0;i<n;i++){a[i*3]=c.r*k;a[i*3+1]=c.g*k;a[i*3+2]=c.b*k}q.setAttribute('color',new THREE.BufferAttribute(a,3));return q};
  const fat=q=>{const c=q.clone();c.computeBoundingBox();const b=c.boundingBox,m=b.getCenter(new THREE.Vector3()),s=b.getSize(new THREE.Vector3());c.translate(-m.x,-m.y,-m.z);c.scale(1+2*OL/Math.max(s.x,.05),1+2*OL/Math.max(s.y,.05),1+2*OL/Math.max(s.z,.05));c.translate(m.x,m.y,m.z);return c};
  /* where: a hex colour, 'acc' (the hero's colour) or 'glow' (the same, shining) */
  const add=(q,where,m,line=true,j=.05)=>{q=raw(q);if(line)ink.push(raw(fat(q)).applyMatrix4(m));q.applyMatrix4(m);(where==='acc'?accent:where==='glow'?glow:fill).push(typeof where==='string'?q:tint(q,where,j))};
  const B=(w,h,d)=>new THREE.BoxGeometry(w,h,d),C=(r1,r0,h,n=8)=>new THREE.CylinderGeometry(r1,r0,h,n),O=r=>new THREE.OctahedronGeometry(r);
  /* a point on the ring: a = 0 is straight behind the hero */
  const on=(a,r,y,ry=0)=>M(Math.sin(a)*r,y,-Math.cos(a)*r,0,-a+ry,0);

  /* ---- the floor: wedges of stone in rings, a long star let into it ---- */
  add(new THREE.CircleGeometry(60,40).rotateX(-PI/2),0x4a3f63,M(0,-.06,0),false,0);
  const wedge=(r0,r1,a0,a1)=>{const s=new THREE.Shape(),n=3;for(let i=0;i<=n;i++){const a=a0+(a1-a0)*i/n;s[i?'lineTo':'moveTo'](Math.cos(a)*r1,Math.sin(a)*r1)}for(let i=n;i>=0;i--){const a=a0+(a1-a0)*i/n;s.lineTo(Math.cos(a)*r0,Math.sin(a)*r0)}return new THREE.ShapeGeometry(s).rotateX(-PI/2)};
  [[2.9,4.5,14,0xb7a4bd],[4.56,6.3,20,0xa794b4],[6.36,8.3,26,0xb7a4bd],[8.36,10.4,32,0x9886a8]].forEach(([r0,r1,n,c],k)=>{for(let i=0;i<n;i++){const w=PI*2/n,q=.026/r1;add(wedge(r0,r1,i*w+q+k*.1,(i+1)*w-q+k*.1),c,M(0,-.03,0),false,.13)}});
  for(let i=0;i<8;i++){const a=i*PI/4+PI/8,L=i%2?6.1:8.1,s=new THREE.Shape();s.moveTo(-.42,2.7);s.lineTo(0,L);s.lineTo(.42,2.7);add(new THREE.ShapeGeometry(s).rotateX(-PI/2),0xf0c367,M(0,-.018,0,0,a,0),false,0);
    const t=new THREE.Shape();t.moveTo(-.2,2.7);t.lineTo(0,L-1.1);t.lineTo(.2,2.7);add(new THREE.ShapeGeometry(t).rotateX(-PI/2),'acc',M(0,-.008,0,0,a,0),false)}

  /* ---- the dais: two steps, a gold lip, a ring that shines ---- */
  add(C(2.5,2.68,.24,8),0x6f5d86,M(0,.1,0,0,PI/8,0));add(C(1.98,2.12,.22,8),0xe4d6cf,M(0,.32,0,0,PI/8,0),true,0);
  add(new THREE.RingGeometry(1.5,1.7,8,1).rotateX(-PI/2),'glow',M(0,.437,0,0,PI/8,0),false);
  for(let i=0;i<8;i++){const a=i*PI/4;add(O(.13),'acc',M(Math.cos(a)*2.3,.3,Math.sin(a)*2.3,0,a,0))}

  /* ---- the ring wall and five rows of seats, open at the front where the camera stands ---- */
  const R=10.6,END=1.86,GATE=.4,n=13;
  for(const q of[-1,1])for(let i=0;i<n;i++){
    const w=(END-GATE)/n,a=q*(GATE+(i+.5)*w),len=r=>2*r*Math.tan(w/2)+.05;
    add(B(len(R+.4),1.5,.8),i%2?0x7d6a93:0x8875a0,on(a,R+.4,.72));add(B(len(R+.4)+.04,.18,1),0xeabf66,on(a,R+.4,1.55),true,0);
    if(i%2===0){const bw=1.05,s=new THREE.Shape();s.moveTo(-bw/2,.62);s.lineTo(bw/2,.62);s.lineTo(bw/2,-.36);s.lineTo(0,-.66);s.lineTo(-bw/2,-.36);add(new THREE.ExtrudeGeometry(s,{depth:.05,bevelEnabled:false}),'acc',on(a,R-.05,.86));add(O(.2),0xf6e3b4,on(a,R-.09,.96),false,0)}
    for(let t=0;t<5;t++){const r=R+1.5+t*1.35,h=1.5+t*.78;add(B(len(r+.6),h,1.35),[0x574873,0x4e416a,0x463a61,0x3e3458,0x372e50][t],on(a,r,h/2),false,.1);
      add(B(len(r-.6),.09,.12),0x8b78a6,on(a,r-.66,h+.02),false,0);
      const seats=Math.max(2,Math.round(len(r)/.92));for(let s=0;s<seats;s++){if(rnd1()<.14)continue;const off=(s+.5)/seats-.5;STAD.people.push({a:a+off*w,r:r+rnd1()*.2,y:h,s:.78+rnd1()*.3,p:rnd1()*6.28,k:.7+rnd1()*.6})}}
    /* the back rail, with a pennant on every other post */
    const rr=R+8.35;add(B(len(rr),.5,.3),0x6f5d86,on(a,rr,5));if(i%2){add(C(.06,.06,2,5),0xeabf66,on(a,rr,6),true,0);const s=new THREE.Shape();s.moveTo(0,.4);s.lineTo(1.15,.05);s.lineTo(0,-.3);add(new THREE.ExtrudeGeometry(s,{depth:.04,bevelEnabled:false}),i%4===1?'acc':0xf6e3b4,on(a,rr,6.55))}}

  /* ---- the gate they walked in through ---- */
  const Z=-(R+.6);
  for(const q of[-1,1]){const x=q*3.55;
    add(C(.95,1.2,5.4,6),0x9a87b0,M(x,2.7,Z,0,PI/6,0));add(C(1.25,1.0,.5,6),0xeabf66,M(x,5.5,Z,0,PI/6,0),true,0);add(C(.02,1.1,1.5,6),0x5a4a78,M(x,6.5,Z,0,PI/6,0));
    const s=new THREE.Shape();s.moveTo(-.5,1.3);s.lineTo(.5,1.3);s.lineTo(.5,-1.1);s.lineTo(0,-1.6);s.lineTo(-.5,-1.1);add(new THREE.ExtrudeGeometry(s,{depth:.06,bevelEnabled:false}),'acc',M(x,3.4,Z+1.05));add(O(.26),0xf6e3b4,M(x,3.6,Z+1.14),false,0)}
  add(B(6.2,5.3,1.2),0x8875a0,M(0,2.65,Z));add(B(6.4,.22,1.4),0xeabf66,M(0,5.36,Z),true,0);
  for(let i=0;i<7;i++)add(B(.5,.5,1),0x9a87b0,M(-2.55+i*.85,5.72,Z));
  for(let i=0;i<9;i++){const a=PI*i/8;add(B(.94,.66,.5),i%2?0xc9b5cf:0xb39fc0,M(Math.cos(a)*2.3,1.9+Math.sin(a)*2.3,Z+.62,0,0,a-PI/2))}
  for(const q of[-1,1])for(let i=0;i<3;i++)add(B(.7,.5,.5),i%2?0xc9b5cf:0xb39fc0,M(q*2.3,.25+i*.5,Z+.62));
  {const s=new THREE.Shape();s.moveTo(-2.05,0);s.lineTo(2.05,0);s.lineTo(2.05,1.9);s.absarc(0,1.9,2.05,0,PI,false);add(new THREE.ShapeGeometry(s),'glow',M(0,0,Z+.64),false)}

  /* ---- floodlights ---- */
  for(const a of[-1.18,-.66,.66,1.18]){const r=R+9.3;add(C(.16,.24,8.2,6),0x4a3f63,on(a,r,4.1));add(B(2.3,1.15,.3),0x4a3f63,on(a,r,8.2));for(let i=0;i<6;i++)add(B(.56,.38,.08),0xfff0c8,on(a+(i%3-1)*.7/r,r-.2,8.45-(i>2?.5:0)),false,0)}
  /* ---- peaks far behind, one colour, so the stands stand out ---- */
  for(let i=0;i<13;i++){const a=-1.5+i*.25,h=7+rnd1()*7;add(new THREE.ConeGeometry(5+rnd1()*3,h,5),i%2?0x6d5389:0x7b5c8f,on(a,46+rnd1()*8,h/2-1,rnd1()*3),false,.08)}

  const mesh=(l,m,sh)=>{const o=new THREE.Mesh(mergeGeometries(l,false),m);o.castShadow=!!sh;o.receiveShadow=!!sh;o.frustumCulled=false;g.add(o);return o};
  const am=new THREE.MeshLambertMaterial({color:0xffffff,flatShading:true,side:THREE.DoubleSide}),gm=new THREE.MeshBasicMaterial({color:0xffffff,vertexColors:true,fog:false,side:THREE.DoubleSide});
  STAD.fillM=mesh(fill,new THREE.MeshLambertMaterial({vertexColors:true,flatShading:true}),true);
  for(const q of accent)q.deleteAttribute('color');for(const q of glow){const p=q.attributes.position,c=new Float32Array(p.count*3);for(let i=0;i<p.count;i++)c[i*3]=c[i*3+1]=c[i*3+2]=1-.78*clamp(p.getY(i)/3.8);q.setAttribute('color',new THREE.BufferAttribute(c,3))} /* the gate is brightest at the ground */
  mesh(accent,am,true);mesh(glow,gm);mesh(ink,new THREE.MeshBasicMaterial({color:stadC(0x2a1c3a),side:THREE.BackSide}));
  /* four gems turning over the posts of the dais */
  const gq=new THREE.OctahedronGeometry(.3,0);gq.scale(1,1.35,1);for(const[x,z]of[[-3.05,-2.4],[3.05,-2.4]]){const post=[];const p=raw(C(.2,.34,1.5,6));p.translate(x,.72,z);post.push(tint(p,0x7d6a93));const cp=raw(C(.34,.24,.2,6));cp.translate(x,1.55,z);post.push(tint(cp,0xeabf66));mesh(post,STAD.fillM.material,true);
    const e=new THREE.Mesh(gq,am);e.position.set(x,2.2,z);e.castShadow=true;g.add(e);STAD.gems.push(e)}
  /* the light that falls on them: a soft shaft, stronger at the top, gone before it reaches the floor */
  {const h=9,q=new THREE.CylinderGeometry(.9,2.3,h,24,1,true);q.translate(0,h/2+.4,0);const p=q.attributes.position,c=new Float32Array(p.count*3);for(let i=0;i<p.count;i++){const k=p.getY(i)>h/2?1:0;c[i*3]=c[i*3+1]=c[i*3+2]=k}q.setAttribute('color',new THREE.BufferAttribute(c,3));
    STAD.beam=new THREE.Mesh(q,new THREE.MeshBasicMaterial({vertexColors:true,transparent:true,opacity:.12,blending:THREE.AdditiveBlending,depthWrite:false,fog:false,side:THREE.BackSide}));g.add(STAD.beam)}
  /* dusk */
  {const m=new THREE.ShaderMaterial({side:THREE.BackSide,depthWrite:false,fog:false,uniforms:{a:{value:stadC(0x2c2360)},b:{value:stadC(0xf0a184)},c:{value:stadC(0x9a5f9c)}},
    vertexShader:'varying vec3 v;void main(){v=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:'uniform vec3 a,b,c;varying vec3 v;void main(){float t=clamp(v.y*2.6,0.,1.);gl_FragColor=vec4(t<.4?mix(b,c,t/.4):mix(c,a,(t-.4)/.6),1.);}'});
    const s=new THREE.Mesh(new THREE.SphereGeometry(260,24,16),m);s.renderOrder=-1;s.frustumCulled=false;g.add(s)}
  /* the crowd: a body gem and a head gem each, in everyone's colours */
  {const b=raw(new THREE.OctahedronGeometry(.3,0));b.scale(1,1.1,.85);b.translate(0,.3,0);const h=raw(new THREE.IcosahedronGeometry(.2,0));h.translate(0,.74,0);
    const c=STAD.crowd=new THREE.InstancedMesh(mergeGeometries([b,h],false),new THREE.MeshLambertMaterial({flatShading:true}),STAD.people.length),cs=Object.values(STAD_COL).concat([0xf6e3b4,0xe9789a]);c.frustumCulled=false;
    STAD.people.forEach((p,i)=>c.setColorAt(i,stadC(cs[Math.floor(rnd1()*cs.length)]).multiplyScalar(.95)));g.add(c)}
  STAD.acc=[am,gm,STAD.beam.material];STAD.col=stadC(STAD_COL.sword);STAD.want=STAD.col.clone();g.rotation.y=YAW;g.visible=false;scene.add(g)}

/* in: the rest of the world steps out. out: it is exactly as it was */
function pickArena(on){
  if(on===STAD.on)return;
  if(on){if(!STAD.g)stadBuild();const keep=new Set([STAD.g,camera,...HEROES.map(h=>h.g)]),hid=scene.children.filter(o=>o.visible&&!o.isLight&&!keep.has(o)&&o!==sun.target);
    STAD.save={hid,bg:scene.background,fog:scene.fog,hc:hemi.color.clone(),hg:hemi.groundColor.clone(),hi:hemi.intensity,sc:sun.color.clone(),si:sun.intensity,off:SUN_OFF.clone()};
    for(const o of hid)o.visible=false;scene.background=stadC(0x9a5f9c);scene.fog=new THREE.Fog(stadC(0xa2688f),26,85);
    hemi.color.copy(stadC(0xc9c2f2));hemi.groundColor.copy(stadC(0x9a7690));hemi.intensity=1.9;sun.color.copy(stadC(0xffe2bd));sun.intensity=2.3;
    const c=Math.cos(YAW),s=Math.sin(YAW),u=-9,v=8;SUN_OFF.set(u*c+v*s,15,-u*s+v*c);STAD.want.copy(stadC(STAD_COL[G.cls]||STAD_COL.sword));STAD.col.copy(STAD.want);STAD.hop=1}
  else{const q=STAD.save;STAD.save=null;for(const o of q.hid)o.visible=true;scene.background=q.bg;scene.fog=q.fog;hemi.color.copy(q.hc);hemi.groundColor.copy(q.hg);hemi.intensity=q.hi;sun.color.copy(q.sc);sun.intensity=q.si;SUN_OFF.copy(q.off);G.still=false}
  STAD.on=on;STAD.g.visible=on}
/* somebody new steps up: the crowd jumps and the place turns their colour */
function stadHero(c){if(!STAD.g)return;STAD.want.copy(stadC(STAD_COL[c]||STAD_COL.sword));STAD.hop=1}
const stadM=new THREE.Matrix4(),stadQ=new THREE.Quaternion(),stadP=new THREE.Vector3(),stadS=new THREE.Vector3(),stadUp=new THREE.Vector3(0,1,0);
function stadTick(raw,t,x,z){
  const g=STAD.g;if(!STAD.on)return;g.position.set(x,0,z);STAD.hop=Math.max(0,STAD.hop-raw/1.5);
  STAD.col.lerp(STAD.want,1-Math.exp(-7*raw));for(const m of STAD.acc)m.color.copy(STAD.col);STAD.beam.material.opacity=.13+.2*STAD.hop*STAD.hop;
  STAD.gems.forEach((e,i)=>{e.position.y=2.2+Math.sin(t*1.8+i*2)*.1;e.rotation.y=t*.8+i});
  const c=STAD.crowd,h=STAD.hop;STAD.people.forEach((p,i)=>{const j=Math.abs(Math.sin(t*(2+p.k)+p.p))*.05+Math.abs(Math.sin(t*9*p.k+p.p))*.42*h;
    stadP.set(Math.sin(p.a)*p.r,p.y+j,-Math.cos(p.a)*p.r);stadQ.setFromAxisAngle(stadUp,-p.a+Math.sin(t*.9+p.p)*.3);stadS.setScalar(p.s);c.setMatrixAt(i,stadM.compose(stadP,stadQ,stadS))});c.instanceMatrix.needsUpdate=true}
