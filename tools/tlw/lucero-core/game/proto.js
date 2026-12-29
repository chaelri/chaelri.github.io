/* This file runs only in the local Lucero test build. Each match owns its iframe. */
function royaleLab(mode, heroId, auto) {
  const gold=0xffce36, lemon=0xe9ff3d, red=0xff453d, ink=0x281835;
  const me=u=>u===P?BR.me:u, body=u=>u?.isMe?P:u, model=u=>u===P?hero.g:u.g;
  const alive=()=>[P,...BR.bots].filter(u=>u.hp>0&&(u===P?P.alive:u.state!=='dead'));
  const dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z), angle=(a,b)=>Math.atan2(b.x-a.x,b.z-a.z);
  const offset=(p,a,d)=>({x:p.x+Math.sin(a)*d,z:p.z+Math.cos(a)*d});
  const say=(p,s)=>popNum(p.x,3.3,p.z,s,'say','#fff27b');
  const lab=window.lab={mode,events:{},count(k){this.events[k]=(this.events[k]||0)+1}};
  brFillMap=brRestock=crownWatch=spillHero=bountyTick=()=>{};
  setFps('60');
  const roster=['cade','wren','bram','arlo','veya','lumi','kest'];
  window.__lucero.startMatch({hero:heroId,mode:'arena',arena:'court',mutator:'standard',auto,sharp:1,
    foes:roster.filter(h=>h!==heroId).slice(0,5).map(hero=>({hero,level:1,soft:.78}))});
  const party=[P,...BR.bots];
  if(mode===8)for(let i=party.length-1;i>1;i--){
    const j=1+Math.floor(Math.random()*i);[party[i],party[j]]=[party[j],party[i]];
  }
  party.forEach((u,i)=>{
    const a=i*Math.PI/3, q=brSpot(Math.sin(a)*10,Math.cos(a)*10,2,1);
    Object.assign(u,{x:q.x,z:q.z,face:a+Math.PI,mass:1,heat:0,powerLab:0,oldX:q.x,oldZ:q.z});
  });
  camT.set(P.x,0,P.z);
  BR.phases.forEach(p=>{p.wait*=.78;p.shrink*=.85});
  BR.storm.t=BR.phases[0].wait;
  const end=brEnd;
  brEnd=won=>{end(won);setTimeout(()=>window.results(won,BR.place,BR.kills),won?1900:1250)};
  let time=0,next=1.2,event=null,prize=null,wall=null,beat=0,edge=18,layer=4;
  const root=new Group();scene.add(root);
  function mesh(geo,c,lit=false,parent=root){
    const mat=lit?new MeshLambertMaterial({color:c}):new MeshBasicMaterial({color:c,toneMapped:false,side:2});
    const m=new Mesh(geo,mat);parent.add(m);return m;
  }
  function at(m,p,y=.12){m.position.set(p.x,y,p.z);return m}
  function disc(c,inner=0,alpha=1){
    const m=mesh(inner?new RingGeometry(inner,1,64):new CircleGeometry(1,64),c);
    m.rotation.x=-Math.PI/2;m.material.transparent=true;m.material.opacity=alpha;m.material.depthWrite=false;m.renderOrder=inner?6:4;return m;
  }
  const area=disc(ink,0,.58),rim=disc(gold,.94),pulse=disc(0xffffff,.96);
  const jewel=(a,b,geo)=>{const m=new Mesh(geo,gemMat(a,b,1.6));addHull(m,.045,OL_BLACK);root.add(m);return m};
  const crystal=jewel('#fff593','#e47b16',new IcosahedronGeometry(1,0));
  const pillar=jewel('#90fff9','#2255a5',new CylinderGeometry(.85,1.18,4,7));
  const rock=jewel('#8cfff9','#5230bf',new IcosahedronGeometry(2.2,1));
  const track=mesh(new BoxGeometry(4.6,.04,67),red);track.material.transparent=true;track.material.opacity=.42;
  const rails=[-1,1].map(()=>mesh(new BoxGeometry(.12,.05,67),gold));
  const spikes=Array.from({length:9},(_,i)=>jewel('#c2faff','#6837c6',new ConeGeometry(.75,3+(i%3),5)));
  const trailDots=Array.from({length:14},()=>mesh(new IcosahedronGeometry(.45,0),0x74513d,true));
  const star=new Group();root.add(star);
  for(let i=0;i<5;i++){
    const a=i*Math.PI*.4,m=mesh(new ConeGeometry(.49,1.22,4),i%2?0xffde20:lemon,false,star);
    m.rotation.z=a;m.position.set(-Math.sin(a)*.51,Math.cos(a)*.51,0);
  }
  mesh(new OctahedronGeometry(.56),0xfffcce,false,star);
  const hide=()=>{for(const m of [area,rim,pulse,crystal,rock,track,...rails,...spikes,...trailDots])m.visible=false};
  hide();pillar.visible=star.visible=false;
  function zone(p,r,c,progress){
    area.visible=rim.visible=pulse.visible=true;
    at(area,p).scale.setScalar(r*(mode===1?.15+.85*progress:1));area.material.color.set(mode===1?ink:c);
    area.material.opacity=mode===1?.36+.48*progress:.21+.08*Math.sin(time*12);
    at(rim,p,.16).scale.setScalar(r);rim.material.color.set(c);
    at(pulse,p,.18).scale.setScalar(r*Math.max(.02,progress));
  }
  function boom(p,r,c=gold){
    ringFx(p.x,p.z,c,.2,r+1,.42,1);ringFx(p.x,p.z,0xffffff,.2,r,.28,.9);
    if(brNear(p.x,p.z)){shake=Math.max(shake,.38);hs(.07);sfx('slam')}
    for(let i=0;i<12;i++){const a=i*Math.PI/6;iceShard(p.x,.4,p.z,[c,0xffffff],.85,Math.sin(a)*6,6+i%4,Math.cos(a)*6,.7)}
  }
  function eliminate(u){
    if(BR.over||BR.fin||u.hp<=0)return;
    lab.count('hazardKO');u.hp=0;
    if(u===P){renderHp();BR.lastBy=null;brLose()}else brFell(u,null);
  }
  const rolling=u=>u===P?P.roll>0:u.rollT>0;
  function blast(p,r){boom(p,r);for(const u of alive())if(dist(u,p)<r&&!rolling(u))eliminate(u)}
  function clearWall(w){const i=BR_WALLS.indexOf(w);if(i>=0)BR_WALLS.splice(i,1)}
  function drop(p){prize={x:p.x,z:p.z};star.visible=true;at(star,p,1.35);sfx('crown');lab.count('drop')}
  function loot(){
    if(!prize)return;
    star.rotation.y=.65*Math.sin(time*3);star.position.y=1.35+.23*Math.sin(time*5);
    for(const u of alive())if(!u.armed&&dist(u,prize)<1.55){
      if(mode===5)u.armed=true;else u.boost=time+6;
      say(u,mode===5?'ONE SHOT':'+60%');lab.count('pickup');sfx('sigGold');
      prize=null;star.visible=false;break;
    }
  }
  const tiles=[];
  if(mode===3){
    BR.phases=[];BR.stillZone=true;BR.storm.r=BR.storm.nr=90;BR_MAP.g.visible=false;document.getElementById('brMap').style.setProperty('display','none','important');
    BR_WALLS.length=BR_SEGS.length=BR_BUSH.length=0;brMapTick=()=>{};
    const sky=mesh(new PlaneGeometry(350,350),0x85c8fc);sky.rotation.x=-Math.PI/2;sky.position.y=-16;
    const slab=new BoxGeometry(3.95,1.6,3.95);
    for(let x=-4;x<=4;x++)for(let z=-4;z<=4;z++){
      const c=(x+z)%2?0xb39267:0xc7ab81,m=mesh(slab,c,true);
      m.position.set(x*4,-.8,z*4);m.receiveShadow=true;
      tiles.push({m,c,l:Math.max(Math.abs(x),Math.abs(z)),x:x*4,z:z*4});
    }
    next=3;
  }
  function crumble(){
    const t=time-next;
    if(t>=0&&layer>=0&&lab.warnLayer!==layer){lab.warnLayer=layer;sfx('rumble');say(P,'EDGE FALLING')}
    if(t>=0&&layer>=0){
      for(const q of tiles)if(q.l===layer){
        q.m.material.color.set(Math.sin(t*13)>0?gold:0xff832f);
        q.m.position.y=-.8+.09*Math.sin(t*37+q.x);
        if(t>=3)q.fell=time;
      }
      if(t>=3){edge-=4;layer--;next+=layer===0?20:13;sfx('rumble');lab.count('collapse')}
    }
    for(const q of tiles)if(q.fell&&q.m.visible){
      const f=time-q.fell;q.m.position.y=-.8-15*f*f;q.m.rotation.x=f*.7;q.m.rotation.z=f*Math.sign(q.x);
      if(f>1.2)q.m.visible=false;
    }
    for(const u of alive())if(Math.max(Math.abs(u.x),Math.abs(u.z))>edge)eliminate(u);
  }
  /* Court masonry is batched. Remove only triangles belonging to the struck obstacle. */
  function smash(w){
    clearWall(w);lab.count('wall');boom(w,2,0x76f4ef);
    BR_MAP.g.traverse(m=>{
      if(!m.isMesh||m.isInstancedMesh||m.geometry.index)return;
      const a=m.geometry.attributes.position;if(!a)return;
      for(let i=0;i<a.count;i+=3){
        const x=(a.getX(i)+a.getX(i+1)+a.getX(i+2))/3,z=(a.getZ(i)+a.getZ(i+1)+a.getZ(i+2))/3;
        if(Math.abs(x-w.x)<w.hw+.55&&Math.abs(z-w.z)<w.hd+.55&&a.getY(i)+a.getY(i+1)+a.getY(i+2)>.08){
          for(let j=0;j<3;j++)a.setY(i+j,-3);a.needsUpdate=true;
        }
      }
    });
  }
  const prey=u=>{for(let i=1;i<party.length;i++){const v=party[(party.indexOf(u)+i)%party.length];if(v.hp>0&&v.state!=='dead')return v}};
  if(mode===8){
    const kill=royaleOnKill;
    royaleOnKill=(e,quiet)=>{
      const by=quiet?body(e.by):P;
      if(by&&party.includes(by)&&by.hp>0&&e.isBot){
        const i=party.indexOf(by),ordered=party.slice(i+1).concat(party.slice(0,i));
        if(ordered.find(v=>v===e||v.hp>0&&v.state!=='dead')===e){
          by.hp=by.max;if(by===P){P.charge=1;renderHp()}else by.ult=1;
          say(by,'FULL HEAL + ULT');lab.count('bounty');sfx('crown');
        }
      }
      return kill(e,quiet);
    };
  }
  const arrow=new Group();root.add(arrow);arrow.visible=mode===8;arrow.scale.setScalar(1.35);
  for(const side of [-1,1]){
    const m=mesh(new BoxGeometry(.26,.16,1.12),lemon,false,arrow);
    m.position.set(side*.34,0,0);m.rotation.y=-side*.77;
  }
  const basic=['fang','swing','shot','spit','jab','mote','maul','slash'];
  function cast(u,ult=false){
    u.castAt=time;u.castUlt=ult;u.heat+=5;
    if(mode===5&&u.armed&&!ult){u.armed=false;u.lethal=time+1.65;lab.count('fired');say(u,'FIRE')}
    if(mode===6&&event?.moving&&dist(u,event)<6.5&&time>=(event.lock||0)){
      const target=alive().filter(v=>v!==u).sort((a,b)=>dist(a,event)-dist(b,event))[0];
      event.a=target?angle(event,target):angle(u,event);event.lock=time+.55;event.owner=u;
      boom(event,2,lemon);lab.count('deflect');say(u,'DEFLECT');
    }
  }
  const act=brAct;
  brAct=(u,k,f)=>{const r=act(u,k,f);if(!basic.includes(k))cast(u,k==='ult');else u.heat+=2;return r};
  let cds={},ults=0;
  function playerCast(){
    if(P.slots.some(k=>(P.acd[k]||0)>(cds[k]||0)+.35))cast(P);
    if(BR.ults>ults)cast(P,true);
    ults=BR.ults;cds={...P.acd};
  }
  const low=u=>1-clamp(u.hp/u.max);
  const speed=u=>mode===9?1+low(u)*.62:mode===10?1/Math.sqrt(u.mass):mode===2?1+u.powerLab*.5:1;
  function damage(u,v,n,skill,ult){
    if(!u||!v||!n||!party.includes(u)||!party.includes(v))return n;
    u.heat+=2;
    if(mode===1&&u.boost>time)n*=1.6;
    if(mode===2)n*=1+u.powerLab;
    if(mode===4&&time<beat){n*=3;lab.count('critical')}
    if(mode===5){
      if(skill&&!ult&&u.lethal>time){u.lethal=0;lab.count('oneshot');return 99999}
      n*=.68;
    }
    if(mode===9){n*=low(u)>.7?2.4:1+low(u)*.8;lab.count('sparkHit')}
    if(mode===10){
      const back=Math.cos(angle(v,u)-v.face)<-.6;
      if(v.mass>=1.38&&(back||ult)){boom(v,3);lab.count('shatter');return 99999}
      const steal=Math.min(.135,v.mass-.57,1.95-u.mass);
      u.mass+=steal;v.mass-=steal;lab.count('steal');
      if(u.mass>1.25&&time>=(u.cleave||0)){
        u.cleave=time+.38;
        for(const other of alive())if(other!==u&&other!==v&&dist(v,other)<u.mass*1.7){
          const extra=Math.round(n*.55);other.hp=Math.max(1,other.hp-extra);if(other===P)renderHp();
          popNum(other.x,2.6,other.z,extra,'crit');
        }
      }
    }
    return Math.max(1,Math.round(n));
  }
  const hit=royaleHit,incoming=brHurtMe,among=brHurt;
  royaleHit=(v,d,o)=>{playerCast();const n=hit(v,d,o);return damage(P,v,n,!o.basic,BR.hitK===2)};
  function botDamage(b,v,n){
    if(!b||rolling(v)||brBlocked(me(v))||(v===P&&P.inv>0))return n;
    return damage(b,v,n,time-b.castAt<1.65&&!basic.includes(b.act?.k),b.act?.k==='ult'||b.castUlt&&time-b.castAt<1.6);
  }
  brHurtMe=(n,b,...args)=>incoming(botDamage(b,P,n),b,...args);
  brHurt=(v,n,b)=>among(v,v.isBot?botDamage(b,v,n):n,b);
  function begin(){
    const p=BR.storm, focus=alive().sort((a,b)=>b.heat-a.heat)[0]||P;
    const q=brSpot((P.x+p.x)*.5,(P.z+p.z)*.5,1,1.35);
    next=time+(mode===4?12:10);lab.count('start');
    if(mode===5){drop(q);return}
    event={...q,t:time,a:Math.floor(Math.random()*4)*Math.PI/4};
    if(mode===1||mode===6)Object.assign(event,{x:P.x,z:P.z});
    if(mode===1&&lab.events.start>1)Object.assign(event,{x:focus.x,z:focus.z});
    if(mode===2)event.fuse=rnd(4,9);
    if(mode===7)Object.assign(event,{...offset(focus,Math.random()*6.28,9),target:focus,path:[]});
    sfx('rumble');
  }
  function processEvent(dt){
    if(time>=next)begin();
    if(!event)return;
    const e=event,t=time-e.t;
    function finish(){hide();event=null;lab.count('resolve')}
    function count(n){
      if(n!==e.last){e.last=n;sfx(mode===4?'count':'warn',1.5-.2*n);if(mode===4&&n>0)say(P,String(n))}
    }
    if(mode===1){
      zone(e,4.6,t>2?red:gold,clamp(t/3));count(Math.ceil(3-t));
      if(t>2.6){
        if(wall){clearWall(wall);wall=null}
        pillar.visible=true;at(pillar,e,2+14*(1-clamp((t-2.6)/.4)**2));
      }
      if(t>=3){
        blast(e,4.6);wall={x:e.x,z:e.z,round:1.12,hw:1.12,hd:1.12};BR_WALLS.push(wall);
        drop(brSpot(e.x+2.45,e.z,3,.85));finish();
      }
    }else if(mode===2){
      const k=t/e.fuse,b=t*1.5+3*t*k;
      if(Math.floor(b)!==e.last){e.last=Math.floor(b);sfx('warn',.7+k)}
      zone(e,4.25,k>.72?red:gold,k);crystal.visible=true;
      at(crystal,e,1.45).scale.setScalar(.65+k+.14*Math.sin(b*6.28));crystal.rotation.y+=dt*(1+5*k);
      for(const u of alive())if(dist(u,e)<4.25){
        u.powerLab=Math.min(.8,u.powerLab+.16*dt);u.keep=time+5;
        const level=Math.floor(u.powerLab*6.25);
        if(level>(u.levelLab||0)){u.levelLab=level;say(u,'+'+level*16+'%');lab.count('charge')}
      }
      if(t>=e.fuse){blast(e,4.25);finish()}
    }else if(mode===4){
      count(Math.max(0,Math.ceil(3-t)));at(rim,P).scale.setScalar(Math.max(.1,13*(1-t/3)));rim.visible=true;
      if(t>=3){
        beat=time+1.5;P.acd={};for(const b of BR.bots)b.cdE=b.cdR=b.skillCD=0;
        sfx('crown');say(P,'CHIME ×3');ringFx(P.x,P.z,gold,1,14,.7,1);finish();
      }
    }else if(mode===6){
      if(t<2.5){
        track.visible=true;at(track,e,.1);track.rotation.y=e.a;track.material.opacity=.28+.22*Math.sin(t*14);
        rails.forEach((m,i)=>{m.visible=true;at(m,offset(e,e.a+Math.PI/2,i?2.3:-2.3));m.rotation.y=e.a});
        count(Math.ceil(2.5-t));return;
      }
      if(!e.moving){hide();Object.assign(e,offset(e,e.a,-26));e.moving=true;sfx('rumble')}
      Object.assign(e,offset(e,e.a,dt*15));rock.visible=true;at(rock,e,2.15);rock.rotation.y=e.a;rock.rotation.x+=dt*7;
      at(area,e).scale.setScalar(2.15);area.visible=true;
      for(const w of [...BR_WALLS])if(w.look&&Math.hypot(Math.max(0,Math.abs(e.x-w.x)-w.hw),Math.max(0,Math.abs(e.z-w.z)-w.hd))<2.1)smash(w);
      for(const u of alive())if(dist(u,e)<2.43&&!rolling(u)&&!(u===e.owner&&time<e.lock))eliminate(u);
      if(t>8||Math.max(Math.abs(e.x),Math.abs(e.z))>36)finish();
    }else if(mode===7){
      if(t<2.3){
        if(e.target.hp<=0)e.target=alive()[0]||P;
        const a=angle(e,e.target);Object.assign(e,offset(e,a,Math.min(dist(e,e.target),dt*11)));
        if(!e.path.length||dist(e,e.path[0])>.48)e.path.unshift({x:e.x,z:e.z});
        trailDots.forEach((m,i)=>{if(e.path[i]){m.visible=true;at(m,e.path[i],.06).scale.setScalar(1-i/16)}});
        zone(e,1.25,gold,.7);
      }else{
        const k=(t-2.3)/2;zone(e,3.9,red,clamp(k));
        if(k<1)count(Math.ceil(2-2*k));
        spikes.forEach((m,i)=>{m.visible=true;at(m,offset(e,i*2.4,Math.sqrt(i)*1.1),-2+Math.min(1,k)*.8+clamp((k-1)*10)*3);m.rotation.z=.36*Math.cos(i*2.4)});
        if(k>=1&&!e.hit){e.hit=true;blast(e,3.9)}
        if(k>1.45)finish();
      }
    }
  }
  const plan=brPlan;
  brPlan=(unit,dt)=>{
    const p=plan(unit,dt),u=body(unit),e=event;
    const go=(q,run=false)=>({...p,x:q.x,z:q.z,go:true,slow:1,face:null,foe:run?null:p.foe});
    const flee=(radius)=>go(offset(e,angle(e,u),radius+1.6),true);
    if(mode===3&&Math.max(Math.abs(u.x),Math.abs(u.z))>edge-(time>=next?5.6:1.6))return go({x:0,z:0},true);
    if(prize&&dist(u,prize)<15&&!u.armed)return go(prize);
    if(e){
      const t=time-e.t,d=dist(u,e);
      if(mode===1&&d<5.3&&t>1.4)return flee(4.6);
      if(mode===2&&d<18)return t<3.2+party.indexOf(u)*.55?go(e):flee(4.25);
      if(mode===7&&t>2.7&&d<4.6)return flee(3.9);
      if(mode===6&&t>1.35){
        const side=(u.x-e.x)*Math.cos(e.a)-(u.z-e.z)*Math.sin(e.a);
        if(Math.abs(side)<3&&(!e.moving||d<9))return go(offset(u,e.a+Math.PI/2,side>0?4:-4),true);
      }
    }
    if(mode===8){const v=prey(u);if(v&&dist(u,v)>5&&dist(u,BR.storm)<BR.storm.r-2)return go(v)}
    return p;
  };
  function update(u,dt){
    const s=speed(u),m=model(u);
    if(u.armed){
      if(!u.flare){
        u.flare=mesh(new OctahedronGeometry(.26),lemon);
        u.flare.scale.y=2;
      }
      u.flare.visible=m.visible;at(u.flare,offset(u,u.face+.86,.98),1.55+.11*Math.sin(time*8));
    }else if(u.flare)u.flare.visible=false;
    if(mode===2&&time>u.keep){u.powerLab=u.levelLab=0}
    if(mode===10)m.scale.setScalar(u.mass);
    if(s!==1&&!rolling(u)&&!u.hop&&dist(u,{x:u.oldX,z:u.oldZ})<dt*10){
      u.x+=(u.x-u.oldX)*(s-1);u.z+=(u.z-u.oldZ)*(s-1);brWallPush(u,.6);
    }
    u.heat=Math.max(0,u.heat-dt*3+Math.min(.06,dist(u,{x:u.oldX,z:u.oldZ})*.25));u.oldX=u.x;u.oldZ=u.z;
    const spark=mode===9&&low(u)>.7;
    if(spark){
      if(u===P){for(const k of P.slots)P.acd[k]=Math.max(0,(P.acd[k]||0)-dt)}
      else{u.cdE-=dt;u.cdR-=dt;u.skillCD-=dt}
      if(!u.lit){say(u,'LAST SPARK');lab.count('ignite');sfx('warn')}
      u.lit=true;
    }else u.lit=false;
    if(spark||u.armed||u.boost>time||time<beat||u.powerLab>.12){
      if(!u.aura){u.aura=disc(lemon,.87);u.aura.material.color.set(lemon)}
      at(u.aura,u).scale.setScalar(1.25+.13*Math.sin(time*10));u.aura.visible=m.visible;
      if(m.visible&&time>(u.sparks||0)){u.sparks=time+.09;trail(u.x+rnd(-.6,.6),rnd(.5,2),u.z,'gold',.6,1.2)}
    }else if(u.aura)u.aura.visible=false;
  }
  const original=step;
  function tick(dt){
    time+=dt;playerCast();
    for(const u of party)if(u.hp<=0){if(u.aura)u.aura.visible=false;if(u.flare)u.flare.visible=false}
    if(lab.remaining!==BR.bots.length){
      lab.remaining=BR.bots.length;document.getElementById('leftLab').textContent=(lab.remaining+1)+' alive';
    }
    for(const u of alive())update(u,dt);
    if(mode===3)crumble();
    else if(mode===8){
      const v=prey(P);arrow.visible=!!v;
      if(v){const a=angle(P,v);at(arrow,offset(P,a,2.6),.6);arrow.rotation.y=a}
    }else if(mode<8){processEvent(dt);loot()}
  }
  step=(dt,...rest)=>{original(dt,...rest);if(BR.on&&BR.hold<=0&&!BR.over&&!BR.fin&&!G.paused)tick(dt)};
  Object.assign(lab,{tick,state:()=>({time,event,edge,beat,prize}),cast,damage,prey});
}
const query=new URLSearchParams(location.search);
const boot=setInterval(()=>{
  if(!window.__ev||!document.body.classList.contains('ready'))return;
  clearInterval(boot);
  const m=Number(query.get('m'))||1,h=query.get('hero')||'cade';
  const style=document.createElement('style');
  style.textContent=`#ui,#pz,#stats,#gemB,.gemB,#brFeed{display:none!important}
  #labBar,#result{position:absolute;z-index:45;display:flex;gap:8px;align-items:center}
  #labBar{top:var(--t);left:var(--l)}#labBar button,#result button{font:700 15px var(--font);color:white;background:#141319;height:44px;padding:0 16px;transform:skewX(-10deg);cursor:pointer}
  #leftLab{font:700 15px var(--font);padding:8px 16px;background:#141319;color:#e9ff3d;transform:skewX(-10deg)}
  #result{inset:0;background:#0b0912df;justify-content:center;flex-direction:column;gap:16px;color:white}
  #result h1{font:400 61px/1 var(--title);transform:skewX(-10deg);text-transform:uppercase}
  #result button:first-child{background:#e9ff3d;color:#111}#result[hidden]{display:none}`;
  document.head.append(style);
  const stage=document.getElementById('stage');
  stage.insertAdjacentHTML('beforeend','<div id="labBar"><button data-do="back">Modes</button><button data-do="again">Restart</button><strong id="leftLab">6 alive</strong></div><div hidden id="result"><h1></h1><p></p><div><button data-do="again">Play again</button> <button data-do="next">Next mode</button> <button data-do="back">Modes</button></div></div>');
  window.results=(won,place,kills)=>{
    document.getElementById("labBar").style.display="none";const r=document.getElementById('result');r.hidden=false;r.querySelector('h1').textContent=won?'Victory':'Rank #'+place;
    r.querySelector('p').textContent=kills+' KO'+(kills===1?'':'s')+' · 6 heroes';
  };
  function back(){if(parent!==window)parent.postMessage('lab-back',location.origin);else location.href='../'}
  stage.addEventListener('click',e=>{
    const x=e.target.dataset.do;
    if(x==='back')back();
    if(x==='again')location.reload();
    if(x==='next'){query.set('m',m%10+1);location.search=query}
  });
  addEventListener('keydown',e=>{if(e.key==='Escape')back()});
  window.__ev('('+royaleLab.toString()+')('+[m,JSON.stringify(h),query.has('auto')].join(',')+')');
},50);
