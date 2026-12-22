'use strict';
/* App mode (?app), used by the Expo shell in gem-survivors/: portrait, straight into survival, one hero.
   ?hero=sword|bow picks who is equipped. Everything here is a no-op on the normal web game. */
{
const Q=new URLSearchParams(location.search);
if(Q.has('app')){
  const HERO=Q.get('hero')==='bow'?'bow':'sword';
  const css=document.createElement('style');
  css.textContent='#teamSwitch,#toLobby,#toTitle,#title{display:none!important}';
  document.head.appendChild(css);
  // one hero: the other two start knocked out, so there is nobody to swap to
  const begin=teamBegin;
  teamBegin=function(k){begin(k);for(const[id,m]of Object.entries(TEAM.members))if(id!==k)m.hp=0;teamRender()};
  // haptics through the native shell
  const post=t=>{if(window.ReactNativeWebView)window.ReactNativeWebView.postMessage(t)};
  const HAP={shatter:'light',hurt:'heavy',die:'error',levelUp:'success',roar:'heavy'};
  const play=sfx;let last=0;
  sfx=function(n,...a){const h=HAP[n];if(h){const now=performance.now();if(h!=='light'||now-last>110){last=now;post(h)}}return play(n,...a)};
  /* ---- 1. fast start: first card after a few kills, monsters hit a little softer because there are more of them ---- */
  const UPG={hp:['vitality','+12% health'],dmg:['might','+10% damage'],xp:['insight','+10% xp']},COST=[10,20,35,55,80];
  let owned={};try{owned=JSON.parse(localStorage.getItem('gemAppUp')||'{}')}catch(e){}
  const lvOf=k=>owned[k]||0;
  const hurt=hurtPlayer;hurtPlayer=function(d,...a){return hurt.call(this,Math.max(1,Math.round(d*.75)),...a)};
  const hit=hitEnemy;hitEnemy=function(e,base,...a){return hit.call(this,e,base*(1+.1*lvOf('dmg')),...a)};
  const begin2=teamBegin;
  teamBegin=function(k){begin2(k);const m=TEAM.members[k];m.max=Math.round(m.max*(1+.12*lvOf('hp')));m.hp=m.max;P.max=P.hp=hpGhost=m.max;P.need=4;renderHp();renderXp()};
  /* ---- 2. heavier hits: XP bursts out and flies to you, big kills freeze a beat, streaks shake ---- */
  const kill=killEnemy;let streakN=0,streakAt=0;
  killEnemy=function(e,quiet){
    if(!quiet&&e===G.boss&&!e.finHeld&&!e.ultHeld){bossHold(e);return}
    let got=0;const gx=gainXp;gainXp=n=>{got+=n};
    try{kill.call(this,e,quiet)}finally{gainXp=gx}
    if(quiet||e.state!=='dead')return;
    if(got){const v=got*(1+.1*lvOf('xp'));dropGem(e,Math.max(1,Math.floor(v)+(Math.random()<v%1?1:0)))}
    const now=performance.now();streakN=now-streakAt<450?streakN+1:1;streakAt=now;
    const big=e.elite||e.T.size>1.4;
    if(big){hitStop=Math.max(hitStop,.11);shake=Math.max(shake,.42);post('heavy')}
    else if(streakN%5===0){hitStop=Math.max(hitStop,.06);shake=Math.max(shake,.22);post('heavy')}
  };
  const open=openLevel;openLevel=function(...a){if(P.alive)return open.apply(this,a)}; // never over the death screen
  // the titan's last hit: story mode's finisher (freeze, red impact frames, then it shatters)
  function bossHold(e){
    e.finHeld=true;P.poseT=2.4;e.hp=0;e.state='dead';e.bar.scale.setScalar(0);e.flash.value=1;
    if(e.tele){scene.remove(e.tele.g);e.tele=null}if(e.slamRing){scene.remove(e.slamRing);e.slamRing=null}if(e.line){scene.remove(e.line);e.line=null}if(e.sg)e.sg.g.visible=false;
    const hold=FIN.hold[FIN.v],run=G.runId,t0=performance.now();P.inv=99;hitStop=Math.max(hitStop,hold);finStart(e);post('heavy');sfx('slam');
    finT(()=>{e.flash.value=.15},.12);
    (function wait(){if(G.runId!==run){finClear();return}
      if(G.paused||performance.now()-t0<hold*1000){requestAnimationFrame(wait);return}
      $('flash').animate([{opacity:.28},{opacity:0}],{duration:500});ringFx(e.x,e.z,0xffffff,.4,5,.7,.9);shake=Math.max(shake,.6);
      killEnemy(e);finHit(e);post('success');P.inv=2;setTimeout(()=>{if(G.runId===run)finClear()},1600)})();
  }
  // every monster leaves its own gem: its colour, and bigger the more it is worth
  const MATS={};
  const GLOWS={},glowGeo=new THREE.CircleGeometry(.36,28),glowTex=(()=>{const cv=document.createElement('canvas');cv.width=cv.height=128;const x=cv.getContext('2d');x.fillStyle='#fff';
    for(const[r,o]of[[64,.22],[44,.3],[25,.4]]){x.globalAlpha=o;x.beginPath();x.arc(64,64,r,0,7);x.fill()}return new THREE.CanvasTexture(cv)})();
  function glow(col){const m=new THREE.Mesh(glowGeo,GLOWS[col]||(GLOWS[col]=new THREE.MeshBasicMaterial({map:glowTex,color:col,transparent:true,depthWrite:false})));m.rotation.x=-Math.PI/2;m.position.y=-.18;return m}
  function dropGem(e,v){
    if(xpOrbs.length>=60){let far=0,fd=-1;xpOrbs.forEach((o,i)=>{const d=(o.x-P.x)**2+(o.z-P.z)**2;if(d>fd){fd=d;far=i}});const o=xpOrbs.splice(far,1)[0];scene.remove(o.m);v+=o.v||1}
    spawnXpOrb(e.x,e.z);const o=xpOrbs[xpOrbs.length-1],c=ECOL[e.el][e.type];o.v=v;
    o.m.add(glow(c[0]));
    o.m.material=MATS[c[0]+c[1]]||(MATS[c[0]+c[1]]=gemMat(c[0],c[1],1.5));o.m.scale.setScalar(Math.min(3.6,1.9+Math.sqrt(v)*.4));
  }
  let ping=0,pingAt=0;
  window.xpPing=()=>{const now=performance.now();ping=now-pingAt<600?Math.min(ping+1,14):0;if(now-pingAt<45)return;pingAt=now;playS('pluck',.35,1+ping*.07,.18)};
  /* ---- 3. one more run: shards buy permanent upgrades, and the death screen says how close you were ---- */
  let prevBest=0;
  const ended=runEnded;
  runEnded=function(r){prevBest=SV.s.surv.best.wave;const gain=ended.call(this,r);setTimeout(()=>shop(r),0);return gain};
  function shop(r){
    const ob=document.querySelector('#overT .ob');
    if(ob&&prevBest){const gap=prevBest-r.wave;ob.textContent=gap<0?'new best wave!':gap===0?'you tied your best wave':`${gap} wave${gap>1?'s':''} short of your best`}
    let box=$('appShop');if(!box){box=document.createElement('div');box.id='appShop';$('overT').after(box)}
    const have=SV.s.wallet.shards;
    box.innerHTML=`<p><b>${have}</b> shards</p><div>${Object.entries(UPG).map(([k,[name,txt]])=>{const l=lvOf(k),c=COST[l];
      return `<button data-up="${k}" ${c===undefined||have<c?'disabled':''}><b>${name}</b><small>${txt}</small><em>${c===undefined?'max':c+' shards'}</em><i>lv ${l}</i></button>`}).join('')}</div>`;
    box.onclick=ev=>{const b=ev.target.closest('button[data-up]');if(!b||b.disabled)return;const k=b.dataset.up,c=COST[lvOf(k)];if(c===undefined||SV.s.wallet.shards<c)return;
      SV.s.wallet.shards-=c;owned[k]=lvOf(k)+1;localStorage.setItem('gemAppUp',JSON.stringify(owned));persist();renderWallet();sfx('levelUp');shop(r)};
  }
  /* ---- 4. cleaner portrait screen ---- */
  /* the shell passes the iPhone's insets: the WebView does not report the Dynamic Island on its own */
  for(const[v,k,side]of[['--sa-t','sat','top'],['--sa-b','sab','bottom']])if(+Q.get(k))document.documentElement.style.setProperty(v,`max(${+Q.get(k)}px,env(safe-area-inset-${side},0px))`);
  // calmer screen: only crits and your own damage/heals get numbers, ordinary monsters carry no health bar
  const pop=popNum;popNum=function(x,y,z,txt,cls,...a){if(cls===''||cls==='dot'||cls==='resist')return;return pop.call(this,x,y,z,txt,cls,...a)};
  const spawn=spawnEnemy;spawnEnemy=function(...a){const n=enemies.length,r=spawn.apply(this,a),e=enemies[enemies.length-1];
    if(enemies.length>n&&!e.T.boss&&!e.elite&&e.bar.children[0])e.bar.children[0].visible=false;return r};
  css.textContent+=`#stB,#wvL,#stats .wb,#streak{display:none!important}
#stats,#pz,#snd{top:calc(var(--sa-t,0px) + 8px)!important}
#hud{top:calc(var(--sa-t,0px) + 64px)!important}
/* passives: a small read-only strip under the bars, away from the buttons you press */
#skills{top:calc((var(--sa-t,0px) + 144px) / .7)!important;bottom:auto!important;left:24px!important;right:auto!important;width:auto!important;justify-content:flex-start!important;pointer-events:none;zoom:.7;opacity:.85}
#combo{scale:.7}
.edge{opacity:.7;scale:.7}
/* one lane per announcement, top to bottom: wave title, the numbers over the hero, and the toast (level up, swarm) under the hero */
#wvB{top:calc(var(--sa-t,0px) + 176px)!important}#wvB b{font-size:38px!important}#wvB span{font-size:12px!important}
#toast{top:62%!important}
body:has(#lvl[style*="grid"],#lvl[style*="flex"],#over[style*="grid"]) :is(.num,#toast,#wvB,#combo){visibility:hidden}
#combo{top:calc(50% - 40px)!important;left:calc(50% + 56px)!important}
#appShop{width:min(360px,calc(100cqw - 32px));margin:16px auto;font-family:Fredoka,sans-serif}
#appShop p{margin:0 0 8px;color:#FFF8EC;font-size:15px;text-align:center}
#appShop p b{all:unset;color:#f5c76b;font-weight:700}
#appShop>div{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}
#appShop button{display:flex;flex-direction:column;align-items:center;gap:4px;min-height:112px;padding:16px 8px;border:0;border-radius:21px;background:#F6F0E1;color:#4A3828;font:500 12px/1.3 Fredoka,sans-serif}
#appShop button b{font-size:15px}#appShop button em{font-style:normal;font-weight:700;margin-top:auto}#appShop button i{font-style:normal;color:#6E5A47}
#appShop button:disabled{opacity:.55}#appShop button:active{scale:.96}`;
  /* ---- picked from the tlw: XP gems with a colour glow (no white outline) ---- */
  const bare=spawnXpOrb,rimG=outGeo(xpG,1.16),rimM=new THREE.MeshBasicMaterial({color:0xffffff,side:THREE.DoubleSide,depthWrite:false});
  spawnXpOrb=function(...a){bare.apply(this,a);const m=xpOrbs[xpOrbs.length-1].m,rim=new THREE.Mesh(rimG,rimM);m.clear();rim.renderOrder=1;m.renderOrder=2;m.add(rim)};
  addEventListener('pointerdown',()=>audio(),{once:true,capture:true}); // iOS only starts sound from a touch
  setTimeout(()=>{G.cls=HERO;G.mode='survival';document.documentElement.classList.remove('boot');academySet(false);kaelMode(false);startGame();post('ready')},0);
}
}
