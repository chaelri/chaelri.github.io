#!/bin/sh
# Put the watch app on the real Apple Watch (free Apple ID: signs for 7 days, run again after that).
# Makes an Xcode project outside the repo, with the pairing link and Menlo inside, then builds and installs.
# ./device.sh            make the project only (open it once in Xcode to pick the Personal Team)
# TEAM=XXXXXXXXXX WATCH=<device id> ./device.sh    build, install, open on the watch
set -e
SRC=$(cd "$(dirname "$0")" && pwd)
HOME_DIR="$HOME/Library/Application Support/Comet"
OUT="$HOME_DIR/watch-build"
mkdir -p "$OUT/Comet" "$OUT/CometWatch.xcodeproj"
chmod 700 "$OUT"
cp "$SRC/CometWatch.swift" "$SRC/Face.swift" "$SRC/Acts.swift" "$SRC/Trip.swift" "$SRC/Nav.swift" "$OUT/Comet/"
cp /System/Library/Fonts/Menlo.ttc "$OUT/Comet/"
cp "$HOME_DIR/secrets/watch-link.txt" "$OUT/Comet/pair.txt"
# the app icon (icon.png, 1024 square)
SET="$OUT/Comet/Assets.xcassets/AppIcon.appiconset"
mkdir -p "$SET"
cp "$SRC/icon.png" "$SET/"
echo '{"images":[{"filename":"icon.png","idiom":"universal","platform":"watchos","size":"1024x1024"}],"info":{"author":"xcode","version":1}}' > "$SET/Contents.json"
cat > "$OUT/Info.plist" <<'PLIST'
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>CFBundleIdentifier</key><string>$(PRODUCT_BUNDLE_IDENTIFIER)</string>
  <key>CFBundleName</key><string>Comet</string>
  <key>CFBundleDisplayName</key><string>Comet</string>
  <key>CFBundleExecutable</key><string>$(EXECUTABLE_NAME)</string>
  <key>CFBundlePackageType</key><string>APPL</string>
  <key>CFBundleShortVersionString</key><string>1.0</string>
  <key>CFBundleVersion</key><string>1</string>
  <key>NSMicrophoneUsageDescription</key><string>So you can talk to Comet.</string>
  <key>NSLocationWhenInUseUsageDescription</key><string>For directions, and to show the watch on your Mac's island.</string>
  <key>UIBackgroundModes</key><array><string>location</string></array>
  <key>WKBackgroundModes</key><array><string>self-care</string></array>
  <key>UIAppFonts</key><array><string>Menlo.ttc</string></array>
  <key>WKApplication</key><true/>
  <key>WKWatchOnly</key><true/>
</dict></plist>
PLIST
# keep the team Xcode was given last time
P="$OUT/CometWatch.xcodeproj/project.pbxproj"
TEAM=${TEAM:-$(sed -n 's/.*DEVELOPMENT_TEAM = "*\([A-Z0-9]\{1,\}\)"*;.*/\1/p' "$P" 2>/dev/null | head -1)}
# or take it from the signing certificate
TEAM=${TEAM:-$(security find-certificate -c "Apple Development" -p 2>/dev/null | openssl x509 -noout -subject 2>/dev/null | sed -n 's/.*OU *= *\([A-Z0-9]*\).*/\1/p')}
cat > "$P" <<PBX
// !\$*UTF8*\$!
{
  archiveVersion = 1; classes = {}; objectVersion = 77; rootObject = A00000000000000000000001;
  objects = {
    A00000000000000000000001 = { isa = PBXProject; buildConfigurationList = A00000000000000000000008; mainGroup = A00000000000000000000002; productRefGroup = A00000000000000000000003; targets = ( A00000000000000000000005 ); };
    A00000000000000000000002 = { isa = PBXGroup; children = ( A00000000000000000000004, A00000000000000000000003 ); sourceTree = "<group>"; };
    A00000000000000000000003 = { isa = PBXGroup; children = ( A00000000000000000000006 ); name = Products; sourceTree = "<group>"; };
    A00000000000000000000004 = { isa = PBXFileSystemSynchronizedRootGroup; path = Comet; sourceTree = "<group>"; };
    A00000000000000000000005 = { isa = PBXNativeTarget; name = CometWatch; productName = CometWatch; productReference = A00000000000000000000006; productType = "com.apple.product-type.application"; buildConfigurationList = A00000000000000000000009; buildPhases = ( A0000000000000000000000A, A0000000000000000000000B ); fileSystemSynchronizedGroups = ( A00000000000000000000004 ); dependencies = (); buildRules = (); };
    A00000000000000000000006 = { isa = PBXFileReference; explicitFileType = wrapper.application; path = CometWatch.app; sourceTree = BUILT_PRODUCTS_DIR; };
    A0000000000000000000000A = { isa = PBXSourcesBuildPhase; files = (); };
    A0000000000000000000000B = { isa = PBXResourcesBuildPhase; files = (); };
    A00000000000000000000008 = { isa = XCConfigurationList; buildConfigurations = ( A0000000000000000000000C ); defaultConfigurationName = Debug; };
    A00000000000000000000009 = { isa = XCConfigurationList; buildConfigurations = ( A0000000000000000000000D ); defaultConfigurationName = Debug; };
    A0000000000000000000000C = { isa = XCBuildConfiguration; name = Debug; buildSettings = { SDKROOT = watchos; SWIFT_VERSION = 5.0; }; };
    A0000000000000000000000D = { isa = XCBuildConfiguration; name = Debug; buildSettings = {
      PRODUCT_NAME = CometWatch; PRODUCT_BUNDLE_IDENTIFIER = com.chaelri.comet.watch; INFOPLIST_FILE = Info.plist; GENERATE_INFOPLIST_FILE = NO;
      ASSETCATALOG_COMPILER_APPICON_NAME = AppIcon; CODE_SIGN_STYLE = Automatic; DEVELOPMENT_TEAM = "$TEAM"; TARGETED_DEVICE_FAMILY = 4; WATCHOS_DEPLOYMENT_TARGET = 11.0; SKIP_INSTALL = NO; }; };
  };
}
PBX
if [ -z "$TEAM" ] || [ -z "$WATCH" ]; then echo "$OUT/CometWatch.xcodeproj"; exit 0; fi
cd "$OUT"
xcodebuild -project CometWatch.xcodeproj -scheme CometWatch -destination "id=$WATCH" -derivedDataPath "$OUT/build" -allowProvisioningUpdates -allowProvisioningDeviceRegistration build | grep -E 'error|warning: Prov|BUILD' || true
APP="$OUT/build/Build/Products/Debug-watchos/CometWatch.app"
xcrun devicectl device install app --device "$WATCH" "$APP"
xcrun devicectl device process launch --device "$WATCH" com.chaelri.comet.watch
