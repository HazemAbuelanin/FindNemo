#!/usr/bin/env bash
# Starts Find Nemo and opens it in your browser (macOS and Linux).
# Used by start-macos.command and start-linux.sh; checks for Node.js 18+ first.
set -u
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT" || exit 1

# Finder starts .command files with a short PATH: add the usual Node.js locations
export PATH="$PATH:/opt/homebrew/bin:/usr/local/bin:$HOME/.volta/bin:$HOME/.local/bin"
if ! command -v node >/dev/null 2>&1 && [ -s "$HOME/.nvm/nvm.sh" ]; then . "$HOME/.nvm/nvm.sh" >/dev/null 2>&1; fi

node_ok() { command -v node >/dev/null 2>&1 && node -e "process.exit(+process.versions.node.split('.')[0]>=18?0:1)"; }
pause() { [ -t 0 ] && read -r -p "Press Enter to close. " _; }

if ! node_ok; then
  if command -v node >/dev/null 2>&1; then echo "Find Nemo needs Node.js 18 or newer. This computer has $(node -v)."
  else echo "Find Nemo needs Node.js 18 or newer, and it isn't installed yet."; fi
  if [ "$(uname)" = Darwin ] && command -v brew >/dev/null 2>&1 && [ -t 0 ]; then
    read -r -p "Install it now with Homebrew (brew install node)? [Y/n] " a
    case "$a" in [nN]*) ;; *) brew install node && exec bash "$ROOT/scripts/launch.sh" ;; esac
  fi
  url="https://nodejs.org/en/download"
  echo "Install the LTS version from $url, then start Find Nemo again."
  if [ "$(uname)" = Darwin ]; then open "$url"; else xdg-open "$url" >/dev/null 2>&1 & fi
  pause; exit 1
fi

echo "Starting Find Nemo. Your browser will open in a moment..."
node server.mjs --open
status=$?
[ "$status" -ne 0 ] && pause
exit "$status"
