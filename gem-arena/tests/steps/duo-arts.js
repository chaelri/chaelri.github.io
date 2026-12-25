// The new skills and ultimates across two phones: the other phone sees the move and gets hurt by it.
//   node tests/duo.mjs tests/steps/duo-arts.js [--pairs sword-bow,koa-iris]
const say=(t,w,x='')=>console.log(t?'ok  ':'FAIL',w,x),arg=(k,d)=>{const i=process.argv.indexOf('--'+k);return i<0?d:process.argv[i+1]};
for(const pr of arg('pairs','sword-bow').split(',')){
  const[a,b]=pr.split('-');if(await A.evalJS('MP.on'))await both(`$('brEdit').click();new Promise(r=>setTimeout(r,1500))`);
  const eq=c=>`{const l=fgS().lv['${c}']=fgS().lv['${c}']||{};l.s3=5;l.u2=5;fgSetEq('${c}',{a:'s3',u:'u2'});persist()}0`;await A.evalJS(eq(a));await B.evalJS(eq(b));
  if(!(await A.evalJS('MP.room')))await sit(a,b,'duel');else{await A.evalJS(`pickClass('${a}')`);await B.evalJS(`pickClass('${b}')`);await wait(600)}
  await ready();for(const p of[A,B])await p.until('MP.on&&BR.on&&!G.title&&DUO.live');
  await both(`window.HOLD&&clearInterval(HOLD);window.HOLD=setInterval(()=>{BR.hold=0;P.cd=9;if(!AR.me)G.noAttack=true;BR.storm.t=1e6;P.max=900},30);window.HM={};if(!window.HK){window.HK=1;const h=brHurtMe;brHurtMe=function(n,s){if(s&&s.isPeer)HM.n=(HM.n||0)+n;return h.apply(this,arguments)};const f=brAct;brAct=function(q,k){if(q.net||q.isPeer)HM.k=k;return f.apply(this,arguments)}}P.max=P.hp=900;0`);await wait(500);
  const spot=JSON.parse(await A.evalJS(`(()=>{for(let r=6;r<24;r+=2)for(let a=0;a<6.28;a+=.3){const x=Math.sin(a)*r,z=Math.cos(a)*r;if([0,2,4,6,8].every(d=>!brBad(x+d,z,.7))&&brClear(x,z,x+8,z))return JSON.stringify([x,z])}return'[0,9]'})()`));
  for(const[me,it,c]of[[A,B,a],[B,A,b]])for(const i of[0,1]){
    await me.evalJS(`P.alive=true;P.hp=900;P.x=${spot[0]};P.z=${spot[1]};P.face=Math.PI/2;P.acd={};0`);await it.evalJS(`P.hp=900;P.x=${spot[0]+3};P.z=${spot[1]};HM={};0`);await wait(700);
    const k=await me.evalJS(`AR_OF['${c}'][${i}]`);await me.evalJS(`P.tgt=P.lock=MP.peer;P.charge=${i};if(${i})tryNova();else castActive('${k}');0`);let seen=false,hurt=0;for(let q=0;q<(i?26:18);q++){await wait(250);hurt=await it.evalJS('Math.round(HM.n||0)');if(await it.evalJS(`!!(MP.peer&&MP.peer.act&&MP.peer.act.k==='${k}')||HM.k==='${k}'`))seen=true;if(q%4===0&&!hurt)await it.evalJS(`P.x=${spot[0]+3};P.z=${spot[1]};0`)}
    say(seen,`${c} ${k} shows on the other phone`);/* a counter only answers a blow */if(k!=='counter')say(hurt>0,`${c} ${k} reaches them`,hurt)}
}
say(!A.errors.length&&!B.errors.length,'no errors',[...A.errors,...B.errors].slice(0,3).join('\n'));
