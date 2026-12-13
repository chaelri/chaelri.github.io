let ws = null;
let keepaliveTimer = null;
let connecting = false;
let lastStatus = 'disconnected';

async function loadConfig() {
  const url = chrome.runtime.getURL('token.local.json');
  const res = await fetch(url);
  if (!res.ok) throw new Error('Missing token.local.json — run bridge once first');
  return res.json();
}

function setStatus(status) {
  lastStatus = status;
  chrome.storage.local.set({ status, updatedAt: Date.now() }).catch(() => {});
  chrome.action.setBadgeText({ text: status === 'connected' ? 'ON' : '' }).catch(() => {});
  if (status === 'connected') {
    chrome.action.setBadgeBackgroundColor({ color: '#16a34a' }).catch(() => {});
  }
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
    connect().then(() => sendResponse({ status: lastStatus }));
    return true;
  }
  if (msg?.type === 'status') {
    sendResponse({ status: ws && ws.readyState === WebSocket.OPEN ? 'connected' : 'disconnected' });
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

async function execInTab(tabId, func, args = [], world = 'ISOLATED') {
  const results = await chrome.scripting.executeScript({
    target: { tabId },
    world,
    func,
    args,
  });
  if (!results || !results.length) return null;
  if (results[0].error) throw new Error(results[0].error.message || 'Script error');
  return results[0].result;
}

async function handleCommand(method, params) {
  switch (method) {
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
      const tab = await chrome.tabs.create({ url: params.url, active: true });
      if (typeof params.groupId === 'number' && params.groupId >= 0) {
        await chrome.tabs.group({ tabIds: [tab.id], groupId: params.groupId });
      }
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
      const done = await waitForTabComplete(pageId);
      return { pageId: done.id, title: done.title, url: done.url };
    }

    case 'take_snapshot': {
      return execInTab(params.pageId, (rootSel) => {
        const root = rootSel ? document.querySelector(rootSel) : document.body;
        if (!root) return 'Root element not found';
        const selector = 'a,button,input,textarea,select,[role="button"],[role="link"],[role="tab"],[role="menuitem"],[contenteditable="true"],h1,h2,h3,video';
        const els = Array.from(root.querySelectorAll(selector));
        const lines = [`Page: ${document.title} (${location.href})`];
        let idx = 1;
        for (const el of els) {
          const rect = el.getBoundingClientRect();
          if (rect.width === 0 && rect.height === 0) continue;
          const uid = `u${idx++}`;
          el.setAttribute('data-mcp-uid', uid);
          const tag = el.tagName.toLowerCase();
          const role = el.getAttribute('role') || '';
          const label = (
            el.getAttribute('aria-label') ||
            el.getAttribute('placeholder') ||
            el.innerText ||
            el.value ||
            ''
          ).replace(/\s+/g, ' ').trim().slice(0, 120);
          const href = tag === 'a' ? el.getAttribute('href') : '';
          lines.push(`[${uid}] <${tag}${role ? ` role=${role}` : ''}> ${JSON.stringify(label)}${href ? ` href=${href}` : ''}`);
          if (idx > 250) {
            lines.push('... (truncated at 250 elements)');
            break;
          }
        }
        return lines.join('\n');
      }, [params.selector || null]);
    }

    case 'click': {
      return execInTab(params.pageId, ({ uid, selector, dblClick }) => {
        const el = uid
          ? document.querySelector(`[data-mcp-uid="${CSS.escape(uid)}"]`)
          : document.querySelector(selector);
        if (!el) throw new Error(`Element not found: ${uid || selector}`);
        el.scrollIntoView({ block: 'center', inline: 'center' });
        el.focus?.();
        el.click();
        if (dblClick) {
          el.dispatchEvent(new MouseEvent('dblclick', { bubbles: true, cancelable: true }));
        }
        return { clicked: uid || selector, tag: el.tagName.toLowerCase() };
      }, [params]);
    }

    case 'fill': {
      return execInTab(params.pageId, ({ uid, selector, value }) => {
        const el = uid
          ? document.querySelector(`[data-mcp-uid="${CSS.escape(uid)}"]`)
          : document.querySelector(selector);
        if (!el) throw new Error(`Element not found: ${uid || selector}`);
        el.scrollIntoView({ block: 'center', inline: 'center' });
        el.focus();
        if (el.isContentEditable) {
          el.textContent = value;
        } else {
          const proto = el.tagName === 'TEXTAREA'
            ? HTMLTextAreaElement.prototype
            : HTMLInputElement.prototype;
          const desc = Object.getOwnPropertyDescriptor(proto, 'value');
          if (desc?.set) desc.set.call(el, value);
          else el.value = value;
        }
        el.dispatchEvent(new Event('input', { bubbles: true }));
        el.dispatchEvent(new Event('change', { bubbles: true }));
        return { filled: uid || selector, length: value.length };
      }, [params]);
    }

    case 'press_key': {
      return execInTab(params.pageId, ({ uid, key }) => {
        const el = uid
          ? document.querySelector(`[data-mcp-uid="${CSS.escape(uid)}"]`)
          : document.activeElement || document.body;
        if (!el) throw new Error('Target element not found');
        el.focus?.();
        for (const type of ['keydown', 'keypress', 'keyup']) {
          el.dispatchEvent(new KeyboardEvent(type, { key, bubbles: true, cancelable: true }));
        }
        if (key === 'Enter' && el.form) {
          el.form.requestSubmit?.();
        }
        return { pressed: key };
      }, [params]);
    }

    case 'evaluate_script': {
      return execInTab(
        params.pageId,
        (fnSource) => {
          const fn = (0, eval)(`(${fnSource})`);
          return typeof fn === 'function' ? fn() : fn;
        },
        [params.function],
        'MAIN'
      );
    }

    case 'take_screenshot': {
      const tab = await chrome.tabs.update(params.pageId, { active: true });
      await chrome.windows.update(tab.windowId, { focused: true });
      const dataUrl = await chrome.tabs.captureVisibleTab(tab.windowId, { format: 'png' });
      const dataBase64 = dataUrl.replace(/^data:image\/png;base64,/, '');
      return { mimeType: 'image/png', dataBase64 };
    }

    case 'wait_for': {
      return execInTab(params.pageId, async ({ text, selector, timeoutMs = 10000 }) => {
        const start = Date.now();
        while (Date.now() - start < timeoutMs) {
          const textOk = !text || document.body?.innerText?.includes(text);
          const selOk = !selector || Boolean(document.querySelector(selector));
          if (textOk && selOk) return { found: true };
          await new Promise((r) => setTimeout(r, 200));
        }
        throw new Error(`Timed out waiting for ${text || selector}`);
      }, [params]);
    }

    default:
      throw new Error(`Unknown command: ${method}`);
  }
}
