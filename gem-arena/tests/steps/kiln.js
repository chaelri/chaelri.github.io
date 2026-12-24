// node tests/play.mjs tests/steps/kiln.js --url '?mute&dev'
await evalJS("BR.roster=Object.fromEntries(BR_KEYS.map(k=>[k,+['iris','kiln'].includes(k)]));BR.pick='court';BR.guards=false;0");
await start('kiln');await wait(450);
console.log(await evalJS(`(()=>{
  const check=(ok,msg)=>{if(!ok)throw Error(msg)},tick=n=>{for(let i=0;i<n;i++)kitTick(1/60,1/60,G.time)};
  BR.hold=0;G.paused=false;G.noAttack=false;brDodge=()=>{};kitReset();
  const [x,y]=BR.bots;enemies=[x,y];Object.assign(P,{x:-10,z:3,face:0,guard:0,acd:{},roll:0,lockT:0});
  for(const [i,e] of [x,y].entries())Object.assign(e,{x:-10,z:i?1:8,hp:1000,max:1000,inv:0,guard:0,rollT:0,shown:true,kz:0});
  check(P.slots.join()==='draft,temper'&&P.max===BR_HERO.kiln.hp,'loadout');
  kitOn().begin('draft',x);tick(45);
  check(x.kz<0&&x.hp<1000&&x.stun>0&&y.hp===1000,'pull only in front');
  const hp=x.hp;BR_WALLS.push({x:-10,z:6,hw:1,hd:.2});kitOn().begin('draft',x);tick(45);BR_WALLS.pop();
  check(x.hp===hp,'blocked pull');
  x.z=5;castActive('temper');tick(45);check(P.guard===24&&P.acd.temper>0,'shield and cooldown');
  kitOn().basic(x);tick(40);const after=y.hp;check(after<1000,'blast behind');
  kitOn().basic(x);tick(40);check(y.hp===after,'only one primed blast');
  P.charge=1;tryNova();tick(140);check(!kitCine()&&P.charge===0&&y.hp<after,'ultimate lands and exits');
  MP.peer=BR.bots.find(b=>b.cls==='kiln');P.inv=0;P.kz=0;
  DUO_ON.h([DUO.my,5,R2(P.x),R2(P.z+5),0,-280]);
  check(P.kz>27,'remote Backdraft pulls toward its caster');
  MP.peer=null;
  return 'Kiln checks passed'
})()`));
