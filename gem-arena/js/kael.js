'use strict';
/* ================= Kael: A rank, fire damage dealer (?kael=1) and the preview lab (?lab=1) =================
   A starter hero: decent, not S rank. Every skill is a sword technique that uses the swordsman's full-body animations. The fire is shown only the way
   the game already shows a slash: orange slash streaks, plus the game's own burn status on the enemy. No floating embers, no circles on the ground.
   Basic   : three sword swings, all fire. A hit ignites the enemy (the game's own burn).
   Passive : ember edge. Hits on burning enemies build heat (up to 5): +5% damage per stack. Heat drops after 2.5s of not hitting.
   E       : fire cyclone. The normal whirl, nothing added (no pull); it tags what it hits as scorched.
   R       : scorching cleave. The overhead cleave, then a lane of magma rocks that Kael sets one by one, pulsing for 4s that slows and burns what stands in it. Crushes pulled enemies.
   Ultimate: inferno rush. The crescent rush (three fast cuts and a spin) with fire slash trails and a burst of fire slashes at the end. No camera moves.
   Story mode has no level-ups, no xp and no dash (every hero rolls). The lab posts messages from the tlw page: {kael:'cast',what:'E'|'R'|'ult'}. */
const _qk=new URLSearchParams(location.search),LAB=_qk.has('lab');let KAEL=_qk.has('kael');
const KAEL_SKILLS=['whirl','cleave'];
function kaelMode(on){if(typeof kClearGround==='function')kClearGround();KAEL=on||_qk.has('kael');if(!KAEL){if(KA.ult&&KA.ult.type==='F'){G.noAttack=false}KA.ult=null;if(KA.len0!==undefined){WEAP.sword.len=KA.len0;KA.len0=undefined}document.body.classList.remove('nolv');const v=document.getElementById('kvig');if(v)v.style.opacity=0}}
const KA={us:_qk.get('ult')||'7',xv:_qk.get('x')||'1',cam:true,camOut:null,run:-1,ult:null,busy:false,fl:null,heat:0,heatT:0,cur:null,curT:-9,cracks:[],lanes:[],meteors:[],buff:null,base:null,ph:0,hp:0};
/* skill combos: the cyclone is a normal spin that tags every enemy it hits as scorched, and the cleave that lands on a scorched enemy crushes it (x1.6 and a crack in the ground) */
const KTAG={whirl:'scorched'},KPAY={cleave:['scorched']};
function kFlash(a=.3){if(!KA.fl){const f=document.createElement('div');f.id='kflash';f.style.cssText='position:fixed;inset:0;background:#fff;opacity:0;pointer-events:none;z-index:30';document.body.appendChild(f);KA.fl=f}KA.fl.animate([{opacity:a},{opacity:0}],{duration:300,easing:'ease-out'})}
/* the game's own slash streak, tinted fire: this is the only fire look Kael uses */
function kStreak(x,z,ang,len,w,life=.4,y=1.15,col=0xff7a45){streakFx(x,y,z,ang,len,{life,w});const f=fx[fx.length-1];if(f&&f.mat)f.mat.color.setHex(col)}
/* a dark warm vignette that closes in during the ultimate so the slashes pop, then opens again */
function kVig(on){let v=document.getElementById('kvig');if(!v){v=document.createElement('div');v.id='kvig';v.style.cssText='position:fixed;inset:0;pointer-events:none;z-index:29;opacity:0;background:radial-gradient(ellipse at center,rgba(0,0,0,0) 42%,rgba(46,14,0,.62) 100%)';document.body.appendChild(v)}
  v.animate([{opacity:on?0:1},{opacity:on?1:0}],{duration:on?260:500,fill:'forwards',easing:'ease-out'})}
function kCrack(x,z,ang,len){let cx=x,cz=z,a=ang;const g=new THREE.Group();
  for(let i=0;i<Math.ceil(len/1.6);i++){const seg=1.2+Math.random()*.6,m=new THREE.Mesh(new THREE.BoxGeometry(.28+Math.random()*.2,.04,seg),new THREE.MeshBasicMaterial({color:0x2a1d14,transparent:true,opacity:.9,depthWrite:false}));
    m.position.set(cx+Math.sin(a)*seg/2,.06,cz+Math.cos(a)*seg/2);m.rotation.y=a;g.add(m);cx+=Math.sin(a)*seg;cz+=Math.cos(a)*seg;a+=rnd(-.35,.35)}
  scene.add(g);KA.cracks.push({g,t:0,life:2.2})}
const KC1=new THREE.Color('#c4491a'),KC2=new THREE.Color('#ffa23c');let KRG=null;const kRock=()=>KRG||(KRG=new THREE.IcosahedronGeometry(.55,0)); // made on first use, so loading the page creates nothing (the parity harness counts every Math.random at load)
/* magma rocks: low faceted slabs that stay where the cleave landed and pulse like hot lava; whoever steps on them burns */
function kMagma(x,z,a){const mat=gemMat('#ffa23c','#7a2a0e',.3),rocks=[];
  for(let j=0;j<8;j++)for(const side of[-1,1]){if(Math.random()<.25)continue;const d=1.8+j*1.15+rnd(-.2,.2),lat=side*(.35+Math.random()*.9),px=x+Math.sin(a)*d+Math.cos(a)*lat,pz=z+Math.cos(a)*d-Math.sin(a)*lat,sc=.7+Math.random()*.6;
    const m=new THREE.Mesh(kRock(),mat);m.position.set(px,.12,pz);m.rotation.y=Math.random()*6;m.userData.s=[sc*1.25,sc*.45,sc*1.1];m.userData.ap=.3+(d-1.8)*.04;m.userData.hit=false;m.scale.set(...m.userData.s);addHull(m,.08,OL_BLACK);m.scale.set(0,0,0);scene.add(m);rocks.push(m)}
  return{mat,rocks}}
/* the ultimate's eruption: magma rocks burst up in rings, spreading outward from him, then stay and pulse like the cleave's rocks */
function kMagmaRing(x,z){const mat=gemMat('#ffa23c','#7a2a0e',.3),rocks=[];
  for(const[R,n]of[[2.4,6],[4.4,9],[6.4,12],[8.4,15]])for(let i=0;i<n;i++){const a=i/n*6.283+Math.random()*.4,d=R+rnd(-.35,.35),sc=.8+Math.random()*.7,
    m=new THREE.Mesh(kRock(),mat);m.position.set(x+Math.sin(a)*d,.12,z+Math.cos(a)*d);m.rotation.y=Math.random()*6;m.userData.s=[sc*1.25,sc*.5,sc*1.1];m.userData.ap=.04+R*.055;m.userData.hit=false;m.userData.pop=true;
    m.scale.set(...m.userData.s);addHull(m,.08,OL_BLACK);m.scale.set(0,0,0);scene.add(m);rocks.push(m)}
  return{mat,rocks}}
const kHit=(e,dmg,o)=>{KA.busy=true;hitEnemy(e,dmg*.6,o);KA.busy=false};
const kRad=e=>kAlive(e)&&e.T&&e.T.r>1.2?e.T.r-.4:0,kAlive=e=>e&&!e.isRock&&e.state!=='spawn'&&e.state!=='dead'; // a gem rock is never a living target
function kaelFx(dt){
  for(let i=KA.cracks.length-1;i>=0;i--){const c=KA.cracks[i];c.t+=dt;const k=c.t/c.life;c.g.children.forEach(m=>m.material.opacity=.9*Math.min(1,(1-k)*2.5));if(k>=1){c.g.children.forEach(m=>{m.geometry.dispose();m.material.dispose()});scene.remove(c.g);KA.cracks.splice(i,1)}}
  if(G.title||G.paused)return;
  // the cleave's lane: fire slash lines lie along the ground for 4s, and what stands in it is slowed and keeps burning
  for(let i=KA.lanes.length-1;i>=0;i--){const l=KA.lanes[i];l.t+=dt;l.sk-=dt;l.tk-=dt;
    l.mat.uniforms.uB.value.lerpColors(KC1,KC2,.5+.5*Math.sin(l.t*5.5)); // magma pulse
    const fade=Math.min(1,Math.max(0,(l.life-l.t)/.5));
    l.rocks.forEach(r=>{const u=r.userData,k=Math.min(1,Math.max(0,(l.t-u.ap)/.2)),g=u.pop?(k<=0?0:1+2.70158*Math.pow(k-1,3)+1.70158*Math.pow(k-1,2)):1-Math.pow(1-k,3),f=g*fade;r.scale.set(u.s[0]*f,u.s[1]*f,u.s[2]*f);
      if(!u.hit&&l.t>=u.ap){u.hit=true;l.hit??=new Set();for(const e of [...enemies,...rocks]){if(e.isRock){if(e.state!=='dead'&&Math.hypot(e.x-r.position.x,e.z-r.position.z)<2+e.T.r)hitRock(e,28);continue}if(kAlive(e)&&!l.hit.has(e)&&Math.hypot(e.x-r.position.x,e.z-r.position.z)<2+e.T.r){l.hit.add(e);hitEnemy(e,u.pop?36:34,{x:l.x,z:l.z,kb:u.pop?7:3,el:'fire',bonus:1,kind:'sword'});if(u.pop)e.stun=Math.max(e.stun||0,.5)}}}}); // each rock lands in turn and hits whoever is there (once per lane)
    if(l.tk<=0){l.tk=.4;for(const e of [...enemies,...rocks]){if(e.isRock){if(e.state==='dead')continue;const rx=e.x-l.x,rz=e.z-l.z,ral=rx*Math.sin(l.a)+rz*Math.cos(l.a),rpe=Math.abs(rx*Math.cos(l.a)-rz*Math.sin(l.a));if(l.zr?Math.hypot(rx,rz)<l.zr+e.T.r:(ral>-.5&&ral<11&&rpe<1.7+e.T.r))hitRock(e,9);continue}if(!kAlive(e))continue;const dx=e.x-l.x,dz=e.z-l.z,al=dx*Math.sin(l.a)+dz*Math.cos(l.a),pe=Math.abs(dx*Math.cos(l.a)-dz*Math.sin(l.a));
      if(l.zr?Math.hypot(dx,dz)<l.zr+e.T.r:(al>-.5&&al<11&&pe<1.7+e.T.r)){e.kSlow=G.time+.7;kHit(e,9,{x:l.x,z:l.z,kb:0,el:'fire',bonus:1,kind:'prism'})}}}
    if(l.t>=l.life){l.rocks.forEach(r=>{r.traverse(o=>{if(o!==r&&o.geometry)o.geometry.dispose()});scene.remove(r)});l.mat.dispose();KA.lanes.splice(i,1)}}
}
function kClearGround(){ // the magma rocks and cracks live in the scene, so emptying the lists alone left them lying there for good
  for(const l of KA.lanes){l.rocks.forEach(r=>{r.traverse(o=>{if(o!==r&&o.geometry)o.geometry.dispose()});scene.remove(r)});l.mat.dispose()}KA.lanes.length=0;
  for(const c of KA.cracks){c.g.children.forEach(m=>{m.geometry.dispose();m.material.dispose()});scene.remove(c.g)}KA.cracks.length=0}
function kaelInit(){if(KA.len0!==undefined){WEAP.sword.len=KA.len0;KA.len0=undefined}G.noAttack=false;P.slots=KAEL_SKILLS.slice();for(const k of P.slots)U[k]=Math.max(1,U[k]||0);P.elMode='cycle';applyEl('fire');KA.ult=null;KA.heat=0;KA.cur=null;kClearGround();renderActs()}
function teamKael(active){
  if(!active&&KA.ult){if(KA.ult.type==='F')G.noAttack=false;KA.ult=null}
  KAEL=active;
  if(!KAEL)return;
  if(KA.run!==G.runId){
    KA.run=G.runId;
    kaelInit();
  }else{
    applyEl('fire');
  }
}
function kaelSet(){}
{const _gx=gainXp;gainXp=function(n){if(KAEL&&(G.mode==='story'||LAB))return;return _gx.apply(this,arguments)}} // no xp, so no level-up banner either
/* ---- combos and heat ---- */
function kCrush(e){const a=Math.atan2(e.x-P.x,e.z-P.z);popNum(e.x,3.2,e.z,'crush!','dot','#ffffff');shake=Math.max(shake,.35);hs(.07);sfx('nova')}
{const _hit=hitEnemy;hitEnemy=function(e,base,o){
  if(KAEL&&e&&!KA.busy&&o&&o.x!==undefined&&!e.isRock&&e.state!=='dead'){
    const live=e.kTag&&e.kTag.until>G.time?e.kTag.t:null;
    if(KA.cur&&G.time-KA.curT<2.4){
      if(live&&KPAY[KA.cur]&&KPAY[KA.cur].includes(live)){base*=1.6;e.kTag=null;kCrush(e)}
      else if(KTAG[KA.cur]&&!live){e.kTag={t:KTAG[KA.cur],until:G.time+3.5};popNum(e.x,2.8,e.z,e.kTag.t,'dot','#ffffff')}}
    if(o.kind==='sword'&&KA.heat>0)base*=1+.05*KA.heat}
  const wasBurning=e&&e.burn>0,r=_hit.call(this,e,base,o);
  if(KAEL&&!KA.busy&&o&&o.kind==='sword'&&wasBurning&&e&&e.state!=='dead'&&!e.isRock){KA.heat=Math.min(5,KA.heat+1);KA.heatT=2.5;if(KA.heat===3||KA.heat===5)popNum(P.x,2.7,P.z,'heat '+KA.heat,'dot','#ffffff')}
  return r}}
{const _cast=castActive;castActive=function(k){const b=(P.acd&&P.acd[k])||0;const r=_cast.apply(this,arguments);if(KAEL&&P.acd&&(P.acd[k]||0)>b){sfx(P.slots.indexOf(k)===1?'kVoiceR':'kVoiceE');KA.cur=k;KA.curT=G.time;
  if(k==='cleave'){const a=P.face;KA.lanes.push({x:P.x,z:P.z,a,t:0,life:4,sk:0,tk:0,...kMagma(P.x,P.z,a)});setTimeout(()=>{shake=Math.max(shake,.3);sfx('nova')},300)}}
  return r}}
/* the cleave's own thrown crescent and its slam ring are not used: Kael sets the magma rocks one by one instead */
{const _cw=cWave;cWave=function(){if(KAEL&&(KA.cur==='cleave'||KA.cur==='ult')&&G.time-KA.curT<1)return;return _cw.apply(this,arguments)}}
{const _rf=ringFx;ringFx=function(x,z,col,r0,r1){if(KAEL&&(KA.cur==='cleave'||KA.cur==='ult')&&G.time-KA.curT<1&&r1===2.2)return;return _rf.apply(this,arguments)}}
/* ---- the ultimate: inferno rush, no camera moves ----
   wind-up (blade gathers fire, the edges darken, time slows) -> three cuts, each a big crossing fire slash with a white-hot core, speed lines and an X on every enemy it passes
   -> the finish: one huge diagonal slash through him that splits the ground into lava (the same pulsing magma rocks as the cleave) */
/* ---- the ultimate: sunder, a real sword technique with its own camera ----
   A rank: one heavy combo, not a screen clear. He coils low, lunges through with a rising cut, cuts back, leaps, and brings the blade down in a heavy overhead slam.
   It is a new full-body move built from the swordsman's own pose library (so it moves like the rest of his techniques), the slashes are the game's own slash arcs on each cut,
   and the camera works shot by shot: low behind him on the coil, whipping alongside on the lunge, round the front on the backswing, pulled up and back for the slam, then easing home. */
MOVES.sunder={len:1.5};
MV_T.sunder=TL([[0,{}],
  [.12,{...crouch(.34,1.3),sx:.6,...CUT.low,ax:.8,bx:-.5,sy:.5}],[.3,{...crouch(.34,1.3),sx:.6,...CUT.low,ax:.8,bx:-.5,sy:.5}],
  [.4,{...CUT.fhLo,sx:.45,hd:.2,k0:1,k1:.5,l0:-.7,l1:.4,y:.1},'i'],[.52,{...CUT.fhHi,sx:.2,y:.4},'o'],
  [.62,{...CUT.bhLo,sx:.4,y:.15,l0:-.5,l1:.3},'i'],[.74,{...CUT.bhHi,sx:.1,y:.9,k0:.6,k1:.6},'o'],
  [.9,{...CUT.over,sx:-.25,y:1.5,k0:.7,k1:.7,l0:-.4,l1:-.4}],
  [1.05,{...CUT.slam,wx:1.8,wz:.5,ax:-.9,bx:-.9,sx:.7,y:0,hd:.35,k0:1.4,k1:1,l0:-.7,l1:.2},'i'],[1.3,{}],[1.5,{...GUARD}]]);
function kSunder(m){
  if(m.t>.38&&m.t<.6){m.vx=m.dx*17;m.vz=m.dz*17}
  fireOnce(m,'c1',.42,()=>{slashFx(false,.4,1.5,-1);arcHit(60,3.6,1.5);sfx('swing');hs(.04);shake=Math.max(shake,.25)});
  fireOnce(m,'c2',.64,()=>{slashFx(false,-.4,1.5,1);arcHit(60,3.6,1.5);sfx('swing');hs(.04);shake=Math.max(shake,.25)});
  fireOnce(m,'c3',.8,()=>{arcHit(40,3.4,1.5);sfx('swing')});
  fireOnce(m,'slam',1.08,()=>{slashFx(false,Math.PI/2,2,-1);shake=Math.max(shake,.7);hs(.16);G.slowmo=.22;sfx('slam');sfx('nova');
    for(const e of [...enemies,...rocks]){if(e.isRock){if(e.state!=='dead'&&Math.hypot(e.x-P.x,e.z-P.z)<4.2+e.T.r&&angDiff(P.face,Math.atan2(e.x-P.x,e.z-P.z))<1.6)hitRock(e,130);continue}if(!kAlive(e))continue;const dx=e.x-P.x,dz=e.z-P.z,d=Math.hypot(dx,dz);if(d<4.2+e.T.r&&angDiff(P.face,Math.atan2(dx,dz))<1.6){hitEnemy(e,130,{x:P.x,z:P.z,kb:9,el:'fire',bonus:1,kind:'sword'});e.stun=Math.max(e.stun||0,.9)}}})}
{const _mt=moveTick;moveTick=function(dt){const m=P.mv;_mt.apply(this,arguments);if(KAEL&&m&&P.mv===m){if(m.k==='sunder')kSunder(m);if(m.k==='kpoke')kPokeTick(m);if(m.k==='kstab'){if(m.t<.2){m.vx=m.dx*9;m.vz=m.dz*9}fireOnce(m,'stab',.14,()=>{if(KA.ult)kStab(KA.ult)})}}}}
/* ten sword slash ultimates, no camera yet (the camera is added to whichever he picks). Each is a body move the swordsman already has (or sunder / a spin) plus fire slashes:
   arc = the game's own slash arc with a hit, wave = one long fire slash that cuts a line, spinArc = a full spin slash */
MOVES.kspin={len:.55};MV_T.kspin=SK_T.spin;
function kArc(dir,tilt,scl,dmg,reach,ang){slashFx(false,tilt,scl,dir);arcHit(dmg,reach,ang);hs(.04);shake=Math.max(shake,.22);sfx('swing')}
function kSpinArc(scl,dmg,reach){slashFx(true,0,scl,1,{ang:P.face+Math.PI*1.5,rev:.13,life:.3});arcHit(dmg,reach,Math.PI);hs(.07);shake=Math.max(shake,.4);sfx('swing');sfx('nova')}
function kWave(off,len,w,dmg){const a=P.face+off,sx=Math.sin(a),sz=Math.cos(a);kStreak(P.x+sx*len/2,P.z+sz*len/2,a,len,w,.5,1.25);kStreak(P.x+sx*len/2,P.z+sz*len/2,a,len,w*.3,.4,1.3,0xfff2d0);
  for(const e of [...enemies,...rocks]){const dx=e.x-P.x,dz=e.z-P.z,al=dx*sx+dz*sz,pe=Math.abs(dx*sz-dz*sx);if(al>-.5&&al<len&&pe<w*.5+e.T.r){if(e.isRock){if(e.state!=='dead')hitRock(e,dmg)}else if(kAlive(e)){hitEnemy(e,dmg,{x:P.x,z:P.z,kb:6,el:'fire',bonus:1,kind:'sword'});e.stun=Math.max(e.stun||0,.4)}}}
  hs(.05);shake=Math.max(shake,.3);sfx('nova')}
/* the picked ultimate: lock-on flurry + cross cut.
   He locks onto one enemy, appears beside it and cuts it twelve times in a quick stream (48 damage a cut). If it dies he locks onto the next nearest and keeps cutting until the twelve are spent.
   Then he finishes with a big X cross cut on the one he is on: a heavy hit and stun, with a smaller hit on whoever stands next to it. No camera yet. */
function kPick(){let b=null,bd=9;for(const e of enemies){if(!kAlive(e))continue;const d=Math.hypot(e.x-P.x,e.z-P.z)-kRad(e);if(d<bd){bd=d;b=e}}return b}
/* he runs to the target (no teleport, no hopping): fast, but you see him cross the ground; he only cuts once he is beside it.
   One target only. If it dies early he still finishes the whole sequence on the spot where it fell: all ten cuts, then the X. */
function kChase(x,z,dt,r=0){const dx=x-P.x,dz=z-P.z,d=Math.hypot(dx,dz)||1;P.face=Math.atan2(dx,dz);if(d>1.6+r){const st=Math.min(26*dt,d-1.6-r);P.x+=dx/d*st;P.z+=dz/d*st}return d<=2.3+r} // r = the target's body radius (the titan is wide)
function kHold(e,fn){const hp0=e.hp;e.hp+=1e6;fn();const dmg=hp0+1e6-e.hp;e.hp=Math.max(1,hp0-dmg);e.burn=0} // it takes the damage but cannot die until the X
/* the flurry is a pierce dance (Charlie: like prism step, one target): he streaks THROUGH it, front to back and back again, one clear cut per pass.
   Every pass leaves its line hanging; after the last one they all flare together, then the thrust. */
const KPASS=8,KGAP=.19,KDASH=.1,KFAN=[0,.5,-.55,-.8,.85,.65,-.3,.2];
function kPass(u){const r=kRad(u.tg),i=u.hit;if(u.base===undefined){u.base=Math.atan2(P.x-u.lx,P.z-u.lz);u.segs=[]}
  const a=u.base+(i%2?0:Math.PI)+KFAN[i%KFAN.length],o={x:clamp(u.lx+Math.sin(a)*(r+2.1),-ARENA+.6,ARENA-.6),z:clamp(u.lz+Math.cos(a)*(r+2.1),-ARENA+.6,ARENA-.6)};if(NAV)navClamp(o,.6);
  u.pass={t:0,x0:P.x,z0:P.z,x1:o.x,z1:o.z,cut:false};afterimage();sfx('roll');u.hit++}
function kPassTick(u,dt){const s=u.pass;if(!s)return;s.t+=dt;const k=Math.min(1,s.t/KDASH),dx=s.x1-s.x0,dz=s.z1-s.z0,yaw=Math.atan2(dx,dz);
  P.x=s.x0+dx*ease(k);P.z=s.z0+dz*ease(k);P.face=yaw;
  if(!s.cut&&k>=.5){s.cut=true;const e=u.tg,alt=u.hit%2===0,A0=new THREE.Vector3(s.x0,1.15,s.z0),B=new THREE.Vector3(s.x1,1.15,s.z1);
    P.atkT=0;P.fired=true;P.bk=alt;P.p0=poseRead();P.atkTgt=e;slashFx(false,alt?-.45:.45,1.7,alt?1:-1);
    stabLine(A0,B,.1,.8);kStreak(u.lx,u.lz,yaw,7,.75,.45,1.15,alt?0xffd9a0:0xff7a45);u.segs.push([A0,B]);
    if(kAlive(e))kHold(e,()=>hitEnemy(e,45,{x:s.x0,z:s.z0,kb:.6,el:'fire',bonus:1,kind:'sword'}));
    for(let j=0;j<6;j++)ember(u.lx+rnd(-.5,.5),rnd(.5,1.8),u.lz+rnd(-.5,.5));hs(.045);G.slowmo=Math.max(G.slowmo||0,.07);shake=Math.max(shake,.22);sfx('swing');sfx('hit',true)}
  if(k>=1){afterimage();u.pass=null;P.face=Math.atan2(u.lx-P.x,u.lz-P.z)}}
function kFlare(u){(u.segs||[]).forEach(([a,b],i)=>stabLine(a,b,.3,.5,i*.018));ringFx(u.lx,u.lz,0xffa23c,.4,5,.55,.9);$('flash').animate([{opacity:.3},{opacity:0}],{duration:300});hs(.12);shake=Math.max(shake,.55);sfx('nova')}
function kFlurryHit(u){const e=u.tg;P.face=Math.atan2(u.lx-P.x,u.lz-P.z);const alt=u.hit%2===1;slashFx(false,alt?-.4:.4,1.5,alt?1:-1);
  P.atkT=0;P.fired=true;P.bk=alt;P.p0=poseRead();P.atkTgt=e;if(kAlive(e))kHold(e,()=>hitEnemy(e,48,{x:P.x,z:P.z,kb:1.2,el:'fire',bonus:1,kind:'sword'}));hs(.03);shake=Math.max(shake,.15);sfx('swing');u.hit++}
/* the X at the end, four looks to choose from (KA.xv): 1 small crescent X, 2 sharp line X, 3 carved ground X, 4 reveal X (thin lines appear, then burst) */
function kGroundX(x,z,a){const g=new THREE.Group();g.position.set(x,.1,z);
  for(const o of[Math.PI/4,-Math.PI/4]){for(const[w,c,ro]of[[.95,0xe8702a,6],[.3,0xfff2d0,7]]){const m=new THREE.Mesh(new THREE.BoxGeometry(w,.06,8),new THREE.MeshBasicMaterial({color:c,transparent:true,opacity:.95,depthWrite:false,depthTest:false}));m.renderOrder=ro;m.rotation.y=a+o;g.add(m)}}
  scene.add(g);KA.cracks.push({g,t:0,life:1.3})}
function kXFx(x,z,v){const a=YAW,O=[0,Math.PI/2]; // the game camera is fixed at 45 degrees; a streak at the camera yaw and one square to it draw as a true X on screen
 
  if(v==='1'){slashFx(false,.65,2.1,1);slashFx(false,-.65,2.1,-1)} // both crescents in the same instant
  else if(v==='2'){for(const o of O){kStreak(x,z,a+o,9,.9,.4,1.2);kStreak(x,z,a+o,9,.25,.35,1.25,0xffffff)}}
  else if(v==='3'){kGroundX(x,z,a);for(const o of O)kStreak(x,z,a+o,6,.5,.25,1.1)}
  else{for(const o of O)kStreak(x,z,a+o,9,.3,.3,1.2,0xfff2d0);setTimeout(()=>{for(const o of O){kStreak(x,z,a+o,9,1.9,.4,1.2);kStreak(x,z,a+o,9,.5,.3,1.25,0xffffff)}kFlash(.2)},170)}
  kFlash(.1)}
function kCross(u){const e=u.tg;P.face=Math.atan2(u.lx-P.x,u.lz-P.z);const v=KA.xv;kXFx(u.lx,u.lz,v);
  const land=()=>{hs(.16);shake=Math.max(shake,.65);sfx('slam');sfx('swing');G.slowmo=.2}; // a heavy thud and the sword whoosh, no bellif(v==='1')land();else setTimeout(land,v==='4'?170:60);
  if(kAlive(e)){hitEnemy(e,255,{x:P.x,z:P.z,kb:6,el:'fire',bonus:1,kind:'sword'});e.stun=Math.max(e.stun||0,1)}}
/* the last hit: one straight thrust into the enemy (the dash technique's lunge pose and the game's own stab line), instead of the X */
MOVES.kstab={len:.5};MV_T.kstab=SK_T.dash;
const KAEL_SKILL=.22; // E and R: each hit now lands about like a basic attack (the ultimate and the burn are not touched)
const KAEL_BASIC=.65,KPOKE_MULT=1.7; // basic attacks at 65% of the swordsman's; the third hit (a thrust) lands 1.7x a normal one
/* basic combo: slash, slash, THRUST. The third hit borrows the ultimate's lunge pose and stab line, without its slow-mo */
MOVES.kpoke={len:.34};MV_T.kpoke=SK_T.dash;
function kPoke(tg){P.tgt=tg;const inv=P.inv;startMove('kpoke');P.inv=inv;P.swings++;P.cd=.42;P.mv.foe=tg} // no free i-frames from a basic attack
function kPokeTick(m){const e=m.foe,live=e&&e.state!=='dead'&&e.state!=='spawn';
  if(m.t<.12&&(!live||Math.hypot(e.x-P.x,e.z-P.z)>e.T.r+1)){m.vx=m.dx*10;m.vz=m.dz*10}
  fireOnce(m,'poke',.12,()=>{const dmg=WEAP.sword.dmg*KPOKE_MULT;
    if(live&&Math.hypot(e.x-P.x,e.z-P.z)<WEAP.sword.reach+e.T.r+1.5){stabFx(e,m.ox,m.oz,m.dx,m.dz);if(e.isRock)hitRock(e,dmg*KAEL_BASIC);else hitEnemy(e,dmg,{x:P.x,z:P.z,kb:9,el:P.el,bonus:1,kind:'sword',basic:true})}
    else kStreak(P.x+m.dx,P.z+m.dz,P.face,3,.7,.25,1.15);
    hs(.035);shake=Math.max(shake,.25);sfx('slam')})}
function kStab(u){const e=u.tg;u.struck=true;if(e)e.ultHeld=false;const dx=u.lx-P.x,dz=u.lz-P.z,d=Math.hypot(dx,dz)||1;P.face=Math.atan2(dx,dz);
  if(kAlive(e)){stabFx(e,P.x,P.z,dx/d,dz/d);hitEnemy(e,255,{x:P.x,z:P.z,kb:6,el:'fire',bonus:1,kind:'sword'});e.stun=Math.max(e.stun||0,1)}else kStreak(P.x+dx/2,P.z+dz/2,P.face,d+1.5,.9,.3,1.15);
  hs(.24);shake=Math.max(shake,.7);sfx('slam');sfx('swing');kFlash(.22);G.slowmo=.35;P.lockT=P.poseT=1.35;P.inv=Math.max(P.inv,1.6); /* he stays on that last hit, planted and extended, before control comes back */setTimeout(()=>kVig(false),450)} // impact: a hard freeze, a flash, then a slow tail
function kStartStab(u){if(kAlive(u.tg))P.tgt=u.tg;startMove('kstab');P.mv.lv=3;P.face=Math.atan2(u.lx-P.x,u.lz-P.z);G.slowmo=.5;kVig(true);u.stab=true} // the focus: everything slows and the edges close in while he lunges
function kEndFlurry(){kVig(false);if(KA.cam&&KA.ult&&KA.ult.cp)KA.camOut={cp:KA.ult.cp.clone(),cl:KA.ult.cl.clone(),cf:KA.ult.cf,t:0};G.noAttack=false;if(KA.len0!==undefined){WEAP.sword.len=KA.len0;KA.len0=undefined}KA.ult=null}
const KU={
 '1':{body:'rush',ev:[[.17,()=>kArc(-1,.4,1.7,40,3.6,1.5)],[.41,()=>kArc(1,-.4,1.7,40,3.6,1.5)],[.65,()=>kArc(-1,.4,1.7,40,3.6,1.5)],[.85,()=>kSpinArc(2.3,70,4.2)]]},
 '2':{body:'sunder',ev:[]},
 '3':{body:'cleave',ev:[[.4,()=>{kArc(-1,.65,3,70,4,1.7)}],[.46,()=>{kArc(1,-.65,3,70,4,1.7);kWave(0,12,2.4,70)}]]},
 '4':{body:'cleave',ev:[[.4,()=>kWave(0,16,3.6,150)]]},
 '5':{body:'triplex',ev:[[.14,()=>{kArc(-1,.4,1.6,40,3.6,1.5);kWave(-.3,12,1.8,70)}],[.48,()=>{kArc(1,-.4,1.6,40,3.6,1.5);kWave(0,12,1.8,70)}],[.82,()=>{kArc(-1,.4,1.6,40,3.6,1.5);kWave(.3,12,1.8,70)}]]},
 '6':{body:'kspin',ev:[[.22,()=>kSpinArc(3.4,140,5.2)]]},
 '7':{body:'rush',ev:[...Array(9).keys()].map(i=>[.1+i*.09,()=>kArc(i%2?1:-1,i%2?-.4:.4,1.4,26,3.4,1.5)])},
 '8':{body:'kspin',ev:[[.22,()=>{for(const o of[-.8,-.4,0,.4,.8])kWave(o,11,1.6,60)}]]},
 '9':{body:'cleave',ev:[[.4,()=>kWave(0,13,2.6,80)],[.68,()=>{kWave(0,16,3.8,130);hs(.12)}]]},
 '10':{body:'kspin',ev:[[.22,()=>{for(let i=0;i<4;i++)kWave(i*Math.PI/2,10,2,80)}]]}};
{const _tn=tryNova;tryNova=function(){
  if(!KAEL||P.weapon!=='sword'||G.title)return _tn.apply(this,arguments);
  if(!P.alive||P.charge<1||G.paused||KA.ult)return;if(skBusy()||P.roll>0){P.qk='ULT';return}
  if(KA.us==='7'){ // not available on a gem rock: it needs a living enemy, and nothing is spent if there is none
    if(P.tgt&&P.tgt.isRock){popNum(P.x,3,P.z,'no target','dot','#ffffff');return}
    let t0=P.tgt&&kAlive(P.tgt)&&Math.hypot(P.tgt.x-P.x,P.tgt.z-P.z)-kRad(P.tgt)<9?P.tgt:kPick();if(G.mode==='royale'&&!(t0&&t0.isBot))t0=brHeroNear(9)||t0;if(!t0){popNum(P.x,3,P.z,'no target','dot','#ffffff');return}
    if(G.mode==='royale'&&!brCanSeize(t0)){popNum(P.x,3,P.z,'wait','say');return} /* they are in an ultimate already: yours is kept */
    P.charge=0;tallyStart(1);sfx('levelUp');sfx('kUlt');KA.len0=WEAP.sword.len;WEAP.sword.len=.1;G.noAttack=true;P.atkT=-1;
    KA.ult={t:0,type:'F',ev:[],hit:0,tg:t0,lx:t0?t0.x:P.x+Math.sin(P.face)*2.5,lz:t0?t0.z:P.z+Math.cos(P.face)*2.5,acc:0,phase:'flurry',cw:0};KA.cur='ult';KA.curT=G.time;if(G.mode==='royale')brSeize(t0);else if(t0)popNum(t0.x,1.8,t0.z,'trapped','say');return}
  const d=KU[KA.us]||KU['1'];P.charge=0;tallyStart(1);sfx('levelUp');sfx('kUlt');startMove(d.body);P.mv.lv=3;P.inv=Math.max(P.inv,.6);
  KA.ult={t:0,type:KA.us,ev:d.ev.map(e=>({t:e[0],f:e[1],d:false}))};KA.cur='ult';KA.curT=G.time}}
{const _c2=castActive;castActive=function(k){if(KA.ult&&KA.ult.ph==='wind')return;return _c2.apply(this,arguments)}}
/* each cut is the game's own rush slash (it already follows his body, fire coloured); we only add the impact: a hit stop, a shake and a sound */
function kCut(i){hs(.06);shake=Math.max(shake,.36);sfx('swing');sfx('nova')}
/* the finish: a heavy hit and stun on everything in the cone in front of him, with a long hit stop; no extra effects, the orange blade is the look */
function kFinish(){G.slowmo=.25;hs(.18);shake=Math.max(shake,.8);sfx('nova');sfx('levelUp');
  for(const e of enemies){if(!kAlive(e))continue;if(Math.hypot(e.x-P.x,e.z-P.z)<5.5+e.T.r){kHit(e,120,{x:P.x,z:P.z,kb:10,el:'fire',bonus:1,kind:'sword'});e.stun=Math.max(e.stun||0,.9)}}}
function kaelTick(dt,raw){
  kaelFx(raw||dt);
  if(G.title||G.paused||!P.alive||P.weapon!=='sword')return;
  if(KA.run!==G.runId){KA.run=G.runId;kaelInit()}
  if(G.mode==='story'||LAB){G.pendingLv=0;document.body.classList.add('nolv')}
  if(LAB){P.hp=P.max;if(!KA.ult&&P.charge<1)P.charge=1;for(const k of P.slots)if((P.acd[k]||0)>1.5)P.acd[k]=1.5}
  applyEl('fire');
  if(KA.heat>0){KA.heatT-=dt;if(KA.heatT<=0)KA.heat=0}
  // slow: an enemy in the fire lane keeps only part of the ground it would cover this step
  for(const e of enemies){if(!kAlive(e)){e.kpx=undefined;continue}
    if(e.kSlow>G.time&&e.kpx!==undefined){e.x-=(e.x-e.kpx)*.45;e.z-=(e.z-e.kpz)*.45}e.kpx=e.x;e.kpz=e.z}
  if(KA.ult){const u=KA.ult;u.t+=(raw||dt);for(const e of u.ev)if(!e.d&&u.t>=e.t){e.d=true;e.f()}if(u.type==='F'){u.acc-=dt;P.inv=Math.max(P.inv,.3); // invulnerable for the whole ultimate
      if(u.tg&&!u.struck)u.tg.ultHeld=true;
      if(kAlive(u.tg)){u.lx=u.tg.x;u.lz=u.tg.z;if(u.phase==='flurry'&&u.tg.hp<1)u.tg.hp=1}
      if(u.phase==='flurry'){
        if(!u.hit){if(kChase(u.lx,u.lz,dt,kRad(u.tg))&&u.acc<=0){u.acc=KGAP;kPass(u)}} // run in, then the passes
        else if(!u.pass&&u.acc<=0){if(u.hit<KPASS){u.acc=KGAP;kPass(u)}else{u.phase='cross';u.acc=.34;kFlare(u)}}
        kPassTick(u,dt)}
      else if(u.phase==='cross'&&!u.done){u.cw+=dt;const near=kChase(u.lx,u.lz,dt,kRad(u.tg));if(u.acc<=0&&(near||u.cw>.9)){u.done=true;kStartStab(u);setTimeout(kEndFlurry,1150)}}}
    else if(!P.mv&&u.t>.4)KA.ult=null}
}
/* the ultimate's camera, three shots that follow what is happening:
   approach  : a low chase shot behind and beside him as he runs at the enemy, wide and fast
   flurry    : it swings in close and orbits the two of them while the cuts land, one slow turn across all ten
   the X     : it pulls up and back and holds as the X lands, then eases home over about half a second
   The shots are smoothed, so every change of shot is a glide, not a cut. */
function kaelCam(LK,dt){
  if(!KAEL||!KA.cam)return;
  const o=KA.camOut;
  if(o){o.t+=dt;const w=1-cEase(o.t/.5);if(w<=0){KA.camOut=null;return}camera.position.lerp(o.cp,w);LK.lerp(o.cl,w);const f=cLerp(30,o.cf,w);if(Math.abs(camera.fov-f)>.01){camera.fov=f;camera.updateProjectionMatrix()}return}
  const u=KA.ult;if(!u||u.type!=='F')return;
  const tx=u.lx,tz=u.lz;let dx=tx-P.x,dz=tz-P.z;const d=Math.hypot(dx,dz)||1;dx/=d;dz/=d;const Lx=dz,Lz=-dx,Mx=(P.x+tx)/2,Mz=(P.z+tz)/2;let p,l,fov;
  if(u.phase==='flurry'&&u.hit===0&&d>2.6){p=[P.x+Math.sin(YAW+.45)*7.5,2.6,P.z+Math.cos(YAW+.45)*7.5];l=[P.x+dx*3,1.1,P.z+dz*3];fov=34} // stays on the normal camera's side, only lower and closer, so the start never spins the view
  else if(u.phase==='flurry'){const ph=YAW-1.1+(u.hit/KPASS)*1.1;u.ph1=ph;p=[tx+Math.sin(ph)*10.5,4.6,tz+Math.cos(ph)*10.5]; /* the orbit ends exactly on the normal camera's side, so nothing swings round when it hands back */
   l=[tx,1.2,tz];fov=31} // centred on the enemy: he crosses the frame, the camera does not chase him
  else{const ph=YAW;p=[tx+Math.sin(ph)*7.6,2.7,tz+Math.cos(ph)*7.6];l=[tx,1.2,tz];fov=26} // the thrust: close and tight on the enemy // the X shot sits on the normal camera's line, so going home is only a zoom and a tilt, no rotation
  const T=new THREE.Vector3(...p),L=new THREE.Vector3(...l),k=1-Math.exp(-9*dt);
  if(!u.cp){u.cp=camera.position.clone();u.cl=LK.clone();u.cf=30}u.cp.lerp(T,k);u.cl.lerp(L,k);u.cf+=(fov-u.cf)*k;
  const w=cEase(u.t/.25);camera.position.lerp(u.cp,w);LK.lerp(u.cl,w);const f=cLerp(30,u.cf,w);if(Math.abs(camera.fov-f)>.01){camera.fov=f;camera.updateProjectionMatrix()}
}
/* ---- the lab: the tlw page runs the real game, invulnerable with the ultimate always ready, and talks to it by message ---- */
if(LAB){
  const iv=setInterval(()=>{if(typeof startGame!=='function'||!window.ENV||typeof hero==='undefined')return;clearInterval(iv);setTimeout(()=>{
    const t=$('title');if(t)t.style.display='none';document.body.classList.remove('titling');G.mode='survival';startGame()},700)},300);
  addEventListener('message',e=>{const d=e.data;if(!d||!d.kael)return;
    if(d.kael==='ult-set'){KA.us=String(d.set);KA.ult=null}
    if(d.kael==='cam'){KA.cam=!!d.on}
    if(d.kael==='x-set'){KA.xv=String(d.v)}
    if(d.kael==='x-test'){KA.xv=String(d.v);const t=kPick()||{x:P.x+Math.sin(P.face)*2.5,z:P.z+Math.cos(P.face)*2.5};P.face=Math.atan2(t.x-P.x,t.z-P.z);kXFx(t.x,t.z,KA.xv)}
    if(d.kael==='cast'){if(d.what==='E')castActive(P.slots[0]);else if(d.what==='R')castActive(P.slots[1]);else if(d.what==='ult'){P.charge=1;tryNova()}}})}

/* the ultimate's total, called out once it is over: a big gold figure that counts up */
function kUltTotal(n){if(!(n>0))return;let d=$('kTot');if(d)d.remove();d=document.createElement('div');d.id='kTot';
  d.style.cssText="position:fixed;left:0;right:0;top:22%;z-index:46;pointer-events:none;display:flex;flex-direction:column;align-items:center;gap:8px;color:#FFF8EC;text-shadow:0 2px 8px rgba(40,30,10,.8),0 4px 18px rgba(40,30,10,.6)";
  d.innerHTML="<b style=\"font:italic 400 clamp(61px,11vw,99px)/1 'Editors Note',serif;letter-spacing:-.03em;padding-right:.03em;color:#f5c76b\">0</b><span style=\"font:600 24px/1 Fredoka,sans-serif;letter-spacing:-.01em\">total damage</span>";$('stage').appendChild(d);
  const b=d.firstChild,t0=performance.now();(function up(){const k=Math.min(1,(performance.now()-t0)/700);b.textContent=Math.round(n*(1-Math.pow(1-k,3))).toLocaleString('en-US');if(k<1)requestAnimationFrame(up)})();
  d.animate([{scale:1.6,opacity:0},{scale:1,opacity:1,offset:.12},{scale:1,opacity:1,offset:.82},{scale:.96,opacity:0,translate:'0 -24px'}],{duration:2600,easing:'ease-out',fill:'forwards'}).onfinish=()=>d.remove();sfx('levelUp')}
{let was=null;
  setInterval(()=>{if(KA.ult&&KA.ult.type==='F')was=G.runId;else if(was!==null){if(was===G.runId&&!G.title){kUltTotal(P.tally);P.tallyOn=false}was=null}},60)}
