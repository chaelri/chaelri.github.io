'use strict';
/* ================= story mode: chapter map, director, dialogue, results =================
   Survival is untouched: every story hook in the run code sits behind G.mode==='story'.
   SS holds the story run (stage, wave index, end flag, result). It outlives enterMenus(), which clears G.mode.
   Director: storyWave/storyNext/storyGo/storyPlace replace the survival wave decisions while G.mode==='story'.
   G.wave stays the difficulty tier (stage tier + wave index), so enemy scaling and rock hp work unchanged. */
const SS={st:null,i:0,end:false,res:null,sel:0,busy:false,act:null};
const stIdx=id=>STAGES.findIndex(s=>s.id===id);
const isOpen=i=>i>=0&&i<STAGES.length&&unlocked(STAGES,SV.s.story.done,i);
const doneOf=id=>SV.s.story.done[id];
const curW=()=>SS.st.waves[Math.min(SS.i,SS.st.waves.length-1)];
const escH=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
function objText(st){return st.obj.type==='boss'?'defeat every monster and the titan':'defeat every monster'}
function goalText(g){return g.k==='clear'?'clear':g.k==='hp'?`${Math.round(g.v*100)}% hp left`:g.k==='time'?`under ${fmt(g.v)}`:`${g.v} kills`}
const STAR_SVG=on=>`<svg class="star${on?' on':''}" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.5l2.9 6.1 6.6.8-4.9 4.6 1.3 6.6L12 17.3l-5.9 3.3 1.3-6.6-4.9-4.6 6.6-.8z"/></svg>`;
const LOCK_SVG='<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>';
function shardsHTML(n){return `<span class="wg">${GEM_SVG}</span>+${n}`}
function renderWallet(){const n=String(SV.s.wallet.shards);if($('walN').textContent!==n)$('walN').textContent=n}
$('wal').querySelector('.wg').innerHTML=GEM_SVG;renderWallet();
/* survival quit from pause (lobby or restart) pays the same as dying; runId stops a second grant */
function survQuit(){if(G.mode!=='survival'||G.title||!P.alive||G.time<1)return;grant(SV.s,survivalShards({wave:G.wave,kills:G.kills}),'survival',G.runId,Date.now());persist()}

/* ---- director ---- */
function storyWave(banner){
  const st=SS.st,d=curW();
  G.wave=st.tier+SS.i;G.wq=d.boss?0:d.at.length;G.wl=G.wq;G.wsp=0;G.wGo=G.wave;G.spawnT=Math.min(G.spawnT,1.2);
  if(banner)storyBanner();
}
function storyBegin(){foeReset();SS.shown={};SS.fin=null;SS.i=0;SS.end=false;SS.res=null;routeSet(SS.st);$('toast').getAnimations().forEach(a=>a.cancel());storyWave(false)}
function storyNext(){
  if(SS.end||enemies.some(e=>e.finHeld))return; /* not while the last hit is still being held */const st=SS.st;
  if(st.obj.type!=='survive'&&SS.i+1>=st.waves.length){storyWin();return}
  SS.i++;if(NAV){routeNext();return}storyWave(st.obj.type!=='survive');
}
function storyGo(){
  const d=curW();
  if(d.boss)spawnBoss(SS.st.boss);
  else{
    if(d.swarm){toast('swarm <b>wave</b>');sfx('roar')}
    else if(d.gold){G.event={type:'gold',t:20};toast('gold <b>rush</b>');sfx('levelUp')}
    else sfx('wave');
    storyPlace(d);foeQueue()}
}
/* the whole section's monsters, on their authored spots (see story/ch1.js) */
function storyPlace(d){
  const s=NAV.segs[NAV.segs.length-1],dx=s.bx-s.ax,dz=s.bz-s.az,L=Math.hypot(dx,dz)||1;
  const near=SS.i?.2:.38,far=NAV.gate?(L-NAV.gate.off-2)/L:.88; // first stretch starts further out: the hero is standing at its mouth
  for(const[type,u,v,fl='']of d.at){const k=near+(far-near)*u,r=s.ar+(s.br-s.ar)*k,o={x:s.ax+dx*k-dz/L*v*r*.75,z:s.az+dz*k+dx/L*v*r*.75};navClamp(o,TYPES[type].r);
    spawnEnemy(type,o.x,o.z,fl.includes('f')?'fire':fl.includes('w')?'water':SS.st.el,{elite:fl.includes('e'),mini:fl.includes('m')});waveTag()}
}
function storyLabel(){return ''} // story shows no counter: clear what is in front of you
function storyTick(){if(SS.end||!P.alive||G.title||!SS.st)return;foeTick();routeTick();if(SS.st.obj.type==='survive'&&G.time>=SS.st.obj.t)storyWin()}
function bannerShow(h){const b=$('wvB');b.innerHTML=h;b.getAnimations().forEach(a=>a.cancel());
  b.animate([{opacity:0,transform:'translateY(16px) scale(.9)',easing:'cubic-bezier(.2,.8,.2,1)'},{opacity:1,transform:'none',offset:.1},{opacity:1,transform:'none',offset:.93,easing:'ease-in'},{opacity:0,transform:'translateY(-6px)'}],{duration:2600})}
function storyBanner(){ // the stage's name as it begins and the titan's as it arrives; no wave numbers or counts
  const st=SS.st,d=curW();if(SS.i===0)bannerShow(`<b>${st.name}</b><span>${objText(st)}</span>`);else if(d.boss)bannerShow(`<b><i>${st.boss.name.toLowerCase()}</i></b><span>defeat it</span>`)}
/* the final monster of the stage (or the titan). The lethal blow is held: time all but stops and the camera snaps in while the monster
   is still standing; only then does it shatter, in slow-mo, and the victory shot carries on from the same camera move. */
function storyFinal(e){
  if(e.finHeld&&!SS.end)return true; // a held last hit always ends the stage, timed stages included
  if(SS.end||!SS.st||SS.st.obj.type==='survive'||SS.i+1<SS.st.waves.length)return false;
  if(e.T&&e.T.boss)return true;
  return !G.boss&&!curW().boss&&G.wsp>=G.wq&&G.wl<=(e.wv===G.wave?1:0)&&!enemies.some(o=>o!==e&&o.state!=='dead');
}
const FIN_HOLD=.6;
function storyHold(e){
  e.finHeld=true;P.poseT=2.4;e.hp=0;e.state='dead';e.bar.scale.setScalar(0);e.flash.value=1;
  if(e.tele){scene.remove(e.tele.g);e.tele=null}if(e.slamRing){scene.remove(e.slamRing);e.slamRing=null}if(e.line){scene.remove(e.line);e.line=null}if(e.sg)e.sg.g.visible=false;
  const hold=FIN.hold[FIN.v]||FIN_HOLD;SS.fin={e,x:e.x,z:e.z,t0:performance.now()};P.inv=99;hitStop=Math.max(hitStop,hold);finStart(e);
  finT(()=>{e.flash.value=.15},.12); // one white blink, then the monster is visible again for the rest of the holdshake=Math.max(shake,.25);sfx('slam');
  const run=G.runId;(function wait(){if(G.runId!==run||G.mode!=='story'||SS.end){finClear();return}
    if(G.paused||performance.now()-SS.fin.t0<hold*1000){requestAnimationFrame(wait);return}
    $('flash').animate([{opacity:FIN.v==='D'?.28:.6},{opacity:0}],{duration:500});ringFx(e.x,e.z,0xffffff,.4,5,.7,.9);shake=Math.max(shake,.6);
    G.slowmo=Math.max(G.slowmo||0,4.6);killEnemy(e);finHit(e)})();
}
function storyKill(e){if(storyFinal(e))storyWin(e)} // spotted as it dies, so the victory carries straight on from that kill
/* a stage won on the clock has no killing blow of its own, so Kael gives it one: he flashes to the nearest monster and runs it through,
   and the same impact frames and walk-off follow */
function storyTimeUp(){
  const c=enemies.filter(o=>o.state!=='dead'&&o.state!=='spawn').sort((a,b)=>Math.hypot(a.x-P.x,a.z-P.z)-Math.hypot(b.x-P.x,b.z-P.z))[0];if(!c)return false;
  const dx=c.x-P.x,dz=c.z-P.z,d=Math.hypot(dx,dz)||1,ux=dx/d,uz=dz/d,ox=P.x,oz=P.z;
  if(d>c.T.r+1.6){afterimage();P.x=c.x-ux*(c.T.r+1.5);P.z=c.z-uz*(c.T.r+1.5);if(NAV)navClamp(P,.6)}
  KA.ult=null;P.roll=0;P.atkT=-1;P.mv=null;P.tgt=c;startMove('kstab');P.mv.t=.24;P.face=Math.atan2(ux,uz);stabFx(c,ox,oz,ux,uz);storyHold(c);return true}
function storyWin(e){
  if(!e&&!SS.end){if(enemies.some(o=>o.finHeld))return;if(SS.st.obj.type==='survive'&&storyTimeUp())return}
 // e = the monster whose death ended the stage: that last hit gets the slow-mo and the camera pan (like ZZZ's finisher)
  if(SS.end)return;SS.end=true;const tok=G.runId;SS.win={t0:performance.now()};if(e&&!(SS.fin&&SS.fin.e===e))SS.fin={e,x:e.x,z:e.z,t0:SS.win.t0};if(typeof hitStop!=='undefined')hitStop=Math.max(hitStop,.14);
  SS.res={win:true,time:G.time,kills:G.kills,hp:P.hp/P.max};
  P.inv=99;for(const o of [...enemies])if(o.state!=='dead')killEnemy(o,true);
  G.wq=0;G.wsp=0;G.wl=0;G.event=null;G.slowmo=Math.max(G.slowmo||0,4.6); // stays in slow-mo all the way to the victory titlesfx('levelUp');
  setTimeout(()=>{if(G.runId===tok&&G.mode==='story')vicStart()},e?750:200); // straight into the walk-off (js/victory.js): no victory card, no fade
}
function storyLose(){if(SS.end)return;SS.end=true;SS.res={win:false,time:G.time,kills:G.kills,hp:0};storyFinish()}
async function storyFinish(){
  const st=SS.st,res=SS.res,prev=doneOf(st.id),first=!(prev&&prev.n);
  res.rw=storyReward(st,res,prev);
  res.gain=grant(SV.s,res.rw.shards,'story '+st.id,G.runId,Date.now());
  if(res.win){recordStage(SV.s,st.id,st,res);const i=stIdx(st.id);if(STAGES[i+1]){SS.sel=i+1;SV.s.story.cur=STAGES[i+1].id}}
  persist();enterMenus();
  if(res.win&&(first||SS.replay)&&SCENES[st.id+'.post'])await playAfter(st.id+'.post');
  showStoryResults();
}
/* start a stage: the intro scene plays until the stage is first cleared (it can be skipped), retry goes straight in */
async function storyPlay(id,withDlg,replay){
  finClear();
  const i=stIdx(id);if(!isOpen(i)||SS.busy)return;SS.busy=true;audio();
  SS.st=STAGES[i];SS.replay=!!replay||(!withDlg&&SS.replay&&SS.sel===i);SS.sel=i;SV.s.story.cur=id;persist();
  const d=doneOf(id),selected=['sword','bow','support'].includes(SV.s.sel.char)?SV.s.sel.char:'sword';academySet(true);kaelMode(selected==='sword');G.cls=selected; // the selected hero carries their own kit into the stage

  const see=withDlg&&(replay||!(d&&d.n)||CTS.force&&id==='1-1');
  if(see&&SCENES[id+'.pre'])await playScene(id+'.pre');
  SS.busy=false;G.mode='story';G.stage=SS.st;ENV.setMossGround(id==='1-6');startGame();storyBegin();if(see&&SCENES[id+'.pre'])cutHandoff();
}
/* pause > restart inside a story run */
function storyRetry(){finClear();G.mode='story';reset();storyBegin();storyBanner()}

/* ---- chapter map ---- */
function openStory(){if(SS.busy)return;audio();const i=stIdx(SV.s.story.cur);SS.sel=isOpen(i)?i:0;SCR.go('story')}
function renderStory(){
  const done=SV.s.story.done;
  $('smH').innerHTML=`chapter ${CHAPTER.n} <b>${CHAPTER.name}</b>`;
  $('smR').innerHTML=STAGES.map((s,i)=>{const d=done[s.id],op=isOpen(i),c=['sn',d&&d.n?'done':op?'open':'lock',s.obj.type==='boss'?'boss':'',i===SS.sel?'on':''].join(' ');
    return `<button class="${c}" data-i="${i}" aria-label="stage ${s.id}, ${op?s.name:'locked'}"${op?'':' aria-disabled="true"'} aria-pressed="${i===SS.sel}"><span class="mg">${GEM_SVG}</span><i>${op?i+1:LOCK_SVG}</i><span class="ss">${op?[0,1,2].map(k=>STAR_SVG(d&&d.m&(1<<k))).join(''):''}</span></button>`}).join('');
  const s=STAGES[SS.sel],d=done[s.id],best=d&&d.n?(s.obj.type==='survive'?` · best ${d.k} kills`:` · best ${fmt(d.t)}`):'';
  $('smD').innerHTML=`<div class="smI"><h3>${s.name}</h3><p>${objText(s)}${best}</p><ul class="smG">${s.stars.map((g,k)=>`<li>${STAR_SVG(d&&d.m&(1<<k))}${goalText(g)}</li>`).join('')}</ul></div>`+
    `<div class="smP"><button class="gb pri" id="smPlay">play</button><small>${d&&d.n?'clear':'first clear'} <b>+${d&&d.n?s.reward.again:s.reward.first}</b></small>${d&&d.n?'<button id="smWatch">watch the story</button>':''}</div>`;
  $('smPlay').onclick=()=>storyPlay(s.id,true);
  if($('smWatch'))$('smWatch').onclick=()=>storyPlay(s.id,true,true);
}
function storySel(i){
  if(!isOpen(i)){const b=$('smR').children[i];if(b)b.animate([{translate:'0 0'},{translate:'-6px 0'},{translate:'6px 0'},{translate:'-4px 0'},{translate:'0 0'}],{duration:320,easing:'ease-out'});return}
  if(i===SS.sel)return;SS.sel=i;SV.s.story.cur=STAGES[i].id;renderStory();
  $('smD').animate([{opacity:.4,translate:'0 8px'},{opacity:1,translate:'0 0'}],{duration:240,easing:'cubic-bezier(.2,.8,.2,1)'});
}
$('smR').addEventListener('click',e=>{const b=e.target.closest('.sn');if(!b)return;audio();storySel(+b.dataset.i)});
$('smBack').onclick=()=>SCR.go('modes');

/* ---- results ---- */
function showStoryResults(){
  const st=SS.st,res=SS.res,i=stIdx(st.id),nx=STAGES[i+1],win=res.win;
  $('srH').innerHTML=win?'stage <b>clear</b>':'you <b>fell</b>';
  $('srN').textContent=`${st.id} · ${st.name}`;
  $('srS').innerHTML=win?st.stars.map((g,k)=>`<div class="${res.rw.met[k]?'on':''}"><span class="mg">${GEM_SVG}</span><span>${goalText(g)}</span></div>`).join(''):'';
  $('srS').style.display=win?'':'none';
  $('srT').innerHTML=`<span>time <b>${fmt(res.time)}</b></span><span>kills <b>${res.kills}</b></span>`;
  $('srG').innerHTML=res.gain?`<b>${shardsHTML(res.gain)}</b><small>${res.rw.parts.map(p=>`${p[0]} +${p[1]}`).join(' · ')}</small>`:'';
  $('srG').style.display=res.gain?'':'none';
  const retry=()=>storyPlay(st.id,false),stages=()=>SCR.go('story');
  SS.act=win&&nx&&isOpen(i+1)?{a:['next stage',()=>storyPlay(nx.id,true)],b:['retry',retry]}:win?{a:['stages',stages],b:['retry',retry]}:{a:['retry',retry],b:['stages',stages]};
  $('srA').textContent=SS.act.a[0];$('srB').textContent=SS.act.b[0];
  SCR.go('sres');
  if(win){hero.play('jump2');setTimeout(()=>{if(UI.scr==='sres')hero.play('idle3')},1300)}else hero.play('idle2');
  if(win)$('srS').querySelectorAll('div.on .mg').forEach((m,k)=>m.animate([{transform:'scale(0)'},{transform:'scale(1.25)',offset:.7},{transform:'scale(1)'}],{duration:420,delay:300+k*160,easing:'cubic-bezier(.2,.8,.2,1)',fill:'backwards'}));
}
$('srA').onclick=()=>SS.act&&SS.act.a[1]();
$('srB').onclick=()=>SS.act&&SS.act.b[1]();
$('srL').onclick=()=>{menuHero();SCR.go('lobby')};

/* ---- dialogue: runs in menu state (G.title) with the 3D chibis as speakers; tap / Enter advances, skip ends ---- */
Object.assign(PALS,{hollow:['#a8adb4','#3d4148','#c3c7cc','#4a4f57']});
const DL={on:false,sc:null,id:null,i:-1,n:0,ty:0,res:null,npc:{},spk:null,animT:0};
function npcChibi(k){
  if(DL.npc[k])return DL.npc[k];
  const c=buildGemChibi({palette:CAST[k].pal,joints:true});c.g.visible=false;scene.add(c.g);
  const ms=[];c.g.traverse(o=>{if(o.isMesh&&o.material.isShaderMaterial){o.castShadow=true;ms.push(o)}});ms.forEach(o=>addHull(o,.1,OL_BLACK));
  return DL.npc[k]=c;
}
const actorOf=k=>k==='sword'?hero:k==='bow'?hero2:npcChibi(k);
function playDialogue(id){
  const sc=STORY_DLG[id];if(!sc)return Promise.resolve();
  return new Promise(res=>{
    Object.assign(DL,{on:true,sc,id,i:-1,n:0,ty:0,res,spk:null,animT:0});
    battleWarden.show(false);hero.setPalette(skinOf('sword'));hero2.setPalette(skinOf('bow'));setWeapon('sword');setKnight(true);setScout(false);
    sword.visible=bow.visible=false;backSword.visible=true;backBow.visible=false;
    hero.g.visible=hero2.g.visible=false;for(const k in DL.npc)DL.npc[k].g.visible=false;
    sc.cast.forEach(k=>{const a=actorOf(k);a.g.visible=true;a.g.scale.setScalar(1);a.play('idle')});
    G.pk=.3;cinBars(true);SCR.go('dlg');
    $('dlg').animate([{opacity:0},{opacity:1}],{duration:300});
    dlgNext();
  });
}
function dlgNext(){
  if(!DL.on)return;const L=DL.sc.lines;
  if(DL.i>=0&&DL.n<L[DL.i].text.length){DL.n=L[DL.i].text.length;dlgText();return}
  DL.i++;if(DL.i>=L.length){dlgEnd();return}
  const l=L[DL.i],c=CAST[l.who],pal=PALS[c.pal||skinOf(l.who)];
  DL.n=0;DL.ty=0;DL.spk=l.who;
  $('dlN').textContent=c.name;$('dlN').style.setProperty('--nc',pal[0]);dlgText();
  const a=actorOf(l.who);a.play(l.anim||'idle');DL.animT=l.anim?1.6:0;
  $('dlN').animate([{transform:'translateY(-50%) scale(.85)'},{transform:'translateY(-50%) scale(1)'}],{duration:220,easing:'cubic-bezier(.2,.8,.2,1.4)'});
}
/* typed text keeps its full size: the rest of the line is laid out but hidden, so the card never jumps */
function dlgText(){const t=DL.sc.lines[DL.i].text;$('dlT').innerHTML=escH(t.slice(0,DL.n))+'<span>'+escH(t.slice(DL.n))+'</span>';$('dlg').classList.toggle('typing',DL.n<t.length)}
function dlgEnd(){
  if(!DL.on)return;DL.on=false;SV.s.story.seen[DL.id]=1;persist();cinBars(false);
  for(const k in DL.npc)DL.npc[k].g.visible=false;
  pickCleanup();menuHero();$('dlg').style.display='none';
  const r=DL.res;DL.res=null;if(r)r();
}
function dlgTick(raw,t){
  if(!DL.on)return;
  const L=DL.sc.lines[DL.i];
  if(L&&DL.n<L.text.length){DL.ty+=raw*48;const n=Math.min(L.text.length,Math.floor(DL.ty));if(n!==DL.n){DL.n=n;dlgText()}}
  if(DL.animT>0){DL.animT-=raw;if(DL.animT<=0)actorOf(DL.spk).play('idle')}
  /* cast stands in a row just in front of the camera target, framed between the top bar and the dialogue card */
  const cast=DL.sc.cast,n=cast.length,gap=n>2?2.4:3.2,rx=Math.cos(YAW),rz=-Math.sin(YAW),bx=Math.sin(YAW)*.3,bz=Math.cos(YAW)*.3,sj=cast.indexOf(DL.spk);
  cast.forEach((k,j)=>{
    const a=actorOf(k),o=(j-(n-1)/2)*gap,on=k===DL.spk,kk=1-Math.exp(-10*raw);
    a.g.position.set(P.x+rx*o+bx,0,P.z+rz*o+bz);
    const turn=sj<0||on?0:(sj>j?.45:-.45);
    a.g.rotation.y=angLerp(a.g.rotation.y,YAW+turn+(on?Math.sin(t*1.3)*.08:0),1-Math.exp(-6*raw));
    a.g.scale.setScalar(a.g.scale.x+((on?1.1:.95)-a.g.scale.x)*kk);
    a.update(raw);
  });
  if(cast.includes('sword')){const ar=armR.rotation,er=elR.rotation;armL.rotation.set(ar.x,-ar.y,-ar.z);elL.rotation.set(er.x,-er.y,-er.z);armR.rotation.set(0,0,armR.userData.s*.1);elR.rotation.set(-.12,0,0)}
}
$('dlg').addEventListener('click',()=>dlgNext());
$('dlSkip').addEventListener('click',e=>{e.stopPropagation();dlgEnd()});
/* Character select keeps the lineup in the same order as the controls. */
const PICK_HEROES=[['bram',hero6],['sword',hero],['koa',hero8],['sable',hero7],['bow',hero2],['iris',hero9],['veya',hero4],['rook',hero5],['support',hero3]];
const PICK_SHORTCUTS=PICK_HEROES.map(q=>q[0]);
const pickButtons=[...document.querySelectorAll('#cls .cl')];
const pickerLine=$('cls').querySelector('.clc');
/* the one place you choose a hero: all five stand in the arena, the match settings are one tap away */
let pickDais=null;
function ensurePickDais(){
  if(pickDais)return pickDais;
  const g=new THREE.Group(),st=new THREE.MeshStandardMaterial({color:0x6e594c,roughness:.75,flatShading:true}),
    cr=new THREE.MeshStandardMaterial({color:0xe9dfc9,roughness:.7,flatShading:true}),
    gd=new THREE.MeshStandardMaterial({color:0xf5c76b,roughness:.45,metalness:.2,emissive:0xf5c76b,emissiveIntensity:.14,flatShading:true}),
    gm=new THREE.MeshStandardMaterial({color:0x7be0f5,roughness:.35,emissive:0x5fd8f5,emissiveIntensity:.45,flatShading:true});
  const base=new THREE.Mesh(new THREE.CylinderGeometry(2.6,2.95,.34,8),st);base.position.y=-.18;
  const top=new THREE.Mesh(new THREE.CylinderGeometry(1.95,2.1,.16,8),cr);top.position.y=.04;
  const rim=new THREE.Mesh(new THREE.RingGeometry(1.55,1.8,8),new THREE.MeshBasicMaterial({color:0xf5c76b,side:THREE.DoubleSide}));
  rim.rotation.x=-Math.PI/2;rim.position.y=.13;
  g.add(base,top,rim);
  g.userData.gems=[];
  for(const[x,z]of[[-2.5,-1.5],[2.5,-1.5],[-2.8,1.1],[2.8,1.1]]){
    const col=new THREE.Mesh(new THREE.CylinderGeometry(.22,.32,1.6,6),st);col.position.set(x,.6,z);
    const cap=new THREE.Mesh(new THREE.CylinderGeometry(.28,.28,.12,6),gd);cap.position.set(x,1.45,z);
    const dia=new THREE.Mesh(new THREE.OctahedronGeometry(.26,0),gm);dia.position.set(x,1.95,z);
    g.add(col,cap,dia);g.userData.gems.push(dia);
  }
  scene.add(g);pickDais=g;return g;
}
function setPickStep(step){
  $('cls').dataset.step=step;
  $('clsTitle').innerHTML=step==='map'?'choose your <b>map</b>':'choose your <b>hero</b>';
  if(pickDais)pickDais.visible=step==='hero'&&!!G.pick;
}
function openPick(){
  battleWarden.show(false);setGear(null);
  for(const[c,h]of PICK_HEROES)h.setPalette(skinOf(c));
  setWeapon('sword');setScout(false);
  G.pick=true;G.pk=0;G.clsHot=false;G.clsDragYaw=0;G.solPreview=0;G.veyaPreview=0;G.rookPreview=0;G.kitPreview=0;G.kaelIntro=SV.s.sel.char==='sword'?2.2:0;
  G.clsArm=performance.now()+450;
  setPickStep('hero');
  pickRole('all');markCls(SV.s.sel.char);
  $('clsTitle').focus({preventScroll:true});
}
$('clNext').onclick=()=>{
  audio();sfx('spark');setPickStep('map');
  if(typeof royaleRenderSetup==='function')royaleRenderSetup();
};
$('clBack').onclick=()=>{
  if($('cls').dataset.step==='map'){audio();sfx('spark');setPickStep('hero');return}
  G.cls=SV.s.sel.char;
  SCR.go('lobby');
};
function markCls(c){
  if(G.cls!==c){G.solPreview=0;G.veyaPreview=0;G.rookPreview=0;G.kitPreview=0;G.kaelIntro=0;G.clsDragYaw=0}
  G.cls=c;
  for(const button of pickButtons){
    const active=button.dataset.c===c;
    button.classList.toggle('on',active);
    button.setAttribute('aria-current',active?'true':'false');
    if(active){
      $('clName').textContent=button.querySelector('b')?.textContent||c;
      const r=ROLE_OF[c];if($('clGem').dataset.r!==r){$('clGem').dataset.r=r;$('clGem').innerHTML=roleGem(r);$('clGem').firstChild.animate([{transform:'scale(.5) rotate(-60deg)',opacity:0},{transform:'none',opacity:1}],{duration:340,easing:'cubic-bezier(.2,.9,.3,1.3)'})}
      $('clRole').innerHTML=`${ROLES[r].name} · ${button.dataset.role||''}`;
      $('clBlurb').textContent=button.dataset.blurb||'';
    }
  }
  for(const[code,h]of PICK_HEROES)setHeroOutline(h,code===c?OL_GOLD:OL_BLACK);
}
{let drag=false,lx=0;
  $('cls').addEventListener('pointerdown',e=>{if(e.target.closest('.cl-panel,.back'))return;drag=true;lx=e.clientX;$('cls').setPointerCapture(e.pointerId)});
  $('cls').addEventListener('pointermove',e=>{if(!drag)return;G.clsDragYaw=(G.clsDragYaw||0)+(e.clientX-lx)*.012;lx=e.clientX});
  const end=()=>{drag=false};
  $('cls').addEventListener('pointerup',end);$('cls').addEventListener('pointercancel',end);
}
function pickClass(c){
  if(!G.pick)return;
  audio();sfx('spark');G.clsHot=true;G.solPreview=0;G.veyaPreview=0;G.rookPreview=0;G.kitPreview=0;
  markCls(c);SV.s.sel.char=c;persist();
}
function pickKey(e){
  const number=['Digit1','Digit2','Digit3','Digit4','Digit5','Digit6','Digit7','Digit8','Digit9'].indexOf(e.code);
  const current=PICK_HEROES.findIndex(([c])=>c===G.cls);
  const step=$('cls').dataset.step||'hero';
  if(e.code==='Escape'||e.code==='Backspace')$('clBack').click();
  else if(step==='hero'&&number>=0&&PICK_SHORTCUTS[number]){pickRole('all');pickClass(PICK_SHORTCUTS[number])}
  else if(step==='hero'&&(e.code==='ArrowLeft'||e.code==='ArrowRight')){
    e.preventDefault();
    const n=PICK_HEROES.length,stepDir=e.code==='ArrowLeft'?n-1:1;let next=(current+stepDir)%n;while(pickButtons[next].hidden)next=(next+stepDir)%n;
    G.clsHot=true;
    pickClass(PICK_HEROES[next][0]);
    pickButtons[next].focus({preventScroll:true});
  }else if((e.code==='Enter'||e.code==='Space')&&!e.target.closest?.('button')){
    e.preventDefault();
    if(step==='hero')$('clNext').click();
    else if(MP.room)$('duoGo').click();
    else startRoyale();
  }
}
/* the role filter: one gem per role. Tapping the one that is on, or "all", brings everybody back */
let pickedRole='all';
function pickRole(r){
  pickedRole=r;pickerLine.classList.toggle('few',r!=='all');for(const b of $('clF').children){const on=b.dataset.r===r;b.classList.toggle('on',on);b.setAttribute('aria-pressed',on?'true':'false')}
  for(const b of pickButtons)b.hidden=r!=='all'&&ROLE_OF[b.dataset.c]!==r;
  if(r!=='all'&&ROLE_OF[G.cls]!==r){const b=pickButtons.find(q=>!q.hidden);if(b)pickClass(b.dataset.c)}}
$('clF').innerHTML='<button type="button" data-r="all" class="on" aria-pressed="true"><span>all</span></button>'+Object.keys(ROLES).map(r=>`<button type="button" data-r="${r}" aria-pressed="false" aria-label="${ROLES[r].name}" title="${ROLES[r].name}">${roleGem(r)}<span>${ROLES[r].name}</span></button>`).join('');
$('clF').addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;audio();sfx('spark');pickRole(b.dataset.r===pickedRole?'all':b.dataset.r)});
/* what the two of them show off when you tap them: [pose, seconds, second it lands] */
const KIT_SHOW={koa:[[{k:'jab',n:0},.37,.14],[{k:'jab',n:1},.37,.14],[{k:'jab',n:2},.46,.16],[{k:'breach',low:1},.62,.07]],iris:[[{k:'salvo'},.68,.16],[{k:'kickshot'},.58,.16]],bram:[[{k:'maul',n:0},.6,.27],[{k:'maul',n:2},.8,.37]],sable:[[{k:'fang',n:0},.34,.1],[{k:'fang',n:1},.34,.1],[{k:'step'},.56,.2]]};
function kitShow(c,h,acting,raw,t){
  const pose=KI[c]?(h,s)=>kiPose(h,s,c):c==='bram'?bramPose:sablePose,L=KIT_SHOW[c],was=G.kitPreview||0;let s={k:'idle',clock:t};
  if(acting){G.kitPreview=was+raw;let q=0;for(const[p,len,at]of L){if(was<q+len){s={...p,t:was-q,clock:t};if(was<q+at&&G.kitPreview>=q+at){const g=h.g.position;sfx(c==='koa'?(p.k==='breach'?'koBreach':p.n===2?'koBreak':'koJab'):c==='iris'?(p.k==='salvo'?'irPair':'irKick'):c==='bram'?(p.n===2?'bmSlam':'bmSwing'):p.k==='step'?'sbStab':'sbFang');if(c==='koa'&&p.k==='breach')koSplash(g.x,g.z,1.5,1.7,9,.55);if(p.n===2||p.k==='step'||p.k==='kickshot'||p.k==='breach')ringFx(g.x,g.z,KI[c]?KI[c].color:c==='bram'?0x8fb6ff:0xff3b5f,.3,2.7,.45,.9)}break}q+=len}}
  h.parts.spine.rotation.set(0,0,0);h.parts.neck.rotation.set(0,0,0);h.parts.hips.rotation.set(0,0,0);pose(h,s)}
for(const button of pickButtons){
  const c=button.dataset.c;
  button.onclick=()=>pickClass(c);
}
function pickDistance(){return Math.max(12.8,10.2*VH()/VW())}
function tickPicker(raw,t){
  tickFx(raw);
  G.pk=Math.min(1,G.pk+raw/.45);
  G.kaelIntro=Math.max(0,G.kaelIntro-raw);
  const portrait=VH()>VW();
  const half=pickDistance()*Math.tan(Math.PI/12)*VW()/VH();
  const rx=Math.cos(YAW),rz=-Math.sin(YAW);
  const mapStep=$('cls').dataset.step==='map';
  const dais=ensurePickDais();dais.visible=!mapStep;
  for(const [index,[c,h]] of PICK_HEROES.entries()){
    const selected=!mapStep&&G.cls===c,acting=selected&&(G.clsHot||(c==='sword'&&G.kaelIntro>0));
    h.g.visible=selected;
    if(!selected)continue;
    const compact=!portrait&&VW()<=900;
    const slide=portrait?0:-half*(compact?.16:.14);
    const forward=portrait?1.45:1.65;
    const yOff=portrait?1.18:0;
    const px=P.x+rx*slide+Math.sin(YAW)*forward,pz=P.z+rz*slide+Math.cos(YAW)*forward;
    h.g.position.set(px,yOff+.12,pz);
    dais.position.set(px,yOff,pz);dais.rotation.y=YAW;
    for(const dg of dais.userData.gems){dg.position.y=1.95+Math.sin(t*2)*0.12;dg.rotation.y=t*0.9}
    h.g.scale.setScalar((.88+.12*PKE())*(portrait?1.06:compact?1:1.18));
    const baseAngle=c==='bow'?(acting?-Math.PI/2:0):0;
    h.g.rotation.y=angLerp(h.g.rotation.y,YAW+baseAngle+(G.clsDragYaw||0)+Math.sin(t*1.1)*.12,1-Math.exp(-10*raw));
    h.update(raw);
    if(c==='support'){
      const previous=G.solPreview;
      if(acting)G.solPreview=Math.min(WARDEN_PLANT_TIME,previous+raw);
      if(acting&&previous<WARDEN_PLANT_TIME){
        pickWarden.plant(G.solPreview,t);
        if(previous<WARDEN_HIT&&G.solPreview>=WARDEN_HIT){
          ringFx(h.g.position.x,h.g.position.z,0xb594fa,.3,2.7,.45,.9);
          sfx('slam');
        }
      }else pickWarden.pose(t);
    }else if(c==='veya'){
      const {arms,elbows,spine,air}=h.parts,prev=G.veyaPreview||0;
      if(acting)G.veyaPreview=Math.min(1.3,prev+raw);
      if(acting&&prev<1.3){
        const k=G.veyaPreview,lift=Math.sin(Math.PI*clamp(k/1.15));
        air.position.y=.22*lift;
        arms[1].rotation.set(-.5-1.9*lift,0,.22+.3*lift);elbows[1].rotation.set(-.45,0,0);
        arms[0].rotation.set(-.9*lift,0,-.45*lift);elbows[0].rotation.set(-.45,0,0);
        spine.rotation.set(-.14*lift,Math.sin(k*5)*.2,0);
        if(prev<.45&&k>=.45){
          ringFx(h.g.position.x,h.g.position.z,0x92fba5,.25,2.5,.45,.88);
          ringFx(h.g.position.x,h.g.position.z,0xff65a6,.15,1.8,.35,.8);
          sfx('root');
        }
      }else{
        air.position.y=0;
        arms[1].rotation.set(-.45,0,.18);elbows[1].rotation.set(-.55,0,0);
      }
    }else if(KIT_SHOW[c])kitShow(c,h,acting,raw,t);
    else if(c==='rook'){
      const {arms,elbows,spine,hips}=h.parts,prev=G.rookPreview||0;
      if(acting)G.rookPreview=Math.min(1.25,prev+raw);
      if(acting&&prev<1.25){
        const k=G.rookPreview,charge=clamp(k/.42),open=k>=.42?easeOut(clamp((k-.42)/.28)):0,fade=1-clamp((k-.9)/.35);
        const w=charge*(1-open);
        hips.position.y=HIPY-.14*w;
        spine.rotation.set(.2*w-.18*open*fade,0,0);
        arms[0].rotation.set(-1.35*w-.55*open*fade,0,.45*w-1.2*open*fade);elbows[0].rotation.set(-.85*w-.3*open*fade,0,0);
        arms[1].rotation.set(-1.35*w-.55*open*fade,0,-.45*w+1.2*open*fade);elbows[1].rotation.set(-.85*w-.3*open*fade,0,0);
        if(prev<.42&&k>=.42){
          ringFx(h.g.position.x,h.g.position.z,0x94faff,.25,2.5,.4,.9);
          ringFx(h.g.position.x,h.g.position.z,0xffcf54,.15,1.7,.3,.85);
          sfx('spark');
        }
      }else{
        arms[1].rotation.set(-.58,0,.18);elbows[1].rotation.set(-.72,0,0);
        arms[0].rotation.set(-.68,0,-.18);elbows[0].rotation.set(-.72,0,0);
      }
    }else pickPose(h,c,acting,t);
  }
  bow.visible=false;
}
let meWas=null,meSel=null;
function toggleMe(){$('me').classList.contains('on')?closeMe():openMe()}
function openMe(){if(G.title||!P.alive||$('lvl').style.display==='grid'||$('pause').style.display==='grid')return;meWas=G.paused;G.paused=true;keys.clear();joy.x=joy.y=0;meSel=null;$('me').classList.add('on');renderMe()}
function closeMe(){if(!$('me').classList.contains('on'))return;$('me').classList.remove('on');G.paused=!!meWas;meWas=null}
function renderMe(){const w=P.weapon,W=WEAP[w],atk=Math.round(W.dmg*ATKM()*(1+.2*U.dmg)),aps=(1+.15*U.speed)*(P.buff&&P.buff.type==='haste'?1.4:1)/(W.len+W.cd),cc=Math.min(100,U.crit*10);
  const row=(a,b)=>`<span>${a}</span><b>${b}</b>`,ico=k=>`<svg viewBox="0 0 24 24">${ACI[k]||SKI[k]||''}</svg>`;
  const st=[];if(P.burn>0)st.push('burning');if(P.chill>0)st.push('slowed');if(P.venom>0)st.push((P.venomN||0)>=3?'withered':'venom ×'+(P.venomN||1));if(P.shock>0)st.push('shocked');if(P.cond>0)st.push('conductive');if(P.buff)st.push(BUFFS[P.buff.type][0]+' '+Math.ceil(P.buff.t)+'s');if(P.shield>0)st.push('shield ×'+P.shield);
  const learned=Object.keys(U).filter(k=>U[k]&&UPS[k]&&UPS[k][4]),loose=learned.filter(k=>!P.slots.includes(k)),passive=Object.keys(U).filter(k=>U[k]&&UPS[k]&&!UPS[k][4]);
  $('me').querySelector('h2').innerHTML=`${w==='sword'?'swordsman':'archer'} <b>lv ${P.lv}</b>`;
  $('meB').innerHTML=`<section><h3>stats</h3><div class="sg">${row('attack',atk)}${row('skill power','×'+(SKM()).toFixed(1))}${row('attacks per second',aps.toFixed(1))}${row('crit',cc+'% · ×'+(2+.25*U.critd).toFixed(2))}${row('range',rangeOf().toFixed(1)+' m')}${w==='bow'?row('arrows per shot',1+U.multi)+row('pierce',U.pierce):''}${row('move speed',moveSP().toFixed(1)+' m/s')}${row('roll',(Math.max(12,moveSP()*1.7)*.34).toFixed(1)+' m · '+(.95*Math.pow(.7,U.roll)).toFixed(2)+'s')}${row('max hp',P.max)}${row('skill cooldown','−'+Math.round((1-CDM())*100)+'%')}${row('ultimate charge','+'+25*U.nova+'%')}</div></section>
  <section><h3>status</h3><div class="bag">${st.length?st.map(x=>`<span>${x}</span>`).join(''):'<span>nothing on you</span>'}</div></section>
  <section><h3>skill slots</h3><div class="sl">${Array.from({length:SLOTS},(_,i)=>{const k=P.slots[i];return k?`<button data-slot="${i}" class="${meSel?'':''}"><kbd>${KEYS[i]}</kbd>${ico(k)}${UPS[k][0]} ${U[k]}</button>`:`<button data-slot="${i}" class="empty"><kbd>${KEYS[i]}</kbd>empty</button>`}).join('')}</div>
  ${loose.length?`<p class="hint">${meSel?'now tap a slot to put '+UPS[meSel][0]+' there':'tap a skill, then a slot, to equip it'}</p><div class="bag" style="margin-top:8px">${loose.map(k=>`<button data-loose="${k}" class="${meSel===k?'sel':''}">${ico(k)}${UPS[k][0]} ${U[k]}</button>`).join('')}</div>`:''}</section>
  ${passive.length?`<section><h3>upgrades</h3><div class="bag">${passive.map(k=>`<span>${UPS[k][0]}${U[k]>1?' ×'+U[k]:''}</span>`).join('')}</div></section>`:''}`}
$('meB').addEventListener('click',e=>{const l=e.target.closest('[data-loose]'),sl=e.target.closest('[data-slot]');
  if(l){meSel=meSel===l.dataset.loose?null:l.dataset.loose;if(meSel&&P.slots.length<SLOTS){P.slots.push(meSel);meSel=null;renderActs()}renderMe();return}
  if(sl&&meSel){P.slots[+sl.dataset.slot]=meSel;meSel=null;renderActs();renderMe()}});
$('meX').onclick=closeMe;$('stB').addEventListener('pointerdown',e=>{e.preventDefault();toggleMe()});
function togglePause(){if(G.title||!P.alive&&!MP.on||G.mode==='royale'&&BR.over||$('lvl').style.display==='grid')return;closeMe();const on=$('pause').style.display!=='grid';$('pause').querySelector('h2').textContent=MP.on?'menu':'paused';$('pause').style.display=on?'grid':'none';G.paused=on&&!MP.on;keys.clear();joy.x=joy.y=0}
$('pz').addEventListener('pointerdown',e=>{e.preventDefault();togglePause()});$('resume').onclick=togglePause;$('restart').onclick=()=>{if(G.mode==='story'){storyRetry();return}survQuit();reset()};$('toTitle').onclick=()=>{survQuit();toLobby()};


/* ---- missions, upper left: the stage's three stars, live. Lit = on track or done, red = lost for this run. No monster counts (Charlie). ---- */
let goalsEl=null,goalsKey='';
function goalsTick(){
  const on=G.mode==='story'&&!G.title&&P.alive&&SS.st&&!(typeof VIC!=='undefined'&&VIC.on);
  if(!on){if(goalsEl)goalsEl.style.display='none';return}
  if(!goalsEl){goalsEl=document.createElement('ul');goalsEl.id='goals';$('stage').appendChild(goalsEl)}
  const st=SS.st,key=st.id+':'+G.runId;if(key!==goalsKey){goalsKey=key;goalsEl.innerHTML=st.stars.map(()=>`<li><i>${STAR_SVG(false)}</i><span></span><em></em></li>`).join('')}
  goalsEl.style.display='flex';
  st.stars.forEach((g,k)=>{const li=goalsEl.children[k];if(!li)return;let state='todo',label=goalText(g),note='';
    if(g.k==='clear'){label='defeat every monster';if(SS.end)state='ok'}
    else if(g.k==='hp'){const h=P.hp/P.max;state=h>=g.v?'ok':'bad';note=Math.round(h*100)+'%'}
    else if(g.k==='time'){const left=g.v-G.time;state=left>=0?'ok':'bad';note=left>=0?fmt(Math.ceil(left)):'over'}
    li.lastElementChild.textContent=note;li.children[1].textContent=label;
    if(li.dataset.s!==state){if(li.dataset.s)li.animate([{scale:1.12,filter:'brightness(1.8)'},{scale:1,filter:'brightness(1)'}],{duration:420,easing:'cubic-bezier(.2,.8,.2,1.4)'});li.dataset.s=state}});
}
setInterval(goalsTick,200);
