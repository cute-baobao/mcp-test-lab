#!/bin/zsh
set -e
cd "${0:A:h}"
if [[ -s "$HOME/.nvm/nvm.sh" ]]; then
  source "$HOME/.nvm/nvm.sh" --no-use
  nvm use 22
fi
if ! node -e 'const [major,minor]=process.versions.node.split(".").map(Number); process.exit(major>22||major===22&&minor>=12?0:1)'; then
  echo '请先安装 Node.js 22.12 或更高版本'
  exit 1
fi
if [[ ! -d node_modules ]]; then npm ci; fi
npm run build
exec node server.mjs --open
