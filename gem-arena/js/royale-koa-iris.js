'use strict';
Object.assign(BR_ACT,KI_TIME);
for(const [cls,C] of Object.entries(KI)){
  BR_DMG[cls]=C.dmg;
  const [E,R]=C.slots;
  BR_CDS[cls]={b:C.cd,E:ACD[E],R:ACD[R]};
  for(const k of [C.basic,E,R,'ult'+cls,...({koa:['breach'],vex:['recall'],lumi:['flit']}[cls]||[])])BOT_MOVES[k]={
    start:(b,a)=>kiStart(b,a,cls),tick:(b,a,dt)=>kiAdvance(b,a,cls,dt)
  };
}
BOT_AI.iris=(b,f,d,see,hero)=>{
  if(!see)return;const C=KI.iris,ready=hero&&b.skillCD<=0;
  if(b.ult>=1&&hero&&d<C.reach-.6)brAct(b,'ult',f);
  else if(ready&&b.cdR<=0&&d<4.4){b.cdR=ACD.kickshot();b.skillCD=.95;brAct(b,'kickshot',f)}
  else if(ready&&b.cdE<=0&&d<12){b.cdE=ACD.salvo();b.skillCD=.95;brAct(b,'salvo',f)}
  else if(b.cd<=0&&d<C.range){b.cd=C.cd;brAct(b,'slug',f)}
};
/* Koa swims in from range, or away from trouble he is losing; the wave is for whoever is already in front of him */
BOT_AI.koa=(b,f,d,see,hero)=>{
  const C=KI.koa,ready=hero&&b.skillCD<=0;
  if(b.ult>=1&&hero&&see&&d<KO.ultReach)brAct(b,'ult',f);
  else if(ready&&b.cdE<=0&&(see&&d>3.2&&d<11||d<11&&b.hp<b.max*.4&&b.hitBy&&G.time-b.hitT<.8)){b.cdE=ACD.dive()+rnd(0,1.2);b.skillCD=1.5;brAct(b,'dive',f)}
  else if(ready&&see&&b.cdR<=0&&d<5){b.cdR=ACD.surf()+rnd(0,1.2);b.skillCD=1;brAct(b,'surf',f)}
  else if(see&&b.cd<=0&&d<C.range){b.cd=C.cd;brAct(b,'jab',f)}
};
/* Kiln hauls them in, throws them at the nearest wall he can find, and fights standing in his own fire */
BOT_AI.kiln=(b,f,d,see,hero)=>{
  if(!see)return;const C=KI.kiln,ready=hero&&b.skillCD<=0;
  if(b.ult>=1&&hero&&d<4.8)brAct(b,'ult',f);
  else if(ready&&b.cdE<=0&&d>3.4&&d<KN.hook-.8){b.cdE=ACD.hook()+rnd(0,1.2);b.skillCD=.9;brAct(b,'hook',f)}
  else if(ready&&b.cdR<=0&&(d<KN.grab-.3&&b.swings%3!==2||d>4.4&&d<8&&b.cdE>1)){b.cdR=ACD.toss()+rnd(0,1.2);b.skillCD=1;brAct(b,'toss',f)}
  else if(b.cd<=0&&d<C.range){b.cd=C.cd;brAct(b,'piston',f)}
};
/* Vex plays his loop: feathers, through, feathers home, through again */
BOT_AI.vex=(b,f,d,see,hero)=>{
  if(!see)return;const C=KI.vex,ready=hero&&b.skillCD<=0,prey=hero&&vexPrey(b,f);
  if(b.ult>=1&&hero&&d<VX.ultReach)brAct(b,'ult',f);
  else if(vexAgain(b,'quills')==='recall'&&(b.callT=(b.callT||0)+1/60)>.35&&d<7){b.callT=0;b.skillCD=.35;brAct(b,'recall',f)}
  else if(ready&&b.cdE<=0&&d<VX.dash&&(prey||d>2.6&&b.cdR>2)){b.cdE=ACD.stoop()+rnd(0,1);b.skillCD=.7;brAct(b,'stoop',f)}
  else if(ready&&b.cdR<=0&&!b.fan&&d<7.6){b.cdR=ACD.quills()+rnd(0,1.2);b.skillCD=.4;b.callT=0;brAct(b,'quills',f)}
  else if(b.cd<=0&&d<C.range){b.cd=C.cd;brAct(b,'talon',f)}
};
/* Lumi hangs the lantern on the fight, wraps through it, and bursts it on whoever is stuck there */
BOT_AI.lumi=(b,f,d,see,hero)=>{
  const C=KI.lumi,ready=hero&&b.skillCD<=0,L=b.lamp&&!b.lamp.dead&&b.lamp.up?b.lamp:null,at=L&&hero?Math.hypot(f.x-L.x,f.z-L.z):99;
  if(b.ult>=1&&hero&&see&&d<6.2)brAct(b,'ult',f);
  else if(ready&&L&&at<LU.burstR-.4&&(lumiWrapped(b,f)||b.cdR>1.2&&L.t>1.4)){b.cdE=ACD.lantern()+rnd(0,1);b.skillCD=.8;brAct(b,'flit',f)}
  else if(ready&&see&&b.cdR<=0&&(L&&at<LU.burstR-.4||d<7.5&&(!L||L.t>2))){b.cdR=ACD.cocoon()+rnd(0,1.2);b.skillCD=.3;brAct(b,'cocoon',f)}
  else if(ready&&see&&b.cdE<=0&&!L&&d<LU.cast){b.cdE=ACD.lantern();b.skillCD=.7;brAct(b,'lantern',f)}
  else if(see&&b.cd<=0&&d<C.range){b.cd=C.cd;brAct(b,'mote',f)}
};
