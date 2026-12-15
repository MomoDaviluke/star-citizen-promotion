# Stellar Nexus 企业级平台演进详细计划

> **基线**：`main` `f4cdabd`（2026-12-14，V6「穿过舷窗」单机生产就绪基线，1,660 单测 + 111 E2E）
> **约束**：严格遵守 `AGENTS.md` 硬约束——**设计先于编码、TDD 测试先于实现、验证先于完成、阶段严格串行**；所有前端演进必须完整保留 V6 视觉体系。

**目标：** 将 Stellar Nexus 从「高质量单机生产级」演进为可稳定运行在企业级云平台 / Kubernetes 集群上的**高可用、无状态水平可扩展、零信任安全合规、全链路可观测、强类型易维护**的企业级全栈系统。

**核心架构决策：** 采用 **Modular Monolith（模块化单体）+ Stateless Replicas（无状态多副本）+ Dedicated Worker（独立后台任务进程）+ Cloud-Native Delivery（Helm/K8s + Compose 双轨）**，拒绝过早拆微服务带来的分布式事务与运维税，把工程预算全部投在真正的稳定性、安全、容灾与长期维护性上。

---

## 一、现状与企业级标准差距总览

| 维度 | 当前水位（单机生产级） | 企业级目标水位 | 关键瓶颈代码位置 |
|---|---|---|---|
| **水平扩展** | 单机进程内缓存 / 限流 / WS / 定时任务，无法多副本 | 彻底无状态，支持 `2..N` 副本自动扩缩容 | `server/src/middleware/cache.ts:49`、`rateLimiters.ts`、`websocket.ts`、`index.ts:498` |
| **故障容灾** | 连接池无限排队、Redis 宕机挂十余秒、本地单盘备份 | 超时/排队上限/熔断器、异地加密备份 + 自动还原演练、读写分离预留 | `server/src/database/pool.ts:32`、`redisClient.ts:15`、`backup/backup.sh` |
| **安全与合规** | 单一 7 天 JWT、粗粒度 3 角色、501 忘密、env 明文密钥 | 短效 Access + 轮换 Refresh（防重放）、设备会话管理、细粒度 RBAC、真实忘密/MFA、Secrets 文件注入、镜像扫描 + SBOM | `server/src/routes/auth.ts`、`middleware/auth.ts`、`config/index.ts` |
| **可观测性** | 自研单机 5s 监控 + 基础 Prometheus 指标 | OpenTelemetry 全链路追踪（`traceId` 贯穿日志/SQL/LLM）+ Grafana 看板 + Alertmanager SLO 告警 | `server/src/index.ts`、`middleware/metrics.ts`、`utils/logger.ts` |
| **可维护性** | 前端纯 JS、4 个 700–1141 行巨型视图、219 条前端警告、前后端契约手写 | 前后端共享强类型契约、前端渐进 TS 化、巨型视图拆分 ≤ 300 行、0 lint 警告硬门禁 | `Calendar.vue`(1141)、`Monitor.vue`(1057)、`RecruiterTerminal.vue`(923)、`server/src/index.ts`(517) |
| **平台交付** | 单机 Docker Compose + 手工上机操作 | Helm Chart / K8s（HPA/PDB/NetworkPolicy/迁移 Hook）+ 签名镜像发布流水线 + 压测 SLO 门禁 | `docker-compose.yml`、`.github/workflows/ci.yml` |

---

## 二、总体目标架构

```mermaid
flowchart TB
    Users["公网用户 / 移动端 / 外部 MCP 客户端"]
    CDN["CDN / WAF / 云负载均衡 (TLS 终止 · DDoS 防护)"]

    subgraph Platform["企业级运行平台 (Kubernetes / 云容器平台)"]
        ING["Ingress / Nginx 网关 (SSE 无缓冲 · 统一安全头 · 精确受信代理)"]

        subgraph StatelessAPI["API 无状态多副本 (HPA 2..N Replicas · 非 root · 只读 FS)"]
            API1["Backend API Pod #1<br/>createApp() · 熔断器 · OTel"]
            API2["Backend API Pod #N<br/>createApp() · 熔断器 · OTel"]
        end

        subgraph WorkerTier["后台任务层 (分布式锁防重)"]
            WRK["Worker Pod (RUN_MODE=worker)<br/>告警评估 · 审计清理 · 异步邮件/Webhook"]
        end

        MIG["Pre-Upgrade Job<br/>db:migrate (forward-only 门禁)"]
    end

    subgraph SharedState["共享状态与消息总线 (Redis 高可用 / 哨兵)"]
        REDIS[("Redis<br/>限流存储 · 共享 HTTP 缓存 · 会话 · Pub/Sub WS 广播 · 分布式锁")]
    end

    subgraph Storage["高可用数据与异地容灾"]
        MYSQL_W[("MySQL 8 主库<br/>Binlog PITR")]
        MYSQL_R[("MySQL 8 只读副本 (可选)")]
        PG[("PostgreSQL 16 + pgvector")]
        OBJ[("异地对象存储 S3 / OSS / R2<br/>加密定时备份 + 自动还原校验")]
    end

    subgraph Observability["可观测性平台"]
        OTEL["OTel Collector → Jaeger/Tempo · Prometheus · Grafana · Alertmanager"]
    end

    Users --> CDN --> ING
    ING --> API1 & API2
    API1 & API2 <--> REDIS
    API1 & API2 <--> MYSQL_W
    API1 & API2 --> MYSQL_R
    API1 & API2 <--> PG
    WRK <--> REDIS & MYSQL_W
    MIG --> MYSQL_W
    MYSQL_W -.->|"每日加密归档"| OBJ
    PG -.->|"每日加密归档"| OBJ
    API1 & API2 & WRK -.->|"Metrics / Logs / Traces"| OTEL
```

---

## 三、分阶段串行实施计划（Phase E1 → E6）

---

### Phase E1：后端容灾基座与入口解耦（抗雪崩与优雅生命周期）

**目标：** 根除单机级联故障（无限排队、Redis 阻塞、未捕获异常、停机强杀），将巨型入口拆为可复用的模块化装配。

#### 任务 E1.1：拆解 `server/src/index.ts`（517 行）为模块化工厂
- **创建：**
  - `server/src/app.ts`：导出 `createApp(deps?)`，组装安全中间件、路由、监控与错误处理，无全局监听副作用。
  - `server/src/bootstrap/lifecycle.ts`：统一管理启动检查、`SIGTERM`/`SIGINT`、`uncaughtException`/`unhandledRejection` 全局兜底日志与优雅退出、`server.closeIdleConnections()`、审计清理定时器句柄摘除及全资源有序排空。
- **修改：** `server/src/index.ts`（缩减为 ~50 行进程入口）、`server/src/middleware/auditLogger.ts`（`startAuditCleanupJob()` 返回 `stop()` 句柄）。
- **测试：** `server/tests/bootstrap/lifecycle.test.ts`（验证重复信号幂等、定时器清理、异常兜底不泄漏连接）。

#### 任务 E1.2：连接池排队限流、超时防护与通用熔断器
- **创建：** `server/src/utils/circuitBreaker.ts`（轻量三态熔断器 `CLOSED` / `OPEN` / `HALF_OPEN`，可配置失败阈值、冷却时间、半开探测数，零外部依赖）。
- **修改：**
  - `server/src/database/pool.ts`：`queueLimit` 默认由 `0` 改为可配有限值（`DB_QUEUE_LIMIT`，默认 `100`）；新增 `connectTimeout: 10000`；排队溢出错误在 `errorHandler.ts` 映射为 `503 Service Unavailable` + `Retry-After` 头；新增慢查询日志（超过 `SLOW_QUERY_MS=500` 记录 SQL 模板与耗时，禁止记录参数值）。
  - `server/src/services/ai/redisClient.ts`：配置 `connectTimeout: 2000`、`commandTimeout: 2000`、`maxRetriesPerRequest: 1`、`enableOfflineQueue: false`，并用 `CircuitBreaker` 包装读写，**Redis 宕机响应时间从 ~16 秒降至 ≤ 50ms 快速降级**。
  - `server/src/services/ai/llmService.ts` 与 `providers/index.ts`：为每个外部 LLM Provider 实例接入独立熔断器 + 指数退避（含 Jitter），主 Provider 连续异常时短时间直接跳过走备用槽位。
  - 新增 `server/src/middleware/requestTimeout.ts`：普通 API 默认 15s 超时（返回 `504` 并触发 `AbortSignal`），SSE 路径放行至 180s。
- **测试：** `server/tests/utils/circuitBreaker.test.ts`、Redis 离线快速降级测试、连接池过载 503 测试。

**E1.1 / E1.2 本地验收通过（2026-12-14）**。后端 typecheck、build、Jest 889 项及前端 Vitest 795 项通过。后端 lint 0 错误，18 条警告均在未改动文件，20 个改动 TS 文件单独检查为 0 警告。模拟 SIGTERM 时真实本地 WebSocket 在 1 秒内排空并正常退出。构建产物连接立即断开的本地 TCP 服务，连续 6 次创建招募官会话均返回 503，最慢 13.8 ms，第 5 次后熔断，第 6 次耗时 1.8 ms。此结果仅覆盖本地断连场景。

**Phase E1 验收门禁：** 后端全量 Jest + typecheck + lint 通过；模拟断开 Redis 后 AI 请求 < 200ms 返回明确降级响应；模拟发 `SIGTERM` 无强制超时退出。

---

### Phase E2：全面无状态化与水平扩展（支持 2..N 多副本部署）

**目标：** 彻底消除 4 处单机进程内存态，使 `backend` 可任意多副本并行部署且行为 100% 一致。

#### 任务 E2.1：分布式速率限制（Redis 共享 + IPv6 归一化 + 降级兜底）
- **创建：** `server/src/middleware/redisRateLimitStore.ts`（基于现有 `ioredis` 实现 `express-rate-limit` `Store` 接口，使用原子 `INCR + PEXPIRE` Lua 脚本，零额外依赖；熔断时自动降级本地窗口并记录告警）。
- **修改：**
  - `server/src/middleware/rateLimiters.ts`、`routes/ai.ts`、`routes/applications.ts`、`routes/mcp.ts`：统一通过工厂 `createRateLimiter()` 生成，全量启用 IPv6 `/64` 掩码防轮换绕过、统一 JSON 429 错误体、在配置 `REDIS_URL` 时自动启用共享存储。
- **测试：** 双 limiter 实例共用同一 Redis（或 mock Redis）验证跨实例共享计数与 Redis 故障降级。

#### 任务 E2.2：分布式 HTTP 缓存与 O(1) 命名空间版本失效
- **创建：** `server/src/middleware/cacheStore.ts`（抽象 `CacheStore` 接口，提供 `MemoryCacheStore` 与 `RedisCacheStore`）。
- **核心设计：** 每个资源域（`stats`/`fleet`/`members`/`pilots`/`projects`/`settings`）维护版本号键 `httpcache:ver:<domain>`；缓存键包含版本号 `httpcache:v<N>:<normalizedKey>`；写操作失效只需 `INCR httpcache:ver:<domain>`（**O(1) 原子操作，严禁在生产 Redis 使用 `KEYS *`**），旧版本键随 TTL 自然过期。
- **修改：** `server/src/middleware/cache.ts`、`routes/admin.ts`（`/clear-cache` 同步递增全部域版本号实现集群级清缓存）。
- **测试：** 模拟双节点写入/失效，验证节点 A 写库后节点 B 立即读到最新数据。

#### 任务 E2.3：WebSocket 跨节点事件总线（Redis Pub/Sub）
- **创建：** `server/src/services/wsEventBus.ts`（基于独立 Redis Pub/Sub 连接，支持 `publishRevoke(userId)`、`publishToUser(userId, payload)`、`publishBroadcast(payload)`，未配置 Redis 时无缝退化为进程内直调）。
- **修改：** `server/src/websocket.ts`、`routes/auth.ts`：任何节点触发登出、改密或 `bootstrapAdmin --promote`，经 Pub/Sub 广播至全部副本，所有节点同步写入 `recentlyRevoked` 并以 `4001` 断开该用户活跃连接。
- **测试：** 模拟双 WS Server 实例共享总线，验证节点 A 撤销会话时节点 B 活跃连接被实时断开。

#### 任务 E2.4：业务 API 与后台 Worker 进程解耦 + 分布式锁
- **创建：**
  - `server/src/utils/distributedLock.ts`（Redis `SET key token NX PX ttl` + Lua 原子校验 token 释放锁）。
  - `server/src/worker.ts`（独立后台进程入口，只运行监控调度、审计清理、告警/回报保留清理及后续异步任务）。
- **修改：** `server/src/index.ts`、`server/package.json`（新增 `"start:worker": "node dist/worker.js"`）、`docker-compose.yml`（通过 `RUN_MODE=api|worker|all` 灵活切换：单机用 `all`，集群拆为多副本 `api` + 独立 `worker`）。
- **测试：** 分布式锁互斥与超时释放测试、双 Worker 并发仅执行一次清理测试。

**Phase E2 验收门禁：** 本地同时起 2 个不同端口的后端实例连接同一 MySQL + Redis，验证限流共享、缓存跨节点失效、跨节点 WS 撤销、定时任务防重全部通过。

**E2.1–E2.4 与 E1–E2 Claude 评审修复本地验收通过（2026-12-14，提交 `954418b` + `5c302ad`）**：后端 Jest 922/922、前端 Vitest 795/795、改动源码 lint 0 警告；实测双 API（38161/38162）+ 双 Worker + MySQL 8 + Redis 7 共享限流、跨节点 O(1) 缓存失效、WS 远端 `4001` 撤销、周期锁互斥，以及 504 迟到回包抑制与活跃 SSE 停机排空。

---

### Phase E3：企业级零信任安全、细粒度 RBAC 与审计合规

**目标：** 对标企业安全评审标准（OWASP ASVS Level 2），补齐会话治理、最小权限、真实忘密、CSRF 防护、AI 成本闸门与密钥安全。

#### 任务 E3.1：双 Token 会话轮换、设备管理与真实密码重置
- **迁移（forward-only）：**
  - `server/migrations/20261215000001_create_user_sessions_table.js`：`user_sessions`（`id`, `user_id`, `token_family`, `refresh_token_hash`, `user_agent_summary`, `last_active_at`, `expires_at`, `revoked_at`, `created_at`）。
  - `server/migrations/20261215000002_create_password_reset_tokens_table.js`：`password_reset_tokens`（`id`, `user_id`, `token_hash` SHA-256, `expires_at`, `used_at`, `created_at`）。
  - 同步更新 `server/src/database/schema.ts` 与 `server/scripts/check-migration-paths.mjs`。
- **认证升级：**
  - 拆分为 **15 分钟 Access Cookie**（`auth_token`）+ **7 天 Refresh Cookie**（`refresh_token`，`Path=/api/v1/auth/refresh`）；
  - 实现 Refresh Token 一次性轮换 + **重放检测（Reuse Detection）**：旧刷新令牌被重放时吊销整个 `token_family` 并记高危审计日志；
  - 新增 `GET /api/v1/auth/sessions` 与 `DELETE /api/v1/auth/sessions/:id`（前端 `/profile` 支持查看/踢出其他设备）；
  - 新增 `server/src/services/mailService.ts`（抽象 `MailProvider`：SMTP / Resend / DevConsole），落地 `POST /api/v1/auth/password-reset` 与 `POST /api/v1/auth/password-reset/:token`（统一 200 防邮箱枚举、15 分钟过期、用后失效并撤销全部旧会话），淘汰 `501 NOT_IMPLEMENTED`。
- **可选扩展位：** 预留管理员 **TOTP MFA**（`users.mfa_secret_enc`, `mfa_enabled`）与 **OIDC 身份提供者适配器**接口。

#### 任务 E3.2：显式 CSRF 防护与细粒度 Permission-based RBAC
- **创建：**
  - `server/src/middleware/csrfOriginGuard.ts`：对所有 `POST/PUT/PATCH/DELETE` 带 Cookie 请求校验 `Origin` / `Referer` 严格命中 `ALLOWED_ORIGINS`（兼容无 Cookie 的 API Key / MCP 客户端）。
  - `server/src/config/permissions.ts`：定义细粒度权限矩阵（`applications:read`、`applications:review`、`members:write`、`projects:write`、`events:write`、`monitor:read`、`settings:write`、`system:admin`），角色升级支持 `super_admin` / `recruiter` / `operator` / `member`（向后兼容旧 `admin` 映射全部权限），路由由 `requireAdmin` 渐进升级为 `requirePermission(...)`。
- **审计增强：** `server/src/middleware/auditLogger.ts` 增加关键操作变更前后字段摘要（脱敏后）与管理员按时间/动作导出审计记录（CSV/JSON）。

#### 任务 E3.3：AI / MCP 企业成本闸门与密钥/供应链安全
- **AI / MCP 防护：**
  - `server/src/routes/mcp.ts`：支持配置 `MCP_API_KEYS` 开启 Bearer 鉴权（为后续引入写类 MCP 工具做好强安全边界）；
  - `server/src/services/ai/tokenBudget.ts`：基于 Redis 的每日全局 Token/请求配额闸门（`LLM_DAILY_REQUEST_LIMIT`），超额自动熔断防账单失控；
- **密钥文件注入：** `server/src/config/environment.ts` 支持 `*_FILE` 约定（如 `JWT_SECRET_FILE`、`DB_PASSWORD_FILE`、`PG_PASSWORD_FILE`），无缝对接 Docker Secrets / Kubernetes Secrets Volume，生产容器不暴露敏感环境变量。
- **CI 供应链门禁：** `.github/workflows/ci.yml` 新增 **Gitleaks 密钥扫描**、**Trivy 镜像漏洞扫描** 与 **CycloneDX SBOM 生成**。

**Phase E3 验收门禁：** Refresh 重放检测、设备踢出、真实忘密闭环、CSRF 跨站拒绝、RBAC 最小权限、Secrets 文件读取全部单测 + 集成测试通过；CI 安全扫描全绿。

**E3.1–E3.3 本地实施验收通过（2026-12-14，提交 `38e3cd2`，待复工后执行 Claude 独立评审）**：后端 Jest 942/942、前端 Vitest 801/801、Chromium 账户用例 4/4、后端生产依赖审计 0 漏洞、18 条正向迁移路径与真实 MySQL 安全流程、Redis 7 并发配额、Gitleaks（0 泄露）、双端 CycloneDX SBOM 与 Trivy 生产 API 镜像（0 HIGH/CRITICAL）全过。Trivy 文件系统扫描对 `Dockerfile.nginx` 与 `backup/Dockerfile` 的 2 项 `AVD-DS-0002`（root 运行）按决策保留拦截，顺延至 Phase E4 统一完成非 root 部署改造。详见阶段交接文档 [2026-12-14-enterprise-e3-handoff.md](../handoffs/2026-12-14-enterprise-e3-handoff.md)。

---

### Phase E4：数据层高可用、异地容灾（DR）与单一事实源

**目标：** 建立符合企业 **3-2-1 备份原则** 的异地容灾与自动化恢复校验能力，并消除前后端数据双源分裂。

#### 任务 E4.1：加密异地备份 + 自动化还原演练
- **修改：** `backup/Dockerfile`、`backup/backup.sh`：
  - 安装 `rclone`（或轻量 AWS CLI / S3 工具）与 `age`（或 `openssl` 对称加密）；
  - 备份完成后计算 `.sha256` 校验和，配置 `BACKUP_ENCRYPT_KEY` 时加密归档，配置 `BACKUP_REMOTE_URI`（支持 S3 / 阿里云 OSS / 腾讯云 COS / Cloudflare R2）时自动上传异地对象存储并按策略轮转；
  - 备份成功/失败均通过 `MONITOR_WEBHOOK_URL` 推送状态通知（消除“静默备份失败”盲区）。
- **创建：** `backup/verify-restore.sh`：每周或发版前自动拉取最新加密备份包 → 解密校验 SHA-256 → 还原至一次性临时 MySQL/PG 实例 → 执行 `checkSchema` 与核心表行数断言 → 输出 RPO/RTO 演练报告。
- **文档：** 新增 `docs/guides/DISASTER_RECOVERY.md`，明确定义 **RPO/RTO 目标、MySQL Binlog PITR 按时间点恢复步骤、主库故障切换 SOP**。

#### 任务 E4.2：MySQL 读写分离支持与静态/动态数据统一
- **修改：** `server/src/database/pool.ts`：支持可选 `DB_READ_HOST` 初始化只读连接池，导出 `queryRead()` 供公开读接口与报表/统计使用（未配置只读库时零成本复用主库连接池）。
- **数据单一事实源收敛：**
  - 评估将 `src/data/shipDatabase.js`（883 行）与精选活动目录收口为：数据库作为唯一编辑源（或由结构化种子/管理后台维护），前端仅保留极简离线骨架回退，并通过 Redis 共享缓存承载 99% 公网读流量，彻底结束“后台与前台两套数据”的历史债。

**Phase E4 验收门禁：** 在本地模拟 MinIO/S3 跑通加密备份上传 → `verify-restore.sh` 自动下载解密还原 → `checkSchema` 与数据行数 100% 校验通过。

**E4.1–E4.3 与 Checkpoint 2 独立评审修复本地验收通过（2026-12-15，提交 `83029d2` + `0bff551`）**：
- `backup/Dockerfile`（非 root UID 10001）与 `Dockerfile.nginx`（非 root UID 101，8080/8443）完成去 root 改造，彻底消除 Trivy `AVD-DS-0002`（无任何豁免）。
- 本地 MySQL 8.0.46 + PostgreSQL 16.15 + MinIO 实测加密备份上传、模拟中断仅留下未发布对象、独立容器验签解密还原（19 条迁移与行数校验 100% 通过），篡改归档/无确认/源库冲突/路径穿越/非演练库名均按预期拒绝。
- `pool.ts` 接入可选 `DB_READ_HOST` 只读连接池与主库回退，`server/scripts/seed-fleet.mjs` 显式收敛舰库单一事实源。
- 回归结果：后端 Jest 963 套件/用例全绿、前端 Vitest 817 项通过、Trivy 0.65.0 扫描文件系统与 API / Nginx / Backup 生产镜像均为 0 HIGH / 0 CRITICAL。

---

### Phase E5：企业级可观测性（Metrics / Logs / Traces）与 API 契约治理

**目标：** 从单机自研监控升级为行业标准 OpenTelemetry + Prometheus + Grafana + Alertmanager 观测生态，同时保留 Admin 面板快捷视图。

#### 任务 E5.1：OpenTelemetry 全链路追踪与日志关联
- **创建：** `server/src/observability/tracing.ts`（通过 `OTEL_EXPORTER_OTLP_ENDPOINT` 按需启停，自动采集 Express / HTTP / MySQL2 / pg / ioredis Span）。
- **修改：**
  - `server/src/utils/logger.ts`：从 OTel 活跃 Context 提取 `traceId` / `spanId` 自动写入每条 JSON 日志；
  - `server/src/middleware/requestId.ts`：响应头同时透出 `X-Request-Id` 与 `X-Trace-Id`，前端报错/问题回报自动携带。

#### 任务 E5.2：完整指标体系与开箱即用观测资产
- **修改：** `server/src/middleware/metrics.ts`：补充业务与稳定性核心指标：
  - `db_slow_queries_total`、`circuit_breaker_state{name}`、`cache_requests_total{result=hit|miss}`、`llm_requests_total{provider,status}`、`llm_first_token_duration_seconds`、`ws_active_connections`、`applications_submitted_total`、`deprecated_api_requests_total`（观测旧 `/api/*` 剩余流量以便安全退役）。
- **创建：** `deploy/observability/`：
  - `prometheus.yml`（标准抓取与标签配置）
  - `alerts.yml`（SLO 可用性 99.9% / P95 延迟 / 5xx 燃烧率 / 连接池枯竭 / 熔断打开 / 备份超期告警规则）
  - `grafana-dashboard.json`（导入即用的服务总览 + AI/MCP + 数据库仪表盘）

#### 任务 E5.3：权威契约校验（Schema-first Validation + OpenAPI 生成）
- 渐进引入 `zod`（或基于单一 Schema 定义同时生成校验中间件与 OpenAPI 3.1 文档），替代手写分散的 `express-validator` 与容易漂移的 Swagger 注释；自动产出 `docs/openapi.json` 供前后端类型与契约测试共享。

**Phase E5 验收门禁：** 本地对接 OTel Collector / Jaeger 验证一条 API 请求完整呈现 `HTTP → Express → MySQL/Redis` 调用链与 `traceId` 日志关联；Prometheus 成功抓取全部新指标。

**E5.1–E5.3 本地验收通过（2026-12-15，提交 `f011ebe`）**：
- Node 22 与 24 实测本地 OTLP/HTTP JSON 接收端，验证 `GET /api/settings` 的 `HTTP → Express → mysql.query / redis.cache` Span 父子关系、W3C `traceparent` 传播、`X-Trace-Id` 响应头与 Winston JSON 日志 `traceId` 关联一致；未配置 `OTEL_EXPORTER_OTLP_ENDPOINT` 时零开销禁用。
- Prometheus 3.5 实测抓取 `up=1`，8 类核心指标均有样本；`promtool` 校验 `deploy/observability/alerts.yml`（10 条告警）与 `grafana-dashboard.json`（16 个仪表盘查询）通过。
- 基于 Zod 生成 OpenAPI 3.1.0 规范（58 个路径、78 个 Schema）落地 `docs/openapi.json`，Swagger Parser 校验及隔离库 19 条迁移后 22 个真实响应对齐通过；回归 Jest 91 套件 / 967 项、Vitest 71 文件 / 819 项通过，Trivy 文件系统与 API 镜像均为 0 HIGH / 0 CRITICAL。

---

### Phase E6：前端强类型化、模块化瘦身与云原生平台交付（K8s / Helm / 压测 SLO）

**目标：** 根治前端长期维护债（巨型文件、弱类型、存量警告），交付可直接落地上云的 Kubernetes / Helm 与企业级发布流水线。

#### 任务 E6.1：巨型前端组件拆分与 ESLint 零警告门禁（严格保留 V6 视觉）
- 拆分 4 个超长文件（目标单文件 ≤ 300 行，逻辑抽至 composable）：
  - `src/views/Calendar.vue`（1,141 行）→ `CalendarHeader` + `CalendarGrid` + `EventDetailModal` + `EventFormModal` + `useCalendarPage.js`
  - `src/views/admin/Monitor.vue`（1,057 行）→ `MetricCardsGrid` + `DependencyStatusBar` + `AlertManagerPanel` + `ProblemReportSection`
  - `src/components/ai/RecruiterTerminal.vue`（923 行）→ `TerminalHeader` + `TerminalInputBar` + `useViewportSync.js`
  - `src/views/admin/ApplicationsAdmin.vue`（704 行）→ `ApplicationFilters` + `ApplicationTable` + `ApplicationDetailModal`
- 清零全仓存量 ESLint 警告（前端 219 + 后端 19），在 CI 与 `package.json` 启用 `eslint --max-warnings=0`。

#### 任务 E6.2：前端渐进式 TypeScript 化与共享 API 契约
- 建立 `tsconfig.json`（开启 `strict: true` 与 `allowJs: true` 平滑过渡），按优先级分批迁移：
  1. 共享 DTO 类型（`shared/contracts/` 或由 OpenAPI 生成 `src/types/api.d.ts`）
  2. `src/services/*.ts`、`src/stores/*.ts`、`src/composables/*.ts`
  3. 公共组件与页面视图（`vue-tsc --noEmit` 接入 CI 门禁）。

#### 任务 E6.3：云原生平台部署套件（Kubernetes + Helm）与企业级发布流水线
- **创建 `deploy/helm/stellar-nexus/`**：
  - `Chart.yaml`、`values.yaml`、`values-prod.example.yaml`
  - `templates/deployment-api.yaml`（多副本、`readinessProbe`/`livenessProbe`/`startupProbe`、`resources`、`PodDisruptionBudget`、反亲和调度、非 root + `readOnlyRootFilesystem: true` + `drop: ["ALL"]`）
  - `templates/deployment-worker.yaml`（`RUN_MODE=worker`）
  - `templates/hpa.yaml`（自动扩缩容）
  - `templates/job-migrate.yaml`（Helm `pre-install,pre-upgrade` Hook 执行 `db:migrate`）
  - `templates/ingress.yaml`（TLS + SSE 长连接注解 + 限流）
  - `templates/networkpolicy.yaml`（零信任内网隔离：仅 Ingress 可访问 API，仅 API/Worker 可访问数据层）
  - `templates/externalsecret.yaml`（对接企业 Vault / AWS Secrets Manager / 阿里云 KMS）
- **创建 `.github/workflows/release.yml`**：
  - Git Tag（`v*.*.*`）触发 → 构建 `linux/amd64` & `linux/arm64` 多架构镜像推 GHCR → Cosign 镜像签名 + Trivy 漏洞扫描 + SBOM → 预发布环境部署与自动化 Smoke/契约回归 → 人工审批门禁后灰度/滚动发布生产。
- **容量压测与 SLO 准入**：
  - 基于现有 `load-tests/`（L1–L5）建立版本压测基线并固化门槛（核心读 P95 < 100ms、写 P95 < 250ms、5xx < 0.1%、30 分钟 Soak 无内存增长），写入发布准入检查表。

**Phase E6 验收门禁：** `vue-tsc --noEmit`、`eslint --max-warnings=0`、全量单测 + E2E 全绿；`helm lint` + `helm template` + `kubeconform` 校验 0 错误；压测 SLO 达标。

**E6.1–E6.3 与 Checkpoint 3 终审收口验收通过（2026-12-15，提交 `8bf1594` + `c6a93d6` + `ad925e5`）**：
- **E6.1 视图拆分与零警告门禁**：`Calendar.vue`(177 行)、`Monitor.vue`(133 行)、`RecruiterTerminal.vue`(220 行)、`ApplicationsAdmin.vue`(82 行) 全部拆至 ≤ 220 行并完整保留 V6 视觉，全仓清零前后端 ESLint 存量警告并启用 `--max-warnings=0`。
- **E6.2 前端强类型化**：从 `docs/openapi.json` 生成 `src/types/api.d.ts`（78 个 DTO/信封），核心 `services/`、`stores/`、`composables/` 迁至 TypeScript 并通过 `vue-tsc --noEmit`；Chromium Mock E2E 115 项通过、`dist/sw.js` 0 处 Sentry/Replay。
- **E6.3 云原生交付与 SLO 准入**：落地 `deploy/helm/stellar-nexus/`、`.github/workflows/release.yml`（双架构构建 + Cosign 签名 + CycloneDX SBOM + Trivy Rego/fs + Staging→Production 环境晋级）、`scripts/release-helm.sh` 与 `docs/guides/SLO_RELEASE_GATE.md`。
- **Checkpoint 3 终审闭合（`ad925e5`）**：修复全部 MF-1..3 / SF-1..4 / N1..4（独立非 root `migrate` 镜像、ConfigMap 密钥防遮蔽、`ShipDetail.test.js` 双环境回归、`routeLabel` 统一前缀、`OpenAPI` 分页与 `Alert` Schema 对齐、`thresholds.mjs`/`soak-runner.mjs` 缺失样本拒批、`backup.sh` 原子产出成功时间戳）。
- **最终双端与平台实测结果**：
  - 前端：`eslint . --max-warnings=0`（0 警告）、`vue-tsc --noEmit`、Vitest 默认与 `VITE_USE_API=true` 双环境均 **75 文件 / 832 项通过**、`vite build`（`dist/sw.js` 0 处 Sentry/Replay）、`css-var-lint.mjs` 0 断链、`npm audit --omit=dev --audit-level=high` 0 漏洞。
  - 后端：`eslint src/ --max-warnings=0`（0 警告）、`tsc --noEmit`、Jest **91 套件 / 968 项通过**、`npm run build`、`npm audit --omit=dev --audit-level=high` 0 漏洞。
  - 容器与迁移：3 套 Compose 配置（默认 / `--profile production` / `docker-compose.test.yml`）均 0 错误；`stellar-migrate` 镜像在真实 MySQL 8 上以 `--read-only --tmpfs /tmp --user 1001:1001` 实测通过 19 条迁移及幂等重跑（`19 applied → 0 applied`），Trivy 0 HIGH / 0 CRITICAL。
  - Helm 与安全策略：`values.yaml` 与 `values-prod.example.yaml` 严格 `helm lint --strict` 0 错误 0 警告；`helm template` + `kubeconform -strict -ignore-missing-schemas` 校验 22 项资源（Valid 21 / Skipped 1 ExternalSecret CRD / Invalid 0），4 组密钥防遮蔽冲突均退出 1 阻断；Trivy 0.65.0 Rego 策略扫描 `release.yml`（0 misconfig）与仓库快照文件系统扫描（13 目标 0 vuln / 0 misconfig）全部通过。
  - **收口状态**：本地 E1–E6 全部代码、测试与配置验证均已闭合；真实远端推送（`origin/main`）、云端外部联调与 30 分钟预发布 Soak 压测详见最终交接文档 [2026-12-15-enterprise-e6-final-handoff.md](../handoffs/2026-12-15-enterprise-e6-final-handoff.md)。

---

## 四、推荐推进节奏与优先级矩阵

| 阶段 | 解决的核心企业痛点 | 预估工作量 | 依赖前置 | 上线紧迫度 |
|---|---|---|---|---|
| **Phase E1** | 单机抗雪崩、熔断、优雅生命周期、入口解耦 | 1–2 天 | 无 | ⭐⭐⭐⭐⭐ 最高 |
| **Phase E2** | 彻底无状态、多副本水平扩容、分布式锁 Worker | 2–3 天 | E1 | ⭐⭐⭐⭐⭐ 最高 |
| **Phase E3** | 双 Token 轮换防重放、真实忘密、RBAC、CSRF、Secrets/SBOM | 3–4 天 | E2 | ⭐⭐⭐⭐⭐ 最高 |
| **Phase E4** | 3-2-1 异地加密容灾、自动还原校验、读写分离、数据源统一 | 2 天 | E1 | ⭐⭐⭐⭐ 高 |
| **Phase E5** | OTel 全链路追踪、Grafana/Alertmanager 资产、OpenAPI 契约 | 2–3 天 | E1 | ⭐⭐⭐⭐ 高 |
| **Phase E6** | 巨型视图拆分、0 警告、前端 TS 化、Helm/K8s 与发布流水线 | 3–5 天 | E2–E5 | ⭐⭐⭐⭐ 高 |

---

## 五、已锁定架构选型（2026-12-14 用户确认）

1. **目标运行平台**：**双轨交付**——同时保留单机/中小团队友好的 `docker-compose.yml` 与企业集群标准 `deploy/helm/stellar-nexus/` Kubernetes Helm Chart。
2. **异地备份与发信协议**：**通用标准协议（零厂商锁定）**——S3 兼容对象存储（支持 AWS S3 / 阿里云 OSS / 腾讯云 COS / Cloudflare R2 / MinIO）+ 标准 SMTP（并保留开发态 Console 驱动）。
3. **身份安全深度**：落地「15m Access + 7d 轮换 Refresh（防重放检测）+ 设备会话管理 + 细粒度 Permission-based RBAC + 真实邮箱忘密」，并一并实现管理员可选 **TOTP MFA** 与 **OIDC 适配器接口**以充分展示企业级安全架构深度。
4. **工程深度与协作节奏**：以**展示企业级硬核技术力与完整工程纪律**为导向，全量覆盖 Phase E1 → E6（含前端巨型视图拆分、ESLint 零警告硬门禁与渐进 TypeScript 化），严格串行由 **GPT-6.3 Astra（medium）** 实施，每完成 1–2 阶段由 **Claude（Opus 5.5 · high）** 独立评审验收。
