'use strict';
// ================= hits, statuses, juice =================
let hitStop=0,hsCD=0;const hs=x=>{if(hsCD>0||x<=0)return;hitStop=Math.max(hitStop,x);hsCD=x+.4};
// ultimate meter: ~29 basic hits, or fewer with skills mixed in. Passive auto-effects and the ultimate's own hits give nothing.
let ugAt=0,ugSkill=0;
function ultGain(o){if(G.mode==='royale'||!P.alive||P.charge>=1||AUTO_HIT||o.kind==='nova'||ultOn())return;let g=o.basic?.035:.025;
  if(!o.basic){if(G.time-ugAt>1||G.time<ugAt){ugAt=G.time;ugSkill=0}g=Math.min(g,.15-ugSkill);ugSkill+=g} /* a multi-hit skill on a crowd gives at most 15% a second */
  if(g>0)P.charge=Math.min(1,P.charge+g*(1+.4*U.nova))}
/* hit reactions: light monsters flinch and lose whatever they were doing; sturdy ones (golem, ram, titan, any elite) shrug hits off */
const STURDY={golem:1,ram:1,titan:1},FLINCH=.5;
function flinch(e){if(e.elite||STURDY[e.type]||e.state==='spawn'||e.state==='dead'||AUTO_HIT)return;e.stag=FLINCH;
  if(e.state!=='chase'){e.state='recover';e.t=0}e.combo=0;e.quick=false;e.cd=Math.max(e.cd||0,.9);
  if(e.slamRing){scene.remove(e.slamRing);e.slamRing=null}if(e.line){scene.remove(e.line);e.line=null}if(e.tele){scene.remove(e.tele.g);e.tele=null}e.rain=null}
function hitChunks(e,dx,dz,L,el,cr,acc){
  const k=EL[el]?el:'gem',cols=EL[k].blade||['#fff6dc','#cf9226'],nx=dx/L,nz=dz/L,ang=Math.atan2(nx,nz),sz=e.T.size||1,hy=Math.max(.7,sz*.85);
  const hx=e.x-nx*Math.min(.5,.35*sz),hz=e.z-nz*Math.min(.5,.35*sz),cnt=shards.length>160?1:acc?1:cr?6:3;
  for(let i=0;i<cnt;i++){
    const a=ang+rnd(-.7,.7),sp=rnd(4,cr?8.5:6.5),m=bp(shardG,shardMat(cols));
    m.position.set(e.x+nx*.2,hy,e.z+nz*.2);m.scale.setScalar(rnd(.82,cr?1.32:1.08));
    shards.push({m,vx:Math.sin(a)*sp,vz:Math.cos(a)*sp,vy:rnd(3.2,6.2),rx:rnd(-10,10),rz:rnd(-10,10),t:0,life:rnd(.38,.6)});
  }
  for(let i=0,n=acc?1:cr?4:2;i<n;i++)trail(hx+rnd(-.25,.25),hy+rnd(-.15,.25),hz+rnd(-.25,.25),k,.28,rnd(1,1.4));
}
function hitEnemy(e,base,o){ // o:{x,z,kb,el,bonus,kind}
  if(e===G.boss&&G.bossIntro?.lair)return;
  const m=typeof WD!=='undefined'&&WD.on?1:mult(o.el,e.el),cr=o.crit||o.kind!=='nova'&&Math.random()<U.crit*.1,sk=o.basic?1:SKM();
  let dmg=Math.max(1,Math.round(base*ATKM()*sk*(1+.2*U.dmg)*m*(o.bonus||1)*(typeof solMarkMult==='function'?solMarkMult(e):1)*(typeof vyVulnMult==='function'?vyVulnMult(e):1)*(cr?2+.25*U.critd+(o.crit?.3*Math.max(0,U.leap-1):0):1)*(e.elite&&m<=1?.5:1)*(P.buff&&P.buff.type==='power'?1.5:1)*(G.mode==='story'&&G.stage&&G.stage.pdm||1)*(KAEL&&o.basic?KAEL_BASIC:1)*(KAEL&&!o.basic&&!AUTO_HIT&&o.kind!=='nova'&&!KA.ult?KAEL_SKILL:1)));
  if(G.mode==='royale'){dmg=royaleHit(e,dmg,o);if(!dmg)return}
  e.hp-=dmg;G.dmg+=dmg;ultGain(o);if(G.mode==='royale')fgRide(e,dmg,o);if(!e.isBot)flinch(e);
  if(e===G.boss)$('bossBar').animate([{transform:'translateX(-5px)'},{transform:'translateX(5px)'},{transform:'none'}],{duration:180});e.flash.value=1;e.ghostWait=.35;e.shakeT=.25;e.pop=1;
  const dx=e.x-o.x,dz=e.z-o.z,L=Math.hypot(dx,dz)||1,k=o.kb/e.T.size*(e.frozen>0?.3:1)*(e.state==='wind'||e.state==='dash'?.12:1); /* poise: once it commits, hits do not push it off its attack */e.kx+=dx/L*k;e.kz+=dz/L*k;
  e.body.scale.set(1.18,.8,1.18);
  hitChunks(e,dx,dz,L,o.el,cr,o.acc);
  if(o.acc){e.accD=(e.accN&&!e.accN.dead&&nums.includes(e.accN)?e.accD:0)+dmg;e.accN=holdNum(e.accN,e.x,e.T.size*1.3+.7,e.z,e.accD,'acc',null,.8)}
  else popNum(e.x,e.T.size*1.3+.7,e.z,dmg,cr?'crit':m<1?'resist':'');
  if(P.tallyOn&&!o.basic&&!AUTO_HIT){P.tally+=dmg;P.tallyN++;P.tallyLast=G.time}
  P.combo++;P.comboT=2.6;showCombo();const SK={10:'on fire',25:'unstoppable',50:'gem storm',100:'legendary'};if(SK[P.combo])streak(SK[P.combo]);
  sfx('hit',m>1||(o.bonus||1)>1);if(m>1)sfx('weak');
  hs(o.kind==='skill'?0:o.kind==='sword'?(m>1||(o.bonus||1)>1?.05:.03):.02);
  if(e.isBot){if(e.hp<=0)killEnemy(e);return} /* heroes shrug off the monsters' burn, freeze and root build-up: only skills hold them */
  // statuses
  if(o.el==='fire')e.burn=3;
  if(o.el==='water'){e.chill=2.5;e.chillN++;if(e.chillN>=(U.status?2:3)){e.frozen=1.3;e.chillN=0;e.state=e.state==='wind'||e.state==='dash'?'recover':e.state;if(e.slamRing){scene.remove(e.slamRing);e.slamRing=null}sfx('freeze');popNum(e.x,e.T.size*1.3+1.4,e.z,'frozen','dot',EL.water.c)}}
  if(o.el==='nature'){e.natN++;healPlayer(1,true);if(e.natN>=3){e.root=1.4*(1+.5*U.status);e.natN=0;sfx('root');popNum(e.x,e.T.size*1.3+1.4,e.z,'rooted','dot',EL.nature.c)}}
  if(e.hp<=0)killEnemy(e);
}
function tickStatuses(e,dt){
  if(e.burn>0){e.burn-=dt;e.burnTick-=dt;if(e.burnTick<=0){e.burnTick=.5;const bd=Math.round(4*(1+.5*U.status));e.hp-=bd;e.ghostWait=.3;e.shakeT=Math.max(e.shakeT,.1);popNum(e.x,e.T.size*1.1+.5,e.z,bd,'dot');sfx('burn');if(e.hp<=0){killEnemy(e);return false}}
    if(Math.random()<dt*14)ember(e.x+rnd(-.4,.4)*e.T.size,e.T.size*rnd(.3,1),e.z+rnd(-.4,.4)*e.T.size)}
  if(e.chill>0){e.chill-=dt;if(e.chill<=0)e.chillN=0}
  if(e.frozen>0)e.frozen-=dt;if(e.stun>0)e.stun-=dt;if(e.root>0)e.root-=dt;
  e.ice.material.opacity=e.frozen>0?.62:e.chill>0?.22:0;e.ice.visible=e.ice.material.opacity>0; // an invisible overlay still costs a draw call
  e.rootM.material.opacity=e.root>0?.85:0;e.rootM.visible=e.root>0;e.rootM.rotation.z+=dt*2;
  return true;
}
const emberG=new THREE.OctahedronGeometry(.07),emberM=new THREE.MeshBasicMaterial({color:0xffa060,transparent:true,blending:THREE.AdditiveBlending,depthWrite:false});
function ember(x,y,z){const m=bp(emberG,emberM);m.position.set(x,y,z);fx.push({m,t:0,life:.6,kind:'ember',vy:rnd(1.5,2.6)})}

// damage numbers: pop with overshoot, arc out and fall, fade
const numsEl=$('nums'),v3=new THREE.Vector3();
// a number that stays put and counts up (whirl damage-over-time, skill totals); re-pops each update
const cleanNumTxt=txt=>{if(typeof txt==='number')return String(Math.round(txt));const s=String(txt),m=s.match(/^([+-]?)(\d+\.\d+)$/);if(!m)return s;const v=Math.round(Number(s));return(m[1]==='+'&&v>0?'+':'')+v};
function holdNum(n,x,y,z,txt,cls,tag,life=.9){txt=cleanNumTxt(txt);if(!n||n.dead||!nums.includes(n)){popNum(x,y,z,txt,cls,null,tag);n=nums[nums.length-1];if(!n)return null;n.stick=true;n.vx=n.vy=0;n.ox=0;n.oy=-24}
  else{n.el.innerHTML=(tag?`<small>${tag}</small>`:'')+txt;n.t=.0}n.x=x;n.y=y;n.z=z;n.life=life;return n}
function popNum(x,y,z,txt,cls,color,tag){txt=cleanNumTxt(txt);if(G.mode==='royale'){if(cls!=='say'&&!/^[+-]?\d/.test(txt))return;tag=null} /* royale: numbers only, no words floating over a fight, except the few that answer a button or a hit */
  if(!tag&&!color&&(cls===''||cls==='resist')&&/^\d+$/.test(txt)){const v=+txt; // merge: a hit near a fresh number of the same kind adds into it instead of a new label
    for(const n of nums)if(n.v!=null&&n.cls===cls&&!n.stick&&!n.keep&&n.t<.3&&Math.abs(n.x-x)<1&&Math.abs(n.z-z)<1){n.v+=v;n.el.textContent=n.v;n.t=Math.min(n.t,.08);n.vy=Math.min(n.vy,-160);return}}
  if(nums.length>(MOB?24:36)){if(cls==='dot'||cls==='resist'||cls==='')return;const i=nums.findIndex(n=>!n.keep);if(i>=0){const o=nums.splice(i,1)[0];o.el.remove()}}const el=document.createElement('div');el.className='num '+cls;if(color)el.style.color=color;el.innerHTML=(tag?`<small>${tag}</small>`:'')+txt;numsEl.appendChild(el);
  if(cls==='crit')for(let i=0;i<3;i++){const st=document.createElement('i');st.className='st';st.style.left=(i*26-10)+'%';st.style.top=(i%2?-14:-4)+'px';el.appendChild(st);st.animate([{transform:'scale(0) rotate(0)'},{transform:'scale(1.2) rotate(90deg)',offset:.3},{transform:'scale(0) rotate(180deg)'}],{duration:700,delay:i*60,fill:'both'})}
  const big=cls==='crit'||cls==='me';nums.push({el,x,y,z,t:0,ox:0,oy:0,vx:rnd(-70,70),vy:big?-330:-240,life:big?1:.75,big,cls,v:!tag&&!color&&/^\d+$/.test(String(txt))?+txt:null})}
const edgePool=[];
function drawEdges(){if(G.mode==='royale'&&!G.title)return;let n=0;if(!G.title&&P.alive){const W=VW(),H=VH(),m=28,list=[];
    for(const e of enemies){if(e.state==='spawn'||e.T.boss)continue;v3.set(e.x,1,e.z).project(camera);const sx=(v3.x*.5+.5)*W,sy=(-v3.y*.5+.5)*H;if(sx>0&&sx<W&&sy>0&&sy<H&&v3.z<1)continue;list.push([e,sx,sy,(e.x-P.x)**2+(e.z-P.z)**2])}
    list.sort((a,b)=>a[3]-b[3]);for(const[e,sx,sy]of list.slice(0,APP?3:10)){const cx=W/2,cy=H/2,dx=sx-cx,dy=sy-cy,k=Math.min((W/2-m)/Math.abs(dx||1e-3),(H/2-m)/Math.abs(dy||1e-3));
      const x=cx+dx*k,y=cy+dy*k,ang=Math.atan2(dy,dx)+Math.PI/2;let el=edgePool[n];if(!el){el=document.createElement('i');el.innerHTML='<svg viewBox="0 0 24 22"><path d="M12 3 L21 19 L3 19Z"/></svg>';$('edges').appendChild(el);edgePool[n]=el}n++;
      el.className='edge'+(e.T.boss?' big':'');el.style.setProperty('--c',EL[e.el].c);el.style.display='';el.style.transform=`translate(${x}px,${y}px) translate(-50%,-50%) rotate(${ang}rad)`}}
  for(let i=n;i<edgePool.length;i++)edgePool[i].style.display='none';
  const bm=$('bossMk'),b=G.boss;let show=false;if(b&&!G.title&&P.alive){const W=VW(),H=VH();v3.set(b.x,1.5,b.z).project(camera);const sx=(v3.x*.5+.5)*W,sy=(-v3.y*.5+.5)*H;
    if(!(sx>0&&sx<W&&sy>0&&sy<H&&v3.z<1)){show=true;const m=44,cx=W/2,cy=H/2,dx=sx-cx,dy=sy-cy,k=Math.min((W/2-m)/Math.abs(dx||1e-3),(H/2-m)/Math.abs(dy||1e-3));
      bm.style.transform=`translate(${cx+dx*k-38}px,${cy+dy*k-38}px)`;bossPortrait(b);bm.querySelector('.pt').style.transform=`rotate(${Math.atan2(dy,dx)+Math.PI/2}rad)`;bm.style.setProperty('--c',EL[b.el].c)}}
  bm.style.display=show?'block':'none';// the top bar only steps aside while the boss's own bar is really readable: never during an ultimate, and not when a close-up pushes it off screen
  let own=false;if(b&&!show&&!G.title&&P.alive&&!ultOn()){b.bar.getWorldPosition(v3).project(camera);own=b.bar.visible&&v3.z<1&&Math.abs(v3.x)<.8&&v3.y<.75&&v3.y>-.85}
  $('boss').classList.toggle('seen',own)}
const ultOn=()=>!!(G.starCine||P.stormT>0||(P.mv&&P.mv.k==='blink')||(typeof WS!=='undefined'&&WS.cine)||(typeof KA!=='undefined'&&(KA.ult||KA.camOut))||(typeof VY!=='undefined'&&VY.cine)||(typeof RK!=='undefined'&&RK.cine)||kitCine()||$('lbox').classList.contains('on'));
// boss marker portrait: a small camera in front of the boss renders its real face into the marker every few frames
const BPR=new THREE.WebGLRenderTarget(128,128),bpCam=new THREE.PerspectiveCamera(28,1,.5,80),bpBuf=new Uint8Array(128*128*4);let bpCtx=null,bpImg=null,bpF=0;
function bossPortrait(b){if(b._pic||b.state==='spawn')return;b._pic=1; // a still headshot: rendered once per boss, titan only, on a clear background
  if(!bpCtx){bpCtx=$('bmC').getContext('2d');bpImg=bpCtx.createImageData(128,128)}
  const sz=b.T.size,D=sz*3.5,f=b.face;bpCam.position.set(b.x+Math.sin(f)*D,sz*1.3,b.z+Math.cos(f)*D);bpCam.lookAt(b.x,sz*.75,b.z);
  const hid=[];scene.children.forEach(o=>{if(o!==b.g&&o.visible&&!o.isLight){o.visible=false;hid.push(o)}});const bg=scene.background,fog=scene.fog;scene.background=null;scene.fog=null;
  const bv=b.bar.visible;b.bar.visible=false;const hl=b.body.userData.hulls||[];hl.forEach(h=>h.visible=false);const cc=new THREE.Color(),ca=renderer.getClearAlpha();renderer.getClearColor(cc);renderer.setClearColor(0x000000,0);
  const prev=renderer.getRenderTarget();renderer.setRenderTarget(BPR);renderer.clear();renderer.render(scene,bpCam);renderer.readRenderTargetPixels(BPR,0,0,128,128,bpBuf);renderer.setRenderTarget(prev);
  renderer.setClearColor(cc,ca);b.bar.visible=bv;hl.forEach(h=>h.visible=true);hid.forEach(o=>o.visible=true);scene.background=bg;scene.fog=fog;
  const d=bpImg.data;for(let y=0;y<128;y++)d.set(bpBuf.subarray((127-y)*512,(128-y)*512),y*512);bpCtx.putImageData(bpImg,0,0)}
// ---- waves ----
const waveQuota=w=>w%10===0?0:APP?Math.min(7+w,24):Math.min(3+Math.ceil(w/3),12); /* ~7s per wave, 30 waves in ~4 min: tiny quotas (4 -> 12), titan only every 10th wave */
function waveTag(){const e=enemies[enemies.length-1];if(e){e.wv=G.wave;G.wsp++}}
function startWave(w){G.wave=w;G.wq=waveQuota(w);G.wl=G.wq;G.wsp=0;G.wGo=w;G.spawnT=Math.min(G.spawnT,1.2);waveBanner(w)}
function waveBanner(w){if(G.mode==='story'){storyBanner();return}const b=$('wvB');b.innerHTML=w%10===0?`<b>wave <i>${w}</i></b><span>the titan</span>`:`<b>wave <i>${w}</i></b><span>${G.wq} monsters</span>`;b.getAnimations().forEach(a=>a.cancel());
  b.animate([{opacity:0,transform:'translateY(16px) scale(.9)',easing:'cubic-bezier(.2,.8,.2,1)'},{opacity:1,transform:'none',offset:.1},{opacity:1,transform:'none',offset:.93,easing:'ease-in'},{opacity:0,transform:'translateY(-6px)'}],{duration:2600})}
const HZQ=new URLSearchParams(location.search),HZ=HZQ.get('fb')||'EG',HZW=HZQ.get('hz')||'B'; /* fire bomb variant (Charlie wants a stronger one, picking) / slow puddle: Charlie picked B frost bloom */ /* fire bomb + water puddle effect variants while Charlie picks; A = current */
const HZM=(c,o)=>new THREE.MeshBasicMaterial({color:c,transparent:true,opacity:o,blending:THREE.AdditiveBlending,depthWrite:false}),HZ_BALL=new THREE.IcosahedronGeometry(1,1),HZ_CONE=new THREE.ConeGeometry(.35,1,7),HZ_DISK=new THREE.CircleGeometry(1,40),HZ_BAR=new THREE.BoxGeometry(1,.03,1);
function bombTele(h,k,dt){
  if(HZ!=='A'&&HZ!=='C'&&HZ!=='D'){if(!h.core){h.core=new THREE.Mesh(HZ_BALL,HZM(0xffb347,.9));h.m.add(h.core)}const s=.25+.45*k+.08*Math.sin(h.t*30);h.core.scale.setScalar(s);h.core.position.y=.4+.2*k;if(Math.random()<dt*(10+30*k))ember(h.x+rnd(-.3,.3),rnd(.2,.8),h.z+rnd(-.3,.3))}
  if(HZ==='C'){if(!h.cr){h.cr=[];const n=7,a0=rnd(0,6.28);for(let i=0;i<n;i++){const a=a0+i/n*6.28+rnd(-.2,.2),m=new THREE.Mesh(HZ_BAR,HZM(0xff7a2a,.95));m.rotation.y=a;m.userData.a=a;h.m.add(m);h.cr.push(m)}}
    for(const m of h.cr){const L=h.r*k;m.scale.set(.14,1,Math.max(.01,L));m.position.set(Math.sin(m.userData.a)*L/2,.02,Math.cos(m.userData.a)*L/2);m.material.opacity=.6+.4*Math.abs(Math.sin(h.t*20))}}
  if(HZ==='D'){if(!h.cl){h.cl=[0,1,2].map(i=>{const m=new THREE.Mesh(BOMB_RG,new THREE.MeshBasicMaterial({color:0xffd04a,transparent:true,opacity:.8,depthWrite:false,depthTest:false}));m.rotation.x=-Math.PI/2;m.renderOrder=5;h.m.add(m);return m})}
    h.cl.forEach((m,i)=>{const q=((h.t*1.6+i/3)%1);m.scale.setScalar(h.r*(1-q)+.05);m.material.opacity=.85*q})}} /* rings collapse into the centre like a countdown */
const FIRE_SH=['#ffd27a','#c2410c'];
function fireChunks(h,n,sp){for(let i=0;i<n;i++){const m=new THREE.Mesh(shardG,shardMat(FIRE_SH)),a=Math.random()*6.28,v=rnd(sp*.5,sp);m.position.set(h.x,.5,h.z);m.scale.setScalar(rnd(1,1.8));scene.add(m);shards.push({m,vx:Math.cos(a)*v,vz:Math.sin(a)*v,vy:rnd(5,9),rx:rnd(-10,10),rz:rnd(-10,10),t:0,life:rnd(.7,1.1)})}}
function heatFlash(o){$('flash').animate([{opacity:o,background:'#ffb15a'},{opacity:0,background:'#ffb15a'}],{duration:380})}
function HZ_E(h,r){const b=new THREE.Mesh(HZ_BALL,HZM(0xff7a1f,.9));b.position.set(h.x,.8,h.z);fadeFx(b,.5,.3,r*1.4,.95);const b2=new THREE.Mesh(HZ_BALL,HZM(0xfff0b0,1));b2.position.set(h.x,.8,h.z);fadeFx(b2,.3,.2,r*.75,1); /* E: mega fireball */
    for(const[d0,d1,l]of[[.3,r*1.5,.4],[.2,r*2.3,.6]]){const w=new THREE.Mesh(BOMB_RG,HZM(0xffb347,.95));w.rotation.x=-Math.PI/2;w.position.set(h.x,.25,h.z);fadeFx(w,l,d0,d1,.95)}
    for(let i=0;i<8;i++){const a=i/8*6.28,d=rnd(.3,.75)*r,c=new THREE.Mesh(HZ_CONE,HZM(i%2?0xffd04a:0xff4a12,.95));c.position.set(h.x+Math.sin(a)*d,1.3,h.z+Math.cos(a)*d);c.scale.set(1.3,3.4,1.3);fadeFx(c,.55,1,1,.95)}
    fireChunks(h,10,7);heatFlash(.35);shake=Math.max(shake,.45);for(let i=0;i<24;i++)ember(h.x+rnd(-1,1)*r,rnd(.2,3),h.z+rnd(-1,1)*r);}
function flameSpiral(h,r){for(let i=0;i<18;i++){const a=i*.7,y=.3+i*.18,d=.4+i*.05*r,c=new THREE.Mesh(HZ_CONE,HZM(i%3?0xff7a1f:0xffd04a,.9));
    c.position.set(h.x+Math.sin(a)*d,y,h.z+Math.cos(a)*d);c.rotation.z=Math.sin(a)*.6;c.rotation.x=Math.cos(a)*.6;c.scale.set(1,1.6,1);fx.push({m:c,mat:c.material,t:-i*.015,life:.6,kind:'fade',s0:1,s1:.3,o:.95,spin:{x:h.x,z:h.z,a,y,d}});scene.add(c)}}
function bombBoom(h){if(HZ==='A')return;const r=h.r;if(HZ==='EG'){flameSpiral(h,r);HZ_E(h,r);return} /* Charlie picked E + G: mega fireball + flame tornado */
  if(HZ==='E'){HZ_E(h,r);return}
  if(HZ==='F'){const col=new THREE.Mesh(HZ_CONE,HZM(0xff5a1a,.9));col.position.set(h.x,2.6,h.z);col.scale.set(r*1.1,5.5,r*1.1);fadeFx(col,.6,1,1,.95); /* F: volcano */
    const col2=new THREE.Mesh(HZ_CONE,HZM(0xffd36a,.95));col2.position.set(h.x,2,h.z);col2.scale.set(r*.6,4.2,r*.6);fadeFx(col2,.45,1,1,1);
    const pool=new THREE.Mesh(HZ_DISK,new THREE.MeshBasicMaterial({color:0xff6a1f,transparent:true,opacity:.7,blending:THREE.AdditiveBlending,depthWrite:false}));pool.rotation.x=-Math.PI/2;pool.position.set(h.x,.08,h.z);pool.scale.setScalar(r*.9);fadeFx(pool,1.4,r*.9,r*.9,.7);
    fireChunks(h,16,9);heatFlash(.3);shake=Math.max(shake,.4);for(let i=0;i<20;i++)ember(h.x+rnd(-.6,.6)*r,rnd(1,4),h.z+rnd(-.6,.6)*r);return}
  if(HZ==='G'){for(let i=0;i<18;i++){const a=i*.7,y=.3+i*.18,d=.4+i*.05*r,c=new THREE.Mesh(HZ_CONE,HZM(i%3?0xff7a1f:0xffd04a,.9)); /* G: flame tornado */
      c.position.set(h.x+Math.sin(a)*d,y,h.z+Math.cos(a)*d);c.rotation.z=Math.sin(a)*.6;c.rotation.x=Math.cos(a)*.6;c.scale.set(1,1.6,1);fx.push({m:c,mat:c.material,t:-i*.015,life:.6,kind:'fade',s0:1,s1:.3,o:.95,spin:{x:h.x,z:h.z,a,y,d}});scene.add(c)}
    const b=new THREE.Mesh(HZ_BALL,HZM(0xff8a2a,.85));b.position.set(h.x,.7,h.z);fadeFx(b,.4,.3,r,.9);fireChunks(h,8,6);heatFlash(.25);shake=Math.max(shake,.35);return}
  if(HZ==='H'){const b=new THREE.Mesh(HZ_BALL,HZM(0xff8a2a,.9));b.position.set(h.x,.7,h.z);fadeFx(b,.4,.3,r*1.1,.9); /* H: phoenix burst */
    for(let i=0;i<12;i++){const a=i/12*6.28;streakFx(h.x+Math.sin(a)*r*.5,.4,h.z+Math.cos(a)*r*.5,a,r*1.6,{w:1.2,life:.45})}
    const col=new THREE.Mesh(HZ_CONE,HZM(0xffc04a,.9));col.position.set(h.x,2.2,h.z);col.scale.set(.9,4.5,.9);fadeFx(col,.5,1,1,.95);
    const w=new THREE.Mesh(BOMB_RG,HZM(0xffb347,.95));w.rotation.x=-Math.PI/2;w.position.set(h.x,.25,h.z);fadeFx(w,.5,.3,r*2,.95);fireChunks(h,10,7);heatFlash(.3);shake=Math.max(shake,.4);return}
  if(HZ==='B'||HZ==='D'){const b=new THREE.Mesh(HZ_BALL,HZM(0xff8a2a,.85));b.position.set(h.x,.6,h.z);fadeFx(b,.4,.3,r*1.05,.9);const b2=new THREE.Mesh(HZ_BALL,HZM(0xffe08a,.9));b2.position.set(h.x,.6,h.z);fadeFx(b2,.28,.2,r*.6,1)}
  if(HZ==='B'){for(let i=0;i<5;i++){const a=i/5*6.28+rnd(-.3,.3),d=rnd(.2,.7)*r,c=new THREE.Mesh(HZ_CONE,HZM(i%2?0xffd04a:0xff5a1a,.9));c.position.set(h.x+Math.sin(a)*d,.9,h.z+Math.cos(a)*d);c.scale.set(1.2,2.4,1.2);fadeFx(c,.5,1,1,.9)}
    const sc=new THREE.Mesh(HZ_DISK,new THREE.MeshBasicMaterial({color:0x2a1408,transparent:true,opacity:.45,depthWrite:false}));sc.rotation.x=-Math.PI/2;sc.position.set(h.x,.06,h.z);sc.scale.setScalar(r*.8);fadeFx(sc,1.6,r*.8,r*.8,.45)}
  if(HZ==='C'){for(const m of h.cr||[]){const a=m.userData.a;for(let j=1;j<=3;j++){const d=r*j/3.2,c=new THREE.Mesh(HZ_CONE,HZM(j%2?0xff6a1f:0xffc04a,.9));c.position.set(h.x+Math.sin(a)*d,.6,h.z+Math.cos(a)*d);c.scale.set(1,1.6+rnd(0,1),1);fadeFx(c,.45+j*.06,1,1,.95)}}}
  if(HZ==='D'){const w=new THREE.Mesh(BOMB_RG,HZM(0xffb347,.95));w.rotation.x=-Math.PI/2;w.position.set(h.x,.2,h.z);fadeFx(w,.45,r*.4,r*1.6,.95)}
  for(let i=0;i<14;i++)ember(h.x+rnd(-1,1)*r*.7,rnd(.2,2),h.z+rnd(-1,1)*r*.7);shake=Math.max(shake,.28);$('flash').animate([{opacity:.2},{opacity:0}],{duration:250})}
function puddleMake(h){const HZ=HZW;if(HZ==='A')return;const g=h.m,r=h.r;
  if(HZ==='B'){const w=new THREE.Mesh(BOMB_RG,HZM(0xe6f8ff,.95));w.rotation.x=-Math.PI/2;w.position.set(h.x,.15,h.z);fadeFx(w,.5,.3,r*1.25,.95);for(let i=0;i<12;i++)trail(h.x+rnd(-r,r)*.6,rnd(.3,1.6),h.z+rnd(-r,r)*.6,'water',.8,1.5);h.ice.forEach(m=>m.scale.multiplyScalar(1.5))}
  if(HZ==='C'){h.disc.material=new THREE.MeshBasicMaterial({color:0xcff3ff,transparent:true,opacity:.5,depthWrite:false});h.spk=[];for(let i=0;i<14;i++){const a=i/14*6.28,m=new THREE.Mesh(iceG,ARROW_M.water);m.position.set(Math.sin(a)*r*.95,-1,Math.cos(a)*r*.95);m.rotation.set(Math.cos(a)*.5,0,-Math.sin(a)*.5);m.scale.set(1.2,1.9,1.2);g.add(m);addHull(m,.07,OL_BLACK);h.spk.push(m)}}
  if(HZ==='D'){const d=new THREE.Mesh(HZ_BALL,HZM(0x8fdcff,.6));d.position.set(h.x,.2,h.z);d.scale.set(r,r*.5,r);fadeFx(d,.35,.2,r*.9,.7);h.rip=0}}
function puddleTick(h,dt,out){const HZ=HZW;if(HZ==='A')return;
  if(HZ==='B'&&Math.random()<dt*10)trail(h.x+rnd(-1,1)*h.r*.7,rnd(1.2,2.4),h.z+rnd(-1,1)*h.r*.7,'water',.9,.9);
  if(HZ==='C'){h.disc.material.opacity=.5*(1-out);h.spk.forEach((m,i)=>{m.position.y=-1*(1-easeOut(clamp((h.t-.05-i*.015)/.18)))-1*out})}
  if(HZ==='D'){h.rip-=dt;if(h.rip<=0&&out<.5){h.rip=.45;const w=new THREE.Mesh(BOMB_RG,HZM(0xbfe9ff,.8));w.rotation.x=-Math.PI/2;w.position.set(h.x,.12,h.z);fadeFx(w,.9,.2,h.r,.8)}if(Math.random()<dt*8){const a=rnd(0,6.28),d=Math.random()*h.r*.8;ember(h.x+Math.sin(a)*d,.15,h.z+Math.cos(a)*d)}}}
const BOMB_T=1.5,BOMB_RG=new THREE.RingGeometry(.84,1,48);
// danger disc (Charlie 2026-12-02): every red ground warning = a solid ring + a translucent red fill that fills in toward impact, like the fire bomb
function dangerDisc(x,z,R,life,grow=true){const g=new THREE.Group(),mk=o=>new THREE.MeshBasicMaterial({color:0xff3b1f,transparent:true,opacity:o*WQ(),depthWrite:false,depthTest:false});
  const rg=new THREE.Mesh(BOMB_RG,mk(.8)),dk=new THREE.Mesh(DISK_G,mk(.3));rg.rotation.x=dk.rotation.x=-Math.PI/2;rg.scale.setScalar(R);dk.scale.setScalar(grow?.01:R);rg.renderOrder=dk.renderOrder=4;g.add(rg,dk);g.position.set(x,.05,z);scene.add(g);
  fx.push({m:g,t:0,life,kind:'ddisc',R,dk,rg,grow});return g} // fire bombs warn for 1.15s (was .6)
// ---- minimap ----
const MMS=document.createElement('canvas');MMS.width=MMS.height=256;const mmSx=MMS.getContext('2d'),mmCv=document.createElement('canvas'),mmC=mmCv.getContext('2d'), /* minimap removed from the HUD (Charlie) */MMR=new THREE.WebGLRenderTarget(256,256),mmBuf=new Uint8Array(256*256*4);
const MMH=ARENA*1.12,mmCam=new THREE.OrthographicCamera(-MMH,MMH,MMH,-MMH,1,120);let mmReady=false,mmT=0;
const MMV=new URLSearchParams(location.search).get('mm')||'G',M3=new URLSearchParams(location.search).get('m3')||'0', /* 0 = Charlie's pick: flat grass, round plant-top edge, no 3D */mmLook=new THREE.PerspectiveCamera(30,1,1,200);
function mmSnap(){ // background = a close-up of our own grass, at the game camera's angle (cozy, same scale as in game)
  mmCam.position.set(0,60,0);mmCam.up.set(-Math.sin(YAW),0,-Math.cos(YAW));mmCam.lookAt(0,0,0);mmCam.updateMatrixWorld(); // only used to place the dots
  const D=8;mmLook.position.set(Math.sin(YAW)*Math.cos(PITCH)*D,Math.sin(PITCH)*D,Math.cos(YAW)*Math.cos(PITCH)*D);mmLook.lookAt(0,0,0);mmLook.updateMatrixWorld();
  const hid=[hero.g,TM.g,TM.chev,...enemies.map(e=>e.g),...rocks.map(r=>r.g),...fx.map(f=>f.m)].filter(o=>o&&o.visible);hid.forEach(o=>o.visible=false);const fog=scene.fog;scene.fog=null;const up0=GU.uP.value.clone();GU.uP.value.set(999,999); // no grass bending where the hero stands
  const prev=renderer.getRenderTarget();renderer.setRenderTarget(MMR);renderer.clear();renderer.render(scene,mmLook);GU.uP.value.copy(up0);renderer.readRenderTargetPixels(MMR,0,0,256,256,mmBuf);renderer.setRenderTarget(prev);
  hid.forEach(o=>o.visible=true);scene.fog=fog;const im=mmSx.createImageData(256,256);for(let y=0;y<256;y++)im.data.set(mmBuf.subarray((255-y)*1024,(256-y)*1024),y*1024);mmSx.putImageData(im,0,0);if(new URLSearchParams(location.search).has('mm3d'))setTimeout(mm3dSnap,0);{let r=0,g=0,b=0,n=0;for(let i=0;i<mmBuf.length;i+=16){r+=mmBuf[i];g+=mmBuf[i+1];b+=mmBuf[i+2];n++}mmAvg=[r/n,g/n,b/n]}mmReady=true}
const mmV=new THREE.Vector3(),MM3=document.createElement('canvas');MM3.width=MM3.height=256;const mm3x=MM3.getContext('2d');let mm3Ready=false;
const MMB_R=8,MMB_H=MMB_R+2.1; // grass top half-size, camera half-size (room for the bush ring)
function mm3dSnap(){ // the minimap is an actual little 3D object: our grass on top, real hedge bushes (same mesh + material) around the edge, lit like the arena
  const sc=new THREE.Scene(),g=new THREE.Group();sc.add(g);const hm=hemi.clone();hm.intensity*=.95;sc.add(hm);const sn=sun.clone();sn.intensity*=.85;sn.castShadow=false;sn.position.set(6,12,4);sn.target.position.set(0,0,0);sc.add(sn);sc.add(sn.target);
  const tx=new THREE.CanvasTexture(MMS);const top=new THREE.Mesh(new THREE.PlaneGeometry(MMB_R*2+1.2,MMB_R*2+1.2),new THREE.MeshBasicMaterial({map:tx}));top.rotation.x=-Math.PI/2;g.add(top);
  MM_HEDGE&&MM_HEDGE(g,MMB_R+.55,-.35,.95);
  const cam=new THREE.OrthographicCamera(-MMB_H,MMB_H,MMB_H,-MMB_H,1,100);cam.position.set(0,40,0);cam.up.set(0,0,-1);cam.lookAt(0,0,0);
  const up0=GU.uP.value.clone();GU.uP.value.set(999,999);const cc=new THREE.Color(),ca=renderer.getClearAlpha();renderer.getClearColor(cc);renderer.setClearColor(0,0);
  const prev=renderer.getRenderTarget();renderer.setRenderTarget(MMR);renderer.clear();renderer.render(sc,cam);renderer.readRenderTargetPixels(MMR,0,0,256,256,mmBuf);renderer.setRenderTarget(prev);renderer.setClearColor(cc,ca);GU.uP.value.copy(up0);
  const im=mm3x.createImageData(256,256);for(let y=0;y<256;y++)im.data.set(mmBuf.subarray((255-y)*1024,(256-y)*1024),y*1024);mm3x.putImageData(im,0,0);mm3Ready=true;
  g.traverse(m=>{if(m.isMesh){m.geometry!==top.geometry||m.geometry.dispose();if(m.material!==undefined&&m===top)m.material.dispose()}});tx.dispose()}
// grass block minimap (Charlie: one square of our grass, round-topped blades make the edge, subtle shadow, no frame)
const mmBl=[];{let sd=7;const R=()=>(sd=(sd*16807)%2147483647)/2147483647;for(let i=0;i<220;i++)mmBl.push([R(),R(),R()])}
let mmAvg=[150,156,66];
function mmBlade(c,x,y,b,h,k){const[r,gg,bb]=mmAvg,L=1.1+k*.14,D=.95,g=c.createLinearGradient(0,y-h,0,y);g.addColorStop(0,`rgb(${r*L|0},${gg*L|0},${bb*L|0})`);g.addColorStop(1,`rgb(${r*D|0},${gg*D|0},${bb*D|0})`);c.fillStyle=g;
  c.beginPath();c.moveTo(x-b/2,y);c.lineTo(x-b/2,y-h+b/2);c.arc(x,y-h+b/2,b/2,Math.PI,0);c.lineTo(x+b/2,y);c.closePath();c.fill()}
function mmBlock(c,W,p,iw,front){const th=W*.05,y1=p+iw;
  if(!front){ // soft shadow
    // blades poking out of the top and sides (behind the surface)
    let i=0;for(let x=p-W*.02;x<p+iw+W*.02;x+=W*.04){const[a,b,k]=mmBl[i++%mmBl.length];mmBlade(c,x+a*W*.02,p+W*.05,W*(.06+.025*b),W*(.11+.06*a),k)}
    for(let y=p+W*.06;y<y1+W*.02;y+=W*.05){const[a,b,k]=mmBl[i++%mmBl.length];mmBlade(c,p-W*.012+a*W*.01,y+W*.04,W*(.06+.02*b),W*(.09+.05*a),k);const[a2,b2,k2]=mmBl[i++%mmBl.length];mmBlade(c,p+iw+W*.012-a2*W*.01,y+W*.04,W*(.06+.02*b2),W*(.09+.05*a2),k2)}
    return}
  // front row of blades along the bottom edge (in front of the surface), so the edge is all grass
  let i=60;for(let x=p-W*.01;x<p+iw+W*.02;x+=W*.042){const[a,b,k]=mmBl[i++%mmBl.length];mmBlade(c,x+a*W*.015,y1+W*.03,W*(.06+.025*b),W*(.08+.05*a),k)}}
function mmLobes(c,W,p,iw){c.beginPath();c.rect(p,p,iw,iw);let i=0;const lob=(x,y,ox,oy)=>{const[a]=mmBl[i++%mmBl.length],r=W*(.055+.025*a);x+=ox*r*.25;y+=oy*r*.25;c.moveTo(x+r,y);c.arc(x,y,r,0,7)};
  const n=Math.round(iw/(W*.085)),st=iw/n;for(let k=0;k<=n;k++){const t=k*st;lob(p+t,p,0,-1);lob(p+t,p+iw,0,1);lob(p,p+t,-1,0);lob(p+iw,p+t,1,0)}}
function mmDots(c,W,pad,iw){
  const m0=iw*.07,pt=(x,z)=>[pad+m0+(clamp((x+ARENA)/(2*ARENA))*(iw-2*m0)),pad+m0+(clamp((z+ARENA)/(2*ARENA))*(iw-2*m0))]; // map square = the arena square (hedges are the edges), so corners match
  const R=iw/150,sh=(u,v,r)=>{c.fillStyle='rgba(40,30,10,.28)';c.beginPath();c.ellipse(u,v+r*.65,r*.95,r*.45,0,0,7);c.fill()};
  const dot=(x,z,r,fill,ring,rw)=>{const[u,v]=pt(x,z);sh(u,v,r);c.beginPath();c.arc(u,v,r,0,7);if(M3==='3'||M3==='4'){r*=1.15;const g=c.createRadialGradient(u-r*.35,v-r*.4,r*.1,u,v,r*1.05);g.addColorStop(0,'#fff');g.addColorStop(.25,fill);g.addColorStop(1,'rgba(20,14,6,.55)');c.beginPath();c.arc(u,v-r*.3,r,0,7);c.fillStyle=fill;c.fill();c.fillStyle=g;c.globalAlpha=.55;c.fill();c.globalAlpha=1}else{c.fillStyle=fill;c.fill()}if(ring&&ring!=='#FFF8EC'){c.lineWidth=rw;c.strokeStyle=ring;c.stroke()}}; // no white outlines
  for(const r of rocks){if(r.state==='dead')continue;const[u,v]=pt(r.x,r.z),q=6.5*R;sh(u,v,q);c.beginPath();c.moveTo(u,v-q);c.lineTo(u+q*.85,v);c.lineTo(u,v+q);c.lineTo(u-q*.85,v);c.closePath();c.fillStyle=r.col?r.col[0]:'#b8a8ee';c.fill();c.beginPath();c.moveTo(u,v-q);c.lineTo(u+q*.85,v);c.lineTo(u,v);c.closePath();c.fillStyle='rgba(255,255,255,.4)';c.fill()}
  for(const e of enemies){if(e.state==='dead'||e.T.boss)continue;dot(e.x,e.z,(e.elite?5.5:4.3)*R,EL[e.el].c,'#FFF8EC',1.7*R)}
  if(G.boss)dot(G.boss.x,G.boss.z,9*R,'#ff1f48','#F5C76B',2.8*R);
  {const[u,v]=pt(P.x,P.z),[u2,v2]=pt(P.x+Math.sin(P.face),P.z+Math.cos(P.face));c.save();c.translate(u,v);c.rotate(Math.atan2(u2-u,-(v2-v)));c.beginPath();c.moveTo(0,-10*R);c.lineTo(7*R,6.5*R);c.lineTo(0,3.2*R);c.lineTo(-7*R,6.5*R);c.closePath();c.fillStyle='#ff6fae';c.fill();c.restore()}
}
function mmRR(c,x,y,w,h,r){c.beginPath();c.roundRect(x,y,w,h,r)}
function mmDraw(dt){if(G.title||!mmReady)return;mmT-=dt;if(mmT>0)return;mmT=1/20;const W=mmCv.width,c=mmC;c.clearRect(0,0,W,W);
  if(mm3Ready){c.drawImage(MM3,0,0,W,W);const f=(MMB_H-MMB_R+.3)/(2*MMB_H),p0=W*f,iw0=W*(1-2*f);mmDots(c,W,p0,iw0);return}
  const pad=MMV==='A'?W*.06:MMV==='B'?W*.085:MMV==='D'?W*.1:MMV==='G'?W*.12:0,iw=W-2*pad-(MMV==='G'?W*.03:0),ir=MMV==='G'?W*.02:W*.09; // G: a square of our grass whose edge is round plant tops
  if(MMV==='A'){mmRR(c,0,0,W,W,W*.13);c.fillStyle='rgba(246,240,225,.97)';c.fill()}
  if(MMV==='B'){mmRR(c,0,0,W,W,W*.11);const wg=c.createLinearGradient(0,0,W,W);wg.addColorStop(0,'#b07a44');wg.addColorStop(.5,'#8a5a2e');wg.addColorStop(1,'#6a4220');c.fillStyle=wg;c.fill();c.strokeStyle='rgba(255,220,170,.16)';c.lineWidth=1;for(let i=5;i<W;i+=7){c.beginPath();c.moveTo(0,i);c.bezierCurveTo(W*.3,i+3,W*.6,i-3,W,i+1);c.stroke()}}
  if(MMV==='G'&&(M3==='1'||M3==='4')){const dp=W*.05;c.save();c.translate(0,dp);mmLobes(c,W,pad,iw);c.clip();c.translate(0,-dp);c.fillStyle='rgb('+mmAvg.map(v=>v*.92|0)+')';c.fillRect(0,0,W,W); // turf side made of round-topped blades, same colour as the grass
    let i=0;for(let y=pad+iw-W*.03;y<W+W*.05;y+=W*.028){for(let x=-W*.02+((i%2)*W*.02);x<W+W*.03;x+=W*.042){const[a,b2,k]=mmBl[i++%mmBl.length];mmBlade(c,x+a*W*.01,y,W*(.05+.02*b2),W*(.06+.04*a),k)}}c.restore()}
  c.save();if(MMV==='G'){mmLobes(c,W,pad,iw);c.clip();c.drawImage(MMS,0,0,W,W);if(M3==='2'){const lg=c.createLinearGradient(0,0,W,W);lg.addColorStop(0,'rgba(255,250,220,.16)');lg.addColorStop(.5,'rgba(0,0,0,0)');lg.addColorStop(1,'rgba(30,22,8,.22)');c.fillStyle=lg;c.fillRect(0,0,W,W);c.save();c.translate(-W*.012,-W*.012);mmLobes(c,W,pad,iw);c.lineWidth=W*.03;c.strokeStyle='rgba(255,250,220,.3)';c.stroke();c.restore();c.save();c.translate(W*.014,W*.014);mmLobes(c,W,pad,iw);c.lineWidth=W*.035;c.strokeStyle='rgba(30,22,8,.28)';c.stroke();c.restore()}}else{mmRR(c,pad,pad,iw,iw,MMV==='C'?W*.14:ir);c.clip();c.drawImage(MMS,pad,pad,iw,iw)}
  if(MMV!=='G'){const vg=c.createRadialGradient(W/2,W/2,iw*.3,W/2,W/2,iw*.72);vg.addColorStop(0,'rgba(0,0,0,0)');vg.addColorStop(1,'rgba(40,30,10,.25)');c.fillStyle=vg;c.fillRect(0,0,W,W)}
  mmDots(c,W,pad,iw);
  c.restore();
  if(MMV==='A'){mmRR(c,pad,pad,iw,iw,ir);c.lineWidth=1.5;c.strokeStyle='rgba(74,56,40,.25)';c.stroke()}
  if(MMV==='B'){mmRR(c,pad,pad,iw,iw,ir);c.lineWidth=2.5;c.strokeStyle='#F5C76B';c.stroke()}
  if(MMV==='C'){c.save();c.globalCompositeOperation='destination-in';const m=c.createRadialGradient(W/2,W/2,W*.38,W/2,W/2,W*.72);m.addColorStop(0,'rgba(0,0,0,1)');m.addColorStop(1,'rgba(0,0,0,0)');c.fillStyle=m;c.fillRect(0,0,W,W);c.restore()}
  if(MMV==='D'){const bush=(x,y,r)=>{const g=c.createRadialGradient(x-r*.3,y-r*.4,r*.1,x,y,r);g.addColorStop(0,'#e2e57a');g.addColorStop(.6,'#a9b544');g.addColorStop(1,'#6f8030');c.fillStyle=g;c.beginPath();c.arc(x,y,r,0,7);c.fill()};const r=W*.06,st=r*1.2;for(let i=r*.8;i<W;i+=st){bush(i,r*.9,r);bush(i,W-r*.9,r);bush(r*.9,i,r);bush(W-r*.9,i,r)}}}
function drawNums(dt){for(const n of [...nums]){n.t+=dt;if(!n.stick){n.vy+=760*dt;n.ox+=n.vx*dt;n.oy+=n.vy*dt}v3.set(n.x,n.y,n.z).project(camera);
  const u=n.t,qa=u<.08?u/.08:0,qb=u>=.08&&u<.16?(u-.08)/.08:0,qc=u>=.16&&u<.26?(u-.16)/.1:0, // sticker squash: wide, tall, settle
    pop=u<.08?`${.2+1.15*qa},${.2+.55*qa}`:u<.16?`${1.35-.5*qb},${.75+.45*qb}`:u<.26?`${.85+.15*qc},${1.2-.2*qc}`:'1,1',sh=n.big&&n.t<.2?rnd(-3,3):0;
  n.el.style.transform=`translate(${(v3.x*.5+.5)*VW()+n.ox+sh}px,${(-v3.y*.5+.5)*VH()+n.oy}px) translate(-50%,-50%) scale(${pop})`;n.el.style.opacity=1-seg(n.t,n.life*.65,n.life);
  if(n.t>n.life){n.el.remove();n.dead=1}}nums=nums.filter(n=>!n.dead)}
function streak(txt){const el=$('streak');el.textContent=txt;el.getAnimations().forEach(a=>a.cancel());el.animate([{opacity:0,transform:'scale(.5)'},{opacity:1,transform:'scale(1.15)',offset:.15},{opacity:1,transform:'scale(1)',offset:.3},{opacity:1,offset:.7},{opacity:0,transform:'translateY(-16px)'}],{duration:1500,easing:'ease-out'});sfx('wave')}
function showCombo(){const c=$('combo');if(P.combo<3||G.mode==='royale'){c.style.opacity=0;return}c.innerHTML=`<small>combo</small><b><em>×</em>${P.combo}</b><i class="ct"><i></i></i>`;c.classList.toggle('hot',P.combo>=15);c.style.opacity=1;
  c.getAnimations().forEach(a=>a.cancel());c.animate([{transform:'scale(1.35)'},{transform:'scale(1)'}],{duration:180,easing:'cubic-bezier(.2,.8,.2,1.4)'})}

// player HP bar: fill drops at once, a white chunk shows what was lost and drains after a beat, the bar shakes
let hpGhost=100,hpGhostWait=0;
function renderHp(){
  const guard=typeof TEAM==='undefined'?0:teamShield(),full=G.mode==='royale'?Math.max(P.max,P.hp+guard):P.max; // the full bar is max hp; in royale a big shield makes room for itself, so your health never hides under it
  const fill=P.hp/full*100,sw=Math.min(100,guard/full*100);
  $('hpFill').style.width=fill+'%';
  /* sol's shield is extra health on top: it fills the missing part first, and whatever does not fit folds back over the red from the right end */
  $('hpShield').style.left=Math.min(fill,100-sw)+'%';$('hpShield').style.width=sw+'%';$('hpShield').style.display=sw>0?'':'none';
  $('hpBar').style.setProperty('--hpn',Math.max(3,Math.round(P.max/20)));
  $('hpGhost').style.width=Math.max(fill,hpGhost/full*100)+'%';
  $('hpT').textContent=Math.ceil(P.hp)+(guard>=1?' +'+Math.ceil(guard):'');$('hpMax').textContent='/ '+P.max;
  $('hpFill').classList.toggle('low',P.hp<P.max*.3);
}
function hurtPlayer(dmg,fx_,fz,el,noStatus){
  const br=G.mode==='royale';if(P.inv>0||!P.alive||br&&(BR.over||BR.fin||BR.hold>0))return;if(P.shield>0){P.shield--;P.inv=.5;SHU.uF.value=1;ringFx(P.x,P.z,0xffffff,.5,2,.3,.9);popNum(P.x,2.6,P.z,'blocked','dot','#e6edf7');sfx('freeze');return}
  dmg=Math.round(teamAbsorb(Math.max(1,Math.round(kitTake(br?brHuntTake(BR.me,dmg):dmg)))));
  if(dmg<=0){P.inv=br?.08:.32;sfx('freeze');return}
  P.hp=Math.max(0,P.hp-dmg);kaelCry();P.inv=br?.12:.9;P.hurtT=br?.08:.42;const busy=br&&P.atkT>=0;if(!br)P.atkT=-1;hpGhostWait=.4; /* royale: rivals trade blows, so a hit does not stop your swing or make you untouchable */
  const dx=P.x-fx_,dz=P.z-fz,L=Math.hypot(dx,dz)||1,kb=(el==='nature'?12:9)*(br?.35:1);P.kx=dx/L*kb;P.kz=dz/L*kb;shake=br?.2:.35;hs(br?.03:.06);if(!busy)hero.play('hurt');
  if(!noStatus){if(el==='fire'){P.burn=2;P.burnTick=.5;P.burnDmg=Math.max(3,Math.round(dmg*.12))}if(el==='water')P.chill=1}
  popNum(P.x,2.6,P.z,'-'+dmg,'me');sfx('hurt');renderHp();
  $('hpBar').animate([{transform:'translateX(0)'},{transform:'translateX(-6px)'},{transform:'translateX(6px)'},{transform:'translateX(-4px)'},{transform:'translateX(3px)'},{transform:'translateX(0)'}],{duration:320});
  $('hpFill').animate([{filter:'brightness(3)'},{filter:'brightness(1)'}],{duration:260});
  $('vig').animate([{opacity:.9},{opacity:0}],{duration:520,easing:'ease-out'});
  if(br){if(P.hp<=0)royaleDown();return}
  if(P.hp<=0&&TEAM.enabled){TEAM.members[TEAM.active].hp=0;const next=Object.keys(TEAM.members).find(k=>k!==TEAM.active&&TEAM.members[k].hp>0);if(next){teamSwitch(next,true);P.inv=1.2;toast('teammate <b>steps in</b>');return}}
  if(P.hp<=0){P.alive=false;P.deadT=0;sfx('die');setTimeout(()=>{if(G.mode==='story'){storyLose();return}let best={wave:0,kills:0};try{best=JSON.parse(localStorage.getItem('gemArenaBest')||'{"wave":0,"kills":0}')}catch(er){}
    const nb=G.wave>best.wave||(G.wave===best.wave&&G.kills>best.kills);if(nb){best={wave:G.wave,kills:G.kills};try{localStorage.setItem('gemArenaBest',JSON.stringify(best))}catch(er){}}const gain=runEnded({wave:G.wave,kills:G.kills});
    const st=[['wave',G.wave],['kills',G.kills],['level',P.lv],['best combo',G.best],['time',fmt(G.time)],['damage',fmtBig(G.dmg)]],ups=Object.entries(U).filter(([k,v])=>v);
    const big=[st[0],st[1],st[4]],sk=ups.filter(([k])=>UPS[k][3]),stt=ups.filter(([k])=>!UPS[k][3]),gm=([k,v],c)=>`<div class="og ${c}" title="${UPS[k][0]}">${GEM_SVG}<svg viewBox="0 0 24 24">${ACI[k]||SKI[k]||STAT_I[k]||STAT_I._}</svg>${v>1?`<i>×${v}</i>`:''}</div>`;
    $('overT').innerHTML=`<p class="ob">${nb?'new best!':`best: wave ${best.wave} · ${best.kills} kills`}</p><div class="os">${big.map(([l,v])=>`<div><b>${v}</b><small>${l}</small></div>`).join('')}</div><div class="osub"><span>level <b>${P.lv}</b></span><span>best combo <b>×${G.best}</b></span><span><b>${st[5][1]}</b> damage</span>${gain?`<span class="osh">${shardsHTML(gain)} shards</span>`:''}</div>${ups.length?`<div class="ou">${sk.map(u=>gm(u,'sk')).join('')}${stt.map(u=>gm(u,'up')).join('')}</div>`:''}`;$('over').style.display='grid'},1100)}
}
function healPlayer(n,quiet){if(typeof vyHealMult==='function')n*=vyHealMult(P);n=Math.round(n);if(!P.alive||n<=0||P.hp>=P.max)return;P.hp=Math.min(P.max,P.hp+n);hpGhost=Math.min(hpGhost,P.hp);renderHp();
  if(!quiet){popNum(P.x,2.6,P.z,'+'+n,'heal');sfx('heal');$('hpFill').animate([{filter:'brightness(2) saturate(.3)'},{filter:'none'}],{duration:400})}}
function setStatusChips(){const s=[];if(P.snow>0)s.push('<span style="background:#eaf5ff;color:#121829">snowed in</span>');if(P.burn>0)s.push(`<span style="background:${EL.fire.c};color:#121829">burn</span>`);if(P.chill>0)s.push(`<span style="background:${EL.water.c};color:#121829">slow</span>`);if(P.venom>0)s.push((P.venomN||0)>=3?`<span style="background:#ff70b8;color:#121829">withered</span>`:`<span style="background:#7ef79c;color:#121829">venom ×${P.venomN||1}</span>`);if(P.shock>0)s.push(`<span style="background:#8cf6ff;color:#121829">shocked</span>`);if(P.cond>0)s.push(`<span style="background:#ffdf6b;color:#121829">conductive</span>`);if(P.buff)s.push(`<span style="background:${BUFFS[P.buff.type][1]};color:#121829">${P.buff.type} ${Math.ceil(P.buff.t)}s</span>`);if(P.shield>0)s.push(`<span style="background:#e6edf7;color:#121829">shield ×${P.shield}</span>`);const h=s.join('');if($('pst').innerHTML!==h)$('pst').innerHTML=h}

// heal drops
const dropG=gemGeo([[0,0],[.18,.1],[.22,.22],[.14,.34],[0,.38]],6),dropM=gemMat('#ff8fc0','#a3245c',2.2); /* heal drops: brighter glints so they bloom */
// white outline for pickups: a slightly bigger white shell drawn from the back faces (same look as the edge markers)
const OUT_M=new THREE.MeshBasicMaterial({color:0xffffff,side:THREE.BackSide}),outGeo=(g,k)=>{const o=g.clone();o.computeBoundingBox();const c=o.boundingBox.getCenter(new THREE.Vector3());return o.translate(-c.x,-c.y,-c.z).scale(k,k,k).translate(c.x,c.y,c.z)};
const dropOG=outGeo(dropG,1.32);
function spawnDrop(x,z){const m=new THREE.Mesh(dropG,dropM);addHull(m,.08,OL_BLACK); /* heal gem: black silhouette like the rest (was a white shell) */m.position.set(x,.4,z);m.castShadow=true;scene.add(m);drops.push({m,x,z,t:0})}

// enemy projectiles (spitters, titan bullet ring): roll through them or step aside
let eproj=[],falls=[];const projG=gemGeo([[0,0],[.16,.1],[.2,.25],[.12,.4],[0,.48]],5);
function spit(e,ang,speed=7.5){if(MP.on&&e.id&&!e.net)netSend({z:[e.id,ang,speed]});speed*=.66; /* gems you can actually see coming */const c=ECOL[e.el].spitter,snow=e.type==='snowman',m=snow?new THREE.Mesh(new THREE.IcosahedronGeometry(.24,1),gemMat('#ffffff','#a9c4e8',.4)):new THREE.Mesh(projG,gemMat(c[0],c[1],1.2));m.scale.setScalar(e.T.boss?1.8:1.35);const y=e.T.boss?1.6:1.1;
  m.position.set(e.x,y,e.z);addHull(m,.14,OL_RED);scene.add(m);eproj.push({m,x:e.x+Math.sin(ang)*e.T.r,z:e.z+Math.cos(ang)*e.T.r,vx:Math.sin(ang)*speed,vz:Math.cos(ang)*speed,t:0,dmg:Math.round((e.T.boss?14:e.T.dmg)*e.dm),el:e.el,y,snow});sfx('spit')}

/* ---- heavy attacks: sizes, the titan's cries, and impacts you can feel ---- */
const slamR=T=>T.boss?6.4:4.3,RAIN_R=2.5;
function bossCry(){sfx('sigRed')} // one sound for every titan attack (Charlie): the picture says which one it is
/* the titan calls golems to its side: warning circles where they will rise, always on the same two or three spots around him */
const GOLEMS={'1':[['golem',false]],'2':[['golem',false],['golem',false]],'3':[['golem',false],['golem',false],['golem',false]],elite:[['golem',true]],mix:[['golem',false],['spitter',false],['golem',false]]};
function golemCall(e,k,f=1){const list=GOLEMS[k]||GOLEMS['2'],a0=Math.atan2(P.x-e.x,P.z-e.z);e.call=list.map(([type,elite],i)=>{const a=a0+(list.length===1?Math.PI/2:(i/(list.length-1)-.5)*3.4),x=e.x+Math.sin(a)*5.2,z=e.z+Math.cos(a)*5.2,o={x,z};if(NAV)navClamp(o,1.4);dangerDisc(o.x,o.z,1.6,SLOWER*e.T.wind*1.4/f);return{type,elite,x:o.x,z:o.z}})}
function golemRise(e){for(const c of e.call||[]){spawnEnemy(c.type,c.x,c.z,e.el,{elite:c.elite});enemies[enemies.length-1].wv=G.wave;rockBurst(c.x,c.z,10,.2,1.4,['#d9c7a0','#6f5b4b'],2.2);pillar(c.x,c.z,.9,4,0xffb070)}e.call=null;shake=Math.max(shake,.5);sfx('slam')}
function rockBurst(x,z,n,r0,r1,cols,sc){const mat=gemMat(cols[0],cols[1],.8);for(let i=0;i<n;i++){const a=i/n*6.283+rnd(-.2,.2),d=rnd(r0,r1),m=new THREE.Mesh(shardG,mat);m.position.set(x+Math.sin(a)*d,.2,z+Math.cos(a)*d);m.scale.setScalar(rnd(sc*.6,sc));scene.add(m);shards.push({m,vx:Math.sin(a)*rnd(1,3),vz:Math.cos(a)*rnd(1,3),vy:rnd(5,10),rx:rnd(-9,9),rz:rnd(-9,9),t:0,life:rnd(.8,1.2)})}}
function pillar(x,z,r,h,col){const m=new THREE.Mesh(new THREE.CylinderGeometry(r*.55,r,h,7,1,true),new THREE.MeshBasicMaterial({color:col,transparent:true,opacity:.85,blending:THREE.AdditiveBlending,depthWrite:false,side:THREE.DoubleSide}));m.position.set(x,h/2,z);scene.add(m);
  const t0=performance.now();(function f(){const k=(performance.now()-t0)/520;if(k>=1){scene.remove(m);m.geometry.dispose();m.material.dispose();return}m.scale.set(1+k*.5,k<.25?k*4:1,1+k*.5);m.position.y=h/2*m.scale.y;m.material.opacity=.85*(1-k*k);requestAnimationFrame(f)})()}
function slamBlast(x,z,R,big){ringFx(x,z,0xffffff,.5,R*1.08,.28,.95);ringFx(x,z,WARN,.3,R,.45,.9);ringFx(x,z,0xffc27a,.2,R*.7,.6,.8);
  rockBurst(x,z,big?26:18,R*.25,R*.95,['#d9c7a0','#6f5b4b'],big?3:2.3);for(let i=0;i<9;i++){const a=i/9*6.283;pillar(x+Math.sin(a)*R*.82,z+Math.cos(a)*R*.82,.32,big?2.6:1.7,0xffb070)}
  for(let i=0;i<24;i++)ember(x+rnd(-1,1)*R*.8,rnd(.1,1),z+rnd(-1,1)*R*.8);shake=Math.max(shake,big?.8:.55);hs(.07);$('flash').animate([{opacity:big?.3:.18,background:'#ffd9a0'},{opacity:0,background:'#ffd9a0'}],{duration:260});sfx('slam');sfx('nova')}
function eruption(x,z){pillar(x,z,.75,3.4,0xff5a2a);pillar(x,z,.35,4.4,0xffd27a);rockBurst(x,z,4,.1,.6,['#ffb15a','#a3250f'],1.9);for(let i=0;i<5;i++)ember(x+rnd(-.6,.6),rnd(.3,1.6),z+rnd(-.6,.6))}

/* Kael's voice when a hit lands: two pain voices taking turns, a scream when it puts him down */
let kHurtN=0,kHurtAt=0;
function kaelCry(){if(!KAEL)return;if(P.hp<=0){sfx('kFall');return}const now=performance.now();if(now-kHurtAt<700)return;kHurtAt=now;sfx(kHurtN++%2?'kHurtB':'kHurtA')}

/* low health: a red frame closes in and throbs twice with every heartbeat, harder and faster the closer to death */
let lowEl=null,lowB=9;
function lowHealth(dt,raw){const on=P.alive&&!G.title&&P.hp<P.max*.35&&!(typeof SS!=='undefined'&&G.mode==='story'&&SS.end);
  if(!on){if(lowEl)lowEl.style.opacity=0;lowB=9;return}
  if(!lowEl){lowEl=document.createElement('div');lowEl.style.cssText='position:fixed;inset:0;pointer-events:none;z-index:29;opacity:0;background:radial-gradient(ellipse 78% 72% at 50% 50%,rgba(200,0,20,0) 38%,rgba(200,0,20,.55) 72%,rgba(120,0,10,.96) 100%);box-shadow:inset 0 0 14vmin 3vmin #d3001c';$('stage').appendChild(lowEl)}
  const k=clamp(1-P.hp/(P.max*.35)),period=1-.46*k; // 0 = just low, 1 = nearly gone
  lowB+=raw;if(lowB>=period){lowB=0;sfx('heart');if(k>.55)setTimeout(()=>sfx('heart'),70);shake=Math.max(shake,.05+.07*k)}
  const thump=t=>Math.exp(-Math.pow((lowB-t)/.055,2)),beat=Math.max(thump(.04),.75*thump(.24));
  lowEl.style.opacity=String(Math.min(1,.34+.3*k+beat*(.5+.2*k)));lowEl.style.transform=`scale(${1+.06*(1-beat)})`}

/* ---- the titan's loop (Charlie's, from the loop page): the same order every fight. Below half and below 20% he opens with a golem call,
   restarts the loop and plays it faster. */
const BOSS_LOOP=['dash','slam','burst','spiral','rain','dash3','golems','slam2'],BOSS_FAST=[1,1.22,1.45],BOSS_GOLEMS=2;
const bossPhase=e=>e.hp<e.max*.2?2:e.hp<e.max*.5?1:0,bossFast=e=>BOSS_FAST[e.phase||0];
function bossNext(e){
  const standing=enemies.filter(o=>o!==e&&o.type==='golem'&&o.state!=='dead').length;const room=BOSS_GOLEMS-standing; // a call in the loop only tops up to two
  let a;if(e.callNow){e.callNow=false;a=room>0?'golems':'dash'} /* open with a call whenever there is room */
  else{a=BOSS_LOOP[(e.li||0)%BOSS_LOOP.length];e.li=(e.li||0)+1;if(a==='golems'&&room<=0){a=BOSS_LOOP[(e.li||0)%BOSS_LOOP.length];e.li=(e.li||0)+1}}
  bossAttack(e,a,room)}
function bossAttack(e,a,room){
  const T=e.T,f=bossFast(e),slow=(e.chill>0?.55:1)*e.sp;e.state='wind';e.t=0;e.wl=0;e.aimed=false;e.quick=false;e.dashN=0;e.combo=0;e.combo2=0;e.atk=a;
  if(a==='dash3'){e.atk='dash';e.dashN=2}
  if(a==='slam2'){e.atk='slam';e.combo2=1}
  if(e.atk==='slam')e.slamRing=dangerDisc(e.x,e.z,slamR(T),SLOWER*T.wind*1.4/slow/f);
  if(a==='rain'){e.rain=[];const n=[6,8,9][e.phase||0];for(let i=0;i<n;i++){const q=rnd(0,6.28),r=i?rnd(2,6.5):0;hazards.push({kind:'bomb',x:P.x+Math.sin(q)*r,z:P.z+Math.cos(q)*r,t:0,dur:(SLOWER*T.wind*1.4/slow+.7)/f+i*.07,r:RAIN_R,dmg:Math.round(T.dmg*.8*e.dm)})}}
  if(a==='golems')golemCall(e,String(Math.max(1,Math.min(BOSS_GOLEMS,room??BOSS_GOLEMS))),f);
  bossCry(e.atk)}
