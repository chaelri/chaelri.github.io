'use strict';
/* ================= music, and the other two heroes' voices =================
   Music: title.mp3 on the menus and story talk, arena.mp3 while you fight; it dips under ultimates and finishers.
   Voices (Charlie's picks 2026-12-23): Wren and Sol grunt on a skill and cry when hit, yours and nearby rivals'. Kael keeps his own.
   heavy = the thud on a big hit. */
const WREN_SKILL=[1,2,3,4,5].map(i=>{CUE['vWren'+i]=[['wren-grunt'+i,1,.85,0,.9,0]];return'vWren'+i});
Object.assign(CUE,{vWrenHurt:[['wren-grunt6',1,.8,0,.45,0]],vSol:[['mixkit-2170',1.04,.85,0,1.05,0]],vSolHurt:[['mixkit-2202',1,.75,0,1,0]],heavy:[['mixkit-2155',1,.7,0,1.1,0]]});
if(AC)loadCues(AC);else{try{loadCues(new OfflineAudioContext(1,1,44100))}catch(e){}}
const VOX={sword:['kVoiceE','kHurtA'],bow:[WREN_SKILL,'vWrenHurt'],support:['vSol','vSolHurt']},voxAt=new Map();
function vox(who,cls,hurt){if(!VOX[cls])return;const k=who+(hurt?'h':'s'),now=performance.now(),wait=hurt?1100:500;if(now-(voxAt.get(k)||0)<wait)return;voxAt.set(k,now);const v=VOX[cls][hurt?1:0];sfx(Array.isArray(v)?v[Math.floor(Math.random()*v.length)]:v)}
const myCls=()=>solActive()?'support':P.weapon==='bow'?'bow':'sword';
let heavyAt=0;const heavy=()=>{const now=performance.now();if(now-heavyAt<350)return;heavyAt=now;sfx('heavy')};
/* you */
{const c=castActive;castActive=function(k){const b=P.acd&&P.acd[k]||0,r=c.apply(this,arguments);if(myCls()==='bow'&&P.acd&&P.acd[k]>b)vox('me','bow');return r}}
{const s=solAction;solAction=function(kind){if(kind!=='basic')vox('me','support');return s.apply(this,arguments)}}
{const n=tryNova;tryNova=function(){const full=P.charge>=1,r=n.apply(this,arguments);if(full&&P.charge<1&&myCls()==='bow')vox('me','bow');return r}}
{const k=kaelCry;kaelCry=function(){if(KAEL){k();return}const c=myCls();if(c!=='sword'&&P.alive)vox('me',c,true)}}
{const h=hurtPlayer;hurtPlayer=function(dmg){const hp=P.hp,r=h.apply(this,arguments);if(hp-P.hp>=20)heavy();return r}}
/* the rivals: only when you can see them and they are close */
const heard=b=>b&&b.isBot&&b.shown&&brNear(b.x,b.z);
{const a=brAct;brAct=function(b,k){const r=a.apply(this,arguments);if(heard(b)&&!['swing','shot','sweep'].includes(k)){if(b.cls==='sword')sfx(k==='ult'?'kUlt':k==='cleave'?'kVoiceR':'kVoiceE');else vox(b.name,b.cls)}return r}}
{const i=brImpact;brImpact=function(e,big){const r=i.apply(this,arguments);if(heard(e)){vox(e.name,e.cls,true);if(big)heavy()}return r}}

/* music: fetched whole (so the offline cache can keep it), played through its own volume knob */
const MUS={title:{vol:.3},arena:{vol:.2}};let musOn=false;
for(const k in MUS){const m=MUS[k],el=m.el=new Audio();el.loop=true;el.preload='auto';fetch('music/'+k+'.mp3').then(r=>r.ok?r.blob():Promise.reject()).then(b=>{el.src=URL.createObjectURL(b);musWire()}).catch(()=>{})}
function musWire(){if(!musOn||!AC)return;for(const k in MUS){const m=MUS[k];if(m.g||!m.el.src)continue;m.g=AC.createGain();m.g.gain.value=0;AC.createMediaElementSource(m.el).connect(m.g);m.g.connect(AC.destination)}}
function musUnlock(){if(muted||!audio())return;musOn=true;musWire();musTick()}
const musWant=()=>muted||document.hidden?null:G.title||G.mode==='story'&&typeof CTS!=='undefined'&&CTS.on?'title':'arena';
const musDip=()=>BR.fin||KA.ult||G.starCine||(typeof WS!=='undefined'&&WS.cine)||(typeof SOL!=='undefined'&&SOL.cine)?.4:G.paused&&!G.title?.5:1;
function musTick(){
  if(!musOn||!AC)return;const want=musWant();
  for(const k in MUS){const m=MUS[k];if(!m.g)continue;const v=k===want?m.vol*musDip():0;
    if(v&&m.el.paused){if(AC.state==='suspended')AC.resume();m.el.play().catch(()=>{})}
    m.g.gain.setTargetAtTime(v,AC.currentTime,.35);
    if(v)m.off=0;else if(!m.el.paused&&++m.off>6){m.el.pause();if(k==='arena'&&want==='title')m.el.currentTime=0}}}
addEventListener('pointerdown',musUnlock,true);addEventListener('keydown',musUnlock,true);document.addEventListener('visibilitychange',musTick);setInterval(musTick,250);
