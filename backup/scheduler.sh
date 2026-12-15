#!/bin/sh
set -eu
if [ "${1:-}" = --run-once ]; then exec /backup/backup.sh; fi
schedule=${BACKUP_SCHEDULE_HHMM:-03:00}
echo "$schedule" | grep -Eq '^([01][0-9]|2[0-3]):[0-5][0-9]$' || exit 2
child=
trap 'if [ -n "$child" ]; then kill "$child" 2>/dev/null || true; wait "$child" || true; fi; exit 0' TERM INT
last=
while :; do
    now=$(date +%F_%H:%M)
    if [ "${now#*_}" = "$schedule" ] && [ "$last" != "$now" ]; then
        last=$now
        /backup/backup.sh &
        child=$!
        wait "$child" || echo "backup failed" >&2
    else
        sleep 15 &
        child=$!
        wait "$child"
    fi
    child=
done
