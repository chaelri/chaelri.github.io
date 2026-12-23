'use strict';
(() => {
const tau = Math.PI*2, mint=0x92fba5, pink=0xff65a6, gold=0xffbf63, ice=0x94faff;
const kits=[
  {name:'Veya',role:'Spore alchemist',color:'#92fba5',auto:'Thorn spit',icon:'M4 20L11 13M9 15Q5 6 21 3Q18 19 9 15ZM12 12L16 8',detail:'Venom stacks 3 times and lasts 4s.',skills:[
    ['Briar bed',5,'Root a pack in a patch of toxic pollen.','M12 22V11M12 20Q3 20 3 13Q10 13 12 20Q14 13 21 13Q21 20 12 20M12 12Q4 11 5 4L9 6L12 2L15 6L19 4Q20 11 12 12Z'],
    ['Seed burst',7,'Blast poisoned foes and spread venom.','M12 3V7M3 12H7M17 12H21M12 17V21M5 5L8 8M16 16L19 19M5 19L8 16M16 8L19 5M12 8L15 13L12 16L9 13Z'],
    ['Night garden',19,'Grow 3 blooms. Venom ticks twice as fast for 6s.','M18 4A9 9 0 1 0 21 16Q8 17 18 4ZM6 18Q3 11 11 10Q12 16 6 18ZM18 7V12M15.5 9.5H20.5']
  ]},
  {name:'Rook',role:'Arc engineer',color:'#ffbf63',auto:'Live wire',icon:'M5 15L12 5L19 15M5 12A3 3 0 1 0 5 18A3 3 0 1 0 5 12M19 12A3 3 0 1 0 19 18A3 3 0 1 0 19 12M12 2A3 3 0 1 0 12 8A3 3 0 1 0 12 2',detail:'Chain lightning hits up to 3 foes.',skills:[
    ['Tripwire',5,'Pin and shock foes along a live fence.','M4 21V6L7 3V21ZM17 21V6L20 3V21ZM7 13H10L13 8L11 16L15 12H17'],
    ['Rail rush',6,'Dash through foes, leaving a live rail for 3s.','M2 7H10L7 3L21 12L7 21L10 17H2M3 12H14'],
    ['Overclock',18,'Sweep a rotating cage of beams around you for 5s.','M12 2L21 7V17L12 22L3 17V7ZM14 6L8 13H12L10 18L16 10H12Z']
  ]}
];
const svg=path=>`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${path}"/></svg>`;
PALS.Veya=['#47e2a1','#064859','#c4ff76','#118640'];
PALS.Rook=['#ffc53b','#ae380b','#7df8ff','#17599c'];
const gem=(a,b)=>gemMat(a,b,1.1);
const jade=gem('#acff79','#07764b'),berry=gem('#ff81bf','#9c1457'),brass=gem('#ffdd71','#ae4615'),
  steel=gem('#53577c','#101432'),volt=gem('#afffff','#008bc8'),violet=gem('#ae86ff','#422179');
const shard=new THREE.OctahedronGeometry(1),box=new THREE.BoxGeometry(1,1,1),drum=new THREE.CylinderGeometry(1,1,1,8);
function part(parent,geo,mat,x,y,z,w,h,d,rz=0){
  const m=new THREE.Mesh(geo,mat);m.position.set(x,y,z);m.scale.set(w,h,d);m.rotation.z=rz;
  parent.add(m);return m;
}
function flower(parent,x,y,z,r){
  const g=new THREE.Group();parent.add(g);g.position.set(x,y,z);g.scale.setScalar(r);
  for(let i=0;i<7;i++){
    const a=i*tau/7;
    part(g,shard,i%2?berry:violet,Math.sin(a)*.5,.12,Math.cos(a)*.5,.35,.22,.68).rotation.set(-.32,a,0,'YXZ');
  }
  part(g,shard,brass,0,.32,0,.42,.45,.42);return g;
}
function suit(h,id){
  const {neck,spine,elbows}=h.parts, mounts=[];
  function mount(p){const g=new THREE.Group();p.add(g);mounts.push(g);return g}
  const head=mount(neck),body=mount(spine);
  if(!id){
    for(let i=0;i<9;i++){
      const a=i*tau/9;
      part(body,shard,i%2?jade:violet,Math.sin(a)*.45,.46,Math.cos(a)*.43,.31,.57,.19).rotation.set(-.43,a,0,'YXZ');
    }
    part(head,gemGeo([[0,.64],[.84,.62],[.92,.7],[.64,.84],[.35,1.04],[0,1.08]],10),violet,0,0,0,1,1,1,-.13);
    for(let i=-2;i<=2;i++)part(head,shard,jade,i*.24,1.02-Math.abs(i)*.07,-.07,.22,.61,.17,-i*.52);
    flower(head,.39,.91,.42,.54).rotation.x=.85;
    const wand=mount(elbows[1]);wand.rotation.z=-.34;part(wand,drum,jade,0,HAND+.33,.25,.055,1.65,.055).rotation.x=.28;
    flower(wand,0,HAND+1.15,.48,.47).rotation.x=.65;
  }else{
    part(body,drum,steel,0,.84,0,.49,.21,.49);
    part(body,drum,brass,0,.74,0,.5,.1,.5);
    part(body,box,volt,0,.81,.48,.24,.22,.08,Math.PI/4);
    part(head,box,steel,0,.43,.46,1.13,.36,.34);
    part(head,box,volt,0,.45,.64,.85,.1,.05);
    for(const s of [-1,1]){
      part(head,drum,steel,s*.56,.45,0,.32,.25,.32,Math.PI/2);
      part(head,drum,volt,s*.7,.45,0,.22,.1,.22,Math.PI/2);
      part(head,shard,brass,s*.59,.95,-.13,.19,.62,.18,-s*.36);
      const fist=mount(elbows[s<0?0:1]);
      part(fist,drum,steel,0,HAND,0,.34,.51,.34);
      for(const y of [-.22,0,.22])part(fist,drum,y?brass:volt,0,HAND+y,0,.36,.1,.36);
      part(body,box,steel,s*.36,.65,-.48,.4,.93,.42);
      part(body,box,volt,s*.36,1.15,-.48,.25,.16,.27);
    }
  }
  for(const group of mounts){
    const pieces=[];group.traverse(o=>{if(o.isMesh)pieces.push(o)});
    pieces.forEach(m=>addHull(m,.035,OL_BLACK));
  }
  return on=>mounts.forEach(g=>g.visible=on);
}
/* Render the same rig and equipment used in combat, including the faceted shaders. */
function portrait(id){
  const h=buildGemChibi({joints:true,palette:kits[id].name}),sc=new THREE.Scene(),cam=new THREE.OrthographicCamera(-2.15,2.15,2.15,-2.15,.1,30);
  const base=[];h.g.traverse(o=>{if(o.isMesh&&o.material.isShaderMaterial)base.push(o)});
  base.forEach(m=>addHull(m,.045,OL_BLACK));
  suit(h,id);sc.add(h.g);h.g.rotation.y=id?-.48:.44;
  cam.position.set(0,3.25,9);cam.lookAt(0,1.58,0);
  const n=512,rt=new THREE.WebGLRenderTarget(n,n),buf=new Uint8Array(n*n*4),cv=document.createElement('canvas');
  const bg=renderer.getClearColor(new THREE.Color()),alpha=renderer.getClearAlpha(),target=renderer.getRenderTarget();
  try{
    renderer.setClearColor(0,0);renderer.setRenderTarget(rt);renderer.clear();renderer.render(sc,cam);renderer.readRenderTargetPixels(rt,0,0,n,n,buf);
    cv.width=cv.height=n;const ctx=cv.getContext('2d'),img=ctx.createImageData(n,n);
    for(let y=0;y<n;y++)img.data.set(buf.subarray((n-y-1)*4*n,(n-y)*4*n),y*4*n);
    ctx.putImageData(img,0,0);return cv.toDataURL();
  }finally{renderer.setRenderTarget(target);renderer.setClearColor(bg,alpha);rt.dispose()}
}
const suits=kits.map((k,i)=>{k.image=portrait(i);k.cd=[0,0,0];return suit(hero,i)});
let lastDamage=0,sampleTime=0;
const samples=[];
let active=0,auto=0,pose=0,swap=0,garden=0,nextPack=0,pack=0,dash=null,started=false;
const effects=[],paints=new Map(),disc=new THREE.CircleGeometry(1,48),rim=new THREE.RingGeometry(.963,1,56);
const dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const live=e=>e&&e.state!=='spawn'&&e.state!=='dead'&&e.hp>0;
const near=(p,r)=>enemies.filter(e=>live(e)&&dist(e,p)<=r+e.T.r);
const nearest=(p,list)=>list.reduce((a,b)=>!a||dist(b,p)<dist(a,p)?b:a,null);
function paint(color,opacity=1){
  const key=color+'/'+opacity;
  if(!paints.has(key))paints.set(key,new THREE.MeshBasicMaterial({color,opacity,transparent:opacity<1,depthWrite:opacity===1}));
  return paints.get(key);
}
function effect(life,update){
  const g=new THREE.Group();scene.add(g);effects.push({g,t:0,life,update});return g;
}
function strike(e,amount,origin=P,basic=false){
  if(live(e))hitEnemy(e,amount,{x:origin.x,z:origin.z,kb:0,el:'gem',kind:'skill',basic,acc:1});
}
function beam(g,a,b,width,color){
  const m=part(g,box,paint(color),0,0,0,width,width,1);
  function set(u,v){
    m.position.set((u.x+v.x)/2,(u.y+v.y)/2,(u.z+v.z)/2);
    m.scale.z=Math.hypot(u.x-v.x,u.y-v.y,u.z-v.z)||.001;m.lookAt(v.x,v.y,v.z);
  }
  set(a,b);return set;
}
function zap(a,b,col=ice){
  const g=effect(.15,(t,dt,o)=>{for(const m of o.children)m.scale.x=m.scale.y=.11*(1-t/.15)});
  let prev={x:a.x,z:a.z,y:1.25};
  for(let i=1;i<=5;i++){
    const j=i===5?0:.23,p={x:a.x+(b.x-a.x)*i/5+rnd(-j,j),y:1+rnd(-j,j),z:a.z+(b.z-a.z)*i/5+rnd(-j,j)};
    beam(g,prev,p,.11,i%2?col:0xffffff);prev=p;
  }
}
function venom(e,n=1){
  if(!live(e))return;
  if(!e.poison){
    const mark=new THREE.Group();e.g.add(mark);mark.position.y=e.T.size*1.2+1.03;
    for(let i=-1;i<=1;i++)part(mark,shard,paint(mint),i*.24,0,0,.11,.17,.11);
    e.poison={n:0,tick:.5,mark};
  }
  const p=e.poison;p.left=4;p.n=Math.min(3,p.n+n);
  p.mark.children.forEach((m,i)=>{m.visible=i<p.n;m.position.x=(i-(p.n-1)/2)*.24});
}
function bloom(x,z,r,dur){
  let tick=0;
  const g=effect(dur,(t,dt)=>{
    g.scale.setScalar(Math.min(1,t*5,(dur-t)*4));bud.rotation.y=t*1.8;
    bud.position.y=.26+.14*Math.sin(t*5);
    tick-=dt;if(tick>0)return;tick+=.65;
    ringFx(x,z,mint,.3,r,.65,.75);
    for(const e of near(g.position,r)){if(t<.1)e.root=1.6;venom(e)}
  });
  g.position.set(x,.06,z);
  part(g,disc,paint(0x154e56,.54),0,0,0,r,r,1).rotation.x=-Math.PI/2;
  part(g,rim,paint(mint),0,.02,0,r,r,1).rotation.x=-Math.PI/2;
  const bud=flower(g,0,.2,0,1.18);
  for(let i=0;i<12;i++){
    const a=i*tau/12;part(g,shard,i%2?jade:berry,Math.sin(a)*r,.1,Math.cos(a)*r,.14,.29,.14);
  }
}
function wire(a,b,dur){
  let tick=0;
  const dx=b.x-a.x,dz=b.z-a.z,len=dx*dx+dz*dz||1;
  const g=effect(dur,(t,dt)=>{
    g.scale.y=Math.min(1,t*8,(dur-t)*6);
    tick-=dt;if(tick>0)return;tick+=.31;
    for(const e of enemies.slice()){
      if(!live(e))continue;
      const u=clamp(((e.x-a.x)*dx+(e.z-a.z)*dz)/len);
      const p={x:a.x+dx*u,z:a.z+dz*u};
      if(dist(e,p)<1+e.T.r){e.root=Math.max(e.root,.44);strike(e,8,p);zap(p,e)}
    }
  });
  for(const p of [a,b]){
    part(g,drum,steel,p.x,.54,p.z,.26,1.08,.26);
    part(g,shard,volt,p.x,1.26,p.z,.39,.58,.39);
    ringFx(p.x,p.z,gold,.2,1.3,.4);
  }
  for(const y of [.18,.65,1.12])beam(g,{...a,y},{...b,y},.074,y===.65?gold:ice);
}
function cage(){
  let tick=0;
  const g=effect(5,(t,dt)=>{
    const r=Math.min(1,t*3,(5-t)*3)*5;
    g.position.set(P.x,0,P.z);g.rotation.y=t*2.1;g.scale.set(r,1,r);
    tick-=dt;if(tick>0)return;tick+=.17;
    for(const e of near(P,r)){
      const a=Math.atan2(e.x-P.x,e.z-P.z)-g.rotation.y;
      if(Math.abs(Math.sin(3*a))*dist(P,e)<2.6+e.T.r||dist(P,e)>r-.75){
        strike(e,8);if(Math.random()<.28)zap(P,e,gold);
      }
    }
  });
  const points=Array.from({length:6},(_,i)=>({x:Math.sin(i*tau/6),y:.54,z:Math.cos(i*tau/6)}));
  points.forEach((p,i)=>{
    part(g,shard,i%2?brass:volt,p.x,.74,p.z,.084,.74,.084);
    beam(g,p,points[(i+1)%6],.032,ice);
    beam(g,p,{x:0,y:.54,z:0},.039,i%2?gold:0xffffff);
  });
  ringFx(P.x,P.z,ice,.4,5,.34);P.inv=Math.max(P.inv,.55);
}
function target(){
  const pool=near(P,11);
  if(pool.includes(P.lock))return P.lock;
  return pool.sort((a,b)=>near(b,3).length-near(a,3).length||dist(a,P)-dist(b,P))[0]||P;
}
function cast(i){
  const k=kits[active];if(G.paused||!P.alive||k.cd[i]>0||dash||P.roll>0)return;
  const p=target(),a=p===P?P.face:Math.atan2(p.x-P.x,p.z-P.z),dx=Math.sin(a),dz=Math.cos(a);
  if(p===P&&i===0){notice('Move closer to a target');return}
  if(!active&&i===1&&!enemies.some(e=>live(e)&&e.poison)){notice('Apply venom first');return}
  k.cd[i]=k.skills[i][1];pose=.42;notice(k.skills[i][0]);sfx(i===2?'pw_power':active?'spark':'root');
  if(!active){
    if(!i)bloom(p.x,p.z,3.65,4.5);
    if(i===1){
      const marked=enemies.filter(e=>live(e)&&e.poison).map(e=>({x:e.x,z:e.z,n:e.poison.n}));
      const hits=new Map();
      for(const q of marked){
        ringFx(q.x,q.z,pink,.1,3.3,.45);
        for(const e of near(q,3.3))hits.set(e,Math.min(54,(hits.get(e)||0)+10+6*q.n));
      }
      for(const [e,v] of hits){venom(e,2);strike(e,v)}
    }
    if(i===2){
      garden=6;P.inv=Math.max(P.inv,.65);
      for(let j=0;j<3;j++)bloom((P.x+p.x)/2+3.1*Math.sin(a+j*tau/3),(P.z+p.z)/2+3.1*Math.cos(a+j*tau/3),4,6);
    }
  }else if(!i)wire({x:p.x-4.5*dz,z:p.z+4.5*dx},{x:p.x+4.5*dz,z:p.z-4.5*dx},4.2);
  else if(i===1){
    const length=p===P?8:Math.min(10,dist(P,p)+3);
    dash={a:{x:P.x,z:P.z},b:{x:clamp(P.x+dx*length,-ARENA+1,ARENA-1),z:clamp(P.z+dz*length,-ARENA+1,ARENA-1)},t:0,hit:new Set()};
    P.inv=.42;
  }else cage();
  if(i===2)shake=Math.max(.22,shake);
}
function basic(e){
  pose=.23;
  if(active){
    const seen=new Set();let from=P;
    while(e&&seen.size<3){
      seen.add(e);zap(from,e);strike(e,seen.size===1?11:7,from,true);
      from=e;e=nearest(from,near(from,4.8).filter(o=>!seen.has(o)));
    }
    sfx('spark');
  }else{
    const x=P.x,z=P.z;
    const g=effect(.24,(t,dt,o)=>{
      const f=clamp(t/.24);o.position.set(x+(e.x-x)*f,1.4+Math.sin(Math.PI*f)*1.3,e.z*f+z*(1-f));
      o.rotation.y=t*20;if(f===1&&live(e)){venom(e);strike(e,9,P,true);ringFx(e.x,e.z,mint,.15,1,.24)}
    });
    g.position.set(x,1.4,z);part(g,shard,jade,0,0,0,.26,.46,.26);part(g,shard,berry,0,.24,0,.15,.22,.15);
  }
}
function combat(dt){
  if(dash){
    const d=dash;d.t+=dt;const u=clamp(d.t/.24);
    P.x=d.a.x+(d.b.x-d.a.x)*u;P.z=d.a.z+(d.b.z-d.a.z)*u;
    for(const e of near(P,1.3))if(!d.hit.has(e)){strike(e,25);d.hit.add(e)}
    if(u===1){wire(d.a,d.b,3);dash=null}
  }
  garden-=dt;swap-=dt;auto-=dt;pose-=dt;
  for(const k of kits)for(let i=0;i<3;i++)k.cd[i]=Math.max(0,k.cd[i]-dt);
  for(let i=effects.length-1;i>=0;i--){
    const f=effects[i];f.t+=dt;f.update(Math.min(f.t,f.life),dt,f.g);
    if(f.t>=f.life){scene.remove(f.g);effects.splice(i,1)}
  }
  for(const e of enemies.slice()){
    const p=e.poison;if(!p||!live(e))continue;
    p.left-=dt;p.tick-=dt*(garden>0?2:1);p.mark.rotation.y=YAW;
    if(p.tick<=0){p.tick+=.5;strike(e,p.n*4,e);trail(e.x,1,e.z,'nature',.35,1.6)}
    if(p.left<=0){e.g.remove(p.mark);delete e.poison}
  }
  const pool=near(P,10),e=pool.includes(P.lock)?P.lock:nearest(P,pool);
  P.aimPt=e||null;
  if(e&&auto<=0&&P.roll<=0&&P.hurtT<=0&&!dash){basic(e);auto=active?.39:.54}
}
const hud=document.createElement('section');hud.id='trial';$('stage').append(hud);
hud.innerHTML=`<div id="battle"><div id="readout"><strong></strong><div><i></i></div><span></span><small id="trialDps">0 DPS</small></div>
<button id="guide" aria-label="Pause and see skills">${svg('M8 5V19M16 5V19')}</button>
<button id="swapHero"></button><div id="actions"></div><output id="callout"></output></div>
<div id="guidePanel"><div id="brief"><div id="art"><div id="halo"></div><img alt=""><div id="choices"></div></div>
<div id="details"><div id="identity"></div><div id="kit"></div><button id="playTrial"></button></div></div></div>`;
const glyphs=['Q','R','F','Space'];
function notice(s){
  const o=$('callout');o.textContent=s;o.getAnimations().forEach(a=>a.cancel());
  o.animate([{opacity:0,transform:'translateY(8px)'},{opacity:1,offset:.12},{opacity:1,offset:.67},{opacity:0,transform:'translateY(-12px)'}],{duration:1250});
}
function pick(i){
  active=i;const k=kits[i],alt=kits[1-i];
  hud.style.setProperty('--tone',k.color);
  suits.forEach((s,j)=>s(i===j));hero.setPalette(k.name);hero.g.visible=started;
  $('art').querySelector('img').src=k.image;
  $('art').querySelector('img').animate([{transform:'translateY(12px) scale(.95)'},{transform:'none'}],{duration:300,easing:'ease-out'});
  $('choices').innerHTML=kits.map((o,j)=>`<button aria-pressed="${i===j}" data-id="${j}">${o.name}</button>`).join('');
  $('identity').innerHTML=`<h2>${k.name}</h2><b>${k.role}</b>`;
  $('kit').innerHTML=`<div>${svg(k.icon)}<div><b>${k.auto}</b> <span>Auto</span><p>${k.detail}</p></div></div>`+k.skills.map(([name,cd,text,path],j)=>`<div>${svg(path)}<div><b>${name}</b> <span>${j===2?'Ultimate · ':''}${cd}s</span><p>${text}</p></div></div>`).join('');
  $('playTrial').textContent=(started?'Resume as ':'Play as ')+k.name;
  $('swapHero').innerHTML=`<img alt="" src="${alt.image}"><span>${alt.name}<small>Swap · E</small></span>`;
  $('swapHero').style.color=alt.color;
  $('actions').innerHTML=[...k.skills,['Dodge',1,'','M4 16L10 10L4 4M12 20L20 12L12 4']].map(([name,cd,text,path],j)=>`<button data-action="${j}" aria-label="${name}" title="${name} (${glyphs[j]})"><i>${svg(path)}<em></em></i><span>${glyphs[j]}</span></button>`).join('');
  hud.querySelector('#readout strong').textContent=k.name;
  paintHud();
}
function sampleDamage(dt){
  sampleTime+=dt;
  if(sampleTime<.2)return;
  samples.push({amount:G.dmg-lastDamage,dt:sampleTime});
  lastDamage=G.dmg;sampleTime=0;
  if(samples.length>15)samples.shift();
  const amount=samples.reduce((s,a)=>s+a.amount,0);
  const duration=samples.reduce((s,a)=>s+a.dt,0);
  $('trialDps').textContent=Math.round(amount/duration)+' DPS';
}
function paintHud(){
  const k=kits[active];let j=0;
  for(const b of $('actions').children){
    const left=j===3?Math.max(0,P.rollCD):k.cd[j],v=left?String(Math.ceil(left)):'';
    if(b.last!==v){b.last=v;b.querySelector('em').textContent=v;b.classList.toggle('spent',!!left)}
    j++;
  }
  $('swapHero').disabled=swap>0||!!dash;
  hud.querySelector('#readout i').style.width=100*P.hp/P.max+'%';
  const stats=hud.querySelector('#readout span'),str=G.kills+' KOs';
  if(stats.textContent!==str)stats.textContent=str;
}
function change(){
  if(swap>0||dash||!P.alive||G.paused)return;
  swap=.65;auto=.12;pick(1-active);sfx('roll');ringFx(P.x,P.z,active?gold:mint,.2,2.4,.4);
  notice(kits[active].name);
}
function menu(on){
  keys.clear();G.paused=on;hud.classList.toggle('reading',on);
  if(!on){
    document.activeElement.blur();started=true;hero.g.visible=true;audio();if(!pack)notice(PHONE.matches?'Drag on the left to move':'WASD to move · E to swap');
  }
}
function action(j){if(!G.paused&&P.alive){audio();if(j===3){if(!dash)tryRoll()}else cast(j)}}
/* The arena suppresses synthetic clicks after quick successive taps. */
hud.addEventListener('touchend',e=>{
  const b=e.target.closest('button');
  if(!b||b.closest('#actions'))return;
  e.preventDefault();e.stopPropagation();
  const p=e.changedTouches[0];
  if(b.contains(document.elementFromPoint(p.clientX,p.clientY)))b.click();
},{passive:false});
$('guide').onclick=()=>menu(true);
$('choices').onclick=e=>{if(e.target.dataset.id!=null)pick(+e.target.dataset.id)};
$('playTrial').onclick=()=>menu(false);
$('swapHero').onclick=change;
$('actions').onpointerdown=e=>{const b=e.target.closest('button');if(b){e.preventDefault();action(+b.dataset.action)}};
$('actions').onclick=e=>{if(!e.detail&&e.target.closest('button'))action(+e.target.closest('button').dataset.action)};
addEventListener('keydown',e=>{
  if(e.metaKey||e.ctrlKey||e.altKey)return;
  if(!P.alive){e.stopImmediatePropagation();if(e.code==='Enter'||e.code==='KeyR')$('again').click();return}
  const key=e.code;
  if(['KeyW','KeyA','KeyS','KeyD','ArrowLeft','ArrowRight','ArrowUp','ArrowDown','KeyM'].includes(key)&&!G.paused)return;
  e.stopImmediatePropagation();
  if(e.target.closest('textarea,input'))return;
  if(key==='Tab'||(['Space','Enter'].includes(key)&&e.target.closest('button')&&e.target.matches(':focus-visible')))return;
  e.preventDefault();if(e.repeat||!P.alive)return;
  if(key==='Escape'||key==='KeyP'||G.paused&&key==='Enter')menu(!G.paused);
  else if(key==='KeyE'||key==='Digit1'||key==='Digit2'){
    if(G.paused)pick(key==='KeyE'?1-active:Number(key.at(-1))-1);
    else if(key==='KeyE'||Number(key.at(-1))!==active+1)change();
  }else{
    const j=['KeyQ','KeyR','KeyF','Space'].indexOf(key);if(j!==-1)action(j);
  }
},true);
document.addEventListener('visibilitychange',()=>{if(document.hidden&&P.alive)menu(true)});
function reinforce(){
  const a=dist(P,{x:0,z:0})>ARENA-9?Math.atan2(-P.x,-P.z):pack*2.4+YAW+Math.PI,count=Math.min(7,14-enemies.length);
  pack++;G.wave=1+Math.min(6,Math.floor((pack-1)/3));
  for(let j=0;j<count;j++){
    const angle=a+(j-3)*.25,r=7+j%2*1.9;
    spawnEnemy(j===3?'golem':j===5&&pack>1?'spitter':j%2?'shard':'bouncer',
      clamp(P.x+Math.sin(angle)*r,-ARENA+1,ARENA-1),clamp(P.z+Math.cos(angle)*r,-ARENA+1,ARENA-1));
  }
}
const advance=step;
step=function(dt,t,raw){
  G.noAttack=true;G.spawnT=99;G.wl=99;
  if(P.alive){
    nextPack-=dt;
    if(nextPack<=0&&enemies.length<10){reinforce();nextPack=5.6}
    if(!enemies.length)nextPack=Math.min(nextPack,.5);
    combat(dt);
  }
  advance(dt,t,raw);
  sword.visible=backSword.visible=bow.visible=backBow.visible=false;
  if(P.alive&&P.roll<=0&&P.hurtT<=0){
    const swing=Math.sin(Math.PI*clamp(pose/.32));
    armR.rotation.x=-.43-swing*1.15;elR.rotation.x=-.62;
    if(active){armL.rotation.x=-.85+swing*.54;elL.rotation.x=-.75}
    if(dash)spine.rotation.x=.65;
  }
  sampleDamage(dt);paintHud();
};
gainXp=()=>{};
runEnded=()=>0;
showCombo=()=>{};
waveBanner=()=>{};
window.TLW_CONFIDENCE={score:8,holds:'Damage tuning against long waves',next:'Balance with player feedback'};
/* Use the arena rules without survival's automatic reserve heroes or their passives. */
G.mode='trial';G.cls='sword';kaelMode(false);startGame();
for(const e of enemies.slice())killEnemy(e,true);
for(const r of rocks)scene.remove(r.g);
rocks=[];
setKnight(false);setScout(false);sword.visible=backSword.visible=false;
P.max=P.hp=180;G.intro=1;G.noAttack=true;
$('again').onclick=()=>location.reload();
document.body.classList.add('pairTrial');pick(0);menu(true);
})();
