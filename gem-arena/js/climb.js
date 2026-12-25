'use strict';
/* ================= the climb: what a match leaves you with =================
   Rank: everybody starts last at the academy, 999. Standard matches (solo, duos, trios) move you toward 1. Losing only costs places from 100 up.
   Mastery: playing a hero opens their second skill (js/variants.js), titles and looks. Custom and two player matches count here, auto does not.
   Nothing in here makes anybody stronger: rewards are looks, titles, shards and a different way to play.
   Saved in SV.s: rank {n, best, got}, mas {hero: {p, l}}, title, eq.var. */
const RANK_GIFT=[[900,40],[750,60],[600,80],[450,100],[300,120],[200,150],[100,200],[50,250],[25,300],[10,400],[1,1000]];
const RANK_TITLE={600:'no longer last',300:'rising star',100:'top hundred',50:'elite',10:'top ten',1:'first rank'};
const MAS_AT=[0,0,80,180,320,500,720,980,1300,1700,2200],MAS_MAX=10;
const MAS_TITLE={sword:['last in class','the underdog','ember knight'],bow:['sharp eye','the hunter','never misses'],support:['flag bearer','the steady hand','dusk warden'],veya:['green thumb','the alchemist','queen of thorns'],rook:['tinkerer','live wire','short circuit'],bram:['shield wall','the mountain','unmoved'],sable:['night shift','the eclipse','unseen'],koa:['deep end','the riptide','apex'],iris:['steady aim','the prism','one shot'],kiln:['warm welcome','the foundry','walking furnace'],vex:['fledgling','the falcon','red sky'],lumi:['night light','the lantern','moonrise']};
SHOP.look.mas=[
  {id:'dawn',name:'dawn',hue:338,c:['#ffe4ee','#ffb0cc','#f4679c','#b92c64','#6b0f36']},
  {id:'moonlit',name:'moonlit',hue:222,all:true,c:['#eaf1ff','#b4c8ff','#6f8df0','#3550b5','#182969']},
  {id:'prime',name:'prime',duo:[46,282],c:['#fff2c2','#ffd45e','#c77df0','#7a35bd','#37105f']}];
/* what each level gives */
const masGift=(cls,l)=>l===2?{k:'var',name:VARS[cls].name}:l===3||l===6||l===9?{k:'title',name:MAS_TITLE[cls][l/3-1]}:l===4||l===7||l===10?{k:'look',id:['dawn','moonlit','prime'][(l-4)/3]}:{k:'shards',n:l===5?100:200};
const masOf=cls=>SV.s.mas[cls]||(SV.s.mas[cls]={p:0,l:1});
function masLv(cls){const p=SV.s.mas&&SV.s.mas[cls]?SV.s.mas[cls].p:0;let l=1;while(l<MAS_MAX&&p>=MAS_AT[l+1])l++;return l}
/* hand over everything between the last level paid and this one. -> the levels that just opened */
function masClaim(cls){
  const m=masOf(cls),now=masLv(cls),out=[];while(m.l<now){m.l++;const g=masGift(cls,m.l);out.push(g);if(g.k==='shards')grant(SV.s,g.n,'mastery:'+cls+':'+m.l,0,Date.now());if(g.k==='look')SV.s.own[`look:${cls}:${g.id}`]=1}return out}
/* matches played before mastery existed count too, once */
function climbInit(){
  if(SV.s.flags.mas)return;SV.s.flags.mas=1;
  for(const[c,h]of Object.entries(brSave.hero||{}))if(MAS_TITLE[c]){masOf(c).p+=15*h.g+30*h.w+5*h.k;masClaim(c)}persist()}

/* test mode: every look, trail, knockout, title, mastery level, second skill and story stage, plus shards to spare */
function testUnlock(){
  if(!TESTM)return;const s=SV.s,heroes=Object.keys(MAS_TITLE);
  for(const c of heroes){const m=masOf(c);m.p=Math.max(m.p,MAS_AT[MAS_MAX]);m.l=MAS_MAX;for(const i of[...SHOP.look.list,...SHOP.look.mas])s.own[`look:${c}:${i.id}`]=1}
  for(const k of['trail','ko'])for(const i of SHOP[k].list)s.own[`${k}:${i.id}`]=1;
  for(const[at]of RANK_GIFT)s.rank.got[at]=1;s.rank.best=1;s.wallet.shards=99999;persist();renderWallet()}

/* ---- rank ---- */
/* where a result takes you. knockouts weigh as much as the place: hiding to second is worth less than fighting to fourth. pure, so tests can call it */
function rankStep(n,{won,place,total,ko}){
  const q=total>1?(place-1)/(total-1):0;
  if(!won&&q>.5&&n<=100)return Math.min(100,n+Math.max(1,Math.round(n*(.06-Math.min(.05,.015*ko)))));
  const up=(won?.08:q<=.34?.04:q<=.5?.02:.01)+.02*Math.min(ko,6);return Math.max(1,n-Math.max(1,Math.round(n*up)))}
/* rivals wake up as you climb: standard matches only. 1 = how they have always been */
const brSharp=()=>BR.on&&!MP.on&&brQuick()?.75+.4*Math.sqrt(SV.s.rank.n/999):1;

/* the match is over: write it down once. -> what the results screen says, or null */
function climbEnd(won){
  if(BR.auto||BR.usedAuto)return null;const cls=G.cls,m=masOf(cls),was=m.p,l0=masLv(cls),rivals=SQ.on?(BR.total-1)*SQ.size:BR.total-1;
  const pts=Math.round((10+(won?20:0)+12*BR.kills+10*(BR.total>1?(BR.total-BR.place)/(BR.total-1):0))*Math.min(1,rivals/7));m.p+=pts;const got=masClaim(cls),r=SV.s.rank;let rank=null;
  if(!MP.on&&brQuick()){const from=r.n;r.n=rankStep(from,{won,place:BR.place,total:BR.total,ko:BR.kills});r.best=Math.min(r.best,r.n);rank={from,to:r.n};
    for(const[at,n]of RANK_GIFT)if(r.n<=at&&!r.got[at]){r.got[at]=1;grant(SV.s,n,'rank:'+at,0,Date.now());got.push({k:'rank',at,n,title:RANK_TITLE[at]})}}
  persist();return{cls,rank,pts,was,now:m.p,l0,l1:masLv(cls),got}}
const masPart=(p,l)=>l>=MAS_MAX?1:clamp((p-MAS_AT[l])/(MAS_AT[l+1]-MAS_AT[l]));
const giftSay=(g,cls)=>g.k==='var'?`new skill: ${g.name}`:g.k==='title'?`new title: ${g.name}`:g.k==='look'?`new look: ${g.id}`:g.k==='rank'?`rank ${g.at}: ${g.n} shards${g.title?`, title “${g.title}”`:''}`:`${g.n} shards`;
function climbShow(c){
  if(!c)return;const el=document.createElement('div');el.className='clR';
  el.innerHTML=`${c.rank?`<div class="clC"><span>rank</span><b class="clN">${c.rank.from}</b><em>${c.rank.to<c.rank.from?`up ${c.rank.from-c.rank.to}`:c.rank.to>c.rank.from?`down ${c.rank.to-c.rank.from}`:c.rank.to===1?'nobody above you':'held'}</em></div>`:''}<div class="clC"><span>${BR_HERO[c.cls].name} mastery</span><b class="clL">${c.l0}</b><div class="clB"><i></i></div><em>+${c.pts}</em></div>${c.got.length?`<p class="clG">${c.got.map(g=>giftSay(g,c.cls)).join(' · ')}</p>`:''}`;
  $('overT').append(el);const n=el.querySelector('.clN'),i=el.querySelector('.clB i'),L=el.querySelector('.clL'),t0=performance.now()+350,a=c.l0+masPart(c.was,c.l0),b=c.l1+masPart(c.now,c.l1);
  (function tick(){if(!el.isConnected)return;const k=easeOut(clamp((performance.now()-t0)/1100));if(n)n.textContent=Math.round(c.rank.from+(c.rank.to-c.rank.from)*k);const v=a+(b-a)*k,l=Math.min(MAS_MAX,Math.floor(v+1e-6));L.textContent=l;i.style.width=(l>=MAS_MAX?100:(v-l)*100)+'%';if(k<1)requestAnimationFrame(tick);else if(c.got.length)sfx('levelUp')})()}

/* ================= the two screens in the lobby ================= */
const CL={tab:'climb'},titlesMine=()=>[...Object.entries(RANK_TITLE).filter(([at])=>SV.s.rank.got[at]).map(([,t])=>t).reverse(),...Object.keys(MAS_TITLE).flatMap(c=>MAS_TITLE[c].filter((_,i)=>masLv(c)>=3*(i+1)))];
const CL_I={title:lbIco('<path d="M4 6h16v9H4zM8 15v4l4-2 4 2v-4M8 10.5h8"/>'),lock:lbIco('<path d="M6.5 11h11v8.5h-11zM8.5 11V8a3.5 3.5 0 0 1 7 0v3"/>'),done:lbIco('<path d="M5 12.5l4.5 4.5L19 7.5"/>')};
$('lobby').insertAdjacentHTML('beforeend',`
<div id="lbClimb" class="lbPan"><div class="seg" id="clTab" role="group" aria-label="climb section"><button type="button" data-k="climb">climb</button><button type="button" data-k="titles">titles</button></div>
<div id="clHome"><div class="clTop"><p><span>rank</span><b id="clNow"></b></p><div class="clNx"><p id="clTo"></p><div class="clB"><i id="clBar"></i></div><p id="clRec"></p></div></div><div id="clTrack"></div><p class="clRule">solo, duos and trios move you up. inside the top 100, going out early costs you places</p></div><div id="clTitles"></div></div>
<div id="lbMas" class="lbPan"><div class="clTop"><p><span id="maWho"></span><b id="maLv"></b></p><div class="clNx"><p id="maNext"></p><div class="clB"><i id="maBar"></i></div></div></div><div id="maScroll"><div id="maVar"></div><div id="maSlot" role="group" aria-label="assign unlocked skill"></div><div id="maLoad" aria-label="active skill slots"></div><div id="maTrack"></div></div></div>`);
function clDraw(){
  const r=SV.s.rank,next=RANK_GIFT.find(([at])=>!r.got[at]),i=next?RANK_GIFT.indexOf(next):0,prev=next&&i?RANK_GIFT[i-1][0]:999;
  for(const b of $('clTab').children){const on=b.dataset.k===CL.tab;b.classList.toggle('on',on);b.setAttribute('aria-pressed',on)}$('clHome').hidden=CL.tab!=='climb';$('clTitles').hidden=CL.tab!=='titles';
  $('clNow').textContent=r.n;$('clTo').textContent=next?`${r.n-next[0]} to rank ${next[0]}`:'nobody above you';$('clBar').style.width=(next?clamp((prev-r.n)/(prev-next[0])):1)*100+'%';
  $('clRec').textContent=brSave.games?`${lbNum(brSave.wins,'win')} · ${lbNum(brSave.kills,'knockout')} · best rank ${r.best}`:'no matches yet';
  $('clTrack').innerHTML=[...RANK_GIFT.map(([at,n])=>{const got=r.got[at],on=next&&next[0]===at;return`<div class="${got?'got':on?'nx':''}"><b>${at}</b><span>${got?CL_I.done:`<i class="wg">${GEM_SVG}</i>`}${n}</span></div>`})].join('');
  if(CL.tab==='titles'){const ct=$('clTitles'),y=ct.scrollTop,mine=titlesMine(),soon=[...Object.entries(RANK_TITLE).reverse().filter(([at])=>!r.got[at]).slice(0,1).map(([at,t])=>[t,'rank '+at]),...MAS_TITLE[G.cls].map((t,i)=>[t,`${BR_HERO[G.cls].name} mastery ${3*(i+1)}`]).filter(([t])=>!mine.includes(t))];
    ct.innerHTML=[`<button type="button" data-t="" class="${SV.s.title?'':'on'}" aria-pressed="${!SV.s.title}"><b>no title</b></button>`,...mine.map(t=>`<button type="button" data-t="${t}" class="${t===SV.s.title?'on':''}" aria-pressed="${t===SV.s.title}"><b>${t}</b></button>`),...soon.map(([t,w])=>`<div><b>${t}</b><span>${w}</span></div>`)].join('');ct.scrollTop=y}}
function maDraw(){
  const sc=$('maScroll'),y=sc?sc.scrollTop:0,c=G.cls,m=masOf(c),l=masLv(c),v=VARS[c],open=l>=2,slot=varSavedSlot(c),worn=shopWorn('look',c),base=BASE_SLOTS[c]||[v.slot];
  $('maWho').textContent=`${BR_HERO[c].name} mastery`;$('maLv').textContent=l;$('maNext').textContent=l>=MAS_MAX?'mastered':`${MAS_AT[l+1]-m.p} points to level ${l+1}`;$('maBar').style.width=masPart(m.p,l)*100+'%';
  $('maVar').innerHTML=`<button type="button" data-v="1" class="${slot>=0?'on':''}" aria-label="watch ${v.name}"><span class="maLv">lv 2</span><svg class="maSk" viewBox="0 0 24 24" aria-hidden="true">${v.i}</svg><span class="maBody"><b>${v.name}</b><span>${v.info}. <em>${v.cost}</em></span>${!open?`<strong>${CL_I.lock}opens at mastery 2</strong>`:''}</span>${skrSvg(SKR_I.play,'see')}</button>`;
  const curVal=slot===0?'s1':slot===1?'s2':'';
  $('maSlot').innerHTML=`<div class="seg"><button type="button" data-slot="" class="${curVal===''?'on':''}" aria-pressed="${curVal===''}">off</button><button type="button" data-slot="s1" class="${curVal==='s1'?'on':''}" aria-pressed="${curVal==='s1'}" ${open?'':'disabled'}>${PHONE.matches?'skill 1':'skill 1 · E'}</button><button type="button" data-slot="s2" class="${curVal==='s2'?'on':''}" aria-pressed="${curVal==='s2'}" ${open?'':'disabled'}>${PHONE.matches?'skill 2':'skill 2 · R'}</button></div>`;
  const eq=[slot===0?varKeyOf(c):base[0],slot===1?varKeyOf(c):base[1]];
  $('maLoad').innerHTML=eq.map((k,i)=>{const isV=isVarKey(k),say=isV?`${v.info}. ${v.cost}`:varBase(k)===v.slot?SK_SAY[c]:(typeof SKR_SAY!=='undefined'&&SKR_SAY[c]?SKR_SAY[c].other[1]:'');return`<button type="button" data-sk="${varBase(k)}" data-vv="${isV?1:0}" class="${isV?'on':''}" aria-label="watch ${skName(k)}"><span class="maSkH"><kbd>${KEYS[i]}</kbd><svg viewBox="0 0 24 24" aria-hidden="true">${skIcon(k)}</svg><span><small>skill ${i+1}</small><b>${skName(k)}</b></span>${skrSvg(SKR_I.play,'see')}</span>${say?`<span class="maSkD">${say}</span>`:''}</button>`}).join('');
  $('maTrack').innerHTML=[3,4,5,6,7,8,9,10].map(n=>{const g=masGift(c,n),got=l>=n,look=g.k==='look'&&shopItem('look',g.id),is=got&&(g.k==='look'?worn===g.id:g.k==='title'&&SV.s.title===g.name),can=got&&g.k!=='shards',
    art=look?lbGems(look.c,'look'):g.k==='title'?`<span class="maI">${CL_I.title}</span>`:`<span class="maI"><i class="wg">${GEM_SVG}</i></span>`,say=look?look.name:g.k==='title'?g.name:g.n+' shards',
    kind=g.k==='look'?'hero look':g.k==='title'?'title':'shards',
    st=is?'wearing':got?(can?'wear':`${CL_I.done}yours`):`${CL_I.lock}lv ${n}`;
    return`<${can?'button type="button"':'div'} data-l="${n}" class="${is?'on':got?'got':'lk'}" ${can?`aria-pressed="${is}"`:''}><span class="maLv">lv ${n}</span>${art}<span class="maBody"><b>${say}</b><small>${kind}</small></span><span class="maSt">${st}</span></${can?'button':'div'}>`}).join('');
  if(sc)sc.scrollTop=y}
/* the standard skills in the same few words as the second versions */
const SK_SAY={sword:'spin through them and push them off',bow:'a vine races to your target and roots them',support:'the banner makes you faster and hit harder',veya:'thorns root whoever stands in the bed',rook:'one long dash that marks whoever it hits',bram:'hold the shield, then send the damage back as a shockwave',sable:'blink behind them, cut and daze',koa:'ride the wave and drag foes along',iris:'two quick rounds that follow your target, long range',kiln:'the chain drags them to you',vex:'five feathers in a fan, then call them home',lumi:'hang a lantern that heals friends and shoots at foes'};
function lbPlate(){
  const m=masOf(G.cls),l=masLv(G.cls);$('lbRank').textContent=SV.s.rank.n;$('lbStat').textContent=TESTM?'test mode':SV.s.title||'no title yet';$('lbMe').setAttribute('aria-label',`${duoName||'player'}, rank ${SV.s.rank.n}. open the climb`);
  $('lbMasN').textContent=l;$('lbMasB').style.setProperty('--v',masPart(m.p,l));$('lbMasB').setAttribute('aria-label',`${BR_HERO[G.cls].name} mastery ${l}`)}
{
  climbInit();testUnlock();
  const draw=lbDraw;lbDraw=function(){draw.apply(this,arguments);lbPlate()};
  const view=lbView;lbView=function(v){view.apply(this,arguments);if(v==='climb')clDraw();if(v==='mastery')maDraw();if(v==='home')lbPlate()};
  $('lbMe').onclick=()=>{if(LB.q)return;audio();sfx('spark');lbView('climb')};
  $('lbMasB').onclick=()=>{if(LB.q)return;audio();sfx('spark');lbView('mastery')};
  $('clTab').addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;CL.tab=b.dataset.k;audio();sfx('spark');clDraw()});
  $('clTitles').addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;SV.s.title=b.dataset.t;persist();audio();sfx('spark');clDraw()});
  $('maVar').addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;if(!MP.room){skrOpen('lobby',VARS[G.cls].slot,+b.dataset.v);return}if(+b.dataset.v&&masLv(G.cls)<2)return;(SV.s.eq.var||(SV.s.eq.var={}))[G.cls]=+b.dataset.v?(varDefaultIdx(G.cls)?'s2':'s1'):0;persist();audio();sfx('spark');maDraw();lbAct();if(MP.room)duoTell()});
  $('maSlot').addEventListener('click',e=>{const b=e.target.closest('button');if(!b||b.disabled)return;const v=b.dataset.slot;if(v&&masLv(G.cls)<2)return;(SV.s.eq.var||(SV.s.eq.var={}))[G.cls]=v||0;persist();audio();sfx('spark');maDraw();lbAct();if(MP.room)duoTell()});
  $('maLoad').addEventListener('click',e=>{const b=e.target.closest('button');if(!b||MP.room)return;skrOpen('lobby',b.dataset.sk,+b.dataset.vv)});
  $('maTrack').addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;const g=masGift(G.cls,+b.dataset.l);audio();sfx('spark');
    if(g.k==='look'){SV.s.eq.look[G.cls]=shopWorn('look')===g.id?'':g.id;lbLook();LB.spin=-Math.PI*2}else SV.s.title=SV.s.title===g.name?'':g.name;persist();maDraw()});
  if(UI.scr==='lobby')lbDraw();
}
