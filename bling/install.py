#!/usr/bin/env python3
# Register the bling hooks (Stop alert, and the island's live status) for Claude Code on this machine (macOS / Windows / Linux).
#   python3 install.py            add or update the hook (points at this repo copy, with this Python)
#   python3 install.py uninstall  remove it
# Turn alerts on/off with the switch in the Claude Usage VS Code panel (it creates/removes ~/bling/enabled).
import json, os, shutil, sys

HERE = os.path.dirname(os.path.abspath(__file__))
SETTINGS = os.path.join(os.path.expanduser('~'), '.claude', 'settings.json')
MARK = 'on_stop.py'

def is_bling(h):
    c = h.get('command', '')
    c = c.replace('\\', '/')
    return MARK in c or 'bling/status.py' in c or 'bling/on-stop.sh' in c  # also drops the old Mac-only shell hook

d = json.load(open(SETTINGS, encoding='utf-8')) if os.path.exists(SETTINGS) else {}
shutil.copy(SETTINGS, SETTINGS + '.bak-bling') if os.path.exists(SETTINGS) else None
hooks = d.setdefault('hooks', {})
for event in list(hooks):
    for entry in hooks[event]:
        entry['hooks'] = [h for h in entry.get('hooks', []) if not is_bling(h)]
    hooks[event] = [e for e in hooks[event] if e.get('hooks')]

def add(event, script):
    # Forward slashes: Claude Code runs hooks through Git Bash on Windows.
    cmd = '"%s" "%s"' % (sys.executable.replace('\\', '/'), os.path.join(HERE, script).replace('\\', '/'))
    hooks.setdefault(event, []).append({'hooks': [{'type': 'command', 'command': cmd, 'timeout': 10}]})

if sys.argv[1:] != ['uninstall']:
    add('Stop', MARK)
    for event in ('UserPromptSubmit', 'PreToolUse', 'Notification', 'Stop', 'SessionEnd'):
        add(event, 'status.py')
    os.makedirs(os.path.join(os.path.expanduser('~'), 'bling'), exist_ok=True)
d['hooks'] = {event: entries for event, entries in hooks.items() if entries}
os.makedirs(os.path.dirname(SETTINGS), exist_ok=True)
json.dump(d, open(SETTINGS, 'w', encoding='utf-8'), indent=2)
print('removed' if sys.argv[1:] == ['uninstall'] else 'hooks installed in ' + SETTINGS)
