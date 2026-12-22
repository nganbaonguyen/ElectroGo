#!/usr/bin/env bash
# Chạy lệnh với Node >= 22.12 (cần cho require() module ESM, vd @fastify/middie -> path-to-regexp 9).
# Shell login không đọc ~/.zshrc nên không nạp nvm và dùng /usr/local/bin/node cũ; ở đây tự nạp nvm nếu Node hiện tại cũ.
#   bash scripts/with-node.sh pnpm --dir packages/electro-go-work start:module

set -euo pipefail

node_ok() {
  node -e 'const [a,b]=process.versions.node.split(".").map(Number);process.exit(a>22||(a===22&&b>=12)?0:1)' 2>/dev/null
}

if ! node_ok; then
  export NVM_DIR="${NVM_DIR:-$HOME/.nvm}"
  unset npm_config_prefix # `npm run` đặt biến này và nvm từ chối chạy khi có nó
  if [ -s "$NVM_DIR/nvm.sh" ]; then
    # shellcheck disable=SC1091
    . "$NVM_DIR/nvm.sh" >/dev/null
    nvm use 22 >/dev/null 2>&1 || true
  fi
  if ! node_ok; then
    echo "Cần Node >= 22.12 (đang là $(node -v 2>/dev/null || echo 'không có')). Cài bằng: nvm install 22" >&2
    exit 1
  fi
fi

exec "$@"
