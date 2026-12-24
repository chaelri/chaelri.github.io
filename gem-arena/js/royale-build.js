'use strict';
/* ================= royale: the landmarks =================
   A wheel round the star court. Five of them are places you go into (BR_ROOMS): the roof lifts off, the camera comes closer, everything outside
   goes dark, and nobody outside can see you. The other four are played in the open: planets that sweep past as moving cover, a chess game that keeps
   moving its pieces, and two moon gates that lead to each other.
   Built with the map's own materials, outlines and shadows; brStructures() is called once by brBuildCourt(). */
const BR_ROOMS=[
  {id:'library',name:'the library',x:-24,z:-24,hw:7.5,hd:6.5,tint:[1.16,1.02,.84],loot:[[-5.6,-4.6],[5.2,-4.4],[-5.4,4.2],[.2,-1.2]],guard:['bouncer',.2,.6,'water']},
  {id:'geode',name:'the geode',x:0,z:-27,hw:7,hd:7,round:true,tint:[.98,.84,1.32],loot:[[-4.4,1],[4.4,1],[-1.8,-4.4],[1.8,-4.4]],guard:['bouncer',0,1,'nature']},
  {id:'giant',name:"the giant's heart",x:25,z:-24,hw:7,hd:5.5,tint:[1.18,.92,.95],loot:[[-5,-3.6],[5,-3.6],[-5,3.4]],guard:['golem',0,2.2,'fire']},
  {id:'ship',name:'the skyship',x:0,z:27,hw:8.5,hd:3.7,tint:[1.18,1,.78],loot:[[-7.2,-1.9],[-7.2,1.9],[7,1.9],[2.4,-2.2]],guard:['bouncer',-2,.2,'fire']},
  {id:'glass',name:'the glass house',x:-24,z:24,hw:6.4,hd:6.4,round:true,open:true,tint:[.96,1.1,.94],loot:[[2.6,3.2],[-3.8,2.2]],guard:null}, /* glass: everyone can see in */
];
for(const r of BR_ROOMS)Object.assign(r,{fade:{value:0},roof:null,doors:[]});
const brRoomAt=(x,z)=>{for(const r of BR_ROOMS){const a=x-r.x,b=z-r.z;if(r.round?a*a+b*b<r.hw*r.hw:Math.abs(a)<r.hw&&Math.abs(b)<r.hd)return r}return null};
/* two heroes on different sides of a roofed wall: only through a doorway, close by or when one of them gives itself away */
const brWalled=(v,u)=>{const a=brRoomAt(v.x,v.z),b=brRoomAt(u.x,u.z);return a!==b&&!!(a&&!a.open||b&&!b.open)};
const BR_GATE={x:28,r:2.05};
const BR_BOARD={x:25,z:25,T:2.3,n:6};
const BRL={spin:[],planets:[],pieces:[],heart:null,discs:[],flats:[],room:null,k:0,turn:0,next:null,garden:0}; /* everything that moves */

/* the tools a map is built with: boxes, arches, walls you meet, roofs that lift. Both maps use the same ones, so they share one look */
function brKit({near,outN,mats}){
  const PI=Math.PI,OL=.075,RM=Object.fromEntries(BR_ROOMS.map(r=>[r.id,r]));
  const M4=(x,y,z,rx=0,ry=0,rz=0,s=1)=>new THREE.Matrix4().compose(new THREE.Vector3(x,y,z),new THREE.Quaternion().setFromEuler(new THREE.Euler(rx,ry,rz,'YXZ')),Array.isArray(s)?new THREE.Vector3(...s):new THREE.Vector3(s,s,s));
  let P0=new THREE.Matrix4(),fill=near,out=outN;
  const at=(x,y,z,rx,ry,rz,fn)=>{const o=P0;P0=o.clone().multiply(M4(x,y,z,rx,ry,rz));fn();P0=o};
  const into=(s,fn)=>{const f=fill,o=out;fill=s.fill;out=s.out;fn();fill=f;out=o};
  const fat=(g,s)=>{const c=g.clone();c.computeBoundingBox();const b=c.boundingBox,k=[0,1,2].map(i=>{const h=(b.max.getComponent(i)-b.min.getComponent(i))/2*(s[i]||1);return(h+OL)/Math.max(h,.01)}),m=b.getCenter(new THREE.Vector3());c.translate(-m.x,-m.y,-m.z);c.scale(...k);c.translate(m.x,m.y,m.z);return c};
  const add=(m,g,x=0,y=0,z=0,rx=0,ry=0,rz=0,s=1,line=true,og=null)=>{const sv=Array.isArray(s)?s:[s,s,s],mx=P0.clone().multiply(M4(x,y,z,rx,ry,rz,s));if(line)out.push((og||fat(g,sv)).applyMatrix4(mx));(fill[m]=fill[m]||[]).push(g.applyMatrix4(mx))};
  const B=(w,h,d)=>new THREE.BoxGeometry(w,h,d),C=(r0,r1,h,n=8)=>new THREE.CylinderGeometry(r1,r0,h,n),K=(r,h,n=6)=>new THREE.ConeGeometry(r,h,n),O=r=>new THREE.OctahedronGeometry(r),I=(r,d=1)=>new THREE.IcosahedronGeometry(r,d);
  const ring=(m,R,r,x,y,z,rx=0,ry=0,rz=0,n=28,arc=PI*2,k=6,s=1)=>add(m,new THREE.TorusGeometry(R,r,k,n,arc),x,y,z,rx,ry,rz,s,true,new THREE.TorusGeometry(R,r+OL*.8,k,n,arc));
  const wall=(x,z,w,d,more)=>{const o={x,z,hw:w/2,hd:d/2,...more};BR_WALLS.push(o);return o},seg=(ax,az,bx,bz,t)=>BR_SEGS.push({ax,az,bx,bz,t}),flat=(x,z,hw,hd)=>BRL.flats.push({x,z,hw,hd});
  const meshes=(s,mat,shade)=>{const g=new THREE.Group(),fl=l=>mergeGeometries(l.map(q=>q.index?q.toNonIndexed():q),false);
    for(const k in s.fill){const m=new THREE.Mesh(fl(s.fill[k]),mat(mats[k]));m.castShadow=m.receiveShadow=true;g.add(m)}
    if(s.out.length)g.add(new THREE.Mesh(fl(s.out),shade));return g};
  const ink=()=>new THREE.MeshBasicMaterial({color:BR_LINE,side:THREE.BackSide}),inkM=brPatch(ink(),'wall');
  /* a thing that moves on its own */
  const loose=fn=>{const s={fill:{},out:[]},p=P0;P0=new THREE.Matrix4();into(s,fn);P0=p;const g=meshes(s,m=>brPatch(m,'wall'),inkM);BRM.parts.push(g);return g};
  /* what lifts off when you step inside */
  const roofs=Object.fromEntries(BR_ROOMS.map(r=>[r.id,{fill:{},out:[]}])),roof=(r,fn)=>into(roofs[r.id],fn);

  /* walls with doorways. Sides facing the camera keep only a kerb once the roof is off, so you can see the whole floor */
  const lamp=(x,z,h=2.3)=>{add('dark',B(.34,h,.34),x,h/2,z);add('gold',O(.34),x,h+.42,z,0,0,0,[1,1.3,1])};
  /* every way in looks the same: gold arrows on the ground, a porch with the building's gem over it, light in the opening. The porch lifts with the roof. dir = which way is out */
  const entry=(r,x,z,dir,w,gem,cave)=>{r.doors.push({x:r.x+x+Math.sin(dir)*1.6,z:r.z+z+Math.cos(dir)*1.6});at(x,0,z,0,dir,0,()=>{
    for(let i=0;i<3;i++)for(const q of[-1,1])add('arrow',B(1.15,.05,.36),q*.4,.07,2+i*1.05,0,-q*.72,0,1,false);
    if(r.open){add('trim',B(w+.5,.35,.6),0,2.7,0);add(gem,O(.55),0,3.4,0,0,0,0,[1,1.35,1]);return}
    roof(r,()=>{
      if(cave){ring('rock',2.25,.7,0,.35,1.1,0,0,0,9,PI,5);ring('rock',2.05,.6,0,.3,.2,0,0,0,9,PI,5);for(const[a,k]of[[.5,.9],[1.1,1.3],[1.57,1.7],[2.04,1.3],[2.64,.9]])add(gem,K(.3,k,6),Math.cos(a)*2.9,.35+Math.sin(a)*2.9,1.1,0,0,a-PI/2);
        add('mouth',C(1.95,1.95,.1,16),0,.35,.75,PI/2,0,0,1,false);add('litV',C(1.5,1.5,.1,16),0,.05,.84,PI/2,0,0,1,false);return}
      add('mouth',B(w+.2,2.9,.1),0,1.45,.35,0,0,0,1,false);add('lit',B(w-.7,2.2,.1),0,1.1,.44,0,0,0,1,false);
      for(const q of[-1,1])add('trim',B(.75,3,1),q*(w/2+.3),1.5,.5);add('stone',B(w+2,.5,1.7),0,3.2,.55);add('gold',B(w+1.2,.16,.1),0,3.2,1.42,0,0,0,1,false);add(gem,O(.62),0,4.1,.7,0,0,0,[1,1.35,1])})})};
  const OUT={s:0,n:PI,e:PI/2,w:-PI/2};
  const shell=(r,t,doors,gem,seg,way=entry,light=lamp)=>{for(const side of'nswe'){const ns=side==='n'||side==='s',h=ns?r.hw+t/2:r.hd-t/2,front=side==='s'||side==='e',fix=(ns?r.hd:r.hw)*(front?1:-1),gaps=(doors[side]||[]).slice().sort((a,b)=>a[0]-b[0]);
    const put=(a,b)=>{if(b-a<.2)return;const c=(a+b)/2,x=ns?c:fix,z=ns?fix:c;wall(r.x+x,r.z+z,ns?b-a:t,ns?t:b-a);at(x,0,z,0,ns?0:PI/2,0,()=>seg(b-a,front))};
    let a=-h;for(const[c,w]of gaps){put(a,c-w/2);a=c+w/2;for(const q of[-1,1]){const u=c+q*(w/2+.05);light(ns?u:fix+(front?.65:-.65),ns?fix+(front?.65:-.65):u)}
      way(r,ns?c:fix+(front?.6:-.6),ns?fix+(front?.6:-.6):c,OUT[side],w,gem)}put(a,h)}};
  /* roofs last: one group per room, with its own fade */
  const done=()=>{for(const r of BR_ROOMS){const s=roofs[r.id];if(!s.out.length)continue;const pt=m=>{const c=m.clone();c.userData={room:r};return brPatch(c,'roof')};const k=ink();k.userData={room:r};r.roof=meshes(s,pt,brPatch(k,'roof'));BRM.parts.push(r.roof)}};
  return{PI,OL,RM,at,into,add,B,C,K,O,I,ring,wall,seg,flat,loose,roof,lamp,entry,OUT,shell,done}}

function brStructures({near,outN,mats}){
  Object.assign(mats,{vio:gemMat('#b99bf2','#5b3aa8',1),pink:gemMat('#ff9cc4','#c02a72',1),aqua:gemMat('#8ff0f5','#1a8aa6',1),brass:gemMat('#f3c765','#9a6716',.9),wood:gemMat('#a9774a','#5f3c22',.15),woodL:gemMat('#c99a62','#80552f',.15),
    page:gemMat('#fff4dc','#d8c39a',.1),red:gemMat('#d9566b','#8a2338',.3),blue:gemMat('#5f8fd0','#2b4a86',.3),leafy:gemMat('#6fae5b','#2f6135',.2),night:gemMat('#5a4a63','#2c2233',.4),rock:gemMat('#8f7fa6','#44375a',.35),
    cloth:gemMat('#79d3c3','#2f8377',.25),clothR:gemMat('#fff1dc','#d9bf97',.2),rug:gemMat('#b8475c','#7a2036',.05),glow:gemMat('#6b5590','#3d2c60',.5),arrow:gemMat('#ffe9a8','#e0b050',0),mouth:gemMat('#33222f','#1a1118',0),lit:gemMat('#ffb65c','#d07a2c',0),litV:gemMat('#c79bff','#7a48c8',0)});
  for(const m of Object.values(mats))m.uniforms.uSpec.value=0; /* buildings are matte: the gem twinkle and white glints read as glowing, keep them for heroes and loot */
  const{PI,OL,RM,at,into,add,B,C,K,O,I,ring,wall,seg,flat,loose,roof,lamp,entry,OUT,shell,done}=brKit({near,outN,mats});
  const book=(w,h,d,col,x,y,z,rx,ry,rz)=>at(x,y,z,rx,ry,rz,()=>{add(col,B(w,.16,d),0,h/2-.08,0);add(col,B(w,.16,d),0,-h/2+.08,0);add(col,B(.22,h,d),-w/2+.06,0,0);add('page',B(w-.35,h-.3,d-.24),.05,0,0,0,0,0,1,false);
    for(const q of[-.3,.3])add('gold',B(.1,h+.04,.16),-w/2-.05,0,d*q,0,0,0,1,false)});
  const COLS=['blue','rose','red','teal','vio','page','leafy'];let bk=0;
  const shelf=(L,h0,d)=>{let x=-L/2;while(x<L/2-.1){const t=Math.min(L/2-x,.55+.18*(bk%3)),h=h0+[0,.45,-.2,.25,.6][bk%5];at(x+t/2,h/2,0,0,0,PI/2,()=>book(h,t-.06,d,COLS[bk%7],0,0,0,0,0,0));x+=t;bk++}};
  const crys=(m,r,h,x,z,tx,tz,y=0)=>at(x,y,z,tz,0,-tx,()=>{add(m,C(r*.8,r,h,6),0,h/2-.2,0);add(m,K(r,r*1.5,6),0,h-.2+r*.75,0)});
  const clump=(m,x,z,s)=>{crys(m,.5*s,1.8*s,x,z,.12,.05);crys(m,.34*s,1.1*s,x+.6*s,z+.2*s,.5,.1);crys(m,.3*s,.95*s,x-.55*s,z+.1*s,-.5,.1)};

  /* ---- centre: the star machine. Three gem planets sweep round the court on brass arms ---- */
  add('trim',C(3.1,2.9,.3,12),0,.15,0);add('stone',C(2.3,2,.5,12),0,.5,0);add('brass',C(.55,.32,2.3,8),0,1.8,0);wall(0,0,3.4,3.4,{round:1.7});flat(0,0,3,3);
  for(let i=0;i<4;i++){const a=i/4*PI*2;add('gold',B(.4,.08,1.3),Math.cos(a)*7,.05,Math.sin(a)*7,0,-a+PI/2,0,1,false)}
  for(const[a,b]of[[1,1],[1,-1],[-1,1],[-1,-1]])at(a*8.6,0,b*8.6,0,0,0,()=>{add('trim',C(1.1,.95,.5,8),0,.25,0);add('stone',C(.8,.55,1.5,8),0,1.2,0);add('brass',C(.8,.8,.2,8),0,2.05,0);add(a*b>0?'aqua':'pink',O(.62),0,3,0,0,.4,0,[1,1.35,1]);wall(a*8.6,b*8.6,1.9,1.9,{round:1})});
  BRL.planets=[[5.4,0,1.15,'pink'],[5.4,2.1,.95,'aqua'],[5.4,4.2,1.05,'vio']].map(([r,o,s,m])=>({r,o,s,m,w:wall(r,0,1.9,1.9,{dyn:true,round:.95})}));
  BRL.arms=loose(()=>{for(const{r,o,s,m}of BRL.planets)at(0,0,0,0,-o,0,()=>{add('brass',B(r,.2,.24),r/2,2.95,0);add('brass',C(.12,.12,1.2,6),r,2.4,0);add(m,I(s,1),r,s+.15,0,.3,.4,.2);if(m==='vio')ring('brass',s*1.5,.09,r,s+.15,0,PI/2.5,0,0,20)})});
  const core=loose(()=>{add('gold',I(.85,0),0,0,0);ring('brass',1.25,.07,0,0,0,.5,0,0);ring('brass',1.6,.07,0,0,0,1.4,.6,0)});core.position.y=3.4;BRL.spin=[[core,.25,.5,.1]];

  /* ---- west and east: moon gates. Walk into one and you step out of the other ---- */
  for(const s of[-1,1])at(s*BR_GATE.x,0,0,0,PI/2,0,()=>{const R=2.55,h=2.1;ring('stone',R,.5,0,h,0,0,0,0,18,PI*2,4);ring('trim',R-.42,.14,0,h,0,0,0,0,18,PI*2,4);
    for(const q of[-1,1]){add('stone',B(1.7,2.6,1.1),q*3.5,1.3,0);add('trim',B(1.95,.26,1.35),q*3.5,2.7,0);add('stoneD',B(1.5,1.5,1),q*5,.75,0);add('stoneD',B(.9,.7,.9),q*6.1,.35,0);wall(s*BR_GATE.x,q*4.3,1.2,3.4);add('leafy',I(.42,0),q*3.7,2.95,.1,0,q,0,[1,.6,.8]);add('teal',O(.3),q*1.6,h+R-.35,0)}
    add('gold',O(.5),0,h+R+.55,0,0,.4,0,[1,1.4,1]);for(const z of[-3.4,-1.8,1.8,3.4])add('stoneD',C(1.05,1,.12,7),z*.1,.05,z,0,z,0,1,false)});

  /* ---- north west: the library. The walls are books, the roof is one lying face down ---- */
  {const r=RM.library;at(r.x,0,r.z,0,0,0,()=>{
    add('woodL',B(r.hw*2,.06,r.hd*2),0,.04,0,0,0,0,1,false);add('rug',B(8.4,.05,5),0,.09,.4,0,0,0,1,false);add('gold',B(7.6,.05,4.2),0,.1,.4,0,0,0,1,false);add('rug',B(7.2,.05,3.8),0,.115,.4,0,0,0,1,false);flat(r.x,r.z,r.hw,r.hd);
    shell(r,1.1,{s:[[-1.5,3.4]],e:[[1.6,3.4]],n:[[3.5,3.4]]},'aqua',(L,front)=>{if(front){add('wood',B(L,.7,1),0,.35,0);roof(r,()=>at(0,.65,0,0,0,0,()=>shelf(L,1.8,.95)))}else{add('wood',B(L,.3,1.15),0,.15,0);at(0,.28,0,0,0,0,()=>shelf(L,2.2,.95))}});
    /* shelves to fight round */
    for(const[x,z,ry]of[[-3.6,-2.6,0],[4,-1.7,PI/2],[-3.8,2.9,0]]){at(x,0,z,0,ry,0,()=>{add('wood',B(3.4,.3,1.2),0,.15,0);at(0,.28,0,0,0,0,()=>shelf(3.1,.95,.95))});ry?wall(r.x+x,r.z+z,1.2,3.4):wall(r.x+x,r.z+z,3.4,1.2)}
    at(3.4,0,4.1,0,.2,0,()=>{add('night',C(.62,.5,.8,8),0,.4,0);add('brass',C(.4,.4,.2,8),0,.88,0);at(0,.8,0,.25,0,-.45,()=>{add('page',C(.05,.04,2,5),0,.9,0);add('pink',O(.7),0,1.7,0,0,0,0,[.5,1.5,.1])})});wall(r.x+3.4,r.z+4.1,1.1,1.1);
    roof(r,()=>{const W=r.hw*2+1.8,D=r.hd+1,t=Math.atan2(2,D),S=Math.hypot(2,D);
      for(const q of[-1,1])at(0,4.15,q*D/2,q*t,0,0,()=>{add('red',B(W,.24,S),0,.2,0);add('page',B(W-.7,.36,S-.3),0,-.1,0,0,0,0,1,false);for(const x of[-W/2+.7,W/2-.7])add('gold',B(.35,.06,S-.6),x,.35,0,0,0,0,1,false);for(const z of[-1,1])add('gold',B(W-1.4,.06,.35),0,.35,z*(S/2-.5),0,0,0,1,false);add('gold',B(5,.05,2.6),0,.35,q*.4,0,0,0,1,false);add('red',B(4.4,.05,2),0,.38,q*.4,0,0,0,1,false);add('aqua',O(.75),0,.5,q*.4,0,0,0,[1,.35,1])});
      add('red',C(.5,.5,W,8),0,5.35,0,0,0,PI/2);for(const x of[-5,0,5])add('gold',C(.56,.56,.5,8),x,5.35,0,0,0,PI/2,1,false);
      for(const x of[-r.hw,r.hw])for(const[i,w]of[[0,11],[1,7],[2,3]])add('page',B(.5,.62,w),x,3.3+i*.6,0,0,0,0,1,false)})});
    /* books left on the lawn: cover between the library and the court */
    at(-12.6,0,-17.6,0,.5,0,()=>{book(3.6,.8,2.6,'red',0,.45,0,0,.1,0);book(3.1,.7,2.3,'blue',.1,1.2,0,0,-.35,0)});wall(-12.6,-17.6,3.6,3);
    at(-18,0,-12.4,0,-.2,0,()=>{book(3.4,.75,2.6,'teal',0,.42,0,0,.2,0);book(2.8,.6,2.1,'vio',0,1.1,0,0,-.2,0);book(2.4,.5,1.8,'rose',.1,1.65,0,0,.3,0)});wall(-18,-12.4,3.6,2.9)}

  /* ---- north: the geode. A dome of rock with its crystals bursting out, violet and glowing inside ---- */
  {const r=RM.geode,D=PI/180;at(r.x,0,r.z,0,0,0,()=>{
    add('glow',C(r.hw,r.hw,.06,20),0,.04,0,0,0,0,1,false);for(let i=0;i<14;i++){const a=i*2.4,q=1.6+(i%5)*1;add(['vio','night','rock'][i%3],C(.7,.7,.05,6),Math.cos(a)*q,.085,Math.sin(a)*q,0,a,0,1,false)}flat(r.x,r.z,5,5);
    const L=[25,45,65,115,135,155];for(let i=0;i<8;i++)L.push(205+i*18.57);
    L.forEach((d,i)=>{const a=d*D,x=Math.cos(a)*r.hw,z=Math.sin(a)*r.hw,front=x+z>1;wall(r.x+x,r.z+z,2.35,2.35,{sight:true});if(i&&d-L[i-1]<30){const p=L[i-1]*D;seg(r.x+Math.cos(p)*r.hw,r.z+Math.sin(p)*r.hw,r.x+x,r.z+z,1.12)}
      if(front){add('rock',I(1.35,0),x,.1,z,i,i*2,0,[1,.7,1]);roof(r,()=>add('rock',I(1.5,0),x,1.3,z,i*1.3,i,0,[1,1.25,1]))}else{add('rock',I(1.55,0),x,1.2,z,i*1.3,i,0,[1,1.3,1]);crys(['pink','aqua','vio'][i%3],.3,1.1,Math.cos(a)*(r.hw-1.3),Math.sin(a)*(r.hw-1.3),-Math.cos(a)*.7,-Math.sin(a)*.7,.4)}});
    for(const d of[0,90,180]){const a=d*D,c=Math.cos(a),n=Math.sin(a);entry(r,c*(r.hw+.6),n*(r.hw+.6),PI/2-a,3.4,'aqua',true);for(const q of[-1,1]){const px=r.x+c*(r.hw+1.4)-n*q*2.5,pz=r.z+n*(r.hw+1.4)+c*q*2.5,e=a+q*25*D;wall(px,pz,1,1,{sight:true});seg(r.x+Math.cos(e)*r.hw,r.z+Math.sin(e)*r.hw,px,pz,.55)}}
    crys('vio',.85,2.6,0,-1.6,.05,0);crys('pink',.55,1.7,-.9,-1.2,-.4,.2);crys('aqua',.5,1.5,.95,-1.3,.42,.2);wall(r.x,r.z-1.5,2.2,1.7);
    for(const[x,z,m]of[[-4.1,-2.3,'pink'],[4.1,-2.3,'aqua'],[-2.6,3.1,'aqua'],[2.8,3.1,'vio']]){clump(m,x,z,.85);wall(r.x+x,r.z+z,1.5,1.1)}
    roof(r,()=>{add('rock',I(8.1,2),0,1.5,0,0,.3,0,[1,.42,1]);crys('vio',1.1,3.2,.3,.4,.06,.08,4);crys('pink',.85,2.5,-1.7,.9,-.42,.25,3.9);crys('aqua',.8,2.4,1.9,1.1,.45,.25,3.8);crys('pink',.6,1.8,1,-1.6,.25,-.4,4);crys('aqua',.55,1.6,-1,-1.5,-.3,-.4,4);
      crys('vio',.6,1.8,-4.4,2.6,-.7,.45,2.8);crys('aqua',.5,1.5,3.6,3.9,.55,.65,2.7);crys('pink',.5,1.5,5.3,-.6,.85,0,2.7)})});
    for(const[x,z,m,s]of[[-11.8,-28.8,'vio',1.15],[12,-31.4,'pink',1.1],[-9.8,-33.4,'aqua',.9]]){clump(m,x,z,s);wall(x,z,1.7*s,1.3*s)}}

  /* ---- north east: the fallen giant. His chest is a hall, and the heart still beats in it ---- */
  {const r=RM.giant;at(r.x,0,r.z,0,0,0,()=>{
    add('stoneD',B(r.hw*2,.06,r.hd*2),0,.04,0,0,0,0,1,false);for(let i=0;i<7;i++)for(let j=0;j<5;j++)if((i+j)%2)add('trim',B(1.8,.05,1.9),(i-3)*1.95,.07,(j-2)*2.1,0,0,0,1,false);flat(r.x,r.z,r.hw,r.hd);
    shell(r,1.2,{w:[[0,3.6]],s:[[2.4,3.6]],e:[[-1.6,3.4]]},'pink',(L,front)=>{const n=Math.max(1,Math.round(L/1.7)),w=L/n;for(let i=0;i<n;i++){const x=(i-(n-1)/2)*w,h=2.1+(i%2)*.35;if(front){add('stone',B(w-.02,.75,1.1),x,.37,0);roof(r,()=>add('stone',B(w-.02,h-.6,1.1),x,.7+(h-.6)/2,0))}else{add('stone',B(w-.02,h,1.1),x,h/2,0);add('trim',B(w,.2,1.3),x,h+.1,0,0,0,0,1,false)}}});
    for(const x of[-5,-2.4,.2,2.8,5.4])ring('page',r.hd-.5,.2,x,1.1,0,0,PI/2,0,6,.72,5); // ribs
    add('brass',C(1.35,1.1,.5,8),0,.25,-1.6);add('trim',C(.9,.7,.5,8),0,.75,-1.6);wall(r.x,r.z-1.6,2.3,2.3,{round:1.2});
    for(const[x,z]of[[-3.4,1.9],[3.7,1.2],[-3.2,-2.6]]){add('stoneD',C(.85,.75,.7,7),x,.35,z);add('page',C(.7,.62,.6,7),x+.08,.98,z,0,.5,0);wall(r.x+x,r.z+z,1.6,1.6,{round:.85})}
    roof(r,()=>{const h=(R,L)=>new THREE.CylinderGeometry(R,R,L,10,1,false,0,PI).rotateZ(PI/2);add('stone',h(r.hd+.9,r.hw*2+1.4),0,2.45,0,0,0,0,[1,.48,1]);for(const x of[-5.6,4.6])add('gold',h(r.hd+1.05,.8),x,2.45,0,0,0,0,[1,.49,1]);add('trim',h(r.hd+1,.3),-1,2.45,0,0,0,0,[1,.485,1],false);
      add('teal',O(1.2),-.6,5,3.2,.7,0,0,[1.1,1.1,.45]);for(const q of[-1,1])add('gold',B(.22,.22,3.6),-.6+q*1.7,5.05,3.1,.62,0,0,1,false)})});
    BRL.heart=loose(()=>{add('pink',O(.95),0,0,0,0,0,0,[1,1.25,1]);add('pink',O(.6),.75,.35,0,0,.4,0);add('pink',O(.6),-.75,.35,0,0,-.4,0)});BRL.heart.position.set(r.x,2.1,r.z-1.6);
    /* the head rolled off by the neck, the arm still reaches for the sword */
    at(13.2,0,-17.4,0,0,0,()=>{for(const o of[-.3,.3]){const a=PI/4+o;add('night',O(.46),Math.sin(a)*2.2,1.75,Math.cos(a)*2.2,0,a,0,[.9,1.25,.6])}
      at(0,1.5,0,-.42,.6,.3,()=>{add('stone',I(2.4,1));for(let i=0;i<8;i++){const a=i/8*PI*2;add('gold',K(.36,1.1,4),Math.cos(a)*1.5,2.2,Math.sin(a)*1.5)}ring('gold',1.6,.2,0,1.75,0,PI/2,0,0,8)})});wall(13.2,-17.4,4.3,4.3,{round:2.2});
    at(20.6,.6,-15.6,0,-PI/2+.12,0,()=>{add('stone',C(.6,.9,2.2,6),0,.1,0,0,0,PI/2+.1);add('stoneD',C(.4,.8,2,6),2.2,.2,0,0,0,PI/2-.2);for(let i=0;i<4;i++)add('stone',B(.75,.26,.26),3.6,.35,-.48+i*.32,0,(i-1.5)*-.14,-.25)});wall(20.7,-14.2,1.8,4.8);
    at(20.4,0,-9.4,.1,.5,.2,()=>{add('aqua',B(1.15,4.2,.34),0,1.9,0);add('gold',B(2.9,.42,.6),0,4.2,0);add('red',C(.24,.24,1.3,6),0,5,0);add('gold',O(.45),0,5.9,0)});add('stoneD',C(1.3,.9,.4,7),20.4,.15,-9.4);wall(20.4,-9.4,1.7,1.5)}

  /* ---- south: the crashed skyship. Fight in the hold under the deck ---- */
  {const r=RM.ship;at(r.x,0,r.z,0,0,0,()=>{
    for(let i=0;i<5;i++)add(i%2?'wood':'woodL',B(r.hw*2,.06,r.hd*2/5),0,.04,(i-2)*r.hd*2/5,0,0,0,1,false);flat(r.x,r.z,r.hw,r.hd);
    shell(r,1,{n:[[-3,3.4]],s:[[3.6,3.4]],e:[[0,3.4]]},'aqua',(L,front)=>{const up=()=>{add('woodL',B(L,1.1,.8),0,1.85,0);add('wood',B(L,.22,1.15),0,2.45,0);for(let x=-L/2+.5;x<L/2;x+=2.1)add('dark',B(.2,1.6,1.02),x,1.6,0,0,0,0,1,false)};add('wood',B(L,front?.75:1.3,1),0,front?.37:.65,0);front?roof(r,up):up()});
    const taper=(w,h,d,k)=>{const q=B(w,h,d),p=q.attributes.position;for(let i=0;i<p.count;i++)if(p.getX(i)<0)p.setZ(i,p.getZ(i)*k);return q};
    at(-10.8,0,0,0,0,0,()=>{add('wood',taper(4,2.4,8,.12),0,1.2,0,0,0,.05);add('woodL',taper(4.2,.22,8.4,.12),0,2.5,0,0,0,.05);add('gold',K(.3,2,6),-2.9,2.4,0,0,0,PI/2-.15);add('aqua',O(.6),-.6,3.3,0,0,0,0,[1,1.4,1])});wall(r.x-9.9,r.z,2.2,6);wall(r.x-11.8,r.z,1.8,3);
    const crate=(x,z,s,ry)=>{add('wood',B(s,s,s),x,s/2,z,0,ry,0);add('brass',B(s+.05,.14,s+.05),x,s/2,z,0,ry,0,1,false);wall(r.x+x,r.z+z,s+.15,s+.15)};crate(-5.4,1.5,1.5,.1);crate(-.2,-1.9,1.4,-.12);crate(5.8,-1.7,1.5,.15);
    for(const[x,z]of[[.6,1.9],[-.6,2.2]]){add('woodL',C(.5,.5,1.15,8),x,.6,z);add('brass',C(.54,.54,.16,8),x,.6,z,0,0,0,1,false)}wall(r.x,r.z+2,2.2,1.2);
    roof(r,()=>{add('woodL',B(r.hw*2+1,.24,r.hd*2+1.3),0,2.75,0);for(let i=-3;i<=3;i++)add('wood',B(r.hw*2+.9,.04,.09),0,2.89,i*1.15,0,0,0,1,false);for(const q of[-1,1]){add('wood',B(r.hw*2+1,.2,.2),0,3.6,q*(r.hd+.5));for(let x=-8;x<=8;x+=2)add('wood',B(.2,.8,.2),x,3.2,q*(r.hd+.5),0,0,0,1,false)}
      add('wood',B(3.8,1.5,4.6),5.6,3.6,0);add('red',B(4.4,.28,5.2),5.6,4.5,0);for(const z of[-1.2,1.2])add('gold',B(.1,.7,.7),7.52,3.7,z,0,0,0,1,false);for(const x of[4.6,6.6])add('gold',B(.7,.7,.1),x,3.7,2.32,0,0,0,1,false);add('gold',O(.45),5.6,5.2,0);
      add('wood',C(.3,.3,1.6,6),-.6,3.6,0);add('wood',C(.24,.16,8.4,6),-4.2,3.5,-.6,0,.25,PI/2);for(let i=0;i<5;i++)add(i%2?'clothR':'cloth',B(1.32,.12,5.4),-7+i*1.33,3.25+(i%2)*.05,.7,.1,.06,0)})});
    /* the sail pulled out over the stern door: stand under it and you are hidden */
    at(r.x+12,0,r.z,0,0,0,()=>{for(let i=0;i<4;i++)add(i%2?'clothR':'cloth',B(1.18,.1,5.4),(i-1.5)*1.18,2.4-i*.14,0,0,0,-.12);for(const z of[-2.5,2.5])add('wood',C(.13,.13,1.9,6),2.2,.95,z)});flat(r.x+12,r.z,2,2.3);
    for(const[x,z,a]of[[-7,20.8,.5],[7.6,20.4,-.4],[-4,34.4,.2]])add('woodL',B(2.1,.14,.4),x,.1,z,0,a,.05);add('wood',B(1.7,1.7,1.7),9,.85,20,0,.4,0);add('brass',B(1.75,.16,1.75),9,.85,20,0,.4,0,1,false);wall(9,20,2,2)}

  /* ---- south west: the glass house. See-through walls, three doors, and a heal gem that grows back ---- */
  {const r=RM.glass,R=r.hw,N=12,glass=[];at(r.x,0,r.z,0,0,0,()=>{const door=i=>i===2||i===6||i===10;
    for(let i=0;i<N;i++){const a=(i+.5)/N*PI*2,b=i/N*PI*2,L=2*R*Math.sin(PI/N);add('leafy',B(.24,2.5,.24),Math.cos(b)*R,1.25,Math.sin(b)*R,0,-b,0);const x=Math.cos(a)*R*.966,z=Math.sin(a)*R*.966;
      if(door(i)){entry(r,x,z,PI/2-a,L,'pink');continue}
      add('stone',B(L,.55,.5),x,.27,z,0,-a+PI/2,0);glass.push([r.x+x,1.5,r.z+z,-a+PI/2,L-.2]);for(const t of[-.36,-.12,.12,.36])wall(r.x+x-Math.sin(a)*L*t,r.z+z+Math.cos(a)*L*t,.95,.95,{sight:true});
      const e=i=>door((i+N)%N)?.42:.5;seg(r.x+x+Math.sin(a)*L*e(i-1),r.z+z-Math.cos(a)*L*e(i-1),r.x+x-Math.sin(a)*L*e(i+1),r.z+z+Math.cos(a)*L*e(i+1),.27)}
    ring('leafy',R,.13,0,2.5,0,PI/2,0,0,N);for(let i=0;i<4;i++)ring('leafy',R,.11,0,2.5,0,0,i*PI/4,0,14,PI,5,[1,.4,1]);ring('leafy',R*.5,.1,0,2.5+R*.346,0,PI/2,0,0,N);add('gold',O(.5),0,5.5,0,0,0,0,[1,1.5,1]);
    for(const[x,z]of[[-1.29,-4.83],[4.83,1.29]]){add('bed',C(.95,1.1,.7,8),x,.35,z);for(let i=0;i<5;i++)add(['pink','gold','aqua'][i%3],O(.32),x+Math.cos(i*1.26)*.55,1+(i%2)*.3,z+Math.sin(i*1.26)*.55);wall(r.x+x,r.z+z,1.9,1.9,{round:1})}
    add('stone',C(1.2,1.2,.1,8),0,.05,-1,0,0,0,1,false);add('leafy',C(.9,.9,.1,8),0,.09,-1,0,0,0,1,false)});flat(r.x,r.z-1,1.2,1.2);
    const gm=new THREE.MeshBasicMaterial({color:0xbfeee6,transparent:true,opacity:.26,depthWrite:false,side:THREE.DoubleSide,toneMapped:false}),gl=new THREE.MeshBasicMaterial({color:0xffffff,transparent:true,opacity:.28,depthWrite:false,side:THREE.DoubleSide,toneMapped:false});
    for(const[x,y,z,a,w]of glass){const m=new THREE.Mesh(new THREE.PlaneGeometry(w,1.9),gm),s=new THREE.Mesh(new THREE.PlaneGeometry(w*.14,1.9),gl);m.position.set(x,y,z);m.rotation.y=a;s.position.set(x,y,z);s.rotation.set(0,a,.4,'YXZ');m.renderOrder=s.renderOrder=4;BRM.parts.push(m,s)}
    for(const[x,z,ry]of[[-12.4,18,PI/2],[-18.6,12.6,0]]){at(x,0,z,0,ry,0,()=>{add('bed',B(4.6,.9,1.4),0,.45,0);add('trim',B(4.8,.16,1.6),0,.92,0,0,0,0,1,false);for(let i=0;i<7;i++)add(i%2?['pink','gold','aqua'][i%3]:'leafy',i%2?O(.34):I(.5,0),(i-3)*.62,1.25+(i%2)*.15,Math.sin(i*2)*.2)});ry?wall(x,z,1.5,4.7):wall(x,z,4.7,1.5)}}

  /* ---- south east: the chess court. The game goes on: a gold square means a piece is about to land there ---- */
  {const{x:cx,z:cz,T,n}=BR_BOARD,q=i=>(i-(n-1)/2)*T;at(cx,0,cz,0,0,0,()=>{add('trim',B(T*n+.7,.1,T*n+.7),0,.05,0,0,0,0,1,false);for(let i=0;i<n;i++)for(let j=0;j<n;j++)add((i+j)%2?'night':'page',B(T-.06,.08,T-.06),q(i),.1,q(j),0,0,0,1,false)});flat(cx,cz,T*n/2+.2,T*n/2+.2);
    const base=(m,r,h)=>{add(m,C(r,r*.92,.35,10),0,.3,0);add(m,C(r*.72,r*.42,h,10),0,.45+h/2,0);add(m,C(r*.62,r*.62,.16,10),0,.5+h,0)},draw={
      pawn:m=>{base(m,.8,1);add(m,I(.55,1),0,2,0)},rook:m=>{base(m,.95,1.5);add(m,C(.62,.8,.6,10),0,2.35,0);for(let i=0;i<5;i++)add(m,B(.34,.36,.34),Math.cos(i*1.257)*.6,2.8,Math.sin(i*1.257)*.6,0,-i*1.257,0)},
      bishop:m=>{base(m,.9,1.6);add(m,I(.62,1),0,2.75,0,0,0,0,[1,1.35,1]);add('gold',I(.18,0),0,3.65,0)},
      knight:m=>{base(m,.95,.7);add(m,B(.75,1.5,.95),0,1.9,.05,-.25,0,0);add(m,B(.62,.7,1.45),0,2.6,.5,.35,0,0);add(m,K(.2,.5,4),-.2,3.15,-.05);add(m,K(.2,.5,4),.2,3.15,-.05);add('gold',B(.16,1.4,.3),0,2.1,-.55,-.25,0,0)},
      queen:m=>{base(m,1,2);add(m,C(.5,.85,.6,8),0,2.9,0);for(let i=0;i<6;i++)add('gold',K(.17,.5,4),Math.cos(i*1.047)*.68,3.4,Math.sin(i*1.047)*.68);add('pink',I(.4,0),0,3.5,0)}};
    BRL.pieces=[['rook','page',0,0],['queen','page',3,0],['pawn','page',1,1],['pawn','page',4,1],['knight','night',2,3],['pawn','night',5,3],['bishop','night',0,4],['rook','night',5,5]].map(([kind,col,i,j])=>{const s={pawn:1.4,rook:1.7,bishop:1.6,knight:1.7,queen:1.8}[kind],g=loose(()=>draw[kind](col));return{kind,i,j,i0:i,j0:j,g,w:wall(cx+q(i),cz+q(j),s,s,{piece:true,round:s/2})}});
    at(cx+q(2)-.6,.95,cz+q(5)-.2,0,.35,PI/2,()=>{base('night',1.05,2.1);add('night',C(.52,.82,.7,8),0,3,0);add('gold',O(.5),0,3.85,0,0,0,0,[.8,1.3,.8])});wall(cx+q(2)-2.3,cz+q(5)-.1,4.6,2);
    const pip=(n,y0)=>{const dy=.26,dz=.42,P={0:[],1:[[0,0]],2:[[dy,-dz],[-dy,dz]],3:[[dy,-dz],[0,0],[-dy,dz]],4:[[dy,-dz],[dy,dz],[-dy,-dz],[-dy,dz]],5:[[dy,-dz],[dy,dz],[0,0],[-dy,-dz],[-dy,dz]],6:[[dy,-dz],[dy,0],[dy,dz],[-dy,-dz],[-dy,0],[-dy,dz]]};for(const[y,z]of P[n])add('dark',C(.13,.13,.56,6),0,y0+y,z,0,0,PI/2,1,false)};
    const dom=(a,b)=>{add('page',B(.5,2.5,1.7),0,1.25,0);add('dark',B(.54,.08,1.4),0,1.25,0,0,0,0,1,false);pip(a,1.87);pip(b,.63)};
    for(const[x,z,ry,nums]of[[12.8,19.4,PI/2,[[1,4],[3,5],[2,6],[0,3]]],[18.8,13.2,0,[[6,1],[5,2],[4,4],[3,6]]]]){at(x,0,z,0,ry,0,()=>{for(let i=0;i<3;i++)at((i-1)*1.35,0,0,0,0,[-.02,-.16,-.42][i],()=>dom(...nums[i]));at(2.15,.25,0,0,.12,-PI/2,()=>dom(...nums[3]))});ry?wall(x,z,1.8,4.2):wall(x,z,4.2,1.8);ry?flat(x,z-3.4,1,1.4):flat(x+3.4,z,1.4,1)}}

  crBuild({at,add,B,C,K,O,I,ring,wall,flat,loose,PI},mats);
  done();
  /* moon gate surfaces */
  const dm=new THREE.ShaderMaterial({transparent:true,depthWrite:false,side:THREE.DoubleSide,uniforms:{uBrT:BRU.uBrT},vertexShader:'varying vec2 v;void main(){v=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:`varying vec2 v;uniform float uBrT;void main(){float r=length(v);if(r>1.)discard;float a=atan(v.y,v.x)+r*2.4-uBrT*.9;float s=.5+.5*sin(a*5.);float f=step(.5,fract(r*3.-uBrT*.5));vec3 c=mix(vec3(.16,.62,.78),vec3(.62,.96,1.),s*.7+f*.3);gl_FragColor=vec4(c,mix(.55,.95,smoothstep(.55,1.,r)));}`});
  for(const s of[-1,1]){const m=new THREE.Mesh(new THREE.CircleGeometry(2.2,28),dm);m.position.set(s*BR_GATE.x,2.1,0);m.rotation.y=PI/2;m.renderOrder=4;BRM.parts.push(m)}
  brPiecesReset();
}

/* ---- the chess game ---- */
const brTile=(i,j)=>({x:BR_BOARD.x+(i-(BR_BOARD.n-1)/2)*BR_BOARD.T,z:BR_BOARD.z+(j-(BR_BOARD.n-1)/2)*BR_BOARD.T});
function brPiecesReset(){BRL.next=null;BRL.turn=6;for(const p of BRL.pieces){p.i=p.i0;p.j=p.j0;const t=brTile(p.i,p.j);p.w.x=t.x;p.w.z=t.z;p.g.position.set(t.x,.1,t.z)}BRP.block=null}
const BR_MOVES={rook:[[1,0],[-1,0],[0,1],[0,-1]],bishop:[[1,1],[-1,1],[1,-1],[-1,-1]],queen:[[1,0],[-1,0],[0,1],[0,-1],[1,1],[-1,1],[1,-1],[-1,-1]],knight:[[1,2],[2,1],[-1,2],[-2,1],[1,-2],[2,-1],[-1,-2],[-2,-1]],pawn:[[0,1],[0,-1]]};
function brChess(dt){
  const near_=brNear(BR_BOARD.x,BR_BOARD.z);
  if(!BRL.next){BRL.turn-=dt;if(BRL.turn>0)return;BRL.turn=rnd(2.6,4);
    const n=BR_BOARD.n,busy=(i,j)=>i<0||j<0||i>=n||j>=n||j===5&&i<=2||BRL.pieces.some(p=>p.i===i&&p.j===j),opts=[];
    for(const p of BRL.pieces)for(const[a,b]of BR_MOVES[p.kind]){const far=p.kind==='pawn'||p.kind==='knight'?1:3;for(let k=1;k<=far;k++){if(busy(p.i+a*k,p.j+b*k))break;opts.push([p,p.i+a*k,p.j+b*k,k])}}
    if(MP.on&&!MP.host||!opts.length)return;const[p,i,j,k]=opts[Math.floor(Math.random()*opts.length)],t=brTile(i,j);if(MP.on)netSend({c:[BRL.pieces.indexOf(p),i,j,k]});BRL.next={p,i,j,x0:p.w.x,z0:p.w.z,x:t.x,z:t.z,t:-.9,len:.28+.12*k};if(near_)brTele(t.x,t.z,0,Math.PI,1.35,.9+BRL.next.len,0xf5c76b);return}
  const m=BRL.next,p=m.p;m.t+=dt;if(m.t<0){p.g.position.y=.1+.25*clamp((m.t+.9)/.3);return}
  const k=clamp(m.t/m.len),e=k*k*(3-2*k);p.w.x=m.x0+(m.x-m.x0)*e;p.w.z=m.z0+(m.z-m.z0)*e;p.g.position.set(p.w.x,.1+.25*(1-k)+(p.kind==='knight'?Math.sin(k*Math.PI)*2.4:0),p.w.z);
  if(k<1)return;p.i=m.i;p.j=m.j;BRL.next=null;BRP.block=null;
  if(near_){sfx('slam');ringFx(m.x,m.z,0xf5c76b,.6,2.2,.35,.9);if(Math.hypot(P.x-m.x,P.z-m.z)<9)shake=Math.max(shake,.12)}
  const push=u=>{const dx=u.x-m.x,dz=u.z-m.z,d=Math.hypot(dx,dz)||1;if(d>1.6)return false;u.kx+=dx/d*9;u.kz+=dz/d*9;return true};
  if(P.alive&&!BR.over&&push(P))brHurtMe(18,null,m.x,m.z,'gem');for(const b of[...BR.bots])if(b.state!=='dead'&&!b.net&&push(b)){b.hp-=18;b.flash.value=1;if(b.shown)popNum(b.x,2.9,b.z,18,'');if(b.hp<=0)brFell(b,null)}}

/* ---- moon gates: cross the surface, keep walking on the other side of the map ---- */
function brGateCross(u,isMe){
  const x0=u.gateX??u.x;u.gateX=u.x;if(G.time<(u.gateT||0)||Math.abs(u.z)>BR_GATE.r+.2)return;
  for(const s of[-1,1]){const g=s*BR_GATE.x;if((x0-g)*(u.x-g)>0||Math.abs(x0-u.x)>4)continue;
    const dir=u.x>x0?1:-1,to=-g+dir*1.5,z=clamp(u.z,-1.2,1.2);if(isMe||brNear(g,0,0))ringFx(g,0,0x8ff0f5,.5,3,.45,.9);
    u.x=u.gateX=to;u.z=z;u.gateT=G.time+1;if(isMe||brNear(-g,0))ringFx(to,z,0x8ff0f5,3,.4,.45,.9);
    if(isMe){camT.set(to,0,z);BR.look.x=BR.look.z=0;P.tgt=P.lock=null;$('flash').animate([{opacity:.55},{opacity:0}],{duration:380});sfx('spawn');brPlace('moon gate')}else{u.path=null;u.goal=null;u.goalT=0;u.why='';u.foe=null}
    return}}

/* ---- every frame ---- */
function brPlace(name){const el=$('brPlace');el.textContent=name;el.getAnimations().forEach(a=>a.cancel());el.animate([{opacity:0,letterSpacing:'.12em'},{opacity:1,letterSpacing:'0em',offset:.15},{opacity:1,letterSpacing:'0em',offset:.7},{opacity:0,letterSpacing:'0em'}],{duration:2000,easing:'ease-out'})}
function brRoomsReset(){BRL.room=null;BRL.k=0;BRL.garden=0;for(const r of BR_ROOMS){r.fade.value=0;r.seen=false;if(r.roof){r.roof.visible=true;r.roof.children.forEach(m=>m.castShadow=true)}}BRU.uBrJ.value.w=0;P.gateX=undefined;P.gateT=0;toyReset();BR_MAP.reset()}
function brTickCourt(dt){
  BRL.arms.rotation.y+=.3*dt;const a=BRL.arms.rotation.y;for(const p of BRL.planets){p.w.x=Math.cos(p.o-a)*p.r;p.w.z=Math.sin(p.o-a)*p.r}
  for(const[g,x,y,z]of BRL.spin){g.rotation.x+=x*dt;g.rotation.y+=y*dt;g.rotation.z+=z*dt}
  {const t=G.time*1.15%1,b=Math.exp(-t*7)+.6*Math.exp(-Math.abs(t-.28)*14);BRL.heart.scale.setScalar(1+.14*b);BRL.heart.rotation.y+=dt*.4}
  if(BR.on)crTick(dt);if(BR.hold<=0){brChess(dt);if(P.alive&&!BR.over)brGateCross(P,true);for(const b of BR.bots)if(b.state!=='dead'&&!b.net)brGateCross(b,false)}}
function brTickRooms(dt,raw){
  BR_MAP.tick(dt,raw);toyTick(dt);
  if(BR.hold<=0){
    /* the glass house and the moon pond grow a heal gem again a while after the last one was taken */
    const{x,z}=BR_MAP.garden;if(MP.on&&!MP.host);else if(BR.loot.some(o=>o.garden))BRL.garden=18;else if((BRL.garden-=dt)<=0){brDrop('medkit',1,x,z,true);BR.loot[BR.loot.length-1].garden=true;if(brNear(x,z))ringFx(x,z,0x7fe08a,.3,1.8,.5,.9)}}
  /* the room you are in */
  const now=brRoomAt(P.x,P.z),f=1-Math.exp(-9*raw);if(now&&now!==BRL.cur)brPlace(now.name);BRL.cur=now;
  if(now&&BRL.room!==now&&(BRL.k<.05||!BRL.room))BRL.room=now;BRL.k+=((now&&now===BRL.room?1:0)-BRL.k)*f;if(!now&&BRL.k<.004){BRL.k=0;BRL.room=null}
  for(const q of BR_ROOMS){if(!q.roof)continue;const peek=!now&&P.alive&&q.doors.some(d=>Math.hypot(d.x-P.x,d.z-P.z)<3),v=q.fade.value+=((q===now?1:peek?.6:0)-q.fade.value)*f;q.roof.visible=v<.985;const s=v<.4;if(q.shade!==s){q.shade=s;q.roof.children.forEach(m=>m.castShadow=s)}}
  const r=BRL.room;if(r){BRU.uBrI.value.set(r.x,r.z,r.hw+.75,r.hd+.75);BRU.uBrK.value=r.round?r.hw+.7:.4;BRU.uBrJ.value.set(...r.tint,BRL.k*(r.open?.55:1))}else BRU.uBrJ.value.w=0;
  for(const o of BR.loot)o.g.visible=!now||now.open||brRoomAt(o.x,o.z)===now||Math.hypot(o.x-P.x,o.z-P.z)<4}
