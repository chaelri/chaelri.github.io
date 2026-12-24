// The rivals' Kael, Wren, Sol, Bram or Sable uses every move on a hero that stands still: prints what landed, takes pictures.
//   node tests/play.mjs tests/steps/kits.js --url '?mute&dev' --cls sword
const cls=process.argv[process.argv.indexOf('--cls')+1]||'sword';
await evalJS(`for(const k of BR_KEYS)BR.roster[k]=0;BR.roster['${cls}']=1;BR.pick='court';BR.guards=false;0`);await start(cls==='sword'?'bow':'sword');await wait(500);
await evalJS(`{window.LOG=[];window.B=BR.bots[0];B.max=B.hp=1e6;P.max=P.hp=1e6;const h=brHurtMe;brHurtMe=function(d,b,x,z,el){const p=P.hp;h.apply(this,arguments);LOG.push([+(G.time-T0).toFixed(2),d,Math.round(p-P.hp)])};window.T0=0;G.noAttack=true;BR.live=true;const pl=brPlan;brPlan=(u,dt)=>u.isMe?pl(u,dt):{x:u.x,z:u.z,go:false,face:null,foe:null};BR.storm.t=1e6}0`);
const run=async(k,d,ms,at)=>{await evalJS(`{BR.loot.forEach(o=>o.g.visible=false);P.x=-10;P.z=3;B.x=-10-${d}*.7;B.z=3+${d}*.7;B.act=null;B.stun=0;B.inv=0;B.gear.power=0;B.rally=0;P.kx=P.kz=0;P.hp=1e6;BR.rootT=0;LOG.length=0;T0=G.time;brAct(B,'${k}',BR.me)}0`);
 for(const[i,t]of at.entries()){await wait(t-(i?at[i-1]:0));await shot(cls+'-'+k+i)}await wait(ms-at[at.length-1]);
 console.log(cls,k,await evalJS(`JSON.stringify(LOG)+' total '+LOG.reduce((a,l)=>a+l[2],0)+' me '+[P.x,P.z].map(v=>v.toFixed(1))+' root '+BR.rootT.toFixed(1)+' act '+(B.act&&B.act.k)`))};
if(cls==='sword'){await run('swing',2,700,[200]);await run('whirl',2,1500,[600]);await run('cleave',4,4600,[600,2000]);await run('ult',6,5200,[700,1500,2900])}
if(cls==='bow'){for(let i=0;i<5;i++)await run('shot',8,900,[500]);await run('snipe',8,1000,[350]);await run('snare',8,1200,[200,700]);await run('ult',9,3200,[1200,1850])}
if(cls==='support'){for(let i=0;i<3;i++)await run('sweep',2,600,[250]);await run('rally',4,1500,[900]);await run('pull',5,1500,[450,1000]);await run('ult',4,2500,[1300])}
if(cls==='bram'){for(let i=0;i<3;i++)await run('maul',2,900,[380]);await run('charge',6,1100,[300]);await run('bulwark',2.4,2500,[800,1950]);await run('ult',6,5400,[700,1050,1500])}
if(cls==='sable'){for(let i=0;i<2;i++)await run('fang',2,600,[150]);await run('shadowstep',6,900,[60,300]);await run('veil',6,800,[400]);await run('fang',2,700,[150]);await run('ult',6,3000,[350,900,1700])}
if(cls==='koa'){for(let i=0;i<3;i++)await run('jab',2,600,[140]);await run('dive',7,1700,[60,350,720]);await run('breach',2,800,[160]);await run('surf',4,1300,[300,560]);await run('ult',6,3100,[420,980,1420,1750,2200])}
if(cls==='iris'){for(let i=0;i<4;i++)await run('slug',8,700,[180]);await run('salvo',8,850,[180,430]);await run('kickshot',3,800,[340]);await run('ult',10,2600,[400,960,1280])}
