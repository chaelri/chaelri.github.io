#!/bin/sh
# Build island and sign it with the stable local identity, so macOS keeps its
# Screen Recording permission (Screen Peek) across rebuilds. An ad-hoc swiftc
# signature changes every build and silently drops the permission.
set -e
cd "$(dirname "$0")"
swiftc -O island.swift -o island -Xlinker -sectcreate -Xlinker __TEXT -Xlinker __info_plist -Xlinker Info.plist
codesign -f -s "Island Local Signing" -i com.charlie.island island
