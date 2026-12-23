// One hero of yours uses every move on a rival that stands still: what landed, plus pictures along the way.
//   node tests/play.mjs tests/steps/hero-kit.js --url '?mute&dev' --cls bram [--only ult] [--phone]
const arg=k=>{const i=process.argv.indexOf('--'+k);return i<0?null:process.argv[i+1]},cls=arg('cls')||'bram',only=arg('only');
await evalJS(`BR_KEYS.forEach(k=>BR.roster[k]=0);BR.roster.sword=1;BR.guards=false;BR.pick='court';0`);await start(cls,'BR.auto=false');await wait(600);
await evalJS(`{BR.hold=0;window.B=BR.bots[0];B.max=B.hp=1e5;const o=royaleHit;royaleHit=function(e,d,q){const r=o.apply(this,arguments);LOG.push([+(performance.now()/1000-T0).toFixed(2),r]);return r};window.LOG=[];window.T0=0;
 brTickBot=function(b,dt,raw){tickStatuses(b,dt);b.flash.value=0;b.kx*=.9;b.kz*=.9;b.x+=b.kx*dt;b.z+=b.kz*dt;b.g.position.set(b.x,0,b.z);brShow(b,raw,false)}}0`);
const run=async(k,d,go,at,end)=>{if(only&&only!==k)return;await evalJS(`{BR.loot.forEach(o=>o.g.visible=false);kitReset();P.x=-13;P.z=6;P.vx=P.vz=0;B.x=P.x+${d}*Math.cos(YAW+.35);B.z=P.z-${d}*Math.sin(YAW+.35);B.kx=B.kz=0;B.face=Math.atan2(P.x-B.x,P.z-B.z);B.stun=0;P.acd={};P.cd=0;P.hp=P.max;P.inv=0;P.lockT=0;P.tgt=B;LOG.length=0;T0=performance.now()/1000;G.noAttack=true}0`);await wait(150); /* a few frames, so the rival is on screen before the cast: you cannot aim at somebody you do not see */
 await evalJS(`{LOG.length=0;T0=performance.now()/1000;G.noAttack=${k!=='basic'};${go}}0`);
 let was=0;if(k==='ult'){for(const[i,t]of at.entries()){await evalJS(`new Promise(ok=>{const f=()=>{const c=KIT['${cls}'].S.cine;if(!c||c.t>=${t/1000}){G.paused=true;setTimeout(()=>ok(0),60)}else setTimeout(f,3)};f()})`);await shot(cls+'-'+k+i);await evalJS('G.paused=false;0')}was=at[at.length-1]}
 else for(const[i,t]of at.entries()){await wait(t-was);was=t;await shot(cls+'-'+k+i)}await wait(end-was);console.log(cls,k,await evalJS(`JSON.stringify(LOG)+' sum '+LOG.reduce((a,l)=>a+l[1],0)+' me '+[P.x,P.z,camera.fov].map(v=>v.toFixed(1))+' vis '+hero.g.visible+' noAtk '+G.noAttack+' guard '+(P.guard||0)`))};
const K=await evalJS(`KIT['${cls}'].slots`);
await run('basic',2,'',cls==='bram'?[250,1950]:[120,480],2600);
await run(K[0],6,`castActive('${K[0]}')`,cls==='bram'?[150,330]:[60,260],1200);
await run(K[1],2.4,`castActive('${K[1]}')`+(cls==='bram'?`;setTimeout(()=>{P.inv=0;hurtPlayer(20,B.x,B.z,'fire',true);console.log(P.hp)},500)`:''),cls==='bram'?[700,1950]:[200,900],3200);
await run('ult',5,`P.charge=1;tryNova()`,cls==='bram'?[400,900,1120,1330,2200]:[430,750,1150,1600,1800,2300],4200);
