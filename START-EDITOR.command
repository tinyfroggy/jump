#!/bin/sh
# JUMP with the editors — double-click START-EDITOR.sh (Linux/macOS), or run ./START-EDITOR.sh.
# Starts the dev server in this folder and opens the Studio in your browser.
# Keep this window open while you play or edit; close it to stop.
# If Node.js is missing, this window explains what to install instead of failing silently.

if ! command -v node >/dev/null 2>&1; then
  echo "JUMP's editors need Node.js (a free program that runs the editor server)."
  echo "Install the LTS version from https://nodejs.org"
  echo "  1. Open that page and click the big LTS button to download the installer."
  echo "  2. Run it and click Next, Next, Install."
  echo "  3. Double-click START-EDITOR.sh again."
  case "$(uname -s 2>/dev/null)" in
    Darwin) command -v open >/dev/null 2>&1 && open https://nodejs.org/ ;;
    *) command -v xdg-open >/dev/null 2>&1 && xdg-open https://nodejs.org/ ;;
  esac
  exit 1
fi

DIR=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
cd "$DIR" || exit 1
if [ ! -f tools/serve.mjs ]; then
  echo "This launcher must sit next to the game files (tools/serve.mjs not found here)."
  echo "Put START-EDITOR.sh in the folder with the exported JUMP-dev folder, or ask for a fresh copy."
  exit 1
fi

PORT=${PORT:-8080}
export PORT
URL="http://127.0.0.1:$PORT/editor/"
echo "JUMP Studio: $URL"
echo "Keep this window open while you play or edit. Close it to stop."
(sleep 1
case "$(uname -s 2>/dev/null)" in
  Darwin) command -v open >/dev/null 2>&1 && open "$URL" ;;
  *) command -v xdg-open >/dev/null 2>&1 && xdg-open "$URL" ;;
esac) >/dev/null 2>&1 &
exec node tools/serve.mjs
