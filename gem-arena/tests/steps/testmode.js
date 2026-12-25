// Test mode: unlocks everything on a copy of the save, and switching it off gives the real one back untouched.
//   node tests/play.mjs tests/steps/testmode.js --phone --url '?mute&dev'
const J=e=>evalJS(e),ok=(t,w,x='')=>console.log(t?'ok  ':'FAIL',w,x),until=async(e,n=80)=>{while(n--&&!(await J(e)))await wait(150);return n>=0};
const home=async()=>{await wait(1500);await J(`landingTap();0`);await until(`UI.scr==='lobby'&&!washBusy`);await wait(800)};
const flip=async j=>{await J(`$('lbSet').click();0`);await wait(400);await J(`$('lbSheet').querySelector('[data-i="4"][data-j="${j}"]').click();0`).catch(()=>{});await wait(2500)};
await J(`localStorage.clear();0`);await home();await J(`SV.s.wallet.shards=7;persist();0`);
const real=await J(`localStorage.getItem('gemArenaSave')`);
await J(`$('lbSet').click();0`);await wait(500);await shot('settings');await J(`$('shX').click();0`);
await flip(1);await home();await shot('on');
ok(await J(`TESTM&&SV.s.wallet.shards===99999&&Object.keys(MAS_TITLE).every(c=>masLv(c)===10)&&!!SV.s.own['look:lumi:prime']&&!!SV.s.own['ko:coronation']`),'everything is unlocked');
await J(`SV.s.rank.n=5;persist();0`);
{const now=JSON.parse(await J(`localStorage.getItem('gemArenaSave')`)),was=JSON.parse(real),diff=Object.keys(was).filter(k=>k!=='updated'&&JSON.stringify(was[k])!==JSON.stringify(now[k]));ok(!diff.length,'the real save is untouched',diff.map(k=>k+' '+JSON.stringify(was[k])+' -> '+JSON.stringify(now[k])).join('; '))}
await flip(0);await home();
ok(await J(`!TESTM&&SV.s.wallet.shards===7&&SV.s.rank.n===999&&masLv('lumi')===1&&!SV.s.own['ko:coronation']`),'off gives the real progress back');
console.log(errors.length?'FAIL '+errors.slice(0,4).join('\n'):'ok   no errors');
