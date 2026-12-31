// Koa's E and his dash across two phones: no damage, the other hero is bumped away and stunned on both screens.
//   node tests/duo.mjs tests/steps/duo-shark.js
const say=(t,w,x='')=>console.log(t?'ok  ':'FAIL',w,x);
await sit('koa','sword','duel');await ready();for(const p of[A,B])await p.until('MP.on&&BR.on&&!G.title&&DUO.live');
await both(`setInterval(()=>{BR.hold=0;P.cd=9;G.noAttack=true;BR.storm.t=1e6},30);0`);await wait(500);
const s=JSON.parse(await A.evalJS(`(()=>{for(let r=6;r<24;r+=2)for(let a=0;a<6.28;a+=.3){const x=Math.sin(a)*r,z=Math.cos(a)*r;if([-2,0,2,4,6,8,10].every(d=>!brBad(x+d,z,.9))&&brClear(x-2,z,x+10,z))return JSON.stringify([x,z])}return'[0,9]'})()`));
await A.evalJS(`P.x=${s[0]};P.z=${s[1]};P.face=Math.PI/2;P.acd={};0`);await B.evalJS(`P.x=${s[0]+5};P.z=${s[1]};window.MX={hp:P.hp+(P.guard||0),s:0,on:0,d:0};setInterval(()=>{MX.s=Math.max(MX.s,BR.stunT||0);if(BR.me.dzOn)MX.on=1;if(heroLocked()&&!heroLocked(true))MX.lock=1;MX.d=Math.max(MX.d,Math.hypot(P.x-${s[0]+5},P.z-${s[1]}))},8);0`);await wait(700);
await A.evalJS(`window.SH=0;setInterval(()=>{if(MP.peer&&MP.peer.dzOn)SH=1},8);P.tgt=P.lock=MP.peer;castActive('dive');0`);await wait(1800);
const m=JSON.parse(await B.evalJS(`JSON.stringify({...MX,now:P.hp+(P.guard||0),free:!heroLocked()})`));
say(m.now===m.hp,'no damage',m.hp+' -> '+m.now);say(m.s>.3&&m.on&&m.lock,'stunned on their own phone',m.s.toFixed(2));say(m.d>.8,'bumped away',m.d.toFixed(2));say(await A.evalJS('SH===1'),'stunned on my screen too');say(m.free,'and free again after');
await B.evalJS(`window.DS=0;setInterval(()=>{if(MP.peer.dashFx)DS=1},8);0`);await A.evalJS(`P.rollCD=0;tryRoll();0`);await wait(700);say(await B.evalJS('DS===1&&!MP.peer.dashFx'),'they see the shark dash');
say(!A.errors.length&&!B.errors.length,'no errors',[...A.errors,...B.errors].slice(0,3).join('\n'));
