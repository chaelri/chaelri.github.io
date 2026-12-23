'use strict';
Object.assign(BR_ACT,KI_TIME);
for(const [cls,C] of Object.entries(KI)){
  BR_DMG[cls]=C.dmg;
  const [E,R]=C.slots;
  BR_CDS[cls]={b:C.cd,E:ACD[E],R:ACD[R]};
  for(const k of [C.basic,E,R,'ult'+cls])BOT_MOVES[k]={
    start:(b,a)=>kiStart(b,a,cls),tick:(b,a)=>kiAdvance(b,a,cls)
  };
  BOT_AI[cls]=(b,f,d,see,hero)=>{
    if(!see)return;
    const ready=hero&&b.skillCD<=0,iris=cls==='iris';
    if(b.ult>=1&&hero&&d<C.reach-.6)brAct(b,'ult',f);
    else if(ready&&b.cdR<=0&&d<(iris?4.4:2.85)){b.cdR=ACD[R]();b.skillCD=.95;brAct(b,R,f)}
    else if(ready&&b.cdE<=0&&(iris?d<12:d>2.6&&d<7.6)){b.cdE=ACD[E]();b.skillCD=.95;brAct(b,E,f)}
    else if(b.cd<=0&&d<C.range){b.cd=C.cd;brAct(b,C.basic,f)}
  }
}
