#!/bin/sh
# Build Cutroom and install it to /Applications.
# Signed with the stable local identity so macOS remembers folder permissions across rebuilds.
set -e
cd "$(dirname "$0")"
OUT="$(mktemp -d)"
trap 'rm -r "$OUT"' EXIT
swiftc -O -swift-version 5 -parse-as-library -target arm64-apple-macos15.4 *.swift -o "$OUT/Cutroom"

APP="${1:-/Applications}/Cutroom.app"
mkdir -p "$APP/Contents/MacOS" "$APP/Contents/Resources" "$OUT/Cutroom.iconset"
mv -f "$OUT/Cutroom" "$APP/Contents/MacOS/Cutroom"
mkdir -p "$APP/Contents/Resources/icons3d"
cp icons3d/*.heic "$APP/Contents/Resources/icons3d/"
"$APP/Contents/MacOS/Cutroom" --icon "$OUT/icon.png"
for s in 16 32 128 256 512; do
  sips -z $s $s "$OUT/icon.png" --out "$OUT/Cutroom.iconset/icon_${s}x${s}.png" >/dev/null
  sips -z $((s * 2)) $((s * 2)) "$OUT/icon.png" --out "$OUT/Cutroom.iconset/icon_${s}x${s}@2x.png" >/dev/null
done
iconutil -c icns "$OUT/Cutroom.iconset" -o "$APP/Contents/Resources/Cutroom.icns"
cat > "$APP/Contents/Info.plist" <<'PLIST'
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>CFBundleIdentifier</key><string>com.charlie.cutroom</string>
  <key>CFBundleName</key><string>Cutroom</string>
  <key>CFBundleExecutable</key><string>Cutroom</string>
  <key>CFBundleIconFile</key><string>Cutroom</string>
  <key>CFBundlePackageType</key><string>APPL</string>
  <key>CFBundleShortVersionString</key><string>1.0</string>
  <key>LSMinimumSystemVersion</key><string>15.4</string>
  <key>LSApplicationCategoryType</key><string>public.app-category.video</string>
  <key>NSHighResolutionCapable</key><true/>
  <key>CFBundleDocumentTypes</key><array><dict>
    <key>CFBundleTypeName</key><string>Videos and photos</string>
    <key>CFBundleTypeRole</key><string>Viewer</string>
    <key>LSHandlerRank</key><string>None</string>
    <key>LSItemContentTypes</key><array><string>public.movie</string><string>public.image</string><string>public.folder</string></array>
  </dict></array>
</dict></plist>
PLIST
codesign -f -s "Island Local Signing" -i com.charlie.cutroom "$APP"
echo "Installed $APP"
