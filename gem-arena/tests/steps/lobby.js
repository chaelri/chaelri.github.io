// The lobby: hero, modes, teammates, finding a match, shop, settings, and that all of it is still there after a reload.
//   node tests/play.mjs tests/steps/lobby.js --phone --url '?mute&dev'
const J=e=>evalJS(e),ok=(t,w,x='')=>console.log(t?'ok  ':'FAIL',w,x),until=async(e,n=60)=>{while(n--&&!(await J(e)))await wait(150);return n>=0};
const click=q=>J(`document.querySelector(${JSON.stringify(q)}).click();0`);
await J(`localStorage.clear();landingTap();0`);await until(`UI.scr==='lobby'&&!washBusy`);
ok(await J(`BR.queue==='solo'&&$('lobby').dataset.view==='home'&&heroOf(G.cls).g.visible`),'solo first, your hero stands there');
/* hero */
await click('#lbPick');await until(`UI.scr==='modes'&&!washBusy`);await click('.cl[data-c=koa]');ok(await J(`$('clNext').textContent.trim()==='select'`),'hero select says select');await click('#clNext');await until(`UI.scr==='lobby'&&!washBusy`);
ok(await J(`G.cls==='koa'&&$('lbWho').textContent==='koa'&&heroOf('koa').g.visible&&!heroOf('sword').g.visible`),'back in the lobby as koa');
/* teammates */
await click('[data-q=trios]');ok(await J(`BR.mates.length===2&&!BR.mates.includes('koa')&&$('lbMates').children.length===2`),'trios: two bots come along');
const was=await J('BR.mates.join()');await J(`$('lbMates').firstChild.click();0`);ok(was!==await J('BR.mates.join()'),'tapping one swaps them',await J('BR.mates.join()'));
/* cancel */
await click('#lbPlay');await wait(700);ok(await J(`$('lobby').dataset.view==='queue'&&!!LB.q`),'play starts looking');await click('#qX');ok(await J(`!LB.q&&!BR.lineup&&!BR.nextMap&&$('lobby').dataset.view==='home'`),'cancel stops it');
/* the standard matches */
const maps=[];for(const[m,n,teams]of[['solo',8,0],['duos',10,5],['trios',12,4]]){
  await J(`BR.pick='bay';lbMode('${m}');0`);await click('#lbPlay');await wait(100);const line=await J(`JSON.stringify([BR.mates,BR.lineup.flat()])`),next=await J('BR.nextMap');ok(await until(`BR.on&&!G.title`),m+' found a match');await wait(200);
  const r=JSON.parse(await J(`JSON.stringify({n:BR.bots.length+1,t:SQ.on?SQ.n:0,map:BR_MAP.id,w:BR_PHASES[0].wait,c:G.cls,b:[sqMates(0).map(b=>b.cls),BR.bots.filter(b=>!b.ally).map(b=>b.cls)]})`));maps.push(r.map);
  ok(r.n===n&&r.t===teams&&r.w===40&&r.c==='koa'&&r.map===next,`${m}: ${n} heroes${teams?', '+teams+' teams':''}`,r.map);ok(JSON.stringify(r.b)===line,m+': the heroes you saw are the heroes in the match');
  await J('toLobby();0');await wait(900)}
console.log('     maps',maps.join(', '));
/* custom */
await click('[data-q=custom]');await click('#lbPlay');await until(`UI.scr==='modes'&&!washBusy`);ok(await J(`$('cls').dataset.step==='map'`),'custom opens the map screen');await click('[data-foes="3"]');await click('[data-map=sands]');await click('#brGo');await until('BR.on&&!G.title');
ok(await J(`BR.bots.length===3&&BR_MAP.id==='sands'&&BR_PHASES[0].wait===24`),'custom: your map, your number of rivals');
/* shop: too poor, then not */
await J('toLobby();0');await wait(900);await J(`SV.s.wallet.shards=130;renderWallet();0`);await click('#lbShop');await click('#stGrid [data-id=onyx]');ok(await J(`$('stGo').disabled&&$('stGo').textContent==='170 more shards'`),'too poor for onyx');
const hex=`heroOf('koa').mats[0][0].uniforms.uB.value.getHexString()`,h0=await J(`lbLook(),${hex}`);await click('#stGrid [data-id=ember]');ok(h0!==await J(hex),'you see it on the hero before you buy');await click('#lbBack');ok(h0===await J(hex)&&await J('SV.s.wallet.shards===130'),'leaving without buying puts it back');
await click('#lbShop');await click('#stGrid [data-id=ember]');await click('#stGo');const h1=await J(hex);ok(h1!==h0&&await J(`SV.s.wallet.shards===10&&SV.s.eq.look.koa==='ember'`),'bought and worn');await click('#stGo');ok(await J('SV.s.wallet.shards===10'),'a second tap costs nothing');
await J(`SV.s.wallet.shards=800;stTab('trail');stPick('comet');stGo();stTab('ko');stPick('bloom');stGo();0`);ok(await J(`SV.s.wallet.shards===300&&SV.s.eq.trail==='comet'&&SV.s.eq.ko==='bloom'`),'trail and knockout too');
/* they show up in a match, and only change how it looks */
await J(`lbMode('solo');0`);await start('koa','BR.auto=false');await wait(400);ok(await J(`hero.mats[0][0].uniforms.uB.value.getHexString()`)===h1,'the look is on in the match');
await J(`window.T0=0;{const f=trail;trail=function(x,y,z,el){if(String(el).startsWith('shop_'))T0++;return f.apply(this,arguments)}}BR.hold=0;royaleTick(.03,.03);P.vx=5;for(let i=0;i<30;i++)royaleTick(1/60,1/60);0`);ok(await J('T0>0||brBushAt(P.x,P.z)>=0'),'the trail follows you',await J('T0'));
await J(`window.K0=0;{const f=koFx;koFx=function(id){if(id)K0++;return f.apply(this,arguments)}}{const e=BR.bots[0];e.x=P.x+3;e.z=P.z;killEnemy(e)}0`);await wait(300);ok(await J('K0===1'),'the knockout burst plays');
/* settings */
await J('toLobby();0');await wait(900);await click('#lbSet');await J(`[...document.querySelectorAll('.shR button')].find(b=>b.textContent==='karla').click();0`);await click('#shX');ok(await J(`$('lbName').textContent==='karla'&&!$('lbSheet').classList.contains('on')`),'settings: the name changes');
/* reload */
await J('persist();0');await send('Page.reload');await wait(1500);await until(`!!(window.__arena&&document.body.classList.contains('ready'))`,80);await wait(500);await J('landingTap();0');await until(`UI.scr==='lobby'&&!washBusy`);
ok(await J(`G.cls==='koa'&&SV.s.eq.look.koa==='ember'&&!!SV.s.own['trail:comet']&&duoName==='karla'&&${hex}==='${h1}'`),'after a reload: still koa, still ember, still yours');
ok(!errors.length,'no errors',errors.slice(0,3).join('\n'));
