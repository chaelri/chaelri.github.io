'use strict';
/* ================= royale: you grow by surviving, faster by fighting =================
   Same rule for you and the rivals, so nobody needs to find a gem to be worth fighting.
     time      a bar fills by itself. Full = the power-up you are furthest behind in goes up one tier, picked up or not. This stops at tier II
     hits      damage to heroes fills the same bar faster (ultimates do not count, the same as for the ultimate charge)
     knockout  your best power-up goes up a tier at once, and this can reach tier III. Everything at III already: a full shield instead.
               a teammate close by gets part of a bar
   What the match pays afterwards leans on knockouts too: BR_PAY here, rankStep and climbEnd in js/climb.js.
   Two players: each phone does this for the fighters it owns, tiers travel with the usual gear message. */
const RISE={every:30,cap:2,hit:300,mate:.5,near:16,order:['power','armor','boots','visor'],key:''};
const BR_PAY={ko:8,win:3,place:1};
const brRiseOn=()=>BR.on&&BR.live&&!BR.over&&!(BR.hold>0)&&!PRAC.on&&!SKR.on&&!WD.on;
/* what comes next: by time the lowest one, by knockout the highest one that can still grow */
const brRiseNext=(g,cap,best)=>{const l=RISE.order.filter(k=>g[k]<cap);return l.length?l.reduce((a,k)=>(best?g[k]>g[a]:g[k]<g[a])?k:a):null};
function brRiseUp(u,k,say){const t=u.gear[k]+1;brGive(u,{kind:k,tier:t});if(u.isMe&&say)brPick(k,t,say+brFx(k,t));return t}
function brRiseAdd(u,n){
  if(!u||!u.gear||u.net||!(u.hp>0)||!brRiseOn())return;if(!brRiseNext(u.gear,RISE.cap)){u.rise=0;return}u.rise=(u.rise||0)+n;
  while(u.rise>=1){const k=brRiseNext(u.gear,RISE.cap);if(!k){u.rise=0;return}u.rise-=1;brRiseUp(u,k,'still standing: ')}}
const brRiseHit=(u,f,dmg)=>{if(f.isMe||f.isBot)brRiseAdd(u,dmg/RISE.hit)};
function brRiseKo(u){
  if(!u||!u.gear||u.net||!(u.hp>0)||!brRiseOn())return;const k=brRiseNext(u.gear,3,true);let t=0;
  if(k)t=brRiseUp(u,k);else{const v=BR_LOOT.armor.v[3];if(u.isMe){P.guard=Math.max(P.guard||0,v);renderHp()}else u.guard=Math.max(u.guard,v);brPowerUp(u,'armor',3)}
  if(u.isMe){const el=$('brKo').querySelector('.wrap'),i=k||'armor';if(el){el.insertAdjacentHTML('beforeend',`<div class="rise">${brItem(i,t||3)}<span><b>${BR_LOOT[i].name} ${t?'I'.repeat(t):'refilled'}</b>${t===3?BR_LOOT[i].perk:t?brFx(i,t):'everything is at its best'}</span></div>`);
    el.lastChild.animate([{transform:'scale(1.4)',opacity:0},{transform:'none',opacity:1}],{duration:320,delay:260,fill:'both',easing:'cubic-bezier(.16,1,.3,1)'})}}
  if(SQ.on)for(const m of[...(P.alive?[BR.me]:[]),...BR.bots])if(m!==u&&brMate(m,u)&&Math.hypot(m.x-u.x,m.z-u.z)<RISE.near)brRiseAdd(m,RISE.mate)}
{const f=brTickPower;brTickPower=function(u,dt){f(u,dt);brRiseAdd(u,dt/RISE.every);if(u.isMe)brRiseHud()}}
{const f=royaleOnKill;royaleOnKill=function(e,quiet){const by=quiet?e.by:BR.me,hero=BR.on&&e.isBot;f.apply(this,arguments);if(hero&&by&&(by.isMe||by.isBot))brRiseKo(by)}}

/* ---- HUD: a thin bar under your health, what it is filling up for at the end ---- */
$('hpBar').insertAdjacentHTML('afterend','<div id="brRise" hidden><div><i></i></div><span></span></div>');
function brRiseHud(){
  const el=$('brRise'),k=brRiseOn()&&P.alive?brRiseNext(BR.gear,RISE.cap):null,key=k?k+(BR.gear[k]+1):'';
  if(key!==RISE.key){RISE.key=key;el.hidden=!key;if(key){el.lastChild.innerHTML=brItem(k,BR.gear[k]+1);el.title=`next: ${BR_LOOT[k].name} ${'I'.repeat(BR.gear[k]+1)}`}}
  if(key)el.firstChild.firstChild.style.transform=`scaleX(${clamp(BR.me.rise||0).toFixed(3)})`}
