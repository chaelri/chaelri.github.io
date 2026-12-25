'use strict';
// ================= hero + weapons =================
let palKey='rose',squashLand=0;try{palKey='rose'}catch(e){}
const hero=buildGemChibi({palette:palKey,joints:true});scene.add(hero.g);
hero.g.traverse(o=>{if(o.isMesh&&o.material.isShaderMaterial)o.castShadow=true});
// hero pick: a second chibi holding the bow stands beside the swordsman
const hero2=buildGemChibi({palette:'cyan',joints:true});hero2.g.visible=false;scene.add(hero2.g);hero2.g.traverse(o=>{if(o.isMesh)o.castShadow=true});
const hero3=buildGemChibi({palette:'amethyst',joints:true});hero3.g.visible=false;scene.add(hero3.g);hero3.g.traverse(o=>{if(o.isMesh)o.castShadow=true});
const hero4=buildGemChibi({palette:'veya',joints:true});hero4.g.visible=false;scene.add(hero4.g);hero4.g.traverse(o=>{if(o.isMesh)o.castShadow=true});
const hero5=buildGemChibi({palette:'rook',joints:true});hero5.g.visible=false;scene.add(hero5.g);hero5.g.traverse(o=>{if(o.isMesh)o.castShadow=true});
const hero6=buildGemChibi({palette:'bram',joints:true});hero6.g.visible=false;scene.add(hero6.g);hero6.g.traverse(o=>{if(o.isMesh)o.castShadow=true});
const hero7=buildGemChibi({palette:'sable',joints:true});hero7.g.visible=false;scene.add(hero7.g);hero7.g.traverse(o=>{if(o.isMesh)o.castShadow=true});
const [hero8,hero9,hero10,hero11,hero12]=['koa','iris','kiln','vex','lumi'].map(palette=>{
  const h=buildGemChibi({palette,joints:true});h.g.visible=false;scene.add(h.g);h.g.traverse(o=>{if(o.isMesh)o.castShadow=true});return h});
const HEROES=[hero,hero2,hero3,hero4,hero5,hero6,hero7,hero8,hero9,hero10,hero11,hero12];
const{arms,legs,spine,neck,flip,air,knees,elbows,hips}=hero.parts,armL=arms[0],armR=arms[1],elL=elbows[0],elR=elbows[1];
const FLASH=hero.mats[0][0].uniforms.uFlash,HAND=-armR.userData.lowerLen-.02;
const bladeM=gemMat('#ffc2a0','#b8401a',1.4),coreM=new THREE.MeshBasicMaterial({color:0xff7a45,transparent:true,opacity:.6,blending:THREE.AdditiveBlending,depthWrite:false});
coreM.color.multiplyScalar(2.4);
const sword=new THREE.Group();sword.position.set(0,HAND,0);elR.add(sword);
{const r=new THREE.Group();
 const blade=new THREE.Mesh(gemGeo([[0,0],[.07,.03],[.12,.12],[.11,.45],[.135,.8],[.1,1.15],[.05,1.38],[0,1.56]],6),bladeM);blade.scale.set(1,1,.42);blade.position.y=.08;
 const core=new THREE.Mesh(new THREE.BoxGeometry(.028,1.25,.03),coreM);core.position.y=.78;r.add(core);
 const gemS=gemGeo([[0,0],[.06,.05],[.07,.1],[0,.2]],5),goldM=gemMat('#FBBF24','#8a5a08',1.3),jewelM=gemMat('#ff8fc0','#a3245c',1.5);
 for(const sx of[-1,1]){const g2=new THREE.Mesh(gemS,goldM);g2.rotation.z=sx*Math.PI/2;g2.position.set(sx*.2,.04,0);r.add(g2)}
 const jewel=new THREE.Mesh(gemS,jewelM);jewel.rotation.x=Math.PI/2;jewel.position.set(0,.04,.05);r.add(jewel);
 const pommel=new THREE.Mesh(gemS,jewelM);pommel.rotation.x=Math.PI;pommel.position.y=-.27;r.add(pommel);
 const guard=new THREE.Mesh(gemGeo([[0,0],[.1,.02],[.11,.07],[0,.1]],6),gemMat('#FBBF24','#8a5a08',1));guard.scale.set(2.8,1,.9);guard.position.y=.02;
 const grip=new THREE.Mesh(new THREE.CylinderGeometry(.045,.05,.3,6),gemMat('#3a4170','#0b0f1e',.6));grip.position.y=-.13;
 r.add(blade,guard,grip);r.rotation.x=Math.PI/2-.5;sword.add(r);sword.userData.r=r;r.traverse(o=>{if(o.isMesh)o.castShadow=true})}
// title: sword sheathed across the back (handle over the right shoulder), both hands free
const backSword=sword.userData.r.clone();backSword.scale.setScalar(.85);backSword.position.set(.42,1.02,-.84);backSword.rotation.set(0,0,Math.PI+.8);backSword.visible=false;spine.add(backSword);
// outlines (Charlie, 2026-12-02): every enemy gets the boss's red outline (instanced back-face shell), the hero and gem rocks get a black one (per-mesh back-face hull)
/* tlw pick B (bold silhouette): shells draw only outside every figure (stencil), so inner parts stay clean */const silM=c=>new THREE.MeshBasicMaterial({color:c,side:THREE.BackSide,depthWrite:false,stencilWrite:true,stencilRef:1,stencilFunc:THREE.NotEqualStencilFunc}),OL_RED=silM(0xff1f48),OL_BLACK=silM(0x0a0a12),OL_GOLD=silM(0xf5c76b),OL_W_E=.08,stampM=mt=>Object.assign(mt,{stencilWrite:true,stencilRef:1,stencilZPass:THREE.ReplaceStencilOp}),OLT1=new THREE.Matrix4(),OLS=new THREE.Matrix4(),OLT2=new THREE.Matrix4(),OLM=new THREE.Matrix4();
const setHeroOutline=(h,mt)=>h.g.traverse(o=>{if(o.userData.hull)o.userData.hull.material=mt;else if(o.userData.clothInk)o.material=hlInk(mt)});
const HG=new Map(); // outline shell geometry: gemGeo triangles are not wound consistently, so re-wind every triangle outward (else half of them show through the gem)
function hullGeo(g){let h=HG.get(g);if(h)return h;const src=g.index?g.toNonIndexed():g,p=src.attributes.position.array.slice();g.computeBoundingBox();const c=g.boundingBox.getCenter(new THREE.Vector3());
  for(let i=0;i+8<p.length;i+=9){const ax=p[i],ay=p[i+1],az=p[i+2],bx=p[i+3],by=p[i+4],bz=p[i+5],cx=p[i+6],cy=p[i+7],cz=p[i+8],ux=bx-ax,uy=by-ay,uz=bz-az,vx=cx-ax,vy=cy-ay,vz=cz-az,
    nx=uy*vz-uz*vy,ny=uz*vx-ux*vz,nz=ux*vy-uy*vx,mx=(ax+bx+cx)/3-c.x,my=(ay+by+cy)/3-c.y,mz=(az+bz+cz)/3-c.z;
    if(nx*mx+ny*my+nz*mz<0){p[i+3]=cx;p[i+4]=cy;p[i+5]=cz;p[i+6]=bx;p[i+7]=by;p[i+8]=bz}}
  h=new THREE.BufferGeometry();h.setAttribute('position',new THREE.BufferAttribute(p,3));HG.set(g,h);return h}
function addHull(m,w,mt,extra=1,opaque=false){if(!m.isMesh||(!opaque&&!m.material.isShaderMaterial)||m.userData.hull||m.userData.noHull)return;m.geometry.computeBoundingBox();const bb=m.geometry.boundingBox,c=bb.getCenter(new THREE.Vector3()),h=bb.getSize(new THREE.Vector3()).multiplyScalar(.5),sc=m.scale;
  const k=new THREE.Vector3(1+w/Math.max(h.x*Math.abs(sc.x)*extra,.05),1+w/Math.max(h.y*Math.abs(sc.y)*extra,.05),1+w/Math.max(h.z*Math.abs(sc.z)*extra,.05));
  stampM(m.material);const hl=new THREE.Mesh(hullGeo(m.geometry),mt);hl.renderOrder=3;hl.scale.copy(k);hl.position.set(c.x*(1-k.x),c.y*(1-k.y),c.z*(1-k.z));m.add(hl);m.userData.hull=hl}
// bloom motes: drifting light specks around the player (HDR colour = the bloom pass turns them into soft glints)
const MOTE_N=MOB?70:140,moteBase=[],moteGeo=new THREE.BufferGeometry(),motePos=new Float32Array(MOTE_N*3);
for(let i=0;i<MOTE_N;i++)moteBase.push([Math.random()*48,Math.random()*48,.5+Math.random()*2.2,Math.random()*6.28]);
moteGeo.setAttribute('position',new THREE.BufferAttribute(motePos,3));
const moteM=new THREE.PointsMaterial({color:new THREE.Color(0xfff0c0).multiplyScalar(1.7),size:.14,transparent:true,opacity:.9,blending:THREE.AdditiveBlending,depthWrite:false,sizeAttenuation:true});
const motes=new THREE.Points(moteGeo,moteM);motes.frustumCulled=false;scene.add(motes);
function motesTick(t){for(let i=0;i<MOTE_N;i++){const b=moteBase[i],dx=(((b[0]+t*.15*Math.sin(b[3])-P.x)%48)+48)%48-24,dz=(((b[1]+t*.12*Math.cos(b[3])-P.z)%48)+48)%48-24;motePos[i*3]=P.x+dx;motePos[i*3+1]=b[2]+Math.sin(t*.9+b[3])*.35;motePos[i*3+2]=P.z+dz}moteGeo.attributes.position.needsUpdate=true}
// swordsman knight gear (tlw pick A, 2026-12-02): steel helm + red plume, chest plate, pauldrons, gold belt, tassets, boots. Shown only for the sword class.
function dressKnight(h){
 const knightGear=[],{neck,spine,hips,arms,legs}=h.parts;
 const ST=gemMat('#e3eaff','#4f5b95',.9),ST2=gemMat('#c3cff7','#38437a',.9),GO=gemMat('#FBBF24','#8a5a08',1.2),VI=gemMat('#2a3262','#05070f',.4),PL=gemMat('#ff6b8a','#9b1b3c',.9),JW=gemMat('#ff8fc0','#a3245c',1.5);
 const kg=(par,geo,mt,p=[0,0,0],r=[0,0,0],s=[1,1,1])=>{const o=new THREE.Mesh(geo,mt);o.position.set(...p);o.rotation.set(...r);o.scale.set(...s);o.castShadow=true;par.add(o);knightGear.push(o);return o};
 const bx=(w,h,d)=>new THREE.BoxGeometry(w,h,d);
 kg(neck,gemGeo([[0,-.1],[.5,-.08],[.58,.16],[.61,.42],[.55,.68],[.36,.9],[0,1.0]],10),ST);
 kg(neck,gemGeo([[.5,.04],[.6,.08],[.62,.16],[.58,.2]],10),GO);
 kg(neck,bx(.64,.08,.1),VI,[0,.42,.56]);kg(neck,bx(.08,.46,.1),VI,[0,.3,.56]);
 kg(neck,gemGeo([[0,0],[.06,.05],[.07,.4],[.05,.72],[0,.85]],6),PL,[0,.9,-.1],[-.95,0,0],[.55,1,3.4]);
 kg(neck,gemGeo([[0,0],[.05,.05],[.05,.3],[0,.5]],6),PL,[0,.78,-.5],[-.35,0,0],[.5,1,2.6]);
 kg(spine,gemGeo([[.5,.4],[.6,.8],[.46,1.02],[0,1.12]],10),ST,[0,-.005,0],[0,0,0],[1.07,.875,1.07]);
 kg(spine,gemGeo([[0,0],[.1,.12],[0,.24]],6),PL,[0,.56,.56],[Math.PI/2,0,0],[1.5,.5,1.5]);
 kg(spine,gemGeo([[0,0],[.42,0],[.47,.05],[.46,.12],[0,.13]],10),GO,[0,.1,0]);
 kg(spine,gemGeo([[0,0],[.1,.06],[0,.12]],4),JW,[0,.15,.46],[Math.PI/2,0,0],[1.5,.6,1.5]);
 kg(hips,gemGeo([[.45,-.12],[.48,-.04],[.4,.02],[0,.04]],10),ST2);
 for(const a of arms){const z=a.userData.s*.2;kg(a,gemGeo([[.36,0],[.4,.1],[.3,.24],[0,.32]],8),ST,[0,-.04,0],[0,0,z],[.74,.8,.74]);kg(a,gemGeo([[.38,0],[.42,.03],[.42,.07],[.38,.1]],8),GO,[0,-.04,0],[0,0,z],[.74,.8,.74])}
 for(const l of legs){const j=l.userData.lower,lo=l.userData.lowerLen;kg(j,gemGeo([[0,0],[.2,0],[.26,.05],[.25,.16],[.21,.26],[0,.26]],6),ST2,[0,-lo,.04],[0,0,0],[1,1,1.25]);kg(j,gemGeo([[.27,0],[.31,.04],[.3,.12],[.26,.14]],6),GO,[0,-lo+.2,.01],[0,0,0],[1,1.1,1.1])}
/* Warm fire-toned trim and a gold chest gem; the silver knight silhouette stays the same. */
{const warm=gemMat('#ffad5e','#a43818',1.0),gold=gemMat('#fbd568','#a86113',1.2);for(const i of[1,12,14,16,18])knightGear[i].material=warm;knightGear[7].material=gold}
 for(const o of knightGear.splice(4,2))o.removeFromParent(); /* the old thin plume: the crest replaces it */
 hlKnight(h,knightGear);
 return knightGear;
}
const knightGear=dressKnight(hero);
const setKnight=on=>knightGear.forEach(o=>o.visible=on);
// archer scout gear (tlw pick C, 2026-12-02; hood swapped for the feather cap, take 2 pick C): feather cap + scarf collar, short cloak, bandolier, quiver, bracers, boots. Built for hero (title/game) and hero2 (class pick).
function dressScout(h){const out=[],{neck,spine,hips,arms,legs}=h.parts;
 const MO=gemMat('#3fbf8a','#115c45',.9),MO2=gemMat('#2a8f6c','#0b3d30',.9),DK=gemMat('#3a4170','#0b0f1e',.5),LE=gemMat('#c9965f','#5c3a1e',.5),LE2=gemMat('#9c6b3a','#3d2412',.4),GO=gemMat('#FBBF24','#8a5a08',1.2),PL=gemMat('#ff6b8a','#9b1b3c',.9);
 const kg=(par,geo,mt,p=[0,0,0],r=[0,0,0],s=[1,1,1])=>{const o=new THREE.Mesh(geo,mt);o.position.set(...p);o.rotation.set(...r);o.scale.set(...s);o.castShadow=true;par.add(o);out.push(o);return o};
 const GR=gemMat('#4ade80','#166534',.9),GR2=gemMat('#22a85a','#0e3d22',.9);
 kg(neck,gemGeo([[.5,.3],[.54,.5],[.4,.72],[.16,.86],[0,.9]],10),GR,[0,.02,0]);
 kg(neck,gemGeo([[.62,.28],[.7,.32],[.68,.38],[.5,.36]],10),GR2,[0,.02,0]);
 kg(neck,gemGeo([[0,0],[.17,.06],[.12,.32],[0,.42]],6),GR,[0,.78,-.2],[-1.7,0,0]);
 for(let i=0;i<3;i++)kg(neck,gemGeo([[0,0],[.1,.06],[.08,.4],[0,.62]],4),i%2?PL:GO,[.46,.52,.1-i*.12],[.2-i*.2,0,-1.25-i*.22],[.5,1,.25]);
 kg(neck,gemGeo([[.34,-.02],[.44,.06],[.4,.16],[.28,.2]],10),MO2,[0,-.04,0]);
 const cape=new THREE.Group();cape.position.set(0,.94,-.48);spine.add(cape);
 kg(cape,gemGeo([[0,-.95],[.36,-.9],[.58,-.62],[.52,-.3],[.36,-.04],[0,0]],8),MO,[0,0,0],[0,0,0],[1,1,.12]);
 kg(spine,gemGeo([[.5,.4],[.6,.8],[.46,1.02],[0,1.12]],10),MO2,[0,-.005,0],[0,0,0],[1.06,.875,1.06]);
 kg(spine,gemGeo([[.65,0],[.7,.05],[.7,.12],[.65,.17]],10),LE,[0,.5,0],[0,0,.5]);
 kg(spine,gemGeo([[0,0],[.42,0],[.47,.05],[.46,.12],[0,.13]],10),LE2,[0,.1,0]);
 kg(spine,gemGeo([[0,0],[.1,.06],[0,.12]],4),GO,[0,.15,.46],[Math.PI/2,0,0],[1.5,.6,1.5]);
 kg(hips,gemGeo([[.46,-.2],[.5,-.06],[.38,.02],[0,.04]],10),MO2);
 const q=new THREE.Group();q.position.set(-.3,.6,-.52);q.rotation.set(-.15,0,.5);spine.add(q);
 kg(q,new THREE.CylinderGeometry(.14,.14,.7,7),LE);kg(q,gemGeo([[.15,0],[.18,.05],[.18,.12],[.15,.16]],7),GO,[0,.3,0]);
 for(let i=0;i<3;i++)kg(q,gemGeo([[0,0],[.05,.06],[.05,.26],[0,.34]],4),PL,[(i-1)*.07,.5,(i%2)*.05],[0,0,(i-1)*.12],[1,1,.5]);
 for(const l of legs){const j=l.userData.lower,lo=l.userData.lowerLen;kg(j,gemGeo([[0,0],[.2,0],[.26,.05],[.25,.16],[.21,.26],[0,.26]],6),LE2,[0,-lo,.04],[0,0,0],[1,1,1.25]);kg(j,gemGeo([[.27,0],[.31,.04],[.3,.12],[.26,.14]],6),MO2,[0,-lo+.2,.01],[0,0,0],[1,1.1,1.1])}
 for(const i of[7,5,4,3,1])out.splice(i,1)[0].removeFromParent(); /* old band, small feathers and cloak: the brim, big feather and scarf replace them */
 out[0].scale.set(1.04,1.09,1.04);
 hlScout(h,out);
 return out}
const scoutGear=dressScout(hero);dressScout(hero2);
const setScout=on=>scoutGear.forEach(o=>o.visible=on);
/* Veya (spore alchemist) gear: layered botanical bodice, glowing chest vial, petal skirt, belt pouches, alchemist boots, plus hlVeya hat/bloom/coattails/staff */
function dressVeya(h){const out=[],{neck,spine,hips,legs}=h.parts;
 const JD=gemMat('#96f77b','#07764b',.95),JD2=gemMat('#2fbf84','#064859',.9),VI=gemMat('#ae86ff','#3b1c70',.9),PL=gemMat('#582b88','#1c0e38',.85),BR=gemMat('#ffdd71','#ae4615',1.15),PK=gemMat('#ff7ab8','#9c1457',1.1);
 const kg=(par,geo,mt,p=[0,0,0],r=[0,0,0],s=[1,1,1])=>{const o=new THREE.Mesh(geo,mt);o.position.set(...p);o.rotation.set(...r);o.scale.set(...s);o.castShadow=true;par.add(o);out.push(o);return o};
 const shard=new THREE.OctahedronGeometry(1);
 kg(neck,gemGeo([[.34,-.02],[.45,.06],[.42,.15],[.30,.19]],10),JD2,[0,-.04,0]); /* leafy collar */
 kg(spine,gemGeo([[.48,.38],[.59,.78],[.46,1.02],[0,1.12]],10),PL,[0,-.005,0],[0,0,0],[1.06,.88,1.06]); /* alchemist bodice */
 kg(spine,gemGeo([[0,0],[.13,.08],[.15,.22],[.07,.32],[0,.36]],6),JD,[0,.50,.54],[.12,0,0],[1.15,1.15,.85]); /* glowing chest venom vial */
 kg(spine,gemGeo([[0,0],[.09,.04],[.09,.1],[0,.12]],6),BR,[0,.82,.58],[.12,0,0]); /* vial cork/rim */
 kg(spine,gemGeo([[0,0],[.43,0],[.48,.05],[.47,.12],[0,.13]],10),BR,[0,.1,0]); /* brass belt */
 kg(spine,gemGeo([[0,0],[.11,.06],[0,.12]],4),PK,[0,.15,.48],[Math.PI/2,0,0],[1.4,.6,1.4]); /* berry belt gem */
 for(const sd of[-1,1])kg(spine,new THREE.CylinderGeometry(.09,.11,.24,6),JD,[sd*.46,.16,.18],[0,0,-sd*.2]); /* waist spore vials */
 for(let i=0;i<9;i++){const a=i*Math.PI*2/9;const m=kg(hips,shard,i%2?JD:VI,[Math.sin(a)*.45,.08,Math.cos(a)*.43],[-.43,a,0],[.28,.46,.17]);m.rotation.order='YXZ'} /* petal skirt */
 for(const l of legs){const j=l.userData.lower,lo=l.userData.lowerLen;kg(j,gemGeo([[0,0],[.2,0],[.26,.05],[.25,.16],[.21,.26],[0,.26]],6),PL,[0,-lo,.04],[0,0,0],[1,1,1.25]);kg(j,gemGeo([[.27,0],[.31,.04],[.3,.12],[.26,.14]],6),JD,[0,-lo+.2,.01],[0,0,0],[1,1.1,1.1])}
 const extra=hlVeya(h,out);out.extra=extra;
 return out}
/* Rook (arc engineer) gear: domed steel helm, armored chestplate, brass belt, hip tassets, heavy engineer boots, plus hlRook visor/horns/coils/gauntlets/cape */
function dressRook(h){const out=[],{neck,spine,hips,legs}=h.parts;
 const ST=gemMat('#5c638c','#131736',.95),ST2=gemMat('#373d60','#0b0e24',.85),BR=gemMat('#ffdd71','#ae4615',1.15),VL=gemMat('#b8ffff','#0096d6',1.3);
 const kg=(par,geo,mt,p=[0,0,0],r=[0,0,0],s=[1,1,1])=>{const o=new THREE.Mesh(geo,mt);o.position.set(...p);o.rotation.set(...r);o.scale.set(...s);o.castShadow=true;par.add(o);out.push(o);return o};
 kg(neck,gemGeo([[0,-.08],[.50,-.06],[.58,.18],[.60,.46],[.54,.72],[.34,.92],[0,1.0]],10),ST); /* engineer dome helm */
 kg(neck,gemGeo([[.48,.02],[.58,.06],[.60,.14],[.56,.18]],10),BR); /* collar ring */
 kg(spine,gemGeo([[.50,.38],[.62,.80],[.48,1.02],[0,1.12]],10),ST,[0,-.005,0],[0,0,0],[1.08,.88,1.08]); /* heavy chestplate */
 kg(spine,gemGeo([[0,0],[.44,0],[.50,.05],[.48,.13],[0,.14]],10),BR,[0,.1,0]); /* utility belt */
 kg(spine,gemGeo([[0,0],[.12,.06],[0,.12]],4),VL,[0,.16,.50],[Math.PI/2,0,0],[1.5,.6,1.5]); /* belt capacitor */
 kg(hips,gemGeo([[.47,-.14],[.50,-.04],[.42,.02],[0,.04]],10),ST2); /* hip tassets */
 for(const l of legs){const j=l.userData.lower,lo=l.userData.lowerLen;kg(j,gemGeo([[0,0],[.21,0],[.27,.06],[.26,.17],[.22,.27],[0,.27]],6),ST2,[0,-lo,.04],[0,0,0],[1,1,1.28]);kg(j,gemGeo([[.28,0],[.32,.04],[.31,.12],[.27,.14]],6),BR,[0,-lo+.2,.01],[0,0,0],[1,1.1,1.1])}
 hlRook(h,out);
 return out}
const veyaGear=dressVeya(hero),rookGear=dressRook(hero);dressVeya(hero4);dressRook(hero5);dressBram(hero6);dressSable(hero7);dressKI(hero8,'koa');dressKI(hero9,'iris');dressKiln(hero10);dressWing(hero11,'vex');dressWing(hero12,'lumi');
/* the outfits that only one hero wears, all on your own model; setGear shows one of them, or none */
const GEAR={veya:veyaGear,rook:rookGear,bram:dressBram(hero),sable:dressSable(hero),koa:dressKI(hero,'koa'),iris:dressKI(hero,'iris'),kiln:dressKiln(hero),vex:dressWing(hero,'vex'),lumi:dressWing(hero,'lumi')},setGear=c=>{for(const k in GEAR)GEAR[k].forEach(o=>o.visible=k===c);kilnStature(hero,c==='kiln')};
setGear(null);hero.update(0);
sword.scale.setScalar(1.35); /* weapons read from the match camera too */
const battleWarden=buildDuskWarden(hero),pickWarden=buildDuskWarden(hero3);pickWarden.show(true);
{const ms=[];for(const h of HEROES)h.g.traverse(o=>{if(o.isMesh&&o.material.isShaderMaterial)ms.push(o)});ms.forEach(o=>addHull(o,.1,OL_BLACK))} // black outline on the hero gems + gear
const bow=new THREE.Group();bow.position.set(0,HAND,0);bow.scale.setScalar(1.3);elL.add(bow);
const bowPts=[];for(let i=0;i<=12;i++){const th=-1.15+2.3*i/12;bowPts.push(new THREE.Vector3(0,-(Math.cos(th)-.75)*.32,Math.sin(th)*.62))}
{const limb=new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(bowPts),24,.045,5),gemMat('#FBBF24','#8a5a08',1));limb.castShadow=true;bow.add(limb)}
const bowLimb=bow.children.find(o=>o.isMesh),limbPos=bowLimb.geometry.attributes.position,limbRest=limbPos.array.slice();
const stringGeo=new THREE.BufferGeometry().setFromPoints([bowPts[0],bowPts[0].clone().lerp(bowPts[12],.5),bowPts[12]]);
bow.add(new THREE.Line(stringGeo,new THREE.LineBasicMaterial({color:0xf5e6c8})));
const ARROW_PROF=[[0,0],[.1,.02],[.11,.08],[.04,.18],[.03,.55],[.13,.62],[.14,.72],[.07,.86],[0,1]];
const arrowG=gemGeo(ARROW_PROF,5).rotateX(Math.PI/2).translate(0,0,-.5);
const ARROW_M={};ELS.forEach(k=>ARROW_M[k]=gemMat(EL[k].blade[0],EL[k].blade[1],1.5));
const TRAIL_M={},trailG=new THREE.OctahedronGeometry(.09);ELS.forEach(k=>TRAIL_M[k]=new THREE.MeshBasicMaterial({color:EL[k].hex,transparent:true,opacity:.85,blending:THREE.AdditiveBlending,depthWrite:false}));ARROW_M.gem=gemMat('#fff6dc','#cf9226',1.5);TRAIL_M.gem=new THREE.MeshBasicMaterial({color:0xffe2a0,transparent:true,opacity:.85,blending:THREE.AdditiveBlending,depthWrite:false});TRAIL_M.gold=new THREE.MeshBasicMaterial({color:0xf5c76b,transparent:true,opacity:.85,blending:THREE.AdditiveBlending,depthWrite:false});
// ===== batching + pooling (the mobile-game particle trick): every trail / ember / shard that shares a geometry+material is one
// InstancedMesh = one draw call, and the stand-in Object3Ds are reused instead of new Meshes per hit (no GC hitches)
const BATCHES=new Map(),OBJP=[];
function bp(geo,mat){const k=geo.uuid+mat.uuid;let b=BATCHES.get(k);if(!b){b={geo,mat,im:null,cap:0,items:[]};BATCHES.set(k,b)}
  const o=OBJP.pop()||new THREE.Object3D();o.position.set(0,0,0);o.rotation.set(0,0,0);o.scale.set(1,1,1);o.visible=true;o.__b=b;o.__i=b.items.length;b.items.push(o);return o}
function bfree(o){const b=o.__b;if(!b)return false;const it=b.items,last=it.pop();if(last!==o){it[o.__i]=last;last.__i=o.__i}o.__b=null;OBJP.push(o);return true}
function bflush(){for(const b of BATCHES.values()){const it=b.items,n=it.length;if(n>b.cap){if(b.im){scene.remove(b.im);b.im.dispose()}b.cap=Math.max(64,2**Math.ceil(Math.log2(n)));
    b.im=new THREE.InstancedMesh(b.geo,b.mat,b.cap);b.im.frustumCulled=false;b.im.instanceMatrix.setUsage(THREE.DynamicDrawUsage)}
  if(!b.im)continue;if(!b.im.parent)scene.add(b.im);let c=0;for(let i=0;i<n;i++){const o=it[i];if(!o.visible)continue;o.updateMatrix();b.im.setMatrixAt(c++,o.matrix)}b.im.count=c;b.im.instanceMatrix.needsUpdate=true}}
function bclear(){for(const b of BATCHES.values()){for(const o of b.items){o.__b=null;OBJP.push(o)}b.items.length=0;if(b.im)b.im.count=0}}
function trail(x,y,z,el,life=.28,sc=1){if(fx.length>420)return;const m=bp(trailG,TRAIL_M[el]);m.position.set(x+rnd(-.06,.06),y+rnd(-.06,.06),z+rnd(-.06,.06));m.scale.setScalar(sc);m.rotation.set(rnd(0,3),rnd(0,3),0);fx.push({m,t:0,life,kind:'trail',s0:sc})}
const nock=new THREE.Mesh(gemGeo(ARROW_PROF,5).scale(.85,.85,.85).rotateX(Math.PI),ARROW_M.fire);bow.add(nock);
let HEAT_R=null;
// tumble shot charged: the bow glows gold
const BOWGLOW_M=new THREE.MeshBasicMaterial({color:0xffc94a,transparent:true,opacity:.6,blending:THREE.AdditiveBlending,depthWrite:false}),bowGlow=new THREE.Group();bow.children.forEach(c=>{if(c.isMesh&&c!==nock){const g=new THREE.Mesh(c.geometry,BOWGLOW_M);g.position.copy(c.position);g.rotation.copy(c.rotation);g.scale.copy(c.scale).multiplyScalar(1.25);bowGlow.add(g)}});bowGlow.visible=false;bow.add(bowGlow);
const APOSE={th:.7,sil:0}; /* silhouette removed (Charlie) */
const IMP=new URLSearchParams(location.search).get('imp')||'4'; // Charlie picked glowing cracks
/* archer polish while Charlie picks: ?ao= arrow outline (0 none, A thin black, B bold black, C white), ?ultf= starfall finale (O none, A giant arrow, B light bloom, C chain re-detonation, D implode + blast) */
const AO=new URLSearchParams(location.search).get('ao')||'M',ULTF=new URLSearchParams(location.search).get('ultf')||'A',AO_W={A:.035,B:.07,C:.06,M:.1} /* Charlie picked the giant-arrow finale and the bold black arrow outline, bolder (.07 -> .1) */,OL_WHITE=silM(0xffffff);
function arrowOL(m){if(AO==='0')return;addHull(m,AO_W[AO]||.05,AO==='C'?OL_WHITE:OL_BLACK)}
let IMPS=[];
function ultCenter(){const pool=enemies.filter(e=>e.state!=='spawn'&&e.state!=='dead');let bx=P.x+Math.sin(P.face)*6,bz=P.z+Math.cos(P.face)*6,bc=-1;for(const a of pool){const c=pool.filter(b=>Math.hypot(a.x-b.x,a.z-b.z)<5).length;if(c>bc){bc=c;bx=a.x;bz=a.z}}return[clamp(bx,-ARENA+1,ARENA-1),clamp(bz,-ARENA+1,ARENA-1)]}
function ultHit(x,z,R,dmg,kb){for(const e of [...enemies]){if(e.state==='spawn'||e.state==='dead')continue;if(Math.hypot(e.x-x,e.z-z)<R+e.T.r)hitEnemy(e,dmg,{x,z,kb,el:P.el,bonus:1,kind:'storm'})}for(const r of [...rocks])if(r.state!=='dead'&&Math.hypot(r.x-x,r.z-z)<R+r.T.r)hitRock(r,dmg)}
function ultShards(x,z,n,sp0,sp1){for(let i=0;i<n;i++){const m2=new THREE.Mesh(shardG,ARROW_M.gem),a=Math.random()*6.28,sp=rnd(sp0,sp1);m2.position.set(x,rnd(.5,1.5),z);m2.scale.setScalar(rnd(1.2,2.2));scene.add(m2);shards.push({m:m2,vx:Math.cos(a)*sp,vz:Math.sin(a)*sp,vy:rnd(4,9),rx:rnd(-9,9),rz:rnd(-9,9),t:0,life:rnd(.6,1.1)})}}
function ultFinale(){const[x,z]=ultCenter(),col=EL[P.el].hex,imps=IMPS;IMPS=[];
  if(ULTF==='A'){const bm=new THREE.Mesh(arrowG,ARROW_M.gem);bm.rotation.x=Math.PI/2;bm.scale.setScalar(7);bm.position.set(x,34,z);scene.add(bm);arrowOL(bm);falls.push({m:bm,x,z,y:34,el:P.el,dmg:170,r:5,big:1,star:0,fin:1,crown:1});ringFx(x,z,0xf5c76b,3,5,1.1,.9);sfx('bow')}
  if(ULTF==='B'){const bm=new THREE.Mesh(BEAM_G,new THREE.MeshBasicMaterial({color:0xfff1c4,transparent:true,opacity:.85,blending:THREE.AdditiveBlending,depthWrite:false}));bm.position.set(x,15,z);bm.scale.set(1.3,30,1.3);scene.add(bm);fx.push({m:bm,t:0,life:.9,kind:'ubeam'});
    for(let i=0;i<8;i++)streakFx(x,1,z,i*Math.PI/4,7,{w:1.4,life:.5});ringFx(x,z,0xffffff,.3,3.2,.3,.95);ringFx(x,z,col,.3,6.5,.55,.85);ringFx(x,z,0xf5c76b,.3,9.5,.85,.6);ultShards(x,z,22,3,9);for(let i=0;i<20;i++)ember(x+rnd(-3,3),rnd(.2,3),z+rnd(-3,3));
    $('flash').animate([{opacity:.5},{opacity:0}],{duration:450});shake=Math.max(shake,.7);hs(.12);sfx('slam');ultHit(x,z,6,140,16)}
  if(ULTF==='C'){imps.sort((a,b)=>Math.hypot(a[0]-x,a[1]-z)-Math.hypot(b[0]-x,b[1]-z));imps.forEach((q,i)=>setTimeout(()=>{ringFx(q[0],q[1],col,.3,2.8,.35,.9);ringFx(q[0],q[1],0xffffff,.2,1.4,.25,.8);for(let j=0;j<4;j++)ember(q[0]+rnd(-.6,.6),rnd(.2,1),q[1]+rnd(-.6,.6));ultHit(q[0],q[1],2.2,35,6);sfx('arrowHit');shake=Math.max(shake,.1)},i*55));
    setTimeout(()=>{ringFx(x,z,0xffffff,.4,8,.6,.9);ringFx(x,z,col,.4,6,.5,.9);ultShards(x,z,16,3,8);$('flash').animate([{opacity:.4},{opacity:0}],{duration:400});shake=Math.max(shake,.6);hs(.1);sfx('slam');ultHit(x,z,5.5,100,14)},imps.length*55+120)}
  if(ULTF==='D'){const w=new THREE.Mesh(BOMB_RG,HZM(0xffffff,.9));w.rotation.x=-Math.PI/2;w.position.set(x,.2,z);fadeFx(w,.34,9,.3,.9);sfx('rumble');
    setTimeout(()=>{const b=new THREE.Mesh(HZ_BALL,HZM(col,.85));b.position.set(x,1,z);fadeFx(b,.5,.3,6.5,.9);const w2=new THREE.Mesh(BOMB_RG,HZM(0xffffff,.95));w2.rotation.x=-Math.PI/2;w2.position.set(x,.2,z);fadeFx(w2,.5,.3,11,.95);ultShards(x,z,30,5,12);for(let i=0;i<26;i++)ember(x+rnd(-4,4),rnd(.2,3),z+rnd(-4,4));$('flash').animate([{opacity:.6},{opacity:0}],{duration:500});shake=Math.max(shake,.9);hs(.14);sfx('slam');ultHit(x,z,8,160,22)},340)}}
const IMPM=()=>new THREE.MeshBasicMaterial({color:0xffd27a,transparent:true,opacity:.9,blending:THREE.AdditiveBlending,depthWrite:false,side:THREE.DoubleSide}),DISK_G=new THREE.CircleGeometry(1,32),CRACK_B=new THREE.BoxGeometry(1,.02,1);
function fadeFx(m,life,s0,s1,o=.9){m.material.opacity=o;scene.add(m);fx.push({m,mat:m.material,t:0,life,kind:'fade',s0,s1,o})}
function starImpact(x,z){ // starfall landing effects (?imp=1..4 while Charlie picks)
  if(IMP==='1'){for(let i=0;i<8;i++)streakFx(x,.7,z,i*Math.PI/4+rnd(-.1,.1),i%2?1.8:3,{w:i%2?.5:.8,life:.32});for(let i=0;i<6;i++)ember(x+rnd(-.5,.5),rnd(.3,1),z+rnd(-.5,.5))}
  if(IMP==='2'){for(let i=0;i<7;i++){const m=new THREE.Mesh(shardG,shardMat(['#ffe8b0','#d39a2a'])),a=rnd(0,6.28),sp=rnd(3,6);m.position.set(x,.5,z);m.scale.setScalar(rnd(.8,1.3));scene.add(m);shards.push({m,vx:Math.cos(a)*sp,vz:Math.sin(a)*sp,vy:rnd(4,7),rx:rnd(-8,8),rz:rnd(-8,8),t:0,life:rnd(.6,.9)})}
    const d=new THREE.Mesh(DISK_G,IMPM());d.rotation.x=-Math.PI/2;d.position.set(x,.06,z);fadeFx(d,.25,.4,1.4,.6)}
  if(IMP==='3'){streakFx(x,1.1,z,0,4.2,{w:1.1,life:.3});streakFx(x,1.1,z,Math.PI/2,4.2,{w:1.1,life:.3});streakFx(x,1.1,z,Math.PI/4,1.8,{w:.5,life:.25});streakFx(x,1.1,z,-Math.PI/4,1.8,{w:.5,life:.25});
    const d=new THREE.Mesh(DISK_G,IMPM());d.rotation.x=-Math.PI/2;d.position.set(x,.06,z);fadeFx(d,.5,.6,2.2,.55)}
  if(IMP==='4'){const n=6,a0=rnd(0,6.28);for(let i=0;i<n;i++){const a=a0+i/n*6.28+rnd(-.2,.2),L=rnd(1.4,2.4),m=new THREE.Mesh(CRACK_B,IMPM());m.position.set(x+Math.sin(a)*L/2,.07,z+Math.cos(a)*L/2);m.rotation.y=a;m.scale.set(.09,1,L);fadeFx(m,.7,1,1,.95)}
    const d=new THREE.Mesh(DISK_G,IMPM());d.rotation.x=-Math.PI/2;d.position.set(x,.06,z);fadeFx(d,.3,.3,.9,.7);for(let i=0;i<5;i++)ember(x+rnd(-.4,.4),rnd(.2,.8),z+rnd(-.4,.4))}}
const RFX=new URLSearchParams(location.search).get('rfx')||'B',BEAM_G=new THREE.CylinderGeometry(1,1,1,8,1,true); // starfall rain: Charlie picked star trails (B) // starfall stance (Charlie picked 40° low arc + silhouette): side-on, bow arm 40° up, dark silhouette against the sky
// starfall charge visuals (Charlie picked light gathering + ground sigil): gold sparks pulled into a growing orb at the arrow tip, a spinning gold ring under the archer
const CV=new THREE.Vector3(),CF={orb:null,ring:null,ring2:null};
const cfM=o=>new THREE.MeshBasicMaterial({color:0xffd27a,transparent:true,opacity:o,blending:THREE.AdditiveBlending,depthWrite:false});
function cfMake(){if(CF.orb)return;CF.orb=new THREE.Mesh(new THREE.IcosahedronGeometry(.3,1),cfM(.9));
  CF.ring=new THREE.Mesh(ringG,cfM(.8));CF.ring.rotation.x=-Math.PI/2;CF.ring2=new THREE.Mesh(new THREE.RingGeometry(.55,.6,6),cfM(.9));CF.ring2.rotation.x=-Math.PI/2;
  for(const k in CF){CF[k].visible=false;CF[k].renderOrder=8;scene.add(CF[k])}}
function chargeFxEnd(){if(CF.orb)for(const k in CF)CF[k].visible=false}
function chargeFx(ch,dt){cfMake();nock.getWorldPosition(CV);const th=APOSE.th,f=P.face,tx=CV.x+Math.sin(f)*Math.cos(th)*1.1,ty=CV.y+Math.sin(th)*1.1,tz=CV.z+Math.cos(f)*Math.cos(th)*1.1,pul=1+.15*Math.sin(TM.t*30);
  for(let i=0;i<2;i++){const a=rnd(0,6.28),r=rnd(2.5,4.5),e=rnd(-1,1.5),m=new THREE.Mesh(trailG,TRAIL_M.gold);m.position.set(tx+Math.sin(a)*r,ty+e,tz+Math.cos(a)*r);scene.add(m);fx.push({m,t:0,life:.35,kind:'suck',tx,ty,tz})}
  CF.orb.visible=true;CF.orb.position.set(tx,ty,tz);CF.orb.scale.setScalar((.3+.8*ch)*pul);CF.orb.rotation.y+=dt*6;
  const rs=1.2+2.2*ch;CF.ring.visible=CF.ring2.visible=true;CF.ring.position.set(P.x,.08,P.z);CF.ring.scale.setScalar(rs);CF.ring.rotation.z+=dt*2;CF.ring2.position.set(P.x,.1,P.z);CF.ring2.scale.setScalar(rs*1.6);CF.ring2.rotation.z-=dt*3}
function skyShot(){chargeFxEnd();const th=APOSE.th,f=P.face,dir=new THREE.Vector3(Math.sin(f)*Math.cos(th),Math.sin(th),Math.cos(f)*Math.cos(th));nock.getWorldPosition(CV); // the big arrow leaves along the 40° aim
  const a=new THREE.Mesh(arrowG,ARROW_M.gem);a.rotation.x=-Math.PI/2;a.scale.setScalar(4.5);arrowOL(a);const m=new THREE.Group();m.add(a);m.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),dir);m.position.copy(CV);scene.add(m); // the one big arrow into the sky
  const sf={m,t:0,life:6,kind:'sky',dir};fx.push(sf);G.skyFx=sf;G.skyBurstAt=null;ringFx(P.x,P.z,0xf5c76b,.4,3.2,.45,.9);ringFx(P.x,P.z,0xffffff,.3,1.8,.3,.8);shake=Math.max(shake,.45);sfx('bow');sfx('slam');
  $('flash').animate([{opacity:.35},{opacity:0}],{duration:350})}
function setString(draw){const p=stringGeo.attributes.position,mid=bowPts[0].y+draw*.42;p.setXYZ(1,0,mid,0);p.needsUpdate=true;nock.position.set(0,mid,0);nock.visible=draw>.05}
setString(0);
const backBow=new THREE.Group(),bbMid=new THREE.Group(),bbIn=new THREE.Group();bbIn.rotation.x=-Math.PI/2;bbMid.rotation.y=Math.PI/2;bbMid.add(bbIn);backBow.add(bbMid); // bow lies flat on the back, curve facing sideways
bow.children.forEach(c=>{if(c!==nock)bbIn.add(c.clone())});backBow.scale.setScalar(1.35);backBow.position.set(0,.72,-.87);backBow.rotation.set(0,0,.75);backBow.visible=false;spine.add(backBow);hero.sheathed=()=>backSword.visible||backBow.visible; /* a weapon on the back holds the cape down */ // landing archer: bow slung on the back
const bow2=new THREE.Group();bow2.position.set(0,HAND,0);bow2.scale.setScalar(1.3);hero2.parts.elbows[0].add(bow2);bow.children.forEach(c=>{if(c.isMesh&&c!==nock){const m=c.clone();m.geometry=c.geometry.clone();bow2.add(m)}});const bow2Limb=bow2.children[0],limb2Pos=bow2Limb.geometry.attributes.position,limb2Rest=limb2Pos.array.slice(),arm2Home={r:hero2.parts.arms[1].position.clone(),l:hero2.parts.arms[0].position.clone()};
const string2=new THREE.BufferGeometry().setFromPoints([bowPts[0],bowPts[0].clone().lerp(bowPts[12],.5),bowPts[12]]);bow2.add(new THREE.Line(string2,new THREE.LineBasicMaterial({color:0xf5e6c8})));
const nock2=new THREE.Mesh(nock.geometry,ARROW_M.gem);nock2.visible=false;bow2.add(nock2);const flyA=new THREE.Mesh(nock.geometry,ARROW_M.gem);flyA.visible=false;scene.add(flyA);
const PK={ik:null,fly:0,shot:false,wasRel:false},PICK_M=ARROW_M.gem;

const WEAP={sword:{range:3,reach:2.7,cd:.2,len:.4,dmg:48},bow:{range:16,cd:.09,len:.5,dmg:36}}; /* basic attacks buffed ~1.8x: skills were doing all the work */
const P={x:0,z:0,vx:0,vz:0,kx:0,kz:0,face:Math.PI,hp:100,max:100,inv:0,hurtT:0,alive:true,deadT:0,weapon:'sword',elMode:'gem',el:'gem',cd:.4,atkT:-1,tgt:null,fired:false,
  roll:0,rollCD:0,rdx:0,rdz:1,burn:0,burnTick:0,chill:0,venom:0,venomN:0,shock:0,shockGold:false,cond:0,combo:0,comboT:0,heartT:0,lv:1,xp:0,need:7,charge:0,swings:0,spinT:0,novaT:0,rollMax:.95,stormT:0,stormN:0,stormAcc:0,slots:[],acd:{},dashT:0,whirlT:0,quakeT:0,dHit:new Set(),buff:null,shield:0,xT:0,mv:null};
const U={critd:0,eagle:0,fan:0,rain:0,snipe:0,leap:0,gnova:0,dmg:0,speed:0,multi:0,pierce:0,arc:0,spin:0,hp:0,move:0,crit:0,status:0,magnet:0,roll:0,nova:0,orbit:0,bolt:0,pulse:0,meteor:0,turret:0,dashs:0,whirl:0,quake:0,xslash:0,xmark:0,triplex:0,rush:0,rising:0,blink:0,cleave:0};
// growth: every level adds 5% attack; skills hit harder and come back sooner as you level, so late game they out-scale basic attacks
const ATKM=()=>(1+.05*(P.lv-1))*solDamage()*(typeof rookDmg==='function'?rookDmg():1)*kitDmg()*(G.mode==='royale'?royalePowerMult():1),SKM=()=>1.4+.02*(P.lv-1),CDM=()=>Math.max(.3,1-.006*(P.lv-1)),KEYS='ERCXVG',SLOTS=6;
const moveSP=()=>7.2*(1+.12*U.move)*(P.chill>0?.65:1)*(P.venom>0?(P.venomN>=3?.82:.88):1)*(P.shock>0?.78:P.cond>0?.90:1)*(P.buff&&P.buff.type==='haste'?1.35:1)*solHaste()*(typeof rookSpeed==='function'?rookSpeed():1)*kitSpeed()*(G.mode==='royale'?royaleSpeedMult():1);
const rangeOf=()=>G.mode==='royale'?royaleRange():P.weapon==='sword'?WEAP.sword.reach+.5*U.arc:WEAP.bow.range+2*U.eagle;
function setWeapon(w,keepLook){P.weapon=w;P.atkT=-1;if(!keepLook){setKnight(w==='sword');setScout(w==='bow');setGear(null)}sword.visible=w==='sword';bow.visible=w==='bow';document.querySelectorAll('#weap .ib').forEach(b=>b.classList.toggle('on',b.dataset.w===w))}
function setElMode(m){P.elMode=m;if(m!=='auto')applyEl(m);document.querySelectorAll('#els .ib').forEach(b=>b.classList.toggle('on',b.dataset.e===m))}
function applyEl(el){if(P.el===el&&bladeM.userData.el===el)return;P.el=el;bladeM.userData.el=el;bladeM.uniforms.uB.value.set(EL[el].blade[0]);bladeM.uniforms.uE.value.set(EL[el].blade[1]);coreM.color.set(EL[el].c);nock.material=ARROW_M[el];
  document.querySelectorAll('#els .ib[data-e]').forEach(b=>b.querySelector('.pick')&&(b.querySelector('.pick').style.display=P.elMode==='auto'&&b.dataset.e===el?'block':'none'))}
const NOVA_I='<path d="M12 2v5M12 17v5M2 12h5M17 12h5M5 5l3.5 3.5M15.5 15.5L19 19M5 19l3.5-3.5M15.5 8.5L19 5"/>',STORM_I='<path d="M6 3v10M12 3v14M18 3v10"/><path d="M3 10l3 3 3-3M9 14l3 3 3-3M15 10l3 3 3-3"/>';
const PRISM_I='<path d="M12 3l6 9-6 9-6-9z"/><path d="M12 3v18M6 12h12" stroke-width="1.4"/><path d="M2 7h3M1 12h3M2 17h3M19 7h3M20 12h3M19 17h3"/>'; // swordsman ultimate icon: a prism with blink streaks
const SOL_ULT_I='<path d="M12 21S4 16 4 10a4 4 0 0 1 8 0 4 4 0 0 1 8 0c0 6-8 11-8 11Zm0-12v7m-3-3h6m-3-11v2"/>';
const VEYA_ULT_I='<path d="M18 4A9 9 0 1 0 21 16Q8 17 18 4ZM6 18Q3 11 11 10Q12 16 6 18ZM18 7V12M15.5 9.5H20.5"/>';
const ROOK_ULT_I='<path d="M12 2L21 7V17L12 22L3 17V7ZM14 6L8 13H12L10 18L16 10H12Z"/>';
function setNovaIcon(cls){
  const n=$('nova');if(!n)return;
  const svg=n.querySelector('svg:not(.gem)');
  if(KIT[cls]){const u=KIT[cls].ult;svg.innerHTML=u.i;n.setAttribute('aria-label',u.name);n.title=u.title}
  else if(cls==='veya'){svg.innerHTML=VEYA_ULT_I;n.setAttribute('aria-label','Night garden');n.title='night garden: grow 3 blooms; venom ticks twice as fast for 6s'}
  else if(cls==='rook'){svg.innerHTML=ROOK_ULT_I;n.setAttribute('aria-label','Overclock');n.title='overclock: sweep a rotating cage of electric beams around you for 5s'}
  else if(cls==='support'){svg.innerHTML=SOL_ULT_I;n.setAttribute('aria-label','Healing standard');n.title='healing standard: raise a banner that heals and shields'}
  else if(cls==='bow'){svg.innerHTML=STORM_I;n.setAttribute('aria-label','Starfall');n.title='starfall: arrows rain on every enemy near you'}
  else{svg.innerHTML=PRISM_I;n.setAttribute('aria-label','Prism step');n.title='prism step: blink through up to 5 enemies, every mark shatters'}
}
const _setW=setWeapon;setWeapon=w=>{_setW(w);setNovaIcon(w)};
setWeapon('sword');applyEl('gem');setElMode('auto');
$('weap').addEventListener('pointerdown',e=>{const b=e.target.closest('.ib');if(b){e.preventDefault();setWeapon(b.dataset.w,true)}});

$('roll').addEventListener('pointerdown',e=>{e.preventDefault();audio();tryRoll()});

