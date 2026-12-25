// Kael's F: the first to start it holds the other in place until it is over, and both health bars show. Prints pass or FAIL per case.
//   node tests/play.mjs tests/steps/duel.js --url '?mute&dev' --cls sword|bow|support      (--cls = your hero)
const cls=process.argv[process.argv.indexOf('--cls')+1]||'sword';let bad=0;
const ok=(n,c,x='')=>{if(!c)bad++;console.log(c?'pass':'FAIL',cls,n,x)};
await evalJS(`AR.kits=false;BR.roster={sword:2,bow:1,support:1};BR.guards=false;0`);await start(cls,'BR.auto=false');
await evalJS(`{BR.hold=0;BR.storm.t=1e6;window.S=BR.bots.filter(b=>b.cls==='sword');window.K=S[0];window.K2=S[1];window.W=BR.bots.find(b=>b.cls==='bow');
 {const h=brHurtMe;brHurtMe=function(d){const p=P.hp;h.apply(this,arguments);if(window.A)A.took=(A.took||0)+p-P.hp}}
 window.key=(c,d)=>dispatchEvent(new KeyboardEvent(d?'keydown':'keyup',{code:c,key:'d',bubbles:true}));
 window.set=(o={})=>{key('KeyD',0);P.max=P.hp=1e4;P.x=-10;P.z=0;P.inv=0;P.roll=P.rollCD=0;P.mv=null;P.qk=null;P.lockT=0;P.charge=0;P.acd={};P.kx=P.kz=0;SOL.action=null;BR.rootT=0;BR.bots.forEach((b,i)=>Object.assign(b,{max:1e4,hp:1e4,act:null,ult:0,inv:0,rollT:0,stun:1e9,frozen:0,x:-34+i*3,z:34,foe:null,guard:0,cdE:99,cdR:99,skillCD:99,cd:99,kSlow:0,kpx:undefined}));BR.loot.forEach(l=>l.x=l.z=-38);Object.assign(K,{x:-6,z:3,stun:0},o)}}0`);
const J=async s=>JSON.parse(await evalJS(`JSON.stringify(${s})`)),clear=()=>wait(1200);
/* you, in the rival's F, while running, rolling, mid skill, and mashing every button */
for(const how of['run','roll','skill']){
  await evalJS(`{set();key('KeyD',1);P.charge=1;window.X0=P.x}0`);await wait(150);if(how==='run')await wait(350);if(how==='run')ok('really running first',await J('Math.abs(P.x-X0)>.2'));if(how==='roll')await evalJS('tryRoll();0');if(how==='skill')await evalJS(`{const n=nearestFrom(P.x,P.z,40);G.cls==='support'?supportCast('flag'):castActive(P.slots[0])}0`);await wait(60);
  await evalJS(`{K.x=P.x+3;K.z=P.z+2;brAct(K,'ult',BR.me);window.A={x:P.x,z:P.z,max:0,ult:0,hp:P.hp,t:0};window.I=setInterval(()=>{if(!K.act){A.t=A.t||performance.now();clearInterval(I);return}if(!K.act.struck)A.max=Math.max(A.max,Math.hypot(P.x-A.x,P.z-A.z));tryNova();tryRoll();if(G.cls==='support')supportCast('aegis');else castActive(P.slots[1]);if(brUlting(BR.me)||P.roll>0||P.mv||SOL.action||P.atkT>=0)A.ult++},16)}0`);
  await wait(900);const m=await J(`{on:document.body.classList.contains('brDuel'),held:document.body.classList.contains('brHeld'),op:getComputedStyle($('brDuel')).opacity,n:[...document.querySelectorAll('#brDuel em')].map(e=>e.textContent)}`);
  await wait(3400);const a=await J('({...A,charge:P.charge,live:!K.act})');
  ok('held while '+how,a.max<.05&&!a.ult&&a.live&&a.took===94,JSON.stringify({moved:+a.max.toFixed(3),did:a.ult,took:a.took}));ok('bars',m.on&&m.held&&+m.op>.9&&m.n.length===2,m.n.join(' v '));
  await evalJS('key(\'KeyD\',0);0');await wait(900);ok('let go',(await J(`!brHeldBy(BR.me)&&!document.body.classList.contains('brHeld')`)))}
/* a rival already in yours, or dying mid way */
await evalJS(`{set();brAct(K,'ult',BR.me)}0`);await wait(500);await evalJS(`{K.hp=0;killEnemy(K,true);0}`);await wait(120);ok('caster dies: you are free',await J('!brHeldBy(BR.me)&&!heroLocked()'));
await evalJS(`{set();[window.K,window.K2]=[K2,K];Object.assign(K,{x:-6,z:3,stun:0});0}`);
if(cls==='sword'){
  await evalJS(`{set({ult:1});K.foe=BR.me;P.charge=1;P.tgt=K;window.A={x:K.x,z:K.z,max:0,did:0,hp:K.hp};tryNova();window.I=setInterval(()=>{if(!KA.ult){clearInterval(I);return}if(!KA.ult.struck)A.max=Math.max(A.max,Math.hypot(K.x-A.x,K.z-A.z));if(K.act||K.rollT>0)A.did++},16)}0`);
  await wait(3300);const a=await J('({...A,dmg:A.hp-K.hp,ult:K.ult})');ok('your F holds a rival with F ready',a.max<.05&&!a.did,JSON.stringify({moved:+a.max.toFixed(3),did:a.did,dealt:a.dmg}));
  /* the same instant, both ways round */
  await evalJS(`{set();P.charge=1;P.tgt=K;P.stormT=0;tryNova();K.ult=1}0`);await wait(300);ok('same moment, you first',await J(`!!KA.ult&&!K.act`));await wait(4200);
  await evalJS(`{set();P.charge=1;P.tgt=K;brAct(K,'ult',BR.me);tryNova()}0`);await wait(300);ok('same moment, rival first',await J(`!KA.ult&&!!K.act&&P.charge===1`));await wait(4200);
  await evalJS(`{set();P.charge=1;const m=enemies.find(e=>e.isPest||e.isBox);m.x=P.x+1.5;m.z=P.z;P.tgt=m;tryNova()}0`);ok('a hero before a monster or box',await J('!!KA.ult&&KA.ult.tg===K'));await wait(4200);
  /* she is in her own ultimate: yours is kept */
  await evalJS(`{set({x:-34,z:-34,stun:1e9});Object.assign(W,{x:-6,z:3,stun:0});P.tgt=W;brAct(W,'ult',BR.me);P.charge=1;tryNova()}0`);ok('target mid ultimate: F is kept',await J('!KA.ult&&P.charge===1'));await wait(3500)}
/* rival against rival */
if(await J('!!W')){await evalJS(`{set();Object.assign(W,{x:K.x+4,z:K.z,stun:0,ult:1});W.foe=K;brAct(K,'ult',W);window.A={x:W.x,z:W.z,max:0,did:0};window.I=setInterval(()=>{if(!K.act){clearInterval(I);return}if(!K.act.struck)A.max=Math.max(A.max,Math.hypot(W.x-A.x,W.z-A.z));if(W.act||W.rollT>0)A.did++},16)}0`);await wait(3800);const a=await J('({...A,hp:W.hp})');ok('rival holds rival',a.max<.05&&!a.did,JSON.stringify(a))}
console.log(bad?bad+' FAILED':'all passed',cls);
