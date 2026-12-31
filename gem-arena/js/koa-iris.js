'use strict';
/* Both sides use the same action clock, collision tests, power and effects.
   Only the owner applies damage. The remote copy follows its network position.
   Koa brings his own moves (js/koa.js); what is left here is Iris and the clock they share. */
const KI={
  vex:VEX_KIT,lumi:LUMI_KIT,kiln:KILN_KIT,koa:KOA_KIT,
  iris:{basic:'slug',range:12,cycle:4,cd:.7,slots:['salvo','kickshot'],aim:{salvo:13,kickshot:13},reach:16,vig:'4,54,61',
    dmg:{slug:14,third:22,salvo:14,kickshot:15,ult:48},color:0x64f5d0}
};
const KI_TIME={...VL_TIME,...KILN_TIME,...KOA_TIME,slug:[.46,.16],salvo:[.66,.16],kickshot:[.58,.16],ultiris:[2.12,1.24]};
for(const [cls,k,name,info,cd,icon] of [...VL_UPS,...KILN_UPS,...KOA_UPS,
  ['iris','salvo','double tap','fire two quick rounds, tracking your target between shots',7,'M3 13l9-9 5-1-1 5-9 9zM9 17l9-9 4-1-1 5-9 9zM6 10l4 4m2 0 4 4'],
  ['iris','kickshot','kickback','blast a piercing round and recoil 4 steps away',10,'M3 12l6-6v4h5v4H9v4zM15 5l6 7-6 7']
]){
  UPS[k]=[name,info,1,1,3,1];ACI[k]='<path d="'+icon+'"/>';ACD[k]=()=>cd;CLS_ONLY[k]=cls
}
const KI_ULT={...VL_ULT,kiln:KILN_ULT,koa:KOA_ULT,
  iris:{name:'Prism Break',title:'prism break: line up a wide piercing beam. every fourth basic round pierces and hits harder',
    i:'<path d="M2 8l6-6 8 3 4 8-7 7-8-4zM2 8l9 3-3-9m3 9 9 2m-9-2 2 9m-2-9 11 11"/>'}
};
const kiAngle=(u,f)=>Math.atan2(f.x-u.x,f.z-u.z);
/* a camera angle with nothing standing in it: the first of these offsets from the hero's facing that is clear, nearest to where the camera already is */
function kiClear(face,x,z,offs,D){
  let best=face+offs[0],cost=1e9;
  for(const o of offs){const w=face+o,s=Math.sin(w),c=Math.cos(w);let q=Math.abs(Math.atan2(Math.sin(w-YAW),Math.cos(w-YAW)))*.22;
    if(G.mode==='royale')for(let i=1;i<=8;i++){const px=x+s*D*i/8,pz=z+c*D*i/8,m=.5+i*.1;if(brInWall(px,pz,.5))q+=1.2;if(BR_BUSH.some(b=>Math.abs(px-b.x)<b.hw+m&&Math.abs(pz-b.z)<b.hd+m))q+=1}
    if(q<cost){cost=q;best=w}}
  return Math.atan2(Math.sin(best-YAW),Math.cos(best-YAW))}

/* ================= Iris: what her shots look like ================= */
let KIM=null;
const kiM=()=>KIM||(KIM={mint:gemMat('#8ffbe0','#0a8a78',1.4),ice:gemMat('#f4ffff','#8fc6dc',1.2),bolt:new THREE.CylinderGeometry(.55,1,1,5,1).rotateX(Math.PI/2).translate(0,0,-.5),tip:new THREE.ConeGeometry(1,1,5).rotateX(Math.PI/2).translate(0,0,.5),prism:new THREE.CylinderGeometry(1,1,1,3,1).toNonIndexed().rotateX(Math.PI/2).rotateY(Math.PI/2),glass:gemMat('#d3f6ff','#4b86b8',.45),
  hues:[['#ff8fb4','#d92a6b'],['#ffb877','#e06a14'],['#ffe98f','#d99a10'],['#8ff5cb','#12a478'],['#86d6ff','#1c7fd0'],['#c6aeff','#6a3fd8']].map(([a,b])=>gemMat(a,b,.35))});
const kiMuzzle=(u,face,d=1.75)=>{const s=Math.sin(face),c=Math.cos(face);return{x:u.x+s*d-c*.28,z:u.z+c*d+s*.28,y:1.32}};
/* flash at the barrel: a star of cut light, and glass thrown sideways */
function kiFlash(m,face,size){
  const A=k2(),M=kiM(),g=new THREE.Group();g.position.set(m.x,m.y,m.z);g.rotation.y=face;const n=size>1.2?7:5;
  for(let i=0;i<n;i++){const a=i/n*6.283,q=new THREE.Group();q.rotation.z=a;g.add(q);kPart(q,A.shard,A.mk(i%2?0xffffff:0x8dffe6,.95),[0,.34*size,.1],[.5,0,0],[.09*size,.42*size,.09*size])}
  kPart(g,M.tip,A.mk(0xd8fff6,.9),[0,0,0],[0,0,0],[.26*size,.26*size,1.25*size]);
  kfx(g,.13,t=>{const q=t/.13;g.scale.setScalar(.55+.75*easeOut(q));g.children.forEach(c=>c.traverse(o=>{if(o.isMesh)o.material.opacity=.95*(1-q*q)}))});
  const s=Math.sin(face),c=Math.cos(face);for(let i=0;i<(size>1.2?5:2);i++)iceShard(m.x,m.y,m.z,['#baffee','#0a8a78'],rnd(.5,.9),c*rnd(2,4)*(i%2?-1:1)-s*rnd(0,2),rnd(2,4),-s*rnd(2,4)*(i%2?-1:1)-c*rnd(0,2),.4)}
/* the round itself: a cut bolt with a tail, gone when it reaches what it hit */
function kiBolt(m,face,len,big,hit){
  const A=k2(),M=kiM(),g=new THREE.Group(),w=big?.2:.12,life=Math.max(.05,len/(big?95:80));g.rotation.y=face;
  kPart(g,M.tip,big?M.ice:M.mint,[0,0,0],[0,0,0],[w,w,w*4],.045);kPart(g,M.bolt,big?M.ice:M.mint,[0,0,0],[0,Math.PI,0],[w,w,w*2.4],.045);
  const tail=kPart(g,M.tip,A.mk(big?0xd8fff6:0x64f5d0,.75),[0,0,0],[0,Math.PI,0],[w*1.5,w*1.5,1]),halo=big?kPart(g,A.hex,A.mk(0x9affed,.9),[0,0,0],[0,0,0],[.5,.5,1]):null;let done=false;
  kfx(g,life+.16,t=>{const q=Math.min(1,t/life),d=len*q;g.position.set(m.x+Math.sin(face)*d,m.y,m.z+Math.cos(face)*d);const fade=clamp((t-life)/.16);tail.scale.z=Math.min(d,big?6.5:4.2)*(1-fade)+.01;tail.material.opacity=.75*(1-fade);if(halo){halo.rotation.z=t*22;halo.scale.setScalar(.5+.5*q);halo.material.opacity=.9*(1-q)}
    if(q>=1&&!done){done=true;g.children[0].visible=g.children[1].visible=false;if(hit)kiShatter(g.position.x,g.position.z,big)}})}
function kiShatter(x,z,big){
  ringFx(x,z,0x64f5d0,.2,big?1.9:1.1,.26,.85);const n=big?9:5;for(let i=0;i<n;i++){const a=i/n*6.283+rnd(-.3,.3),v=rnd(2.5,big?6.5:4.5);iceShard(x,1.2+rnd(-.3,.3),z,i%2?['#f4ffff','#5fb7c8']:['#8ffbe0','#0a8a78'],rnd(.6,big?1.4:1),Math.sin(a)*v,rnd(1.5,5),Math.cos(a)*v,rnd(.3,.5))}}
/* kickback: the ground under her gets the other half of the shot */
function kiSkid(u,face){
  const s=Math.sin(face),c=Math.cos(face);ringFx(u.x,u.z,0xffffff,.4,2.3,.3,.9);ringFx(u.x,u.z,0x64f5d0,.4,3.1,.42,.8);
  for(let i=0;i<9;i++){const w=rnd(-2.2,2.2),v=rnd(3,8);iceShard(u.x+s*.6,.25,u.z+c*.6,i%3?['#d9cfb8','#7d6a4e']:['#baffee','#0a8a78'],rnd(.6,1.2),s*v+c*w,rnd(2,5),c*v-s*w,rnd(.35,.6))}}
/* lenses line up in front of the barrel while a prism grows past them */
function kiCharge(u,a){
  const g=new THREE.Group(),A=k2(),M=kiM(),lens=[];
  for(let i=0;i<3;i++){const r=kPart(g,i===1?A.hex:A.ring,A.mk(i===1?0xffffff:0x64f5d0,.85),[0,0,0]);lens.push(r);for(let j=0;j<4;j++){const b=j*Math.PI/2;kPart(r,A.shard,A.silver,[Math.sin(b),Math.cos(b),0],[0,0,-b],[.065,.25,.08])}}
  const pr=kPart(g,M.prism,M.glass,[0,0,3.5],[0,0,0],[1.5,1,1],.08),halo=kPart(g,A.ring,A.mk(0x9affed,.7),[0,0,3.5]);
  kfx(g,a.at+.5,t=>{const q=clamp(t/a.at),out=ease(clamp((t-a.at-.18)/.3));g.position.set(u.x,1.42,u.z);g.rotation.y=a.face;
    lens.forEach((r,i)=>{r.rotation.z=(i===1?-1:1)*t*(2+i);r.position.z=1.7+i*.55;r.scale.setScalar(Math.max(.001,(1.9-1.35*easeOut(q))*(1-i*.16)*easeOut(clamp(t/.26))*(1-out)))});
    const k=easeOut(clamp((t-.3)/.4))*(1-out);pr.rotation.x=Math.PI-6.283*(1-easeOut(clamp((t-.3)/.75)))+.05*Math.sin(t*7);pr.position.y=.06*Math.sin(t*9);pr.scale.set(1.7*k+.001,1.05*k+.001,1.05*k+.001);halo.scale.setScalar(Math.max(.001,1.7*k*(1.1-.1*Math.sin(t*20))));halo.rotation.z=-t*3;halo.material.opacity=.6*k})}
/* one white line in, six colours out. half: how wide the lane is that hurts */
function kiPrism(u,face,len,half,life){
  const A=k2(),M=kiM(),g=new THREE.Group();g.rotation.y=face;g.position.set(u.x,1.42,u.z);const L=Math.max(1,len-3.5);
  const core=kPart(g,h2Geo().box,A.mkFlat(0xf2fffb,.95),[0,0,2.4],[0,0,0],[.2,.2,2.6]),rays=M.hues.map((h,i)=>{const x=(i-2.5)/2.5,q=new THREE.Group();q.position.set(0,0,3.5);g.add(q);const m=kPart(q,h2Geo().box,h,[0,0,L/2],[0,0,.785],[.3,.3,L],.05),e=kPart(q,M.tip,h,[0,0,L+.4],[0,0,0],[.27,.27,1.1],.05);void m;void e;return{q,x}}),
    glow=kPart(g,h2Geo().box,A.mkFlat(0x9affed,.22),[0,-1.33,3.5+L/2],[0,0,0],[half*2,.03,L]);let drop=0;
  kfx(g,life,t=>{const q=clamp(t/life),on=easeOut(clamp(t/.07)),off=1-ease(clamp((q-.55)/.45));core.scale.x=core.scale.y=.2*off*(1+.25*Math.sin(t*70));
    for(const[i,r]of rays.entries()){r.q.rotation.y=Math.atan2(r.x*half*.86,Math.min(L,4.5))*(1-clamp(t/.12))+Math.atan2(r.x*half*.86,L)*clamp(t/.12);r.q.position.x=r.x*half*.3*on;r.q.position.y=((i-2.5)*.17+.07*Math.sin(t*26+i*1.4))*on;r.q.scale.set(off*(1+.3*Math.sin(t*46+i*2)),off,on)}
    glow.scale.x=half*2*off;glow.material.opacity=.22*off;
    if(t-drop>.03&&q<.7){drop=t;const d=rnd(3.5,len),w=rnd(-half,half),s=Math.sin(face),c=Math.cos(face),h=['#ff6f9c','#ffe27a','#7df5c4','#6fd3ff','#b79bff'][Math.floor(rnd(0,5))];iceShard(u.x+s*d+c*w,rnd(.4,1.9),u.z+c*d-s*w,['#ffffff',h],rnd(.7,1.5),c*w*1.5,rnd(2,6),-s*w*1.5,rnd(.4,.8))}})}
/* where it is about to go */
function kiGuide(u,face,len,half,life){
  const A=k2(),g=new THREE.Group();g.rotation.y=face;g.position.set(u.x,.08,u.z);const m=kPart(g,h2Geo().box,A.mkFlat(0x28deb7,.4),[0,0,len/2],[0,0,0],[half*2,.02,len]),e=[-1,1].map(s=>kPart(g,h2Geo().box,A.mk(0xffffff,.8),[s*half,.01,len/2],[0,0,0],[.06,.03,len]));
  kfx(g,life,t=>{const q=clamp(t/life);m.material.opacity=.28+.2*Math.sin(t*25);e.forEach((o,i)=>o.position.x=(i?1:-1)*half*(1.5-.5*easeOut(q)))})}

/* ================= the rules ================= */
function kiStart(u,a,cls){
  const me=u===P,C=KI[cls],k=a.k,ult=k==='ult',visible=me||u.shown;
  a.n=(me?KIT[cls].S.swings:u.swings)%C.cycle;
  if(C.start){C.start(u,a);return}
  a.from={x:u.x,z:u.z};
  if(k==='kickshot'){a.to=me?kitWallEnd(u.x,u.z,a.face+Math.PI,4,32):brPath2(u,a.face+Math.PI,4,32);if(me)KIT[cls].S.dash=a}
  if(ult){u.inv=Math.max(u.inv||0,a.at+.32);if(visible){kiCharge(u,a);sfx('irLoad')}}
}
function kiLane(u,face,range){
  return G.mode==='royale'?range*brHit(u.x,u.z,u.x+Math.sin(face)*range,u.z+Math.cos(face)*range):range
}
function kiFire(u,a,cls){
  const me=u===P,C=KI[cls],k=a.k,basic=k===C.basic,ult=k==='ult',strong=basic&&a.n===C.cycle-1;
  const D=C.dmg[strong?'third':k],visible=me||u.shown,pierce=strong||ult||k==='kickshot';
  const range=kiLane(u,a.face,ult?16:k==='salvo'?13:12),sin=Math.sin(a.face),cos=Math.cos(a.face),width=ult?1.35:strong?.54:.32;
  if(basic){if(me)KIT[cls].S.swings++;else u.swings++}
  const rock=a.f?.isRock&&basic&&rocks.includes(a.f)&&Math.hypot(a.f.x-u.x,a.f.z-u.z)<=range+1?a.f:null,hits=[];
  if(!a.f?.isRock||!basic){
    const foes=me?kNear(u,range).filter(e=>G.mode!=='royale'||!BR.can||BR.can(e)):brPrey(u);
    for(const e of foes){
      const x=e.x-u.x,z=e.z-u.z,r=e.isMe?.35:(e.T?.r||.5)*.7,d=Math.hypot(x,z),along=x*sin+z*cos;
      if(d>range+r||G.mode==='royale'&&(!brClear(u.x,u.z,e.x,e.z)||brBlocked(e,true)||e.rollT>0||e.isMe&&P.roll>0))continue;
      if(along<0||Math.abs(x*cos-z*sin)>width+r)continue;
      hits.push({e,d})
    }
    hits.sort((a,b)=>a.d-b.d);if(!pierce)hits.length=Math.min(1,hits.length)
  }
  if(visible){
    const m=kiMuzzle(u,a.face),stop=pierce||!hits.length?rock?Math.hypot(rock.x-u.x,rock.z-u.z):range:hits[0].d;
    if(ult)kiPrism(u,a.face,range,1.35,.72);
    else{kiFlash(m,a.face,pierce?1.5:1);kiBolt(m,a.face,Math.max(.4,stop-1.75),pierce,!pierce||range<11.9)}
    if(pierce)for(const h of hits)kiShatter(h.e.x,h.e.z,true);
    if(k==='kickshot')kiSkid(u,a.face);
    sfx(ult?'irPrism':strong?'irPierce':k==='salvo'?'irPair':k==='kickshot'?'irKick':'irShot');
    shake=Math.max(shake,me?ult?.69:k==='kickshot'?.24:strong?.14:.05:ult?.32:0);
    if(ult&&me){kitFlash('#dcfff8',.27,240);hs(.085);popNum(u.x,3.5,u.z,'prism break!','say','#9affed')}
  }
  if(rock){hitRock(rock,D*2);return}
  for(const {e} of hits){
    if(me)bmHit(e,D,ult?7:2,{basic,ult});
    else brStrike(u,e,brDmg(u,D),u.x,u.z,u.el)
  }
  if(hits.length&&visible&&!ult)sfx('irHit')
}
function kiAdvance(u,a,cls,dt=0){
  const C=KI[cls];if(C.advance){C.advance(u,a,dt);return}
  const t=a.t,me=u===P,ult=a.k==='ult',f=a.f;
  if(t<(ult?.78:a.k==='salvo'?.4:a.at)&&f&&!f.isRock&&(me?rkLive(f)&& (G.mode!=='royale'||royaleCanTarget(f)):brUp(f))&&(!ult||!a.locked))a.face=kiAngle(u,f);
  u.face=a.face;
  if(ult&&!a.locked&&t>=.78){
    a.locked=true;
    if(me||u.shown){sfx('irFocus');kiGuide(u,a.face,kiLane(u,a.face,16),1.35,Math.max(.03,a.at-t+.03))}
    if(!me)brTeleLane(u.x,u.z,a.face,kiLane(u,a.face,16),.46,.8)
  }
  if(a.to&&!u.net&&!a.arrived){
    const q=clamp((t-.16)/.29),v=easeOut(q);
    u.x=h2Mix(a.from.x,a.to.x,v);u.z=h2Mix(a.from.z,a.to.z,v);if(G.mode==='royale')royaleCollide(u,.55);a.arrived=q>=1
  }
  if(!a.fired&&t>=a.at){a.fired=true;const vr=me?(a.vr!=null?a.vr:skv(u,'iris')):skv(u,'iris');if(a.k==='salvo'&&vr){a.second=true;vrScatter(u,a)}else kiFire(u,a,cls)}
  if(a.k==='salvo'&&!a.second&&t>=.4){a.second=true;kiFire(u,a,cls)}
}
/* her ultimate: the face behind the lenses, then square on to the whole beam */
function kiShot(c){
  const t=c.t,q=clamp((t-c.at)/.76),s=Math.sin(c.face),o=Math.cos(c.face);
  if(t<.62)return{x:P.x+s*.6,z:P.z+o*.6,a:c.side??=kSide(c.face),d:10-4*t,h:1.35,y:1.6,fov:29,k:14};
  if(t<c.at-.06)return{x:P.x+s*2.2,z:P.z+o*2.2,a:c.sb??=kiClear(c.face,P.x+s*2.2,P.z+o*2.2,[1.35,-1.35,1.1,-1.1,1.6,-1.6],9),d:9,h:2.6,y:1.4,fov:32,k:12};
  return{x:P.x+s*6.4,z:P.z+o*6.4,a:(c.sc??=kiClear(c.face,P.x+s*6.4,P.z+o*6.4,[1.3,-1.3,1.0,-1.0,1.7,-1.7],15))*(1-.25*q),d:16+q*1.5,h:6.4+q*3,y:.9,fov:36,k:15}
}
/* the button that can be pressed again beats until it is */
function kitAgain(C,on){for(const b of $('acts').children){const k=b.dataset.k,bk=varBase(k),v=!!(on&&C.slots.includes(bk)&&C.again(P,k)==='recall'||on&&C.slots.includes(bk)&&C.again(P,k)==='flit');if(b.__again!==v){b.__again=v;b.classList.toggle('again',v)}}}
/* four stones round the barrel: how close the piercing round is */
let kiPips=null;
function kiPipTick(n,on,t){
  if(!kiPips){if(!on)return;const g=kiPips=new THREE.Group(),A=k2();for(let i=0;i<4;i++)kPart(g,A.shard,kiM().ice,[0,0,0],[0,0,0],[.07,.07,.15],.04);hero.parts.irisGun.add(g)}
  kiPips.visible=on;if(!on)return;const full=n===3;
  kiPips.children.forEach((m,i)=>{m.visible=i<=n;const a=i*1.571+t*(full?7:1.6),r=full?.36:.31;m.position.set(Math.sin(a)*r,.13+Math.cos(a)*r,1.24);const k=full?1.35+.15*Math.sin(t*16):1;m.scale.set(.07*k,.07*k,.15*k);m.material=full?k2().gold:kiM().ice})}
for(const [cls,C] of Object.entries(KI)){
  const S={act:null,cine:null,dash:null,camOut:null,swings:0,hid:false},active=()=>!G.title&&G.cls===cls&&!TEAM.enabled&&!G.demo;
  const under=v=>{if(v===S.hid)return;S.hid=v;hero.g.visible=!v}; /* Koa is under the ground */
  function endCine(){
    if(!S.cine)return;
    if(S.cine.near!=null){camera.near=S.cine.near;camera.updateProjectionMatrix()}
    kitCineOff(S);P.lockT=0
  }
  function begin(k,f,vr,sk){
    const [len,at]=KI_TIME[k==='ult'?'ult'+cls:k],a={k,f,t:0,len,at,face:f?kiAngle(P,f):P.face,vr:!!vr,sk:sk||k};
    P.face=a.face;P.atkT=-1;
    if(k==='ult'){P.charge=0;P.lockT=len;S.act=null;kitCineOn(S,a,C.vig);KRAW=true}
    else S.act=a;
    kiStart(P,a,cls);KRAW=false;return true
  }
  KIT[cls]={S,active,begin,slots:C.slots,el:'gem',ult:KI_ULT[cls],range:()=>C.far?C.far():C.range,cd:()=>C.cd,
    speed:()=>C.speed?C.speed():cls==='iris'?.97:1,take:C.take,slow:()=>S.cine&&S.cine.t<S.cine.at&&!rkMotion.matches?.38:1,
    basic:f=>!!f&&!S.act&&!S.cine&&begin(C.basic,f),
    cast(k){
      const b=varBase(k),vr=isVarKey(k)||(!P.slots.includes(b+'+')&&skv(P,cls)&&VARS[cls]?.slot===b);
      if(active()&&S.dash&&S.dash.k===b&&b==='dive'){S.dash.out=true;return} /* E again: come up now */
      if(!active()||kitHeld()||S.cine||S.dash||S.act&&S.act.k!==C.basic)return;
      if(b==='ult'){if(!(P.charge>=1))return}
      else{
        if(!C.slots.includes(b))return;const two=C.again&&C.again(P,k); /* the same button again: feathers home, the lantern bursts */
        if(two){if(two!=='wait')begin(two,kTarget(C.aim[b]),vr,k);return}
        if(P.acd[k]>0)return;if(b!=='dive'&&!C.hold?.includes(b))kitCD(k,ACD[b]()*CDM())} /* the dive starts its cooldown when he comes up; feathers and the lantern when they are used up */
      begin(b,C.pick&&C.pick(b)||kTarget(b==='ult'?C.reach:C.aim[b]),vr,k)
    },
    tick(dt,raw,t){
      if(cls==='koa'&&P.roll>0)koDash(P);
      const a=S.cine||S.act;if(cls==='iris')kiPipTick(S.swings%C.cycle,P.alive&&!S.cine,t);if(C.again)kitAgain(C,P.alive&&!S.cine);
      if(!a){under(false);return}
      if(!P.alive||P.roll>0){if(a.k==='dive')kitCD('dive',ACD.dive()*CDM());endCine();S.act=S.dash=null;under(false);return}
      a.t+=S.cine?raw:dt;if(S.cine&&G.mode!=='royale')P.inv=Math.max(P.inv,.26);
      kiAdvance(P,a,cls,S.cine?raw:dt);
      if((S.cine||S.act)===a&&a.t>=a.len){endCine();S.dash=S.act=null}
      under(!!C.gone&&C.gone(S.cine||S.act))
    },
    pose(dt,raw,clock,moving){
      if(VIC.on||!P.alive||BR.over&&BR.won&&C.win)return; /* the winner's own show drives him */
      if(P.roll>0){if(cls!=='koa')return;spineZero();hero.g.rotation.y=P.face;kiPose(hero,{k:'dash',t:1-P.roll/.34,clock},cls);kitBlend('koadash',[hero.parts.koTail],raw,.05);return}
      const a=S.cine||S.act;if(a){spineZero();hero.g.rotation.y=a.face;a.clock=clock}
      kiPose(hero,a||{k:'idle',clock,moving},cls);
      kitBlend(cls+(a?a.k+a.n:'idle'+moving),cls==='iris'?[hero.parts.irisGun]:cls==='kiln'?[hero.parts.kilnFlame]:cls==='koa'?[hero.parts.koTail]:hero.parts[cls+'Wings'].children,raw)
    },
    cam(LK,dt){
      kitCam(S,LK,dt,C.shot||kiShot);
      const c=S.cine;if(!c||!c.cp)return;
      /* Keep foreground scenery out of the opening portrait, then reveal the arena. */
      c.near??=camera.near;
      const w=ease(clamp(c.t/.2))*(1-ease(clamp((c.t-.55)/.27)));
      const d=Math.hypot(camera.position.x-P.x,camera.position.y-1.6,camera.position.z-P.z);
      const near=h2Mix(c.near,Math.max(c.near,d-2.2),w);
      if(camera.near!==near){camera.near=near;camera.updateProjectionMatrix()}
    },
    reset(){endCine();under(false);if(cls==='iris')kiPipTick(0,false,0);if(C.reset)C.reset();S.act=S.cine=S.dash=S.camOut=null;S.swings=0}
  }
}
