// Is a second skill a choice or an upgrade? Your hero on auto against four rivals one on one, second skill on and off.
//   node tests/play.mjs tests/steps/variant-duel.js --url '?mute&dev' --cls koa,iris [--n 10] [--js "..."]
const arg=(k,d)=>{const i=process.argv.indexOf('--'+k);return i<0?d:process.argv[i+1]},N=+arg('n',10);
for(const cls of arg('cls','koa').split(',')){
  await evalJS(`${arg('js','')};for(const k of BR_KEYS)BR.roster[k]=1;BR.guards=false;BR.pick='court';VAR.force=0;0`);await start(cls,'BR.auto=true;BR.usedAuto=true');await wait(300);
  await evalJS(`{window.RAF=1;BR.hold=0;BR.storm.t=1e6;BR.loot.forEach(o=>scene.remove(o.g));BR.loot=[];for(const e of [...enemies])if(!e.isBot)scene.remove(e.g);window.ALL=[...BR.bots];window.OUT=null;window.HP=.55;
   if(!window.HK){window.HK=1;const f=brFell;brFell=function(){if(window.ALL){OUT??='bot';return}return f.apply(this,arguments)};const d=royaleDown;royaleDown=function(){if(window.ALL){OUT??='me';return}return d.apply(this,arguments)};const z=brFinish;brFinish=function(u){if(window.ALL){OUT??=u.isBot?'bot':'me';return}return z.apply(this,arguments)}}
   window.round=(o,i,v)=>{const t=i*2.4;VAR.force=v;BR.bots=[o];enemies=[o];for(const q of ALL)if(q!==o){q.x=q.z=-36;q.g.position.set(-36,0,-36)}brKitsClean();clearSnares();brEquip('${cls}');
    P.alive=true;P.roll=0;P.rollCD=0;P.inv=0;P.atkT=-1;P.cd=0;P.stun=0;P.kx=P.kz=P.vx=P.vz=0;P.x=Math.sin(t)*5.5;P.z=Math.cos(t)*5.5+9;P.tgt=P.lock=null;BR.rootT=0;BR.over=false;
    Object.assign(o,{x:-Math.sin(t)*5.5,z:-Math.cos(t)*5.5+9,hp:o.max*HP,act:null,ult:0,inv:0,rollT:0,rollCD:0,stun:0,frozen:0,root:0,guard:0,cd:0,cdE:0,cdR:0,skillCD:0,kSlow:0,veil:0,grit:0,stored:0,staticN:0,garden:0,brCond:null,foe:BR.me,foeT:G.time,react:.2,hitBy:null,healT:0,statuses:{},state:'run'});OUT=null;
    let s=0;while(!OUT&&s<30){BR.outside=false;BR.storm.t=1e6;G.paused=false;step(1/60,G.time,1/60);s+=1/60;}
    return[OUT==='bot'?1:OUT?0:.5,s,Math.max(P.hp,0)/P.max-Math.max(o.hp,0)/o.max/HP]}}0`);
  const out=[[0,0,0],[0,0,0]];let n=0; /* the two take turns, so nothing that drifts over a long page can favour one */
  for(let i=0;i<N;i++)for(const o of['bram','iris','sable','support'].filter(k=>k!==cls)){n++;for(const v of i%2?[1,0]:[0,1]){const r=JSON.parse(await evalJS(`JSON.stringify(round(ALL.find(b=>b.cls==='${o}'),${i},${v}))`));r.forEach((x,j)=>out[v][j]+=x)}}
  for(const v of[0,1])out[v]=out[v].map(x=>x/n);
  const p=x=>Math.round(x*100)+'%';console.log(cls.padEnd(8),'standard wins',p(out[0][0]),'lead',p(out[0][2]),(out[0][1]).toFixed(1)+'s','| second wins',p(out[1][0]),'lead',p(out[1][2]),(out[1][1]).toFixed(1)+'s');
  await evalJS('window.ALL=null;VAR.force=null;toLobby();0');await wait(700)}
if(errors.length)console.log('ERRORS',errors.slice(0,3));
