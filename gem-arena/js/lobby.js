'use strict';
/* ================= lobby =================
   Your hero stands in the star court with the controls on the edges: who you are (upper left), shards, shop and settings (upper right),
   your hero (lower left), what you play and the play button (lower right). Duos and trios show the bots who come with you; tap one to swap them.
   Play fills the match with heroes and drops you into a random map. Custom goes to the map screen instead (js/royale.js).
   Sizes of the standard matches: BR_STD in js/royale.js. The shop sells looks only, nothing that changes a fight. */

/* ---- what the shop sells. look: hue for the coloured gems, gold trim and silver stay · trail and ko: colours of the sparks ---- */
const SHOP={
  look:{name:'looks',list:[
    {id:'ember',name:'ember',cost:120,hue:14,c:['#ffe3d1','#ffb08a','#f4703c','#b93f16','#6b1f08']},
    {id:'clover',name:'clover',cost:120,hue:140,c:['#dcffe6','#97efb2','#3fc873','#1a8745','#0b4a25']},
    {id:'tide',name:'tide',cost:120,hue:200,c:['#dcf5ff','#94dcff','#36aeea','#1572ab','#0a3f63']},
    {id:'lagoon',name:'lagoon',cost:120,hue:174,c:['#d6fff8','#8cf0dd','#2cc9ae','#12826f','#07463c']},
    {id:'royal',name:'royal',cost:120,hue:272,c:['#f0e2ff','#cfa8ff','#9a5cf0','#6228b5','#371069']},
    {id:'onyx',name:'onyx',cost:300,hue:-1,c:['#8b8598','#5b5568','#393445','#221e2b','#110e17']},
    {id:'crown',name:'crown',cost:600,hue:44,all:true,c:['#fff6d6','#ffe08a','#f5c14e','#c98a1e','#7a4d06']}]},
  trail:{name:'trails',list:[
    {id:'cinder',name:'cinder',cost:150,c:['#ffe3c4','#ffb45e','#ff7a2e','#c2440e','#6b2206']},
    {id:'petal',name:'petal',cost:150,c:['#ffeaf3','#ffbcd7','#ff7fb0','#d13f78','#7c1a42']},
    {id:'comet',name:'comet',cost:300,c:['#fff6d6','#ffe08a','#f5c14e','#c98a1e','#7a4d06']}]},
  ko:{name:'knockouts',list:[
    {id:'bloom',name:'bloom',cost:200,c:['#ffeaf3','#ffbcd7','#ff7fb0','#d13f78','#7c1a42']},
    {id:'frostbite',name:'frostbite',cost:200,c:['#ffffff','#dff4ff','#8fd6ff','#3a9ad4','#17557d']},
    {id:'coronation',name:'coronation',cost:400,c:['#fff6d6','#ffe08a','#f5c14e','#c98a1e','#7a4d06']}]}};
const shopItem=(kind,id)=>[...SHOP[kind].list,...SHOP[kind].mas||[]].find(i=>i.id===id),shopKey=(kind,id)=>kind==='look'?`look:${G.cls}:${id}`:`${kind}:${id}`;
const shopWorn=(kind,c=G.cls)=>kind==='look'?SV.s.eq.look[c]||'':SV.s.eq[kind]||'';

/* ---- a look: the coloured gems of a hero turn to one hue and keep their light and shade ---- */
const LOOK_BASE=new WeakMap(),LOOK_H={};
function lookTint(col,it){
  const h=col.getHSL(LOOK_H),hue=h.h*360,grey=h.s<.16||h.l>.93||h.l<.07,trim=hue>32&&hue<56;
  if(it.duo)return col.setHSL(it.duo[h.l>.46?0:1]/360,.82,clamp(h.l,.12,.86));
  if(it.all)return col.setHSL(it.hue/360,grey?.5:.82,clamp(h.l*.92,.06,.9));
  if(trim&&!grey)return col;
  if(it.hue<0)return col.setHSL(.72,.14,grey?h.l*.34:h.l*.42);
  return grey?col:col.setHSL(it.hue/360,h.s,h.l)}
function lookOn(h,c,id){
  h.setPalette(skinOf(c));const it=id&&shopItem('look',id),pal=new Set(h.mats.map(m=>m[0])),done=new Set();
  h.g.traverse(o=>{for(const m of[].concat(o.material||[])){
    if(done.has(m)||!m.uniforms||!m.uniforms.uB||!m.uniforms.uE)continue;done.add(m);const u=m.uniforms;
    if(pal.has(m)||!LOOK_BASE.has(m))LOOK_BASE.set(m,[u.uB.value.clone(),u.uE.value.clone()]);
    const b=LOOK_BASE.get(m);u.uB.value.copy(b[0]);u.uE.value.copy(b[1]);if(it){lookTint(u.uB.value,it);lookTint(u.uE.value,it)}}})}

/* ---- sparks behind your feet, and what a knockout leaves behind ---- */
for(const it of SHOP.trail.list)TRAIL_M['shop_'+it.id]=new THREE.MeshBasicMaterial({color:it.c[2],transparent:true,opacity:.9,depthWrite:false});
function trailFx(id,x,z,n=1){for(let i=0;i<n;i++)trail(x+rnd(-.3,.3),rnd(.08,.7),z+rnd(-.3,.3),'shop_'+id,rnd(.45,.85),rnd(1.1,2.3))}
function koFx(id,x,z){
  const it=shopItem('ko',id);if(!it)return;const c=it.c,hex=s=>new THREE.Color(s).getHex(),n=id==='coronation'?18:14;
  ringFx(x,z,hex(c[2]),.3,id==='coronation'?5:3.6,.7,.95);ringFx(x,z,hex(c[0]),.2,2,.45,.9);
  for(let i=0;i<n;i++){const a=i/n*Math.PI*2,up=id==='frostbite'?rnd(6,9):rnd(4,6),s=id==='bloom'?rnd(3,5):id==='frostbite'?rnd(.8,2):2.6;
    iceShard(x+Math.cos(a)*.5,rnd(.5,1.2),z+Math.sin(a)*.5,[c[1],c[3]],rnd(.8,1.6),Math.cos(a)*s,up,Math.sin(a)*s,rnd(.8,1.3))}}
{
  const ko=brKo;brKo=function(e){ko.apply(this,arguments);koFx(shopWorn('ko'),e.x,e.z)};
  const eq=brEquip;brEquip=function(cls){eq.apply(this,arguments);lookOn(hero,cls,shopWorn('look',cls))};
  let owe=0;const tick=royaleTick;royaleTick=function(dt){tick.apply(this,arguments);const id=shopWorn('trail');
    if(!id||!BR.on||G.title||BR.over||!P.alive||BR.hold>0||brBushAt(P.x,P.z)>=0||Math.hypot(P.vx,P.vz)<2){owe=0;return}
    owe+=dt*22;while(owe>1){owe--;trailFx(id,P.x,P.z)}};
  const open=openPick;openPick=function(){open.apply(this,arguments);for(const[c,h]of PICK_HEROES)lookOn(h,c,shopWorn('look',c))};
}

/* ================= the stage: you in the middle, your team behind you ================= */
const LB={view:'home',side:0,mid:0,far:0,yaw:0,spin:0,act:0,koT:0,q:null,tab:'look',sel:'',mates:[],v:new THREE.Vector3()};
const heroOf=c=>PICK_HEROES.find(q=>q[0]===c)[1],lbSize=()=>BR_STD[BR.queue]?.size||1;
/* the bots who come along: as many as the mode needs, never your own hero */
function lbTeam(){const n=lbSize()-1;if(BR.mates.length!==n||BR.mates.includes(G.cls))BR.mates=n?sqFill([G.cls],n+1).slice(1):[];lbTags()}
function lbSwap(i){const used=[G.cls,...BR.mates];let k=BR_KEYS.indexOf(BR.mates[i]);do k=(k+1)%BR_KEYS.length;while(used.includes(BR_KEYS[k]));BR.mates[i]=BR_KEYS[k];audio();sfx('spark');lbTags()}
function lobbyOn(){
  battleWarden.show(false);setGear(null);setWeapon('sword');setKnight(true);setScout(false);hero.g.visible=false;PK.onc=null;
  G.kaelIntro=0;LB.yaw=0;LB.act=0;lbLook();lbTeam();lbView('home');lbDraw()}
function lbLook(){for(const[c,h]of PICK_HEROES)lookOn(h,c,shopWorn('look',c))}
/* they show you a move when you tap them */
function lbAct(s=1.5){G.solPreview=G.veyaPreview=G.rookPreview=G.kitPreview=0;PK.onc=null;LB.act=s}
function lobbyTick(raw,t){
  tickFx(raw);LB.act=Math.max(0,LB.act-raw);
  const sx=Math.cos(YAW),sz=-Math.sin(YAW),fx=Math.sin(YAW),fz=Math.cos(YAW),team=LB.view==='home'?BR.mates:[];
  for(const[c,h]of PICK_HEROES){const me=c===G.cls,i=team.indexOf(c),was=h.g.visible;h.g.visible=me||i>=0;if(!h.g.visible)continue;
    const a=me?0:i?1:-1,s=a*2.05,f=me?0:-1.7,on=me&&LB.act>0;h.g.scale.setScalar(1);h.g.position.set(P.x+sx*s+fx*f,0,P.z+sz*s+fz*f);
    const y=YAW+(c==='bow'&&on?-Math.PI/2:0)+.15+(me?LB.yaw+LB.spin:0)+Math.sin(t*1.1+a)*.05;h.g.rotation.y=!was||me&&Math.abs(LB.spin)>.02?y:angLerp(h.g.rotation.y,y,1-Math.exp(-10*raw));h.update(raw);menuPose(c,h,on,raw,t)}
  bow.visible=false;LB.spin*=Math.exp(-3.2*raw);
  /* the shop shows what you are looking at, worn or not */
  const tr=LB.view==='shop'&&LB.tab==='trail'?LB.sel:shopWorn('trail');
  if(tr&&Math.random()<raw*26){const a=t*2.6;trailFx(tr,P.x+Math.cos(a)*1.15,P.z+Math.sin(a)*1.15)}
  if(LB.view==='shop'&&LB.tab==='ko'&&LB.sel&&(LB.koT-=raw)<=0){LB.koT=2;koFx(LB.sel,P.x+fx*1.1,P.z+fz*1.1);sfx('shatter')}
  {const k=1-Math.exp(-5*raw),tri=team.length>1?1:0;LB.mid+=(tri-LB.mid)*k;LB.far+=(tri-LB.far)*k}
  LB.side+=((LB.view==='home'?0:1)-LB.side)*(1-Math.exp(-7*raw));if(LB.q)quTick(raw)}
/* straight on, a little below eye level. In the shop the camera steps aside so you stand on the left */
function lobbyCam(){
  const wide=VW()/VH(),d=9.2+1.5*LB.far,fov=wide<1.35?Math.min(58,2*Math.atan(Math.tan(17.5*Math.PI/180)*1.35/wide)*180/Math.PI):35,half=d*Math.tan(fov*Math.PI/360)*wide,off=(LB.side*.56+LB.mid*.17*clamp((wide-1.2)/.6))*half; /* a trio stands left of the middle, clear of the play button */
  const x=P.x+Math.cos(YAW)*off,z=P.z-Math.sin(YAW)*off;camera.position.set(x+Math.sin(YAW)*d,2.3,z+Math.cos(YAW)*d);camera.lookAt(x,wide<1?VH()<820?-.5:.3:1.3,z);
  if(Math.abs(camera.fov-fov)>.01){camera.fov=fov;camera.updateProjectionMatrix()}camera.updateMatrixWorld();
  for(const[i,el]of LB.mates.entries()){const h=heroOf(BR.mates[i]);LB.v.set(h.g.position.x,0,h.g.position.z).project(camera);el.style.left=(LB.v.x*.5+.5)*100+'%';el.style.top=(.5-LB.v.y*.5)*100+'%'}}

const lbCamOff=()=>{camera.fov=30;camera.updateProjectionMatrix()};

/* ================= on the edges ================= */
const lbIco=d=>`<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
const LB_I={shop:lbIco('<path d="M4 9h16l-1.2 10.2a1 1 0 0 1-1 .8H6.2a1 1 0 0 1-1-.8zM8 9V8a4 4 0 0 1 8 0v1"/>'),set:lbIco('<path d="M4 7h9M19 7h1M4 17h1M11 17h9"/><circle cx="16" cy="7" r="2.6"/><circle cx="8" cy="17" r="2.6"/>'),swap:lbIco('<path d="M5 9h13l-3.5-3.5M19 15H6l3.5 3.5"/>')};
const lbGems=(c,kind)=>`<span class="sg ${kind}" style="--c1:${c[0]};--c2:${c[1]};--c3:${c[2]};--c4:${c[3]};--c5:${c[4]}">${GEM_SVG.repeat(kind==='look'?1:kind==='trail'?4:6)}</span>`;
$('lobby').innerHTML=`
<div id="lbMates"></div>
<button id="lbMe" type="button"><span id="lbFace"></span><span class="n"><b id="lbName"></b><span id="lbStat"></span></span><span class="k"><span>rank</span><b id="lbRank"></b></span></button>
<button class="lbB" id="lbBack" type="button">back</button>
<div id="lbTop"><button class="lbB" id="lbShop" type="button">${LB_I.shop}<span>shop</span></button><button class="lbB ic" id="lbSet" type="button" aria-label="settings">${LB_I.set}</button></div>
<div id="lbHero"><div class="r"><i id="lbGem"></i><span id="lbRole"></span></div><h2 id="lbWho"></h2><div class="hb"><button class="lbB" id="lbPick" type="button">choose hero</button><button class="lbB" id="lbMasB" type="button"><i><b id="lbMasN"></b></i>mastery</button></div></div>
<div id="lbGo"><p id="lbSay"></p><div class="seg" id="lbMode" role="group" aria-label="match type">${['solo','duos','trios','custom'].map(m=>`<button type="button" data-q="${m}">${m}</button>`).join('')}</div><button id="lbPlay" type="button">play</button></div>
<div id="lbQ" aria-live="polite"><div class="qh"><b id="qT"></b><span id="qC"></span></div><div id="qF"></div><button class="lbB" id="qX" type="button">cancel</button></div>
<div id="lbStore"><div class="seg" id="stTab" role="group" aria-label="shop section">${Object.keys(SHOP).map(k=>`<button type="button" data-k="${k}">${SHOP[k].name}</button>`).join('')}</div><div id="stGrid"></div><div id="stBuy"><p><b id="stN"></b><span id="stD"></span></p><button type="button" id="stGo"></button></div></div>
<div id="lbSheet" role="dialog" aria-modal="true" aria-labelledby="shH"><div class="brC"><h3 id="shH">settings</h3><div id="shB"></div><button type="button" id="shX">done</button></div></div>`;
$('lbTop').prepend($('wal'));

function lbTags(){
  const n=BR.mates.length,box=$('lbMates');LB.mates=[];box.innerHTML='';
  for(let i=0;i<n;i++){const b=document.createElement('button');b.type='button';b.className='lbB';b.innerHTML=`${BR_HERO[BR.mates[i]].name}${LB_I.swap}`;b.setAttribute('aria-label',`swap ${BR_HERO[BR.mates[i]].name} for another hero`);b.onclick=()=>{if(!LB.q)lbSwap(i)};box.append(b);LB.mates.push(b)}}
const lbNum=(n,w)=>`${n} ${n===1?w:w+'s'}`;
function lbDraw(){
  $('lbFace').innerHTML=brHead(G.cls);$('lbName').textContent=duoName||'player';
  const r=ROLE_OF[G.cls];$('lbGem').innerHTML=roleGem(r);$('lbRole').textContent=ROLES[r].name;$('lbWho').textContent=BR_HERO[G.cls].name;
  for(const b of $('lbMode').children){const on=b.dataset.q===BR.queue;b.classList.toggle('on',on);b.setAttribute('aria-pressed',on)}
  const s=BR_STD[BR.queue];$('lbSay').textContent=!s?'your map, your rivals':s.teams?`${s.teams+1} teams of ${s.size}, random map`:`${s.foes+1} heroes, random map`;renderWallet()}
function lbView(v){LB.view=v;$('lobby').dataset.view=v;if(v==='shop'){LB.sel=shopWorn(LB.tab);LB.koT=.4;stDraw()}}
function lbMode(m){if(LB.q||BR.queue===m)return;audio();sfx('spark');BR.queue=m;brStore();lbTeam();lbDraw()}

/* ================= finding a match: the seats fill, a random place, in you go. Bots only for now, so it takes a few seconds ================= */
function quStart(){
  if(LB.q||washBusy)return;audio();sfx('spark');
  const s=BR_STD[BR.queue];BR.lineup=s.teams?(sqUsed={},[...Array(s.teams)].map(()=>sqFill([],s.size))):[brOthers(s.foes)];BR.nextMap=brNextMap();
  const all=[G.cls,...BR.mates,...BR.lineup.flat()];let t=.5;
  LB.q={t:0,n:0,size:s.size,all,at:all.map((k,i)=>i<s.size?0:t+=rnd(.12,2.9/(all.length-s.size)*2-.12)),found:0,warm:false};
  $('qF').style.setProperty('--n',s.size===3?6:all.length/2);$('qF').innerHTML=all.map(()=>'<i></i>').join('');$('qT').textContent='finding a match';$('lobby').dataset.view='queue';$('qX').hidden=false;quTick(0)}
function quStop(){if(!LB.q)return;LB.q=null;BR.lineup=BR.nextMap=null;lbView('home')}
function quTick(raw){
  const q=LB.q;q.t+=raw;while(q.n<q.all.length&&q.t>=q.at[q.n]){const el=$('qF').children[q.n];el.innerHTML=brHead(q.all[q.n]);el.className=q.n<q.size?'in us':'in';if(q.n>=q.size)sfx('pick');q.n++}
  const say=q.found?BR_MAPS[BR.nextMap]?.name||'':`${q.n} of ${q.all.length} · ${fmt(q.t)}`;if($('qC').textContent!==say)$('qC').textContent=say;
  /* build the place while the seats fill, so dropping in does not wait for it */
  if(!q.warm&&q.t>.35){q.warm=true;const id=BR.nextMap,was=BR_MAP.id;if(BR_MAPS[id]&&!BR_MAPS[id].g){brMapUse(id);brMapUse(was);if(BRM.g)BRM.g.visible=true}}
  if(!q.found&&q.n===q.all.length&&q.t>q.at.at(-1)+.4){q.found=q.t;$('qT').textContent='match found';$('qX').hidden=true;sfx('levelUp')}
  if(q.found&&!q.go&&q.t>q.found+1.3&&!washBusy){q.go=true;startRoyale()}}

/* ================= shop ================= */
function stDraw(){
  const k=LB.tab,worn=shopWorn(k),it=shopItem(k,LB.sel),have=!it||SV.s.own[shopKey(k,it.id)],n=SV.s.wallet.shards;
  for(const b of $('stTab').children){const on=b.dataset.k===k;b.classList.toggle('on',on);b.setAttribute('aria-pressed',on)}
  const g=BR_HERO[G.cls].gem,none={id:'',name:k==='look'?'original':'none',c:k==='look'?g:['#f4ead6','#d8c9ab','#a8967a','#7d6b54','#51432f']};
  $('stGrid').innerHTML=[none,...SHOP[k].list,...(SHOP[k].mas||[]).filter(i=>SV.s.own[shopKey(k,i.id)])].map(i=>{const own=!i.id||SV.s.own[shopKey(k,i.id)];return`<button type="button" data-id="${i.id}" class="${i.id===LB.sel?'on':''}" aria-pressed="${i.id===LB.sel}">${lbGems(i.c,k)}<b>${i.name}</b><span>${i.id===worn?'wearing':own?'yours':`<i class="wg">${GEM_SVG}</i>${i.cost}`}</span></button>`}).join('');
  $('stN').textContent=it?it.name:none.name;
  $('stD').textContent=k==='look'?`for ${BR_HERO[G.cls].name}`:k==='trail'?'behind your feet when you run':'when you knock somebody out';
  const b=$('stGo'),on=LB.sel===worn,poor=!have&&n<it.cost;b.disabled=on||poor;b.innerHTML=on?'wearing':have?'wear':poor?`${it.cost-n} more shards`:`unlock <i class="wg">${GEM_SVG}</i>${it.cost}`}
function stPick(id){LB.sel=id;LB.koT=0;audio();sfx('spark');if(LB.tab==='look'){lookOn(heroOf(G.cls),G.cls,id);LB.spin=-Math.PI*2}stDraw()}
function stTab(k){if(LB.tab==='look')lbLook();LB.tab=k;LB.sel=shopWorn(k);audio();sfx('spark');stDraw()}
function stGo(){
  const k=LB.tab,it=shopItem(k,LB.sel);audio();
  if(it&&!SV.s.own[shopKey(k,it.id)]){if(!spend(SV.s,it.cost,shopKey(k,it.id),Date.now()))return;SV.s.own[shopKey(k,it.id)]=1;sfx('levelUp');koFx('coronation',P.x,P.z);LB.spin=-Math.PI*2}else sfx('spark');
  if(k==='look')SV.s.eq.look[G.cls]=LB.sel;else SV.s.eq[k]=LB.sel;persist();renderWallet();if(k==='look')lbLook();stDraw()}

/* ================= settings ================= */
const LB_SET=[
  {name:'sound',opts:[['on',true],['off',false]],get:()=>!muted,set:v=>setMute(!v)},
  {name:'frame rate',opts:[['auto','auto'],['60','60']],get:()=>FPS_MODE==='60'?'60':'auto',set:v=>{FPS_MODE=v;FPS_CAP=v==='60'?60:0;fpsSlow=0;try{localStorage.setItem('gemArenaFpsMode',v)}catch(e){}}},
  {name:'action camera',opts:[['on',true],['off',false]],get:()=>CINE,set:v=>setCine(v)},
  {name:'who is playing',opts:DUO_NAMES.map(n=>[n,n]),get:()=>duoName,set:v=>{duoName=v;try{localStorage.setItem('gemArenaMe',v)}catch(e){}lbDraw()}},
  {name:'test mode',opts:[['off',false],['unlock all',true]],get:()=>TESTM,set:v=>{if(v!==TESTM)testMode(v)}}];
function shDraw(){$('shB').innerHTML=LB_SET.map((s,i)=>`<div class="shR"><span>${s.name}</span><div class="brP" role="group" aria-label="${s.name}">${s.opts.map(([n,v],j)=>`<button type="button" data-i="${i}" data-j="${j}" class="${s.get()===v?'on':''}" aria-pressed="${s.get()===v}">${n}</button>`).join('')}</div></div>`).join('')}
function shOpen(on){$('lbSheet').classList.toggle('on',on);if(on){shDraw();$('shX').focus({preventScroll:true})}else $('lbSet').focus({preventScroll:true})}

/* ================= wiring ================= */
{
  const go=SCR.go;SCR.go=function(id){if(UI.scr==='lobby'&&id!=='lobby'){if(LB.q)quStop();$('lbSheet').classList.remove('on');lbCamOff()}const r=go.apply(this,arguments);if(id==='lobby')lobbyOn();return r};
  const leave=leaveMenus;leaveMenus=function(){LB.q=null;lbCamOff();$('lbSheet').classList.remove('on');for(const[,h]of PICK_HEROES){h.g.rotation.y=0}return leave.apply(this,arguments)};
  const rise=riseIn;riseIn=function(el){if(el!==$('lobby'))return rise(el);['lbMe','lbTop','lbHero','lbGo'].forEach((id,i)=>$(id).animate([{opacity:0,translate:`0 ${i<2?-16:16}px`},{opacity:1,translate:'0 0'}],{duration:450,delay:i*60,easing:'cubic-bezier(.2,.8,.2,1)',fill:'backwards'}))};
  const key=SCR.key;SCR.key=function(e){
    if(UI.scr!=='lobby'||G.look)return key.apply(this,arguments);
    const back=e.code==='Escape'||e.code==='Backspace',go=e.code==='Enter'||e.code==='Space';
    if($('lbSheet').classList.contains('on')){if(back)shOpen(false);return}
    if(back){if(LB.q)$('qX').click();else if(LB.view!=='home')$('lbBack').click();return}
    if(go&&!e.target.closest?.('button')){e.preventDefault();if(LB.view==='home'&&!LB.q)$('lbPlay').click()}
    const d=e.code==='ArrowLeft'?-1:e.code==='ArrowRight'?1:0;if(d&&LB.view==='home'&&!LB.q){const L=['solo','duos','trios','custom'];lbMode(L[(L.indexOf(BR.queue)+d+4)%4])}};
  $('lbPlay').onclick=()=>{if(LB.q)return;if(BR.queue!=='custom'){quStart();return}audio();screenWash(()=>{SCR.go('modes');setPickStep('map');royaleRenderSetup()})};
  $('lbPick').onclick=()=>{audio();screenWash(()=>SCR.go('modes'))};
  $('qX').onclick=()=>{if(LB.q?.found)return;audio();sfx('spark');quStop()};
  $('lbMode').addEventListener('click',e=>{const b=e.target.closest('button');if(b)lbMode(b.dataset.q)});
  $('lbShop').onclick=()=>{if(LB.q)return;audio();sfx('spark');lbView('shop')};
  $('lbBack').onclick=()=>{audio();sfx('spark');lbLook();lbView('home')};
  $('stTab').addEventListener('click',e=>{const b=e.target.closest('button');if(b)stTab(b.dataset.k)});
  $('stGrid').addEventListener('click',e=>{const b=e.target.closest('button');if(b)stPick(b.dataset.id)});
  $('stGo').onclick=stGo;$('lbSet').onclick=()=>{if(LB.q)return;audio();shOpen(true)};$('shX').onclick=()=>{audio();shOpen(false)};
  $('lbSheet').addEventListener('click',e=>{if(e.target===$('lbSheet')){shOpen(false);return}const b=e.target.closest('[data-i]');if(!b)return;const s=LB_SET[+b.dataset.i];s.set(s.opts[+b.dataset.j][1]);audio();sfx('spark');shDraw()});
  /* drag turns the hero, a tap makes them show a move */
  let lx=null,far=0;const el=$('lobby');
  el.addEventListener('pointerdown',e=>{if(e.target!==el)return;lx=toStage(e).x;far=0;el.setPointerCapture(e.pointerId)});
  el.addEventListener('pointermove',e=>{if(lx===null)return;const x=toStage(e).x;far+=Math.abs(x-lx);LB.yaw+=(x-lx)*.012;lx=x});
  el.addEventListener('pointerup',()=>{if(lx!==null&&far<8&&!LB.q){audio();lbAct()}lx=null});el.addEventListener('pointercancel',()=>lx=null);
  if(UI.scr==='lobby')lobbyOn(); /* an update reload comes back here before this file has loaded */
}
