'use strict';
/* ================= bestiary (?zoo): one kind of monster at a time, on the open meadow, with a live Kael to poke it with.
   Inert without ?zoo. The picker page drives it by message: {zoo:'golem', elite:false, count:1}. */
if(new URLSearchParams(location.search).has('zoo')){
  const Z={type:'shard',elite:false,count:1,dead:0,hits:0,hp:0,on:false,safe:true,hold:false};
  const clearAll=()=>{enemies.forEach(e=>{scene.remove(e.g);if(e.slamRing)scene.remove(e.slamRing);if(e.line)scene.remove(e.line);if(e.tele)scene.remove(e.tele.g)});enemies=[];eproj.forEach(p=>scene.remove(p.m));eproj=[];G.boss=null;$('boss').style.display='none'};
  const put=()=>{clearAll();Z.dead=0;Z.hits=0;P.x=0;P.z=0;P.hp=P.max;camT.set(0,0,0);
    for(let i=0;i<Z.count;i++){const a=YAW+Math.PI+(i-(Z.count-1)/2)*.7,d=Z.type==='titan'?11:7.5,x=Math.sin(a)*d,z=Math.cos(a)*d;
      spawnEnemy(Z.type,x,z,'nature',{elite:Z.elite&&Z.type!=='titan'});const e=enemies[enemies.length-1];e.wv=G.wave;
      if(Z.type==='titan'){G.boss=e;$('bossN').textContent='Moss Titan';$('boss').style.display='flex'}}
    if(Z.type==='mage')for(const s of[-1,1]){spawnEnemy('bouncer',s*3,-3,'nature',{elite:false});const b=enemies[enemies.length-1];b.hp=b.ghost=Math.round(b.max*.4)}};
  const start=()=>{academySet(false);kaelMode(true);G.cls='sword';G.mode='survival';startGame();G.demo=true;G.wGo=0;Z.on=true;
    rocks.forEach(r=>scene.remove(r.g));rocks=[];setTimeout(()=>{rocks.forEach(r=>scene.remove(r.g));rocks=[];put()},500)};
  document.head.insertAdjacentHTML('beforeend','<style>#stats,#wvB,#toast,#mm,#stB{visibility:hidden!important}</style>');
  addEventListener('message',m=>{const d=m.data;if(!d||!d.zoo||!Z.on)return;
    if(d.zoo==='now'){enemies.forEach(e=>e.cd=0);return}
    if(d.zoo==='passive'){Z.hold=d.on;return}
    Object.assign(Z,{type:d.zoo,elite:!!d.elite,count:d.count||1});put()});
  addEventListener('load',()=>setTimeout(()=>{start();setInterval(()=>{if(!Z.on||G.title)return;
    G.wGo=0;G.wnext=null;G.demo=true;G.noAttack=Z.hold; // no waves; "hold my attacks" lets you watch it fight
    if(P.hp<Z.hp)Z.hits++;if(P.hp<P.max*.4)P.hp=P.max;Z.hp=P.hp;
    if(!enemies.some(e=>e.state!=='dead')){if(!Z.dead)Z.dead=performance.now();else if(performance.now()-Z.dead>1500)put()}
    parent.postMessage({zooHits:Z.hits},'*')},100)},1200));
}
