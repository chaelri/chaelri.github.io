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
  const sp=spawnEnemy;
  spawnEnemy=function(...a){const n=enemies.length,r=sp.apply(this,a),e=enemies[enemies.length-1];
    if(enemies.length>n&&e&&e.bar&&!e.T.boss){
      if(e.bar.children[0])e.bar.children[0].visible=true;
      /* visibility: a bigger body, a dark pad and a white ring under every monster so it pops off the grass */
      const K=1.55,R=e.T.r*1.5*K;
      if(e.bm)e.bm.scale.multiplyScalar(K);
      const pad=new THREE.Mesh(new THREE.CircleGeometry(R,28),new THREE.MeshBasicMaterial({color:0x1a1208,transparent:true,opacity:.45,depthWrite:false}));
      const ring=new THREE.Mesh(new THREE.RingGeometry(R*.86,R,28),new THREE.MeshBasicMaterial({color:0xffffff,transparent:true,opacity:.95,depthWrite:false}));
      for(const m of[pad,ring]){m.rotation.x=-Math.PI/2;m.position.y=.07;m.renderOrder=2;e.g.add(m)}
      e.bar.scale.setScalar(e.mini?.8:1);
      const off=e.T.size*(e.mini?.75:1)*K*.8+.5;
      e.bar.position.x-=Math.sin(YAW)*off;e.bar.position.z-=Math.cos(YAW)*off}
    return r};
  const tb=teamBegin;teamBegin=function(k){tb(k);P.need=25;renderXp()};
}
