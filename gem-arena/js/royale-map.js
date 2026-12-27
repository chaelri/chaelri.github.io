'use strict';
/* ================= royale: the courtyard, the bushes and the zone =================
   The map is the meadow plus the Facet Academy: same grass, trees, stone and gem shading as the rest of the game, all of it lit.
   Stone blocks you. Bushes do not: step into one and rivals lose sight of you (rules in royale-bots.js, brHid).
   The zone tint and ring are drawn inside the map's own materials, so nothing pokes through grass or z-fights with the floor. */
const BR_ARENA=40,BR_START_R=66,BR_FADE=6,BR_MASK=BR_ARENA+2;

const BRU={
  uBrF:{value:null}, /* the wood's water: how far every point is from it (js/royale-forest.js) */
  uBrOn:{value:0},uBrM:{value:null},uBrS:{value:new THREE.Vector3(0,0,99)},uBrN:{value:new THREE.Vector3(0,0,0)},uBrT:{value:0},uBrH:{value:new THREE.Vector4()},
  uBrI:{value:new THREE.Vector4()},uBrJ:{value:new THREE.Vector4(1,1,1,0)},uBrK:{value:0}, /* the room you are in: rectangle, light colour + strength, corner radius */
  uBrL:{value:[...Array(6)].map(()=>new THREE.Vector4())},uBrC:{value:[...Array(6)].map(()=>new THREE.Vector3())}, /* light pools (js/royale-light.js): x, z, 1/r2 and colour */
  uBrB:{value:[...Array(BR_FADE)].map(()=>new THREE.Vector3())}, /* heroes you can see inside a bush: x, z, how wide the leaves thin out */
};
const BR_GLSL=`
uniform float uBrOn,uBrT;uniform float uBrK;uniform vec4 uBrH,uBrI,uBrJ;uniform vec3 uBrS,uBrN,uBrB[${BR_FADE}];uniform vec4 uBrL[6];uniform vec3 uBrC[6];uniform sampler2D uBrM;varying vec3 brW;float brA=1.;
float brB2(vec2 a){a=floor(a);return fract(a.x/2.+a.y*a.y*.75);}
float brDither(vec2 a){return brB2(.5*a)*.25+brB2(a);}
/* soft ceiling: big sunlit faces stay under the bloom threshold, so buildings look lit, not glowing */
vec3 brSoft(vec3 c){float m=max(max(c.r,c.g),max(c.b,.001)),o=max(m-.62,0.);return c*((min(m,.62)+o/(1.+o*2.8))/m);}
vec3 brShade(vec3 c,float ground){
  if(uBrOn<.5)return c;
  vec2 p=brW.xz;
  if(uBrJ.w>.002){vec2 r=abs(p-uBrI.xy)-uBrI.zw+uBrK;float d=length(max(r,vec2(0.)))+min(max(r.x,r.y),0.)-uBrK;c*=mix(vec3(1.),mix(uBrJ.rgb,vec3(.46,.44,.58),smoothstep(0.,.5,d)),uBrJ.w);}
  c=mix(vec3(dot(c,vec3(.3,.59,.11))),c,.78);c=brSoft(c); /* the world is a little greyer than the heroes, so your eye goes to them */
  vec3 gl=vec3(0.);for(int i=0;i<6;i++){vec2 q=p-uBrL[i].xy;float a=max(0.,1.-dot(q,q)*uBrL[i].z);gl+=uBrC[i]*a*a*uBrL[i].w;}
  gl=gl/(1.+.55*max(gl.r,max(gl.g,gl.b)));c+=(c*.8+.035)*gl*(1.-.55*smoothstep(.45,.95,max(c.r,max(c.g,c.b))));
  float ds=distance(p,uBrS.xy),out_=smoothstep(uBrS.z-.05,uBrS.z+.35,ds);
  vec2 q=vec2(p.x+p.y,p.x-p.y)*.42;q.x+=uBrT*.25;
  float facet=smoothstep(.93,1.,max(abs(fract(q.x)*2.-1.),abs(fract(q.y)*2.-1.)));
  c=mix(c,c*vec3(1.1,.42,.5)+vec3(.10,.0,.035)+vec3(.30,.04,.11)*facet,out_*.8);
  c+=vec3(1.5,.22,.45)*(1.-smoothstep(.0,.22,abs(ds-uBrS.z)));
  if(uBrN.z>.5&&ground>.5){vec2 n=p-uBrN.xy;float dash=step(.45,fract(atan(n.y,n.x)*uBrN.z*.32-uBrT*.3));
    c=mix(c,vec3(1.,.84,.45),(1.-smoothstep(.07,.17,abs(length(n)-uBrN.z)))*dash*.9);}
  return c;
}
`;
/* kind: 'floor' (stone paths painted on the meadow), 'grass' (blades cut away on paths), 'wall' (see-through in front of the hero), 'bush' (leaves thin out around heroes inside), 'far' */
function brPatch(mat,kind){
  if(mat.userData.br)return mat;mat.userData.br=true;
  const prev=mat.onBeforeCompile,gem=mat.isShaderMaterial,lit=gem&&(kind==='wall'||kind==='roof');if(lit){mat.uniforms={...mat.uniforms,...THREE.UniformsUtils.clone(THREE.UniformsLib.lights)};mat.lights=true}
  if(kind==='wall'||kind==='roof'||kind==='bush')mat.alphaToCoverage=true;const key='br-'+kind+(kind==='land'?mat.userData.land.id:'')+(gem?'-g':'')+(lit?'l':'')+mat.type+prev.toString().length;
  mat.onBeforeCompile=(s,r)=>{
    prev.call(mat,s,r);Object.assign(s.uniforms,BRU);
    const end=(src,add)=>{const i=src.lastIndexOf('}');return src.slice(0,i)+add+'}'};
    let v='varying vec3 brW;\n'+(kind==='grass'?'uniform float uBrOn;uniform sampler2D uBrM;\n':'')+s.vertexShader;
    if(kind==='grass')v=v.replace('float h=max(wpos.y-root.y,0.);',
      `if(uBrOn>.5&&max(abs(root.x),abs(root.z))<${BR_ARENA+1.5}){vec4 mk=texture2D(uBrM,(root.xz+${BR_MASK}.)/${BR_MASK*2}.);if(max(mk.r,mk.g)>.3)wpos.xyz=root;else wpos.xyz=mix(root,wpos.xyz,vec3(.9,.55,.9));}
       float h=max(wpos.y-root.y,0.);`);
    s.vertexShader=end(v,gem?'brW=(modelMatrix*vec4(position,1.)).xyz;':`
      vec4 brQ=vec4(transformed,1.);
      #ifdef USE_INSTANCING
      brQ=instanceMatrix*brQ;
      #endif
      brW=(modelMatrix*brQ).xyz;`);
    let f=BR_GLSL+s.fragmentShader;
    if(gem&&lit){ /* gem-shaded stone knows nothing of shadows: teach it the scene's own */
      s.vertexShader='#include <common>\n#include <shadowmap_pars_vertex>\n'+end(s.vertexShader,'vec3 transformedNormal=normalMatrix*normal;vec4 worldPosition=vec4(brW,1.);\n#include <shadowmap_vertex>\n');
      f='#include <common>\n#include <packing>\n#include <lights_pars_begin>\n#include <shadowmap_pars_fragment>\n#include <shadowmask_pars_fragment>\n'+f.replace(/c=mix\(c,uFC,uFlash\);/,'c*=mix(vec3(.6,.62,.8),vec3(1.04),getShadowMask());')}
    if(kind==='floor')f=f.replace('#include <color_fragment>',`#include <color_fragment>
      if(uBrOn>.5&&max(abs(brW.x),abs(brW.z))<${BR_MASK}.){
        vec4 mq=texture2D(uBrM,(brW.xz+${BR_MASK}.)/${BR_MASK*2}.);float mk=mq.r;
        vec2 g=brW.xz/2.3;g.x+=.5*mod(floor(g.y),2.);vec2 cell=floor(g),fr=fract(g);
        float h1=fract(sin(dot(cell,vec2(12.9,78.2)))*43758.5),edge=min(min(fr.x,1.-fr.x),min(fr.y,1.-fr.y));
        vec3 stone=mix(vec3(.60,.55,.46),vec3(.66,.61,.51),h1)*mix(.86,1.,smoothstep(.015,.05,edge));
        diffuseColor.rgb=mix(diffuseColor.rgb,stone,smoothstep(.35,.6,mk+(h1-.5)*.18));
        diffuseColor.rgb*=mix(vec3(1.),vec3(.5,.52,.62),mq.b*.9);
      }`);
    if(kind==='soil')f=f.replace('#include <color_fragment>',`#include <color_fragment>
      if(max(abs(brW.x),abs(brW.z))<${BR_MASK}.){ /* trodden earth, wet banks, and a dark lip where the ground breaks off */
        vec4 mq=texture2D(uBrM,(brW.xz+${BR_MASK}.)/${BR_MASK*2}.);vec2 g=brW.xz*.62,cell=floor(g*vec2(1.,1.)),fr=fract(g);
        float h1=fract(sin(dot(cell,vec2(12.9,78.2)))*43758.5),h2=fract(h1*37.3),peb=1.-smoothstep(.13+.10*h1,.16+.10*h1,distance(fr*vec2(1.,1.15),vec2(.3+.4*h1,.3+.4*h2)));
        float mk=smoothstep(.42,.5,mq.r+(sin(brW.x*2.7+sin(brW.z*1.9))+sin(brW.z*3.1))*.035);
        diffuseColor.rgb=mix(diffuseColor.rgb,mix(vec3(.66,.55,.43),vec3(.76,.66,.52),peb*step(.35,h2)),mk);
        diffuseColor.rgb*=mix(vec3(1.),vec3(.42,.5,.62),mq.b*.85);
        float dr=(.5-texture2D(uBrF,(brW.xz+42.)/84.).r)*8.+.04*sin(brW.x*5.+brW.z*3.);diffuseColor.rgb=mix(diffuseColor.rgb,mix(vec3(.40,.34,.35),vec3(.17,.19,.27),smoothstep(.02,.5,dr)),smoothstep(-.14,-.10,dr));
        diffuseColor.rgb*=1.-.6*smoothstep(-.20,-.16,dr)*(1.-smoothstep(-.12,-.08,dr));
      }`);
    if(kind==='soil')f='uniform sampler2D uBrF;\n'+f;
    if(kind==='land')f=BW_GLSL+f.replace('#include <color_fragment>',`#include <color_fragment>
      {vec2 p=brW.xz;vec4 mq=texture2D(uBrM,(p+${BR_MASK}.)/${BR_MASK*2}.);vec3 c=diffuseColor.rgb;float n=ln(p*.35),n2=ln(p*1.7);
      ${mat.userData.land.glsl}
      c*=mix(vec3(1.),vec3(.52,.56,.68),mq.b*.85);diffuseColor.rgb=c;}`); /* js/royale-world.js: each map paints its own ground */
    if(kind==='roof'){s.uniforms.uRoof=mat.userData.room.fade;f='uniform float uRoof;\n'+f}
    if(kind==='wall'||kind==='bush'||kind==='roof')f=f.replace(/void\s+main\s*\(\s*(void)?\s*\)\s*\{/,m=>m+(kind==='bush'?`
      float bf=0.;for(int i=0;i<${BR_FADE};i++)if(uBrB[i].z>0.)bf=max(bf,1.-smoothstep(uBrB[i].z*.5,uBrB[i].z,distance(brW.xz,uBrB[i].xy)));brA=1.-bf*.78;`:kind==='roof'?'if(uRoof>.98)discard;brA=1.-uRoof;':'')+
      'if(uBrH.z>0.&&1./gl_FragCoord.w<uBrH.w&&distance(gl_FragCoord.xy,uBrH.xy)<uBrH.z)brA=min(brA,mix(.22,1.,smoothstep(.72,1.,distance(gl_FragCoord.xy,uBrH.xy)/uBrH.z)));');
    s.fragmentShader=end(f,`gl_FragColor.rgb=brShade(gl_FragColor.rgb,${kind==='floor'||kind==='grass'||kind==='soil'||kind==='land'?'1.':'0.'});gl_FragColor.a=brA<1.?clamp(brA+(brDither(gl_FragCoord.xy)-.5)*.22,0.,1.):1.;`);
  };
  mat.customProgramCacheKey=()=>key;mat.needsUpdate=true;return mat;
}

/* ---- layout: a wheel round the star court. The landmarks (js/royale-build.js) bring their own walls. ---- */
/* bushes: [x, z, width, depth]. Beside every road and near every door, so there is always one to run to; the last ones are inside the glass house and under the ship's sail */
const BR_BUSH=[[-17,-5.4,4.6,3.4],[17,5.4,4.6,3.4],[-17,5.2,4,3.4],[15.4,-5.2,3.6,3.4],[-6.4,-15,3.4,4.6],[6.6,-14.6,3.4,4.6],[6.2,15.2,3.4,4.6],[-6.8,15.4,3.4,4.4],
  [-36,-36,5.4,5.4],[36,-36,5.4,5.4],[-36,36,5.4,5.4],[36,36,5.4,5.4],[-36.4,-11,3.4,6.4],[36.4,11,3.4,6.4],[36.4,-11,3.4,6.4],[-36.4,11,3.4,6.4],[-13,-36.6,6.4,3.4],[13.4,-36.4,6.4,3.4],[-13.4,36.4,6.4,3.4],[14.4,36.4,6.4,3.4],
  [-24.4,26.4,4,2.4]].map(([x,z,w,d])=>({x,z,hw:w/2,hd:d/2})).concat({x:12,z:27,hw:2.3,hd:2.5,sail:true});
const brBushAt=(x,z)=>BR_BUSH.findIndex(b=>Math.abs(x-b.x)<b.hw&&Math.abs(z-b.z)<b.hd);
const BR_SEGS=[]; /* slanted walls: {ax,az,bx,bz,t}, t = half the thickness. What your feet meet; sight and shots still use the boxes along them */
const BR_WALLS=[]; /* round: the radius of a round thing. sight: only for sight and shots, BR_SEGS has the feet. */ /* filled by brStructures(). dyn: planets, always moving. piece: chess, moves now and then */

function brMask(){
  const N=840,cv=document.createElement('canvas');cv.width=cv.height=N;const c=cv.getContext('2d'),S=N/(BR_MASK*2),at=v=>(v+BR_MASK)*S,road=(w,...l)=>{c.lineWidth=w*S;c.beginPath();l.forEach(([x,z],i)=>i?c.lineTo(at(x),at(z)):c.moveTo(at(x),at(z)));c.stroke()};
  c.fillStyle='#000';c.fillRect(0,0,N,N);c.lineCap=c.lineJoin='round';c.strokeStyle=c.fillStyle='#f00';
  road(4.4,[-37,0],[37,0]);road(4.4,[0,-19.5],[0,14]);road(4,[0,14],[-3,22.6]);
  c.lineWidth=3.2*S;c.beginPath();c.roundRect(at(-36),at(-36),72*S,72*S,70);c.stroke();
  road(2.8,[-7,-7],[-14.6,-13.4],[-14.4,-22.4],[-17,-22.4]);road(2.8,[-25.5,-17],[-25.5,0]);road(2.8,[-20.5,-31],[-20.5,-36]);           // library
  road(2.8,[7.4,-27],[13,-25.4],[18,-24]);road(2.8,[-7.4,-27],[-16,-22.6]);                                                             // geode, both sides
  road(2.8,[27.4,-18],[27.4,0]);road(2.8,[32.6,-25.6],[36,-25.6]);road(2.8,[7,-7],[16.4,-12.6],[27,-13]);                               // giant
  road(2.8,[-7,7],[-19.6,19.6]);road(2.8,[-30.4,22.4],[-36,22.4]);road(2.8,[-22.4,30.4],[-22.4,36]);                                    // glass house
  road(2.8,[7,7],[18,18]);road(2.8,[32,25],[36,25]);road(2.8,[25,32],[25,36]);road(2.8,[3.6,31.4],[3.6,36]);road(2.8,[14.4,27],[18,26]); // chess, ship
  c.beginPath();c.arc(at(0),at(0),10.6*S,0,Math.PI*2);c.fill();
  c.globalCompositeOperation='lighter';c.fillStyle='#0f0';const cut=(l,p)=>{for(const w of l)if(!w.dyn&&!w.piece)c.fillRect(at(w.x-w.hw-p),at(w.z-w.hd-p),(w.hw+p)*2*S,(w.hd+p)*2*S)};cut(BR_WALLS,.35);cut(BRL.flats,0);
  /* blue: a soft dark skirt where walls and bushes meet the ground */
  c.fillStyle='#00f';c.shadowColor='#00f';c.shadowBlur=1.7*S;cut(BR_WALLS,-.15);c.shadowBlur=1.3*S;cut(BR_BUSH,-.5);c.shadowBlur=0;
  const t=new THREE.CanvasTexture(cv);t.flipY=false;t.generateMipmaps=false;t.minFilter=t.magFilter=THREE.LinearFilter;return t;
}

/* the meadow's grass again, minus the blades that would sit under stone, paths or walls */
function brTurf(grp,src,tint=null,lim=99){
  const cv=BRU.uBrM.value.image,px=cv.getContext('2d').getImageData(0,0,cv.width,cv.height).data,S=cv.width/(BR_MASK*2),M=new THREE.Matrix4(),C=new THREE.Color(),ids=[];
  for(let i=0;i<src.count;i++){src.getMatrixAt(i,M);const x=M.elements[12],z=M.elements[14];if(Math.max(Math.abs(x),Math.abs(z))>lim)continue;
    if(Math.max(Math.abs(x),Math.abs(z))<BR_ARENA+1.5){const o=(clamp(Math.floor((z+BR_MASK)*S),0,cv.height-1)*cv.width+clamp(Math.floor((x+BR_MASK)*S),0,cv.width-1))*4;if(Math.max(px[o],px[o+1])>80)continue}ids.push(i)}
  const m=new THREE.InstancedMesh(src.geometry,src.material,ids.length);m.receiveShadow=true;
  ids.forEach((id,j)=>{src.getMatrixAt(id,M);m.setMatrixAt(j,M);src.getColorAt(id,C);if(tint)tint(C,M.elements[12],M.elements[14]);m.setColorAt(j,C)});grp.add(m)}

const BR_LINE=0x54443f; /* buildings get a thin soft line; the bold black one belongs to heroes */
const BRM={g:null,curtain:null,parts:[]};
/* ---- more than one place to fight. The lists above always hold the place you are in: brMapUse() puts one away and lays the other out ---- */
const BR_MAPS={court:{id:'court',name:'the star court',at:'facet academy',build:()=>brBuildCourt(),tick:dt=>brTickCourt(dt),reset(){brPiecesReset();crReset()},toys:()=>crToys(),mark:c=>crMark(c),hear:m=>crHear(m),short:(u,x,z)=>crShort(u,x,z),danger:null,garden:{x:-24,z:23},pests:['shard','spitter','shard'],lists:null,g:null,mask:null,water:null}};
let BR_MAP=BR_MAPS.court;
const brLists=()=>[BR_WALLS,BR_SEGS,BR_BUSH,BR_ROOMS,BR_LAMPS,BRL.flats];
function brMapUse(id){
  const M=BR_MAPS[id]||BR_MAPS.court;
  if(M!==BR_MAP){BR_MAP.lists=brLists().map(a=>a.splice(0));if(BR_MAP.g)BR_MAP.g.visible=false;BR_MAP=M;if(M.lists)brLists().forEach((a,i)=>a.push(...M.lists[i]));BRP.block=null;BRL.room=BRL.cur=null;BRL.k=0}
  if(!M.g){BRM.parts=[];M.build();M.g=BRM.g;M.mask=BRU.uBrM.value}
  BRM.g=M.g;BRU.uBrM.value=M.mask;if(BRM.curtain&&BRM.curtain.parent!==M.g)M.g.add(BRM.curtain);bwKeep(M.id)}
function brBuildCourt(){
  brPatch(ENV.world.children[0].material,'floor');brPatch(ENV.world.children[1].material,'grass');

  const Y=new THREE.Vector3(0,1,0),ONE=new THREE.Vector3(1,1,1),W=.075,M=new THREE.Matrix4(),Q=new THREE.Quaternion();
  const mats={stone:gemMat('#dccba6','#a58d68',.22),stoneD:gemMat('#c6b28a','#8c7651',.2),roof:gemMat('#eb9a80','#a9503f',.5),trim:gemMat('#c9a877','#8a6e47',.25),dark:gemMat('#6f5b4b','#3a2e26',.15),
    gold:gemMat('#fbd36f','#b9801e',1),teal:gemMat('#74cdb9','#2f7d70',.35),rose:gemMat('#f3a0ab','#b04a60',.35),bed:gemMat('#8a6a48','#523a26',.1)};
  /* near = inside the courtyard (cut away in front of the hero), far = scenery behind the wall */
  const near={},far={},outN=[],outF=[];let dst=near,ol=outN;
  const put=(m,geo,og,x,y,z,ry=0)=>{M.compose(new THREE.Vector3(x,y,z),Q.setFromAxisAngle(Y,ry),ONE);(dst[m]=dst[m]||[]).push(geo.applyMatrix4(M));if(og)ol.push(og.applyMatrix4(M))};
  const box=(m,w,h,d,x,y,z,ry=0,line=true)=>put(m,new THREE.BoxGeometry(w,h,d),line&&new THREE.BoxGeometry(w+2*W,h+2*W,d+2*W),x,y+h/2,z,ry);
  const cyl=(m,r,h,x,y,z,seg=10,rt=r)=>put(m,new THREE.CylinderGeometry(rt,r,h,seg),new THREE.CylinderGeometry(rt+W,r+W,h+2*W,seg),x,y+h/2,z);
  const cone=(m,r,h,x,y,z,seg=10,ry=0)=>put(m,new THREE.ConeGeometry(r,h,seg),new THREE.ConeGeometry(r+W*1.5,h+W*2.4,seg),x,y+h/2,z,ry);
  const gemf=(m,r,x,y,z)=>put(m,new THREE.OctahedronGeometry(r),new THREE.OctahedronGeometry(r+W*.8),x,y,z);

  brStructures({near,outN,mats});brFillGaps();BRU.uBrM.value=brMask();
  /* lantern posts along the roads: colour, nothing to bump into */
  for(const[x,z]of[[-3,-13],[3,-17],[-3,12.6],[3.4,17],[-13,3],[13,-3],[-22,-3],[22,3],[-33.6,-20],[33.6,20],[-20,33.6],[20,-33.8]]){cyl('dark',.14,2.3,x,0,z,6);cone('gold',.34,.8,x,2.3,z,6)}

  /* perimeter: crenellated academy wall */
  const R=BR_ARENA+.7;
  for(const[ax,az]of[[0,-1],[0,1],[-1,0],[1,0]]){const alongX=ax===0;
    for(let t=-R;t<R-.1;t+=R/5){const c=t+R/10;box('stone',alongX?R/5:1.2,1.7,alongX?1.2:R/5,alongX?c:ax*R,0,alongX?az*R:c)}
    for(let t=-R+1.2;t<R;t+=2.3)box('stoneD',1,.45,1,alongX?t:ax*R,1.7,alongX?az*R:t,0,false);
    for(let t=-R;t<=R+.1;t+=R/4){const x=alongX?t:ax*R,z=alongX?az*R:t;box('trim',1.8,2.7,1.8,x,0,z);cone('gold',.52,.85,x,2.7,z,4,Math.PI/4)}}

  /* scenery only behind the two far walls: the camera sits on the +x +z side, so anything tall there would cover the lens */
  dst=far;ol=outF;
  const hall=(x,z,w,d,h,ry)=>{const c=Math.cos(ry),s=Math.sin(ry),at=(a,b)=>[x+a*c+b*s,z-a*s+b*c];
    box('stone',w,h,d,x,0,z,ry);cone('roof',Math.hypot(w,d)/2*.98,h*.42,x,h,z,4,ry+Math.PI/4);box('trim',w+.8,.6,d+.8,x,h-.2,z,ry);
    const n=Math.max(2,Math.floor(w/4));for(let i=0;i<n;i++){const p=at((i-(n-1)/2)*(w/n),d/2+.02);box('dark',1.3,2.2,.2,p[0],h*.42,p[1],ry,false)}
    const p0=at(0,d/2+.1);box('dark',2.2,3.2,.3,p0[0],0,p0[1],ry,false);
    for(const q of[-1,1]){const p=at(q*w*.34,d/2+.3);box(q>0?'teal':'rose',.9,3.4,.12,p[0],h*.4,p[1],ry,false)}};
  const tower=(x,z,r,h)=>{cyl('stone',r,h,x,0,z,10);cyl('trim',r+.5,.7,x,h-.4,z,10);cone('roof',r+.9,h*.36,x,h,z,10);cone('gold',.35,1.2,x,h*1.36,z,6);for(let i=0;i<3;i++){const a=i*2.09+.5;box('dark',.7,1.9,.7,x+Math.cos(a)*r,3+i*3,z+Math.sin(a)*r,-a,false)}};
  hall(-15,-R-8,18,8,8,0);hall(14,-R-9,16,8,7,0);hall(-R-8,-14,18,8,8,Math.PI/2);hall(-R-9,14,14,8,7,Math.PI/2);
  tower(-R-5,-R-5,3,14);tower(0,-R-7,2.5,12);tower(-R-7,1,2.5,12);tower(29,-R-6,2.5,11);tower(-R-6,29,2.5,12);

  const g=new THREE.Group();
  const build=(fill,out,kind)=>{for(const k in fill){const mat=brPatch(kind==='far'?Object.assign(mats[k].clone(),{userData:{}}):mats[k],kind);for(const geo of tileGeos(fill[k])){const m=new THREE.Mesh(geo,mat);m.castShadow=true;m.receiveShadow=true;g.add(m)}}
    const om=brPatch(new THREE.MeshBasicMaterial({color:BR_LINE,side:THREE.BackSide}),kind);for(const geo of tileGeos(out))g.add(new THREE.Mesh(geo,om))};
  build(near,outN,'wall');build(far,outF,'far');g.add(...BRM.parts);

  /* bushes and trees: the meadow's own foliage */
  const K=ENV.kit,q=new THREE.Quaternion(),one=(grp,geo,mat,list,sh)=>{const m=new THREE.InstancedMesh(geo,mat,list.length);m.castShadow=m.receiveShadow=sh;list.forEach((t,i)=>m.setMatrixAt(i,t));grp.add(m)};
  /* everything planted is cut into tiles, so what is off screen costs nothing */
  const plants=new THREE.Group(),woods=new THREE.Group(),turf=new THREE.Group();
  const bushM=brPatch(K.hedgeMat(),'bush'),treeM=brPatch(K.foliageMat(),'far'),bush=[[],[],[]],tree=[[],[],[]];
  const bushes=[0,1,2].map(i=>K.seeded(40+i,()=>K.blobCluster({n:40,rx:1,ry:.95,rz:1,leaf:.4,top:'#86a653',bot:'#355a35'})));
  let n=0;for(const b of BR_BUSH){if(b.sail)continue;const nx=Math.round(b.hw*2/1.2),nz=Math.round(b.hd*2/1.2);for(let i=0;i<nx;i++)for(let j=0;j<nz;j++){const s=.98+.14*Math.sin(n*2.4);
    bush[n++%3].push(new THREE.Matrix4().compose(new THREE.Vector3(b.x+((i+.5)/nx*2-1)*b.hw+.14*Math.sin(n*5.1),.62,b.z+((j+.5)/nz*2-1)*b.hd+.14*Math.sin(n*3.7)),q.setFromAxisAngle(Y,n*1.7).clone(),new THREE.Vector3(s*.95,s*1.15,s*.95)))}}
  bushes.forEach((b,i)=>one(plants,b,bushM,bush[i],true));K.tileInstances(plants,14);
  const trees=[1,2,3].map(s=>K.seeded(1,()=>K.treeGeo(s*13,{trunk:'#64402d',leafTop:'#a1b44d',leafBot:'#476228'})));K.seeded(99,()=>{const rand=K.rand;
  for(let i=0,k=0;i<900&&k<(PHONE.matches?70:120);i++){const x=(rand()-.5)*164,z=(rand()-.5)*164,far_=Math.max(Math.abs(x),Math.abs(z)),cam=Math.max(x,z);
    if(far_<R+(cam===far_?12:15))continue;const s=.85+rand()*.5;tree[k++%3].push(new THREE.Matrix4().compose(new THREE.Vector3(x,0,z),q.setFromAxisAngle(Y,rand()*6).clone(),new THREE.Vector3(s,s,s)))}
  trees.forEach((b,i)=>one(woods,b,treeM,tree[i],false))});K.tileInstances(woods,20); /* the woods stand behind the wall: their shade never reaches the courtyard */
  brTurf(turf,K.grass);K.tileInstances(turf,12);g.add(plants,woods,turf);

  /* the zone's edge standing up as a sheet of rose crystal */
  const curtain=new THREE.Mesh(new THREE.CylinderGeometry(1,1,1,96,1,true).translate(0,.5,0),new THREE.ShaderMaterial({transparent:true,depthWrite:false,side:THREE.DoubleSide,blending:THREE.AdditiveBlending,
    uniforms:{uBrT:BRU.uBrT,uR:{value:1}},vertexShader:'varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:`varying vec2 v;uniform float uBrT,uR;void main(){float n=max(6.,floor(uR*2.2));vec2 q=vec2(v.x*n+v.y*.9,v.x*n-v.y*.9);q+=uBrT*vec2(.05,-.07);
      float e=smoothstep(.9,1.,max(abs(fract(q.x)*2.-1.),abs(fract(q.y)*2.-1.)));gl_FragColor=vec4(vec3(1.,.28,.46)*(.16+.4*e)*pow(max(0.,1.-v.y),1.6),1.);}`}));
  curtain.frustumCulled=false;curtain.renderOrder=5;g.add(curtain);BRM.curtain=curtain;
  g.visible=false;scene.add(g);BRM.g=g;
}
function brMapShow(on,id='court'){
  if(on)brMapUse(id);
  if(BRM.g)BRM.g.visible=on;BRU.uBrOn.value=on?1:0;brLightSet(on);brMood(on?BR_MAP.id:'court',on);BRU.uBrH.value.z=0;
  if(!window.ENV)return;
  /* the meadow's grass (brTurf has its own copy), daisies, hedge ring and forest were planted for the 40 m arena */
  for(let i=1;i<ENV.f1;i++){const o=ENV.world.children[i];if(o)o.visible=!on}
  ENV.world.children[0].visible=!(on&&BR_MAP.ground); /* the wood has ground of its own, with a river cut into it */
}

/* ---- geometry queries ---- */
function brWallPush(o,r){
  if(o.hop)return; /* up in the air */
  const lim=BR_ARENA-r;o.x=clamp(o.x,-lim,lim);o.z=clamp(o.z,-lim,lim);
  /* everything is met as what it looks like, a round hero against a round, slanted or straight thing, so you slide past edges. Twice: the second pass settles a corner between two */
  for(let n=0,hit=true;n<2&&hit;n++){hit=false;
    for(const w of BR_WALLS){if(w.sight)continue;const dx=o.x-w.x,dz=o.z-w.z,ox=w.hw+r-Math.abs(dx),oz=w.hd+r-Math.abs(dz);if(ox<=0||oz<=0)continue;
      if(w.round){const d=Math.hypot(dx,dz)||1e-6,p=w.round+r-d;if(p>0){o.x+=dx/d*p;o.z+=dz/d*p;hit=true}continue}
      if(ox<r&&oz<r){const ex=r-ox,ez=r-oz,d=Math.hypot(ex,ez)||1e-6,p=r-d;if(p>0){o.x+=Math.sign(dx)*ex/d*p;o.z+=Math.sign(dz)*ez/d*p;hit=true}} /* past its corner */
      else{hit=true;if(ox<oz)o.x+=(dx<0?-1:1)*ox;else o.z+=(dz<0?-1:1)*oz}}
    for(const w of BR_SEGS){const vx=w.bx-w.ax,vz=w.bz-w.az,u=clamp(((o.x-w.ax)*vx+(o.z-w.az)*vz)/(vx*vx+vz*vz)),dx=o.x-w.ax-vx*u,dz=o.z-w.az-vz*u,d=Math.hypot(dx,dz)||1e-6,p=w.t+r-d;if(p>0){o.x+=dx/d*p;o.z+=dz/d*p;hit=true}}
    if(BR_MAP.water&&!(o.ride&&o.ride.leap>0)&&BR_MAP.water.push(o))hit=true}
}
/* deep water: it stops your feet, not your eyes and not your arrows. How far a point is from it, below 0 = in it */
const brDeep=(x,z)=>BR_MAP.water?BR_MAP.water.deep(x,z):99;
/* somewhere you cannot stand */
const brBad=(x,z,pad=0,still=false)=>brInWall(x,z,pad,still)||brDeep(x,z)<Math.max(.35,pad*.7);
/* a straight line you can walk, not only see along */
function brWalk(ax,az,bx,bz,pad=0){
  if(!brClear(ax,az,bx,bz,pad))return false;if(!BR_MAP.water)return true;
  const n=Math.ceil(Math.hypot(bx-ax,bz-az)/.5);for(let i=1;i<=n;i++)if(brDeep(ax+(bx-ax)*i/n,az+(bz-az)*i/n)<.35)return false;return true}
/* a gap a hero only just fits into is a trap, not a path: bridge it, so you slide past the pair instead of getting wedged between them */
function brFillGaps(max=1.8){
  const S=BR_WALLS.filter(w=>!w.sight&&!w.dyn&&!w.piece).map(w=>w.round?{r:w.round,on:()=>[w.x,w.z],x:w.x,z:w.z}:{r:0,on:(x,z)=>[clamp(x,w.x-w.hw,w.x+w.hw),clamp(z,w.z-w.hd,w.z+w.hd)],x:w.x,z:w.z})
    .concat(BR_SEGS.map(s=>({r:s.t,x:(s.ax+s.bx)/2,z:(s.az+s.bz)/2,on:(x,z)=>{const vx=s.bx-s.ax,vz=s.bz-s.az,u=clamp(((x-s.ax)*vx+(z-s.az)*vz)/(vx*vx+vz*vz));return[s.ax+vx*u,s.az+vz*u]}})));
  const add=[];for(let i=0;i<S.length;i++)for(let j=0;j<i;j++){const a=S[i],b=S[j];let p=[a.x,a.z],q;for(let n=0;n<12;n++){q=b.on(...p);p=a.on(...q)}
    const dx=q[0]-p[0],dz=q[1]-p[1],d=Math.hypot(dx,dz),gap=d-a.r-b.r;if(gap<.02||gap>max)continue;const ux=dx/d,uz=dz/d,ia=a.r-.45,ib=b.r-.45;add.push({ax:p[0]+ux*ia,az:p[1]+uz*ia,bx:q[0]-ux*ib,bz:q[1]-uz*ib,t:.45,gap})}
  BR_SEGS.push(...add)}
function brInWall(x,z,pad=0,still=false){ // still: ignore the planets, they will be gone in a moment
  if(Math.abs(x)>BR_ARENA-pad||Math.abs(z)>BR_ARENA-pad)return true;
  for(const w of BR_WALLS)if(!(still&&w.dyn)&&Math.abs(x-w.x)<w.hw+pad&&Math.abs(z-w.z)<w.hd+pad)return true;
  return false;
}
/* how far along a->b (0..1) the first wall is; 1 = clear */
function brHit(ax,az,bx,bz,pad=0){
  let best=1;const dx=bx-ax,dz=bz-az;
  for(const w of BR_WALLS){
    const x0=w.x-w.hw-pad,x1=w.x+w.hw+pad,z0=w.z-w.hd-pad,z1=w.z+w.hd+pad;let t0=0,t1=best;
    if(Math.abs(dx)<1e-9){if(ax<x0||ax>x1)continue}else{let a=(x0-ax)/dx,b=(x1-ax)/dx;if(a>b)[a,b]=[b,a];if(a>t0)t0=a;if(b<t1)t1=b;if(t0>=t1)continue}
    if(Math.abs(dz)<1e-9){if(az<z0||az>z1)continue}else{let a=(z0-az)/dz,b=(z1-az)/dz;if(a>b)[a,b]=[b,a];if(a>t0)t0=a;if(b<t1)t1=b;if(t0>=t1)continue}
    best=t0;
  }
  return best;
}
const brClear=(ax,az,bx,bz,pad=0)=>brHit(ax,az,bx,bz,pad)>=.999;

/* ---- paths: A* on a 1 m grid, then straightened ---- */
const BRP={N:BR_ARENA*2,block:null,g:null,from:null,seen:null,run:0};
const brCell=v=>clamp(Math.floor(v+BR_ARENA),0,BRP.N-1),brMid=c=>c-BR_ARENA+.5;
const brSegD=(s,x,z)=>{const vx=s.bx-s.ax,vz=s.bz-s.az,u=clamp(((x-s.ax)*vx+(z-s.az)*vz)/(vx*vx+vz*vz||1));return Math.hypot(x-s.ax-vx*u,z-s.az-vz*u)};
function brGrid(){if(BRP.block)return;const N=BRP.N;BRP.block=new Uint8Array(N*N);if(!BRP.g){BRP.g=new Float32Array(N*N);BRP.from=new Int32Array(N*N);BRP.seen=new Int32Array(N*N)}
  for(let j=0;j<N;j++)for(let i=0;i<N;i++){const x=brMid(i),z=brMid(j);BRP.block[j*N+i]=brInWall(x,z,.7,true)||brDeep(x,z)<.42||BR_SEGS.some(s=>s.gap&&brSegD(s,x,z)<s.t+.6)?1:0}}
function brFree(c,px,pz){const N=BRP.N;if(!BRP.block[c])return c;let any=-1; /* the nearest open cell on this side of the wall */const x=c%N,y=(c/N)|0;
  for(let r=1;r<6;r++)for(let j=-r;j<=r;j++)for(let i=-r;i<=r;i++){if(Math.max(Math.abs(i),Math.abs(j))!==r)continue;const a=x+i,b=y+j;if(a>=0&&b>=0&&a<N&&b<N&&!BRP.block[b*N+a]){if(brWalk(px,pz,brMid(a),brMid(b),.2))return b*N+a;if(any<0)any=b*N+a}}
  return any<0?c:any}
function brPath(ax,az,bx,bz){
  brGrid();const N=BRP.N,S=brFree(brCell(az)*N+brCell(ax),ax,az),E=brFree(brCell(bz)*N+brCell(bx),bx,bz),ex=E%N,ey=(E/N)|0,run=++BRP.run,heap=[];
  const push=(c,f)=>{let i=heap.length;heap.push([f,c]);while(i){const p=(i-1)>>1;if(heap[p][0]<=f)break;heap[i]=heap[p];i=p}heap[i]=[f,c]};
  const pop=()=>{const top=heap[0],l=heap.pop();if(heap.length){let i=0;for(;;){let k=2*i+1;if(k>=heap.length)break;if(k+1<heap.length&&heap[k+1][0]<heap[k][0])k++;if(heap[k][0]>=l[0])break;heap[i]=heap[k];i=k}heap[i]=l}return top[1]};
  const h=c=>{const dx=Math.abs(c%N-ex),dy=Math.abs(((c/N)|0)-ey);return Math.max(dx,dy)+.414*Math.min(dx,dy)};
  BRP.g[S]=0;BRP.from[S]=-1;BRP.seen[S]=run;push(S,h(S));let found=S===E,guard=0;
  while(heap.length&&!found&&guard++<9000){const c=pop();if(c===E){found=true;break}const x=c%N,y=(c/N)|0;
    for(let j=-1;j<=1;j++)for(let i=-1;i<=1;i++){if(!i&&!j)continue;const a=x+i,b=y+j;if(a<0||b<0||a>=N||b>=N)continue;const n=b*N+a;if(BRP.block[n])continue;
      if(i&&j&&(BRP.block[y*N+a]||BRP.block[b*N+x]))continue;const w=BRP.g[c]+(i&&j?1.414:1);if(BRP.seen[n]===run&&BRP.g[n]<=w)continue;BRP.seen[n]=run;BRP.g[n]=w;BRP.from[n]=c;push(n,w+h(n))}}
  if(!found)return null;
  const raw=[];for(let c=E;c>=0;c=BRP.from[c])raw.push([brMid(c%N),brMid((c/N)|0)]);raw.reverse();
  const out=[];let p=[ax,az],i=0;while(i<raw.length){let k=Math.min(raw.length-1,i+14);while(k>i&&!brWalk(p[0],p[1],raw[k][0],raw[k][1],.62))k--;out.push(raw[k]);p=raw[k];i=k+1}
  return out;
}
/* a random open spot within r of a point */
function brSpot(cx,cz,r,pad=1.2){for(let i=0;i<24;i++){const a=rnd(0,Math.PI*2),d=r*Math.sqrt(Math.random()),x=cx+Math.cos(a)*d,z=cz+Math.sin(a)*d;if(!brBad(x,z,pad))return{x,z}}const o={x:clamp(cx,-36,36),z:clamp(cz,-36,36)};if(BR_MAP.water)for(let i=0;i<6;i++)brWallPush(o,pad);return o}
/* where a hero starts: out in the open, never inside a building or a bush */
function brStart(cx,cz){for(let r=1.5;r<17;r+=1.5)for(let i=0;i<8;i++){const p=brSpot(cx,cz,r,.9);if(!brBad(p.x,p.z,.9)&&!brRoomAt(p.x,p.z)&&brBushAt(p.x,p.z)<0)return p}return brSpot(cx,cz,3,.9)}
/* open ground for spawning: clear of walls, deep water, buildings, bushes, bridged gaps, and pads/cannons */
function brOpenStart(x,z){
  if(brBad(x,z,.95)||brRoomAt(x,z)||brBushAt(x,z)>=0)return false;
  if(BRP.block&&BRP.block[brCell(z)*BRP.N+brCell(x)])return false;
  if(BR_MAP.pads&&BR_MAP.pads.some(p=>Math.hypot(x-p.x,z-p.z)<(p.r||1.5)+1.6))return false;
  return true;
}
/* walk a square perimeter of half-size e by normalized arc-length u in [0,1) */
function brRimPt(u,e){
  const t=((u%1)+1)%1*4,s=Math.floor(t),f=(t-s)*2-1;
  return s===0?{x:f*e,z:-e}:s===1?{x:e,z:f*e}:s===2?{x:-f*e,z:e}:{x:-e,z:-f*e};
}
/* spread n spawns so nobody starts on top of a rival:
   n <= 10 stay around the outer band (classic royale rim); n > 10 use the whole map so 15+ alive stay off-screen */
function brSpawns(n,edge=37.5){
  brGrid();
  const band=n<=10?Math.max(24,edge-10):0,step=2,cand=[];
  const fill=minEdge=>{for(let z=-edge;z<=edge;z+=step)for(let x=-edge;x<=edge;x+=step){
    const px=clamp(x+rnd(-.55,.55),-edge,edge),pz=clamp(z+rnd(-.55,.55),-edge,edge);
    if(minEdge&&Math.max(Math.abs(px),Math.abs(pz))<minEdge)continue;
    if(brOpenStart(px,pz))cand.push({x:px,z:pz})}};
  fill(band);if(cand.length<n*4&&band)fill(0);
  if(!cand.length)return[...Array(n)].map((_,i)=>{const q=brRimPt(i/n,edge);return brStart(q.x,q.z)});
  const out=[],dist2=(a,b)=>(a.x-b.x)**2+(a.z-b.z)**2;
  if(n<=10){
    const off=Math.random();
    for(let i=0;i<n;i++){
      const q=brRimPt(off+i/n,edge);let best=cand[0],bd=Infinity;
      for(const c of cand){const d=dist2(c,q);if(d<bd){bd=d;best=c}}
      out.push(best);
    }
  }else{
    const rim=cand.filter(p=>Math.max(Math.abs(p.x),Math.abs(p.z))>=edge-6);
    const first=(rim.length?rim:cand)[Math.floor(Math.random()*(rim.length||cand.length))];
    out.push(first);
    const minD=new Float32Array(cand.length);
    for(let i=0;i<cand.length;i++)minD[i]=Math.hypot(cand[i].x-first.x,cand[i].z-first.z);
    while(out.length<n){
      let best=-1,bs=-1;
      for(let i=0;i<cand.length;i++){const s=minD[i]+Math.random()*.8;if(s>bs){bs=s;best=i}}
      if(best<0||minD[best]<1e-3){out.push(brStart(rnd(-edge,edge),rnd(-edge,edge)));continue}
      const p=cand[best];out.push(p);
      for(let i=0;i<cand.length;i++){const d=Math.hypot(cand[i].x-p.x,cand[i].z-p.z);if(d<minD[i])minD[i]=d}
    }
  }
  /* coordinate-descent relaxation: slide each spawn to the candidate farthest from all other spawns */
  for(let pass=0;pass<5;pass++){
    const order=[...Array(n).keys()].sort(()=>Math.random()-.5);
    for(const k of order){
      let cur=Infinity;for(let j=0;j<n;j++)if(j!==k){const d=dist2(out[k],out[j]);if(d<cur)cur=d}
      let best=out[k],bd=cur;
      for(const c of cand){
        let d=Infinity;for(let j=0;j<n;j++)if(j!==k){const q=dist2(c,out[j]);if(q<d){d=q;if(d<=bd)break}}
        if(d>bd){bd=d;best=c}
      }
      out[k]=best;
    }
  }
  return out.sort(()=>Math.random()-.5);
}

/* ---- per frame: the zone, and the leaves around heroes you can see ---- */
const brV=new THREE.Vector3(),brV2=new THREE.Vector2();
function brFrame(storm,inBush){
  for(let i=0;i<BR_FADE;i++){const u=inBush[i];BRU.uBrB.value[i].set(u?u.x:0,u?u.z:0,u?(u.isMe?2.6:1.7):0)}
  BRU.uBrT.value=G.time;
  BRU.uBrS.value.set(storm.x,storm.z,storm.r);BRU.uBrN.value.set(storm.nx,storm.nz,storm.nr<storm.r-.4?storm.nr:0);
  const c=BRM.curtain;c.position.set(storm.x,0,storm.z);c.scale.set(Math.max(.1,storm.r),4.2,Math.max(.1,storm.r));c.material.uniforms.uR.value=storm.r;
  /* cut a small window through walls that stand between the camera and the hero */
  renderer.getDrawingBufferSize(brV2);camera.updateMatrixWorld();brV.set(P.x,1.1,P.z);const depth=-brV.clone().applyMatrix4(camera.matrixWorldInverse).z;brV.project(camera);
  BRU.uBrH.value.set((brV.x*.5+.5)*brV2.x,(brV.y*.5+.5)*brV2.y,P.hop&&(P.hop.eye||P.pose&&P.hop.t<0)?0:brV2.y*.075,depth-.9); /* nothing goes see-through while you sit in a cannon: you are inside it. Nor the wings of a book you fly on */
}
