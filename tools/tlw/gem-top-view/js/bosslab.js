'use strict';
/* ================= titan loop lab (?zoo&bosslab): the picker page drives the titan through a chosen list of attacks, in order.
   Inert without ?bosslab. */
if(new URLSearchParams(location.search).has('bosslab')){
const BL={seq:['slam'],i:0,gap:2,next:0,golems:'2',on:false};
const fire=a=>{const e=G.boss;if(!e||e.state==='spawn'||G.title)return;
  if(e.slamRing){scene.remove(e.slamRing);e.slamRing=null}
  e.state='wind';e.t=0;e.wl=0;e.aimed=false;e.quick=false;e.dashN=0;e.combo=0;e.atk=a;
  if(a==='dash3'){e.atk='dash';e.dashN=2}
  if(a==='slam2'){e.atk='slam';e.combo2=1}else e.combo2=0;
  if(e.atk==='slam')e.slamRing=dangerDisc(e.x,e.z,slamR(e.T),SLOWER*e.T.wind*1.4);
  if(a==='rain'){e.rain=[];for(let i=0;i<7;i++){const q=rnd(0,6.28),d=i?rnd(2,6.5):0;hazards.push({kind:'bomb',x:P.x+Math.sin(q)*d,z:P.z+Math.cos(q)*d,t:0,dur:SLOWER*e.T.wind*1.4+.7+i*.07,r:RAIN_R,dmg:8})}}
  if(a==='golems')golemCall(e,BL.golems);
  bossCry(e.atk)};
document.head.insertAdjacentHTML('beforeend','<style>#pz,#goals{visibility:hidden!important}#boss{top:8px!important;bottom:auto!important;opacity:1!important;translate:0 0!important}</style>');
setInterval(()=>{const e=G.boss;if(!e||!BL.on)return;if(camera.zoom!==.78){camera.zoom=.78;camera.updateProjectionMatrix()}
  e.cd=99;e.sumCD=99;if(e.hp<e.max*.6){e.hp=e.ghost=e.max}
  if(e.state==='recover'&&e.atk==='slam'&&e.combo2){e.combo2=0;e.state='wind';e.t=0;e.quick=true;e.slamRing=dangerDisc(e.x,e.z,slamR(e.T),SLOWER*e.T.wind*.9)}
  const now=performance.now();if(e.state!=='chase'||BL.busy){if(e.state!=='chase')BL.next=now+BL.gap*1000;return}
  if(now<BL.next||!BL.seq.length)return;
  const a=BL.seq[BL.i%BL.seq.length];BL.i++;fire(a);parent.postMessage({bossStep:(BL.i-1)%BL.seq.length},'*')},100);
addEventListener('message',m=>{const d=m.data;if(!d||!d.bl)return;BL.on=true;if(d.golems)BL.golems=d.golems;if(d.seq){BL.seq=d.seq;BL.i=0;BL.gap=d.gap||2;BL.next=performance.now()+600;
  const e=G.boss;if(e&&e.state!=='spawn'){e.state='chase';e.t=0;if(e.slamRing){scene.remove(e.slamRing);e.slamRing=null}}hazards.forEach(h=>h.m&&scene.remove(h.m));hazards=[];enemies.filter(o=>o!==G.boss).forEach(o=>{scene.remove(o.g)});enemies=enemies.filter(o=>o===G.boss)}});
addEventListener('load',()=>setTimeout(()=>{postMessage({zoo:'titan'},'*')},2600));
}
