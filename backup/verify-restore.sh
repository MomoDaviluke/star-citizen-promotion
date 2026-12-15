#!/bin/sh
set -eu
set -o pipefail
umask 077
. /backup/common.sh
start=$(date +%s)
configure
work=$(mktemp -d /tmp/restore.XXXXXXXX)
trap 'rm -rf "$work"' EXIT
trap 'exit 143' INT TERM
if [ -n "$remote" ]; then
    rclone lsf "$remote" --files-only > "$work/list"
else
    BACKUP_DIR=$(realpath "$BACKUP_DIR")
    ls -1 "$BACKUP_DIR" > "$work/list"
fi
cd "$work"
file=$(grep -E '^backup_[0-9]{8}_[0-9]{6}\.sql\.gz(\.enc)?$' list | sort | tail -1)
: "${file:?no MySQL archive}"
stamp=${file#backup_}
stamp=${stamp%%.*}
epoch=$(date -u -D '%Y%m%d_%H%M%S' -d "$stamp" +%s)
unpack() {
    if [ -n "$remote" ]; then
        rclone copy "$remote" . --include "/$1" --include "/$1.sha256"
    else
        cp "$BACKUP_DIR/$1" "$BACKUP_DIR/$1.sha256" .
    fi
    [ "$(sha256sum "$1")" = "$(cat "$1.sha256")" ] || { echo "SHA-256 mismatch $1" >&2; exit 1; }
    echo "SHA-256 OK $1"
    case "$1" in
        *.enc) crypt -d -in "$1" | gzip -dc > dump ;;
        *) gzip -dc "$1" > dump ;;
    esac
    head -1 dump | grep '^-- counts ' | cut -d' ' -f3 | base64 -d > expected
}
set -- -h "${RESTORE_DB_HOST:?}" -P "${RESTORE_DB_PORT:-3306}" -u "${RESTORE_DB_USER:?}" "${RESTORE_DB_NAME:?}"
[ -z "$(mariadb "$@" -NB -e 'SHOW TABLES' || echo error)" ] || { echo 'require empty MySQL target' >&2; exit 1; }
unpack "$file"
mariadb "$@" < dump
node /backup/check-schema.mjs "$@"
mysql_counts "$@" > actual
diff expected actual
cat actual
if [ -n "${RESTORE_PG_HOST:-}" ]; then
    set -- -h "$RESTORE_PG_HOST" -p "${RESTORE_PG_PORT:-5432}" -U "${RESTORE_PG_USER:?}" -d "${RESTORE_PG_DB:?}"
    psql "$@" -XAt -v ON_ERROR_STOP=1 -c "SELECT 1 FROM pg_tables WHERE schemaname='public' LIMIT 1" > actual
    [ ! -s actual ] || { echo 'require empty PostgreSQL target' >&2; exit 1; }
    unpack "backup_pg_${file#backup_}"
    psql "$@" -Xq -v ON_ERROR_STOP=1 < dump
    pg_counts "$@" > actual
    diff expected actual
    cat actual
fi
printf '{"status":"ok","archive":"%s","rpoSeconds":%d,"rtoSeconds":%d}\n' "$file" "$((start-epoch))" "$(($(date +%s)-start))"
