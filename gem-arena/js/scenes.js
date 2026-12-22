'use strict';
/* ================= scripted cinematics (data in story/scenes.js) on top of the cutscene director (js/cutscene.js) =================
   playScene(id) runs the shots in the academy grounds with the real chibis and monsters. Tap / Enter = next shot, skip = end.
   FOE: the first time a story stage throws a new monster at you, the fight freezes for a close shot and a name card. */
const SC_K=1.45; /* spreads the set out: the chibis are about 2.8 tall and 2 wide */
const SC={list:null,i:0,t:0,d:0,act:{},foes:[],props:[],bits:[],rocks:[],from:{}};
const SC_NAMES={kael:'kael',wren:'wren',sol:'sol',gild:'gild',vale:'lady vale',hollow:'the hollow',tam:'tam',orin:'orin'};
const SC_PAL={gild:'gold',hollow:'hollow',vale:'cyan',tam:'rose',sol:'amethyst'};
function scActor(k){
  if(k==='kael')return hero;if(k==='wren')return hero2;
  const key='sc_'+k;if(DL.npc[key])return DL.npc[key];
  const c=buildGemChibi({palette:SC_PAL[k],joints:true});if(k==='sol')buildDuskWarden(c).show(true);
  const ms=[];c.g.traverse(o=>{if(o.isMesh&&o.material.isShaderMaterial){o.castShadow=true;ms.push(o)}});ms.forEach(o=>addHull(o,.1,OL_BLACK));
  c.g.visible=false;scene.add(c.g);return DL.npc[key]=c;
}
function scView(v){ /* returns [cam0,cam1,look0,look1,fov0,fov1] in set coordinates */
  const[kind,arg='']=v.split(':'),K=SC_K,at=k=>{const a=SC.act[k]||{x:0,z:0},g=(SC.from[k]||{}).to;return{x:(g?g[0]:a.x)*K,z:(g?g[1]:a.z)*K}},V=(x,y,z)=>[x,y,z];
  if(kind==='wide')return[V(3.5,6.5,21),V(1,5.2,18),V(0,1,-.8),V(0,1,-.8),34,31];
  if(kind==='sky')return[V(3,1.6,13),V(1.5,1.8,11),V(0,2,0),V(0,9,-12),36,32];
  if(kind==='ground'){const[x,z]=arg.split(',').map(n=>n*K);return[V(x+4,5.5,z+12.5),V(x+1.8,3.8,z+9),V(x,.9,z),V(x,1,z),32,28]}
  if(kind==='two'){const[a,b]=arg.split(',').map(at),x=(a.x+b.x)/2,z=(a.z+b.z)/2,d=11+Math.abs(a.x-b.x)*.8+Math.abs(a.z-b.z)*.5;return[V(x-1.8,3.6,z+d+1),V(x+.6,3.2,z+d),V(x,1,z),V(x,1,z),30,28]}
  const p=at(arg),s=p.x>0?-1:1;
  if(kind==='low')return[V(p.x+s*2.8,.9,p.z+9.5),V(p.x+s*1.6,1,p.z+8.4),V(p.x,1.35,p.z),V(p.x,1.45,p.z),29,27];
  return[V(p.x+s*2.6,3.4,p.z+11),V(p.x+s*1.2,3,p.z+9.8),V(p.x,1,p.z),V(p.x,1.1,p.z),28,26];
}
function scFoe([type,x,z,el,size]){
  const n=fx.length,w=cW(x*SC_K,0,z*SC_K+13.3);spawnEnemy(type,w.x,w.z,el,{elite:false});const e=enemies[enemies.length-1];
  for(const f of fx.splice(n))scene.remove(f.m);
  e.bar.visible=false;e.g.position.y=-3.2;e.g.scale.setScalar(size);e.body.rotation.y=Math.atan2(cW(0,0,13.3).x-w.x,cW(0,0,13.3).z-w.z);SC.foes.push({e,t:0});
}
function scProp([kind,x,y,z]){
  const g=new THREE.Group(),add=(geo,c1,c2,py=0)=>{const m=new THREE.Mesh(geo,gemMat(c1,c2,.8));m.position.y=py;addHull(m,.08,OL_BLACK);g.add(m);return m};
  if(kind==='shard')add(new THREE.OctahedronGeometry(y>4?1.6:.42),'#fff0b8','#f0b53c');
  if(kind==='stone')add(new THREE.CylinderGeometry(.8,1.2,2.4,6),'#d9d3c6','#726a5c',1.2);
  if(kind==='bowl'){add(new THREE.CylinderGeometry(.3,.38,.9,8),'#d9bc8c','#9a7f55',.45);add(new THREE.CylinderGeometry(.46,.28,.34,10),'#e6a57c','#8a4a2c',1.07);add(new THREE.CylinderGeometry(.38,.38,.05,10),'#fbd36f','#b9801e',1.26)}
  if(kind==='letter'){add(new THREE.BoxGeometry(.9,.6,.06),'#fffaf0','#d8c9a8');const s=add(new THREE.OctahedronGeometry(.14),'#ff6b7d','#8a1c2a');s.position.z=.08}
  g.position.copy(cW(x*SC_K,y,z*SC_K+13.3));g.rotation.y=YAW;scene.add(g);SC.props.push({g,kind,y});
}
function scBurst(){const c=['#fbd36f','#74cdb9','#f3a0ab'];for(let i=0;i<40;i++){const m=new THREE.Mesh(shardG,gemMat(c[i%3],'#7a5a30',1));m.position.copy(cW(rnd(-1.5,1.5),rnd(.5,2),13.3+rnd(-4,-1)));m.scale.setScalar(rnd(.6,1.6));scene.add(m);
  SC.bits.push({m,v:new THREE.Vector3(rnd(-4,4),rnd(3,8),rnd(-4,4)),t:0})}}
function scFx(f){
  const[k,who]=f.split(':');
  if(k==='shake'){SC.shake=1;sfx('slam')}
  if(k==='flash'){$('flash').animate([{opacity:.7},{opacity:0}],{duration:600});sfx('nova')}
  if(k==='burst'){scBurst();sfx('shatter');SC.shake=.7}
  if(k==='grey')SC.grey={who,t:0};
}
function scShot(i){
  const s=SC.list[i];SC.i=i;SC.t=0;
  for(const k in s.put||{}){const[x,z,face,anim]=s.put[k],a=scActor(k);SC.act[k]={x,z,face};a.g.visible=true;a.g.scale.setScalar(1);a.play(anim)}
  SC.from={};for(const k in s.go||{}){SC.from[k]={x:SC.act[k].x,z:SC.act[k].z,to:s.go[k]};scActor(k).play('walk')}
  for(const k of s.hide||[]){scActor(k).g.visible=false;delete SC.act[k]}
  for(const k in s.play||{})scActor(k).play(s.play[k]);
  (s.foe||[]).forEach(scFoe);(s.prop||[]).forEach(scProp);if(s.fx)scFx(s.fx);
  SC.d=s.d||Math.max(2.6,1.4+s.s[1].length*.05);SC.view=scView(s.v);
  SC.subj=s.v.startsWith('wide')||s.v==='sky'?null:(s.v.split(':')[1]||'').split(',');
  if(Object.values(s.play||{}).some(a=>a.startsWith('jump'))){const[c0,c1,l0,l1]=SC.view;for(const[c,l]of[[c0,l0],[c1,l1]]){for(const j of[0,2])c[j]=l[j]+(c[j]-l[j])*1.2;l[1]+=.55}} /* headroom for the jump */
  $('dlN').textContent=SC_NAMES[s.s[0]];$('dlT').textContent=s.s[1];
  const box=document.querySelector('#dlg .dlC');box.style.opacity=1;box.animate([{opacity:0,translate:'0 8px'},{opacity:1,translate:'0 0'}],{duration:260,easing:'ease-out'});
}
function sceneStep(dt){
  const s=SC.list[SC.i];SC.t+=dt;CTS.T+=dt;const u=cEase(SC.t/SC.d),[c0,c1,l0,l1,f0,f1]=SC.view,c=CTS.cam;
  const P3=p=>cW(p[0],p[1],p[2]+13.3);
  c.pos=cLV(P3(c0),P3(c1),u);c.look=cLV(P3(l0),P3(l1),u);c.fov=cLerp(f0,f1,u);c.ap=.0007;c.mb=.01;c.focus=null;
  SC.shake=Math.max(0,(SC.shake||0)-dt*.8);c.shake=.22*SC.shake;
  for(const k in SC.from){const f=SC.from[k],a=SC.act[k],q=Math.min(1,SC.t/Math.min(2,SC.d));a.x=cLerp(f.x,f.to[0],q);a.z=cLerp(f.z,f.to[1],q);if(q>=1){scActor(k).play('idle');delete SC.from[k]}}
  for(const k in SC.act){const a=SC.act[k],h=scActor(k); /* anyone standing between the camera and the subject steps out of the shot */
    let block=false;if(SC.subj&&!SC.subj.includes(k)){const p=cW(a.x*SC_K,0,a.z*SC_K+13.3),dx=c.look.x-c.pos.x,dz=c.look.z-c.pos.z,L=Math.hypot(dx,dz)||1,al=((p.x-c.pos.x)*dx+(p.z-c.pos.z)*dz)/L,lat=Math.abs((p.x-c.pos.x)*dz-(p.z-c.pos.z)*dx)/L;block=al>-1&&al<L-1.2&&lat<2}
    h.g.visible=!block;if(block)continue;h.g.position.copy(cW(a.x*SC_K,0,a.z*SC_K+13.3));h.g.rotation.y=YAW+a.face;h.update(dt);
    if(h===hero){const ar=armR.rotation,er=elR.rotation;armL.rotation.set(ar.x,-ar.y,-ar.z);elL.rotation.set(er.x,-er.y,-er.z);armR.rotation.set(0,0,armR.userData.s*.1);elR.rotation.set(-.12,0,0)}}
  for(const f of SC.foes){f.t+=dt;f.e.g.position.y=-3.2+3.2*cEase(f.t/1.8);f.e.flash.value=f.t<.4?.6:0}
  for(const p of SC.props){if(p.kind==='shard'){p.g.rotation.y+=dt*1.4;p.g.position.y=p.y+Math.sin(CTS.T*3)*.12}if(p.kind==='letter'){p.g.position.y=p.y+Math.sin(CTS.T*2)*.08}}
  for(const b of SC.bits){b.t+=dt;b.v.y-=14*dt;b.m.position.addScaledVector(b.v,dt);if(b.m.position.y<.1){b.m.position.y=.1;b.v.set(0,0,0)}else{b.m.rotation.x+=dt*5;b.m.rotation.z+=dt*4}}
  if(SC.grey){const g=SC.grey;g.t+=dt;if(g.t>.9){scActor(g.who).setPalette('hollow');sfx('shatter');SC.grey=null}}
  if(SC.t>=SC.d)sceneNext();
}
function sceneNext(){if(!CTS.on||CTS.fin||!SC.list)return;if(SC.i+1<SC.list.length)scShot(SC.i+1);else sceneEnd()}
function sceneEnd(){if(CTS.fin)return;CTS.fin=CTS.done=true;cutEnd()}
function sceneClear(){
  for(const f of SC.foes){scene.remove(f.e.g);enemies=enemies.filter(o=>o!==f.e)}
  for(const p of SC.props)scene.remove(p.g);for(const b of SC.bits)scene.remove(b.m);
  for(const k in SC.act){const h=scActor(k);h.g.visible=false;if(k==='tam'||k==='sol')h.setPalette(SC_PAL[k])}
  for(const r of SC.rocks)r.g.visible=true;
  Object.assign(SC,{list:null,act:{},foes:[],props:[],bits:[],rocks:[],grey:null,shake:0});CTS.script=false;
}
function playScene(id){
  return new Promise(res=>{
    cutInit();if(CTS.set){scene.remove(CTS.set.g);scene.remove(CTS.set.sm);CTS.set=null}
    academySet(true);ENV.setMossGround(id.startsWith('1-6'));
    Object.assign(CTS,{on:true,T:0,ts:1,fin:false,done:false,follow:null,script:true,o:{x:0,z:0},res:()=>{sceneClear();res()}});
    CTS.kp.set(0,0,0);SC.list=SCENES[id];SC.rocks=rocks.slice();for(const r of SC.rocks)r.g.visible=false;
    battleWarden.show(false);hero.setPalette(skinOf('sword'));hero2.setPalette(skinOf('bow'));setWeapon('sword');setKnight(true);setScout(false);sword.visible=bow.visible=false;backSword.visible=true;backBow.visible=false;
    hero.g.visible=hero2.g.visible=hero3.g.visible=false;for(const k in DL.npc)DL.npc[k].g.visible=false;
    document.body.classList.add('cut');SCR.go('dlg');scShot(0);sceneStep(1/60);
    $('dlg').animate([{opacity:0},{opacity:1}],{duration:400});
  });
}
/* after a stage: play the scene, then drop back to the menus behind the veil */
async function playAfter(id){
  await playScene(id);academySet(false);ENV.setMossGround(false);pickCleanup();menuHero();hero2.g.visible=false;
  if(CTS.bokeh)CTS.bokeh.enabled=false;camera.fov=30;camera.updateProjectionMatrix();
  const v=cutVeil();v.animate([{opacity:1},{opacity:0}],{duration:600,fill:'forwards'}).onfinish=()=>v.remove();
}
$('dlg').addEventListener('click',e=>{if(e.target.id!=='dlSkip')sceneNext()});

/* ---- first encounter shot ---- */
const FOE={q:[],e:null,t:0,run:0,el:null};
const FOE_D=3.6;
function foeReset(){foeEnd();FOE.q=[]}
function foeQueue(){ /* called right after a section's monsters are placed */
  const seen=SV.s.story.seen;for(const e of enemies){const k=e.type;if(FOES[k]&&e.state!=='dead'&&(SS.replay||!seen['foe.'+k])&&!FOE.q.includes(k)&&!(SS.shown||{})[k])FOE.q.push(k)}
}
function foeTick(){ /* from storyTick: waits until the monster has risen out of the ground */
  if(!FOE.q.length||FOE.e||SS.end||SS.fin&&enemies.includes(SS.fin.e))return;
  const k=FOE.q[0],e=enemies.find(o=>o.type===k&&o.state!=='dead');if(!e){FOE.q.shift();return}
  if(e.state==='spawn')return;
  FOE.q.shift();FOE.e=e;FOE.t=0;FOE.run=G.runId;G.paused=true;(SS.shown=SS.shown||{})[k]=1;SV.s.story.seen['foe.'+k]=1;persist();
  if(!FOE.el){const d=document.createElement('div');d.id='foeCard';d.innerHTML='<small>new enemy</small><b></b><i></i><p></p>';$('stage').appendChild(d);FOE.el=d;d.addEventListener('click',foeEnd)}
  const[name,tag,[who,line]]=FOES[k],d=FOE.el;d.querySelector('b').textContent=name;d.querySelector('i').textContent=tag;d.querySelector('p').innerHTML=`<em>${SC_NAMES[who]}</em> ${line}`;
  d.style.display='block';d.animate([{opacity:0,translate:'-24px 0'},{opacity:1,translate:'0 0'}],{duration:420,delay:300,easing:'cubic-bezier(.2,.8,.2,1)',fill:'backwards'});
  document.body.classList.add('foe');for(const o of enemies)o.bar.visible=false;sfx('roar');
}
function foeEnd(){
  if(!FOE.e)return;FOE.e=null;for(const o of enemies)o.bar.visible=true;if(FOE.el)FOE.el.style.display='none';document.body.classList.remove('foe');
  if(camera.fov!==30){camera.fov=30;camera.updateProjectionMatrix()}if(G.runId===FOE.run&&!G.title)G.paused=false;
}
function foeCam(dt){ /* from camStep; true while the shot owns the camera */
  const e=FOE.e;if(!e)return false;if(G.title||G.runId!==FOE.run){foeEnd();return false}
  G.paused=true;FOE.t+=dt;const u=cEase(FOE.t/FOE_D),s=e.T.size,a=Math.atan2(P.x-e.x,P.z-e.z)-.35+u*.5,D=(8+s*2.5)*(1-.18*u); /* from the hero's side, so the corridor walls stay out of the way */
  camera.position.set(e.x+Math.sin(a)*D,4.2+s*1.6,e.z+Math.cos(a)*D);
  const right=new THREE.Vector3(Math.cos(a),0,-Math.sin(a)); /* look a little left of the monster so it sits right of the card */
  camera.lookAt(new THREE.Vector3(e.x,s*.5,e.z).addScaledVector(right,camera.aspect>1?-D*.12:0));
  if(camera.fov!==30){camera.fov=30;camera.updateProjectionMatrix()}
  if(FOE.t>=FOE_D)foeEnd();return true;
}
addEventListener('keydown',e=>{if(!['Enter','Space','Escape'].includes(e.code))return;
  if(FOE.e){e.preventDefault();e.stopImmediatePropagation();foeEnd()}else if(CTS.on&&CTS.script){e.preventDefault();e.stopImmediatePropagation();if(e.code==='Escape')sceneEnd();else if(!e.repeat)sceneNext()}},true);
