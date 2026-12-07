'use strict';
/* App mode (?app), used by the Expo shell in gem-survivors/: portrait, straight into survival, one hero.
   ?hero=sword|bow picks who is equipped. Everything here is a no-op on the normal web game. */
{
const Q=new URLSearchParams(location.search);
if(Q.has('app')){
  const HERO=Q.get('hero')==='bow'?'bow':'sword';
  const css=document.createElement('style');
  css.textContent='#teamSwitch,#toLobby,#toTitle,#title{display:none!important}';
  document.head.appendChild(css);
  // one hero: the other two start knocked out, so there is nobody to swap to
  const begin=teamBegin;
  teamBegin=function(k){begin(k);for(const[id,m]of Object.entries(TEAM.members))if(id!==k)m.hp=0;teamRender()};
  // haptics through the native shell
  const post=t=>{if(window.ReactNativeWebView)window.ReactNativeWebView.postMessage(t)};
  const HAP={shatter:'light',hurt:'heavy',die:'error',levelUp:'success',roar:'heavy'};
  const play=sfx;let last=0;
  sfx=function(n,...a){const h=HAP[n];if(h){const now=performance.now();if(h!=='light'||now-last>110){last=now;post(h)}}return play(n,...a)};
  addEventListener('pointerdown',()=>audio(),{once:true,capture:true}); // iOS only starts sound from a touch
  setTimeout(()=>{G.cls=HERO;G.mode='survival';document.documentElement.classList.remove('boot');academySet(false);kaelMode(false);startGame();post('ready')},0);
}
}
