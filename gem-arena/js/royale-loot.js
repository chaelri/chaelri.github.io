'use strict';
/* ================= royale: what is on the ground, and who is near =================
   Every match lays the map out again: gems, boxes to break open, little monsters that carry something.
   Then the ears: rivals you cannot see still make footsteps, and a small arrow round your hero says which way. */
const BR_PEST={types:['shard','spitter','shard'],hp:{shard:42,spitter:36,wolf:40,bones:46,shroom:36,penguin:42,snowman:38,scarab:38,cactus:36,mummy:48,soldier:44,mouse:34,jack:38},see:5.2,leash:8};

/* ---- the box: a small chest with a cut gem for a lock, plus a crowned purple tier-3 jackpot chest ---- */
const brBoxG=(()=>{
  const flat=l=>mergeGeometries(l.map(q=>q.index?q.toNonIndexed():q),false),B=(w,h,d,x,y,z)=>new THREE.BoxGeometry(w,h,d).translate(x,y,z);
  const C=(r0,r1,h,n=8)=>new THREE.CylinderGeometry(r1,r0,h,n),K=(r,h,n=6)=>new THREE.ConeGeometry(r,h,n),O=r=>new THREE.OctahedronGeometry(r);
  const L=(r,w,sy=.8,y=.62)=>{const g=new THREE.CylinderGeometry(r,r,w,10);g.rotateZ(Math.PI/2);g.scale(1,sy,1);return g.translate(0,y,0)};
  const fat=(g,ol=.085)=>{const c=g.clone();c.computeBoundingBox();const b=c.boundingBox,sz=b.getSize(new THREE.Vector3()),ctr=b.getCenter(new THREE.Vector3());c.translate(-ctr.x,-ctr.y,-ctr.z);c.scale((sz.x/2+ol)/Math.max(sz.x/2,.01),(sz.y/2+ol)/Math.max(sz.y/2,.01),(sz.z/2+ol)/Math.max(sz.z/2,.01));c.translate(ctr.x,ctr.y,ctr.z);return c};
  const wood=flat([B(1.36,.62,.92,0,.33,0),L(.46,1.34)]),gold=flat([B(.17,.68,1,-.5,.34,0),B(.17,.68,1,.5,.34,0),L(.51,.17).translate(-.5,0,0),L(.51,.17).translate(.5,0,0),B(1.44,.1,1,0,.62,0)]);
  const gem=O(.23);gem.scale(1,1.15,.6);gem.translate(0,.62,.53);
  const hull=flat([B(1.54,.78,1.1,0,.34,0),L(.57,1.5),gem.clone().translate(0,-.62,-.53).scale(1.3,1.3,1.3).translate(0,.62,.53)]);
  const cBase=B(1.42,.66,.96,0,.35,0),cLid=L(.49,1.4,.84,.66),cCorners=[];
  for(const sx of[-1,1])for(const sz of[-1,1])cCorners.push(B(.24,.24,.24,sx*.65,.14,sz*.43));
  const cBand=C(.28,.32,.14,8).translate(0,1.12,0),cProngs=[K(.085,.28,5).translate(0,1.31,.22),K(.075,.23,5).translate(-.22,1.28,.06),K(.075,.23,5).translate(.22,1.28,.06),K(.075,.22,5).translate(-.14,1.27,-.2),K(.075,.22,5).translate(.14,1.27,-.2)];
  const cGold=flat([B(.18,.72,1.05,-.52,.36,0),B(.18,.72,1.05,.52,.36,0),L(.54,.18,.84,.66).translate(-.52,0,0),L(.54,.18,.84,.66).translate(.52,0,0),B(1.5,.11,1.05,0,.66,0),...cCorners,cBand,...cProngs,O(.3).scale(1.05,1.22,.45).translate(0,.66,.52)]);
  const cFront=O(.24).scale(1,1.2,.62).translate(0,.66,.58),cTop=O(.17).scale(1,1.35,1).translate(0,1.29,0);
  const cHull=flat([fat(cBase,.09),fat(cLid,.095),fat(cFront,.07),fat(cBand,.075),fat(cTop,.07),...cProngs.map(p=>fat(p,.06))]);
  return{wood,gold,gem,hull,cBody:flat([cBase,cLid]),cGold,cGem:flat([cFront,cTop]),cHull,ring:new THREE.RingGeometry(.95,1.15,32)}})();
const brBoxInk=new THREE.MeshBasicMaterial({color:0x2a1a16,side:THREE.BackSide});
/* a monster-shaped slot in the enemy list, so every attack in the game already knows how to hit it */
function brFoe(type,x,z,el,hp,tier,o={}){
  spawnEnemy(type,x,z,el,{elite:tier===3});const e=enemies[enemies.length-1];if(e.ring){scene.remove(e.ring);fx=fx.filter(f=>f.m!==e.ring);e.ring=null}
  Object.assign(e,{tier,homeX:x,homeZ:z,state:'chase',t:1,hp,max:hp,ghost:hp,angry:null,smash:0,elite:false,layers:1,...o});e.g.position.y=0;e.def=[type,x,z,el,hp,tier,o];return e}
function brChest(into,tier,flash={value:0}){
  if(tier===3){
    const inner=new THREE.Group();inner.scale.setScalar(1.16);into.add(inner);
    const mk=(g,m,cast=true)=>{const q=new THREE.Mesh(g,m);q.castShadow=q.receiveShadow=cast;inner.add(q);return q};
    mk(brBoxG.cBody,gemMat('#c892ff','#581ea8',.26,flash,'#ffffff'));
    mk(brBoxG.cGold,gemMat('#ffe278','#b67414',.85,flash,'#ffffff'),false);
    mk(brBoxG.cGem,gemMat('#ffd8ff','#b52bff',1,flash,'#ffffff'),false);
    inner.add(new THREE.Mesh(brBoxG.cHull,brBoxInk));
    const ring=new THREE.Mesh(brBoxG.ring,new THREE.MeshBasicMaterial({color:0xc07dff,transparent:true,opacity:.72,depthWrite:false,side:THREE.DoubleSide,toneMapped:false}));
    ring.rotation.x=-Math.PI/2;ring.position.y=.05;into.add(ring);into.userData.crownRing=ring;return into}
  const c=tier>1?['#8fd8ff','#1d6ec2']:['#b98256','#6b4126'],mk=(g,m)=>{const q=new THREE.Mesh(g,m);q.castShadow=q.receiveShadow=true;into.add(q);return q};
  const wood=mk(brBoxG.wood,gemMat(c[0],c[1],.12,flash,'#ffffff')),gold=mk(brBoxG.gold,gemMat('#ffd873','#b0761c',.7,flash,'#ffffff'));mk(brBoxG.gem,gemMat('#fff1b8','#ff9f2e',1,flash,'#ffffff')).castShadow=false;
  if(tier<2)wood.material.uniforms.uSpec.value=.05;gold.castShadow=false;into.add(new THREE.Mesh(brBoxG.hull,brBoxInk));return into}
function brBox(x,z,tier){
  const e=brFoe('shard',x,z,'fire',tier===3?140:tier>1?95:60,tier,{isPest:true,isBox:true,bm:null});e.T={...TYPES.shard,r:tier===3?.95:.85,size:1};
  e.body.clear();brChest(e.body,tier,e.flash);
  e.face=e.body.rotation.y=rnd(-.5,.5);e.def=['box',x,z,tier];e.bar.position.y=tier===3?2.15:1.75;e.bar.visible=false;e.shine=tier===3?{x,z,c:[.78,.42,1],r:4.8,k:.62}:{x,z,c:tier>1?[.45,.8,1]:[1,.76,.36],r:3.4,k:.42};return e}
/* boxes do nothing but shake, and they are solid */
function brTickBox(e,dt){
  e.flash.value=Math.max(0,e.flash.value-dt*6);e.kx=e.kz=0;e.lift=e.stag=e.frozen=e.chill=e.burn=e.root=0;e.ice.visible=e.rootM.visible=false;
  e.shakeT=Math.max(0,(e.shakeT||0)-dt);if(e.flash.value>.6)e.shakeT=.22;const k=e.shakeT/.22;
  e.x=e.homeX;e.z=e.homeZ;e.g.visible=Math.hypot(e.x-camT.x,e.z-camT.z)<30;e.g.position.set(e.x,0,e.z);e.body.rotation.set(0,e.face,Math.sin(k*20)*.13*k);e.body.scale.set(1+.1*k,1-.12*k,1+.1*k);
  const cr=e.body.userData&&e.body.userData.crownRing;
  if(cr){const p=(G.time*.85+Math.abs(e.x)*.2)%1;cr.scale.setScalar(.92+p*.34);cr.material.opacity=.78*(1-p);
    const rm=brRoomAt(e.x,e.z);if(e.g.visible&&(!rm||rm.open||BRL.room===rm)&&Math.random()<dt*2)trail(e.x+rnd(-.65,.65),rnd(.4,1.5),e.z+rnd(-.65,.65),'br3',rnd(.45,.85),rnd(1,1.5))}
  const push=(u,r)=>{const dx=u.x-e.x,dz=u.z-e.z,d=Math.hypot(dx,dz)||.01,m=(e.tier===3?.95:.82)+r;if(d<m){u.x=e.x+dx/d*m;u.z=e.z+dz/d*m}};if(P.alive&&!P.mv)push(P,.4);for(const b of BR.bots)if(!(b.act&&b.act.k==='ult'))push(b,.4);
  const q=clamp(e.hp/e.max);e.ghost=e.hp;e.bar.visible=e.g.visible&&q<.999&&!kitCine();if(e.bar.visible){e.bar.quaternion.copy(camera.quaternion);drawEnemyLayers(e,q,q,2)}
  return true}
/* what falls out */
let brBagL=[];const brBag=()=>{if(!brBagL.length)brBagL=['armor','armor','armor','power','power','power','boots','boots','visor','medkit','medkit','ult'].sort(()=>Math.random()-.5);return brBagL.pop()}; /* drawn from a shuffled bag: random order, fair share */
const brRoll=(k,p2,p3=0)=>!BR_GEAR.includes(k)?1:Math.random()<p3?3:Math.random()<p2?2:1;
function brSpill(e){
  if(e.isBox&&e.tier===3){
    const ks=[...BR_GEAR].sort(()=>Math.random()-.5).slice(0,3),off=rnd(0,6.28);
    ks.forEach((k,i)=>{const a=off+i/3*6.28;brDrop(k,3,e.x+Math.cos(a)*1.3,e.z+Math.sin(a)*1.3,true)});
    if(brNear(e.x,e.z)){brGlow(e.x,e.z,0xc86bff,7,.9,1.3);ringFx(e.x,e.z,0xc86bff,.4,3.6,.5,.95);ringFx(e.x,e.z,0xffe280,.3,2.4,.45,.9);
      for(let i=0;i<12;i++){const a=i/12*6.283;iceShard(e.x,.9,e.z,['#f3d6ff','#8b35e8'],1.2,Math.cos(a)*5.2,rnd(3.2,6.2),Math.sin(a)*5.2,.72)}sfx('chest')}
    return}
  const n=e.isBox?e.tier>1?3:2:e.pay?1:0,off=rnd(0,6.28),used=[];
  for(let i=0;i<n;i++){let k=brBag();for(let j=0;j<6&&(used.includes(k)||e.isBox&&!i&&!BR_GEAR.includes(k));j++)k=brBag();used.push(k);const a=off+i/n*6.28;
    brDrop(k,e.isBox?e.tier>1?brRoll(k,1,0):brRoll(k,.4,0):brRoll(k,.3,0),e.x+Math.cos(a)*1.15,e.z+Math.sin(a)*1.15,true)}
  if(e.isBox&&brNear(e.x,e.z)){brGlow(e.x,e.z,0xffc65c,5,.7,1);sfx('chest')}}

/* ---- a new map every match ---- */
function brFillMap(){
  const taken=[],free=(x,z,gap,pad=1)=>!brBad(x,z,pad)&&brBushAt(x,z)<0&&!taken.some(q=>Math.hypot(q[0]-x,q[1]-z)<Math.max(gap,q[2])),
    keep=(x,z,gap)=>{taken.push([x,z,Math.max(2.2,gap||2.2)]);return{x,z}},
    out=(gap,pad,far=0,lim=36)=>{for(let i=0;i<300;i++){const x=rnd(-lim,lim),z=rnd(-lim,lim);if(!brRoomAt(x,z)&&Math.hypot(x,z)>far&&free(x,z,gap,pad))return keep(x,z,2.2)}return null},
    room=(r,gap,pad=.8)=>{for(let i=0;i<120;i++){const x=r.x+rnd(-1,1)*(r.hw-1.5),z=r.z+rnd(-1,1)*(r.hd-1.3);if(brRoomAt(x,z)===r&&free(x,z,gap,pad))return keep(x,z,2.2)}return null};
  brBagL=[];taken.push([P.x,P.z,3]);for(const b of BR.bots)taken.push([b.x,b.z,3]);
  /* guardians: the crown one always holds its room, the others move between the rest */
  const held=BR.guards?BR_ROOMS.filter(r=>r.guard&&TYPES[r.guard[0]].slam).concat(BR_ROOMS.filter(r=>r.guard&&!TYPES[r.guard[0]].slam).sort(()=>Math.random()-.5).slice(0,2)):[];
  for(const r of held){const[t,x,z,el]=r.guard,gold=!!TYPES[t].slam;brFoe(t,r.x+x,r.z+z,el,gold?300:130,gold?3:2,{isGuardian:true});taken.push([r.x+x,r.z+z,2.6])}
  /* 2 purple crowned jackpot chests: inside 2 random buildings far apart from each other, never outside */
  const big=BR_ROOMS.filter(r=>!r.thin),r1=big[Math.floor(Math.random()*big.length)],gapTo=r=>Math.hypot(r.x-r1.x,r.z-r1.z),apart=big.filter(r=>r!==r1).sort((a,b)=>gapTo(b)-gapTo(a)),far40=apart.filter(r=>gapTo(r)>=40),farR=far40.length?far40:apart.slice(0,2);
  const jackpotRooms=new Set([r1,farR[Math.floor(Math.random()*farR.length)]||BR_ROOMS.find(r=>r!==r1)]);
  /* building floor loot and other chests stay blue and lower; only the 2 crowned chests drop purple */
  for(const r of BR_ROOMS){
    const h=held.includes(r),jp=jackpotRooms.has(r);
    let b=r.thin?null:room(r,2.4,jp?1.05:.8);
    if(!b&&jp)b=room(r,1.4,.85)||(r.loot.length?keep(r.x+r.loot[0][0],r.z+r.loot[0][1],2.2):null);
    if(b)brBox(b.x,b.z,jp?3:h||Math.random()<.4?2:1);
    for(let i=0,n=Math.floor(rnd(1,3.99));i<n;i++){const q=room(r,2);if(q){const k=brBag();brDrop(k,brRoll(k,.45),q.x,q.z)}}}
  for(let i=0;i<6;i++){const q=out(11,1.5);if(q)brBox(q.x,q.z,Math.random()<.2?2:1)}
  /* two or three small ones guard each find; one of them carries it */
  if(BR.guards)for(let i=0;i<4;i++){const q=out(8,1.8);if(!q)continue;const el=ELS[Math.floor(Math.random()*3)],n=Math.random()<.4?3:2;
    for(let j=0;j<n;j++){const s=brSpot(q.x,q.z,1.9,.8),t=BR_MAP.pests[(i+j)%BR_MAP.pests.length];brFoe(t,s.x,s.z,el,BR_PEST.hp[t],1,{isPest:true,pay:j===0||Math.random()<.35,dm:.55,wanT:rnd(0,3)})}}
  /* loose gems: scattered with room between them, never in the same place twice */
  for(let i=0;i<20;i++){const q=out(5.6,1);if(!q)break;const k=brBag();brDrop(k,brRoll(k,.14),q.x,q.z)}}
/* later on: one fresh box inside the next circle, never in front of anyone */
function brRestock(){const s=BR.storm;for(let i=0;i<40;i++){const p=brSpot(s.nx,s.nz,Math.max(3,s.nr*.85),1.5);if(brBushAt(p.x,p.z)>=0||[P,...BR.bots].some(u=>Math.hypot(u.x-p.x,u.z-p.z)<(i<20?13:7)))continue;const e=brBox(p.x,p.z,2);if(MP.on)duoSpawned(e);return}}

/* ---- ears ---- */
const BRE={r:16,el:null,list:[],step:0};
const BR_FOOT='<svg viewBox="-32 -32 64 64" aria-hidden="true"><path class="k" d="M0-25L15-5Q0-12-15-5Z"/><g class="f"><ellipse cx="-4.6" cy="5" rx="3.3" ry="5"/><circle cx="-4.6" cy="13.4" r="2.5"/><ellipse cx="4.6" cy="11" rx="3.3" ry="5"/><circle cx="4.6" cy="19.4" r="2.5"/></g></svg>';
/* a recorded step, placed left or right and softened by distance */
function brStepSnd(b,d){
  if(!audio())return;const L=SBUF[brRoomAt(b.x,b.z)||Math.hypot(b.x,b.z)<9?'footstep_concrete':'footstep_grass'];if(!L||!L.length)return;
  const k=1-d/BRE.r,t=AC.currentTime,s=AC.createBufferSource(),f=AC.createBiquadFilter(),g=AC.createGain(),p=AC.createStereoPanner?AC.createStereoPanner():null;
  s.buffer=L[Math.floor(Math.random()*L.length)];s.playbackRate.value=rnd(.86,1);f.type='lowpass';f.frequency.value=900+5200*k*k;g.gain.value=.12+.75*k*k;
  const dx=b.x-P.x,dz=b.z-P.z;s.connect(f);f.connect(g);if(p){p.pan.value=clamp((dx*Math.cos(YAW)-dz*Math.sin(YAW))/7,-.9,.9);g.connect(p);p.connect(master)}else g.connect(master);s.start(t)}
/* someone lying still, or anyone in a bush, makes no sound: the bushes stay the place to hide */
function brEars(dt){
  const near=[];
  if(P.alive&&!BR.over&&BR.hold<=0)for(const b of BR.bots){if(b.state==='dead'||b.ally)continue;
    const d=Math.hypot(b.x-P.x,b.z-P.z),m=Math.hypot(b.x-(b.ex??b.x),b.z-(b.ez??b.z));b.ex=b.x;b.ez=b.z;
    b.walk=(b.walk||0)+(m<1?m:0);b.moving=m/Math.max(dt,.001)>1?.5:Math.max(0,(b.moving||0)-dt);
    if(d>BRE.r||brBushAt(b.x,b.z)>=0){b.heardK=Math.max(0,(b.heardK||0)-dt*3);continue}
    near.push([b,d]);if(b.walk>1.55){b.walk=0;b.stepD=d;b.step=true}}
  near.sort((p,q)=>p[1]-q[1]);near.forEach(([b,d],i)=>{if(b.step&&i<2)brStepSnd(b,b.g.visible?Math.min(BRE.r*.98,d*1.5):d);b.step=false});
  /* arrows only for those off screen or behind a wall, two at most, on a ring round your hero */
  const wrap=BRE.el||(BRE.el=$('brEar'));if(!BRE.list.length)for(let i=0;i<2;i++){const n=document.createElement('i');n.innerHTML=BR_FOOT;wrap.appendChild(n);BRE.list.push({n,b:null,k:0,a:0})}
  const W=VW(),H=VH(),show=near.filter(([b])=>{if(!(b.moving>0))return false;if(!b.g.visible)return true;v3.set(b.x,1,b.z).project(camera);return Math.abs(v3.x)>.96||Math.abs(v3.y)>.94}).slice(0,2);
  for(const s of BRE.list)if(s.b&&!show.some(q=>q[0]===s.b))s.gone=true;
  for(const[b,d]of show){let s=BRE.list.find(q=>q.b===b);if(!s){s=BRE.list.find(q=>q.k<=.02);if(!s)continue;s.b=b;s.k=0;s.a=null}s.gone=false;s.d=d}
  v3.set(P.x,1,P.z).project(camera);const cx=(v3.x*.5+.5)*W,cy=(-v3.y*.5+.5)*H,R=clamp(Math.min(W,H)*.27,92,190);
  for(const s of BRE.list){s.k+=((s.gone||!s.b?0:1)-s.k)*(1-Math.exp(-9*dt));if(s.k<.02&&s.gone){s.b=null;s.gone=false}
    if(!s.b){if(s.on){s.n.style.opacity=0;s.on=false}continue}
    v3.set(P.x+(s.b.x-P.x)*.3,1,P.z+(s.b.z-P.z)*.3).project(camera);const a=Math.atan2((-v3.y*.5+.5)*H-cy,(v3.x*.5+.5)*W-cx);s.a=s.a===null?a:angLerp(s.a,a,1-Math.exp(-12*dt));
    const q=1-clamp((s.d-5)/(BRE.r-5));s.on=true;s.n.style.opacity=(s.k*(.72+.28*q)).toFixed(2);s.n.classList.toggle('hot',s.d<8.5);
    s.n.style.transform=`translate(${(cx+Math.cos(s.a)*R).toFixed(1)}px,${(cy+Math.sin(s.a)*R).toFixed(1)}px) translate(-50%,-50%) scale(${(.8+.3*q).toFixed(3)}) rotate(${(s.a+Math.PI/2).toFixed(3)}rad)`}}
function brEarsClean(){for(const s of BRE.list){s.b=null;s.k=0;s.gone=false;s.on=false;s.n.style.opacity=0}}
