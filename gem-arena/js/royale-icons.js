'use strict';
/* ================= royale: the power-up icons =================
   Gold icon, a thick band of the tier colour around it, a solid disc of the same colour on the floor. The same art on the ground, the name tags and the HUD.
   Drawn on a 24 grid: [path, part]. 'cut' = punched detail, 'dot' = glint. */
const brIco=(()=>{
  const INK='#1c1315',circ=(x,y,r)=>`M${x-r} ${y}a${r} ${r} 0 1 0 ${2*r} 0a${r} ${r} 0 1 0 ${-2*r} 0z`,
    star='M'+Array.from({length:10},(_,i)=>{const a=-Math.PI/2+i*Math.PI/5,k=i%2?5.4:11.6;return(12+Math.cos(a)*k).toFixed(2)+' '+(12.6+Math.sin(a)*k).toFixed(2)}).join('L')+'z';
  const S={
    power:{rot:45,p:[['M12 -1.5L15.6 3V14.5H8.4V3z'],['M5 14.2H19V17.6H5z'],['M10.3 17.6H13.7V21.4H10.3z','cut'],[circ(12,22.6,2.1)]]},
    armor:{p:[['M12 1.5L21 4.8V11C21 16.8 17 20.8 12 23C7 20.8 3 16.8 3 11V4.8z'],['M12 6.4L16.6 8.1V11.4C16.6 14.4 14.6 16.7 12 18C9.4 16.7 7.4 14.4 7.4 11.4V8.1z','cut']]},
    visor:{p:[['M.6 12C5.4 3.6 18.6 3.6 23.4 12C18.6 20.4 5.4 20.4 .6 12z'],[circ(12,12,4.9),'cut'],[circ(13.6,10.3,1.6),'dot']]},
    boots:{p:[['M15 .8L3.6 13.8H10.2L8 23.2L20.6 9.6H13.6z']]},
    medkit:{p:[['M8.6 2.2H15.4V8.6H21.8V15.4H15.4V21.8H8.6V15.4H2.2V8.6H8.6z']]},
    ult:{p:[[star]]}};
  /* centred on the canvas; c = the five tier steps */
  return(cv,kind,c)=>{const x=cv.getContext('2d'),n=cv.width,size=n*.66,set=S[kind],P=set.p.map(([d,r])=>[new Path2D(d),r]);
    x.save();x.translate((n-size)/2,(n-size)/2);x.scale(size/24,size/24);x.lineCap=x.lineJoin='round';
    x.translate(12,12);if(set.rot)x.rotate(set.rot*Math.PI/180);x.scale(.94,.94);x.translate(-12,set.rot?-11.6:-12);
    for(const[w,col]of[[11,INK],[8.4,c[2]],[3.6,INK]]){x.lineWidth=w;x.strokeStyle=col;P.forEach(p=>x.stroke(p[0]))}
    const gold=x.createLinearGradient(0,0,0,24);gold.addColorStop(0,'#FFF6C4');gold.addColorStop(.45,'#FFCF4A');gold.addColorStop(1,'#E08A14');
    for(const[p,r]of P){x.fillStyle=r==='cut'?'#7A4308':r==='dot'?'#fff':gold;x.fill(p)}
    x.restore();return cv}})();
