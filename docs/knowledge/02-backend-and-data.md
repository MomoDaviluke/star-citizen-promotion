# 02 后端与数据层知识库（Stellar Nexus / server，Express 4 + TS ESM）

> 证据基准：每条结论后附 `文件:行号`，均来自本轮实际读取的源码；只读片段、未逐行核实的写进 §14「存疑」。
> 范围：`server/src/**`。不含 AI/MCP/RAG 子系统内部实现（见 03 篇）。

---

## 1. 分层与硬规则

| 层 | 目录 | 职责 | 禁区 |
|:---|:---|:---|:---|
| Routes | `server/src/routes/*.ts` | 内联 `express-validator` 规则、鉴权/限流/分页中间件装配、调 Service、拼响应 | 直接写 SQL |
| Services | `server/src/services/*.ts` | 业务规则、事务、实体 CRUD、抛 `ApiError` | 触碰 `req/res` |
| Database | `server/src/database/*.ts` | 连接池、DDL 真源、分页/UPDATE 工具、监控仓储 | 了解业务语义 |
| Middleware | `server/src/middleware/*.ts` | 认证/缓存/限流/日志/审计/指标/错误 | — |
| Monitoring | `server/src/monitoring/*.ts` | 采集、告警引擎、调度器 | — |

**硬规则（有码）**

- **R1 SQL 全参数化**：`pool.query(sql, params)`，禁止拼接用户输入 — `database/pool.ts:78-85`。
- **R2 只用 `query()`，不用 `execute()`**（顶层查询路径）：mysql2 预处理语句对 `LIMIT ? OFFSET ?` 报 `Incorrect arguments to mysqld_stmt_execute`；`query` 仍是客户端转义参数化，无注入风险 — `pool.ts:80-83`（`queryWithTiming` 同理由 `:172-173`）。⚠️ 例外：**事务内** `fleetService.updateShip` 用的是 `conn.execute()`（`services/fleetService.ts:119,122`），因为那里没有 LIMIT 占位符。
- **R3 ESM 相对导入必须带 `.js`**（源文件是 `.ts`）— `middleware/errorHandler.ts:8-9`、`database/paginatedQuery.ts:8` 等全部命中。
- **R4 Service 抛 `ApiError`，Route 只 `next(error)`** — `errorHandler.ts:69-77` + 每个路由的 `catch { next(error) }`（如 `routes/auth.ts:53-55`）。
- **R5 动态 UPDATE 必走 `buildUpdateSet` + 列白名单** — `buildUpdateSet.ts:32-50`，调用方 `fleetService.ts:115-117`。
- **R6 `ORDER BY` 必须白名单映射**，禁止把 query 参数直拼 — `fleetService.ts:53-57,74`（`allowedSortColumns`）。
- **R7 任何写日志/审计的 body 必须先 `sanitizeBody`** — `utils/sanitizeBody.ts:42-61`；调用点 `middleware/requestLogger.ts:30`、`middleware/auditLogger.ts:135`。
- **R8 高危 admin 操作二次密码确认** — `routes/admin.ts:19-21`（`body('confirmPassword').notEmpty()`）+ `:31-35`/`:54-58` 调 `verifyAdminPassword(req.user!.id, confirmPassword)`，失败 `ApiError.forbidden('确认密码错误，操作被拒绝')` 并 `logger.warn` 记录 userId+action。
- **R9 admin 路由必须显式挂限流**：CodeQL 无法跨文件识别 `rateLimiters.ts` 的全局实例，故 `routes/activityLogs.ts:20-27` 在文件内 inline `rateLimit({windowMs:60_000, max:30, keyGenerator: req.ip, standardHeaders:true, legacyHeaders:false})`，且注释 `:33` 明确 **顺序为 `adminRateLimiter → authenticate → requireAdmin`（先限流再认证）** — `routes/activityLogs.ts:35-40`。

**现存软违规/例外**：Service 反向 import 中间件层的 `ApiError`（`services/fleetService.ts:12`、`services/applicationService.ts:11`、`services/authService.ts:13`）——`ApiError` 实际是共享错误类型，位置待重构。

---

## 2. 请求生命周期（`server/src/index.ts` 实际顺序，行号为已核实事实）

```
helmet CSP(77-92)
→ cors（生产读 ALLOWED_ORIGINS, 98-132, credentials:true）
→ compression{level:6,threshold:1024}(137-144)
→ 监控四件套构造(154-168)
→ requestId(173)
→ res.on('finish') → 采集器滑动窗口(181-194)
→ express.json/urlencoded limit '100kb'(199-200)
→ cookieParser(201)
→ 非 test: morgan + requestLogger(206-209)
→ metricsMiddleware(214)
→ cacheMiddleware{skipAuthRoutes:true}(221)
→ cacheInvalidationMiddleware(227)
→ app.use('/api/', apiLimiter)(233)
→ /api/auth/login|register +authLimiter(238-239)；/api/auth/refresh +refreshLimiter(245)
→ /health · /health/live · /health/ready(249-310，memory 检查已因 V8 误报移除，就绪仅判 DB)
→ GET /metrics(312)
→ 非生产 Swagger(315-317)
→ auditLogger 挂 /api/ 与 /api/v1/(329-330)
→ AI 装配 Embedder/Retriever/LlmService/RagService/ProfileEngine/SessionStore/RecruiterService(337-349)
→ MCP 装配 createToolRegistry→McpServer('stellar-nexus-mcp','1.0.0')→McpClient(InProcessTransport)→McpAgentService(358-365)
→ 13 个路由同时挂 /api/*（Deprecation + Sunset(+90d) + Link 头）与 /api/v1/*(368-395)
→ /api/v1/ai(400) · /api/v1/mcp(406) · /api/v1/monitor(412-416)
→ 生产静态 + SPA 回退(419-431)
→ notFoundHandler(436) → errorHandler(437)
→ gracefulShutdown(442-497)：30s 强制退出；顺序 WS → 调度器停 → MySQL → PG → Redis
→ startServer(502-529)：initDatabase → listen(3001) → startWebSocket → startAuditCleanupJob → monitorScheduler.start(5s tick)
```

对链上各环节的**语义补注**（本轮读码所得）：

| 环节 | 关键实现 | 证据 |
|:---|:---|:---|
| `requestId` | 入站有 `X-Request-ID` 就复用，否则 `randomUUID()`；写 `req.id` **并回写响应头 `X-Request-ID`**；随即 `logger.info('请求开始',{requestId,method,url,ip})` | `middleware/requestId.ts:11-27` |
| `requestLogger` | **monkey-patch `res.end`**，在响应结束时记 `method/url/statusCode/responseTime:'Nms'/ip/userAgent/contentLength/requestId`；`statusCode>=400` 走 `logger.error('请求失败')` 否则 `info('请求')`；body 仅在 `NODE_ENV==='development'` 附（脱敏后） | `middleware/requestLogger.ts:11-43` |
| `express.json` 上限 | `100kb`（超限由 body-parser 抛 → `errorHandler` 兜底取 `err.status`） | `index.ts:199-200` |
| 审计 | 见 §9 | `auditLogger.ts` |

---

## 3. 认证与鉴权

### 3.1 令牌签发/校验（`utils/jwt.ts`，29 行，全仓唯一 JWT 入口）

```ts
interface TokenPayload { userId: string }                 // :10-12（payload 只有 userId）
generateToken({userId}) = jwt.sign(payload, config.jwt.secret,
        { issuer: 'star-citizen-api', expiresIn: config.jwt.expiresIn })   // :14-19
verifyToken(token)   = jwt.verify(token, secret, { issuer: 'star-citizen-api' })  // :21-25 → string | JwtPayload
decodeToken(token)   = jwt.decode(token)   // :27-29 不验签，仅调试用
```
- **没有单独的 refresh 专用密钥/audience**：`/api/auth/refresh` 用同一密钥重新签发，`issuer` 必须一致，否则 verify 直接抛 `JsonWebTokenError`。
- `config.jwt.expiresIn = '7d'`（config:121）与 `COOKIE_OPTIONS.maxAge = 7d`（config:104-109）对齐。

### 3.2 `authenticate`（`middleware/auth.ts`，133 行）

本文件导出的**完整鉴权面**（`auth.ts:13,20,30,78,111,133`）：`AuthenticatedUser`、`AuthenticatedRequest`、`authenticate`、`optionalAuth`、`requireRole(...roles)`、`requireAdmin`。

1. token 取源：`req.cookies?.auth_token` **优先**，其次 `Authorization: Bearer`（:27）。
2. `jwt.verify` → 复核用户仍存在：`queryOne('SELECT id, role FROM users WHERE id = ?')`（:52-58）。**这是硬删除即时失效机制**，token 未过期也会 401。
3. `TokenExpiredError` / 无效 / 用户不存在 → 401。
4. 成功后 `req.user = {…}`（:63）。⚠️ **`authenticate` 只带 `id`/`role`（来自 :52-58 的 SELECT）**；只有 `optionalAuth` 注入的 `req.user` 额外带 `email`/`username`（:97）⇒ 写归属判定时**不能假设 `authenticate` 路径下有 `req.user.email`**（`routes/applications.ts:50` 就依赖 email，见 §4）。

- **`optionalAuth`（:78）**：有 token 就解析并注入 `req.user = {id, role, email, username}`（:97），**无 token / token 无效不报错、直接放行** → 用于「登录与否都可访问、但要区分归属」的端点。
- **`requireRole(...allowedRoles)`（:111-133）**：`!req.user?.id` → 401；否则比对 `req.user.role`（:118-119 注释明确：**`authenticate` 已注入 role，无需重复查库**）→ 不匹配 403。**`requireAdmin = requireRole('admin')`（:133）** ⇒ 新增角色门禁请写 `requireRole('admin','editor')`，不要手写角色比较。
- 顺序铁律：`optionalAuth`/`authenticate` 必须在 `requireRole`/`requireAdmin` 之前（`routes/admin.ts:25-26` 即标准写法）；`validate([...])` 可放最前（`routes/applications.ts:43-44`）。

### 3.3 cookie 写法（`routes/auth.ts`）

- 写：`res.cookie('auth_token', result.token, COOKIE_OPTIONS)` —— 注册 `:51`、登录 `:62`、刷新 `:122` **三处复用同一个 `COOKIE_OPTIONS`（从 `../config/index.js` 导入，:12）**，绝不在别处手写 options。
- 清：`res.clearCookie('auth_token', COOKIE_OPTIONS)`（`:130`，`/logout` 挂了 `authenticate`）。⚠️ 语义上是**客户端登出**：无服务端 token 吊销表，JWT 在有效期内仍可用（除非用户被删）。
- `COOKIE_OPTIONS`：`httpOnly` / `secure`（仅生产）/ `sameSite:'strict'` / `maxAge` 7d（config:104-109）。`sameSite:'strict'` + `credentials:true` 意味着跨站 fetch 不带 cookie，前端必须同源部署或走代理。

### 3.4 auth 端点全量（`routes/auth.ts`）

| Method+Path | 行 | 鉴权/限流 | 校验 | 响应 |
|:---|:---|:---|:---|:---|
| `POST /api(/v1)/auth/register` | :48 | `authLimiter`(index:239) | `registerValidation`(:24-41)：username 3-20 且 `^[a-zA-Z0-9_\u4e00-\u9fa5]+$`；email `isEmail+normalizeEmail`；password `min 8` + 必须含大小写+数字 | 201 `{success,message:'注册成功',data}` + cookie |
| `POST .../auth/login` | :58 | `authLimiter`(index:238) | `loginValidation`(:43-46) 仅 email+password notEmpty | 200 `{success,message,data}` + cookie |
| `GET .../auth/me` | :69 | `authenticate` | — | `{success,data:user}`；查不到 → `ApiError.notFound('用户不存在')` |
| `PUT .../auth/profile` | :79 | `authenticate` | 内联 `validate([...])`：`username` optional 3-20；`avatar` optional `isURL`（:82-85） | `{success,message:'资料更新成功',data}` |
| `PUT .../auth/password` | :96 | `authenticate` | 内联：`currentPassword` notEmpty；`newPassword` min8 + 复杂度（:99-104） | `{success,message:'密码修改成功'}`，**不重签 cookie** |
| `POST .../auth/refresh` | :116 | `refreshLimiter`(index:245) | 路由内自行取 token（cookie 优先，其次 Bearer，:118），无则 `ApiError.unauthorized('缺少认证令牌')` | 新 cookie + `{success,message:'令牌刷新成功',data}` |
| `POST .../auth/logout` | :129 | `authenticate` | — | `clearCookie` + `{success,message:'登出成功'}` |
| `POST .../auth/password-reset` | :140 | 无 | 无 | **501** `{success:false,message:'密码重置功能未启用，请联系管理员重置密码',error:'NOT_IMPLEMENTED'}` |
| `POST .../auth/password-reset/:token` | :152 | 无 | 无 | 同上 501 stub |

⚠️ `PUT /auth/password` 命中审计的 `password_change` action（`auditLogger.ts:30`）且路径含 `/password` → **不写 body**（`:134`）；`POST /login` 同样排除 body。

### 3.5 校验装配（`middleware/validator.ts`，22 行）

```ts
export const validate = (validations: ValidationChain[]) =>
  async (req, _res, next) => { ... }
```
- **空数组直接 `next()` 放行**（:7-10）——写 `validate([])` 等于没有校验。
- 逐条 `await validation.run(req)`（:11-13，注意是串行，非 `await Promise.all`），再 `validationResult(req)`；失败 → `next(ApiError.badRequest('输入验证失败', errors.array()))`（:16-20）。
- **规则全部内联在各路由文件**（`auth.ts:24,43,82,99`；`admin.ts:19`），**没有集中的 validation 目录**；新增字段请就地加，别去找 `middleware/validations.ts`（不存在）。

---

## 4. 端点总表（`/api/X` 与 `/api/v1/X` 等价双挂，index.ts:368-395）

**双前缀语义**：`/api/*` 为兼容路径，响应带 `Deprecation`、`Sunset`（当前 +90 天）、`Link: rel="successor-version" → /api/v1/*`；新客户端一律用 `/api/v1`。

| Method+Path（省略前缀） | 鉴权 | 限流 | 分页 | 证据 |
|:---|:---|:---|:---|:---|
| `GET /applications` | `authenticate`+`requireAdmin` | apiLimiter | `paginate(50,200)` | `routes/applications.ts:24` |
| `GET /applications/:id` | **`optionalAuth`**（:44，无 requireAdmin） | apiLimiter | — | `routes/applications.ts:41-60`；`validate([param('id').notEmpty()])` 在鉴权**之前**(:43)；**资源归属判定 :50-53**：非 admin 且 `application.email !== req.user?.email` → 未登录 `unauthorized('请先登录后查看申请')`、已登录 `forbidden('无权查看此申请')` ⇒ 项目里**唯一**的非 RBAC 归属校验样板 |
| `GET /applications/by-email/:email` | **完全公开，无鉴权中间件** | apiLimiter | — | `routes/applications.ts:67-84`；`param('email').isEmail().normalizeEmail()`(:70)；**只返回最近一条**（注释 :65「避免泄露历史申请列表」）；未找到 → **200** `{success:true,data:null,message:'未找到该邮箱对应的申请记录'}`(:76，**不是 404**，前端别按错误处理) |
| `POST /applications` | **公开** | apiLimiter | — | `routes/applications.ts:86-103`；`submitApplication(req.body)`(:99)；**201** `{success,message,data:{id,status,createdAt}}` |
| `PUT /applications/:id/status` | `authenticate`+`requireAdmin` | apiLimiter | — | `routes/applications.ts:111-124`；`body('status').isIn(['pending','approved','rejected'])`(:117)；`updateApplicationStatus(id, status, req.user!.id, note)`(:123) ⇒ **审核人 id 取自 token，不可伪造** |
| `DELETE /applications/:id` | `authenticate`+`requireAdmin` | apiLimiter | — | `routes/applications.ts:131-139`；`{success,message:'申请删除成功'}` |
| `GET /events` · `/fleet` · `/members` · `/pilots` · `/projects` | 公开（读） | apiLimiter | 均 `paginate(50,200)` | 各路由列表处（grep 已核实） |
| `GET /activity-logs` | `adminRateLimiter → authenticate → requireAdmin` | **inline 1min/30** | `paginate(50,200)` | `routes/activityLogs.ts:35-44`；query 过滤 `action`、`userId`（:43） |
| `POST /admin/reset-db` | `authenticate`+`requireAdmin`+`confirmPassword` | apiLimiter | — | `routes/admin.ts:23-44`；调 `initDatabase()`（:38），**注意不是 knex migrate** |
| `POST /admin/clear-cache` | 同上 + `confirmPassword` | apiLimiter | — | `routes/admin.ts:46-67`；`clearAllCache()` 返回 `{success,message,cleared}` |
| `GET /admin/cache-stats` | `authenticate`+`requireAdmin` | apiLimiter | — | `routes/admin.ts:69-81`；**无 confirmPassword**（只读） |
| `POST /analytics` | 公开 | apiLimiter | — | `routes/analytics.ts:72` |
| `POST /rum` | 公开 | apiLimiter | — | `routes/rum.ts:70` |
| `GET /monitor/metrics` · `/health` · `/alerts` | `authGuard`+`adminGuard` | apiLimiter | — | `routes/monitor.ts:114/149/173` |
| `POST /monitor/alerts/:id/ack` · `GET /monitor/reports` | `authGuard`+`adminGuard` | apiLimiter | — | `routes/monitor.ts:203/280` |
| `GET /health` · `/health/live` · `/health/ready` | 公开，无 apiLimiter（在 `/api/` 之外） | — | — | `index.ts:249-310` |
| `GET /metrics` | IP 白名单 `metrics.allowedIps=['127.0.0.1','::1']` | — | — | `index.ts:312` + `config/index.ts:165-170` |
| `POST /ai/*` · `/mcp/*` · `/monitor/*` | 见各自路由 | apiLimiter | — | `index.ts:400/406/412-416` |

未匹配任何路由 → `notFoundHandler` 404（`errorHandler.ts:139-145`，响应 `路由 ${req.method} ${req.url} 不存在`）。

### 4.1 限流档位（`middleware/rateLimiters.ts`，70 行）

| 实例 | 窗口/上限 | 用途 |
|:---|:---|:---|
| `apiLimiter` | 15min / 100 | 全局 `/api/`（index.ts:233 挂 `/api/` 前缀，**Express 前缀匹配同样覆盖 /api/v1/**） |
| `authLimiter` | 15min / 10 | login、register |
| `refreshLimiter` | 1h / 60 | refresh |
| `adminLimiter` | 1min / 30 | **定义无调用点（D-3）**；activityLogs 是文件内 inline 复刻 |

⚠️ **2026-10-20 复核修正**：`routes/analytics.ts` 与 `routes/rum.ts` **文件内 0 处 rateLimit**——二者仅继承全局 apiLimiter + express.json 100kb 上限 + 事件/指标白名单校验（并非"inline 限流"）。真实 inline 限流点：ai.ts recruiter 1min/10、agent 1min/6；mcp.ts POST 1min/30（**GET / 无限流**）；monitor.ts reports 1min/10（v7 `limit:` 键、deps.reportLimiter 可注入覆盖）；activityLogs 1min/30。另：ai.ts 两个 limiter 在 `createAiRouter()` 函数体内构造——多 router 实例时计数不共享（现状单实例无影响）。

`keyGenerator` 用 `req.ip`（inline 版见 `activityLogs.ts:23`）；`standardHeaders:true, legacyHeaders:false` → 响应带 `RateLimit-*`。

---

## 5. 数据访问层契约

### 5.1 `database/pool.ts`（283 行）

| 导出 | 行 | 签名 | 返回形态 |
|:---|:---|:---|:---|
| `createPool` | :13-42 | `async () => Promise<Pool>` | 幂等单例；已存在直接返回 |
| `getPool` | :48-53 | `() => Pool` | 未初始化 **throw** `数据库连接池未初始化，请先调用 createPool()` |
| `query<T=RowDataPacket[]>` | :78-85 | `(sql, params=[]) => Promise<T>` | 行数组（**内部走 `connection.query` + `normalizeParams`**） |
| `queryOne<T=RowDataPacket>` | :93-96 | `(sql, params=[]) => Promise<T \| null>` | 0 行 → `null`（不抛） |
| `insert` | :104-107 | `→ Promise<number>` | `result.insertId`；本项目主键是 VARCHAR(36) uuid，**基本用不上** |
| `update` / `remove` | :115-118 / :126-129 | `→ Promise<number>` | `affectedRows`（TD-7 判 404 的依据） |
| `transaction<T>` | :136-149 | `(cb:(conn:PoolConnection)=>Promise<T>) => Promise<T>` | begin→cb→commit；catch **rollback 后 rethrow**；finally `release()` |
| `queryWithTiming<T>` | :162-194 | `(sql, params=[], {slowThreshold?}) => Promise<{rows:T, durationMs:number}>` | 默认阈值 **500ms**(:167)；超阈值 `logger.warn('慢查询',{sql(截断 300 字符)+'...',durationMs,rowCount})`(:176-182)；异常 `logger.error('查询失败',...)` 后 **rethrow**(:185-193) |
| `testConnection` | :200-211 | `async () => Promise<boolean>` | 取连接 + `ping()` + release；**永不抛**，失败返回 false |
| `getPoolStatus` | :218-256 | `() => {totalConnections,activeConnections,idleConnections,waitingRequests,connectionLimit}` | 池未建 → 全 0(:225-233)；**反射 mysql2 私有字段** `_allConnections/_freeConnections/_connectionQueue/_connectionLimit`(:237-247)，`active = total - free` |
| `closePool` | :263-268 | `async () => void` | `pool.end()` 后 **置 null**（可重建） |
| default | :270-283 | 聚合对象 | 11 个函数 |

**两条必读**：

1. `normalizeParams()`（:62-70）：把命中 `ISO_8601_PATTERN = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:\d{2})?$/` 的字符串参数转成 `Date`。原因：`STRICT_TRANS_TABLES` 下 MySQL datetime 列拒绝 ISO-8601 串，而 mysql2 会把 `Date` 正确转义为 `'YYYY-MM-DD HH:mm:ss'`。**结论：Service 可直接透传前端 ISO 时间串，无需自行格式化**（此转换只作用于 `query`/`queryWithTiming` 入口，`conn.execute` 路径不经过它）。
2. 连接池参数：`connectionLimit` = `DB_CONNECTION_LIMIT` ? int : (生产 20 / 其它 10)（:18-20）——**与 `config.database.connectionLimit=10`（config:124-135）不同源**，生产实际 20；`getPoolStatus` 的 fallback 才用 config 值(:247)。另 `queueLimit` 来自 config(:31)，`maxIdleTime 300000`、`idleTimeout 60000`、`enableKeepAlive true`、`keepAliveInitialDelay 10000`、`timezone`/`charset` 来自 config。

### 5.2 `database/paginatedQuery.ts`（102 行）

```ts
interface PaginatedQueryOptions {          // :11-32
  select?: string        // 默认 'SELECT *'
  from: string           // 表名 或 含 JOIN 的完整 FROM
  conditions?: string[]  // ['a.status = ?', ...]（占位符自带 ?）
  params?: unknown[]
  orderBy?: string       // 默认 'created_at'
  orderDir?: 'ASC'|'DESC'// 默认 'DESC'
  limit: number          // 必填
  offset: number         // 必填
  countFrom?: string     // 见下（DBG-16）
}
interface PaginatedResult<T> {             // :35-43
  rows: T[]
  pagination: { total: number; limit: number; offset: number; hasMore: boolean }
}
```
实现（:68-101）：
- 数据 SQL = `` `${select} FROM ${from} ${where} ORDER BY ${orderBy} ${orderDir} LIMIT ? OFFSET ?` ``，params 尾部追加 `[limit, offset]`（:84-85）。
- `whereClause = conditions.join(' AND ')`（空则无 WHERE），:81。
- count SQL = `` `SELECT COUNT(*) as total FROM ${countFrom ?? from} ${whereClause}` ``，**不带 ORDER BY / LIMIT**（:88-90）；`total = countResult?.total ?? 0`(:91)。
- `hasMore = offset + rows.length < total`（:99）。
- ⚠️ 两段 SQL 是**两次独立取连接**（非同一事务），高并发下 rows 与 total 可能微不一致——可接受，别当 bug 修。

**`countFrom` 语义（DBG-16，最易踩）**：JSDoc `:28-31` 写明——仅当主表 JOIN **一对多**会放大行数时使用；一旦指定，count 查询**不再带 JOIN 别名**，此时 `conditions` 里任何 `别名.` 前缀都会 `Unknown column`。**多对一 JOIN 直接省略 `countFrom`**。正确范例 `services/applicationService.ts:55-66`：`select:'SELECT a.*, u.username as reviewer_name'`、`from:'applications a LEFT JOIN users u ON a.reviewed_by = u.id'`、`conditions:['a.status = ?']`、`orderBy:'a.created_at'`，注释 `:60-61` 就是这条坑的现场说明。

### 5.3 `database/buildUpdateSet.ts`（50 行）

```ts
function buildUpdateSet(data: Record<string, unknown>, allowedColumns: string[])
  : { setClause: string; values: unknown[] }        // :32-50
```
- 遍历的是 **`allowedColumns` 顺序**（不是入参对象顺序）→ SET 子句列序稳定、可断言（:36-41）。
- 只收 `!== undefined` 的字段；`null` 会被当作有效更新写进去（想「不更新」必须传 `undefined` 而非 `null`）。
- 白名单外的字段静默丢弃（mass-assignment 防线）。
- 无字段可更新 → `{setClause:'', values:[]}`，**函数不抛错**，由调用方决定语义（`fleetService.ts:117` 抛 `ApiError.badRequest('没有要更新的内容')`）。
- 用法：`'UPDATE x SET ' + setClause + ' WHERE id = ?'`，params = `[...values, id]`（`fleetService.ts:119`）。

### 5.4 `middleware/pagination.ts`（45 行）

```ts
paginate(defaultLimit = 20, maxLimit = 100)  // :27
```
产出 `req.pagination: { page, limit, offset, skip, take }`（`PaginationInfo` :9-15，注入 :33-39）：
- `page = max(1, parseInt(query.page)||1)`（:29）
- `limit = min(maxLimit, max(1, parseInt(query.limit)||defaultLimit))`（:30）→ **非法/缺省一律回落默认，越界被夹紧，不会 400**
- `offset = (page-1)*limit`；`skip = offset`；`take = limit`（:31-38，`skip/take` 是为兼容 Prisma 风格命名的别名）
- 消费方式：`const { limit, offset } = (req as PaginatedRequest).pagination` → 传给 `paginatedQuery`（`routes/activityLogs.ts:44-46`）。业务列表统一 `paginate(50, 200)`。

---

## 6. Schema 与迁移三轨

### 6.1 表清单（`database/schema.ts`，DDL 真源，13 表）

users`:17` · members`:34` · projects`:51` · pilots`:68` · applications`:88` · stats`:112` · activity_logs`:127` · ships`:147` · events`:167` · event_participants`:187`（**复合 PK `event_id+user_id` :191，无 id 列**）· settings`:200`（**PK `` `key` `` VARCHAR(100)，无 id 列**）· monitor_alerts`:210` · monitor_reports`:232`。主键口径（2026-10-20 复核修正）：**11 张表的 `id` 为 VARCHAR(36)（uuid）**，上列两处是例外；且 **seed 数据用短字符串主键**（`m1/p1/pr1/s1`，见 §6.3）——不要据此推断 id 格式。另：`server/migrations/` 12 个 knex 迁移 ↔ 13 表**非 1:1**（`20240101000012_create_monitor_tables.js` 一个文件建 monitor_alerts+monitor_reports 两表）；迁移为 ESM `export async function up`。

### 6.2 三条互不相同的通路（**关键区分**）

| 通路 | 入口 | 做什么 | 证据 |
|:---|:---|:---|:---|
| **`initDatabase()`（运行时 & `admin/reset-db`）** | `database/init.ts:175-187` | ① `createPool()` ② `testConnection()`，false 则 **throw `数据库连接失败`** ③ `createTables()` = 遍历 `TABLE_SCHEMAS` 逐条 `query(table.sql)`(:14-20) ④ `seedInitialData()`(:59-73) | **只建表 + 灌种子，不建库、不跑 knex 迁移、不 ALTER** |
| **`database/migrate.ts`（独立脚本，import 即执行）** | :59 `runMigration()` 顶层直接调用 | 裸 `mysql.createConnection`（**不带 database**）→ `CREATE DATABASE IF NOT EXISTS \`name\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`(:19-22)；再带 `multipleStatements:true` 连库逐条执行 `TABLE_SCHEMAS`(:45-48)；失败 `console.error` + **`process.exit(1)`**(:53-56) | **唯一建库的地方**；全 `console.log`，不用 winston |
| **`knex migrate:latest`** | `server/migrations/*.js`（12 个：`20240101000001_create_users_table` … `20240101000012_create_monitor_tables`）+ `migrations/pg/` 子目录 | 增量版本化 DDL + `knex_migrations` 记账 | `knexfile.js` **直读 env**（CI 先 `db:migrate` 后 `build`，不能依赖编译产物）；`test` 且未设 `DB_NAME` 时强制 `test_db`；**工厂函数导出 config 防共享引用（TD-11）**；pool min2 max10 |

⚠️ **双真源风险（务必读）**：`schema.ts` 的 `CREATE TABLE` 与 12 个 knex migration 表达同一份结构但**互不校验**。改了 `schema.ts` 不会改存量库；改了 migration 不会影响 `initDatabase()` 的新建路径。**任何字段变更必须同时落 `schema.ts` + 新 migration + 对存量库 `ALTER`（DBG-17）**。

### 6.3 种子数据（两处，内容重复但守卫不同）

- `init.ts:59-73`：守卫 = `SELECT COUNT(*) as count FROM members` > 0 → `logger.info('数据已存在，跳过种子数据填充')` **并 return**（一次判据同时保护后面所有表）。
- `database/seed.ts:48-61`（独立脚本）：守卫 = `SELECT COUNT(*) as count FROM users` > 0 → `console.log('⚠️ 数据库已有数据，跳过种子数据填充')`。**判据表不同**（members vs users）→ 若库里已有用户但 members 为空，`seed.ts` 什么都不插，而 `init.ts` 会插。这是现存不一致，接手时别踩。
- 实际内容（两处一致）：3 members（`m1 Echo 舰队指挥` / `m2 Nova 后勤总管` / `m3 Raven 训练官`，`init.ts:67-69`）+ 3 pilots（`p1 维穆·王牌飞行员 / F8C Vanguard Spearhead / Anvil F8C Lightning / missions 128 / kills 47`、`p2 Orion·战术领航员`、`p3 Vega·拦截专家`，`init.ts:79-113`）+ 3 projects（`pr1 新人成长营 progress75 / pr2 跨组织联合行动 60 / pr3 赛事与展示 planning 30`，:122-150）+ 3 stats（`s1 团队成员 20+` / `s2 每周活动 3 场` / `s3 合作组织 12+`，:159-163）。
- `init.ts:14-20` 的 `createTables()` 逐条执行 `TABLE_SCHEMAS[i].sql`，而 **13 条 DDL 全为 `CREATE TABLE IF NOT EXISTS`**（`schema.ts:17,34,51,68,88,112,127,147,167,187,200,210,232`）⇒ 重复执行安全、不改已有表结构（这也是 P2/DBG-17 的根因）。
- **两处都不创建任何管理员账号**（seed.ts 里除守卫外没有 users 相关 INSERT；`init.ts` 全文无 users INSERT）→ 全新环境必须靠 `POST /api/v1/auth/register` 后手工改 role，或用测试夹具。**`initDatabase()` 里没有任何 admin 账号生成逻辑**（本轮已核实两份文件全文的 INSERT 目标表清单）。
- `init.ts` 的 seed INSERT 列表**不含 ships / events / settings / applications / monitor_*` → 这些表新建后为空。

---

## 7. 错误处理与响应契约

### 7.1 `ApiError`（`middleware/errorHandler.ts:14-48`）

`constructor(statusCode, message, errors = null)`；`name = 'ApiError'`(:22)。静态构造器全集（**无** `unprocessableEntity` / `serviceUnavailable`）：

| 构造器 | 行 | status | 默认 message |
|:---|:---|:---|:---|
| `badRequest(msg, errors?)` | :25 | 400 | 无默认，**必传** |
| `unauthorized(msg?)` | :29 | 401 | `未授权访问` |
| `forbidden(msg?)` | :33 | 403 | `禁止访问` |
| `notFound(msg?)` | :37 | 404 | `资源未找到` |
| `conflict(msg?)` | :41 | 409 | `资源冲突` |
| `internal(msg?)` | :45 | 500 | `服务器内部错误` |

### 7.2 `errorHandler` 映射链（:53-134，顺序严格，命中即 return）

1. 落日志：非生产带 `stack`(:54-60)，生产仅 `message/url/method`(:62-67)。
2. `instanceof ApiError` → `{success:false, error:msg, errors, timestamp}`（**4 字段恒定**）:69-77。
3. `name==='ValidationError'` → 400 + `error:'数据验证失败'` + `errors: err.errors` :81-89。
4. `name==='JsonWebTokenError'` → 401 `无效的认证令牌`（**无 `errors` 字段**）:91-98。
5. `name==='TokenExpiredError'` → 401 `认证令牌已过期` :100-107。（注意类名是 `TokenExpiredError`，不是 `TokenExpiryError`。）
6. `code==='ER_DUP_ENTRY'` → 409 `数据约束冲突，记录已存在` :109-116。
7. 兜底 `statusCode = err.statusCode || err.status || 500` :118-120；`isInternalError = statusCode>=500`；**生产 + 5xx → message 强制 `'服务器内部错误'`** :122-126；`stack` 仅当 `nodeEnv==='development' && isInternalError` :131。

⇒ **生产：5xx 的 message 与 stack 双隐藏；4xx message 原样透传**（客户端可读到业务文案）。所有失败响应都带 `timestamp: new Date().toISOString()`。

### 7.3 `notFoundHandler`（:139-145）

`404 {success:false, error:'路由 GET /xxx 不存在', timestamp}`。挂在全部路由之后（`index.ts:436`），`errorHandler` 在 `:437`。

### 7.4 成功响应（无全局 envelope 包装器）

各路由手写，惯例：`{success:true, message?, data?, pagination?}`。分页端点固定 `{success:true, data:[...], pagination:{total,limit,offset,hasMore}}`（`routes/activityLogs.ts:48-52` 即模板；`pagination` 直接来自 §5.2 的 `PaginatedResult.pagination`）。

---

## 8. 缓存与限流

### 8.1 HTTP 缓存（`middleware/cache.ts`，320 行）

`DEFAULT_RULES` :38-46（`CacheRule{path, ttl, maxAge?, public?}` :26-35）：

| path 前缀 | TTL(s) | maxAge | public |
|:---|:---|:---|:---|
| `/api/stats` | 60 | 60 | true |
| `/api/fleet` `/api/members` `/api/pilots` `/api/projects` `/api/events` | 30 | 30 | true |
| `/api/settings` | 60 | 60 | true |

机制：
- 仅 `GET`（:191-193；`matchRule` 再判一次 :156）；规则匹配 = `path.startsWith(rule.path)`（:157-161，**前缀匹配、非精确**）。
- `skipAuthRoutes`（默认 `true`，:187）跳过 `req.path` 以 `/api/auth` 或 `/api/admin` 开头的请求（:196-198）。
- **缓存键 = `GET:${req.path}` + 按 key 排序后的 querystring**（`buildCacheKey` :166-175，用 `[...new URLSearchParams(qs)].sort()` 归一化，防分页/筛选串台）。⚠️ 文件里 `:50` 的注释「忽略查询参数以保证命中率」是**过时注释**，以 `:166-175` 实现为准。
- **ETag = `md5(bodyStr)` hex**（`computeETag` :178-180）；缓存命中且 `If-None-Match === etag` → `res.status(304).end()`（:212-216）。
- 命中响应头：`Content-Type`、`ETag`、`Cache-Control: public|private, max-age=${maxAge ?? ttl}`、`X-Cache: HIT`（:220-224）；写入时对应 `X-Cache: MISS`（:258）。
- 未命中：**劫持 `res.json` / `res.send`** 落缓存（:229-242），`cacheResponse` 对 `JSON.stringify` 失败只 `logger.warn('缓存写入失败')` 不影响响应（:259-262）。
- `MemoryCache`：默认 **1000 条**（:57），超限按 `timestamp` 升序淘汰最旧 **20%** 并 warn（:66-75）；`deleteByPrefix`(:86-95)；`clear`(:98-102)；`getStats()` → `{size,maxEntries,totalHits,entries:[{key,age,hits}]}`（:105-114）；`startCleanup(intervalMs=60000)`(:117-133) 只清 **age > 600000ms(10min) 的孤儿条目**，`stopCleanup` :135-140。
- `setCacheRules(rules)`（:150-152）可整体替换规则表。**已核实：`setCacheRules` / `startCleanup` / `stopCleanup` 在全 `server/src` 内除定义处外零调用点**（grep 只命中 `cache.ts:117/135/150` 与 `admin.ts:75` 的 `getCacheStats()`）⇒ TTL 规则不可配置、过期条目只能靠容量淘汰，`X-Cache` 统计也不会自动清理。

### 8.2 缓存失效（`cacheInvalidationMiddleware` :273-291）

- 仅 `POST/PUT/PATCH/DELETE`（:275-277），否则直接 `next()`。
- `extractCachePrefixes(path)`（:294-304）：正则 `/^(\/api\/\w+)/` 取**第一段** → 生成 `GET:${match[1]}`，然后 `deleteByPrefix`。
- 例：`/api/members/123` → 清 `GET:/api/members*`（注释 :297）。
- ⚠️ 只清**一个层级**：`/api/monitor/alerts/ack` 只会得到 `GET:/api/monitor`，清不到 `/api/alerts...`；`/api/v1/admin/clear-cache` 得到 `GET:/api/v1`（前缀不匹配任何键）→ 空操作。失效命中数 >0 才 `logger.info('缓存已失效',{method,path,cleared})`（:286-288）。
- 另有 `clearAllCache()`（:309-311）与 `getCacheStats()`（:316-318）供 `POST /admin/clear-cache`、`GET /admin/cache-stats` 调用（`routes/admin.ts:14,61,75`）。

### 8.3 ⚠️ 结构性缺陷：`/api/v1/*` 完全绕过 HTTP 缓存

`cacheMiddleware`/`cacheInvalidationMiddleware` 注册在**应用顶层**（`index.ts:221/227`），此时 `req.path` 是完整路径。`DEFAULT_RULES` 与失效正则里的字面量全是 `/api/...`：

| 请求 | 顶层 `req.path` | `startsWith('/api/stats')` |
|:---|:---|:---|
| `/api/stats` | `/api/stats` | ✅ 缓存生效 |
| `/api/v1/stats` | `/api/v1/stats` | ❌ 不缓存 |

推论（四条，均由上述行号直接得到）：① 7 条 TTL 规则只对**弃用前缀** `/api/*` 生效，**推荐的 `/api/v1/*` 一条都不缓存**（`cache.ts:38-46` × `index.ts:221`）；② `skipAuthRoutes` 对 `/api/v1/auth`、`/api/v1/admin` 也不生效——好在这些路径本就不在规则表里，未造成用户数据被缓存，但属于巧合而非设计；③ 失效正则只产生 `GET:/api/v1`，与实际键 `GET:/api/xxx` 不匹配；④ `MemoryCache.startCleanup()` 未见调用点。**修复方向：规则表补 `/api/v1/...` 条目，或把匹配改为「去掉 `/v1` 段后再匹配」；失效正则同理。**

### 8.4 限流/Redis 边界

- Redis（`services/ai/redisClient.ts`）**只服务 AI 链路与监控健康探测**，HTTP 业务缓存是进程内 `MemoryCache`（单机有效、多实例各自一份）。

---

## 9. 审计日志与可观测性

### 9.1 `middleware/auditLogger.ts`（157 行）

- 触发条件：`req.method ∈ AUDITED_METHODS = ['POST','PUT','PATCH','DELETE']`(:15, 86-89) **且** `getEntityType(req.url)` 命中 `ENTITY_MAP`(:17-24)：`/api/members→member`、`/api/pilots→pilot`、`/api/projects→project`、`/api/applications→application`、`/api/auth→user`、`/api/stats→stat`；**不在表里的写操作静默不审计**(:92-95)（`/api/fleet`、`/api/events`、`/api/settings`、`/api/admin`、`/api/monitor` 全部无审计）。
- `getAction(method, path)` :26-35：POST→`create`；DELETE→`delete`；PUT/PATCH→含 `/password`→`password_change`、含 `/profile`→`profile_update`、否则 `update`；其它→`unknown`。
- `getEntityId(path, req.params)` :44-49：`params.id` 优先，否则正则从路径里抓 UUID。
- 写入时机：**劫持 `res.json`**，在业务响应写出时 fire-and-forget `writeAuditLog(...).catch(仅 logger.error)`(:97-105)——审计失败绝不影响响应，但也**不保证落库**；且**绕过 `res.send`/`res.end` 的响应不会被审计**（当前路由都用 `res.json`，暂无影响）。
- 落库 SQL（:138-151，表 `activity_logs`，8 列）：`id`(uuidv4) / `user_id`(`req.user?.id || null`) / `action` / `entity_type` / `entity_id` / `details`(`JSON.stringify`) / `ip_address`(`req.ip||null`) / `user_agent`。
  `details` = `{method, path, statusCode, success, body?}`(:110-116, 127-132)；`success = responseData.success ?? (statusCode<400)`(:131)；**`body` 仅在路径不含 `/password` 且不含 `/login` 时写入，且过 `sanitizeBody`**(:134-136)。
- 保留期 **90 天**：`AUDIT_LOG_RETENTION_DAYS = 90`(:51)；`cleanupAuditLogs()`(:53-70) 执行 `DELETE FROM activity_logs WHERE created_at < DATE_SUB(NOW(), INTERVAL ? DAY)`，返回 `affectedRows`，异常 `logger.error('审计日志清理失败')` 并返回 0(**不抛**)。
- `startAuditCleanupJob()`(:72-83)：算到**下一个 03:00**（`new Date(y,m,d+1,3,0,0)`，:74）→ `setTimeout` 首次执行，回调内部再 `setInterval(cleanupAuditLogs, 24h)`(:77-80)。⚠️ 内层 `setInterval` 句柄**未保存、未纳入 gracefulShutdown 清理**；`setTimeout/setInterval` 也不 unref。由 `index.ts` 的 `startServer`(:514 区段) 启动。

**⚠️ 高危发现（结构性，非猜测）**：`getEntityType(req.url)`(:91) 用的是 `req.url`。`auditLogger` 挂在 `app.use('/api/', ...)` 与 `app.use('/api/v1/', ...)`（`index.ts:329-330`），**Express 的 `use` 会剥离挂载前缀**，故两条路径下 `req.url` 都是 `/members/xxx`、`/login` 这类相对串，`ENTITY_MAP` 的键却是绝对 `/api/members`。⇒ **`startsWith` 恒 false，生产/开发下审计日志实际一条都不写**（v1 与弃用前缀都不写）。单测（`tests/middleware/auditLogger.test.ts`）直接伪造 `req.url='/api/members'` 绕过了这一点，因此是绿的。**修复：改用 `req.baseUrl + req.url` 或 `req.originalUrl`。**

### 9.2 请求日志三件套

| 组件 | 字段/格式 | 环境开关 | 证据 |
|:---|:---|:---|:---|
| `requestId` | `requestId/method/url/ip` + 响应头 `X-Request-ID` | 恒开 | `requestId.ts:15-27` |
| `morgan('combined')` | Apache combined | **非 test** | `index.ts:206-209` |
| `requestLogger` | `method/url/statusCode/responseTime('Nms')/ip/userAgent/contentLength/requestId`（+dev 下 `body`）；`>=400`→error 否则 info | 非 test | `requestLogger.ts:18-37` |
| Winston 本体 | `level = config.logging?.level \|\| 'info'`；`defaultMeta {service:'star-citizen-api'}`；Console（**生产 JSON / 其它彩色 printf**）；`config.logging?.file?.enabled` 时追加 2 个 DailyRotateFile：error 级 `logs/error-%DATE%.log`、`datePattern YYYY-MM-DD`、`maxSize 20m`、`maxFiles 30d`、zip；combined `logs/combined-%DATE%.log`、`20m`、`14d`、zip | — | `utils/logger.ts:24-63` |

`printf` 自定义格式：`ts [level]: message {json metadata}` + 换行 stack（:13-22）。**注意 winston 的 `errors({stack:true})` 只在 JSON 与 console 两种 format 里都配了**（:24-25）。

### 9.3 脱敏（`utils/sanitizeBody.ts`，63 行）

`SENSITIVE_FIELDS`(:9-20)：`password, token, secret, apikey, credential, ssn, creditcard, phone, authorization, cookie`。
匹配规则：`normalizeKey = key.toLowerCase().replace(/[_-]/g,'')`（:23-25）后 **`includes` 任一敏感词**（:32-35）→ 覆盖 `password/currentPassword/password_hash/newPassword`、`accessToken/auth_token`、`apiKey/api_key`、`creditCard` 等。
`sanitizeBody`(:42-61)：**递归**，数组逐元素、对象命中字段替换为 `'[REDACTED]'`、非对象原样返回。⚠️ 无循环引用保护（极深/自引用 body 会栈溢出或死循环）；`phone`/`ssn` 会被整值抹掉。

### 9.4 Prometheus 指标（`middleware/metrics.ts`，176 行，名字已核实）

| 指标 | 行 | Labels/说明 |
|:---|:---|:---|
| `http_request_duration_seconds` | :19 | Histogram：`method, route, status_code` |
| `http_requests_total` | :26 | Counter：同上 |
| `active_connections` | :32 | Gauge，`res.on('finish')` dec |
| `db_pool_total / db_pool_active / db_pool_idle / db_pool_waiting_requests / db_pool_connection_limit` | :38-58 | 由 `getPoolStatus()`（`pool.ts:218-256`）喂值 |

`GET /metrics` 受 `config.metrics.allowedIps = ['127.0.0.1','::1']` 限制（config:165-170，挂载 `index.ts:312`）。另有**非 Prometheus** 的自建监控栈（`/api/v1/monitor/*` + `monitorScheduler.start(5s tick)`，`index.ts:412-416`/`:529` 区段）。

### 9.5 `database/monitorStore.ts`（361 行）——两张 monitor 表的容错仓储

- `class MysqlAlertRepository implements AlertRepository`(:87)，构造入参 `MysqlAlertRepositoryDeps = {}`(:77-91，依赖注入 pool/query，便于测试替身)。
- 方法面：`create(alert)`(:96)、`update(alert)`(:123)、`findById(id) → AlertEvent|null`(:150)、`findActiveByRule(rule) → AlertEvent|null`(:160)、`list(filter={}) → AlertEvent[]`(:177)、`purgeResolvedBefore(timestampMs) → number`(:214)。
- **降级契约（类注释 :85 原文：读故障降级为 `null`/空数组，写故障降级为「静默 + 日志」）**：每个方法各自 `try/catch` 后 `logger.error(...)` 再 `return null` / `return []`（:118, 145, 154-156, 169-173, 204-206, 222）。⇒ **调用方（告警引擎、`/api/v1/monitor` 路由）永远拿不到异常，只拿到空结果**；排障时必须去翻日志，不能靠 HTTP 状态码判断 monitor 表是否可读。
- 时间归一：`toTimestamp(value: Date|string|null|undefined) → number|null`(:36-44)、`toUnixSeconds(ms)`(:47) —— 库里存 datetime、对外吐 unix/ms。
- 回报侧：`type ReportCategory = 'frontend_error'|'slow_page'|'api_failure'|'manual'`(:255)，`IssueReportInput`(:257-263，`requestId/browser/payload` 全可选) → `createReport(input) → IssueReport|null`(:291)；`browser`/`payload` 用 `JSON.stringify` 落 TEXT 列(:306-307)，返回体里再回填(:312-317)，失败 `return null`(:319-321)。`purgeReportsBefore(...)`(:237) 供保留期清理。
- 列形状：`monitor_alerts` 含 `ack_by`(:30) / `resolved_at`(:33) 可空；`monitor_reports` 含 `request_id`(:277) / `message`(:279) 可空。**RUM 上报（`POST /api/v1/rum`）与 analytics 写入这里。**

---

## 10. CRUD 范式（可直接照抄的骨架）

### 10.1 列表（`services/fleetService.ts:60-91`）

```
conditions/params 累加（每个 condition 自带 `?`）
→ 排序列过白名单 allowedSortColumns(:53-57)；方向 orderDir = order==='asc'?'ASC':'DESC'(:75)
→ paginatedQuery({ from:'ships', conditions, params, orderBy, orderDir, limit, offset })(:77-85)
→ 返回 { ships: result.rows, pagination: result.pagination }(:87-90)   // 键名按业务改，pagination 原样透传
```

JOIN + 别名的列表见 `services/applicationService.ts:46-72`（`select:'SELECT a.*, u.username as reviewer_name'`、`from:'applications a LEFT JOIN users u ON ...'`、条件带 `a.` 前缀、**不传 `countFrom`**，注释 :60-61 解释原因）。单条读：`queryOne('SELECT * FROM ships WHERE id=?')`(:94-96) 或带 JOIN 的多行 SQL（:77-85）。

### 10.2 创建（:99-110）

`uuidv4()` 生成 id → `INSERT` 显式列清单 → **在 SQL 里给默认值**（`callsign ?? null`、`category ?? 'combat'`、`status ?? 'available'`、`value ?? 0`，:106）→ 回读 `queryOne('SELECT * ... WHERE id=?')` 返回实体（**不返回手写对象**，保证 datetime/生成列与库一致）。

### 10.3 更新（:113-125）—— 两个范式并存，注意差异

```ts
return transaction<Ship>(async (conn) => {
  const { setClause, values } = buildUpdateSet(data, allowedColumns)
  if (!setClause) throw ApiError.badRequest('没有要更新的内容')
  const [result] = await conn.execute('UPDATE ships SET '+setClause+' WHERE id = ?', [...values, id])
  if (result.affectedRows === 0) throw ApiError.notFound('飞船不存在')     // TD-7：不前置 SELECT
  const [rows] = await conn.execute('SELECT * FROM ships WHERE id = ?', [id])
  return rows[0] as Ship
})
```
- **TD-7 约定**：404 判定用 `affectedRows`，**不做前置 `SELECT`**（省一次往返）。副作用：把字段更新成相同值时 MySQL `affectedRows = 0`（非 `changedRows`）→ **重复提交同值会误判 404**。这是既定取舍，别在事务里加 `SELECT ... FOR UPDATE` 绕过。
- 删除走的是**前置存在性检查**（`:128-132`，`queryOne` 后 `notFound`）——与 update 的策略不同，属现状。

### 10.4 聚合统计（:135-153）

三条独立 `query`（`GROUP BY category` / `GROUP BY status` / `COUNT+COALESCE(SUM(value),0)`），手工折成 `byCategory/byStatus` Record；`COALESCE` 防空表 `SUM` 返回 `null`。

### 10.5 其它 Service 一句话职责

| Service | 行数 | 职责与关键实现点 |
|:---|:---|:---|
| `memberService` | — | members CRUD；`buildUpdateSet` + 白名单（`memberService.ts:92-96` 区段）；import `ApiError`(`:12`) |
| `pilotService` / `projectService` | — | pilots / projects 同构 CRUD 范式 |
| `eventService` | — | events + `event_participants`（复合 PK，需**批量拉参与者避免 N+1**，故自拼 WHERE/COUNT 而**不用 `paginatedQuery`**） |
| `applicationService` | 186 | applications CRUD + 状态流转（`PUT /:id/status`，**不是 approve/reject**）；`getApplicationByEmail` 供申请人自助查进度(`:87-90`)；JOIN reviewer_name |
| `fleetService` | 153 | ships CRUD + `getFleetStats`（本文 §10 模板） |
| `activityLogService` | 122 | `getActivityLogs({action,userId,limit,offset})`（签名见 `routes/activityLogs.ts:46`）；带 LEFT JOIN users 的自实现分页(`:45-87`) |
| `statsService` | 46 | stats 表读 + `sort_order` 排序（前端首页数字） |
| `settingsService` | 33 | `settings` 表按 `` `key` `` VARCHAR(100) 主键读写 KV |
| `authService` | — | `registerUser/loginUser/getUserById/updateUserProfile/changePassword/refreshUserToken`（`routes/auth.ts:13-20` 的导入面即其公开 API），bcrypt 12 轮（config:138） |
| `adminService` | — | `verifyAdminPassword(userId, confirmPassword)`（`routes/admin.ts:13,31`）——二次确认唯一实现点 |
| `services/index.ts` | — | 聚合出口 |

---

## 11. 配置矩阵（`config/index.ts`，210 行）

| 项 | 值 | 行 |
|:---|:---|:---|
| dotenv 选择 | `NODE_ENV==='production' ? .env.production : .env.development` | :14-15 |
| `getJwtSecret` | 生产强制 ≥32 字符；`test` 回退 `'test-jwt-secret-key-not-for-production'` | :25-43 |
| `COOKIE_OPTIONS` | `httpOnly` + `secure`(生产) + `sameSite:'strict'` + `maxAge 7d` | :104-109 |
| `port` / `frontendUrl` | 3001 / `http://localhost:3000` | :116-117 |
| `jwt.expiresIn` | `'7d'` | :121 |
| `database` | 3306 · `star_citizen_promotion` · `connectionLimit 10` · timezone `+08:00` · utf8mb4 | :124-135 |
| `bcrypt.rounds` | 12 | :138 |
| `rateLimit` | `windowMs 900000` / `max 100` | :141-144 |
| WS | 3001（与 HTTP 同端口，`path:'/ws'`） | :146-148 |
| `metrics.allowedIps` | `['127.0.0.1','::1']` | :165-170 |
| `validateProductionConfig` | **模块加载即执行**；非 test 且无 `DB_PASSWORD` → **直接 throw** | :208 / :177-208 |

⚠️ 两处 config 与实际不一致：① `config.database.connectionLimit=10` 只用于**非生产池**与 `getPoolStatus` 兜底，生产池实取 20（`pool.ts:18-20`）；② `pgMigrate` 相关（`migrations/pg/`，`ivfflat` 余弦索引）见 project_memory.md 记载，**本轮未读码核实**。

---

## 12. WebSocket（`server/src/websocket.ts`，294 行）

- **同一 HTTP server 上 `path: '/ws'`**（:95，端口 3001 = `config.websocket.port`）；`startWebSocket` 由 `startServer` 调用（`index.ts` :502-529 区段），`gracefulShutdown` 第一步关 WS(:442-497)。
- 连接表：`clients = new Map<string, ClientInfo>()`(:26) + **反向表 `wsToClientId`**(:124, :148, :154)；`ClientInfo = {ws, userId, isAlive, connectedAt}`(:116-121) → **握手阶段不鉴权**，`userId` 初值 `null`(:118)。
- `clientId = Date.now().toString(36) + Math.random().toString(36).slice(2)`(:114)（**非 uuid**，日志里看到的 id 是这个形态）。
- **连接级速率限制（阈值已核实）**：`RATE_LIMIT_WINDOW = 60*1000`（1 分钟，:32）、`RATE_LIMIT_MAX = 10`（:33）；`connectionAttempts = Map<string, ConnectionAttempt>`(:31)；`checkRateLimit(ip)`(:40-58) 超窗口重置计数(:50)、`count >= 10` 拒绝(:56) → `ws.close(1008,'连接速率超限')` + `logger.warn`(:103-110)；`cleanupRateLimitRecords()`(:69-74) 每 5min(:100) 删 `firstAttempt` 超过 `2*WINDOW` 的条目。
- `getClientIp(req)`(:84-90) **优先取 `x-forwarded-for` 头**(:85) ⇒ 该限流键可被伪造头绕过（未配 `trust proxy`），反代部署后必须复核。
- **消息结构校验（已核实，§15-11 相应作废）**：`isValidMessage`(:210-225) 四条 —— 对象非 null / `typeof msg.type === 'string'` / `type ∈ ALLOWED_MESSAGE_TYPES`(:218) / **`msg.data` 存在时必须是对象非 null**(:221)。`handleMessage`(:227-241) 把 **`message.data` 整体传入 `handleAuth(clientId, message.data)`**(:233)，签名 `handleAuth(clientId: string, data?: { token?: string })`(:243) ⇒ 客户端载荷确定为 **`{type:'auth', data:{token}}`**。⚠️ `if (!client || !data?.token) return`(:245) 是**静默早退**：缺 token 时既无 `auth_error` 也无任何回帧（现状缺陷，客户端只能靠超时判断）。`default` 分支 `logger.debug`(:238-239) 实际不可达（白名单已在 `isValidMessage` 拦住）。
- WS **无 role 概念**：`auth` 成功只得到 `userId`(:257-258) ⇒ 不可据 WS 连接做权限判定。
- **连接首帧**：`{type:'connected', data:{clientId, timestamp}}`(:157-160) —— 客户端应先收到它，再发 `auth`。
- **协议层心跳**：`setInterval(..., 30000)`(:163-180)：每轮把 `client.isAlive` **先置 false 再 `ws.ping()`**(:177-178)，`ws.on('pong')` 置回 true(:126-128)；下一轮仍 false → `logger.info('WebSocket 心跳超时，断开连接')` + `ws.terminate()` + 双表删除(:170-176) ⇒ **无响应客户端最多存活 ~60s**。
- `wss.on('close')`(:182-191)：`clearInterval(heartbeat)` + `clearInterval(rateLimitCleanup)` + 逐个 `client.ws.close(1001,'服务器关闭')` + 三个 Map 全清 ⇒ **这是 gracefulShutdown 第一步（WS 先关）的实现落点**。
- 消息白名单：`ALLOWED_MESSAGE_TYPES = ['auth', 'ping']`(:199)。`ws.on('message')` → `JSON.parse` → 类型不在白名单发 `{type:'error',message:'消息类型不合法'}`(:132-135)；解析失败发 `{type:'error',message:'无效的消息格式'}`(:141)。**客户端只能发这两种**。
- `auth` 处理（:232-233 → :257）：`verifyToken(data.token)` 取 `userId` → 成功后 `client.userId = decoded.userId` 并回 `{type:'auth_success', data:{userId}}`(:258-262)；失败回 `{type:'auth_error', ...}`(:249-250, :265-267)。复用 `utils/jwt.verifyToken`(:10) ⇒ 与 HTTP 同密钥同 issuer，**无 WS 专用 token**。
- `ping` → 回 `{type:'pong', timestamp: ISO}`(:235-236)（**应用层**心跳，与上面 `ws.ping()`/`pong` 的**协议层**心跳是两套机制，互不影响）。
- 非法消息同时 `logger.warn('WebSocket 收到非法消息类型',{clientId, messageType})`(:134)，解析失败 `logger.warn('WebSocket 消息解析失败',{error,clientId})`(:140)。
- 断开/错误：`ws.on('close')` 与 `ws.on('error')` 都做 `clients.delete(clientId)` + `wsToClientId.delete(ws)`(:145-155)，保证两张表不会残留。
- 推送 API：`sendToUser(userId, message)`(:272-276，遍历匹配 `userId` 且 `readyState===OPEN`)、`broadcast(...)`(:282-284)。**已实现但业务侧无调用点** ⇒ 事件类型 `application_update` / `member_update` / `notification` 目前**只在文档里存在**，服务端从未发出（见 §14 与 `ARCHITECTURE.md:517-526` 的差异）。

---

## 13. 新增业务模块 checklist（照做即可，顺序即依赖）

1. **schema.ts**：按依赖顺序在 `TABLE_SCHEMAS` **数组尾部之前**插入 `CREATE TABLE IF NOT EXISTS`（被引用表必须在前面，`schema.ts:4` 起）。id 用 `VARCHAR(36)`。
2. **migrations/**：新增 `YYYYMMDDHHMMSS_create_xxx_table.js`（12 个存量文件命名基准 `20240101000001…`）；`up`/`down` 都要写；**pg 相关放 `migrations/pg/`**。存量库另需 `ALTER`（DBG-17）。
3. **service**：`services/xxxService.ts`，只 import `query/queryOne/transaction` + `paginatedQuery` + `buildUpdateSet` + `ApiError`；严格照 §10 骨架（列白名单、排序白名单、`affectedRows` 判 404、回读实体）。
4. **route**：`routes/xxx.ts`，中间件顺序固定 `rateLimit(inline，若 admin) → authenticate → requireAdmin → paginate(50,200)`；内联 `validate([...])`；`catch → next(error)`；响应 `{success:true, data, pagination}`。
5. **index.ts 挂载**：在 `:368-395` 的 13 路由清单里**同时**加 `/api/xxx` 与 `/api/v1/xxx`（含 Deprecation/Sunset/Link 头那套逻辑）；若在缓存白名单里，记得给 `cache.ts` 补 **两条**规则（`/api/xxx` 和 `/api/v1/xxx`，§8.3）。若需审计，把 `/api/xxx` 加进 `auditLogger.ts` 的 `ENTITY_MAP`。
6. **测试**：ESM 源码在 Jest 下靠 `moduleNameMapper` 解析带 `.js` 的相对导入；`NODE_ENV=test` 时 JWT 密钥自动回退，无需 env；`knexfile` 在 test 且未设 `DB_NAME` 时强制 `test_db`。**测试里伪造 `req.url='/api/xxx'` 会通过但掩盖 §9.1 的真实缺陷**。
7. **Swagger**（非生产暴露，`index.ts:315-317`）补端点定义。
8. 禁止跑构建/测试来完成本 checklist 的"验证"——先读码确认契约再动。

---

## 14. 易踩坑汇总

| # | 坑 | 处置 | 证据 |
|:---|:---|:---|:---|
| P1 | **DBG-16** `countFrom` 与表别名冲突：指定后 count 不带别名，`conditions` 里的 `a.` 前缀 → `Unknown column` | 多对一 JOIN **省略 `countFrom`**；只有一对多放大行数才用 | `paginatedQuery.ts:28-31,88-90`；正例 `applicationService.ts:60-61` |
| P2 | **DBG-17** Service 字段与 `schema.ts`/存量库三处漂移 | 改字段必须 `schema.ts` + 新 migration + `ALTER` 同步 | §6.2 双真源 |
| P3 | **TD-7** update 用 `affectedRows` 判 404、不前置 SELECT | 更新同值会误判 404；约定如此 | `fleetService.ts:119-120` |
| P4 | `execute()` 不支持 `LIMIT ?`/`OFFSET ?` | 顶层查询一律 `pool.query` | `pool.ts:80-83` |
| P5 | **`/api/v1/*` 不缓存**（规则/跳过/失效三处字面量都是 `/api/`） | 补规则或规范化路径 | `cache.ts:38-46,196,298` × `index.ts:221,227` |
| P6 | **审计日志实际不写**（`req.url` 被挂载前缀剥离，`ENTITY_MAP` 用绝对前缀） | 改 `req.baseUrl + req.url` / `originalUrl` | `auditLogger.ts:17-24,91` × `index.ts:329-330` |
| P7 | CodeQL 不认跨文件限流 | admin 路由**文件内 inline** `rateLimit` 且**先限流再认证** | `activityLogs.ts:15-40`；`rateLimiters.ts` 注释 |
| P8 | ESM：源码 `.ts` 但相对导入必须写 `.js`；Jest 靠 `moduleNameMapper` | 新文件照此写 | 全仓 import；`tsconfig` NodeNext |
| P9 | 测试环境 JWT 回退串 `'test-jwt-secret-key-not-for-production'`；生产强制 ≥32 字符 | 别把它带进生产 | `config:25-43` |
| P10 | **生产无 `DB_PASSWORD` 直接 throw**（模块加载即执行，import 就炸） | CI/容器必须显式注入 | `config:177-208`（`:208`） |
| P11 | `validate([])` 等于不校验；`buildUpdateSet` 空更新由调用方抛；`null` ≠ 不更新 | 传 `undefined` 表示"不改该字段" | `validator.ts:7-10`；`buildUpdateSet.ts:37-45` |
| P12 | seed 守卫表不一致（`init.ts` 判 `members`、`seed.ts` 判 `users`）；**两处都不建管理员账号** | 新环境需手工置 role | `init.ts:60-64`；`seed.ts:59-61` |
| P13 | `monitorStore` 异常全部内部吞成 `null`/`[]` | monitor 数据缺失必须查日志 | `monitorStore.ts:85,118,156,206,321` |
| P14 | `startAuditCleanupJob` 的内层 `setInterval` 句柄未纳入优雅关闭 | 长时间进程无碍；短生命周期需注意 | `auditLogger.ts:77-80` |
| P15 | `getPoolStatus` 反射 mysql2 私有字段，升级驱动可能全 0 | 指标异常先怀疑这里 | `pool.ts:235-247` |
| P16 | `normalizeParams` 只在 `query`/`queryWithTiming` 生效，事务 `conn.execute` 不过 | ISO 时间串在事务内需自行 `new Date()` | `pool.ts:62-70,162-173` |
| P17 | `setCacheRules`/`startCleanup`/`stopCleanup` **零调用点**：缓存 TTL 表写死、过期条目不主动清 | 需要可调 TTL 时先补装配点 | `cache.ts:117,135,150`（全仓 grep 仅定义） |
| P18 | WS 客户端只能发 `auth`/`ping`；`sendToUser`/`broadcast` 无业务调用点 ⇒ 文档里的 `application_update`/`member_update`/`notification` 服务端从未发出 | 要推送必须在业务 Service 里显式调 | `websocket.ts:199,272-284` |
| P19 | 种子用短主键 `m1/p1/pr1/s1`，但 schema 的 id 是 VARCHAR(36) uuid | 前端别按 uuid 正则校验 id | `init.ts:67,79,122,159` vs `schema.ts` |

---

## 15. 未能核实 / 存疑清单

1. `services/index.ts`、`memberService.ts`、`pilotService.ts`、`projectService.ts`、`eventService.ts`、`statsService.ts`、`settingsService.ts` 的**逐行实现**：只读了行数与 `applicationService.ts:1-90`、`fleetService.ts` 全文；§10.5 表里除二者外的描述部分依据既有文档，**行号引用未经本轮复核**。
2. ✅ 已补齐：`routes/applications.ts` 全部 6 个端点（`:24 GET /`、`:41 GET /:id`、`:67 GET /by-email/:email`、`:86 POST /`、`:111 PUT /:id/status`、`:131 DELETE /:id`）见 §4 表。**仍存疑**：events / fleet / members / pilots / projects / settings / stats 各路由的**写端点**（POST/PUT/DELETE）鉴权档位未逐条核实，只 grep 到列表处的 `paginate(50,200)`；这些文件的写端点若缺 `requireAdmin`，属未 discovered 风险，接手时逐一过一遍。`routes/ai.ts`、`routes/mcp.ts` 端点面未读。
3. ✅ 已补齐：WS `auth` 载荷确定为 `{type:'auth', data:{token}}`（`websocket.ts:233,243`），首帧为 `{type:'connected', data:{clientId, timestamp}}`（`:157-160`）。**仍存疑**：`auth_error` 两种分支的 `message` 文案（`:249-250` 与 `:265-267`）未逐字读；`ClientInfo.isAlive` 初值 true 导致首帧后 30s 内不会被心跳断开（推断，未验证）。
4. `monitorStore` 的**具体列清单与索引**、`purgeReportsBefore` 的保留期参数来源未读；`monitoring/collector.ts`、`alertEngine.ts`、`scheduler.ts` 本轮未读（仅引用既有行号）。
5. `migrations/pg/` 与 `ivfflat` 余弦索引：仅有 project_memory.md 记载，**未读 `pgMigrate` 脚本核实**。
6. ~~`setCacheRules`/`startCleanup` 调用点~~ **已核实为零调用点**（见 P17）。
7. ~~`TABLE_SCHEMAS` 是否全为 `CREATE TABLE IF NOT EXISTS`~~ **已核实：13 张表全部 `CREATE TABLE IF NOT EXISTS`**（`schema.ts:17,34,51,68,88,112,127,147,167,187,200,210,232`），配合 `seedInitialData` 的 members 计数守卫 ⇒ **`initDatabase()` 可重复执行，即 `/admin/reset-db` 只重建结构、不清库、不重灌种子**（存量数据保留，seed 因守卫跳过）。⚠️ 「reset-db」这个命名与实际语义不符。
8. `auditLogger` 实际不写库（P6）仍是**由 Express 挂载语义推导的结构性结论**，本轮未运行代码验证；修复前建议真机 `curl` 一次并查 `activity_logs`。
9. `config/index.ts:177-208` `validateProductionConfig` 的完整校验项清单（除 `DB_PASSWORD` 外还检查什么）未读全。
10. AI/MCP 装配（`index.ts:337-365`）与 `/api/v1/ai`、`/api/v1/mcp` 内部鉴权未展开，属 03 篇范围。
11. `websocket.ts:1-95` 与 `:200-270` 之间的 `isValidMessage`/`checkRateLimit`/`getClientIp` 具体阈值（每 IP 允许几次、窗口多久）未读到；`handleMessage` 的 `data` 解构层级未逐行确认（`{type:'auth', data:{token}}` 为高置信推断）。
12. `monitorStore.ts:1-95` 的 `AlertEvent`/`AlertFilter` 完整字段与 `list()` 的排序/上限未逐行读；两张 monitor 表的保留期参数由谁传入（`purgeReportsBefore`/`purgeResolvedBefore` 调用方在 `monitoring/` 内）未核实。
