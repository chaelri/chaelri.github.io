#!/usr/bin/env bash
set -euo pipefail

DIR="$(cd "$(dirname "$0")" && pwd)"
TMP="/tmp/nxtgen_blender_frames"
rm -rf "$TMP"
mkdir -p "$TMP"

for MODE in A B C; do
  OUT="$TMP/$MODE"
  mkdir -p "$OUT"
  echo "[render_all] Rendering Option $MODE (72 frames @ 1280x720)..."
  blender -b -P "$DIR/build_scene.py" -- "$MODE" "$OUT" | grep -E "Saved:|Fra:" | tail -n 5 || true
  echo "[render_all] Encoding loop_${MODE}.mp4..."
  ffmpeg -y -framerate 24 -i "$OUT/frame_%04d.png" -c:v libx264 -pix_fmt yuv420p -crf 18 -movflags +faststart "$DIR/loop_${MODE}.mp4" >/dev/null 2>&1
  echo "[render_all] Done loop_${MODE}.mp4"
done

rm -rf "$TMP"
echo "[render_all] ALL DONE"
