'use strict';
/* ================= royale: arriving =================
   Before every match the camera shows you where you are: two short views of the place with its name, then one long glide down to your own hero,
   ending exactly on the game's own camera while 3, 2, 1 counts. The whole thing is read off BR.hold, the countdown both phones already share,
   so two players always see the same moment. A tap skips the views (alone: the countdown jumps ahead; together: only on your phone). */
const BRI={len:8,view:2.1,glide:3.8,last:0,on:false,skip:false,peerSkip:false,cut:-1,k:0,box:0,el:null,far:300,
  /* from -> to: where the camera is, and what it looks at */
  shots:{
    court:[{p:[[9,3.4,15],[4.5,4.6,17.5]],l:[[-1.5,2.6,0],[0,3,0]]},{p:[[-9.5,5,-8.5],[-7,6.4,-10.5]],l:[[-24,1.6,-24.5],[-20,2,-27]]}],
    forest:[{p:[[-2.2,3,-11.2],[-4.2,4.1,-12.8]],l:[[-9.6,4.5,-27],[-8.8,3.7,-27]]},{p:[[12.4,3.6,17.6],[7.6,5.4,18.8]],l:[[0,3.6,0],[0,3,0]]}],
    bay:[{p:[[11,3.2,13.5],[7.5,4.6,15.5]],l:[[-1,5,-4],[-1,5.6,-6]]},{p:[[10.5,5.4,-9.5],[7.5,7,-11]],l:[[24,2,-24],[22,2.4,-25]]}],
    sands:[{p:[[3,3,23],[6.5,5,24.5]],l:[[0,4.8,0],[0,5,0]]},{p:[[.5,3.6,-26.5],[-1.5,5.4,-20.5]],l:[[-20,4.6,-23],[-20,5,-23]]}],
    fair:[{p:[[9.5,3,18],[12.5,4.8,16.5]],l:[[1,4.4,-2],[2,5,-4]]},{p:[[12.5,4.2,-8.5],[15,6.6,-5]],l:[[3,6,-26],[4,6,-28]]}]},
  a:new THREE.Vector3(),b:new THREE.Vector3(),q:new THREE.Quaternion(),c:new THREE.Vector3(),cq:new THREE.Quaternion(),t:new THREE.Vector3()};
{const st=document.createElement('style');st.textContent=`
#brIn{position:fixed;inset:0;z-index:47;display:none;pointer-events:none;color:#FFF8EC;text-align:center}
#brIn.on,#brIn.wait{display:block}#brIn.tap{pointer-events:auto;cursor:pointer}
#brIn.wait>i,#brIn.wait>div{display:none}
#brIn.wait small{opacity:1!important}
#brIn i{position:absolute;inset:0;background:#1c1315;opacity:0}
#brIn div{position:absolute;left:calc(var(--sa-l,0px) + 24px);right:calc(var(--sa-r,0px) + 24px);bottom:calc(var(--sa-b,0px) + 13%);opacity:0;text-shadow:0 1px 2px rgba(20,14,16,.6),0 3px 24px rgba(20,14,16,.75)}
#brIn h2{margin:0;font:italic 400 99px/1 'Gem Title',Georgia,serif;letter-spacing:-.02em;letter-spacing:-.01em;color:#FFF8EC;white-space:nowrap}
#brIn p{margin:8px 0 0;font:500 24px/1.2 Fredoka,sans-serif}
#brIn small{position:absolute;right:calc(var(--sa-r,0px) + 24px);top:calc(var(--sa-t,0px) + 20px);font:500 15px/1.3 Fredoka,sans-serif;opacity:0;text-shadow:0 1px 3px rgba(20,14,16,.85)}
#brIn small b{color:#f5c76b;font-weight:600}
@container stage (max-height:540px){#brIn h2{font-size:61px}#brIn p{font-size:16px;margin-top:4px}#brIn div{bottom:calc(var(--sa-b,0px) + 10%)}}
@container stage (max-width:600px){#brIn h2{font-size:48px;white-space:normal}#brIn p{font-size:16px}}
body:is(.brIntro,.brBars) :is(#stats,#brMap,#brFeed,#brWarn,#hud,#acts,#roll,#nova,#combo,#brKo,#brPick,#brPlace,#brAuto,#brGear,#brDuel,#brEar,#pz,#snd,#teamSwitch,#joy,#joyHint,#skills,#nums){visibility:hidden!important}`;document.head.append(st);
  const el=BRI.el=document.createElement('div');el.id='brIn';el.innerHTML='<i></i><div><h2></h2><p></p></div><small>tap to skip</small>';$('brPlace').after(el);
  const whisper=()=>{const s=el.children[2],me=(typeof duoName==='string'&&duoName)||'you',it=(typeof duoIt==='function'&&duoIt())||'peer';
    if(!MP.on){s.textContent='tap to skip';return}
    if(BRI.skip&&BRI.peerSkip)s.innerHTML='<b>both</b> skipped';
    else if(BRI.skip)s.innerHTML=`<b>${me}</b> skipped`;
    else if(BRI.peerSkip)s.innerHTML=`<b>${it}</b> skipped · tap to skip`;
    else s.textContent='tap to skip'};
  const bothSkip=()=>{if(BRI.skip&&BRI.peerSkip&&BR.hold>3)BR.hold=3};
  window.briPeerSkip=()=>{if(!BRI.on||BRI.peerSkip)return;BRI.peerSkip=true;whisper();bothSkip()};
  const go=()=>{if(!BRI.on||BRI.skip||BR.hold<=BRI.glide)return;BRI.dip();if(MP.on){BRI.skip=true;whisper();netSend({K:1});bothSkip()}else BR.hold=BRI.glide};
  el.addEventListener('pointerdown',e=>{e.preventDefault();e.stopPropagation();go()});addEventListener('keydown',e=>{if(BRI.on&&(e.code==='Space'||e.code==='Enter'))go()});
  BRI.dip=()=>el.children[0].animate([{opacity:.9},{opacity:0}],{duration:420,easing:'ease-out'});
  BRI.start=()=>{const[,d,s]=el.children;if(!BRI.on)BRI.nb=sun.shadow.normalBias;BRI.on=true;BRI.skip=false;BRI.peerSkip=false;BRI.cut=-1;d.children[0].textContent=BR_MAP.name;d.children[1].textContent=BR_MAP.at;whisper();for(const o of[d,s])o.getAnimations().forEach(a=>a.cancel());
    d.animate([{opacity:0,transform:'translateY(16px)'},{opacity:1,transform:'none'}],{duration:900,delay:350,fill:'both',easing:'cubic-bezier(.2,.7,.2,1)'});s.animate([{opacity:0},{opacity:.85}],{duration:400,delay:900,fill:'both'})};
  BRI.box_=b=>{if(BRI.box===b)return;BRI.box=b;const c=sun.shadow.camera;c.left=c.bottom=-b;c.right=c.top=b;c.updateProjectionMatrix()};
  BRI.end=()=>{BRI.on=false;if(BRI.nb&&BRG.on)sun.shadow.normalBias=BRI.nb;if(BRM.curtain)BRM.curtain.visible=true;el.classList.remove('on','tap','wait');document.body.classList.remove('brIntro');if(BRI.box&&BRG.on)BRI.box_(22);BRI.box=0;if(camera.far!==BRI.far){camera.far=BRI.far;camera.updateProjectionMatrix()}}}
/* runs last in camStep: what it finds in the camera is where the game would put it, and that is where the glide ends */
function brIntroCam(dt){
  const want=BR.on&&!BR.over&&!G.title&&BR.hold>0&&!(typeof PRAC!=='undefined'&&PRAC.on);
  if(want&&BR.hold>BRI.last+.5)BRI.start();BRI.last=want?BR.hold:0;
  if(!want||!BRI.on||BRI.skip){if(BRI.box||document.body.classList.contains('brIntro')||BRI.el.classList.contains('on')||BRI.el.classList.contains('wait'))BRI.end();if(want&&BRI.skip){BRI.on=true;if(MP.on)BRI.el.classList.add('wait')}return false}
  const h=BR.hold,e=Math.max(0,BRI.len-h),k=ease(clamp((BRI.glide-h)/2.5)),gl=h<=BRI.glide,cut=gl?2:Math.min(1,Math.floor(e/BRI.view)),cl=BRI.el.classList;
  if(BRI.cut!==cut){if(BRI.cut>=0&&(!gl||BRI.cut<2))BRI.dip();BRI.cut=cut;if(gl)for(const o of[...BRI.el.children].slice(1))o.animate([{opacity:getComputedStyle(o).opacity},{opacity:0}],{duration:500,fill:'both',easing:'ease-in'})}
  cl.add('on');cl.toggle('tap',!gl);document.body.classList.toggle('brIntro',h>3);
  if(k>=1){BRI.end();return false}
  BRU.uBrS.value.z+=(1-k)*200;if(camera.far!==700){camera.far=700;camera.updateProjectionMatrix()} /* no zone and no pick-ups in the picture, and all of the sky */
  {const c=BRM.curtain,R=BR.storm.r+(1-k)*200;c.visible=gl;c.scale.set(R,4.2,R);c.material.uniforms.uR.value=R} /* the zone wall slides in from outside during the glide */
  sun.shadow.normalBias=gl?BRI.nb:.22; /* seen from down here the far rocks would show stripes */
  if(!gl){for(const o of BR.loot)o.g.visible=false;for(const o of enemies)if(o.bar)o.bar.visible=false;for(const o of BR.bots)if(o.bar)o.bar.visible=o.tag.visible=o.shield.visible=false;const s=BRI.shots[BR_MAP.id][cut],u=clamp((e-cut*BRI.view)/BRI.view),v=u*.85+.15*ease(u);camera.position.fromArray(s.p[0]).lerp(BRI.b.fromArray(s.p[1]),v);BRI.t.fromArray(s.l[0]).lerp(BRI.b.fromArray(s.l[1]),v);camera.lookAt(BRI.t)}
  else{BRI.a.copy(camera.position);BRI.q.copy(camera.quaternion);BRI.t.set(P.x*.4,0,P.z*.4);const D=58,p=.92;camera.position.set(BRI.t.x+Math.sin(YAW)*Math.cos(p)*D,Math.sin(p)*D,BRI.t.z+Math.cos(YAW)*Math.cos(p)*D);camera.lookAt(BRI.t);camera.position.lerp(BRI.a,k);camera.quaternion.slerp(BRI.q,k);BRI.t.set(P.x*(.4+.6*k),0,P.z*(.4+.6*k))}
  /* light and shade follow the view, not the hero */
  BRU.uBrH.value.z=0;BRI.c.copy(camT);camT.set(BRI.t.x,0,BRI.t.z);BRI.box_(gl?k>.97?22:38:26);sun.target.position.copy(camT);sun.position.copy(camT).add(SUN_OFF);brLightFrame(dt);camT.copy(BRI.c);return true}
