#!/bin/bash
set -u
BASE=/Applications/oMLX.app/Contents/Resources
export PYTHONHOME="$BASE/Python/cpython-3.11"
export PYTHONPATH="$BASE:$BASE/Python/framework-mlx-base/lib/python3.11/site-packages"
export OMP_NUM_THREADS=2
export OPENBLAS_NUM_THREADS=2
nice -n 15 "$PYTHONHOME/bin/python3" -m omlx.cli serve --model-dir "$HOME/local-ai-test/medium-model" --host 127.0.0.1 --port 18080 --memory-guard-gb 3 --max-concurrent-requests 1 --paged-ssd-cache-dir "$HOME/local-ai-test/cache" --paged-ssd-cache-max-size 2GB --hot-cache-max-size 256MB --no-hf-cache &
server=$!
trap 'kill "$server" 2>/dev/null; wait "$server" 2>/dev/null' EXIT INT TERM
while kill -0 "$server" 2>/dev/null; do
  free=$(memory_pressure 2>/dev/null | awk '/System-wide memory free percentage/ {gsub(/%/,"",$NF); print $NF}')
  if [[ "$free" =~ ^[0-9]+$ ]] && (( free < 35 )); then
    echo "Stopping local AI: system memory pressure is high ($free% free)." >&2
    kill "$server" 2>/dev/null
    break
  fi
  sleep 2
done
wait "$server"
