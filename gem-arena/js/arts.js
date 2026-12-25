'use strict';
/* ================= arts: a third skill and a second ultimate for every hero =================
   One description per move, used by you and by every rival: u is P or a rival, a is the move being played ({k,t,len,at,f,face,x,z}).
   Damage is written as the health it takes off a hero. L = the skill's level: from 5 and from 10 the move does more (up: the two lines the player reads).
   This file: the shared part. The moves themselves: js/arts-kit.js (skills) and js/arts-ult.js (ultimates). */
const AR_OF={sword:['counter','sunfall'],bow:['swallow','hawk'],support:['sundisc','court'],veya:['thornling','worldroot'],rook:['coil','thunderhead'],bram:['quakeleap','avalanche'],
  sable:['twin','deathmark'],koa:['bubble','maelstrom'],iris:['starburst','rainbow'],kiln:['furnace','eruption'],vex:['updraft','flock'],lumi:['thread','dawn']};
const ART={},AR={me:null,na:false,twins:new Map()};
const arCls=Object.fromEntries(Object.entries(AR_OF).flatMap(([c,l])=>l.map(k=>[k,c])));
function art(k,d){
  ART[k]=Object.assign(d,{k,cls:arCls[k],ult:AR_OF[arCls[k]][1]===k});CLS_ONLY[k]=d.cls;BR_ACT[k]=[d.len,d.at];
  BOT_MOVES[k]={start:(b,a)=>arStart(b,a,d),tick:(b,a,dt)=>{if(d.stand)b.face=a.face;d.tick&&d.tick(b,a,dt,arLv(b,k))},hit:(b,a)=>d.hit&&d.hit(b,a,arLv(b,k))}}
const arLv=(u,k)=>u===P?fgLv(G.cls,fgIdOf(G.cls,k)):u.isPeer?5:u.flv||1;
const arCol=c=>BR_HERO[c].gem.map(h=>parseInt(h.slice(1),16)),arHex=c=>arCol(c)[1],arClsOf=u=>u===P?G.cls:u.cls;
const arMats={},arMat=(c,i=1)=>arMats[c+i]||(arMats[c+i]=gemMat(BR_HERO[c].gem[i],BR_HERO[c].gem[Math.min(4,i+2)],1.2));
const arMine=u=>u===P||!!u.ally,arWarn=(u,x,z,r,life)=>brTele(x,z,0,Math.PI,r,life,arMine(u)?arHex(arClsOf(u)):0xff304d);
const arUp=u=>u===P?P.alive:brUp(u),arWho=u=>u===P?BR.me:u;

/* who is hit, and how */
const arPrey=(u,x,z,r)=>koPrey(u,x,z,r);
function arHit(u,e,n,{x=u.x,z=u.z,kb=2,stun=0,k,echo}={}){
  const a=ART[k];
  if(u===P){hitEnemy(e,1,{x,z,kb,el:'gem',kind:'skill',fix:n,art:k,ult:a&&a.ult,echo});if(stun&&rkLive(e)&&!(G.mode==='royale'&&e.isBot&&brInvul(e)))e.stun=Math.max(e.stun||0,stun)}
  else{brStrike(u,e,brDmg(u,n*FG_DMG[u.flv||1]),x,z,u.el);if(!u.isPeer&&brUp(e)&&(e.isMe||e.isBot)){if(stun)brStunned(e,stun);if(Math.abs(kb)>4)brShove(e,Math.atan2(e.x-x,e.z-z)+(kb<0?Math.PI:0),Math.abs(kb))}}}
const arArea=(u,x,z,r,n,o)=>{const l=arPrey(u,x,z,r);for(const e of l)arHit(u,e,n,{x,z,...o});return l};
const arSlow=(u,e,s=1.4)=>{if(!u.isPeer&&!e.isBox)brHuntPut(e,0,s,0)},arBurn=(u,e)=>{if(!u.isPeer&&!e.isBox)brHuntPut(e,BRH.burnDmg,0,0)};
/* drag somebody toward a spot. The other phone's hero cannot be moved from here, hits with a negative kb do that */
function arPull(u,e,x,z,v,dt){if(u.isPeer||e.net||e.isBox||e.isGuardian||e.boss||!brUp(e.isMe?BR.me:e))return;const o=e.isMe?P:e,dx=x-o.x,dz=z-o.z,d=Math.hypot(dx,dz);if(d<.35)return;const s=Math.min(d,v*dt),nx=o.x+dx/d*s,nz=o.z+dz/d*s;if(!brBad(nx,nz,.5)){o.x=nx;o.z=nz}}
const arGuard=(u,n)=>{if(u.net)return;if(u===P){P.guard=Math.min(70,(P.guard||0)+n);renderHp()}else u.guard=Math.min(70,(u.guard||0)+n);if(koVis(u))brShell(u===P?BR.me:u,0x7fdcff,1.6,1.1,.35,.9)};
const arNear=(u,x,z,r,not)=>arPrey(u,x,z,r).filter(e=>!not||!not.has(e)).sort((p,q)=>(q.isBot||q.isMe?1:0)-(p.isBot||p.isMe?1:0)||Math.hypot(p.x-x,p.z-z)-Math.hypot(q.x-x,q.z-z))[0]||null;
/* the spot a move is aimed at: the target if there is one, never through a wall */
function arAim(u,a,max,dflt=max*.7){const f=a.f&&arUp(a.f.isMe?P:a.f)?a.f:null,d=f?Math.min(max,Math.hypot(f.x-u.x,f.z-u.z)):dflt,e=u===P?kitWallEnd(u.x,u.z,a.face,d,20):brPath2(u,a.face,d,20);return f&&Math.hypot(f.x-u.x,f.z-u.z)<=max&&brClear(u.x,u.z,f.x,f.z)?{x:f.x,z:f.z}:e}
const arFace=(u,f)=>f?Math.atan2(f.x-u.x,f.z-u.z):u===P?P.face:u.face;

/* a thing that lives on its own for a while. fn(t,dt,g) -> true when it is over */
function arLive(u,life,fn,g=new THREE.Group()){return koLive(g,(t,dt)=>{if(G.title||!BR.on)return true;return fn(t,dt,g)||t>=life})}
const arShow=(g,x,z)=>{g.visible=Math.hypot(x-camT.x,z-camT.z)<30};
const arGone=(g,k)=>g.scale.setScalar(Math.max(.001,1-k));
/* a bolt that flies straight. o: x,z,ang,sp,far,r (reach),n (damage),mesh,pierce,hit(e),end(x,z) */
function arBolt(u,k,o){
  const g=o.mesh,took=new Set(),s=Math.sin(o.ang),c=Math.cos(o.ang),y=o.y||1.15;let x=o.x??u.x+s*.7,z=o.z??u.z+c*.7,go=0,tr=0;g.rotation.y=o.ang;
  arLive(u,4,(t,dt)=>{const st=o.sp*dt;x+=s*st;z+=c*st;go+=st;g.position.set(x,y,z);arShow(g,x,z);if(o.spin)g.rotation.z+=dt*o.spin;
    if((tr-=dt)<=0&&g.visible){tr=.035;trail(x,y,z,o.tr||'gem',.24,o.trs||.9)}
    for(const e of arPrey(u,x,z,o.r||.55)){if(took.has(e))continue;took.add(e);arHit(u,e,o.n,{x:x-s,z:z-c,kb:o.kb??3,stun:o.stun,k});o.hit&&o.hit(e);if(brNear(e.x,e.z))sfx('arrowHit');if(!o.pierce){o.end&&o.end(x,z);return true}}
    if(go>=o.far||brInWall(x,z,.1)||Math.max(Math.abs(x),Math.abs(z))>BR_ARENA+1){o.end&&o.end(x,z);return true}},g)}
/* something that hunts: flies from foe to foe, as many visits as it has. step(e,i) on each */
function arHunter(u,k,o){
  const g=o.mesh,seen=[];let x=o.x??u.x,z=o.z??u.z,i=0,to=null,q=0,x0=x,z0=z,y0=o.y0||1.4,wait=o.wait||0;
  const pick=()=>{let l=arPrey(u,x,z,o.r).filter(e=>!e.isBox);if(!l.length)l=arPrey(u,u.x,u.z,o.r).filter(e=>!e.isBox);if(!l.length)return null;l.sort((a,b)=>seen.filter(s=>s===a).length-seen.filter(s=>s===b).length||(b.isBot||b.isMe?1:0)-(a.isBot||a.isMe?1:0)||Math.hypot(a.x-x,a.z-z)-Math.hypot(b.x-x,b.z-z));return l[0]};
  arLive(u,o.life||8,(t,dt)=>{if(t<wait){g.visible=false;return}if(!arUp(u))return true;arShow(g,x,z);
    if(!to){if(i>=o.n){if(o.home){to=u;x0=x;z0=z;q=0}else return true}else{to=pick();x0=x;z0=z;q=0;if(!to){if(o.home){to=u;i=o.n}else if(t>wait+2.5)return true;else{x+=(u.x-x)*Math.min(1,dt*3);z+=(u.z-z)*Math.min(1,dt*3);g.position.set(x,(o.y||1.3)+3,z);g.rotation.y+=dt*3;o.flap&&o.flap(g,t);return}}else seen.push(to)}}
    const d=Math.max(1,Math.hypot(to.x-x0,to.z-z0));q+=dt*o.sp/d;const w=Math.min(1,q),a=Math.atan2(to.x-x0,to.z-z0),b=Math.sin(w*Math.PI)*(o.bow||0)*(i%2?1:-1);x=x0+(to.x-x0)*w+Math.cos(a)*b;z=z0+(to.z-z0)*w-Math.sin(a)*b;
    g.position.set(x,(o.y||1.3)+Math.sin(w*Math.PI)*(o.arc||0)+(i?0:(y0-(o.y||1.3))*(1-w)),z);if(o.spin)g.rotation.y+=dt*o.spin;else g.rotation.y=a;o.flap&&o.flap(g,t);if(Math.random()<.6&&g.visible)trail(x,g.position.y,z,o.tr||'gem',.26,1);
    if(w>=1){const e=to;to=null;if(e===u){o.home(u);return true}if(arUp(e.isMe?P:e))o.step(e,i,x0,z0);i++}},g)}

/* ---- shapes ---- */
const arShard=(c,i,s,ink=0)=>{const g=new THREE.Group();kPart(g,k2().shard,arMat(c,i),[0,0,0],[0,0,0],s,ink);return g};
const arFlat=(u,r,op=.2)=>{const A=k2(),g=new THREE.Group(),c=arMine(u)?arHex(arClsOf(u)):0xff4a66;g.disc=kFloor(g,A.disc,A.mkFlat(c,op),.05,r);g.rim=kFloor(g,A.ring,A.mk(c,.85),.07,r);return g};
function arBurst(c,x,z,n,sp,s=1){if(!brNear(x,z))return;const h=BR_HERO[c].gem;for(let i=0;i<n;i++){const a=i/n*6.28+rnd(-.2,.2);iceShard(x+Math.cos(a)*.4,rnd(.3,1),z+Math.sin(a)*.4,[h[1],h[3]],rnd(.7,1.4)*s,Math.cos(a)*sp,rnd(3,6),Math.sin(a)*sp,rnd(.6,1.05))}}
function arSpire(c,x,z,h,r,life,i=1,tilt=.25){
  const g=new THREE.Group(),m=kPart(g,k2().spire,arMat(c,i),[0,0,0],[rnd(-tilt,tilt),rnd(0,6),rnd(-tilt,tilt)],[r,h,r],.03);m.castShadow=true;g.position.set(x,0,z);
  kfx(g,life,t=>{const up=easeOut(clamp(t/.14)),dn=clamp((t-life+.3)/.3);m.scale.y=Math.max(.01,h*up*(1-dn));g.visible=Math.hypot(x-camT.x,z-camT.z)<30});return g}
const arBoom=(u,x,z,r,big)=>{const c=arHex(arClsOf(u));if(!brNear(x,z))return;ringFx(x,z,c,.4,r*1.15,.42,.95);ringFx(x,z,0xffffff,.3,r*.75,.3,.8);brGlow(x,z,c,r*1.6,.4,1);shake=Math.max(shake,(u===P?.32:.16)*(big?1.5:1));sfx(big?'boom':'slam');if(big&&u===P)hs(.07)};

/* ---- playing a move ---- */
function arStart(u,a,d){
  a.x0=u.x;a.z0=u.z;const vis=koVis(u);if(d.ult&&vis){sfx('levelUp');ringFx(u.x,u.z,arHex(d.cls),.4,3.4,.5,.95);brShell(arWho(u),arHex(d.cls),.8,2.1,.5,.9)}
  d.start&&d.start(u,a,arLv(u,d.k))}
function arCast(k){
  const d=ART[k];if(!P.alive||G.title||G.paused||!BR.on||heroLocked())return;
  if(k==='twin'&&AR.twins.get(P)){arSwap(P);return}
  if(d.ult?P.charge<1:(P.acd[k]||0)>0)return;
  if(P.roll>0||AR.me||skBusy()||kitBusy()||SOL.action&&SOL.action.kind!=='basic'||RK.dash||RK.cine||VY.cine||WS.cine||KA.ult){P.qk=d.ult?'ULT':k;return}
  const f=kTarget(d.reach),face=f?arFace(P,f):P.face;if(d.ult)P.charge=0;else kitCD(k,d.cd*CDM());
  P.face=face;P.atkT=-1;const a=AR.me={k,t:0,len:d.len,at:d.at,f,face,hit:false};brOpen(BR.me,Math.min(d.len,3)+.5);if(d.stand)P.lockT=Math.max(P.lockT||0,d.len);
  if(!G.noAttack){G.noAttack=true;AR.na=true}
  if(MP.on)netSend({a:[DUO.my,k,f?duoId(f):0,R2(face),0,Math.round(netNow())]});
  arStart(P,a,d);arMeTick(0)}
function arEnd(){AR.me=null;if(AR.na){AR.na=false;G.noAttack=BR.hold>0||BR.over}}
function arMeTick(dt){
  const a=AR.me;if(!a)return;const d=ART[a.k];if(!P.alive||!BR.on||G.title||BR.over){arEnd();return}
  a.t+=dt;if(d.stand)P.face=a.face;d.tick&&d.tick(P,a,dt,arLv(P,a.k));
  if(!a.hit&&a.t>=a.at){a.hit=true;d.hit&&d.hit(P,a,arLv(P,a.k))}
  if(a.t>=a.len&&AR.me===a)arEnd()}

/* the body while a move plays: mixed over whatever pose the hero already has. q: A/B arms [x,z], E elbows, s spine [x,y], l legs, k knees, y height, spin, hd crouch */
function arPose(u,h,air,g,face){
  const a=u===P?AR.me:u.act,d=a&&ART[a.k];if(!d||!d.pose)return;const q=d.pose(a.t,a,u),w=clamp(a.t/.07)*clamp((a.len-a.t)/.12),L=(o,k,v)=>{if(v!==undefined)o[k]+=(v-o[k])*w};
  [q.A,q.B].forEach((p,i)=>{const o=h.arms[i];if(!p||!o)return;L(o.rotation,'x',p[0]);L(o.rotation,'z',p[1]*o.userData.s)});(q.E||[]).forEach((v,i)=>h.elbows[i]&&L(h.elbows[i].rotation,'x',v));
  if(q.s){L(h.spine.rotation,'x',q.s[0]);L(h.spine.rotation,'y',q.s[1]||0)}(q.l||[]).forEach((v,i)=>L(h.legs[i].rotation,'x',v));(q.k||[]).forEach((v,i)=>h.knees[i]&&L(h.knees[i].rotation,'x',v));
  if(q.y!==undefined)L(h.air.position,'y',q.y);if(q.flip!==undefined&&h.flip)h.flip.rotation.x=q.flip;if(q.spin)g.rotation.y=face+q.spin}
/* three shapes most moves share: a throw, both arms up then down, a planted stance */
const AP={
  throw:(t,a)=>{const k=clamp(t/a.at),o=easeOut(clamp((t-a.at)/.14));return o?{A:[-2.5+2.3*o,.3],B:[.5,.35],E:[-.3,-.5],s:[.05+.3*o,.5-1.1*o],l:[-.4,.35],k:[.3,.2]}:{A:[-.6-1.9*k,.3+.4*k],B:[-.9*k,.3],E:[-1.1*k,-.6],s:[-.12*k,.5*k],l:[-.15,.2],k:[.2,.2]}},
  slam:(t,a)=>{const k=ease(clamp(t/a.at)),o=easeOut(clamp((t-a.at)/.1));return{A:[-2.9*k+2.4*o,.25],B:[-2.9*k+2.4*o,.25],E:[-.5*k,-.5*k],s:[-.22*k+.62*o,0],l:[-.3*o,.25*o],k:[.55*o,.45*o],y:.35*Math.sin(k*Math.PI)*(1-o)}},
  raise:(t,a)=>{const k=easeOut(clamp(t/a.at));return{A:[-2.75*k,.45*k],B:[-2.75*k,.45*k],E:[-.15,-.15],s:[-.16*k,0]}}};

/* ---- wired in ---- */
{const c=castActive;castActive=function(k){if(ART[k]){arCast(k);return}if(AR.me){if(!heroLocked()&&P.alive&&P.slots.includes(k))P.qk=k;return}return c.apply(this,arguments)}}
{const n=tryNova;tryNova=function(){if(AR.me){if(P.charge>=1)P.qk='ULT';return}if(G.mode==='royale'&&BR.on&&BR_KEYS.includes(G.cls)&&fgUlt(G.cls)==='u2'){if(BR.hold>0||BR.over||brHeldBy(BR.me))return;arCast(AR_OF[G.cls][1]);return}return n.apply(this,arguments)}}
{const k=kitTick;kitTick=function(dt,raw,t){k(dt,raw,t);if(BR.on&&!G.title&&!G.paused){arMeTick(dt);fgTick()}else{if(AR.me)arEnd();fgTick()}}}
{const r=kitReset;kitReset=function(){AR.me=null;AR.na=false;AR.twins.clear();r()}}
{const d=brDraw;brDraw=function(b,raw,moving){d(b,raw,moving);if(b.act&&ART[b.act.k])arPose(b,b.ch.parts,null,b.ch.g,b.face)}}
{const s=setNovaIcon;setNovaIcon=function(cls){s(cls);if(G.mode!=='royale'||!AR_OF[cls]||!BR.on||fgUlt(cls)!=='u2')return;const d=ART[AR_OF[cls][1]],n=$('nova');n.querySelector('svg:not(.gem)').innerHTML=d.i;n.setAttribute('aria-label',d.name);n.title=`${d.name}: ${d.info}`}}
{const e=brEquip;brEquip=function(cls){if(AR.me)arEnd();e.apply(this,arguments);Object.assign(FG,{cur:P.slots[0],acd:{},chg:0,pre:G.runId})}}
/* rivals: some of them bring the third skill (in the place of one of the other two) or the second ultimate */
{const s=brSpawnBot;brSpawnBot=function(cls){const b=s.apply(this,arguments);b.flv=clamp(fgRivalLv()+(fgEven()?0:Math.floor(rnd(-1,2))),1,FG_MAX);const d=AR_OF[cls];if(d&&!(typeof SKR!=='undefined'&&SKR.on)&&AR.kits!==false){if(Math.random()<.45)b.arS=Math.random()<.5?0:1;b.arU=Math.random()<.45}return b}}
const AR_SLOT={rally:'flag',pull:'aegis'};
{const f=brAct;brAct=function(b,k,g){
  if(!b.net&&!b.isPeer){const c=AR_OF[b.cls];if(k==='ult'){if(b.arU){k=c[1];b.ult=0}}else if(b.arS!==undefined&&BASE_SLOTS[b.cls][b.arS]===(AR_SLOT[k]||k))k=c[0]}
  f(b,k,g)}}
/* the stance and the boulder take hits; see counter and avalanche */
const arTake=(a,n)=>a&&a.k==='counter'?n*.15:a&&a.k==='avalanche'?n*.5:n;
{const t=brTough;brTough=function(e,n){n=t(e,n);return e.act&&ART[e.act.k]?Math.max(n>0?1:0,Math.round(arTake(e.act,n))):n}}
{const h=brHurtMe;brHurtMe=function(dmg,b,x,z,el){if(AR.me&&P.alive&&AR.me.k==='counter'&&!AR.me.out&&dmg>0){const l=arLv(P,'counter');AR.me.by=b&&(b.x!==undefined)?b:AR.me.by;AR.me.was=true;sfx('bmBlock');ringFx(P.x,P.z,0xffd0a0,.5,1.9,.25,.95);if(l<5&&AR.me.held)dmg*=.15;else{AR.me.held=true;return}}
  return h(AR.me?Math.max(1,Math.round(arTake(AR.me,dmg))):dmg,b,x,z,el)}}
/* auto play and the test bots press the new ones too */
{const f=royaleAuto;royaleAuto=function(dt){const r=f(dt);if(BR.on&&BR.auto&&!MP.on&&P.alive&&!BR.over&&BR.hold<=0&&!AR.me)for(const k of P.slots){const d=ART[k];if(d&&!(P.acd[k]>0)&&!AR.twins.get(P)&&kTarget(d.reach*.85)){castActive(k);break}}return r}}
