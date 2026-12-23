'use strict';
/* ================= one hero, two draws =================
   A dressed hero is ~70 little meshes, so nine rivals meant over a thousand draws a frame: that, and the woods, is what made phones lag.
   brFuse() copies every gem part into one mesh (and every outline into a second), and each vertex remembers which joint it hangs from.
   The parts themselves stay in the scene graph, invisible, so poses, weapons and effects keep working on them exactly as before. */
const BR_PARTS=24;
const FUSE_VS=`uniform mat4 uM[${BR_PARTS}];attribute float aId;attribute float fid;attribute vec3 iB;attribute vec3 iE;attribute float iS;
varying vec3 vP;varying float vF;varying vec3 vB;varying vec3 vE;varying float vS;varying vec3 vW;
void main(){vec4 w=uM[int(aId+.5)]*vec4(position,1.);vW=w.xyz;vec4 mv=viewMatrix*w;vP=mv.xyz;vF=fid;vB=iB;vE=iE;vS=iS;gl_Position=projectionMatrix*mv;}`;
const FUSE_POS=`uniform mat4 uM[${BR_PARTS}];attribute float aId;void main(){gl_Position=projectionMatrix*viewMatrix*uM[int(aId+.5)]*vec4(position,1.);}`;
/* the hero's own gem shader, reading its colours from the vertices */
const fuseFS=src=>src.replace(/uniform vec3 uB;/,'varying vec3 vB;').replace(/uniform vec3 uE;/,'varying vec3 vE;').replace(/uniform float uSpec;/,'varying float vS;').replace(/\buB\b/g,'vB').replace(/\buE\b/g,'vE').replace(/\buSpec\b/g,'vS')
  .replace('c+=rm;','if(vS<0.){float up=.5+.5*n.y;c=vB*(.34+.34*up+.7*d);}c+=rm;'); /* vS<0: cloth and steel, matte */
const FUSE_G=new Map(); /* same outfit = same geometry */
function brFuse(out,key,keep=()=>false){
  const root=out.ch.g,shownIn=o=>{for(let q=o;q&&q!==root;q=q.parent)if(!q.visible)return false;return true},parts=[],junk=[];
  root.traverse(o=>{if(o.isLine&&o.geometry!==out.string||o.isMesh&&(o.material.wireframe||o.material.depthTest===false&&!o.visible))junk.push(o)});junk.forEach(o=>o.parent&&o.parent.remove(o)); /* the rig's debug drawings */
  root.traverse(o=>{if(o.isMesh&&!keep(o)&&!o.userData.live&&(o.material.isMeshStandardMaterial||o.material.isShaderMaterial&&o.material.uniforms.uB)&&shownIn(o))parts.push(o)});
  const bones=[],boneOf=o=>{const b=o.parent;let i=bones.indexOf(b);if(i<0)i=bones.push(b)-1;return i};parts.forEach(o=>{o.updateMatrix();boneOf(o)});
  if(!parts.length||bones.length>BR_PARTS)return null;
  let G=FUSE_G.get(key);if(!G){const body=[],hull=[];
    parts.forEach((o,k)=>{const i=boneOf(o),std=o.material.isMeshStandardMaterial,g=o.geometry.index?o.geometry.toNonIndexed():o.geometry,n=g.attributes.position.count,u=o.material.uniforms,cB=std?o.material.color:u.uB.value,cE=std?o.material.color:u.uE.value,q=new THREE.BufferGeometry(),fill=(k,w,...v)=>{const a=new Float32Array(n*w);for(let j=0;j<n;j++)a.set(v,j*w);q.setAttribute(k,new THREE.BufferAttribute(a,w))};
      q.setAttribute('position',g.attributes.position.clone());q.applyMatrix4(o.matrix);if(g.attributes.fid)q.setAttribute('fid',g.attributes.fid.clone());else fill('fid',1,k);
      fill('aId',1,i);fill('iB',3,cB.r,cB.g,cB.b);fill('iE',3,cE.r,cE.g,cE.b);fill('iS',1,std?-1:u.uSpec.value);body.push(q);
      const h=o.userData.hull;if(h){h.updateMatrix();const s=h.geometry,m=s.attributes.position.count,p=new THREE.BufferGeometry();p.setAttribute('position',s.attributes.position.clone());p.applyMatrix4(h.matrix).applyMatrix4(o.matrix);p.setAttribute('aId',new THREE.BufferAttribute(new Float32Array(m).fill(i),1));hull.push(p)}});
    G={body:mergeGeometries(body),hull:hull.length?mergeGeometries(hull):null};for(const g of[G.body,G.hull])if(g)g.boundingSphere=new THREE.Sphere(new THREE.Vector3(0,1.4,0),3.2);FUSE_G.set(key,G)}
  const uM={value:bones.map(()=>new THREE.Matrix4())};while(uM.value.length<BR_PARTS)uM.value.push(uM.value[0]);
  const src=parts.find(o=>o.material.isShaderMaterial).material,mat=stampM(new THREE.ShaderMaterial({uniforms:{...src.uniforms,uM},vertexShader:FUSE_VS,fragmentShader:fuseFS(src.fragmentShader),side:THREE.DoubleSide}));
  const mesh=new THREE.Mesh(G.body,mat);mesh.castShadow=true;
  mesh.customDepthMaterial=new THREE.ShaderMaterial({uniforms:{uM},vertexShader:FUSE_POS,fragmentShader:'#include <packing>\nvoid main(){gl_FragColor=packDepthToRGBA(gl_FragCoord.z);}',side:THREE.DoubleSide});
  const holder=new THREE.Group();holder.add(mesh);
  if(G.hull){const h=new THREE.Mesh(G.hull,new THREE.ShaderMaterial({uniforms:{uM,uC:{value:out.ink=new THREE.Color(0x0a0a12)}},vertexShader:FUSE_POS,fragmentShader:'uniform vec3 uC;void main(){gl_FragColor=vec4(uC,1.);}',side:THREE.BackSide,depthWrite:false,stencilWrite:true,stencilRef:1,stencilFunc:THREE.NotEqualStencilFunc}));h.renderOrder=3;holder.add(h)}
  for(const o of parts){o.layers.disableAll();if(o.userData.hull){const h=o.userData.hull;h.layers.disableAll();h.matrixAutoUpdate=h.matrixWorldAutoUpdate=false}/* never drawn again: no need to place ~70 outlines per rival every frame */o.castShadow=false}
  const zero=new THREE.Matrix4().makeScale(0,0,0);
  const sync=()=>{for(let i=0;i<bones.length;i++)uM.value[i].copy(shownIn(bones[i])?bones[i].matrixWorld:zero)};
  return{mesh,holder,geo:G.body,uM,sync,parts}}
/* the see-through copy a roll leaves behind */
function brFuseGhost(f,color,op){
  const uM={value:f.uM.value.map(m=>m.clone())},uO={value:op},mt=new THREE.ShaderMaterial({uniforms:{uM,uC:{value:new THREE.Color(color)},uO},vertexShader:FUSE_POS,fragmentShader:'uniform vec3 uC;uniform float uO;void main(){gl_FragColor=vec4(uC,uO);}',transparent:true});
  mt.opacity=op;const m=new THREE.Mesh(f.geo,mt);m.frustumCulled=false;m.onBeforeRender=()=>{uO.value=mt.opacity};return m}
