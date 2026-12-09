#!/bin/zsh
# Double-click to refresh Karla's Gmail token (expires every 7 days).
cd "$(dirname "$0")" && node gmail-clean.mjs auth --account karla
echo; echo "Done. You can close this window."
