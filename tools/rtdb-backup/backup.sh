#!/bin/sh
# Daily copy of the whole Realtime Database to ~/backups/daily (private, never in the repo).
# Uses this Mac's gcloud login, so there is no key file. Run by launchd (com.charlie.rtdb-backup).
export PATH="/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin" CLOUDSDK_CORE_DISABLE_PROMPTS=1
umask 077
dir="$HOME/backups/daily"; mkdir -p "$dir"
out="$dir/rtdb-$(date +%F).json.gz"
tmp="$dir/.partial.json"

fail() {
  echo "$(date) FAILED: $1"
  rm -f "$tmp"
  osascript -e "display notification \"$1\" with title \"Database backup failed\""
  exit 1
}

# Once a week, an encrypted copy of the newest backup goes to Google Drive.
# Passphrase: macOS Keychain item "rtdb-backup". Decrypt with:
#   openssl enc -d -aes-256-cbc -pbkdf2 -iter 600000 -in FILE.enc -out FILE.json.gz
weekly() {
  mark="$HOME/backups/.last-drive-upload"
  [ -n "$(find "$mark" -mtime -7 2>/dev/null)" ] && return 0
  newest=$(ls -1 "$dir"/rtdb-*.json.gz 2>/dev/null | sort | tail -1)
  [ -n "$newest" ] || return 0
  pass=$(security find-generic-password -s rtdb-backup -w) || fail "backup passphrase missing from Keychain"
  enc="$dir/$(basename "$newest").enc"
  PASS="$pass" openssl enc -aes-256-cbc -pbkdf2 -iter 600000 -salt -pass env:PASS -in "$newest" -out "$enc" || fail "encryption failed"
  node "$HOME/chaelri.github.io/gemini-proxy/drive-helper.mjs" put "$enc" 13ceKOhCzYjrEYJQ89bFGJoxv6iXM4nxv || { rm -f "$enc"; fail "Drive upload failed. Run: node gemini-proxy/drive-helper.mjs auth"; }
  rm -f "$enc"
  touch "$mark"
  echo "$(date) uploaded $(basename "$enc") to Drive"
}
[ -f "$out" ] && { weekly; exit 0; }
token=$(gcloud auth print-access-token) || fail "gcloud login expired. Run: gcloud auth login"
curl -sf -m 300 -H "Authorization: Bearer $token" -o "$tmp" \
  "https://test-database-55379-default-rtdb.asia-southeast1.firebasedatabase.app/.json" || fail "download failed"
python3 -I -c 'import json,sys; sys.exit(0 if json.load(open(sys.argv[1])).get("money_joint_v1") else 1)' "$tmp" || fail "money data is missing from the download"
gzip -c "$tmp" > "$out" && rm -f "$tmp"
echo "$(date) saved $out"
# keep the newest 90 days
ls -1 "$dir"/rtdb-*.json.gz | sort -r | tail -n +91 | while read -r old; do rm -f "$old"; done
weekly
