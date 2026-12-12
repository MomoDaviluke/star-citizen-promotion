# 知识库 06 · 决策与教训档案（AD / SEC / ARCH / QUAL / DBG / ENG / ENV / PM / TD 编号全表）

> 生成：2026-10-20 ｜ 蒸馏自 `project_memory.md`（168 行，v1.9.0 基线）+ 本次知识库建设新实证
> 用法：做任何改动前先扫本页对应领域；新教训按标签顺延编号并回写本文件与 project_memory.md。

## 1. Hard Constraints（不可协商）

1. 任务串行，禁止并行推进多阶段
2. 测试先于实现（TDD）
3. 验证先于完成——**声称完成前必须运行验证命令并贴出输出**
4. 设计先于编码（新功能先 brainstorming）

## 2. Architecture Decisions（AD，按时间序）

| 日期 | 决策 | 理由/编号 |
|:--|:--|:--|
| v1.6.x | knexfile 工厂函数化（每环境独立副本） | TD-11 共享引用污染 |
| v1.6.1 | Service update 用 affectedRows 判 404 | TD-7，3 查降 2；⚠️ 副作用：提交同值误判 404（02 实证；delete 仍前置查询，两策略并存） |
| 08-24 | server js-yaml override 4.3.1 | CVE-2026-59870 |
| 08-24 | 覆盖率门禁 49/42/42/47 | PM-04 可量化门禁 |
| 08-26 | backend 端口收紧 127.0.0.1 | 攻击面收敛 |
| 08-28 | WS 挂主端口 /ws 路径（3003 死配置） | 前端无实际 WS 调用；02 实证 sendToUser/broadcast **业务零调用**，文档中的推送事件从未发出 |
| 08-29 | 监控系统自研（采集器+告警引擎+环形缓冲+MySQL 落库+面板） | 零外部运维组件 |
| 08-29 | 内存告警指标 heap_used_percent → **rss_percent** | ENG-06：V8 健康进程堆常态 90%+ 必误报，RSS 才是 OOM 真指标 |
| 08-29 | sendBeacon 一律 Blob 包装 application/json | 浏览器强制 text/plain 与 express.json 不兼容（QUAL-05） |
| 08-29 | 监控仓储读写全容错降级（读→null/[]，写→静默+日志） | DB 故障不能瘫痪告警链路；代价=monitor 数据缺失只能查日志、不能靠 HTTP 码（02） |
| 08-29 | 调度器健康追踪+连续失败≥3 自警 | 「谁来监控监控者」 |
| 08-29 | 已恢复告警保留 30 天，每小时清理；reports 90 天 | 防 monitor_alerts 无限增长；active/acked 永不删 |
| 08-29 | 阈值支持 MONITOR_THRESHOLDS 覆盖 | 调参不改码；非法 JSON 整体回退；⚠️ 只能覆盖 warn/critical，consecutivePoints 与 extract 固定写死（02 精确化） |
| 08-30 | Notifier 接口+NullNotifier 默认 | 未配 webhook 零开销；通知失败绝不影响主链路 |
| 08-30 | webhook 同规则 60s 冷却+失败重试 1 次 | 防告警风暴刷爆 webhook |
| 08-30 | purgeReportsBefore 独立函数 deps 注入 | 避开 ts-jest ESM jest.mock 坑（DBG-21） |
| 08-30 | /metrics 历史降采样默认 60 点（?points） | 等距抽样保首尾，体积降 ~80% |
| 08-31 | MCP 用 `<tool_call>` 文本协议+ReAct，不动 Provider 层 | ChatMessage 是纯文本接口；原生 function calling 需改全部 provider+656 测试；Qwen/Hermes 主流风格训练漂移小 |
| 08-31 | 两阶段生成：决策轮 300 tok 非流式→最终轮流式 | 无工具时完全跳过决策轮省一次调用 |
| 08-31 | McpTransport 接口+InProcessTransport | 拆独立进程只换 transport；⚠️ 03 实证 client 端 JSON-RPC id 硬编码 1/2/3，**换 HttpTransport 并发即串号**（迁移前必修） |
| 08-31 | 双层错误模型：工具级 result.isError / 方法级 JSON-RPC error | 业务失败是"合法结果"LLM 可读；协议错才中断 |
| 08-31 | AI-SLOT 槽位制（AD-13）：LLM_CHAT_*/LLM_EMBED_*/LLM_FALLBACK_* 通用 OpenAI 兼容 | DeepSeek/豆包/Ollama/vLLM 任意指向；降级链跳过未配置槽位 |
| （历史）AD-07~12 | RAG 基建方案/pgvector 独立库/SSE fetch+ReadableStream(AD-11)/?ai_profile= 预填(AD-12) | 见 docs/ARCHITECTURE.md 相应段；⚠️ **ARCHITECTURE.md 的 SSE 事件名 delta/profile/done 与实现 token/metadata/done 不一致（03 实证）**，按文档写客户端必挂 |

## 3. Lessons Learned 标签库（全量，含本次知识库新增）

### SEC（安全）
- SEC-01：aiConfig 曾硬编码含凭据 pgvector 默认串——已移除；现规则 显式 env > 无凭据本地默认 > test 默认。**副作用**：不设 PGVECTOR_URL 时"pg 挂→检索降级 []→AI 瞎答且不报错"（03 因果链）
- SEC-02：匿名可写端点（rum/analytics/monitor reports）必须限流+payload 上限
- SEC-05：降级链深度——文档写"限 2 次"，**实测代码无深度上限**（每名字至多 1 次调用；retryable=false 立即抛）（03 核实，ARCHITECTURE.md 表述需修正）
- SEC-12：限流器必须 inline 定义在路由文件内，CodeQL 才能识别（ai.ts/mcp.ts/activityLogs.ts 三处实践；集中化会破坏静态分析）
- **SEC-13（新）**：AI/MCP 全部端点无鉴权；agent/chat 6/min 是 LLM 成本唯一闸门。MCP 工具加任何**写**能力前必须先上鉴权（03）
- **SEC-14（新）**：paginatedQuery 的 orderBy 直接拼 SQL，工具层无校验——调用方必须自建列名白名单映射（fleetService.ts:53-57 为正确示范，02）

### ARCH（架构）
- ARCH-01：async/await 一律；三层 Routes→Services→DB 不得越界
- **ARCH-02（新）**：MCP 工具 handler 必须走 deps 注入的 Service 层，禁止触达 DB；对 Server 层零抛出（catch 全部转 toolErrorResult）
- **ARCH-03（新）**：双前缀 /api 与 /api/v1 是活契约（Deprecation/Sunset 90 天头）；但 cache 与 audit 的匹配字面量停在 /api/*——**v1 路径缓存全失、审计全不写**（D-1/D-2 真实缺陷，修复基准改 req.originalUrl）
- **ARCH-04（新）**：中间件猴补丁叠加顺序即行为契约（cache :221 先包 res.json，audit :329 后包；改动 index.ts 顺序会改变包装层次，02）

### QUAL（质量/测试）
- QUAL-05：改协议的实现必须同步测试断言（Blob 包装 sendBeacon 案例）
- QUAL-06：登录态持久化缺失致 admin 刷新踢登录+getUser 不存在致白屏→统一 useAuthStore
- QUAL-19：组件测试断言必须落在真实渲染产物；props 名对不上查 defineProps（modelValue≠show）
- QUAL-20：fake timers 下 trigger() 后必须 await nextTick() 再断言
- QUAL-21：漏斗起点埋点被提前 return 跳过——埋点要测"首帧即发"
- QUAL-22：覆盖率先排序再动手（0% 整文件 > 散点；明确不追的文件从分母剔除）
- **QUAL-23（新）**：单测用假对象绕过真实中间件语义=掩盖缺陷——auditLogger 测试手造 `req.url='/api/members'` 而 Express 实际剥前缀，导致生产审计从未写库且全绿（02 D-2）；测中间件必须走真实 app 挂载
- **QUAL-24（新）**："测试全绿"声明必须绑定 Node 版本（DBG-24：CI Node20 免疫、本地 Node≥25 挂）
- **QUAL-25（新）**：错误被吞+静默降级组合是排查黑洞——embed 失败仍计 success、写 embedding=NULL 被检索永久跳过（03）；降级路径要可观测（日志/metrics/health 三选一）

### DBG（调试）
- DBG-14：kill npx 前缀进程后子进程残留占端口——重启前 netstat 找 PID
- DBG-15：pg0 内嵌 postgres 与镜像 ABI 不匹配→无日志崩溃循环；抓手=卷内 start.log 时间戳+手跑 pg_ctl
- DBG-16：paginatedQuery countFrom 与别名 WHERE 冲突（Unknown column）；多对一 JOIN 省略 countFrom
- DBG-17：Service 字段与 DDL 脱节→新字段必须 schema.ts+存量 ALTER 两步
- DBG-18：ioredis maxRetriesPerRequest 连挂死 Redis 拖 16s；curl 计时+docker ps 定位
- DBG-19：双库分叉排查从"运行中进程实际连接端口"入手，勿盲信 env/记忆
- DBG-20：时间戳双重除 1000→1970 年+冷却失效；toUnixSeconds 统一+单测锁量级
- DBG-21：ts-jest ESM jest.mock+动态 import 炸；改静态导入或 deps 注入
- DBG-22：多文件改完必跑 typecheck（测试加载失败=语法错信号）
- DBG-23：vitest --coverage 删旧目录被沙箱拦；reportsDirectory 指临时目录
- DBG-24：Node≥25 内置 webstorage 遮蔽 jsdom；NODE_OPTIONS=--localstorage-file
- DBG-25：脚本不加载 .env→连错库；dotenv.config 必须先于任何读 env 的 import（**静态 import 提升会破坏时序→必须 await import**，ingest.ts:13-20 / pgMigrate.ts:10-17）
- **DBG-26（新）**：配置项可能是死的——requestTimeoutMs/embeddingDim/models.embedding 定义后全链零消费（03 复核 grep 确认）；接线新 env 前先 `grep -rn 变量名 server/src` 验证消费点
- **DBG-27（新）**：同一语义两处字面量必漂移——SSE 截断 500（trace 预览）vs RESULT_PREVIEW_LIMIT 2000（回填）不同源；protocolVersion 常量 vs client 写死字面量（03）

### ENG（工程）
- ENG-04：CSS 变量 CI lint（scripts/css-var-lint.mjs：默认查 broken exit1；--strict 加查 deprecated；deprecated 区间靠 @deprecated-aliases 注释块）
- ENG-05：依赖版本锁定；overrides 修传递依赖 CVE 有实战（js-yaml/nanoid/fast-uri/brace-expansion）
- ENG-06：heapUsed/heapTotal 不适合固定阈值告警→用 RSS
- ENG-07：规则引擎 extract 必须防御非有限值；单规则 try/catch 隔离
- ENG-08：window 监听必须成对 onUnmounted 摘除
- **ENG-09（新）**：query() vs execute() 选择有硬约束——`LIMIT ? OFFSET ?` 必须 query（mysql2 预处理报 Incorrect arguments）；**事务内 conn.execute 不带 LIMIT 才安全**；normalizeParams 的 ISO→Date 归一只走 query/queryWithTiming 入口（02）
- **ENG-10（新）**：DDL 双轨（schema.ts × knex migrations）无自动同步——加表加列两边都要改；init.ts 建表不写 knex_migrations，status 可能与实库分叉（02）

### ENV / PM
- ENV-01：.env 端口与容器拓扑会漂移；覆盖式启动参数优于改文件；AI env 只在 server/.env.example（根 .env.example 无 AI 段且 /ai→3002 代理目标无对应后端——误导项，03）
- PM-03：CHANGELOG 记根因；PM-04：门禁可量化、实测≥目标才上调
- **PM-05（新）**：单人项目 git 重建史（v1.6.4 快照重建、旧历史在远程 backup/pre-rebuild-20260728 分支）——**任何"全绿/已推送"声明要核对远程 HEAD**

### 技术债（TD，选摘活跃项）
| 编号 | 内容 | 状态 |
|:--|:--|:--|
| TD-13 | CSS 变量 deprecated 引用迁移（曾 109 处） | 进行中（ENG-04 守护） |
| TD-14/15/19 | AI 前端测试/招募官 E2E/Home 隔离 | ✅ 完成 |
| TD-25/26/27 | 路由守卫未等待/双重 AdminLayout/pagination 兜底 | ✅ 完成 |
| TD-28 | 测试环境 webstorage 兜底（DBG-24） | ✅（setup.js 兜底状态待 04 核实） |
| TD-29/30 | 版本对齐/文档失真修正 | ✅（08-31 批次） |
| AI-DEP-2 | 生产 AI 环境变量注入（PGVECTOR_URL/REDIS_URL/LLM keys/MONITOR_WEBHOOK_URL 清单） | 📋 归入 M2 |
| **TD-31（新）** | D-1 缓存 v1 路径失效 + D-2 审计不写库（修复基准 originalUrl+真实链路测试） | 🔴 建议 P1 |
| **TD-32（新）** | LLM 上游无超时（requestTimeoutMs 接线） | 🔴 建议 P1（AI 侧最高优先级） |
| **TD-33（新）** | mcpDisabled 永久锁无回探 + health 不可见 | 🟡 |
| **TD-34（新）** | adminLimiter/queryWithTiming/startCleanup 死代码（接线或删除） | 🟡 |
| **TD-35（新）** | Swagger 0 注解+生产不挂载（文档空壳决策待拍板） | 🟢 |
| **TD-36（新）** | seed 无管理员账号、注册硬编码 member——admin 只能改库创建（运维文档需固化 SQL） | 🟡 |
| **TD-37（新）** | init/seed 幂等判据不同表（members vs users）+ 种子表无 UNIQUE | 🟡 |
| **TD-38（新）** | reset-db 名不符实（不清库不重灌，仅幂等建表） | 🟡 改名或补实现 |

## 4. Deleted Dead Code / 幽灵引用备忘

- `scripts/write-endpoints-probe.mjs`：project_memory.md 引用，**盘上已不存在**（本次核验）——历史引用保留但不要再当现工具用
- README 结构树列的 AIService.js/PriorityQueue.js/ResourceMonitor.js/wsService.js/useAI.js/useWebSocket.js/useEffectQuality.js：**均不存在**（旧设计残留，00 §2）
- adminLimiter：导出但无调用点（activityLogs 是 inline 复刻）——改限流两处同步
- pool.ts insert/update/remove/queryWithTiming：定义无调用点
- MemoryCache.startCleanup/stopCleanup/setCacheRules：无调用点

## 5. 记忆维护协议（AGENTS.md 摘录+强化）

触发更新：会话结束/架构决策/重大变更/经验教训/里程碑。顺序：project_memory.md（进度/AD/Change Log/Lessons）→ 判断跨项目性 → user_profile.md（SEC/ARCH/QUAL/DES/DBG 标签库/技术栈/项目索引）→ 原则：**过时直接改，不累积历史版本；每次更新必须落盘文件，口头总结不算**。
本次新增：知识库 docs/knowledge/00~06 为"可复用深度记忆"，project_memory.md 保持"热记忆"角色；两者冲突时以代码与本文档实证为准并回头修。
