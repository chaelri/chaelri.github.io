#!/bin/zsh
set -euo pipefail
DIR="$(cd "$(dirname "$0")" && pwd)"
if [[ ! -x "$DIR/teams-mirror" ]]; then
  "$DIR/build.sh"
fi
exec "$DIR/teams-mirror" --notify "$@"
