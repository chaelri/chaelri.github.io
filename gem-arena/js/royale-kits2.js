'use strict';
/* ================= royale: Bram and Sable as rivals, and as the other phone's hero =================
   Same moves, sizes, timings and damage as js/bram.js and js/sable.js. brAct and brActTick (royale-kits.js) look here first.
   start(b,a,f): the frame it begins.  tick(b,a,dt): every frame.  hit(b,a): when it lands. A net hero (b.net) plays the same thing but its place comes from its own phone. */
Object.assign(BR_DMG,{bram:BM_CFG.dmg,sable:SB_CFG.dmg});
Object.assign(BR_CDS,{bram:{b:.86,E:()=>ACD.charge(),R:()=>ACD.bulwark()},sable:{b:.42,E:()=>ACD.shadowstep(),R:()=>ACD.veil()}});
Object.assign(BR_ACT,{maul:[.6,.27],charge:[.66,.16],bulwark:[2.2,1.8],ultbram:[BM_ULT.total,BM_ULT.slam],fang:[.35,.1],shadowstep:[.56,.24],veil:[.34,.02],ultsable:[2.25,SB_ULT.burst]});
BRK.fields=[];
const brFaceOf=f=>f.isMe?P.face:f.face||0,brBehind=(b,f)=>!!(f.isMe||f.isBot)&&angDiff(brFaceOf(f),Math.atan2(b.x-f.x,b.z-f.z))>1.95;
const brVeiled=u=>u.isMe?G.cls==='sable'&&SB.veil>0:u.veil>0;
/* a tank takes less: the more he has been hit lately, and much less behind the shield */
function brTough(e,n){n=brHuntTake(e,n);if(e.cls==='sword'&&e.act&&e.act.k==='whirl'&&n>=1)return Math.max(1,Math.round(n*(1-KL_CFG.whirlCut)));if(e.cls==='kiln')return kilnTough(e,n);if(e.cls!=='bram'||n<1)return n;const a=e.act;let c=1-(e.grit||0)*BM_CFG.gritCut;
  if(a&&a.k==='bulwark'&&a.t<BM_CFG.wall){e.stored=(e.stored||0)+n*BM_CFG.wallCut;c*=1-BM_CFG.wallCut;e.domeHit=G.time+.12;if(e.shown)sfx('bmBlock')}else if(a&&a.k==='charge')c*=1-BM_CFG.chargeCut;
  e.grit=Math.min(BM_CFG.gritMax,(e.grit||0)+1);e.gritT=BM_CFG.gritDur;return Math.max(1,Math.round(n*c))}
const brShove=(f,a,v)=>{if(!brUp(f)||f.net)return;const o=f.isMe?P:f;o.kx=Math.sin(a)*v;o.kz=Math.cos(a)*v};
const brPath2=(b,face,d,n=14)=>{let ex=b.x,ez=b.z;for(let s=1;s<=n;s++){const x=clamp(b.x+Math.sin(face)*d*s/n,-BR_ARENA+1,BR_ARENA-1),z=clamp(b.z+Math.cos(face)*d*s/n,-BR_ARENA+1,BR_ARENA-1);if(brBad(x,z,.55))break;ex=x;ez=z}return{x:ex,z:ez}};
/* she steps out of the veil with her first hit */
const brAmbush=b=>{if(!(b.veil>0))return false;b.veil=0;return true};
const brSbGone=b=>{const a=b.act;return!!a&&(a.k==='shadowstep'&&a.t<.1||a.k==='ult'&&b.cls==='sable'&&a.t>=SB_ULT.cross&&a.t<SB_ULT.back)};

const BOT_MOVES={
  maul:{start(b,a){if(a.n===2){a.len=.76;a.at=.37;if(b.shown)brTele(b.x+Math.sin(a.face)*1.7,b.z+Math.cos(a.face)*1.7,0,Math.PI,(b.grit||0)>=BM_CFG.gritMax?3.3:2.5,a.at)}if(b.shown)sfx('bmSwing')},
    hit(b,a){const D=BR_DMG.bram;b.swings++;if(a.n<2){brArea(b,b.x,b.z,BM_CFG.range,brDmg(b,D.sweep),{face:b.face,arc:1.2});if(b.shown)bmSweepFx(b.x,b.z,b.face,a.n);return}
      const x=b.x+Math.sin(b.face)*1.7,z=b.z+Math.cos(b.face)*1.7,big=(b.grit||0)>=BM_CFG.gritMax;if(big){b.grit=0;if(!b.net)brMend(b,.07)}
      brArea(b,x,z,big?3.3:2.5,brDmg(b,D.slam*(big?1.55:1)),{then:big?f=>brStunned(f,.55):null});if(brNear(x,z)&&b.shown){bmSlamFx(x,z,big);shake=Math.max(shake,big?.35:.16);sfx(big?'bmAfter':'bmSlam')}}},
  charge:{start(b,a,f){const d=Math.min(8.6,Math.hypot(f.x-b.x,f.z-b.z)+1.6);a.dash={a:{x:b.x,z:b.z},b:brPath2(b,a.face,d),hit:new Set(),dust:0};a.dur=Math.max(.16,.05*Math.hypot(a.dash.b.x-b.x,a.dash.b.z-b.z));brTeleLane(b.x,b.z,a.face,d,a.at+a.dur*.6,.6);if(b.shown)sfx('bmCharge')},
    tick(b,a,dt){const d=a.dash,u=clamp((a.t-a.at)/a.dur);if(a.t<a.at||a.stop||u>=1&&a.done)return;if(u>=1)a.done=true;b.face=a.face;if(!b.net){b.x=d.a.x+(d.b.x-d.a.x)*u;b.z=d.a.z+(d.b.z-d.a.z)*u}
      if(b.shown&&(d.dust-=dt)<=0){d.dust=.05;bmRocks(b.x,b.z,.85,2,.55,{life:.32,a0:a.face+Math.PI/2,lean:.7})}
      for(const f of brPrey(b)){if(d.hit.has(f)||Math.hypot(f.x-b.x,f.z-b.z)>1.35+(f.isMe?.35:f.T.r)||brBlocked(f)||f.isMe&&P.roll>0)continue;d.hit.add(f);brStrike(b,f,brDmg(b,BR_DMG.bram.charge),d.a.x,d.a.z,b.el);if(!b.isPeer){if(f.isMe||f.isBot)brStunned(f,.7);brShove(f,a.face,15)}if(brNear(f.x,f.z)){ringFx(f.x,f.z,0xffd76e,.3,2.4,.34,.95);sfx('bmBash');if(f.isMe)shake=Math.max(shake,.4)}if(f.isMe||f.isBot)a.stop=true}}},
  bulwark:{start(b){b.stored=0;if(b.shown){b.dome=bmDome(b,skv(b,'bram')?2.8:BM_CFG.wall);sfx('bmGuard')}},
    hit(b){if(skv(b,'bram')){b.stored=0;b.grit=BM_CFG.gritMax;b.gritT=BM_CFG.gritDur;return}const D=BR_DMG.bram,back=Math.min(D.backMax,(b.stored||0)*D.back),pow=back/D.backMax;b.stored=0;brArea(b,b.x,b.z,BM_CFG.waveR,brDmg(b,D.wave+back),{then:f=>{brShove(f,Math.atan2(f.x-b.x,f.z-b.z),9);if(pow>.6)brStunned(f,.5)}});if(b.shown){bmWaveFx(b.x,b.z,pow);shake=Math.max(shake,.2+.2*pow);sfx('bmWave')}}},
  ultbram:{start(b,a,f){a.ox=b.x;a.oz=b.z;a.wave=0;a.hits=new Set();brTele(b.x,b.z,a.face,BM_CFG.coneA,BM_CFG.coneR,BM_ULT.slam);if(b.shown){bmShatterPre(b.x,b.z,a.face);sfx('bmUltCharge')}},
    tick(b,a){b.face=a.face;const at=[BM_ULT.slam,BM_ULT.slam+.13,BM_ULT.slam+.26],bands=[[0,4.6],[4.0,8.2],[7.6,BM_CFG.coneR]];
      while(a.wave<3&&a.t>=at[a.wave]){const w=a.wave++,dist=[3.1,6.4,9.7][w],s=Math.sin(a.face),co=Math.cos(a.face),cx=a.ox+s*dist,cz=a.oz+co*dist;
        if(w===0){if(!b.net)b.guard=Math.max(b.guard,BM_CFG.shield);b.grit=BM_CFG.gritMax;b.gritT=BM_CFG.gritDur;if(typeof lumiFriends==='function')for(const fr of lumiFriends(b,6.5))if(fr!==b&&!fr.net)fr.guard=Math.max(fr.guard||0,BM_CFG.allyShield)}
        for(const f of brPrey(b)){if(a.hits.has(f)||!bmInCone(a.ox,a.oz,a.face,f,bands[w][0],bands[w][1])||brBlocked(f)||f.isMe&&P.roll>0)continue;a.hits.add(f);brStrike(b,f,brDmg(b,BR_DMG.bram.ult),a.ox,a.oz,b.el);if(!b.isPeer&&(f.isMe||f.isBot))brStunned(f,1.45)}
        BRK.fields.push({b,x:cx,z:cz,r:2.3+w*.75,t:0,tick:.7});if(brNear(cx,cz)){bmShatterWaveFx(a.ox,a.oz,a.face,w);shake=Math.max(shake,w===0?.5:.25);sfx(w===0?'bmUltSlam':'bmSlam')}}},
    hit(){}},
  fang:{start(b){if(b.shown)sfx('sbFang')},
    hit(b,a){b.swings++;const f=a.f,amb=brAmbush(b),k=(amb?SB_CFG.ambush:1)*(f&&(f.isMe||f.isBot)&&brBehind(b,f)?1+SB_CFG.behind:1);brArea(b,b.x,b.z,SB_CFG.range,brDmg(b,BR_DMG.sable.fang*k),{face:b.face,arc:1});if(brNear(b.x,b.z)&&(b.shown||amb)){sbFangFx(b.x,b.z,b.face,a.n%2,amb);if(amb)sfx('sbAmbush')}}},
  shadowstep:{start(b,a,f){const p={x:b.x,z:b.z},q=sbSpot({x:f.x,z:f.z,face:brFaceOf(f),T:f.T},b);if(b.shown||brNear(q.x,q.z)){sbPuff(p.x,p.z);sbLine(p,q);sbPuff(q.x,q.z,6,.8);if(f)sbStepMark(f,.48);sfx('sbStep')}a.q=q;if(!b.net){b.x=q.x;b.z=q.z;b.vx=b.vz=b.kx=b.kz=0}b.face=a.face=Math.atan2(f.x-q.x,f.z-q.z);b.inv=Math.max(b.inv,.12)},
    hit(b,a){const f=a.f,amb=brAmbush(b);if(brNear(b.x,b.z)){sbFangFx(b.x,b.z,b.face,0,true);sbFangFx(b.x,b.z,b.face,1,true);sfx('sbStab')}if(!f||!(f.isMe||f.T)||!brUp(f)||Math.hypot(f.x-b.x,f.z-b.z)>3+(f.T?f.T.r:0)||f.isMe&&P.roll>0||f.rollT>0)return;
      const low=f.hp<f.max*SB_CFG.low;brStrike(b,f,brDmg(b,BR_DMG.sable.step*(1+(brBehind(b,f)?SB_CFG.behind:0))*(low?SB_CFG.lowMul:1)*(amb?1.35:1)),b.x,b.z,b.el);if(!b.isPeer&&brUp(f)&&(f.isMe||f.isBot))brStunned(f,SB_CFG.daze);if(!brUp(f))b.cdE=Math.min(b.cdE,.8)}},
  veil:{start(b){if(b.shown){sbPuff(b.x,b.z,12,1.1);sfx('sbVeil')}b.veil=SB_CFG.veil;b.openT=0}},
  ultsable:{start(b,a,f){const d=Math.min(SB_CFG.moonReach,Math.hypot(f.x-b.x,f.z-b.z));a.to=brPath2(b,a.face,d);a.from={x:b.x,z:b.z};a.n2=0;b.veil=0;brTele(a.to.x,a.to.z,0,Math.PI,SB_CFG.moonR,SB_ULT.cut);if(b.shown){sbMoonBehind({x:b.x,z:b.z},SB_ULT.cross+.06);sfx('sbUltRise')}},
    tick(b,a){const U=SB_ULT,{x,z}=a.to,near=brNear(x,z);b.face=a.face;
      if(!a.gone&&a.t>=U.cross){a.gone=true;if(near){sbPuff(b.x,b.z,14,1.2);sbMoonGround(x,z,U.burst-U.cross+.04);sfx('sbUltGone')}if(!b.net){b.x=x;b.z=z}}
      if(a.gone&&a.t<U.burst)for(const f of brPrey(b))if(Math.hypot(f.x-x,f.z-z)<SB_CFG.moonR&&!brInvul(f))f.kSlow=G.time+.2;
      while(a.n2<U.cuts&&a.t>=U.cut+a.n2*U.gap){if(near){sbCutFx(x,z,a.n2);sfx('sbCut')}a.n2++;brArea(b,x,z,SB_CFG.moonR-.3,brDmg(b,BR_DMG.sable.cut))}
      if(!a.back&&a.t>=U.back){a.back=true;if(near)sbPuff(x,z,10,1)}},
    hit(b,a){const{x,z}=a.to;if(brNear(x,z)){sbBurstFx(x,z);shake=Math.max(shake,.5);sfx('sbUltBurst')}brArea(b,x,z,SB_CFG.moonR,brDmg(b,BR_DMG.sable.burst))}},
};
/* ---- when a rival uses what ---- */
const BOT_AI={
  bram(b,f,d,see,hero){const C=BR_CDS.bram,ready=b.skillCD<=0&&see&&hero,press=b.hitBy&&G.time-b.hitT<1;
    if(b.ult>=1&&hero&&see&&d<7.5&&brCanSeize(f))brAct(b,'ult',f);
    else if(ready&&b.cdR<=0&&press&&d<4.6){b.cdR=C.R()+rnd(0,2);b.skillCD=1;brAct(b,'bulwark',f)}
    else if(ready&&b.cdE<=0&&d>2.6&&d<8){b.cdE=C.E()+rnd(0,1.5);b.skillCD=1;brAct(b,'charge',f)}
    else if(b.cd<=0&&d<2.8){b.cd=C.b;brAct(b,'maul',f)}},
  sable(b,f,d,see,hero){const C=BR_CDS.sable,ready=b.skillCD<=0&&hero;
    if(b.ult>=1&&hero&&see&&d<8)brAct(b,'ult',f);
    else if(ready&&b.cdR<=0&&!(b.veil>0)&&(d>4.5&&d<12||b.hp<b.max*.45)){b.cdR=C.R()+rnd(0,2);b.skillCD=.9;brAct(b,'veil',f)}
    else if(ready&&see&&b.cdE<=0&&(d>1.8||f.hp<f.max*SB_CFG.low)&&d<SB_CFG.reach-.3){b.cdE=C.E()+rnd(0,1.5);b.skillCD=1;brAct(b,'shadowstep',f)}
    else if(b.cd<=0&&d<2.35){b.cd=C.b;brAct(b,'fang',f)}}};

{const tick=brTickKits,clean=brKitsClean;
  brTickKits=function(dt){tick(dt);
    for(const b of BR.bots){if(b.veil>0){b.veil=Math.max(0,b.veil-dt)}if(b.grit>0&&(b.gritT-=dt)<=0)b.grit=0;if(b.dome&&!(b.act&&b.act.k==='bulwark')){b.dome.life=Math.min(b.dome.life,b.dome.t+.12);b.dome=null}}
    for(const q of BRK.fields){q.t+=dt;const on=q.t<BM_CFG.fieldDur&&!BR.over,R=q.r||BM_CFG.fieldR,L=on?brPrey(q.b).filter(f=>Math.hypot(f.x-q.x,f.z-q.z)<R&&!brInvul(f)):[];for(const f of L)f.kSlow=G.time+.25;if((q.tick-=dt)<=0&&on){q.tick=.7;for(const f of L)if(!(f.isMe&&P.roll>0)&&!(f.rollT>0))brStrike(q.b,f,brDmg(q.b,BR_DMG.bram.field),q.x,q.z,'gem')}}
    BRK.fields=BRK.fields.filter(q=>q.t<BM_CFG.fieldDur)};
  brKitsClean=function(){clean();BRK.fields=[];kitReset()}}
