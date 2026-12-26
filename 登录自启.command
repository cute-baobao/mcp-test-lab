#!/bin/zsh
set -e
cd "${0:A:h}"
label=local.mcp-test-lab.daily
target="$HOME/Library/LaunchAgents/$label.plist"
if [[ -f "$target" ]]; then
  read -q "reply?确认移除 MCP Test Lab 的登录自启？(y/N) " || exit 0
  launchctl bootout "gui/$UID/$label" 2>/dev/null || true
  unlink "$target"
  echo '已取消登录自启。'
  exit
fi
read -q "reply?允许登录 macOS 后在后台启动本机 MCP Test Lab（47832）？(y/N) " || exit 0
source ./scripts/node.zsh
mkdir -p "$HOME/Library/LaunchAgents"
tmp=$(mktemp)
trap 'unlink "$tmp"' EXIT
plutil -create xml1 "$tmp"
plutil -insert Label -string "$label" "$tmp"
plutil -insert ProgramArguments -array "$tmp"
plutil -insert ProgramArguments.0 -string "$(command -v node)" "$tmp"
plutil -insert ProgramArguments.1 -string "$PWD/server.mjs" "$tmp"
plutil -insert EnvironmentVariables -dictionary "$tmp"
plutil -insert EnvironmentVariables.PORT -string '47832' "$tmp"
plutil -insert RunAtLoad -bool true "$tmp"
plutil -lint "$tmp"
install -m 600 "$tmp" "$target"
echo '下次登录后启动。再次运行本脚本可取消。'
