#!/bin/zsh
set -e
cd "${0:A:h:h:h}"
source ./scripts/node.zsh
exec node lib/src/server.js --open
