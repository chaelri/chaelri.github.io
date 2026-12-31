'use strict';
/* ================= royale: rivals use your skills =================
   A rival is a stand-in for another player, so its E, R, F and basic attacks are the same moves you have: same shapes, ranges, cooldowns, timings and
   damage (BR_DMG was measured from your own hits on a rival, tests/steps/kits.js). If a kit changes for you, change it here too.
     Kael  E whirl 1.2 s     R cleave + magma lane        F inferno rush: one target, eight passes, one thrust
     Wren  E piercing shot   R thorn vine, roots 2.4 s    F deadeye: 1.75 s draw, one huge arrow
     Sol   E rally flag 9 s  R vortex: pull, stun, mark   F healing standard */
const BR_DMG={sword:{basic:[13,13,21],whirl:7.7,rock:20,lane:2,pass:5,stab:28.6},bow:{basic:5.5,crit:13,snipe:50,snare:26,ult:80},support:{basic:13.5,pull:41},veya:{basic:5,bloom:2.8,venom:1.3,seed:10,ultBloom:4.2},rook:{basic:5.5,chain:3.5,wire:4,rail:12,cage:4.8}};
const BR_CDS={sword:{b:.6,E:()=>ACD.whirl(1),R:()=>ACD.cleave(1)},bow:{b:.8,E:()=>ACD.snipe(1),R:()=>ACD.snare()},support:{b:.6,E:()=>SOL_RALLY.duration,R:()=>SOL_AEGIS.cd},veya:{b:.68,E:()=>VY_CFG.briarCD,R:()=>VY_CFG.seedCD},rook:{b:.64,E:()=>RK_CFG.tripCD,R:()=>RK_CFG.railCD}};
/* [seconds, when it lands] */
const BR_ACT={swing:[.4,.17],whirl:[1.2,0],cleave:[.95,0],shot:[.62,.4],snipe:[.55,.25],snare:[.45,.05],sweep:[.46,.19],pull:[.68,.28],rally:[1.08,.52],spit:[.44,.16],briar:[.48,.22],seed:[.48,.22],zap:[.40,.14],tripwire:[.44,.18],railrush:[.36,.06],ultsword:[99,0],ultbow:[2.5,1.75],ultsupport:[1.65,1.04],ultveya:[1.85,.82],ultrook:[1.75,.76]};
const BRK={vines:[],vorts:[],marks:[],flags:[],lanes:[],blooms:[],spits:[],wires:[],cages:[],venoms:[]};
const brDmg=(b,n)=>n*fgBot(b)*BR_LOOT.power.v[b.gear.power]*(1+brHK(b,'dmg'))*(b.rally>0?SOL_RALLY.damage:1)*(b.cls==='rook'&&b.staticN>0?1+b.staticN*RK_CFG.staticDmg:1);

function brAct(b,k,f){
  if(MP.on&&!b.net)duoBotAct(b,k,f);
  const face=Math.atan2(f.x-b.x,f.z-b.z),[len,at]=BR_ACT[k==='ult'?'ult'+b.cls:k];brOpen(b,Math.min(len,3)+.5);
  const a=b.act={k,t:0,len,at,f,face,hit:false,tick:0,n:b.cls==='sword'||b.cls==='bram'?b.swings%3:b.swings%2,p0:brRead(b),wa:0,wfx:0};b.face=face;const M=BOT_MOVES[k==='ult'?'ult'+b.cls:k];if(M){if(k==='ult')b.ult=0;if(M.start)M.start(b,a,f);return}
  if(k==='cleave'){brTeleLane(b.x,b.z,face,11,.34);BRK.lanes.push({...kMagma(b.x,b.z,face),b,x:b.x,z:b.z,face,t:0,tk:0,life:4})}
  else if(k==='snipe')brTeleLane(b.x,b.z,face,16,at,.32);
  else if(k==='ult'){b.ult=0;if(b.sword)Object.assign(a,{phase:'flurry',hits:0,acc:0,lx:f.x,lz:f.z,cw:0,segs:[],pt:0}),f.isMe&&brUlting(f)||brSeize(f);if(b.cls==='bow'){brTeleLane(b.x,b.z,face,26,at,.6)}if(b.cls==='veya'){brTele(f.x,f.z,0,Math.PI,4.5,at,0x92fba5)}if(b.cls==='rook'){brTele(b.x,b.z,0,Math.PI,RK_CFG.cageR,at,0x94faff)}if(b.shown)sfx('levelUp')}
  else if(k==='briar'){brTele(f.x,f.z,0,Math.PI,3.5,at,0x92fba5)}
  else if(k==='railrush'){const d=Math.min(8.5,Math.hypot(f.x-b.x,f.z-b.z)+2.8);let ex=b.x,ez=b.z;for(let s=1;s<=14;s++){const nx=clamp(b.x+Math.sin(face)*d*s/14,-BR_ARENA+1,BR_ARENA-1),nz=clamp(b.z+Math.cos(face)*d*s/14,-BR_ARENA+1,BR_ARENA-1);if(brBad(nx,nz,.55))break;ex=nx;ez=nz}a.dash={a:{x:b.x,z:b.z},b:{x:ex,z:ez},hit:new Set()};b.inv=.36;brTeleLane(b.x,b.z,face,Math.hypot(ex-b.x,ez-b.z),.24,.55)}
  if(b.shown&&'swing sweep whirl cleave'.includes(k))sfx('swing')}

/* everyone in an area takes the hit (walls stop it) */
const brPrey=b=>[...brFoes(b),...enemies.filter(e=>(e.isGuardian||e.isPest)&&e.state!=='dead')];
function brArea(b,x,z,r,dmg,{face=null,arc=0,el=b.el,then}={}){let n=0;
  for(const f of brPrey(b)){const dx=f.x-x,dz=f.z-z,d=Math.hypot(dx,dz);
    if(d>r+(f.isMe?.35:f.T.r*.6)||face!==null&&d>.9&&angDiff(face,Math.atan2(dx,dz))>arc||!brClear(x,z,f.x,f.z)||brBlocked(f))continue;n++;brStrike(b,f,dmg,x,z,el);if(then&&brUp(f)&&!b.isPeer)then(f)}
  return n}
function brStrike(b,f,dmg,x,z,el,hold){
  if(b.isPeer||f.net)return; /* two players: the other phone says what its hero hits, and what hits its hero */
  if(brBlocked(f))return;
  if(f.brMark&&f.brMark.by===b&&f.brMark.until>G.time)dmg*=SOL_AEGIS.vuln;
  if(typeof vyVulnMult==='function')dmg*=vyVulnMult(f);
  if(hold)dmg=Math.min(dmg,f.hp-1);dmg=Math.round(dmg);if(dmg<1)return;
  brChargeHit(b,f,dmg);brHuntHit(b,f,dmg);if(f.isMe)brHurtMe(dmg,b,x,z,el);else brHurt(f,dmg,b)}
const brStunned=(f,s)=>{if(f.isMe){if(P.inv<=.13&&!(P.roll>0)){BR.rootT=Math.max(BR.rootT,s);BR.stunT=Math.max(BR.stunT||0,s)}}else if(!f.net)f.stun=Math.max(f.stun||0,s)};

function brActTick(b,dt){
  const a=b.act,D=BR_DMG[b.cls],sn=Math.sin(b.face),cs=Math.cos(b.face);a.t+=dt;
  const M=BOT_MOVES[a.k==='ult'?'ult'+b.cls:a.k];if(M){if(M.tick)M.tick(b,a,dt);if(!a.hit&&a.t>=a.at){a.hit=true;if(M.hit)M.hit(b,a);if(a.k!=='veil')brNoise(b,b.x,b.z,16)}if(a.t>=a.len&&b.act===a)b.act=null;return}
  if(a.k==='whirl'){a.wa+=dt*20*clamp(Math.min(a.t/.15,(a.len-a.t)/.2));if((a.wfx-=dt)<=0){a.wfx=.07;brSlash(b,0,1,{ang:b.face+a.wa+Math.PI/2-1,rev:.05,life:.2})}
    if((a.tick-=dt)<=0&&a.t<1.15){a.tick=.15;brArea(b,b.x,b.z,2.9,brDmg(b,D.whirl));if(b.shown&&Math.random()<.4)sfx('swing')}}
  else if(a.k==='railrush'&&a.dash){
    const d=a.dash,u=clamp((a.t-a.at)/.24);
    if(a.t>=a.at){
      if(!b.net){b.x=d.a.x+(d.b.x-d.a.x)*u;b.z=d.a.z+(d.b.z-d.a.z)*u}
      for(const f of brPrey(b)){if(d.hit.has(f)||Math.hypot(f.x-b.x,f.z-b.z)>1.4+(f.isMe?.35:f.T.r))continue;d.hit.add(f);const combo=f.brCond&&f.brCond.by===b&&f.brCond.until>G.time;brStrike(b,f,brDmg(b,D.rail*(combo?2.0:1)),d.a.x,d.a.z,'water');if(b.shown)rkZap(b,f,combo);if(combo){f.brCond=null;if(f.isMe){P.cond=0;if(typeof rkSelfShock==='function')rkSelfShock(1.25,true)}else if(typeof rkShock==='function')rkShock(f,1.25,true);if(brUp(f)&&!b.isPeer)brStunned(f,.65);if(brNear(f.x,f.z)){rkSkyBolt(f.x,f.z,true);popNum(f.x,3.2,f.z,'short circuit!','say','#ffdf6b');sfx('slam')}b.staticN=Math.min(RK_CFG.staticMax,(b.staticN||0)+2)}else{f.brCond={by:b,until:G.time+RK_CFG.condDur};if(f.isMe){if(typeof rkSelfCond==='function')rkSelfCond(RK_CFG.condDur);if(typeof rkSelfShock==='function')rkSelfShock(.72,false)}else if(typeof rkShock==='function')rkShock(f,.72,false);b.staticN=Math.min(RK_CFG.staticMax,(b.staticN||0)+1)}b.staticT=RK_CFG.staticDur}
      if(!a.hit&&u>=1){a.hit=true;brAddWire(b,d.a,d.b,2.4);if(b.shown)sfx('spark')}
    }
  }
  else if(a.k==='ult'&&b.sword){brRush(b,a,dt);return}
  else if(!a.hit&&a.t>=a.at){a.hit=true;
    if(a.k==='swing'){brArea(b,b.x,b.z,2.7,brDmg(b,D.basic[a.n]),{face:b.face,arc:1.1});if(a.n===2){if(b.shown){kStreak(b.x+sn*1.4,b.z+cs*1.4,b.face,3.2,.7,.25,1.15);sfx('slam')}}else brSlash(b,a.n?-.35:.35,a.n?1:-1);b.swings++}
    else if(a.k==='sweep'){if(brArea(b,b.x,b.z,2.8,brDmg(b,D.basic),{face:b.face,arc:1.3})&&++b.hum>=SOL_HUM.every){b.hum=0;brMend(b,SOL_HUM.heal)}brRibbon(b,a.n%2?1:-1);b.swings++}
    else if(a.k==='shot')brShoot(b,{tgt:a.f,speed:26,size:1.15,basic:true,crit:++b.shotsN%3===0});
    else if(a.k==='snipe')brShoot(b,{ang:a.face,speed:40,size:2.6,dmg:brDmg(b,D.snipe),far:26,pierce:true});
    else if(a.k==='snare'){BRK.vines.push({...wrVine(b.x,b.z,a.f.x,a.f.z),b,f:a.f});if(b.shown)sfx('root')}
    else if(a.k==='pull')brVortex(b);
    else if(a.k==='rally'){b.rally=SOL_RALLY.duration;brFlag(solGround.flag,b,.55,SOL_RALLY.duration);if(b.shown){solPulse(b.x,b.z,SOL_RALLY.color);ringFx(b.x,b.z,SOL_RALLY.color,.22,2.5,.55,.84);sfx('slam')}}
    else if(a.k==='spit'){brSpit(b,a.f)}
    else if(a.k==='briar'){skv(b,'veya')?brAddBloom(b,a.f.x,a.f.z,4.3,6.2,false):brAddBloom(b,a.f.x,a.f.z,3.0,4.2,false);if(b.shown)sfx('root')}
    else if(a.k==='seed'){brSeedBurst(b,a.f)}
    else if(a.k==='zap'){brZapChain(b,a.f)}
    else if(a.k==='tripwire'){const dx=Math.sin(a.face),dz=Math.cos(a.face);brAddWire(b,{x:clamp(a.f.x-4.0*dz,-BR_ARENA+1,BR_ARENA-1),z:clamp(a.f.z+4.0*dx,-BR_ARENA+1,BR_ARENA-1)},{x:clamp(a.f.x+4.0*dz,-BR_ARENA+1,BR_ARENA-1),z:clamp(a.f.z-4.0*dx,-BR_ARENA+1,BR_ARENA-1)},4.0);if(b.shown)sfx('spark')}
    else if(a.k==='ult'){
      if(b.cls==='support'){brMend(b,SOL_HEAL.initial);b.guard=Math.max(b.guard,Math.round(b.max*SOL_HEAL.shield));b.healT=SOL_HEAL.duration;b.healN=1;brFlag(solSky.flag,b,2.75,SOL_HEAL.duration);if(b.shown){ringFx(b.x,b.z,SOL_HEAL.color,.28,2.5,.6,.82);sfx('heal')}}
      else if(b.cls==='veya'){b.garden=VY_CFG.gardenDur;const cx=(b.x+a.f.x)/2,cz=(b.z+a.f.z)/2;for(let j=0;j<3;j++){const ang=a.face+j*Math.PI*2/3,bx=clamp(cx+3.4*Math.sin(ang),-BR_ARENA+1.6,BR_ARENA-1.6),bz=clamp(cz+3.4*Math.cos(ang),-BR_ARENA+1.6,BR_ARENA-1.6);if(brNear(b.x,b.z))vyVineLance(b.x,b.z,bx,bz,()=>brAddBloom(b,bx,bz,3.5,VY_CFG.gardenDur,true));else brAddBloom(b,bx,bz,3.5,VY_CFG.gardenDur,true)}if(b.shown){ringFx(b.x,b.z,0x92fba5,.4,7,.55,.92);shake=Math.max(shake,.36);sfx('slam');sfx('nova')}}
      else if(b.cls==='rook'){b.staticN=RK_CFG.staticMax;b.staticT=RK_CFG.staticDur;const g=rkCageGroup();g.position.set(b.x,0,b.z);BRK.cages.push({b,g,t:0,dur:RK_CFG.cageDur,tick:.24});if(b.shown){ringFx(b.x,b.z,0x94faff,.4,RK_CFG.cageR*1.2,.45,.92);shake=Math.max(shake,.36);sfx('slam');sfx('nova')}}
      else{brShoot(b,{ang:a.face,speed:40,size:4.6,dmg:brDmg(b,D.ult),far:40,pierce:true,glow:true});if(b.shown){ringFx(b.x,b.z,0xffdb7b,.4,3,.4,.9);shake=Math.max(shake,.35);sfx('slam')}}}
    brNoise(b,b.x,b.z,16)}
  else if(a.k==='ult'&&b.cls==='bow'){b.face=a.face;if(b.shown&&!a.hit&&Math.random()<.5)trail(b.x+sn*.8+rnd(-.5,.5),1.1+rnd(-.4,.4),b.z+cs*.8+rnd(-.5,.5),'gold',.4,.8)}
  if(a.t>=a.len)b.act=null}

/* Kael's F, step for step the one in kael.js (kPass, kPassTick, kFlare, kStab) */
function brRush(b,a,dt){
  const f=a.f,D=BR_DMG.sword;if(brUp(f)){a.lx=f.x;a.lz=f.z}a.pt+=dt;a.acc-=dt;
  const chase=()=>{const dx=a.lx-b.x,dz=a.lz-b.z,d=Math.hypot(dx,dz)||1;b.face=Math.atan2(dx,dz);if(d>1.6){const s=Math.min(26*dt,d-1.6);b.x+=dx/d*s;b.z+=dz/d*s}return d<=2.3};
  const pass=()=>{const i=a.hits++;if(a.base===undefined)a.base=Math.atan2(b.x-a.lx,b.z-a.lz);const q=a.base+(i%2?0:Math.PI)+KFAN[i%KFAN.length],lim=BR_ARENA-.7;a.acc=KGAP;
    a.pass={t:0,x0:b.x,z0:b.z,x1:clamp(a.lx+Math.sin(q)*2.1,-lim,lim),z1:clamp(a.lz+Math.cos(q)*2.1,-lim,lim),cut:false};if(b.shown){brGhost(b);sfx('roll')}};
  if(a.phase==='flurry'){
    if(!a.hits){if((chase()||a.t>1.6)&&a.acc<=0)pass()}
    else if(!a.pass&&a.acc<=0){if(a.hits<KPASS&&brUp(f)&&f.hp>1)pass();else{a.phase='cross';a.acc=.34;if(b.shown){a.segs.forEach(([p,q],i)=>stabLine(p,q,.14,.4,i*.018));ringFx(a.lx,a.lz,0xffa23c,.4,4,.5,.55);shake=Math.max(shake,.3);sfx('nova')}}}
    const s=a.pass;if(s){s.t+=dt;const k=Math.min(1,s.t/KDASH),e=ease(k),yaw=Math.atan2(s.x1-s.x0,s.z1-s.z0);b.x=s.x0+(s.x1-s.x0)*e;b.z=s.z0+(s.z1-s.z0)*e;b.face=yaw;
      if(!s.cut&&k>=.5){s.cut=true;const alt=a.hits%2===0;a.pose=alt?SK_T.basic2:SK_T.basic;a.pt=0;a.p0=brRead(b);
        if(b.shown){const p=new THREE.Vector3(s.x0,1.15,s.z0),q=new THREE.Vector3(s.x1,1.15,s.z1);brSlash(b,alt?-.45:.45,alt?1:-1);stabLine(p,q,.05,.5);kStreak(a.lx,a.lz,yaw,6,.4,.4,1.15,alt?0xffd9a0:0xff7a45);a.segs.push([p,q]);sfx('swing')}
        if(brUp(f)&&Math.hypot(f.x-b.x,f.z-b.z)<3.4){if(f.isMe)P.inv=0;brStrike(b,f,brDmg(b,D.pass),s.x0,s.z0,'fire',true)}}
      if(k>=1)a.pass=null}}
  else if(a.phase==='cross'){a.cw+=dt;const near=chase();if(a.acc<=0&&(near||a.cw>.9)){a.phase='stab';a.pose=SK_T.dash;a.pt=0;a.p0=brRead(b)}}
  else{if(a.pt<.2){b.x+=Math.sin(b.face)*9*dt;b.z+=Math.cos(b.face)*9*dt}
    if(!a.struck&&a.pt>=.14){a.struck=true;const hit=brUp(f)&&Math.hypot(f.x-b.x,f.z-b.z)<3.6;if(b.shown){kStreak(b.x+Math.sin(b.face)*1.6,b.z+Math.cos(b.face)*1.6,b.face,4.2,.9,.3,1.15);shake=Math.max(shake,.35);sfx('slam')}if(hit){if(f.isMe)P.inv=0;brStrike(b,f,brDmg(b,D.stab),b.x,b.z,'fire');if(brUp(f))brStunned(f,1)}}
    if(a.pt>1.05)b.act=null}
  brOpen(b,.6)}

/* Sol's R: the same well as solAegis(), pulling everybody who is not him */
function brVortex(b){const x=clamp(b.x+Math.sin(b.face)*2.4,-BR_ARENA+2.2,BR_ARENA-2.2),z=clamp(b.z+Math.cos(b.face)*2.4,-BR_ARENA+2.2,BR_ARENA-2.2);BRK.vorts.push({b,cx:x,cz:z,...solWell(x,z,SOL_AEGIS.range,SOL_AEGIS.pullDur)});if(brNear(x,z)){ringFx(x,z,SOL_AEGIS.color,SOL_AEGIS.range,.4,.58,.9);sfx('slam')}}
function brFlag(src,b,y,life){if(!brNear(b.x,b.z,0))return;const g=src.clone();g.visible=true;g.position.set(b.x,y,b.z);scene.add(g);BRK.flags.push({g,t:0,life,y,air:y>2})}
function brTickKits(dt){
  for(const v of BRK.vines){if(!brUp(v.f)&&!v.landed){v.dead=1;wrVineDrop(v);continue}
    const r=wrVineTick(v,dt,v.f.x,v.f.z);
    if(r==='hit'){const f=v.f;v.landed=true;if(!(f.isMe?P.roll>0:f.rollT>0)&&!brBlocked(f)){brStrike(v.b,f,brDmg(v.b,BR_DMG.bow.snare),v.start.x,v.start.z,'nature');if(brUp(f)&&!f.net&&!v.b.isPeer){if(f.isMe){BR.rootT=Math.max(BR.rootT,2.4);wrRoot({g:hero.g,x:P.x,z:P.z,T:{r:.55,size:1.2}})}else wrRoot(f)}}if(brNear(f.x,f.z))sfx('root')}
    else if(r==='done'){v.dead=1;wrVineDrop(v)}}
  BRK.vines=BRK.vines.filter(v=>!v.dead);
  for(const v of BRK.vorts){solWellSpin(v,dt);
    for(const f of brFoes(v.b)){const dx=v.cx-f.x,dz=v.cz-f.z,d=Math.hypot(dx,dz);if(d>=v.r||d<=.75||brInvul(f)||f.isMe&&P.roll>0||!brClear(v.cx,v.cz,f.x,f.z))continue;const o=f.isMe?P:f,s=Math.min(d-.7,13.5*dt);o.x+=dx/d*s;o.z+=dz/d*s;
      if(brNear(o.x,o.z)&&(f.isMe||f.g.visible)&&G.time-(o.pullPopT??-9)>.8){o.pullPopT=G.time;popNum(o.x,KA.ult?1.8:3.15,o.z,'pulled','say')}}
    if(!v.marked&&v.t>=v.dur*.55){v.marked=true;brArea(v.b,v.cx,v.cz,v.r,brDmg(v.b,BR_DMG.support.pull),{el:'gem',then:f=>{if(!(f.isBot||f.isMe)||f.isMe&&P.roll>0)return;brStunned(f,SOL_AEGIS.stun);brMarkOn(v.b,f)}})}
    if(v.t>=v.dur){solDispose(v.group);v.dead=1}}
  BRK.vorts=BRK.vorts.filter(v=>!v.dead);
  for(const m of BRK.marks){const f=m.f;if(!brUp(f)||f.brMark!==m.k||m.k.until<G.time){solDispose(m.mesh);m.dead=1;continue}m.mesh.visible=f.isMe||f.g.visible;m.mesh.position.set(f.x,3.3+Math.sin(G.time*7)*.1,f.z);m.mesh.rotation.y+=dt*4.5}
  BRK.marks=BRK.marks.filter(m=>!m.dead);
  for(const o of BRK.flags){o.t+=dt;if(o.air){o.g.position.y=o.y+.11*Math.sin(G.time*3);o.g.rotation.y+=dt*.5}if(o.t>=o.life){scene.remove(o.g);o.dead=1}}
  BRK.flags=BRK.flags.filter(o=>!o.dead);
  /* magma: every rock lands in turn and hits who is there, then the lane burns and slows for four seconds */
  for(const l of BRK.lanes){l.t+=dt;const c=l.mat.uniforms.uB.value.lerpColors(KC1,KC2,.5+.5*Math.sin(l.t*5.5));void c;const fade=clamp((l.life-l.t)/.5);
    for(const r of l.rocks){const u=r.userData,k=clamp((l.t-u.ap)/.2),g=(1-Math.pow(1-k,3))*fade;r.scale.set(u.s[0]*g,u.s[1]*g,u.s[2]*g);r.visible=g>0;
      if(!u.hit&&l.t>=u.ap&&!BR.over){u.hit=true;l.hit??=new Set();for(const f of brPrey(l.b))if(!l.hit.has(f)&&Math.hypot(f.x-r.position.x,f.z-r.position.z)<2+(f.isMe?.2:f.T.r)&&brClear(l.x,l.z,f.x,f.z)){l.hit.add(f);brStrike(l.b,f,brDmg(l.b,BR_DMG.sword.rock),l.x,l.z,'fire')}}}
    if(!l.boom&&l.t>.3){l.boom=true;if(brNear(l.x,l.z)){shake=Math.max(shake,.15);sfx('slam')}}
    if((l.tk-=dt)<=0&&l.t>.4&&l.t<l.life-.3&&!BR.over){l.tk=.4;for(const f of brPrey(l.b))if(brInLane(l.x,l.z,l.face,f)&&brClear(l.x,l.z,f.x,f.z)){if(!brInvul(f))f.kSlow=G.time+.7;brStrike(l.b,f,brDmg(l.b,BR_DMG.sword.lane),l.x,l.z,'fire')}}
    if(l.t>=l.life){brMagmaDrop(l);l.dead=1}}
  BRK.lanes=BRK.lanes.filter(l=>!l.dead);
  /* Veya rival/peer spore projectiles, blooms & venom */
  for(const s of BRK.spits){
    s.t+=dt;const f=clamp(s.t/.26),tx=brUp(s.f)?s.f.x:s.tx,tz=brUp(s.f)?s.f.z:s.tz;
    s.g.position.set(s.sx+(tx-s.sx)*f,1.3+Math.sin(Math.PI*f)*1.2,s.sz+(tz-s.sz)*f);s.g.rotation.y=s.t*18;s.g.visible=brNear(s.g.position.x,s.g.position.z);
    if(f>=1){if(brUp(s.f)){brVenomOn(s.b,s.f,1);brStrike(s.b,s.f,brDmg(s.b,BR_DMG.veya.basic),s.sx,s.sz,'nature');if(s.g.visible){ringFx(tx,tz,0x92fba5,.15,1,.22,.8);sfx('arrowHit')}}vyDispose(s.g);s.dead=1}
  }
  BRK.spits=BRK.spits.filter(s=>!s.dead);
  for(const bl of BRK.blooms){
    bl.t+=dt;const ok=clamp(bl.t/.28),sp=ok<1?1+2.2*Math.pow(ok-1,3)+1.2*Math.pow(ok-1,2):1,sc=Math.max(.001,Math.min(sp,(bl.dur-bl.t)*4));bl.g.scale.setScalar(sc);bl.bud.rotation.y=bl.t*(bl.ult?2.3:1.7);bl.bud.position.y=.24+.14*Math.sin(bl.t*5);if(bl.rm2)bl.rm2.rotation.z=-bl.t*1.6;bl.g.visible=brNear(bl.x,bl.z);
    bl.tick-=dt;if(bl.tick<=0&&bl.t<bl.dur-.1){bl.tick+=.75;if(bl.g.visible)ringFx(bl.x,bl.z,bl.ult?0xff7ac0:0x92fba5,.3,bl.r,.5,.7);
      brArea(bl.b,bl.x,bl.z,bl.r,brDmg(bl.b,bl.ult?BR_DMG.veya.ultBloom:BR_DMG.veya.bloom),{el:'nature',then:f=>{brVenomOn(bl.b,f,1);if(!bl.rooted.has(f)&&bl.t<.85){bl.rooted.add(f);if(f.isMe)BR.rootT=Math.max(BR.rootT,VY_CFG.hold);else brStunned(f,VY_CFG.hold)}}})}
    if(bl.t>=bl.dur){vyDispose(bl.g);bl.dead=1}
  }
  BRK.blooms=BRK.blooms.filter(bl=>!bl.dead);
  for(const v of BRK.venoms){
    if(!brUp(v.f)){v.dead=1;continue}
    v.left-=dt;v.tick-=dt*(v.b.garden>0?2:1);
    if(v.tick<=0){v.tick+=.65;brStrike(v.b,v.f,brDmg(v.b,BR_DMG.veya.venom*v.n),v.f.x,v.f.z,'nature');
      if(v.f.isMe){if(typeof vySelfVenomPulse==='function')vySelfVenomPulse()}
      else{v.f.shakeT=Math.max(v.f.shakeT||0,.11);if(v.f.isBot&&typeof brTint==='function')brTint(v.f,v.n>=3?0xff65a6:0x38f29c,.5);if(brNear(v.f.x,v.f.z))trail(v.f.x,1.1,v.f.z,'nature',.36,v.n>=3?1.5:1.2)}
      if(v.n>=3&&brUp(v.b)&&v.b.hp<v.b.max)brMend(v.b,VY_CFG.siphonShare*.83)}
    if(v.left<=0)v.dead=1;
  }
  BRK.venoms=BRK.venoms.filter(v=>!v.dead);
  /* Rook rival/peer tripwires & rotating Overclock cages */
  for(const w of BRK.wires){
    w.t+=dt;w.g.scale.y=Math.max(.001,Math.min(1,w.t*8,(w.dur-w.t)*6));w.g.visible=brNear((w.p1.x+w.p2.x)/2,(w.p1.z+w.p2.z)/2);
    w.tick-=dt;if(w.tick<=0&&w.t<w.dur-.1){w.tick+=.48;const dx=w.p2.x-w.p1.x,dz=w.p2.z-w.p1.z,len=dx*dx+dz*dz||1;
      for(const f of brPrey(w.own)){const u=clamp(((f.x-w.p1.x)*dx+(f.z-w.p1.z)*dz)/len),px=w.p1.x+dx*u,pz=w.p1.z+dz*u;
        if(Math.hypot(f.x-px,f.z-pz)<1+(f.isMe?.35:f.T.r)&&brClear(px,pz,f.x,f.z)){f.brCond={by:w.own,until:G.time+RK_CFG.condDur};if(f.isMe){if(typeof rkSelfCond==='function')rkSelfCond(RK_CFG.condDur);if(typeof rkSelfShock==='function')rkSelfShock(.75,false)}else if(typeof rkShock==='function')rkShock(f,.75,false);brStrike(w.own,f,brDmg(w.own,BR_DMG.rook.wire),px,pz,'water');if(brUp(f)&&!w.own.isPeer&&!(w.held??=new Set()).has(f)){w.held.add(f);brStunned(f,RK_CFG.wireHold)}if(w.g.visible)rkZap({x:px,z:pz},f)}}}
    if(w.t>=w.dur){rkDispose(w.g);w.dead=1}
  }
  BRK.wires=BRK.wires.filter(w=>!w.dead);
  for(const c of BRK.cages){
    c.t+=dt;if(!brUp(c.b)){rkDispose(c.g);c.dead=1;continue}
    const vis=brNear(c.b.x,c.b.z),r=rkAnimateCage(c.g,c.t,c.dur,c.b.x,c.b.z,RK_CFG.cageR,vis);c.g.visible=vis;
    c.tick-=dt;if(c.tick<=0&&c.t>=.24&&c.t<c.dur-.1){c.tick+=.34;
      brArea(c.b,c.b.x,c.b.z,r,brDmg(c.b,BR_DMG.rook.cage),{el:'water',then:f=>{const od=f.brCond&&f.brCond.by===c.b&&f.brCond.until>G.time;if(f.isMe){if(typeof rkSelfShock==='function')rkSelfShock(od?1.05:.65,od)}else if(typeof rkShock==='function')rkShock(f,od?1.05:.65,od);if(od){brStrike(c.b,f,brDmg(c.b,BR_DMG.rook.cage*.55),c.b.x,c.b.z,'water');if(vis){rkSkyBolt(f.x,f.z,true);if(G.time-(f.odPop||-9)>1.0){f.odPop=G.time;popNum(f.x,3.1,f.z,'overdrive!','say','#ffcf54')}}}else if(vis&&Math.random()<.28)rkZap(c.b,f,true)}})}
    if(c.t>=c.dur){rkDispose(c.g);c.dead=1}
  }
  BRK.cages=BRK.cages.filter(c=>!c.dead)}
function brVenomOn(b,f,n=1){const q=BRK.venoms.find(v=>v.b===b&&v.f===f),prev=q?q.n:0;if(q){q.left=4;q.n=Math.min(3,q.n+n)}else BRK.venoms.push({b,f,n:Math.min(3,n),left:4,tick:.65});if(f.isMe){if(typeof vySelfVenom==='function')vySelfVenom(n,4)}else if(prev<3&&Math.min(3,prev+n)>=3&&brNear(f.x,f.z)&&f.g?.visible){popNum(f.x,3.15,f.z,'withered!','say','#ff85c0');ringFx(f.x,f.z,0xff65a6,.25,1.8,.36,.88)}}
function brSpit(b,f){const A=vyAssets(),g=new THREE.Group();g.position.set(b.x,1.3,b.z);vyPart(g,A.shard,A.jade,0,0,0,.22,.40,.22,0,.04);vyPart(g,A.shard,A.berry,0,.2,0,.13,.18,.13,0,.03);scene.add(g);BRK.spits.push({b,f,g,sx:b.x,sz:b.z,tx:f.x,tz:f.z,t:0});if(b.shown)sfx('bow')}
function brAddBloom(b,x,z,r,dur,ult){const cx=clamp(x,-BR_ARENA+1.4,BR_ARENA-1.4),cz=clamp(z,-BR_ARENA+1.4,BR_ARENA-1.4),bl=vyBloomGroup(cx,cz,r,ult);BRK.blooms.push({...bl,b,x:cx,z:cz,r,t:0,dur,tick:0,ult,rooted:new Set()});if(brNear(cx,cz)){if(ult)vyPillarBurst(cx,cz,r);else ringFx(cx,cz,0x92fba5,.25,r,.45,.85)}}
function brSeedBurst(b,f){const ms=BRK.venoms.filter(v=>v.b===b&&brUp(v.f));if(ms.length){for(const v of ms){const inB=BRK.blooms.some(bl=>bl.b===b&&Math.hypot(v.f.x-bl.x,v.f.z-bl.z)<bl.r+1);const d=(BR_DMG.veya.seed+7*VY_CFG.seedK*v.n)*(inB?VY_CFG.crush-.1:1);if(brNear(v.f.x,v.f.z))ringFx(v.f.x,v.f.z,0xff65a6,.15,3.2,.45,.92);brArea(b,v.f.x,v.f.z,3.2,brDmg(b,d),{el:'nature',then:q=>brVenomOn(b,q,1)})}}else{if(brNear(f.x,f.z))ringFx(f.x,f.z,0xff65a6,.15,2.6,.4,.8);brArea(b,f.x,f.z,2.6,brDmg(b,BR_DMG.veya.seed*.8),{el:'nature',then:q=>brVenomOn(b,q,1)})}if(b.shown)sfx('nova')}
function brZapChain(b,f){const surge=(b.staticN||0)>=RK_CFG.staticMax;if(surge){b.staticN=0;b.staticT=0}if(!brUp(f)){if(b.shown)rkZap(b,f,surge);return}/* two players: the target can be gone already, then only the bolt is drawn */const seen=new Set();let from=b,cur=f;while(cur&&seen.size<3){seen.add(cur);if(b.shown)rkZap(from,cur,surge);const cm=cur.brCond&&cur.brCond.by===b&&cur.brCond.until>G.time?1.2:1;brStrike(b,cur,brDmg(b,(seen.size===1?BR_DMG.rook.basic:BR_DMG.rook.chain)*(surge?1.5:1)*cm),from.x,from.z,'water');if(cur.isMe){if(typeof rkSelfShock==='function')rkSelfShock(surge?1.15:.62,surge)}else if(typeof rkShock==='function')rkShock(cur,surge?1.15:.62,surge);if(surge&&brUp(cur)&&!b.isPeer)brStunned(cur,.38);from=cur;cur=brPrey(b).filter(o=>!seen.has(o)&&Math.hypot(o.x-from.x,o.z-from.z)<RK_CFG.chainR).sort((u,v)=>Math.hypot(u.x-from.x,u.z-from.z)-Math.hypot(v.x-from.x,v.z-from.z))[0]||null}if(surge){if(b.shown){ringFx(f.x,f.z,0xffcf54,.25,2.4,.35,.9);popNum(f.x,3.0,f.z,'surge!','say','#ffcf54');sfx('nova')}}else{b.staticN=Math.min(RK_CFG.staticMax,(b.staticN||0)+1);b.staticT=RK_CFG.staticDur;if(b.shown)sfx('spark')}}
function brAddWire(own,p1,p2,dur){const g=rkWireGroup(p1,p2);BRK.wires.push({own,g,p1,p2,t:0,dur,tick:0})}
function brMarkOn(b,f){const k=f.brMark={by:b,until:G.time+SOL_AEGIS.markDur},mesh=new THREE.Mesh(solMarkGeo,new THREE.MeshBasicMaterial({color:SOL_AEGIS.gold,toneMapped:false}));addHull(mesh,.09,OL_BLACK,1,true);scene.add(mesh);BRK.marks.push({f,k,mesh})}
const brMagmaDrop=l=>{l.rocks.forEach(r=>{r.traverse(o=>{if(o!==r&&o.geometry&&!HG.has(r.geometry))o.geometry.dispose()});scene.remove(r)});l.mat.dispose()};
function brKitsClean(){BRK.lanes.forEach(brMagmaDrop);BRK.vines.forEach(wrVineDrop);BRK.vorts.forEach(v=>solDispose(v.group));BRK.marks.forEach(m=>solDispose(m.mesh));BRK.flags.forEach(o=>scene.remove(o.g));BRK.spits.forEach(s=>vyDispose(s.g));BRK.blooms.forEach(bl=>vyDispose(bl.g));BRK.wires.forEach(w=>rkDispose(w.g));BRK.cages.forEach(c=>rkDispose(c.g));Object.assign(BRK,{vines:[],vorts:[],marks:[],flags:[],lanes:[],blooms:[],spits:[],wires:[],cages:[],venoms:[]});if(BR.me){BR.me.brMark=null;BR.me.brCond=null}if(typeof vyClearSelf==='function')vyClearSelf();if(typeof rkClearSelf==='function')rkClearSelf()}

/* arrows: basic ones bend toward their target like yours, skill arrows fly straight and go through everyone */
function brShoot(b,o){
  const ang=o.ang??Math.atan2(o.tgt.x-b.x,o.tgt.z-b.z),m=new THREE.Mesh(arrowG,ARROW_M.nature);b.face=ang;m.rotation.y=ang;m.scale.setScalar(o.size);addHull(m,.05,OL_BLACK);scene.add(m);
  BR.shots.push({b,m,x:b.x+Math.sin(ang)*.9,z:b.z+Math.cos(ang)*.9,vx:Math.sin(ang)*o.speed,vz:Math.cos(ang)*o.speed,sp:o.speed,left:o.far||brReach(b)+3,dmg:o.dmg,hit:o.pierce?new Set():null,tgt:o.pierce?null:o.tgt,basic:o.basic,crit:o.crit,w:o.pierce?(o.size>4?.55:.25):0,glow:o.glow});if(b.shown)sfx('bow')}
/* Wren's focus: every arrow on the same target hits harder, the fifth bursts */
function brFocus(b,f,crit){
  let n=(b.focus.get(f)||0)+1,d=(crit?BR_DMG.bow.crit:BR_DMG.bow.basic)*(1+.08*(n-1))*(Math.hypot(f.x-b.x,f.z-b.z)>8?1.1:1);
  if(n>=5){n=0;d*=1.8;if(brNear(f.x,f.z)){ringFx(f.x,f.z,0x8ff4ff,.3,3.4,.4,.95);sfx('nova')}for(const q of brPrey(b))if(q!==f&&Math.hypot(q.x-f.x,q.z-f.z)<3.4)brStrike(b,q,brDmg(b,d*.6),f.x,f.z,'nature')}
  b.focus.set(f,n);return brDmg(b,d)}
function brTickShots(dt){
  for(const s of BR.shots){
    if(s.tgt&&brUp(s.tgt)){const w=Math.atan2(s.tgt.x-s.x,s.tgt.z-s.z),c=Math.atan2(s.vx,s.vz),h=angLerp(c,w,clamp(7*dt/Math.max(angDiff(c,w),1e-3)));s.vx=Math.sin(h)*s.sp;s.vz=Math.cos(h)*s.sp;s.m.rotation.y=h}
    const ox=s.x,oz=s.z,step=s.sp*dt;s.x+=s.vx*dt;s.z+=s.vz*dt;s.left-=step;s.m.position.set(s.x,1.05,s.z);s.m.visible=brNear(s.x,s.z);
    let gone=s.left<=0;if(brHit(ox,oz,s.x,s.z)<1||brInWall(s.x,s.z,0)){gone=true;if(s.m.visible)ringFx(s.x,s.z,EL.nature.hex,.15,.8,.2,.7)}
    else for(const f of brPrey(s.b)){const u=clamp(((f.x-ox)*s.vx+(f.z-oz)*s.vz)*dt/(step*step)),cx=ox+(s.x-ox)*u,cz=oz+(s.z-oz)*u;
      if(s.hit&&s.hit.has(f)||Math.hypot(f.x-cx,f.z-cz)>(f.isMe?.62:f.T.r+.12)+s.w||f.isMe&&P.roll>0||f.rollT>0)continue;brStrike(s.b,f,s.basic?brFocus(s.b,f,s.crit):s.dmg,ox,oz,'nature');if(s.hit)s.hit.add(f);else gone=true;if(s.m.visible){ringFx(s.x,s.z,EL.nature.hex,.2,1,.22,.8);sfx('arrowHit')}if(!s.hit)break}
    if(gone){scene.remove(s.m);s.dead=1}else if(s.m.visible&&Math.random()<.6)trail(s.x,1.05,s.z,s.glow?'gold':'nature')}
  BR.shots=BR.shots.filter(s=>!s.dead)}
