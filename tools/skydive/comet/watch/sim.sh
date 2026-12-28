#!/bin/sh
# Build the watch app and run it in the Apple Watch simulator. No pairing goes in unless PAIR=/path/to/link.txt is given.
set -e
cd "$(dirname "$0")"
APP=/tmp/comet-watch/CometWatch.app
rm -rf /tmp/comet-watch; mkdir -p "$APP"
xcrun -sdk watchsimulator swiftc -parse-as-library -target arm64-apple-watchos11.0-simulator CometWatch.swift Face.swift Acts.swift Trip.swift Nav.swift -o "$APP/CometWatch"
cat > "$APP/Info.plist" <<'PLIST'
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>CFBundleIdentifier</key><string>com.charlie.comet.watch</string>
  <key>CFBundleName</key><string>Comet</string>
  <key>CFBundleDisplayName</key><string>Comet</string>
  <key>CFBundleExecutable</key><string>CometWatch</string>
  <key>CFBundlePackageType</key><string>APPL</string>
  <key>CFBundleShortVersionString</key><string>1.0</string>
  <key>CFBundleVersion</key><string>1</string>
  <key>CFBundleSupportedPlatforms</key><array><string>WatchSimulator</string></array>
  <key>MinimumOSVersion</key><string>11.0</string>
  <key>UIDeviceFamily</key><array><integer>4</integer></array>
  <key>NSMicrophoneUsageDescription</key><string>So you can talk to Comet.</string>
  <key>NSLocationWhenInUseUsageDescription</key><string>For directions, and to show the watch on your Mac's island.</string>
  <key>UIBackgroundModes</key><array><string>location</string></array>
  <key>WKBackgroundModes</key><array><string>self-care</string></array>
  <key>UIAppFonts</key><array><string>Menlo.ttc</string></array>
  <key>WKApplication</key><true/>
  <key>WKWatchOnly</key><true/>
</dict></plist>
PLIST
cp /System/Library/Fonts/Menlo.ttc "$APP/"   # the Mac's Comet writes in Menlo; the watch does not have it
[ -n "$PAIR" ] && cp "$PAIR" "$APP/pair.txt"
codesign -f -s - "$APP"
WATCH=$(xcrun simctl list devices available | grep -m1 "Apple Watch Series" | grep -oE "[0-9A-F-]{36}")
xcrun simctl boot "$WATCH" 2>/dev/null || true
open "$(xcode-select -p | sed "s,Developer$,Applications/DeviceHub.app,")" || true
xcrun simctl bootstatus "$WATCH" >/dev/null
xcrun simctl install "$WATCH" "$APP"
xcrun simctl launch --terminate-running-process "$WATCH" com.charlie.comet.watch "$@"   # e.g. -pose listen
