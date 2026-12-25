'use strict';
/* ================= royale: ultimate charge and power-ups, one rule for you and the rivals =================
   Charge: damage you deal to heroes fills it (need = damage for a full bar), monsters give half, boxes nothing, the ultimate itself nothing.
   Power-ups: tier I to III get steeply stronger, and tier III adds a perk:
     shield  grows back when nobody hits you     damage  a knockout heals you
     speed   the roll recharges twice as fast    sight   nearby rivals show on the map */
const BR_NEED={sword:440,bow:400,support:300,veya:560,rook:540,bram:300,sable:440,koa:410,iris:430,kiln:370,vex:480,lumi:345},BR_PASSIVE=75,BR_KO_CHARGE=.1;
const BR_PERK={calm:5,regrow:.12,heal:.3,sense:22,zoom:[1,1.05,1.1,1.16]};
function brCharge(u,n){if(!u||BR.over||!Number.isFinite(n))return;
  if(u.isMe){if((G.cls==='veya'&&VY.garden>0)||(G.cls==='rook'&&RK.cages.length>0)||BM.fields.length>0)return;if(P.alive&&P.charge<1)P.charge=Math.min(1,P.charge+n)}
  else if(u.isBot){if((u.cls==='veya'&&u.garden>0)||(u.cls==='rook'&&BRK.cages.some(c=>c.b===u))||BRK.fields.some(q=>q.b===u))return;u.ult=Math.min(1,u.ult+n)}}
const brChargeHit=(u,f,dmg)=>{if(f.isBox||brUlting(u))return;brRiseHit(u,f,dmg);brCharge(u,dmg/(BR_NEED[u.cls]||520)*(f.isMe||f.isBot?1:.5))};
const brKnockout=u=>{if(!u||!u.gear)return;brCharge(u,BR_KO_CHARGE);if(u.gear.power<3||u.hp<=0)return;const n=Math.min(Math.round(u.max*BR_PERK.heal),Math.ceil(u.max-u.hp));if(n<=0)return;
  if(u.isMe)healPlayer(n);else{u.hp+=n;if(u.shown)popNum(u.x,3,u.z,'+'+n,'heal')}};

const brHex=(k,t)=>new THREE.Color(brCols(k,t)[2]).getHex(),brSparkM=[0,1,2,3].map(t=>TRAIL_M['br'+t]=new THREE.MeshBasicMaterial({color:['#ffd36b','#21d07a','#2a9cf0','#a24df5'][t],transparent:true,opacity:.95,depthWrite:false}));
const brShellG=new THREE.IcosahedronGeometry(1,1);
function brShell(u,col,r0,r1,life,op){const m=new THREE.Mesh(brShellG,new THREE.MeshBasicMaterial({color:col,wireframe:true,transparent:true,opacity:op,blending:THREE.AdditiveBlending,depthWrite:false}));m.position.set(u.x,1.25,u.z);m.rotation.y=rnd(0,6);m.scale.setScalar(r0);scene.add(m);fx.push({m,mat:m.material,t:0,life,r0,r1,op,kind:'ring'})}
/* a shield taking a hit, and a shield breaking */
function brShieldHit(u,left){if(!u.isMe&&!brNear(u.x,u.z))return;const c=0x7fdcff;
  if(left>0){if(G.time<(u.shellT||0))return;u.shellT=G.time+.12;brShell(u,c,1.25,1.45,.2,.75);return}
  brShell(u,c,1.3,2.5,.32,.95);ringFx(u.x,u.z,c,.4,2.6,.35,.95);sfx('brBreak');if(u.isMe)shake=Math.max(shake,.3);
  for(let i=0;i<9;i++){const a=i/9*Math.PI*2+rnd(-.2,.2),s=rnd(4,7);iceShard(u.x,rnd(.8,1.7),u.z,['#dff6ff','#4fb8f5'],rnd(.9,1.5),Math.sin(a)*s,rnd(2,5),Math.cos(a)*s,rnd(.4,.65))}}
/* picking one up: a burst in its colour, bigger with the tier */
function brPowerUp(u,k,t){if(!u.isMe&&!(u.shown&&brNear(u.x,u.z)))return;const n=BR_GEAR.includes(k)?t:2,c=brHex(k,t);
  ringFx(u.x,u.z,c,.4,2+n*.8,.45,.95);if(n>1)ringFx(u.x,u.z,0xfff3cf,.3,1.4+n*.6,.6,.8);brShell(u,c,.7,1.5+n*.25,.35,.8);
  for(let i=0;i<6+n*5;i++){const a=rnd(0,6.283),r=rnd(.3,1);trail(u.x+Math.sin(a)*r,rnd(.2,2.6),u.z+Math.cos(a)*r,'br'+(BR_GEAR.includes(k)?t:0),rnd(.35,.7),rnd(1,2+n*.3))}
  if(u.isMe){shake=Math.max(shake,.08*n);if(t===3&&BR_GEAR.includes(k))hs(.07)}}
/* every frame, for you and for each rival */
function brTickPower(u,dt){
  if(BR.hold<=0)brTickHunt(u,dt);
  if(BR.hold>0||BR.over||u.hp<=0)return;const g=u.gear;brCharge(u,dt/BR_PASSIVE);
  if(g.boots===3){if(u.isMe){if(P.rollCD>0)P.rollCD=Math.max(.001,P.rollCD-dt)}else u.rollCD-=dt}
  if(g.armor===3){const cap=BR_LOOT.armor.v[3],have=u.guard;if(have<cap&&G.time-(u.hitT||-9)>BR_PERK.calm){const v=Math.min(cap,have+cap*BR_PERK.regrow*dt);if(u.isMe){P.guard=v;renderHp()}else u.guard=v}}
  if(g.visor===3&&!u.isMe&&!u.foe&&!u.heard&&(u.senseT=(u.senseT||0)-dt)<=0){u.senseT=3;const f=brFoes(u).find(q=>Math.hypot(q.x-u.x,q.z-u.z)<BR_PERK.sense);if(f)u.heard={x:f.x+rnd(-2,2),z:f.z+rnd(-2,2),t:G.time}}
  if(!u.isMe&&!u.shown)return;
  const v=Math.hypot(u.vx,u.vz);
  if(g.boots&&v>3&&(u.dustT=(u.dustT||0)-dt)<=0){u.dustT=.075-.017*g.boots;trail(u.x-u.vx/v*.35+rnd(-.25,.25),rnd(.12,.5+.35*g.boots),u.z-u.vz/v*.35+rnd(-.25,.25),'br'+g.boots,.32+.09*g.boots,1.5+.5*g.boots)}
  const busy=u.isMe?P.atkT>=0||P.mv||SOL.action:u.act;
  if(g.power&&busy&&(u.emberT=(u.emberT||0)-dt)<=0){u.emberT=.06-.013*g.power;const a=u.face+rnd(-.7,.7),r=rnd(.7,1.5);trail(u.x+Math.sin(a)*r,rnd(.7,1.8),u.z+Math.cos(a)*r,'br'+g.power,.24+.07*g.power,1.4+.5*g.power)}}
/* hits land harder on the eye too */
{const h=brImpact;brImpact=function(e,big,ox,oz,by){const t=by&&by.gear?by.gear.power:0;h(e,big||t===3,ox,oz);if(t&&G.time>=(e.powT||0)){e.powT=G.time+.09;const c=brHex('power',t);ringFx(e.x,e.z,c,.4,1.5+t*.5,.3,.95);streakFx(e.x,1.2,e.z,rnd(-.4,.4),2+t*.7,{life:.26})}}}
