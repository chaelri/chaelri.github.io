// claude-usage (VS Code) — the same percentage the menu bar item shows, inside
// the editor, so it's on screen while you're actually working.
//
// Two surfaces:
//   - an activity bar icon whose badge is the session percentage, and whose
//     panel draws every limit as a meter with its reset time (the primary one)
//   - an optional status bar text item (claudeUsage.showStatusBar)
//
// The panel is a WEBVIEW, not a tree. A TreeItem renders one line of label text
// plus an icon and nothing else, so the bars had to be block characters — which
// ragged-edge in the proportional UI font, can't be coloured by fill level, and
// pushed the reset time into an ellipsis at any normal sidebar width. A webview
// costs an HTML document and gets real geometry back.
//
// Same source as the Swift app: GET https://api.anthropic.com/api/oauth/usage
// with the OAuth token Claude Code keeps in the login keychain. Account
// metadata, not inference — polling it costs no tokens.
//
// UNDOCUMENTED ENDPOINT: internal API, can change without notice. Every failure
// is visible (never a stale number shown as current).

const vscode = require('vscode');
const { execFile, spawn } = require('child_process');
const https = require('https');
const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');

const USAGE_URL = 'https://api.anthropic.com/api/oauth/usage';
const USAGE_HOST = 'api.anthropic.com';
const USAGE_PATH = '/api/oauth/usage';
const KEYCHAIN_SERVICE = 'Claude Code-credentials';
const SETTINGS_URL = 'https://claude.ai/settings/usage';
const GIT_OUTPUT_NAME = 'Claude Usage — Git';
const GITHUB_HOST = 'api.github.com';
// Only the head of a transcript is read to title it: the first user turn is the
// first thing in the file, and a session that pasted screenshots carries
// megabytes of base64 after it that nothing here needs.
const SESSION_SCAN_BYTES = 262144;
const SESSION_ID = /^[0-9a-fA-F-]{8,64}$/;

let item = null;
let panel = null;
let timer = null;
let islandTimer = null;
let state = { limits: [], error: null, loading: false, updatedAt: null };
let output = null;
let deploy = { text: null, level: null, url: null };
let deployTimer = null;
let sessions = [];
let sessionWatcher = null;
let sessionWatchTimer = null;
// A transcript's first prompt never changes, so it's read once per session id
// and kept — the live session rewrites its file constantly, and re-reading
// every id on every write would be pure churn.
const sessionTitles = new Map();

function tokenFrom(json) {
    return (json.claudeAiOauth && json.claudeAiOauth.accessToken) || json.accessToken || null;
}

/** Claude Code rotates the token, so re-read the keychain every refresh. */
function accessToken() {
    // Off macOS there's no keychain: Claude Code keeps the same JSON in
    // ~/.claude/.credentials.json instead.
    if (process.platform !== 'darwin') {
        return new Promise((resolve) => {
            fs.readFile(path.join(os.homedir(), '.claude', '.credentials.json'), 'utf8', (err, text) => {
                if (err) return resolve(null);
                try {
                    resolve(tokenFrom(JSON.parse(text)));
                } catch (_) {
                    resolve(null);
                }
            });
        });
    }
    return new Promise((resolve) => {
        execFile(
            '/usr/bin/security',
            ['find-generic-password', '-s', KEYCHAIN_SERVICE, '-w'],
            { timeout: 10000 },
            (err, stdout) => {
                if (err) return resolve(null);
                try {
                    const json = JSON.parse(String(stdout).trim());
                    resolve(tokenFrom(json));
                } catch (_) {
                    resolve(null);
                }
            }
        );
    });
}

function getUsage(token, requestPath = USAGE_PATH) {
    return new Promise((resolve, reject) => {
        const req = https.request(
            {
                host: USAGE_HOST,
                path: requestPath,
                method: 'GET',
                headers: {
                    Authorization: 'Bearer ' + token,
                    'anthropic-beta': 'oauth-2025-04-20',
                },
                timeout: 15000,
            },
            (res) => {
                let body = '';
                res.on('data', (chunk) => (body += chunk));
                // A reply cut off mid-body fires no 'end', which left `loading` stuck on.
                res.on('aborted', () => reject(new Error('Connection dropped')));
                res.on('end', () => {
                    if (res.statusCode === 401 || res.statusCode === 403) {
                        return reject(new Error('Login expired — run `claude` once'));
                    }
                    if (res.statusCode !== 200) {
                        return reject(new Error('HTTP ' + res.statusCode));
                    }
                    try {
                        resolve(JSON.parse(body));
                    } catch (_) {
                        reject(new Error('Unreadable response'));
                    }
                });
            }
        );
        req.on('timeout', () => req.destroy(new Error('Timed out')));
        req.on('error', (err) => reject(err));
        req.end();
    });
}

/// Fable's weekly limit isn't used on this account, so it's left out everywhere.
function isFable(limit) {
    const model = limit.scope && limit.scope.model;
    return /fable/i.test(String((model && model.display_name) || ''));
}

/** Same labels the menu bar item uses, so the two read as one tool. */
function labelFor(limit) {
    if (limit.kind === 'session') return 'Session · 5 hr';
    if (limit.kind === 'weekly_all') return 'Weekly · all models';
    if (limit.kind === 'weekly_scoped') {
        // scope is { model: { id, display_name }, surface } — the readable name
        // is nested two deep, and every level can be null.
        const model = limit.scope && limit.scope.model;
        const name = model && model.display_name;
        return 'Weekly · ' + (name || 'scoped');
    }
    return String(limit.kind || 'Limit');
}

/// Panel names. The session keeps its window length — it's the one limit where
/// how long you have back matters — but the weekly rows drop nothing, since the
/// panel has real width to spend where a status bar tooltip did not.
function shortLabelFor(limit) {
    if (limit.kind === 'session') return 'Session · 5 hr';
    return labelFor(limit);
}

/** "resets 8:00 PM" today, "resets Sun 8:00 PM" later in the week. */
function resetText(iso) {
    if (!iso) return null;
    const date = new Date(iso);
    if (isNaN(date.getTime())) return null;
    const today = new Date();
    const sameDay =
        date.getFullYear() === today.getFullYear() &&
        date.getMonth() === today.getMonth() &&
        date.getDate() === today.getDate();
    const time = date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
    return 'resets ' + (sameDay ? time : date.toLocaleDateString([], { weekday: 'short' }) + ' ' + time);
}

/** "in 3h 44m" — the clock time alone doesn't say how much runway is left. */
function remainingText(iso) {
    if (!iso) return null;
    const date = new Date(iso);
    if (isNaN(date.getTime())) return null;
    const mins = Math.round((date.getTime() - Date.now()) / 60000);
    if (mins <= 0) return 'due now';
    if (mins < 60) return 'in ' + mins + 'm';
    const hours = Math.floor(mins / 60);
    if (hours < 24) return 'in ' + hours + 'h' + (mins % 60 ? ' ' + (mins % 60) + 'm' : '');
    const days = Math.floor(hours / 24);
    return 'in ' + days + 'd' + (hours % 24 ? ' ' + (hours % 24) + 'h' : '');
}

function updatedText() {
    if (state.loading) return 'Refreshing…';
    if (!state.updatedAt) return 'Never updated';
    const mins = Math.floor((Date.now() - state.updatedAt) / 60000);
    return 'Updated ' + (mins < 1 ? 'just now' : mins + 'm ago');
}

function sessionLimit() {
    return state.limits.find((l) => l.kind === 'session') || null;
}

function weeklyLimit() {
    return state.limits.find((l) => l.kind === 'weekly_all') || null;
}

// MARK: - recent sessions

/// Claude Code files every transcript under ~/.claude/projects, in a directory
/// named after the working directory it started in with every non-alphanumeric
/// character flattened to a dash. Same folder `/resume` reads, so the list here
/// and the list in the CLI can't disagree.
function projectDir() {
    const folders = vscode.workspace.workspaceFolders;
    if (!folders || !folders.length) return null;
    const key = folders[0].uri.fsPath.replace(/[^a-zA-Z0-9]/g, '-');
    return path.join(os.homedir(), '.claude', 'projects', key);
}

/// One line of prompt out of a JSON blob that may also hold a base64 image, a
/// slash-command envelope, or the harness's own caveat text — none of which
/// say what the session was about.
function promptText(slice) {
    const match =
        slice.match(/"type":"text","text":"((?:[^"\\]|\\.)*)"/) ||
        slice.match(/"content":"((?:[^"\\]|\\.)*)"/);
    if (!match) return null;
    let text;
    try {
        text = JSON.parse('"' + match[1] + '"');
    } catch (_) {
        return null;
    }
    text = text
        .replace(/<command-[a-z-]*>[\s\S]*?<\/command-[a-z-]*>/g, ' ')
        .replace(/<[^>]{1,60}>/g, ' ')
        .replace(/\[Image #\d+\]/g, ' ')
        .replace(/^Caveat:[\s\S]*/, ' ')
        .replace(/\s+/g, ' ')
        .trim();
    if (!text) return null;
    return text.length > 140 ? text.slice(0, 139).trimEnd() + '…' : text;
}

/// The title is whatever was typed first. Sidechain turns (subagents) and meta
/// turns are skipped — they're the harness talking to itself, and one of them
/// as a label would name every session the same thing.
async function firstPrompt(file) {
    let handle = null;
    try {
        handle = await fs.promises.open(file, 'r');
        const buffer = Buffer.alloc(SESSION_SCAN_BYTES);
        const read = await handle.read(buffer, 0, SESSION_SCAN_BYTES, 0);
        const head = buffer.toString('utf8', 0, read.bytesRead);
        const mark = '"type":"user"';
        for (let at = head.indexOf(mark); at !== -1; at = head.indexOf(mark, at + mark.length)) {
            // A window rather than the whole line: a pasted screenshot puts a
            // megabyte of base64 after the text, and the text is always first.
            const slice = head.slice(Math.max(0, at - 400), at + 4000);
            if (/"isSidechain":true/.test(slice) || /"isMeta":true/.test(slice)) continue;
            const text = promptText(slice);
            if (text) return text;
        }
        return null;
    } catch (_) {
        return null;
    } finally {
        if (handle) await handle.close().catch(() => {});
    }
}

/// Newest N by mtime. Nothing is ever deleted here — the older transcripts stay
/// on disk and stay resumable from the CLI; this list is a shortcut to the
/// recent ones, not a retention policy.
async function refreshSessions() {
    const limit = vscode.workspace.getConfiguration('claudeUsage').get('recentSessions', 0);
    const dir = projectDir();
    if (!dir || limit <= 0) {
        sessions = [];
        return;
    }
    let names = [];
    try {
        names = await fs.promises.readdir(dir);
    } catch (_) {
        sessions = [];
        return;
    }
    const found = [];
    for (const name of names) {
        if (!name.endsWith('.jsonl')) continue;
        const id = name.slice(0, -6);
        if (!SESSION_ID.test(id)) continue;
        try {
            const stat = await fs.promises.stat(path.join(dir, name));
            // A zero-byte file is a session that opened and was closed before
            // anything was said; there's nothing to resume into.
            if (stat.isFile() && stat.size > 0) {
                found.push({ id: id, file: path.join(dir, name), mtime: stat.mtimeMs });
            }
        } catch (_) {
            /* raced with a delete */
        }
    }
    found.sort((a, b) => b.mtime - a.mtime);

    const top = found.slice(0, Math.max(1, Math.min(20, limit)));
    sessions = await Promise.all(
        top.map(async (entry) => {
            if (!sessionTitles.has(entry.id)) {
                sessionTitles.set(entry.id, (await firstPrompt(entry.file)) || 'Untitled session');
            }
            return {
                id: entry.id,
                title: sessionTitles.get(entry.id),
                when: agoText(new Date(entry.mtime).toISOString()),
            };
        })
    );
    // The cache would otherwise grow one entry per session for the life of the
    // window; only the listed ones can ever be read again.
    if (sessionTitles.size > 40) {
        const keep = new Set(sessions.map((s) => s.id));
        for (const id of sessionTitles.keys()) if (!keep.has(id)) sessionTitles.delete(id);
    }
}

/// The live session appends to its transcript continuously, so the watcher is
/// debounced hard — this list only has to be right within a few seconds, and
/// every wake-up costs a readdir plus a stat per file.
function watchSessions() {
    if (sessionWatcher) {
        sessionWatcher.close();
        sessionWatcher = null;
    }
    const dir = projectDir();
    if (!dir) return;
    try {
        sessionWatcher = fs.watch(dir, () => {
            if (sessionWatchTimer) clearTimeout(sessionWatchTimer);
            sessionWatchTimer = setTimeout(() => refreshSessions().then(render), 8000);
        });
        sessionWatcher.on('error', () => {});
    } catch (_) {
        // No directory yet — the first session in this folder creates it, and
        // the poll picks the list up then.
        sessionWatcher = null;
    }
}

/// Resumes into a fresh terminal, same as a new session does. The id is checked
/// against the filename shape first: it reaches a shell as part of a command
/// line, and it arrives from a webview message.
function resumeSession(id) {
    if (!SESSION_ID.test(String(id || ''))) return;
    const config = vscode.workspace.getConfiguration('claudeUsage');
    const command = config.get('launchCommand', 'claude --dangerously-skip-permissions');
    startTerminal(command + ' --resume ' + id, config.get('launchTerminalName', 'claude') + ' · ' + id.slice(0, 8));
}

/// Palette route to the same thing, for when the panel isn't open.
async function pickSession() {
    await refreshSessions();
    if (!sessions.length) {
        vscode.window.showInformationMessage('No Claude sessions recorded for this folder yet.');
        return;
    }
    const pick = await vscode.window.showQuickPick(
        sessions.map((s) => ({ label: s.title, description: s.when, detail: s.id, id: s.id })),
        { placeHolder: 'Resume a Claude session in this folder', matchOnDetail: true }
    );
    if (pick) resumeSession(pick.id);
}

// MARK: - the activity bar panel

/// What the webview is handed. Everything display-shaped is computed here, in
/// the extension host, so the page stays a renderer — the reset strings already
/// carry the user's locale, and the page never has to know the API's shape.
/// Flag file read by bling/on_stop.py (a Claude Code Stop hook): while it
/// exists, every finished reply pops the 8-bit bling alert.
const BLING_FLAG = path.join(os.homedir(), 'bling', 'enabled');
const svgData = (file, color) => 'data:image/svg+xml;base64,' + Buffer.from(
    fs.readFileSync(path.join(__dirname, 'media', file), 'utf8').replace('<svg ', '<svg fill="' + color + '" ')
).toString('base64');
// Mid grey on the outlined button so it reads on light and dark themes; white as the section mark.
const CODEX_ICON = svgData('openai.svg', '#8E8E93');
const COPILOT_ICON = 'data:image/svg+xml;base64,' + Buffer.from(
    fs.readFileSync(path.join(__dirname, 'media', 'copilot.svg'), 'utf8').replace('fill="currentColor"', 'fill="#8E8E93"')
).toString('base64');
const CODEX_LOGO = svgData('openai.svg', '#FFFFFF');
const CURSOR_LOGO = 'data:image/png;base64,' + fs.readFileSync(path.join(__dirname, 'media', 'cursor-logo.png')).toString('base64');
const CURSOR_ICON = 'data:image/png;base64,' + fs.readFileSync(path.join(__dirname, 'media', 'cursor.png')).toString('base64');
// Same asterisk as the activity bar icon, painted white for the orange primary button.
const CLAUDE_ICON = 'data:image/svg+xml;base64,' + Buffer.from(
    fs.readFileSync(path.join(__dirname, 'media', 'claude.svg'), 'utf8').replace('fill="currentColor"', 'fill="#FFFFFF"')
).toString('base64');

const CLAUDE_ICON_ORANGE = 'data:image/svg+xml;base64,' + Buffer.from(
    fs.readFileSync(path.join(__dirname, 'media', 'claude.svg'), 'utf8').replace('fill="currentColor"', 'fill="#D97757"')
).toString('base64');

/// Coding mode (macOS and Windows): battery-island keeps these numbers on the notch while the flag exists.
const HAS_ISLAND = process.platform === 'darwin' || process.platform === 'win32';
const CODING_FLAG = path.join(os.homedir(), 'bling', 'coding');
const ISLAND = process.platform === 'win32'
    ? path.join(process.env.LOCALAPPDATA || '', 'Island', 'Island.exe')   // battery-island/windows/install.ps1
    : path.join(__dirname, '..', '..', 'battery-island', 'island');

function startCodingIsland() {
    if (!HAS_ISLAND || !fs.existsSync(CODING_FLAG) || !fs.existsSync(ISLAND)) return;
    // The island quits by itself if one is already running.
    spawn(fs.realpathSync(ISLAND), ['coding'], { detached: true, stdio: 'ignore' }).on('error', () => {}).unref();
}

function writeIslandUsage() {
    // `at` is the fetch time, so the island can dim numbers that stopped updating.
    if (!HAS_ISLAND || state.error || !state.limits.length) return;
    try {
        const file = path.join(os.homedir(), 'bling', 'usage.json');
        fs.mkdirSync(path.dirname(file), { recursive: true });
        fs.writeFileSync(file, JSON.stringify({
            at: Date.now(),
            limits: snapshot().limits.map(({ kind, label, percent, resetsAt }) => ({ kind, label, percent, resetsAt })),
        }));
    } catch (_) { /* the island is optional */ }
}

/// A click on an island reply writes ~/bling/focus.json. Every window sees it; only the one
/// that owns the session's terminal reacts.
async function focusSession() {
    let request;
    try {
        request = JSON.parse(fs.readFileSync(path.join(os.homedir(), 'bling', 'focus.json'), 'utf8'));
    } catch (_) {
        return;
    }
    if (Date.now() - request.at > 10000) return;
    for (const terminal of vscode.window.terminals) {
        if (request.pids.includes(await terminal.processId)) return terminal.show();
    }
}

/// What the island types: ~/bling/send-*.json (a reply) or interrupt.json (Esc: skip the current
/// step). The window that owns the terminal takes the file, so the island knows it arrived.
/// Everything is typed in order, one thing at a time.
let typing = Promise.resolve();
async function typeIntoSession(name) {
    const file = path.join(os.homedir(), 'bling', name);
    let request;
    try {
        request = JSON.parse(fs.readFileSync(file, 'utf8'));
    } catch (_) {
        return;
    }
    if (Date.now() - request.at > 10000) return;
    for (const terminal of vscode.window.terminals) {
        if (!request.pids.includes(await terminal.processId)) continue;
        try { fs.unlinkSync(file); } catch (_) { return; }
        const pause = () => new Promise(done => setTimeout(done, 400));
        typing = typing.then(async () => {
            if (name === 'interrupt.json') {
                terminal.sendText('\x1b', false);
                return pause();
            }
            // Bracketed paste: new lines don't submit, and a picture's path becomes [Image #n].
            // An [Image #n] in the text is where the island's nth picture goes; the rest lead.
            const images = request.images || [], placed = new Set();
            const pieces = (request.text || '').split(/\[Image #(\d+)\]/).map((piece, i) => {
                if (i % 2 === 0) return piece;
                const n = piece - 1;
                if (!images[n] || placed.has(n)) return `[Image #${piece}]`;
                placed.add(n);
                return images[n];
            });
            for (const part of [...images.filter((_, n) => !placed.has(n)), ...pieces].filter(Boolean)) {
                terminal.sendText('\x1b[200~' + part + '\x1b[201~', false);
                await pause();
            }
            terminal.sendText('\r', false);
            await pause();
        }).catch(() => {});
        return;
    }
}

/// × twice on an island chip: close that session's terminal.
async function closeSession() {
    const file = path.join(os.homedir(), 'bling', 'close.json');
    let request;
    try {
        request = JSON.parse(fs.readFileSync(file, 'utf8'));
    } catch (_) {
        return;
    }
    if (Date.now() - request.at > 10000) return;
    for (const terminal of vscode.window.terminals) {
        if (!request.pids.includes(await terminal.processId)) continue;
        try { fs.unlinkSync(file); } catch (_) { return; }
        terminal.dispose();
        return;
    }
}

/// + on the island: start a session. The focused window takes it, otherwise whichever is first.
function newSession() {
    const file = path.join(os.homedir(), 'bling', 'new.json');
    setTimeout(() => {
        try {
            if (Date.now() - JSON.parse(fs.readFileSync(file, 'utf8')).at > 10000) return;
            fs.unlinkSync(file);
        } catch (_) {
            return;   // another window has it
        }
        launchSession(' --model sonnet --effort medium');
    }, vscode.window.state.focused ? 0 : 500);
}

function watchFocus(context) {
    if (!HAS_ISLAND) return;
    const dir = path.join(os.homedir(), 'bling');
    fs.mkdirSync(dir, { recursive: true });
    const watcher = fs.watch(dir, (_, name) => {
        if (name === 'focus.json') focusSession();
        if (name && /^(send-\d+|interrupt)\.json$/.test(name)) typeIntoSession(name);
        if (name === 'close.json') closeSession();
        if (name === 'new.json') newSession();
    });
    context.subscriptions.push({ dispose: () => watcher.close() });
    watchLooking(context);
}

function toggleCoding() {
    try {
        if (fs.existsSync(CODING_FLAG)) fs.unlinkSync(CODING_FLAG);
        else {
            fs.mkdirSync(path.dirname(CODING_FLAG), { recursive: true });
            fs.writeFileSync(CODING_FLAG, '');
            writeIslandUsage();
            startCodingIsland();
        }
    } catch (err) {
        vscode.window.showErrorMessage('Coding mode toggle failed: ' + err.message);
    }
}

function toggleBling() {
    try {
        if (fs.existsSync(BLING_FLAG)) fs.unlinkSync(BLING_FLAG);
        else {
            fs.mkdirSync(path.dirname(BLING_FLAG), { recursive: true });
            fs.writeFileSync(BLING_FLAG, '');
        }
    } catch (err) {
        vscode.window.showErrorMessage('Bling toggle failed: ' + err.message);
    }
}

/// Cursor spend for the calendar month against a goal (not the hard $1,500 cap), plus
/// an even daily budget: (goal - spent before today) / days left including today.
/// Data is cursor-bridge/cursor-usage.py, which sums every charge on the account the way
/// the cursor.com dashboard's "monthly usage" does. The script caches itself for 5 minutes.
let cursorData = null;
let cursorNote = 'Loading Cursor usage…';

function refreshCursor() {
    return new Promise((resolve) => {
        execFile('/Library/Developer/CommandLineTools/usr/bin/python3', [
            path.join(os.homedir(), 'chaelri.github.io', 'cursor-bridge', 'cursor-usage.py'),
        ], { timeout: 300000, maxBuffer: 1024 * 1024 }, (err, stdout) => {
            try {
                const data = JSON.parse(stdout);
                if (data && data.month) { cursorData = data; cursorNote = ''; }
                else cursorNote = 'Cursor usage unavailable. Try Refresh.';
            } catch (_) {
                cursorNote = 'Cursor usage unavailable. Try Refresh.';
                /* keep the last good numbers */
            }
            resolve();
        });
    });
}

/// ChatGPT Plus limits, asked from the Codex CLI itself (app-server speaks JSON lines
/// on stdio), so no token is read here. null = not fetched yet.
let codexData = null;

// GitHub's own Copilot entitlement endpoint also backs its VS Code usage display.
// Clear previous numbers on failure so an old quota never looks current.
let copilotData = null;
function refreshCopilot() {
    return new Promise((resolve) => {
        const env = { ...process.env, PATH: '/opt/homebrew/bin:/usr/local/bin:' + (process.env.PATH || '') };
        execFile('gh', ['api', '/copilot_internal/user'], { env, timeout: 15000, maxBuffer: 1024 * 1024 }, (err, stdout) => {
            try {
                if (err) throw err;
                const data = JSON.parse(stdout);
                if (!data.quota_snapshots) throw new Error('No quota reported');
                copilotData = { quotas: data.quota_snapshots, reset: data.quota_reset_date };
            } catch (_) {
                copilotData = { error: 'Usage unavailable. Check GitHub sign-in and Copilot access.' };
            }
            resolve();
        });
    });
}

function copilotRows() {
    if (!copilotData || !copilotData.quotas) return [];
    const iso = copilotData.reset && /^\d{4}-\d{2}-\d{2}$/.test(copilotData.reset)
        ? copilotData.reset + 'T00:00:00Z' : null;
    return [['chat', 'Chat credits · monthly'], ['completions', 'Completions · monthly'], ['premium_interactions', 'Premium requests · monthly']]
        .flatMap(([key, label]) => {
            const quota = copilotData.quotas[key];
            if (!quota || quota.unlimited || !Number.isFinite(quota.percent_remaining) || !(quota.entitlement > 0)) return [];
            return [{ kind: 'month', cls: 'codex', label,
                percent: Math.max(0, Math.min(100, 100 - quota.percent_remaining)),
                reset: iso ? 'resets ' + new Date(iso).toLocaleDateString([], { month: 'short', day: 'numeric' }) + ' ' + new Date(iso).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : '', remaining: iso ? remainingText(iso) : '',
                resetsAt: iso ? Date.parse(iso) : null }];
        });
}

function refreshCodex() {
    return new Promise((resolve) => {
        const env = { ...process.env, PATH: '/opt/homebrew/bin:/usr/local/bin:' + (process.env.PATH || '') };
        const child = spawn('codex', ['app-server'], { env, stdio: ['pipe', 'pipe', 'ignore'] });
        let buffer = '';
        let done = false;
        const finish = (data) => {
            if (done) return;
            done = true;
            clearTimeout(timer);
            if (data) codexData = data;
            child.kill();
            resolve();
        };
        const timer = setTimeout(() => finish(null), 30000);
        const send = (message) => child.stdin.write(JSON.stringify(message) + '\n');
        child.on('error', () => finish({ error: 'Codex CLI not found' }));
        child.on('exit', () => finish(null));
        child.stdin.on('error', () => {});
        child.stdout.on('data', (chunk) => {
            const lines = (buffer + chunk).split('\n');
            buffer = lines.pop();
            for (const line of lines) {
                let message;
                try { message = JSON.parse(line); } catch (_) { continue; }
                if (message.id === 1) {
                    send({ method: 'initialized' });
                    send({ id: 2, method: 'account/rateLimits/read' });
                } else if (message.id === 2) {
                    if (message.result) finish({ limits: message.result.rateLimits });
                    else {
                        const text = String((message.error && message.error.message) || 'unknown error');
                        finish({ error: /auth|log ?in/i.test(text) ? 'Not signed in. Run codex login once.' : text });
                    }
                }
            }
        });
        send({ id: 1, method: 'initialize', params: { clientInfo: { name: 'claude-usage', version: '1.0.0' } } });
    });
}

function codexRows() {
    const limits = codexData && codexData.limits;
    if (!limits) return [];
    return [limits.primary, limits.secondary].filter(Boolean).map((window) => {
        const weekly = (window.windowDurationMins || 0) >= 1440;
        const iso = window.resetsAt ? new Date(window.resetsAt * 1000).toISOString() : null;
        return {
            kind: weekly ? 'weekly_all' : 'session', cls: 'codex',
            label: weekly ? 'Weekly' : 'Session · ' + Math.round((window.windowDurationMins || 300) / 60) + ' hr',
            percent: Math.max(0, Math.min(100, Number(window.usedPercent) || 0)),
            reset: iso ? resetText(iso) : '',
            remaining: iso ? remainingText(iso) : '',
            resetsAt: window.resetsAt ? window.resetsAt * 1000 : null,
        };
    });
}

function cursorRow() {
    if (!cursorData || !cursorData.month) return null;
    const goal = Number(vscode.workspace.getConfiguration('claudeUsage').get('cursorMonthlyGoal', 500)) || 0;
    if (!goal) return null;
    const usd = (cents) => (cents / 100).toFixed(2);
    const spent = cursorData.month.cents;
    const today = cursorData.todayAll ? cursorData.todayAll.cents : 0;
    const now = new Date();
    const daysLeft = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate() - now.getDate() + 1;
    const budget = Math.max(0, (goal * 100 - (spent - today)) / daysLeft);
    const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
    const nextMonth = new Date(now.getFullYear(), now.getMonth() + 1, 1);
    // Two limit-shaped rows so they render exactly like the Claude ones: a spend bar, then a grey
    // bar for how close the window is to resetting (day = local midnight, month = the 1st).
    return [
        {
            kind: 'day', cls: 'cursor',
            // Numbers only. Right side is what you can still spend today and stay on course for the
            // goal (negative = over); the allowance recomputes every day from the previous days' spend.
            label: '$' + usd(today) + ' / $' + usd(budget),
            pctText: today <= budget ? '$' + usd(budget - today) + ' left' : '$' + usd(today - budget) + ' over',
            percent: budget > 0 ? Math.min(100, (today / budget) * 100) : 100,
            reset: 'resets 12:00 AM',
            remaining: remainingText(midnight.toISOString()),
            resetsAt: midnight.getTime(),
        },
        {
            kind: 'month', cls: 'cursor',
            label: '$' + usd(spent) + ' / $' + goal,
            percent: Math.min(100, (spent / (goal * 100)) * 100),
            reset: 'resets ' + nextMonth.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
            remaining: remainingText(nextMonth.toISOString()),
            resetsAt: nextMonth.getTime(),
        },
    ];
}

function snapshot() {
    return {
        bling: fs.existsSync(BLING_FLAG),
        coding: HAS_ISLAND ? fs.existsSync(CODING_FLAG) : null,
        error: state.error,
        loading: state.loading,
        updated: updatedText(),
        deploy: deploy,
        sessions: sessions,
        cursorIcon: CURSOR_ICON,
        claudeIcon: CLAUDE_ICON_ORANGE,
        cursor: cursorRow(),
        cursorNote: cursorNote,
        cursorLogo: CURSOR_LOGO,
        codexIcon: CODEX_ICON,
        copilotIcon: COPILOT_ICON,
        opencodeIcon: 'data:image/svg+xml;base64,' + Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path fill="%238e8e93" d="M8.3 4 1 12l7.3 8 1.5-1.4L3.8 12l6-6.6zM15.7 4l-1.5 1.4 6 6.6-6 6.6 1.5 1.4 7.3-8z"/></svg>'.replace('%238e8e93', '#8e8e93')).toString('base64'),
        copilot: copilotRows(),
        copilotNote: copilotData ? copilotData.error || '' : 'Loading',
        codexLogo: CODEX_LOGO,
        codex: codexRows(),
        codexNote: codexData ? codexData.error || '' : 'Loading',
        limits: state.limits.map((limit) => ({
            kind: String(limit.kind || ''),
            label: shortLabelFor(limit),
            percent: Math.max(0, Math.min(100, Number(limit.percent) || 0)),
            reset: resetText(limit.resets_at),
            remaining: remainingText(limit.resets_at),
            resetsAt: Date.parse(limit.resets_at) || null,
        })),
    };
}

class UsagePanel {
    constructor(uri) {
        this.uri = uri;
        this.view = null;
    }

    resolveWebviewView(view) {
        this.view = view;
        view.webview.options = { enableScripts: true, localResourceRoots: [this.uri] };
        view.webview.html = page();
        view.webview.onDidReceiveMessage((message) => {
            if (message === 'refresh') refresh();
            if (message === 'cursor') launchCursor();
            if (message === 'codex') launchCodex();
            if (message === 'copilot') launchCopilot();
            if (message === 'opencode') launchOpenCode();
            if (message === 'claude') launchSession();
            if (message === 'coding') {
                toggleCoding();
                this.post();
            }
            if (message === 'bling') {
                toggleBling();
                this.post();
            }
            if (message === 'deploy' && deploy.url) {
                vscode.env.openExternal(vscode.Uri.parse(deploy.url));
            }
            if (typeof message === 'string' && message.startsWith('resume:')) {
                resumeSession(message.slice('resume:'.length));
            }
        });
        // A hidden webview drops posted messages, so re-send on the way back in
        // rather than leaving a stale reading on screen.
        view.onDidChangeVisibility(() => view.visible && refreshSessions().then(() => this.post()));
        // Full render, not just a post: this is also where the status bar
        // fallback stands down, now that there's a panel to read.
        render();
    }

    post() {
        if (this.view) this.view.webview.postMessage(snapshot());
    }
}

/// One static document; every update arrives by postMessage. Colours come from
/// VS Code's own theme variables so the panel follows light/dark and any custom
/// theme without a second palette to keep in sync.
function page() {
    const nonce = crypto.randomBytes(16).toString('base64');
    return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'nonce-${nonce}'; script-src 'nonce-${nonce}';">
<style nonce="${nonce}">
  :root {
    /* Neutral grey reads as a recessed track against both a light and a dark
       editor background, which no single theme variable does. */
    --track: rgba(127, 127, 127, 0.22);
    /* Claude's own terracotta, hardcoded rather than pulled from a theme
       variable — it's the product's colour, the same #D97757 the menu bar app
       tints its asterisk with, and it shouldn't drift when the theme changes. */
    --calm: #d97757;
    /* The warning tiers stay theme-supplied: those are the editor's own
       vocabulary for caution and trouble, and they need to be legible against
       whatever background the theme paints, which a fixed pair can't promise. */
    --warn: var(--vscode-charts-yellow, #d18616);
    --hot: var(--vscode-charts-red, #f14c4c);
    --link: #d97757;
  }
  /* VS Code stamps vscode-light / vscode-dark / vscode-high-contrast on the
     webview body. #D97757 clears 5:1 against a dark editor but only 3.2:1
     against white, which is under the bar for 11px text — light themes get the
     same hue walked down in lightness rather than a different colour. */
  body.vscode-light { --link: #b4552f; }
  body.vscode-high-contrast { --link: #f0a184; }
  * { box-sizing: border-box; }
  body {
    margin: 0;
    padding: 14px 16px 16px;
    box-sizing: border-box; min-height: 100vh; display: flex; flex-direction: column;
    font-family: var(--vscode-font-family);
    font-size: var(--vscode-font-size);
    color: var(--vscode-foreground);
    user-select: none;
  }
  .muted { color: var(--vscode-descriptionForeground); }

  .view-tabs { display: flex; flex-wrap: wrap; gap: 8px; padding: 0 0 8px; border-bottom: 1px solid var(--vscode-widget-border, var(--track)); }
  button.view-tab { flex: 0 0 auto; margin: 0; padding: 8px; color: var(--vscode-descriptionForeground); border-radius: 8px; font-size: 12px; }
  button.view-tab[aria-pressed="true"] { color: var(--vscode-foreground); background: var(--vscode-list-activeSelectionBackground, var(--track)); font-weight: 600; }
  button.view-tab:hover { background: var(--vscode-toolbar-hoverBackground, var(--track)); text-decoration: none; }
  button.view-tab:focus-visible { outline: 1px solid var(--vscode-focusBorder); outline-offset: -1px; }

  .meter { position: relative; height: 6px; border-radius: 99px; background: var(--track); overflow: hidden; }
  .meter > i {
    position: absolute; inset: 0 auto 0 0;
    width: 0;
    border-radius: 99px;
    background: var(--calm);
    transition: width 420ms cubic-bezier(.2,.8,.2,1), background-color 420ms ease;
  }
  .warn .meter > i { background: var(--warn); }
  .hot .meter > i { background: var(--hot); }

  /* Hero — the 5-hour window, the one that actually runs out mid-task. */
  .hero { margin-bottom: 4px; }
  .hero .top { display: flex; align-items: baseline; justify-content: space-between; gap: 8px; }
  .hero .pct {
    font-size: 30px; line-height: 1.05; font-weight: 600;
    letter-spacing: -0.02em; font-variant-numeric: tabular-nums;
  }
  .hero .pct small { font-size: 15px; font-weight: 500; margin-left: 1px; opacity: .55; }
  .hero .name { font-size: 11px; text-transform: uppercase; letter-spacing: .09em; }
  .hero .meter { height: 8px; margin: 9px 0 6px; }
  .hero.warn .pct { color: var(--warn); }
  .hero.hot .pct { color: var(--hot); }
  /* Time, not usage: neutral so it never reads as a second usage figure, and
     it keeps that colour when the usage bar above turns warn or hot. */
  .hero .meter.clock, .row .meter.clock { height: 4px; margin: 4px 0 6px; }
  .meter.clock > i { background: var(--vscode-descriptionForeground); opacity: .7; }
  .provider { padding: 16px 0; border-bottom: 1px solid var(--vscode-widget-border, var(--track)); }
  .provider-head { display: flex; align-items: center; gap: 8px; margin-bottom: 16px; }
  .provider-head img { width: 20px; height: 20px; object-fit: contain; }
  .provider-head strong { flex: 1; font-size: 13px; font-weight: 600; }
  button.provider-launch { margin: 0; padding: 4px 8px; border: 1px solid var(--vscode-button-border, var(--track)); border-radius: 4px; color: var(--vscode-foreground); font-size: 12px; }
  button.provider-launch:hover { background: var(--vscode-toolbar-hoverBackground, var(--track)); text-decoration: none; }
  button.provider-launch:focus-visible { outline: 1px solid var(--vscode-focusBorder); outline-offset: 2px; }
  .provider .row + .row { margin-top: 16px; }
  .provider .note { line-height: 1.4; }
  .cursor-logo { display: block; width: 48px; height: 48px; margin: 24px auto; border-radius: 11px; }
  .codex-logo { display: block; width: 48px; height: 48px; margin: 24px auto; }
  .vscode-light .codex-logo { filter: invert(1); }
  .note { font-size: 12px; }
  button.fold { width: 100%; margin: 0; padding: 6px 0; }
  .row.codex .meter > i { background: var(--vscode-foreground); }
  .row.codex .meter.clock > i { background: var(--vscode-descriptionForeground); }
  .row.cursor .meter > i { background: #fff; }
  .row.cursor .meter.clock > i { background: var(--vscode-descriptionForeground); }
  .hero .foot { display: flex; justify-content: space-between; gap: 8px; font-size: 11px; }
  .hero .foot span { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }

  hr { border: none; border-top: 1px solid var(--vscode-widget-border, var(--track)); margin: 14px 0 12px; }

  .row + .row { margin-top: 12px; }
  .row .top { display: flex; align-items: baseline; justify-content: space-between; gap: 8px; margin-bottom: 5px; }
  .row .name { font-size: 12px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .row .pct { font-size: 12px; font-weight: 600; font-variant-numeric: tabular-nums; }
  .row.warn .pct { color: var(--warn); }
  .row.hot .pct { color: var(--hot); }
  .row .foot { margin-top: 5px; font-size: 11px; display: flex; justify-content: space-between; gap: 8px; }
  .row .foot span { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }

  /* Bling switch: a full-width row so it reads as a setting, not a link. */
  button.cursor-cli {
    margin: 14px 0 0; padding: 6px 8px; width: 100%; color: var(--vscode-foreground); font-size: 12px;
    border: 1px solid var(--track); border-radius: 4px;
    display: flex; align-items: center; justify-content: flex-start; gap: 8px; padding-left: calc(50% - 38px);
  }
  button.cursor-cli img { width: 16px; height: 16px; flex: none; object-fit: contain; }
  button.cursor-cli.copilot { justify-content: center; padding-left: 8px; }
  button.cursor-cli + button.cursor-cli { margin-top: 6px; }
  button.cursor-cli:hover { text-decoration: none; }
  button.cursor-cli.primary { background: #d97757; border-color: #d97757; color: #fff; font-weight: 600; }
  button.cursor-cli.primary:hover { background: #c96a4b; border-color: #c96a4b; }
  button.bling {
    margin: 14px 0 0; padding: 6px 0; width: 100%; display: flex; align-items: center; justify-content: space-between;
    color: var(--vscode-foreground); font-size: 12px;
  }
  button.bling:hover { text-decoration: none; background: none; }
  .bling .sw { width: 28px; height: 16px; border-radius: 99px; background: var(--track); position: relative; flex: none; transition: background .15s; }
  .bling .sw i { position: absolute; top: 2px; left: 2px; width: 12px; height: 12px; border-radius: 99px; background: var(--vscode-foreground); transition: left .15s; }
  .bling.on .sw { background: var(--link); }
  .bling.on .sw i { left: 14px; background: var(--vscode-editor-background, #fff); }
  .footer { margin-top: 16px; display: flex; align-items: center; justify-content: space-between; gap: 8px; font-size: 11px; }
  button {
    font: inherit; font-size: 11px; color: var(--link);
    background: none; border: none; padding: 2px 4px; margin: -2px -4px;
    border-radius: 4px; cursor: pointer;
  }
  button:hover { color: var(--link); background: var(--vscode-toolbar-hoverBackground); text-decoration: underline; }
  button:focus-visible { outline: 1px solid var(--vscode-focusBorder); outline-offset: 0; }

  /* One line, dot + phrase. It sits above the footer rather than inside it so
     the "is it live" answer isn't competing with the refresh control. */
  .deploy {
    margin-top: 14px; display: inline-flex; align-items: center; gap: 7px;
    font-size: 11px; color: var(--vscode-descriptionForeground);
  }
  .deploy .dot { width: 7px; height: 7px; border-radius: 99px; flex: none; background: var(--vscode-charts-green, #3fb950); }
  .deploy.idle .dot { background: var(--track); }
  .deploy.run .dot { background: var(--warn); animation: breathe 1.4s ease-in-out infinite; }
  .deploy.fail .dot { background: var(--hot); }
  .deploy.fail { color: var(--hot); }
  @keyframes breathe { 50% { opacity: .3; } }

  /* Recent sessions — the same transcripts "claude --resume" reads, newest
     first. A row is a button because it starts a terminal; it just doesn't
     want the link colour the footer's buttons carry. */
  .shead { font-size: 11px; text-transform: uppercase; letter-spacing: .09em; margin-bottom: 7px; }
  .ses {
    display: flex; align-items: center; gap: 8px;
    width: calc(100% + 12px); margin: 0 -6px; padding: 5px 6px;
    text-align: left; color: var(--vscode-foreground);
  }
  .ses:hover { color: var(--vscode-foreground); text-decoration: none; background: var(--vscode-toolbar-hoverBackground); }
  .ses svg { flex: none; opacity: .55; }
  .ses:hover svg { opacity: 1; color: var(--link); }
  /* min-width: 0 is what lets the flex item shrink below its text width, which
     is the only way the ellipsis ever appears in a flex row. */
  .ses .t { flex: 1; min-width: 0; font-size: 12px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .ses .w { flex: none; font-size: 11px; font-variant-numeric: tabular-nums; }

  .notice { display: flex; gap: 9px; align-items: flex-start; font-size: 12px; line-height: 1.45; }
  .notice svg { flex: none; margin-top: 1px; color: var(--warn); }
  .notice p { margin: 0 0 4px; }

  /* A skeleton, not a spinner: the layout it settles into is already visible,
     so the first reading lands without the panel jumping. */
  .skeleton { opacity: .4; }
  .skeleton .meter > i { width: 0; }
  /* Logo sits above everything, centered. */
  /* Root stretches to the panel's height; the footer block is pushed to the bottom. */
  #root { flex: 1; display: flex; flex-direction: column; }
  .bottom { margin-top: auto; padding-top: 16px; }
  .logo { display: block; flex: none; width: 60px; height: 60px; margin: 10px auto 32px; animation: logo-pulse 4s ease-in-out infinite; }
  @keyframes logo-spin { to { rotate: 360deg; } }
  @keyframes logo-pulse { 0%, 100% { scale: 1; } 50% { scale: 1.06; } }
  @media (prefers-reduced-motion: reduce) { .logo { animation: none; } }
</style>
</head>
<body>
<div id="root"></div>
<script nonce="${nonce}">
  const vscode = acquireVsCodeApi();
  const root = document.getElementById('root');

  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  // Same thresholds as the menu bar app and the status bar item, so a colour
  // means one thing across all three surfaces.
  const level = (p) => (p >= 90 ? 'hot' : p >= 75 ? 'warn' : '');

  // The fill width is carried as data and applied through CSSOM below, NOT as a
  // style attribute here. style-src carries a nonce, and a nonce makes the
  // browser ignore 'unsafe-inline' — which is the only thing that ever permits
  // inline style ATTRIBUTES, since nonces can't be written on one. A
  // style="width:7%" is therefore dropped outright and every meter reads empty.
  // CSP does not police CSSOM, so el.style.width is allowed.
  const meter = (p) => '<div class="meter"><i data-pct="' + Math.min(100, p) + '"></i></div>';

  // How far through the limit's window we are: full means the reset has arrived.
  const HOUR_MS = 60 * 60 * 1000;
  const windowMs = (kind) => (kind === 'session' ? 5 : kind === 'day' ? 24 : kind === 'month' ? 31 * 24 : 7 * 24) * HOUR_MS;
  const elapsedPct = (resetsAt, span) =>
    Math.max(0, Math.min(100, (1 - (resetsAt - Date.now()) / span) * 100));
  const clockHtml = (limit) =>
    limit.resetsAt
      ? '<div class="meter clock" data-resets="' + limit.resetsAt + '" data-span="' + windowMs(limit.kind) + '">' +
        '<i data-pct="' + elapsedPct(limit.resetsAt, windowMs(limit.kind)) + '"></i></div>'
      : '';
  ${remainingText.toString()}

  // A limit with no window running has no reset time; drop the line rather than
  // leave an empty one holding space open.
  const footHtml = (limit) =>
    limit.reset || limit.remaining
      ? '<div class="foot muted"><span>' + esc(limit.reset || '') + '</span>' +
        '<span class="left">' + esc(limit.remaining || '') + '</span></div>'
      : '';

  function heroHtml(limit) {
    return '<div class="hero ' + level(limit.percent) + '">' +
      '<div class="top"><div class="pct">' + Math.round(limit.percent) + '<small>%</small></div>' +
      '<div class="name muted">' + esc(limit.label) + '</div></div>' +
      meter(limit.percent, limit.kind) + clockHtml(limit) + footHtml(limit) + '</div>';
  }

  const provider = (name, icon, action, content) =>
    '<section class="provider" aria-label="' + esc(name) + ' usage">' +
    '<div class="provider-head"><img src="' + icon + '" alt=""><strong>' + esc(name) + '</strong>' +
    '<button class="provider-launch" data-send="' + action + '" title="Open ' + esc(name) + ' CLI">Open</button></div>' + content + '</section>';

  const views = [['all', 'All'], ['claude', 'Claude'], ['codex', 'ChatGPT'], ['cursor', 'Cursor'], ['copilot', 'Copilot'], ['opencode', 'OpenCode']];
  const savedView = (vscode.getState() || {}).providerView;
  let providerView = views.some((view) => view[0] === savedView) ? savedView : 'all';
  let lastData = null;
  const viewTabs = () => '<nav class="view-tabs" aria-label="Show usage for">' +
    views.map(([id, label]) => '<button class="view-tab" data-view="' + id + '" aria-pressed="' + (providerView === id) + '">' + label + '</button>').join('') + '</nav>';

  const providerBlocks = (data) => {
    const claude = data.error
      ? '<div class="note muted">' + esc(data.error) + '</div>'
      : data.limits.length ? data.limits.map(rowHtml).join('')
      : '<div class="note muted">' + (data.loading ? 'Loading usage…' : 'No usage reported yet') + '</div>';
    const chatgpt = data.codex.length ? data.codex.map(rowHtml).join('')
      : '<div class="note muted">' + esc(data.codexNote || 'No limits reported yet') + '</div>';
    const cursor = data.cursor ? data.cursor.map(rowHtml).join('')
      : '<div class="note muted">' + esc(data.cursorNote || 'Loading Cursor usage…') + '</div>';
    const copilot = data.copilot.length ? data.copilot.map(rowHtml).join('')
      : '<div class="note muted">' + esc(data.copilotNote || 'No limits reported yet') + '</div>';
    const blocks = [
      ['claude', 'Claude', data.claudeIcon, claude],
      ['codex', 'ChatGPT', data.codexIcon, chatgpt],
      ['cursor', 'Cursor', data.cursorIcon, cursor],
      ['copilot', 'Copilot', data.copilotIcon, copilot],
      ['opencode', 'OpenCode', data.opencodeIcon, '<div class="note muted">Usage limits depend on the selected provider and are not available here.</div>'],
    ];
    return blocks.filter(([id]) => providerView === 'all' || providerView === id)
      .map(([id, name, icon, content]) => provider(name, icon, id, content)).join('');
  };

  function rowHtml(limit) {
    return '<div class="row ' + level(limit.percent) + (limit.cls ? ' ' + limit.cls : '') + '">' +
      '<div class="top"><div class="name">' + esc(limit.label) + '</div>' +
      '<div class="pct">' + (limit.pctText || Math.round(limit.percent) + '%') + '</div></div>' +
      meter(limit.percent, limit.kind) + clockHtml(limit) + footHtml(limit) + '</div>';
  }

  // No row at all when there's nothing to say — a repo with no Actions, or no
  // GitHub remote, shouldn't hold empty space open.
  const deployHtml = (d) =>
    d && d.text
      ? '<button class="deploy ' + (d.level || '') + '" data-send="deploy" title="Open the run on GitHub">' +
        '<span class="dot"></span><span>' + esc(d.text) + '</span></button>'
      : '';

  // The whole block drops out when there's nothing recorded for this folder —
  // an empty heading would be worse than no heading.
  const sessionsHtml = (list) =>
    list && list.length
      ? '<hr><div class="shead muted">Recent sessions</div>' +
        list
          .map(
            (s) =>
              '<button class="ses" data-send="resume:' + esc(s.id) + '" ' +
              'title="Resume — ' + esc(s.title) + '">' +
              '<svg width="12" height="12" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">' +
              '<path d="M8 2.5a5.5 5.5 0 1 0 5.32 6.9.75.75 0 0 1 1.45.38A7 7 0 1 1 8 1a6.97 6.97 0 0 1 4.5 1.64' +
              'V1.75a.75.75 0 0 1 1.5 0v3.5a.75.75 0 0 1-.75.75h-3.5a.75.75 0 0 1 0-1.5h1.86A5.48 5.48 0 0 0 8 2.5Z"/>' +
              '</svg>' +
              '<span class="t">' + esc(s.title) + '</span>' +
              '<span class="w muted">' + esc(s.when) + '</span>' +
              '</button>'
          )
          .join('')
      : '';

  const blingHtml = (on) =>
    '<button class="bling' + (on ? ' on' : '') + '" data-send="bling" role="switch" aria-checked="' + !!on + '" ' +
    'title="' + '${HAS_ISLAND ? 'Show a notch alert' : 'Pop a ringing alert'}' + ' after every Claude reply">' +
    '<span class="lbl">' + '${HAS_ISLAND ? 'Island' : 'Bling'}' + ' on replies</span><span class="sw"><i></i></span></button>';

  const codingHtml = (on) => on === null ? '' :
    '<button class="bling' + (on ? ' on' : '') + '" data-send="coding" role="switch" aria-checked="' + !!on + '" ' +
    'title="Keep Claude usage on the notch">' +
    '<span class="lbl">Coding mode</span><span class="sw"><i></i></span></button>';

  const footerHtml = (data) =>
    '<div class="bottom">' +
    codingHtml(data.coding) +
    blingHtml(data.bling) +
    deployHtml(data.deploy) +
    '<div class="footer"><span class="muted">' + esc(data.updated) + '</span>' +
    '<button data-send="refresh">Refresh</button></div></div>';

  /// Applies every meter's fill after the markup lands. Deferred a frame so the
  /// element is laid out at width 0 first and the CSS transition has something
  /// to animate from — set in the same tick and it would jump.
  function paint() {
    requestAnimationFrame(() => {
      for (const fill of root.querySelectorAll('.meter > i')) {
        fill.style.width = fill.dataset.pct + '%';
      }
    });
  }

  function render(data) {
    lastData = data;
    root.innerHTML = viewTabs() + providerBlocks(data) + sessionsHtml(data.sessions) + footerHtml(data);
    paint();
  }

  // Usage only changes on a poll, but the clock moves on its own, so the bar
  // and countdown tick here. One refresh when the window ends, not a wait for
  // the next poll to bring the fresh window in.
  let refreshedFor = null;
  function tick() {
    for (const clock of root.querySelectorAll('.meter.clock')) {
      const resetsAt = Number(clock.dataset.resets);
      clock.firstElementChild.style.width = elapsedPct(resetsAt, Number(clock.dataset.span)) + '%';
      const left = clock.parentElement.querySelector('.left');
      if (left) left.textContent = remainingText(resetsAt);
      if (Date.now() >= resetsAt && refreshedFor !== resetsAt) {
        refreshedFor = resetsAt;
        vscode.postMessage('refresh');
      }
    }
  }
  setInterval(tick, 30000);

  root.addEventListener('click', (event) => {
    const tab = event.target.closest('[data-view]');
    if (tab) {
      providerView = tab.dataset.view;
      vscode.setState({ ...(vscode.getState() || {}), providerView });
      render(lastData);
      const selected = root.querySelector('[data-view="' + providerView + '"]');
      if (selected) selected.focus();
      return;
    }
    const button = event.target.closest('[data-send]');
    if (!button) return;
    vscode.postMessage(button.dataset.send);
  });

  window.addEventListener('message', (event) => render(event.data));
  root.innerHTML = '<div class="note muted">Loading usage…</div>';
</script>
</body>
</html>`;
}

// MARK: - rendering

function renderBadge() {
    const view = panel && panel.view;
    if (!view) return;
    const session = sessionLimit();
    if (state.error || !session) {
        view.badge = undefined;
        return;
    }
    // Activity bar badges are numeric only — no "%" and, since 0 hides the
    // badge entirely, no mark at all on a fresh session window. The panel and
    // the optional status bar item are where the exact figure lives.
    view.badge = {
        value: Math.round(session.percent),
        tooltip:
            'Claude session ' +
            session.percent +
            '%' +
            (weeklyLimit() ? ' · weekly ' + weeklyLimit().percent + '%' : ''),
    };
}

function renderStatusBar() {
    const config = vscode.workspace.getConfiguration('claudeUsage');
    // An unresolved panel means the activity bar view never came up — most
    // often an extension-host-only restart after the view contribution changed,
    // since VS Code builds the view registry at window load. The status bar is
    // then the only surface left, so show it whatever the setting says rather
    // than run with nothing on screen at all.
    if (!config.get('showStatusBar', false) && panel && panel.view) {
        if (item) {
            item.dispose();
            item = null;
        }
        return;
    }
    if (!item) buildItem();
    if (!item) return;

    if (state.error) {
        item.text = '$(pulse) –';
        item.backgroundColor = undefined;
    } else if (sessionLimit()) {
        const session = sessionLimit();
        const weekly = weeklyLimit();
        let text = '$(pulse) ' + session.percent + '%';
        if (config.get('showWeekly', false) && weekly) {
            text += ' · wk ' + weekly.percent + '%';
        }
        item.text = text;
        item.backgroundColor =
            session.percent >= 90
                ? new vscode.ThemeColor('statusBarItem.errorBackground')
                : session.percent >= 75
                ? new vscode.ThemeColor('statusBarItem.warningBackground')
                : undefined;
    } else {
        item.text = state.loading ? '$(pulse) …' : '$(pulse) –';
        item.backgroundColor = undefined;
    }

    const tip = new vscode.MarkdownString('', true);
    tip.isTrusted = true;
    tip.appendMarkdown('**Claude plan usage**\n\n');
    if (state.error) {
        tip.appendMarkdown('$(warning) ' + state.error + '\n\n');
    } else {
        for (const limit of state.limits) {
            const reset = resetText(limit.resets_at);
            tip.appendMarkdown(
                '- ' + labelFor(limit) + ' — **' + limit.percent + '%**' + (reset ? '  \n  _' + reset + '_' : '') + '\n'
            );
        }
        tip.appendMarkdown('\n');
    }
    tip.appendMarkdown('_' + updatedText() + '_\n\n');
    tip.appendMarkdown('[Refresh](command:claudeUsage.refresh) · [Usage settings](' + SETTINGS_URL + ')');
    item.tooltip = tip;
    item.show();
}

function render() {
    renderBadge();
    renderStatusBar();
    if (panel) panel.post();
}

/// Alignment is fixed when a status bar item is created, so moving ends means
/// throwing the old item away and making a new one.
function buildItem() {
    if (item) item.dispose();
    const config = vscode.workspace.getConfiguration('claudeUsage');
    const alignment =
        config.get('position', 'left') === 'right'
            ? vscode.StatusBarAlignment.Right
            : vscode.StatusBarAlignment.Left;
    item = vscode.window.createStatusBarItem(alignment, config.get('priority', 100));
    item.command = 'claudeUsage.refresh';
    item.name = 'Claude plan usage';
    item.text = '$(pulse) …';
    item.show();
}

const ISLAND_FRESH_MS = 60 * 1000;

async function fetchUsage() {
    if (state.loading) return;
    state.loading = true;
    render();
    try {
        const token = await accessToken();
        if (!token) throw new Error('No Claude Code login found — run `claude` once');
        const data = await getUsage(token);
        state.limits = (Array.isArray(data.limits) ? data.limits : []).filter((limit) => !isFable(limit));
        state.error = null;
        state.updatedAt = Date.now();
        writeIslandUsage();
    } catch (err) {
        state.error = err && err.message ? err.message : String(err);
    } finally {
        state.loading = false;
        render();
    }
}

/// The island only shows what is on disk, so keep that about a minute old. Every window
/// shares the file, so whichever looks first fetches and the rest skip.
async function freshenIsland() {
    if (!HAS_ISLAND || !fs.existsSync(CODING_FLAG)) return;
    const file = path.join(os.homedir(), 'bling', 'usage.json');
    try {
        if (Date.now() - fs.statSync(file).mtimeMs < ISLAND_FRESH_MS) return;
    } catch (_) { /* not written yet */ }
    await fetchUsage();
    if (!state.error) return;
    // Back off for 5 minutes in every window (rate limit, expired login).
    const later = new Date(Date.now() + 4 * ISLAND_FRESH_MS);
    try { fs.utimesSync(file, later, later); } catch (_) {}
}

async function refresh() {
    if (state.loading) return;
    await fetchUsage();
    // Separate from the usage try/catch above: a GitHub outage must not be
    // reported as a usage error, and vice versa.
    await refreshSessions();
    await refreshDeploy();
    render();
    // Slow on a cold cache (~30s), so it never holds the rest of the panel up.
    refreshCodex().then(render);
    refreshCopilot().then(render);
    refreshCursor().then(render);
}

/// Opens a terminal in the workspace root and starts a session in it. Always a
/// fresh terminal rather than reusing the active one — that one may be busy, and
/// typing into a running process would be worse than an extra tab.
function launchSession(flags = '') {
    const config = vscode.workspace.getConfiguration('claudeUsage');
    startTerminal(
        config.get('launchCommand', 'claude --dangerously-skip-permissions') + flags,
        config.get('launchTerminalName', 'claude')
    );
}

function launchCodex() {
    const config = vscode.workspace.getConfiguration('claudeUsage');
    startTerminal(config.get('codexCommand', 'codex "handover"'), 'chatgpt');
}

function launchOpenCode() {
    startTerminal('opencode', 'opencode');
}

function launchCopilot() {
    startTerminal('copilot', 'copilot');
}

/// Fallback for when Claude Code hits its limit. Runs cur, the Claude Code-style
/// front end over cursor-agent (cursor-bridge/cur.mjs). The model is passed explicitly
/// because `agent` otherwise uses whatever its config last held, and a bad or
/// unavailable id makes it exit with an error rather than silently picking
/// another model. Subagents follow it via exploreSubagentModel: "inherit" in
/// ~/.cursor/cli-config.json.
function launchCursor() {
    const config = vscode.workspace.getConfiguration('claudeUsage');
    startTerminal(
        config.get('cursorCommand', 'cur --model claude-opus-5-5-medium'),
        'cursor · claude',
        true
    );
}

/// Shared by the new-session button and by resuming, so a resumed session gets
/// the same scrubbed environment a fresh one does.
/// direct runs the command as the terminal's own process, so no prompt or typed
/// command appears above it. The terminal closes when the command exits.
function startTerminal(command, name, direct) {
    const folders = vscode.workspace.workspaceFolders;
    // Multi-root takes the first folder; that's where a repo-wide session
    // belongs, and CLAUDE.md is read from the directory it starts in.
    const cwd = folders && folders.length ? folders[0].uri.fsPath : undefined;

    // If VS Code was itself launched from inside a Claude Code session (say, a
    // `code .` in its terminal), the window inherits that session's marker
    // variables and hands them to every terminal it spawns — the new session
    // then reads as a CHILD of the old one and stops saving its transcript.
    // Setting a key to null in TerminalOptions.env removes it. Matched by
    // pattern rather than a hardcoded list so new markers are covered too;
    // anything the shell profile sets is re-applied after this.
    const scrubbed = {};
    for (const key of Object.keys(process.env)) {
        if (/^CLAUDE(CODE)?(_|$)/.test(key)) scrubbed[key] = null;
    }

    // Todo tools (the live orange checklist) are opt-in in Claude Code 2.1.x and
    // off unless this is set. Applied AFTER the scrub above, which would
    // otherwise strip it along with every other CLAUDE_* variable.
    scrubbed.CLAUDE_CODE_ENABLE_TODO_TOOLS = '1';

    const terminal = vscode.window.createTerminal({
        name: name || 'claude',
        cwd: cwd,
        iconPath: new vscode.ThemeIcon('sparkle'),
        env: scrubbed,
        ...(direct ? { shellPath: '/bin/zsh', shellArgs: ['-ilc', 'exec ' + command] } : {}),
    });
    terminal.show();
    if (!direct) terminal.sendText(command, true);
}

// MARK: - push everything to GitHub

/// Git output goes to its own channel rather than a notification — a failed
/// push says why in several lines (rejected non-fast-forward, hook output, an
/// SSH error), and a toast truncates all of it.
function gitLog(line) {
    if (!output) output = vscode.window.createOutputChannel(GIT_OUTPUT_NAME);
    output.appendLine(line);
}

/// git writes progress and most of its complaints to stderr even on success,
/// so stderr is logged always and only used as the error message when the
/// process actually exits non-zero.
function git(args, cwd, quiet) {
    return new Promise((resolve, reject) => {
        if (!quiet) gitLog('$ git ' + args.join(' '));
        execFile('git', args, { cwd, timeout: 120000, maxBuffer: 4 * 1024 * 1024 }, (err, stdout, stderr) => {
            const out = String(stdout || '').trim();
            const errOut = String(stderr || '').trim();
            if (!quiet && out) gitLog(out);
            if (!quiet && errOut) gitLog(errOut);
            if (err) return reject(new Error(errOut || out || err.message || 'git failed'));
            resolve(out);
        });
    });
}

/// The repo the button acts on: the active editor's workspace folder when
/// there is one, otherwise the first. `--show-toplevel` rather than the folder
/// itself, so a workspace opened on a subdirectory still commits the whole repo
/// — which is what "all existing changes" means.
async function repoRoot(quiet) {
    const folders = vscode.workspace.workspaceFolders;
    if (!folders || !folders.length) throw new Error('No folder is open in this window');
    const active = vscode.window.activeTextEditor;
    const folder = (active && vscode.workspace.getWorkspaceFolder(active.document.uri)) || folders[0];
    return git(['rev-parse', '--show-toplevel'], folder.uri.fsPath, quiet);
}

/// "Update claude-usage" for one top-level folder, "Update 3 folders" past
/// that — a starting point to edit, not a message to accept blindly. The input
/// box it lands in is also the confirmation step: cancelling it cancels the push.
function defaultMessage(files) {
    const areas = [...new Set(files.map((line) => line.slice(3).replace(/^"|"$/g, '').split('/')[0]))];
    if (areas.length === 1) return 'Update ' + areas[0];
    return 'Update ' + files.length + ' files across ' + areas.length + ' folders';
}

/// Stage everything, commit, push. Deliberately one button and one confirm
/// rather than a silent one-click: pushing is outward-facing and irreversible
/// in the way a local commit is not.
async function pushAll() {
    let cwd;
    try {
        cwd = await repoRoot();
    } catch (err) {
        return vscode.window.showErrorMessage('Claude Usage: ' + err.message);
    }

    let branch = '';
    let files = [];
    let ahead = 0;
    let upstream = null;
    try {
        branch = await git(['rev-parse', '--abbrev-ref', 'HEAD'], cwd);
        files = (await git(['status', '--porcelain'], cwd)).split('\n').filter(Boolean);
        try {
            upstream = await git(['rev-parse', '--abbrev-ref', '--symbolic-full-name', '@{u}'], cwd);
            ahead = Number(await git(['rev-list', '--count', '@{u}..HEAD'], cwd)) || 0;
        } catch (_) {
            // No upstream yet — the push below sets one.
            upstream = null;
        }
    } catch (err) {
        return failed('Could not read the repo', err);
    }

    if (branch === 'HEAD') {
        return vscode.window.showErrorMessage('Claude Usage: detached HEAD — check out a branch first.');
    }
    if (!files.length && !ahead && upstream) {
        return vscode.window.showInformationMessage(
            'Nothing to push — working tree clean and ' + branch + ' matches ' + upstream + '.'
        );
    }

    const target = upstream || 'origin/' + branch;
    let message = null;
    if (files.length) {
        message = await vscode.window.showInputBox({
            title: 'Push all changes to ' + target,
            prompt:
                files.length +
                (files.length === 1 ? ' file' : ' files') +
                ' will be staged and committed' +
                (ahead ? ', on top of ' + ahead + ' unpushed commit' + (ahead === 1 ? '' : 's') : ''),
            value: defaultMessage(files),
            ignoreFocusOut: true,
            validateInput: (text) => (text.trim() ? null : 'A commit message is required'),
        });
        if (message === undefined) return; // cancelled
    } else {
        const go = await vscode.window.showWarningMessage(
            'Push ' + ahead + ' commit' + (ahead === 1 ? '' : 's') + ' to ' + target + '?',
            { modal: true },
            'Push'
        );
        if (go !== 'Push') return;
    }

    await vscode.window.withProgress(
        { location: vscode.ProgressLocation.Notification, title: 'Pushing to ' + target, cancellable: false },
        async (progress) => {
            try {
                if (message) {
                    progress.report({ message: 'staging…' });
                    await git(['add', '-A'], cwd);
                    progress.report({ message: 'committing…' });
                    await git(['commit', '-m', message.trim()], cwd);
                }
                progress.report({ message: 'pushing…' });
                // -u only when there is no upstream: it is what creates the
                // tracking link for a branch that has never been pushed.
                await git(upstream ? ['push'] : ['push', '-u', 'origin', branch], cwd);
            } catch (err) {
                return failed('Push failed', err);
            }
            const pushed = (message ? 1 : 0) + ahead;
            vscode.window.showInformationMessage(
                'Pushed ' + pushed + ' commit' + (pushed === 1 ? '' : 's') + ' to ' + target + '.'
            );
            // The run is registered a beat after the push returns; from there
            // refreshDeploy keeps its own 15s beat until it goes green.
            setTimeout(() => refreshDeploy().then(render), 4000);
        }
    );
}

function failed(headline, err) {
    const first = String(err && err.message ? err.message : err).split('\n')[0];
    vscode.window.showErrorMessage('Claude Usage: ' + headline + ' — ' + first, 'Show log').then((choice) => {
        if (choice === 'Show log' && output) output.show(true);
    });
}

// MARK: - the deploy row

/// One line: a coloured dot and "Deployed 4m ago". The run's own page is a
/// click away, so nothing here tries to restate what GitHub already shows —
/// the panel's job is only to say whether the push landed.
///
/// Public-repo reads work unauthenticated (60/hr per IP, and this polls 12×);
/// the gh token is used when it's there purely to raise that ceiling.
function ghToken() {
    return new Promise((resolve) => {
        // The extension host inherits a login shell's PATH only sometimes, so
        // Homebrew's own path is tried when a bare `gh` isn't found.
        const tryOne = (bin) =>
            execFile(bin, ['auth', 'token'], { timeout: 5000 }, (err, stdout) => {
                if (!err) return resolve(String(stdout).trim() || null);
                if (bin === 'gh') return tryOne('/opt/homebrew/bin/gh');
                resolve(null);
            });
        tryOne('gh');
    });
}

function ownerRepo(remote) {
    const match = String(remote).match(/github\.com[:/]([^/]+)\/(.+?)(?:\.git)?$/);
    return match ? { owner: match[1], repo: match[2] } : null;
}

function latestRun(id, token) {
    return new Promise((resolve, reject) => {
        const headers = {
            Accept: 'application/vnd.github+json',
            'User-Agent': 'claude-usage-vscode',
        };
        if (token) headers.Authorization = 'Bearer ' + token;
        const req = https.request(
            {
                host: GITHUB_HOST,
                path: '/repos/' + id.owner + '/' + id.repo + '/actions/runs?per_page=1',
                method: 'GET',
                headers,
                timeout: 15000,
            },
            (res) => {
                let body = '';
                res.on('data', (chunk) => (body += chunk));
                res.on('end', () => {
                    if (res.statusCode !== 200) return reject(new Error('HTTP ' + res.statusCode));
                    try {
                        const runs = JSON.parse(body).workflow_runs;
                        resolve(Array.isArray(runs) && runs.length ? runs[0] : null);
                    } catch (_) {
                        reject(new Error('Unreadable response'));
                    }
                });
            }
        );
        req.on('timeout', () => req.destroy(new Error('Timed out')));
        req.on('error', reject);
        req.end();
    });
}

function agoText(iso) {
    const mins = Math.floor((Date.now() - new Date(iso).getTime()) / 60000);
    if (!isFinite(mins) || mins < 1) return 'just now';
    if (mins < 60) return mins + 'm ago';
    const hours = Math.floor(mins / 60);
    if (hours < 24) return hours + 'h ago';
    return Math.floor(hours / 24) + 'd ago';
}

/// A repo with no Actions, or no GitHub remote at all, leaves the row out
/// entirely rather than showing an empty placeholder.
async function refreshDeploy() {
    if (deployTimer) clearTimeout(deployTimer);
    let run = null;
    let head = null;
    try {
        const cwd = await repoRoot(true);
        const id = ownerRepo(await git(['remote', 'get-url', 'origin'], cwd, true));
        if (!id) throw new Error('not a GitHub remote');
        head = await git(['rev-parse', 'HEAD'], cwd, true);
        run = await latestRun(id, await ghToken());
    } catch (_) {
        deploy = { text: null, level: null, url: null };
        return;
    }
    if (!run) {
        deploy = { text: null, level: null, url: null };
        return;
    }

    const running = run.status !== 'completed';
    const ok = run.conclusion === 'success';
    // A run that deployed a different commit than the one checked out means
    // what's on screen locally isn't what's on the site yet.
    const stale = !running && ok && head && run.head_sha !== head;
    deploy = {
        url: run.html_url,
        level: running ? 'run' : ok ? (stale ? 'idle' : '') : 'fail',
        text: running
            ? 'Deploying…'
            : !ok
            ? 'Deploy failed'
            : stale
            ? 'Not pushed'
            : 'Live · ' + agoText(run.updated_at),
    };
    // A run in flight finishes in well under the usage poll interval, so it
    // gets its own short beat — otherwise "Deploying…" would sit there for
    // five minutes after the deploy was already green.
    if (running) {
        deployTimer = setTimeout(() => refreshDeploy().then(render), 15000);
    }
}

function restartTimer() {
    if (timer) clearInterval(timer);
    const seconds = vscode.workspace.getConfiguration('claudeUsage').get('pollSeconds', 300);
    timer = setInterval(refresh, Math.max(60, seconds) * 1000);
    if (islandTimer) clearInterval(islandTimer);
    islandTimer = setInterval(freshenIsland, 15000);
}

function activate(context) {
    panel = new UsagePanel(context.extensionUri);

    context.subscriptions.push(
        vscode.window.registerWebviewViewProvider('claudeUsage.limits', panel, {
            // Keeps the view alive while the sidebar is collapsed. The activity
            // bar badge hangs off the WebviewView object, so without retention
            // VS Code tears it down the moment the panel is hidden — dropping
            // the number off the icon exactly when the panel isn't there to
            // show it, which is when the badge is the only indicator left.
            webviewOptions: { retainContextWhenHidden: true },
        }),
        { dispose: () => item && item.dispose() },
        { dispose: () => output && output.dispose() },
        vscode.commands.registerCommand('claudeUsage.refresh', refresh),
        vscode.commands.registerCommand('claudeUsage.launch', () => launchSession()),
        vscode.commands.registerCommand('claudeUsage.launchCursor', launchCursor),
        vscode.commands.registerCommand('claudeUsage.launchCodex', launchCodex),
        vscode.commands.registerCommand('claudeUsage.launchCopilot', launchCopilot),
        vscode.commands.registerCommand('claudeUsage.launchOpenCode', launchOpenCode),
        vscode.commands.registerCommand('claudeUsage.resumeSession', pickSession),
        vscode.commands.registerCommand('claudeUsage.push', pushAll),
        vscode.commands.registerCommand('claudeUsage.openSettings', () =>
            vscode.env.openExternal(vscode.Uri.parse(SETTINGS_URL))
        ),
        { dispose: () => sessionWatcher && sessionWatcher.close() },
        vscode.workspace.onDidChangeWorkspaceFolders(() => {
            sessionTitles.clear();
            watchSessions();
            refreshSessions().then(render);
        }),
        vscode.workspace.onDidChangeConfiguration((event) => {
            if (event.affectsConfiguration('claudeUsage.pollSeconds')) restartTimer();
            if (event.affectsConfiguration('claudeUsage.recentSessions')) {
                refreshSessions().then(render);
            }
            if (
                event.affectsConfiguration('claudeUsage.position') ||
                event.affectsConfiguration('claudeUsage.priority')
            ) {
                if (item) {
                    item.dispose();
                    item = null;
                }
            }
            render();
        })
    );

    render();
    refresh();
    // Timers first: a throw in the island extras below must not stop the usage polling.
    restartTimer();
    startCodingIsland();
    watchFocus(context);
    watchSessions();
}

function deactivate() {
    if (timer) clearInterval(timer);
    if (islandTimer) clearInterval(islandTimer);
    if (deployTimer) clearTimeout(deployTimer);
    if (sessionWatchTimer) clearTimeout(sessionWatchTimer);
    if (sessionWatcher) sessionWatcher.close();
}

module.exports = { activate, deactivate, USAGE_URL };
