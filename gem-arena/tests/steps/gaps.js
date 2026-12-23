// Finds slots on the map that a hero fits into but only just: places to get wedged. Prints where they are.
//   node tests/play.mjs tests/steps/gaps.js --url '?mute&dev'
await start('sword','BR.auto=false');
console.log(await evalJS(`(()=>{for(const w of BR_WALLS)if(w.dyn||w.piece){w.x=199;w.z=199}const S=.25,N=Math.floor(BR_ARENA*2/S),at=i=>-BR_ARENA+(i+.5)*S,free=(x,z,r)=>{const o={x,z};brWallPush(o,r);return Math.hypot(o.x-x,o.z-z)<.004};
 const a=new Uint8Array(N*N),b=new Uint8Array(N*N);for(let j=0;j<N;j++)for(let i=0;i<N;i++){a[j*N+i]=free(at(i),at(j),.55);b[j*N+i]=free(at(i),at(j),.85)}
 const near=new Uint8Array(N*N);for(let j=0;j<N;j++)for(let i=0;i<N;i++)if(b[j*N+i])for(let v=-3;v<=3;v++)for(let u=-3;u<=3;u++)if(u*u+v*v<=7){const x=i+u,y=j+v;if(x>=0&&y>=0&&x<N&&y<N)near[y*N+x]=1}
 const seen=new Uint8Array(N*N),out=[];for(let c=0;c<N*N;c++)if(a[c]&&!near[c]&&!seen[c]){const q=[c];seen[c]=1;let n=0,sx=0,sz=0;while(q.length){const k=q.pop();n++;sx+=at(k%N);sz+=at((k/N)|0);for(const d of[1,-1,N,-N,N+1,N-1,-N+1,-N-1]){const m=k+d;if(m>=0&&m<N*N&&a[m]&&!near[m]&&!seen[m]){seen[m]=1;q.push(m)}}}if(n>1)out.push([+(sx/n).toFixed(1),+(sz/n).toFixed(1),n])}
 return out.length+' tight slots: '+JSON.stringify(out.sort((p,q)=>q[2]-p[2]).slice(0,40))})()`));
