/* sword feel (portrait/app mode only). Loaded after animpack.js. No camera motion.
   1 blade trail that follows the real animated tip   2 lunge into the strike and a small recoil when the blade connects (visual only)
   3 cut mark through the enemy along the blade's path   4 directional sparks   5 gem chips flying off   6 combo: slash, backhand, thrust (Kael's own third hit) */
(function(){
if(!window.APP||!window.__S)return;
const S=window.__S;
const ease=x=>x*x*(3-2*x),cl=x=>Math.max(0,Math.min(1,x));


/* ---------- small spark pool (additive points that fade out) ---------- */
const NS=200,sgeo=new THREE.BufferGeometry(),spos=new Float32Array(NS*3),scol=new Float32Array(NS*4),SP=[];
for(let i=0;i<NS;i++){SP.push({t:9,life:1,x:0,y:-50,z:0,vx:0,vy:0,vz:0,r:0,g:0,b:0});spos[i*3+1]=-50}
sgeo.setAttribute('position',new THREE.BufferAttribute(spos,3));sgeo.setAttribute('color',new THREE.BufferAttribute(scol,4));
const spts=new THREE.Points(sgeo,new THREE.PointsMaterial({size:.3,vertexColors:true,transparent:true,depthWrite:false}));spts.frustumCulled=false;spts.renderOrder=4;scene.add(spts);
let sHead=0;
function spark(x,y,z,hex,n,speed,life,spread,ang,cone){const r=((hex>>16)&255)/255,g=((hex>>8)&255)/255,b=(hex&255)/255;
  for(let i=0;i<n;i++){const p=SP[sHead];sHead=(sHead+1)%NS;const a=ang===undefined?Math.random()*6.283:ang+(Math.random()-.5)*cone,s=speed*(.5+Math.random()*.7);
    p.t=0;p.life=life*(.7+Math.random()*.6);p.x=x;p.y=y;p.z=z;p.vx=Math.cos(a)*s;p.vz=Math.sin(a)*s;p.vy=(spread||0)+Math.random()*1.2;p.r=r;p.g=g;p.b=b}}
function sparkTick(dt){for(let i=0;i<NS;i++){const p=SP[i];if(p.t>=p.life){scol[i*4+3]=0;continue}
  p.t+=dt;p.x+=p.vx*dt;p.z+=p.vz*dt;p.y+=p.vy*dt;p.vx*=.94;p.vz*=.94;p.vy-=2*dt;const f=Math.max(0,1-p.t/p.life),f2=f*f;
  spos[i*3]=p.x;spos[i*3+1]=Math.max(.1,p.y);spos[i*3+2]=p.z;scol[i*4]=p.r;scol[i*4+1]=p.g;scol[i*4+2]=p.b;scol[i*4+3]=f2}
  sgeo.attributes.position.needsUpdate=true;sgeo.attributes.color.needsUpdate=true}

/* ---------- cut marks: a flat bar that flashes and fades ---------- */
const cuts=[],gPlane=new THREE.PlaneGeometry(1,1);
function beam(x1,z1,x2,z2,c,w,life,op){const dx=x2-x1,dz=z2-z1,d=Math.hypot(dx,dz)||.01,mt=new THREE.MeshBasicMaterial({color:c,transparent:true,opacity:op,depthWrite:false,side:THREE.DoubleSide}),m=new THREE.Mesh(gPlane,mt);
  m.scale.set(d,w,1);m.rotation.set(-Math.PI/2,0,Math.atan2(-dz,dx));m.position.set((x1+x2)/2,.1,(z1+z2)/2);m.renderOrder=3;scene.add(m);cuts.push({m,mt,t:0,life,op,w})}
function cutsTick(dt){for(let i=cuts.length-1;i>=0;i--){const c=cuts[i];c.t+=dt;const k=c.t/c.life;if(k>=1){scene.remove(c.m);c.mt.dispose();cuts.splice(i,1);continue}c.m.scale.y=c.w*(1-k*.7);c.mt.opacity=c.op*Math.pow(1-k,1.2)}}

/* ---------- 1 the trail ---------- */
const NT=16,LIFE=.24,idx=[];
const tgeo=new THREE.BufferGeometry(),tpos=new Float32Array(NT*2*3),tcol=new Float32Array(NT*2*4);
tgeo.setAttribute('position',new THREE.BufferAttribute(tpos,3).setUsage(THREE.DynamicDrawUsage));tgeo.setAttribute('color',new THREE.BufferAttribute(tcol,4).setUsage(THREE.DynamicDrawUsage));
for(let i=0;i<NT-1;i++){idx.push(2*i,2*i+1,2*i+2,2*i+1,2*i+3,2*i+2)}tgeo.setIndex(idx);tgeo.setDrawRange(0,0);
const tmesh=new THREE.Mesh(tgeo,new THREE.MeshBasicMaterial({vertexColors:true,transparent:true,depthWrite:false,side:THREE.DoubleSide}));
tmesh.frustumCulled=false;tmesh.renderOrder=4;scene.add(tmesh);
window.__trail={n:()=>hist.length,dr:()=>tgeo.drawRange.count};const hist=[],tip=new THREE.Vector3(),mid=new THREE.Vector3();
function trail(dt,active){
  const r=sword&&sword.userData&&sword.userData.r;
  if(active&&r&&sword.visible){hero.g.updateMatrixWorld(true);tip.set(0,1.62,0);r.localToWorld(tip);mid.set(0,.22,0);r.localToWorld(mid);
    hist.unshift({x:tip.x,z:tip.z,y:Math.max(.3,Math.min(1.3,tip.y)),mx:mid.x,mz:mid.z,age:0})}
  for(const h of hist)h.age+=dt;while(hist.length&&hist[hist.length-1].age>LIFE)hist.pop();if(hist.length>NT)hist.length=NT;
  if(hist.length<2){tgeo.setDrawRange(0,0);return}
  for(let i=0;i<hist.length;i++){const h=hist[i];
    /* the ribbon spans from the tip back toward the middle of the blade, so its width is the blade's real sweep */
    const k=1-h.age/LIFE,f=k*k,ax=h.x,az=h.z,cx=h.x+(h.mx-h.x)*.9*k,cz=h.z+(h.mz-h.z)*.9*k;
    tpos[i*6]=ax;tpos[i*6+1]=h.y;tpos[i*6+2]=az;tpos[i*6+3]=cx;tpos[i*6+4]=h.y*.9;tpos[i*6+5]=cz;
    tcol[i*8]=1;tcol[i*8+1]=.5;tcol[i*8+2]=.05;tcol[i*8+3]=.95*f; /* tip: bright orange */
    tcol[i*8+4]=.93;tcol[i*8+5]=.36;tcol[i*8+6]=.02;tcol[i*8+7]=.5*f /* inner edge: deeper orange, softer */}
  tgeo.attributes.position.needsUpdate=true;tgeo.attributes.color.needsUpdate=true;tgeo.setDrawRange(0,(hist.length-1)*6)}

/* ---------- hit: cut mark, sparks, chips, recoil ---------- */
let recoil=0,budget=0;
const he=hitEnemy;hitEnemy=function(e,base,o){const r=he.apply(this,arguments);
  if(o&&o.kind==='sword'&&o.basic&&e&&e.state!=='dead'&&budget>0&&P.weapon==='sword'){budget--;
    const dx=e.x-P.x,dz=e.z-P.z,d=Math.hypot(dx,dz)||1,ux=dx/d,uz=dz/d,f=P.face,left=[Math.cos(f),-Math.sin(f)],sgn=P.bk?-1:1;
    /* travel direction of the blade (forehand sweeps right to left, backhand the other way), tilted a little forward */
    let tx=left[0]*sgn*.9+ux*.4,tz=left[1]*sgn*.9+uz*.4;const tl=Math.hypot(tx,tz)||1;tx/=tl;tz/=tl;
    const L=1.3+e.T.size*.8;
    beam(e.x-tx*L*1.15,e.z-tz*L*1.15,e.x+tx*L*1.15,e.z+tz*L*1.15,0xffa733,.42,.2,.55);beam(e.x-tx*L,e.z-tz*L,e.x+tx*L,e.z+tz*L,0xff6a00,.17,.17,1);
    spark(e.x-ux*e.T.r*.4,.9,e.z-uz*e.T.r*.4,0xff8a1f,9,7,.3,1.2,Math.atan2(uz,ux),1.1);
    spark(e.x,.9,e.z,0xffc266,4,4,.22,1);
    /* gem chips fly off along the blow */
    if(shards.length<150){const cols=ECOL[e.el]&&ECOL[e.el][e.type];if(cols)for(let i=0;i<3;i++){const m=bp(shardG,shardMat(cols)),a=Math.atan2(ux,uz)+rnd(-.7,.7),s=rnd(3.5,6.5);
      m.position.set(e.x,.5*e.T.size+.2,e.z);m.scale.setScalar(e.T.size*rnd(.25,.45));shards.push({m,vx:Math.sin(a)*s,vz:Math.cos(a)*s,vy:rnd(2.5,5),rx:rnd(-8,8),rz:rnd(-8,8),t:0,life:rnd(.5,.8)})}}
    recoil=.14}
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
  if(G.title){tgeo.setDrawRange(0,0);return}
  if(!G.paused){sparkTick(dt);cutsTick(dt);
    const swinging=P.alive&&(P.weapon==='sword')&&(P.atkT>=0||P.spinT>0||P.whirlT>0||P.quakeT>0||P.dashT>0||P.xT>0||(P.mv&&P.mv.k));
    trail(dt,!!swinging);
    /* 2 lunge into the strike, recoil on contact (visual only: the hero's real position is untouched) */
    if(P.alive&&P.weapon==='sword'&&P.atkT>=0){const a=P.atkT;let off=0;
      if(a>.05&&a<.17)off=ease((a-.05)/.12)*.42;else if(a>=.17&&a<.36)off=.42*(1-ease((a-.17)/.19));
      off-=recoil;hero.g.position.x+=Math.sin(P.face)*off;hero.g.position.z+=Math.cos(P.face)*off}
    else if(recoil>0){hero.g.position.x-=Math.sin(P.face)*recoil;hero.g.position.z-=Math.cos(P.face)*recoil}
    recoil=Math.max(0,recoil-dt*.8)}
};
})();
