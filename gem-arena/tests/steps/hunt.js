// What a beaten monster lends you (js/royale-hunt.js): every trait does what it says, for you and for a rival, and runs out after 15 seconds.
//   node tests/play.mjs tests/steps/hunt.js [--phone]
const ok=(n,v,x='')=>console.log(v?'ok  ':'FAIL',n,x),J=async c=>JSON.parse(await evalJS(`JSON.stringify(${c})`));
await start('sword','BR.auto=false');await wait(400);
/* a quiet spot: one rival, held still, nothing else near; time is stepped by hand */
await evalJS(`{window.K=BR.bots[0];BR.bots.slice(1).forEach(b=>{scene.remove(b.g);b.state='dead'});BR.bots=[K];enemies=[K];BR.storm.t=1e6;
  window.kill=(type,by)=>{const n=BR.loot.length;spawnEnemy(type,P.x+2,P.z,'fire',{elite:false});const e=enemies[enemies.length-1];e.isPest=!TYPES[type].slam;e.isGuardian=!e.isPest;e.state='chase';e.tier=1;e.lastBy=by;e.by=by;killEnemy(e,!by.isMe);return BR.loot.length-n};
  window.wipe=()=>{for(const u of[BR.me,K]){u.hunt=[];u.hk=null;u.hBurn=0;u.chill=0;u.huntT=0}P.hp=P.max;P.burn=P.chill=P.inv=0;P.guard=0;K.hp=K.max;K.guard=0;K.rollT=0;K.inv=0;K.act=null;K.rollCD=99;K.state='chase';BR.gear.power=BR.gear.boots=BR.gear.armor=0;K.gear.power=K.gear.armor=K.gear.boots=0};G.paused=true;wipe()}0`);
const all=await J('Object.keys(BR_HUNT)'),maps=await J(`Object.values(BR_MAPS).filter(m=>!m.wild).flatMap(m=>m.pests||[])`);
ok('every kind that lives on a map has a trait',maps.length>0&&maps.every(k=>all.includes(k)),maps.join(' '));
ok('no monster drops loot',(await J(`BR_HUNT&&Object.keys(BR_HUNT).map(k=>kill(k,BR.me))`)).every(n=>n===0));
ok('all of them stack, capped',await J(`BR.me.hunt.length===Object.keys(BR_HUNT).length&&BR.me.hk.dmg===BRH.cap.dmg&&BR.me.hk.cut===BRH.cap.cut`));
await evalJS('wipe()');
const me=async(k,c)=>{await evalJS(`wipe();kill('${k}',BR.me)`);return J(c)};
ok('shard: +20% damage',Math.abs(await me('shard','royalePowerMult()')-1.2)<1e-6);
ok('wolf: +20% speed',Math.abs(await me('wolf','BR.me.hk.spd')-.2)<1e-6,await J('royaleSpeedMult()'));
ok('golem: a 20 hit lands as 12',await me('golem',`(()=>{const h=P.hp;brHurtMe(20,K,K.x,K.z,K.el);return Math.round(h-P.hp)})()`)===12);
ok('cactus: 30% goes back',await me('cactus',`(()=>{const h=K.hp;brHurtMe(20,K,K.x,K.z,K.el);return Math.round(h-K.hp)})()`)===6);
ok('mummy: hits heal',await me('mummy',`(()=>{P.hp=50;brHuntHit(BR.me,K,20);return Math.round(P.hp)})()`)===54);
ok('shroom: grows back mid-fight',await me('shroom',`(()=>{P.hp=50;BR.me.hitT=G.time;for(let i=0;i<50;i++)brTickHunt(BR.me,.1);return P.hp>50+P.max*.09&&P.hp<50+P.max*.11})()`));
ok('spitter: the rival burns, never dies of it',await me('spitter',`(()=>{K.hp=6;brHuntHit(BR.me,K,5);const on=K.hBurn>0;for(let i=0;i<30;i++)brTickHunt(K,.1);return on&&K.hp===1&&K.state!=='dead'})()`));
ok('snowman: the rival slows',await me('snowman',`(()=>{brHuntHit(BR.me,K,5);return K.chill>1})()`));
ok('jack: skills 50% sooner',Math.abs(await me('jack',`(()=>{P.acd={whirl:6};for(let i=0;i<20;i++)brTickHunt(BR.me,.1);return P.acd.whirl})()`)-5)<.01);
ok('penguin: roll twice as often',Math.abs(await me('penguin',`(()=>{P.rollCD=3;for(let i=0;i<10;i++)brTickHunt(BR.me,.1);return P.rollCD})()`)-2)<.01);
ok('the same one again starts over',await me('wolf',`(()=>{brTickHunt(BR.me,10);kill('wolf',BR.me);return BR.me.hunt.length===1&&BR.me.hunt[0].t===15})()`));
ok('gone after 15 seconds',await me('bear',`(()=>{for(let i=0;i<149;i++)brTickHunt(BR.me,.1);const on=BR.me.hunt.length;brTickHunt(BR.me,.2);return on===1&&!BR.me.hunt.length&&!BR.me.hk.dmg&&royalePowerMult()===1})()`));
/* the same for a rival */
const it=async(k,c)=>{await evalJS(`wipe();kill('${k}',K)`);return J(c)};
ok('rival, bones: +20% damage, and you get nothing',await it('bones',`Math.abs(brDmg(K,10)/(K.rally>0?SOL_RALLY.damage:1)-12)<1e-6&&!BR.me.hunt.length`));
ok('rival, golem: takes less',await it('golem',`brHuntTake(K,20)`)===12);
ok('rival, cactus: pricks you, never kills',await it('cactus',`(()=>{P.hp=3;brThorns(K,BR.me,40);return P.hp===1})()`));
ok('rival, spitter: you burn',await it('spitter',`(()=>{brHuntHit(K,BR.me,5);return P.burn>0&&P.burnDmg===4})()`));
/* how it looks */
await evalJS(`wipe();BR.gear.power=2;BR.gear.armor=1;BR.gear.boots=3;brGearHud();G.paused=false;kill('wolf',BR.me);K.x=P.x-3;K.z=P.z-2;kill('cactus',K);0`);await wait(260);await shot('hunt-fly');await wait(500);await evalJS(`K.x=-P.x;K.z=-P.z;K.root=99;for(const t of['treant','mammoth','mouse'])kill(t,BR.me);BR.me.hunt[0].t=2.4;0`);await wait(900);await shot('hunt-hud');
await evalJS(`{let d=$('sheet');d=document.createElement('div');d.id='sheet';d.style.cssText='position:fixed;inset:0;z-index:99999;background:#5c7a58;display:flex;flex-wrap:wrap;gap:8px;padding:12px;align-content:flex-start';d.innerHTML=Object.keys(BR_HUNT).map((k,i)=>'<img width=120 src="'+brFoePic(k,ELS[i%3]).url+'">').join('');document.body.append(d)}0`);await wait(200);await shot('hunt-pics');
