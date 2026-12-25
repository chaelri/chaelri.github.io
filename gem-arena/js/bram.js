'use strict';
/* ================= Bram: Mountain Ram (tank) =================
   Basic   : Maul: two wide sweeps, then an overhead slam that shakes everyone around it.
   Passive : Grit: every hit he takes hardens him (5 stacks, 4% less damage each). At 5, the next slam is an Aftershock: harder, stuns, heals.
   E       : Ram Charge: behind the shield, straight through. The first hero he meets is thrown back and stunned.
   R       : Bulwark: 1.8 s behind the tower shield, 60% less damage; everything he blocked goes back out in one shockwave.
   F (Ult) : Mountainfall: leaps, comes down with the mountain. Slam, stun, a ring of crystal that slows whoever stays, and a shield for him. */
const BM_CFG={chargeCD:8.5,wallCD:10,autoCD:.86,range:3.05,len:[.6,.6,.76],at:[.27,.27,.37],
  gritMax:5,gritDur:5.5,gritCut:.04,wall:1.8,wallCut:.6,chargeCut:.5,waveR:4.6,fieldR:5,fieldDur:3.6,leap:7.5,shield:40,speed:.96,
  dmg:{sweep:12,slam:18,charge:17,wave:15,back:.7,backMax:34,ult:36,field:3.5}};
UPS.charge=['ram charge','charge behind the shield; the first hero you hit is thrown back and stunned',1,1,3,1];
UPS.bulwark=['bulwark','hold the shield for 1.8s, block most damage, then send it back as a shockwave',1,1,3,1];
ACI.charge='<path d="M3 12C3 7 6.5 4 10 5.2 7.6 6.2 7 8.6 8.6 10.4H14V6.6L21.4 12 14 17.4V13.6H8.6C7 15.4 7.6 17.8 10 18.8 6.5 20 3 17 3 12Z"/>';
ACI.bulwark='<path d="M12 2.6 19.4 5.4V11.6C19.4 16.6 16.4 19.8 12 21.6 7.6 19.8 4.6 16.6 4.6 11.6V5.4Z"/><path d="M12 6.4V17.4M8 9.4H16"/>';
const BRAM_ULT_I='<path d="M12 2.4 15.6 8.6 18 6.8 22 17.6H2L6 6.8 8.4 8.6Z"/><path d="M3 20.8H21M12 6V13.4L9.8 11M12 13.4 14.2 11"/>';
ACD.charge=()=>BM_CFG.chargeCD;ACD.bulwark=()=>BM_CFG.wallCD;CLS_ONLY.charge=CLS_ONLY.bulwark='bram';
const BM={act:null,dash:null,cine:null,camOut:null,swings:0,grit:0,gritT:0,stored:0,fields:[],rig:null};
const bmActive=()=>!G.title&&G.cls==='bram'&&!TEAM.enabled&&!G.demo;
const bmWalled=a=>!!a&&a.k==='bulwark'&&a.t<(a.w||BM_CFG.wall);

/* ---- what his moves look like, for you and for the rivals ---- */
function bmSweepFx(x,z,face,n){slashFx(false,n?-.12:.12,1.28,n?1:-1,{ang:face,x,z,y:1.0,mat:k2().sap,hex:0x6fa0ff,el:'gem',life:.34,rev:.09})}
function bmRocks(x,z,r,n,h,o={}){ // stones pushed up out of the ground, one after the other
  const A=k2();for(let i=0;i<n;i++){const a=(o.a0||0)+i/n*(o.span||Math.PI*2)+rnd(-.1,.1),R=r*rnd(.9,1.06),g=new THREE.Group(),k=h*rnd(.75,1.2),lean=o.lean??.35;
    g.position.set(x+Math.sin(a)*R,0,z+Math.cos(a)*R);g.rotation.set(lean*Math.cos(a),0,-lean*Math.sin(a));
    kPart(g,A.spire,i%3?A.sap:A.slate,[0,0,0],[0,rnd(0,6),0],[k*.42,k,k*.42],.07);if(o.big)kPart(g,A.spire,A.slate,[k*.2,0,.1],[0,rnd(0,6),-.35],[k*.26,k*.58,k*.26],.06);
    const life=o.life||.7;kfx(g,life,(t,dt,q)=>{const up=easeOut(clamp(t/.12)),dn=clamp((life-t)/.22);q.scale.set(up,Math.max(.001,up*(1+.25*Math.sin(Math.PI*clamp(t/.2)))*dn),up);q.position.y=-.4*(1-dn)},{t:-(o.delay||0)-i*(o.step||0)})}}
function bmSlamFx(x,z,big){
  ringFx(x,z,0x8fb6ff,.4,big?4.2:3.1,.42,.95);ringFx(x,z,big?0xffd76e:0xffffff,.3,big?3.2:2.1,.32,.9);bmRocks(x,z,big?2.1:1.4,big?9:6,big?1.25:.8,{life:.6});
  for(let i=0;i<(big?12:7);i++){const a=rnd(0,6.28),s=rnd(3,big?8:6);iceShard(x,rnd(.2,.7),z,['#9fc0ff','#1838b0'],rnd(.8,big?1.7:1.3),Math.sin(a)*s,rnd(3,7),Math.cos(a)*s,rnd(.4,.7))}}
function bmDome(u,life){ // facets of light around him while he holds
  const A=k2(),g=new THREE.Group(),f=kPart(g,A.dome,A.mk(0x4f86ff,.16),[0,1.2,0],[0,0,0],[1.75,1.75,1.75]),w=kPart(g,A.dome,Object.assign(A.mk(0xa9c8ff,.6),{wireframe:true}),[0,1.2,0],[0,0,0],[1.78,1.78,1.78]),r=kFloor(g,A.hex,A.mk(0x8fb6ff,.8),.06,2);
  return kfx(g,life,t=>{g.position.set(u.x,0,u.z);const k=easeOut(clamp(t/.14))*(1-clamp((t-life+.12)/.12)),p=1+.03*Math.sin(t*16),h=u.domeHit>G.time?1:0;g.scale.setScalar(Math.max(.001,k)*p);w.rotation.y=t*.9;f.rotation.y=-t*.6;r.rotation.z=t*1.4;f.material.opacity=.16+.3*h;w.material.opacity=.55+.4*h;g.visible=u.isMe||!u.g||u.g.visible})}
function bmWaveFx(x,z,pow){ // pow 0..1: how much he had blocked
  ringFx(x,z,0x8fb6ff,.6,BM_CFG.waveR,.42,.95);ringFx(x,z,0xffd76e,.4,BM_CFG.waveR*.8,.34,.6+.4*pow);bmRocks(x,z,2.2,8,.7+.7*pow,{life:.5,lean:.6});if(pow>.4)bmRocks(x,z,3.7,12,.6+.7*pow,{life:.5,lean:.7,delay:.07})}
function bmMountain(u,cx,cz){ // the mountain over his maul, falling with him
  const A=k2(),g=new THREE.Group();kPart(g,A.spire,A.sap,[0,0,0],[Math.PI,0,0],[2.5,3.1,2.5],.12);kPart(g,A.spire,A.sap,[0,-.35,0],[0,.4,0],[2.5,1.6,2.5],.12);
  for(let i=0;i<5;i++){const a=i*1.257;kPart(g,A.spire,i%2?A.slate:A.sap,[Math.sin(a)*1.35,-.2,Math.cos(a)*1.35],[Math.cos(a)*.4,0,-Math.sin(a)*.4],[1,1.5+(i%3)*.4,1],.09)}
  const U=BM_ULT,t0=U.crouch+.05,fall=U.slam-t0;
  kfx(g,fall+.02,t=>{const k=clamp(t/(U.apex-t0)),d=clamp((t+t0-U.apex)/(U.slam-U.apex));g.position.set(u.x,h2Mix(9.6,1.4,d*d),u.z);g.scale.setScalar(Math.max(.001,easeOut(k)));g.rotation.y=t*2.2},{t:-t0});void cx;void cz}
function bmFallFx(x,z){
  const R=BM_CFG.fieldR,A=k2();ringFx(x,z,0xffffff,.6,R*1.15,.4,1);ringFx(x,z,0x7fa8ff,.4,R*1.5,.62,.95);ringFx(x,z,0xffd76e,.3,R*.8,.5,.95);
  bmRocks(x,z,1.7,7,1.5,{life:1.0,lean:.5});bmRocks(x,z,3.2,11,1.3,{life:.8,lean:.55,delay:.07});
  const g=new THREE.Group();g.position.set(x,0,z);const b=kPart(g,A.beam,A.mk(0x5f8cff,.3),[0,5,0],[0,0,0],[2.2,10,2.2]);kfx(g,.45,t=>{const k=t/.45;b.scale.x=b.scale.z=2.2*(1+.7*k);b.material.opacity=.3*(1-k)});
  for(let i=0;i<22;i++){const a=rnd(0,6.28),s=rnd(4,11);iceShard(x,rnd(.3,1.4),z,i%3?['#9fc0ff','#1838b0']:['#ffd76e','#96590c'],rnd(1,2.1),Math.sin(a)*s,rnd(4,10),Math.cos(a)*s,rnd(.6,1))}}
function bmFieldFx(x,z){ // the ring of crystal that stays
  const A=k2(),R=BM_CFG.fieldR,life=BM_CFG.fieldDur,g=new THREE.Group();g.position.set(x,0,z);const d=kFloor(g,A.disc,A.mkFlat(0x2f5fe0,.2),.05,R),h=kFloor(g,A.ring,A.mk(0x9fc0ff,.85),.07,R),c=kFloor(g,A.hex,A.mk(0xffd76e,.55),.08,R*.55);
  kfx(g,life,t=>{const k=clamp(t/.2),o=clamp((life-t)/.4);d.material.opacity=.2*k*o;h.material.opacity=(.6+.25*Math.sin(t*6))*k*o;c.material.opacity=.5*k*o;c.rotation.z=t*.5});
  bmRocks(x,z,R*.97,14,1.55,{life,lean:.22,big:true,step:.012,delay:.04})}

/* ---- you ---- */
function bmGrit(n=1){const was=BM.grit;BM.grit=Math.min(BM_CFG.gritMax,BM.grit+n);BM.gritT=BM_CFG.gritDur;if(BM.grit===BM_CFG.gritMax&&was<BM_CFG.gritMax){popNum(P.x,2.9,P.z,'aftershock ready','say','#ffd76e');ringFx(P.x,P.z,0xffd76e,.3,1.9,.32,.85);sfx('bmGrit')}}
function bmTake(dmg){
  const a=BM.act,w=bmWalled(a);let cut=1-BM.grit*BM_CFG.gritCut;
  if(w){const c=a.w?.35:BM_CFG.wallCut;BM.stored+=dmg*c;cut*=1-c;BR.me&&(BR.me.domeHit=G.time+.12);if(BM.dome)BM.dome.u.domeHit=G.time+.12;sfx('bmBlock');streakFx(P.x+Math.sin(P.face)*.9,1.2,P.z+Math.cos(P.face)*.9,rnd(-1,1),2.2,{life:.2})}
  else if(BM.dash)cut*=1-BM_CFG.chargeCut;
  bmGrit(1);return dmg*cut}
const bmHit=(e,n,kb,o={})=>{hitEnemy(e,n,{x:o.x??P.x,z:o.z??P.z,kb,el:'gem',kind:'skill',...o});if(o.stun&&rkLive(e)&&!(G.mode==='royale'&&brInvul(e)))e.stun=Math.max(e.stun||0,o.stun)};
function bmBasic(e){if(!e||BM.act||BM.dash||BM.cine)return false;const n=BM.swings%3;BM.act={k:'maul',n,t:0,len:BM_CFG.len[n],at:BM_CFG.at[n],hit:false,f:e};P.face=Math.atan2(e.x-P.x,e.z-P.z);sfx('bmSwing');return true}
function bmMaul(a){
  const s=Math.sin(P.face),c=Math.cos(P.face);BM.swings++;
  if(a.f&&a.f.isRock){if(rocks.includes(a.f))hitRock(a.f,a.n===2?40:24);bmSweepFx(P.x,P.z,P.face,a.n);return}
  if(a.n<2){bmSweepFx(P.x,P.z,P.face,a.n);let n=0;for(const e of kNear(P,BM_CFG.range)){const d=Math.hypot(e.x-P.x,e.z-P.z);if(d>1&&angDiff(P.face,Math.atan2(e.x-P.x,e.z-P.z))>1.2)continue;bmHit(e,BM_CFG.dmg.sweep,3,{basic:true});n++}if(n){sfx('bmHit');shake=Math.max(shake,.12)}return}
  const x=P.x+s*1.7,z=P.z+c*1.7,big=BM.grit>=BM_CFG.gritMax;if(big){BM.grit=0;BM.gritT=0}
  bmSlamFx(x,z,big);shake=Math.max(shake,big?.5:.28);sfx(big?'bmAfter':'bmSlam');
  for(const e of kNear({x,z},big?3.3:2.5))bmHit(e,BM_CFG.dmg.slam*(big?1.55:1),big?7:4,{basic:true,x:P.x,z:P.z,stun:big?.55:0});
  if(big){popNum(x,2.9,z,'aftershock!','say','#ffd76e');healPlayer(Math.round(P.max*.09));hs(.07)}}
function bramCast(k){
  if(!bmActive()||kitHeld()||BM.dash||BM.cine)return;if(BM.act&&BM.act.k!=='maul')return;
  if(k==='charge'){if(P.acd.charge>0)return;const t=kTarget(9.5),face=t?Math.atan2(t.x-P.x,t.z-P.z):P.face,d=t?Math.min(8.6,Math.hypot(t.x-P.x,t.z-P.z)+1.6):6.8,b=kitWallEnd(P.x,P.z,face,d);
    P.face=face;kitCD(k,ACD.charge()*CDM());P.atkT=-1;BM.act={k:'charge',t:0,len:.54};BM.dash={a:{x:P.x,z:P.z},b,t:0,dur:Math.max(.16,.05*Math.hypot(b.x-P.x,b.z-P.z)),hit:new Set(),dust:0,face};sfx('bmCharge');ringFx(P.x,P.z,0x8fb6ff,.4,2,.3,.8);return}
  if(k==='bulwark'){if(P.acd.bulwark>0)return;kitCD(k,ACD.bulwark()*CDM());P.atkT=-1;BM.stored=0;const w=skv(P,'bram')?2.8:0;BM.act={k:'bulwark',t:0,len:w?w+.2:BM_CFG.wall+.4,hit:false,w};const u={isMe:true,get x(){return P.x},get z(){return P.z},domeHit:0};BM.dome=bmDome(u,w||BM_CFG.wall);BM.dome.u=u;sfx('bmGuard');shake=Math.max(shake,.16);return}
  if(k==='ult'){if(!(P.charge>=1))return;KRAW=true;P.charge=0;P.atkT=-1;BM.act=null;const t=kTarget(BM_CFG.leap+1),face=t?Math.atan2(t.x-P.x,t.z-P.z):P.face,d=t?Math.min(BM_CFG.leap,Math.max(0,Math.hypot(t.x-P.x,t.z-P.z)-1.3)):2.5,b=kitWallEnd(P.x,P.z,face,d);P.face=face;
    if(G.mode!=='royale')P.inv=Math.max(P.inv,BM_ULT.slam+.4);P.lockT=Math.max(P.lockT||0,BM_ULT.slam+.55);
    const A=k2(),pre=new THREE.Group();pre.position.set(b.x,0,b.z);const r=kFloor(pre,A.ring,A.mk(0x9fc0ff,.9),.08,1),x=kFloor(pre,A.hex,A.mk(0xffd76e,.8),.09,1);kfx(pre,BM_ULT.slam,q=>{const u=clamp(q/BM_ULT.slam);r.scale.setScalar(BM_CFG.fieldR*(1.5-.5*easeOut(u)));x.scale.setScalar(BM_CFG.fieldR*.9*easeOut(u));x.rotation.z=q*3});
    kitCineOn(BM,{a:{x:P.x,z:P.z},b,face,hit:false,dust:0},'10,24,74');bmMountain({get x(){return P.x},get z(){return P.z}});sfx('bmUltCharge');KRAW=false}}
function bmFall(c){
  c.hit=true;const D=BM_CFG.dmg,R=BM_CFG.fieldR;bmFallFx(P.x,P.z);bmFieldFx(P.x,P.z);kitFlash('#dfeaff',.28,300);shake=Math.max(shake,.95);hs(.12);if(!MP.on)G.slowmo=Math.max(G.slowmo||0,.24);sfx('bmUltSlam');
  for(const e of kNear(P,R))bmHit(e,D.ult,5,{ult:true,stun:1.1});BM.fields.push({x:P.x,z:P.z,t:0,tick:.7});
  P.guard=Math.max(P.guard||0,BM_CFG.shield);renderHp();BM.grit=BM_CFG.gritMax;BM.gritT=BM_CFG.gritDur;popNum(P.x,3.4,P.z,'mountainfall!','say','#ffd76e')}
function bmRigTick(t){ // five stones around his belt: how much grit he has
  if(!BM.rig){const g=BM.rig=new THREE.Group(),A=k2();for(let i=0;i<5;i++)kPart(g,A.shard,A.gold,[0,0,0],[0,0,0],[.12,.2,.12],.05);hero.g.add(g)}
  BM.rig.visible=BM.grit>0&&P.alive;if(BM.rig.visible)BM.rig.children.forEach((m,i)=>{m.visible=i<BM.grit;const a=t*1.7+i*1.257,r=1.32;m.position.set(Math.sin(a)*r,.95+.08*Math.sin(t*4+i),Math.cos(a)*r);m.rotation.y=t*3})}
function bramTick(dt,raw,t){
  if(BM.grit>0&&(BM.gritT-=dt)<=0)BM.grit=0;bmRigTick(t);
  const d=BM.dash;if(d){d.t+=dt;const u=clamp(d.t/d.dur);P.x=d.a.x+(d.b.x-d.a.x)*u;P.z=d.a.z+(d.b.z-d.a.z)*u;P.face=d.face;if(G.mode==='royale')royaleCollide(P,.55);
    if((d.dust-=raw)<=0){d.dust=.045;bmRocks(P.x,P.z,.85,2,.55,{life:.32,a0:d.face+Math.PI/2,lean:.7});trail(P.x,.9,P.z,'gold',.3,1.5)}
    for(const e of kNear({x:P.x+Math.sin(d.face)*.5,z:P.z+Math.cos(d.face)*.5},1.25)){if(d.hit.has(e))continue;d.hit.add(e);bmHit(e,BM_CFG.dmg.charge,15,{x:P.x-Math.sin(d.face)*2,z:P.z-Math.cos(d.face)*2,stun:.7});ringFx(e.x,e.z,0xffd76e,.3,2.4,.34,.95);streakFx(e.x,1.2,e.z,.5,4,{life:.28});shake=Math.max(shake,.42);hs(.08);sfx('bmBash');bmGrit(1);if(e.isBot)d.stop=true}
    if(u>=1||d.stop)BM.dash=null}
  const a=BM.act;if(a){if(P.roll>0||!P.alive){if(BM.dome&&a.k==='bulwark')BM.dome.life=BM.dome.t+.12;BM.act=null}else{a.t+=dt;
    if(a.k==='maul'&&!a.hit){if(a.f&&(a.f.isRock?a.f.state!=='dead':rkLive(a.f))&&a.t<a.at)P.face=angLerp(P.face,Math.atan2(a.f.x-P.x,a.f.z-P.z),1-Math.exp(-12*dt));if(a.t>=a.at){a.hit=true;bmMaul(a)}}
    if(a.w&&!a.hit&&a.t>=a.w){a.hit=true;BM.stored=0;bmGrit(BM_CFG.gritMax);BM.swings=2;P.cd=Math.min(P.cd,.05)}
    if(a.k==='bulwark'&&!a.hit&&a.t>=(a.w||BM_CFG.wall)){a.hit=true;const D=BM_CFG.dmg,back=Math.min(D.backMax,BM.stored*D.back),pow=back/D.backMax;bmWaveFx(P.x,P.z,pow);shake=Math.max(shake,.3+.4*pow);sfx('bmWave');for(const e of kNear(P,BM_CFG.waveR))bmHit(e,D.wave+back,7+5*pow,{stun:pow>.6?.5:0});if(pow>.6)popNum(P.x,3,P.z,'payback!','say','#ffd76e');BM.stored=0}
    if(a.t>=a.len)BM.act=null}}
  for(const f of BM.fields){f.t+=dt;const on=f.t<BM_CFG.fieldDur;if(on)for(const e of kNear(f,BM_CFG.fieldR))e.kSlow=G.time+.25;if((f.tick-=dt)<=0&&on){f.tick=.7;for(const e of kNear(f,BM_CFG.fieldR))bmHit(e,BM_CFG.dmg.field,0,{x:f.x,z:f.z,ult:true})}}
  if(BM.fields.length)BM.fields=BM.fields.filter(f=>f.t<BM_CFG.fieldDur);
  const c=BM.cine;if(c){if(!P.alive){kitCineOff(BM);return}c.t+=raw;if(G.mode!=='royale')P.inv=Math.max(P.inv,.3);P.atkT=-1;P.face=c.face;const U=BM_ULT,u=ease(clamp((c.t-U.crouch)/(U.slam-U.crouch)));P.x=h2Mix(c.a.x,c.b.x,u);P.z=h2Mix(c.a.z,c.b.z,u);
    if(c.t<U.crouch&&(c.dust-=raw)<=0){c.dust=.07;const q=rnd(0,6.28),r=rnd(1.1,2.4);iceShard(P.x+Math.sin(q)*r,.1,P.z+Math.cos(q)*r,['#9fc0ff','#1838b0'],rnd(.7,1.4),0,rnd(4,7),0,.6);shake=Math.max(shake,.1)}
    if(!c.up&&c.t>=U.crouch){c.up=true;bmSlamFx(P.x,P.z,false);sfx('bmUltLeap')}if(!c.hit&&c.t>=U.slam)bmFall(c);if(c.t>=U.total)kitCineOff(BM)}}
function bramPoseMe(dt,raw,t,moving){
  if(VIC.on||!P.alive||P.roll>0)return;const c=BM.cine,a=BM.act,p=hero.parts;p.shield.scale.setScalar(1);
  const s=c?{k:'ult',t:c.t}:a?{k:a.k,t:a.t,n:a.n,w:a.w}:{k:'idle',moving};s.clock=t;if(a||c){spineZero()}bramPose(hero,s);if(c)hero.g.rotation.y=c.face;kitBlend(c?'ult':a?a.k+(a.n??''):'idle'+moving,[p.maul,p.shield],raw)}
const spineZero=()=>{const p=hero.parts;p.spine.rotation.set(0,0,0);p.neck.rotation.set(0,0,0);p.hips.rotation.set(0,0,0)};
function bramShot(c){const U=BM_ULT,t=c.t,y=hero.parts.air.position.y;
  if(t<U.crouch){const k=clamp(t/U.crouch);return{x:P.x,z:P.z,a:c.sa??=kSide(c.face),d:9.6-2*k,h:1.1,y:1.5,fov:28,k:14}}
  if(t<U.slam)return{x:P.x,z:P.z,a:c.sb??=kSide(c.face,c.b.x,c.b.z,15),d:15,h:.9+y*.12,y:2.2+y*.95,fov:38,k:15}; /* from below: him against the sky, the mountain over him */
  const k=clamp((t-U.slam)/(U.total-U.slam));return{x:P.x,z:P.z,a:.12*(1-k),d:15+2.5*k,h:9.5+2.6*k,y:.9,fov:34,k:17}}
KIT.bram={S:BM,active:bmActive,cast:bramCast,tick:bramTick,pose:bramPoseMe,cam:(LK,dt)=>kitCam(BM,LK,dt,bramShot),basic:bmBasic,cd:()=>BM_CFG.autoCD,range:()=>BM_CFG.range,take:bmTake,
  slow:()=>BM.cine&&BM.cine.t<BM_ULT.slam&&!rkMotion.matches?.3:1,speed:()=>BM_CFG.speed*(bmWalled(BM.act)&&!BM.act.w?.62:1),el:'gem',slots:['charge','bulwark'],
  ult:{i:BRAM_ULT_I,name:'Mountainfall',title:'mountainfall: leap and bring the mountain down. stuns, slows and shields you'},
  reset(){if(BM.cine)kitCineOff(BM);if(BM.rig){BM.rig.visible=false}if(hero.parts.shield)hero.parts.shield.scale.setScalar(1);Object.assign(BM,{act:null,dash:null,camOut:null,grit:0,gritT:0,stored:0,swings:0,fields:[],dome:null})}};
