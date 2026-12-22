'use strict';
// ================= game state =================
const G={time:0,kills:0,wave:1,spawnT:.6,best:0};let shake=0;
const fmt=s=>`${Math.floor(s/60)}:${String(Math.floor(s%60)).padStart(2,'0')}`;
function toast(h){const t=$('toast');t.innerHTML=h;t.getAnimations().forEach(a=>a.cancel());t.animate([{opacity:0,transform:'translateY(16px)'},{opacity:1,transform:'none',offset:.15},{opacity:1,offset:.75},{opacity:0}],{duration:1800,easing:'ease-out'})}
function reset(quiet){
  for(const e of enemies){scene.remove(e.g);if(e.ring)scene.remove(e.ring);if(e.slamRing)scene.remove(e.slamRing);if(e.line)scene.remove(e.line);if(e.tele)scene.remove(e.tele.g)}
  for(const a of arrows)scene.remove(a.m);for(const f of fx){scene.remove(f.m);if(f.kind==='solPlus')f.mat.dispose()}for(const s of shards)scene.remove(s.m);bclear();for(const d of drops)scene.remove(d.m);for(const n of nums)n.el.remove();for(const p of eproj)scene.remove(p.m);for(const h of hazards)if(h.m)scene.remove(h.m);for(const f of falls)scene.remove(f.m);for(const o of xpOrbs)scene.remove(o.m);xpOrbs=[];
  storms=[];enemies=[];arrows=[];fx=[];shards=[];nums=[];drops=[];eproj=[];hazards=[];falls=[];for(const k in U)U[k]=0;for(const m of orbitM)scene.remove(m);orbitM=[];for(const t2 of turrets)scene.remove(t2.m);turrets=[];Object.assign(SKT,{bolt:1,pulse:2,meteor:3,turret:2,oa:0});
  Object.assign(P,{qk:null,lock:null,x:0,z:0,vx:0,vz:0,kx:0,kz:0,hp:100,inv:0,hurtT:0,alive:true,deadT:0,cd:.4,atkT:-1,tgt:null,roll:0,rollCD:0,burn:0,chill:0,combo:0,comboT:0,max:100,lv:1,xp:0,need:7,charge:0,swings:0,spinT:0,novaT:0,rollMax:.95,stormT:0,stormN:0,stormAcc:0,slots:[],acd:{},acdMax:{},dashT:0,whirlT:0,quakeT:0,dHit:new Set(),buff:null,shield:0,xT:0,mv:null});renderActs();
  Object.assign(G,{runId:Date.now(),waveT:0,wq:waveQuota(1),wl:waveQuota(1),wsp:0,wnext:null,wGo:0,time:0,kills:0,wave:1,spawnT:.6,best:0,paused:false,lvOpen:0,pendingLv:0,boss:null,bossIntro:null,dmg:0,slowmo:0,title:false,event:null,demo:false,noAttack:false});applyEvolve(1,true);$('pause').style.display='none';hpGhost=100;$('boss').style.display='none';$('lvl').style.display='none';renderXp();hero.play('idle');$('over').style.display='none';renderHp();showCombo();placeRocks(!G.keepRocks);G.keepRocks=false;if(quiet)return;toast('wave <b>1</b>');sfx('wave');
  if(G.mode!=='story')ELS.forEach((el,i)=>{const a=i/3*Math.PI*2+.5;spawnEnemy('shard',Math.cos(a)*11,Math.sin(a)*11,el)});
}
$('again').onclick=()=>reset();
// hero pick poses. swordsman: draws the sword off his back, carves an X at the screen, sheathes it again. archer: side-on, nocks an arrow, pulls the string to the cheek, looses it
// lower body for the pick poses, mirrors poseOn(): [hy,hd,l0,l1,k0,k1,w,y,sx,sy,step]
function lowerBody(h,[hy,hd,l0,l1,k0,k1,w,y,sx,sy,st],sg){const{hips,legs,knees,air,spine,neck}=h.parts;hips.rotation.set(0,hy*sg,0);hips.position.y=HIPY-hd;
  legs[0].rotation.set(l0,-hy*sg*.8,-w);legs[1].rotation.set(l1,-hy*sg*.8,w);knees[0].rotation.x=k0;knees[1].rotation.x=k1;air.position.y=y;spine.rotation.x=sx;spine.rotation.y=sy*sg;neck.rotation.set(-sx*.5,-(sy+hy)*sg*.6,0);
  if(st){h.g.position.x+=Math.sin(h.g.rotation.y)*st;h.g.position.z+=Math.cos(h.g.rotation.y)*st}}
const kfLerp=(K,u)=>{let i=0;while(i<K.length-2&&u>K[i+1][0])i++;const[a0,A]=K[i],[a1,B]=K[i+1],k=ease(clamp((u-a0)/((a1-a0)||1)));return A.map((v,j)=>v+(B[j]-v)*k)};
function pickPose(h,c,on,t,previewTime){if(on&&PK.onc!==c){PK.onc=c;PK.t0=t;PK.x1=PK.x2=PK.x3=PK.shot=PK.hitS=PK.drawS=false;PK.ik=null}else if(!on&&PK.onc===c)PK.onc=null;const tt=t-(PK.t0||0);const{arms,elbows,spine,neck}=h.parts,[aL,aR]=arms,[eL,eR]=elbows,sr=sword.userData.r,sg=aR.userData.s>0?1:-1,xf=$('xF');
  if(c==='sword'){sword.rotation.set(0,0,0);
    if(!on){sword.visible=false;backSword.visible=true;xf.style.display='none';return}
    const u=G.ppU!=null?G.ppU:tt%3.4,inHand=u>.35&&u<1.85;sword.visible=inHand;backSword.visible=!inHand;
    if(u<2.2){const K=[[0,[-.2,.15,-.3]],[.3,[-2.9,.2,-1.7]],[.45,[-.3,2.3,-.2]],[.6,[-.7,-.6,-.1]],[.75,[-2.7,-.5,-.2]],[.9,[-.6,1.1,-.1]],[1.5,[-.8,.9,-.3]],[1.85,[-2.9,.2,-1.7]],[2.2,[-.2,.15,-.3]]],[ax,az,ex]=kfLerp(K,u);
      aR.rotation.set(ax,0,az*sg);eR.rotation.set(ex,0,0);sr.rotation.set(Math.PI,0,0);
      // whole body, same pose language as the in-game X slash: crouch wind-up, front-foot lunge into cut 1, hop, airborne cut 2, heavy landing
      const B=[[0,[0,0,0,0,0,0,0,0,0,0,0]],[.3,[0,.22,-.45,.2,1,.8,0,0,.35,.3,0]],[.5,[-.35,.1,-.5,.3,.55,.2,0,0,.22,-.5,.12]],[.65,[0,0,-.6,.2,.9,.4,0,.55,.1,.3,.12]],
        [.8,[.2,0,-.7,-.7,1.2,1.2,0,.5,.35,-.45,.2]],[1.0,[0,.32,-.6,.3,1.3,1.1,.2,0,.55,.3,.25]],[1.5,[0,.1,-.2,.1,.3,.3,.05,0,.1,0,.12]],[2.2,[0,0,0,0,0,0,0,0,0,0,0]]];
      lowerBody(h,kfLerp(B,u),sg)}
    xf.style.display='none';if(u<.3)PK.x1=PK.x2=PK.x3=false;
    const px=h.g.position.x,pz=h.g.position.z,fa=h.g.rotation.y,so={x:px,z:pz,ang:fa,y:1.15,mat:PICK_M,hex:0xe8a52a,life:.42,rev:.09};
    const cx=px+Math.sin(fa)*1.3,cz=pz+Math.cos(fa)*1.3;if(!PK.x1&&u>=.5){PK.x1=true;streakFx(cx,1.2,cz,.75,5,{life:.9});sfx('swing')}
    if(!PK.x2&&u>=.8){PK.x2=true;streakFx(cx,1.2,cz,-.75,5,{life:.6});sfx('swing')}
    if(!PK.x3&&u>=.95){PK.x3=true; // finisher: ring + shards only (the two cuts already drew the X)
ringFx(px+Math.sin(fa)*.9,pz+Math.cos(fa)*.9,0xffffff,.3,2,.35,.9);
      for(let i=0;i<14;i++){const m=new THREE.Mesh(shardG,PICK_M),a2=Math.random()*Math.PI*2,sp2=rnd(2,5);m.position.set(px+Math.sin(fa)*1.4,rnd(.6,1.8),pz+Math.cos(fa)*1.4);scene.add(m);shards.push({m,vx:Math.cos(a2)*sp2,vz:Math.sin(a2)*sp2,vy:rnd(2,5),rx:rnd(-8,8),rz:rnd(-8,8),t:0,life:rnd(.5,.8)})}sfx('slam')}
    return}
  // archer
  if(!on){nock2.visible=false;flyA.visible=false;const p=string2.attributes.position;p.setXYZ(1,0,bowPts[0].y,0);p.needsUpdate=true;PK.ik=null;return}
  const u=previewTime??G.ppU??tt%2.4,draw=u<.3?0:u<1.1?ease((u-.3)/.8):u<1.6?1:0,rel=u>=1.6;
  // same fix as the in-run bow: arms reach out in front so the drawing hand and string clear the torso; the limbs flex with the draw
  aR.position.copy(arm2Home.r);aL.position.copy(arm2Home.l);{const rc=Math.min(1,.45+draw*.55)*(rel?.6:1);aR.position.z+=.5*rc;aL.position.z+=.5*rc;aR.position.x-=.22*rc*sg}
  {const fl=rel?0:draw;for(let i=0;i<limb2Pos.count;i++){const k=i*3,z=limb2Rest[k+2],bd=Math.pow(Math.min(1,Math.abs(z)/.58),2);limb2Pos.array[k+1]=limb2Rest[k+1]+fl*.19*bd}limb2Pos.needsUpdate=true;
    const sp0=string2.attributes.position;sp0.setXYZ(0,bowPts[0].x,bowPts[0].y+fl*.19,bowPts[0].z);sp0.setXYZ(2,bowPts[12].x,bowPts[12].y+fl*.19,bowPts[12].z)}
  aL.rotation.set(-1.5,0,0);eL.rotation.set(0,0,0);spine.rotation.y=.35*sg;neck.rotation.y=-.3*sg;
  // archer footwork: wide split stance, front knee soft, back knee loaded; sinks and leans back on the draw, little hop forward on the release
  {const B=[[0,[0,0,0,0,0,0,0,0,0,.35,0]],[.3,[.15,.1,-.3,.3,.3,.45,.22,0,.02,.35,0]],[1.1,[.3,.18,-.35,.35,.35,.7,.26,0,-.14,.35,0]],[1.6,[.3,.18,-.35,.35,.35,.7,.26,0,-.14,.35,0]],
    [1.68,[.05,.05,-.5,.4,.5,.3,.2,.18,.2,.2,.15]],[1.95,[.05,.12,-.3,.3,.4,.4,.2,0,.06,.3,.15]],[2.4,[0,0,0,0,0,0,0,0,0,.35,0]]];lowerBody(h,kfLerp(B,u),sg)}
  h.g.updateMatrixWorld(true);if(PK.side==null){const q=GRIP.set(0,HAND,0);eR.localToWorld(q);bow2.worldToLocal(q);PK.side=q.x>=0?1:-1}const PX=.24*PK.side*Math.min(1,draw*3+.3),tw=GRIP2.set(PX,bowPts[0].y+.06+draw*.42,0);bow2.localToWorld(tw);
  if(rel){aR.rotation.set(-1.2,0,-.6*sg);eR.rotation.set(-.2,0,0)}
  else{const prm=[[aR.rotation,'x'],[aR.rotation,'z'],[eR.rotation,'x'],[eR.rotation,'z']],err=()=>{aR.updateMatrixWorld(true);const q=GRIP.set(0,HAND+.04,0);eR.localToWorld(q);return q.distanceToSquared(tw)};
    if(PK.ik)prm.forEach(([o,k],i)=>o[k]=PK.ik[i]);let e0=err();for(const st of[.25,.1,.04])for(const[o,k]of prm)for(const d of[1,-1]){o[k]+=st*d;const e1=err();if(e1<e0)e0=e1;else o[k]-=st*d}PK.ik=prm.map(([o,k])=>o[k])}
  const sp=string2.attributes.position;
  if(!rel){const my=bowPts[0].y+.06+draw*.42;sp.setXYZ(1,PX,my,0);nock2.position.set(PX,my,0);nock2.visible=u>.15;PK.shot=false;flyA.visible=false;if(u>.3&&u<.35&&!PK.drawS){PK.drawS=true;sfx('roll')}if(u<.3)PK.drawS=false}
  else{sp.setXYZ(1,0,bowPts[0].y+Math.sin((u-1.6)*40)*.05*Math.max(0,1-(u-1.6)*4),0);nock2.visible=false;
    if(!PK.shot){PK.shot=true;sfx('bow');nock2.visible=true;nock2.updateMatrixWorld(true);flyA.position.setFromMatrixPosition(nock2.matrixWorld);flyA.quaternion.setFromRotationMatrix(nock2.matrixWorld);PK.dir=new THREE.Vector3(0,-1,0).applyQuaternion(flyA.quaternion);nock2.visible=false;PK.p0=flyA.position.clone()}
    const k=u-1.6;if(!PK.hitS&&k>.4){PK.hitS=true;sfx('arrowHit')}if(k<.1)PK.hitS=false;flyA.visible=k<.45;flyA.position.copy(PK.p0).addScaledVector(PK.dir,k*28)}
  sp.needsUpdate=true}
function startGame(){battleWarden.show(false);G.keepRocks=!!G.title; // the rocks from the hero picker stay put into the run
  setTimeout(()=>{if(!G.title)waveBanner(1)},1300);
  hero.g.visible=true;hero3.g.visible=false;hero.setPalette(skinOf(G.cls));leaveMenus();$('xF').style.display='none';flyA.visible=false;sword.userData.r.rotation.set(Math.PI/2-.5,0,0);G.pick=false;hero2.g.visible=false;hero.g.scale.setScalar(1);{const tD=camDist(),gD=(VW()<VH()?34:24)*(1+.22*(G.eagleZ||0));G.intro0=clamp(tD/gD,.3,1)}G.intro=0;document.body.classList.add('intro');setTimeout(()=>document.body.classList.remove('intro'),2200);backSword.visible=backBow.visible=false;$('title').style.display='none';$('cls').style.display='none';G.title=false;document.body.classList.remove('titling');reset();P.face=YAW;setWeapon(G.cls);P.idleT=1;sword.visible=bow.visible=false;backSword.visible=G.cls==='sword';backBow.visible=G.cls==='bow'} // start with the weapon already on the back (no flash in hand)
/* ================= menus: landing, lobby, character select, mode select =================
   G.title stays true on every menu screen, so the run code's G.title guards keep working.
   UI.scr names the screen (body[data-scr] mirrors it for CSS). G.mode is set when a run starts. */
const UI={scr:null};
const SCR_EL={landing:'title',lobby:'lobby',chars:'cls',modes:'modes',story:'story',sres:'sres',dlg:'dlg'};
let titleEnemySet=[];
function titleEnemies(on){
  for(const e of titleEnemySet){scene.remove(e.g);const i=enemies.indexOf(e);if(i>=0)enemies.splice(i,1)}titleEnemySet=[];
  if(!on)return;
  const position=new THREE.Vector3();
  for(const [type,side,depth,scale] of TITLE_ENCOUNTER){
    titlePoint(position,side,0,depth);
    spawnEnemy(type,position.x,position.z,'nature',{elite:false});
    const enemy=enemies[enemies.length-1];
    enemy.g.position.y=0;
    enemy.g.scale.setScalar(scale);
    enemy.state='idle';
    enemy.bar.visible=false;
    titleEnemySet.push(enemy);
  }
}
G.cls=SV.s.sel.char;
function skinOf(c){return c==='bow'?'cyan':c==='support'?'amethyst':'rose'}
function persist(){if(!SV.ro)writeSave(STORE,SV.s,Date.now())}
document.addEventListener('visibilitychange',()=>{if(document.hidden)persist()});
function runEnded(r){
  const b=SV.s.surv.best;
  if(r.wave>b.wave||(r.wave===b.wave&&r.kills>b.kills))SV.s.surv.best={wave:r.wave,kills:r.kills};
  SV.s.surv.runs++;
  const gain=grant(SV.s,survivalShards(r),'survival',G.runId,Date.now());
  persist();renderWallet();return gain;
}
/* short landscape stage (phones): the pick scene pulls back and lifts the heroes so the names fit under them */
function shortStage(){return VH()<=540&&VW()>VH()}
function setScr(id){UI.scr=id;if(id)document.body.dataset.scr=id;else delete document.body.dataset.scr}
/* the pick scene leaves both chibis posed: put the menu hero back */
function pickCleanup(){
  G.pick=false;G.pk=0;G.going=null;G.goOn=null;G.pickTo=null;PK.onc=null;
  for(const animation of $('cls').getAnimations())if(animation.id==='confirmHero')animation.cancel();
  hero.g.visible=true;hero2.g.visible=false;hero3.g.visible=false;hero.g.scale.setScalar(1);hero2.g.scale.setScalar(1);hero3.g.scale.setScalar(1);
  $('xF').style.display='none';flyA.visible=false;nock2.visible=false;sword.userData.r.rotation.set(Math.PI/2-.5,0,0);
}
function menuHero(){G.tCls=G.cls;battleWarden.show(G.cls==='support');hero.setPalette(skinOf(G.cls));setWeapon(G.cls==='support'?'sword':G.cls);if(G.cls==='support'){setKnight(false);sword.visible=false;backSword.visible=false}hero.play('idle3')}
/* the state half of the old showTitle: no run, menus up, the hero idles in the arena */
function enterMenus(){
  ENV.setMossGround(false);
  academySet(false);kaelMode(false);
  G.cls=SV.s.sel.char;reset(true);closeMe();if($('settings').style.display==='grid')closeSettings();
  pickCleanup();hero2.play('idle2');hero3.play('idle3');TM.g.visible=TM.chev.visible=false;bubble.visible=buffRing.visible=false;
  G.title=true;G.mode=null;document.body.classList.add('titling');G.paused=true;
  menuHero();
}
function leaveMenus(){for(const k in SCR_EL)$(SCR_EL[k]).style.display='none';titleEnemies(false);setScr(null)}
function toLobby(){enterMenus();SCR.go('lobby')}
/* screen pieces build in: rise 16px + fade, 60 ms stagger (Web Animations, so OS reduce-motion does not hide it) */
function riseIn(el){
  el.querySelectorAll('.gb,h2,.md,.back,.sn,.smD,.srN,.srS,.srT,.srG').forEach((n,i)=>n.animate([{opacity:0,translate:'0 16px'},{opacity:1,translate:'0 0'}],{duration:450,delay:i*60,easing:'cubic-bezier(.2,.8,.2,1)',fill:'backwards'}));
}
let washBusy=false;
/* menu transition, Charlie picked the sword cut: two halves close on a diagonal, a gold slash, they part */
function screenWash(next){
  if(washBusy)return;washBusy=true;
  const mk=(css,parent)=>{const d=document.createElement('div');d.style.cssText=css;parent.appendChild(d);return d};
  const l=mk('position:fixed;inset:0;z-index:95;overflow:hidden;pointer-events:none',document.body),E='cubic-bezier(.7,0,.2,1)';
  const half=clip=>mk(`position:absolute;inset:0;background:#F6EFE2;clip-path:polygon(${clip})`,l);
  const a=half('0 0,100% 0,100% 30%,0 70%'),b=half('0 70%,100% 30%,100% 100%,0 100%');
  const line=mk('position:absolute;left:-10%;top:50%;width:120%;height:4px;margin-top:-2px;background:#F5C76B;box-shadow:0 0 24px 6px #F5C76B;opacity:0',l);
  line.style.rotate=-Math.atan(innerHeight*.4/innerWidth)+'rad';
  a.animate([{translate:'0 -100%'},{translate:'0 0'}],{duration:260,easing:E,fill:'both'});
  b.animate([{translate:'0 100%'},{translate:'0 0'}],{duration:260,easing:E,fill:'both'});
  setTimeout(()=>{next();
    line.animate([{opacity:0,scale:'0 1'},{opacity:1,scale:'1 1',offset:.4},{opacity:0,scale:'1 1'}],{duration:320});
    a.animate([{translate:'0 0'},{translate:'-12% -100%'}],{duration:380,delay:180,easing:E,fill:'both'});
    b.animate([{translate:'0 0'},{translate:'12% 100%'}],{duration:380,delay:180,easing:E,fill:'both'});
    setTimeout(()=>{l.remove();washBusy=false},600)},280);
}
const SCR={
  go(id){
    for(const k in SCR_EL)if(k!==id)$(SCR_EL[k]).style.display='none';
    setScr(id);
    if(id==='landing'||titleEnemySet.length)resetTitleIntro();
    if(id==='landing'||titleEnemySet.length)titleEnemies(id==='landing');
    if(id==='landing'){battleWarden.show(false);hero.setPalette('rose');setWeapon('sword');setKnight(true);setScout(false)}else if(id==='lobby'||id==='modes')menuHero();
    const el=$(SCR_EL[id]);el.style.display='grid';
    if(id==='modes')renderModes();
    if(id==='story')renderStory();
    renderWallet();
    if(id==='lobby'||id==='modes'||id==='story'||id==='sres')riseIn(el);
    persist();
  },
  key(e){
    if(G.look)return;
    const k=e.code,go=k==='Enter'||k==='Space';
    if(go)e.preventDefault();
    if(UI.scr==='landing'){if(go)landingTap();return}
    if(UI.scr==='lobby'){if(go)$('lbPlay').click();else if(k==='KeyC')showClass();return}
    if(UI.scr==='modes'){if(go||k==='Digit1')startSurvival();else if(k==='Digit2')openStory();else if(k==='Escape'||k==='Backspace')SCR.go('lobby');return}
    if(UI.scr==='dlg'){if(go)dlgNext();else if(k==='Escape')dlgEnd();return}
    if(UI.scr==='story'){
      if(go)$('smPlay').click();
      else if(k==='ArrowLeft'||k==='ArrowRight'){const d=k==='ArrowLeft'?-1:1;let i=SS.sel+d;while(i>=0&&i<STAGES.length&&!isOpen(i))i+=d;if(isOpen(i))storySel(i)}
      else if(/^Digit[1-9]$/.test(k))storySel(+k.slice(5)-1);
      else if(k==='Escape'||k==='Backspace')SCR.go('modes');
      return}
    if(UI.scr==='sres'){if(go)$('srA').click();else if(k==='KeyR')storyPlay(SS.st.id,false);else if(k==='Escape'||k==='Backspace')$('srL').click()}
  }
};
/* Android browser tab: go fullscreen and lock landscape (the installed app is locked by the manifest; iOS has neither) */
function landscapeLock(){
  if(matchMedia('(display-mode: standalone),(display-mode: fullscreen)').matches||!/Android/i.test(navigator.userAgent))return;
  const d=document.documentElement;
  if(document.fullscreenElement||!d.requestFullscreen)return;
  d.requestFullscreen({navigationUI:'hide'}).then(()=>screen.orientation&&screen.orientation.lock&&screen.orientation.lock('landscape')).catch(()=>{});
}
function landingTap(){if(UI.scr!=='landing')return;audio();landscapeLock();screenWash(()=>SCR.go('lobby'))}
$('title').addEventListener('click',landingTap);
$('play').animate([{opacity:1,transform:'scale(1)'},{opacity:.55,transform:'scale(.96)'},{opacity:1,transform:'scale(1)'}],{duration:1600,iterations:Infinity});
$('lbPlay').onclick=()=>{audio();screenWash(()=>SCR.go('modes'))}; /* all heroes are playable (swap in the run): no picker on the way in */
$('lbChar').onclick=()=>{audio();screenWash(()=>showClass('lobby'))};
$('lbSet').onclick=()=>{audio();openSettings()};
$('toLobby').onclick=()=>toLobby();
/* mode select: survival = the endless arena, story = locked until chapter 1 ships */
document.querySelectorAll('#modes .mg').forEach(m=>{m.innerHTML=GEM_SVG});
function renderModes(){
  const b={...SV.s.surv.best};
  try{const l=JSON.parse(localStorage.getItem('gemArenaBest')||'null');if(l&&(l.wave>b.wave||(l.wave===b.wave&&l.kills>b.kills))){b.wave=l.wave;b.kills=l.kills}}catch(e){}
  {const n=STAGES.filter(x=>doneOf(x.id)&&doneOf(x.id).n).length;$('mdProg').textContent=`chapter ${CHAPTER.n} · ${n}/${STAGES.length}`}
  $('mdBest').textContent=b.wave?`best wave ${b.wave} · ${b.kills} kills`:'no runs yet';
}
function startSurvival(){if(UI.scr!=='modes')return;academySet(false);kaelMode(false);audio();G.mode='survival';persist();startGame()}
$('mdSurv').onclick=startSurvival;
$('mdStory').onclick=()=>screenWash(()=>openStory());
$('mdBack').onclick=()=>SCR.go('lobby');
