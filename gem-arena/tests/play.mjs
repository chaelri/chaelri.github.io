// Plays the real game in headless Chrome on the real GPU and measures or photographs it.
//   node gem-arena/tests/play.mjs steps.js [--phone] [--cpu 4] [--url '?dev'] [--out /tmp/dir]
// steps.js is the body of an async function run in Node with: evalJS(code), shot(name), wait(ms), errors.
// --phone = iPhone 15 Pro Max landscape (932x430 at 3x, touch), so the game picks its phone settings.
import { createServer } from 'node:http';
import { readFile, mkdtemp, rm, mkdir, writeFile } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join, extname, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i < 0 ? d : process.argv[i + 1] }, PHONE = process.argv.includes('--phone');
const ROOT = process.env.GA_ROOT || join(dirname(fileURLToPath(import.meta.url)), '..', '..'), OUT = arg('out', '/tmp/gem-play');
const CHROME = process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.png': 'image/png', '.ogg': 'audio/ogg', '.mp3': 'audio/mpeg', '.css': 'text/css' };
await mkdir(OUT, { recursive: true });
const srv = createServer(async (q, res) => { const p = decodeURIComponent(new URL(q.url, 'http://x').pathname);
  if (p.endsWith('/sw.js')) { res.writeHead(404); res.end(); return }
  try { const b = await readFile(join(ROOT, p.endsWith('/') ? p + 'index.html' : p)); res.writeHead(200, { 'content-type': TYPES[extname(p)] || 'application/octet-stream' }); res.end(b) } catch { res.writeHead(404); res.end() } }).listen(0, '127.0.0.1');
await new Promise(r => srv.once('listening', r));
const prof = await mkdtemp(join(tmpdir(), 'ga-play-')), [W, H, D] = PHONE ? [932, 430, 3] : (arg('size', '1280x720') + 'x' + arg('dpr', '2')).split('x').map(Number);
const chrome = spawn(CHROME, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${prof}`, '--mute-audio', '--no-first-run', '--use-angle=metal', '--disable-gpu-vsync', '--disable-frame-rate-limit', `--window-size=${W},${H}`, 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
const errors = []; let ws;
try {
  const wsUrl = await new Promise((ok, no) => { let b = ''; chrome.stderr.on('data', d => { b += d; const m = b.match(/DevTools listening on (ws:\S+)/); if (m) ok(m[1]) }); setTimeout(() => no(new Error('chrome did not start')), 15000) });
  const tgt = await (await fetch(`http://127.0.0.1:${new URL(wsUrl).port}/json/new?about:blank`, { method: 'PUT' })).json();
  ws = new WebSocket(tgt.webSocketDebuggerUrl); await new Promise(r => ws.addEventListener('open', r, { once: true }));
  let id = 0; const pend = new Map();
  ws.addEventListener('message', ev => { const m = JSON.parse(ev.data);
    if (m.id && pend.has(m.id)) { const { ok, no } = pend.get(m.id); pend.delete(m.id); m.error ? no(new Error(m.error.message)) : ok(m.result) }
    else if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
    else if (m.method === 'Runtime.consoleAPICalled' && ['error', 'warning'].includes(m.params.type)) errors.push(m.params.type + ': ' + m.params.args.map(a => a.value ?? a.description).join(' ').slice(0, 400)) });
  const send = (method, params = {}) => new Promise((ok, no) => { const i = ++id; pend.set(i, { ok, no }); ws.send(JSON.stringify({ id: i, method, params })) });
  const evalJS = async e => { const r = await send('Runtime.evaluate', { expression: e, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text); return r.result.value };
  const wait = ms => new Promise(r => setTimeout(r, ms));
  await send('Runtime.enable'); await send('Page.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: D, mobile: PHONE });
  if (PHONE) await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
  await send('Page.navigate', { url: `http://127.0.0.1:${srv.address().port}/gem-arena/index.html${arg('url', '?mute')}` });
  for (let i = 0; !(await evalJS('!!(window.__arena&&document.body.classList.contains("ready"))')); i++) { if (i > 150) throw new Error('did not boot\n' + errors.join('\n')); await wait(200) }
  await wait(800); if (+arg('cpu', 1) > 1) await send('Emulation.setCPUThrottlingRate', { rate: +arg('cpu', 1) });
  const shot = async (name, clip) => { const r = await send('Page.captureScreenshot', { format: 'jpeg', quality: 88, ...(clip ? { clip: { ...clip, scale: 1 } } : {}) }); await writeFile(join(OUT, name + '.jpg'), Buffer.from(r.data, 'base64')) };
  /* one frame's real cost: draw calls and triangles over every pass, and the time with the GPU forced to finish */
  const perf = (n = 60) => evalJS(`(async()=>{const R=__arena.renderer,I=R.info,gl=R.getContext(),px=new Uint8Array(4),raf=()=>new Promise(r=>requestAnimationFrame(r));I.autoReset=false;let c=0,t=0;await raf();const js=[];const s0=performance.now();for(let i=0;i<${n};i++){I.reset();await raf();gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,px);c+=I.render.calls;t+=I.render.triangles}const ms=(performance.now()-s0)/${n};I.autoReset=true;return{calls:Math.round(c/${n}),ktris:Math.round(t/${n}/1000),ms:+ms.toFixed(2),fps:Math.round(1000/ms),pr:R.getPixelRatio()}})()`);
  const start = (cls = 'sword', opt = '') => evalJS(`G.cls='${cls}';BR.auto=false;G.mode='royale';BR.queue='custom';BR.foes=0;startGame();${opt};BR.hold=0.01;FPS_CAP=0;FPS_MODE='120';0`);
  await new (Object.getPrototypeOf(async () => {}).constructor)('evalJS', 'shot', 'wait', 'perf', 'start', 'errors', 'send', await readFile(process.argv[2], 'utf8'))(evalJS, shot, wait, perf, start, errors, send);
} catch (e) { console.log('FAILED', e.message) } finally {
  try { ws && ws.close() } catch {} chrome.kill('SIGKILL'); srv.close(); srv.closeAllConnections(); await new Promise(r => setTimeout(r, 300)); await rm(prof, { recursive: true, force: true }).catch(() => {});
  if (errors.length) console.log('ERRORS', [...new Set(errors)].slice(0, 8).join('\n'));
  process.exit(0);
}
