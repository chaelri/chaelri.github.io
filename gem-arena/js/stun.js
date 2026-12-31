'use strict';
/* ================= stunned, the same for everybody =================
   Whoever cannot act sways on loose knees with their head rolling, three stars going round it and the word over them.
   Rivals carry it in e.stun, you in BR.stunT (js/royale-kits.js brStunned). Roots and grabs are not stuns: those keep their own look.
   dazePose bends the pose that was already drawn this frame, so it eases in and out of anything. bump: a small hop when something knocks you up. */
const DZ={min:.2,bump:.32,views:[],star:null,mat:null,tex:null,up:new THREE.Vector3()};
const dzMe=()=>G.mode==='royale'&&BR.on&&P.alive&&!BR.over&&BR.stunT>0;
/* a hold that refreshes a tenth of a second at a time (a grab, a lift) never counts; once shown it stays until it runs out */
function dzOn(e){
  if(e.isMe)return e.dzOn=dzMe()&&!brHeldBy(BR.me);
  if(e.state==='dead'||e.state==='spawn'||e.isBox||e.isRock||e.finHeld||!(e.hp>0)||e.pose||e.rollT>0||e.isBot&&brHeldBy(e))return e.dzOn=false;
  const s=e.stun||0;return e.dzOn=s>DZ.min||!!e.dzOn&&s>0||!!e.net&&!!(e.fl&16)}
const dzBump=e=>{if(e)e.bump=DZ.bump};
function dazePose(e,h,raw,on){
  const p=h.parts;if(on&&!(e.dzW>0))e.dzT=0;e.dzW=clamp((e.dzW||0)+(on?raw/.1:-raw/.2));
  if(e.dzW>0){
    const t=e.dzT+=raw,k=ease(e.dzW),s=Math.sin(t*5.4),c=Math.cos(t*5.4),to=(o,x,y,z)=>{const r=o.rotation;r.set(r.x+(x-r.x)*k,r.y+(y-r.y)*k,r.z+(z-r.z)*k)};
    to(p.arms[0],-.16+.14*c,0,-.3-.1*s);to(p.arms[1],-.16-.14*c,0,.3-.1*s);to(p.elbows[0],-.3,0,0);to(p.elbows[1],-.3,0,0);
    to(p.legs[0],-.34,0,-.2);to(p.legs[1],-.1,0,.22);to(p.knees[0],.56,0,0);to(p.knees[1],.4,0,0);
    to(p.hips,0,0,-.13*s);to(p.spine,.26+.12*c,.1*s,.2*s);to(p.neck,.16+.3*c,.12*s,.4*s);
    p.hips.position.y+=((h.hip0||HIPY)-.13-p.hips.position.y)*k}
  if(e.bump>0){e.bump-=raw;const q=clamp(1-e.bump/DZ.bump),y=Math.sin(Math.PI*q);p.air.position.y+=.95*y;p.spine.rotation.x-=.4*y;for(const a of p.arms)a.rotation.z+=a.userData.s*.9*y}}
/* yours: after every hero has set its own pose. An attack that was already going finishes first */
function dazeHero(raw){const m=BR.me;if(!m||G.mode!=='royale')return;const act=P.atkT>=0||P.roll>0||P.mv||P.xT>0||P.dashT>0||P.whirlT>0||P.quakeT>0||P.stormT>0||P.novaT>0||SOL.action||VY.cine||RK.cine||RK.dash||KA.ult||kitBusy();dazePose(m,hero,raw,dzOn(m)&&!act)}
{const d=brDraw;brDraw=function(b,raw,moving){d(b,raw,moving);dazePose(b,b.ch,raw,dzOn(b))}}

/* ---- the stars and the word ---- */
function dzView(){
  if(!DZ.star){const s=new THREE.Shape();for(let i=0;i<10;i++){const a=i*Math.PI/5,r=i%2?.44:1;i?s.lineTo(Math.sin(a)*r,Math.cos(a)*r):s.moveTo(0,1)}
    DZ.star=new THREE.ExtrudeGeometry(s,{depth:.3,bevelEnabled:false});DZ.star.translate(0,0,-.15);DZ.mat=new THREE.MeshBasicMaterial({color:0xffd84d,toneMapped:false});DZ.tex=brTag('stunned','#ffe278')}
  const g=new THREE.Group(),stars=[0,1,2].map(()=>kPart(g,DZ.star,DZ.mat,[0,0,0],[0,0,0],[.2,.2,.2],.06)),
    word=new THREE.Mesh(brPlaneG,new THREE.MeshBasicMaterial({map:DZ.tex,transparent:true,depthTest:false,depthWrite:false,toneMapped:false}));word.renderOrder=11;g.add(word);scene.add(g);
  return{g,stars,word,e:null,t:0,w:0}}
function dzShow(raw){
  const V=DZ.views,play=!G.title&&(G.mode!=='royale'||BR.on);
  for(const v of V)v.keep=false;
  const want=e=>{let v=V.find(v=>v.e===e)||V.find(v=>!v.e);if(!v)V.push(v=dzView());if(v.e!==e){v.e=e;v.t=v.w=0}v.keep=true};
  if(play){if(G.mode==='royale'&&BR.me&&dzOn(BR.me))want(BR.me);for(const e of enemies)if((e.isMe||e.g&&e.g.visible)&&dzOn(e)&&!(e.isBot&&BR.fin))want(e)}
  for(const v of V){const e=v.e;if(!e)continue;v.w=play?clamp(v.w+(v.keep?raw/.12:-raw/.14)):0;if(!(v.w>0)){v.e=null;v.g.visible=false;continue}
    v.t+=raw;const hero=e.isMe||e.isBot,tall=(e.isMe?G.cls:e.cls)==='kiln',top=hero?tall?3.25:2.7:(e.T.size||1)*1.3+.35,y=(e.isMe?P.hopY:e.hopY)||0,k=easeOut(v.w),pop=k*(1+.35*Math.sin(Math.PI*clamp(v.t/.22))),r=hero?.7:.45+.3*(e.T.size||1),big=e.T?.boss?1.8:1;
    v.g.visible=true;v.g.position.set(e.x,y,e.z);
    v.stars.forEach((m,i)=>{const a=v.t*5.2+i*2.094;m.position.set(Math.sin(a)*r,top+.09*Math.sin(v.t*7+i*2),Math.cos(a)*r);m.quaternion.copy(camera.quaternion);m.rotateZ(v.t*3+i);m.scale.setScalar(Math.max(.001,.21*pop*big))});
    v.word.quaternion.copy(camera.quaternion);v.word.position.set(0,e.isBot?tall?4:3.35:top+.3,0).addScaledVector(DZ.up.set(0,1,0).applyQuaternion(camera.quaternion),e.isBot?e.tag.visible?1.2:.6:.55*big);v.word.scale.set(5.6*pop*big,.84*pop*big,1);v.word.material.opacity=k}}
{const s=statusFx;statusFx=function(t,raw){const r=s.apply(this,arguments);dzShow(raw);return r}}
