// How crowded is a match? Rivals only: how far apart they start, when the first fights break out, how long it lasts. This is where BR_STD and BR_PACE come from.
//   node tests/play.mjs tests/steps/sizes.js --url '?mute&dev' --heroes 8 --zone 40,24,20       (first wait, first shrink, second wait)
//   node tests/play.mjs tests/steps/sizes.js --url '?mute&dev' --type trios --teams 3 --zone 40,24,20      (teams = rival teams)
const arg=(k,d)=>{const i=process.argv.indexOf('--'+k);return i<0?d:process.argv[i+1]},H=+arg('heroes',8),N=+arg('n',4),Z=arg('zone',''),TY=arg('type','solo'),TM=+arg('teams',3);
await evalJS(`${Z?`BR_PACE.own=[${Z}];`:''}BR.pick='mix';BR.type='${TY}';BR.teams=${TM};window.RAF=1;
const F=brHurt;brHurt=function(e,d,s){if(s&&s.isBot&&e.isBot&&window.S&&!(SQ.on&&s.sq===e.sq)){for(const u of[e,s])if(!S.first.has(u)){S.first.set(u,S.t)}}return F.apply(this,arguments)};window.LEFT=()=>SQ.on?new Set(BR.bots.filter(b=>b.state!=='dead').map(b=>b.sq)).size:BR.bots.length;if(${TY==='solo'})brFoes=u=>BR.bots.filter(b=>b!==u&&b.state!=='dead');0`);
const out=[];const t0=Date.now();
for(let g=0;g<N&&Date.now()-t0<45000;g++){if(g){await evalJS('toLobby();0');await wait(300)}
 await evalJS(`{const k=BR_KEYS.slice().sort(()=>Math.random()-.5);for(const q of BR_KEYS)BR.roster[q]=0;for(let i=0;i<${H};i++)BR.roster[k[i%12]]++}0`);await start('sword','BR.auto=false');
 await evalJS(`{BR.hold=0;window.S={t:0,first:new Map(),alive:{},seen:new Map(),near:BR.bots.map(b=>Math.min(...BR.bots.filter(q=>q!==b&&!(SQ.on&&q.sq===b.sq)).map(q=>Math.hypot(q.x-b.x,q.z-b.z))))}}0`);
 for(let i=0;i<60;i++){if(await evalJS(`(()=>{const a=performance.now();let n=0;while(performance.now()-a<600&&LEFT()>1&&S.t<240){P.hp=P.max;P.inv=9;P.x=39;P.z=39;BR.outside=false;G.paused=false;step(1/30,S.t,1/30);S.t+=1/30;if(++n%15===0)for(const b of BR.bots){let s=S.seen.get(b);if(!s)S.seen.set(b,s=new Set());s.add(Math.round(b.x/8)+','+Math.round(b.z/8))}for(const q of[20,40,60,80,100])if(!(q in S.alive)&&S.t>=q)S.alive[q]=LEFT()}return LEFT()<2||S.t>=240})()`))break}
 out.push(JSON.parse(await evalJS(`JSON.stringify({len:S.t,near:S.near.reduce((a,b)=>a+b,0)/S.near.length,first:[...S.first.values()].sort((a,b)=>a-b)[Math.floor(S.first.size/2)],alive:S.alive,cells:[...S.seen.values()].reduce((a,s)=>a+s.size,0)/S.seen.size})`)))}
const m=f=>(out.reduce((a,o)=>a+(f(o)||0),0)/out.length).toFixed(1);
console.log(`${TY} ${TY==='solo'?H+' heroes':TM+1+' teams'} zone ${Z||'now'} n=${out.length} | length ${m(o=>o.len)}s | nearest at start ${m(o=>o.near)}m | median first fight ${m(o=>o.first)}s | places seen ${m(o=>o.cells)} | alive @20/40/60/80/100 ${[20,40,60,80,100].map(q=>m(o=>o.alive[q]||1)).join(' ')}`);
if(errors.length)console.log(errors.slice(0,2));
