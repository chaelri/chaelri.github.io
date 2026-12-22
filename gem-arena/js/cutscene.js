'use strict';
/* ================= cutscene director: real 3D shots in the game world, depth blur, cream subtitle card =================
   Runs in menu state (G.title) like the dialogue. Shots are written in set coordinates: x = Kael's left, y = up, z = toward the battle camera;
   cW() maps them into the world so the landing spot (z = 13.3) is the hero's spawn. After the last shot the game camera takes over and cutBlend()
   glides from the cutscene pose into it, so there is no cut. ?cut=1 forces the 1-1 cutscene even when the stage is already cleared. */
const CTS={on:false,T:0,ts:1,res:null,ci:0,crackT:-1,jumped:false,landed:false,fin:false,done:false,snap:null,blend:null,set:null,bokeh:null,follow:null,o:{x:0,z:0},
  force:new URLSearchParams(location.search).has('cut'),kp:new THREE.Vector3(),cam:{pos:new THREE.Vector3(),look:new THREE.Vector3(),fov:30,ap:0,mb:.012,focus:null,shake:0}};
const cEase=x=>{x=Math.min(1,Math.max(0,x));return x*x*(3-2*x)}; // clamped: the game's ease() runs away outside 0..1
const CUT_JUMP=24.6,CUT_LAND=26.3,cLerp=(a,b,t)=>a+(b-a)*t;
function cW(x,y,z){const ux=Math.sin(YAW),uz=Math.cos(YAW),rx=Math.cos(YAW),rz=-Math.sin(YAW);return new THREE.Vector3(CTS.o.x+x*rx+(z-13.3)*ux,y,CTS.o.z+x*rz+(z-13.3)*uz)}
const cD=(x,z)=>new THREE.Vector3(x*Math.cos(YAW)+z*Math.sin(YAW),0,-x*Math.sin(YAW)+z*Math.cos(YAW)); // a direction in set coordinates
const cLV=(a,b,t)=>a.clone().lerp(b,t);

function cutInit(){
  if(CTS.bokeh)return;
  CTS.bokeh=new BokehPass(scene,camera,{focus:10,aperture:.0005,maxblur:.012});CTS.bokeh.enabled=false;
  const i=composer.passes.findIndex(p=>p instanceof OutputPass);composer.insertPass(CTS.bokeh,i<0?composer.passes.length:i);
}
/* the set: a stone tower at the academy's edge, the crown crystal, and the shards that rain out of it */
function cutBuild(){
  const g=new THREE.Group();g.position.copy(cW(0,0,0));g.rotation.y=YAW;
  const stone=gemMat('#f3e6c8','#bfa57a',.45),trim=gemMat('#d9bc8c','#9a7f55',.4);
  const bx=(w,h,d,x,y,z,m)=>{const b=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),m);b.position.set(x,y,z);b.castShadow=true;g.add(b);addHull(b,.1,OL_BLACK);return b};
  bx(14,9.1,14,0,4.55,0,stone);bx(16,.8,16,0,9.6,0,trim); // base stops under the slab so the two tops never share a plane (that was the roof shimmer)
  bx(.8,1,16,-7.6,10.4,0,stone);bx(.8,1,16,7.6,10.4,0,stone);bx(16,1,.8,0,10.4,-7.6,stone);bx(4,1,.8,-6,10.4,7.6,stone);bx(4,1,.8,6,10.4,7.6,stone);
  const cg=new THREE.Group();cg.position.set(-24,18,10);g.add(cg);
  const cm=gemMat('#fff0b8','#f0b53c',1);
  const top=new THREE.Mesh(new THREE.ConeGeometry(2,3.4,4).rotateY(Math.PI/4),cm),bot=new THREE.Mesh(new THREE.ConeGeometry(2,3.4,4).rotateY(Math.PI/4).rotateX(Math.PI),cm);
  top.position.y=1.7;bot.position.y=-1.7;cg.add(top,bot);addHull(top,.1,OL_BLACK);addHull(bot,.1,OL_BLACK);
  const orb=[];for(let i=0;i<6;i++){const m=new THREE.Mesh(new THREE.OctahedronGeometry(.45),gemMat('#fff6d0','#f4c25a',1));cg.add(m);orb.push(m)}
  const ring=new THREE.Mesh(new THREE.TorusGeometry(1,.07,6,64).rotateX(Math.PI/2),new THREE.MeshBasicMaterial({color:0xfff0c0,transparent:true,opacity:0,fog:false,depthWrite:false}));ring.position.set(-24,18,10);g.add(ring);
  scene.add(g);
  const NS=150,sm=new THREE.InstancedMesh(new THREE.OctahedronGeometry(.55),new THREE.MeshStandardMaterial({flatShading:true,roughness:.3,metalness:.2,emissive:0x443355}),NS),col=new THREE.Color(),sh=[],c0=cW(-24,18,10);
  for(let i=0;i<NS;i++){col.setHSL(i%5===0?.12:.5+Math.random()*.28,.75,.62);sm.setColorAt(i,col);
    const a=(Math.random()-.35)*1.2+.15,sp=8+Math.random()*16,v=cD(Math.cos(a)*sp,Math.sin(a)*sp*.9+Math.random()*4);v.y=16+Math.random()*14;
    sh.push({born:17.8+Math.random()*.9,p:c0.clone(),v,r:new THREE.Vector3(Math.random()*6,Math.random()*6,Math.random()*6),s:.8+Math.random()*1.3,landed:false,flat:0})}
  sm.frustumCulled=false;scene.add(sm);
  CTS.set={g,top,bot,orb,ring,cg,sm,sh,NS,dum:new THREE.Object3D()};
}
function cutShards(dt,fade=0){const s=CTS.set,d=s.dum;
  for(let i=0;i<s.NS;i++){const q=s.sh[i];
    if(CTS.T<q.born){d.position.set(0,-50,0);d.scale.setScalar(.001)}
    else{if(!q.landed){q.v.y-=17*dt;q.p.addScaledVector(q.v,dt);q.r.x+=dt*2.3;q.r.z+=dt*1.7;if(q.p.y<.35){q.p.y=.35;q.landed=true;q.flat=CTS.T}}
      d.position.copy(q.p);d.rotation.set(q.r.x,q.r.y,q.r.z);d.scale.setScalar(Math.max(.001,q.s*(1+(q.landed?.18*Math.exp(-(CTS.T-q.flat)*3):0))*(1-fade)))}
    d.updateMatrix();s.sm.setMatrixAt(i,d.matrix)}
  s.sm.instanceMatrix.needsUpdate=true}

/* ---- the shots ---- */
function cutPose(dt){
  const T=CTS.T,c=CTS.cam,K=CTS.kp;c.focus=null;c.mb=.012;
  if(T<5.5){const u=cEase(T/5.5);c.pos=cLV(cW(34,46,52),cW(13,13.4,17),u);c.look=cLV(cW(-2,14,12),cW(0,10.9,6),u);c.fov=cLerp(40,32,u);c.ap=.0003}
  else if(T<10){const u=(T-5.5)/4.5,e=cEase(u);c.pos=cLV(cW(2,10.3,12.2),cW(1.2,11,11),e);c.look=cLV(cW(.15,10.4,6.2),cW(0,12,6.2),cEase((u-.3)/.5));c.fov=cLerp(30,27,e);c.ap=.001}
  else if(T<14.5){const u=(T-10)/4.5;c.pos=cLV(cW(-1.8,12.4,.6),cW(-1.7,12.3,-.2),cEase(u));c.look=cW(.8,9,28);c.focus=cLerp(6.5,28,cEase((u-.2)/.5));c.fov=32;c.ap=.0007}
  else if(T<19){const u=(T-14.5)/4.5;c.pos=cLV(cW(4.6,12.6,3.2),cW(-2.6,12.3,3),cEase(u));c.look=cW(-24,17,10);c.fov=cLerp(30,19,cEase(u));c.ap=.0009}
  else if(T<24){const w=cEase((T-19)/2.4),v=cEase((T-22.4)/1.2);c.pos=cW(6,11.2,0);c.look=cLV(cLV(cW(-24,17,10),cW(-14,22,14),w),cW(0,11,6.2),v);c.fov=36;c.ap=.0004;c.mb=.005;c.focus=cLerp(30,14,w)} // calm: a low shot that keeps the horizon and the shards in frame, no whip to an empty sky
  else if(T<CUT_LAND){const des=K.clone().add(cD(3.5,9));des.y=Math.max(2.2,K.y+1.8);if(!CTS.follow)CTS.follow=des.clone();CTS.follow.lerp(des,1-Math.exp(-5*dt));c.pos=CTS.follow.clone();c.look=new THREE.Vector3(K.x,K.y+1.1,K.z);c.fov=cLerp(34,30,cEase((T-24)/2.3));c.ap=.0005}
  c.shake=0;if(T>15.4&&T<17.4)c.shake=.04*cEase((T-15.4)/2);if(T>=17.4&&T<20)c.shake=.2*Math.exp(-(T-17.4)*1.6);if(T>=CUT_LAND-.1)c.shake=.25*Math.exp(-(T-CUT_LAND+.1)*5);
}
const CUT_SUBS=[[5.9,8.2,'kael','Everybody down there! I am going to be the greatest Prism Warden in history!'],[8.2,10,'kael','Write it down!'],[10.5,12.6,'gild','Kael! Get down from there!'],[12.7,14.4,'kael','I will do it with the worst gem in the school! None of you has an excuse!'],[15.2,17.2,'gild','Kael... the crown is humming. That is not a good sound.'],[18.4,19.8,'gild','It has cracked!'],[23.2,24.5,'gild','Somebody has to go.'],[24.5,25.6,'kael','Me!']];
const CUT_CUES=[[5.8,()=>hero.play('idle3')],[14.6,()=>hero.play('idle2')],[17.4,()=>{CTS.crackT=CTS.T;sfx('roar')}],[CUT_JUMP,()=>{CTS.jumped=true;hero.play('jump2')}],[CUT_LAND,()=>{CTS.landed=true;hero.play('idle');sfx('wave');CTS.fin=true}]];

function cutStep(dt){
  if(CTS.script){sceneStep(dt);return}
  const S=CTS.set,want=(CTS.T>19.4&&CTS.T<22.2)?.5:1;CTS.ts+=(want-CTS.ts)*Math.min(1,dt*9);const sdt=dt*CTS.ts;CTS.T+=sdt;const T=CTS.T;
  while(CTS.ci<CUT_CUES.length&&T>=CUT_CUES[CTS.ci][0]){CUT_CUES[CTS.ci][1]();CTS.ci++}
  if(CTS.jumped&&!CTS.landed){const t=T-CUT_JUMP;CTS.kp.copy(cW(0,Math.max(0,10+5.5*t-7*t*t),6.2+4.2*t))}
  if(CTS.landed)CTS.kp.copy(cW(0,0,13.3));
  hero.g.position.copy(CTS.kp);hero.g.rotation.y=YAW;hero.update(sdt);
  if(!CTS.jumped){const ar=armR.rotation,er=elR.rotation;armL.rotation.set(ar.x,-ar.y,-ar.z);elL.rotation.set(er.x,-er.y,-er.z);armR.rotation.set(0,0,armR.userData.s*.1);elR.rotation.set(-.12,0,0)}
  const hum=clamp((T-15.2)/2.2);S.orb.forEach((m,i)=>{const a=T*(1.1+hum*2.5)+i*Math.PI/3,r=3.6+hum*.6;m.position.set(Math.cos(a)*r,Math.sin(a*.7)*1.2,Math.sin(a)*r);m.rotation.y=T*2});
  if(CTS.crackT>0){const u=clamp((T-CTS.crackT)/1.4),e=cEase(u),r=clamp((T-CTS.crackT)/1.6);
    S.top.position.y=1.7+e*2.2;S.top.rotation.z=e*.7;S.bot.position.y=-1.7-e*2.2;S.bot.rotation.z=-e*.6;S.ring.scale.setScalar(1+r*60);S.ring.material.opacity=.9*(1-r)}
  cutShards(sdt);
  const s=CUT_SUBS.find(x=>T>=x[0]&&T<x[1]),box=document.querySelector('#dlg .dlC');
  if(s){if($('dlT').textContent!==s[3]){$('dlN').textContent=s[2];$('dlT').textContent=s[3]}box.style.opacity=1}else box.style.opacity=0;
  cutPose(dt);
  if(CTS.fin&&!CTS.done){CTS.done=true;cutEnd()}
}
function cutTick(raw){if(CTS.on)cutStep(raw)}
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
  const S=CTS.set;if(S){scene.remove(S.g);scene.remove(S.sm);S.sm.dispose();CTS.set=null}
  if(CTS.bokeh)CTS.bokeh.enabled=false;camera.fov=30;camera.updateProjectionMatrix();P.inv=Math.max(P.inv||0,2);
  const w=G.wGo,run=G.runId;G.wGo=0;setTimeout(()=>{if(G.runId===run&&!G.title)G.wGo=w},1500); // a beat to look around before the monsters rise
  const v=cutVeil();requestAnimationFrame(()=>requestAnimationFrame(()=>{G.intro=0; // two frames: let the stage draw once first
    v.animate([{opacity:1},{opacity:0}],{duration:900,easing:'ease-out',fill:'forwards'}).onfinish=()=>v.remove()}));
}
function cutSkip(){if(CTS.script){sceneEnd();return}let n=0;while(CTS.on&&!CTS.fin&&n++<3000)cutStep(1/30)}
function playCutscene(id){
  return new Promise(res=>{
    cutInit();if(CTS.set){scene.remove(CTS.set.g);scene.remove(CTS.set.sm);CTS.set=null}
    Object.assign(CTS,{script:false,on:true,T:0,ts:1,res,ci:0,crackT:-1,jumped:false,landed:false,fin:false,done:false,follow:null,snap:null,blend:null,o:{x:P.x,z:P.z}});
    CTS.kp.copy(cW(0,10,6.2));cutBuild();
    battleWarden.show(false);hero.setPalette(skinOf('sword'));setWeapon('sword');setKnight(true);setScout(false);sword.visible=bow.visible=false;backSword.visible=true;backBow.visible=false;
    hero.g.visible=true;hero2.g.visible=false;for(const k in DL.npc)DL.npc[k].g.visible=false;hero.g.scale.setScalar(1);hero.play('idle');
    document.body.classList.add('cut');document.querySelector('#dlg .dlC').style.opacity=0;SCR.go('dlg');
    cutStep(1/60);
  });
}
$('dlSkip').addEventListener('click',()=>{if(CTS.on)cutSkip()});
