'use strict';
/* ================= how each hero waits =================
   Lobby and hero select: nobody waves. Twelve ways to stand, each with a small habit every few seconds.
   Runs after menuPose (js/story.js), which still puts the props where they belong and still plays the move when you tap.
   aL aR arms · eL eR elbows · lL lR legs · kL kR knees · sp spine · nk neck · hp hips · y hips up or down · air off the ground */
const IDQ=new THREE.Quaternion(),IDW=new THREE.Quaternion(),IDX=new THREE.Quaternion(),IDE=new THREE.Euler();
const sn=Math.sin,idBump=(t,every,len,at=0)=>{const q=((t+at)%every)/len;return q<1?sn(Math.PI*q)**1.5:0},idHold=(t,every,len,at=0)=>{const q=(t+at)%every;return q<len?ease(clamp(q/.3))*ease(clamp((len-q)/.3)):0};
/* point a prop at a fixed direction in the hero's own space, whatever the hand is doing */
function idAim(h,o,x,y,z){o.parent.updateWorldMatrix(true,false);o.parent.getWorldQuaternion(IDQ).invert();h.g.getWorldQuaternion(IDW);o.quaternion.copy(IDQ.multiply(IDW).multiply(IDX.setFromEuler(IDE.set(x,y,z))))}
const IDLE={
  /* sword rested diagonally over his right shoulder, proud stance, glances over his shoulder */
  sword(h,t){const g=idHold(t,7,1.8),b=.03*sn(t*1.9);return{aL:[.12,0,-.72],eL:[-.45,0,1.15],aR:[-.85+b,0,.28],eR:[-1.65+b*.5,0,-.15],lL:[-.06,0,-.16],lR:[.06,0,.16],kL:.04,kR:.04,sp:[-.04+b*.4,.12,-.03],nk:[.02-.04*g,-.15+.72*g,.04],hp:[0,-.08,0],y:0,
    after(){sword.visible=true;backSword.visible=false;sword.rotation.set(0,0,0);idAim(h,sword.userData.r,-.78+b*.4,.18,-.22)}}},
  /* hand on her hip, the other shading her eyes while she scans the field */
  bow(h,t){const g=idHold(t,6.4,3.2),b=.03*sn(t*2.1);return{aL:[.18,0,-.92],eL:[-.5,0,1.35],aR:[-.2-2.25*g,0,.3-.22*g],eR:[-.45-.5*g,0,-.1-.5*g],lL:[-.05,0,-.08],lR:[.08,0,.24],kL:0,kR:.1,sp:[.02+.1*g,.16*sn(t*.9)*g,-.07+b],nk:[.04*g,.5*sn(t*1.15)*g,.09],hp:[0,-.1,.09]}},
  /* leaning on the banner like he has all night, other hand on his hip */
  support(h,t){const g=idHold(t,7.5,2.2),b=.025*sn(t*1.5);return{aL:[.12-.3*g,0,-.8+.2*g],eL:[-.4-.7*g,0,1.2-.7*g],lL:[-.02,0,-.06],lR:[-.34,0,.02],kL:0,kR:.5,sp:[.03+b,.06,-.13],nk:[.05-.24*g,-.2+.35*g,.17],hp:[0,-.12,-.07],y:-.02}},
  /* sways, and brings one hand up to look at what is growing in it */
  veya(h,t){const g=idHold(t,6.8,3),s=sn(t*1.3);return{aL:[-.25-.75*g,0,-.4+.3*g],eL:[-.6-.65*g,0,.1],aR:[-.45+.04*s,0,.2],eR:[-.55,0,0],lL:[.05,0,-.05],lR:[-.12,0,.14],kL:0,kR:.24,sp:[.02,.08*s,.09*s],nk:[.02+.26*g,.24*g,-.1*s-.1*g],hp:[0,.1*s,-.09*s],
    after(){idBloom(h,g,t)}}},
  /* cannot stand still: fist into palm, then checks the coils on his gloves */
  rook(h,t){const p=(t%.62)/.62,k=(t%7)<3.7?1:0,hit=Math.max(0,1-p*3.2),w=k?.34*(1-hit):.12,b=Math.abs(sn(t*5.1))*.05;return{aL:[-1.05,0,k?.42:-.1],eL:[-1.15,0,k?.5:.1],aR:[-1.05,0,(k?-.42:.1)+w*1.4],eR:[-1.15-.2*w,0,-(k?.5:.1)],lL:[-.2,0,-.26],lR:[.12,0,.26],kL:.32,kR:.26,sp:[.13,k?.12*w:.25*sn(t*1.6),0],nk:[k?.02:.36,k?0:.4*sn(t*1.6),0],hp:[0,0,0],y:-.09+b}},
  /* shield standing on the floor under his palm, maul over the shoulder. nothing hurries him */
  bram(h,t){const b=.03*sn(t*1.3),g=idHold(t,8,2);return{aL:[-.62,0,-.38],eL:[-.28,0,0],aR:[-.72+b,0,.36],eR:[-1.7,0,-.1],lL:[0,0,-.24],lR:[0,0,.24],kL:0,kR:0,sp:[-.05+b,.05,0],nk:[.03-.05*g,.45*g,.12*g],hp:[0,0,0],y:-.02,
    after(p){idAim(h,p.shield,0,0,0);idAim(h,p.maul,-.62+b,0,-.34)}}},
  /* arms crossed, one hip out. now and then she looks you up and down */
  sable(h,t){const g=idHold(t,6.6,1.8),b=.02*sn(t*1.8);return{aL:[-.62,0,.34],eL:[-1.32,0,1.05],aR:[-.7,0,-.28],eR:[-1.32,0,-1.05],lL:[.02,0,-.02],lR:[-.14,0,.3],kL:0,kR:.18,sp:[-.06+b,.12,.08],nk:[.12*sn(t*2.4)*g+.06,-.26+.3*g,-.1-.1*g],hp:[0,-.14,-.12]}},
  /* boxer: bounces, jabs the air, shakes it off */
  koa(h,t){const q=t%5.2,j=(at)=>{const p=(q-at)/.26;return p>0&&p<1?sn(Math.PI*p):0},a=j(3)+j(3.7),c=j(3.34),b=Math.abs(sn(t*4.6));return{aL:[-.95-.55*a,0,-.12+.1*a],eL:[-1.75+1.6*a,0,.2],aR:[-.85-.65*c,0,.2-.2*c],eR:[-1.85+1.7*c,0,-.2],lL:[-.36,0,-.14],lR:[.3,0,.16],kL:.36+.18*b,kR:.42+.18*b,sp:[.2,.28*(c-a)-.12,0],nk:[-.1,.1,.05*sn(t*2.3)],hp:[0,-.22,0],y:-.14+.05*b,air:.09*b}},
  /* gun over her shoulder, free hand on her hip, one foot tapping */
  iris(h,t){const tap=Math.max(0,sn(t*7.5))*((t%6)<3.4?1:0),g=idHold(t,6,1.6,1.8);return{aL:[.14,0,-.86],eL:[-.45,0,1.3],aR:[-.62,0,.3],eR:[-2.05,0,-.05],lL:[.04,0,-.1],lR:[-.26,0,.2],kL:0,kR:.22+.1*tap,sp:[-.05,-.08,-.06],nk:[.02,.38*g-.1,.1],hp:[0,.12,.09],
    after(p){idAim(h,p.irisGun,-.95,0,-.18)}}},
  /* a furnace breathing: chest up, chest down, then knuckles together */
  kiln(h,t){const br=sn(t*1.7),g=idHold(t,6.5,1.9),k=g*Math.abs(sn(t*6.2));return{aL:[.1-.95*g,0,-.62+.62*g-.05*br],eL:[-.55-.75*g,0,.1+.6*g-.3*k],aR:[.1-.95*g,0,.62-.62*g+.05*br],eR:[-.55-.75*g,0,-.1-.6*g+.3*k],lL:[-.1,0,-.3],lR:[-.1,0,.3],kL:.2,kR:.2,sp:[.16-.08*br,0,.04*sn(t*.85)],nk:[-.06+.05*br,.18*sn(t*.6),0],hp:[0,0,0],y:-.07+.03*br}},
  /* perched: low, wings half open, the head snapping from one thing to the next */
  vex(h,t){const s=Math.floor(t/1.25),r=n=>{const v=sn(n*91.7)*43758.5;return(v-Math.floor(v))*2-1},k=easeOut(clamp((t%1.25)/.12)),ny=r(s-1)+(r(s)-r(s-1))*k,nz=r(s+40)+(r(s+41)-r(s+40))*k,f=idHold(t,7,1);return{aL:[.42-.2*f,0,-.62-.5*f],eL:[-.4,0,0],aR:[.42-.2*f,0,.62+.5*f],eR:[-.4,0,0],lL:[-1.02,0,-.34],lR:[-1.02,0,.34],kL:1.5,kR:1.5,sp:[.5-.12*f,0,0],nk:[-.36,.6*ny,.3*nz],hp:[0,0,0],y:-.34+.03*sn(t*1.8)}},
  /* sits on nothing, ankles tucked, drifting up and down */
  lumi(h,t){const s=sn(t*1.4),g=idHold(t,7,2.4);return{aL:[-.5-.9*g,0,.1-.2*g],eL:[-.9-.5*g,0,.35-.3*g],lL:[-1.25,0,-.12],lR:[-1.08,0,.16],kL:1.35+.08*s,kR:1.15-.08*s,sp:[-.04+.03*s,.1*sn(t*.7),.05*s],nk:[.1+.12*g,.24*g+.12*sn(t*.7),-.08-.1*g],hp:[0,0,0],air:.42+.09*s}}};
/* the flower in Veya's hand: opens while she looks at it */
let idFlower=null;
function idBloom(h,g,t){
  if(!idFlower){idFlower=new THREE.Group();const A=vyAssets();vyFlower(idFlower,0,0,0,.42,.05,false);void A}
  const hand=h.parts.elbows[0];if(idFlower.parent!==hand){hand.add(idFlower);idFlower.position.set(0,-(h.parts.arms[0].userData.lowerLen||.4)-.12,.1)}
  idFlower.visible=g>.02;idFlower.scale.setScalar(Math.max(.01,g));idFlower.rotation.set(Math.PI/2,t*1.4,0)}
function idlePose(c,h,raw,t){
  const f=IDLE[c],p=h.parts;if(!f)return;const w=h.idW=Math.min(1,(h.idW??1)+raw/.32),k=ease(w),q=f(h,t),J=[[p.arms[0],q.aL],[p.arms[1],q.aR],[p.elbows[0],q.eL],[p.elbows[1],q.eR],[p.legs[0],q.lL],[p.legs[1],q.lR],[p.knees[0],[q.kL,0,0]],[p.knees[1],[q.kR,0,0]],[p.spine,q.sp],[p.neck,q.nk],[p.hips,q.hp]];
  for(const[o,r]of J){if(!r)continue;const e=o.rotation;e.set(e.x+(r[0]-e.x)*k,e.y+(r[1]-e.y)*k,e.z+(r[2]-e.z)*k)}
  const y=(h.hip0||HIPY)+(q.y||0);p.hips.position.y+=(y-p.hips.position.y)*k;p.air.position.y+=((q.air||0)-p.air.position.y)*k;if(q.after&&w>.5)q.after(p)}
{
  const base=menuPose;menuPose=function(c,h,acting,raw,t){base.apply(this,arguments);
    if(acting){h.idW=0;if(c==='sword'&&h.idSr){sword.userData.r.quaternion.copy(h.idSr)}if(c==='veya'&&idFlower)idFlower.visible=false;return}
    if(c==='sword'&&!h.idSr)h.idSr=sword.userData.r.quaternion.clone();idlePose(c,h,raw,t)};
  /* off to a match: everything goes back to how the fight wants it */
  const leave=leaveMenus;leaveMenus=function(){for(const[c,h]of PICK_HEROES){if(c==='sword'&&h.idSr)sword.userData.r.quaternion.copy(h.idSr);h.idW=1;const p=h.parts;for(const o of[p.spine,p.neck,p.hips,...p.legs,...p.knees])o.rotation.set(0,0,0)}sword.rotation.set(0,0,0);sword.visible=true;backSword.visible=false;if(idFlower)idFlower.visible=false;return leave.apply(this,arguments)};
}
