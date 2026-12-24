// Duos and trios: start, fall, revive, limit, cooldown, a team going out, the win. Photos in --out.
//   node tests/play.mjs tests/steps/squad.js --phone --url '?mute&dev' [--type duos|trios]   (run the two side by side)
const J=e=>evalJS(e),ok=(t,w,x='')=>console.log(t?'ok  ':'FAIL',w,x);
await J(`SCR.go('lobby');0`);await wait(1200);await J(`$('lbPlay').click();0`);await wait(2500);await shot('0-heroes');await J(`$('brRiv').click();0`);await wait(500);await shot('1-solo');
await J(`document.querySelector('[data-type=duos]').click();0`);await wait(300);await shot('2-duos');
ok(await J(`BR.type==='duos'&&JSON.parse(localStorage.getItem('gemArenaRoyale')).type==='duos'`),'the choice is stored');await J(`$('brDone').click();0`);await wait(300);await shot('3-main');
const only=process.argv[process.argv.indexOf('--type')+1];
for(const[type,size]of[['duos',2],['trios',3]].filter(t=>!process.argv.includes('--type')||t[0]===only)){
  await J(`BR.type='${type}';BR.teams=3;0`);await start('sword');await wait(500);
  const t=JSON.parse(await J(`JSON.stringify({n:SQ.n,sizes:[0,1,2,3].map(i=>sqMates(i).length+(i?0:1)),names:BR.bots.map(b=>b.name+(b.ally?'*':'')),near:Math.max(...sqMates(0).map(b=>Math.hypot(b.x-P.x,b.z-P.z))),en:enemies.some(e=>e.ally)})`));
  ok(t.n===4&&t.sizes.every(s=>s===size),type+': four teams of '+size,t.names.join(', '));ok(t.near<9&&!t.en,'teammates start next to you and cannot be aimed at');
  await J(`BR_T.calm=0;for(const b of BR.bots)if(!b.ally){b.x=30;b.z=b.sq*8-16}BR.storm.t=99;0`);await wait(700);await shot(type+'-start');
  /* a teammate falls, I bring them back */
  await J(`window.M=sqMates(0)[0];M.x=P.x+3;M.z=P.z;brFell(M,BR.bots.find(b=>b.sq===1));0`);await wait(500);
  ok(await J(`SQ.fallen.length===1&&!BR.loot.some(o=>Math.hypot(o.x-SQ.fallen[0].x,o.z-SQ.fallen[0].z)<.5)`),'a gem is left, nothing is dropped');await shot(type+'-down');
  await J(`P.x=SQ.fallen[0].x-1;P.z=SQ.fallen[0].z;for(const b of BR.bots)if(!b.ally){b.x=30;b.z=30}0`);await wait(1500);await shot(type+'-reviving');ok(await J(`SQ.fallen.length&&SQ.fallen[0].k>.15`),'standing there fills the circle',await J('SQ.fallen[0]&&SQ.fallen[0].k.toFixed(2)'));
  await wait(2600);const r=JSON.parse(await J(`JSON.stringify({m:sqMates(0).length,hp:sqMates(0).map(b=>[b.hp,b.max]),s:SQ.s[0],f:SQ.fallen.length})`));ok(r.m===size-1&&!r.f&&r.s.cd>0&&r.s.left===size-1,'back up, one revive used, cooldown running',JSON.stringify(r));await shot(type+'-back');
  /* cooldown blocks the next one */
  await J(`M=sqMates(0)[0];M.x=P.x+1;M.z=P.z;brFell(M,null);0`);await wait(1500);ok(await J(`SQ.fallen.length===1&&SQ.fallen[0].k===0`),'no revive during the cooldown');
  await J(`SQ.s[0].cd=0;0`);await wait(4200);ok(await J(`sqMates(0).length===${size-1}`),'after it, it works again');
  /* I fall, a bot brings me back (trios still has a revive; duos is out of them) */
  await J(`SQ.s[0].left=1;SQ.s[0].cd=0;for(const b of BR.bots)if(!b.ally){b.x=30;b.z=30}P.inv=0;BR.lastBy=null;P.hp=0;brLose();0`);await wait(400);ok(await J(`!P.alive&&!BR.over&&!BR.fin`),'I fall, the match goes on');await wait(900);await shot(type+'-me-down');
  let n=0;while(n++<40&&!(await J('P.alive'))&&!(await J('BR.over')))await wait(400);ok(await J(`P.alive&&!G.noAttack&&hero.g.visible&&P.hp>0`),'a teammate brings me back',(n*.4).toFixed(1)+' s '+await J(`JSON.stringify([P.hp,SQ.s[0]])`));await wait(300);await shot(type+'-me-back');
  /* no revives left: final */
  await J(`M=sqMates(0)[0];brFell(M,null);0`);await wait(300);ok(await J(`SQ.s[0].left===0&&!SQ.fallen.some(f=>f.sq===0)`),'no revives left: gone for good, gear dropped');
  /* rivals bring each other back */
  await J(`BR.storm.t=99;{const q=sqMates(1);for(const b of q){b.x=-20;b.z=20;b.foe=null}for(const b of BR.bots)if(b.sq>1){b.x=30;b.z=-30}P.x=0;P.z=-30;brFell(q[0],null)}0`);n=0;while(n++<40&&await J('sqMates(1).length')<size)await wait(400);ok(await J(`sqMates(1).length===${size}`),'rivals revive each other',(n*.4).toFixed(1)+' s');
  /* teams go out one by one, then the win */
  await J(`for(const i of[1,2])for(const b of sqMates(i))brFell(b,null);0`);await wait(300);ok(await J(`SQ.s[1].out&&SQ.s[2].out&&!SQ.s[3].out&&!BR.over&&!SQ.fallen.some(f=>f.sq===1||f.sq===2)&&$('waveT').textContent!==''`),'two teams out, still playing');
  await J(`for(const b of sqMates(3).slice(1))brFell(b,null);P.inv=9;killEnemy(sqMates(3)[0]);0`);n=0;while(n++<30&&!(await J('BR.over')))await wait(200);ok(await J(`BR.over&&BR.won&&BR.place===1`),'last team out: you win');await wait(3600);await shot(type+'-won');
  /* all of us down = defeat */
  await J(`$('again').click();0`);await wait(1200);await J(`BR.hold=0;0`);await wait(300);ok(await J(`SQ.on&&SQ.s[0].left===${size}&&!SQ.fallen.length`),'play again starts clean');
  await J(`P.inv=0;for(const b of sqMates(0))brFell(b,null);P.hp=0;brLose();0`);n=0;while(n++<30&&!(await J('BR.over')))await wait(200);await wait(2800);ok(await J(`BR.over&&!BR.won`),'everybody down: defeat',await J(`$('over').innerText.replace(/\\n+/g,' / ')`));await shot(type+'-lost');await J('toLobby();0');await wait(1200)}
/* solo is untouched */
await J(`BR.type='solo';0`);await start('sword');await wait(300);ok(await J(`!SQ.on&&!BR.bots.some(b=>b.ally||b.sq!==undefined)&&BR.bots.length>=1&&!document.body.classList.contains('squads')`),'solo is as before');
ok(!errors.length,'no errors',errors.slice(0,3).join('\n'));
