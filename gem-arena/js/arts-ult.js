'use strict';
/* ================= arts, part 2: the second ultimates =================
   Same budget as the first ones: about 70 to 85 health off somebody who takes all of it. */

/* Kael: a sword the size of a house */
function arSword(u,x,z,L,n){
  const c='sword',R=L>=5?4.700:4,g=new THREE.Group(),A=k2(),b=new THREE.Group();kPart(b,A.shard,arMat(c,1),[0,3.200,0],[0,0,0],[.75,3.200,.24],.03);kPart(b,A.shard,A.gold,[0,6.200,0],[0,0,0],[1.700,.28,.34],.03);kPart(b,A.shard,arMat(c,3),[0,7.200,0],[0,0,0],[.22,1,.22]);kPart(b,A.shard,A.red,[0,8.300,0],[0,0,0],[.36,.36,.36]);g.add(b);
  arWarn(u,x,z,R,.85);let down=false,s=.5;const fl=arFlat(u,R*.85,.22);fl.visible=false;g.add(fl);g.position.set(x,0,z);if(koVis(u))sfx('kUlt');
  arLive(u,4.900,(t,dt)=>{arShow(g,x,z);const w=clamp((t-.45)/.4);b.position.y=t<.45?15:15*(1-w*w*w);b.visible=t>.4;b.rotation.y=.5;b.rotation.z=.08*(1-w);
    if(!down&&t>=.85){down=true;fl.visible=true;for(const e of arArea(u,x,z,R,n,{kb:7,stun:.6,k:'sunfall'}))arBurn(u,e);arBoom(u,x,z,R,true);arBurst(c,x,z,16,7,1.200);if(u===P)kitFlash('#ffd0a0',.4,320)}
    if(down){if((s-=dt)<=0){s=.5;arArea(u,x,z,R*.85,4,{kb:0,k:'sunfall'})}if(g.visible&&Math.random()<dt*30){const q=rnd(0,6.280),r=rnd(0,R*.85);trail(x+Math.cos(q)*r,rnd(.1,.8),z+Math.sin(q)*r,'fire',.6,1.800)}}
    const k=clamp((4.900-t)/.35);if(k<1)g.scale.set(k,k,k)},g)}
art('sunfall',{name:'falling sun',info:'a giant sword drops on them and the ground around it burns for four seconds',up:['the sword is bigger','a second sword falls on the next foe'],
  reach:10,len:.75,at:.25,stand:true,i:'<path d="M12 21.600 9.800 17V8h4.400v9ZM7 8h10M12 8V4.400M12 2.400v.200M3.600 21.400h3M17.400 21.400h3M4.600 17.600l1.800 1M19.400 17.600l-1.800 1"/>',
  hit(u,a,L){const p=arAim(u,a,10,5);arSword(u,p.x,p.z,L,56);if(L>=10){const e=arNear(u,p.x,p.z,11,new Set(a.f?[a.f]:[]))||a.f;let d=false;arLive(u,1,t=>{if(!d&&t>.55){d=true;const q=e&&arUp(e.isMe?P:e)?e:p;arSword(u,q.x,q.z,1,34)}})}},pose:AP.raise});

/* Wren: she whistles */
function arHawk(){const g=new THREE.Group();kPart(g,k2().shard,arMat('bow',1),[0,0,0],[0,0,0],[.2,.18,.6],.03);kPart(g,k2().shard,arMat('bow',3),[0,.02,-.6],[0,0,0],[.22,.05,.3]);kPart(g,k2().shard,k2().gold,[0,0,.6],[0,0,0],[.07,.07,.18]);g.w=[-1,1].map(s=>{const w=new THREE.Group();kPart(w,k2().shard,arMat('bow',2),[s*.62,0,-.05],[0,s*.3,0],[.68,.05,.26],.03);kPart(w,k2().shard,arMat('bow',0),[s*1.150,0,-.22],[0,s*.7,0],[.42,.04,.14]);g.add(w);return w});return g}
art('hawk',{name:'crystal hawk',info:'call a hawk that dives six times, always at whoever it hit least',up:['nine dives','every dive slows them'],
  reach:13,len:.6,at:.3,i:'<path d="M2.600 7c4 0 6.600 1.400 9.400 5 2.800-3.600 5.400-5 9.400-5-1 5-3.600 8-7 8.600L12 21l-2.400-5.400C6.200 15 3.600 12 2.600 7ZM12 12V8.400"/>',
  hit(u,a,L){const g=arHawk();g.scale.setScalar(1.300);if(koVis(u)){sfx('vxCall');kitFlash('#dffaff',u===P?.3:0,260)}
    arHunter(u,'hawk',{mesh:g,x:u.x-Math.sin(a.face)*5,z:u.z-Math.cos(a.face)*5,y0:9,n:L>=5?9:6,r:13,sp:24,arc:3.400,bow:1.800,life:9,tr:'cyan',flap:(g,t)=>g.w.forEach((w,i)=>w.rotation.z=(i?1:-1)*(.35+.55*Math.sin(t*16))),
      step(e,i,x,z){arHit(u,e,L>=5?11:13.500,{x,z,kb:4,k:'hawk'});if(L>=10)arSlow(u,e);if(brNear(e.x,e.z)){sfx('arrowHit');sfx('flap');ringFx(e.x,e.z,0xa5ecf7,.3,1.800,.3,.95);arBurst('bow',e.x,e.z,5,4,.7)}}})},pose:AP.raise});

/* Sol: nobody leaves until he says so */
art('court',{name:'royal court',info:'three banners fall around them. foes cannot step out for four seconds, friends inside heal',up:['a wider court','they are stunned when it closes'],
  reach:9,len:.8,at:.4,stand:true,i:'<path d="M5 21V5.600M5 5.600h5l-1.600 2 1.600 2H5M19 21V5.600M19 5.600h-5l1.600 2-1.600 2h5M12 21v-8M8 21.400h8M12 2.600v3"/>',
  hit(u,a,L){const p=arAim(u,a,9,4),R=L>=5?5:4.200,c='support',g=arFlat(u,R,.16),A=k2(),bs=[];for(let i=0;i<3;i++){const b=new THREE.Group(),q=i*2.094+.4;b.position.set(Math.cos(q)*R,0,Math.sin(q)*R);b.rotation.y=-q+Math.PI/2;kPart(b,new THREE.CylinderGeometry(.09,.09,4.200,6),A.gold,[0,2.100,0]);kPart(b,new THREE.BoxGeometry(1.300,1.900,.06),arMat(c,2),[0,2.900,0],[0,0,0],[1,1,1],.03);kPart(b,A.shard,A.gold,[0,4.400,0],[0,0,0],[.24,.4,.24]);g.add(b);bs.push(b)}
    const wall=kPart(g,A.beam,A.mk(arCol(c)[1],.16),[0,1.100,0],[0,0,0],[R,2.200,R]);g.position.set(p.x,0,p.z);let inn=null,s=.45,h=.5;if(koVis(u))sfx('magic');
    arLive(u,4.200,(t,dt)=>{arShow(g,p.x,p.z);const w=clamp(t/.22);bs.forEach(b=>b.position.y=7*(1-w*w));const k=clamp((4.200-t)/.25);g.scale.set(1,Math.max(.01,k),1);wall.material.opacity=(.12+.05*Math.sin(t*7))*w;
      if(!inn&&t>=.22){inn=new Set(arArea(u,p.x,p.z,R,14,{kb:0,stun:L>=10?1:.1,k:'court'}));arBoom(u,p.x,p.z,R,true)}
      if(inn){for(const e of inn){if(!arUp(e.isMe?P:e)){inn.delete(e);continue}const o=e.isMe?P:e,dx=o.x-p.x,dz=o.z-p.z,d=Math.hypot(dx,dz);if(d>R+3){inn.delete(e);continue}if(d>R-.55&&!e.net&&!u.isPeer&&!e.isBox){o.x=p.x+dx/d*(R-.55);o.z=p.z+dz/d*(R-.55)}}
        if((s-=dt)<=0){s=.5;for(const e of inn)if(!brBlocked(e.isMe?BR.me:e))arHit(u,e,7.500,{x:p.x,z:p.z,kb:e.net?-4:0,k:'court'})}
        if((h-=dt)<=0){h=.5;for(const f of lumiFriends(u,R,p.x,p.z))lumiHeal(f,.02,true)}}},g)},pose:AP.slam});

/* Veya: the wood comes up through the floor */
art('worldroot',{name:'world root',info:'giant thorns break out of the ground in a long line and throw everybody up',up:['three rows of thorns','the thorns come back the other way'],
  reach:12,len:.95,at:.4,stand:true,i:'<path d="M3 21h18M5.400 21l1.200-6 1.800 6M10 21l2-15 2.400 15M16 21l1.800-9 1.600 9M12 6c0-1.600 1-3 2.600-3.400"/>',
  start(u,a){brTeleLane(u.x,u.z,a.face,13.500,.4,ART.worldroot&&arLv(u,'worldroot')>=5?1.500:.9)},
  hit(u,a,L){const s=Math.sin(a.face),c=Math.cos(a.face),x0=u.x,z0=u.z,W=L>=5?2.500:1.600,took=new Set();let i=0;const slow=new Map();if(koVis(u))sfx('vyUltRise');
    const row=(d,n,set)=>{const x=x0+s*d,z=z0+c*d;if(brInWall(x,z,-.2)||Math.max(Math.abs(x),Math.abs(z))>BR_ARENA)return false;for(let j=L>=5?-1:0;j<=(L>=5?1:0);j++)arSpire('veya',x+c*j*1.400+rnd(-.2,.2),z-s*j*1.400+rnd(-.2,.2),rnd(2,3)*(j?.75:1),rnd(.5,.7),2.800,(d|0)%2+1,.35);if(brNear(x,z)&&(d|0)%2===0){sfx('vyCrush');shake=Math.max(shake,.12)}
      for(const e of arPrey(u,x,z,W)){if(set.has(e))continue;set.add(e);arHit(u,e,n,{x:x-s,z:z-c,kb:3,stun:.9,k:'worldroot'})}return true};
    let back=0,q=null,end=13;arLive(u,3.600,(t,dt)=>{while(i<9&&t>=i*.055){if(!row(1.600+i*1.400,58,took)){end=1.600+i*1.400;i=9;break}i++}
      if(L>=10&&t>1.200){q=q||new Set();while(back<9&&t>=1.200+back*.055){row(Math.max(1.600,end-back*1.400),26,q);back++}}
      for(const e of arPrey(u,x0+s*6.500,z0+c*6.500,7)){const dx=e.x-x0,dz=e.z-z0,al=dx*s+dz*c,sd=Math.abs(dx*c-dz*s);if(al>0&&al<13.500&&sd<W&&(slow.get(e)||0)<t){slow.set(e,t+.5);arSlow(u,e,.8)}}})},pose:AP.slam});

/* Rook: weather with a grudge */
art('thunderhead',{name:'thunderhead',info:'a storm cloud follows your foes for five seconds and strikes again and again',up:['every strike jumps to a second foe','the cloud lasts seven seconds'],
  reach:11,len:.6,at:.3,i:'<path d="M7 14.600a4.200 4.200 0 0 1-.6-8.300 5.600 5.600 0 0 1 10.600-.7 4.600 4.600 0 0 1 .4 9M12.600 10.600 9.600 15.400h4L10.600 21.400"/>',
  hit(u,a,L){const p=arAim(u,a,11,5),g=new THREE.Group(),A=k2(),T=L>=10?7:5,R=4.500;for(let i=0;i<8;i++){const q=i*.8;kPart(g,A.dome,arMat('rook',i%3?4:3),[Math.cos(q)*1.200*(i%2?1:.5),(i%3)*.25,Math.sin(q)*1*(i%2?1:.5)],[i,i,0],[.95,.7,.85],.02)}const fl=arFlat(u,R,.12);fl.position.y=-5;g.add(fl);let x=p.x,z=p.z,s=.35;if(koVis(u))sfx('rkUltCharge');
    arLive(u,T,(t,dt)=>{const e=arNear(u,x,z,14);if(e){const d=Math.hypot(e.x-x,e.z-z);if(d>.3){x+=(e.x-x)/d*Math.min(d,3.200*dt);z+=(e.z-z)/d*Math.min(d,3.200*dt)}}const k=easeOut(clamp(t/.3))*clamp((T-t)/.3);g.position.set(x,5+.1*Math.sin(t*3),z);g.scale.set(k,Math.max(.01,k),k);arShow(g,x,z);
      if((s-=dt)<=0){const h=arNear(u,x,z,R);s=h?.5:.12;if(h){rkSkyBolt(h.x,h.z,true);arHit(u,h,9,{x,z,kb:1,stun:.12,k:'thunderhead'});if(brNear(h.x,h.z)){sfx('rkZap');shake=Math.max(shake,.12)}if(L>=5){const o=arNear(u,h.x,h.z,5,new Set([h]));if(o){rkZap(h,o,true);arHit(u,o,5,{x:h.x,z:h.z,kb:1,k:'thunderhead'})}}}}},g)},pose:AP.raise});

/* Bram: get out of the way */
art('avalanche',{name:'avalanche',info:'roll up into a boulder and steer it through everybody for three seconds. you take half damage',up:['you roll faster','it ends in a blast that stuns'],
  reach:11,len:3.300,at:.2,stand:true,i:'<circle cx="13.400" cy="13" r="7.200"/><path d="M10 8.600l3 2.400 4-1M11 17.400l1.600-3M2 9h3.400M1.600 13h2.600M2.400 17h3"/>',
  start(u,a){a.took=new Map();const A=k2(),g=new THREE.Group(),b=new THREE.Group();kPart(b,new THREE.IcosahedronGeometry(1.350,1),arMat('bram',2),[0,0,0],[0,0,0],[1,1,1],.03);for(let i=0;i<14;i++){const y=1-i/6.500,q=Math.sqrt(Math.max(0,1-y*y)),w=i*2.400;kPart(b,A.shard,arMat('bram',i%2?0:3),[Math.cos(w)*q*1.300,y*1.300,Math.sin(w)*q*1.300],[i,i*2,0],[.34,.5,.34])}g.add(b);if(koVis(u))sfx('bmUltCharge');
    arLive(u,3.400,(t,dt)=>{const cur=u===P?AR.me:u.act;if(cur!==a){arBurst('bram',u.x,u.z,14,6,1.200);return true}const k=easeOut(clamp(t/.2));g.position.set(u.x,1.400*k,u.z);g.scale.setScalar(Math.max(.01,k*1.150));g.rotation.y=a.face;b.rotation.x+=dt*8;arShow(g,u.x,u.z)},g)},
  tick(u,a,dt,L){if(a.t<.2)return;const st=u===P?(BR.auto?null:koStick()):null,f=a.f&&arUp(a.f.isMe?P:a.f)?a.f:u!==P||BR.auto?arNear(u,u.x,u.z,14):null,want=st??(f?arFace(u,f):a.face);a.face=angLerp(a.face,want,1-Math.exp(-(u===P?5.500:2.400)*dt));u.face=a.face;const v=L>=5?11.500:9.500;
    if(!u.net){const m=koStep(u,Math.sin(a.face)*v*dt,Math.cos(a.face)*v*dt);if(m<v*dt*.3&&(a.bump||0)<a.t){a.bump=a.t+.5;a.face+=2.400;if(koVis(u)){sfx('slam');shake=Math.max(shake,.2)}}}
    if(koVis(u)&&(a.dust=(a.dust||0)-dt)<=0){a.dust=.09;ringFx(u.x,u.z,0x9fc0ff,.3,1.300,.3,.5)}
    for(const e of arPrey(u,u.x,u.z,1.750)){if((a.took.get(e)||-9)>a.t-.9)continue;a.took.set(e,a.t);arHit(u,e,23,{kb:9,k:'avalanche'});if(koVis(u)){sfx('bmBash');ringFx(e.x,e.z,0xffffff,.3,1.800,.3,.9);if(u===P)hs(.05)}}
    if(!a.fin&&a.t>=a.len-.06){a.fin=true;arArea(u,u.x,u.z,3.200,16,{kb:7,stun:L>=10?1:0,k:'avalanche'});arBoom(u,u.x,u.z,3.200,true)}},
  pose:()=>({A:[-2.200,.2],B:[-2.200,.2],E:[-1.800,-1.800],s:[1.100,0],l:[-1.900,-1.900],k:[2.200,2.200],y:.5})});

/* Sable: the bill comes later */
art('deathmark',{name:'death mark',info:'flash to a foe and mark them. three seconds later the mark bursts, harder the more they were hurt meanwhile',up:['the burst heals you for half of it','it bursts on everybody around them'],
  reach:9.500,len:.5,at:.16,stand:true,i:'<path d="M12 2.400 21.600 12 12 21.600 2.400 12ZM8.600 8.600l6.800 6.800M15.400 8.600l-6.800 6.800"/>',
  start(u,a){const f=a.f;if(!f)return;const d=Math.max(0,Math.hypot(f.x-u.x,f.z-u.z)-1.300);a.to=u===P?kitWallEnd(u.x,u.z,a.face,d,24):brPath2(u,a.face,d,24);if(u===P)P.inv=Math.max(P.inv,.35);else u.inv=.3;sbPuff(u.x,u.z,9,1);if(koVis(u))sfx('sbStep')},
  tick(u,a){if(!a.to||u.net)return;const w=easeOut(clamp(a.t/.15));if(a.t<.2){u.x=a.x0+(a.to.x-a.x0)*w;u.z=a.z0+(a.to.z-a.z0)*w}},
  hit(u,a,L){let f=a.f&&arUp(a.f.isMe?P:a.f)&&Math.hypot(a.f.x-u.x,a.f.z-u.z)<3.500?a.f:arNear(u,u.x,u.z,3);if(koVis(u))sfx('sbCut');if(!f){if(u===P)P.charge=Math.max(P.charge,.6);return}arHit(u,f,18,{kb:1,stun:.35,k:'deathmark'});kStreak(f.x,f.z,a.face+.7,4,.7,.3,1.200,0xff5d78);
    const A=k2(),g=new THREE.Group(),r=kFloor(g,A.hex,A.mk(0xff5d78,.95),.08,1.500),m=kPart(g,A.shard,A.red,[0,3.900,0],[0,0,0],[.3,.55,.12],.03);const hp0=f.isMe?P.hp:f.hp;let b=false;
    arLive(u,3.050,t=>{const up=arUp(f.isMe?P:f);g.position.set(f.x,0,f.z);r.rotation.z=t*2;const k=1.500-.9*(t/3);r.scale.set(k,k,1);m.rotation.y=t*(3+t*4);arShow(g,f.x,f.z);if(!up)return true;
      if(!b&&t>=3){b=true;const lost=Math.max(0,hp0-(f.isMe?P.hp:f.hp)),n=Math.min(72,26+lost*.45);arHit(u,f,n,{x:f.x,z:f.z+.1,kb:0,k:'deathmark'});if(L>=10)for(const e of arPrey(u,f.x,f.z,3.200))if(e!==f)arHit(u,e,n*.6,{x:f.x,z:f.z,kb:6,k:'deathmark'});
        if(L>=5&&arUp(u))lumiHeal(u,n*.5/u.max,true);if(brNear(f.x,f.z)){sfx('sbUltBurst');ringFx(f.x,f.z,0xff5d78,.3,3.400,.4,.95);arBurst('sable',f.x,f.z,12,6);shake=Math.max(shake,.3)}return true}},g)},
  pose:(t,a)=>{const o=easeOut(clamp((t-.12)/.12));return{A:[-2+2.300*o,-.4+1.200*o],B:[-2+2.300*o,-.4+1.200*o],E:[-.6,-.6],s:[.35+.15*o,0],l:[-.8,.6],k:[.7,.3]}}});

/* Koa: the sea opens */
art('maelstrom',{name:'maelstrom',info:'a whirlpool opens under them. it drags everybody to the middle, then breaks',up:['the whirlpool follows them','every pull heals you'],
  reach:11,len:.7,at:.3,i:'<path d="M12 12a1.800 1.800 0 1 1 1.800 1.800c-3 0-5.600-2-5.600-5M12 12a5.400 5.400 0 0 1-5.400-5.400M20.600 9c1.600 6.600-2.600 11.600-8.600 11.600S3 16.600 3 12M20.600 9l1 3.400M20.600 9l-3 1.600M17.600 13.800A5.600 5.600 0 0 1 12 17.400"/>',
  hit(u,a,L){const p=arAim(u,a,11,6),R=5,A=k2(),g=arFlat(u,R,.3),sw=new THREE.Group();for(let i=0;i<4;i++)for(let j=0;j<5;j++){const q=i*1.571+j*.42,r=R*(1-j*.19);kPart(sw,A.shard,j%2?A.mk(0x7fe3ee,.85):arMat('koa',1),[Math.cos(q)*r,.12,Math.sin(q)*r],[0,-q,0],[.18,.1,.7-.07*j])}g.add(sw);kFloor(g,A.disc,A.mkFlat(0x103a5a,.7),.06,1.300);let x=p.x,z=p.z,s=.3;if(koVis(u))sfx('koCircle');
    arLive(u,4.500,(t,dt)=>{if(L>=5){const e=arNear(u,x,z,12);if(e){const d=Math.hypot(e.x-x,e.z-z);if(d>.4){x+=(e.x-x)/d*2.200*dt;z+=(e.z-z)/d*2.200*dt}}}g.position.set(x,0,z);sw.rotation.y+=dt*3.400;const k=easeOut(clamp(t/.3));g.scale.set(k,1,k);arShow(g,x,z);if(g.visible&&Math.random()<dt*26){const q=rnd(0,6.280),r=rnd(1,R);trail(x+Math.cos(q)*r,rnd(.1,.6),z+Math.sin(q)*r,'cyan',.5,1.700)}
      const l=arPrey(u,x,z,R);for(const e of l)arPull(u,e,x,z,3.400,dt);
      if((s-=dt)<=0){s=.5;for(const e of l){arHit(u,e,5.500,{x,z,kb:e.net?-5:0,k:'maelstrom'});if(L>=10)lumiHeal(u,.02,true)}if(l.length&&brNear(x,z))sfx('koSwim')}
      if(t>=4.450){for(const e of arArea(u,x,z,R,28,{kb:8,stun:.4,k:'maelstrom'}))koSoak(u,e);arBoom(u,x,z,R,true);if(brNear(x,z)){sfx('koFall');koDrops(x,z,20,8,10)}return true}},g)},pose:AP.slam});

/* Iris: no aiming, just light */
art('rainbow',{name:'rainbow storm',info:'four seconds of rapid fire at whoever is closest, while you keep walking',up:['the rounds go through','a second longer'],
  reach:12,len:4,at:.12,i:'<path d="M3 17.600a9 9 0 0 1 18 0M6.400 17.600a5.600 5.600 0 0 1 11.200 0M9.800 17.600a2.200 2.200 0 0 1 4.400 0M4 6.400l1.600 1.400M12 3v2M20 6.400l-1.600 1.400"/>',
  start(u,a,L){if(L>=10)a.len=5;a.s=.15;if(u===P)a.len0=a.len;if(koVis(u))sfx('irFocus')},
  tick(u,a,dt,L){if((a.s-=dt)>0)return;a.s=.12;const f=arNear(u,u.x,u.z,12.500);if(f){a.face=arFace(u,f);u.face=a.face}a.n=(a.n||0)+1;arBolt(u,'rainbow',{ang:(f?a.face:u.face)+rnd(-.05,.05),sp:34,far:13,n:3.300,r:.5,kb:1,pierce:L>=5,y:1.350,mesh:arShard(['sword','bow','kiln','veya','support'][a.n%5],1,[.1,.1,.55]),tr:['rose','cyan','gold','nature','gem'][a.n%5]});if(koVis(u)&&a.n%2)sfx('irHit')},
  pose:t=>({A:[-1.500,.1],B:[-1.450,.3],E:[-.15+.12*Math.sin(t*50),-.7],s:[.08+.04*Math.sin(t*50),.15]})});

/* Kiln: he brought a volcano */
art('eruption',{name:'eruption',info:'punch a volcano out of the ground. it rains lava on everybody around it',up:['it throws half as many bombs again','the volcano blows up at the end'],
  reach:8,len:.9,at:.45,stand:true,i:'<path d="M2.600 21h18.800L15.400 11H8.600ZM10 11l1 3 2-1.400 1 1.400 1-3M12 7.600V3M8 6 6.400 4M16 6l1.600-2"/>',
  hit(u,a,L){const p=arAim(u,a,6,3),g=new THREE.Group(),A=k2();kPart(g,new THREE.CylinderGeometry(.85,2.200,2.500,8),arMat('kiln',3),[0,1.200,0],[0,0,0],[1,1,1],.03);kPart(g,new THREE.CylinderGeometry(.7,.75,.3,8),A.mk(0xffb438,.95),[0,2.400,0]);for(let i=0;i<5;i++)kPart(g,A.shard,A.mk(0xff7a2e,.9),[Math.cos(i*1.257)*1.300,1.300,Math.sin(i*1.257)*1.300],[Math.sin(i*1.257)*.5,0,-Math.cos(i*1.257)*.5],[.12,1,.12]);g.position.set(p.x,0,p.z);let s=.35;
    arArea(u,p.x,p.z,2.800,20,{kb:7,stun:.4,k:'eruption'});arBoom(u,p.x,p.z,2.800,true);if(koVis(u))sfx('rumble');
    arLive(u,4.600,(t,dt)=>{const k=easeOut(clamp(t/.25))*clamp((4.600-t)/.25);g.scale.set(1,Math.max(.01,k),1);g.position.x=p.x+.04*Math.sin(t*40);arShow(g,p.x,p.z);if(g.visible&&Math.random()<dt*30)trail(p.x+rnd(-.5,.5),2.500+rnd(0,1.500),p.z+rnd(-.5,.5),'fire',.6,2);
      if((s-=dt)<=0&&t<4){s=L>=5?.27:.4;const l=arPrey(u,p.x,p.z,8.500).filter(e=>!e.isBox),e=l.length?l[Math.floor(Math.random()*l.length)]:null,q=rnd(0,6.280),r=rnd(3,7),x=e?e.x+rnd(-.4,.4):p.x+Math.cos(q)*r,z=e?e.z+rnd(-.4,.4):p.z+Math.sin(q)*r;arWarn(u,x,z,1.600,.6);const m=arShard('kiln',1,[.36,.4,.36],.03);
        arLive(u,1,(t2,d2,g2)=>{const w=clamp(t2/.6);m.position.set(p.x+(x-p.x)*w,2.500*(1-w)+Math.sin(w*Math.PI)*4.500+.2,p.z+(z-p.z)*w);m.rotation.x=t2*12;arShow(m,x,z);if(w>=1){for(const f of arArea(u,x,z,1.700,10.500,{kb:3,k:'eruption'}))arBurn(u,f);if(brNear(x,z)){sfx('knSlam');ringFx(x,z,0xff9a3c,.3,1.900,.35,.95);arBurst('kiln',x,z,5,3.500,.7)}return true}},m)}
      if(t>=4.550){if(L>=10){arArea(u,p.x,p.z,4.500,24,{kb:10,k:'eruption'});arBoom(u,p.x,p.z,4.500,true)}arBurst('kiln',p.x,p.z,12,5);return true}},g)},pose:AP.slam});

/* Saker: his whole family */
art('flock',{name:'the flock',info:'eight birds go after one foe, slow them and peck for four seconds, then strike together',up:['if that foe falls, they go for the next','twelve birds, and they peck faster'],
  reach:12,len:.6,at:.28,i:'<path d="M2.600 7c2 0 3.200.8 4.400 2.600C8.200 7.800 9.400 7 11.400 7M12.600 4c2 0 3.200.8 4.400 2.600C18.200 4.800 19.400 4 21.400 4M8 15.400c2 0 3.200.8 4.400 2.600 1.200-1.800 2.400-2.600 4.400-2.600"/>',
  hit(u,a,L){let f=a.f&&arUp(a.f.isMe?P:a.f)?a.f:arNear(u,u.x,u.z,12);if(!f){if(u===P)P.charge=Math.max(P.charge,.6);return}const n=L>=10?12:8,g=new THREE.Group(),bs=[];for(let i=0;i<n;i++){const b=new THREE.Group();kPart(b,k2().shard,arMat('vex',i%2?2:3),[0,0,0],[0,0,0],[.12,.1,.36]);b.w=[-1,1].map(s=>{const w=kPart(b,k2().shard,arMat('vex',i%2?1:4),[s*.3,0,0],[0,0,0],[.36,.03,.16]);return w});g.add(b);bs.push(b)}let x=u.x,z=u.z,s=.6;if(koVis(u))sfx('vxCall');
    arLive(u,4.500,(t,dt)=>{if(!arUp(f.isMe?P:f)){f=L>=5?arNear(u,x,z,12):null;if(!f)return true}const k=1-Math.exp(-7*dt);x+=(f.x-x)*k;z+=(f.z-z)*k;const fin=clamp((t-4.100)/.35);bs.forEach((b,i)=>{const q=t*(4+i%3)+i*6.283/n,r=(1.500+.4*Math.sin(t*6+i*2))*(1-fin)+.1,y=1.500+.7*Math.sin(t*3+i*1.700);b.position.set(x+Math.cos(q)*r,y,z+Math.sin(q)*r);b.rotation.y=-q;b.w.forEach((w,j)=>w.rotation.z=(j?1:-1)*.8*Math.sin(t*22+i))});arShow(g,x,z);
      if((s-=dt)<=0&&t<4.100){s=L>=10?.3:.42;arHit(u,f,6,{x,z,kb:0,k:'flock'});arSlow(u,f,.7);if(brNear(x,z))sfx('flap')}
      if(t>=4.450){arHit(u,f,18,{x,z,kb:4,stun:.4,k:'flock'});arBoom(u,f.x,f.z,2.200);arBurst('vex',f.x,f.z,10,5);return true}},g)},pose:AP.raise});

/* Lumi: morning, all at once */
art('dawn',{name:'daybreak',info:'a wave of light rolls out. it throws foes back and heals and shields every friend it passes',up:['a second, softer wave follows','friends cannot be hurt for a second'],
  reach:8,len:.9,at:.42,stand:true,i:'<path d="M2.400 18h19.200M6 18a6 6 0 0 1 12 0M12 8V4.600M5 10.600 3 8.600M19 10.600l2-2M8 21.400h8"/>',
  hit(u,a,L){const wave=(n,heal,first)=>{const x=u.x,z=u.z,A=k2(),g=new THREE.Group(),q=kPart(g,A.beam,A.mk(0xfff0a8,.5),[0,.7,0],[0,0,0],[1,1.400,1]),r=kFloor(g,A.ring,A.mk(0xabffdc,.95),.08,1),d=kFloor(g,A.disc,A.mk(0xfff6cc,.25),.06,1),took=new Set();g.position.set(x,0,z);if(koVis(u)){sfx('luMoon');if(u===P&&first)kitFlash('#fffbe5',.45,420)}
      arLive(u,.85,t=>{const R=9*easeOut(clamp(t/.8)),k=1-clamp((t-.5)/.35);q.scale.set(R,1.400,R);r.scale.set(R,R,1);d.scale.set(R,R,1);q.material.opacity=.5*k;r.material.opacity=k;d.material.opacity=.25*k;arShow(g,x,z);
        for(const e of arPrey(u,x,z,R)){if(took.has(e))continue;took.add(e);arHit(u,e,n,{x,z,kb:10,stun:first?.7:0,k:'dawn'})}
        for(const f of lumiFriends(u,R,x,z)){if(took.has(f))continue;took.add(f);lumiHeal(f,heal);arGuard(f,first?20:8);if(L>=10&&first&&!f.net){if(f===P)P.inv=Math.max(P.inv,1);else f.inv=1}}},g)};
    wave(40,.3,true);if(L>=5){let d=false;arLive(u,1.400,t=>{if(!d&&t>=.95&&arUp(u)){d=true;wave(20,.12,false)}})}},pose:AP.raise});
