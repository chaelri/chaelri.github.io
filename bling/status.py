#!/usr/bin/env python3
# Claude Code hook: what each session is doing right now, for the coding-mode island's chips.
# One file per working session in ~/bling/status/. Prints nothing and never fails the session.
import json, os, sys, time

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from on_stop import HOME, ancestors, project, session_name

def doing(tool, args):
    name = os.path.basename(args.get('file_path') or args.get('notebook_path') or '')
    if tool == 'Bash':
        return args.get('description') or 'Running a command'
    if tool in ('Edit', 'Write', 'NotebookEdit'):
        return 'Editing ' + name
    if tool == 'Read':
        return 'Reading ' + name
    if tool in ('Grep', 'Glob', 'ToolSearch'):
        return 'Searching'
    if tool == 'Agent':
        return 'Running an agent'
    # Browser and connector calls: say what they are for, not the tool's name.
    if args.get('action_summary'):
        return args['action_summary']
    if args.get('url'):
        return 'Opening ' + args['url'].split('//')[-1].split('/')[0]
    short = tool.split('__')[-1]
    plain = {'get_page_text': 'Reading the page', 'read_page': 'Reading the page', 'get_thread': 'Reading an email',
             'search_threads': 'Searching Gmail', 'computer': 'Looking at the page'}
    return plain.get(short) or 'Using ' + short.replace('_', ' ')

def main():
    if os.environ.get('COMET'):
        return  # Comet shows its own answers
    d = json.load(sys.stdin.buffer)  # utf-8 on Windows too
    event, key = d.get('hook_event_name'), d.get('session_id')
    if not key or not os.path.exists(os.path.join(HOME, 'coding')):
        return
    folder = os.path.join(HOME, 'status')
    path = os.path.join(folder, key + '.json')
    if event in ('Stop', 'SessionEnd'):
        if os.path.exists(path):
            os.remove(path)
        return
    try:
        old = json.load(open(path))
    except (OSError, ValueError):
        old = {}
    state, detail = 'working', 'Thinking'
    if event == 'PreToolUse':
        tool = d.get('tool_name', '')
        if tool in ('AskUserQuestion', 'ExitPlanMode'):
            state, detail = 'waiting', 'Has a question'
        else:
            detail = doing(tool, d.get('tool_input') or {})
    elif event == 'Notification':
        if 'permission' not in d.get('message', '').lower():
            return
        state, detail = 'waiting', 'Needs permission'
    name = old.get('name') if event != 'UserPromptSubmit' else ''
    os.makedirs(folder, exist_ok=True)
    with open(path + '.tmp', 'w') as f:
        json.dump({'id': key, 'state': state, 'detail': detail, 'name': name or session_name(d),
                   'folder': project(d), 'pids': old.get('pids') or ancestors(),
                   'transcript': d.get('transcript_path', ''), 'at': time.time()}, f)
    os.replace(path + '.tmp', path)

try:
    main()
except Exception:
    pass
