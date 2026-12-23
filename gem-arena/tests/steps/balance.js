// Rivals only, 2 of each hero, no player: who wins, who gets the most kills, how many ultimates each hero fires a minute.
//   node tests/play.mjs tests/steps/balance.js --url '?mute&dev' --n 8 [--duel 1]   (1 = full damage, like real players)
const N=+(process.argv[process.argv.indexOf('--n')+1])||6,D=process.argv.indexOf('--duel');if(D>0)await evalJS(`BR_T.duel=${+process.argv[D+1]};0`);await evalJS(`for(const k of BR_KEYS)BR.roster[k]=2;0`);await start('sword','BR.auto=false');
await evalJS(`{window.RAF=1;window.S={win:{},kills:{},ult:{},life:{},place:{},dmg:{},t:0,n:0,games:0};const add=(o,k,v)=>o[k]=(o[k]||0)+v;
 brFoes=u=>BR.bots.filter(b=>b!==u&&b.state!=='dead');const K=royaleOnKill;royaleOnKill=function(e,q){if(e.isBot){add(S.place,e.cls,BR.bots.length);if(e.by&&e.by.isBot)add(S.kills,e.by.cls,1)}return K.apply(this,arguments)};brFell=(f=>function(e,s){if(e.isBot)e.by=s;return f.apply(this,arguments)})(brFell);
 const A=brAct;brAct=function(b,k){if(k==='ult')add(S.ult,b.cls,1);return A.apply(this,arguments)};const H=brHurt;brHurt=function(e,d,s){const h=e.hp+(e.guard||0);H.apply(this,arguments);if(s&&s.isBot&&e.isBot)add(S.dmg,s.cls,Math.max(0,h-Math.max(0,e.hp)-(e.guard||0)))};window.addS=add}0`);
for(let g=0;g<N;g++){if(g){await evalJS('toLobby();0');await wait(300);await start('sword','BR.auto=false')}await evalJS(`{BR.hold=0;S.g=0}0`);
 for(let i=0;i<80;i++){const d=await evalJS(`(()=>{const a=performance.now();let n=0;while(performance.now()-a<600&&n<900&&BR.bots.length>1&&S.g<240){P.hp=P.max;P.inv=9;P.x=39;P.z=39;BR.outside=false;G.paused=false;step(1/30,S.g,1/30);S.g+=1/30;S.t+=1/30;for(const b of BR.bots)addS(S.life,b.cls,1/30);n++}return BR.bots.length<2||S.g>=240})()`);if(d)break}
 await evalJS(`{S.games++;S.n+=S.g;const w=BR.bots;if(w.length===1){addS(S.win,w[0].cls,1);addS(S.place,w[0].cls,0)}else for(const b of w)addS(S.place,b.cls,w.length/2)}0`)}
const s=JSON.parse(await evalJS('JSON.stringify(S)'));const per=(o,k,m=1)=>((o[k]||0)*m);
console.log(JSON.stringify({games:s.games,len:Math.round(s.n/s.games),raw:s}));if(errors.length)console.log('ERRORS',errors.slice(0,3));
