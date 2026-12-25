// Every second skill: does it do what it says, and does the first one still do what it did? Your hero against one standing foe.
//   node tests/play.mjs tests/steps/variants.js --url '?mute&dev'      (ONLY=koa,iris for a few)
const J=e=>evalJS(e),ok=(t,w,x='')=>console.log(t?'ok  ':'FAIL',w,x);
const H={ // hero: [distance, slot index, seconds, what must be true of {on,off}]
 sword:[4.2,0,1.6,(a,b)=>a.d1<a.d0-.6&&b.d1>=b.d0-.2,'pulls in instead of pushing off'],
 bow:[6,1,2.6,(a,b)=>a.dmg===0&&a.trap===1&&!a.root&&b.root,'waits on the ground'],
 support:[4,0,4.2,(a,b)=>a.heal>8&&b.heal<=0&&a.haste===1&&b.haste>1,'heals, no speed'],
 veya:[6,0,5.4,(a,b)=>!a.root&&b.root&&a.dmg>0,'no root, still poisons'],
 rook:[5,1,1.6,(a,b)=>a.dashes===2&&b.dashes===1,'two dashes'],
 bram:[3,1,3.2,(a,b)=>a.grit===5&&a.dmg===0&&b.dmg>0,'no shockwave, full grit'],
 sable:[5,0,.9,(a,b)=>a.moved<.3&&b.moved>2&&!a.stun&&b.stun,'back where she started, no daze'],
 koa:[3.5,1,1.6,(a,b)=>a.moved<1&&b.moved>2&&a.dmg>0,'he stays, the wave goes'],
 iris:[2.4,0,1,(a,b)=>a.dmg>b.dmg,'more up close'],
 kiln:[7,0,1.4,(a,b)=>a.moved>3&&b.moved<.6&&Math.abs(a.foe)<1,'he goes to them'],
 vex:[2.5,1,.9,(a,b)=>a.quills===8&&b.quills===5,'eight feathers'],
 lumi:[4,0,3,(a,b)=>a.lamp<.3&&b.lamp>2,'the lantern stays with her']};
await J(`localStorage.clear();0`);const only=process.env.ONLY&&process.env.ONLY.split(',');
for(const[c,[D,slot,secs,test,say]]of Object.entries(H)){if(only&&!only.includes(c))continue;const R={};
  for(const v of[0,1]){
    await J(`VAR.force=${v};BR.pick='court';0`);await start(c,'BR.auto=false');
    await J(`(()=>{BR.hold=0;BR.count=0;const b=BR.bots[0];window.B0=b;for(const o of BR.bots.slice(1)){o.x=o.z=60;o.hp=o.max;}for(const e of enemies)if(!e.isBot){e.x=70;e.z=70}
      P.x=0;P.z=14;let best=null;for(let a=0;a<6.28;a+=.2){const x=P.x+Math.sin(a)*${D},z=P.z+Math.cos(a)*${D};if(brClear(P.x,P.z,x,z)&&!brBad(x,z,.6)){best=[x,z,a];const far=${D}+4;if(brClear(P.x,P.z,P.x+Math.sin(a)*far,P.z+Math.cos(a)*far))break}}
      window.S0={x:P.x,z:P.z,fx:best[0],fz:best[1]};b.x=best[0];b.z=best[1];b.max=b.hp=9999;b.guard=0;P.face=best[2];P.hp=60;P.lock=P.tgt=b;
      if(!window.PL){window.PL=1;const f=brPlan;brPlan=function(u){const r=f.apply(this,arguments);return u===window.B0?{...r,foe:null,go:false}:r};const g=brDodge;brDodge=function(e){if(e!==window.B0)g.apply(this,arguments)}}
      window.M={dmg:0,root:false,stun:0,dashes:0,quills:0,grit:0,hp:60,trap:0,lamp:0};let last=null,hp0=9999;
      if(!window.PZ){window.PZ=1;const z=sfx;sfx=function(n){if(n==='rkRail')M.dashes++;return z.apply(this,arguments)}}window.LOOP=setInterval(()=>{b.inv=0;b.act=null;b.react=9;b.rollT=0;b.cd=b.cdE=b.cdR=9;b.skillCD=9;for(const o of BR.bots.slice(1)){o.x=o.z=60;o.vx=o.vz=0}P.rollCD=0;P.cd=9;BR.zoneT=99;
        if(b.stun>.2)M.stun=b.stun;if(b.root>0)M.root=true;if(BM.grit>M.grit)M.grit=BM.grit;M.trap=WS.snares.length;
        if(KIT.vex)M.quills=Math.max(M.quills,(KIT.vex.S.quills||[]).filter(q=>!q.dead).length);const L=KIT.lumi.S.lamp;if(L&&L.up)M.lamp=Math.hypot(L.x-P.x,L.z-P.z)},16);
      castActive(P.slots[${slot}]);${c==='rook'?`setTimeout(()=>{if(RK.two>0)castActive('railrush')},700);`:''}})();0`);
    await wait(850);const haste=await J('solHaste()');await wait(Math.max(50,secs*1000-850));
    R[v]=JSON.parse(await J(`(()=>{clearInterval(LOOP);const b=B0;return JSON.stringify({...M,haste:${haste},dmg:9999-Math.round(b.hp),heal:Math.round(P.hp-60),moved:+Math.hypot(P.x-S0.x,P.z-S0.z).toFixed(2),foe:+Math.hypot(b.x-S0.fx,b.z-S0.fz).toFixed(2),d0:${D},d1:+Math.hypot(b.x-P.x,b.z-P.z).toFixed(2),name:skName(P.slots[${slot}])})})()`));
    if(v&&process.env.SHOTS)await shot('v_'+c);await J('toLobby();0');await wait(700)}
  ok(test(R[1],R[0]),`${c}: ${say}`,`on ${JSON.stringify(R[1])} off ${JSON.stringify(R[0])}`)}
ok(!errors.length,'no errors',errors.slice(0,3).join('\n'));
