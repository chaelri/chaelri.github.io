'use strict';
/* ================= royale: more to play with in the first two places =================
   The star court:
   - a star dial: step on it, the telescope swings round and three stars fall on the nearest rival, one after the other. Nobody near: one star brings you a present
   - a flying book: step on, it takes off over walls and roofs, and it goes where you steer
   The hollow wood:
   - a stag to ride: it goes where you lean, jumps the river, and throws whoever is in front of it
   - a jar of fireflies: open it and they fly to the rivals around you and stay with them, bushes included
   All of them use the shared toys (js/royale-toys.js): the arrow, the name, the ride, the jump, and one message so both phones see it. */
Object.assign(SND,{chime:[[['maximize',.45,1.3],['impactBell_heavy',.22,2]]],flap:[[['cloth',.5,.8]]],trot:[[['impactWood_light',.24,.75]],[['impactWood_light',.24,.88]]]});
const mrStep=(v,to,k)=>v+(to-v)*Math.min(1,k);

/* ================= the star court ================= */
const CR={t:0,dials:[],books:[],stars:[],q:[],list:null};
const CR_DIALS=[[-31,-10.5],[31,10.5]],CR_BOOKS=[[-31,11.5,'vio',2.3],[30.5,-11,'rose',-1],[-14.5,31,'teal',2.6]]; /* x, z, cover, the way it faces */
const CR_FALL=1,CR_R=2.5,CR_FROM=new THREE.Vector3(-7,21,-9),CR_AIR=3.6,CR_HIGH=6.6,CR_REST=.76;
const mrStarG=(r,h)=>{const s=new THREE.Shape();for(let i=0;i<10;i++){const a=i*Math.PI/5+Math.PI/2,q=i%2?r*.5:r;i?s.lineTo(Math.cos(a)*q,Math.sin(a)*q):s.moveTo(Math.cos(a)*q,Math.sin(a)*q)}return new THREE.ExtrudeGeometry(s,{depth:h,bevelEnabled:true,bevelThickness:h*.45,bevelSize:r*.09,bevelSegments:1,steps:1}).translate(0,0,-h/2)};
/* loose() hands its mesh to the map by itself; these belong to a parent that moves as one */
const mrPart=(loose,fn)=>{const g=loose(fn);BRM.parts.pop();return g};

function crBuild({at,add,B,C,O,ring,wall,flat,loose,PI},mats){
  CR.list=null;mats.star=gemMat('#fff0a0','#ffb83d',.2);mats.star.uniforms.uSpec.value=0;
  CR.dials=CR_DIALS.map(([x,z])=>{
    at(x,0,z,0,0,0,()=>{add('stoneD',C(2.15,2.05,.2,20),0,.1,0);add('night',C(1.72,1.72,.06,20),0,.22,0,0,0,0,1,false);ring('gold',1.82,.09,0,.24,0,PI/2);
      for(let i=0;i<8;i++){const a=i*PI/4;add('gold',B(.09,.06,i%2?.2:.34),Math.sin(a)*1.45,.25,Math.cos(a)*1.45,0,a,0,1,false)}
      /* the telescope stands behind the dial, so it never covers you */
      at(-1.75,0,-1.75,0,PI/4,0,()=>{for(let i=0;i<3;i++){const a=i*PI*2/3;add('wood',C(.09,.07,1.75,5),Math.sin(a)*.34,.82,Math.cos(a)*.34,-Math.cos(a)*.38,0,Math.sin(a)*.38)}add('gold',C(.2,.16,.24,8),0,1.66,0)})});
    wall(x-1.75,z-1.75,1.1,1.1,{round:.55});flat(x,z,1.7,1.7);
    const scope=loose(()=>{add('teal',C(.25,.4,1.7,9),0,0,.12,PI/2);add('gold',C(.45,.45,.2,9),0,0,.96,PI/2);add('gold',C(.33,.33,.14,9),0,0,.05,PI/2);add('gold',C(.17,.2,.5,8),0,0,-.94,PI/2);add('aqua',C(.33,.33,.1,9),0,0,1.05,PI/2,0,0,1,false)});
    scope.position.set(x-1.75,1.95,z-1.75);scope.rotation.order='YXZ';scope.rotation.set(-.5,.8,0);
    const star=loose(()=>add('star',mrStarG(1,.16),0,0,0,-PI/2));star.position.set(x,.36,z);
    return{x,z,cd:0,k:1,aim:0,yaw:.8,scope,star}});
  CR.books=CR_BOOKS.map(([x,z,col,a])=>{
    at(x,0,z,0,a,0,()=>{add('stoneD',C(1.75,1.6,.24,8),0,.12,0);add('trim',C(1.4,1.4,.1,8),0,.27,0)});flat(x,z,1.3,1.3);
    const g=new THREE.Group(),half=[1,-1].map(q=>{const m=mrPart(loose,()=>{add(col,B(2.15,.14,2.6),q*1.1,0,0);add('page',B(1.72,.2,1.96),q*.9,.16,0);for(const s of[-1,1])add('gold',B(.42,.2,.42),q*2,0,s*1.13,0,0,0,1,false);for(let i=0;i<4;i++)add('trim',B(1.15,.03,.08),q*.95,.27,-.6+i*.36,0,0,0,1,false)});g.add(m);return m});
    g.add(mrPart(loose,()=>{add('gold',C(.15,.15,2.7,6),0,-.02,0,PI/2);add('red',B(.24,.05,1.1),0,.04,-1.75,-.25)}));g.rotation.order='YXZ';BRM.parts.push(g);const b={x,z,ha:a,a,g,half,cd:0,s:1,u:null,hop:null,v:0,k:0,y:.42,land:null};crRest(b);return b});
  /* the stars that fall: three in the air is the most there ever are at once, one spare for a second dial */
  const back=CR_FROM.clone().normalize();
  CR.stars=[0,1,2,3,4,5].map(()=>{const g=new THREE.Group(),body=mrPart(loose,()=>add('star',mrStarG(1.05,.3))),tail=new THREE.Mesh(new THREE.ConeGeometry(.62,7.5,7,1,true).translate(0,3.75,0),bwGlow(0xffdf86,.55)),core=new THREE.Mesh(new THREE.ConeGeometry(.3,5,6,1,true).translate(0,2.5,0),bwGlow(0xffffff,.8));
    tail.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),back);core.quaternion.copy(tail.quaternion);g.add(body,tail,core);g.visible=false;BRM.parts.push(g);return{on:false,t:0,x:0,z:0,u:null,gift:false,hit:false,g,body,tail,core}});
}

/* ---- a star dial ---- */
/* who the stars fall on: the nearest rival, seen or not, unless a roof is over them */
function crPick(u,x,z,max=24){const o=u===P?BR.me:u;let b=null,bd=max;for(const e of bwAll()){if(e===u||e.hop||brMate(o,e===P?BR.me:e))continue;const r=brRoomAt(e.x,e.z),d=Math.hypot(e.x-x,e.z-z);if(r&&!r.open||d>=bd)continue;bd=d;b=e}return b}
function crCall(i,u,yaw){const d=CR.dials[i];if(!d||d.cd>0)return;d.cd=14;d.aim=2.4;d.yaw=yaw;if(brNear(d.x,d.z)){sfx('magic');ringFx(d.x,d.z,0xf5c76b,.6,2.6,.5,.9);for(let j=0;j<7;j++)trail(d.x+rnd(-1,1),.6,d.z+rnd(-1,1),'gold',.7,1.6)}}
function crStar(x,z,id,gift){
  const s=CR.stars.find(q=>!q.on)||CR.stars[0],u=bwGet(id);Object.assign(s,{on:true,t:0,x,z,u,gift,hit:false});if(!brNear(x,z))return;
  brTele(x,z,0,Math.PI*2,gift?1.5:CR_R,CR_FALL,gift||u&&brMate(BR.me,u===P?BR.me:u)?0xf5c76b:0xff304d);sfx('chime')}
function crDials(dt){
  const t=G.time;
  for(const[i,d]of CR.dials.entries()){
    d.cd=Math.max(0,d.cd-dt);d.aim=Math.max(0,d.aim-dt);const on=d.cd<=0;d.k=mrStep(d.k,on?1:0,dt*(on?4:9));d.star.scale.setScalar(.32+d.k*(.62+.06*Math.sin(t*4)));d.star.rotation.y+=dt*(on?.7:.15);
    const R=d.scope.rotation;R.y+=toyTurn(R.y,d.aim>0?d.yaw:.8+.5*Math.sin(t*.35+i))*Math.min(1,dt*(d.aim>0?9:2));R.x=mrStep(R.x,d.aim>0?-.95:-.5+.08*Math.sin(t*.8),dt*7);
    if(!on||!bwLive())continue;
    for(const u of bwAll()){if(u.net||u.hop||u.ride||u.pose||bwBusy(u)||Math.hypot(u.x-d.x,u.z-d.z)>1.7)continue;
      const f=crPick(u,d.x,d.z),yaw=f?Math.atan2(f.x-d.x,f.z-d.z):Math.atan2(-d.x,-d.z);crCall(i,u,yaw);bwSay('d',i,+yaw.toFixed(2));
      if(f)for(let n=0;n<3;n++)CR.q.push({t:.35+n*.55,u,f,d});else CR.q.push({t:.35,u,f:null,d});break}}
  /* only the phone whose hero stepped on it decides where they come down, and says so */
  CR.q=CR.q.filter(q=>{if((q.t-=dt)>0)return true;if(!bwLive())return false;let x,z;if(q.f){if(!(q.f===P?P.alive:q.f.state!=='dead')||q.f.hop)q.f=crPick(q.u,q.d.x,q.d.z,30);if(!q.f)return false;x=q.f.x+(q.f.vx||0)*.3;z=q.f.z+(q.f.vz||0)*.3}else{const s=brSpot(q.d.x,q.d.z,4,1);x=s.x;z=s.z}
    x=+clamp(x,-38,38).toFixed(2);z=+clamp(z,-38,38).toFixed(2);crStar(x,z,bwId(q.u),!q.f);bwSay('w',x,z,bwId(q.u),q.f?0:1);return false})}
function crStars(dt){
  for(const s of CR.stars){if(!s.on){s.g.visible=false;continue}s.t+=dt;const k=clamp((s.t-.3)/(CR_FALL-.3)),near=brNear(s.x,s.z);s.g.visible=near&&k>0;
    if(!s.hit){const q=1-k;s.g.position.set(s.x+CR_FROM.x*q,.7+CR_FROM.y*q,s.z+CR_FROM.z*q);s.body.rotation.set(.3,YAW+.2*Math.sin(s.t*9),s.t*11);s.body.scale.setScalar(1);s.tail.visible=s.core.visible=true;if(near&&k>0&&Math.random()<dt*40)trail(s.g.position.x,s.g.position.y,s.g.position.z,'gold',.5,1.6);if(!s.gift)BR_MAP.danger.push({x:s.x,z:s.z,r:CR_R});
      if(k<1)continue;s.hit=true;s.tail.visible=s.core.visible=false;
      if(near){sfx('slam');sfx(s.gift?'chest':'shatter');ringFx(s.x,s.z,0xffd66b,.5,s.gift?2.2:3.4,.4,.95);bwBurst(s.x,.4,s.z,s.gift?6:10,.42,0xffe7a6,4,1.9,.65);if(Math.hypot(P.x-s.x,P.z-s.z)<9)shake=Math.max(shake,s.gift?.06:.13)}
      if(s.gift){if(bwBoss()&&!BR.over){const b=brBag();brDrop(b,brRoll(b,.75),s.x,s.z,true)}}
      else if(!BR.over){const o=s.u===P?BR.me:s.u;for(const e of bwAll())if(e!==s.u&&!e.hop&&!(o&&brMate(o,e===P?BR.me:e))&&Math.hypot(e.x-s.x,e.z-s.z)<CR_R)bwHit(e,16,s.x,s.z,9,o)}}
    /* it stays stuck in the ground for a moment */
    const a=s.t-CR_FALL,pop=1+.35*Math.exp(-a*9)*Math.cos(a*26);s.g.position.set(s.x,.62,s.z);s.body.rotation.set(-.25,YAW,.32);s.body.scale.setScalar(Math.max(.01,pop*clamp((s.gift?.5:1.1)-a,0,.25)*4));if(a>(s.gift?.5:1.1))s.on=false}}

/* ---- a flying book: whoever stands on it steers it ---- */
function crRest(b){b.g.position.set(b.x,b.y,b.z);b.g.rotation.set(0,b.ha,0);b.half[0].rotation.z=.13;b.half[1].rotation.z=-.13;b.g.scale.setScalar(CR_REST)}
/* a clear bit of ground near there: not in a wall and not under a roof */
function crLand(x,z){x=clamp(x,-36,36);z=clamp(z,-36,36);for(let r=0;r<11;r+=.8)for(let i=0,n=r?Math.ceil(r*5):1;i<n;i++){const a=i/n*6.283,X=x+Math.cos(a)*r,Z=z+Math.sin(a)*r,m=brRoomAt(X,Z);if(Math.max(Math.abs(X),Math.abs(Z))<37&&!brBad(X,Z,.95)&&(!m||m.open))return{x:X,z:Z}}return{x:0,z:9}}
function crFly(i,u,net=false){
  const b=CR.books[i];if(!b||b.u||!u)return;const g=u!==P&&(u.foe||u.goal);Object.assign(b,{u,k:0,v:3,land:null,a:!net&&Math.hypot(u.vx,u.vz)>1.5?Math.atan2(u.vx,u.vz):b.ha,to:g?{x:g.x,z:g.z}:null});if(brNear(u.x,u.z)){sfx('magic');sfx('flap');bwBurst(u.x,.4,u.z,8,.4,0xfff4dc,3.2,1.4,.6)}
  const ease_=q=>q*q*(3-2*q);
  brJump(u,{x:u.x,z:u.z,len:CR_AIR,h:0,net,rest:1.2,eye:b,s:()=>0,y:k=>.35+(CR_HIGH-.35)*ease_(clamp(k*4.2))*ease_(clamp((1-k)*4))+.2*Math.sin(b.k*38+2.6),
    fly(u,k){const h=u.hop,dt=(k-b.k)*h.len;b.k=k;
      if(u.net){const v=Math.hypot(u.vx,u.vz);if(v>2)b.a+=toyTurn(b.a,Math.atan2(u.vx,u.vz))*Math.min(1,dt*8);return}
      let w=b.a,top=12.5;if(u===P){if(Math.hypot(P.wx||0,P.wz||0)>.2)w=Math.atan2(P.wx,P.wz)}else if(b.to){const d=Math.hypot(b.to.x-h.x0,b.to.z-h.z0);if(d>1)w=Math.atan2(b.to.x-h.x0,b.to.z-h.z0);top=clamp(d*1.6,1.5,12.5)}
      if(k<.74){b.v=mrStep(b.v,top,dt*3.4);b.a+=clamp(toyTurn(b.a,w),-3.6*dt,3.6*dt);h.x0=clamp(h.x0+Math.sin(b.a)*b.v*dt,-36.5,36.5);h.z0=clamp(h.z0+Math.cos(b.a)*b.v*dt,-36.5,36.5)}
      else{if(!b.land)b.land=crLand(h.x0+Math.sin(b.a)*b.v*.24,h.z0+Math.cos(b.a)*b.v*.24);const e=1-Math.exp(-4.4*dt);h.x0+=(b.land.x-h.x0)*e;h.z0+=(b.land.z-h.z0)*e;b.v*=1-e}
      u.face=b.a},
    land(u){if(!u.net&&b.land){u.x=b.land.x;u.z=b.land.z}}});b.hop=u.hop}
function crBooks(dt){
  const t=G.time;
  for(const[i,b]of CR.books.entries()){const G_=b.g,[R,L]=b.half;
    if(b.u){const u=b.u;
      if(u.hop!==b.hop){b.u=null;b.cd=10;if(brNear(u.x,u.z)){sfx('flap');bwBurst(u.x,.4,u.z,9,.36,0xfff4dc,3.6,1.8,.7)}}
      else{const up=clamp(b.k*8),f=.2+up*.86*Math.sin(b.k*38);if(b.f0<0&&f>=0&&brNear(u.x,u.z))sfx('flap');b.f0=f;R.rotation.z=f;L.rotation.z=-f;G_.visible=u===P||!!u.shown;G_.position.set(u.x,(u.hopY||0)-.18,u.z);G_.rotation.set(-.07*Math.cos(b.k*38)*up,b.a,0);G_.scale.setScalar(CR_REST+(.96-CR_REST)*up);
        if(G_.visible&&Math.random()<dt*9)trail(u.x+rnd(-1,1),(u.hopY||0)-.3,u.z+rnd(-1,1),'gold',.6,1.3);continue}}
    if(b.cd>0){b.cd-=dt;b.s=b.cd>.6?Math.max(0,b.s-dt*3.6):1-Math.max(0,b.cd)/.6;
      /* it claps shut and is gone, and opens again where it lives */
      if(b.cd>.6&&b.s>0){const f=1.5*clamp((1-b.s)*2.2);R.rotation.z=f;L.rotation.z=-f}else if(b.cd<=.6){crRest(b);const f=.13+1.3*(1-b.s);R.rotation.z=f;L.rotation.z=-f}G_.visible=b.s>.01;G_.scale.setScalar(Math.max(.01,b.s*CR_REST));continue}
    /* at rest the pages lift a little */
    const f=.13+.05*Math.sin(t*1.7+i)+.16*Math.max(0,Math.sin(t*.9+i*2)-.82)*5;G_.visible=true;R.rotation.z=f;L.rotation.z=-f;G_.position.y=b.y+.05*Math.sin(t*1.7+i);
    if(bwLive())for(const u of bwAll()){if(u.net||u.hop||u.ride||u.pose||G.time<(u.hopT||0)||bwBusy(u)||Math.hypot(u.x-b.x,u.z-b.z)>1.35)continue;crFly(i,u);bwSay('f',i,bwId(u));break}}}

function crTick(dt){bwClock(CR,dt);BR_MAP.danger=[];crDials(dt);crStars(dt);brJumps(dt);crBooks(dt)}
function crReset(){bwReset();CR.t=0;CR.q.length=0;for(const d of CR.dials)Object.assign(d,{cd:0,k:1,aim:0});for(const s of CR.stars){s.on=false;s.g.visible=false}for(const b of CR.books){Object.assign(b,{cd:0,s:1,u:null,hop:null});b.g.visible=true;crRest(b)}}
const crToys=()=>CR.list||(CR.list=[...CR.dials.map(d=>({x:d.x,z:d.z,y:2.1,name:'star dial',get on(){return!(d.cd>0)}})),...CR.books.map(b=>({x:b.x,z:b.z,y:2,name:'flying book: steer it',get on(){return!b.u&&!(b.cd>0)}}))]);
const mrOut=(c,f)=>{c.fillStyle=f;c.strokeStyle='#1c1315';c.lineWidth=.9;c.fill();c.stroke()};
function crMark(c){
  for(const d of CR.dials)if(!(d.cd>0)){c.beginPath();for(let i=0;i<10;i++){const a=i*Math.PI/5-Math.PI/2+Math.PI/4,q=i%2?1.7:3.6;c.lineTo(d.x+Math.cos(a)*q,d.z+Math.sin(a)*q)}c.closePath();mrOut(c,'#ffd66b')}
  for(const b of CR.books)if(!b.u&&!(b.cd>0)){c.beginPath();c.rect(b.x-2.2,b.z-2.2,4.4,4.4);mrOut(c,'#c9a6ff')}}
function crHear(m){if(bwHear(CR,m))return;const[k,...a]=m;if(k==='d')crCall(a[0],null,a[1]);if(k==='w')crStar(a[0],a[1],a[2],!!a[3]);if(k==='f')crFly(a[0],bwGet(a[1]),true)}
/* rivals: a dial when somebody is about, a book for a long way. Running from the zone they stop for nothing but the book */
const mrNear=(u,l,d)=>u.why==='zone'&&l!==CR.books?null:l.find(q=>!(q.cd>0)&&!q.u&&Math.hypot(q.x-u.x,q.z-u.z)<d&&Math.hypot(q.x-BR.storm.x,q.z-BR.storm.z)<BR.storm.r-1&&brWalk(u.x,u.z,q.x,q.z,.5))||null;
function crShort(u,x,z){
  if(u.hop)return null;const f=u.foe&&(u.foe.cls||u.foe.isMe)?u.foe:null;if(f){const d=Math.hypot(f.x-u.x,f.z-u.z);return d>4&&d<22?mrNear(u,CR.dials,8):null}
  return mrNear(u,CR.dials,6)||(Math.hypot(x-u.x,z-u.z)>16&&G.time>(u.hopT||0)+4?mrNear(u,CR.books,9):null)}

/* ================= the hollow wood ================= */
const FW_STAGS=[[-22,16,2.5],[10,-28,-.6],[21,25,-1.7]],FW_JARS=[[-20,-6.5],[25,-12],[-2,31]],FW_LIT=7.5;
const FX={stags:[],jars:[],go:[],list:null,fly:null,halo:null};
const FW_STAG={l:FX.stags,say:'r',bye:'q',ctrl:true,T:30,v0:4,max:14.5,acc:28,turn:7.5,seat:.98,
  on(s,u){sfx('hop');sfx('trot');bwBurst(u.x,.3,u.z,7,.36,0xc9b489,2.8,1.2,.6)},
  off(s){sfx('whump');bwBurst(s.x,.9,s.z,12,.55,0xbfe3b0,3.8,2,.8)},
  /* antlers: 50 impact damage, up and over */
  hit(e,s,o){if(!bwHit(e,50,s.x-Math.sin(s.a),s.z-Math.cos(s.a),0,o))return false;if(brNear(e.x,e.z)){bwBurst(e.x,1.1,e.z,10,.5,0xffd36a,4.2,2,.7);ringFx(e.x,e.z,0xffb85c,.6,2.8,.4,.8)}if(e===P?P.alive:e.state!=='dead')bwToss(e,s.a+(toyTurn(s.a,Math.atan2(e.x-s.x,e.z-s.z))>0?.45:-.45),5.5,2.4,.7);return true},
  /* water ahead and a bank behind it: jump */
  look(s,u,dt){
    if(s.leap>0){s.leap-=dt;return}const S=Math.sin(s.a),C=Math.cos(s.a);if(fwDeep(u.x+S*1.3,u.z+C*1.3)>.45)return;
    for(let q=2;q<10.5;q+=.4){const X=u.x+S*q,Z=u.z+C*q;if(brInWall(X,Z,.7)||Math.max(Math.abs(X),Math.abs(Z))>37.5)return;if(fwDeep(X,Z)>.9){s.v=Math.max(s.v,10);s.leap=q/s.v;return}}},
  step(s,u,dt,near){
    const over=fwDeep(u.x,u.z)<.35||fwDeep(u.x+Math.sin(s.a)*1.5,u.z+Math.cos(s.a)*1.5)<.35;s.up=mrStep(s.up||0,over&&s.v>6?1:0,dt*8);const p0=s.ph||0;s.ph=p0+dt*(s.v*.9+(s.v>.8?2:0));
    if(near&&s.v>1.5&&s.up<.3&&Math.floor(p0/Math.PI)!==Math.floor(s.ph/Math.PI)){sfx('trot');for(let i=0;i<2;i++)bwPuff(s.x-Math.sin(s.a)*.9+rnd(-.4,.4),.2,s.z-Math.cos(s.a)*.9+rnd(-.4,.4),rnd(.24,.4),0xc9b489,-Math.sin(s.a)*2,1.1,-Math.cos(s.a)*2,.55)}
    return Math.min(1,s.v/5)*.24*Math.abs(Math.sin(s.ph))*(1-s.up)+s.up*1.55},
  /* legs, neck and body, standing or running */
  idle(s,dt){
    const run=s.u&&s.v>.8?1:0,t=G.time+s.hx,up=run*(s.up||0),ph=s.ph||0;s.run=mrStep(s.run||0,run,dt*10);const r=s.run,g=.9*clamp(Math.sin(t*.42)*3-1.2)*(1-r),nib=g*.07*Math.sin(t*7);
    s.neck.rotation.x=g*1.5+nib+r*(.16+.12*Math.sin(ph*1+.7))+up*.12;s.neck.rotation.y=(1-r)*(1-g)*.28*Math.sin(t*.9);
    s.legF.rotation.x=r*(1-up)*.85*Math.sin(ph)-up*1.05;s.legB.rotation.x=r*(1-up)*.85*Math.sin(ph+2.5)+up*.95;s.pitch=r*(1-up)*.08*Math.sin(ph+.8)-up*.1}};

function fwWild(kit,mats){
  const{at,add,B,C,K,O,I,ring,wall,flat,loose,PI}=kit,V=(a)=>new THREE.Vector3(...a),Y=new THREE.Vector3(0,1,0);FX.list=null;
  Object.assign(mats,{hide:gemMat('#d79a63','#7d4a35',.1),cream:gemMat('#fbeed3','#c2a27c',.1),jarB:gemMat('#8be0cf','#2b8a86',.1)});for(const k of['hide','cream','jarB'])mats[k].uniforms.uSpec.value=0;
  const stick=(m,a,b,r0,r1,n=5)=>{const p=V(a),q=V(b),d=q.clone().sub(p),e=new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(Y,d.clone().normalize()),'YXZ'),c=p.add(q).multiplyScalar(.5);add(m,C(r0,r1,d.length(),n),c.x,c.y,c.z,e.x,e.y,e.z)};
  FX.stags=FW_STAG.l=FW_STAGS.map(d=>{const s=rideNew(d),g=s.g=new THREE.Group();Object.assign(s,{up:0,leap:0,ph:0,run:0});flat(s.hx,s.hz,.9,.9);
    g.add(mrPart(loose,()=>{add('hide',I(1,1),0,1.38,-.12,0,0,0,[.52,.54,.98]);add('hide',I(1,1),0,1.46,.5,0,0,0,[.47,.55,.55]);add('cream',I(1,1),0,1.2,-.05,0,0,0,[.44,.44,.86],false);add('cream',K(.17,.52,5),0,1.62,-1.12,-.8,0,0);
      add('clothR',C(.6,.6,.78,12),0,1.4,-.12,PI/2);for(const q of[-1,1])add('gold',C(.63,.63,.1,12),0,1.4,-.12+q*.4,PI/2,0,0,1,false)}));
    s.neck=mrPart(loose,()=>{stick('hide',[0,-.1,-.05],[0,.92,.5],.36,.22,7);add('cream',I(1,1),0,.08,.22,0,0,0,[.33,.42,.3]);add('hide',I(1,1),0,1.06,.62,0,0,0,[.27,.27,.34]);add('hide',C(.2,.13,.42,7),0,.98,.98,PI/2+.2);add('dark',O(.11),0,.99,1.21,0,0,0,1,false);
      for(const q of[-1,1]){add('hide',K(.1,.4,4),q*.36,1.2,.5,0,0,-q*1.15);const f=(a,b,r0,r1)=>stick('gold',[q*a[0],a[1],a[2]],[q*b[0],b[1],b[2]],r0,r1);f([.13,1.24,.5],[.52,1.72,.3],.085,.07);f([.52,1.72,.3],[.62,2.3,.46],.07,.02);f([.34,1.5,.4],[.3,1.86,.72],.055,.015);f([.52,1.72,.3],[.96,2.02,.3],.055,.015)}
      ring('clothR',.33,.09,0,.34,.2,PI/2-.5,0,0,12)});s.neck.position.set(0,1.6,.72);g.add(s.neck);
    for(const[k,z]of[['legF',.52],['legB',-.72]]){const m=s[k]=mrPart(loose,()=>{for(const q of[-1,1]){add('hide',C(.1,.17,1.02,6),q*.25,-.44,0);add('dark',C(.14,.12,.2,6),q*.25,-1.02,0)}});m.position.set(0,1.12,z);g.add(m)}
    g.rotation.order='YXZ';g.position.set(s.x,0,s.z);g.rotation.y=s.a;BRM.parts.push(g);return s});
  /* the jars: a big one on a stump, with a lid that comes off */
  const glass=new THREE.MeshLambertMaterial({color:0xc4f2ea,emissive:0x5fae9c,emissiveIntensity:.35,transparent:true,opacity:.42,depthWrite:false,side:THREE.DoubleSide}),shape=new THREE.LatheGeometry([[0,0],[.66,0],[.78,.14],[.8,1.05],[.7,1.3],[.52,1.42],[.52,1.56]].map(([x,y])=>new THREE.Vector2(x,y)),12);
  FX.jars=FW_JARS.map(([x,z])=>{at(x,0,z,0,x,0,()=>{add('barkD',C(1.02,.88,.62,9),0,.31,0);add('woodL',C(.8,.8,.06,9),0,.65,0,0,0,0,1,false);for(let i=0;i<4;i++)add('barkD',B(.34,.26,.7),Math.sin(i*1.6)*1,.1,Math.cos(i*1.6)*1,.2,i*1.6,0);ring('jarB',.74,.09,0,.75,0,PI/2,0,0,12);ring('gold',.55,.08,0,2.12,0,PI/2,0,0,12);ring('clothR',.62,.06,0,2,0,PI/2,0,0,12)});wall(x,z,1.7,1.7,{round:.9});flat(x,z,1,1);
    const lid=loose(()=>{add('woodL',C(.5,.6,.3,10),0,.12,0);add('wood',C(.2,.26,.2,7),0,.36,0)}),g=new THREE.Mesh(shape,glass);g.position.set(x,.68,z);g.renderOrder=3;BRM.parts.push(g);lid.position.set(x,2.16,z);lid.rotation.order='YXZ';return{x,z,cd:0,t:9,fill:1,lid,g}});
  const n=FX.jars.length*12+90,im=(geo,mat)=>{const m=new THREE.InstancedMesh(geo,mat,n);m.frustumCulled=false;m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);m.count=0;BRM.parts.push(m);return m};
  FX.halo=im(new THREE.IcosahedronGeometry(.3,1),bwGlow(0xffe45e,.34));FX.fly=im(new THREE.OctahedronGeometry(.15),new THREE.MeshBasicMaterial({color:0xfff280,toneMapped:false}));FX.fly.instanceMatrix=FX.halo.instanceMatrix;FX.fly.renderOrder=5;FX.halo.renderOrder=4}

/* ---- the jar: whoever stands by it lets them out ---- */
function fwOpen(i,u,ids){
  const j=FX.jars[i];if(!j)return;Object.assign(j,{cd:20,t:0,fill:0});if(brNear(j.x,j.z)){sfx('magic');sfx('hop');ringFx(j.x,j.z,0xffe45e,.6,3,.5,.9);if(u===P&&ids.length)popNum(j.x,3.1,j.z,'foes revealed!','say','#ffe45e')}
  for(const[n,id]of ids.entries()){const e=bwGet(id);if(!e)continue;FX.go=FX.go.filter(q=>q.e!==e);FX.go.push({e,t:-.12*n,x:j.x,z:j.z,s:n*1.7});if(e===P){sfx('spark');popNum(P.x,3,P.z,'spotted!','say','#ffe45e')}}}
function fwJars(dt){
  const m=FX.halo;let n=0;const put=(x,y,z,s)=>{if(n<m.instanceMatrix.count)bwPut(m,n++,x,y,z,0,G.time*3+n,0,s)},t=G.time;
  for(const[i,j]of FX.jars.entries()){j.cd=Math.max(0,j.cd-dt);j.t+=dt;j.fill=j.cd>3?0:clamp((3-j.cd)/2.6);
    /* the lid flies off, lies beside the stump, and is put back when they are home */
    const k=clamp(j.t/.7),home=clamp((1.2-j.cd)/.5),e=j.cd>0?k*(1-home):0;j.lid.position.set(j.x+e*1.15,2.16+4*1.5*e*(1-e)-e*2.02,j.z+e*1.05);j.lid.rotation.set(e*6.5,e*2,0);
    if(brNear(j.x,j.z)&&j.fill>0)for(let q=0;q<12;q++){const a=q*2.4+t*(.7+q%3*.3),r=.42*Math.abs(Math.sin(t*.6+q*1.3));put(j.x+Math.cos(a)*r,1.3+.42*Math.sin(t*.9+q*2.1),j.z+Math.sin(a)*r,j.fill*(.6+.4*Math.sin(t*4+q*1.9)))}
    if(j.cd>0||!bwLive())continue;
    for(const u of bwAll()){if(u.net||u.hop||u.ride||u.pose||bwBusy(u)||Math.hypot(u.x-j.x,u.z-j.z)>2)continue;
      /* everybody within thirty steps, or the nearest one there is */
      const o=u===P?BR.me:u,l=bwAll().filter(e=>e!==u&&!brMate(o,e===P?BR.me:e)).map(e=>[Math.hypot(e.x-j.x,e.z-j.z),e]).sort((a,b)=>a[0]-b[0]),ids=l.filter(([d],q)=>q===0||d<30).slice(0,8).map(q=>bwId(q[1]));fwOpen(i,u,ids);bwSay('y',i,bwId(u),ids);break}}
  FX.go=FX.go.filter(q=>{q.t+=dt;const e=q.e,up=e===P?P.alive:e.state!=='dead';if(q.t>FW_LIT||!up)return false;if(q.t<0)return true;
    const k=clamp(q.t/1.15),s=k*k*(3-2*k),bye=clamp(FW_LIT-q.t,0,.6)/.6;if(k>=1&&!BR.over)brOpen(e===P?BR.me:e,.3);
    const cx=q.x+(e.x-q.x)*s,cz=q.z+(e.z-q.z)*s;if(!brNear(cx,cz)||k>=1&&e!==P&&!e.shown)return true;
    for(let i=0;i<9;i++){const a=i*.698+t*(2.4+i%3*.5)+q.s,r=(1.05+.28*Math.sin(t*2.1+i*1.7))*(k<1?.45+.55*k:1)+(1-bye)*1.4,lag=k<1?i*.05*(1-k):0;put(cx+Math.cos(a)*r-(e.x-q.x)*lag,(e.hopY||0)*s+1.35+.95*Math.sin(t*1.6+i*2.1)+Math.sin(k*Math.PI)*1.8+(1-bye)*2,cz+Math.sin(a)*r-(e.z-q.z)*lag,bye*(.9+.35*Math.sin(t*5+i*2)))}return true});
  m.count=FX.fly.count=n;m.visible=FX.fly.visible=n>0;m.instanceMatrix.needsUpdate=true}

function fwWildTick(dt){BR_MAP.danger=[];rides(FW_STAG,dt);fwJars(dt)}
function fwWildReset(){FX.stags.forEach(rideHome);FX.go.length=0;for(const j of FX.jars)Object.assign(j,{cd:0,t:9,fill:1})}
const fwToys=()=>FX.list||(FX.list=[...FX.stags.map(s=>({x:s.hx,z:s.hz,y:4.2,name:'wild stag: hop on',get on(){return!s.u&&!(s.wait>0)}})),...FX.jars.map(j=>({x:j.x,z:j.z,y:3,name:'firefly jar: reveals foes',get on(){return!(j.cd>0)}})),...FW.pads.map(p=>({x:p.x,z:p.z,y:2.3,name:'bounce mushroom',on:true}))]);
function fwMark(c){
  for(const s of FX.stags)if(!s.u&&!(s.wait>0)){c.beginPath();c.moveTo(s.hx-3,s.hz-3);c.lineTo(s.hx+2.6,s.hz-.6);c.lineTo(s.hx-.6,s.hz+2.6);c.closePath();mrOut(c,'#ffb56b')}
  for(const j of FX.jars)if(!(j.cd>0)){c.beginPath();c.arc(j.x,j.z,2.1,0,7);mrOut(c,'#ffe45e')}
  for(const q of FX.go)if(q.t>1&&q.e!==P){c.beginPath();c.arc(q.e.x,q.e.z,2.3+.5*Math.sin(G.time*8),0,7);mrOut(c,'#ff6a5c')}}
function fwHear(m){if(bwHear(FX,m))return;const[k,...a]=m;if(k==='r')rideOn(FW_STAG,a[0],bwGet(a[1]),a[2]);if(k==='q')rideOff(FW_STAG,a[0],false);if(k==='y')fwOpen(a[0],bwGet(a[1]),a[2])}
function fwWant(u,x,z){const s=rideWant(FW_STAG,u,x,z);if(s)return s;return u.foe?null:mrNear(u,FX.jars,9)}
