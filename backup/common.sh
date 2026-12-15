#!/bin/sh
# Sourced by both entry points. Keep credentials out of argv and rclone.conf.
secret() {
    if [ -n "$2" ]; then
        value=$(cat "$2")
        [ -n "$value" ] || { echo "$1 file empty" >&2; exit 1; }
        export "$1=$value"
        unset value
    fi
}
configure() {
    secret MONITOR_WEBHOOK_URL "${MONITOR_WEBHOOK_URL_FILE:-}"
    secret BACKUP_ENCRYPT_KEY "${BACKUP_ENCRYPT_KEY_FILE:-}"
    secret BACKUP_S3_ACCESS_KEY "${BACKUP_S3_ACCESS_KEY_FILE:-}"
    secret BACKUP_S3_SECRET_KEY "${BACKUP_S3_SECRET_KEY_FILE:-}"
    export RCLONE_CONFIG=/dev/null BACKUP_ENCRYPT_KEY
    BACKUP_DIR=${BACKUP_DIR:-/backups}
    remote=${BACKUP_REMOTE_URI:-}
    if [ -n "${BACKUP_S3_BUCKET:-}" ]; then
        export RCLONE_CONFIG_DR_TYPE=s3 RCLONE_CONFIG_DR_PROVIDER="${BACKUP_S3_PROVIDER:-Other}"
        export RCLONE_CONFIG_DR_ENDPOINT="${BACKUP_S3_ENDPOINT:-}" RCLONE_CONFIG_DR_REGION="${BACKUP_S3_REGION:-us-east-1}"
        export RCLONE_CONFIG_DR_ACCESS_KEY_ID="${BACKUP_S3_ACCESS_KEY:?}" RCLONE_CONFIG_DR_SECRET_ACCESS_KEY="${BACKUP_S3_SECRET_KEY:?}"
        remote="dr:$BACKUP_S3_BUCKET/${BACKUP_S3_PREFIX:?dedicated prefix required}"
    fi
    if [ -n "$remote" ]; then
        : "${BACKUP_ENCRYPT_KEY:?remote backups require encryption}"
        case "$remote" in *..*|*[!a-zA-Z0-9_.:/-]*) echo "invalid remote" >&2; exit 2;; esac
        printf '%s\n' "$remote" | grep -Eq '^[a-zA-Z0-9_-]+:[a-zA-Z0-9_-][a-zA-Z0-9_.-]*(/[a-zA-Z0-9_-][a-zA-Z0-9_.-]*)+$' || {
            echo 'dedicated remote prefix required' >&2; exit 2
        }
        export DR_REMOTE="$remote"
    fi
}
crypt() {
    openssl enc -aes-256-cbc -pbkdf2 -iter 200000 -salt -pass env:BACKUP_ENCRYPT_KEY "$@"
}
mysql_counts() {
    for table in users ships events members projects pilots stats applications knex_migrations; do
        mariadb "$@" -NB -e "SELECT '$table',COUNT(*) FROM $table" || return 1
    done
}
pg_counts() {
    psql "$@" -XAt -v ON_ERROR_STOP=1 <<'SQL'
SELECT format('SELECT %L, count(*) FROM %I.%I', tablename, schemaname, tablename)
FROM pg_tables WHERE schemaname='public' ORDER BY tablename
\gexec
SQL
}
