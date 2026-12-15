#!/bin/sh
set -eu
umask 077
dir=${BACKUP_DIR:-/backups}
mkdir -p "$dir"
marker=$dir/.last_backup_date
lock=$dir/.backup.lock
child=
trap 'if [ -n "$child" ]; then kill "$child" 2>/dev/null || true; wait "$child" || true; fi; exit 143' TERM INT
run_backup() {
    mkdir "$lock" || { echo 'backup locked' >&2; return 1; }
    trap 'rmdir "$lock"' EXIT
    today=$(date +%F)
    if [ "$(cat "$marker" 2>/dev/null || true)" != "$today" ]; then
        /backup/backup.sh &
        child=$!
        wait "$child" || return 1
        child=
        printf '%s\n' "$today" > "$marker.tmp" && mv "$marker.tmp" "$marker" || return 1
    fi
    rmdir "$lock"
    trap - EXIT
}
if [ "${1:-}" = --run-once ]; then run_backup; exit; fi
schedule=${BACKUP_SCHEDULE_HHMM:-03:00}
echo "$schedule" | grep -Eq '^([01][0-9]|2[0-3]):[0-5][0-9]$' || exit 2
while :; do
    if [ "$(date +%H:%M)" = "$schedule" ]; then
        run_backup || exit 1
    fi
    sleep 15 &
    child=$!
    wait "$child"
    child=
done
