/* tlw: complete top view. Straight-down camera that follows the hero; screen-up = the direction the hero's controls call "forward". */
(function(){
  const q=new URLSearchParams(location.search),HM=parseFloat(q.get('h'))||1.0;
  const base=camStep;
  camStep=function(dt){
    base(dt);
    if(window.__tlwTick)window.__tlwTick(dt);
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
    {w:6,wt:3,ty:'spitter',el:'nature'},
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

/* ---- 1. power you can see, 2. things that scare you, 3. a reason to move (portrait/app mode only) ---- */
if(window.APP){
  const S={run:null,lv:1,ev:40,evN:0,ring:null,ang:0,blades:[],wt:0,ac:0,rr:2,rg:0};
  window.__S=S;const bladeGeo=new THREE.OctahedronGeometry(.4),bladeMat=new THREE.MeshBasicMaterial({color:0xffe48a});
  function tlwReset(){for(const b of S.blades)scene.remove(b);S.blades=[];S.lv=1;S.ev=40;S.evN=0;S.run=G.runId;S.wt=0;S.ac=0;S.rr=2;S.rg=0;U.regen=0;U.guard=0;WEAP.sword.reach=2.7;WEAP.sword.dmg=48;WEAP.bow.dmg=36;rrLabel()}
  function growth(){ /* every level: longer, harder sword; the blade ring joins at level 3 and gains a blade every 2 levels */
    const lv=P.lv;WEAP.sword.reach=2.7+Math.min(1.8,.14*(lv-1));WEAP.sword.dmg=Math.round(48*(1+.08*(lv-1)));WEAP.bow.dmg=Math.round(36*(1+.08*(lv-1)));
    const want=lv>=3?Math.min(8,2+Math.floor((lv-3)/2)):0;
    while(S.blades.length<want){const m=new THREE.Mesh(bladeGeo,bladeMat);m.scale.set(.55,.25,2.2);m.renderOrder=3;scene.add(m);S.blades.push(m)}
    if(lv===3)toast('blade <b>ring</b>');else if(lv>3&&lv%2===1)toast('+1 <b>blade</b>');else if(lv===8)toast('blades <b>faster</b>');
  }
  const gx=gainXp;gainXp=function(n){const l0=P.lv;gx.call(this,n);if(P.lv!==l0)growth()};
  const ang=a=>a;
  window.__tlwTick=function(dt){
    if(S.run!==G.runId)tlwReset();
    if(G.title||G.paused||!P.alive||G.demo)return;
    /* blade ring */
    const n=S.blades.length,rad=2.5+.12*P.lv,spd=P.lv>=8?5:3.2;S.ang+=dt*spd;
    for(let i=0;i<n;i++){const a=S.ang+i/n*Math.PI*2,m=S.blades[i];m.position.set(P.x+Math.cos(a)*rad,.9,P.z+Math.sin(a)*rad);m.rotation.y=-a}
    for(const e of enemies){if(e._br>0)e._br-=dt;if(!n||e._br>0||e.state==='spawn'||e.state==='dead')continue;
      for(let i=0;i<n;i++){const m=S.blades[i];if(Math.hypot(e.x-m.position.x,e.z-m.position.z)<.7+e.T.r*K_HIT){e._br=.45;hitEnemy(e,Math.round(WEAP.sword.dmg*.55),{x:P.x,z:P.z,kb:2,el:'gem'});break}}}
    /* full auto: skills fire on their own when something is close; only the prism step (ultimate) is pressed */
    S.ac-=dt;if(S.ac<=0){S.ac=.25;if(nearestFrom(P.x,P.z,9)&&!skBusy()&&!heroLocked())for(const k of P.slots){if(clsOf(k)===P.weapon&&!((P.acd[k]||0)>0)){castActive(k);break}}}
    /* constant stream: the wave number is just a clock, nobody waits for a wave to be cleared */
    if(!G.boss){S.wt+=dt;if(S.wt>=25){S.wt=0;startWave(G.wave+1)}}
    /* passives */
    if(U.regen&&P.hp<P.max){S.rg+=dt;if(S.rg>=.5){P.hp=Math.min(P.max,P.hp+.75*U.regen*1.0);S.rg=0;renderHp()}}
    /* events */
    if(G.boss||G.mode!=='survival')return;
    S.ev-=dt;if(S.ev>0)return;
    S.ev=Math.max(28,42-2*S.evN);const k=S.evN++%3,cyc=Math.floor((S.evN-1)/3);
    if(k===0){const c=Math.min(40,18+4*cyc);toast('swarm <b>closing in</b>');
      for(let i=0;i<c;i++){const a=i/c*Math.PI*2,t=tierPick();spawnEnemy('shard',clamp(P.x+Math.cos(a)*11,-ARENA+1,ARENA-1),clamp(P.z+Math.sin(a)*11,-ARENA+1,ARENA-1),t.el,{mini:true})}}
    else if(k===1){toast('elite <b>with a chest</b>');const a=rnd(0,6.28);spawnEnemy('golem',clamp(P.x+Math.cos(a)*12,-ARENA+2,ARENA-2),clamp(P.z+Math.sin(a)*12,-ARENA+2,ARENA-2),'fire',{elite:true});
      const e=enemies[enemies.length-1];e.max=e.hp=e.ghost=Math.round(e.max*(5+cyc));e.chest=true}
    else{toast('darts <b>incoming</b>');const side=Math.random()<.5?-1:1,t=tierPick();for(let i=0;i<6+2*cyc;i++)spawnEnemy('shard',clamp(P.x+side*12,-ARENA+1,ARENA-1),clamp(P.z+(i-3)*1.6,-ARENA+1,ARENA-1),t.el,{fast:true})}
  };
  const K_HIT=1.7;
  /* the chest: a burst of gems and a heal gem */
  const ke=killEnemy;killEnemy=function(e,quiet){const r=ke.apply(this,arguments);
    if(e&&e.chest&&!quiet){for(let i=0;i<14;i++){spawnXpOrb(e.x,e.z);const o=xpOrbs[xpOrbs.length-1];o.v=3;o.m.scale.setScalar(2.6)}spawnDrop(e.x,e.z);toast('chest <b>opened</b>')}
    return r};
}

if(window.APP){
  /* new passive cards, no roll card (there is no roll button any more) */
  UPS.regen=['life gem','heal 1.5 hp every second',5];UPS.guard=['hard shell','take 8% less damage',5];UPS.roll[5]=true;
  const hp0=hurtPlayer;hurtPlayer=function(d,...a){return hp0.call(this,Math.max(1,Math.round(d*(1-.08*(U.guard||0)))),...a)};
  const css=document.createElement('style');
  css.textContent='#acts,#roll{display:none!important}#reroll{display:block;margin:32px auto 0;height:40px;padding:0 24px;border-radius:21px;border:2px solid #F6F0E1;background:transparent;color:#F6F0E1;font:600 15px Fredoka,sans-serif}#reroll:active{scale:.96}';
  document.head.appendChild(css);
  const wrap=document.querySelector('#lvl .wrapL'),rb=document.createElement('button');rb.id='reroll';wrap.appendChild(rb);
  window.rrLabel=()=>{rb.textContent='reroll ('+(window.__S?__S.rr:2)+')';rb.style.display=(window.__S&&__S.rr<=0)?'none':'block'};
  rb.onclick=()=>{if(__S.rr<=0)return;__S.rr--;rrLabel();G.paused=false;G.lvOpen=0;$('lvl').style.display='none';openLevel()};
  new MutationObserver(()=>rrLabel()).observe($('cards'),{childList:true});
  rrLabel();
}
