'use strict';
/* ================= two players =================
   Each phone runs its own hero completely, so moving and hitting never wait for the network. One phone (the host) also runs the bots, monsters, loot and zone.
   Everybody that lives on the other phone is a "net" fighter here: same body and same moves as a rival (royale-bots.js, royale-kits.js), but its place comes from the link.
   Who decides what:
     your hero's hits        your phone, sent to whoever owns the target. They still dodge: a roll or an ultimate on their phone wins
     a bot's hits on you     your phone, from the same attack played here, so what you see on the floor is what hits you
     health of a fighter     the phone that owns it
   js/net.js carries the messages. */
const DUO_NAMES=['charlie','karla'],DUO_MODES={duel:'1 v 1',ffa:'free for all',team:'team up',duos:'duos',trios:'trios'};
const DUO={my:1,its:2,nid:10,ents:new Map(),q:[],their:{},ready:false,score:[0,0],T:{},ck:null,fast:0,world:0,init:null,rev:0,
  set:{mode:'duel',roster:{sword:1,bow:1,support:1,veya:1,rook:1,bram:1,sable:1,koa:1,iris:1,kiln:1,vex:1,lumi:1},guards:true,map:'mix',teams:3}};
let duoName=null;
try{duoName=localStorage.getItem('gemArenaMe');const s=JSON.parse(localStorage.getItem('gemArenaDuo')||'null');if(s&&DUO_MODES[s.mode])for(const k in DUO.set)if(k in s)DUO.set[k]=s[k];for(const k of BR_KEYS)if(!(k in DUO.set.roster))DUO.set.roster[k]=0}catch(e){}
if(new URLSearchParams(location.search).get('me'))duoName=new URLSearchParams(location.search).get('me');if(!DUO_NAMES.includes(duoName))duoName=null;
const duoIt=()=>DUO_NAMES.find(n=>n!==duoName),R2=v=>Math.round(v*100);
const duoEnt=id=>!id?null:id===DUO.my?BR.me:DUO.ents.get(id)||null,duoId=u=>!u?0:u.isMe?DUO.my:u.id||0;
const duoGear=g=>g.armor|g.power<<2|g.visor<<4|g.boots<<6,duoGearOff=(n,g)=>{g.armor=n&3;g.power=n>>2&3;g.visor=n>>4&3;g.boots=n>>6&3},duoGearSync=(e,n)=>{if(duoGear(e.gear)!==n){duoGearOff(n,e.gear);brTagSync(e)}};

/* ---- one clock for both phones: play the other side a few hundredths late, so its movement is smooth whatever the line does ---- */
function duoClock(kind,t){
  const now=netNow(),o=now-t,c=DUO.ck||(DUO.ck={off:o,jit:0,int:{p:16,w:33},lt:{p:0,w:0},dl:{p:40,w:60}});
  if(o<c.off||o>c.off+1500)c.off=o;else c.off+=(o-c.off)*.002;
  c.jit=Math.max(o-c.off,c.jit*.985);const d=t-c.lt[kind];if(d>0&&d<400)c.int[kind]+=(d-c.int[kind])*.1;c.lt[kind]=t;
  const want=Math.min(320,8+1.35*c.int[kind]+1.2*c.jit);c.dl[kind]+=(want-c.dl[kind])*(want>c.dl[kind]?.2:.02)}
const duoNow=kind=>DUO.ck?netNow()-DUO.ck.off-DUO.ck.dl[kind]:0;
function duoPush(e,t,x,z,f,y=0){const b=e.buf;if(b.length&&t<=b[b.length-1][0])return;b.push([t,x/100,z/100,f/100,y/100]);if(b.length>40)b.shift()}
function duoAt(e,kind){
  const b=e.buf,t=duoNow(kind);if(!b.length)return null;while(b.length>2&&b[1][0]<=t)b.shift();
  const p=b[0],q=b[1];if(!q||t<=p[0])return p;
  if(Math.hypot(q[1]-p[1],q[2]-p[2])>4.5)return t>=q[0]?q:p; /* through a moon gate */
  const k=Math.min((t-p[0])/(q[0]-p[0]),1+80/(q[0]-p[0]));
  return[t,p[1]+(q[1]-p[1])*k,p[2]+(q[2]-p[2])*k,angLerp(p[3],q[3],Math.min(k,1)),p[4]+(q[4]-p[4])*Math.min(k,1)]}

/* ---- the net fighters ---- */
function duoNet(e,id){Object.assign(e,{net:true,id,buf:[],pend:[],hpNet:e.hp,gNet:0,fl:0,ks:{}});DUO.ents.set(id,e);return e}
/* health = what its phone last said, minus the hits still on their way there */
const duoTotal=e=>e.pend.reduce((s,p)=>s-p.n,e.hpNet+e.gNet);
function duoHp(e){let h=e.hpNet,g=e.gNet;const now=netNow();if(e.pend.length)e.pend=e.pend.filter(p=>now-p.t<2500);for(const p of e.pend){const u=Math.min(g,p.n);g-=u;h-=p.n-u}
  e.hp=Math.max(e.hpNet>0?1:0,h);if(e.isBot)e.guard=g}
function duoRead(e,hp,guard,fl,ack){
  const was=duoTotal(e);e.hpNet=hp;e.gNet=guard;e.fl=fl;e.pend=e.pend.filter(p=>p.q>ack);const lost=Math.round(was-duoTotal(e));
  if(lost>0&&e.state!=='dead'){e.hitT=G.time;e.flash.value=Math.max(e.flash.value,.8);e.shakeT=.2;if(e.g.visible&&brNear(e.x,e.z,.3))popNum(e.x,e.isBot?2.9:e.T.size*1.3+.7,e.z,lost,'')}}
/* a stun, a root, a burn, venom, conductive, or shock my hero just put on somebody who lives over there */
function duoStatus(e){const k=e.ks;let d=false;for(const q of['burn','stun','root','frozen'])if((e[q]||0)>(k[q]||0)+.06)d=true;
  const vN=typeof VY!=='undefined'&&VY.poisons.get(e)?VY.poisons.get(e).n:0;
  const cd=typeof rkIsCond==='function'&&rkIsCond(e)?Math.max(0,(e.rkCond||0)-G.time):0;
  const sh=e.rkShock||0;
  if(vN>(k.venomN||0)||cd>(k.cond||0)+.2||sh>(k.shock||0)+.08)d=true;
  if(d)netSend({s:[e.id,e.burn||0,e.stun||0,e.root||0,e.frozen||0,vN,cd,sh]})}
const duoKeep=e=>{for(const q of['burn','stun','root','frozen'])e.ks[q]=e[q]||0;e.ks.venomN=typeof VY!=='undefined'&&VY.poisons.get(e)?VY.poisons.get(e).n:0;e.ks.cond=typeof rkIsCond==='function'&&rkIsCond(e)?Math.max(0,(e.rkCond||0)-G.time):0;e.ks.shock=e.rkShock||0};
function duoBot(b,dt,raw){
  duoStatus(b);tickStatuses(b,dt);if(b.fl&8)b.root=Math.max(b.root,.15);if(b.fl&16)b.stun=Math.max(b.stun,.15);duoKeep(b);
  b.flash.value=Math.max(0,b.flash.value-raw*5);if(b.tintT>0)b.tintT=Math.max(0,b.tintT-raw);brWhite(b,Math.min(.6,b.flash.value));b.hurtT=Math.max(0,b.hurtT-dt);b.rally=Math.max(0,b.rally-dt);b.rollT=Math.max(0,b.rollT-dt);
  if(b.act){brActTick(b,dt);const a=b.act;if(a&&a.k==='ult'){a.off=b.fl&32||a.t<.5?0:(a.off||0)+dt;if(a.off>.35)b.act=null}}
  const s=duoAt(b,b.isPeer?'p':'w');
  if(s){const vx=(s[1]-b.x)/Math.max(raw,.004),vz=(s[2]-b.z)/Math.max(raw,.004),k=1-Math.exp(-18*raw);if(Math.hypot(vx,vz)<60){b.vx+=(vx-b.vx)*k;b.vz+=(vz-b.vz)*k}b.x=s[1];b.z=s[2];b.face=s[3]}
  b.inv=b.fl&2?.2:0;if(b.cls==='sable')b.veil=b.fl&64?.2:0;b.foe=b.fl&4?DUO:null;if(b.fl&1)b.openT=Math.max(b.openT||0,G.time+.15);
  brTickPower(b,dt);duoHp(b);b.g.position.set(b.x,b.hopY||0,b.z);brShow(b,raw,Math.hypot(b.vx,b.vz)>1)}
function duoMob(e,dt){
  duoStatus(e);if(e.isBox){duoHp(e);brTickBox(e,dt);duoKeep(e);return true}
  tickStatuses(e,dt);if(e.fl&8)e.root=Math.max(e.root,.15);if(e.fl&16)e.stun=Math.max(e.stun||0,.15);duoKeep(e);duoHp(e);
  const s=duoAt(e,'w');e.flash.value=Math.max(0,e.flash.value-dt*6);e.angry=e.fl&1?e.angry||DUO:null;if(s){e.x=s[1];e.z=s[2];e.face=s[3];e.g.position.set(e.x,s[4],e.z)}
  e.body.scale.lerp(BR_ONE,1-Math.exp(-11*dt));e.body.rotation.y=e.face||0;
  const q=clamp(e.hp/e.max);e.ghost=e.hp;e.bar.visible=q<.999;if(e.bar.visible){e.bar.quaternion.copy(camera.quaternion);drawEnemyLayers(e,q,q,2)}
  return true}

/* ---- what my phone tells the other one ---- */
function duoHit(e,n,o){const hold=!!(KA.ult&&!KA.ult.struck&&KA.ult.tg===e),q=netSend({h:[e.id,n,R2(o.x),R2(o.z),hold?1:0,Math.round((o.kb||0)*10)]});e.pend.push({q,n:hold?Math.max(0,Math.min(n,duoTotal(e)-1)):n,t:netNow()})}
function duoHurt(e,dmg,src){if(MP.host&&e.isPeer)netSend({u:[Math.round(dmg),R2(src?src.x:e.x),R2(src?src.z:e.z),duoId(src)]})}
function duoBotAct(b,k,f){if(MP.host&&b.id)netSend({a:[b.id,k,duoId(f),R2(k==='roll'?b.rollA:f?Math.atan2(f.x-b.x,f.z-b.z):b.face),b.swings%(KI[b.cls]?.cycle||(k==='swing'||k==='maul'?3:2)),Math.round(netNow())]})}
function duoLoot(o){o.id=++DUO.nid;if(DUO.live)netSend({l:[o.id,o.kind,o.tier,R2(o.x),R2(o.z)]})}
function duoTook(o,u){netSend({t:[o.id,duoId(u)]})}
function duoSpawned(e){e.id=++DUO.nid;DUO.ents.set(e.id,e);if(DUO.live)netSend({m:[e.id,e.def]})}
function duoZone(){const{x,z,r,nx,nz,nr,phase,t,closing,r0,x0,z0}=BR.storm;netSend({Z:{x,z,r,nx,nz,nr,phase,t,closing,r0,x0,z0}})}
function duoKilled(e,by){if(e.id&&!e.isPeer)DUO.ents.delete(e.id);if(MP.host&&e.id&&!e.net)netSend({k:[e.id,duoId(by)]})}
/* my hero's moves, noticed the frame they start, whatever started them */
function duoMoves(){
  const T=DUO.T,A=P.acd||{};let k=null,f=null,n=0,face=P.face;
  if(P.alive){
    if(P.roll>0&&!(T.roll>0)){k='roll';face=Math.atan2(P.rdx,P.rdz)}
    else if(G.cls==='sword'){
      if(KA.ult){if(KA.ult!==T.ult){k='ult';f=KA.ult.tg}}
      else if(P.mv&&P.mv!==T.mv){if(P.mv.k==='kpoke'){k='swing';n=2;f=P.mv.foe}else if(P.mv.k==='cleave')k='cleave'}
      else if(P.whirlT>0&&!(T.whirl>0))k='whirl';
      else if(P.atkT>=0&&!P.fired&&(T.atk<0||P.atkT<T.atk)){k='swing';n=P.swings%3;f=P.atkTgt}}
    else if(G.cls==='bow'){
      if(WS.cine&&WS.cine!==T.cine){k='ult';face=WS.cine.face}
      else if((A.snipe||0)>(T.snipe||0)+.5)k='snipe';
      else if(WS.bind&&WS.bind!==T.bind){k='snare';f=WS.bind.tg}
      else if(P.atkT>=0&&!P.fired&&(T.atk<0||P.atkT<T.atk)){k='shot';f=P.atkTgt}}
    else if(G.cls==='veya'){
      if(VY.cine&&VY.cine!==T.vyCine){k='ult';face=VY.cine.face;f=vyTarget(12)}
      else if((A.briar||0)>(T.briar||0)+.5){k='briar';f=vyTarget(11)}
      else if((A.seed||0)>(T.seed||0)+.5){k='seed';f=vyTarget(11)}
      else if(VY.pose>0&&!(T.vyPose>0)){k='spit';f=P.tgt}}
    else if(G.cls==='rook'){
      if(RK.cine&&RK.cine!==T.rkCine){k='ult';face=RK.cine.face}
      else if((A.tripwire||0)>(T.tripwire||0)+.5){k='tripwire';f=rkTarget(10.5)}
      else if(RK.dash&&RK.dash!==T.rkDash){k='railrush';f=rkTarget(10.5)}
      else if(RK.pose>0&&!(T.rkPose>0)){k='zap';f=P.tgt}}
    else if(KIT[G.cls]){const S=KIT[G.cls].S,a=S.act;if(S.cine&&S.cine!==T.kCine){k='ult';face=S.cine.face;f=S.cine.f||rkTarget(10)}
      else if(a&&a!==T.kAct){k=a.k==='step'?'shadowstep':a.k;n=a.n||0;f=a.f&&!a.f.isRock?a.f:rkTarget(10)}}
    else if(SOL.action&&SOL.action!==T.sol){k={basic:'sweep',flag:'rally',aegis:'pull',ult:'ult'}[SOL.action.kind];n=SOL.action.hand>0?1:0;face=k==='pull'&&P.tgt?Math.atan2(P.tgt.x-P.x,P.tgt.z-P.z):SOL.action.face}}
  Object.assign(T,{roll:P.roll,ult:KA.ult,mv:P.mv,whirl:P.whirlT,atk:P.atkT,cine:WS.cine,snipe:A.snipe||0,bind:WS.bind,sol:SOL.action,vyCine:VY.cine,briar:A.briar||0,seed:A.seed||0,vyPose:VY.pose,rkCine:RK.cine,tripwire:A.tripwire||0,rkDash:RK.dash,rkPose:RK.pose,kCine:KIT[G.cls]?KIT[G.cls].S.cine:null,kAct:KIT[G.cls]?KIT[G.cls].S.act:null});
  if(k)netSend({a:[DUO.my,k,duoId(f),R2(face),n,Math.round(netNow())]})}
function duoFlags(u){const me=u.isMe;return(G.time<(u.openT||0)?1:0)|(brInvul(u)?2:0)|((me?P.tgt||P.atkT>=0:u.foe)?4:0)|((me?BR.rootT>0:u.root>0)?8:0)|((me?BR.stunT>0:u.stun>0||u.frozen>0)?16:0)|(brUlting(u)?32:0)|(brVeiled(u)?64:0)}
function duoSay(){
  const now=netNow(),t=Math.round(now);
  if(now-DUO.fast>13&&P.alive){DUO.fast=now;netFast({p:[t,R2(P.x),R2(P.z),R2(P.face),Math.ceil(P.hp),Math.ceil(P.guard||0),duoGear(BR.gear),duoFlags(BR.me),NET.rx]})}
  if(!MP.host||now-DUO.world<32)return;DUO.world=now;const b=[],m=[],w=MP.peer;
  for(const u of BR.bots)if(!u.net&&u.state!=='dead')b.push([u.id,R2(u.x),R2(u.z),R2(u.face),Math.ceil(u.hp),Math.ceil(u.guard),duoGear(u.gear),duoFlags(u)]);
  for(const e of enemies){if(e.isBot||!e.id||e.state==='dead')continue;if(e.hp!==e.saidHp){e.saidHp=e.hp;e.saidAt=now}
    if(now-e.saidAt<700||!e.isBox&&Math.hypot(e.x-w.x,e.z-w.z)<30)m.push([e.id,R2(e.x),R2(e.z),R2(e.face||0),R2(e.g.position.y),Math.ceil(e.hp),(e.angry?1:0)|(e.root>0?8:0)|(e.stun>0||e.frozen>0?16:0)])}
  if(b.length||m.length||NET.rx!==DUO.saidRx||!(DUO.n++%10)){DUO.saidRx=NET.rx;netFast({w:[t,NET.rx,b,m]})}}

/* ---- what the other phone tells mine ---- */
NET.onFast=o=>{
  if(!MP.on||!DUO.live)return;
  if(o.p&&MP.peer){const[t,x,z,f,hp,g,gear,fl,ack]=o.p,e=MP.peer;if(!DUO.ck||t>DUO.ck.lt.p){duoClock('p',t);duoPush(e,t,x,z,f);duoGearSync(e,gear);duoRead(e,hp,g,fl,ack)}}
  if(o.w&&!MP.host){const[t,ack,b,m]=o.w;if(DUO.ck&&t<=DUO.ck.lt.w)return;duoClock('w',t);
    for(const[id,x,z,f,hp,g,gear,fl]of b){const e=DUO.ents.get(id);if(e){duoPush(e,t,x,z,f);duoGearSync(e,gear);duoRead(e,hp,g,fl,ack)}}
    for(const[id,x,z,f,y,hp,fl]of m){const e=DUO.ents.get(id);if(e){duoPush(e,t,x,z,f,y);duoRead(e,hp,0,fl,ack)}}}};
const duoSafe=()=>brBlocked(BR.me)||P.roll>0||P.inv>.13; /* rolling, or in an ultimate */
const DUO_ON={
  L(s){DUO.their=s;duoDraw();duoStart()},
  S(s){if(s.rev<DUO.rev)return;DUO.rev=s.rev;Object.assign(DUO.set,s.set);DUO.ready=false;duoSetIn();duoTell();duoDraw()},
  I(m){DUO.init=m;DUO.ready=false;DUO.their.ready=false;duoBegin()},
  U(){if(MP.on){DUO.live=true;netSend({O:1});BR.hold=BRI.len}},
  O(){if(MP.on)BR.hold=BRI.len},
  K(){if(typeof briPeerSkip==='function')briPeerSkip()},
  b(){DUO.their={};const mid=MP.on&&!BR.over;netDrop();if(mid)duoQuit('left the match');else duoDraw()},
  a(m){DUO.q.push(m)},
  vt(m){if(!MP.on||!MP.peer)return;if(m)vrTrap(MP.peer,m[0]/100,m[1]/100);else{const s=WS.snares.find(s=>s.trap===MP.peer);if(s)s.t=99}},
  h([id,n,x,z,hold,kb]){ // my side was hit by their hero
    const by=MP.peer;x/=100;z/=100;
    if(id===DUO.my){if(!P.alive||BR.over||BR.fin||duoSafe())return;P.inv=0;if(hold)n=Math.min(n,Math.ceil(P.hp+(P.guard||0))-1);if(n>0){
        brHurtMe(n,by,x,z,by.el);
        if(by.cls==='kiln'&&Math.abs(kb)>=85&&P.alive)brShove(BR.me,Math.atan2(P.x-x,P.z-z)+(kb<0?Math.PI:0),Math.min(80,Math.abs(kb)/10)) /* his chain hauls you in, his throw sends you off */
      }return}
    const e=DUO.ents.get(id);if(!e||e.net||e.state==='dead'||e.finHeld)return;
    if(e.isBot){if(e.rollT>0||brBlocked(e,true))return;n=brTough(e,n);if(hold)n=Math.min(n,Math.ceil(e.hp+e.guard)-1);if(n<=0)return;
      const g=Math.min(e.guard,n);e.guard-=g;n=Math.max(0,Math.round(n-g));if(g)brShieldHit(e,e.guard);e.hitBy=by;e.hitT=G.time;brOpen(e,.8);brDodge(e,by);brThorns(e,by,n+g);e.hurtT=.12}
    else if(!e.isBox)e.angry=e.lastBy=by;
    const dx=e.x-x,dz=e.z-z,L=Math.hypot(dx,dz)||1,k=kb/10/e.T.size;if(!e.isBox){e.kx+=dx/L*k;e.kz+=dz/L*k}
    e.hp-=n;e.flash.value=1;e.shakeT=.22;e.by=by;if(n&&brNear(e.x,e.z)&&e.g.visible)popNum(e.x,e.isBot?2.9:e.T.size*1.3+.7,e.z,n,'');if(e.hp<=0)brFell(e,by)},
  s([id,burn,stun,root,frozen,vN=0,cond=0,shock=0]){
    if(id===DUO.my){if(!P.alive||duoSafe())return;BR.rootT=Math.max(BR.rootT,Math.min(3,Math.max(stun,root,frozen)));BR.stunT=Math.max(BR.stunT||0,Math.min(3,stun));if(root>2){wrRoot({g:hero.g,x:P.x,z:P.z,T:{r:.55,size:1.2}});sfx('root')}if(vN>0&&typeof vySelfVenom==='function')vySelfVenom(Math.max(1,vN-(P.venom>0?(P.venomN||0):0)));if(cond>0&&typeof rkSelfCond==='function')rkSelfCond(cond);if(shock>0&&typeof rkSelfShock==='function')rkSelfShock(shock,shock>.9);return}
    const e=DUO.ents.get(id);if(!e||e.net||e.state==='dead'||e.isBot&&(e.rollT>0||brInvul(e)))return;e.burn=Math.max(e.burn||0,burn);e.stun=Math.max(e.stun||0,stun);e.frozen=Math.max(e.frozen||0,frozen);if(root>2)wrRoot(e);else e.root=Math.max(e.root||0,root);if(vN>0&&typeof vyVenom==='function')vyVenom(e,vN);if(cond>0&&typeof rkMarkCond==='function')rkMarkCond(e,cond);if(shock>0&&typeof rkShock==='function')rkShock(e,shock,shock>.9)},
  bp([id,a,v]){const f=duoEnt(id);if(f&&!f.net&&!(f.isMe?duoSafe():f.rollT>0||brInvul(f))){brShove(f,a/100,v);dzBump(f)}}, /* bumped by their shark */
  hb([id,burn,chill,thorn]){const f=duoEnt(id);if(f&&!f.net&&!(f.isMe&&duoSafe()))brHuntPut(f,burn,chill,thorn)}, /* burning, slowed or pricked by a monster's trait (js/royale-hunt.js) */
  u([n,x,z,id]){const e=duoEnt(id);if(!P.alive||duoSafe())return;brHurtMe(n,e,x/100,z/100,e&&e.el)},
  d([id]){ // their hero fell
    const e=MP.peer;if(!e||e.state==='dead')return;if(!DUO.first)DUO.first='it';else if(DUO.first==='me'&&DUO.set.mode==='duel')DUO.draw=true;
    const by=duoEnt(id);e.netDead=true;if(by&&by.isMe&&P.alive)killEnemy(e);else brFell(e,by)},
  k([id,by]){const e=DUO.ents.get(id);if(!e||e.state==='dead')return;const u=duoEnt(by);e.netDead=true;if(u&&u.isMe&&P.alive)killEnemy(e);else brFell(e,u)},
  l([id,kind,tier,x,z]){brDrop(kind,tier,x/100,z/100,true,id)},
  t([id,by]){const o=BR.loot.find(q=>q.id===id);if(!o)return;const u=MP.host?MP.peer:duoEnt(by);if(u&&!u.isMe)brPowerUp(u,o.kind,o.tier);brPop(o);brTake(o);BR.loot=BR.loot.filter(q=>q!==o)},
  m([id,def]){duoMake(id,def)},
  c([i,a,b,k]){const p=BRL.pieces[i],t=brTile(a,b);if(!p)return;if(BRL.next){const q=BRL.next;q.p.i=q.i;q.p.j=q.j;q.p.w.x=q.x;q.p.w.z=q.z;q.p.g.position.set(q.x,.1,q.z)}BRL.next={p,i:a,j:b,x0:p.w.x,z0:p.w.z,x:t.x,z:t.z,t:-.9,len:.28+.12*k};if(brNear(BR_BOARD.x,BR_BOARD.z))brTele(t.x,t.z,0,Math.PI,1.35,.9+BRL.next.len,0xf5c76b)},
  v([id,i,k=0]){const e=DUO.ents.get(id);if(e&&e.state!=='dead'&&BR_MAP.throw&&BR_MAP.pads[i])BR_MAP.throw(e,i,k,true)},
  M(a){if(BR_MAP.hear)BR_MAP.hear(a)}, /* something happened on the map (js/royale-world.js bwSay) */
  g(){if(BR_MAP.id==='forest')fwRoar()},
  y([x,z,r,life]){if(brNear(x,z))brTele(x,z,0,Math.PI,r,life)},
  z([id,ang,speed]){const e=DUO.ents.get(id);if(e&&e.state!=='dead')spit(e,ang,speed)},
  Z(s){const shut=s.closing&&!BR.storm.closing;Object.assign(BR.storm,s);if(shut)brZoneCall()}};
const DUO_LOBBY='LSIb'; /* these make sense outside a match too */
NET.onMsg=m=>{const k=Object.keys(m)[0];if(DUO_ON[k]&&(MP.on||DUO_LOBBY.includes(k)))DUO_ON[k](m[k])};
function duoPlay([id,k,fid,face,n]){
  const b=DUO.ents.get(id);if(!b||!b.net||b.state==='dead')return;face/=100;
  if(k==='roll'){b.rollT=.32;b.p0=brRead(b);b.rollA=face;if(b.act&&b.act.k!=='ult')b.act=null;if(b.shown)sfx(rollCue(b.cls));return}
  let f=duoEnt(fid);if(f&&!brUp(f))f=null;if(k==='ult'&&b.sword&&!f)return;
  if(!f)f={x:b.x+Math.sin(face)*6,z:b.z+Math.cos(face)*6};if(k==='swing'||k==='sweep'||k==='maul'||k==='fang'||k==='jab'||k==='slug'||k==='piston'||k==='talon'||k==='mote')b.swings=n;brAct(b,k,f)}

/* ---- a match ---- */
function duoPeer(cls,x,z){
  const b=brSpawnBot(cls,0,x,z,duoIt());b.isPeer=true;b.vr=!!(DUO.their.vr&&DUO.their.c===cls);duoNet(b,DUO.its);MP.peer=b;
  if(DUO.set.mode==='team'||SQ.on)brAlly(b);if(SQ.on){b.sq=0;b.tagC=SQ_COL[0];brTagSync(b)}
  return b}
function duoMake(id,def){const e=def[0]==='box'?brBox(def[1],def[2],def[3]):brFoe(...def);duoNet(e,id);return e}
function duoSpawn(){ // called by royaleBegin in place of the solo spawns
  Object.assign(DUO,{ents:new Map(),nid:10,q:[],T:{atk:-1},ck:null,live:false,fast:0,world:0,n:0,first:null,draw:false,deadAt:0,my:MP.host?1:2,its:MP.host?2:1});
  hero.g.visible=true;document.body.classList.remove('duoDead');BR.hold=BR.count=99;const mode=DUO.set.mode,duel=mode==='duel',their=DUO.their.c;
  if(MP.host&&SQ.on){
    const at=sqPlaces(),p=brSpot(at[0].x,at[0].z,2.8,.9),cls=BR_KEYS.includes(their)?their:'sword';P.x=at[0].x;P.z=at[0].z;duoPeer(cls,p.x,p.z);
    for(const b of sqSpawn([G.cls,cls],at)){b.id=++DUO.nid;DUO.ents.set(b.id,b)}duoSpawnSend(p)}
  else if(MP.host){
    const list=duel?[]:BR_KEYS.flatMap(k=>Array(BR.roster[k]).fill(k)),team=mode==='team',n=list.length+(team?1:2);
    const slots=brSpawns(n,37.5);
    const me=slots.shift(),it=team?brSpot(me.x,me.z,2.8,.9):slots.shift(),num=Object.fromEntries(BR_KEYS.map(k=>[k,0]));
    P.x=me.x;P.z=me.z;duoPeer(BR_KEYS.includes(their)?their:'sword',it.x,it.z);
    list.forEach((k,i)=>{const b=brSpawnBot(k,++num[k],slots[i].x,slots[i].z);b.id=++DUO.nid;DUO.ents.set(b.id,b)});BR.total=list.length+2;
    duoSpawnSend(it)}
  else{
    const m=DUO.init;P.x=m.g[0];P.z=m.g[1];duoPeer(m.h[0],m.h[1],m.h[2]);BR.total=m.tot;Object.assign(BR.storm,m.st);if(BRL.arms)BRL.arms.rotation.y=m.arm;
    for(const[id,cls,name,x,z,sq]of m.b)duoNet(SQ.on?sqBot(cls,sq,x,z,name):brSpawnBot(cls,0,x,z,name),id);for(const[id,def]of m.m)duoMake(id,def);for(const[id,k,t,x,z]of m.l)brDrop(k,t,x,z,false,id);
    DUO.live=true;netSend({U:1})}
  P.face=Math.atan2(-P.x,-P.z);camT.set(P.x,0,P.z);
  try{navigator.wakeLock&&navigator.wakeLock.request('screen').then(l=>{DUO.lock&&DUO.lock.release();DUO.lock=l}).catch(()=>{})}catch(e){}}
function duoSpawnSend(it){
  brFillMap();for(const e of enemies)if(!e.isBot)duoSpawned(e);
  netSend({I:{map:BR_MAP.id,set:DUO.set,h:[G.cls,P.x,P.z],g:[it.x,it.z],tot:BR.total,arm:BRL.arms?BRL.arms.rotation.y:0,st:{...BR.storm},
      b:BR.bots.filter(b=>!b.net).map(b=>[b.id,b.cls,b.name,b.x,b.z,b.sq]),m:enemies.filter(e=>!e.isBot).map(e=>[e.id,e.def]),l:BR.loot.map(o=>[o.id,o.kind,o.tier,o.x,o.z])}})}
function duoTick(raw){
  if(DUO.q.length){const late=[];for(const a of DUO.q)(DUO.ck&&a[5]>duoNow(a[0]===DUO.its?'p':'w')&&a[5]<netNow()-DUO.ck.off+400?late:null)?late.push(a):duoPlay(a);DUO.q=late}
  if(!DUO.live)return;duoMoves();duoSay();
  if(!SQ.on&&!P.alive&&DUO.deadAt&&netNow()-DUO.deadAt>1300&&MP.peer&&MP.peer.state!=='dead'){ // out, but the match goes on: watch the other one play
    hero.g.visible=false;const k=1-Math.exp(-6*raw);P.x+=(MP.peer.x-P.x)*k;P.z+=(MP.peer.z-P.z)*k}}
/* I fell. true = the match goes on without me */
function duoFell(){
  if(!P.alive)return true;netSend({d:[duoId(BR.lastBy)]});DUO.first=DUO.first||'me';const e=MP.peer,up=e&&e.state!=='dead',team=DUO.set.mode==='team';
  if(!up||!team&&BR.bots.length<2)return false;
  duoDown();
  if(MP.host)[...BR_GEAR].sort((a,b)=>BR.gear[b]-BR.gear[a]).filter(k=>BR.gear[k]).slice(0,2).forEach((k,i)=>brDrop(k,BR.gear[k],P.x+(i?-1:1),P.z,true));
  $('duoMsg').innerHTML=`you fell. watching <b>${duoIt()}</b>`;return true}
function duoDown(){
  BR.place=BR.bots.length+1;P.tgt=null;KA.ult=null;P.alive=false;P.deadT=0;G.noAttack=true;DUO.deadAt=netNow();brFeed(BR.lastBy,BR.me);sfx('die');sfx('shatter');shake=Math.max(shake,.5);
  const c=BR_HERO[G.cls].gem;for(let i=0;i<14;i++){const a=rnd(0,6.28),s=rnd(3,8);iceShard(P.x,rnd(.6,1.6),P.z,[c[1],c[4]],rnd(1,1.9),Math.cos(a)*s,rnd(3,7),Math.sin(a)*s,rnd(.9,1.4))}
  document.body.classList.add('duoDead')}
/* I am out already: is it over now? */
function duoOver(){
  if(SQ.on||P.alive||BR.over||BR.fin||!DUO.deadAt)return;const up=MP.peer&&MP.peer.state!=='dead',team=DUO.set.mode==='team',left=brLeft();
  if(!up)brEnd(false);else if(team&&!left.length){BR.place=1;brEnd(true)}else if(!team&&left.length===1)brEnd(false)}
function duoResults(won,gain){
  const it=duoIt(),mode=SQ.on?'team':DUO.set.mode,duel=mode==='duel',up=MP.peer&&MP.peer.state!=='dead',by=BR.lastBy;
  if(mode!=='team'&&!DUO.draw){if(DUO.first==='it')DUO.score[0]++;else DUO.score[1]++}
  const who=by?by.isPest?'a monster':by.isGuardian?'a guardian':by.name:'the zone',
    line=mode==='team'?won?SQ.on?`you and ${it}, last team standing`:`you and ${it}, last ones standing`:SQ.on?'your whole team fell':'you both fell':won?duel?`you beat ${it}`:'last one standing':DUO.draw?`you and ${it} fell together`:duel?by&&by.isPeer?`beaten by ${it}`:`beaten by ${who}`:`beaten by ${who}${up?`. ${it} takes the crown`:''}`;
  $('overT').innerHTML=`<p class="brSub">${line}</p>${mode==='team'?'':`<p class="duoS"><span>${duoName}</span><b>${DUO.score[0]}</b><b>${DUO.score[1]}</b><span>${it}</span></p>`}<p class="brMeta">${BR.kills} ${BR.kills===1?'kill':'kills'} · ${fmt(G.time)}${gain?` · <span class="osh">${shardsHTML(gain)} shards</span>`:''}</p>`;
  document.body.classList.remove('duoDead');duoTell();duoDraw()}
function duoOff(){MP.on=false;MP.peer=null;DUO.live=false;DUO.ents.clear();DUO.q=[];document.body.classList.remove('duoDead');$('duoWait').classList.remove('on');if(DUO.lock){DUO.lock.release().catch(()=>{});DUO.lock=null}}
/* the match cannot go on: back to the hero screen, and say why */
function duoQuit(why){DUO.ready=false;DUO.why=why;enterMenus();SCR.go('modes');duoTell();duoDraw()}

/* ---- the other phone went quiet: both wait, so nobody is hit while they are away ---- */
function duoWatch(){
  const on=MP.on&&!BR.over&&!BR.fin&&!G.title,wait=on&&!netUp();
  if(wait!==!!DUO.wait){DUO.wait=wait;if(wait)DUO.waitAt=netNow();else DUO.ck=null;if(!G.title)G.paused=wait;$('duoWait').classList.toggle('on',wait);$('duoWaitT').innerHTML=`waiting for <b>${duoIt()}</b>`;keys.clear();joy.x=joy.y=0}
  if(wait&&netNow()-DUO.waitAt>40000)duoQuit('lost the connection')}
setInterval(()=>{if(MP.on||DUO.wait)duoWatch()},150);

/* ---- before the match: names, heroes, match type, ready ---- */
function duoTell(){if(MP.room)netSend({L:{c:G.cls,vr:varWants(G.cls)?1:0,ready:DUO.ready,v:NET.V,over:MP.on}})}
function duoSet(){DUO.rev++;Object.assign(DUO.set,{roster:{...BR.roster},guards:BR.guards,map:BR.pick,teams:BR.teams});DUO.ready=false;duoStoreSet();netSend({S:{rev:DUO.rev,set:DUO.set}});duoTell()}
const duoStoreSet=()=>{try{localStorage.setItem('gemArenaDuo',JSON.stringify(DUO.set))}catch(e){}};
function duoSetIn(){BR.roster={...DUO.set.roster};BR.guards=DUO.set.guards;BR.pick=DUO.set.map||'mix';BR.teams=DUO.set.teams||3;duoStoreSet();royaleRenderSetup()}
NET.onPeer=()=>{DUO.their={};DUO.rev=0;if(MP.on&&!BR.over)duoQuit('reopened the game');if(MP.host)netSend({S:{rev:DUO.rev,set:DUO.set}});duoTell()};
NET.onState=()=>{if(MP.room)duoDraw()};
const duoHere=()=>netUp()&&DUO.their.v;
function duoStart(){ // both ready: the host builds the match and sends it over
  if(!MP.host||!DUO.ready||!DUO.their.ready||DUO.their.v!==NET.V||MP.on&&!BR.over||DUO.going)return;
  DUO.ready=DUO.their.ready=false;duoBegin()}
function duoBegin(){
  DUO.going=true;DUO.why=null;landscapeLock();
  const go=()=>{if(washBusy){setTimeout(go,60);return}screenWash(()=>{DUO.going=false;if(!NET.peerSid){duoDraw();return}
    if(!MP.host){Object.assign(DUO.set,DUO.init.set);BR.roster={...DUO.set.roster};BR.guards=DUO.set.guards;BR.pick=DUO.set.map||'mix';BR.teams=DUO.set.teams||3}
    G.mode='royale';SV.s.sel.char=G.cls;persist();MP.on=true;MP.mode=DUO.set.mode;if(G.title)startGame();else reset()})};go()}
function duoReady(){
  audio();if(!duoHere()&&!DUO.ready)return;DUO.ready=!DUO.ready;DUO.why=null;duoTell();duoDraw();duoStart()}
function duoEnter(){
  audio();if(!duoName){duoWho(true);return}
  if(!MP.room){MP.room=true;DUO.solo={roster:{...BR.roster},guards:BR.guards,pick:BR.pick,teams:BR.teams};Object.assign(DUO,{their:{},ready:false,score:[0,0],why:null})}
  MP.host=duoName===DUO_NAMES[0];document.body.classList.add('duo');BR.roster={...DUO.set.roster};BR.guards=DUO.set.guards;BR.pick=DUO.set.map||'mix';BR.teams=DUO.set.teams||3;netOpen(duoName,duoIt(),MP.host);
  if(UI.scr!=='modes')screenWash(()=>SCR.go('modes'));else royaleRenderSetup()}
function duoLeave(){
  if(!MP.room)return;netSend({b:1});const sid=NET.sid;setTimeout(()=>{if(NET.sid===sid)netClose()},250);
  MP.room=false;DUO.ready=false;Object.assign(BR,DUO.solo);document.body.classList.remove('duo')}
function duoWho(on){$('duoWho').classList.toggle('on',on);if(on){const b=$('duoWho').querySelector('button');b.focus({preventScroll:true})}}
function duoStat(){
  const s=DUO.their,here=duoHere();
  return NET.taken?`${duoName} is on another phone`:NET.err?'no internet':DUO.why&&!DUO.ready?DUO.why:!NET.peerSid||NET.gone&&!here?'not here yet':!here?'connecting':s.v!==NET.V?'needs an update, reopen':s.ready?'ready':s.over?'at the results':'choosing'}
function duoDraw(){
  if(!MP.room)return;const s=DUO.their,here=duoHere(),it=duoIt(),m=DUO.set,n=BR_KEYS.reduce((a,k)=>a+(m.roster[k]|0),0),duel=m.mode==='duel';
  const c=here&&BR_KEYS.includes(s.c)?s.c:'';if(DUO.faceC!==c){DUO.faceC=c;$('duoFace').innerHTML=c?brHead(c):''}
  $('duoIt').classList.toggle('here',!!here);$('duoIt').classList.toggle('rdy',!!(here&&s.ready));$('duoItN').textContent=it;$('duoItS').textContent=duoStat();
  $('duoMs').textContent=here&&NET.rtt&&!DUO.why?Math.max(1,Math.round(NET.rtt))+' ms':'';
  $('duoM').textContent=duel?DUO_MODES.duel:SQ_CFG.size[m.mode]?sqShort(m.mode):`${DUO_MODES[m.mode]}, ${n} ${n===1?'bot':'bots'}`;
  const wait=DUO.ready?`waiting for ${it}`:'ready';$('duoGo').textContent=wait;$('duoGo').disabled=!here||s.v!==NET.V;$('duoGo').classList.toggle('wait',DUO.ready);
  $('again').textContent=MP.on&&BR.over?DUO.ready?`waiting for ${it}`:!here?`${it} left`:s.ready?`${it} is ready, play`:'play again':'play again'}
setInterval(()=>{if(MP.room&&(G.title||BR.over))duoDraw()},1000);
{
  const go=SCR.go;SCR.go=function(id){if(id==='lobby'||id==='landing'){duoLeave();$('again').textContent='play again'}return go.apply(this,arguments)};
  const pick=pickClass;pickClass=function(c){const was=G.cls;pick.apply(this,arguments);if(MP.room&&G.cls!==was){DUO.ready=false;duoTell();duoDraw()}};
  const setup=royaleRenderSetup;royaleRenderSetup=function(){setup.apply(this,arguments);if(MP.room)duoDraw()};
  const DUO_ORDER=['duel','ffa','team','duos','trios'];
  $('lbDuo').onclick=duoEnter;$('duoGo').onclick=duoReady;$('duoM').onclick=()=>{audio();DUO.set.mode=DUO_ORDER[(DUO_ORDER.indexOf(DUO.set.mode)+1)%DUO_ORDER.length];duoSet();royaleRenderSetup()};
  $('again').onclick=()=>MP.room?duoReady():reset();
  $('duoWho').addEventListener('click',e=>{const b=e.target.closest('button');if(!b){if(e.target===$('duoWho'))duoWho(false);return}
    duoName=b.dataset.me;try{localStorage.setItem('gemArenaMe',duoName)}catch(err){}duoWho(false);DUO.score=[0,0];duoEnter()});
  $('duoOut').onclick=()=>{audio();toLobby()};
}
