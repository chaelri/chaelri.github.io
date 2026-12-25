'use strict';
/* ================= the forge and the wilds in the lobby =================
   Two panels beside your hero. Skills: the five skills of the hero you picked, what each level does and costs, and which three you take along.
   The wilds: energy, ten levels, hunt or sweep. Rules and prices: js/forge.js · the hunt itself: js/wilds.js. */
const FU={id:'s1',at:0,lv:0,swept:null};
const FU_I={bolt:'<path d="M13.500 2.500 5 13.500h6l-1.500 8L18.500 10.500h-6Z" fill="currentColor" stroke="none"/>',up:'<path d="M12 19V6M6 11.500 12 5.500l6 6"/>',paw:'<path d="M12 21c-3.200 0-5.400-1.600-5.400-3.800 0-2.400 2.800-5.200 5.400-5.200s5.400 2.800 5.400 5.200c0 2.200-2.200 3.800-5.400 3.800Z"/><circle cx="5" cy="10.500" r="1.700"/><circle cx="9.200" cy="6" r="1.800"/><circle cx="14.800" cy="6" r="1.800"/><circle cx="19" cy="10.500" r="1.700"/>'};
/* name, words and icon of one of the five, the way it is set right now */
function fuOf(cls,id,plain){
  const k=fgKey(cls,id),L=skrList(cls),f=!plain&&id===fgVarId(cls)&&fgRaw(cls,id)>=5&&fgEq(cls).f,q=L.find(q=>q.k===k&&!!q.v===!!f)||L[0];return{id,k,v:f?1:0,name:q.name,say:q.say,i:q.i}}
const fuSvg=i=>`<svg viewBox="0 0 24 24" aria-hidden="true">${i}</svg>`;
const fuSlot=(e,id)=>e.a===id?'skill 1':e.b===id?'skill 2':e.u===id?'ultimate':'';
function fuDraw(){
  const c=G.cls,e=fgEq(c),id=FU.id,l=fgRaw(c,id),q=fuOf(c,id),p=fgPrice(c,id),can=fgCan(p),col=FG_COL[c],bag=fgS().bag,at=FU.at||Math.min(FG_MAX,l+1),form=id===fgVarId(c)&&l>=5;
  $('fgBag').innerHTML=[col,col+'C','crown'].map(k=>`<span aria-label="${FG_MAT[k].name}">${fgIco(k)}${bag[k]||0}</span>`).join('');
  $('fuTiles').innerHTML=FG_IDS.map(i=>{const q=fuOf(c,i),n=fgRaw(c,i),s=fuSlot(e,i);return`<button type="button" data-id="${i}" class="${i===id?'on':''}${s?' in':''}${n?'':' lk'}" aria-pressed="${i===id}"><span class="fuG ${i[0]}">${GEM_SVG}${fuSvg(q.i)}</span><b>${q.name}</b><span>${n?`level ${n}`:`${CL_I.lock}closed`}</span></button>`}).join('');
  const v=VARS[c],base=form?fuOf(c,id,true):null;
  $('fuHead').innerHTML=`${form?`<div class="seg" role="group" aria-label="version"><button type="button" data-f="0" class="${e.f?'':'on'}" aria-pressed="${!e.f}">${base.name}</button><button type="button" data-f="1" class="${e.f?'on':''}" aria-pressed="${!!e.f}">${v.name}</button></div>`:`<h3>${q.name}</h3>`}<button type="button" class="lbB" id="fuSee">${skrSvg(SKR_I.play)}watch</button>`;
  $('fuSay').textContent=q.say;
  $('fuPath').innerHTML=Array.from({length:FG_MAX},(_,i)=>{const n=i+1;return`<button type="button" data-n="${n}" class="${n<=l?'got':n===l+1?'nx':''}${n===5||n===10?' big':''}${n===at?' at':''}" aria-label="level ${n}" aria-pressed="${n===at}"><i>${n}</i></button>`}).join('');$('fuPath').style.setProperty('--v',clamp((l-1)/9));
  $('fuNext').innerHTML=l>=FG_MAX&&!FU.at?'<b>level 10</b> as strong as it gets':`<b>level ${at}</b> ${fgSay(c,id,at)}`;
  $('fuCost').innerHTML=p?Object.entries(p).map(([k,n])=>`<span class="${(bag[k]||0)<n?'no':''}">${fgIco(k)}${bag[k]||0} / ${n}</span>`).join(''):'';
  const s=fuSlot(e,id);$('fuUse').innerHTML=!l?'':id[0]==='u'?`<div class="seg"><button type="button" data-u="u" class="${s?'on':''}" aria-pressed="${!!s}">${s?'in use':'use it'}</button></div>`:`<div class="seg" role="group" aria-label="take it as">${['a','b'].map((k,i)=>`<button type="button" data-u="${k}" class="${e[k]===id?'on':''}" aria-pressed="${e[k]===id}">skill ${i+1}</button>`).join('')}</div>`;
  const b=$('fuGo');b.hidden=!p;b.dataset.go=can?'buy':'hunt';b.textContent=can?l?'upgrade':'open':'hunt for more'}
function fuBuy(){
  const c=G.cls,id=FU.id;if(!fgBuy(c,id))return;FU.at=0;audio();sfx('levelUp');koFx('coronation',P.x,P.z);LB.spin=-Math.PI*2;lbAct();fuDraw();
  const t=$('fuTiles').querySelector(`[data-id=${id}] .fuG`);if(t)t.animate([{scale:'1.500',rotate:'-20deg'},{scale:'1',rotate:'0deg'}],{duration:420,easing:'cubic-bezier(.2,.8,.2,1)'})}
/* put a skill in a slot; what was there trades places if the other slot had this one */
function fuUse(k){
  const c=G.cls,e=fgEq(c),id=FU.id;if(k==='u')fgSetEq(c,{u:id});else{const o=k==='a'?'b':'a';fgSetEq(c,{[k]:id,...(e[o]===id?{[o]:e[k]}:{})})}audio();sfx('spark');lbAct();fuDraw()}

/* ---- the wilds ---- */
const fuTime=()=>{const d=new Date(),n=new Date(d.getFullYear(),d.getMonth(),d.getDate()+1),m=Math.ceil((n-d)/6e4);return m>=60?`${Math.floor(m/60)} h ${m%60} min`:`${m} min`};
const KING_NAME={treant:'the treant',mammoth:'the mammoth',colossus:'the colossus',bear:'the great bear',golem:'the golem'};
function fuWild(){
  const n=fgEnergy(),w=fgS().wild,max=Math.min(10,w.top+1),l=FU.lv=clamp(FU.lv||max,1,max),best=w.best[l],full=TESTM?99:FG_EN,d=WD_CFG.dust(l);
  $('fwE').innerHTML=`${skrSvg(FU_I.bolt)}${n}`;$('fwT').textContent=n>=full?'full':`full again in ${fuTime()}`;
  $('fwLv').innerHTML=Array.from({length:10},(_,i)=>{const k=i+1,open=k<=max;return`<button type="button" data-l="${k}" class="${k===l?'on':''}${k<=w.top?' got':''}" ${open?'':'disabled'} aria-pressed="${k===l}" aria-label="level ${k}${open?'':', closed'}">${open?k:CL_I.lock}</button>`}).join('');
  $('fwN').textContent=`level ${l}`;$('fwK').textContent=`${KING_NAME[WD_KING[(l-1)%WD_KING.length]]} rules here${l>1?`. ${Math.round((d-1)*100)}% more dust than level 1`:''}`;
  $('fwH').innerHTML=best?FG_KEYS.filter(k=>best[k]).map(k=>`<span aria-label="${FG_MAT[k].name}">${fgIco(k,24)}${best[k]}</span>`).join(''):'';$('fwS').textContent=FU.swept===l?'swept, all of this is yours':best?'your best hunt, and what a sweep brings':'beat the king once to open the sweep';
  $('fwSw').hidden=!best;$('fwSw').disabled=$('fwGo').disabled=n<1;$('fwGo').textContent=n<1?'no energy left':'hunt'}
function fuSweep(){const r=wdSweep(FU.lv);if(!r)return;audio();sfx('sigGold');FU.swept=FU.lv;fuWild();[...$('fwH').children].forEach((s,i)=>s.animate([{transform:'translateY(-12px) scale(1.300)',opacity:0},{transform:'none',opacity:1}],{duration:360,delay:i*60,easing:'cubic-bezier(.2,.8,.2,1)',fill:'backwards'}))}

/* ---- on the page ---- */
$('lbTop').insertAdjacentHTML('afterbegin','<div id="fgBag"></div><div id="fwTop"><b id="fwE"></b><span id="fwT"></span></div>');
document.querySelector('#lbHero .hb').insertAdjacentHTML('beforeend',`<button class="lbB" id="lbFgB" type="button">skills<i id="lbFgN" hidden>${skrSvg(FU_I.up)}</i></button>`);
$('lbGo').insertAdjacentHTML('afterbegin',`<button class="lbB" id="lbWd" type="button">${skrSvg(FU_I.paw)}<span>the wilds</span><b>${skrSvg(FU_I.bolt)}<span id="lbWdN"></span></b></button>`);
$('lobby').insertAdjacentHTML('beforeend',`
<div id="lbForge" class="lbPan"><div id="fuTiles" role="group" aria-label="skills"></div><div class="fuC"><div id="fuHead"></div><p id="fuSay"></p><div id="fuPath" role="group" aria-label="levels"></div><p id="fuNext"></p><div class="fuB"><div id="fuCost"></div><div id="fuUse"></div><button type="button" id="fuGo"></button></div></div></div>
<div id="lbWilds" class="lbPan"><div id="fwLv" role="group" aria-label="level"></div><div class="fuC"><h3 id="fwN"></h3><p id="fwK"></p><div id="fwH"></div><p id="fwS"></p><div class="fuB"><button type="button" class="lbB" id="fwSw">sweep</button><button type="button" id="fwGo"></button></div></div></div>`);
{
  fgInit();fgTest();
  setInterval(()=>{if(G.title&&LB.view==='wilds')fuWild();if(G.title&&$('lbWdN'))$('lbWdN').textContent=fgEnergy()},3e4); /* midnight may pass while the panel is open */
  const plate=lbPlate;lbPlate=function(){plate.apply(this,arguments);const c=G.cls;$('lbFgN').hidden=!FG_IDS.some(id=>fgCan(fgPrice(c,id)));$('lbFgB').setAttribute('aria-label',`${BR_HERO[c].name} skills${$('lbFgN').hidden?'':', an upgrade is ready'}`);$('lbWdN').textContent=fgEnergy()};
  const view=lbView;lbView=function(v){view.apply(this,arguments);if(v==='forge'){FU.at=0;fuDraw()}if(v==='wilds'){FU.swept=null;fuWild()}};
  $('lbFgB').onclick=()=>{if(LB.q)return;audio();sfx('spark');FU.id='s1';lbView('forge')};
  $('lbWd').onclick=()=>{if(LB.q)return;audio();sfx('spark');FU.lv=0;lbView('wilds')};
  $('fuTiles').addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;FU.id=b.dataset.id;FU.at=0;audio();sfx('spark');fuDraw()});
  $('fuPath').addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;FU.at=+b.dataset.n;audio();sfx('spark');fuDraw()});
  $('fuHead').addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;if(b.id==='fuSee'){const q=fuOf(G.cls,FU.id);skrOpen('lobby',q.k,q.v);return}fgSetEq(G.cls,{f:+b.dataset.f});audio();sfx('spark');lbAct();fuDraw()});
  $('fuUse').addEventListener('click',e=>{const b=e.target.closest('button');if(b)fuUse(b.dataset.u)});
  $('fuGo').onclick=()=>{if($('fuGo').dataset.go==='buy')fuBuy();else{audio();sfx('spark');FU.lv=0;lbView('wilds')}};
  $('fwLv').addEventListener('click',e=>{const b=e.target.closest('button');if(!b||b.disabled)return;FU.lv=+b.dataset.l;FU.swept=null;audio();sfx('spark');fuWild()});
  $('fwGo').onclick=()=>startWilds(FU.lv);$('fwSw').onclick=fuSweep;
  if(UI.scr==='lobby')lbDraw()}
