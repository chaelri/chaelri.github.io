// node tests/play.mjs tests/steps/koa-iris.js --url '?mute&dev'
// Exercise both passives, a wall, cooldowns, remote replay and cinematic cleanup.
await evalJS("BR.roster=Object.fromEntries(BR_KEYS.map(k=>[k,+['iris','koa'].includes(k)]));BR.pick='court';BR.guards=false;0");
await start('koa');await wait(400);
console.log(await evalJS(`(()=>{
  const checks=[],check=(ok,what)=>{if(!ok)throw Error(what);checks.push(what)};
  BR.hold=0;G.paused=false;G.noAttack=false;brDodge=()=>{};
  const [x,y]=BR.bots;
  enemies=[x,y];P.x=-10;P.z=3;
  for(const [i,e] of [x,y].entries())Object.assign(e,{x:-10,z:5+3*i,hp:1000,max:1000,inv:0,guard:0,rollT:0,shown:true});
  const tick=n=>{for(let i=0;i<n;i++)kitTick(1/60,1/60,G.time)};
  const attack=()=>{kitOn().basic(x);tick(30)};
  P.hp=80;attack();attack();check(P.hp===80,'first two punches');attack();check(P.hp>80&&y.hp===1000,'third punch heals once');
  brEquip('iris');const before=x.hp;
  for(let i=0;i<3;i++)attack();
  check(x.hp<before&&y.hp===1000,'first target stops normal rounds');
  attack();check(y.hp<1000,'fourth round pierces');
  const last=x.hp;BR_WALLS.push({x:-10,z:4,hw:1,hd:.2});attack();BR_WALLS.pop();check(x.hp===last,'wall blocks shot');
  for(const c of ['koa','iris']){
    brEquip(c);const kit=kitOn();
    check(P.slots.every(k=>ACI[k]&&ACD[k]()>0&&CLS_ONLY[k]===c),c+' icons and cooldowns');
    const k=P.slots[1];castActive(k);tick(45);castActive(k);check(!kit.S.act&&P.acd[k]>0,c+' cannot recast');
    P.lockT=0;P.charge=1;tryNova();check(!!kit.S.cine&&!P.charge,c+' spends ultimate');
    tick(140);check(!kit.S.cine&&!G.noAttack,c+' returns control');
    P.lockT=0;P.charge=1;tryNova();tick(10);kitReset();check(!kit.S.cine&&!KFX.length&&!G.noAttack&&!P.lockT,c+' reset during cinematic');
    const b=BR.bots.find(o=>o.cls===c);b.net=b.isPeer=true;DUO.ents.set('test',b);
    const hp=P.hp;duoPlay(['test',KI[c].basic,0,0,KI[c].cycle-1]);check(b.act.n===KI[c].cycle-1,c+' peer combo');
    for(let i=0;i<40&&b.act;i++)brActTick(b,1/60);
    check(P.hp===hp,c+' peer does not duplicate damage');b.net=b.isPeer=false;DUO.ents.delete('test')
  }
  return checks
})()`));
