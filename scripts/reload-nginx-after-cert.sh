#!/bin/sh
# 由宿主机 cron 或 systemd timer 调用，仅记录成功加载的证书对。
set -eu
cd "$(dirname "$0")/.."
umask 077
state=ssl/.nginx-loaded.sha256
[ -f ssl/fullchain.pem ] && [ -f ssl/privkey.pem ] || exit 0
chgrp "${NGINX_GID:-101}" ssl ssl/privkey.pem
chmod 750 ssl
chmod 640 ssl/privkey.pem
if command -v sha256sum >/dev/null 2>&1; then
    current=$(sha256sum ssl/fullchain.pem ssl/privkey.pem)
else
    current=$(shasum -a 256 ssl/fullchain.pem ssl/privkey.pem)
fi
if [ -f "$state" ] && [ "$(cat "$state")" = "$current" ]; then
    exit 0
fi
docker compose --profile production exec -T nginx nginx -t &&
    docker compose --profile production exec -T nginx nginx -s reload || exit 1
printf '%s\n' "$current" > "$state"
