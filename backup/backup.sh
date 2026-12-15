#!/bin/sh
set -eu
set -o pipefail
umask 077
. /backup/common.sh
work=
finish() {
    rc=$?
    trap - EXIT
    [ -z "${work:-}" ] || rm -rf "$work"
    status=failed
    if [ "$rc" = 0 ]; then status=success; fi
    echo "backup $status"
    if [ -n "${MONITOR_WEBHOOK_URL:-}" ]; then
        case "${MONITOR_WEBHOOK_FORMAT:-generic}" in
            dingtalk|wecom) body='{"msgtype":"text","text":{"content":"backup '$status'"}}' ;;
            slack) body='{"text":"backup '$status'"}' ;;
            *) body='{"job":"backup","status":"'$status'","exitCode":'$rc'}' ;;
        esac
        curl --max-time 10 -fs -H 'Content-Type: application/json' -d "$body" -- "$MONITOR_WEBHOOK_URL" >/dev/null || echo 'webhook failed' >&2
    fi
    exit "$rc"
}
trap finish EXIT
trap 'exit 143' TERM INT
if [ -n "${DB_ROOT_PASSWORD_FILE:-}" ] || [ -n "${DB_ROOT_PASSWORD:-}" ]; then
    DB_PASSWORD=${DB_ROOT_PASSWORD:-}
    DB_PASSWORD_FILE=${DB_ROOT_PASSWORD_FILE:-}
fi
configure
days=${RETENTION_DAYS:-30}
echo "$days" | grep -Eq '^[1-9][0-9]*$' || exit 2
if [ -n "$remote" ]; then : "${BACKUP_ENCRYPT_KEY:?remote backups require encryption}"; fi
mkdir -p "$BACKUP_DIR"
BACKUP_DIR=$(realpath "$BACKUP_DIR")
work=$(mktemp -d /tmp/dr.XXXXXXXX)
cd "$work"
stamp=$(date -u +%Y%m%d_%H%M%S)
publish() {
    file=$1
    if [ -n "${BACKUP_ENCRYPT_KEY:-}" ]; then
        crypt -in "$file" -out "$file.enc"
        rm "$file"
        file=$file.enc
    fi
    sha256sum "$file" > "$file.sha256"
    cp "$file" "$file.sha256" "$BACKUP_DIR/"
    if [ -n "$remote" ]; then
        rclone copy . "$remote" --include "/$file" --include "/$file.sha256"
    fi
    echo "saved $file"
}
set -- -h "${DB_HOST:?}" -P "${DB_PORT:-3306}" -u "${DB_USER:?}" "${DB_NAME:?}"
mysql_counts "$@" > counts
file=backup_$stamp.sql.gz
{ printf '%s\n' "-- counts $(base64 -w0 counts)"; mysqldump --single-transaction --routines --triggers "$@"; } | gzip > "$file"
publish "$file"
if [ -n "$PGPASSWORD" ]; then
    set -- -h "${PG_HOST:-postgres}" -p "${PG_PORT:-5432}" -U "${PG_USER:-app_user}" -d "${PG_DB:-star_citizen_ai}"
    pg_counts "$@" > counts
    file=backup_pg_$stamp.sql.gz
    { printf '%s\n' "-- counts $(base64 -w0 counts)"; pg_dump --no-owner --no-privileges "$@"; } | gzip > "$file"
    publish "$file"
fi
for suffix in sql.gz sql.gz.enc sql.gz.sha256 sql.gz.enc.sha256; do
    find "$BACKUP_DIR" -maxdepth 1 -type f -name "backup_*.$suffix" -mtime "+$days" -delete
    if [ -n "$remote" ]; then
        rclone delete "$remote" --min-age "${days}d" --include "/backup_*.$suffix"
    fi
done
