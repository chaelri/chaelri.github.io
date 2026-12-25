// Can every hero clear a level of the wilds? A simple player walks from den to den and fights whatever is close.
//   node tests/play.mjs tests/steps/wilds-heroes.js --url '?mute&dev'      (ONLY=koa,iris  LV=1  SK=1 = skill level, all five)
const J=e=>evalJS(e),LV=+(process.env.LV||1),SK=+(process.env.SK||1),only=process.env.ONLY&&process.env.ONLY.split(',');
/* some moves end on a timer: while time runs fast, timers follow it */
await J(`{const T=window.setTimeout;window.TQ=[];window.setTimeout=(f,ms,...a)=>window.RAF?(TQ.push([S.g+ms/1000,f,a]),0):T(f,ms,...a);window.runTQ=()=>{for(const q of TQ.splice(0))if(q[0]<=S.g)q[1](...q[2]);else TQ.push(q)}}0`);
await J(`BRI.len=.2;fgS().wild.top=9;window.WP=null;{const f=brPlan;brPlan=function(u,dt){if(u!==BR.me||!WD.on)return f.apply(this,arguments);
  const live=enemies.filter(e=>e.state!=='dead'&&e.hp>0&&!e.isBox),near=live.map(e=>[Math.hypot(e.x-P.x,e.z-P.z),e]).sort((a,b)=>a[0]-b[0]),goal=WD.king&&WD.king.hp>0?WD.king:WD.guards.filter(g=>g.hp>0&&g.state!=='dead').sort((a,b)=>Math.hypot(a.x-P.x,a.z-P.z)-Math.hypot(b.x-P.x,b.z-P.z))[0];
  const far=['bow','iris','veya','lumi'].includes(G.cls)?7:G.cls==='rook'?4.5:1.6,hot=near[0]&&near[0][0]<8&&brClear(P.x,P.z,near[0][1].x,near[0][1].z)?near[0][1]:null,t=hot||goal;if(!t)return{foe:null,go:false,x:0,z:0};
  const d=Math.hypot(t.x-P.x,t.z-P.z);let x=t.x,z=t.z;if(!hot&&!brWalk(P.x,P.z,x,z,.6)){const r=Math.hypot(P.x,P.z),axis=Math.min(Math.abs(P.x),Math.abs(P.z));if(axis<2.5&&r>6){x=P.x*.6;z=P.z*.6}else if(r>=6&&axis>=2.5){if(Math.abs(P.x)<Math.abs(P.z)){x=P.x*.3;z=P.z*.6}else{x=P.x*.6;z=P.z*.3}}else{x=Math.sign(Math.round(t.x/20))*20;z=Math.sign(Math.round(t.z/20))*20}}
  if(hot){P.tgt=t;P.lock=t;if(d<far*.75){return{foe:t,go:d<far*.5,x:P.x*2-t.x,z:P.z*2-t.z}}}return{foe:hot,go:!hot||d>far,x,z}}}
  for(const c in VARS)SV.s.forge.lv[c]={s1:${SK},s2:${SK},u1:${SK}};0`);
for(const c of JSON.parse(await J('JSON.stringify(BR_KEYS)'))){if(only&&!only.includes(c))continue;
  await J(`fgS().en={d:fgDay(),n:9};G.cls='${c}';SCR.go('lobby');startWilds(${LV});0`);for(let i=0;i<60&&!(await J('WD.on&&BR.on&&!washBusy&&!G.title'));i++)await wait(100);await J('window.RAF=1;BR.hold=0;BR.auto=true;window.S={g:0,low:1};0');
  for(let i=0;i<60;i++){if(await J(`(()=>{const a=performance.now();let n=0;while(performance.now()-a<600&&n<900&&!WD.out){G.paused=false;BR.auto=true;step(1/30,S.g,1/30);S.g+=1/30;runTQ();S.low=Math.min(S.low,P.hp/P.max);n++}return WD.out})()`))break}
  console.log(c.padEnd(8),await J(`JSON.stringify({how:WD.last?.how,sec:Math.round(S.g),ko:WD.ko,guards:WD.guards.filter(g=>g.hp<=0).length,king:WD.king?Math.round(WD.king.hp):null,low:+S.low.toFixed(2),haul:Object.values(WD.last?.h||{}),at:[Math.round(P.x),Math.round(P.z)]})`));
  await J('window.RAF=0;TQ.length=0;toLobby();0');await wait(400)}
console.log(errors.length?'ERRORS '+errors.slice(0,3).join('\n'):'no errors');
