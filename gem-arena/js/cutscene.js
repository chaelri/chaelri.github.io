'use strict';
/* ================= cutscene plumbing: depth blur, camera, veil and the handoff into the fight =================
   The shots themselves are data (story/scenes.js), played by js/scenes.js in menu state (G.title). ?cut=1 forces the 1-1 opening. */
const CTS={on:false,T:0,res:null,fin:false,done:false,script:false,bokeh:null,o:{x:0,z:0},
  force:new URLSearchParams(location.search).has('cut'),kp:new THREE.Vector3(),cam:{pos:new THREE.Vector3(),look:new THREE.Vector3(),fov:30,ap:0,mb:.012,focus:null,shake:0}};
const cEase=x=>{x=Math.min(1,Math.max(0,x));return x*x*(3-2*x)}; // clamped: the game's ease() runs away outside 0..1
const cLerp=(a,b,t)=>a+(b-a)*t;
function cW(x,y,z){const ux=Math.sin(YAW),uz=Math.cos(YAW),rx=Math.cos(YAW),rz=-Math.sin(YAW);return new THREE.Vector3(CTS.o.x+x*rx+(z-13.3)*ux,y,CTS.o.z+x*rz+(z-13.3)*uz)}
function cutInit(){
  if(CTS.bokeh)return;
  CTS.bokeh=new BokehPass(scene,camera,{focus:10,aperture:.0005,maxblur:.012});CTS.bokeh.enabled=false;
  const i=composer.passes.findIndex(p=>p instanceof OutputPass);composer.insertPass(CTS.bokeh,i<0?composer.passes.length:i);
}
function cutTick(raw){if(CTS.on)sceneStep(raw)}
function cutCam(dt){
  const c=CTS.cam;camera.position.copy(c.pos);camera.position.x+=(Math.random()-.5)*c.shake;camera.position.y+=(Math.random()-.5)*c.shake;
  if(camera.fov!==c.fov){camera.fov=c.fov;camera.updateProjectionMatrix()}camera.lookAt(c.look);
  const b=CTS.bokeh;b.enabled=true;b.uniforms.focus.value=c.focus??camera.position.distanceTo(c.look);b.uniforms.aperture.value=c.ap;b.uniforms.maxblur.value=c.mb;
  sun.position.set(CTS.kp.x+16,12,CTS.kp.z-4);sun.target.position.copy(CTS.kp);
}
/* after the last shot: dip to black, swap the cutscene set for the stage while nothing is visible, fade back in on the game's own zoom.
   (Gliding the camera across did not work: the stage's route is somewhere else, so it popped in mid-move.) */
function cutBlend(LK){camera.lookAt(LK)}
function cutVeil(){let v=$('cutVeil');if(!v){v=document.createElement('div');v.id='cutVeil';v.style.cssText='position:fixed;inset:0;background:#120c06;opacity:0;pointer-events:none;z-index:60';document.body.appendChild(v)}return v}
function cutEnd(){ // CTS.on stays true while the veil closes, so the last shot keeps rendering under it
  const v=cutVeil();v.animate([{opacity:0},{opacity:1}],{duration:550,easing:'ease-in',fill:'forwards'});
  setTimeout(()=>{CTS.on=false;document.body.classList.remove('cut');$('dlg').style.display='none';
    const r=CTS.res;CTS.res=null;if(r)r()},580);
}
function cutHandoff(){ // called right after startGame()+storyBegin(), still behind the veil
  if(CTS.bokeh)CTS.bokeh.enabled=false;camera.fov=30;camera.updateProjectionMatrix();P.inv=Math.max(P.inv||0,2);
  const w=G.wGo,run=G.runId;G.wGo=0;setTimeout(()=>{if(G.runId===run&&!G.title)G.wGo=w},1500); // a beat to look around before the monsters rise
  const v=cutVeil();requestAnimationFrame(()=>requestAnimationFrame(()=>{G.intro=0; // two frames: let the stage draw once first
    v.animate([{opacity:1},{opacity:0}],{duration:900,easing:'ease-out',fill:'forwards'}).onfinish=()=>v.remove()}));
}
$('dlSkip').addEventListener('click',()=>{if(CTS.on)sceneEnd()});
