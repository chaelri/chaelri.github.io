// You grow by surviving, faster by fighting: time tiers, the hit bar, what a knockout gives, and that the end of the match pays fighters.
//   node tests/play.mjs tests/steps/rise.js --phone --url '?mute&dev'
const J=e=>evalJS(e),ok=(t,w,x='')=>console.log(t?'ok  ':'FAIL',w,x),gear='BR_GEAR.map(k=>BR.gear[k]).join("")'; // order: armor power visor boots
await J(`BR.guards=false;0`);await start('sword','BR.auto=false');
await J(`{window.RAF=1;BR.hold=0;BR.storm.t=1e6;BR.live=true;for(const o of[...BR.loot])brTake(o);BR.loot=[];for(const e of[...enemies])if(!e.isBot){scene.remove(e.g)}enemies=enemies.filter(e=>e.isBot);
  window.tk=(s,u=BR.me)=>{for(let i=0;i<s*30;i++)brTickPower(u,1/30)}}0`);
await J('tk(29)');ok(await J(gear)==='0000','nothing in the first 29 s',await J(gear));await J('tk(2)');ok(await J(gear)==='0100','30 s: damage I, with no gem picked up',await J(gear));
await J('tk(90)');ok(await J(gear)==='1111','two minutes: one of each',await J(gear));await J('tk(300)');ok(await J(gear)==='2222'&&await J(`$('brRise').hidden`),'time stops at tier II, and the bar goes away',await J(gear));
await J(`BR.gear.boots=0;BR.gear.power=1;BR.me.rise=0;brRiseHit(BR.me,BR.bots[0],150);0`);ok(Math.abs(await J('BR.me.rise')-.5)<.01,'150 damage to a hero is half a bar');
await J(`brRiseHit(BR.me,{isPest:true},300);0`);ok(Math.abs(await J('BR.me.rise')-.5)<.01,'monsters do not fill it');
/* knockouts */
await J(`Object.assign(BR.gear,{armor:0,power:1,visor:0,boots:0});window.ko=()=>{const e=BR.bots[0];e.hp=0;e.state='dead';scene.remove(e.g);enemies=enemies.filter(q=>q!==e);royaleOnKill(e)};ko();0`);ok(await J('BR.gear.power')===2,'a knockout lifts your best power-up');await wait(700);await shot('ko');
await J('ko();0');ok(await J('BR.gear.power')===3,'and only a knockout gets you to III');await J('ko();0');ok(await J(gear)==='1300','then it starts on the next one',await J(gear));
await J(`Object.assign(BR.gear,{armor:3,power:3,visor:3,boots:3});P.guard=5;ko();0`);ok(await J('P.guard')===110,'everything at III: a full shield');
/* rivals live by the same rule */
await J(`{const b=BR.bots[0];Object.assign(b.gear,{armor:0,power:0,visor:0,boots:0});b.rise=0;tk(31,b);const e=BR.bots[1];e.by=b;window.B=b;royaleOnKill(e,true)}0`);ok(await J('B.gear.power')===2,'rivals: one from time, one from a knockout');
await J(`{BR.me.rise=.45;Object.assign(BR.gear,{armor:1,power:1,visor:0,boots:1});brGearHud();brRiseHud();document.body.classList.remove('brKoOn');$('brKo').innerHTML='';BR.me.rise=.999;tk(.1);BR.me.rise=.45;brRiseHud()}0`);await wait(400);await shot('hud');
/* what it pays */
const pay=(w,p,k)=>`Math.round((${w}?BR_PAY.win*8:(8-${p})*BR_PAY.place)+${k}*BR_PAY.ko)`;ok(await J(`${pay(false,4,3)}>${pay(false,2,0)}`),'shards: fourth with 3 knockouts beats hiding to second',await J(`${pay(false,4,3)}+' vs '+${pay(false,2,0)}`));
ok(await J(`rankStep(500,{won:false,place:4,total:8,ko:3})<rankStep(500,{won:false,place:2,total:8,ko:0})`),'rank: the same',await J(`rankStep(500,{won:false,place:4,total:8,ko:3})+' vs '+rankStep(500,{won:false,place:2,total:8,ko:0})`));
ok(!errors.length,'no errors',errors.slice(0,3).join('\n'));
