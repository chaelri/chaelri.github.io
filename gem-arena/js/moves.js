'use strict';
// xp + level-up upgrades
const UPS={dmg:['sharper gems','+20% damage'],speed:['quick hands','attacks 15% faster'],multi:['split arrow','+1 arrow per shot'],pierce:['piercing arrows','arrows pass through +1 enemy'],
  arc:['wide slash','sword reaches further and wider'],spin:['whirlwind','every 3rd swing spins all the way round',1],hp:['hardened core','+25 max HP, heal 25'],move:['light step','+12% move speed'],
  crit:['facet crit','+10% chance to crit for ×2'],status:['elemental mastery','burn hits harder, freeze in 2 hits, root lasts longer',0,0,0,1],magnet:['gem magnet','heal gems pull from further and drop more'],
  roll:['nimble','roll cooldown −30%'],nova:['nova core','hits charge your ultimate 40% faster (swordsman: prism step gets stronger)'],
  orbit:['prism orbit','gems circle you and cut what they touch (+1 gem per level)',3,1],bolt:['chain spark','every 2.5s a spark jumps between enemies (+2 jumps per level)',3,1],
  pulse:['frost pulse','a cold wave knocks back, hurts and slows enemies near you',3,1],meteor:['gem meteor','a big crystal crashes on the toughest enemy',3,1],
  turret:['crystal turret','drops a gold turret that shoots for 8 seconds',3,1],
  whirl:['shard whirl','sword skill: spin for 1.2s slicing everything around you',3,1,1],
  quake:['gem quake','sword skill: smash the ground, crystal spikes burst forward and stun',3,1,1],
  xslash:['x slash','sword skill: leap in and carve an X, two cuts then a burst',3,1,1,1],
  xmark:['x mark','sword skill: carve a giant X into the ground, spikes burst along it',3,1,1],triplex:['triple x','sword skill: three X slashes fly at the enemy',3,1,1],
  rush:['crescent rush','sword skill: three zig-zag dash slashes, then a spin',3,1,1],rising:['rising moon','sword skill: leap up with a rising slash that launches enemies',3,1,1],
  blink:['prism step','swordsman ultimate: blink behind up to 5 enemies and mark them; every mark shatters when you land back',3,1,1,1],gnova:['gem nova','sword skill: a ring of gem shards bursts out around you',3,1,1],cleave:['moon cleave','sword skill: overhead slam sends a crescent wave along the ground',3,1,1]};
Object.assign(UPS,{critd:['facet edge','crits hit 25% harder (crit chance is maxed)'],eagle:['eagle eye','see further and shoot from further away',3],
  fan:['arrow fan','bow skill: a wide fan of arrows bursts out',3,1,2],rain:['arrow rain','bow skill: arrows pour down on the enemy',3,1,2],
  snipe:['piercing shot','bow skill: one huge arrow pierces everything in a line',3,1,2],leap:['tumble shot','after a roll your next shot is a sure crit for double damage (+30% per level)',3]});
UPS.nova[1]='ultimate charges 25% faster';
for(const[k,c]of Object.entries({nova:3,roll:3,crit:10,speed:12,move:8,magnet:5,status:3,multi:6,pierce:5,arc:6}))UPS[k][2]=c;
const CLS_ONLY={arc:'sword',spin:'sword',multi:'bow',pierce:'bow',eagle:'bow',leap:'bow'};
const clsOf=k=>{const b=typeof varBase==='function'?varBase(k):k;return CLS_ONLY[b]||(UPS[b][4]===1?'sword':UPS[b][4]===2?'bow':null)};
function renderXp(){$('lvN').textContent=P.lv;$('lvB').style.setProperty('--x',P.xp/P.need);$('lvT').textContent='lv '+P.lv;$('xpT').textContent=`${P.xp} / ${P.need}`;$('xpFill').style.width=(P.xp/P.need*100)+'%'} // gold xp line under the HP bar
function gainXp(n){if(G.demo)return;const lv0=P.lv;P.xp+=n;while(P.xp>=P.need){P.xp-=P.need;P.lv++;P.need=Math.round(4+P.lv*2.2);G.pendingLv++}renderXp();
  
  if(P.lv>lv0){levelFx();applyEvolve(P.lv);if(!G.paused&&P.alive)setTimeout(openLevel,900)}}
// character evolves: crown at lv5, shoulder crystals at lv8, gold aura at lv12
const EVO={crown:null,spikes:null,aura:null};
let EVO_STYLE='spikes';{const q=new URLSearchParams(location.search).get('evo');try{EVO_STYLE=q||localStorage.getItem('gemArenaEvo')||'mix'}catch(e){}}
function applyEvolve(lv,quiet){const{neck}=hero.parts,goldE=gemMat('#FBBF24','#8a5a08',1.4),tip=gemGeo([[0,0],[.06,.04],[.07,.12],[0,.3]],5),St=EVO_STYLE,mk=(geo,m=goldE)=>{const o=new THREE.Mesh(geo,m);o.castShadow=true;return o};
  if(lv>=5&&!EVO.crown){const g=new THREE.Group();
    if(St==='halo'||St==='mix'){const h=mk(new THREE.TorusGeometry(.24,.028,8,32),new THREE.MeshBasicMaterial({color:0xffd56a}));h.rotation.x=Math.PI/2-.25;h.position.set(0,1.16,-.03);g.add(h);g.userData.bob=h}
    else if(St==='tiara'){for(const[x,y,r]of[[-.13,.84,.055],[0,.9,.085],[.13,.84,.055]]){const m=mk(new THREE.IcosahedronGeometry(r,0),r>.06?gemMat('#ff8fc0','#a3245c',1.5):goldE);m.position.set(x,y,.2);g.add(m)}const band=mk(new THREE.TorusGeometry(.2,.018,6,24,Math.PI*.8));band.rotation.set(-.35,0,Math.PI*.1);band.position.set(0,.8,.12);g.add(band)}
    else if(St==='petal'){for(let i=0;i<3;i++){const m=mk(new THREE.SphereGeometry(.09,10,8));m.scale.set(.8,1.7,.5);const a=(i-1)*.55;m.position.set(Math.sin(a)*.12,.98,-.1+Math.cos(a)*.02);m.rotation.set(-.35,0,-a*.9);g.add(m)}}
    else if(St==='glow'){g.userData.spark=1}
    else for(let i=0;i<5;i++){const a=i/5*Math.PI*2,m=mk(tip);m.position.set(Math.cos(a)*.26,.88,Math.sin(a)*.26);m.rotation.set(Math.sin(a)*.3,0,-Math.cos(a)*.3);g.add(m)}
    neck.add(g);EVO.crown=g;if(!quiet)evolveFx(St==='halo'||St==='mix'?'halo':St==='tiara'?'tiara':St==='petal'?'petal crown':St==='glow'?'gold glow':'crown')}
  if(lv>=8&&!EVO.spikes){const g=new THREE.Group();
    if(St==='tiara'||St==='mix'){for(const sx of[-1,1]){const m=mk(new THREE.IcosahedronGeometry(.16,1));m.scale.set(1,.6,1);m.position.set(sx*.55,.98,0);m.rotation.z=-sx*.3;g.add(m)}}
    else if(St==='halo'||St==='glow'){for(const sx of[-1,1]){const m=mk(new THREE.IcosahedronGeometry(.1,1));m.position.set(sx*.55,.98,0);g.add(m)}}
    else if(St==='petal'){for(const sx of[-1,1])for(const k of[0,1]){const m=mk(new THREE.SphereGeometry(.08,10,8));m.scale.set(.7,1.6,.5);m.position.set(sx*(.52+.08*k),.98+.04*k,-.04*k);m.rotation.z=-sx*(.7+.4*k);g.add(m)}}
    else{const big=gemGeo([[0,0],[.1,.06],[.12,.2],[0,.55]],5);for(const sx of[-1,1])for(const[dx,dy,rz]of[[.62,.98,.5],[.5,1.02,.25]]){const m=mk(big);m.position.set(sx*dx,dy,0);m.rotation.z=-sx*rz;g.add(m)}}
    hero.parts.spine.add(g);EVO.spikes=g;if(!quiet)evolveFx('shoulder gems')}
  if(lv>=12&&!EVO.aura){const m=new THREE.Mesh(new THREE.RingGeometry(.95,1.2,St==='spikes'?6:48),new THREE.MeshBasicMaterial({color:0xf5c76b,transparent:true,opacity:St==='spikes'?.7:.5,blending:THREE.AdditiveBlending,depthWrite:false}));m.rotation.x=-Math.PI/2;m.position.y=.05;hero.g.add(m);EVO.aura=m;if(!quiet)evolveFx('gold aura')}
  if(lv<5&&EVO.crown){EVO.crown.parent.remove(EVO.crown);EVO.crown=null}if(lv<8&&EVO.spikes){EVO.spikes.parent.remove(EVO.spikes);EVO.spikes=null}if(lv<12&&EVO.aura){hero.g.remove(EVO.aura);EVO.aura=null}}
function evoTick(t){const c=EVO.crown;if(!c)return;if(c.userData.bob)c.userData.bob.position.y=1.16+Math.sin(t*2.2)*.03;if(c.userData.spark&&Math.random()<.04){const h=new THREE.Vector3(rnd(-.3,.3),rnd(.7,1.2),rnd(-.3,.3));hero.parts.neck.localToWorld(h);trail(h.x,h.y,h.z,'gold',.6,.45)}}
function evolveFx(what){setTimeout(()=>{streak('evolved');popNum(P.x,3.4,P.z,what,'dot','#f5c76b')},500);ringFx(P.x,P.z,0xf5c76b,.4,6,.7,.9);for(let i=0;i<24;i++)trail(P.x+rnd(-1,1),rnd(.3,3),P.z+rnd(-1,1),'fire',.6,1.4)}
function levelFx(){ // the moment: gold burst on the hero, big title, chime, the lv label pops
  ringFx(P.x,P.z,0xf5c76b,.4,5,.6,.95);ringFx(P.x,P.z,0xffffff,.3,3.2,.4,.7);setTimeout(()=>ringFx(P.x,P.z,0xf5c76b,.3,3.5,.5,.8),120);
  for(let i=0;i<18;i++){const a=i/18*Math.PI*2;ember(P.x+Math.cos(a)*1.2,rnd(.3,2),P.z+Math.sin(a)*1.2)}
  const t=$('toast');t.innerHTML=`level <b style="color:var(--gold)">up</b>`;t.getAnimations().forEach(a=>a.cancel());
  t.animate([{opacity:0,transform:'scale(.6)'},{opacity:1,transform:'scale(1.12)',offset:.18},{opacity:1,transform:'scale(1)',offset:.3},{opacity:1,offset:.75},{opacity:0}],{duration:1300,easing:'ease-out'});
  $('lvB').animate([{transform:'scale(1)',boxShadow:'0 0 0 rgba(245,199,107,0)'},{transform:'scale(1.35)',boxShadow:'0 0 28px rgba(245,199,107,.9)'},{transform:'scale(1)',boxShadow:'0 0 0 rgba(245,199,107,0)'}],{duration:600,easing:'cubic-bezier(.2,.8,.2,1.4)'});
  $('hud').animate([{boxShadow:'0 0 0 rgba(245,199,107,0)'},{boxShadow:'0 0 32px rgba(245,199,107,.8)'},{boxShadow:'0 8px 24px rgba(0,0,0,.35)'}],{duration:900});
  hs(.08);sfx('levelUp')}
function openLevel(){if(G.paused||G.pendingLv<=0||!P.alive)return;if(P.tallyOn||G.bossCine||G.starCine||performance.now()-(G.tallyAt||0)<1300){setTimeout(openLevel,250);return} /* let the skill total (and boss-kill camera) play before the level-up card pauses the game */G.paused=true;keys.clear();joy.x=joy.y=0;
  const pool=Object.keys(UPS).filter(k=>!UPS[k][5]&&!(UPS[k][2]&&U[k]>=UPS[k][2])&&(!clsOf(k)||clsOf(k)===G.cls)&&(k!=='critd'||U.crit>=10)),pick=[];{const sk=pool.filter(k=>UPS[k][3]);if(sk.length&&Math.random()<.75){const k=sk[Math.floor(Math.random()*sk.length)];pick.push(k);pool.splice(pool.indexOf(k),1)}}while(pick.length<3&&pool.length)pick.push(pool.splice(Math.floor(Math.random()*pool.length),1)[0]);
  $('lvH').innerHTML=`level <b>${P.lv}</b>`;$('cards').innerHTML=pick.map((k,i)=>`<button class="card2${UPS[k][3]?' skill':''}" data-u="${k}"><kbd>${i+1}</kbd><b>${UPS[k][0]}</b><span>${UPS[k][1]}</span>${UPS[k][4]?`<i>${U[k]?'skill lv '+(U[k]+1):P.slots.length<SLOTS?(PHONE.matches?'new skill':'new skill · press '+KEYS[P.slots.length]):(PHONE.matches?'new skill · equip it in stats':'new skill · equip it in stats (tab)')}</i>`:UPS[k][3]?`<i>${U[k]?'skill lv '+(U[k]+1):'new skill'}</i>`:U[k]?`<i>owned ×${U[k]}</i>`:''}</button>`).join('');
  $('lvl').style.display='grid';G.lvOpen=1;[...$('cards').children].forEach((c,i)=>c.animate([{opacity:0,transform:'translateY(24px)'},{opacity:1,transform:'none'}],{duration:300,delay:i*70,fill:'backwards',easing:'cubic-bezier(.2,.8,.2,1)'}))}
function choose(k){U[k]++;if(UPS[k][4]){const c=clsOf(k);if(typeof TEAM!=='undefined'&&TEAM.enabled&&TEAM.slots[c]&&!TEAM.slots[c].includes(k)&&TEAM.slots[c].length<SLOTS)TEAM.slots[c].push(k);if(c===P.weapon&&!solActive()&&!P.slots.includes(k)&&P.slots.length<SLOTS){P.slots.push(k);renderActs()}}if(k==='hp'){P.max+=25;P.hp=Math.min(P.max,P.hp+25);hpGhost=Math.min(hpGhost,P.hp);renderHp()}G.pendingLv--;$('lvl').style.display='none';G.lvOpen=0;G.paused=false;if(G.pendingLv>0)setTimeout(openLevel,200)}
$('cards').onclick=e=>{const b=e.target.closest('.card2');if(b)choose(b.dataset.u)};
// gem nova: charged by damage, big elemental blast, clears enemy bullets
// ===== active sword skills (E / R / C in the order learned) =====
function shootArrow(ang,tgt,dmg,pierce,big){bow.updateWorldMatrix(true,false);bow.getWorldPosition(v3);const m=new THREE.Mesh(arrowG,ARROW_M[P.el]);m.position.set(v3.x,1,v3.z);if(big)m.scale.setScalar(2.6);scene.add(m);arrowOL(m);
  const sp=big?40:26;arrows.push({m,x:P.x,z:P.z,vx:Math.sin(ang)*sp,vz:Math.cos(ang)*sp,tgt,t:0,bonus:1,el:P.el,pierce,hit:new Set(),dmg,big,skill:true})}
function bowSkill(k){const tg=P.tgt&&P.tgt.state!=='dead'?P.tgt:null,base=tg?Math.atan2(tg.x-P.x,tg.z-P.z):P.face,l=U[k];P.face=base;P.atkT=.27;P.fired=true;P.atkTgt=tg;P.p0=poseRead();
  if(k==='fan'){const n=10+4*l;for(let i=0;i<n;i++)shootArrow(base+(i/(n-1)-.5)*2.2,null,34+10*l,1);sfx('bow');shake=Math.max(shake,.12)}
  if(k==='rain'){const cx=tg?tg.x:P.x+Math.sin(base)*6,cz=tg?tg.z:P.z+Math.cos(base)*6,R2=2.6+.4*l;ringFx(cx,cz,EL[P.el].hex,R2,R2,.9,.6);
    for(let i=0,n=14+5*l;i<n;i++){const a=rnd(0,6.28),d=Math.sqrt(Math.random())*R2,x=clamp(cx+Math.sin(a)*d,-ARENA+.5,ARENA-.5),z=clamp(cz+Math.cos(a)*d,-ARENA+.5,ARENA-.5),m=new THREE.Mesh(arrowG,ARROW_M[P.el]);m.rotation.x=Math.PI/2;m.scale.setScalar(1.4);m.position.set(x,14+i*1.6,z);scene.add(m);falls.push({m,x,z,y:14+i*1.6,el:P.el,r:1.3,dmg:26+8*l,kind2:'skill'})}sfx('bow')}
  if(k==='snipe'){shootArrow(base,null,150+60*l,99,true);sfx('bow');sfx('swing');shake=Math.max(shake,.25);ringFx(P.x,P.z,0xffffff,.3,2,.25,.8)}
  if(k==='leap'){P.rdx=-Math.sin(base);P.rdz=-Math.cos(base);P.roll=.34;P.rsp=Math.max(14,moveSP()*1.9);P.inv=Math.max(P.inv,.45);P.leapShot=.2;P.leapAng=base;sfx('roll')}}
const ACI={fan:'<path d="M12 20L4 7M12 20V4M12 20l8-13"/>',rain:'<path d="M6 4v9M12 4v12M18 4v9M4 20h16"/>',snipe:'<path d="M3 12h15M14 8l4 4-4 4M3 9v6"/>',leap:'<path d="M18 18C12 18 8 14 8 8M8 8l-3 3M8 8l3 3"/>',xmark:'<path d="M4 4l16 16M20 4L4 20"/><path d="M3 21h18"/>',triplex:'<path d="M0.1 7.67L2.51 13.34L7.9 16.33L5.49 10.66ZM7.9 7.67L2.51 10.66L0.1 16.33L5.49 13.34ZM8.1 7.67L10.51 13.34L15.9 16.33L13.49 10.66ZM15.9 7.67L10.51 10.66L8.1 16.33L13.49 13.34ZM16.1 7.67L18.51 13.34L23.9 16.33L21.49 10.66ZM23.9 7.67L18.51 10.66L16.1 16.33L21.49 13.34Z" fill="currentColor" stroke="none"/>',rush:'<path d="M4 18l5-6 4 4 7-10"/>',rising:'<path d="M12 20V4M6 10l6-6 6 6"/>',gnova:'<circle cx="12" cy="12" r="3"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M6 6l2 2M16 16l2 2M6 18l2-2M16 8l2-2"/>',blink:'<circle cx="6" cy="12" r="2"/><circle cx="18" cy="12" r="2"/><path d="M9 12h6" stroke-dasharray="2 2"/>',cleave:'<path d="M4 20c4-12 12-12 16 0"/><path d="M12 4v6"/>',xslash:'<path d="M5 5l14 14M19 5L5 19"/>',dashs:'<path d="M4 12h12M12 6l6 6-6 6M3 8h4M3 16h4"/>',whirl:'<path d="M12 4a8 8 0 1 1-8 8"/><path d="M4 12L2 9M4 12l3-2"/><circle cx="12" cy="12" r="2"/>',quake:'<path d="M3 20h18M6 20l2-8 2 8M11 20l2-12 2 12M16 20l2-6 2 6"/>'};
const ACD={fan:l=>6-(l-1),rain:l=>7-(l-1),snipe:l=>5-.5*(l-1),leap:l=>6-(l-1),xmark:l=>7-(l-1),triplex:l=>7-(l-1),rush:l=>6-(l-1),rising:l=>6-(l-1),blink:l=>8-(l-1),gnova:l=>9-(l-1),cleave:l=>7-(l-1),xslash:l=>7-(l-1),dashs:l=>6-(l-1),whirl:l=>8-1.5*(l-1),quake:l=>7-(l-1)},quakeG=gemGeo([[0,0],[.35,.1],[.4,.8],[.22,1.4],[0,1.9]],5);
const STAT_I={_:'<path d="M12 3l7 9-7 9-7-9z"/>',dmg:'<path d="M12 3l7 9-7 9-7-9z"/><path d="M5 12h14"/>',speed:'<path d="M13 3L5 14h6l-1 7 8-11h-6z"/>',hp:'<path d="M12 20s-7-4.5-7-10a4 4 0 0 1 7-2.5A4 4 0 0 1 19 10c0 5.5-7 10-7 10z"/>',move:'<path d="M4 16c4 0 6-8 10-8s4 4 6 4M4 20h16"/>',crit:'<path d="M12 3v6M12 15v6M3 12h6M15 12h6"/>',critd:'<path d="M12 3v6M12 15v6M3 12h6M15 12h6M7 7l2 2M15 15l2 2"/>',status:'<path d="M12 3c3 4 5 6 5 10a5 5 0 0 1-10 0c0-4 2-6 5-10z"/>',magnet:'<path d="M6 4v8a6 6 0 0 0 12 0V4M6 8h4M14 8h4"/>',roll:'<path d="M20 12a8 8 0 1 1-3-6.2M20 4v5h-5"/>',nova:'<circle cx="12" cy="12" r="3"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M6 6l2 2M16 16l2 2M6 18l2-2M16 8l2-2"/>',multi:'<path d="M4 12h14M14 8l4 4-4 4M4 7l10-3M4 17l10 3"/>',pierce:'<path d="M3 12h18M17 8l4 4-4 4M9 7v10"/>',arc:'<path d="M4 18C6 9 12 5 20 5"/>',spin:'<path d="M12 4a8 8 0 1 1-8 8M12 8a4 4 0 1 1-4 4"/>',eagle:'<circle cx="12" cy="12" r="3"/><path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/>'};
const GEM_SVG='<svg class="gem" viewBox="0 0 58 58" aria-hidden="true"><polygon class="c1" points="17.9,2.2 29.0,2.2 34.5,15.6 23.5,15.6"/><polygon class="c2" points="29.0,2.2 40.1,2.2 34.5,15.6"/><polygon class="c3" points="40.1,2.2 47.9,10.1 42.4,23.5 34.5,15.6"/><polygon class="c4" points="47.9,10.1 55.8,17.9 42.4,23.5"/><polygon class="c4" points="55.8,17.9 55.8,29.0 42.4,34.5 42.4,23.5"/><polygon class="c5" points="55.8,29.0 55.8,40.1 42.4,34.5"/><polygon class="c5" points="55.8,40.1 47.9,47.9 34.5,42.4 42.4,34.5"/><polygon class="c5" points="47.9,47.9 40.1,55.8 34.5,42.4"/><polygon class="c4" points="40.1,55.8 29.0,55.8 23.5,42.4 34.5,42.4"/><polygon class="c4" points="29.0,55.8 17.9,55.8 23.5,42.4"/><polygon class="c3" points="17.9,55.8 10.1,47.9 15.6,34.5 23.5,42.4"/><polygon class="c2" points="10.1,47.9 2.2,40.1 15.6,34.5"/><polygon class="c1" points="2.2,40.1 2.2,29.0 15.6,23.5 15.6,34.5"/><polygon class="c1" points="2.2,29.0 2.2,17.9 15.6,23.5"/><polygon class="c1" points="2.2,17.9 10.1,10.1 23.5,15.6 15.6,23.5"/><polygon class="c1" points="10.1,10.1 17.9,2.2 23.5,15.6"/><polygon class="t" points="23.5,15.6 34.5,15.6 42.4,23.5 42.4,34.5 34.5,42.4 23.5,42.4 15.6,34.5 15.6,23.5"/><polygon class="hi" points="15.6,34.5 15.6,23.5 26.0,26.0"/><rect class="veil" x="0" y="0" width="58"/></svg>';
function renderActs(){const el=$('acts');if(!el)return;el.innerHTML=P.slots.map((k,i)=>`<button class="rb act" data-k="${k}" aria-label="${skName(k)}" title="${skName(k)}">${GEM_SVG}<kbd>${KEYS[i]}</kbd><svg viewBox="0 0 24 24">${skIcon(k)}</svg></button>`).join('')}
$('acts').addEventListener('pointerdown',e=>{const b=e.target.closest('.act');if(b){e.preventDefault();castActive(b.dataset.k)}});
// a skill pressed while another is still playing waits for it to finish instead of cancelling it
const skBusy=()=>!!(P.mv||P.xT>0||P.whirlT>0||P.quakeT>0||P.dashT>0||P.stormT>1.2||(G.starCine&&G.starCine.t<1.25)||P.spinT>0);
function castActive(k){if(heroLocked()||!P.alive||G.paused||P.roll>0)return;const b=typeof varBase==='function'?varBase(k):k,vr=typeof isVarKey==='function'&&isVarKey(k);if(clsOf(b)==='support'){supportCast(k);return}if(clsOf(b)==='veya'){veyaCast(k);return}if(clsOf(b)==='rook'){rookCast(k);return}if(KIT[clsOf(b)]){if(kitOn()===KIT[clsOf(b)])kitOn().cast(k);return}if(clsOf(b)!==P.weapon)return;if((P.acd[k]||0)>0)return;if(skBusy()){P.qk=k;return}tallyStart();
  P.acd[k]=ACD[b](U[b]||U[k]||1)*CDM();P.acdMax=P.acdMax||{};P.acdMax[k]=P.acd[k];P.atkT=-1;P.p0=poseRead();
  if(b==='dashs'){const tg=P.tgt;let dx,dz;if(tg){dx=tg.x-P.x;dz=tg.z-P.z}else{dx=Math.sin(P.face);dz=Math.cos(P.face)}const L=Math.hypot(dx,dz)||1;P.ddx=dx/L;P.ddz=dz/L;P.dashT=.35;P.inv=Math.max(P.inv,.43);P.dHit=new Set();sfx('roll');sfx('swing')}
  if(b==='whirl'){P.whirlT=1.2;P.whirlVar=vr||(!P.slots.includes('whirl+')&&skv(P,'sword'));P.wtick=0;P.wfx=0;P.wsnd=0;P.wa=0}
  if(b==='quake'){P.quakeT=.4;P.quakeFired=false;sfx('rumble')}
  if(b==='gnova'){const lv=U.gnova||1;novaWave(P.el,(5.5+.8*(lv-1))*(WEAP.sword.reach+.5*U.arc)/WEAP.sword.reach,80+40*lv);shake=Math.max(shake,.4);hs(.1);sfx('nova');return}
  if(clsOf(b)==='bow'){bowSkill(b);return}
  if(MOVES[b]){startMove(b);return}
  if(b==='xslash'){const tg=P.tgt;let dx,dz;if(tg){dx=tg.x-P.x;dz=tg.z-P.z}else{dx=Math.sin(P.face);dz=Math.cos(P.face)}const L=Math.hypot(dx,dz)||1;P.xdx=dx/L;P.xdz=dz/L;P.xT=.7;P.x1=P.x2=P.x3=false;P.inv=Math.max(P.inv,.5);sfx('roll')}}
// ===== body mechanics: every sword move is a full-body keyframe timeline =====
// Swings follow a real swordsman: load (knees bend, shoulders coil away), the hips fire first, the shoulders follow, the arm whips through last,
// follow-through past the target, then settle. The off arm counterbalances, the feet step into the cut, jumps crouch first and land soft.
// Keys only list what changes; the rest carries over. Ease into a key: s smooth, i snap (strikes, falls), o ease out (launches, follow-through).
// Joints: a* sword arm (+az = out to the sword side), e* sword elbow, b*/f* off arm/elbow (+bz = across the chest), s* spine (+sx lean in, +sy sword shoulder back),
// wx/wz wrist (sword roll), hy hip turn, hd hip drop, l0/l1 legs (- = forward), k0/k1 knees, w stance width, y jump height, ry extra body turn.
const GUARD={wx:0,wz:0,ax:-.55,az:.25,ex:-.7,bx:0,bz:-.1,fx:-.12,sx:0,sy:0,sz:0,hy:0,hd:0,l0:0,l1:0,k0:0,k1:0,w:0,y:0,ry:0};
const XF={st:'idle',from:null,t:0,d:0,shown:null,fs:undefined},EZ={s:ease,o:easeOut,i:k=>k*k,l:k=>k},HIPY=hips.position.y,wrapA=a=>Math.atan2(Math.sin(a),Math.cos(a));
function TL(keys){let c={...GUARD};return keys.map(([t,p,e])=>{c={...c,...p};return{t,p:c,e:e||'s'}})}
function samp(T,t,S){if(t<=T[0].t)return S||T[0].p;for(let i=1;i<T.length;i++){const b=T[i];if(t<b.t){const a=i===1&&S?S:T[i-1].p,k=EZ[b.e]((t-T[i-1].t)/(b.t-T[i-1].t)),o={};for(const j in b.p)o[j]=a[j]+(b.p[j]-a[j])*k;return o}}return T[T.length-1].p}
function poseRead(){return{wx:sword.rotation.x,wz:sword.rotation.z,ax:armR.rotation.x,az:armR.rotation.z,ex:elR.rotation.x,bx:armL.rotation.x,bz:armL.rotation.z,fx:elL.rotation.x,sx:spine.rotation.x,sy:spine.rotation.y,sz:spine.rotation.z,
  hy:hips.rotation.y,hd:HIPY-hips.position.y,l0:legs[0].rotation.x,l1:legs[1].rotation.x,k0:knees[0].rotation.x,k1:knees[1].rotation.x,w:legs[1].rotation.z,y:air.position.y,ry:0}}
function poseOn(p,blend){sword.rotation.set(p.wx,0,p.wz);armR.rotation.set(p.ax,0,p.az);elR.rotation.set(p.ex,0,0);armL.rotation.set(p.bx,0,p.bz);elL.rotation.set(p.fx,0,0);
  spine.rotation.set(p.sx,p.sy,p.sz);hips.rotation.set(0,p.hy,0);hips.position.y=HIPY-p.hd;
  legs[0].rotation.set(p.l0,-p.hy*.8,-p.w);legs[1].rotation.set(p.l1,-p.hy*.8,p.w);knees[0].rotation.x=p.k0;knees[1].rotation.x=p.k1;
  neck.rotation.set(-p.sx*.5,-(p.sy+p.hy)*.6,0);air.position.y=p.y;hero.g.rotation.y=P.face+p.ry;if(!blend){P.lastPose={...p};P.poseAge=0}}
const CUT={fhHi:{wx:0,wz:0,ax:-2.4,az:.9,ex:-.6,sy:.9,hy:.3},fhLo:{wx:1.1,wz:-.4,ax:-.6,az:-.8,ex:-.1,sy:-.55,hy:-.35}, // forehand: blade up behind the sword shoulder, then low across the body
  bhHi:{wx:0,wz:0,ax:-2,az:-.6,ex:-.6,sy:-1,hy:-.4},bhLo:{wx:1.1,wz:.4,ax:-.5,az:.95,ex:-.1,sy:.5,hy:.3},             // backhand: up over the off shoulder, then low out on the sword side
  over:{wx:0,wz:0,ax:-2.9,az:.15,ex:-.8,bx:-2.8,bz:.45,fx:-.8},slam:{wx:1,wz:0,ax:-.5,az:.1,ex:0,bx:-.6,bz:.4,fx:0}, // two hands overhead, then driven down
  low:{wx:2.8,wz:.3,ax:.6,az:.5,ex:-.3}};                                                             // blade trailing low behind
const crouch=(d,k)=>({hd:d,k0:k,k1:k*.8,l0:-.45*k,l1:.2*k}),TAU=Math.PI*2;
const SK_T={
  basic:TL([[0,{}],[.11,{ax:-2.4,az:.9,ex:-.6,sy:.85,hy:.3,sx:-.05,hd:.05,k0:.35,k1:.35,l0:-.15,l1:.15,bx:-1,bz:-.35,fx:-.5}],
    [.17,{wx:.5,wz:-1,ax:-.9,az:-.75,ex:-.15,sy:-.5,hy:-.35,sx:.22,hd:.1,k0:.55,k1:.2,l0:-.5,l1:.3,bx:.45,bz:-.45,fx:-.9},'i'],[.26,{wx:.5,wz:-1.2,ax:-.6,az:-1,sy:-.65,hy:-.42,sx:.26},'o'],[.4,GUARD]]),
  // second swing of the combo: backhand - wind up across the body on the left, cut out to the right
  basic2:TL([[0,{}],[.11,{ax:-1.9,az:-1.05,ex:-1.4,sy:-.8,hy:-.3,sx:-.05,hd:.05,k0:.35,k1:.35,l0:.15,l1:-.15,bx:-.6,bz:.4,fx:-.9,wx:.3,wz:.6}],
    [.17,{wx:.5,wz:1,ax:-1,az:1.15,ex:-.1,sy:.55,hy:.35,sx:.22,hd:.1,k0:.2,k1:.55,l0:.3,l1:-.5,bx:.3,bz:.5,fx:-.9},'i'],[.26,{wx:.5,wz:1.2,ax:-.7,az:1.35,sy:.7,hy:.42,sx:.26},'o'],[.4,GUARD]]),
  spin:TL([[0,{}],[.06,{wx:1.8,wz:1,ax:-1.4,az:1.45,ex:-.1,sy:.2,hy:0,bx:-1.2,bz:.9,fx:-1.5,hd:.2,k0:.6,k1:.6,w:.25,l0:0,l1:0,sx:.1,ry:.5}],[.3,{ry:TAU,sz:-.15},'o'],[.35,{sz:0}]]),
  xslash:TL([[0,{}],[.08,{...crouch(.22,1),sx:.35,ax:-2,az:.6,ex:-.4,bx:-.6,bz:-.4,sy:.3}],[.16,{...CUT.fhHi,y:.8,hd:0,k0:.9,k1:.4,l0:-.6,l1:.2,sx:.1},'o'],
    [.23,{...CUT.fhLo,sx:.35,y:.95,k0:1.2,k1:1.2,l0:-.7,l1:-.7},'i'],[.32,{...CUT.bhHi,sx:.1,y:.85}],[.42,{...CUT.bhLo,sx:.4,y:.5},'i'],
    [.5,{y:0,hd:.32,k0:1.3,k1:1.1,l0:-.6,l1:.3,sx:.55,wx:1.1,ax:-.3,az:1.1,sy:.3,bx:-.4,bz:-.9,w:.2},'i'],[.58,{}],[.7,{...GUARD}]]),
  dash:TL([[0,{}],[.07,{...crouch(.25,.9),l1:.5,sx:.5,...CUT.low,bx:-1.2,bz:-.2,sy:.6}],
    [.12,{wx:1.3,wz:-.9,ax:-1.55,az:0,ex:0,sx:.55,sy:-.2,hy:-.2,l0:-.8,l1:.7,k0:.5,k1:0,hd:.1,bx:.6,bz:-.4},'i'],[.3,{}],[.35,{sx:.3,hd:.22,k0:.8,l0:-.5,l1:.4,ax:-1.2,wx:.9},'o']]),
  whirl:TL([[0,{}],[.12,{hd:.25,k0:.7,k1:.7,w:.3,l0:-.2,l1:.2,wx:2,wz:-.6,ax:-1.45,az:1.45,ex:-.1,bx:-1.4,bz:.9,fx:-1.6,sz:-.15,sx:.1}],[1.05,{}],[1.2,{hd:.1,k0:.3,k1:.3,w:.1,sz:0,wx:.4,ax:-.9,az:.8}]]),
  quake:TL([[0,{}],[.14,{...CUT.over,sx:-.35,hd:0,l0:-.3,k0:.2,y:.15}],[.2,{...CUT.slam,sx:.7,hd:.35,k0:1.2,k1:.9,l0:-.7,l1:.3,y:0},'i'],[.4,{}]])};
const MV_T={
  xmark:TL([[0,{}],[.12,{...crouch(.28,1.1),sx:.45,...CUT.low,bx:.3,sy:.3}],[.2,{hd:0,k0:.3,k1:.1,l0:-.2,l1:.3,sx:-.1,y:1.2,...CUT.fhHi},'o'],
    [.27,{...CUT.fhLo,sx:.3,y:1.75,k0:1.1,k1:1.1,l0:-.8,l1:-.8},'i'],[.34,{...CUT.bhHi,sx:.05,y:1.9}],[.41,{...CUT.bhLo,sx:.35,y:1.75},'i'],
    [.47,{...CUT.over,ex:-.2,fx:-.2,sy:0,sx:-.2,y:1.3,k0:.6,k1:.6,l0:-.3,l1:-.3}],[.54,{...CUT.slam,wx:1.8,wz:.5,ax:-.9,bx:-.9,sx:.7,y:0,hd:.35,k0:1.4,k1:1,l0:-.7,l1:.2},'i'],[.76,{}],[1,{...GUARD}]]),
  triplex:TL([[0,{}],...[0,1,2].flatMap(i=>{const b=i*.34;return[[b+.06,{...CUT.fhHi,y:.35,k0:.8,k1:.8,l0:-.4,l1:-.1,sx:.1,bx:-.8,bz:-.3,hd:0},'o'],[b+.12,{...CUT.fhLo,sx:.3,y:.55},'i'],
    [b+.18,{...CUT.bhHi,y:.5,sx:.1}],[b+.26,{...CUT.bhLo,sx:.35,y:.25},'i'],[b+.32,{y:0,hd:.2,k0:.8,k1:.6,l0:-.4,l1:.2},'i']]}),[1.08,{...GUARD}]]),
  rush:TL([[0,{}],...[0,1,2].flatMap(i=>{const a=.05+i*.24,fh=i%2===0;return[[a+.03,{sx:.55,hd:.12,k0:.5,k1:.3,l0:-.75,l1:.6,bx:-.7,bz:-.2,sy:fh?.6:-.6,wx:.2,wz:0,ax:.5,az:fh?.6:-.5,ex:-.3,hy:0}],[a+.13,{}],
    [a+.18,{...(fh?CUT.fhLo:CUT.bhLo),ax:-1.2,hy:fh?-.3:.3,sx:.3,hd:.22,k0:.8,k1:.4,l0:-.4,l1:.35},'i']]}),
    [.8,{sy:.7,hy:.2,wx:1.8,wz:1,ax:-1.4,az:1.4,ex:-.1,bx:-.4,bz:-1.1,hd:.25,k0:.7,k1:.7,w:.25,l0:0,l1:0,sx:.1,ry:0}],[.93,{sy:0,hy:0,ry:TAU,sz:-.12},'o'],[.95,{...GUARD,ry:TAU}]]),
  rising:TL([[0,{}],[.14,{...crouch(.3,1.2),sx:.55,...CUT.low,ax:.7,bx:-.4,sy:.45}],[.24,{wx:3,wz:-.1,ax:-2.9,az:.2,ex:-.2,sx:-.3,sy:-.2,y:.9,hd:0,k0:.2,k1:.6,l0:-.3,l1:.4,bx:.4,bz:-.5},'i'],
    [.42,{wx:2.8,wz:.1,ax:-3.1,sx:-.4,y:1.6,k0:.9,k1:.9,l0:-.5,l1:-.5},'o'],[.62,{y:.3,ax:-2.2,sx:.1,k0:.4,k1:.4,l0:-.2,l1:-.2},'i'],
    [.68,{y:0,hd:.3,k0:1.1,k1:.9,l0:-.4,l1:.2,sx:.4,wx:.6,ax:-.8,az:.5,ex:-.4,bx:-.3,bz:-.2},'i'],[.8,{...GUARD}]]),
  cleave:TL([[0,{}],[.08,{...crouch(.22,.9),sx:.4,ax:-1,az:.4,ex:-.8,bx:-1,bz:.3}],[.2,{...CUT.over,sx:-.35,y:1.2,hd:0,k0:.9,k1:.3,l0:-.6,l1:.2},'o'],[.31,{y:.6}],
    [.38,{...CUT.slam,sx:.7,y:0,hd:.38,k0:1.3,k1:.9,l0:-.8,l1:.3},'i'],[.62,{}],[.95,{...GUARD}]])};
// prism step: one cut per blink (forehand, backhand, ...), the pose swaps on the teleport frame, then a flick and settle at home
function blinkTL2(n){const k=[[0,{}]];for(let i=0;i<n;i++){const bt=.08+i*.15; // prism step stab: wind the sword arm back, then thrust it straight at the monster
    k.push([bt-.001,{ax:-.6,ex:-1.4,wx:2.5,az:.15,sx:.2,hd:.15,k0:.7,k1:.4,l0:-.45,l1:.25,bx:-.4,bz:-.35}],[bt+.05,{ax:-1.5,ex:-.05,wx:2.05,az:.05,sx:.55,hd:.3,k0:1,k1:.3,l0:-.7,l1:.4,bx:-.3,bz:-.5},'o'],[bt+.148,{}])}
  const h=.08+n*.15+.1;k.push([h-.001,{}],[h+.001,{wx:1,wz:0,ax:-.3,az:1.1,ex:0,sx:.25,hd:.2,k0:.7,k1:.5,sy:.3,bx:0,bz:-.1}],[h+.25,{...GUARD}]);return TL(k)}
function blinkTL(n){if(BK!=='O')return blinkTL2(n);const k=[[0,{}]];for(let i=0;i<n;i++){const bt=.08+i*.15,fh=i%2===0;
    k.push([bt-.001,{...(fh?CUT.fhHi:CUT.bhHi),sx:.2,hd:.2,k0:.8,k1:.5,l0:-.5,l1:.3,bx:-.6,bz:-.3}],[bt+.06,{...(fh?CUT.fhLo:CUT.bhLo),sx:.4,hd:.28,k0:1,k1:.6},'i'],[bt+.148,{}])}
  const h=.08+n*.15+.1;k.push([h-.001,{}],[h+.001,{wx:1,wz:0,ax:-.3,az:1.1,ex:0,sx:.25,hd:.2,k0:.7,k1:.5,sy:.3,bx:0,bz:-.1}],[h+.25,{...GUARD}]);return TL(k)}
// ===== slash moves (character-driven sword skills) =====
const MOVES={xmark:{len:1.0},triplex:{len:1.08},rush:{len:.95},rising:{len:.8},blink:{len:1.05},cleave:{len:.95}};
function startMove(k){const tg=P.tgt&&P.tgt.state!=='dead'?P.tgt:nearestFrom(P.x,P.z,16);let dx,dz;if(tg){dx=tg.x-P.x;dz=tg.z-P.z}else{dx=Math.sin(P.face);dz=Math.cos(P.face)}const L=Math.hypot(dx,dz)||1;
  P.mv={k,t:0,dx:dx/L,dz:dz/L,tx:tg?tg.x:P.x+dx/L*3.5,tz:tg?tg.z:P.z+dz/L*3.5,ev:{},set:new Set(),ox:P.x,oz:P.z,vx:0,vz:0,list:null,lv:U[k]||1,p0:poseRead()};P.face=Math.atan2(P.mv.dx,P.mv.dz);P.inv=Math.max(P.inv,.35);P.atkT=-1;sfx('swing')}
function fireOnce(m,key,at,fn){if(!m.ev[key]&&m.t>=at){m.ev[key]=1;fn()}}
function xMarkFx(cx,cz,ang,el,lv){const g=new THREE.Group();g.position.set(cx,.05,cz);g.rotation.y=ang;scene.add(g);const mats=[];
  for(const s of[-1,1]){for(const[w,c,o]of[[1.3,EL[el].hex,.55],[.28,0xffffff,.9]]){const mt=new THREE.MeshBasicMaterial({color:c,transparent:true,opacity:0,blending:THREE.AdditiveBlending,depthWrite:false});mats.push([mt,o]);
    const m=new THREE.Mesh(laneG,mt);m.rotation.set(-Math.PI/2,0,s*Math.PI/4);m.scale.set(w,12,1);g.add(m)}}
  fx.push({m:g,t:0,life:1.4,kind:'xm',mats});const set=new Set();shake=Math.max(shake,.25);sfx('slam');
  for(const s of[-1,1]){const a=ang+s*Math.PI/4;for(let d=-5.4;d<=5.41;d+=1.2){const x=clamp(cx+Math.sin(a)*d,-ARENA+.5,ARENA-.5),z=clamp(cz+Math.cos(a)*d,-ARENA+.5,ARENA-.5),m=new THREE.Mesh(quakeG,ARROW_M[el]);
    m.position.set(x,-2,z);m.rotation.set(rnd(-.3,.3),rnd(0,6),rnd(-.3,.3));m.scale.setScalar(rnd(.55,.8));m.castShadow=true;scene.add(m);fx.push({m,t:-Math.abs(d)*.035-.05,life:.8,kind:'qspike',x,z,set,el,up:false,dmg:45+20*lv})}}}
const TXV=new URLSearchParams(location.search).get('tx')||'B',TXG='BFGHI'.includes(TXV); /* Charlie picked B: fat ~84deg X */ /* triple x animation variants while Charlie picks */
const TXE=new URLSearchParams(location.search).get('txe')||'M'; /* Charlie picked M: implode + blast */ /* end-of-X explosion variants while Charlie picks */
function txBoom(f){const x=f.x,z=f.z,col=new THREE.Color(EL[f.el].hex).getHex(),dmg=90+35*f.lv,R=TXE==='L'?4.2:4;
  const hitAll=(kb)=>{for(const e of [...enemies,...rocks]){if(e.state==='dead'||e.state==='spawn')continue;if(Math.hypot(e.x-x,e.z-z)<R+e.T.r){if(e.isRock)hitRock(e,dmg);else hitEnemy(e,dmg,{x,z,kb,el:f.el,bonus:1,kind:'sword'})}}};
  if(TXE==='J'){const w=new THREE.Mesh(BOMB_RG,HZM(col,.95));w.rotation.x=-Math.PI/2;w.position.set(x,.2,z);fadeFx(w,.45,.5,R*1.2,.95);for(let i=0;i<8;i++)streakFx(x,1.1,z,i*Math.PI/4,4,{w:1.2,life:.4});hitAll(9);shake=Math.max(shake,.4);hs(.08)} /* J: shockwave + 8 rays */
  if(TXE==='K'){for(const a of[.73,-.73,Math.PI+.73,Math.PI-.73]){const d=Math.atan2(f.dx,f.dz)+a;xShard(x,z,Math.sin(d),Math.cos(d),f.el)}$('flash').animate([{opacity:.3},{opacity:0}],{duration:250});shake=Math.max(shake,.35);hs(.06);hitAll(10)} /* K: X splits into 4 blades flying out */
  if(TXE==='L'){const n=14;for(let i=0;i<n;i++){const a=i/n*6.28,d=rnd(1,R),m=new THREE.Mesh(quakeG,ARROW_M[f.el]);m.position.set(x+Math.sin(a)*d,-2,z+Math.cos(a)*d);m.rotation.set(rnd(-.3,.3),rnd(0,6),rnd(-.3,.3));m.scale.setScalar(rnd(.6,.95));scene.add(m);fx.push({m,t:-d*.04,life:.8,kind:'qspike',x:m.position.x,z:m.position.z,set:new Set(),el:f.el,up:false,dmg:0})}const w=new THREE.Mesh(BOMB_RG,HZM(col,.9));w.rotation.x=-Math.PI/2;w.position.set(x,.2,z);fadeFx(w,.5,.4,R,.9);hitAll(12);shake=Math.max(shake,.45)} /* L: crystal spikes erupt in a circle */
  if(TXE==='M'){const w=new THREE.Mesh(BOMB_RG,HZM(0xffffff,.9));w.rotation.x=-Math.PI/2;w.position.set(x,.2,z);fadeFx(w,.22,R*1.3,.3,.9); /* M: implode then blow */
    setTimeout(()=>{const b=new THREE.Mesh(HZ_BALL,HZM(col,.85));b.position.set(x,.9,z);fadeFx(b,.4,.3,R*.9,.9);const w2=new THREE.Mesh(BOMB_RG,HZM(0xffffff,.95));w2.rotation.x=-Math.PI/2;w2.position.set(x,.2,z);fadeFx(w2,.4,.3,R*1.4,.95);for(let i=0;i<14;i++){const m2=new THREE.Mesh(shardG,ARROW_M[f.el]),a=Math.random()*6.28,sp2=rnd(5,9);m2.position.set(x,1,z);m2.scale.setScalar(rnd(1,1.7));scene.add(m2);shards.push({m:m2,vx:Math.cos(a)*sp2,vz:Math.sin(a)*sp2,vy:rnd(3,7),rx:rnd(-9,9),rz:rnd(-9,9),t:0,life:rnd(.5,.9)})}$('flash').animate([{opacity:.35},{opacity:0}],{duration:300});hitAll(22);shake=Math.max(shake,.5);hs(.1)},220)}
  sfx('slam')}
function xShard(x,z,dx,dz,el){xProj(x,z,dx,dz,el,1,0);const f=fx[fx.length-1];f.life=.45;f.shard=1}
function txTick(f,dt){if(TXG&&Math.random()<dt*45)trail(f.x+rnd(-.5,.5),1.1+rnd(-.5,.5),f.z+rnd(-.5,.5),Math.random()<.5?'gold':f.el,.4,1.5);if(TXV==='C'&&Math.random()<dt*40)trail(f.x+rnd(-.4,.4),1.1+rnd(-.4,.4),f.z+rnd(-.4,.4),f.el,.35,1.4);
  if(TXV==='D'){if(!f.gb){f.gb=[];for(const a of[.73,-.73]){const m=new THREE.Mesh(spikeD,ARROW_M.gem);m.scale.set(2.2,9,2.2);m.userData.a=a;m.userData.gem=1;f.m.add(m);f.gb.push(m)}}for(const m of f.gb){m.quaternion.copy(camera.quaternion);m.rotateZ(Math.PI/2+m.userData.a);m.rotateX(Math.PI/2);m.translateY(-1.5)}}
  if(TXV==='E'){f.ec=(f.ec||0)-dt;if(f.ec<=0){f.ec=.05;const g=new THREE.Group();for(const c of f.m.children){if(!c.material||!c.material.map)continue;const m=new THREE.Mesh(STREAK_G,new THREE.MeshBasicMaterial({map:STREAK_T,transparent:true,opacity:.45,blending:THREE.AdditiveBlending,depthWrite:false,depthTest:false,color:new THREE.Color(EL[f.el].hex)}));m.quaternion.copy(c.quaternion);m.scale.copy(c.scale);m.renderOrder=7;g.add(m)}g.position.copy(f.m.position);scene.add(g);fx.push({m:g,t:0,life:.25,kind:'echo'})}}}
function xProj(x,z,dx,dz,el,lv,idx=0){const g=new THREE.Group(),mats=[]; // triple X projectile: a flying light-streak X (faces the camera, like the X slash burst)
  const ha=TXV==='A'?.36:.73,BL=idx===0?[Math.PI/2+ha]:idx===1?[Math.PI/2-ha]:[Math.PI/2+ha,Math.PI/2-ha]; /* throw 1 = one half, throw 2 = other half, throw 3 = full X */
  for(const a of BL){const mt=new THREE.MeshBasicMaterial({map:STREAK_T, /* blade angle: A scissor ~40deg, others ~84deg */transparent:true,opacity:1,blending:THREE.AdditiveBlending,depthWrite:false,depthTest:false}),m=new THREE.Mesh(STREAK_G,mt);m.renderOrder=8;m.userData.a=a;g.add(m);mats.push(mt)}
  if(TXG)for(const a of BL){const mt=new THREE.MeshBasicMaterial({map:STREAK_T,color:new THREE.Color(EL[el].hex),transparent:true,opacity:.7,blending:THREE.AdditiveBlending,depthWrite:false,depthTest:false}),m=new THREE.Mesh(STREAK_G,mt);m.renderOrder=7;m.userData.a=a;m.userData.glow=1;g.add(m);mats.push(mt)} /* element-coloured glow around the white X */
  g.position.set(x,1.1,z);scene.add(g);const sz=TXV==='G'?1.55:TXV==='H'?[1,1.3,1.8][idx]||1:1;fx.push({m:g,t:0,life:TXV==='G'?.95:.7,kind:'xproj',x,z,dx,dz,el,lv,set:new Set(),mats,sz,idx});
  if(TXV==='I'){shake=Math.max(shake,.32);hs(.05);$('flash').animate([{opacity:.18},{opacity:0}],{duration:160})}}
function cWave(x,z,dx,dz,el,lv){const g=new THREE.Group(),inner=new THREE.Group();{const cm=new THREE.Mesh(CRES,ARROW_M[el]);inner.add(cm);addHull(cm,.07,OL_BLACK)}inner.rotation.set(0,0,Math.PI/2);inner.scale.setScalar(1.15);g.add(inner);
  g.position.set(x,.2,z);g.rotation.y=Math.atan2(dx,dz);scene.add(g);fx.push({m:g,t:0,life:.6,kind:'cwave',x,z,dx,dz,el,lv,set:new Set(),sp:0})}
function txAim(m){const tg=P.tgt&&P.tgt.state!=='dead'?P.tgt:nearestFrom(P.x,P.z,16);let ax=0,az=0; // triple x re-aims every tick: aim point, else target, else the way you move
  if(P.aimPt){ax=P.aimPt.x-P.x;az=P.aimPt.z-P.z}else if(tg){ax=tg.x-P.x;az=tg.z-P.z}else if(Math.hypot(P.vx,P.vz)>.5){ax=P.vx;az=P.vz}
  const L=Math.hypot(ax,az);if(L>.01){m.dx=ax/L;m.dz=az/L}}
function moveTick(dt){const m=P.mv,lv=m.lv;m.t+=dt;m.vx=m.vz=0;if(m.k==='triplex')txAim(m);P.face=Math.atan2(m.dx,m.dz);
  if(m.k==='xmark'){if(!m.lx){const d=Math.max(0,Math.hypot(m.tx-m.ox,m.tz-m.oz)-.6);m.lx=m.ox+m.dx*d;m.lz=m.oz+m.dz*d}
    if(m.t>.12&&m.t<.5){const k=ease(seg(m.t,.12,.5));P.x=m.ox+(m.lx-m.ox)*k;P.z=m.oz+(m.lz-m.oz)*k}
    fireOnce(m,'a',.26,()=>{cutStreak(.75,5,1.25);sfx('swing')});fireOnce(m,'b',.4,()=>{cutStreak(-.75,5,1.25);sfx('swing')});
    fireOnce(m,'x',.54,()=>{xMarkFx(P.x+m.dx*.4,P.z+m.dz*.4,Math.atan2(m.dx,m.dz),P.el,lv);ringFx(P.x,P.z,0xffffff,.3,2.4,.3,.9);hs(.08)})}
  if(m.k==='triplex'){for(let i=0;i<3;i++){const b=i*.34;fireOnce(m,'a'+i,b+.1,()=>{cutStreak(.75,4,1);sfx('swing')});
      fireOnce(m,'b'+i,b+.24,()=>{cutStreak(-.75,4,1);xProj(P.x+m.dx,P.z+m.dz,m.dx,m.dz,P.el,lv,i);sfx('swing')})}}
  if(m.k==='rush'){for(let i=0;i<3;i++){const a=.05+i*.24,b=a+.15;if(m.t>=a&&m.t<b){const zz=(i%2?1:-1)*.45,ca=Math.cos(zz),sa=Math.sin(zz),dx=m.dx*ca+m.dz*sa,dz=-m.dx*sa+m.dz*ca;m.vx=dx*22;m.vz=dz*22;P.face=Math.atan2(dx,dz)}
      fireOnce(m,'r'+i,b,()=>{slashFx(false,i%2?-.4:.4,1,i%2?1:-1);arcHit(30+12*lv,2.8,1.4);sfx('swing')})}
    fireOnce(m,'spin',.8,()=>{slashFx(true,0,1,1,{ang:P.face+Math.PI*1.5,rev:.13,life:.3});arcHit(40+15*lv,3.2,Math.PI);shake=Math.max(shake,.2)})}
  if(m.k==='rising'){if(m.t>.15&&m.t<.35){m.vx=m.dx*5;m.vz=m.dz*5}
    fireOnce(m,'up',.2,()=>{cutStreak(Math.PI/2,5.5,1.3,1.8);sfx('swing');for(const e of [...enemies]){if(e.state==='spawn'||e.state==='dead')continue;const ddx=e.x-P.x,ddz=e.z-P.z,d=Math.hypot(ddx,ddz);
      if(d<3.4+e.T.r&&angDiff(P.face,Math.atan2(ddx,ddz))<1.2){if(!e.T.boss)e.lift=1;hitEnemy(e,50+20*lv,{x:P.x,z:P.z,kb:2,el:P.el,bonus:1,kind:'sword'})}}})}
  if(m.k==='blink'){if(!m.list){const O=P.aimPt||P;m.list=enemies.filter(e=>e.state!=='spawn'&&e.state!=='dead'&&Math.hypot(e.x-P.x,e.z-P.z)<18).sort((a,b)=>Math.hypot(a.x-O.x,a.z-O.z)-Math.hypot(b.x-O.x,b.z-O.z)).slice(0,5);if(m.list.length<5)m.list.push(...rocks.filter(r=>r.state!=='dead'&&Math.hypot(r.x-P.x,r.z-P.z)<18).sort((a,b)=>Math.hypot(a.x-O.x,a.z-O.z)-Math.hypot(b.x-O.x,b.z-O.z)).slice(0,5-m.list.length)); // gem rocks fill the free blinks
    const u=m.list.filter(e=>!e.isRock);for(let i=0;m.list.length<5&&u.length;i++)m.list.push(u[i%u.length])} // fewer than 5 near: blink back to the nearest ones again
    m.list.forEach((e,i)=>fireOnce(m,'b'+i,.08+i*.15,()=>{if(e.state==='dead')return;afterimage();const ddx=e.x-P.x,ddz=e.z-P.z,L=Math.hypot(ddx,ddz)||1,ox0=P.x,oz0=P.z,ux=ddx/L,uz=ddz/L,er=(e.T&&e.T.r)||.6,sd=BK==='O'?1.3:BK==='B'?er+.9:BK==='C'?er+.45:BK==='D'?-(er+.75):-(er+.55);P.x=clamp(e.x+ux*sd,-ARENA+.6,ARENA-.6);P.z=clamp(e.z+uz*sd,-ARENA+.6,ARENA-.6);if(BK==='O'||BK==='C'){m.dx=-ux;m.dz=-uz}else{m.dx=ux;m.dz=uz}P.face=Math.atan2(m.dx,m.dz);
      G.slowmo=Math.max(G.slowmo||0,BK==='C'?.3:BK==='A'?.18:.12); // a beat of slow-mo on every blink hit
      (m.path=m.path||[]).push(new THREE.Vector3(e.x,1.1,e.z));if(BK==='O')slashFx(false,i%2?-.5:.5,1,i%2?1:-1);else stabFx(e,ox0,oz0,m.dx,m.dz);if(e.isRock)hitRock(e,Math.max(e.hp,90+40*lv));else markPrism(e,Math.round(90+40*lv+e.max*(.06+.03*lv)*(e.T.boss?.2:1)));trail(P.x,1,P.z,P.el,.4,1.4);sfx('roll')}));
    fireOnce(m,'home',.08+m.list.length*.15+.1,()=>{afterimage();P.x=m.ox;P.z=m.oz;ringFx(P.x,P.z,EL[P.el].hex,.3,1.6,.3,.8);const o3=new THREE.Object3D();scene.add(o3);fx.push({m:o3,t:0,life:.7,kind:'ppop',list:[...new Set(m.list)],lv});prismHome(m)})}
  if(m.k==='cleave'){if(m.t<.35){m.vx=m.dx*5.5;m.vz=m.dz*5.5}fireOnce(m,'slam',.38,()=>{slashFx(false,Math.PI/2,1.5,-1);ringFx(P.x+m.dx*1.4,P.z+m.dz*1.4,EL[P.el].hex,.3,2.2,.3,.8);cWave(P.x+m.dx,P.z+m.dz,m.dx,m.dz,P.el,lv);shake=Math.max(shake,.3);sfx('slam')})}
  if(m.t>=MOVES[m.k].len)P.mv=null}
// prism step: cuts only mark (enemy freezes, a crystal hangs over it); everything shatters together once the hero is back
const PMARK_G=gemGeo([[0,0],[.16,.1],[.18,.26],[0,.5]],4);
function markPrism(e,dmg){if(e.state==='dead')return;e.pmark=(e.pmark||0)+dmg;e.stun=Math.max(e.stun||0,1.6);e.flash.value=.7;e.shakeT=.15;
  if(!e.pmk){const mk=new THREE.Mesh(PMARK_G,ARROW_M.gem);mk.position.y=e.T.size*1.2+.25;mk.scale.setScalar(1.2);e.g.add(mk);e.pmk=mk}
  if((PS==='B'||PS==='E')&&!e.pcr){const c=new THREE.Mesh(PCRY_G,PCRY_M);c.scale.setScalar(.2);c.userData.s=e.T.size*1.25;e.g.add(c);e.pcr=c;fx.push({m:c,t:0,life:.25,kind:'pgrow',keep:1})}}
const BK=new URLSearchParams(location.search).get('bk')||'C'; /* Charlie picked C (lands BEHIND the monster, thrusts back into it, bounces side to side on a single target). variants: O = old slash, A land + thrust, B dash through, C impale + hold, D three jabs */
const PS=new URLSearchParams(location.search).get('ps')||'C'; /* Charlie picked C: path of light */ /* prism step effect variants while Charlie picks; A = current */
const PCRY_G=gemGeo([[0,0],[.42,.15],[.55,.6],[.42,1.05],[0,1.25]],6),PCRY_M=new THREE.MeshBasicMaterial({color:0xffd6ec,transparent:true,opacity:.42,blending:THREE.AdditiveBlending,depthWrite:false,side:THREE.DoubleSide});
const PLINE_G=new THREE.BoxGeometry(1,1,1);
function stabLine(a,b,w,life,delay=0){const L=a.distanceTo(b);if(L<.1)return;const l=new THREE.Mesh(PLINE_G,new THREE.MeshBasicMaterial({color:0xffffff,transparent:true,opacity:0,blending:THREE.AdditiveBlending,depthWrite:false}));l.position.copy(a).lerp(b,.5);l.lookAt(b);l.scale.set(w,w,L);scene.add(l);fx.push({m:l,mat:l.material,t:-delay,life,kind:'pline'})}
function stabFx(e,ox,oz,ux,uz){const y=1.15,er=(e.T&&e.T.r)||.6,P0=new THREE.Vector3(P.x,y,P.z),tip=new THREE.Vector3(e.x+ux*er*.5,y,e.z+uz*er*.5); // the blade visibly goes into the monster
  if(BK==='B')stabLine(new THREE.Vector3(ox,y,oz),P0,.14,.4);
  else if(BK==='D'){for(let j=0;j<3;j++){const a=(j-1)*.35,tx=e.x+(ux*Math.cos(a)-uz*Math.sin(a))*er*.6,tz=e.z+(uz*Math.cos(a)+ux*Math.sin(a))*er*.6;stabLine(P0,new THREE.Vector3(tx,y+(j-1)*.12,tz),.1,.22,j*.04);}}
  else stabLine(P0,tip,BK==='C'?.18:.12,BK==='C'?.5:.3);
  streakFx(e.x,y,e.z,.75,2.4,{life:.3});streakFx(e.x,y,e.z,-.75,2.4,{life:.3});ringFx(e.x,e.z,0xffffff,.3,BK==='C'?2.2:1.4,.3,.9);if(BK==='C'){for(let j=0;j<6;j++)ember(e.x+rnd(-.4,.4),y+rnd(-.3,.3),e.z+rnd(-.4,.4))}}
function prismStart(){if(PS==='D'){const c=renderer.domElement;c.style.transition='filter .2s';c.style.filter='grayscale(.85) contrast(1.1)'}} /* D: time stops - the world goes grey */
function prismHome(m){if((PS==='C'||PS==='E')&&m.path&&m.path.length){const pts=[new THREE.Vector3(m.ox,1.1,m.oz),...m.path,new THREE.Vector3(m.ox,1.1,m.oz)]; // C: the path of every blink lights up
    for(let i=0;i<pts.length-1;i++){const a=pts[i],b=pts[i+1],L=a.distanceTo(b);if(L<.1)continue;const l=new THREE.Mesh(PLINE_G,new THREE.MeshBasicMaterial({color:0xffe2a0,transparent:true,opacity:0,blending:THREE.AdditiveBlending,depthWrite:false}));
      l.position.copy(a).lerp(b,.5);l.lookAt(b);l.scale.set(.12,.12,L);scene.add(l);fx.push({m:l,mat:l.material,t:-i*.025,life:.55,kind:'pline'})}}}
function prismShatter(list){if(PS==='D'){const c=renderer.domElement;c.style.transition='filter .35s ease-out';c.style.filter='';$('flash').animate([{opacity:.5},{opacity:0}],{duration:400})}
  for(const e of list){if(e.pcr){e.g.remove(e.pcr);e.pcr=null;for(let i=0;i<14;i++){const m2=new THREE.Mesh(shardG,ARROW_M.gem),a=Math.random()*6.28,sp=rnd(4,8);m2.position.set(e.x,rnd(.4,2.2)*e.T.size,e.z);m2.scale.setScalar(rnd(1.4,2.4));scene.add(m2);shards.push({m:m2,vx:Math.cos(a)*sp,vz:Math.sin(a)*sp,vy:rnd(3,8),rx:rnd(-10,10),rz:rnd(-10,10),t:0,life:rnd(.6,1)})}ringFx(e.x,e.z,0xffd6ec,.4,3,.35,.9)}}}
function prismPop(e,frac,big){if(e.state==='dead'||!e.pmark)return;const d=Math.round(e.pmark*frac);
  {const a0=rnd(-.3,.3),L=big?5:3.8;streakFx(e.x,e.T.size*.7+.4,e.z,a0+.75,L,{life:.4,w:big?1.4:1});streakFx(e.x,e.T.size*.7+.4,e.z,a0-.75,L,{life:.4,w:big?1.4:1,delay:.03})}
  ringFx(e.x,e.z,0xffe2a0,.3,big?2.6:1.8,.3,.9);for(let i=0;i<8;i++){const m2=new THREE.Mesh(shardG,ARROW_M.gem),a=Math.random()*6.28,sp=rnd(3,6);m2.position.set(e.x,rnd(.6,1.6),e.z);scene.add(m2);shards.push({m:m2,vx:Math.cos(a)*sp,vz:Math.sin(a)*sp,vy:rnd(3,6),rx:rnd(-8,8),rz:rnd(-8,8),t:0,life:rnd(.5,.8)})}
  hitEnemy(e,d,{x:e.x+rnd(-.1,.1),z:e.z+rnd(-.1,.1),kb:big?9:6,el:P.el,bonus:1,kind:'skill'})}
// light streak: a long thin lens of light (pointed ends, white core, gold glow), always faces the camera. ang = screen angle
const STREAK_T=(()=>{const c=document.createElement('canvas');c.width=1024;c.height=96;const x=c.getContext('2d'),lens=(h)=>{x.beginPath();x.moveTo(20,48);x.quadraticCurveTo(512,48-h,1004,48);x.quadraticCurveTo(512,48+h,20,48);x.fill()};
  x.shadowColor='rgba(255,190,80,1)';x.shadowBlur=28;x.fillStyle='rgba(255,205,110,.9)';lens(30);x.shadowBlur=12;x.shadowColor='rgba(255,240,200,1)';x.fillStyle='#fff8e6';lens(16);x.shadowBlur=0;x.fillStyle='#ffffff';lens(7);
  const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;return t})(),STREAK_G=new THREE.PlaneGeometry(1,96/1024);
// X-type sword cuts use the light-streak look: a pointed white-gold streak in front of the hero (ang = screen angle, .75/-.75 = the two X diagonals)
function cutStreak(a,len=4.4,w=1.15,d=1.4){streakFx(P.x+Math.sin(P.face)*d,1.15,P.z+Math.cos(P.face)*d,a,len,{life:.42,w})}
function streakFx(x,y,z,ang,len,o={}){const mat=new THREE.MeshBasicMaterial({map:STREAK_T,transparent:true,opacity:0,blending:THREE.AdditiveBlending,depthWrite:false,depthTest:false}),m=new THREE.Mesh(STREAK_G,mat);m.renderOrder=8;m.position.set(x,y,z);m.visible=false;scene.add(m);
  fx.push({m,mat,t:-(o.delay||0),life:o.life||.42,kind:'streak',ang,len,w:o.w||1})}
function arcHit(dmg,reach,ang=1.3){for(const e of [...enemies,...rocks]){if(e.state==='spawn'||e.state==='dead')continue;const dx=e.x-P.x,dz=e.z-P.z,d=Math.hypot(dx,dz);
  if(d<reach+e.T.r&&(d<e.T.r+.6||angDiff(P.face,Math.atan2(dx,dz))<ang)){if(e.isRock)hitRock(e,dmg);else hitEnemy(e,dmg,{x:P.x,z:P.z,kb:7,el:P.el,bonus:1,kind:'sword'})}}}
function xBurst(){const bx=P.x+P.xdx*1.8,bz=P.z+P.xdz*1.8;streakFx(bx,1.2,bz,.75,9,{life:.5,w:1.5});streakFx(bx,1.2,bz,-.75,9,{life:.5,w:1.5});slashFx(false,.85,1.35,-1);slashFx(false,-.85,1.35,1);arcHit(70+30*U.xslash,3.4,1.7);ringFx(P.x+P.xdx*2,P.z+P.xdz*2,0xffffff,.4,3,.3,.9);shake=Math.max(shake,.35);hs(.09);sfx('slam');sfx('weak')}
function quakeLine(){const dx=Math.sin(P.face),dz=Math.cos(P.face),set=new Set();shake=Math.max(shake,.3);sfx('slam');ringFx(P.x+dx*1.2,P.z+dz*1.2,EL[P.el].hex,.3,2,.3,.8);
  for(let i=0;i<8;i++){const d=1.6+i*1.05,x=clamp(P.x+dx*d+rnd(-.25,.25),-ARENA+.5,ARENA-.5),z=clamp(P.z+dz*d+rnd(-.25,.25),-ARENA+.5,ARENA-.5),m=new THREE.Mesh(quakeG,ARROW_M[P.el]);
    m.position.set(x,-2,z);m.rotation.set(rnd(-.3,.3),rnd(0,6),rnd(-.3,.3));m.scale.setScalar(rnd(.7,1)*(1+.1*U.quake));m.castShadow=true;scene.add(m);fx.push({m,t:-i*.035,life:.75,kind:'qspike',x,z,set,el:P.el,up:false})}}
function tryNova(){if(solActive())return supportCast('ult');if(veyaActive())return veyaCast('ult');if(rookActive())return rookCast('ult');if(kitOn())return kitOn().cast('ult');if(!P.alive||P.charge<1||G.paused)return;if(skBusy()||P.roll>0){P.qk='ULT';return} /* mid-tumble: fire right after the roll */P.charge=0;if(P.weapon==='bow'){P.stormT=2.3;P.stormFace=P.face;if(G.mode!=='royale')P.inv=Math.max(P.inv||0,2.5);storms.push({n:0,acc:0,delay:1.1});chargeSfx(1.1);if(CINE)G.starCine={t:0};sfx('levelUp');shake=.2;return}
  startMove('blink');P.mv.lv=Math.min(3,1+U.nova);prismStart();sfx('levelUp')} // swordsman ultimate = prism step
$('nova').addEventListener('pointerdown',e=>{e.preventDefault();tryNova()});
