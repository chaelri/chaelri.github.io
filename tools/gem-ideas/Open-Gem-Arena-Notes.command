#!/bin/bash
cd "$(dirname "$0")"
if ! curl -fsS http://127.0.0.1:18876/api/ideas >/dev/null 2>&1; then
  python3 server.py &
  for attempt in 1 2 3 4 5; do
    curl -fsS http://127.0.0.1:18876/api/ideas >/dev/null 2>&1 && break
    sleep 1
  done
fi
open http://127.0.0.1:18876/
wait
