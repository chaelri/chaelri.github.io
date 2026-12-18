const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const bgSrc = fs.readFileSync(path.join(root, 'extension/background.js'), 'utf8');
const pageSrc = fs.readFileSync(path.join(root, 'extension/page-tools.js'), 'utf8');
const hooksSrc = fs.readFileSync(path.join(root, 'extension/main-hooks.js'), 'utf8');
const mcpSrc = fs.readFileSync(path.join(root, 'server/mcp.mjs'), 'utf8');

(async () => {
  // 1. Persistent debugger session (idleMs > 0 reuses attachment, then detaches after idle)
  const start = bgSrc.indexOf('// Only one debugger session');
  const end = bgSrc.indexOf('const DEBUGGER_IDLE_MS', start);
  const events = [];
  const chrome = {
    permissions: { contains: async () => true },
    debugger: {
      attach: async (t) => events.push(['attach', t.tabId]),
      detach: async (t) => events.push(['detach', t.tabId]),
      sendCommand: async (t, m) => { events.push([m, t.tabId]); return { ok: true }; },
    },
  };
  const ctx = vm.createContext({ chrome, Promise, setTimeout, clearTimeout, Number, Error, Map });
  vm.runInContext(bgSrc.slice(start, end) + '\nthis.withDebugger = withDebugger;', ctx);

  await ctx.withDebugger(7, (t) => chrome.debugger.sendCommand(t, 'Input.insertText'), 2000, 60);
  await ctx.withDebugger(7, (t) => chrome.debugger.sendCommand(t, 'Input.dispatchMouseEvent'), 2000, 60);
  assert.deepEqual(events.map((e) => e[0]), ['attach', 'Input.insertText', 'Input.dispatchMouseEvent']);
  await new Promise((r) => setTimeout(r, 90));
  assert.deepEqual(events.map((e) => e[0]), ['attach', 'Input.insertText', 'Input.dispatchMouseEvent', 'detach']);

  // 2. Option B overlay + circle pulse present in page-tools.js
  assert.ok(pageSrc.includes("const COLOR = '#4C8DFF'"), 'Option B cyan color present');
  assert.ok(pageSrc.includes('border-radius:50%'), 'Circle pulse ripple present');
  assert.ok(pageSrc.includes('backdrop-filter:blur(16px)'), 'Frosted glass HUD chip present');
  assert.ok(pageSrc.includes('waitForSettled') && pageSrc.includes('showGrid') && pageSrc.includes('clipboard'), 'New page-tools helpers exposed');

  // 3. main-hooks.js dialog + inFlight hooks
  const win = {
    alert: () => 'native-alert',
    confirm: () => true,
    prompt: () => 'native-prompt',
    addEventListener: () => {},
    fetch: async () => ({ status: 200 }),
  };
  const doc = { documentElement: { dataset: {} } };
  const hCtx = vm.createContext({
    window: win,
    document: doc,
    console: { log: () => {}, info: () => {}, warn: () => {}, error: () => {}, debug: () => {} },
    XMLHttpRequest: function () {},
    performance: { now: () => 1 },
    Object,
    String,
    Number,
    Math,
    Date,
    Error,
    JSON,
  });
  hCtx.XMLHttpRequest.prototype = { open: () => {}, send: () => {} };
  vm.runInContext(hooksSrc, hCtx);
  win.__mcpDialog.mode = 'auto';
  win.__mcpDialog.next = { action: 'dismiss', promptText: 'x' };
  assert.equal(win.confirm('Proceed?'), false);
  assert.equal(win.__mcpDialog.history.length, 1);
  assert.equal(win.__mcpDialog.history[0].action, 'dismiss');

  // 4. mcp.mjs declares all new tools
  for (const name of ['run_steps', 'type_text', 'wheel', 'wait_for_settled', 'handle_dialog', 'clipboard', 'list_frames', 'wait_for_download', 'set_viewport', 'save_pdf', 'storage']) {
    assert.ok(mcpSrc.includes(`name: '${name}'`), `mcp.mjs defines ${name}`);
  }

  // 5. No "ON" badge, manifest v1.4.0 with webNavigation + cookies + all_frames, inner scroll + hidden wait
  const manifest = JSON.parse(fs.readFileSync(path.join(root, 'extension/manifest.json'), 'utf8'));
  assert.equal(manifest.version, '1.4.0');
  assert.ok(manifest.permissions.includes('webNavigation'));
  assert.ok(manifest.permissions.includes('cookies'));
  assert.ok(manifest.content_scripts.every((c) => c.all_frames === true));
  assert.ok(!bgSrc.includes("text: status === 'connected' ? 'ON'"), 'ON badge removed');
  assert.ok(bgSrc.includes('parseModifiers') && bgSrc.includes('emulatingTabs'), 'Modifiers + persistent viewport emulation present');
  assert.ok(pageSrc.includes('scrollableBox') && pageSrc.includes("state === 'hidden'"), 'Inner scroll + wait_for hidden present');

  console.log('Upgrades: persistent debugger, Option B overlay, main-hooks dialog, and MCP tools passed');
})().catch((err) => { console.error(err); process.exitCode = 1; });
