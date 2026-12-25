'use strict';
/* ================= royale: what a monster leaves you =================
   Monsters drop nothing. Whoever lands the last blow takes the monster's own trait for 15 seconds: a wolf lends its legs, a cactus its thorns.
   Different monsters stack, the same one again starts its 15 seconds over. Guardians lend two traits, or one strong one. Same rule for you and the rivals.
     dmg, spd    more damage, more speed          cut      part of every hit on you is gone
     regen       share of full health a second    leech    part of the damage you deal comes back as health
     thorns      part of a hero's hit goes back   burn, chill   on every hero you hit
     cd, roll    skills, the roll recharge faster by this much
   Two players: each phone works out the traits from the same kill; whatever changes a fighter's health is done by the phone that owns it (message hb). */
const BR_HUNT={
  /* star court */
  shard:{name:'crystal edge',say:'you hit 20% harder',c:'#ffd36b',dmg:.2},
  spitter:{name:'hot spit',say:'your hits burn',c:'#ff8a4a',burn:1},
  bouncer:{name:'big bounce',say:'you roll twice as often, hits on you are 20% softer',c:'#ff8fb0',roll:1,cut:.2},
  golem:{name:'stone skin',say:'hits on you are 40% softer',c:'#e0a070',cut:.4},
  /* hollow wood */
  wolf:{name:'wolf legs',say:'you run 20% faster',c:'#b9c6ea',spd:.2},
  bones:{name:'bone blade',say:'you hit 20% harder',c:'#f5ead0',dmg:.2},
  shroom:{name:'healing spores',say:'your health grows back, even in a fight',c:'#9af0a0',regen:.02},
  stag:{name:'stag charge',say:'you run 25% faster and hit 15% harder',c:'#e8c9a0',spd:.25,dmg:.15},
  treant:{name:'deep roots',say:'your health grows back fast, even in a fight',c:'#7fe07a',regen:.035},
  /* frozen bay */
  penguin:{name:'belly slide',say:'you roll twice as often and run 10% faster',c:'#9fd4ff',roll:1,spd:.1},
  snowman:{name:'snowball hands',say:'your hits slow rivals down',c:'#dff3ff',chill:1},
  walrus:{name:'thick blubber',say:'hits on you are 35% softer',c:'#e0b0a4',cut:.35},
  mammoth:{name:'mammoth might',say:'you hit 40% harder',c:'#ffb070',dmg:.4},
  /* sleeping sands */
  scarab:{name:'hard shell',say:'hits on you are 25% softer',c:'#8fb0ff',cut:.25},
  cactus:{name:'cactus thorns',say:'rivals who hit you take 30% back',c:'#8fe07c',thorns:.3},
  mummy:{name:"mummy's thirst",say:'your hits heal you',c:'#f0e2c2',leech:.2},
  jackal:{name:'jackal hunt',say:'you run 20% faster and your hits heal you',c:'#ffd873',spd:.2,leech:.15},
  colossus:{name:'temple stone',say:'hits on you are 30% softer, and 30% goes back',c:'#f0c888',cut:.3,thorns:.3},
  /* crooked fair */
  soldier:{name:'tin drill',say:'you hit 20% harder',c:'#ff9a96',dmg:.2},
  mouse:{name:'mouse dash',say:'you run 20% faster',c:'#ffc4d2',spd:.2},
  jack:{name:'spring loaded',say:'your skills come back 50% sooner',c:'#d8a8ff',cd:.5},
  rocker:{name:'wild gallop',say:'you run 25% faster, skills come back 40% sooner',c:'#ffb0c0',spd:.25,cd:.4},
  bear:{name:'bear hug',say:'you hit 25% harder and your hits heal you',c:'#efb27c',dmg:.25,leech:.15}};
const BRH={dur:15,cap:{dmg:.6,spd:.4,cut:.5,leech:.35,thorns:.5,regen:.05,cd:1,roll:1,burn:1,chill:1},burnDmg:4,pic:{},fly:[],key:''};
const brHK=(u,k)=>u&&u.hk&&u.hk[k]||0;
const brHuntTake=(u,n)=>{const c=brHK(u,'cut');return c&&n>=1?Math.max(1,Math.round(n*(1-c))):n};
function brHuntSum(u){const s={};for(const h of u.hunt)for(const k in BRH.cap){const v=BR_HUNT[h.type][k];if(v)s[k]=Math.min(BRH.cap[k],(s[k]||0)+v)}u.hk=s}

/* ---- the monster's portrait, drawn once from its real body ---- */
const BRH_INK=new THREE.MeshBasicMaterial({color:0x2a1a16,side:THREE.BackSide});
function brFoePic(type,el){
  const key=type+el;if(BRH.pic[key])return BRH.pic[key];
  const T=TYPES[type],cols=ECOL[el][type],body=new THREE.Group(),sc=new THREE.Scene(),mats=[],N=160;
  const add=(to,geo,a,b,spec)=>{const mat=gemMat(a,b,spec),m=new THREE.Mesh(geo,mat);mats.push(mat);to.add(m);addHull(m,.05,BRH_INK,to.scale.x)},hex=c=>'#'+c.getHexString();
  decorate(type,body,T,cols);for(const p of[...body.children])if(p.__eg){const q=p.__col;add(p,p.__eg,q?hex(q.cB):cols[0],q?hex(q.cE):cols[1],.8)}
  const core=new THREE.Group();core.scale.setScalar(T.size);body.add(core);add(core,tGeo[type],cols[0],cols[1],.8);
  body.rotation.y=.5;sc.add(new THREE.AmbientLight(0xffffff,.7),body);body.updateMatrixWorld(true);
  const box=new THREE.Box3().setFromObject(body),c=box.getCenter(new THREE.Vector3()),s=box.getSize(new THREE.Vector3()),r=Math.max(s.x,s.y)*.54,cam=new THREE.OrthographicCamera(-r,r,r,-r,.1,60);
  cam.position.set(c.x,c.y+4,c.z+20);cam.lookAt(c);
  const rt=new THREE.WebGLRenderTarget(N,N,{samples:4}),buf=new Uint8Array(N*N*4),was=renderer.getRenderTarget(),bg=renderer.getClearColor(new THREE.Color()),ba=renderer.getClearAlpha();
  renderer.setClearColor(0x000000,0);renderer.setRenderTarget(rt);renderer.clear();renderer.render(sc,cam);renderer.readRenderTargetPixels(rt,0,0,N,N,buf);renderer.setRenderTarget(was);renderer.setClearColor(bg,ba);rt.dispose();for(const m of mats)m.dispose();
  const cv=document.createElement('canvas');cv.width=cv.height=N;const x=cv.getContext('2d'),im=x.createImageData(N,N);for(let y=0;y<N;y++)im.data.set(buf.subarray((N-1-y)*N*4,(N-y)*N*4),y*N*4);x.putImageData(im,0,0);
  return BRH.pic[key]={cv,url:cv.toDataURL(),tex:brTex(cv)}}
/* before the match, so the first kill does not stutter */
const brHuntWarm=()=>{for(const e of enemies)if(BR_HUNT[e.type]&&!e.isBox&&!e.isBot)brFoePic(e.type,e.el)};

/* ---- taking it ---- */
function brHunt(u,e){
  const H=BR_HUNT[e.type];if(!H||!brUp(u)||!u.gear||BR.over)return;const L=u.hunt||=[],old=L.find(h=>h.type===e.type);
  if(old){old.t=BRH.dur;old.el=e.el}else L.push({type:e.type,el:e.el,t:BRH.dur});brHuntSum(u);
  if(!u.isMe)brTagSync(u);if(!u.isMe&&!(u.shown&&brNear(u.x,u.z)))return;
  /* its likeness leaps out of the body and into the one who beat it */
  const m=new THREE.Mesh(brPlaneG,new THREE.MeshBasicMaterial({map:brFoePic(e.type,e.el).tex,transparent:true,alphaTest:.02,depthWrite:false,depthTest:false,toneMapped:false}));m.renderOrder=9;m.position.set(e.x,1,e.z);scene.add(m);
  BRH.fly.push({m,u,x:e.x,z:e.z,t:0,k:e.type,s:e.isGuardian?2.3:1.6});
  if(u.isMe){brPickSay(brHuntIcon(e.type,e.el),H.name,`for ${BRH.dur}s ${H.say}`);sfx('levelUp')}}
const brHuntCol=k=>new THREE.Color(BR_HUNT[k].c).getHex(),brHuntSpark=k=>{const id='h'+k;TRAIL_M[id]||=new THREE.MeshBasicMaterial({color:BR_HUNT[k].c,transparent:true,opacity:.95,depthWrite:false});return id};
function brHuntFly(dt){
  BRH.fly=BRH.fly.filter(f=>{f.t+=dt;const k=Math.min(1,f.t/.5),q=k*k,up=brUp(f.u);
    f.m.position.set(f.x+(f.u.x-f.x)*q,1+Math.sin(k*Math.PI)*1.9+.3*k,f.z+(f.u.z-f.z)*q);f.m.quaternion.copy(camera.quaternion);f.m.scale.setScalar(f.s*(k<.25?.5+k*2:1-.6*(k-.25)/.75));
    if(Math.random()<dt*50)trail(f.m.position.x,f.m.position.y,f.m.position.z,brHuntSpark(f.k),.4,1.6);
    if(k<1&&up)return true;scene.remove(f.m);f.m.material.dispose();
    if(up){const c=brHuntCol(f.k);ringFx(f.u.x,f.u.z,c,.4,2.8,.45,.95);brShell(f.u,c,.7,1.8,.35,.8)}return false})}

/* ---- every frame, for each hero (from brTickPower) ---- */
function brTickHunt(u,dt){
  if(u.hBurn>0&&!u.net&&u.hp>0){u.hBurn-=dt;if(brNear(u.x,u.z)&&u.shown&&Math.random()<dt*14)ember(u.x+rnd(-.4,.4),rnd(.4,1.8),u.z+rnd(-.4,.4));
    if((u.hBurnN=(u.hBurnN||0)-dt)<=0){u.hBurnN=.5;const n=Math.min(u.hBurnD,Math.ceil(u.hp)-1);if(n>0){u.hp-=n;u.hitT=G.time;if(u.shown)popNum(u.x,2.6,u.z,n,'dot')}}}
  const L=u.hunt;if(!L||!L.length)return;
  let out=false;for(const h of L)if((h.t-=dt)<=0)out=true;
  if(out){u.hunt=L.filter(h=>h.t>0);brHuntSum(u);if(!u.isMe)brTagSync(u)}
  if(BR.over||u.hp<=0)return;
  if(!u.net){
    const rg=brHK(u,'regen');if(rg)brHuntHeal(u,u.max*rg*dt*(!u.isMe&&u.hitBy&&u.hitBy.isBot&&G.time-u.hitT<6?Math.min(1,BR_T.duel*1.8):1));
    const cd=brHK(u,'cd'),rl=brHK(u,'roll');
    if(u.isMe){if(cd){for(const k in P.acd)P.acd[k]=Math.max(0,P.acd[k]-dt*cd);if(SOL.aegisCD>0)SOL.aegisCD=Math.max(0,SOL.aegisCD-dt*cd)}if(rl&&P.rollCD>0)P.rollCD=Math.max(.001,P.rollCD-dt*rl)}
    else{u.cdE-=dt*cd;u.cdR-=dt*cd;u.rollCD-=dt*rl}
    if((u.healPopT=(u.healPopT||0)-dt)<=0){u.healPopT=.6;const n=Math.floor(u.healPop||0);if(n>0){u.healPop-=n;if(u.isMe||u.shown)popNum(u.x,2.9,u.z,'+'+n,'heal')}}}
  if((u.isMe||u.shown)&&(u.huntFx=(u.huntFx||0)-dt)<=0&&u.hunt.length){u.huntFx=.13;const h=u.hunt[Math.floor(Math.random()*u.hunt.length)],a=rnd(0,6.283);if(h.t>2||Math.sin(h.t*20)>0)trail(u.x+Math.sin(a)*.75,rnd(.15,.9),u.z+Math.cos(a)*.75,brHuntSpark(h.type),.5,1.7)}}
function brHuntHeal(u,n){
  if(typeof vyHealMult==='function')n*=vyHealMult(u);n=Math.min(n,u.max-u.hp);if(!(n>0)||u.hp<=0)return;u.healPop=(u.healPop||0)+n;
  if(u.isMe){P.hp+=n;renderHp()}else u.hp+=n}

/* ---- landing a hit, and taking one ---- */
function brHuntHit(u,f,n){ // u hit f for n
  if(!u||!u.hk||f.isBox||u.net||BR.over)return;
  const l=brHK(u,'leech');if(l)brHuntHeal(u,n*l*(u.isBot&&f.isBot?BR_T.duel:1));
  if(!f.isMe&&!f.isBot)return;const b=brHK(u,'burn'),c=brHK(u,'chill');if(!b&&!c||G.time<(f.huntT||0))return;f.huntT=G.time+.35;
  brHuntPut(f,b?u.isBot&&f.isBot?1:BRH.burnDmg:0,c?1.3:0,0)}
/* a rival's copy on this phone carries the same traits, so its hits on you count here */
function brHuntHitMe(b){if(!b||!b.hk||!b.net||b.isPeer)return;const q=brHK(b,'burn'),c=brHK(b,'chill');if((q||c)&&G.time>=(BR.me.huntT||0)){BR.me.huntT=G.time+.35;brHuntPut(BR.me,q?BRH.burnDmg:0,c?1.3:0,0)}}
function brThorns(u,src,n){ // u was hit by src for n. Never the killing blow
  const k=brHK(u,'thorns');if(!k||!src||src===u||!(src.isMe||src.isBot)||!brUp(src)||n<1)return;brHuntPut(src,0,0,Math.max(1,Math.round(n*k)))}
function brHuntPut(f,burn,chill,thorn){
  if(f.net){netSend({hb:[f.isPeer?DUO.its:f.id,burn,chill,thorn]});return}
  if(f.isMe){if(!P.alive||BR.fin)return;if(burn){if(!(P.burn>0))P.burnTick=.5;P.burn=2;P.burnDmg=burn}if(chill)P.chill=Math.max(P.chill,chill);
    if(thorn){const n=Math.min(thorn,Math.ceil(P.hp)-1);if(n>0){P.hp-=n;hpGhostWait=.3;popNum(P.x,2.6,P.z,'-'+n,'me');renderHp()}}return}
  if(f.state==='dead')return;if(burn){f.hBurn=2;f.hBurnD=burn}if(chill)f.chill=Math.max(f.chill||0,chill);
  if(thorn){const n=Math.min(thorn,Math.ceil(f.hp)-1);if(n>0){f.hp-=n;f.flash.value=Math.max(f.flash.value,.8);if(f.shown)popNum(f.x,2.6,f.z,n,'')}}}

/* ---- HUD: one round portrait each, its ring runs down ---- */
const brHuntIcon=(k,el)=>`<span class="brg hb" style="--c:${BR_HUNT[k].c}"><img alt="" src="${brFoePic(k,el).url}"></span>`;
function brHuntHud(){
  const el=$('brHunt'),L=P.alive&&!BR.over&&BR.me&&BR.me.hunt||[],key=L.map(h=>h.type+h.el).join();
  if(key!==BRH.key){const was=BRH.key.split(',');BRH.key=key;el.innerHTML=L.map(h=>`<span class="hbs" title="${BR_HUNT[h.type].name}">${brHuntIcon(h.type,h.el)}<b></b></span>`).join('');
    L.forEach((h,i)=>{if(!was.includes(h.type+h.el))el.children[i].animate([{transform:'scale(1.7)'},{transform:'scale(1)'}],{duration:380,easing:'cubic-bezier(.2,.8,.2,1.4)'})})}
  L.forEach((h,i)=>{const n=el.children[i],s=String(Math.ceil(h.t)),b=n.lastChild;n.style.setProperty('--p',clamp(h.t/BRH.dur).toFixed(3));if(b.textContent!==s){b.textContent=s;n.classList.toggle('low',h.t<=3)}})}
function brHuntClean(){for(const f of BRH.fly){scene.remove(f.m);f.m.material.dispose()}BRH.fly=[];if(BR.me){BR.me.hunt=[];BR.me.hk=null}BRH.key='';$('brHunt').innerHTML=''}
