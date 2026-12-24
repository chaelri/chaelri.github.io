// Charlie and Karla in one team: duos and trios, revives both ways, the limit, and the same ending on both phones.
//   node tests/duo.mjs tests/steps/squad-duo.js [--type duos|trios] [--relay]
const i=process.argv.indexOf('--type'),type=i<0?'duos':process.argv[i+1],size=type==='duos'?2:3;
await sit('sword','bow',type);await A.evalJS(`$('duoM').click();0`);await B.evalJS(`$('duoM').click();0`);await wait(500);await A.shot(type+'-card-a');await B.shot(type+'-card-b');
await B.evalJS(`document.querySelector('[data-teams="2"]').click();0`);await A.until('DUO.set.teams===2');ok(await A.evalJS('BR.teams===2'),'the other phone sees the new number of teams');await both(`$('brDone').click();0`);await wait(400);await A.shot(type+'-main-a');
await ready();await wait(300);const S=()=>both(`({n:SQ.n,left:SQ.s[0].left,sizes:[0,1,2].map(i=>sqMates(i).length+(i?0:P.alive?1:0)),f:SQ.fallen.map(f=>f.id+':'+f.sq),bots:BR.bots.map(b=>[b.id,b.cls,b.sq,!!b.ally].join('/')).sort().join(' '),alive:P.alive,over:BR.over})`);
let[a,b]=await S();ok(a.n===3&&a.sizes.join()===[size,size,size].join()&&b.sizes.join()===a.sizes.join(),'same teams on both phones',JSON.stringify(a.sizes));
const strip=(s,me)=>s.split(' ').filter(x=>!/^[12]\//.test(x)).join(' ');ok(strip(a.bots)===strip(b.bots),'same heroes in the same teams',strip(a.bots));
/* keep the rivals away */
const calm=`BR.storm.t=99;BR.storm.r=60;for(const b of BR.bots)if(!b.ally&&!b.net){b.x=30;b.z=30;b.foe=null;b.stun=2}0`;
await A.evalJS('BR.hold=.05;0');await B.evalJS('BR.hold=.05;0');await wait(500);await A.evalJS(calm);
const fall=`P.inv=0;BR.lastBy=null;P.hp=0;brLose();0`;
/* karla falls, charlie brings karla back */
await B.evalJS(fall);await wait(500);await A.evalJS(calm);[a,b]=await S();ok(!b.alive&&a.f.join()==='2:0'&&b.f.join()==='2:0'&&!a.over&&!b.over,'karla is down on both phones',JSON.stringify([a.f,b.f]));await wait(900);await B.shot(type+'-karla-down');
await A.evalJS(`${calm};P.x=SQ.fallen[0].x+.5;P.z=SQ.fallen[0].z;0`);await wait(1400);await A.evalJS(calm);await A.shot(type+'-charlie-helps');await B.shot(type+'-karla-helped');await B.until('P.alive',9000);await A.until('MP.peer.state!=="dead"&&MP.peer.hp>0');await wait(500);
[a,b]=await S();ok(a.left===b.left&&a.left===size-1&&a.sizes.join()===b.sizes.join(),'karla is back, same count of revives left',JSON.stringify([a.left,b.left,a.sizes]));
const h=await both(`({me:Math.round(P.hp),it:Math.round(MP.peer.hp),x:P.x,z:P.z,ix:MP.peer.x,iz:MP.peer.z})`);ok(Math.abs(h[1].me-h[0].it)<6&&Math.hypot(h[1].x-h[0].ix,h[1].z-h[0].iz)<1,'karla stands in the same place with the same health',JSON.stringify(h));
/* moving and being hit still work after the revive */
await B.evalJS(`P.x+=3;0`);await wait(500);ok(await A.evalJS(`Math.hypot(MP.peer.x-(${h[1].x+3}),MP.peer.z-(${h[1].z}))<1.6`),'and moves on the other phone');
/* charlie (the host) falls, karla brings charlie back; the cooldown first */
await A.evalJS(`${calm};SQ.s[0].left=2`);await B.evalJS('SQ.s[0].left=2;0');await A.evalJS(fall);await wait(400);await B.evalJS(`{const f=SQ.fallen.find(f=>f.id===1);P.x=f.x+.5;P.z=f.z}0`);await wait(1600);await A.evalJS(calm);ok(await A.evalJS('!P.alive&&SQ.fallen.length===1&&SQ.fallen[0].k===0'),'cooldown holds the next revive');await A.shot(type+'-cooldown');
await both('SQ.s[0].cd=0;0');await A.until('P.alive',9000);await B.until('MP.peer.state!=="dead"');ok(true,'charlie is back, although the host was the one down');
/* a rival team goes out, the same on both */
await A.evalJS(`${calm};for(const b of sqMates(1))brFell(b,null);0`);await B.until('SQ.s[1].out',4000);ok(await B.evalJS('!SQ.s[2].out&&!BR.over'),'team 1 is out on both phones');
/* a rival comes back on both */
await A.evalJS(`${calm};SQ.s[2].left=2;SQ.s[2].cd=0;{const q=sqMates(2);window.RID=q[0].id;q[1].stun=0;brFell(q[0],null)}0`);await wait(200);const rid=await A.evalJS('RID');await A.until(`sqMates(2).some(b=>b.id===RID)`,12000);await B.until(`DUO.ents.get(${rid})&&DUO.ents.get(${rid}).state!=='dead'&&BR.bots.includes(DUO.ents.get(${rid}))`,4000);ok(true,'a revived rival is there on both phones');
/* karla's phone lands the last blow */
await A.evalJS(`${calm};SQ.s[2].left=0;for(const b of sqMates(2).slice(1))brFell(b,null);{const b=sqMates(2)[0];b.stun=5;b.hp=2;b.guard=0;b.rollT=0;b.inv=0}0`);await B.evalJS('SQ.s[2].left=0;0');await B.until('sqMates(2).length===1',5000);await wait(200);
await B.evalJS(`{const e=sqMates(2)[0];duoHit(e,400,{x:P.x,z:P.z})}0`);await A.until('BR.over',6000);await B.until('BR.over',6000);await wait(3800);const w=await both(`({won:BR.won,place:BR.place,t:$('over').innerText.replace(/\\n+/g,' / ')})`);ok(w[0].won&&w[1].won,'both win together',JSON.stringify(w));await A.shot(type+'-won-a');await B.shot(type+'-won-b');
/* again, and everybody falls at the same moment */
await both(`$('again').click();0`);await A.until('!BR.over&&DUO.live&&SQ.on',9000);await B.until('!BR.over&&DUO.live&&SQ.on',9000);ok(await B.evalJS(`P.alive&&SQ.s[0].left===${size}`),'play again: a clean new match');await wait(500);await both('BR.hold=.05;0');await wait(500);await A.evalJS(`${calm};for(const b of sqMates(0))if(!b.net)brFell(b,null);0`);await both(fall);await A.until('BR.over',8000);await B.until('BR.over',8000);await wait(2600);const l=await both(`({won:BR.won,place:BR.place,t:$('over').innerText.replace(/\\n+/g,' / ')})`);ok(!l[0].won&&!l[1].won&&l[0].place===l[1].place,'the whole team down: both lose',JSON.stringify(l));await B.shot(type+'-lost-b');
