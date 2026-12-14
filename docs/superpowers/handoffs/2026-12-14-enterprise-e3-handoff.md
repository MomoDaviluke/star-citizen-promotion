# Stellar Nexus 企业级平台演进阶段交接文档（截至 Phase E3）

> **交接日期**：2026-12-14 22:15 (UTC+8)
> **主仓库路径**：`C:\Users\Administrator\Desktop\star-citizen-promotion`
> **主开发计划**：[2026-12-14-enterprise-grade-architecture-plan.md](../plans/2026-12-14-enterprise-grade-architecture-plan.md)
> **当前状态**：**Phase E1 → E3 已全部实施并通过本地验证；按用户要求在此处暂停截至，待复工后按本文档继续推进 E4 → E6 与评审发布。**

---

## 一、交接快照（Git、环境与验证基线）

### 1.1 Git 分支与提交状态

- **当前分支**：`main`
- **本地最新代码提交**：`38e3cd2`（随后附带本次交接文档提交）
- **远端 `origin/main`**：`f4cdabd`（**本地所有 E1–E3 企业级演进提交均尚未推送至 GitHub，也未部署**）
- **工作区清洁度**：干净，仅保留故意不提交的本地未追踪文件 `user_profile.md`；所有真实 `.env*` 未修改未提交；所有临时 MySQL / Redis 测试容器已清理完毕。

| 顺序 | Commit | 阶段 | 简要内容 | 独立评审状态 |
|---|---|---|---|---|
| 基准 | `f4cdabd` | Pre-Launch + README | V6「穿过舷窗」生产就绪基线（已推送 `origin/main`） | ✅ 已过两轮终审 |
| 1 | `17135ca` | **Phase E1** | `createApp()` 解耦、优雅生命周期、3 态熔断器、MySQL 队列限流与慢查询脱敏、Redis 快速熔断、分层请求超时 | ✅ 已过 Claude 评审 |
| 2 | `954418b` | **Phase E2** | Redis 共享限流（Lua + IPv6 `/64`）、O(1) 域版本 HTTP 缓存、WS Redis Pub/Sub 跨节点撤销、Worker 进程解耦（`RUN_MODE=api\|worker\|all`）与分布式周期锁 | ✅ 已过 Claude 评审 |
| 3 | `5c302ad` | **E1–E2 评审修复** | 修复 Claude Opus 5.5 检出的全部 6 项 Must Fix 与 12 项 Should Fix（504 迟到回包保护、AI 路由分层超时、活跃 SSE 停机排空、`RUN_MODE=all` 锁降级、CodeQL SEC-12 inline 限流恢复、`skipAuthRoutes` 规范路径、CacheStore 原子 Lua 读取等） | ✅ 已全部闭合 |
| 4 | `38e3cd2` | **Phase E3** | 15m Access + 7d 轮换 Refresh（防重放）、设备会话管理（后端+前端 `/profile`）、标准 SMTP/DevConsole 真实忘密、可选管理员 TOTP MFA、OIDC 适配器、CSRF Origin 守卫、5 角色细粒度 RBAC、审计脱敏与 CSV/JSON 导出、MCP 多 Key 鉴权、Redis Lua 每日 LLM 配额、`*_FILE` Secrets 挂载、CI Gitleaks/Trivy/SBOM 门禁 | ⏳ **待复工后评审** |

### 1.2 当前实测质量水位（基于 `38e3cd2`）

| 验证维度 | 实测结果 | 备注 |
|---|---|---|
| 后端 `npm run typecheck` & `npm run build` | ✅ 通过 | 0 错误 |
| 后端 `npm test -- --runInBand` | ✅ **87 套件 / 942 项通过** | 较基线 +97 项 |
| 后端 `npm run lint` | ✅ 0 错误（17 存量旧警告） | E3 改动源码 `--max-warnings=0` 通过 |
| 后端 `npm audit --omit=dev --audit-level=high` | ✅ **0 高危/严重漏洞** | — |
| 前端 `npm run test:run` | ✅ **70 套件 / 801 项通过** | 较基线 +6 项 |
| 前端 `npm run build` & `npm run lint` | ✅ 0 错误（219 存量旧警告） | E3 改动源码 `--max-warnings=0` 通过 |
| Chromium 账户与安全 E2E | ✅ 4 项通过（`e2e/account-security.spec.js`） | 上线前全量基线为 111 项 |
| MySQL 8 迁移演练（`check-migration-paths.mjs`） | ✅ 空库 / 历史 12→18 升级 / 未纳管库三条全过 | 18 条 forward-only 迁移 |
| 真实 MySQL 安全流程（`check-security.mjs`） | ✅ 通过 | 验证轮换、重放吊销、忘密、MFA、RBAC、导出 |
| Redis 7 原子日配额测试 | ✅ 通过 | 15 并发仅放行 5 次；100 Token 上限与 48h TTL 正确 |
| `docker compose config`（默认 & `production`） | ✅ 双通过 | — |
| Gitleaks 密钥扫描 | ✅ 140 个提交 **0 发现** | 配置见 `.gitleaks.toml` |
| CycloneDX SBOM（前端 + 后端） | ✅ 双端生成通过 | 已接入 `.github/workflows/ci.yml` |
| Trivy 生产 API 镜像扫描 | ✅ **0 HIGH / 0 CRITICAL** | Dockerfile 运行层已清理构建态 npm 并升级 Alpine 包 |
| Trivy 文件系统配置扫描 | ⚠️ **2 项 HIGH（刻意保留拦截）** | `Dockerfile.nginx` 与 `backup/Dockerfile` 触发 `AVD-DS-0002`（见第二节） |

---

## 二、Phase E3 核心资产与保留事项清单

### 2.1 Phase E3 落地架构要点（复工审查必读）

- **正向迁移（第 16–18 条）**：
  - `server/migrations/20261215000001_create_user_sessions_table.js`（`user_sessions`）
  - `server/migrations/20261215000002_create_password_reset_tokens_table.js`（`password_reset_tokens`）
  - `server/migrations/20261215000003_add_user_mfa_and_rbac_columns.js`（`users.mfa_secret_enc`、`users.mfa_enabled`、`users.role` 扩展）
  - 已同步更新 `server/src/database/schema.ts` 与 `server/scripts/check-migration-paths.mjs`。
- **双 Token 与设备治理**：
  - 15m Access Cookie（`auth_token`，含可选 `sid` + `type: 'access'`，向后兼容旧测试 Token）+ 7d Refresh Cookie（`refresh_token`，`Path=/api/v1/auth/refresh`，库内仅存 SHA-256 哈希）。
  - `server/src/services/sessionService.ts` 轮换事务严格按「先锁 `users` 再锁 `user_sessions`」加锁防死锁；检测到已吊销 Refresh Token 重放时，在事务提交后才返回 `401`，保证整个 `token_family` 吊销与 `token_version + 1` 不被异常回滚，并跨节点发送 WS `4001`。
  - 前端 `src/services/http.js` 已支持 `/auth/me`、`/auth/profile`、`/auth/sessions` 在 15m Access 过期时静默走 `/auth/refresh` 续期；`src/views/Profile.vue` 已接入 V6 风格设备管理列表；`src/views/ResetPassword.vue` 与 `src/views/Login.vue` 已接通完整找回/重置密码流。
- **零信任边界与成本控制**：
  - `server/src/middleware/csrfOriginGuard.ts`：Cookie 写请求严格校验 `Origin` / `Referer`（非测试环境默认强制缺失拒绝）。
  - `server/src/config/permissions.ts`：5 角色权限矩阵（`super_admin` / `admin` / `recruiter` / `operator` / `member`），全后台路由已切至最小权限 `requirePermission(...)`。
  - `server/src/middleware/auditLogger.ts` & `server/src/routes/activityLogs.ts`：审计仅记录白名单变更字段与安全状态摘要，新增 `GET /api/v1/activity-logs/export`（JSON / 防公式注入 CSV，上限 5000 行）。
  - `server/src/services/mfaService.ts`（纯 Node `crypto` RFC 6238 TOTP + HKDF/AES-256-GCM）、`server/src/services/oidcAdapter.ts`（标准 HTTPS Discovery + PKCE + `jose` JWKS 验签）、`server/src/services/mailService.ts`（标准 SMTP + DevConsole）。
  - `server/src/routes/mcp.ts`（`MCP_API_KEYS` 常量时间多密钥鉴权）、`server/src/services/ai/tokenBudget.ts`（Redis Lua UTC 日请求/Token 硬配额 + 进程内降级）、`server/src/config/environment.ts`（通用 `*_FILE` Secrets 文件挂载）。

### 2.2 当前保留项与已知未决问题

1. **【CI 阻断保留项】Trivy `AVD-DS-0002`（HIGH）**：
   - `Dockerfile.nginx` 与 `backup/Dockerfile` 仍以 `root` 运行。
   - 经用户/协调器决策：**不豁免、不降级 Trivy 门禁**，在 **Phase E4.2** 中连同 `backup/Dockerfile` 异地备份重构一并完成非 root 化改造（覆盖 TLS 私钥只读权限与 certbot 重载脚本、宿主机备份目录 UID/GID 属主、非 root 定时任务调度）。
   - ⚠️ 在完成此项改造前推送至 GitHub，远端 CI 的 `security-scan` 任务会按预期在 Trivy 文件系统扫描步骤拦截。
2. **【待评审】Phase E3 尚未经 Claude 独立安全评审**：
   - 复工后建议关注以下评审重点（可作为 Claude 评审定向提示）：
     - `server/src/services/mailService.ts`：`nodemailer.createTransport(...)` 未显式设置 `connectionTimeout` / `greetingTimeout` / `socketTimeout`，建议补超时与传输层防挂死；
     - `server/src/services/oidcAdapter.ts`：`fetch(...)` 未显式附加 `AbortSignal.timeout(...)` 及响应体上限保护；
     - `user_sessions` / `password_reset_tokens` 过期记录定期清理策略（可接入 Worker 定时清理任务）；
     - 双 Token 并发刷新、设备踢出与前端 `/profile` + `/reset-password` 交互细节核查。
3. **【外部联调待办】**：
   - 真实外部 SMTP 服务器发信、真实企业 OIDC IdP（如 Keycloak / Entra ID / Auth0）联调、真实 LLM 生产 Key 联调尚未在云端预发布环境执行。
4. **【历史存量警告】**：
   - 前端 219 条 + 后端 17 条历史文件 ESLint 警告统一留待 **Phase E6.1** 清零并开启全局 `--max-warnings=0`。
5. **【预发布与上线人工清单】**：
   - `RELEASE-CANDIDATE.md` 中 Phase 5 人工上线验收（域名、备案、隐私声明、命名卷迁移、预发布全量演练、iPhone Safari 真机验证）待企业级开发全部收口后执行。

---

## 三、后续详细开发计划（复工串行路线图）

> **执行原则（严格遵守 `AGENTS.md` 硬约束）**：
> - **严格串行推进**，禁止并行推进有代码交叉的阶段；
> - **已锁定架构选型**：Compose + Helm 双轨交付｜通用 S3 兼容 + 标准 SMTP（零厂商锁定）｜完整零信任安全深度｜严格保留 V6「穿过舷窗」前端视觉语言；
> - **多模型协作编排**：
>   - 实施代理：`codex` / `gpt-6.3-astra` / `{ reasoningEffort: "medium" }`
>   - 独立评审代理：`claudeAgent` / `claude-opus-5-5` / `{ effort: "high" }`（纯只读评审）

---

### Step 0（复工建议首步）：决策 E3 评审时机

有两种可选节奏，复工时二选一即可：
- **方案 A（推荐，风险收敛最快）**：先对 `38e3cd2` 跑一轮 **Claude (Opus 5.5 · high)** Phase E3 安全专项评审 → 修复 Must Fix 与高价值 Should Fix → 再进入 Phase E4（确保认证/RBAC/CSRF 地基完全稳固后再动数据层）。
- **方案 B（按原计划每 2 阶段合并评审）**：直接进入 Phase E4 实施，完成后对 **E3 + E4** 合并执行一次 **Claude (Opus 5.5 · high)** 里程碑深度评审并统一修复。

---

### Phase E4：数据层高可用、3-2-1 加密异地容灾、非 root 镜像加固与单一事实源

**目标**：建立企业级 3-2-1 加密异地备份与自动化还原校验闭环、彻底消除 Trivy 两项 `AVD-DS-0002` 拦截、预留 MySQL 读写分离，并收敛前后端数据双源分裂。

#### E4.1：加密异地备份 + 自动还原演练 + 容灾 SOP
- **改造文件**：`backup/Dockerfile`、`backup/backup.sh`、`docker-compose.yml`、`.env.production.example`
  - 集成通用 S3 兼容上传工具（推荐 `rclone`，零厂商锁定，一套配置兼容 AWS S3 / 阿里云 OSS / 腾讯云 COS / Cloudflare R2 / MinIO）与加密工具（`age` 或 `openssl enc -aes-256-cbc -pbkdf2`）；
  - 双库（MySQL 8 + PostgreSQL/pgvector）备份完成后生成 `.sha256` 校验和；
  - 配置 `BACKUP_ENCRYPT_KEY`（支持 `BACKUP_ENCRYPT_KEY_FILE`）时自动加密归档；配置 `BACKUP_REMOTE_URI` 时自动上传远端并按保留天数轮转；
  - 备份成功与失败均通过 `MONITOR_WEBHOOK_URL` 推送结构化状态通知，消除“静默失败”盲区。
- **新增脚本**：`backup/verify-restore.sh`
  - 拉取最新本地或 S3 加密备份 → 解密并校验 `.sha256` → 还原至一次性临时 MySQL 8 / PostgreSQL 实例 → 执行 `server/src/database/migrate.ts` / `checkSchema` 校验与核心业务表行数断言 → 输出可机读的 RPO/RTO 演练报告。
- **新增文档**：`docs/guides/DISASTER_RECOVERY.md`
  - 明确 RPO/RTO 目标指标、MySQL Binlog PITR 按时间点恢复步骤、S3 异地解密还原命令、主库故障切换 SOP 与季度演练检查表。

#### E4.2：容器非 root 化改造（关闭 E3 保留的两项 Trivy `AVD-DS-0002` HIGH 拦截）
- **`backup/Dockerfile` 非 root 化**：
  - 淘汰需 root 的 `busybox-suid` `crond`，改用非 root 定时调度器（如 `supercronic` 静态二进制或轻量非特权循环调度脚本），创建专用 `backup` 非特权用户（固定 UID/GID 如 `10001:10001`），在 `docker-compose.yml` 与部署文档明确备份卷目录权限初始化约定。
- **`Dockerfile.nginx` 非 root 化**：
  - 基于 `nginxinc/nginx-unprivileged` 或显式创建非特权运行用户，将容器内监听端口调整为非特权端口（如 `8080`/`8443`，Compose 外部端口映射保持 `80:8080`、`443:8443` 不破坏公网入口），确保 `/var/cache/nginx`、`/var/run` 等可写路径归属非 root 用户；
  - 同步调整 `nginx/` 证书读取路径、Certbot 续期钩子（`deploy/certbot-reload.sh`）私钥可读组权限模型与文档说明。
- **硬验收**：本地重新运行 Trivy 文件系统扫描（`vuln,misconfig`）与全部生产镜像扫描（API + Nginx + Backup）必须达到 **0 HIGH / 0 CRITICAL**；临时自签证书实测 HTTPS 访问与证书重载通过。

#### E4.3：MySQL 读写分离支持与前后端数据单一事实源收敛
- **MySQL 读写分离（`server/src/database/pool.ts`）**：
  - 支持可选 `DB_READ_HOST` / `DB_READ_PORT` / `DB_READ_USER` / `DB_READ_PASSWORD`（支持 `DB_READ_PASSWORD_FILE`）初始化只读连接池，导出 `queryRead()` / `queryOneRead()`；
  - 未配置 `DB_READ_HOST` 时零成本直接复用主库连接池；
  - 将高读频公开查询与报表接口（舰队列表、统计、成员/飞行员公开列表、审计查询等）切换走 `queryRead()`（写后立即回读仍严格走主库防主从延迟）。
- **数据单一事实源收敛**：
  - 梳理 `src/data/shipDatabase.js`（883 行）及活动/舰队静态目录与 MySQL 数据的双源分叉；
  - 明确数据库为唯一编辑与事实源（通过结构化种子与后台管理维护，公网读流量 99% 由 Phase E2 Redis HTTP 缓存承载），前端仅保留极简离线骨架回退（网络彻底不可达时平滑降级），同时确保所有 V6 首页/舰队/详情视觉与 111 项 E2E 全绿不回归。

#### Phase E4 验收门禁
- 本地启动临时 MinIO（S3 兼容）+ MySQL 8 + PG 16 实测完整链路：**加密备份上传 → `verify-restore.sh` 下载解密校验还原 → `checkSchema` 与行数断言 100% 通过**；
- Trivy 文件系统与全镜像扫描 **0 HIGH / 0 CRITICAL**；
- 双库（主库 + 只读库模拟）读写分离路由与写后主库回读测试通过；
- 全量后端 Jest + 前端 Vitest + 构建 + 双 Compose 配置全绿。

---

### Checkpoint 2：Claude Opus 5.5 里程碑独立评审（E3–E4 或 E4）

- 委派 **Claude (Opus 5.5 · high)** 对 Phase E3（若 Step 0 未单独评）与 Phase E4 全部提交做严格只读代码与安全架构评审；
- 由 **GPT-6.3 Astra (medium)** 修复全部 Must Fix 及高价值 Should Fix 并全量复验后再进入 E5。

---

### Phase E5：企业级可观测性（OpenTelemetry / Grafana / Alertmanager）与 Schema-First OpenAPI

**目标**：建立行业标准三大支柱（Traces / Metrics / Logs 关联）与单一权威 API 契约，为 E6 前端强类型化提供机器生成的准确 DTO 源。

#### E5.1：OpenTelemetry 全链路追踪与日志关联
- 新增 `server/src/observability/tracing.ts`：
  - 基于 `OTEL_EXPORTER_OTLP_ENDPOINT` 按需启停（未配置时零开销、不阻断启动与单测）；
  - 自动采集 Express / HTTP / MySQL2 / `pg` / `ioredis` Span，在 `lifecycle.ts` 优雅停机步骤中挂载 `sdk.shutdown()` 确保队列 flush。
- 更新 `server/src/utils/logger.ts`：从 OTel 活跃 Context 自动注入 `traceId` / `spanId` 至每条结构化 JSON 日志。
- 更新 `server/src/middleware/requestId.ts` 与前端错误回报模块：响应头透出 `X-Request-Id` 与 `X-Trace-Id`，前端问题回报/监控快照同步携带。

#### E5.2：完整指标体系与开箱即用观测资产
- 扩展 `server/src/middleware/metrics.ts`，补齐企业级稳定性与业务指标：
  - `db_slow_queries_total`
  - `circuit_breaker_state{name}`（0=closed, 1=half_open, 2=open）
  - `cache_requests_total{result="hit"|"miss"}`
  - `llm_requests_total{provider,status}` 与 `llm_first_token_duration_seconds`
  - `ws_active_connections`
  - `applications_submitted_total`
  - `deprecated_api_requests_total{route}`（观测旧 `/api/*` 流量以便安全退役）
- 新增 `deploy/observability/`：
  - `prometheus.yml`（API + Worker 抓取与标签配置）
  - `alerts.yml`（99.9% SLO 可用性、多窗口 5xx 燃烧率、P95 延迟、连接池队列耗尽、熔断器打开、AI 配额告警、备份超期告警）
  - `grafana-dashboard.json`（可直接导入 Grafana 的服务总览 / 数据库与缓存 / AI 与 MCP 仪表盘）。

#### E5.3：Schema-First 契约校验与 OpenAPI 3.1 生成
- 引入 `zod`（或 `@asteasolutions/zod-to-openapi`）建立单一权威请求/响应 Schema 定义，优先覆盖核心业务与认证/管理端点；
- 新增构建脚本（如 `server/scripts/generate-openapi.ts`）自动生成 `docs/openapi.json`，消除手写 Swagger 注释与实现漂移；
- 增加契约一致性测试，校验关键接口响应与 OpenAPI Schema 严格对齐。

#### Phase E5 验收门禁
- 本地临时启动 OTel Collector / Jaeger（或 OTLP 内存收集器）验证单条请求呈现完整 `HTTP → Express → MySQL/Redis` 调用链与 JSON 日志 `traceId` 一致；
- `/metrics` 正确导出全部新增指标，Prometheus / Alertmanager 规则语法通过 `promtool`（或等效校验）；
- `docs/openapi.json` 通过 OpenAPI 3.1 规范校验且契约测试全绿。

---

### Phase E6：前端强类型化、模块化重构、零警告门禁与云原生 Helm/K8s 交付

**目标**：彻底还清前端结构债与存量警告，交付可直接上生产 Kubernetes 集群运行的 Helm Chart、企业级签名发布流水线与 SLO 压测准入门禁。

#### E6.1：4 个巨型前端视图模块化拆分 + 全仓 ESLint 零警告门禁（严格保留 V6 视觉）
- 拆分 4 个超长文件（目标主视图 ≤ ~300 行，状态与副作用抽至 composable）：
  1. `src/views/Calendar.vue`（1,141 行）→ `CalendarHeader` + `CalendarGrid` + `EventDetailModal` + `EventFormModal` + `useCalendarPage`
  2. `src/views/admin/Monitor.vue`（1,057 行）→ `MetricCardsGrid` + `DependencyStatusBar` + `AlertManagerPanel` + `ProblemReportSection`
  3. `src/components/ai/RecruiterTerminal.vue`（923 行）→ `TerminalHeader` + `TerminalInputBar` + `useViewportSync`
  4. `src/views/admin/ApplicationsAdmin.vue`（704 行）→ `ApplicationFilters` + `ApplicationTable` + `ApplicationDetailModal`
- 清零全仓存量 ESLint 警告（前端 219 条 + 后端 17 条）；
- 在根目录 `package.json`、`server/package.json` 与 `.github/workflows/ci.yml` 中启用硬门禁 `eslint --max-warnings=0`。

#### E6.2：前端渐进式 TypeScript 化与共享 API 契约
- 建立/收严前端 `tsconfig.json`（`strict: true` + `allowJs: true`）；
- 基于 E5.3 的 `docs/openapi.json` 生成前端 API DTO 类型 `src/types/api.d.ts`（或共享 `shared/contracts/`）；
- 按优先级迁移核心层为 `.ts`：`src/services/*.ts` → `src/stores/*.ts` → `src/composables/*.ts` → 公共组件；
- 将 `vue-tsc --noEmit` 接入 `npm run typecheck` 与 CI 门禁。

#### E6.3：云原生 Kubernetes Helm Chart + 企业级发布流水线 + SLO 压测门禁
- **新增 `deploy/helm/stellar-nexus/`**：
  - `Chart.yaml`、`values.yaml`、`values-prod.example.yaml`
  - `templates/deployment-api.yaml`（多副本、`startupProbe`/`readinessProbe`/`livenessProbe`、`resources`、拓扑反亲和、非 root + `readOnlyRootFilesystem: true` + `capabilities.drop: ["ALL"]` + `*_FILE` Secret Volume 挂载）
  - `templates/deployment-worker.yaml`（`RUN_MODE=worker` 独立后台进程）
  - `templates/hpa.yaml` 与 `templates/pdb.yaml`（自动扩缩容与 PodDisruptionBudget）
  - `templates/job-migrate.yaml`（Helm `pre-install,pre-upgrade` Hook 执行 `npm run db:migrate`）
  - `templates/ingress.yaml`（TLS + SSE 无缓冲长连接注解 + 限流）
  - `templates/networkpolicy.yaml`（零信任内网隔离：仅 Ingress→API，仅 API/Worker→数据层）
  - `templates/externalsecret.yaml`（对接企业 Vault / AWS Secrets Manager / 阿里云 KMS 的 ExternalSecret 示例）
- **新增 `.github/workflows/release.yml`**：
  - Git Tag `v*.*.*` 触发 → `linux/amd64` + `linux/arm64` 多架构构建推 GHCR → Cosign 无密钥签名 + Trivy 扫描 + SBOM 证明 → Staging 部署与 Smoke/契约回归 → 人工审批门禁后灰度/滚动发布生产。
- **容量压测与 SLO 准入**：
  - 基于现有 `load-tests/`（L1–L5）执行基线压测并固化门槛（核心读 P95 < 100ms、写 P95 < 250ms、5xx < 0.1%、Soak 无内存泄漏），写入发布准入文档。

#### Phase E6 验收门禁
- `vue-tsc --noEmit`、前后端 `eslint --max-warnings=0`、全量 Vitest + Jest + 全量 Chromium E2E（real + mock）全绿；
- `helm lint` + `helm template` + `kubeconform` 校验 0 错误；
- V6 视觉回归（首页、舰队、机库、日历、招募官、后台监控、个人中心）无退化。

---

### Checkpoint 3（终审收口与上线前同步）

1. **Claude (Opus 5.5 · high)** 对 Phase E5–E6 做最终全栈架构、安全与可维护性评审，**GPT-6.3 Astra (medium)** 闭合所有 Must Fix 与高价值 Should Fix；
2. 同步更新根仓库 `README.md` 与 `project_memory.md`（刷新测试数据、新增企业级架构/Helm/零信任/OTel/DR 章节）；
3. 经用户明确授权后执行 `git push origin main`，核验 GitHub Actions 全部 Job（含 Gitleaks / Trivy / SBOM / E2E / Compose）远端全绿；
4. 按 `RELEASE-CANDIDATE.md` Phase 5 清单推进真实服务器预发布与正式上线。

---

## 四、关键工程约束与避坑备忘

1. **CodeQL SEC-12 铁律**：所有路由文件必须保持 inline `rateLimit(buildLimiterOptions(...))` 直接调用，切勿跨文件包装 `rateLimit()` 调用。
2. **MySQL 迁移铁律**：只允许追加新的正向迁移文件（严禁编辑历史 18 条迁移）；Knex 要求同时导出 `up` 与 `down`，正向迁移的 `down` 必须显式抛出拒绝错误；新增迁移必须同步更新 `server/src/database/schema.ts`、`server/scripts/check-migration-paths.mjs` 与 `server/tests/database/schema.test.ts`。
3. **本机环境**：Windows PowerShell 5.1（勿使用 `&&`/`||` 链式语法）；Node `v24.15.0`；Playwright 复用本机缓存 Chromium（见 `playwright.config.js`）；严禁读取/修改/提交本地真实 `.env*` 文件；保持 `user_profile.md` 未追踪。
4. **验证纪律**：每次宣称阶段完成必须跑实测命令并给出一手输出；临时 Docker 容器（MySQL / Redis / MinIO / OTel）验证完须立即清理。

---

## 五、一键复工提示词（下次继续时直接复制发送）

```text
请先阅读 docs/superpowers/handoffs/2026-12-14-enterprise-e3-handoff.md、docs/superpowers/plans/2026-12-14-enterprise-grade-architecture-plan.md 和 project_memory.md，核对当前 git 状态后继续推进 Stellar Nexus 企业级演进计划：
1. 先按交接文档中的 Step 0，派发 Claude (Opus 5.5 · high) 对 Phase E3 (38e3cd2) 做独立只读评审并由 GPT-6.3 Astra (medium) 修复 Must Fix 与高价值 Should Fix（若我改为跳过单评则直接从 Phase E4 开始）；
2. 然后严格串行推进 Phase E4 → Checkpoint 2 (Claude 评审) → Phase E5 → Phase E6 → Checkpoint 3 (终审收口)。
保持 AGENTS.md 硬约束、V6 视觉体系与不擅自 push 约定。
```
