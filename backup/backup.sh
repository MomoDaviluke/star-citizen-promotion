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
        if printf '%s' "$MONITOR_WEBHOOK_URL" | grep -q '[\\"[:cntrl:]]' || [ "$(printf '%s' "$MONITOR_WEBHOOK_URL" | wc -l)" -ne 0 ]; then
            echo 'invalid webhook' >&2
        else
            printf 'url = "%s"\n' "$MONITOR_WEBHOOK_URL" | curl --config - --max-time 10 -fs -H 'Content-Type: application/json' -d "$body" >/dev/null || echo 'webhook failed' >&2
        fi
    fi
    exit "$rc"
}
trap finish EXIT
trap 'exit 143' TERM INT
configure
secret DB_ROOT_PASSWORD "${DB_ROOT_PASSWORD_FILE:-}"
secret DB_PASSWORD "${DB_PASSWORD_FILE:-}"
secret PG_PASSWORD "${PG_PASSWORD_FILE:-}"
export MYSQL_PWD="${DB_ROOT_PASSWORD:-${DB_PASSWORD:?}}" PGPASSWORD="${PG_PASSWORD:-}"
days=${RETENTION_DAYS:-30}
minimum=${MIN_RETENTION_BATCHES:-3}
for n in "$days" "$minimum"; do
    case "$n" in ''|0*|*[!0-9]*) echo 'invalid retention' >&2; exit 2;; esac
done
mkdir -p "$BACKUP_DIR"
BACKUP_DIR=$(realpath "$BACKUP_DIR")
work=$(mktemp -d /tmp/dr.XXXXXXXX)
cd "$work"
stamp=$(date -u +%Y%m%d_%H%M%S)
manifest=manifest_$stamp.json
prepare() {
    file=$1
    gzip -t "$file"
    gzip -dc "$file" | awk '/^[[:space:]]*(CREATE|INSERT|COPY|ALTER)[[:space:]]/ { sql=1 } END { exit !sql }'
    if [ -n "${BACKUP_ENCRYPT_KEY:-}" ]; then
        crypt -in "$file" -out "$file.enc"
        rm "$file"
        file=$file.enc
    fi
    test -s "$file"
    sha256sum "$file" > "$file.sha256"
}
set -- -h "${DB_HOST:?}" -P "${DB_PORT:-3306}" -u "${DB_USER:?}" "${DB_NAME:?}"
mysql_counts "$@" > mysql.counts
file=backup_$stamp.sql.gz
mysqldump --single-transaction --routines --triggers "$@" | gzip > "$file"
prepare "$file"
if [ -n "$PGPASSWORD" ]; then
    set -- -h "${PG_HOST:-postgres}" -p "${PG_PORT:-5432}" -U "${PG_USER:-app_user}" -d "${PG_DB:-star_citizen_ai}"
    pg_counts "$@" > postgres.counts
    file=backup_pg_$stamp.sql.gz
    pg_dump --no-owner --no-privileges "$@" | gzip > "$file"
    prepare "$file"
fi
node /backup/manifest.mjs create "$stamp"
node /backup/manifest.mjs verify "$stamp"
for object in backup_* manifest_*.hmac; do
    [ -f "$object" ] || continue
    cp "$object" "$BACKUP_DIR/"
    cmp "$object" "$BACKUP_DIR/$object"
    if [ -n "$remote" ]; then
        rclone copyto "$object" "$remote/$object" --ignore-times
        rclone cat "$remote/$object" | cmp "$object" -
    fi
done
cp "$manifest" "$BACKUP_DIR/.$manifest"
if [ -n "$remote" ]; then
    rclone copyto "$manifest" "$remote/$manifest" --immutable
fi
mv "$BACKUP_DIR/.$manifest" "$BACKUP_DIR/$manifest"
metrics=$(mktemp "$BACKUP_DIR/.backup_metrics.XXXXXXXX")
printf 'backup_last_success_timestamp_seconds %s\n' "$(date +%s)" > "$metrics"
mv "$metrics" "$BACKUP_DIR/backup_metrics.prom"
node /backup/manifest.mjs rotate "$BACKUP_DIR" "$days" "$minimum"
if [ -n "$remote" ]; then node /backup/manifest.mjs rotate remote "$days" "$minimum"; fi
echo "published $manifest"
