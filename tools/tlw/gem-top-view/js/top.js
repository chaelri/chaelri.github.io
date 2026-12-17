/* ---- every difficulty number lives here (tuned with a bot, see knowledge in the commit message) ---- */
window.TUNE=Object.assign({hp0:1.8,hpW:0.1,hpG:1.1,dm0:1,dmW:0.1,sp0:0.85,spW:0.06,spCap:1.7,cap0:10,capW:8,capMax:70,sp0s:0.34,spw:0.02,spMin:0.12,touch:0.9,boss:[1,1.6,2.3,3.2,4.4],bossDm:1.3,bossHp:[8000,16000,28000,42000,60000],hdmg:14,hcd:0.42,hg:0},(()=>{try{return JSON.parse(new URLSearchParams(location.search).get('tune')||'{}')}catch(e){return {}}})());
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
  const S={run:null,lv:1,ev:40,evN:0,ring:null,ang:0,blades:[],wt:0,ac:0,rr:2,rg:0,calm:0,kc:0,kt:0,gi:0,nb:150,bn:0};
  window.__S=S;const bladeGeo=new THREE.OctahedronGeometry(.4),bladeMat=new THREE.MeshBasicMaterial({color:0xffe48a});
  function tlwReset(){for(const b of S.blades)scene.remove(b);S.blades=[];S.lv=1;S.ev=40;S.evN=0;S.run=G.runId;S.nb=150;S.bn=0;P.slots=[];renderActs();S.calm=0;S.kc=0;S.kt=0;S.gi=0;S.wt=0;S.ac=0;S.rr=2;S.rg=0;U.regen=0;U.guard=0;WEAP.sword.reach=2.4;WEAP.sword.dmg=TUNE.hdmg;WEAP.sword.cd=TUNE.hcd;WEAP.bow.dmg=TUNE.hdmg*.75;WEAP.bow.cd=.2;rrLabel()}
  function growth(){ /* every level: longer, harder sword; the blade ring joins at level 3 and gains a blade every 2 levels */
    const lv=P.lv;WEAP.sword.reach=2.4+Math.min(1.2,.1*(lv-1));WEAP.sword.dmg=Math.round(TUNE.hdmg*(1+TUNE.hg*(lv-1)));WEAP.bow.dmg=Math.round(TUNE.hdmg*.75*(1+TUNE.hg*(lv-1)));
    const want=lv>=4?Math.min(6,2+Math.floor((lv-4)/3)):0;
    while(S.blades.length<want){const m=new THREE.Mesh(bladeGeo,bladeMat);m.scale.set(.55,.25,2.2);m.renderOrder=3;scene.add(m);S.blades.push(m)}
    if(lv===4)toast('blade <b>ring</b>');else if(lv>4&&(lv-4)%3===0&&want<=6)toast('+1 <b>blade</b>');
  }
  const gx=gainXp;gainXp=function(n){const l0=P.lv;gx.call(this,n);if(P.lv!==l0){growth();hs(.14);S.calm=Math.max(S.calm,5)}};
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
    /* breathers: after an event, a level-up or a milestone the horde thins out for a few seconds */
    if(S.calm>0){S.calm-=dt;G.spawnT=Math.max(G.spawnT,.9)}
    if(S.kt>0){S.kt-=dt;if(S.kt<=0)S.kc=0}
    /* goals: a milestone every minute of survival: a 60% heal, a gem burst and a breather */
    {const T=G.time,list=[60,120,180,240,300],next=S.gi<list.length?list[S.gi]:300+60*(S.gi-list.length+1),prev=S.gi===0?0:S.gi<=list.length?list[S.gi-1]:300+60*(S.gi-list.length);
      const gi=document.getElementById('goal');if(gi){gi.querySelector('b').style.width=Math.min(100,(T-prev)/(next-prev)*100)+'%';gi.lastElementChild.textContent=Math.floor(T/60)+':'+String(Math.floor(T%60)).padStart(2,'0')+'  next reward '+Math.floor(next/60)+':00'}
      if(T>=next){S.gi++;P.hp=Math.min(P.max,P.hp+P.max*.6);renderHp();for(let i=0;i<12;i++){spawnXpOrb(P.x,P.z);const o=xpOrbs[xpOrbs.length-1];o.v=2}S.calm=8;toast(next>=300?'goal <b>reached</b>':'milestone <b>'+Math.floor(next/60)+':00</b>');ringFx(P.x,P.z,0xf5c76b,.4,7,.8,.9)}}
    /* passives */
    if(U.regen&&P.hp<P.max){S.rg+=dt;if(S.rg>=.5){P.hp=Math.min(P.max,P.hp+.75*U.regen*1.0);S.rg=0;renderHp()}}
    /* bosses on a clock: the first one at 2:30, then every ~2:50 after the last one falls; each is tougher */
    if(!G.boss&&G.time>=S.nb&&G.mode==='survival'){S.bn++;S.nb=1e9;spawnBoss({hp:1,name:['Gem Titan','Gem Titan II','Gem Titan III','Elder Titan','Elder Titan II'][Math.min(4,S.bn-1)]});if(G.boss){const hb=TUNE.bossHp[Math.min(4,S.bn-1)];G.boss.max=G.boss.hp=G.boss.ghost=hb}return}
    if(S.nb>=1e9&&!G.boss)S.nb=G.time+170;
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

if(window.APP){
  const S=window.__S,kj=killEnemy;
  killEnemy=function(e,quiet){const r=kj.apply(this,arguments);
    if(e&&!quiet&&!e.T.boss){S.kc++;S.kt=1.2;
      const hex=e.cB.getHex();ringFx(e.x,e.z,hex,.3,3.4*e.T.size,.5,.9);ringFx(e.x,e.z,0xffffff,.2,1.8*e.T.size,.3,.7);
      for(let i=0;i<6;i++)ember(e.x+rnd(-.5,.5),rnd(.4,1.3),e.z+rnd(-.5,.5));
      try{playS('pluck',.2,1+Math.min(.9,S.kc*.05),.12)}catch(_){}
      if(e.elite||e.chest){shake=Math.max(shake,.25);hs(.1)}}
    return r};
  const st=document.createElement('style');
  st.textContent='#nova{right:calc(24px + var(--sa-r,0px))!important;bottom:calc(32px + var(--sa-b,0px))!important;width:96px!important;height:96px!important}#goal{position:fixed;left:50%;translate:-50% 0;top:calc(var(--sa-t,0px) + 140px);width:56%;pointer-events:none;z-index:5;text-align:center}#goal i{display:block;height:6px;border-radius:3px;background:rgba(255,248,236,.28);overflow:hidden;position:relative}#goal i b{position:absolute;left:0;top:0;bottom:0;border-radius:3px;background:#F5C76B}#goal span{display:block;margin-top:8px;font:600 12px/1 Fredoka,sans-serif;letter-spacing:.04em;color:#FFF8EC;text-shadow:0 1px 3px rgba(40,30,10,.6)}';
  document.head.appendChild(st);
  const g=document.createElement('div');g.id='goal';g.innerHTML='<i><b style="width:0"></b></i><span></span>';
  /* the bar is the first child: the tick sets firstElementChild.style.width, so point it at the inner fill */
  document.body.appendChild(g);
}
