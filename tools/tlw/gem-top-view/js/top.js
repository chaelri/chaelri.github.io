/* tlw: complete top view. Straight-down camera that follows the hero; screen-up = the direction the hero's controls call "forward". */
(function(){
  const q=new URLSearchParams(location.search),HM=parseFloat(q.get('h'))||1.0;
  const base=camStep;
  camStep=function(dt){
    base(dt);
    if(G.title||CTS.on)return;
    const H=(VW()<VH()?58*HM:camDist()*HM),x=camT.x,z=camT.z;
    camera.up.set(-Math.sin(YAW),0,-Math.cos(YAW));
    camera.position.set(x,H,z);
    camera.lookAt(x,0,z);
  };
  /* skip the menus: straight into survival */
  const t=setInterval(()=>{
    if(!window.THREE||typeof startGame!=='function'||typeof G==='undefined'||!G.title)return;
    clearInterval(t);
    if(window.APP)return;setTimeout(()=>{try{
      const tt=document.getElementById('title');if(tt)tt.style.display='none';document.body.classList.remove('titling');
      academySet(false);kaelMode(false);G.cls=G.cls||'sword';G.mode='survival';startGame();
    }catch(e){console.error('tlw start',e)}},900);
  },200);
})();

/* ---- survivors pacing (portrait/app mode only) ---- */
if(window.APP){
  /* tiers: a new kind of monster joins the pool as the waves climb; early waves are only tiny green shards */
  const POOL=[
    {w:1,wt:10,ty:'shard',el:'nature',mini:true},
    {w:4,wt:6,ty:'shard',el:'nature'},
    {w:5,wt:5,ty:'shard',el:'water',mini:true},
    {w:7,wt:5,ty:'shard',el:'water'},
    {w:8,wt:4,ty:'bouncer',el:'nature',mini:true},
    {w:11,wt:4,ty:'bouncer',el:'water'},
    {w:12,wt:3,ty:'shard',el:'fire'},
    {w:14,wt:3,ty:'spitter',el:'nature'},
    {w:16,wt:3,ty:'bouncer',el:'fire'},
    {w:18,wt:2,ty:'ram',el:'water'},
    {w:20,wt:2,ty:'golem',el:'fire'},
    {w:23,wt:2,ty:'mage',el:'water'},
    {w:26,wt:2,ty:'caster',el:'fire'}];
  window.tierPick=function(){const p=POOL.filter(t=>G.wave>=t.w);let s=0;for(const t of p)s+=t.wt;let r=Math.random()*s;for(const t of p){r-=t.wt;if(r<=0)return t}return p[0]};
  /* every monster shows its health bar; in a straight-down view "above" is screen-up, so the bar sits on the monster's screen-up side */
  /* vivid colours that separate from the olive grass */
  const V={nature:{shard:['#c8ff4a','#2f8a0c'],bouncer:['#9bff6a','#1f7a2a']},water:{shard:['#44dcff','#0a58b8'],bouncer:['#6fa0ff','#2a3fc0']},fire:{shard:['#ff6a2e','#a01010'],bouncer:['#ff4a6a','#9a1030']}};
  for(const el in V)for(const ty in V[el])ECOL[el][ty]=V[el][ty];
  const GLOWTEX=(()=>{const cv=document.createElement('canvas');cv.width=cv.height=128;const x=cv.getContext('2d'),g=x.createRadialGradient(64,64,0,64,64,64);g.addColorStop(0,'rgba(255,255,255,.9)');g.addColorStop(.35,'rgba(255,255,255,.45)');g.addColorStop(1,'rgba(255,255,255,0)');x.fillStyle=g;x.fillRect(0,0,128,128);return new THREE.CanvasTexture(cv)})();
  const sp=spawnEnemy;
  spawnEnemy=function(...a){const n=enemies.length,r=sp.apply(this,a),e=enemies[enemies.length-1];
    if(enemies.length>n&&e&&e.bar&&!e.T.boss){
      if(e.bar.children[0])e.bar.children[0].visible=true;
      /* visibility: bigger body + vivid colour (no ring, no pad, no glow) */
      const K=1.7,R=e.T.r*2.4*K;
      if(e.bm)e.bm.scale.multiplyScalar(K);
      e.walk=Math.random()*6.28;
      e.bar.scale.setScalar(e.mini?.8:1);
      const off=e.T.size*(e.mini?.75:1)*K*.8+.5;
      e.bar.position.x-=Math.sin(YAW)*off;e.bar.position.z-=Math.cos(YAW)*off}
    return r};
  const tb=teamBegin;teamBegin=function(k){tb(k);P.need=10;renderXp()};
}
