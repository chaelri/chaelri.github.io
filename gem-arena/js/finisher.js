'use strict';
/* ================= the stage's last hit: five looks =================
   storyHold() freezes on the lethal blow, then shatters the monster. These dress that moment up.
   ?fin=B plays a look in the real game; ?finlab=B is the preview used by the picker page (loops the final blow of 1-1). */
const FQ=new URLSearchParams(location.search);
const FIN={v:(FQ.get('finlab')||FQ.get('fin')||'D' /* Charlie picked D, impact frames */).toUpperCase(),lab:FQ.has('finlab'),hold:{A:.6,B:.95,C:1.7,D:.8,E:.4},timers:[],bin:[],tok:0};
const finT=(fn,s)=>FIN.timers.push(setTimeout(fn,s*1000));
const finEl=(css,tag='div')=>{const d=document.createElement(tag);d.style.cssText='position:fixed;inset:0;pointer-events:none;z-index:40;'+css;document.body.appendChild(d);FIN.bin.push(d);return d};
function finClear(){FIN.tok++;FIN.timers.forEach(clearTimeout);FIN.timers=[];FIN.bin.forEach(o=>o.isObject3D?scene.remove(o):o.remove());FIN.bin=[];
  const c=renderer.domElement;c.getAnimations().forEach(a=>a.cancel());c.style.filter='';c.style.transform='';c.style.transition='';$('lbox').classList.remove('on')}
function finScreen(x,y,z){const v=new THREE.Vector3(x,y,z).project(camera),r=renderer.domElement.getBoundingClientRect();return[r.left+(v.x*.5+.5)*r.width,r.top+(-v.y*.5+.5)*r.height]}
const iceShard=(x,y,z,col,sc,vx,vy,vz,life)=>{const m=new THREE.Mesh(shardG,gemMat(col[0],col[1],1.2));m.position.set(x,y,z);m.scale.setScalar(sc);scene.add(m);shards.push({m,vx,vz,vy,rx:rnd(-8,8),rz:rnd(-8,8),t:0,life})};
function finCrack(e,n){const R=e.T.r*1.08,h=e.T.size*.65,pts=[];for(let i=0;i<5;i++){let a=rnd(0,6.28),y=h+rnd(-.4,.5)*e.T.size;for(let j=0;j<5;j++){const na=a+rnd(-.35,.35),ny=y+rnd(-.32,.32)*e.T.size;pts.push(Math.sin(a)*R,y,Math.cos(a)*R,Math.sin(na)*R,ny,Math.cos(na)*R);a=na;y=ny}}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pts,3));
  for(const[col,o]of[[0xffffff,0],[0x1c1315,.035]]){const l=new THREE.LineSegments(g,new THREE.LineBasicMaterial({color:col,depthTest:false,transparent:true}));l.position.set(e.x+o,o,e.z);l.renderOrder=9;scene.add(l);FIN.bin.push(l)}}
function finStart(e){
  finClear();const v=FIN.v,c=renderer.domElement;
  if(v==='B'){c.style.filter='grayscale(1) contrast(1.75) brightness(.72)';
    finT(()=>{const[x,y]=finScreen(e.x,e.T.size*.7,e.z),d=finEl(`inset:auto;left:${x}px;top:${y}px;width:220vmax;height:10px;margin:-5px 0 0 -110vmax;background:#fff;rotate:-20deg;clip-path:polygon(0 50%,50% 0,100% 50%,50% 100%)`);d.animate([{scale:'0 1'},{scale:'1 1.6'}],{duration:130,fill:'forwards'});sfx('swing')},.55)}
  if(v==='C'){e.cB.set('#ffffff');e.cE.set('#79bfe6');const veil=finEl('background:radial-gradient(circle at 50% 50%,transparent 18%,rgba(8,16,34,.78) 72%)');veil.animate([{opacity:0},{opacity:1}],{duration:300,fill:'forwards'});
    c.style.transition='transform .09s ease-out';[.3,.75,1.25].forEach((t,i)=>finT(()=>{finCrack(e,i);e.flash.value=1;finT(()=>{e.flash.value=.1},.1);shake=Math.max(shake,.3+.12*i);c.style.transform=`scale(${[1.07,1.16,1.28][i]})`;sfx('freeze');sfx('hit',true)},t))}
  if(v==='D'){$('lbox').classList.add('on');const cv=finEl('width:100%;height:100%','canvas');cv.width=innerWidth;cv.height=innerHeight;const x=cv.getContext('2d'),tok=FIN.tok;let n=0;
    (function frame(){if(tok!==FIN.tok||n>=8)return;const odd=n%2;c.style.filter=odd?'grayscale(1) contrast(3.2) sepia(1) saturate(7) hue-rotate(300deg)':'grayscale(1) contrast(3.5) invert(1)';
      const[cx,cy]=finScreen(e.x,e.T.size*.7,e.z),R=Math.hypot(cv.width,cv.height);x.clearRect(0,0,cv.width,cv.height);x.fillStyle=odd?'#1c1315':'#fff8ec';
      for(let i=0;i<70;i++){const a=rnd(0,6.283),r0=rnd(.17,.36)*cv.height,w=rnd(.004,.018);x.beginPath();x.moveTo(cx+Math.cos(a)*r0,cy+Math.sin(a)*r0);x.lineTo(cx+Math.cos(a-w)*R,cy+Math.sin(a-w)*R);x.lineTo(cx+Math.cos(a+w)*R,cy+Math.sin(a+w)*R);x.fill()}
      if(!(n%2))sfx('hit',true);n++;finT(frame,.095)})();FIN.speed=cv}
}
function finHit(e){
  const v=FIN.v,c=renderer.domElement;
  if(v==='B'){composer.render();const r=c.getBoundingClientRect(),[x,y]=finScreen(e.x,e.T.size*.7,e.z),k=Math.tan(20*Math.PI/180),yl=y+(x-r.left)*k,yr=y-(r.right-x)*k;FIN.bin.forEach(o=>o.isObject3D||o.remove());c.style.filter='';
    for(const s of[-1,1]){const h=finEl('width:100%;height:100%','canvas');h.width=c.width;h.height=c.height;const g=h.getContext('2d');g.filter='grayscale(1) contrast(1.75) brightness(.72)';g.drawImage(c,0,0);
      h.style.clipPath=s<0?`polygon(0 0,100% 0,100% ${yr}px,0 ${yl}px)`:`polygon(0 ${yl}px,100% ${yr}px,100% 100%,0 100%)`;
      h.animate([{translate:'0 0',opacity:1},{translate:`${s*14}px ${s*38}px`,opacity:1,offset:.12},{translate:`${s*26}px ${s*72}px`,opacity:1,offset:.62},{translate:`${s*180}px ${s*520}px`,opacity:0}],{duration:1100,easing:'cubic-bezier(.3,0,.3,1)',fill:'forwards'});finT(()=>h.remove(),1.15)}
    shake=Math.max(shake,.9);sfx('nova')}
  if(v==='C'){FIN.bin.forEach(o=>{if(o.isObject3D)scene.remove(o)});c.style.transition='transform .5s cubic-bezier(.2,.8,.2,1)';c.style.transform='';FIN.bin.forEach(o=>{if(!o.isObject3D){o.animate([{opacity:1},{opacity:0}],{duration:900,fill:'forwards'})}});
    const dx=camera.position.x-e.x,dz=camera.position.z-e.z,L=Math.hypot(dx,dz)||1;for(let i=0;i<46;i++){const a=rnd(0,6.28),s=rnd(3,10),toward=i<12?rnd(6,13):0;iceShard(e.x,rnd(.5,1.8),e.z,['#ffffff','#6fb6e0'],rnd(1,i<12?3.2:2.2),Math.cos(a)*s*(toward?.25:1)+dx/L*toward,toward?rnd(3,6):rnd(3,9),Math.sin(a)*s*(toward?.25:1)+dz/L*toward,rnd(1.2,2))}
    $('flash').animate([{opacity:.9,background:'#d6f4ff'},{opacity:0,background:'#d6f4ff'}],{duration:600});shake=Math.max(shake,.9);sfx('nova');sfx('shatter')}
  if(v==='D'){ // no hard cut out of the frames: colour washes back, the speed lines fly outward and fade, and "finish" hands over to "victory"
    c.style.filter='';c.animate([{filter:'grayscale(1) contrast(1.9) brightness(1.1)'},{filter:'grayscale(.5) contrast(1.25) brightness(1.02)',offset:.35},{filter:'grayscale(0) contrast(1) brightness(1)'}],{duration:850,easing:'ease-out'});
    const sp=FIN.speed;if(sp)sp.animate([{opacity:.85,scale:1},{opacity:0,scale:1.45}],{duration:550,easing:'ease-out',fill:'forwards'}).onfinish=()=>sp.remove();ringFx(e.x,e.z,0xf5c76b,.5,10,.9,.9);finT(()=>ringFx(e.x,e.z,0xffffff,.5,7,.8,.9),.12);
    const w=finEl("display:grid;place-items:start center;padding-top:20vh;font:italic 400 clamp(72px,14vw,160px)/1 'Editors Note',serif;color:#f5c76b;-webkit-text-stroke:8px #1c1315;paint-order:stroke fill");w.textContent='finish';
    w.animate([{scale:2.2,opacity:0,filter:'blur(0px)'},{scale:1,opacity:1,filter:'blur(0px)',offset:.1},{scale:1.05,opacity:1,filter:'blur(0px)',offset:.7},{scale:1.2,opacity:0,filter:'blur(10px)'}],{duration:1900,easing:'ease-in-out',fill:'forwards'}); /* the cinema bars stay on until the results screen */shake=Math.max(shake,1);sfx('nova')}
  if(v==='E'){const tok=FIN.tok,t0=performance.now(),list=[...Array(40).keys()].map(i=>{const m=new THREE.Mesh(shardG,gemMat('#fff0b8','#b9801e',1.4)),a=rnd(0,6.28),r=rnd(1,4.2);m.scale.setScalar(rnd(.8,1.9));scene.add(m);FIN.bin.push(m);return{m,x:Math.cos(a)*r,z:Math.sin(a)*r,y:rnd(.4,3.4),d:rnd(0,.5),sp:rnd(-5,5)}});
    $('flash').animate([{opacity:.6},{opacity:0}],{duration:400});sfx('shatter');finT(()=>sfx('levelUp'),1.5);
    (function fly(){if(tok!==FIN.tok)return;const t=(performance.now()-t0)/1000;let left=0;
      for(const s of list){const o=1-Math.pow(1-clamp(t/.5),3),q=ease(clamp((t-1.5-s.d)/.5)),hx=e.x+s.x*o,hy=1+(s.y-1)*o+Math.sin(t*2+s.sp)*.12,hz=e.z+s.z*o;
        s.m.position.set(hx+(P.x-hx)*q,hy+(1.2-hy)*q+Math.sin(q*Math.PI)*1.6,hz+(P.z-hz)*q);s.m.rotation.x+=.012*s.sp;s.m.rotation.y+=.02;s.m.visible=q<.99;if(q<.99)left++}
      if(left)requestAnimationFrame(fly);else{ringFx(P.x,P.z,0xf5c76b,.4,5,.8,.9);$('flash').animate([{opacity:.7,background:'#ffe28c'},{opacity:0,background:'#ffe28c'}],{duration:700});sfx('nova');list.forEach(s=>scene.remove(s.m))}})()}
}
/* ---- preview: loop the last blow of stage 1-1 ---- */
if(FIN.lab){let loop=[],first=true;
  storyFinish=()=>{};bannerShow=()=>{};
  document.head.insertAdjacentHTML('beforeend','<style>#wvB,#toast,#hud,#stats,#acts,#nova,#roll,#pz,#snd,#stB,#skills,#combo,#mm{visibility:hidden!important}</style>');
  const run=()=>{loop.forEach(clearTimeout);loop=[];finClear();
    if(first){first=false;storyPlay('1-1',false)}else storyRetry();
    const at=(fn,s)=>loop.push(setTimeout(fn,s*1000));
    at(()=>{SS.i=SS.st.waves.length-1;NAV.k=Math.min(SS.i,NAV.n-1);navRefresh();enemies.forEach(e=>scene.remove(e.g));enemies=[];rocks.forEach(r=>scene.remove(r.g));rocks=[];G.wGo=0;
      const a=NAV.pts[NAV.k],b=NAV.pts[NAV.k+1],L=Math.hypot(b.x-a.x,b.z-a.z),ux=(b.x-a.x)/L,uz=(b.z-a.z)/L;P.x=a.x+ux*8;P.z=a.z+uz*8;P.face=Math.atan2(ux,uz);YAW=routeYaw(NAV.segs[NAV.segs.length-1]);NAV.near=NAV.segs[NAV.segs.length-1];camT.set(P.x,0,P.z);
      G.wq=G.wsp=G.wl=1;G.noAttack=true;P.inv=99;spawnEnemy('golem',P.x+ux*3.2,P.z+uz*3.2,'nature',{elite:false});const e=enemies[enemies.length-1];e.wv=G.wave;e.cd=99;e.stun=99;
      at(()=>{e.hp=1;kPoke(e)},1.5)},.7);
    at(run,9.5)};
  addEventListener('message',m=>{if(m.data&&m.data.fin){FIN.v=m.data.fin;run()}});
  addEventListener('load',()=>setTimeout(run,1500));
}
