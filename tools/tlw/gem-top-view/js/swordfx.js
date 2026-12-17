/* sword feel (portrait/app mode only). No camera motion, no screen flashes.
   trail: three layers that follow the real animated blade tip (soft glow, orange body, white-hot core)
   hit: white-hot flash, orange shock ring, rays, a cut mark along the blade's path, an ember shower, gem chips (bigger on the thrust finisher)
   strike glint on the blade tip, lunge + recoil (visual only), slash-backhand-thrust combo, the game's own orange crescent removed */
(function(){
if(!window.APP||!window.__S)return;
const S=window.__S,ease=x=>x*x*(3-2*x),eo=k=>1-Math.pow(1-k,3);

/* ---------- ember pool (normal blending, per-vertex alpha) ---------- */
const NS=360,sgeo=new THREE.BufferGeometry(),spos=new Float32Array(NS*3),scol=new Float32Array(NS*4),SP=[];
for(let i=0;i<NS;i++){SP.push({t:9,life:1,x:0,y:-50,z:0,vx:0,vy:0,vz:0,r:0,g:0,b:0});spos[i*3+1]=-50}
sgeo.setAttribute('position',new THREE.BufferAttribute(spos,3));sgeo.setAttribute('color',new THREE.BufferAttribute(scol,4));
const spts=new THREE.Points(sgeo,new THREE.PointsMaterial({size:.34,vertexColors:true,transparent:true,depthWrite:false}));spts.frustumCulled=false;spts.renderOrder=5;scene.add(spts);
let sHead=0;
function spark(x,y,z,hex,n,speed,life,spread,ang,cone){const r=((hex>>16)&255)/255,g=((hex>>8)&255)/255,b=(hex&255)/255;
  for(let i=0;i<n;i++){const p=SP[sHead];sHead=(sHead+1)%NS;const a=ang===undefined?Math.random()*6.283:ang+(Math.random()-.5)*cone,s=speed*(.4+Math.random()*.8);
    p.t=0;p.life=life*(.7+Math.random()*.6);p.x=x;p.y=y;p.z=z;p.vx=Math.cos(a)*s;p.vz=Math.sin(a)*s;p.vy=(spread||0)+Math.random()*1.4;p.r=r;p.g=g;p.b=b}}
function sparkTick(dt){for(let i=0;i<NS;i++){const p=SP[i];if(p.t>=p.life){scol[i*4+3]=0;continue}
  p.t+=dt;p.x+=p.vx*dt;p.z+=p.vz*dt;p.y+=p.vy*dt;p.vx*=.95;p.vz*=.95;p.vy-=2.2*dt;const f=Math.max(0,1-p.t/p.life),f2=f*f;
  spos[i*3]=p.x;spos[i*3+1]=Math.max(.1,p.y);spos[i*3+2]=p.z;scol[i*4]=p.r;scol[i*4+1]=p.g;scol[i*4+2]=p.b;scol[i*4+3]=f2}
  sgeo.attributes.position.needsUpdate=true;sgeo.attributes.color.needsUpdate=true}

/* ---------- flat ground flashes: discs, rings, rays, cut marks ---------- */
const dec=[],gCircle=new THREE.CircleGeometry(1,28),gRingG=new THREE.RingGeometry(.8,1,44),gPlane=new THREE.PlaneGeometry(1,1);
const MT=(c,op,add)=>new THREE.MeshBasicMaterial({color:c,transparent:true,opacity:op,depthWrite:false,side:THREE.DoubleSide,blending:add?THREE.AdditiveBlending:THREE.NormalBlending});
function addDec(o,mt,life,fn){if(dec.length>90){mt.dispose();return}o.renderOrder=4;scene.add(o);dec.push({o,mt,t:0,life,fn})}
function decTick(dt){for(let i=dec.length-1;i>=0;i--){const d=dec[i];d.t+=dt;const k=d.t/d.life;if(k>=1){scene.remove(d.o);d.mt.dispose();dec.splice(i,1);continue}d.fn(d.o,d.mt,k)}}
function disc(x,z,c,r0,r1,life,op,add){const mt=MT(c,op,add),m=new THREE.Mesh(gCircle,mt);m.rotation.x=-Math.PI/2;m.position.set(x,.12,z);
  addDec(m,mt,life,(o,t,k)=>{const s=Math.max(.01,r0+(r1-r0)*eo(k));o.scale.set(s,s,1);t.opacity=op*Math.pow(1-k,1.4)})}
function ringE(x,z,c,r0,r1,life,op,add){const mt=MT(c,op,add),m=new THREE.Mesh(gRingG,mt);m.rotation.x=-Math.PI/2;m.position.set(x,.11,z);
  addDec(m,mt,life,(o,t,k)=>{const s=Math.max(.01,r0+(r1-r0)*eo(k));o.scale.set(s,s,1);t.opacity=op*Math.pow(1-k,1.2)})}
function rays(x,z,c,n,len,w,life,op,add,a0){const g=new THREE.Group(),mt=MT(c,op,add);for(let i=0;i<n;i++){const a=(a0||0)+i/n*Math.PI*2+(Math.random()-.5)*.25,p=new THREE.Mesh(gPlane,mt);p.scale.set(1,w,1);p.position.set(Math.cos(a)*.5,Math.sin(a)*.5,0);p.rotation.z=a;g.add(p)}
  g.rotation.x=-Math.PI/2;g.position.set(x,.13,z);addDec(g,mt,life,(o,t,k)=>{const s=Math.max(.01,len*eo(k));o.scale.set(s,s,1);t.opacity=op*Math.pow(1-k,1.3)})}
function beam(x1,z1,x2,z2,c,w,life,op,add){const dx=x2-x1,dz=z2-z1,d=Math.hypot(dx,dz)||.01,mt=MT(c,op,add),m=new THREE.Mesh(gPlane,mt);
  m.scale.set(d,w,1);m.rotation.set(-Math.PI/2,0,Math.atan2(-dz,dx));m.position.set((x1+x2)/2,.1,(z1+z2)/2);
  addDec(m,mt,life,(o,t,k)=>{o.scale.y=w*(1-k*.7);t.opacity=op*Math.pow(1-k,1.2)})}

/* ---------- the trail: soft glow, orange body, white-hot core ---------- */
const NT=22,LIFE=.32,tip=new THREE.Vector3(),mid=new THREE.Vector3(),hist=[];
window.__trail={n:()=>hist.length};
function ribbon(add){const geo=new THREE.BufferGeometry(),pos=new Float32Array(NT*2*3),col=new Float32Array(NT*2*4),idx=[];
  geo.setAttribute('position',new THREE.BufferAttribute(pos,3).setUsage(THREE.DynamicDrawUsage));geo.setAttribute('color',new THREE.BufferAttribute(col,4).setUsage(THREE.DynamicDrawUsage));
  for(let i=0;i<NT-1;i++)idx.push(2*i,2*i+1,2*i+2,2*i+1,2*i+3,2*i+2);geo.setIndex(idx);geo.setDrawRange(0,0);
  const m=new THREE.Mesh(geo,new THREE.MeshBasicMaterial({vertexColors:true,transparent:true,depthWrite:false,side:THREE.DoubleSide,blending:add?THREE.AdditiveBlending:THREE.NormalBlending}));
  m.frustumCulled=false;m.renderOrder=add?6:4;scene.add(m);return{geo,pos,col,m}}
const R_GLOW=ribbon(false),R_BODY=ribbon(false),R_CORE=ribbon(true);
/* per layer: where the two edges sit (outward past the tip / back toward the hilt) and their colours */
const LAYERS=[
  {R:R_GLOW,a:-.28,b:1.05,ca:[.95,.28,0,.34],cb:[.9,.2,0,.0]},
  {R:R_BODY,a:0,b:.9,ca:[1,.5,.05,.98],cb:[.93,.34,.02,.5]},
  {R:R_CORE,a:-.06,b:.24,ca:[1,.97,.7,1],cb:[1,.8,.35,.0]}];
function trail(dt,active){
  const r=sword&&sword.userData&&sword.userData.r;
  if(active&&r&&sword.visible){hero.g.updateMatrixWorld(true);tip.set(0,1.62,0);r.localToWorld(tip);mid.set(0,.22,0);r.localToWorld(mid);
    hist.unshift({x:tip.x,z:tip.z,y:Math.max(.3,Math.min(1.3,tip.y)),mx:mid.x,mz:mid.z,age:0})}
  for(const h of hist)h.age+=dt;while(hist.length&&hist[hist.length-1].age>LIFE)hist.pop();if(hist.length>NT)hist.length=NT;
  if(hist.length<2){for(const L of LAYERS)L.R.geo.setDrawRange(0,0);return}
  for(const L of LAYERS){const {pos,col,geo}=L.R;
    for(let i=0;i<hist.length;i++){const h=hist[i],k=1-h.age/LIFE,f=k*k,dx=h.mx-h.x,dz=h.mz-h.z,y=h.y;
      pos[i*6]=h.x+dx*L.a;pos[i*6+1]=y;pos[i*6+2]=h.z+dz*L.a;pos[i*6+3]=h.x+dx*L.b*k;pos[i*6+4]=y*.9;pos[i*6+5]=h.z+dz*L.b*k;
      col[i*8]=L.ca[0];col[i*8+1]=L.ca[1];col[i*8+2]=L.ca[2];col[i*8+3]=L.ca[3]*f;col[i*8+4]=L.cb[0];col[i*8+5]=L.cb[1];col[i*8+6]=L.cb[2];col[i*8+7]=L.cb[3]*f}
    geo.attributes.position.needsUpdate=true;geo.attributes.color.needsUpdate=true;geo.setDrawRange(0,(hist.length-1)*6)}}

/* ---------- a hit: flash, shock ring, rays, cut mark, embers, chips ---------- */
let recoil=0,budget=0,lastSwings=0;
const he=hitEnemy;hitEnemy=function(e,base,o){const r=he.apply(this,arguments);
  if(o&&o.kind==='sword'&&o.basic&&e&&e.state!=='dead'&&budget>0&&P.weapon==='sword'){budget--;
    const dx=e.x-P.x,dz=e.z-P.z,d=Math.hypot(dx,dz)||1,ux=dx/d,uz=dz/d,f=P.face,left=[Math.cos(f),-Math.sin(f)],sgn=P.bk?-1:1,F=(P.mv&&P.mv.k==='kpoke')?1.55:1;
    const cx=e.x-ux*e.T.r*.45,cz=e.z-uz*e.T.r*.45;
    /* flash and shock: white-hot core, orange bloom, a ring, rays */
    disc(cx,cz,0xfff3c8,.12,1.05*F,.12,1,true);
    disc(cx,cz,0xff7a00,.2,1.9*F,.24,.62,false);
    ringE(cx,cz,0xff8a1f,.3,2.6*F,.3,.95,false);ringE(cx,cz,0xfff3c8,.2,1.6*F,.18,.9,true);
    rays(cx,cz,0xffa733,9,2.7*F,.08,.22,.95,false);rays(cx,cz,0xfff3c8,6,1.9*F,.05,.16,1,true,.3);
    /* cut mark along the blade's path (forehand sweeps right to left, backhand the other way) */
    let tx=left[0]*sgn*.9+ux*.4,tz=left[1]*sgn*.9+uz*.4;const tl=Math.hypot(tx,tz)||1;tx/=tl;tz/=tl;const L=(1.3+e.T.size*.8)*F;
    beam(e.x-tx*L*1.15,e.z-tz*L*1.15,e.x+tx*L*1.15,e.z+tz*L*1.15,0xffa733,.5,.24,.6,false);
    beam(e.x-tx*L,e.z-tz*L,e.x+tx*L,e.z+tz*L,0xff6a00,.2,.2,1,false);
    beam(e.x-tx*L*.8,e.z-tz*L*.8,e.x+tx*L*.8,e.z+tz*L*.8,0xfff3c8,.07,.14,1,true);
    /* embers: a shower along the blow, a few thrown up */
    spark(cx,.9,cz,0xff8a1f,Math.round(20*F),9,.55,1.8,Math.atan2(uz,ux),1.5);
    spark(cx,.9,cz,0xffc266,Math.round(12*F),6,.4,2.6,Math.atan2(uz,ux),2.6);
    spark(cx,.9,cz,0xfff3c8,5,3.5,.22,1);
    /* gem chips */
    if(shards.length<150){const cols=ECOL[e.el]&&ECOL[e.el][e.type];if(cols)for(let i=0;i<3;i++){const m=bp(shardG,shardMat(cols)),a=Math.atan2(ux,uz)+rnd(-.7,.7),s=rnd(3.5,6.5);
      m.position.set(e.x,.5*e.T.size+.2,e.z);m.scale.setScalar(e.T.size*rnd(.25,.45));shards.push({m,vx:Math.sin(a)*s,vz:Math.cos(a)*s,vy:rnd(2.5,5),rx:rnd(-8,8),rz:rnd(-8,8),t:0,life:rnd(.5,.8)})}}
    recoil=.14*F}
  return r};

/* ---------- the game's own peach/orange crescent and thrust streaks sat on top of this animation: skip them for basic swings ---------- */
const sf0=slashFx;slashFx=function(){if(P.weapon==='sword'&&P.atkT>=0)return;return sf0.apply(this,arguments)};
if(typeof stabFx==='function'){const st0=stabFx;stabFx=function(){if(P.mv&&P.mv.k==='kpoke')return;return st0.apply(this,arguments)}}
if(typeof kStreak==='function'){const ks0=kStreak;kStreak=function(){if(P.mv&&P.mv.k==='kpoke')return;return ks0.apply(this,arguments)}}

/* ---------- comfort: no floating numbers, no slow-motion ---------- */
if(!TUNE.fx.numbers){popNum=function(){return null};holdNum=function(){return null}}

/* ---------- the frame ---------- */
const cs=camStep;camStep=function(dt){cs(dt);
  dt=Math.min(dt,.1);budget=4;
  if(!TUNE.fx.hitstop)hitStop=0;if(!TUNE.fx.slowmo&&P.alive)G.slowmo=0;
  if(G.title){for(const L of LAYERS)L.R.geo.setDrawRange(0,0);return}
  if(!G.paused){sparkTick(dt);decTick(dt);
    const swinging=P.alive&&(P.weapon==='sword')&&(P.atkT>=0||P.spinT>0||P.whirlT>0||P.quakeT>0||P.dashT>0||P.xT>0||(P.mv&&P.mv.k));
    trail(dt,!!swinging);
    /* strike glint: the instant the blade lands, a flare on the tip */
    if(P.swings!==lastSwings){lastSwings=P.swings;if(P.alive&&P.weapon==='sword'&&hist.length){const h=hist[0],F=(P.mv&&P.mv.k==='kpoke')?1.4:1;
      disc(h.x,h.z,0xfff3c8,.1,.8*F,.12,1,true);rays(h.x,h.z,0xfff3c8,4,2.2*F,.06,.15,1,true,.4);spark(h.x,.9,h.z,0xffc266,6,5,.3,1.5)}}
    /* lunge into the strike, recoil on contact (visual only: the hero's real position is untouched) */
    if(P.alive&&P.weapon==='sword'&&P.atkT>=0){const a=P.atkT;let off=0;
      if(a>.05&&a<.17)off=ease((a-.05)/.12)*.42;else if(a>=.17&&a<.36)off=.42*(1-ease((a-.17)/.19));
      off-=recoil;hero.g.position.x+=Math.sin(P.face)*off;hero.g.position.z+=Math.cos(P.face)*off}
    else if(recoil>0){hero.g.position.x-=Math.sin(P.face)*recoil;hero.g.position.z-=Math.cos(P.face)*recoil}
    recoil=Math.max(0,recoil-dt*.8)}
};
})();
