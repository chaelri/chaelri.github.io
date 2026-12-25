'use strict';
/* ================= Sable: Eclipse Blade (assassin) =================
   Basic   : Fang: two moon daggers, quick and short.
   Passive : Backstab: 40% more from behind.
   E       : Shadowstep: blinks behind the target and cuts, and they stand dazed for a moment. Harder on someone who is already low; a knockout gives it straight back.
   R       : Veil: 3.9 s nobody sees her, and she runs. The first hit out of it is an Ambush.
   F (Ult) : Eclipse: she vanishes, a black moon opens on the ground, seven cuts cross it, then she lands and the moon splits. Walk out of it to live. */
const SB_CFG={stepCD:7.5,veilCD:11,autoCD:.4,range:2.45,reach:8.5,behind:.4,ambush:2.1,low:.35,lowMul:1.5,daze:.7,flee:.3,veil:3.9,veilSpd:1.25,moonR:5.2,moonReach:7.5,speed:1.05,
  dmg:{fang:11,step:25,cut:5,burst:32}};
UPS.shadowstep=['shadowstep','blink behind your target, cut and daze; a knockout brings it straight back',1,1,3,1];
UPS.veil=['veil','unseen for 3.9s and faster; your first hit out of it is an ambush',1,1,3,1];
ACI.shadowstep='<path d="M20.6 3.4 19.4 9.4 12.2 16.6 9.4 13.8 16.6 6.6Z"/><path d="M8.2 12.6 13.4 17.8M10 16 6.4 19.6"/><path d="M3 5.4H10M3 9.4H7.6M3 13.4H5.4"/>';
ACI.veil='<path d="M12 3C7.4 3 5 6.8 5 11.4V20.6L8.4 18.4 12 21 15.6 18.4 19 20.6V11.4C19 6.8 16.6 3 12 3Z"/><path d="M8.4 10.6 11 12M15.6 10.6 13 12"/>';
const SABLE_ULT_I='<path d="M12 3A9 9 0 1 0 12 21 9 9 0 0 0 12 3ZM14.8 5.6A7.4 7.4 0 0 0 14.8 18.4"/><path d="M3 20.4 20.6 3.2"/>';
ACD.shadowstep=()=>SB_CFG.stepCD;ACD.veil=()=>SB_CFG.veilCD;CLS_ONLY.shadowstep=CLS_ONLY.veil='sable';
const SB={act:null,dash:null,cine:null,camOut:null,swings:0,veil:0,ghosted:false,stepOutline:false,wisp:0};
const sbActive=()=>!G.title&&G.cls==='sable'&&!TEAM.enabled&&!G.demo;
/* standing behind them: they look away from where you are */
const sbBehind=(e,x,z)=>!!(e.isBot||e.T)&&angDiff(e.face||0,Math.atan2(x-e.x,z-e.z))>1.95;

/* ---- what her moves look like, for you and for the rivals ---- */
const SB_RED=0xff3b5f,SB_PALE=0xe9e2ff;
function sbFangFx(x,z,face,n,amb){slashFx(false,n?-.5:.5,amb?1.3:.98,n?1:-1,{ang:face,x,z,y:1.05,mat:amb?k2().red:k2().silver,hex:amb?SB_RED:0xcabfff,el:'gem',life:.24,rev:.06});if(amb){kStreak(x+Math.sin(face)*1.2,z+Math.cos(face)*1.2,face,3.4,.6,.28,1.1,SB_RED);ringFx(x+Math.sin(face)*1.3,z+Math.cos(face)*1.3,SB_RED,.3,2.2,.28,.9)}}
function sbPuff(x,z,n=9,s=1){ // she comes apart into black glass
  for(let i=0;i<n;i++){const a=rnd(0,6.28),v=rnd(1,4)*s;iceShard(x+Math.sin(a)*.3,rnd(.4,1.9),z+Math.cos(a)*.3,i%4?['#5b4d80','#0c0715']:['#ff5d78','#8d0f2c'],rnd(.6,1.3)*s,Math.sin(a)*v,rnd(1,5),Math.cos(a)*v,rnd(.3,.6))}
  const A=k2(),g=new THREE.Group(),d=kPart(g,A.dome,A.mkFlat(0x120b20,.75),[0,1.1,0]);g.position.set(x,0,z);kfx(g,.26,t=>{const k=t/.26;d.scale.set(1.1*(1-k*.7)*s,1.5*(1+k*.5)*s,1.1*(1-k*.7)*s);d.material.opacity=.75*(1-k)})}
function sbLine(a,b){const ang=Math.atan2(b.x-a.x,b.z-a.z),L=Math.hypot(b.x-a.x,b.z-a.z);if(L<.5)return;kStreak((a.x+b.x)/2,(a.z+b.z)/2,ang,L*1.1,.7,.3,1.05,0x8f6bff);kStreak((a.x+b.x)/2,(a.z+b.z)/2,ang,L,.2,.34,1.1,SB_RED)}
/* the black moon that rises behind her before she goes */
function sbMoonBehind(u,life,split){
  const A=k2(),g=new THREE.Group(),halves=[0,1].map(i=>{const h=new THREE.Group(),r=i?Math.PI:0;kPart(h,A.half,A.mk(SB_RED,.95),[0,0,-.02],[0,0,r],[2.72,2.72,1]);kPart(h,A.half,A.mkFlat(0x0b0614,1),[0,0,0],[0,0,r],[2.55,2.55,1]);const h2=new THREE.Group();h2.rotation.z=.55;h2.add(h);g.add(h2);return h}),halo=kPart(g,A.disc,A.mk(0x6a2bd0,.3),[0,0,-.06],[0,0,0],[3.7,3.7,1]);
  g.traverse(o=>{if(o.isMesh)o.renderOrder=2});
  return kfx(g,life,t=>{const k=split?1:easeOut(clamp(t/.34)),out=clamp((life-t)/(split?.5:.08)),d=split?easeOut(clamp(t/.5)):0,cx=camera.position.x-u.x,cz=camera.position.z-u.z,L=Math.hypot(cx,cz)||1;
    g.position.set(u.x-cx/L*1.9,2.0+.25*k,u.z-cz/L*1.9);g.quaternion.copy(camera.quaternion);g.scale.setScalar(Math.max(.001,k));halves[0].position.set(0,d*1.15,0);halves[1].position.set(0,-d*1.15,0);
    g.traverse(o=>{if(o.isMesh)o.material.opacity=(o===halo?.3:o.material.blending===THREE.AdditiveBlending?.95:1)*out})})}
/* the moon on the ground: this is the part you have to leave */
function sbMoonGround(x,z,life){
  const A=k2(),R=SB_CFG.moonR,g=new THREE.Group();g.position.set(x,0,z);const d=kFloor(g,A.disc,A.mkFlat(0x0b0616,.72),.05,R),r=kFloor(g,A.ring,A.mk(SB_RED,1),.08,R),h=kFloor(g,A.ring,A.mk(0x9a6bff,.8),.07,R*.86),c=kFloor(g,A.hex,A.mk(SB_PALE,.5),.09,R*.5);
  return kfx(g,life,t=>{const k=easeOut(clamp(t/.22)),o=clamp((life-t)/.2);g.scale.set(k,1,k);d.material.opacity=.72*o;r.material.opacity=(.75+.25*Math.sin(t*22))*o;h.material.opacity=.7*o;c.material.opacity=.5*o;c.rotation.z=-t*2.6;h.rotation.z=t})}
const SB_FAN=[.2,1.95,-.85,1.15,2.75,-.2,1.55];
function sbCutFx(x,z,i){ // one pass across the moon: a red line, a white edge, and her shape at the far end
  let a=SB_FAN[i%SB_FAN.length]+i*.4,R=SB_CFG.moonR*.98,off=[.4,-1.5,1.7,-.7,1.2,-1.9,0][i%7];x+=Math.cos(a)*off;z-=Math.sin(a)*off;const s=Math.sin(a),c=Math.cos(a),y=.9+.22*(i%3),p=new THREE.Vector3(x-s*R,y,z-c*R),q=new THREE.Vector3(x+s*R,y+.25,z+c*R);
  stabLine(p,q,.09,.42);kStreak(x,z,a,R*2.1,.8,.34,y+.1,0xd01f45);kStreak(x,z,a,R*1.6,.2,.3,y+.12,0x9f8fd0);sbShade(q.x-s*.6,q.z-c*.6,a);
  for(let j=0;j<4;j++)iceShard(x+rnd(-1,1),y,z+rnd(-1,1),j%2?['#ff5d78','#8d0f2c']:['#5b4d80','#0c0715'],rnd(.6,1.2),s*rnd(4,9),rnd(1,5),c*rnd(4,9),rnd(.3,.5))}
function sbShade(x,z,a){const A=k2(),g=new THREE.Group();g.position.set(x,0,z);g.rotation.y=a;const m=A.mkFlat(0x150c26,.9),e=A.mk(0xff5a78,1);
  kPart(g,A.shard,m,[0,.75,0],[.35,0,0],[.42,.85,.36]);kPart(g,A.shard,m,[0,1.62,.24],[.2,0,0],[.44,.46,.42]);for(const s of[-1,1]){kPart(g,A.shard,m,[s*.62,1.1,-.1],[0,0,s*.9],[.12,.62,.12]);kPart(g,A.shard,e,[s*.16,1.66,.6],[0,0,s*.35],[.13,.045,.05])}
  kfx(g,.3,t=>{const k=t/.3;m.opacity=.9*(1-k);e.opacity=1-k;g.position.y=.1*k})}
function sbBurstFx(x,z){
  const A=k2(),R=SB_CFG.moonR;ringFx(x,z,0xffffff,.5,R*1.1,.32,1);ringFx(x,z,SB_RED,.4,R*1.35,.5,.95);ringFx(x,z,0x9a6bff,.3,R*.8,.44,.9);
  const g=new THREE.Group();g.position.set(x,0,z);const col=kPart(g,A.beam,A.mk(SB_RED,.55),[0,4,0],[0,0,0],[R*.5,8,R*.5]),hs=[0,Math.PI].map(r=>{const h=new THREE.Group();kFloor(h,A.half,A.mkFlat(0x0b0616,.85),.06,R).rotation.z=r;kFloor(h,A.half,A.mk(SB_RED,.4),.07,R*1.02).rotation.z=r;g.add(h);return h});g.rotation.y=.6;
  kfx(g,.7,t=>{const k=t/.7,d=easeOut(k)*1.7;hs[0].position.z=-d;hs[1].position.z=d;for(const h of hs)h.children.forEach((m,i)=>m.material.opacity=(i?.4:.85)*(1-k));col.scale.x=col.scale.z=R*.5*(1-k*.6);col.material.opacity=.55*(1-clamp(t/.35))});
  for(let i=0;i<20;i++){const a=rnd(0,6.28),s=rnd(5,12);iceShard(x+Math.sin(a),rnd(.3,1.6),z+Math.cos(a),i%3?['#5b4d80','#0c0715']:['#ff5d78','#8d0f2c'],rnd(.9,2),Math.sin(a)*s,rnd(3,9),Math.cos(a)*s,rnd(.5,.9))}}

/* see-through while the veil is up: every stone of the model wears one dark glass, the black outline goes */
let sbGlass=null,sbRedM=null;
function sbGhost(on){if(SB.ghosted===on)return;SB.ghosted=on;if(!sbGlass)sbGlass=new THREE.MeshBasicMaterial({color:0x8a6bd6,transparent:true,opacity:.34,depthWrite:false,toneMapped:false});
  hero.g.traverse(o=>{if(!o.isMesh||o.renderOrder>3)return;if(on){if(o.userData.sbM)return;o.userData.sbM=o.material;if(o.parent&&o.parent.userData.hull===o||o.userData.clothInk){o.userData.sbV=o.visible;o.visible=false}else o.material=sbGlass}
    else if(o.userData.sbM){o.material=o.userData.sbM;if('sbV'in o.userData){o.visible=o.userData.sbV;delete o.userData.sbV}delete o.userData.sbM}})}
function sbStepOutline(on){
  if(SB.stepOutline===on)return;SB.stepOutline=on;
  if(!sbRedM){sbRedM=silM(0xff1f48);sbRedM.toneMapped=false}
  setHeroOutline(hero,on?sbRedM:OL_BLACK);
  if(SB.ghosted&&on)hero.g.traverse(o=>{if(o.userData.hull&&o.userData.hull.userData.sbM)o.userData.hull.userData.sbM=sbRedM;else if(o.userData.clothInk&&o.userData.sbM)o.userData.sbM=hlInk(sbRedM)});
}
function sbStepMark(e,life=.48){
  if(!e)return;const A=k2(),r=(e.T?e.T.r:.55)+.45,g=new THREE.Group();
  const ring=kFloor(g,A.ring,A.mk(0xff1f48,1),.07,r),hex=kFloor(g,A.hex,A.mk(0xff5a78,.95),.08,r*.92);
  const blades=[0,1,2,3].map(i=>{const q=new THREE.Group();q.rotation.y=i*Math.PI/2+Math.PI/4;const m=kPart(q,A.shard,A.mk(0xff1f48,1),[0,1.05,r*.95],[.22,0,0],[.08,.9,.08]);g.add(q);return{q,m}});
  kfx(g,life,t=>{const q=clamp(t/life),lock=easeOut(clamp(t/.18)),snap=t>=.18?1+.22*Math.sin(clamp((t-.18)/.14)*Math.PI):1,out=clamp((life-t)/.12);
    g.position.set(e.x,0,e.z);ring.scale.setScalar(r*(1.35-.35*lock)*snap);ring.material.opacity=out;
    hex.scale.setScalar(r*.92*(1.25-.25*lock)*snap);hex.rotation.z=-t*5;hex.material.opacity=.95*out;
    blades.forEach((b,i)=>{const d=r*(1.45-.5*lock)+(t>=.18?easeOut(clamp((t-.18)/.22))*.35:0);b.m.position.z=d;b.m.scale.set(.08*snap,.9*(1+.25*snap),.08*snap);b.m.material.opacity=out;b.q.rotation.y=i*Math.PI/2+Math.PI/4+t*1.6})});
}

/* ---- you ---- */
const sbHit=(e,n,kb,o={})=>{const back=!o.noBack&&(o.back||sbBehind(e,P.x,P.z));hitEnemy(e,n*(back?1+SB_CFG.behind:1),{x:P.x,z:P.z,kb,el:'gem',kind:'skill',...o});if(back)kStreak(e.x,e.z,P.face+Math.PI/2,2,.4,.22,1.2,SB_RED);return back};
/* the first hit out of the veil: true once */
function sbOpen(){if(!(SB.veil>0))return false;SB.veil=0;sbGhost(false);sbPuff(P.x,P.z,6,.8);return true}
function sbBasic(e){if(!e||SB.act||SB.cine)return false;SB.act={k:'fang',n:SB.swings%2,t:0,len:.35,at:.1,f:e,hit:false};P.face=Math.atan2(e.x-P.x,e.z-P.z);sfx('sbFang');return true}
function sbFang(a){SB.swings++;const amb=sbOpen(),m=amb?SB_CFG.ambush:1;sbFangFx(P.x,P.z,P.face,a.n,amb);if(amb){sfx('sbAmbush');shake=Math.max(shake,.24)}
  if(a.f&&a.f.isRock){if(rocks.includes(a.f))hitRock(a.f,20);return}
  let n=0;for(const e of kNear(P,SB_CFG.range)){const d=Math.hypot(e.x-P.x,e.z-P.z);if(d>1&&angDiff(P.face,Math.atan2(e.x-P.x,e.z-P.z))>1)continue;sbHit(e,SB_CFG.dmg.fang*(e===a.f||!amb?m:1),amb?3:1,{basic:true});n++}if(n&&!amb)sfx('sbHit')}
function sbSpot(t,from=P){ // behind them if there is room, else beside them, else in front
  const f=t.face||0;for(const q of[Math.PI,Math.PI*.72,-Math.PI*.72,Math.PI/2,-Math.PI/2,0]){const r=1.25+(t.T?Math.max(0,t.T.r-.6):0),x=clamp(t.x+Math.sin(f+q)*r,-ARENA+1,ARENA-1),z=clamp(t.z+Math.cos(f+q)*r,-ARENA+1,ARENA-1);if(G.mode!=='royale'||!brBad(x,z,.5)&&brClear(t.x,t.z,x,z))return{x,z}}return{x:from.x,z:from.z}}
function sableCast(k){
  if(!sbActive()||kitHeld()||SB.cine)return;if(SB.act&&SB.act.k!=='fang')return;
  if(varBase(k)==='shadowstep'){if(P.acd[k]>0)return;const t=kTarget(SB_CFG.reach),a={x:P.x,z:P.z},b=t?sbSpot(t):kitWallEnd(P.x,P.z,P.face,6),vr=isVarKey(k)||(!P.slots.includes('shadowstep+')&&skv(P,'sable'));kitCD(k,ACD.shadowstep()*CDM());P.atkT=-1;
    sbPuff(a.x,a.z);sbLine(a,b);P.x=b.x;P.z=b.z;P.vx=P.vz=P.kx=P.kz=0;if(t){P.face=Math.atan2(t.x-b.x,t.z-b.z);sbStepMark(t,.48)}P.inv=Math.max(P.inv,.2);SB.act={k:'step',t:0,len:.5,at:.2,f:t,hit:false,hide:.1,from:t&&vr?a:null,vr,sk:k};sbPuff(b.x,b.z,6,.8);sfx('sbStep');return}
  if(k==='veil'){if(P.acd.veil>0)return;kitCD(k,ACD.veil()*CDM());P.atkT=-1;SB.act={k:'veil',t:0,len:.32};SB.veil=SB_CFG.veil;if(G.mode==='royale'&&BR.me)BR.me.openT=0;sbPuff(P.x,P.z,12,1.1);ringFx(P.x,P.z,0x9a6bff,.4,2.4,.36,.85);sfx('sbVeil');return}
  if(k==='ult'){if(!(P.charge>=1))return;KRAW=true;P.charge=0;P.atkT=-1;SB.act=null;SB.veil=0;sbGhost(false);
    const t=kTarget(SB_CFG.moonReach+1),face=t?Math.atan2(t.x-P.x,t.z-P.z):P.face,d=t?Math.min(SB_CFG.moonReach,Math.hypot(t.x-P.x,t.z-P.z)):3.6,b=kitWallEnd(P.x,P.z,face,d);P.face=face;
    if(G.mode!=='royale')P.inv=Math.max(P.inv,SB_ULT.burst+.4);P.lockT=Math.max(P.lockT||0,SB_ULT.burst+.45);kitCineOn(SB,{a:{x:P.x,z:P.z},b,face,n:0},'22,4,34');sbMoonBehind({x:P.x,z:P.z},SB_ULT.cross+.06);sfx('sbUltRise');KRAW=false}}
function sableUlt(c,raw){
  const U=SB_ULT,D=SB_CFG.dmg;if(G.mode!=='royale')P.inv=Math.max(P.inv,.3);P.atkT=-1;P.face=c.face;P.vx=P.vz=0;
  if(!c.gone&&c.t>=U.cross){c.gone=true;sbPuff(P.x,P.z,14,1.2);sbLine(c.a,c.b);sbMoonGround(c.b.x,c.b.z,U.burst-U.cross+.04);P.x=c.b.x;P.z=c.b.z;sfx('sbUltGone')}
  if(c.gone&&c.t<U.burst)for(const e of kNear(c.b,SB_CFG.moonR))e.kSlow=G.time+.2;
  while(c.n<U.cuts&&c.t>=U.cut+c.n*U.gap){sbCutFx(c.b.x,c.b.z,c.n);sfx('sbCut');shake=Math.max(shake,.16);for(const e of kNear(c.b,SB_CFG.moonR-.3))sbHit(e,D.cut,0,{ult:true,noBack:true,x:c.b.x,z:c.b.z});c.n++}
  if(!c.back&&c.t>=U.back){c.back=true;sbPuff(P.x,P.z,10,1)}
  if(!c.hit&&c.t>=U.burst){c.hit=true;sbBurstFx(c.b.x,c.b.z);sbMoonBehind({x:P.x,z:P.z},.62,true);kitFlash('#ff4a6a',.26,300);shake=Math.max(shake,.75);hs(.11);if(!MP.on)G.slowmo=Math.max(G.slowmo||0,.2);sfx('sbUltBurst');for(const e of kNear(c.b,SB_CFG.moonR))sbHit(e,D.burst,6,{ult:true,noBack:true,x:c.b.x,z:c.b.z})}
  if(c.t>=U.total)kitCineOff(SB)}
const sbGone=()=>!!(SB.cine&&SB.cine.gone&&!SB.cine.back||SB.act&&SB.act.k==='step'&&SB.act.t<SB.act.hide);
function sableTick(dt,raw,t){
  if(SB.veil>0){SB.veil-=dt;if((SB.wisp-=dt)<=0){SB.wisp=.09;iceShard(P.x+rnd(-.4,.4),rnd(.3,1.6),P.z+rnd(-.4,.4),['#6d5a9c','#120a20'],rnd(.4,.8),rnd(-.5,.5),rnd(.5,1.6),rnd(-.5,.5),.45)}if(SB.veil<=0||!P.alive){SB.veil=0;sbPuff(P.x,P.z,6,.7)}}
  sbGhost(SB.veil>0&&P.alive);
  const a=SB.act;if(a){if(P.roll>0||!P.alive)SB.act=null;else{a.t+=dt;
    if(a.k==='fang'&&!a.hit){if(a.f&&!a.f.isRock&&rkLive(a.f))P.face=angLerp(P.face,Math.atan2(a.f.x-P.x,a.f.z-P.z),1-Math.exp(-16*dt));if(a.t>=a.at){a.hit=true;sbFang(a)}}
    if(a.k==='step'&&!a.hit){if(a.f&&rkLive(a.f))P.face=Math.atan2(a.f.x-P.x,a.f.z-P.z);if(a.t>=a.at){a.hit=true;const amb=sbOpen();sbFangFx(P.x,P.z,P.face,0,true);sbFangFx(P.x,P.z,P.face,1,true);const e=a.f&&rkLive(a.f)&&Math.hypot(a.f.x-P.x,a.f.z-P.z)<3.4+(a.f.T?a.f.T.r:0)?a.f:kNear(P,2.6)[0];
      if(e){const low=e.hp<(e.max||e.hp)*SB_CFG.low;sbHit(e,SB_CFG.dmg.step*(low?SB_CFG.lowMul:1)*(amb?1.35:1),3);if(rkLive(e)&&!(G.mode==='royale'&&brInvul(e)))e.stun=Math.max(e.stun||0,a.vr?0:SB_CFG.daze);sfx('sbStab');shake=Math.max(shake,.24);hs(.06);if(!(e.hp>0)&&!e.net||e.state==='dead'){const sk=a.sk||'shadowstep';P.acd[sk]=Math.min(P.acd[sk]||0,.8);popNum(P.x,3,P.z,'again!','say','#ff6a86')}}}}
    if(a.from&&a.hit&&!a.back&&a.t>=.33)vrSnap(a);
    if(a.t>=a.len)SB.act=null}}
  sbStepOutline(!!(SB.act&&SB.act.k==='step'&&SB.act.f&&P.alive&&!(P.roll>0)));
  const c=SB.cine;if(c){if(!P.alive){kitCineOff(SB);hero.g.visible=true;return}c.t+=raw;sableUlt(c,raw)}
  if(!hero.g.visible&&!sbGone())hero.g.visible=true;else if(sbGone())hero.g.visible=false}
function sablePoseMe(dt,raw,t,moving){
  if(VIC.on||!P.alive||P.roll>0)return;const c=SB.cine,a=SB.act,p=hero.parts,s=c?{k:'ult',t:c.t}:a?{k:a.k,t:a.t,n:a.n}:{k:'idle',moving};s.clock=t;if(a||c||moving||s.k==='idle')spineZero();sablePose(hero,s);if(c)hero.g.rotation.y=c.face;
  kitBlend(c?'ult'+!!c.back:a?a.k+(a.n??''):'idle'+moving,p.daggers,raw,.07);hero.g.visible=!sbGone()}
function sableShot(c){const U=SB_ULT,t=c.t,f=c.sa??=kSide(c.face);
  if(t<U.cross){const k=clamp(t/U.cross);return{x:c.a.x,z:c.a.z,a:f+.12-.24*k,d:8.6-1.4*k,h:1.0,y:1.75,fov:30,k:14}} /* low, face to face: the moon rises behind her */
  if(t<U.back){const k=clamp((t-U.cross)/(U.back-U.cross));return{x:c.b.x,z:c.b.z,a:.5-.75*k,d:13.5,h:12.5-1.5*k,y:.4,fov:33,k:15}}
  if(t<U.burst+.3)return{x:c.b.x,z:c.b.z,a:c.sb??=kSide(c.face,c.b.x,c.b.z,11),d:11,h:2.6,y:1.4,fov:34,k:20};
  const k=clamp((t-U.burst-.3)/(U.total-U.burst-.3));return{x:c.b.x,z:c.b.z,a:-.1*(1-k),d:13+3*k,h:6.5+4.5*k,y:1.1,fov:33,k:9}}
KIT.sable={S:SB,active:sbActive,cast:sableCast,tick:sableTick,pose:sablePoseMe,cam:(LK,dt)=>kitCam(SB,LK,dt,sableShot),basic:sbBasic,cd:()=>SB_CFG.autoCD,range:()=>SB_CFG.range,
  slow:()=>SB.cine&&SB.cine.t<SB_ULT.burst&&!rkMotion.matches?.3:1,speed:()=>SB_CFG.speed*(SB.veil>0?SB_CFG.veilSpd:1),el:'gem',slots:['shadowstep','veil'],
  ult:{i:SABLE_ULT_I,name:'Eclipse',title:'eclipse: vanish, cut everyone on the black moon seven times, then split it'},
  reset(){if(SB.cine)kitCineOff(SB);sbStepOutline(false);sbGhost(false);if(sbGone())hero.g.visible=true;Object.assign(SB,{act:null,dash:null,camOut:null,swings:0,veil:0,wisp:0})}};
