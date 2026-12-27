#!/bin/zsh
set -e
cd "${0:A:h:h:h}"
label=local.mcp-test-lab.daily
target="$HOME/Library/LaunchAgents/$label.plist"
if [[ -f "$target" ]]; then
  read -q "reply?Remove MCP Test Lab from login items?(y/N) " || exit 0
  launchctl bootout "gui/$UID/$label" 2>/dev/null || true
  unlink "$target"
  echo 'Login item removed.'
  exit
fi
read -q "reply?Start MCP Test Lab on port 47832 at login?(y/N) " || exit 0
source ./scripts/node.zsh
mkdir -p "$HOME/Library/LaunchAgents"
tmp=$(mktemp)
trap 'unlink "$tmp"' EXIT
plutil -create xml1 "$tmp"
plutil -insert Label -string "$label" "$tmp"
plutil -insert ProgramArguments -array "$tmp"
plutil -insert ProgramArguments.0 -string "$(command -v node)" "$tmp"
plutil -insert ProgramArguments.1 -string "$PWD/lib/src/server.js" "$tmp"
plutil -insert EnvironmentVariables -dictionary "$tmp"
plutil -insert EnvironmentVariables.PORT -string '47832' "$tmp"
plutil -insert RunAtLoad -bool true "$tmp"
plutil -lint "$tmp"
install -m 600 "$tmp" "$target"
echo 'Enabled for the next login. Run this script again to remove it.'
