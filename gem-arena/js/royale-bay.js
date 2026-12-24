'use strict';
/* ================= royale: the frozen bay =================
   A harbour that froze over one winter morning. The shape to remember is a circle: the lake, a road round it, and every building's door facing it.
   Four packed-snow causeways run straight over the ice to the lighthouse in the middle. What you play with here: the ice itself (your feet keep going),
   snowballs taller than you (walk into one and it rolls off that way, and whoever it hits is snowed under), three toboggans that go wherever you lean and
   plough through people, and the lighthouse beam, which gives away anybody it touches, bushes included. */
const BY={t:0,beam:0,balls:[],sleds:[],beamM:null,steam:null,smoke:null,snow:null};
const BY_BALLS=[[-5.4,-25.5],[8.6,-29.4],[20.2,5.6],[6.6,28.8],[-6.6,22],[-21.6,5.4],[9.2,-9.4],[-9.2,9.4]];
const BY_SLEDS=[[-6.4,27.4,2.5],[29,8.6,-2.2],[-7.4,-21.6,.5]]; /* x, z, the way it points */
const byIce=(x,z)=>{const r=Math.hypot(x,z);return r>6.7&&r<15&&Math.min(Math.abs(x),Math.abs(z))>2.5};
const BY_ROOMS=[
  {id:'light',name:'the lighthouse',x:0,z:0,hw:4.8,hd:4.8,round:true,tint:[1.16,1.05,.88],loot:[[-2.7,-1.6],[2.7,1.6],[1.6,-2.7]],guard:['walrus',-1.8,2,'fire']},
  {id:'igloo',name:'the great igloo',x:-24.5,z:-24.5,hw:6.8,hd:6.8,round:true,tint:[.9,1.02,1.18],loot:[[-4,1.6],[1.6,-4.2],[-3.4,-3.4]],guard:['mammoth',-2.4,-2.4,'water']},
  {id:'cabin',name:'the smokehouse',x:24.5,z:-24,hw:6.6,hd:5.2,tint:[1.18,1.02,.82],loot:[[-5.2,-3.6],[4.8,2.8],[2.2,-3.8]],guard:['walrus',2.2,1.4,'nature']},
  {id:'boat',name:'the upturned boat',x:24.5,z:24,hw:7.6,hd:4.2,tint:[1.14,1,.84],loot:[[-5.8,-2.6],[5.6,2.6],[2.4,-2.8]],guard:['walrus',3.8,1,'water']},
  {id:'fort',name:'the snow fort',x:-24.5,z:24.5,hw:6.4,hd:6.4,round:true,open:true,tint:[.98,1.04,1.1],loot:[[-3.4,.6],[2.6,3.4]],guard:null}];
const BY_BUSH=[[-13.2,-21.4,4.4,3.4],[-21.8,-12.8,3.4,4.2],[13.6,-19,4.4,3],[28.4,-13.6,3.4,4.6],[18.6,17.4,3.2,3.2],[29.6,15.4,4.4,3.4],[-12.8,20.6,3.4,4.4],[-30.4,14.4,4.4,3.2],[-5.6,-31,3.4,3.4],[13.8,29.8,4.6,3.4],[-10.6,30.4,4.4,3.4],[31,3.8,4.2,3.2],
  [-37.7,-37.7,4,4],[37.7,-37.7,4,4],[-37.7,37.7,4,4],[37.7,37.7,4,4]];
const BY_PATHS=[[4.4,[0,-4],[0,-36]],[4.4,[0,4],[0,36]],[4.4,[-4,0],[-36,0]],[4.4,[4,0],[36,0]],[3.6,...bwArc(17.6,0,360,10)],
  [3.2,[-33,-36],[33,-36]],[3.2,[36,-33],[36,33]],[3.2,[33,36],[-33,36]],[3.2,[-36,33],[-36,-33]],[3.2,[33,-36],[36,-33]],[3.2,[36,33],[33,36]],[3.2,[-33,36],[-36,33]],[3.2,[-36,-33],[-33,-36]],
  /* every door, dead straight to the nearest road */
  [3.8,[-19.5,-19.5],[-12.6,-12.6]],[3.2,[-32,-24.5],[-36,-24.5]],[3.2,[-24.5,-32],[-24.5,-36]],[3.8,[-19.8,19.8],[-12.6,12.6]],[3.2,[-32,24.5],[-36,24.5]],[3.2,[-24.5,32],[-24.5,36]],
  [3.4,[17,-23],[0,-23]],[3.4,[23.5,-18],[23.5,0]],[3.2,[32,-25],[36,-25]],[3.4,[23.5,19],[23.5,0]],[3.4,[16,24],[0,24]],[3.2,[33,24],[36,24]]];
/* snow with the wind's lines in it; roads trodden down to blue-grey; and the lake: deep blue under pale cracks, with something very big swimming underneath */
const BY_LAND=`
  c*=vec3(1.07,1.09,1.14)*mix(.95,1.03,smoothstep(.35,.65,ln(vec2(p.x*.22+p.y*.1,p.y*.8-p.x*.4))));
  float mk=smoothstep(.40,.54,mq.r+(n2-.5)*.2);vec3 rd=mix(vec3(.60,.68,.82),vec3(.67,.74,.87),ln(p*.7));
  rd=mix(rd,vec3(.76,.82,.92),smoothstep(.70,.74,ln(p*1.5+9.))*.7);c=mix(c,rd,mk);
  float r=length(p),ax=min(abs(p.x),abs(p.y)),lk=max(max(r-15.3,6.5-r),2.45-ax)+(ln(p*.9)-.5)*.8;
  if(lk<.7){float dp=smoothstep(0.,-3.4,lk);vec3 ic=mix(vec3(.50,.76,.86),vec3(.23,.50,.70),dp);
    float a=uBrT*.09;vec2 ce=vec2(cos(a),sin(a))*10.8,dr=vec2(-sin(a),cos(a)),q=p-ce;q=vec2(dot(q,dr)+dot(q,q)*.0,dot(q,normalize(ce)));q.y+=q.x*q.x*.045;
    float wd=1.25*smoothstep(-3.8,-.4,q.x)*(1.-smoothstep(1.4,3.2,q.x)*.75),bd=max(abs(q.y)-wd,abs(q.x+.2)-3.4),fl=max(abs(abs(q.y)-.75-.25*(-q.x-3.6))-.32,abs(q.x+4.1)-.7),fi=max(abs(q.x-.9+abs(q.y)*.55)-.34,abs(q.y)-2.1);
    ic*=1.-.36*(1.-smoothstep(-.25,.45,min(bd,min(fl,fi))));
    vec2 g=p*.42,ig=floor(g),fg=fract(g);float d1=9.,d2=9.;for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){vec2 o=vec2(float(i),float(j)),h=vec2(lh(ig+o),lh(ig+o+7.3)),w=o+h-fg;float d=dot(w,w);if(d<d1){d2=d1;d1=d;}else if(d<d2)d2=d;}
    float ck=sqrt(d2)-sqrt(d1);ic=mix(ic,vec3(.80,.93,.97),(1.-smoothstep(.015,.05,ck))*.75);ic+=vec3(.05)*(1.-smoothstep(.0,.35,ck));
    ic+=vec3(.12)*smoothstep(.80,.84,ln(vec2(p.x+p.y,(p.x-p.y)*7.)*.6));ic+=vec3(.14,.13,.11)*smoothstep(.60,.70,ln(vec2(p.x*.16+p.y*.16,(p.y-p.x)*.55)));
    c=mix(c,ic,smoothstep(.10,.0,lk));c*=1.-.24*smoothstep(.55,.12,lk)*smoothstep(-.02,.10,lk);}`;

function byBuild(){
  BY.balls=BY_BALLS.map(([x,z])=>({hx:x,hz:z,x,z,g:null,on:false,t:0,wait:0,s:1}));BY.sleds=BY_SLEDS.map(([x,z,a])=>({hx:x,hz:z,ha:a,x,z,a,g:null,u:null,t:0,wait:0,s:1,lean:0}));
  brWorld({id:'bay',seed:313,rooms:BY_ROOMS,bush:BY_BUSH,paths:BY_PATHS,land:BY_LAND,soil:[0xf4f8fd,0xdde7f3,0xffffff],hill:[0x5d8fae,0xd6e2ee,0x86a6c2],shelf:3,ink:0x3a4358,lamp:[1,.7,.34],pic:'rgba(150,170,200,.62)',
    leaf:[['#a9dccb','#93cfc0','#c4e8da'],'#1f6a68'],pine:[[0x5f9a92,0x24545c,0xe6eef6],[0x528a88,0x1f4a55,0xf1f5fa]],clear:(x,z)=>x<-R_BY&&z>-24&&z<20||z<-R_BY&&x>-24&&x<16,
    draw:(c,a,s)=>{c.save();c.beginPath();c.arc(a(0),a(0),15.2*s,0,7);c.arc(a(0),a(0),6.5*s,0,7,true);c.fillStyle='#8fd3ea';c.fill();c.restore();c.fillStyle='#d8e4f2';c.fillRect(a(-15.4),a(-2.3),30.8*s,4.6*s);c.fillRect(a(-2.3),a(-15.4),4.6*s,30.8*s);c.fillStyle='#e0574f';for(const[x,z]of BY_SLEDS){c.beginPath();c.arc(a(x),a(z),1.5*s,0,7);c.fill()}},
    mats:{snow:['#f1f5fb','#9cb2d2'],snowD:['#d5e1f0','#7d95ba'],ice:['#b4e6f3','#4a98bf'],iceD:['#86cbe4','#33749f'],wood:['#a97c5c','#59392b'],woodL:['#d0a57c','#80593d'],red:['#d85f54','#7a2830'],redD:['#b84a48','#5f1f2b'],white:['#f4ede0','#aaa2ae'],
      stone:['#aab5c6','#55617b'],rock:['#8896b0','#3c4966'],rockD:['#6d7c98','#2d3852'],dark:['#565a70','#262a3a'],gold:['#fbd36f','#b9801e'],lit:['#ffc06a','#d8812e'],slab:['#f2a552','#a85a20'],mouth:['#2b2a3c','#141522'],arrow:['#ffe9a8','#e0b050'],teal:['#62c8bf','#22747d'],navy:['#4d6796','#22304f'],
      fish:['#ff9d7c','#b5483f'],fur:['#c9a184','#6e4a3c'],pine:['#4f8f84','#1c4a50'],pineD:['#3f7a75','#173f48'],rope:['#d9c29a','#8a6c4a'],ember:['#ff8a4a','#c8401e'],cloth:['#e8d9bd','#9c8468'],trim:['#c8d2e0','#6a7893']},
    build:byThings,live:byLive})}
const R_BY=BR_ARENA+.9;

function byThings(T){
  const{PI,D,RM,at,add,B,C,K,O,I,ring,wall,seg,loose,roof,shell,way,drum,boulder,far,lampAt,rr,g}=T;
  const cap=(x,y,z,s,k=.42)=>add('snow',I(s,1),x,y,z,0,x+z,0,[1.1,k,1.05]);
  const tree=(x,z,s)=>{add('wood',C(.3*s,.24*s,1.4*s,6),x,.7*s,z);for(let i=0;i<3;i++){add(i%2?'pineD':'pine',K((1.7-i*.42)*s,(1.9-i*.2)*s,7),x,(1.6+i*1.15)*s,z,0,i+x,0);add('snow',K((1.12-i*.28)*s,(1.1-i*.12)*s,7),x,(2.12+i*1.17)*s,z,0,i+x,0,1,false)}wall(x,z,1.3*s,1.3*s,{round:.72*s})};
  const shard=(x,z,s,solid=true)=>{for(const[a,b,h,r,t]of[[0,0,2.5,.62,.1],[.75,.25,1.6,.44,.42],[-.7,.2,1.35,.4,-.45],[.1,-.6,1.1,.34,-.2]])at(x+a*s,0,z+b*s,b*.4,a,-t,()=>{add(h>2?'ice':'iceD',C(r*s,r*.85*s,h*s*.7,6),0,h*s*.35,0);add(h>2?'ice':'iceD',K(r*.85*s,h*s*.5,6),0,h*s*.94,0)});cap(x,.12,z+.3,1.1*s,.3);if(solid)wall(x,z,1.9*s,1.7*s,{round:.95*s})};
  const barrel=(x,z,f)=>{add('woodL',C(.52,.52,1.1,9),x,.55,z);for(const y of[.25,.85])add('dark',C(.56,.56,.12,9),x,y,z,0,0,0,1,false);if(f)for(let i=0;i<4;i++)fishy(x+Math.cos(i*1.6)*.2,1.2,z+Math.sin(i*1.6)*.2,.62,i*1.6,-1.1);else cap(x,1.16,z,.44,.3)};
  function fishy(x,y,z,s,ry=0,rx=0,rz=0,m='fish'){at(x,y,z,rx,ry,rz,()=>{add(m,O(.42*s),0,0,0,0,0,0,[.45,.8,1.6]);add(m,K(.26*s,.42*s,4),0,0,-.74*s,PI/2,0,0,[.35,1,1])})}

  /* ---- the middle: the lighthouse on its rock. Four doors, one at the end of each causeway ---- */
  {const r=RM.light;add('snowD',C(6.9,6.4,.34,24),0,-.1,0,0,0,0,1,false);at(0,0,0,0,0,0,()=>{
    for(let i=0;i<5;i++)add(i%2?'wood':'woodL',C(4.9-i*.98,4.9-i*.98,.05,20),0,.09+i*.012,0,0,i,0,1,false);
    const slab=(y,h,w,m)=>add(m,B(w,h,.8),0,y,0);
    drum(r,[0,90,180,270],24,(front,i,w)=>{if(front){slab(.38,.76,w,'stone');roof(r,()=>slab(1.68,1.84,w,i%4>1?'red':'white'))}else{slab(.38,.76,w,'stone');slab(1.68,1.84,w,i%4>1?'red':'white')}},w=>{for(const q of[-1,1])add('stone',B(.6,2.7,1),q*(w/2+.22),1.35,.35);add('stone',B(w+1.3,.55,1.3),0,2.9,.4);cap(0,3.2,.45,1,.24);cap(1.2,3.18,.4,.7,.26);cap(-1.2,3.18,.4,.7,.26)},{arch:false});
    /* the lamp's own machine, and what a keeper keeps */
    add('stone',C(1.05,.95,.5,10),0,.32,0);add('gold',C(.5,.42,2,8),0,1.5,0);ring('gold',.86,.1,0,1.25,0,PI/2,0,0,14);ring('dark',.6,.08,0,2.1,0,PI/2,0,0,12);wall(0,0,2,2,{round:1.05});
    at(-2.9,0,-2.2,0,.92,0,()=>{add('wood',B(1.9,.5,1),0,.3,0);add('red',B(1.5,.2,1.04),.2,.62,0,0,0,0,1,false);add('white',B(.4,.24,.8),-.7,.66,0)});barrel(2.9,-2.4);
    roof(r,()=>{add('white',C(5.15,4.35,1.7,20),0,3.45,0);add('red',C(4.35,3.75,1.35,20),0,4.97,0);add('white',C(3.75,3.3,1.05,20),0,6.17,0);add('dark',C(3.8,3.8,.26,16),0,6.8,0);for(let i=0;i<16;i++)add('dark',B(.1,.62,.1),Math.cos(i*.3927)*3.6,7.2,Math.sin(i*.3927)*3.6,0,0,0,1,false);ring('dark',3.6,.07,0,7.5,0,PI/2,0,0,20);
      add('lit',C(1.85,1.85,1.45,10),0,7.6,0,0,0,0,1,false);for(let i=0;i<10;i++)add('dark',B(.12,1.5,.12),Math.cos(i*.628)*1.95,7.6,Math.sin(i*.628)*1.95,0,0,0,1,false);add('red',K(2.7,1.5,12),0,9.05,0);add('gold',O(.34),0,10,0,0,0,0,[1,1.4,1]);
      for(const[a,y,s]of[[.3,6.95,.9],[2.2,6.95,1],[3.9,6.95,.8]])cap(Math.cos(a)*3.2,y,Math.sin(a)*3.2,s,.22);cap(-.5,8.95,-.6,1.3,.36);
      for(const[a,y]of[[.785,4.1],[2.36,4.1],[3.93,4.1],[5.5,4.1]])at(Math.cos(a)*4.72,y,Math.sin(a)*4.72,0,PI/2-a,0,()=>{add('dark',C(.46,.46,.2,10),0,0,0,PI/2);add('lit',C(.32,.32,.24,10),0,0,.02,PI/2,0,0,1,false)})})});
    lampAt(0,0,[1,.76,.4],7,.55);
    /* two red flags where each causeway meets the shore: aim between them */
    for(const[x,z]of[[1,0],[-1,0],[0,1],[0,-1]])for(const q of[-1,1]){const a=x*16.2+z*q*2.8,b=z*16.2+x*q*2.8;add('wood',C(.1,.08,2.2,5),a,1.1,b);add('red',B(.75,.5,.06),a+.4,1.9,b,0,.3,0);cap(a,.05,b,.5,.4)}}

  /* ---- north west: the great igloo ---- */
  {const r=RM.igloo;at(r.x,0,r.z,0,0,0,()=>{
    add('snowD',C(r.hw,r.hw,.06,28),0,.04,0,0,0,0,1,false);for(let i=0;i<9;i++){const a=i*2.4,q=2+(i%4)*1.1;add(i%2?'ice':'snow',C(.85,.85,.05,7),Math.cos(a)*q,.075,Math.sin(a)*q,0,a,0,1,false)}
    for(const[x,z,a]of[[2.6,2.4,.4],[-3.6,3.2,2]])add('fur',C(1.3,1.3,.06,7),x,.1,z,0,a,0,[1,1,.75]);
    drum(r,[45,180,270],32,(front,i,w)=>{const m=i%2?'snow':'snowD';if(front){add(m,B(w-.05,.75,.9),0,.38,0);roof(r,()=>add(m==='snow'?'snowD':'snow',B(w-.05,1.15,.9),0,1.35,-.04,-.08))}else{add(m,B(w-.05,.95,.9),0,.48,0);add(m==='snow'?'snowD':'snow',B(w-.05,1,.9),0,1.45,-.04,-.08)}},
      w=>{for(let i=0;i<2;i++)ring(i?'snowD':'snow',2.12,.5,0,.15,.35+i*.85,0,0,0,9,PI,4);cap(0,2.75,.9,.9,.3);add('ice',K(.16,.7,5),-1.1,1.9,1.4,PI);add('ice',K(.13,.5,5),.9,2,1.4,PI)});
    /* the fire, and blocks somebody was still cutting */
    for(let i=0;i<9;i++)add(i%2?'rock':'rockD',I(.34,0),Math.cos(i*.7)*1.05,.16,Math.sin(i*.7)*1.05,i,i,0);for(let i=0;i<4;i++)add('wood',C(.13,.1,1.3,5),0,.28,0,1.15,i*.785,0);wall(r.x,r.z,2,2,{round:1.05});
    for(const[x,z,a]of[[3.6,-1.6,.3],[-1.2,3.9,1.4]]){add('snow',B(1.9,.8,1.1),x,.42,z,0,a,0);add('snowD',B(1.2,.6,.9),x+.1,1.1,z,0,a+.4,0);wall(r.x+x,r.z+z,1.9,1.7,{round:.95})}
    roof(r,()=>{const H=4.1;for(let j=0;j<5;j++){const a0=(j+.5)*16*D,rad=(r.hw+.1)*Math.cos(a0),y=1.95+H*Math.sin(a0),n=Math.max(6,Math.round(rad*2*PI/1.75)),w=2*rad*Math.sin(PI/n);for(let i=0;i<n;i++){const a=(i+(j%2)*.5)/n*PI*2;at(Math.cos(a)*rad,y,Math.sin(a)*rad,0,PI/2-a,0,()=>add((i+j)%3?'snow':'snowD',B(w-.03,1.5,.7),0,0,0,-a0*.92))}}
      add('ice',C(1.25,1,.4,8),0,6.1,0);add('dark',C(.5,.5,.3,8),0,6.35,0)})});
    lampAt(r.x,r.z,[1,.62,.26],8.5,.8)}

  /* ---- north east: the smokehouse, the reddest thing in the bay ---- */
  {const r=RM.cabin;at(r.x,0,r.z,0,0,0,()=>{
    for(let i=0;i<8;i++)add(i%2?'wood':'woodL',B(r.hw*2/8-.02,.06,r.hd*2),(i-3.5)*r.hw/4,.04,0,0,0,0,1,false);add('redD',B(5,.05,3.4),-1,.09,.6,0,0,0,1,false);add('cloth',B(4.2,.05,2.6),-1,.105,.6,0,0,0,1,false);
    const plank=(L,y,h,mm)=>{const n=Math.max(1,Math.round(L/.95)),w=L/n;for(let i=0;i<n;i++)add(i%2?mm:mm+'D',B(w-.03,h,.8),(i-(n-1)/2)*w,y,0)};
    shell(r,1,{w:[[1,3.6]],s:[[-1,3.6]],e:[[-1,3.4]]},'gold',(L,front)=>{add('stone',B(L,.5,1),0,.25,0);if(front)roof(r,()=>{plank(L,1.55,2.1,'red');add('white',B(L,.24,.95),0,2.7,0)});else{plank(L,1.55,2.1,'red');add('white',B(L,.24,.95),0,2.7,0)}},
      way(w=>{for(const q of[-1,1])add('white',B(.5,3,1.1),q*(w/2+.2),1.5,.35);add('white',B(w+1.3,.5,1.3),0,3.1,.4);cap(0,3.4,.4,1.1,.24);cap(1.3,3.36,.4,.7,.26);fishy(0,3.7,1.05,1.5,PI/2,0,0,'gold')},false),()=>{});
    /* a stove, a table, and lunch */
    at(-3.4,0,-3,0,0,0,()=>{add('dark',B(1.7,1.3,1.3),0,.65,0);add('ember',B(.8,.5,.1),0,.6,.67,0,0,0,1,false);add('dark',C(.26,.26,1.6,7),0,2.1,-.2)});wall(r.x-3.4,r.z-3,2,1.6);
    at(1.4,0,-.9,0,.1,0,()=>{add('woodL',B(2.6,.18,1.4),0,.95,0);for(const q of[-1,1])add('wood',B(.2,.9,1.1),q*1.05,.45,0);fishy(-.5,1.12,0,1,.4);fishy(.55,1.12,.1,.9,-.3);});wall(r.x+1.4,r.z-.9,2.6,1.5);
    for(const[x,z,f]of[[5.4,-4,1],[4.3,-4.2,0],[-5.4,3.9,1]]){barrel(x,z,f)}wall(r.x+4.9,r.z-4.1,2.2,1.2);wall(r.x-5.4,r.z+3.9,1.1,1.1,{round:.56});
    roof(r,()=>{const W=r.hw*2+1.8,Dp=r.hd+1,t=Math.atan2(2.5,Dp),S=Math.hypot(2.5,Dp);for(const q of[-1,1])at(0,4.05,q*Dp/2,q*t,0,0,()=>{add('wood',B(W-.2,.24,S),0,0,0);add('snow',B(W,.42,S-.2),0,.3,q*-.15);add('snowD',B(W-1.4,.1,.5),0,.5,q*(S/2-1),0,0,0,1,false)});
      for(const q of[-1,1])add('red',new THREE.CylinderGeometry(3.45,3.45,.5,3,1).rotateX(PI/2).rotateZ(PI),q*r.hw,3.9,0,0,PI/2,0,[1.72,.9,1]);
      add('snow',C(.5,.5,W-.2,8),0,5.45,0,0,0,PI/2);add('stone',B(1.3,2.4,1.3),-3.4,5.6,-2.2);add('snow',B(1.6,.3,1.6),-3.4,6.85,-2.2)});});
    lampAt(r.x-3,r.z-1.6,[1,.56,.24],7.5,.75)}

  /* ---- south east: a boat turned over on two stone walls ---- */
  {const r=RM.boat;at(r.x,0,r.z,0,0,0,()=>{
    for(let i=0;i<5;i++)add(i%2?'wood':'woodL',B(r.hw*2,.06,r.hd*2/5),0,.04,(i-2)*r.hd*2/5,0,0,0,1,false);
    const stones=(L,y,h)=>{const n=Math.max(1,Math.round(L/1.3)),w=L/n;for(let i=0;i<n;i++)add((i+(y>1?1:0))%2?'stone':'rock',B(w-.04,h,.95),(i-(n-1)/2)*w,y,0,0,rr(-.05,.05))};
    shell(r,1,{n:[[-1,3.6]],w:[[0,3.4]],e:[[0,3.4]]},'gold',(L,front)=>{stones(L,.36,.72);front?roof(r,()=>stones(L,1.2,.95)):stones(L,1.2,.95)},
      way(w=>{for(const q of[-1,1])add('woodL',C(.3,.26,3,7),q*(w/2+.2),1.5,.6);add('woodL',C(.28,.28,w+1.7,7),0,3.05,.6,0,0,PI/2);cap(0,3.3,.6,.9,.22);add('red',B(1.5,.9,.1),0,2.5,.78,0,0,0,1);add('white',B(.9,.16,.14),0,2.5,.8,0,0,.7,1,false);add('white',B(.9,.16,.14),0,2.5,.8,0,0,-.7,1,false)},false),()=>{});
    const crate=(x,z,s,a)=>{add('wood',B(s,s,s),x,s/2,z,0,a);add('dark',B(s+.05,.14,s+.05),x,s/2,z,0,a,0,1,false);wall(r.x+x,r.z+z,s+.1,s+.1)};crate(-3.6,1.6,1.4,.12);crate(4.4,-1.8,1.5,-.1);
    at(.6,0,.9,0,.25,0,()=>{for(const q of[-1,1])add('wood',B(.2,.8,1),q*1.1,.4,0);add('cloth',B(2.8,.16,1.2),0,.85,0);add('rope',C(.4,.4,.3,9),.6,1.05,0)});wall(r.x+.6,r.z+.9,2.8,1.5);barrel(6.6,-3);barrel(-6.6,3);wall(r.x+6.6,r.z-3,1.1,1.1,{round:.56});wall(r.x-6.6,r.z+3,1.1,1.1,{round:.56});
    roof(r,()=>{const L=r.hw*2+4,n=7,hull=(k,m,R=1,y=0)=>{const q=new THREE.CylinderGeometry(R,R,L,2,9,true,k*PI/n,PI/n).rotateZ(PI/2),p=q.attributes.position;for(let i=0;i<p.count;i++){const u=Math.abs(p.getX(i))/(L/2),f=Math.pow(Math.max(0,1-Math.pow(u,2.6)),.62)*.94+.06;p.setY(i,p.getY(i)*(3.6*(.35+.65*f))+1.5+u*u*.5+y);p.setZ(i,p.getZ(i)*5.3*f)}q.computeVertexNormals();add(m,q,0,0,0)};
        for(let k=0;k<n;k++)hull(k,['navy','navy','woodL','wood','woodL','navy','navy'][k]);for(const[x,s]of[[-6.2,1.3],[-3.3,1.6],[-.2,1.75],[3,1.6],[5.8,1.35]])cap(x,4.95-.02*x*x,(x*3%1),s,.26);
        add('red',B(L-3,.55,.3),0,5.1,0,0,0,0);for(const q of[-1,1])add('gold',O(.4),q*(L/2-.1),2.6,0,0,0,0,[1,1.4,1])})});
    lampAt(r.x,r.z,[1,.72,.38],8,.55)}

  /* ---- south west: the snow fort. No roof, walls you hide behind, a flag worth fighting for ---- */
  {const r=RM.fort;at(r.x,0,r.z,0,0,0,()=>{
    add('snowD',C(r.hw,r.hw,.05,28),0,.035,0,0,0,0,1,false);
    drum(r,[315,90,180],32,(front,i,w)=>{add(i%2?'snow':'snowD',B(w-.03,1.25,1),0,.62,0);if(i%2)add('snow',B(w*.78,.55,1.05),0,1.5,0)},w=>{for(const q of[-1,1]){add('snow',C(.85,.72,2.1,8),q*(w/2+.35),1.05,0);add('snowD',C(.9,.9,.3,8),q*(w/2+.35),2.2,0);add('red',K(.6,.9,6),q*(w/2+.35),2.8,0)}});
    add('snowD',C(1.6,1.45,.5,10),0,.25,0);add('woodL',C(.14,.1,5,6),0,2.7,0);wall(r.x,r.z,1.9,1.9,{round:1});for(const[a,b,k]of[[.62,.2,1],[-.5,.5,.9],[-.1,-.6,.95],[.1,.05,1.6]])add('snow',I(.4,1),a,.62+(k>1?.5:0),b);
    for(const[x,z,a]of[[3.1,-1.2,.5],[-2.6,2.9,-.7],[-1.6,-3.6,.2]]){add('snow',B(2.3,.95,.9),x,.48,z,0,a,0);add('snowD',B(1.1,.4,.94),x,1.1,z,0,a,0);wall(r.x+x,r.z+z,1.9,1.6,{round:1})}});
    BY.flag=loose(()=>{add('red',B(2,1.1,.07),1,0,0);add('white',B(.5,1.1,.09),1,0,0,0,0,0,1,false)});BY.flag.position.set(r.x,4.5,r.z)}

  /* ---- west: the hot spring, where a heal gem grows back. East: the drying racks ---- */
  for(let i=0;i<11;i++){const a=i*.571,x=-29+Math.cos(a)*4.1,z=-8.6+Math.sin(a)*4.1;if(i===2||i===3)continue;add(i%2?'rock':'rockD',I(.8+.2*(i%3),0),x,.25,z,i,i*2,0,[1,.85,1]);cap(x,.78+.12*(i%3),z,.62,.34);wall(x,z,1.3,1.3,{round:.72})}
  add('teal',C(3.7,3.7,.06,24),-29,.05,-8.6,0,0,0,1,false);add('ice',C(2.9,2.9,.06,24),-29,.065,-8.6,0,0,0,1,false);add('snow',C(1.1,1,.18,9),-29,.1,-8.6);lampAt(-29,-8.6,[.4,.95,.9],7,.5);
  for(const[x,z,a]of[[29.6,-8,.1]]){at(x,0,z,0,a,0,()=>{for(const q of[-1,1])for(const s of[-1,1])add('wood',C(.13,.1,3,5),q*2,1.4,s*.5,-s*.34);add('wood',C(.1,.1,4.8,5),0,2.72,0,0,0,PI/2);for(let i=0;i<5;i++){add('rope',B(.04,.5,.04),(i-2)*.85,2.45,0,0,0,0,1,false);fishy((i-2)*.85,1.8,0,.95,.2*i,PI/2,0,i%2?'fish':'teal')}cap(-1.2,2.86,0,.4,.3);cap(.9,2.86,0,.5,.3)});wall(x,z,4.6,1.2)}

  /* ---- between the places ---- */
  for(const[x,z,s]of[[-10.4,-28.6,1.15],[13.4,-31.8,1.1],[31.8,-3.6,.9],[29.8,32,1],[-16,32.4,1.1],[-31.6,8.2,1.05],[-30.8,-15.6,1],[12.2,19.6,.95]])tree(x,z,s);
  for(const[x,z,s]of[[-17.6,-29.6,1],[-19,-3.8,.85],[8,-19.6,.85],[19.6,-6.2,.95],[7.4,33,.9],[-19.4,15,.8]])shard(x,z,s);
  for(const[x,z,r]of[[28.6,-32.4,1.1],[19,31.6,1],[-31.6,32,1]])boulder(x,z,r,'snow');
  /* the toboggans: curled wood, red runners, a rope to hold */
  for(const q of BY.sleds){q.g=loose(()=>{for(let i=0;i<4;i++)add(i%2?'wood':'woodL',B(.36,.14,2.7),(i-1.5)*.38,.42,-.1);for(let i=0;i<4;i++){add(i%2?'wood':'woodL',B(.36,.14,.7),(i-1.5)*.38,.6,1.46,-.62);add(i%2?'wood':'woodL',B(.36,.14,.5),(i-1.5)*.38,.98,1.7,-1.45)}
      for(const x of[-1,1]){add('red',B(.14,.16,3),x*.66,.13,-.05);add('red',B(.14,.16,.9),x*.66,.34,1.72,-.6);for(const z of[-.9,.6])add('dark',B(.1,.3,.1),x*.66,.28,z,0,0,0,1,false)}add('red',B(1.5,.1,.3),0,.52,-.9,0,0,0,1,false);add('red',B(1.5,.1,.3),0,.52,.5,0,0,0,1,false);ring('rope',.62,.05,0,.86,1.2,-.9,0,0,10,PI)});q.g.position.set(q.x,0,q.z);q.g.rotation.y=q.a}

  /* ---- the edge: ice cliffs behind with a ship stuck in them, a low rim of floes in front ---- */
  const R=R_BY;far(()=>{for(const ax of[true,false])for(let t=-R-1,i=0;t<R+2;t+=3.1,i++){const x=ax?t:-R-1,z=ax?-R-1:t,h=2.6+1.7*Math.abs(Math.sin(i*1.7)),hull=ax&&Math.abs(x+4)<7;if(hull&&h>2.4)add('iceD',I(1.6,0),x,.5,z,i,i,0);else{add(i%2?'ice':'iceD',I(1.9,0),x,h*.4,z,i*.3,i*1.4,.2,[.95,h*.5,.95]);add(i%3?'iceD':'rock',I(2.2,0),x-(ax?1.2:2.2),h*.6,z-(ax?2.2:1.2),i,i,0,[1,h*.46,1]);if(i%2)add('snow',I(1.8,1),x-(ax?0:1),h*1.12,z-(ax?1:0),0,i,0,[1.1,.36,1.1])}}
    /* her bow broke through the ice and there she stayed */
    at(-4,1.4,-49,-.1,.16,.05,()=>{const q=B(9.6,7.4,15).toNonIndexed(),p=q.attributes.position;for(let i=0;i<p.count;i++){const f=p.getZ(i)>0,lo=p.getY(i)<0;p.setX(i,p.getX(i)*(f?.05:1)*(lo?.62:1));if(f)p.setZ(i,p.getZ(i)+(lo?-2.6:1.4))}q.computeVertexNormals();add('navy',q,0,1.6,0);
      const w=B(9.9,.7,15.2).toNonIndexed(),pw=w.attributes.position;for(let i=0;i<pw.count;i++)if(pw.getZ(i)>0){pw.setX(i,pw.getX(i)*.07);pw.setZ(i,pw.getZ(i)+1.5)}add('woodL',w,0,5.4,0);const s=B(8.6,.5,14.6).toNonIndexed(),ps=s.attributes.position;for(let i=0;i<ps.count;i++)if(ps.getZ(i)>0){ps.setX(i,ps.getX(i)*.07);ps.setZ(i,ps.getZ(i)+.2)}add('red',s,0,1,0,0,0,0,[1.05,1,1.02]);
      add('wood',C(.34,.2,7,6),0,7,11,1.1);add('gold',O(.7),0,5.6,9.2,0,0,0,[1,1.3,1]);for(const[z,h]of[[1,15],[-5,12]]){add('wood',C(.42,.26,h,7),0,5+h/2,z);for(const y of[.5,.8]){add('wood',C(.18,.18,8-y*4,5),0,5+h*y,z,0,0,PI/2);add('cloth',B(7-y*4,h*.22,.16),0,5+h*(y-.13),z+.2,.12,0,.03);cap(0,5.3+h*y,z,.8,.2)}}cap(-1.6,5.9,-2,1.7,.3);cap(1.4,5.9,2,1.4,.3)});
    for(const[x,z,s,h]of[[-30,-62,13,22],[14,-66,15,26],[38,-60,11,17],[-62,-26,14,24],[-66,8,12,19],[-60,34,13,21],[-58,-58,18,31]]){add('rock',K(s,h,6),x,h/2+1,z,0,x,0,1,false);add('snow',K(s*.52,h*.5,6),x,h*.76+1.3,z,0,x,0,1,false)}});
  for(let t=-R,i=0;t<=R+.1;t+=2.1,i++)for(const[x,z]of[[t,R],[R,t]]){add(i%3?'ice':'iceD',I(1.1,0),x,.02,z,i,i*2,0,[1.1,.6+.25*(i%3),1]);if(i%2===0)cap(x,.55,z,.85,.36)}
  far(()=>{for(let i=0;i<26;i++){const a=rr(-.4,1.97),q=rr(56,96);add(i%2?'snow':'ice',C(rr(2.4,5.4),rr(2,5),.8,7),Math.cos(a)*q,-14.6,Math.sin(a)*q,0,i,0,1,false)}});

  /* ---- the snowballs ---- */
  for(const b of BY.balls){b.g=loose(()=>{add('snow',I(1.12,2),0,0,0);for(let i=0;i<7;i++){const a=i*2.4,y=1-i/3.2,q=Math.sqrt(Math.max(0,1-y*y));add(i%2?'snowD':'iceD',I(.3,0),Math.cos(a)*q*.98,y*.98,Math.sin(a)*q*.98,i,i,0,[1,1,1],false)}});b.g.position.set(b.x,1.05,b.z)}}

function byLive({g,rr}){
  /* the beam: a warm wedge that sweeps the snow */
  const w=new THREE.Mesh(new THREE.RingGeometry(6.4,36,14,6,-.15,.3).rotateX(-Math.PI/2),new THREE.ShaderMaterial({transparent:true,depthWrite:false,uniforms:{},vertexShader:'varying vec2 v;void main(){v=vec2(length(position.xz),atan(-position.z,position.x)/.15);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:'varying vec2 v;void main(){float e=1.-smoothstep(.55,1.,abs(v.y)),l=smoothstep(6.4,8.,v.x)*(1.-smoothstep(24.,36.,v.x));gl_FragColor=vec4(1.,.80,.38,e*l*.46);}'}));w.position.y=.1;w.renderOrder=3;g.add(w);BY.beamM=w;
  const cone=(r,h,c,o,n)=>{const m=new THREE.InstancedMesh(new THREE.ConeGeometry(r,h,6,1,true).translate(0,h/2,0),bwGlow(c,o),n);m.frustumCulled=false;m.renderOrder=4;g.add(m);return m};BY.fire=[cone(.55,1.3,0xe8661c,.9,1),cone(.34,1,0xffb03a,.9,1)];
  /* steam off the spring, smoke from the chimneys: soft little puffs, no fog */
  const puff=(n,c,o)=>{const m=new THREE.InstancedMesh(new THREE.IcosahedronGeometry(.5,1),new THREE.MeshLambertMaterial({color:c,transparent:true,opacity:o,depthWrite:false}),n);m.frustumCulled=false;m.renderOrder=4;g.add(m);return m};BY.steam=puff(10,0xffffff,.42);BY.smoke=puff(12,0xe9edf4,.62);
  const N=70,p=new Float32Array(N*3),l=[];for(let i=0;i<N;i++)l.push([rr(-20,20),rr(0,9),rr(-20,20),rr(0,6)]);const fg=new THREE.BufferGeometry();fg.setAttribute('position',new THREE.BufferAttribute(p,3));const s=new THREE.Points(fg,new THREE.PointsMaterial({map:SMOKE_T,color:0xffffff,size:.3,transparent:true,opacity:.9,depthWrite:false,toneMapped:false}));s.frustumCulled=false;g.add(s);BY.snow=[fg,l]}

/* ---- a snowball: whoever walks into it sends it. It bowls over everybody else on its way and breaks on the first wall ---- */
function byRoll(i,x,z,a,own){const b=BY.balls[i];if(!b||b.on)return;Object.assign(b,{on:true,t:0,x,z,a,own,hit:new Set(own?[own]:[]),px:x,pz:z});if(brNear(x,z)){sfx('roll');ringFx(x,z,0xffffff,.6,2,.35,.7)}}
function byBalls(dt){
  for(const[i,b]of BY.balls.entries()){
    if(b.wait>0){b.wait-=dt;b.s=b.wait>.6?0:1-b.wait/.6;if(b.wait<=0){b.wait=0;b.s=1}}
    else if(!b.on){if(bwLive())for(const u of bwAll()){if(u.net||u.hop)continue;const dx=b.x-u.x,dz=b.z-u.z,d=Math.hypot(dx,dz);if(d>1.75)continue;const v=u===P&&P.roll>0?[P.rdx*9,P.rdz*9]:[u.vx,u.vz],sp=Math.hypot(...v);if(sp<1.4||(v[0]*dx+v[1]*dz)/sp/(d||1)<.3)continue;
        const a=Math.atan2(v[0]/sp+dx/(d||1)*.5,v[1]/sp+dz/(d||1)*.5);byRoll(i,b.x,b.z,a,u);bwSay('b',i,b.x,b.z,a,bwId(u));break}}
    else{b.t+=dt;const sp=Math.min(15,5+b.t*22),st=sp*dt;b.x+=Math.sin(b.a)*st;b.z+=Math.cos(b.a)*st;b.s=Math.min(1.3,1+b.t*.25);const R=1.12*b.s,near=brNear(b.x,b.z);
      b.spin=(b.spin||0)+st/R;b.g.rotation.set(b.spin,b.a,0,'YXZ');if(near&&Math.random()<dt*22)bwPuff(b.x-Math.sin(b.a)*.8+rnd(-.5,.5),.25,b.z-Math.cos(b.a)*.8+rnd(-.5,.5),rnd(.28,.5),0xf4f9ff,0,.9,0,.6);
      for(const u of bwAll()){if(b.hit.has(u)||u.hop||Math.hypot(u.x-b.x,u.z-b.z)>R+.55)continue;b.hit.add(u);const own=b.own,o=own===P?BR.me:own;if(own&&brMate(o,u===P?BR.me:u)||own===P&&u.ally||u===P&&own&&own.ally)continue;if(bwHit(u,28,b.x-Math.sin(b.a),b.z-Math.cos(b.a),14,o)){bwSnowed(u);if(brNear(u.x,u.z)){sfx('slam');if(u===P||own===P)shake=Math.max(shake,.16)}}}
      if(b.t>1.9||brInWall(b.x+Math.sin(b.a)*.7,b.z+Math.cos(b.a)*.7,.25)){b.on=false;if(near){sfx('shatter');brGlow(b.x,b.z,0xcfe6ff,4,.4,.6);for(let k=0;k<12;k++){const a=k/12*6.283;iceShard(b.x,.9,b.z,['#ffffff','#9cb8dc'],rnd(1,1.7),Math.cos(a)*rnd(2,5),rnd(2.4,5),Math.sin(a)*rnd(2,5),.7)}bwBurst(b.x,.8,b.z,10,.62,0xf4f9ff,4,2,.8)}b.x=b.hx;b.z=b.hz;b.wait=9;b.s=0;b.g.rotation.set(0,i,0)}}
    b.g.visible=b.s>.02;b.g.scale.setScalar(Math.max(.01,b.s));b.g.position.set(b.x,1.05*b.s,b.z)}
  BR_MAP.danger=BY.balls.filter(b=>b.on).map(b=>({x:b.x+Math.sin(b.a)*3,z:b.z+Math.cos(b.a)*3,r:2.4}))}
/* ---- a toboggan: step on and it goes. You lean, it turns; it stops at a wall, when you roll off, or after two and a half seconds ---- */
const BY_RIDE=2.6;
function bySled(i,u,a){const s=BY.sleds[i];if(!s||s.u||!u)return;Object.assign(s,{u,t:0,a,v:5,x:u.x,z:u.z,s:1,wait:0,hit:new Set([u])});u.ride=s;u.hopY=.5;if(brNear(u.x,u.z)){sfx('hop');sfx('roll');bwBurst(u.x,.3,u.z,7,.4,0xf4f9ff,3,1.4,.6)}}
function byOff(i,say){const s=BY.sleds[i],u=s.u;if(!u)return;if(say)bwSay('q',i);u.ride=null;u.hopY=0;u.hopT=G.time+1;s.u=null;s.wait=9;if(brNear(s.x,s.z)){sfx('whump');bwBurst(s.x,.5,s.z,12,.6,0xf4f9ff,4.4,2.4,.8)}}
function bySleds(dt){
  for(const[i,s]of BY.sleds.entries()){let y=0,tilt=0;
    if(s.wait>0){s.wait-=dt;s.s=s.wait>.5?Math.max(0,s.s-dt*3.5):1-s.wait/.5;if(s.s<=0||s.wait<=.5){s.x=s.hx;s.z=s.hz;s.a=s.ha;s.lean=0}if(s.wait<=0)s.s=1}
    else if(!s.u){if(bwLive())for(const u of bwAll()){if(u.net||u.hop||u.ride||u.pose||G.time<(u.hopT||0)||bwBusy(u)||Math.hypot(u.x-s.x,u.z-s.z)>1.25)continue;const a=Math.hypot(u.vx,u.vz)>1.5?Math.atan2(u.vx,u.vz):s.ha,b=toyClear(u.x,u.z,a,4)?a:s.ha;bySled(i,u,b);bwSay('r',i,bwId(u),+b.toFixed(2));break}}
    else{const u=s.u,up=u===P?P.alive:u.state!=='dead';s.t+=dt;s.v=Math.min(16,s.v+dt*22);
      if(!up||u.ride!==s||BR.over)byOff(i,!u.net);
      else if(!u.net){
        /* where the rider wants to go: your stick, or the one a rival is after. Rivals look ahead for walls */
        let w=s.a;if(u===P){if(Math.hypot(P.wx||0,P.wz||0)>.2)w=Math.atan2(P.wx,P.wz)}else{const f=u.foe&&u.foe.cls||u.foe&&u.foe.isMe?u.foe:null;if(f)w=Math.atan2(f.x-u.x,f.z-u.z);for(const o of[0,.45,-.45,.9,-.9,1.4,-1.4])if(toyClear(u.x,u.z,w+o,5)){w+=o;break}}
        const d=toyTurn(s.a,w),st=clamp(d,-3*dt,3*dt);s.a+=st;s.lean+=(clamp(d,-1,1)*.3-s.lean)*Math.min(1,dt*7);u.vx=Math.sin(s.a)*s.v;u.vz=Math.cos(s.a)*s.v;u.kx=u.kz=0;if(u!==P)u.rollT=0;
        const X=u.x+Math.sin(s.a)*1.1,Z=u.z+Math.cos(s.a)*1.1,wall=s.t>.12&&(brInWall(X,Z,.3)||Math.max(Math.abs(X),Math.abs(Z))>38.6);
        if(wall&&u===P)shake=Math.max(shake,.14);if(wall||s.t>BY_RIDE||u===P&&P.roll>0||bwBusy(u))byOff(i,true)}
      else{const v=Math.hypot(u.vx,u.vz);if(v>3){const d=toyTurn(s.a,Math.atan2(u.vx,u.vz));s.a+=d*Math.min(1,dt*9);s.lean+=(clamp(d*3,-1,1)*.3-s.lean)*Math.min(1,dt*7)}if(s.t>BY_RIDE+1)byOff(i,false)}
      if(s.u){s.x=u.x;s.z=u.z;y=.08+.07*Math.abs(Math.sin(s.t*17));tilt=-s.lean;u.hopY=.5+y;const near=brNear(s.x,s.z);
        if(near&&Math.random()<dt*46)bwPuff(s.x-Math.sin(s.a)*1.3+rnd(-.7,.7),.25,s.z-Math.cos(s.a)*1.3+rnd(-.7,.7),rnd(.3,.58),0xf4f9ff,-Math.sin(s.a)*2,1.5,-Math.cos(s.a)*2,.7);
        const o=u===P?BR.me:u;for(const e of bwAll()){if(s.hit.has(e)||e.hop||e.ride||Math.hypot(e.x-s.x-Math.sin(s.a)*.6,e.z-s.z-Math.cos(s.a)*.6)>1.7)continue;s.hit.add(e);if(brMate(o,e===P?BR.me:e))continue;if(bwHit(e,18,s.x-Math.sin(s.a),s.z-Math.cos(s.a),15,o)){bwSnowed(e,2.6);if(brNear(e.x,e.z)){sfx('slam');if(e===P||u===P)shake=Math.max(shake,.16)}}}
        BR_MAP.danger.push({x:s.x+Math.sin(s.a)*3.4,z:s.z+Math.cos(s.a)*3.4,r:2.2})}}
    s.g.visible=s.s>.02;s.g.scale.setScalar(Math.max(.01,s.s));s.g.position.set(s.x,y,s.z);s.g.rotation.set(0,s.a,tilt,'YXZ')}}
/* the light finds you: rivals see you for a moment, even in a bush */
function byBeam(dt){
  BY.beam=(.6+BY.t*.4)%(Math.PI*2);BY.beamM.rotation.y=-BY.beam;if(!bwLive())return;
  for(const u of bwAll()){const r=Math.hypot(u.x,u.z);if(r<7||r>33||angDiff(Math.atan2(u.z,u.x),BY.beam)>.13)continue;const m=brRoomAt(u.x,u.z);if(m&&!m.open)continue;const k=6.6/r;if(!brClear(u.x*k,u.z*k,u.x,u.z))continue;
    const q=u===P?BR.me:u,hid=brBushAt(u.x,u.z)>=0;if(hid&&!(u.litT>G.time)&&brNear(u.x,u.z)){ringFx(u.x,u.z,0xffd36a,.6,2.8,.5,.9);if(u===P)sfx('spark')}brOpen(q,1.6);u.litT=G.time+1.6}}
function byTick(dt){
  const t=bwClock(BY,dt);byBeam(dt);byBalls(dt);bySleds(dt);brJumps(dt);
  BY.flag.rotation.y=-.5+.22*Math.sin(t*1.6);BY.flag.scale.z=1+.5*Math.sin(t*3);
  BY.fire.forEach((m,i)=>{bwPut(m,0,-24.5,.25,-24.5,0,t*(1.5+i),0,[1+.1*Math.sin(t*9+i),1+.18*Math.sin(t*(11+i*3)),1]);m.instanceMatrix.needsUpdate=true});
  const puffs=(m,n,x,y,z,sx,h,s)=>{for(let i=0;i<n;i++){const k=(t*.22+i/n)%1,a=i*2.4;bwPut(m,i,x(i)+Math.cos(a)*sx+k*.8,y(i)+k*h,z(i)+Math.sin(a)*sx,a,t*.3,0,s*Math.sin(Math.PI*Math.min(1,k*1.15+.02)))}m.instanceMatrix.needsUpdate=true};
  puffs(BY.steam,10,()=>-29,()=>.2,()=>-8.6,2,2.6,1.1);const fade=RMF('cabin'),fi=RMF('igloo');puffs(BY.smoke,12,i=>i%2?21.1:-24.5,i=>i%2?6.8:6.4,i=>i%2?-26.2:-24.5,.16,4.4,1.25);BY.smoke.visible=fade<.3&&fi<.3;
  const[fg,l]=BY.snow,p=fg.attributes.position;for(let i=0;i<l.length;i++){const q=l[i],y=9-(t*1.1+q[1]*3)%9;p.setXYZ(i,camT.x+((q[0]+t*.7+Math.sin(t*.6+q[3])*.8-camT.x)%40+60)%40-20,y,camT.z+((q[2]+Math.cos(t*.5+q[3])*.8-camT.z)%40+60)%40-20)}p.needsUpdate=true}
const RMF=id=>{const r=BR_ROOMS.find(q=>q.id===id);return r?r.fade.value:0};
BR_MAPS.bay={id:'bay',name:'the frozen bay',at:'where the ships stopped',ground:true,build:byBuild,tick:byTick,garden:{x:-29,z:-8.6},pests:['penguin','snowman','penguin'],lists:null,g:null,mask:null,water:null,pads:null,danger:null,
  grip:u=>byIce(u.x,u.z)?.11:1,
  toys(){return BY.signs||(BY.signs=BY.sleds.map(s=>({x:s.hx,z:s.hz,y:1.9,name:'toboggan',get on(){return!s.u&&!(s.wait>0)}})))},
  reset(){bwReset();BY.t=0;for(const b of BY.balls)Object.assign(b,{on:false,wait:0,s:1,x:b.hx,z:b.hz,own:null});for(const s of BY.sleds)Object.assign(s,{u:null,wait:0,s:1,x:s.hx,z:s.hz,a:s.ha,lean:0});BY.signs=null},
  /* a rival with a snowball between you and it knows what to do */
  short(u,x,z){const f=u.foe;
    if(!u.ride&&G.time>(u.hopT||0)+3){const D=Math.hypot(x-u.x,z-u.z),far=f&&f.cls?Math.hypot(f.x-u.x,f.z-u.z):0;if(!f&&D>13||far>5&&far<15){const s=BY.sleds.find(s=>!s.u&&!(s.wait>0)&&Math.hypot(s.x-u.x,s.z-u.z)<(f?5:9)&&brWalk(u.x,u.z,s.x,s.z,.5));if(s)return s}}
    if(!f||f.isBox||!f.cls||G.time-u.foeT>.5||u.hp<u.max*.3)return null;const a=Math.atan2(f.x-u.x,f.z-u.z);return BY.balls.find(b=>{if(b.on||b.wait>0)return false;const d=Math.hypot(b.x-u.x,b.z-u.z);return d<5&&angDiff(Math.atan2(b.x-u.x,b.z-u.z),a)<.4&&Math.hypot(f.x-b.x,f.z-b.z)<13&&brWalk(u.x,u.z,b.x,b.z,.3)})||null},
  hear(m){if(bwHear(BY,m))return;const[k,...a]=m;if(k==='b')byRoll(a[0],a[1],a[2],a[3],bwGet(a[4]));if(k==='r')bySled(a[0],bwGet(a[1]),a[2]);if(k==='q')byOff(a[0],false)}};
