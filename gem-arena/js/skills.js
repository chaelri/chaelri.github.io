'use strict';
// titan boss every 4th wave
function spawnBoss(o){let x=0,z=0;for(let k=0;k<12;k++){x=APP?clamp(P.x+rnd(-18,18),-ARENA+4,ARENA-4):rnd(-1,1)*(ARENA-4);z=APP?clamp(P.z+rnd(-18,18),-ARENA+4,ARENA-4):rnd(-1,1)*(ARENA-4);if(Math.hypot(x-P.x,z-P.z)>12)break}if(NAV){const q=NAV.pts[NAV.n];x=q.x;z=q.z}
  for(const o of [...enemies])if(o.state!=='dead'){ringFx(o.x,o.z,0xf0506b,.2,1.6,.35,.8);killEnemy(o,true)} // clear the field: it's a 1-on-1
  spawnEnemy('titan',x,z,o&&o.el||undefined);const e=enemies[enemies.length-1];G.boss=e;if(o&&o.hp&&o.hp!==1){e.hp=e.ghost=e.max=Math.round(e.max*o.hp)}$('bossN').textContent=o&&o.name||'Gem Titan';e.cd=4;
  const lair=!!NAV?.lair;
  G.bossIntro={x,z,t:0,yaw0:lair?Math.atan2(P.x-x,P.z-z):cine.yaw,lair};
  if(lair){e.face=Math.atan2(P.x-x,P.z-z);e.g.position.y=-1.6}
  P.inv=Math.max(P.inv||0,lair?4.4:3.2);
  $('bossE').innerHTML='';
  $('boss').style.display='flex';
  if(!lair){toast(o&&o.name?`the <b>${o.name.toLowerCase()}</b>`:'the <b>titan</b>');sfx('roar');shake=.4}
}

// The Titan rises, rears back and roars before its chase AI takes over.
function mossTitanReveal(e,intro){
  const t=intro.t,rear=ease(clamp((t-.75)/.55))*(1-ease(clamp((t-1.65)/.6)));
  e.g.position.set(e.x,-1.6*(1-easeOut(clamp(t/.8))),e.z);
  e.body.rotation.set(-.42*rear, e.face, .035*rear*Math.sin(t*29));
  const [left,right]=e.body.userData.arms;
  left.rotation.x=right.rotation.x=-1.25*rear;
  if(t>=1.3&&!intro.roared){
    intro.roared=true;
    sfx('roar');shake=Math.max(shake,.62);
    ringFx(e.x,e.z,EL.nature.hex,.7,8,.75,.85);
  }
  e.flash.value=.65*(1-clamp((t-1.3)/.55))*Number(!!intro.roared);
  // Keep spawn protection until the shot has handed back to gameplay.
  e.t=t>=.8?.7:0;
}

// element death effects: nothing explodes any more (Charlie 2026-12-23), water leaves a slowing puddle, nature splits in two
let hazards=[],storms=[];const iceG=gemGeo([[0,0],[.14,.05],[.16,.3],[.08,.55],[0,.72]],5);
function deathFx(e){if(e.T.boss)return;const sz=e.T.size;
  if(G.mode==='royale')return; /* a broken box or monster only gives its loot */
  if(e.el==='water'){const r=1.9*sz,g=new THREE.Group();g.position.set(e.x,0,e.z);
    const disc=new THREE.Mesh(new THREE.CircleGeometry(r,40),new THREE.MeshBasicMaterial({color:0x4cc3ff,transparent:true,opacity:.16,depthWrite:false}));disc.rotation.x=-Math.PI/2;disc.position.y=.04;g.add(disc);
    const edge=new THREE.Mesh(new THREE.RingGeometry(r*.92,r,48),new THREE.MeshBasicMaterial({color:0xbfe9ff,transparent:true,opacity:.6,blending:THREE.AdditiveBlending,depthWrite:false}));edge.rotation.x=-Math.PI/2;edge.position.y=.05;g.add(edge);
    const ice=[];for(let i=0;i<10;i++){const a=rnd(0,6.28),d=Math.sqrt(Math.random())*r*.85,m=new THREE.Mesh(iceG,ARROW_M.water);m.position.set(Math.sin(a)*d,-.8,Math.cos(a)*d);m.rotation.set(rnd(-.4,.4),rnd(0,6),rnd(-.4,.4));m.userData.s=rnd(.6,1.15);m.scale.setScalar(m.userData.s);m.castShadow=true;g.add(m);addHull(m,.07,OL_BLACK);ice.push(m)}
    scene.add(g);const ph={kind:'puddle',x:e.x,z:e.z,t:0,r,m:g,disc,edge,ice};hazards.push(ph);puddleMake(ph);sfx('freeze')}
  else if(e.el==='nature'&&!e.mini&&e.type!=='shard'&&G.mode!=='story'){for(const k of[-1,1]){spawnEnemy('shard',e.x+k*.9,e.z+k*.5,'nature',{mini:true});enemies[enemies.length-1].wv=G.wave}}}

// roll afterimage: a fading pink copy of the pose
function afterimage(){const ro=G.mode==='royale';if(ro&&fx.filter(f=>f.kind==='ghost'&&f.copy).length>1)return; /* a copy is 150 pieces: two at a time, and flat instead of adding light on light */
  const c=hero.g.clone(true),mt=new THREE.MeshBasicMaterial({color:new THREE.Color(EL[P.el].hex).lerp(new THREE.Color(0xffffff),.35),transparent:true,opacity:.4,depthWrite:ro,side:ro?THREE.FrontSide:THREE.DoubleSide,blending:ro?THREE.NormalBlending:THREE.AdditiveBlending});
  c.traverse(o=>{if(o.isMesh){if(!o.material.isShaderMaterial)o.visible=false;else{o.material=mt;o.castShadow=false}}if(o.isLine||o.isSprite)o.visible=false});scene.add(c);fx.push({m:c,mat:mt,t:0,life:.6,kind:'ghost',copy:true})}
// crystal clusters: cover from enemy shots, break for a heal gem + xp
let rocks=[];const ROCK_COL={none:['#b8a8ee','#4a3c86'],power:['#ffd37a','#9a6a0a'],haste:['#8fdcff','#1f6fa8'],shield:['#f4f7ff','#7c8aa8'],charge:['#ff9cd0','#a3245c']};const rockG=gemGeo([[0,0],[.55,.15],[.62,1],[.4,1.6],[0,2]],6);
function mkRock(x,z,buff,sz,rise=0){
    const g=new THREE.Group(),flash={value:0},col=ROCK_COL[buff||'none'],mt=crackMat(gemMat(col[0],col[1],buff?.7:.45,flash),col);
    for(const[sc,ox,oz,rz]of[[1.1,0,0,0],[.7,.6,.3,.35],[.6,-.5,.4,-.4],[.5,.1,-.6,.2]]){const m=new THREE.Mesh(rockG,mt);m.scale.setScalar(sc);m.position.set(ox,0,oz);m.rotation.set(rz*.5,rnd(0,6),rz);m.castShadow=true;m.receiveShadow=true;g.add(m);addHull(m,.1,OL_BLACK,sz)}
    g.scale.setScalar(sz);g.position.set(x,rise?0:-2.4,z);scene.add(g);const hp=Math.round(60*sz*sz*(1+.15*(G.wave-1)));
    const bar=new THREE.Group(),bk=new THREE.Mesh(barG,new THREE.MeshBasicMaterial({color:0x1c140c,transparent:true,opacity:.85,depthTest:false,depthWrite:false})),fl=new THREE.Mesh(barG,new THREE.MeshBasicMaterial({color:0xf5c76b,transparent:true,depthTest:false,depthWrite:false}));
    bk.scale.set(1.52,.24,1);fl.scale.set(1.4,.12,1);fl.position.z=.001;bk.renderOrder=6;fl.renderOrder=7;bar.add(bk,fl);bar.position.y=2.75;bar.scale.setScalar(1/sz);bar.visible=false;g.add(bar);
    rocks.push({x,z,g,flash,hp,max:hp,buff,sz,col,T:{r:1.1*sz},state:'rock',isRock:true,shakeT:0,rise,bar,fl,cr:0,base:g.children.slice(0,4).map(m=>m.position.clone())})}
function placeRocks(full){if(NAV&&!full)return; // story rocks are laid once, when the stage is built
  if(full){for(const r of rocks)scene.remove(r.g);rocks=[]}
  if(NAV){ // one per stretch of the route, always on the same spot, already standing
    const kinds=[null,'haste','power','shield'];
    for(let j=0;j<NAV.n;j++){const a=NAV.pts[j],b=NAV.pts[j+1],dx=b.x-a.x,dz=b.z-a.z,L=Math.hypot(dx,dz)||1,side=j%2?-1:1,off=side*a.r*.55,buff=kinds[j%4];
      mkRock(a.x+dx*.55-dz/L*off,a.z+dz*.55+dx/L*off,buff,buff?1:.8,1)}
    return}
  let tries=0;while(rocks.length<2&&tries<120){tries++;const x=APP?clamp(P.x+rnd(-15,15),-ARENA+3,ARENA-3):rnd(-15,15),z=APP?clamp(P.z+rnd(-15,15),-ARENA+3,ARENA-3):rnd(-15,15);
    if(Math.hypot(x-P.x,z-P.z)<6||rocks.some(r=>Math.hypot(r.x-x,r.z-z)<7)||enemies.some(e=>Math.hypot(e.x-x,e.z-z)<2.5))continue;
    const q=Math.random(),buff=q<.35?null:['power','haste','shield'][Math.floor(Math.random()*3)];mkRock(x,z,buff,!buff?.7:q>.85?1.45:1)}}
// gem rock cracks: each HP stage adds glowing seams, chips fly off, and the pieces split a little further apart
// shader cracks (glowing fractures, Charlie picked B): angular fault lines on each rock piece; more cells crack open as uCrack rises, inner gem light glows through the seams
function crackMat(m,col){m.uniforms.uCrack={value:0};m.uniforms.uSeed={value:Math.random()*50};m.uniforms.uGlow={value:new THREE.Color(col[0]).lerp(new THREE.Color(0xffffff),.6)};
  m.vertexShader=m.vertexShader.replace('varying vec3 vP;','varying vec3 vP;varying vec3 vO;').replace('vP=mv.xyz;','vP=mv.xyz;vO=position;');
  m.fragmentShader=m.fragmentShader.replace('void main(){',`uniform float uCrack,uSeed;uniform vec3 uGlow;varying vec3 vO;
vec3 h3(vec3 p){p=vec3(dot(p,vec3(127.1,311.7,74.7)),dot(p,vec3(269.5,183.3,246.1)),dot(p,vec3(113.5,271.9,124.6)));return fract(sin(p)*43758.5453);}
void main(){`).replace('gl_FragColor=vec4(c,1.);',`if(uCrack>.001){vec3 o=vO-vec3(0.,1.,0.);float ln=0.,hl=0.;
  for(int i=0;i<3;i++){float fi=float(i);float sh=smoothstep(fi/3.-.02,fi/3.+.12,uCrack);vec3 hh=h3(vec3(uSeed+fi*7.1,fi,uSeed));vec3 n=normalize(hh-.5+vec3(0.,.15,0.));vec3 sd=normalize(h3(vec3(fi,uSeed,fi*3.3))-.5);vec3 t=normalize(cross(n,sd));float u=dot(o,t);
    float tri=abs(fract(u*3.2+hh.x)-.5)*2.-.5;float d=abs(dot(o,n)-(hh.z-.5)*.4-.09*tri);
    float msk=smoothstep(.0,.25,dot(normalize(o),sd)+.15)*(1.-smoothstep(.45+.35*sh,.6+.35*sh,abs(u)));
    ln=max(ln,(1.-step(.05,d))*sh*msk);hl=max(hl,(1.-smoothstep(.05,.12,d))*sh*msk);}
  float fh=fract(sin(vF*12.989+uSeed)*43758.5);float chip=step(fh,uCrack*.25);
  c=mix(c,uE*.6,chip*.6);c=mix(c,c*.4,hl*(1.-ln)*.85);c=mix(c,uGlow*(1.25+.25*sin(uT*5.)),ln);c+=uGlow*hl*.25;}gl_FragColor=vec4(c,1.);`);return m}
function crackRock(r){r.cr++;r.crT=r.cr/3; // cracks are drawn by the rock shader (crackMat); uCrack eases toward crT in the rock loop
  r.g.children.slice(0,4).forEach((m,i)=>{if(i){m.position.copy(r.base[i]).multiplyScalar(1+.12*r.cr);m.rotation.z+=rnd(-.08,.08)}});
  for(let i=0;i<6;i++){const m=new THREE.Mesh(shardG,gemMat(r.col[0],r.col[1],1)),a=Math.random()*Math.PI*2,sp=rnd(1.5,3.5);m.position.set(r.x,rnd(.6,1.8),r.z);m.scale.setScalar(rnd(.5,.9));scene.add(m);shards.push({m,vx:Math.cos(a)*sp,vz:Math.sin(a)*sp,vy:rnd(2,4),rx:rnd(-6,6),rz:rnd(-6,6),t:0,life:rnd(.5,.8)})}
  ringFx(r.x,r.z,new THREE.Color(r.col[0]).getHex(),.3,r.T.r+.8,.25,.7);sfx('shatter',false)}
const rockTags={};
function rockTag(r){const txt=r.buff?(BUFFS[r.buff]?BUFFS[r.buff][0]:'random buff'):G.mode==='story'?'heal':'xp',col=ROCK_COL[r.buff||'none'][0],key=txt+col;
  const t=rockTags[key]||(rockTags[key]=(()=>{const c=document.createElement('canvas');c.width=384;c.height=72;const x=c.getContext('2d');x.font='700 46px Fredoka,system-ui,sans-serif';x.textAlign='center';x.textBaseline='middle';x.lineJoin='round';x.lineWidth=12;x.strokeStyle='#1c1315';x.strokeText(txt,192,38);x.fillStyle=col;x.fillText(txt,192,38);const m=new THREE.CanvasTexture(c);m.colorSpace=THREE.SRGBColorSpace;return new THREE.MeshBasicMaterial({map:m,transparent:true,depthTest:false,depthWrite:false})})());
  const m=new THREE.Mesh(barG,t);m.scale.set(2.4,.45,1);m.position.y=.42;m.renderOrder=8;r.bar.add(m);r.tag=m}
function hitRock(r,dmg){if(r.state==='dead')return;if(!r.tag)rockTag(r);r.hp-=dmg;r.flash.value=.8;r.shakeT=.2;r.bar.visible=true;{const f=r.hp/r.max,st=f<.25?3:f<.55?2:f<.85?1:0;while(r.hp>0&&r.cr<st)crackRock(r)}popNum(r.x,2.6,r.z,Math.round(dmg),'');sfx('hit',false);
  if(r.hp<=0){r.state='dead';scene.remove(r.g);rocks=rocks.filter(o=>o!==r);sfx('shatter');shake=Math.max(shake,.12);
    for(let i=0;i<10;i++){const m=new THREE.Mesh(shardG,gemMat(r.col[0],r.col[1],1));const a=Math.random()*Math.PI*2,sp=rnd(2,5);m.position.set(r.x,rnd(.4,1.6),r.z);m.scale.setScalar(rnd(.8,1.4));scene.add(m);shards.push({m,vx:Math.cos(a)*sp,vz:Math.sin(a)*sp,vy:rnd(3,6),rx:rnd(-6,6),rz:rnd(-6,6),t:0,life:rnd(.9,1.3)})}
    const story=G.mode==='story'; // no levels in story, so no xp orbs and the plain rock always pays a heal
    if(r.sz>1.2||(story&&!r.buff)||Math.random()<.4)spawnDrop(r.x,r.z);if(!story)for(let i=0;i<(r.sz>1.2?12:r.sz<1?3:6);i++)spawnXpOrb(r.x,r.z);if(r.buff)grantBuff(r.buff)}}

// ram charge warning: a red lane on the floor from the ram to the wall
const laneG=new THREE.PlaneGeometry(1,1);
function lineFx(e){const tx=e.cdx>0?(ARENA-e.x)/e.cdx:e.cdx<0?(-ARENA-e.x)/e.cdx:1e9,tz=e.cdz>0?(ARENA-e.z)/e.cdz:e.cdz<0?(-ARENA-e.z)/e.cdz:1e9,L=Math.max(2,Math.min(tx,tz,30));
  const g=new THREE.Group(),m=new THREE.Mesh(laneG,new THREE.MeshBasicMaterial({color:WARN,transparent:true,opacity:.3,depthWrite:false,depthTest:false}));m.renderOrder=3;
  m.rotation.x=-Math.PI/2;m.scale.set(e.T.r*2,L,1);m.position.z=L/2;g.add(m);
  // clearer charge warning: a red fill sweeps down the lane as the wind-up builds, solid edges, a pulsing ring under the ram
  const RED=()=>new THREE.MeshBasicMaterial({color:WARN,transparent:true,opacity:.5,depthWrite:false,depthTest:false}),W=e.T.r*2; // drawn over the grass so it can't hide
  const fill=new THREE.Mesh(laneG,RED());fill.renderOrder=4;fill.rotation.x=-Math.PI/2;fill.position.y=.01;g.add(fill);
  for(const sd of[-1,1]){const ed=new THREE.Mesh(laneG,RED());ed.material.opacity=.95;ed.renderOrder=5;ed.rotation.x=-Math.PI/2;ed.scale.set(.2,L,1);ed.position.set(sd*W/2,.02,L/2);g.add(ed)}
  const rg=new THREE.Mesh(ringG,RED());rg.renderOrder=5;rg.rotation.x=-Math.PI/2;rg.position.y=.02;g.add(rg);
  g.userData={L,W};g.position.set(e.x,.05,e.z);g.rotation.y=Math.atan2(e.cdx,e.cdz);g.renderOrder=2;scene.add(g);return g}
function lineTick(g,k,t){const{L,W}=g.userData,[lane,fill,e1,e2,rg]=g.children,pu=.5+.5*Math.sin(t*18);
  lane.material.opacity=.3+.1*pu;fill.scale.set(W,Math.max(.01,L*k),1);fill.position.z=L*k/2;fill.material.opacity=.42+.3*pu;
  e1.material.opacity=e2.material.opacity=.8+.2*pu;rg.scale.setScalar(W*(.9+.5*pu));rg.material.opacity=.4+.5*pu}

// ===== auto skills (picked from level-up cards, up to lv 3) =====
const SKI={orbit:'<circle cx="12" cy="12" r="3"/><circle cx="12" cy="12" r="8" stroke-dasharray="3 4"/><circle cx="20" cy="12" r="1.8" fill="currentColor"/>',
  bolt:'<path d="M13 2L4 14h7l-1 8 9-12h-7z"/>',pulse:'<path d="M12 2v20M3.3 7l17.4 10M3.3 17L20.7 7M9 4l3 2 3-2M9 20l3-2 3 2"/>',
  meteor:'<circle cx="15" cy="15" r="5"/><path d="M3 3l7 7M8 3l4 4M3 8l4 4"/>',turret:'<path d="M12 3l4 6v8H8V9z"/><path d="M6 21h12M12 9v4"/>'};
let orbitM=[],turrets=[];const SKT={bolt:1,pulse:2,meteor:3,turret:2,oa:0};
const turretG=gemGeo([[0,0],[.35,.1],[.42,.8],[.22,1.3],[0,1.55]],6),turretM=gemMat('#FBBF24','#8a5a08',1.2);
const BOLT_G=new THREE.CylinderGeometry(1,1,1,5,1,true),BOLT_UP=new THREE.Vector3(0,1,0),BOLT_C=new THREE.MeshBasicMaterial({color:0xffffff,transparent:true,blending:THREE.AdditiveBlending,depthWrite:false}),BOLT_GL=new THREE.MeshBasicMaterial({color:0x6fd8ff,transparent:true,opacity:.75,blending:THREE.AdditiveBlending,depthWrite:false});
function boltPts(a,b,n,amp,y0,y1){const pts=[];for(let i=0;i<=n;i++){const k=i/n,j=i&&i<n;pts.push(new THREE.Vector3(a.x+(b.x-a.x)*k+(j?rnd(-amp,amp):0),y0+(y1-y0)*k+(j?rnd(-amp*.8,amp*.8):0),a.z+(b.z-a.z)*k+(j?rnd(-amp,amp):0)))}return pts}
function boltLay(g,pts){const d=new THREE.Vector3();g.children.forEach((m,i)=>{const s=i>>1,p=pts[s],q=pts[s+1];d.subVectors(q,p);const L=d.length()||.01;m.position.copy(p).addScaledVector(d,.5);m.quaternion.setFromUnitVectors(BOLT_UP,d.divideScalar(L));const r=i&1?.17:.055;m.scale.set(r,L,r)})}
function boltFx(a,b,el){// thick flickering lightning: white core + electric blue glow, re-jags every few frames, side branch, shock ring on the target
  const y1=b.T?Math.min(2.4,b.T.size*.8):1.1,mk=(pts)=>{const g=new THREE.Group();for(let i=0;i<pts.length-1;i++){g.add(new THREE.Mesh(BOLT_G,BOLT_C.clone()));g.add(new THREE.Mesh(BOLT_G,BOLT_GL.clone()))}g.renderOrder=6;boltLay(g,pts);scene.add(g);return g};
  const n=Math.max(5,Math.round(Math.hypot(b.x-a.x,b.z-a.z)*1.4)),gen=()=>boltPts(a,b,n,.45,1.2,y1),g=mk(gen());
  const mid={x:a.x+(b.x-a.x)*.5,z:a.z+(b.z-a.z)*.5},br={x:mid.x+rnd(-1.6,1.6),z:mid.z+rnd(-1.6,1.6)},bg=mk(boltPts(mid,br,3,.3,1.2,.3));
  fx.push({m:g,t:0,life:.42,kind:'bolt',gen,jt:0,br:bg});ringFx(b.x,b.z,0x8fe3ff,.2,(b.T?b.T.r:.6)+.9,.3,.9);if(b.flash)b.flash.value=1}
function nearestFrom(x,z,max,skip){let b=null,bd=max;for(const e of enemies){if(e.state==='spawn'||e.state==='dead'||(skip&&skip.has(e)))continue;const d=Math.hypot(e.x-x,e.z-z);if(d<bd){bd=d;b=e}}return b}
// prism orbit wears the hero's own colour (rose swordsman, cyan archer)
const HERO_M={rose:gemMat('#ffb3d1','#9d174d',1.5),cyan:gemMat('#8fe6f5','#0b6d85',1.5)};TRAIL_M.rose=new THREE.MeshBasicMaterial({color:0xff8fc0,transparent:true,opacity:.85,blending:THREE.AdditiveBlending,depthWrite:false});TRAIL_M.cyan=new THREE.MeshBasicMaterial({color:0x4fd6ea,transparent:true,opacity:.85,blending:THREE.AdditiveBlending,depthWrite:false});
const heroKey=()=>P.weapon==='bow'?'cyan':'rose';
const fmtBig=n=>n>=1e6?(n>=1e8?Math.round(n/1e6):+(n/1e6).toFixed(2))+'M':n>=1e4?+(n/1e3).toFixed(1)+'k':Math.round(n); // 1.48M, 36.3k
let AUTO_HIT=false;
// skill damage total: every cast adds up its hits; when the move and its effects are done, a big gold total pops over the hero
function tallyStart(ult){if(P.tallyOn&&(P.tallyN>=2||P.tallyUlt&&P.tally>0))tallyShow();P.tallyOn=true;P.tally=0;P.tallyN=0;P.tallyLast=G.time;P.tallyUlt=!!ult} /* ultimates always show their total, even on one target (a boss) */
function tallyShow(){const n=holdNum(null,P.x,3.4,P.z,fmtBig(P.tally),'total','total',2.2);if(n)n.keep=1;G.tallyAt=performance.now();sfx('levelUp')} /* keep: never culled by the number cap */
function tallyTick(){if(!P.tallyOn)return;const busy=P.mv||P.xT>0||P.whirlT>0||P.quakeT>0||P.dashT>0||P.stormT>0||P.novaT>0||G.starCine||G.bossCine||storms.length||falls.length||G.skyFx||fx.some(f=>f.kind==='ppop'||f.kind==='xproj'||f.kind==='qspike'||f.kind==='cwave');
  if(!busy&&G.time-P.tallyLast>.45){if(P.tallyN>=2||P.tallyUlt&&P.tally>0)tallyShow();P.tallyOn=false}}
function skillsStep(dt){AUTO_HIT=true;try{skillsStep0(dt)}finally{AUTO_HIT=false}}
function skillsStep0(dt){if(!P.alive)return
  const want=U.orbit?1+U.orbit:0;
  while(orbitM.length<want){const m=new THREE.Mesh(shardG,HERO_M[heroKey()]);m.scale.setScalar(2.2);m.castShadow=true;scene.add(m);for(const k in HERO_M)stampM(HERO_M[k]);addHull(m,.09,OL_BLACK);orbitM.push(m)} /* orbit gems: black silhouette */
  SKT.oa+=dt*3.4;
  orbitM.forEach((m,i)=>{const a=SKT.oa+i/orbitM.length*Math.PI*2,x=P.x+Math.sin(a)*2.3,z=P.z+Math.cos(a)*2.3;m.material=HERO_M[heroKey()];m.position.set(x,1,z);m.rotation.set(SKT.oa*2,a,0);if(Math.random()<.4)trail(x,1,z,heroKey(),.2,.6);
    for(const e of [...enemies]){if(e.state==='spawn'||e.state==='dead')continue;if(Math.hypot(e.x-x,e.z-z)<.5+e.T.r&&G.time-(e.oT??-9)>.45){e.oT=G.time;hitEnemy(e,10+5*U.orbit,{x:P.x,z:P.z,kb:3,el:P.el,bonus:1,kind:'skill'})}}});
  if(U.bolt){SKT.bolt-=dt;if(SKT.bolt<=0){let cur=nearestFrom(P.x,P.z,12);
    if(cur){SKT.bolt=2.5;const hit=new Set();let from={x:P.x,z:P.z};const jumps=1+2*U.bolt;
      for(let i=0;i<jumps&&cur;i++){hit.add(cur);boltFx(from,cur,P.el);const c=cur;from={x:c.x,z:c.z};cur=nearestFrom(c.x,c.z,6,hit);hitEnemy(c,16+6*U.bolt,{x:from.x,z:from.z,kb:1,el:P.el,bonus:1,kind:'skill'})}sfx('spark')}else SKT.bolt=.3}}
  if(U.pulse){SKT.pulse-=dt;if(SKT.pulse<=0){SKT.pulse=5.5-.75*U.pulse;const R2=3.5+U.pulse;ringFx(P.x,P.z,0x4cc3ff,.5,R2,.45,.9);ringFx(P.x,P.z,0xffffff,.3,R2*.7,.3,.5);sfx('freeze');
    for(const e of [...enemies]){if(e.state==='spawn'||e.state==='dead')continue;if(Math.hypot(e.x-P.x,e.z-P.z)<R2+e.T.r)hitEnemy(e,12+6*U.pulse,{x:P.x,z:P.z,kb:7,el:'water',bonus:1,kind:'skill'})}}}
  if(U.meteor){SKT.meteor-=dt;if(SKT.meteor<=0){const pool=enemies.filter(e=>e.state!=='spawn'&&e.state!=='dead'&&Math.hypot(e.x-P.x,e.z-P.z)<16);
    if(pool.length){SKT.meteor=6.5-(U.meteor-1);const e=pool.reduce((a,b)=>b.hp>a.hp?b:a),r=2+.5*U.meteor;
      const m=new THREE.Mesh(rockG,ARROW_M[P.el]);m.scale.setScalar(1.1);m.rotation.x=Math.PI;m.position.set(e.x,16,e.z);m.castShadow=true;scene.add(m);
      falls.push({m,x:e.x,z:e.z,y:16,el:P.el,big:true,r,dmg:45+25*U.meteor,kind2:'skill'});ringFx(e.x,e.z,0xf0506b,r,r,.45,.8);sfx('rumble')}else SKT.meteor=.4}}
  if(U.turret){SKT.turret-=dt;if(SKT.turret<=0){SKT.turret=12-1.5*(U.turret-1);const m=new THREE.Mesh(turretG,turretM);m.position.set(P.x,0,P.z);m.castShadow=true;scene.add(m);
    turrets.push({m,x:P.x,z:P.z,t:0,life:8,cd:.3});ringFx(P.x,P.z,0xf5c76b,.3,1.6,.35,.8);sfx('heal')}}
  for(const tu of [...turrets]){tu.t+=dt;tu.cd-=dt;const k=Math.min(1,tu.t*4)*(tu.t>tu.life-.3?Math.max(0,(tu.life-tu.t)/.3):1);tu.m.scale.setScalar(Math.max(.01,k));tu.m.rotation.y+=dt*2;
    if(tu.cd<=0){const e=nearestFrom(tu.x,tu.z,13);if(e){tu.cd=.75-.15*U.turret;const a=Math.atan2(e.x-tu.x,e.z-tu.z),m=new THREE.Mesh(arrowG,ARROW_M[P.el]);m.position.set(tu.x,1.3,tu.z);scene.add(m);
      arrows.push({m,x:tu.x,z:tu.z,vx:Math.sin(a)*26,vz:Math.cos(a)*26,tgt:e,t:0,bonus:1,el:P.el,pierce:0,hit:new Set(),skill:true});sfx('bow')}}
    if(tu.t>=tu.life){scene.remove(tu.m);turrets=turrets.filter(o=>o!==tu)}}
}

// crystal cluster loot: visible xp gems + a random power-up
let xpOrbs=[];const xpG=gemGeo([[0,0],[.1,.06],[.12,.14],[0,.24]],5),xpM=gemMat('#FFE08A','#9a6a0a',1.5);
const xpOG=outGeo(xpG,1.45);
function spawnXpOrb(x,z){const m=new THREE.Mesh(xpG,xpM);m.add(new THREE.Mesh(xpOG,OUT_M));const a=rnd(0,6.28),sp=rnd(2,4);m.position.set(x,1,z);scene.add(m);xpOrbs.push({m,x,z,y:1,vx:Math.cos(a)*sp,vz:Math.sin(a)*sp,vy:rnd(3,5),t:0})}
const BUFFS={power:['dmg up!','#f5c76b',0xf5c76b],haste:['haste','#4cc3ff',0x4cc3ff],shield:['gem shield','#e6edf7',0xffffff]};
function grantBuff(k0){const k=k0&&BUFFS[k0]?k0:Object.keys(BUFFS)[Math.floor(Math.random()*3)];sfx('levelUp');streak(BUFFS[k][0]);ringFx(P.x,P.z,BUFFS[k][2],.4,3,.45,.9);
  if(k==='shield'){P.shield=1;return} /* blocks one hit */P.buff={type:k,t:10}}
const buffRing=new THREE.Mesh(new THREE.RingGeometry(1.05,1.25,6),new THREE.MeshBasicMaterial({color:0xf5c76b,transparent:true,opacity:.8,blending:THREE.AdditiveBlending,depthWrite:false}));buffRing.rotation.x=-Math.PI/2;buffRing.position.y=.06;buffRing.visible=false;hero.g.add(buffRing);
// gem shield: faceted glass shell with a bright rim, cyan edges and a ground ring; flashes when it blocks
const bubble=new THREE.Group();bubble.position.y=1.3;bubble.visible=false;hero.g.add(bubble);
const SHU={uA:{value:1},uF:{value:0}},shGeo=new THREE.IcosahedronGeometry(1.55,1);
const shShell=new THREE.Mesh(shGeo,new THREE.ShaderMaterial({uniforms:SHU,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,side:THREE.DoubleSide,
  vertexShader:'varying vec3 vN;varying vec3 vV;void main(){vec4 mv=modelViewMatrix*vec4(position,1.);vN=normalize(normalMatrix*normal);vV=normalize(-mv.xyz);gl_Position=projectionMatrix*mv;}',
  fragmentShader:'uniform float uA;uniform float uF;varying vec3 vN;varying vec3 vV;void main(){vec3 n=normalize(gl_FrontFacing?vN:-vN);float r=pow(1.-abs(dot(n,vV)),2.2);vec3 c=mix(vec3(.45,.85,1.),vec3(1.),r*.6+uF);gl_FragColor=vec4(c,(.1+.75*r)*uA+uF*.5);}'}));bubble.add(shShell);
const shEdge=new THREE.LineSegments(new THREE.EdgesGeometry(shGeo),new THREE.LineBasicMaterial({color:0xbff0ff,transparent:true,opacity:.9,blending:THREE.AdditiveBlending,depthWrite:false}));bubble.add(shEdge);
const shRing=new THREE.Mesh(new THREE.RingGeometry(1.35,1.6,48),new THREE.MeshBasicMaterial({color:0x7fe0ff,transparent:true,opacity:.7,blending:THREE.AdditiveBlending,depthWrite:false,side:THREE.DoubleSide}));shRing.rotation.x=-Math.PI/2;shRing.position.y=-1.25;bubble.add(shRing);

// arrows
function fireArrow(tgt){
  bow.updateWorldMatrix(true,false);bow.getWorldPosition(v3);
  const d=Math.hypot(tgt.x-P.x,tgt.z-P.z),bonus=d>8?1.5:d<3?.6:1,base=Math.atan2(tgt.x-v3.x,tgt.z-v3.z),n=1+U.multi,tc=!!P.tumble;P.tumble=false; // tumble shot: sure crit, hits twice
  for(let i=0;i<n;i++){const off=(i-(n-1)/2)*.2,ang=base+off,m=new THREE.Mesh(arrowG,ARROW_M[P.el]);m.position.set(v3.x,1,v3.z);m.castShadow=true;scene.add(m);arrowOL(m);
    arrows.push({m,x:P.x,z:P.z,vx:Math.sin(ang)*26,vz:Math.cos(ang)*26,tgt:Math.abs(off)<.01?tgt:null,t:0,bonus,el:P.el,pierce:U.pierce,hit:new Set(),tcrit:tc});if(tc){m.scale.setScalar(1.7);m.material=ARROW_M.gem}}
  sfx('bow');
}

// roll (dodge with i-frames)
// no steering, rolling or casting while a finishing blow is playing out
function heroLocked(slide){return !!P.pose||G.mode==='royale'&&(!slide&&BR.stunT>0||BR.hold>0||BR.over||!!BR.fin||!!brHeldBy(BR.me))||SOL.action?.kind==='ult'||!!G.bossIntro?.lair||P.lockT>0||!!(typeof KA!=='undefined'&&KA.ult&&KA.ult.type==='F')||(G.mode==='story'&&typeof SS!=='undefined'&&!!(SS.end||(SS.fin&&enemies.includes(SS.fin.e))))}
function tryRoll(){if(heroLocked()||(G.mode==='royale'&&BR.rootT>0)||!P.alive||P.roll>0||P.rollCD>0||P.stormT>1.2||(G.starCine&&G.starCine.t<1.25))return;let dx=P.vx,dz=P.vz,L=Math.hypot(dx,dz);if(L<.5){dx=Math.sin(P.face);dz=Math.cos(P.face);L=1}
  if(!(typeof KA!=='undefined'&&KA.ult)){P.whirlT=0;P.quakeT=0;P.xT=0;P.dashT=0;P.spinT=0;P.mv=null} /* a roll cancels any skill (not the ultimate): there is always a way out of a gem glint */
  P.rdx=dx/L;P.rdz=dz/L;P.roll=.34;if(P.weapon==='sword')P.p0=poseRead();P.rsp=Math.max(12,moveSP()*1.7);P.rollCD=.95*Math.pow(.7,U.roll);P.rollMax=P.rollCD;P.inv=Math.max(P.inv,.38);P.atkT=-1;if(U.leap&&P.weapon==='bow'){P.tumble=true;ringFx(P.x,P.z,0xf5c76b,.3,2.2,.35,.9);for(let i=0;i<8;i++)ember(P.x+rnd(-.5,.5),rnd(.3,1.4),P.z+rnd(-.5,.5));sfx('burn')}sfx(rollCue(G.cls));$('roll').classList.remove('ready')}
const rollCue=c=>c==='koa'&&G.mode==='royale'?'koDash':'roll';

