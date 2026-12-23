'use strict';
/* ================= big shapes (Charlie picked B, 2026-12-23) =================
   One oversized feature each: Kael a crest and cape, Wren a wide hat and scarf, Sol a sun halo and a big banner.
   Cleaned up the same day: nothing pokes through cloth, and arms and legs stay readable.
   Called from dressKnight / dressScout / buildDuskWarden, so every place a hero is drawn gets it.
   The capes and scarves animate themselves as they are drawn (no game loop needs to know), and stay out of the rivals' merged mesh (userData.live). */
const HL_INK=new Map(),hlInk=mt=>{let m=HL_INK.get(mt);if(!m){m=mt.clone();m.side=THREE.DoubleSide;HL_INK.set(mt,m)}return m};
const hlM=(a,b,s=.9)=>stampM(gemMat(a,b,s));
let HL_G=null;const hlGeo=()=>HL_G||(HL_G={spike:gemGeo([[0,0],[.5,.04],[.3,.5],[0,1]],5),feather:gemGeo([[0,0],[.3,.12],[.5,.5],[.36,.82],[0,1]],4),brim:gemGeo([[.5,0],[1.02,.08],[1.0,.14],[.5,.14]],10)});
function hlPut(list,par,geo,mt,p=[0,0,0],r=[0,0,0],s=[1,1,1],ink=.08){
  const o=new THREE.Mesh(geo,mt);o.position.set(...p);o.rotation.set(...r);o.scale.set(...s);o.castShadow=true;par.add(o);list.push(o);if(ink)addHull(o,ink,OL_BLACK,1,true);return o}
const hlGroup=(par,p=[0,0,0],r=[0,0,0])=>{const g=new THREE.Group();g.position.set(...p);g.rotation.set(...r);par.add(g);return g};
/* runs fn(seconds, dt, running 0..1) whenever this mesh is about to be drawn; running is read off how fast it really moves */
function hlLive(mesh,fn){
  const at=new THREE.Vector3(),was=new THREE.Vector3();let last=0,run=0;
  mesh.userData.live=true;
  mesh.onBeforeRender=()=>{const now=performance.now();if(now-last<4)return;const dt=Math.min(.05,(now-last)/1000);at.setFromMatrixPosition(mesh.matrixWorld);
    const v=last&&now-last<200?at.distanceTo(was)/((now-last)/1000):0;was.copy(at);last=now;run+=((v>1.5&&v<40?1:0)-run)*(1-Math.exp(-6*dt));fn(now/1000,dt,run)};
  fn(0,0,0)}
/* how far the back sticks out at each height (spine space): cloth is never allowed closer than this, so armour cannot poke through it */
const HL_BACK=[[-.7,.5],[-.05,.53],[.35,.56],[.7,.66],[.9,.52],[1.05,.36]];
function hlBack(x,y,pad){let r=HL_BACK[0][1];for(let i=1;i<HL_BACK.length;i++){const[a,p]=HL_BACK[i-1],[b,q]=HL_BACK[i];if(y>=a)r=p+(q-p)*Math.min(1,(y-a)/(b-a))}
  r+=pad;const u=Math.min(1,Math.abs(x)/(r*1.25));return r*Math.sqrt(1-u*u*.8)}
/* a fist at the end of the forearm and a joint in the elbow: the arm reads as one arm, not loose beads */
function hlArm(list,arm,skin,hand=skin){
  const e=arm.userData.lower,L=arm.userData.lowerLen;
  hlPut(list,e,gemGeo([[0,0],[.12,.05],[.13,.15],[0,.2]],6),skin,[0,-.09,0],[0,0,0],[1,1,1],0);
  hlPut(list,e,gemGeo([[0,0],[.13,.06],[.15,.16],[.09,.24],[0,.26]],6),hand,[0,-L-.14,0])}
/* a strip of cloth that waves and streams back; a second, slightly bigger copy draws its outline */
function hlCloth(list,par,{at,w0,w1,len,rows=7,cols=4,mat,wave=.12,back=.18,lift=1.05,cut=()=>0,speed=4,side=0,ink=.075,off=.1,calm}){
  const mk=(m,pad)=>{const g=new THREE.BufferGeometry(),n=rows*cols*6;g.setAttribute('position',new THREE.BufferAttribute(new Float32Array(n*3),3));
    const f=new Float32Array(n);for(let i=0;i<n;i++)f[i]=Math.floor(i/3);g.setAttribute('fid',new THREE.BufferAttribute(f,1));
    const o=new THREE.Mesh(g,m);o.position.set(...at);o.frustumCulled=false;o.castShadow=!pad;o.userData.noHull=o.userData.live=true;if(pad){o.renderOrder=3;o.userData.clothInk=true}par.add(o);list.push(o);return{o,g,pad}};
  const L=[mk(mat,0),mk(hlInk(OL_BLACK),ink)];
  const draw=(t,dt,k)=>{const still=calm&&calm();if(still)k=0;for(const{g,pad}of L){const P=[],p=g.attributes.position.array;
    for(let c=0;c<=cols;c++){const u=c/cols*2-1,col=[],extra=1+cut(u);let y=pad,z=0;
      for(let r=0;r<=rows;r++){const q=r/rows,w=(w0+(w1-w0)*q)/2+pad;
        if(r){const th=back+k*lift*(.55+.45*q)+Math.sin(t*speed*(1+k*.9)-r*.85+side)*(still?.25:1)*wave*(.4+q)*(1+k*.6),st=(len*extra+pad*2)/rows;y-=Math.cos(th)*st;z-=Math.sin(th)*st}
        const x=u*w+Math.sin(t*speed*.7-r*.6+side)*wave*q*.5;col.push([x,y,Math.min(z+Math.cos(u*4.5+t*speed*.5)*.05*q,-hlBack(x+at[0],y+at[1],off)-at[2])])}
      P.push(col)}
    let i=0;const v=a=>{p[i++]=a[0];p[i++]=a[1];p[i++]=a[2]};
    for(let c=0;c<cols;c++)for(let r=0;r<rows;r++){const a=P[c][r],b=P[c+1][r],d=P[c][r+1],e=P[c+1][r+1];if((c+r)%2){v(a);v(d);v(b);v(b);v(d);v(e)}else{v(a);v(d);v(e);v(a);v(e);v(b)}}
    g.attributes.position.needsUpdate=true}};
  hlLive(L[0].o,draw)}

/* ---- kael: a short crest, a cape between the shoulders, and arms you can follow from shoulder to fist ---- */
function hlKnight(h,list){
  const{neck,spine,arms}=h.parts,pl=hlM('#ff5c86','#96133c'),crest=hlGroup(neck,[0,.9,-.1]),feathers=[];
  for(const[y,z,ht,rx]of[[.93,.2,.26,.45],[.98,.02,.36,.05],[.93,-.18,.4,-.45],[.8,-.36,.36,-.95]])
    feathers.push(hlPut(list,crest,hlGeo().feather,pl,[0,y-.95,z+.1],[rx,0,0],[.17,ht,.38],.07));
  hlCloth(list,spine,{at:[0,.9,-.46],w0:.78,w1:1.36,len:.98,rows:5,off:.13,lift:.8,mat:hlM('#ff4f7d','#8c1038',.15),cut:u=>.08*Math.cos(u*6),calm:()=>h.sheathed&&h.sheathed()});
  const st=hlM('#e3eaff','#4f5b95'),go=hlM('#ffad5e','#a43818',1),skin=hlM('#f9a8d4','#a3245c',.6);
  for(const a of arms){const e=a.userData.lower,L=a.userData.lowerLen;hlArm(list,a,skin);
    hlPut(list,e,gemGeo([[0,0],[.15,.01],[.2,.17],[.19,.22],[0,.23]],7),st,[0,-L+.02,0]); /* gauntlet, flared at the elbow */
    hlPut(list,e,gemGeo([[.19,0],[.225,.03],[.22,.06],[.18,.08]],7),go,[0,-L+.2,0],[0,0,0],[1,1,1],0)}
  hlLive(feathers[0],(t,dt,run)=>crest.rotation.x=-run*.12+Math.sin(t*5)*.03)}

/* ---- wren: a wide brim, one huge feather, a split scarf that hangs beside the quiver ---- */
function hlScout(h,list){
  const{neck,spine,arms}=h.parts,fe=hlM('#ff7a96','#a81e44'),fg=hlM('#ffe04a','#c47a00',1.1),sc=hlM('#ff7a96','#9b1b3c',.15);
  hlPut(list,neck,hlGeo().brim,hlM('#2fbf6a','#0f4a28'),[0,.3,-.02],[-.1,0,0]);
  const plume=hlGroup(neck,[.47,.58,-.08]),f=[[.5,.62,-.05,1.55,-.55,-.62,fe],[.5,.56,.14,1.05,-.1,-.95,fg],[.44,.6,-.24,1.15,-1.0,-.4,fg]]
    .map(([x,y,z,ht,rx,rz,m])=>hlPut(list,plume,hlGeo().feather,m,[x-.47,y-.58,z+.08],[rx,0,rz],[.4,ht,.2]));
  for(const[x,len,sd]of[[.16,1.2,-1],[.4,1.0,1]])hlCloth(list,spine,{at:[x,.96,-.5],w0:.2,w1:.34,len,rows:6,cols:1,mat:sc,wave:.12,back:.35,lift:.8,side:sd,off:.2,cut:u=>.08*u*sd,calm:()=>h.sheathed&&h.sheathed()});
  const skin=hlM('#4fd6ea','#075870',.6),le=hlM('#9c6b3a','#3d2412',.4);
  for(const a of arms){hlArm(list,a,skin);hlPut(list,a.userData.lower,gemGeo([[0,0],[.15,.01],[.19,.17],[.17,.22],[0,.23]],7),le,[0,-a.userData.lowerLen+.02,0])} /* bracers sit on the forearm and bend with it */
  hlLive(f[0],(t,dt,run)=>plume.rotation.set(-run*.3+Math.sin(t*4)*.06,0,Math.sin(t*3)*.04))}

/* ---- sol: a sun halo standing clear of the shoulders, one cape, and a bigger banner with an inked edge ---- */
function hlWarden(h,list,pennant){
  const{neck,spine,elbows}=h.parts,R=.74,g=hlGroup(neck,[0,.68,-.62],[-.2,0,0]),m=hlM('#f0c987','#a3742c',1.1),m2=hlM('#d2b6ff','#5e3c96',1.1);
  const torus=hlPut(list,g,new THREE.TorusGeometry(R,.07,4,20),m,[0,0,0],[0,0,0],[1,1,1],.07);
  for(let i=0;i<9;i++){const a=(-30+i*30)/180*Math.PI,l=i%2?.4:.24;hlPut(list,g,hlGeo().spike,i%2?m:m2,[Math.cos(a)*(R+.05),Math.sin(a)*(R+.05),0],[0,0,a-Math.PI/2],[.19,l,.12],.06)} /* rays only above the shoulders */
  hlCloth(list,spine,{at:[0,.88,-.48],w0:.8,w1:1.3,len:1.0,rows:5,off:.13,lift:.8,mat:hlM('#8a5cc0','#3a1f66',.15),cut:u=>-.08*Math.abs(u)});
  const skin=hlM('#c4b5fd','#5b3bc4',.6);
  for(const e of elbows)hlPut(list,e,gemGeo([[0,0],[.13,.06],[.15,.16],[.09,.24],[0,.26]],6),skin,[0,-.44,0]);
  const flag=pennant.children[0],geo=flag.geometry;geo.computeBoundingBox();const c=geo.boundingBox.getCenter(new THREE.Vector3()),edge=new THREE.Mesh(geo,hlInk(OL_BLACK));
  edge.scale.set(1.17,1.32,1);edge.position.set(-c.x*.17,-c.y*.32,0);edge.renderOrder=3;edge.userData.clothInk=true;pennant.add(edge);pennant.scale.set(1.55,1.55,1.3);
  hlLive(torus,t=>{g.rotation.z=Math.sin(t*1.1)*.07;g.position.y=.68+Math.sin(t*2)*.02})}
