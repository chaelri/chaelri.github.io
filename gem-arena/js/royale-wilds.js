'use strict';
/* ================= the wilds: where the skill dust comes from =================
   Not a match map: only the hunt (js/wilds.js) plays here, so it stays out of every map list (wild:true).
   The shape to remember is a cross. Your camp in the south, a straight road to the king's ring in the middle, and a straight road on to each of the
   three dens: red rock in the west (ember), blue crystal in the north (tide), giant toadstools in the east (bloom). The four fields between the roads
   belong to the small monsters, and in every field stands a bouncing toadstool that throws you to the next one. */
const WL={t:0,lights:[],pads:[]};
const WL_ROOMS=[
  {id:'camp',name:'the camp',x:0,z:29.5,hw:5.6,hd:5.6,round:true,open:true,tint:[1.12,1.04,.86],loot:[[-2.6,1.8]],guard:null},
  {id:'ember',name:'the ember den',x:-26.5,z:0,hw:8,hd:8,round:true,open:true,tint:[1.16,.92,.84],loot:[[-3,-3]],guard:null},
  {id:'tide',name:'the tide den',x:0,z:-26.5,hw:8,hd:8,round:true,open:true,tint:[.86,1,1.18],loot:[[-3,-3]],guard:null},
  {id:'bloom',name:'the bloom den',x:26.5,z:0,hw:8,hd:8,round:true,open:true,tint:[.94,1.12,.88],loot:[[3,-3]],guard:null}];
const WL_BUSH=[[-22,22,4.6,3.4],[-30,28,3.4,4.4],[22,22,4.600,3.400],[30,28,3.400,4.400],[-22,-20,4.400,3.400],[-30,-29,3.400,4.400],[22,-20,4.400,3.400],[30,-29,3.400,4.400],[-12,33,3.400,3.400],[12,33,3.400,3.400]];
const WL_PATHS=[[5,[0,24.500],[0,-19]],[5,[-19,0],[19,0]]];
const WL_PADS=[[-14.500,14.500],[-14.500,-14.500],[14.500,-14.500],[14.500,14.500]];
/* a meadow that takes the colour of the den it lies next to, a sandy cross for the roads, a pale ring of flagstones in the middle */
const WL_LAND=`
  c*=mix(.94,1.05,smoothstep(.3,.7,ln(p*.35)));
  float we=smoothstep(8.,22.,-p.x-abs(p.y)*.62+(n2-.5)*5.),wt=smoothstep(8.,22.,-p.y-abs(p.x)*.62+(n2-.5)*5.),wb=smoothstep(8.,22.,p.x-abs(p.y)*.62+(n2-.5)*5.);
  c=mix(c,vec3(.80,.47,.36)*mix(.92,1.06,ln(p*.9)),we);c=mix(c,vec3(.50,.70,.86)*mix(.92,1.07,ln(p*.8+4.)),wt);c=mix(c,vec3(.45,.74,.42)*mix(.90,1.06,ln(p*.8+9.)),wb);
  float mk=smoothstep(.40,.54,mq.r+(n2-.5)*.16);vec3 rd=mix(vec3(.80,.69,.52),vec3(.90,.80,.61),ln(p*.7));rd*=mix(1.,.90,smoothstep(.70,.74,ln(p*1.6+9.)));c=mix(c,rd,mk);
  float r=length(p);if(r<9.4){float a=atan(p.y,p.x),k=floor(r/1.9),w=abs(fract((a/6.2832+k*.37)*(6.+k*5.))-.5),e=min(abs(fract(r/1.9)-.5),w*r*.6);vec3 st=mix(vec3(.86,.80,.70),vec3(.94,.89,.79),lh(vec2(k,floor((a/6.2832+k*.37)*(6.+k*5.)))));st=mix(st,vec3(.62,.55,.48),smoothstep(.44,.49,max(abs(fract(r/1.9)-.5),w)));c=mix(c,st,smoothstep(9.4,9.1,r));}`;

function wlBuild(){
  brWorld({id:'wilds',seed:771,rooms:WL_ROOMS,bush:WL_BUSH,paths:WL_PATHS,plaza:[[0,0,9.4]],land:WL_LAND,soil:[0xb9d27a,0xa3c468,0xcadd8c],hill:[0x6a9a72,0x8fb86a,0x7a8f5a],shelf:4,ink:0x3a3244,lamp:[1,.74,.36],pic:'rgba(228,206,160,.6)',
    leaf:[['#a8d86a','#93cb5c','#c0e67e'],'#2c6b44'],pine:[[0x86c26a,0x2f6e4a],[0x6fb7a8,0x27606a]],turf:[0xa9cc6a,0x93bd5c,0xc3dc84],
    draw:(c,a,s)=>{for(const[x,z,k]of[[-26.500,0,'#f2694f'],[0,-26.500,'#59a8f0'],[26.500,0,'#5fcf74']]){c.fillStyle=k;c.globalAlpha=.7;c.beginPath();c.arc(a(x),a(z),8*s,0,7);c.fill();c.globalAlpha=1}},
    mats:{rock:['#b9a79c','#66525c'],rockD:['#94817f','#4d3d4c'],red:['#e8775a','#7e2a35'],redD:['#c2503f','#5c1c2c'],blue:['#9fd8ff','#3570bd'],blueD:['#6fb4ee','#274f93'],stalk:['#fff0d4','#c2a183'],capR:['#ff8a6b','#b23148'],capG:['#8fe07a','#2b8a4d'],capP:['#d9a4ff','#7040b8'],dot:['#fff6e0','#d9c3a2'],
      wood:['#b07f58','#5d3b2b'],woodL:['#d6ab7c','#86603f'],cloth:['#f5e6c8','#b99d7c'],clothR:['#e2605c','#7c2434'],leaf:['#8fd06a','#2f7a4a'],dark:['#5d5468','#2a2334'],gold:['#fbd36f','#b9801e'],lit:['#ffd27a','#e09a3a'],slab:['#f0b565','#a86a2c'],mouth:['#33222f','#1a1118'],ember:['#ffb04a','#e0561e'],trim:['#e9dcc4','#a3907c']},
    build:wlThings,live:wlLive})}

function wlThings(T){
  const{PI,D,RM,at,add,B,C,K,O,I,ring,wall,loose,drum,boulder,far,lampAt,rr}=T;
  const cluster=(x,z,s,m,m2,solid=true)=>{for(const[a,b,h,r,t]of[[0,0,2.700,.62,.08],[.8,.25,1.700,.45,.42],[-.72,.2,1.450,.42,-.45],[.1,-.62,1.200,.36,-.2]])at(x+a*s,0,z+b*s,b*.4,a,-t,()=>{add(h>2?m:m2,C(r*s,r*.85*s,h*s*.7,6),0,h*s*.35,0);add(h>2?m:m2,K(r*.85*s,h*s*.5,6),0,h*s*.94,0)});if(solid)wall(x,z,2*s,1.800*s,{round:.98*s})};
  const stool=(x,z,s,m,solid=true)=>{add('stalk',C(.42*s,.28*s,2.200*s,7),x,1.100*s,z);add(m,new THREE.SphereGeometry(1.500*s,10,5,0,PI*2,0,PI/2),x,2*s,z,0,x,0,[1,.78,1]);add('stalk',C(1.420*s,1.300*s,.14*s,10),x,2*s,z,0,0,0,1,false);for(let i=0;i<5;i++){const a=i*1.257+x,q=.62+.3*(i%2);add('dot',O(.2*s),x+Math.cos(a)*q*1.350*s,(2+1.120*Math.sqrt(1-q*q))*s,z+Math.sin(a)*q*1.350*s,0,a,0,[1,.6,1],false)}if(solid)wall(x,z,1.100*s,1.100*s,{round:.6*s})};
  const posts=w=>{for(const q of[-1,1]){add('rock',B(1,2.600,1),q*(w/2+.7),1.300,0,0,q*.1,0);add('gold',O(.4),q*(w/2+.7),3.050,0,0,0,0,[1,1.300,1])}};

  /* ---- the king's ring: eight standing stones, open on all four roads ---- */
  for(let i=0;i<8;i++){const a=(i*45+22.500)*D,x=Math.cos(a)*10,z=Math.sin(a)*10,h=x+z>0?1.500:3.200;add('rock',B(1.500,h,1.100),x,h/2,z,0,PI/2-a,0);add('rockD',B(1.700,.4,1.300),x,.2,z,0,PI/2-a,0);if(h>2){add('gold',B(.7,.7,.14),x*.945,h*.66,z*.945,0,PI/2-a,PI/4,1,false);add('leaf',B(1.560,.22,1.160),x,h+.06,z,0,PI/2-a,0)}wall(x,z,1.400,1.400,{round:.78})}
  ring('gold',3,.1,0,.05,0,PI/2,0,0,32,PI*2,4,1);lampAt(0,0,[1,.82,.5],9,.5);

  /* ---- west: red rock ---- */
  {const r=RM.ember;at(r.x,0,r.z,0,0,0,()=>{drum(r,[0],26,(front,i,w)=>{add(i%2?'rock':'rockD',B(w,.9,1.100),0,.45,0,0,rr(-.06,.06),0);if(!front)add(i%2?'red':'redD',K(.95,2.300+(i%3)*.6,6),0,1.900,0,0,i,rr(-.1,.1));else if(i%2)add('red',K(.5,.8,6),0,1.200,0,0,i,0)},posts,{arch:false,w:4.600});
    for(const[a,q]of[[2.300,5.400],[3.900,5.200],[3.100,6]])add('ember',C(.9,.7,.08,7),Math.cos(a)*q,.05,Math.sin(a)*q,0,a,0,1,false)});cluster(-30.500,-3,.8,'red','redD');cluster(-30.500,3.600,.7,'red','redD');lampAt(r.x,r.z,[1,.5,.26],10,.6)}
  /* ---- north: blue crystal ---- */
  {const r=RM.tide;at(r.x,0,r.z,0,0,0,()=>{drum(r,[90],26,(front,i,w)=>{add('rockD',B(w,.7,1.100),0,.35,0);if(!front){add(i%2?'blue':'blueD',C(.62,.5,1.700+(i%3)*.5,6),0,1.300,0,0,i,rr(-.12,.12));add(i%2?'blue':'blueD',K(.5,1,6),0,2.600+(i%3)*.5,0,0,i,0)}else add(i%2?'blue':'blueD',K(.5,1,6),0,1.050,0,0,i,0)},posts,{arch:false,w:4.600})});cluster(-3.400,-30.500,.8,'blue','blueD');cluster(3.800,-30.500,.7,'blue','blueD');lampAt(r.x,r.z,[.4,.72,1],10,.6)}
  /* ---- east: toadstools ---- */
  {const r=RM.bloom;at(r.x,0,r.z,0,0,0,()=>{drum(r,[180],26,(front,i,w)=>{add('wood',B(w,.6,.9),0,.3,0,0,rr(-.08,.08),0);if(!front){add('stalk',C(.34,.24,1.900+(i%3)*.4,6),0,1.300,0);add(i%3===1?'capP':'capG',new THREE.SphereGeometry(1,8,4,0,PI*2,0,PI/2),0,2.100+(i%3)*.4,0,0,i,0,[1,.75,1])}else if(i%2)add('capG',new THREE.SphereGeometry(.6,8,4,0,PI*2,0,PI/2),0,.6,0,0,i,0,[1,.8,1])},posts,{arch:false,w:4.600})});stool(30.500,-3.600,.9,'capP');stool(30.500,3.600,.8,'capG');lampAt(r.x,r.z,[.56,1,.5],10,.55)}

  /* ---- south: the camp ---- */
  {const r=RM.camp;at(r.x,0,r.z,0,0,0,()=>{drum(r,[270],22,(front,i,w)=>{for(const q of[-.28,.28])add(i%2?'wood':'woodL',C(.16,.13,1.200+.2*(i%2),5),q*w,.6,0);add('wood',B(w+.1,.16,.14),0,.8,0)},w=>{for(const q of[-1,1])add('wood',C(.2,.17,2.800,6),q*(w/2+.35),1.400,0);add('woodL',B(w+1.400,.34,.3),0,2.800,0);add('gold',O(.4),0,3.300,0,0,0,0,[1,1.300,1])},{arch:false,w:4.200,low:false});
      /* a tent, a fire, a chest of dust */
      at(-2.300,0,2,0,.5,0,()=>{const g=new THREE.CylinderGeometry(1.700,1.700,3,3,1).rotateX(PI/2).rotateZ(PI);add('clothR',g,0,.82,0);add('cloth',B(.9,1.200,.08),0,.6,1.500,0,0,0,1,false)});
      for(let i=0;i<7;i++)add('rock',I(.26,0),1.800+Math.cos(i*.9)*.75,.12,1.600+Math.sin(i*.9)*.75,i,i,0);for(let i=0;i<3;i++)add('wood',C(.1,.08,1,5),1.800,.24,1.600,1.200,i*1.050,0);add('ember',K(.34,.9,6),1.800,.55,1.600,0,0,0,1,false)});
    wall(r.x-2.300,r.z+2,2.600,2.600,{round:1.300});wall(r.x+1.800,r.z+1.600,1.400,1.400,{round:.8});lampAt(1.800,31.100,[1,.6,.26],8,.8)}

  /* ---- the fields: a few big things each, nothing small ---- */
  cluster(-33,12.500,1.100,'red','redD');cluster(-33,-13,1,'red','redD');boulder(-20,30,1.100,'leaf');cluster(-13,-33,1.100,'blue','blueD');cluster(13.500,-33,1,'blue','blueD');boulder(-24.500,-29,1,null);boulder(25,-29,1,null);stool(33,12.500,1.300,'capG');stool(33,-13,1.200,'capP');boulder(20,30,1.100,'leaf');
  /* the bouncing toadstools: a wide red cap low enough to step on */
  for(const[x,z]of WL_PADS){const g=loose(()=>{add('stalk',C(.6,.5,.4,8),0,.2,0);add('capR',new THREE.SphereGeometry(1.500,12,5,0,PI*2,0,PI/2),0,.3,0,0,0,0,[1,.42,1]);for(let i=0;i<6;i++)add('dot',O(.24),Math.cos(i*1.047)*.95,.8,Math.sin(i*1.047)*.95,0,i,0,[1,.4,1],false)});g.position.set(x,0,z);WL.pads.push(g)}

  /* ---- the edge ---- */
  const R=BR_ARENA+.9;far(()=>{for(const ax of[true,false])for(let t=-R-1,i=0;t<R+2;t+=3.200,i++){const x=ax?t:-R-1,z=ax?-R-1:t,h=2.400+1.500*Math.abs(Math.sin(i*1.700)),m=ax?Math.abs(x)<18?'blue':'rock':Math.abs(z)<18?'red':'rock';add(i%2?'rock':'rockD',I(2.100,0),x-(ax?1.200:2),h*.5,z-(ax?2:1.200),i,i,0,[1,h*.42,1]);if(i%2)add(m==='rock'?'leaf':m,m==='rock'?I(1.600,1):K(.9,3.200,6),x,h*(m==='rock'?.9:.8),z,0,i,m==='rock'?0:rr(-.2,.2),m==='rock'?[1.100,.4,1.100]:1)}});
  for(let t=-R,i=0;t<=R+.1;t+=2.200,i++)for(const[x,z]of[[t,R],[R,t]]){add(i%3?'rock':'rockD',I(1.050,0),x,.02,z,i,i*2,0,[1.100,.55+.2*(i%3),1]);if(i%2===0)add('leaf',I(.8,1),x,.5,z,0,i,0,[1.100,.4,1.100])}}

/* three beacons on the king's ring, one per den: lit when its guardian is down */
function wlLive({g}){WL.lights=[['fire',180],['water',270],['nature',0]].map(([el,deg])=>{const a=deg*Math.PI/180,q=new THREE.Group(),c=FG_MAT[el].c;const m=kPart(q,k2().shard,gemMat(c[1],c[3],1.300),[0,1.900,0],[0,0,0],[.5,.9,.5],.03),b=kPart(q,k2().beam,k2().mk(parseInt(c[2].slice(1),16),.4),[0,5,0],[0,0,0],[.36,10,.36]);b.visible=false;q.position.set(Math.cos(a)*6.600,0,Math.sin(a)*6.600);g.add(q);return{el,m,b,on:false}})}
function wlTick(dt){
  WL.t+=dt;for(const[i,l]of WL.lights.entries()){l.m.rotation.y=WL.t*(l.on?2:.5);l.m.position.y=1.500+.12*Math.sin(WL.t*2+i);l.m.scale.set(l.on?.6:.4,l.on?1.050:.7,l.on?.6:.4);l.b.visible=l.on}
  brPads();brJumps(dt);
  for(const[i,g]of WL.pads.entries()){const p=BR_MAP.pads[i];p.cd=Math.max(0,(p.cd||0)-dt);const k=p.cd>0?Math.sin(p.cd*22)*p.cd*1.200:0;g.scale.set(1-k*.4,1+k,1-k*.4)}}
BR_MAPS.wilds={id:'wilds',name:'the wilds',at:'where the gems still grow',wild:true,ground:true,build:wlBuild,tick:wlTick,reset(){bwReset();WL.t=0;for(const l of WL.lights)l.on=false},garden:{x:-1.500,z:26.600},pests:[],lists:null,g:null,mask:null,water:null,pads:WL_PADS.map(([x,z],i)=>{const[tx,tz]=WL_PADS[(i+1)%4],a=Math.atan2(tx-x,tz-z);return{x,z,r:1.150,to:[[tx-Math.sin(a)*3.200,tz-Math.cos(a)*3.200]]}}),throw(u,i){const p=this.pads[i];p.cd=.6;if(brNear(p.x,p.z)){sfx('hop');ringFx(p.x,p.z,0xff8a6b,.5,2.600,.4,.95)}brJump(u,{x:p.to[0][0],z:p.to[0][1],len:1.050,h:7})},danger:null};
BR_MOODS.wilds={hs:0xdcecff,hg:0x9fae7c,hi:2.100,s:0xfff0cc,si:2.650,sky:['#5fa9dc','#fbe6c0'],fog:'#d5e4d4',near:84,far:250};
BRI.shots.wilds=[{p:[[-7,3.600,16.500],[-4.500,5,18]],l:[[.5,2,0],[1,2.600,-4]]},{p:[[-10,5,-10],[-7,6.400,-12]],l:[[0,2,-27],[-2,2.400,-28]]}];
