let ws = null;
let keepaliveTimer = null;
let connecting = false;
let lastStatus = 'disconnected';
let lastPort = 9229;

async function loadConfig() {
  const url = chrome.runtime.getURL('token.local.json');
  const res = await fetch(url);
  if (!res.ok) throw new Error('Missing token.local.json — run bridge once first');
  const cfg = await res.json();
  if (cfg?.port) lastPort = cfg.port;
  return cfg;
}

function setStatus(status) {
  lastStatus = status;
  chrome.storage.local.set({ status, updatedAt: Date.now() }).catch(() => {});
  chrome.action.setBadgeText({ text: '' }).catch(() => {});
}

async function connect() {
  if (connecting || (ws && ws.readyState === WebSocket.OPEN)) return;
  connecting = true;
  try {
    const { token, port } = await loadConfig();
    const socket = new WebSocket(`ws://127.0.0.1:${port || 9229}?token=${encodeURIComponent(token)}`);
    ws = socket;

    socket.onopen = () => {
      connecting = false;
      setStatus('connected');
      clearInterval(keepaliveTimer);
      keepaliveTimer = setInterval(() => {
        if (ws && ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ type: 'ping' }));
        }
      }, 20000);
    };

    socket.onmessage = async (event) => {
      let msg;
      try {
        msg = JSON.parse(event.data);
      } catch {
        return;
      }
      if (msg.type === 'pong' || !msg.id) return;
      try {
        const result = await handleCommand(msg.method, msg.params || {});
        socket.send(JSON.stringify({ id: msg.id, result }));
      } catch (err) {
        socket.send(JSON.stringify({ id: msg.id, error: err?.message || String(err) }));
      }
    };

    socket.onclose = () => {
      connecting = false;
      clearInterval(keepaliveTimer);
      if (ws === socket) ws = null;
      setStatus('disconnected');
    };

    socket.onerror = () => {
      connecting = false;
    };
  } catch {
    connecting = false;
    setStatus('disconnected');
  }
}

chrome.alarms.create('reconnect', { periodInMinutes: 0.5 });
chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === 'reconnect') connect();
});
chrome.runtime.onStartup.addListener(connect);
chrome.runtime.onInstalled.addListener(connect);
chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg?.type === 'reconnect') {
    if (ws) try { ws.close(); } catch {}
    connect().then(() => sendResponse({
      status: lastStatus,
      version: chrome.runtime.getManifest().version,
      port: lastPort,
      debugTabs: debugSessions.size,
    }));
    return true;
  }
  if (msg?.type === 'status') {
    sendResponse({
      status: ws && ws.readyState === WebSocket.OPEN ? 'connected' : 'disconnected',
      version: chrome.runtime.getManifest().version,
      port: lastPort,
      debugTabs: debugSessions.size,
    });
  }
});

connect();

async function waitForTabComplete(tabId, timeoutMs = 15000) {
  const tab = await chrome.tabs.get(tabId);
  if (tab.status === 'complete') return tab;
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      chrome.tabs.onUpdated.removeListener(onUpdated);
      chrome.tabs.get(tabId).then(resolve).catch(() => resolve(tab));
    }, timeoutMs);
    function onUpdated(id, info, updatedTab) {
      if (id === tabId && info.status === 'complete') {
        clearTimeout(timer);
        chrome.tabs.onUpdated.removeListener(onUpdated);
        resolve(updatedTab);
      }
    }
    chrome.tabs.onUpdated.addListener(onUpdated);
  });
}

async function execInTab(tabId, func, args = [], world = 'ISOLATED', frameId = null) {
  const target = Number.isInteger(frameId) ? { tabId, frameIds: [frameId] } : { tabId };
  const results = await chrome.scripting.executeScript({
    target,
    world,
    func,
    args,
  });
  if (!results || !results.length) return null;
  if (results[0].error) throw new Error(results[0].error.message || 'Script error');
  return results[0].result;
}

// Only one debugger session per tab at a time; never steal another debugger's session.
const debugQueues = new Map();
// Run a page-tools function (extension/page-tools.js) in the tab; inject it if the tab predates the extension.
async function callTool(tabId, name, args = {}, frameId = null) {
  const run = () => execInTab(tabId, (n, a) => {
    try {
      if (!window.__mcp) return '__MCP_MISSING__';
      return Promise.resolve(window.__mcp[n](a)).catch((e) => ({ __mcpError: String(e?.message || e) }));
    } catch (e) { return { __mcpError: String(e?.message || e) }; }
  }, [name, args], 'ISOLATED', frameId);
  let r = await run();
  if (r === '__MCP_MISSING__') {
    const target = Number.isInteger(frameId) ? { tabId, frameIds: [frameId] } : { tabId };
    await chrome.scripting.executeScript({ target, files: ['page-tools.js'] });
    r = await run();
  }
  if (r && r.__mcpError) throw new Error(r.__mcpError);
  return r;
}

// Console/network buffers live in the page's MAIN world (extension/main-hooks.js).
async function readLogs(tabId, kind, clear) {
  const read = () => execInTab(tabId, (k, clr) => {
    const L = window.__mcpLog;
    if (!L) return null;
    const items = L[k].slice();
    let resources;
    if (k === 'net') {
      resources = performance.getEntriesByType('resource').slice(-300).map((e) => ({
        t: Math.round(performance.timeOrigin + e.startTime), type: e.initiatorType || 'resource', method: 'GET', url: e.name,
        status: e.responseStatus || 0, ms: Math.round(e.duration),
      }));
    }
    if (clr) L[k].length = 0;
    return { items, resources };
  }, [kind, clear], 'MAIN');
  let r = await read();
  if (r) return r;
  await chrome.scripting.executeScript({ target: { tabId }, files: ['main-hooks.js'], world: 'MAIN' });
  r = await read();
  return { ...(r || { items: [] }), note: 'Note: capture started just now (this tab was open before the extension reloaded). Reload the page to capture from page load.' };
}

const debugSessions = new Map();
const emulatingTabs = new Set();
if (chrome.debugger?.onDetach?.addListener) {
  chrome.debugger.onDetach.addListener((source) => {
    emulatingTabs.delete(source.tabId);
    const s = debugSessions.get(source.tabId);
    if (s) { clearTimeout(s.timer); debugSessions.delete(source.tabId); }
  });
}
if (chrome.tabs?.onRemoved?.addListener) {
  chrome.tabs.onRemoved.addListener((tabId) => {
    emulatingTabs.delete(tabId);
    const s = debugSessions.get(tabId);
    if (s) { clearTimeout(s.timer); debugSessions.delete(tabId); }
  });
}

async function withDebugger(tabId, operation, timeoutMs = 12000, idleMs = 0) {
  if (!await chrome.permissions.contains({ permissions: ['debugger'] })) {
    throw new Error('Chrome debugger permission is unavailable. Reload and re-enable the extension in Chrome.');
  }
  const previous = debugQueues.get(tabId) || Promise.resolve();
  const work = previous.catch(() => {}).then(async () => {
    const target = { tabId };
    let session = debugSessions.get(tabId);
    let attachedNow = false, expired = false, timer;
    if (session) {
      clearTimeout(session.timer);
    }
    const run = (async () => {
      try {
        if (!session) {
          await chrome.debugger.attach(target, '1.3');
          attachedNow = true;
          if (idleMs > 0) {
            session = { target, timer: 0 };
            debugSessions.set(tabId, session);
          }
        }
        if (expired) throw new Error('Background visual control timed out');
        return await operation(session ? session.target : target);
      } catch (err) {
        if (session) {
          clearTimeout(session.timer);
          debugSessions.delete(tabId);
          await chrome.debugger.detach(target).catch(() => {});
        }
        throw err;
      } finally {
        if (idleMs > 0 && debugSessions.has(tabId) && !expired) {
          const s = debugSessions.get(tabId);
          clearTimeout(s.timer);
          if (!emulatingTabs.has(tabId)) {
            s.timer = setTimeout(() => {
              if (debugSessions.get(tabId) === s && !emulatingTabs.has(tabId)) {
                debugSessions.delete(tabId);
                chrome.debugger.detach(target).catch(() => {});
              }
            }, idleMs);
          }
        } else if (attachedNow && !debugSessions.has(tabId)) {
          await chrome.debugger.detach(target).catch(() => {});
        }
      }
    })();
    try {
      return await Promise.race([run, new Promise((_, reject) => {
        timer = setTimeout(() => {
          expired = true;
          const s = debugSessions.get(tabId);
          if (s) { clearTimeout(s.timer); debugSessions.delete(tabId); }
          if (attachedNow || s) { attachedNow = false; chrome.debugger.detach(target).catch(() => {}); }
          reject(new Error('Background visual control timed out; the tab was not activated.'));
        }, timeoutMs);
      })]);
    } finally { clearTimeout(timer); }
  });
  debugQueues.set(tabId, work);
  work.finally(() => { if (debugQueues.get(tabId) === work) debugQueues.delete(tabId); }).catch(() => {});
  return work;
}

function point(value, label) {
  if (!Number.isFinite(value) || value < 0) throw new Error(`${label} must be a non-negative number`);
  return value;
}

const KEY_ALIAS = { ctrl: 'Control', control: 'Control', cmd: 'Meta', command: 'Meta', meta: 'Meta', win: 'Meta', alt: 'Alt', option: 'Alt', shift: 'Shift', esc: 'Escape', escape: 'Escape', return: 'Enter', enter: 'Enter', del: 'Delete', delete: 'Delete', backspace: 'Backspace', tab: 'Tab', space: ' ', up: 'ArrowUp', down: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight', home: 'Home', end: 'End', pageup: 'PageUp', pagedown: 'PageDown' };
const KEY_VK = { Backspace: 8, Tab: 9, Enter: 13, Escape: 27, ' ': 32, PageUp: 33, PageDown: 34, End: 35, Home: 36, ArrowLeft: 37, ArrowUp: 38, ArrowRight: 39, ArrowDown: 40, Delete: 46 };
const EDIT_CMD = { a: 'selectAll', c: 'copy', v: 'paste', x: 'cut', z: 'undo' };

// "Control+Shift+K" -> CDP key event fields
function parseKey(spec) {
  const raw = String(spec ?? '');
  if (!raw) throw new Error('key is required');
  const parts = raw.length > 1 && raw.endsWith('+') ? [...raw.slice(0, -1).split('+').filter(Boolean), '+'] : raw.split('+');
  let main = parts.pop();
  let modifiers = 0;
  for (const m of parts) {
    const n = KEY_ALIAS[m.toLowerCase()];
    if (n === 'Alt') modifiers |= 1;
    else if (n === 'Control') modifiers |= 2;
    else if (n === 'Meta') modifiers |= 4;
    else if (n === 'Shift') modifiers |= 8;
    else throw new Error(`Unknown modifier: ${m}`);
  }
  if (main.length > 1) main = KEY_ALIAS[main.toLowerCase()] || main;
  const isLetter = /^[a-z]$/i.test(main), isDigit = /^[0-9]$/.test(main);
  const key = isLetter && (modifiers & 8) ? main.toUpperCase() : main;
  const code = isLetter ? 'Key' + main.toUpperCase() : isDigit ? 'Digit' + main : main === ' ' ? 'Space' : main;
  const vk = KEY_VK[main] ?? (isLetter ? main.toUpperCase().charCodeAt(0) : isDigit ? main.charCodeAt(0) : /^F([1-9]|1[0-2])$/.test(main) ? 111 + Number(main.slice(1)) : 0);
  const printable = key.length === 1 && !(modifiers & 6);
  const text = printable ? key : (main === 'Enter' && !(modifiers & 6) ? '\r' : undefined);
  const commands = (modifiers & 6) && !(modifiers & 1) && EDIT_CMD[main.toLowerCase()] ? [EDIT_CMD[main.toLowerCase()]] : undefined;
  return { key, code, vk, modifiers, text, commands, hasModifiers: modifiers !== 0 };
}

function parseModifiers(mods) {
  if (!mods) return 0;
  if (typeof mods === 'number') return mods;
  const list = Array.isArray(mods) ? mods : String(mods).split(/[+,|\s]+/).filter(Boolean);
  let mask = 0;
  for (const m of list) {
    const n = KEY_ALIAS[m.toLowerCase()];
    if (n === 'Alt') mask |= 1;
    else if (n === 'Control') mask |= 2;
    else if (n === 'Meta') mask |= 4;
    else if (n === 'Shift') mask |= 8;
  }
  return mask;
}

const DEBUGGER_IDLE_MS = 5000;

// Attaching the debugger shows Chrome's "started debugging this browser" bar, which shifts the page down.
// Attach first and let the layout settle, so target coordinates are measured in the final layout.
async function primeDebugger(tabId) {
  const had = debugSessions.has(tabId);
  await withDebugger(tabId, async () => {}, 12000, DEBUGGER_IDLE_MS);
  if (!had) await new Promise((r) => setTimeout(r, 400));
}

async function withState(tabId, params, fn) {
  const want = params?.returnState || params?.after;
  if (!want) return fn();
  const before = await callTool(tabId, 'getState').catch(() => null);
  const res = await fn();
  const after = await callTool(tabId, 'getState').catch(() => null);
  const out = (res && typeof res === 'object' && !Array.isArray(res)) ? { ...res } : { result: res };
  if (after) {
    out.state = {
      title: after.title,
      url: after.url,
      domChanged: before ? after.domSeq !== before.domSeq : true,
      focused: after.focused,
    };
  }
  if (params.after === 'snapshot') {
    out.snapshot = await callTool(tabId, 'snapshot', { interactiveOnly: true, maxItems: 60 }).catch(() => null);
  } else if (params.after === 'screenshot') {
    out.screenshot = await handleCommand('take_screenshot', { pageId: tabId, format: 'jpeg', quality: 75 }).catch(() => null);
  }
  return out;
}

async function handleCommand(method, params) {
  if (!PASSIVE.has(method)) touchPresence(params?.pageId);
  return handleCommandInner(method, params);
}

const PRESENCE_IDLE_MS = 60000;
const presenceTabs = new Map();
const PASSIVE = new Set(['finish', 'list_pages', 'list_groups', 'list_frames', 'select_page', 'close_page', 'new_page']);
function touchPresence(tabId) {
  if (!Number.isInteger(tabId)) return;
  const prev = presenceTabs.get(tabId);
  if (prev) clearTimeout(prev);
  presenceTabs.set(tabId, setTimeout(() => {
    presenceTabs.delete(tabId);
    callTool(tabId, 'setPresence', { on: false }).catch(() => {});
  }, PRESENCE_IDLE_MS));
  callTool(tabId, 'setPresence', { on: true }).catch(() => {});
  ensureAgentGroup(tabId).catch(() => {});
}
const AGENT_GROUP_TITLE = 'Antigravity';
async function ensureAgentGroup(tabId) {
  if (!chrome.tabGroups || !chrome.tabs?.group) return;
  const tab = await chrome.tabs.get(tabId);
  if (tab.groupId >= 0) return; // already in a group (ours or the user's), leave it
  const groups = await chrome.tabGroups.query({ windowId: tab.windowId, title: AGENT_GROUP_TITLE });
  const groupId = await chrome.tabs.group(groups.length
    ? { tabIds: [tabId], groupId: groups[0].id }
    : { tabIds: [tabId] });
  if (!groups.length) await chrome.tabGroups.update(groupId, { title: AGENT_GROUP_TITLE, color: 'blue' });
}
chrome.tabs?.onUpdated?.addListener((id, info) => {
  if (presenceTabs.has(id) && info.status === 'complete') callTool(id, 'setPresence', { on: true }).catch(() => {});
});
chrome.tabs?.onRemoved?.addListener((id) => { clearTimeout(presenceTabs.get(id)); presenceTabs.delete(id); });

async function finishAll() {
  const ids = Array.from(presenceTabs.keys());
  for (const id of ids) {
    clearTimeout(presenceTabs.get(id));
    presenceTabs.delete(id);
    await callTool(id, 'setPresence', { on: false }).catch(() => {});
  }
  // Drop idle debugger sessions too, so Chrome's "started debugging this browser" bar goes away.
  for (const [tabId, s] of Array.from(debugSessions.entries())) {
    if (emulatingTabs.has(tabId)) continue;
    clearTimeout(s.timer);
    debugSessions.delete(tabId);
    await chrome.debugger.detach({ tabId }).catch(() => {});
  }
  return { finished: true, overlaysCleared: ids.length };
}

async function handleCommandInner(method, params) {
  switch (method) {
    case 'finish': return finishAll();

    case 'list_pages': {
      const tabs = await chrome.tabs.query({});
      return tabs.map((t) => ({
        pageId: t.id,
        title: t.title,
        url: t.url,
        active: t.active,
        windowId: t.windowId,
        groupId: t.groupId,
      }));
    }

    case 'select_page': {
      const tab = await chrome.tabs.update(params.pageId, { active: true });
      await chrome.windows.update(tab.windowId, { focused: true });
      return { pageId: tab.id, title: tab.title, url: tab.url };
    }

    case 'new_page': {
      const tab = await chrome.tabs.create({ url: params.url, active: params.active === true });
      if (typeof params.groupId === 'number' && params.groupId >= 0) {
        await chrome.tabs.group({ tabIds: [tab.id], groupId: params.groupId });
      } else {
        touchPresence(tab.id);
      }
      if (params.wait === false) return { pageId: tab.id, url: params.url };
      const done = await waitForTabComplete(tab.id);
      return { pageId: done.id, title: done.title, url: done.url };
    }

    case 'close_page': {
      await chrome.tabs.remove(params.pageId);
      return { closed: params.pageId };
    }

    case 'list_groups': {
      const [groups, tabs] = await Promise.all([
        chrome.tabGroups.query({}),
        chrome.tabs.query({}),
      ]);
      const tabsByGroup = new Map();
      for (const t of tabs) {
        if (t.groupId >= 0) {
          if (!tabsByGroup.has(t.groupId)) tabsByGroup.set(t.groupId, []);
          tabsByGroup.get(t.groupId).push(t.id);
        }
      }
      return groups.map((g) => ({
        groupId: g.id,
        title: g.title || '',
        color: g.color,
        collapsed: g.collapsed,
        windowId: g.windowId,
        tabIds: tabsByGroup.get(g.id) || [],
      }));
    }

    case 'group_tabs': {
      const opts = { tabIds: params.tabIds };
      if (typeof params.groupId === 'number' && params.groupId >= 0) {
        opts.groupId = params.groupId;
      }
      const groupId = await chrome.tabs.group(opts);
      const update = {};
      if (params.title !== undefined) update.title = params.title;
      if (params.color !== undefined) update.color = params.color;
      if (params.collapsed !== undefined) update.collapsed = params.collapsed;
      const g = Object.keys(update).length
        ? await chrome.tabGroups.update(groupId, update)
        : await chrome.tabGroups.get(groupId);
      return {
        groupId: g.id,
        title: g.title || '',
        color: g.color,
        collapsed: g.collapsed,
        windowId: g.windowId,
      };
    }

    case 'update_group': {
      const update = {};
      if (params.title !== undefined) update.title = params.title;
      if (params.color !== undefined) update.color = params.color;
      if (params.collapsed !== undefined) update.collapsed = params.collapsed;
      const g = await chrome.tabGroups.update(params.groupId, update);
      return {
        groupId: g.id,
        title: g.title || '',
        color: g.color,
        collapsed: g.collapsed,
        windowId: g.windowId,
      };
    }

    case 'ungroup_tabs': {
      await chrome.tabs.ungroup(params.tabIds);
      return { ungrouped: params.tabIds };
    }

    case 'close_group': {
      const tabs = await chrome.tabs.query({ groupId: params.groupId });
      const tabIds = tabs.map((t) => t.id);
      if (tabIds.length) await chrome.tabs.remove(tabIds);
      return { closedGroup: params.groupId, closedTabs: tabIds };
    }

    case 'navigate_page': {
      const { pageId, type = 'url', url } = params;
      if (type === 'back') await chrome.tabs.goBack(pageId);
      else if (type === 'forward') await chrome.tabs.goForward(pageId);
      else if (type === 'reload') await chrome.tabs.reload(pageId);
      else await chrome.tabs.update(pageId, { url });
      if (params.wait === false) return { pageId };
      const done = await waitForTabComplete(pageId);
      return { pageId: done.id, title: done.title, url: done.url };
    }

    case 'list_frames': {
      const frames = await chrome.webNavigation.getAllFrames({ tabId: params.pageId });
      return (frames || []).map((f) => ({
        frameId: f.frameId,
        parentFrameId: f.parentFrameId,
        url: f.url,
        errorOccurred: f.errorOccurred,
      }));
    }

    case 'take_snapshot': {
      return callTool(params.pageId, 'snapshot', {
        selector: params.selector,
        interactiveOnly: params.mode === 'interactive',
        maxItems: params.maxItems,
      }, params.frameId);
    }

    case 'get_page_text': return callTool(params.pageId, 'pageText', params, params.frameId);

    case 'find': return callTool(params.pageId, 'find', params, params.frameId);

    case 'scroll': return callTool(params.pageId, 'scroll', params, params.frameId);

    case 'click': {
      const btn = params.button || 'left';
      const mods = parseModifiers(params.modifiers);
      return withState(params.pageId, params, async () => {
        if (params.trusted !== false || btn !== 'left' || mods !== 0) {
          await primeDebugger(params.pageId).catch(() => {});
          const at = await callTool(params.pageId, 'target', {
            ...params,
            label: btn === 'right' ? 'right-click' : undefined,
          }, params.frameId);
          try {
            return await handleCommand('click_at', {
              pageId: params.pageId,
              ...at,
              button: btn,
              modifiers: mods,
              dblClick: params.dblClick,
              noFx: true,
            });
          } catch (e) {
            if (btn !== 'left' || mods !== 0 || params.trusted === true) throw e;
            // debugger unavailable (e.g. DevTools attached): fall back to synthetic click
          }
        }
        return callTool(params.pageId, 'click', params, params.frameId);
      });
    }

    case 'click_at': {
      const x = point(params.x, 'x'), y = point(params.y, 'y');
      const count = params.dblClick ? 2 : 1;
      const button = ['left', 'right', 'middle'].includes(params.button) ? params.button : 'left';
      const modifiers = parseModifiers(params.modifiers);
      if (!params.noFx) callTool(params.pageId, 'fxClick', { x, y, dbl: !!params.dblClick, label: button === 'right' ? 'right-click' : undefined }).catch(() => {});
      return withState(params.pageId, params, () => withDebugger(params.pageId, async (target) => {
        for (let clickCount = 1; clickCount <= count; clickCount++) {
          for (const type of ['mousePressed', 'mouseReleased']) {
            await chrome.debugger.sendCommand(target, 'Input.dispatchMouseEvent',
              { type, x, y, button, modifiers, clickCount });
          }
        }
        return { clicked: { x, y }, button, modifiers, clickCount: count };
      }, 12000, DEBUGGER_IDLE_MS));
    }

    case 'drag': {
      let x = params.x, y = params.y, toX = params.toX, toY = params.toY;
      await primeDebugger(params.pageId).catch(() => {});
      if (params.fromUid || params.fromSelector || params.uid || params.selector) {
        const from = await callTool(params.pageId, 'target', {
          uid: params.fromUid || params.uid,
          selector: params.fromSelector || params.selector,
          label: 'dragging',
        });
        x = from.x; y = from.y;
      }
      if (params.toUid || params.toSelector) {
        const to = await callTool(params.pageId, 'target', {
          uid: params.toUid,
          selector: params.toSelector,
          label: 'drop target',
        });
        toX = to.x; toY = to.y;
      }
      x = point(x, 'x'); y = point(y, 'y');
      toX = point(toX, 'toX'); toY = point(toY, 'toY');
      const steps = Math.max(2, Math.min(30, Number(params.steps) || 8));
      const modifiers = parseModifiers(params.modifiers);
      const holdMs = Math.max(0, Math.min(5000, Number(params.holdMs) || 0));
      callTool(params.pageId, 'fxClick', { x, y, label: 'dragging' }).catch(() => {});
      setTimeout(() => callTool(params.pageId, 'fxClick', { x: toX, y: toY, label: 'dropped' }).catch(() => {}), 150);
      return withState(params.pageId, params, () => withDebugger(params.pageId, async (target) => {
        await chrome.debugger.sendCommand(target, 'Input.dispatchMouseEvent',
          { type: 'mousePressed', x, y, button: 'left', buttons: 1, modifiers, clickCount: 1 });
        try {
          for (let i = 1; i <= steps; i++) {
            await chrome.debugger.sendCommand(target, 'Input.dispatchMouseEvent', {
              type: 'mouseMoved', x: x + (toX - x) * i / steps, y: y + (toY - y) * i / steps,
              button: 'left', buttons: 1, modifiers,
            });
          }
          if (holdMs > 0) await new Promise((r) => setTimeout(r, holdMs));
        } finally {
          await chrome.debugger.sendCommand(target, 'Input.dispatchMouseEvent',
            { type: 'mouseReleased', x: toX, y: toY, button: 'left', buttons: 0, modifiers, clickCount: 1 });
        }
        return { dragged: { x, y, toX, toY }, steps, modifiers };
      }, 12000, DEBUGGER_IDLE_MS));
    }

    case 'fill': {
      return withState(params.pageId, params, () => callTool(params.pageId, 'fill', params, params.frameId));
    }

    case 'type_text': {
      const text = String(params.text ?? '');
      return withState(params.pageId, params, async () => {
        if (params.uid || params.selector) {
          await primeDebugger(params.pageId).catch(() => {});
          const at = await callTool(params.pageId, 'target', { uid: params.uid, selector: params.selector, label: 'typing…' });
          await withDebugger(params.pageId, async (target) => {
            for (const type of ['mousePressed', 'mouseReleased']) {
              await chrome.debugger.sendCommand(target, 'Input.dispatchMouseEvent',
                { type, x: at.x, y: at.y, button: 'left', clickCount: 1 });
            }
          }, 12000, DEBUGGER_IDLE_MS);
        } else {
          callTool(params.pageId, 'setHud', { label: 'typing…' }).catch(() => {});
        }
        return withDebugger(params.pageId, async (target) => {
          if (params.clear) {
            const isMac = navigator.platform?.toLowerCase().includes('mac');
            const mod = isMac ? 4 : 2;
            await chrome.debugger.sendCommand(target, 'Input.dispatchKeyEvent', {
              type: 'rawKeyDown', modifiers: mod, key: 'a', code: 'KeyA', windowsVirtualKeyCode: 65, commands: ['selectAll'],
            });
            await chrome.debugger.sendCommand(target, 'Input.dispatchKeyEvent', {
              type: 'keyUp', modifiers: mod, key: 'a', code: 'KeyA', windowsVirtualKeyCode: 65,
            });
            await chrome.debugger.sendCommand(target, 'Input.dispatchKeyEvent', {
              type: 'rawKeyDown', key: 'Backspace', code: 'Backspace', windowsVirtualKeyCode: 8,
            });
            await chrome.debugger.sendCommand(target, 'Input.dispatchKeyEvent', {
              type: 'keyUp', key: 'Backspace', code: 'Backspace', windowsVirtualKeyCode: 8,
            });
          }
          const delayMs = Math.max(0, Number(params.delayMs) || 0);
          if (delayMs > 0) {
            for (const ch of text) {
              await chrome.debugger.sendCommand(target, 'Input.insertText', { text: ch });
              await new Promise((r) => setTimeout(r, delayMs));
            }
          } else {
            await chrome.debugger.sendCommand(target, 'Input.insertText', { text });
          }
          if (params.pressEnter) {
            await chrome.debugger.sendCommand(target, 'Input.dispatchKeyEvent', {
              type: 'keyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, text: '\r',
            });
            await chrome.debugger.sendCommand(target, 'Input.dispatchKeyEvent', {
              type: 'keyUp', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13,
            });
          }
          return { typed: text.length, trusted: true };
        }, 12000, DEBUGGER_IDLE_MS);
      });
    }

    case 'wheel': {
      let x = params.x, y = params.y;
      if (params.uid || params.selector) {
        await primeDebugger(params.pageId).catch(() => {});
        const at = await callTool(params.pageId, 'target', { uid: params.uid, selector: params.selector, label: params.ctrlKey || params.metaKey ? 'zooming' : 'scrolling' });
        x = at.x; y = at.y;
      } else {
        if (x === undefined || y === undefined) {
          const st = await callTool(params.pageId, 'getState');
          x = Math.round(st.innerWidth / 2);
          y = Math.round(st.innerHeight / 2);
        } else {
          x = point(x, 'x'); y = point(y, 'y');
        }
        callTool(params.pageId, 'setHud', { label: params.ctrlKey || params.metaKey ? 'zooming' : 'scrolling' }).catch(() => {});
      }
      const modifiers = (params.altKey ? 1 : 0) | (params.ctrlKey ? 2 : 0) | (params.metaKey ? 4 : 0) | (params.shiftKey ? 8 : 0);
      return withState(params.pageId, params, () => withDebugger(params.pageId, async (target) => {
        await chrome.debugger.sendCommand(target, 'Input.dispatchMouseEvent', {
          type: 'mouseWheel',
          x,
          y,
          deltaX: Number(params.deltaX) || 0,
          deltaY: Number(params.deltaY) || 0,
          modifiers,
        });
        return { wheeled: { x, y, deltaX: Number(params.deltaX) || 0, deltaY: Number(params.deltaY) || 0, modifiers } };
      }, 12000, DEBUGGER_IDLE_MS));
    }

    case 'press_key': {
      const k = parseKey(params.key);
      return withState(params.pageId, params, async () => {
        if (!k.hasModifiers && !params.trusted) return callTool(params.pageId, 'pressKey', params);
        if (params.uid) await callTool(params.pageId, 'focus', { uid: params.uid });
        callTool(params.pageId, 'keyFx', { label: params.key }).catch(() => {});
        return withDebugger(params.pageId, async (target) => {
          const base = { modifiers: k.modifiers, key: k.key, code: k.code, windowsVirtualKeyCode: k.vk, nativeVirtualKeyCode: k.vk };
          await chrome.debugger.sendCommand(target, 'Input.dispatchKeyEvent', {
            type: k.text ? 'keyDown' : 'rawKeyDown', ...base, ...(k.text ? { text: k.text } : {}), ...(k.commands ? { commands: k.commands } : {}),
          });
          await chrome.debugger.sendCommand(target, 'Input.dispatchKeyEvent', { type: 'keyUp', ...base });
          return { pressed: params.key, trusted: true };
        }, 12000, DEBUGGER_IDLE_MS);
      });
    }

    case 'hover': {
      let at = { x: params.x, y: params.y };
      if (params.uid || params.selector) at = await callTool(params.pageId, 'target', { ...params, label: 'hover' });
      else {
        point(at.x, 'x'); point(at.y, 'y');
        callTool(params.pageId, 'fxClick', { x: at.x, y: at.y, label: 'hover' }).catch(() => {});
      }
      try {
        await withDebugger(params.pageId, async (target) => {
          for (const [dx, dy] of [[-6, -4], [0, 0]]) {
            await chrome.debugger.sendCommand(target, 'Input.dispatchMouseEvent', { type: 'mouseMoved', x: at.x + dx, y: at.y + dy });
          }
        }, 12000, DEBUGGER_IDLE_MS);
        return { hovered: params.uid || params.selector || at, at, trusted: true };
      } catch (err) {
        if (!(params.uid || params.selector)) throw err;
        return callTool(params.pageId, 'hoverSynth', params);
      }
    }

    case 'get_console': {
      const logs = await readLogs(params.pageId, 'console', params.clear === true);
      const want = params.level || 'all';
      let items = logs.items.filter((i) => want === 'all' || i.level === want || (want === 'error' && i.level === 'error'));
      items = items.slice(-(params.limit || 50));
      const lines = items.map((i) => `${new Date(i.t).toISOString().slice(11, 23)} [${i.level}] ${i.text}`);
      return (logs.note ? logs.note + '\n' : '') + (lines.length ? lines.join('\n') : '(no console messages)');
    }

    case 'get_network': {
      const logs = await readLogs(params.pageId, 'net', params.clear === true);
      let items = logs.items;
      const seen = new Set(items.map((i) => i.url));
      for (const r of logs.resources || []) if (!seen.has(r.url)) items.push(r);
      if (params.filter) items = items.filter((i) => i.url.includes(params.filter));
      if (params.failedOnly) items = items.filter((i) => i.status === 0 || i.status >= 400 || i.error);
      items = items.slice(-(params.limit || 50));
      const lines = items.map((i) => `${i.type.padEnd(6)} ${String(i.status || (i.error ? 'ERR' : '?')).padEnd(3)} ${i.method || 'GET'} ${i.url.slice(0, 200)} ${i.ms != null ? i.ms + 'ms' : ''}${i.error ? ' ' + i.error : ''}`);
      return (logs.note ? logs.note + '\n' : '') + (lines.length ? lines.join('\n') : '(no requests captured)');
    }



    case 'evaluate_script': {
      return execInTab(
        params.pageId,
        (fnSource) => {
          const fn = (0, eval)(`(${fnSource})`);
          return typeof fn === 'function' ? fn() : fn;
        },
        [params.function],
        'MAIN',
        params.frameId
      );
    }

    case 'take_screenshot': {
      const format = params.format === 'jpeg' ? 'jpeg' : 'png';
      const st = await callTool(params.pageId, 'getState');
      let clip = params.clip ? { ...params.clip } : null;
      if (!clip && (params.uid || params.selector)) {
        clip = await callTool(params.pageId, 'rectOf', { uid: params.uid, selector: params.selector });
      }
      if (!clip) {
        clip = { x: 0, y: 0, width: st.innerWidth, height: st.innerHeight };
      }
      let scale = Number(params.scale) || 1;
      if (params.maxWidth && clip.width > params.maxWidth) {
        scale = Math.min(scale, Number(params.maxWidth) / clip.width);
      }
      clip.scale = scale;
      if (params.grid) {
        await callTool(params.pageId, 'showGrid', { step: typeof params.grid === 'number' ? params.grid : 100 });
      }
      const hideOverlay = params.hideOverlay !== false;
      if (hideOverlay) await callTool(params.pageId, 'setOverlayVisible', false).catch(() => {});
      try {
        return await withDebugger(params.pageId, async (target) => {
          const cap = { format, fromSurface: true, clip };
          if (format === 'jpeg') cap.quality = Math.max(10, Math.min(100, Number(params.quality) || 80));
          const result = await chrome.debugger.sendCommand(target, 'Page.captureScreenshot', cap);
          if (!result?.data) throw new Error('Chrome returned an empty screenshot');
          return {
            mimeType: format === 'jpeg' ? 'image/jpeg' : 'image/png',
            dataBase64: result.data,
            width: Math.round(clip.width * scale),
            height: Math.round(clip.height * scale),
            cssWidth: Math.round(clip.width),
            cssHeight: Math.round(clip.height),
            dprFixed: true,
          };
        }, 12000, DEBUGGER_IDLE_MS);
      } finally {
        if (hideOverlay) await callTool(params.pageId, 'setOverlayVisible', true).catch(() => {});
        if (params.grid) await callTool(params.pageId, 'hideGrid').catch(() => {});
      }
    }

    case 'wait_for': {
      const r = await callTool(params.pageId, 'waitFor', params, params.frameId);
      if (!r?.found) throw new Error(`Timed out waiting for ${params.text || params.selector}`);
      return r;
    }

    case 'wait_for_settled': {
      return callTool(params.pageId, 'waitForSettled', params, params.frameId);
    }

    case 'handle_dialog': {
      return execInTab(params.pageId, ({ mode, action, promptText, clearHistory }) => {
        const d = window.__mcpDialog;
        if (!d) return { ok: false, error: 'Dialog hook not active on this page' };
        if (mode) d.mode = mode;
        if (action) d.next = { action, promptText };
        const history = d.history.slice();
        if (clearHistory) d.history.length = 0;
        return { mode: d.mode, queued: d.next, history };
      }, [params], 'MAIN');
    }

    case 'clipboard': {
      return callTool(params.pageId, 'clipboard', params);
    }

    case 'run_steps': {
      const steps = Array.isArray(params.steps) ? params.steps : [];
      if (!steps.length) throw new Error('steps array is required');
      const stopOnError = params.stopOnError !== false;
      const before = await callTool(params.pageId, 'getState').catch(() => null);
      const results = [];
      let lastShot = null;
      for (let i = 0; i < steps.length; i++) {
        const step = steps[i] || {};
        const action = step.action;
        try {
          let r;
          if (action === 'wait') {
            const ms = Math.min(30000, Math.max(0, Number(step.ms) || 200));
            await new Promise((res) => setTimeout(res, ms));
            r = { waitedMs: ms };
          } else {
            const map = { snapshot: 'take_snapshot', screenshot: 'take_screenshot', navigate: 'navigate_page' };
            const cmd = map[action] || action;
            r = await handleCommand(cmd, { ...step, pageId: params.pageId });
            if (cmd === 'take_screenshot' && r?.dataBase64) {
              lastShot = r;
              r = { screenshotCaptured: true, mimeType: r.mimeType, width: r.width, height: r.height };
            }
          }
          results.push({ step: i, action, ok: true, result: r });
        } catch (err) {
          results.push({ step: i, action, ok: false, error: err?.message || String(err) });
          if (stopOnError) break;
        }
      }
      const after = await callTool(params.pageId, 'getState').catch(() => null);
      const out = {
        completed: results.filter((x) => x.ok).length,
        total: steps.length,
        results,
      };
      if (params.returnState !== false && after) {
        out.state = {
          title: after.title,
          url: after.url,
          domChanged: before ? after.domSeq !== before.domSeq : true,
          focused: after.focused,
        };
      }
      if (lastShot) out.screenshot = lastShot;
      return out;
    }

    case 'upload_file': {
      if (params.clickUid || params.clickSelector || params.intercept) {
        if (!params.filePath) throw new Error('filePath is required for file chooser interception');
        return withDebugger(params.pageId, async (target) => {
          await chrome.debugger.sendCommand(target, 'Page.enable');
          await chrome.debugger.sendCommand(target, 'DOM.enable');
          await chrome.debugger.sendCommand(target, 'Page.setInterceptFileChooserDialog', { enabled: true });
          try {
            const chooserPromise = new Promise((resolve, reject) => {
              const timer = setTimeout(() => {
                chrome.debugger.onEvent.removeListener(onEvent);
                reject(new Error('Timed out waiting for file chooser dialog'));
              }, Number(params.timeoutMs) || 8000);
              function onEvent(source, method, eventParams) {
                if (source.tabId === params.pageId && method === 'Page.fileChooserOpened') {
                  clearTimeout(timer);
                  chrome.debugger.onEvent.removeListener(onEvent);
                  resolve(eventParams);
                }
              }
              chrome.debugger.onEvent.addListener(onEvent);
            });
            if (params.clickUid || params.clickSelector) {
              const at = await callTool(params.pageId, 'target', {
                uid: params.clickUid,
                selector: params.clickSelector,
                label: 'uploading…',
              }, params.frameId);
              for (const type of ['mousePressed', 'mouseReleased']) {
                await chrome.debugger.sendCommand(target, 'Input.dispatchMouseEvent',
                  { type, x: at.x, y: at.y, button: 'left', clickCount: 1 });
              }
            }
            const opened = await chooserPromise;
            if (!opened?.backendNodeId) throw new Error('File chooser opened without backendNodeId');
            await chrome.debugger.sendCommand(target, 'DOM.setFileInputFiles', {
              files: [params.filePath],
              backendNodeId: opened.backendNodeId,
            });
            return { uploaded: params.fileName || params.filePath, intercepted: true, mode: opened.mode || 'selectSingle' };
          } finally {
            await chrome.debugger.sendCommand(target, 'Page.setInterceptFileChooserDialog', { enabled: false }).catch(() => {});
          }
        }, 15000, DEBUGGER_IDLE_MS);
      }
      return execInTab(params.pageId, ({ uid, selector, fileName, mimeType, dataBase64 }) => {
        const el = uid
          ? document.querySelector(`[data-mcp-uid="${CSS.escape(uid)}"]`)
          : document.querySelector(selector || 'input[type="file"]');
        if (!el) throw new Error(`File input not found: ${uid || selector || 'input[type="file"]'}`);
        const bin = atob(dataBase64);
        const bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        const file = new File([bytes], fileName, { type: mimeType || 'application/octet-stream' });
        const dt = new DataTransfer();
        dt.items.add(file);
        el.files = dt.files;
        el.dispatchEvent(new Event('input', { bubbles: true }));
        el.dispatchEvent(new Event('change', { bubbles: true }));
        return { uploaded: fileName, size: bytes.length, tag: el.tagName.toLowerCase() };
      }, [params], 'ISOLATED', params.frameId);
    }

    case 'wait_for_download': {
      const timeoutMs = Math.min(120000, Math.max(500, Number(params.timeoutMs) || 30000));
      const t0 = Date.now();
      const targetId = params.downloadId;
      while (Date.now() - t0 < timeoutMs) {
        const items = targetId != null
          ? await chrome.downloads.search({ id: targetId })
          : await chrome.downloads.search({ limit: 1, orderBy: ['-startTime'] });
        const d = items[0];
        if (d && (d.state === 'complete' || d.state === 'interrupted')) {
          if (d.state === 'interrupted') throw new Error(`Download interrupted: ${d.error || d.filename}`);
          return {
            id: d.id,
            filename: d.filename,
            state: d.state,
            totalBytes: d.totalBytes,
            url: d.url,
            waitedMs: Date.now() - t0,
          };
        }
        await new Promise((r) => setTimeout(r, 250));
      }
      throw new Error('Timed out waiting for download to complete');
    }

    case 'set_viewport': {
      if (params.reset) {
        emulatingTabs.delete(params.pageId);
        return withDebugger(params.pageId, async (target) => {
          await chrome.debugger.sendCommand(target, 'Emulation.clearDeviceMetricsOverride');
          return { reset: true };
        }, 12000, DEBUGGER_IDLE_MS);
      }
      const width = Math.max(200, Math.round(Number(params.width) || 390));
      const height = Math.max(200, Math.round(Number(params.height) || 844));
      const deviceScaleFactor = Number(params.deviceScaleFactor) || 1;
      const mobile = Boolean(params.mobile ?? width <= 500);
      emulatingTabs.add(params.pageId);
      return withDebugger(params.pageId, async (target) => {
        await chrome.debugger.sendCommand(target, 'Emulation.setDeviceMetricsOverride', {
          width, height, deviceScaleFactor, mobile,
        });
        return { width, height, deviceScaleFactor, mobile };
      }, 12000, DEBUGGER_IDLE_MS);
    }

    case 'save_pdf': {
      return withDebugger(params.pageId, async (target) => {
        const res = await chrome.debugger.sendCommand(target, 'Page.printToPDF', {
          landscape: Boolean(params.landscape),
          printBackground: params.printBackground !== false,
          scale: Number(params.scale) || 1,
          transferMode: 'ReturnAsBase64',
        });
        if (!res?.data) throw new Error('Chrome returned an empty PDF');
        return { dataBase64: res.data };
      }, 20000, DEBUGGER_IDLE_MS);
    }

    case 'storage': {
      const kind = params.kind || 'local';
      const action = params.action || 'get';
      if (kind === 'cookies') {
        const tab = await chrome.tabs.get(params.pageId);
        const targetUrl = params.url || tab.url;
        if (action === 'get') {
          const all = await chrome.cookies.getAll({ url: targetUrl });
          if (params.key) {
            const c = all.find((x) => x.name === params.key);
            return c ? { name: c.name, value: c.value, domain: c.domain, path: c.path } : null;
          }
          return all.map((c) => ({ name: c.name, value: c.value, domain: c.domain, path: c.path }));
        }
        if (action === 'set') {
          if (!params.key) throw new Error('key is required');
          const c = await chrome.cookies.set({ url: targetUrl, name: params.key, value: String(params.value ?? '') });
          return { set: c?.name || params.key };
        }
        if (action === 'remove') {
          if (!params.key) throw new Error('key is required');
          await chrome.cookies.remove({ url: targetUrl, name: params.key });
          return { removed: params.key };
        }
        if (action === 'clear') {
          const all = await chrome.cookies.getAll({ url: targetUrl });
          for (const c of all) await chrome.cookies.remove({ url: targetUrl, name: c.name });
          return { cleared: all.length };
        }
        throw new Error(`Unknown cookie action: ${action}`);
      }
      return execInTab(params.pageId, ({ kind: k, action: act, key, value }) => {
        const store = k === 'session' ? window.sessionStorage : window.localStorage;
        if (act === 'get') {
          if (key) return { key, value: store.getItem(key) };
          const out = {};
          for (let i = 0; i < store.length; i++) {
            const n = store.key(i);
            out[n] = store.getItem(n);
          }
          return out;
        }
        if (act === 'set') {
          if (!key) throw new Error('key is required');
          store.setItem(key, String(value ?? ''));
          return { set: key };
        }
        if (act === 'remove') {
          if (!key) throw new Error('key is required');
          store.removeItem(key);
          return { removed: key };
        }
        if (act === 'clear') {
          const n = store.length;
          store.clear();
          return { cleared: n };
        }
        throw new Error(`Unknown storage action: ${act}`);
      }, [{ kind, action, key: params.key, value: params.value }], 'MAIN');
    }

    case 'download_file': {
      const id = await chrome.downloads.download({
        url: params.url,
        filename: params.filename,
        saveAs: Boolean(params.saveAs),
      });
      return { downloadId: id, url: params.url };
    }

    case 'list_downloads': {
      const items = await chrome.downloads.search({
        limit: params.limit || 10,
        orderBy: ['-startTime'],
      });
      return items.map((d) => ({
        id: d.id,
        filename: d.filename,
        state: d.state,
        bytesReceived: d.bytesReceived,
        totalBytes: d.totalBytes,
        url: d.url,
      }));
    }

    default:
      throw new Error(`Unknown command: ${method}`);
  }
}
