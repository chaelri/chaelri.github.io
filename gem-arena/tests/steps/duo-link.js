// The line between the phones breaking in every way it can, in the middle of a match.
const st=`({on:MP.on,wait:!!DUO.wait,p2p:NET.p2p,paused:G.paused,scr:UI.scr,why:DUO.why,hp:P.hp,over:BR.over})`,say=async t=>console.log(t,JSON.stringify(await both(st)));
await sit('support','bow','ffa',{sword:1,bow:0,support:1});await ready();await both('BR.auto=false;0');await wait(3600);
/* 1. the direct line dies: play goes on through Firebase, then goes direct again */
await A.evalJS('window.G0=0;window.L0=0;{const t=duoTick;duoTick=function(r){t(r);const g=netNow()-NET.last;if(g>window.L0)window.L0=g}};NET.pc.close();NET.p2p=false;NET.tryAt=netNow();0');await wait(2500);await say('direct line cut');
const x=await A.evalJS(`P.x+=0;joy.x=0;[P.x,P.z]`),y=await B.evalJS('[MP.peer.x,MP.peer.z]');ok(Math.hypot(x[0]-y[0],x[1]-y[1])<1,'same place on both phones over the fallback');
ok((await both('MP.on')).every(Boolean),'match goes on');await A.until('NET.p2p',25000);await B.until('NET.p2p',25000);ok(true,'direct again','longest silence '+Math.round(await A.evalJS('L0'))+' ms');
/* 2. she looks at a message: both wait, then carry on */
await B.evalJS(`Object.defineProperty(document,'hidden',{configurable:true,get:()=>true});document.dispatchEvent(new Event('visibilitychange'));0`);await A.until('DUO.wait',4000);await wait(400);await A.shot('wait-a');await say('karla hides the app');
const hp=await A.evalJS('[G.time,BR.storm.t]');await wait(1200);const h2=await A.evalJS('[G.time,BR.storm.t]');ok(hp[0]===h2[0]&&hp[1]===h2[1],'the match stands still');
await B.evalJS(`Object.defineProperty(document,'hidden',{configurable:true,get:()=>false});document.dispatchEvent(new Event('visibilitychange'));0`);await A.until('!DUO.wait&&!G.paused',5000);await wait(800);await say('back');ok((await both('MP.on&&!DUO.wait')).every(Boolean),'carries on');
/* 3. the menu does not stop the match */
await A.evalJS('togglePause()');await wait(300);await A.shot('menu-a');const t1=await A.evalJS('G.time');await wait(500);ok(await A.evalJS('G.time')>t1,'the menu does not stop time');await A.evalJS('togglePause()');
/* 4. I fall in a free for all: I watch karla, and see the results when she is done */
await A.evalJS('BR.lastBy=null;P.hp=0;brLose();0');await wait(2600);await A.shot('watch-a');await B.shot('watch-b');ok(await B.evalJS(`MP.peer.state==='dead'&&!BR.over`),'karla sees charlie fall and plays on');
const w=await A.evalJS('[P.x-MP.peer.x,P.z-MP.peer.z]');ok(Math.hypot(...w)<1.5,'charlie watches karla');
await A.evalJS('for(const b of[...BR.bots])if(!b.net){b.hp=0;brFell(b,MP.peer)};0');await B.until('BR.over',9000);await A.until('BR.over',9000);await wait(3200);await A.shot('res-a');await B.shot('res-b');console.log(await both(`$('overT').innerText.replace(/\\n+/g,' · ')`));
/* 5. play again, from the results */
await A.evalJS(`$('again').click()`);await wait(400);console.log(await both(`$('again').textContent`));await A.shot('again-a');await B.shot('again-b');await B.evalJS(`$('again').click()`);await A.until('MP.on&&DUO.live&&!BR.over');await B.until('MP.on&&DUO.live&&!BR.over');ok(true,'rematch');await wait(4000);
/* 6. she closes the app and opens it again */
await B.load();await wait(300);await say('karla reopened');await B.evalJS(`SCR.go('lobby');new Promise(r=>setTimeout(r,900))`);await B.evalJS(`$('lbDuo').click()`);await A.until(`!MP.on&&UI.scr==='modes'`,9000);await A.until('duoHere()');await wait(500);await A.shot('back-a');console.log(await both('duoStat()'));await ready();ok(true,'plays again after reopening');
/* 7. leaving from the menu */
await wait(1500);await B.evalJS('toLobby()');await A.until('!MP.on',5000);await wait(900);console.log(await both(`[UI.scr,duoStat(),MP.room]`));ok(await B.evalJS(`!document.body.classList.contains('duo')&&!MP.room`),'back to single player');
await B.evalJS(`G.cls='sword';G.mode='royale';startGame();0`);await wait(1500);ok(await B.evalJS('!MP.on&&BR.bots.length>0&&!BR.bots.some(b=>b.net)'),'a solo match right after is a normal one');
