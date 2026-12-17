/* test bot (only loaded with ?sim): fast-forwards the real game without rendering and plays like an average player */
window.__nosel=true;window.__log=[];window.__lastLog=0;
window.__sim=function(budgetMs,fear){const t0=performance.now(),dt=1/30;let steps=0;
  while(performance.now()-t0<budgetMs&&P.alive){
    if(G.paused){const b=document.querySelector('#cards button');if(b){b.click();continue}else G.paused=false}
    if(G.pendingLv>0&&!G.paused){G.tallyAt=0;P.tallyOn=false;openLevel();if(G.paused)continue}
    let cx=0,cz=0,c=0,near=0;for(const e of enemies){if(e.state==='spawn')continue;const d=Math.hypot(e.x-P.x,e.z-P.z);if(d<(fear||3.5)){cx+=e.x;cz+=e.z;c++}if(d<6)near++}
    let mx=0,mz=0;
    if(c>=4||(c>=1&&P.hp<P.max*.4)||(G.boss&&Math.hypot(G.boss.x-P.x,G.boss.z-P.z)<6)){const bx=G.boss&&Math.hypot(G.boss.x-P.x,G.boss.z-P.z)<6?G.boss.x:cx/c,bz=G.boss&&Math.hypot(G.boss.x-P.x,G.boss.z-P.z)<6?G.boss.z:cz/c;const d=Math.hypot(P.x-bx,P.z-bz)||1;mx=(P.x-bx)/d;mz=(P.z-bz)/d}
    else if(near===0){let best=null,bd=9;for(const o of xpOrbs){const d=Math.hypot(o.x-P.x,o.z-P.z);if(d<bd){bd=d;best=o}}if(best){const d=bd||1;mx=(best.x-P.x)/d;mz=(best.z-P.z)/d}}
    if(Math.abs(P.x)>ARENA-6)mx-=Math.sign(P.x)*1.2;if(Math.abs(P.z)>ARENA-6)mz-=Math.sign(P.z)*1.2;
    const L=Math.hypot(mx,mz);if(L>0){const sp=5.2*(1+.1*U.move);P.x=clamp(P.x+mx/L*sp*dt,-ARENA+1,ARENA-1);P.z=clamp(P.z+mz/L*sp*dt,-ARENA+1,ARENA-1)}
    step(dt,performance.now()/1000,dt);camStep(dt);steps++;
    if(G.time-__lastLog>=20){__lastLog=G.time;__log.push([Math.round(G.time),Math.round(P.hp)+'/'+P.max,'lv'+P.lv,'k'+G.kills,'n'+enemies.length,'w'+G.wave,G.boss?'BOSS '+Math.round(G.boss.hp)+'/'+G.boss.max:'-'].join(' '))}
  }
  return {alive:P.alive,t:+G.time.toFixed(1),kills:G.kills,lv:P.lv}};
