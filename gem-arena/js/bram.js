'use strict';
/* ================= Bram: Mountain Ram (tank) =================
   Basic   : Maul: two wide sweeps, then an overhead slam that shakes everyone around it.
   Passive : Grit: every hit he takes hardens him (5 stacks, 4% less damage each). At 5, the next slam is an Aftershock: harder, stuns, heals.
   E       : Ram Charge: behind the shield, straight through. The first hero he meets is thrown back and stunned.
   R       : Bulwark: 1.8 s behind the tower shield, 60% less damage; everything he blocked goes back out in one shockwave.
   F (Ult) : Earthshatter: slams his maul forward to split the earth in three cascading waves of sapphire peaks, stunning foes ahead and shielding himself and nearby allies. */
const BM_CFG={chargeCD:8.5,wallCD:10,autoCD:.86,range:3.05,len:[.6,.6,.76],at:[.27,.27,.37],
  gritMax:5,gritDur:5.5,gritCut:.04,wall:1.8,wallCut:.6,chargeCut:.5,waveR:4.6,coneR:11.5,coneA:.56,fieldR:3.1,fieldDur:4.0,shield:44,allyShield:30,speed:.96,
  dmg:{sweep:12,slam:18,charge:17,wave:15,back:.7,backMax:34,ult:36,field:3.5}};
UPS.charge=['ram charge','charge behind the shield; the first hero you hit is thrown back and stunned',1,1,3,1];
UPS.bulwark=['bulwark','hold the shield for 1.8s, block most damage, then send it back as a shockwave',1,1,3,1];
ACI.charge='<path d="M3 12C3 7 6.5 4 10 5.2 7.6 6.2 7 8.6 8.6 10.4H14V6.6L21.4 12 14 17.4V13.6H8.6C7 15.4 7.6 17.8 10 18.8 6.5 20 3 17 3 12Z"/>';
ACI.bulwark='<path d="M12 2.6 19.4 5.4V11.6C19.4 16.6 16.4 19.8 12 21.6 7.6 19.8 4.6 16.6 4.6 11.6V5.4Z"/><path d="M12 6.4V17.4M8 9.4H16"/>';
const BRAM_ULT_I='<path d="M12 21 3 8l5.2 2.4L12 3l3.8 7.4L21 8Z"/><path d="M12 21V9.5M8.2 14.8 6.2 10M15.8 14.8 17.8 10"/>';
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
/* Earthshatter: windup tectonic wedge lines, then three cascading waves of sapphire mountain peaks */
function bmShatterPre(x,z,face){
  const A=k2(),R=BM_CFG.coneR,a=BM_CFG.coneA,g=new THREE.Group();g.position.set(x,.08,z);g.rotation.y=face;
  const rays=[-a,0,a].map((w,i)=>kPart(g,h2Geo().box,A.mk(i===1?0xffd76e:0x9fc0ff,.88),[Math.sin(w)*R*.5,0,Math.cos(w)*R*.5],[0,w,0],[i===1?.16:.11,.02,R]));
  const arcs=[3.5,7,10.5].map(d=>kPart(g,h2Geo().box,A.mk(0x7fa8ff,.55),[0,0,d],[0,0,0],[2*d*Math.sin(a),.02,.12]));
  kfx(g,BM_ULT.slam+.08,t=>{const q=clamp(t/BM_ULT.slam);rays.forEach(m=>{m.scale.z=R*easeOut(q);m.material.opacity=.35+.55*q});arcs.forEach((m,i)=>{const s=clamp((q-i*.18)/.45);m.scale.x=2*[3.5,7,10.5][i]*Math.sin(a)*easeOut(s)+.001;m.material.opacity=.55*s})})}
function bmShatterWaveFx(ox,oz,face,wIdx){
  const A=k2(),d=[3.1,6.4,9.7][wIdx],a=BM_CFG.coneA,n=5+wIdx*2,h=[1.75,2.25,2.85][wIdx],life=BM_CFG.fieldDur-wIdx*.12;
  const s=Math.sin(face),c=Math.cos(face),cx=ox+s*d,cz=oz+c*d;
  ringFx(cx,cz,wIdx===2?0xffd76e:0x8fb6ff,.35,2.4+wIdx*.9,.38,.95);
  /* glowing gold fault crack down the center of the wedge */
  const fg=new THREE.Group();fg.position.set(cx,.06,cz);fg.rotation.y=face;
  const crack=kPart(fg,h2Geo().box,A.mkFlat(0xffd76e,.88),[0,.02,0],[0,0,0],[.34+wIdx*.08,.02,3.7]);
  const bed=kPart(fg,h2Geo().box,A.mkFlat(0x2f5fe0,.24),[0,0,0],[0,0,0],[2*d*Math.sin(a)*.92,.02,3.4]);
  kfx(fg,life,t=>{const k=clamp(t/.12),o=clamp((life-t)/.45);crack.material.opacity=.88*k*o;bed.material.opacity=.24*k*o});
  /* arc of angled sapphire crags bursting forward */
  for(let i=0;i<n;i++){
    const f=n>1?i/(n-1)*2-1:0,ang=face+f*a*.96,r=d+rnd(-.45,.45),px=ox+Math.sin(ang)*r,pz=oz+Math.cos(ang)*r;
    if(G.mode==='royale'&&!brClear(ox,oz,px,pz))continue;
    const g=new THREE.Group(),k=h*(1.1-.22*Math.abs(f))*rnd(.85,1.15);
    g.position.set(px,0,pz);g.rotation.set(.26*Math.cos(ang),0,-.26*Math.sin(ang));
    kPart(g,A.spire,i%3===1?A.slate:A.sap,[0,0,0],[0,rnd(0,6),0],[k*.42,k,k*.42],.08);
    if(i%2===0)kPart(g,A.spire,A.gold,[k*.18,0,.08],[0,rnd(0,6),-.32],[k*.18,k*.48,k*.18],.05);
    kfx(g,life,(t,dt,q)=>{const up=easeOut(clamp(t/.1)),dn=clamp((life-t)/.3);q.scale.set(up,Math.max(.001,up*(1+.2*Math.sin(Math.PI*clamp(t/.18)))*dn),up);q.position.y=-.45*(1-dn)},{t:-Math.abs(f)*.03})}
  for(let i=0;i<9+wIdx*3;i++){const ang=face+rnd(-a,a),rr=d+rnd(-1.2,1.2),sp=rnd(3,9);iceShard(ox+Math.sin(ang)*rr,rnd(.25,1.1),oz+Math.cos(ang)*rr,i%3?['#9fc0ff','#1838b0']:['#ffd76e','#96590c'],rnd(.9,1.8),Math.sin(ang)*sp,rnd(4,9),Math.cos(ang)*sp,rnd(.45,.85))}}
function bmInCone(ox,oz,face,e,d0,d1){
  const dx=e.x-ox,dz=e.z-oz,d=Math.hypot(dx,dz);
  if(d<d0||d>d1+(e.T?.r||.5))return false;
  if(d>1.1&&angDiff(face,Math.atan2(dx,dz))>BM_CFG.coneA+.08)return false;
  if(G.mode==='royale'&&!brClear(ox,oz,e.x,e.z))return false;
  return true}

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
  if(varBase(k)==='bulwark'){if(P.acd[k]>0)return;kitCD(k,ACD.bulwark()*CDM());P.atkT=-1;BM.stored=0;const vr=isVarKey(k)||(!P.slots.includes('bulwark+')&&skv(P,'bram')),w=vr?2.8:0;BM.act={k:'bulwark',t:0,len:w?w+.2:BM_CFG.wall+.4,hit:false,w};const u={isMe:true,get x(){return P.x},get z(){return P.z},domeHit:0};BM.dome=bmDome(u,w||BM_CFG.wall);BM.dome.u=u;sfx('bmGuard');shake=Math.max(shake,.16);return}
  if(k==='ult'){if(!(P.charge>=1))return;KRAW=true;P.charge=0;P.atkT=-1;BM.act=null;const t=kTarget(BM_CFG.coneR+1),face=t?Math.atan2(t.x-P.x,t.z-P.z):P.face;P.face=face;
    if(G.mode!=='royale')P.inv=Math.max(P.inv,BM_ULT.slam+.35);P.lockT=Math.max(P.lockT||0,BM_ULT.slam+.45);
    bmShatterPre(P.x,P.z,face);
    kitCineOn(BM,{ox:P.x,oz:P.z,face,wave:0,hit:new Set(),dust:0},'10,24,74');sfx('bmUltCharge');KRAW=false}}
function bmShatterWave(c,wIdx){
  const D=BM_CFG.dmg,bands=[[0,4.6],[4.0,8.2],[7.6,BM_CFG.coneR]],[d0,d1]=bands[wIdx],dist=[3.1,6.4,9.7][wIdx],s=Math.sin(c.face),co=Math.cos(c.face);
  bmShatterWaveFx(c.ox,c.oz,c.face,wIdx);shake=Math.max(shake,wIdx===0?.85:.48);sfx(wIdx===0?'bmUltSlam':'bmSlam');
  if(wIdx===0){kitFlash('#dfeaff',.26,280);hs(.1);if(!MP.on)G.slowmo=Math.max(G.slowmo||0,.18);
    P.guard=Math.max(P.guard||0,BM_CFG.shield);renderHp();BM.grit=BM_CFG.gritMax;BM.gritT=BM_CFG.gritDur;popNum(P.x,3.4,P.z,'earthshatter!','say','#ffd76e');
    if(typeof lumiFriends==='function')for(const fr of lumiFriends(P,6.5))if(fr!==P&&!fr.net){fr.guard=Math.max(fr.guard||0,BM_CFG.allyShield);ringFx(fr.x,fr.z,0x8fb6ff,.3,2,.35,.9)}}
  for(const e of kNear({x:c.ox,z:c.oz},BM_CFG.coneR+1)){if(c.hit.has(e)||!bmInCone(c.ox,c.oz,c.face,e,d0,d1))continue;c.hit.add(e);bmHit(e,D.ult,4,{x:c.ox,z:c.oz,ult:true,stun:1.45})}
  BM.fields.push({x:c.ox+s*dist,z:c.oz+co*dist,r:2.3+wIdx*.75,t:0,tick:.7})}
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
  for(const f of BM.fields){f.t+=dt;const on=f.t<BM_CFG.fieldDur,R=f.r||BM_CFG.fieldR;if(on)for(const e of kNear(f,R))e.kSlow=G.time+.25;if((f.tick-=dt)<=0&&on){f.tick=.7;for(const e of kNear(f,R))bmHit(e,BM_CFG.dmg.field,0,{x:f.x,z:f.z,ult:true})}}
  if(BM.fields.length)BM.fields=BM.fields.filter(f=>f.t<BM_CFG.fieldDur);
  const c=BM.cine;if(c){if(!P.alive){kitCineOff(BM);return}c.t+=raw;if(G.mode!=='royale')P.inv=Math.max(P.inv,.25);P.atkT=-1;P.face=c.face;
    if(c.t<BM_ULT.raise&&(c.dust-=raw)<=0){c.dust=.06;const q=rnd(0,6.28),r=rnd(1,2.2);iceShard(P.x+Math.sin(q)*r,.1,P.z+Math.cos(q)*r,['#9fc0ff','#1838b0'],rnd(.7,1.3),0,rnd(4,7),0,.55);shake=Math.max(shake,.09)}
    const at=[BM_ULT.slam,BM_ULT.slam+.13,BM_ULT.slam+.26];
    while(c.wave<3&&c.t>=at[c.wave])bmShatterWave(c,c.wave++);
    if(c.t>=BM_ULT.total)kitCineOff(BM)}}
function bramPoseMe(dt,raw,t,moving){
  if(VIC.on||!P.alive||P.roll>0)return;const c=BM.cine,a=BM.act,p=hero.parts;p.shield.scale.setScalar(1);
  const s=c?{k:'ult',t:c.t}:a?{k:a.k,t:a.t,n:a.n,w:a.w}:{k:'idle',moving};s.clock=t;if(a||c){spineZero()}bramPose(hero,s);if(c)hero.g.rotation.y=c.face;kitBlend(c?'ult':a?a.k+(a.n??''):'idle'+moving,[p.maul,p.shield],raw)}
const spineZero=()=>{const p=hero.parts;p.spine.rotation.set(0,0,0);p.neck.rotation.set(0,0,0);p.hips.rotation.set(0,0,0)};
function bramShot(c){const U=BM_ULT,t=c.t,s=Math.sin(c.face),co=Math.cos(c.face);
  if(t<U.slam){const k=clamp(t/U.slam);return{x:P.x+s*1.2,z:P.z+co*1.2,a:c.sa??=kSide(c.face),d:9.8-1.6*k,h:1.4+.6*k,y:1.6,fov:30,k:14}}
  const k=clamp((t-U.slam)/(U.total-U.slam));return{x:P.x+s*4.6,z:P.z+co*4.6,a:(c.sb??=kSide(c.face,P.x+s*5,P.z+co*5,14))*(1-.3*k),d:15+2.4*k,h:7.2+3*k,y:.9,fov:36,k:16}}
KIT.bram={S:BM,active:bmActive,cast:bramCast,tick:bramTick,pose:bramPoseMe,cam:(LK,dt)=>kitCam(BM,LK,dt,bramShot),basic:bmBasic,cd:()=>BM_CFG.autoCD,range:()=>BM_CFG.range,take:bmTake,
  slow:()=>BM.cine&&BM.cine.t<BM_ULT.slam&&!rkMotion.matches?.35:1,speed:()=>BM_CFG.speed*(bmWalled(BM.act)&&!BM.act.w?.62:1),el:'gem',slots:['charge','bulwark'],
  ult:{i:BRAM_ULT_I,name:'Earthshatter',title:'earthshatter: split the earth in a wide wedge of sapphire peaks that stuns foes ahead and shields you and nearby allies'},
  reset(){if(BM.cine)kitCineOff(BM);if(BM.rig){BM.rig.visible=false}if(hero.parts.shield)hero.parts.shield.scale.setScalar(1);Object.assign(BM,{act:null,dash:null,camOut:null,grit:0,gritT:0,stored:0,swings:0,fields:[],dome:null})}};
