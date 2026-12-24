'use strict';
/* Vex hunts along a line. Lumi's bell reaches both sides of a fight. */
const VL_TIME={talon:[.38,.14],stoop:[.56,.12],quill:[.44,.16],ultvex:[1.85,.94],
  mote:[.53,.2],chime:[.65,.27],gust:[.54,.2],ultlumi:[2.05,1.05]};
const VL_UPS=[
  ['vex','stoop','stoop','dash through enemies. consume a feather mark for extra damage',7,'M3 6l9 6-9 6M11 6l9 6-9 6'],
  ['vex','quill','red quill','throw a feather that marks the first foe for 5 seconds',8,'M3 21L17 7M7 17l1-8 7-6 6 1-1 7-6 5Z'],
  ['lumi','chime','chime','heal yourself and nearby allies for 16% of maximum health',10,'M9 3h6v6h6v6h-6v6H9v-6H3V9h6Z'],
  ['lumi','gust','wingbeat','sweep a cone of wind forward, pushing enemies away and stunning them briefly',8,'M3 7h12a3 3 0 1 0-3-3M2 12h17a2 2 0 1 0-2-2M4 17h10a3 3 0 1 1-3 3']
];
const VL_ULT={
  vex:{name:'Skyfall',title:'skyfall: dive down a line. marked targets take extra damage. basic strikes hit harder below 35% health',
    i:'<path d="M12 21 2 5l8 4 2-6 2 6 8-4-10 16ZM12 12v9"/>'},
  lumi:{name:'Moonrise',title:'moonrise: shield nearby allies and burst enemies with light. every third mote that lands heals your group',
    i:'<path d="M18 3a9 9 0 1 0 3 14A10 10 0 0 1 18 3ZM7 7v8M3 11h8"/>'}
};
const VEX_KIT={basic:'talon',range:2.8,cycle:2,cd:.45,slots:['stoop','quill'],aim:{stoop:8,quill:10},reach:10,vig:'66,8,35',
  dmg:{talon:12,quill:15,stoop:19,mark:20,ult:45},color:0xff4268,start:vexStart,advance:vexAdvance,shot:vexShot};
const LUMI_KIT={basic:'mote',range:8.5,cycle:3,cd:.68,slots:['chime','gust'],aim:{chime:8,gust:6},reach:8,vig:'9,54,57',
  dmg:{mote:13,gust:20,ult:35},color:0x88ffcd,start:lumiStart,advance:lumiAdvance,shot:lumiShot};

function dressWing(h,cls){
  const vex=cls==='vex',list=[],g=h2Geo(),{neck,spine,hips,arms,elbows}=h.parts;
  h.hip0=hips.position.y;
  const ink=hlM('#423350','#160f27',.85),gold=hlM('#fff1a2','#b5681c',1.15),
    main=vex?hlM('#ff4773','#861033',1.2):hlM('#6effc2','#07665d',1.2),
    pale=hlM('#fff8e8','#a8b8ce',1.05),glow=vex?hlM('#ffb487','#ff124c',1.3):hlM('#fffab9','#98ffce',1.4);
  const put=(p,geo,m,pos,scale,rot,edge=.06)=>hlPut(list,p,geo,m,pos,rot,scale,edge);
  const wings=h.parts[cls+'Wings']=hlGroup(spine,[0,.39,-.32]);
  put(neck,gemGeo([[0,-.08],[.48,-.02],[.61,.25],[.59,.57],[.4,.8],[0,.91]],10),vex?ink:pale);
  put(neck,g.box,ink,[0,.37,.51],[.91,.32,.18]);
  put(spine,g.drum,main,[0,.44,0],[.48,.17,.45]);
  put(spine,g.shard,gold,[0,.34,.46],[.14,.19,.09]);
  for(const [i,d] of [-1,1].entries()){
    put(neck,g.shard,glow,[d*.21,.39,.63],[.145,.064,.047],[0,0,d*(vex?.46:.12)],0);
    put(arms[i],g.drum,vex?ink:main,[0,-.09,0],[.23,.24,.23]);
    put(elbows[i],g.drum,gold,[0,-.25,0],[.16,.12,.16]);
    const wing=hlGroup(wings,[d*.24,0,0]);
    if(vex){
      for(let j=0;j<3;j++){
        put(wing,g.shard,j===1?main:ink,[d*(.39-j*.08),.28-j*.22,-.21],[.165,.67-j*.06,.11],[-.55,0,-d*(.97+j*.2)]);
        put(neck,g.shard,j===2?gold:main,[d*(.44+j*.06),.59-j*.095,.34-j*.13],[.14,.48-j*.055,.14],[-.8,0,-d*.96])
      }
      put(elbows[i],g.shard,pale,[d*.13,-.52,.29],[.1,.15,.61],[.38,0,d*.22]);
    }else{
      put(wing,g.shard,main,[d*.49,.27,0],[.41,.91,.13],[0,0,-d*.79]);
      put(wing,g.shard,glow,[d*.56,.35,.1],[.21,.52,.06],[0,0,-d*.79]);
      put(wing,g.shard,pale,[d*.46,-.34,0],[.31,.57,.13],[0,0,d*.89]);
      put(neck,g.drum,ink,[d*.34,.87,0],[.034,.6,.034],[0,0,-d*.55]);
      put(neck,g.shard,gold,[d*.5,1.14,0],[.115,.15,.115]);
      put(neck,g.shard,main,[d*.45,.32,.39],[.17,.34,.16],[0,0,d*.32])
    }
  }
  if(vex){
    put(neck,g.shard,gold,[0,.26,.67],[.18,.22,.27],[.44,0,0]);
    put(neck,g.shard,main,[0,.84,-.22],[.22,.24,.67],[.37,0,0])
  }else{
    put(neck,g.shard,gold,[0,.67,.56],[.13,.18,.09]);
    const bell=hlGroup(elbows[1],[0,-.37,0]);
    put(bell,g.drum,ink,[0,0,.13],[.055,1.23,.055],[Math.PI/2,0,0]);
    put(bell,gemGeo([[0,-.24],[.32,-.21],[.22,.07],[.14,.18],[0,.2]],8),gold,[0,0,.72],[1,1,1],[Math.PI/2,0,0]);
    put(bell,g.shard,glow,[0,0,.97],[.13,.13,.18])
  }
  wingPose(h,{k:'idle'},cls);return list
}
function wingPose(h,s,cls){
  const vex=cls==='vex',t=s.t||0,k=s.k,ult=k==='ult',clock=s.clock||0,at=VL_TIME[ult?'ult'+cls:k]?.[1]||1;
  const rise=ease(clamp(t/at)),hit=easeOut(clamp((t-at+.1)/.1))*(1-ease(clamp((t-at)/.32))),wind=rise*(1-hit)*(t<at?1:0);
  const {spine,neck,arms,elbows,air}=h.parts,wings=h.parts[cls+'Wings'],side=s.n?-1:1;
  air.position.y=ult?(vex?2.8:1.15)*Math.sin(Math.PI*clamp(t/(vex?at+.32:1.95))):vex?0:.085+.08*Math.sin(clock*3);
  spine.rotation.set(vex?.16+.65*hit:.04-.15*wind,vex?side*(.5*wind-.52*hit):.14*hit,0);
  neck.rotation.set(-spine.rotation.x*.65,-spine.rotation.y*.6,0);
  for(const [i,d] of [-1,1].entries()){
    const strike=vex?(d===side||ult||k==='stoop'):i===1;
    wings.children[i].rotation.y=d*(.38+.28*Math.sin(clock*(vex?3:6))+.72*hit-.5*wind);
    arms[i].rotation.set(-.34-(strike?1.12*hit:0)-(ult||k==='chime'?1.8*wind:0),0,d*(.28+.72*wind+.24*hit));
    elbows[i].rotation.set(vex?-.48-.43*wind:-.91+.5*hit,0,0)
  }
}
/* One sweep per foe, even if a frame skips the middle of a dash. */
function wingRay(u,f,color,w=.17){
  const d=Math.hypot(f.x-u.x,f.z-u.z);
  kStreak((u.x+f.x)/2,(u.z+f.z)/2,kiAngle(u,f),d,w,.29,1.16,color);
  ringFx(f.x,f.z,color,.18,.86,.26,.9)
}
function vexStart(u,a){
  const ult=a.k==='ult',me=u===P;
  if(!ult&&a.k!=='stoop')return;
  const d=ult?10:Math.min(8,a.f?Math.hypot(a.f.x-u.x,a.f.z-u.z)+1.3:8);
  a.from={x:u.x,z:u.z};a.to=me?kitWallEnd(u.x,u.z,a.face,d,40):brPath2(u,a.face,d,40);
  a.distance=Math.hypot(a.to.x-u.x,a.to.z-u.z);a.took=new Set();
  if(me&&!ult)KIT.vex.S.dash=a;
  if(ult)u.inv=Math.max(u.inv||0,a.at+.32);
  if(!me)brTeleLane(u.x,u.z,a.face,a.distance,a.at,ult?1.48:.86);
  if(koVis(u)){sfx(ult?'sbUltRise':'sbStep');if(ult)ringFx(u.x,u.z,0xff4268,.2,3,.75,.9)}
}
function vexMark(u,e){
  const mark=e.vexMark={by:u,until:G.time+5};
  if(!koVis(u))return;
  const A=k2(),g=new THREE.Group();
  for(const d of [-1,1])kPart(g,A.shard,A.red,[d*.13,0,0],[0,0,-d*.58],[.09,.29,.09],.04);
  kfx(g,5,t=>{g.visible=e.vexMark===mark&&brUp(e)&&(!e.g||e.g.visible)&&G.time<mark.until;
    g.position.set(e.x,3.17+.1*Math.sin(t*6),e.z);g.quaternion.copy(camera.quaternion)})
}
function vexAdvance(u,a){
  const me=u===P,vis=koVis(u),D=VEX_KIT.dmg,k=a.k,ult=k==='ult',basic=k==='talon';
  if(a.fired)return;
  if(a.t<a.at){
    if(basic&&a.f)a.face=kiAngle(u,a.f);
    u.face=a.face;return
  }
  if(a.to){
    const q=easeOut(clamp((a.t-a.at)/.28)),r=ult?1.48:.86;
    if(!a.trail&&vis){a.trail=true;wingRay(a.from,a.to,0xff4268,ult?1.35:.56);sfx(ult?'sbUltBurst':'sbStab')}
    if(!u.net){u.x=h2Mix(a.from.x,a.to.x,q);u.z=h2Mix(a.from.z,a.to.z,q);if(G.mode==='royale')royaleCollide(u,.55)}
    const sn=Math.sin(a.face),cs=Math.cos(a.face);
    for(const e of koPrey(u,a.from.x,a.from.z,a.distance+r)){
      const x=e.x-a.from.x,z=e.z-a.from.z,d=x*sn+z*cs;
      if(a.took.has(e)||d<-.4||d>a.distance*q+.55||Math.abs(x*cs-z*sn)>r+.3)continue;
      a.took.add(e);const marked=e.vexMark?.by===u&&e.vexMark.until>G.time;
      if(marked)e.vexMark=null;
      koHit(u,e,D[ult?'ult':'stoop']+(marked?D.mark:0),{ult,kb:ult?6:1});
      if(vis){ringFx(e.x,e.z,marked?0xffdc75:0xff4268,.2,marked?2.6:1.5,.33,1);if(me)shake=Math.max(shake,ult?.5:.15)}
    }
    a.fired=q>=1;return
  }
  a.fired=true;
  if(basic)(me?KIT.vex.S:u).swings++;
  if(basic&&a.f?.isRock){if(me&&rocks.includes(a.f)&&Math.hypot(a.f.x-u.x,a.f.z-u.z)<3.8)hitRock(a.f,D.talon*2);return}
  const foes=koPrey(u,u.x,u.z,basic?2.8:10).filter(e=>{
    const angle=angDiff(a.face,kiAngle(u,e));
    return basic?angle<1.2:angle<1.57&&Math.sin(angle)*Math.hypot(e.x-u.x,e.z-u.z)<.76
  }).sort((a,b)=>Math.hypot(a.x-u.x,a.z-u.z)-Math.hypot(b.x-u.x,b.z-u.z));
  const e=foes[0];
  if(vis){
    if(basic)slashFx(false,a.n?.55:-.55,1.05,a.n?1:-1,{ang:a.face,x:u.x,z:u.z,y:1.1,mat:k2().red,hex:0xff4268,el:'gem',life:.23,rev:.06});
    else{const d=kiLane(u,a.face,10);wingRay(u,e||{x:u.x+Math.sin(a.face)*d,z:u.z+Math.cos(a.face)*d},0xff4268,.3)}
    sfx(basic?'sbFang':'sbStab')
  }
  if(!e)return;
  koHit(u,e,basic?D.talon*(e.hp<e.max*.35?1.45:1):D.quill,{basic,kb:1});
  if(!basic&&brUp(e))vexMark(u,e)
}
function vexShot(c){
  const q=ease(clamp((c.t-.45)/.56)),d=c.distance*.5*q;
  return{x:c.from.x+Math.sin(c.face)*d,z:c.from.z+Math.cos(c.face)*d,a:c.side??=kSide(c.face),d:8+9*q,h:2+7*q,y:1.6+1.6*Math.sin(q*Math.PI),fov:32+9*q,k:15}
}

/* Each device applies the pulse to the heroes it owns. */
function lumiFriends(u,r){
  if(G.mode!=='royale')return [u];
  const from=u===P?BR.me:u;
  return [P,...BR.bots].filter(f=>{
    const b=f===P?BR.me:f;
    return brUp(b)&&(b===from||brMate(from,b)||from.isMe&&b.ally||b.isMe&&from.ally||from.ally&&b.ally)
      &&Math.hypot(f.x-u.x,f.z-u.z)<=r&&brClear(u.x,u.z,f.x,f.z)
  })
}
function lumiPulse(u,r,heal,shield){
  for(const f of lumiFriends(u,r)){
    if(!f.net){
      if(heal){
        if(f===P){P.hp=Math.min(P.max,P.hp+Math.round(P.max*heal*vyHealMult(P)))}
        else brMend(f,heal)
      }
      if(shield)f.guard=Math.max(f.guard||0,shield);
      if(f===P)renderHp()
    }
    if(koVis(f)){solPulse(f.x,f.z,shield?0xffe398:0x88ffcd);if(f!==u)wingRay(u,f,0x88ffcd)}
  }
}
function lumiStart(u,a){
  if(a.k!=='ult')return;
  u.inv=Math.max(u.inv||0,a.at+.2);
  if(u!==P)brTele(u.x,u.z,0,Math.PI,8,a.at,0x88ffcd);
  if(!koVis(u))return;
  const g=new THREE.Group(),A=k2();
  for(let i=0;i<8;i++){const b=i*Math.PI/4;kPart(g,A.shard,i%2?A.gold:kiM().mint,[Math.sin(b)*2.3,0,Math.cos(b)*2.3],[0,b,0],[.17,.57,.17],.055)}
  kfx(g,1.6,t=>{const q=clamp(t/a.at),p=clamp((t-a.at)/.55);g.position.set(u.x,1+2.4*q-2.8*p,u.z);g.rotation.y=t*3;g.scale.set(1+2.4*p,1-p+.001,1+2.4*p)});
  sfx('levelUp')
}
function lumiAdvance(u,a){
  const me=u===P,vis=koVis(u),D=LUMI_KIT.dmg,k=a.k,ult=k==='ult',basic=k==='mote';
  if(a.fired||a.t<a.at)return;
  a.fired=true;
  if(basic){
    const f=a.f;
    if(!f||Math.hypot(f.x-u.x,f.z-u.z)>9.1)return;
    if(f.isRock){if(me&&rocks.includes(f))hitRock(f,D.mote*2);return}
    if(!koPrey(u,u.x,u.z,8.5).includes(f))return;
    (me?KIT.lumi.S:u).swings++;
    if(vis){wingRay(u,f,0x88ffcd,a.n===2?.4:.17);sfx('spark')}
    koHit(u,f,D.mote,{basic:true,kb:1});
    if(a.n===2)lumiPulse(u,8,.035,0);
    return
  }
  if(k==='chime'||ult){
    lumiPulse(u,8,ult?0:.16,ult?27:0);
    if(vis){ringFx(u.x,u.z,0x88ffcd,.25,8,.55,.95);sfx('heal')}
    if(!ult)return
  }
  for(const e of koPrey(u,u.x,u.z,ult?8:6)){
    if(!ult&&angDiff(a.face,kiAngle(u,e))>1.12)continue;
    koHit(u,e,D[k],{ult,kb:ult?3:18,stun:ult?0:.45});
    if(vis)wingRay(u,e,ult?0xffe398:0x88ffcd,.38)
  }
  if(vis){
    if(ult){ringFx(u.x,u.z,0xffe398,.5,8,.46,1);if(me)kitFlash('#dffff1',.26,230)}
    else{slashFx(false,.05,1.9,1,{ang:a.face,x:u.x,z:u.z,y:1.1,mat:kiM().mint,hex:0x88ffcd,el:'gem',life:.4,rev:.09});sfx('swing')}
  }
}
function lumiShot(c){
  const q=ease(clamp((c.t-.5)/.77));
  return{x:P.x,z:P.z,a:c.side??=kSide(c.face),d:8+12*q,h:1.9+13*q,y:2-q,fov:35+9*q,k:12}
}
