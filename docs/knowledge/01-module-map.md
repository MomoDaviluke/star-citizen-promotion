# 知识库 01 · 模块地图与文件索引

> 生成：2026-10-20 ｜ 基线 v1.9.0 ｜ 用途：按"我要改什么→该动哪些文件"快速定位，行号均经实测核验。

## 1. 后端 server/（Express 4 + TS，ESM）

### 1.1 入口与装配
| 文件 | 职责 | 关键锚点 |
|:--|:--|:--|
| `server/src/index.ts`(533) | 全部装配：中间件链→监控→AI→MCP→双前缀路由→优雅关闭 | :77 helmet CSP / :154-168 监控四件套 / :199 body 100kb / :221 cache(⚠️D-1) / :233-245 限流 / :279-310 三级健康 / :329 audit(⚠️D-2) / :337-349 AI 装配 / :358-365 MCP 装配 / :368-395 双挂载+Deprecation / :400-416 ai/mcp/monitor 挂载 / :442-497 gracefulShutdown(30s) / :502-529 startServer(5s 调度) |
| `server/src/config/index.ts`(210) | env 加载与校验 | :14-15 .env 按 NODE_ENV / :25-43 JWT≥32 / :104-109 COOKIE_OPTIONS / :114-171 config 全默认值 / :177-208 validateProductionConfig(模块加载即执行) |
| `server/src/config/ai.ts` | AI-SLOT 槽位制 | buildSlot 前缀 LLM_CHAT/LLM_EMBED/LLM_FALLBACK / routing 降级链 / embeddingDim 1024 / pgVectorUrl 三级回退(SEC-01 修复) / cacheTtl 86400 / requestTimeoutMs 30000 |
| `server/src/config/swagger.ts` | Swagger 定义，仅非生产挂载（index.ts:315） | — |

### 1.2 中间件 `server/src/middleware/`
| 文件 | 职责 | 锚点 |
|:--|:--|:--|
| auth.ts | JWT 验证：cookie `auth_token` 优先→Bearer；verify 后回查 users 表 | :27 取值 / :52-58 用户复核；提供 authenticate/optionalAuth/requireRole/requireAdmin |
| errorHandler.ts | ApiError 类 + notFoundHandler + 统一错误映射（JWT/ER_DUP_ENTRY） | 响应 {success:false,...}；错误字段 message vs error 文档有出入(02 §13.5) |
| rateLimiters.ts | 四档限流 | :22 api 15min/100 / :35 auth 15min/10 / :48 refresh 1h/60 / :63 admin 1min/30(⚠️无调用点 D-3) |
| cache.ts | TTL 内存缓存+ETag+写失效 | :38-46 规则(⚠️v1 路径永不命中 D-1) / :196 skipAuthRoutes / :298 失效正则 |
| pagination.ts | `paginate(defaultLimit,maxLimit)`；路由惯用 paginate(50,200) | 见各 routes |
| validator.ts | express-validator 规则集（register/login/ship/event…） | 集中定义处 |
| requestId.ts / requestLogger.ts | 请求关联 id（uuid）/ winston 结构化访问日志 | 全链路串联 |
| auditLogger.ts | 写操作审计 | :17-24 ENTITY_MAP(⚠️D-2) / :91 getEntityType / startAuditCleanupJob |
| metrics.ts | Prometheus | :19-58 8 个指标名；IP 白名单生产默认 127.0.0.1/::1 |

### 1.3 路由 `server/src/routes/`（全部双前缀 /api + /api/v1，除 ai/mcp/monitor 仅 v1）
| 文件 | 资源 | 要点 |
|:--|:--|:--|
| auth.ts | /auth | register(:48) login(:58) me(:69) PUT×2(:79,:96) refresh(:116) logout(:129) password-reset 占位(:140,:152) |
| members.ts / pilots.ts / projects.ts / fleet.ts / events.ts | CRUD | 列表均 `paginate(50,200)`；写操作 authenticate+requireAdmin(或 requireRole) |
| applications.ts | 申请 | GET 列表 :24 `authenticate+requireAdmin+paginate(50,200)`；公开 POST(:86)；状态 PUT(:111) 实为 `/status` 非 approve/reject(02 §13.5)；applications.note 列即 DBG-17 教训 |
| admin.ts | 管理 | reset-db/clear-cache 等；POST confirmPassword 二次验证 |
| stats.ts / settings.ts | 统计/站点设置 | GET / + PUT（settings 管理员） |
| ai.ts | AI | GET /health(:55) /retrieve(:69) /recruiter/session(:94) /recruiter/chat(:112,10/min) /recruiter/suggest(:167) /agent/chat(:194,6/min) |
| mcp.ts | MCP | GET /(:38) 信息端点；POST /(:50,30/min) JSON-RPC 分发 |
| monitor.ts | 监控 | 全端点 authGuard+adminGuard：metrics(:114)/health(:149)/alerts(:173)/ack(:203)/reports POST(:221,10/min)+GET(:280) |
| rum.ts / analytics.ts / activityLogs.ts | 前端回报 | POST /（匿名可写）。⚠️ **rum.ts/analytics.ts 文件内 0 处 rateLimit**（2026-10-20 复核修正）——仅继承全局 apiLimiter（`app.use('/api/',…)` 同样覆盖 /api/v1，15min/100/IP）+ express.json 100kb 上限 + 事件/指标白名单校验；monitor reports 才有 inline 1min/10+64KB payload；activityLogs inline 1min/30 |

### 1.4 服务层 `server/src/services/`
| 文件 | 职责 |
|:--|:--|
| authService.ts | 注册/登录（bcrypt 12）/刷新（token 签发 {userId}，issuer star-citizen-api，jwt.ts:14-19） |
| memberService / pilotService / projectService / fleetService / eventService / applicationService / settingsService / statsService / adminService / activityLogService | 业务+SQL；CRUD 范式=参数化查询+paginatedQuery+buildUpdateSet；update 用 affectedRows 判 404（TD-7） |
| index.ts | 服务聚合导出 |
| `ai/` 子树 | llmService(缓存+降级) / ragService(query) / recruiterService(initSession/chat/getSuggestions) / mcpAgentService(ReAct) / profileEngine(extract 规则合并) / sessionStore(Redis 24h) / redisClient(cacheGet/Set，⚠️maxRetriesPerRequest 连挂死 Redis 16s，DBG-18) / pgPool(模块加载即建 Pool，SEC-01 修复史) |
| `ai/providers/` | types(接口) / openaiCompatible(chat/chatStream/embed) / anthropic(仅聊天) / index(getRegistry+routeWithFallback) |
| `ai/rag/` | embedder / ingester(幂等先删后插) / retriever(pgvector topK+相似度) / promptBuilder(模板+$ 转义) |

### 1.5 数据层 `server/src/database/` + `server/migrations/`
| 文件 | 职责 | 锚点 |
|:--|:--|:--|
| pool.ts | mysql2 连接池；query/queryOne/queryWithTiming(500ms 慢查询,无调用点)/insert/update/remove(未接线)/transaction/getPoolStatus(依赖 mysql2 私有字段,易碎)/closePool | :18-20 上限 prod20 其余10 / :56-70 ISO 日期归一 / :80-83 query 非 execute 原因(LIMIT ?) |
| schema.ts(244) | **13 表单一 DDL 真源** | users:17 members:34 projects:51 pilots:68 applications:88 stats:112 activity_logs:127 ships:147 events:167 event_participants:187 settings:200 monitor_alerts:210 monitor_reports:232；主键：**11 表 id VARCHAR(36)**，settings 主键 `` `key` `` VARCHAR(100)、event_participants 复合 PK(event_id,user_id)；users.role ENUM admin/member/guest:22 |
| init.ts | **运行时建表+种子**（启动 initDatabase() 与 admin/reset-db 走这里，**不是 db:init 脚本**——db:init=migrate.ts）；幂等判据 members 非空 :60-64(⚠️D-6) | |
| seed.ts | `db:seed` 独立脚本；判据 users 非空 :59-63(⚠️D-6) | |
| migrate.ts | **`db:init` 入口=唯一建库处**（CREATE DATABASE IF NOT EXISTS + TABLE_SCHEMAS 建表，不跑 knex、console 输出、失败 exit(1)） | |
| knexfile.js | knex 配置；test 未设 DB_NAME→test_db :27-30；工厂函数防污染(TD-11)；pool min2 max10 | |
| monitorStore.ts | MysqlAlertRepository+purgeReportsBefore（读写容错降级，deps 注入测试，DBG-21 惯例） | |
| paginatedQuery.ts / buildUpdateSet.ts | 分页 SQL 构造（⚠️countFrom 与别名冲突 DBG-16）/ 安全 SET 构造 | |
| `server/migrations/*.js` | 12 个与 schema.ts 同步的迁移（20240101000001~12）+ `pg/` pgvector 迁移 | |

### 1.6 监控 `server/src/monitoring/`
| 文件 | 职责 | 锚点 |
|:--|:--|:--|
| collector.ts | MetricsCollector：CPU/RSS/事件循环/DB池/Redis/5xx 滑动窗口+环形缓冲 300 点 | recordRequest(index.ts:181-194 调用) |
| alertEngine.ts | DEFAULT_RULES(:33-92)：cpu 70/90、rss 70/85、el_p95 100/300、err5xx .05/.15、db_wait 3/8、redis_down；冷却去重+升级+MONITOR_THRESHOLDS 覆盖(:136-151) | heap→rss 决策 ENG-06/AD |
| alertRepository.ts | 告警读写（容错降级） | |
| notifier.ts / webhookNotifier.ts | Notifier/NullNotifier 接口；60s 冷却+重试1；企微/钉钉/飞书格式 | |
| scheduler.ts | 5s tick+自警(连续失败≥3)+每小时清理(告警30天/reports90天) | :13-18 |

### 1.7 MCP `server/src/mcp/`
| 文件 | 职责 | 锚点 |
|:--|:--|:--|
| types.ts | JSON-RPC/MCP 类型+协议版本 2024-11-05+错误码 | toolErrorResult/textResult |
| tools.ts | createToolRegistry(deps)：3 工具+clampLimit | 生产绑 fleetService/eventService，测试 stub 免 MySQL |
| mcpServer.ts | 协议分发 initialize/tools/list/tools/call | 双层错误模型 |
| mcpClient.ts | McpTransport 接口 + InProcessTransport | 拆独立进程只换 transport |

### 1.8 其他
| 文件 | 职责 |
|:--|:--|
| websocket.ts | `path:'/ws'`(:95) 挂主端口 3001；auth/心跳/广播；连接 10/min 限流(:32-33)；服务端广播事件实际未接线（02 §13.5） |
| utils/jwt.ts | sign/verify；payload {userId}；issuer/subject | 
| utils/logger.ts | winston + daily-rotate；LOG_FILE_ENABLED 开关 |
| utils/sanitizeBody.ts | 日志脱敏（password 等；⚠️占位符与文档不一致，02 §13.5） |
| scripts/ingest.ts / pgMigrate.ts | `ai:ingest` 幂等入库（实测 7/7）/ `ai:migrate` 向量建表 |

## 2. 前端 src/（Vue 3，JS+JSDoc，无 axios/tailwind）

| 区域 | 文件与锚点 |
|:--|:--|
| 入口 | `src/main.js`(221)：顺序红线 theme→pinia→initializeAuth→router→全局组件/指令→Sentry→mount→PWA→RUM（:31,:70-71,:80-81,:99,:106-110,:117/:124,:133,:196,:203-207,:214-221）；`src/App.vue` 根 |
| 视图 | `src/views/`：Home/About/Members/Projects/Fleet/ShipDetail/Calendar/Join/Contact/Login/Register/Profile/ApplicationStatus/Offline/NotFound + admin/AdminLayout/Dashboard/MembersAdmin/ProjectsAdmin/PilotsAdmin/ApplicationsAdmin/Settings/Monitor（15+8，路由 path 对应见 04 §2 全表） |
| 路由 | `src/router/index.js`(271)：**21 条命名路由 = 20 条中文 name + `'404'`**（口径注：裸 grep `name:` 得 22，多出的 :240 是 afterEach 埋点对象属性 `name: to.name` 非路由；另含 /admin 空路径 redirect 与 catch-all）；守卫 :202-231（TD-25 await initializeAuth）；afterEach 埋点 :237；预加载 :251-271 |
| 状态 | `src/stores/auth.js`(initializeAuth 幂等/withLoading)、`calendar.js`(月历/报名 join-leave)、`fleet.js`、`homeStore.js`；helpers `src/utils/storeHelpers.js` |
| 服务 | `src/services/http.js`（/api/v1 :21，401 刷新队列 :29-56）；`authService.js`(/auth)；`dataService.js`(USE_API 双模 :18)；`analyticsService.js`(8 事件白名单+sendBeacon Blob，QUAL-05)；`rumService.js`(web-vitals 上报 204)；`monitorService.js`(前端问题回报→monitor/reports)；`errorReporting.js`(Sentry)；`fleetService/calendarService/statsService`；`services/planet/*`（PlanetRenderer/FrameRateController/TextureLoader + rendering/{MarsSurfaceGenerator,ProceduralMarsRenderer,TexturedSphereRenderer} + math/index，共 7 文件；ProceduralMars/TexturedSphere 渲染约 477 语句明确不追覆盖率，R7） |
| 组合式 | `useMcpAgent.js`(SSE 五事件+tool 角色+history12)；`useAiRecruiter.js`(session+profile→?ai_profile= 预填，AD-11/12)；`useTheme.js`('star-citizen-theme')；`usePwa.js`；`useWebVitals.js`(采样率)；`useGSAPReveal.js` |
| AI 组件 | `components/ai/`：RecruiterTerminal(对话/AGENT 双模式+activeStreaming)、ChatStream(tool 轨迹 HUD 气泡)、HoloAvatar/ProfilePanel/QuickSuggestions |
| 基础组件 | 全局注册 5 个：BaseButton/BaseCard/BaseModal(modelValue 不是 show，QUAL-19)/BaseBadge/BaseTooltip；common 另 ErrorBoundary/LoadingIndicator/PageHeader/PageTitle/PageTransition/RouteProgress；ui MFDPanel/TechButton/StatusIndicator；layout SiteHeader/SiteFooter；home Hero*；hud 7 件套；cosmic 3；effects StarfieldBg；fleet ShipCard；PwaUpdateToast/ThemeToggle |
| 样式 | `src/styles/variables.css`（星际蓝单 accent #4a9eff、4 级文字色、bg 层级、space/radius/font；亮色 `[data-theme=light]` 覆盖）；base/animations/motion/utilities.css；守护 `scripts/css-var-lint.mjs`（broken→error/deprecated→warning；曾 171 定义/47 别名/109 待迁） |
| 指令 | `v-scroll-reveal`（GSAP 变体 fadeUp/scaleIn…）、`v-ripple` |
| 静态数据 | `src/data/shipDatabase.js`（舰船库）、`siteContent.js`、`homeFallback.js`；`src/config/site.config.js` 站点可配置项 |
| 类型垫片 | `src/types/*.d.ts`（pwa/shims-vue/shims-css/vite-env）；checkJs 走根 `jsconfig.json`（typecheck=tsc --noEmit -p jsconfig.json） |

## 3. 测试与工程

| 位置 | 内容 |
|:--|:--|
| `tests/` | 镜像 src 结构：components(ai/common)/composables/config/router/services/stores/views(admin)/`__mocks__`（pwa-register 替身）/`setup.js` |
| `server/tests/` | api/auth/errorHandler/rum/websocket + config/database/mcp×3/middleware×6/monitoring×4/routes×15/services（含 ai 12 个）+utils |
| `e2e/` 9 spec | navigation/home/fleet/join/apply/auth/admin(CRUD 往返)/recruiter(AI 链路)/real-backend(真实往返) |
| 配置 | `vitest.config.js`(jsdom/65×4/Windows assetPlugin) / `server/jest.config.js`(ts-jest ESM/.js 映射/60-70-60-60) / `playwright.config.js`(4173/preview/SW block/FE-03 回退) / `eslint.config.js` + `server/eslint.config.js` / `.prettierrc` / `.editorconfig` |
| CI | `.github/workflows/ci.yml`(7 job)/`codeql.yml`/`dependabot.yml` |
| 容器 | `Dockerfile`(多阶段)/`Dockerfile.nginx`/`docker-compose.yml`(8 服务/两 profile)/`docker-compose.test.yml`/`nginx.conf.tmpl`+`nginx-entrypoint.sh`(envsubst)/`certbot/`/`ssl/`/`backups/` |
| 脚本 | `scripts/`：connectivity-smoke/real-write-test/test-integration/css-var-lint/layout-audit/prerender/download-ship-images.ps1/generate-self-signed-cert.sh/sync-letsencrypt-certs.sh/generate_ship_placeholders.py（⚠️write-endpoints-probe.mjs 已不在盘上，记忆引用属历史） |
| 负载 | `load-tests/scenarios/l1~l5 + run-all.mjs + docker-compose.loadtest.yml`（autocannon/lighthouse/chrome-launcher） |
| 钩子 | `.githooks/pre-commit`(eslint 逐文件+敏感正则+.env 检测)/`pre-push`(后端 jest+audit)/`setup.sh` |

## 4. 文档层（阅读优先级自上而下）

| 路径 | 定位 |
|:--|:--|
| README.md | 对外全貌，**数字权威**（v1.9.0） |
| project_memory.md | 决策/教训/坑位/拓扑，**记忆权威** |
| CHANGELOG.md | 版本+根因 |
| docs/TECH_ROADMAP_2026-08-30.md | 现行路线图 M0~M7/G1~G4/R 风险 |
| docs/guides/{API,CONFIG,DEPLOYMENT,DEVELOPMENT,SECURITY,MONITORING,MCP_CLIENT_SETUP,TECH_STACK,CONTRIBUTING}.md | 专题指南（MCP_CLIENT_SETUP 最新、DEPLOYMENT/MONITORING 与监控栈同步；API/CONFIG/DEVELOPMENT/SECURITY/TECH_STACK/CONTRIBUTING 随 v1.6.2 批次冻结，用前对照 00 §2 失真清单） |
| docs/{EXECUTION_PLAN,EXECUTION_PLAN_TECHDEBT,EXECUTION_PLAN_MONITORING}.md | 执行计划三件套：早期总计划(v1.6.2)/技术债 M0~M7(08-30，活跃)/监控 MON-xx(08-29，已闭环) |
| docs/testing-integration.md | 真实集成测试运行手册（08-27；配合 scripts/test-integration.mjs，不依赖 mock 的全链路往返验证） |
| docs/TODO.md、docs/TESTING.md、docs/ROADMAP.md(归档)、docs/{ARCHITECTURE,TECH_ROADMAP_2026-08-30}.md | 待办(正文最新/头部滞后)/测试指南(数字过时)/旧路线图(已挂归档横幅)/架构文档(v1.6.2 失真)/现行路线图 |
| docs/reports/*、docs/superpowers/specs/*、docs/observability/METRICS.md、docs/postman/*、docs/management-board.html | 存档/评审/规格 |
| docs/knowledge/* | 本知识库 |

## 5. 跨端调用链速查（3 条主链）

1. **玩家申请**：Join.vue → trackEvent 漏斗(QUAL-21 起点) → authService/dataService USE_API → http.js(/api/v1 POST applications) → applications.ts → applicationService(paginatedQuery) → MySQL；AI 预填经 `?ai_profile=`(AD-12)
2. **Agent 对话**：RecruiterTerminal(AGENT) → useMcpAgent → POST /api/v1/ai/agent/chat(6/min) → McpAgentService(决策轮 300t 非流式→`<tool_call>` 解析→McpClient→InProcessTransport→McpServer→tools/call→Service 层查库→`<tool_result>` 回填 ≤3 轮→最终轮 chatStream) → SSE(token/tool_call/metadata/done/error) → ChatStream 轨迹气泡
3. **监控告警**：index.ts res.on('finish') → collector 滑窗 → scheduler 5s tick → alertEngine(DEFAULT_RULES+冷却/升级) → monitorStore(MySQL 容错) → WebhookNotifier(可选)；前端问题 rum/monitorService→POST /api/v1/monitor/reports(10/min)→按 requestId 串联→Admin Monitor.vue
