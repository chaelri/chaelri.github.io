'use strict';
/* ================= royale: the courtyard, the bushes and the zone =================
   The map is the meadow plus the Facet Academy: same grass, trees, stone and gem shading as the rest of the game, all of it lit.
   Stone blocks you. Bushes do not: step into one and rivals lose sight of you (rules in royale-bots.js, brHid).
   The zone tint and ring are drawn inside the map's own materials, so nothing pokes through grass or z-fights with the floor. */
const BR_ARENA=34,BR_START_R=56,BR_FADE=6;

const BRU={
  uBrOn:{value:0},uBrM:{value:null},uBrS:{value:new THREE.Vector3(0,0,99)},uBrN:{value:new THREE.Vector3(0,0,0)},uBrT:{value:0},uBrH:{value:new THREE.Vector4()},
  uBrB:{value:[...Array(BR_FADE)].map(()=>new THREE.Vector3())}, /* heroes you can see inside a bush: x, z, how wide the leaves thin out */
};
const BR_GLSL=`
uniform float uBrOn,uBrT;uniform vec4 uBrH;uniform vec3 uBrS,uBrN,uBrB[${BR_FADE}];uniform sampler2D uBrM;varying vec3 brW;
float brB2(vec2 a){a=floor(a);return fract(a.x/2.+a.y*a.y*.75);}
float brDither(vec2 a){return brB2(.5*a)*.25+brB2(a);}
vec3 brShade(vec3 c,float ground){
  if(uBrOn<.5)return c;
  vec2 p=brW.xz;float ds=distance(p,uBrS.xy),out_=smoothstep(uBrS.z-.05,uBrS.z+.35,ds);
  vec2 q=vec2(p.x+p.y,p.x-p.y)*.42;q.x+=uBrT*.25;
  float facet=smoothstep(.93,1.,max(abs(fract(q.x)*2.-1.),abs(fract(q.y)*2.-1.)));
  c=mix(c,c*vec3(1.1,.42,.5)+vec3(.10,.0,.035)+vec3(.30,.04,.11)*facet,out_*.8);
  c+=vec3(1.5,.22,.45)*(1.-smoothstep(.0,.22,abs(ds-uBrS.z)));
  if(uBrN.z>.5&&ground>.5){vec2 n=p-uBrN.xy;float dash=step(.45,fract(atan(n.y,n.x)*uBrN.z*.32-uBrT*.3));
    c=mix(c,vec3(1.,.84,.45),(1.-smoothstep(.07,.17,abs(length(n)-uBrN.z)))*dash*.9);}
  return c;
}
`;
/* kind: 'floor' (stone paths painted on the meadow), 'grass' (blades cut away on paths), 'wall' (see-through in front of the hero), 'bush' (leaves thin out around heroes inside), 'far' */
function brPatch(mat,kind){
  if(mat.userData.br)return mat;mat.userData.br=true;
  const prev=mat.onBeforeCompile,gem=mat.isShaderMaterial,key='br-'+kind+(gem?'-g':'')+mat.type+prev.toString().length;
  mat.onBeforeCompile=(s,r)=>{
    prev.call(mat,s,r);Object.assign(s.uniforms,BRU);
    const end=(src,add)=>{const i=src.lastIndexOf('}');return src.slice(0,i)+add+'}'};
    let v='varying vec3 brW;\n'+(kind==='grass'?'uniform float uBrOn;uniform sampler2D uBrM;\n':'')+s.vertexShader;
    if(kind==='grass')v=v.replace('float h=max(wpos.y-root.y,0.);',
      `if(uBrOn>.5&&max(abs(root.x),abs(root.z))<35.5){vec4 mk=texture2D(uBrM,(root.xz+36.)/72.);if(max(mk.r,mk.g)>.3)wpos.xyz=root;else wpos.xyz=mix(root,wpos.xyz,vec3(.9,.55,.9));}
       float h=max(wpos.y-root.y,0.);`);
    s.vertexShader=end(v,gem?'brW=(modelMatrix*vec4(position,1.)).xyz;':`
      vec4 brQ=vec4(transformed,1.);
      #ifdef USE_INSTANCING
      brQ=instanceMatrix*brQ;
      #endif
      brW=(modelMatrix*brQ).xyz;`);
    let f=BR_GLSL+s.fragmentShader;
    if(kind==='floor')f=f.replace('#include <color_fragment>',`#include <color_fragment>
      if(uBrOn>.5&&max(abs(brW.x),abs(brW.z))<36.){
        float mk=texture2D(uBrM,(brW.xz+36.)/72.).r;
        vec2 g=brW.xz/1.7;g.x+=.5*mod(floor(g.y),2.);vec2 cell=floor(g),fr=fract(g);
        float h1=fract(sin(dot(cell,vec2(12.9,78.2)))*43758.5),edge=min(min(fr.x,1.-fr.x),min(fr.y,1.-fr.y));
        vec3 stone=mix(vec3(.62,.53,.37),vec3(.74,.65,.47),h1)*mix(.7,1.,smoothstep(.02,.07,edge));
        diffuseColor.rgb=mix(diffuseColor.rgb,stone,smoothstep(.35,.55,mk+(h1-.5)*.25));
      }`);
    if(kind==='wall'||kind==='bush')f=f.replace(/void\s+main\s*\(\s*(void)?\s*\)\s*\{/,m=>m+(kind==='bush'?`
      float bf=0.;for(int i=0;i<${BR_FADE};i++)if(uBrB[i].z>0.)bf=max(bf,1.-smoothstep(uBrB[i].z*.5,uBrB[i].z,distance(brW.xz,uBrB[i].xy)));if(bf*.72>brDither(gl_FragCoord.xy))discard;`:'')+
      'if(uBrH.z>0.&&1./gl_FragCoord.w<uBrH.w&&distance(gl_FragCoord.xy,uBrH.xy)<uBrH.z&&mod(floor(gl_FragCoord.x*.5)+floor(gl_FragCoord.y*.5),2.)>.5)discard;');
    s.fragmentShader=end(f,`gl_FragColor.rgb=brShade(gl_FragColor.rgb,${kind==='floor'||kind==='grass'?'1.':'0.'});`);
  };
  mat.customProgramCacheKey=()=>key;mat.needsUpdate=true;return mat;
}

/* ---- layout: [x, z, width, depth, look]. Four gates around the crown court, then one themed quarter per corner. ---- */
const BR_LAYOUT=(()=>{const L=[];
  for(const sx of[-1,1])for(const sz of[-1,1])L.push([sx*7.8,sz*6,1.8,5.2,'stone'],[sx*6,sz*7.8,5.2,1.8,'stone']);
  L.push([-20,-18,9,1.8,'stone'],[-24,-13,1.8,9,'stone'],[-15,-24,1.8,7,'stoneD'],// library ruins
    [20,-18,9,1.8,'stone'],[24,-13,1.8,9,'stone'],[15,-24,1.8,7,'stoneD'],// training yard
    [-14,24,1.8,7.5,'stone'],[-15,12,4.5,1.8,'stoneD'],          // hedge garden
    [20,18,9.5,1.8,'stone'],[24,12,1.8,9,'stone'],[15,12,4.5,1.8,'stoneD'],            // cloister
    [0,-21,7.6,1.8,'stoneD'],[0,21,7.6,1.8,'stoneD'],
    [-12,-2,2.2,2.2,'trim'],[12,2,2.2,2.2,'trim'],[-2,-13,2.2,2.2,'trim'],[2,13,2.2,2.2,'trim']);
  return L})();
/* bushes: [x, z, width, depth]. Beside the paths, in the ruins' corners and near every gate, so there is always one to run to */
const BR_BUSH=[[-16.5,-9,5,3.4],[16.5,-9,5,3.4],[-20,-13.6,4.6,3.4],[20,-13.6,4.6,3.4],[-19.5,19,8,3.6],[-25.5,11.5,3.6,7.5],[13.8,24.6,3.6,7],[20,13.6,4.6,3.4],
  [-21.5,0,3.4,6.4],[21.5,0,3.4,6.4],[-29.6,-29.4,6.4,5.4],[29.6,29.4,6.4,5.4],[29.4,-27.4,5.4,6.4],[-29.4,28,5.4,5.4],[0,-28.6,6.4,3.4],[0,28.6,6.4,3.4],
  [12.6,-4.6,3.4,4.4],[-12.6,4.8,3.4,4.4],[-5.4,14.2,4.4,3.4],[5.4,-14.2,4.4,3.4]].map(([x,z,w,d])=>({x,z,hw:w/2,hd:d/2}));
const brBushAt=(x,z)=>BR_BUSH.findIndex(b=>Math.abs(x-b.x)<b.hw&&Math.abs(z-b.z)<b.hd);
const BR_WALLS=BR_LAYOUT.map(([x,z,w,d])=>({x,z,hw:w/2,hd:d/2}));

function brMask(){
  const cv=document.createElement('canvas');cv.width=cv.height=720;const c=cv.getContext('2d'),S=10,at=v=>(v+36)*S;
  c.fillStyle='#000';c.fillRect(0,0,720,720);c.lineCap=c.lineJoin='round';
  c.strokeStyle='#f00';c.fillStyle='#f00';
  c.lineWidth=4.4*S;c.beginPath();c.moveTo(at(0),at(-33));c.lineTo(at(0),at(33));c.moveTo(at(-33),at(0));c.lineTo(at(33),at(0));c.stroke();
  c.lineWidth=3.4*S;c.beginPath();c.roundRect(at(-29),at(-29),58*S,58*S,70);c.stroke();
  c.lineWidth=2.6*S;c.beginPath();for(const sx of[-1,1])for(const sz of[-1,1]){c.moveTo(at(sx*10),at(sz*10));c.lineTo(at(sx*18.5),at(sz*15));c.lineTo(at(sx*28),at(sz*23))}c.stroke();
  c.beginPath();c.arc(at(0),at(0),10.6*S,0,Math.PI*2);c.fill();
  c.globalCompositeOperation='lighter';c.fillStyle='#0f0';for(const w of BR_WALLS)c.fillRect(at(w.x-w.hw-.35),at(w.z-w.hd-.35),(w.hw+.35)*2*S,(w.hd+.35)*2*S);
  const t=new THREE.CanvasTexture(cv);t.flipY=false;t.generateMipmaps=false;t.minFilter=t.magFilter=THREE.LinearFilter;return t;
}

const BRM={g:null,curtain:null};
function brBuildMap(){
  if(BRM.g)return;
  BRU.uBrM.value=brMask();
  brPatch(ENV.world.children[0].material,'floor');brPatch(ENV.world.children[1].material,'grass');

  const Y=new THREE.Vector3(0,1,0),ONE=new THREE.Vector3(1,1,1),W=.13,M=new THREE.Matrix4(),Q=new THREE.Quaternion();
  const mats={stone:gemMat('#dccba6','#a58d68',.22),stoneD:gemMat('#c6b28a','#8c7651',.2),roof:gemMat('#eb9a80','#a9503f',.5),trim:gemMat('#c9a877','#8a6e47',.25),dark:gemMat('#6f5b4b','#3a2e26',.15),
    gold:gemMat('#fbd36f','#b9801e',1),teal:gemMat('#74cdb9','#2f7d70',.35),rose:gemMat('#f3a0ab','#b04a60',.35),bed:gemMat('#8a6a48','#523a26',.1)};
  /* near = inside the courtyard (cut away in front of the hero), far = scenery behind the wall */
  const near={},far={},outN=[],outF=[];let dst=near,ol=outN;
  const put=(m,geo,og,x,y,z,ry=0)=>{M.compose(new THREE.Vector3(x,y,z),Q.setFromAxisAngle(Y,ry),ONE);(dst[m]=dst[m]||[]).push(geo.applyMatrix4(M));if(og)ol.push(og.applyMatrix4(M))};
  const box=(m,w,h,d,x,y,z,ry=0,line=true)=>put(m,new THREE.BoxGeometry(w,h,d),line&&new THREE.BoxGeometry(w+2*W,h+2*W,d+2*W),x,y+h/2,z,ry);
  const cyl=(m,r,h,x,y,z,seg=10,rt=r)=>put(m,new THREE.CylinderGeometry(rt,r,h,seg),new THREE.CylinderGeometry(rt+W,r+W,h+2*W,seg),x,y+h/2,z);
  const cone=(m,r,h,x,y,z,seg=10,ry=0)=>put(m,new THREE.ConeGeometry(r,h,seg),new THREE.ConeGeometry(r+W*1.5,h+W*2.4,seg),x,y+h/2,z,ry);
  const gemf=(m,r,x,y,z)=>put(m,new THREE.OctahedronGeometry(r),new THREE.OctahedronGeometry(r+W*.8),x,y,z);

  /* walls: low enough that a hero right behind one still shows */
  for(const[x,z,w,d,look]of BR_LAYOUT){
    if(look==='trim'){box('trim',w,1.9,d,x,0,z);box('stone',w+.4,.3,d+.4,x,1.9,z);cone('gold',.55,.95,x,2.2,z,4,Math.PI/4);continue}
    box(look,w,1.7,d,x,0,z);box('trim',w+.3,.26,d+.3,x,1.7,z);
    const along=w>d,L=Math.max(w,d);for(let t=-L/2+.7;t<=L/2-.6;t+=1.7)box(look==='stone'?'stoneD':'stone',along?.8:w*.8,.36,along?d*.8:.8,x+(along?t:0),1.96,z+(along?0:t),0,false);
  }
  for(const sx of[-1,1])for(const sz of[-1,1]){ // court corners: gold finials, a banner facing the crown
    cone('gold',.5,.95,sx*7.8,2.3,sz*7.8,4,Math.PI/4);
    box(sx*sz>0?'teal':'rose',1.3,1.15,.12,sx*5.6,.42,sz*6.82,0,false);box(sx*sz>0?'teal':'rose',.12,1.15,1.3,sx*6.82,.42,sz*5.6,0,false);
  }
  /* lantern posts and flower beds against the walls: colour, nothing to bump into */
  for(const[x,z]of[[-3,-24.4],[3,24.4],[-24.5,3],[24.5,-3],[-9.6,-9.6],[9.6,-9.6],[-9.6,9.6],[9.6,9.6]]){cyl('dark',.14,2.3,x,0,z,6);cone('gold',.34,.8,x,2.3,z,6)}
  for(const[x,z,w,d]of[[-20,-16.6,5,.9],[20,-16.6,5,.9],[20,16.6,5,.9],[0,-19.6,4,.9],[0,19.6,4,.9]]){box('bed',w,.35,d,x,0,z);for(let i=0;i<5;i++)gemf(['rose','gold','teal'][i%3],.27,x+(i-2)*w/5.4,.66,z)}
  /* crown dais */
  cyl('trim',3.3,.14,0,0,0,12);cyl('stone',2.8,.14,0,.12,0,12);

  /* perimeter: crenellated academy wall */
  const R=BR_ARENA+.7;
  for(const[ax,az]of[[0,-1],[0,1],[-1,0],[1,0]]){const alongX=ax===0;
    for(let t=-R;t<R-.1;t+=R/5){const c=t+R/10;box('stone',alongX?R/5:1.2,1.7,alongX?1.2:R/5,alongX?c:ax*R,0,alongX?az*R:c)}
    for(let t=-R+1.2;t<R;t+=2.3)box('stoneD',1,.45,1,alongX?t:ax*R,1.7,alongX?az*R:t,0,false);
    for(let t=-R;t<=R+.1;t+=R/4){const x=alongX?t:ax*R,z=alongX?az*R:t;box('trim',1.8,2.7,1.8,x,0,z);cone('gold',.52,.85,x,2.7,z,4,Math.PI/4)}}

  /* scenery only behind the two far walls: the camera sits on the +x +z side, so anything tall there would cover the lens */
  dst=far;ol=outF;
  const hall=(x,z,w,d,h,ry)=>{const c=Math.cos(ry),s=Math.sin(ry),at=(a,b)=>[x+a*c+b*s,z-a*s+b*c];
    box('stone',w,h,d,x,0,z,ry);cone('roof',Math.hypot(w,d)/2*.98,h*.42,x,h,z,4,ry+Math.PI/4);box('trim',w+.8,.6,d+.8,x,h-.2,z,ry);
    const n=Math.max(2,Math.floor(w/4));for(let i=0;i<n;i++){const p=at((i-(n-1)/2)*(w/n),d/2+.02);box('dark',1.3,2.2,.2,p[0],h*.42,p[1],ry,false)}
    const p0=at(0,d/2+.1);box('dark',2.2,3.2,.3,p0[0],0,p0[1],ry,false);
    for(const q of[-1,1]){const p=at(q*w*.34,d/2+.3);box(q>0?'teal':'rose',.9,3.4,.12,p[0],h*.4,p[1],ry,false)}};
  const tower=(x,z,r,h)=>{cyl('stone',r,h,x,0,z,10);cyl('trim',r+.5,.7,x,h-.4,z,10);cone('roof',r+.9,h*.36,x,h,z,10);cone('gold',.35,1.2,x,h*1.36,z,6);for(let i=0;i<3;i++){const a=i*2.09+.5;box('dark',.7,1.9,.7,x+Math.cos(a)*r,3+i*3,z+Math.sin(a)*r,-a,false)}};
  hall(-15,-R-8,18,8,8,0);hall(14,-R-9,16,8,7,0);hall(-R-8,-14,18,8,8,Math.PI/2);hall(-R-9,14,14,8,7,Math.PI/2);
  tower(-R-5,-R-5,3,14);tower(0,-R-7,2.5,12);tower(-R-7,1,2.5,12);tower(29,-R-6,2.5,11);tower(-R-6,29,2.5,12);

  const g=new THREE.Group(),flat=l=>mergeGeometries(l.map(q=>q.index?q.toNonIndexed():q),false);
  const build=(fill,out,kind)=>{for(const k in fill){const m=new THREE.Mesh(flat(fill[k]),brPatch(kind==='far'?mats[k].clone():mats[k],kind));m.castShadow=true;m.receiveShadow=true;g.add(m)}
    g.add(new THREE.Mesh(flat(out),brPatch(new THREE.MeshBasicMaterial({color:0x1c1315,side:THREE.BackSide}),kind)))};
  build(near,outN,'wall');build(far,outF,'far');

  /* bushes and trees: the meadow's own foliage */
  const K=ENV.kit,q=new THREE.Quaternion(),one=(geo,mat,list)=>{const m=new THREE.InstancedMesh(geo,mat,list.length);m.castShadow=m.receiveShadow=true;m.frustumCulled=false;list.forEach((t,i)=>m.setMatrixAt(i,t));g.add(m)};
  const bushM=brPatch(K.hedgeMat(),'bush'),treeM=brPatch(K.foliageMat(),'far'),bush=[[],[],[]],tree=[[],[],[]];
  const bushes=[0,1,2].map(i=>K.seeded(40+i,()=>K.blobCluster({n:40,rx:1,ry:.95,rz:1,leaf:.4,top:'#93bb45',bot:'#35612a'})));
  let n=0;for(const b of BR_BUSH){const nx=Math.round(b.hw*2/1.2),nz=Math.round(b.hd*2/1.2);for(let i=0;i<nx;i++)for(let j=0;j<nz;j++){const s=.98+.14*Math.sin(n*2.4);
    bush[n++%3].push(new THREE.Matrix4().compose(new THREE.Vector3(b.x+((i+.5)/nx*2-1)*b.hw+.14*Math.sin(n*5.1),.62,b.z+((j+.5)/nz*2-1)*b.hd+.14*Math.sin(n*3.7)),q.setFromAxisAngle(Y,n*1.7).clone(),new THREE.Vector3(s*.95,s*1.15,s*.95)))}}
  bushes.forEach((b,i)=>one(b,bushM,bush[i]));
  const trees=[1,2,3].map(s=>K.seeded(1,()=>K.treeGeo(s*13,{trunk:'#64402d',leafTop:'#a1b44d',leafBot:'#476228'})));K.seeded(99,()=>{const rand=K.rand;
  for(let i=0,k=0;i<900&&k<(PHONE.matches?70:120);i++){const x=(rand()-.5)*150,z=(rand()-.5)*150,far_=Math.max(Math.abs(x),Math.abs(z)),cam=Math.max(x,z);
    if(far_<R+(cam===far_?12:15))continue;const s=.85+rand()*.5;tree[k++%3].push(new THREE.Matrix4().compose(new THREE.Vector3(x,0,z),q.setFromAxisAngle(Y,rand()*6).clone(),new THREE.Vector3(s,s,s)))}
  trees.forEach((b,i)=>one(b,treeM,tree[i]))});

  /* the zone's edge standing up as a sheet of rose crystal */
  const curtain=new THREE.Mesh(new THREE.CylinderGeometry(1,1,1,96,1,true).translate(0,.5,0),new THREE.ShaderMaterial({transparent:true,depthWrite:false,side:THREE.DoubleSide,blending:THREE.AdditiveBlending,
    uniforms:{uBrT:BRU.uBrT,uR:{value:1}},vertexShader:'varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:`varying vec2 v;uniform float uBrT,uR;void main(){float n=max(6.,floor(uR*2.2));vec2 q=vec2(v.x*n+v.y*.9,v.x*n-v.y*.9);q+=uBrT*vec2(.05,-.07);
      float e=smoothstep(.9,1.,max(abs(fract(q.x)*2.-1.),abs(fract(q.y)*2.-1.)));gl_FragColor=vec4(vec3(1.,.28,.46)*(.16+.4*e)*pow(max(0.,1.-v.y),1.6),1.);}`}));
  curtain.frustumCulled=false;curtain.renderOrder=5;g.add(curtain);BRM.curtain=curtain;
  g.visible=false;scene.add(g);BRM.g=g;
}
function brMapShow(on){
  if(on)brBuildMap();
  if(BRM.g)BRM.g.visible=on;BRU.uBrOn.value=on?1:0;BRU.uBrH.value.z=0;
  if(!window.ENV)return;
  /* the meadow's daisies, hedge ring and forest were planted for the 40 m arena */
  for(let i=2;i<ENV.f1;i++){const o=ENV.world.children[i];if(o)o.visible=!on}
}

/* ---- geometry queries ---- */
function brWallPush(o,r){
  const lim=BR_ARENA-r;o.x=clamp(o.x,-lim,lim);o.z=clamp(o.z,-lim,lim);
  for(const w of BR_WALLS){const dx=o.x-w.x,dz=o.z-w.z,ox=w.hw+r-Math.abs(dx),oz=w.hd+r-Math.abs(dz);
    if(ox>0&&oz>0){if(ox<oz)o.x+=(dx<0?-1:1)*ox;else o.z+=(dz<0?-1:1)*oz}}
}
function brInWall(x,z,pad=0){
  if(Math.abs(x)>BR_ARENA-pad||Math.abs(z)>BR_ARENA-pad)return true;
  for(const w of BR_WALLS)if(Math.abs(x-w.x)<w.hw+pad&&Math.abs(z-w.z)<w.hd+pad)return true;
  return false;
}
/* how far along a->b (0..1) the first wall is; 1 = clear */
function brHit(ax,az,bx,bz,pad=0){
  let best=1;const dx=bx-ax,dz=bz-az;
  for(const w of BR_WALLS){
    const x0=w.x-w.hw-pad,x1=w.x+w.hw+pad,z0=w.z-w.hd-pad,z1=w.z+w.hd+pad;let t0=0,t1=best;
    if(Math.abs(dx)<1e-9){if(ax<x0||ax>x1)continue}else{let a=(x0-ax)/dx,b=(x1-ax)/dx;if(a>b)[a,b]=[b,a];if(a>t0)t0=a;if(b<t1)t1=b;if(t0>=t1)continue}
    if(Math.abs(dz)<1e-9){if(az<z0||az>z1)continue}else{let a=(z0-az)/dz,b=(z1-az)/dz;if(a>b)[a,b]=[b,a];if(a>t0)t0=a;if(b<t1)t1=b;if(t0>=t1)continue}
    best=t0;
  }
  return best;
}
const brClear=(ax,az,bx,bz,pad=0)=>brHit(ax,az,bx,bz,pad)>=.999;

/* ---- paths: A* on a 1 m grid, then straightened ---- */
const BRP={N:68,block:null,g:null,from:null,seen:null,run:0};
const brCell=v=>clamp(Math.floor(v+BR_ARENA),0,BRP.N-1),brMid=c=>c-BR_ARENA+.5;
function brGrid(){if(BRP.block)return;const N=BRP.N;BRP.block=new Uint8Array(N*N);BRP.g=new Float32Array(N*N);BRP.from=new Int32Array(N*N);BRP.seen=new Int32Array(N*N);
  for(let j=0;j<N;j++)for(let i=0;i<N;i++)BRP.block[j*N+i]=brInWall(brMid(i),brMid(j),.7)?1:0}
function brFree(c){const N=BRP.N;if(!BRP.block[c])return c;const x=c%N,y=(c/N)|0;
  for(let r=1;r<6;r++)for(let j=-r;j<=r;j++)for(let i=-r;i<=r;i++){if(Math.max(Math.abs(i),Math.abs(j))!==r)continue;const a=x+i,b=y+j;if(a>=0&&b>=0&&a<N&&b<N&&!BRP.block[b*N+a])return b*N+a}
  return c}
function brPath(ax,az,bx,bz){
  brGrid();const N=BRP.N,S=brFree(brCell(az)*N+brCell(ax)),E=brFree(brCell(bz)*N+brCell(bx)),ex=E%N,ey=(E/N)|0,run=++BRP.run,heap=[];
  const push=(c,f)=>{let i=heap.length;heap.push([f,c]);while(i){const p=(i-1)>>1;if(heap[p][0]<=f)break;heap[i]=heap[p];i=p}heap[i]=[f,c]};
  const pop=()=>{const top=heap[0],l=heap.pop();if(heap.length){let i=0;for(;;){let k=2*i+1;if(k>=heap.length)break;if(k+1<heap.length&&heap[k+1][0]<heap[k][0])k++;if(heap[k][0]>=l[0])break;heap[i]=heap[k];i=k}heap[i]=l}return top[1]};
  const h=c=>{const dx=Math.abs(c%N-ex),dy=Math.abs(((c/N)|0)-ey);return Math.max(dx,dy)+.414*Math.min(dx,dy)};
  BRP.g[S]=0;BRP.from[S]=-1;BRP.seen[S]=run;push(S,h(S));let found=S===E,guard=0;
  while(heap.length&&!found&&guard++<9000){const c=pop();if(c===E){found=true;break}const x=c%N,y=(c/N)|0;
    for(let j=-1;j<=1;j++)for(let i=-1;i<=1;i++){if(!i&&!j)continue;const a=x+i,b=y+j;if(a<0||b<0||a>=N||b>=N)continue;const n=b*N+a;if(BRP.block[n])continue;
      if(i&&j&&(BRP.block[y*N+a]||BRP.block[b*N+x]))continue;const w=BRP.g[c]+(i&&j?1.414:1);if(BRP.seen[n]===run&&BRP.g[n]<=w)continue;BRP.seen[n]=run;BRP.g[n]=w;BRP.from[n]=c;push(n,w+h(n))}}
  if(!found)return null;
  const raw=[];for(let c=E;c>=0;c=BRP.from[c])raw.push([brMid(c%N),brMid((c/N)|0)]);raw.reverse();
  const out=[];let p=[ax,az],i=0;while(i<raw.length){let k=Math.min(raw.length-1,i+14);while(k>i&&!brClear(p[0],p[1],raw[k][0],raw[k][1],.62))k--;out.push(raw[k]);p=raw[k];i=k+1}
  return out;
}
/* a random open spot within r of a point */
function brSpot(cx,cz,r,pad=1.2){for(let i=0;i<24;i++){const a=rnd(0,Math.PI*2),d=r*Math.sqrt(Math.random()),x=cx+Math.cos(a)*d,z=cz+Math.sin(a)*d;if(!brInWall(x,z,pad))return{x,z}}return{x:clamp(cx,-30,30),z:clamp(cz,-30,30)}}

/* ---- per frame: the zone, and the leaves around heroes you can see ---- */
const brV=new THREE.Vector3(),brV2=new THREE.Vector2();
function brFrame(storm,inBush){
  for(let i=0;i<BR_FADE;i++){const u=inBush[i];BRU.uBrB.value[i].set(u?u.x:0,u?u.z:0,u?(u.isMe?2.6:1.7):0)}
  BRU.uBrT.value=G.time;
  BRU.uBrS.value.set(storm.x,storm.z,storm.r);BRU.uBrN.value.set(storm.nx,storm.nz,storm.nr<storm.r-.4?storm.nr:0);
  const c=BRM.curtain;c.position.set(storm.x,0,storm.z);c.scale.set(Math.max(.1,storm.r),4.2,Math.max(.1,storm.r));c.material.uniforms.uR.value=storm.r;
  /* cut a small window through walls that stand between the camera and the hero */
  renderer.getDrawingBufferSize(brV2);camera.updateMatrixWorld();brV.set(P.x,1.1,P.z);const depth=-brV.clone().applyMatrix4(camera.matrixWorldInverse).z;brV.project(camera);
  BRU.uBrH.value.set((brV.x*.5+.5)*brV2.x,(brV.y*.5+.5)*brV2.y,brV2.y*.075,depth-.9);
}
