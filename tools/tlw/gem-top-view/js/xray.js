'use strict';
/* ================= see-through: nothing may hide the hero in a zoomed-in shot =================
   Only in close-ups (finisher, victory, ultimates, boss intro). Walls between the camera and the hero turn to glass (like the gate) inside a circle.
   Monsters and rocks in the way turn into a faint dither with their outline.
   Uniform per circle: x, y (pixels), radius, view depth; only fragments nearer than that depth are touched. */
const XR={wa:{value:new THREE.Vector4()},wb:{value:new THREE.Vector4()},ga:{value:new THREE.Vector4()},gb:{value:new THREE.Vector4()}};
const XR_HEAD='uniform vec4 uXa,uXb;bool xIn(vec4 c){return c.z>0.&&1./gl_FragCoord.w<c.w&&distance(gl_FragCoord.xy,c.xy)<c.z;}\n';
function xrayPatch(mat,ghost){
  if(!mat||mat.userData.xr)return;mat.userData.xr=true;const prev=mat.onBeforeCompile,key=(ghost?'xrG':'xrW')+prev.toString();
  mat.onBeforeCompile=(sh,r)=>{prev.call(mat,sh,r);sh.uniforms.uXa=ghost?XR.ga:XR.wa;sh.uniforms.uXb=ghost?XR.gb:XR.wb;
    sh.fragmentShader=XR_HEAD+sh.fragmentShader.replace(/void\s+main\s*\(\s*(void)?\s*\)\s*\{/,m=>m+(ghost?'if((xIn(uXa)||xIn(uXb))&&mod(floor(gl_FragCoord.x*.5)+2.*floor(gl_FragCoord.y*.5),4.)>.5)discard;':'if(xIn(uXa)||xIn(uXb))discard;'))};
  mat.customProgramCacheKey=()=>key;mat.needsUpdate=true}
// inside the cut a wall turns into the same faceted blue glass as the gate: a faint additive pane and light facet lines
const xrGlassMat=(rgb,a,add)=>new THREE.ShaderMaterial({transparent:true,depthWrite:false,blending:add?THREE.AdditiveBlending:THREE.NormalBlending,uniforms:{uXa:XR.wa,uXb:XR.wb},
  vertexShader:'void main(){gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader:XR_HEAD+'void main(){if(!(xIn(uXa)||xIn(uXb)))discard;gl_FragColor=vec4('+rgb+','+a+');}'});
const xrPane=xrGlassMat('.494,.769,1.',.16,true),xrFacet=xrGlassMat('.812,.914,1.',.5,false);
function xrayRoute(g){ // walls and towers (they cast shadows) and their black shells; the flat path stays solid
  if(g.userData.xr)return;g.userData.xr=true;
  for(const m of [...g.children]){if(!m.isMesh)continue;const shell=m.material.side===THREE.BackSide;if(!shell&&!m.castShadow)continue;
    xrayPatch(m.material,false);if(!shell)g.add(new THREE.Mesh(m.geometry,xrPane),new THREE.LineSegments(new THREE.WireframeGeometry(m.geometry),xrFacet))}}
const xrV=new THREE.Vector3(),xrS=new THREE.Vector2();
function xrCircle(u,x,z,on,gap=1.1){ // gap: how much nearer than the hero's middle a fragment must be
  if(!on){u.value.set(0,0,0,0);return}
  renderer.getDrawingBufferSize(xrS);const W=xrS.x,H=xrS.y;
  xrV.set(x,2.5,z).project(camera);const ty=(xrV.y*.5+.5)*H;
  xrV.set(x,1.1,z);const depth=-xrV.clone().applyMatrix4(camera.matrixWorldInverse).z;xrV.project(camera);const cx=(xrV.x*.5+.5)*W,cy=(xrV.y*.5+.5)*H;
  u.value.set(cx,cy,Math.max(H*.09,Math.min(H*.6,Math.abs(ty-cy)*2.1)),depth-gap)}
function xrayTick(){
  camera.updateMatrixWorld();
  const play=!G.title,close=play&&!!(SS.fin||SS.win||G.bossIntro||ultOn()),fin=play&&SS.fin;
  xrCircle(XR.wa,P.x,P.z,close,.15);xrCircle(XR.wb,fin?SS.fin.x:0,fin?SS.fin.z:0,!!fin,.15); // walls: only while the camera is zoomed in; normal play keeps them solid
  xrCircle(XR.ga,P.x,P.z,close&&!fin);xrCircle(XR.gb,0,0,false); // never fade the monster the last-hit shot is about
  if(NAV)for(const k in RT_GROUPS)if(RT_GROUPS[k].visible)xrayRoute(RT_GROUPS[k]);
  if(!close)return;
  xrayPatch(EB_M,true);xrayPatch(EB_D,true);
  for(const r of rocks)if(r.g.children[0])xrayPatch(r.g.children[0].material,true);
  for(const l of KA.lanes)xrayPatch(l.mat,true);
  if(G.boss&&!(fin&&SS.fin.e===G.boss))G.boss.body.traverse(o=>{if(o.isMesh&&!o.userData.hull&&o.material.isShaderMaterial)xrayPatch(o.material,true)})}
