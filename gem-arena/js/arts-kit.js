'use strict';
/* ================= arts, part 1: the third skills =================
   Each one is a different idea from the two skills the hero already had, but still their job. */

/* Kael, fighter: he stops swinging and waits for you to do it */
art('counter',{name:'ember counter',info:'raise the blade. the first hit is stopped, and you flash to whoever threw it',up:['every hit is stopped while you hold it','the answer cuts everybody around them'],
  cd:11,reach:6,len:1.15,at:0,stand:true,i:'<path d="M12 21.4V5.600M12 2.600l2.400 3.400v8.400H9.600V6ZM7 14.400h10M3 9.600a9.400 9.400 0 0 1 3-5.200M21 9.600a9.400 9.400 0 0 0-3-5.200"/>',
  start(u,a){a.t0=G.time;if(koVis(u)){sfx('kVoiceE');const g=arFlat(u,1.7,.16);arLive(u,1.15,(t,dt,g)=>{g.position.set(u.x,0,u.z);g.rotation.y+=dt*4;return(u===P?AR.me:u.act)!==a||a.out},g)}},
  tick(u,a,dt,L){
    if(a.out){const o=a.out;o.t+=dt;const w=easeOut(clamp(o.t/.12));if(!u.net){u.x=o.x0+(o.x-o.x0)*w;u.z=o.z0+(o.z-o.z0)*w}
      if(!o.hit&&o.t>=.12){o.hit=true;const f=o.f;if(koVis(u)){kStreak(f.x,f.z,a.face,4.2,.9,.3,1.2);kStreak(f.x,f.z,a.face+1.2,3.4,.6,.3,1);sfx('swing');sfx('slam')}arBurst('sword',f.x,f.z,7,4);arBoom(u,f.x,f.z,1.8);
        for(const e of L>=10?arPrey(u,f.x,f.z,3):[f])if(arUp(e.isMe?P:e))arHit(u,e,18,{kb:4,stun:.3,k:'counter'})}
      if(o.t>.4)a.t=Math.max(a.t,a.len);return}
    const by=u===P?a.was&&a.by:u.hitBy&&u.hitT>a.t0?u.hitBy:null;if(!by||u.isPeer)return;const f=by.isMe&&u!==P?BR.me:by;if(!arUp(f.isMe?P:f)||f===u||Math.hypot(f.x-u.x,f.z-u.z)>11)return;
    a.face=arFace(u,f);const d=Math.hypot(f.x-u.x,f.z-u.z),e=u===P?kitWallEnd(u.x,u.z,a.face,Math.max(0,d-1.3),24):brPath2(u,a.face,Math.max(0,d-1.3),24);a.out={t:0,x0:u.x,z0:u.z,x:e.x,z:e.z,f};if(u===P)P.inv=Math.max(P.inv,.45);else u.inv=.4;if(koVis(u))kStreak((u.x+e.x)/2,(u.z+e.z)/2,a.face,Math.max(2,d),.7,.25,1)},
  pose:(t,a)=>a.out?{A:[-1.2+1.6*clamp(a.out.t/.2),-.9+1.9*clamp(a.out.t/.2)],B:[.5,.4],E:[-.1,-.6],s:[.4,-.6],l:[-.7,.5],k:[.5,.2]}:{A:[-1.5,-.55],B:[-1.3,-.35],E:[-1.1,-1.2],s:[.12,.25],l:[-.35,.3],k:[.5,.4]}});

/* Wren, marksman: the way out */
art('swallow',{name:'swallow leap',info:'leap back and loose three arrows in a fan',up:['five arrows','the arrows go through and slow whoever they hit'],
  cd:8,reach:9,len:.46,at:.14,stand:true,i:'<path d="M20 5c-3 .4-5.400 2-7 4.600L4 12.400l5.400 1L12 19l2-6.200C17 11.400 19.400 8.800 20 5ZM3 20h7M5.400 17.600 3 20l2.400 2.400"/>',
  start(u,a){const e=u===P?kitWallEnd(u.x,u.z,a.face+Math.PI,5,20):brPath2(u,a.face+Math.PI,5,20);a.to=e;if(u===P)P.inv=Math.max(P.inv,.26);else u.inv=.24;if(koVis(u)){sfx('hop');ringFx(u.x,u.z,arHex('bow'),.3,1.7,.3,.9)}},
  tick(u,a){if(u.net)return;const w=easeOut(clamp(a.t/.34));u.x=a.x0+(a.to.x-a.x0)*w;u.z=a.z0+(a.to.z-a.z0)*w},
  hit(u,a,L){const n=L>=5?5:3;if(koVis(u))sfx('bow');for(let i=0;i<n;i++){const q=(i-(n-1)/2)*.17;arBolt(u,'swallow',{ang:a.face+q,sp:30,far:13,n:n===5?9:11,r:.6,pierce:L>=10,mesh:arShard('bow',1,[.12,.12,.75]),hit:e=>{if(L>=10)arSlow(u,e)}})}},
  pose:t=>{const w=clamp(t/.34);return{A:[-1.55,.1],B:[-1.5,.5],E:[-.1,-1.4],s:[-.35+.3*w,.35],l:[-1.1*(1-w),-.5*(1-w)],k:[1.2*(1-w),.8*(1-w)],y:1.5*Math.sin(w*Math.PI)}}});

/* Sol, support: hits foes, mends friends with every hit */
art('sundisc',{name:'sun disc',info:'throw a disc that jumps between three foes, then comes home and heals you and your friends for each one',up:['jumps to five foes','the disc brings home a shield as well'],
  cd:10,reach:9,len:.5,at:.24,i:'<circle cx="12" cy="12" r="4.200"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.900 4.900l2.200 2.200M16.900 16.900l2.200 2.200M19.100 4.900l-2.200 2.200M7.100 16.900l-2.200 2.200"/>',
  hit(u,a,L){const A=k2(),g=new THREE.Group();kPart(g,new THREE.CylinderGeometry(.5,.5,.12,8),arMat('support',1),[0,0,0],[0,0,0],[1,1,1],.03);for(let i=0;i<8;i++)kPart(g,A.shard,A.gold,[Math.cos(i*.785)*.6,0,Math.sin(i*.785)*.6],[0,-i*.785,0],[.2,.08,.1]);let n=0;if(koVis(u))sfx('magic');
    arHunter(u,'sundisc',{mesh:g,n:L>=5?5:3,r:9,sp:19,spin:16,bow:1.2,tr:'gold',step(e,i,x,z){n++;arHit(u,e,19,{x,z,kb:3,k:'sundisc'});arSlow(u,e,1);if(brNear(e.x,e.z)){sfx('knHit');ringFx(e.x,e.z,0xffe08a,.3,1.5,.28,.9)}},
      home(){if(!n)return;for(const f of lumiFriends(u,7)){lumiHeal(f,.045*n);if(L>=10)arGuard(f,12)}if(koVis(u))sfx('heal')}})},pose:AP.throw});

/* Veya, controller: something small that runs at them for her */
function arSprout(){const g=new THREE.Group(),A=k2();g.b=kPart(g,A.dome,arMat('veya',2),[0,.52,0],[0,0,0],[.42,.4,.42],.03);for(let i=0;i<4;i++)kPart(g,A.shard,arMat('veya',1),[Math.cos(i*1.57)*.2,1,Math.sin(i*1.57)*.2],[Math.sin(i*1.57)*.6,0,-Math.cos(i*1.57)*.6],[.1,.34,.16]);
  g.l=[-1,1].map(s=>kPart(g,A.shard,arMat('veya',3),[s*.2,.16,0],[0,0,0],[.1,.22,.12]));for(let i=0;i<5;i++)kPart(g,A.shard,arMat('veya',3),[Math.sin(i*1.25)*.42,.5,Math.cos(i*1.25)*.42],[0,i*1.25,1.57],[.07,.16,.07]);return g}
art('thornling',{name:'thornling',info:'plant a little monster of thorns. it runs at the nearest foe and bites until it bursts',up:['two of them','they burst twice as hard and leave poison burning'],
  cd:11,reach:11,len:.5,at:.26,i:'<path d="M12 21v-4M8.400 21h7.200M12 17a5.400 5.400 0 1 0 0-10.800A5.400 5.400 0 0 0 12 17ZM12 6.200C12 4 13.400 2.600 15.600 2.400M12 6.200C12 4.400 10.600 3 8.400 3M4 9l2.800 1M20 9l-2.800 1M4.400 15l2.600-1M19.600 15 17 14"/>',
  hit(u,a,L){if(koVis(u))sfx('vyCast');for(let i=0;i<(L>=5?2:1);i++){const g=arSprout();let x=u.x+Math.sin(a.face+(i-.5)*(L>=5?1.6:0))*1.3,z=u.z+Math.cos(a.face+(i-.5)*(L>=5?1.6:0))*1.3,bite=.3,tgt=null,look=0,face=a.face;if(brBad(x,z,.3)){x=u.x;z=u.z}ringFx(x,z,0x92fba5,.2,1.3,.35,.9);
    arLive(u,6,(t,dt)=>{const up=easeOut(clamp(t/.25));if((look-=dt)<=0||tgt&&!arUp(tgt.isMe?P:tgt)){look=.3;tgt=arNear(u,x,z,12)||null}
      if(tgt){const d=Math.hypot(tgt.x-x,tgt.z-z);face=Math.atan2(tgt.x-x,tgt.z-z);if(d>1.1){const nx=x+Math.sin(face)*7*dt,nz=z+Math.cos(face)*7*dt;if(!brInWall(nx,nz,.3)){x=nx;z=nz}}bite-=dt;if(d<1.7&&bite<=0){bite=.75;arHit(u,tgt,5,{x,z,kb:1,k:'thornling'});arSlow(u,tgt,.9);if(brNear(x,z))sfx('vyHit')}}
      const h=Math.abs(Math.sin(t*13));g.position.set(x,h*.22,z);g.rotation.set(bite>.6?.5:0,face,0);g.scale.set(up,up*(1-.12*(1-h)),up);g.l[0].rotation.x=Math.sin(t*13)*.8;g.l[1].rotation.x=-Math.sin(t*13)*.8;arShow(g,x,z);
      if(t>=5.95||!arUp(u)){for(const e of arArea(u,x,z,2.1,L>=10?20:10,{kb:4,k:'thornling'}))if(L>=10)arBurn(u,e);arBurst('veya',x,z,8,4,.8);if(brNear(x,z)){sfx('vyCrush');ringFx(x,z,0x92fba5,.3,2.3,.35,.95)}return true}},g)}},pose:AP.slam});

/* Rook, controller: hold a place without standing in it */
function arCoil(){const g=new THREE.Group(),A=k2();kPart(g,new THREE.CylinderGeometry(.42,.6,.35,6),arMat('rook',3),[0,.18,0],[0,0,0],[1,1,1],.03);for(let i=0;i<3;i++)kPart(g,new THREE.TorusGeometry(.32-.06*i,.08,5,8),arMat('rook',2),[0,.55+i*.32,0],[Math.PI/2,0,0]);kPart(g,new THREE.CylinderGeometry(.1,.14,1.3,6),arMat('rook',4),[0,.9,0]);g.o=kPart(g,A.shard,arMat('rook',0),[0,1.85,0],[0,0,0],[.3,.42,.3],.03);return g}
art('coil',{name:'storm coil',info:'set down a coil that shocks the nearest foe for 7 seconds',up:['shocks a third faster','it slows them, and blows up at the end'],
  cd:12,reach:10,len:.46,at:.2,i:'<path d="M8 21h8M9 21v-3h6v3M8.400 14.800h7.200M9 11.800h6M9.600 8.800h4.800M12 18V7M12 2.200l2 2.600-2 2.400-2-2.400ZM18.600 4.400l2 1.600-1.800 1 2 1.800M5.400 4.400l-2 1.600 1.800 1-2 1.800"/>',
  hit(u,a,L){const p=arAim(u,{...a,f:null},2,2),g=arCoil();g.position.set(p.x,0,p.z);let s=.5;const src={x:p.x,z:p.z},R=8;if(koVis(u)){sfx('rkPylon');ringFx(p.x,p.z,0xffd966,.3,2,.4,.9)}
    arLive(u,7,(t,dt)=>{const up=easeOut(clamp(t/.22));g.scale.set(up,up,up);g.o.rotation.y=t*4;g.o.position.y=1.85+.08*Math.sin(t*5);arShow(g,p.x,p.z);if((s-=dt)<=0){const e=arNear(u,p.x,p.z,R);if(e){s=L>=5?.4:.58;rkZap(src,e,L>=10);arHit(u,e,6.5,{x:p.x,z:p.z,kb:1,k:'coil'});if(L>=10)arSlow(u,e,.9);if(brNear(p.x,p.z))sfx('rkZap')}else s=.1}
      if(t>=6.95){if(L>=10){arArea(u,p.x,p.z,2.8,16,{kb:6,k:'coil'});arBoom(u,p.x,p.z,2.800)}arBurst('rook',p.x,p.z,6,3,.8);return true}},g)},pose:AP.slam});

/* Bram, tank: he arrives */
art('quakeleap',{name:'quake leap',info:'jump on them. the landing slows everybody close by',up:['the ground breaks a second time, wider','you land behind a shield'],
  cd:10,reach:8.500,len:.82,at:.6,stand:true,i:'<path d="M3 20.600h18M5 17.200l2.400 1.600M19 17.200l-2.400 1.600M12 18V9.400M8.600 12.600 12 9.400l3.400 3.200M4 9.600C6 4.800 9 2.800 12 2.800s6 2 8 6.800" transform="matrix(1 0 0 -1 0 22.600)"/><path d="M3 21.400h18"/>',
  start(u,a){a.to=arAim(u,a,8,5);if(u===P)P.inv=Math.max(P.inv,.2);arWarn(u,a.to.x,a.to.z,3,.6);if(koVis(u))sfx('bmCharge')},
  tick(u,a){if(u.net)return;const w=clamp((a.t-.08)/.52);if(a.t<=.62){u.x=a.x0+(a.to.x-a.x0)*w;u.z=a.z0+(a.to.z-a.z0)*w}},
  hit(u,a,L){const{x,z}=a.to;for(const e of arArea(u,x,z,3,26,{kb:6,stun:.25,k:'quakeleap'}))arSlow(u,e);arBoom(u,x,z,3,true);for(let i=0;i<9;i++)arSpire('bram',x+Math.cos(i*.7)*2.2,z+Math.sin(i*.7)*2.200,rnd(.8,1.3),.36,.7);if(L>=10)arGuard(u,20);
    if(L>=5){let d=false;arLive(u,.6,t=>{if(d||t<.4)return;d=true;arArea(u,x,z,4.600,12,{kb:5,k:'quakeleap'});arBoom(u,x,z,4.600);for(let i=0;i<14;i++)arSpire('bram',x+Math.cos(i*.45)*3.900,z+Math.sin(i*.45)*3.900,rnd(.6,1),.3,.6)})}},
  pose:t=>{const w=clamp((t-.08)/.52),d=clamp((t-.6)/.1);return{A:[-2.6*(1-d)-.5*d,.5],B:[-2.6*(1-d)-.500*d,.5],E:[-.6,-.6],s:[-.25*(1-d)+.6*d,0],l:[-1*(1-d)-.4*d,-.6*(1-d)+.4*d],k:[1.3*(1-d)+.7*d,1*(1-d)+.6*d],y:3.2*Math.sin(w*Math.PI)*(d?0:1)}}});

/* Sable, assassin: she is over there, and also here */
function arShade(u){const g=new THREE.Group(),A=k2(),m=A.mkFlat(0x2a1838,.86),r=A.mk(0xff5d78,.9);kPart(g,A.dome,m,[0,1.95,0],[0,0,0],[.44,.46,.44]);kPart(g,A.shard,m,[0,1.15,0],[0,0,0],[.46,.62,.34]);for(const s of[-1,1]){kPart(g,A.shard,m,[s*.2,.4,0],[0,0,s*.06],[.16,.46,.16]);const h=new THREE.Group();h.position.set(s*.48,1.4,0);kPart(h,A.shard,m,[0,-.3,0],[0,0,0],[.13,.38,.13]);kPart(h,A.shard,r,[0,-.66,.28],[1.3,0,0],[.07,.42,.05]);g.add(h);(g.h=g.h||[]).push(h)}return g}
function arSwap(u){const q=AR.twins.get(u);if(!q||u.net)return;AR.twins.delete(u);q.used=true;const x=u.x,z=u.z;sbPuff(x,z,7,.9);sbPuff(q.x,q.z,7,.9);u.x=q.x;u.z=q.z;u.vx=u.vz=u.kx=u.kz=0;if(u===P){P.inv=Math.max(P.inv,.3);kitCD('twin',Math.max(2,q.cd))}else u.inv=.3;q.x=x;q.z=z;if(koVis(u))sfx('sbStep');
  if(q.L>=10){arArea(u,x,z,2.600,18,{kb:5,k:'twin'});arBoom(u,x,z,2.600)}}
art('twin',{name:'shadow twin',info:'leave a shadow that cuts whoever comes near. press again to trade places with it',up:['the shadow hunts them down','trading places blows up the spot you left'],
  cd:11,reach:7,len:.32,at:.12,i:'<path d="M9 21c-3 0-5-1-5-3.600C4 13 6 11.600 9 11.600s5 1.400 5 5.800c0 2.600-2 3.600-5 3.600ZM9 11.600a4.200 4.200 0 1 0 0-8.400 4.200 4.200 0 0 0 0 8.400ZM15 3.600a4.200 4.200 0 0 1 0 7.600M17.400 12.400c1.800 1 2.600 2.600 2.600 5 0 1.600-.8 2.600-2 3.200"/>',
  hit(u,a,L){const g=arShade(u),q={x:u.x,z:u.z,L,cd:0,used:false};let s=.3,face=a.face,sw=0;if(u===P)P.acd.twin=.35;AR.twins.set(u,q);sbPuff(q.x,q.z,8,1);if(koVis(u))sfx('sbVeil');
    arLive(u,4.500,(t,dt)=>{const e=arNear(u,q.x,q.z,L>=5?8:3);sw=Math.max(0,sw-dt);if(e){face=Math.atan2(e.x-q.x,e.z-q.z);const d=Math.hypot(e.x-q.x,e.z-q.z);if(L>=5&&d>1.5){const nx=q.x+Math.sin(face)*6*dt,nz=q.z+Math.cos(face)*6*dt;if(!brInWall(nx,nz,.4)){q.x=nx;q.z=nz}}if((s-=dt)<=0&&d<3){s=.5;sw=.22;arHit(u,e,5,{x:q.x,z:q.z,kb:1,k:'twin'});if(brNear(q.x,q.z)){sfx('sbCut');kStreak(e.x,e.z,face+rnd(-.8,.8),2.400,.4,.2,1.2,0xff5d78)}}}
      const k=clamp(t/.2)*clamp((4.500-t)/.3);g.position.set(q.x,0,q.z);g.rotation.y=face;g.scale.setScalar(Math.max(.01,k));g.h.forEach((h,i)=>h.rotation.x=-1.1-1.400*Math.sin(sw/.22*Math.PI)*(i?1:.6));arShow(g,q.x,q.z);
      if(u===P&&!q.used)q.cd=ART.twin.cd*CDM()*FG_CD[L]-t;
      if(!u.net&&u!==P&&!q.used&&t>1&&u.hp<u.max*.4)arSwap(u);
      if(t>=4.450||!arUp(u)){sbPuff(q.x,q.z,6,.8);if(AR.twins.get(u)===q){AR.twins.delete(u);if(u===P)kitCD('twin',Math.max(1,q.cd))}return true}},g)},pose:t=>({A:[-1.2,.9],B:[-1.2,.9],E:[-.9,-.9],s:[.3,0],l:[-.4,.4],k:[.6,.4]})});

/* Koa, fighter: up you go */
art('bubble',{name:'riptide bubble',info:'throw a bubble. the first foe it meets floats in it, then it bursts',up:['the burst soaks and hits everybody around','two bubbles'],
  cd:10,reach:10,len:.46,at:.22,i:'<circle cx="12" cy="12.400" r="8.400"/><path d="M8 9.400A5 5 0 0 1 11 7.400M12 9.600v5.400M9.800 12.800 12 15l2.200-2.200M20.400 3v.200M17.600 2.400v.200"/>',
  hit(u,a,L){if(koVis(u))sfx('koBreach');for(let i=0;i<(L>=10?2:1);i++){const A=k2(),mk=()=>{const g=new THREE.Group();kPart(g,A.dome,A.mk(0x7fe3ee,.4));kPart(g,A.dome,A.mkFlat(0xbfe6ee,.24),[0,0,0],[0,0,0],[.94,.94,.94]);kPart(g,A.shard,A.mk(0xffffff,.9),[-.4,.45,.4],[0,0,0],[.12,.2,.08]);return g},g=mk();g.scale.setScalar(.7);
    arBolt(u,'bubble',{ang:a.face+(L>=10?(i?.16:-.16):0),sp:14,far:12,n:10,r:.95,kb:0,stun:1,mesh:g,tr:'cyan',trs:1.2,hit(e){const b=mk();let done=false;sfx('koHit');
      arLive(u,1.350,t=>{const o=e.isMe?P:e,up=Math.sin(clamp(t/1.250)*Math.PI);b.position.set(e.x,1.2+up*1.4,e.z);b.scale.setScalar(1.500*easeOut(clamp(t/.15))*(1+.04*Math.sin(t*14)));arShow(b,e.x,e.z);if(!e.net&&!o.hop&&(e.isMe||e.isBot))o.hopY=up*1.400;
        if(!done&&(t>=1.250||!arUp(e.isMe?P:e))){done=true;if(!e.net&&!o.hop)o.hopY=0;arHit(u,e,16,{kb:0,k:'bubble'});if(L>=5)for(const q of arPrey(u,e.x,e.z,2.8)){if(q!==e)arHit(u,q,14,{x:e.x,z:e.z,kb:5,k:'bubble'});koSoak(u,q)}else koSoak(u,e);if(brNear(e.x,e.z)){sfx('koBreak');koDrops(e.x,e.z,10,5,7);ringFx(e.x,e.z,0x7fe3ee,.3,2.400,.35,.95)}return true}},b)}})}},pose:AP.throw});

/* Iris, marksman: one shot that becomes many */
art('starburst',{name:'starburst',info:'lob a prism. it lands hard and sprays six rays of light',up:['ten rays','the rays go through and slow'],
  cd:9,reach:11,len:.5,at:.26,i:'<path d="M12 8.400 15 12l-3 3.600L9 12ZM12 2v3.400M12 18.600V22M2 12h4M18 12h4M5 5l2.600 2.600M16.400 16.400 19 19M19 5l-2.600 2.600M7.600 16.400 5 19"/>',
  hit(u,a,L){const p=arAim(u,a,11,8),g=arShard('iris',1,[.34,.5,.34],.03),x0=u.x,z0=u.z;arWarn(u,p.x,p.z,2.400,.55);if(koVis(u))sfx('irKick');
    arLive(u,1,t=>{const w=clamp(t/.55);g.position.set(x0+(p.x-x0)*w,1.3+Math.sin(w*Math.PI)*3.2-w*.8,z0+(p.z-z0)*w);g.rotation.set(t*9,t*7,0);arShow(g,p.x,p.z);if(Math.random()<.5)trail(g.position.x,g.position.y,g.position.z,'cyan',.3,1);
      if(w>=1){arArea(u,p.x,p.z,2.400,20,{kb:4,k:'starburst'});arBoom(u,p.x,p.z,2.400);arBurst('iris',p.x,p.z,8,4,.8);const n=L>=5?10:6;for(let i=0;i<n;i++)arBolt(u,'starburst',{x:p.x,z:p.z,ang:a.face+i/n*6.283+.3,sp:22,far:6,n:7,r:.5,pierce:L>=10,mesh:arShard('iris',i%2?0:2,[.1,.1,.6]),hit:e=>{if(L>=10)arSlow(u,e)}});return true}},g)},pose:AP.throw});

/* Kiln, tank: standing next to him is the mistake */
art('furnace',{name:'open furnace',info:'a shield of 24, and four seconds of heat that burns everybody close to you. it ends with a blast',up:['a shield of 36','the blast sets them on fire and throws them off'],
  cd:13,reach:4,len:.5,at:.24,i:'<path d="M12 21.400c-4.200 0-7-2.600-7-6.400 0-3 2-4.600 3-7 1 1 1.400 2 1.400 3.200C11 9.600 12.200 6.600 11 2.600c4.200 2 8 6.600 8 12 0 4-2.800 6.800-7 6.800ZM12 21.400c-1.800 0-3-1.200-3-3s1.600-2.600 3-4.800c1.400 2.200 3 3 3 4.800s-1.200 3-3 3Z"/>',
  hit(u,a,L){const g=arFlat(u,2.700,.2);arGuard(u,L>=5?36:24);if(koVis(u))sfx('knSizzle');let s=.2;arLive(u,4,(t,dt)=>{if(!arUp(u))return true;g.position.set(u.x,0,u.z);g.rotation.y=t*1.4;const p=1+.05*Math.sin(t*12);g.scale.set(p,1,p);arShow(g,u.x,u.z);if(g.visible&&Math.random()<dt*34){const q=rnd(0,6.28),r=rnd(.6,2.500);trail(u.x+Math.cos(q)*r,rnd(.1,.6),u.z+Math.sin(q)*r,'fire',.5,1.600)}
      if((s-=dt)<=0){s=.5;arArea(u,u.x,u.z,2.700,4.500,{kb:0,k:'furnace'})}
      if(t>=3.950){for(const e of arArea(u,u.x,u.z,3.500,16,{kb:L>=10?12:5,k:'furnace'}))if(L>=10)arBurn(u,e);arBoom(u,u.x,u.z,3.500,true);arBurst('kiln',u.x,u.z,12,5);return true}},g)},pose:AP.raise});

/* Saker, assassin: the wind carries them where they do not want to be */
function arTwist(c,h,r){const g=new THREE.Group(),A=k2();g.r=[];for(let i=0;i<6;i++){const w=r*(.35+.65*i/5),q=new THREE.Group();q.position.y=.2+i*h/6;for(let j=0;j<3;j++)kPart(q,new THREE.TorusGeometry(w,.09+.02*i,4,8,1.500),j%2?A.mk(arCol(c)[1],.6):arMat(c,j?2:1),[0,0,0],[Math.PI/2,0,j*2.094]);g.add(q);g.r.push(q)}return g}
art('updraft',{name:'updraft',info:'a whirlwind walks away from you and carries off whoever it catches',up:['a wider wind','it turns round and comes back'],
  cd:11,reach:9,len:.44,at:.18,i:'<path d="M4 4.600h16M6 8.600h12.400M8 12.600h8.600M10 16.600h5M11.600 20.400h1.600"/>',
  hit(u,a,L){const R=L>=5?2.300:1.700,g=arTwist('vex',3.400,R),s=Math.sin(a.face),c=Math.cos(a.face);let x=u.x+s,z=u.z+c,tk=0,dir=1;const T=L>=10?3.600:2.200,on=new Set();if(koVis(u))sfx('vxFan');
    arLive(u,T,(t,dt)=>{if(L>=10&&t>1.800)dir=-1;const nx=x+s*6.500*dir*dt,nz=z+c*6.500*dir*dt;if(!brInWall(nx,nz,.3)&&Math.max(Math.abs(nx),Math.abs(nz))<BR_ARENA-1){x=nx;z=nz}g.position.set(x,0,z);g.r.forEach((q,i)=>{q.rotation.y+=dt*(9-i*.6);q.position.x=.18*Math.sin(t*5+i*.7)});const k=clamp(t/.2)*clamp((T-t)/.25);g.scale.set(k,Math.max(.01,k),k);arShow(g,x,z);if(g.visible&&Math.random()<dt*24)trail(x+rnd(-R,R),rnd(.1,2),z+rnd(-R,R),'rose',.5,1.200);
      const l=arPrey(u,x,z,R);for(const e of l){on.add(e);arPull(u,e,x+s*.8*dir,z+c*.8*dir,10,dt)}if((tk-=dt)<=0){tk=.3;for(const e of l)arHit(u,e,4.500,{x,z,kb:e.net?-3:0,k:'updraft'});if(l.length&&brNear(x,z))sfx('flap')}
      if(t>=T-.05){for(const e of l)arHit(u,e,8,{x,z,kb:10,k:'updraft'});return true}},g)},pose:AP.throw});

/* Lumi, support: a thread between you and them, and life runs along it */
art('thread',{name:'silver thread',info:'tie yourself to a foe. the thread drains them, slows them and heals you and a friend until they get away',up:['ties two foes at once','whoever is still tied at the end is wrapped up for a moment'],
  cd:11,reach:8.500,len:.46,at:.2,i:'<path d="M4.600 4.600m-2.600 0a2.600 2.600 0 1 0 5.200 0a2.600 2.600 0 1 0-5.200 0M19.400 19.400m-2.600 0a2.600 2.600 0 1 0 5.200 0a2.600 2.600 0 1 0-5.200 0M7 6.400c5 1.600 1.200 5 5 5.600s0 4 5 5.600"/>',
  hit(u,a,L){const l=[];if(a.f&&arUp(a.f.isMe?P:a.f)&&Math.hypot(a.f.x-u.x,a.f.z-u.z)<10)l.push(a.f);const not=new Set(l);while(l.length<(L>=5?2:1)){const e=arNear(u,u.x,u.z,9,not);if(!e)break;l.push(e);not.add(e)}if(koVis(u))sfx('luSilk');
    for(const e of l){const A=k2(),g=new THREE.Group(),b=[];for(let i=0;i<9;i++)b.push(kPart(g,A.shard,i%2?A.mk(0xabffdc,.95):arMat('lumi',1),[0,0,0],[0,0,0],[.1,.1,.34]));let s=.15;
      arLive(u,3.500,(t,dt)=>{const d=Math.hypot(e.x-u.x,e.z-u.z);if(!arUp(u)||!arUp(e.isMe?P:e)||d>11||t>.3&&!brClear(u.x,u.z,e.x,e.z)){if(brNear(u.x,u.z))sfx('luFlit');return true}
        const f=Math.atan2(e.x-u.x,e.z-u.z);b.forEach((m,i)=>{const w=(i+1)/10,v=Math.sin(t*9+i*1.1)*.16*Math.sin(w*Math.PI);m.position.set(u.x+(e.x-u.x)*w+Math.cos(f)*v,1.250+Math.sin(w*Math.PI)*.35+v*.5,u.z+(e.z-u.z)*w-Math.sin(f)*v);m.rotation.y=f;m.scale.z=d*.052});arShow(g,u.x,u.z);
        if((s-=dt)<=0){s=.35;arHit(u,e,3,{kb:0,k:'thread'});arSlow(u,e,.6);for(const q of lumiFriends(u,7).slice(0,2))lumiHeal(q,.009,true)}
        if(t>=3.450&&L>=10){arHit(u,e,6,{kb:0,stun:.9,k:'thread'});if(brNear(e.x,e.z)){sfx('luWrap');ringFx(e.x,e.z,0xabffdc,.3,1.800,.35,.95)}}},g)}},pose:AP.raise});
