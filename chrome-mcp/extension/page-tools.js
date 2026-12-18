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

  // ---------- visual feedback (Option B: Electric Cyan Studio + Circle Pulse) ----------
  const COLOR = '#4C8DFF';
  const COLOR_ALT = '#38BDF8';
  let presence = false, pillEl = null, host = null, glowEl = null, hudEl = null, hudText = null, cursor = null, hideTimer = 0, lx = null, ly = null;

  function ensureHost() {
    if (host && host.isConnected) return;
    host = document.createElement('div');
    host.id = '__mcp_fx';
    host.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:2147483647;contain:layout style;transition:opacity .35s ease;opacity:1;';
    glowEl = document.createElement('div');
    glowEl.style.cssText = 'position:absolute;inset:0;pointer-events:none;background:radial-gradient(320px 240px at 100% 0%,rgba(76,141,255,.26),transparent 70%),radial-gradient(340px 260px at 0% 100%,rgba(56,189,248,.20),transparent 70%);box-shadow:inset 0 0 24px rgba(76,141,255,.16);';
    hudEl = document.createElement('div');
    hudEl.style.cssText = 'position:absolute;right:16px;bottom:16px;padding:8px 16px;border-radius:999px;background:rgba(15,20,18,.82);backdrop-filter:blur(16px);-webkit-backdrop-filter:blur(16px);color:#EDF2EE;font:700 12px/1 Menlo,ui-monospace,SFMono-Regular,Consolas,monospace;display:none;align-items:center;gap:8px;box-shadow:0 8px 24px rgba(0,0,0,.4);pointer-events:none;';
    const dot = document.createElement('span');
    dot.style.cssText = 'width:8px;height:8px;border-radius:999px;background:#4C8DFF;box-shadow:0 0 8px #4C8DFF;flex:none;';
    hudText = document.createElement('span');
    hudEl.append(dot, hudText);
    host.append(glowEl, hudEl);
    document.documentElement.appendChild(host);
    cursor = null;
  }
  function mk(css) {
    const d = document.createElement('div');
    d.style.cssText = css;
    host.appendChild(d);
    return d;
  }
  function scheduleHide() {
    clearTimeout(hideTimer);
    if (host) host.style.opacity = '1';
    hideTimer = setTimeout(() => {
      if (cursor) { cursor.style.transition = 'opacity .45s'; cursor.style.opacity = '0'; }
      if (hudEl) hudEl.style.display = 'none';
      if (host && !presence) host.style.opacity = '0';
    }, 2600);
  }
  function setHud(label) {
    if (!label) return;
    ensureHost();
    hudText.textContent = label;
    hudEl.style.display = 'flex';
    scheduleHide();
  }
  function moveCursor(x, y) {
    ensureHost();
    if (!cursor || !cursor.isConnected) {
      const NS = 'http://www.w3.org/2000/svg';
      cursor = mk('position:absolute;left:0;top:0;width:28px;height:28px;margin:-3px 0 0 -3px;filter:drop-shadow(0 0 8px rgba(76,141,255,.65)) drop-shadow(0 2px 4px rgba(0,0,0,.5));will-change:transform;');
      const svg = document.createElementNS(NS, 'svg');
      svg.setAttribute('width', '28'); svg.setAttribute('height', '28'); svg.setAttribute('viewBox', '0 0 24 24');
      const p = document.createElementNS(NS, 'path');
      p.setAttribute('d', 'M4 3L19 11.5L11.5 13.5L8.5 21L4 3Z');
      p.setAttribute('fill', COLOR); p.setAttribute('stroke', '#EDF2EE');
      p.setAttribute('stroke-width', '2'); p.setAttribute('stroke-linejoin', 'round');
      svg.appendChild(p); cursor.appendChild(svg);
      lx = null;
    }
    cursor.style.opacity = '1';
    const from = lx === null ? { x, y: Math.max(0, y - 40) } : { x: lx, y: ly };
    cursor.animate(
      [{ transform: `translate(${from.x}px,${from.y}px)` }, { transform: `translate(${x}px,${y}px)` }],
      { duration: 180, easing: 'cubic-bezier(.22,1,.36,1)', fill: 'forwards' }
    );
    lx = x; ly = y;
    scheduleHide();
  }
  function ripple(x, y, delay = 0) {
    for (let i = 0; i < 2; i++) {
      const r = mk(`position:absolute;left:${x - 16}px;top:${y - 16}px;width:32px;height:32px;border-radius:50%;border:2px solid ${i === 0 ? COLOR : COLOR_ALT};box-sizing:border-box;`);
      const a = r.animate(
        [{ transform: 'scale(.35)', opacity: 0.95 }, { transform: 'scale(2.9)', opacity: 0 }],
        { duration: 600, delay: delay + i * 130, easing: 'ease-out', fill: 'both' }
      );
      a.onfinish = () => r.remove();
    }
    const dot = mk(`position:absolute;left:${x - 8}px;top:${y - 8}px;width:16px;height:16px;border-radius:50%;background:${COLOR_ALT};`);
    const a = dot.animate([{ transform: 'scale(1)', opacity: 0.7 }, { transform: 'scale(0)', opacity: 0 }],
      { duration: 340, delay, easing: 'ease-out', fill: 'both' });
    a.onfinish = () => dot.remove();
  }
  function setPresence(on) {
    presence = !!on;
    if (presence) {
      ensureHost();
      host.style.opacity = '1';
      glowEl.style.animation = '';
      if (!pillEl || !pillEl.isConnected) {
        pillEl = document.createElement('div');
        pillEl.style.cssText = 'position:absolute;left:50%;bottom:16px;transform:translateX(-50%);padding:8px 16px;border-radius:999px;background:rgba(15,20,18,.86);backdrop-filter:blur(16px);-webkit-backdrop-filter:blur(16px);color:#EDF2EE;font:600 12px/1 -apple-system,system-ui,sans-serif;display:flex;align-items:center;gap:8px;box-shadow:0 8px 24px rgba(0,0,0,.4);pointer-events:none;white-space:nowrap;';
        const d = document.createElement('img');
        d.src = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAADAAAAAwCAYAAABXAvmHAAAABGdBTUEAALGPC/xhBQAAACBjSFJNAAB6JgAAgIQAAPoAAACA6AAAdTAAAOpgAAA6mAAAF3CculE8AAAAeGVYSWZNTQAqAAAACAAEARoABQAAAAEAAAA+ARsABQAAAAEAAABGASgAAwAAAAEAAgAAh2kABAAAAAEAAABOAAAAAAAAAEgAAAABAAAASAAAAAEAA6ABAAMAAAABAAEAAKACAAQAAAABAAAAMKADAAQAAAABAAAAMAAAAADouFg7AAAACXBIWXMAAAsTAAALEwEAmpwYAAAHUUlEQVRoBe1YW4xdVRn+12Xvfa4zUzvQYky1dh7QwXkAFbzFARoTpGKKIdWKiRp5IbbGaC9DfWh8QGFUEjSCtWrCxRhLvPAAWh4kTcAUKGWIjSIiVRvEts7Qc9ln770uv9+aatKQdOacM0d44Oxkzdln1tprf9//f/9lHaLhNbTA0AJDCwwt8Ea2gPh/kD9178SlpUxcL+f1JC1EUp2Jnyua4lcj9z35+KDfN1AC/DvSx9OLv15O6cuVVJfo34rUQkRRQ5N7RVrfkfsq7L4qDvy+MygiclAbhX2O+Mu+Y8u1mQWqlF4qSnTKl+g0JxgRpUrrUhzd3DbRfp6e1oN678A2evjQ9I2p4G3NBpH0giIhKcZItKSSZnJhFExjsd7aGLVPgcAdgyAxEAn94vDm1bbIn5ZWrnNNSSqVFLUAvCmo0iIqNz1VW47KqaNq5inK3Tx3istW/ebR4yslMRAPnLb0hSgeXdduA47XJFlTTCAgBFUlU005MpElqwtyytB47N/kWG7D6q+slMCKPXDP3Geqp87wM9YnE1k7Ip8DegeBm2oqpYJqqad629JIamikk1O9k9FoXlCc5ScVtd+19pcHT66ExIo98PeW3uh1eaLZjKmwJXIY5GLSCNwSvIC4oA6sXugcHsgQCx3yNqXxpHShzZOPA/wPX1cCbVfbUogqNUwgUCVryyBQIgUSCUvqwMeZNGRUINAhG7XJITtpmWNNawsT7ccSfPR3rUhCM4dnVjdbfCw1tTVpp0p5DgJFlTgvkyxiigtNZWSeem5ptMhpLE9pVd7GaNEq08b/W23Jbuo9P73jr/3BJ1qRhOYb0QeNqKxpZhXKijrlpkYOg+EFAQ/kCGYDZE5aBC8COIJ8uIpRISeapHStqrLWVVjy+hBoF7VrjB6jNopWYeqLw9kKsQMBH5NCRnIQhxeeGDJixAD7MnkqgxRk5HOKOPkoCOzv1wN9S2jbQ3cmJ0z0TOHGLu6kVTJFDfKBBwKB4AEfkXSKtBNU8oDsLFVdQSMuw0hpzEJKrkM10/jnasOTm+769EI/JPqW0N9M5Z2FqUzkeQ3g6/8FD/0veiCG2SNYWy1iykOMSof7hIRIcI95mZAHEWSwizpR692YfOQ1JZBm9WkvV+kiT9AiBMvXkB6DfBIAjxYLGnSD/CIAmkhAOAKxIATmwgAJVglFiklmr1zdL4G+m7lOXt+YZ3Uy0L6zdYCH9ZE+QwolDyujDjDqMVNEDrnCAnQB62fQfqrK1NI1akZ1mg+fydiVN9zw87Pu6tENfUno/ff89sKiSN5LCEg2QfPB8gE4ADMqMSwbLraLDiACNDgCNcKjzbAkpSTBAa8GQUuVSF6y4dL3racD9JfFB3v40xeBTla9QqqRcS4AFOCD1RngBbIL9OHZ8oPe+V9roZ4X3uKrWA9W17IQn3AqjgsfpAQSgRmGiqoVY9ofxpfXhoB3FaS+UVgYIKD50DoICSJenIS4b3p6t3jwVUYMJ7H7L7+Nr7RMPxZav61AdhJoNfAgKYmMJcy1WPOjVz237Nee0+jU7FzVl5I5SfUNoohgb2QWLgVrNtnzpqO7o0NLvfXyWZ7C0eBgJGmNZo8o8VSSOD9wcTpmN3nvjjqM0P3VcxDbcukKErW3s4H6IJuQLkXIKF7sWg58gHV4h3iWmb6I8PAGgVHACxmyrI3K4x0VX9U99LMreybANtmCJlkE2QTwUqOyGnfw6BG5r9uXP75LPIC69jOOBCE+qMDI8XDO6pPd7vG/dT0RmLjz+QsEx9eFtwn0OYQUyTiqM/nddECEStX1hSL9NWNo3qFIBBI5miZD4uprbucNXW+ChT0RSGxli1Ija9DIQPvIHjpUW79vbiY+2stLw9ondogXnadvh2KNwKbCwwxa1hzZz/ayV9cEQvASxzcLi+yBHC5CK2DcCev1N3p54blroaDv2oKOeQVFggQOaih46vMfupUvOHfdUvddE3B00eeUqr0jmCvI52wepz1/2CP+tdQLlpp7bJdowgs7saV3yGMWLLwWbxbSb1/quXPnuiIw+c2X1kmR7EHRPCudCFnHuAeOZuq+czfr5/6pW8RDbOgH6DzQciCgEQvwyPbpWb6km/2WJTC9l1FQq99TqrpWgIDED27e+OeMVttoLxr9AVyyRrshpSeQE+AFEBBixHi++yOzOP0scy1NgFmcrjS+pXX1Y4w0IVVo1vhlZvepYzvFy8vs3fX04e2igcZ1q7X0wiKJ4AUtPtBw/u7JvWiulriWJDA1m87oqP4lLiz6FVRb7/8BpW7uJ+ssgWFx6shO8YJzdB2C4Y8ozzhj4N+RvLGW0K3oEM/bMZx3YvL21lrl5Ys6KUMz6CaNO+S9umnuFvHn5cCsZH7qNn5L5OkuqWmTQIr1GRdCi7c+eR6Pn7cbLaWNhi2Nfx9ZZz07fmQhUz85vldkKwHXzbPP7hInEHebzwjaCvwbcQz6E37MmO/m2eGaoQWGFhhaYGiBN54F/gOPzj0TGGZwrAAAAABJRU5ErkJggg==';
        d.style.cssText = 'width:18px;height:18px;flex:none;';
        d.animate([{ opacity: 0.55 }, { opacity: 1 }, { opacity: 0.55 }], { duration: 1400, iterations: Infinity });
        const t = document.createElement('span');
        t.textContent = 'Antigravity is working in this tab';
        pillEl.append(d, t);
        host.appendChild(pillEl);
      }
      pillEl.style.display = 'flex';
      if (!glowEl.__pulse) {
        glowEl.__pulse = glowEl.animate([{ opacity: 0.55 }, { opacity: 1 }, { opacity: 0.55 }], { duration: 2400, iterations: Infinity, easing: 'ease-in-out' });
      }
    } else if (host) {
      host.style.opacity = '0';
      if (pillEl) pillEl.style.display = 'none';
    }
    return true;
  }
  function chip(x, y, label) {
    setHud(label);
  }
  function ring(r) {
    if (!r) return;
    const b = mk(`position:absolute;left:${r.left - 2}px;top:${r.top - 2}px;width:${r.width + 4}px;height:${r.height + 4}px;border:2px solid ${COLOR};border-radius:8px;box-sizing:border-box;box-shadow:0 0 0 4px rgba(76,141,255,.22);`);
    const a = b.animate([{ opacity: 1 }, { opacity: 1, offset: 0.6 }, { opacity: 0 }], { duration: 900, fill: 'both' });
    a.onfinish = () => b.remove();
  }
  function fxClick(x, y, label, rect, dbl) {
    try {
      ensureHost();
      ring(rect);
      ripple(x, y, 90);
      if (dbl) ripple(x, y, 270);
      setHud(label || (dbl ? 'double-clicking' : 'clicking'));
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

  function scrollableBox(el) {
    let cur = el;
    while (cur && cur !== document.documentElement && cur !== document.body) {
      const cs = getComputedStyle(cur);
      const oy = cs.overflowY, ox = cs.overflowX;
      if ((/(auto|scroll|overlay)/.test(oy) && cur.scrollHeight > cur.clientHeight + 1) ||
          (/(auto|scroll|overlay)/.test(ox) && cur.scrollWidth > cur.clientWidth + 1)) {
        return cur;
      }
      cur = cur.parentElement;
    }
    return document.scrollingElement || document.documentElement;
  }

  function scroll({ uid, selector, direction, amount }) {
    if ((uid || selector) && !direction && amount === undefined) {
      const el = resolve({ uid, selector });
      el.scrollIntoView({ block: 'center', behavior: 'instant' });
      const de = document.scrollingElement || document.documentElement;
      return { scrollY: Math.round(de.scrollTop), maxScrollY: Math.round(de.scrollHeight - innerHeight) };
    }
    const targetEl = (uid || selector) ? scrollableBox(resolve({ uid, selector })) : (document.scrollingElement || document.documentElement);
    const dir = direction || 'down';
    const isRoot = targetEl === document.documentElement || targetEl === document.body;
    const viewH = isRoot ? innerHeight : targetEl.clientHeight;
    const viewW = isRoot ? innerWidth : targetEl.clientWidth;
    const step = amount || Math.round((dir === 'left' || dir === 'right' ? viewW : viewH) * 0.8);
    if (dir === 'top') targetEl.scrollTo({ top: 0, behavior: 'instant' });
    else if (dir === 'bottom') targetEl.scrollTo({ top: targetEl.scrollHeight, behavior: 'instant' });
    else if (dir === 'up') targetEl.scrollBy({ top: -step, behavior: 'instant' });
    else if (dir === 'left') targetEl.scrollBy({ left: -step, behavior: 'instant' });
    else if (dir === 'right') targetEl.scrollBy({ left: step, behavior: 'instant' });
    else targetEl.scrollBy({ top: step, behavior: 'instant' });
    return {
      scrollY: Math.round(targetEl.scrollTop),
      scrollX: Math.round(targetEl.scrollLeft),
      maxScrollY: Math.max(0, Math.round(targetEl.scrollHeight - viewH)),
      maxScrollX: Math.max(0, Math.round(targetEl.scrollWidth - viewW)),
    };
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

  function waitFor({ text, selector, state = 'visible', timeoutMs = 10000 }) {
    return new Promise((resolveP) => {
      const isPresent = () => {
        const hasText = !text || (document.body?.innerText || '').includes(text);
        let hasSel = true;
        if (selector) {
          const el = deepQuery(selector);
          hasSel = !!el && (state === 'visible' ? isVisible(el) : isVisible(el));
        }
        return text && selector ? (hasText && hasSel) : (text ? hasText : hasSel);
      };
      const ok = () => (state === 'hidden' ? !isPresent() : isPresent());
      const t0 = Date.now();
      if (ok()) return resolveP({ found: true, state, waitedMs: 0 });
      let pending = false;
      const done = (v) => { mo.disconnect(); clearInterval(iv); clearTimeout(to); resolveP(v); };
      const check = () => { pending = false; if (ok()) done({ found: true, state, waitedMs: Date.now() - t0 }); };
      const mo = new MutationObserver(() => { if (!pending) { pending = true; setTimeout(check, 40); } });
      mo.observe(document.documentElement, { subtree: true, childList: true, characterData: true, attributes: true });
      const iv = setInterval(check, 300);
      const to = setTimeout(() => done({ found: false, state, timedOut: true }), timeoutMs);
    });
  }

  let domSeq = 0;
  try {
    const seqObs = new MutationObserver((list) => {
      for (const m of list) {
        const t = m.target;
        if (t && (t.id === '__mcp_fx' || t.id === '__mcp_grid' || t.closest?.('#__mcp_fx,#__mcp_grid'))) continue;
        domSeq++;
        break;
      }
    });
    const startSeq = () => {
      if (document.documentElement) seqObs.observe(document.documentElement, { subtree: true, childList: true, characterData: true, attributes: true });
    };
    if (document.documentElement) startSeq();
    else addEventListener('DOMContentLoaded', startSeq, { once: true });
  } catch {}

  function getState() {
    const ae = document.activeElement;
    return {
      title: document.title,
      url: location.href,
      domSeq,
      scrollX: Math.round(scrollX),
      scrollY: Math.round(scrollY),
      innerWidth,
      innerHeight,
      dpr: window.devicePixelRatio || 1,
      focused: ae && ae !== document.body ? (ae.getAttribute('data-mcp-uid') || ae.localName) : null,
    };
  }

  function rectOf({ uid, selector }) {
    const el = resolve({ uid, selector });
    const r = topRect(el);
    return { x: Math.max(0, r.left), y: Math.max(0, r.top), width: Math.max(1, r.width), height: Math.max(1, r.height) };
  }

  function showGrid({ step = 100 } = {}) {
    hideGrid();
    const s = Math.max(40, Number(step) || 100);
    const g = document.createElement('div');
    g.id = '__mcp_grid';
    g.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:2147483646;';
    const NS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('width', String(innerWidth));
    svg.setAttribute('height', String(innerHeight));
    svg.style.cssText = 'display:block;width:100%;height:100%;';
    const addLine = (x1, y1, x2, y2) => {
      const l = document.createElementNS(NS, 'line');
      l.setAttribute('x1', x1); l.setAttribute('y1', y1); l.setAttribute('x2', x2); l.setAttribute('y2', y2);
      l.setAttribute('stroke', 'rgba(76,141,255,0.42)'); l.setAttribute('stroke-width', '1');
      svg.appendChild(l);
    };
    const addLabel = (x, y, txt) => {
      const r = document.createElementNS(NS, 'rect');
      r.setAttribute('x', x); r.setAttribute('y', y); r.setAttribute('width', txt.length * 6.5 + 8); r.setAttribute('height', 15);
      r.setAttribute('rx', '4'); r.setAttribute('fill', 'rgba(15,20,18,0.85)');
      const t = document.createElementNS(NS, 'text');
      t.setAttribute('x', x + 4); t.setAttribute('y', y + 11);
      t.setAttribute('fill', '#EDF2EE'); t.setAttribute('font-family', 'Menlo,monospace'); t.setAttribute('font-size', '10');
      t.textContent = txt;
      svg.append(r, t);
    };
    for (let x = s; x < innerWidth; x += s) {
      addLine(x, 0, x, innerHeight);
      addLabel(x + 2, 4, String(x));
    }
    for (let y = s; y < innerHeight; y += s) {
      addLine(0, y, innerWidth, y);
      addLabel(4, y + 2, String(y));
    }
    g.appendChild(svg);
    document.documentElement.appendChild(g);
    return true;
  }

  function hideGrid() {
    document.getElementById('__mcp_grid')?.remove();
    return true;
  }

  function setOverlayVisible(visible) {
    const fx = document.getElementById('__mcp_fx');
    if (fx) fx.style.visibility = visible ? 'visible' : 'hidden';
    return true;
  }

  function waitForSettled({ quietMs = 400, timeoutMs = 8000 } = {}) {
    return new Promise((resolveP) => {
      const t0 = Date.now();
      let lastChange = Date.now();
      let lastSeq = domSeq;
      const check = () => {
        const now = Date.now();
        const inFlight = Number(document.documentElement?.dataset?.mcpInflight || 0);
        if (domSeq !== lastSeq || inFlight > 0) {
          lastSeq = domSeq;
          lastChange = now;
        }
        if (now - lastChange >= quietMs) {
          clearInterval(iv); clearTimeout(to);
          resolveP({ settled: true, waitedMs: now - t0, inFlight });
        }
      };
      const iv = setInterval(check, 60);
      const to = setTimeout(() => {
        clearInterval(iv);
        resolveP({ settled: false, timedOut: true, waitedMs: Date.now() - t0, inFlight: Number(document.documentElement?.dataset?.mcpInflight || 0) });
      }, timeoutMs);
    });
  }

  async function clipboard({ action = 'read', text = '' } = {}) {
    if (action === 'write') {
      try {
        await navigator.clipboard.writeText(String(text));
        return { action: 'write', length: String(text).length, ok: true };
      } catch {
        const ta = document.createElement('textarea');
        ta.value = String(text);
        ta.style.cssText = 'position:fixed;left:-9999px;top:-9999px;opacity:0;';
        document.body.appendChild(ta);
        ta.select();
        const ok = document.execCommand('copy');
        ta.remove();
        if (!ok) throw new Error('Clipboard write blocked');
        return { action: 'write', length: String(text).length, ok: true, fallback: 'execCommand' };
      }
    }
    try {
      const content = await navigator.clipboard.readText();
      return { action: 'read', text: content };
    } catch (e) {
      throw new Error('Clipboard read blocked: ' + (e?.message || e));
    }
  }

  window.__mcp = {
    snapshot, find, pageText, click, target, fill, scroll, pressKey, waitFor, focus, hoverSynth,
    getState, rectOf, showGrid, hideGrid, setOverlayVisible, waitForSettled, clipboard,
    setPresence: ({ on }) => setPresence(on),
    setHud: ({ label }) => { setHud(label); return true; },
    keyFx: ({ label }) => { keyFx(label); return true; },
    fxClick: ({ x, y, dbl, label }) => { fxClick(x, y, label || (dbl ? 'double-click' : 'click'), null, dbl); return true; },
  };
})();
