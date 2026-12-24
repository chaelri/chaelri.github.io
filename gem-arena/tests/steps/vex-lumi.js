// node tests/play.mjs tests/steps/vex-lumi.js --url '?mute&dev'
await evalJS("BR.roster=Object.fromEntries(BR_KEYS.map(k=>[k,+['vex','lumi'].includes(k)]));BR.pick='court';BR.guards=false;0");
for(const cls of ['vex','lumi']){
  await start(cls);await wait(500);
  console.log(await evalJS(`(()=>{
    const check=(ok,msg)=>{if(!ok)throw Error(msg)},tick=n=>{for(let i=0;i<n;i++)kitTick(1/60,1/60,G.time)};
    BR.hold=0;G.paused=false;G.noAttack=false;brDodge=()=>{};kitReset();
    const [x,y]=BR.bots;enemies=[x,y];
    const lane=Array.from({length:61},(_,i)=>i-30).find(v=>brClear(v,0,v,14,1));
    check(lane!=null,'clear test lane');
    Object.assign(P,{x:lane,z:3,lock:x,face:0,hp:70,guard:0,acd:{},roll:0,lockT:0});
    for(const [i,e] of [x,y].entries())Object.assign(e,{x:lane,z:i?1:8,hp:500,max:1000,inv:0,guard:0,rollT:0,shown:true,kz:0});
    const kit=kitOn();
    check(P.slots.join()===KI[G.cls].slots.join(),'loadout');
    if(G.cls==='vex'){
      castActive('quill');tick(32);check(x.vexMark?.by===P&&P.acd.quill>0,'mark');
      const hp=x.hp;castActive('stoop');tick(40);
      check(P.z>x.z&&!x.vexMark&&hp-x.hp>VEX_KIT.dmg.stoop*.7,'dash consumes mark '+[P.z,x.z,!!x.vexMark,hp-x.hp,P.acd.stoop,P.face,y.hp]);
      P.z=3;BR_WALLS.push({x:lane,z:6,hw:1,hd:.2});const before=x.hp;
      kit.begin('stoop',x);tick(40);BR_WALLS.pop();
      check(P.z<6&&x.hp===before,'wall blocks dash and damage');
      P.z=3;P.charge=1;tryNova();tick(125);
      check(x.hp<before&&!kitCine()&&P.charge===0,'skyfall');
    }else{
      brAlly(y);castActive('chime');tick(45);
      check(P.hp>70&&y.hp>500&&x.hp===500,'heal only allies');
      const hp=P.hp;
      for(let i=0;i<2;i++){kit.basic(x);tick(36)}
      x.z=15;kit.basic(x);tick(36);check(P.hp===hp,'miss does not heal');
      x.z=8;kit.basic(x);tick(36);
      check(P.hp>hp&&x.hp<500,'third mote');
      castActive('gust');tick(40);check(x.kz>0&&x.stun>0,'wingbeat');
      const before=x.hp;P.charge=1;tryNova();tick(140);
      check(P.guard===27&&y.guard===27&&!x.guard&&x.hp<before&&!kitCine(),'moonrise');
    }
    return G.cls+' passed'
  })()`));
}
