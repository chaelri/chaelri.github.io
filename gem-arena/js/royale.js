'use strict';
/* ================= solo royale: the match =================
   One hero, no switching. Loot the academy courtyard, hide in the bushes, stay inside the zone, be the last hero standing.
   royale-map.js = courtyard, bushes, zone look, walls, paths · royale-bots.js = rivals · this file = loot, zone, rules, HUD, setup screen.
   The rest of the game talks to it through the royale*() functions at the bottom. */
const BR_LOOT={
  armor:{name:'shield',v:[0,40,70,110],perk:'grows back'},
  power:{name:'damage',v:[1,1.2,1.4,1.65],perk:'knockouts heal you'},
  visor:{name:'sight',v:[2.4,3.8,5.2,7],perk:'rivals nearby show on the map'},
  boots:{name:'speed',v:[1,1.1,1.2,1.32],perk:'roll twice as often'},
  medkit:{name:'heal'},
  ult:{name:'ultimate'},
};
const BR_GEAR=['armor','power','visor','boots'];
/* each pickup introduces itself: what it just did, in plain words */
const brFx=(k,t)=>k==='armor'?'blocks the next '+BR_LOOT.armor.v[t]+' damage':k==='power'?'you hit '+Math.round((BR_LOOT.power.v[t]-1)*100)+'% harder':k==='visor'?'see farther, even into bushes':k==='boots'?'you run '+Math.round((BR_LOOT.boots.v[t]-1)*100)+'% faster':k==='medkit'?'health back':'ultimate charged 40%';
function brPick(k,t,say){const lv=BR_GEAR.includes(k);brPickSay(brItem(k,t),BR_LOOT[k].name+(lv?' '+'I'.repeat(t):''),(say||brFx(k,t))+(lv&&t===3?', '+BR_LOOT[k].perk:''))}
function brPickSay(icon,name,say){const el=$('brPick');el.innerHTML=`${icon}<span><b>${name}</b>${say}</span>`;
  el.getAnimations().forEach(a=>a.cancel());el.animate([{opacity:0,translate:'0 8px'},{opacity:1,translate:'0 0',offset:.08},{opacity:1,translate:'0 0',offset:.85},{opacity:0,translate:'0 0'}],{duration:2200})}
/* gem facet colours, light to dark: the same five steps the skill buttons use */
const BR_TIER=[['#f4ead6','#d8c9ab','#a8967a','#7d6b54','#51432f'],['#d9ffe9','#9af0c2','#4fd08f','#1f9a5e','#0f5c38'],['#dff3ff','#a3dcff','#4fb8f5','#1d7ec2','#0d4a7a'],['#f3e2ff','#d7b0ff','#b07af2','#7f3fd0','#4c1f8a']];
const BR_HEAL=['#ffe0ea','#ffb0c6','#f76d93','#cf2f5f','#861638'],BR_GOLD=['#fff3cc','#fde08a','#f5c76b','#d39a2a','#8a5a08'];
/* wait, then shrink to r. Each circle lands somewhere inside the last one. */
const BR_PHASES=[{wait:24,shrink:20,r:29,dmg:3},{wait:16,shrink:16,r:17,dmg:5},{wait:12,shrink:13,r:8,dmg:8},{wait:8,shrink:11,r:3.5,dmg:12},{wait:6,shrink:9,r:.01,dmg:18}];

/* the three standard matches: heroes on the map, and a slower first zone so there is time to look around. Measured (tests/steps/sizes.js): the first
   fight comes after about 20 seconds and a match lasts a little over two minutes in all three. "custom" is yours: map, sides, how many */
const BR_STD={solo:{foes:7,size:1},duos:{teams:4,size:2},trios:{teams:3,size:3}},BR_PACE={std:[40,24,20],own:[24,20,16]};
const brQuick=()=>!MP.room&&!MP.on&&!!BR_STD[BR.queue],brHeads=q=>{const s=BR_STD[q];return s.size*(1+(s.teams||s.foes))};
const BR={queue:'solo',foes:7,mates:[],lineup:null,nextMap:null,type:'solo',teams:3,pick:'mix',on:false,over:false,hold:0,auto:false,guards:true,roster:{sword:1,bow:1,support:1,veya:1,rook:1,bram:1,sable:1,koa:1,iris:1,kiln:1,vex:1,lumi:1},bots:[],loot:[],pops:[],shots:[],teles:[],feed:[],gear:{armor:0,power:0,visor:0,boots:0},
  me:null,total:0,kills:0,looted:0,lastBy:null,rootT:0,stunT:0,zoom:1,look:{x:0,z:0},storm:{x:0,z:0,r:BR_START_R,nx:0,nz:0,nr:29,phase:0,t:24,closing:false,tick:0},mapT:0,won:false,endT:0};
let brSave={games:0,wins:0,best:0,kills:0};
try{const s=JSON.parse(STORE.getItem('gemArenaRoyale')||'{}');Object.assign(brSave,s.stats);if(s.roster)for(const k of BR_KEYS)if(k in s.roster)BR.roster[k]=clamp(s.roster[k]|0,0,8);if('guards'in s)BR.guards=!!s.guards;if(s.map==='mix'||BR_MAPS[s.map])BR.pick=s.map;if(['duos','trios'].includes(s.type))BR.type=s.type;if(s.teams)BR.teams=clamp(s.teams|0,1,4);if(s.foes)BR.foes=clamp(s.foes|0,1,11);if(s.queue==='custom'||BR_STD[s.queue])BR.queue=s.queue}catch(e){}
const brStore=()=>{if(MP.room){duoSet();return}try{STORE.setItem('gemArenaRoyale',JSON.stringify({stats:brSave,roster:BR.roster,guards:BR.guards,map:BR.pick,type:BR.type,teams:BR.teams,foes:BR.foes,queue:BR.queue}))}catch(e){}};

function brMakeMe(){
  return Object.assign({isMe:true,cls:G.cls,gear:BR.gear,name:'you',get x(){return P.x},get z(){return P.z},get vx(){return P.vx},get vz(){return P.vz},get face(){return P.face},get hp(){return P.hp},get max(){return P.max},get guard(){return P.guard||0},get ult(){return P.charge},set ult(v){}},brMind())}
/* close enough to matter on screen: far-off fights make no sound or sparks */
const brNear=(x,z)=>Math.hypot(x-P.x,z-P.z)<24;


/* ---- loot: the icon itself (js/royale-icons.js) over a disc in the tier colour, inside a ring that says "walk over me" ---- */
const brGemTex={},brDiscG=new THREE.CircleGeometry(.5,32),brDiscM={},brRingG=new THREE.RingGeometry(.42,.56,28);
const brTex=cv=>{const t=new THREE.CanvasTexture(cv);t.generateMipmaps=false;t.minFilter=THREE.LinearFilter;return t},brCanvas=()=>Object.assign(document.createElement('canvas'),{width:128,height:128});
const brLootTex=(kind,c)=>brGemTex[kind+c[2]]||=brTex(brIco(brCanvas(),kind,c));
function brDisc(c){return brDiscM[c[2]]||=(()=>{const cv=brCanvas(),x=cv.getContext('2d');
  for(const[r,f]of[[64,'#1c1315'],[59.5,c[1]],[49,c[2]],[26,c[3]]]){x.beginPath();x.arc(64,64,r,0,7);x.fillStyle=f;x.fill()}
  return new THREE.MeshBasicMaterial({map:brTex(cv),transparent:true,alphaTest:.3,depthWrite:false,toneMapped:false})})()}
const brCols=(kind,tier)=>kind==='medkit'?BR_HEAL:kind==='ult'?BR_GOLD:BR_TIER[tier];
function brDrop(kind,tier,x,z,pop=false,id=0){
  if(MP.on&&!MP.host&&!id)return; /* the other phone puts things on the ground */
  if(brBad(x,z,.6)){const s=brSpot(x,z,2,.7);x=s.x;z=s.z}
  const c=brCols(kind,tier),base=.9+.08*tier,g=new THREE.Group(),gem=new THREE.Mesh(brPlaneG,new THREE.MeshBasicMaterial({map:brLootTex(kind,c),transparent:true,alphaTest:.02,depthWrite:false,toneMapped:false}));
  gem.scale.setScalar(base*1.75);gem.renderOrder=3;
  const disc=new THREE.Mesh(brDiscG,brDisc(c));disc.rotation.x=-Math.PI/2;disc.scale.setScalar(base*1.5);disc.position.y=.07;
  const ring=new THREE.Mesh(brRingG,new THREE.MeshBasicMaterial({color:c[2],transparent:true,depthWrite:false,toneMapped:false}));ring.rotation.x=-Math.PI/2;ring.position.y=.09;
  g.add(disc,ring,gem);g.position.set(x,0,z);scene.add(g);const o={kind,tier,x,z,g,gem,ring,s:gem.scale.x,t:pop?0:rnd(1,6),id};BR.loot.push(o);if(MP.on&&MP.host)duoLoot(o)}
function brTake(o){scene.remove(o.g);o.gem.material.dispose();o.ring.material.dispose();o.gone=true}
function brPop(o){const m=new THREE.Mesh(brPlaneG,o.gem.material.clone());m.material.alphaTest=.01;m.position.set(o.x,o.gem.position.y,o.z);m.scale.setScalar(o.s);m.quaternion.copy(camera.quaternion);scene.add(m);BR.pops.push({m,s:o.s,t:0})} /* grabbed: the gem leaps up and fades */
function brTickPops(dt){BR.pops=BR.pops.filter(p=>{p.t+=dt;const k=Math.min(1,p.t/.42);p.m.position.y=.6+k*1.9;p.m.scale.setScalar(p.s*(1+.8*Math.sin(k*Math.PI)));p.m.material.opacity=1-k;if(k<1)return true;scene.remove(p.m);p.m.material.dispose();return false})}
function brGive(u,o){ // -> picked up?
  const k=o.kind,t=o.tier,me=u.isMe;
  if(k==='medkit'){if(u.hp>=u.max&&!me)return false;brPowerUp(u,k,1);/* you can take it at full health, so no hurt rival gets it */const n=Math.min(Math.round(u.max*.5),Math.ceil(u.max-u.hp));if(me){if(n>0){healPlayer(n);brPick(k,t)}else sfx('spark')}else{u.hp+=n;if(u.shown)popNum(u.x,3,u.z,'+'+n,'heal')}return true}
  if(k==='ult'){if(me&&P.charge>=1){sfx('spark');return true}if(u.ult>=1)return false;brPowerUp(u,k,1);if(me){P.charge=Math.min(1,P.charge+.4);brPick(k,t);sfx('levelUp')}else u.ult=Math.min(1,u.ult+.4);return true}
  /* gear you have already outgrown: you still take it, so walking over a gem always does something, but nobody needs to read about it */
  if(me&&(k==='armor'?t<=u.gear.armor&&P.guard>=BR_LOOT.armor.v[t]:t<=u.gear[k])){sfx('spark');return true}
  if(k==='armor'){const v=BR_LOOT.armor.v[t];if(t<u.gear.armor&&u.guard>=v||t===u.gear.armor&&u.guard>=v)return false;u.gear.armor=Math.max(u.gear.armor,t);if(me){P.guard=Math.max(P.guard||0,v);renderHp()}else u.guard=Math.max(u.guard,v)}
  else{if(t<=u.gear[k])return false;u.gear[k]=t}
  brPowerUp(u,k,t);if(me){brPick(k,t);sfx('pw_'+k);brGearHud(k)}else if(u.isBot)brTagSync(u);
  return true}
function brTickLoot(dt){
  brTickPops(dt);
  for(const o of BR.loot){o.t+=dt;const inP=clamp(o.t/.35),h=Math.abs(Math.sin(o.t*4)),sq=h<.25?1-h/.25:0,k=o.t*1.1%1; /* hop, squash on landing, pulsing ring */
    o.gem.position.y=.8+h*.25+(1-inP)*1.2;o.gem.scale.set(o.s*(1+.1*sq),o.s*(1-.12*sq),o.s);o.gem.quaternion.copy(camera.quaternion);o.gem.rotateZ(Math.sin(o.t*4)*.08);o.ring.scale.setScalar(.8+k*.9);o.ring.material.opacity=.95*(1-k);
    if(o.t<.35)continue;
    for(const u of P.alive&&!BR.over?[BR.me,...BR.bots]:BR.bots){if(u.net||Math.hypot(u.x-o.x,u.z-o.z)>1.25||!brGive(u,o))continue;if(u.isMe){BR.looted++;ringFx(o.x,o.z,new THREE.Color(brCols(o.kind,o.tier)[2]).getHex(),.3,1.9,.35,.9)}if(MP.on)duoTook(o,u);brPop(o);brTake(o);break}}
  BR.loot=BR.loot.filter(o=>!o.gone)}
/* ---- the zone ---- */
function brNextZone(){const s=BR.storm,p=BR_PHASES[s.phase];s.nr=p.r;const room=Math.max(0,Math.min(s.r,BR_ARENA)-p.r-1),a=rnd(0,Math.PI*2),d=s.phase?Math.min(room,s.r*.45)*Math.sqrt(Math.random()):rnd(0,8);s.nx=s.x+Math.cos(a)*d;s.nz=s.z+Math.sin(a)*d;
  if(BR_MAP.water&&p.r<10&&brBad(s.nx,s.nz,1.2)){const q=brSpot(s.nx,s.nz,4,1.2);s.nx=q.x;s.nz=q.z}} /* the last circles close on ground you can stand on */
const brZoneCall=()=>{toast('the zone is <b>closing</b>');sfx('rumble')};
function brTickZone(dt){
  const s=BR.storm,p=BR_PHASES[s.phase];s.t-=dt;
  const mine=!MP.on||MP.host; /* two players: one phone turns the page, the other runs the same clock and waits for it */
  if(!s.closing){if(s.t<=0){if(mine){Object.assign(s,{closing:true,t:p.shrink,r0:s.r,x0:s.x,z0:s.z});brZoneCall();if(MP.on)duoZone()}else s.t=0}}
  else{const k=clamp(1-s.t/p.shrink);s.r=s.r0+(s.nr-s.r0)*k;s.x=s.x0+(s.nx-s.x0)*k;s.z=s.z0+(s.nz-s.z0)*k;
    if(s.t<=0&&!mine)s.t=0;else if(s.t<=0){s.closing=false;if(s.phase<BR_PHASES.length-1){s.phase++;s.t=BR_PHASES[s.phase].wait;brNextZone();if(MP.on)duoZone();if(s.phase<4)brRestock()}else{s.t=0;if(MP.on)duoZone()}}}
  const out=u=>Math.hypot(u.x-s.x,u.z-s.z)>s.r;BR.outside=P.alive&&out(P);
  s.tick-=dt;if(s.tick>0)return;s.tick=.5;const n=p.dmg;
  for(const b of [...BR.bots])if(b.state!=='dead'&&!b.net&&out(b)){b.hp-=n;b.hitT=G.time;/* no healing out there */if(b.shown)popNum(b.x,2.9,b.z,n,'dot','#ff8fa3');if(b.hp<=0)brFell(b,null)}
  if(BR.outside&&!BR.over&&!BR.fin){P.hp=Math.max(0,P.hp-n);BR.me.hitT=G.time;hpGhostWait=.3;popNum(P.x,2.6,P.z,'-'+n,'me');renderHp();$('vig').animate([{opacity:.6},{opacity:0}],{duration:450});sfx('burn');if(P.hp<=0){BR.lastBy=null;brLose()}}}

/* ---- your hero taking hits ---- */
function brHurtMe(dmg,b,x,z,el){if(P.alive&&brBlocked(BR.me)||BR.over||P.inv>0||!P.alive)return;BR.src=b;brOpen(BR.me,.8);BR.me.hitBy=b;BR.me.hitT=G.time;const h0=P.hp+(P.guard||0);hurtPlayer(dmg,x,z,el,true);BR.src=null;const n=h0-P.hp-(P.guard||0);if(n>0&&b){brThorns(BR.me,b,n);brHuntHitMe(b)}}
function royaleDown(){BR.lastBy=BR.src||enemies.find(e=>(e.isGuardian||e.isPest)&&e.angry&&e.angry.isMe)||null;brLose()}

/* ---- guardians: asleep until someone comes close, then they guard their own spot ---- */
function royaleGuard(e,dt){ // true = handled here, false = the normal monster code runs (awake and after you)
  if(e.net)return duoMob(e,dt);if(e.isBox)return brTickBox(e,dt);const pest=e.isPest,wake=pest?BR_PEST.see:6.5,leash=pest?BR_PEST.leash:11;if(BR.hold>0&&pest)e.wanT=1;
  const near=(x,z,r)=>Math.hypot(x-e.x,z-e.z)<r;
  if(BR.hold<=0&&!BR.over&&!e.angry){if(P.alive&&near(P.x,P.z,wake)&&!brHid(e,BR.me)&&brClear(e.x,e.z,P.x,P.z))e.angry=BR.me;else{const b=BR.bots.find(q=>q.state!=='dead'&&near(q.x,q.z,4.2)&&brClear(e.x,e.z,q.x,q.z));if(b)e.angry=b}}
  if(e.angry&&(!brUp(e.angry)||Math.hypot(e.angry.x-e.homeX,e.angry.z-e.homeZ)>leash||BR.over)){e.angry=null;if(e.state!=='chase'){for(const k of['tele','slamRing','line'])if(e[k]){scene.remove(k==='tele'?e.tele.g:e[k]);e[k]=null}e.state='chase';e.t=0}}
  if(e.angry&&e.angry.isMe){e.bar.visible=!kitCine();return false}
  if(!tickStatuses(e,dt))return true;
  e.flash.value=Math.max(0,e.flash.value-dt*6);e.kx*=Math.exp(-9*dt);e.kz*=Math.exp(-9*dt);
  if(pest&&!e.angry&&(e.wanT-=dt)<=0){e.wanT=rnd(2,5);const q=brSpot(e.homeX,e.homeZ,2.2,.8);e.wx=q.x;e.wz=q.z} /* small ones potter about */
  const f=e.angry,tx=f?f.x:e.wx??e.homeX,tz=f?f.z:e.wz??e.homeZ,d=Math.hypot(tx-e.x,tz-e.z);let hop=0;
  if(e.smash>0){e.smash-=dt;hop=e.smash>.35?Math.sin((1-(e.smash-.35)/.55)*Math.PI)*1.1:0;if(e.smash<=.35&&!e.hitDone){e.hitDone=true;for(const b of [...BR.bots])if(b.state!=='dead'&&near(b.x,b.z,pest?2:2.9))brHurt(b,pest?5:e.tier===3?20:14,e);if(!pest&&brNear(e.x,e.z)){ringFx(e.x,e.z,0xff304d,.4,3,.35,.6);sfx('slam')}}}
  else{const sp=pest?f?3:1.1:f?2.6:3.5;if(d>(f?2:.3)&&!(e.frozen>0||e.stun>0||e.root>0)){e.x+=(tx-e.x)/d*sp*dt;e.z+=(tz-e.z)/d*sp*dt;e.face=angLerp(e.face||0,Math.atan2(tx-e.x,tz-e.z),1-Math.exp(-8*dt));e.ph+=dt;hop=Math.abs(Math.sin(e.ph*6))*.18}
    if(f&&d<2.6){e.cd-=dt;if(e.cd<=0){e.cd=1.5;e.smash=.9;e.hitDone=false;if(!pest){brTele(e.x,e.z,0,Math.PI,2.9,.55);if(MP.on)netSend({y:[e.x,e.z,2.9,.55]})}}}
    if(!f&&d<.5&&e.hp<e.max)e.hp=Math.min(e.max,e.hp+20*dt)}
  e.x+=e.kx*dt;e.z+=e.kz*dt;brWallPush(e,e.T.r);e.body.rotation.y=e.face||0;e.g.position.set(e.x,hop,e.z);
  const q=clamp(e.hp/e.max);e.ghost=e.hp;e.bar.visible=q<.999&&!kitCine();if(e.bar.visible){e.bar.quaternion.copy(camera.quaternion);drawEnemyLayers(e,q,q,2)}
  return true}

/* ---- kills, feed, the end ---- */
const brWho=(u,c)=>`<b style="color:${c||(u?u.isMe?'#f5c76b':BR_HERO[u.cls]?BR_HERO[u.cls].lit:'#FFF8EC':'#ff8fa3')}">${u?u.isPest?'a monster':u.isGuardian?'a guardian':u.name:'the zone'}</b>`;
function brFeed(by,u){BR.feed.unshift({by,u,t:5,fresh:true});BR.feed.length=Math.min(BR.feed.length,2);brFeedDraw()}
const brName=u=>`<b${u&&!u.isMe&&BR_HERO[u.cls]?` style="color:${BR_HERO[u.cls].gem[4]}"`:''}>${u?u.isMe?'you':u.isPest?'a monster':u.isGuardian?'a guardian':u.name:'the zone'}</b>`;
const brFeedDraw=()=>{$('brFeed').innerHTML=BR.feed.map(f=>{const u=f.u,c=u.isMe?G.cls:u.cls,cls=(f.by&&f.by.isMe?' mine':'')+(u.isMe?' lost':'')+(f.fresh?' in':'');f.fresh=false;
  return`<div class="kf${cls}">${brHead(c)}<span>${brName(f.by)} <i>${f.by?'beat':'took'}</i> ${brName(u)}</span></div>`}).join('')};
function royaleOnKill(e,quiet){
  if(!BR.on)return;const mine=!quiet,foe=(e.isPest||e.isGuardian)&&!e.isBox,by=foe&&!e.net&&e.lastBy||(mine?BR.me:e.by);if(MP.on)duoKilled(e,by);
  if(e.isBox){brSpill(e);return}
  if(foe){brHunt(by,e);return} /* monsters leave a trait, not loot: js/royale-hunt.js */
  if(!e.isBot)return;
  BR.bots=BR.bots.filter(b=>b!==e);e.tex.dispose();for(const k of['back','fill','shield'])e[k]&&e[k].material.dispose();
  brKnockout(by);if(mine){BR.kills++;brKo(e)}
  brFeed(by,e);
  if(SQ.on){sqFell(e);sqCheck();return}
  const best=[...BR_GEAR].sort((a,b)=>e.gear[b]-e.gear[a]).filter(k=>e.gear[k]).slice(0,2);best.forEach((k,i)=>brDrop(k,e.gear[k],e.x+(i?-1:1),e.z,true));brDrop('medkit',1,e.x,e.z+1,true);
  if(!brLeft().length&&P.alive&&!BR.over)brWin();else if(MP.on)duoOver()}
/* who still stands against you */
const brLeft=()=>BR.bots.filter(b=>!b.ally);
/* top kill banner: winged faceted crest + stacked slanted ribbons logging multi-kill streaks */
const brSwords=`<svg class="sw" viewBox="0 0 24 24" fill="currentColor"><path d="M21 3l-6.5 2-4.5 4.5-4.5-4.5L3 3l2 6.5L9.5 14 6 17.5 4.5 16 3 17.5l3.5 3.5L8 19.5 6.5 18 10 14.5l2 2 2-2 3.5 3.5L16 19.5l1.5 1.5 3.5-3.5-1.5-1.5-1.5 1.5L14.5 14 19 9.5 21 3z" stroke="#1c1315" stroke-width="1.4" stroke-linejoin="round"/></svg>`;
const BR_KO_TIERS=[{a:'',b:'knockout',col:'#f5c76b',col2:'#fff3cf'},{a:'double',b:'kill',col:'#ff9f43',col2:'#ffe4b5'},{a:'triple',b:'kill',col:'#ff4d6d',col2:'#ffd1dc'},{a:'quadra',b:'kill',col:'#d87bff',col2:'#f4d9ff'},{a:'rampage',b:'!',col:'#5ff5c8',col2:'#d9fff3'}];
function brEmblem(col,col2,n){
  const wings=n>=2?`<path d="M2 16L-8 8L0 23Z M26 16L36 8L28 23Z" fill="${col}" stroke="#1c1315" stroke-width="2.4" stroke-linejoin="round"/>`:'';
  const crown=n>=3?`<path d="M7 5L14 -4L21 5" fill="none" stroke="${col2}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>`:'';
  const halo=n>=4?`<circle cx="14" cy="17" r="15" fill="none" stroke="${col2}" stroke-width="1.8" stroke-dasharray="4 4"/>`:'';
  return `<svg class="emblem" viewBox="-10 -6 48 46">${halo}${wings}${crown}<path d="M14 2L26 15L14 36L2 15Z" fill="${col}" stroke="#1c1315" stroke-width="3.2" stroke-linejoin="round"/><path d="M14 2L2 15L14 17Z" fill="${col2}"/><path d="M14 2L26 15L14 17Z" fill="${col}"/></svg>`}
function brKo(e){
  const el=$('brKo'),stay=5200;
  BR.koLog=BR.koLog||[];
  BR.koLog.unshift({cls:e.cls,name:e.name,whoHtml:brWho(e)});
  if(BR.koLog.length>4)BR.koLog.length=4;
  const n=BR.koLog.length,tier=BR_KO_TIERS[Math.min(n-1,BR_KO_TIERS.length-1)];
  const label=tier.a?`${tier.a} <b>${tier.b}</b>`:tier.b;
  clearTimeout(brKo.t);el.getAnimations({subtree:true}).forEach(a=>a.cancel());
  el.classList.toggle('last',!brLeft().length); /* the winning blow: it stays up over the close-up */
  el.style.setProperty('--tier',tier.col);
  el.innerHTML=`<div class="wrap"><div class="crestRow"><i class="wing"></i>${brEmblem(tier.col,tier.col2,n)}<span class="hTitle">${label}${n>1?` <b>×${n}</b>`:''}</span><i class="wing r"></i></div><div class="log">${BR.koLog.map((v,i)=>`<div class="rib${i?' old':' fresh'}"><span>${brHead(G.cls)}</span>${brSwords}<span class="foe">${brHead(v.cls)}</span><span>you beat ${i?v.whoHtml:`<b>${v.name}</b>`}</span></div>`).join('')}</div></div>`;
  document.body.classList.add('brKoOn');
  brKo.t=setTimeout(()=>{BR.koLog=[];document.body.classList.remove('brKoOn');el.innerHTML=''},stay);
  const q=x=>el.querySelector(x),an=(t,kf,o)=>t&&t.animate(kf,{fill:'both',...o}),out='cubic-bezier(.16,1,.3,1)';
  el.style.top='';{const r=el.getBoundingClientRect();let y=0;for(const id of['stats','brDuel']){const s=$(id),b=s.getBoundingClientRect();if(b.height&&getComputedStyle(s).opacity>.1&&b.right>r.left-8&&b.left<r.right+8&&b.bottom>r.top)y=Math.max(y,b.bottom)}if(y)el.style.top=y+8+'px'} /* never over the counters or the close-up bars */
  an(q('.crestRow'),[{transform:'scale(1.36) translateY(-10px)',opacity:0},{transform:'none',opacity:1}],{duration:280,easing:out});
  an(q('.emblem'),[{transform:'rotate(-24deg) scale(1.38)'},{transform:'none'}],{duration:340,easing:out});
  an(q('.rib.fresh'),[{transform:'translateX(-26px) scale(.94)',opacity:0},{transform:'none',opacity:1}],{duration:240,delay:45,easing:out});
  el.animate([{opacity:1,translate:'0 0'},{opacity:1,translate:'0 0',offset:.9},{opacity:0,translate:'0 -10px'}],{duration:stay,fill:'both'});
  const run=G.runId;sfx('sigGold');if(n>=2)setTimeout(()=>{if(G.runId===run)sfx('spark')},160);if(n>=3)setTimeout(()=>{if(G.runId===run)sfx('spark')},320);
  ringFx(e.x,e.z,0xf5c76b,.4,3.6,.6,.95);ringFx(e.x,e.z,0xffffff,.3,2.2,.4,.8);for(let i=0;i<12;i++)trail(e.x+rnd(-1,1),rnd(.4,2.6),e.z+rnd(-1,1),'gold',.8,1.8)}
function brLose(){ // your last moment gets the finisher too, then your gem breaks
  if(BR.over||BR.fin||SQ.on&&sqMeDown()||MP.on&&!SQ.on&&duoFell())return;BR.place=BR.bots.length+1;P.tgt=null;KA.ult=null;const c=BR_HERO[G.cls].gem;
  brFinish({x:P.x,z:P.z,T:{r:.6,size:1.25}},BR.lastBy,()=>{brFeed(BR.lastBy,BR.me);P.alive=false;P.deadT=0;sfx('die');sfx('shatter');for(let i=0;i<14;i++){const a=rnd(0,6.28),s=rnd(3,8);iceShard(P.x,rnd(.6,1.6),P.z,[c[1],c[4]],rnd(1,1.9),Math.cos(a)*s,rnd(3,7),Math.sin(a)*s,rnd(.9,1.4))}if(SQ.on)BR.place=1+SQ.s.filter((s,i)=>i&&!s.out).length;brEnd(false)})}
function brWin(){BR.place=1;P.inv=0;P.hp=Math.max(1,P.hp);G.slowmo=Math.max(G.slowmo||0,1);brEnd(true)}
function brEnd(won){
  BR.over=true;BR.won=won;BR.endT=0;
  const earned=BR.auto||BR.usedAuto?0:Math.round((won?BR_PAY.win*BR.total:Math.max(0,BR.total-BR.place)*BR_PAY.place)*(SQ.on?SQ.size:1)+BR.kills*BR_PAY.ko);
  if(!MP.on&&!BR.usedAuto){brSave.games++;brSave.kills+=BR.kills;if(won)brSave.wins++;{const h=(brSave.hero||={})[G.cls]||={g:0,w:0,k:0};h.g++;h.k+=BR.kills;if(won)h.w++}brSave.best=brSave.best?Math.min(brSave.best,BR.place):BR.place;brStore()}
  const gain=earned?grant(SV.s,earned,'royale',G.runId,Date.now()):0;const climb=climbEnd(won);persist();renderWallet();const run=G.runId;
  setTimeout(()=>{if(!BR.on||G.runId!==run)return;const h=BR_HERO[G.cls];
    const nth=['1st','2nd','3rd'][BR.place-1]||BR.place+'th',why=won?SQ.on?'your team is the last one standing':`${h.name} takes the crown`:SQ.on?'your whole team fell':BR.lastBy?`beaten by ${BR.lastBy.isPest?'a monster':BR.lastBy.isGuardian?'a guardian':BR.lastBy.name}`:'the zone took you';
    $('over').classList.toggle('won',won);
    $('over').querySelector('h2').innerHTML=`<span class="brCrest"><i></i><span>${nth} of ${BR.total}${SQ.on?' teams':''}</span><i></i></span>`+(won?'<b>victory</b>':'<b>defeat</b>');
    /* one big line (the headline above), one line that says why, one small line of numbers */
    $('overT').innerHTML=`<p class="brSub">${why}</p><p class="brMeta">${BR.kills} ${BR.kills===1?'kill':'kills'} · ${fmt(G.time)}${gain?` · <span class="osh">${shardsHTML(gain)} shards</span>`:''}</p>`;
    if(MP.on)duoResults(won,gain);climbShow(climb);finClear();$('over').style.display='grid'},won?KI[G.cls]?.win&&P.alive?KI[G.cls].winT:2900:2100)}

/* auto: the rivals' brain drives your hero */
function royaleAuto(dt){
  if(!BR.on||!BR.auto||MP.on||!P.alive||BR.over||BR.hold>0)return null;
  const u=BR.me,pl=brPlan(u,dt),f=pl.foe;
  if(f){const d=Math.hypot(f.x-P.x,f.z-P.z),far=G.cls==='iris'||G.cls==='bow'||G.cls==='veya',slotOf=b=>P.slots.find(k=>varBase(k)===b);if(P.charge>=1&&d<(far?13:G.cls==='rook'?6.5:7)&&(G.cls!=='sword'||brCanSeize(f))&&(G.cls!=='support'||P.hp<P.max*.6))tryNova();
    else if(G.cls==='support'){const sf=slotOf('flag'),sa=slotOf('aegis');if(sf&&!(P.acd[sf]>0)&&SOL.rally<=0&&d<8)supportCast(sf);else if(sa&&SOL.aegisCD<=0&&d<6.5)supportCast(sa)}
    else if(G.cls==='veya'){const sb=slotOf('briar'),ss=slotOf('seed');if(sb&&!(P.acd[sb]>0)&&d<10.5)veyaCast(sb);else if(ss&&!(P.acd[ss]>0)&&d<11)veyaCast(ss)}
    else if(G.cls==='rook'){const st=slotOf('tripwire'),sr=slotOf('railrush');if(st&&!(P.acd[st]>0)&&d<9.5)rookCast(st);else if(sr&&!(P.acd[sr]>0)&&d<9)rookCast(sr)}
    else if(G.cls==='koa'){const sd=slotOf('dive'),ss=slotOf('surf');if(kitDash());else if(sd&&d>3.2&&d<11&&!(P.acd[sd]>0))castActive(sd);else if(ss&&d<5&&!(P.acd[ss]>0))castActive(ss)}
    else if(G.cls==='vex'){const sq=slotOf('quills'),ss=slotOf('stoop'),again=sq&&vexAgain(P,sq);if(again==='recall')castActive(sq);else if(ss&&d<8&&!(P.acd[ss]>0)&&(vexPrey(P,f)||!sq||P.acd[sq]>0))castActive(ss);else if(sq&&!again&&d<8&&!(P.acd[sq]>0))castActive(sq)}
    else if(G.cls==='lumi'){const sl=slotOf('lantern'),sc=slotOf('cocoon'),L=KIT.lumi.S.lamp,at=L?Math.hypot(f.x-L.x,f.z-L.z):99;if(sl&&L&&L.up&&at<3.3&&(lumiWrapped(P,f)||!sc||P.acd[sc]>1))castActive(sl);else if(sc&&d<8&&!(P.acd[sc]>0)&&(at<3.3||!sl||P.acd[sl]>0))castActive(sc);else if(sl&&!L&&d<8&&!(P.acd[sl]>0))castActive(sl)}
    else if(G.cls==='kiln'){const sh=slotOf('hook'),st=slotOf('toss');if(sh&&d>3.2&&d<9.5&&!(P.acd[sh]>0))castActive(sh);else if(st&&d<3&&!(P.acd[st]>0))castActive(st)}
    else if(G.cls==='iris'){const sk=slotOf('kickshot'),ss=slotOf('salvo');if(sk&&d<4.4&&!(P.acd[sk]>0))castActive(sk);else if(ss&&d<(isVarKey(ss)?6:12)&&!(P.acd[ss]>0))castActive(ss)}
    else if(G.cls==='bram'){const sc=slotOf('charge'),sb=slotOf('bulwark');if(sc&&!(P.acd[sc]>0)&&d>2.6&&d<8)bramCast(sc);else if(sb&&!(P.acd[sb]>0)&&d<4.5&&G.time-(u.hitT||-9)<1)bramCast(sb)}
    else if(G.cls==='sable'){const sv=slotOf('veil'),ss=slotOf('shadowstep');if(sv&&!(P.acd[sv]>0)&&d>3.5&&d<12)sableCast(sv);else if(ss&&!(P.acd[ss]>0)&&d<8.2)sableCast(ss)}
    else for(const k of P.slots)if(!(P.acd[k]>0)&&d<(far?12:3.6)){castActive(k);break}
    if(P.rollCD<=0&&u.hitBy&&G.time-u.hitT<.2&&Math.random()<.1)tryRoll()}
  if(!pl.go)return{ix:0,iz:0};const a=brSteer(u,pl.x,pl.z,dt);if(a===null)return{ix:0,iz:0};
  const wx=Math.sin(a),wz=Math.cos(a),s=Math.sin(YAW),c=Math.cos(YAW),k=pl.slow||1;return{ix:(wx*c-wz*s)*k,iz:(-wx*s-wz*c)*k}}
function brSetAuto(on){if(MP.on)return;BR.auto=on;if(on&&BR.on)BR.usedAuto=true;brAutoBtn();if(BR.on&&!G.title)toast(on?'auto <b>on</b>':'you have <b>control</b>')}

/* ---- HUD ---- */
/* hero portraits: head and shoulders in the outfit they wear in the match (the team switcher keeps its plain gem heads) */
const BR_FACE={};
{const sz=256,rt=new THREE.WebGLRenderTarget(sz,sz,{samples:4}),sc=new THREE.Scene(),cam=new THREE.PerspectiveCamera(26,1,.1,20),wp=new THREE.Vector3(),cv=document.createElement('canvas'),cx=cv.getContext('2d'),buf=new Uint8Array(sz*sz*4);cv.width=cv.height=sz;
  sc.add(new THREE.AmbientLight(0xffffff,.7));const bg=renderer.getClearColor(new THREE.Color()),ba=renderer.getClearAlpha();renderer.setClearColor(0x000000,0);
  for(const k of[...BR_KEYS,'dummy']){const h=buildGemChibi({palette:skinOf(k),joints:true});if(k==='sword')dressKnight(h);else if(k==='bow')dressScout(h);else if(k==='support')buildDuskWarden(h).show(true);else if(k==='veya')dressVeya(h);else if(k==='rook')dressRook(h);else if(k==='bram')dressBram(h);else if(k==='sable')dressSable(h);else if(KI[k])dressKI(h,k);
    const ms=[];h.g.traverse(o=>{if(o.isMesh&&o.material.isShaderMaterial)ms.push(o)});ms.forEach(o=>addHull(o,.045,OL_BLACK));
    h.g.rotation.y=.42;sc.add(h.g);h.g.updateMatrixWorld(true);h.parts.neck.getWorldPosition(wp);cam.position.set(.4,wp.y+1.05,6);cam.lookAt(0,wp.y+.62,0);
    renderer.setRenderTarget(rt);renderer.clear();renderer.render(sc,cam);renderer.readRenderTargetPixels(rt,0,0,sz,sz,buf);
    const im=cx.createImageData(sz,sz);for(let y=0;y<sz;y++)im.data.set(buf.subarray((sz-1-y)*sz*4,(sz-y)*sz*4),y*sz*4);cx.putImageData(im,0,0);BR_FACE[k]=cv.toDataURL('image/png');sc.remove(h.g)}
  renderer.setRenderTarget(null);renderer.setClearColor(bg,ba);rt.dispose()}
const brHead=k=>`<span class="brg hd" style="background:${BR_HERO[k].gem[0]}"><img alt="" src="${BR_FACE[k]}"></span>`;
const brGem=(c,icon,cls='')=>`<span class="brg ${cls}" style="--c1:${c[0]};--c2:${c[1]};--c3:${c[2]};--c4:${c[3]};--c5:${c[4]}">${GEM_SVG}<svg viewBox="0 0 24 24"><g class="o">${icon}</g><g>${icon}</g></svg></span>`;
const brItemUrl={},brItem=(k,t)=>`<span class="brg"><img alt="" src="${brItemUrl[k+t]||=brLootTex(k,brCols(k,t)).image.toDataURL()}"></span>`;
function brGearHud(pop){const el=$('brGear');el.innerHTML=BR_GEAR.filter(k=>BR.gear[k]).map(k=>{const t=BR.gear[k];return`<span title="${BR_LOOT[k].name} ${t} of 3" class="brs" data-k="${k}">${brItem(k,t)}</span>`}).join(''); /* only what you carry */
  if(pop){const n=el.querySelector(`[data-k=${pop}]`);n&&n.animate([{transform:'scale(1.7)'},{transform:'scale(1)'}],{duration:380,easing:'cubic-bezier(.2,.8,.2,1.4)'})}}
function brAutoBtn(){const b=$('brAuto');b.classList.toggle('on',BR.auto);b.setAttribute('aria-pressed',BR.auto)}
function brMapDraw(){
  const cv=$('brMap'),px=Math.round(cv.clientWidth*Math.min(3,devicePixelRatio||1));if(!px)return;if(cv.width!==px)cv.width=cv.height=px;
  const c=cv.getContext('2d'),S=px/2,k=S/(BR_ARENA+2.5),s=BR.storm,u=px/120;c.setTransform(1,0,0,1,0,0);c.clearRect(0,0,px,px);
  /* turned to match the camera, so up on the map is up on the screen */
  c.translate(S,S);c.rotate(YAW);c.scale(k*.74,k*.74);const R=BR_ARENA+.8;
  c.fillStyle='rgba(28,19,21,.62)';c.fillRect(-R,-R,R*2,R*2);c.save();c.beginPath();c.rect(-R,-R,R*2,R*2);c.clip();
  c.fillStyle='rgba(245,199,107,.3)';for(const r of BR_ROOMS){c.beginPath();r.round?c.arc(r.x,r.z,r.hw,0,Math.PI*2):c.rect(r.x-r.hw,r.z-r.hd,r.hw*2,r.hd*2);c.fill()}if(BR_MAP.pic)c.drawImage(BR_MAP.pic,-BR_MASK,-BR_MASK,BR_MASK*2,BR_MASK*2);else{c.fillStyle='#8ff0f5';for(const q of[-1,1])c.fillRect(q*BR_GATE.x-1,-2.4,2,4.8)}
  c.fillStyle='rgba(246,240,225,.45)';for(const w of BR_WALLS)c.fillRect(w.x-w.hw,w.z-w.hd,w.hw*2,w.hd*2);c.fillStyle='#9fc24a';for(const w of BR_BUSH){c.beginPath();c.roundRect(w.x-w.hw,w.z-w.hd,w.hw*2,w.hd*2,1.4);c.fill()}
  c.fillStyle='rgba(255,60,100,.34)';c.beginPath();c.rect(-R,-R,R*2,R*2);c.arc(s.x,s.z,Math.max(.01,s.r),0,Math.PI*2,true);c.fill();c.strokeStyle='#ff6b8a';c.lineWidth=1.3;c.beginPath();c.arc(s.x,s.z,Math.max(.01,s.r),0,Math.PI*2);c.stroke();
  if(s.nr>.5){c.strokeStyle='#f5c76b';c.lineWidth=1;c.setLineDash([3,2.4]);c.beginPath();c.arc(s.nx,s.nz,s.nr,0,Math.PI*2);c.stroke();c.setLineDash([])}
  for(const e of enemies)if(e.isBox){const p3=e.tier===3;c.lineWidth=p3?1:.8;c.strokeStyle=p3?'#ffe278':'#1c1315';c.fillStyle=p3?'#c47bff':'#fff3cf';c.beginPath();c.roundRect(e.x-(p3?2.2:1.7),e.z-(p3?1.7:1.3),p3?4.4:3.4,p3?3.4:2.6,.7);c.fill();c.stroke()}
  c.lineWidth=.9;for(const b of BR.bots)if(b.ally){c.fillStyle='#5fe3d0';c.beginPath();c.arc(b.x,b.z,2.7,0,Math.PI*2);c.fill();c.stroke()}else if(b.shown||b.litT>G.time||BR.gear.visor===3&&Math.hypot(b.x-P.x,b.z-P.z)<BR_PERK.sense){c.fillStyle=b.shown?'#ff304d':'#d9a8ff';c.beginPath();c.arc(b.x,b.z,2.3,0,Math.PI*2);c.fill();c.stroke()}
  for(const f of SQ.fallen)if(f.sq===0){c.fillStyle='#e4fffa';c.beginPath();c.moveTo(f.x,f.z-3.6);c.lineTo(f.x+3.6,f.z);c.lineTo(f.x,f.z+3.6);c.lineTo(f.x-3.6,f.z);c.closePath();c.fill();c.stroke()}
  if(BR_MAP.mark)BR_MAP.mark(c);
  c.restore();c.fillStyle='#f5c76b';c.strokeStyle='#1c1315';c.lineWidth=1.1;c.beginPath();c.arc(P.x,P.z,2.7,0,Math.PI*2);c.fill();c.stroke();void u}
let brHudKey='';
function royaleHud(){ // called by the main loop four times a second, instead of the wave counters
  const s=BR.storm,put=(id,v)=>{const el=$(id);if(el.textContent!==v){el.textContent=v;if(id!=='timeT')el.animate([{transform:'scale(1.35)'},{transform:'scale(1)'}],{duration:260,easing:'cubic-bezier(.2,.8,.2,1.4)'})}};
  put('waveT',String(SQ.on?SQ.s.filter(q=>!q.out).length:BR.bots.length+(P.alive?1:0)));put('killT',String(BR.kills));put('timeT',s.nr<.1&&!s.closing&&s.t<=0?'closed':fmt(Math.max(0,Math.ceil(s.t))));
  const key=(s.closing?1:0)+'|'+(BR.outside?1:0);if(key!==brHudKey){brHudKey=key;$('stats').querySelector('div:nth-child(3) small').textContent=s.closing?'closing':'zone';$('stats').classList.toggle('brHot',s.closing);$('brWarn').classList.toggle('on',!!BR.outside&&!BR.over)}}

/* ---- match start, stop, frame ---- */
function brClean(){
  brHuntClean();sqClean();brKitsClean();brEarsClean();brDuelClear();brCloaksClear();document.body.classList.remove('brFin');if(BR.fin){BR.fin=null;finClear()}
  for(const o of BR.shots)scene.remove(o.m);for(const q of BR.teles)scene.remove(q.base,q.grow);for(const o of BR.loot)scene.remove(o.g);for(const p of BR.pops)scene.remove(p.m);for(const b of BR.bots){scene.remove(b.g);b.tex.dispose()}
  for(const f of fx){if(f.kind==='kcollapse'){scene.remove(f.m);scene.remove(f.ring);f.ringMat.dispose();f.dead=1}else if(f.kind==='kslash'){scene.remove(f.m);f.mat.dispose();f.dead=1}}fx=fx.filter(f=>!f.dead);
  Object.assign(BR,{shots:[],teles:[],loot:[],pops:[],bots:[],feed:[],koLog:[]});clearTimeout(brKo.t);$('brKo').innerHTML='';document.body.classList.remove('brKoOn');$('brFeed').innerHTML='';$('brWarn').classList.remove('on')}
function royaleSet(on){ // off: put the arena back exactly as the menus and the other modes expect it
  if(on||!BR.on)return;BR.on=false;duoOff();brClean();brMapShow(false);document.body.classList.remove('royale');ARENA=ARENA0;P.inv=0;G.noAttack=false;
  const l=$('stats').querySelectorAll('small');l[0].textContent='wave';l[2].textContent='time';$('stats').classList.remove('brHot');$('over').classList.remove('won');$('over').querySelector('h2').innerHTML='<b>defeat</b>'}
/* become this hero: outfit, weapon, skills, full health. Shared with the training room (js/practice.js) */
function brEquip(cls){
  const cfg=BR_HERO[cls];G.cls=cls;TEAM.active=cls;varEquip(cls);teamKael(false);wrenMode(cls==='bow');veyaReset();rookReset();kitReset();for(const k in U)U[k]=0;
  if(cls==='bow')wrenInit();else setWeapon('sword');
  if(cls==='sword'){teamKael(true);P.slots=KAEL_SKILLS.slice()/* teamKael only fills these the first time in a run */}
  if(cls==='support'){setKnight(false);setScout(false);sword.visible=backSword.visible=false;P.slots=['flag','aegis'];applyEl('gem')}
  if(cls==='veya'){setKnight(false);setScout(false);setGear('veya');sword.visible=backSword.visible=bow.visible=backBow.visible=false;P.slots=['briar','seed'];applyEl('nature')}
  if(cls==='rook'){setKnight(false);setScout(false);setGear('rook');sword.visible=backSword.visible=bow.visible=backBow.visible=false;P.slots=['tripwire','railrush'];applyEl('water')}
  if(KIT[cls]){setKnight(false);setScout(false);setGear(cls);sword.visible=backSword.visible=bow.visible=backBow.visible=false;P.slots=KIT[cls].slots.slice();applyEl(KIT[cls].el)}
  fgSlots(cls);varApplySlots(cls);
  U.eagle=0;for(const k of P.slots){const b=varBase(k);U[b]=Math.max(1,U[b]||0);U[k]=Math.max(1,U[k]||0)}hero.setPalette(skinOf(cls));battleWarden.show(cls==='support');setNovaIcon(cls);
  Object.assign(P,{max:cfg.hp,hp:cfg.hp,guard:0,charge:0,lv:1,xp:0,inv:0,venom:0,venomN:0,shock:0,shockGold:false,cond:0,acd:{},acdMax:{}});hpGhost=P.max;renderActs();renderHp();BR.me=brMakeMe();}
/* which place: the one you picked, or the next out of a shuffled pair, so you never get the same one three times running. Two players: the host's phone decides */
let brMapBag=[];
function brNextMap(){
  if(MP.on&&!MP.host&&DUO.init)return DUO.init.map;const q=new URLSearchParams(location.search).get('map');if(BR_MAPS[q])return q;if(BR.nextMap){const m=BR.nextMap;BR.nextMap=null;return m}if(!brQuick()&&BR_MAPS[BR.pick])return BR.pick;
  if(!brMapBag.length)brMapBag=Object.keys(BR_MAPS).filter(k=>!BR_MAPS[k].wild).sort(()=>Math.random()-.5);return brMapBag.pop()}
/* solo rivals: whoever the lobby found, or that many different heroes. foes 0 = exactly BR.roster (the tests use it) */
const brOthers=n=>BR_KEYS.filter(k=>k!==G.cls).sort(()=>Math.random()-.5).slice(0,n);
function brSoloFoes(){
  if(brQuick())return BR.lineup?BR.lineup.flat():brOthers(BR_STD.solo.foes);
  if(BR.foes)return brOthers(BR.foes);const l=BR_KEYS.flatMap(k=>Array(BR.roster[k]).fill(k));return l.length?l:['sword']}
function royaleBegin(){
  {const p=BR_PACE[brQuick()?'std':'own'];BR_PHASES[0].wait=p[0];BR_PHASES[0].shrink=p[1];BR_PHASES[1].wait=p[2]}
  brClean();document.body.classList.add('royale');ARENA=BR_ARENA;brMapShow(true,brNextMap());
  for(const e of enemies)scene.remove(e.g);enemies.length=0;for(const r of rocks)scene.remove(r.g);rocks.length=0;
  Object.assign(BR,{on:true,over:false,won:false,live:false,src:null,hold:BRI.len,count:99,kills:0,looted:0,lastBy:null,rootT:0,stunT:0,zoom:1,usedAuto:BR.auto,combo:0,koT:-99,koLog:[],outside:false,mapT:0,look:{x:0,z:0},gear:{armor:0,power:0,visor:0,boots:0}});brHudKey='';
  BR.storm={x:0,z:0,r:BR_START_R,nx:0,nz:0,nr:29,phase:0,t:BR_PHASES[0].wait,closing:false,tick:.5};brNextZone();brRoomsReset();
  /* your hero, alone */
  brEquip(BR_KEYS.includes(G.cls)?G.cls:'sword');
  sqReset();if(MP.on)duoSpawn();else if(SQ.on){const at=sqPlaces();P.x=at[0].x;P.z=at[0].z;P.face=Math.atan2(-P.x,-P.z);camT.set(P.x,0,P.z);sqSpawn([G.cls],at);brFillMap()}else{
  /* spawns: evenly spread so nobody starts right beside a rival */
  const list=brSoloFoes();const n=list.length+1,slots=brSpawns(n,37.5);
  P.x=slots[0].x;P.z=slots[0].z;P.face=Math.atan2(-P.x,-P.z);camT.set(P.x,0,P.z);const num=Object.fromEntries(BR_KEYS.map(k=>[k,0]));list.forEach((k,i)=>brSpawnBot(k,++num[k],slots[i+1].x,slots[i+1].z));BR.total=n;
  brFillMap()}BR.lineup=null;brHuntWarm();const l=$('stats').querySelectorAll('small');l[0].textContent=SQ.on?'teams':'alive';brGearHud();brAutoBtn();royaleHud();brFrame(BR.storm,[])}
function royaleTick(dt,raw){
  if(!BR.on||G.title)return;if(MP.on)dt=raw; /* two players: a hit stop is yours alone, the world never waits */
  if(BR.hold>0){BR.hold-=raw;const c=Math.ceil(BR.hold);document.body.classList.toggle('brBars',BR.hold>0&&BR.hold<=3.1&&!BR.over);if(c!==BR.count){BR.count=c;if(c>0&&c<=3){toast(`<span class="brCd">${c}</span>`);sfx('spark')}else if(c<=0){document.body.classList.remove('brBars');toast('<span class="brCd go">shatter!</span>');sfx('wave')}}}else document.body.classList.remove('brBars')
  if(BR.hold>0||BR.over)G.noAttack=true;else if(!BR.live){BR.live=true;G.noAttack=false} /* after that the ultimates own this flag */
  BR.rootT=Math.max(0,BR.rootT-dt);BR.stunT=brUlting(BR.me)||P.pose?0:Math.max(0,(BR.stunT||0)-dt); /* nothing stuns you out of an ultimate, same as them */
  /* swinging, shooting or casting gives you away, like it does for them */
  if(P.atkT>=0||SOL.action||P.mv||P.whirlT>0||P.quakeT>0||P.dashT>0||P.xT>0||P.stormT>0||P.novaT>0||KA.ult||VY.cine||VY.pose>0||RK.cine||RK.dash||RK.pose>0||kitBusy()&&!(SB.act&&SB.act.k==='veil'))brOpen(BR.me,.7);if(P.alive){brRegen(BR.me,dt);brTickPower(BR.me,dt)}
  if(BR.over){BR.endT+=raw;if(BR.won&&KI[G.cls]?.win&&P.alive)KI[G.cls].win(BR.endT,raw);else if(BR.won){const k=Math.abs(Math.sin(BR.endT*5));air.position.y=k*.7;arms.forEach(a=>a.rotation.set(-2.7,0,a.userData.s*.35));if(Math.random()<raw*22)trail(P.x+rnd(-2,2),rnd(.4,3.4),P.z+rnd(-2,2),'gold',.8,2);if((BR.ringT=(BR.ringT||0)-raw)<=0){BR.ringT=.6;ringFx(P.x,P.z,0xf5c76b,.4,4,.6,.9)}}}
  for(const b of [...BR.bots])if(b.state!=='dead')brTickBot(b,dt,raw);
  brHuntFly(dt);brHuntHud();
  for(const e of enemies)if((e.isGuardian||e.isPest)&&!e.isBox&&e.angry&&e.angry.isMe)brWallPush(e,e.T.r)
  brTickRooms(dt,raw);foeRigs(dt);brTickShots(dt);brTickTeles(dt);brTickKits(dt);brTickLoot(dt);brEars(dt);brDuelTick(raw);brCloaks(raw);if(BR.hold<=0&&!BR.won)brTickZone(dt);
  const zoom=BR.won?.62:(BRL.cur?.8:1)*BR_PERK.zoom[BR.gear.visor];BR.zoom+=(zoom-BR.zoom)*(1-Math.exp(-2.2*raw));
  const lead=BR.over?0:.3,k=1-Math.exp(-(P.pose?6:2.2)*raw);let lx=P.vx*lead,lz=P.vz*lead;
  if(P.pose&&P.hop){const h=P.hop,q=h.t>0?.17/h.len:0,y=(P.hopY||0)*(h.t>0?.72:.3);lx=(h.x-h.x0)*q-Math.sin(YAW)*y;lz=(h.z-h.z0)*q-Math.cos(YAW)*y}else if(P.hop&&P.hop.eye){const b=P.hop.eye,y=(P.hopY||0)*.72;lx=Math.sin(b.a)*b.v*.3-Math.sin(YAW)*y;lz=Math.cos(b.a)*b.v*.3-Math.cos(YAW)*y} /* thrown through the air: keep up, and look up */
  BR.look.x+=(lx-BR.look.x)*k;BR.look.z+=(lz-BR.look.z)*k;
  let f=false;for(const q of BR.feed){q.t-=raw;if(q.t<=0)f=true}if(f){BR.feed=BR.feed.filter(q=>q.t>0);brFeedDraw()}
  sqTick(dt,raw);if(MP.on)duoTick(raw);brFrame(BR.storm,[BR.me,...BR.bots.filter(b=>b.g.visible)].filter(u=>brBushAt(u.x,u.z)>=0));BR.mapT-=raw;if(BR.mapT<=0){BR.mapT=.066;brMapDraw()}}

/* ---- hooks used by the shared game code ---- */
const royaleCollide=(o,r)=>brWallPush(o,r),royalePointInWall=(x,z,p)=>brInWall(x,z,p),
/* who your hero goes for by itself. While you are hidden it holds back until they are close, so you can ambush; a skill opens the fight */
royaleCanTarget=e=>{if(e.ally||BR.can&&!BR.can(e))return false;if(e.isBox&&enemies.some(q=>q!==e&&q.isBot&&!q.ally&&q.state!=='dead'&&q.g.visible&&!(BR.can&&!BR.can(q))&&brClear(P.x,P.z,q.x,q.z)&&Math.hypot(q.x-P.x,q.z-P.z)-q.T.r<royaleRange()))return false;/* a hero fight comes before a box, monsters compete by distance */if(e.isBot&&!e.g.visible||!brClear(P.x,P.z,e.x,e.z))return false;const me=BR.me;return brBushAt(P.x,P.z)<0||G.time<(me.openT||0)||Math.hypot(e.x-P.x,e.z-P.z)<(ROLE_OF[G.cls]==='marksman'?7:4)};
const royalePowerMult=()=>BR.on?BR_LOOT.power.v[BR.gear.power]*(1+brHK(BR.me,'dmg')):1,royaleSpeedMult=()=>BR.on?(BR.hold>0||BR.rootT>0||BR.over?0:BR_LOOT.boots.v[BR.gear.boots]*(1+brHK(BR.me,'spd'))*fgHaste()*(BR.me.kSlow>G.time?.55:1)*brWade(P)):1;
{const n=tryNova;tryNova=function(){if(BR.on&&(BR.hold>0||BR.over||BR.stunT>0||brHeldBy(BR.me)))return;return n.apply(this,arguments)}}
const royaleRange=()=>BR.me?brReach(BR.me):3,royaleZoom=()=>(VW()<VH()?1.05:1.36)*BR.zoom;
function royaleHit(e,dmg,o){ // your damage against heroes: same length of fight as theirs against you. 0 = a wall was in the way
  if(o.kind!=='nova'&&!KA.ult&&!brClear(P.x,P.z,e.x,e.z)&&!brClear(o.x,o.z,e.x,e.z))return 0;
  if(e.isGuardian||e.isPest){e.angry=e.lastBy=BR.me;const mk=fgKind(o),n=Math.max(1,Math.round(fgMob(dmg,o,mk)*fgPow(e,mk,o)));brChargeHit(BR.me,e,Math.min(n,24));brHuntHit(BR.me,e,Math.min(n,e.hp));if(e.net)duoHit(e,n,o);return n}
  if(!e.isBot)return dmg;if(e.rollT>0||brBlocked(e))return 0;const k=o.kind==='nova'||o.ult||KA.ult?2:o.basic?0:ultOn()?2:1;BR.hitK=k;
  let n=Math.max(1,Math.round((o.fix??Math.min(dmg*BR_T.me[G.cls][k],BR_T.cap[k]))*fgPow(e,k,o)));if(e.net)duoHit(e,n,o);else n=brTough(e,n);e.hitBy=BR.me;e.hitT=G.time;e.hurtT=.12;brOpen(e,.8);brDodge(e,P);if(k<2){brChargeHit(BR.me,e,n);brHuntHit(BR.me,e,n)}if(!e.net)brThorns(e,BR.me,n);
  const g=Math.min(e.guard,n);e.guard-=g;if(g)brShieldHit(e,e.guard);const left=Math.max(0,Math.round(n-g));if(!left){popNum(e.x,3,e.z,'shield','dot','#6fd8ff');e.flash.value=.7;sfx('freeze');return 0}brImpact(e,k>0&&n>=14||n>=26,o.x,o.z,BR.me);return left}

/* ---- setup screen ---- */
const BR_TYPES=['duos','trios','solo'];
const BR_MAP_INFO={
  mix:{name:'random map',desc:'shuffles a fresh arena every match so you never play the same one twice.'},
  court:{name:'star court',desc:'bright academy courtyard with jump pads, stone arches, and open center lanes.'},
  forest:{name:'hollow wood',desc:'deep forest clearings, thick ambush bushes, and a roaming guardian.'},
  bay:{name:'frozen bay',desc:'slick ice sheets, snowdrifts, and narrow bridge crossings.'},
  sands:{name:'sleeping sands',desc:'sunlit desert ruins, shifting gusts, and hidden oasis loot.'},
  fair:{name:'crooked fair',desc:'carnival tents, bounce pads, and tight flanking alleys.'}
};
/* the map viewer: the place itself, in 3D, turning slowly. Switching maps transitions straight into the live rotating 3D view with no still image.
   "random" cycles through the live maps one by one on a loop. */
const MV={id:null,order:['mix','court','forest','bay','sands','fair'],mixIdx:0};
const MV_MIX_MS=2200;
const brMapPic=(id,l)=>`./assets/maps/${id}${l?'-l.webp?v=1':'.webp?v=2'}`;
function mvAir(id){const v=$('mapView');if(!v)return;for(const q of v.querySelectorAll('.air'))q.remove();const air=brAir(id,14);if(air)v.append(air)}
function mvSnap(){const src=renderer.domElement,w=src.width,h=src.height;if(!w||!h)return null;composer.render();const c=document.createElement('canvas');c.width=w;c.height=h;c.style.cssText='position:absolute;inset:0;width:100%;height:100%;pointer-events:none';c.getContext('2d').drawImage(src,0,0,w,h);return c}
function mvAnim(dir,first){const c=renderer.domElement;for(const a of c.getAnimations())a.cancel();c.animate(first?[{opacity:0,transform:'scale(1.03)'},{opacity:1,transform:'none'}]:[{opacity:.35,transform:`translateX(${2.2*dir}%) scale(1.05)`},{opacity:1,transform:'none'}],{duration:first?260:280,easing:'cubic-bezier(.2,.8,.2,1)'})}
function mvWarmMix(){
  const maps=MV.order.slice(1);
  maps.forEach((k,i)=>{if(BR_MAPS[k]&&!BR_MAPS[k].g)setTimeout(()=>{if(!G.pick||$('cls').dataset.step!=='map'||MV.id!=='mix'||BR_MAPS[k].g)return;const active=MVL.id;brMapUse(k);mvRound(true);brMapUse(active||'court');mvRound(true);if(BRM.g)BRM.g.visible=true},300*(i+1))})}
function mvMixNext(){
  clearTimeout(MVL.mixTimer);
  if(!G.pick||$('cls').dataset.step!=='map'||MV.id!=='mix')return;
  const maps=MV.order.slice(1);MV.mixIdx=(MV.mixIdx+1)%maps.length;
  const next=maps[MV.mixIdx],snap=mvSnap(),v=$('mapView');
  mvLive(next,true);mvAir(next);
  if(snap&&v){v.prepend(snap);snap.animate([{opacity:1},{opacity:0}],{duration:420,easing:'cubic-bezier(.4,0,.2,1)',fill:'forwards'}).finished.then(()=>snap.remove()).catch(()=>snap.remove())}
  MVL.mixTimer=setTimeout(mvMixNext,MV_MIX_MS)}
function brMapView(id,dir){
  if(MV.id===id)return;const first=!MV.id;MV.id=id;
  clearTimeout(MVL.timer);clearTimeout(MVL.mixTimer);
  if(id==='mix'){
    const maps=MV.order.slice(1);MV.mixIdx=0;const show=maps[MV.mixIdx];
    mvLive(show);mvAir(show);mvAnim(dir,first);mvWarmMix();
    MVL.mixTimer=setTimeout(mvMixNext,MV_MIX_MS);
  }else{mvLive(id);mvAir(id);mvAnim(dir,first)}
  if(!first)$('mapSay').animate([{opacity:0,transform:`translateX(${28*dir}px)`},{opacity:1,transform:'none'}],{duration:360,delay:80,easing:'cubic-bezier(.2,.8,.2,1)',fill:'backwards'})}
/* angle, how far, how high, what height it looks at: tests/steps/tiles.js takes the pictures from these, a little lower */
const MV_CAM={court:[.5,20,7.6,2.7],forest:[.5,24,9.5,3.6],bay:[.62,27,9.5,4.4],sands:[.62,30,10.5,5],fair:[.04,24.5,8.2,4.2]};
const MVL={on:false,id:null,a:0,hid:[],box:22,timer:0,mixTimer:0};
/* a match only ever looks at the map from one corner, so the cliffs and their woods stand on two sides. Turning all the way round needs the other two: a
   half-turned copy, only ever shown in here */
function mvRound(on){
  for(const k in BR_MAPS){const g=BR_MAPS[k].g;if(g&&g.userData.round)g.userData.round.visible=false}
  const g=on&&BRM.g;if(!g)return;let r=g.userData.round;
  if(!r){r=new THREE.Group();r.rotation.y=Math.PI;for(const o of g.children.filter(o=>o.userData.backdrop)){const c=o.clone();if(c.isMesh){c.material=o.material.clone();c.material.color.multiplyScalar(.8)}r.add(c)} /* a shade darker: over there no mountains stand on them, and a pale one melts into the sky */g.add(r);g.userData.round=r}
  r.visible=true}
function mvLive(id,keepAngle){
  if(!G.pick||$('cls').dataset.step!=='map'||(MV.id!==id&&MV.id!=='mix')||!MV_CAM[id])return;
  pickArena(false);
  if(!MVL.on){MVL.on=true;MVL.box=sun.shadow.camera.right}
  for(const o of MVL.hid)o.visible=true;brMapShow(true,id);
  const keep=new Set([BRM.g,camera,sun.target,...Object.values(ENV)]);MVL.hid=scene.children.filter(o=>o.visible&&!o.isLight&&!keep.has(o));for(const o of MVL.hid)o.visible=false;
  mvRound(true);BRM.curtain.visible=false;BRU.uBrH.value.z=0;BRU.uBrS.value.z=999;BRU.uBrN.value.z=0;for(const v of BRU.uBrB.value)v.set(0,0,0);for(const r of BR_ROOMS){r.fade.value=0;if(r.roof)r.roof.visible=true}
  const c=sun.shadow.camera;c.left=c.bottom=-34;c.right=c.top=34;c.far=160;c.updateProjectionMatrix();renderer.shadowMap.autoUpdate=true;renderer.shadowMap.needsUpdate=true;
  MVL.id=id;if(!keepAngle)MVL.a=MV_CAM[id][0];G.still=false}
/* leaving the viewer: everything the way it was */
function mvOff(){
  clearTimeout(MVL.timer);clearTimeout(MVL.mixTimer);MV.id=null;if($('mapView'))$('mapView').textContent='';G.still=false;
  if(typeof renderer!=='undefined'&&renderer.domElement)for(const a of renderer.domElement.getAnimations())a.cancel();
  if(!MVL.on)return;MVL.on=false;mvRound(false);for(const o of MVL.hid)o.visible=true;MVL.hid=[];if(BRM.curtain)BRM.curtain.visible=true;
  const c=sun.shadow.camera;c.left=c.bottom=-MVL.box;c.right=c.top=MVL.box;c.updateProjectionMatrix();camera.fov=30;camera.far=300;camera.updateProjectionMatrix();brMapShow(true)}
function mvCam(dt){
  const[,d,y,l]=MV_CAM[MVL.id],a=MVL.a+=dt*.11,fov=2*Math.atan(Math.tan(24*Math.PI/180)*Math.min(1,16/9/(VW()/VH())))*180/Math.PI;
  camT.set(0,0,0);camera.position.set(Math.sin(a)*d,y,Math.cos(a)*d);camera.lookAt(0,l-2.4,0);if(Math.abs(camera.fov-fov)>.01||camera.far!==700){camera.fov=fov;camera.far=700;camera.updateProjectionMatrix()}
  sun.target.position.set(0,0,0);sun.position.copy(SUN_OFF);BRU.uBrT.value=performance.now()/1000}
function brMapStep(d){const L=MV.order,i=L.indexOf(BR.pick);$('brMapRow').querySelector(`[data-map="${L[(i+d+L.length)%L.length]}"]`).click()}
function royaleRenderSetup(){
  if(!BR_KEYS.includes(G.cls))G.cls='sword';
  if(!BR_TYPES.includes(BR.type))BR.type='solo';
  $('brCount').textContent=BR.type;$('brRiv').setAttribute('aria-label',`match mode: ${BR.type}`);
  const mr=$('brMapRow');if(mr)for(const b of mr.children){const on=b.dataset.map===BR.pick;b.classList.toggle('on',on);b.setAttribute('aria-pressed',on)}
  const info=BR_MAP_INFO[BR.pick]||BR_MAP_INFO.mix;
  $('mapName').textContent=info.name;$('mapDesc').textContent=info.desc;
  {const n=MV.order.length,a=MV.order.indexOf(MV.id),b=MV.order.indexOf(BR.pick),k=(b-a+n)%n;if(UI.scr==='modes'&&$('cls').dataset.step==='map'&&b>=0)brMapView(BR.pick,k<=n/2?1:-1)}
  if(UI.scr==='modes'&&!BR.on)brMapThumbsInit()}
/* a map tile is one still picture of the place (taken by tests/steps/tiles.js) and a little of its own weather drifting over it: snow, sand, leaves, paper.
   Nothing turns and nothing fades. The random tile shows a slice of each */
const BR_THUMBS={im:{},air:{court:['#ffc2d4','#e8f3b0'],forest:['#ffb347','#e88a2e'],bay:['#ffffff','#ffffff'],sands:['#fff0c4','#ffe2a0'],fair:['#ffd66f','#7fe0d6','#ff9fb8']}};
function brMapThumbsInit(){
  const mr=$('brMapRow'),T=BR_THUMBS;if(!mr||T.on)return;T.on=true;const ids=Object.keys(BR_MAPS).filter(id=>!BR_MAPS[id].wild),tiles=[...mr.querySelectorAll('[data-map]')].map(b=>[b.dataset.map,b.querySelector('.scene')]);
  const paint=(m,c,x,w)=>{const H=c.canvas.height,k=Math.max(w/m.naturalWidth,H/m.naturalHeight),sw=w/k,sh=H/k;c.drawImage(m,(m.naturalWidth-sw)/2,(m.naturalHeight-sh)*.42,sw,sh,x,0,w,H)};
  for(const[i,id]of ids.entries()){const m=T.im[id]=new Image();m.onload=()=>{for(const[k,s]of tiles){const c=s.querySelector('canvas').getContext('2d'),W=c.canvas.width,w=W/ids.length;if(k===id)paint(m,c,0,W);else if(k==='mix'){paint(m,c,i*w,w);if(i){c.fillStyle='#F6F0E1';c.fillRect(i*w-2,0,4,c.canvas.height)}}}};m.src=brMapPic(id);new Image().src=brMapPic(id,1)}
  for(const[id,s]of tiles){const a=brAir(id,6);if(a)s.append(a)}}
/* the place's own weather, drifting across a picture of it */
function brAir(id,n){const l=BR_THUMBS.air[id];if(!l)return null;const a=document.createElement('span');a.className='air '+id;a.setAttribute('aria-hidden','true');for(let i=0;i<n;i++){const e=document.createElement('i'),t=7+(i*2.3)%4;e.style.cssText=`--y:${8+i*37%78}%;--t:${t}s;--w:${-(i*3.1%t)}s;--c:${l[i%l.length]};--s:${(.8+i%3*.25).toFixed(2)}`;a.append(e)}return a}
function startRoyale(){if(washBusy||!G.title)return;audio();landscapeLock();screenWash(()=>{G.mode='royale';SV.s.sel.char=G.cls;persist();startGame()})}
{
  document.querySelectorAll('[data-face]').forEach(i=>{i.innerHTML=brHead(i.dataset.face)});
  $('brGo').onclick=startRoyale;
  $('brRiv').onclick=()=>{audio();BR.type=BR_TYPES[(BR_TYPES.indexOf(BR.type)+1)%BR_TYPES.length];brStore();royaleRenderSetup()};
  $('brMapRow').addEventListener('click',ev=>{const b=ev.target.closest('[data-map]');if(!b)return;audio();BR.pick=b.dataset.map;brStore();royaleRenderSetup()});
  $('brAuto').addEventListener('click',()=>{brSetAuto(!BR.auto);$('brAuto').blur()});
  $('brEdit').onclick=()=>{enterMenus();SCR.go('modes')};
}
if(UI.scr==='landing')menuArena(true,true); /* the menu opened before the arena's own scripts had loaded */
