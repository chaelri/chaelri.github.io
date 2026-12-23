// What does one frame cost, and what part of the picture costs it? Real match, frozen at fixed spots, then each feature off in turn.
//   node tests/play.mjs tests/steps/perf.js --phone
await start('sword','BR.auto=true');await wait(6000);
const med=a=>a.sort((x,y)=>x-y)[a.length>>1],m=async()=>{const r=[];for(let i=0;i<3;i++)r.push(await perf(50));return{ms:med(r.map(q=>q.ms)),calls:r[0].calls,ktris:r[0].ktris,pr:r[0].pr}};
await evalJS(`{window.SPOTS=[[0,6],[-24,17],[24,-14],[10,24]];window.goSpot=i=>{P.x=SPOTS[i][0];P.z=SPOTS[i][1];camT.x=P.x;camT.z=P.z};G.paused=true;PR=PR_MAX}0`);
for(let s=0;s<4;s++){await evalJS(`G.paused=false;goSpot(${s});0`);await wait(900);await evalJS(`G.paused=true;0`);await wait(200);await shot('spot'+s);console.log('spot',s,JSON.stringify(await m()))}
const T={'shadows off':['window.SA=sun.castShadow;sun.castShadow=false','sun.castShadow=true'],'bloom off':['bloom.enabled=false','bloom.enabled=true'],
 'post only (empty scene)':['window.V0=scene.children.filter(o=>o.visible&&!o.isLight);V0.forEach(o=>o.visible=false)','V0.forEach(o=>o.visible=true)']};
for(const k in T){await evalJS(`{${T[k][0]}}0`);await wait(300);console.log(k,JSON.stringify(await m()));await evalJS(`{${T[k][1]}}0`);await wait(200)}
console.log('base again',JSON.stringify(await m()));
await evalJS(`{G.paused=false}0`);console.log('playing',JSON.stringify(await m()));
