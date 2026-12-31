'use strict';
/* ================= the forge: skills that grow =================
   Every hero owns three skills and two ultimates. You take two skills and one ultimate into a match, picked in the lobby (js/forge-ui.js).
   Each of the five has its own level, 1 to 10. Most levels are plain damage or a shorter wait; level 5 and level 10 change what the skill does.
   Levels are paid with what the monsters of the wilds drop (js/wilds.js). The third skill and the second ultimate (js/arts.js) have to be opened first.
   Fair play: rivals carry skill levels too, following your rank but never more than two above your own. With a friend everybody fights at level 5.
   Saved in SV.s.forge: lv {hero: {s1..u2}}, eq {hero: {a, b, u, f}}, bag, en {d, n}, wild {top, best}. */
const FG_MAX=10,FG_IDS=['s1','s2','s3','u1','u2'];
const FG_DMG=[1,1,1.06,1.12,1.12,1.18,1.25,1.32,1.32,1.4,1.5];
const FG_CD=[1,1,1,1,.9,.9,.9,.9,.8,.8,.8],FG_CDU=[1,1,.96,.92,.86,.86,.82,.78,.72,.68,.62]; /* U: skills that do no damage of their own only get faster */
const FG_PRE=[0,0,0,0,.15,.15,.15,.15,.3,.3,.3]; /* ultimates start a match this full */
/* three colours of the wilds, four heroes each: the same role eats the same dust */
const FG_COL={sword:'fire',koa:'fire',sable:'fire',vex:'fire',bram:'water',kiln:'water',support:'water',lumi:'water',bow:'nature',iris:'nature',veya:'nature',rook:'nature'};
const FG_MAT={fire:{name:'ember dust',c:['#ffe1d6','#ff9d7a','#f2553d','#a3202c','#5c0f24']},water:{name:'tide dust',c:['#e3f3ff','#9cd4ff','#3f9bf0','#1b56b8','#0e2c70']},nature:{name:'bloom dust',c:['#eaffdc','#a9f08c','#45c65a','#178246','#0a4530']},
  fireC:{name:'ember core',of:'fire'},waterC:{name:'tide core',of:'water'},natureC:{name:'bloom core',of:'nature'},crown:{name:'wild crown',c:['#fff6d6','#ffe08a','#f5c14e','#c98a1e','#7a4d06']}};
const fgAn=c=>(c==='fire'?'an ':'a ')+FG_MAT[c+'C'].name;
const FG_KEYS=['fire','water','nature','fireC','waterC','natureC','crown'];
/* what a level can add. s: what it says */
const FG_RIDE={
  leech:'gives you back a quarter of its damage as health',slow:'whoever it hits is slowed',burn:'whoever it hits burns',quake:'a second blast follows for 40% of the damage',
  exec:'hits 30% harder below a third of health',refund:'every hit takes a second off the wait',reset:'a knockout with it makes it ready again',
  guard:'using it shields you for 14',haste:'you run faster for 2 seconds after it',heal:'using it heals 8% of your health'};
const FG_CAST=new Set(['guard','haste','heal']);
/* [level 5, level 10] for the skills everybody already knows. 'form' = the second version from js/variants.js */
const FG_UP={
  sword:{s1:['form','leech'],s2:['quake','reset'],u1:['leech','reset']},bow:{s1:['exec','reset'],s2:['form','burn'],u1:['slow','exec']},
  support:{s1:['form','haste'],s2:['slow','guard'],u1:['haste','guard']},veya:{s1:['form','leech'],s2:['slow','refund'],u1:['haste','leech']},
  rook:{s1:['quake','refund'],s2:['form','haste'],u1:['guard','slow']},bram:{s1:['guard','quake'],s2:['form','haste'],u1:['slow','leech']},
  sable:{s1:['form','reset'],s2:['heal','guard'],u1:['leech','reset']},koa:{s1:['haste','guard'],s2:['form','slow'],u1:['slow','heal']},
  iris:{s1:['form','exec'],s2:['slow','reset'],u1:['burn','exec']},kiln:{s1:['form','guard'],s2:['burn','quake'],u1:['heal','guard']},
  vex:{s1:['refund','reset'],s2:['form','slow'],u1:['slow','exec']},lumi:{s1:['form','heal'],s2:['refund','leech'],u1:['guard','haste']}};
const FG_UTIL=new Set(['dive','flag','veil','bulwark','lantern']);
/* what the next level costs. dust of the hero's colour, cores of that colour, crowns */
const FG_COST=[null,[12,0,0],[18,0,0],[26,0,0],[36,1,0],[48,0,0],[62,1,0],[78,2,0],[96,3,0],[120,4,2]],FG_OPEN={s3:[30,1,0],u2:[60,2,1]};

const fgS=()=>SV.s.forge,fgOwn=id=>id!=='s3'&&id!=='u2';
const fgRaw=(cls,id)=>fgS().lv[cls]?.[id]??(fgOwn(id)?1:0);
const fgEven=()=>MP.on||!!MP.room;
/* the level that counts right now */
const fgLv=(cls,id)=>fgEven()?5:Math.max(1,fgRaw(cls,id));
const fgHas=(cls,id)=>fgRaw(cls,id)>0;
/* what the hero carries: two skills, one ultimate, and whether the changed version is on */
function fgEq(cls){
  const e=fgS().eq[cls]||{},ok=id=>FG_IDS.includes(id)&&fgHas(cls,id);let a=ok(e.a)&&e.a[0]==='s'?e.a:'s1',b=ok(e.b)&&e.b[0]==='s'?e.b:'s2';if(a===b){a='s1';b='s2'}
  return{a,b,u:ok(e.u)&&e.u[0]==='u'?e.u:'u1',f:e.f?1:0}}
const fgSetEq=(cls,o)=>{fgS().eq[cls]={...fgEq(cls),...o};persist()};
const fgVarId=cls=>'s'+(BASE_SLOTS[cls].indexOf(VARS[cls].slot)+1);
const fgForm=cls=>fgLv(cls,fgVarId(cls))>=5&&!!fgEq(cls).f;
const fgKey=(cls,id)=>id==='s1'?BASE_SLOTS[cls][0]:id==='s2'?BASE_SLOTS[cls][1]:id==='s3'?AR_OF[cls][0]:id==='u2'?AR_OF[cls][1]:'ult';
const fgIdOf=(cls,k)=>{const b=varBase(k),i=BASE_SLOTS[cls].indexOf(b);return i>=0?'s'+(i+1):AR_OF[cls][0]===b?'s3':AR_OF[cls][1]===b?'u2':'u1'};
/* which ultimate is loaded. The skill room can show one you do not own yet */
const FG={cur:'',curT:0,acd:{},pre:'',taken:new WeakMap()};
const fgUlt=cls=>typeof SKR!=='undefined'&&SKR.on?ART[SKR.k]?.ult?'u2':'u1':fgEq(cls).u;
function fgSlots(cls){
  if(typeof SKR!=='undefined'&&SKR.on){if(ART[SKR.k]&&!ART[SKR.k].ult)P.slots=[SKR.k,BASE_SLOTS[cls][1]];return}
  const e=fgEq(cls);P.slots=[fgKey(cls,e.a),fgKey(cls,e.b)]}

/* ---- the numbers in a fight ---- */
const fgKind=o=>o.kind==='nova'||o.ult||KA.ult?2:o.basic?0:ultOn()?2:1;
/* which of your five a hit belongs to: new skills say so themselves, the old ones are whatever you pressed last */
const fgHitId=(k,o)=>o.art?fgIdOf(G.cls,o.art):k===2?'u1':FG.cur&&P.slots.includes(FG.cur)?fgIdOf(G.cls,FG.cur):fgEq(G.cls).a;
const fgRides=(cls,id)=>{const l=fgLv(cls,id),u=FG_UP[cls][id];return u?u.filter((r,i)=>r!=='form'&&l>=(i?10:5)):[]};
function fgPow(e,k,o){if(!k)return 1;const id=fgHitId(k,o),r=fgRides(G.cls,id);return FG_DMG[fgLv(G.cls,id)]*(r.includes('exec')&&e.hp<e.max/3?1.3:1)}
/* monsters: in the wilds your skills hit them with the same numbers they have against heroes, so every hero hunts at the same speed */
const fgMob=(dmg,o,k)=>typeof WD!=='undefined'&&WD.on?(o.fix??Math.min(dmg*BR_T.me[G.cls][k],BR_T.cap[k]))*WD_CFG.you[k]:(o.fix!=null?o.fix*1.2:dmg*.8);
/* what the hit leaves behind */
function fgRide(e,n,o){
  if(o.echo||G.mode!=='royale'||!BR.on)return;const k=fgKind(o);if(!k)return;const id=fgHitId(k,o),r=fgRides(G.cls,id);if(!r.length)return;
  for(const q of r){
    if(q==='leech'){const h=n*.25;if(P.alive&&P.hp<P.max){P.hp=Math.min(P.max,P.hp+h);FG.sip=(FG.sip||0)+h;if(FG.sip>=4){popNum(P.x,2.9,P.z,'+'+Math.round(FG.sip),'heal');FG.sip=0}renderHp()}}
    else if(q==='slow'){if(G.time-(e.fgSlow||-9)>.4&&!e.isBox){e.fgSlow=G.time;brHuntPut(e,0,1.5,0)}}
    else if(q==='burn'){if(G.time-(e.fgBurn||-9)>.6&&!e.isBox){e.fgBurn=G.time;brHuntPut(e,BRH.burnDmg,0,0)}}
    else if(q==='refund'){if(G.time-(FG.refT||-9)>.12){FG.refT=G.time;const s=P.slots.find(s=>fgIdOf(G.cls,s)===id);if(s==='aegis')SOL.aegisCD=Math.max(0,SOL.aegisCD-1);else if(s&&P.acd[s]>0)P.acd[s]=Math.max(0,P.acd[s]-1)}}
    else if(q==='reset'){if(e.hp<=0&&(e.isBot||e.isGuardian)){if(id[0]==='u')P.charge=Math.min(1,P.charge+.5);else{const s=P.slots.find(s=>fgIdOf(G.cls,s)===id);if(s)P.acd[s]=0;if(s==='aegis')SOL.aegisCD=0}sfx('chime')}}
    else if(q==='quake'&&G.time-(FG.qkT||-9)>1){FG.qkT=G.time;fgQuake(e.x,e.z,n*.4,id)}}}
function fgQuake(x,z,n,id){
  let hit=false;kfx(new THREE.Group(),.6,t=>{if(hit||t<.45)return;hit=true;const c=arHex(G.cls);ringFx(x,z,c,.4,3,.4,.95);sfx('slam');shake=Math.max(shake,.16);
    for(const e of kNear({x,z},2.6))if(G.mode!=='royale'||brClear(x,z,e.x,e.z))hitEnemy(e,1,{x,z,kb:3,el:'gem',kind:'skill',fix:n/FG_DMG[fgLv(G.cls,id)],echo:1})})}
/* the moment a skill goes off */
function fgCast(id){
  for(const q of fgRides(G.cls,id)){if(!FG_CAST.has(q))continue;
    if(q==='guard'){P.guard=Math.min(60,(P.guard||0)+14);renderHp();brShell(BR.me,0x7fdcff,1.6,1.1,.35,.9)}
    else if(q==='haste'){BR.me.fgHaste=G.time+2;ringFx(P.x,P.z,0xfff0a8,.4,2,.35,.9)}
    else if(P.hp<P.max){P.hp=Math.min(P.max,P.hp+P.max*.08);popNum(P.x,2.9,P.z,'+'+Math.round(P.max*.08),'heal');renderHp()}}}
const fgHaste=()=>BR.me&&BR.me.fgHaste>G.time?1.3:1;
/* every frame: a wait that just started gets shorter with the skill's level */
function fgTick(){
  if(G.mode!=='royale'||!BR.on||G.title){FG.acd={};return}
  if(BR.live&&FG.pre===G.runId){FG.pre='';const p=FG_PRE[fgLv(G.cls,fgUlt(G.cls))];if(p&&!fgEven()&&!PRAC.on)P.charge=Math.max(P.charge,p)}
  for(const s of P.slots){const old=FG.acd[s]||0,now=s==='aegis'?SOL.aegisCD:P.acd[s]||0;
    if(now>old+.1){const id=fgIdOf(G.cls,s),l=fgLv(G.cls,id),m=(FG_UTIL.has(varBase(s))?FG_CDU:FG_CD)[l],v=now*m;if(s==='aegis')SOL.aegisCD=v;else{P.acd[s]=v;if(P.acdMax)P.acdMax[s]=v}FG.cur=s;FG.curT=G.time;fgCast(id);FG.acd[s]=v}
    else FG.acd[s]=now}
  const c=P.charge;if((FG.chg||0)>=1&&c<.5&&P.alive)fgCast(fgUlt(G.cls));FG.chg=c}

/* ---- rivals ---- */
const fgAvg=cls=>{const e=fgEq(cls);return Math.round((fgLv(cls,e.a)+fgLv(cls,e.b)+fgLv(cls,e.u))/3)};
function fgRivalLv(){if(fgEven())return 5;const me=fgAvg(G.cls);if(!brQuick()||PRAC.on)return me;return clamp(Math.round(1+8*(1-Math.sqrt(SV.s.rank.n/999))),1,Math.min(FG_MAX,me+2))}
const FG_BASIC=new Set(['swing','sweep','shot','spit','zap','maul','fang','hooks','basic','roll']);
const fgBot=b=>{const a=b.act;return b.flv>1&&a&&!FG_BASIC.has(a.k)&&!ART[a.k]&&(a.k==='ult'||fgSkillKeys.has(a.k))?FG_DMG[b.flv]:1};
const fgSkillKeys=new Set([...Object.values(BASE_SLOTS).flat(),'pull','rally']);

/* ---- dust, cores, crowns ---- */
const fgDay=()=>{const d=new Date();return`${d.getFullYear()}-${d.getMonth()+1}-${d.getDate()}`};
const FG_EN=6;
function fgEnergy(){const e=fgS().en,d=fgDay();if(e.d!==d){e.d=d;e.n=FG_EN;persist()}return e.n}
function fgSpendEn(n=1){if(fgEnergy()<n)return false;fgS().en.n-=n;persist();return true}
function fgGive(h){const b=fgS().bag;for(const k in h)b[k]=(b[k]||0)+Math.round(h[k])}
function fgPrice(cls,id){const l=fgRaw(cls,id),c=l?FG_COST[l]:FG_OPEN[id];if(!c)return null;const u=id[0]==='u'&&l?1.5:1,col=FG_COL[cls],o={};if(c[0])o[col]=Math.round(c[0]*u);if(c[1])o[col+'C']=c[1];if(c[2])o.crown=c[2];return o}
const fgCan=p=>!!p&&Object.entries(p).every(([k,n])=>(fgS().bag[k]||0)>=n);
function fgBuy(cls,id){
  const p=fgPrice(cls,id);if(!fgCan(p))return false;const b=fgS().bag;for(const k in p)b[k]-=p[k];
  const l=fgS().lv[cls]||(fgS().lv[cls]={});l[id]=fgRaw(cls,id)+1;if(l[id]===5&&id===fgVarId(cls))fgS().eq[cls]={...fgEq(cls),f:1};persist();return true}
/* what a level does, in words */
function fgSay(cls,id,l){
  const u=id[0]==='u',util=!u&&FG_UTIL.has(fgKey(cls,id));
  if(l===1)return u?'open this ultimate':'open this skill';
  if(l===5||l===10){const i=l===5?0:1;if(id==='s3'||id==='u2')return ART[fgKey(cls,id)].up[i];const r=FG_UP[cls][id][i];return r==='form'?`becomes ${VARS[cls].name}: ${VARS[cls].info}`:FG_RIDE[r]}
  const d=Math.round((FG_DMG[l]/FG_DMG[l-1]-1)*100);
  if(util)return`${Math.round((1-FG_CDU[l]/FG_CDU[l-1])*100)}% shorter wait`;
  if(l===4||l===8)return u?`starts every match ${l===4?15:30}% charged`:'10% shorter wait';
  return`${d}% more damage`}
/* second versions used to come from mastery 2: whoever had one keeps it */
function fgInit(){
  const f=fgS();if(f.moved)return;f.moved=1;for(const c in VARS)if(masLv(c)>=2){const id=fgVarId(c),v=SV.s.eq.var&&SV.s.eq.var[c];(f.lv[c]||(f.lv[c]={}))[id]=Math.max(5,fgRaw(c,id));f.eq[c]={a:'s1',b:'s2',u:'u1',f:v?1:0}}persist()}
function fgTest(){if(!TESTM)return;const f=fgS();for(const k of FG_KEYS)f.bag[k]=Math.max(f.bag[k]||0,9999);for(const c in VARS){const l=f.lv[c]||(f.lv[c]={});for(const id of FG_IDS)l[id]=Math.max(l[id]||0,5)}f.en={d:fgDay(),n:99};f.wild.top=Math.max(f.wild.top,9);persist()}
