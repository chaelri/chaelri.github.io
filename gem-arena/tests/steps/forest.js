// Is the hollow wood laid out right? Nothing planted in the river, every bit of ground reachable, every road and door open, ferns and loot in the clear.
//   node tests/play.mjs tests/steps/forest.js --url '?mute&dev&map=forest'
await start('sword','BR.auto=false');
console.log(await evalJS(`(()=>{const out={},f=v=>+v.toFixed(1);brGrid();const N=BRP.N,bl=BRP.block,seen=new Int32Array(N*N),parts=[];
 for(let c=0;c<N*N;c++)if(!bl[c]&&!seen[c]){const q=[c],id=parts.length+1;seen[c]=id;let n=0;while(q.length){const k=q.pop();n++;const x=k%N,y=(k/N)|0;for(const[i,j]of[[1,0],[-1,0],[0,1],[0,-1]]){const a=x+i,b=y+j;if(a<0||b<0||a>=N||b>=N)continue;const m=b*N+a;if(!bl[m]&&!seen[m]){seen[m]=id;q.push(m)}}}parts.push([n,f(brMid(c%N)),f(brMid((c/N)|0))])}
 parts.sort((a,b)=>b[0]-a[0]);out['ground you can stand on']=Math.round(parts[0][0]/N/N*100)+'%';out['cut off']=parts.slice(1);
 out['in the river']=BR_WALLS.filter(w=>fwAt(FW.deep,w.x,w.z)<.2).map(w=>[f(w.x),f(w.z)]);
 out['ferns over water or walls']=BR_BUSH.filter(b=>{for(const i of[-.8,0,.8])for(const j of[-.8,0,.8]){const x=b.x+i*b.hw,z=b.z+j*b.hd;if(brInWall(x,z,-.2)||fwAt(FW.riv,x,z)<.3||fwAt(FW.shal,x,z)<.2||brRoomAt(x,z))return true}}).map(b=>[b.x,b.z]);
 out['ferns over lanterns']=BR_LAMPS.filter(l=>brBushAt(l.x-.6,l.z)>=0).map(l=>[f(l.x),l.z]);
 const bad=[];for(const[w,...l]of FW_PATHS)for(const p of new THREE.CatmullRomCurve3(l.map(([x,z])=>new THREE.Vector3(x,0,z)),false,'centripetal').getPoints(l.length*8))if(brBad(p.x,p.z,.6)&&!brRoomAt(p.x,p.z)||brBushAt(p.x,p.z)>=0)bad.push([f(p.x),f(p.z)]);out['roads blocked']=bad;
 out['loot stuck']=BR_ROOMS.flatMap(r=>r.loot.map(([x,z])=>[r.x+x,r.z+z,r.id])).filter(([x,z])=>brBad(x,z,.6));
 out['doors shut']=BR_ROOMS.flatMap(r=>r.doors.map(d=>[d.x,d.z,r.id])).filter(([x,z,id])=>{const r=BR_ROOMS.find(q=>q.id===id),a=Math.atan2(r.z-z,r.x-x);return brBad(x,z,.6)||!brPath(x,z,r.x+r.loot[0][0],r.z+r.loot[0][1])}).map(d=>[f(d[0]),f(d[1]),d[2]]);
 /* hero-sized circle pushed about: does a corner ever hold it? */
 let s=7;const rn=()=>(s=(s*16807)%2147483647)/2147483647;let bank=0;for(let i=0;i<4000;i++){const o={x:(rn()-.5)*76,z:(rn()-.5)*76};brWallPush(o,.55);brWallPush(o,.55);const a=rn()*6.283;for(let t=0;t<60;t++){o.x+=Math.cos(a)*.24;o.z+=Math.sin(a)*.24;brWallPush(o,.55);if(fwAt(FW.deep,o.x,o.z)<-.05){bank++;break}}}out['walked into the river']=bank+' of 4000';
 {const s=[];for(let k=0;k<20;k++){const n=10,off=k*.3;for(let i=0;i<n;i++){const a=off+i/n*Math.PI*2,q=35.6/Math.max(Math.abs(Math.cos(a)),Math.abs(Math.sin(a))),p=brStart(Math.cos(a)*q,Math.sin(a)*q);if(brBad(p.x,p.z,.6)||brRoomAt(p.x,p.z)||brBushAt(p.x,p.z)>=0)s.push([f(p.x),f(p.z)])}}out['bad starts']=s}
 return JSON.stringify(out,null,1).replace(/\\n\\s{2,}/g,' ')})()`));
if(errors.length)console.log('ERRORS',errors.slice(0,3));
