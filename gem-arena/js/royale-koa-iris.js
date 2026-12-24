'use strict';
Object.assign(BR_ACT,KI_TIME);
for(const [cls,C] of Object.entries(KI)){
  BR_DMG[cls]=C.dmg;
  const [E,R]=C.slots;
  BR_CDS[cls]={b:C.cd,E:ACD[E],R:ACD[R]};
  for(const k of [C.basic,E,R,'ult'+cls,...(cls==='koa'?['breach']:[])])BOT_MOVES[k]={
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
BOT_AI.kiln=(b,f,d,see,hero)=>{
  if(!see)return;
  const C=KI.kiln,ready=hero&&b.skillCD<=0;
  if(b.ult>=1&&hero&&d<4.2)brAct(b,'ult',f);
  else if(ready&&b.cdE<=0&&d>2.8&&d<8){b.cdE=ACD.draft();b.skillCD=.85;brAct(b,'draft',f)}
  else if(ready&&b.cdR<=0&&d<4&&b.swings%3!==2){b.cdR=ACD.temper();b.skillCD=.8;brAct(b,'temper',f)}
  else if(b.cd<=0&&d<C.range){b.cd=C.cd;brAct(b,'piston',f)}
};
