/* After build.py, from repo root:
   GA_ROOT=/tmp/gem-pair node gem-arena/tests/play.mjs gem-arena/tools/twins/smoke.js --phone */
const assert = (ok, why) => { if (!ok) throw Error(why) };
async function tap(selector) {
  const point = await evalJS(`(() => {
    const r=document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect();
    return {x:r.x+r.width/2,y:r.y+r.height/2};
  })()`);
  await send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[point]});
  await send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
}
async function until(test) {
  for(let i=0;i<80;i++){if(await evalJS(test))return;await wait(100)}
  throw Error(test);
}
const skill = i => tap('[data-action="'+i+'"]');
await until('G.paused && !TEAM.enabled && !KAEL && !!$("playTrial")');
await tap('#playTrial');
await until('enemies.filter(e=>e.state!=="spawn").length>=5');
await skill(0);
await until('enemies.filter(e=>e.poison).length>=2');
await skill(2);
await skill(1);
await until('document.querySelectorAll("#actions .spent").length===3 && G.dmg>0');
await tap('#swapHero');
await until('$("identity").textContent.includes("Rook") && enemies.some(e=>e.poison)');
await skill(0);
await skill(2);
await skill(1);
await until('document.querySelectorAll("#actions .spent").length===3');
await until('G.kills>0 && parseInt($("trialDps").textContent)>0');
const initialPos=await evalJS('[P.x,P.z]');
const touch=(type,x)=>send('Input.dispatchTouchEvent',{type,touchPoints:x?[{x,y:300}]:[]});
await touch('touchStart',160);
await touch('touchMove',210);
await until('joy.x>.8');
await wait(350);
await touch('touchEnd');
assert(await evalJS(`Math.hypot(P.x-${JSON.stringify(initialPos)}[0],P.z-${JSON.stringify(initialPos)}[1])>.1`),'Joystick did not move');
await tap('#guide');
await until('G.paused');
const frozen=await evalJS('G.time');
await wait(250);
assert(frozen===await evalJS('G.time'),'Pause did not freeze combat');
await tap('#playTrial');
await until('!G.paused && P.inv<=0');
await evalJS('P.shield=0;hurtPlayer(500,0,0,"fire")');
await until('!P.alive && $("over").style.display==="grid"');
await tap('#again');
await wait(600);
await until('!!document.getElementById("playTrial") && G.paused && P.alive && G.kills===0');
assert(!errors.length,errors.join('\n'));
console.log('PASS: both kits, swap, poison, damage, pause, defeat and replay');
