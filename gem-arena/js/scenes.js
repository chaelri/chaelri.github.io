'use strict';
/* ================= scripted cinematics (data in story/scenes.js) on top of the cutscene director (js/cutscene.js) =================
   playScene(id) runs the shots in the academy grounds with the real chibis and monsters. Tap / Enter = next shot, skip = end.
   FOE: the first time a story stage throws a new monster at you, the fight freezes for a close shot and a name card. */
const SC_K=1.45; /* spreads the set out: the chibis are about 2.8 tall and 2 wide */
const SC={list:null,i:0,t:0,d:0,act:{},foes:{},props:[],fx:[],tw:[],ev:[],arm:{},rocks:[],slow:0,slowK:1,shake:0,sword:false};
const SC_NAMES={kael:'kael',wren:'wren',sol:'sol',gild:'gild',vale:'lady vale',hollow:'the hollow',tam:'tam',orin:'orin'};
/* recorded lines (voice/lines.js): played on the game's audio context, so the sound button mutes them too */
const SC_V={buf:{},src:null,key:''};
function scHush(){SC_V.key='';if(SC_V.src){try{SC_V.src.stop()}catch(e){}SC_V.src=null}}
function scLoad(k){if(!SC_V.buf[k])SC_V.buf[k]=fetch('voice/'+k.replace('#','-')+'.mp3').then(r=>r.arrayBuffer()).then(x=>new Promise((ok,no)=>{const a=audio();if(!a)return no();a.decodeAudioData(x,ok,no)}));return SC_V.buf[k].catch(()=>{delete SC_V.buf[k];return null})}
function scSpeak(k){scHush();if(!VOICE[k]||muted)return;SC_V.key=k;scLoad(k).then(b=>{const a=audio();if(!b||!a||SC_V.key!==k)return;const s=a.createBufferSource(),g=a.createGain();s.buffer=b;g.gain.value=.95;s.connect(g);g.connect(a.destination);s.start();SC_V.src=s})}
const SC_PAL={p1:'emerald',p2:'gold',p3:'cyan',p4:'amethyst',p5:'rose',p6:'emerald',p7:'cyan',gild:'gold',hollow:'hollow',vale:'cyan',tam:'rose',sol:'amethyst'};
function scActor(k){
  if(k==='kael')return hero;if(k==='wren')return hero2;
  const key='sc_'+k;if(DL.npc[key])return DL.npc[key];
  const c=buildGemChibi({palette:SC_PAL[k],joints:true});if(k==='sol')buildDuskWarden(c).show(true);
  const ms=[];c.g.traverse(o=>{if(o.isMesh&&o.material.isShaderMaterial){o.castShadow=true;ms.push(o)}});ms.forEach(o=>addHull(o,.1,OL_BLACK));
  c.g.visible=false;scene.add(c.g);return DL.npc[key]=c;
}
const scW=(x,y,z)=>cW(x*SC_K,y,z*SC_K+13.3); /* set coordinates to world */
const scObj=k=>SC.act[k]||SC.foes[k];
function scAt(r,y=1.2){ /* world point of an actor, a monster or [x,z] / [x,y,z] */
  if(Array.isArray(r))return r.length>2?scW(r[0],r[1],r[2]):scW(r[0],y,r[1]);const o=scObj(r);return o?scW(o.x,o.y+y,o.z):scW(0,y,0)}
function scView(v,u){ /* camera for this frame: [position, look, fov]; u = 0..1 through the shot */
  const[kind,arg='']=v.split(':'),K=SC_K,L=(a,b)=>a+(b-a)*u,V=(x,y,z)=>scW(x/K,y,z/K);
  const at=k=>{const o=scObj(k)||{x:0,z:0},g=SC.tw.find(t=>t.o===o),q=kind==='follow'||!g?o:g.to;return{x:q.x*K,z:q.z*K,y:o.y||0}};
  if(kind==='wide')return[V(L(3.5,1),L(6.5,5.2),L(21,18)),V(0,1,-.8),L(34,31)];
  if(kind==='crown')return[V(L(5,1.5),L(1.2,2.2),L(17,13)),V(0,L(5,6.4),-7),L(46,40)];
  if(kind==='sky')return[V(L(3,1.5),L(1.6,1.8),L(13,11)),V(0,L(2,8),L(0,-10)),L(36,32)];
  if(kind==='orbit'){const[x,z,r=14]=arg.split(',').map(Number),a=L(-.75,.55),R=r*L(1,.86);return[V(x*K+Math.sin(a)*R,L(5.5,3.8),z*K+Math.cos(a)*R),V(x*K,1.3,z*K),32]}
  if(kind==='ground'){const[x,z]=arg.split(',').map(n=>n*K);return[V(x+L(4,1.8),L(5.5,3.8),z+L(12.5,9)),V(x,1,z),L(32,28)]}
  if(kind==='follow'){const p=at(arg),s=p.x>0?-1:1;return[V(p.x+s*L(5,2.6),2.6+p.y*.6,p.z+L(10,9)),V(p.x,1.2+p.y*.8,p.z),L(34,30)]}
  if(kind==='two'){const[a,b]=arg.split(',').map(at),x=(a.x+b.x)/2,z=(a.z+b.z)/2,d=11+Math.abs(a.x-b.x)*.8+Math.abs(a.z-b.z)*.5;return[V(x+L(-2.4,.8),L(3.6,3.1),z+d+L(1,0)),V(x,1.1,z),L(31,28)]}
  if(kind==='boss'){const p=at(arg);return[V(p.x+L(5,2),L(.8,1.2),p.z+L(14,12)),V(p.x,L(1.4,3.4),p.z),L(40,36)]}
  const p=at(arg),s=p.x>0?-1:1;
  if(kind==='low')return[V(p.x+s*L(3.2,1.4),L(.8,1),p.z+L(9.8,8)),V(p.x,L(1.35,1.6),p.z),L(30,26)];
  return[V(p.x+s*L(2.6,1),L(3.4,2.9),p.z+L(11,9.4)),V(p.x,L(1,1.15),p.z),L(28,25)];
}
/* ---- little effects, all owned by the scene so nothing is left behind ---- */
function scAdd(m,life,upd){scene.add(m);const f={m,t:0,life,upd};SC.fx.push(f);return f}
const scGlow=(c,o=.9)=>new THREE.MeshBasicMaterial({color:c,transparent:true,opacity:o,blending:THREE.AdditiveBlending,depthWrite:false,side:THREE.DoubleSide,fog:false});
function scRing(p,c,r=4){const m=new THREE.Mesh(new THREE.RingGeometry(.8,1,40),scGlow(c));m.rotation.x=-Math.PI/2;m.position.set(p.x,.5,p.z);scAdd(m,.55,q=>{m.scale.setScalar(.3+r*(1-(1-q)*(1-q)));m.material.opacity=.9*(1-q)})}
function scBeam(p,c,r=1,life=1.1){const m=new THREE.Mesh(new THREE.CylinderGeometry(r,r*.7,30,20,1,true),scGlow(c,.6));m.position.set(p.x,15,p.z);scAdd(m,life,q=>{const k=Math.min(1,q*6);m.scale.set(k*(1-q*.6),1,k*(1-q*.6));m.material.opacity=.65*(1-q*q);m.rotation.y+=.05})}
function scArc(p,face,c){const g=new THREE.Group(),m=new THREE.Mesh(new THREE.RingGeometry(1.5,2.5,32,1,-.3,3.6),scGlow(c));m.rotation.x=-Math.PI/2+.35;g.add(m);g.position.set(p.x,p.y,p.z);
  scAdd(g,.34,q=>{g.rotation.y=face+2.4-q*4.2;m.material.opacity=1-q*q;g.scale.setScalar(.8+q*.6)})}
function scBits(p,cols,n=26,sp=5){const mat=cols.map(c=>gemMat(c,'#5a3c20',1));for(let i=0;i<n;i++){const m=new THREE.Mesh(shardG,mat[i%mat.length]);m.position.copy(p);m.scale.setScalar(rnd(1,2.4));
    const v=new THREE.Vector3(rnd(-sp,sp),rnd(2,sp*1.8),rnd(-sp,sp));scAdd(m,2.4,(q,dt)=>{v.y-=15*dt;m.position.addScaledVector(v,dt);if(m.position.y<.3){m.position.y=.3;v.set(0,0,0)}else{m.rotation.x+=dt*7;m.rotation.z+=dt*5}if(q>.8)m.scale.multiplyScalar(.9)})}}
function scProj(a,b,c,d,kind,then){const g=new THREE.Group();if(kind==='arrow'){const s=new THREE.Mesh(new THREE.CylinderGeometry(.09,.09,2.2,6).rotateX(Math.PI/2),scGlow(c));g.add(s)}else g.add(new THREE.Mesh(new THREE.OctahedronGeometry(.5),scGlow(c,1)),new THREE.Mesh(new THREE.SphereGeometry(.8,12,8),scGlow(c,.35)));
  g.position.copy(a);g.lookAt(b);let tr=0;const f=scAdd(g,d,(q,dt)=>{g.position.lerpVectors(a,b,q);if((tr+=dt)>.02){tr=0;const m=new THREE.Mesh(new THREE.OctahedronGeometry(.18),scGlow(c,.7));m.position.copy(g.position);scAdd(m,.3,k=>{m.scale.setScalar(1-k);m.material.opacity=.7*(1-k)})}});f.then=then}
function scRain(x,z,n=40){for(let i=0;i<n;i++){const big=i%9===0,m=new THREE.Mesh(new THREE.OctahedronGeometry(big?.6:.28),gemMat(i%3?'#fff0b8':'#b8f0ff',i%3?'#f0a53c':'#3c8ab0',1));
    const to=scW(x+rnd(-7,7),.4,z+rnd(-6,3)),from=to.clone().add(new THREE.Vector3(rnd(-10,-6),rnd(20,30),rnd(-6,0))),wait=i*.05;let hit=false;m.visible=false;
    scAdd(m,wait+3.4,(q,dt,t)=>{const k=clamp((t-wait)/.9);m.visible=t>wait;m.position.lerpVectors(from,to,k*k);if(!hit){m.rotation.x+=dt*6;m.rotation.z+=dt*4}if(k>=1&&!hit){hit=true;scRing(to,0xffe9a8,big?4:1.6);if(big){SC.shake=Math.max(SC.shake,.6);sfx('slam')}}})}}
/* ---- actors and monsters ---- */
function scTween(k,x,z,d=.6,h=0,then){const o=scObj(k);if(!o)return;SC.tw=SC.tw.filter(t=>t.o!==o);SC.tw.push({o,k,from:{x:o.x,z:o.z},to:{x,z},t:0,d,h,then})}
function scFace(k,r){const o=SC.act[k],t=Array.isArray(r)?{x:r[0],z:r[1]}:scObj(r);if(o&&t)o.face=Math.atan2(t.x-o.x,t.z-o.z)}
function scFoe(id,type,x,z,size=1){
  const n=fx.length,w=scW(x,0,z);spawnEnemy(type,w.x,w.z,'nature',{elite:false});const e=enemies[enemies.length-1];
  for(const f of fx.splice(n))scene.remove(f.m);
  e.bar.visible=false;e.g.position.y=-3.2;e.g.scale.setScalar(size);const h=scW(0,0,0);e.body.rotation.y=Math.atan2(h.x-w.x,h.z-w.z);
  SC.foes[id]={e,x,z,y:0,rise:0,size};scRing(w,0x8fe6a0,2*size);scBits(w.setY(.5),['#7a9a4a','#c9b37a'],10,3);
}
function scKill(id){const f=SC.foes[id];if(!f)return;const p=scAt(id,.9*f.size);scBits(p,['#9ff0b0','#fbd36f','#3fae7a'],Math.round(22*Math.min(2.4,f.size)),5+f.size);scRing(p,0xd9ffe2,3.5*f.size);
  scene.remove(f.e.g);enemies=enemies.filter(o=>o!==f.e);delete SC.foes[id];SC.tw=SC.tw.filter(t=>t.o!==f);sfx('shatter');SC.shake=Math.max(SC.shake,.5)}
function scProp(kind,x,y,z){
  const g=new THREE.Group(),add=(geo,c1,c2,px=0,py=0,pz=0)=>{const m=new THREE.Mesh(geo,gemMat(c1,c2,.8));m.position.set(px,py,pz);addHull(m,.08,OL_BLACK);g.add(m);return m};
  if(kind==='shard')add(new THREE.OctahedronGeometry(y>4?1.6:.6),'#fff0b8','#f0b53c');
  if(kind==='stone')add(new THREE.CylinderGeometry(.8,1.2,2.6,6),'#d9d3c6','#726a5c',0,1.3);
  if(kind==='bowl'){add(new THREE.CylinderGeometry(.3,.38,.9,8),'#d9bc8c','#9a7f55',0,.45);add(new THREE.CylinderGeometry(.46,.28,.34,10),'#e6a57c','#8a4a2c',0,1.07);add(new THREE.CylinderGeometry(.38,.38,.05,10),'#fbd36f','#b9801e',0,1.26)}
  if(kind==='letter'){g.scale.setScalar(1.8);add(new THREE.BoxGeometry(.9,.6,.06),'#fffaf0','#d8c9a8');add(new THREE.OctahedronGeometry(.14),'#ff6b7d','#8a1c2a',0,0,.08)}
  if(kind==='crown'){add(new THREE.TorusGeometry(2.6,.45,6,10).rotateX(Math.PI/2),'#ffe29a','#b9801e');for(let i=0;i<8;i++){const a=i/8*Math.PI*2;add(new THREE.ConeGeometry(.55,i%2?1.6:2.6,4),'#ffe29a','#b9801e',Math.cos(a)*2.6,i%2?1:1.5,Math.sin(a)*2.6)}
    add(new THREE.OctahedronGeometry(1.5),'#fff6d0','#f4a93c',0,1.6,0);for(let i=0;i<4;i++)add(new THREE.OctahedronGeometry(.45),'#b8f0ff','#3c8ab0',Math.cos(i*1.57)*4.4,.6,Math.sin(i*1.57)*4.4)}
  if(kind==='crown')g.scale.setScalar(1.7);
  g.position.copy(scW(x,y,z));g.rotation.y=YAW;scene.add(g);SC.props.push({g,kind,y});
}
function scUnprop(kind){for(const p of SC.props)if(p.kind===kind)scene.remove(p.g);SC.props=SC.props.filter(p=>p.kind!==kind)}
function scOverlay(id,css){let d=$(id);if(!d){d=document.createElement('div');d.id=id;d.style.cssText=css;$('stage').appendChild(d)}return d}
const SC_MOOD={dark:'rgba(10,8,30,.62)',red:'rgba(60,4,14,.66)'};
function scMood(m){const d=scOverlay('scM','position:absolute;inset:0;pointer-events:none;z-index:29;opacity:0;transition:opacity .5s');if(m){d.style.background=`radial-gradient(ellipse 85% 75% at 50% 45%,rgba(0,0,0,0) 35%,${SC_MOOD[m]})`;d.style.opacity=1}else d.style.opacity=0}
function scTitle(t){const d=scOverlay('scT',"position:absolute;left:24px;right:24px;top:14%;z-index:48;pointer-events:none;text-align:center;opacity:0;font:400 italic 61px/1.1 'Gem Title',serif;letter-spacing:-.02em;color:#FFF8EC;text-shadow:0 2px 0 #1c1315,0 8px 24px rgba(20,10,5,.8)");
  d.getAnimations().forEach(a=>a.cancel());if(!t){d.style.opacity=0;return}d.textContent=t;d.style.opacity=1;d.animate([{opacity:0,transform:'scale(1.5)',letterSpacing:'.2em'},{opacity:1,transform:'scale(1)',letterSpacing:'0em'}],{duration:520,easing:'cubic-bezier(.2,.8,.2,1)'});sfx('slam')}
/* ---- the verbs a shot can use: [time, verb, ...args] ---- */
const SC_DO={
  play:(k,a)=>scActor(k).play(a),
  run:(k,x,z,d=.8)=>{if(SC.act[k]){scFace(k,[x,z]);scActor(k).play('run')}scTween(k,x,z,d,0,()=>{if(SC.act[k])scActor(k).play('idle')})},
  leap:(k,x,z,h=3,d=.9)=>{if(SC.act[k]){scFace(k,[x,z]);scActor(k).play('jump2')}sfx('roll');scTween(k,x,z,d,h,()=>{scRing(scAt(k,0),0xfff0c0,2.5);SC.shake=Math.max(SC.shake,.3);if(SC.act[k])scActor(k).play('idle')})},
  face:(k,r)=>scFace(k,r),
  slash:(k,id,bounce)=>{const a=SC.act[k],f=SC.foes[id]||SC.act[id];if(!a||!f)return;const dx=f.x-a.x,dz=f.z-a.z,L=Math.hypot(dx,dz)||1,gap=(SC.foes[id]?f.size*.9:1.2),home={x:a.x,z:a.z};
    SC.sword=true;scFace(k,id);SC.arm[k]={kind:'slash',t:0};scActor(k).play('run');sfx('swing');
    scTween(k,f.x-dx/L*gap,f.z-dz/L*gap,.26,.8,()=>{const p=scAt(id,1.3);scArc(p,YAW+a.face,0xfff2c0);scActor(k).play('idle');sfx('slam');SC.slow=.5;SC.slowK=.25;SC.shake=Math.max(SC.shake,.7);
      if(bounce){scBits(p,['#fff6d0','#fbd36f'],14,4);SC_DO.knock(k,home.x,home.z)}else scKill(id)})},
  shoot:(k,id,miss)=>{if(!SC.act[k])return;scFace(k,id);SC.arm[k]={kind:'aim',t:0};
    SC.ev.push([SC.t+.45,'arrowGo',k,id,miss])},
  arrowGo:(k,id,miss)=>{if(!SC.act[k]||!scObj(id))return;sfx('bow');scProj(scAt(k,1.6),scAt(id,1.2),0x8ff4ff,.22,'arrow',()=>{if(miss){scBits(scAt(id,1.4),['#b8f0ff','#fff6d0'],12,4);scRing(scAt(id,0),0x8ff4ff,2);sfx('shatter')}else scKill(id)})},
  bolt:(from,to,c=0xb98cff,d=.5)=>{sfx('nova');scProj(scAt(from,1.8),scAt(to,1.4),c,d,'orb',()=>{const p=scAt(to,1.2);scRing(p,c,4);scBits(p,['#e6d4ff','#8a6ad0'],14,4);SC.shake=Math.max(SC.shake,.6)})},
  kill:id=>scKill(id),
  charge:(id,r,d=.7)=>{const t=Array.isArray(r)?{x:r[0],z:r[1]}:scObj(r),f=SC.foes[id];if(!t||!f)return;const dx=t.x-f.x,dz=t.z-f.z,L=Math.hypot(dx,dz)||1;sfx('roar');scTween(id,t.x-dx/L*1.4,t.z-dz/L*1.4,d,1.4)},
  slam:(id)=>{const f=SC.foes[id];if(!f)return;scTween(id,f.x,f.z,.6,3,()=>{const p=scAt(id,0);scRing(p,0xbfffd0,9);scRing(p,0xffffff,6);scBits(p.setY(.6),['#8a9a5a','#c9b37a'],30,7);SC.shake=1.3;sfx('slam')})},
  knock:(k,x,z)=>{if(!SC.act[k])return;scActor(k).play('hurt');scTween(k,x,z,.5,1.4,()=>{scBits(scAt(k,.4),['#8a9a5a','#c9b37a'],10,3)})},
  beam:(r,c=0xfff0b0,rad=1)=>{scBeam(scAt(r,0),c,rad);sfx('nova')},
  ring:(r,c=0xfff0c0,rad=4)=>scRing(scAt(r,0),c,rad),
  burst:(x,y,z,n=70)=>{const p=scW(x,y,z);scBits(p,['#ffe29a','#fff6d0','#b8f0ff'],n,11);for(let i=0;i<3;i++){const m=new THREE.Mesh(new THREE.SphereGeometry(1,20,12),scGlow(0xfff2c8,.22));m.position.copy(p);scAdd(m,.4+i*.15,q=>{m.scale.setScalar(.5+q*(3+i*2.5));m.material.opacity=.22*(1-q)})}sfx('shatter');SC.shake=1},
  rain:(x,z,n)=>scRain(x,z,n),
  shake:(v=1)=>{SC.shake=v;sfx('slam')},
  flash:(c='#fff')=>{$('flash').animate([{opacity:.85,background:c},{opacity:0,background:c}],{duration:650})},
  slow:(d=1,k=.3)=>{SC.slow=d;SC.slowK=k},
  sfx:n=>sfx(n),
  grey:k=>{scActor(k).setPalette('hollow');scRing(scAt(k,0),0x9aa0a8,2.5);sfx('shatter')},
  hide:k=>{if(SC.act[k]){scActor(k).g.visible=false;delete SC.act[k]}},
  show:(k,x,z,face=0)=>{const a=scActor(k);SC.act[k]={x,z,y:0,face};a.g.visible=true;a.g.scale.setScalar(1);a.play('idle')},
  foe:(...a)=>scFoe(...a),
  prop:(...a)=>scProp(...a),
  unprop:k=>scUnprop(k),
  mood:m=>scMood(m),
  title:t=>scTitle(t),
};
function scShot(i){
  const s=SC.list[i];SC.i=i;SC.t=0;SC.arm={};SC.slow=0;
  for(const k in s.put||{}){const[x,z,face=0,anim='idle']=s.put[k];SC_DO.show(k,x,z,face);scActor(k).play(anim)}
  for(const k of s.hide||[])SC_DO.hide(k);
  (s.foe||[]).forEach(a=>scFoe(...a));(s.prop||[]).forEach(a=>scProp(...a));
  if('mood' in s)scMood(s.mood);
  const vk=SC.id+'#'+i;SC.ev=(s.ev||[]).map(e=>e.slice());SC.d=Math.max(s.d||Math.max(2.4,1.2+(s.s?s.s[1].length*.045:0)),VOICE[vk]&&!muted?VOICE[vk]+.55:0);SC.v=s.v;
  scSpeak(vk);
  SC.subj=/^(wide|sky|crown|orbit)/.test(s.v)?null:(s.v.split(':')[1]||'').split(',');
  scTitle(s.h||'');
  const box=document.querySelector('#dlg .dlC');box.getAnimations().forEach(a=>a.cancel());
  if(s.s){$('dlN').textContent=SC_NAMES[s.s[0]];$('dlT').textContent=s.s[1];box.style.opacity=1;box.animate([{opacity:0,translate:'0 8px'},{opacity:1,translate:'0 0'}],{duration:260,easing:'ease-out'})}else box.style.opacity=0;
}
function scEvents(until){for(let n=0;n<SC.ev.length;n++){const e=SC.ev[n];if(e&&e[0]<=until){SC.ev[n]=null;SC_DO[e[1]](...e.slice(2))}}}
function scMove(dt){
  for(const t of [...SC.tw]){t.t+=dt;const q=Math.min(1,t.t/t.d),o=t.o;o.x=cLerp(t.from.x,t.to.x,q);o.z=cLerp(t.from.z,t.to.z,q);o.y=t.h*4*q*(1-q);if(q>=1){SC.tw=SC.tw.filter(a=>a!==t);if(t.then)t.then()}}
  for(const f of [...SC.fx]){f.t+=dt;const q=Math.min(1,f.t/f.life);f.upd(q,dt,f.t);if(q>=1){scene.remove(f.m);SC.fx=SC.fx.filter(a=>a!==f);if(f.then)f.then()}}
}
function scFlush(){scEvents(1e9);scEvents(1e9);for(let i=0;i<8&&(SC.tw.length||SC.fx.some(f=>f.then));i++)scMove(9);SC.ev=[]} /* a tapped-past shot still happens */
function scPose(k,dt){const a=SC.arm[k];if(!a)return;a.t+=dt;const h=scActor(k),{arms,elbows,spine}=h.parts,t=a.t;
  if(a.kind==='slash'){const wind=cEase(t/.16),cut=cEase((t-.2)/.12),back=cEase((t-.7)/.3);if(back>=1){delete SC.arm[k];return}
    arms[1].rotation.set((-2.9*wind+3.4*cut)*(1-back),0,.5*wind*(1-back));elbows[1].rotation.x=-.2;spine.rotation.y=(.6*wind-1.3*cut)*(1-back)}
  if(a.kind==='aim'){const up=cEase(t/.3),loose=cEase((t-.45)/.08),back=cEase((t-1)/.3);if(back>=1){delete SC.arm[k];return}const v=up*(1-back);
    arms[0].rotation.set(-1.6*v,0,-.05);arms[1].rotation.set((-1.5+.9*loose)*v,0,.45*v);elbows[1].rotation.x=-1.9*(1-loose)*v}}
function sceneStep(rdt){
  let dt=rdt;if(SC.slow>0){SC.slow-=rdt;dt=rdt*SC.slowK}
  SC.t+=dt;CTS.T+=dt;scEvents(SC.t);scMove(dt);const c=CTS.cam;
  const[pos,look,fov]=scView(SC.v,cEase(SC.t/SC.d));
  if(SC.v.startsWith('follow')&&SC.camI===SC.i){c.pos.lerp(pos,1-Math.exp(-6*rdt));c.look.lerp(look,1-Math.exp(-9*rdt))}else{c.pos.copy(pos);c.look.copy(look)}SC.camI=SC.i;
  c.fov=fov;c.ap=.0007;c.mb=.01;c.focus=null;SC.shake=Math.max(0,SC.shake-rdt*1.6);c.shake=.3*SC.shake;
  for(const k in SC.act){const a=SC.act[k],h=scActor(k),w=scW(a.x,a.y,a.z); /* anyone standing between the camera and the subject steps out of the shot */
    let block=false;if(SC.subj&&!SC.subj.includes(k)){const dx=c.look.x-c.pos.x,dz=c.look.z-c.pos.z,L=Math.hypot(dx,dz)||1,al=((w.x-c.pos.x)*dx+(w.z-c.pos.z)*dz)/L,lat=Math.abs((w.x-c.pos.x)*dz-(w.z-c.pos.z)*dx)/L;block=al>-1&&al<L-1.4&&lat<(/^(on|low)/.test(SC.v)?3:1.8)}
    h.g.visible=!block;h.g.position.copy(w);h.g.rotation.y=YAW+a.face;h.parts.spine.rotation.y=0;h.update(dt);
    if(h===hero){const ar=armR.rotation,er=elR.rotation;armL.rotation.set(ar.x,-ar.y,-ar.z);elL.rotation.set(er.x,-er.y,-er.z);armR.rotation.set(0,0,armR.userData.s*.1);elR.rotation.set(-.12,0,0)}
    scPose(k,dt)}
  sword.visible=SC.sword;backSword.visible=!SC.sword;
  for(const id in SC.foes){const f=SC.foes[id];f.rise=Math.min(1,f.rise+dt/.8);const w=scW(f.x,0,f.z);f.e.g.position.set(w.x,-3.2+3.2*cEase(f.rise)+f.y,w.z);f.e.flash.value=f.rise<.4?.6:0}
  for(const p of SC.props){if(p.kind==='shard'||p.kind==='crown'){p.g.rotation.y+=dt*(p.kind==='crown'?.35:1.6);p.g.position.y=p.y+Math.sin(CTS.T*2.4)*.18}if(p.kind==='letter')p.g.position.y=p.y+Math.sin(CTS.T*2)*.1}
  if(SC.t>=SC.d)sceneNext();
}
function sceneNext(){if(!CTS.on||CTS.fin||!SC.list)return;scFlush();if(SC.i+1<SC.list.length)scShot(SC.i+1);else sceneEnd()}
function sceneEnd(){if(CTS.fin)return;scHush();CTS.fin=CTS.done=true;cutEnd()}
function sceneClear(){
  scHush();
  for(const id in SC.foes){scene.remove(SC.foes[id].e.g);enemies=enemies.filter(o=>o!==SC.foes[id].e)}
  for(const p of SC.props)scene.remove(p.g);for(const f of SC.fx)scene.remove(f.m);
  for(const k in SC.act){const h=scActor(k);h.g.visible=false;h.parts.spine.rotation.y=0;if(k==='tam'||k==='sol')h.setPalette(SC_PAL[k])}
  for(const r of SC.rocks)r.g.visible=true;
  scMood('');scTitle('');sword.visible=false;backSword.visible=true;
  Object.assign(SC,{list:null,act:{},foes:{},props:[],fx:[],tw:[],ev:[],arm:{},rocks:[],slow:0,shake:0,sword:false});CTS.script=false;
}
function playScene(id){
  return new Promise(res=>{
    cutInit();
    academySet(true);ENV.setMossGround(id.startsWith('1-6'));
    Object.assign(CTS,{on:true,T:0,fin:false,done:false,script:true,o:{x:0,z:0},res:()=>{sceneClear();res()}});
    CTS.kp.set(0,0,0);SC.id=id;SC.list=SCENES[id];for(const k in VOICE)if(k.startsWith(id+'#'))scLoad(k);SC.camI=-1;SC.rocks=rocks.slice();for(const r of SC.rocks)r.g.visible=false;
    battleWarden.show(false);hero.setPalette(skinOf('sword'));hero2.setPalette(skinOf('bow'));setWeapon('sword');setKnight(true);setScout(false);sword.visible=bow.visible=false;backSword.visible=true;backBow.visible=false;
    hero.g.visible=hero2.g.visible=hero3.g.visible=false;hero.g.scale.setScalar(1);hero2.g.scale.setScalar(1);for(const k in DL.npc)DL.npc[k].g.visible=false;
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
