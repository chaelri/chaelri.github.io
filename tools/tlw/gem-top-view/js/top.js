/* tlw: complete top view. Straight-down camera that follows the hero; screen-up = the direction the hero's controls call "forward". */
(function(){
  const q=new URLSearchParams(location.search),HM=parseFloat(q.get('h'))||1.5;
  const base=camStep;
  camStep=function(dt){
    base(dt);
    if(G.title||CTS.on)return;
    const H=(VW()<VH()?58*HM:camDist()*HM),x=camT.x,z=camT.z;
    camera.up.set(-Math.sin(YAW),0,-Math.cos(YAW));
    camera.position.set(x,H,z);
    camera.lookAt(x,0,z);
  };
  /* skip the menus: straight into survival */
  const t=setInterval(()=>{
    if(!window.THREE||typeof startGame!=='function'||typeof G==='undefined'||!G.title)return;
    clearInterval(t);
    if(window.APP)return;setTimeout(()=>{try{
      const tt=document.getElementById('title');if(tt)tt.style.display='none';document.body.classList.remove('titling');
      academySet(false);kaelMode(false);G.cls=G.cls||'sword';G.mode='survival';startGame();
    }catch(e){console.error('tlw start',e)}},900);
  },200);
})();
