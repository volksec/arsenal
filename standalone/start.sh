#!/usr/bin/env bash
# PentestArsenal - local static server
cd "$(dirname "$0")"

PORT=8765
URL="http://127.0.0.1:$PORT"

echo
echo "  ==============================================="
echo "   PentestArsenal - servidor local"
echo "  ==============================================="
echo "   Dir: $PWD"
echo "   URL: $URL"
echo

open_browser() {
  if command -v xdg-open >/dev/null 2>&1; then xdg-open "$URL" >/dev/null 2>&1 &
  elif command -v open      >/dev/null 2>&1; then open "$URL" >/dev/null 2>&1 &
  fi
}

if command -v python3 >/dev/null 2>&1; then
  open_browser
  exec python3 -m http.server "$PORT"
elif command -v python >/dev/null 2>&1; then
  open_browser
  exec python -m http.server "$PORT"
elif command -v node >/dev/null 2>&1; then
  open_browser
  exec npx --yes serve -l "$PORT" .
else
  echo "  Nenhum servidor disponivel. Instale Python 3 OU Node.js."
  exit 1
fi
