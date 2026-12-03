#!/usr/bin/env python3
# Print the tail of the latest Claude Code conversation for a folder, so Codex can pick it up.
# Usage: handover.py [project_dir] [--n 2]   (--n 2 = the second most recent session)
import glob, json, os, re, sys, time

args = sys.argv[1:]
n = 1
if '--n' in args:
    i = args.index('--n'); n = int(args[i + 1]); del args[i:i + 2]
folder = os.path.abspath(args[0] if args else os.getcwd())
base = os.path.expanduser('~/.claude/projects/')
while True:
    files = glob.glob(base + re.sub(r'[^A-Za-z0-9]', '-', folder) + '/*.jsonl')
    if files or folder == os.path.dirname(folder):
        break
    folder = os.path.dirname(folder)
files.sort(key=os.path.getmtime, reverse=True)
if len(files) < n:
    sys.exit('No Claude session found for this folder.')

out, edited = [], []
for line in open(files[n - 1], encoding='utf8', errors='ignore'):
    try:
        e = json.loads(line)
    except ValueError:
        continue
    if e.get('isMeta') or e.get('isSidechain') or e.get('type') not in ('user', 'assistant'):
        continue
    content = (e.get('message') or {}).get('content')
    if isinstance(content, str):
        content = [{'type': 'text', 'text': content}]
    for c in content or []:
        if c.get('type') == 'text':
            text = re.sub(r'<system-reminder>.*?</system-reminder>', '', c['text'], flags=re.S).strip()
            if text:
                out.append(('CHARLIE: ' if e['type'] == 'user' else 'CLAUDE: ') + text[:2500])
        elif c.get('type') == 'tool_use' and c.get('name') in ('Edit', 'Write'):
            path = c.get('input', {}).get('file_path', '')
            if path not in edited:
                edited.append(path)

tail, size = [], 0
for item in reversed(out):
    size += len(item)
    if size > 14000 and tail:
        break
    tail.append(item)
age = int((time.time() - os.path.getmtime(files[n - 1])) / 60)
print(f'Claude session {n} of {len(files)} for {folder}, last activity {age} min ago')
if out:
    print('\nFIRST REQUEST: ' + out[0][:600])
if edited:
    print('\nFILES EDITED: ' + ', '.join(edited[-25:]))
print('\n--- recent conversation ---\n' + '\n\n'.join(reversed(tail)))
