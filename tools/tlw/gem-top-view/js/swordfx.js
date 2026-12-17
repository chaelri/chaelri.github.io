/* sword feel (portrait/app mode only). Loaded after animpack.js. No camera motion.
   1 blade trail that follows the real animated tip   2 lunge into the strike and a small recoil when the blade connects (visual only)
   3 cut mark through the enemy along the blade's path   4 directional sparks   5 gem chips flying off   6 combo: slash, backhand, thrust (Kael's own third hit) */
(function(){
if(!window.APP||!window.__S||!window.__spark)return;
const S=window.__S,spark=window.__spark,E=id=>document.getElementById(id);
const ease=x=>x*x*(3-2*x),cl=x=>Math.max(0,Math.min(1,x));

/* ---------- 1 the trail ---------- */
const NT=16,LIFE=.24,idx=[];
const tgeo=new THREE.BufferGeometry(),tpos=new Float32Array(NT*2*3),tcol=new Float32Array(NT*2*3);
tgeo.setAttribute('position',new THREE.BufferAttribute(tpos,3).setUsage(THREE.DynamicDrawUsage));tgeo.setAttribute('color',new THREE.BufferAttribute(tcol,3).setUsage(THREE.DynamicDrawUsage));
for(let i=0;i<NT-1;i++){idx.push(2*i,2*i+1,2*i+2,2*i+1,2*i+3,2*i+2)}tgeo.setIndex(idx);tgeo.setDrawRange(0,0);
const tmesh=new THREE.Mesh(tgeo,new THREE.MeshBasicMaterial({vertexColors:true,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,side:THREE.DoubleSide}));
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
    tcol[i*6]=1*f;tcol[i*6+1]=.96*f;tcol[i*6+2]=.8*f;tcol[i*6+3]=.75*f*.8;tcol[i*6+4]=.85*f*.8;tcol[i*6+5]=.7*f*.8}
  tgeo.attributes.position.needsUpdate=true;tgeo.attributes.color.needsUpdate=true;tgeo.setDrawRange(0,(hist.length-1)*6)}

/* ---------- hit: cut mark, sparks, chips, recoil ---------- */
let recoil=0,budget=0;
const he=hitEnemy;hitEnemy=function(e,base,o){const r=he.apply(this,arguments);
  if(o&&o.kind==='sword'&&o.basic&&e&&e.state!=='dead'&&budget>0&&P.weapon==='sword'){budget--;
    const dx=e.x-P.x,dz=e.z-P.z,d=Math.hypot(dx,dz)||1,ux=dx/d,uz=dz/d,f=P.face,left=[Math.cos(f),-Math.sin(f)],sgn=P.bk?-1:1;
    /* travel direction of the blade (forehand sweeps right to left, backhand the other way), tilted a little forward */
    let tx=left[0]*sgn*.9+ux*.4,tz=left[1]*sgn*.9+uz*.4;const tl=Math.hypot(tx,tz)||1;tx/=tl;tz/=tl;
    const L=1.3+e.T.size*.8;
    if(window.__beam)window.__beam(e.x-tx*L,e.z-tz*L,e.x+tx*L,e.z+tz*L,0xffffff,.16,.17,.95),window.__beam(e.x-tx*L*1.15,e.z-tz*L*1.15,e.x+tx*L*1.15,e.z+tz*L*1.15,0xffe3a0,.4,.2,.5);
    spark(e.x-ux*e.T.r*.4,.9,e.z-uz*e.T.r*.4,0xfff0c0,9,7,.3,1.2,Math.atan2(uz,ux),1.1);
    spark(e.x,.9,e.z,0xffffff,4,4,.22,1);
    /* gem chips fly off along the blow */
    if(shards.length<150){const cols=ECOL[e.el]&&ECOL[e.el][e.type];if(cols)for(let i=0;i<3;i++){const m=bp(shardG,shardMat(cols)),a=Math.atan2(ux,uz)+rnd(-.7,.7),s=rnd(3.5,6.5);
      m.position.set(e.x,.5*e.T.size+.2,e.z);m.scale.setScalar(e.T.size*rnd(.25,.45));shards.push({m,vx:Math.sin(a)*s,vz:Math.cos(a)*s,vy:rnd(2.5,5),rx:rnd(-8,8),rz:rnd(-8,8),t:0,life:rnd(.5,.8)})}}
    recoil=.14}
  return r};

/* ---------- the frame ---------- */
const cs=camStep;camStep=function(dt){cs(dt);
  dt=Math.min(dt,.1);budget=4;
  if(G.title){tgeo.setDrawRange(0,0);return}
  if(!G.paused){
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
