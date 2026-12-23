// Plays whole matches on auto play as fast as the machine can, without drawing: length, places, what gets used.
//   node tests/play.mjs tests/steps/match.js --cls sword --n 4
const arg=(k,d)=>{const i=process.argv.indexOf('--'+k);return i<0?d:process.argv[i+1]},cls=arg('cls','sword'),N=+arg('n',4);
for(let m=0;m<N;m++){
  await evalJS(`{if(!G.title)toLobby();window.M={lo:1e9,t:0,alive:[],box:0,pest:0,gu:0,acts:{},max:0};G.cls='${cls}';SV.s.sel.char='${cls}'}0`);await start(cls,'BR.auto=true');
  await evalJS(`{if(!window.K0){window.K0=royaleOnKill;royaleOnKill=function(e,q){if(e.isBox)M.box++;else if(e.isPest)M.pest++;else if(e.isGuardian)M.gu++;return K0.apply(this,arguments)};window.A0=brAct;brAct=function(b,k){M.acts[b.cls+k]=(M.acts[b.cls+k]||0)+1;return A0.apply(this,arguments)}}window.RAF=1}0`);
  let r;for(let i=0;i<60;i++){r=JSON.parse(await evalJS(`{const a=performance.now();let n=0;while(performance.now()-a<700&&n<600&&!(BR.over||BR.fin||P.hp<=0||!BR.bots.some(b=>b.state!=='dead'))){G.paused=false;$('lvl').style.display='none';step(1/30,M.t,1/30);M.t+=1/30;n++;if(n%150===0)M.alive.push(BR.bots.length+(P.alive?1:0))}JSON.stringify({over:!!(BR.over||BR.fin||P.hp<=0||!BR.bots.some(b=>b.state!=='dead')),left:BR.bots.filter(b=>b.state!=='dead').length,hp:Math.round(P.hp),t:+M.t.toFixed(0),k:BR.kills,loot:BR.looted,gear:Object.values(BR.gear).join(''),box:M.box,pest:M.pest,gu:M.gu,alive:M.alive.join(' '),phase:BR.storm.phase,by:BR.lastBy&&(BR.lastBy.name||BR.lastBy.type)})}`));if(r.over)break}
  console.log(cls,JSON.stringify(r));if(m===N-1)console.log(cls,'moves',await evalJS(`JSON.stringify(M.acts)`));await wait(5200)}
if(errors.length)console.log('ERRORS',errors.slice(0,3));
