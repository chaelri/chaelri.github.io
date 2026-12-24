/* ---- ult invulnerability removed: ulting heroes take full damage and CC; only non-ult i-frames (e.g. respawn, dive, dash) use inv ---- */
const brInvul=u=>!BR.over&&!BR.fin&&!!u.isBot&&u.state!=='dead'&&u.inv>0;
function brBlocked(u,quiet){return brInvul(u)}
/* eight sides, each ring turned half a step from the last, so it catches the light like the gems do */
const brCloakG=(()=>{const R=[[.05,2.95],[.66,2.62],[1.02,1.75],[.98,.95],[1.26,.06]],N=8,V=[],at=(i,j)=>{const a=(j+(i%2)*.5)/N*Math.PI*2;return[Math.cos(a)*R[i][0],R[i][1],Math.sin(a)*R[i][0]]};
  for(let i=0;i<R.length-1;i++)for(let j=0;j<N;j++){const o=i%2,a=at(i,j),b=at(i,j+1),c=at(i+1,j),d=at(i+1,j+1);V.push(...(o?[a,b,d,a,d,c]:[a,b,c,b,d,c]).flat())}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(V,3));g.computeVertexNormals();return g})(),brCloakE=new THREE.EdgesGeometry(brCloakG,1);
const BR_CLOAK_V='varying vec3 vP;varying float vY;void main(){vec4 m=modelViewMatrix*vec4(position,1.);vP=m.xyz;vY=position.y;gl_Position=projectionMatrix*m;}',
BR_CLOAK_F='uniform float uA,uF,uT,uK;varying vec3 vP;varying float vY;void main(){vec3 n=normalize(cross(dFdx(vP),dFdy(vP)));float r=pow(max(0.,1.-abs(dot(n,normalize(-vP)))),1.8),s=fract(vY*.3-uT*.55),b=smoothstep(.0,.35,s)*(1.-smoothstep(.35,.42,s)),l=max(0.,dot(n,normalize(vec3(-.45,.75,.55))));vec3 c=mix(vec3(.96,.66,.2),vec3(1.,.93,.7),clamp(l*.6+r*.4+b*.3+uF,0.,1.));gl_FragColor=vec4(c,min(.92,(.2+.55*r+.2*l+.3*b)*uK+.45*uF)*uA);}';
function brCloakMake(){
  const g=new THREE.Group(),u={uA:{value:0},uF:{value:0},uT:{value:0},uK:{value:1}},m=new THREE.Mesh(brCloakG,new THREE.ShaderMaterial({uniforms:u,vertexShader:BR_CLOAK_V,fragmentShader:BR_CLOAK_F,transparent:true,depthWrite:false,side:THREE.DoubleSide})),
    e=new THREE.LineSegments(brCloakE,new THREE.LineBasicMaterial({color:0xffe9ad,transparent:true,opacity:0,depthWrite:false}));
  m.renderOrder=4;e.renderOrder=5;g.add(m,e);g.visible=false;return{g,u,e}}
function brCloakTick(c,on,raw){ // in: it closes round them. out: it opens and fades
  const u=c.u,a=u.uA.value;if(!on&&a<.02){u.uA.value=0;u.uF.value=0;c.g.visible=false;return}
  c.g.visible=true;u.uA.value+=((on?1:0)-a)*(1-Math.exp(-(on?14:9)*raw));u.uF.value=Math.max(0,u.uF.value-raw*3.2);u.uT.value+=raw;
  const s=(on?1.35-.35*u.uA.value:1.3-.3*u.uA.value)+u.uF.value*.07;c.g.scale.set(s,1+(s-1)*.4,s);c.g.rotation.y+=raw*.9;u.uK.value=kitCine()?.14:KA.ult||G.starCine?.45:1;c.e.material.opacity=(.95*Math.sqrt(u.uK.value))*u.uA.value} /* thinner in a close-up, so the fight stays readable */
let brMyCloak=null;
function brCloaks(raw){
  const me=BR.me;me.wasUlt=false;
  if(!brMyCloak){brMyCloak=brCloakMake();hero.g.add(brMyCloak.g)}me.cloak=brMyCloak;
  brCloakTick(me.cloak,false,raw);if(me.gold){me.gold=false;document.body.classList.remove('brGold')}
  for(const b of BR.bots){if(b.cloak)brCloakTick(b.cloak,false,raw);if(b.gold){b.gold=false;b.fill.material.color.setHex(b.ally?0x35c88a:0xf0506b)}}
  if(DUEL.on)$('brDuel').children[1].classList.remove('gold')}
function brCloaksClear(){document.body.classList.remove('brGold');if(brMyCloak){brMyCloak.g.visible=false;brMyCloak.u.uA.value=0}}
