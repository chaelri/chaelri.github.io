// Ulting heroes are vulnerable: no cloak, no gold bar, no "invulnerable" popup, and hits deal damage.
//   node tests/play.mjs tests/steps/cloak.js --url '?mute&dev' --cls sword|bow|support      (--cls = your hero)
const cls=process.argv[process.argv.indexOf('--cls')+1]||'sword';let bad=0;const ok=(n,c,x='')=>{if(!c)bad++;console.log(c?'pass':'FAIL',cls,n,x)};
await evalJS(`BR.roster={sword:2,bow:1,support:1};BR.guards=false;0`);await start(cls,'BR.auto=false');
await evalJS(`{BR.hold=0;BR.storm.t=1e6;window.SAY=[];const p=popNum;popNum=function(x,y,z,t,c){if(c==='say')SAY.push(t);return p.apply(this,arguments)};window.by=c=>BR.bots.find(b=>b.cls===c);
 window.set=()=>{G.noAttack=true;SAY.length=0;P.max=P.hp=1e4;P.x=-14;P.z=12;P.inv=0;P.roll=P.rollCD=0;P.mv=null;P.qk=null;P.lockT=0;P.charge=0;SOL.action=null;SOL.heal=0;BR.rootT=0;BR.loot.forEach(l=>l.x=l.z=-38);BR.bots.forEach((b,i)=>Object.assign(b,{max:1e4,hp:1e4,act:null,ult:0,inv:0,rollT:0,stun:1e9,x:-34+i*3,z:34,guard:0,cd:99,cdE:99,cdR:99,skillCD:99,rollCD:99,invT:-9}));BR.me.invT=-9};
 window.hit=b=>{b.guard=0;const h=b.hp;hitEnemy(b,50,{x:P.x,z:P.z,kb:1,el:'fire',bonus:1,kind:'sword',basic:true});return Math.round(h-b.hp)}}0`);
const J=async s=>JSON.parse(await evalJS(`JSON.stringify(${s})`));
for(const c of['sword','bow','support']){
  await evalJS(`{set();window.B=by('${c}');const o=BR.bots.find(b=>b!==B);window.O=o;Object.assign(B,{x:-11,z:13,stun:0});Object.assign(o,{x:-8,z:16});brAct(B,'ult',${c==='sword'?'O':'BR.me'})}0`);await wait(700);
  const a=await J(`(()=>{const d=hit(B);brStrike(O,B,30,O.x,O.z,'fire');return{d,hp:B.hp,cloak:!!B.cloak&&B.cloak.g.visible,gold:B.fill.material.color.getHex()===0xf5c14e,say:SAY.join()}})()`);
  ok('rival '+c+' in F takes damage',a.d>0&&a.hp<1e4&&!a.cloak&&!a.gold&&!a.say.includes('invulnerable'),JSON.stringify(a));
  for(let i=0;i<24;i++){if(await J('!B.act'))break;await wait(200)}await wait(450)}
await evalJS(`{set();window.B=by('sword');Object.assign(B,{x:-11,z:13,stun:9});P.tgt=B;P.charge=1;tryNova()}0`);await wait(700);
let m=await J(`(()=>{const h=P.hp;for(let i=0;i<5;i++)brStrike(by('bow'),BR.me,20,-5,12,'nature');return{lost:h-P.hp,cloak:BR.me.cloak.g.visible,gold:document.body.classList.contains('brGold'),say:SAY.join()}})()`);
ok('you in F take damage',m.lost>0&&!m.cloak&&!m.gold&&!m.say.includes('invulnerable'),JSON.stringify(m));
for(let i=0;i<30;i++){if(await J('!brUlting(BR.me)'))break;await wait(200)}await wait(450);
if(cls==='sword'){await evalJS(`{set();Object.assign(by('bow'),{x:-11,z:13,stun:0});P.tgt=by('bow');brAct(by('bow'),'ult',BR.me);P.charge=1;tryNova()}0`);ok('F on somebody in ult says wait',await J(`SAY.join()==='wait'&&P.charge===1`))}
await evalJS('toLobby();0');await wait(700);ok('lobby is clean',await J(`!document.body.classList.contains('brGold')&&!brMyCloak.g.visible`));
console.log(bad?bad+' FAILED':'all passed',cls);if(errors.length)console.log('ERRORS',errors.slice(0,3));
