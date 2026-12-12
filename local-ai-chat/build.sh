#!/bin/bash
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
app="$HOME/Applications/Local Chat.app"
mkdir -p "$app/Contents/MacOS" "$app/Contents/Resources"
icon_dir="$(mktemp -d)/LocalChat.iconset"
mkdir -p "$icon_dir"
swift "$here/make-icon.swift" "$icon_dir"
iconutil -c icns "$icon_dir" -o "$app/Contents/Resources/AppIcon.icns"
cp "$here/start-model.sh" "$app/Contents/Resources/start-model.sh"
chmod +x "$app/Contents/Resources/start-model.sh"
swiftc -parse-as-library -O "$here/LocalChat.swift" -o "$app/Contents/MacOS/LocalChat" -framework SwiftUI -framework AppKit
cat > "$app/Contents/Info.plist" <<'PLIST'
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict><key>CFBundleExecutable</key><string>LocalChat</string><key>CFBundleIdentifier</key><string>com.charlie.local-chat</string><key>CFBundleName</key><string>Local Chat</string><key>CFBundleIconFile</key><string>AppIcon</string><key>CFBundlePackageType</key><string>APPL</string><key>NSHighResolutionCapable</key><true/></dict></plist>
PLIST
codesign --force --deep --sign - "$app" >/dev/null 2>&1
