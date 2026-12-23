'use strict';
const WARDEN_PLANT_TIME=1.08;
const WARDEN_HIT=.52;
// Right arm, off arm, hip drop, torso lean, and knee bend.
const WARDEN_PLANT=[
  [0,[-.15,-.55,.24,0,0,0,.12]],
  [.20,[-1.45,-.35,.48,-.66,.08,-.08,.40]],
  [.37,[-1.83,-.48,.43,-.91,.07,-.17,.36]],
  [WARDEN_HIT,[.07,-.33,.32,-.42,.24,.27,.8]],
  [.67,[-.03,-.45,.28,-.29,.16,.16,.56]],
  [WARDEN_PLANT_TIME,[-.15,-.55,.24,0,0,0,.12]],
];
function buildDuskWarden(h,{plain=false}={}){
  const {hips,spine,arms,elbows,legs,knees}=h.parts;
  const hipY=hips.position.y;
  const parts=[spine,...arms,...elbows,...legs,...knees];
  const gems=parts.map(part=>part.children.find(child=>child.isMesh));
  const gear=[];
  const material=color=>new THREE.MeshStandardMaterial({color,emissive:color,emissiveIntensity:.13,roughness:.66,side:THREE.DoubleSide,flatShading:true});
  const cloth=material(0x46607c),trim=material(0xd7b174),dark=material(0x282239),lining=material(0x4d365c);
  function add(parent,geometry,mat,x=0,y=0,z=0){
    const mesh=new THREE.Mesh(geometry,mat);
    mesh.position.set(x,y,z);mesh.castShadow=true;
    parent.add(mesh);gear.push(mesh);
    return mesh;
  }
  function folded(parent,edge,center,mat){
    const geometry=new THREE.BufferGeometry();
    const points=edge.flatMap((point,i)=>[center,point,edge[(i+1)%edge.length]]).flat();
    geometry.setAttribute('position',new THREE.Float32BufferAttribute(points,3));
    geometry.computeVertexNormals();
    return add(parent,geometry,mat);
  }
  function shell(parent,profile,mat,start=0,arc=Math.PI*2){
    const mesh=add(parent,new THREE.LatheGeometry(profile.map(([y,r])=>new THREE.Vector2(r,y)),12,start,arc),mat);
    if(profile.length>2)addHull(mesh,.078,OL_BLACK,1,true);
    return mesh;
  }
  function clasp(x,y,z,w,height){
    add(spine,new THREE.OctahedronGeometry(1),trim,x,y,z).scale.set(w,height,.025);
  }
  function skirt(profile,mat){return shell(spine,profile,mat,.29,Math.PI*2-.58)}
  shell(spine,[[-.08,0],[-.08,.40],[.06,.40],[.35,.54],[.70,.635],[.88,.51],[1,.28],[1,0]],cloth);
  shell(spine,[[.89,.35],[1.02,.30],[1.07,.30]],lining);
  shell(spine,[[.06,.415],[.17,.46]],dark);
  shell(spine,[[.156,.457],[.18,.468]],trim);
  clasp(0,.107,.462,.10,.072);
  for(let i=0;i<2;i++){
    shell(arms[i],[[-.35,0],[-.35,.148],[-.19,.205],[0,.16],[.035,.11],[.038,0]],cloth);
    shell(elbows[i],[[-.32,0],[-.31,.12],[-.19,.17],[-.035,.182],[.013,.137],[.014,0]],dark);
    shell(elbows[i],[[-.207,.170],[-.158,.181]],trim);
    shell(legs[i],[[-.34,0],[-.33,.135],[-.20,.205],[.02,.155],[.025,0]],lining);
    shell(knees[i],[[-.32,0],[-.30,.129],[-.19,.158],[-.025,.174],[.027,.139],[.03,0]],dark);
    shell(knees[i],[[-.055,.180],[-.02,.176]],trim);
    addHull(add(knees[i],new THREE.BoxGeometry(.25,.10,.30),dark,0,-.268,.048),.078,OL_BLACK,1,true);
  }
  const cape=new THREE.Group();
  spine.add(cape);
  const steel=material(0x657789), plate=material(0x394758);
  skirt([[-.33,.43],[-.21,.426],[.073,.409]],lining);
  for(const side of [-1,1]){
    const arm=arms[side===-1?0:1];
    for(let layer=0;layer<2;layer++){
      const shoulder=add(arm,new THREE.DodecahedronGeometry(.285-layer*.039),layer?plate:steel,side*.038,-.025-layer*.111,0);
      shoulder.scale.set(1,.49,.97);
      shoulder.rotation.z=side*.34;
      addHull(shoulder,.078,OL_BLACK,1,true);
    }
    folded(spine,[[side*.48,.84,.36],[side*.14,.9,.49],[side*.05,.54,.63],[side*.36,.51,.51]],[side*.24,.69,.69],steel);
    clasp(side*.30,.73,.665,.05,.065);
  }
  for(let row=0;row<3;row++){
    const y=.46-row*.093;
    folded(spine,[[-.28,y+.034,.47],[.28,y+.034,.47],[.24,y-.058,.49],[0,y-.088,.58],[-.24,y-.058,.49]],[0,y,.616],row%2?steel:plate);
  }
  if(plain)folded(cape,[[-.45,.85,-.31],[.45,.85,-.32],[.30,-.46,-.67],[0,-.53,-.74],[-.35,-.43,-.67]],[0,.25,-.70],lining);
  clasp(0,.75,.69,.075,.13);

  const pole=new THREE.Group();
  const wood=material(0x50352b),banner=material(0x906abb);
  add(pole,new THREE.CylinderGeometry(.039,.052,2.03,8),wood,0,.465,0);
  for(const y of [-.50,.22,1.43])add(pole,new THREE.CylinderGeometry(.064,.064,.13,8),trim,0,y,0);
  add(pole,new THREE.OctahedronGeometry(.19),gemMat('#d2b6ff','#5e3c66',.9),0,1.61,0).scale.y=1.4;
  const pennant=new THREE.Group();
  pennant.position.set(.02,1.30,0);pole.add(pennant);
  folded(pennant,[[0,0,0],[.70,-.06,.05],[.94,-.23,-.04],[.70,-.43,.03],[0,-.53,0]],[.42,-.30,.10],banner);
  add(pennant,new THREE.OctahedronGeometry(.105),trim,.40,-.30,.12).scale.set(.76,1.2,.19);
  addHull(pole.children[0],.055,OL_BLACK,1,true);
  if(!plain){hlWarden(h,gear,pennant);pole.scale.setScalar(1.12)} /* portraits stay a clean gem head */
  for(const piece of gear)stampM(piece.material);
  // The planted standard remains visible even when the wearer swaps out.
  const worldPole=pole.clone();
  elbows[1].add(pole);
  pole.position.set(.13,-elbows[1].parent.userData.lowerLen-.02,.075);
  function show(on){
    for(const gem of gems)gem.visible=!on;
    for(const piece of gear)piece.visible=on;
    pole.visible=on;
  }
  function pose(t,raise=0,moving=false){
    arms[1].rotation.set(-.15-.5*raise,0,.24);
    elbows[1].rotation.x=-.55;
    animate(t,moving);
  }
  function animate(t,moving=false){
    pole.rotation.set(.67,0,-.37);
    pennant.rotation.y=Math.sin(t*2.9)*.14;
    cape.rotation.x=(moving?-.13:0)+Math.sin(t*2.2)*.04;
  }
  function plant(elapsed,t){
    const [arm,elbow,spread,reach,drop,lean,bend]=kfLerp(WARDEN_PLANT,elapsed);
    animate(t);
    arms[1].rotation.set(arm,0,spread);
    elbows[1].rotation.set(elbow,0,0);
    arms[0].rotation.set(reach,-.18,-.30);
    elbows[0].rotation.x=-.38;
    hips.position.y=hipY-drop;
    spine.rotation.x=lean;
    for(let i=0;i<2;i++){
      legs[i].rotation.set(-bend*.62,0,(i===0?-1:1)*.16);
      knees[i].rotation.x=bend;
    }
    pole.rotation.x=-arm-elbow-lean;
    pole.rotation.z=-spread-.13;
  }
  const up=new THREE.Vector3(0,1,0),direction=new THREE.Vector3();
  const bodyRotation=new THREE.Quaternion(),handRotation=new THREE.Quaternion();
  function pointPole(x,y,z){
    h.g.getWorldQuaternion(bodyRotation);
    pole.parent.getWorldQuaternion(handRotation).invert();
    direction.set(x,y,z).normalize().applyQuaternion(bodyRotation).applyQuaternion(handRotation);
    pole.quaternion.setFromUnitVectors(up,direction);
  }
  /* basic attack, Charlie picked the wide sweep: draw back, then both hands carry the banner across in one big arc */
  function swing(p,hand){
    const q=clamp(p),draw=easeOut(clamp(q/.24)),sweep=easeOut(clamp((q-.24)/.3)),rec=easeOut(clamp((q-.7)/.3)),angle=hand*(-2*draw+4*sweep)*(1-rec),load=draw*(1-rec);
    arms[1].rotation.set(-1.25,.2,angle*.5);elbows[1].rotation.set(-.35,0,0);
    arms[0].rotation.set(-1.1,0,angle*.4-.3);elbows[0].rotation.x=-.8;
    spine.rotation.set(.22*load,angle*.55,0);hips.rotation.y=angle*.3;hips.position.y-=.2*load;
    for(const knee of knees)knee.rotation.x=.45*load;
    legs[0].rotation.x=-.3*load;
    pointPole(Math.sin(angle),.05,Math.cos(angle));
  }
  function raise(p){
    const lift=easeOut(clamp(p/.62))*(1-easeOut(clamp((p-.72)/.28)));
    arms[1].rotation.set(-.15-2.10*lift,0,.23+.23*lift);
    elbows[1].rotation.set(-.55+.23*lift,0,0);
    arms[0].rotation.set(-.35*lift,0,-.15-.44*lift);
    spine.rotation.x=-.21*lift;
    pointPole(.14*(1-lift),1,.21*(1-lift));
  }
  show(false);
  return {show,pose,plant,swing,raise,animate,worldPole,pole};
}
