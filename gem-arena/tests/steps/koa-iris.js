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
  P.hp=80;attack();attack();check(P.hp===80&&!koSoaked(P,x),'first two punches do not heal');
  attack();check(P.hp===80&&koSoaked(P,x),'the breaker soaks');attack();check(P.hp>80,'a punch on a soaked foe heals');const once=P.hp;x.soak.until=0;attack();check(P.hp===once,'dry again: no healing');
  x.x=-10;x.z=5;x.hp=y.hp=1000;P.x=-10;P.z=-3;castActive('dive');tick(12);check(!hero.g.visible&&P.inv>.13&&kitDash(),'under the ground: unseen and untouchable');brHurtMe(50,y,0,0,'gem');check(P.hp===once,'nothing reaches him down there');
  tick(50);check(hero.g.visible&&x.hp===1000&&x.stun>0&&Math.hypot(x.kx,x.kz)>3&&P.acd.dive>0,'comes up under the first foe: no damage, bumped and stunned, then the cooldown starts');
  tick(60);P.acd.dive=0;x.x=x.z=y.x=y.z=60;P.x=-10;P.z=-3;castActive('dive');tick(22);castActive('dive');tick(3);check(hero.g.visible&&kitOn().S.act.k==='breach','E again surfaces early');tick(60);
  let spot=null;for(let i=0;i<4000&&!spot;i++){const sx=rnd(-30,30),sz=rnd(-30,30),f=rnd(0,6.28),at=d=>[sx+Math.sin(f)*d,sz+Math.cos(f)*d];if([0,1,2,3,4].every(d=>!royalePointInWall(...at(d),.7)&&!brBad(...at(d),.7))&&royalePointInWall(...at(6),.55))spot={sx,sz,f}}
  check(!!spot,'found a wall to surf at');P.x=spot.sx;P.z=spot.sz;P.face=spot.f;Object.assign(x,{x:spot.sx+Math.sin(spot.f)*2,z:spot.sz+Math.cos(spot.f)*2,hp:1000,stun:0,inv:0,soak:null});P.acd={};castActive('surf');tick(80);const rode=Math.hypot(x.x-spot.sx,x.z-spot.sz);check(x.hp<=1000-24&&rode>3.2&&x.stun>0,'the wave carries, and breaks on a wall: '+[x.hp,rode.toFixed(1),x.stun]);
  tick(60);Object.assign(x,{x:-10,z:5,stun:0});y.x=-10;y.z=8;P.x=-10;P.z=3;x.hp=y.hp=1000;P.acd={};
  brEquip('iris');const before=x.hp;
  for(let i=0;i<3;i++)attack();
  check(x.hp<before&&y.hp===1000,'first target stops normal rounds');
  attack();check(y.hp<1000,'fourth round pierces');
  const last=x.hp;BR_WALLS.push({x:-10,z:4,hw:1,hd:.2});attack();BR_WALLS.pop();check(x.hp===last,'wall blocks shot');
  for(const c of ['koa','iris']){
    brEquip(c);const kit=kitOn();
    check(P.slots.every(k=>ACI[k]&&ACD[k]()>0&&CLS_ONLY[k]===c),c+' icons and cooldowns');
    P.acd={};const k=P.slots[1];castActive(k);tick(75);castActive(k);check(!kit.S.act&&P.acd[k]>0,c+' cannot recast');
    P.lockT=0;P.charge=1;tryNova();check(!!kit.S.cine&&!P.charge,c+' spends ultimate');
    tick(170);check(!kit.S.cine&&!G.noAttack,c+' returns control');
    P.lockT=0;P.charge=1;tryNova();tick(10);kitReset();check(!kit.S.cine&&!KFX.length&&!G.noAttack&&!P.lockT,c+' reset during cinematic');
    const b=BR.bots.find(o=>o.cls===c);b.net=b.isPeer=true;DUO.ents.set('test',b);
    const hp=P.hp;duoPlay(['test',KI[c].basic,0,0,KI[c].cycle-1]);check(b.act.n===KI[c].cycle-1,c+' peer combo');
    for(let i=0;i<40&&b.act;i++)brActTick(b,1/60);
    check(P.hp===hp,c+' peer does not duplicate damage');b.net=b.isPeer=false;DUO.ents.delete('test')
  }
  return checks
})()`));
