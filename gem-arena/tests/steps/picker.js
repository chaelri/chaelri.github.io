// The hero screen: every hero in turn, then the role filter.  node tests/play.mjs tests/steps/picker.js --url '?mute' [--phone] [--size 430x932]
await wait(1500);await evalJS(`SV.s.sel.char='bram';SCR.go('modes');0`);await wait(1800);
const only=process.argv.includes('--quick');
await shot('p-bram');await evalJS(`pickClass('sable');0`);await wait(only?900:350);await shot('p-sable');
if(!only){await wait(1200);await shot('p-sable-idle');await evalJS(`pickClass('bram');0`);await wait(1050);await shot('p-bram-slam')}
await evalJS(`pickRole('controller');0`);await wait(700);await shot('p-filter');
console.log(await evalJS(`JSON.stringify({cls:G.cls,shown:pickButtons.filter(b=>!b.hidden).map(b=>b.dataset.c),panel:(r=>[r.left,r.top,r.right,r.bottom].map(Math.round))(document.querySelector('.cl-panel').getBoundingClientRect()),vh:innerHeight,vw:innerWidth,scroll:document.querySelector('.cl-panel').scrollHeight-document.querySelector('.cl-panel').clientHeight})`));
