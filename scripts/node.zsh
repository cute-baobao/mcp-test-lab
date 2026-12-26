# Reuse a supported Node on PATH, including a newer NVM installation.
lab_node_ready() {
  command -v node >/dev/null && command -v npm >/dev/null &&
    node -e 'const [major,minor]=process.versions.node.split(".").map(Number); process.exit(major>22||major===22&&minor>=12?0:1)'
}
if ! lab_node_ready && [[ -s "${NVM_DIR:-$HOME/.nvm}/nvm.sh" ]]; then
  source "${NVM_DIR:-$HOME/.nvm}/nvm.sh" --no-use
  nvm use default >/dev/null 2>&1 || true
  if ! lab_node_ready; then nvm use node >/dev/null 2>&1 || true; fi
fi
if ! lab_node_ready; then
  echo '请先安装 Node.js 22.12 或更高版本 / Install Node.js 22.12 or newer.'
  exit 1
fi
if [[ ! -d node_modules/@modelcontextprotocol/client ]]; then npm ci; fi
npm run build
