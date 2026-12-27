#!/bin/zsh
set -e
cd "${0:A:h:h:h}"
export PORT=47832
if /usr/sbin/lsof -nP -iTCP:$PORT -sTCP:LISTEN >/dev/null; then
  open "http://127.0.0.1:$PORT"
  exit
fi
exec "./scripts/macos/start.command"
