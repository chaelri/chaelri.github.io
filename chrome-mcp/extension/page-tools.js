// Charlie Chrome MCP page tools. Runs in the extension's isolated world (content script,
// or injected on demand by background.js). Everything hangs off window.__mcp.
(() => {
  if (window.__mcp) return;

  // ---------- refs (kept here, nothing is written onto the page's DOM) ----------
  const refs = new Map();
  const ids = new WeakMap();
  let counter = 0;
  function uidFor(el) {
    let u = ids.get(el);
    if (!u || refs.get(u) !== el) {
      u = 'e' + (++counter);
      ids.set(el, u);
      refs.set(u, el);
    }
    return u;
  }
  function gcRefs() {
    for (const [u, el] of refs) if (!el.isConnected) refs.delete(u);
  }

  function deepQuery(sel, root = document, depth = 0) {
    let hit = null;
    try { hit = root.querySelector(sel); } catch (e) { throw new Error('Bad selector: ' + sel); }
    if (hit || depth > 6) return hit;
    for (const el of root.querySelectorAll('*')) {
      if (el.shadowRoot) {
        hit = deepQuery(sel, el.shadowRoot, depth + 1);
        if (hit) return hit;
      }
      if (el.localName === 'iframe') {
        try {
          const d = el.contentDocument;
          if (d) { hit = deepQuery(sel, d, depth + 1); if (hit) return hit; }
        } catch {}
      }
    }
    return null;
  }

  function resolve({ uid, selector }) {
    if (uid) {
      const el = refs.get(uid);
      if (!el) throw new Error(`Unknown uid ${uid}: run take_snapshot again`);
      if (!el.isConnected) throw new Error(`Stale uid ${uid} (element was removed): run take_snapshot again`);
      return el;
    }
    if (selector) {
      const el = deepQuery(selector);
      if (!el) throw new Error(`Element not found: ${selector}`);
      return el;
    }
    throw new Error('uid or selector is required');
  }

  // top-level viewport rect of an element, including same-origin iframe offsets
  function topRect(el) {
    const r = el.getBoundingClientRect();
    let x = r.left, y = r.top;
    let win = el.ownerDocument.defaultView;
    try {
      while (win && win !== window && win.frameElement) {
        const f = win.frameElement.getBoundingClientRect();
        x += f.left; y += f.top;
        win = win.parent;
      }
    } catch {}
    return { left: x, top: y, width: r.width, height: r.height, right: x + r.width, bottom: y + r.height };
  }

  function center(el) {
    el.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' });
    const r = topRect(el);
    if (!r.width || !r.height) throw new Error('Target element is not visible');
    const l = Math.max(0, r.left), t = Math.max(0, r.top);
    const rr = Math.min(innerWidth, r.right), bb = Math.min(innerHeight, r.bottom);
    if (rr <= l || bb <= t) throw new Error('Target is outside the viewport');
    return { x: Math.round(l + (rr - l) / 2), y: Math.round(t + (bb - t) / 2), rect: r };
  }

  // ---------- visual feedback (noticeable cursor, ripple, element ring, label chip) ----------
  const COLOR = '#ff2d78';
  let host = null, cursor = null, hideTimer = 0, lx = null, ly = null;

  function ensureHost() {
    if (host && host.isConnected) return;
    host = document.createElement('div');
    host.id = '__mcp_fx';
    host.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:2147483647;contain:layout style;';
    document.documentElement.appendChild(host);
    cursor = null;
  }
  function mk(css) {
    const d = document.createElement('div');
    d.style.cssText = css;
    host.appendChild(d);
    return d;
  }
  function moveCursor(x, y) {
    if (!cursor || !cursor.isConnected) {
      const NS = 'http://www.w3.org/2000/svg';
      cursor = mk('position:absolute;left:0;top:0;width:30px;height:30px;margin:-3px 0 0 -3px;filter:drop-shadow(0 0 6px ' + COLOR + ') drop-shadow(0 2px 3px rgba(0,0,0,.5));will-change:transform;');
      const svg = document.createElementNS(NS, 'svg');
      svg.setAttribute('width', '30'); svg.setAttribute('height', '30'); svg.setAttribute('viewBox', '0 0 24 24');
      const p = document.createElementNS(NS, 'path');
      p.setAttribute('d', 'M3 2l7 19 3-8 8-3z');
      p.setAttribute('fill', '#fff'); p.setAttribute('stroke', '#12122b');
      p.setAttribute('stroke-width', '1.6'); p.setAttribute('stroke-linejoin', 'round');
      svg.appendChild(p); cursor.appendChild(svg);
      lx = null;
    }
    cursor.style.opacity = '1';
    const from = lx === null ? { x, y: Math.max(0, y - 40) } : { x: lx, y: ly };
    cursor.animate(
      [{ transform: `translate(${from.x}px,${from.y}px)` }, { transform: `translate(${x}px,${y}px)` }],
      { duration: 180, easing: 'cubic-bezier(.2,.8,.2,1)', fill: 'forwards' }
    );
    lx = x; ly = y;
    clearTimeout(hideTimer);
    hideTimer = setTimeout(() => {
      if (cursor) { cursor.style.transition = 'opacity .5s'; cursor.style.opacity = '0'; }
    }, 2500);
  }
  function ripple(x, y, delay = 0) {
    for (let i = 0; i < 2; i++) {
      const r = mk(`position:absolute;left:${x - 16}px;top:${y - 16}px;width:32px;height:32px;border-radius:50%;border:3px solid ${COLOR};box-sizing:border-box;`);
      const a = r.animate(
        [{ transform: 'scale(.3)', opacity: 0.95 }, { transform: 'scale(2.8)', opacity: 0 }],
        { duration: 650, delay: delay + i * 140, easing: 'ease-out', fill: 'both' }
      );
      a.onfinish = () => r.remove();
    }
    const dot = mk(`position:absolute;left:${x - 9}px;top:${y - 9}px;width:18px;height:18px;border-radius:50%;background:${COLOR};`);
    const a = dot.animate([{ transform: 'scale(1)', opacity: 0.7 }, { transform: 'scale(0)', opacity: 0 }],
      { duration: 380, delay, easing: 'ease-out', fill: 'both' });
    a.onfinish = () => dot.remove();
  }
  function chip(x, y, label) {
    if (!label) return;
    const left = Math.min(Math.max(8, x + 18), innerWidth - 110);
    const top = Math.min(Math.max(8, y + 22), innerHeight - 30);
    const c = mk(`position:absolute;left:${left}px;top:${top}px;padding:3px 9px;border-radius:999px;background:#12122b;color:#fff;font:600 11px/1.4 system-ui,sans-serif;white-space:nowrap;box-shadow:0 2px 10px rgba(0,0,0,.4);border:1px solid ${COLOR};`);
    c.textContent = label;
    const a = c.animate([{ opacity: 1 }, { opacity: 1, offset: 0.55 }, { opacity: 0 }], { duration: 1300, fill: 'both' });
    a.onfinish = () => c.remove();
  }
  function ring(r) {
    if (!r) return;
    const b = mk(`position:absolute;left:${r.left - 2}px;top:${r.top - 2}px;width:${r.width + 4}px;height:${r.height + 4}px;border:2px solid ${COLOR};border-radius:6px;box-sizing:border-box;box-shadow:0 0 0 4px rgba(255,45,120,.25);`);
    const a = b.animate([{ opacity: 1 }, { opacity: 1, offset: 0.6 }, { opacity: 0 }], { duration: 1000, fill: 'both' });
    a.onfinish = () => b.remove();
  }
  function fxClick(x, y, label, rect, dbl) {
    try {
      ensureHost();
      ring(rect);
      ripple(x, y, 120);
      if (dbl) ripple(x, y, 300);
      chip(x, y, label);
      moveCursor(x, y);
      host.appendChild(cursor); // keep the arrow on top of the ripple
    } catch {}
  }

  // ---------- page reading ----------
  const SKIP = new Set(['script', 'style', 'noscript', 'template', 'head', 'meta', 'link', 'title', 'canvas-fallback']);
  const HEADING = /^h[1-6]$/;
  const LANDMARK_TAG = { nav: 'navigation', main: 'main', header: 'banner', footer: 'contentinfo', aside: 'complementary', form: 'form', dialog: 'dialog', table: 'table', ul: 'list', ol: 'list' };
  const LANDMARK_ROLE = new Set(['navigation', 'main', 'banner', 'contentinfo', 'complementary', 'search', 'dialog', 'alertdialog', 'region', 'menu', 'menubar', 'toolbar', 'tablist', 'listbox', 'tree', 'grid', 'table', 'form', 'alert', 'status']);
  const INTERACTIVE_ROLES = new Set(['link', 'button', 'checkbox', 'radio', 'slider', 'textbox', 'searchbox', 'combobox', 'listbox', 'spinbutton', 'switch', 'tab', 'menuitem', 'menuitemcheckbox', 'menuitemradio', 'option', 'file-input', 'color', 'date', 'treeitem']);
  const NESTED = 'a[href],button,input:not([type=hidden]),select,textarea,[role=button],[role=link]';

  const clip = (s, n) => (s.length > n ? s.slice(0, n - 1) + '…' : s);
  const norm = (s) => (s || '').replace(/\s+/g, ' ').trim();

  function isVisible(el) {
    if (el.checkVisibility) {
      try { return el.checkVisibility({ visibilityProperty: true, checkVisibilityCSS: true }); } catch {}
    }
    const cs = getComputedStyle(el);
    return cs.display !== 'none' && cs.visibility !== 'hidden';
  }

  function roleOf(el) {
    const r = el.getAttribute('role');
    if (r) return r.trim().split(/\s+/)[0];
    const t = el.localName;
    if (t === 'a') return el.hasAttribute('href') ? 'link' : null;
    if (t === 'button' || t === 'summary') return 'button';
    if (t === 'input') {
      const ty = (el.type || 'text').toLowerCase();
      if (ty === 'hidden') return null;
      return ({ checkbox: 'checkbox', radio: 'radio', range: 'slider', submit: 'button', button: 'button', reset: 'button', image: 'button', file: 'file-input', color: 'color', date: 'date', number: 'spinbutton', search: 'searchbox' })[ty] || 'textbox';
    }
    if (t === 'textarea') return 'textbox';
    if (t === 'select') return el.multiple ? 'listbox' : 'combobox';
    const ce = el.getAttribute('contenteditable');
    if (ce !== null && ce !== 'false') return 'textbox';
    return null;
  }

  function textOf(el) {
    let t = norm(el.innerText ?? el.textContent);
    if (!t) {
      const img = el.querySelector?.('img[alt],svg title,[aria-label]');
      t = norm(img?.getAttribute?.('alt') || img?.getAttribute?.('aria-label') || img?.textContent || '');
    }
    return t;
  }

  function nameOf(el) {
    let n = norm(el.getAttribute('aria-label'));
    if (n) return n;
    const lb = el.getAttribute('aria-labelledby');
    if (lb) {
      n = norm(lb.split(/\s+/).map((id) => el.ownerDocument.getElementById(id)?.textContent || '').join(' '));
      if (n) return n;
    }
    if (el.labels && el.labels.length) {
      n = norm(Array.from(el.labels).map((l) => l.textContent).join(' '));
      if (n) return n;
    }
    const tag = el.localName;
    if (tag === 'input') {
      const ty = (el.type || '').toLowerCase();
      if (ty === 'submit' || ty === 'button' || ty === 'reset') return norm(el.value);
      if (ty === 'image') return norm(el.alt);
    }
    if (el.placeholder) return norm(el.placeholder);
    if (tag === 'select' || tag === 'textarea' || tag === 'input') return norm(el.title || el.name || '');
    n = textOf(el);
    if (n) return n;
    return norm(el.title || '');
  }

  function stateOf(el, role) {
    const s = [];
    if (el.disabled || el.getAttribute('aria-disabled') === 'true') s.push('disabled');
    if (el.checked === true || el.getAttribute('aria-checked') === 'true') s.push('checked');
    if (el.getAttribute('aria-selected') === 'true') s.push('selected');
    const ex = el.getAttribute('aria-expanded');
    if (ex) s.push(ex === 'true' ? 'expanded' : 'collapsed');
    if (el.getAttribute('aria-pressed') === 'true') s.push('pressed');
    if (el.getAttribute('aria-current') && el.getAttribute('aria-current') !== 'false') s.push('current');
    if (el.required || el.getAttribute('aria-required') === 'true') s.push('required');
    if (el.readOnly) s.push('readonly');
    if (el.ownerDocument.activeElement === el) s.push('focused');
    return s;
  }

  function valueOf(el, role) {
    const tag = el.localName;
    if (tag === 'select') {
      const o = Array.from(el.selectedOptions || []).map((x) => norm(x.textContent));
      return o.join(', ');
    }
    if (tag === 'input') {
      const ty = (el.type || '').toLowerCase();
      if (['checkbox', 'radio', 'submit', 'button', 'reset', 'image', 'file'].includes(ty)) return '';
      if (ty === 'password') return el.value ? '••••' : '';
      return el.value || '';
    }
    if (tag === 'textarea') return el.value || '';
    if (role === 'textbox') return norm(el.textContent);
    if (role === 'slider') return el.getAttribute('aria-valuenow') || '';
    return '';
  }

  function interactiveRole(el) {
    const r = roleOf(el);
    if (r && INTERACTIVE_ROLES.has(r)) return r;
    return null;
  }

  function looksClickable(el) {
    if (el.hasAttribute('onclick')) return true;
    const ti = el.getAttribute('tabindex');
    if (ti !== null && Number(ti) >= 0) return true;
    const t = el.localName;
    if (t === 'div' || t === 'span' || t === 'li' || t === 'img' || t === 'td' || t === 'i' || t === 'svg') {
      if (getComputedStyle(el).cursor === 'pointer') {
        const p = el.parentElement;
        if (!p || getComputedStyle(p).cursor !== 'pointer') return true;
      }
    }
    return false;
  }

  function walk(node, depth, out, o) {
    for (const child of node.childNodes) {
      if (out.length >= o.max) { o.truncated = true; return; }
      if (child.nodeType === 3) {
        if (o.skipText) continue;
        const t = norm(child.nodeValue);
        if (t) out.push({ d: depth, k: 'text', t: clip(t, 300) });
        continue;
      }
      if (child.nodeType !== 1) continue;
      const el = child;
      const tag = el.localName;
      if (SKIP.has(tag)) continue;
      if (el.getAttribute('aria-hidden') === 'true' || el.hasAttribute('hidden') || el.hasAttribute('inert')) continue;
      if (el.id === '__mcp_fx') continue;
      if (!isVisible(el)) continue;

      if (tag === 'iframe' || tag === 'frame') {
        let d = null;
        try { d = el.contentDocument; } catch {}
        if (d && d.body) {
          out.push({ d: depth, k: 'frame', t: el.getAttribute('title') || el.src || 'iframe' });
          walk(d.body, depth + 1, out, o);
        } else {
          out.push({ d: depth, k: 'frame', t: (el.getAttribute('title') || '') + ' ' + (el.src || '') + ' (cross-origin: not readable)' });
        }
        continue;
      }

      let role = interactiveRole(el);
      let clickable = false;
      if (!role && looksClickable(el)) { role = 'clickable'; clickable = true; }
      if (role) {
        const it = { d: depth, k: 'el', role, name: clip(nameOf(el), 120), el };
        it.state = stateOf(el, role);
        const v = valueOf(el, role);
        if (v) it.value = clip(norm(v), 100);
        if (tag === 'a') it.href = clip(el.getAttribute('href') || '', 100);
        const r = el.getBoundingClientRect();
        it.pos = r.bottom < 0 ? 'above' : r.top > innerHeight ? 'below' : '';
        out.push(it);
        // Descend only if there are nested interactive controls (cards, rows)
        if ((clickable || tag === 'a' || role === 'button') && el.querySelector(NESTED)) {
          const prev = o.skipText;
          o.skipText = true;
          walk(el, depth + 1, out, o);
          o.skipText = prev;
        }
        continue;
      }

      if (HEADING.test(tag) || el.getAttribute('role') === 'heading') {
        const lv = HEADING.test(tag) ? tag[1] : (el.getAttribute('aria-level') || '2');
        const t = textOf(el);
        if (t) out.push({ d: depth, k: 'heading', lv, t: clip(t, 200) });
        continue;
      }
      if (tag === 'img') {
        const alt = norm(el.getAttribute('alt'));
        if (alt && !o.skipText) out.push({ d: depth, k: 'img', t: clip(alt, 150) });
        continue;
      }
      if (tag === 'video' || tag === 'audio') {
        out.push({ d: depth, k: 'media', t: tag + (el.paused ? ' (paused)' : ' (playing)') + ' ' + norm(el.getAttribute('aria-label') || el.title || '') });
        continue;
      }
      if (tag === 'canvas') { out.push({ d: depth, k: 'media', t: 'canvas ' + el.width + 'x' + el.height }); continue; }

      const lr = el.getAttribute('role');
      const land = (lr && LANDMARK_ROLE.has(lr)) ? lr : (LANDMARK_TAG[tag] || (tag === 'section' && el.getAttribute('aria-label') ? 'region' : null));
      let nextDepth = depth;
      if (land && !o.interactiveOnly) {
        out.push({ d: depth, k: 'group', role: land, name: clip(norm(el.getAttribute('aria-label') || ''), 80) });
        nextDepth = depth + 1;
      } else if (land) nextDepth = depth;

      if (el.shadowRoot) walk(el.shadowRoot, nextDepth, out, o);
      walk(el, nextDepth, out, o);
      if (o.truncated) return;
    }
  }

  function fmt(it) {
    const pad = '  '.repeat(Math.min(it.d, 8));
    if (it.k === 'el') {
      const bits = [`[${uidFor(it.el)}] ${it.role}`];
      if (it.name) bits.push(JSON.stringify(it.name));
      if (it.value !== undefined) bits.push('value=' + JSON.stringify(it.value));
      if (it.state.length) bits.push('(' + it.state.join(', ') + ')');
      if (it.href) bits.push('→ ' + it.href);
      if (it.pos) bits.push(it.pos === 'below' ? '↓offscreen' : '↑offscreen');
      return pad + bits.join(' ');
    }
    if (it.k === 'heading') return pad + '#'.repeat(Number(it.lv)) + ' ' + it.t;
    if (it.k === 'group') return pad + `<${it.role}${it.name ? ' ' + JSON.stringify(it.name) : ''}>`;
    if (it.k === 'frame') return pad + `<iframe ${it.t}>`;
    if (it.k === 'media') return pad + `<${it.t}>`;
    if (it.k === 'img') return pad + `img: ${it.t}`;
    return pad + it.t;
  }

  function collect(o) {
    gcRefs();
    const rootEl = o.selector ? resolve({ selector: o.selector }) : (document.body || document.documentElement);
    const out = [];
    const opts = { max: o.maxItems || 1200, truncated: false, skipText: !!o.interactiveOnly, interactiveOnly: !!o.interactiveOnly };
    walk(rootEl, 0, out, opts);
    return { out, truncated: opts.truncated };
  }

  function snapshot(o = {}) {
    const { out, truncated } = collect(o);
    const lines = [];
    let textBuf = null;
    for (const it of out) {
      if (it.k === 'text') {
        if (textBuf && textBuf.d === it.d) { textBuf.t = clip(textBuf.t + ' ' + it.t, 400); continue; }
        if (textBuf) lines.push(fmt(textBuf));
        textBuf = { ...it };
        continue;
      }
      if (textBuf) { lines.push(fmt(textBuf)); textBuf = null; }
      if (o.interactiveOnly && it.k !== 'el' && it.k !== 'heading') continue;
      lines.push(fmt(it));
    }
    if (textBuf) lines.push(fmt(textBuf));
    const de = document.scrollingElement || document.documentElement;
    const head = [
      `Page: ${document.title} (${location.href})`,
      `Viewport: ${innerWidth}x${innerHeight}, scroll ${Math.round(de.scrollTop)}/${Math.round(de.scrollHeight - innerHeight)}`,
      `Refs: e1... usable with click, fill, press_key. Scroll position matters: "↓offscreen" items scroll into view on click.`,
      '',
    ];
    if (truncated) lines.push('… truncated (page is large). Use selector to scope, or mode "interactive".');
    return head.concat(lines).join('\n');
  }

  function find({ query, limit = 20 }) {
    if (!query) throw new Error('query is required');
    const q = query.toLowerCase();
    const { out } = collect({ maxItems: 4000 });
    const hits = [];
    for (const it of out) {
      if (hits.length >= limit) break;
      const hay = it.k === 'el' ? `${it.role} ${it.name} ${it.value || ''} ${it.href || ''}` : (it.t || '');
      if (hay.toLowerCase().includes(q) && (it.k === 'el' || it.k === 'heading' || it.k === 'text' || it.k === 'img')) {
        hits.push(fmt({ ...it, d: 0 }));
      }
    }
    return hits.length ? hits.join('\n') : `No match for "${query}"`;
  }

  function pageText({ selector, maxChars = 30000 } = {}) {
    let root;
    if (selector) root = resolve({ selector });
    else {
      root = document.body;
      const main = document.querySelector('main, article, [role=main]');
      if (main && (main.innerText || '').length > 0.4 * (document.body.innerText || '').length) root = main;
    }
    const txt = (root.innerText || root.textContent || '').replace(/\n{3,}/g, '\n\n').trim();
    const head = `${document.title}\n${location.href}\n\n`;
    return head + (txt.length > maxChars ? txt.slice(0, maxChars) + `\n… cut at ${maxChars} of ${txt.length} chars` : txt);
  }

  // ---------- actions ----------
  function mouse(el, type, x, y) {
    const Ctor = type.startsWith('pointer') ? PointerEvent : MouseEvent;
    el.dispatchEvent(new Ctor(type, {
      bubbles: true, cancelable: true, composed: true, view: window,
      clientX: x, clientY: y, button: 0, buttons: type.endsWith('down') ? 1 : 0,
      pointerType: 'mouse', isPrimary: true,
    }));
  }

  function click(p) {
    const el = resolve(p);
    const c = center(el);
    fxClick(c.x, c.y, p.dblClick ? 'double-click' : 'click', c.rect, p.dblClick);
    el.focus?.({ preventScroll: true });
    mouse(el, 'pointerdown', c.x, c.y); mouse(el, 'mousedown', c.x, c.y);
    mouse(el, 'pointerup', c.x, c.y); mouse(el, 'mouseup', c.x, c.y);
    el.click();
    if (p.dblClick) {
      el.click();
      mouse(el, 'dblclick', c.x, c.y);
    }
    return { clicked: p.uid || p.selector, role: roleOf(el) || el.localName, at: { x: c.x, y: c.y } };
  }

  function target(p) {
    const el = resolve(p);
    const c = center(el);
    fxClick(c.x, c.y, p.label || (p.dblClick ? 'double-click' : 'click'), c.rect, p.dblClick);
    return { x: c.x, y: c.y };
  }

  function fill({ uid, selector, value }) {
    const el = resolve({ uid, selector });
    el.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' });
    const r = topRect(el);
    try { ensureHost(); ring(r); chip(r.left + 10, r.top + Math.min(r.height, 20) - 14, 'typing…'); } catch {}
    el.focus();
    if (el.isContentEditable) {
      document.execCommand('selectAll', false);
      if (!document.execCommand('insertText', false, value)) el.textContent = value;
    } else {
      const proto = el.localName === 'textarea' ? HTMLTextAreaElement.prototype
        : el.localName === 'select' ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
      if (el.localName === 'select') {
        const opt = Array.from(el.options).find((o) => o.value === value || norm(o.textContent) === value);
        if (!opt) throw new Error('No option "' + value + '" in select');
        el.value = opt.value;
      } else {
        const desc = Object.getOwnPropertyDescriptor(proto, 'value');
        if (desc?.set) desc.set.call(el, value); else el.value = value;
      }
    }
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
    return { filled: uid || selector, length: value.length };
  }

  function scroll({ uid, selector, direction = 'down', amount }) {
    if (uid || selector) {
      const el = resolve({ uid, selector });
      el.scrollIntoView({ block: 'center', behavior: 'instant' });
    } else {
      const de = document.scrollingElement || document.documentElement;
      const step = amount || Math.round(innerHeight * 0.8);
      if (direction === 'top') de.scrollTo({ top: 0, behavior: 'instant' });
      else if (direction === 'bottom') de.scrollTo({ top: de.scrollHeight, behavior: 'instant' });
      else if (direction === 'up') de.scrollBy({ top: -step, behavior: 'instant' });
      else if (direction === 'left') de.scrollBy({ left: -step, behavior: 'instant' });
      else if (direction === 'right') de.scrollBy({ left: step, behavior: 'instant' });
      else de.scrollBy({ top: step, behavior: 'instant' });
    }
    const de = document.scrollingElement || document.documentElement;
    return { scrollY: Math.round(de.scrollTop), maxScrollY: Math.round(de.scrollHeight - innerHeight) };
  }

  function keyFx(label) {
    try { ensureHost(); chip(innerWidth / 2 - 60, innerHeight - 90, '⌨ ' + label); } catch {}
  }

  function focus({ uid, selector }) {
    const el = resolve({ uid, selector });
    el.scrollIntoView({ block: 'center', behavior: 'instant' });
    el.focus?.();
    return { focused: uid || selector };
  }

  function hoverSynth(p) {
    const el = resolve(p);
    const c = center(el);
    for (const t of ['pointerover', 'pointerenter', 'mouseover', 'mouseenter', 'pointermove', 'mousemove']) {
      el.dispatchEvent(new (t.startsWith('pointer') ? PointerEvent : MouseEvent)(t, {
        bubbles: !t.endsWith('enter'), cancelable: true, composed: true, view: window,
        clientX: c.x, clientY: c.y, pointerType: 'mouse', isPrimary: true,
      }));
    }
    return { hovered: p.uid || p.selector, at: { x: c.x, y: c.y } };
  }

  function pressKey({ uid, key }) {
    keyFx(key);
    const el = uid ? resolve({ uid }) : (document.activeElement || document.body);
    el.focus?.();
    for (const type of ['keydown', 'keypress', 'keyup']) {
      el.dispatchEvent(new KeyboardEvent(type, { key, bubbles: true, cancelable: true, composed: true }));
    }
    if (key === 'Enter' && el.form) el.form.requestSubmit?.();
    return { pressed: key };
  }

  function waitFor({ text, selector, timeoutMs = 10000 }) {
    return new Promise((resolveP) => {
      const ok = () => (!text || (document.body?.innerText || '').includes(text)) && (!selector || !!deepQuery(selector));
      const t0 = Date.now();
      if (ok()) return resolveP({ found: true, waitedMs: 0 });
      let pending = false;
      const done = (v) => { mo.disconnect(); clearInterval(iv); clearTimeout(to); resolveP(v); };
      const check = () => { pending = false; if (ok()) done({ found: true, waitedMs: Date.now() - t0 }); };
      const mo = new MutationObserver(() => { if (!pending) { pending = true; setTimeout(check, 40); } });
      mo.observe(document.documentElement, { subtree: true, childList: true, characterData: true, attributes: true });
      const iv = setInterval(check, 300);
      const to = setTimeout(() => done({ found: false, timedOut: true }), timeoutMs);
    });
  }

  window.__mcp = {
    snapshot, find, pageText, click, target, fill, scroll, pressKey, waitFor, focus, hoverSynth, keyFx: ({ label }) => { keyFx(label); return true; },
    fxClick: ({ x, y, dbl, label }) => { fxClick(x, y, label || (dbl ? 'double-click' : 'click'), null, dbl); return true; },
  };
})();
