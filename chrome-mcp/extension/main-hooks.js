// Charlie Chrome MCP: console + network capture. Runs in the PAGE's own (MAIN) world at
// document_start so logs from page load are kept. Read back by background.js (get_console / get_network).
(() => {
  if (window.__mcpLog) return;
  const MAX = 300;
  const log = { console: [], net: [], inFlight: 0 };
  Object.defineProperty(window, '__mcpLog', { value: log, enumerable: false });
  const setInFlight = (delta) => {
    log.inFlight = Math.max(0, log.inFlight + delta);
    if (document.documentElement) document.documentElement.dataset.mcpInflight = String(log.inFlight);
  };
  const push = (arr, item) => { arr.push(item); if (arr.length > MAX) arr.shift(); };
  const fmt = (v) => {
    if (typeof v === 'string') return v;
    if (v instanceof Error) return v.stack || v.message;
    try { const s = JSON.stringify(v); return s === undefined ? String(v) : s.slice(0, 500); } catch { return String(v); }
  };

  for (const level of ['log', 'info', 'warn', 'error', 'debug']) {
    const orig = console[level];
    console[level] = function (...a) {
      try { push(log.console, { t: Date.now(), level, text: a.map(fmt).join(' ').slice(0, 1500) }); } catch {}
      return orig.apply(this, a);
    };
  }
  window.addEventListener('error', (e) => {
    if (e.target && e.target !== window) {
      push(log.console, { t: Date.now(), level: 'error', text: `Failed to load <${e.target.localName}> ${e.target.src || e.target.href || ''}` });
    } else {
      push(log.console, { t: Date.now(), level: 'error', text: `${e.message} at ${e.filename}:${e.lineno}:${e.colno}` });
    }
  }, true);
  window.addEventListener('unhandledrejection', (e) => {
    push(log.console, { t: Date.now(), level: 'error', text: 'Unhandled rejection: ' + fmt(e.reason) });
  });

  const origFetch = window.fetch;
  if (origFetch) {
    window.fetch = function (input, init) {
      const t0 = performance.now();
      const url = typeof input === 'string' ? input : (input && input.url) || String(input);
      const method = ((init && init.method) || (input && input.method) || 'GET').toUpperCase();
      setInFlight(1);
      return origFetch.apply(this, arguments).then((r) => {
        setInFlight(-1);
        push(log.net, { t: Date.now(), type: 'fetch', method, url, status: r.status, ms: Math.round(performance.now() - t0) });
        return r;
      }, (err) => {
        setInFlight(-1);
        push(log.net, { t: Date.now(), type: 'fetch', method, url, status: 0, error: String(err), ms: Math.round(performance.now() - t0) });
        throw err;
      });
    };
  }
  const XO = XMLHttpRequest.prototype.open, XS = XMLHttpRequest.prototype.send;
  XMLHttpRequest.prototype.open = function (method, url) { this.__mcp = { method: String(method).toUpperCase(), url: String(url) }; return XO.apply(this, arguments); };
  XMLHttpRequest.prototype.send = function () {
    const t0 = performance.now();
    setInFlight(1);
    this.addEventListener('loadend', () => {
      setInFlight(-1);
      const m = this.__mcp || {};
      push(log.net, { t: Date.now(), type: 'xhr', method: m.method, url: m.url, status: this.status, ms: Math.round(performance.now() - t0) });
    }, { once: true });
    return XS.apply(this, arguments);
  };

  // Non-blocking dialog interceptor (opt-in via handle_dialog / agent automation)
  const dlg = { mode: 'native', next: null, history: [] };
  Object.defineProperty(window, '__mcpDialog', { value: dlg, enumerable: false });
  const origAlert = window.alert, origConfirm = window.confirm, origPrompt = window.prompt;
  function handleDlg(type, message, defaultVal, origFn) {
    const rule = dlg.next || (dlg.mode === 'auto' ? { action: 'accept' } : null);
    if (!rule) return origFn(message, defaultVal);
    if (dlg.next) dlg.next = null;
    const accepted = rule.action !== 'dismiss';
    const response = type === 'prompt' ? (accepted ? (rule.promptText ?? defaultVal ?? '') : null) : accepted;
    push(dlg.history, { t: Date.now(), type, message: String(message ?? ''), action: accepted ? 'accept' : 'dismiss', response });
    return type === 'alert' ? undefined : response;
  }
  window.alert = function (msg) { return handleDlg('alert', msg, undefined, origAlert.bind(window)); };
  window.confirm = function (msg) { return handleDlg('confirm', msg, undefined, origConfirm.bind(window)); };
  window.prompt = function (msg, def) { return handleDlg('prompt', msg, def, origPrompt.bind(window)); };
})();
