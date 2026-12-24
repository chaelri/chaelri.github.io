'use strict';
/* Kiln, a walking foundry. Player, rival and remote replay share the same clock. */
const KILN_TIME={piston:[.54,.22],draft:[.68,.32],temper:[.62,.26],ultkiln:[2.12,1.12]};
const KILN_UPS=[
  ['kiln','draft','backdraft','pull foes in a wide cone toward you and briefly stun them',8,'M3 4l9 5 9-5M3 10l9 5 9-5M12 15v7m-4-4 4 4 4-4'],
  ['kiln','temper','temper','raise your shield to 24 and prime your next punch for a blast',11,'M12 2l9 4v6q-1 6-9 10Q4 18 3 12V6zM12 7v10M7 12h10']
];
const KILN_ULT={name:'Meltdown',title:'meltdown: detonate the furnace around you and knock foes away. every third punch blasts all around you',
  i:'<path d="M12 2Q13 8 7 12L5 8Q0 19 12 22Q24 20 19 9L16 12Z M12 13L9 18L12 21L15 18Z"/>'};
const KILN_KIT={basic:'piston',range:3,cycle:3,cd:.78,slots:['draft','temper'],aim:{draft:8,temper:3},reach:5.6,vig:'69,20,8',
  dmg:{piston:12,third:24,draft:18,ult:47},color:0xffb438,start:kilnStart,advance:kilnAdvance,shot:kilnShot};

function dressKiln(h){
  const list=[],g=h2Geo(),{neck,spine,hips,arms,elbows}=h.parts;
  h.hip0=hips.position.y;
  const iron=hlM('#554359','#190f21',.85),copper=hlM('#ff8250','#8e291e',1.1),
    brass=hlM('#ffdf86','#b85513',1.2),fire=hlM('#fff5bf','#ff7408',1.6);
  const put=(p,geo,m,pos,scale,rot,ink=.06)=>hlPut(list,p,geo,m,pos,rot,scale,ink);
  put(neck,gemGeo([[0,-.09],[.53,-.05],[.67,.18],[.67,.62],[.43,.89],[0,.94]],10),iron);
  put(neck,g.drum,copper,[0,.69,0],[.69,.16,.69]);
  put(neck,g.box,fire,[0,.41,.62],[1,.19,.1]);
  for(const x of [-.32,0,.32])put(neck,g.box,iron,[x,.41,.69],[.08,.29,.07]);
  put(neck,g.shard,brass,[0,.72,.7],[.17,.23,.08]);
  put(spine,g.drum,copper,[0,.21,0],[.57,.57,.47]);
  const core=h.parts.kilnCore=hlGroup(spine,[0,.24,.47]);
  put(core,g.drum,brass,[0,0,0],[.29,.13,.29],[Math.PI/2,0,0]);
  put(core,g.shard,fire,[0,0,.1],[.21,.21,.13]);
  for(const [i,s] of [-1,1].entries()){
    const stack=hlGroup(spine,[s*.53,.48,-.34],[0,0,-s*.36]);
    put(stack,g.drum,iron,[0,.47,0],[.2,1.1,.2]);
    put(stack,g.drum,brass,[0,1,0],[.25,.15,.25]);
    put(stack,g.drum,fire,[0,1.09,0],[.18,.04,.18]);
    put(arms[i],g.drum,copper,[s*.09,-.05,0],[.39,.34,.39]);
    put(elbows[i],g.drum,iron,[0,-.26,0],[.34,.65,.34]);
    for(const y of [-.06,-.48])put(elbows[i],g.drum,brass,[0,y,0],[.36,.1,.36]);
    put(elbows[i],g.drum,fire,[0,-.6,0],[.23,.07,.23]);
  }
  kilnPose(h,{k:'idle'});return list
}
function kilnPose(h,s){
  const {arms,elbows,spine,neck,air,kilnCore}=h.parts,t=s.t||0,k=s.k,ult=k==='ult',slam=ult||k==='piston'&&s.n===2;
  const at=KILN_TIME[ult?'ultkiln':k]?.[1]||1,w=ease(clamp(t/at)),hit=easeOut(clamp((t-at+.09)/.09))*(1-ease(clamp((t-at)/.3))),lift=w*(1-hit)*(t<at?1:0);
  const side=s.n===1?-1:1,breath=Math.sin((s.clock||0)*3);
  air.position.y=ult?.85*Math.sin(Math.PI*w):0;
  spine.rotation.set(.08+.42*hit-.26*lift,slam?0:side*(.38*lift-.46*hit),0);
  neck.rotation.set(-.08-.22*hit,-spine.rotation.y*.6,0);
  kilnCore.rotation.z=(s.clock||0)*(ult?7:1.4);
  kilnCore.scale.setScalar(1+.06*breath+.38*lift);
  for(const [i,d] of [-1,1].entries()){
    const punch=k==='piston'&&!slam&&side===d,open=k==='draft'?lift:k==='temper'?hit:0;
    arms[i].rotation.set(-.35+.04*breath-(slam?2.5*lift+.72*hit:punch?1.22*hit:open),0,d*(.36+.75*open+.34*lift));
    elbows[i].rotation.set(-.9+(punch?.83*hit:slam?.61*lift:0),0,0)
  }
}
function kilnStart(u,a){
  const ult=a.k==='ult';
  if(ult){u.inv=Math.max(u.inv||0,a.at+.2);if(u!==P)brTele(u.x,u.z,0,Math.PI,5.6,a.at,0xff8533)}
  if(!koVis(u))return;
  if(ult||a.k==='draft')ringFx(u.x,u.z,0xffb438,ult?5.6:8,.5,a.at,.88);
  if(ult)sfx('levelUp')
}
function kilnBurst(u,r,ult){
  const A=k2(),g=new THREE.Group();g.position.set(u.x,0,u.z);
  ringFx(u.x,u.z,0xff8533,.35,r,.38,1);ringFx(u.x,u.z,0xffefac,.25,r*.82,.28,.9);
  for(let i=0;i<12;i++){
    const a=i*Math.PI/6;
    kPart(g,A.spire,i%2?A.gold:A.mk(0xff6524,.92),[Math.sin(a)*r*.78,0,Math.cos(a)*r*.78],[.36*Math.cos(a),0,-.36*Math.sin(a)],[.38,ult?3.6:1.25,.38],.05)
  }
  kfx(g,.56,t=>{const q=clamp(t/.56),w=.38+.62*easeOut(q);g.scale.set(w,Math.max(.001,Math.sin(q*Math.PI)),w)})
}
function kilnAdvance(u,a){
  if(a.fired||a.t<a.at)return;
  a.fired=true;
  const me=u===P,state=me?KIT.kiln.S:u,vis=koVis(u),k=a.k,D=KILN_KIT.dmg;
  if(k==='temper'){
    state.swings=2;
    if(!u.net){u.guard=Math.max(u.guard||0,24);if(me)renderHp()}
    if(vis){ringFx(u.x,u.z,0xffda74,2.2,.45,.42,1);sfx('bmSwing')}
    return
  }
  const basic=k==='piston',blast=basic&&a.n===2,ult=k==='ult',pull=k==='draft',r=ult?5.6:pull?8:blast?3.8:3;
  if(basic)state.swings++;
  if(vis){
    if(blast||ult)kilnBurst(u,r,ult);
    else ringFx(u.x+Math.sin(a.face)*1.5,u.z+Math.cos(a.face)*1.5,0xffb438,.2,pull?2.3:1,.24,.9);
    sfx(ult||blast?'bmSlam':'bmSwing');
    if(me&&ult){kitFlash('#ffcc77',.28,240);shake=Math.max(shake,.7);hs(.08)}
  }
  const damage=blast?D.third:D[k];
  if(basic&&a.f?.isRock){if(me&&rocks.includes(a.f)&&Math.hypot(a.f.x-u.x,a.f.z-u.z)<r+1)hitRock(a.f,damage*2);return}
  for(const e of koPrey(u,u.x,u.z,r)){
    const face=kiAngle(u,e),d=Math.hypot(e.x-u.x,e.z-u.z);
    if(!ult&&!blast&&d>.9&&angDiff(face,a.face)>(pull?.86:1.16))continue;
    const tug=clamp((d-1.5)*8,0,42);
    koHit(u,e,damage,{basic,ult,kb:ult?13:pull?(e.net?-tug:0):2,stun:pull?.45:ult?.65:0});
    if(pull&&d>1.5&&!u.isPeer&&!e.net){
      const body=e.isMe?P:e;
      body.kx=-Math.sin(face)*tug;body.kz=-Math.cos(face)*tug
    }
  }
}
function kilnShot(c){
  const q=ease(clamp((c.t-.8)/.54));
  return{x:P.x,z:P.z,a:c.side??=kSide(c.face),d:8+9*q,h:1.6+10*q,y:1.5-q,fov:34+9*q,k:14}
}
