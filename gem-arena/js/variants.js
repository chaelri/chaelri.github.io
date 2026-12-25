'use strict';
/* ================= skill variants =================
   Mastery level 2 with a hero opens a second version of one of their skills. It plays differently, it is not stronger:
   what it gains in one place it pays for in another (tests/steps/variants.js and tests/steps/variant-duel.js keep that honest).
   Yours is read when you become the hero (varEquip, from brEquip). Rivals always use the standard skill; the other phone tells us
   its choice (u.vr). The rules sit next to the original skills, behind skv(u, hero); the bigger ones are down here. */
const VARS={
  sword:{slot:'whirl',name:'fire vortex',info:'the spin pulls foes in instead of pushing them off',cost:'you walk slower, with all of them on top of you',i:'<path d="M12 12m-1.6 0a1.6 1.6 0 1 0 3.2 0a1.6 1.6 0 1 0-3.2 0M12 5.4a6.6 6.6 0 1 1-6.2 4.4M12 2v3.4l3 1.6M3 15.4l2.4-2M20.8 15.6l-3-.4"/>'},
  bow:{slot:'snare',name:'thorn trap',info:'leave a trap at your feet that roots whoever steps in. two can wait at once',cost:'no aim, half the damage',i:'<path d="M3 17.6h18M5 17.6l1.6-7 2.4 7M10 17.6l2-10.4 2 10.4M15 17.6l2.4-7 1.6 7M3 20.6h18"/>'},
  support:{slot:'flag',name:'mending flag',info:'the banner heals you and nearby friends with every beat',cost:'no speed, no extra damage',i:'<path d="M5.4 21.4V2.8M5.4 4h13.2l-3 5 3 5H5.4M11 6.4v5.2M8.4 9h5.2"/>'},
  veya:{slot:'briar',name:'spore cloud',info:'a wider cloud that hangs around longer and keeps poisoning',cost:'nobody gets rooted',i:'<path d="M7.4 16.4a4 4 0 0 1-.6-8 5.4 5.4 0 0 1 10.2-.6 4.4 4.4 0 0 1 0 8.6ZM8 19.8v.2M12 19v.2M16 19.8v.2M10 11.6v.2M14 11.2v.2"/>'},
  rook:{slot:'railrush',name:'double rail',info:'two shorter dashes. press again to take the second one',cost:'each dash hits for less and does not mark',i:'<path d="M2.6 8.4H14M10.6 4.8l4 3.6-4 3.6M21.4 16H10M13.4 12.4l-4 3.6 4 3.6"/>'},
  bram:{slot:'bulwark',name:'iron march',info:'walk at full speed behind the shield. it ends with an aftershock ready',cost:'blocks less, no shockwave',i:'<path d="M9.6 3 16 5.4v5.4c0 4.4-2.6 7.2-6.4 8.8-3.8-1.6-6.4-4.4-6.4-8.8V5.4ZM18.4 8.4l3 3-3 3M9.6 7.4v7.4"/>'},
  sable:{slot:'shadowstep',name:'riposte',info:'step in, cut, and snap back to where you started',cost:'the cut does not daze',i:'<path d="M20.6 3.4 19.4 9.4 12.2 16.6 9.4 13.8 16.6 6.6ZM8.2 12.6l5.2 5.2M3 11.4V20.4h9M6 17.4l-3 3M5.4 17.6 3 20.4l3 .2"/>'},
  koa:{slot:'surf',name:'loose wave',info:'send the wave without you. it runs further and still slams them into walls',cost:'a little less damage, and you stay behind',i:'<path d="M2 20h20M8.6 16.4C9.4 9.4 12.8 5.6 17.6 5.8c2.8.200 4.2 2.2 3.8 4.6-1-1.4-2.8-1.8-4-.8-1.6 1.4-1 4.2 1.4 5.2M2.4 8h4.4M2.4 12h3.6"/>'},
  iris:{slot:'salvo',name:'scatter shot',info:'five pellets in one blast. brutal up close',cost:'short reach, weak from far away',i:'<path d="M3 12h5M10.6 9.8l8.6-6M11.4 11l9.6-2.6M11.6 12.2H21.4M11.4 13.4l9.6 2.4M10.6 14.4l8.6 5.8"/>'},
  kiln:{slot:'hook',name:'grapple',info:'the chain pulls you to them. miss, and it pulls you to the wall',cost:'foes are not dragged through your lava',i:'<path d="M20.6 3.4v17.2M20.6 8.4h-3.4M20.6 15.6h-3.4M3.4 12h12M11.8 8.2l3.8 3.8-3.8 3.8M3.4 9.4v5.2"/>'},
  vex:{slot:'quills',name:'feather ring',info:'eight feathers land all around you, then come home',cost:'shorter reach in every direction',i:'<path d="M12 2.4v5M12 16.6v5M2.4 12h5M16.6 12h5M5.2 5.2l3.6 3.6M15.2 15.2l3.6 3.6M18.8 5.2l-3.6 3.6M8.8 15.2l-3.6 3.6"/>'},
  lumi:{slot:'lantern',name:'night light',info:'the lantern follows you instead of hanging in one place',cost:'it heals less, and silk cannot use it',i:'<path d="M9.4 4.4h5.2v2l2.6 2.6v6.4l-2.6 2.8H9.4l-2.6-2.8V9l2.6-2.6ZM12 1.8v2.6M12 9.6v4M3 9.6v5M21 9.6v5"/>'}};
const BASE_SLOTS={
  sword:['whirl','cleave'],bow:['snipe','snare'],support:['flag','aegis'],veya:['briar','seed'],
  rook:['tripwire','railrush'],bram:['charge','bulwark'],sable:['shadowstep','veil'],koa:['dive','surf'],
  iris:['salvo','kickshot'],kiln:['hook','toss'],vex:['stoop','quills'],lumi:['lantern','cocoon']};
const VAR={on:'',slotIdx:-1,force:null};
const isVarKey=k=>typeof k==='string'&&k.endsWith('+'),varBase=k=>isVarKey(k)?k.slice(0,-1):k;
const varKeyOf=cls=>VARS[cls].slot+'+';
const varDefaultIdx=cls=>BASE_SLOTS[cls]?Math.max(0,BASE_SLOTS[cls].indexOf(VARS[cls].slot)):0;
function varSavedSlot(cls){
  if(masLv(cls)<2)return -1;const v=SV.s.eq.var&&SV.s.eq.var[cls];
  if(v==='s1')return 0;if(v==='s2')return 1;return v?varDefaultIdx(cls):-1}
const varWants=cls=>varSavedSlot(cls)>=0;
function varSlotOf(cls){return VAR.force!=null?(VAR.force?varDefaultIdx(cls):-1):varSavedSlot(cls)}
function varEquip(cls){const i=varSlotOf(cls);VAR.on=i>=0?cls:'';VAR.slotIdx=i}
function varApplySlots(cls){const i=varSlotOf(cls);if(i>=0&&P.slots[i])P.slots[i]=varKeyOf(cls)}
/* who is using the second version: you, or the hero the other phone plays */
const skv=(u,cls)=>u===P||!!u&&u.isMe?VAR.on===cls:!!u&&!!u.vr&&u.cls===cls;
const varOfKey=k=>{if(!isVarKey(k))return null;const b=varBase(k);for(const c in VARS)if(VARS[c].slot===b)return VARS[c];return null};
const varSlot=k=>varOfKey(k)||(VAR.on&&VARS[VAR.on].slot===k&&!P.slots.includes(k+'+')?VARS[VAR.on]:null);
const skName=k=>{const v=varSlot(k);return v?v.name:UPS[varBase(k)][0]},skIcon=k=>{const v=varSlot(k);return v?v.i:ACI[varBase(k)]};
const vrMoves=e=>!e.net&&!e.isBox&&!e.isGuardian&&!(e.T&&e.T.boss)&&!(G.mode==='royale'&&e.isBot&&(brInvul(e)||brUlting(e)));

/* ---- Kael, fire vortex: hits tug, and anyone just outside the blade is drawn toward it ---- */
const vrPull=e=>{const d=Math.hypot(e.x-P.x,e.z-P.z);return d>1.5?-Math.min(5,(d-1.2)*7):0};
function vrDraw(R){
  for(const e of kNear(P,5.2)){const dx=e.x-P.x,dz=e.z-P.z,d=Math.hypot(dx,dz)||1;if(d<R||!vrMoves(e)||G.mode==='royale'&&!brClear(P.x,P.z,e.x,e.z))continue;e.kx-=dx/d*2.2;e.kz-=dz/d*2.2}
  ringFx(P.x,P.z,0xff8a3c,5,1.1,.34,.55)}

/* ---- Wren, thorn trap: waits half a second, then takes the first foe who walks in ---- */
function vrTrap(u,x,z){
  const old=WS.snares.filter(s=>s.trap===u);if(old.length>1)old[0].t=99;makeSnare(x,z);const s=WS.snares[WS.snares.length-1];s.trap=u;s.life=9;
  if(u!==P){s.life=9.5;if(!u.ally)s.ring.material.color.set(0xff5a70)}return s}
/* true once it is used up */
function vrTrapTick(s){
  const k=easeOut(clamp(s.t/.5));s.g.scale.set(k,Math.max(.01,k*(.55+.05*Math.sin(s.t*5))),k);if(s.t>=s.life)return true;if(s.trap!==P||s.t<.5)return false;
  const l=kNear(s,1.5).filter(e=>!e.isBox&&(G.mode!=='royale'||brClear(s.x,s.z,e.x,e.z)&&!(e.rollT>0)&&!(e.isBot&&brInvul(e))));if(!l.length)return false;
  for(const e of l){hitEnemy(e,24,{x:s.x,z:s.z,kb:0,el:P.el,bonus:1,kind:'skill'});if(rkLive(e))wrRoot(e)}
  popNum(s.x,3,s.z,'caught!','say','#8fe08f');sfx('root');hs(.05);if(MP.on)netSend({vt:0});return true}

/* ---- Sol, mending flag ---- */
function vrMend(){for(const f of lumiFriends(P,6)){lumiHeal(f,.034,true);solPulse(f.x,f.z,0x7dff9b)}}

/* ---- Sable, riposte: back to where she started ---- */
function vrSnap(a){a.back=true;const q=a.from;sbPuff(P.x,P.z,6,.8);sbLine({x:P.x,z:P.z},q);P.x=q.x;P.z=q.z;P.vx=P.vz=P.kx=P.kz=0;P.inv=Math.max(P.inv,.12);sbPuff(q.x,q.z,6,.8);sfx('sbStep')}

/* ---- Koa, loose wave: the ride without the rider ---- */
function vrWave(u,a){
  const me=u===P,vis=koVis(u),s=Math.sin(a.face),c=Math.cos(a.face),run=KO.ride+2,e=me?kitWallEnd(u.x,u.z,a.face,run+1.4,40):brPath2(u,a.face,run+1.4,40),free=Math.hypot(e.x-u.x,e.z-u.z),
    d=clamp(free-1.4,0,run),from={x:u.x,z:u.z},w={x:u.x,z:u.z},wall=free<run+1,dur=Math.max(.18,d*.062),took=new Set(),ride=[],g=koWaveMesh(1.65,1.6);let done=0,drop=0;
  Object.assign(a,{end:.24,len:.46,done:true,took,ride:[]});if(!me)brTeleLane(u.x,u.z,a.face,d+1,a.at+.12,.72);if(vis)sfx('koSurf');
  koLive(g,t=>{
    if(!(me?P.alive:brUp(u)))return true;const up=easeOut(clamp(t/a.at)),q=clamp((t-a.at)/dur),dn=done?ease(clamp((t-done)/.2)):0;w.x=from.x+s*d*q;w.z=from.z+c*d*q;
    g.position.set(w.x+s*.55,-1.2*(1-up),w.z+c*.55);g.rotation.y=a.face;g.scale.set(up*(1+.35*dn),Math.max(.001,up*(1-dn)),1+.3*dn);
    if(done)return dn>=1;if(t<a.at)return false;if(t-drop>.05){drop=t;koPuddle(w.x,w.z,1.2,.7,.4);koDrops(w.x+rnd(-1,1),w.z+rnd(-1,1),2,3.4,4.6)}
    const at={x:w.x,z:w.z};
    for(const e of koPrey(u,w.x+s*.8,w.z+c*.8,1.5)){if(took.has(e))continue;took.add(e);koHit(u,e,14,{...(me?at:{}),kb:0,stun:.4});koSoak(u,e);if(vis){sfx('koHit');koSplash(e.x,e.z,1.2,1.1,7,.38);ringFx(e.x,e.z,0x7fe3ee,.3,1.6,.28,.9);if(me)hs(.05)}
      if(!u.isPeer&&vrMoves(e))ride.push({o:e.isMe?P:e,e,lat:clamp((e.x-w.x)*c-(e.z-w.z)*s,-1,1)})}
    for(const r of ride){if(!(r.e.isMe?P.alive:brUp(r.e)))continue;r.o.x=w.x+s*1.35+c*r.lat;r.o.z=w.z+c*1.35-s*r.lat;if(G.mode==='royale')royaleCollide(r.o,.55);if(r.o.vx!=null)r.o.vx=r.o.vz=0}
    if(q>=1){done=t;const x=w.x+s*1.2,z=w.z+c*1.2,hit=wall?koPrey(u,x,z,2).filter(e=>took.has(e)):[];
      for(const e of hit){koHit(u,e,13,{...(me?at:{}),kb:0,stun:.8});if(vis){ringFx(e.x,e.z,0xffffff,.4,2.1,.34,.95);koDrops(e.x,e.z,8,5,7)}}
      if(vis){koSplash(x,z,hit.length?2.6:1.9,hit.length?2.4:1.3,hit.length?12:8,.6);koDrops(x,z,hit.length?18:8,6,9);if(hit.length){popNum(x,3.2,z,'wipeout!','say','#9ff3fa');sfx('koWipe');shake=Math.max(shake,me?.4:.2);if(me)hs(.08)}}}
    return false})}

/* ---- Iris, scatter shot: each pellet stops at the first foe it meets, and one foe can take several ---- */
function vrScatter(u,a){
  const me=u===P,vis=koVis(u),far=8,foes=me?kNear(u,far).filter(e=>G.mode!=='royale'||!BR.can||BR.can(e)):brPrey(u),took=new Map(),m=vis?kiMuzzle(u,a.face):null;
  for(let i=-2;i<=2;i++){
    const w=a.face+i*.15,s=Math.sin(w),c=Math.cos(w),len=kiLane(u,w,far);let best=null,bd=len+.5;
    for(const e of foes){const x=e.x-u.x,z=e.z-u.z,r=e.isMe?.35:(e.T?.r||.5)*.7,al=x*s+z*c;if(al<0||al>=bd||Math.abs(x*c-z*s)>.3+r)continue;if(G.mode==='royale'&&(!brClear(u.x,u.z,e.x,e.z)||brBlocked(e,true)||e.rollT>0||e.isMe&&P.roll>0))continue;best=e;bd=al}
    if(best)took.set(best,(took.get(best)||0)+1);if(vis)kiBolt(m,w,Math.max(.4,Math.min(bd,len)-1.75),false,!best)}
  if(vis){kiFlash(m,a.face,1.7);sfx('irKick');if(me)shake=Math.max(shake,.2)}
  for(const[e,n]of took){if(me)bmHit(e,7.6*n,1+n,{});else brStrike(u,e,brDmg(u,7.6*n),u.x,u.z,u.el)}if(took.size&&vis)sfx('irHit')}

/* ---- Kiln, grapple: the chain holds, he is the one who flies ---- */
function vrHaul(u,a,dt){
  const me=u===P,e=a.c,o=e?e.isMe?P:e:a.hold,up=!e||(e.isMe?P.alive:brUp(e)),dx=o.x-u.x,dz=o.z-u.z,d=Math.hypot(dx,dz)||.001,near=e?KN.near+.2:.7;a.reel=true;a.haul=(a.haul||0)+dt;let stuck=false;
  if(d>.5)a.face=u.face=Math.atan2(dx,dz);if(!u.net&&d>near){const go=Math.min(d-near,KN.reelV*dt);stuck=koStep(u,dx/d*go,dz/d*go)<go*.25}
  a.hd=Math.max(.3,d);if(koVis(u)&&Math.random()<.5)trail(u.x,1,u.z,'gem',.3,1.6);
  if(d>near+.2&&up&&!stuck&&a.haul<.7)return;
  a.done=true;a.len=a.t+.1;const S=knS(u);if(me)S.dash=null;if(e){if(me){P.cd=Math.min(P.cd,.02);S.swings=2}else{u.cd=0;u.swings=2}}
  if(koVis(u)){ringFx(u.x,u.z,0xffdf86,.4,2,.26,.9);knRocks(u.x,u.z,.7,5,.7,.4)}}
