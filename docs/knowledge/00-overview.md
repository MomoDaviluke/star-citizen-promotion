# 知识库 00 · 项目总览与权威口径

> 生成：2026-10-20 ｜ 基线：git HEAD `bffa266`，v1.9.0
> 本文是知识库的入口页。**当其他文档与本文冲突时，以本文为准；本文与代码冲突时，以代码为准并回头修本文。**

---

## 1. 一句话定位

Stellar Nexus（星际公民战队宣传站）：面向 Star Citizen 玩家公会的全栈宣传与招募平台，单人开发者按企业级标准打造。前端 Vue 3 + Vite 8 科幻风 SPA，后端 Express 4 + TypeScript 三层架构（Routes→Services→DB），AI 层为 pgvector RAG + AI-SLOT 槽位制 LLM + MCP 标准工具协议（ReAct Agent，前端轨迹可视化，外部客户端可接入）。

## 2. 权威文件口径（谁是最新的）

| 类别 | 权威来源 | 说明 |
|:--|:--|:--|
| 项目全貌/测试数字 | [README.md](../README.md)（v1.9.0 实测） | 对外主文档；注意其结构树含已删除文件、"可用脚本"表残留"前端 → 3000"、E2E"60 用例"口径存疑（见 §3 注） |
| 决策与踩坑 | [project_memory.md](../../project_memory.md) | 架构决策表 AD、教训标签 SEC/ARCH/QUAL/DBG/ENG/ENV/PM、变更日志 |
| 版本历史+根因 | [CHANGELOG.md](../../CHANGELOG.md) | 每个版本带根因说明（PM-03 约定） |
| 现行路线图 | [docs/TECH_ROADMAP_2026-08-30.md](../TECH_ROADMAP_2026-08-30.md) | M0~M7 模块矩阵 + G1~G4 决策门 + R 风险矩阵 |
| 技术债/待办 | [docs/TODO.md](../TODO.md) + [docs/EXECUTION_PLAN_TECHDEBT.md](../EXECUTION_PLAN_TECHDEBT.md) | 注意 TODO 头部版本标 v1.7.1 滞后，正文条目为最新 |
| 工作流约定 | [AGENTS.md](../../AGENTS.md) / [CLAUDE.md](../../CLAUDE.md) | superpowers-zh 5 skills + 自动记忆更新机制 |

**⚠️ 已核实失真、不可直接采信的旧文档**（2026-10-20 实测比对，版本头逐文件核验）：
- `docs/ARCHITECTURE.md`（头标 v1.6.2，08-27）：写有 Axios / TailwindCSS / Pinia 2 / 前端端口 3000 / E2E 5 spec / SSE 事件名 delta·profile·done —— 实际为 fetch 封装 http.js / 手写 CSS 变量体系 / Pinia 3 / 5173 / 9 spec / 事件名 token·metadata·done·error（AI 部分 v1.5 后未跟上）
- `docs/TESTING.md`（08-27）：469 用例、75.35% 覆盖率、5 spec —— 实际 721 用例、84.22%、9 spec
- `docs/guides/CONTRIBUTING.md`（v1.6.2，08-27）：develop 分支流 + 前端 3000 端口 —— 实际单人直推 main（Hard Constraint），端口 5173
- `docs/guides/API.md`、`docs/guides/CONFIG.md`、`docs/guides/DEVELOPMENT.md`、`docs/guides/SECURITY.md`、`docs/guides/TECH_STACK.md`（全部头标 08-27 / v1.6.2 批次）：端点表、env 表、技术栈版本随 v1.6.2 冻结，v1.7~1.9 的 AI-SLOT/MCP/Agent 内容未回填——用前对照 02/03 知识库
- `docs/observability/METRICS.md`（**07-25，最陈旧**）：其 `curl /metrics 经 https://localhost` 示例已被证伪（nginx 无 /metrics 代理，D-12）
- `docs/EXECUTION_PLAN.md`（v1.6.2）：早期执行计划，已被 TECH_ROADMAP + EXECUTION_PLAN_{TECHDEBT,MONITORING} 取代
- `docs/ROADMAP.md`：已挂 2026-08-30 归档横幅，仅历史参考
- `docs/TODO.md`：正文条目 08-31 最新，但头部版本标 v1.7.1 滞后（实际 1.9.0）
- README.md：数字区（44-52/853-864）权威；但项目结构树（~298-380）列有 AIService/PriorityQueue/ResourceMonitor/wsService/useAI/useWebSocket/useEffectQuality 等**已删除文件**，"可用脚本"表残留"前端 → 3000"
- **可信新档**：docs/TECH_ROADMAP_2026-08-30.md（现行路线图）、docs/guides/MCP_CLIENT_SETUP.md（v1.9 交付）、docs/guides/{DEPLOYMENT,MONITORING}.md（08-26/27 与监控栈同步）、docs/EXECUTION_PLAN_TECHDEBT.md / _MONITORING.md（08-31 状态同步批次）、docs/reports/*（快照性质，引用时注意日期）

## 3. 核心数字速查（v1.9.0，README:44-52 + 实测）

| 指标 | 数值 |
|:--|:--|
| 后端测试 | 64 套件 / 721 用例（Jest + Supertest，node 环境；`it(`/`test(` 静态计数=721 吻合） |
| 前端测试 | 638 用例 / 50 套件（Vitest + jsdom；静态计数 `it(`/`test(`=617，差 21 来自 4 文件 5 处 `it.each` 数组展开——runner 口径 638 为权威） |
| E2E | 9 spec；`test()` 声明实测 **47** 个（README:855 写"60 用例"口径存疑，可能含多断言或已过时，见 §10 D-16） |
| 前端覆盖率门禁 | 四项统一 65%（实测 69.35/70.41/69.55/68.00）；演进 8→49→55→60→65，规则 G4：实测≥目标才上调 |
| 后端覆盖率 | 语句 84.22% / 分支 81.33% / 函数 89.44%（MCP 模块 97.85%、AI 模块 94.97%）；jest 门禁 **branches 60 / functions 70 / lines 60 / statements 60**（jest.config.js:14-20；70 属函数非分支，2026-10-20 二次核验修正标签映射） |
| ESLint / tsc | 0 错误 |
| 高危漏洞 | 0（`npm audit --omit=dev --audit-level=high` 前后端双门禁） |
| 版本 | 根与 server package.json 同步 1.9.0 |
| Node | 根 engines `^20.19.0 \|\| >=22.12.0`；CI 固定 20；**本地 Node≥25 跑前端测试有坑**（DBG-24） |

## 4. 技术栈（实测 package.json，非 ARCHITECTURE.md 旧表）

- 前端：vue ^3.5.29、vue-router ^5.0.3、pinia ^3.0.4、gsap ^3.15、@sentry/vue、web-vitals、chart.js、swiper、animejs、howler、@vueuse/core；构建 Vite 8 + vite-plugin-pwa；测试 Vitest 4 + @vue/test-utils + Playwright 1.58；**无 axios、无 tailwind**
- 后端：express ^4.21、TypeScript 5.8（NodeNext，ESM，import 必须带 .js 扩展名）、mysql2 + knex（迁移）、pg（pgvector）、ioredis、jsonwebtoken + bcryptjs、helmet、express-rate-limit、express-validator、winston(+daily-rotate)、prom-client、swagger-jsdoc、ws、morgan、compression
- 存储：MySQL 8.0（业务 13 表；主键口径：**11 表 `id` VARCHAR(36) uuid**，例外 settings 主键 `` `key` `` VARCHAR(100)、event_participants 复合 PK(event_id,user_id)）＋ PostgreSQL pgvector:pg16（AI 向量库）＋ Redis 7（LLM 缓存 24h + 会话 24h，maxmemory 256mb allkeys-lru）
- 部署：Docker 多阶段 + compose（migrate/backend/mysql/postgres/redis/nginx/backup/certbot 8 服务，默认 profile 与 production profile 两档）+ Nginx 模板 envsubst 渲染

## 5. 本地运行拓扑（2026-10-20 端口实测：3306 与 5432 在监听）

| 服务 | 端口 | 说明 |
|:--|:--|:--|
| Vite dev | 5173 | `npm run dev`；.env.development `VITE_SERVER_PORT=5173`；proxy `/api`→3001、`/ai`→3002 |
| 后端 API | 3001 | `cd server && npx tsx src/index.ts`（dev 用 tsx，不用 dist）；`.env.development` 按 NODE_ENV 自动加载 |
| MySQL | **3306** | **本机原生服务 = 当前开发库**；⚠️ 3307 容器 sc-mysql-dev 是 08-28 前旧库（双库分叉，勿用 DB_PORT=3307 启动，DBG-19） |
| Redis | 6379 | 容器 sc-redis-dev；**未启动时 AI 端点挂 ~16s 才 500**（DBG-18），启动后端前先 `docker start sc-redis-dev` |
| pgvector | 5432 | 端口实测在监听；AI 知识库 PGVECTOR_URL |
| WebSocket | 3001/ws | 与 HTTP 同端口（3003 是死配置，AD 已记录） |
| E2E/preview | 4173 | Playwright webServer `npm run preview`，proxy env 强制覆盖为 localhost:3001/3002 |

启动 checklist：
```bash
docker start sc-redis-dev
cd server && npx tsx src/index.ts     # 后端（JWT_SECRET 生产强制≥32；test 有回退）
npm run dev                            # 前端 5173
```

## 6. AI 能力速查（详见 [03-ai-and-mcp.md](03-ai-and-mcp.md)）

- **槽位制**：LLM_CHAT_*（聊天）/ LLM_EMBED_*（嵌入，推荐本地 Ollama bge-m3 1024 维零成本）/ LLM_FALLBACK_*（可选降级）＋ ANTHROPIC_*；全 OpenAI 兼容，任意端点可指向；未配置时服务正常启动、AI 端点优雅降级（**预期行为非故障**）
- **双链路**：RAG 对话（/api/v1/ai/recruiter/chat，SSE）＋ Agent 工具调用（/api/v1/ai/agent/chat，ReAct 循环：决策轮 300 tokens 非流式 → `<tool_call>` 文本协议 → MCP tools/call → `<tool_result>` 回填 → 最终轮流式；上限 3 轮）
- **MCP 协议端点**：POST /api/v1/mcp（JSON-RPC 2.0：initialize/tools/list/tools/call），Claude Desktop/Cursor 可直连；3 个只读工具 query_fleet/get_fleet_stats/query_events 走 Service 层注入、参数钳制、零抛出
- 无 LLM key 时 MCP 三连 curl 仍可验证（协议层不依赖 LLM）

## 7. 当前进度与唯一未完成 P0（2026-08-31 基线）

- 已完成：M0 Admin CRUD 补齐、M1 AI 部署验证、M3 E2E 扩展（9 spec）、M4 覆盖率四档（49→65）、MCP 全链路 v1.8.0、前端 Agent 模式 v1.9.0、监控系统 v1.6.4 闭环、Docker 部署验证（镜像构建+双 profile config 通过）
- **唯一未完成 P0：M2 正式上线部署**（nginx + certbot production profile 未启用，卡在服务器权限；AI-DEP-2 生产 AI 环境变量注入归入此模块）

## 8. Hard Constraints 与工程约定（AGENTS.md + project_memory.md，必须遵守）

1. 任务串行，禁止并行推进多阶段（单人开发直推 main，无 PR/worktree 流程）
2. 测试先于实现（TDD）；验证先于完成（声称完成前必须运行验证命令并贴输出）
3. 设计先于编码（新功能先 brainstorming）
4. async/await 一律（ARCH-01）；三层分层不得越界：Route 只做编排、Service 承载业务与 SQL、DB 层只暴露 pool/paginatedQuery 等原语
5. 教训编号化（SEC/ARCH/QUAL/DES/DBG/ENG/ENV/PM）；技术债 TD-N；决策进 Architecture Decisions 表；CHANGELOG 记根因
6. 记忆更新是助手职责：会话结束/架构决策/重大变更/踩坑/里程碑时更新 project_memory.md，过时信息直接改不累积
7. 前端 CSS 变量必须走设计系统（scripts/css-var-lint.mjs CI 守护）；依赖版本锁定（overrides 修 CVE 有实战：js-yaml 4.3.1、nanoid 3.3.18、fast-uri、brace-expansion）

## 9. 高频命令速查

```bash
# 验证四件套（任何"完成"声明前必跑）
npm test                                # 前端 vitest（Node≥25 加 NODE_OPTIONS=--localstorage-file=<file>，DBG-24）
npm run test:coverage                   # 覆盖率（沙箱受限时加 --coverage.reportsDirectory=<tmp>，DBG-23）
cd server && npm test                   # 后端 jest（内置 tsx+vm-modules，免额外参数）
npm run lint && cd server && npm run lint
npm run typecheck && cd server && npm run typecheck
npm run build                           # 前端构建
cd server && npm run build              # 后端 tsc 产物 dist/
npm run test:e2e                        # Playwright（需后端 3001 已起；preview 4173 自动拉）
node scripts/connectivity-smoke.mjs     # 连通性 smoke
npm run test:connect / test:integration # 等价脚本入口
cd server && npm run ai:ingest          # 知识入库（幂等）
cd server && npm run db:init            # = tsx src/database/migrate.ts（建库建表+种子）
cd server && npm run db:migrate         # = knex migrate:latest（记账式迁移，CI 用）
```

## 10. 已知真实缺陷 D-1~D-19（2026-10-20 子代理实证 + 同日二次深度复核逐条修正表述，未修，修复时优先处理；新增 D-20~D-25 见 §10b）

| # | 缺陷 | 证据 | 影响 |
|:--|:--|:--|:--|
| D-1 | **HTTP 缓存对 `/api/v1/*` 永不命中（口径精确化）**：`DEFAULT_RULES` 7 条全写 `/api/...` 字面量，中间件在顶层注册（无挂载路径）⇒ 顶层 `req.path` 保留完整路径，`/api/v1/stats`.startsWith('/api/stats')=false；skipAuthRoutes（:196）与失效正则（:298 `/^(\/api\/\w+)/` 对 v1 得 `GET:/api/v1`）同样落空。**限定**：已废弃的兼容前缀 `/api/*` 缓存链路本身正常——但前端 `http.js:22 API_BASE_URL='/api/v1'` 使**生产实际流量 100% 未缓存** | server/src/middleware/cache.ts:38-46,158,196,200,298 + index.ts:221,227 + src/services/http.js:22 | 缓存层形同虚设；性能收益未兑现 |
| D-2 | **审计日志实际不写库**：ENTITY_MAP 键 `/api/members`，但挂在 `app.use('/api/v1/', auditLogger)` 内 req.url 已被剥前缀（`/members`）永不匹配；单测用假 req.url 绕过真实行为 | server/src/middleware/auditLogger.ts:17-24,91 + index.ts:329-330 + tests/middleware/auditLogger.test.ts:49 | 审计合规缺口；测试掩盖 |
| D-3 | adminLimiter、queryWithTiming、MemoryCache.startCleanup 均定义无调用点 | 02 文档 §8/§5 | 死代码/未接线 |
| D-4 | JWT 无状态无吊销列表：登出/刷新后旧 token 到期前仍有效；test 环境 JWT_SECRET 有硬编码回退 | utils/jwt.ts + config/index.ts:36-38 | 安全权衡已知 |
| D-5 | `officer` 角色仅存在于旧文档，代码 schema ENUM 只有 admin/member/guest | schema.ts:22 | 文档失真 |
| D-6 | **幂等判据三分裂 + `db:seed` 可复现硬失败**：① 启动路径 `initDatabase→seedInitialData` 判 **members** 非空（init.ts:60-64，由 index.ts:504 触发）② `db:seed` 判 **users** 非空（seed.ts:59-63）③ `db:init` = migrate.ts，**只建库建表、完全不 seed**（命名误导）。且 **seed.ts 从不 INSERT users**（grep=0）⇒ users 恒空 ⇒ 判据恒"继续执行" ⇒ 库里已有 m1/p1/pr1/s1 时第二次 `db:seed` / `db:reset` 在第一条 INSERT 即 `ER_DUP_ENTRY`、被 :181-183 catch 后 **`process.exit(1)`**（**不是静默膨胀**）。members/pilots/projects 除 PK id 外无任何业务列 UNIQUE，无事务、无 INSERT IGNORE | init.ts:60-64 / seed.ts:59-63,75,120,159,174,181-183 / server/package.json:33-35 / schema.ts:34-45 | 数据脚本失效；判据统一 + seed 补 users 或改判据表 |
| D-7 | `validateProductionConfig` 的空 `DB_PASSWORD` throw 条件是 **`nodeEnv !== 'test'`** 且模块加载即执行——**development 本地 root 无密码也会启动崩溃**（不止生产）；叠加 E-5 的 test 双重放宽（JWT 回退串 + 密码校验跳过），"用 test 绕过"是陷阱 | server/src/config/index.ts:191-193,208 | 部署卡点 + 本地起不来（非 production 专属） |
| D-8 | **LLM 上游无超时**：requestTimeoutMs(默认 30000) 全仓零消费，provider fetch 只透传 opts.signal 且无人构造 signal | config/ai.ts:95 + openaiCompatible.ts:92-100 + anthropic.ts:119-128（双代理独立发现+lead grep 复核） | 挂死 upstream 会挂住 SSE 直到客户端断开；AI 侧最高优先级 |
| D-9 | **AGENT 模式埋点零有效事件**：RecruiterTerminal.vue:203 发 `agent_chat_turn`，不在服务端 8 事件白名单 → 整请求 400；且 :204-205 Agent 分支 `await agent.sendMessage()` 后 **`return`**，:210 合法的 `recruiter_chat_turn` 永不执行 ⇒ Agent 对话在分析侧**一条有效事件都没有**。前端 fire-and-forget（sendBeacon 成功即返回、不读状态码）→ 用户无感、CI 无红，只能从服务端日志发现 | RecruiterTerminal.vue:203-210 × analytics.ts:17-26,91-98 | AGENT 模式每轮一个失败请求 + 转化数据缺失 |
| D-10 | pre-commit 两处失效：① ESLint/敏感检测的 `FAILED=1` 在 `echo \| while` **子 shell 内赋值不回传主 shell**（实测同构 pipeline 得 0），:82 判定永远看不到失败 → lint/密钥门可能放行；② :59 `grep -E '\.env$\|\.env\.(?!example)'` ERE 不支持前瞻（GNU grep 把 `(?!…)` 当"可选的 ! 量词组"，静默几乎不匹配）→ 精确 `.env` 仍被 `\.env$` 拦住，但 **`.env.production`/`.env.local` 等变体全部漏网**（恰是最危险的）；③ 敏感扫描循环门控复用 `STAGED_JS`（只含 .js/.vue）→ **暂存的 .ts/.json/.sql/env 完全不进密钥扫描**；④ 本克隆 `core.hooksPath` 未设置 → 整套钩子当前根本不运行（E-3） | .githooks/pre-commit:24-29,44-53,59,65 + `git config --get core.hooksPath` 实测空 | 安全门形同虚设（含"未安装"这一前置事实） |
| D-11 | **nginx 层无限流**：全文无 limit_req/limit_conn，429 只出自应用 apiLimiter；且 :103 `X-Content-Type-Options "nosiff"` 拼写错误（:178 处正确） | nginx.conf.tmpl:103,178 + 05 全文检索复核 | 反代被打缺第二道闸；nosiff 头无效 |
| D-12 | **/metrics 无法经 nginx 抓取**：模板仅 /api/ /ws /health* 三类代理 location，/metrics 落 SPA try_files 返回 index.html；METRICS.md:99 的 curl 示例误导 | nginx.conf.tmpl:129-168 + docs/observability/METRICS.md:99（05 发现+lead location 清单复核） | 监控抓取须直连 backend:3001 |
| D-13 | **certbot 续期半自动**：每 12h renew 但 renewal-hooks/{deploy,post} 目录为空、sync-letsencrypt-certs.sh 未接成 hook→续期后需人工 sync+reload | docker-compose.yml:259 + certbot/conf/renewal-hooks/ 实测空 + 脚本 :40 提示（05 发现+lead 实勘） | 证书续期与生效之间有窗口 |
| D-14 | **WS_PORT 整体是死配置**（2026-10-20 二次核验修正口径）：compose 默认 3003（:80）vs config 默认 3001（:147）vs .env.development 3001 三处漂移，但 `websocket.ts:93-97` 实证 `new WebSocketServer({server, path:'/ws'})`——**`config.websocket.port` 无任何消费点，WS 恒挂主 HTTP 端口 3001/ws**；3003 未暴露、nginx /ws 固定代理 backend:3001 都与此一致 | server/src/websocket.ts:93-97 + server/src/index.ts（startWebSocket(server)） | WS 端口 env 纯属误导，建议删除该配置项以免 M2 误判 |
| D-15 | **压测栈监听所有网卡**：load-tests compose `3001:3001` 无 127.0.0.1 前缀且凭据硬编码 | load-tests/docker-compose.loadtest.yml:9,13-18（05 发现+lead 复核） | 仅内网跑；勿在有公网的机器起 |
| D-16 | **E2E 计数三口径互不相等**：`test(`/`it(` 字面声明 = **47**（5/4/7/7/8/5/7/1/3）；`npx playwright test --list --project=chromium` 实测 **61**（循环生成用例被展开，如 navigation 的 `for (const p of PUBLIC_PAGES)`）；三 project 合计 = 183；README:239/:855 写 **"60 用例" 与任何口径都对不上（陈旧）**。real-backend 是运行时条件 skip：`isBackendUp()` 失败 → `test.skip()`（:31-34） | e2e/*.spec.js + playwright.config.js:77-93 + README:239,855 | 引用"用例数"必须声明口径；README 需同步为 61（或注明口径） |
| D-17 | ripple 指令监听不对称：`mounted` 注册**匿名箭头** click 监听（无具名引用，外部也无法摘），文件到 :80 结束**无 unmounted**（全站唯一残留；scrollReveal/App.vue 均合规）。⚠️ 严重度经复核下调：监听器挂在 el 自身，元素销毁时随之回收，**不构成跨元素内存泄漏**；真实风险是 keep-alive/复用手写 DOM 时同一 el 重复 mounted 导致监听叠加、涟漪重复绘制 | src/directives/ripple.js:65-80 | 低危（不规范清理，非硬泄漏） |
| D-18 | RUM 三项混合，**(a) 表述已修正**：(a) `useWebVitals.js:9` 只 import 并注册 LCP/CLS/INP/FCP/TTFB 五个，服务端 rum.ts 白名单却含第六项 `FID`。方向要说清：**不是"前端漏订阅"，而是依赖 `web-vitals@5.3.0` 的 dist 已不导出 `onFID`**（INP 为其替代）⇒ 前端根本无法采集，服务端 `'FID'` 是永远收不到数据的死枚举；**修法=删服务端 FID 项/统一 INP 口径，别写"补采 FID"**。(b) theme_color 两处不一致：vite.config.js:48 `#0c1424` vs index.html:19 `#030810`。(c) `navigateFallback:'/index.html'`（:106）是 Workbox 标准做法、**本身不算缺陷**；真问题是 **`src/views/Offline.vue` 是孤儿文件**（全仓 grep 无 import、router 无 `/offline` 路由），离线体验实际由 usePwa + PwaUpdateToast 的 toast 承担 | useWebVitals.js:9,125-129 + node_modules/web-vitals/package.json:3 + vite.config.js:48,106 + index.html:19 | 文档口径需统一；Offline.vue 接线未证实（实为零引用孤儿） |
| D-19 | **PWA/Sentry 生产配置缺口（实测 5 键，非 4）**：根 `.env.production` 仅 VITE_APP_ENV / VITE_SERVER_PORT(=80) / VITE_BACKEND_URL / VITE_AI_SERVICE_URL / VITE_WS_URL，**无 VITE_SENTRY_DSN** ⇒ 线上 Sentry 静默关（`SENTRY_ENABLED = PROD && Boolean(DSN)`，main.js:161 与 ErrorBoundary.vue:83 同源门控）；3 个 URL 值为 `yourdomain.com` 占位。⚠️ 两层定性：① 该文件被 `.gitignore:63` 忽略 ⇒ 属**本地部署态缺口**，不是仓库提交物缺陷；可在仓库修的那一半是 `.env.production.example`（23 键全为服务端变量、**无 VITE_* 前端模板**）。② **更狠的连带事实**：`.dockerignore` 同样排除 `.env.production`，而 Dockerfile 前端阶段是 `COPY . . && npm run build`、**无任何 `ARG VITE_*`** ⇒ 生产镜像里前端构建根本读不到该文件，**所有 VITE_* 一律回退代码默认值**（Sentry 之外 backend/AI/WS 地址一起失真）。M2 部署清单必列（AI-DEP-2 同族） | .env.production + .gitignore:63 + .dockerignore + Dockerfile:12-23 + errorReporting.js:10 | 线上可观测性与地址配置双重缺口 |

> 修复建议：D-1/D-2/D-20 把匹配/挂载基准改为 `req.originalUrl` 或补 v1 前缀（并补真实 app 挂载链路测试）；D-3 接线或删除；D-6 统一判据 + seed 补 users；D-21/D-22 见各条。

## 10b. 2026-10-20 二次深度复核新增缺陷（D-20~D-25，双独立子代理 + lead 三方一致）

| # | 缺陷 | 证据 | 影响 / 优先级 |
|:--|:--|:--|:--|
| **D-20** | **`/api/v1/auth/*` 完全不受严格限流（登录爆破防护失效）**：`app.use('/api/auth/login', authLimiter)` 等三处挂载路径**写死兼容前缀**（index.ts:238-245），Express 前缀匹配要求逐字相等 ⇒ `/api/v1/auth/login` **不匹配**；routes/auth.ts 内 `rateLimit` 零命中；前端只走 v1；nginx `proxy_pass http://backend` 无 URI 重写 ⇒ 爆破防护对真实登录路径永不生效，v1 auth 只吃到全局 apiLimiter（15min/100，dev 配 1000） | server/src/index.ts:238-245 + server/src/routes/auth.ts（grep=0）+ src/services/http.js:22 + nginx.conf.tmpl:130 | **建议 P0**（与 D-1/D-2 同源：都漏了 v1，但这是安全面）|
| **D-21** | **`/metrics` IP 白名单可用 `X-Forwarded-For` 伪造绕过**：`getClientIp` 无条件优先读 `x-forwarded-for` 并取 `split(',')[0]`（metrics.ts:77-83），而 `index.ts` 全仓 **无 `app.set('trust proxy')`**；nginx `proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for` 是**追加**语义（tmpl:136,151）⇒ 客户端自带伪造值保持首位。带 `-H "X-Forwarded-For: 127.0.0.1"` 即过 :153 校验读到连接池/进程指标 | server/src/middleware/metrics.ts:77-83,92-115 + grep trust proxy 零命中 + nginx.conf.tmpl:136 | **高**（访问控制可绕过，非仅文档问题）|
| **D-22** | **未开 trust proxy ⇒ 所有基于 IP 的限流与日志在 nginx 后塌陷为同一桶**：Express 默认 false ⇒ `req.ip` = socket 地址即 **nginx 容器 IP**。受影响消费者：rateLimiters.ts:25/38/51/66 四处 `keyGenerator: req.ip`、activityLogs.ts:23、auditLogger.ts:148（**审计 IP 全错**）、analytics.ts:108、rum.ts:100、requestId.ts:24、requestLogger.ts:23。后果：**全站真实用户共享同一个 100 次/15min 额度（互相顶掉）**，审计/埋点 IP 字段无溯源价值 | grep `trust proxy\|app.set(` server/src = 0；上列各 keyGenerator 行 | **中高**（限流公平性 + 审计可信度；与 D-20/D-21 同族但独立成因）|
| **D-23** | **`activity_logs` 运行时零写入者**（D-2 的放大）：审计中间件因 D-2 永不命中；全仓另一处 INSERT 是 `activityLogService.logActivity`（:106），而 `logActivity` 在 server/src **零调用点**（routes/activityLogs.ts 只 import `getActivityLogs`）⇒ **管理员操作日志页恒为空**；同时 `startAuditCleanupJob()` 仍每天 03:00 对这张永远空的表执行 DELETE | server/src/services/activityLogService.ts:106 + grep logActivity（src 内零调用）+ auditLogger.ts:56 + index.ts:514 | 中（功能空转 + D-2 的完整结论）|
| **D-24** | **两套 DDL 真源已实际分叉（非理论风险）**：schema.ts 用 `INDEX idx_status`，knex 迁移用 `table.index('status','idx_members_status')` —— 命名风格已不同（schema.ts 共 21 个 `INDEX idx`，迁移侧各表带表名后缀）；且 `server/knexfile.js:47-48 seeds.directory='./seeds'` **指向不存在的目录** ⇒ `db:make:seed` / knex seed 流程不可用。另：12 个迁移 ↔ 13 表**非 1:1**（`20240101000012` 一文件建 monitor 两表）；迁移全为 **.js/ESM**（非 .ts） | server/src/database/schema.ts:44 vs server/migrations/20240101000002_create_members_table.js:17 + server/knexfile.js:47-48 + `ls server/seeds` 不存在 | 中（ENG-10 的实证升级：D-5/D-6 漂移的共同根因）|
| **D-25** | **config 死三元（E-5）**：`password: process.env.DB_PASSWORD \|\| (nodeEnv === 'test' ? '' : '')` —— 两分支同为空串，等价 `|| ''`；本意疑似要让 test 与非 test 有别。实际效果叠加 D-7：`NODE_ENV=test` 成为同时关掉 JWT 强校验（:36-38）与 DB 密码校验（:191）的**双重后门** | server/src/config/index.ts:128 | 低-中（代码气味；但"用 test 绕过启动崩溃"是运维陷阱）|

> 另记两条非缺陷事实：① 缓存 `computeETag` 返回**裸 md5 无引号**（cache.ts:178-179，RFC 7232 要求弱/强格式引号，Express 不自动补），且 :213 用 `ifNoneMatch === entry.etag` 严格串比较——对会规范引号的中间件永不 304；只影响兼容前缀（v1 因 D-1 从不进缓存），影响面需实测。② 缓存失效在**请求入口**执行且不校验响应码（cache.ts:273-291 在 `next()` 之前 `deleteByPrefix`）⇒ 失败写（400/422）也会清缓存，写后读一致性仅靠 TTL 兜底。

## 11. 知识库导航

| 文档 | 内容 | 状态 |
|:--|:--|:--|
| 00 本文 | 总览/权威口径/高频命令/已知缺陷 D-1~D-25（§10 + §10b） | ✅ 已交付（2026-10-20 二次复核修正 D-1/6/7/9/10/14/16/17/18/19 表述并新增 D-20~D-25） |
| [01 模块地图与索引](01-module-map.md) | 文件→职责→行号索引+三条主链路 | ✅ 已交付（140 行） |
| [02 后端与数据层](02-backend-and-data.md) | 装配链/端点表/schema/错误契约/缓存限流/15 节+存疑清单 | ✅ 已交付（566 行） |
| [02b 后端深度审计纪要](02b-backend-audit-full.md) | 与 02 互为印证：逐文件行号级审计（含 02 存疑项的答案；fb759e43 报告压缩归档，长示例精简、全部结论与锚点保留） | ✅ 已交付（237 行） |
| [03 AI 与 MCP](03-ai-and-mcp.md) | 槽位/RAG/Agent/MCP/前端消费/坑表 A–S/扩展 checklist | ✅ 已交付（821 行） |
| [03b AI/MCP 深度审计纪要](03b-ai-mcp-audit-full.md) | 与 03 互为印证：c8618da4 勘察归档（21 条新缺陷；长 SQL/ASCII 图精简，全部结论与行号保留） | ✅ 已交付（106 行） |
| [04 前端架构](04-frontend-architecture.md) | 启动链/路由/store/服务/组件/设计系统 token 族谱/PWA/测试 | ✅ 已交付（332 行） |
| [05 测试与运维](05-testing-and-ops.md) | 三套测试/CI/Docker/Nginx/备份监控/负载/文档失真清单 | ✅ 已交付（345 行） |
| [06 决策与教训档案](06-decisions-and-lessons.md) | AD/SEC/ARCH/QUAL/DBG/ENG/ENV/PM/TD 全表+记忆协议 | ✅ 已交付（127 行） |

> 双文档策略说明：02/02b 与 03/03b 来自**不同子代理在互不可见的预算制下独立勘察**，lead 已抽样 40+ 锚点交叉验证（含三方仲裁：SSE 事件名、知识源类别数、WS 阈值、埋点白名单、死配置 grep 等）。分歧裁决原则：**回代码实测为准**；各文档末尾"存疑清单"是刻意保留的不确定性边界，引用前先看那里。
