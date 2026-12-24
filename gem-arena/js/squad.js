'use strict';
/* ================= duos and trios =================
   Teams of two or three, last team standing. Alone your teammates are bots; with Play Together it is the two of you, plus a bot in trios.
   A hero who falls leaves a gem on the ground. A teammate who stands by it brings them back, if the team has a revive left and the last one was long enough ago.
   When the whole team is down, its gems break and drop what the heroes carried.
   Who decides: alone, this phone. Two players: the host decides who is brought back and which team is out (messages R and W), so both phones tell the same story.
   Everybody has b.sq, the number of their team. Yours is always 0, on both phones. */
const SQ_CFG={r:2.4,time:3,cd:20,hp:.5,left:{2:2,3:3},pause:.4,duel:.45,size:{duos:2,trios:3}}; /* pause: a hit on the rescuer holds the progress · duel: your bot teammates against rivals (rivals among themselves use BR_T.duel) */
const SQ_COL=['#5fe3d0','#ffb3c4','#ffd98a','#d3bcff','#a9d8ff'];
const SQ={on:false,size:0,n:0,s:[],fallen:[],end:null,downAt:0,hud:''};
const sqType=()=>MP.room||MP.on?DUO.set.mode:BR.type,sqTeams=()=>clamp(BR.teams|0||3,1,4);

/* ---- who is in a team ---- */
const SQ_FRONT=['sword','bram','koa','sable'],SQ_BACK=['bow','iris','veya','rook','support'];
let sqUsed={};
/* one up close and one behind first, then anybody, never the same hero twice; heroes seen least in this match come first */
function sqFill(have,size){
  const t=have.slice();
  while(t.length<size){const pool=!t.some(k=>SQ_FRONT.includes(k))?SQ_FRONT:!t.some(k=>SQ_BACK.includes(k))?SQ_BACK:BR_KEYS,
    c=pool.filter(k=>!t.includes(k)).map(k=>[k,(sqUsed[k]||0)+Math.random()*.9]).sort((a,b)=>a[1]-b[1])[0][0];t.push(c)}
  for(const k of t)sqUsed[k]=(sqUsed[k]||0)+1;return t}
function sqReset(){
  sqClean();const size=SQ_CFG.size[sqType()]||0;SQ.on=!!size&&G.mode==='royale'&&!(typeof PRAC!=='undefined'&&PRAC.on);SQ.size=size;SQ.n=SQ.on?sqTeams()+1:0;SQ.end=null;SQ.downAt=0;sqUsed={};
  SQ.s=[...Array(SQ.n)].map(()=>({left:SQ_CFG.left[size],cd:0,out:false}));if(BR.me)BR.me.sq=SQ.on?0:undefined;document.body.classList.toggle('squads',SQ.on);document.body.style.setProperty('--sqh',(size-1)*44+20+'px');$('duoMsg').innerHTML='';return SQ.on}
/* a teammate: teal, green health, and out of the enemy list so nothing of yours can aim at them */
function brAlly(b){b.ally=true;enemies=enemies.filter(e=>e!==b);if(b.fuse)b.ink.setHex(0x0d8f80);b.fill.material.color.setHex(0x35c88a);return b}
function sqBot(cls,sq,x,z,name){const b=brSpawnBot(cls,0,x,z,name||BR_HERO[cls].name+(sq?' '+sq:''));b.sq=sq;b.tagC=SQ_COL[sq];if(!sq)brAlly(b);brTagSync(b);return b}
/* one place on the outer path for each team */
function sqPlaces(){const off=rnd(0,Math.PI*2);return[...Array(SQ.n)].map((_,i)=>{const a=off+i/SQ.n*Math.PI*2,q=34/Math.max(Math.abs(Math.cos(a)),Math.abs(Math.sin(a)));return brStart(Math.cos(a)*q,Math.sin(a)*q)})}
/* everybody but the heroes of real people. mates = the heroes your team already has */
function sqSpawn(mates,at){
  const own=sqFill(mates,SQ.size).slice(mates.length),near=p=>brSpot(p.x,p.z,3.2,.9),list=[];
  for(const k of own){const p=near(at[0]);list.push(sqBot(k,0,p.x,p.z))}
  for(let i=1;i<SQ.n;i++)for(const k of sqFill([],SQ.size)){const p=near(at[i]);list.push(sqBot(k,i,p.x,p.z))}
  BR.total=SQ.n;return list}

/* ---- down, and back ---- */
const sqMates=i=>BR.bots.filter(b=>b.sq===i&&b.state!=='dead'),sqLives=i=>i===0&&P.alive||sqMates(i).length>0;
const sqBoss=()=>!MP.on||MP.host,sqIdOf=u=>u.isMe?MP.on?DUO.my:'me':u.id||(u.id='b'+ ++sqIdOf.n);sqIdOf.n=0;
const sqGemG=new THREE.OctahedronGeometry(.62,0),sqDiscG=new THREE.CircleGeometry(1,48);
function sqMark(f){
  const c=BR_HERO[f.cls].gem,mine=f.sq===0,hex=mine?0x5fe3d0:0xff6b84,g=new THREE.Group(),flat=(geo,o,y)=>{const m=new THREE.Mesh(geo,new THREE.MeshBasicMaterial({color:hex,transparent:true,opacity:o,depthWrite:false,toneMapped:false}));m.rotation.x=-Math.PI/2;m.position.y=y;m.scale.setScalar(SQ_CFG.r);m.renderOrder=3;g.add(m);return m};
  const gem=new THREE.Mesh(sqGemG,gemMat(c[1],c[4],1.2));addHull(gem,.09,OL_BLACK);gem.scale.set(1,1.35,1);g.add(gem);
  const tex=brTag(f.name,SQ_COL[f.sq]),tag=new THREE.Mesh(brPlaneG,new THREE.MeshBasicMaterial({map:tex,transparent:true,depthTest:false,depthWrite:false,toneMapped:false}));tag.scale.set(5.6,.84,1);tag.position.y=2.5;tag.renderOrder=10;g.add(tag);
  f.ring=flat(ringG,.85,.08);f.fill=flat(sqDiscG,.34,.07);g.position.set(f.x,0,f.z);scene.add(g);Object.assign(f,{g,gem,tag,tex,t:0})}
function sqUnmark(f){scene.remove(f.g);for(const m of[f.ring,f.fill,f.tag])m.material.dispose();f.tex.dispose()}
/* u just fell */
function sqFell(u){
  if(!SQ.on||BR.over)return;const s=SQ.s[u.sq],f={id:sqIdOf(u),sq:u.sq,cls:u.isMe?G.cls:u.cls,name:u.isMe?MP.on?duoName:'you':u.name,x:u.x,z:u.z,gear:{...u.gear},me:!!u.isMe,peer:!!u.isPeer,k:0};
  if(s.out||s.left<=0){sqLoot(f);if(f.sq===0&&!f.me)toast(`<b>${f.name}</b> is out`);return}
  sqMark(f);SQ.fallen.push(f);if(f.sq===0&&!f.me&&P.alive)toast(`<b>${f.name}</b> is down`)}
/* gone for good: what they carried lands on the ground */
function sqLoot(f){
  [...BR_GEAR].sort((a,b)=>f.gear[b]-f.gear[a]).filter(k=>f.gear[k]).slice(0,2).forEach((k,i)=>brDrop(k,f.gear[k],f.x+(i?-1:1),f.z,true));brDrop('medkit',1,f.x,f.z+1,true)}
function sqLost(f){
  const c=BR_HERO[f.cls].gem;sqUnmark(f);if(brNear(f.x,f.z)){sfx('shatter');for(let i=0;i<9;i++){const a=rnd(0,6.28),s=rnd(2,6);iceShard(f.x,rnd(.5,1.4),f.z,[c[1],c[4]],rnd(.8,1.5),Math.cos(a)*s,rnd(3,6),Math.sin(a)*s,rnd(.8,1.2))}}sqLoot(f)}
/* who is standing by the gem and may use it */
const sqReady=s=>!s.out&&s.left>0&&s.cd<=0;
function sqHelper(f){let o=null,bd=SQ_CFG.r;for(const u of f.sq===0&&P.alive?[BR.me,...sqMates(0)]:sqMates(f.sq)){const d=Math.hypot(u.x-f.x,u.z-f.z);if(d<bd){bd=d;o=u}}return o}
function sqRevive(id,x,z){
  const f=SQ.fallen.find(q=>q.id===id);if(!f||BR.over)return;const s=SQ.s[f.sq];if(x!==undefined){f.x=x;f.z=z}
  SQ.fallen=SQ.fallen.filter(q=>q!==f);sqUnmark(f);s.left--;s.cd=SQ_CFG.cd;
  if(MP.on&&MP.host)netSend({R:[f.id,f.x,f.z]});
  if(f.me)sqMeBack(f.x,f.z);
  else{let b;
    if(f.peer){b=duoPeer(f.cls,f.x,f.z);b.sq=0}else{b=sqBot(f.cls,f.sq,f.x,f.z,f.name);b.id=f.id;if(MP.on){if(MP.host)DUO.ents.set(b.id,b);else duoNet(b,b.id)}}
    Object.assign(b.gear,f.gear);b.hp=Math.round(b.max*SQ_CFG.hp);if(b.net)b.hpNet=b.hp;b.inv=1.5;brTagSync(b);if(f.sq===0)toast(`<b>${f.name}</b> is back`)}
  if(brNear(f.x,f.z)){ringFx(f.x,f.z,f.sq?0xff6b84:0x5fe3d0,.4,4,.6,.95);ringFx(f.x,f.z,0xffffff,.3,2.4,.4,.8);sfx('heal')}
  if(s.left<=0){for(const q of SQ.fallen)if(q.sq===f.sq)sqLost(q);SQ.fallen=SQ.fallen.filter(q=>q.sq!==f.sq)}}
/* my own hero stands up again */
function sqMeBack(x,z){
  Object.assign(P,{x,z,vx:0,vz:0,kx:0,kz:0,alive:true,deadT:0,hp:Math.round(P.max*SQ_CFG.hp),guard:0,inv:1.5,hurtT:0,roll:0,atkT:-1,cd:.3,tgt:null,lock:null,qk:null,mv:null,burn:0,chill:0,venom:0,venomN:0,shock:0,shockGold:false,cond:0,dashT:0,whirlT:0,quakeT:0,xT:0,stormT:0,novaT:0});
  if(typeof vyClearSelf==='function')vyClearSelf();if(typeof rkClearSelf==='function')rkClearSelf();
  BR.rootT=0;BR.lastBy=null;Object.assign(BR.me,{foe:null,hitBy:null,pin:null,hitT:G.time,kSlow:0});SQ.downAt=0;DUO.deadAt=0;hpGhost=P.hp;G.noAttack=false;hero.g.visible=true;hero.parts.flip.rotation.x=0;hero.parts.air.position.y=0;hero.play('idle');camT.set(x,0,z);
  document.body.classList.remove('duoDead');renderHp();renderActs();toast('you are <b>back</b>')}
/* true = the team fights on without me */
function sqMeDown(){
  if(!SQ.on)return false;if(!P.alive)return true;const mates=sqMates(0).length;if(MP.on)netSend({d:[duoId(BR.lastBy)]});else if(!mates)return false;
  duoDown();SQ.downAt=netNow();sqFell(BR.me);sqCheck();return true}
/* is a whole team down? Only the phone that decides asks */
function sqCheck(){if(!SQ.on||!sqBoss()||BR.over)return;for(let i=0;i<SQ.n;i++)if(!SQ.s[i].out&&!sqLives(i)){if(MP.on)netSend({W:[i]});sqOut(i)}}
function sqOut(i){
  const s=SQ.s[i];if(!s||s.out)return;s.out=true;for(const f of SQ.fallen)if(f.sq===i)sqLost(f);SQ.fallen=SQ.fallen.filter(f=>f.sq!==i);
  if(!i)SQ.end='lose';else if(SQ.s.every((q,j)=>!j||q.out))SQ.end=SQ.end||'win';else if(!BR.over)toast(`team <b>${i}</b> is out`)}
function sqEnd(){ // waits for the last blow's close-up, then says how it went
  if(!SQ.end||BR.over||BR.fin&&!BR.fin.t1)return;const won=SQ.end==='win';SQ.end=null;BR.place=won?1:1+SQ.s.filter((s,i)=>i&&!s.out).length;
  if(!won){brEnd(false);return}
  if(!P.alive){const m=sqMates(0)[0];if(m){const p=brSpot(m.x,m.z,2.2,.8);sqMeBack(p.x,p.z)}} /* the team wins together: whoever is down gets up for it */
  brWin()}

function sqTick(dt,raw){
  if(!SQ.on)return;for(const s of SQ.s)s.cd=Math.max(0,s.cd-dt);
  if(!BR.over)for(const f of [...SQ.fallen]){const s=SQ.s[f.sq],u=sqReady(s)&&!SQ.end?sqHelper(f):null,hit=u&&G.time-(u.hitT??-9)<SQ_CFG.pause;f.by=u;
    if(!u)f.k=Math.max(0,f.k-dt/2);else if(!hit)f.k=Math.min(1,f.k+dt/SQ_CFG.time);
    if(f.k>=1&&sqBoss())sqRevive(f.id)}
  for(const f of SQ.fallen){f.t+=raw;const near=brNear(f.x,f.z),ok=sqReady(SQ.s[f.sq]);f.g.visible=near;if(!near)continue;
    f.gem.position.y=1.05+Math.sin(f.t*2.4)*.12+f.k*.5;f.gem.rotation.y+=raw*(1.2+f.k*9);f.gem.rotation.z=.34*(1-f.k);f.tag.quaternion.copy(camera.quaternion);
    f.ring.material.opacity=ok?.62+.3*Math.sin(f.t*4):.28;f.fill.scale.setScalar(Math.max(.001,SQ_CFG.r*f.k));if(f.by&&Math.random()<raw*14)trail(f.x+rnd(-1.4,1.4),rnd(.1,.8),f.z+rnd(-1.4,1.4),'gold',.6,1.4)}
  sqEnd();
  if(!P.alive&&SQ.downAt&&!BR.over&&netNow()-SQ.downAt>1300){ /* down: watch a teammate */
    const m=sqMates(0),w=m.find(b=>b.isPeer)||m[0];hero.g.visible=false;if(w){const k=1-Math.exp(-6*raw);P.x+=(w.x-P.x)*k;P.z+=(w.z-P.z)*k}}
  if((SQ.hudT=(SQ.hudT||0)-raw)<=0){SQ.hudT=.12;sqHud()}}
function sqClean(){for(const f of SQ.fallen)sqUnmark(f);SQ.fallen=[];SQ.end=null;SQ.on=false;SQ.hud='';$('sqHud').innerHTML='';document.body.classList.remove('squads','duoDead')}

/* ---- how a bot behaves in a team ---- */
const sqLead=u=>{if(u.sq===0){if(P.alive)return BR.me;const m=sqMates(0);return m.find(b=>b.isPeer)||m[0]}return sqMates(u.sq)[0]};
/* the fallen teammate this bot should go to, or null: the nearest bot goes, unless a person is already there */
function sqHelp(u){
  if(!SQ.on||u.isMe&&!BR.auto)return null;const s=SQ.s[u.sq];if(!s||s.out||s.left<=0||s.cd>3)return null;let o=null,bd=45;
  for(const f of SQ.fallen){if(f.sq!==u.sq)continue;const d=Math.hypot(f.x-u.x,f.z-u.z);if(d>=bd||Math.hypot(f.x-BR.storm.x,f.z-BR.storm.z)>BR.storm.r+2)continue;
    if(sqMates(u.sq).some(m=>m!==u&&Math.hypot(m.x-f.x,m.z-f.z)<(m.isPeer?SQ_CFG.r:d))||f.sq===0&&!u.isMe&&P.alive&&Math.hypot(P.x-f.x,P.z-f.z)<SQ_CFG.r)continue;bd=d;o=f}
  return o}
/* what the team wants from u right now, in the shape brPlan gives back, or null: carry on */
function sqPlan(u,out,f,d,seen){
  if(!SQ.on||u.sq===undefined)return null;const h=sqHelp(u);
  /* a bot goes when it is quiet. For a person it goes into a fight too, and fights from beside the gem */
  const brave=h&&(h.me||h.peer)&&u.hp>u.max*.25;
  if(h&&(brave||!(seen&&d<(u.hp<u.max*.5?9:6)&&h.k<.4))){const q=Math.hypot(h.x-u.x,h.z-u.z);u.why='help';if(seen){out.foe=f;out.face=Math.atan2(f.x-u.x,f.z-u.z)}return Object.assign(out,{x:h.x,z:h.z,go:q>1.1})}
  if(seen||u.isMe)return null;const l=sqLead(u);if(!l||l===u)return null;
  if(Math.hypot(l.x-u.x,l.z-u.z)>(f?16:10)){u.why='team';return Object.assign(out,{x:l.x,z:l.z,go:true})}return null}
/* nothing to do: a follower strolls near the leader instead of across the map */
function sqStroll(u){const l=SQ.on&&u.sq!==undefined&&!u.isMe?sqLead(u):null;return l&&l!==u?brSpot(l.x,l.z,5,.9):null}
/* teammates tell each other who they are fighting */
function sqShare(u){
  if(!SQ.on||u.isMe||u.foe||u.sq===undefined)return;const t=u.sq===0&&P.alive&&P.tgt&&P.tgt.isBot&&Math.hypot(P.x-u.x,P.z-u.z)<18?P.tgt:sqMates(u.sq).find(m=>m!==u&&m.foe&&(m.foe.isBot||m.foe.isMe)&&Math.hypot(m.x-u.x,m.z-u.z)<18)?.foe;
  if(t&&brUp(t)&&t.x!==undefined){u.foe=t;u.foeT=G.time-.5;u.lx=t.x;u.lz=t.z;u.react=rnd(.2,.4)}}
/* gear next to a person of your team is theirs */
const sqYours=(u,o)=>SQ.on&&u.ally&&(P.alive&&Math.hypot(o.x-P.x,o.z-P.z)<6||MP.peer&&MP.peer.state!=='dead'&&Math.hypot(o.x-MP.peer.x,o.z-MP.peer.z)<6);

/* ---- on screen: your team, its revives, and what happens to you while you are down ---- */
const SQ_ICO='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2l7 7-7 13L5 9z" fill="#9af0e2"/><path d="M12 2L5 9l7 3z" fill="#e4fffa"/><path d="M12 2l7 7-7 3z" fill="#5fe3d0"/><path d="M12 12l7-3-7 13z" fill="#1f9a8a"/></svg>';
function sqHud(){
  const s=SQ.s[0];if(!s)return;const rows=[...sqMates(0).map(b=>({k:sqIdOf(b),cls:b.cls,name:b.name,hp:b.hp/b.max,g:b.guard/b.max})),...SQ.fallen.filter(f=>f.sq===0&&!f.me).map(f=>({k:f.id,cls:f.cls,name:f.name,down:true,p:f.k,by:f.by}))].sort((a,b)=>String(a.k)<String(b.k)?-1:1);
  const cd=Math.ceil(s.cd),key=rows.map(r=>r.k+(r.down?'d':'')).join()+'|'+s.left,el=$('sqHud');
  if(key!==SQ.hud){SQ.hud=key;el.innerHTML=rows.map(r=>`<div class="m${r.down?' down':''}">${brHead(r.cls)}<p><b>${r.name}</b><span><i></i><u></u></span></p></div>`).join('')+`<div class="r${s.left?'':' none'}">${SQ_ICO}<span></span></div>`}
  rows.forEach((r,i)=>{const n=el.children[i],[f,g]=n.querySelectorAll('i,u');f.style.width=Math.round(clamp(r.down?r.p:r.hp)*100)+'%';g.style.width=r.down?0:Math.round(clamp(r.g||0)*100)+'%'});
  const t=!s.left?'no revives left':`${s.left} ${s.left===1?'revive':'revives'}${cd?`, next in ${cd} s`:''}`,q=el.lastElementChild.lastElementChild;if(q.textContent!==t)q.textContent=t;el.lastElementChild.classList.toggle('cd',cd>0&&s.left>0);
  if(!P.alive&&SQ.downAt){const f=SQ.fallen.find(q=>q.me),m=sqMates(0),w=(m.find(b=>b.isPeer)||m[0])?.name||'',msg=!f?`you are out. watching <b>${w}</b>`:f.by?`<b>${f.by.name}</b> is bringing you back`:cd?`you are down. next revive in <b>${cd} s</b>`:`you are down. <b>${w}</b> can bring you back`;
    if($('duoMsg').innerHTML!==msg)$('duoMsg').innerHTML=msg}}

/* ---- the setup card ---- */
const sqWord=()=>{const n=sqTeams();return`${n} rival ${n===1?'team':'teams'}`};
const sqShort=t=>`${t} vs ${sqTeams()} ${sqTeams()===1?'team':'teams'}`;
function sqSetup(){
  const t=sqType(),size=SQ_CFG.size[t]||0,on=!!size;$('brSet').classList.toggle('sq',on);
  for(const b of $('brType').children){const y=b.dataset.type===t;b.classList.toggle('on',y);b.setAttribute('aria-pressed',y)}
  for(const b of $('brTeams').querySelectorAll('button')){const y=+b.dataset.teams===sqTeams();b.classList.toggle('on',y);b.setAttribute('aria-pressed',y)}
  if(!on)return;const left=SQ_CFG.left[size];$('sqRule').textContent=`Teams of ${size}. Stand by a fallen teammate's gem for ${SQ_CFG.time} seconds to bring them back: ${left} revives a team, ${SQ_CFG.cd} seconds apart.`;
  $('brCount2').textContent=sqWord();if(!MP.room){$('brCount').textContent=sqShort(t);$('brMini').innerHTML=''}}
{
  const setup=royaleRenderSetup;royaleRenderSetup=function(){setup.apply(this,arguments);sqSetup()};
  /* the card's own handler (royale.js) stores and redraws after these */
  $('brType').addEventListener('click',e=>{const b=e.target.closest('button');if(b)BR.type=b.dataset.type});
  $('brTeams').addEventListener('click',e=>{const b=e.target.closest('button');if(b)BR.teams=+b.dataset.teams});
  Object.assign(DUO_ON,{R([id,x,z]){sqRevive(id,x,z)},W([i]){sqOut(i)}});
  if(UI.scr==='modes')royaleRenderSetup()}
