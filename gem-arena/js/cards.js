'use strict';
/* level-up cards: squircle blobs with the gem icon on top, on every build (web and app) */
{
  const ICO={dmg:'<path d="M12 3l7 9-7 9-7-9zM12 8v8M8 12h8"/>',speed:'<path d="M13 3L5 14h6l-1 7 9-12h-6z"/>',multi:'<path d="M12 21v-8M12 13L5 5M12 13l7-8M5 10V5h5M19 10V5h-5"/>',
    pierce:'<path d="M3 21L21 3M13 3h8v8M7 10l7 7"/>',arc:'<path d="M3 18C5 6 19 6 21 18M7 18c1-5 9-5 10 0"/>',spin:'<path d="M20 12a8 8 0 1 1-3-6.2M17 2v4h-4"/>',
    hp:'<path d="M12 20S4 15 4 9a4 4 0 0 1 8-1 4 4 0 0 1 8 1c0 6-8 11-8 11z"/>',move:'<path d="M5 6l6 6-6 6M13 6l6 6-6 6"/>',crit:'<path d="M12 2l3 7 7 3-7 3-3 7-3-7-7-3 7-3z"/>',
    status:'<path d="M12 3l9 16H3zM12 10v4M12 17v.1"/>',magnet:'<path d="M6 4v8a6 6 0 0 0 12 0V4M6 8h4V4M14 4v4h4"/>',roll:'<path d="M4 12a8 8 0 0 1 14-5M18 3v4h-4M4 18h7M15 18h5"/>',
    nova:'<circle cx="12" cy="12" r="4"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2"/>'};
  const squircle=(w,h,r)=>{const p=[];const c=(cx,cy,a0)=>{for(let i=0;i<=14;i++){const a=a0+i/14*Math.PI/2,x=Math.cos(a),y=Math.sin(a);p.push((cx+r*Math.sign(x)*Math.abs(x)**.5).toFixed(1)+' '+(cy+r*Math.sign(y)*Math.abs(y)**.5).toFixed(1))}};
    c(w-r,r,-Math.PI/2);c(w-r,h-r,0);c(r,h-r,Math.PI/2);c(r,r,Math.PI);return `path('M${p.join('L')}Z')`};
  function dressCards(){
    for(const b of $('cards').querySelectorAll('.card2:not([data-dressed])')){
      const k=b.dataset.u,u=UPS[k];b.dataset.dressed=1;b.dataset.kind=u[4]?'act':u[3]?'pas':'stat';
      if(!b.querySelector('i'))b.insertAdjacentHTML('beforeend','<i>upgrade</i>');
      b.insertAdjacentHTML('afterbegin',`<s class="sq"></s><div class="ic">${GEM_SVG}<svg viewBox="0 0 24 24">${ACI[k]||SKI[k]||ICO[k]||ICO.crit}</svg></div>`);
      const bg=b.firstElementChild,w=b.offsetWidth,h=b.offsetHeight;if(w)bg.style.clipPath=squircle(w,h,Math.min(55,w/2,h/2));
    }
  }
  new MutationObserver(dressCards).observe($('cards'),{childList:true});
  const css=document.createElement('style');css.textContent=`
.rb,#skills .sk,#over .og,#cards .ic{color:#FFF8EC!important}
#cards{gap:48px!important;padding-top:40px;overflow:visible!important}
#cards .card2{position:relative!important;isolation:isolate;display:flex!important;flex-direction:column;align-items:center;gap:4px;text-align:center!important;padding:48px 24px 24px!important;background:none!important;border:0!important;box-shadow:none!important;overflow:visible!important;color:#4A3828}
#cards .card2 .sq{position:absolute;inset:0;z-index:-1;background:#F6F0E1;text-decoration:none}
#cards .card2 kbd{display:none}
#cards .card2 b,#cards .card2 span,#cards .card2 i{margin:0!important;padding:0!important;width:100%;text-align:center}
#cards .card2 i{margin:0;font-style:normal;font-weight:700;color:var(--tag)}
#cards .card2[data-kind=act]{--c1:#ede6ff;--c2:#c4b5fd;--c3:#a78bfa;--c4:#7c5cd6;--c5:#4a3386;--tag:#5b3fb0}
#cards .card2[data-kind=pas]{--c1:#d6fff4;--c2:#8ff0d4;--c3:#3fd3a5;--c4:#17a07a;--c5:#0b5e47;--tag:#0b6a50}
#cards .card2[data-kind=stat]{--c1:#ffd6e7;--c2:#f9a8d4;--c3:#f472b6;--c4:#db2777;--c5:#9d174d;--tag:#a3174f}
#cards .ic{position:absolute;left:50%;top:-40px;translate:-50% 0;width:80px;height:80px;display:grid;place-items:center;filter:drop-shadow(0 4px 5px rgba(30,22,12,.35))}
#cards .ic .gem{display:block!important;position:absolute;inset:0;width:100%;height:100%}#cards .ic .gem .veil{display:none}#cards .ic .gem,#cards .ic .gem *{stroke:none!important}
body:has(#lvl[style*="grid"]) :is(#hud,#stats,#skills,#pz,#snd,#edges,#teamSwitch){visibility:hidden}
#cards .ic>svg:not(.gem){position:relative;width:44%;height:44%;fill:none;stroke:#FFF8EC;stroke-width:2.4;stroke-linecap:round;stroke-linejoin:round;filter:drop-shadow(0 1px 2px rgba(40,10,30,.9))}`;
  document.head.appendChild(css);
}
