/* life + feedback layer (portrait/app mode only). Loaded after top.js.
   A  hurt flash, low-hp heartbeat vignette, hit direction arrow, chest arrow, "killed by" line
   B  petals + fireflies, hopping critters, time-of-day tint, enemy sway, wave chime, boss swell, hero gear (already in game)
   C  20 extras, numbered in the comments below */
(function(){
if(!window.APP||!window.__S)return;
const S=window.__S,E=id=>document.getElementById(id),BASE=Object.assign({},TUNE);
const vib=p=>{try{navigator.vibrate&&navigator.vibrate(p)}catch(e){}};
const store={get(k,d){try{const v=JSON.parse(localStorage.getItem('tlw_'+k));return v==null?d:v}catch(e){return d}},set(k,v){try{localStorage.setItem('tlw_'+k,JSON.stringify(v))}catch(e){}}};
const fmtT=t=>Math.floor(t/60)+':'+String(Math.floor(t%60)).padStart(2,'0');
const NAMES={shard:'a shard',bouncer:'a bouncer',golem:'a golem',spitter:'a spitter',ram:'a ram',mage:'a mage',caster:'a caster',titan:'the titan'};
const MEDALS=[['boss1','first titan down'],['clean1','a clean first minute'],['t5','survived 5:00'],['t10','survived 10:00'],['k1000','1000 kills'],['lv15','level 15']];
const MUT=[['swift horde','enemies move 12% faster'],['glass hero','you hit 30% harder and take 40% more'],['gem rain','50% more xp']];

/* ---------- css + dom ---------- */
const css=document.createElement('style');
css.textContent=`
#hurtV,#lowV,#tod{position:fixed;inset:0;pointer-events:none}
#hurtV{z-index:7;opacity:0;box-shadow:inset 0 0 110px 26px rgba(225,45,70,.75)}
#lowV{z-index:6;opacity:0;background:radial-gradient(ellipse at center,rgba(0,0,0,0) 52%,rgba(170,20,45,.5) 100%)}
#lowV.on{animation:lowBeat 1.1s ease-in-out infinite}
@keyframes lowBeat{0%,100%{opacity:.35}14%{opacity:.9}28%{opacity:.4}42%{opacity:.8}60%{opacity:.35}}
#tod{z-index:1;mix-blend-mode:multiply}
#dirV{position:fixed;left:50%;top:46%;width:0;height:0;pointer-events:none;z-index:8;opacity:0}
#dirV i{position:absolute;left:-17px;top:-186px;width:0;height:0;border-left:17px solid transparent;border-right:17px solid transparent;border-bottom:34px solid #ff4a62}
#chestA{position:fixed;width:0;height:0;pointer-events:none;z-index:8;display:none}
#chestA i{position:absolute;left:-14px;top:-14px;width:0;height:0;border-left:14px solid transparent;border-right:14px solid transparent;border-bottom:28px solid #F5C76B}
#nova.full{animation:novaPulse 1.2s ease-in-out infinite}
@keyframes novaPulse{0%,100%{filter:drop-shadow(0 0 0 rgba(255,214,110,0));scale:1}50%{filter:drop-shadow(0 0 16px rgba(255,214,110,.95));scale:1.08}}
#xpFill.near{animation:xpGlow 1s ease-in-out infinite}
@keyframes xpGlow{0%,100%{filter:brightness(1)}50%{filter:brightness(1.5) drop-shadow(0 0 6px #F5C76B)}}
#boss{top:calc(var(--sa-t,0px) + 172px)!important;bottom:auto!important;width:70%!important}body:has(#lvl[style*="grid"],#over[style*="grid"]) :is(#goal,#chestA,#dirV,#lowV,#hurtV){visibility:hidden}
#tlwSum{margin:24px 0 8px;text-align:center;color:#FFF8EC;font:500 15px/1.5 Fredoka,sans-serif;text-shadow:0 1px 4px rgba(30,20,10,.6)}
#over #tlwSum,#over #tlwSum *{color:#FFF8EC!important;-webkit-text-fill-color:#FFF8EC!important;opacity:1}#over #tlwSum .md span{opacity:.5}#over #tlwSum .md span.on{opacity:1}#tlwSum p{margin:0 0 8px}#tlwSum b{font-weight:600}
#tlwSum .md{display:grid;grid-template-columns:1fr 1fr;gap:8px 16px;margin-top:16px;padding:0;background:none;box-shadow:none;text-align:left;font-size:12px}
#tlwSum .md span.on{font-weight:600}
`;
document.head.appendChild(css);
const mk=(id,html='')=>{const d=document.createElement('div');d.id=id;d.innerHTML=html;document.body.appendChild(d);return d};
const hurtV=mk('hurtV'),lowV=mk('lowV'),todV=mk('tod'),dirV=mk('dirV','<i></i>'),chestA=mk('chestA','<i></i>');

/* ---------- B: petals + fireflies (soft ambient) ---------- */
function points(n,color,size,add){const g=new THREE.BufferGeometry(),pos=new Float32Array(n*3),off=[];
  for(let i=0;i<n;i++)off.push({x:rnd(-16,16),z:rnd(-22,22),y:rnd(.4,5),ph:rnd(0,6.28),sp:rnd(.15,.45)});
  g.setAttribute('position',new THREE.BufferAttribute(pos,3));
  const p=new THREE.Points(g,new THREE.PointsMaterial({color,size,transparent:true,opacity:.85,depthWrite:false,blending:add?THREE.AdditiveBlending:THREE.NormalBlending}));
  p.frustumCulled=false;scene.add(p);return{p,pos,off,g}}
const petals=points(46,0xffd3e0,.34,false),flies=points(36,0xfff0a0,.3,true);
const wrap=(v,r)=>((v+r)%(2*r)+2*r)%(2*r)-r;
function ambient(t){
  for(let i=0;i<petals.off.length;i++){const o=petals.off[i],j=i*3;
    petals.pos[j]=P.x+wrap(o.x+t*.5+Math.sin(t*.6+o.ph)*1.5,16);petals.pos[j+1]=.3+(5-((t*o.sp+o.ph)%5));petals.pos[j+2]=P.z+wrap(o.z+t*.25,22)}
  for(let i=0;i<flies.off.length;i++){const o=flies.off[i],j=i*3;
    flies.pos[j]=P.x+wrap(o.x+Math.sin(t*.3+o.ph)*2.5,16);flies.pos[j+1]=.8+Math.abs(Math.sin(t*.7+o.ph))*1.6;flies.pos[j+2]=P.z+wrap(o.z+Math.cos(t*.25+o.ph)*2.5,22)}
  petals.g.attributes.position.needsUpdate=true;flies.g.attributes.position.needsUpdate=true;
  flies.p.material.opacity=.55+.35*Math.sin(t*2)}

/* ---------- B: critters that hop around and scatter from enemies ---------- */
const crit=[];const CC=[0xffc4d6,0xcfe8ff,0xfff2b0,0xd4f5c4,0xe6d1ff,0xffd9b0];
for(let i=0;i<6;i++){const m=new THREE.Mesh(new THREE.IcosahedronGeometry(.3,0),new THREE.MeshBasicMaterial({color:CC[i]}));
  const e1=new THREE.Mesh(new THREE.ConeGeometry(.09,.3,4),m.material);e1.position.set(-.12,.3,0);const e2=e1.clone();e2.position.x=.12;m.add(e1,e2);
  scene.add(m);crit.push({m,x:rnd(-8,8),z:rnd(-14,14),tx:0,tz:0,ph:rnd(0,6.28),w:0,cheer:0})}
window.__crit=crit;
function critters(dt,t){for(const c of crit){
  let fx=0,fz=0;for(const e of enemies){const dx=c.x-e.x,dz=c.z-e.z,d=Math.hypot(dx,dz);if(d<6&&d>.01){fx+=dx/d;fz+=dz/d}}
  const hd=Math.hypot(c.x-P.x,c.z-P.z);if(hd<2.5){fx+=(c.x-P.x)/(hd||1);fz+=(c.z-P.z)/(hd||1)}
  const fl=Math.hypot(fx,fz);let sp=0;
  if(fl>.1){c.tx=c.x+fx/fl*5;c.tz=c.z+fz/fl*5;sp=4.2}else{c.w-=dt;if(c.w<=0){c.w=rnd(1.5,4);c.tx=c.x+rnd(-5,5);c.tz=c.z+rnd(-5,5)}sp=Math.hypot(c.tx-c.x,c.tz-c.z)>.4?1.3:0}
  const dx=c.tx-c.x,dz=c.tz-c.z,d=Math.hypot(dx,dz)||1;if(sp){c.x=clamp(c.x+dx/d*sp*dt,-ARENA+2,ARENA-2);c.z=clamp(c.z+dz/d*sp*dt,-ARENA+2,ARENA-2);c.m.rotation.y=Math.atan2(dx,dz)}
  if(Math.hypot(c.x-P.x,c.z-P.z)>24){const a=rnd(0,6.28);c.x=clamp(P.x+Math.cos(a)*12,-ARENA+2,ARENA-2);c.z=clamp(P.z+Math.sin(a)*14,-ARENA+2,ARENA-2);c.tx=c.x;c.tz=c.z}
  c.cheer=Math.max(0,(c.cheer||0)-dt);c.m.position.set(c.x,.3+(sp?Math.abs(Math.sin(t*(sp>3?14:7)+c.ph))*(sp>3?.45:.22):0)+(c.cheer>0?Math.abs(Math.sin(t*16+c.ph))*.9:0),c.z)}}

/* ---------- B: time of day (multiply tint over the run) ---------- */
const STOPS=[[0,[255,226,196]],[150,[255,255,255]],[300,[255,222,168]],[480,[196,170,222]],[660,[150,162,208]]];
function tod(){const T=G.time;let a=STOPS[0],b=STOPS[STOPS.length-1];
  for(let i=0;i<STOPS.length-1;i++)if(T>=STOPS[i][0]&&T<=STOPS[i+1][0]){a=STOPS[i];b=STOPS[i+1];break}
  const k=T>=STOPS[STOPS.length-1][0]?1:clamp((T-a[0])/(b[0]-a[0]||1)),c=a[1].map((v,i)=>Math.round(v+(b[1][i]-v)*k));
  todV.style.background='rgb('+c.join(',')+')'}

/* ---------- A: hurt feedback ---------- */
function screenDir(x,z){const v=new THREE.Vector3(x,1,z).project(camera),h=new THREE.Vector3(P.x,1,P.z).project(camera);return Math.atan2(v.x-h.x,(v.y-h.y))*180/Math.PI}
const h0=hurtPlayer;
hurtPlayer=function(d,fx_,fz_,el,...a){
  const hp0=P.hp,r=h0.call(this,Math.max(1,Math.round(d*(S.takeMul||1))),fx_,fz_,el,...a),taken=hp0-P.hp;
  if(taken>0){
    S.firstHurt=S.firstHurt||G.time<60;
    hurtV.animate([{opacity:Math.min(1,.45+taken/P.max*3)},{opacity:0}],{duration:520,easing:'ease-out'}); /* 11 shake scaled to the hit */
    shake=Math.max(shake,Math.min(.5,.1+taken/P.max*1.4));vib(taken>P.max*.15?[40,30,40]:22);
    if(typeof fx_==='number'){dirV.style.transform='rotate('+screenDir(fx_,fz_).toFixed(0)+'deg)';dirV.animate([{opacity:1},{opacity:0}],{duration:800,easing:'ease-out'})} /* 1 hit direction */
    let best=null,bd=4.5;for(const e of enemies){const dd=Math.hypot(e.x-P.x,e.z-P.z);if(dd<bd){bd=dd;best=e}}
    S.killer=best?(NAMES[best.type]||'a monster'):(S.killer||'something')}
  return r};

/* ---------- boss + chest arrows, elite warning, wave chime, boss swell ---------- */
function chestArrow(){const c=enemies.find(e=>e.chest);if(!c){chestA.style.display='none';return}
  const v=new THREE.Vector3(c.x,1,c.z).project(camera);
  if(v.z<1&&Math.abs(v.x)<.88&&Math.abs(v.y)<.88){chestA.style.display='none';return}
  const m=.86,k=Math.max(Math.abs(v.x)/m,Math.abs(v.y)/m,.001),x=v.x/k,y=v.y/k;
  chestA.style.display='block';chestA.style.left=((.5+x*.5)*innerWidth)+'px';chestA.style.top=((.5-y*.5)*innerHeight)+'px';
  chestA.style.transform='rotate('+Math.atan2(v.x,v.y)*180/Math.PI+'deg)'}
const sp0=spawnEnemy;spawnEnemy=function(...a){const n=enemies.length,r=sp0.apply(this,a),e=enemies[enemies.length-1];
  if(enemies.length>n&&e&&e.elite&&!e.T.boss&&G.time>1){ringFx(e.x,e.z,0xf5c76b,.5,4,.9,.95);try{playS('pluck',.3,.6,.2)}catch(_){}} /* 19 elite warning */
  return r};
const sw0=startWave;startWave=function(w){try{playS('pluck',.22,1.7,.15)}catch(_){}return sw0.apply(this,arguments)};
const sb0=spawnBoss;spawnBoss=function(){const r=sb0.apply(this,arguments);sfx('roar');shake=Math.max(shake,.5);vib([120,60,120]);hurtV.animate([{opacity:.5},{opacity:0}],{duration:900});return r};

/* ---------- C: gains, rewards ---------- */
const GOLDM=new THREE.MeshBasicMaterial({color:0xffd45a});
const ke=killEnemy;killEnemy=function(e,quiet){const r=ke.apply(this,arguments);
  if(e&&!quiet){
    if(e.T.boss)S.boss1=true;
    else if(Math.random()<.05){spawnXpOrb(e.x,e.z);const o=xpOrbs[xpOrbs.length-1];o.v=5;o.m.scale.setScalar(3);o.m.material=GOLDM;ringFx(e.x,e.z,0xffd45a,.2,2,.4,.9)} /* 5 rare gold gem */}
  return r};
const gx=gainXp;gainXp=function(n){const l0=P.lv,r=gx.call(this,S.xpMul?Math.max(1,Math.round(n*S.xpMul)):n);
  if(P.lv!==l0){for(const o of xpOrbs)o.pull=true;ringFx(P.x,P.z,0x7fe0ff,.4,1.6+.25*P.lv,.7,.75);vib([30,40,60])} /* 2 gem vacuum, 3 pickup range ring */
  return r};
const hl=healPlayer;healPlayer=function(n,q){const a=P.hp,r=hl.apply(this,arguments);if(P.hp>a+3)ringFx(P.x,P.z,0x7dffa8,.3,3,.6,.8);return r}; /* 7 heal pulse */

/* ---------- per-run reset: mutator, medals, best ---------- */
function lifeReset(){S.lifeRun=G.runId;S.dead=false;S.killer=null;S.firstHurt=false;S.boss1=false;S.takeMul=1;S.xpMul=1;S.c25=S.c50=S.c100=false;S.kmi=0;S.mercy=0;S.dust=0;S.newMedals=[];
  Object.assign(TUNE,BASE);const d=Math.floor(Date.now()/864e5)%3;S.mut=d;
  if(d===0){TUNE.sp0=BASE.sp0*1.12;TUNE.spCap=BASE.spCap*1.12}
  if(d===1){TUNE.hdmg=Math.round(BASE.hdmg*1.3);WEAP.sword.dmg=TUNE.hdmg;WEAP.bow.dmg=Math.round(TUNE.hdmg*.75);S.takeMul=1.4}
  if(d===2)S.xpMul=1.5;
  setTimeout(()=>{if(G.runId===S.lifeRun&&!G.title)toast('today: <b>'+MUT[d][0]+'</b>')},1800)} /* 10 daily mutator */
function medal(k){const m=store.get('medals',{});if(m[k])return;m[k]=1;store.set('medals',m);S.newMedals.push(k);toast('medal <b>'+MEDALS.find(x=>x[0]===k)[1]+'</b>')} /* 20 medals */

function summary(){const best=store.get('best',0),isBest=G.time>best;if(isBest)store.set('best',Math.round(G.time)); /* 9 best time */
  const med=store.get('medals',{});let box=E('tlwSum');if(!box){box=document.createElement('div');box.id='tlwSum';const row=document.querySelector('#over .orow');row.parentNode.insertBefore(box,row)}
  box.innerHTML=`<p>killed by <b>${S.killer||'something'}</b> at <b>${fmtT(G.time)}</b></p>`+ /* 12 run summary: the card above already shows kills, level, damage */
    `<p>${isBest?'<b>new best time</b>':'best time <b>'+fmtT(best)+'</b>'}</p><div class="md">${MEDALS.map(m=>`<span class="${med[m[0]]?'on':''}">${med[m[0]]?'✓ ':'· '}${m[1]}</span>`).join('')}</div>`}

/* ---------- ult ready ---------- */
{const n=E('nova');if(n){let was=n.classList.contains('full');new MutationObserver(()=>{const f=n.classList.contains('full');if(f&&!was&&!G.title){toast('ult <b>ready</b>');vib(30)}was=f}).observe(n,{attributes:true,attributeFilter:['class']})}} /* 14 */

/* ---------- the frame ---------- */
let last=0,zk=1;
const cs0=camStep;camStep=function(dt){cs0(dt);
  const t=performance.now()/1000;
  if(S.lifeRun!==G.runId)lifeReset();
  ambient(t);critters(Math.min(dt,.05),t);
  if(G.title)return;
  tod();chestArrow();
  /* 16 camera breathing: pull back with the crowd and for bosses */
  const tz=1+.0028*Math.min(70,enemies.length)+(G.boss?.12:0);zk+=(tz-zk)*Math.min(1,dt*1.5);window.__zoomK=zk;
  if(G.paused)return;
  for(const e of enemies){if(e.state==='chase'&&!(e.stag>0)&&e.body)e.body.rotation.z=Math.sin(e.ph*3+(e.walk||0))*.12} /* 4 enemy sway */
  if(P.alive){
    const low=P.hp<P.max*.3;lowV.classList.toggle('on',low); /* A low hp heartbeat */
    E('xpFill').classList.toggle('near',P.xp/P.need>.8); /* 18 */
    S.dust-=dt;if(S.dust<=0&&Math.hypot(P.x-(S.lx||0),P.z-(S.lz||0))>.06){S.dust=.14;trail(P.x+rnd(-.3,.3),.12,P.z+rnd(-.3,.3),'nature',.35,.8)} /* 15 dust puffs */
    S.lx=P.x;S.lz=P.z;
    S.mercy-=dt;if(low&&S.mercy<=0){S.mercy=45;const a=rnd(0,6.28);spawnDrop(P.x+Math.cos(a)*2.5,P.z+Math.sin(a)*2.5);toast('a <b>heal gem</b> appeared')} /* 13 mercy heal */
    if(P.combo>=25&&!S.c25){S.c25=true;grantBuff()}if(P.combo>=50&&!S.c50){S.c50=true;grantBuff()}if(P.combo>=100&&!S.c100){S.c100=true;grantBuff()} /* 4 combo rewards */
    if(P.combo<5)S.c25=S.c50=S.c100=false;
    const km=[100,250,500,1000,2000];if(S.kmi<km.length&&G.kills>=km[S.kmi]){toast(km[S.kmi]+' <b>kills</b>');ringFx(P.x,P.z,0xf5c76b,.4,5,.7,.85);S.kmi++} /* 17 */
    if(S.boss1)medal('boss1');if(G.time>=60&&!S.firstHurt)medal('clean1');if(G.time>=300)medal('t5');if(G.time>=600)medal('t10');if(G.kills>=1000)medal('k1000');if(P.lv>=15)medal('lv15')}
  else if(!S.dead){S.dead=true;lowV.classList.remove('on');summary()}
};
})();
