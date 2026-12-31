'use strict';
THREE.ColorManagement.enabled=false;
const $=id=>document.getElementById(id);
/* progress save (meta/save.js); falls back to memory when storage is blocked */
const RAW_STORE=(()=>{try{localStorage.setItem('__ga','1');localStorage.removeItem('__ga');return localStorage}catch(e){const m=new Map();return{getItem:k=>m.has(k)?m.get(k):null,setItem:(k,v)=>m.set(k,String(v)),removeItem:k=>m.delete(k)}}})();
/* test mode (settings): the game runs on its own copy of the save, everything unlocked (js/climb.js). The real one is never written */
const TESTM=RAW_STORE.getItem('gemArenaDev')==='1';
const STORE=TESTM?{getItem:k=>RAW_STORE.getItem('dev.'+k),setItem:(k,v)=>RAW_STORE.setItem('dev.'+k,v),removeItem:k=>RAW_STORE.removeItem('dev.'+k)}:RAW_STORE;
function testMode(on){
  if(on)for(const k of['gemArenaSave','gemArenaRoyale']){const v=RAW_STORE.getItem(k);RAW_STORE.removeItem('dev.'+k+'.bak');if(v===null)RAW_STORE.removeItem('dev.'+k);else RAW_STORE.setItem('dev.'+k,v)}
  RAW_STORE.setItem('gemArenaDev',on?'1':'0');location.reload()}
const SV=loadSave(STORE,Date.now());
const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x)),seg=(t,a,b)=>clamp((t-a)/(b-a)),ease=k=>k*k*(3-2*k),easeOut=k=>1-(1-k)*(1-k);
const angLerp=(a,b,t)=>{const d=((b-a+Math.PI)%(Math.PI*2)+Math.PI*2)%(Math.PI*2)-Math.PI;return a+d*t};
const angDiff=(a,b)=>Math.abs(((b-a+Math.PI)%(Math.PI*2)+Math.PI*2)%(Math.PI*2)-Math.PI);
const rnd=(a,b)=>a+Math.random()*(b-a);
const ARENA0=APP?45:20;let ARENA=ARENA0; /* app: 5x the floor area */

// ================= sound (synthesized, no files) =================
let muted=new URLSearchParams(location.search).has('mute');
try{if(!muted&&localStorage.getItem('gemArenaMute')==='1')muted=true}catch(e){}
let AC=null,master=null;const last={};
function audio(){if(muted)return null;if(!AC){AC=new(window.AudioContext||window.webkitAudioContext)();master=AC.createGain();master.gain.value=.45;master.connect(AC.destination);loadSnd(AC)}if(AC.state==='suspended')AC.resume();return AC}
function tone({type='sine',f=440,f2,dur=.15,vol=.2,delay=0}){const a=audio();if(!a)return;const t=a.currentTime+delay,o=a.createOscillator(),g=a.createGain();o.type=type;o.frequency.setValueAtTime(f,t);if(f2)o.frequency.exponentialRampToValueAtTime(f2,t+dur);
  g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(vol,t+.006);g.gain.exponentialRampToValueAtTime(.0008,t+dur);o.connect(g);g.connect(master);o.start(t);o.stop(t+dur+.02)}
// starfall charge (Charlie picked B: reverse bell swell): a big bell played backwards swells out of nothing and peaks right on the release
const SREV={};
function playRev(b,vol,rate,endAt,idx=0){const L=SBUF[b];if(!AC||!L||!L.length)return;const src=L[idx%L.length];
  const r=SREV[b+idx]||(SREV[b+idx]=(()=>{const o=AC.createBuffer(src.numberOfChannels,src.length,src.sampleRate);for(let c=0;c<src.numberOfChannels;c++){const a=src.getChannelData(c),d=o.getChannelData(c);for(let i=0;i<a.length;i++)d[i]=a[a.length-1-i]}return o})());
  const s=AC.createBufferSource(),g=AC.createGain(),t=AC.currentTime;s.buffer=r;s.playbackRate.value=rate;g.gain.value=vol;s.connect(g);g.connect(master);
  const off=Math.max(0,r.duration-endAt*rate);s.start(t,off);s.stop(t+endAt+.03)}
function chargeSfx(dur){if(!audio())return;playRev('impactBell_heavy',.7,.9,dur,0);playRev('impactBell_heavy',.35,1.35,dur,1);playS('creak',.35,.7,.7,.1)}
let noiseBuf=null;
function noise({dur=.15,vol=.2,type='bandpass',f=1000,f2,q=1,delay=0}){const a=audio();if(!a)return;if(!noiseBuf){noiseBuf=a.createBuffer(1,a.sampleRate,a.sampleRate);const d=noiseBuf.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1}
  const t=a.currentTime+delay,s=a.createBufferSource(),fl=a.createBiquadFilter(),g=a.createGain();s.buffer=noiseBuf;fl.type=type;fl.Q.value=q;fl.frequency.setValueAtTime(f,t);if(f2)fl.frequency.exponentialRampToValueAtTime(f2,t+dur);
  g.gain.setValueAtTime(vol,t);g.gain.exponentialRampToValueAtTime(.0008,t+dur);s.connect(fl);fl.connect(g);g.connect(master);s.start(t,Math.random()*.5);s.stop(t+dur+.02)}
const SFX={
  swing(){noise({dur:.17,vol:.3,f:500,f2:2800,q:.9})},
  hit(big){tone({type:'triangle',f:big?600:820,f2:big?240:360,dur:.11,vol:.22});noise({dur:.05,vol:.25,type:'highpass',f:2500});if(big)tone({f:140,f2:55,dur:.18,vol:.35})},
  weak(){tone({f:1320,dur:.18,vol:.1});tone({f:1980,dur:.22,vol:.06,delay:.03})},
  shatter(){for(let i=0;i<6;i++)tone({f:rnd(1300,3600),dur:rnd(.18,.45),vol:.07,delay:i*.022});noise({dur:.22,vol:.18,type:'highpass',f:3500})},
  bow(){tone({type:'triangle',f:260,f2:120,dur:.13,vol:.2});noise({dur:.08,vol:.15,f:2200})},
  arrowHit(){noise({dur:.05,vol:.2,f:1600});tone({f:950,f2:480,dur:.07,vol:.12})},
  hurt(){tone({type:'sawtooth',f:200,f2:70,dur:.26,vol:.22});noise({dur:.2,vol:.25,type:'lowpass',f:500})},
  slam(){tone({f:95,f2:38,dur:.45,vol:.55});noise({dur:.4,vol:.35,type:'lowpass',f:350})},
  rumble(){tone({type:'triangle',f:70,f2:110,dur:.6,vol:.12})},
  spawn(){tone({f:420,f2:980,dur:.35,vol:.04})},
  heal(){tone({f:660,dur:.14,vol:.12});tone({f:990,dur:.2,vol:.1,delay:.08})},
  roll(){noise({dur:.22,vol:.18,f:350,f2:1100,q:.7})},
  wave(){[523,659,784,1047].forEach((f,i)=>tone({f,dur:.5,vol:.09,delay:i*.07}))},
  burn(){noise({dur:.06,vol:.06,f:900})},
  freeze(){tone({f:2400,f2:1500,dur:.3,vol:.08});noise({dur:.25,vol:.12,type:'highpass',f:4000})},
  root(){tone({type:'triangle',f:210,f2:130,dur:.22,vol:.15});noise({dur:.12,vol:.1,type:'lowpass',f:700})},
  heart(){tone({f:62,dur:.12,vol:.4});tone({f:58,dur:.14,vol:.3,delay:.16})},
  die(){tone({type:'triangle',f:420,f2:70,dur:.9,vol:.3})},
  spark(){tone({type:'square',f:1400,f2:300,dur:.12,vol:.06});noise({dur:.1,vol:.12,type:'highpass',f:3000})},
  levelUp(){[523,659,784,1047,1319].forEach((f,i)=>tone({type:'triangle',f,dur:.3,vol:.12,delay:i*.06}))},
  nova(){tone({f:180,f2:40,dur:.7,vol:.5});noise({dur:.6,vol:.35,type:'lowpass',f:1200,f2:200});[1047,1319,1568].forEach((f,i)=>tone({f,dur:.6,vol:.07,delay:.05+i*.05}))},
  spit(){tone({type:'square',f:700,f2:300,dur:.1,vol:.05})},
  roar(){tone({type:'sawtooth',f:90,f2:60,dur:.8,vol:.18});noise({dur:.6,vol:.15,type:'lowpass',f:400})},
};
// ===== sounds: Kenney CC0 samples (kenney.nl, sfx/License-kenney.txt). Each event has candidate mixes [file, volume, rate];
// the training page picks one per event (localStorage gemArenaSnd). The old synth plays until the clips are decoded.
const SFILES={footstep_concrete:['footstep_concrete_000.ogg','footstep_concrete_001.ogg','footstep_concrete_002.ogg'],cloth:['cloth1.ogg','cloth2.ogg','cloth3.ogg'],knifeSlice:['knifeSlice2.ogg'],clothBelt:['clothBelt2.ogg'],drawKnife:['drawKnife1.ogg','drawKnife2.ogg','drawKnife3.ogg'],impactPunch_medium:['impactPunch_medium_000.ogg','impactPunch_medium_001.ogg','impactPunch_medium_002.ogg'],impactPunch_heavy:['impactPunch_heavy_000.ogg','impactPunch_heavy_001.ogg','impactPunch_heavy_002.ogg'],impactGlass_light:['impactGlass_light_000.ogg','impactGlass_light_001.ogg','impactGlass_light_002.ogg'],impactGlass_medium:['impactGlass_medium_000.ogg','impactGlass_medium_001.ogg','impactGlass_medium_002.ogg'],impactGlass_heavy:['impactGlass_heavy_000.ogg','impactGlass_heavy_001.ogg','impactGlass_heavy_002.ogg'],impactMining:['impactMining_000.ogg','impactMining_001.ogg','impactMining_002.ogg'],impactBell_heavy:['impactBell_heavy_000.ogg','impactBell_heavy_001.ogg','impactBell_heavy_002.ogg'],glass:['glass_001.ogg','glass_002.ogg','glass_003.ogg'],confirmation:['confirmation_001.ogg','confirmation_002.ogg','confirmation_003.ogg'],explosionCrunch:['explosionCrunch_000.ogg','explosionCrunch_001.ogg','explosionCrunch_002.ogg'],pluck:['pluck_001.ogg','pluck_002.ogg'],laserSmall:['laserSmall_000.ogg','laserSmall_001.ogg','laserSmall_002.ogg'],impactWood_light:['impactWood_light_000.ogg','impactWood_light_001.ogg','impactWood_light_002.ogg'],impactWood_medium:['impactWood_medium_000.ogg','impactWood_medium_001.ogg','impactWood_medium_002.ogg'],impactWood_heavy:['impactWood_heavy_000.ogg','impactWood_heavy_001.ogg','impactWood_heavy_002.ogg'],impactPlate_light:['impactPlate_light_000.ogg','impactPlate_light_001.ogg','impactPlate_light_002.ogg'],impactPlate_heavy:['impactPlate_heavy_000.ogg','impactPlate_heavy_001.ogg','impactPlate_heavy_002.ogg'],impactSoft_medium:['impactSoft_medium_000.ogg','impactSoft_medium_001.ogg','impactSoft_medium_002.ogg'],impactSoft_heavy:['impactSoft_heavy_000.ogg','impactSoft_heavy_001.ogg','impactSoft_heavy_002.ogg'],error:['error_001.ogg','error_002.ogg','error_003.ogg'],lowFrequency_explosion:['lowFrequency_explosion_000.ogg','lowFrequency_explosion_001.ogg'],spaceEngineLow:['spaceEngineLow_000.ogg','spaceEngineLow_001.ogg','spaceEngineLow_002.ogg'],engineCircular:['engineCircular_000.ogg','engineCircular_001.ogg','engineCircular_002.ogg'],spaceEngineLarge:['spaceEngineLarge_000.ogg','spaceEngineLarge_001.ogg','spaceEngineLarge_002.ogg'],forceField:['forceField_000.ogg','forceField_001.ogg','forceField_002.ogg'],laserRetro:['laserRetro_000.ogg','laserRetro_001.ogg','laserRetro_002.ogg'],laserLarge:['laserLarge_000.ogg','laserLarge_001.ogg','laserLarge_002.ogg'],maximize:['maximize_001.ogg','maximize_002.ogg','maximize_003.ogg'],footstep_grass:['footstep_grass_000.ogg','footstep_grass_001.ogg','footstep_grass_002.ogg'],footstep_carpet:['footstep_carpet_000.ogg','footstep_carpet_001.ogg','footstep_carpet_002.ogg'],bong:['bong_001.ogg'],thrusterFire:['thrusterFire_000.ogg','thrusterFire_001.ogg','thrusterFire_002.ogg'],scratch:['scratch_001.ogg','scratch_002.ogg','scratch_003.ogg'],slime:['slime_000.ogg','slime_001.ogg'],creak:['creak1.ogg','creak2.ogg','creak3.ogg'],glitch:['glitch_001.ogg','glitch_002.ogg','glitch_003.ogg']};
const SND={
  cry_slam:[[['lowFrequency_explosion',0.55,0.85,0.8],['creak',0.7,0.55,0.7]]],
  cry_burst:[[['forceField',0.7,1.15,0.8]]],
  cry_spiral:[[['engineCircular',0.55,1.45,0.9]]],
  cry_rain:[[['thrusterFire',0.65,0.8,1],['explosionCrunch',0.3,0.6,0.5,0.5]]],
  cry_summon:[[['slime',0.7,0.75,0.8],['forceField',0.35,0.7,0.8]]],
  cry_dash:[[['spaceEngineLarge',0.55,1.15,0.55],['drawKnife',0.75,0.6,0.5]]],
  cry_last:[[['spaceEngineLarge',0.65,0.55,1.3],['lowFrequency_explosion',0.6,0.5,1.2],['explosionCrunch',0.6,0.6,1,0.35]]],
  swing:[[['cloth',.6,1.6],['knifeSlice',.4,1.15]],[['knifeSlice',.6,1]],[['cloth',.7,1.3],['knifeSlice',.3,1.15]]],
  hit:[[['impactPunch_medium',.5,1.1],['explosionCrunch',.25,1.6,.09]],[['impactPunch_medium',.6,1]],[['impactSoft_medium',.55,1.2],['scratch',.2,1.5,.08]]],
  weak:[[['impactPunch_heavy',.45,1.15],['explosionCrunch',.3,1.3,.15]],[['impactPlate_heavy',.35,1.3,.2]],[]],
  shatter:[[['explosionCrunch',.45,1.3,.4],['impactPunch_medium',.35,.9]],[['explosionCrunch',.45,1.2]],[['impactGlass_heavy',.55,1],['explosionCrunch',.25,1.3,.5]]],
  bow:[[['pluck',.6,.8],['knifeSlice',.25,1.6]],[['laserSmall',.35,1.3]],[['knifeSlice',.5,1.5]]],
  arrowHit:[[['impactWood_light',.5,1.1]],[['impactGlass_light',.5,1.1]],[['impactPlate_light',.45,1]]],
  hurt:[[['impactPunch_heavy',.8,.9]],[['impactSoft_heavy',.8,.9]],[['error',.5,.8]]],
  slam:[[['impactPlate_heavy',.6,.8],['impactSoft_heavy',.6,.7],['explosionCrunch',.3,1,.6]],[['impactPlate_heavy',.6,.8],['impactSoft_heavy',.6,.7]],[['explosionCrunch',.6,.8]]],
  rumble:[[['lowFrequency_explosion',.45,.6,.5]],[['engineCircular',.3,.5]],[['lowFrequency_explosion',.4,.6]]],
  spawn:[[['lowFrequency_explosion',.16,.9,.5],['explosionCrunch',.15,.7,.4,.08],['footstep_concrete',.16,.5,0,.1]],[['footstep_concrete',.5,.5],['explosionCrunch',.2,.5,.5]],[['footstep_concrete',.5,.6],['lowFrequency_explosion',.2,1.2,.35]]], // rising out of the ground: rumble swell + dirt and gravel
  heal:[[['maximize',.45,.9,.3],['forceField',.15,1.6,.3],['cloth',.18,1.8]],[['forceField',.3,1.6,.35],['cloth',.22,1.8]],[['impactGlass_light',.25,1.2],['forceField',.2,1.3,.3]]], // rising glide over a soft shimmer
  roll:[[['clothBelt',.5,1],['footstep_grass',.35,1]],[['clothBelt',.6,1]],[['footstep_grass',.6,1]]],
  wave:[[['impactBell_heavy',.45,1]],[['bong',.5,1]],[['confirmation',.5,.8]]],
  burn:[[['thrusterFire',.18,1.3,.15]],[['scratch',.15,1.2]],[['slime',.15,1.3]]],
  freeze:[[['impactGlass_light',.5,1.5],['glass',.3,1.3]],[['glass',.45,.9]],[['forceField',.3,1.5]]],
  root:[[['impactWood_medium',.5,1],['creak',.7,1.2,.4]],[['creak',.5,1]],[['impactWood_heavy',.5,.9]]],
  chest:[[['impactWood_heavy',.55,.8],['impactPlate_light',.3,1.15,0,.05]]], // a loot box breaking open
  heart:[[['impactSoft_heavy',.6,.6],['impactSoft_heavy',.45,.65,0,.16]],[['impactPunch_medium',.5,.5]],[['footstep_carpet',.7,.5]]],
  die:[[['explosionCrunch',.6,.7],['impactBell_heavy',.3,.5,1.5]],[['explosionCrunch',.6,.7]],[['impactBell_heavy',.5,.5]]],
  spark:[[['laserSmall',.45,1],['glitch',.35,1]],[['glitch',.3,1]],[['laserRetro',.25,1.2]]],
  levelUp:[[['maximize',.6,1],['impactBell_heavy',.25,1.5]],[['confirmation',.6,1]],[['impactBell_heavy',.45,1.5]]],
  nova:[[['impactPlate_heavy',.55,.8],['explosionCrunch',.6,.9],['lowFrequency_explosion',.5,1,1],['forceField',.3,.8]],[['lowFrequency_explosion',.8,1],['laserLarge',.35,.8]],[['forceField',.6,.6]]],
  spit:[[['slime',.4,1.6]],[['laserRetro',.2,1]],[['impactSoft_medium',.4,1.3]]],
  roar:[[['spaceEngineLarge',.5,.6,.9],['lowFrequency_explosion',.45,.5,1]],[['engineCircular',.5,.4]],[['lowFrequency_explosion',.6,.4]]]};
/* Charlie's picks 2026-12-22: takes made with Ear Shot (sfx/es-*.mp3); each replaces that event's mixes above */
for(const n of ['hit','weak','shatter','arrowHit','roll','heart','spawn','rumble','spark','freeze']){SFILES['es_'+n]=['es-'+n+'.mp3'];SND[n]=[[['es_'+n,n==='spawn'?.45:.8,1]]]}
Object.assign(SFILES,{heal_rise:['maximize_002.ogg'],heal_air:['forceField_001.ogg'],heal_cloth:['cloth2.ogg']});SND.heal=[[['heal_rise',.45,1,.3],['heal_air',.1,1.8,.35],['heal_cloth',.3,1.5]]]; // heal: Charlie picked the airy take
Object.assign(SFILES,{root_wood:['impactWood_heavy_000.ogg'],root_creak:['creak1.ogg']});SND.root=[[['root_wood',.55,.9],['root_creak',.7,1,.4]]]; // binding roots: Charlie picked the heavier wood
/* royale power-ups: each kind sounds like what it does; brBreak = a shield giving way */
Object.assign(SND,{pw_armor:[[['impactPlate_heavy',.4,1.25],['forceField',.35,1.3,.7]]],pw_power:[[['drawKnife',.8,.8],['impactBell_heavy',.4,1,1.2,.06]]],pw_boots:[[['cloth',.8,1.7],['thrusterFire',.3,1.7,.35],['confirmation',.4,1.25,0,.05]]],pw_visor:[[['glass',.45,1.5],['maximize',.45,1.25,0,.05]]],brBreak:[[['impactGlass_heavy',.7,1],['impactGlass_medium',.45,1.35,0,.04]]]});
const SBUF={};let sndPick={},sndLoading=false;try{sndPick=JSON.parse(localStorage.getItem('gemArenaSnd')||'{}')}catch(e){}
function loadSnd(a){if(sndLoading)return;sndLoading=true;for(const[b,fs]of Object.entries(SFILES))for(const f of fs)fetch('sfx/'+f).then(r=>r.arrayBuffer()).then(x=>a.decodeAudioData(x)).then(buf=>(SBUF[b]=SBUF[b]||[]).push(buf)).catch(()=>{})}
try{loadSnd(new OfflineAudioContext(1,1,44100))}catch(e){}
function playS(b,vol,rate,cap,delay){const L=SBUF[b];if(!AC||!L||!L.length)return false;const s=AC.createBufferSource(),g=AC.createGain(),t=AC.currentTime+(delay||0);s.buffer=L[Math.floor(Math.random()*L.length)];s.playbackRate.value=rate*(.94+Math.random()*.12);
  g.gain.setValueAtTime(vol,t);s.connect(g);g.connect(master);s.start(t);if(cap){g.gain.setValueAtTime(vol,t+cap*.6);g.gain.linearRampToValueAtTime(0,t+cap);s.stop(t+cap+.02)}return true}
function playMix(n,i,big){const C=SND[n];if(!C)return false;const L=C[i]||C[0];if(!L.length)return true;let ok=false;for(const[b,v,r,cap,dl]of L)ok=playS(b,v*(big?1.35:1),r*(big?.82:1),cap,dl)||ok;return ok}
/* attack warnings Charlie picked (mixkit.co recordings): gold = beast snap, red = double glint; k* = Kael: E, R, ultimate, hurt (two, alternating) and falling.
   layer: [file, rate, volume, start s, length s, highpass Hz]; the silence at the head of each recording is skipped. */
const CUE={sigGold:[['mixkit-1966',1.5,1,0,.35,200],['mixkit-2793',1.4,.7,.1,.35,1500]],kVoiceE:[['mixkit-2174',1,1,0,.8,0]],kVoiceR:[['mixkit-2171',1,1,0,1.4,0]],kUlt:[['mixkit-2175',1,1,0,2,0]],
  kHurtA:[['mixkit-2173',1,1,0,1.4,0]],kHurtB:[['mixkit-2197',1,1,0,1.4,0]],kFall:[['mixkit-2768',1,1,0,2,0]],sigRed:[['mixkit-2793',1.7,.8,0,.16,2000],['mixkit-2793',2.05,1,.11,.4,2000]]},CBUF={};
/* Veya and Rook: Charlie's picks 2026-12-24 (sfx/vr-*.mp3), already mixed, so they play whole: no skip, no fade. gap = fewest ms between repeats */
for(const k of 'vyCast vyHit vyBriar vySeed vyCrush vyUltRise vyUltPlunge vyVenom vyTick vyWither vySpore rkZap rkSurge rkTrip rkRail rkShort rkUltCharge rkPylon rkSlam rkStatic rkShock rkOverload rkCond'.split(' '))CUE[k]=[['vr-'+k,1,.76,k==='rkStatic'?.08:0,3,0,1]];
for(const[k,g]of Object.entries({vyHit:70,vyVenom:150,vyTick:250,vyWither:200,vySpore:200,rkStatic:90,rkPylon:260,rkCond:200}))CUE[k].gap=g;
/* Bram and Sable: mixed from recordings the same way (tools: Ear Shot), sfx/bs-*.mp3 */
for(const k of 'bmSwing bmHit bmSlam bmAfter bmGrit bmCharge bmBash bmGuard bmBlock bmWave bmUltCharge bmUltLeap bmUltSlam sbFang sbHit sbAmbush sbStep sbStab sbVeil sbUltRise sbUltGone sbCut sbUltBurst'.split(' '))CUE[k]=[['bs-'+k,1,.76,0,3.4,0,1]];
for(const[k,g]of Object.entries({bmHit:80,bmBlock:110,bmGrit:400,sbHit:60,sbCut:70,bmBash:120}))CUE[k].gap=g;
for(const k of 'irFocus irHit irKick irLoad irPair irPierce irPrism irShot koBite koBreach koBreak koCircle koDive koFall koHit koJab koMega koRoar koSurf koSwim koWipe'.split(' ')){CUE[k]=[['ki-'+k,1,.76,0,3.4,0,1]];CUE[k].gap=75}
CUE.koDash=[['ki-koDive',1.25,.6,0,.5,0,1],['ki-koSwim',1.15,.5,.05,.6,0,1]];
function loadCues(a){for(const id of new Set(Object.values(CUE).flat().map(l=>l[0])))fetch('sfx/'+id+'.mp3').then(r=>r.arrayBuffer()).then(x=>a.decodeAudioData(x)).then(b=>{const d=b.getChannelData(0);let i=0;while(i<d.length&&Math.abs(d[i])<.03)i++;CBUF[id]={b,skip:Math.max(0,i/b.sampleRate-.004)}}).catch(()=>{})}
try{loadCues(new OfflineAudioContext(1,1,44100))}catch(e){}
function playCue(n){const t0=AC.currentTime+.01;for(const[id,rate,v,at,len,hp,flat]of CUE[n]){const x=CBUF[id];if(!x)continue;const s=AC.createBufferSource(),g=AC.createGain(),t=t0+at;s.buffer=x.b;s.playbackRate.value=rate;let node=s;if(hp){const f=AC.createBiquadFilter();f.type='highpass';f.frequency.value=hp;s.connect(f);node=f}
  node.connect(g);g.connect(master);const V=v*1.45;g.gain.setValueAtTime(V,t);if(!flat){g.gain.setValueAtTime(V,t+len*.45);g.gain.exponentialRampToValueAtTime(.001,t+len)}s.start(t,flat?0:x.skip);s.stop(t+len+.02)}}
function sfx(n,...a){if(CUE[n]){const now=performance.now();if(last[n]&&now-last[n]<(CUE[n].gap||28))return;last[n]=now;try{if(audio())playCue(n)}catch(e){}return}const now=performance.now();if(last[n]&&now-last[n]<28)return;last[n]=now;if(SND[n]){try{if(audio())playMix(n,sndPick[n]??0,n==='hit'&&a[0])}catch(e){}return} // samples only: never fall back to the old synth
  try{SFX[n](...a)}catch(e){}}
const ICON_ON='<path d="M4 9v6h4l5 4V5L8 9z"/><path d="M16 9a4 4 0 0 1 0 6M18.5 6.5a8 8 0 0 1 0 11"/>',ICON_OFF='<path d="M4 9v6h4l5 4V5L8 9z"/><path d="M17 9l5 6M22 9l-5 6"/>';
function setMute(m,save=true){muted=m;$('sndI').innerHTML=m?ICON_OFF:ICON_ON;if(save){try{localStorage.setItem('gemArenaMute',m?'1':'0')}catch(e){}}if(!m)audio()}
$('snd').onclick=()=>setMute(!muted);setMute(muted,false);

