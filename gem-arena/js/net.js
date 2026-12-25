'use strict';
/* ================= two phones, one match: the link =================
   The phones talk straight to each other (WebRTC data channels), so on the same wifi a message takes a few milliseconds.
   Firebase only introduces them. If a direct line is impossible (some mobile networks), the same messages go through Firebase until one opens.
   Two kinds of message:
     netSend(m)  must arrive, in order (a hit, a skill, a pickup). Numbered and acknowledged, so changing line loses and repeats nothing.
     netFast(m)  only the newest matters (positions). Lost ones are never sent again.
   js/duo.js decides what the messages mean. */
const MP={on:false,room:false,host:false,mode:'duel',peer:null}; /* on = inside a two player match. Read by the royale files */
const NET={V:11,open:false,sid:null,me:null,it:null,peerSid:null,host:false,pc:null,ev:null,fs:null,p2p:false,rtt:0,last:0,tx:0,rx:0,hold:new Map(),wait:[],ackd:0,out:{},outEv:[],n:0,tryAt:0,db:null,offs:[],
  onMsg:null,onFast:null,onState:null,onPeer:null};
const NET_DB='https://chaelri-hub-2612-default-rtdb.asia-southeast1.firebasedatabase.app',NET_ICE=[{urls:['stun:stun.l.google.com:19302','stun:stun.cloudflare.com:3478']}];
const NET_ROOM=(new URLSearchParams(location.search).get('room')||'home').replace(/[^\w-]/g,''),NET_RELAY=new URLSearchParams(location.search).has('relay'); /* ?relay: never go direct, to test the fallback */
const netNow=()=>performance.now(),netState=()=>NET.onState&&NET.onState();
/* linked = we heard from the other phone just now */
const netUp=()=>!!NET.peerSid&&!NET.asleep&&netNow()-NET.last<1600;

async function netFire(){
  if(NET.db)return NET.db;
  const B='https://www.gstatic.com/firebasejs/11.0.2/',[a,d]=await Promise.all([import(B+'firebase-app.js'),import(B+'firebase-database.js')]);
  NET.F=d;return NET.db=d.getDatabase(a.initializeApp({databaseURL:NET_DB},'gem-duo'))}
const netRef=p=>NET.F.ref(NET.db,`gemArena/duo/${NET_ROOM}/${p}`);

/* sit down as `me` and wait for `it`. host = the phone that runs the bots, the loot and the zone */
async function netOpen(me,it,host){
  netClose();const sid=NET.sid=Date.now().toString(36)+Math.random().toString(36).slice(2,8);Object.assign(NET,{open:true,me,it,host,taken:false,err:null});netState();
  try{await netFire()}catch(e){if(NET.sid===sid){NET.err='offline';netState();NET.again=setTimeout(()=>NET.open&&NET.sid===sid&&netOpen(me,it,host),4000)}return}
  if(!NET.open||NET.sid!==sid)return;
  const F=NET.F,on=(p,kind,fn)=>NET.offs.push(F[kind](netRef(p),fn)),seat=netRef('seat/'+me);
  NET.offs.push(F.onValue(F.ref(NET.db,'.info/connected'),s=>{if(!s.val())return;
    for(const p of['seat/'+me,'sig/'+sid,'ev/'+sid,'fast/'+sid])F.onDisconnect(netRef(p)).remove();
    F.set(seat,{s:sid,t:F.serverTimestamp()})}));
  let sat=false;
  on('seat/'+me,'onValue',s=>{const v=s.val();if(v&&v.s===sid)sat=true;else if(v&&sat){sat=false;NET.taken=true;netDrop();netState()}}); /* the same name sat down on another phone */
  on('seat/'+it,'onValue',s=>{const v=s.val();
    NET.gone=!v;if(!v){netState();return} /* a blip on their side also empties the seat: keep the count, they come back with the same id */
    if(v.s!==NET.peerSid){netDrop();NET.peerSid=v.s;NET.met=netNow();NET.onPeer&&NET.onPeer();if(host)netCall();netState()}});
  on('sig/'+sid,'onChildAdded',s=>{const v=s.val();F.remove(s.ref);if(v)netSignal(v)});
  on('ev/'+sid,'onChildAdded',s=>{const v=s.val();F.remove(s.ref);if(v&&v.s===NET.peerSid)for(const f of JSON.parse(v.d))netGot(f)});
  on('fast/'+sid,'onValue',s=>{const v=s.val();if(v&&v.s===NET.peerSid)netGotFast(JSON.parse(v.d))});
  NET.beat=setInterval(netBeat,200);NET.flush=setInterval(netFlush,45)}
function netDrop(){ // forget the other phone, keep our own seat
  netHang();Object.assign(NET,{peerSid:null,tx:0,rx:0,ackd:0,wait:[],out:{},outEv:[],last:0,rtt:0,theirs:0,asleep:false,gone:false});NET.hold.clear()}
function netClose(){
  clearInterval(NET.beat);clearInterval(NET.flush);clearTimeout(NET.again);for(const f of NET.offs)f();NET.offs=[];
  if(NET.F&&NET.sid&&!NET.taken)for(const p of['seat/'+NET.me,'sig/'+NET.sid,'ev/'+NET.sid,'fast/'+NET.sid])NET.F.remove(netRef(p)).catch(()=>{});
  netDrop();NET.open=false;NET.sid=null}

/* ---- the direct line ---- */
const netSig=o=>{if(NET.peerSid)NET.F.push(netRef('sig/'+NET.peerSid),{s:NET.sid,n:NET.n,d:JSON.stringify(o)})};
function netHang(){if(NET.pc){NET.pc.onconnectionstatechange=NET.pc.onicecandidate=null;try{NET.pc.close()}catch(e){}}NET.pc=NET.ev=NET.fs=null;NET.p2p=false;NET.ice=[]}
function netPc(){
  netHang();const pc=NET.pc=new RTCPeerConnection({iceServers:NET_ICE});
  pc.onicecandidate=e=>{if(e.candidate)netSig({ice:e.candidate.toJSON()})};
  pc.onconnectionstatechange=()=>{if(NET.pc===pc&&['failed','closed'].includes(pc.connectionState)){NET.p2p=false;NET.tryAt=0;netState()}};
  const ch=(id,o)=>{const c=pc.createDataChannel(o.label,{negotiated:true,id,...o.opt});c.onmessage=e=>{const d=JSON.parse(e.data);o.got(d)};return c};
  NET.ev=ch(0,{label:'ev',opt:{ordered:true},got:netGot});NET.fs=ch(1,{label:'fast',opt:{ordered:false,maxRetransmits:0},got:netGotFast});
  NET.ev.onopen=()=>{if(NET.pc!==pc)return;NET.p2p=true;NET.outEv=[];for(const w of NET.wait)netPut(w);netState()};
  NET.ev.onclose=()=>{if(NET.pc===pc){NET.p2p=false;netState()}};
  return pc}
async function netCall(){ // host: ring the other phone. Tried again now and then until it works
  NET.tryAt=netNow();if(NET_RELAY||!window.RTCPeerConnection)return;NET.n++;const pc=netPc();
  try{await pc.setLocalDescription(await pc.createOffer());if(NET.pc===pc)netSig({sdp:pc.localDescription.toJSON()})}catch(e){}}
async function netSignal(v){
  if(v.s!==NET.peerSid||NET_RELAY)return;const d=JSON.parse(v.d);
  try{
    if(d.again){if(NET.host)netCall();return}
    if(d.sdp&&d.sdp.type==='offer'){NET.n=v.n;const pc=netPc();await pc.setRemoteDescription(d.sdp);await pc.setLocalDescription(await pc.createAnswer());if(NET.pc!==pc)return;netSig({sdp:pc.localDescription.toJSON()})}
    else if(d.sdp){if(v.n!==NET.n||!NET.pc)return;await NET.pc.setRemoteDescription(d.sdp)}
    else if(d.ice){if(v.n!==NET.n||!NET.pc||!NET.pc.remoteDescription){(NET.ice=NET.ice||[]).push([v.n,d.ice]);return}await NET.pc.addIceCandidate(d.ice);return}
    for(const[n,c]of(NET.ice||[]).splice(0))if(n===NET.n)await NET.pc.addIceCandidate(c)}catch(e){}}

/* ---- messages ---- */
function netPut(w){w.at=netNow();const f=[w.q,w.m];if(NET.p2p&&NET.ev&&NET.ev.readyState==='open')try{NET.ev.send(JSON.stringify(f));return}catch(e){}NET.outEv.push(f)}
function netSend(m){if(!NET.peerSid)return 0;const w={q:++NET.tx,m,at:0};NET.wait.push(w);netPut(w);return w.q}
function netGot([q,m]){
  NET.last=netNow();if(q<=NET.rx||NET.hold.has(q))return;NET.hold.set(q,m);
  while(NET.hold.has(NET.rx+1)){const k=NET.rx+1,x=NET.hold.get(k);NET.hold.delete(k);NET.rx=k;try{NET.onMsg&&NET.onMsg(x)}catch(e){console.error('duo',e)}}}
const netAck=a=>{if(a>NET.ackd){NET.ackd=a;NET.wait=NET.wait.filter(w=>w.q>a)}};
function netFast(o){ // {p:..} {w:..} {g:..}
  if(!NET.peerSid)return;
  if(NET.p2p&&NET.fs&&NET.fs.readyState==='open'){if(NET.fs.bufferedAmount<32768)try{NET.fs.send(JSON.stringify(o))}catch(e){}}else Object.assign(NET.out,o)}
function netGotFast(o){
  const now=netNow();NET.last=now;
  if(o.g){const[t,echo,held,a,hid]=o.g;NET.asleep=!!hid;NET.theirs=t;NET.theirsAt=now;netAck(a);if(echo){const r=now-echo-held;NET.rtt=NET.rtt?NET.rtt+(r-NET.rtt)*.25:r}}
  NET.onFast&&NET.onFast(o)}
function netBeat(){ // five times a second: still here, how far away, what arrived
  if(!NET.peerSid)return;const now=netNow(),up=netUp();
  netFast({g:[Math.round(now),NET.theirs||0,Math.round(NET.theirs?now-NET.theirsAt:0),NET.rx,document.hidden?1:0]});
  const late=NET.p2p?700:2200;for(const w of NET.wait)if(now-w.at>late)netPut(w);
  if(NET.p2p&&NET.last&&now-NET.last>2500){NET.p2p=false;NET.tryAt=0} /* the direct line went quiet: relay, and ring again */
  if(!NET.p2p&&now-NET.tryAt>9000){if(NET.host)netCall();else NET.tryAt=now}
  if(now-Math.max(NET.last,NET.met)>90000){netOpen(NET.me,NET.it,NET.host);return} /* long gone: start over with a new id, so both sides count from zero again */
  if(up!==NET.was){NET.was=up;netState()}}
let netBusy=0;
function netFlush(){ // the way round through Firebase, only while there is no direct line
  if(NET.p2p||!NET.peerSid||!NET.F)return;
  if(NET.outEv.length)NET.F.push(netRef('ev/'+NET.peerSid),{s:NET.sid,d:JSON.stringify(NET.outEv.splice(0))});
  if(Object.keys(NET.out).length&&netBusy<4){const d=JSON.stringify(NET.out);NET.out={};netBusy++;NET.F.set(netRef('fast/'+NET.peerSid),{s:NET.sid,d}).finally(()=>netBusy--)}}
document.addEventListener('visibilitychange',()=>{if(NET.open)netBeat();if(!document.hidden&&NET.open&&NET.peerSid&&!netUp()){NET.p2p=false;if(NET.host)netCall();else netSig({again:1})}});
