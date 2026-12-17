/* animation layer (portrait/app mode only). Loaded after life.js. Post-step tweaks run inside camStep, which the main loop calls right before it renders.
   1 hero drop-in  2 level-up hop  3 death shatter  4 enemy pop-in + spawn ring  5 elite breathing  6 gem spin  7 heal gem spin  8 blade roll + pop
   9 xp bar  10 hp bar shake/heal glow  11 number pop  12 goal bar  13 ult press  14 card pick  15 boss banner  16 look-ahead  17 zoom punch
   18 death screen stagger  19 critter cheer  20 curtain (in index.html) */
(function(){
if(!window.APP||!window.__S)return;
const S=window.__S,E=id=>document.getElementById(id),clampK=x=>Math.max(0,Math.min(1,x));
const ease=x=>1-Math.pow(1-x,3),back=x=>{const c=1.7,k=x-1;return 1+(c+1)*k*k*k+c*k*k};
const HOLD=new URLSearchParams(location.search).has('hold');addEventListener('message',e=>{if(e.data==='lift'){window.__lifted=true;if(A.dropT===null)A.dropT=0}});
const A={dropT:null,run:null,landed:false,hop:0,dead:false,dk:0,px:null,pz:null,vx:0,vz:0,punch:0,gi:0};

const css=document.createElement('style');
css.textContent=`
#xpFill{transition:width .35s cubic-bezier(.2,.8,.2,1)}
.num{animation:numPop .32s cubic-bezier(.2,1.5,.4,1) both}
.num.crit,.num.total{animation-name:numPopC}
@keyframes numPop{0%{scale:.3}100%{scale:1}}
@keyframes numPopC{0%{scale:.2}45%{scale:1.5}100%{scale:1}}
#goal i b{transition:width .5s ease}
#nova{transition:scale .22s cubic-bezier(.3,1.7,.5,1)}#nova:active{scale:.86}
#over[style*="grid"] .card>*{animation:ovRise .55s cubic-bezier(.2,.8,.2,1) both}
#over .card>*:nth-child(1){animation-delay:.05s!important}#over .card>*:nth-child(2){animation-delay:.12s!important}#over .card>*:nth-child(3){animation-delay:.19s!important}
#over .card>*:nth-child(4){animation-delay:.26s!important}#over .card>*:nth-child(5){animation-delay:.33s!important}#over .card>*:nth-child(6){animation-delay:.4s!important}
#over .card>*:nth-child(7){animation-delay:.47s!important}#over .card>*:nth-child(8){animation-delay:.54s!important}
@keyframes ovRise{from{opacity:0;translate:0 28px}to{opacity:1;translate:0 0}}
#bossB{position:fixed;left:0;right:0;top:34%;height:96px;z-index:9;pointer-events:none;display:flex;flex-direction:column;align-items:center;justify-content:center;background:rgba(150,24,44,.94);color:#FFF8EC;opacity:0;font-family:Fredoka,sans-serif}
#bossB b{font:600 38px/1 Fredoka,sans-serif;letter-spacing:.02em}#bossB span{margin-top:8px;font:500 12px/1 Fredoka,sans-serif;letter-spacing:.12em;text-transform:uppercase}
#lvFlash{position:fixed;inset:0;z-index:7;pointer-events:none;opacity:0;background:radial-gradient(circle at 50% 46%,rgba(255,226,140,.65),rgba(255,226,140,0) 62%)}
`;
document.head.appendChild(css);
const bossB=document.createElement('div');bossB.id='bossB';bossB.innerHTML='<b></b><span>incoming</span>';document.body.appendChild(bossB);
const lvFlash=document.createElement('div');lvFlash.id='lvFlash';document.body.appendChild(lvFlash);

if(!TUNE.fx.numbers){popNum=function(){return null};holdNum=function(){return null}}
/* 14 pick a card: the chosen one pops, the others slide away, then the choice goes through */
{const cards=E('cards');cards&&cards.addEventListener('click',ev=>{const c=ev.target.closest&&ev.target.closest('.card2');if(!c||window.__nosel||c.dataset.sel)return;
  ev.stopPropagation();ev.preventDefault();c.dataset.sel='1';
  for(const o of cards.children){if(o===c)o.animate([{scale:1},{scale:1.08,offset:.55},{scale:1.04}],{duration:300,fill:'forwards',easing:'ease-out'});
    else o.animate([{opacity:1,translate:'0 0'},{opacity:0,translate:'0 14px'}],{duration:240,fill:'forwards'})}
  setTimeout(()=>{c.dataset.sel='go';c.click();c.dataset.sel=''},300)},true)}

/* 15 boss warning banner */
const sb=spawnBoss;spawnBoss=function(){const r=sb.apply(this,arguments);
  bossB.firstChild.textContent=(E('bossN')&&E('bossN').textContent||'titan').toLowerCase();
  bossB.animate(TUNE.fx.bannerSlide?[{opacity:1,transform:'translateX(-100%)'},{opacity:1,transform:'translateX(0)',offset:.16},{opacity:1,transform:'translateX(0)',offset:.78},{opacity:1,transform:'translateX(100%)'}]:[{opacity:0},{opacity:1,offset:.18},{opacity:1,offset:.78},{opacity:0}],{duration:2200,easing:'ease-in-out'}).finished.then(()=>{bossB.style.opacity=0});
  return r};

/* 4 spawn telegraph: a ring that shrinks onto the spot */
const sp=spawnEnemy;spawnEnemy=function(...a){const n=enemies.length,r=sp.apply(this,a),e=enemies[enemies.length-1];
  if(enemies.length>n&&e&&!e.T.boss&&G.time>.5)ringFx(e.x,e.z,e.cB.getHex(),1.3,.25,.6,.6);return r};

/* 17 zoom punch + 2 hop + 19 cheer on level-up; 9 xp bar flash on every gain */
const gx=gainXp;gainXp=function(n){const l0=P.lv,r=gx.apply(this,arguments);
  const f=E('xpFill');if(f)f.animate([{filter:'brightness(1.9)'},{filter:'brightness(1)'}],{duration:260});
  if(P.lv!==l0){if(TUNE.fx.hop)A.hop=.7;if(TUNE.fx.punch)A.punch=Math.max(A.punch,.08);if(TUNE.fx.flash)lvFlash.animate([{opacity:1},{opacity:0}],{duration:420,easing:'ease-out'});if(window.__crit)for(const c of window.__crit)c.cheer=.9}
  return r};
/* 10 hp bar shake on a hit, green glow on a heal */
const hp0=hurtPlayer;hurtPlayer=function(){const a=P.hp,r=hp0.apply(this,arguments),t=a-P.hp;
  if(t>0){E('hud').animate([{transform:'translateX(-7px)'},{transform:'translateX(6px)'},{transform:'translateX(-3px)'},{transform:'none'}],{duration:280});if(TUNE.fx.punch&&t>P.max*.15)A.punch=Math.max(A.punch,.04)}
  return r};
const hl=healPlayer;healPlayer=function(){const a=P.hp,r=hl.apply(this,arguments);
  if(P.hp>a+3)E('hud').animate([{boxShadow:'0 0 0 rgba(125,255,168,0)'},{boxShadow:'0 0 26px rgba(125,255,168,.85)'},{boxShadow:'0 0 0 rgba(125,255,168,0)'}],{duration:520});
  return r};
const ke=killEnemy;killEnemy=function(e,quiet){const r=ke.apply(this,arguments);if(TUNE.fx.punch&&e&&!quiet&&e.T.boss)A.punch=Math.max(A.punch,.12);return r};

function reset(){A.run=G.runId;A.dropT=HOLD&&!window.__lifted?null:0;A.landed=false;A.hop=0;A.dead=false;A.dk=0;A.gi=0;A.punch=0;A.px=null;hero.g.visible=true;hero.g.scale.setScalar(1)}

const cs=camStep;camStep=function(dt){cs(dt);
  if(A.run!==G.runId)reset();
  if(G.title)return;
  const t=performance.now()/1000;dt=Math.min(dt,.1);
  A.punch*=Math.exp(-dt*6);window.__punch=TUNE.fx.punch?A.punch:0;
  if(!TUNE.fx.hitstop)hitStop=0;if(!TUNE.fx.slowmo&&P.alive)G.slowmo=0;
  /* 16 look-ahead: the view leans the way you run */
  if(A.px!==null&&dt>0){A.vx+=(clampV((P.x-A.px)/dt)-A.vx)*Math.min(1,dt*6);A.vz+=(clampV((P.z-A.pz)/dt)-A.vz)*Math.min(1,dt*6)}
  A.px=P.x;A.pz=P.z;
  if(TUNE.fx.lookAhead&&!G.paused){camera.position.x+=A.vx*.42;camera.position.z+=A.vz*.42;camera.lookAt(camera.position.x,0,camera.position.z)}
  /* 1 drop-in */
  let yOff=0;const T=G.time;
  if(!A.landed&&P.alive){if(HOLD&&A.dropT===null)yOff=9;else{if(A.dropT===null)A.dropT=0;A.dropT+=dt;const k=clampK(A.dropT/.6);yOff=(1-ease(k))*9;if(k>=1){A.landed=true;ringFx(P.x,P.z,0xf5c76b,.3,4.5,.6,.9);ringFx(P.x,P.z,0xffffff,.2,2.4,.4,.7);for(let i=0;i<10;i++)ember(P.x+rnd(-.8,.8),rnd(.1,.6),P.z+rnd(-.8,.8))}}}
  /* 2 level-up hop and spin */
  if(A.hop>0&&!G.paused){A.hop=Math.max(0,A.hop-dt);const k=1-A.hop/.7;yOff+=Math.sin(Math.PI*k)*1.5;hero.g.rotation.y+=ease(k)*Math.PI*2}
  if(yOff>0)hero.g.position.y=yOff;
  /* 3 death: slow-motion, a shatter, the hero shrinks away */
  if(!P.alive){if(!A.dead){A.dead=true;A.dk=0;if(TUNE.fx.slowmo)G.slowmo=Math.max(G.slowmo||0,.6);ringFx(P.x,P.z,0xffffff,.3,6,.8,.9);ringFx(P.x,P.z,0xf5c76b,.3,4,.6,.9);for(let i=0;i<26;i++)ember(P.x+rnd(-.7,.7),rnd(.2,1.7),P.z+rnd(-.7,.7))}
    A.dk+=dt;const k=clampK(A.dk/.6);hero.g.scale.setScalar(Math.max(.001,1-ease(k)));if(k>=1)hero.g.visible=false}
  if(G.paused)return;
  /* 4 pop-in and 5 elite breathing */
  for(const e of enemies){
    if(e.state==='spawn'){e.g.scale.setScalar(Math.max(.02,back(clampK(e.t/.7))));e._pop=1}else if(e._pop){e.g.scale.setScalar(1);e._pop=0}
    if(e.elite&&e.bm&&!e.T.boss){if(!e._b)e._b=e.bm.scale.x;e.bm.scale.setScalar(e._b*(1+.07*Math.sin(t*4+(e.walk||0))))}}
  /* 6 gem spin, 7 heal gem spin and bob */
  for(const o of xpOrbs)o.m.rotation.y+=dt*3;
  for(const d of drops){d.m.rotation.y+=dt*2.2;d.m.position.y=.5+Math.sin(t*3+d.x)*.12}
  /* 8 blades roll along their length and pop in */
  for(const m of S.blades){m.rotation.z+=dt*9;if(m._t===undefined){m._t=0;m._s=m.scale.clone()}
    if(m._t<.45){m._t+=dt;const k=back(clampK(m._t/.45));m.scale.set(m._s.x*k,m._s.y*k,m._s.z*k)}}
  /* 12 goal bar pulse on a milestone */
  if(S.gi!==A.gi){if(A.gi!==undefined&&S.gi>A.gi&&E('goal'))E('goal').animate([{scale:1},{scale:1.22},{scale:1}],{duration:520,easing:'cubic-bezier(.2,1.4,.4,1)'});A.gi=S.gi}
};
function clampV(v){return Math.max(-12,Math.min(12,v))}
})();
