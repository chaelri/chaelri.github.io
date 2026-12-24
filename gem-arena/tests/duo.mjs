// Two real copies of the game playing each other, each in its own muted headless Chrome (like play.mjs, twice).
//   node gem-arena/tests/duo.mjs steps.js [--relay] [--phone] [--out /tmp/dir]
// steps.js is the body of an async function with: A (charlie, the host), B (karla), both({..}), wait(ms), room. A and B have evalJS(code), shot(name), errors, send.
import { createServer } from 'node:http';
import { readFile, mkdtemp, rm, mkdir, writeFile } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join, extname, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i < 0 ? d : process.argv[i + 1] }, has = k => process.argv.includes('--' + k);
const ROOT = process.env.GA_ROOT || join(dirname(fileURLToPath(import.meta.url)), '..', '..'), OUT = arg('out', '/tmp/gem-duo');
const CHROME = process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.png': 'image/png', '.ogg': 'audio/ogg', '.mp3': 'audio/mpeg', '.css': 'text/css' };
await mkdir(OUT, { recursive: true }); const wait = ms => new Promise(r => setTimeout(r, ms)), room = 'test-' + Date.now().toString(36) + process.pid;console.log('room', room);
const srv = createServer(async (q, res) => { const p = decodeURIComponent(new URL(q.url, 'http://x').pathname);
  if (p.endsWith('/sw.js')) { res.writeHead(404); res.end(); return }
  try { let b = await readFile(join(ROOT, p.endsWith('/') ? p + 'index.html' : p)); if (p.endsWith('/royale.js')) b = b.toString().replace('!BR.auto||MP.on||', '!BR.auto||'); /* tests let auto play drive both heroes */ res.writeHead(200, { 'content-type': TYPES[extname(p)] || 'application/octet-stream' }); res.end(b) } catch { res.writeHead(404); res.end() } }).listen(0, '127.0.0.1');
await new Promise(r => srv.once('listening', r));
const open = [];
async function phone(me, W, H) {
  const prof = await mkdtemp(join(tmpdir(), 'ga-duo-')), errors = [];
  const chrome = spawn(CHROME, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${prof}`, '--mute-audio', '--no-first-run', '--use-angle=metal', `--window-size=${W},${H}`, 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
  const o = { me, chrome, prof, errors }; open.push(o);
  const wsUrl = await new Promise((ok, no) => { let b = ''; chrome.stderr.on('data', d => { b += d; const m = b.match(/DevTools listening on (ws:\S+)/); if (m) ok(m[1]) }); setTimeout(() => no(new Error('chrome did not start')), 15000) });
  const tgt = await (await fetch(`http://127.0.0.1:${new URL(wsUrl).port}/json/new?about:blank`, { method: 'PUT' })).json();
  const ws = o.ws = new WebSocket(tgt.webSocketDebuggerUrl); await new Promise(r => ws.addEventListener('open', r, { once: true }));
  let id = 0; const pend = new Map();
  ws.addEventListener('message', ev => { const m = JSON.parse(ev.data);
    if (m.id && pend.has(m.id)) { const { ok, no } = pend.get(m.id); pend.delete(m.id); m.error ? no(new Error(m.error.message)) : ok(m.result) }
    else if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
    else if (m.method === 'Runtime.consoleAPICalled' && ['error', 'warning'].includes(m.params.type)) errors.push(m.params.type + ': ' + m.params.args.map(a => a.value ?? a.description).join(' ').slice(0, 600)) });
  const send = o.send = (method, params = {}) => new Promise((ok, no) => { const i = ++id; pend.set(i, { ok, no }); ws.send(JSON.stringify({ id: i, method, params })) });
  o.evalJS = async e => { const r = await send('Runtime.evaluate', { expression: e, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(me + ': ' + (r.exceptionDetails.exception?.description || r.exceptionDetails.text)); return r.result.value };
  o.until = async (e, ms = 15000) => { const t = Date.now(); while (!(await o.evalJS(e))) { if (Date.now() - t > ms) throw new Error(`${me}: never became true: ${e}`); await wait(60) } return Date.now() - t };
  o.shot = async name => { const r = await send('Page.captureScreenshot', { format: 'jpeg', quality: 88 }); await writeFile(join(OUT, name + '.jpg'), Buffer.from(r.data, 'base64')) };
  o.load = async (extra = '') => { await send('Page.navigate', { url: `http://127.0.0.1:${srv.address().port}/gem-arena/index.html?mute&room=${room}&me=${me}${has('relay') ? '&relay' : ''}${extra}` }); await wait(500); await o.until('!!(window.__arena&&document.body.classList.contains("ready"))', 30000); await wait(600) };
  await send('Runtime.enable'); await send('Page.enable'); await send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: has('phone') ? 3 : 1, mobile: true });
  await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 }); await o.load(); return o;
}
let bad = 0;
try {
  const [A, B] = await Promise.all([phone('charlie', 932, 430), phone('karla', 874, 402)]), both = c => Promise.all([A.evalJS(c), B.evalJS(c)]);
  const ok = (t, what, extra = '') => { if (!t) bad++; console.log(t ? 'ok  ' : 'FAIL', what, extra) };
  /* both sit down, pick heroes, choose the match and get ready through the real buttons */
  const state = `JSON.stringify({ready:DUO.ready,their:DUO.their,here:!!duoHere(),up:netUp(),going:!!DUO.going,wash:washBusy,dis:$('duoGo').disabled,on:MP.on,live:DUO.live,title:G.title,scr:UI.scr,p2p:NET.p2p,wait:NET.wait.length,rx:NET.rx,tx:NET.tx,ackd:NET.ackd,why:DUO.why,sid:NET.sid,peer:NET.peerSid,gone:NET.gone,taken:NET.taken,err:NET.err,busy:netBusy,n:NET.n,pc:NET.pc&&NET.pc.connectionState,sig:NET.pc&&NET.pc.signalingState})`;
  const sit = async (a, b, mode = 'duel', bots) => { await both(`SCR.go('lobby');new Promise(r=>setTimeout(r,900))`); await both(`$('lbDuo').click()`); try { await A.until('duoHere()'); await B.until('duoHere()') } catch (e) { console.log('NOT LINKED', await both(state)); throw e }
    await A.evalJS(`for(let i=0;i<8&&DUO.set.mode!=='${mode}';i++)$('duoM').click();${bots ? `BR.roster=${JSON.stringify(bots)};brStore()` : ''};0`); await B.until(`DUO.set.mode==='${mode}'`); await wait(200); await A.evalJS(`pickClass('${a}')`); await B.evalJS(`pickClass('${b}')`); await wait(700) };
  const ready = async () => { try { await A.until(`!$('duoGo').disabled`); await B.until(`!$('duoGo').disabled`); await B.evalJS(`$('duoGo').click()`); await wait(150); await A.evalJS(`$('duoGo').click()`); await A.until('MP.on&&DUO.live&&!G.title', 10000); await B.until('MP.on&&DUO.live&&!G.title', 10000) } catch (e) { console.log('NOT STARTED', await both(state)); throw e } };
  await new (Object.getPrototypeOf(async () => {}).constructor)('A', 'B', 'both', 'wait', 'room', 'ok', 'sit', 'ready', await readFile(process.argv[2], 'utf8'))(A, B, both, wait, room, ok, sit, ready);
} catch (e) { bad++; console.log('FAILED', e.message) } finally {
  for (const o of open) { if (o.errors.length) { bad++; console.log('ERRORS', o.me, [...new Set(o.errors)].slice(0, 6).join('\n')) } try { o.ws && o.ws.close() } catch {} o.chrome.kill('SIGKILL') }
  srv.close(); srv.closeAllConnections(); await wait(300); for (const o of open) await rm(o.prof, { recursive: true, force: true }).catch(() => {});
  await fetch(`https://chaelri-hub-2612-default-rtdb.asia-southeast1.firebasedatabase.app/gemArena/duo/${room}.json`, { method: 'DELETE' }).catch(() => {});
  process.exit(bad ? 1 : 0);
}
