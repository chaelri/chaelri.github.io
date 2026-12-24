'use strict';
/* ================= royale: the crooked fair =================
   A travelling fair at dusk that opened one evening and never closed. The shape to remember is a wheel: eight straight roads from the carousel, four of them
   into a building, four of them out to the corners. What you play with: the carousel floor turns and takes you along, loot and all; four cannons: you climb
   into the barrel, the fuse burns down, and you are shot across the fair onto a bullseye (and onto whoever stands there); two strength testers: step on the
   plate, the bell rings and everybody round it is knocked off their feet; bumper cars guard the heal gem in their rink. */
const FR={t:0,floor:null,horses:[],cars:[],bells:[],guns:[],marks:[],puppets:[],wheel:null,gems:null,say:0};
const FR_ROOMS=[
  {id:'carousel',name:'the carousel',x:0,z:0,hw:7.4,hd:7.4,round:true,open:true,tint:[1.14,1.02,.96],loot:[[-3.1,-1.2],[3.1,1.2]],guard:null},
  {id:'bigtop',name:'the big top',x:0,z:-26,hw:7.4,hd:7.4,round:true,tint:[1.2,1.02,.86],loot:[[-2.4,-5],[2.4,-5],[-5.2,.2]],guard:['bear',0,-1.2,'fire']},
  {id:'rink',name:'the bumper cars',x:26,z:0,hw:6.8,hd:6.2,open:true,tint:[.98,1.02,1.2],loot:[[-5.4,-4.8],[5.4,4.8]],guard:null},
  {id:'theatre',name:'the puppet theatre',x:0,z:26,hw:7.6,hd:5,tint:[1.18,.92,1.02],loot:[[-6,-3.4],[6.2,-3.4],[-1.8,1.2]],guard:['rocker',.6,-1.4,'water']},
  {id:'candy',name:'the candy shop',x:-26,z:0,hw:5.4,hd:6.6,tint:[1.18,1,1.04],loot:[[-3.8,-5.2],[3.8,5],[-3.8,2.6]],guard:['rocker',1.4,-1.8,'nature']}];
const FR_BUSH=[[-13.4,-21.2,3.8,3.4],[13,-21,3.8,3.4],[21.4,-13,3.4,3.8],[21,13.4,3.4,3.8],[13.4,21,3.8,3.4],[-13,21.4,3.8,3.4],[-21.2,13,3.4,3.8],[-21,-13.4,3.4,3.8],[-14,-30.6,4.2,3.2],[24.4,-30.6,4.2,3.2],[30.8,-20,3.2,4.2],[30.6,24.2,3.2,4.2],[-24,30.8,4.2,3.2],[14.6,30.6,4.2,3.2],[-30.8,20,3.2,4.2],[-30.8,-24,3.2,4.2],
  [-38,-38,3.6,3.6],[38,-38,3.6,3.6],[-38,38,3.6,3.6],[38,38,3.6,3.6]];
const FR_PATHS=[[4.6,[-35.5,-35.5],[35.5,35.5]],[4.6,[35.5,-35.5],[-35.5,35.5]],[4.4,[0,-11],[0,-18]],[4.4,[11,0],[18.6,0]],[4.4,[0,11],[0,20.4]],[4.4,[-11,0],[-20,0]],
  [3.2,[-35.5,-35.5],[35.5,-35.5]],[3.2,[35.5,-35.5],[35.5,35.5]],[3.2,[35.5,35.5],[-35.5,35.5]],[3.2,[-35.5,35.5],[-35.5,-35.5]],
  [3.4,[-8.2,-26],[-26,-26]],[3.4,[8.2,-26],[26,-26]],[3.4,[26,-7],[26,-26]],[3.4,[26,7],[26,26]],[3.4,[8.4,26],[26,26]],[3.4,[-8.4,26],[-26,26]],[3.4,[-26,-7.4],[-26,-26]],[3.4,[-26,7.4],[-26,26]]];
/* each cannon has two bullseyes and swings from one to the other every eight seconds */
const FR_MARKS=[[6.6,-16.2],[16.2,6.6],[-6.6,16.2],[-16.2,-6.6]],FR_GUNS=[[-31.4,-13.4,0,2],[13.4,-31.4,1,3],[31.4,13.4,2,0],[-13.4,31.4,3,1]];
/* the strength testers: where the tower stands; the plate is in front of it */
const FR_BELLS=[[-19.4,8.6],[20.2,-9.6]],FR_RING=8.5;
/* evening grass, roads of cream and rose diamonds, a big sun of coloured wedges round the carousel */
const FR_LAND=`
  float mk=smoothstep(.40,.52,mq.r+(n2-.5)*.14);
  c*=mix(.94,1.04,step(.5,fract((p.x-p.y)*.09)));{vec2 g=p*2.1,i=floor(g),o=vec2(lh(i),lh(i+5.))*.6+.2,q=fract(g)-o;float s=step(.62,lh(i+9.));c*=1.-.16*s*smoothstep(.10,.05,abs(q.x)+max(0.,abs(q.y)-.12)*2.);
    vec2 w=p*.55,k=floor(w);float fl=step(.80,lh(k+2.)),d=length(fract(w)-vec2(lh(k),lh(k+8.))*.6-.2);c=mix(c,mix(vec3(1.,.86,.55),vec3(1.,.66,.74),step(.5,lh(k+4.))),fl*smoothstep(.10,.07,d));}
  vec2 d=vec2(p.x+p.y,p.x-p.y)*.5,f=fract(d/1.5),id=floor(d/1.5);float ch=mod(id.x+id.y,2.),j=min(min(f.x,1.-f.x),min(f.y,1.-f.y));
  vec3 st=mix(vec3(.98,.84,.74),vec3(.90,.66,.66),ch);st*=.95+.09*lh(id);st=mix(st*.80,st,smoothstep(.01,.035,j));
  float r=length(p),a=atan(p.y,p.x);if(r<12.6){float w=fract(a/6.28318*16.+.5),k=mod(floor(a/6.28318*16.+.5),2.);vec3 q=mix(vec3(.99,.88,.72),vec3(.36,.66,.70),k);q=mix(q*.8,q,smoothstep(.0,.04,min(w,1.-w)*r*.16));
    q=mix(q,vec3(.96,.72,.36),smoothstep(.10,.0,abs(r-11.4)-.16));q=mix(q,vec3(.86,.42,.46),smoothstep(.08,.0,abs(r-10.7)-.3));st=mix(st,q,smoothstep(11.75,11.6,r));}
  c=mix(c,st,mk);c*=1.-.20*smoothstep(.26,.42,mq.r)*(1.-mk);`;

function frBuild(){
  Object.assign(FR,{horses:[],cars:[],guns:[],marks:[],puppets:[],bells:[]});
  brWorld({id:'fair',seed:707,rooms:FR_ROOMS,bush:FR_BUSH,paths:FR_PATHS,plaza:[[0,0,11.6]],land:FR_LAND,soil:[0x86cf9e,0x62b592,0xa6dc9e],hill:[0x7398a8,0x7cc09a,0x6c93ac],shelf:3,ink:0x3f3350,lamp:[1,.74,.42],lampK:.75,pic:'rgba(244,206,186,.75)',
    leaf:[['#6fcf8c','#55bb86','#98dc8c'],'#216058'],pine:[[0x4f8f8c,0x274f66],[0x5a7fa0,0x33466e]],clear:(x,z)=>{const d=Math.max(-x,-z);return d>47.5&&d<72},
    draw:(c,a,s)=>{c.fillStyle='#ffd36a';for(const[x,z]of FR_GUNS){c.beginPath();c.arc(a(x),a(z),1.5*s,0,7);c.fill()}c.strokeStyle='#ff7a86';c.lineWidth=.8*s;for(const[x,z]of FR_MARKS){c.beginPath();c.arc(a(x),a(z),1.5*s,0,7);c.stroke()}c.fillStyle='#b48cff';for(const[x,z]of FR_BELLS){c.beginPath();c.arc(a(x+1.1),a(z+1.1),1.6*s,0,7);c.fill()}},
    mats:{red:['#e8606a','#94283f'],redD:['#c84656','#701f35'],cream:['#fff1da','#cfae98'],creamD:['#f0d9bd','#b48e80'],teal:['#5cc8c0','#23717f'],tealD:['#3fa5a6','#1b5a6a'],violet:['#a98ae0','#583c94'],violetD:['#8566c2','#432c78'],gold:['#ffd66f','#c4822a'],lit:['#ffcf70','#e8942e'],bulb:['#fff0b0','#ffc45a'],slab:['#f0a45e','#a85a38'],mouth:['#2f2140','#170f24'],arrow:['#ffe9a8','#e0b050'],dark:['#5b4a6c','#2a2038'],
      stone:['#cbb8c6','#7d6884'],trim:['#f2dcc4','#b3907f'],rock:['#8f86a6','#4a4266'],wood:['#a8745c','#5c3844'],woodL:['#d6a47c','#8a5a4c'],pink:['#ffa8c0','#c25c86'],pinkL:['#ffcbd8','#df8aa6'],mint:['#b4ecd2','#5fae9c'],blue:['#6f9fe8','#34508f'],leaf:['#6fb389','#2f665c'],plank:['#e6bd95','#a0705c'],plankD:['#d3a37d','#8b5d4f'],steel:['#aeb8d2','#5d6688']},
    build:frThings,live:frLive})}

function frThings(T){
  const{PI,D,RM,at,add,B,C,K,O,I,ring,wall,seg,loose,roof,shell,way,drum,far,lampAt,post,sign}=T,R=R_BY;
  const wedge=(r0,r1,h,n,i,over=1)=>{const g=new THREE.CylinderGeometry(r1,r0,h,1,1,true,i*2*PI/n,2*PI/n*over);return g},star=(x,y,z,s,m='gold')=>{for(let i=0;i<5;i++)at(x,y,z,0,0,i*PI*.4,()=>add(m,K(.24*s,.8*s,4),0,.42*s,0,0,PI/4,0,[1,1,.5]));add(m,C(.32*s,.32*s,.2*s,5),x,y,z,PI/2,0,0,1,false)};
  const bulbs=(n,f)=>{for(let i=0;i<n;i++){const[x,y,z]=f(i/(n-1),i);add('bulb',O(.17),x,y,z,0,0,0,1,false)}};
  const lolly=(x,z,s,m)=>{add('cream',C(.13*s,.11*s,2.6*s,6),x,1.3*s,z);add(m,C(.95*s,.95*s,.34*s,14),x,3.2*s,z,PI/2,0,0);add('cream',C(.62*s,.62*s,.4*s,12),x,3.2*s,z,PI/2,0,0,1,false);add(m,C(.34*s,.34*s,.46*s,10),x,3.2*s,z,PI/2,0,0,1,false)};
  const crate=(x,z,s,a,m='woodL')=>{add(m,B(s,s,s),x,s/2,z,0,a);for(const y of[.12,.88])add('dark',B(s+.06,.1,s+.06),x,s*y,z,0,a,0,1,false);wall(x,z,s+.1,s+.1)};

  /* ---- the middle: the carousel. The whole floor turns ---- */
  {const r=RM.carousel;add('gold',C(7.55,7.45,.12,40),0,.04,0,0,0,0,1,false);
    FR.floor=loose(()=>{for(let i=0;i<20;i++){const s=new THREE.CylinderGeometry(7.15,7.15,.12,2,1,false,i*PI/10,PI/10);add(i%2?'plank':'creamD',s,0,.07,0,0,0,0,1,false)}add('red',C(3.05,3.05,.05,24),0,.135,0,0,0,0,1,false);add('cream',C(2.6,2.6,.05,24),0,.15,0,0,0,0,1,false);for(let i=0;i<10;i++){const a=(i+.5)*PI/5;add('gold',C(.24,.24,.05,6),Math.cos(a)*6.6,.15,Math.sin(a)*6.6,0,0,0,1,false)}});
    add('red',C(1.5,1.35,.6,12),0,.3,0);for(let i=0;i<8;i++)add(i%2?'teal':'cream',wedge(1.2,1.2,1.5,8,i),0,1.3,0,0,0,0,1,false);add('gold',C(1.34,1.34,.2,12),0,2.1,0);wall(0,0,2.6,2.6,{round:1.42});
    for(let i=0;i<6;i++){const m=['cream','teal','pink','cream','violet','red'][i],h=loose(()=>{add(m,B(.72,.78,1.55),0,1.25,0);add(m,B(.5,1.05,.55),0,1.85,.78,-.35);add(m,B(.44,.46,.85),0,2.28,1.1,.3);add('gold',B(.16,1,.5),0,2.02,.52,-.35);add('gold',K(.2,.8,5),0,2.75,.86,-.2);add('red',B(.8,.2,.7),0,1.7,-.05,0,0,0,1,false);add('gold',B(.86,.1,.8),0,1.62,-.05,0,0,0,1,false);for(const x of[-.24,.24])for(const z of[-.55,.55])add(m,C(.1,.13,.75,5),x,.62,z*1.05,z>0?-.5:.5);add('gold',K(.2,.8,5),0,1.35,-1,-2.2);add('gold',C(.07,.07,2.6,6),0,1.55,.08)});
      FR.horses.push({m:h,a:i*PI/3,w:wall(0,0,1.2,1.2,{dyn:true,round:.72})})}
    roof(r,()=>{for(let i=0;i<16;i++){const m=['cream','red'][i%2];add(m,wedge(7.9,1,2.7,16,i),0,5.35,0,0,0,0,1,false);add(['gold','teal'][i%2],wedge(7.95,7.95,.62,16,i),0,3.75,0,0,0,0,1,false);const a=(i+.5)*PI/8;add(['gold','teal'][i%2],K(.78,.7,4),Math.sin(a)*7.85,3.2,Math.cos(a)*7.85,PI,a+PI/4,0,[1,1,.35],false)}
      ring('gold',7.92,.12,0,4.08,0,PI/2,0,0,40);add('gold',C(1.15,1.15,.5,10),0,6.85,0);add('teal',new THREE.SphereGeometry(1,10,6),0,7.5,0);star(0,9,0,1.05);for(let i=0;i<8;i++){const a=i*PI/4+.39;add('gold',C(.11,.11,3.4,6),Math.cos(a)*7.3,2.1,Math.sin(a)*7.3)}});
    lampAt(0,0,[1,.78,.5],9,.65)}

  /* ---- north: the big top ---- */
  {const r=RM.bigtop;at(r.x,0,r.z,0,0,0,()=>{add('creamD',C(r.hw,r.hw,.05,32),0,.035,0,0,0,0,1,false);add('plankD',C(4.3,4.3,.05,28),0,.06,0,0,0,0,1,false);add('plank',C(3.9,3.9,.05,28),0,.075,0,0,0,0,1,false);for(let i=0;i<5;i++)at(0,.1,0,0,i*PI*.4,0,()=>add('gold',K(.7,2.2,4),0,0,1.1,PI/2,0,0,[1,1,.03],false));
    ring('red',4.2,.2,0,.16,0,PI/2,0,0,30);
    drum(r,[0,90,180],32,(front,i,w)=>{const m=i%2?'red':'cream';add(m,B(w,.8,.7),0,.4,0);const up=()=>{add(m,B(w,1.5,.7),0,1.55,0);add('gold',B(w,.16,.78),0,.86,0,0,0,0,1,false)};front?roof(r,up):up()},w=>{for(const q of[-1,1]){add('red',B(1.2,2.9,.35),q*(w/2+.05),1.45,.55,0,q*.3,0);add('gold',C(.2,.16,3.4,6),q*(w/2+.6),1.7,.7)}add('red',B(w+1.9,.85,.5),0,3.2,.6);add('gold',B(w+2,.16,.6),0,2.78,.62,0,0,0,1,false);bulbs(6,k=>[(k-.5)*(w+1.4),3.2,.92]);star(0,4.1,.6,.85)});
    /* benches, a hoop, a ball, a stand */
    for(const a of[215,325]){const x=Math.cos(a*D)*5.7,z=Math.sin(a*D)*5.7;at(x,0,z,0,PI/2-a*D,0,()=>{add('teal',B(3,.55,.9),0,.28,.45);add('tealD',B(3,1.05,.8),0,.52,-.3)});wall(r.x+x,r.z+z,1.8,1.8,{round:.9})}
    add('blue',C(1,.75,.75,8),-3.1,.38,2.6);add('gold',C(.8,.8,.12,8),-3.1,.8,2.6,0,0,0,1,false);wall(r.x-3.1,r.z+2.6,1.7,1.7,{round:.95});add('pink',I(.75,1),3.3,.75,2.5);add('cream',C(.77,.77,.2,12),3.3,.75,2.5,.4,0,.3,1,false);wall(r.x+3.3,r.z+2.5,1.3,1.3,{round:.75});
    roof(r,()=>{const n=16;for(let i=0;i<n;i++){const m=i%2?'red':'cream';add(m,wedge(8.5,3.1,2.9,n,i),0,3.75,0,0,0,0,1,false);add(m,wedge(3.12,.35,3.5,n,i),0,6.95,0,0,0,0,1,false);const a=(i+.5)*2*PI/n;add(i%2?'gold':'teal',K(.95,.95,4),Math.sin(a)*8.38,1.98,Math.cos(a)*8.38,PI,a+PI/4,0,[1,1,.3],false)}
      ring('gold',8.45,.13,0,2.4,0,PI/2,0,0,36);ring('gold',3.12,.12,0,5.22,0,PI/2,0,0,24);add('gold',C(.2,.12,2.4,6),0,9.7,0);add('teal',B(1.7,.85,.08),.9,10.4,0,0,.3,0)})});lampAt(r.x,r.z,[1,.74,.42],9,.7)}

  /* ---- east: the bumper cars ---- */
  {const r=RM.rink;at(r.x,0,r.z,0,0,0,()=>{for(let i=0;i<6;i++)for(let j=0;j<6;j++)add((i+j)%2?'steel':'violetD',B(r.hw/3-.03,.05,r.hd/3-.03),(i-2.5)*r.hw/3,.04,(j-2.5)*r.hd/3,0,0,0,1,false);add('gold',C(1.5,1.5,.05,20),0,.075,0,0,0,0,1,false);add('pinkL',C(1.2,1.2,.05,20),0,.09,0,0,0,0,1,false);
    const rail=(ax,az,bx,bz)=>{const L=Math.hypot(bx-ax,bz-az),n=Math.max(1,Math.round(L/1.25)),t=Math.atan2(az-bz,bx-ax);at((ax+bx)/2,0,(az+bz)/2,0,t,0,()=>{for(let i=0;i<n;i++)add(i%2?'cream':'red',B(L/n-.03,.62,.62),(i-(n-1)/2)*L/n,.32,0);add('gold',B(L,.12,.7),0,.68,0,0,0,0,1,false)});seg(r.x+ax,r.z+az,r.x+bx,r.z+bz,.45)};
    const w=r.hw,d=r.hd,g=1.95;for(const s of[-1,1]){rail(-w,s*d,-g,s*d);rail(g,s*d,w,s*d)}rail(-w,-d,-w,-g);rail(-w,g,-w,d);rail(w,-d,w,d)});
    for(const[x,z,a]of[[0,-r.hd,PI],[0,r.hd,0],[-r.hw,0,-PI/2]]){r.doors.push({x:r.x+x+Math.sin(a)*1.6,z:r.z+z+Math.cos(a)*1.6});sign(r.x+x,r.z+z,a,3.5,3)}
    for(const[x,z]of[[-1,-1],[1,-1],[-1,1],[1,1]]){const X=r.x+x*r.hw,Z=r.z+z*r.hd;add('violet',C(.42,.36,z<0||x<0?4.4:2.2,8),X,z<0||x<0?2.2:1.1,Z);star(X,z<0||x<0?5.2:3,Z,.8);wall(X,Z,1,1,{round:.55})}
    /* the board at the back */
    at(r.x+.0,0,r.z-r.hd,0,0,0,()=>{for(const q of[-1,1]){add('violet',B(4.3,1.3,.4),q*4.55,3.3,0);add('teal',B(3.8,.9,.46),q*4.55,3.3,0,0,0,0,1,false);bulbs(6,k=>[q*4.55+(k-.5)*3.9,4.1,.1])}});
    for(const[m,x,z,a]of[['red',-3.6,-3,.8],['teal',3.7,-2.7,2.6],['pink',3.4,3.3,4],['blue',-3.8,3.1,5.4]]){const g=loose(()=>{add('dark',C(1.12,1.12,.34,14),0,.3,0,0,0,0,[.92,1,1.12]);add(m,C(.98,.82,.62,12),0,.66,0,0,0,0,[.92,1,1.12]);add(m,I(.62,1),0,.86,.62,0,0,0,[1,.6,.9]);add('cream',B(.24,.1,1.3),0,1.06,.45,0,0,0,1,false);add('dark',C(.52,.5,.2,10),0,1,-.32,0,0,0,1,false);add('cream',B(.9,.75,.2),0,1.2,-.82,-.2);add('gold',O(.2),-.42,.76,1.02,0,0,0,1,false);add('gold',O(.2),.42,.76,1.02,0,0,0,1,false);add('gold',C(.05,.05,1.9,5),0,2,-.9);add('gold',O(.16),0,3,-.9,0,0,0,1,false)});FR.cars.push({m:g,hx:r.x+x,hz:r.z+z,ha:a,x:r.x+x,z:r.z+z,a,ry:a,w:wall(r.x+x,r.z+z,1.6,1.6,{dyn:true,round:.95})})}
    lampAt(r.x,r.z,[.8,.8,1],8.5,.5)}

  /* ---- south: the puppet theatre ---- */
  {const r=RM.theatre;at(r.x,0,r.z,0,0,0,()=>{for(let i=0;i<8;i++)add(i%2?'plank':'plankD',B(1.88,.05,r.hd*2),(i-3.5)*1.9,.035,0,0,0,0,1,false);add('red',B(2.4,.05,6.2),0,.07,-1.8,0,0,0,1,false);add('gold',B(2,.05,6),0,.08,-1.8,0,0,0,1,false);add('red',B(1.7,.05,6),0,.09,-1.8,0,0,0,1,false);
    const panel=(L,y,h,o)=>{const n=Math.max(1,Math.round(L/1.2));for(let i=0;i<n;i++)add((i+o)%2?'violet':'violetD',B(L/n-.03,h,.8),(i-(n-1)/2)*L/n,y,0)};
    shell(r,1,{n:[[0,3.6]],e:[[-1,3.4]],w:[[0,3.4]]},'gold',(L,front)=>{panel(L,.4,.8,0);const up=()=>{panel(L,1.55,1.5,1);add('gold',B(L,.18,.9),0,.86,0,0,0,0,1,false);add('gold',B(L,.2,.92),0,2.35,0,0,0,0,1,false)};front?roof(r,up):up()},
      way(w=>{for(const q of[-1,1]){add('gold',C(.3,.24,3.1,8),q*(w/2+.25),1.55,.55);add('red',B(.75,2.7,.2),q*(w/2-.2),1.4,.5,0,0,q*-.08)}add('red',B(w+1.3,.7,.7),0,3.2,.5);bulbs(5,k=>[(k-.5)*(w+.6),3.2,.92]);add('gold',B(w+1.5,.16,.8),0,2.85,.52,0,0,0,1,false)},false),()=>{});
    add('woodL',B(14,.55,1.9),0,.28,3.2);add('red',B(14.1,.3,1.95),0,.18,3.2,0,0,0,1,false);for(let i=0;i<11;i++)add('bulb',C(.17,.2,.24,8),(i-5)*1.2,.66,2.36,0,0,0,1,false);wall(r.x,r.z+3.2,14.2,1.9);
    for(const x of[-3.9,3.9]){for(let i=0;i<2;i++)add(i?'tealD':'teal',B(2,.5,.6),x,.26,-.3+i*1);wall(r.x+x,r.z+.2,2,1.6)}
    roof(r,()=>{const W=r.hw*2+1.2,H=2.3,Dp=r.hd+.7,t=Math.atan2(H,Dp),S=Math.hypot(H,Dp),n=9;for(const q of[-1,1])for(let i=0;i<n;i++)at((i-(n-1)/2)*W/n,2.6+H/2,q*Dp/2,q*t,0,0,()=>add(i%2?'cream':'violet',B(W/n+.01,.26,S),0,0,0,0,0,0,1,i===0||i===n-1));add('gold',C(.24,.24,W+.2,8),0,5,0,0,0,PI/2);
      /* the stage front, painted on the side you see */
      at(0,0,r.hd+.62,0,0,0,()=>{add('violetD',B(8.6,4.6,.35),0,2.4,0);add('mouth',B(6.6,2.7,.1),0,1.7,.2,0,0,0,1,false);for(const q of[-1,1])for(let i=0;i<3;i++)add(i%2?'redD':'red',B(.72,2.8-i*.35,.24),q*(3.2-i*.62),1.75+i*.18,.3,0,0,q*-.05*i);for(let i=0;i<7;i++)add(i%2?'redD':'red',C(.52,.52,.2,10),(i-3)*.98,3.1,.3,PI/2,0,0,1,false);add('gold',B(8.9,.3,.5),0,4.75,0);star(0,5.9,0,1.25);star(-3.4,5.3,0,.6);star(3.4,5.3,0,.6);bulbs(12,k=>[(k-.5)*8,4.25,.24]);star(0,1.6,.3,.9)})})});
    for(const[x,m,c]of[[-2.4,'teal','gold'],[0,'red','cream'],[2.4,'pink','violet']]){const g=loose(()=>{add('creamD',I(.42,1),0,1.5,0);add(c,K(.4,.8,7),0,2.1,0);add(m,C(.55,.28,.85,8),0,.82,0);add('gold',O(.12),0,1.02,.42,0,0,0,1,false);for(const q of[-1,1]){add(m,C(.1,.1,.75,5),q*.52,1.1,0,0,0,q*1);add('creamD',O(.15),q*.86,1.32,0);add('dark',C(.11,.13,.55,5),q*.18,.22,0);add('trim',B(.025,2.4,.025),q*.86,2.55,0,0,0,0,1,false)}add('trim',B(.025,1.6,.025),0,3,0,0,0,0,1,false);add('wood',B(2,.12,.14),0,3.75,0);add('wood',B(.14,.12,1),0,3.75,0)});g.position.set(r.x+x,.56,r.z+3.2);FR.puppets.push(g)}
    lampAt(r.x,r.z+1,[1,.62,.6],8.5,.65)}

  /* ---- west: the candy shop, a cake you can walk into ---- */
  {const r=RM.candy;at(r.x,0,r.z,0,0,0,()=>{for(let i=0;i<5;i++)for(let j=0;j<6;j++)add((i+j)%2?'pinkL':'cream',B(r.hw*.4-.02,.05,r.hd/3-.02),(i-2)*r.hw*.4,.035,(j-2.5)*r.hd/3,0,0,0,1,false);
    const waf=(L,y,h)=>{const n=Math.max(1,Math.round(L/1.1));for(let i=0;i<n;i++)add((i+(y>1?1:0))%2?'plank':'plankD',B(L/n-.03,h,.9),(i-(n-1)/2)*L/n,y,0)};
    shell(r,1,{e:[[0,3.6]],n:[[0,3.5]],s:[[0,3.5]]},'gold',(L,front)=>{waf(L,.4,.8);const up=()=>{waf(L,1.45,1.25);add('cream',B(L,.2,.98),0,.86,0,0,0,0,1,false)};front?roof(r,up):up()},
      way(w=>{for(const q of[-1,1])for(let i=0;i<6;i++)add(i%2?'cream':'red',C(.28,.28,.52,9),q*(w/2+.15),.26+i*.52,.55,0,0,0,1,i%2===0);for(let i=0;i<7;i++){const a=(i+.5)/7*PI;add(i%2?'cream':'red',B(.52,(w+.3)*.24,.52),Math.cos(a)*(w/2+.15),3.05+Math.sin(a)*.95,.55,0,0,a,1,i%2===0)}},false),()=>{});
    /* a counter of jars, a gumball machine, sweets */
    add('woodL',B(1.3,.95,4.2),-3.2,.48,-1.4);add('pink',B(1.5,.16,4.4),-3.2,1.02,-1.4);wall(r.x-3.2,r.z-1.4,1.5,4.4);['red','mint','violet','gold'].forEach((m,i)=>{add(m,C(.34,.34,.55,9),-3.2,1.4,-3+i*1.05);add('cream',C(.38,.38,.12,9),-3.2,1.74,-3+i*1.05,0,0,0,1,false)});
    add('red',C(.6,.75,.9,10),2.9,.45,2.9);add('mint',I(.85,1),2.9,1.6,2.9);for(let i=0;i<9;i++)add(['gold','red','violet'][i%3],O(.2),2.9+Math.cos(i*2.4)*.72,1.55+(i%4)*.16-.2,2.9+Math.sin(i*2.4)*.72,0,0,0,1,false);add('red',C(.35,.45,.28,9),2.9,2.42,2.9);wall(r.x+2.9,r.z+2.9,1.5,1.5,{round:.82});
    roof(r,()=>{const W=r.hw*2+1.4,L=r.hd*2+1.4;add('cream',B(W-.3,.5,L-.3),0,2.4,0);add('pink',B(W,.85,L),0,3,0);for(let i=0;i<9;i++)for(const s of[1])add('pink',C(.62,.62,.5,9),(i-4)*W/9,2.62,s*L/2-.12,PI/2,0,0,[1,1,1.25+.5*(i%3)]);for(let i=0;i<10;i++)add('pink',C(.64,.64,.5,9),W/2-.12,2.62,(i-4.5)*L/10,0,0,PI/2,[1.25+.5*((i*2)%3),1,1]);
      add('plank',B(W*.72,1.3,L*.72),0,4,0);add('pinkL',B(W*.78,.7,L*.78),0,4.75,0);for(let i=0;i<6;i++)add('pinkL',C(.55,.55,.4,9),(i-2.5)*W*.78/6,4.4,L*.39-.08,PI/2,0,0,[1,1,1.2+.5*(i%2)]);for(let i=0;i<7;i++)add('pinkL',C(.55,.55,.4,9),W*.39-.08,4.4,(i-3)*L*.78/7,0,0,PI/2,[1.2+.5*(i%2),1,1]);
      add('cream',C(2.3,1.9,.8,12),0,5.45,0);add('cream',C(1.6,1.1,.7,12),0,6.1,0);add('red',I(1,1),0,7.1,0);add('leaf',C(.06,.08,1,5),.2,8.2,0,0,0,-.3);const spr=['teal','gold','violet','red','mint'];for(let i=0;i<22;i++){const x=Math.sin(i*5.1)*W*.44,z=Math.cos(i*3.7)*L*.44,up=Math.abs(x)<W*.37&&Math.abs(z)<L*.37;add(spr[i%5],B(.16,.12,.55),x,up?5.14:3.46,z,0,i,0,1,false)}
      for(const[x,z]of[[W*.3,L*.3],[-W*.3,L*.3],[W*.3,-L*.3],[-W*.3,-L*.3]]){add('cream',C(.5,.2,.7,8),x,5.4,z);add('red',O(.28),x,5.95,z)}})});
    lolly(r.x+r.hw+1.1,r.z-4.4,1,'violet');lolly(r.x+r.hw+1.1,r.z+4.6,1.05,'teal');wall(r.x+r.hw+1.1,r.z-4.4,.6,.6,{round:.35});wall(r.x+r.hw+1.1,r.z+4.6,.6,.6,{round:.35});lampAt(r.x,r.z,[1,.72,.7],8.5,.62)}

  /* ---- the cannons and their bullseyes ---- */
  for(const[x,z]of FR_MARKS){for(const[r,m,y]of[[2.3,'red',.05],[1.75,'cream',.065],[1.2,'red',.08],[.6,'gold',.095]])add(m,C(r,r,.05,26),x,y,z,0,0,0,1,false)}
  for(const[i,[x,z]]of FR_GUNS.entries()){const o=Math.hypot(x,z),bx=x+x/o*1.9,bz=z+z/o*1.9;add('gold',C(1.35,1.35,.1,20),x,.05,z,0,0,0,1,false);add('red',C(1.1,1.1,.1,20),x,.08,z,0,0,0,1,false);add('cream',C(.55,.55,.1,20),x,.11,z,0,0,0,1,false);BR_LAMPS.push({x,z,c:[1,.72,.4],r:3.4,k:.55});
    const c=loose(()=>{for(const q of[-1,1]){add('red',C(.85,.85,.24,14),q*.95,.8,0,0,0,PI/2);add('gold',C(.3,.3,.32,10),q*.95,.8,0,0,0,PI/2,1,false)}add('violet',B(1.5,.7,1.7),0,.65,-.1)}),b=loose(()=>{add('violet',new THREE.SphereGeometry(.92,10,7),0,-.1,0);add('violet',C(.88,.72,2.3,12),0,1.05,0);add('gold',C(.92,.92,.24,12),0,.45,0);ring('gold',.8,.17,0,2.26,0,PI/2,0,0,14);add('mouth',C(.7,.7,.1,12),0,2.16,0,0,0,0,1,false);add('wood',C(.05,.05,.5,5),0,-.75,-.75,-.9);star(0,1.3,.8,.55)});c.position.set(bx,0,bz);b.position.set(bx,1.35,bz);wall(bx,bz,2.1,2.1,{round:1.1});FR.guns.push({c,b,x:bx,z:bz,a:0,k:0})}

  /* ---- the strength testers: a painted tower with a bell on top, a plate, a mallet ---- */
  for(const[x,z]of FR_BELLS)at(x,0,z,0,PI/4,0,()=>{add('dark',B(2.1,.3,1.5),0,.15,0);add('violet',B(1.7,.5,1.1),0,.5,0);add('cream',B(1.15,4.2,.34),0,2.75,0);for(const q of[-1,1])add('violetD',B(.2,4.4,.46),q*.62,2.8,0);
    for(let i=0;i<7;i++)add(['teal','teal','gold','gold','pink','red','red'][i],B(.74,.42,.08),0,1.1+i*.52,.2,0,0,0,1,false);add('dark',B(.12,3.9,.1),0,2.75,.26,0,0,0,1,false);
    add('red',B(1.9,.3,.6),0,4.95,0);for(const q of[-1,1])add('red',B(.24,1.3,.24),q*.8,5.6,0);add('red',B(1.9,.24,.3),0,6.25,0);star(0,6.75,.05,.6);
    add('gold',C(1.15,1.15,.12,18),0,.06,2,0,0,0,1,false);add('red',C(.92,.92,.12,18),0,.09,2,0,0,0,1,false);add('cream',C(.6,.6,.12,18),0,.12,2,0,0,0,1,false)});
  for(const[x,z]of FR_BELLS){wall(x,z,1.9,1.9,{round:1.02});const s=Math.SQRT1_2,b={x,z,px:x+2*s,pz:z+2*s,t:-1,cd:0,k:0};
    b.puck=loose(()=>{add('gold',B(.62,.24,.3),0,0,0);add('red',B(.2,.3,.34),0,0,0,0,0,0,1,false)});b.bell=loose(()=>{add('gold',new THREE.SphereGeometry(.52,10,6,0,PI*2,0,PI/2),0,-.3,0,0,0,0,[1,1.25,1]);add('gold',C(.64,.64,.14,12),0,-.32,0);add('dark',O(.15),0,-.46,0,0,0,0,1,false)});
    b.ham=loose(()=>{add('wood',C(.09,.09,2.1,6),0,1.05,0);add('red',C(.42,.42,1.05,10),0,2.1,0,PI/2);for(const q of[-1,1])add('gold',C(.46,.46,.16,10),0,2.1,q*.46,PI/2,0,0,1,false)});BR_LAMPS.push({x:b.px,z:b.pz,c:[1,.72,.4],r:3.4,k:.5});FR.bells.push(b)}

  /* ---- between the places: a few small things, and strings of light round the carousel ---- */
  {const P0=[];for(let i=0;i<8;i++){const a=(i+.5)*PI/4,x=Math.cos(a)*12.9,z=Math.sin(a)*12.9;P0.push([x,z]);add('dark',C(.24,.24,.4,7),x,.2,z);for(let k=0;k<5;k++)add(k%2?'cream':'red',C(.15,.15,.95,7),x,.65+k*.95,z,0,0,0,1,false);add('gold',O(.38),x,5.35,z,0,0,0,[1,1.3,1]);wall(x,z,.6,.6,{round:.34})}
    P0.forEach(([x,z],i)=>{const[u,v]=P0[(i+1)%8];bulbs(8,k=>[x+(u-x)*k,5-1.15*4*k*(1-k)*.8,z+(v-z)*k])})}
  for(const[x,z,a,m,k]of[[-19.6,-30.8,.2,'teal','cream'],[19.6,30.8,.1,'violet','cream']]){at(x,0,z,0,a,0,()=>{add('woodL',B(2.6,1,1.4),0,.5,0);add('gold',B(2.7,.14,1.5),0,1.05,0,0,0,0,1,false);for(const q of[-1,1])add('wood',C(.09,.09,2.6,5),q*1.2,1.4,-.55);for(let i=0;i<6;i++)add(i%2?k:m,B(.5,.12,1.9),(i-2.5)*.5,2.75,.05,.24)});wall(x,z,Math.abs(Math.sin(a))>.7?1.5:2.7,Math.abs(Math.sin(a))>.7?2.7:1.5)}
  crate(-9.6,-20.6,1.3,.2,'teal');crate(9.8,20.4,1.3,-.2,'violet');
  for(const[x,z,m]of[[17.4,-29.6,'pink'],[-29.6,-17,'mint'],[29.8,17.8,'red']]){add('rock',C(.5,.4,.4,8),x,.2,z);for(let i=0;i<5;i++){const b=i*1.256;add('trim',B(.03,1.9,.03),x+Math.cos(b)*.3,1.3,z+Math.sin(b)*.3,Math.sin(b)*.25,0,-Math.cos(b)*.25,1,false);add([m,'gold','teal'][i%3],I(.46,1),x+Math.cos(b)*.62,2.55+.3*(i%2),z+Math.sin(b)*.62,0,0,0,[1,1.2,1])}wall(x,z,.9,.9,{round:.5})}

  /* ---- the edge: striped boards and a gate behind, a low fence in front, the big rides far away ---- */
  far(()=>{add('leaf',B(90,2.4,3.6),0,1.6,-R-2.3,0,0,0,1,false);add('leaf',B(3.6,2.4,90),-R-2.3,1.6,0,0,0,0,1,false);for(const ax of[true,false]){let i=0;for(let t=-R;t<R;t+=2.05,i++){const x=ax?t+1:-R,z=ax?-R:t+1;add(i%2?'red':'cream',B(ax?2.02:.6,2.5,ax?.6:2.02),x,1.25,z);add('gold',B(ax?2.05:.7,.2,ax?.7:2.05),x,2.6,z,0,0,0,1,false);if(i%2)add('bulb',O(.24),x,2.95,z,0,0,0,1,false)}
      for(const t of[-36,-18,0,18,36])add('violet',C(.5,.42,4.2,8),ax?t:-R,2.1,ax?-R:t),add('gold',O(.6),ax?t:-R,4.8,ax?-R:t,0,0,0,[1,1.3,1])}
    for(const[x,z,s,a,b]of[[-31,-53,1.1,'teal','cream'],[-13,-50,.9,'violet','cream'],[34,-52,1.15,'red','cream'],[-52,-33,1.2,'red','cream'],[-51,31,1.05,'teal','cream'],[-50,-11,.85,'pink','cream']])at(x,0,z,0,0,0,()=>{for(let i=0;i<12;i++){const m=i%2?a:b;add(m,wedge(6*s,6*s,3.4*s,12,i),0,1.7*s,0,0,0,0,1,false);add(m,wedge(7*s,.3,5*s,12,i),0,5.8*s,0,0,0,0,1,false)}add('gold',C(.12,.12,2.4,5),0,9*s,0);add(a,B(1.5,.75,.08),.8,9.6*s,0)});
    /* a coaster that goes round and round */
    {let q=null;for(let i=0;i<=46;i++){const t=i/46,p=[-60+9*Math.sin(t*6.28*1.0),8+5*Math.sin(t*14)+2*Math.cos(t*5),44-94*t];if(q){const L=Math.hypot(p[0]-q[0],p[1]-q[1],p[2]-q[2]),h=Math.hypot(p[0]-q[0],p[2]-q[2]);at((p[0]+q[0])/2,(p[1]+q[1])/2,(p[2]+q[2])/2,-Math.atan2(p[1]-q[1],h),Math.atan2(p[0]-q[0],p[2]-q[2]),0,()=>{add(i%2?'teal':'tealD',B(1.7,.35,L+.1),0,0,0)})}if(i%3===0)add('cream',C(.24,.24,p[1]+4,5),p[0],p[1]/2-2,p[2],0,0,0,1,false);q=p}}
    for(const q of[-1,1])add('violet',B(.9,17,.9),14+q*3.4,7.6,-55.4,0,0,q*.38),add('violet',B(.9,17,.9),14+q*3.4,7.6,-59.6,0,0,q*.38)});
  FR.wheel=loose(()=>{for(const z of[-1.4,1.4]){ring('cream',11.4,.3,0,0,z,0,0,0,36);ring('teal',8,.2,0,0,z,0,0,0,30);for(let i=0;i<12;i++)add(i%2?'cream':'gold',B(.24,11.4,.24),Math.sin(i*PI/6)*5.7,Math.cos(i*PI/6)*5.7,z,0,0,-i*PI/6,1,false)}add('gold',C(1.5,1.5,3.8,12),0,0,0,PI/2);for(let i=0;i<12;i++){const a=i*PI/6;add(['red','gold','teal','pink'][i%4],I(1.35,1),Math.sin(a)*11.5,Math.cos(a)*11.5,0);add('bulb',O(.4),Math.sin(a+.26)*11.5,Math.cos(a+.26)*11.5,1.5,0,0,0,1,false)}});FR.wheel.position.set(14,15.4,-57.5);
  for(let t=-R,i=0;t<=R+.1;t+=1.36,i++)for(const[x,z,a]of[[t,R,0],[R,t,PI/2]]){add(i%2?'cream':'red',B(1.02,.78,.24),x,.4,z,0,a,0);if(i%6===0){add('violet',C(.24,.24,1.2,7),x,.6,z);add('gold',O(.3),x,1.42,z,0,0,0,1,false)}}}

function frLive({g,rr}){const N=44,p=new Float32Array(N*3),c=new Float32Array(N*3),l=[],C=[[1,.75,.4],[.5,.9,.9],[1,.55,.65],[.75,.6,1]];for(let i=0;i<N;i++){l.push([rr(-20,20),rr(0,7),rr(-20,20),rr(0,6)]);c.set(C[i%4],i*3)}const fg=new THREE.BufferGeometry();fg.setAttribute('position',new THREE.BufferAttribute(p,3));fg.setAttribute('color',new THREE.BufferAttribute(c,3));
  const s=new THREE.Points(fg,new THREE.PointsMaterial({size:.17,vertexColors:true,transparent:true,opacity:.9,depthWrite:false,toneMapped:false}));s.frustumCulled=false;g.add(s);FR.gems=[fg,l]}

/* ---- the floor that turns: everything standing on it goes along ---- */
const FR_W=.36,FR_IN=1.6,FR_OUT=7.1;
function frTurn(dt){
  const s=Math.sin(FR_W*dt),c=Math.cos(FR_W*dt),go=o=>{const r=Math.hypot(o.x,o.z);if(r<FR_IN||r>FR_OUT)return false;const x=o.x*c+o.z*s;o.z=o.z*c-o.x*s;o.x=x;return true};
  if(bwLive()){for(const u of bwAll())if(!u.net&&!u.hop)go(u);for(const o of BR.loot)if(go(o)){o.g.position.x=o.x;o.g.position.z=o.z}for(const e of enemies)if(e.isBox){const q={x:e.homeX,z:e.homeZ};if(go(q)){e.homeX=q.x;e.homeZ=q.z;e.face+=FR_W*dt;if(e.shine){e.shine.x=q.x;e.shine.z=q.z}}}else if(!MP.on||MP.host)go(e)}
  FR.floor.rotation.y=FR.spin=FR.t*FR_W;for(const[i,h]of FR.horses.entries()){const a=h.a-FR.spin,x=Math.cos(a)*4.9,z=Math.sin(a)*4.9;h.w.x=x;h.w.z=z;h.m.position.set(x,.12+.3*Math.sin(FR.t*2.1+i*2.1),z);h.m.rotation.y=-a+Math.PI}}
/* ---- the cars: the host drives, both phones see ---- */
function frCars(dt){
  const r=FR_ROOMS[2],X=r.hw-1.35,Z=r.hd-1.35;if(MP.on&&MP.host&&(FR.say-=dt)<0){FR.say=.4;bwSay('c',FR.cars.flatMap(c=>[+c.x.toFixed(1),+c.z.toFixed(1),+c.a.toFixed(2)]))}
  for(const c of FR.cars){c.cd=Math.max(0,(c.cd||0)-dt);if(bwLive()){let vx=Math.sin(c.a),vz=Math.cos(c.a);c.x+=vx*5.4*dt;c.z+=vz*5.4*dt;let hit=false;const dx=c.x-r.x,dz=c.z-r.z;if(Math.abs(dx)>X&&dx*vx>0){vx=-vx;c.x=r.x+Math.sign(dx)*X;hit=true}if(Math.abs(dz)>Z&&dz*vz>0){vz=-vz;c.z=r.z+Math.sign(dz)*Z;hit=true}if(Math.hypot(dx,dz)<1.9&&dx*vx+dz*vz<0&&bwAll().every(u=>brRoomAt(u.x,u.z)!==r)){vx=dx;vz=dz}c.a=Math.atan2(vx,vz);
      if(hit&&bwBoss()){const u=bwAll().find(u=>brRoomAt(u.x,u.z)===r&&!u.hop);if(u&&Math.random()<.55)c.a=Math.atan2(u.x-c.x,u.z-c.z);else c.a+=rnd(-.3,.3);}
      for(const u of bwAll()){if(u.net||u.hop||(u.bumpT||0)>G.time)continue;const d=Math.hypot(u.x-c.x,u.z-c.z);if(d>1.75)continue;u.bumpT=G.time+1.1;if(bwHit(u,7,c.x,c.z,15)&&brNear(c.x,c.z)){sfx('slam');ringFx(u.x,u.z,0xffe08a,.4,2,.3,.8);if(u===P)shake=Math.max(shake,.16)}c.a=Math.atan2(c.x-u.x,c.z-u.z)}}
    BR_MAP.danger[FR.cars.indexOf(c)]={x:c.x+Math.sin(c.a)*1.6,z:c.z+Math.cos(c.a)*1.6,r:1.4};c.w.x=c.x;c.w.z=c.z;const q=((c.a-c.ry+Math.PI)%6.2832+6.2832)%6.2832-Math.PI;c.ry+=q*Math.min(1,dt*9);{const p=c.m.position,k=Math.hypot(p.x-c.x,p.z-c.z)>4?1:Math.min(1,dt*16);p.set(p.x+(c.x-p.x)*k,.05,p.z+(c.z-p.z)*k)}c.m.rotation.set(0,c.ry,-.12*clamp(q,-1,1))}
  for(let i=0;i<4;i++)for(let j=i+1;j<4;j++){const a=FR.cars[i],b=FR.cars[j],dx=b.x-a.x,dz=b.z-a.z,d=Math.hypot(dx,dz);if(d<2.05&&d>.01){const k=(2.05-d)/2/d;a.x-=dx*k;a.z-=dz*k;b.x+=dx*k;b.z+=dz*k;if(Math.sin(a.a)*dx+Math.cos(a.a)*dz>0||Math.sin(b.a)*dx+Math.cos(b.a)*dz<0){a.a=Math.atan2(-dx,-dz);b.a=Math.atan2(dx,dz)}}}}
/* ---- a strength tester: the mallet comes down, the puck runs up, the bell rings, and the ground jumps under everybody but you ---- */
function frRing(i,u){const b=FR.bells[i];if(!b||b.t>=0)return;Object.assign(b,{t:0,u,cd:11,rang:false,hit:false});if(brNear(b.x,b.z)){sfx('hop');brTele(b.x,b.z,0,Math.PI*2,FR_RING,.86,0xffc04a)}}
function frBells(dt){
  for(const[i,b]of FR.bells.entries()){
    if(b.t<0){b.cd=Math.max(0,b.cd-dt);if(!(b.cd>0)&&bwLive())for(const u of bwAll()){if(u.net||u.hop||u.pose||bwBusy(u)||Math.hypot(u.x-b.px,u.z-b.pz)>1.15)continue;frRing(i,u);bwSay('g',i,bwId(u));break}}
    else{b.t+=dt;const near=brNear(b.x,b.z);if(b.t>.3&&!b.hit){b.hit=true;if(near){sfx('heavy');shake=Math.max(shake,.1);ringFx(b.px,b.pz,0xffe08a,.4,1.9,.3,.9);bwBurst(b.px,.2,b.pz,6,.3,0xf6dcc0,2.4,1,.5)}}
      if(b.t>.86&&!b.rang){b.rang=true;const u=b.u,o=u===P?BR.me:u;if(near){sfx('bell');sfx('slam');shake=Math.max(shake,.24);ringFx(b.x,b.z,0xffd36a,1,FR_RING,.42,1);ringFx(b.x,b.z,0xfff2c8,.6,FR_RING*.8,.55,.8);const cs=[0xffd66f,0x5cc8c0,0xe8606a,0xa98ae0,0xffa8c0];for(let k=0;k<20;k++){const a=k*.314;bwPuff(b.x+Math.cos(a)*.4,6,b.z+Math.sin(a)*.4,rnd(.16,.3),cs[k%5],Math.cos(a)*rnd(3,8),rnd(-3,1.5),Math.sin(a)*rnd(3,8),1.1)}}
        for(const e of bwAll()){if(e===u||e.hop||e.ride||Math.hypot(e.x-b.x,e.z-b.z)>FR_RING||u&&brMate(o,e===P?BR.me:e))continue;if(bwHit(e,18,b.x,b.z,0,o)&&(e===P?P.alive:e.state!=='dead'))bwToss(e,Math.atan2(e.x-b.x,e.z-b.z),3.4,2.6,.6)}}
      if(b.t>2.2){b.t=-1}}
    /* how it looks: the mallet swings, the puck flies up its rail and sinks back while the tester gets its breath */
    const t=b.t,s=Math.SQRT1_2,sw=t<0?0:t<.16?-.5*ease(t/.16):t<.3?-.5+2.1*Math.pow((t-.16)/.14,2):t<.9?1.6:1.6*(1-ease(clamp((t-.9)/.6))),up=t<.3?0:t<.86?1-Math.pow(1-(t-.3)/.56,2):t<1?1:1;b.k+=((t>=0?up:0)-b.k)*Math.min(1,dt*(t>=0?40:1.4));
    b.puck.position.set(b.x+.3*s,1+3.55*b.k,b.z+.3*s);b.puck.rotation.y=Math.PI/4;b.bell.position.set(b.x,6.1,b.z);b.bell.rotation.set(0,Math.PI/4,b.rang&&t>=0?.55*Math.sin((t-.86)*24)*Math.exp(-(t-.86)*2.4):0,'YXZ');
    b.ham.position.set(b.px+1.5*s,.12,b.pz-1.5*s);b.ham.rotation.set(0,Math.PI/4,.12+sw*.92,'YXZ')}}
/* ---- the cannon: you jump up, turn over, drop in feet first, sit there with your head out while the fuse burns, get pulled down, and go ---- */
const FR_TILT=.88,FR_LOAD=1.25;
function frLoad(u,q,e){
  const s=Math.sin(FR_TILT),c=Math.cos(FR_TILT),on=d=>[q.x+Math.sin(q.a)*s*d,1.35+c*d,q.z+Math.cos(q.a)*s*d],p=u.pose=u.pose||{yaw:q.a,fx:u.x,fz:u.z,fa:u.face};let d=1.86;p.arms=-.25;p.legs=0;p.yaw=q.a;p.pitch=FR_TILT;p.s=.74;
  if(e<.42){const k=e/.42,[x,y,z]=on(3.7);p.x=p.fx+(x-p.fx)*k;p.z=p.fz+(z-p.fz)*k;p.y=1.05+(y-1.05)*k+4*1.5*k*(1-k);p.pitch=FR_TILT-6.283*(1-ease(k));p.yaw=p.fa+toyTurn(p.fa,q.a)*Math.min(1,k*2);p.s=1-.26*k;p.arms=-2.6;p.legs=.7*(1-k);u.hopY=Math.max(0,p.y-1);return}
  if(e<.6){const k=(e-.42)/.18;d=3.7-1.84*k*k;p.arms=-2.6*(1-k)-.25}
  else if(e<1.08){if(!q.in){q.in=true;if(brNear(q.x,q.z)){sfx('whump');q.j=1}}d=1.86+.05*Math.sin(e*26)}
  else{const k=(e-1.08)/.17;d=1.86-.95*k*k;q.k=Math.max(q.k,.56+.4*k)}
  [p.x,p.y,p.z]=on(d);u.hopY=p.y-1;
  /* the fuse */
  if(e>.5&&brNear(q.x,q.z)&&Math.random()<.7){const b=on(-1.05-.35*(1-clamp((e-.5)/.6)));trail(b[0]+rnd(-.12,.12),b[1]+rnd(0,.25),b[2]+rnd(-.12,.12),'fire',.32,1.5);if(Math.random()<.3)bwPuff(b[0],b[1]+.2,b[2],.2,0xe9dfd2,0,1.4,0,.5)}}
function frTick(dt){
  const t=bwClock(FR,dt);frTurn(dt);frCars(dt);
  const at=Math.floor(t/8)%2;for(const[i,p]of BR_MAP.pads.entries()){p.at=at;if(p.cd>0)p.cd-=dt;const q=FR.guns[i],[x,z]=p.to[at],a=Math.atan2(x-q.x,z-q.z),d=((a-q.a+Math.PI)%6.2832+6.2832)%6.2832-Math.PI;if(!(p.cd>1.8))q.a+=d*Math.min(1,dt*3);q.k=Math.max(0,q.k-dt*2.2);q.j=Math.max(0,(q.j||0)-dt*3.4);const lit=p.cd>2.05,s=(lit?1+.018*Math.sin(t*70):1+.3*q.k)+.1*q.j*Math.sin(q.j*14);q.c.rotation.y=q.a;q.b.rotation.set(FR_TILT+(lit?0:.03*Math.sin(t*1.4+i)),q.a,0,'YXZ');q.b.scale.set(s,1-.26*q.k,s);const r=lit?0:.5*q.k;q.b.position.set(q.x-Math.sin(q.a)*r,1.35,q.z-Math.cos(q.a)*r);q.c.position.set(q.x-Math.sin(q.a)*r*.8,0,q.z-Math.cos(q.a)*r*.8)}
  frBells(dt);
  brPads();brJumps(dt);
  FR.wheel.rotation.z=t*.11;const pv=RMF('theatre')>.25;FR.puppets.forEach((g,i)=>{g.visible=pv;g.position.y=.56+.16*Math.abs(Math.sin(t*2.4+i*1.1));g.rotation.set(0,.5*Math.sin(t*1.2+i*2)+Math.PI,.12*Math.sin(t*2.4+i*1.1))});
  const[fg,l]=FR.gems,p=fg.attributes.position;for(let i=0;i<l.length;i++){const q=l[i],y=7-(t*.5+q[1])%7;p.setXYZ(i,camT.x+((q[0]+Math.sin(t*.7+q[3])-camT.x)%40+60)%40-20,y,camT.z+((q[2]+Math.cos(t*.6+q[3])-camT.z)%40+60)%40-20)}p.needsUpdate=true}
BR_MAPS.fair={id:'fair',name:'the crooked fair',at:'open late',ground:true,build:frBuild,tick:frTick,garden:{x:26,z:0},pests:['soldier','mouse','jack'],lists:null,g:null,mask:null,water:null,danger:[],
  pads:FR_GUNS.map(([x,z,a,b])=>({x,z,r:1.15,to:[FR_MARKS[a],FR_MARKS[b]],at:0,cd:0})),
  /* up the barrel, bang, and down on the bullseye: whoever stands on it gets hurt, unless it is you */
  throw(u,i,k,net){const p=BR_MAP.pads[i],[x,z]=p.to[k],q=FR.guns[i],len=Math.hypot(x-p.x,z-p.z)/26,sn=Math.sin(FR_TILT)*2.3,y0=1.35+Math.cos(FR_TILT)*2.3-1.05;p.cd=FR_LOAD+2;q.a=Math.atan2(x-q.x,z-q.z);q.in=false;if(brNear(p.x,p.z))sfx('hop');
    const mx=q.x+Math.sin(q.a)*sn,mz=q.z+Math.cos(q.a)*sn;
    brJump(u,{x,z,len,h:7.6,y0,wait:FR_LOAD,net,rest:.8,load:(u,e)=>frLoad(u,q,e),
      go(){const near=brNear(q.x,q.z);u.hop.x0=mx;u.hop.z0=mz;q.k=1;sfx(near?'boom':'roll');if(near){shake=Math.max(shake,.26);brGlow(mx,mz,0xffc46a,6,.35,1);ringFx(q.x,q.z,0xffd27a,.6,3.4,.4,.9);const sx=Math.sin(q.a)*Math.sin(FR_TILT),sz=Math.cos(q.a)*Math.sin(FR_TILT),cy=Math.cos(FR_TILT);
          for(let j=0;j<16;j++){const v=rnd(2,11);bwPuff(mx,y0+1.05,mz,rnd(.45,.95),j%4?0xf2e6da:0xffc27a,sx*v+rnd(-2,2),cy*v+rnd(-1,1.4),sz*v+rnd(-2,2),rnd(.6,1.15))}for(let j=0;j<12;j++)trail(mx+rnd(-.5,.5),y0+1+rnd(-.4,.6),mz+rnd(-.5,.5),j%2?'gold':'fire',.5,2.2)}brTele(x,z,0,Math.PI*2,2.4,len,0xffb04a)},
      /* head first, flat as an arrow, then one somersault to land on your feet */
      fly(u,k){const p=u.pose=u.pose||{};p.yaw=q.a;p.x=u.x;p.y=1.05+u.hopY;p.z=u.z;p.s=.74+.26*clamp(k*9);p.pitch=k<.52?FR_TILT+(1.72-FR_TILT)*k/.52:1.72+(6.283-1.72)*ease(clamp((k-.52)/.44));const f=k<.52?1:1-clamp((k-.52)/.2);p.arms=-2.95*f-.3;p.legs=.25*Math.sin(G.time*22)*f+.9*(k>.6&&k<.92?1:0);
        if(u===P||u.shown){if(Math.random()<.75)bwPuff(u.x-Math.sin(q.a)*.8+rnd(-.2,.2),p.y+rnd(-.2,.2),u.z-Math.cos(q.a)*.8+rnd(-.2,.2),rnd(.2,.42)*(1.2-k),0xf2e6da,0,.2,0,.7);if(Math.random()<.4)trail(u.x+rnd(-.3,.3),p.y,u.z+rnd(-.3,.3),'gold',.4,1.1)}},
      land(){const o=u===P?BR.me:u;if(brNear(x,z)){bwBurst(x,.3,z,10,.5,0xf2e6da,4,1.6,.7);ringFx(x,z,0xffb04a,.6,3.4,.45,.95);shake=Math.max(shake,.2)}for(const e of bwAll()){if(e===u||e.hop||Math.hypot(e.x-x,e.z-z)>2.5||brMate(o,e===P?BR.me:e))continue;bwHit(e,22,x,z,11,o)}}})},
  /* rivals like a cannon too: a detour is fine as long as the bang brings them nearer, and a foe by the bullseye is a reason in itself */
  toys(){return FR.signs||(FR.signs=[...BR_MAP.pads.map(p=>({x:p.x,z:p.z,y:2.5,name:'cannon',get on(){return!(p.cd>0)}})),...FR.bells.map(b=>({x:b.px,z:b.pz,y:2.3,name:'strength tester',get on(){return b.t<0&&!(b.cd>0)}}))])},
  short(u,x,z){const D=Math.hypot(x-u.x,z-u.z),f=u.foe&&u.foe.cls?u.foe:null;if(f){const b=FR.bells.find(b=>b.t<0&&!(b.cd>0)&&Math.hypot(b.px-u.x,b.pz-u.z)<6&&Math.hypot(b.x-f.x,b.z-f.z)<FR_RING-1&&brWalk(u.x,u.z,b.px,b.pz,.4));if(b)return{x:b.px,z:b.pz}}for(const p of BR_MAP.pads){if(p.cd>0)continue;const d=Math.hypot(p.x-u.x,p.z-u.z);if(d>13)continue;const t=p.to[p.at];if((!u.foe&&D>10&&Math.hypot(t[0]-x,t[1]-z)<D-3||f&&d<7&&Math.hypot(t[0]-f.x,t[1]-f.z)<4)&&brWalk(u.x,u.z,p.x,p.z,.6))return p}return null},
  reset(){bwReset();FR.t=0;FR.signs=null;for(const b of FR.bells)Object.assign(b,{t:-1,cd:0,k:0,u:null});for(const c of FR.cars)Object.assign(c,{x:c.hx,z:c.hz,a:c.ha,ry:c.ha})},
  hear(m){if(bwHear(FR,m))return;const[k,...a]=m;if(k==='g')frRing(a[0],bwGet(a[1]));if(k==='c')FR.cars.forEach((c,i)=>Object.assign(c,{x:a[0][i*3],z:a[0][i*3+1],a:a[0][i*3+2]}))}};
