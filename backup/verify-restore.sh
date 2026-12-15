#!/bin/sh
set -eu
set -o pipefail
umask 077
. /backup/common.sh
start=$(date +%s)
[ "${RESTORE_DRILL_CONFIRM:-}" = yes ] || { echo 'RESTORE_DRILL_CONFIRM=yes required' >&2; exit 2; }
target() {
    case "$2" in ''|*[!a-zA-Z0-9_]*) echo 'invalid database name' >&2; exit 2;; esac
    case "$2" in drill_?*|restore_?*|verify_?*) ;;
        *) [ "${ALLOW_CUSTOM_DRILL_DB:-}" = yes ] || { echo 'drill name required' >&2; exit 2; };;
    esac
    if [ "$(echo "$1" | tr A-Z a-z)" = "$(echo "$3" | tr A-Z a-z)" ] && [ "$2" = "${4:-$2}" ]; then
        echo 'source target collision' >&2; exit 2
    fi
}
target "${RESTORE_DB_HOST:?}" "${RESTORE_DB_NAME:?}" "${SOURCE_DB_HOST:-}" "${SOURCE_DB_NAME:-${DB_NAME:-}}"
target "$RESTORE_DB_HOST" "$RESTORE_DB_NAME" "${DB_HOST:-}" "${DB_NAME:-}"
secret RESTORE_DB_PASSWORD "${RESTORE_DB_PASSWORD_FILE:-}"
export MYSQL_PWD="${RESTORE_DB_PASSWORD:?}"
set -- -h "$RESTORE_DB_HOST" -P "${RESTORE_DB_PORT:?}" -u "${RESTORE_DB_USER:?}" "$RESTORE_DB_NAME"
tables=$(mariadb "$@" -NB -e 'SHOW TABLES')
[ -z "$tables" ] || { echo 'require empty MySQL target' >&2; exit 1; }
check_empty() {
    psql "$@" -XAt -v ON_ERROR_STOP=1 -c "SELECT 1 FROM information_schema.tables WHERE table_schema NOT IN ('pg_catalog', 'information_schema')
        UNION ALL SELECT 1 FROM pg_catalog.pg_tables WHERE schemaname NOT IN ('pg_catalog', 'information_schema') LIMIT 1"
}
import_pg() { psql "$@" -Xq -v ON_ERROR_STOP=1; }
pg() {
    "$1" -h "$RESTORE_PG_HOST" -p "${RESTORE_PG_PORT:?}" -U "${RESTORE_PG_USER:?}" -d "$RESTORE_PG_DB"
}
if [ -n "${RESTORE_PG_HOST:-}" ]; then
    RESTORE_PG_DB=${RESTORE_PG_DB:-${RESTORE_PG_NAME:?}}
    target "$RESTORE_PG_HOST" "$RESTORE_PG_DB" "${SOURCE_PG_HOST:-}" "${SOURCE_PG_DB:-${PG_DB:-}}"
    target "$RESTORE_PG_HOST" "$RESTORE_PG_DB" "${PG_HOST:-}" "${PG_DB:-}"
    secret RESTORE_PG_PASSWORD "${RESTORE_PG_PASSWORD_FILE:-}"
    export PGPASSWORD="${RESTORE_PG_PASSWORD:?}"
    tables=$(pg check_empty)
    [ -z "$tables" ] || { echo 'require empty PostgreSQL target' >&2; exit 1; }
fi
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
fetch() {
    if [ -n "$remote" ]; then rclone copyto "$remote/$1" "$1"; else cp "$BACKUP_DIR/$1" .; fi
}
manifest=$(grep -E '^manifest_[0-9]{8}_[0-9]{6}\.json$' list | sort | tail -1) || { echo 'no published batch' >&2; exit 1; }
stamp=${manifest#manifest_}
stamp=${stamp%.json}
if [ -n "${BACKUP_ENCRYPT_KEY:-}" ]; then fetch "manifest_$stamp.hmac"; fi
fetch "$manifest"
node /backup/manifest.mjs files "$stamp" > files
while read -r file; do
    fetch "$file"
    fetch "$file.sha256"
done < files
node /backup/manifest.mjs verify "$stamp"
while read -r file; do
    case "$file" in
        *.enc) crypt -d -in "$file" | gzip -dc > "$file.sql" ;;
        *) gzip -dc "$file" > "$file.sql" ;;
    esac
done < files
mariadb "$@" < "$(head -1 files).sql"
node /backup/check-schema.mjs "$@" >&2
mysql_counts "$@" > mysql.counts
if [ -n "${RESTORE_PG_HOST:-}" ]; then
    pg import_pg < "$(tail -1 files).sql" >&2
    pg pg_counts > postgres.counts
fi
node /backup/manifest.mjs report "$stamp" "$start"
