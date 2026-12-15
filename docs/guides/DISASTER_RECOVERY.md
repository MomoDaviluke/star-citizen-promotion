# 第四舰队容灾操作手册

## 目标与边界

每日 03:00（Asia/Shanghai）执行一次双库全备。全备恢复点目标 RPO ≤ 24 小时，恢复时间目标 RTO ≤ 2 小时。连续异地归档 MySQL binlog 且验证无断档后，MySQL 的 PITR 目标为 15 分钟。以上是运维目标，生产容量下须用演练计时确认。PG 没有 WAL 归档时只能回到全备。

三份数据分别是在线数据库、独立本地备份卷、另一区域或另一账号的对象存储。至少使用数据库磁盘与对象存储两种介质。生产需把本地卷放在独立设备上。同机 MinIO 只验证传输与恢复，无法抵御整机故障。启用桶版本控制和独立权限管理的不可变副本。保留策略只作用于专属前缀，锁定期与清理周期需协调。

## 准备部署

以下命令在 Linux 部署主机仓库根目录执行。确认目录内没有其他服务的数据。

```sh
sudo install -d -m 700 -o 10001 -g 10001 ./backups
sudo chgrp 101 ./ssl ./ssl/privkey.pem
sudo chmod 750 ./ssl
sudo chmod 640 ./ssl/privkey.pem
sudo chmod 644 ./ssl/fullchain.pem
docker compose --profile production build backup nginx
docker compose --profile production run --rm --no-deps backup --run-once
```

Nginx 以 101:101 只读挂载证书，对外 80/443 映射至 8080/8443。证书同步和宿主重载任务使用相同的 NGINX_GID（默认 101）。自定义组时还需在 Compose 覆盖文件中为 nginx 设置对应的 group_add。由具备修改证书权限的宿主任务运行 `scripts/reload-nginx-after-cert.sh`，仅在测试及重载均成功后记录指纹。

备份进程以 10001:10001 写入 /backups，临时空间 /tmp 应能容纳解压后的 SQL。可挂载容量受控的 tmpfs。日志见 `docker compose --profile production logs backup`。BACKUP_SCHEDULE_HHMM 为两位小时和分钟，默认 03:00。错过调度窗口后手动补跑并核对最新对象时间。RETENTION_DAYS 默认为 30，MIN_RETENTION_BATCHES 默认为 3。轮转逐批校验保底副本，只删除过期清单明确列出的对象，孤立文件需人工核对。使用独占非空子路径，禁止桶根和含 .. 的前缀。手动与定时任务共用 .backup.lock 目录和 .last_backup_date，成功当日重复运行会跳过。异常断电后须确认没有活动备份再移除残留空锁目录。设置 MONITOR_WEBHOOK_FORMAT 为 generic、dingtalk、wecom 或 slack。另设独立告警监控最后成功时间和远端对象年龄，防止容器停机或通知失败无人发现。

### 存储与密钥

通过密钥管理器将单行密钥只读挂载至容器，确保 UID 10001 可读。下例为容器内变量，路径需在部署覆盖文件中实际挂载。MySQL 与备份容器共用独立的 root 凭据。DB_ROOT_PASSWORD 与 DB_ROOT_PASSWORD_FILE 必须二选一，应用账号另从 DB_PASSWORD 与 DB_PASSWORD_FILE 中二选一。两组可分别直配或挂载。升级前须显式补齐 root 凭据，已有数据卷应使用库内实际密码。PG_PASSWORD 未配置时只备份 MySQL。归档前采集核心表行数，随后使用一致性快照。高并发写入可能造成计数差异，遇到差异应查明原因，在暂停写入的窗口重跑，禁止跳过断言。两库快照并非跨库原子事务。

```ini
DB_ROOT_PASSWORD_FILE=/run/secrets/mysql-root
DB_PASSWORD_FILE=/run/secrets/mysql
PG_PASSWORD_FILE=/run/secrets/postgres
BACKUP_ENCRYPT_KEY_FILE=/run/secrets/archive
BACKUP_S3_ACCESS_KEY_FILE=/run/secrets/s3-id
BACKUP_S3_SECRET_KEY_FILE=/run/secrets/s3-key
MONITOR_WEBHOOK_URL_FILE=/run/secrets/monitor
BACKUP_S3_BUCKET=stellar-dr
BACKUP_S3_PREFIX=production/daily
BACKUP_S3_PROVIDER=Minio
BACKUP_S3_ENDPOINT=http://minio:9000
BACKUP_S3_REGION=us-east-1
```

| 服务 | PROVIDER | ENDPOINT 示例 | REGION 示例 |
| --- | --- | --- | --- |
| AWS S3 | AWS | https://s3.ap-southeast-1.amazonaws.com | ap-southeast-1 |
| 阿里云 OSS | Alibaba | https://oss-cn-hangzhou.aliyuncs.com | cn-hangzhou |
| 腾讯云 COS | TencentCOS | https://cos.ap-guangzhou.myqcloud.com | ap-guangzhou |
| Cloudflare R2 | Cloudflare | https://ACCOUNT_ID.r2.cloudflarestorage.com | auto |
| MinIO（隔离演练） | Minio | http://minio:9000 | us-east-1 |

按实际账户替换桶名、区域和端点，COS 桶名包含 APPID。生产只用 HTTPS。也可不设 BACKUP_S3_BUCKET，改用 BACKUP_REMOTE_URI=archive:bucket/production，并通过部署覆盖文件注入 RCLONE_CONFIG_ARCHIVE_TYPE 等环境变量。rclone 配置指向 /dev/null。凭据只授权专用前缀的列举、读、写和过期删除，演练单独使用只读凭据。

异地模式强制加密。本地模式也应设置独立高熵随机密钥，例如用 `openssl rand -base64 48` 直接交给密钥托管服务。AES-256-CBC 使用随机盐和 PBKDF2 200000 次迭代。加密批次使用独立派生密钥和 HMAC-SHA256 认证清单。归档与摘要核对完成后最后发布清单。仍须确认可信对象版本，防止回滚到旧批次。每季度及泄露后轮换，记录 UTC 生效时间与密钥版本。先用新密钥完成备份和隔离还原，再撤销旧写权限。历史解密密钥须异地托管，至少保存到最后一份对应归档及其锁定版本过期。禁止入库、打印或与归档同桶保存。

## 每周及发版前演练

1. 创建隔离网络和全新空 MySQL 8、PG 16（安装同版本 pgvector）。禁止连接生产写端。使用与归档迁移版本对应的备份镜像。恢复专用密钥目录中，mysql 和 postgres 文件分别存放目标实例密码，archive 存放归档密钥，s3-id 和 s3-key 用于只读访问对象存储。下例要求当前 shell 已导出 BACKUP_S3_BUCKET、BACKUP_S3_ENDPOINT、BACKUP_S3_REGION、BACKUP_S3_PREFIX、BACKUP_S3_PROVIDER。
2. 执行下列命令。网络名和目标库名按实际替换。省略 RESTORE_PG_HOST 可只验证 MySQL。改用本地备份时取消所有远端和 S3 密钥变量，增加 `-v "$PWD/backups:/backups:ro"`。BACKUP_DIR 默认为 /backups。

```sh
docker build -f backup/Dockerfile -t stellar-dr .
docker run --rm --network drill --entrypoint /backup/verify-restore.sh \
  -v "$PWD/drill-secrets:/run/secrets:ro" \
  -e BACKUP_S3_BUCKET -e BACKUP_S3_ENDPOINT -e BACKUP_S3_REGION -e BACKUP_S3_PREFIX -e BACKUP_S3_PROVIDER \
  -e BACKUP_S3_ACCESS_KEY_FILE=/run/secrets/s3-id -e BACKUP_S3_SECRET_KEY_FILE=/run/secrets/s3-key \
  -e BACKUP_ENCRYPT_KEY_FILE=/run/secrets/archive \
  -e RESTORE_DRILL_CONFIRM=yes -e RESTORE_DB_PORT=3306 -e RESTORE_PG_PORT=5432 \
  -e RESTORE_DB_PASSWORD_FILE=/run/secrets/mysql -e RESTORE_PG_PASSWORD_FILE=/run/secrets/postgres \
  -e RESTORE_DB_HOST=mysql-drill -e RESTORE_DB_USER=root -e RESTORE_DB_NAME=drill_mysql \
  -e RESTORE_PG_HOST=pg-drill -e RESTORE_PG_USER=postgres -e RESTORE_PG_DB=drill_pg stellar-dr
```

3. 目标库名使用 drill_、verify_ 或 restore_ 前缀，自定义需 ALLOW_CUSTOM_DRILL_DB=yes。传入 SOURCE_DB_HOST、SOURCE_DB_NAME 和 SOURCE_PG_HOST、SOURCE_PG_DB 可额外拦截源库重用。所有目标须为空，PG 覆盖全部非系统 schema。脚本只选择最新已发布清单，忽略未发布的残留归档。配置加密时先验 .hmac，再核对全部大小及 SHA-256 后解密。已发布的清单损坏或缺件时中止，禁止静默跳过。检查只读 checkSchema、Knex 账本顺序及锁、MySQL 核心表和 PG public 表行数。只接受退出码 0、行数完全匹配和最终 JSON。报告含 status、batchId、databases、migrations、rowChecks。archiveAgeSeconds 是演练开始时归档年龄，restoreDurationSeconds 包含预检至验证结束的时间。另行记录资源准备、流量切换和业务恢复总耗时。缺包、旧格式无计数、错密钥或失败均阻断发布，保留脱敏日志并销毁临时实例、卷和密钥挂载。重试使用新空库。
4. 人工恢复指定版本时先将完整批次的 manifest_*.json、对应 .hmac（加密时）、全部可信归档及同名 .sha256 放入独立目录，按本地模式执行。单独检查 SQL 可使用以下命令，输出仅保存在隔离临时卷。

```sh
umask 077
sha256sum -c "$archive.sha256" || exit 1
openssl enc -d -aes-256-cbc -pbkdf2 -iter 200000 -salt -pass file:/run/secrets/archive -in "$archive" -out /tmp/recovery.sql.gz || exit 1
gzip -t /tmp/recovery.sql.gz || exit 1
```

## MySQL Binlog 按时间点恢复

- 事前开启 ROW binlog，持续加密异地归档并监测断档。建立 PITR 基线时暂停写入、排空事务，用 MySQL 8 的 `SHOW MASTER STATUS` 记录文件名、位置和 GTID，完成全备并再次确认位置未变后再放开写入。把坐标与归档版本绑定。日常脚本不自动归档 binlog 或推断坐标。缺少可靠基线时只能恢复全备。
- 事故时隔离写端，保存剩余日志和证据。确认最后正常事务与 UTC 截止时间。在隔离实例还原对应基线，按顺序检查日志连续性和校验和。以下示例使用 MySQL 8 客户端与预配置的演练登录路径，替换位置、时间及连续文件列表。
- `TZ=UTC mysqlbinlog --verify-binlog-checksum --start-position=157 --stop-datetime='2026-12-15 03:14:00' binlog.000021 binlog.000022 > /tmp/replay.sql`。先审查事务边界，秒内有多笔事务时改用精确 stop-position。确认工具成功后再运行 `mysql --login-path=drill < /tmp/replay.sql`。不得对已重放实例重复执行。
- 核验迁移、关键业务数据（舰船、成员、活动与申请）、最后正常写入及错误事务未出现。重新计算恢复点与耗时。失败就销毁临时库并从基线重新开始。

## 主库故障切换与回切

1. 值班人宣布维护，暂停 API 写入、后台任务和迁移，隔离旧主的网络与写凭据，确认没有双写。
2. 比对候选副本的 `SHOW REPLICA STATUS\G`、GTID、最后成功事务及复制错误。追平中继日志，记录缺口。超出 RPO 时由事故负责人确认数据损失范围，优先评估 PITR。
3. 选定唯一新主，执行 `STOP REPLICA`，确认旧主已隔离后关闭新主 super_read_only 和 read_only。切换 DB_HOST、端口、账号及可信 RSA 公钥。暂时清空 DB_READ_HOST，使所有读走新主。重启连接池，处理 Redis 旧缓存，验证就绪、登录、申请写入回读与活动报名。
4. 小流量恢复，观察错误率、延迟和数据一致性，再恢复写任务。旧主从新主重建为只读副本，追平后才恢复 DB_READ_HOST。回切重复同一隔离和核对流程，禁止直接恢复旧主写权限。

## 舰库上线与季度检查

空舰库初次上线时，在已安装服务端依赖的仓库显式提供 DB_HOST、DB_USER、DB_NAME、密码或密码文件和可信 DB_SERVER_PUBLIC_KEY，执行 `node server/scripts/seed-fleet.mjs`。非空库会拒绝初始化。保留原有 slug 作为 ID，后台编辑决定在线列表与详情，静态图鉴补全型号规格。VITE_USE_API=false 可显式离线。副本应使用仅 SELECT 的 DB_READ_USER，按需提供独立 DB_READ_SERVER_PUBLIC_KEY。

- [ ] 验证跨区域对象版本、锁定、密钥轮换和历史密钥可用性。
- [ ] 随机抽取历史归档及最新归档，分别演练本地、远程和损坏阻断。
- [ ] 保存双库行数、迁移、归档年龄、端到端恢复时间和告警回执。
- [ ] 演练 binlog 截止点、旧主隔离、提升、回切和副本延迟。
- [ ] 清理临时资源，登记负责人、日期、差距与整改期限。

### 启用备份时效告警

清单发布后，备份任务在 BACKUP_DIR 原子更新 backup_metrics.prom。让 node_exporter
以备份用户身份读取该目录（文件权限 0600），设置 --collector.textfile.directory
指向该目录。确认 /metrics 有 backup_last_success_timestamp_seconds 后，取消
deploy/observability/prometheus.yml 中 backup 采集任务的注释，调整地址并重载。
保留任务名 backup。每个目标超过 26 小时未更新或连续 10 分钟缺失指标时触发
BackupStale。默认未配置目标时不会触发。
