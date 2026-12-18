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
    name: 'take_snapshot',
    description: 'Read the page as a structured tree: headings, landmarks, visible text, images, iframes and shadow DOM, plus interactive elements with stable refs (e12), roles, names, values and states (disabled, checked, focused, offscreen). Use refs with click/fill. mode "interactive" returns only controls and headings (smaller, faster).',
    inputSchema: {
      type: 'object',
      properties: {
        pageId: { type: 'number', description: 'Tab ID.' },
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
        query: { type: 'string', description: 'Text to look for, e.g. "submit" or "email".' },
        limit: { type: 'number', description: 'Max results (default 20).' },
      },
      required: ['pageId', 'query'],
      additionalProperties: false,
    },
  },
  {
    name: 'scroll',
    description: 'Scroll the page (direction up/down/top/bottom/left/right, optional amount in px) or scroll a ref/selector into view. Returns scroll position.',
    inputSchema: {
      type: 'object',
      properties: {
        pageId: { type: 'number', description: 'Tab ID.' },
        direction: { type: 'string', enum: ['up', 'down', 'top', 'bottom', 'left', 'right'] },
        amount: { type: 'number', description: 'Pixels (default 80% of the viewport).' },
        uid: { type: 'string', description: 'Ref to scroll into view.' },
        selector: { type: 'string', description: 'CSS selector to scroll into view.' },
      },
      required: ['pageId'],
      additionalProperties: false,
    },
  },
  {
    name: 'click',
    description: 'Click an element by ref or CSS selector, with a visible cursor, ripple and highlight on the page. Fires full pointer/mouse events. Set trusted for canvas editors; requires background visual control permission.',
    inputSchema: {
      type: 'object',
      properties: {
        pageId: { type: 'number', description: 'Tab ID.' },
        uid: { type: 'string', description: 'Element uid from take_snapshot.' },
        selector: { type: 'string', description: 'CSS selector fallback if uid not used.' },
        dblClick: { type: 'boolean', description: 'Double-click if true.' },
        trusted: { type: 'boolean', description: 'Use background trusted input instead of a DOM click.' },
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
      }, required: ['pageId', 'x', 'y'], additionalProperties: false,
    },
  },
  {
    name: 'drag',
    description: 'Drag between viewport coordinates in a background tab using trusted input; requires background visual control permission.',
    inputSchema: {
      type: 'object', properties: {
        pageId: { type: 'number', description: 'Tab ID.' },
        x: { type: 'number', description: 'Starting x in CSS pixels.' },
        y: { type: 'number', description: 'Starting y in CSS pixels.' },
        toX: { type: 'number', description: 'Ending x in CSS pixels.' },
        toY: { type: 'number', description: 'Ending y in CSS pixels.' },
      }, required: ['pageId', 'x', 'y', 'toX', 'toY'], additionalProperties: false,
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
      },
      required: ['pageId', 'value'],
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
    description: 'Capture a background tab as PNG without activating it. Requires background visual control permission.',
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
    name: 'wait_for',
    description: 'Wait until text or a CSS selector appears on the page.',
    inputSchema: {
      type: 'object',
      properties: {
        pageId: { type: 'number', description: 'Tab ID.' },
        text: { type: 'string', description: 'Text to wait for.' },
        selector: { type: 'string', description: 'CSS selector to wait for.' },
        timeoutMs: { type: 'number', description: 'Max wait in ms (default 10000).' },
      },
      required: ['pageId'],
      additionalProperties: false,
    },
  },
  {
    name: 'upload_file',
    description: 'Attach a local file to an <input type="file"> element on the page via DataTransfer.',
    inputSchema: {
      type: 'object',
      properties: {
        pageId: { type: 'number', description: 'Tab ID.' },
        filePath: { type: 'string', description: 'Absolute local file path to upload.' },
        uid: { type: 'string', description: 'Element uid from take_snapshot.' },
        selector: { type: 'string', description: 'Optional CSS selector (defaults to input[type="file"]).' },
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
];

function writeReply(msg) {
  process.stdout.write(JSON.stringify(msg) + '\n');
}

async function handleRequest(req) {
  const { id, method, params } = req;
  if (method === 'initialize') {
    writeReply({
      jsonrpc: '2.0',
      id,
      result: {
        protocolVersion: '2024-11-05',
        capabilities: { tools: {} },
        serverInfo: { name: 'charlie-chrome-mcp', version: '1.0.0' },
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
        const buf = fs.readFileSync(abs);
        const ext = path.extname(abs).toLowerCase();
        const mimeMap = {
          '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.m4a': 'audio/mp4',
          '.mp4': 'video/mp4', '.png': 'image/png', '.jpg': 'image/jpeg',
          '.jpeg': 'image/jpeg', '.pdf': 'application/pdf', '.json': 'application/json',
          '.txt': 'text/plain',
        };
        args = {
          pageId: args.pageId,
          uid: args.uid,
          selector: args.selector,
          fileName: path.basename(abs),
          mimeType: args.mimeType || mimeMap[ext] || 'application/octet-stream',
          dataBase64: buf.toString('base64'),
        };
      }
      const result = await callBridge(toolName, args);
      if (toolName === 'take_screenshot' && result?.dataBase64) {
        writeReply({
          jsonrpc: '2.0',
          id,
          result: {
            content: [{ type: 'image', data: result.dataBase64, mimeType: result.mimeType || 'image/png' }],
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
