'use strict';
/* ================= big shapes (Charlie picked B, 2026-12-23) =================
   One oversized feature each: Kael a crest and cape, Wren a wide hat and scarf, Sol a sun halo and a big banner.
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
/* a strip of cloth that waves and streams back; a second, slightly bigger copy draws its outline */
function hlCloth(list,par,{at,w0,w1,len,rows=7,cols=4,mat,wave=.12,back=.18,lift=1.05,cut=()=>0,speed=4,side=0,ink=.075}){
  const mk=(m,pad)=>{const g=new THREE.BufferGeometry(),n=rows*cols*6;g.setAttribute('position',new THREE.BufferAttribute(new Float32Array(n*3),3));
    const f=new Float32Array(n);for(let i=0;i<n;i++)f[i]=Math.floor(i/3);g.setAttribute('fid',new THREE.BufferAttribute(f,1));
    const o=new THREE.Mesh(g,m);o.position.set(...at);o.frustumCulled=false;o.castShadow=!pad;o.userData.noHull=o.userData.live=true;if(pad){o.renderOrder=3;o.userData.clothInk=true}par.add(o);list.push(o);return{o,g,pad}};
  const L=[mk(mat,0),mk(hlInk(OL_BLACK),ink)];
  const draw=(t,dt,k)=>{for(const{g,pad}of L){const P=[],p=g.attributes.position.array;
    for(let c=0;c<=cols;c++){const u=c/cols*2-1,col=[],extra=1+cut(u);let y=pad,z=0;
      for(let r=0;r<=rows;r++){const q=r/rows,w=(w0+(w1-w0)*q)/2+pad;
        if(r){const th=back+k*lift*(.55+.45*q)+Math.sin(t*speed*(1+k*.9)-r*.85+side)*wave*(.4+q)*(1+k*.6),st=(len*extra+pad*2)/rows;y-=Math.cos(th)*st;z-=Math.sin(th)*st}
        col.push([u*w+Math.sin(t*speed*.7-r*.6+side)*wave*q*.5,y,z+Math.cos(u*4.5+t*speed*.5)*.05*q+Math.abs(u)*.06])}
      P.push(col)}
    let i=0;const v=a=>{p[i++]=a[0];p[i++]=a[1];p[i++]=a[2]};
    for(let c=0;c<cols;c++)for(let r=0;r<rows;r++){const a=P[c][r],b=P[c+1][r],d=P[c][r+1],e=P[c+1][r+1];if((c+r)%2){v(a);v(d);v(b);v(b);v(d);v(e)}else{v(a);v(d);v(e);v(a);v(e);v(b)}}
    g.attributes.position.needsUpdate=true}};
  hlLive(L[0].o,draw)}

/* ---- kael: a tall crest sweeping back over the helm, and a cape ---- */
function hlKnight(h,list){
  const{neck,spine}=h.parts,pl=hlM('#ff5c86','#96133c'),crest=hlGroup(neck,[0,.9,-.1]),feathers=[];
  for(const[y,z,ht,rx]of[[.98,.3,.55,.5],[1.06,.08,.85,.1],[1.02,-.16,1.0,-.4],[.88,-.4,.95,-.85],[.66,-.56,.8,-1.3]])
    feathers.push(hlPut(list,crest,hlGeo().feather,pl,[0,y-1.02,z+.1],[rx,0,0],[.26,ht,.62]));
  hlCloth(list,spine,{at:[0,.94,-.5],w0:1.05,w1:2.2,len:1.2,mat:hlM('#ff4f7d','#8c1038',.5),cut:u=>.1*Math.cos(u*6)});
  hlLive(feathers[0],(t,dt,run)=>crest.rotation.x=-run*.25+Math.sin(t*5)*.05)}

/* ---- wren: a wide brim, one huge feather, a long split scarf ---- */
function hlScout(h,list){
  const{neck,spine}=h.parts,fe=hlM('#ff7a96','#a81e44'),fg=hlM('#ffe04a','#c47a00',1.1),sc=hlM('#ff7a96','#9b1b3c',.5);
  hlPut(list,neck,hlGeo().brim,hlM('#2fbf6a','#0f4a28'),[0,.3,-.02],[-.1,0,0]);
  const plume=hlGroup(neck,[.47,.58,-.08]),f=[[.5,.62,-.05,1.55,-.55,-.62,fe],[.5,.56,.14,1.05,-.1,-.95,fg],[.44,.6,-.24,1.15,-1.0,-.4,fg]]
    .map(([x,y,z,ht,rx,rz,m])=>hlPut(list,plume,hlGeo().feather,m,[x-.47,y-.58,z+.08],[rx,0,rz],[.4,ht,.2]));
  for(const s of[-1,1])hlCloth(list,spine,{at:[s*.22,1.02,-.46],w0:.26,w1:.46,len:1.55,rows:8,cols:2,mat:sc,wave:.2,back:.55,lift:.9,side:s,cut:u=>.08*u*s});
  hlLive(f[0],(t,dt,run)=>plume.rotation.set(-run*.3+Math.sin(t*4)*.06,0,Math.sin(t*3)*.04))}

/* ---- sol: a turning sun halo behind the head, a cape, and a bigger banner with an inked edge ---- */
function hlWarden(h,list,pennant){
  const{neck,spine}=h.parts,R=.86,g=hlGroup(neck,[0,.52,-.42],[-.42,0,0]),r=hlGroup(g),m=hlM('#f0c987','#a3742c',1.1),m2=hlM('#d2b6ff','#5e3c96',1.1);
  const torus=hlPut(list,g,new THREE.TorusGeometry(R,.075,4,20),m,[0,0,0],[0,0,0],[1,1,1],.07);
  for(let i=0;i<12;i++){const a=i/12*Math.PI*2,l=i%2?.26:.46;hlPut(list,r,hlGeo().spike,i%2?m2:m,[Math.cos(a)*(R+.06),Math.sin(a)*(R+.06),0],[0,0,a-Math.PI/2],[.2,l,.12],.06)}
  hlCloth(list,spine,{at:[0,.9,-.46],w0:1.0,w1:1.6,len:1.18,mat:hlM('#8a5cc0','#3a1f66',.5),cut:u=>-.1*Math.abs(u)});
  const flag=pennant.children[0],geo=flag.geometry;geo.computeBoundingBox();const c=geo.boundingBox.getCenter(new THREE.Vector3()),edge=new THREE.Mesh(geo,hlInk(OL_BLACK));
  edge.scale.set(1.17,1.32,1);edge.position.set(-c.x*.17,-c.y*.32,0);edge.renderOrder=3;edge.userData.clothInk=true;pennant.add(edge);pennant.scale.set(1.55,1.55,1.3);
  hlLive(torus,t=>{r.rotation.z=t*.35;g.position.y=.52+Math.sin(t*2)*.03});
  return{halo:g,edge}}
