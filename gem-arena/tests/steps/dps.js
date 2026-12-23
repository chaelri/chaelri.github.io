// Your damage next to the same rival's: 20 s on a hero that stands still, basic attacks only, then with skills. The two columns should match.
//   node tests/play.mjs tests/steps/dps.js --url '?mute&dev' --cls bow
const cls=process.argv[process.argv.indexOf('--cls')+1]||'sword',far=cls==='bow'?7:2;
await evalJS(`for(const k of BR_KEYS)BR.roster[k]=0;BR.roster['${cls}']=1;BR.guards=false;BR.pick='court';0`);await start(cls,'BR.auto=false');await wait(300);
await evalJS(`{window.RAF=1;BR.hold=0;window.B=BR.bots[0];window.pl0=brPlan;brDodge=()=>{};for(const e of [...enemies])if(!e.isBot){scene.remove(e.g)}enemies=enemies.filter(e=>e.isBot);BR.loot.forEach(o=>scene.remove(o.g));BR.loot=[];BR.storm.t=1e6;
 window.sum={};const h=royaleHit;royaleHit=function(e,d,o){const n=h.apply(this,arguments);const k=(o.basic?'basic':o.kind)+'';sum.me=sum.me||{};(sum.me[k]=sum.me[k]||[0,0])[0]+=n;sum.me[k][1]++;return n};
 const m=brHurtMe;brHurtMe=function(d,b){const k=b.act?b.act.k:'late';sum.rival=sum.rival||{};(sum.rival[k]=sum.rival[k]||[0,0])[0]+=d;sum.rival[k][1]++}}0`);
for(const who of['me','rival'])for(const sk of[0,1]){const r=await evalJS(`(()=>{sum={};let t=0,u=0;P.charge=0;B.ult=0;while(t<20){G.paused=false;P.x=-10;P.z=3;B.x=-10;B.z=3+${far};B.max=B.hp=1e6;P.max=P.hp=1e6;P.inv=0;B.stun=B.root=B.frozen=0;BR.rootT=0;P.face=0;
  brPlan=(q,dt)=>'${who}'==='rival'&&!q.isMe?{x:q.x,z:q.z,go:false,face:Math.PI,foe:BR.me}:{x:q.x,z:q.z,go:false,face:null,foe:null};G.noAttack='${who}'!=='me';
  if('${who}'==='me'){if(${sk}&&t%.5<1/60){castActive(P.slots[0]);castActive(P.slots[1])}}else if(!${sk}){B.cdE=B.cdR=9}
  if('${who}'==='me'){if(P.charge>=1){u++;P.charge=0}}else if(B.ult>=1){u++;B.ult=0}step(1/60,t,1/60);t+=1/60}
  const s=sum['${who}']||{},tot=Object.values(s).reduce((a,q)=>a+q[0],0);return '${who} ${sk?'with skills':'basics only'}: '+(tot/20).toFixed(1)+' dmg/s, full charges '+u+' '+JSON.stringify(s)})()`);console.log(cls,r);if(r.includes(' 0.0 dmg'))console.log('ZERO',await evalJS('JSON.stringify({over:BR.over,fin:!!BR.fin,hold:BR.hold,state:B.state,act:B.act&&B.act.k,react:B.react,alive:P.alive,inv:P.inv,x:P.x,z:P.z,bx:B.x,bz:B.z,clear:brClear(B.x,B.z,P.x,P.z,.3)})'))}
if(errors.length)console.log('ERRORS',errors.slice(0,2));
