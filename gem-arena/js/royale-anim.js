'use strict';
/* ================= royale: how rivals move and how a hit feels =================
   Rivals play the same clips as your own hero (SK_T, MV_T, the bow draw, the warden's banner), start each one from the pose they are in, leave the same
   slash trails and cross-fade between states with the same timings. Hits: the whole rival turns white, squashes, shakes and throws sparks. */
const BR_WHITE={value:new THREE.Color(1,1,1)},BR_ONE=new THREE.Vector3(1,1,1);

/* own copy of every material, so one rival can flash without lighting up your hero, who wears the same armour; and every outline in red */
function brOwn(out){
  const flash=out.white={value:0},fc=out.fc={value:new THREE.Color(1,1,1)},seen=new Map(),hot=out.hot=[];
  out.ch.g.traverse(o=>{if(!o.isMesh)return;if(o.userData.clothInk){o.material=hlInk(OL_RED);return}const m=o.material;if(m===OL_BLACK){o.material=OL_RED;return}if(!m.isShaderMaterial&&!m.isMeshStandardMaterial)return;
    if(!seen.has(m)){const c=m.clone();if(m.isShaderMaterial)c.uniforms={...m.uniforms,uFlash:flash,uFC:fc};else hot.push([c,c.emissive.clone(),c.emissiveIntensity]);seen.set(m,c)}
    o.material=seen.get(m)})}
function brWhite(b,v){if(!b.white)return;if(b.snow>0)v=Math.max(v,.5*Math.min(1,b.snow));if(b.tintT>0&&v<b.tintV){v=b.tintV}else if(!(b.tintT>0)&&b.fc)b.fc.value.setRGB(1,1,1);if(b.white.value===v&&!(b.tintT>0))return;b.white.value=v;const col=b.fc?b.fc.value:BR_WHITE.value;for(const[m,e,i]of b.hot){m.emissive.copy(e).lerp(col,v);m.emissiveIntensity=i+(1-i)*v}}
function brTint(b,hex,v=.55,dur=.22){if(!b||!b.fc)return;b.fc.value.setHex(hex);b.tintV=v;b.tintT=Math.max(b.tintT||0,dur);brWhite(b,v)}

/* your hit lands on a rival */
function brImpact(e,big,ox,oz){
  const a=Math.atan2(e.x-ox,e.z-oz),y=1.2;e.flash.value=1;e.shakeT=.22;if(G.time<(e.fxT||0))return;e.fxT=G.time+.09;
  hs(big?.09:.055);shake=Math.max(shake,big?.3:.15);
  streakFx(e.x,y,e.z,.75,big?3.2:2.3,{life:.24});if(big)streakFx(e.x,y,e.z,-.75,3.2,{life:.24});if(!G.noRing)ringFx(e.x,e.z,0xffffff,.3,big?2.1:1.35,.24,.85);
  const c=e.cfg.gem;for(let i=0;i<(big?9:5);i++){const s=rnd(3,big?8:6),d=a+rnd(-.8,.8);iceShard(e.x,y+rnd(-.3,.4),e.z,[c[1],c[3]],rnd(.8,big?1.7:1.3),Math.sin(d)*s,rnd(2,5),Math.cos(d)*s,rnd(.4,.65))}}

/* ---- poses ---- */
function brRead(b){const h=b.ch.parts,s=b.sword?b.sword.rotation:{x:0,z:0};return{wx:s.x,wz:s.z,ax:h.arms[1].rotation.x,az:h.arms[1].rotation.z,ex:h.elbows[1].rotation.x,bx:h.arms[0].rotation.x,bz:h.arms[0].rotation.z,fx:h.elbows[0].rotation.x,sx:h.spine.rotation.x,sy:h.spine.rotation.y,sz:h.spine.rotation.z,
  hy:h.hips.rotation.y,hd:HIPY-h.hips.position.y,l0:h.legs[0].rotation.x,l1:h.legs[1].rotation.x,k0:h.knees[0].rotation.x,k1:h.knees[1].rotation.x,w:h.legs[1].rotation.z,y:h.air.position.y,ry:0}}
function brPose(b,p){
  const h=b.ch.parts,s=b.sword;if(s)s.rotation.set(p.wx,0,p.wz);
  h.arms[1].rotation.set(p.ax,0,p.az);h.elbows[1].rotation.set(p.ex,0,0);h.arms[0].rotation.set(p.bx,0,p.bz);h.elbows[0].rotation.set(p.fx,0,0);
  h.spine.rotation.set(p.sx,p.sy,p.sz);h.hips.rotation.set(0,p.hy,0);h.hips.position.y=HIPY-p.hd;
  h.legs[0].rotation.set(p.l0,-p.hy*.8,-p.w);h.legs[1].rotation.set(p.l1,-p.hy*.8,p.w);h.knees[0].rotation.x=p.k0;h.knees[1].rotation.x=p.k1;
  h.neck.rotation.set(-p.sx*.5,-(p.sy+p.hy)*.6,0);h.air.position.y=p.y;b.spinY=p.ry}
/* the bow: arms out in front, the drawing hand solved onto the string, exactly like yours */
function brAim(b,draw,tilt){
  const h=b.ch.parts,[aL,aR]=h.arms,[eL,eR]=h.elbows,reach=Math.min(1,.45+draw*.55);
  aL.rotation.set(-1.5-tilt,0,0);eL.rotation.set(0,0,0);aR.rotation.set(-1.45-tilt,0,-.2-draw*.15);eR.rotation.set(0,0,-(.35+2.1*draw));h.spine.rotation.set(-tilt*.3,.35,0);h.neck.rotation.set(-tilt*.35,-.3,0);
  aR.position.copy(b.armR0);aL.position.copy(b.armL0);aR.position.z+=.22*reach;aL.position.z+=.22*reach;aR.position.x-=.1*reach;
  b.g.updateMatrixWorld(true);const tw=GRIP2.set(0,bowPts[0].y+.06+draw*.6,0);b.bow.localToWorld(tw);
  const prm=[[aR.rotation,'x'],[aR.rotation,'z'],[eR.rotation,'x'],[eR.rotation,'z']],err=()=>{aR.updateMatrixWorld(true);const q=GRIP.set(0,HAND+.04,0);eR.localToWorld(q);return q.distanceToSquared(tw)};
  if(b.ik)prm.forEach(([o,k],i)=>o[k]+=(b.ik[i]-o[k])*.7);let e0=err();
  for(const st of[.25,.1,.04])for(const[o,k]of prm)for(const sg of[1,-1]){o[k]+=st*sg;const e1=err();if(e1<e0)e0=e1;else o[k]-=st*sg}
  b.ik=prm.map(([o,k])=>o[k]);err();const q=GRIP.set(0,HAND+.04,0);eR.localToWorld(q);b.bow.worldToLocal(q);const L=q.length();if(L>1)q.multiplyScalar(1/L);
  const s=b.string.attributes.position;s.setXYZ(1,q.x,q.y,q.z);s.needsUpdate=true;b.nock.position.copy(q);b.nock.visible=draw>.2}
function brUnaim(b){if(!b.ik)return;b.ik=null;b.ch.parts.arms[1].position.copy(b.armR0);b.ch.parts.arms[0].position.copy(b.armL0);const s=b.string.attributes.position;s.setXYZ(1,0,bowPts[0].y,0);s.needsUpdate=true;b.nock.visible=false}

/* ---- effects ---- */
const brSlash=(b,tilt,dir,o)=>{if(b.shown)slashFx(false,tilt,1,dir,{el:'fire',ang:b.face,x:b.x,z:b.z,y:1.05,...o})};
const brRibbon=(b,hand)=>{if(b.shown)solRibbons.push({cloth:solBand(0x8d63c4,.92),hem:solBand(0xf5c76b,1),x:b.x,z:b.z,face:b.face,hand,t:0})};
function brGhost(b){if(!b.fuse)return;const m=brFuseGhost(b.fuse,b.cfg.lit,.35);scene.add(m);fx.push({m,mat:m.material,t:0,life:.4,kind:'ghost'})}

/* ---- one rival, one frame ---- */
function brDraw(b,raw,moving){
  const h=b.ch.parts,a=b.act,t=G.time,roll=b.rollT>0,hurt=b.hurtT>0&&!a&&!roll,bow=b.cls==='bow',fight=!!b.foe,aim=bow&&!hurt&&!roll&&!b.dzOn&&(a||fight);
  const loco=hurt?'hurt':moving||roll||a&&a.k==='ult'&&b.sword&&!a.pose?'run':'idle';if(b.ch.current!==loco)b.ch.play(loco);
  h.legs.forEach(l=>{l.rotation.y=l.rotation.z=0});h.hips.rotation.set(0,0,0);h.hips.position.y=HIPY;h.spine.rotation.set(0,0,0);h.neck.rotation.set(0,0,0);h.air.position.y=0;h.knees.forEach(k=>k.rotation.x=0);h.elbows.forEach(k=>k.rotation.set(-.12,0,0));h.arms.forEach(o=>o.rotation.set(0,0,o.userData.s*.1));
  if(b.sword){b.sword.rotation.set(0,0,0);b.tip.rotation.set(Math.PI/2-.5,0,0)}
  b.spinY=0;b.ch.update(raw);if(b.warden)b.warden.pose(t,0,moving);if(bow&&!aim)brUnaim(b);
  if(roll){const k=1-b.rollT/.32;
    if(b.sword)brPose(b,samp(SK_T.dash,k*.34,b.p0));else if(b.cls==='koa'){koPose(b.ch,{k:'dash',t:k,clock:t});koDash(b)}else{h.flip.rotation.x=Math.PI*2*ease(k);h.air.position.y=.35*Math.sin(Math.PI*k);h.legs.forEach(l=>l.rotation.x=-1.2);h.arms.forEach(o=>o.rotation.x=-1);h.knees.forEach(o=>o.rotation.x=1.6);h.elbows.forEach(o=>o.rotation.x=-1.2)}
    if(b.cls!=='koa'&&(b.ghostT=(b.ghostT||0)-raw)<=0){b.ghostT=.08;if(b.shown)brGhost(b)}}
  else if(hurt);
  else if(b.sword){
    if(a){
      if(a.k==='swing')brPose(b,samp(a.n===2?SK_T.dash:a.n?SK_T.basic2:SK_T.basic,a.t,a.p0));
      else if(a.k==='whirl'){brPose(b,samp(SK_T.whirl,a.t,a.p0));b.spinY=a.wa||0}
      else if(a.k==='cleave')brPose(b,samp(MV_T.cleave,a.t,a.p0));
      else if(a.pose)brPose(b,samp(a.pose,a.pt,a.p0));
      else{h.spine.rotation.x=.6;h.neck.rotation.x=-.4;h.arms[1].rotation.set(.95,0,.3);b.tip.rotation.set(Math.PI/2+1.1,0,0)}}
    else if(moving){h.spine.scale.set(1+(h.spine.scale.x-1)*.3,1+(h.spine.scale.y-1)*.3,1+(h.spine.scale.z-1)*.3);h.hips.position.y=HIPY+(h.hips.position.y-HIPY)*.3;h.neck.rotation.z*=.3;h.spine.rotation.x=.45;h.neck.rotation.x=-.32;h.arms[1].rotation.set(.95,0,.3);h.elbows[1].rotation.set(-.15,0,0);b.tip.rotation.set(Math.PI/2+1.1,0,0);h.arms[0].rotation.x*=.6}
    else if(fight){brPose(b,BR_READY);h.spine.scale.y=1+Math.sin(t*6)*.012}
    else{h.legs[0].rotation.z=-.12;h.legs[1].rotation.z=.04;h.hips.rotation.z=-.06;h.spine.rotation.z=.05;h.neck.rotation.z+=.06}}
  else if(b.warden){if(a){
    if(a.k==='sweep')b.warden.swing(a.t/a.len,a.n%2?1:-1);else if(a.k==='rally')b.warden.plant(a.t,t);else b.warden.raise(a.t/a.len)}}
  else if(b.veya){
    h.arms[1].rotation.set(-.42,0,.16);h.elbows[1].rotation.set(-.55,0,0);
    if(a){
      if(a.k==='ult'){const r=clamp(a.t/a.at),drop=a.hit?clamp((a.t-a.at)/.24):0;h.air.position.y=a.hit?Math.max(0,.58*(1-ease(drop))):easeOut(r)*.58;h.arms[1].rotation.set(-2.45*easeOut(r)+(a.hit?2.5*easeOut(drop):0),0,.4);h.arms[0].rotation.set(-1.3*easeOut(r)+(a.hit?1.2*easeOut(drop):0),0,-.65)}
      else{const sw=Math.sin(Math.PI*clamp(a.t/a.len));h.arms[1].rotation.set(-.42-sw*1.25,0,.18+sw*.18);h.arms[0].rotation.set(-.65*sw,0,-.35);h.spine.rotation.y=-.24*sw}
    }
  }
  else if(b.rook){
    h.arms[1].rotation.set(-.58,0,.18);h.elbows[1].rotation.set(-.72,0,0);h.arms[0].rotation.set(-.72,0,-.18);h.elbows[0].rotation.set(-.72,0,0);
    if(a){
      if(a.k==='ult'){const ch=clamp(a.t/a.at),open=a.hit?easeOut(clamp((a.t-a.at)/.24)):0;h.spine.rotation.x=a.hit?.2-open*.45:.25*ch;h.arms[0].rotation.set(a.hit?-1.1+open*.85:-1.35*ch,0,a.hit?-1.5*open:.45*ch);h.arms[1].rotation.set(a.hit?-1.1+open*.85:-1.35*ch,0,a.hit?1.5*open:-.45*ch)}
      else if(a.k==='railrush'){h.spine.rotation.x=.6;h.arms[1].rotation.set(-1.35,0,.25);h.arms[0].rotation.set(.7,0,-.3)}
      else{const sw=Math.sin(Math.PI*clamp(a.t/a.len));h.arms[1].rotation.set(-.58-sw*1.05,0,.18);h.arms[0].rotation.set(-.78+sw*.55,0,-.18)}
    }
  }
  else if(b.ki||b.bram||b.sable){const s=a?{k:a.k==='shadowstep'?'step':a.k,t:a.t,n:a.n,end:a.end,clock:t}:{k:'idle',moving,clock:t};if(a)h.neck.rotation.set(0,0,0),h.hips.rotation.set(0,0,0),h.spine.rotation.set(0,0,0);if(b.ki)kiPose(b.ch,s,b.cls);else (b.bram?bramPose:sablePose)(b.ch,s)}
  /* the same cross-fades as your hero */
  const st=roll?'roll':hurt?'hurt':aim?'aim':a?'atk':moving?'move':b.sword&&fight?'guard':'idle',J=b.J,X=b.X;
  if(aim){const at=a&&a.k!=='rally'?a:null,d=!at?.25:at.t<at.at?.25+.75*ease(at.t/at.at):.25*(1-seg(at.t,at.at,at.at+.15));brAim(b,d,at&&at.k==='ult'?.75*ease(clamp(at.t/.3))*(1-seg(at.t,at.at+.1,at.len)):0)}
  const snap=()=>{const o=[];for(const j of J)o.push(j.rotation.x,j.rotation.y,j.rotation.z);o.push(h.hips.position.y,h.spine.scale.x,h.spine.scale.y,h.spine.scale.z,h.air.position.y);return o};
  if(X.st!==st){const d=(st==='roll'||X.st==='roll')&&b.cls!=='koa'||st==='hurt'?0:st==='aim'||X.st==='aim'?.22:st==='atk'?.06:.12;X.from=d&&X.shown?X.shown:null;X.d=d;X.t=0;X.st=st}
  if(X.from){X.t+=raw;const k=ease(clamp(X.t/X.d)),c=snap(),f=X.from,m=i=>f[i]+(c[i]-f[i])*k;let i=0;for(const j of J){j.rotation.set(m(i),m(i+1),m(i+2));i+=3}h.hips.position.y=m(i);h.spine.scale.set(m(i+1),m(i+2),m(i+3));h.air.position.y=m(i+4);if(k>=1)X.from=null}
  X.shown=snap();
  /* hit reaction: squash springs back, a short shake across the screen */
  b.shakeT=Math.max(0,b.shakeT-raw);const s=Math.sin(b.shakeT*85)*.12*b.shakeT/.22;b.ch.g.position.set(s*Math.cos(YAW),0,-s*Math.sin(YAW));b.ch.g.scale.lerp(BR_ONE,1-Math.exp(-11*raw));
  b.ch.g.rotation.y=(roll?b.rollA:b.face)+b.spinY;
  const full=Math.max(b.max,b.hp+b.guard),q=clamp(b.hp/full),g=clamp(b.guard/full);b.bar.quaternion.copy(camera.quaternion);b.bar.visible=!(KA.ult||G.starCine||kitCine()||BR.fin||DUEL.on&&DUEL.foe===b);b.tag.visible=!!b.isPeer||Math.hypot(b.x-P.x,b.z-P.z)<9;b.fill.scale.x=Math.max(.001,1.68*q);b.fill.position.x=-.84*(1-q);
  b.shield.visible=g>.01;b.shield.scale.x=1.68*g;const l=Math.min(q,1-g);b.shield.position.x=-.84+1.68*(l+g/2)}
const BR_READY={...GUARD,sx:.06,hd:.06,k0:.25,k1:.25,l0:-.12,l1:.12,bx:-.35,bz:-.3,fx:-.6};

/* ---- the match's last hit, yours or theirs: the story finisher (js/finisher.js, impact frames) on a frozen moment, filmed from the side ---- */
function brFinish(u,by,done){ // u: who falls ({x,z,T}), by: who did it
  const run=G.runId,hold=FIN.hold[FIN.v]||.8,t0=performance.now(),R=9.5,d=by?Math.hypot(by.x-u.x,by.z-u.z):99,k=d<9?by:null,cx=k?u.x+(k.x-u.x)*.4:u.x,cz=k?u.z+(k.z-u.z)*.4:u.z,side=k?Math.atan2(u.x-k.x,u.z-k.z)+Math.PI/2:YAW;
  /* the clearest of sixteen angles, side on if possible. Bushes count with a margin: their leaves hang over */
  let a=side,best=1e9;for(let n=0;n<16;n++){const q=side+n*Math.PI/8;let c=.35*Math.abs(Math.cos(q-side))*-1+.35;for(let i=1;i<=8;i++){const x=cx+Math.sin(q)*R*i/8,z=cz+Math.cos(q)*R*i/8,m=1.1+i*.08;if(brInWall(x,z,.7)||BR_BUSH.some(b=>!b.sail&&Math.abs(x-b.x)<b.hw+m&&Math.abs(z-b.z)<b.hd+m))c+=1.6-i*.12}if(c<best){best=c;a=q}}
  document.body.classList.add('brFin');for(const b of BR.bots)b.bar.visible=false;$('toast').getAnimations().forEach(o=>o.cancel());
  BR.fin={u,t0,t1:0,cx,cz,a,high:best>1,r:R+(k?d*.4:0)};
  P.inv=99;hitStop=Math.max(hitStop,hold);shake=Math.max(shake,.25);sfx('slam');finStart(u);
  (function wait(){if(G.runId!==run||!BR.on){finClear();return}
    if(G.paused||performance.now()-t0<hold*1000){requestAnimationFrame(wait);return}
    BR.fin.t1=performance.now();$('flash').animate([{opacity:.28},{opacity:0}],{duration:500});ringFx(u.x,u.z,0xffffff,.4,5,.7,.9);shake=Math.max(shake,.6);G.slowmo=Math.max(G.slowmo||0,1.5);done();finHit(u)})()}
/* true = the last rival standing is about to fall: hold the moment first */
function royaleLast(e){
  if(!BR.on||!e.isBot||e.finHeld||BR.fin||BR.over||!P.alive||brLeft().length!==1||e.ally)return false;
  e.finHeld=true;e.hp=0;e.state='dead';e.g.visible=true;e.bar.visible=false;e.ch.g.position.set(0,0,0);brWhite(e,1);finT(()=>brWhite(e,0),.12);
  brFinish(e,BR.me,()=>killEnemy(e,!(e.hitBy&&e.hitBy.isMe)));return true}
{const _wc=winCam;winCam=function(LK){
  const f=BR.on&&BR.fin;if(!f){_wc(LK);return}const now=performance.now(),i=ease(clamp((now-f.t0)/400)),o=f.t1?ease(clamp((now-f.t1-1000)/900)):0,w=i*(1-o),q=f.a+(now-f.t0)/1000*.12;
  camera.position.lerp(new THREE.Vector3(f.cx+Math.sin(q)*f.r,f.high?6.5:3.4,f.cz+Math.cos(q)*f.r),w);LK.lerp(new THREE.Vector3(f.cx,1.4,f.cz),w)}}
