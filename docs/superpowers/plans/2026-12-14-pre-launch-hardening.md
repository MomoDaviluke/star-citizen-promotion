# Stellar Nexus（V6）上线前加固实现计划

> 2026-12-14 进度：Phase 1–3 分别对应 a1b3a00、f0c2bcd、2a19747，复审修复 6b96d8a。Phase 4 本地 13 组门禁通过，含两种 Compose 配置。前后端测试 1,643 项通过，Chromium 两轮覆盖 111 项。详见[发布记录](../../../RELEASE-CANDIDATE.md)。Phase 5 仍待人工验收。

> **执行方式**：严格按 `AGENTS.md` 硬约束串行推进（Phase 1 → Phase 2 → Phase 3 → Phase 4），每阶段由独立委派任务完成 **TDD → 实现 → 验证 → 独立提交**，经协调者复核通过后再进入下一阶段。严禁并行修改多个阶段。

**目标：** 闭环 2026-12-14 上线前完整项目评审中识别的全部可工程化解决的 P0、P1、P2 缺陷，使 V6 候选版具备安全、可运维、低包体、无脏资产的上线就绪状态。

**架构：** 在保留 V6「穿过舷窗」视觉体系与 Express 三层架构（Routes → Services → DB）前提下，分层收敛四个域：① 认证会话撤销与 API 限流/脱敏；② Nginx/Docker/CI 生产运维闭环；③ 前端产物瘦身、PWA/Sentry 隐私修正、SEO 与无障碍；④ 冗余依赖与仓库门禁清理。

**技术栈：** Vue 3 + Vite 8 + vite-plugin-pwa + Vitest + Playwright；Express 4 + TypeScript + MySQL 8 (Knex) + Jest；Docker Compose + Nginx 1.27 + Certbot。

---

## 文件变更总览

### Phase 1（后端安全、会话撤销、限流与管理员引导）
- 创建：`server/migrations/20261214000001_add_user_token_version.js`
- 创建：`server/src/scripts/bootstrapAdmin.ts`
- 创建：`server/tests/scripts/bootstrapAdmin.test.ts`
- 修改：`server/src/database/schema.ts`、`server/scripts/check-migration-paths.mjs`
- 修改：`server/src/utils/jwt.ts`、`server/src/services/authService.ts`、`server/src/middleware/auth.ts`、`server/src/routes/auth.ts`
- 修改：`server/src/routes/ai.ts`、`server/src/routes/applications.ts`、`server/src/routes/admin.ts`、`server/src/index.ts`、`server/src/config/index.ts`
- 修改：`server/package.json`、`server/RELEASE.md`
- 测试：`server/tests/routes/auth.test.ts`、`server/tests/services/authService.test.ts`、`server/tests/middleware/auth.test.ts`、`server/tests/routes/ai.test.ts`、`server/tests/routes/applications.test.ts`、`server/tests/routes/admin.test.ts`

### Phase 2（Nginx / Docker / CI / 运维配置闭环）
- 修改：`nginx.conf.tmpl`、`docker-compose.yml`、`Dockerfile`、`Dockerfile.nginx`、`.env.production.example`、`scripts/sync-letsencrypt-certs.sh`、`backup/backup.sh`、`.github/workflows/ci.yml`
- 修改：`src/main.js`（移除被 CSP 阻断且国内超时的 Google Fonts 外链动态注入，改用本地字体栈）
- 测试：`tests/deploy-config.test.js`（新增配置文件静态回归测试，锁死 `nosniff`、`TRUSTED_PROXIES`、`MONITOR_WEBHOOK_URL`、`PG_PASSWORD` 模板、CSP 等关键项）

### Phase 3（前端产物瘦身、PWA/Sentry 隐私、SEO、图标与无障碍）
- 删除：`public/demo-ship-style.html`、`public/stellar-nexus-demo.html`、`public/images/F8C.png`（及经验证零引用的重复大图）
- 创建：`public/images/f8c-vanguard.webp`、`public/og-cover.png`、`public/pwa-icon-192.png`、`public/pwa-icon-512.png`、`public/apple-touch-icon.png`
- 修改：`src/data/siteContent.js`、`server/src/database/seed.ts`、`vite.config.js`、`index.html`、`src/config/routeMetadata.js`、`public/robots.txt`、`src/services/errorReporting.js`、`src/components/common/BaseModal.vue`、`src/components/layout/SiteFooter.vue`、`src/views/admin/Settings.vue`、`src/config/site.config.js`
- 测试：`tests/components/common/BaseModal.test.js`、`tests/pwa-runtime-policy.test.js`、`tests/route-metadata.test.js`、`tests/services/errorReporting.test.js`

### Phase 4（冗余依赖瘦身、门禁修复与仓库卫生）
- 修改：`package.json`、`package-lock.json`、`vite.config.js`、`scripts/css-var-lint.mjs`、`src/styles/variables.css`、`tests/css-var-lint.test.js`、`project_memory.md`、`RELEASE-CANDIDATE.md`
- 清理：`docs/knowledge/.dsh-ops-update-*.lock`（3 个未跟踪锁文件）

---

## Phase 1：服务端会话撤销（R04）、API 防护加固与管理员引导

### 任务 1.1：用户表 `token_version` 迁移与结构门禁同步

**文件：**
- 创建：`server/migrations/20261214000001_add_user_token_version.js`
- 修改：`server/src/database/schema.ts`
- 修改：`server/scripts/check-migration-paths.mjs`
- 测试：`server/tests/database/schema.test.ts`（如已有则扩展，无则新建）

- [x] **步骤 1（TDD）：编写 schema 校验失败测试**
  - 断言 `checkSchema` 要求第 15 条迁移 `20261214000001_add_user_token_version.js` 存在并校验 `SELECT token_version FROM users LIMIT 0`。
- [x] **步骤 2：运行测试确认失败**
  - 命令：`npm --prefix server test -- --runInBand tests/database/`
- [x] **步骤 3：创建 Knex 迁移文件与更新 `schema.ts`**
  - `20261214000001_add_user_token_version.js`：
    - `up(knex)`：检查 `knex.schema.hasColumn('users', 'token_version')`，若不存在则 `table.integer('token_version').unsigned().notNullable().defaultTo(1)`。
    - `down(knex)`：仅在列存在时删除列（保持回滚安全）。
  - `server/src/database/schema.ts`：定义 `tokenVersionMigration = '20261214000001_add_user_token_version.js'`，校验 `files[14] === tokenVersionMigration`，并在 `applied.includes(tokenVersionMigration)` 时执行 `await read('SELECT token_version FROM users LIMIT 0')`。
  - `server/scripts/check-migration-paths.mjs`：补充断言 `await db.schema.hasColumn('users', 'token_version') === true`。
- [x] **步骤 4：运行测试确认通过**
  - 命令：`npm --prefix server test -- --runInBand`

### 任务 1.2：JWT `tokenVersion` 校验、登出/改密服务端撤销与响应体去 Token（R04）

**文件：**
- 修改：`server/src/utils/jwt.ts`
- 修改：`server/src/services/authService.ts`
- 修改：`server/src/middleware/auth.ts`
- 修改：`server/src/routes/auth.ts`
- 测试：`server/tests/middleware/auth.test.ts`、`server/tests/services/authService.test.ts`、`server/tests/routes/auth.test.ts`

- [x] **步骤 1（TDD）：补充失败测试覆盖 R04 全部验收条件**
  1. `POST /api/v1/auth/login`、`POST /api/v1/auth/register`、`POST /api/v1/auth/refresh`：响应头设置 `Set-Cookie: auth_token=...; HttpOnly`，但响应 JSON `body.data` **不包含** `token` 字段。
  2. `POST /api/v1/auth/logout`：调用 `revokeUserSessions(userId)` 递增 `users.token_version` 并清除 Cookie；拿登出前的旧 JWT 访问 `/me` 或 `/refresh` 返回 `401`。
  3. `PUT /api/v1/auth/password`：改密成功后递增 `users.token_version`，同时通过 `Set-Cookie` 为当前响应签发基于新 `tokenVersion` 的 Cookie；旧设备持有的旧 JWT 访问受保护接口返回 `401`。
  4. `authenticate` / `optionalAuth`：JWT 缺少 `tokenVersion` 或与数据库 `users.token_version` 不一致时，前者返回 `401`，后者不注入 `req.user`。
- [x] **步骤 2：运行认证测试确认失败**
  - 命令：`npm --prefix server test -- --runInBand tests/routes/auth.test.ts tests/services/authService.test.ts tests/middleware/auth.test.ts`
- [x] **步骤 3：实现会话撤销与响应脱敏**
  - `server/src/utils/jwt.ts`：`TokenPayload` 改为 `{ userId: string; tokenVersion: number }`。
  - `server/src/services/authService.ts`：
    - `registerUser`：新用户默认 `token_version = 1`，签发 `{ userId, tokenVersion: 1 }`。
    - `loginUser`：`SELECT id, username, email, role, avatar, password_hash, token_version FROM users WHERE email = ?`，签发 `{ userId: user.id, tokenVersion: user.token_version ?? 1 }`。
    - `changePassword`：在事务中执行 `UPDATE users SET password_hash = ?, token_version = token_version + 1, updated_at = CURRENT_TIMESTAMP WHERE id = ?`，查询更新后的 `token_version` 并返回 `{ token }` 供路由刷新当前会话 Cookie。
    - 新增 `revokeUserSessions(userId: string): Promise<void>`：执行 `UPDATE users SET token_version = token_version + 1, updated_at = CURRENT_TIMESTAMP WHERE id = ?`。
    - `refreshUserToken`：查库取 `id, role, token_version`，校验 `typeof decoded.tokenVersion === 'number' && decoded.tokenVersion === user.token_version`，否则抛 `ApiError.unauthorized('会话已失效，请重新登录')`；签发新 token 携带当前 `token_version`。
  - `server/src/middleware/auth.ts`：
    - `authenticate` 与 `optionalAuth` 均使用 `verifyToken(token)`（复用统一 issuer 校验），查库读取 `token_version`，校验 `typeof decoded.tokenVersion === 'number' && decoded.tokenVersion === user.token_version`。
  - `server/src/routes/auth.ts`：
    - `POST /register` & `POST /login`：`res.cookie('auth_token', result.token, COOKIE_OPTIONS)`，JSON 只返回 `{ success: true, message, data: { user: result.user } }`（不含 `token`）。
    - `POST /refresh`：`res.cookie('auth_token', result.token, COOKIE_OPTIONS)`，JSON 只返回 `{ success: true, message: '令牌刷新成功', data: { refreshed: true } }`。
    - `PUT /password`：改密后 `res.cookie('auth_token', result.token, COOKIE_OPTIONS)`，使当前浏览器无缝保持登录，同时踢出所有其他旧会话。
    - `POST /logout`：改为 `async`，先 `await revokeUserSessions(req.user!.id)`，再 `res.clearCookie('auth_token', COOKIE_OPTIONS)`。
  - 检查前端 `src/services/authService.js`、`src/stores/auth.js` 与 `tests/services/authService.test.js`：前端已只消费 `response.user` 与 Cookie，确认无需依赖 `data.token`；同步清理测试中过时的 `token` 断言。
- [x] **步骤 4：运行认证测试与全量后端测试确认通过**
  - 命令：`npm --prefix server test -- --runInBand`

### 任务 1.3：AI / 申请 / 管理端限流、输入长度上限、健康检查脱敏与 CORS 回退修复

**文件：**
- 修改：`server/src/routes/ai.ts`
- 修改：`server/src/routes/applications.ts`
- 修改：`server/src/routes/admin.ts`
- 修改：`server/src/index.ts`
- 修改：`server/src/config/index.ts`
- 测试：`server/tests/routes/ai.test.ts`、`server/tests/routes/applications.test.ts`、`server/tests/routes/admin.test.ts`

- [x] **步骤 1（TDD）：编写失败测试**
  - `POST /api/v1/ai/retrieve`：`question` 超过 500 字返回 400；单条 `history.content` 超过 2000 字返回 400 或拒绝；超频请求返回 429。
  - `POST /api/v1/ai/agent/chat`：单条 `history.content` 超过 2000 字时截断或过滤（防止 12×8KB 上下文成本攻击）。
  - `POST /api/v1/ai/recruiter/session`：挂载限流器（20 次/分钟/IP）。
  - `POST /api/v1/applications` 与 `POST /api/v1/applications/status`：挂载独立 inline 限流器（满足 CodeQL SEC-12；注意 `NODE_ENV === 'test'` 时可用较高阈值或 `skip` 避免影响既有压测/单测，或通过 `skip: () => process.env.DISABLE_APP_RATE_LIMIT === 'true'` 保持测试可控，同时有专门测试验证限流触发 429）。
  - `server/src/routes/admin.ts`：`/reset-db`、`/clear-cache`、`/cache-stats` 挂载 `adminLimiter`。
  - `server/src/index.ts`：`GET /health` 在 `config.nodeEnv === 'production'` 时仅返回 `{ status, timestamp }`，不暴露 `uptime` 与 `checks.poolStatus`。
  - `server/src/config/index.ts`：生产环境下若 `ALLOWED_ORIGINS` 未设置，仅在显式配置了 `FRONTEND_URL` 时回退到 `[process.env.FRONTEND_URL]`，不再悄悄回退到 `http://localhost:3000`（未配置两者则 `allowedOrigins: []`，与日志提示一致）；清理第 122 行死三元表达式。
- [x] **步骤 2：运行目标测试确认失败**
- [x] **步骤 3：实现最少代码满足全部测试**
- [x] **步骤 4：运行后端全量测试 + typecheck + lint**
  - 命令：`npm --prefix server run typecheck && npm --prefix server run lint && npm --prefix server test -- --runInBand --forceExit`

### 任务 1.4：首个管理员安全引导脚本

**文件：**
- 创建：`server/src/scripts/bootstrapAdmin.ts`
- 创建：`server/tests/scripts/bootstrapAdmin.test.ts`
- 修改：`server/package.json`（新增 `"admin:bootstrap": "tsx src/scripts/bootstrapAdmin.ts"`）
- 修改：`server/RELEASE.md`（补充首次部署创建/提升管理员说明）

- [x] **步骤 1（TDD）：编写 `bootstrapAdmin` 单元测试**
  - 支持两种明确模式（通过导出函数 `bootstrapAdmin(options, deps)` 方便无库单测）：
    1. `--promote <email>`：将已有用户提升为 `admin`（用户不存在时报错退出，不隐式创建）。
    2. `--create`（读环境变量 `ADMIN_EMAIL`、`ADMIN_USERNAME`、`ADMIN_PASSWORD`）：仅当数据库尚无任何 `admin` 角色用户时创建首位管理员；强制密码 ≥ 12 字符且含大小写与数字；已有管理员时拒绝重复创建；日志绝不输出明文密码。
- [x] **步骤 2：运行测试确认失败**
- [x] **步骤 3：实现 `bootstrapAdmin.ts` 与更新 `server/RELEASE.md`**
- [x] **步骤 4：运行后端全量测试 + typecheck + build，提交 Phase 1**
  - Commit：`feat(security): add server-side session revocation, rate limits, and admin bootstrap`

---

## Phase 2：Nginx / Docker / CI / 运维配置闭环（R05 + R28）

### 任务 2.1：Nginx 生产配置修正、SSE 代理与 CSP 对齐

**文件：**
- 修改：`nginx.conf.tmpl`
- 修改：`src/main.js`
- 创建：`tests/deploy-config.test.js`

- [x] **步骤 1（TDD）：创建 `tests/deploy-config.test.js` 覆盖生产运维静态回归**
  - 断言 `nginx.conf.tmpl`：
    - 包含 `X-Content-Type-Options "nosniff"` 且不含 `"nosiff"`；
    - 包含针对 `/api/v1/ai/` 的 SSE 代理配置（`proxy_buffering off;`、`proxy_read_timeout` ≥ 120s）；
    - 不将 `/health`（完整指标）暴露在公网 443 块中（仅保留 `/health/live` 与 `/health/ready`）；
  - 断言 `docker-compose.yml`：
    - `JWT_EXPIRES_IN` 默认为 `7d`（而非 `30d`）；
    - `TRUSTED_PROXIES` 默认非空（`loopback,uniquelocal`）；
    - 透传 `MONITOR_WEBHOOK_URL`、`MONITOR_WEBHOOK_FORMAT`、`MONITOR_THRESHOLDS`；
    - 挂载 `/app/logs`；
    - 不含死变量 `WS_PORT`；
  - 断言 `.env.production.example` 包含 `PG_PASSWORD`、`TRUSTED_PROXIES`、`MONITOR_WEBHOOK_URL`、`LLM_CHAT_API_KEY`、`JWT_EXPIRES_IN=7d`；
  - 断言 `src/main.js` 不含 `fonts.googleapis.com` 硬编码外链（避免国内超时及触发 CSP 报错）。
- [x] **步骤 2：运行 `npm test -- tests/deploy-config.test.js` 确认失败**
- [x] **步骤 3：实现 Nginx、Docker Compose、Dockerfile、备份、证书续期与 CI 修改**
  - `nginx.conf.tmpl`：
    - 修复 `nosiff` → `nosniff`；
    - 移除 443 块中的 `location = /health`（保留 `/health/live` 和已脱敏的 `/health/ready`）；
    - 在 `location ^~ /api/` 之前新增 `location ^~ /api/v1/ai/`：`proxy_buffering off; gzip off; proxy_read_timeout 180s; proxy_send_timeout 180s;` 及完整转发头；
    - 在 `location ^~ /api/` 中使用 `proxy_hide_header` 避免与 Nginx 重复下发 `X-Content-Type-Options` / `Content-Security-Policy` / `X-Frame-Options`。
  - `src/main.js`：移除 load 后动态插入 `https://fonts.googleapis.com/...` `<link>`，依赖项目已在 `variables.css` 配置的系统字体栈（如需自托管字体后续走同源 woff2，不违反 `font-src 'self'` CSP）。
  - `docker-compose.yml`：
    - `JWT_EXPIRES_IN=${JWT_EXPIRES_IN:-7d}`；
    - `TRUSTED_PROXIES=${TRUSTED_PROXIES:-loopback,uniquelocal}`（并加注释：线上若存在额外上游代理或宿主机网段，应精确替换为受控代理 IP/CIDR）；
    - 透传 `MONITOR_WEBHOOK_URL`、`MONITOR_WEBHOOK_FORMAT`、`MONITOR_THRESHOLDS`；
    - 复审后使用 `backend_logs` 和 `backend_data` 命名卷，旧绑定目录需在升级前迁移；
    - 移除 `WS_PORT`；
    - `certbot` 服务：续期命令改为同时在续期成功时同步证书到挂载的 `/etc/nginx/ssl`（将 `./ssl:/etc/nginx/ssl` 挂载进 `certbot`，通过 `--deploy-hook` 复制 `fullchain.pem` / `privkey.pem` 到 `/etc/nginx/ssl`），并在 `nginx-entrypoint.sh` 或随附运维文档说明定时 `nginx -s reload`（或 cron 热重载）；
    - 为 `backup` 服务补充可选 `PG_HOST`/`PG_USER`/`PG_PASSWORD`/`PG_DB` 透传，让 `backup/backup.sh` 在检测到 `pg_dump` 与 `PG_PASSWORD` 时顺带备份 PostgreSQL 向量库（未安装或未配置时优雅跳过并记录日志，不破坏 MySQL 备份主流程）。
  - `Dockerfile` 与 `Dockerfile.nginx`：在前端构建阶段添加 `ARG VITE_SENTRY_DSN=""`、`ARG VITE_RUM_ENABLED="true"`、`ARG VITE_RUM_SAMPLE_RATE="1"`，以 `ENV` 透传给 `npm run build`。
  - `.env.production.example`：补全 `PG_USER`、`PG_PASSWORD`、`PG_DB`、`TRUSTED_PROXIES`、`MONITOR_WEBHOOK_*`、`MONITOR_THRESHOLDS`、AI 槽位模板，统一 `JWT_EXPIRES_IN=7d`。
  - `.github/workflows/ci.yml`：将 `NODE_VERSION` 从 `'20'` 统一为 `'22'`（对齐 `Dockerfile`），新增轻量 `compose-check` 校验步骤（运行 `docker compose config --quiet` 与 `docker compose --profile production config --quiet`）。
- [x] **步骤 4：运行验证并提交 Phase 2**
  - 命令：`npm test -- tests/deploy-config.test.js`、`npm run test`、`docker compose config --quiet`（默认与 production profile）
  - Commit：`fix(ops): harden nginx CSP/SSE/nosniff, compose proxy/alerts/certbot, and env templates`

---

## Phase 3：前端产物瘦身、PWA/Sentry 隐私、SEO、图标与无障碍（R29）

### 任务 3.1：清理公开演示页与 10MB 巨图

**文件：**
- 删除：`public/demo-ship-style.html`、`public/stellar-nexus-demo.html`、`public/images/F8C.png`
- 创建：`public/images/f8c-vanguard.webp`（使用本地 Node/sharp/Python Pillow 或 canvas 从原图压制成 ≤ 150 KB 的 WebP，删除原 10MB PNG 之前先转换）
- 修改：`src/data/siteContent.js`、`server/src/database/seed.ts`

- [x] **步骤 1**：先全库 grep 确认 `demo-ship-style.html`、`stellar-nexus-demo.html`、`F8C.png` 及重复 JPG 的全部引用点；对零引用的重复 JPG 列表核验后再清理。
- [x] **步骤 2**：将 `public/images/F8C.png` 转换为高质量、≤ 150 KB 的 `public/images/f8c-vanguard.webp`，更新 `src/data/siteContent.js:54` 和 `server/src/database/seed.ts:94` 指向 `/images/f8c-vanguard.webp`，随后删除 `public/images/F8C.png` 及两份 demo HTML。
- [x] **步骤 3**：检查 `tests/` 中若有硬编码 `/images/F8C.png` 的测试断言并同步更新。

### 任务 3.2：PWA 预缓存排除未启用 Sentry Chunk、修正 Sentry 录屏隐私、统一 Manifest 与浏览器目标

**文件：**
- 修改：`vite.config.js`
- 修改：`src/services/errorReporting.js`
- 修改：`index.html`、`src/config/routeMetadata.js`、`public/robots.txt`
- 创建：`public/og-cover.png`（1200×630）、`public/pwa-icon-192.png`（192×192）、`public/pwa-icon-512.png`（512×512）、`public/apple-touch-icon.png`（180×180）
- 测试：`tests/pwa-runtime-policy.test.js`、`tests/route-metadata.test.js`、`tests/services/errorReporting.test.js`

- [x] **步骤 1（TDD）：编写失败测试**
  - 断言 `vite.config.js` 将 `@sentry` 分拆至 `vendor-sentry` chunk 并在 `workbox.globIgnores` 中排除 `**/vendor-sentry-*.js`；
  - 断言 PWA manifest `name` 含「第四舰队」、`theme_color === '#030810'`、包含 `192x192` 和 `512x512` 的 `image/png` 图标；
  - 断言 `build.target` 不是 `'esnext'`（使用 Safari 兼容目标）；
  - 断言 `src/services/errorReporting.js` 配置 `maskAllText: true` 与 `blockAllMedia: true`；
  - 断言 `getRouteMetadata('/').image` 指向 `.png` 绝对 URL（`https://star-citizen-team.cn/og-cover.png`）；
  - 断言 `public/robots.txt` 包含 `Disallow: /admin`、`Disallow: /api/`、`Disallow: /login`、`Disallow: /register`、`Disallow: /profile`、`Disallow: /application-status`。
- [x] **步骤 2：运行测试确认失败**
- [x] **步骤 3：生成 PNG 资产并完成代码修改**
  - 使用现有 SVG 视觉与品牌色（深空蓝 `#030810` + 舷窗冰青 `#7bf0ff` + 字体文字，可用 Playwright 渲染无头截图或 Python Pillow/cairosvg 生成清晰 PNG）产出 `og-cover.png`（1200×630）、`pwa-icon-192.png`、`pwa-icon-512.png`、`apple-touch-icon.png`。
  - 更新 `index.html`：`og:image`、`twitter:image` 改为 `https://star-citizen-team.cn/og-cover.png`，添加 `<link rel="apple-touch-icon" href="/apple-touch-icon.png">`。
  - 更新 `src/config/routeMetadata.js`：默认分享图改为 `/og-cover.png`。
  - 更新 `vite.config.js`：`manualChunks` 独立拆分 `vendor-sentry`，`workbox.globIgnores: ['**/vendor-sentry-*.js']`，统一 manifest 名称/主题色/PNG 图标，`build.target: ['es2020', 'safari15']`。
  - 更新 `src/services/errorReporting.js`：`maskAllText: true, blockAllMedia: true`。
  - 更新 `public/robots.txt`：增加私密与接口路径 `Disallow`。
- [x] **步骤 4：执行 `npm run build`，核查 `dist/sw.js` 不含 `vendor-sentry` 且 `dist/` 体积显著下降**

### 任务 3.3：BaseModal 焦点管理与语义（R29）、页脚外链安全与设置页文案对齐

**文件：**
- 修改：`src/components/common/BaseModal.vue`
- 修改：`src/components/layout/SiteFooter.vue`
- 修改：`src/views/admin/Settings.vue`
- 修改：`src/config/site.config.js`（清理明显模板占位说明，保留待运营填写字段的干净空值）
- 测试：`tests/components/common/BaseModal.test.js`、`tests/components/layout/SiteFooter.test.js`

- [x] **步骤 1（TDD）：编写失败测试**
  - `BaseModal.vue`：打开时容器带 `role="dialog"`、`aria-modal="true"`、`aria-labelledby`；自动聚焦首个可聚焦元素或弹窗容器；按 `Tab` / `Shift+Tab` 在弹窗内循环；关闭后焦点恢复到打开前的触发元素。
  - `SiteFooter.vue`：外链 `<a>` 包含 `target="_blank"` 和 `rel="noopener noreferrer"`；当 `siteConfig.siteInfo.icp` 为空时不渲染占位符，有值时展示备案号。
  - `Settings.vue`：“数据库结构检查”按钮与说明如实反映只读检查语义，不再误写“补建数据表/填充初始数据”。
- [x] **步骤 2：运行测试确认失败**
- [x] **步骤 3：实现修改并清理 `site.config.js` 模板占位词**
  - 将 `site.config.js` 中的 `请填入QQ群号`、`可放置合作方向...`、`本页面为团队介绍框架...` 替换为正式中性的默认文案或空值（真实 QQ 群/社交链接留待 Phase 5 运营确认填入）。
- [x] **步骤 4：运行前端全量测试 + typecheck + build，提交 Phase 3**
  - Commit：`feat(web): trim bundle/precache, harden Sentry privacy/SEO/icons, and fix modal a11y`

---

## Phase 4：冗余依赖清理、门禁修复与全量回归验收

### 任务 4.1：清理零引用前端生产依赖

**文件：**
- 修改：`package.json`、`package-lock.json`

- [x] **步骤 1**：全库检索 `src/`、`tests/`、`e2e/`、`scripts/`、`vite.config.js` 对 `howler`、`animejs`、`swiper`、`chart.js`、`@vueuse/core` 的引用，确认全部为零引用（`vite.config.js` 中 `manualChunks` 提到 `chart.js`/`swiper` 需同步清理）。
- [x] **步骤 2**：执行 `npm uninstall howler animejs swiper chart.js @vueuse/core`，确认 `package.json` 与 `package-lock.json` 干净更新。
- [x] **步骤 3**：运行 `npm run typecheck`、`npm run test`、`npm run build`、`npm audit --omit=dev --audit-level=high` 确认全部通过。

### 任务 4.2：修复 `scripts/css-var-lint.mjs` 与仓库卫生收尾

**文件：**
- 修改：`scripts/css-var-lint.mjs`
- 删除：`docs/knowledge/.dsh-ops-update-*.lock`（3 个未跟踪临时锁文件）
- 修改：`project_memory.md`、`RELEASE-CANDIDATE.md`

- [x] **步骤 1**：更新 `scripts/css-var-lint.mjs`，除解析 `variables.css` 全局变量外，同时收集所有 `.css` / `.vue` 样式块内声明的局部 `--xxx:` 定义（含 JS `style.setProperty('--xxx', ...)` 写入的动态变量），确保真正未定义的坏变量报错、合法局部/动态变量不误报；运行 `node scripts/css-var-lint.mjs` 验证退出码 `0`。
- [x] **步骤 2**：删除 `docs/knowledge/` 下 3 个 `.dsh-ops-update-*.lock` 未跟踪锁文件（不触碰 `user_profile.md` 若用户仍需保留则保留或确认）。
- [x] **步骤 3**：执行完整全栈回归门禁：
  ```powershell
  npm run typecheck
  npm run lint
  npm run test
  npm run build
  npm audit --omit=dev --audit-level=high
  node scripts/css-var-lint.mjs
  npx playwright test --project=chromium --workers=2
  npm --prefix server run typecheck
  npm --prefix server run lint
  npm --prefix server test -- --runInBand --forceExit
  npm --prefix server run build
  npm --prefix server audit --omit=dev --audit-level=high
  docker compose config --quiet
  docker compose --profile production config --quiet
  ```
- [x] **步骤 4**：更新 `project_memory.md` 与 `RELEASE-CANDIDATE.md` 记录本次全部验收结果，提交 Phase 4。
  - Commit：`chore(release): prune unused deps, fix css-var-lint, and update release readiness`

---

## Phase 5：人工确认与上线前预发布实测清单（需用户参与）

以下事项依赖外部运营信息、远端凭据或真机/服务器权限，无法仅靠本地代码闭环：

1. **运营终稿信息确认**：
   - [ ] 正式上线域名（确认是否使用 `star-citizen-team.cn`，若变更需同步替换 `index.html`、`routeMetadata.js`、`robots.txt`、`sitemap.xml` 及 `.env`）。
   - [ ] 真实社群渠道（QQ 群号、Discord 正式永久邀请链、Bilibili 主页、联系邮箱）与隐私说明文案。
   - [ ] 若服务器位于中国大陆：ICP 备案号与公安联网备案号（填入 `site.config.js`）。
2. **代码推送与远端 CI 验证**：
   - [ ] 绑定并推送 `origin/main`，确认 GitHub Actions `lint` / `test-frontend` / `test-backend` / `security-scan` / `build` / `e2e-test (real + mock)` 全绿。
3. **预发布服务器全栈演练**：
   - [ ] 使用真实 `.env`（含强 `JWT_SECRET`、`DB_PASSWORD`、`PG_PASSWORD`、精确 `TRUSTED_PROXIES`、`MONITOR_WEBHOOK_URL`）执行 `docker compose --profile production up -d --build` 冷构建。
   - [ ] 执行 `npm run admin:bootstrap` 创建/提升首位管理员，实测登录、改密踢出旧会话、退出失效、审批申请全链路。
   - [ ] 双源 IP 经 Nginx 访问验证限流桶独立与访问日志脱敏。
   - [ ] 实测 `backup` 产出备份包并在隔离库成功还原。
   - [ ] 如启用 AI：执行 `ai:migrate` + `ai:ingest`，实测 RAG 检索、MCP Agent 流式输出与主模型超时降级。
   - [ ] 执行 Certbot 正式签发与 `--deploy-hook` 续期同步 + `nginx -s reload` 演练。
   - [ ] iPhone Safari 真机回归首屏穿过舷窗、航道跃迁切页、招募提交与 PWA 更新。
