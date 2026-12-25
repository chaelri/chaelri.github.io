// Two phones, one monster: whoever lands the last blow holds its trait on BOTH phones, the other one does not; thorns and burns reach the other phone.
//   node tests/duo.mjs tests/steps/duo-hunt.js
await sit('sword','bow','ffa',{sword:1});await ready();await both('BR.auto=false');await A.until('BR.hold<=0',20000);await B.until('BR.hold<=0',20000);
await both(`BR.auto=false;G.noAttack=true;P.inv=99;BR.bots.forEach(b=>{if(!b.isPeer&&!b.net)b.stun=999});0`);
const put=(t)=>A.evalJS(`{const e=brFoe('${t}',P.x+1,P.z,'fire',200,1,{isPest:true,dm:.5,wanT:9});duoSpawned(e);window.M1=e.id;e.id}`);
const has=o=>o.evalJS(`JSON.stringify({me:(BR.me.hunt||[]).map(h=>h.type),it:(MP.peer.hunt||[]).map(h=>h.type)})`);
let id=await put('wolf');await wait(700);
await B.evalJS(`{const e=DUO.ents.get(${id});hitEnemy(e,4000,{x:e.x+.5,z:e.z,kb:0,el:'gem',basic:true,crit:true})}0`);await wait(900);
let a=JSON.parse(await has(A)),b=JSON.parse(await has(B));ok(b.me.join()==='wolf'&&a.it.join()==='wolf'&&!a.me.length&&!b.it.length,'karla beats the wolf: hers on both phones '+JSON.stringify([a,b]));
id=await put('cactus');await wait(700);await A.evalJS(`{const e=DUO.ents.get(${id});hitEnemy(e,4000,{x:e.x+.5,z:e.z,kb:0,el:'gem',basic:true,crit:true})}0`);await wait(900);
a=JSON.parse(await has(A));b=JSON.parse(await has(B));ok(a.me.join()==='cactus'&&b.it.join()==='cactus','charlie beats the cactus: his on both phones '+JSON.stringify([a,b]));
await both(`P.inv=0;P.hp=P.max;P.guard=0;0`);const h0=await B.evalJS('P.hp');await A.evalJS(`P.inv=0;brHurtMe(20,MP.peer,P.x+1,P.z,'gem');0`);await wait(500);const h1=await B.evalJS('P.hp');ok(h0-h1>=4&&h0-h1<=8,'his thorns prick her on her own phone: '+(h0-h1));
await A.evalJS(`brHuntPut(MP.peer,4,1.3,0);0`);await wait(250);ok(await B.evalJS('P.burn>0&&P.chill>0'),'burn and slow arrive');
