'use strict';
/* Both sides use the same action clock, collision tests, power and effects.
   Only the owner applies damage. The remote copy follows its network position. */
const KI={
  koa:{basic:'jab',range:2.65,cycle:3,cd:.52,slots:['rushfist','upper'],reach:7.6,
    dmg:{jab:9,third:16,rushfist:18,upper:20,ult:44},color:0xff8036},
  iris:{basic:'slug',range:12,cycle:4,cd:.75,slots:['salvo','kickshot'],reach:16,
    dmg:{slug:14,third:22,salvo:12,kickshot:13,ult:48},color:0x64f5d0}
};
const KI_TIME={jab:[.37,.14],rushfist:[.52,.31],upper:[.62,.26],slug:[.46,.16],salvo:[.66,.16],kickshot:[.58,.16],ultkoa:[2.08,1.32],ultiris:[2.12,1.24]};
for(const [cls,k,name,info,cd,icon] of [
  ['koa','rushfist','blazing cross','rush up to 6 steps and punch through the front line',7.5,'M2 9h6M1 13h5m-2 4h4M9 15l1-7 3-2 2 2 2-1 3 2 1 5-4 5h-5zM13 6l-1 5m5-4-1 4'],
  ['koa','upper','rising hook','launch nearby foes with a fiery hook and stun for 0.55s',8.5,'M4 19Q15 21 15 10H10L17 3l5 7h-4Q18 22 4 19ZM4 14l4-4m-5 0 4-4'],
  ['iris','salvo','double tap','fire two quick rounds, tracking your target between shots',7,'M3 13l9-9 5-1-1 5-9 9zM9 17l9-9 4-1-1 5-9 9zM6 10l4 4m2 0 4 4'],
  ['iris','kickshot','kickback','blast a piercing round and recoil 4 steps away',10,'M3 12l6-6v4h5v4H9v4zM15 5l6 7-6 7']
]){
  UPS[k]=[name,info,1,1,3,1];ACI[k]='<path d="'+icon+'"/>';ACD[k]=()=>cd;CLS_ONLY[k]=cls
}
const KI_ULT={
  koa:{name:'Solar Cyclone',title:'solar cyclone: spin into a group and detonate a sunburst. every third basic hit restores health',
    i:'<circle cx="12" cy="12" r="5"/><path d="M12 1l3 5m5-2-1 6m4 2-5 3m2 5-6-1m-2 4-3-5m-5 2 1-6m-4-2 5-3M4 4l6 1"/>'},
  iris:{name:'Prism Break',title:'prism break: line up a wide piercing beam. every fourth basic round pierces and hits harder',
    i:'<path d="M2 8l6-6 8 3 4 8-7 7-8-4zM2 8l9 3-3-9m3 9 9 2m-9-2 2 9m-2-9 11 11"/>'}
};
function kiBeam(u,face,len,width,life,guide=false){
  const A=k2(),g=new THREE.Group();g.rotation.y=face;g.position.set(u.x,guide?.08:1.4,u.z);
  const rays=[1,.33].map((v,i)=>kPart(g,h2Geo().box,i?A.mk(0xffffff,.95):A.mkFlat(0x28deb7,.56),[0,0,len/2],[0,0,0],[width*v,guide?.025:width*v,len]));
  kfx(g,life,t=>{const q=clamp(t/life);g.scale.x=g.scale.y=guide?.5+.5*q:Math.max(.001,(1-q)**2);if(guide)rays[1].material.opacity=.45+.4*Math.sin(t*25)})
}
function kiCharge(u,a,iris){
  const g=new THREE.Group(),A=k2(),color=iris?0x64f5d0:0xff8036;
  for(let i=0;i<3;i++){
    const r=kPart(g,i===1?A.hex:A.ring,A.mk(color,.8),[0,0,iris?i*.58:0],[0,0,0],[1,1,1]);
    for(let j=0;j<4;j++){const b=j*Math.PI/2;kPart(r,A.shard,iris?A.silver:A.gold,[Math.sin(b),Math.cos(b),0],[0,0,-b],[.065,.25,.08])}
  }
  kfx(g,a.at,t=>{const q=t/a.at;g.position.set(u.x,iris?1.5:1.7,u.z);g.rotation.y=a.face;
    g.children.forEach((r,i)=>{r.rotation.z=(i===1?-1:1)*t*(2+i);r.rotation.x=iris?0:i*1.05+t*4;
      r.position.z=iris?1.9+i*.64:-.65;r.scale.setScalar((iris?2.1-1.48*q:1+1.3*q)*(1-i*.17)*easeOut(clamp(t/.26)))})})
}
function kiImpact(u,face,big,up){
  const A=k2(),g=new THREE.Group();g.position.set(u.x,0,u.z);g.rotation.y=face;
  const count=big?16:6,R=big?4.4:up?3:1.6;
  for(let i=0;i<count;i++){const a=big?i*Math.PI/8:(i-2.5)*.32;
    const m=kPart(g,A.shard,i%2?A.gold:A.red,[0,0,0],[up?.32:Math.PI/2,a,0],[.14,big?1.25:.62,.14]);m.rotation.order='YXZ'}
  kfx(g,big?.56:.29,t=>{const q=clamp(t/(big?.56:.29)),r=R*easeOut(q);g.children.forEach(m=>{
    const a=m.rotation.y;m.position.set(Math.sin(a)*r,.75+(up?3*q:Math.sin(q*Math.PI)),Math.cos(a)*r);m.scale.x=m.scale.z=.19*(1-q)})});
  ringFx(u.x,u.z,0xffaa43,.3,R,.34,.9);if(big)ringFx(u.x,u.z,0xfff7b3,.3,5.3,.53,.85)
}
const kiAngle=(u,f)=>Math.atan2(f.x-u.x,f.z-u.z);
function kiStart(u,a,cls){
  const me=u===P,iris=cls==='iris',C=KI[cls],k=a.k,ult=k==='ult',visible=me||u.shown;
  a.from={x:u.x,z:u.z};a.n=(me?KIT[cls].S.swings:u.swings)%C.cycle;
  if(k==='rushfist'||k==='kickshot'||ult&&!iris){
    const d=a.f?Math.hypot(a.f.x-u.x,a.f.z-u.z):6,back=iris?Math.PI:0,len=iris?4:Math.min(ult?7:6,Math.max(0,d-1.1));
    a.to=me?kitWallEnd(u.x,u.z,a.face+back,len,32):brPath2(u,a.face+back,len,32);
    if(me&&!ult)KIT[cls].S.dash=a
  }
  if(ult){
    u.inv=Math.max(u.inv||0,a.at+.32);
    if(visible){kiCharge(u,a,iris);sfx(iris?'irLoad':'koWind')}
    if(!me&&!iris)brTele(a.to.x,a.to.z,0,Math.PI,4.4,a.at)
  }else if(visible&&k==='jab')sfx('koJab');
  else if(visible&&k==='rushfist')sfx('koRush');
  if(!me&&k==='upper')brTele(u.x,u.z,0,Math.PI,3,a.at)
}
function kiLane(u,face,range){
  return G.mode==='royale'?range*brHit(u.x,u.z,u.x+Math.sin(face)*range,u.z+Math.cos(face)*range):range
}
function kiFire(u,a,cls){
  const me=u===P,iris=cls==='iris',C=KI[cls],k=a.k,basic=k===C.basic,ult=k==='ult',strong=basic&&a.n===C.cycle-1;
  const D=C.dmg[strong?'third':k],visible=me||u.shown,up=k==='upper',pierce=strong||ult||k==='kickshot';
  const range=iris?kiLane(u,a.face,ult?16:k==='salvo'?13:12):ult?4.4:up?3:k==='rushfist'?3.1:C.range;
  const sin=Math.sin(a.face),cos=Math.cos(a.face),width=ult?1.35:strong?.54:.32;
  if(basic){if(me)KIT[cls].S.swings++;else u.swings++}
  if(visible){
    if(iris){kiBeam(u,a.face,range,ult?2.7:pierce?.36:.16,ult?.62:.19);
      sfx(ult?'irPrism':strong?'irPierce':k==='salvo'?'irPair':k==='kickshot'?'irKick':'irShot')}
    else{kiImpact(u,a.face,ult,up);if(!basic||strong)sfx(ult?'koSun':strong?'koThird':up?'koLift':'koCross')}
    if(ult){shake=Math.max(shake,me?.69:.32);if(me){kitFlash(iris?'#dcfff8':'#fff2be',.27,240);hs(.085);popNum(u.x,3.5,u.z,KI_ULT[cls].name,'say',iris?'#9affed':'#ffcf64')}}
  }
  if(a.f?.isRock&&basic){if(rocks.includes(a.f)&&Math.hypot(a.f.x-u.x,a.f.z-u.z)<=range+1)hitRock(a.f,D*2);return}
  const foes=me?kNear(u,range).filter(e=>G.mode!=='royale'||!BR.can||BR.can(e)):brPrey(u),hits=[];
  for(const e of foes){
    const x=e.x-u.x,z=e.z-u.z,r=e.isMe?.35:(e.T?.r||.5)*.7,d=Math.hypot(x,z),along=x*sin+z*cos;
    if(d>range+r||G.mode==='royale'&&(!brClear(u.x,u.z,e.x,e.z)||brBlocked(e,true)||e.rollT>0||e.isMe&&P.roll>0))continue;
    if(iris?(along<0||Math.abs(x*cos-z*sin)>width+r):!up&&!ult&&d>1&&angDiff(a.face,kiAngle(u,e))>1.05)continue;
    hits.push({e,d})
  }
  hits.sort((a,b)=>a.d-b.d);
  for(const {e} of hits){
    if(me)bmHit(e,D,ult?7:up?5:2,{basic,ult,stun:up?.55:0});
    else{brStrike(u,e,brDmg(u,D),u.x,u.z,u.el);if(up&&!u.isPeer&&(e.isMe||e.isBot))brStunned(e,.55)}
    if(visible&&iris)ringFx(e.x,e.z,0x64f5d0,.2,ult?2.4:.9,.24,.85);
    if(iris&&!pierce)break
  }
  if(hits.length){
    if(visible&&!ult)sfx(iris?'irHit':'koHit');
    if(strong&&!iris&&hits.some(h=>!h.e.isBox)){if(me)healPlayer(Math.round(P.max*.035));else if(!u.net)brMend(u,.035)}
  }
}
function kiAdvance(u,a,cls){
  const t=a.t,me=u===P,iris=cls==='iris',ult=a.k==='ult',f=a.f;
  if(iris&&t<(ult?.78:a.k==='salvo'?.4:a.at)&&f&&!f.isRock&&(me?rkLive(f)&& (G.mode!=='royale'||royaleCanTarget(f)):brUp(f))&&(!ult||!a.locked))a.face=kiAngle(u,f);
  u.face=a.face;
  if(ult&&!a.locked&&t>=(iris?.78:.54)){
    a.locked=true;
    if(me||u.shown){sfx(iris?'irFocus':'koSpin');if(iris)kiBeam(u,a.face,kiLane(u,a.face,16),2.7,Math.max(.03,a.at-t+.03),true)}
    if(!me&&iris)brTeleLane(u.x,u.z,a.face,kiLane(u,a.face,16),.46,1.35)
  }
  if(a.to&&!u.net){
    const q=clamp((t-(ult?.54:iris?.16:0))/(ult?.78:iris?.29:.31)),v=iris?easeOut(q):ease(q);
    if(!a.arrived){u.x=h2Mix(a.from.x,a.to.x,v);u.z=h2Mix(a.from.z,a.to.z,v);if(G.mode==='royale')royaleCollide(u,.55);a.arrived=q>=1}
    if(ult&&q>0&&q<1&&(me||u.shown)&&t>=(a.spin||0)){a.spin=t+.115;slashFx(false,.15,1.55,1,{ang:a.face+q*12,x:u.x,z:u.z,y:1.25,mat:k2().gold,hex:0xff8024,el:'gem',life:.28})}
  }
  if(!a.fired&&t>=a.at){a.fired=true;kiFire(u,a,cls)}
  if(a.k==='salvo'&&!a.second&&t>=.4){a.second=true;kiFire(u,a,cls)}
}
function kiShot(c){
  const iris=G.cls==='iris',t=c.t,q=clamp((t-c.at)/.76);
  if(t<.62)return{x:P.x,z:P.z,a:c.side??=kSide(c.face),d:10-4*t,h:1.25,y:1.65,fov:29,k:14};
  if(iris){const d=t<c.at?2:5+q*2;return{x:P.x+Math.sin(c.face)*d,z:P.z+Math.cos(c.face)*d,a:c.face-YAW+Math.PI-.42-q*.42,d:9+q*6,h:3.7+q*7,y:1.3,fov:36,k:12}}
  return{x:P.x,z:P.z,a:(c.side??=kSide(c.face))+Math.min(t-.62,.7)*1.4,d:10+q*5,h:t<c.at?5.6:10+q*3,y:t<c.at?2:1,fov:36,k:13}
}
for(const [cls,C] of Object.entries(KI)){
  const S={act:null,cine:null,dash:null,camOut:null,swings:0},active=()=>!G.title&&G.cls===cls&&!TEAM.enabled&&!G.demo;
  function endCine(){
    if(!S.cine)return;
    if(S.cine.near!=null){camera.near=S.cine.near;camera.updateProjectionMatrix()}
    kitCineOff(S);P.lockT=0
  }
  function begin(k,f){
    const [len,at]=KI_TIME[k==='ult'?'ult'+cls:k],a={k,f,t:0,len,at,face:f?kiAngle(P,f):P.face};
    P.face=a.face;P.atkT=-1;
    if(k==='ult'){P.charge=0;P.lockT=len;S.act=null;kitCineOn(S,a,cls==='iris'?'4,54,61':'86,18,5');KRAW=true}
    else S.act=a;
    kiStart(P,a,cls);KRAW=false;return true
  }
  KIT[cls]={S,active,slots:C.slots,el:'gem',ult:KI_ULT[cls],range:()=>C.range,cd:()=>C.cd,
    speed:()=>cls==='iris'?.97:1,slow:()=>S.cine&&S.cine.t<S.cine.at&&!rkMotion.matches?.38:1,
    basic:f=>!!f&&!S.act&&!S.cine&&begin(C.basic,f),
    cast(k){
      if(!active()||kitHeld()||S.cine||S.dash||S.act&&S.act.k!==C.basic)return;
      if(k==='ult'){if(!(P.charge>=1))return}
      else{if(!C.slots.includes(k)||P.acd[k]>0)return;kitCD(k,ACD[k]()*CDM())}
      begin(k,kTarget(k==='ult'?C.reach:k==='rushfist'?8:k==='upper'?3:13))
    },
    tick(dt,raw){
      const a=S.cine||S.act;if(!a)return;
      if(!P.alive||P.roll>0){endCine();S.act=S.dash=null;return}
      a.t+=S.cine?raw:dt;if(S.cine)P.inv=Math.max(P.inv,.26);
      kiAdvance(P,a,cls);
      if(a.t>=a.len){endCine();S.dash=S.act=null}
    },
    pose(dt,raw,clock,moving){
      if(VIC.on||!P.alive||P.roll>0)return;
      const a=S.cine||S.act;if(a){spineZero();hero.g.rotation.y=a.face}
      kiPose(hero,a||{k:'idle',clock,moving},cls);
      kitBlend(cls+(a?a.k+a.n:'idle'+moving),cls==='iris'?[hero.parts.irisGun]:[],raw)
    },
    cam(LK,dt){
      kitCam(S,LK,dt,kiShot);
      const c=S.cine;if(!c||!c.cp)return;
      /* Keep foreground scenery out of the opening portrait, then reveal the arena. */
      c.near??=camera.near;
      const w=ease(clamp(c.t/.2))*(1-ease(clamp((c.t-.55)/.27)));
      const d=Math.hypot(camera.position.x-P.x,camera.position.y-1.6,camera.position.z-P.z);
      const near=h2Mix(c.near,Math.max(c.near,d-2.2),w);
      if(camera.near!==near){camera.near=near;camera.updateProjectionMatrix()}
    },
    reset(){endCine();S.act=S.cine=S.dash=S.camOut=null;S.swings=0}
  }
}
