// Is a place laid out right? Every bit of ground reachable, every road and door open, bushes and loot in the clear. Works for the bay, the sands and the fair.
//   node tests/play.mjs tests/steps/world.js --url '?mute&dev&map=bay'
await start('sword','BR.auto=false');
console.log(await evalJS(`(()=>{const out={map:BR_MAP.id},f=v=>+v.toFixed(1);brGrid();const N=BRP.N,bl=BRP.block,seen=new Int32Array(N*N),parts=[];
 for(let c=0;c<N*N;c++)if(!bl[c]&&!seen[c]){const q=[c],id=parts.length+1;seen[c]=id;let n=0;while(q.length){const k=q.pop();n++;const x=k%N,y=(k/N)|0;for(const[i,j]of[[1,0],[-1,0],[0,1],[0,-1]]){const a=x+i,b=y+j;if(a<0||b<0||a>=N||b>=N)continue;const m=b*N+a;if(!bl[m]&&!seen[m]){seen[m]=id;q.push(m)}}}parts.push([n,f(brMid(c%N)),f(brMid((c/N)|0))])}
 parts.sort((a,b)=>b[0]-a[0]);out['ground you can stand on']=Math.round(parts[0][0]/N/N*100)+'%';out['cut off']=parts.slice(1);
 out['bushes on walls or in rooms']=BR_BUSH.filter(b=>{for(const i of[-.8,0,.8])for(const j of[-.8,0,.8]){const x=b.x+i*b.hw,z=b.z+j*b.hd;if(brInWall(x,z,-.2)||brRoomAt(x,z))return true}}).map(b=>[b.x,b.z]);
 out['bushes over lanterns']=BR_LAMPS.filter(l=>brBushAt(l.x-.6,l.z)>=0).map(l=>[f(l.x),f(l.z)]);
 const bad=[],paths=BR_MAP.id==='bay'?BY_PATHS:BR_MAP.id==='sands'?SN_PATHS:BR_MAP.id==='wilds'?WL_PATHS:FR_PATHS;for(const[w,...l]of paths)for(const p of l.length<3?Array.from({length:30},(_,i)=>({x:l[0][0]+(l[1][0]-l[0][0])*i/29,z:l[0][1]+(l[1][1]-l[0][1])*i/29})):new THREE.CatmullRomCurve3(l.map(([x,z])=>new THREE.Vector3(x,0,z)),false,'centripetal').getPoints(l.length*6)){const r=brRoomAt(p.x,p.z);if(Math.max(Math.abs(p.x),Math.abs(p.z))<39&&!r&&(brBad(p.x,p.z,.6)||brBushAt(p.x,p.z)>=0))bad.push([f(p.x),f(p.z)])}out['roads blocked']=bad;
 out['loot stuck']=BR_ROOMS.flatMap(r=>r.loot.map(([x,z])=>[r.x+x,r.z+z,r.id])).filter(([x,z])=>brBad(x,z,.6));
 out['guards stuck']=BR_ROOMS.filter(r=>r.guard&&brBad(r.x+r.guard[1],r.z+r.guard[2],.8)).map(r=>r.id);
 out['doors shut']=BR_ROOMS.flatMap(r=>r.doors.map(d=>[d.x,d.z,r.id])).filter(([x,z,id])=>{const r=BR_ROOMS.find(q=>q.id===id),a=Math.atan2(r.z-z,r.x-x);return brBad(x,z,.6)||!brPath(x,z,r.x+r.loot[0][0],r.z+r.loot[0][1])}).map(d=>[f(d[0]),f(d[1]),d[2]]);
 /* walk from the road straight through every door without steering */
 out['doors you cannot walk straight into']=BR_ROOMS.flatMap(r=>r.doors.map(d=>{const L=Math.hypot(d.x-r.x,d.z-r.z)||1,ax=r.round?(d.x-r.x)/L:Math.abs(d.x-r.x)/r.hw>Math.abs(d.z-r.z)/r.hd?Math.sign(d.x-r.x):0,az=r.round?(d.z-r.z)/L:ax?0:Math.sign(d.z-r.z),o={x:d.x+ax*4,z:d.z+az*4};for(let t=0;t<40;t++){o.x-=ax*.15;o.z-=az*.15;brWallPush(o,.55)}const off=(o.x-d.x)*ax+(o.z-d.z)*az;return off>-1?[r.id,f(d.x),f(d.z),f(off)]:null})).filter(Boolean);
 {let s=7;const rn=()=>(s=(s*16807)%2147483647)/2147483647;let k=0;const at=[];for(let i=0;i<3000;i++){const o={x:(rn()-.5)*76,z:(rn()-.5)*76};if(brBad(o.x,o.z,.5))continue;const a=rn()*6.283;for(let t=0;t<60;t++){o.x+=Math.cos(a)*.24;o.z+=Math.sin(a)*.24;brWallPush(o,.55)}if(brInWall(o.x,o.z,.2)){k++;at.push([f(o.x),f(o.z)])}}out['pushed into a wall']=k+' of 3000 '+JSON.stringify(at.slice(0,4))}
 {const s=[];for(let k=0;k<20;k++){const n=10,off=k*.3;for(let i=0;i<n;i++){const a=off+i/n*Math.PI*2,q=35.6/Math.max(Math.abs(Math.cos(a)),Math.abs(Math.sin(a))),p=brStart(Math.cos(a)*q,Math.sin(a)*q);if(brBad(p.x,p.z,.6)||brRoomAt(p.x,p.z)||brBushAt(p.x,p.z)>=0)s.push([f(p.x),f(p.z)])}}out['bad starts']=s}
 return JSON.stringify(out,null,1).replace(/\\n\\s{2,}/g,' ')})()`));
if(errors.length)console.log('ERRORS',errors.slice(0,3));
