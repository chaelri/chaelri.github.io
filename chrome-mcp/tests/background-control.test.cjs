const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const source = fs.readFileSync(require('node:path').join(__dirname, '../extension/background.js'), 'utf8');
const manifest = JSON.parse(fs.readFileSync(require('node:path').join(__dirname, '../extension/manifest.json'), 'utf8'));
assert.ok(manifest.permissions.includes('debugger'), 'Chrome requires debugger in permissions');
assert.ok(!manifest.optional_permissions?.includes('debugger'), 'debugger cannot be optional');
const start = source.indexOf('// Only one debugger session');
const end = source.indexOf('async function handleCommand', start);
const events = [];
let allowed = true;
let hang = false;
const chrome = {
  permissions: { contains: async () => allowed },
  debugger: {
    attach: async (target) => events.push(['attach', target.tabId]),
    detach: async (target) => events.push(['detach', target.tabId]),
    sendCommand: async (target, method, args) => {
      events.push([method, target.tabId, args]);
      if (hang) return new Promise(() => {});
      return { data: 'image' };
    },
  },
};
const ctx = vm.createContext({ chrome, Promise, setTimeout, clearTimeout, Number, Error });
vm.runInContext(source.slice(start, end) + '\nthis.withDebugger = withDebugger; this.point = point;', ctx);
(async () => {
  const shot = await ctx.withDebugger(4, async (target) => chrome.debugger.sendCommand(target, 'Page.captureScreenshot', { format: 'png' }));
  assert.equal(shot.data, 'image');
  assert.deepEqual(events.map(e => e[0]), ['attach', 'Page.captureScreenshot', 'detach']);
  events.length = 0;
  allowed = false;
  await assert.rejects(ctx.withDebugger(4, () => {}), /permission is unavailable/);
  assert.equal(events.length, 0);
  allowed = true;
  await assert.rejects(ctx.withDebugger(4, async () => { throw Error('capture failed'); }), /capture failed/);
  assert.deepEqual(events.map(e => e[0]), ['attach', 'detach']);
  events.length = 0;
  hang = true;
  await assert.rejects(ctx.withDebugger(4, (target) => chrome.debugger.sendCommand(target, 'Page.captureScreenshot'), 10), /timed out/);
  assert.deepEqual(events.map(e => e[0]), ['attach', 'Page.captureScreenshot', 'detach']);
  assert.throws(() => ctx.point(-1, 'x'), /non-negative/);
  assert.equal(ctx.point(20, 'x'), 20);
  console.log('Background control: permission, capture, failure cleanup and timeout passed');
})().catch((err) => { console.error(err); process.exitCode = 1; });
