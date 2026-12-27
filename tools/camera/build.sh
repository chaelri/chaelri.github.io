#!/bin/sh
# Builds ~/Applications/Camera.app
set -e
cd "$(dirname "$0")"
APP="$HOME/Applications/Camera.app"
mkdir -p "$APP/Contents/MacOS"
swiftc -O main.swift -o "$APP/Contents/MacOS/Camera"
cat > "$APP/Contents/Info.plist" <<'END'
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
<key>CFBundleName</key><string>Camera</string>
<key>CFBundleIdentifier</key><string>com.charlie.camera</string>
<key>CFBundleExecutable</key><string>Camera</string>
<key>CFBundlePackageType</key><string>APPL</string>
<key>NSCameraUsageDescription</key><string>To show and take your photos.</string>
</dict></plist>
END
codesign --force --sign - "$APP"
echo "Built $APP"
