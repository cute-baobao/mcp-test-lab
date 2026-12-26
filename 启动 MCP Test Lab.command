#!/bin/zsh
set -e
cd "${0:A:h}"
source ./scripts/node.zsh
exec node server.mjs --open
