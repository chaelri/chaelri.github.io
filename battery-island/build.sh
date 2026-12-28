#!/bin/sh
# Build island and sign it with the stable local identity, so macOS keeps its
# Screen Recording / Accessibility permissions across rebuilds. An ad-hoc swiftc
# signature changes every build and silently drops them.
# The binary also lives in ~/Applications/Island.app, the Dock app (launchd runs it from there).
set -e
cd "$(dirname "$0")"
swiftc -O island.swift -o island -Xlinker -sectcreate -Xlinker __TEXT -Xlinker __info_plist -Xlinker Info.plist
codesign -f -s "Island Local Signing" -i com.charlie.island island

APP="$HOME/Applications/Island.app"
mkdir -p "$APP/Contents/MacOS" "$APP/Contents/Resources"
cp island "$APP/Contents/MacOS/island.new" && mv -f "$APP/Contents/MacOS/island.new" "$APP/Contents/MacOS/island"
cp icon/Island.icns "$APP/Contents/Resources/Island.icns"
cat > "$APP/Contents/Info.plist" <<'PLIST'
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>CFBundleIdentifier</key><string>com.charlie.island</string>
  <key>CFBundleName</key><string>Island</string>
  <key>CFBundleDisplayName</key><string>Island</string>
  <key>CFBundleExecutable</key><string>island</string>
  <key>CFBundleIconFile</key><string>Island</string>
  <key>CFBundlePackageType</key><string>APPL</string>
  <key>CFBundleShortVersionString</key><string>1.0</string>
  <key>LSMinimumSystemVersion</key><string>14.0</string>
  <key>NSLocalNetworkUsageDescription</key><string>Island sends your screen straight to your phone when both are on your Wi-Fi.</string>
  <key>NSLocationUsageDescription</key><string>Island shows this Mac, your watch and your phone on one map, and Comet gives directions from there.</string>
  <key>NSLocationWhenInUseUsageDescription</key><string>Island shows this Mac, your watch and your phone on one map, and Comet gives directions from there.</string>
  <key>NSMicrophoneUsageDescription</key><string>Island records your voice for the chat mic; Whisper on this Mac turns it into text.</string>
  <key>NSCameraUsageDescription</key><string>Comet optionally uses the camera for gaze filtering and when you show something to it.</string>
  <key>NSCalendarsFullAccessUsageDescription</key><string>Comet tells you when a meeting is about to start.</string>
</dict></plist>
PLIST
codesign -f -s "Island Local Signing" -i com.charlie.island "$APP"
