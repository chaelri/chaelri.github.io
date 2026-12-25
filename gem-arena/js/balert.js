'use strict';
/* ================= titan attack alerts: looks to choose from (?balert=B..E; A is the game as it is) ================= */
const BQ=new URLSearchParams(location.search),BA={v:(BQ.get('balert')||'A').toUpperCase(),lab:BQ.has('balert')&&BQ.has('zoo'),el:{},ground:null,on:false,atk:''};
const BNAME={slam:'ground slam',burst:'ring of gems',spiral:'gem spiral',rain:'fire rain',dash:'dash',summon:'summon'};
const BHINT={slam:'get out of the circle',burst:'slip between the gems',spiral:'run with the turn',rain:'leave the circles',dash:'step aside',summon:'clear the little ones'};
const BICON={slam:'<circle cx="24" cy="24" r="19"/><path d="M24 11v22M15 25l9 9 9-9"/>',burst:'<circle cx="24" cy="24" r="5"/><path d="M24 4v9M24 35v9M4 24h9M35 24h9M10 10l6 6M32 32l6 6M38 10l-6 6M16 32l-6 6"/>',spiral:'<path d="M24 24c0-4 7-4 7 2 0 9-15 9-15-3 0-15 25-15 25 3 0 22-36 21-36-5"/>',rain:'<path d="M13 6v16M24 14v20M35 6v16"/><path d="M7 41h34"/>',dash:'<path d="M6 24h30M26 12l13 12-13 12M6 12h10M6 36h10"/>',summon:'<path d="M24 8v32M8 24h32"/>'};
const bsvg=a=>`<svg viewBox="0 0 48 48" style="width:100%;height:100%;display:block" fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round" stroke-linejoin="round">${BICON[a]||BICON.summon}</svg>`;
const bdiv=(css,html='')=>{const d=document.createElement('div');d.style.cssText='position:fixed;pointer-events:none;z-index:32;'+css;d.innerHTML=html;document.body.appendChild(d);return d};
function bClear(){for(const k in BA.el)BA.el[k].remove();BA.el={};if(BA.ground){scene.remove(BA.ground);BA.ground=null}BA.on=false}
function bStart(e){bClear();BA.on=true;BA.atk=e.atk;const a=e.atk,name=BNAME[a]||a,v=BA.v;
  if(v==='B'){BA.el.bar=bdiv('left:50%;top:96px;translate:-50% 0;width:min(420px,80vw);display:flex;gap:16px;align-items:center;color:#fff8ec',
    `<span style="width:56px;height:56px;flex:none;color:#ff3b1f;background:#1c1315;padding:8px;display:grid;place-items:center">${bsvg(a)}</span><div style="flex:1;display:flex;flex-direction:column;gap:8px"><b style="font:600 24px/1 Fredoka,sans-serif;text-shadow:0 2px 6px #000">${name}</b><span style="display:block;height:16px;border:3px solid #1c1315;background:rgba(28,19,21,.45)"><i style="display:block;height:100%;width:0;background:#ff3b1f"></i></span></div>`)}
  if(v==='C'){BA.el.edge=bdiv('inset:0;box-shadow:inset 0 0 18vmin 4vmin #ff2412');BA.el.sign=bdiv('left:0;top:0;width:112px;height:112px;translate:-50% -50%;display:grid;place-items:center',
    `<i style="position:absolute;inset:0;border:6px solid #ff3b1f;border-radius:50%"></i><span style="width:76px;height:76px;rotate:45deg;background:#ff3b1f;border:5px solid #1c1315;display:grid;place-items:center"><span style="width:52px;height:52px;rotate:-45deg;color:#fff;display:block">${bsvg(a)}</span></span>`)}
  if(v==='D'){const g=BA.ground=new THREE.Group();scene.add(g);const mk=(geo,o)=>{const m=new THREE.Mesh(geo,new THREE.MeshBasicMaterial({color:WARN,transparent:true,opacity:o,depthWrite:false,depthTest:false,side:THREE.DoubleSide}));m.renderOrder=3;return m},lane=(ang,len,w)=>{const h=new THREE.Group(),m=mk(laneG,.34);m.rotation.x=-Math.PI/2;m.scale.set(w,len,1);m.position.z=len/2;h.add(m);for(const s of[-1,1]){const ed=mk(laneG,.9);ed.rotation.x=-Math.PI/2;ed.scale.set(.12,len,1);ed.position.set(s*w/2,.01,len/2);h.add(ed)}h.rotation.y=ang;g.add(h)};
    g.position.set(e.x,.09,e.z);
    if(a==='burst'){e.o0=Math.random();for(let i=0;i<14;i++)lane((i+e.o0)/14*Math.PI*2,13,.75)}
    if(a==='spiral'){for(let k=0;k<3;k++)for(let j=0;j<14;j++){const t=j/14,m=mk(new THREE.CircleGeometry(.28+t*.45,12),.75-t*.35),ang=k*2.094+t*4.2,r=2.4+t*8.5;m.rotation.x=-Math.PI/2;m.position.set(Math.sin(ang)*r,0,Math.cos(ang)*r);g.add(m)}g.userData.spin=true}
    if(a==='rain')for(const h of hazards)if(h.kind==='bomb'){const m=mk(new THREE.CylinderGeometry(.09,.09,9,6,1,true),.7);m.position.set(h.x-e.x,4.5,h.z-e.z);g.add(m)}
    if(a==='slam'||a==='dash'||a==='summon'){const m=mk(new THREE.RingGeometry(.9,1,48),.95);m.rotation.x=-Math.PI/2;m.userData.close=a==='slam'?slamR(e.T):4;g.add(m)}
    BA.el.word=bdiv('left:50%;bottom:22vh;translate:-50% 0;white-space:nowrap;background:#1c1315;color:#fff8ec;padding:8px 24px;font:600 24px/1.2 Fredoka,sans-serif',BHINT[a]||name)}
  if(v==='E'){G.slowmo=Math.max(G.slowmo||0,.45);BA.el.dim=bdiv('inset:0');BA.el.word=bdiv('left:0;right:0;top:56%;text-align:center;color:#fff8ec;font:italic 400 clamp(48px,9vw,99px)/1 \'Gem Title\',serif;letter-spacing:-.02em;text-shadow:0 0 24px #ff2412,0 4px 0 #1c1315',name);
    BA.el.word.animate([{scale:1.8,opacity:0},{scale:1,opacity:1}],{duration:220,easing:'cubic-bezier(.2,.8,.2,1)',fill:'forwards'});pillar(e.x,e.z,2.4,9,0xff3b1f);ringFx(e.x,e.z,WARN,14,e.T.r,.6,.9)}}
let bPrev='';
(function bLoop(){requestAnimationFrame(bLoop);const e=typeof G!=='undefined'&&G.boss;if(!e||BA.v==='A'){if(BA.on)bClear();bPrev='';return}
  const live=e.state==='wind'||e.state==='spiral',key=e.state==='wind'?e.atk:'';
  if(key&&key!==bPrev)bStart(e);if(e.state==='wind'||!live)bPrev=key;
  if(!live){if(BA.on)bClear();return}if(!BA.on)return;
  const p=e.state==='wind'?clamp(e.t/(e.wl||1.4)):1,t=performance.now()/1000,late=p>.72,r=renderer.domElement.getBoundingClientRect();
  if(BA.el.bar){const i=BA.el.bar.querySelector('i');i.style.width=p*100+'%';i.style.background=late&&Math.floor(t*14)%2?'#fff':'#ff3b1f'}
  if(BA.el.sign){const v=new THREE.Vector3(e.x,e.T.size*1.2+2.2,e.z).project(camera),x=clamp((v.x*.5+.5))*r.width,y=clamp(-v.y*.5+.5)*r.height;BA.el.sign.style.left=Math.max(64,Math.min(r.width-64,x))+'px';BA.el.sign.style.top=Math.max(150,Math.min(r.height-120,y))+'px';
    BA.el.sign.firstElementChild.style.scale=String(2.1-1.1*p);BA.el.sign.style.scale=late?String(1+.12*Math.abs(Math.sin(t*22))):'1';BA.el.edge.style.opacity=String(.3+.6*Math.abs(Math.sin(t*(5+14*p))))}
  if(BA.ground){const g=BA.ground,pu=Math.abs(Math.sin(t*(5+14*p)));if(g.userData.spin)g.rotation.y+=.025+.05*p;g.traverse(o=>{if(o.userData.close){o.scale.setScalar(o.userData.close*(2.2-1.2*p))}});g.visible=!late||pu>.25}
  if(BA.el.dim){const v=new THREE.Vector3(e.x,e.T.size*.6,e.z).project(camera);BA.el.dim.style.background=`radial-gradient(circle at ${(v.x*.5+.5)*100}% ${(-v.y*.5+.5)*100}%,transparent 14vmin,rgba(20,6,10,${.72*(1-clamp((p-.55)/.45))}) 52vmin)`;if(p>.8)BA.el.word.style.opacity=String(1-(p-.8)*5)}})();
/* lab: the picker drives the titan, one chosen attack at a time, looping */
if(BA.lab){let atk='slam',next=0;
  document.head.insertAdjacentHTML('beforeend','<style>#acts,#roll,#nova,#pz{visibility:hidden!important}#boss{top:8px!important;bottom:auto!important;opacity:1!important;translate:0 0!important}</style>');
  const force=()=>{const e=G.boss;if(!e||e.state==='spawn'||G.title)return;bClear();bPrev='';hazards.length&&hazards.forEach(h=>h.m&&scene.remove(h.m));hazards=[];if(e.slamRing){scene.remove(e.slamRing);e.slamRing=null}
    e.state='wind';e.t=0;e.wl=0;e.atk=atk;e.aimed=false;e.quick=false;e.dashN=0;
    if(atk==='slam')e.slamRing=dangerDisc(e.x,e.z,slamR(e.T),e.T.wind*1.4);
    if(atk==='rain'){e.rain=[];for(let i=0;i<7;i++){const a=rnd(0,6.28),d=i?rnd(2,6.5):0;hazards.push({kind:'bomb',x:P.x+Math.sin(a)*d,z:P.z+Math.cos(a)*d,t:0,dur:e.T.wind*1.4+.55+i*.06,r:RAIN_R,dmg:8})}}
    bossCry(atk)};
  setInterval(()=>{const e=G.boss;if(!e)return;if(camera.zoom!==.7){camera.zoom=.7;camera.updateProjectionMatrix()} /* wider than play, so the titan and its shapes both fit */e.cd=99;e.sumCD=99;if(e.hp<e.max*.7){e.hp=e.ghost=e.max}
    if(e.state==='chase'){if(Math.hypot(P.x-e.x,P.z-e.z)>13||Math.hypot(P.x-e.x,P.z-e.z)<5){const a=YAW;P.x=e.x+Math.sin(a)*7;P.z=e.z+Math.cos(a)*7}if(performance.now()>next){next=performance.now()+5200;force()}}},120);
  addEventListener('message',m=>{const d=m.data;if(!d)return;if(d.balert){BA.v=d.balert;next=0;bClear()}if(d.atk){atk=d.atk;next=0}
    if(d.balert||d.atk){const e=G.boss;if(e&&e.state!=='spawn'){e.state='chase';e.t=0}}});
  addEventListener('load',()=>setTimeout(()=>{postMessage({zoo:'titan'},'*');setTimeout(()=>postMessage({zoo:'passive',on:true},'*'),100)},2600));
}
