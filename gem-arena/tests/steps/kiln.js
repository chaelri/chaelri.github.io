// node tests/play.mjs tests/steps/kiln.js --url '?mute&dev'
// Chain hook, scorch, forge throw, wall slam, lava shield, meltdown, and what the other phone sees.
await evalJS("BR.roster=Object.fromEntries(BR_KEYS.map(k=>[k,+['iris','kiln'].includes(k)]));BR.pick='court';BR.guards=false;0");
await start('kiln');await wait(400);
const setup=`BR.hold=0;G.paused=false;G.noAttack=true;brDodge=()=>{};brTickBot=(b,dt)=>{tickStatuses(b,dt);b.g.position.set(b.x,0,b.z);b.g.visible=true};window.X=BR.bots.find(b=>b.cls==='iris');window.Y=BR.bots.find(b=>b.cls==='kiln');enemies=[X,Y];
window.free=(x,z,f,n)=>[...Array(n+1).keys()].every(d=>!royalePointInWall(x+Math.sin(f)*d,z+Math.cos(f)*d,.8)&&!brBad(x+Math.sin(f)*d,z+Math.cos(f)*d,.8)&&!BR_BUSH.some(b=>Math.abs(x+Math.sin(f)*d-b.x)<b.hw+1.2&&Math.abs(z+Math.cos(f)*d-b.z)<b.hd+1.2));
window.LANE=null;for(let i=0;i<6000&&!LANE;i++){const x=rnd(-30,30),z=rnd(-30,30),f=rnd(0,6.28);if(free(x,z,f,12)&&free(x,z,f+Math.PI,3))LANE={x,z,f}}
window.put=(o,d,L=LANE)=>Object.assign(o,{x:L.x+Math.sin(L.f)*d,z:L.z+Math.cos(L.f)*d,kx:0,kz:0});
window.fresh=(dx,dy,L=LANE)=>{kitReset();put(P,0,L);P.vx=P.vz=0;P.face=L.f;P.hp=100;P.guard=0;P.acd={};P.cd=0;P.lockT=0;P.inv=0;P.lock=X;BR.rootT=0;BR.storm.t=1e6;for(const[e,d]of[[X,dx],[Y,dy]]){put(e,d,L);Object.assign(e,{hp:1000,max:1000,inv:0,guard:0,rollT:0,shown:true,stun:0,hopY:0,act:null})}};0`;
await evalJS(setup);const res=[],check=(ok,m,v)=>{if(!ok)throw Error('FAILED: '+m+' '+JSON.stringify(v));res.push(m)};
const away=e=>`Math.hypot(${e}.x-P.x,${e}.z-P.z)`;
check(await evalJS(`!!LANE&&P.slots.join()==='hook,toss'&&P.max===BR_HERO.kiln.hp`),'loadout');
await evalJS(`fresh(8,11);castActive('hook');0`);await wait(900);let r=await evalJS(`({d:${away('X')},hp:X.hp,y:Y.hp,cd:P.acd.hook})`);check(r.d<2.6&&r.hp<1000&&r.y===1000&&r.cd>4,'hook reels in the first foe only',r);
await evalJS(`fresh(8,11);kilnPool(P,LANE.x+Math.sin(LANE.f)*4,LANE.z+Math.cos(LANE.f)*4);castActive('hook');0`);await wait(900);const plain=1000-r.hp;r=await evalJS(`({hp:X.hp})`);check(1000-r.hp>plain+6,'dragged through lava: scorched',r);
await evalJS(`fresh(8,11);BR_WALLS.push({x:LANE.x+Math.sin(LANE.f)*4,z:LANE.z+Math.cos(LANE.f)*4,hw:1.2,hd:1.2});castActive('hook');0`);await wait(1000);r=await evalJS(`BR_WALLS.pop();({hp:X.hp})`);check(r.hp===1000,'a wall stops the chain',r);
await evalJS(`fresh(2,11);castActive('toss');0`);await wait(350);const up=await evalJS(`X.hopY||0`);await wait(1000);r=await evalJS(`({d:${away('X')},hp:X.hp,hop:X.hopY,pools:KN_POOLS.length})`);check(up>.8&&r.d>3&&r.hp<=1000-20&&!r.hop&&r.pools===1,'throw: up, over, down into lava',{up,...r});
await evalJS(`fresh(2,11);BR_WALLS.push({x:LANE.x+Math.sin(LANE.f)*5,z:LANE.z+Math.cos(LANE.f)*5,hw:1.4,hd:1.4});castActive('toss');0`);await wait(1300);const w=await evalJS(`BR_WALLS.pop();({hp:X.hp})`);check(w.hp<r.hp-6,'into a wall hurts more',{w,r});
await evalJS(`fresh(7,11);castActive('toss');0`);await wait(1300);r=await evalJS(`({hp:X.hp,d:${away('X')}})`);check(r.hp<1000&&r.d>5,'nobody in reach: throws a slab',r);
await evalJS(`fresh(9,11);kilnPool(P,P.x,P.z);0`);await wait(1700);r=await evalJS(`({g:P.guard})`);check(r.g>=5&&r.g<=30,'his own lava shields him',r);
await evalJS(`fresh(3,9);P.acd={hook:5,toss:5};P.charge=1;tryNova();0`);await wait(2600);r=await evalJS(`({cine:!!kitOn().S.cine,ch:P.charge,big:kilnBig(P),acd:P.acd,hp:X.hp,far:kitOn().range(),cut:kilnTake(100)})`);check(!r.cine&&r.big&&!r.acd.hook&&!r.acd.toss&&r.hp<1000&&r.far>4&&Math.round(r.cut)===65,'meltdown: grown, skills back, tougher',r);
await evalJS(`kitReset();0`);await wait(300);check(await evalJS(`!kilnBig(P)&&!KN_POOLS.length&&!hero.big`),'reset clears the giant and his fire');
r=await evalJS(`(()=>{fresh(9,5);Y.net=Y.isPeer=true;DUO.ents.set('t',Y);const hp=P.hp;const out=['hook','toss'].map(k=>{duoPlay(['t',k,0,0,0]);const ok=Y.act&&Y.act.k===k;for(let i=0;i<100&&Y.act;i++)brActTick(Y,1/60);return ok});const same=P.hp===hp;Y.net=Y.isPeer=false;DUO.ents.delete('t');return{out,same}})()`);check(r.out.every(Boolean)&&r.same,'the other phone replays both skills without hurting twice',r);
console.log('kiln: '+res.length+' checks passed\n - '+res.join('\n - '));if(errors.length)throw Error(errors.join('\n'));
