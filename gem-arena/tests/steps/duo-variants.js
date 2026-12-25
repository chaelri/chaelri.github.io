// Second skills across two phones: each side knows the other's choice, sees it, and gets hit by it once.
//   node tests/duo.mjs tests/steps/duo-variants.js
const say=(t,w,x='')=>console.log(t?'ok  ':'FAIL',w,x);
const form=c=>`{const q=fgVarId('${c}');(fgS().lv['${c}']=fgS().lv['${c}']||{})[q]=5;fgSetEq('${c}',{f:1});persist()}0`;await A.evalJS(form('bow'));await B.evalJS(form('koa'));
await sit('bow','koa','duel');await ready();await A.until('MP.on&&BR.on&&!G.title&&DUO.live');await B.until('MP.on&&BR.on&&!G.title&&DUO.live');await both(`window.HOLD=setInterval(()=>{BR.hold=0;P.cd=9;G.noAttack=true;BR.storm.t=1e6},30);0`);await wait(500);
say(await A.evalJS(`VAR.on==='bow'&&MP.peer.cls==='koa'&&MP.peer.vr===true`)&&await B.evalJS(`VAR.on==='koa'&&MP.peer.cls==='bow'&&MP.peer.vr===true`),'both phones know both choices');
await both(`P.max=P.hp=900;0`);
/* find open ground, then a trap on it */
const spot=JSON.parse(await A.evalJS(`(()=>{for(let r=6;r<24;r+=2)for(let a=0;a<6.28;a+=.3){const x=Math.sin(a)*r,z=Math.cos(a)*r;if([0,2,4,6,8].every(d=>!brBad(x+d,z,.7))&&brClear(x,z,x+8,z))return JSON.stringify([x,z])}return'[0,9]'})()`));
await A.evalJS(`P.x=${spot[0]};P.z=${spot[1]};0`);await B.evalJS(`P.x=${spot[0]+7};P.z=${spot[1]};0`);await wait(700);
await A.evalJS(`castActive('snare+');0`);await wait(900);say(await B.evalJS(`WS.snares.length===1&&WS.snares[0].trap===MP.peer`),'the trap shows on the other phone');
const hp0=await B.evalJS('P.hp');await A.evalJS(`P.x=${spot[0]};P.z=${spot[1]};0`);await B.evalJS(`P.x=${spot[0]+.6};P.z=${spot[1]};0`);await wait(1200);
say(await B.evalJS(`P.hp<${hp0}&&BR.rootT>0`),'walking into it hurts once and roots',await B.evalJS(`${hp0}-P.hp`));say(await A.evalJS('WS.snares.length===0')&&await B.evalJS('WS.snares.length===0'),'and it is gone on both');
/* the loose wave */
await wait(2600);await A.evalJS(`P.x=${spot[0]+3.5};P.z=${spot[1]};0`);await B.evalJS(`P.x=${spot[0]};P.z=${spot[1]};P.face=Math.PI/2;0`);await wait(700);const h1=await A.evalJS('P.hp'),bx=await B.evalJS('P.x');await B.evalJS(`P.tgt=P.lock=MP.peer;castActive('surf+');0`);await wait(1300);
const lost=h1-await A.evalJS('P.hp');say(lost>0&&lost<90,'the wave reaches the other phone',lost);say(Math.abs(await B.evalJS('P.x')-bx)<1,'and koa stayed where he was');
say(!A.errors.length&&!B.errors.length,'no errors',[...A.errors,...B.errors].slice(0,3).join('\n'));
