const base=await js('location.origin')
for(let i=1;i<=10;i++){
 if(i>1){await send('Page.navigate',{url:base+'/index.html?m='+i+'&hero='+['','cade','wren','bram','arlo','veya','lumi','kest','cade','wren','bram'][i]});await wait(300)}
 for(let n=0;n<80&&!(await js('window.lab?.mode==='+i));n++)await wait(100)
 await js("document.head.insertAdjacentHTML('beforeend','<style>#stage>*:not(canvas),#brMap{display:none!important}</style>')")
 await ev('BR.hold=0;BR.live=true;G.noAttack=false;P.heat=100;BR.bots[0].x=P.x+3;BR.bots[0].z=P.z-2;')
 await wait(280)
 console.log(i,await ev(`(()=>{const L=window.lab;
 if(${i}===9){P.hp=P.max*.23;renderHp()}
 if(${i}===10)for(let j=0;j<6;j++)L.damage(P,BR.bots[j%4],10,false,false);
 const target=[0,3.66,3.95,17.7,3.55,1.5,4.97,5.07,1,1,1][${i}];
 while(L.state().time<target)L.tick(1/120);
 BR.hold=100;return [L.events,BR.fin!=null]})()`))
 await wait(130);await shot('play'+i)
 if(errors.length)break
}
