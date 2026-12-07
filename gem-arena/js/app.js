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
    let got=0;const gx=gainXp;gainXp=n=>{got+=n};
    try{kill.call(this,e,quiet)}finally{gainXp=gx}
    if(quiet||e.state!=='dead')return;
    if(got){const v=got*(P.lv<4?1:.6)*(1+.1*lvOf('xp')),total=Math.max(1,Math.floor(v)+(Math.random()<v%1?1:0)),n=Math.min(total,5);
      for(let i=0;i<n;i++){spawnXpOrb(e.x,e.z);xpOrbs[xpOrbs.length-1].v=Math.floor(total/n)+(i<total%n?1:0)}}
    const now=performance.now();streakN=now-streakAt<450?streakN+1:1;streakAt=now;
    const big=e.elite||e.T.size>1.4;
    if(big){hitStop=Math.max(hitStop,.11);shake=Math.max(shake,.42);post('heavy')}
    else if(streakN%5===0){hitStop=Math.max(hitStop,.06);shake=Math.max(shake,.22);post('heavy')}
  };
  const open=openLevel;openLevel=function(...a){if(P.alive)return open.apply(this,a)}; // never over the death screen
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
#combo{top:calc(var(--sa-t,0px) + 184px)!important;left:16px!important;scale:.7}
.edge{opacity:.7;scale:.7}
/* square tiles instead of the round gem cuts; the dark part from the top is the cooldown */
body .rb .gem,body #skills .sk .gem{display:none!important}
body .rb::before,body .rb::after{display:none!important}
body #acts .rb,body #roll,body #nova,body #skills .sk{--tile:#7c5cd6;border-radius:13px!important;color:#FFF8EC!important;border:0!important;filter:drop-shadow(0 3px 4px rgba(30,22,12,.45))!important;
  background:linear-gradient(rgba(20,12,8,.62) calc((1 - var(--p,1)) * 100%),transparent 0) var(--tile)!important}
body #roll{--tile:#db2777;border-radius:21px!important}body #nova{--tile:#b7791f}body #skills .sk{--tile:#12805f;border-radius:8px!important}
body #acts .rb>svg:not(.gem),body #roll>svg:not(.gem),body #nova>svg:not(.gem){stroke:#FFF8EC;width:48%!important;height:48%!important}
#appShop{width:min(360px,calc(100cqw - 32px));margin:16px auto;font-family:Fredoka,sans-serif}
#appShop p{margin:0 0 8px;color:#FFF8EC;font-size:15px;text-align:center}
#appShop p b{all:unset;color:#f5c76b;font-weight:700}
#appShop>div{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}
#appShop button{display:flex;flex-direction:column;align-items:center;gap:4px;min-height:112px;padding:16px 8px;border:0;border-radius:21px;background:#F6F0E1;color:#4A3828;font:500 12px/1.3 Fredoka,sans-serif}
#appShop button b{font-size:15px}#appShop button em{font-style:normal;font-weight:700;margin-top:auto}#appShop button i{font-style:normal;color:#6E5A47}
#appShop button:disabled{opacity:.55}#appShop button:active{scale:.96}`;
  addEventListener('pointerdown',()=>audio(),{once:true,capture:true}); // iOS only starts sound from a touch
  setTimeout(()=>{G.cls=HERO;G.mode='survival';document.documentElement.classList.remove('boot');academySet(false);kaelMode(false);startGame();post('ready')},0);
}
}
