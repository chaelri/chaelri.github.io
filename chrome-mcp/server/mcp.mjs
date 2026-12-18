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
      },
      required: ['pageId'],
      additionalProperties: false,
    },
  },
  {
    name: 'take_snapshot',
    description: 'Snapshot interactive and visible elements on the page with uids for click/fill.',
    inputSchema: {
      type: 'object',
      properties: {
        pageId: { type: 'number', description: 'Tab ID.' },
        selector: { type: 'string', description: 'Optional CSS selector to scope snapshot.' },
      },
      required: ['pageId'],
      additionalProperties: false,
    },
  },
  {
    name: 'click',
    description: 'Click an element by uid or CSS selector. Set trusted for canvas editors; requires background visual control permission.',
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
    description: 'Focus, clear, and type text into an input, textarea, or contenteditable element.',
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
    description: 'Dispatch a key press (e.g. Enter, Escape, Tab) on the active or target element.',
    inputSchema: {
      type: 'object',
      properties: {
        pageId: { type: 'number', description: 'Tab ID.' },
        key: { type: 'string', description: 'Key name like Enter, Escape, Tab.' },
        uid: { type: 'string', description: 'Optional element uid.' },
      },
      required: ['pageId', 'key'],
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
    const args = params?.arguments || {};
    try {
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
