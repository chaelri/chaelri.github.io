// Every skill of every hero in the skill room: does the move really start, does it touch a dummy (or heal, shield, hide), does the next turn begin.
//   node tests/play.mjs tests/steps/skillroom.js --phone --url '?mute&dev' --out /tmp/skr      (ONLY=koa,iris for a few, SHOT=1 for pictures)
const J=e=>evalJS(e),ok=(t,w,x='')=>console.log(t?'ok  ':'FAIL',w,x),until=async(e,n=60)=>{while(n--&&!(await J(e)))await wait(100);return n>=0};
await J(`localStorage.clear();landingTap();0`);await until(`UI.scr==='lobby'&&!washBusy`);const save=await J(`JSON.stringify(SV.s.eq)+SV.s.rank.n+SV.s.sel.char`);
const all=await J('BR_KEYS'),only=process.env.ONLY&&process.env.ONLY.split(',');
for(const c of all){if(only&&!only.includes(c))continue;
  await J(`G.cls=SV.s.sel.char='${c}';skrOpen('modes');0`);if(!await until(`SKR.on&&BR.on&&!washBusy&&SKR.list.length`)){ok(false,c+' opens');continue}
  if(!await J('window.SKW'))await J(`window.SKW={hit:0,turn:0,busy:0};{const h=royaleHit;royaleHit=function(){const n=h.apply(this,arguments);if(n)SKW.hit+=n;return n};const t=skrTurn;skrTurn=function(){SKW.turn++;return t()};setInterval(()=>{if(SKR.on&&skrBusy())SKW.busy=1},16)}0`);
  const n=await J('SKR.list.length');
  for(let i=0;i<n;i++){
    await J(`skrPick(${i});Object.assign(SKW,{hit:0,turn:0,busy:0,hp:P.hp});0`);const s=await J(`({k:SKR.k,v:SKR.v,sec:skrCfg().sec,hurt:!!skrCfg().hurt,name:SKR.list[${i}].name})`);
    if(process.env.SHOT){await wait(s.k==='ult'?2300:1250);await shot(`${c}-${i}`)}
    let hp=0;for(let q=0;q<140&&!(await J('SKW.turn'));q++){hp=Math.max(hp,await J('P.hp-SKW.hp'));await wait(80)}
    const r=await J('({...SKW})'),free=s.k==='dive'||s.k==='bulwark'&&s.v||s.k==='flag'&&s.v;ok(r.turn>0&&(r.hit>0||hp>4||free),`${c}: ${s.name}`,`damage ${Math.round(r.hit)}${hp>4?' heal '+Math.round(hp):''}${r.turn?'':' NEVER ENDED'}`)}
  await J('skrClose();0');if(!await until(`!SKR.on&&UI.scr==='modes'&&!washBusy&&G.cls==='${c}'`))ok(false,c+' goes back to choose hero');await J('SCR.go("lobby");0');await wait(200)}
await J(`SV.s.sel.char='sword';0`);
ok(await J(`!document.body.classList.contains('skr')&&VAR.force===null&&!PRAC.on&&camera.view&&!camera.view.enabled`),'everything is put back');
ok(await J(`JSON.stringify(SV.s.eq)+SV.s.rank.n+SV.s.sel.char`)===save,'watching changes nothing in the save');
/* watching from the skills panel, and back to it */
await J(`G.cls='sword';FU.id='s3';lbView('forge');0`);await J(`FU.id='s3';fuDraw();$('fuSee').click();0`);await until(`SKR.on&&BR.on&&!washBusy`);ok(await J(`SKR.k===fgKey('sword','s3')&&fgRaw('sword','s3')===0`),'a closed skill can be watched before it is opened');
await J('skrClose();0');ok(await until(`UI.scr==='lobby'&&LB.view==='forge'&&!washBusy`),'back to the skills panel');await wait(500);await shot('forge');
console.log(errors.length?'FAIL '+errors.slice(0,4).join('\n'):'ok   no errors');
