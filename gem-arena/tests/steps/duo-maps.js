// Play Together on the newer maps: both phones stand in the same place and see the same things happen there.
//   MAP=bay node tests/duo.mjs tests/steps/duo-maps.js
const map=process.env.MAP||'bay';
await sit('sword','bow','ffa',{sword:1,bow:1,support:1});await A.evalJS(`$('brMapRow').querySelector('[data-map=${map}]').click();0`);await B.until(`DUO.set.map==='${map}'`);await wait(300);await ready();await both('BR.auto=false;0');await A.until('BR.hold<=0',20000);await B.until('BR.hold<=0',20000);await wait(600);
const m=await both('BR_MAP.id');ok(m[0]===map&&m[1]===map,'same map on both phones',m.join());
await both(`BR.storm.r=66;BR.storm.t=99;P.inv=0;0`);
const near=(a,b,e,n)=>ok(Math.abs(a-b)<e,n,`${a} / ${b}`);
const clock=async o=>{const c=await both(`+${o}.t.toFixed(2)`);near(c[0],c[1],.5,'the same clock')};
if(map==='bay'){await wait(4200);await clock('BY');
  await A.evalJS(`window.HB=[];{const h=bwHit;bwHit=function(u,n){const r=h.apply(this,arguments);if(u===P)HB.push([n,r]);return r}}P.x=14;P.z=-29.4;P.vx=P.vz=0;0`);await wait(300);await B.evalJS(`P.x=8.6-1.7;P.z=-29.4;P.vx=6;P.vz=0;0`);
  await A.until('BY.balls[1].on',3000);ok(true,'karla pushes a snowball, charlie sees it roll');await wait(1400);const h=await A.evalJS('HB');ok(h.some(q=>q[0]===28&&q[1]),'it hurts charlie on the other phone',JSON.stringify(h));await wait(300);const p=[await A.evalJS('Math.round(P.hp)'),await B.evalJS('Math.round(MP.peer.hp)')];near(p[0],p[1],2,'both show the same health')}
if(map==='sands'){await wait(4200);await clock('SN');
  await A.evalJS('SN.worm.gap=99;0');await B.evalJS(`P.x=13;P.z=12;0`);await wait(500);await A.evalJS(`snTell('h',bwId(MP.peer),20,12);0`);await B.until('SN.worm.st===1',2000);ok(await B.evalJS('SN.worm.u===P'),'the worm hunts karla on both phones');
  await B.evalJS('window.q=P.hp;0');await B.until('SN.worm.st===3',5000).catch(()=>{});await wait(900);const h=await B.evalJS('[q,P.hp]');console.log('   karla',h.join(' -> '));
  await B.evalJS(`P.hop=null;P.hopT=0;P.x=-31;P.z=9;0`);await A.until('!!MP.peer.hop',3000);ok(true,'charlie sees her fly');await wait(4600);const a=await B.evalJS('[P.x,P.z]'),b=await A.evalJS('[MP.peer.x,MP.peer.z]');ok(Math.hypot(a[0]-b[0],a[1]-b[1])<1.2,'and land in the same place',a.map(Math.round).join())}
if(map==='fair'){await wait(4200);await clock('FR');const c=await both('FR.cars.map(c=>[c.x,c.z])');{const d=c[0].map((q,i)=>Math.hypot(q[0]-c[1][i][0],q[1]-c[1][i][1]));ok(Math.max(...d)<2,'the cars drive the same way',d.map(v=>v.toFixed(1)).join(' '))};
  const at=await A.evalJS('BR_MAP.pads[0].to[BR_MAP.pads[0].at]');await A.evalJS(`P.hp=P.max;P.x=${at[0]}+1;P.z=${at[1]};0`);await B.evalJS(`P.hop=null;P.hopT=0;P.x=-31.4;P.z=-13.4;0`);await A.until('!!MP.peer.hop',3000);ok(true,'charlie sees her go up the barrel');await wait(3200);
  const a=await B.evalJS('[P.x,P.z]'),b=await A.evalJS('[MP.peer.x,MP.peer.z]');ok(Math.hypot(a[0]-b[0],a[1]-b[1])<1.2,'and land in the same place',a.map(v=>v.toFixed(1)).join());const h=await A.evalJS('[P.hp,P.max]');ok(h[0]<h[1],'it hurts charlie on the bullseye',h.join(' of '));
  await B.evalJS(`P.x=0;P.z=5.8;0`);await wait(1200);const e=await B.evalJS('[P.x,P.z]'),f=await A.evalJS('[MP.peer.x,MP.peer.z]');ok(Math.hypot(e[0]-f[0],e[1]-f[1])<1.2,'riding the floor looks the same')}
await A.shot('a');await B.shot('b');for(const o of[A,B])if(o.errors.length)console.log('ERRORS',o.me,o.errors.slice(0,3));
