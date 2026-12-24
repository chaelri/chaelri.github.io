'use strict';
/* ================= what lives in the hollow wood =================
   Creatures instead of gems: wolves, skeleton swordsmen, spore caps, and two guardians, the bone stag and the treant. They fight by the same rules
   as the gem monsters (js/update.js: lunge, spit, slam), so every warning you have learned still holds; what is new is the body.
   Each is a handful of facet-cut parts drawn with the monsters' own batches. The element shows as one bright accent. No eyes: a skull has hollow sockets. */
Object.assign(TYPES,{
  wolf:{hp:45,speed:3.9,dmg:8,r:.6,size:1.05,N:6,reach:1.8,wind:.42,eye:.6,top:1.45},
  bones:{hp:55,speed:3,dmg:10,r:.58,size:1.05,N:7,reach:1.9,wind:.5,eye:1,top:2.05},
  shroom:{hp:50,speed:2,dmg:9,r:.62,size:1.1,N:8,reach:10,wind:.65,eye:.9,ranged:true,top:1.75},
  stag:{hp:95,speed:2.9,dmg:14,r:.9,size:1.4,N:7,reach:2.2,wind:.6,eye:1,top:3.1},
  treant:{hp:180,speed:1.5,dmg:20,r:1.1,size:1.5,N:8,reach:2.8,wind:.9,eye:1,slam:true,top:3.6}});
const FOE_KIT={}; /* the shapes these bodies are cut from, for the creatures of the other maps (js/map-foes.js) */
{const PI=Math.PI,base={wolf:['#8b93ab','#2f3448'],bones:['#f5ead0','#9c8868'],shroom:['#f1e4cb','#a08a6c'],stag:['#8d7466','#33272b'],treant:['#8b7362','#35292a']};
  for(const el of ELS)for(const k in base)ECOL[el][k]=[...base[k]];
  /* several shapes, one part: every triangle keeps its own facet */
  const join=(...l)=>{const pos=[],fid=[];let id=0;for(const g0 of l){const g=g0.index?g0.toNonIndexed():g0,p=g.attributes.position.array;for(let i=0;i<p.length;i+=9){for(let k=0;k<9;k++)pos.push(p[i+k]);id++;fid.push(id,id,id)}}
    const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('fid',new THREE.Float32BufferAttribute(fid,1));return g};
  const L=(prof,N)=>gemGeo(prof,N),box=(w,h,d,x=0,y=0,z=0)=>new THREE.BoxGeometry(w,h,d).translate(x,y,z),oct=(r,x,y,z,a=1,b=1,c=1)=>new THREE.OctahedronGeometry(r).scale(a,b,c).translate(x,y,z);
  /* a tapered stick from a to b */
  const stick=(ax,ay,az,bx,by,bz,r0,r1,n=5)=>{const v=new THREE.Vector3(bx-ax,by-ay,bz-az),h=v.length();return new THREE.CylinderGeometry(r1,r0,h,n).translate(0,h/2,0).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),v.normalize())).translate(ax,ay,az)};
  const leg=(len,r0,r1,foot=.1)=>join(stick(0,.04,0,0,-len*.5,.05,r0,r1),stick(0,-len*.48,.05,0,-len+.04,-.02,r1,r1*.75),box(foot*1.3,.08,foot*2,0,-len+.04,.04));
  const lay=g=>g.rotateX(PI/2); /* a lathe laid down, nose forward */
  Object.assign(FOE_KIT,{join,L,box,oct,stick,leg,lay});
  const G_={
    wolf:{body:lay(L([[0,-.66],[.19,-.58],[.22,-.2],[.3,.24],[.25,.52],[0,.66]],6)).translate(0,.74,0),
      head:join(lay(L([[0,-.2],[.2,-.12],[.21,.1],[.12,.24],[0,.28]],6)),box(.17,.15,.34,0,-.04,.36),box(.13,.06,.26,0,-.15,.32),stick(-.12,.12,-.04,-.17,.38,-.1,.09,.01,4),stick(.12,.12,-.04,.17,.38,-.1,.09,.01,4)),
      mane:join(stick(0,.16,.44,0,.44,.16,.16,.01,4),stick(0,.2,.2,0,.46,-.1,.15,.01,4),stick(0,.18,-.06,0,.38,-.34,.13,.01,4),stick(-.12,.12,.4,-.3,.3,.14,.12,.01,4),stick(.12,.12,.4,.3,.3,.14,.12,.01,4)),
      leg:leg(.7,.12,.07,.09),tail:join(stick(0,0,0,0,.05,-.34,.07,.13),stick(0,.05,-.32,0,-.06,-.74,.13,.01))},
    bones:{body:join(L([[0,.0],[.13,.03],[.3,.16],[.33,.36],[.2,.52],[0,.56]],7).translate(0,.86,0),stick(0,.62,0,0,.9,0,.07,.07),box(.4,.13,.24,0,.66,0)),
      head:join(new THREE.IcosahedronGeometry(.27,1).scale(.95,.95,1.02).translate(0,.22,0),box(.26,.15,.2,0,.03,.12)),
      sock:join(oct(.09,-.1,.22,.22,1,1.15,.7),oct(.09,.1,.22,.22,1,1.15,.7),oct(.045,0,.11,.27)),
      scarf:join(new THREE.CylinderGeometry(.24,.3,.16,7).translate(0,1.44,0),box(.2,.62,.06,.02,1.12,-.31),box(.16,.4,.06,-.17,1.22,-.3)),
      leg:leg(.68,.075,.055,.09),arm:join(stick(0,0,0,0,-.3,.03,.07,.05),stick(0,-.3,.03,0,-.56,.14,.05,.05),oct(.08,0,-.57,.15)),
      sword:join(box(.06,.07,.98,0,-.57,.72),oct(.09,0,-.57,1.26,.35,.4,1.7),box(.34,.09,.09,0,-.57,.24))},
    shroom:{body:join(L([[0,0],[.3,.05],[.34,.25],[.24,.62],[.2,.9],[0,.95]],8),oct(.16,-.18,.05,.14,1,.6,1.4),oct(.16,.18,.05,.14,1,.6,1.4)),
      cap:L([[0,-.12],[.4,-.1],[.66,.02],[.56,.3],[.3,.52],[0,.6]],8),dots:join(oct(.12,.3,.4,.24,1,.5,1),oct(.14,-.24,.42,.3,1,.5,1),oct(.1,.05,.58,.12,1,.5,1),oct(.12,-.34,.36,-.18,1,.5,1),oct(.12,.28,.42,-.24,1,.5,1),oct(.09,.02,.28,.58,1,1,.6)),
      gill:L([[0,-.03],[.3,-.02],[.42,0],[0,.02]],8),hol:oct(.1,0,.5,.27,1.3,.8,.6)},
    stag:{body:lay(L([[0,-.78],[.22,-.7],[.28,-.3],[.33,.25],[.27,.6],[0,.76]],7)).translate(0,1.08,0),
      neck:join(stick(0,1.2,.5,0,1.72,.82,.24,.15,6)),mane:join(stick(0,1.18,.62,0,.86,.86,.2,.02,5),stick(-.1,1.36,.5,-.22,1.1,.36,.16,.01,4),stick(.1,1.36,.5,.22,1.1,.36,.16,.01,4),stick(0,1.66,.62,0,1.62,.3,.13,.01,4),stick(0,1.45,.48,0,1.42,.12,.14,.01,4)),
      head:join(new THREE.IcosahedronGeometry(.21,1).scale(.9,.9,1).translate(0,.06,0),stick(0,.02,.1,0,-.14,.56,.15,.08,6)),sock:join(oct(.075,-.13,.08,.12,.7,1.1,1),oct(.075,.13,.08,.12,.7,1.1,1),oct(.035,0,-.08,.56)),
      horn:join(...[-1,1].flatMap(q=>[stick(q*.1,.18,-.04,q*.42,.62,-.2,.06,.045,4),stick(q*.42,.62,-.2,q*.5,1.12,-.02,.045,.01,4),stick(q*.24,.38,-.12,q*.26,.72,.14,.04,.01,4),stick(q*.4,.6,-.2,q*.78,.86,-.16,.04,.01,4),stick(q*.46,.86,-.12,q*.74,1.16,-.1,.035,.01,4)])),
      leg:leg(1.02,.13,.065,.11),tail:stick(0,0,0,0,-.2,-.26,.09,.02,4)},
    treant:{body:join(L([[0,.36],[.36,.4],[.5,.7],[.42,1.2],[.5,1.62],[.34,1.86],[0,1.9]],8),stick(-.2,1.75,0,-.42,2.3,-.1,.13,.03),stick(.16,1.75,.05,.5,2.25,.02,.12,.03),stick(0,1.8,-.1,.06,2.42,-.2,.12,.02),stick(-.32,2.05,-.06,-.68,2.24,0,.06,.02,4)),
      moss:join(new THREE.IcosahedronGeometry(.36,0).scale(1.2,.6,1).translate(-.42,2.34,-.1),new THREE.IcosahedronGeometry(.33,0).scale(1.2,.6,1).translate(.5,2.3,.02),new THREE.IcosahedronGeometry(.4,0).scale(1.2,.6,1.1).translate(.05,2.52,-.18),new THREE.IcosahedronGeometry(.26,0).scale(1.2,.5,1).translate(-.7,2.26,0)),
      hol:join(oct(.2,0,1.12,.42,1,1.5,.5)),glow:join(oct(.1,0,1.12,.5,1,1.5,.5)),
      leg:join(stick(0,.1,0,0,-.4,.06,.2,.24,6),stick(0,-.36,.06,0,-.42,.4,.13,.04,4),stick(0,-.36,.06,.24,-.42,.2,.1,.03,4),stick(0,-.36,.06,-.24,-.42,.2,.1,.03,4)),
      arm:join(stick(0,.95,0,0,.5,.14,.17,.14,6),stick(0,.52,.12,0,.02,.3,.14,.22,6),stick(0,.05,.3,.12,-.24,.46,.08,.02,4),stick(0,.05,.3,-.1,-.24,.48,.08,.02,4),stick(0,.05,.3,0,-.28,.3,.08,.02,4))}};
  for(const k in G_)tGeo[k]=G_[k].body;
  const C2=(a,b)=>({cB:new THREE.Color(a),cE:new THREE.Color(b)}),bone=C2('#f5ead0','#9c8868'),dark=C2('#2a2230','#14101a'),steel=C2('#d3dce8','#59657d'),pale=C2('#efe6cf','#b7a688'),fur=C2(...base.wolf),hide=C2(...base.stag),bark=C2(...base.treant);
  const acc={fire:C2('#ff9a52','#b03a14'),water:C2('#6fd2ff','#1d62a8'),nature:C2('#8ff08a','#2a8a4a')};
  Object.assign(FOE_KIT,{C2,acc});
  const _dec=decorate;decorate=function(type,body,T,cols){
    const g=G_[type];if(!g)return _dec.apply(this,arguments);
    const el=ELS.find(k=>ECOL[k][type]===cols)||'nature',A=acc[el],s=T.size,rig={type,legs:[],ph:Math.random()*6,v:0};
    const put=(geo,col,x=0,y=0,z=0,rx=0,ry=0,rz=0)=>{const m=new THREE.Object3D();m.__eg=geo;m.__col=col;m.position.set(x*s,y*s,z*s);m.rotation.set(rx,ry,rz);m.scale.setScalar(s);m.y0=y*s;m.z0=z*s;body.add(m);return m};
    if(type==='wolf'){rig.head=[put(g.head,fur,0,.96,.68,.12)];put(g.mane,A,0,.74,0);rig.tail=put(g.tail,fur,0,.82,-.6,.2);for(const[x,z,p]of[[-.17,.42,0],[.17,.42,PI],[-.15,-.44,PI],[.15,-.44,0]])rig.legs.push([put(g.leg,fur,x,.7,z),p])}
    if(type==='bones'){rig.head=[put(g.head,bone,0,1.52,0),put(g.sock,dark,0,1.52,0)];put(g.scarf,A);for(const[x,p]of[[-.13,0],[.13,PI]])rig.legs.push([put(g.leg,bone,x,.68,0),p]);rig.armL=put(g.arm,bone,-.36,1.34,0,0,0,-.12);rig.armR=[put(g.arm,bone,.36,1.34,0,0,0,.12),put(g.sword,steel,.36,1.34,0,0,0,.12)]}
    if(type==='shroom'){rig.cap=[put(g.cap,A,0,.86,0),put(g.dots,pale,0,.86,0),put(g.gill,pale,0,.78,0)];put(g.hol,dark)}
    if(type==='stag'){put(g.neck,hide);put(g.mane,A);rig.head=[put(g.head,bone,0,1.82,.86),put(g.sock,dark,0,1.82,.86),put(g.horn,bone,0,1.82,.86)];put(g.tail,hide,0,1.2,-.72);for(const[x,z,p]of[[-.18,.5,0],[.18,.5,PI],[-.17,-.52,PI],[.17,-.52,0]])rig.legs.push([put(g.leg,hide,x,1.02,z),p])}
    if(type==='treant'){put(g.moss,A);put(g.hol,dark);put(g.glow,A);for(const[x,p]of[[-.24,0],[.24,PI]])rig.legs.push([put(g.leg,bark,x,.42,0),p]);body.userData.arms=[put(g.arm,bark,-.62,.3,.05,0,0,-.16),put(g.arm,bark,.62,.3,.05,0,0,.16)];rig.arms=body.userData.arms}
    body.userData.rig=rig}}
/* they walk on their own legs: how fast a leg swings is how fast the ground goes by */
function foeRigs(dt){
  for(const e of enemies){const r=e.body.userData.rig;if(!r||!e.g.visible||dt<=0)continue;const s=e.T.size,k=1-Math.exp(-10*dt),far=Math.hypot(e.x-(r.x??e.x),e.z-(r.z??e.z));r.x=e.x;r.z=e.z;
    r.v+=(Math.min(9,far/dt)-r.v)*k;r.ph+=Math.min(far,.6)*(r.type==='wolf'?4.6:r.type==='stag'?2.9:r.type==='treant'?2.6:4.2)/s;const amp=clamp(r.v/2.6)*(r.type==='treant'?.5:.75),wind=e.state==='wind'?clamp(e.t/(e.wl||e.T.wind)):e.smash>.35?clamp((.9-e.smash)/.35):0,go=e.state==='dash'||e.state==='charge'?1:0;r.w=(r.w||0)+(wind-(r.w||0))*(1-Math.exp(-16*dt));r.g=(r.g||0)+(go-(r.g||0))*(1-Math.exp(-18*dt));
    const t=G.time+r.ph*.1;
    for(const[m,p]of r.legs)m.rotation.x=Math.sin(r.ph+p)*amp*(1-r.g)+r.g*(m.z0>0?-1:m.z0<0?1:p?.7:-.7)-r.w*(m.z0>0?.35:m.z0<0?-.3:0);
    if(r.type==='wolf'){for(const h of r.head){h.rotation.x=.12+.06*Math.sin(t*1.6)+.35*r.w-.3*r.g;h.position.y=h.y0-.18*s*r.w}r.tail.rotation.x=.2+.18*Math.sin(t*2.3)+amp*.3+r.g*.4;r.tail.rotation.y=.25*Math.sin(t*3.1+r.ph)}
    else if(r.type==='bones'){for(const h of r.head){h.rotation.y=.14*Math.sin(t*1.3);h.rotation.z=.07*Math.sin(t*1.9)}r.armL.rotation.x=-Math.sin(r.ph)*amp*.8-.1;for(const a of r.armR)a.rotation.x=Math.sin(r.ph)*amp*.4-.25-2.1*r.w*(1-r.g)+.5*r.g}
    else if(r.type==='shroom'){const q=1+.05*Math.sin(t*2.4)+.16*Math.abs(Math.sin(r.ph))*amp-.3*r.w;for(const c of r.cap){c.scale.set(s*(2-q)*.5+s*.5,s*q,s*(2-q)*.5+s*.5);c.position.y=c.y0*(1-.12*r.w)}}
    else if(r.type==='stag')for(const h of r.head){h.rotation.x=.05*Math.sin(t*1.2)+.85*Math.max(r.w,r.g);h.rotation.y=.18*Math.sin(t*.7)*(1-r.w);h.position.y=h.y0-.42*s*Math.max(r.w,r.g);h.position.z=h.z0+.22*s*Math.max(r.w,r.g)}
    else if(r.type==='treant'&&!(e.angry&&e.angry.isMe))r.arms.forEach((a,i)=>{const l=r.w;a.rotation.x=(i?-1:1)*Math.sin(r.ph)*amp*.7-1.7*l;a.position.y=(.3+.6*l)*s});
    else if(r.step)r.step(r,e,{s,t,amp})}}
