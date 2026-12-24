'use strict';
/* ================= royale: things a map can do to you, and things you can use =================
   Shared by the bay, the sands and the fair.
   - snowed under: somebody hit by snow wears it for a few seconds, walks slower and cannot see (white on your own screen, no aim for a rival)
   - a pose: a hero held or thrown as a whole, down a cannon or through the air
   - puffs: small round clouds of smoke, snow and sand, one mesh for all of them
   - one sign for everything you can use: a gold arrow bouncing over it, gone while it recharges, and its name the first time you walk up to it */
Object.assign(SND,{bell:[[['impactBell_heavy',.75,1.2],['bong',.4,1.05]]],boom:[[['explosionCrunch',.7,.85],['lowFrequency_explosion',.45,1.2]]],whump:[[['impactSoft_heavy',.7,.75],['cloth',.5,.7]]],hop:[[['cloth',.6,1.3],['impactWood_light',.35,.9]]],magic:[[['maximize',.5,.85],['forceField',.4,1.1]]],gulp:[[['slime',.6,.7],['cloth',.4,.6]]]});
const TOY={g:null,puffs:[],snowed:new Set(),seen:new Set(),veil:null,anims:[]};
const toyBack=(geo,n,col)=>{const m=new THREE.InstancedMesh(geo,new THREE.MeshBasicMaterial({color:col,side:THREE.BackSide}),n);m.frustumCulled=false;return m};
function toyMake(){
  const g=TOY.g=new THREE.Group(),im=(geo,mat,n)=>{const m=new THREE.InstancedMesh(geo,mat,n);m.frustumCulled=false;g.add(m);return m},I=new THREE.IcosahedronGeometry(1,1);
  TOY.pf=im(I,new THREE.MeshLambertMaterial({color:0xe6e6e6,emissive:0xb9cdea,emissiveIntensity:.13}),90);TOY.pf.setColorAt(0,new THREE.Color(1,1,1));
  /* clumps of snow: a white fill and the same dark outline everybody has */
  TOY.sn=im(I,new THREE.MeshLambertMaterial({color:0xdfe8f5,emissive:0x8fb0de,emissiveIntensity:.22}),126);TOY.so=toyBack(I.clone().scale(1.14,1.14,1.14),126,0x3a4358);TOY.so.instanceMatrix=TOY.sn.instanceMatrix;g.add(TOY.so);
  /* a flat arrow that always faces you */
  const sh=k=>{const s=new THREE.Shape(),q=[[0,-.62-k*1.5],[.62+k*1.9,.06+k*.72],[.26+k,.06+k*.72],[.26+k,.62+k],[-.26-k,.62+k],[-.26-k,.06+k*.72],[-.62-k*1.9,.06+k*.72]];q.forEach(([x,y],i)=>i?s.lineTo(x,y):s.moveTo(x,y));return new THREE.ShapeGeometry(s)};
  TOY.ar=im(sh(0),new THREE.MeshBasicMaterial({color:0xffc93f}),16);TOY.ao=new THREE.InstancedMesh(sh(.1).translate(0,0,-.05),new THREE.MeshBasicMaterial({color:0x33231c}),16);TOY.ao.frustumCulled=false;TOY.ao.instanceMatrix=TOY.ar.instanceMatrix;g.add(TOY.ao);
  for(const m of[TOY.pf,TOY.sn,TOY.ar])m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);scene.add(g)}

/* ---- puffs ---- */
const toyC=new THREE.Color();
function bwPuff(x,y,z,s=.5,col=0xffffff,vx=0,vy=.7,vz=0,life=.8){if(TOY.puffs.length<90&&brNear(x,z))TOY.puffs.push({x,y,z,s,col,vx,vy,vz,life,t:0,a:Math.random()*6})}
const bwBurst=(x,y,z,n,s,col,v=3,up=1.6,life=.8)=>{for(let i=0;i<n;i++){const a=i/n*6.283+rnd(-.2,.2);bwPuff(x+Math.cos(a)*.3,y+rnd(-.2,.3),z+Math.sin(a)*.3,s*rnd(.7,1.2),col,Math.cos(a)*v*rnd(.6,1.1),up*rnd(.4,1.2),Math.sin(a)*v*rnd(.6,1.1),life*rnd(.75,1.15))}};

/* ---- a pose: {x,y,z} is the middle of the body, pitch leans it the way it faces (yaw). While it lasts nobody can hit, roll or steer ---- */
const TOY_V=new THREE.Vector3(),TOY_MID=1.05;
function bwPose(u,g,ox=0,oy=0,oz=0){
  const p=u.pose;if(!p){if(u.posed){u.posed=false;g.rotation.x=g.rotation.z=0;g.scale.setScalar(1)}return}
  const s=p.s||1,h=u===P?hero.parts:u.ch.parts;u.posed=true;g.rotation.set(p.pitch,p.yaw,0,'YXZ');g.scale.setScalar(s);TOY_V.set(0,TOY_MID*s,0).applyEuler(g.rotation);g.position.set(p.x-TOY_V.x-ox,p.y-TOY_V.y-oy,p.z-TOY_V.z-oz);
  if(p.arms!==undefined)h.arms.forEach(o=>o.rotation.set(p.arms,0,o.userData.s*.12));if(p.legs!==undefined)h.legs.forEach((o,i)=>o.rotation.x=p.legs*(i?1:-.6))}

/* ---- snowed under ---- */
const TOY_SNOW=3.4,TOY_BITS=[[0,2.84,.02,.66,.5],[.52,2.66,.24,.42,.7],[-.5,2.62,.3,.45,.7],[-.42,2.7,-.36,.44,.7],[.44,2.64,-.42,.4,.7],[.66,1.5,.06,.42,.72],[-.66,1.5,.04,.43,.72],[0,1.42,-.6,.54,.85],[.1,1.22,.6,.4,.8],[-.3,.86,.56,.32,.8],[.62,.22,.42,.52,.62],[-.6,.2,.46,.55,.6],[.42,.2,-.6,.56,.6],[-.56,.22,-.5,.52,.62]];
/* hit by snow. The phone that moves this hero says so to the other one */
function bwSnowed(u,secs=TOY_SNOW,net=false){
  if(!u||!net&&u.net)return;const fresh=!(u.snow>.3);u.snow=u.snow0=Math.max(u.snow>0?u.snow:0,secs);if(fresh||!u.snowAt)u.snowAt=G.time;u.snowN=(u.snowN||0)+1;TOY.snowed.add(u);if(!net)bwSay('s',bwId(u),secs);
  if(!brNear(u.x,u.z))return;sfx('whump');bwBurst(u.x,1.3,u.z,9,.46,0xf4f9ff,3.4,2.2,.75);
  if(u===P){veilOn(secs);popNum(P.x,3,P.z,'snowed in!','say','#dff1ff')}else{u.foe=null;u.react=Math.max(u.react||0,secs*.42);if(typeof brWhite==='function')brWhite(u,.5)}}
function toySnow(dt){
  let n=0;const m=TOY.sn;
  for(const u of TOY.snowed){
    const up=u===P?P.alive&&BR.on:u.state!=='dead'&&BR.bots.includes(u),roll=u===P?P.roll>0:u.rollT>0;u.snow-=dt*(roll?4:1);if(u===P&&TOY.anims.length)for(const a of TOY.anims)a.playbackRate=roll?4:1;
    if(!up||u.snow<-.7){u.snow=0;TOY.snowed.delete(u);if(u===P)veilOff();continue}
    if(u!==P&&!u.shown||u===P&&!hero.g.visible||u.pose)continue;
    const c=Math.cos(u.face),s=Math.sin(u.face),y0=u.hopY||0,age=G.time-u.snowAt,wob=Math.hypot(u.vx,u.vz)>1?Math.sin(G.time*13)*.05:Math.sin(G.time*22)*.018;
    for(const[i,[x,y,z,r,f]]of TOY_BITS.entries()){if(n>=126)break;
      const off=u.snow0*(.56-.036*i)*(i>9?.55:1),q=off-u.snow,k=clamp(.4+age*10-i*.012),pop=k<1?k*(1+.7*Math.sin(k*Math.PI)):1;let X=x*(1+.02*i%3),Y=y+(i<5?.14:0)+(i<10?wob:0),Z=z,S=r*pop;
      if(q>0){const o=Math.hypot(x,z)||.3;X+=x/o*q*1.7;Z+=z/o*q*1.7;Y=Math.max(.08,Y+q*1.1-q*q*8.5);S*=Math.max(0,1-q*1.5)}if(S<.02)continue;
      bwPut(m,n++,u.x+X*c+Z*s,y0+Y,u.z-X*s+Z*c,i,i*2+u.face,q>0?q*5:0,[S,S*f,S])}}
  m.count=n;TOY.so.count=n;m.visible=TOY.so.visible=n>0;m.instanceMatrix.needsUpdate=true}
/* whitened skin under the clumps: called after everything else that tints the hero */
const TOY_FC=new THREE.Color('#e4f2ff');
function snowTint(){if(!(P.snow>0)||!P.alive||G.title)return;const ms=hero.mats;if(!ms||!ms.length)return;for(const[m]of ms)m.uniforms.uFC.value.copy(TOY_FC);const f=ms[0][0].uniforms.uFlash;f.value=Math.max(f.value,.62*Math.min(1,P.snow/1.1))}
/* what you see: white, then lumps stuck to the glass that let go one by one and slide off. Only moves and fades, nothing a phone has to redraw */
function veilMake(){
  const d=document.createElement('div');d.id='snowV';d.setAttribute('aria-hidden','true');const lump=seed=>{const c=document.createElement('canvas');c.width=c.height=220;const x=c.getContext('2d');let s=seed;const r=()=>(s=(s*16807)%2147483647)/2147483647,b=[];for(let i=0;i<15;i++){const a=r()*6.283,q=r()*52;b.push([110+Math.cos(a)*q*1.1,106+Math.sin(a)*q*.8,24+r()*24])}
    const all=(col,dx,dy,k)=>{x.fillStyle=col;for(const[u,v,w]of b){x.beginPath();x.arc(u+dx,v+dy,Math.max(1,w*k),0,7);x.fill()}};
    /* flung snow: a packed middle, crumbs round it, shaded from below, grain instead of dots */
    for(let i=0;i<17;i++){const a=r()*6.283,q=66+r()*34;b.push([110+Math.cos(a)*q,108+Math.sin(a)*q*.86,2.5+r()*8])}
    all('#8ea9d2',0,6,1);all('#c9daf0',0,2.5,1);all('#eef5fd',-1,-2,.94);all('#ffffff',-4,-8,.72);
    x.globalCompositeOperation='source-atop';for(let i=0;i<150;i++){x.fillStyle=i%3?'rgba(150,178,216,.30)':'rgba(255,255,255,.9)';x.fillRect(r()*220,r()*220,1+r()*3.4,1+r()*2)}return c};
  d.innerHTML='<i></i>';const spots=[[8,14,1.1],[30,6,1.25],[54,10,1.05],[78,5,1.3],[95,20,1.1],[18,46,1.3],[42,40,1.45],[66,44,1.4],[90,54,1.25],[5,78,1.25],[30,82,1.2],[56,80,1.35],[80,86,1.2]];
  TOY.lumps=spots.map(([x,y,s],i)=>{const c=lump(911+i*77);c.style.cssText=`left:${x}%;top:${y}%;--k:${s}`;d.append(c);return c});renderer.domElement.after(d);TOY.veil=d}
function veilOn(secs){
  if(!TOY.veil)veilMake();veilOff();const d=TOY.veil,T=secs*1000,A=(el,k,o)=>{const a=el.animate(k,{fill:'both',...o});TOY.anims.push(a)};d.style.display='block';
  A(d.firstChild,[{opacity:.97},{opacity:.9,offset:.2},{opacity:0}],{duration:T*.36,easing:'ease-out'});
  TOY.lumps.forEach((c,i)=>{const mid=i===6||i===7,go=T*(mid?.3:.36+(i*5%13)/13*.34),k=`translate(-50%,-50%) rotate(${i*47%60-30}deg)`;
    A(c,[{transform:k+' scale(.5)',opacity:1,easing:'cubic-bezier(.2,1.6,.4,1)'},{transform:k+' scale(1)',opacity:1,offset:.08},{transform:k+' scale(1)',opacity:1,offset:go/T,easing:'cubic-bezier(.55,0,.8,.5)'},{transform:`translate(-50%,${mid?90:60}%) rotate(${i*47%60-30}deg) scale(.86,1.12)`,opacity:.9,offset:Math.min(.97,go/T+.2)},{transform:`translate(-50%,130%) rotate(${i*47%60-30}deg) scale(.5,.9)`,opacity:0}],{duration:T})})}
function veilOff(){for(const a of TOY.anims)a.cancel();TOY.anims.length=0;if(TOY.veil)TOY.veil.style.display='none'}

/* ---- every frame, on the maps that have BR_MAP.toys(): [{x, z, y, name, on}] ---- */
function toyReset(){TOY.puffs.length=0;TOY.snowed.clear();TOY.seen.clear();veilOff();for(const u of[P,...BR.bots]){u.snow=0;u.pose=null;u.ride=null}}
function toyTick(dt){
  if(!TOY.g)toyMake();const on=BR.on&&!!BR_MAP.toys;TOY.g.visible=on;if(!on)return;toySnow(dt);
  const f=TOY.pf;let n=0;TOY.puffs=TOY.puffs.filter(p=>{p.t+=dt;const k=p.t/p.life;if(k>=1)return false;const d=Math.exp(-2.6*dt);p.vx*=d;p.vz*=d;p.x+=p.vx*dt;p.y=Math.max(.1,p.y+p.vy*dt);p.z+=p.vz*dt;const s=p.s*(k<.25?.45+2.2*k:1-(k-.25)/.75*(k-.25)/.75);bwPut(f,n,p.x,p.y,p.z,p.a+p.t,p.a*2,0,Math.max(.01,s));f.setColorAt(n++,toyC.setHex(p.col));return true});
  f.count=n;f.visible=n>0;f.instanceMatrix.needsUpdate=true;if(f.instanceColor)f.instanceColor.needsUpdate=true;
  let a=0;const t=G.time,A=TOY.ar;for(const[i,q]of BR_MAP.toys().entries()){q.k=clamp((q.k||0)+(q.on&&bwLive()?dt*4:-dt*6));if(q.k<=0||a>=16)continue;const d=Math.hypot(q.x-P.x,q.z-P.z);if(d>30)continue;
    bwM.compose(bwP.set(q.x,q.y+.3+.3*Math.abs(Math.sin(t*3.1+i)),q.z),camera.quaternion,bwS.setScalar(q.k));A.setMatrixAt(a++,bwM);
    if(d<3.6&&P.alive&&q.name&&!TOY.seen.has(q.name)&&!brRoomAt(P.x,P.z)){TOY.seen.add(q.name);brPlace(q.name)}}
  A.count=TOY.ao.count=a;A.visible=TOY.ao.visible=a>0;A.instanceMatrix.needsUpdate=true}
/* the next free angle for something steered: turn towards want, but not into a wall */
const toyClear=(x,z,a,d)=>{for(let q=1;q<=d;q+=.8)if(brInWall(x+Math.sin(a)*q,z+Math.cos(a)*q,.5))return false;return Math.max(Math.abs(x+Math.sin(a)*d),Math.abs(z+Math.cos(a)*d))<37.5};
const toyTurn=(a,b)=>((b-a+Math.PI)%6.2832+6.2832)%6.2832-Math.PI;
