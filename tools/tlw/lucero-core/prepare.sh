#!/bin/bash
# Assemble the local preview from Lucero's private, unminified test build.
set -eu
cd "$(dirname "$0")"
client="$HOME/lucero/client/dist-test"
if ! grep -q '__ev' "$client"/assets/index-*.js; then
  echo "Build Lucero with npm run build:test first." >&2
  exit 1
fi
mkdir -p game img
cp -R "$client/" game/
sed -i '' 's|</body>|<script src="./proto.js"></script></body>|' game/index.html
cp game/fonts/*.woff2 .
cp ../tlw.js .
node "$HOME/lucero/tests/play.mjs" preview.steps.js --dist "$PWD/game" --out "$PWD/img" --size 932x430 --dpr 1 --url '?m=1'
