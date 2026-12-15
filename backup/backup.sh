#!/bin/sh
# ============================================
# MySQL 数据库备份脚本
# @description 执行 mysqldump，gzip 压缩，保留 30 天
# @usage 由 crond 每天 03:00 自动调用
# ============================================

if [ -w /proc/1/fd/1 ] && ( : >>/proc/1/fd/1 ) 2>/dev/null; then
    exec >>/proc/1/fd/1 2>&1
else
    exec >>/var/log/backup.log 2>&1
fi

set -e
set -o pipefail

# 环境变量校验
: "${DB_HOST:?DB_HOST must be set}"
: "${DB_USER:?DB_USER must be set}"
if [ -z "${DB_PASSWORD:-}" ] && [ -n "${DB_PASSWORD_FILE:-}" ]; then
    DB_PASSWORD=$(cat "$DB_PASSWORD_FILE") || exit 1
fi
if [ -z "${PG_PASSWORD:-}" ] && [ -n "${PG_PASSWORD_FILE:-}" ]; then
    PG_PASSWORD=$(cat "$PG_PASSWORD_FILE") || exit 1
    : "${PG_PASSWORD:?PG_PASSWORD_FILE is empty}"
fi
: "${DB_PASSWORD:?DB_PASSWORD must be set}"
: "${DB_NAME:?DB_NAME must be set}"
DB_PORT="${DB_PORT:-3306}"
RETENTION_DAYS="${RETENTION_DAYS:-30}"
BACKUP_DIR="${BACKUP_DIR:-/backups}"

# 创建备份目录
mkdir -p "$BACKUP_DIR"

TIMESTAMP=$(date +%Y%m%d_%H%M%S)
BACKUP_FILE="$BACKUP_DIR/backup_${TIMESTAMP}.sql.gz"

echo "[$(date '+%Y-%m-%d %H:%M:%S')] 🔄 开始备份数据库 $DB_NAME..."

# 执行 mysqldump 并 gzip 压缩
# --single-transaction: InnoDB 一致性快照，不锁表
# --routines --triggers: 包含存储过程和触发器
# 注：alpine mysql-client 实际为 mariadb-client，不支持 --set-gtid-purged=OFF
if mysqldump \
    --host="$DB_HOST" \
    --port="$DB_PORT" \
    --user="$DB_USER" \
    --password="$DB_PASSWORD" \
    --single-transaction \
    --routines \
    --triggers \
    "$DB_NAME" 2>/tmp/mysqldump_error.log | gzip > "$BACKUP_FILE"; then
    SIZE=$(du -h "$BACKUP_FILE" | cut -f1)
    echo "[$(date '+%Y-%m-%d %H:%M:%S')] ✅ 备份成功: $BACKUP_FILE ($SIZE)"
else
    echo "[$(date '+%Y-%m-%d %H:%M:%S')] ❌ 备份失败:"
    cat /tmp/mysqldump_error.log >&2
    rm -f "$BACKUP_FILE"
    exit 1
fi

# 向量库单独存档，共用保留策略。失败时保留已完成的 MySQL 备份。
pg_status=0
if [ -z "${PG_PASSWORD:-}" ] || ! command -v pg_dump >/dev/null 2>&1; then
    echo "跳过 PostgreSQL 备份：未配置 PG_PASSWORD 或未安装 pg_dump"
else
    PG_FILE="$BACKUP_DIR/backup_pg_${TIMESTAMP}.sql.gz"
    if PGPASSWORD="$PG_PASSWORD" pg_dump -h "${PG_HOST:-postgres}" -p "${PG_PORT:-5432}" \
        -U "${PG_USER:-app_user}" -d "${PG_DB:-star_citizen_ai}" | gzip > "$PG_FILE"; then
        echo "PostgreSQL 备份成功: $PG_FILE"
    else
        rm -f "$PG_FILE"
        echo "PostgreSQL 备份失败" >&2
        pg_status=1
    fi
fi

# 清理过期备份
echo "[$(date '+%Y-%m-%d %H:%M:%S')] 🧹 清理 $RETENTION_DAYS 天前的备份..."
find "$BACKUP_DIR" -name "backup_*.sql.gz" -type f -mtime +$RETENTION_DAYS -delete
REMAINING=$(find "$BACKUP_DIR" -name "backup_*.sql.gz" -type f | wc -l)
echo "[$(date '+%Y-%m-%d %H:%M:%S')] 📊 当前保留备份文件数: $REMAINING"
exit "$pg_status"
