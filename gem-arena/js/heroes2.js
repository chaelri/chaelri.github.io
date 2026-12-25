'use strict';
/* ================= Bram and Sable: what they look like and how they stand =================
   Bram, the tank: sapphire mountain ram, curled horns, tower shield, gem maul.   Sable, the assassin: obsidian hood, crimson scarf tails, twin moon daggers.
   One pose function per hero, shared by your own hero, the rivals and the hero picker, so a move looks the same everywhere.
   KIT is the list of heroes that bring their own moves; js/bram.js and js/sable.js fill it in and the shared game code asks it (kitOn). */
const KIT={};
const kitOn=()=>{const k=KIT[G.cls];return k&&k.active()?k:null};
const bareHero=c=>c==='support'||c==='veya'||c==='rook'||!!KIT[c]; /* no sword and no bow */

/* ---- one role each: the badge on the hero screen and what the filter goes by ---- */
const ROLES={
  tank:{name:'tank',c:['#dbe8ff','#9dbcff','#5c86f5','#2f55c9','#182f7d'],i:'<path d="M12 3.2 19 5.6V11.6C19 16 16.2 19.2 12 21 7.8 19.2 5 16 5 11.6V5.6Z"/><path class="cut" d="M12 7.4V16.8M8.4 10.8H15.6"/>'},
  fighter:{name:'fighter',c:['#ffe0ea','#ffadc8','#f36a9a','#c92a63','#7d1440'],i:'<path d="M20.4 3.6 19.6 8 11.4 16.2 7.8 12.6 16 4.4Z"/><path d="M5.6 12.4 11.6 18.4 10 20 7.8 17.8 5.4 20.2 3.8 18.6 6.2 16.2 4 14Z"/>'},
  assassin:{name:'assassin',c:['#efeaf8','#b7a9dc','#7d6ba8','#4b3d70','#241a3c'],i:'<path d="M12 1.8 15.2 7.4 13.6 14H10.4L8.8 7.4Z"/><path d="M6.6 14.6H17.4V16.8H13.4V20.2L12 22 10.6 20.2V16.8H6.6Z"/>'},
  marksman:{name:'marksman',c:['#dcfaff','#8fe6f4','#35bfd6','#0b8099','#07495a'],i:'<path d="M12 4A8 8 0 1 0 12 20 8 8 0 0 0 12 4ZM12 6.8A5.2 5.2 0 1 1 12 17.2 5.2 5.2 0 0 1 12 6.8Z" fill-rule="evenodd"/><path d="M12 9.4 14.6 12 12 14.6 9.4 12ZM11 1.6H13V6H11ZM11 18H13V22.4H11ZM1.6 11H6V13H1.6ZM18 11H22.4V13H18Z"/>'},
  controller:{name:'controller',c:['#fff1cc','#ffd873','#f3a92f','#b96a0b','#6b3506'],i:'<path d="M12 2.6 14 9.2 20.2 6.6 16 12 20.2 17.4 14 14.8 12 21.4 10 14.8 3.8 17.4 8 12 3.8 6.6 10 9.2Z"/>'},
  support:{name:'support',c:['#efe6ff','#cdb6ff','#9a78ef','#6240bd','#372076'],i:'<path d="M12 21C6.4 16.8 3.6 13.6 3.6 9.8A4.4 4.4 0 0 1 12 7.8 4.4 4.4 0 0 1 20.4 9.8C20.4 13.6 17.6 16.8 12 21Z"/><path class="cut" d="M12 9.8V16M8.9 12.9H15.1"/>'},
};
const ROLE_OF={sword:'fighter',bow:'marksman',support:'support',veya:'controller',rook:'controller',bram:'tank',sable:'assassin',koa:'fighter',iris:'marksman',kiln:'tank',vex:'assassin',lumi:'support'};
/* a cut gem in the role's colour with its sign on top: lit from the upper left like every other gem here */
const roleGem=r=>{const{c,i}=ROLES[r];return`<svg class="rgem" viewBox="0 0 40 40" aria-hidden="true"><path d="M20 1 36.5 10.5V29.5L20 39 3.5 29.5V10.5Z" fill="#1c1315"/><path d="M20 3.4 34.4 11.7 20 20Z" fill="${c[2]}"/><path d="M5.6 11.7 20 3.4V20Z" fill="${c[1]}"/><path d="M5.6 11.7 20 20 5.6 28.3Z" fill="${c[2]}"/><path d="M34.4 11.7V28.3L20 20Z" fill="${c[3]}"/><path d="M5.6 28.3 20 20V36.6Z" fill="${c[3]}"/><path d="M20 20 34.4 28.3 20 36.6Z" fill="${c[4]}"/><path d="M20 6.6 31.6 13.3V26.7L20 33.4 8.4 26.7V13.3Z" fill="${c[3]}"/><path d="M6.8 12.1 15.6 7 12.4 11.2 7 14.4Z" fill="#fff" opacity=".7"/><g transform="translate(8 8)" fill="#fff">${i}</g></svg>`};

/* ================= models ================= */
const H2={};
function h2Geo(){return H2.shard?H2:Object.assign(H2,{shard:new THREE.OctahedronGeometry(1),box:new THREE.BoxGeometry(1,1,1),drum:new THREE.CylinderGeometry(1,1,1,8),
  kite:gemGeo([[0,-.92],[.3,-.62],[.52,-.1],[.56,.42],[.44,.72],[0,.84]],6),block:gemGeo([[0,-.5],[.3,-.46],[.4,-.3],[.4,.3],[.3,.46],[0,.5]],6)})}

/* ---- bram: twice as wide as anyone else ---- */
function dressBram(h){if(h.hip0==null)h.hip0=h.parts.hips.position.y;
  const list=[],{neck,spine,hips,arms,legs,elbows}=h.parts,g=h2Geo(),
    slate=hlM('#8ba0d8','#26305e',.95),deep=hlM('#4c5c9c','#141a3c',.85),gold=hlM('#ffd76e','#96590c',1.15),sap=hlM('#7fb0ff','#1b3fc0',1.35),horn=hlM('#fff0cf','#9a7140',.9),fur=hlM('#fbf4e6','#9c8a72',.5),dark=hlM('#242c50','#070a18',.5),skin=hlM('#9fb8ff','#2a3f9e',.7),cape=hlM('#3355c4','#111d55',.18);
  const put=(p,ge,m,a,r,s,ink)=>hlPut(list,p,ge,m,a,r,s,ink);
  /* helm: a low dome, a gold brow, a T slit with light behind it */
  put(neck,gemGeo([[0,-.1],[.52,-.08],[.6,.16],[.62,.46],[.54,.74],[.32,.92],[0,.98]],10),slate);
  put(neck,gemGeo([[.6,.5],[.66,.54],[.65,.64],[.58,.68]],10),gold,[0,0,0],[0,0,0],[1,1,1],0);
  put(neck,g.box,dark,[0,.40,.55],[0,0,0],[.72,.16,.14],0);put(neck,g.box,dark,[0,.18,.55],[0,0,0],[.16,.46,.14],0);
  for(const s of[-1,1])put(neck,g.box,sap,[s*.2,.41,.61],[0,0,-s*.12],[.2,.07,.06],0);
  put(neck,g.shard,sap,[0,.74,.52],[-.35,0,0],[.13,.2,.09],.05);
  /* the ram: seven shrinking stones along each curl */
  for(const s of[-1,1])for(let i=0;i<8;i++){const a=-.75+i*.62,r=.37-.017*i,w=.215-.019*i;
    put(neck,g.shard,horn,[s*(.8+r*Math.sin(a)),.52+r*Math.cos(a),-.1+.055*i],[0,0,s*(-a-Math.PI/2)],[w,w*1.3,w],.07)}
  /* barrel chest, belt, a stone at the heart */
  put(spine,gemGeo([[.54,.34],[.68,.76],[.52,1.03],[0,1.12]],10),slate,[0,-.005,0],[0,0,0],[1.14,.9,1.12]);
  put(spine,gemGeo([[0,0],[.13,.08],[.16,.2],[.1,.34],[0,.4]],6),sap,[0,.46,.68],[.1,0,0],[1.25,1,.7],.06);
  for(const s of[-1,1])put(spine,g.box,gold,[s*.3,.72,.62],[0,s*.4,s*.7],[.36,.08,.1],.045);
  put(spine,gemGeo([[0,0],[.5,0],[.56,.06],[.54,.15],[0,.16]],10),gold,[0,.06,0]);
  put(spine,g.shard,sap,[0,.14,.56],[0,0,0],[.16,.16,.1],.05);
  for(let i=0;i<9;i++){const a=(i-4)*.5+Math.PI;put(spine,g.shard,fur,[Math.sin(a)*.5,.98-.03*Math.abs(i-4),Math.cos(a)*.46-.04],[-.3,a,0],[.2,.2,.24],.06)}
  for(let i=0;i<7;i++){const a=(i-3)*.72;put(hips,g.box,i%2?slate:deep,[Math.sin(a)*.5,-.08,Math.cos(a)*.48],[-.16*Math.cos(a),a,.16*Math.sin(a)],[.3,.42,.08],.06)}
  hlCloth(list,spine,{at:[0,.84,-.6],w0:.92,w1:1.42,len:1.02,rows:5,cols:4,mat:cape,wave:.09,back:.18,lift:.72,off:.2,cut:u=>-.07*Math.abs(u),ink:.075});
  for(const a of arms){const e=a.userData.lower,L=a.userData.lowerLen,s=a.userData.s;
    hlArm(list,a,skin,deep);
    put(a,gemGeo([[.42,0],[.52,.1],[.46,.28],[.24,.42],[0,.46]],8),slate,[s*.05,-.06,0],[0,0,-s*.2],[.96,.92,.96],.085);
    put(a,gemGeo([[.45,0],[.55,.04],[.54,.09],[.46,.12]],8),gold,[s*.05,-.08,0],[0,0,-s*.2],[.96,.92,.96],0);
    put(a,g.shard,horn,[s*.36,.26,0],[0,0,-s*.7],[.12,.26,.12],.06);
    put(e,gemGeo([[0,0],[.2,.01],[.27,.18],[.25,.27],[0,.28]],8),slate,[0,-L-.02,0],[0,0,0],[1,1.12,1],.08);
    put(e,gemGeo([[.25,0],[.29,.03],[.28,.07],[.24,.09]],8),gold,[0,-L+.24,0],[0,0,0],[1,1,1],0)}
  for(const l of legs){const j=l.userData.lower,lo=l.userData.lowerLen;
    put(j,gemGeo([[0,0],[.25,0],[.32,.07],[.3,.2],[.25,.3],[0,.3]],6),deep,[0,-lo,.05],[0,0,0],[1,1,1.25]);
    put(j,gemGeo([[.3,0],[.35,.04],[.34,.12],[.29,.14]],6),gold,[0,-lo+.22,.02],[0,0,0],[1,1.1,1.1],0)}
  /* the maul (right hand) and the tower shield (left forearm). Both turn on their own joint: see bramPose */
  const maul=hlGroup(elbows[1],[0,HAND+.02,0]);maul.scale.setScalar(.86);
  put(maul,new THREE.CylinderGeometry(.055,.065,1.5,7),hlM('#6b5138','#241509',.4),[0,.42,0],[0,0,0],[1,1,1],.06);
  put(maul,g.shard,gold,[0,-.36,0],[0,0,0],[.12,.16,.12],.05);
  put(maul,g.block,sap,[0,1.24,0],[0,0,Math.PI/2],[1.02,1.12,1.02],.09);
  for(const s of[-1,1]){put(maul,g.drum,gold,[s*.34,1.24,0],[0,0,Math.PI/2],[.44,.12,.44],.05);put(maul,g.shard,slate,[s*.6,1.24,0],[0,0,Math.PI/2],[.22,.2,.22],.05)}
  put(maul,g.box,gold,[0,1.24,0],[0,0,0],[.2,.92,.2],.05);
  const shield=hlGroup(elbows[0],[-.06,-.2,.22]);
  put(shield,g.kite,gold,[0,0,-.01],[0,0,0],[1.34,1.3,.2],.085);
  put(shield,g.kite,sap,[0,.01,.07],[0,0,0],[1.12,1.1,.26],0);
  put(shield,g.kite,slate,[0,.02,.16],[0,0,0],[.66,.7,.2],0);
  put(shield,g.shard,gold,[0,.06,.28],[0,0,0],[.2,.24,.12],.045);
  for(const s of[-1,1])for(let i=0;i<4;i++){const a=.4+i*.8,r=.2;put(shield,g.shard,horn,[s*(.18+r*Math.sin(a)),.2+r*Math.cos(a)-.08,.27],[0,0,-s*(a+Math.PI/2)],[.075-.01*i,.12-.012*i,.06],0)}
  h.parts.maul=maul;h.parts.shield=shield;bramPose(h,{k:'idle',t:0});
  return list}

/* ---- sable: thin, sharp, always leaning in ---- */
function dressSable(h){if(h.hip0==null)h.hip0=h.parts.hips.position.y;
  const list=[],{neck,spine,hips,arms,legs,elbows}=h.parts,g=h2Geo(),
    obs=hlM('#6d6192','#130d20',1.25),ink=hlM('#40365c','#0a0612',1),sil=hlM('#f6f4ff','#74719c',1.35),red=hlM('#ff5d78','#8d0f2c',1.2),hot=hlM('#ff9db0','#ff2347',.6),skin=hlM('#a59bc6','#2a2140',.7),scarf=hlM('#f0365a','#7a0c28',.15),cloak=hlM('#4a3d6e','#130c22',.2);
  const put=(p,ge,m,a,r,s,k)=>hlPut(list,p,ge,m,a,r,s,k);
  /* hood: two swept points, a dark face, two lit eyes, a thin moon on the brow */
  put(neck,gemGeo([[0,-.08],[.5,-.06],[.6,.2],[.62,.48],[.5,.78],[.24,.98],[0,1.04]],9),obs,[0,0,-.03]);
  for(const s of[-1,1]){put(neck,g.shard,obs,[s*.36,.94,-.2],[-.75,0,-s*.42],[.15,.46,.13],.07);put(neck,g.shard,red,[s*.38,.9,-.12],[-.75,0,-s*.42],[.07,.26,.07],0)}
  put(neck,g.shard,obs,[0,.6,-.66],[-1.95,0,0],[.26,.5,.2],.07);
  put(neck,g.box,ink,[0,.36,.5],[0,0,0],[.76,.4,.2],0);
  for(const s of[-1,1])put(neck,g.shard,hot,[s*.19,.4,.6],[0,0,s*.36],[.17,.055,.05],0);
  put(neck,gemGeo([[.4,-.02],[.47,.08],[.44,.24],[.36,.3]],9),red,[0,-.06,.05]);
  put(neck,new THREE.TorusGeometry(.17,.042,4,12,Math.PI*1.25),sil,[0,.78,.5],[-.45,0,Math.PI*.875],[1,1,1],.035);
  /* light armour: crossed straps, a pointed belt, blades of cloth at the hip */
  put(spine,gemGeo([[.46,.36],[.57,.78],[.44,1.0],[0,1.08]],9),obs,[0,0,0],[0,0,0],[1.04,.9,1.04]);
  for(const s of[-1,1])put(spine,g.box,s>0?sil:red,[0,.58,.56],[-.1,0,s*.62],[.78,.075,.06],.035);
  put(spine,g.shard,red,[0,.58,.62],[0,0,0],[.12,.17,.08],.045);
  put(spine,gemGeo([[0,0],[.42,0],[.46,.05],[.44,.11],[0,.12]],9),ink,[0,.1,0]);
  put(spine,g.shard,sil,[0,.15,.47],[0,0,0],[.13,.1,.07],.04);
  for(let i=0;i<6;i++){const a=(i-2.5)*.62+Math.PI;put(hips,g.shard,i%2?obs:ink,[Math.sin(a)*.42,-.06,Math.cos(a)*.4],[.34,a,0],[.17,.42,.08],.06)}
  hlCloth(list,spine,{at:[0,.86,-.46],w0:.7,w1:1.12,len:.78,rows:5,cols:4,mat:cloak,wave:.12,back:.26,lift:.95,off:.13,cut:u=>.22*Math.cos(u*7.5),ink:.07});
  for(const[x,len,sd]of[[-.13,1.5,-1],[.17,1.28,1]])hlCloth(list,spine,{at:[x,.98,-.56],w0:.17,w1:.32,len,rows:8,cols:1,mat:scarf,wave:.17,back:.42,lift:.92,side:sd*1.4,off:.3,cut:u=>.1*u*sd,ink:.065});
  for(const a of arms){const e=a.userData.lower,L=a.userData.lowerLen,s=a.userData.s;
    hlArm(list,a,skin,ink);
    put(a,gemGeo([[.3,0],[.38,.08],[.28,.22],[0,.3]],7),obs,[0,-.02,0],[0,0,-s*.2],[.82,.86,.82],.07);
    put(a,g.shard,sil,[s*.22,.14,0],[0,0,-s*.95],[.07,.24,.1],.05);
    put(e,gemGeo([[0,0],[.14,.01],[.19,.17],[.17,.23],[0,.24]],7),obs,[0,-L+.02,0]);
    put(e,g.shard,red,[s*.15,-.12,-.06],[.5,0,-s*.2],[.045,.22,.09],.04)}
  for(const l of legs){const j=l.userData.lower,lo=l.userData.lowerLen;
    put(j,gemGeo([[0,0],[.17,0],[.23,.05],[.21,.2],[.18,.3],[0,.3]],6),ink,[0,-lo,.05],[0,0,0],[1,1,1.32]);
    put(j,g.shard,sil,[0,-lo+.28,.2],[-.2,0,0],[.07,.15,.06],.04)}
  /* a moon in each fist: five silver stones on a curve, a red heart */
  const daggers=elbows.map((e,i)=>{const s=i?1:-1,d=hlGroup(e,[0,HAND-.02,.04]);
    put(d,new THREE.CylinderGeometry(.045,.05,.36,6),ink,[0,0,0],[Math.PI/2,0,0],[1,1,1],.04);
    put(d,g.shard,red,[0,0,.2],[0,0,0],[.1,.1,.08],.04);
    for(let j=0;j<5;j++){const a=.2+j*.36,r=.56,w=.115*Math.sin(Math.PI*(.24+j*.17));put(d,g.shard,sil,[0,-.56+r*Math.cos(a)+.02,.22+r*Math.sin(a)*1.05],[Math.atan2(Math.cos(a),-Math.sin(a)),0,0],[.05,.19,w+.03],.05)}
    d.rotation.set(0,s*1.05,s*.1);return d});
  h.parts.daggers=daggers;sablePose(h,{k:'idle',t:0});
  return list}

/* ================= poses. s = {k: move, t: seconds in, n: which swing, moving, clock} ================= */
const BM_ULT={raise:.48,slam:.62,total:1.75},SB_ULT={cross:.5,cut:.62,gap:.115,cuts:7,back:1.5,burst:1.64,total:2.35};
const h2Mix=(a,b,k)=>a+(b-a)*k;
function bramPose(h,s){
  const{arms:[aL,aR],elbows:[eL,eR],legs,knees,spine,neck,hips,air,maul,shield}=h.parts,t=s.t||0,c=s.clock||0;
  const stand=()=>{aL.rotation.set(-.42,0,-.2);eL.rotation.set(-.8,0,0);shield.rotation.set(1.18,.12,0);aR.rotation.set(-.3,0,.5);eR.rotation.set(-.5,0,0);maul.rotation.set(.35,0,-.62)};
  const plant=k=>{hips.position.y=h.hip0-.16*k;legs[0].rotation.set(-.42*k,0,-.2*k);legs[1].rotation.set(.3*k,0,.2*k);knees[0].rotation.x=.5*k;knees[1].rotation.x=.34*k};
  stand();air.position.y=0;shield.scale.setScalar(1);
  if(s.k==='idle'){if(s.moving){spine.rotation.x=.2;neck.rotation.x=-.14}else{spine.rotation.x+=.03;aR.rotation.x+=.03*Math.sin(c*2);aL.rotation.x+=.025*Math.sin(c*2+.6)}return}
  if(s.k==='maul'){
    if(s.n===2){ /* overhead, both hands, into the ground */
      const w=easeOut(clamp(t/.26)),d=clamp((t-.28)/.1),r=ease(clamp((t-.52)/.24)),x=h2Mix(-2.95*w,-.72,ease(d)),b=1-r;
      aR.rotation.set(h2Mix(-.3,x,b),0,h2Mix(.5,-.06,b*w));aL.rotation.set(h2Mix(-.42,x*.86,b),0,h2Mix(-.2,.1,b*w));eR.rotation.x=h2Mix(-.5,-.16,b*w);maul.rotation.set(h2Mix(.35,h2Mix(1.7,2.55,ease(d)),b*w),0,-.62*(1-w));
      spine.rotation.x=(-.24*w*(1-d)+.56*ease(d))*b;neck.rotation.x=-.2*d*b;plant(d*b);air.position.y=.34*Math.sin(Math.PI*clamp(t/.38))*w}
    else{ /* flat sweeps, right then left */
      const w=easeOut(clamp(t/.2)),d=ease(clamp((t-.2)/.14)),r=ease(clamp((t-.4)/.2)),q=s.n?-1:1,y=q*h2Mix(-.85*w,.95,d),b=(1-r)*w;
      spine.rotation.y=y*(1-r);hips.rotation.y=y*.3*(1-r);aR.rotation.set(h2Mix(-.3,-1.42,b),0,h2Mix(.5,q*h2Mix(1.05,-.4,d),b));eR.rotation.x=h2Mix(-.5,-.1,b);maul.rotation.set(h2Mix(.35,2.9,b),0,-.62*(1-b));spine.rotation.x=.14*b;plant(.5*b)}
    return}
  if(s.k==='charge'){const k=clamp(t/.1)*(1-clamp((t-.42)/.12));aL.rotation.set(h2Mix(-.42,-1.25,k),0,h2Mix(-.2,.32,k));eL.rotation.x=h2Mix(-.8,-.42,k);shield.rotation.set(h2Mix(1.18,1.1,k),.12*(1-k),0);aR.rotation.set(h2Mix(-.3,.8,k),0,.42);spine.rotation.x=.56*k;neck.rotation.x=-.42*k;return}
  if(s.k==='bulwark'){const k=easeOut(clamp(t/.16)),o=ease(clamp((t-(s.w||1.8))/.16)),b=k*(1-o);if(!s.w)plant(.9*b);
    aL.rotation.set(h2Mix(-.42,-1.3,b)-.5*o,0,h2Mix(-.2,.36,b)-.9*o);eL.rotation.x=h2Mix(-.8,-.28,b);shield.rotation.set(h2Mix(1.18,1.5,b),0,0);shield.scale.setScalar(1+.22*b);aR.rotation.set(-.3-.3*b-1.3*o,0,.32+.9*o);spine.rotation.x=.22*b-.24*o;neck.rotation.x=-.12*b;return}
  if(s.k==='ult'){const U=BM_ULT,up=easeOut(clamp(t/U.raise)),dn=clamp((t-U.raise)/(U.slam-U.raise)),land=clamp((t-U.slam)/.08),rise=ease(clamp((t-U.slam-.68)/.42));
    if(t<U.raise){const sh=Math.sin(t*56)*.025*up;hips.position.y=h.hip0-.18*up;legs[0].rotation.set(-.52*up,0,-.24*up);legs[1].rotation.set(.38*up,0,.24*up);knees[0].rotation.x=.72*up;knees[1].rotation.x=.55*up;spine.rotation.set(-.34*up,-.28*up,sh);neck.rotation.x=.22*up;
      aR.rotation.set(h2Mix(-.3,-3.08,up),0,h2Mix(.5,.12,up));eR.rotation.x=h2Mix(-.5,-.22,up);maul.rotation.set(h2Mix(.35,1.85,up),0,-.62*(1-up));
      aL.rotation.set(h2Mix(-.42,-1.18,up),0,h2Mix(-.2,-.52,up));eL.rotation.x=h2Mix(-.8,-.45,up);shield.rotation.set(h2Mix(1.18,1.5,up),.12*(1-up),0)}
    else if(t<U.slam){const d=ease(dn);air.position.y=.42*Math.sin(Math.PI*dn);hips.position.y=h.hip0-.18-.14*d;legs[0].rotation.set(-.52-.48*d,0,-.24);legs[1].rotation.set(.38+.18*d,0,.24);knees[0].rotation.x=.72+.5*d;knees[1].rotation.x=.55+.45*d;
      spine.rotation.set(h2Mix(-.34,.68,d),h2Mix(-.28,.22,d),0);neck.rotation.x=h2Mix(.22,-.48,d);
      aR.rotation.set(h2Mix(-3.08,-.72,d),0,h2Mix(.12,-.08,d));eR.rotation.x=-.14;maul.rotation.set(h2Mix(1.85,2.72,d),0,0);
      aL.rotation.set(h2Mix(-1.18,-.58,d),0,h2Mix(-.52,-.9,d));eL.rotation.x=-.35;shield.rotation.set(1.45,0,0)}
    else{const b=1-rise;hips.position.y=h.hip0-.32*b;legs[0].rotation.set(-1.0*b,0,-.24*b);legs[1].rotation.set(.56*b,0,.24*b);knees[0].rotation.x=1.22*b;knees[1].rotation.x=1.0*b;spine.rotation.set((.68-.12*land)*b,.22*b,0);neck.rotation.x=-.48*b;
      aR.rotation.set(h2Mix(-.3,-.72,b),0,h2Mix(.5,-.08,b));eR.rotation.x=h2Mix(-.5,-.14,b);maul.rotation.set(h2Mix(.35,2.72,b),0,-.62*rise);
      aL.rotation.set(h2Mix(-.42,-.58,b),0,h2Mix(-.2,-.9,b));eL.rotation.x=h2Mix(-.8,-.35,b);shield.rotation.set(h2Mix(1.18,1.45,b),.12*rise,0)}
    shield.scale.setScalar(1)}
}
function sablePose(h,s){
  const{arms:[aL,aR],elbows:[eL,eR],legs,knees,spine,neck,hips,air}=h.parts,t=s.t||0,c=s.clock||0;air.position.y=0;
  const low=k=>{hips.position.y=h.hip0-.1*k;legs[0].rotation.set(-.42*k,0,-.14*k);legs[1].rotation.set(.26*k,0,.14*k);knees[0].rotation.x=.62*k;knees[1].rotation.x=.42*k};
  aL.rotation.set(-.62,0,-.3);eL.rotation.set(-.95,0,.12);aR.rotation.set(-.5,0,.34);eR.rotation.set(-1.0,0,-.12);
  if(s.k==='idle'){if(s.moving){spine.rotation.x=.5;neck.rotation.x=-.4;aL.rotation.set(.95+.1*Math.sin(c*14),0,-.34);aR.rotation.set(.95-.1*Math.sin(c*14),0,.34);eL.rotation.x=eR.rotation.x=-.22}else{low(1);spine.rotation.set(.2,.16,0);neck.rotation.set(-.14,-.14,0);aR.rotation.x+=.05*Math.sin(c*2.6);aL.rotation.x-=.05*Math.sin(c*2.6)}return}
  if(s.k==='fang'){const q=s.n?-1:1,w=easeOut(clamp(t/.07)),d=ease(clamp((t-.06)/.09)),r=ease(clamp((t-.2)/.14)),b=(1-r)*w,[a,e]=s.n?[aL,eL]:[aR,eR];
    low(1-.5*b);spine.rotation.set(.3,q*h2Mix(-.75,.8,d)*b,0);hips.rotation.y=q*h2Mix(-.2,.3,d)*b;a.rotation.set(h2Mix(-.5,-1.5,b),0,q*h2Mix(.34,h2Mix(1.15,-.55,d),b));e.rotation.x=h2Mix(-1,-.16,b);return}
  if(s.k==='step'){const g=clamp(t/.1),o=ease(clamp((t-.17)/.1)),r=ease(clamp((t-.36)/.16)),b=1-r;low(1);
    spine.rotation.x=(.5*g*(1-o)+.42*o)*b;for(const[a,e,q]of[[aL,eL,-1],[aR,eR,1]]){a.rotation.set(h2Mix(-.5,h2Mix(-2.3,-.9,o),b*g),0,q*h2Mix(.34,h2Mix(.9,-.5,o),b*g));e.rotation.x=h2Mix(-1,-.2,b)}return}
  if(s.k==='veil'){const k=Math.sin(Math.PI*clamp(t/.38));low(1+k);aL.rotation.set(-1.55*k-.3,0,-.62*k-.2);aR.rotation.set(-1.7*k-.3,0,-.62*k+.2);eL.rotation.x=eR.rotation.x=-1.1;spine.rotation.x=.3*k;neck.rotation.x=.25*k;return}
  if(s.k==='ult'){const U=SB_ULT;
    if(t<U.back){const k=easeOut(clamp(t/.26));low(1+.8*k);spine.rotation.x=.12-.2*k;neck.rotation.x=.2*k;aL.rotation.set(-1.5*k,0,.5*k);aR.rotation.set(-1.62*k,0,-.5*k);eL.rotation.x=-1.15;eR.rotation.x=-1.05}
    else{const o=easeOut(clamp((t-U.back)/.1)),r=ease(clamp((t-U.burst-.35)/.3)),b=1-r;hips.position.y=h.hip0-.34*b-.1*r;legs[0].rotation.set(-1.2*b,0,-.14);legs[1].rotation.set(.5*b,0,.14);knees[0].rotation.x=1.4*b;knees[1].rotation.x=1.15*b;spine.rotation.x=.52*b+.2*r;neck.rotation.x=.18*b;
      aL.rotation.set(h2Mix(-.62,.5*o,b),0,h2Mix(-.3,-1.35*o,b));aR.rotation.set(h2Mix(-.5,.5*o,b),0,h2Mix(.34,1.35*o,b));eL.rotation.x=eR.rotation.x=h2Mix(-1,-.1,b)}}
}
