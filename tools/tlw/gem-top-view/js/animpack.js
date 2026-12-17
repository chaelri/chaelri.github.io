/* animation pack (portrait/app mode only). Loaded after skillfx.js. No camera motion, no screen flashes, no numbers.
   Toolkit: ring, poly (rune circle), arc (crescent slash), rays, xbar, beam, sparks.  Everything lies flat on the ground and is seen from above.
   Sword actives: whirl cleave quake gnova triplex rush rising xmark.  Bow: fan rain snipe.  Passives: orbit bolt pulse meteor turret.
   Plus: basic swing, hit ring, kill pop, level-up confetti, heal spiral, gem pickup, elite embers, chest sparkle, boss rune, hero ground ring, orbit + blade tracks. */
(function(){
if(!window.APP||!window.__S||!window.__spark)return;
const S=window.__S,spark=window.__spark,PAL=window.__PAL,RAD=window.__RAD;
const ease=x=>1-Math.pow(1-x,3),cl=x=>Math.max(0,Math.min(1,x));
const D=[],GC={};window.__D=D;
const gRing=w=>GC['r'+w]||(GC['r'+w]=new THREE.RingGeometry(1-w,1,56));
const gPoly=(n,w)=>GC['p'+n+'_'+w]||(GC['p'+n+'_'+w]=new THREE.RingGeometry(1-w,1,n,1));
const gPlane=new THREE.PlaneGeometry(1,1);
const mat=(c,o)=>new THREE.MeshBasicMaterial({color:c,transparent:true,opacity:o,depthWrite:false,side:THREE.DoubleSide,blending:THREE.AdditiveBlending});
function put(o,x,z,life,fn,own){if(D.length>150){for(const q of own||[])q.dispose&&q.dispose();return null}o.rotation.x=-Math.PI/2;o.position.set(x,.08,z);o.renderOrder=3;scene.add(o);D.push({o,t:0,life,fn,own});return o}
function ring(x,z,c,r0,r1,life,w=.08,op=.9){const m=new THREE.Mesh(gRing(w),mat(c,op));return put(m,x,z,life,(o,k)=>{const s=Math.max(.01,r0+(r1-r0)*ease(k));o.scale.set(s,s,1);o.material.opacity=op*Math.pow(1-k,1.3)},[m.material])}
function poly(x,z,c,n,r0,r1,life,spin=0,w=.1,op=.9){const m=new THREE.Mesh(gPoly(n,w),mat(c,op));return put(m,x,z,life,(o,k)=>{const s=Math.max(.01,r0+(r1-r0)*ease(k));o.scale.set(s,s,1);o.rotation.z=spin*k;o.material.opacity=op*Math.pow(1-k,1.2)},[m.material])}
function arc(x,z,face,c,r,span,life,sweep=0,w=.5,op=.95){const g=new THREE.RingGeometry(1-w,1,28,1,face-Math.PI/2-span/2,span),m=new THREE.Mesh(g,mat(c,op));return put(m,x,z,life,(o,k)=>{const s=r*(.7+.3*ease(k));o.scale.set(s,s,1);o.rotation.z=sweep*(k-.5);o.material.opacity=op*Math.pow(1-k,1.4)},[g,m.material])}
function rays(x,z,c,n,len,life,w=.05,op=.9,a0=0,span=Math.PI*2){const g=new THREE.Group(),mt=mat(c,op);for(let i=0;i<n;i++){const a=a0+(n>1?i/(span>=6.28?n:n-1):0)*span,p=new THREE.Mesh(gPlane,mt);p.scale.set(1,w,1);p.position.set(Math.cos(a)*.5,Math.sin(a)*.5,0);p.rotation.z=a;g.add(p)}
  return put(g,x,z,life,(o,k)=>{const s=Math.max(.01,len*ease(k));o.scale.set(s,s,1);mt.opacity=op*Math.pow(1-k,1.2)},[mt])}
function beam(x1,z1,x2,z2,c,w,life,op=.9){const dx=x2-x1,dz=z2-z1,d=Math.hypot(dx,dz)||.01,mt=mat(c,op),m=new THREE.Mesh(gPlane,mt);m.scale.set(d,w,1);m.rotation.z=Math.atan2(-dz,dx);
  const o=put(m,(x1+x2)/2,(z1+z2)/2,life,(q,k)=>{q.scale.y=w*(1-k*.7);mt.opacity=op*Math.pow(1-k,1.2)},[mt]);if(o)o.rotation.z=Math.atan2(-dz,dx);return o}
function xbar(x,z,c,len,rot,life,w=.35,op=.9){const g=new THREE.Group(),mt=mat(c,op);for(const s of[1,-1]){const p=new THREE.Mesh(gPlane,mt);p.scale.set(len,w,1);p.rotation.z=rot+s*Math.PI/4;g.add(p)}
  return put(g,x,z,life,(o,k)=>{const s=.3+.7*ease(k<.25?k*4:1);o.scale.set(s,s,1);mt.opacity=op*Math.pow(1-k,1.3)},[mt])}
const later=(ms,fn)=>{const id=G.runId;setTimeout(()=>{if(id===G.runId&&!G.title)fn()},ms)};
const hex=h=>h;
const pf=()=>P.face,fx=Math.sin,fz=Math.cos;

/* ---------- skill signatures ---------- */
const SIG={
  whirl(f,c,R){poly(P.x,P.z,c,6,.6,R,.6,3.2,.12);ring(P.x,P.z,0xffffff,.3,R*.6,.35,.06,.6);for(let i=0;i<3;i++)arc(P.x,P.z,f+i*2.094,c,R*.95,1.5,.55,Math.PI*1.8,.45,.8)},
  cleave(f,c,R){arc(P.x,P.z,f,c,R,2.4,.42,.7,.55);arc(P.x,P.z,f,0xffffff,R*.78,1.6,.3,.5,.4,.7);arc(P.x,P.z,f,c,R*1.1,2.9,.6,.3,.12,.5);for(let i=-3;i<=3;i++)spark(P.x+fx(f+i*.38)*R*.9,.8,P.z+fz(f+i*.38)*R*.9,c,2,2,.4,1)},
  quake(f,c,R){rays(P.x,P.z,c,11,R,.6,.06,.85);ring(P.x,P.z,c,.4,R,.5,.1);later(140,()=>ring(P.x,P.z,0xfff2c8,.4,R*1.25,.5,.06,.6));spark(P.x,.3,P.z,c,26,R*.9,.7,3.4)},
  gnova(f,c,R){rays(P.x,P.z,c,16,R*1.1,.5,.05,.9);rays(P.x,P.z,0xffffff,8,R*.7,.35,.04,.7,.2);ring(P.x,P.z,c,.5,R,.5,.1);poly(P.x,P.z,0xffffff,8,.4,R*.8,.55,-2.4,.08,.7)},
  triplex(f,c,R){for(const d of[-.6,0,.6]){const a=f+d,x=P.x+fx(a)*4.6,z=P.z+fz(a)*4.6;later((d+.6)*180,()=>{xbar(x,z,c,2.6,Math.PI/2+YAW,.5,.3);ring(x,z,0xffffff,.2,1.4,.3,.06,.7);spark(x,.5,z,c,8,3,.4,2)})}},
  rush(f,c,R){const x2=P.x+fx(f)*6,z2=P.z+fz(f)*6;beam(P.x,P.z,x2,z2,c,.9,.35,.8);beam(P.x,P.z,x2,z2,0xffffff,.3,.3,.9);arc(P.x,P.z,f+Math.PI,c,1.8,2.2,.35,0,.5,.7);for(let i=0;i<8;i++)spark(P.x+fx(f)*i*.8,.7,P.z+fz(f)*i*.8,c,2,1.5,.45,1)},
  rising(f,c,R){ring(P.x,P.z,c,R*1.4,.4,.45,.1);ring(P.x,P.z,0xffffff,R*.9,.2,.35,.06,.7);arc(P.x,P.z,f,c,R*.9,2.6,.4,-.6,.4);spark(P.x,.4,P.z,c,22,2.2,.8,6)},
  xmark(f,c,R){const q=Math.PI/2+YAW;xbar(P.x,P.z,c,R*2.1,q,.95,.45);xbar(P.x,P.z,0xffffff,R*1.6,q,.7,.14,.7);ring(P.x,P.z,c,.5,R,.7,.07,.7);spark(P.x,.4,P.z,c,18,R*.8,.6,3)},
  fan(f,c,R){for(let i=0;i<5;i++){const a=f-.6+i*.3;beam(P.x,P.z,P.x+fx(a)*9,P.z+fz(a)*9,c,.35,.3,.8)}ring(P.x,P.z,c,.3,2,.3,.06,.7)},
  rain(f,c,R){for(let i=0;i<7;i++){const a=rnd(0,6.28),d=rnd(2,6),x=P.x+fx(a)*d,z=P.z+fz(a)*d;later(i*70,()=>{ring(x,z,c,1.6,.3,.35,.08,.8);spark(x,.6,z,c,5,2,.4,3)})}},
  snipe(f,c,R){beam(P.x,P.z,P.x+fx(f)*14,P.z+fz(f)*14,0xffffff,.5,.28,.95);beam(P.x,P.z,P.x+fx(f)*14,P.z+fz(f)*14,0x8fe7ff,1.1,.35,.5);ring(P.x,P.z,0xffffff,.2,1.6,.25,.06,.8)}
};
const ca=castActive;castActive=function(k){const b=(P.acd&&P.acd[k])||0,r=ca.apply(this,arguments);
  if(P.acd&&(P.acd[k]||0)>b&&SIG[k])SIG[k](P.face,PAL[k]||0xffe9a8,RAD[k]||4);return r};

/* ---------- passives ---------- */
const bf=boltFx;boltFx=function(a,b,el){const r=bf.apply(this,arguments);beam(a.x,a.z,b.x,b.z,0xfff06a,.55,.3,.55);beam(a.x,a.z,b.x,b.z,0xffffff,.18,.22,.9);spark(b.x,.9,b.z,0xfff06a,9,4,.4,2);ring(b.x,b.z,0xfff06a,.2,1.2,.25,.08,.8);return r};
const FIRE={
  pulse(){const R=3.5+U.pulse,c=0x8fe7ff;poly(P.x,P.z,c,6,.5,R,.6,1.6,.1);poly(P.x,P.z,0xffffff,6,.3,R*.7,.45,-1.6,.06,.7);spark(P.x,.8,P.z,0xe8fbff,28,R*1.2,.9,2);ring(P.x,P.z,c,R*.2,R*1.1,.9,.03,.35)},
  meteor(){},
  turret(){poly(P.x,P.z,0xf5c76b,5,.3,2.2,.7,2.2,.1);rays(P.x,P.z,0xf5c76b,5,2.2,.5,.05,.8)}
};
const prev={pulse:0,meteor:0,turret:0};
const trackF=new Set(),seenArrows=new WeakSet();
function monitors(dt){
  for(const k of['pulse','meteor','turret']){const v=SKT[k];if(U[k]&&v>prev[k]+.3&&FIRE[k])FIRE[k]();prev[k]=v}
  for(const f of falls){if(f.big&&!f._seen){f._seen=true;trackF.add(f);const R=f.r||2.5;poly(f.x,f.z,0xff6a4a,8,R*1.8,R*.7,.9,2.4,.12,.8);ring(f.x,f.z,0xff9a6a,R*1.2,R*.5,.9,.05,.6)}}
  for(const f of [...trackF])if(!falls.includes(f)){trackF.delete(f);const R=f.r||2.5;ring(f.x,f.z,0xff7a45,.5,R*1.6,.5,.12);ring(f.x,f.z,0xffd9a0,.3,R,.35,.06,.8);rays(f.x,f.z,0xffb070,12,R*1.5,.45,.06,.85);spark(f.x,.5,f.z,0xff9a4a,30,R*2.2,.8,5)}
  for(const a of arrows)if(a.skill&&!seenArrows.has(a)){seenArrows.add(a);spark(a.x,1.1,a.z,0xf5c76b,4,2,.25,1);ring(a.x,a.z,0xf5c76b,.2,.8,.2,.1,.7)}
}

/* ---------- permanent ground tracks: orbit, blades, hero ring ---------- */
const mk=(c,w,seg)=>{const m=new THREE.Mesh(new THREE.RingGeometry(1-w,1,seg||56),mat(c,.15));m.rotation.x=-Math.PI/2;m.renderOrder=2;m.visible=false;scene.add(m);return m};
const orbitTrack=mk(0x7dffb0,.03),bladeTrack=mk(0xffe48a,.03),heroRing=mk(0xfff2c8,.07);heroRing.visible=true;

/* ---------- basic swing, hit ring, kill pop, level-up, heal, pickup ---------- */
let budget=0,pAtk=-1,lastOrbs=0;
const he=hitEnemy;hitEnemy=function(e,base,o){const r=he.apply(this,arguments);if(budget>0&&e&&e.state!=='dead'){budget--;ring(e.x,e.z,0xffffff,.15,.9,.2,.14,.65)}return r};
const ke=killEnemy;killEnemy=function(e,quiet){const r=ke.apply(this,arguments);
  if(e&&!quiet&&!e.T.boss&&budget>0){budget--;const c=e.cB?e.cB.getHex():0xffe9a8;ring(e.x,e.z,c,.3,1.7,.28,.1,.8);spark(e.x,.7,e.z,c,8,3.6,.45,2)}return r};
const gx=gainXp;gainXp=function(){const l0=P.lv,r=gx.apply(this,arguments);
  if(P.lv!==l0){const cs=[0xffd45a,0xff8fb8,0x8fe7ff,0xb8ff9a,0xd8c6ff];for(const c of cs)spark(P.x,.6,P.z,c,9,6.5,1,3.5);
    ring(P.x,P.z,0xf5c76b,.4,5,.7,.07);later(130,()=>ring(P.x,P.z,0xffffff,.3,3.6,.6,.05,.7));later(260,()=>poly(P.x,P.z,0xf5c76b,12,.4,6,.8,1.4,.06,.8))}
  return r};
const hl=healPlayer;healPlayer=function(){const a=P.hp,r=hl.apply(this,arguments);if(P.hp>a+3){spark(P.x,.2,P.z,0x7dffa8,14,1.4,1,3.4);ring(P.x,P.z,0x7dffa8,.3,2.2,.5,.05,.6)}return r};
const sbm=spawnBoss;spawnBoss=function(){const r=sbm.apply(this,arguments);const b=G.boss;if(b){const x=b.x,z=b.z;poly(x,z,0xff4a62,8,9,2,1.6,2.4,.05,.8);poly(x,z,0xff9aa8,12,6,1.5,1.5,-1.8,.06,.7);rays(x,z,0xff4a62,12,10,1.2,.07,.8);spark(x,.3,z,0xff4a62,40,6,1.1,5)}return r};

/* ---------- the frame ---------- */
const cs=camStep;camStep=function(dt){cs(dt);
  dt=Math.min(dt,.1);budget=6;
  if(G.title||G.paused)return;
  for(let i=D.length-1;i>=0;i--){const d=D[i];d.t+=dt;const k=d.t/d.life;if(k>=1){scene.remove(d.o);for(const q of d.own||[])q.dispose&&q.dispose();if(d.o.geometry&&!GC_has(d.o.geometry))d.o.geometry.dispose();D.splice(i,1);continue}d.fn(d.o,k)}
  const t=performance.now()/1000;
  monitors(dt);
  /* basic swing: a crescent in the facing direction */
  if(P.weapon==='sword'&&P.atkT>=0&&pAtk<0)arc(P.x,P.z,P.face,0xfff2c8,WEAP.sword.reach+.4,1.7,.22,.6,.4,.7);
  pAtk=P.atkT;
  /* gem pickup */
  if(xpOrbs.length<lastOrbs&&P.alive){spark(P.x,.8,P.z,0xfff0a0,4,2.4,.3,1.4);if(budget>0){budget--;ring(P.x,P.z,0xfff0a0,.2,1,.18,.12,.6)}}
  lastOrbs=xpOrbs.length;
  /* orbit gems + blades leave comet tails, and their tracks show faintly */
  for(const m of orbitM)spark(m.position.x,1,m.position.z,0x7dffb0,1,.4,.35,0);
  for(const m of S.blades)spark(m.position.x,.9,m.position.z,0xffe48a,1,.4,.3,0);
  orbitTrack.visible=orbitM.length>0;if(orbitTrack.visible){orbitTrack.position.set(P.x,.06,P.z);orbitTrack.scale.set(2.3,2.3,1);orbitTrack.material.opacity=.12+.05*Math.sin(t*2)}
  const bl=S.blades.length>0;bladeTrack.visible=bl;if(bl){const r=2.5+.12*P.lv;bladeTrack.position.set(P.x,.06,P.z);bladeTrack.scale.set(r,r,1);bladeTrack.material.opacity=.1+.04*Math.sin(t*2.6)}
  /* hero ground ring: breathes, brighter with the combo */
  heroRing.position.set(P.x,.05,P.z);const hs=1.3+.06*Math.sin(t*2.2);heroRing.scale.set(hs,hs,1);heroRing.material.opacity=P.alive?.1+Math.min(.25,(P.combo||0)*.005):0;
  /* embers on elites, sparkle on the chest golem */
  for(const e of enemies){if(e.state==='spawn'||!(e.elite||e.chest))continue;e._em=(e._em||0)-dt;if(e._em<=0){e._em=e.chest?.1:.2;spark(e.x+rnd(-.5,.5),.6,e.z+rnd(-.5,.5),e.chest?0xffe08a:0xf5c76b,e.chest?2:1,.7,.8,1.8)}}
};
function GC_has(g){for(const k in GC)if(GC[k]===g)return true;return false}
})();
