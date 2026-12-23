// One rival against another, many rounds, full damage and no gear: who wins each pairing of --cls against everybody else.
//   node tests/play.mjs tests/steps/versus.js --url '?mute&dev' --cls sable [--against bow,rook] [--n 24] [--js "SB_CFG.flee=0"]
const arg=(k,d)=>{const i=process.argv.indexOf('--'+k);return i<0?d:process.argv[i+1]},cls=arg('cls','sable'),N=+arg('n',24);
await evalJS(`BR_T.duel=1;${arg('js','')};for(const k of BR_KEYS)BR.roster[k]=1;BR.guards=false;BR.pick='court';0`);await start('sword','BR.auto=false');await wait(300);
await evalJS(`{window.RAF=1;BR.hold=0;BR.storm.t=1e6;BR.loot.forEach(o=>scene.remove(o.g));BR.loot=[];for(const e of [...enemies])if(!e.isBot)scene.remove(e.g);enemies=enemies.filter(e=>e.isBot);window.ALL=[...BR.bots];window.OUT=null;
 brFoes=u=>BR.bots.filter(b=>b!==u&&b.state!=='dead');brFell=e=>{OUT??=e};
 window.round=(a,b,i)=>{const t=i*2.4;BR.bots=[a,b];enemies=[a,b];for(const o of ALL)if(o!==a&&o!==b){o.x=o.z=-36;o.g.position.set(-36,0,-36)}
  [a,b].forEach((o,j)=>{const s=j?-1:1;brKitsClean&&j===0&&brKitsClean();Object.assign(o,{x:s*Math.sin(t)*5.5,z:s*Math.cos(t)*5.5+9,hp:o.max,act:null,ult:0,inv:0,rollT:0,rollCD:0,stun:0,frozen:0,root:0,guard:0,cd:0,cdE:0,cdR:0,skillCD:0,kSlow:0,veil:0,grit:0,stored:0,staticN:0,garden:0,brCond:null,foe:j?a:b,foeT:G.time,react:.2,hitBy:null,healT:0,statuses:{}})});OUT=null;
  let s=0;while(!OUT&&s<60){P.hp=P.max;P.inv=9;P.x=39;P.z=39;BR.outside=false;BR.storm.t=1e6;G.paused=false;step(1/60,G.time,1/60);s+=1/60}return[OUT?OUT===a?0:1:.5,s,Math.max(a.hp,0)/a.max,Math.max(b.hp,0)/b.max]}}0`);
for(const o of await evalJS('BR_KEYS.join()').then(s=>s.split(','))){if(o===cls||arg('against','')&&!arg('against').split(',').includes(o))continue;let w=0,t=0,h=0;for(let i=0;i<N;i++){const r=JSON.parse(await evalJS(`JSON.stringify(round(ALL.find(b=>b.cls==='${cls}'),ALL.find(b=>b.cls==='${o}'),${i}))`));w+=r[0];t+=r[1];h+=r[2]-r[3]}
 console.log(cls.padEnd(8),'vs',o.padEnd(8),'wins',Math.round(w/N*100)+'%','length',(t/N).toFixed(1)+'s','health lead',(h/N*100).toFixed(0)+'%');if(process.argv.includes('--json'))console.log(JSON.stringify({duel:[cls,o],win:w/N,lead:h/N,len:t/N}))}
if(errors.length)console.log('ERRORS',errors.slice(0,3));
