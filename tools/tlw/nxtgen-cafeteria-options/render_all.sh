#!/usr/bin/env bash
set -euo pipefail

DIR="$(cd "$(dirname "$0")" && pwd)"
TMP="/tmp/nxtgen_blender_frames"
mkdir -p "$TMP"

for MODE in A B C; do
  OUT="$TMP/$MODE"
  mkdir -p "$OUT"
  echo "[render_all] Rendering Option $MODE (24 Cycles Metal frames @ 1280x720, skipping existing)..."
  blender -b -P "$DIR/build_scene.py" -- "$MODE" "$OUT" | grep -E "Saved:" | tail -n 3 || true
  echo "[render_all] Encoding seamless ping-pong loop_${MODE}.mp4..."
  ffmpeg -y -framerate 24 -i "$OUT/frame_%04d.png" -filter_complex "[0:v]split[f][r];[r]reverse[rev];[f][rev]concat=n=2:v=1:a=0,setpts=1.5*PTS[v]" -map "[v]" -c:v libx264 -pix_fmt yuv420p -crf 17 -movflags +faststart "$DIR/loop_${MODE}.mp4" >/dev/null 2>&1
  echo "[render_all] Done loop_${MODE}.mp4"
done

rm -rf "$TMP"
echo "[render_all] ALL DONE"
