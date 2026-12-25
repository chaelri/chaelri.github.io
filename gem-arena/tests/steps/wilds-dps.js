// How fast does each hero take health off a monster of the wilds, standing next to it? Should be close to each other.
//   node tests/play.mjs tests/steps/wilds-dps.js --url '?mute&dev'      (ONLY=koa,iris)
const J=e=>evalJS(e),only=process.env.ONLY&&process.env.ONLY.split(',');
/* some moves end on a timer: while time runs fast, timers follow it */
await J(`{const T=window.setTimeout;window.TQ=[];window.setTimeout=(f,ms,...a)=>window.RAF?(TQ.push([S.g+ms/1000,f,a]),0):T(f,ms,...a);window.runTQ=()=>{for(const q of TQ.splice(0))if(q[0]<=S.g)q[1](...q[2]);else TQ.push(q)}}0`);
await J(`BRI.len=.2;window.S={g:0};{const f=brPlan;brPlan=function(u,dt){return u===BR.me&&WD.on?{foe:WD.king,go:false,x:P.x,z:P.z}:f.apply(this,arguments)}}window.HK={};{const h=hitEnemy;hitEnemy=function(e,d,o={}){const a=e.hp;const r=h.apply(this,arguments);const k=o.art||(o.basic?'basic':o.ult?'ult':'skill:'+(o.kind||'')+(P.slots.includes(FG.cur)?FG.cur:''));if(e.hp<a)HK[k]=(HK[k]||0)+a-e.hp;return r}}0`);
for(const c of JSON.parse(await J('JSON.stringify(BR_KEYS)'))){if(only&&!only.includes(c))continue;
  await J(`fgS().en={d:fgDay(),n:9};G.cls='${c}';SCR.go('lobby');startWilds(1);0`);for(let i=0;i<60&&!(await J('WD.on&&BR.on&&!washBusy&&!G.title'));i++)await wait(100);
  const D=await J(`['bow','iris','veya','lumi'].includes('${c}')?6:2.4`);
  await J(`window.RAF=1;BR.hold=0;for(const e of enemies){e.x=60;e.z=60}wdKing();WD.king.hp=WD.king.max=1e5;S.g=0;HK={};0`);
  await J(`(()=>{while(S.g<40){G.paused=false;BR.auto=true;P.hp=P.max;P.alive=true;const k=WD.king;P.x=0;P.z=4;k.x=0;k.z=4-${D};k.stun=9;P.tgt=P.lock=k;WD.t=99;for(const e of enemies)if(e!==k){e.x=e.homeX=60;e.z=e.homeZ=60}step(1/30,S.g,1/30);S.g+=1/30;runTQ()}})()`);
  console.log(c.padEnd(8),await J(`Math.round((1e5-WD.king.hp)/40)+' a second   '+Object.entries(HK).map(([k,v])=>k+' '+Math.round(v/40)).join(', ')`));
  await J('window.RAF=0;TQ.length=0;toLobby();0');await wait(300)}
console.log(errors.length?'ERRORS '+errors.slice(0,3).join('\n'):'no errors');
