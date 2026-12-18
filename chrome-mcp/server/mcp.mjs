import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import readline from 'node:readline';

const PORT = Number(process.env.CHROME_MCP_PORT || 9229);
const HOST = '127.0.0.1';
const TOKEN_PATH = path.join(os.homedir(), '.gemini', 'chrome-mcp-token');
const BRIDGE_PATH = path.resolve(path.dirname(new URL(import.meta.url).pathname), 'bridge.mjs');

function readToken() {
  return fs.readFileSync(TOKEN_PATH, 'utf8').trim();
}

function checkHealth() {
  return new Promise((resolve) => {
    const req = http.get(`http://${HOST}:${PORT}/health`, { timeout: 600 }, (res) => {
      let data = '';
      res.on('data', (c) => (data += c));
      res.on('end', () => {
        try {
          resolve(JSON.parse(data));
        } catch {
          resolve(null);
        }
      });
    });
    req.on('error', () => resolve(null));
    req.on('timeout', () => {
      req.destroy();
      resolve(null);
    });
  });
}

async function ensureBridge() {
  const h = await checkHealth();
  if (h?.ok) return;
  const child = spawn(process.execPath, [BRIDGE_PATH], {
    detached: true,
    stdio: 'ignore',
    env: process.env,
  });
  child.unref();
  for (let i = 0; i < 20; i++) {
    await new Promise((r) => setTimeout(r, 100));
    const ok = await checkHealth();
    if (ok?.ok) return;
  }
  throw new Error('Failed to start local Chrome MCP bridge on 127.0.0.1:' + PORT);
}

async function callBridge(method, params) {
  await ensureBridge();
  const token = readToken();
  const body = JSON.stringify({ method, params });
  return new Promise((resolve, reject) => {
    const req = http.request(
      {
        host: HOST,
        port: PORT,
        path: '/rpc',
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(body),
          Authorization: `Bearer ${token}`,
        },
        timeout: 35000,
      },
      (res) => {
        let data = '';
        res.on('data', (c) => (data += c));
        res.on('end', () => {
          try {
            const parsed = JSON.parse(data);
            if (!parsed.ok) reject(new Error(parsed.error || 'Bridge error'));
            else resolve(parsed.result);
          } catch (e) {
            reject(e);
          }
        });
      }
    );
    req.on('error', reject);
    req.on('timeout', () => {
      req.destroy();
      reject(new Error('Bridge request timed out'));
    });
    req.write(body);
    req.end();
  });
}

const TOOLS = [
  {
    name: 'list_pages',
    description: 'List open tabs in Chrome (id, title, url, active, windowId, groupId).',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
  },
  {
    name: 'select_page',
    description: 'Focus/activate a Chrome tab by pageId.',
    inputSchema: {
      type: 'object',
      properties: { pageId: { type: 'number', description: 'Tab ID from list_pages.' } },
      required: ['pageId'],
      additionalProperties: false,
    },
  },
  {
    name: 'new_page',
    description: 'Open a background tab at url; optionally activate it or reuse a tab group.',
    inputSchema: {
      type: 'object',
      properties: {
        url: { type: 'string', description: 'URL to open.' },
        wait: { type: 'boolean', description: 'Wait for the page to finish loading (default true). false returns immediately.' },
        groupId: { type: 'number', description: 'Optional tab group ID to add the tab into.' },
        active: { type: 'boolean', description: 'Activate the tab only when explicitly requested (default false).' },
      },
      required: ['url'],
      additionalProperties: false,
    },
  },
  {
    name: 'close_page',
    description: 'Close a Chrome tab by pageId.',
    inputSchema: {
      type: 'object',
      properties: { pageId: { type: 'number', description: 'Tab ID to close.' } },
      required: ['pageId'],
      additionalProperties: false,
    },
  },
  {
    name: 'list_groups',
    description: 'List open Chrome tab groups (groupId, title, color, collapsed, windowId, tabIds).',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
  },
  {
    name: 'group_tabs',
    description: 'Group tabs into a new or existing Chrome tab group and optionally set title, color, or collapsed state.',
    inputSchema: {
      type: 'object',
      properties: {
        tabIds: { type: 'array', items: { type: 'number' }, description: 'Tab IDs from list_pages.' },
        groupId: { type: 'number', description: 'Optional existing groupId; omit to create a new group.' },
        title: { type: 'string', description: 'Optional group title.' },
        color: {
          type: 'string',
          enum: ['grey', 'blue', 'red', 'yellow', 'green', 'pink', 'purple', 'cyan', 'orange'],
          description: 'Optional group color.',
        },
        collapsed: { type: 'boolean', description: 'Optional collapsed state.' },
      },
      required: ['tabIds'],
      additionalProperties: false,
    },
  },
  {
    name: 'update_group',
    description: 'Update an open Chrome tab group title, color, or collapsed state.',
    inputSchema: {
      type: 'object',
      properties: {
        groupId: { type: 'number', description: 'Group ID from list_groups.' },
        title: { type: 'string', description: 'New group title.' },
        color: {
          type: 'string',
          enum: ['grey', 'blue', 'red', 'yellow', 'green', 'pink', 'purple', 'cyan', 'orange'],
          description: 'New group color.',
        },
        collapsed: { type: 'boolean', description: 'Collapse or expand the group.' },
      },
      required: ['groupId'],
      additionalProperties: false,
    },
  },
  {
    name: 'ungroup_tabs',
    description: 'Remove tabs from their Chrome tab group without closing them.',
    inputSchema: {
      type: 'object',
      properties: {
        tabIds: { type: 'array', items: { type: 'number' }, description: 'Tab IDs to ungroup.' },
      },
      required: ['tabIds'],
      additionalProperties: false,
    },
  },
  {
    name: 'close_group',
    description: 'Close all tabs in an open Chrome tab group.',
    inputSchema: {
      type: 'object',
      properties: {
        groupId: { type: 'number', description: 'Group ID from list_groups.' },
      },
      required: ['groupId'],
      additionalProperties: false,
    },
  },
  {
    name: 'navigate_page',
    description: 'Navigate a tab to a URL, or go back, forward, or reload.',
    inputSchema: {
      type: 'object',
      properties: {
        pageId: { type: 'number', description: 'Tab ID.' },
        type: { type: 'string', enum: ['url', 'back', 'forward', 'reload'], default: 'url' },
        url: { type: 'string', description: 'Target URL when type is url.' },
        wait: { type: 'boolean', description: 'Wait for the page to finish loading (default true). false returns immediately.' },
      },
      required: ['pageId'],
      additionalProperties: false,
    },
  },
  {
    name: 'list_frames',
    description: 'List all frames (including cross-origin iframes) in a tab with their frameId, parentFrameId, and url.',
    inputSchema: {
      type: 'object',
      properties: {
        pageId: { type: 'number', description: 'Tab ID.' },
      },
      required: ['pageId'],
      additionalProperties: false,
    },
  },
  {
    name: 'take_snapshot',
    description: 'Read the page as a structured tree: headings, landmarks, visible text, images, iframes and shadow DOM, plus interactive elements with stable refs (e12), roles, names, values and states (disabled, checked, focused, offscreen). Use refs with click/fill. mode "interactive" returns only controls and headings (smaller, faster).',
    inputSchema: {
      type: 'object',
      properties: {
        pageId: { type: 'number', description: 'Tab ID.' },
        frameId: { type: 'number', description: 'Optional iframe frameId from list_frames.' },
        selector: { type: 'string', description: 'Optional CSS selector to scope the snapshot.' },
        mode: { type: 'string', enum: ['full', 'interactive'], description: 'full (default) includes page text; interactive lists only controls and headings.' },
        maxItems: { type: 'number', description: 'Max nodes (default 1200).' },
      },
      required: ['pageId'],
      additionalProperties: false,
    },
  },
  {
    name: 'get_page_text',
    description: 'Return the readable text of the page (prefers main/article), like reading mode. Best for articles, docs, transcripts and long content.',
    inputSchema: {
      type: 'object',
      properties: {
        pageId: { type: 'number', description: 'Tab ID.' },
        frameId: { type: 'number', description: 'Optional iframe frameId from list_frames.' },
        selector: { type: 'string', description: 'Optional CSS selector to read only that element.' },
        maxChars: { type: 'number', description: 'Max characters (default 30000).' },
      },
      required: ['pageId'],
      additionalProperties: false,
    },
  },
  {
    name: 'find',
    description: 'Find elements or text on the page by a case-insensitive query over role, name, value, href and text. Returns refs you can click or fill.',
    inputSchema: {
      type: 'object',
      properties: {
        pageId: { type: 'number', description: 'Tab ID.' },
        frameId: { type: 'number', description: 'Optional iframe frameId from list_frames.' },
        query: { type: 'string', description: 'Text to look for, e.g. "submit" or "email".' },
        limit: { type: 'number', description: 'Max results (default 20).' },
      },
      required: ['pageId', 'query'],
      additionalProperties: false,
    },
  },
  {
    name: 'scroll',
    description: 'Scroll the page or a target scrollable container (direction up/down/top/bottom/left/right, optional amount in px), or scroll a ref/selector into view when direction is omitted.',
    inputSchema: {
      type: 'object',
      properties: {
        pageId: { type: 'number', description: 'Tab ID.' },
        frameId: { type: 'number', description: 'Optional iframe frameId from list_frames.' },
        direction: { type: 'string', enum: ['up', 'down', 'top', 'bottom', 'left', 'right'] },
        amount: { type: 'number', description: 'Pixels (default 80% of the viewport/container).' },
        uid: { type: 'string', description: 'Ref to scroll into view (or container to scroll inside when direction/amount is set).' },
        selector: { type: 'string', description: 'CSS selector to scroll into view (or container to scroll inside when direction/amount is set).' },
      },
      required: ['pageId'],
      additionalProperties: false,
    },
  },
  {
    name: 'click',
    description: 'Click an element by ref or CSS selector, with a visible cyan cursor and circular pulse on the page. Fires full pointer/mouse events. Set trusted for canvas editors; requires background visual control permission.',
    inputSchema: {
      type: 'object',
      properties: {
        pageId: { type: 'number', description: 'Tab ID.' },
        frameId: { type: 'number', description: 'Optional iframe frameId from list_frames.' },
        uid: { type: 'string', description: 'Element uid from take_snapshot.' },
        selector: { type: 'string', description: 'CSS selector fallback if uid not used.' },
        dblClick: { type: 'boolean', description: 'Double-click if true.' },
        button: { type: 'string', enum: ['left', 'right', 'middle'], description: 'Mouse button (default left).' },
        modifiers: { type: ['string', 'array'], description: 'Optional modifier keys (e.g. "Shift", "Meta+Shift", ["Alt"]).' },
        trusted: { type: 'boolean', description: 'Use background trusted input instead of a DOM click.' },
        returnState: { type: 'boolean', description: 'Return { title, url, domChanged, focused } after action.' },
        after: { type: 'string', enum: ['state', 'snapshot', 'screenshot'], description: 'Optional post-action state/snapshot/screenshot.' },
      },
      required: ['pageId'],
      additionalProperties: false,
    },
  },
  {
    name: 'click_at',
    description: 'Click viewport coordinates in a background tab using trusted input; requires background visual control permission.',
    inputSchema: {
      type: 'object', properties: {
        pageId: { type: 'number', description: 'Tab ID.' },
        x: { type: 'number', description: 'Viewport x in CSS pixels.' },
        y: { type: 'number', description: 'Viewport y in CSS pixels.' },
        dblClick: { type: 'boolean', description: 'Double-click if true.' },
        button: { type: 'string', enum: ['left', 'right', 'middle'], description: 'Mouse button (default left).' },
        modifiers: { type: ['string', 'array'], description: 'Optional modifier keys (e.g. "Shift", "Meta").' },
        returnState: { type: 'boolean', description: 'Return { title, url, domChanged, focused } after action.' },
        after: { type: 'string', enum: ['state', 'snapshot', 'screenshot'], description: 'Optional post-action state/snapshot/screenshot.' },
      }, required: ['pageId', 'x', 'y'], additionalProperties: false,
    },
  },
  {
    name: 'drag',
    description: 'Drag between viewport coordinates or element refs/selectors in a background tab using trusted input.',
    inputSchema: {
      type: 'object', properties: {
        pageId: { type: 'number', description: 'Tab ID.' },
        x: { type: 'number', description: 'Starting x in CSS pixels.' },
        y: { type: 'number', description: 'Starting y in CSS pixels.' },
        toX: { type: 'number', description: 'Ending x in CSS pixels.' },
        toY: { type: 'number', description: 'Ending y in CSS pixels.' },
        fromUid: { type: 'string', description: 'Optional start element uid.' },
        fromSelector: { type: 'string', description: 'Optional start CSS selector.' },
        toUid: { type: 'string', description: 'Optional drop target element uid.' },
        toSelector: { type: 'string', description: 'Optional drop target CSS selector.' },
        steps: { type: 'number', description: 'Intermediate mouseMoved steps (default 8).' },
        modifiers: { type: ['string', 'array'], description: 'Optional modifier keys (e.g. "Alt" to duplicate, "Shift" to snap).' },
        holdMs: { type: 'number', description: 'Optional pause in ms before mouseReleased.' },
        returnState: { type: 'boolean', description: 'Return { title, url, domChanged, focused } after action.' },
        after: { type: 'string', enum: ['state', 'snapshot', 'screenshot'], description: 'Optional post-action state/snapshot/screenshot.' },
      }, required: ['pageId'], additionalProperties: false,
    },
  },
  {
    name: 'fill',
    description: 'Focus, clear, and type text into an input, textarea, contenteditable (real input events) or choose an option in a select. Highlights the field.',
    inputSchema: {
      type: 'object',
      properties: {
        pageId: { type: 'number', description: 'Tab ID.' },
        uid: { type: 'string', description: 'Element uid from take_snapshot.' },
        selector: { type: 'string', description: 'CSS selector fallback if uid not used.' },
        value: { type: 'string', description: 'Text to enter.' },
        returnState: { type: 'boolean', description: 'Return { title, url, domChanged, focused } after action.' },
        after: { type: 'string', enum: ['state', 'snapshot', 'screenshot'], description: 'Optional post-action state/snapshot/screenshot.' },
      },
      required: ['pageId', 'value'],
      additionalProperties: false,
    },
  },
  {
    name: 'type_text',
    description: 'Type text using trusted CDP Input.insertText (works in canvas editors like Canva and rich text boxes).',
    inputSchema: {
      type: 'object',
      properties: {
        pageId: { type: 'number', description: 'Tab ID.' },
        text: { type: 'string', description: 'Text to type.' },
        uid: { type: 'string', description: 'Optional element uid to click/focus first.' },
        selector: { type: 'string', description: 'Optional CSS selector to click/focus first.' },
        clear: { type: 'boolean', description: 'Select all and backspace before typing.' },
        delayMs: { type: 'number', description: 'Optional per-character delay in ms.' },
        pressEnter: { type: 'boolean', description: 'Press Enter after typing.' },
        returnState: { type: 'boolean', description: 'Return { title, url, domChanged, focused } after action.' },
        after: { type: 'string', enum: ['state', 'snapshot', 'screenshot'], description: 'Optional post-action state/snapshot/screenshot.' },
      },
      required: ['pageId', 'text'],
      additionalProperties: false,
    },
  },
  {
    name: 'wheel',
    description: 'Dispatch a trusted mouseWheel scroll or pinch/zoom (with ctrlKey/metaKey) at coordinates or element ref.',
    inputSchema: {
      type: 'object',
      properties: {
        pageId: { type: 'number', description: 'Tab ID.' },
        x: { type: 'number', description: 'Viewport x in CSS pixels.' },
        y: { type: 'number', description: 'Viewport y in CSS pixels.' },
        uid: { type: 'string', description: 'Optional element uid.' },
        selector: { type: 'string', description: 'Optional CSS selector.' },
        deltaX: { type: 'number', description: 'Horizontal wheel delta.' },
        deltaY: { type: 'number', description: 'Vertical wheel delta (negative = up / zoom in with ctrlKey).' },
        ctrlKey: { type: 'boolean', description: 'Hold Ctrl (for canvas zoom).' },
        metaKey: { type: 'boolean', description: 'Hold Cmd/Meta.' },
        returnState: { type: 'boolean', description: 'Return { title, url, domChanged, focused } after action.' },
      },
      required: ['pageId'],
      additionalProperties: false,
    },
  },
  {
    name: 'press_key',
    description: 'Press a key or combo on the focused (or ref) element. Plain keys: Enter, Escape, Tab, ArrowDown. Combos use real trusted input: Control+A, Meta+Shift+K, Alt+ArrowLeft, Control+Enter (Ctrl/Cmd/Alt/Shift, Meta = Cmd). Select-all, copy, paste, undo work.',
    inputSchema: {
      type: 'object',
      properties: {
        pageId: { type: 'number', description: 'Tab ID.' },
        key: { type: 'string', description: 'Key or combo, e.g. Enter, Escape, Control+A, Meta+Shift+Z.' },
        trusted: { type: 'boolean', description: 'Force trusted (debugger) input even for a plain key.' },
        uid: { type: 'string', description: 'Optional element uid.' },
        returnState: { type: 'boolean', description: 'Return { title, url, domChanged, focused } after action.' },
        after: { type: 'string', enum: ['state', 'snapshot', 'screenshot'], description: 'Optional post-action state/snapshot/screenshot.' },
      },
      required: ['pageId', 'key'],
      additionalProperties: false,
    },
  },
  {
    name: 'hover',
    description: 'Move the mouse over an element (ref/selector) or coordinates with trusted input so CSS :hover, tooltips and dropdown menus open. Shows a visible cursor.',
    inputSchema: {
      type: 'object',
      properties: {
        pageId: { type: 'number', description: 'Tab ID.' },
        uid: { type: 'string', description: 'Element ref from take_snapshot.' },
        selector: { type: 'string', description: 'CSS selector fallback.' },
        x: { type: 'number', description: 'Viewport x (when no ref).' },
        y: { type: 'number', description: 'Viewport y (when no ref).' },
      },
      required: ['pageId'],
      additionalProperties: false,
    },
  },
  {
    name: 'get_console',
    description: 'Read the page console (log/info/warn/error/debug, uncaught errors, failed resource loads, unhandled rejections) captured since page load.',
    inputSchema: {
      type: 'object',
      properties: {
        pageId: { type: 'number', description: 'Tab ID.' },
        level: { type: 'string', enum: ['all', 'error', 'warn', 'log', 'info', 'debug'], description: 'Filter by level (default all).' },
        limit: { type: 'number', description: 'Most recent N messages (default 50).' },
        clear: { type: 'boolean', description: 'Clear the buffer after reading.' },
      },
      required: ['pageId'],
      additionalProperties: false,
    },
  },
  {
    name: 'get_network',
    description: 'List network requests from the page: fetch/XHR with method, status and timing, plus resource loads (scripts, images, css). Use failedOnly to find 4xx/5xx/errors.',
    inputSchema: {
      type: 'object',
      properties: {
        pageId: { type: 'number', description: 'Tab ID.' },
        filter: { type: 'string', description: 'Only URLs containing this text.' },
        failedOnly: { type: 'boolean', description: 'Only status 0 or >= 400, or errors.' },
        limit: { type: 'number', description: 'Most recent N requests (default 50).' },
        clear: { type: 'boolean', description: 'Clear fetch/XHR buffer after reading.' },
      },
      required: ['pageId'],
      additionalProperties: false,
    },
  },
  {
    name: 'evaluate_script',
    description: 'Run a JavaScript function/expression in the page and return JSON-serializable output.',
    inputSchema: {
      type: 'object',
      properties: {
        pageId: { type: 'number', description: 'Tab ID.' },
        function: { type: 'string', description: 'JS function or expression string, e.g. "() => document.title".' },
      },
      required: ['pageId', 'function'],
      additionalProperties: false,
    },
  },
  {
    name: 'take_screenshot',
    description: 'Capture a background tab at 1:1 CSS-pixel coordinates (DPR-normalized) as PNG or scaled JPEG, optionally clipped to a region/element and with a coordinate grid overlay.',
    inputSchema: {
      type: 'object',
      properties: {
        pageId: { type: 'number', description: 'Tab ID.' },
        format: { type: 'string', enum: ['png', 'jpeg'], description: 'Image format (default png).' },
        quality: { type: 'number', description: 'JPEG quality 10..100 (default 80).' },
        uid: { type: 'string', description: 'Optional element uid to clip to.' },
        selector: { type: 'string', description: 'Optional CSS selector to clip to.' },
        clip: { type: 'object', description: 'Optional { x, y, width, height } in CSS pixels.' },
        scale: { type: 'number', description: 'Output scale factor (default 1 = CSS pixels).' },
        maxWidth: { type: 'number', description: 'Optional max width in pixels.' },
        grid: { type: ['boolean', 'number'], description: 'Overlay CSS-pixel coordinate grid (true = 100px, or step in px).' },
        hideOverlay: { type: 'boolean', description: 'Hide the in-page agent overlay during capture (default true).' },
      },
      required: ['pageId'],
      additionalProperties: false,
    },
  },
  {
    name: 'wait_for',
    description: 'Wait until text or a CSS selector appears (state="visible") or disappears (state="hidden") on the page.',
    inputSchema: {
      type: 'object',
      properties: {
        pageId: { type: 'number', description: 'Tab ID.' },
        frameId: { type: 'number', description: 'Optional iframe frameId from list_frames.' },
        text: { type: 'string', description: 'Text to wait for.' },
        selector: { type: 'string', description: 'CSS selector to wait for.' },
        state: { type: 'string', enum: ['visible', 'hidden'], description: 'visible (default) or hidden.' },
        timeoutMs: { type: 'number', description: 'Max wait in ms (default 10000).' },
      },
      required: ['pageId'],
      additionalProperties: false,
    },
  },
  {
    name: 'wait_for_settled',
    description: 'Wait until DOM mutations and in-flight fetch/XHR requests go quiet.',
    inputSchema: {
      type: 'object',
      properties: {
        pageId: { type: 'number', description: 'Tab ID.' },
        frameId: { type: 'number', description: 'Optional iframe frameId from list_frames.' },
        quietMs: { type: 'number', description: 'Required quiet window in ms (default 400).' },
        timeoutMs: { type: 'number', description: 'Max wait in ms (default 8000).' },
      },
      required: ['pageId'],
      additionalProperties: false,
    },
  },
  {
    name: 'handle_dialog',
    description: 'Configure non-blocking handling of alert/confirm/prompt dialogs on the page.',
    inputSchema: {
      type: 'object',
      properties: {
        pageId: { type: 'number', description: 'Tab ID.' },
        mode: { type: 'string', enum: ['native', 'auto'], description: 'auto = automatically accept/dismiss without blocking; native = browser default.' },
        action: { type: 'string', enum: ['accept', 'dismiss'], description: 'Action for the next dialog.' },
        promptText: { type: 'string', description: 'Text to return for the next prompt().' },
        clearHistory: { type: 'boolean', description: 'Clear recorded dialog history.' },
      },
      required: ['pageId'],
      additionalProperties: false,
    },
  },
  {
    name: 'clipboard',
    description: 'Read or write text in the page clipboard.',
    inputSchema: {
      type: 'object',
      properties: {
        pageId: { type: 'number', description: 'Tab ID.' },
        action: { type: 'string', enum: ['read', 'write'], description: 'read or write.' },
        text: { type: 'string', description: 'Text to copy when action is write.' },
      },
      required: ['pageId', 'action'],
      additionalProperties: false,
    },
  },
  {
    name: 'finish',
    description: 'Call this once when your browser task is completely done. It clears the on-page "working in this tab" overlay immediately and releases the Chrome debugger (its yellow bar). Do not call it between steps of a task.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
  },
  {
    name: 'run_steps',
    description: 'Batch multiple browser actions (click, click_at, type_text, fill, press_key, hover, drag, wheel, scroll, wait, wait_for, wait_for_settled, navigate, snapshot, screenshot) in one call.',
    inputSchema: {
      type: 'object',
      properties: {
        pageId: { type: 'number', description: 'Tab ID.' },
        steps: {
          type: 'array',
          description: 'Ordered list of step objects, each with an "action" field plus that action parameters.',
          items: { type: 'object' },
        },
        stopOnError: { type: 'boolean', description: 'Stop on first failed step (default true).' },
        returnState: { type: 'boolean', description: 'Return final page state (default true).' },
      },
      required: ['pageId', 'steps'],
      additionalProperties: false,
    },
  },
  {
    name: 'upload_file',
    description: 'Attach a local file to an <input type="file"> via DataTransfer, or intercept a native file-chooser dialog triggered by clicking clickUid/clickSelector.',
    inputSchema: {
      type: 'object',
      properties: {
        pageId: { type: 'number', description: 'Tab ID.' },
        frameId: { type: 'number', description: 'Optional iframe frameId from list_frames.' },
        filePath: { type: 'string', description: 'Absolute local file path to upload.' },
        uid: { type: 'string', description: 'Element uid of <input type="file"> from take_snapshot.' },
        selector: { type: 'string', description: 'Optional CSS selector (defaults to input[type="file"]).' },
        clickUid: { type: 'string', description: 'Button uid to click to trigger a native file chooser (intercepted via CDP).' },
        clickSelector: { type: 'string', description: 'Button CSS selector to click to trigger a native file chooser.' },
        intercept: { type: 'boolean', description: 'Intercept the next native file chooser dialog without clicking.' },
        timeoutMs: { type: 'number', description: 'Max wait in ms for file chooser interception (default 8000).' },
        mimeType: { type: 'string', description: 'Optional MIME type override.' },
      },
      required: ['pageId', 'filePath'],
      additionalProperties: false,
    },
  },
  {
    name: 'download_file',
    description: 'Download a URL via Chrome Downloads API.',
    inputSchema: {
      type: 'object',
      properties: {
        url: { type: 'string', description: 'URL to download.' },
        filename: { type: 'string', description: 'Optional relative filename inside Chrome Downloads.' },
        saveAs: { type: 'boolean', description: 'Show Save As dialog (default false).' },
      },
      required: ['url'],
      additionalProperties: false,
    },
  },
  {
    name: 'list_downloads',
    description: 'List recent Chrome downloads (id, filename, state, bytesReceived, totalBytes).',
    inputSchema: {
      type: 'object',
      properties: {
        limit: { type: 'number', description: 'Max items to return (default 10).' },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'wait_for_download',
    description: 'Wait for a Chrome download (by downloadId or latest download) to finish and return its local filename and size.',
    inputSchema: {
      type: 'object',
      properties: {
        downloadId: { type: 'number', description: 'Optional download ID from download_file or list_downloads.' },
        timeoutMs: { type: 'number', description: 'Max wait in ms (default 30000).' },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'set_viewport',
    description: 'Emulate a custom viewport size and DPR (e.g. 390x844 mobile) via CDP Emulation, or reset back to normal.',
    inputSchema: {
      type: 'object',
      properties: {
        pageId: { type: 'number', description: 'Tab ID.' },
        width: { type: 'number', description: 'Viewport width in CSS pixels (default 390).' },
        height: { type: 'number', description: 'Viewport height in CSS pixels (default 844).' },
        deviceScaleFactor: { type: 'number', description: 'Device scale factor (default 1).' },
        mobile: { type: 'boolean', description: 'Mobile emulation flag (default true when width <= 500).' },
        reset: { type: 'boolean', description: 'Clear viewport emulation override.' },
      },
      required: ['pageId'],
      additionalProperties: false,
    },
  },
  {
    name: 'save_pdf',
    description: 'Export the page as a PDF via CDP Page.printToPDF and save it to filePath.',
    inputSchema: {
      type: 'object',
      properties: {
        pageId: { type: 'number', description: 'Tab ID.' },
        filePath: { type: 'string', description: 'Output PDF file path.' },
        landscape: { type: 'boolean', description: 'Landscape orientation (default false).' },
        printBackground: { type: 'boolean', description: 'Print background graphics (default true).' },
        scale: { type: 'number', description: 'Scale factor (default 1).' },
      },
      required: ['pageId', 'filePath'],
      additionalProperties: false,
    },
  },
  {
    name: 'storage',
    description: 'Read, set, remove, or clear localStorage, sessionStorage, or cookies for a tab.',
    inputSchema: {
      type: 'object',
      properties: {
        pageId: { type: 'number', description: 'Tab ID.' },
        kind: { type: 'string', enum: ['local', 'session', 'cookies'], description: 'Storage type (default local).' },
        action: { type: 'string', enum: ['get', 'set', 'remove', 'clear'], description: 'Operation (default get).' },
        key: { type: 'string', description: 'Key or cookie name.' },
        value: { type: 'string', description: 'Value when action is set.' },
        url: { type: 'string', description: 'Optional URL scope for cookies.' },
      },
      required: ['pageId'],
      additionalProperties: false,
    },
  },
];

function writeReply(msg) {
  process.stdout.write(JSON.stringify(msg) + '\n');
}

const SERVER_INSTRUCTIONS =
  'Charlie Chrome MCP controls Chrome tabs in the background. ' +
  'Act in batches: whenever you can predict 2+ actions in a row (clicks, typing, keys, waits, scrolls, screenshots), use run_steps in one call instead of one tool call per turn. ' +
  'Reuse an existing tab or MCP tab group before opening new tabs, and leave shared tabs on a clean state when done. ' +
  'When the whole browser task is finished, call finish once so the on-page overlay clears right away.';

async function handleRequest(req) {
  const { id, method, params } = req;
  if (method === 'initialize') {
    writeReply({
      jsonrpc: '2.0',
      id,
      result: {
        protocolVersion: '2024-11-05',
        capabilities: { tools: {} },
        serverInfo: { name: 'charlie-chrome-mcp', version: '1.4.0' },
        instructions: SERVER_INSTRUCTIONS,
      },
    });
    return;
  }
  if (method === 'notifications/initialized' || id === undefined) {
    return;
  }
  if (method === 'ping') {
    writeReply({ jsonrpc: '2.0', id, result: {} });
    return;
  }
  if (method === 'tools/list') {
    writeReply({ jsonrpc: '2.0', id, result: { tools: TOOLS } });
    return;
  }
  if (method === 'tools/call') {
    const toolName = params?.name;
    let args = params?.arguments || {};
    try {
      if (toolName === 'upload_file') {
        const abs = path.resolve(args.filePath);
        const ext = path.extname(abs).toLowerCase();
        const mimeMap = {
          '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.m4a': 'audio/mp4',
          '.mp4': 'video/mp4', '.png': 'image/png', '.jpg': 'image/jpeg',
          '.jpeg': 'image/jpeg', '.pdf': 'application/pdf', '.json': 'application/json',
          '.txt': 'text/plain',
        };
        const useChooser = Boolean(args.clickUid || args.clickSelector || args.intercept);
        args = {
          pageId: args.pageId,
          frameId: args.frameId,
          uid: args.uid,
          selector: args.selector,
          clickUid: args.clickUid,
          clickSelector: args.clickSelector,
          intercept: args.intercept,
          timeoutMs: args.timeoutMs,
          filePath: abs,
          fileName: path.basename(abs),
          mimeType: args.mimeType || mimeMap[ext] || 'application/octet-stream',
          ...(useChooser ? {} : { dataBase64: fs.readFileSync(abs).toString('base64') }),
        };
      }
      const result = await callBridge(toolName, args);
      if (toolName === 'save_pdf' && result?.dataBase64) {
        const abs = path.resolve(args.filePath);
        const buf = Buffer.from(result.dataBase64, 'base64');
        fs.mkdirSync(path.dirname(abs), { recursive: true });
        fs.writeFileSync(abs, buf);
        writeReply({
          jsonrpc: '2.0',
          id,
          result: { content: [{ type: 'text', text: JSON.stringify({ saved: abs, bytes: buf.length }) }] },
        });
        return;
      }
      if (toolName === 'take_screenshot' && result?.dataBase64) {
        const meta = { ...result };
        delete meta.dataBase64;
        writeReply({
          jsonrpc: '2.0',
          id,
          result: {
            content: [
              { type: 'image', data: result.dataBase64, mimeType: result.mimeType || 'image/png' },
              { type: 'text', text: JSON.stringify(meta) },
            ],
          },
        });
        return;
      }
      if (result?.screenshot?.dataBase64) {
        const shot = result.screenshot;
        const clean = { ...result, screenshot: { mimeType: shot.mimeType, width: shot.width, height: shot.height } };
        writeReply({
          jsonrpc: '2.0',
          id,
          result: {
            content: [
              { type: 'text', text: JSON.stringify(clean, null, 2) },
              { type: 'image', data: shot.dataBase64, mimeType: shot.mimeType || 'image/png' },
            ],
          },
        });
        return;
      }
      const text = typeof result === 'string' ? result : JSON.stringify(result, null, 2);
      writeReply({
        jsonrpc: '2.0',
        id,
        result: { content: [{ type: 'text', text }] },
      });
    } catch (err) {
      writeReply({
        jsonrpc: '2.0',
        id,
        result: { isError: true, content: [{ type: 'text', text: err?.message || String(err) }] },
      });
    }
    return;
  }
  writeReply({
    jsonrpc: '2.0',
    id,
    error: { code: -32601, message: `Method not found: ${method}` },
  });
}

// Client gone (session ended / process stopped): tell the extension to clear its overlay.
let finishing = false;
async function finishAndExit() {
  if (finishing) return;
  finishing = true;
  try {
    await Promise.race([callBridge('finish', {}), new Promise((r) => setTimeout(r, 2000))]);
  } catch {}
  process.exit(0);
}
process.on('SIGTERM', finishAndExit);
process.on('SIGINT', finishAndExit);
process.stdin.on('end', finishAndExit);

const rl = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });
rl.on('line', (line) => {
  const trimmed = line.trim();
  if (!trimmed) return;
  try {
    const req = JSON.parse(trimmed);
    handleRequest(req);
  } catch {
    // Ignore malformed lines
  }
});
