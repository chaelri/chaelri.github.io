'use strict';
/* ================= royale: the hollow wood =================
   The other place to fight: the forest past the academy's north wall, at night under a big moon. A river cuts it in two and rings the
   old hollow tree in the middle, so where you cross matters: three bridges to the tree, a stone bridge, a hollow log, stepping stones,
   and a cave behind the falls that only shows itself when you walk up to it. Deep water stops your feet, never your sight or your arrows.
   Six places to go into (hollow tree, falls cave, crypt, witch's hut, a dead dragon's ribs, the log). Same builder as the court (brKit), nothing else shared. */
const FW={N:241,S:350/125,deep:null,riv:null,shal:null,tex:null,anim:[],crows:[],pads:null,skT:-1,skCd:0,potCd:0,potK:0,falls:null,t:0};
const FW_POOL=[-8,-22.4,3.5],FW_POND=[-25,25,5.2],FW_RING=[11.4,1.85]; /* the pool under the falls, the moon pond (both shallow), the water round the tree (radius, half width) */
const FW_RIVER=[[[-8,-21,1.7],[-8.4,-18,2],[-7.2,-14.4,2],[-5.7,-9.9,1.9]],[[3.6,10.8,1.9],[6,15,2],[8,20,2.2],[8.1,25,2.2],[9.8,30,2.1],[9.6,35,2.1],[12,39,2.2],[14.5,44,2.4]]];
/* the tree's three doors, evenly round it. Each has its own bridge dead straight in front: see a bridge, walk on, you are inside */
const FW_DOORS=[30,150,270];
/* dry ways over: x, z, half length, half width, turn */
const FW_CROSS=[[-8.2,-16,3.7,1.85,0],...FW_DOORS.map(d=>{const a=d*Math.PI/180;return[Math.cos(a)*11.4,Math.sin(a)*11.4,3,1.75,-a]}),[8,22,8.2,1.5,0],[9.7,33,3.9,1.6,0]];
const FW_ROOMS=[
  {id:'tree',name:'the hollow tree',x:0,z:0,hw:5.6,hd:5.6,round:true,tint:[1.14,1.04,.86],loot:[[-2.2,-2.5],[2.4,2.5],[-3.4,.9]],guard:['treant',.4,-2.9,'nature']},
  {id:'falls',name:'behind the falls',x:-8,z:-31,hw:7.5,hd:5.5,tint:[.84,1.04,1.2],loot:[[-5.6,-3.8],[5.6,-3.8],[0,-4],[-5.2,3.6]],guard:['stag',0,-.6,'water']},
  {id:'crypt',name:'the crypt',x:25,z:-26,hw:6.5,hd:5,tint:[1,.94,1.16],loot:[[-5,-3.7],[5,-3.6],[4.9,3.2]],guard:['stag',0,1.7,'fire']},
  {id:'hut',name:"the witch's hut",x:-27,z:-19,hw:6,hd:5,tint:[1.18,1,.8],loot:[[-4.6,-3.4],[4.4,-3.5],[-4.6,3.3]],guard:['stag',2.4,1.6,'nature']},
  {id:'bones',name:'the old dragon',x:27,z:9,hw:3.5,hd:8.6,open:true,tint:[1.06,1,.92],loot:[[0,-6],[0,.2],[0,6]],guard:null},
  {id:'log',name:'the hollow log',x:8,z:22,hw:6.6,hd:1.65,thin:true,tint:[1.12,1,.84],loot:[[0,0]],guard:null}];
/* ferns to hide in: beside every road and near every door, never in the water */
const FW_BUSH=[[-13.7,-9.1,3.4,4.4],[12,-12.4,4.4,3.4],[-7.6,15.4,3.4,4.4],[.4,-20.4,4.4,3.4],[-17.9,-26.7,3.2,4.6],[15.4,-30.9,4.6,3.4],[28.8,-17,3.4,4.2],[20.9,7,3.4,4.6],[33.8,22,3.4,5],
  [14.2,27.5,4.4,3.4],[-12.2,38.2,5,3.4],[-32.6,14.4,3.4,5],[-17.6,20.8,4.4,3.2],[-34.2,-8.4,3.4,5],[37.6,37.6,4.6,4.6],[37.6,-37.4,4.6,5],[-36.6,-36.6,5,5],[-36.4,37.5,5,5]];
const FW_PATHS=[
  /* one road round the edge */
  [3.2,[-36,-33],[-22,-32],[-16.6,-30]],[3.2,[.6,-30],[8,-33],[22,-34.6],[34,-34]],[3.2,[-36,-33],[-37,-18],[-36.8,0],[-35.6,16],[-34,33],[-22,35.4],[-8,35],[2,34],[9.7,33],[18,35],[33,36],[36.4,26],[37,8],[36.6,-8],[36,-22],[34,-34]],
  /* three roads to the tree: over a bridge, straight through a door */
  [3.8,[4.8,2.8],[12.6,7.3],[17.2,9.4]],[3.8,[-4.8,2.8],[-12.6,7.3],[-16.6,9]],[3.8,[0,-5.6],[0,-16.4]],
  /* north: hut, falls, crypt */
  [3.4,[-20,-18],[-14,-16.6],[-8,-16],[0,-16.4],[8,-18.4],[17,-23]],
  /* west: hut to moon pond to camp */
  [3.2,[-25,-12.6],[-23,-7],[-18.4,-1],[-16.6,9],[-19.6,15],[-23.6,18.4]],[3.2,[-16.6,9],[-11.4,17],[-8,24],[-7,30],[-8,35]],[3.2,[-9.6,20],[-3,21.4],[1.2,22]],
  /* east: crypt to dragon to log */
  [3.2,[25.6,-19.6],[20.4,-13],[18.6,-5],[20.4,-1],[27,-.8]],[3.2,[18.6,-5],[17.6,2],[17.2,9.4],[18.4,16],[14.8,22]],[3.2,[14.8,22],[21,26.4],[28.6,29.6],[34,34]],[3.2,[26.4,18.4],[23.8,20],[23.6,26.4]]];
/* bounce mushrooms, in pairs, wherever water or a cliff is in your way: step on one and it throws you over. [from, where the other throw lands] */
const FW_PADS=[[.6,15.6,13.9,14.5],[12.2,14.6,-1.2,15.8],[-29.5,-2.7,-29.5,7.7],[-29.5,5.9,-29.5,-4.6],[28.4,-11.1,28.4,-1.2],[28.4,-2.9,28.4,-13]];
/* the dead dragon still breathes: its mouth, the way it faces, how far the fire goes and half how wide */
const FW_SKULL={x:28,z:25.4,a:.25,len:9.5,w:1.75};

/* ---- water: a small field of distances, so every question about it is one lookup ---- */
function fwField(){
  const N=FW.N,S=84/(N-1),D=FW.deep=new Float32Array(N*N),R=FW.riv=new Float32Array(N*N),H=FW.shal=new Float32Array(N*N),px=new Uint8Array(N*N*4),lines=FW_RIVER.map(l=>{
    const c=new THREE.CatmullRomCurve3(l.map(([x,z,w])=>new THREE.Vector3(x,w,z))),p=c.getPoints(26);return p.slice(1).map((b,i)=>[p[i].x,p[i].z,b.x-p[i].x,b.z-p[i].z,p[i].y,b.y-p[i].y])});
  for(let j=0;j<N;j++)for(let i=0;i<N;i++){const x=i*S-42,z=j*S-42,k=j*N+i,wob=.16*Math.sin(x*1.35+z*.6)+.13*Math.sin(z*1.7-x*.9);let d=99;
    for(const l of lines)for(const[ax,az,vx,vz,w,dw]of l){const u=clamp(((x-ax)*vx+(z-az)*vz)/(vx*vx+vz*vz)),q=Math.hypot(x-ax-vx*u,z-az-vz*u)-w-dw*u;if(q<d)d=q}
    d=Math.min(d,Math.abs(Math.hypot(x,z)-FW_RING[0])-FW_RING[1]);
    const pool=Math.hypot(x-FW_POOL[0],z-FW_POOL[1])-FW_POOL[2];d=Math.max(d+wob*.7,.2-pool);
    let c=99;for(const[cx,cz,hw,hd,a]of FW_CROSS){const ca=Math.cos(a),sa=Math.sin(a),dx=x-cx,dz=z-cz,u=Math.abs(dx*ca-dz*sa)-hw,v=Math.abs(dx*sa+dz*ca)-hd;c=Math.min(c,Math.hypot(Math.max(u,0),Math.max(v,0))+Math.min(Math.max(u,v),0))}
    R[k]=d;D[k]=Math.max(d,-c);H[k]=Math.min(pool,Math.hypot(x-FW_POND[0],z-FW_POND[1])-FW_POND[2])+wob;
    px[k*4]=clamp(d/8+.5)*255;px[k*4+1]=clamp(H[k]/8+.5)*255;px[k*4+3]=255}
  const t=FW.tex=new THREE.DataTexture(px,N,N);t.minFilter=t.magFilter=THREE.LinearFilter;t.needsUpdate=true;BRU.uBrF.value=t;
  /* the same water on the little map */
  const cv=document.createElement('canvas');cv.width=cv.height=N;const c=cv.getContext('2d'),im=c.createImageData(N,N);for(let k=0;k<N*N;k++){const deep=R[k]<0,sh=H[k]<0;im.data.set(deep?[86,178,196,235]:sh?[140,214,220,200]:[0,0,0,0],k*4)}c.putImageData(im,0,0);
  const M=v=>(v+42)/S;c.globalCompositeOperation='destination-over';c.strokeStyle='rgba(222,196,152,.5)';c.lineCap=c.lineJoin='round';for(const[w,...l]of FW_PATHS){c.lineWidth=w*.8/S;c.beginPath();new THREE.CatmullRomCurve3(l.map(([x,z])=>new THREE.Vector3(x,0,z)),false,'centripetal').getPoints(l.length*8).forEach((q,i)=>i?c.lineTo(M(q.x),M(q.z)):c.moveTo(M(q.x),M(q.z)));c.stroke()}
  c.globalCompositeOperation='source-over';c.fillStyle='#ff8f7a';for(const[x,z]of FW_PADS){c.beginPath();c.arc(M(x),M(z),1.5/S,0,7);c.fill()}
  c.fillStyle='#cbb892';for(const[x,z,hw,hd,a]of FW_CROSS){c.save();c.translate((x+42)/S,(z+42)/S);c.rotate(-a);c.fillRect(-hw/S,-hd*.72/S,hw*2/S,hd*1.44/S);c.restore()}return cv}
function fwAt(A,x,z){const N=FW.N,k=(N-1)/84,u=clamp((x+42)*k,0,N-1.001),v=clamp((z+42)*k,0,N-1.001),i=u|0,j=v|0,a=u-i,b=v-j,o=j*N+i;return(A[o]*(1-a)+A[o+1]*a)*(1-b)+(A[o+N]*(1-a)+A[o+N+1]*a)*b}
const fwDeep=(x,z)=>fwAt(FW.deep,x,z);
/* the bank holds your feet: slide along it */
function fwPush(o){const d=fwDeep(o.x,o.z);if(d>=.3)return false;const e=.3,gx=fwDeep(o.x+e,o.z)-fwDeep(o.x-e,o.z),gz=fwDeep(o.x,o.z+e)-fwDeep(o.x,o.z-e),L=Math.hypot(gx,gz);if(L<1e-4){o.x+=.2;return true}o.x+=gx/L*(.3-d);o.z+=gz/L*(.3-d);return true}
/* shallow water: a little slower, and it shows where you walk */
function brWade(u){
  if(BR_MAP.id!=='forest'||fwAt(FW.shal,u.x,u.z)>-.1)return 1;
  const m=Math.hypot(u.x-(u.wdX??u.x),u.z-(u.wdZ??u.z));if(m>.9||u.wdX===undefined){u.wdX=u.x;u.wdZ=u.z;if(m>.9&&m<4&&BR.on&&Math.hypot(u.x-P.x,u.z-P.z)<16){const r=ringFx(u.x,u.z,0xffffff,.25,1.15,.6,.5);r.position.y=.08}}return .8}

const FW_WATER_FS=`uniform sampler2D uF;uniform float uSh;
float h2(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1.,0.)),f.x),mix(h2(i+vec2(0.,1.)),h2(i+vec2(1.,1.)),f.x),f.y);}
float cur(vec2 q){return vn(q*vec2(.5,1.7))*.62+vn(q*vec2(1.2,3.4)+7.)*.38;}
/* how far across the stream a point is, and how far down it: the river runs down the map, the pond runs round the tree both ways */
float mid(float z){return z<0.?-8.+2.3*smoothstep(-17.,-10.,z):3.2+4.9*smoothstep(9.,21.,z)+1.6*smoothstep(25.,31.,z)+4.4*smoothstep(35.,44.,z);}
void main(){vec2 p=brW.xz;vec4 f=texture2D(uF,(p+42.)/84.);float d=(mix(f.r,f.g,uSh)-.5)*8.,t=uBrT;
  float n;vec3 c;
  if(uSh<.5){float r=length(p),a=atan(p.y,p.x),k=mod(a-4.19,6.2832),sg=k<3.35?1.:-1.,g=smoothstep(2.5,1.5,abs(r-11.4)),mt=smoothstep(.05,.5,min(abs(k-3.35),min(k,6.2832-k)));
    float n1=cur(vec2(a*11.4-sg*t*1.5,r)),n2=cur(vec2(p.y-t*1.7,p.x-mid(p.y)));n=mix(n2,mix(vn(p*.9+t*.25),n1,mt),g);
    if(d>-.2+.04*sin(p.x*4.+p.y*3.))discard;
    c=mix(vec3(.27,.60,.66),vec3(.12,.33,.47),smoothstep(-.2,-1.6,d));c=mix(c,c*1.45+vec3(.02,.05,.06),smoothstep(.56,.64,n));c+=vec3(.36,.46,.46)*smoothstep(.70,.735,n);}
  else{vec2 q=p*.55;n=vn(q+vec2(t*.13,-t*.1))*.5+vn(q*2.1-vec2(t*.17,t*.12))*.5;c=mix(vec3(.38,.68,.70),vec3(.17,.42,.55),smoothstep(-.1,-2.4,d));c+=vec3(.20,.26,.26)*smoothstep(.035,.0,abs(n-.5))*smoothstep(-.2,-1.,d);
    float w=distance(p,vec2(${FW_POOL[0]}.,-25.2));c=mix(c,vec3(.86,.95,.96),(1.-smoothstep(1.3,3.2,w+n*1.4))*.8);
    float rp=fract(w*.55-t*.7);c+=vec3(.16)*smoothstep(.1,.0,abs(rp-.5))*(1.-smoothstep(2.5,6.,w));}
  float w2=.05*sin(p.x*3.1+t*1.3)+.05*sin(p.y*2.7-t*1.1),e=d+w2;
  c=mix(c,vec3(.84,.94,.94),uSh<.5?smoothstep(-.40,-.30,e)*.7:smoothstep(-.20,-.08,e)*.8);c+=vec3(.12,.16,.16)*smoothstep(.05,.0,abs(e+.72+.12*sin(t*.8)))*(uSh<.5?1.:.6);
  float al=uSh<.5?1.:smoothstep(.06,-.03,e)*mix(.62,.86,smoothstep(0.,-2.,d));if(al<.02)discard;
  gl_FragColor=vec4(brShade(c,1.),al);}`;

function fwBuild(){
  const PI=Math.PI,Y=new THREE.Vector3(0,1,0),H=v=>new THREE.Color().setHex(v,THREE.LinearSRGBColorSpace);
  BR_ROOMS.push(...FW_ROOMS.map(r=>Object.assign(r,{fade:{value:0},roof:null,doors:[]})));
  BR_BUSH.push(...FW_BUSH.map(([x,z,w,d])=>({x,z,hw:w/2,hd:d/2})));
  const pic=fwField();BR_MAP.water={deep:fwDeep,push:fwPush,pic};
  let sd=71;const rnd1=()=>(sd=(sd*16807)%2147483647)/2147483647,rr=(a,b)=>a+(b-a)*rnd1();

  const mats={bark:gemMat('#8d7463','#40322f',.1),barkD:gemMat('#6a564c','#2b2224',.1),wood:gemMat('#a98058','#583b29',.1),woodL:gemMat('#c9a271','#7a573a',.1),pale:gemMat('#ab9f98','#554b51',.1),
    stone:gemMat('#a3b0b8','#4e5a69',.1),stoneD:gemMat('#7f8c98','#3b4655',.1),rock:gemMat('#7d8a97','#364152',.1),rockD:gemMat('#626f7e','#293242',.1),moss:gemMat('#7fa765','#2f5a40',.1),mossD:gemMat('#5c8659','#234538',.1),
    bone:gemMat('#f3e8cf','#a08b70',.1),boneD:gemMat('#d3c3a2','#7f6d58',.1),socket:gemMat('#2c2430','#17121c',0),amber:gemMat('#f6b552','#b05a1e',.1),amberD:gemMat('#dd8a35','#87401c',.1),plum:gemMat('#8566a0','#3c2a55',.1),plumD:gemMat('#6a4f86','#2c1f42',.1),
    fox:gemMat('#8ff5dd','#2a9c98',0),foxV:gemMat('#c9a6ff','#7a52c4',0),capT:gemMat('#58d3c6','#1f6f83',.1),capV:gemMat('#a98be6','#523a92',.1),brew:gemMat('#b6f06a','#5b9a2c',0),cloth:gemMat('#d8a25a','#7c4a26',.1),cap:gemMat('#ff8a73','#b13a4c',.1),dot:gemMat('#fff3dc','#e2b98f',0),clothR:gemMat('#c65f56','#6d2a34',.1),
    gold:gemMat('#fbd36f','#b9801e',.1),dark:gemMat('#54463f','#2a2222',.1),trim:gemMat('#c2ccd0','#66737f',.1),arrow:gemMat('#ffe9a8','#e0b050',0),mouth:gemMat('#241c2b','#120e18',0),lit:gemMat('#ffb65c','#d07a2c',0),litV:gemMat('#7fe6da','#2b8d98',0)};
  for(const m of Object.values(mats))m.uniforms.uSpec.value=0;
  const near={},far={},outN=[],outF=[];
  const kit=brKit({near,outN,mats}),{RM,at,into,add,B,C,K,O,I,ring,wall,seg,flat,loose,roof,entry,shell,done}=kit;

  /* ---- small things the wood is made of ---- */
  /* a way in: gold arrows, a dark opening with a warm light in it, and a frame made of whatever the place is made of */
  /* the same sign at every door, from any side: warm paving and two tall lanterns, set out past the roof so nothing covers them */
  const post=(x,z)=>{add('barkD',C(.2,.24,.4,7),x,.2,z);add('barkD',C(.11,.13,3.1,6),x,1.55,z);add('gold',C(.42,.42,.14,6),x,3.08,z);add('lit',O(.46),x,3.62,z,0,0,0,[1,1.3,1]);add('gold',K(.4,.4,6),x,4.33,z)};
  const sign=(x,z,dir,w,posts=true)=>{at(x,0,z,0,dir,0,()=>{for(let i=0;i<(posts?4:3);i++)add(i%2?'amber':'lit',B(w*(posts?.82-i*.07:.8),.07,.66),0,.06,1+i*.95,0,0,0,1,false);
      if(posts)for(const q of[-1,1])post(q*(w/2+.45),3)});
    BR_LAMPS.push({x:x+Math.sin(dir)*3,z:z+Math.cos(dir)*3,c:[1,.72,.32],r:4.4,k:.6})};
  const way=(frame,lit='lit',arrows=true)=>(r,x,z,dir,w)=>{r.doors.push({x:r.x+x+Math.sin(dir)*1.6,z:r.z+z+Math.cos(dir)*1.6});if(arrows)sign(x,z,dir,w,r.id!=='tree');at(x,0,z,0,dir,0,()=>{
    if(r.open||!lit)return;roof(r,()=>{add('mouth',C(w*.5,w*.5,.1,14),0,.5,.3,PI/2,0,0,[1,1,1.25],false);add('mouth',B(w,.9,.1),0,.4,.3,0,0,0,1,false);{add(lit,C(w*.37,w*.37,.1,14),0,.42,.4,PI/2,0,0,[1,1,1.25],false);add(lit,B(w*.74,.6,.1),0,.3,.4,0,0,0,1,false)}frame(w)})})};
  const lantern=(x,z,h=2,m='gold')=>{add('barkD',C(.13,.1,h+.5,5),x,h/2+.2,z,0,0,.06);add('barkD',C(.07,.05,.9,5),x+.3,h+.35,z,0,0,PI/2);add(m,O(.26),x+.62,h-.05,z,0,0,0,[1,1.3,1])};
  const rockWall=(L,h,front,r,m='rock')=>{const n=Math.max(1,Math.round(L/1.6)),w=L/n,put=(y,k)=>{for(let i=0;i<n;i++)add(i%3===1?m+'D':m,I(1,0),(i-(n-1)/2)*w,y,rr(-.1,.1),i*1.1,i*2.3,0,[w*.68,k*rr(.9,1.1),.95])};if(front){put(.15,.75);roof(r,()=>put(h*.55,h*.62))}else put(h*.42,h*.66)};
  /* a skull with nothing in its eyes */
  const skull=(x,y,z,s,ry=0,rx=0)=>at(x,y,z,rx,ry,0,()=>{add('bone',I(.42*s,1),0,.36*s,0,0,0,0,[.92,.88,1.05]);add('bone',B(.42*s,.24*s,.34*s),0,.1*s,.24*s);for(const q of[-1,1])add('socket',O(.13*s),q*.16*s,.34*s,.38*s,0,0,0,[1,1.15,.6],false);add('socket',O(.06*s),0,.2*s,.43*s,0,0,0,1,false)});
  const boneL=(x,z,L,ry,y=.09)=>at(x,y,z,0,ry,0,()=>{add('bone',C(.07,.07,L,5),0,0,0,0,0,PI/2);for(const q of[-1,1])for(const w of[-.06,.06])add('bone',O(.1),q*L/2,0,w)});
  const ribs=(x,z,ry,s=1)=>at(x,0,z,0,ry,0,()=>{add('bone',C(.07*s,.07*s,1.3*s,5),0,.1,0,PI/2);for(let i=0;i<4;i++)ring('bone',(.42-.05*i)*s,.05*s,0,.1,(-.45+i*.3)*s,0,0,0,7,PI,4)});
  const skeleton=(x,z,ry)=>at(x,0,z,0,ry,0,()=>{ribs(0,0,0);skull(.05,0,1.05,.85,.5,-.2);boneL(-.65,.35,.8,.5);boneL(.7,.1,.8,-.9);boneL(-.25,-1.1,.9,1.2);boneL(.4,-1.15,.9,1.8)});
  /* an old tree with no leaves: thin enough to see past, wide enough to stop an arrow */
  const dead=(x,z,s=1,ry=0,m='pale')=>{at(x,0,z,0,ry,0,()=>{const limb=(L,r,n)=>{add(m,C(r,r*.6,L,6),0,L/2,0);if(!n)return;for(let i=0;i<n;i++){const a=i*2.4+ry,t=.55+.4*(i/Math.max(1,n-1));at(0,L*t,0,0,a,0,()=>at(0,0,0,.75+.18*(i%2),0,0,()=>limb(L*.52,r*.5,n>2?2:0)))}};
      at(0,0,0,.05,0,.07,()=>limb(3.6*s,.42*s,4));for(let i=0;i<4;i++)add(m,K(.26*s,1.3*s,4),Math.cos(i*1.6)*.42*s,.16,Math.sin(i*1.6)*.42*s,Math.sin(i*1.6)*1.15,0,-Math.cos(i*1.6)*1.15)});wall(x,z,1.15*s,1.15*s,{round:.62*s})};
  const shroom=(x,z,s,m='capT',solid=true)=>{add('bone',C(.34*s,.24*s,1.5*s,7),x,.75*s,z,0,0,.05);add(m,new THREE.SphereGeometry(1.05*s,9,4,0,PI*2,0,PI/2),x,1.35*s,z,.08,s,.06,[1,.72,1]);add(m==='capT'?'fox':'foxV',C(.95*s,.95*s,.07*s,9),x,1.34*s,z,.08,s,.06,1,false);
    for(let i=0;i<4;i++){const a=i*1.7+s;add(m==='capT'?'fox':'foxV',I(.13*s,0),x+Math.cos(a)*.55*s,1.35*s+.6*s,z+Math.sin(a)*.55*s,0,0,0,[1,.5,1],false)}if(solid){wall(x,z,1.2*s,1.2*s,{round:.62*s});BR_LAMPS.push({x,z,c:m==='capT'?[.35,.95,.88]:[.66,.5,1],r:3.6+s,k:.5})}};
  const tiny=(x,z,m='capT')=>{shroom(x,z,.34,m,false);shroom(x+.42,z+.2,.24,m,false);shroom(x-.2,z+.4,.2,m,false)};
  const boulder=(x,z,r,moss=true,solid=true)=>{add('rock',I(r,0),x,r*.42,z,r*3,x,0,[1,.82,1]);if(moss)add('moss',I(r*.74,1),x-.1*r,r*.92,z-.08*r,0,x,0,[1,.42,1]);if(solid)wall(x,z,r*1.8,r*1.8,{round:r*.92})};
  const mossy=(x,y,z,s,m='moss')=>{for(const[a,b,k]of[[0,0,1],[.95,.35,.62],[-.8,.55,.7],[.25,-.85,.55]])add(k<.65?'mossD':m,I(s*k,1),x+a*s,y-.03,z+b*s,0,x+a,0,[1.1,.3,1])};
  const fallen=(x,z,L,turn)=>{at(x,0,z,0,turn?PI/2:0,0,()=>{add('bark',C(.62,.52,L,8),0,.5,0,0,0,PI/2);add('woodL',C(.5,.5,.08,8),L/2+.01,.5,0,0,0,PI/2,1,false);add('moss',C(.56,.5,L*.6,7),-.2,.66,-.05,0,0,PI/2,1,false);add('bark',C(.2,.12,1,5),-L*.2,1,.3,.6);tiny(L*.24,.62,'capV')});turn?wall(x,z,1.25,L):wall(x,z,L,1.25)};

  /* ---- the middle: the hollow tree. Snapped off long ago, still growing amber leaves; the pond runs all the way round it ---- */
  {const r=RM.tree,D=PI/180,doors=FW_DOORS,isDoor=d=>doors.some(q=>Math.abs(((d-q+540)%360)-180)<21);at(r.x,0,r.z,0,0,0,()=>{
    for(let i=0;i<7;i++)add(i%2?'wood':'woodL',C(5.7-i*.78,5.7-i*.78,.04,26),0,.03+i*.012,0,0,i,0,1,false);flat(r.x,r.z,4.4,4.4);
    const step=15;let last=null;
    for(let d=0;d<360;d+=step/2){if(d%step||isDoor(d))continue;const a=d*D,x=Math.cos(a)*r.hw,z=Math.sin(a)*r.hw,front=x+z>1,h=3.1+.5*Math.sin(d*.09);wall(r.x+x,r.z+z,1.7,1.7,{sight:true});if(last!==null&&d-last<=step)seg(Math.cos(last*D)*r.hw,Math.sin(last*D)*r.hw,x,z,.78);last=d;
      at(x,0,z,0,PI/2-a,0,()=>{const slab=(y,k)=>add(d%30?'bark':'barkD',B(1.62,k,1.25),0,y,0);if(front){slab(.35,.7);roof(r,()=>slab(1.9,2.4))}else{slab(h/2,h);add('barkD',K(.5,1.1,4),rr(-.3,.3),h+.4,0,0,.8,0)}})}
    seg(Math.cos(345*D)*r.hw,Math.sin(345*D)*r.hw,r.hw,0,.78);
    for(const d of doors){const a=d*D;way(w=>{ring('bark',2.15,.5,0,.2,.5,0,0,0,9,PI,5);ring('barkD',2.5,.32,.1,.1,.2,0,0,.06,8,PI,4);add('amber',I(.55,0),1.1,2.5,.7,0,1,0,[1.2,.5,.9]);add('amberD',I(.42,0),.5,2.8,.6,0,2,0,[1.2,.5,.9]);add('fox',O(.3),0,3.05,1,0,0,0,[1,1.4,1])})(r,Math.cos(a)*(r.hw+.3),Math.sin(a)*(r.hw+.3),PI/2-a,3.5)}
    /* roots spill out between the doors */
    for(const[d,L]of[[66,2.3],[92,2.5],[116,2.2],[185,2.6],[208,2.5],[230,2],[308,2],[330,2.6],[355,2.3]]){const a=d*D;at(Math.cos(a)*6.1,0,Math.sin(a)*6.1,0,PI/2-a,0,()=>{add('bark',C(.62,.16,L,6),0,.32,L/2-.3,PI/2-.16);if(d%2)add('moss',I(.4,0),0,.75,.2,0,d,0,[1,.4,1.2])});seg(Math.cos(a)*6,Math.sin(a)*6,Math.cos(a)*(5.7+L),Math.sin(a)*(5.7+L),.36)}
    /* the stump inside, glowing where it rots */
    add('barkD',C(1.25,1.05,.8,9),.2,.4,.1);add('woodL',C(.98,.98,.06,9),.2,.83,.1,0,0,0,1,false);add('fox',C(.55,.55,.05,9),.2,.87,.1,0,0,0,1,false);for(let i=0;i<5;i++)shroom(.2+Math.cos(i*1.26)*1.2,.1+Math.sin(i*1.26)*1.2,.26+.05*(i%2),'capT',false);wall(.2,.1,2.3,2.3,{round:1.2});
    skeleton(-3.6,-2.2,.9);
    roof(r,()=>{add('bark',new THREE.CylinderGeometry(5.2,6.1,1.6,13,1,true),0,3.8,0);add('barkD',new THREE.CylinderGeometry(4.6,5.25,1,13,1,true),0,5,0,0,.2,0);add('woodL',new THREE.CylinderGeometry(4.35,4.1,1.5,13,1,true),0,5.1,0,0,.2,0,1,false);add('wood',C(4.3,4.3,.1,13),0,4.55,0,0,.2,0,1,false);add('woodL',C(3.5,3.5,.1,13),0,4.6,0,0,.5,0,1,false);add('wood',C(2.8,2.8,.1,13),0,4.65,0,0,.1,0,1,false);add('barkD',C(2.1,2.1,.1,11),0,4.7,0,0,0,0,1,false);add('mouth',C(1.75,1.75,.1,11),0,4.74,0,0,0,0,1,false);for(const[x,z,s]of[[2.5,.9,.5],[2,1.9,.36],[-2.3,-1.6,.42]])at(0,4.6,0,0,0,0,()=>shroom(x,z,s,'capT',false));for(let i=0;i<13;i++){const a=i/13*PI*2;add(i%2?'bark':'barkD',K(1,1.1+1.3*Math.abs(Math.sin(i*2.1)),4),Math.cos(a)*4.4,5.9,Math.sin(a)*4.4,Math.sin(a)*.12,a,-Math.cos(a)*.12)}
      for(const[a,y,s]of[[1.35,4.5,1.2],[1.85,4.8,1.3],[3.35,4.9,1.5],[3.98,5.1,1.7],[5.42,4.8,1.45],[6.05,4.6,1.1]]){const x=Math.cos(a)*5.9,z=Math.sin(a)*5.9;add('bark',C(.4,.2,2.4,5),x*.9,y-.3,z*.9,Math.sin(a)*1.1,0,-Math.cos(a)*1.1);add('amber',I(1.25*s,1),x*1.1,y+.5,z*1.1,a,a*2,0,[1.15,.6,1.15]);add('amberD',I(.85*s,1),x*1.1+.9*s,y+.1,z*1.1+.6*s,a,a,0,[1.1,.55,1.1]);add('amber',I(.6*s,1),x*1.1-.9*s,y+.25,z*1.1+.7*s,a,a,0,[1.1,.6,1.1])}})});
    BR_LAMPS.push({x:.2,z:0,c:[.5,1,.85],r:7,k:.5},{x:6.2,z:3.6,c:[1,.7,.32],r:7,k:.35});
    /* leaves it has dropped */
    for(let i=0;i<34;i++){const a=rr(0,6.28),q=rr(6.8,9.2);if(isDoor(a/D))continue;add(i%3?'amber':'amberD',B(.3,.03,.2),Math.cos(a)*q,.07,Math.sin(a)*q,0,rr(0,3),0,1,false)}}

  /* ---- bridges ---- */
  const plank=(x,z,L,W,turn,rail)=>at(x,0,z,0,turn,0,()=>{const n=Math.round(L/.62);for(let i=0;i<n;i++)add(i%3===1?'wood':'woodL',B(.54,.14,W+rr(-.12,.12)),(i-(n-1)/2)*(L/n),.03+rr(-.015,.015),0,0,rr(-.03,.03),0,1,i%2===0);
    for(const q of[-1,1]){add('barkD',C(.16,.16,L+.4,6),0,-.18,q*W*.36,0,0,PI/2);for(let i=0;i<4;i++){const px=(i/3-.5)*(L-.4);add('barkD',C(.13,.11,1.05,5),px,.45,q*(W/2+.06));if(i<3){add('cloth',C(.05,.05,(L-.4)/3,4),px+(L-.4)/6,.72,q*(W/2+.06),0,0,PI/2,1,false)}}}if(rail)for(const q of[-1,1])post(L/2+.5,q*(W/2+.35))});
  for(const d of FW_DOORS){const a=d*PI/180;plank(Math.cos(a)*11.4,Math.sin(a)*11.4,5.2,3.3,-a,true);BR_LAMPS.push({x:Math.cos(a)*13.6,z:Math.sin(a)*13.6,c:[1,.72,.36],r:4.4,k:.5})}
  /* the stone bridge over the upper river, and the stepping stones near the sea side */
  at(-8.2,0,-16,0,0,0,()=>{for(let i=0;i<7;i++)for(let j=0;j<3;j++)add((i+j)%2?'stone':'stoneD',B(1.02,.3,1.12),(i-3)*1.05,-.08+rr(-.01,.015),(j-1)*1.15,0,0,0,1,(i+j)%2===0);for(const q of[-1,1]){for(let i=0;i<5;i++)add(i%2?'stone':'stoneD',B(1.35,.55,.42),(i-2)*1.4,.26,q*1.95,0,rr(-.05,.05),0);for(const e of[-1,1]){add('stone',B(.7,1.3,.7),e*3.7,.6,q*2.05);add(e*q>0?'moss':'fox',e*q>0?I(.42,0):O(.26),e*3.7,e*q>0?1.3:1.62,q*2.05,0,0,0,e*q>0?[1,.45,1]:[1,1.3,1])}}});
  BR_LAMPS.push({x:-11.8,z:-14,c:[.4,.95,.9],r:4,k:.4},{x:-4.6,z:-18,c:[.4,.95,.9],r:4,k:.4});
  for(const[x,z,s]of[[6.3,33.2,1.15],[7.9,32.4,1.05],[9.5,33.5,1.2],[11.1,32.6,1.05],[12.8,33.3,1.15],[8.2,34,.7],[11,34.1,.65]])add('stone',C(s,s*.92,.5,7),x,-.19,z,0,x,0);

  /* ---- north: the cave behind the falls. The river comes off the cliff, and there is a way in behind it ---- */
  {const r=RM.falls;at(r.x,0,r.z,0,0,0,()=>{
    add('rockD',B(r.hw*2,.06,r.hd*2),0,.03,0,0,0,0,1,false);for(let i=0;i<16;i++)add(i%3?'rock':'stoneD',C(.8,.75,.05,6),rr(-6.4,6.4),.07,rr(-4.4,4.4),0,i,0,1,false);flat(r.x,r.z,r.hw,r.hd);
    const arch=way(w=>{ring('rock',2.2,.65,0,.2,.4,0,0,0,9,PI,5);ring('rockD',2.6,.5,0,.1,0,0,0,0,8,PI,5);add('fox',O(.34),0,3.1,.7,0,0,0,[1,1.4,1])},'litV'),hid=way(()=>{},null,false);
    shell(r,1.3,{s:[[0,4.4]],w:[[1.2,3.4]],e:[[1.2,3.4]]},'fox',(L,front)=>rockWall(L,3.4,front,r),(q,x,z,dir,w)=>(dir===0?hid:arch)(q,x,z,dir,w),()=>{});
    for(const[x,z,s]of[[-3.4,-.6,1.05],[3.5,.4,1.15],[-.2,-2.6,.8]]){add('rock',C(s*.95,s*.4,1.7*s,6),x,.8*s,z,.05,x,.04);add('rockD',C(s,s*.8,.5,7),x,.2,z);wall(r.x+x,r.z+z,s*1.8,s*1.8,{round:s*.9})}
    for(const[x,z,s]of[[-6.4,-1.8,.6],[6.4,-2.4,.7],[2.4,-4.6,.55],[-2.4,-4.7,.6]])shroom(x,z,s,s>.58?'capT':'capV',false);skeleton(4.6,3.2,2.2);
    roof(r,()=>{for(const[x,z,s,h]of[[-5.6,-3.4,3.4,3.9],[5.6,-3.4,3.5,4],[-5.6,2.6,3.2,3.6],[5.6,2.6,3.3,3.6],[0,-4,3.4,4.2],[-3,0,3,4],[3,0,3,4]])add((x+z)%2?'rock':'rockD',I(s,1),x,h-.9,z,x,z,0,[1,.5,1]);for(const[x,z,s]of[[-5.8,-2.6,2.3],[5.7,-2.8,2.4],[-5.4,2.4,1.8],[5.6,2.2,1.9]])add('moss',I(s,1),x,3.75,z,x,z,0,[1.1,.36,1.1]);
      for(const q of[-1,1])add('rock',I(1.25,0),q*2.9,3.6,5.4,q,q,0,[1,1,1.1])})});
    /* the cliff it falls from closes the way behind the cave */
    at(-8,0,-38.4,0,0,0,()=>{for(let i=0;i<9;i++)add(i%2?'rock':'rockD',I(1.6,0),(i-4)*1.85,1.7+(i%3)*.3,rr(-.2,.2),i,i*2,0,[.9,1.7,1.15])});wall(-8,-38.3,17,3.4);
    for(const[x,z,s]of[[-11.9,-24.2,.7],[-4,-24,.8],[-11.6,-21,.55],[-4.4,-21.2,.6]])boulder(x,z,s,true,s>.65);
    BR_LAMPS.push({x:-8,z:-31.6,c:[.4,.9,1],r:8,k:.5},{x:-8,z:-23,c:[.6,.9,1],r:6,k:.35})}

  /* ---- north east: the crypt ---- */
  {const r=RM.crypt;at(r.x,0,r.z,0,0,0,()=>{
    add('stoneD',B(r.hw*2,.06,r.hd*2),0,.03,0,0,0,0,1,false);for(let i=0;i<7;i++)for(let j=0;j<5;j++)if((i+j)%2)add('stone',B(1.7,.05,1.82),(i-3)*1.82,.065,(j-2)*1.96,0,0,0,1,false);flat(r.x,r.z,r.hw,r.hd);
    shell(r,1.1,{s:[[.6,3.6]],w:[[.4,3.4]],n:[[-2.6,3.4]]},'fox',(L,front)=>{const n=Math.max(1,Math.round(L/1.5)),w=L/n;for(let i=0;i<n;i++){const x=(i-(n-1)/2)*w,h=2.3+(i%2)*.18;if(front){add('stone',B(w-.02,.7,1),x,.35,0);roof(r,()=>add('stone',B(w-.02,h-.7,1),x,.7+(h-.7)/2,0))}else{add(i%2?'stone':'stoneD',B(w-.02,h,1),x,h/2,0);add('trim',B(w,.18,1.2),x,h+.09,0,0,0,0,1,false)}}},(q,x,z,dir,w,g)=>dir===0?way(w=>{for(const k of[-1,1]){add('stone',B(.8,3,1.1),k*(w/2+.35),1.5,.55);add('trim',B(1,.3,1.3),k*(w/2+.35),3.05,.55)}add('stone',B(w+2.2,.55,1.5),0,3.4,.55);skull(0,3.5,.75,1.7)})(q,x,z,dir,w):(sign(x,z,dir,w),entry(q,x,z,dir,w,g)),(x,z)=>{add('stoneD',B(.36,2.1,.36),x,1.05,z);add('fox',O(.32),x,2.5,z,0,0,0,[1,1.3,1])});
    const tomb=(x,z,ry,open)=>{at(x,0,z,0,ry,0,()=>{add('stone',B(1.5,.85,2.9),0,.42,0);if(open){add('socket',B(1.1,.05,2.5),0,.87,0,0,0,0,1,false);skull(0,.7,-.85,.8);ribs(0,.05,0,.75);at(1,.45,.2,0,.1,-1.05,()=>add('stoneD',B(1.65,.2,3),0,0,0))}else{add('stoneD',B(1.7,.24,3.1),0,.96,0);add('trim',B(.9,.1,2.2),0,1.12,0,0,0,0,1,false);add('trim',I(.34,0),0,1.2,-.85,0,0,0,[1,.6,1])}});ry?wall(r.x+x,r.z+z,3.1,1.75):wall(r.x+x,r.z+z,open?2.1:1.75,3.1)};
    tomb(-2.4,-1.8,PI/2,false);tomb(2.9,-.2,0,true);tomb(-2.8,2.7,PI/2,false);
    for(const[x,z]of[[5.7,-4],[-5.8,4.1],[5.7,4]])skull(x,.05,z,1,PI+x);
    roof(r,()=>{const W=r.hw*2+1.6,D=r.hd+1.1,t=Math.atan2(1.9,D),S=Math.hypot(1.9,D);for(const q of[-1,1])at(0,3.35,q*D/2,q*t,0,0,()=>{for(let i=0;i<4;i++)add(i%2?'stoneD':'stone',B(W/4-.04,.42,S+.1),(i-1.5)*W/4,.1+rr(-.05,.05),0);mossy(q*5.4,.34,q*1.6,.85);mossy(-q*5.9,.34,-q*1.2,.6);mossy(-q*1.2,.34,q*2.3,.5)});add('trim',B(W+.3,.4,.8),0,4.45,0);
      at(0,2.9,r.hd+.7,0,0,0,()=>{add('stone',new THREE.CylinderGeometry(2.6,2.6,.5,3,1).rotateX(PI/2),0,1.1,0,0,0,0,[1.2,.62,1]);})})});
    for(const[x,z,k]of[[15.6,-20.6,0],[17.2,-17.2,1],[31.6,-17.2,0],[34.4,-14,1],[17.8,-36.4,1]]){at(x,0,z,-.08,.3*k,.07*(k?1:-1),()=>{add('stone',B(1.1,1.1,.34),0,.55,0);add('stone',C(.55,.55,.34,10),0,1.1,0,PI/2);add('stoneD',B(1.4,.2,.7),0,.1,0);add('moss',I(.4,0),.3,1.5,0,0,0,0,[1.1,.4,.7])});wall(x,z,1.35,.9);add('barkD',B(1.1,.05,1.9),x,.035,z+1.4,0,0,0,1,false)}
    BR_LAMPS.push({x:25,z:-26,c:[.62,.6,1],r:8,k:.45},{x:25.6,z:-19.4,c:[.4,.95,.9],r:4.6,k:.5})}

  /* ---- north west: the witch's hut, under a hat ---- */
  {const r=RM.hut;at(r.x,0,r.z,0,0,0,()=>{
    for(let i=0;i<8;i++)add(i%2?'wood':'woodL',B(r.hw*2/8-.02,.06,r.hd*2),(i-3.5)*r.hw/4,.03,0,0,0,0,1,false);add('plum',C(2.6,2.6,.05,16),-.2,.08,.2,0,0,0,1,false);add('plumD',C(2.2,2.2,.05,16),-.2,.1,.2,0,0,0,1,false);flat(r.x,r.z,r.hw,r.hd);
    const crook=way(w=>{for(const q of[-1,1])add('bark',C(.34,.24,3,6),q*(w/2+.05),1.45,.5,0,0,q*.07);add('bark',C(.28,.22,w+1.5,6),0,2.95,.5,0,0,PI/2+.06);add('gold',O(.3),1.1,2.25,.95,0,0,0,[1,1.3,1]);skull(0,2.95,.7,.9)});
    shell(r,1,{e:[[.6,3.4]],s:[[-2.2,3.4]],n:[[2.4,3.4]]},'gold',(L,front)=>{const n=Math.max(2,Math.round(L/.78)),w=L/n;for(let i=0;i<n;i++){const x=(i-(n-1)/2)*w,h=2.35+.3*Math.sin(i*2.7),m=i%3?'bark':'wood';if(front){add(m,C(w*.5,w*.48,.7,6),x,.35,0);roof(r,()=>add(m,C(w*.5,w*.44,h-.7,6),x,.7+(h-.7)/2,0))}else add(m,C(w*.52,w*.44,h,6),x,h/2,0)}},crook,()=>{});
    /* what is cooking */
    add('dark',C(.95,1.15,1,9),-.2,.75,.2);ring('dark',1.15,.13,-.2,1.25,.2,PI/2,0,0,12);add('brew',C(1.02,1.02,.06,12),-.2,1.2,.2,0,0,0,1,false);for(let i=0;i<5;i++)add('barkD',C(.13,.1,1.1,5),-.2+Math.cos(i*1.26)*.85,.16,.2+Math.sin(i*1.26)*.85,PI/2,-i*1.26+PI/2,0);wall(r.x-.2,r.z+.2,2.5,2.5,{round:1.28});
    at(-4.9,0,-.3,0,0,0,()=>{add('wood',B(1,1.9,2.8),0,.95,0);for(let i=0;i<8;i++)add(['fox','foxV','brew','clothR'][i%4],C(.16,.13,.42,6),.42,.55+.62*(i>>2)+.2,-1+(i%4)*.62);add('bone',I(.22,0),0,2.05,.7)});wall(r.x-4.9,r.z-.3,1.2,3);
    at(3.6,0,-2.1,0,.2,0,()=>{add('woodL',B(2.1,.18,1.2),0,.9,0);for(const a of[-.85,.85])add('wood',B(.18,.9,1),a,.45,0);add('bone',C(.13,.11,.3,6),.5,1.13,0);add('gold',O(.1),.5,1.4,0,0,0,0,[1,1.5,1],false);skull(-.5,.98,0,.6,.5)});wall(r.x+3.6,r.z-2.1,2.2,1.4);
    roof(r,()=>{add('plumD',C(7.9,7.5,.34,18),0,2.95,0,.04,0,-.05,[1.02,1,.9]);add('plum',C(5.7,4.2,1.5,14),0,3.85,0,0,0,0,[1,1,.88]);add('gold',C(5.55,5.1,.5,14),0,3.42,0,0,0,0,[1.02,1,.9]);at(-.15,4.5,-.1,0,0,.12,()=>{add('plumD',C(4.15,2.8,1.35,12),0,.6,0,0,0,0,[1,1,.88]);at(-.15,1.2,0,.05,0,.22,()=>{add('plum',C(2.75,1.6,1.3,10),0,.6,0);at(0,1.2,0,0,0,.5,()=>{add('plumD',C(1.6,.7,1.15,8),0,.5,0);at(0,1,0,0,0,.6,()=>add('plum',K(.72,1.5,7),0,.65,0))})})});
      add('gold',B(1.7,1.3,.3),2.1,3.5,4.65,-.3,.42,0);add('plumD',B(1.05,.7,.34),2.15,3.5,4.7,-.3,.42,0,1,false);for(const[x,z]of[[6.6,2.6],[-2,6.3],[4.6,5]])add('fox',O(.24),x,2.35,z,0,0,0,[1,1.4,1])})});
    BR_LAMPS.push({x:-27.2,z:-18.8,c:[.72,1,.36],r:6.5,k:.55},{x:-19.4,z:-18.4,c:[1,.72,.36],r:4.6,k:.5});
    lantern(-19.2,-15.2,2.1);}

  /* ---- east: the old dragon. Ribs you can shoot through, and a skull at the end ---- */
  {const r=RM.bones;at(r.x,0,r.z,0,0,0,()=>{
    flat(r.x,r.z,.7,r.hd-1);for(let i=0;i<9;i++)add(i%2?'bone':'boneD',I(.52,0),0,.06,-8+i*2,i,i,0,[1,.4,1.1]);
    for(let i=0;i<6;i++){const z=-7.5+i*3,s=[.8,.92,1,1,.94,.84][i],R=r.hw+.15,Hh=3.5*s;for(const q of[-1,1]){at(q*R,0,z,0,0,q*.05,()=>{add('bone',C(.44*s,.33*s,1.5,6),0,.7,0);add('boneD',I(.6*s,0),0,.1,0,0,i,0,[1,.6,1])});wall(r.x+q*R,r.z+z,1,1,{round:.5})}
      roof(r,()=>{const n=8;for(let k=0;k<n;k++){const a0=k/n*PI,a1=(k+1)/n*PI,x0=Math.cos(a0)*R,y0=1.35+Math.sin(a0)*(Hh-1.1),x1=Math.cos(a1)*R,y1=1.35+Math.sin(a1)*(Hh-1.1),L=Math.hypot(x1-x0,y1-y0),t=.33-.11*Math.sin((k+.5)/n*PI);add('bone',C(t*s,t*s,L+.12,6),(x0+x1)/2,(y0+y1)/2,z,0,0,Math.atan2(y1-y0,x1-x0)-PI/2)}
        add('boneD',I(.62*s,0),0,.35+Hh,z,0,i,0,[.8,.8,1.2]);add('bone',K(.24*s,1.1*s,4),0,1.1+Hh,z,-.3);if(i<5)add('boneD',C(.26*s,.26*s,2.4,6),0,.35+Hh-.05,z+1.5,PI/2)})}
    /* a shin bone or two to duck behind */
    for(const[x,z]of[[-1.3,-3],[1.4,3]]){at(x,.35,z,0,.12*x,0,()=>{add('boneD',C(.3,.3,2,6),0,0,0,0,0,PI/2);for(const q of[-1,1])add('bone',I(.46,0),q*1,0,0)});wall(r.x+x,r.z+z,2.7,.95)}
    for(const[s,x,z]of[[1,0,r.hd],[-1,0,-r.hd]])for(let i=0;i<2;i++)for(const q of[-1,1])add('arrow',B(1.15,.05,.36),x+q*.4,.07,z+s*(.9+i*1.05),0,-q*s*.72,0,1,false)});
    r.doors.push({x:27,z:0},{x:27,z:18});
    /* the head, resting on its jaw */
    at(27.2,0,22.2,0,.25,0,()=>{add('bone',I(1.9,1),0,1.5,-.6,0,0,0,[1,.82,1.05]);add('bone',B(2.1,1,2.7),0,1.15,1.35,.1);add('boneD',B(2,.42,3),0,.24,1.2);add('bone',I(.72,0),0,1.45,2.6,0,0,0,[1.35,.8,1]);for(const q of[-1,1]){add('socket',O(.62),q*.98,1.85,.55,0,q*.5,0,[.8,1.05,.9],false);add('socket',O(.2),q*.36,1.68,3.05,0,0,0,1,false);at(q*1.1,2.4,-1.4,-.95,q*.35,0,()=>{add('boneD',C(.42,.26,1.5,6),0,.7,0);at(0,1.4,0,-.35,0,0,()=>add('bone',K(.28,1.6,6),0,.7,0))});for(let i=0;i<5;i++)add('bone',K(.15,.55,4),q*.88,.55,.35+i*.56,PI)}});wall(27.2,21.6,3.7,3.7,{round:1.95});wall(27.6,24.1,2.4,2.2,{round:1.15});
    /* what is left of the ones who walked past its mouth */
    {const S=FW_SKULL;at(S.x,0,S.z,0,S.a,0,()=>{for(let i=0;i<11;i++){const q=i%2?1:-1,f=1+i*.82;add(i%3?'socket':'boneD',I(.2+.08*(i%3),0),q*(S.w*Math.sin(Math.PI*(.18+.07*i))+.25),.08,f,i,i*2,0,[1.2,.6,1])}skull(-1.5,0,3.4,.8,.7);skull(1.7,0,6.6,.7,-1)})}
    for(const[i,x,z]of[[0,27,-1.6],[1,26.7,-2.9],[2,26.1,-4]])add('boneD',I(.42-.07*i,0),x,.14,z,i,i,0,[1,.6,1.2]);BR_LAMPS.push({x:27,z:9,c:[1,.86,.62],r:7,k:.25})}

  /* ---- south: a log so big it is a tunnel, lying over the lower river ---- */
  {const r=RM.log,L=r.hw*2;at(r.x,0,r.z,0,0,0,()=>{
    for(let i=0;i<4;i++)add(i%2?'wood':'woodL',B(L+1,.08,.86),0,.02,(i-1.5)*.86,0,0,0,1,false);flat(r.x,r.z,r.hw+.4,1.8);
    for(const q of[-1,1]){const mk=()=>{add('bark',B(L+.4,1,.55),0,.5,q*2.05,q*-.12)};mk();wall(r.x,r.z+q*2.05,L+.4,.75)}
    const halfTube=(R,l,a0=0,a=PI)=>new THREE.CylinderGeometry(R,R,l,12,1,true,a0,a).rotateZ(PI/2);
    at(0,0,0,0,0,0,()=>{for(const q of[-1,1])ring('woodL',2.12,.3,q*(r.hw+.15),.35,0,0,PI/2,0,12,PI,5)});
    roof(r,()=>{const shellH=(R,m,l,x=0)=>{for(let i=0;i<7;i++){const a=(i+.5)/7*PI;add(m[i%2],B(l,.34,R*PI/7+.12),x,.55+Math.sin(a)*R*.86,Math.cos(a)*R,PI/2-a,0,0)}};shellH(2.05,['bark','barkD'],L-.1);
      mossy(-4.2,2.32,-.2,.8);mossy(.4,2.36,.3,.95);mossy(4.9,2.3,-.3,.7);add('bark',C(.62,.42,1.7,7),2.7,2.9,-.4,-.4,0,-.3);add('woodL',C(.4,.4,.06,7),2.93,3.66,-.72,-.4,0,-.3,1,false);at(-2.2,2.3,.4,0,0,0,()=>tiny(0,0,'capT'));at(-5.2,2.2,.2,0,1,0,()=>tiny(0,0,'capV'));at(5.8,2.1,.5,0,2,0,()=>tiny(0,0,'capT'))});
    for(const q of[-1,1])for(let i=0;i<2;i++)for(const s of[-1,1])add('arrow',B(1.15,.05,.36),q*(r.hw+1.2+i*1.05),.07,s*.4,0,q*PI/2-q*s*.72+(q<0?0:0),0,1,false)});
    r.doors.push({x:r.x-r.hw-1.4,z:r.z},{x:r.x+r.hw+1.4,z:r.z});BR_LAMPS.push({x:8,z:22,c:[.4,1,.85],r:5,k:.35})}

  /* ---- south west: the moon pond, where a heal gem grows back ---- */
  for(let i=0;i<7;i++){const a=.35+i*.9,x=FW_POND[0]+Math.cos(a)*7.4,z=FW_POND[1]+Math.sin(a)*7.4;if(i===5)continue;at(x,0,z,rr(-.06,.06),-a,rr(-.08,.08),()=>{add(i%2?'stone':'stoneD',B(1,2.1+.5*(i%3),.8),0,1,0);add('moss',I(.5,0),0,2.15+.5*(i%3),0,0,i,0,[1,.35,.8]);add('fox',B(.1,.7,.06),0,1.35,-.42,0,0,0,1,false);add('fox',B(.1,.7,.06),0,1.35,.42,0,0,0,1,false)});wall(x,z,1.2,1.2,{round:.66})}
  add('stone',C(1.25,1.15,.16,9),-25,.02,25);add('trim',C(.85,.85,.06,9),-25,.12,25,0,0,0,1,false);for(const[x,z,s]of[[-22.4,22.4,.5],[-27.6,27.2,.6],[-28,23,.42],[-22.8,27.8,.45]]){add('moss',C(s,s,.05,9),x,.09,z,0,x,0,1,false);add('foxV',K(s*.35,.3,6),x,.24,z,0,0,0,1,false)}
  BR_LAMPS.push({x:-25,z:25,c:[.55,.9,1],r:7.5,k:.5});

  /* ---- south: someone was camping here ---- */
  at(-9.6,0,29,0,0,0,()=>{for(let i=0;i<8;i++)add(i%2?'rock':'rockD',I(.3,0),Math.cos(i*.785)*.95,.12,Math.sin(i*.785)*.95,i,i,0);for(let i=0;i<4;i++)add('barkD',C(.12,.1,1.3,5),0,.25,0,1.15,i*.785,0)});wall(-9.6,29,1.7,1.7,{round:.95});flat(-9.6,29,1.4,1.4);
  const tent=(x,z,ry,m)=>{at(x,0,z,0,ry,0,()=>{for(const q of[-1,1])add(m,B(.12,2.75,3),q*.86,1.15,0,0,0,q*.68);add('barkD',C(.08,.08,3.5,5),0,2.2,0,PI/2);for(const z of[-1.5,1.5])for(const q of[-1,1])add('barkD',C(.07,.07,2.9,5),q*.86,1.2,z,0,0,q*.68);add('mouth',new THREE.CylinderGeometry(1.35,1.35,.06,3).rotateX(PI/2),0,.7,1.42,0,0,0,[1,1,1],false)});wall(x,z,3,3,{round:1.55})};
  tent(-14.6,29.8,1.2,'cloth');tent(-5,24.6,-.5,'clothR');for(const[x,z,a]of[[-7,30.4,.8],[-11.6,26.8,-.6]])add('wood',C(.34,.34,1.5,7),x,.3,z,0,a,PI/2);boneL(-10.6,31.4,.7,.6);
  BR_LAMPS.push({x:-9.6,z:29,c:[1,.55,.2],r:8,k:.95});

  /* ---- two spurs of cliff cut the west and the east side in half ---- */
  const spur=(x0,x1,z,h)=>{const L=x1-x0,n=Math.round(L/1.9);for(let i=0;i<n;i++){const x=x0+(i+.5)*L/n,k=h*(.75+.35*Math.abs(Math.sin(i*1.9)));add(i%2?'rock':'rockD',I(1.35,0),x,k*.38,z+rr(-.15,.15),i*.7,i*1.9,0,[1.05,k*.62,1.05]);if(i%2)add('moss',I(1,1),x,k*.38+k*.7,z,0,i,0,[1.1,.4,.95])}wall((x0+x1)/2,z,L,2.3)};
  spur(-33.8,-24,1.6,2.9);spur(22.6,32,-7,2.7);

  /* ---- between the places: cover, never closer together than two heroes ---- */
  for(const a of[[-15.8,-21.8,1,1],[4.6,-25.4,1,2.4],[11.4,-13.6,.9,.4],[22.6,32.6,1.05,.2],[33,17,.85,5],[-30.4,-30.4,1,1.2],[-31,31.4,1,4]])dead(...a);
  for(const[x,z,s,m]of [[-14.4,-3.4,1,'capT'],[13.8,-6.4,1,'capV'],[21.6,12.6,1,'capT'],[-15.6,16.4,.9,'capV'],[2.6,29.6,.95,'capV'],[-22.6,-35,1,'capT']])shroom(x,z,s,m);
  for(const[x,z,r]of[[4.6,-13.6,1.15],[14.4,-27,1.1],[33.2,9.6,1.1],[-19.4,30.6,1],[-31.6,-9.4,1.2]])boulder(x,z,r);
  fallen(13.4,1.2,4.4,true);fallen(5,28.6,4,true);fallen(-22,3.4,4.4,false);
  for(const[x,z,a]of[[-19.6,-10,2.1],[32.2,-11.6,.3],[-28.6,12,3]])skeleton(x,z,a);
  for(const[x,z,m]of[[-23,-30.4,'capV'],[31.4,4.4,'capV'],[-3,-24.4,'capV'],[6.4,37.4,'capT']])tiny(x,z,m);
  for(const[x,z]of[[-34.4,-20],[-33.4,22],[-16.8,37.2],[21,-32.2],[34.4,-10.6]]){lantern(x,z);BR_LAMPS.push({x:x+.6,z,c:[1,.72,.36],r:4.2,k:.5})}

  /* ---- bounce mushrooms: the only coral ones in the wood, low, wide, on a pale ring of stones ---- */
  FW.pads=FW_PADS.map(([x,z,tx,tz])=>{const dir=Math.atan2(tx-x,tz-z);at(x,0,z,0,dir,0,()=>{for(let i=0;i<10;i++)add('trim',I(.24,0),Math.cos(i*.628)*1.75,.06,Math.sin(i*.628)*1.75,i,i,0,[1,.6,1]);for(const q of[-1,1])add('arrow',B(1,.05,.32),q*.34,.07,2.25,0,q*.72,0,1,false)});
    const g=loose(()=>{add('bone',C(.62,.5,.5,8),0,.25,0);add('cap',new THREE.SphereGeometry(1.35,12,5,0,PI*2,0,PI/2),0,.38,0,0,0,0,[1,.42,1]);add('dot',C(1.2,1.2,.08,12),0,.37,0,0,0,0,1,false);add('dot',C(.4,.44,.1,8),0,.93,0,0,0,0,1,false);for(let i=0;i<5;i++){const a=i*1.257+.3;add('dot',I(.2,0),Math.cos(a)*.86,.78,Math.sin(a)*.86,0,0,0,[1,.5,1],false)}});g.position.set(x,0,z);
    flat(x,z,1.7,1.7);BR_LAMPS.push({x,z,c:[1,.5,.42],r:4,k:.6});return{x,z,to:[tx,tz],g,sq:0}});

  /* ---- the edge: tall cliffs behind (north and west), and a low rim with nothing past it in front ---- */
  const R=BR_ARENA+.9,cliff=(alongX,put)=>{for(let t=-R-1,i=0;t<R+2;t+=2.9,i++)put(alongX?t:-R-.9,alongX?-R-.9:t,i)};
  into({fill:far,out:outF},()=>{for(const ax of[true,false])cliff(ax,(x,z,i)=>{const h=3.6+1.5*Math.abs(Math.sin(i*1.7)),gap=ax&&Math.abs(x+8)<2.4;add(i%2?'rock':'rockD',I(2,0),x,gap?1.6:h*.42,z,i,i*1.4,0,[.95,gap?1.5:h*.42,.95]);add(i%3?'rockD':'rock',I(2.3,0),x-(ax?1.2:2.2),gap?2:h*.62,z-(ax?2.2:1.2),i,i,0,[1,h*.42,1]);if(!gap&&i%2)add('mossD',I(1.75,1),x-(ax?0:1.2),h*1.16,z-(ax?1.2:0),0,i,0,[1.1,.4,1.1])})});
  for(let t=-R,i=0;t<=R+.1;t+=1.95,i++){for(const[x,z]of[[t,R],[R,t]]){if(z===R&&Math.abs(x-13)<2.9)continue;add(i%2?'rock':'rockD',I(1.05,0),x,.05,z,i,i*2,0,[1.05,.75+.25*(i%3),1]);if(i%3===0)add('moss',I(.75,1),x,.74,z,0,i,0,[1.1,.4,1])}}

  done();brFillGaps();

  /* ---- paths, where grass may not grow, and the shade under things ---- */
  {const N=840,cv=document.createElement('canvas');cv.width=cv.height=N;const c=cv.getContext('2d'),S=N/(BR_MASK*2),a=v=>(v+BR_MASK)*S;c.fillStyle='#000';c.fillRect(0,0,N,N);c.lineCap=c.lineJoin='round';c.strokeStyle='#f00';
    for(const[w,...l]of FW_PATHS){const p=new THREE.CatmullRomCurve3(l.map(([x,z])=>new THREE.Vector3(x,0,z)),false,'centripetal').getPoints(l.length*8);c.lineWidth=w*S;c.beginPath();p.forEach((q,i)=>i?c.lineTo(a(q.x),a(q.z)):c.moveTo(a(q.x),a(q.z)));c.stroke()}
    c.globalCompositeOperation='lighter';c.fillStyle='#0f0';const cut=(l,p)=>{for(const w of l)c.fillRect(a(w.x-w.hw-p),a(w.z-w.hd-p),(w.hw+p)*2*S,(w.hd+p)*2*S)},disc=(l,p)=>{for(const w of l)if(w.round){c.beginPath();c.arc(a(w.x),a(w.z),Math.max(.1,w.round+p)*S,0,PI*2);c.fill()}},sq=BR_WALLS.filter(w=>!w.round),rd=BR_WALLS.filter(w=>w.round);
    cut(sq,.2);disc(rd,.15);cut(BRL.flats,0);const wet=document.createElement('canvas');wet.width=wet.height=FW.N;const wc=wet.getContext('2d'),im=wc.createImageData(FW.N,FW.N);for(let k=0;k<FW.N**2;k++){im.data[k*4+1]=FW.riv[k]<.55||FW.shal[k]<.25?255:0;im.data[k*4+3]=255}wc.putImageData(im,0,0);c.drawImage(wet,0,0,N,N);
    c.fillStyle='#00f';c.shadowColor='#00f';c.shadowBlur=1.7*S;cut(sq,-.15);disc(rd,-.1);c.shadowBlur=1.3*S;cut(BR_BUSH,-.5);c.shadowBlur=0;const t=new THREE.CanvasTexture(cv);t.flipY=false;t.generateMipmaps=false;t.minFilter=t.magFilter=THREE.LinearFilter;BRU.uBrM.value=t}

  const g=new THREE.Group(),flatG=l=>mergeGeometries(l.map(q=>q.index?q.toNonIndexed():q),false),build=(fill,out,kind)=>{for(const k in fill){const m=new THREE.Mesh(flatG(fill[k]),brPatch(kind==='far'?Object.assign(mats[k].clone(),{userData:{}}):mats[k],kind));m.castShadow=kind!=='far';m.receiveShadow=true;g.add(m)}
    if(out.length)g.add(new THREE.Mesh(flatG(out),brPatch(new THREE.MeshBasicMaterial({color:0x33303c,side:THREE.BackSide}),kind)))};
  build(near,outN,'wall');build(far,outF,'far');g.add(...BRM.parts);

  /* ---- the ground, with the river cut into it ---- */
  {const n=PHONE.matches?140:168,W=82.6,geo=new THREE.PlaneGeometry(W,W,n,n).rotateX(-PI/2),p=geo.attributes.position,cl=[],A=H(0x54805a),Bc=H(0x3f6a54),M=H(0x6d9460),c=new THREE.Color();
    for(let i=0;i<p.count;i++){const x=p.getX(i),z=p.getZ(i),d=fwAt(FW.riv,x,z),k=clamp((.15-d)/1.15),n1=.5+.25*Math.sin(x*.21+Math.sin(z*.13)*2)+.25*Math.sin(z*.26-x*.08);p.setY(i,-1.05*k*k*(3-2*k));c.copy(Bc).lerp(A,n1).lerp(M,clamp(Math.sin(x*.5+z*.3)*Math.sin(z*.47)-.35)*.8);cl.push(c.r,c.g,c.b)}
    geo.setAttribute('color',new THREE.Float32BufferAttribute(cl,3));geo.computeVertexNormals();const m=new THREE.Mesh(geo,brPatch(new THREE.MeshLambertMaterial({vertexColors:true}),'soil'));m.receiveShadow=true;g.add(m)}
  /* water: only where there is some */
  {const N=FW.N,S=84/(N-1),sheet=(A,lim,y,sh)=>{const pos=[],idx=[],id=new Int32Array(N*N).fill(-1),v=(i,j)=>{const k=j*N+i;if(id[k]<0){id[k]=pos.length/3;pos.push(i*S-42,y,j*S-42)}return id[k]};
      for(let j=0;j<N-3;j+=3)for(let i=0;i<N-3;i+=3){if(Math.min(A[j*N+i],A[j*N+i+3],A[(j+3)*N+i],A[(j+3)*N+i+3])>lim)continue;const a=v(i,j),b=v(i+3,j),c=v(i,j+3),d=v(i+3,j+3);idx.push(a,c,b,b,c,d)}
      const q=new THREE.BufferGeometry();q.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));q.setIndex(idx);
      const m=new THREE.Mesh(q,new THREE.ShaderMaterial({transparent:!!sh,depthWrite:!sh,uniforms:{...BRU,uF:{value:FW.tex},uSh:{value:sh}},vertexShader:'varying vec3 brW;void main(){brW=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(brW,1.);}',fragmentShader:BR_GLSL+FW_WATER_FS}));m.renderOrder=sh?1:0;g.add(m)};
    sheet(FW.riv,.5,-.42,0);sheet(FW.shal,.6,.05,1)}
  /* the falls: one curved sheet down the front, one strip on top. It thins out with the cave's roof */
  {const r=RM.falls,mk=(geo,k)=>{const m=new THREE.Mesh(geo,new THREE.ShaderMaterial({transparent:true,depthWrite:false,side:THREE.DoubleSide,uniforms:{uBrT:BRU.uBrT,uRoof:r.fade,uK:{value:k}},vertexShader:'varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader:`varying vec2 v;uniform float uBrT,uRoof,uK;float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5);}float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1.,0.)),f.x),mix(h(i+vec2(0.,1.)),h(i+vec2(1.,1.)),f.x),f.y);}
        void main(){float y=v.y*uK+uBrT*(uK>4.?2.6:1.1),n=vn(vec2(v.x*11.,y*.55))*.6+vn(vec2(v.x*24.+3.,y*1.1))*.4;vec3 c=mix(vec3(.24,.52,.64),vec3(.52,.80,.87),smoothstep(.35,.6,n));c=mix(c,vec3(.90,.97,.98),smoothstep(.62,.72,n));
          float ed=min(v.x,1.-v.x)*8.+n*.8-.4;if(uK>4.)c=mix(c,vec3(.92,.97,.98),1.-smoothstep(.0,.2,v.y+n*.08-.04));gl_FragColor=vec4(c*.92,clamp(ed,0.,1.)*.93*(1.-uRoof*.86));}`}));m.renderOrder=3;g.add(m);return m};
    const s=new THREE.PlaneGeometry(4.7,1,8,12),p=s.attributes.position;for(let i=0;i<p.count;i++){const x=p.getX(i),t=.5-p.getY(i);p.setXYZ(i,-8+x*(1+.12*t),4.15-4.1*Math.pow(t,1.5),-25.5+1.25*Math.pow(t,.6)-.05*x*x)}s.computeVertexNormals();mk(s,5);
    const q=new THREE.PlaneGeometry(4.5,19,1,1).rotateX(-PI/2);q.translate(-8,4.16,-35);mk(q,3.9)}
  /* it all stands on a hill: far below in front, forest up on the cliffs behind */
  {const low=new THREE.Mesh(new THREE.PlaneGeometry(420,420).rotateX(-PI/2).translate(60,-15,60),new THREE.MeshLambertMaterial({color:H(0x2b4a48)}));g.add(low);
    const top=new THREE.Shape();top.moveTo(-160,160);top.lineTo(-R-2.4,160);top.lineTo(-R-2.4,-(-R-2.4));top.lineTo(160,R+2.4);top.lineTo(160,170);top.lineTo(-160,170);
    for(const[w,d,x,z]of[[300,120,40,-R-62.4],[120,300,-R-62.4,20]]){const m=new THREE.Mesh(new THREE.BoxGeometry(w,18,d),new THREE.MeshLambertMaterial({color:H(0x35594c)}));m.position.set(x,-4.9,z);g.add(m)}
    for(const[x,z,ry]of[[0,R+.6,0],[R+.6,0,PI/2]]){const m=new THREE.Mesh(new THREE.BoxGeometry(84,16,1.6),new THREE.MeshLambertMaterial({color:H(0x3a4656)}));m.position.set(x,-8.5,z);m.rotation.y=ry;g.add(m)}}

  /* ---- everything that grows ---- */
  const Kt=ENV.kit,q=new THREE.Quaternion(),one=(grp,geo,mat,list,sh)=>{if(!list.length)return;const m=new THREE.InstancedMesh(geo,mat,list.length);m.castShadow=m.receiveShadow=sh;list.forEach((t,i)=>m.setMatrixAt(i,t));grp.add(m)};
  const plants=new THREE.Group(),woods=new THREE.Group(),turf=new THREE.Group(),bush=[[],[],[]],pines=[[],[]],TR=(x,y,z,a,sx,sy=sx)=>new THREE.Matrix4().compose(new THREE.Vector3(x,y,z),q.setFromAxisAngle(Y,a).clone(),new THREE.Vector3(sx,sy,sx));
  const bushes=[0,1,2].map(i=>Kt.seeded(60+i,()=>Kt.blobCluster({n:40,rx:1,ry:.95,rz:1,leaf:.42,top:['#6fae8b','#62a487','#7db486'][i],bot:'#22504c'})));
  let n=0;for(const b of BR_BUSH){const nx=Math.round(b.hw*2/1.2),nz=Math.round(b.hd*2/1.2);for(let i=0;i<nx;i++)for(let j=0;j<nz;j++){const s=.98+.14*Math.sin(n*2.4);bush[n%3].push(TR(b.x+((i+.5)/nx*2-1)*b.hw+.14*Math.sin(n*5.1),.62,b.z+((j+.5)/nz*2-1)*b.hd+.14*Math.sin(n*3.7),n*1.7,s*.95,s*1.15));n++}}
  bushes.forEach((b,i)=>one(plants,b,brPatch(Kt.hedgeMat(),'bush'),bush[i],true));Kt.tileInstances(plants,14);
  /* a dark pine: four skirts and a trunk */
  const pine=(lt,dk)=>{const parts=[],T=H(lt),D=H(dk),c=new THREE.Color(),paint=(geo,y0,y1,a,b)=>{const q=geo.index?geo.toNonIndexed():geo,p=q.attributes.position,l=[];for(let i=0;i<p.count;i++){c.copy(a).lerp(b,clamp((p.getY(i)-y0)/(y1-y0)));l.push(c.r,c.g,c.b)}q.setAttribute('color',new THREE.Float32BufferAttribute(l,3));q.computeVertexNormals();q.deleteAttribute('uv');parts.push(q)};
    paint(new THREE.CylinderGeometry(.22,.36,2.4,5).translate(0,1.2,0),0,2.4,H(0x2a2326),H(0x4a3a36));for(let i=0;i<4;i++){const r0=2.3-i*.5,h=2.7-i*.25,y=1.5+i*1.55;paint(new THREE.ConeGeometry(r0,h,7).rotateY(i).translate(0,y+h/2,0),y,y+h,D,T)}return mergeGeometries(parts)};
  Kt.seeded(17,()=>{const rand=Kt.rand,top=R+4.4;let k=0;for(let i=0;i<1200&&k<(PHONE.matches?110:170);i++){const x=(rand()-.5)*170-10,z=(rand()-.5)*170-10,hi=x<-top||z<-top,out=x>R+5||z>R+5;if(!hi&&!out||x>70||z>70)continue;
    if(hi&&(Math.abs(x+8)<4&&z<-top)||hi&&(x>R||z>R))continue;const s=(hi?.95:1.1)+rand()*.6;pines[k++%2].push(TR(x,hi?3.6:-14.6,z,rand()*6,s,s*(.95+rand()*.3)))}});
  const pm=brPatch(Kt.foliageMat(),'far');one(woods,pine(0x5a8f7d,0x1f4146),pm,pines[0],false);one(woods,pine(0x6b9a7f,0x274a48),pm,pines[1],false);Kt.tileInstances(woods,24);
  brPatch(ENV.world.children[1].material,'grass');
  const cA=H(0x4f8a63),cB=H(0x7fb07a),cC=H(0x4a8583);brTurf(turf,Kt.grass,(c,x,z)=>{const n1=clamp(.5+.3*Math.sin(x*.21+Math.sin(z*.13)*2)+.3*Math.sin(z*.26-x*.08)),l=.86+(c.g-.6)*.5;c.copy(cA).lerp(cB,n1).lerp(cC,clamp(Math.sin(x*.17-z*.11)*.6)).multiplyScalar(clamp(l,.75,1.1))},41);Kt.tileInstances(turf,12);
  g.add(plants,woods,turf);

  /* ---- what moves: fire, brew, crows, fireflies, and the moon ---- */
  const glow=(c,o=.9)=>new THREE.MeshBasicMaterial({color:c,transparent:true,opacity:o,depthWrite:false,toneMapped:false});
  const fire=new THREE.Group();[[.62,1.5,0xe8661c],[.42,1.15,0xffa62e],[.22,.75,0xffe08a]].forEach(([r,h,c],i)=>{const m=new THREE.Mesh(new THREE.ConeGeometry(r,h,6,1,true).translate(0,h/2,0),glow(c,.9));m.renderOrder=4+i;fire.add(m)});fire.position.set(-9.6,.2,29);g.add(fire);
  const bub=new THREE.InstancedMesh(new THREE.IcosahedronGeometry(.17,0),glow(0xc8f57a,.95),6);bub.frustumCulled=false;bub.position.set(RM.hut.x-.2,1.2,RM.hut.z+.2);g.add(bub);
  const wing=new THREE.BufferGeometry();wing.setAttribute('position',new THREE.Float32BufferAttribute([0,.05,.3,0,.05,-.28,.78,.5,-.14, 0,.05,-.28,0,.05,.3,-.78,.5,-.14],3));
  const crowB=mergeGeometries([new THREE.OctahedronGeometry(.2).scale(.8,.85,1.5).translate(0,.12,0),new THREE.OctahedronGeometry(.13).translate(0,.3,.26),new THREE.ConeGeometry(.05,.18,4).rotateX(PI/2).translate(0,.28,.44),new THREE.ConeGeometry(.13,.42,3).rotateX(-PI/2).scale(1,.35,1).translate(0,.12,-.42)].map(q=>(q.index?q.toNonIndexed():q)));
  const spots=[[17.6,-16.6],[-16,-20.4],[31,27],[-22.6,8.4],[-3,23.4],[21,1.6]],crows=new THREE.InstancedMesh(wing,new THREE.MeshBasicMaterial({color:0x1d2130,side:THREE.DoubleSide}),spots.length*5);const crowM=new THREE.InstancedMesh(crowB,mats.dark.clone(),spots.length*5);crowM.material.uniforms.uB.value.set('#4a4f6b');crowM.material.uniforms.uE.value.set('#141725');crowM.castShadow=true;crows.frustumCulled=crowM.frustumCulled=false;g.add(crows,crowM);FW.crowB=crowM;
  FW.crows=spots.map(([x,z],f)=>({x,z,t:-1,wait:0,b:[...Array(5)].map((_,i)=>{const a=i*2.5+f;return{x:x+Math.cos(a)*(.5+.3*i),z:z+Math.sin(a)*(.5+.3*i),a:a*2,v:4.5+i*.5,p:i*1.3}})}));
  const FN=46,fp=new Float32Array(FN*3),fr=[];for(let i=0;i<FN;i++){let x,z;do{x=rr(-37,37);z=rr(-37,37)}while(brInWall(x,z,1));fr.push([x,rr(.8,2.2),z,rr(0,6)])}const fg=new THREE.BufferGeometry();fg.setAttribute('position',new THREE.BufferAttribute(fp,3));
  const flies=new THREE.Points(fg,new THREE.PointsMaterial({map:SMOKE_T,color:0xe9ff9c,size:.42,transparent:true,opacity:.85,depthWrite:false,blending:THREE.AdditiveBlending,toneMapped:false}));flies.frustumCulled=false;g.add(flies);
  const moon=new THREE.Group(),disc=new THREE.Mesh(new THREE.CircleGeometry(15,40),new THREE.MeshBasicMaterial({color:0xfdf3d6,fog:false,toneMapped:false})),halo=new THREE.Sprite(new THREE.SpriteMaterial({map:SMOKE_T,color:0xbfd8ee,transparent:true,opacity:.5,depthWrite:false,fog:false}));halo.scale.setScalar(78);moon.add(halo,disc);
  for(const[x,y,r]of[[-4,4,3.2],[5,-2,2.4],[-1,-6,2],[6,6,1.5]]){const m=new THREE.Mesh(new THREE.CircleGeometry(r,20),new THREE.MeshBasicMaterial({color:0xe9dcba,fog:false,toneMapped:false}));m.position.set(x,y,.1);moon.add(m)}moon.position.set(-118,62,-150);moon.lookAt(0,0,0);moon.traverse(o=>o.renderOrder=-1);g.add(moon);
  /* the skull's eyes, its fire and the ground it has burnt before; the light that rises in the pot */
  {const S=FW_SKULL,e=new THREE.Group();e.position.set(27.2,0,22.2);e.rotation.y=S.a;for(const q of[-1,1]){const m=new THREE.Mesh(new THREE.OctahedronGeometry(.6),glow(0x7dffe0,.9));m.position.set(q*1.3,2,.95);m.renderOrder=4;e.add(m)}g.add(e);
    const sc=new THREE.Mesh(new THREE.CircleGeometry(1,28).rotateX(-PI/2),new THREE.MeshBasicMaterial({color:0x10201f,transparent:true,opacity:.34,depthWrite:false}));sc.scale.set(S.w,1,S.len/2);sc.rotation.y=S.a;sc.position.set(S.x+Math.sin(S.a)*S.len/2,.045,S.z+Math.cos(S.a)*S.len/2);sc.renderOrder=1;g.add(sc);
    const cone=(r,h,c,o)=>{const m=new THREE.InstancedMesh(new THREE.ConeGeometry(r,h,6,1,true).translate(0,h/2,0),glow(c,o),16);m.frustumCulled=false;m.visible=false;m.renderOrder=5;g.add(m);return m};
    const pot=new THREE.Mesh(new THREE.CircleGeometry(1,20).rotateX(-PI/2),glow(0xf2ffb0,.85));pot.position.set(RM.hut.x-.2,1.27,RM.hut.z+.2);pot.renderOrder=4;pot.visible=false;g.add(pot);
    Object.assign(FW,{eyes:e,flame:[cone(.85,2,0x1c9c8c,.6),cone(.45,1.4,0x8fe8cf,.6)],pot})}
  FW.fire=fire;FW.bub=bub;FW.crowM=crows;FW.flies=[fg,fr];
  g.visible=false;scene.add(g);BRM.g=g}

/* ---- what you can play with ---- */
/* bounce mushroom: up and over, to a fixed spot on the other side. Whoever owns the hero moves it; the other phone only draws the height */
function fwHop(u,i,net){
  const p=FW.pads[i];if(!p)return;p.sq=1;const d=Math.hypot(p.to[0]-u.x,p.to[1]-u.z);u.hop={x0:u.x,z0:u.z,x:p.to[0],z:p.to[1],t:0,len:.42+d*.036,h:2.6+d*.2,net};
  if(brNear(p.x,p.z)){ringFx(p.x,p.z,0xff9a84,.6,2.6,.4,.9);sfx('roll');sfx('spit')}if(!net){u.roll=u.rollT=0;if(MP.on)netSend({v:[u===P?DUO.my:u.id,i]})}}
function fwHops(dt){
  for(const p of FW.pads){p.sq*=Math.exp(-3.4*dt);const w=p.sq*Math.cos(p.sq*16);p.g.scale.set(1+.22*w,Math.max(.25,1-.6*w+.03*Math.sin(FW.t*2.4+p.x)),1+.22*w)}
  for(const u of[P,...BR.bots]){const me=u===P,up=me?P.alive:u.state!=='dead',h=u.hop;
    if(h){h.t+=dt;const k=clamp(h.t/h.len);u.hopY=up?4*h.h*k*(1-k):0;if(!h.net&&up){u.x=h.x0+(h.x-h.x0)*k;u.z=h.z0+(h.z-h.z0)*k;u.vx=u.vz=u.kx=u.kz=0}
      if(k>=1||!up){u.hop=null;u.hopY=0;u.hopT=G.time+.5;if(up&&brNear(u.x,u.z)){ringFx(u.x,u.z,0xd9c49a,.4,1.9,.35,.7);for(let i=0;i<5;i++)trail(u.x+rnd(-.7,.7),.3,u.z+rnd(-.7,.7),'nature',.4,1.2);if(me||u.shown)sfx('slam')}if(!me){u.path=null;u.pathT=0}}
      continue}
    if(!up||u.net||BR.hold>0||BR.over||G.time<(u.hopT||0)||brUlting(me?BR.me:u)||(me?BR.rootT>0:u.root>0||u.stun>0||u.frozen>0||brHeldBy(u)))continue;
    const i=FW.pads.findIndex(p=>Math.hypot(p.x-u.x,p.z-u.z)<1.15);if(i>=0)fwHop(u,i)}}
/* the dragon: cross in front of its mouth and it wakes. Eyes first, then a second later the fire. It never looks who it burns */
const fwIn=u=>{const S=FW_SKULL,dx=u.x-S.x,dz=u.z-S.z,f=dx*Math.sin(S.a)+dz*Math.cos(S.a),q=dx*Math.cos(S.a)-dz*Math.sin(S.a);return f>-.3&&f<S.len&&Math.abs(q)<S.w};
function fwRoar(){const S=FW_SKULL;FW.skT=0;FW.skHit=new Set();if(brNear(S.x,S.z)){brTeleLane(S.x,S.z,S.a,S.len,.95);sfx('rumble')}}
function fwSkull(dt){
  const S=FW_SKULL,us=[P,...BR.bots].filter(u=>(u===P?P.alive:u.state!=='dead')&&!u.hop);let on=0;
  if(FW.skT<0){FW.skCd-=dt;if(FW.skCd<=0&&BR.hold<=0&&!BR.over&&(!MP.on||MP.host)&&us.some(fwIn)){fwRoar();if(MP.on)netSend({g:1})}}
  else{const t0=FW.skT,t=FW.skT+=dt;if(t0<.95&&t>=.95&&brNear(S.x,S.z)){sfx('roar');if(Math.hypot(P.x-S.x,P.z-S.z)<13)shake=Math.max(shake,.16)}
    on=clamp((t-.95)/.14)*clamp((1.85-t)/.3);
    if(t>=1&&t<1.6&&!BR.over)for(const u of us){if(FW.skHit.has(u)||u.net||!fwIn(u))continue;if(u===P?P.roll>0:u.rollT>0||brInvul(u))continue;FW.skHit.add(u);u.kx+=Math.sin(S.a)*8;u.kz+=Math.cos(S.a)*8;
      if(u===P)brHurtMe(30,null,S.x,S.z,'gem');else{u.hp-=30;u.hitT=G.time;u.flash.value=1;if(u.shown)popNum(u.x,2.9,u.z,30,'');if(u.hp<=0)brFell(u,null)}}
    if(t>1.9){FW.skT=-1;FW.skCd=5}}
  const wake=FW.skT<0?(FW.skCd<=0?.62+.1*Math.sin(FW.t*1.8):.25):clamp(FW.skT/.7)*1.05;for(const m of FW.eyes.children){m.scale.setScalar(Math.max(.01,wake));m.rotation.y=FW.t}
  FW.flame.forEach((m,j)=>{m.visible=on>.01;if(!m.visible)return;for(let i=0;i<16;i++){const k=(i/16+FW.t*1.9)%1,f=.3+k*(S.len-.6),q=Math.sin(i*2.4+FW.t*7)*S.w*(.25+.45*k),y=j*.15;
    fwM.compose(fwP.set(S.x+Math.sin(S.a)*f+Math.cos(S.a)*q,y,S.z+Math.cos(S.a)*f-Math.sin(S.a)*q),fwQ.setFromEuler(fwE.set(.5,S.a,Math.sin(i+FW.t*9)*.25)),fwS.setScalar(on*(.6+.75*Math.sin(Math.PI*(.12+.88*k)))));m.setMatrixAt(i,fwM)}m.instanceMatrix.needsUpdate=true})}
/* the cauldron: stand by it for a moment and it gives you something, then it has to brew again */
function fwPot(dt){
  const{x,z}=FW.pot.position;FW.potCd-=dt;const by=FW.potCd<=0&&BR.hold<=0&&!BR.over&&[P,...BR.bots].some(u=>(u===P?P.alive:u.state!=='dead')&&Math.hypot(u.x-x,u.z-z)<2.7);
  FW.potK=clamp(FW.potK+dt*(by?1/1.6:-1.2));FW.pot.visible=FW.potK>.02;FW.pot.scale.setScalar(Math.max(.01,FW.potK));if(FW.potK<1)return;
  FW.potK=0;FW.potCd=20;const near=brNear(x,z);if(near){ringFx(x,z,0xc8f57a,1,3,.5,.9);for(let i=0;i<9;i++)trail(x+rnd(-.8,.8),rnd(1.2,2.6),z+rnd(-.8,.8),'nature',.6,1.6);sfx('chest')}
  if(!MP.on||MP.host){const s=brSpot(x,z,3,.8),k=brBag();brDrop(k,brRoll(k,.75),s.x,s.z,true)}}
/* rivals use the mushrooms too when that is the shorter way */
function fwShort(u,x,z){
  if(BR_MAP.id!=='forest'||!FW.pads||u.hop)return null;const D=Math.hypot(x-u.x,z-u.z);if(D<7||brWalk(u.x,u.z,x,z,.6))return null;
  for(const p of FW.pads){const d=Math.hypot(p.x-u.x,p.z-u.z);if(d<9&&d+Math.hypot(p.to[0]-x,p.to[1]-z)<D+1&&brWalk(u.x,u.z,p.x,p.z,.6))return p}return null}

const fwM=new THREE.Matrix4(),fwQ=new THREE.Quaternion(),fwE=new THREE.Euler(0,0,0,'YXZ'),fwP=new THREE.Vector3(),fwS=new THREE.Vector3();
function fwTick(dt){
  const t=FW.t+=dt;FW.fire.children.forEach((m,i)=>{m.scale.set(1+.1*Math.sin(t*9+i),1+.16*Math.sin(t*(11+i*3)+i)+.1*Math.sin(t*23+i),1);m.rotation.y=t*(1.5+i)});
  for(let i=0;i<6;i++){const k=(t*.55+i/6)%1,a=i*2.2+Math.floor(t*.55+i/6);fwM.compose(fwP.set(Math.cos(a)*.6,k*.9,Math.sin(a)*.6),fwQ.identity(),fwS.setScalar(Math.sin(k*Math.PI)*(FW.potCd>0?.4:1.25)));FW.bub.setMatrixAt(i,fwM)}FW.bub.instanceMatrix.needsUpdate=true;
  {const[g,r]=FW.flies,p=g.attributes.position;for(let i=0;i<r.length;i++){const q=r[i];p.setXYZ(i,q[0]+Math.sin(t*.5+q[3])*1.2,q[1]+Math.sin(t*.9+q[3]*2)*.4+(Math.sin(t*1.3+q[3]*5)<-.4?-9:0),q[2]+Math.cos(t*.4+q[3]*3)*1.2)}p.needsUpdate=true}
  /* crows sit in the grass until a hero comes close: a flock going up tells you where somebody is */
  let n=0;for(const f of FW.crows){if(f.t<0){f.wait-=dt;if(f.wait<=0&&BR.on&&BR.hold<=0){const u=P.alive&&Math.hypot(P.x-f.x,P.z-f.z)<4.6?P:BR.bots.find(b=>b.state!=='dead'&&Math.hypot(b.x-f.x,b.z-f.z)<4.2);if(u){f.t=0;f.a=Math.atan2(f.x-u.x,f.z-u.z)}}}else if((f.t+=dt)>5){f.t=-1;f.wait=16}
    for(const b of f.b){const up=f.t<0?0:Math.max(0,f.t-b.p*.05),a=(f.a||0)+(b.p-2.6)*.22,hop=f.t<0?Math.max(0,Math.sin(t*1.7+b.p*3)-.93)*1.4:0,d=up*b.v,gone=f.t<0&&f.wait>1?0:f.t<0?1-clamp(f.wait):1;
      fwE.set(f.t<0?.9*Math.max(0,Math.sin(t*2.1+b.p*5)-.5):-.35,f.t<0?b.a:a,0);fwM.compose(fwP.set(b.x+Math.sin(a)*d,.06+hop+up*2.7+up*up*.5,b.z+Math.cos(a)*d),fwQ.setFromEuler(fwE),fwS.setScalar(gone*1.45));FW.crowB.setMatrixAt(n,fwM);fwS.set(1,Math.sin(t*19+b.p*4)*1.3,1).multiplyScalar(f.t<0?0:gone*1.45);fwM.compose(fwP,fwQ,fwS);FW.crowM.setMatrixAt(n++,fwM)}}
  FW.crowB.instanceMatrix.needsUpdate=true;
  FW.crowM.instanceMatrix.needsUpdate=true;
  if(BR.on){fwHops(dt);fwSkull(dt);fwPot(dt)}}
BR_MAPS.forest={id:'forest',name:'the hollow wood',at:'past the north wall',ground:true,build:()=>fwBuild(),tick:dt=>fwTick(dt),reset(){FW.skT=-1;FW.skCd=2;FW.potCd=0;FW.potK=0;for(const u of[P,...BR.bots]){u.hop=null;u.hopY=u.hopT=0}for(const f of FW.crows){f.t=-1;f.wait=0}},garden:{x:FW_POND[0],z:FW_POND[1]},pests:['wolf','bones','shroom'],lists:null,g:null,mask:null,water:null};
