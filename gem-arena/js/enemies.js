'use strict';
// ================= enemies =================
const TYPES={
  shard:{hp:45,speed:3.5,dmg:8,r:.55,size:.9,prof:[[0,0],[.35,.08],[.45,.38],[.3,.72],[0,1]],N:5,reach:1.8,wind:.45,eye:.58},
  bouncer:{hp:85,speed:2.6,dmg:12,r:.75,size:1.15,prof:[[0,0],[.45,.1],[.6,.4],[.5,.7],[0,.85]],N:8,reach:2,wind:.5,eye:.5,hop:true},
  golem:{hp:170,speed:1.6,dmg:20,r:1.05,size:1.6,prof:[[0,0],[.5,.06],[.62,.45],[.55,.85],[.3,1.05],[0,1.1]],N:6,reach:2.7,wind:.85,eye:.62,slam:true},
  spitter:{hp:55,speed:2.4,dmg:9,r:.6,size:1,prof:[[0,0],[.3,.1],[.38,.5],[.22,1.1],[0,1.5]],N:6,reach:10,wind:.6,eye:.95,ranged:true},
  titan:{hp:1200,speed:1.5,dmg:24,r:2,size:3,prof:[[0,0],[.5,.06],[.62,.45],[.55,.85],[.3,1.05],[0,1.1]],N:7,reach:4.6,wind:1,eye:.62,boss:true},
  mage:{hp:70,speed:2,dmg:6,r:.6,size:1,prof:[[0,0],[.3,.1],[.42,.45],[.3,.9],[.12,1.4],[0,1.8]],N:8,reach:9,wind:.8,eye:.9,mage:true},
  caster:{hp:95,speed:1.9,dmg:20,r:.7,size:1.2,prof:[[0,0],[.28,.08],[.42,.4],[.34,.8],[.16,1.25],[0,1.5]],N:5,reach:11,wind:1.15,eye:.8,tele:true},
  ram:{hp:110,speed:2.2,dmg:22,r:.85,size:1.25,prof:[[0,0],[.55,.08],[.7,.4],[.55,.8],[.25,1],[0,1.05]],N:4,reach:12,wind:1,eye:.55,ram:true},
};
const ECOL={fire:{shard:['#ff8a5c','#8f2a10'],bouncer:['#ff6b6b','#8a1c2a'],golem:['#c2583a','#3a1410'],spitter:['#ffb15c','#8f4a10'],titan:['#e0603e','#4a140c'],ram:['#ff9f43','#7a2e05'],mage:['#ffd166','#9a5a08']},water:{shard:['#5cc8ff','#0d4f80'],bouncer:['#7aa8ff','#22408f'],golem:['#4f7fa8','#10243a'],spitter:['#7fe0ff','#0d6080'],titan:['#5a8fd0','#0f2348'],ram:['#48dbfb','#0a4f6b'],mage:['#a0e7ff','#1d6a8a']},nature:{shard:['#5fe08f','#13703e'],bouncer:['#a3e35d','#3f6e12'],golem:['#4f8a5c','#12301a'],spitter:['#c8f06a','#4f7012'],titan:['#5fa86c','#13361c'],ram:['#7bed9f','#1e6b3a'],mage:['#b9f6ca','#2e7d4f']}};
ECOL.fire.caster=['#ff6f91','#7a1235'];ECOL.water.caster=['#8f9dff','#26307a'];ECOL.nature.caster=['#6fe0c0','#0f5f4a'];
const tGeo={};for(const k in TYPES)tGeo[k]=gemGeo(TYPES[k].prof,TYPES[k].N);
const EYE_W=new THREE.MeshBasicMaterial({color:0xffffff}),EYE_P=new THREE.MeshBasicMaterial({color:0x121829}),browG=new THREE.BoxGeometry(.17,.035,.04);
const spikeD=gemGeo([[0,0],[.08,.05],[.09,.15],[0,.35]],4),fistG=gemGeo([[0,0],[.18,.06],[.22,.2],[.16,.34],[0,.38]],6),hornG=gemGeo([[0,0],[.1,.08],[.08,.3],[0,.55]],5),crownM=gemMat('#FBBF24','#8a5a08',1.3);
// boss outline (Charlie picked B: thick pulsing red line): the titan stamps stencil 1, a slightly bigger red shell draws only outside it
const BOSS_OUT_M=new THREE.MeshBasicMaterial({color:0xff1f48,side:THREE.DoubleSide,depthWrite:false,stencilWrite:true,stencilRef:1,stencilFunc:THREE.NotEqualStencilFunc});
function bossOutline(body){const hulls=[];for(const m of [...body.children]){if(!m.isMesh||!m.material.isShaderMaterial)continue;
    Object.assign(m.material,{stencilWrite:true,stencilRef:1,stencilZPass:THREE.ReplaceStencilOp});
    m.geometry.computeBoundingBox();const h=new THREE.Mesh(m.geometry,BOSS_OUT_M);h.renderOrder=3;h.userData={c:m.geometry.boundingBox.getCenter(new THREE.Vector3()),sz:m.geometry.boundingBox.getSize(new THREE.Vector3()).length()};m.add(h);hulls.push(h)}
  body.userData.hulls=hulls}
function bossOutlineTick(t){const b=G.boss;if(!b||!b.body.userData.hulls)return;const w=.26+.1*Math.sin(t*3);
  for(const h of b.body.userData.hulls){const{c,sz}=h.userData,k=1+w/(sz*h.parent.scale.x*.5);h.scale.setScalar(k);h.position.copy(c).multiplyScalar(1-k)}}
const DMC={},DEC={};function decorate(type,body,T,cols){const s=T.size,dm=DMC[cols[0]+cols[1]]||(DMC[cols[0]+cols[1]]=gemMat(cols[0],cols[1],1.2));
  const add=(geo,x,y,z,rx=0,ry=0,rz=0,sc=1,mat=dm)=>{const m=mat===dm&&!T.boss?new THREE.Object3D():new THREE.Mesh(geo,mat);if(!m.isMesh)m.__eg=geo;m.position.set(x*s,y*s,z*s);m.rotation.set(rx,ry,rz);m.scale.setScalar(sc*s);m.castShadow=true;body.add(m);return m};
  if(type==='shard'){add(spikeD,0,.82,-.12,-.6);add(spikeD,-.2,.66,-.2,-.8,0,.4,.8);add(spikeD,.2,.66,-.2,-.8,0,-.4,.8)}
  if(type==='bouncer'){add(spikeD,0,.8,0,0,0,0,1.2);add(spikeD,-.22,.72,0,0,0,.55,.8);add(spikeD,.22,.72,0,0,0,-.55,.8)}
  if(type==='golem'||type==='titan'){const l=add(fistG,-.72,.3,.1,0,0,.2,1.1),r=add(fistG,.72,.3,.1,0,0,-.2,1.1);body.userData.arms=[l,r];add(spikeD,0,1.06,0,0,0,0,1.3);
    if(type==='titan')for(let i=0;i<6;i++){const a=i/6*Math.PI*2;add(spikeD,Math.cos(a)*.24,1.0,Math.sin(a)*.24,Math.sin(a)*.4,0,-Math.cos(a)*.4,1.1,crownM)}}
  if(type==='spitter'){const ring=new THREE.Mesh(DEC.ringG||(DEC.ringG=new THREE.TorusGeometry(.13,.045,6,14)),DEC.ringM||(DEC.ringM=new THREE.MeshBasicMaterial({color:0xffe9a8})));ring.position.set(0,.62*s,.38*s);ring.scale.setScalar(s);body.add(ring);body.userData.orb=add(spikeD,.45,1.2,0,0,0,0,1)}
  if(type==='ram'){add(hornG,-.32,.72,.32,1.1,0,.5,1.25);add(hornG,.32,.72,.32,1.1,0,-.5,1.25)}
  if(type==='mage'){const halo=new THREE.Mesh(DEC.haloG||(DEC.haloG=new THREE.TorusGeometry(.32,.03,6,24)),DEC.haloM||(DEC.haloM=new THREE.MeshBasicMaterial({color:0x9cffc8,transparent:true,opacity:.85,blending:THREE.AdditiveBlending})));halo.rotation.x=Math.PI/2;halo.position.y=2.0*s;body.add(halo);
    const orb=new THREE.Mesh(DEC.orbG||(DEC.orbG=new THREE.OctahedronGeometry(.14)),DEC.orbM||(DEC.orbM=new THREE.MeshBasicMaterial({color:new THREE.Color(0x9cffc8).multiplyScalar(1.9)})));orb.position.y=2.3*s;body.add(orb);body.userData.orb=orb}}
const eyeG=new THREE.SphereGeometry(.07,10,8),barG=new THREE.PlaneGeometry(1,1),ringG=new THREE.RingGeometry(.86,1,48);
const BAR_W=1.7,BAR_H=.26;
// health bar styles (training bar / localStorage gemArenaHp): 0 plain, 1 gem pill, 2 crystal hexagon, 3 segments. One plane, drawn by a shader.
const HP_STYLES=['plain','gem','crystal','segments','slanted','diamonds','glossy','hp chunks'];let HPS=0;try{HPS=Math.max(0,HP_STYLES.indexOf(localStorage.getItem('gemArenaHp')||'plain'))}catch(e){}
const BAR_VS='varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}';
const BAR_FS=`uniform float uFill,uGhost,uPop,uStyle,uAsp,uElite,uN,uMark,uT,uHas;uniform vec3 uA,uB,uUnder;varying vec2 vUv;
float box(vec2 p,vec2 b,float r){vec2 q=abs(p)-b+r;return length(max(q,0.))+min(max(q.x,q.y),0.)-r;}
void main(){float st=uStyle;vec2 p=(vUv-.5)*vec2(uAsp,1.),hb=vec2(uAsp*.5,.5);
  if(st>3.5&&st<4.5){p.x-=p.y*.5;hb.x-=.25;} // slanted: the whole bar leans forward
  float d=st<.5?max(abs(p.x)-hb.x,abs(p.y)-hb.y):st<1.5?box(p,hb,hb.y):st<2.5?max(abs(p.y)-hb.y,abs(p.x)+abs(p.y)*.8-hb.x):box(p,hb,st>3.5&&st<4.5?.04:hb.y*.35);
  if(d>0.)discard;
  float rim=st<.5?.2:.17;vec3 bg=vec3(.02,.03,.06),slot=vec3(.09,.11,.18),col=bg,empty=uHas>.5?uUnder:bg;if(uHas>.5)slot=empty;
  if(d>-rim){col=st<.5?bg:mix(vec3(.05,.07,.12),uB*.55,.6);if(uElite>.5&&st>.5)col=vec3(.96,.78,.42);}
  else{vec2 ib=hb-rim;float x=(p.x+ib.x)/(2.*ib.x),y=(p.y+ib.y)/(2.*ib.y);bool fl=x<uFill,gh=x<uGhost;
    vec3 fc=st<.5?uA:mix(uB,uA,smoothstep(.0,.75,y));col=fl?fc:gh?vec3(1.):empty;
    if(fl&&x>uMark)col=mix(vec3(.96,.72,.25),vec3(1.,.96,.8),.5+.5*sin(uT*14.)); // prism mark: the HP it will take glows gold
    if(fl&&st>.5&&st<1.5&&y>.62)col=mix(col,vec3(1.),.35);
    if(fl&&st>1.5&&st<2.5&&abs(y-.72)<.07)col=mix(col,vec3(1.),.55);
    if(st>.5&&st<1.5&&abs(fract(x*4.+.5)-.5)<.012&&x>.05&&x<.95)col=mix(col,bg,.75);
    if(st>2.5){float N=uN,u=fract(x*N),sw=2.*ib.x/N,sh=2.*ib.y;vec2 q=vec2((u-.5)*sw,(y-.5)*sh);
      if(st<3.5||st>6.5){if(u<(st>6.5?.16:.1))col=bg;}                       // flat chunks / one chunk per 20 HP
      else if(st<4.5){if(u<.14)col=bg;}                                        // slanted chunks
      else if(st<5.5){float r=abs(q.x)/(sw*.46)+abs(q.y)/(sh*.5);               // diamonds with a lit facet, empty ones are sockets
        if(r>1.)col=bg;else if(fl&&q.x<0.&&q.y>0.)col=mix(col,vec3(1.),.35);else if(!fl&&!gh)col=slot;}
      else{float dd=box(q,vec2(sw*.42,sh*.5),min(sw,sh)*.28);                  // glossy rounded chunks
        if(dd>0.)col=bg;else{if(fl&&y>.56)col=mix(col,vec3(1.),.32);if(!fl&&!gh)col=slot;}}}
  }
  gl_FragColor=vec4(col,1.);}`;
// stacked HP layers: only the boss gets x4 (purple); elite golem x3; golem and other beefy elites x2; everyone else a single bar
const hpLayers=(T,elite,mini)=>{if(T.boss)return 4;const h=T.hp*(elite?2.5:1)*(mini?.4:1);return h>=400?3:h>=170?2:1};
const layerTags={};
function layerTag(n){return layerTags[n]||(layerTags[n]=(()=>{const c=document.createElement('canvas');c.width=96;c.height=64;const x=c.getContext('2d');x.font='900 46px system-ui,sans-serif';x.textAlign='left';x.textBaseline='middle';x.lineJoin='round';x.lineWidth=12;x.strokeStyle='#1c1315';x.fillStyle='#fff';x.strokeText('\u00d7'+n,8,34);x.fillText('\u00d7'+n,8,34);const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;return new THREE.MeshBasicMaterial({map:t,transparent:true,depthTest:false,depthWrite:false})})())}
function drawEnemyLayers(e,f,g,mark){const u=e.fill.material.uniforms,n=e.layers,left=f*n,i=Math.max(0,Math.ceil(left-1e-6)-1);
  u.uFill.value=clamp(left-i);u.uGhost.value=clamp(g*n-i);u.uMark.value=mark>1?2:clamp(mark*n-i);
  if(n<2||e.layer===i)return;if(e.layer>i)e.pop=1.8;e.layer=i;
  u.uA.value.set(BOSS_LAYERS[i]);u.uB.value.set(BOSS_LAYERS[i]).multiplyScalar(.35);u.uHas.value=i?1:0;if(i)u.uUnder.value.set(BOSS_LAYERS[i-1]);
  if(!e.tag){e.tag=new THREE.Mesh(barG,layerTag(1));e.tag.scale.set(.66,.44,1);e.tag.position.x=BAR_W/2+.42;e.tag.renderOrder=7;e.inner.add(e.tag)}e.tag.material=layerTag(i+1);e.tag.visible=i>0} /* the last layer needs no count */
// ---- attack signal ("gem glint"): the last half second of a wind-up shines. GOLD = quick hit, roll through it. RED = heavy, get clear.
// A glow and a four-point glint flash on the monster while a hex ring closes on its feet; the ring meets the body as the hit lands.
const SIG={gold:{hex:0xffc43d,f:1500,f2:2300},red:{hex:0xff2d48,f:520,f2:980}},SIG_LEAD=.7,sigHex=new THREE.RingGeometry(.84,1,6);
const sigTex=draw=>{const c=document.createElement('canvas');c.width=c.height=128;draw(c.getContext('2d'));const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;return t};
const sigGlow=sigTex(x=>{const g=x.createRadialGradient(64,64,0,64,64,64);g.addColorStop(0,'rgba(255,255,255,.95)');g.addColorStop(.45,'rgba(255,255,255,.45)');g.addColorStop(1,'rgba(255,255,255,0)');x.fillStyle=g;x.fillRect(0,0,128,128)});
const sigStar={};
function sigStarTex(k){return sigStar[k]||(sigStar[k]=sigTex(x=>{const star=(R,r)=>{x.beginPath();for(let i=0;i<8;i++){const a=i*Math.PI/4,d=i%2?r:i%4?R*.62:R;x.lineTo(64+Math.sin(a)*d,64-Math.cos(a)*d)}x.closePath()};
  star(60,13);x.lineJoin='round';x.lineWidth=8;x.strokeStyle='#1c1315';x.stroke();x.fillStyle='#'+SIG[k].hex.toString(16).padStart(6,'0');x.fill();star(30,7);x.fillStyle='#fff';x.fill()}))}
function sigMake(e){const g=new THREE.Group(),sp=(map,add)=>{const s=new THREE.Sprite(new THREE.SpriteMaterial({map,transparent:true,depthTest:false,depthWrite:false,blending:add?THREE.AdditiveBlending:THREE.NormalBlending}));s.renderOrder=add?5:8;g.add(s);return s};
  const glow=sp(sigGlow,true),star=sp(null,false),ring=new THREE.Mesh(sigHex,new THREE.MeshBasicMaterial({transparent:true,depthWrite:false,side:THREE.DoubleSide}));ring.rotation.x=-Math.PI/2;ring.position.y=.09;g.add(ring);e.g.add(g);return{g,glow,star,ring,on:false}}
// the warning you can hear, from the recorded Kenney samples (never synth beeps): gold = two bright bell taps, red = two heavy metal clangs. Throttled for crowds.
const sigAt={};
function sigSound(k){const now=performance.now();if(now-(sigAt[k]||0)<140)return;sigAt[k]=now;sfx(k==='gold'?'sigGold':'sigRed')}
/* one warning red for every ground attack: the same bold ring-and-fill as the fire bombs */
const WARN=0xff3b1f;
const dashLen=T=>(T.boss?15*.38:T.r<.8?14*.4:17*.33),LUNGE=.76,dashDur=T=>(T.boss?.38:T.r<.8?.4:.33)/LUNGE; // lunges travel the same distance, slower
/* lunge path: placed the moment a monster commits, and it never moves after that: step out of the red */
const AQ=()=>G.mode==='royale'?.5:1; /* additive light in a fight between white heroes burns out fast: half is plenty */
const WQ=()=>G.mode==='royale'?.42:1; /* royale: the same warnings, said more quietly */
function dashLane(e){const on=e.state==='wind'&&e.atk==='dash'&&e.aimed&&!G.starCine&&!(e.frozen>0||e.stun>0||e.stag>0);
  if(!on){if(e.dl)e.dl.g.visible=false;return}
  if(!e.dl){const g=new THREE.Group(),mk=()=>{const m=new THREE.Mesh(laneG,new THREE.MeshBasicMaterial({color:WARN,transparent:true,depthWrite:false,depthTest:false}));m.renderOrder=4;m.rotation.x=-Math.PI/2;g.add(m);return m};
    e.dl={g,lane:mk(),fill:mk(),a:mk(),b:mk(),end:mk()};e.g.add(g)}
  const d=e.dl,T=e.T,L=dashLen(T)*e.sp+T.r*.7,W=T.r*2+.7,p=clamp(e.t/(e.wl||T.wind)),pu=Math.abs(Math.sin(p*p*22));
  d.g.visible=true;d.g.position.y=.08;d.g.rotation.y=e.face;
  d.lane.scale.set(W,L,1);d.lane.position.z=L/2;d.lane.material.opacity=.3*WQ();
  d.fill.scale.set(W,Math.max(.01,L*p),1);d.fill.position.z=L*p/2;d.fill.material.opacity=(.35+.35*p)*WQ();
  for(const[m,k]of[[d.a,-1],[d.b,1]]){m.scale.set(.18,L,1);m.position.set(k*W/2,.01,L/2);m.material.opacity=(.8+.2*pu)*WQ()}
  d.end.scale.set(W+.18,.18,1);d.end.position.set(0,.01,L);d.end.material.opacity=(.8+.2*pu)*WQ()}
/* elites wear a turning crown of gold shards, so they read apart from the ordinary ones at a glance */
function crownTick(e){if(!e.elite)return;if(!e.crown){const c=new THREE.Group(),m=gemMat('#fff0b8','#b9801e',1.3);for(let i=0;i<3;i++){const s=new THREE.Mesh(shardG,m),a=i/3*6.283;s.position.set(Math.sin(a)*.5,0,Math.cos(a)*.5);s.scale.setScalar(2.1);addHull(s,.05,OL_BLACK);c.add(s)}c.position.y=e.T.size*1.2+1.25;e.g.add(c);e.crown=c}
  e.crown.rotation.y=performance.now()/450;e.crown.visible=!G.starCine}
/* "back off": while the titan is about to spray gems, or is spraying them, a pulsing red zone with arrows pointing out covers the ground around it */
const ZONE_R=7.5;
function gemZone(e){const on=e.T.boss&&((e.state==='wind'&&(e.atk==='burst'||e.atk==='spiral'))||e.state==='spiral')&&!G.starCine;
  if(!on){if(e.zone)e.zone.g.visible=false;return}
  if(!e.zone){const g=new THREE.Group(),mk=(geo,o)=>{const m=new THREE.Mesh(geo,new THREE.MeshBasicMaterial({color:WARN,transparent:true,opacity:o,depthWrite:false,depthTest:false,side:THREE.DoubleSide}));m.renderOrder=3;m.rotation.x=-Math.PI/2;g.add(m);return m};
    const disk=mk(new THREE.CircleGeometry(ZONE_R,56),.22),rim=mk(new THREE.RingGeometry(ZONE_R-.45,ZONE_R,64),.95),wave=mk(new THREE.RingGeometry(.9,1,64),.8),arrows=[];
    const tri=new THREE.BufferGeometry();tri.setAttribute('position',new THREE.Float32BufferAttribute([-.6,0,0,.6,0,0,0,0,.9],3));
    for(let i=0;i<10;i++){const h=new THREE.Group(),m=new THREE.Mesh(tri,new THREE.MeshBasicMaterial({color:0xffffff,transparent:true,opacity:.9,depthWrite:false,depthTest:false,side:THREE.DoubleSide}));m.renderOrder=4;h.add(m);h.rotation.y=i/10*6.283;g.add(h);arrows.push(m)}
    e.zone={g,disk,rim,wave,arrows,t0:0};e.g.add(g)}
  const z=e.zone,t=performance.now()/1000,pu=Math.abs(Math.sin(t*9)),run=(t*1.5)%1;if(!z.g.visible){z.t0=t;z.g.visible=true}
  z.g.position.y=.07;z.disk.material.opacity=.16+.2*pu;z.rim.scale.setScalar(Math.min(1,.6+(t-z.t0)*2.5));z.wave.scale.setScalar(.5+run*(ZONE_R-.5));z.wave.material.opacity=.85*(1-run);
  for(const a of z.arrows){a.position.set(0,.02,ZONE_R*.62+run*ZONE_R*.3);a.material.opacity=.95*(1-run*.6)}}
function sigTick(e){dashLane(e);gemZone(e);crownTick(e);const LD=e.T.boss?1.15:SIG_LEAD,lead=Math.min(LD,e.wl||LD),on=e.state==='wind'&&e.atk!=='summon'&&e.wl-e.t<=lead&&!G.starCine;
  if(!on){if(e.sg){e.sg.g.visible=false;e.sg.on=false}return}
  const s=e.sg||(e.sg=sigMake(e)),k=e.atk==='dash'||e.atk==='spit'?'gold':'red',p=clamp(1-(e.wl-e.t)/lead),sz=e.T.size,r=e.T.r;
  if(!s.on){s.on=true;s.g.visible=true;s.star.material.map=sigStarTex(k);s.star.material.needsUpdate=true;s.glow.material.color.setHex(SIG[k].hex);s.ring.material.color.setHex(SIG[k].hex);sigSound(k)}
  const pop=1+1.4*Math.max(0,1-p*4);
  s.glow.position.y=sz*.6;s.glow.scale.setScalar((r*3.4+.6)*pop);s.glow.material.opacity=.55+.35*Math.abs(Math.sin(p*Math.PI*3));
  s.star.position.y=sz*1.2+1.35;s.star.scale.setScalar((.9+sz*.22)*pop);s.star.material.rotation=(1-p)*1.4;
  s.ring.scale.setScalar(r*(1.15+2.1*(1-p)));s.ring.rotation.z=p*1.6;s.ring.material.opacity=.45+.55*p}
function barMat(el,elite){return new THREE.ShaderMaterial({vertexShader:BAR_VS,fragmentShader:BAR_FS,depthTest:false,
  uniforms:{uMark:{value:2},uT:GU.uT,uFill:{value:1},uGhost:{value:1},uPop:{value:0},uStyle:{value:HPS},uAsp:{value:(BAR_W+.12)/(BAR_H+.12)},uElite:{value:elite?1:0},uN:{value:8},uA:{value:new THREE.Color('#f0506b')},uB:{value:new THREE.Color('#8a1c2a')},uUnder:{value:new THREE.Color()},uHas:{value:0},uPlain:{value:0}}})}
let enemies=[],arrows=[],fx=[],shards=[],nums=[],drops=[];
function ringFx(x,z,col,r0,r1,life,op=.8){const m=new THREE.Mesh(ringG,new THREE.MeshBasicMaterial({color:col,transparent:true,opacity:op,depthWrite:false}));m.rotation.x=-Math.PI/2;m.position.set(x,.03,z);m.scale.setScalar(r0);scene.add(m);fx.push({m,mat:m.material,t:0,life,r0,r1,op,kind:'ring'});return m}
const EB={},EB_M=stampM(gemInstMat(.8,'#ffffff')),EB_D=stampM(gemInstMat(1.2,'#ffffff')); // EB_M bodies (flash white on hit), EB_D horns/spikes/fists
function ebMake(geo,mat,cap){const g=geo.clone(),at=(k,n)=>{const a=new THREE.InstancedBufferAttribute(new Float32Array(cap*n),n);a.setUsage(THREE.DynamicDrawUsage);g.setAttribute(k,a);return a};
  const b={iB:at('iB',3),iE:at('iE',3),iF:at('iF',1),cap,n:0,geo,mat,im:new THREE.InstancedMesh(g,mat,cap)};b.im.castShadow=true;b.im.frustumCulled=false;b.im.count=0;b.im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);scene.add(b.im);
  geo.computeBoundingBox();b.c=geo.boundingBox.getCenter(new THREE.Vector3());b.h=geo.boundingBox.getSize(new THREE.Vector3()).multiplyScalar(.5);
  b.ol=new THREE.InstancedMesh(hullGeo(geo),OL_RED,cap);b.ol.renderOrder=3;b.ol.frustumCulled=false;b.ol.count=0;b.ol.instanceMatrix.setUsage(THREE.DynamicDrawUsage);scene.add(b.ol);return b}
function ebPut(key,geo,mat,o,e,fl){let b=EB[key];if(!b||b.n>=b.cap){if(b){scene.remove(b.im);scene.remove(b.ol);b.im.geometry.dispose()}EB[key]=ebMake(geo,mat,b?b.cap*2:48);return false}
  const i=b.n++;b.im.setMatrixAt(i,o.matrixWorld);{const sw=o.matrixWorld.getMaxScaleOnAxis(),kx=1+OL_W_E/Math.max(b.h.x*sw,.05),ky=1+OL_W_E/Math.max(b.h.y*sw,.05),kz=1+OL_W_E/Math.max(b.h.z*sw,.05),c=b.c;
    OLT1.makeTranslation(c.x,c.y,c.z);OLS.makeScale(kx,ky,kz);OLT2.makeTranslation(-c.x,-c.y,-c.z);OLM.copy(o.matrixWorld).multiply(OLT1).multiply(OLS).multiply(OLT2);b.ol.setMatrixAt(i,OLM)}
  {const q=o.__col||e;b.iB.setXYZ(i,q.cB.r,q.cB.g,q.cB.b);b.iE.setXYZ(i,q.cE.r,q.cE.g,q.cE.b)}b.iF.setX(i,fl);return true}
const EB_INK=silM(0x2a1a16); /* royale: red outlines are for rivals only */
function ebFlush(){const ink=G.mode==='royale'&&!G.title?EB_INK:OL_RED;for(const k in EB){EB[k].n=0;EB[k].ol.material=ink}
  for(const e of enemies){const m=e.bm;if(!m||!e.g.parent||!e.g.visible||!e.body.visible)continue;if(!inView(e.x,e.z,(e.T?.r||1)*2+2.5))continue;e.g.updateMatrixWorld(true);
    if(!ebPut(e.type,tGeo[e.type],EB_M,m,e,e.flash.value))return ebFlush();
    for(const c of e.body.children)if(c.__eg&&c.visible&&!ebPut(c.__col?c.__eg.uuid:e.type+c.__eg.uuid,c.__eg,EB_D,c,e,c.__col?e.flash.value:0))return ebFlush()}
  for(const k in EB){const b=EB[k];if(!b.im.parent)scene.add(b.im);if(!b.ol.parent)scene.add(b.ol);b.ol.count=b.n;b.ol.instanceMatrix.needsUpdate=true;b.im.count=b.n;b.im.instanceMatrix.needsUpdate=b.iB.needsUpdate=b.iE.needsUpdate=b.iF.needsUpdate=true}}
function spawnEnemy(type,x,z,el=ELS[Math.floor(Math.random()*3)],o={}){
  const T=TYPES[type],g=new THREE.Group(),body=new THREE.Group();g.add(body);
  const golden=!T.boss&&!o.mini&&G.event&&G.event.type==='gold';
  const W0=G.wave-1,elite=o.elite??(!T.boss&&!o.mini&&G.wave>=2&&Math.random()<.1+.02*G.wave),LW=Math.max(0,W0-4),MX=Math.round(T.hp*(T.boss?1.5*(1+.25*W0)*1.05**LW*(1.6+.08*W0):1.2*(1+.12*W0)*1.05**LW)*(elite?2.5:1)*(o.mini?.4:1)*(o.fast?.55:1)*(G.mode==='story'&&!T.boss?(G.stage&&G.stage.hpx||1):1)),DM=.75*(1+.04*W0)*1.02**LW*(elite?1.4:1)*(G.mode==='story'&&G.stage&&G.stage.edm||1),SPD=Math.min(1.3,.9+.03*W0)*(elite?1.08:1)*(o.fast?1.7:T.boss?1:G.mode==='story'?1.02:.7+Math.random()*.35); // mixed pace: some stroll, some hurry
  const cols=golden?['#FFE08A','#9a6a0a']:o.fast?['#f4fbff',ECOL[el][type][1]]:ECOL[el][type],flash={value:0},mesh=T.boss?new THREE.Mesh(tGeo[type],gemMat(cols[0],cols[1],.8,flash,'#ffffff')):new THREE.Object3D();mesh.scale.setScalar(T.size);/* non-boss bodies are drawn by the per-type InstancedMesh (ebFlush), this is just their transform */mesh.castShadow=true;body.add(mesh);
  const ice=new THREE.Mesh(tGeo[type],new THREE.MeshBasicMaterial({color:0xcfefff,transparent:true,opacity:0,depthWrite:false}));ice.scale.setScalar(T.size*1.12);body.add(ice);
  decorate(type,body,T,cols);if(T.boss)bossOutline(body);const v=T.tele?(o.v||['line','circle','cross'][Math.floor(Math.random()*3)]):null;if(v)teleDecor(body,T,cols,v);
  const bar=new THREE.Group(),inner=new THREE.Group();bar.add(inner);
  const fill=new THREE.Mesh(barG,barMat(el,elite)),ghost=fill;fill.scale.set(BAR_W+.12,BAR_H+.12,1);fill.renderOrder=6;inner.add(fill);
  bar.position.y=(T.top||T.size*1.2)+.6;g.add(bar);if(T.boss)bar.scale.setScalar(1.9);
  const root=new THREE.Mesh(ringG,new THREE.MeshBasicMaterial({color:0x5fe08f,transparent:true,opacity:0,depthWrite:false}));root.rotation.x=-Math.PI/2;root.position.y=.04;root.scale.setScalar(T.r*1.4);g.add(root);
  if(elite){mesh.scale.setScalar(T.size*1.2);const gr=new THREE.Mesh(ringG,new THREE.MeshBasicMaterial({color:0xf5c76b,transparent:true,opacity:.85,depthWrite:false}));gr.rotation.x=-Math.PI/2;gr.position.y=.05;gr.scale.setScalar(T.r*1.8);g.add(gr)}
  if(o.mini)mesh.scale.setScalar(T.size*.75);if(o.fast)mesh.scale.setScalar(T.size*.8);
  g.position.set(x,-1.6,z);scene.add(g);sfx('spawn');
  enemies.push({type,T,el,g,body,ice,flash,bm:T.boss?null:mesh,cB:new THREE.Color(cols[0]),cE:new THREE.Color(cols[1]),hp:MX,ghost:MX,max:MX,layers:hpLayers(T,elite,o.mini),dm:DM,haste:Math.min(1.7,1+.03*LW),sp:SPD,elite,golden,mini:!!o.mini,fast:!!o.fast,v,aura:T.boss?1.6:T.tele?.9:elite?1:T.slam?.5:(T.ram||T.mage)?.4:0,ghostWait:0,shakeT:0,pop:0,x,z,kx:0,kz:0,state:'spawn',t:0,cd:.8+Math.random()*.8,face:Math.atan2(P.x-x,P.z-z),
    bar,inner,ghostM:ghost,fill,rootM:root,ph:Math.random()*6,burn:0,burnTick:0,chill:0,chillN:0,frozen:0,root:0,natN:0,ring:ringFx(x,z,EL[el].hex,.3,1.4*T.size,.8,.9)});
}
const shardG=gemGeo([[0,0],[.12,.06],[.13,.25],[0,.38]],4);
const burstG=new THREE.IcosahedronGeometry(1,1),burstMat=el=>new THREE.MeshBasicMaterial({color:new THREE.Color(EL[el].hex).lerp(new THREE.Color(0xffffff),.55),transparent:true,opacity:1,blending:THREE.AdditiveBlending,depthWrite:false});
const SHM={},shardMat=c=>SHM[c[0]+c[1]]||(SHM[c[0]+c[1]]=gemMat(c[0],c[1],1)); // one material per colour pair, not 12 new ones per kill
// caster: telegraphs its hit on the ground (red zone, an edge that pulses and closes in), then strikes. three kinds: line, circle, cross
function teleDecor(body,T,cols,v){const s=T.size,dm=gemMat(cols[0],cols[1],1.3),add=(geo,x,y,z,rx=0,ry=0,rz=0,sc=1)=>{const m=new THREE.Mesh(geo,dm);m.position.set(x*s,y*s,z*s);m.rotation.set(rx,ry,rz);m.scale.setScalar(sc*s);m.castShadow=true;body.add(m);return m};
  if(v==='line'){add(hornG,0,1.4,.1,.5,0,0,1.6);add(spikeD,-.25,1.1,0,0,0,.6,.9);add(spikeD,.25,1.1,0,0,0,-.6,.9)}
  if(v==='circle'){const o=new THREE.Mesh(new THREE.OctahedronGeometry(.2),new THREE.MeshBasicMaterial({color:0xff6b7d}));o.position.y=1.85*s;body.add(o);body.userData.orb=o;add(spikeD,0,1.45,0,0,0,0,.8)}
  if(v==='cross')for(let i=0;i<4;i++){const a=i/4*Math.PI*2;add(spikeD,Math.cos(a)*.3,1.15,Math.sin(a)*.3,Math.sin(a)*.9,0,-Math.cos(a)*.9,1.1)}}
const flatM=m=>{m.rotation.x=-Math.PI/2;return m};
function teleMake(e,dx,dz){const v=e.v,g=new THREE.Group(),fm=new THREE.MeshBasicMaterial({color:WARN,transparent:true,opacity:.3,depthWrite:false,depthTest:false}),em=new THREE.MeshBasicMaterial({color:WARN,transparent:true,opacity:.95,depthWrite:false,depthTest:false}),Tl={g,fm,em,v,edges:[]};g.renderOrder=3;
  if(v==='circle'){const R=2.4;Tl.x=P.x;Tl.z=P.z;Tl.R=R;g.position.set(P.x,.05,P.z);g.add(flatM(new THREE.Mesh(new THREE.CircleGeometry(R,40),fm)));const ed=flatM(new THREE.Mesh(new THREE.RingGeometry(R-.36,R,48),em));ed.position.y=.01;g.add(ed);Tl.edges.push(ed)}
  else{const L=v==='line'?13:7,W=1.5,ang=v==='line'?Math.atan2(dx,dz):Math.random()*Math.PI/2;Object.assign(Tl,{L,W,ang,x:v==='line'?e.x:P.x,z:v==='line'?e.z:P.z});g.position.set(Tl.x,.05,Tl.z);g.rotation.y=ang;
    for(const rot of v==='line'?[0]:[0,Math.PI/2]){const h=new THREE.Group(),len=v==='line'?L:2*L,cz=v==='line'?L/2:0;h.rotation.y=rot;g.add(h);
      const fill=flatM(new THREE.Mesh(new THREE.PlaneGeometry(W,len),fm));fill.position.z=cz;h.add(fill);const fr=new THREE.Group();fr.position.set(0,.01,cz);h.add(fr);
      for(const sx of[-1,1]){const st=flatM(new THREE.Mesh(new THREE.PlaneGeometry(.26,len),em));st.position.x=sx*(W/2-.13);fr.add(st)}Tl.edges.push(fr)}}
  g.traverse(o=>o.renderOrder=3);scene.add(g);return Tl}
function teleTick(Tl,k,t){const q=ease(clamp(k));Tl.fm.opacity=.32+.36*k+.05*Math.sin(t*(10+22*k));Tl.em.opacity=.8+.2*Math.abs(Math.sin(t*(7+16*k)));
  for(const ed of Tl.edges){if(Tl.v==='circle')ed.scale.setScalar(1+.9*(1-q));else ed.scale.x=1+2.4*(1-q)}}
function teleHit(e){const Tl=e.tele;if(!Tl)return;scene.remove(Tl.g);Tl.fm.dispose();Tl.em.dispose();e.tele=null;const px=P.x-Tl.x,pz=P.z-Tl.z;let hit;
  if(Tl.v==='circle'){hit=Math.hypot(px,pz)<Tl.R+.35;ringFx(Tl.x,Tl.z,0xffffff,.3,Tl.R*1.15,.3,.85);ringFx(Tl.x,Tl.z,0xff2d4a,.3,Tl.R,.4,.6);eruption(Tl.x,Tl.z);for(let i=0;i<7;i++){const a=i/7*6.283;eruption(Tl.x+Math.sin(a)*Tl.R*.68,Tl.z+Math.cos(a)*Tl.R*.68)}}
  else{const sa=Math.sin(Tl.ang),ca=Math.cos(Tl.ang),lz=px*sa+pz*ca,lx=px*ca-pz*sa,w=Tl.W/2+.4;
    hit=Tl.v==='line'?lz>-.5&&lz<Tl.L&&Math.abs(lx)<w:(Math.abs(lx)<w&&Math.abs(lz)<Tl.L)||(Math.abs(lz)<w&&Math.abs(lx)<Tl.L);
    const dirs=Tl.v==='line'?[[sa,ca,0,Tl.L]]:[[sa,ca,-Tl.L,Tl.L],[ca,-sa,-Tl.L,Tl.L]];
    for(const[ux,uz,a,b]of dirs)for(let u=a;u<=b;u+=1.3){const x=Tl.x+ux*u,z=Tl.z+uz*u;ringFx(x,z,0xffffff,.2,1.1,.25,.7);eruption(x,z)}}
  if(hit&&P.alive)hurtPlayer(Math.round(e.T.dmg*e.dm),Tl.x,Tl.z,e.el);shake=Math.max(shake,.55);hs(.06);$('flash').animate([{opacity:.25,background:'#ff8a4a'},{opacity:0,background:'#ff8a4a'}],{duration:300});sfx('slam');sfx('nova')}
// aura smoke: tougher enemies trail dark smoke, the boss the most
const SMOKE_T=(()=>{const c=document.createElement('canvas');c.width=c.height=64;const x=c.getContext('2d'),g=x.createRadialGradient(32,32,2,32,32,31);g.addColorStop(0,'rgba(255,255,255,1)');g.addColorStop(.5,'rgba(255,255,255,.5)');g.addColorStop(1,'rgba(255,255,255,0)');x.fillStyle=g;x.fillRect(0,0,64,64);return new THREE.CanvasTexture(c)})();
const SMC={fire:0x5a1a24,water:0x1c2458,nature:0x1c3a2c};
function smoke(e){if(fx.length>460)return;const sz=e.T.size,mat=new THREE.SpriteMaterial({map:SMOKE_T,color:e.T.boss?0x2a1436:SMC[e.el],transparent:true,opacity:0,depthWrite:false}),m=new THREE.Sprite(mat),a=rnd(0,6.28),r=e.T.r*rnd(.4,1);
  m.position.set(e.x+Math.sin(a)*r,sz*rnd(.1,.6),e.z+Math.cos(a)*r);const s0=sz*rnd(.8,1.3)*(e.T.boss?1.3:1);m.scale.setScalar(s0);scene.add(m);fx.push({m,mat,t:0,life:rnd(.9,1.4),kind:'smoke',vy:rnd(.7,1.4)*(e.T.boss?1.4:1),s0,op:.3+.12*e.aura})}
const KSLASH_G=new THREE.PlaneGeometry(4.4,.32);
function killSlash(x,y,z,col,ang,sc){
  const mat=new THREE.MeshBasicMaterial({color:col,transparent:true,opacity:1,side:THREE.DoubleSide,blending:THREE.AdditiveBlending,depthWrite:false,toneMapped:false});
  const m=new THREE.Mesh(KSLASH_G,mat);m.position.set(x,y,z);m.quaternion.copy(camera.quaternion);m.rotateZ(ang);m.scale.setScalar(sc);m.renderOrder=14;scene.add(m);
  fx.push({m,mat,t:0,life:.25,sc,kind:'kslash'})}
function killCollapse(e,cols){
  const bot=!!e.isBot,sz=e.T.size,sc=bot?1:clamp(sz*.72,.55,1.3),r0=bot?3.0:1.9*sz;
  hs(bot?.08:.04);shake=Math.max(shake,bot?.26:.14);sfx('hit',true);
  if(bot&&typeof brWhite==='function')brWhite(e,1);
  killSlash(e.x,bot?1.3:.75*sz+.3,e.z,0xfff3cf,.55,sc);killSlash(e.x,bot?1.3:.75*sz+.3,e.z,bot?0xff4d6d:EL[e.el].hex,-.55,sc);
  const rMat=new THREE.MeshBasicMaterial({color:bot?0xff4d6d:EL[e.el].hex,transparent:true,opacity:.92,depthWrite:false});
  const ring=new THREE.Mesh(ringG,rMat);ring.rotation.x=-Math.PI/2;ring.position.set(e.x,.08,e.z);ring.scale.setScalar(r0);scene.add(ring);
  fx.push({m:e.g,target:bot?e.ch.g:e.g,ring,ringMat:rMat,e,cols,isBot:bot,sz,x:e.x,z:e.z,el:e.el,t:0,life:bot?.38:.24,hold:bot?.14:.08,r0,kind:'kcollapse'})}
function killEnemy(e,quiet){ // quiet: cleared by the boss arrival - shatters, no kill/xp/drops/hazards
  if(!quiet&&!e.netDead&&!e.finHeld&&e.ultHeld&&KA.ult&&KA.ult.tg===e&&!KA.ult.struck){e.hp=1;return} /* the ultimate's target (titan too) cannot die before the final thrust */
  if(e.net&&!e.netDead){e.hp=Math.max(1,e.hp);return} /* two players: it falls when the phone that owns it says so */
  if(!quiet&&!e.finHeld&&G.mode==='story'&&storyFinal(e)){storyHold(e);return} // the stage's last hit: freeze on it, zoom in, then let it shatter where you can see it
  if(G.mode==='royale'&&royaleLast(e))return; // the match's last rival gets the same finisher
  const collapse=!quiet&&!e.T.boss&&!e.isBox&&!e.finHeld;
  e.state='dead';if(collapse){if(e.bar)e.bar.visible=false}else scene.remove(e.g);
  if(e.tele){scene.remove(e.tele.g);e.tele=null}if(e.slamRing){scene.remove(e.slamRing);e.slamRing=null}if(e.line){scene.remove(e.line);e.line=null}
  enemies=enemies.filter(o=>o!==e);if(!quiet)G.kills++;if(!quiet&&e.wv===G.wave)G.wl=Math.max(0,G.wl-1);if(!collapse)sfx('shatter');if(!quiet&&G.mode==='story')storyKill(e);
  if(G.mode==='royale')royaleOnKill(e,quiet);
  if(e===G.boss){G.boss=null;G.slowmo=Math.max(G.slowmo||0,2);G.bossCine={x:e.x,z:e.z,t:0};$('flash').animate([{opacity:.75},{opacity:0}],{duration:700});$('boss').style.display='none';toast('titan <b>shattered</b>');setTimeout(()=>healPlayer(30),300)}
  if(!quiet&&G.mode!=='royale')gainXp(Math.max(1,Math.round(({shard:1,bouncer:2,spitter:2,golem:5,titan:25,ram:3,mage:3,caster:4}[e.type]||1)*(e.elite?3:1)*(e.golden?3:1)*(e.mini?.5:1))));
  const cols=e.isBot?[e.cfg.gem[1],e.cfg.gem[4]]:ECOL[e.el][e.type];
  if(collapse){killCollapse(e,cols)}else{
    {const sz=e.T.size,b=new THREE.Mesh(burstG,burstMat(e.el));if(G.mode==='royale')b.material.color.multiplyScalar(.45);b.position.set(e.x,.55*sz+.3,e.z);scene.add(b);fx.push({m:b,mat:b.material,t:0,life:.22,kind:'burst',r0:.35*sz,r1:1.6*sz+.6});
      ringFx(e.x,e.z,EL[e.el].hex,.3,3*sz,.45,.7);if(!e.T.boss)hs(.06);for(let j=0;j<6;j++)trail(e.x+rnd(-.4,.4)*sz,rnd(.4,1.4)*sz,e.z+rnd(-.4,.4)*sz,e.el,.5,1.4)}
    for(let i=0,n=shards.length>160?5:12;i<n;i++){const m=bp(shardG,shardMat(cols));const a=Math.random()*Math.PI*2,s=rnd(3,8);
      m.position.set(e.x,.5*e.T.size+Math.random()*.6*e.T.size,e.z);m.scale.setScalar(e.T.size*rnd(.7,1.3));
      shards.push({m,vx:Math.cos(a)*s,vz:Math.sin(a)*s,vy:rnd(3,7),rx:rnd(-6,6),rz:rnd(-6,6),t:0,life:rnd(.9,1.3)})}
    ringFx(e.x,e.z,0xffffff,.4,2.2*e.T.size,.35,.6);shake=Math.max(shake,.18)}
  if(!quiet&&G.mode!=='royale'&&(e.elite||Math.random()<(P.hp<40?.35:.12)+(e.type==='golem'?.3:0)+.05*U.magnet))spawnDrop(e.x,e.z);
  if(!quiet&&!e.isBot)deathFx(e);
}

