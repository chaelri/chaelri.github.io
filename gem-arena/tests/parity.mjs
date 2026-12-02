// Parity harness for the index.html split. Usage: node gem-arena/tests/parity.mjs > out.json
// Options: PARITY_SIZE=430x932 (other viewport; output then differs from baseline.json), --offline (service worker check).
// Serves the repo root on 127.0.0.1, opens it in headless Chrome (844x390, muted) with a seeded
// Math.random, a virtual clock and fake timers, then plays a scripted session and prints a state
// fingerprint. Two runs of the same code must print identical JSON.
import { createServer } from 'node:http';
import { readFile, mkdtemp, rm } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join, extname, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const T_START = Date.now();
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const CHROME = process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.ogg': 'audio/ogg', '.css': 'text/css' };

const srv = createServer(async (req, res) => {
  const p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  try { const b = await readFile(join(ROOT, p.endsWith('/') ? p + 'index.html' : p)); res.writeHead(200, { 'content-type': TYPES[extname(p)] || 'application/octet-stream' }); res.end(b); }
  catch { res.writeHead(404); res.end(); }
}).listen(0, '127.0.0.1');
await new Promise(r => srv.once('listening', r));
const BASE = `http://127.0.0.1:${srv.address().port}`;
const [VW, VH] = (process.env.PARITY_SIZE || '844x390').split('x').map(Number);

const prof = await mkdtemp(join(tmpdir(), 'ga-parity-'));
const chrome = spawn(CHROME, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${prof}`, '--mute-audio', '--no-first-run', '--no-default-browser-check',
  '--use-angle=swiftshader', '--enable-unsafe-swiftshader', `--window-size=${VW},${VH}`, 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
const wsUrl = await new Promise((ok, no) => { let buf = ''; chrome.stderr.on('data', d => { buf += d; const m = buf.match(/DevTools listening on (ws:\S+)/); if (m) ok(m[1]) }); setTimeout(() => no(new Error('chrome did not start')), 15000) });
const port = new URL(wsUrl).port;
const tgt = await (await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: 'PUT' })).json();

const ws = new WebSocket(tgt.webSocketDebuggerUrl);
await new Promise(r => ws.addEventListener('open', r, { once: true }));
let id = 0; const pend = new Map(), net = [];
ws.addEventListener('message', ev => {
  const m = JSON.parse(ev.data);
  if (m.id && pend.has(m.id)) { const { ok, no } = pend.get(m.id); pend.delete(m.id); m.error ? no(new Error(m.error.message)) : ok(m.result); }
  else if (m.method === 'Network.responseReceived' && m.params.response.status >= 400) net.push(`${m.params.response.status} ${m.params.response.url.replace(BASE, '')}`);
  else if (m.method === 'Network.loadingFailed' && !m.params.canceled) net.push(`failed ${m.params.errorText}`);
  else if (m.method === 'Debugger.paused') { process.stderr.write(m.params.callFrames.slice(0, 12).map(f => `${f.functionName} @${f.location.lineNumber + 1}:${f.location.columnNumber}`).join('\n') + '\n'); process.exit(3) }
  else if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'debug' && process.env.PARITY_LOG) process.stderr.write(`${(Date.now() - T_START) / 1000}s ${m.params.args[0]?.value}\n`);
});
const send = (method, params = {}) => new Promise((ok, no) => { const i = ++id; pend.set(i, { ok, no }); ws.send(JSON.stringify({ id: i, method, params })) });
const evalJS = async (expr) => { const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text); return r.result.value };

const SHIM = `(()=>{let s=123;Math.random=function(){s=s+0x6D2B79F5|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};
let now=0;const T0=1767225600000;performance.now=()=>now;Date.now=()=>T0+now;
const timers=new Map();let tid=1;
window.setTimeout=(f,d,...a)=>{const i=tid++;timers.set(i,{f,at:now+Math.max(0,+d||0),a});return i};
window.setInterval=(f,d,...a)=>{const i=tid++,e=Math.max(1,+d||0);timers.set(i,{f,at:now+e,a,every:e});return i};
window.clearTimeout=window.clearInterval=i=>{timers.delete(i)};
let rafQ=[];window.requestAnimationFrame=f=>{rafQ.push(f);return rafQ.length};window.cancelAnimationFrame=()=>{};
window.__errs=[];addEventListener('error',e=>__errs.push('error: '+e.message));addEventListener('unhandledrejection',e=>__errs.push('rejection: '+e.reason));
const ce=console.error;console.error=(...a)=>{__errs.push('console.error: '+a.map(String).join(' '));ce.apply(console,a)};
window.__fr=0;window.__pump=(n=1)=>{for(let k=0;k<n;k++){now+=1000/60;window.__fr++;
  const due=[...timers].filter(([,t])=>t.at<=now).sort((a,b)=>a[1].at-b[1].at||a[0]-b[0]);
  for(const[i,t]of due){if(timers.get(i)!==t)continue;if(t.every)t.at=Math.max(t.at+t.every,now+t.every*0);else timers.delete(i);try{typeof t.f==='function'?t.f(...t.a):0}catch(e){__errs.push('timer: '+e)}}
  const q=rafQ;rafQ=[];for(const f of q){try{f(now)}catch(e){__errs.push('frame: '+(e&&e.stack||e))}}}};
})();`;

const SMOKE = `(async()=>{const T=performance.__real||(()=>0),log=m=>console.debug('[smoke] '+m);
const A=window.__arena,R=A.renderer,R0=R.render;let fr=0;R.render=function(...a){if(window.__fr%50===0)return R0.apply(this,a)};
const out={screens:[],runs:{}},r4=v=>typeof v==='number'?Math.round(v*1e4)/1e4:v;
const flat=o=>{const r={};for(const k in o){const v=o[k];if(typeof v==='number'||typeof v==='boolean'||typeof v==='string'||v===null)r[k]=r4(v)}return r};
const snap=()=>({P:flat(A.P),G:flat(A.G),U:flat(A.U),enemies:A.enemies.map(e=>[e.type,e.el,e.state,r4(e.x),r4(e.z),r4(e.hp)]),rocks:A.rocks.length,arrows:A.arrows.length,scr:A.UI.scr,wallet:A.SV.s.wallet.shards});
const key=(k,down)=>{const ev=new KeyboardEvent(down?'keydown':'keyup',{key:k,code:'Key'+k.toUpperCase(),bubbles:true});window.dispatchEvent(ev);document.dispatchEvent(ev)};
const play=n=>{for(let i=0;i<n;i++){if(i%100===0)log('frame '+i);if(i===60)key('w',true);if(i===160){key('w',false);key('d',true)}if(i===260)key('d',false);if(i===300)key(' ',true);if(i===302)key(' ',false);__pump(1);
  if(A.G.paused&&document.getElementById('lvl').style.display==='grid'){const b=document.querySelector('#cards button');if(b)b.click()}}};
log('boot ok');__pump(60);out.screens.push(A.UI.scr);
for(const s of['lobby','chars','lobby','modes']){A.SCR.go(s);__pump(30);out.screens.push(A.UI.scr)}
for(const cls of['sword','bow']){A.G.cls=cls;A.SCR.go('modes');__pump(5);log('run '+cls);document.getElementById('mdSurv').click();play(600);const live=snap();
  A.hurtPlayer(99999);__pump(180);out.runs[cls]={live,dead:snap()}}
A.SCR.go('lobby');__pump(30);
log('story');const st=A.story.STAGES[0];await A.story.storyPlay(st.id,false);play(600);out.runs.story={stage:st.id,live:snap(),SS:flat(A.story.SS),DL:flat(A.story.DL)};
out.save=Object.keys(localStorage).sort().map(k=>[k,localStorage.getItem(k)]);
out.errors=__errs.slice();return out})()`;

let result;
try {
  await send('Network.enable');
  await send('Runtime.enable');
  await send('Page.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: VW, height: VH, deviceScaleFactor: 1, mobile: false });
  await send('Page.addScriptToEvaluateOnNewDocument', { source: SHIM });
  await send('Page.navigate', { url: `${BASE}/gem-arena/index.html?mute` });
  const t0 = Date.now();
  while (!(await evalJS('!!(window.__arena&&document.body.classList.contains("ready"))'))) {
    if (Date.now() - t0 > 30000) throw new Error('game did not boot: ' + JSON.stringify(await evalJS('window.__errs||[]')));
    await new Promise(r => setTimeout(r, 200));
  }
  await new Promise(r => setTimeout(r, 1500)); // let sound fetches settle (they do not touch game state)
  if (process.env.PARITY_LOG) process.stderr.write(`${(Date.now() - T_START) / 1000}s booted\n`);
  if (process.env.PARITY_DEBUG) { await send('Debugger.enable'); setTimeout(() => ws.send(JSON.stringify({ id: 99999, method: 'Debugger.pause' })), 20000) }
  if (process.argv.includes('--offline')) { // service worker check: load once, stop the server, reload from the cache
    const t1 = Date.now();
    while (!(await evalJS('!!navigator.serviceWorker.controller'))) {
      if (Date.now() - t1 > 30000) throw new Error('service worker never took control');
      if (await evalJS('navigator.serviceWorker.getRegistration().then(r=>!!(r&&r.active))')) await send('Page.reload');
      await new Promise(r => setTimeout(r, 1000));
    }
    await new Promise(r => setTimeout(r, 3000));
    srv.close(); srv.closeAllConnections();
    await send('Page.reload');
    const t2 = Date.now();
    while (!(await evalJS('!!(window.__arena&&document.body.classList.contains("ready"))').catch(() => false))) {
      if (Date.now() - t2 > 20000) throw new Error('offline reload did not boot: ' + JSON.stringify(await evalJS('window.__errs||[]').catch(() => [])));
      await new Promise(r => setTimeout(r, 300));
    }
    result = { offline: 'booted', errors: await evalJS('__errs.slice()') };
  } else
  result = await evalJS(SMOKE);
  result.network = [...new Set(net)].sort();
} finally {
  ws.close(); chrome.kill(); srv.close();
  await new Promise(r => setTimeout(r, 300));
  await rm(prof, { recursive: true, force: true }).catch(() => {});
}
process.stdout.write(JSON.stringify(result, null, 1) + '\n');
