'use strict';
/* ================= royale: what every newer map is made with =================
   brWorld() turns a description (rooms, bushes, roads, colours and a build function) into a place to fight in, with the same builder, roofs, outlines,
   shadows and light as the court and the wood. Below it: the things you can play with that more than one map uses. A jump (mushroom, cannon, carpet) is
   always the same jump, and whatever happens on a map is said once, by one phone, and played on both.
   Rules all of them keep: every door has a straight road to it, lit paving and two lamps; few props, more things to use; nothing dark, nothing hidden in fog. */
const bwRoad=l=>l.length<3?l.map(([x,z])=>new THREE.Vector3(x,0,z)):new THREE.CatmullRomCurve3(l.map(([x,z])=>new THREE.Vector3(x,0,z)),false,'centripetal').getPoints(l.length*8);
const bwArc=(r,a0,a1,n=28)=>[...Array(n+1)].map((_,i)=>{const a=(a0+(a1-a0)*i/n)*Math.PI/180;return[Math.cos(a)*r,Math.sin(a)*r]});
const bwHex=v=>new THREE.Color().setHex(v,THREE.LinearSRGBColorSpace);
const bwGlow=(c,o=.9)=>new THREE.MeshBasicMaterial({color:c,transparent:true,opacity:o,depthWrite:false,toneMapped:false,side:THREE.DoubleSide});
const BW_GLSL=`float lh(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5);}
float ln(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(lh(i),lh(i+vec2(1.,0.)),f.x),mix(lh(i+vec2(0.,1.)),lh(i+vec2(1.,1.)),f.x),f.y);}
`;
/* a pine for the hills behind: four skirts and a trunk */
function bwPine(lt,dk,cap=null){
  const parts=[],T=bwHex(lt),D=bwHex(dk),c=new THREE.Color(),paint=(geo,y0,y1,a,b)=>{const q=geo.index?geo.toNonIndexed():geo,p=q.attributes.position,l=[];for(let i=0;i<p.count;i++){c.copy(a).lerp(b,clamp((p.getY(i)-y0)/(y1-y0)));l.push(c.r,c.g,c.b)}q.setAttribute('color',new THREE.Float32BufferAttribute(l,3));q.computeVertexNormals();q.deleteAttribute('uv');parts.push(q)};
  paint(new THREE.CylinderGeometry(.22,.36,2.4,5).translate(0,1.2,0),0,2.4,bwHex(0x3a2f33),bwHex(0x5a4640));
  for(let i=0;i<4;i++){const r0=2.3-i*.5,h=2.7-i*.25,y=1.5+i*1.55;paint(new THREE.ConeGeometry(r0,h,7).rotateY(i).translate(0,y+h/2,0),y,y+h,D,T);if(cap!==null)paint(new THREE.ConeGeometry(r0*.66,h*.62,7).rotateY(i).translate(0,y+h*.72,0),y,y+h,bwHex(cap),bwHex(cap))}
  return mergeGeometries(parts)}

function brWorld(d){
  const PI=Math.PI,Y=new THREE.Vector3(0,1,0),M=BR_MAPS[d.id],R=BR_ARENA+.9,g=new THREE.Group();
  BR_ROOMS.push(...d.rooms.map(r=>Object.assign(r,{fade:{value:0},roof:null,doors:[],shade:undefined})));
  BR_BUSH.push(...d.bush.map(([x,z,w,h])=>({x,z,hw:w/2,hd:h/2})));
  let sd=d.seed;const rr=(a,b)=>a+(b-a)*((sd=(sd*16807)%2147483647)/2147483647);
  const mats={};for(const k in d.mats){mats[k]=gemMat(...d.mats[k],.1);mats[k].uniforms.uSpec.value=0}
  const near={},far={},outN=[],outF=[],kit=brKit({near,outN,mats}),{at,into,add,B,C,K,O,I,wall,seg,roof,done}=kit,D=PI/180;
  /* one sign for every door, whatever the building is made of: warm paving you can see from any side, two tall lamps, an open doorway with light in it */
  const post=(x,z)=>{add('dark',C(.2,.24,.4,7),x,.2,z);add('dark',C(.11,.13,3.1,6),x,1.55,z);add('gold',C(.42,.42,.14,6),x,3.08,z);add('lit',O(.46),x,3.62,z,0,0,0,[1,1.3,1]);add('gold',K(.4,.4,6),x,4.33,z)};
  const sign=(x,z,dir,w,n=4)=>{at(x,0,z,0,dir,0,()=>{for(let i=0;i<n;i++)add(i%2?'slab':'lit',B(w*(.82-i*.07),.07,.66),0,.06,1+i*.95,0,0,0,1,false);for(const q of[-1,1])post(q*(w/2+.45),3)});BR_LAMPS.push({x:x+Math.sin(dir)*3,z:z+Math.cos(dir)*3,c:d.lamp||[1,.72,.32],r:4.4,k:d.lampK||.6})};
  const way=(frame,arch=true,shut=true)=>(r,x,z,dir,w)=>{r.doors.push({x:r.x+x+Math.sin(dir)*1.6,z:r.z+z+Math.cos(dir)*1.6});sign(x,z,dir,w);at(x,0,z,0,dir,0,()=>{if(r.open||!shut){frame&&frame(w);return}
    roof(r,()=>{if(arch){add('mouth',C(w*.5,w*.5,.1,14),0,.5,.3,PI/2,0,0,[1,1,1.25],false);add('mouth',B(w,.9,.1),0,.4,.3,0,0,0,1,false);add('lit',C(w*.37,w*.37,.1,14),0,.42,.4,PI/2,0,0,[1,1,1.25],false);add('lit',B(w*.74,.6,.1),0,.3,.4,0,0,0,1,false)}
      else{add('mouth',B(w+.1,2.7,.1),0,1.35,.3,0,0,0,1,false);add('lit',B(w-.7,2.1,.1),0,1.05,.4,0,0,0,1,false)}frame&&frame(w)})})};
  /* a round wall of n pieces with doors in it. piece(front, i, width) is drawn at each spot, its z pointing out */
  const drum=(r,doors,n,piece,frame,{gap=1,t=.6,w=3.5,arch=true,low=false}={})=>{const st=360/n,isDoor=q=>doors.some(e=>Math.abs(((q-e+540)%360)-180)<st*(gap+.5)),L=2*r.hw*Math.sin(st*D/2),on=[];
    for(let i=0;i<n;i++){const q=i*st;on.push(!isDoor(q));if(isDoor(q))continue;const a=q*D,x=Math.cos(a)*r.hw,z=Math.sin(a)*r.hw;if(!low)wall(r.x+x,r.z+z,Math.max(1.1,L*.9),Math.max(1.1,L*.9),{sight:true});at(x,0,z,0,PI/2-a,0,()=>piece(x+z>1,i,L+.06))}
    for(let i=0;i<n;i++){if(!on[i])continue;const e=o=>[r.x+Math.cos((i+o)*st*D)*r.hw,r.z+Math.sin((i+o)*st*D)*r.hw],a=e(on[(i+n-1)%n]?-1:-.15),b=e(on[(i+1)%n]?.42:.15);seg(...a,...b,t)}
    for(const q of doors){const a=q*D;way(frame,arch)(r,Math.cos(a)*(r.hw+.2),Math.sin(a)*(r.hw+.2),PI/2-a,w)}};
  const boulder=(x,z,r,cap,solid=true)=>{add('rock',I(r,0),x,r*.42,z,r*3,x,0,[1,.82,1]);if(cap)add(cap,I(r*.76,1),x-.08*r,r*.9,z-.08*r,0,x,0,[1,.42,1]);if(solid)wall(x,z,r*1.8,r*1.8,{round:r*.92})};
  const T={...kit,PI,D,R,mats,rr,g,post,sign,way,drum,boulder,far:fn=>into({fill:far,out:outF},fn),lampAt:(x,z,c,r,k)=>BR_LAMPS.push({x,z,c,r,k})};
  d.build(T);done();brFillGaps();

  /* ---- red: roads, green: where nothing grows, blue: the shade under things ---- */
  {const N=840,cv=document.createElement('canvas');cv.width=cv.height=N;const c=cv.getContext('2d',{willReadFrequently:true}),S=N/(BR_MASK*2),a=v=>(v+BR_MASK)*S;c.fillStyle='#000';c.fillRect(0,0,N,N);c.lineCap=c.lineJoin='round';c.strokeStyle=c.fillStyle='#f00';
    const roads=(c,a,S)=>{for(const[w,...l]of d.paths){c.lineWidth=w*S;c.beginPath();bwRoad(l).forEach((q,i)=>i?c.lineTo(a(q.x),a(q.z)):c.moveTo(a(q.x),a(q.z)));c.stroke()}for(const[x,z,r]of d.plaza||[]){c.beginPath();c.arc(a(x),a(z),r*S,0,PI*2);c.fill()}};roads(c,a,S);
    {const n=168,px=c.getImageData(0,0,N,N).data,A=M.roadMap=new Uint8Array(n*n);for(let j=0;j<n;j++)for(let i=0;i<n;i++)A[j*n+i]=px[(Math.floor((j+.5)*5)*N+Math.floor((i+.5)*5))*4]>90?1:0} /* half a metre a cell */
    c.globalCompositeOperation='lighter';c.fillStyle='#0f0';const cut=(l,p)=>{for(const w of l)c.fillRect(a(w.x-w.hw-p),a(w.z-w.hd-p),(w.hw+p)*2*S,(w.hd+p)*2*S)},disc=(l,p)=>{for(const w of l){c.beginPath();c.arc(a(w.x),a(w.z),Math.max(.1,w.round+p)*S,0,PI*2);c.fill()}},still=BR_WALLS.filter(w=>!w.dyn),sq=still.filter(w=>!w.round),rd=still.filter(w=>w.round);
    cut(sq,.2);disc(rd,.15);cut(BRL.flats,0);c.fillStyle='#00f';c.shadowColor='#00f';c.shadowBlur=1.7*S;cut(sq,-.15);disc(rd,-.1);c.shadowBlur=1.3*S;cut(BR_BUSH,-.5);c.shadowBlur=0;
    const t=new THREE.CanvasTexture(cv);t.flipY=false;t.generateMipmaps=false;t.minFilter=t.magFilter=THREE.LinearFilter;BRU.uBrM.value=t;
    /* the little map: the same roads, and a coral dot on everything that throws you somewhere */
    const p=M.pic=document.createElement('canvas');p.width=p.height=336;const q=p.getContext('2d'),s=4,b=v=>(v+BR_MASK)*s;q.lineCap=q.lineJoin='round';q.strokeStyle=q.fillStyle=d.pic||'rgba(222,206,176,.5)';roads(q,b,s*.85);d.draw&&d.draw(q,b,s);for(const e of M.pads||[]){q.fillStyle='#ff8f7a';q.beginPath();q.arc(b(e.x),b(e.z),1.6*s,0,7);q.fill()}}

  const build=(fill,out,kind)=>{for(const k in fill){const mat=brPatch(kind==='far'?Object.assign(mats[k].clone(),{userData:{}}):mats[k],kind);for(const geo of tileGeos(fill[k])){const m=new THREE.Mesh(geo,mat);m.castShadow=kind!=='far';m.receiveShadow=true;g.add(m)}}
    if(out.length){const om=brPatch(new THREE.MeshBasicMaterial({color:d.ink||BR_LINE,side:THREE.BackSide}),kind);for(const geo of tileGeos(out))g.add(new THREE.Mesh(geo,om))}};
  build(near,outN,'wall');build(far,outF,'far');g.add(...BRM.parts);

  /* ---- the ground: one sheet, painted by the map's own few lines of shader ---- */
  {const W=82.6,geo=new THREE.PlaneGeometry(W,W,84,84).rotateX(-PI/2),p=geo.attributes.position,cl=[],[A,Bc,Cc]=d.soil.map(bwHex),c=new THREE.Color();
    for(let i=0;i<p.count;i++){const x=p.getX(i),z=p.getZ(i),n1=.5+.25*Math.sin(x*.21+Math.sin(z*.13)*2)+.25*Math.sin(z*.26-x*.08);c.copy(Bc).lerp(A,n1).lerp(Cc,clamp(Math.sin(x*.5+z*.3)*Math.sin(z*.47)-.35)*.8);cl.push(c.r,c.g,c.b)}
    geo.setAttribute('color',new THREE.Float32BufferAttribute(cl,3));const mt=new THREE.MeshLambertMaterial({vertexColors:true});mt.userData.land={id:d.id,glsl:d.land};const m=new THREE.Mesh(geo,brPatch(mt,'land'));m.receiveShadow=true;g.add(m)}
  /* it stands on a hill, like the wood: low ground in front, high ground behind, so nothing covers the lens */
  {const low=new THREE.Mesh(new THREE.PlaneGeometry(420,420).rotateX(-PI/2).translate(60,-15,60),new THREE.MeshLambertMaterial({color:bwHex(d.hill[0])}));g.add(low);
    for(const[w,q,x,z]of[[300,120,40,-R-62.4],[120,300,-R-62.4,20]]){const m=new THREE.Mesh(new THREE.BoxGeometry(w,18,q),new THREE.MeshLambertMaterial({color:bwHex(d.hill[1])}));m.position.set(x,-9+(d.shelf??4),z);m.userData.backdrop=1;g.add(m)}
    for(const[x,z,ry]of[[0,R+.6,0],[R+.6,0,PI/2]]){const m=new THREE.Mesh(new THREE.BoxGeometry(84,16,1.6),new THREE.MeshLambertMaterial({color:bwHex(d.hill[2])}));m.position.set(x,-8.5,z);m.rotation.y=ry;g.add(m)}}

  /* ---- what grows ---- */
  const Kt=ENV.kit,q=new THREE.Quaternion(),one=(grp,geo,mat,list,sh)=>{if(!list.length)return;const m=new THREE.InstancedMesh(geo,mat,list.length);m.castShadow=m.receiveShadow=sh;list.forEach((t,i)=>m.setMatrixAt(i,t));grp.add(m)};
  const TR=(x,y,z,a,sx,sy=sx)=>new THREE.Matrix4().compose(new THREE.Vector3(x,y,z),q.setFromAxisAngle(Y,a).clone(),new THREE.Vector3(sx,sy,sx)),plants=new THREE.Group(),bush=[[],[],[]];let n=0;
  for(const b of BR_BUSH){const nx=Math.round(b.hw*2/1.2),nz=Math.round(b.hd*2/1.2);for(let i=0;i<nx;i++)for(let j=0;j<nz;j++){const s=.98+.14*Math.sin(n*2.4);bush[n%3].push(TR(b.x+((i+.5)/nx*2-1)*b.hw+.14*Math.sin(n*5.1),.62,b.z+((j+.5)/nz*2-1)*b.hd+.14*Math.sin(n*3.7),n*1.7,s*.95,s*1.15));n++}}
  [0,1,2].forEach(i=>one(plants,Kt.seeded(60+i,()=>Kt.blobCluster({n:40,rx:1,ry:.95,rz:1,leaf:.42,top:d.leaf[0][i],bot:d.leaf[1]})),brPatch(Kt.hedgeMat(),'bush'),bush[i],true));Kt.tileInstances(plants,14);g.add(plants);
  if(d.pine){const woods=new THREE.Group(),l=[[],[]];woods.userData.backdrop=1;Kt.seeded(17,()=>{const rand=Kt.rand,top=R+4.4;let k=0;for(let i=0;i<1200&&k<(PHONE.matches?80:130);i++){const x=(rand()-.5)*170-10,z=(rand()-.5)*170-10,hi=x<-top||z<-top,out=x>R+5||z>R+5;if(!hi&&!out||x>70||z>70||hi&&(x>R||z>R)||d.clear&&d.clear(x,z))continue;const s=(hi?.95:1.1)+rand()*.6;l[k++%2].push(TR(x,hi?(d.shelf??4)-.4:-14.6,z,rand()*6,s,s*(.95+rand()*.3)))}});
    const pm=brPatch(Kt.foliageMat(),'far');d.pine.forEach((c,i)=>one(woods,bwPine(...c),pm,l[i],false));Kt.tileInstances(woods,24);g.add(woods)}
  if(d.turf){brPatch(ENV.world.children[1].material,'grass');const turf=new THREE.Group(),[cA,cB,cC]=d.turf.map(bwHex);brTurf(turf,Kt.grass,(c,x,z)=>{const n1=clamp(.5+.3*Math.sin(x*.21+Math.sin(z*.13)*2)+.3*Math.sin(z*.26-x*.08)),l=.86+(c.g-.6)*.5;c.copy(cA).lerp(cB,n1).lerp(cC,clamp(Math.sin(x*.17-z*.11)*.6)).multiplyScalar(clamp(l,.75,1.1))},41);Kt.tileInstances(turf,12);g.add(turf)}
  d.live&&d.live(T);g.visible=false;scene.add(g);BRM.g=g}
/* are you on a road? (the sand worm cannot come up through stone) */
const brOnRoad=(x,z)=>{const A=BR_MAP.roadMap,i=Math.floor((x+BR_MASK)*2),j=Math.floor((z+BR_MASK)*2);return!!A&&i>=0&&j>=0&&i<168&&j<168&&A[j*168+i]===1};

/* ---- everybody who is up, and whether this phone is the one that moves them ---- */
let bwIds=0; /* playing alone nobody has a number, so the map hands them out */
const bwAll=()=>[P,...BR.bots].filter(u=>u===P?P.alive:u.state!=='dead'),bwId=u=>u===P?DUO.my:u.id||(u.sid=u.sid||'s'+(++bwIds)),bwLive=()=>BR.hold<=0&&!BR.over,bwBoss=()=>!MP.on||MP.host;
const bwBusy=u=>u===P?BR.rootT>0||brUlting(BR.me)||brHeldBy(BR.me):u.root>0||u.stun>0||u.frozen>0||brUlting(u)||brHeldBy(u);
const bwRolls=u=>u===P?P.roll>0:u.rollT>0||brInvul(u);
/* something on the map hits a hero: a roll goes through it. Each phone hurts only the heroes it moves */
function bwHit(u,n,x,z,kick=0,src=null){
  if(u.net||bwRolls(u))return false;const dx=u.x-x,dz=u.z-z,L=Math.hypot(dx,dz)||1;if(kick){u.kx+=dx/L*kick;u.kz+=dz/L*kick}
  if(!n)return true;if(u===P)brHurtMe(n,src,x,z,'gem');else{u.hp-=n;u.hitT=G.time;u.hitBy=src||u.hitBy;u.flash.value=1;if(u.shown)popNum(u.x,2.9,u.z,n,'');if(u.hp<=0){if(src&&src.isMe&&P.alive)killEnemy(u);else brFell(u,src)}}return true}
/* said by one phone, played on both */
const bwSay=(...a)=>{if(MP.on)netSend({M:a})};
const bwGet=id=>id===DUO.my?P:DUO.ents.get(id)||BR.bots.find(b=>b.sid===id)||null;
/* one clock for everything that moves on its own: the host says the time every few seconds */
function bwClock(S,dt){S.t+=dt;if(MP.on&&MP.host&&(S.said=(S.said||0)-dt)<0){S.said=4;bwSay('t',+S.t.toFixed(2))}return S.t}
/* throw a hero through the air to a clear spot about that far that way */
function bwToss(u,a,d,h=3,len=.75){
  if(u.net||u.hop||u.ride)return;for(let i=0;i<28;i++){const b=a+(i%2?1:-1)*Math.ceil(i/2)*.24,q=d*(1-.02*i),x=u.x+Math.sin(b)*q,z=u.z+Math.cos(b)*q;if(Math.max(Math.abs(x),Math.abs(z))>37.4||brBad(x,z,.7))continue;
    brJump(u,{x,z,len,h});bwSay('j',bwId(u),+x.toFixed(2),+z.toFixed(2),len,h);return true}}
/* the messages every map understands */
function bwHear(S,[k,...a]){
  if(k==='t'){if(Math.abs(S.t-a[0])>.15)S.t=a[0];return true}
  if(k==='s'){const u=bwGet(a[0]);if(u&&u!==P)bwSnowed(u,a[1],true);return true}
  if(k==='j'){const u=bwGet(a[0]);if(u&&u!==P)brJump(u,{x:a[1],z:a[2],len:a[3],h:a[4],net:true});return true}}

/* ---- jumps ---- */
/* o: x, z where you land, len seconds in the air, h how high, wait before it goes (load(u, seconds) runs through it), y0 how high it starts, glide = stay level (a carpet), pad = which one threw you, net = the other phone moves this hero */
function brJump(u,o){u.hop={x0:u.x,z0:u.z,t:-(o.wait||0),...o};if(!o.net&&u===P)P.roll=0;if(!o.net&&u!==P)u.rollT=0}
function brJumps(dt){
  for(const u of[P,...BR.bots]){const h=u.hop;if(!h)continue;const me=u===P,up=me?P.alive:u.state!=='dead',t0=h.t;h.t+=dt;const k=clamp(h.t/h.len),s=h.s?h.s(k):h.glide?k*k*(3-2*k)*.35+k*.65:k;
    u.hopY=!up?0:h.y?h.y(k):h.glide?h.h*Math.min(1,k*7,(1-k)*7)+.12*Math.sin(G.time*5):(h.y0||0)*(1-k)+4*h.h*k*(1-k);
    if(!h.net&&up){u.x=h.x0+(h.x-h.x0)*s;u.z=h.z0+(h.z-h.z0)*s;u.vx=u.vz=u.kx=u.kz=0}
    if(h.t<=0&&h.load&&up)h.load(u,h.t+h.wait);if(t0<=0&&h.t>0&&h.go)h.go(u);if(h.t>0&&h.fly&&up)h.fly(u,k);
    if(k<1&&up)continue;u.hop=u.pose=null;u.hopY=0;u.hopT=G.time+(h.rest||.6);
    if(up&&brNear(u.x,u.z)){ringFx(u.x,u.z,h.dust||0xd9c49a,.4,1.9,.35,.7);for(let i=0;i<5;i++)trail(u.x+rnd(-.7,.7),.3,u.z+rnd(-.7,.7),'gold',.4,1.2);if(me||u.shown)sfx('slam')}if(up&&h.land)h.land(u);if(!me){u.path=null;u.pathT=0}}}
/* the map's pads {x, z, r, to:[[x,z],...], at: which of them now}: step on one and BR_MAP.throw(u, i, k, net) sends you off */
function brPads(){
  if(!bwLive())return;for(const u of bwAll()){if(u.net||u.hop||u.ride||G.time<(u.hopT||0)||bwBusy(u))continue;
    const i=BR_MAP.pads.findIndex(p=>!(p.cd>0)&&Math.hypot(p.x-u.x,p.z-u.z)<p.r);if(i<0)continue;const k=BR_MAP.pads[i].at||0;BR_MAP.throw(u,i,k,false);if(MP.on)netSend({v:[bwId(u),i,k]})}}
/* rivals take one when it is the shorter way */
function brShort(u,x,z){
  if(BR_MAP.id==='forest')return fwShort(u,x,z);if(u.hop)return null;if(BR_MAP.short){const q=BR_MAP.short(u,x,z);if(q)return q}if(!BR_MAP.pads)return null;const D=Math.hypot(x-u.x,z-u.z);if(D<12||u.foe)return null;
  for(const p of BR_MAP.pads){if(p.cd>0)continue;const d=Math.hypot(p.x-u.x,p.z-u.z),t=p.to[p.at||0];if(d<11&&d+Math.hypot(t[0]-x,t[1]-z)<D-7&&brWalk(u.x,u.z,p.x,p.z,.6))return p}return null}
/* places a rival should get out of right now: {x, z, r} */
const brDanger=u=>BR_MAP.danger?BR_MAP.danger.find(q=>Math.hypot(q.x-u.x,q.z-u.z)<q.r+.4):null;
/* how well your feet hold: 1 is ground, less is ice */
const royaleGrip=u=>u.ride?0:BR.on&&BR_MAP.grip&&!u.hop?BR_MAP.grip(u):1;
const bwReset=()=>{toyReset();for(const u of[P,...BR.bots]){u.hop=null;u.hopY=u.hopT=0}for(const p of BR_MAP.pads||[]){p.cd=0;p.at=0}};

/* ---- phones: two places are kept, the one you left longest ago is taken down again (built anew the next time, behind the wash) ---- */
const bwKept=[];
function bwKeep(id){
  if(id==='court')return;const i=bwKept.indexOf(id);if(i>=0)bwKept.splice(i,1);bwKept.push(id);const max=PHONE.matches?1:3;
  while(bwKept.length>max){const M=BR_MAPS[bwKept.shift()],g=M.g;if(!g)continue;if(BRM.curtain&&BRM.curtain.parent===g)g.remove(BRM.curtain);scene.remove(g);const keep=ENV.kit.grass.geometry;g.traverse(o=>{if(o.isInstancedMesh)o.dispose();if(o.geometry&&o.geometry!==keep)o.geometry.dispose()});M.mask&&M.mask.dispose();M.g=M.mask=M.lists=null;brWarmMaps.delete(M.id)}}
const bwM=new THREE.Matrix4(),bwQ=new THREE.Quaternion(),bwE=new THREE.Euler(0,0,0,'YXZ'),bwP=new THREE.Vector3(),bwS=new THREE.Vector3();
const bwPut=(m,i,x,y,z,rx,ry,rz,s)=>{bwM.compose(bwP.set(x,y,z),bwQ.setFromEuler(bwE.set(rx,ry,rz)),Array.isArray(s)?bwS.set(...s):bwS.setScalar(s));m.setMatrixAt(i,bwM)};
