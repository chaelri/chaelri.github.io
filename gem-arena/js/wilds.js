'use strict';
/* ================= the wilds: the hunt =================
   You alone against monsters, four minutes, with exactly the skills you walked in with: nothing is picked up or learned in here except dust, cores and crowns.
   Small monsters and gem flowers give dust, the guardian of each den gives a core, and when all three guardians are down the king comes out with a crown.
   Beat the king and the next, harder level opens; a level you beat can be swept: the same haul again for one energy, without playing.
   It runs on the match engine (js/royale.js) with no rivals, no zone and no power-ups. Six energy a day (js/forge.js). */
const WD_CFG={time:240,you:[1.5,1.6,1.7],back:32,hp:l=>1+.22*(l-1),dmg:l=>1+.24*(l-1),dust:l=>1+.35*(l-1),keep:.6};
const WD={on:false,lv:1,t:0,packs:[],flowers:[],drops:[],haul:{},guards:[],king:null,out:false,won:false,last:null,seen:false};
const WD_ELS=['fire','water','nature'];
/* where the small ones live: [x, z, colour, kinds] */
const WD_PACKS=[[-17,7.500,'fire',['scarab','jack']],[-20,-9.500,'fire',['scarab','cactus']],[-29.500,20,'fire',['jack','scarab']],[-30,-21,'fire',['cactus','scarab']],
  [-7.500,-16,'water',['penguin','snowman']],[8.500,-17,'water',['penguin','snowman']],[-20,-31.500,'water',['penguin','penguin']],[20,-32,'water',['snowman','penguin']],
  [18,8,'nature',['shroom','wolf']],[20,-9.500,'nature',['wolf','shroom']],[30,20,'nature',['shroom','wolf']],[30,-21,'nature',['wolf','wolf']]];
const WD_GUARD=[['jackal',-27.500,0,'fire'],['walrus',0,-27.500,'water'],['stag',27.500,0,'nature']],WD_KING=['treant','mammoth','colossus','bear','golem'];
const WD_FLOWERS=[[-8,20],[8,20],[-24,13],[24,13],[-13,-24],[13,-24],[-24,-24],[24,-24],[-9,9],[9,-9],[-33,-5.500],[33,5.500]];
const wdTop=()=>fgS().wild.top,wdOpen=l=>l<=Math.min(10,wdTop()+1);
const wdHex=k=>parseInt((FG_MAT[k].c||FG_MAT[FG_MAT[k].of].c)[2].slice(1),16);

/* ---- in ---- */
function startWilds(lv){
  if(washBusy||!G.title||MP.room||!wdOpen(lv))return false;if(!fgSpendEn())return false;
  audio();landscapeLock();screenWash(()=>{Object.assign(WD,{on:true,lv,auto:BR.auto,type:G.mode});G.mode='royale';SV.s.sel.char=G.cls;persist();startGame()});return true}
function wdBegin(){
  const L=WD.lv,cls=BR_KEYS.includes(G.cls)?G.cls:'sword';
  brClean();document.body.classList.add('royale','wilds');ARENA=BR_ARENA;brMapShow(true,'wilds');
  for(const e of enemies)scene.remove(e.g);enemies.length=0;for(const r of rocks)scene.remove(r.g);rocks.length=0;
  Object.assign(BR,{on:true,over:false,won:false,live:false,src:null,hold:WD.seen?3.800:BRI.len,count:99,kills:0,looted:0,lastBy:null,rootT:0,stunT:0,zoom:1,usedAuto:false,auto:false,combo:0,koT:-99,koLog:[],outside:false,mapT:0,look:{x:0,z:0},gear:{armor:0,power:0,visor:0,boots:0},total:1,storm:{x:0,z:0,r:999,nx:0,nz:0,nr:0,phase:0,t:1e9,closing:false,tick:1e9}});
  WD.seen=true;brRoomsReset();sqReset();brEquip(cls);P.x=0;P.z=26.500;P.face=Math.PI;camT.set(P.x,0,P.z);BR.can=null;
  Object.assign(WD,{t:WD_CFG.time,haul:{},drops:[],guards:[],king:null,out:false,won:false,ko:0,endT:0,said:''});
  WD.packs=WD_PACKS.map(([x,z,el,kinds])=>({x,z,el,kinds,foes:[],t:0}));WD.packs.forEach(wdFill);
  WD.guards=WD_GUARD.map(([k,x,z,el])=>{const e=wdFoe(k,x,z,el,200,2,{isGuardian:true,dm:1.1});e.core=el;return e});
  WD.flowers=WD_FLOWERS.map(([x,z],i)=>wdFlower(x,z,WD_ELS[i%3]));brGearHud();brFrame(BR.storm,[]);wdHud(true)}
function wdFoe(type,x,z,el,hp,tier,o){const L=WD.lv,q=brBad(x,z,.7)?brSpot(x,z,3,.8):{x,z};return brFoe(type,q.x,q.z,el,Math.round(hp*WD_CFG.hp(L)),tier,{...o,dm:(o.dm||1)*WD_CFG.dmg(L)})}
function wdFill(p){p.foes=[0,1,2,3].map(i=>{const a=i*1.571+p.x,k=p.kinds[i%p.kinds.length];const e=wdFoe(k,p.x+Math.cos(a)*1.900,p.z+Math.sin(a)*1.900,p.el,BR_PEST.hp[k]||40,1,{isPest:true,dm:1.15,wanT:rnd(1,4)});e.dust=1;return e});p.t=0}

/* ---- what lies about ---- */
function wdFlower(x,z,el){
  const g=new THREE.Group(),c=FG_MAT[el].c,A=k2(),m=gemMat(c[1],c[3],1.200);kPart(g,new THREE.CylinderGeometry(.06,.1,.9,5),gemMat('#8fd06a','#2f7a4a',.2),[0,.45,0]);const h=new THREE.Group();h.position.y=1;for(let i=0;i<6;i++)kPart(h,A.shard,m,[Math.cos(i*1.047)*.36,.06,Math.sin(i*1.047)*.36],[Math.sin(i*1.047)*.9,-i*1.047,-Math.cos(i*1.047)*.9],[.13,.4,.2],.02);kPart(h,A.shard,A.gold,[0,.18,0],[0,0,0],[.2,.24,.2]);g.add(h);g.h=h;kFloor(g,A.disc,A.mk(wdHex(el),.28),.05,1);g.position.set(x,0,z);scene.add(g);return{x,z,el,g,up:true,t:0}}
const wdShardG=new THREE.OctahedronGeometry(1),wdMats={};
const wdMat=k=>wdMats[k]||(wdMats[k]=(c=>gemMat(c[1],c[3],1.400))(FG_MAT[k].c||FG_MAT[FG_MAT[k].of].c));
/* one piece on the ground. it waits a moment, then comes to you */
function wdDrop(k,n,x,z){const big=k!=='fire'&&k!=='water'&&k!=='nature',m=new THREE.Mesh(wdShardG,wdMat(k)),a=rnd(0,6.280);m.scale.set(...(big?[.36,.56,.36]:[.17,.26,.17]));m.castShadow=big;addHull(m,.03,OL_BLACK,1,true);scene.add(m);WD.drops.push({k,n,m,x,z,vx:Math.cos(a)*rnd(1.500,3.500),vz:Math.sin(a)*rnd(1.500,3.500),y:.8,vy:rnd(5,7),t:0,big})}
function wdSpill(k,n,x,z,parts=Math.min(6,Math.ceil(n))){let left=Math.round(n);for(let i=0;i<parts&&left>0;i++){const q=i===parts-1?left:Math.max(1,Math.floor(n/parts));left-=q;wdDrop(k,q,x,z)}}
function wdTickDrops(dt){
  for(const d of WD.drops){d.t+=dt;d.vy-=22*dt;d.y+=d.vy*dt;if(d.y<.42){d.y=.42;d.vy*=-.35;d.vx*=.6;d.vz*=.6}
    const dx=P.x-d.x,dz=P.z-d.z,L=Math.hypot(dx,dz);if(P.alive&&d.t>.45&&(L<4.600||WD.won)){const v=Math.min(L,(9+d.t*7+(WD.won?L*3:0))*dt);d.x+=dx/(L||1)*v;d.z+=dz/(L||1)*v;d.y+=(1-d.y)*Math.min(1,8*dt)}else{d.x+=d.vx*dt;d.z+=d.vz*dt;d.vx*=Math.exp(-3*dt);d.vz*=Math.exp(-3*dt)}
    d.m.position.set(d.x,d.y+(d.big?.1*Math.sin(d.t*3):0),d.z);d.m.rotation.y+=dt*3;
    if(P.alive&&d.t>.45&&L<.7){d.gone=true;WD.haul[d.k]=(WD.haul[d.k]||0)+d.n;sfx(d.big?'sigGold':'pick');if(d.big)ringFx(P.x,P.z,wdHex(d.k),.4,3,.5,.95);wdBump(d.k)}}
  for(const d of WD.drops)if(d.gone)wdOff(d.m);WD.drops=WD.drops.filter(d=>!d.gone)}
const wdOff=m=>scene.remove(m);
function wdKill(e){
  if(!e||e.wdDone)return;e.wdDone=true;const f=WD_CFG.dust(WD.lv);WD.ko++;
  if(e===WD.king){wdSpill('crown',WD.lv>=7?2:1,e.x,e.z);for(const el of WD_ELS)wdSpill(el,6*f,e.x,e.z,4);wdWin();return}
  if(e.core){wdSpill(e.core+'C',WD.lv>=5?2:1,e.x,e.z);wdSpill(e.core,8*f,e.x,e.z,6);const l=WL.lights.find(l=>l.el===e.core);if(l)l.on=true;ringFx(l?0:e.x,l?0:e.z,wdHex(e.core),1,8,.8,.9);
    if(WD.guards.every(g=>g.state==='dead'||g.hp<=0))wdKing();return}
  wdSpill(e.el,f*(Math.random()<.35?2:1),e.x,e.z)}
function wdKing(){const k=WD_KING[(WD.lv-1)%WD_KING.length],at=Math.hypot(P.x,P.z)<4?[0,-6]:[0,0],e=wdFoe(k,at[0],at[1],WD_ELS[WD.lv%3],620,3,{isGuardian:true,dm:1.15});WD.king=e;brTele(e.x,e.z,0,Math.PI,5,.8,0xf5c76b);ringFx(e.x,e.z,0xf5c76b,.6,9,1,.95);sfx('roar');shake=Math.max(shake,.5);brPlace('the king is awake')}
function wdWin(){WD.won=true;const w=fgS().wild;WD.first=w.top<WD.lv;w.top=Math.max(w.top,WD.lv);persist();WD.endT=2.600;sfx('levelUp');G.slowmo=Math.max(G.slowmo||0,.7)}

/* ---- every frame ---- */
function wdTick(dt,raw){
  if(BR.hold>0||WD.out){wdTickDrops(dt);wdHud();return}
  WD.t=Math.max(0,WD.t-dt);
  for(const p of WD.packs){if(p.foes.some(e=>e.state!=='dead'&&e.hp>0)){p.t=0;continue}p.t+=dt;if(p.t>WD_CFG.back&&Math.hypot(P.x-p.x,P.z-p.z)>13&&!WD.won)wdFill(p)}
  for(const f of WD.flowers){f.t+=dt;if(f.up){f.g.h.rotation.y+=dt*.8;f.g.h.position.y=1+.08*Math.sin(f.t*2);if(P.alive&&Math.hypot(P.x-f.x,P.z-f.z)<1.300){f.up=false;f.t=0;f.g.visible=false;wdSpill(f.el,3*WD_CFG.dust(WD.lv),f.x,f.z,4);sfx('shatter');ringFx(f.x,f.z,wdHex(f.el),.3,1.800,.35,.95)}}
    else if(f.t>45&&Math.hypot(P.x-f.x,P.z-f.z)>10){f.up=true;f.t=0;f.g.visible=true}}
  wdTickDrops(dt);wdHud();
  if(WD.won){if((WD.endT-=raw)<=0&&!WD.drops.length||WD.endT<-3)wdEnd('won')}
  else if(WD.t<=0&&P.alive)wdEnd('time')}

/* ---- out: the haul goes into the bag exactly once ---- */
function wdBank(how){
  if(WD.banked===G.runId)return WD.last;WD.banked=G.runId;for(const d of WD.drops)if(how==='won')WD.haul[d.k]=(WD.haul[d.k]||0)+d.n;
  const h={};for(const k of FG_KEYS)if(WD.haul[k])h[k]=how==='fell'?Math.floor(WD.haul[k]*WD_CFG.keep):WD.haul[k];fgGive(h);
  const w=fgS().wild,sum=q=>FG_KEYS.reduce((a,k)=>a+(q[k]||0)*(k==='crown'?30:k.endsWith('C')?12:1),0);if(how==='won'&&(!w.best[WD.lv]||sum(h)>sum(w.best[WD.lv])))w.best[WD.lv]=h;
  persist();return WD.last={how,h,lv:WD.lv,first:how==='won'&&WD.first,ko:WD.ko}}
function wdEnd(how){if(WD.out)return;WD.out=true;BR.over=true;G.noAttack=true;keys.clear();joy.x=joy.y=0;const r=wdBank(how);setTimeout(()=>{if(WD.on&&BR.on)wdShow(r)},how==='fell'?1100:500)}
/* the same haul again, without the walk */
function wdSweep(lv,times=1){const b=fgS().wild.best[lv];if(!b||wdTop()<lv)return null;let n=0;const h={};while(n<times&&fgSpendEn()){n++;fgGive(b);for(const k in b)h[k]=(h[k]||0)+b[k]}persist();return n?{how:'sweep',h,lv,n}:null}

/* ---- on screen ---- */
const fgIco=(k,s=20)=>{const q=FG_MAT[k],c=q.c||FG_MAT[q.of].c;return k==='crown'?`<svg class="fgI" style="width:${s}px;height:${s}px" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 8.500 7.800 12 12 4.500 16.200 12 21 8.500 19.300 19H4.700Z" fill="${c[2]}"/><path d="M12 4.500 16.200 12 12 19H4.700L3 8.500 7.800 12Z" fill="${c[1]}"/><path d="M4.700 19h14.600l-.4 2.300H5.100Z" fill="${c[3]}"/></svg>`
  :q.of?`<svg class="fgI" style="width:${s}px;height:${s}px" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 1.500 20.500 7v10L12 22.500 3.500 17V7Z" fill="${c[3]}"/><path d="M12 1.500 20.500 7 12 12 3.500 7Z" fill="${c[1]}"/><path d="M3.500 7 12 12v10.500L3.500 17Z" fill="${c[2]}"/><path d="M12 6.500 16 9v5L12 16.500 8 14V9Z" fill="${c[0]}"/></svg>`
  :`<svg class="fgI" style="width:${s}px;height:${s}px" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 3 14 10 9 21 4 10Z" fill="${c[2]}"/><path d="M9 3 14 10H4Z" fill="${c[1]}"/><path d="M9 10h5L9 21Z" fill="${c[3]}"/><path d="M18 11l3 4-3 6-3-6Z" fill="${c[2]}"/><path d="M18 11l3 4h-6Z" fill="${c[0]}"/></svg>`};
document.body.insertAdjacentHTML('beforeend',`<div id="wdH"><p id="wdT"></p><p id="wdS"></p></div><div id="wdBag"></div><div id="wdEnd" role="dialog" aria-modal="true" aria-labelledby="wdEh"><div class="wdC"><h2 id="wdEh"></h2><p id="wdEs"></p><div id="wdEl"></div><div class="wdB"><button type="button" id="wdLob">lobby</button><button type="button" id="wdUp">upgrade skills</button><button type="button" id="wdAgain"></button></div></div></div>`);
for(const id of['wdH','wdBag','wdEnd'])$('stage')?.append($(id));
let wdKey='';
function wdHud(fresh){
  if(fresh)wdKey='';const t=Math.ceil(WD.t),left=WD.guards.filter(g=>g.state!=='dead'&&g.hp>0).length,say=WD.won?'the king is down':WD.king?'beat the king':left===1?'one guardian left':`${left} guardians left`,key=[t,say,...FG_KEYS.map(k=>WD.haul[k]||0)].join();if(key===wdKey)return;wdKey=key;
  $('wdT').textContent=fmt(WD.t);$('wdT').classList.toggle('low',WD.t<=30);$('wdS').textContent=say;const l=FG_KEYS.filter(k=>WD.haul[k]);$('wdBag').innerHTML=l.map(k=>`<span data-k="${k}">${fgIco(k)}${WD.haul[k]}</span>`).join('')}
function wdBump(k){wdHud();const el=$('wdBag').querySelector(`[data-k=${k}]`);if(el)el.animate([{transform:'scale(1.350)'},{transform:'none'}],{duration:220,easing:'ease-out'})}
const wdList=h=>FG_KEYS.filter(k=>h[k]).map(k=>`<div>${fgIco(k,32)}<b>${h[k]}</b><span>${FG_MAT[k].name}</span></div>`).join('')||'<p>nothing this time</p>';
function wdShow(r){
  $('wdEh').textContent=r.how==='won'?'king down':r.how==='fell'?'you fell':'time is up';
  $('wdEs').textContent=r.how==='won'?r.first&&r.lv<10?`level ${r.lv+1} is open, and level ${r.lv} can be swept`:`level ${r.lv} beaten`:r.how==='fell'?'you kept 60% of what you carried':'beat the king to open the next level';
  $('wdEl').innerHTML=wdList(r.h);const n=fgEnergy(),nx=r.first&&r.lv<10?r.lv+1:r.lv;$('wdAgain').textContent=nx>r.lv?`level ${nx}`:'hunt again';$('wdAgain').dataset.l=nx;$('wdAgain').disabled=n<1;$('wdEnd').classList.add('on');$('wdEnd').firstElementChild.animate([{opacity:0,translate:'0 16px'},{opacity:1,translate:'0 0'}],{duration:260,easing:'cubic-bezier(.2,.8,.2,1)'});if(r.how==='won')sfx('levelUp')}
function wdClose(){$('wdEnd').classList.remove('on')}
$('wdLob').onclick=()=>{if(washBusy)return;audio();toLobby()};
$('wdUp').onclick=()=>{if(washBusy)return;audio();toLobby();setTimeout(()=>lbView('forge'),0)};
$('wdAgain').onclick=()=>{if(washBusy||!fgSpendEn())return;audio();const l=+$('wdAgain').dataset.l;screenWash(()=>{wdClose();wdClear();WD.lv=l;reset()})};
for(const id of['wdEnd'])for(const t of['pointerdown','touchstart'])$(id).addEventListener(t,e=>e.stopPropagation(),{passive:true});
function wdClear(){for(const d of WD.drops)wdOff(d.m);WD.drops=[];for(const f of WD.flowers)kDrop(f.g);WD.flowers=[]}

/* ---- where it bends the match ---- */
{const b=royaleBegin;royaleBegin=function(){if(WD.on)wdBegin();else b()};
 const s=royaleSet;royaleSet=function(on){if(!on&&WD.on){if(BR.on&&G.runId)wdBank(WD.won?'won':P.alive?'left':'fell');wdClear();wdClose();WD.on=false;WD.guards=[];WD.packs=[];WD.king=null;BR.auto=WD.auto;s(false);document.body.classList.remove('wilds');return}s(on)};
 const z=brTickZone;brTickZone=function(dt){if(!WD.on)z(dt)};
 const h=royaleHud;royaleHud=function(){if(!WD.on)h()};
 const t=royaleTick;royaleTick=function(dt,raw){t(dt,raw);if(WD.on&&BR.on&&!G.title)wdTick(dt,raw)};
 const k=royaleOnKill;royaleOnKill=function(e,quiet){if(WD.on){if((e.isPest||e.isGuardian)&&!e.isBox)wdKill(e);return}k(e,quiet)};
 const d=royaleDown;royaleDown=function(){if(WD.on){wdEnd('fell');return}d()}}
