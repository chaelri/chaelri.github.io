// node tests/play.mjs tests/steps/vex-lumi.js --url '?mute&dev' [--cls vex|lumi]
// The two loops: feathers out, dash, feathers home, dash again; and lantern, silk through it, burst.
const i0=process.argv.indexOf('--cls'),only=i0<0?null:process.argv[i0+1];
await evalJS("BR.roster=Object.fromEntries(BR_KEYS.map(k=>[k,+['vex','lumi'].includes(k)]));BR.pick='court';BR.guards=false;0");
for(const cls of ['vex','lumi'].filter(c=>!only||c===only)){
await start(cls);await wait(400);
await evalJS(`BR.hold=0;G.paused=false;G.noAttack=true;brDodge=()=>{};brTickBot=(b,dt)=>{tickStatuses(b,dt);b.g.position.set(b.x,0,b.z);b.g.visible=true};window.X=BR.bots.find(b=>b.cls!==G.cls);window.Y=BR.bots.find(b=>b.cls===G.cls);enemies=[X,Y];
window.free=(x,z,f,n)=>[...Array(n+1).keys()].every(d=>!royalePointInWall(x+Math.sin(f)*d,z+Math.cos(f)*d,.8)&&!brBad(x+Math.sin(f)*d,z+Math.cos(f)*d,.8)&&!BR_BUSH.some(b=>Math.abs(x+Math.sin(f)*d-b.x)<b.hw+1.2&&Math.abs(z+Math.cos(f)*d-b.z)<b.hd+1.2));
window.LANE=null;for(let i=0;i<6000&&!LANE;i++){const x=rnd(-30,30),z=rnd(-30,30),f=rnd(0,6.28);if(free(x,z,f,13)&&free(x,z,f+Math.PI,3))LANE={x,z,f}}
window.put=(o,d)=>Object.assign(o,{x:LANE.x+Math.sin(LANE.f)*d,z:LANE.z+Math.cos(LANE.f)*d,kx:0,kz:0});
window.fresh=(dx,dy)=>{kitReset();put(P,0);P.vx=P.vz=0;P.face=LANE.f;P.hp=60;P.guard=0;P.acd={};P.cd=0;P.lockT=0;P.inv=0;P.lock=X;BR.storm.t=1e6;for(const[e,d]of[[X,dx],[Y,dy]]){put(e,d);Object.assign(e,{hp:1000,max:1000,inv:0,guard:0,rollT:0,shown:true,stun:0,hopY:0,act:null,vexMark:null,luWrap:null})}};0`);
const res=[],check=(ok,m,v)=>{if(!ok)throw Error('FAILED: '+cls+' '+m+' '+JSON.stringify(v));res.push(m)};let r;
check(await evalJS(`!!LANE&&P.slots.join()===KI[G.cls].slots.join()&&P.max===BR_HERO[G.cls].hp`),'loadout');
if(cls==='vex'){
  await evalJS(`fresh(4,25);castActive('stoop');0`);await wait(600);const bare=await evalJS(`({d:1000-X.hp,cd:P.acd.stoop})`);check(bare.d>5&&bare.cd>2,'plain dash: cuts, then cools down',bare);
  await evalJS(`fresh(4,25);castActive('quills');0`);await wait(800);r=await evalJS(`({mark:vexPrey(P,X),hp:X.hp,again:vexAgain(P,'quills'),cd:P.acd.quills||0})`);check(r.mark&&r.hp<1000&&r.again==='recall'&&!r.cd,'fan marks, and R turns into the recall',r);
  const h0=r.hp;await evalJS(`castActive('stoop');0`);await wait(600);r=await evalJS(`({d:${h0}-X.hp,cd:P.acd.stoop||0})`);check(r.d>bare.d*1.5&&!r.cd,'dash through a marked foe: deeper, ready again',r);
  const h1=await evalJS(`X.hp`);await evalJS(`castActive('quills');0`);await wait(900);r=await evalJS(`({d:${h1}-X.hp,again:vexAgain(P,'quills'),cd:P.acd.quills||0,mark:vexPrey(P,X)})`);check(!r.again&&r.cd>3,'feathers come home, then the cooldown starts',r);
  await evalJS(`fresh(4,25);BR_WALLS.push({x:LANE.x+Math.sin(LANE.f)*2.4,z:LANE.z+Math.cos(LANE.f)*2.4,hw:.8,hd:.8});castActive('stoop');0`);await wait(600);r=await evalJS(`BR_WALLS.pop();({hp:X.hp,d:Math.hypot(P.x-LANE.x,P.z-LANE.z)})`);check(r.hp===1000&&r.d<2.4,'a wall stops the dash',r);
  await evalJS(`fresh(4,25);P.acd={stoop:4,quills:4};P.charge=1;tryNova();0`);await wait(900);const hid=await evalJS(`hero.g.visible`);await wait(1900);r=await evalJS(`({hp:X.hp,cine:!!kitOn().S.cine,vis:hero.g.visible,again:vexAgain(P,'quills'),stoop:P.acd.stoop||0})`);check(!hid&&r.vis&&!r.cine&&r.hp<1000-35&&r.again==='recall'&&!r.stoop,'skyfall: gone, five cuts, dive, feathers to call home',{hid,...r});
}else{
  await evalJS(`fresh(6,25);G.noAttack=false;0`);await wait(3400);r=await evalJS(`G.noAttack=true;({hp:P.hp,x:X.hp})`);check(r.hp>60&&r.x<1000,'moths bite and fly home to heal',r);
  await evalJS(`fresh(6,7.5);castActive('cocoon');0`);await wait(700);r=await evalJS(`({x:!!lumiWrapped(P,X),y:!!lumiWrapped(P,Y)})`);check(r.x&&!r.y,'plain silk wraps the first foe only',r);
  await evalJS(`fresh(6,7.5);castActive('lantern');0`);await wait(1000);r=await evalJS(`({again:lumiAgain(P,'lantern')})`);check(r.again==='flit','E turns into the flit once the lantern hangs',r);
  await evalJS(`castActive('cocoon');0`);await wait(550);r=await evalJS(`({x:!!lumiWrapped(P,X),y:!!lumiWrapped(P,Y),hx:X.hp,hy:Y.hp})`);check(r.x&&r.y,'silk through the lantern wraps both',r);
  await evalJS(`castActive('lantern');0`);await wait(600);const b=await evalJS(`({x:${r.hx}-X.hp,y:${r.hy}-Y.hp,d:Math.hypot(P.x-LANE.x,P.z-LANE.z),lamp:lumiAgain(P,'lantern'),cd:P.acd.lantern||0})`);check(b.x>12&&b.y>12&&b.d>3&&!b.lamp&&b.cd>3,'flit bursts it on everybody in silk',b);
  await evalJS(`fresh(6,2);brAlly(Y);Y.hp=500;Y.ally=true;castActive('lantern');0`);await wait(200);await evalJS(`{const L=kitOn().S.lamp;if(L){L.x=Y.x;L.z=Y.z}}0`);await wait(2600);r=await evalJS(`({y:Y.hp,x:X.hp})`);check(r.y>500,'the lantern heals a friend',r);
  await evalJS(`fresh(5,3);Y.hp=500;P.acd={lantern:4,cocoon:4};P.charge=1;tryNova();0`);await wait(2900);r=await evalJS(`({g:P.guard,yg:Y.guard,xg:X.guard,x:X.hp,cine:!!kitOn().S.cine,acd:P.acd})`);check(r.g>0&&r.yg>0&&!r.xg&&r.x<1000&&!r.cine&&!r.acd.lantern&&!r.acd.cocoon,'moonrise: shields friends, burns foes, skills back',r);
}
r=await evalJS(`(()=>{const b=BR.bots.find(o=>o.cls===G.cls);kitReset();b.act=null;b.net=b.isPeer=true;DUO.ents.set('t',b);const hp=P.hp,out=KI[G.cls].slots.map(k=>{duoPlay(['t',k,0,0,0]);const ok=b.act&&b.act.k===k;for(let i=0;i<120&&b.act;i++)brActTick(b,1/60);return ok}),same=P.hp===hp;b.net=b.isPeer=false;DUO.ents.delete('t');return{out,same}})()`);check(r.out.every(Boolean)&&r.same,'the other phone replays the skills without hurting twice',r);
console.log(cls+': '+res.length+' checks passed\n - '+res.join('\n - '));if(errors.length)throw Error(errors.join('\n'));
}
