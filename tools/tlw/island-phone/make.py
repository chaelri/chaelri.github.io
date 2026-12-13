#!/usr/bin/env python3
"""Builds phone.html from island-remote/index.html: the real page, offline, driven by fake Mac data (demo.js)."""
import re, pathlib
here = pathlib.Path(__file__).parent
src = (here / "../../../island-remote/index.html").read_text()
def sub(old, new):
    global src
    assert old in src, old
    src = src.replace(old, new, 1)
sub('let pair = hash.get("c") && hash.get("k")', 'localStorage.agent = "claude";\nlet pair = {c: "demo", k: "demo"}; const _unused = hash.get("c") && hash.get("k")')
sub('async function send(t, more = {}) {', 'async function send(t, more = {}) { window.demoSend && window.demoSend(t, more); return null;')
sub('function connect() {', 'function connect() { return;')
sub('async function start() {', 'async function start() { window.demoStart && window.demoStart(); return;')
sub('\nstart();\n</script>', '\nwindow.demoApi = {box, render, openChat, bigAnim, setAgent, getView: () => view, fresh: () => { localStorage.freshSeen = 0; }};\n</script>\n<script src="demo.js"></script>\n<script>start();</script>')
src = src.replace('<link rel="manifest" href="manifest.json">', '').replace('navigator.serviceWorker?.getRegistration().then(r => r?.update());', 'void 0;')
(here / "phone.html").write_text(src)
print("phone.html", len(src))
