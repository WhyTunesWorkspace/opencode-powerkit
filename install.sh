#!/usr/bin/env sh
# opencode-powerkit installer (bash / zsh / sh)
set -e
cd "$(dirname "$0")"
if ! command -v node >/dev/null 2>&1; then
  echo "node is required (18+). Install it from https://nodejs.org" >&2
  exit 1
fi
exec node install.js "$@"
