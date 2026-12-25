// Rank, mastery, titles and the second skills: earned once, saved, worn, and never paid for matches that should not count.
//   node tests/play.mjs tests/steps/climb.js --phone --url '?mute&dev'        LOOK=1: only pictures of every screen
const J=e=>evalJS(e),ok=(t,w,x='')=>console.log(t?'ok  ':'FAIL',w,x),until=async(e,n=60)=>{while(n--&&!(await J(e)))await wait(150);return n>=0};
const click=q=>J(`document.querySelector(${JSON.stringify(q)}).click();0`);
await J(`localStorage.clear();landingTap();0`);await until(`UI.scr==='lobby'&&!washBusy`);
if(process.env.LOOK){
  await J(`duoName='charlie';Object.assign(brSave,{games:41,wins:12,kills:96});SV.s.rank={n:412,best:398,got:{900:1,750:1,600:1,450:1}};SV.s.mas.sword={p:0,l:1};SV.s.mas.sword.p=560;masClaim('sword');SV.s.mas.koa={p:60,l:1};SV.s.title='rising star';SV.s.eq.var.sword=1;lbDraw();lbPlate();0`);await wait(700);
  await shot('home');await click('#lbMe');await wait(700);await shot('climb');await click('#clTab [data-k=titles]');await wait(200);await shot('titles');await click('#lbBack');await click('#lbMasB');await wait(700);await shot('mastery');await click('#lbBack');
  await J(`G.cls='koa';lobbyOn();0`);await click('#lbMasB');await wait(700);await shot('mastery_locked');await click('#lbBack');await click('#lbShop');await wait(500);await shot('shop');await click('#lbBack');
  await J(`BR.queue='solo';0`);await start('sword','BR.auto=false');await J(`BR.queue='solo';BR.kills=3;BR.place=1;BR.bots=[];brEnd(true);0`);await wait(5200);await shot('over');
}else{
/* rank maths */
ok(await J(`rankStep(999,{won:false,place:8,total:8,ko:0})<999&&rankStep(101,{won:false,place:8,total:8,ko:0})<101`),'above 100 a bad match still moves you forward');
ok(await J(`rankStep(60,{won:false,place:8,total:8,ko:0})>60&&rankStep(99,{won:false,place:8,total:8,ko:0})===100&&rankStep(1,{won:true,place:1,total:8,ko:9})===1&&rankStep(2,{won:true,place:1,total:8,ko:0})===1`),'inside the top 100 it costs places, never past 100, and 1 is the end');
/* a standard match */
const play=async(q,js,won)=>{await J(`BR.queue='${q}';0`);await start('sword','BR.auto=false');await J(`BR.queue='${q}';${js};brEnd(${won});0`)};
ok(await J(`SV.s.rank.n===999&&masLv('sword')===1&&!varWants('sword')`),'everybody starts last');
await play('solo','BR.kills=3;BR.place=1',true);const r1=await J('SV.s.rank.n'),p1=await J('SV.s.mas.sword.p');ok(r1<900&&p1===76,'a win: up the ladder, mastery points',`${r1}, ${p1}`);ok(await J(`SV.s.rank.got[900]===1&&SV.s.ledger.some(l=>l.why==='rank:900')`),'rank 900 paid its shards');
ok(await until(`!!document.querySelector('.clR')`,40),'the results screen shows it');await wait(1700);ok(await J(`document.querySelector('.clN').textContent==='${r1}'`),'and counts to the right number',await J(`document.querySelector('.clR').innerText.replace(/\\n+/g,' | ')`));
await J('toLobby();0');await wait(900);await play('solo','BR.kills=2;BR.place=3',false);ok(await J(`masLv('sword')===2`),'second match: mastery 2');ok(await J(`SV.s.ledger.filter(l=>l.why==='rank:900').length===1`),'nothing is paid twice');
/* what does not count */
await J('toLobby();0');await wait(900);const r2=await J('SV.s.rank.n');await play('custom','BR.kills=2;BR.place=1',true);ok(await J(`SV.s.rank.n===${r2}`)&&await J('SV.s.mas.sword.p')>p1,'custom: mastery yes, rank no');
await J('toLobby();0');await wait(900);const m2=await J('SV.s.mas.sword.p');await play('solo','BR.usedAuto=true;BR.kills=5;BR.place=1',true);ok(await J(`SV.s.rank.n===${r2}&&SV.s.mas.sword.p===${m2}`),'auto: neither');
/* the second version of a skill: level 5 in the skills panel (js/forge-ui.js) */
await J('toLobby();0');await wait(900);await J(`G.cls='sword';lobbyOn();0`);await click('#lbMasB');ok(await J(`$('lobby').dataset.view==='mastery'&&masLv('sword')>=2&&!varWants('sword')`),'mastery opens, and no longer hands out the second version');await click('#lbBack');
await J(`{const f=fgS(),q=fgVarId('sword');(f.lv.sword=f.lv.sword||{})[q]=5;FU.id=q;lbPlate()}0`);await click('#lbFgB');await J(`document.querySelector('#fuTiles [data-id="'+fgVarId('sword')+'"]').click();0`);await click('#fuHead [data-f="1"]');ok(await J(`varWants('sword')`),'level 5 opens it, picked in the skills panel');
await click('#lbBack');await J(`BR.queue='solo';0`);await start('sword','BR.auto=false');ok(await J(`VAR.on==='sword'&&document.querySelector('#acts .act').title==='fire vortex'`),'on in the match, the button says so');
await J('toLobby();0');await wait(900);ok(await J(`fgRaw('koa',fgVarId('koa'))<5&&!varWants('koa')`),'koa has not earned theirs yet');await start('koa','BR.auto=false');ok(await J(`VAR.on===''`),'and plays the standard one');
/* titles and looks */
await J('toLobby();0');await wait(900);await J(`SV.s.mas.koa={p:2300,l:1};masClaim('koa');G.cls='koa';lobbyOn();0`);ok(await J(`masLv('koa')===10&&SV.s.own['look:koa:prime']===1&&SV.s.mas.koa.l===10`),'level 10 hands over everything');
const hex=`heroOf('koa').mats[0][0].uniforms.uB.value.getHexString()`,h0=await J(hex);await click('#lbMasB');await click('#maTrack [data-l="10"]');ok(h0!==await J(hex)&&await J(`SV.s.eq.look.koa==='prime'`),'prime is on');await click('#maTrack [data-l="9"]');ok(await J(`SV.s.title==='apex'`),'title: apex');
await click('#lbBack');ok(await J(`$('lbStat').textContent==='apex'`),'your plate says so');await click('#lbMe');ok(await J(`$('lobby').dataset.view==='climb'&&$('clNow').textContent===String(SV.s.rank.n)`),'tapping your plate opens the climb');
const n=await J('SV.s.rank.n');await J('persist();0');await send('Page.reload');await wait(1500);await until(`!!(window.__arena&&document.body.classList.contains('ready'))`,80);await wait(500);await J('landingTap();0');await until(`UI.scr==='lobby'&&!washBusy`);
ok(await J(`SV.s.rank.n===${n}&&SV.s.title==='apex'&&masLv('koa')===10&&varWants('sword')&&SV.s.eq.look.koa==='prime'`),'all of it is there after a reload');
/* somebody who played before all this */
await J(`{const h={koa:{g:20,w:5,k:30}};delete SV.s.flags.mas;SV.s.mas={};brSave.hero=h;climbInit()}0`);ok(await J(`SV.s.mas.koa.p===600&&masLv('koa')===5&&SV.s.own['look:koa:dawn']===1`),'old matches count, once',await J('SV.s.mas.koa.p'))}
ok(!errors.length,'no errors',errors.slice(0,3).join('\n'));
