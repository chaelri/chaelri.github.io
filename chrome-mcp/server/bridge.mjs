import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { WebSocketServer } from 'ws';

const PORT = Number(process.env.CHROME_MCP_PORT || 9229);
const HOST = '127.0.0.1';
const TOKEN_PATH = path.join(os.homedir(), '.gemini', 'chrome-mcp-token');
const EXT_TOKEN_PATH = path.resolve(
  path.dirname(new URL(import.meta.url).pathname),
  '../extension/token.local.json'
);

export function getOrCreateToken() {
  fs.mkdirSync(path.dirname(TOKEN_PATH), { recursive: true });
  let token = '';
  if (fs.existsSync(TOKEN_PATH)) {
    token = fs.readFileSync(TOKEN_PATH, 'utf8').trim();
  }
  if (!token) {
    token = crypto.randomBytes(32).toString('hex');
    fs.writeFileSync(TOKEN_PATH, token + '\n', { mode: 0o600 });
  }
  try {
    fs.writeFileSync(EXT_TOKEN_PATH, JSON.stringify({ token, port: PORT }) + '\n', { mode: 0o600 });
  } catch {
    // Extension directory may not exist yet during early init
  }
  return token;
}

const TOKEN = getOrCreateToken();
let activeSocket = null;
let nextReqId = 1;
const pending = new Map();

function sendToExtension(method, params, timeoutMs = 30000) {
  if (!activeSocket || activeSocket.readyState !== 1) {
    return Promise.reject(
      new Error('Chrome extension is not connected. Load chrome-mcp/extension in chrome://extensions and ensure Chrome is open.')
    );
  }
  const id = nextReqId++;
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      pending.delete(id);
      reject(new Error(`Extension call timed out after ${timeoutMs}ms: ${method}`));
    }, timeoutMs);
    pending.set(id, { resolve, reject, timer });
    activeSocket.send(JSON.stringify({ id, method, params }));
  });
}

const server = http.createServer((req, res) => {
  if (req.method === 'GET' && req.url === '/health') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ ok: true, connected: Boolean(activeSocket && activeSocket.readyState === 1) }));
    return;
  }

  if (req.method === 'POST' && req.url === '/rpc') {
    const auth = req.headers.authorization || '';
    if (auth !== `Bearer ${TOKEN}`) {
      res.writeHead(401, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Unauthorized' }));
      return;
    }
    let body = '';
    req.on('data', (chunk) => {
      body += chunk;
      if (body.length > 100 * 1024 * 1024) req.destroy();
    });
    req.on('end', async () => {
      try {
        const { method, params, timeoutMs } = JSON.parse(body || '{}');
        const result = await sendToExtension(method, params || {}, timeoutMs || 30000);
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ok: true, result }));
      } catch (err) {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ok: false, error: err?.message || String(err) }));
      }
    });
    return;
  }

  res.writeHead(404);
  res.end('Not found');
});

const wss = new WebSocketServer({ noServer: true });

server.on('upgrade', (req, socket, head) => {
  const url = new URL(req.url || '/', `http://${HOST}:${PORT}`);
  const token = url.searchParams.get('token');
  const origin = req.headers.origin || '';
  if (token !== TOKEN || (origin && !origin.startsWith('chrome-extension://'))) {
    socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n');
    socket.destroy();
    return;
  }
  wss.handleUpgrade(req, socket, head, (ws) => {
    wss.emit('connection', ws, req);
  });
});

wss.on('connection', (ws) => {
  if (activeSocket && activeSocket.readyState === 1) {
    try {
      activeSocket.close(1000, 'Replaced by newer extension connection');
    } catch {}
  }
  activeSocket = ws;

  ws.on('message', (data) => {
    let msg;
    try {
      msg = JSON.parse(String(data));
    } catch {
      return;
    }
    if (msg.type === 'ping') {
      ws.send(JSON.stringify({ type: 'pong' }));
      return;
    }
    const entry = pending.get(msg.id);
    if (!entry) return;
    clearTimeout(entry.timer);
    pending.delete(msg.id);
    if (msg.error) entry.reject(new Error(msg.error));
    else entry.resolve(msg.result);
  });

  ws.on('close', () => {
    if (activeSocket === ws) activeSocket = null;
    for (const [id, entry] of pending.entries()) {
      clearTimeout(entry.timer);
      pending.delete(id);
      entry.reject(new Error('Chrome extension disconnected'));
    }
  });
});

server.listen(PORT, HOST, () => {
  // Ready on 127.0.0.1:9229
});
