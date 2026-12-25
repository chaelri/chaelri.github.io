// The third skills and second ultimates (js/arts*.js): each one is used by you on a standing foe, then by a rival on you.
//   node tests/play.mjs tests/steps/arts.js --url '?mute&dev'      (ONLY=koa,iris for a few, SHOTS=1 for pictures)
const J=e=>evalJS(e),ok=(t,w,x='')=>console.log(t?'ok  ':'FAIL',w,x);
const only=process.env.ONLY&&process.env.ONLY.split(','),D={s3:2.6,u2:4.5};
const heroes=JSON.parse(await J('JSON.stringify(Object.keys(AR_OF))')).filter(c=>!only||only.includes(c));
await J(`BR.pick='court';for(const c in AR_OF)SV.s.forge.lv[c]={s1:1,s2:1,s3:1,u1:1,u2:1};0`);
for(const c of heroes)for(const id of['s3','u2']){
  await J(`SV.s.forge.eq['${c}']={a:'s1',b:'${id==='s3'?'s3':'s2'}',u:'${id==='u2'?'u2':'u1'}',f:0};0`);await start(c,'BR.auto=false');
  const k=await J(`AR_OF['${c}'][${id==='s3'?0:1}]`),n0=errors.length;
  const prep=`BR.hold=0;BR.count=0;BR.live=true;const b=BR.bots[0];window.B0=b;for(const o of BR.bots.slice(1)){o.x=o.z=60}for(const e of enemies)if(!e.isBot){e.x=70;e.z=70}P.x=0;P.z=14;let best=null;for(let a=0;a<6.28;a+=.2){const x=P.x+Math.sin(a)*${D[id]},z=P.z+Math.cos(a)*${D[id]};if(brClear(P.x,P.z,x,z)&&!brBad(x,z,.6)){best=[x,z,a];const f=${D[id]}+4;if(brClear(P.x,P.z,P.x+Math.sin(a)*f,P.z+Math.cos(a)*f))break}}
    b.x=best[0];b.z=best[1];b.max=b.hp=9999;b.guard=0;b.gear.armor=0;P.face=best[2];b.face=best[2]+Math.PI;P.lock=P.tgt=b;P.max=P.hp=9999;P.guard=0;P.inv=0;window.F0=best[2];window.K={x:P.x,z:P.z,bx:b.x,bz:b.z,stun:0,slow:0,far:0,foeFar:0,dmg:0,lost:0,bh:9999,ph:9999};`;
  await J(`(()=>{${prep}
    if(!window.PL){window.PL=1;const f=brPlan;brPlan=function(u){const r=f.apply(this,arguments);return u===window.B0?{...r,foe:null,go:false}:r};const g=brDodge;brDodge=function(e){if(e!==window.B0)g.apply(this,arguments)}}
    clearInterval(window.LOOP);window.LOOP=setInterval(()=>{const b=B0;if(!window.RIV){b.act=null;b.react=9;b.skillCD=9;b.cd=b.cdE=b.cdR=9}b.inv=0;b.rollT=0;for(const o of BR.bots)if(o!==b){o.x=o.z=60;o.vx=o.vz=0}BR.zoneT=99;P.cd=9;if(b.hp<K.bh)K.dmg+=K.bh-b.hp;K.bh=b.hp;if(P.hp<K.ph)K.lost+=K.ph-P.hp;K.ph=P.hp;K.stun=Math.max(K.stun,b.stun||0);K.far=Math.max(K.far,Math.hypot(P.x-K.x,P.z-K.z));K.foeFar=Math.max(K.foeFar,Math.hypot(b.x-K.bx,b.z-K.bz));if(b.slowT>0)K.slow=1},16);
    window.RIV=0;${id==='s3'?`castActive('${k}')`:`P.charge=1;tryNova()`}})();0`);
  if(process.env.SHOTS){await J("for(const e of document.querySelectorAll('#brKo,#brPlace,#brCd,#cd'))e.style.visibility='hidden';0");await wait(id==='s3'?450:900);await shot(`${c}_${id}`)}
  await wait(id==='s3'?3200:5200);
  const me=JSON.parse(await J(`JSON.stringify({dmg:Math.round(K.dmg),lost:Math.round(K.lost),far:+K.far.toFixed(1),foeFar:+K.foeFar.toFixed(1),stun:+K.stun.toFixed(1),slow:K.slow,busy:!!AR.me})`));
  /* now a rival of the same hero does it to you */
  await J('toLobby();0');await wait(400);await start(c,'BR.auto=false');
  const cls=await J(`BR_KEYS.indexOf('${c}')`);
  await J(`(()=>{const b0=BR.bots[0];const o=BR.bots.find(q=>q.cls==='${c}')||b0;window.SWAP=o.cls;${prep.replace('const b=BR.bots[0]','const b=o')}
    window.B0=b;window.RIV=1;b.act=null;b.stun=0;b.root=0;b.hop=null;window.CLS0=b.cls;b.cls='${c}';window.PIN=setInterval(()=>{b.x=K.bx;b.z=K.bz;P.x=K.x;P.z=K.z;b.act=null},8)})();0`);
  await wait(400);await J(`(()=>{clearInterval(PIN);const b=B0;b.x=K.bx;b.z=K.bz;K.dmg=K.lost=K.far=K.foeFar=0;b.act=null;b.face=Math.atan2(P.x-b.x,P.z-b.z);P.inv=0;try{brAct(b,'${k}',BR.me)}catch(e){window.ERR=String(e.stack)}window.ACT=b.act?b.act.k:''})();0`);
  const act=await J('window.ACT+(window.ERR||"")');
  await wait(id==='s3'?3000:4500);
  const rv=JSON.parse(await J(`JSON.stringify({dmg:Math.round(K.lost),far:+K.foeFar.toFixed(1),me:+K.far.toFixed(1),busy:!!(B0.act)})`));
  await J('B0.cls=CLS0;clearInterval(LOOP);window.ERR="";0');
  const quiet=['counter','twin'].includes(k);ok(errors.length===n0&&(quiet||me.dmg>0&&rv.dmg>0),`${c} ${id} ${k}`,`you ${JSON.stringify(me)} | rival act=${act} ${JSON.stringify(rv)}${errors.slice(n0,n0+1).join('\n').replace(/http\S+\//g,'')}`);
  await J('toLobby();0');await wait(500)}
