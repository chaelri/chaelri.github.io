'use strict';
/* ================= royale: get every shader ready before the fight =================
   A phone builds a shader the first time something is drawn with it, and that freezes the picture for a moment: the first roll, the first moon gate, the first ultimate.
   So once, during the countdown of the first match, one of everything is drawn into the real picture buffer (same format and smoothing, or the graphics chip builds it all again)
   and the next normal frame paints over it. Nothing here is ever seen. js/world.js keeps the shaders alive afterwards. */
let brWarmed=0,brWarmMaps=new Set(); /* 1 = done without rivals (the practice room), 2 = done with them */
function brWarm(){
  const lv=BR.bots.some(q=>q.fuse)?2:1;if(brWarmed>=lv&&brWarmMaps.has(BR_MAP.id))return;brWarmed=lv;brWarmMaps.add(BR_MAP.id);const extra=[],seen=[];
  const put=(geo,mat,o)=>{const m=o||new THREE.Mesh(geo,mat);m.castShadow=true;m.position.set(P.x,.5,P.z);scene.add(m);extra.push(m);return m},bare=new THREE.BufferGeometry().setAttribute('position',shardG.attributes.position);
  /* see-through copies for close-ups, made on clones so the real ones stay cheap to draw */
  const ghost=m=>{const c=m.clone();c.onBeforeCompile=m.onBeforeCompile;c.customProgramCacheKey=m.customProgramCacheKey;c.userData={xr:m.userData.xr};xrayPatch(c,true);return c} /* one that a close-up already patched must not get it twice */;
  try{
    const b=BR.bots.find(q=>q.fuse);if(b)put(0,0,brFuseGhost(b.fuse,0xffffff,.3));
    const k=brCloakMake();k.g.visible=true;k.u.uA.value=.5;k.e.material.opacity=.5;put(0,0,k.g);
    const tex=new THREE.DataTexture(new Uint8Array([255,255,255,255]),1,1);tex.needsUpdate=true;
    const gem=gemMat('#ffffff','#888888',1);put(shardG,gem);put(shardG,ghost(gem));
    const one=new THREE.InstancedMesh(shardG,gem,1);one.setMatrixAt(0,new THREE.Matrix4());put(0,0,one);
    for(const m of[EB_M,EB_D]){const e=ebMake(tGeo.shard,m,1);scene.remove(e.im);e.im.count=1;e.im.setMatrixAt(0,new THREE.Matrix4());put(0,0,e.im);const x=new THREE.InstancedMesh(e.im.geometry,ghost(m),1);x.setMatrixAt(0,new THREE.Matrix4());put(0,0,x)}
    for(const side of[THREE.FrontSide,THREE.BackSide,THREE.DoubleSide])for(const transparent of[false,true])for(const blending of transparent?[THREE.NormalBlending,THREE.AdditiveBlending]:[THREE.NormalBlending]){
      const m=new THREE.MeshBasicMaterial({side,transparent,blending,depthWrite:!transparent,opacity:transparent?.5:1});put(bare,m);put(shardG,m);put(ringG,m)}
    for(const blending of[THREE.NormalBlending,THREE.AdditiveBlending])for(const map of[null,tex]){const s=new THREE.Sprite(new THREE.SpriteMaterial({map,transparent:true,blending,depthWrite:false,opacity:.5}));put(0,0,s)}
    for(const q of BR.bots)if(!q.g.visible){q.g.visible=true;seen.push(()=>q.g.visible=false);if(q.fuse){q.g.updateMatrixWorld(true);q.fuse.sync()}}
    scene.traverse(o=>{if(o.frustumCulled){o.frustumCulled=false;seen.push(()=>o.frustumCulled=true)}}); /* the whole map, not just what the camera sees: first sight of a room costs an upload too */
    renderer.shadowMap.needsUpdate=true;renderer.setRenderTarget(SCENE_RT);renderer.render(scene,camera)
  }catch(e){console.warn('brWarm',e)}
  renderer.setRenderTarget(null);for(const f of seen)f();for(const m of extra)scene.remove(m);renderer.shadowMap.needsUpdate=true}
{const _b=royaleBegin;royaleBegin=function(){const r=_b.apply(this,arguments);brWarm();return r}}
