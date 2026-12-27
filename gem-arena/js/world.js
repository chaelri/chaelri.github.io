'use strict';
// ================= renderer =================
const MOB=matchMedia('(pointer:coarse)').matches; // phones/tablets: sharp pixels instead of MSAA, lighter shadows/bloom/grass
const renderer=new THREE.WebGLRenderer({antialias:!MOB,powerPreference:'high-performance'});
const PR_MAX=Math.min(devicePixelRatio,APP?2.5:MOB?1.75:1.5),PR_MIN=APP?Math.min(devicePixelRatio,1.75):MOB?1.25:1; /* the app camera is zoomed out, so it needs the pixels */let PR=PR_MAX;renderer.setPixelRatio(PR);renderer.setSize(VW(),VH());
renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;renderer.outputColorSpace=THREE.LinearSRGBColorSpace;
document.getElementById('stage').prepend(renderer.domElement);
const scene=new THREE.Scene();scene.background=new THREE.Color(0x0b1220);scene.fog=new THREE.Fog(0x0b1220,55,110);
const camera=new THREE.PerspectiveCamera(30,VW()/VH(),1,300);
const CAM_FRUSTUM=new THREE.Frustum(),CAM_PROJ=new THREE.Matrix4(),CAM_SPH=new THREE.Sphere();let _camCullReady=false;
function camCullUpdate(){camera.updateMatrixWorld();CAM_PROJ.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);CAM_FRUSTUM.setFromProjectionMatrix(CAM_PROJ);_camCullReady=true}
function inView(x,z,r=3,y=1){if(!_camCullReady)return true;CAM_SPH.center.set(x,y,z);CAM_SPH.radius=r;return CAM_FRUSTUM.intersectsSphere(CAM_SPH)}
function tileGeos(list,cell=28){const tiles=new Map(),V=new THREE.Vector3();for(const q of list){const g=q.index?q.toNonIndexed():q;g.computeBoundingBox();g.boundingBox.getCenter(V);const k=Math.floor(V.x/cell)+','+Math.floor(V.z/cell);(tiles.get(k)||tiles.set(k,[]).get(k)).push(g)}return[...tiles.values()].map(l=>mergeGeometries(l,false))}
// soft glow on gem highlights, slashes and blasts
const composer=new EffectComposer(renderer,new THREE.WebGLRenderTarget(VW(),VH(),{type:THREE.HalfFloatType,stencilBuffer:true,resolveDepthBuffer:false,resolveStencilBuffer:false,samples:APP?2:4})); /* MSAA on desktop (bloom target skipped it = jaggies) */ // stencil: boss outline
/* Compiled shaders stay for good. three.js drops a program when the last material using it is disposed, so every slash, ring and spark that faded out
   threw its shader away and the next hit compiled it again: a 40-110 ms freeze, about twice a second for the whole match.
   The first material of each shader source is never disposed (that keeps the source's id), and every program gets one extra user. */
{const kept=new Set(),d0=THREE.Material.prototype.dispose;let list=null,n=0;
 THREE.Material.prototype.dispose=function(){if(this.isShaderMaterial){const k=this.vertexShader+'|'+this.fragmentShader;if(!kept.has(k)){kept.add(k);return}}d0.call(this)};
 const r0=renderer.render;renderer.render=function(sc,cam){r0.call(renderer,sc,cam);const l=renderer.info.programs;if(l!==list){list=l;n=0}for(;n<l.length;n++)l[n].usedTimes++}}
composer.addPass(new RenderPass(scene,camera));composer.setPixelRatio(PR); /* a custom target stays at 1x until told: that was the blur */
const bloom=new UnrealBloomPass(new THREE.Vector2(VW(),VH()),.22,.4,.9);{const bs=bloom.setSize.bind(bloom);bloom.setSize=(w,h)=>bs(Math.round(w/2),Math.round(h/2))} /* half-res bloom: same glow, a quarter of the cost */bloom.enabled=!APP;composer.addPass(bloom);
/* Phone GPUs draw in tiles, and every trip of the smoothed (4x) buffer to memory and back costs more than the drawing itself. Same picture, fewer trips:
   the scene always goes into one buffer, its depth and stencil are thrown away instead of copied out, and the glow is added by the last pass instead of being blended into the 4x buffer. */
const SCENE_RT=composer.renderTarget2,GLOW={tGlow:{value:null},uGlow:{value:0}};composer.renderTarget1.samples=0;composer.renderTarget1.depthBuffer=composer.renderTarget1.stencilBuffer=false;
{const cr=composer.render;composer.render=function(d){composer.readBuffer=SCENE_RT;composer.writeBuffer=composer.renderTarget1;GLOW.uGlow.value=0;cr.call(composer,d)};
 const gl=renderer.getContext(),blit=gl.blitFramebuffer;gl.blitFramebuffer=function(a,b,c,d,e,f,g,h,mask,fl){if(mask===gl.COLOR_BUFFER_BIT)gl.invalidateFramebuffer(gl.READ_FRAMEBUFFER,[gl.DEPTH_STENCIL_ATTACHMENT]);blit.call(gl,a,b,c,d,e,f,g,h,mask,fl)};
 const br=bloom.render,q=bloom.fsQuad,qr=q.render;let late=false;q.render=function(r){if(late&&q.material===bloom.blendMaterial){GLOW.tGlow.value=bloom.renderTargetsHorizontal[0].texture;GLOW.uGlow.value=1;return}qr.call(q,r)};
 bloom.render=function(...a){late=!composer.passes.some(p=>p.enabled&&p!==bloom&&!(p instanceof RenderPass)&&!(p instanceof OutputPass));br.apply(bloom,a)}} /* a cutscene's lens blur has to see the glow, so it is blended in as before then */
/* the last pass also grades the picture: warm lights, cool shade, a soft dark edge. uGr 0 = off */
const GRADE={uGr:{value:0}};{const o=new OutputPass();o.needsSwap=false;Object.assign(o.material.uniforms,GRADE,GLOW);let f=o.material.fragmentShader;const i=f.lastIndexOf('}');
  const tex='gl_FragColor = texture2D( tDiffuse, vUv );';if(!f.includes(tex))console.warn('glow: OutputPass changed');
  o.material.fragmentShader=f.slice(0,i).replace('void main','uniform float uGr,uGlow;uniform sampler2D tGlow;\nvoid main').replace(tex,tex+'if(uGlow>0.){vec4 gw=texture2D(tGlow,vUv);gl_FragColor.rgb+=gw.rgb*gw.a;}')+`if(uGr>0.){vec3 c=clamp(gl_FragColor.rgb,0.,1.);float l=dot(c,vec3(.3,.59,.11));
    c=mix(c,c*c*(3.-2.*c),.3*uGr);c+=uGr*mix(vec3(-.012,.0,.035),vec3(.025,.012,-.012),smoothstep(.12,.7,l));
    vec2 q=(vUv-.5)*vec2(1.,.85);c*=1.-uGr*.24*smoothstep(.34,.76,length(q));gl_FragColor=vec4(c,1.);}}`;composer.addPass(o)}
const hemi=new THREE.HemisphereLight(0xaab8ff,0x0b1220,1.3);scene.add(hemi);
const sun=new THREE.DirectionalLight(0xffffff,1.4);sun.castShadow=true;sun.shadow.mapSize.set(MOB?1024:2048,MOB?1024:2048);
Object.assign(sun.shadow.camera,{left:-26,right:26,top:26,bottom:-26,near:1,far:80});sun.shadow.bias=-.0006;sun.shadow.normalBias=.02;scene.add(sun,sun.target);

// ================= world: golden-hour meadow (grass fries, scalloped hedge, round trees) =================
const GU={uT:{value:0},uP:{value:new THREE.Vector2()},uWind:{value:.12},uLair:{value:new THREE.Vector3(0,0,-1)},uMossStart:{value:new THREE.Vector3()},uMossTurn:{value:new THREE.Vector3()}};let MM_HEDGE=null; // minimap borrows the hedge builder
{const PHONE=Math.min(VW(),VH())<700,lerp=(a,b,t)=>a+(b-a)*t;
const col=h=>new THREE.Color().setHex(typeof h==='string'?parseInt(h.slice(1),16):h,THREE.LinearSRGBColorSpace);
let seed=1;const rand=()=>{seed=(seed*16807)%2147483647;return (seed-1)/2147483646}, rnd=(a,b)=>a+(b-a)*rand();
function hash(x,z){const s=Math.sin(x*127.1+z*311.7)*43758.5453;return s-Math.floor(s)}
function vnoise(x,z){const xi=Math.floor(x),zi=Math.floor(z),xf=x-xi,zf=z-zi,u=xf*xf*(3-2*xf),v=zf*zf*(3-2*zf);
  return lerp(lerp(hash(xi,zi),hash(xi+1,zi),u),lerp(hash(xi,zi+1),hash(xi+1,zi+1),u),v)}
const fbm=(x,z)=>vnoise(x,z)*.6+vnoise(x*2.1+5,z*2.1+9)*.3+vnoise(x*4.3,z*4.3)*.1;
const U=GU;
const realmTint=`
  uniform vec3 uLair;
  varying vec2 realmXZ;
  vec3 tintRealm(vec3 color){
    float k=step(0.,uLair.z)*mix(.73,1.,1.-smoothstep(-11.,26.,realmXZ.y));
    return mix(color,color*vec3(.17,.40,.49),k);
  }
`;
// grass: normals point up (lit like the ground -> soft, fluffy), sway in the wind, bend away from the hero
function grassMat(){
  const m=new THREE.MeshLambertMaterial({vertexColors:true,side:THREE.DoubleSide});
  m.onBeforeCompile=s=>{Object.assign(s.uniforms,U);
    s.vertexShader='uniform float uT;uniform vec2 uP;uniform float uWind;uniform vec3 uLair,uMossStart,uMossTurn; varying vec2 realmXZ;\n'+s.vertexShader
      .replace('#include <beginnormal_vertex>','vec3 objectNormal=vec3(0.,1.,0.);')
      .replace('#include <defaultnormal_vertex>','vec3 transformedNormal=normalMatrix*vec3(0.,1.,0.);')
      .replace('#include <project_vertex>',`
        vec4 wpos=modelMatrix*instanceMatrix*vec4(transformed,1.);
        vec3 root=(modelMatrix*instanceMatrix*vec4(0.,0.,0.,1.)).xyz;
        realmXZ=root.xz;
        vec2 path=uMossTurn.xy-uMossStart.xy;
        float u=clamp(dot(root.xz-uMossStart.xy,path)/max(dot(path,path),.01),0.,1.);
        float approach=distance(root.xz,mix(uMossStart.xy,uMossTurn.xy,u))-mix(uMossStart.z,uMossTurn.z,u);
        vec2 corridor=vec2(uMossTurn.x,clamp(root.z,uLair.y,uMossTurn.y));
        bool rear=root.z<uLair.y-2.&&distance(root.xz,uLair.xy)<uLair.z+17.;
        if(uLair.z>0.&&(distance(root.xz,uLair.xy)<uLair.z||approach<.30||distance(root.xz,corridor)<uMossTurn.z+.30||rear))wpos.xyz=root;
        float h=max(wpos.y-root.y,0.);float k=h*h*2.;
        float gust=.6+.4*sin(uT*.7+root.x*.08);
        vec2 wind=vec2(sin(uT*1.9+root.x*.45+root.z*.25),cos(uT*1.5+root.z*.4)*.5)*uWind*gust;
        vec2 d=root.xz-uP;float dist=length(d);float push=smoothstep(1.4,.3,dist);
        wpos.xz+=wind*k+d/max(dist,.001)*push*h*1.1;
        wpos.y-=push*h*.45;
        vec4 mvPosition=viewMatrix*wpos;gl_Position=projectionMatrix*mvPosition;`);
    s.fragmentShader=realmTint+s.fragmentShader.replace('#include <color_fragment>','#include <color_fragment>\ndiffuseColor.rgb=tintRealm(diffuseColor.rgb);').replace('#include <normal_fragment_begin>','#include <normal_fragment_begin>\nnormal=normalize(vNormal);');
  };
  return m;
}
// the "roundy french fry" blade: a flat card with a round top, slightly curved
function bladeGeo(){
  const s=new THREE.Shape();s.moveTo(-.5,0);s.lineTo(-.5,.9);s.absarc(0,.9,.5,Math.PI,0,true);s.lineTo(.5,0);
  const g=new THREE.ShapeGeometry(s,4);const p=g.attributes.position,c=[];
  for(let i=0;i<p.count;i++){const y=p.getY(i)/1.4;p.setZ(i,y*y*.35);const b=.66+.34*Math.pow(y,.8);c.push(b,b,b)}
  g.setAttribute('color',new THREE.Float32BufferAttribute(c,3));g.computeVertexNormals();return g;
}
const BLADE=bladeGeo();

// scalloped foliage: many small leaf blobs on an ellipsoid, normals from the ellipsoid centre (smooth light, bumpy edge)
function blobCluster({n=60,rx=1,ry=.8,rz=1,leaf=.38,top='#9ccc4a',bot='#3f7a2a',cx=0,cy=0,cz=0,flat=0}){
  const geos=[],ells=[[cx,cy,cz,rx*.9,ry*.9,rz*.9]],ico=new THREE.IcosahedronGeometry(1,1),T=col(top),B=col(bot),tmp=new THREE.Color();
  const add=(g,center)=>{const p=g.attributes.position,nr=[],cl=[];
    for(let i=0;i<p.count;i++){const v=new THREE.Vector3(p.getX(i)-cx,p.getY(i)-cy,p.getZ(i)-cz);v.set(v.x/rx,v.y/ry,v.z/rz).normalize();
      nr.push(v.x,v.y,v.z);const t=clamp(v.y*.55+.5+(rand()-.5)*.06);tmp.copy(B).lerp(T,t*t*(3-2*t));cl.push(tmp.r,tmp.g,tmp.b)}
    g.setAttribute('normal',new THREE.Float32BufferAttribute(nr,3));g.setAttribute('color',new THREE.Float32BufferAttribute(cl,3));geos.push(g)};
  const core=new THREE.IcosahedronGeometry(1,2);core.scale(rx*.92,ry*.92,rz*.92);core.translate(cx,cy,cz);add(core);
  const ga=Math.PI*(3-Math.sqrt(5));
  for(let i=0;i<n;i++){const y=1-(i/(n-1))*2*(1-flat*.6);const r=Math.sqrt(1-y*y),th=i*ga;
    const s=leaf*rnd(.8,1.2),g=ico.clone();g.scale(s,s*.75,s);g.rotateY(rnd(0,6));
    const X=cx+Math.cos(th)*r*rx*.95,Y=cy+y*ry*.95,Z=cz+Math.sin(th)*r*rz*.95;g.translate(X,Y,Z);ells.push([X,Y,Z,s*.88,s*.66,s*.88]);add(g)}
  return cullHidden(mergeGeometries(geos.map(g=>g.toNonIndexed?g.index?g.toNonIndexed():g:g)),ells);
}
/* a cluster is mostly overlap: drop every triangle that sits wholly inside another blob. Nothing you can see changes, the mesh is 2-3x lighter */
function cullHidden(g,ells){
  const p=g.attributes.position.array,keep=[],n=p.length/9;
  for(let t=0;t<n;t++){let hid=false;
    for(const e of ells){let all=true;for(let k=0;k<9;k+=3){const x=(p[t*9+k]-e[0])/e[3],y=(p[t*9+k+1]-e[1])/e[4],z=(p[t*9+k+2]-e[2])/e[5];if(x*x+y*y+z*z>=1){all=false;break}}if(all){hid=true;break}}
    if(!hid)keep.push(t)}
  const o=new THREE.BufferGeometry();
  for(const k in g.attributes){const a=g.attributes[k],w=a.itemSize*3,d=new Float32Array(keep.length*w);keep.forEach((t,i)=>d.set(a.array.subarray(t*w,t*w+w),i*w));o.setAttribute(k,new THREE.BufferAttribute(d,a.itemSize))}
  o.userData.ells=ells;return o}
function treeGeo(s,o){seed=s;
  const parts=[];const trunk=new THREE.CylinderGeometry(.22,.42,3.2,7,3);trunk.translate(0,1.6,0);
  const tp=trunk.attributes.position;for(let i=0;i<tp.count;i++){const y=tp.getY(i);tp.setX(i,tp.getX(i)+Math.sin(y*.9)*.12)}
  trunk.computeVertexNormals();const tc=[],T=col(o.trunk);for(let i=0;i<tp.count;i++){const k=.75+.25*tp.getY(i)/3.2;tc.push(T.r*k,T.g*k,T.b*k)}
  trunk.setAttribute('color',new THREE.Float32BufferAttribute(tc,3));parts.push(trunk.toNonIndexed());
  parts.push(blobCluster({n:110,rx:2.3,ry:1.6,rz:2.2,leaf:.5,cy:4.2,top:o.leafTop,bot:o.leafBot}));
  for(let k=0;k<3;k++){const a=k*2.1+rnd(0,1);parts.push(blobCluster({n:50,rx:1.3,ry:1.05,rz:1.3,leaf:.42,cx:Math.cos(a)*1.6,cy:3.6+rnd(-.2,.6),cz:Math.sin(a)*1.6,top:o.leafTop,bot:o.leafBot}))}
  return cullHidden(mergeGeometries(parts),parts.flatMap(q=>q.userData.ells||[]));
}
const foliageMat=()=>new THREE.MeshLambertMaterial({vertexColors:true});
// hedge: leans away from the hero and jiggles while brushed, like the grass
function hedgeMat(){const m=foliageMat();
  m.onBeforeCompile=s=>{s.uniforms.uT=GU.uT;s.uniforms.uP=GU.uP;
    s.vertexShader='uniform float uT;uniform vec2 uP;\n'+s.vertexShader.replace('#include <project_vertex>',`
      vec4 wpos=modelMatrix*instanceMatrix*vec4(transformed,1.);
      vec3 root=(modelMatrix*instanceMatrix*vec4(0.,-.6,0.,1.)).xyz;
      float h=clamp(wpos.y-root.y,0.,2.5);
      vec2 d=root.xz-uP;float dist=length(d);float push=smoothstep(2.6,.6,dist);
      vec2 dir=d/max(dist,.001);float jig=sin(uT*13.+root.x*1.7+root.z*1.3)*.5+sin(uT*7.+root.z)*.5;
      wpos.xz+=dir*push*h*.32+vec2(jig,-jig)*push*h*.06;
      wpos.y-=push*h*.08;
      vec4 mvPosition=viewMatrix*wpos;gl_Position=projectionMatrix*mvPosition;`)};
  return m}


function skyDome(top,hor){
  const m=new THREE.ShaderMaterial({side:THREE.BackSide,depthWrite:false,fog:false,uniforms:{a:{value:col(top)},b:{value:col(hor)}},
    vertexShader:'varying vec3 v;void main(){v=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:'uniform vec3 a,b;varying vec3 v;void main(){float t=clamp(v.y*1.6,0.,1.);gl_FragColor=vec4(mix(b,a,pow(t,.7)),1.);}'});
  const s=new THREE.Mesh(new THREE.SphereGeometry(300,32,16),m);s.renderOrder=-1;return s;
}
// ground plane coloured by the same patch noise as the grass, so gaps between blades blend in
function groundPlane(o,size,y,seg,mask){
  const g=new THREE.PlaneGeometry(size,size,seg,seg).rotateX(-Math.PI/2);const p=g.attributes.position,c=[],moss=[],A=col(o.gA),B=col(o.gB),MA=col('#4f8067'),MB=col('#a1bea0'),t=new THREE.Color(),mt=new THREE.Color();
  for(let i=0;i<p.count;i++){const x=p.getX(i),z=p.getZ(i);const n=fbm(x*.07,z*.07),blend=clamp((n-.3)*1.6);t.copy(A).lerp(B,blend).multiplyScalar(.8);mt.copy(MA).lerp(MB,blend).multiplyScalar(.8);
    if(o.flowers){const f=fbm(x*.11+40,z*.11-7);if(f>.62){const flower=col(o.flowers).multiplyScalar(.8),amount=clamp((f-.62)*6)*.8;t.lerp(flower,amount)}}
    c.push(t.r,t.g,t.b);moss.push(mt.r,mt.g,mt.b)}
  g.setAttribute('color',new THREE.Float32BufferAttribute(c,3));
  g.userData.meadowColors=g.attributes.color.array.slice();g.userData.mossColors=new Float32Array(moss);
  const m=new THREE.Mesh(g,new THREE.MeshLambertMaterial({vertexColors:true}));m.position.y=y;m.receiveShadow=true;
  m.onBeforeCompile=s=>{
    s.uniforms.uLair=U.uLair;
    s.vertexShader='varying vec2 realmXZ;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nrealmXZ=position.xz;');
    s.fragmentShader=realmTint+s.fragmentShader.replace('#include <color_fragment>','#include <color_fragment>\ndiffuseColor.rgb=tintRealm(diffuseColor.rgb);');
  };
  return m;
}
function grassField(o,count,inside,y=0,span=48){
  const mesh=new THREE.InstancedMesh(BLADE,grassMat(),count);mesh.receiveShadow=true;mesh.frustumCulled=false;
  const M=new THREE.Matrix4(),q=new THREE.Quaternion(),e=new THREE.Euler(),A=col(o.gA),B=col(o.gB),MA=col('#4f8067'),MB=col('#a1bea0'),F=o.flowers&&col(o.flowers),t=new THREE.Color(),mt=new THREE.Color(),moss=new Float32Array(count*3);let n=0,guard=0;
  while(n<count&&guard++<count*6){const x=rnd(-span,span),z=rnd(-span,span);const k=inside(x,z);if(k<=0)continue;
    const nz=fbm(x*.07,z*.07),tall=.75+.5*fbm(x*.2+3,z*.2)+rnd(-.12,.12);
    const h=.36*tall*k,w=.17*rnd(.85,1.15);e.set(rnd(-.08,.08),rnd(0,Math.PI*2),rnd(-.08,.08));q.setFromEuler(e);
    M.compose(new THREE.Vector3(x,y,z),q,new THREE.Vector3(w,h,w));mesh.setMatrixAt(n,M);
    const blend=clamp((nz-.3)*1.6+rnd(-.08,.08));t.copy(A).lerp(B,blend);mt.copy(MA).lerp(MB,blend);
    if(F){const f=fbm(x*.11+40,z*.11-7);if(f>.62&&rand()<clamp((f-.62)*6))t.copy(F).multiplyScalar(rnd(.95,1.1))}
    mesh.setColorAt(n,t);moss.set([mt.r,mt.g,mt.b],n*3);n++}
  mesh.count=n;mesh.userData.meadowColors=mesh.instanceColor.array.slice();mesh.userData.mossColors=moss;return mesh;
}
function scatterDaisies(o,grp,inside,y=0){
  const n=Math.round(96*96*o.daisy*(PHONE?.6:1));const g=new THREE.IcosahedronGeometry(.07,0);
  const m=new THREE.InstancedMesh(g,new THREE.MeshBasicMaterial({color:col('#fff6e0').multiplyScalar(1.8)}),n);const M=new THREE.Matrix4();let k=0,guard=0;
  while(k<n&&guard++<n*20){const x=rnd(-40,40),z=rnd(-40,40);if(inside(x,z)<.8)continue;M.makeTranslation(x,y+.36+rnd(0,.1),z);m.setMatrixAt(k++,M)}
  m.count=k;grp.add(m);
}
function tileInstances(grp,cell){
  const M=new THREE.Matrix4(),C=new THREE.Color();
  for(const src of [...grp.children]){if(!src.isInstancedMesh||!src.count)continue;const tiles=new Map();
    for(let i=0;i<src.count;i++){src.getMatrixAt(i,M);const k=Math.floor(M.elements[12]/cell)+','+Math.floor(M.elements[14]/cell);(tiles.get(k)||tiles.set(k,[]).get(k)).push(i)}
    for(const ids of tiles.values()){const m=new THREE.InstancedMesh(src.geometry,src.material,ids.length);
      ids.forEach((id,j)=>{src.getMatrixAt(id,M);m.setMatrixAt(j,M);if(src.instanceColor){src.getColorAt(id,C);m.setColorAt(j,C)}});
      m.castShadow=src.castShadow;m.receiveShadow=src.receiveShadow;m.renderOrder=src.renderOrder;if(src.customDepthMaterial)m.customDepthMaterial=src.customDepthMaterial;m.computeBoundingSphere();grp.add(m)}
    grp.remove(src)}
}
function hedgeRing(o,grp,R,y,yOff=0,sc=1){
  const vars=[0,1,2].map(i=>{seed=40+i;return blobCluster({n:46,rx:1,ry:.75,rz:1,leaf:.36,top:o.hedge[0],bot:o.hedge[1]})});
  const meshes=vars.map(g=>{const m=new THREE.InstancedMesh(g,hedgeMat(),200);m.castShadow=true;m.receiveShadow=true;m.count=0;grp.add(m);return m});
  const M=new THREE.Matrix4(),q=new THREE.Quaternion();seed=77;
  const put=(x,z)=>{const m=meshes[Math.floor(rand()*3)],s=rnd(.85,1.35)*sc;q.setFromAxisAngle(new THREE.Vector3(0,1,0),rnd(0,6));
    M.compose(new THREE.Vector3(x,y+yOff*s+s*.3,z),q,new THREE.Vector3(s*1.15,s,s*1.15));m.setMatrixAt(m.count++,M)};
  for(let d=-R;d<=R;d+=1.25){put(d,R+rnd(-.15,.15));put(d,-R+rnd(-.15,.15));put(R+rnd(-.15,.15),d);put(-R+rnd(-.15,.15),d)}
}
function forest(o,grp,place,count,y=0){
  const vars=[1,2,3].map(s=>treeGeo(s*13,o));
  const meshes=vars.map(g=>{const m=new THREE.InstancedMesh(g,foliageMat(),count);m.castShadow=true;m.receiveShadow=true;m.count=0;grp.add(m);return m});
  const M=new THREE.Matrix4(),q=new THREE.Quaternion();seed=99;let n=0,guard=0;
  while(n<count&&guard++<count*30){const x=rnd(-70,70),z=rnd(-70,70);if(!place(x,z))continue;const s=rnd(.8,1.35);
    q.setFromAxisAngle(new THREE.Vector3(0,1,0),rnd(0,6));M.compose(new THREE.Vector3(x,y,z),q,new THREE.Vector3(s,s*rnd(.9,1.1),s));
    const m=meshes[n%3];m.setMatrixAt(m.count++,M);n++}
}

const o={sky:['#9477ac','#e8ae8c'],fog:'#c0a094',hemi:['#f0d6cc','#66783a',1.3],sun:['#ffcf85',1.7,[16,12,-4]], /* day, a notch below the original golden hour so the bloom shows (2026-12-02) */
     ground:'#85a13f',gA:'#819d40',gB:'#adb95a',flowers:'#ffe27a',daisy:.0008,
     leafTop:'#a1b44d',leafBot:'#476228',trunk:'#64402d',hedge:['#a1b44d','#476228'],edge:'hedge'}
seed=7;scene.background=col(o.fog);scene.fog=new THREE.Fog(col(o.fog),70,170);const meadowSky=skyDome(o.sky[0],o.sky[1]);scene.add(meadowSky);
hemi.color.copy(col(o.hemi[0]));hemi.groundColor.copy(col(o.hemi[1]));hemi.intensity=o.hemi[2]*1.4;
sun.color.copy(col(o.sun[0]));sun.intensity=o.sun[1]*1.55;
const world=new THREE.Group();scene.add(world);
const meadowGround=groundPlane(o,200,0,120),meadowGrass=grassField(o,APP?90000:PHONE?38000:120000,(x,z)=>{const d=Math.max(Math.abs(x),Math.abs(z)),R=APP?ARENA+14:36;return d<R?1:clamp(1-(d-R)/8)},...(APP?[0,ARENA+22]:[]));
world.add(meadowGround,meadowGrass);
scatterDaisies(o,world,(x,z)=>Math.max(Math.abs(x),Math.abs(z))<ARENA?1:0);
window.ENV={world,sky:meadowSky,h0:world.children.length};
let mossFar=null,mossHorizon=null,mossSky=null;const normalSky=meadowSky.geometry;
ENV.setMossGround=on=>{
  if(on&&!mossFar){const saved=seed;mossFar=grassField(o,PHONE?16000:45000,(x,z)=>{const d=Math.max(Math.abs(x),Math.abs(z));return d<40?0:d<128?1:clamp(1-(d-128)/12)},0,140);seed=saved;scene.add(mossFar);
    mossFar.instanceColor.array.set(mossFar.userData.mossColors);mossFar.instanceColor.needsUpdate=true;
    mossHorizon=groundPlane(o,600,-.02,80);mossHorizon.geometry.attributes.color.array.set(mossHorizon.geometry.userData.mossColors);mossHorizon.geometry.attributes.color.needsUpdate=true;scene.add(mossHorizon);
    mossSky=new THREE.SphereGeometry(300,96,48)}
  for(const [obj,attr] of [[meadowGround.geometry,meadowGround.geometry.attributes.color],[meadowGrass,meadowGrass.instanceColor]]){attr.array.set(on?obj.userData.mossColors:obj.userData.meadowColors);attr.needsUpdate=true}
  if(mossFar)mossFar.visible=on;if(mossHorizon)mossHorizon.visible=on;meadowSky.geometry=on?mossSky:normalSky;
};
ENV.mossFoliage=(group,[start,turn,room])=>{
  const saved=seed,colors={trunk:'#383730',leafTop:'#4c6e46',leafBot:'#1e372e'};
  const tree=treeGeo(53,colors),bush=blobCluster({n:40,rx:1.3,ry:.75,rz:1.18,top:'#67977a',bot:'#375c4b'});
  const mat=foliageMat();
  const add=(geo,x,y,z,scale,angle)=>{
    const mesh=new THREE.Mesh(geo,mat);
    mesh.position.set(x,y,z);mesh.scale.setScalar(scale);mesh.rotation.y=angle;
    mesh.castShadow=true;mesh.receiveShadow=true;group.add(mesh);
  };
  for(const side of [-1,1]){
    for(let i=0;i<6;i++){
      const u=i/5,z=turn.z+(start.z-turn.z)*u,x=turn.x+(start.x-turn.x)*u;
      add(bush,x+side*(8.9+(i%2)*1.2),.52,z,.82+(i%3)*.22,i);
      if(i%2===0)add(tree,x+side*(13.3+(i%3)),0,z+1,.8+i*.06,i*.8);
    }
  }
  for(let i=0;i<13;i++){
    const a=Math.PI*.42+i*Math.PI*.098,d=room.r+5.5+i%3;
    add(bush,room.x+Math.sin(a)*d,.55,room.z+Math.cos(a)*d,1.05+(i%4)*.18,i);
    if(i%2===0)add(tree,room.x+Math.sin(a)*(d+3),0,room.z+Math.cos(a)*(d+3),.94+(i%3)*.14,i*.7);
  }
  seed=saved;
};
hedgeRing(o,world,ARENA+.9,0);ENV.h1=world.children.length;MM_HEDGE=(grp,R,y,sc)=>{const sd=seed;hedgeRing(o,grp,R,y,0,sc);seed=sd};
forest(o,world,(x,z)=>{const d=Math.max(Math.abs(x),Math.abs(z));return APP?d>ARENA+3&&d<ARENA+23&&rand()<(d<ARENA+9?.45:1):d>24&&d<62&&rand()<(d<30?.45:1)},APP?200:PHONE?70:110);ENV.f1=world.children.length;
if(APP)tileInstances(world,18); /* big map: cut grass, flowers, hedges and trees into tiles so off-screen ones are not drawn */
ENV.kit={tileInstances,grass:meadowGrass,blobCluster,treeGeo,foliageMat,hedgeMat,rand,seeded(n,f){const s=seed;seed=n;try{return f()}finally{seed=s}}}; /* the royale courtyard grows the same plants */
}

// ================= elements =================
const EL={fire:{beats:'nature',c:'#ff7a45',blade:['#ffc2a0','#b8401a'],hex:0xff7a45},water:{beats:'fire',c:'#4cc3ff',blade:['#c6ecff','#2a74ad'],hex:0x4cc3ff},nature:{beats:'water',c:'#5fe08f',blade:['#c2f5d3','#1f8a4c'],hex:0x5fe08f},gem:{beats:null,c:'#ffe9a8',blade:['#fff6dc','#cf9226'],hex:0xe8a52a}};
const ELS=['fire','water','nature'];
const mult=(a,d)=>EL[a].beats===d?1.5:EL[d].beats===a?.67:1;
const counterOf=d=>ELS.find(k=>EL[k].beats===d);
function badgeTex(el){const cv=document.createElement('canvas');cv.width=cv.height=64;const c=cv.getContext('2d');c.fillStyle=EL[el].c;c.beginPath();c.arc(32,32,30,0,Math.PI*2);c.fill();
  c.strokeStyle='#121829';c.fillStyle='#121829';c.lineWidth=5;c.lineJoin='round';c.save();c.translate(8,8);c.scale(2,2);
  const p=new Path2D(el==='fire'?'M12 3c1 4 5 5 5 10a5 5 0 0 1-10 0c0-3 2-4 2-6 2 1 3 3 3 3s0-4 0-7z':el==='water'?'M12 3c3 5 6 8 6 12a6 6 0 0 1-12 0c0-4 3-7 6-12z':'M5 19C5 9 11 5 20 4c-1 9-5 15-15 15z');c.fill(p);c.restore();
  const t=new THREE.CanvasTexture(cv);return t}
const BADGE={};ELS.forEach(k=>BADGE[k]=new THREE.SpriteMaterial({map:badgeTex(k),depthTest:false}));

