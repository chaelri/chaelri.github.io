/* skill animation layer (portrait/app mode only). No camera motion: everything is read-only feedback on the field and in a small strip.
   1 a colour per skill  2 cast cue: a ring that grows to the skill's real reach + sparks  3 impact sparks in the skill's colour
   4 cooldown strip (lower left) with a sweep and a pop when the skill fires  5 the green rooted rings on enemies are hidden (they buried the skill shapes) */
(function(){
if(!window.APP||!window.__S)return;
const S=window.__S,E=id=>document.getElementById(id);
const PAL={whirl:0x5fd8ff,cleave:0xffe38a,quake:0xe8a455,gnova:0xd8c6ff,triplex:0xff6fb8,rush:0xff9a4a,rising:0xbcd6ff,xmark:0xff5a5a,
  orbit:0x7dffb0,bolt:0xfff06a,pulse:0x8fe7ff,meteor:0xff7a45,turret:0x58e0d0,fan:0xffd36b,rain:0x8fe7ff,snipe:0xffffff,snare:0x7dffb0,leap:0xffe38a,dashs:0xffffff};
const RAD={whirl:3.4,cleave:4.2,quake:6,gnova:6,triplex:7,rush:6,rising:3.2,xmark:6,fan:8,rain:7,snipe:12,leap:4};
const NEUTRAL=0xffe9a8,hex2=h=>'#'+h.toString(16).padStart(6,'0');
const mixc=(h,t,k)=>{const r=(h>>16)&255,g=(h>>8)&255,b=h&255,tr=(t>>16)&255,tg=(t>>8)&255,tb=t&255;return '#'+[r+(tr-r)*k,g+(tg-g)*k,b+(tb-b)*k].map(v=>Math.round(v).toString(16).padStart(2,'0')).join('')};

/* ---------- sparks: one Points object, additive, colour fades to black ---------- */
const N=480,geo=new THREE.BufferGeometry(),pos=new Float32Array(N*3),col=new Float32Array(N*3),P_=[];
for(let i=0;i<N;i++){P_.push({t:9,life:1,x:0,y:-50,z:0,vx:0,vy:0,vz:0,r:0,g:0,b:0});pos[i*3+1]=-50}
geo.setAttribute('position',new THREE.BufferAttribute(pos,3));geo.setAttribute('color',new THREE.BufferAttribute(col,3));
const pts=new THREE.Points(geo,new THREE.PointsMaterial({size:.3,vertexColors:true,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending}));
pts.frustumCulled=false;pts.renderOrder=4;scene.add(pts);
let head=0;
function spark(x,y,z,hex,n,speed,life,spread,ang,cone){const r=((hex>>16)&255)/255,g=((hex>>8)&255)/255,b=(hex&255)/255;
  for(let i=0;i<n;i++){const p=P_[head];head=(head+1)%N;const a=ang===undefined?Math.random()*6.283:ang+(Math.random()-.5)*cone,s=speed*(.5+Math.random()*.7);
    p.t=0;p.life=life*(.7+Math.random()*.6);p.x=x;p.y=y;p.z=z;p.vx=Math.cos(a)*s;p.vz=Math.sin(a)*s;p.vy=(spread||0)+Math.random()*1.2;p.r=r;p.g=g;p.b=b}}
function sparkTick(dt){for(let i=0;i<N;i++){const p=P_[i];if(p.t>=p.life){col[i*3]=col[i*3+1]=col[i*3+2]=0;continue}
  p.t+=dt;p.x+=p.vx*dt;p.z+=p.vz*dt;p.y+=p.vy*dt;p.vx*=.94;p.vz*=.94;p.vy-=2*dt;const f=Math.max(0,1-p.t/p.life),f2=f*f;
  pos[i*3]=p.x;pos[i*3+1]=Math.max(.1,p.y);pos[i*3+2]=p.z;col[i*3]=p.r*f2;col[i*3+1]=p.g*f2;col[i*3+2]=p.b*f2}
  geo.attributes.position.needsUpdate=true;geo.attributes.color.needsUpdate=true}

window.__spark=spark;window.__PAL=PAL;window.__RAD=RAD;
/* ---------- cast cue + the strip pop ---------- */
S.curSkill=null;S.curT=0;let budget=0;
const ca=castActive;castActive=function(k){const b=(P.acd&&P.acd[k])||0,r=ca.apply(this,arguments);
  if(P.acd&&(P.acd[k]||0)>b){const c=PAL[k]||NEUTRAL,R=RAD[k]||4;S.curSkill=k;S.curT=1.2;
    ringFx(P.x,P.z,c,.4,R,.55,.9);ringFx(P.x,P.z,0xffffff,.3,R*.45,.3,.6);
    spark(P.x,.8,P.z,c,18,R*1.4,.5,1.2);pop(k)}
  return r};
/* ---------- impact sparks ---------- */
const he=hitEnemy;hitEnemy=function(e,base,o){const r=he.apply(this,arguments);
  if(budget>0&&e&&e.state!=='dead'){budget--;const c=(S.curT>0&&PAL[S.curSkill])||NEUTRAL;spark(e.x,.9,e.z,c,S.curT>0?7:4,4.5,.35,1.6)}
  return r};

/* ---------- the strip ---------- */
const css=document.createElement('style');
css.textContent=`#skStrip{position:fixed;left:calc(16px + var(--sa-l,0px));bottom:calc(32px + var(--sa-b,0px));display:flex;gap:8px;pointer-events:none;z-index:5}
#skStrip .sk2{position:relative;width:40px;height:40px;border-radius:50%}
#skStrip .ic{position:absolute;inset:0;display:grid;place-items:center}
#skStrip .ic .gem{display:block!important;position:absolute;inset:0;width:100%;height:100%}#skStrip .ic .gem .veil{display:none}#skStrip .ic .gem,#skStrip .ic .gem *{stroke:none!important}
#skStrip .ic>svg:not(.gem){position:relative;width:52%;height:52%;fill:none;stroke:#FFF8EC;stroke-width:2.4;stroke-linecap:round;stroke-linejoin:round;filter:drop-shadow(0 1px 2px rgba(20,10,30,.8))}
#skStrip .cd{position:absolute;inset:0;border-radius:50%;background:conic-gradient(rgba(25,18,10,.62) calc(var(--p,0)*1turn),transparent 0)}
body:has(#lvl[style*="grid"],#over[style*="grid"]) #skStrip{visibility:hidden}#skills{display:none!important}`;
document.head.appendChild(css);
const strip=document.createElement('div');strip.id='skStrip';document.body.appendChild(strip);
let key='';const els={};
function build(){const own=Object.keys(UPS).filter(k=>UPS[k][3]&&U[k]>0&&!UPS[k][5]&&(!UPS[k][4]||(P.slots||[]).includes(k)));const kk=own.join(',');if(kk===key)return;key=kk;strip.innerHTML='';
  for(const k in els)delete els[k];
  for(const k of own){const c=PAL[k]||NEUTRAL,d=document.createElement('div');d.className='sk2';
    d.style.cssText=`--c1:${mixc(c,0xffffff,.7)};--c2:${mixc(c,0xffffff,.4)};--c3:${hex2(c)};--c4:${mixc(c,0,.35)};--c5:${mixc(c,0,.65)}`;
    d.innerHTML=`<div class="ic">${GEM_SVG}<svg viewBox="0 0 24 24">${(typeof ACI!=='undefined'&&ACI[k])||(typeof SKI!=='undefined'&&SKI[k])||''}</svg></div>${UPS[k][4]?'<i class="cd"></i>':''}`;
    strip.appendChild(d);els[k]=d}}
function pop(k){const d=els[k];if(d)d.animate([{scale:1},{scale:1.22,offset:.4},{scale:1}],{duration:260,easing:'ease-out'})}

/* ---------- the frame ---------- */
const cs=camStep;camStep=function(dt){cs(dt);
  dt=Math.min(dt,.1);budget=8;if(!G.paused)sparkTick(dt);
  for(const e of enemies)if(e.rootM)e.rootM.visible=false; /* 5 */
  if(G.title)return;
  S.curT=Math.max(0,S.curT-dt);
  build();
  for(const k in els){const c=els[k].querySelector('.cd');if(c){const m=(P.acdMax&&P.acdMax[k])||1,a=(P.acd&&P.acd[k])||0;c.style.setProperty('--p',a>0?Math.min(1,a/m).toFixed(3):0)}}
};
})();
