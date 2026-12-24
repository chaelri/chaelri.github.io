'use strict';
/* ================= what lives on the frozen bay, the sleeping sands and the crooked fair =================
   Same rules of fighting as every other monster (js/update.js: lunge, spit, slam), cut from the same shapes as the wood's creatures (FOE_KIT in js/forest-foes.js).
   A creature is a list of parts: [name, shape, colour or 'A' for the element's accent, x, y, z, turn]. step() moves them. Nobody has eyes. */
Object.assign(TYPES,{
  penguin:{hp:45,speed:3.3,dmg:8,r:.58,size:1.08,N:8,reach:1.8,wind:.42,eye:1,top:1.6},
  snowman:{hp:50,speed:1.9,dmg:9,r:.62,size:1.12,N:8,reach:10,wind:.65,eye:1,ranged:true,top:1.95},
  walrus:{hp:95,speed:2.6,dmg:14,r:.95,size:1.45,N:8,reach:2.2,wind:.6,eye:1,top:2.1},
  mammoth:{hp:180,speed:1.6,dmg:20,r:1.3,size:1.5,N:8,reach:2.9,wind:.9,eye:1,slam:true,top:3.4},
  scarab:{hp:42,speed:4,dmg:8,r:.6,size:1.1,N:8,reach:1.8,wind:.42,eye:1,top:1.1},
  cactus:{hp:48,speed:1.8,dmg:9,r:.55,size:1.12,N:8,reach:10,wind:.65,eye:1,ranged:true,top:2},
  mummy:{hp:58,speed:2.5,dmg:10,r:.58,size:1.12,N:8,reach:1.9,wind:.5,eye:1,top:2},
  jackal:{hp:95,speed:3,dmg:14,r:.75,size:1.4,N:7,reach:2.2,wind:.6,eye:1,top:2.8},
  colossus:{hp:180,speed:1.5,dmg:20,r:1.15,size:1.55,N:6,reach:2.8,wind:.9,eye:1,slam:true,top:3.3},
  soldier:{hp:52,speed:3,dmg:10,r:.55,size:1.1,N:8,reach:1.9,wind:.5,eye:1,top:2.25},
  mouse:{hp:38,speed:4.2,dmg:7,r:.55,size:1.1,N:8,reach:1.8,wind:.38,eye:1,top:1.2},
  jack:{hp:50,speed:2,dmg:9,r:.6,size:1.12,N:4,reach:10,wind:.65,eye:1,ranged:true,top:2.1},
  rocker:{hp:95,speed:3,dmg:14,r:.9,size:1.4,N:7,reach:2.2,wind:.6,eye:1,top:2.9},
  bear:{hp:180,speed:1.6,dmg:20,r:1.2,size:1.55,N:8,reach:2.8,wind:.9,eye:1,slam:true,top:3}});
{const{join,L,box,oct,stick,leg,lay,C2,acc}=FOE_KIT,PI=Math.PI,ico=(r,x=0,y=0,z=0,a=1,b=1,c=1,d=1)=>new THREE.IcosahedronGeometry(r,d).scale(a,b,c).translate(x,y,z),cyl=(r0,r1,h,x=0,y=0,z=0,n=8)=>new THREE.CylinderGeometry(r1,r0,h,n).translate(x,y,z),tor=(R,r,x=0,y=0,z=0,n=10)=>new THREE.TorusGeometry(R,r,4,n).rotateX(PI/2).translate(x,y,z);
  const c={navy:C2('#4b5a86','#1f2844'),white:C2('#f6f7fb','#a9b7cf'),orange:C2('#ffae5a','#c7641f'),snow:C2('#f7faff','#a4b8d6'),coal:C2('#454a5c','#1d2030'),twig:C2('#8d6a50','#46322a'),hide:C2('#a98478','#4f3840'),muzzle:C2('#d6b4a4','#86605c'),bone:C2('#f7eed8','#b09a78'),fur:C2('#9a6b50','#442a2a'),furD:C2('#7c523f','#331f22'),
    shell:C2('#4e5a78','#1c2136'),green:C2('#7cbb70','#2c6a4c'),thorn:C2('#f3ecc8','#b0a070'),linen:C2('#f0e2c2','#a68c68'),black:C2('#4a4658','#1a1826'),gold:C2('#ffd873','#b0761c'),sand:C2('#e2bd86','#8a5f3c'),sandD:C2('#c79c68','#6d472f'),
    red:C2('#e2605c','#7c2434'),cream:C2('#fdf0d8','#c2a486'),skin:C2('#ffd9b8','#c08a6a'),blue:C2('#5b7ed0','#253a78'),grey:C2('#c3b8cc','#6a5c7c'),pink:C2('#ffb3c4','#c05a7c'),steel:C2('#d3dce8','#59657d'),teddy:C2('#c98e5c','#6b3f2c'),belly:C2('#efcf9f','#a87a52')};
  /* a wind-up key: a stem and two rings */
  const key=join(stick(0,0,0,0,0,-.22,.045,.045),new THREE.TorusGeometry(.13,.045,4,8).translate(-.14,0,-.26),new THREE.TorusGeometry(.13,.045,4,8).translate(.14,0,-.26));
  const F={
    penguin:{base:c.navy,body:L([[0,0],[.3,.05],[.43,.34],[.39,.68],[.24,.95],[0,1]],8),
      parts:[['',ico(.35,0,.44,.17,.92,1.15,.72),c.white],['head',join(ico(.28,0,.12,0),oct(.08,0,.42,-.02,.7,1.3,.7)),c.navy,0,1.06,0],['head',ico(.215,0,.08,.1,1,.92,.8),c.white,0,1.06,0],['head',stick(0,.05,.24,0,.01,.5,.1,.015,4),c.orange,0,1.06,0],['',cyl(.32,.25,.15,0,.95),'A'],['tail',box(.13,.4,.05,0,-.2,0),'A',-.2,.94,.2,-.3],
        ['wing',box(.07,.56,.24,0,-.25,0),c.navy,-.42,.76,0],['wing',box(.07,.56,.24,0,-.25,0),c.navy,.42,.76,0]],
      legs:[[box(.2,.08,.34,0,-.06,.1),c.orange,-.17,.1,0,0],[box(.2,.08,.34,0,-.06,.1),c.orange,.17,.1,0,PI]],
      step(r,e,{t,amp}){const w=Math.sin(r.ph)*amp;r.p.head.forEach(h=>h.rotation.z=-w*.16);r.p.wing.forEach((a,i)=>{const q=i?1:-1;a.rotation.z=q*(.22+.25*amp+.9*r.w+.5*r.g+.05*Math.sin(t*2));a.rotation.x=.9*r.g});r.p.tail[0].rotation.x=-.3-.5*amp+.1*Math.sin(t*3)}},
    snowman:{base:c.snow,body:join(ico(.46,0,.38,0,1,.92,1),ico(.34,0,.95,0)),
      parts:[['head',ico(.27),c.snow,0,1.38,0],['head',stick(0,0,.2,0,-.03,.58,.07,.01,5),c.orange,0,1.38,0],['head',join(cyl(.26,.2,.3,0,.32,0),cyl(.29,.29,.06,0,.2,0)),'A',0,1.38,0],['',join(oct(.06,0,.82,.32),oct(.06,0,1.02,.33),oct(.07,0,.52,.44)),c.coal],['arm',join(stick(0,0,0,-.5,.18,.05,.045,.03,4),stick(-.34,.12,.03,-.46,.34,.02,.03,.015,4)),c.twig,-.28,1,0],['arm',join(stick(0,0,0,.5,.18,.05,.045,.03,4),stick(.34,.12,.03,.46,.34,.02,.03,.015,4)),c.twig,.28,1,0]],legs:[],
      step(r,e,{s,t,amp}){r.p.head.forEach(h=>{h.rotation.z=.08*Math.sin(t*1.7)+.12*Math.sin(r.ph)*amp;h.position.y=h.y0-.1*s*r.w});r.p.arm.forEach((a,i)=>{a.rotation.z=(i?1:-1)*(.12*Math.sin(t*2)+.9*r.w);a.rotation.x=-.8*r.w})}},
    walrus:{base:c.hide,body:lay(L([[0,-1.05],[.16,-.95],[.34,-.5],[.52,0],[.5,.36],[.3,.62],[0,.68]],8)).translate(0,.5,0),
      parts:[['head',ico(.36,0,.06,0,1,.95,1),c.hide,0,.92,.62],['head',join(ico(.2,-.13,-.08,.26,1,.8,.8),ico(.2,.13,-.08,.26,1,.8,.8)),c.muzzle,0,.92,.62],['head',oct(.08,0,.05,.42,1.2,.8,1),c.coal,0,.92,.62],['head',join(stick(-.14,-.16,.32,-.18,-.62,.4,.07,.02,5),stick(.14,-.16,.32,.18,-.62,.4,.07,.02,5)),c.bone,0,.92,.62],['',lay(cyl(.55,.55,.16,0,0,0,8)).translate(0,.52,.12),'A'],['tail',join(box(.3,.07,.34,-.17,0,-.2),box(.3,.07,.34,.17,0,-.2)),c.furD,0,.34,-1]],
      legs:[[box(.24,.09,.5,-.12,-.06,.12),c.furD,-.42,.18,.32,0],[box(.24,.09,.5,.12,-.06,.12),c.furD,.42,.18,.32,PI]],
      step(r,e,{s,t,amp}){const h=Math.abs(Math.sin(r.ph))*amp;r.p.head.forEach(m=>{m.position.y=m.y0+(.14*h+.34*r.w)*s;m.rotation.x=.06*Math.sin(t*1.3)-.5*r.w+.55*r.g});r.p.tail[0].rotation.x=.2*Math.sin(t*2)+.5*h}},
    mammoth:{base:c.fur,body:join(ico(.86,0,1.12,-.1,.86,.84,1.05),ico(.56,0,1.62,.22,1,.8,1)),
      parts:[['',join(...[-1,1].flatMap(q=>[0,1,2,3].map(i=>stick(q*.62,1,.5-i*.38,q*.66,.42,.5-i*.38,.24,.04,4)))),c.furD],['',join(box(1.32,.1,.82,0,1.86,-.32),box(.09,.62,.82,-.7,1.56,-.32),box(.09,.62,.82,.7,1.56,-.32)),'A'],['head',join(ico(.5,0,.16,0,.95,1.05,.9),ico(.26,0,.62,-.04,1,1,1)),c.fur,0,1.5,.86],['head',join(ico(.3,-.52,.12,-.1,.35,1,.8),ico(.3,.52,.12,-.1,.35,1,.8)),c.furD,0,1.5,.86],
        ['head',join(...[-1,1].flatMap(q=>[stick(q*.26,-.18,.3,q*.42,-.62,.62,.11,.1,6),stick(q*.42,-.6,.6,q*.36,-.66,1.06,.1,.075,6),stick(q*.36,-.66,1.04,q*.18,-.36,1.36,.075,.02,6)])),c.bone,0,1.5,.86],['trunk',join(stick(0,0,0,0,-.5,.2,.17,.13,6),stick(0,-.46,.18,0,-.94,.16,.13,.1,6),stick(0,-.9,.16,0,-1.14,.4,.1,.07,6)),c.fur,0,1.42,1.22]],
      legs:[[-.4,.42,0],[.4,.42,PI],[-.4,-.6,PI],[.4,-.6,0]].map(([x,z,p])=>[join(cyl(.24,.27,.62,0,-.28),cyl(.27,.25,.1,0,-.58)),c.furD,x,.64,z,p]),
      step(r,e,{s,t,amp}){r.p.head.forEach(m=>{m.rotation.x=.04*Math.sin(t*1.1)-.42*r.w;m.position.y=m.y0+.16*s*r.w});const k=r.p.trunk[0];k.rotation.x=.12*Math.sin(t*1.4)-1.5*r.w;k.rotation.z=.12*Math.sin(t*.9)+.1*Math.sin(r.ph)*amp;k.position.y=k.y0+.16*s*r.w}},
    scarab:{base:c.shell,body:join(ico(.5,0,.4,-.02,.9,.5,1.1),ico(.3,0,.36,.56,1,.6,.7)),
      parts:[['shell',ico(.5,.2,-.02,-.36,.52,.62,1).translate(.03,0,0),'A',0,.52,.3],['shell',ico(.5,-.2,-.02,-.36,.52,.62,1).translate(-.03,0,0),'A',0,.52,.3],['horn',join(stick(0,0,0,0,.24,.34,.1,.06,5),stick(0,.22,.32,-.14,.4,.44,.05,.01,4),stick(0,.22,.32,.14,.4,.44,.05,.01,4)),c.shell,0,.42,.72]],
      legs:[-1,1].flatMap(q=>[.42,.02,-.36].map((z,i)=>[join(stick(0,0,0,q*.34,.1,0,.05,.045,4),stick(q*.33,.1,0,q*.46,-.27,.04,.045,.015,4)),c.shell,q*.36,.3,z,(i+(q>0?1:0))%2*PI])),
      step(r,e,{t}){r.p.shell.forEach((m,i)=>{const q=i?1:-1,o=.75*r.w+.35*r.g;m.rotation.y=-q*o;m.rotation.x=.5*o;m.rotation.z=q*o*.4});r.p.horn[0].rotation.x=.08*Math.sin(t*2)+.4*r.w-.4*r.g}},
    cactus:{base:c.green,body:L([[0,0],[.26,.02],[.34,.3],[.33,1.05],[.24,1.42],[0,1.56]],8),
      parts:[['arm',join(stick(0,0,0,-.42,.02,0,.14,.14,6),stick(-.4,-.04,0,-.44,.5,0,.15,.1,6)),c.green,-.24,.72,0],['arm',join(stick(0,0,0,.4,.02,0,.14,.14,6),stick(.38,-.04,0,.42,.42,0,.15,.1,6)),c.green,.24,.92,0],['',join(...[0,1,2,3,4,5,6,7,8,9,10,11].map(i=>{const a=i*2.4,y=.25+i*.1;return stick(Math.sin(a)*.3,y,Math.cos(a)*.3,Math.sin(a)*.48,y+.05,Math.cos(a)*.48,.03,.006,3)})),c.thorn],
        ['bud',join(...[0,1,2,3,4].map(i=>oct(.15,Math.sin(i*1.257)*.17,.06,Math.cos(i*1.257)*.17,.8,.6,1.1))),'A',0,1.54,0],['bud',oct(.1,0,.12,0),c.gold,0,1.54,0]],
      legs:[[cyl(.11,.15,.22,0,-.08,0,6),c.green,-.15,.16,0,0],[cyl(.11,.15,.22,0,-.08,0,6),c.green,.15,.16,0,PI]],
      step(r,e,{s,t,amp}){r.p.arm.forEach((a,i)=>{const q=i?1:-1;a.rotation.z=q*(.08*Math.sin(t*1.8+i)-.5*r.w);a.rotation.x=-Math.sin(r.ph+(i?PI:0))*amp*.5});r.p.bud.forEach(b=>{b.scale.setScalar(s*(1+.5*r.w));b.rotation.y=t*.4})}},
    mummy:{base:c.linen,body:join(L([[0,.55],[.24,.56],[.32,.8],[.34,1.15],[.2,1.36],[0,1.38]],8),tor(.32,.045,0,.82),tor(.345,.045,0,1.02),tor(.31,.045,0,1.2)),
      parts:[['head',join(ico(.27,0,.2,0,.95,1.05,.98),tor(.25,.04,0,.1),tor(.24,.04,0,.34)),c.linen,0,1.36,0],['head',box(.36,.09,.1,0,.22,.22),c.black,0,1.36,0],['',box(.42,.14,.5,0,.68,0),'A'],['rag',box(.12,.55,.04,0,-.26,0),'A',.16,.66,-.24],['rag',box(.1,.42,.04,0,-.2,0),c.linen,-.14,1.2,-.3],
        ['arm',join(stick(0,0,0,0,-.03,.34,.1,.085),stick(0,-.03,.32,0,0,.66,.09,.1),box(.07,.34,.03,0,-.2,.5)),c.linen,-.34,1.16,0],['arm',join(stick(0,0,0,0,-.03,.34,.1,.085),stick(0,-.03,.32,0,0,.66,.09,.1),box(.07,.26,.03,0,-.16,.42)),c.linen,.34,1.16,0]],
      legs:[[leg(.6,.12,.1,.1),c.linen,-.15,.6,0,0],[leg(.6,.12,.1,.1),c.linen,.15,.6,0,PI]],
      step(r,e,{t,amp}){r.p.head.forEach(h=>h.rotation.z=.12*Math.sin(t*1.1));r.p.arm.forEach((a,i)=>a.rotation.x=.12*Math.sin(t*1.5+i*2)+.15*amp-1.1*r.w+.5*r.g);r.p.rag.forEach((a,i)=>a.rotation.x=.25+.5*amp+.15*Math.sin(t*2+i))}},
    jackal:{base:c.black,body:join(L([[0,.78],[.2,.8],[.24,.98],[.36,1.3],[.3,1.46],[0,1.5]],7)),
      parts:[['head',join(ico(.22,0,.14,0,.9,1,1.05),stick(0,.1,.12,0,.02,.52,.14,.06,5),stick(-.1,.26,-.04,-.17,.72,-.06,.08,.01,4),stick(.1,.26,-.04,.17,.72,-.06,.08,.01,4)),c.black,0,1.54,.03],['head',join(box(.12,.42,.1,-.22,-.02,-.02),box(.12,.42,.1,.22,-.02,-.02)),'A',0,1.54,.03],['',join(cyl(.42,.24,.14,0,1.42,0,9),cyl(.25,.25,.1,0,.84,0,8)),c.gold],['',join(cyl(.36,.24,.42,0,.62,0,7)),c.linen],['skirt',box(.16,.5,.05,0,-.24,0),'A',0,.82,.3],
        ['armL',stick(0,0,0,-.05,-.52,.12,.085,.06),c.black,-.36,1.34,0],['armR',join(stick(0,0,0,.03,-.34,.12,.085,.065),stick(.03,-.33,.11,.03,-.36,.42,.065,.05)),c.black,.36,1.34,0],['armR',stick(.03,-1.24,.42,.03,.72,.42,.035,.035,5),c.twig,.36,1.34,0],['armR',join(oct(.14,.03,.92,.42,.5,1.9,.9),tor(.07,.03,.03,.7,.42,6)),c.gold,.36,1.34,0]],
      legs:[[leg(.62,.11,.075,.1),c.black,-.15,.62,0,0],[leg(.62,.11,.075,.1),c.black,.15,.62,0,PI]],
      step(r,e,{t,amp}){r.p.head.forEach(h=>{h.rotation.y=.16*Math.sin(t*.8)*(1-r.w);h.rotation.x=.2*r.w});r.p.armL[0].rotation.x=-Math.sin(r.ph)*amp*.7-.4*r.w;r.p.armR.forEach(a=>a.rotation.x=Math.sin(r.ph)*amp*.15-.7*r.w+1.25*r.g);r.p.skirt[0].rotation.x=-.12-.3*amp}},
    colossus:{base:c.sand,body:join(box(.92,.72,.62,0,1.32,0),box(.7,.4,.52,0,.8,0),box(1.12,.26,.7,0,1.62,0)),
      parts:[['head',join(box(.46,.5,.44,0,.28,.04),box(.16,.3,.16,0,-.08,.26)),c.sand,0,1.76,.02],['head',join(box(.72,.2,.52,0,.52,-.02),box(.2,.62,.34,-.32,.16,-.06),box(.2,.62,.34,.32,.16,-.06),oct(.1,0,.56,.28)),c.sandD,0,1.76,.02],['head',join(box(.74,.06,.54,0,.42,-.02),box(.22,.06,.36,-.32,.24,-.06),box(.22,.06,.36,.32,.24,-.06),box(.22,.06,.36,-.32,.04,-.06),box(.22,.06,.36,.32,.04,-.06)),'A',0,1.76,.02],['',join(oct(.17,0,1.32,.32,1,1.2,.5),box(.74,.08,.56,0,.98,0)),'A'],
        ['ARM',join(box(.34,.62,.38,0,.68,0),box(.44,.5,.48,0,.16,.04)),c.sandD,-.74,.3,.02],['ARM',join(box(.34,.62,.38,0,.68,0),box(.44,.5,.48,0,.16,.04)),c.sandD,.74,.3,.02]],
      legs:[[join(box(.3,.56,.34,0,-.26,0),box(.36,.14,.5,0,-.5,.08)),c.sandD,-.24,.58,0,0],[join(box(.3,.56,.34,0,-.26,0),box(.36,.14,.5,0,-.5,.08)),c.sandD,.24,.58,0,PI]],
      step(r,e,{t}){r.p.head.forEach(h=>{h.rotation.y=.1*Math.sin(t*.6)*(1-r.w);h.rotation.x=-.2*r.w})}},
    soldier:{base:c.red,body:join(L([[0,.56],[.27,.57],[.29,.8],[.31,1.16],[.18,1.3],[0,1.32]],8),box(.2,.1,.22,-.32,1.2,0),box(.2,.1,.22,.32,1.2,0)),
      parts:[['',join(box(.5,.09,.48,0,.7,0),oct(.05,-.09,.9,.3),oct(.05,.09,.9,.3),oct(.05,-.09,1.08,.3),oct(.05,.09,1.08,.3)),c.gold],['head',join(ico(.22,0,.16,0),oct(.05,0,.14,.22)),c.skin,0,1.32,0],['head',join(cyl(.2,.25,.46,0,.5,0),box(.3,.05,.18,0,.29,.2)),c.black,0,1.32,0],['head',join(oct(.1,0,.52,.25,1,1.2,.4),stick(0,.7,.1,0,1.02,.06,.1,.05,5)),'A',0,1.32,0],['key',key,c.gold,0,.98,-.28],
        ['armL',join(stick(0,0,0,0,-.5,.02,.085,.075),oct(.09,0,-.54,.02)),c.red,-.38,1.18,0,0,0,-.1],['armR',join(stick(0,0,0,0,-.5,.02,.085,.075),oct(.09,0,-.54,.02)),c.red,.38,1.18,0,0,0,.1],['armR',join(box(.05,.07,.85,0,-.54,.5),oct(.08,0,-.54,.96,.35,.45,1.6)),c.steel,.38,1.18,0,0,0,.1]],
      legs:[[join(stick(0,0,0,0,-.5,0,.11,.095),box(.17,.13,.28,0,-.5,.05)),c.blue,-.14,.57,0,0],[join(stick(0,0,0,0,-.5,0,.11,.095),box(.17,.13,.28,0,-.5,.05)),c.blue,.14,.57,0,PI]],
      step(r,e,{t,amp}){r.p.key[0].rotation.z=t*(1.5+5*amp);r.p.head.forEach(h=>h.rotation.y=.35*Math.round(Math.sin(t*.9)));r.p.armL[0].rotation.x=-Math.sin(r.ph)*amp;r.p.armR.forEach(a=>a.rotation.x=Math.sin(r.ph)*amp*.35-.35-1.9*r.w*(1-r.g)+.6*r.g)}},
    mouse:{base:c.grey,body:lay(L([[0,-.52],[.28,-.44],[.36,-.1],[.27,.32],[.1,.58],[0,.62]],8)).translate(0,.4,0),
      parts:[['ear',join(lay(cyl(.24,.24,.07,0,0,0,10))),c.grey,-.25,.76,.12],['ear',join(lay(cyl(.24,.24,.07,0,0,0,10))),c.grey,.25,.76,.12],['ear',lay(cyl(.15,.15,.1,0,0,0,10)),'A',-.25,.76,.13],['ear',lay(cyl(.15,.15,.1,0,0,0,10)),'A',.25,.76,.13],['',oct(.09,0,.4,.64),c.pink],['tail',join(stick(0,0,0,.1,.12,-.36,.045,.04,4),stick(.1,.12,-.35,-.04,.34,-.66,.04,.015,4)),c.pink,0,.4,-.46],['key',key,c.gold,0,.72,-.12]],
      legs:[[-.28,.22],[.28,.22],[-.28,-.26],[.28,-.26]].map(([x,z])=>[new THREE.CylinderGeometry(.16,.16,.1,8).rotateZ(PI/2),c.red,x,.16,z,null]),
      step(r,e,{t,amp}){r.p.key[0].rotation.set(-PI/2,0,t*(2+7*amp));r.p.ear.forEach((a,i)=>a.rotation.z=(i%2?-1:1)*(.12+.1*Math.sin(t*3)+.4*r.g));r.p.tail[0].rotation.y=.5*Math.sin(t*4);for(const w of r.wheels)w.rotation.x=r.ph*2.4}},
    jack:{base:c.blue,body:join(box(.86,.72,.86,0,.38,0)),
      parts:[['',join(box(.92,.09,.92,0,.06,0),box(.92,.09,.92,0,.74,0)),c.gold],['',join(...[0,1,2,3].map(i=>oct(.2,0,0,.44,1,1,.25).rotateY(i*PI/2).translate(0,.4,0))),'A'],['lid',box(.86,.07,.86,0,0,-.43),c.gold,0,.78,-.43,-1.9],['neck',join(tor(.2,.045,0,.1),tor(.2,.045,0,.26),tor(.19,.045,0,.42),tor(.18,.045,0,.58)),c.steel,0,.74,0],['head',ico(.27),c.skin,0,1.55,0],['head',oct(.085,0,-.02,.27),c.red,0,1.55,0],['head',join(stick(-.1,.16,0,-.46,.36,0,.19,.03,5),stick(.1,.16,0,.46,.36,0,.19,.03,5),stick(0,.18,0,0,.56,-.1,.2,.03,5)),'A',0,1.55,0],['head',join(oct(.09,-.48,.36,0),oct(.09,.48,.36,0),oct(.09,0,.58,-.1)),c.gold,0,1.55,0],['',cyl(.38,.3,.1,0,.82,0,8),c.red]],legs:[],
      step(r,e,{s,t,amp}){const k=1+.1*Math.sin(t*2.6)+.12*Math.abs(Math.sin(r.ph))*amp-.55*r.w,sw=.14*Math.sin(t*1.9);r.p.neck[0].scale.set(s,s*k,s);r.p.neck[0].rotation.z=sw;for(const h of r.p.head){h.position.y=(.74+.81*k)*s;h.position.x=-sw*.7*s;h.rotation.z=sw*1.6}r.p.lid[0].rotation.x=-1.9+.1*Math.sin(t*3)}},
    rocker:{base:c.cream,body:lay(L([[0,-.74],[.28,-.62],[.34,-.25],[.32,.25],[.3,.56],[0,.7]],7)).translate(0,1.08,0),
      parts:[['neck',join(stick(0,0,0,0,.6,.3,.25,.16,6)),c.cream,0,1.2,.42],['neck',join(ico(.2,0,.68,.36,.85,.9,1),stick(0,.66,.44,0,.46,.8,.15,.1,6),stick(-.09,.82,.28,-.11,1.02,.26,.05,.01,4),stick(.09,.82,.28,.11,1.02,.26,.05,.01,4)),c.cream,0,1.2,.42],['neck',join(...[0,1,2,3].map(i=>oct(.17,0,.12+i*.2,-.16+i*.1,.45,1,1.1))),'A',0,1.2,.42],['neck',join(tor(.17,.035,0,0,0,8).rotateX(.5).translate(0,.56,.62)),c.red,0,1.2,.42],['',join(box(.74,.08,.6,0,1.42,-.04),box(.08,.4,.5,-.36,1.24,-.04),box(.08,.4,.5,.36,1.24,-.04)),c.red],['',join(cyl(.06,.06,1.5,0,2.05,-.04,6),oct(.13,0,2.86,-.04,1,1.3,1)),c.gold],['tail',join(stick(0,0,0,0,-.1,-.3,.1,.15,5),stick(0,-.08,-.28,0,-.6,-.4,.15,.02,5)),'A',0,1.24,-.68]],
      legs:[[-.18,.42,0],[.18,.42,PI],[-.18,-.46,PI],[.18,-.46,0]].map(([x,z,p])=>[leg(.98,.12,.07,.1),c.cream,x,1,z,p]),
      step(r,e,{s,t,amp}){r.p.neck.forEach(h=>{h.rotation.x=.06*Math.sin(t*1.4)+.1*Math.sin(r.ph)*amp-.3*r.w+.5*r.g});r.p.tail[0].rotation.x=.2*Math.sin(t*2)-.5*amp}},
    bear:{base:c.teddy,body:join(ico(.66,0,.98,0,1,1.02,.86)),
      parts:[['',ico(.5,0,.94,.22,.85,.95,.8),c.belly],['head',join(ico(.46,0,.26,0,1.05,.95,.95),ico(.19,-.38,.62,-.04,1,1,.6),ico(.19,.38,.62,-.04,1,1,.6)),c.teddy,0,1.62,.04],['head',join(ico(.22,0,.14,.36,1.1,.82,.8),ico(.11,-.38,.62,.05,1,1,.6),ico(.11,.38,.62,.05,1,1,.6)),c.belly,0,1.62,.04],['head',oct(.08,0,.24,.54,1.3,.8,.8),c.coal,0,1.62,.04],['',join(oct(.24,-.24,1.46,.42,1.2,.8,.5),oct(.24,.24,1.46,.42,1.2,.8,.5),oct(.1,0,1.46,.48)),'A'],['',join(box(.26,.26,.05,.26,.72,.56),...[0,1,2].map(i=>box(.05,.1,.04,.16+i*.1,.88,.58))),c.red],
        ['ARM',join(ico(.24,0,.62,0,1,1.5,1),ico(.27,0,.26,.05)),c.teddy,-.72,.3,.05],['ARM',join(ico(.24,0,.62,0,1,1.5,1),ico(.27,0,.26,.05)),c.teddy,.72,.3,.05]],
      legs:[[join(ico(.27,0,-.14,0,1,1.1,1),ico(.26,0,-.32,.1,1,.7,1.2)),c.teddy,-.32,.5,0,0],[join(ico(.27,0,-.14,0,1,1.1,1),ico(.26,0,-.32,.1,1,.7,1.2)),c.teddy,.32,.5,0,PI]],
      step(r,e,{t,amp}){r.p.head.forEach(h=>{h.rotation.z=.08*Math.sin(t*1.2)+.1*Math.sin(r.ph)*amp;h.rotation.x=-.22*r.w})}}};
  for(const k in F){tGeo[k]=F[k].body;const b=['#'+F[k].base.cB.getHexString(),'#'+F[k].base.cE.getHexString()];for(const el of ELS)ECOL[el][k]=[...b]}
  const _dec=decorate;decorate=function(type,body,T,cols){
    const f=F[type];if(!f)return _dec.apply(this,arguments);const el=ELS.find(k=>ECOL[k][type]===cols)||'nature',A=acc[el],s=T.size,rig={type,legs:[],wheels:[],p:{},ph:Math.random()*6,v:0,step:f.step,arms:[]};
    const put=(geo,col,x=0,y=0,z=0,rx=0,ry=0,rz=0)=>{const m=new THREE.Object3D();m.__eg=geo;m.__col=col;m.position.set(x*s,y*s,z*s);m.rotation.set(rx,ry,rz);m.scale.setScalar(s);m.y0=y*s;m.z0=z*s;body.add(m);return m};
    for(const[n,g,col,...at]of f.parts){const m=put(g,col==='A'?A:col,...at);if(n==='ARM')rig.arms.push(m);else if(n)(rig.p[n]=rig.p[n]||[]).push(m)}
    for(const[g,col,x,y,z,ph]of f.legs){const m=put(g,col,x,y,z);ph===null?rig.wheels.push(m):rig.legs.push([m,ph])}
    if(rig.arms.length)body.userData.arms=rig.arms;body.userData.rig=rig}}
/* the arms of the big ones, when it is not you they are after (js/update.js does it when it is) */
{const _f=foeRigs;foeRigs=function(dt){_f(dt);for(const e of enemies){const r=e.body.userData.rig;if(!r||!r.step||!r.arms.length||!e.g.visible||e.angry&&e.angry.isMe)continue;const amp=clamp(r.v/2.6)*.5;r.arms.forEach((a,i)=>{a.rotation.x=(i?-1:1)*Math.sin(r.ph)*amp*.7-1.7*(r.w||0);a.position.y=(.3+.6*(r.w||0))*e.T.size})}}}
