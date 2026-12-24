'use strict';
/* ================= royale: the sleeping sands =================
   A desert town at noon, and something asleep under it. The shape to remember is a grid: four stone avenues from the pyramid, a straight lane to every door.
   The rule to remember: stone is safe, sand is not. A worm hears feet on open sand, comes running under it and bursts out where you were going.
   Also here: carpets that fly between the far corners, a whirlwind that walks round the pyramid and throws whoever it meets, three sinkholes that swallow
   you and spit you out of the next one, and a golden lamp: stay by it long enough to rub it and the one inside clears the ground round you and pays you. */
const SN={t:0,worm:{st:0,t:0,gap:7,x:0,z:0,a:0,u:null},body:[],head:null,mound:null,rugs:[],devil:null,dust:null,pits:[],lamp:{at:0,rub:0,who:null,wait:0,t:-1,u:null}};
const SN_ROOMS=[
  {id:'pyramid',name:'the step pyramid',x:0,z:0,hw:6.4,hd:6.4,tint:[1.2,1.04,.76],loot:[[-4.7,-4.7],[4.7,4.7],[4.7,-4.7]],guard:['colossus',0,3.6,'fire']},
  {id:'sphinx',name:'the sleeping sphinx',x:-23,z:-23,hw:7,hd:4.6,tint:[1.18,1.04,.82],loot:[[-5.6,-3.2],[5,3],[1.4,-3.3]],guard:['jackal',2,-.2,'fire']},
  {id:'dome',name:'the blue dome',x:23.5,z:-23.5,hw:6.2,hd:6.2,round:true,tint:[.9,1.04,1.16],loot:[[0,-4.4],[-3.2,3],[3.4,3]],guard:['jackal',-3,-.6,'water']},
  {id:'bazaar',name:'the bazaar',x:-23.5,z:23,hw:7.5,hd:5,tint:[1.16,1,.84],loot:[[-6,-3.4],[5.8,3.6],[-6,3.5]],guard:['jackal',-3.2,.4,'nature']},
  {id:'oasis',name:'the oasis',x:24,z:24,hw:7,hd:7,round:true,open:true,tint:[.94,1.1,.92],loot:[[-4.4,2],[4.4,-2]],guard:null}];
const SN_BUSH=[[-12.6,-15.2,4.4,3.4],[-30,-11.8,3.6,4.2],[14.4,-13.4,4.4,3.4],[30,-13,3.6,4.2],[13.8,14.8,4.2,3.4],[30.4,12.4,3.6,3.8],[-14.4,12.8,3.6,4.2],[-32.2,14.6,2.6,4],[-6,-28.8,3.4,4.2],[-5.6,28,3.4,4],[7,29.6,4,3.4],[15.4,31,4,3.2],[6.4,-15.4,3.4,3.4],[30.6,3.8,4.2,3.2],[-30.6,-4,4.2,3.2],
  [-37.7,-37.7,4,4],[37.7,-37.7,4,4],[-37.7,37.7,4,4],[37.7,37.7,4,4]];
const SN_PATHS=[[4.6,[0,-7],[0,-39]],[4.6,[0,7],[0,39]],[4.6,[-7,0],[-39,0]],[4.6,[7,0],[39,0]],[3.2,[-35,-35],[35,-35]],[3.2,[35,-35],[35,35]],[3.2,[35,35],[-35,35]],[3.2,[-35,35],[-35,-35]],
  [3.6,[-15.6,-23],[0,-23]],[3.6,[-24,-18],[-24,0]],[3.4,[-30.4,-23],[-35,-23]],[3.6,[16.8,-23.5],[0,-23.5]],[3.6,[23.5,-16.8],[23.5,0]],[3.4,[30.2,-23.5],[35,-23.5]],
  [3.6,[-15.6,23],[0,23]],[3.6,[-23.5,17.6],[-23.5,0]],[3.4,[-23.5,28.4],[-23.5,35]],[3.6,[16.4,24],[0,24]],[3.6,[24,16.4],[24,0]],[3.4,[31.4,24],[35,24]],[3.4,[24,31.4],[24,35]]];
/* carpets: from the first dock to a clear spot by the other, and back */
const SN_DOCKS=[[-31,9,0],[10,-30.6,0],[31,-9,1],[-10,30.6,1]];
/* sinkholes: in at one, out of the next, and round again */
const SN_PITS=[[-20.6,-8],[8.8,20],[15.6,-5.6]];
/* where the lamp turns up, one after the other, and how long it takes to rub */
const SN_LAMPS=[[-6,-19.4],[14.8,5.6],[-18.8,6],[-4.6,16.6]],SN_RUB=1.5,SN_BLOW=8;
/* wind ripples on the sand, big cut stones on the roads with sand blown over their edges, a ring of blue tiles round the pyramid */
const SN_LAND=`
  float w1=ln(p*.13)*5.,rp=sin((p.x*.55+p.y*.95)*2.5+w1+ln(p*.6)*1.7);c*=mix(.95,1.035,smoothstep(-.35,.75,rp));c=mix(c,c*vec3(1.06,1.0,.88),smoothstep(.45,.7,ln(p*.09+3.)));
  float mk=smoothstep(.36,.52,mq.r+(n2-.5)*.34);
  vec2 q=p/vec2(1.55,1.55);q.x+=.5*mod(floor(q.y),2.);vec2 f=fract(q),id=floor(q);float j=min(min(f.x,1.-f.x),min(f.y,1.-f.y)),h=lh(id);
  vec3 st=mix(vec3(.93,.83,.66),vec3(.99,.91,.76),h);st=mix(vec3(.73,.60,.44),st,smoothstep(.02,.055,j));st*=1.+.05*smoothstep(.16,.05,j);
  float r=length(p),bl=max(abs(p.x),abs(p.y)),pz=abs(bl-9.3)-.62;if(pz<.3){vec2 t=p*1.62,g=fract(t),k=floor(t);float e=min(min(g.x,1.-g.x),min(g.y,1.-g.y));vec3 ti=mix(vec3(.13,.55,.60),vec3(.24,.70,.70),lh(k+3.));ti=mix(ti,vec3(.96,.80,.42),step(.86,lh(k)));ti=mix(vec3(.62,.50,.38),ti,smoothstep(.03,.09,e));st=mix(st,ti,smoothstep(.04,-.02,pz));}
  c*=1.13;c=mix(c,st*1.06,mk);c*=1.-.13*smoothstep(.25,.44,mq.r)*(1.-mk);`;
const snSand=(x,z)=>Math.max(Math.abs(x),Math.abs(z))<37.2&&!brOnRoad(x,z)&&!brRoomAt(x,z);

function snBuild(){
  SN.body=[];SN.rugs=[];
  brWorld({id:'sands',seed:515,rooms:SN_ROOMS,bush:SN_BUSH,paths:SN_PATHS,plaza:[[0,0,10.4]],land:SN_LAND,soil:[0xf8d290,0xeab974,0xfde3ae],hill:[0xdcb680,0xf0c884,0xd8a468],shelf:3,ink:0x5a4038,pic:'rgba(240,214,164,.8)',
    leaf:[['#a9c860','#8fb954','#c6d470'],'#3f6b41'],clear:()=>false,
    draw:(c,a,s)=>{c.fillStyle='#3aa7a8';c.beginPath();c.arc(a(24),a(24),3.6*s,0,7);c.fill();c.setLineDash([1.6*s,1.6*s]);c.lineWidth=.7*s;for(const[i,j,k]of[[0,1,'#e8788a'],[2,3,'#5fd0c4']]){c.strokeStyle=k;c.beginPath();c.moveTo(a(SN_DOCKS[i][0]),a(SN_DOCKS[i][1]));c.lineTo(a(SN_DOCKS[j][0]),a(SN_DOCKS[j][1]));c.stroke()}c.setLineDash([]);c.strokeStyle='#8a5a34';c.lineWidth=.9*s;for(const[x,z]of SN_PITS)for(const r of[2.1,1]){c.beginPath();c.arc(a(x),a(z),r*s,0,7);c.stroke()}},
    mats:{stone:['#eccb94','#a5744a'],stoneD:['#dcb47a','#8d5d3c'],pale:['#f8e6c2','#c19a70'],clay:['#d98f62','#8a4a35'],clayD:['#c2764e','#733a2c'],blue:['#3fb4c4','#17607f'],blueD:['#2b93ae','#114b68'],teal:['#5fd0c4','#1f7f80'],gold:['#ffd66b','#c08420'],lit:['#ffc766','#dc8a30'],slab:['#f0a858','#a8602a'],mouth:['#3a2830','#1c1218'],dark:['#6b4c40','#33221f'],
      wood:['#a8754c','#5a3826'],woodL:['#d2a26c','#855a36'],red:['#e0625a','#8a2c38'],cream:['#fff0d2','#cba882'],ochre:['#f2b24a','#a8682a'],rose:['#f09aa0','#a84a60'],leaf:['#7fb552','#33663a'],leafD:['#649f4a','#285838'],trunk:['#b08458','#63412c'],bone:['#fbf1da','#bfa585'],water:['#5fd3d6','#2a93a8'],waterL:['#a8f0e6','#58bfc4'],sand:['#f3c67e','#c98a4a'],sandD:['#d99e5a','#a8693a'],worm:['#e08a6a','#8a3a3c'],wormD:['#c46a56','#6e2c34'],maw:['#7a2036','#3a0e1e'],rock:['#c98a5c','#7a4632'],trim:['#f4d9a4','#b98a56'],arrow:['#ffe9a8','#e0b050']},
    build:snThings,live:snLive})}

function snThings(T){
  const{PI,D,RM,at,add,B,C,K,O,I,ring,wall,loose,roof,shell,way,drum,boulder,far,lampAt,rr}=T,R=R_BY;
  const palm=(x,z,s,lean=.16,solid=true)=>{const a=x*1.7+z,dx=Math.sin(a)*lean,dz=Math.cos(a)*lean;let px=x,pz=z;for(let i=0;i<5;i++){add(i%2?'trunk':'wood',C((.34-i*.03)*s,(.27-i*.03)*s,1.05*s,6),px,(.5+i*.98)*s,pz,dz*i*.4,i,-dx*i*.4,1,i%2===0);px+=dx*s*(i+1)*.5;pz+=dz*s*(i+1)*.5}
    for(let i=0;i<7;i++){const b=i*.898;at(px,5.05*s,pz,0,b,0,()=>{add(i%2?'leaf':'leafD',B(.62*s,.1*s,1.5*s),0,.14*s,.75*s,-.24);add(i%2?'leaf':'leafD',B(.5*s,.09*s,1.35*s),0,.06*s,2*s,.38);add(i%2?'leaf':'leafD',K(.27*s,.95*s,4),0,-.44*s,2.92*s,2.35)})}for(let i=0;i<3;i++)add('dark',I(.2*s,0),px+Math.cos(i*2.1)*.3*s,4.8*s,pz+Math.sin(i*2.1)*.3*s);if(solid)wall(x,z,.9*s,.9*s,{round:.45*s})};
  const pot=(x,z,s,m='clay')=>{add(m,C(.32*s,.52*s,.5*s,9),x,.25*s,z);add(m,C(.52*s,.3*s,.45*s,9),x,.72*s,z,0,0,0,1,false);add('cream',C(.53*s,.53*s,.1*s,9),x,.52*s,z,0,0,0,1,false);add(m,C(.24*s,.32*s,.2*s,9),x,1.02*s,z);add('mouth',C(.2*s,.2*s,.05,9),x,1.13*s,z,0,0,0,1,false)};
  const column=(x,z,h,solid=true,cap=true)=>{add('pale',B(1.15,.3,1.15),x,.15,z);add('pale',C(.42,.36,h,9),x,.3+h/2,z);if(cap){add('blue',C(.4,.42,.22,9),x,h+.2,z,0,0,0,1,false);add('pale',B(1.05,.32,1.05),x,h+.46,z)}if(solid)wall(x,z,1.05,1.05,{round:.56})};
  const blocks=(L,y,h,t,m1,m2,o=0)=>{const n=Math.max(1,Math.round(L/1.5)),w=L/n;for(let i=0;i<n;i++)add((i+o)%2?m1:m2,B(w-.04,h,t),(i-(n-1)/2)*w,y,0)};

  /* ---- the middle: the step pyramid. A door at the end of every avenue ---- */
  {const r=RM.pyramid;for(let i=0;i<4;i++)for(let j=0;j<4;j++)add((i+j)%2?'pale':'stone',B(3.16,.06,3.16),(i-1.5)*3.2,.04,(j-1.5)*3.2,0,0,0,1,false);add('blue',C(2.7,2.7,.05,24),0,.08,0,0,0,0,1,false);add('gold',C(2.2,2.2,.05,8),0,.095,0,0,PI/8,0,1,false);add('blueD',C(1.8,1.8,.05,24),0,.11,0,0,0,0,1,false);
    shell(r,1.1,{n:[[0,3.6]],s:[[0,3.6]],w:[[0,3.6]],e:[[0,3.6]]},'gold',(L,front)=>{blocks(L,.42,.84,1.1,'stone','stoneD');front?roof(r,()=>blocks(L,1.42,1.12,1.1,'stone','stoneD',1)):blocks(L,1.42,1.12,1.1,'stone','stoneD',1)},
      way(w=>{for(const q of[-1,1])add('pale',B(.75,2.9,1.2),q*(w/2+.25),1.45,.3);add('pale',B(w+2,.6,1.3),0,3.1,.3);add('blue',B(w+1.2,.26,1.36),0,3.1,.32,0,0,0,1,false);add('gold',C(.5,.5,.2,14),0,3.72,.4,PI/2);for(const q of[-1,1])add('blue',B(1.2,.3,.14),q*.95,3.72,.4,0,0,q*.14)}),()=>{});
    for(const x of[-1,1])for(const z of[-1,1]){add('pale',C(.58,.5,2,8),x*2.9,1,z*2.9);add('blue',C(.6,.6,.24,8),x*2.9,1.4,z*2.9,0,0,0,1,false);wall(x*2.9,z*2.9,1.1,1.1,{round:.6})}
    add('pale',C(1.05,.85,.7,8),0,.42,0);add('gold',C(.9,.9,.14,8),0,.82,0,0,0,0,1,false);wall(0,0,1.8,1.8,{round:.95});SN.gem=loose(()=>{add('teal',O(.55),0,0,0,0,0,0,[1,1.35,1])});SN.gem.position.set(0,1.9,0);
    for(const[x,z,s]of[[-5,3.7,1.1],[-5.2,4.9,.8],[-4,5.1,.9],[3.6,-5,1]])pot(x,z,s,'blue');wall(-4.7,4.6,1.7,1.7,{round:.95});
    roof(r,()=>{for(let i=0;i<4;i++){const w=14.2-i*2.9,y=2.62+i*1.34;add(i%2?'stoneD':'stone',B(w,1.3,w),0,y,0);add('trim',B(w+.16,.2,w+.16),0,y+.6,0,0,0,0,1,false);
        if(i<3)for(const[a,c]of[[0,1],[1,0],[0,-1],[-1,0]])for(let k=0;k<2;k++)add('pale',B(a?1.45-k*.72:3.2,.42,c?1.45-k*.72:3.2),a*(w/2-.02-k*.0-.72+(k?.36:0)+.0),y+.86+k*.4,c*(w/2-.72+(k?.36:0)))}
      add('gold',K(3.3,2.9,4),0,9.35,0,0,PI/4);add('blue',B(4.9,.3,4.9),0,7.9,0)});
    lampAt(0,0,[.5,.95,.9],6,.6);lampAt(4,4,[1,.7,.34],6,.4);lampAt(-4,-4,[1,.7,.34],6,.4)}

  /* ---- north west: the sphinx. You go in between its paws ---- */
  {const r=RM.sphinx;at(r.x,0,r.z,0,0,0,()=>{for(let i=0;i<5;i++)for(let j=0;j<3;j++)add((i+j)%2?'stone':'stoneD',B(2.76,.06,3.02),(i-2)*2.8,.04,(j-1)*3.06,0,0,0,1,false);add('red',B(9,.05,1.9),1.6,.085,0,0,0,0,1,false);add('gold',B(8.4,.05,1.3),1.6,.1,0,0,0,0,1,false);add('red',B(8,.05,.9),1.6,.115,0,0,0,0,1,false);
    shell(r,1.1,{e:[[0,3.6]],s:[[-1,3.6]],w:[[0,3.4]]},'gold',(L,front)=>{blocks(L,.42,.84,1.15,'stone','stoneD');front?roof(r,()=>blocks(L,1.42,1.12,1.1,'stoneD','stone')):blocks(L,1.42,1.12,1.1,'stoneD','stone')},
      way(w=>{for(const q of[-1,1])add('pale',B(.6,2.8,1.2),q*(w/2+.2),1.4,.3);add('pale',B(w+1.5,.5,1.3),0,2.95,.3);add('red',B(w+.6,.2,1.36),0,2.95,.33,0,0,0,1,false)}),()=>{});
    for(const x of[-3.4,1.2]){add('pale',C(.58,.5,2,8),x,1,-1.9);wall(r.x+x,r.z-1.9,1.1,1.1,{round:.6});add('red',C(.6,.6,.24,8),x,1.4,-1.9,0,0,0,1,false)}
    at(-3.6,0,2.2,0,.06,0,()=>{add('blueD',B(3,.9,1.3),0,.5,0);add('gold',B(3.1,.24,1.4),0,1.02,0);add('gold',C(.36,.36,.2,10),.95,1.2,0)});wall(r.x-3.6,r.z+2.2,3,1.4);
    for(const q of[-1,1]){at(r.hw+2.2,0,q*3.75,0,0,0,()=>{add('stone',B(5,1.15,1.6),0,.58,0);add('stoneD',C(.8,.8,1.7,10),2.4,.6,0,0,0,0,[1,.72,1]);for(let i=-1;i<2;i++)add('dark',B(.5,.5,.07),2.95,.42,i*.42,0,0,0,1,false)});wall(r.x+r.hw+2.4,r.z+q*3.75,5.6,1.6)}
    roof(r,()=>{add('stone',B(r.hw*2+.6,1.5,r.hd*2+.7),-.1,2.72,0);add('trim',B(r.hw*2+.8,.22,r.hd*2+.9),-.1,2.2,0,0,0,0,1,false);add('stone',C(4.1,4.1,11.6,12),-1.6,3.3,0,0,0,PI/2,[.62,1,1]);for(const q of[-1,1]){add('stoneD',I(2.7,1),-5,2.7,q*3.7,0,q,0,[1.25,1,.6]);add('stoneD',I(1.9,1),4.4,2.6,q*3.5,0,q,0,[1,1,.55])}
      at(4.6,0,0,0,0,0,()=>{add('stone',C(1.9,1.6,1.8,8),0,4.9,0);add('stone',B(2.3,2.5,2.4),.5,6.6,0);add('stoneD',B(.4,.5,.6),1.8,6.45,0);add('gold',B(2.7,.4,2.8),.42,7.9,0);
        for(const q of[-1,1])for(let i=0;i<4;i++)add(i%2?'blue':'gold',B(2,.78,.9),-.25,7.45-i*.78,q*(1.42+i*.2),q*-.24,0,0);for(let i=0;i<4;i++)add(i%2?'blue':'gold',B(1,.8,3.1+i*.4),-1.15-i*.1,7.45-i*.8,0);add('blue',B(.5,1.5,.5),1.55,5,0);add('gold',O(.42),1.85,8.15,0,0,0,0,[.7,1.4,.7])});
      ring('stoneD',2.3,.38,-6.9,3.4,1.2,0,.4,0,10,PI*1.1)})});lampAt(r.x,r.z,[1,.72,.36],8.5,.6)}

  /* ---- north east: the blue dome ---- */
  {const r=RM.dome;at(r.x,0,r.z,0,0,0,()=>{add('pale',C(r.hw,r.hw,.06,32),0,.04,0,0,0,0,1,false);for(let i=0;i<8;i++){const a=i*PI/4;add(i%2?'blue':'teal',B(1.5,.05,1.5),Math.cos(a)*3.3,.08,Math.sin(a)*3.3,0,PI/4-a,0,1,false)}add('blueD',C(1.9,1.9,.05,8),0,.085,0,0,PI/8,0,1,false);add('gold',C(1.3,1.3,.05,8),0,.1,0,0,0,0,1,false);
    drum(r,[0,90,180],32,(front,i,w)=>{const up=()=>{add('pale',B(w,1.15,.9),0,1.42,0);add(i%2?'blue':'teal',B(w*.62,.62,1),0,1.4,0,0,0,0,1,false)};add('blue',B(w,.84,1),0,.42,0);front?roof(r,up):up()},w=>{for(const q of[-1,1])add('blue',B(.6,3.1,1.1),q*(w/2+.22),1.55,.3);add('blue',B(w+1.6,.7,1.2),0,3.4,.3);add('gold',B(w+.9,.22,1.28),0,3.4,.32,0,0,0,1,false);for(const q of[-1,0,1])add('gold',O(.26),q*(w/2+.2),4,.3,0,0,0,[1,1.4,1])});
    /* a star map somebody drew in tiles, a brass ring turning over it, shelves of scrolls */
    add('pale',C(1,.8,.7,8),0,.4,0);wall(r.x,r.z,1.7,1.7,{round:.9});SN.astro=loose(()=>{ring('gold',1.15,.09,0,0,0,.5,0,0,18);ring('gold',.86,.08,0,0,0,1.7,.5,0,16);add('teal',O(.36),0,0,0,0,0,0,[1,1.3,1])});SN.astro.position.set(r.x,1.95,r.z);
    for(const a of[225,315]){const x=Math.cos(a*D)*5.25,z=Math.sin(a*D)*5.25;at(x,0,z,0,PI/2-a*D+PI,0,()=>{add('wood',B(2.6,1.9,.8),0,.95,0);for(let i=0;i<8;i++)add(['cream','red','teal'][i%3],C(.15,.15,.86,6),-.9+(i%4)*.6,.65+(i>3?.72:0),.06,PI/2,0,0,1,false)});wall(r.x+x,r.z+z,1.5,1.5,{round:.85})}
    roof(r,()=>{add('pale',C(6.75,6.6,.75,32),0,2.4,0);add('gold',C(6.65,6.65,.2,32),0,2.82,0,0,0,0,1,false);add('blue',C(5.6,5.5,.9,16),0,3.3,0);
      for(let k=0;k<16;k++){const s=new THREE.SphereGeometry(5.7,2,7,k*PI/8,PI/8,0,PI/2);const p=s.attributes.position;for(let i=0;i<p.count;i++){const y=p.getY(i)/5.7,f=1+.1*Math.sin(Math.min(1,y*1.4)*PI);p.setX(i,p.getX(i)*f);p.setZ(i,p.getZ(i)*f);p.setY(i,p.getY(i)*(.9+.24*y*y))}s.computeVertexNormals();add(k%2?'blue':'teal',s,0,3.6,0,0,0,0,1,false)}
      ring('gold',5.75,.13,0,3.72,0,PI/2,0,0,32);add('gold',C(.7,.4,.5,8),0,10.1,0);add('gold',O(.6),0,10.9,0,0,0,0,[1,1.5,1])});
    for(const[x,z]of[[-5.4,-6.2],[5.6,-6]]){add('pale',C(1.05,.85,8.6,8),x,4.3,z);for(const y of[2.4,5])add('blue',C(1.06-.02*y,1.06-.02*y,.34,8),x,y,z,0,0,0,1,false);add('gold',C(1.3,1.3,.3,8),x,8.7,z);add('pale',C(.75,.75,1.2,8),x,9.4,z);add('blue',K(1.15,1.9,8),x,10.9,z);add('gold',O(.24),x,12,z);wall(r.x+x,r.z+z,1.9,1.9,{round:1.05})}});lampAt(r.x,r.z,[.5,.86,1],8,.62)}

  /* ---- south west: the bazaar, all cloth ---- */
  {const r=RM.bazaar;at(r.x,0,r.z,0,0,0,()=>{add('sandD',B(r.hw*2,.06,r.hd*2),0,.035,0,0,0,0,1,false);for(const[x,z,w,h,a,m,k]of[[1.2,1,4,2.6,.08,'red','cream'],[-3.4,-1.2,3,2.2,-.1,'blueD','ochre'],[4.6,-2.6,2.6,2,.12,'rose','cream']])at(x,0,z,0,a,0,()=>{add(m,B(w,.05,h),0,.08,0,0,0,0,1,false);add(k,B(w-.7,.05,h-.7),0,.095,0,0,0,0,1,false);add(m,B(w-1.4,.05,h-1.4),0,.11,0,0,0,0,1,false)});
    shell(r,1,{e:[[0,3.6]],n:[[0,3.6]],s:[[0,3.4]]},'gold',(L,front)=>{add('clay',B(L,.84,1),0,.42,0);const up=()=>{add('clay',B(L,1.1,1),0,1.38,0);add('cream',B(L,.2,1.04),0,1.0,0,0,0,0,1,false);const n=Math.max(1,Math.round(L/1.4));for(let i=0;i<n;i+=1)add('clayD',B(.8,.42,1.02),(i-(n-1)/2)*(L/n),2.12,0)};front?roof(r,up):up()},
      way(w=>{for(const q of[-1,1])add('wood',C(.2,.17,3.3,6),q*(w/2+.15),1.65,.7);for(let i=0;i<6;i++)add(i%2?'cream':'red',B((w+1.4)/6,.12,1.9),(i-2.5)*(w+1.4)/6,3.2,.9,.3);for(let i=0;i<6;i++)add(i%2?'cream':'red',C((w+1.4)/12,(w+1.4)/12,.1,8),(i-2.5)*(w+1.4)/6,2.86,1.84,PI/2+.1,0,0,1,false)}),()=>{});
    /* two stalls and their spices */
    for(const[x,z,a,c]of[[4.4,-1.2,PI/2,['ochre','red','leaf']],[-1.7,2.7,0,['rose','teal','ochre']]]){at(x,0,z,0,a,0,()=>{add('woodL',B(3.2,.2,1.3),0,.85,0);for(const q of[-1,1])add('wood',B(.24,.8,1.1),q*1.35,.4,0);c.forEach((m,i)=>{add('trunk',C(.42,.48,.3,9),(i-1)*1,1.08,0);add(m,K(.4,.55,9),(i-1)*1,1.45,0)})});a?wall(r.x+x,r.z+z,1.4,3.2):wall(r.x+x,r.z+z,3.2,1.4)}
    for(const[x,z,s,m]of[[-6.4,.4,1.1,'clay'],[-6.6,1.6,.8,'blue'],[6.5,-4,1.1,'clay'],[5.3,-4.2,.8,'teal']])pot(x,z,s,m);wall(r.x-6.5,r.z+1,1.2,2.2);wall(r.x+6,r.z-4.1,2.2,1.1);
    roof(r,()=>{const cs=['red','cream','teal','cream','ochre','cream','rose','cream'];for(const[x,z]of[[-6.9,-4.5],[6.9,-4.5],[-6.9,4.5],[6.9,4.5]])add('wood',C(.22,.18,4.2,6),x,2.1,z);
      for(let b=0;b<2;b++)for(let i=0;i<8;i++){const w=15.6/8,x=(i-3.5)*w,q=b?1:-1;add(cs[(i+b*2)%8],B(w-.02,.14,3.1),x,4.25-.1*Math.sin(i/7*PI)*4,q*1.35,q*.2);add(cs[(i+b*2)%8],B(w-.02,.14,2.9),x,3.62-.1*Math.sin(i/7*PI)*4,q*4.1,q*.36)}
      for(const q of[-1,1])add('wood',C(.12,.12,16,6),0,2.9,q*5.4,0,0,PI/2);
      for(let i=0;i<7;i++)add(i%2?'gold':'lit',O(.24),(i-3)*2.2,2.35,5.5,0,0,0,[1,1.4,1],false)})});lampAt(r.x-1,r.z,[1,.64,.34],8.5,.65)}

  /* ---- south east: the oasis. Shade, water, and a heal gem that grows back ---- */
  {const r=RM.oasis;at(r.x,0,r.z,0,0,0,()=>{add('pale',C(r.hw-.2,r.hw-.2,.05,32),0,.03,0,0,0,0,1,false);add('leafD',C(4.6,4.6,.05,18),0,.05,0,0,0,0,1,false);add('leaf',C(4.2,4.2,.05,13),0,.065,0,0,0,0,1,false);add('trim',C(3.6,3.6,.05,24),0,.08,0,0,0,0,1,false);add('water',C(3.3,3.3,.05,24),0,.095,0,0,0,0,1,false);add('waterL',C(2.2,2.2,.05,20),0,.11,0,0,0,0,1,false);
    for(const[a,q]of[[.5,2.7],[2.4,2.5],[4.1,2.8]]){add('leaf',C(.42,.42,.06,8),Math.cos(a)*q,.14,Math.sin(a)*q,0,a,0,1,false);add('rose',O(.17),Math.cos(a)*q,.26,Math.sin(a)*q,0,0,0,1,false)}
    drum(r,[0,90,180,270],32,(front,i,w)=>{add('pale',B(w,.55,1),0,.28,0);if(i%2===0){add('pale',C(.4,.34,front?1.5:3.1,8),0,front?1.1:2,0);add('blue',C(.42,.42,.24,8),0,front?1.75:3.3,0,0,0,0,1,false);if(front)add('pale',B(.95,.26,.95),0,1.98,0)}if(!front){add('pale',B(w+.1,.42,1.05),0,3.66,0);add('blue',B(w+.1,.16,1.1),0,3.66,0,0,0,0,1,false)}},w=>{for(const q of[-1,1])column(q*(w/2+.4),0,2.9,false)})});
    for(const[a,s]of[[207,.78],[243,.84]])palm(r.x+Math.cos(a*D)*5.5,r.z+Math.sin(a*D)*5.5,s,.1);for(const a of[45,135,315])for(let i=0;i<6;i++){const x=r.x+Math.cos(a*D)*5.2,z=r.z+Math.sin(a*D)*5.2,b=i*1.047;at(x,.1,z,0,b,0,()=>add(i%2?'leaf':'leafD',K(.3,1.5,4),0,.5,.42,.75,0,0,[1,1,.4]))}lampAt(r.x,r.z,[.45,1,.9],7,.5)}

  /* ---- the docks of the carpets ---- */
  for(const[i,[x,z,k]]of SN_DOCKS.entries()){const m=k?'teal':'rose',c=k?'blueD':'red';add('pale',C(2,1.8,.22,8),x,.1,z,0,PI/8);add(m,C(1.5,1.5,.05,8),x,.23,z,0,PI/8,0,1,false);for(const q of[0,1,2,3]){const a=PI/4+q*PI/2;add('gold',C(.13,.1,1.5,6),x+Math.cos(a)*1.9,.75,z+Math.sin(a)*1.9);add(m,O(.26),x+Math.cos(a)*1.9,1.7,z+Math.sin(a)*1.9,0,0,0,[1,1.3,1],false)}BR_LAMPS.push({x,z,c:k?[.4,.95,.9]:[1,.55,.6],r:3.4,k:.5});
    const o=SN_DOCKS[i^1],s=rideNew([x,z,Math.atan2(o[0]-x,o[1]-z)]);s.g=loose(()=>{for(let j=0;j<7;j++)add(j===0||j===6?'gold':j%2?c:m,B(1.7,.12,.38),0,.07*Math.sin(j*1.3),(j-3)*.38,.16*Math.cos(j*1.3));add('gold',O(.4),0,.1,0,0,0,0,[1,.14,1.2],false);for(const e of[-1,1])for(let j=-2;j<3;j++)add('cream',B(.12,.07,.3),j*.36,0,e*1.42,0,0,0,1,false)});s.g.rotation.order='YXZ';SN.rugs.push(s)}
  SN_RUG.l=SN.rugs;

  /* ---- between the places ---- */
  for(const[x,z,s]of[[-8.6,-14,.9],[17.4,-15.4,.85],[-17.4,13.4,.9],[-31.6,-31.4,1],[31.6,-31.6,.95],[12,17.4,.85]])palm(x,z,s);
  for(const[x,z]of[[-11.6,-29.4],[17,-30],[-17,30.6]]){add('stoneD',B(2,.6,2),x,.3,z);add('stone',new THREE.CylinderGeometry(.5,.85,6,4).rotateY(PI/4),x,3.6,z);add('gold',K(.72,1,4),x,7.1,z,0,PI/4);for(const y of[2,3.2,4.4])add('blue',B(.95-.05*y,.3,1.4-.07*y),x,y,z,0,0,0,1,false);wall(x,z,1.9,1.9)}
  for(const[x,z,h,c]of[[-17.6,-12.6,1.6,0],[-18.6,15.2,2.2,1]])column(x,z,h,true,!!c);
  for(const[x,z,r]of[[31.4,16.6,.8],[8.6,-19.2,.95],[-30.6,30.6,1.1],[30.8,-4.8,.9]])boulder(x,z,r,'sand');
  for(const[x,z]of[[18.4,-12]]){pot(x,z,1.15);pot(x+1.1,z+.3,.8,'blue');wall(x+.5,z+.15,2.2,1.3)}
  /* what the worm left of something bigger: ribs you can walk between */
  at(10.6,0,-9.6-1.6,0,.6,0,()=>{for(let i=0;i<4;i++)for(const q of[-1,1]){const s=1-.13*Math.abs(i-1.2);add('bone',C(.26*s,.2*s,1.9*s,6),q*1.75*s,.85*s,(i-1.5)*1.35,0,0,q*.2);add('bone',C(.2*s,.1*s,1.5*s,6),q*1.35*s,2.25*s,(i-1.5)*1.35,0,0,q*.85)}for(let i=0;i<5;i++)add('bone',I(.34,0),0,.16,(i-2)*1.2,i,i,0)});

  /* ---- the edge: the old town wall behind, broken blocks in front, bigger pyramids far away ---- */
  far(()=>{add('sandD',B(90,2.4,3.4),0,1.7,-R-2.5,0,0,0,1,false);add('sandD',B(3.4,2.4,90),-R-2.5,1.7,0,0,0,0,1,false);for(const ax of[true,false]){for(let t=-R,i=0;t<R;t+=3.4,i++){const x=ax?t+1.7:-R,z=ax?-R:t+1.7,h=3.1;add(i%2?'stone':'stoneD',B(ax?3.36:1.5,h,ax?1.5:3.36),x,h/2,z);for(const q of[-.85,.85])add('stoneD',B(ax?1:1.5,.7,ax?1.5:1),x+(ax?q:0),h+.35,z+(ax?0:q));if(i%4===2){add('mouth',B(ax?1.3:.1,1.7,ax?.1:1.3),x+(ax?0:.78),1.2,z+(ax?.78:0),0,0,0,1,false);add('lit',B(ax?.8:.1,1.2,ax?.1:.8),x+(ax?0:.82),1.0,z+(ax?.82:0),0,0,0,1,false)}}
      for(const t of[-22,2,24]){const x=ax?t:-R-1,z=ax?-R-1:t;add('stone',C(2.5,2.1,7.4,8),x,3.7,z);add('trim',C(2.5,2.5,.5,8),x,7.4,z);for(let i=0;i<8;i++)add('stoneD',B(.9,.7,.7),x+Math.cos(i*PI/4)*2,8,z+Math.sin(i*PI/4)*2,0,PI/2-i*PI/4,0);if(t===2){add('blue',new THREE.SphereGeometry(2.1,12,6,0,PI*2,0,PI/2),x,7.7,z,0,0,0,[1,1.2,1]);add('gold',O(.4),x,10.6,z,0,0,0,[1,1.5,1])}}}
    add('stone',C(3,2.6,8.4,8),-R-.6,4.2,-R-.6);add('blue',K(3.4,3.6,8),-R-.6,10.2,-R-.6);
    for(const[x,z,s,m]of[[-22,-74,27,'stone'],[18,-86,34,'stoneD'],[-80,-14,30,'stone'],[-72,-56,22,'stoneD'],[-82,34,24,'stoneD'],[52,-74,20,'stone']])for(let i=0;i<7;i++){const w=s*(1-i/7.4);add(i%2?m:'stone',B(w,s*.1+.06,w),x,s*.1*(i+.5)-1,z,0,PI/4*0,0,1,false)}
    for(const[x,z,h]of[[-47,-50,13],[-40,-54,10],[-53,-43,9],[2,-52,8],[-52,4,9]]){add('clay',B(5,h,5),x,h/2-1,z);add('blue',new THREE.SphereGeometry(2.5,12,6,0,PI*2,0,PI/2),x,h-1,z,0,0,0,[1,1.15,1]);add('gold',K(.3,1.6,6),x,h+2.5,z)}});
  for(let t=-R,i=0;t<=R+.1;t+=2.3,i++)for(const[x,z]of[[t,R],[R,t]])add(i%3?'stoneD':'stone',B(2.1,.55+.35*(i%3),1.5),x,.22+.17*(i%3),z,0,z===R?0:PI/2,rr(-.04,.04));

  /* ---- the lamp on its cushion, and who lives in it: smoke below, folded arms, a turban with a jewel ---- */
  SN.lampM=loose(()=>{add('blueD',B(1.7,.26,1.7),0,.15,0);add('red',B(1.45,.3,1.45),0,.4,0);for(const x of[-1,1])for(const z of[-1,1])add('gold',O(.16),x*.74,.4,z*.74,0,0,0,1,false);
    add('gold',C(.34,.2,.22,10),0,.66,0);add('gold',I(.58,1),0,1.05,0,0,0,0,[1.15,.62,.9]);add('gold',C(.2,.1,.85,7),.82,1.2,0,0,0,-1.05);add('gold',C(.17,.2,.16,7),1.2,1.42,0,0,0,-.3);ring('gold',.33,.09,-.72,1.12,0,0,0,0,12);add('gold',K(.4,.3,8),0,1.5,0);add('teal',O(.15),0,1.75,0,0,0,0,1,false)});
  SN.genie=loose(()=>{add('blue',K(1.02,3,10),0,1.5,0,PI);add('blue',C(1.02,1.3,.7,10),0,3.3,0);add('gold',C(1.08,1.02,.22,10),0,2.98,0);add('blue',C(1.36,1.5,1.1,9),0,4.1,0,0,0,0,[1,1,.72]);add('red',B(1.1,.95,.2),0,4.05,.98,0,0,0,1,false);
    for(const q of[-1,1]){add('blue',I(.62,1),q*1.55,4.4,0);add('blue',C(.4,.34,1.3,7),q*1.35,3.85,.75,-.9,0,q*.55);add('gold',C(.42,.42,.26,8),q*.92,3.62,1.18,-1.2,0,q*1)}add('blue',C(.32,.32,1.9,7),0,3.62,1.32,0,0,PI/2);
    add('blue',I(.86,1),0,5.45,.1);add('dark',K(.34,.95,5),0,4.75,.72,PI-.35);add('cream',C(1.02,.9,.36,10),0,6.02,0,-.1);add('rose',C(1,1.06,.32,10),0,6.34,-.03,.12);add('cream',C(.72,.98,.34,10),0,6.64,-.05,-.06);add('rose',K(.7,.5,10),0,7,-.05);add('gold',C(.3,.3,.12,8),0,6.3,1.02,PI/2);add('teal',O(.2),0,6.3,1.1);for(const q of[-1,1])ring('gold',.2,.06,q*.9,5.1,.1,0,0,0,10)});
  /* ---- the worm: a head that is all mouth, and rings behind it ---- */
  SN.head=loose(()=>{add('worm',C(1.25,1.05,1.3,10),0,-.3,0);add('wormD',C(1.36,1.36,.4,10),0,.35,0);add('maw',C(1.15,1.15,.1,10),0,.58,0,0,0,0,1,false);for(let i=0;i<5;i++)at(0,.5,0,0,i*PI*.4,0,()=>{add(i%2?'worm':'wormD',K(.72,2.1,4),0,.72,1.28,.62,PI/4,0,[1,1,.5]);add('maw',K(.5,1.6,4),0,.72,1.1,.62,PI/4,0,[1,1,.4],false)});for(let i=0;i<10;i++){const a=i*.628;add('bone',K(.14,.55,4),Math.cos(a)*.82,.82,Math.sin(a)*.82,0,0,0,1,false)}});
  for(let i=0;i<11;i++)SN.body.push(loose(()=>{const s=1.14-.055*i;add(i%2?'cream':'worm',C(s,s*.94,.72,10),0,0,0);if(i<10)add('wormD',C(s*1.05,s*1.05,.18,10),0,.3,0,0,0,0,1,false);else add('wormD',K(s*.9,1.6,8),0,-.9,0,PI)}));
  SN.mound=loose(()=>{add('sand',I(1.3,1),0,.05,0,0,0,0,[1,.62,1.25]);add('sandD',I(.85,1),.2,.02,-1.6,0,1,0,[1,.55,1.2]);add('sand',I(.55,1),-.15,0,-2.8,0,2,0,[1,.5,1.2]);for(const[a,b]of[[.8,.7],[-.7,.9],[.1,1.4]])add('sandD',I(.26,0),a,.42,b,a,b,0)})}

function snLive({g,rr}){
  /* sinkholes: sand going round and down */
  SN.pitM=new THREE.ShaderMaterial({transparent:true,depthWrite:false,uniforms:{t:{value:0}},vertexShader:'varying vec2 v;void main(){v=position.xz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:'uniform float t;varying vec2 v;void main(){float r=length(v)/2.7,a=atan(v.y,v.x),s=sin(a*3.+9./(r+.22)+t*5.),q=sin(a*5.-7./(r+.3)-t*3.4);vec3 c=mix(vec3(.90,.66,.38),vec3(.99,.84,.56),smoothstep(-.35,.5,s));c=mix(c,c*vec3(.80,.70,.62),smoothstep(.2,.9,q)*.5);c=mix(vec3(.24,.12,.08),c,smoothstep(.10,.52,r));c*=1.+.12*smoothstep(.78,.92,r);gl_FragColor=vec4(c,1.-smoothstep(.86+.05*sin(a*7.+t),1.,r));}'});
  SN.pits=SN_PITS.map(([x,z])=>{const m=new THREE.Mesh(new THREE.CircleGeometry(2.7,36).rotateX(-Math.PI/2),SN.pitM);m.position.set(x,.07,z);m.renderOrder=2;g.add(m);return m});
  /* the ring that fills while you rub, and the circle you have to stay in */
  const rg=(r0,r1,c,o)=>{const m=new THREE.Mesh(new THREE.RingGeometry(r0,r1,60).rotateX(-Math.PI/2),bwGlow(c,o));m.renderOrder=3;g.add(m);return m};SN.ringB=rg(2.02,2.3,0xffe9b0,.42);SN.ringF=rg(1.98,2.36,0xffc23c,1);
  const dv=new THREE.Group(),dCore=new THREE.Mesh(new THREE.CylinderGeometry(1.3,.25,5.2,20,10,true).translate(0,2.6,0),new THREE.ShaderMaterial({transparent:true,depthWrite:false,side:THREE.DoubleSide,uniforms:{t:{value:0}},
    vertexShader:'uniform float t;varying vec2 vUv;void main(){vUv=uv;vec3 p=position;float h=uv.y;p.xz+=vec2(sin(t*3.+h*4.),cos(t*2.6+h*4.))*.3*h;gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}',
    fragmentShader:'uniform float t;varying vec2 vUv;void main(){float a=vUv.x*6.2831853,h=vUv.y;float s=sin(a*2.+h*12.-t*12.);float edge=smoothstep(0.,.1,h)*(1.-smoothstep(.7,1.,h));gl_FragColor=vec4(vec3(.96,.82,.52),(.22+.18*smoothstep(-.2,.6,s))*edge);}'})),dRib=new THREE.Group(),dPuf=new THREE.Group();
  const rM1=new THREE.MeshBasicMaterial({color:0xfff1c9,transparent:true,opacity:.78,side:THREE.DoubleSide,depthWrite:false,toneMapped:false}),rM2=new THREE.MeshBasicMaterial({color:0xe8aa5a,transparent:true,opacity:.65,side:THREE.DoubleSide,depthWrite:false,toneMapped:false});
  for(let k=0;k<4;k++){const pts=[];for(let i=0;i<=28;i++){const h=i/28,r=.35+h*1.95,a=h*Math.PI*3.6+k*(Math.PI/2);pts.push(new THREE.Vector3(Math.cos(a)*r,.2+h*5.2,Math.sin(a)*r))}dRib.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts),32,.085,5,false),k%2?rM2:rM1))}
  const pG=new THREE.IcosahedronGeometry(.45,0),pM=new THREE.MeshLambertMaterial({color:0xf2d199,transparent:true,opacity:.85});
  for(let i=0;i<10;i++){const m=new THREE.Mesh(pG,pM);m.userData={a:i/10*6.283,s:.7+.35*(i%3)};dPuf.add(m)}
  dv.add(dCore,dRib,dPuf);dv.frustumCulled=false;dv.renderOrder=4;g.add(dv);SN.devil=dv;SN.devilM=dCore.material;SN.devilR=dRib;SN.devilP=dPuf;
  const N=56,p=new Float32Array(N*3),l=[];for(let i=0;i<N;i++)l.push([rr(-20,20),rr(.2,3),rr(-20,20),rr(0,6)]);const fg=new THREE.BufferGeometry();fg.setAttribute('position',new THREE.BufferAttribute(p,3));const s=new THREE.Points(fg,new THREE.PointsMaterial({map:SMOKE_T,color:0xffe9b8,size:.26,transparent:true,opacity:.75,depthWrite:false,toneMapped:false}));s.frustumCulled=false;g.add(s);SN.dust=[fg,l]}

/* ---- the worm ---- */
function snDo(k,...a){const w=SN.worm;w.t=0;
  if(k==='h'){Object.assign(w,{st:1,n:0,off:0,u:bwGet(a[0]),x:a[1],z:a[2]});if(brNear(w.x,w.z))sfx('rumble');if(w.u===P&&P.alive){popNum(P.x,3,P.z,'run to stone!','say','#ffd27a');shake=Math.max(shake,.1)}}
  if(k==='n'){w.st=0;w.gap=rnd(4,6)}
  if(k==='m'){Object.assign(w,{st:2,x:a[0],z:a[1],a:a[2]});brTele(w.x,w.z,0,Math.PI*2,2.7,.95,0xff5a3c);if(brNear(w.x,w.z)){sfx('rumble');shake=Math.max(shake,.12)}}}
function snTell(...a){snDo(...a);bwSay(...a)}
function snWorm(dt){
  const w=SN.worm,boss=bwBoss()&&bwLive();w.t+=dt;BR_MAP.danger=w.st===2?[{x:w.x,z:w.z,r:2.7}]:null;
  if(w.st===0&&boss&&w.t>w.gap){const c=bwAll().filter(u=>!u.hop&&snSand(u.x,u.z)&&(u.net||Math.hypot(u.vx,u.vz)>2));if(!c.length)w.t=w.gap-.5;
    else{const me=c.filter(u=>u===P||u.isPeer),u=me.length&&Math.random()<.5?me[Math.random()*me.length|0]:c[Math.random()*c.length|0];let x=u.x,z=u.z,b=Math.random()*6.283;for(let i=0;i<8;i++,b+=.785){x=u.x+Math.sin(b)*8.5;z=u.z+Math.cos(b)*8.5;if(snSand(x,z))break}snTell('h',bwId(u),+clamp(x,-37,37).toFixed(1),+clamp(z,-37,37).toFixed(1))}}
  if(w.st===1){const on=u=>u&&(u===P?P.alive:u.state!=='dead')&&!u.hop&&snSand(u.x,u.z);let u=w.u;
    if(on(u))w.off=0;else if(boss&&(w.off=(w.off||0)+dt)>.6){/* you got away onto stone: it turns to whoever else is walking about, or goes back to sleep */
      let q=null,bd=15;for(const o of bwAll()){const d=Math.hypot(o.x-w.x,o.z-w.z);if(d<bd&&on(o)){q=o;bd=d}}w.off=0;if(q&&w.n<3){const n=w.n+1;snTell('h',bwId(q),+w.x.toFixed(1),+w.z.toFixed(1));w.n=n;u=q}else{snTell('n');u=null}}
    if(u&&w.st===1){const dx=u.x-w.x,dz=u.z-w.z,d=Math.hypot(dx,dz)||1,s=Math.min(d,11.5*dt);w.a=Math.atan2(dx,dz);const x1=w.x+dx/d*s,z1=w.z+dz/d*s;if(on(u)||snSand(x1,z1)){w.x=x1;w.z=z1}if(brNear(w.x,w.z)&&Math.random()<dt*30)trail(w.x+rnd(-.9,.9),.3,w.z+rnd(-.9,.9),'gold',.5,1.4);
      if(boss&&on(u)&&(w.t>1.4||w.t>.7&&d<3.4)){const x=u.x+(u.vx||0)*.3,z=u.z+(u.vz||0)*.3,k=snSand(x,z);snTell('m',+(k?x:u.x).toFixed(2),+(k?z:u.z).toFixed(2),+w.a.toFixed(2))}}if(w.st===1&&w.t>5)w.st=0}
  else if(w.st===2&&w.t>.95){w.st=3;w.t=0;const near=brNear(w.x,w.z);if(near){sfx('roar');sfx('slam');shake=Math.max(shake,.3);ringFx(w.x,w.z,0xf6cf8a,1,4.2,.5,.9);for(let i=0;i<14;i++){const a=i*.45;trail(w.x+Math.cos(a)*rnd(.6,2.4),rnd(.3,1.6),w.z+Math.sin(a)*rnd(.6,2.4),'gold',.7,rnd(1.6,3))}}
    for(const u of bwAll()){if(u.hop||Math.hypot(u.x-w.x,u.z-w.z)>2.8)continue;if(bwHit(u,30,w.x,w.z)&&(u===P?P.alive:u.state!=='dead'))bwToss(u,Math.hypot(u.x-w.x,u.z-w.z)>.3?Math.atan2(u.x-w.x,u.z-w.z):w.a,5.5,3.4,.7)}}
  else if(w.st===3&&w.t>1.9){w.st=0;w.t=0;w.gap=rnd(6,9)}
  /* how it looks: a mound that runs, then an arc out of the sand and back in */
  const m=SN.mound,run=w.st===1||w.st===2;m.visible=run;if(run){const j=w.st===2?Math.min(1,w.t/.95):0;m.position.set(w.x+Math.sin(G.time*40)*.05*(1+j*2),-.1+.08*Math.sin(G.time*13),w.z);m.rotation.set(0,w.a,0);m.scale.setScalar(w.st===1?Math.min(1,w.t*3):1+.35*j)}
  const up=w.st===3,k=w.t/1.9*1.95,put=(o,s)=>{o.visible=up&&s>-.04&&s<1.04;if(!o.visible)return;const D=6.2,H=5.6,x=s*D-.6,y=H*4*s*(1-s)*(.62+.38*(1-s))-1,dy=(s2=>H*4*s2*(1-s2)*(.62+.38*(1-s2))-1)(s+.02)-y,t=Math.atan2(.02*D,dy);o.position.set(w.x+Math.sin(w.a)*x,y,w.z+Math.cos(w.a)*x);o.rotation.set(t,w.a,0,'YXZ')};
  put(SN.head,k);SN.body.forEach((o,i)=>put(o,k-.075*(i+1)))}
/* ---- the lamp: one of four places. Whoever stays in its circle for a second and a half has rubbed it ---- */
function snFree(id,at){const L=SN.lamp,u=bwGet(id);if(L.t>=0||L.wait>0||at!==L.at)return;Object.assign(L,{t:0,u,rub:0,hit:false,paid:false});const[x,z]=SN_LAMPS[at];if(brNear(x,z)){sfx('magic');sfx('rumble');bwBurst(x,1.4,z,12,.6,0x8fe0ea,2.4,3,1)}brTele(x,z,0,Math.PI*2,SN_BLOW,.95,0x49c6d6)}
function snLamp(dt){
  const L=SN.lamp,[x,z]=SN_LAMPS[L.at],near=brNear(x,z),t=G.time;let who=null;
  if(L.wait>0){L.wait-=dt;if(L.wait<=0&&near){ringFx(x,z,0xffd66b,.5,2.6,.5,.9);sfx('spark')}}
  else if(L.t<0){/* each phone counts for the heroes it moves */
    if(bwLive())for(const u of bwAll())if(!u.hop&&!bwBusy(u)&&Math.hypot(u.x-x,u.z-z)<2.1&&(!who||u===L.who))who=u;
    if(who){if(who!==L.who){L.who=who;L.rub=0}L.rub+=dt;if(near&&Math.random()<dt*16)trail(x+rnd(-.5,.5),rnd(1,1.9),z+rnd(-.5,.5),'gold',.6,1.5);if(L.rub>SN_RUB&&!who.net){const at=L.at,id=bwId(who);snFree(id,at);bwSay('l',id,at)}else if(L.rub>SN_RUB+1.2)L.rub=0}
    else L.rub=Math.max(0,L.rub-dt*2.4)}
  else{L.t+=dt;const u=L.u,o=u===P?BR.me:u;
    if(L.t>.95&&!L.hit){L.hit=true;if(near){sfx('nova');sfx('slam');shake=Math.max(shake,.24);ringFx(x,z,0x8ff0f5,1,SN_BLOW,.45,1);ringFx(x,z,0xffe2a0,.6,SN_BLOW*.75,.6,.8);bwBurst(x,.5,z,18,.7,0xf3dcae,8,1.6,.9)}
      for(const e of bwAll()){if(e===u||e.hop||Math.hypot(e.x-x,e.z-z)>SN_BLOW||u&&brMate(o,e===P?BR.me:e))continue;if(bwHit(e,20,x,z,0,o)&&(e===P?P.alive:e.state!=='dead'))bwToss(e,Math.atan2(e.x-x,e.z-z),6,3,.7)}}
    if(L.t>1.25&&!L.paid){L.paid=true;if(near)sfx('chest');if(bwBoss())for(let i=0;i<3;i++){const a=.8+i*2.1,k=brBag();brDrop(k,brRoll(k,1,.3),x+Math.cos(a)*2.6,z+Math.sin(a)*2.6,true)}}
    if(L.t>3.1){Object.assign(L,{t:-1,u:null,who:null,at:(L.at+1)%4,wait:14})}}
  /* how it looks */
  const m=SN.lampM,G0=SN.genie,on=!(L.wait>0),k=clamp(L.rub/SN_RUB),q=SN_LAMPS[L.at],lit=L.t>=0;m.visible=on&&!(lit&&L.t>2.75);m.position.set(q[0],0,q[1]);m.rotation.set(0,Math.PI*-.2+(k>0?.05*Math.sin(t*46)*k:0),k>0?.05*Math.sin(t*39)*k:0);
  SN.ringB.visible=on&&!lit;SN.ringF.visible=SN.ringB.visible&&k>.01;SN.ringB.position.set(q[0],.09,q[1]);SN.ringF.position.set(q[0],.1,q[1]);SN.ringF.geometry.setDrawRange(0,Math.floor(k*60)*6);
  G0.visible=lit&&L.t<3.05;if(G0.visible){const g=L.t,up=g<.5?1-Math.pow(1-g/.5,3)*1:g>2.6?Math.max(.02,1-(g-2.6)/.4):1,pop=1+.16*Math.sin(clamp(g/.7)*Math.PI),punch=g>.8&&g<1.2?Math.sin((g-.8)/.4*Math.PI):0;G0.scale.set(up*(pop+punch*.16),up*(pop-punch*.12),up*(pop+punch*.16));G0.position.set(q[0],1.25+.14*Math.sin(t*3)-punch*.3,q[1]);G0.rotation.set(punch*.22,Math.PI/4+(1-up)*5,.05*Math.sin(t*2.3),'YXZ');if(near&&Math.random()<dt*22)bwPuff(q[0]+rnd(-.6,.6),rnd(1.4,2.6),q[1]+rnd(-.6,.6),rnd(.25,.5),0x9fe6ee,rnd(-1,1),1.2,rnd(-1,1),.7)}}
/* ---- a sinkhole: round and down, then out of the next one ---- */
function snSink(u,i,net){
  const[ax,az]=SN_PITS[i],[bx,bz]=SN_PITS[(i+1)%3],[x,z]=BR_MAP.pads[i+4].to[0],x0=u.x,z0=u.z,yaw=u.face;let over=false;if(brNear(ax,az))sfx('gulp');
  brJump(u,{x,z,len:1.55,h:3,net,rest:1.2,dust:0xf3dcae,s:k=>k<.5?0:(k-.5)*2,y:k=>{if(k<.42)return-3.6*(k/.42)*(k/.42);if(k<.5)return-3.6;const q=(k-.5)*2;return-3.6*(1-q)*(1-q)+4*2.6*q*(1-q)},
    fly(u,k){const h=u.hop;if(k<.46){const q=Math.min(1,k*4);h.x0=x0+(ax-x0)*q;h.z0=z0+(az-z0)*q;if(brNear(ax,az)&&Math.random()<.4){const a=k*30;bwPuff(ax+Math.cos(a)*1.7,.2,az+Math.sin(a)*1.7,rnd(.25,.45),0xf3d3a0,-Math.cos(a)*2,.8,-Math.sin(a)*2,.5)}}
      if(k>=.46&&!over){over=true;h.x0=bx;h.z0=bz;if(!net){u.x=bx;u.z=bz}if(u===P){camT.set(bx,0,bz);BR.look.x=BR.look.z=0;$('flash').animate([{opacity:.5},{opacity:0}],{duration:360})}if(brNear(bx,bz)){sfx('whump');bwBurst(bx,.3,bz,14,.6,0xf3d3a0,3.4,4.4,.9)}}
      u.pose=Object.assign(u.pose||{},{x:u.x,y:1.05+u.hopY,z:u.z,pitch:0,yaw:yaw+(k<.5?k*25.13:0),s:1,arms:k<.5?-2.8:-1.2})}})}
/* ---- the whirlwind: wind ribbons + swept-up spin ---- */
const snDevil=t=>{const a=t*.2,r=16+3.2*Math.sin(t*.31);return[Math.cos(a)*r,Math.sin(a)*r]};
function snSweep(u,dx,dz,tx,tz,net=false){
  if(!u||u.hop||(!net&&u.net))return;
  if(tx==null){const a=Math.random()*6.283,d=9.5;tx=u.x+Math.sin(a)*d;tz=u.z+Math.cos(a)*d;for(let i=0;i<24;i++){const b=a+(i%2?1:-1)*Math.ceil(i/2)*.26,q=d*(1-.02*i),cx=dx+Math.sin(b)*q,cz=dz+Math.cos(b)*q;if(Math.max(Math.abs(cx),Math.abs(cz))<37&&!brBad(cx,cz,.7)){tx=cx;tz=cz;break}}}
  if(!net)bwSay('w',bwId(u),+dx.toFixed(1),+dz.toFixed(1),+tx.toFixed(1),+tz.toFixed(1));
  const yaw0=u.face||0;
  brJump(u,{x:tx,z:tz,len:1.35,h:5.2,net,rest:.8,dust:0xf3dcae,
    s:k=>k<.48?0:(k-.48)/.52,
    y:k=>k<.48?Math.sin(k/.48*Math.PI*.5)*4.4:4.4*(1-((k-.48)/.52)*((k-.48)/.52)),
    fly(u,k){const h=u.hop;
      if(k<.48){const p=k/.48,ang=p*Math.PI*5.2,rad=1.35*(1-p*.65),cx=SN.devil.position.x,cz=SN.devil.position.z;h.x0=cx+Math.cos(ang)*rad;h.z0=cz+Math.sin(ang)*rad;if(!net){u.x=h.x0;u.z=h.z0}if(brNear(u.x,u.z)&&Math.random()<.55)trail(u.x+rnd(-.4,.4),1+u.hopY,u.z+rnd(-.4,.4),'gold',.45,.9)}
      else{h.x0=SN.devil.position.x;h.z0=SN.devil.position.z}
      const spin=k<.48?k*32:.48*32+(k-.48)*14,tilt=k<.48?.48:Math.max(0,.48*(1-(k-.48)/.52));
      u.pose=Object.assign(u.pose||{},{x:u.x,y:1.05+u.hopY,z:u.z,pitch:tilt,yaw:yaw0+spin,s:1,arms:k<.48?-2.9:-1.6})}});
  if(brNear(u.x,u.z)){sfx('nova');ringFx(dx,dz,0xffe2a8,.6,3,.4,.8)}}
const SN_RUG={l:SN.rugs,say:'r',bye:'q',ctrl:true,T:6,v0:5,max:15,acc:30,turn:7.5,seat:.18,
  on(s,u){sfx('nova');ringFx(u.x,u.z,0xffd875,.5,2.4,.4,.85);bwBurst(u.x,.6,u.z,8,.38,0xffd875,3,1.4,.6)},
  off(s){sfx('whump');bwBurst(s.x,.8,s.z,10,.48,0xffd875,3.5,1.8,.7)},
  hit:null,
  step(s,u,dt,near){if(near&&Math.random()<dt*24)trail(u.x+rnd(-.6,.6),.4+(u.hopY||0),u.z+rnd(-.6,.6),'gold',.45,.9);s.pitch=.05*Math.sin(G.time*7);return 1.15+.14*Math.sin(G.time*5)},
  idle(s){if(s.u)return;s.pitch=.04*Math.sin(G.time*2.3+s.hx);return .62+.1*Math.sin(G.time*2+s.hx)}};
function snTick(dt){
  const t=bwClock(SN,dt);BR_MAP.danger=[];brPads();brJumps(dt);rides(SN_RUG,dt);snWorm(dt);snLamp(dt);SN.pitM.uniforms.t.value=t;for(const p of BR_MAP.pads)if(p.cd>0)p.cd-=dt;
  const[dx,dz]=snDevil(t);if(bwLive())for(const u of bwAll())if(!u.net&&!u.hop&&G.time>(u.hopT||0)+1.2&&Math.hypot(u.x-dx,u.z-dz)<1.85&&!bwRolls(u)&&!bwBusy(u))snSweep(u,dx,dz);
  SN.devil.position.set(dx,.05,dz);SN.devilM.uniforms.t.value=t;SN.devilR.rotation.y=t*5.4;SN.devilR.position.set(Math.sin(t*3)*.18,0,Math.cos(t*2.6)*.18);
  for(const m of SN.devilP.children){const d=m.userData,a=d.a+t*4.2,r=1.1+.45*Math.sin(t*3+d.a);m.position.set(Math.cos(a)*r,.32+.12*Math.sin(t*6+d.a),Math.sin(a)*r);m.rotation.set(t*2,a,t);m.scale.setScalar(d.s*(.85+.2*Math.sin(t*5+d.a)))}
  if(brNear(dx,dz)&&Math.random()<dt*9)trail(dx+rnd(-1,1),.2,dz+rnd(-1,1),'gold',.4,1);
  SN.gem.rotation.y=t*.8;SN.gem.position.y=1.95+.14*Math.sin(t*1.7);SN.astro.rotation.y=t*.5;SN.astro.rotation.x=.25*Math.sin(t*.6);
  const[fg,l]=SN.dust,p=fg.attributes.position;for(let i=0;i<l.length;i++){const q=l[i];p.setXYZ(i,camT.x+((q[0]+t*2.6-camT.x)%40+60)%40-20,q[1]+.4*Math.sin(t+q[3]),camT.z+((q[2]+t*.7+Math.sin(t*.8+q[3])-camT.z)%40+60)%40-20)}p.needsUpdate=true}
BR_MAPS.sands={id:'sands',name:'the sleeping sands',at:'walk softly',ground:true,build:snBuild,tick:snTick,garden:{x:24,z:24},pests:['scarab','cactus','mummy'],lists:null,g:null,mask:null,water:null,danger:null,
  pads:[...SN_PITS.map(([x,z],i)=>{const[a,b]=SN_PITS[(i+1)%3],L=Math.hypot(a,b);return{x,z,r:1.5,to:[[a-a/L*3.6,b-b/L*3.6]],at:0,cd:0}})],
  toys(){return SN.signs||(SN.signs=[...SN.rugs.map(s=>({x:s.hx,z:s.hz,y:2.5,name:'flying carpet',get on(){return!s.u&&!(s.wait>0)}})),...BR_MAP.pads.map(p=>({x:p.x,z:p.z,y:1.5,name:'sinkhole',get on(){return!(p.cd>0)}})),...SN_LAMPS.map(([x,z],i)=>({x,z,y:2.9,name:'magic lamp: stay to rub it',get on(){const L=SN.lamp;return L.at===i&&!(L.wait>0)&&L.t<0}}))])},
  /* the lamp on the little map */
  mark(c){const L=SN.lamp;if(L.wait>0||L.t>=0)return;const[x,z]=SN_LAMPS[L.at],r=3+.5*Math.sin(G.time*5);c.fillStyle='#ffd66b';c.strokeStyle='#1c1315';c.lineWidth=1;c.beginPath();c.moveTo(x-r,z-r);c.lineTo(x+r,z-r);c.lineTo(x+r,z+r);c.lineTo(x-r,z+r);c.closePath();c.fill();c.stroke()},
  /* a rival with nobody after it goes for the lamp when it is close, and stays until it is done */
  short(u,x,z){const L=SN.lamp;if(u.foe||u.hop||L.wait>0||L.t>=0||L.who&&L.who!==u&&L.rub>.2)return rideWant(SN_RUG,u,x,z);const[a,b]=SN_LAMPS[L.at],d=Math.hypot(a-u.x,b-u.z);return d<15&&(d<1.6||brWalk(u.x,u.z,a,b,.5))?{x:a+Math.sin(bwId(u).length)*.6,z:b+.9}:rideWant(SN_RUG,u,x,z)},
  throw(u,i,k,net){const p=BR_MAP.pads[i];p.cd=1.4;snSink(u,i,net)},
  reset(){bwReset();SN.t=0;SN.signs=null;Object.assign(SN.lamp,{at:0,rub:0,who:null,wait:6,t:-1,u:null});Object.assign(SN.worm,{st:0,t:0,gap:7,u:null});SN.rugs.forEach(rideHome)},
  hear(m){if(bwHear(SN,m))return;const[k,...a]=m;if(k==='r')rideOn(SN_RUG,a[0],bwGet(a[1]),a[2]);if(k==='q')rideOff(SN_RUG,a[0],false);if(k==='w'){const u=bwGet(a[0]);if(u&&u!==P)snSweep(u,a[1],a[2],a[3],a[4],true)}if(k==='h'||k==='n'||k==='m')snDo(k,...a);if(k==='l')snFree(a[0],a[1])}};
