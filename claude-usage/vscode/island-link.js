// What the battery-island asks of a VS Code window, over files in ~/bling. Shared by
// claude-usage and claude-terminal, so it takes `vscode` from whichever loads it.
const fs = require('fs');
const os = require('os');
const path = require('path');

module.exports = function listen(vscode, context, launch) {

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
function newSession(launch) {
    const file = path.join(os.homedir(), 'bling', 'new.json');
    setTimeout(() => {
        try {
            if (Date.now() - JSON.parse(fs.readFileSync(file, 'utf8')).at > 10000) return;
            fs.unlinkSync(file);
        } catch (_) {
            return;   // another window has it
        }
        launch();
    }, vscode.window.state.focused ? 0 : 500);
}

/// Tells the island which terminal is in front, so a reply that has been looked at stops
/// waiting as a chip. Only the focused window writes.
function watchLooking() {
    let pid, since;
    const timer = setInterval(async () => {
        const terminal = vscode.window.state.focused && vscode.window.activeTerminal;
        const now = terminal ? await terminal.processId : undefined;
        if (now !== pid) { pid = now; since = Date.now(); }
        if (!pid || !fs.existsSync(path.join(os.homedir(), 'bling', 'coding'))) return;
        try {
            fs.writeFileSync(path.join(os.homedir(), 'bling', 'looking.json'), JSON.stringify({ pid, since, at: Date.now() }));
        } catch (_) { /* the island is optional */ }
    }, 1000);
    context.subscriptions.push({ dispose: () => clearInterval(timer) });
}

    const dir = path.join(os.homedir(), 'bling');
    fs.mkdirSync(dir, { recursive: true });
    const watcher = fs.watch(dir, (_, name) => {
        if (name === 'focus.json') focusSession();
        if (name && /^(send-\d+|interrupt)\.json$/.test(name)) typeIntoSession(name);
        if (name === 'close.json') closeSession();
        if (name === 'new.json') newSession(launch);
    });
    context.subscriptions.push({ dispose: () => watcher.close() });
    watchLooking();
};
