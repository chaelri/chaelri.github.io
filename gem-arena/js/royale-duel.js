/* ---- Kael's F: whoever starts it first holds the other one in place until it is over. One rule for you and the rivals ----
   Who holds whom is read from the ultimate that is running, never stored, so a hold cannot outlive it. */
const brUlting=u=>u.isMe?!!(KA.ult||P.stormT>0||WS.cine||SOL.action&&SOL.action.kind==='ult'||(typeof VY!=='undefined'&&VY.cine)||(typeof RK!=='undefined'&&RK.cine)||kitCine()):!!(u.act&&u.act.k==='ult');
function brHeldBy(u){ // the Kael whose ultimate has u, or null
  if(G.mode!=='royale'||!u||BR.over||BR.fin||brUlting(u))return null;
  if(u.isBot&&P.alive&&KA.ult&&KA.ult.type==='F'&&KA.ult.tg===u)return BR.me;
  return BR.bots.find(b=>b.state!=='dead'&&b.sword&&b.act&&b.act.k==='ult'&&b.act.f===u)||null}
/* can Kael's F start on f? Not while f is in an ultimate of their own (untouchable) or already in somebody else's */
const brCanSeize=f=>!f||!f.isBot&&!f.isMe||!brUlting(f)&&!brHeldBy(f);
/* yours goes to a hero before a monster or a box, like theirs */
function brHeroNear(r){let o=null;for(const b of BR.bots){const d=Math.hypot(b.x-P.x,b.z-P.z);if(kAlive(b)&&d-kRad(b)<r&&royaleCanTarget(b)){r=d-kRad(b);o=b}}return o}
/* the moment it starts: whatever they were doing stops, a roll or a waiting F included */
function brSeize(u){
  if(u){const x=u.isMe?P.x:u.x,z=u.isMe?P.z:u.z,ref=u.isMe?P:u;
    if(brNear(x,z)&&(u.isMe||u.g&&u.g.visible)&&G.time-(ref.trapPopT??-9)>.6){ref.trapPopT=G.time;popNum(x,KA.ult?1.8:3.15,z,'trapped','say')}}
  if(!u.isMe){if(u.isBot)Object.assign(u,{act:null,rollT:0,inv:0,vx:0,vz:0,kx:0,kz:0,pin:null});return}
  P.qk=null;P.mv=null;P.atkT=-1;P.roll=P.dashT=P.xT=P.whirlT=P.quakeT=P.spinT=P.inv=0;P.vx=P.vz=P.kx=P.kz=0;u.pin=null;
  if(SOL.action){SOL.action=null;battleWarden.pole.visible=true;solEndCamera()}
  if(typeof RK!=='undefined')RK.dash=null;for(const k in KIT)KIT[k].S.dash=KIT[k].S.act=null}
/* every frame: pinned to the spot until the thrust lands, then that hit may push them, but they stay locked to the end */
function brPin(u,o){
  const by=brHeldBy(u);if(!by){u.pin=null;return null}
  if((by.isMe?KA.ult:by.act).struck)return by;
  if(!u.pin)u.pin={x:o.x,z:o.z};o.x=u.pin.x;o.z=u.pin.z;o.vx=o.vz=o.kx=o.kz=0;return by}

/* ---- both health bars across the top while you are in it, on either side of it ---- */
const DUEL={foe:null,t:0,held:false,me:{},it:{}};
function brDuelSide(s,el,name,face,hp,max,guard,raw){
  if(s.el!==el||s.name!==name){s.el=el;s.name=name;s.lag=hp/max;s.wait=0;s.key='';el.innerHTML=`${brHead(face)}<div><p><b>${name}</b><em></em></p><div class="b"><i class="g"></i><i class="f"></i><i class="s"></i></div></div>`;[s.g,s.f,s.s]=el.querySelectorAll('.b i');s.n=el.querySelector('em')}
  if(hp+guard>max)max=hp+guard;const q=clamp(hp/max),w=clamp(guard/max);if(q<s.q)s.wait=.35;s.q=q; /* the white part shows what the last hits took */
  if((s.wait-=raw)<=0)s.lag+=(q-s.lag)*(1-Math.exp(-7*raw));s.lag=Math.max(s.lag,q);
  const key=[Math.ceil(hp),Math.ceil(guard),s.lag.toFixed(3)].join();if(key===s.key)return;s.key=key;
  s.f.style.width=q*100+'%';s.g.style.width=s.lag*100+'%';s.s.style.width=w*100+'%';s.s.style.setProperty('--at',Math.min(q,1-w)*100+'%');
  s.n.textContent=Math.max(0,Math.ceil(hp))+(guard>=1?' +'+Math.ceil(guard):'')}
function brDuelTick(raw){
  const by=brPin(BR.me,P),u=KA.ult,foe=u&&u.type==='F'&&u.tg&&u.tg.isBot?u.tg:by;
  if(!!by!==DUEL.held)document.body.classList.toggle('brHeld',DUEL.held=!!by);
  if(foe){if(DUEL.foe!==foe){DUEL.foe=foe;DUEL.it.el=DUEL.me.el=null}DUEL.t=.9}else DUEL.t-=raw; /* stays a moment, to read what is left */
  if(KA.ult||DUEL.bars){DUEL.bars=!!KA.ult;for(const e of enemies)if(!e.isBot&&e.bar&&e!==(KA.ult&&KA.ult.tg)){if(KA.ult){e.barWas??=e.bar.visible;e.bar.visible=false}else if(e.barWas!=null){e.bar.visible=e.barWas;e.barWas=null}}} /* a monster's bar next to the lens would cover the close-up */
  const on=DUEL.t>0&&!!DUEL.foe;if(on!==DUEL.on){DUEL.on=on;document.body.classList.toggle('brDuel',on)}
  if(!on){DUEL.foe=null;return}
  const f=DUEL.foe,l=$('brDuel').children;
  brDuelSide(DUEL.me,l[0],'you',G.cls,P.hp,P.max,teamShield(),raw);brDuelSide(DUEL.it,l[1],f.name,f.cls,f.state==='dead'?0:f.hp,f.max,f.guard,raw)}
function brDuelClear(){DUEL.foe=null;DUEL.t=0;DUEL.on=DUEL.held=false;document.body.classList.remove('brDuel','brHeld')}
