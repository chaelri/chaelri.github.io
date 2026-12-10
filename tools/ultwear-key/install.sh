#!/bin/bash
# Builds UltWearKey.app into ~/Applications and starts it at login.
set -e
cd "$(dirname "$0")"
APP=~/Applications/UltWearKey.app
mkdir -p "$APP/Contents/MacOS"
cp Info.plist "$APP/Contents/"
swiftc -O main.swift -o "$APP/Contents/MacOS/UltWearKey"
codesign --force -s "Charlie Local Signing" "$APP" 2>/dev/null || codesign --force -s - "$APP"   # fixed cert = Bluetooth Allow survives rebuilds
PL=~/Library/LaunchAgents/com.charlie.ultwearkey.plist
cat > "$PL" <<P
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
<key>Label</key><string>com.charlie.ultwearkey</string>
<key>ProgramArguments</key><array><string>/usr/bin/open</string><string>-W</string><string>$APP</string></array>
<key>RunAtLoad</key><true/>
<key>KeepAlive</key><true/>
</dict></plist>
P
launchctl bootout gui/$(id -u)/com.charlie.ultwearkey 2>/dev/null || true
pkill -x UltWearKey 2>/dev/null || true
launchctl bootstrap gui/$(id -u) "$PL"
echo "UltWearKey running. Press Cmd+Shift+B."
