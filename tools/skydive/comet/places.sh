#!/bin/sh
# Comet's own place book: every named place and street in the Philippines, read by finder.swift.
# Apple's map misses many branches and calls them all just "Jollibee". Run again once in a while for new places (about 2 minutes, 240 MB, cleaned up after).
# OpenStreetMap, (c) its contributors, ODbL; packed by HOT (data.humdata.org, hotosm_phl_*).
set -e
HERE=$(cd "$(dirname "$0")" && pwd); W=${TMPDIR:-/tmp}/comet-places; OUT="$HOME/Library/Application Support/Comet/places.tsv"
B=https://production-raw-data-api.s3.amazonaws.com/ISO3/PHL; SETS="points_of_interest populated_places education_facilities cultural_places health_facilities railways sea_ports airports"
mkdir -p "$W"; cd "$W"
get() { curl -fsS --connect-timeout 10 --retry 6 --retry-all-errors -C - -o "$1.zip" "$B/$2"; }
for s in $SETS; do get "$s" "$s/hotosm_phl_${s}_osm_geojson.zip"; done &
get roads roads/lines/hotosm_phl_roads_lines_geojson.zip; wait
for s in $SETS roads; do unzip -tqq "$s.zip"; done
python3 -I "$HERE/places.py" "$OUT.new" $(for s in $SETS roads; do echo "$W/$s.zip"; done)
mv "$OUT.new" "$OUT"; ls -la "$OUT"
for s in $SETS roads; do rm -f "$W/$s.zip"; done; cd /; rmdir "$W"
