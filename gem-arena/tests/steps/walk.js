// Does the map snag you? Walks a hero-sized circle from hundreds of spots in every direction and counts the steps where it stops dead
// although the wall in front is slanted enough to slide along. Also walks through every glass house door and checks nothing is walled in.
//   node tests/play.mjs tests/steps/walk.js --url '?mute&dev'
await start('sword','BR.auto=false');
console.log(await evalJS(`(()=>{const out={},R=.55,free=(x,z)=>{const o={x,z};brWallPush(o,R);return Math.hypot(o.x-x,o.z-z)<.01};
 const zones={glass:[-24,24,8.5],geode:[0,-27,9],library:[-24,-24,9.5],giant:[24,-20,9.5],ship:[0,27,10],middle:[0,0,11],chess:[24,24,9]};let s=7;const rnd2=()=>(s=(s*16807)%2147483647)/2147483647;
 const dyn=BR_WALLS.filter(w=>w.dyn);for(const w of dyn){w.x=99;w.z=99}
 /* round rooms: from the middle you should slide along the wall until you face it squarely, or go out of a door */
 for(const[k,[cx,cz,R0]]of Object.entries({glass:[-24,24,6.4],geode:[0,-27,7]})){let early=0,n=0;const at={};for(let i=0;i<400;i++){const a0=rnd2()*6.283,d0=(R0-2)*Math.sqrt(rnd2()),x=cx+Math.cos(a0)*d0,z=cz+Math.sin(a0)*d0;if(!free(x,z))continue;
   for(let j=0;j<16;j++){const a=j/16*6.283+.05,o={x,z};for(let t=0;t<200;t++){o.x+=Math.cos(a)*.12;o.z+=Math.sin(a)*.12;brWallPush(o,R);if(Math.hypot(o.x-cx,o.z-cz)>R0+1.5)break}
     n++;const d=Math.hypot(o.x-cx,o.z-cz);if(d<R0+1&&Math.abs(Math.atan2(Math.sin(Math.atan2(o.z-cz,o.x-cx)-a),Math.cos(Math.atan2(o.z-cz,o.x-cx)-a)))>.42){early++;const q=(o.x-cx).toFixed(0)+','+(o.z-cz).toFixed(0);at[q]=(at[q]||0)+1}}}
   out[k+' caught early']=(early/n*100).toFixed(1)+'%, worst '+Object.entries(at).sort((a,b)=>b[1]-a[1]).slice(0,4).map(e=>e.join(' x')).join(' | ')}
 /* everywhere: brushing past a corner (hitting the last 20 cm of something) should not stop you */
 {let hit=0,stop=0;for(let i=0;i<9000;i++){const o={x:(rnd2()-.5)*72,z:(rnd2()-.5)*72},a=rnd2()*6.283;if(!free(o.x,o.z))continue;const c=Math.cos(a),n=Math.sin(a);let first=null;for(let t=0;t<60&&!first;t++){o.x+=c*.12;o.z+=n*.12;if(!free(o.x,o.z))first={x:o.x,z:o.z}}if(!first)continue;
   const side=[-1,1].some(q=>{for(let u=0;u<14;u++)if(!free(first.x-n*q*.25+c*.12*u,first.z+c*q*.25+n*.12*u))return false;return true});if(!side)continue;hit++;const sx=o.x,sz=o.z;brWallPush(o,R);for(let t=0;t<14;t++){o.x+=c*.12;o.z+=n*.12;brWallPush(o,R)}if((o.x-sx)*c+(o.z-sz)*n<.5)stop++}
  out['corners that stop you']=stop+' of '+hit}
 const g={x:-24,z:24},doors={};for(const i of[2,6,10])for(const side of[-1,1]){const a=(i+.5)/12*Math.PI*2;let okd=0,tot=0;for(let off=-1.4;off<=1.41;off+=.2)for(const lean of[-.5,-.25,0,.25,.5]){const c=Math.cos(a),n=Math.sin(a),st=side<0?9:3.2,o={x:g.x+c*st-n*off,z:g.z+n*st+c*off};if(!free(o.x,o.z))continue;tot++;const h=a+(side<0?Math.PI:0)+lean*.6;for(let t=0;t<70;t++){o.x+=Math.cos(h)*.12;o.z+=Math.sin(h)*.12;brWallPush(o,R)}const d=Math.hypot(o.x-g.x,o.z-g.z);if(side<0?d<5.6:d>6.6)okd++}doors[(side<0?'in ':'out ')+i]=okd+'/'+tot}
 out.doors=doors;return JSON.stringify(out,null,1)})()`));
if(errors.length)console.log('ERRORS',errors.slice(0,3));
