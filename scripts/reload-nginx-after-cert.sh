#!/bin/sh
# 由宿主机 cron 或 systemd timer 调用，仅记录成功加载的证书对。
set -eu
cd "$(dirname "$0")/.."
umask 077
state=ssl/.nginx-loaded.sha256
current=$(sha256sum ssl/fullchain.pem ssl/privkey.pem)
if [ -f "$state" ] && [ "$(cat "$state")" = "$current" ]; then
    exit 0
fi
docker compose --profile production exec -T nginx nginx -t &&
    docker compose --profile production exec -T nginx nginx -s reload || exit 1
printf '%s\n' "$current" > "$state"
