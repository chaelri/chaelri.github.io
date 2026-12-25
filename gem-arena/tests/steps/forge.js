// Skill levels, energy, the hunt's bank and the sweep: the rules, and the buttons that lead to them.
//   node tests/play.mjs tests/steps/forge.js --phone --url '?mute&dev' --out /tmp/forge
const J=e=>evalJS(e),ok=(t,w,x='')=>console.log(t?'ok  ':'FAIL',w,x),until=async(e,n=80)=>{for(let i=0;i<n;i++){if(await J(e))return true;await wait(100)}return false},O=async e=>JSON.parse(await J(`JSON.stringify(${e})`));
await J(`localStorage.clear();SV.s.forge={lv:{},eq:{},bag:{},en:{d:'',n:0},wild:{top:0,best:{}},moved:1};G.cls='sword';SV.s.sel.char='sword';SCR.go('lobby');0`);await until("UI.scr==='lobby'&&!washBusy");
let r=await O(`{en:fgEnergy(),l:FG_IDS.map(i=>fgRaw('sword',i)),can:FG_IDS.map(i=>fgCan(fgPrice('sword',i))),buy:fgBuy('sword','s1')}`);
ok(r.en===6,'a new day starts with 6 energy',r.en);ok(r.l.join()==='1,1,0,1,0','two skills and one ultimate to begin with',r.l);ok(!r.can.some(Boolean)&&!r.buy,'nothing for free');
await J(`$('lbFgB').click();0`);await wait(300);ok(await J(`LB.view==='forge'&&$('fuTiles').children.length===5&&$('fuGo').dataset.go==='hunt'`),'five tiles, and the button sends you hunting when you are short');
await J(`fgGive({fire:5000,fireC:60,crown:20});fuDraw();$('fuGo').click();0`);ok(await J(`fgRaw('sword','s1')===2&&fgS().bag.fire===4988`),'the button buys the next level');
await J(`FU.id='s3';fuDraw();$('fuGo').click();0`);ok(await J(`fgHas('sword','s3')`),'opens the third skill');
await J(`document.querySelector('#fuUse [data-u=a]').click();0`);r=await O(`fgEq('sword')`);ok(r.a==='s3'&&r.b==='s2','puts it in slot 1',JSON.stringify(r));
await J(`document.querySelector('#fuTiles [data-id=s2]').click();document.querySelector('#fuUse [data-u=a]').click();0`);r=await O(`fgEq('sword')`);ok(r.a==='s2'&&r.b==='s3','slots trade places',JSON.stringify(r));
r=await O(`(()=>{while(fgBuy('sword','s1'));return{l:fgRaw('sword','s1'),f:fgEq('sword').f}})()`);ok(r.l===10&&r.f===1,'up to level 10, level 5 turns the new version on',JSON.stringify(r));
r=await O(`(()=>{const bad=[];for(const c of BR_KEYS){G.cls=c;for(const id of FG_IDS){for(let l=1;l<=10;l++){const s=fgSay(c,id,l);if(!s||/undefined|NaN/.test(s))bad.push(c+id+l)}FU.id=id;fuDraw();if(/undefined|NaN/.test($('lbForge').textContent))bad.push(c+id)}}G.cls='sword';return bad})()`);ok(!r.length,'every hero has words for every level',r);
r=await O(`(()=>{const g=(l,k)=>{fgS().lv.bow={s1:l,s2:l,u1:l};return +fgPow({hp:100,max:100},k,{}).toFixed(2)};G.cls='bow';P.slots=[...BASE_SLOTS.bow];FG.cur=P.slots[0];const x=[g(1,1),g(3,1),g(10,1),g(10,2)];G.cls='sword';return x})()`);ok(r[0]===1&&r[1]>1.1&&r[2]>=1.5&&r[3]>=1.5,'level 10 hits half again as hard',r);
/* the hunt */
await J(`BRI.len=.2;lbView('wilds');0`);await wait(200);ok(await J(`$('fwLv').querySelectorAll('button:not(:disabled)').length===1`),'only level 1 is open');
await J(`$('fwGo').click();0`);ok(await until('WD.on&&BR.on&&!washBusy&&!G.title'),'the hunt starts');ok(await J('fgEnergy()')===5,'it costs one energy');await until('!(BR.hold>0)',60);
r=await O(`{bots:BR.bots.length,foes:enemies.length,rise:brRiseOn(),map:BR_MAP.id}`);ok(r.bots===0&&r.foes>=51&&!r.rise&&r.map==='wilds','no rivals, monsters only, no power-ups',JSON.stringify(r));
const b0=await O('fgS().bag');await J(`WD.haul={fire:50,natureC:1};P.hp=0;royaleDown();0`);await wait(1500);r=await O('{b:fgS().bag,on:$("wdEnd").classList.contains("on"),top:fgS().wild.top}');ok(r.b.fire===b0.fire+30&&!(r.b.natureC>0)&&r.on&&r.top===0,'falling keeps 60%',JSON.stringify(r));
await J(`$('wdAgain').click();0`);await until('WD.on&&!washBusy&&P.alive&&!$("wdEnd").classList.contains("on")');await until('!(BR.hold>0)',60);r=await O('{e:fgEnergy(),f:fgS().bag.fire}');ok(r.e===4&&r.f===b0.fire+30,'again costs one more, and nothing is paid twice',JSON.stringify(r));
await J(`WD.haul={fire:20,water:20,nature:20};for(const g of WD.guards){g.hp=0;killEnemy(g)}0`);ok(await until('!!WD.king',30),'three guardians down: the king comes');
await J(`{P.x=WD.king.x;P.z=WD.king.z+2;WD.king.hp=0;killEnemy(WD.king)}0`);ok(await until('$("wdEnd").classList.contains("on")',90),'the king falls, the hunt ends');
r=await O('{w:fgS().wild,l:WD.last,n:$("wdAgain").textContent}');ok(r.w.top===1&&r.w.best[1]&&r.w.best[1].crown===1&&r.l.h.fireC===1&&r.n==='level 2','level 2 opens and the haul is remembered',JSON.stringify(r));await shot('end');
/* sweep */
await J(`$('wdLob').click();0`);await until("UI.scr==='lobby'&&!WD.on");await J(`FU.lv=1;lbView('wilds');0`);const b1=await O('fgS().bag'),en=await J('fgEnergy()');await J(`$('fwSw').click();0`);r=await O('{b:fgS().bag,e:fgEnergy(),w:fgS().wild.best[1]}');ok(r.b.fire===b1.fire+r.w.fire&&r.b.crown===b1.crown+1&&r.e===en-1,'a sweep pays the best haul for one energy',JSON.stringify([b1,r]));
await J(`fgS().en.n=0;fuWild();0`);ok(await J(`$('fwGo').disabled&&$('fwSw').disabled&&!startWilds(1)&&!wdSweep(1)`),'no energy, no hunt, no sweep');await J(`fgS().en.d='2020-1-1';0`);ok(await J('fgEnergy()')===6,'a new day fills it up');
r=await O(`loadSave(STORE,Date.now()).s.forge`);ok(r.lv.sword.s1===10&&r.wild.top===1&&r.bag.fire>0,'it survives a reload');
/* leaving half way */
await J(`fuWild();$('fwGo').click();0`);await until('WD.on&&BR.on&&!washBusy&&!G.title');await until('!(BR.hold>0)',60);const b2=await O('fgS().bag');await J(`WD.haul={water:7};toLobby();0`);await wait(500);r=await O('{b:fgS().bag,on:WD.on,w:document.body.classList.contains("wilds")}');ok(r.b.water===(b2.water||0)+7&&!r.on&&!r.w,'leaving keeps what you picked up',JSON.stringify([b2,r]));
await start('sword','BR.auto=false');r=await O(`{b:BR.bots.length,w:document.body.classList.contains('wilds'),s:P.slots,m:BR_MAP.id,z:BR.storm.r<500}`);ok(r.b>0&&!r.w&&r.m!=='wilds'&&r.z&&r.s.includes('counter'),'the next match has rivals, a zone and your own skills',JSON.stringify(r));
ok(!errors.length,'no errors',errors.slice(0,3).join('\n'));
