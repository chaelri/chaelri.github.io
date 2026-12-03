#!/usr/bin/env python3
# Codex PostToolUse(apply_patch) -> Claude's knowledge-stale-check.sh, one call per patched file.
import json, os, re, subprocess, sys

d = json.load(sys.stdin)
patch = (d.get('tool_input') or {}).get('command', '')
cwd = d.get('cwd') or os.getcwd()
root = os.path.realpath(os.path.join(os.path.dirname(__file__), '..', '..'))
parts = re.split(r'^\*\*\* (?:Add|Update) File: (.+)$', patch, flags=re.M)
for path, body in zip(parts[1::2], parts[2::2]):
    lines = body.split('\n*** ')[0].splitlines()
    event = {'tool_name': 'Edit', 'tool_input': {
        'file_path': os.path.join(cwd, path.strip()),
        'old_string': '\n'.join(l[1:] for l in lines if l.startswith('-')),
        'new_string': '\n'.join(l[1:] for l in lines if l.startswith('+'))}}
    subprocess.run([os.path.join(root, '.claude/hooks/knowledge-stale-check.sh')], input=json.dumps(event),
                   text=True, env={**os.environ, 'CLAUDE_PROJECT_DIR': root})
