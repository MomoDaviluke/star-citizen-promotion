# 02b 后端深度审计全文（独立视角，与 02 互为印证）

> 来源：深度审计子代理 fb759e43 全量只读勘察；交付于知识库建设会话（2026-10-20）。
> 交叉校验：lead 已抽验 20+ 锚点全部一致（WS 限流 10/min、analytics 8 事件白名单、cache DEFAULT_RULES、audit ENTITY_MAP、pool 生产 limit=20、requestTimeoutMs/embeddingDim 零消费、@openapi 0 注解、applicationService 24h 去重、eventService 手写分页 slice、escapeICS 转义序、toUnixSeconds、ON DUPLICATE KEY、adminLimiter/queryWithTiming/startCleanup 零调用点等）。
> 与 02 主文档关系：02（7598558f 版）§14 存疑清单中的多项（WS 阈值、monitorStore 细节等）在本文有完整答案；两版并读覆盖最全。
> 路径均相对仓库根。未修改任何文件，纯只读勘察。

## 0. 技术栈与工程基线

| 项 | 值 | 位置 |
|---|---|---|
| 包名/版本 | star-citizen-promotion-server@1.9.0 | server/package.json:2-3 |
| 模块类型 | "type": "module"（纯 ESM） | server/package.json:4 |
| Node | >=20.0.0 | server/package.json:94 |
| Express / express-rate-limit | ^4.21.2 / ^7.5.0 | server/package.json:50-51 |
| 驱动 | mysql2 ^3.12.0 + pg ^8.22.0 | :57-58 |
| Redis | ioredis ^6.0.0 | :54 |
| 指标/日志 | prom-client ^15.1.3 / winston ^3.19.0 + daily-rotate | :59,63-64 |
| TS 编译 | target ES2022、module/moduleResolution NodeNext、strict: true | server/tsconfig.json:3-9 |
| include/exclude | src/**/* ；exclude node_modules/dist/tests | :24-25 |

关键脚本（server/package.json:24-43）：build=tsc；start=node dist/index.js；dev=tsx watch src/index.ts；test=`node --import tsx --experimental-vm-modules node_modules/jest/bin/jest.js`；db:init=tsx src/database/migrate.ts；db:seed / db:migrate=knex migrate:latest；ai:ingest / ai:migrate。

## 1. index.ts 装配顺序（533 行）

`const app = express()`（:72）。中间件安装严格顺序：

| # | 中间件 | 行号 |
|---|---|---|
| 1 | helmet() | :77-92 |
| 2 | cors(corsOptions) | :132 |
| 3 | compression() | :137-144 |
| 4 | requestId | :173 |
| 5 | 内联监控埋点 res.on('finish')→collector.recordRequest | :181-194 |
| 6 | express.json({limit:'100kb'}) | :199 |
| 7 | express.urlencoded extended limit 100kb | :200 |
| 8 | cookieParser() | :201 |
| 9 | morgan('combined')+requestLogger（仅非 test） | :206-209 |
| 10 | metricsMiddleware | :214 |
| 11 | cacheMiddleware({skipAuthRoutes:true}) | :221 |
| 12 | cacheInvalidationMiddleware | :227 |
| 13 | apiLimiter on /api/ | :233 |
| 14 | authLimiter on /api/auth/login、/register | :238-239 |
| 15 | refreshLimiter on /api/auth/refresh | :245 |
| 16 | auditLogger on /api/ 与 /api/v1/ | :329-330 |
| 17 | 业务路由挂载 | :384-416 |
| 18 | notFoundHandler → errorHandler | :436-437 |

顺序即设计约束：限流在业务路由之前；errorHandler 必须最后；audit 猴补丁与 cache 猴补丁层次由安装顺序决定（cache :221 先包 res.json，audit :329 后包）。

**Helmet CSP**（:77-92）：defaultSrc 'self'；styleSrc 'self'+'unsafe-inline'；scriptSrc 'self'；imgSrc 'self' data: blob:；connectSrc 'self'+config.frontendUrl+ws:+wss:；fontSrc 'self'；objectSrc 'none'；mediaSrc 'self'；frameSrc 'none'；crossOriginEmbedderPolicy false。

**CORS**（:98-130）：credentials true；methods GET/POST/PUT/DELETE/PATCH/OPTIONS；headers Content-Type/Authorization/X-Requested-With。生产用 config.cors.allowedOrigins，**无 Origin 头的请求放行**（curl 直连场景）；开发白名单 [frontendUrl, localhost:3000, 127.0.0.1:3000]。

**compression**（:137-144）：level 6，threshold 1024，x-no-compression 头可跳过。

**健康三件套**（:249-310）：GET /health→{status:'ok'|'degraded',timestamp,uptime,checks{database,poolStatus}}（performHealthCheck=`SELECT 1`）；GET /health/live→{status:'ok'}；GET /health/ready→生产仅返回 status 不暴露 checks（防内部信息泄漏）。注释（:249-257）明确 memory 检查已移除——V8 heapUsed/heapTotal 比值不稳定致误报，就绪判定只看 DB。

**指标与文档**：GET /metrics（:312）；`if (config.nodeEnv !== 'production') setupSwagger(app)`（:315-317）——生产不挂 Swagger。

**双前缀挂载**（:324-395）：API_VERSION='v1'；routeMounts 13 项（auth/members/projects/applications/stats/pilots/fleet/events/settings/admin/rum/activity-logs/analytics，:368-382）；循环内先挂 `/api${path}` 并注入弃用头（:386-392：Deprecation: true；Sunset: now+90 天 UTC；Link `<frontendUrl/api/v1/path>; rel="successor-version"`），再挂 `/api/v1${path}`（:394）。v1 专属：/api/v1/ai（:400）、/api/v1/mcp（:406）、/api/v1/monitor（:412-416）。

**生产静态**（:419-431）：STATIC_FILES_PATH || ../../dist；`app.get('*')` SPA 回退跳过 /api 与 /health。

**监控栈构造**（:154-168）：MetricsCollector → MysqlAlertRepository → AlertEngine{repository, notifier: MONITOR_WEBHOOK_URL?WebhookNotifier{url,format}:undefined} → MonitorScheduler{collector, engine, purger:alertRepository, reportPurger:{purgeResolvedBefore:purgeReportsBefore}}。

**AI 栈构造**（:337-349）：getRegistry → Embedder(registry) → Retriever(embedder,pgQuery) → LlmService(registry,{get:cacheGet,set:cacheSet}) → RagService(retriever,llmService) → ProfileEngine → SessionStore(getRedisClient()) → RecruiterService(rag,session,profile)。

**MCP 栈构造**（:358-365）：createToolRegistry({getShips:getShips, getFleetStats, getEvents}) → McpServer(tools,{name:'stellar-nexus-mcp',version:'1.0.0'}) → McpClient(new InProcessTransport(mcpServer)) → McpAgentService({llm, mcpClient})。

**优雅关闭**（:442-497）：isShuttingDown 重入守卫；forceExit 30s→exit(1) 且 .unref()；顺序：server.close（停收新连接）→ closeWebSocket → monitorScheduler.stop → closePool → closePgPool → closeRedis → exit(0)；每步 try/catch 记 error 不阻断。

**启动序列**（:502-533）：await initDatabase() → app.listen(config.port) → startWebSocket(server) → startAuditCleanupJob() → monitorScheduler.start() → 注册 SIGTERM/SIGINT。`startServer()` 顶层调用（:531）；`export default app`（:533，supertest 入口）。

## 2. 配置层

**env 文件**（config/index.ts:11-15）：`join(__dirname,'../../', NODE_ENV==='production'?'.env.production':'.env.development')` = server/.env.*；根目录 .env 不被此处加载。NODE_ENV 默认 development（:17）。

**getJwtSecret**（:25-43）：生产 <32 字符 throw；非 test 未设 throw；test 未设 → 'test-jwt-secret-key-not-for-production'。

**validateProductionConfig**（:177-206，**模块加载即执行** :208）：非 test 无 JWT_SECRET→生产 throw / 其它 stderr 警告；非 test 无 DB_PASSWORD→**一律 throw**（本地 root 无密码起不来）；生产无 ALLOWED_ORIGINS 仅警告。

**COOKIE_OPTIONS**（:104-109）：httpOnly true；secure 仅生产；sameSite 'strict'；maxAge 7d。

**config 默认值**（:114-171）：PORT 3001 / FRONTEND_URL http://localhost:3000 / JWT_EXPIRES_IN 7d / DB localhost:3306 root '' star_citizen_promotion limit10 queueLimit0 timezone +08:00 utf8mb4 / BCRYPT 12 / RATE 900000-100 / WS_PORT 3001 / ALLOWED_ORIGINS [FRONTEND_URL] / LOG_LEVEL info / LOG_FILE_ENABLED 需字符串 'true' / METRICS 默认开、白名单 ['127.0.0.1','::1']。

**config/ai.ts（98 行）**：buildSlot(prefix)={type:'openai-compatible',baseURL:env[`${prefix}_BASE_URL`],apiKey:env[`${prefix}_API_KEY`],enabled:两者非空}（:45-49）；providers chat/embed/fallback/claude（:66-80，claude 手写不复用）；routing chat&chatStream={chat,[fallback,claude]}、embed={embed,[fallback]}（:81-85）；models chat 默认 deepseek-chat、chatStream LLM_CHAT_STREAM_MODEL→LLM_CHAT_MODEL、embedding LLM_EMBEDDING_MODEL→bge-m3、EMBEDDING_DIM 1024（:86-91）；pgVectorUrl 三级（:57-64，SEC-01/DBG-25 修复注释在案）；REDIS_URL redis://localhost:6379；LLM_CACHE_TTL 86400；LLM_REQUEST_TIMEOUT_MS 30000（:92-95）。**⚠️ requestTimeoutMs 与 embeddingDim、models.embedding 全仓零消费方（lead grep 复核）**。

**swagger.ts**（:11-47）：apis ['./src/routes/*.ts','./src/middleware/*.ts']；servers /api(v1)+/api(兼容)；bearerAuth securityScheme；挂 /api-docs 与 /api-docs.json。**现状：全仓 0 处 @openapi/@swagger 注解（lead 复核）→ 文档空壳 + 生产不挂载**。

## 3. middleware 逐文件

**auth.ts（133 行）**：token=`req.cookies?.auth_token || Bearer`（:31，**cookie 优先**）。authenticate（:30-71）：无 token→ApiError.unauthorized('缺少认证令牌')；jwt.verify→TokenExpiredError '认证令牌已过期'/其它 '无效的认证令牌'；**queryOne('SELECT id, role FROM users WHERE id = ?') 复核用户仍存在**（:53-56，防已删用户 token 续命；查库异常→internal('认证验证失败') :58-70）。optionalAuth（:78-104）：无 token 放行；有 token 查库**多取 email/username**（:91-94，供 applications 资源归属校验）；异常静默 next()。requireRole(...roles)（:111-127）：!req.user.id→unauthorized('请先登录')；role 不在表→forbidden('权限不足，无权访问此资源')；注释（:118）明确不重复查库。requireAdmin=requireRole('admin')（:133）。类型 AuthenticatedUser{id,role?,email?,username?}（:13-22）。

**rateLimiters.ts（70 行）**：apiLimiter=env 驱动（15min/100，:22-29）；authLimiter 15min/10（:35-42）；refreshLimiter 1h/60（:48-55）；adminLimiter 1min/30（:63-70）——**⚠️ adminLimiter 导出但全仓无调用点（lead grep 复核；activityLogs 是文件内 inline 复刻）**。全部 keyGenerator=req.ip、standardHeaders、legacyHeaders false。文件头注释（:10-11）：CodeQL 单文件检不到跨文件全局中间件→管理员路由须显式应用。

**validator.ts（22 行）**：validate(chains)：空链直接 next()；逐条 run→validationResult 非空→next(ApiError.badRequest('输入验证失败', errors.array()))。next 传递不 throw，由 errorHandler 序列化。

**errorHandler.ts（145 行）**：ApiError{statusCode,errors}，静态 badRequest400/unauthorized401('未授权访问')/forbidden403('禁止访问')/notFound404('资源未找到')/conflict409('资源冲突')/internal500('服务器内部错误')（:14-48，**无 unprocessableEntity**）。分支序（:53-134）：ApiError→ValidationError(400 '数据验证失败')→JsonWebTokenError(401)→TokenExpiredError(401)→ER_DUP_ENTRY(409 '数据约束冲突，记录已存在')→兜底 statusCode||status||500。响应形 {success:false,error:string,errors?,stack?(仅 dev 且 5xx),timestamp:ISO}。**生产 5xx 强制 message='服务器内部错误'**（:122-126）；日志侧生产不记 stack（:61-67）。notFoundHandler（:139-145）：404 `路由 ${method} ${url} 不存在`。

**cache.ts（320 行）**：DEFAULT_RULES（:38-46）7 条：/api/stats 60s、/api/fleet 30、/api/members 30、/api/pilots 30、/api/projects 30、/api/events 30、/api/settings 60，全 public:true。MemoryCache（:52-141）：maxEntries 1000（:57）；超限淘汰最旧 20%（:67-75）；deleteByPrefix（:86-95）；startCleanup(60s) 清 >10min 孤儿（:117-133）——**⚠️ startCleanup 无调用点（lead 复核）**。buildCacheKey=`GET:${req.path}:?排序查询串`（:166-175，参数排序防重）。ETag=md5(body)（:178-180）。cacheMiddleware({skipAuthRoutes=true})（:186-267）：非 GET next；跳过 /api/auth 与 /api/admin；命中→if-none-match 相等 **304**（:212-216）；否则 ETag/Cache-Control/**X-Cache: HIT**（:219-225）；未命中猴补丁 res.json/res.send 写入+**X-Cache: MISS**（:229-263）。失效（:273-304）：仅 POST/PUT/PATCH/DELETE，正则 `/^(\/api\/\w+)/` 取前缀删键。导出 clearAllCache（:309）/getCacheStats（:316）/memoryCache（:144）/setCacheRules（:150，**无调用点**）。**结构性缺陷（02 主文档/43a90ed5/7598558f 三方一致+lead 验字面量）**：规则全为 `/api/*` 字面量而实际流量走 `/api/v1/*`（顶层注册时 req.path 为完整路径）→ v1 缓存全落空；失效键 `GET:/api/v1` 同理永不对应 `GET:/api/members`；且前缀 startsWith 有误伤面（/api/stats 命中 /api/stat…）。修复基准应改 req.originalUrl 并补真实挂载链路测试（QUAL-23）。

**pagination.ts（45 行）**：paginate(defaultLimit=20,maxLimit=100)：page=max(1,parseInt||1)；limit=min(max(1,||default))；offset=(page-1)*limit；注入 req.pagination={page,limit,offset,skip,take}。**业务实际全用 paginate(50,200)**。

**requestId.ts（30 行）**：`req.headers['x-request-id'] || randomUUID()`（:11-13，**信任上游透传头**）；写 req.id + 响应头 X-Request-ID + logger.info('请求开始')（:15-28）。

**requestLogger.ts（45 行）**：猴补丁 res.end（:14-40），字段 {method,url,statusCode,responseTime,ip,userAgent,contentLength,requestId}；**仅 development 且有 body 时记 sanitizeBody(req.body)**（:29-31）；≥400 error 否则 info（:33-37）。

**auditLogger.ts（157 行）**：AUDITED_METHODS POST/PUT/PATCH/DELETE（:15）；ENTITY_MAP（:17-24）/api/members→member、/api/pilots→pilot、/api/projects→project、/api/applications→application、/api/auth→user、/api/stats→stat（**无 events/fleet/settings/admin 等——即便匹配修复后这些资源也不产审计**）。getAction（:26-35）：POST create/DELETE delete/PUT+PATCH 路径含 /password→password_change、/profile→profile_update、否则 update。getEntityId（:44-49）params.id 优先否则路径 UUID 正则。落库 INSERT INTO activity_logs (id,user_id,action,entity_type,entity_id,details,ip_address,user_agent)（:138-151）。敏感排除（:134-135）：url 含 /password 或 /login 不写 body；其余 sanitizeBody。保留 AUDIT_LOG_RETENTION_DAYS=90（:51）；startAuditCleanupJob（:72-83）次日 03:00 首跑、24h 周期。猴补丁 res.json + writeAuditLog .catch() 兜底（:97-105）审计失败不影响响应。**结构性缺陷（同 D-2）**：挂在 app.use('/api/'…) 与 ('/api/v1/'…) 内 Express 已剥前缀 → req.url 恒不匹配绝对键 ENTITY_MAP → 两前缀下均从不写库；单测手造 req.url 掩盖（QUAL-23）。

**metrics.ts（176 行）**：指标（:18-60）http_request_duration_seconds Histogram buckets [0.01,0.05,0.1,0.5,1,2,5] labels(method,route,status_code)、http_requests_total Counter、active_connections Gauge、db_pool_{total,active,idle,waiting}_connections+db_pool_connection_limit Gauge；+collectDefaultMetrics（:16）。metricsMiddleware（:119-136）inc→res.on('finish') observe→dec。metricsEndpoint（:144-174）生产双闸：!enabled→404、isIpAllowed 失败→403。isIpAllowed（:92-117）**支持精确+CIDR**（自实现 ipToLong/掩码）；getClientIp（:77-83）x-forwarded-for 首段→x-real-ip→req.ip→socket。

## 4. services 范式

**memberService.ts（115 行）标准骨架**：getMembers（:42-65）conditions+params→paginatedQuery({from:'members',conditions,params,orderBy:'created_at',orderDir:'DESC',limit,offset})→{members,pagination}。getMemberById（:70-72）queryOne。create（:77-87）uuidv4→INSERT→回读。update（:90-102）**transaction 内四步**：buildUpdateSet(data,allowedColumns=['name','role','intro','avatar','status'])→空 setClause 抛 400('没有要更新的内容')→conn.execute UPDATE→affectedRows===0 抛 404('成员不存在')→事务内回读 SELECT。delete（:107-115）前置 queryOne 不存在抛 404→DELETE（**与 update 判 404 策略并存，TD-7 半迁移**）。同构：projectService:42-114、pilotService:44-117（orderBy 'missions'）、fleetService:60-132。

**paginatedQuery.ts（:11-101）**：接口 {select='SELECT *',from,conditions,params,orderBy='created_at',orderDir,limit,offset,countFrom?}。实现：dataSql LIMIT ? OFFSET ?；countTable=countFrom??from；返回 {rows,pagination{total,limit,offset,hasMore:offset+rows.length<total}}。**DBG-16 完整机制**：from 带别名（'applications a LEFT JOIN users u...'）且 conditions 带 `a.` 时，若给 countFrom（无别名表名）→ COUNT SQL `FROM applications WHERE a.status=?` 报 Unknown column。**多对一 JOIN 省略 countFrom**（applicationService:55-66 现场注释即此）。**第二坑：orderBy 字符串直拼无工具层校验（:20 仅 JSDoc 要求）**——正确示范 fleetService:53-57 列名映射白名单 allowedSortColumns。

**buildUpdateSet.ts（:32-50）**：遍历 allowedColumns（非 data 键序→SET 列序确定可断言）；`data[col]!==undefined` 才入（**null 不跳，P11**）；空返回 {setClause:'',values:[]} 不抛，语义交调用方。

**三个差异服务**：applicationService submit（:114-138）**24h 邮箱去重** `WHERE email=? AND created_at > DATE_SUB(NOW(), INTERVAL 24 HOUR)`→冲突 409('您已提交过申请，请等待审核')（lead 复核 :119,124）；updateStatus 事务+reviewerId。eventService：**手写分页**（params.push(limit,offset) :71；count 用 params.slice(0,-2) :102——切片位数脆弱，坑 19）；批量参与者查询 IN 占位 map 防 N+1（:76-97）；generateICS+escapeICS（:234-240 转义序 **反斜杠→分号→逗号→换行**，lead 复核）。authService（218 行）：registerUser 事务内查重 email OR username（:38-45）、bcrypt.hash(config.bcrypt.saltRounds=12)（:47）、**role 硬编码 'member'（:52,62）**；loginUser 失败统一 '邮箱或密码错误' 防枚举（:83-89）；updateUserProfile 事务查重 username（:128-138）；changePassword 校验当前密码（:179-182）；refreshUserToken 查库确认再签（:196-217）。settingsService（33 行）：updateSettings 事务循环 `INSERT ... ON DUPLICATE KEY UPDATE`（:18-21，反引号 `key`/`value`）。statsService（46 行）：单 SQL 四子查询出 summary（:36-42）。activityLogService（122 行）：LEFT JOIN users 取 username（:66-73）；logActivity **await import('uuid') 动态导入**（:102）。adminService（26 行）：verifyAdminPassword 查 password_hash+bcrypt.compare（:19-26）。services/index.ts：re-export 8 个（不含 ai/stats/activityLog/admin）。

## 5. database 层

**pool.ts（283 行）**：connectionLimit=env DB_CONNECTION_LIMIT ?? (生产 20 / 其它 10)（:18-20，**与 config.database.connectionLimit=10 不同源——pool 优先 env，坑 6**）；maxIdleTime 300000、idleTimeout 60000、enableKeepAlive、keepAliveInitialDelay 10000。ISO_8601_PATTERN+normalizeParams（:56-70，lead 复核）：字符串命中 ISO 正则→new Date（STRICT_TRANS_TABLES 拒 'T' 分隔 datetime；service 层免处理）。**query 非 execute**（:80-83 注释：mysql2 预处理对 LIMIT ? OFFSET ? 报 'Incorrect arguments to mysqld_stmt_execute'；query 客户端转义仍参数化）。API：createPool:13/getPool:48(未初始化 throw)/query:78/queryOne:93/insert:104/update:115/remove:126(三个无调用点)/transaction:136-149(getConnection→begin→cb→commit；catch rollback rethrow；finally release)/queryWithTiming:162-194(slowThreshold 默认 500ms，慢查询 warn sql 截 300，**无调用点**)/testConnection:200/getPoolStatus:218-256(**反射 mysql2 私有 _allConnections/_freeConnections/_connectionQueue/_connectionLimit，升级易碎，坑 6 兜底用 config 值可能与真实不符**)/closePool:263。

**schema.ts（245 行）TABLE_SCHEMAS 13 表**（数组序=建表序，被引用表在前，:4 注释）：users:15（role ENUM('admin','member','guest') DEFAULT 'member' :22；username/email UNIQUE）/members:32（status ENUM active/inactive/retired）/projects:49（ENUM planning/active/completed/cancelled；progress INT/participants INT）/pilots:66（ENUM active/inactive/kia；INDEX idx_missions(missions DESC)）/applications:86（ENUM pending/approved/rejected；FK reviewed_by→users ON DELETE SET NULL）/stats:110/activity_logs:125（details JSON；FK user_id SET NULL）/ships:145（category ENUM combat/transport/explore/support；status ENUM available/borrowed/inMission/maintenance；value BIGINT）/events:165（ENUM upcoming/ongoing/completed/cancelled；FK creator_id SET NULL）/event_participants:185（**复合 PK(event_id,user_id)**+双 FK CASCADE）/settings:198（**`key` 保留词必须反引号**）/monitor_alerts:208（severity ENUM warn/critical；status ENUM active/acked/resolved；metric_value/threshold DECIMAL(12,4)；snapshot JSON；索引 (status,created_at)(rule,created_at)）/monitor_reports:230（category ENUM frontend_error/slow_page/api_failure/manual；browser/payload JSON）。全 InnoDB/utf8mb4/utf8mb4_unicode_ci/CREATE IF NOT EXISTS。被 init.ts:8,15-17 与 migrate.ts:9,45-47 共引（"单一来源"消除 ~200 行重复，schema.ts:3-4）——**但 knex migrations 是第二套并行定义（坑 9）**。

**init vs migrate vs seed**：init.ts initDatabase()（:175-187）=createPool→testConnection→createTables→seedInitialData，**不建库假定存在**；启动即跑（index.ts:503）；幂等判据 **members 非空**（:60-64）。migrate.ts（db:init）顶层 runMigration：**建库** CREATE DATABASE IF NOT EXISTS（:19-22）+TABLE_SCHEMAS 建表，**不跑 knex、不写 knex_migrations**。seed.ts（db:seed）判据 **users 非空**（:59-64）——与 init 不同表（坑 8：users 有数据而 members 空时 seed 全跳、init 会插）。种子内容两处一致：3 members（m1 Echo/m2 Nova/m3 Raven）+3 pilots（维穆/Orion/Vega）+3 projects（新人成长营/跨组织联合行动/赛事与展示）+3 stats（20+/每周 3 场/12+）；**均不建管理员**（TD-36）。

**knexfile.js（62 行）**：直读 env（注释 :4-5：CI 先 db:migrate 后 build，不能依赖编译产物）；test 且未设 DB_NAME→强制 database='test_db'（:28-30）；createDbConfig() 工厂每环境独立副本（:36-56，TD-11）；migrations './migrations' tableName knex_migrations loadExtensions ['.js']；pool min2 max10。**migrations/**：12 文件 20240101000001~12（users…monitor_tables；monitor 两表合一文件且带 down() :39-42）+ pg/ 子目录。**双轨风险**：init.ts CREATE IF NOT EXISTS 不记 knex_migrations → migrate:status 与实库可分叉；加表需 schema.ts+migration 两处同改（ENG-10）。

**monitorStore.ts（361 行）**：toUnixSeconds(ms)（:41-49 注释记 DBG-20 双重除 1000 史；INSERT 用 FROM_UNIXTIME(?) 不再二次除，:101,113-114 lead 复核）。MysqlAlertRepository implements AlertRepository，**deps 注入 {query,queryOne}**（:77-94）。降级契约（:82-86 注释+lead 复核）：create/update 失败 logger.error 吞（:118-120,145-147）；findById/findActiveByRule→null（:155-157,170-174）；list→[]（:205-207）；purgeResolvedBefore→-1（:222-225）。**调用方永远拿不到异常——monitor 数据缺失必须查日志**（08-29 AD 的代价）。findActiveByRule：`WHERE rule=? AND status IN ('active','acked') ORDER BY created_at DESC LIMIT 1`（:160-175）。list：limit=min(filter.limit??50,200)；**LIMIT/OFFSET 字符串插值**（:200，已 clamp 但风格不一致，坑 16）。createReport（:291-323）/listReports（:330-360）/purgeReportsBefore(timestampMs, deps?)（:237-253，独立函数+注入=DBG-21 规避形态）。

## 6. monitoring/

**collector.ts（363 行）**：常量（:85-91）BYTES_PER_MB/NS_PER_MS/US_PER_MS/DEFAULT_CAPACITY 300（×5s≈25min）/DEFAULT_INTERVAL_MS 5000/DEFAULT_WINDOW_MS 60000/REDIS_PING_TIMEOUT_MS 1000。RingBuffer 定长避免 shift O(n)（:97-120）。MetricSample 字段（:51-66）timestamp/cpuPercent/rssMb/heapUsedMb/heapTotalMb/externalMb/systemMemTotalMb/systemMemUsedPercent/rssPercent/eventLoop{mean,p95,max}/dbPool{...}/redis{up,latencyMs}/requests{...}。CPU=(deltaUs/US_PER_MS)/interval/cpuCount*100（:241-245）。**事件循环延迟用 monitorEventLoopDelay({resolution:10})（:158-164，libuv 独立线程——setTimeout 打点会被阻塞本身拉低测量值）**。finite() 非有限值归零（:147-149，NaN JSON→null 致前端图表空洞）。RequestStats（:313-326）count/errorRate5xx/p95LatencyMs/rpm。deps 构造**就地补全非浅拷贝**（:208-224，测试替换即生效的友好注入）。start/stop setInterval+timer.unref（:348-362）。

**alertEngine.ts（356 行）**：DEFAULT_RULES（:33-92）cpu_percent 70/90/2 点；rss_percent 70/85/2（:44-46 注释拒 heap：V8 常态 90%+ 误报，RSS 才是 OOM 真风险）；event_loop_p95_ms 100/300/**1 点**（:61 阻塞即放大，不等连续）；error_rate_5xx 0.05/0.15/1；db_pool_waiting 3/8/2；redis_down null/1/2。cooldown DEFAULT_COOLDOWN_MS=5min（:102）。evaluate（:198+）：streak 抑制毛刺（:220-222 streak<consecutivePoints continue）；findActiveByRule 无→openAlert+notify opened；有→withinCooldown ? hitAgain : resolve+open。冷却比较用 **sample.timestamp 非 Date.now()**（:230-236,306 注释防时钟不一致）。hitAgain（:291-314）hitCount+1；severity 只升不降（SEVERITY_RANK :103；升级 notify escalated）。未越阈 handleRecovered streak 归零+resolve（resolved notify）。extract 抛异常→warn+continue、value null/非有限→continue（:203-212，防单规则拖垮整轮误触自警）。MONITOR_THRESHOLDS 覆盖（:119-167）：JSON {rule:{warn,critical}}；pickThreshold 校验 number/isFinite/≥0 否则回退；非法 JSON 整体回退+warn（:150-153）；**consecutivePoints/extract 不可覆盖（:137-138）**。notifySafe .catch() 吞（:253-257）。ack(id,userId)：仅 active→acked 记 ackBy（:333-344）。

**alertRepository.ts（90 行）**：类型 AlertSeverity/AlertStatus/AlertEvent{id,rule,severity,metricValue,threshold,status,hitCount,message,snapshot{sample,recentErrors,triggeredAt},createdAt,updatedAt,resolvedAt,ackBy}（:10-50）+接口。**InMemoryAlertRepository（:56-89）**：findActiveByRule 含 active|acked（:74）；list limit??50 按 createdAt 倒序（:85-88）。

**scheduler.ts（267 行）**：常量（:13-18）interval 5000/snapshotErrors 10/selfAlertThreshold 3/告警保留 30d/reports 保留 90d/purge 最小间隔 1h。tick（:123-174）**内部吞全部异常**（注释：失败 tick 不能中断定时器/不能产生未处理 rejection）；成功清零 consecutiveFailures 并解除自警；≥3 进入自警。maybePurge（:181-218）：告警清理与回报清理**相互独立互不阻塞**；清理失败不触发自警。getHealth（:224-246）14 字段（running/startedAt/lastTickAt/lastSuccessAt/lastError/tickCount/failureCount/consecutiveFailures/selfAlert{active,since,message}/intervalMs/lastPurgeAt/lastPurgeCount/lastPurgeError/lastPurgeReportsCount/lastPurgeReportsError）。start（:248-260）**先立即跑一次 tick 再 setInterval**+unref。

**notifier.ts + webhookNotifier.ts**：Notifier{notify(alertNotification)}（:20-22）；NotificationEvent='opened'|'resolved'|'escalated'（:11）；NullNotifier 空实现（:28-32）。WebhookNotifier（:76-141）：timeout 3000/重试 1/同规则冷却 60000（:15-18）；format 'wecom'|'dingtalk'|'feishu'|'generic'，normalizeFormat 非法→generic（:31-36）；payload 四格式（:53-73）wecom{msgtype:markdown}/dingtalk{msgtype:markdown,title,text}/feishu{msg_type:text,content.text}/generic 结构化（event/severity/rule/metricValue/threshold/hitCount/message/alertId/occurredAt）；冷却期内直接 return 视为成功（:104-108）；AbortController+setTimeout 超时重试（:114-116）；**无 url 构造期 throw（:86-88）——监控栈唯一构造硬校验；空白字符串 URL 会 throw 阻断启动（index.ts 只在非空时 new，坑 17）**。

**routes/monitor.ts（300 行）**：常量（:26-33）VALID_STATUSES{active,acked,resolved}/VALID_SEVERITIES{warn,critical}/VALID_CATEGORIES{frontend_error,slow_page,api_failure,manual}/MAX_PAYLOAD_BYTES 64KB/MAX_MESSAGE_LENGTH 2000/DEFAULT_POINTS 60/MAX_POINTS 300。sampleEvenly 等距抽样保首尾（:40-50，注释 300→60 体积降 ~80%）。MonitorRouterDeps 注入接口（:59-69：collector/alertEngine/scheduler?/authenticate?/requireAdmin?/reportLimiter?/createReport?/listReports?）——DBG-21 规避的正解形态。端点：GET /metrics（:114-142 admin：最新采样+降采样历史+规则定义+活跃告警统计+requestStats+scheduler health）/GET /health（:149-167 自检 bufferSize/hasLatest/requestWindow/scheduler）/GET /alerts（:173-198 status|severity|rule|limit≤200|offset）/POST /alerts/:id/ack（:203-215）/POST /reports（:221-273 **匿名+限流 1min/10（draft-7 headers）**）/GET /reports（:280-295 requestId|limit|offset admin）。parseBody（:84-100）：**同时接受对象与字符串——sendBeacon 直传字符串时 Content-Type 强制 text/plain，express.text({limit:'128kb'}) 兜底（:223），否则回报静默丢失**。

## 7. routes/ 端点全表

（双前缀 = /api 带 Deprecation/Sunset/Link 头 + /api/v1；下略）

**auth.ts（160 行）**：POST /register 公开 validate(username 3-20 `/^[a-zA-Z0-9_\u4e00-\u9fa5]+$/`、email、password ≥8 且 `/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)/`) :24-56；POST /login email+password :43-67；GET /me authenticate :69-77；PUT /profile authenticate（username 3-20 可选、avatar isURL 可选）:79-94；PUT /password authenticate（currentPassword+newPassword ≥8 大小写数字）:96-114；POST /refresh 公开（cookie/Bearer 取旧 token 重签）:116-127；POST /logout authenticate+clearCookie('auth_token',COOKIE_OPTIONS) :129-132；POST /password-reset 与 /password-reset/:token **501 stub NOT_IMPLEMENTED**（:140-158，注释：完整实现需邮件服务+password_reset_tokens 表+token 过期校验）。三处成功均 res.cookie('auth_token', token, COOKIE_OPTIONS)（:51,62,122）。

**members（112）**：GET / 公开 paginate(50,200) :23-38；GET /:id :40-52；POST / authenticate+requireAdmin :54-73；PUT /:id :75-95；DELETE /:id :97-110。
**projects（108）**：同构；progress isInt 0-100、participants isInt≥0、status isIn 四枚举。
**pilots（111）**：同构；status isIn(active,inactive,kia)。
**fleet（130）**：GET /stats 公开 :24-31（**须先于 /:id**）；GET / category/status/sortBy/order :33-48；GET /:id :50-62；POST / auth+admin :75-88；**PATCH /:id** auth+admin :90-113（注意 fleet 用 PATCH 非 PUT）；DELETE /:id :115-128。shipBodyRules category/status isIn 枚举、value isInt≥0（:64-73）。
**events（202）**：GET /export ICS 批量（默认近 90 天、limit 100、超限 X-Export-Limit/X-Export-Note 头）:26-61（**静态先于 /:id**）；GET / startDate/endDate/status/creatorId :63-80；GET /:id/ics :82-98；GET /:id :100-112；POST / auth+admin creatorId=req.user!.id :114-134；PATCH /:id auth+admin :136-157；DELETE /:id auth+admin :159-172；POST /:id/join 与 /:id/leave **authenticate 即可（登录用户）** :174-200。
**applications（146）**：GET / authenticate+requireAdmin+paginate :24-39；GET /:id **optionalAuth+资源归属**（非 admin 且 email≠本人→401/403 双层，:50-53——依赖 optionalAuth 多取的 email）:41-60；GET /by-email/:email 公开，**未找到返回 {success:true,data:null} 非 404** :67-84；POST / optionalAuth 匿名可提交，返回精简 {id,status,createdAt} :86-109；PUT /:id/status auth+admin reviewerId :111-129（**实为 /status，非文档旧述的 /approve /reject**）；DELETE /:id auth+admin :131-144。
**stats（33）**：GET / 公开 {stats,summary{activeMembers,activeProjects,activePilots,totalMissions}} :12-31。
**settings（39）**：GET / 公开 :15-22；PUT / auth+admin body().isObject() :24-37。
**admin（83）**：POST /reset-db auth+admin+**confirmPassword 二次验证**（verifyAdminPassword，失败 403('确认密码错误，操作被拒绝')+logger.warn；成功 logger.warn('[SECURITY]...')）:23-44——**语义名不符实：实际调 initDatabase()，只幂等建表+按 members 判据灌种子，不清库不重灌不跑 knex**；POST /clear-cache 同二次验证 :46-67；GET /cache-stats admin :69-81。
**activity-logs（59）**：GET / **adminRateLimiter→authenticate→requireAdmin（限流在认证前）** :35-57；inline 定义 1min/30（:20-27，注释 :32-33：CodeQL 要求 rateLimit 先于 authenticate + 跨文件检不到）——与 rateLimiters.adminLimiter 重复定义，改动两处同步（坑 18）。
**rum（108）**：POST / 公开 :70-106；白名单 LCP/CLS/INP/FCP/TTFB/FID（:17-24）+ value 有限数字；logger.info 落日志即止（**不入库不进 Prometheus，坑 20**）；返回 **204**。
**analytics（116）**：POST / 公开 :72-114；8 事件白名单 page_view/login_success/application_form_start/application_submit_success/application_submit_fail/recruiter_chat_turn/recruiter_profile_prefill/external_link_click（:17-26，lead 复核）；normalizeEvents 单条或数组；properties 须对象；204。
**ai.ts（251，仅 v1）**：GET /ai/health 公开 {status,providers,models} :55-63；POST /ai/retrieve {question 必填 string|history|sourceType?} :69-88（GUILD_NAME env）；POST /ai/recruiter/session :94-106；POST /ai/recruiter/chat **recruiterLimiter inline 1min/10（SEC-12）** :112-161（message>500→400 '消息过长(最多 500 字)'；SSE 头 :133-136 text/event-stream/no-cache/keep-alive/**X-Accel-Buffering:no 防 nginx 缓冲**；未注入→503 '招募官服务未启用'）；GET /ai/recruiter/suggest?sessionId :167-186；POST /ai/agent/chat **agentLimiter inline 1min/6** :194-248（history 白名单 role∈{user,assistant}+slice(-12)+字段重建 :210-221；未注入→503）。坑 15：:140,148 `deps.recruiterService['sessionStore']` 方括号绕过 TS 私有。
**mcp.ts（86，仅 v1）**：GET /mcp 端点发现 {server:'stellar-nexus-mcp',transport:'http-json-rpc',usage} :38-44；POST /mcp **mcpLimiter inline 1min/30** :50-83——body 非对象/数组（含批量 Array.isArray 显式拒）→**HTTP 400+error**；正常→HTTP 200（协议错在 body）；异常 HTTP 500+-32603。

**权限档位汇总**：完全公开=各资源 GET+POST rum/analytics+applications 提交/by-email+auth register/login/refresh+ai/*+mcp/*+monitor/reports(限流)；authenticate=me/profile/password/logout/events join-leave；authenticate+requireAdmin=全部写操作+applications 列表+admin/*+activity-logs+monitor/*；二次密码=admin reset-db/clear-cache；资源归属=applications/:id（本人或 admin）。

## 8. 认证授权全链路

**utils/jwt.ts（29 行）**：TokenPayload={userId}（**不含 role**）；generateToken jwt.sign(...,{issuer:'star-citizen-api',expiresIn:config.jwt.expiresIn})；verifyToken 固定 issuer 校验；decodeToken；文件头注释：所有 JWT 操作必须过此模块。

**token 三通道**：① httpOnly cookie 'auth_token'（auth 路由三处签发；COOKIE_OPTIONS 7d/strict/secure 生产）② Authorization Bearer（auth.ts:31 次优先级）③ WS 消息 {type:'auth',data:{token}}（websocket.ts:243-270 verifyToken 后绑 client.userId）。

**角色模型**：DB ENUM admin/member/guest（schema.ts:22）；注册硬编码 member（authService:52,62）；**无任何端点可提权为 admin——只能直接改库**（TD-36）；文档旧述 officer 角色代码不存在。requireRole includes 判定（auth.ts:120）；requireAdmin=requireRole('admin')（:133）。

**双层守卫惯用法**：`router.post('/', authenticate, requireAdmin, validate([...]), handler)`（members.ts:54-58 等）。authenticate 异步查库注入 {id,role}；requireAdmin 纯内存。activity-logs 变体=限流→认证→鉴权。**注意 req.user 字段面差异：authenticate 只注 id/role（auth.ts:52-58,63），optionalAuth 才带 email/username（:97）——applications/:id 归属判定依赖此差异，照抄到 authenticate 端点会拿到 undefined**（7598558f 发现 #11 与此互证）。

## 9. 日志与可观测性

**utils/logger.ts（65 行）**：Console transport 生产 json 其它 colorize console（:28-30）；文件 transport 仅 config.logging.file.enabled（:33）：error=DailyRotate maxSize 20m/maxFiles 30d/zipped（:36-45）、combined=20m/14d（:47-56）；defaultMeta service:'star-citizen-api'（:61）；level env 默认 info（:60）。

**utils/sanitizeBody.ts（63 行）**：SENSITIVE_FIELDS 10 词 password/token/secret/apikey/credential/ssn/creditcard/phone/authorization/cookie（:9-21）；normalizeKey=lower+去 `[_-]`；**includes 子串匹配**（currentPassword→currentpassword 含 password 命中，:23-35）；sanitizeBody 递归对象/数组，命中→'[REDACTED]'（:42-62；**无循环引用保护，P18**）。消费：requestLogger（仅 dev）+auditLogger（+路径含 /password|/login 整体不写 body）。

**指标三层分工**：prom-client→/metrics 拉取式（生产 IP 白名单）；collector 环形缓冲→/api/v1/monitor/metrics（**不落库**）；告警→monitor_alerts 表；前端回报→monitor_reports；审计→activity_logs（90d）；RUM/analytics→**仅日志**（需外部日志聚合才可分析）。

## 10. 后端测试

tests/ 镜像 src 结构，64 个 .test.ts 全在 tests/（tsconfig exclude tests→不入 build）。jest.config.js：见 02 主文档引用；要点 preset ts-jest/presets/default-esm + extensionsToTreatAsEsm ['.ts'] + useESM + **diagnostics:false**（测试环境类型检查比构建宽松，04 主文档亦载）+ tsconfig 覆盖（strict:false/noImplicitAny:false/module esnext/moduleResolution bundler）+ coverageProvider v8（兼容 ESM）+ collectCoverageFrom 排除 index.ts + moduleNameMapper .js→原路径（NodeNext 源码带 .js 后缀导入磁盘 .ts 的反解）。

**写法 A（unstable_mockModule+await import）**：`jest.unstable_mockModule('../../src/database/pool.ts',()=>({query,queryOne,transaction:(cb)=>cb({execute:jest.fn()})}))` 必须**先于** `await import`（tests/services/memberService.test.ts:5-20）；路由测试另 mock auth.js+config/index.js，自建 express+supertest（members.test.ts:16-59）。
**写法 B（deps 注入，DBG-21 规避正解）**：createMonitorRouter 注入替身 authenticate/requireAdmin/reportLimiter/createReport/listReports（monitor.test.ts:70+）。

命令：npm test（含 tsx+vm-modules 前缀）；--coverage 跑门禁 60/70/60/60。CI 用 Node 20 免疫 DBG-24；本地 Node≥25 跑**前端**需 NODE_OPTIONS=--localstorage-file（QUAL-24 全绿声明绑版本）。

## 11. WebSocket（websocket.ts 294 行）

startWebSocket(server)（:92）：new WebSocketServer({server, path:'/ws', maxPayload 100KB})（:93-97，挂主端口，3003 死配置为历史决策）。连接限流每 IP 1min/10（RATE_LIMIT_WINDOW 60000/RATE_LIMIT_MAX 10，:32-33；checkRateLimit :40-63；超限 close(1008,'连接速率超限')；5min 清理记录 :69-100；**key 取 x-forwarded-for 可伪造，:85 现状**）。双 Map clients+wsToClientId O(1) 反查（:26-28）。心跳 30s ws.ping/isAlive 假→terminate（:163-180）。入站白名单 ALLOWED_MESSAGE_TYPES=['auth','ping']（:199）+isValidMessage（:210-225）。handleAuth：token string→verifyToken→绑 userId→回 auth_success/auth_error（:243-270）。sendToUser/broadcast 已实现但**业务侧零调用→文档所列 application_update/member_update/notification 服务端从未发出**（坑，02 主文档/本文一致）。closeWebSocket（:289）清心跳+清理定时器。

## 12. 反模式/坑速查（24 条，编号承接主文档 §13 不重复列同项）

1-2. cache/audit 的 v1 前缀结构性失效（§3 已展开；修复基准 req.originalUrl+真实链路测试）。
3. orderBy 无白名单→自映射（§4）。
4. cache 规则前缀 startsWith 误伤面（/api/stats 命中 /api/stat…）。
5. 失效正则只截到 /api/v1（§3）。
6. connectionLimit config(10) vs pool(env/生产 20) 不同源+getPoolStatus 反射私有字段。
7. query/execute 选择：LIMIT 必须 query；事务 conn.execute 不带 LIMIT 才安全；normalizeParams 只走 query 路径。
8. init/seed 幂等判据不同表（members vs users）。
9. DDL 双轨 schema.ts×migrations+init 不写 knex_migrations。
10. settings 的 key/value 保留词必须反引号。
11. 生产只隐藏 5xx message；4xx 原样透出。
12. Swagger 0 注解+生产不挂=空壳。
13. 注册硬编码 member、无提权 API——admin 靠改库（运维文档需固化 SQL 流程）。
14. password-reset 两 stub 501。
15. ai.ts 方括号访问 private。
16. monitorStore LIMIT 字符串插值。
17. Webhook 空白 URL throw 阻断启动（MONITOR_WEBHOOK_URL 设为空格也会炸）。
18. activityLogs inline 限流与 adminLimiter 双定义需同步。
19. eventService count params.slice(0,-2) 脆弱。
20. RUM/analytics 仅日志不入库。
21. pgPool 模块加载即建池——连接配置错误首次 query 才暴露。
22. dotenv 时序：静态 import 提升到 dotenv.config 前→脚本必须 await import（DBG-25）。
23. authenticate 每请求 +1 查询（防删号续命的代价）。
24. cache/audit 猴补丁 res.json 叠加层次依赖 index 安装顺序。

## 13. 新增业务模块 checklist（9 步）

①schema.ts TABLE_SCHEMAS 追加（id VARCHAR(36) PK/InnoDB utf8mb4_unicode_ci/IF NOT EXISTS/**被引用表在前**）→②migrations 新文件 `<14 位时间戳>_create_<表>_table.js` 含 down()，与 ① 手工同步→③ db:migrate+status 验证→④service（transaction+buildUpdateSet 四步+paginatedQuery（JOIN 别名勿给 countFrom）+ApiError 语义）→（可选 services/index re-export）→⑤route（try/catch→next(error)；写操作 authenticate+requireAdmin；paginate(50,200)；**静态子路径先于 /:id**；返回 {success,data,pagination}）→⑥index.ts imports+routeMounts 追加（双前缀自动）→（可选 cache DEFAULT_RULES / audit ENTITY_MAP 追加，注意 §12 坑 1-4）→⑦tests（unstable_mockModule 或 deps 注入；列表/404/400/401/403 最低集）→（可选 @openapi 注解）→⑧typecheck+lint+test+build 全绿→⑨curl 冒烟+db 确认。

## 14. 关键常量速查

端口 3001/3001(WS)｜JWT 7d/生产≥32/cookie 7d httpOnly strict｜bcrypt 12｜DB limit config10/pool 生产 20、timezone +08:00｜限流 api 15min-100、auth 15min-10、refresh 1h-60、admin 1min-30(无引用)、activityLogs inline 1min-30、recruiter 1min-10、agent 1min-6、mcp 1min-30、reports 1min-10、WS 连接 1min-10｜body 100kb｜压缩 6/1024｜缓存 1000 条/淘汰 20%/cleanup 60s(未启动)/孤儿 10min｜分页 20-100 默认（业务 50-200）｜审计 90d 每日 03:00｜监控 ring300/5s/窗口 60s/redis ping 1s/冷却 5min/自警 3/保留 30-90d/purge 1h/降采样 60-300/payload 64KB/message 2000｜webhook 3s/1 重试/60s 冷却｜日志 error20m-30d/combined20m-14d｜优雅关闭 30s｜Sunset 90d｜AI dim1024/cache86400/timeout30000(死)/会话 86400-12 条/Agent 3 轮-300tok-回填 2000-预览 500｜WS maxPayload 100KB/心跳 30s｜pg max10-idle30s-conn5s。

—— 以上为 fb759e43 审计全文；与 02 主文档冲突处以行号回代码复核为准（lead 已完成 20+ 锚点双向一致）。
