#!/usr/bin/env python3
# Claude Code Stop hook (macOS / Windows / Linux): when ~/bling/enabled exists (toggled from the Claude Usage
# panel), every finished reply shows a short summary of the reply: the notch island on macOS (battery-island/), the
# 8-bit bling window elsewhere or if the island is not built. Never blocks Claude.
import json, os, platform, subprocess, sys

HERE = os.path.dirname(os.path.abspath(__file__))
HOME = os.path.join(os.path.expanduser('~'), 'bling')
WINDOWS = platform.system() == 'Windows'

def alive(pid):
    if WINDOWS:
        # os.kill(pid, 0) would terminate the process on Windows, so ask the OS instead.
        import ctypes
        h = ctypes.windll.kernel32.OpenProcess(0x1000, False, pid)  # PROCESS_QUERY_LIMITED_INFORMATION
        if not h:
            return False
        code = ctypes.c_ulong()
        ctypes.windll.kernel32.GetExitCodeProcess(h, ctypes.byref(code))
        ctypes.windll.kernel32.CloseHandle(h)
        return code.value == 259  # STILL_ACTIVE
    try:
        os.kill(pid, 0)
        return True
    except OSError:
        return False

def ancestors():
    # PIDs above this hook. One of them is the shell of the VS Code terminal running the session,
    # which is how a click on the island finds that tab.
    if WINDOWS:
        return windows_ancestors()
    try:
        rows = subprocess.run(['ps', '-axo', 'pid=,ppid='], capture_output=True, text=True).stdout.split('\n')
        parent = dict(map(int, r.split()) for r in rows if r.strip())
    except (OSError, ValueError):
        return []
    pids, pid = [], os.getpid()
    while pid in parent and parent[pid] > 1:
        pid = parent[pid]
        pids.append(pid)
    return pids

def windows_ancestors():
    import ctypes
    from ctypes import wintypes as w

    class Entry(ctypes.Structure):
        _fields_ = [('size', w.DWORD), ('usage', w.DWORD), ('pid', w.DWORD), ('heap', ctypes.c_void_p),
                    ('module', w.DWORD), ('threads', w.DWORD), ('parent', w.DWORD), ('priority', ctypes.c_long),
                    ('flags', w.DWORD), ('exe', ctypes.c_wchar * 260)]
    k = ctypes.windll.kernel32
    k.CreateToolhelp32Snapshot.restype = w.HANDLE
    snap = k.CreateToolhelp32Snapshot(2, 0)
    e = Entry()
    e.size = ctypes.sizeof(e)
    parent = {}
    ok = k.Process32FirstW(w.HANDLE(snap), ctypes.byref(e))
    while ok:
        parent[e.pid] = e.parent
        ok = k.Process32NextW(w.HANDLE(snap), ctypes.byref(e))
    k.CloseHandle(w.HANDLE(snap))
    pids, pid = [], os.getpid()
    while parent.get(pid, 0) > 4 and parent[pid] not in pids:
        pid = parent[pid]
        pids.append(pid)
    return pids

def project(d):
    # The folder the session was opened in; cwd can wander into a subfolder, which would open a new window.
    return os.environ.get('CLAUDE_PROJECT_DIR') or d.get('cwd', '')

def rich_text(d):
    from summary import rich
    try:
        return rich(d)
    except Exception:
        return ''

def session_name(d):
    # The title Claude Code gives the session, for the island's chip.
    name = ''
    try:
        with open(d['transcript_path'], encoding='utf-8') as f:
            for line in f:
                if '"ai-title"' in line or '"custom-title"' in line:
                    row = json.loads(line)
                    name = row.get('customTitle') or row.get('aiTitle') or name
    except (KeyError, OSError, ValueError):
        pass
    return name or 'New chat'

def to_coding_island(d, title, msg):
    # Coding mode has an island on screen already: hand it the reply instead of opening a second one.
    try:
        if not os.path.exists(os.path.join(HOME, 'coding')) or not alive(int(open(os.path.join(HOME, 'coding.pid')).read())):
            return False
        key = d.get('session_id') or 'reply'
        path = os.path.join(HOME, 'replies', key + '.json')
        with open(path + '.tmp', 'w') as f:
            json.dump({'id': key, 'title': title, 'text': rich_text(d) or msg, 'folder': project(d), 'pids': ancestors(), 'name': session_name(d), 'transcript': d.get('transcript_path', '')}, f)
        os.replace(path + '.tmp', path)
        return True
    except (OSError, ValueError):
        return False

def main():
    if os.environ.get('COMET'):
        return  # Comet shows its own answers
    if not os.path.exists(os.path.join(HOME, 'enabled')):
        return
    lock = os.path.join(HOME, '.ringing')
    try:
        if alive(int(open(lock).read().strip())):
            return  # one alert at a time
    except (OSError, ValueError):
        pass
    sys.path.insert(0, HERE)
    from summary import summarise
    try:
        d = json.load(sys.stdin.buffer)  # utf-8 on Windows too
        # Codex chats display their own replies, including the chat built into Island.
        if d.get('turn_id') or str(d.get('model', '')).startswith('gpt'):
            return
        title, msg = summarise(d)
    except Exception:
        d, title, msg = {}, 'CLAUDE REPLIED!', 'New response.'
    log = open(os.path.join(HOME, 'last.log'), 'w')  # errors from the alert land here
    kw = {'stdin': subprocess.DEVNULL, 'stdout': log, 'stderr': log}
    if WINDOWS:
        kw['creationflags'] = 0x00000008 | 0x00000200  # DETACHED_PROCESS | CREATE_NEW_PROCESS_GROUP
    else:
        kw['start_new_session'] = True
    if platform.system() in ('Darwin', 'Windows') and to_coding_island(d, title, msg):
        return
    island = os.path.join(HERE, '..', 'battery-island', 'island')
    if WINDOWS:
        island = os.path.join(os.environ.get('LOCALAPPDATA', ''), 'Island', 'Island.exe')
    if platform.system() in ('Darwin', 'Windows') and os.path.exists(island):
        session = d.get('session_id', '')
        if session and not WINDOWS:  # a session replaces its own island; other sessions stack
            subprocess.run(['pkill', '-f', 'battery-island/island reply .* %s$' % session])
        cmd = [os.path.abspath(island), 'reply']
        extra = [session]
        kw['env'] = dict(os.environ, ISLAND_PIDS=','.join(map(str, ancestors())))
    else:
        cmd = [sys.executable, os.path.join(HERE, 'bling.py')]
        extra = []
    subprocess.Popen(cmd + [title, msg, project(d)] + extra, **kw)

if __name__ == '__main__':
    main()
