// The training room (js/practice.js): pads, buffs, hero swaps, timed tests, every sparring partner, and a normal match afterwards.
//   node tests/play.mjs tests/steps/practice.js --url '?mute&dev'
const go=(u,v)=>evalJS(`{const p=prW(${u},${v});P.x=p.x;P.z=p.z;P.vx=P.vz=0;camT.set(P.x,0,P.z);0}`);const begin=(c="sword")=>evalJS(`localStorage.removeItem("gemArenaPractice");PRAC.log=[];PRAC.on=true;G.cls="${c}";G.mode="royale";startGame();window.run=s=>{for(let i=0;i<s*60;i++)step(1/60,G.time,1/60)};0`);
await begin();await evalJS('renderer.setAnimationLoop(null);run(1);0');const st=()=>evalJS(`JSON.stringify({cls:G.cls,hp:P.hp,g:P.guard,gear:BR.gear,ch:P.charge.toFixed(2),acd:P.acd,awake:PRAC.awake,bot:PRAC.botCls,bots:BR.bots.length,en:enemies.length,alive:P.alive,over:BR.over})`);
const on=async(n,u,v,t=.6)=>{await go(u,v);await evalJS(`run(${t});0`);console.log(n,await st())};
await on('power3',-17.1+5.4,-9.4);await on('power1 replaces',-17.1,-9.4);await on('armor2',-17.1+9.6+2.7,-9.4);console.log('taken',await evalJS('PRAC.buffs.filter(b=>!b.o).length'));await go(.6,-6);await evalJS('run(4.5);0');console.log('grown back, missing',await evalJS('PRAC.buffs.filter(b=>!b.o).length'));
await evalJS('P.hp=20;P.acd={whirl:9,cleave:9};P.charge=.2;0');await on('hp',.6,4.6);await on('cd',.6,1.2);await on('off',.6,-2.2);
await on('become wren',.6,9.4,1);await on('become sol',5.6,9.4,1);await on('become kael',-4.4,9.4,1);
for(const[k,u]of[['sword',9.4],['support',15.6],['bow',12.5]]){await on('rival '+k,u,10.5,.4);await go(12.5,-1);await evalJS('run(20);0');console.log('spar',await evalJS('JSON.stringify(PRAC.spar)'),await st());await go(.6,-6);await evalJS('run(5);0');console.log('left',await evalJS('JSON.stringify({aw:PRAC.awake,hp:PRAC.bot.hp,home:Math.hypot(PRAC.bot.x-PRAC.bot.home.x,PRAC.bot.z-PRAC.bot.home.z).toFixed(1)})'))}
/* out, then a normal match: the courtyard must be whole again */
await evalJS('window.A=[BR_WALLS.length];reset();run(.5);0');console.log('restart',await st());
await evalJS('enterMenus();SCR.go("modes");0');console.log('menu',await evalJS('JSON.stringify([PRAC.on,BR_WALLS.length,BR_SEGS.length,BR_BUSH.length,BR_ROOMS.length,BR_LAMPS.length,document.body.className,ENV.world.visible,ENV.sky.visible,BR_T.calm,ARENA])'));
await evalJS(`BR.auto=true;G.mode='royale';startGame();BR.hold=.01;run(40);0`);console.log('match',await evalJS('JSON.stringify([PRAC.on,BR.bots.length,BR.kills,BR.storm.r.toFixed(1),!!BR.can,P.hp])'));
/* every swap direction: the buttons are that hero's own, none greyed out, and each one really casts */
await evalJS(`toLobby();BR.auto=false;PRAC.on=true;G.cls='sword';G.mode='royale';startGame();0`);await wait(1500);
console.log('swaps',await evalJS(`(()=>{const run=s=>{for(let i=0;i<s*60;i++)step(1/60,G.time,1/60)},out=[];run(1);
 for(const k of ['bow','sword','support','sword','bow','support','bow','sword']){prBecome(k);run(1.5);const p=prW(.6,-6);P.x=p.x;P.z=p.z;prReady();run(.1);const off=document.querySelectorAll('#acts .act.off').length,cast=P.slots.map(s=>{if(k==='support'){supportCast(s)}else castActive(s);const ok=k==='support'?(s==='flag'?SOL.rally>0:SOL.aegisCD>0)||!!SOL.action:P.acd[s]>0;const why=ok?true:[heroLocked(),P.roll>0,skBusy(),P.acd[s]||0,G.paused,P.alive,P.weapon].join('/');run(2.5);return why});out.push(k+' '+P.slots.join('+')+' off='+off+' cast='+cast.join())}
 return out.join(' | ')})()`));
