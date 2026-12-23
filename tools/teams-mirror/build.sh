#!/bin/zsh
set -euo pipefail
DIR="$(cd "$(dirname "$0")" && pwd)"
swiftc -O "$DIR/teams_mirror.swift" -o "$DIR/teams-mirror"
chmod +x "$DIR/teams-mirror"
echo "Built $DIR/teams-mirror"
