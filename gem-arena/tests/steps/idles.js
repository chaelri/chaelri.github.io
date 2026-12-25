// A sheet of how every hero waits in the lobby, two moments each, and that none of them is the wave.
//   node tests/play.mjs tests/steps/idles.js --size 900x900 --out /tmp/idles --url '?mute&dev'
const until=async(e,n=60)=>{while(n--&&!(await evalJS(e)))await wait(150);return n>=0};
await evalJS(`localStorage.clear();landingTap();0`);await until(`UI.scr==='lobby'&&!washBusy`);await wait(600);
await evalJS(`for(const id of ['lbMe','lbTop','lbHero','lbGo','lbMates'])$(id).style.visibility='hidden';window.PT=null;{const f=menuPose;menuPose=function(c,h,a,raw,t){return f.call(this,c,h,a,raw,PT??t)}}0`);
const T={sword:[2,.8],bow:[4.5,1.5],support:[4,1],veya:[4.5,1.5],rook:[.3,5],bram:[4,1],sable:[3,.9],koa:[1,3.13],iris:[3,5],kiln:[3,1],vex:[1,3],lumi:[4,1.2]};
for(const[c,[a,b]]of Object.entries(T)){if(process.env.ONLY&&!process.env.ONLY.split(',').includes(c))continue;await evalJS(`G.cls='${c}';lobbyOn();LB.act=0;0`);for(const[i,t]of[a,b].entries()){await evalJS(`PT=${t};0`);await wait(520);await shot(c+i)}}
console.log(errors.length?'FAIL '+errors.slice(0,4).join('\n'):'ok   no errors');
