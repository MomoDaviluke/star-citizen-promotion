# Stellar Nexus 全栈评审

建议暂缓上线。默认发布构建会让未送达的申请显示成功，两份生产依赖树也都未通过项目的审计门槛。先验证申请在同一份发布产物中真正落库，再处理身份、隐私、数据一致性和后台验收。

2026-12-12 · v1.9.0 · main / bffa266 加当前工作区。包含尚未提交的改动与新增文件。隔离副本与原工作区中 427 个源码、测试、迁移及公共资源文件逐一比对，差异为 0。此次只做评审，没有修改业务代码或部署。

## 验证结果

| 检查 | 结果 | 依据 |
|---|---|---|
| 前端单测 | 643 / 643 通过 | 56 个文件。语句 85.17%，分支 73.68%，函数 74.74%，行 87.44%。 |
| 后端单测 | 727 / 727 通过 | 64 个套件。语句 84.31%，分支 81.84%，函数 89.88%，行 84.31%。入口装配不在 Jest 覆盖率分母。 |
| 类型、构建、静态检查 | 两端通过 | 分别运行 typecheck、build、lint。前端 227 条警告，后端 25 条，均为 0 错误。前端另有组件测试指令解析告警。 |
| Chromium | 64 通过，1 失败 | 启用 API 的生产构建，2 个 worker，0 跳过。真实后端公开读取用例通过，首页统计中断用例失败，见 R27。部分场景使用仓库的模拟接口。 |
| 服务与数据库 | 本地启动成功 | 一次性 MySQL 8、Redis 7。Knex 首批 12 个迁移完成，随后执行内置建表脚本。真实注册、个人资料修改、申请提交和进度读取另测。 |
| 离线运行 | 单独实测 | 仓库 E2E 禁用 Service Worker。另开浏览器上下文，确认激活后缓存中无 API 条目，启用 API 的申请页断网提交显示失败。 |
| 容器配置 | 语法通过 | 默认与 production 组合均通过配置校验。Nginx 1.27 使用临时自签证书通过 nginx -t，提示旧 HTTP/2 写法、自签证书无签发链。未运行全套生产服务。 |

已复核此前改动。两套路由共用注册、登录和刷新限流。进度响应只保留状态和时间，带 no-store。PWA 网络策略已生效，审计日志也能入库。旧清单中关于认证限流缺失、审计完全不写入的结论不再沿用。代理配置、字段隔离和审计范围仍需处理。

## 修复顺序

1. 先给 R01 补发布产物回归，再修写入逻辑。CI 用同一份构建产物做成功、拒绝和离线验收，并修正 R27 的统计拦截地址。
2. 处理 R02、R06，复查依赖和构建输入。然后处理 R03–R07 与 R23–R24 中的会话、隐私、代理和审计边界。
3. 用真实 MySQL 和 Redis 回归申请去重、时间、分页、日历、缓存、监控及 AI，先把复现变成失败测试。明确哪些后台内容应同步到公开站点。
4. 用包含必要新增文件的候选提交重新构建。在预发布环境验证 HTTPS 反代、限流隔离、数据库恢复、证书更新、模型降级及人工验收，再决定是否上线。

以下 30 项按修复主题归组。优先级反映业务影响与当前发布条件，不代表 30 个安全漏洞。实测来自本地隔离环境，模拟实测使用替身，组合实测将真实模块与测试数据接在一起，审阅表示根据源码或配置推断。

## P0 · 发布阻断（2 项）

### R01 · 招募 · 默认生产构建显示提交成功，实际没有发送申请

**实测**　不带本机环境文件构建，在 390px 的 Chromium 提交有效表单，成功面板出现、输入被清空，申请 POST 为 0 次。相同操作在 VITE_USE_API=true 产物中发出 1 次 POST，模拟 503 时保留输入。两份 Dockerfile 都没注入这个开关，CI 只在 E2E 重新构建时显式开启。

**建议与验收**　生产写入必须走真实服务，模拟模式只供明确的演示环境使用。用同一份待发布产物验证 201 后数据库新增一条且可查进度，断网或 503 保留输入且不报成功。

[src/services/dataService.js:13](../../src/services/dataService.js#L13) · [src/services/dataService.js:173](../../src/services/dataService.js#L173) · [src/views/Join.vue:348](../../src/views/Join.vue#L348) · [Dockerfile:22](../../Dockerfile#L22) · [Dockerfile.nginx:22](../../Dockerfile.nginx#L22) · [.github/workflows/ci.yml:188](../../.github/workflows/ci.yml#L188) · [Vite 构建时环境变量](https://vite.dev/guide/env-and-mode)

### R02 · 依赖 · 两份生产依赖树均未通过现有安全门槛

**实测**　按 CI 高危阈值分别检查两个锁文件，退出码均为 1。前端 3 个高危包条目，后端 2 个严重、8 个高危、6 个中危。后端两个严重条目分别经 Express 和 swagger-jsdoc 引入。

**建议与验收**　先更新运行期直接依赖和锁文件，逐项核对 overrides 的固定版本，隔离文档工具链。干净安装后分别重跑审计、类型检查、测试和构建。分级及适用性见下表。

[package-lock.json:12685](../../package-lock.json#L12685) · [package-lock.json:11384](../../package-lock.json#L11384) · [server/package-lock.json:3805](../../server/package-lock.json#L3805) · [server/package-lock.json:7313](../../server/package-lock.json#L7313) · [server/package.json:96](../../server/package.json#L96) · [.github/workflows/ci.yml:301](../../.github/workflows/ci.yml#L301) · [.github/workflows/ci.yml:310](../../.github/workflows/ci.yml#L310) · [npm 审计及退出码](https://docs.npmjs.com/cli/v11/commands/npm-audit/)

## P1 · 高优先级（16 项）

### R03 · 隐私 · 申请进度与 AI 会话信息进入 URL 和日志

**实测＋审阅**　进度查询已缩减为状态和时间并设置 no-store，但仍凭邮箱查询。隔离日志中确认记录了测试邮箱所在的完整 URL。招募推荐使用会话标识作查询参数，画像随页面跳转，页面埋点和性能上报都保留完整地址。详情响应还应区分申请人和审核人可见字段。

**建议与验收**　改用私密查询凭据或已验证的账号归属，审核备注仅给管理端。把会话信息移出 URL，入口日志、异常、埋点统一使用路由模板。用虚拟标记检查各层日志无明文。

[server/src/routes/applications.ts:41](../../server/src/routes/applications.ts#L41) · [server/src/routes/applications.ts:67](../../server/src/routes/applications.ts#L67) · [server/src/middleware/requestId.ts:23](../../server/src/middleware/requestId.ts#L23) · [src/composables/useAiRecruiter.js:126](../../src/composables/useAiRecruiter.js#L126) · [src/components/ai/RecruiterTerminal.vue:226](../../src/components/ai/RecruiterTerminal.vue#L226) · [src/router/index.js:239](../../src/router/index.js#L239) · [src/composables/useWebVitals.js:64](../../src/composables/useWebVitals.js#L64) · [OWASP 日志最小化](https://cheatsheetseries.owasp.org/cheatsheets/Logging_Cheat_Sheet.html)

### R04 · 会话 · 退出、改密和令牌续期没有统一的失效规则

**审阅**　注册、登录和刷新设置 HttpOnly Cookie，同时向浏览器 JSON 返回令牌。退出清理 Cookie，改密只更新密码哈希，服务端未见会话撤销状态。Compose 默认令牌 30 天，Cookie 7 天，刷新又要求原令牌仍有效。

**建议与验收**　浏览器响应只保留必要用户信息。确认其他客户端需求后分离凭据，统一有效期、轮换和撤销规则。验收退出、改密和到期后旧会话均按约定失效。

[server/src/routes/auth.ts:49](../../server/src/routes/auth.ts#L49) · [server/src/routes/auth.ts:117](../../server/src/routes/auth.ts#L117) · [server/src/services/authService.ts:168](../../server/src/services/authService.ts#L168) · [server/src/middleware/auth.ts:30](../../server/src/middleware/auth.ts#L30) · [server/src/config/index.ts:104](../../server/src/config/index.ts#L104) · [docker-compose.yml:66](../../docker-compose.yml#L66) · [OWASP 会话失效](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html)

### R05 · 部署 · 反向代理后的用户地址判定不一致

**审阅**　限流、审计依赖 Express 的 req.ip，应用未配置受信代理。按模板经 Nginx 转发时，不同用户可能共用代理地址和额度。指标与 WebSocket 又采用另一套取值逻辑。Compose 将后端绑定在回环地址，模板没有公开代理指标端点，未推断公网可达。

**建议与验收**　限定可信代理来源，统一 HTTP、指标与 WebSocket 地址解析。用两名测试用户经预发布代理验证日志、限流彼此独立，指标只向指定采集端开放。

[server/src/index.ts:72](../../server/src/index.ts#L72) · [server/src/middleware/rateLimiters.ts:22](../../server/src/middleware/rateLimiters.ts#L22) · [server/src/middleware/metrics.ts:77](../../server/src/middleware/metrics.ts#L77) · [server/src/websocket.ts:84](../../server/src/websocket.ts#L84) · [nginx.conf.tmpl:129](../../nginx.conf.tmpl#L129) · [docker-compose.yml:52](../../docker-compose.yml#L52) · [Express 反向代理配置](https://expressjs.com/en/guide/behind-proxies/)

### R06 · 部署 · Docker 构建上下文会带入本机环境文件和数据

**占位文件实测**　用空标记复刻目录并套用原 .dockerignore，Docker 仍复制了子目录环境文件、根目录环境备份和 server/data 下的数据库标记。后端构建阶段又作为迁移镜像使用。未把真实文件送入构建，未检查线上镜像。

**建议与验收**　在各层目录统一排除私有环境、备份和数据，改成按需复制源码。重跑占位构建，检查构建、迁移及运行镜像都不含标记。

[.dockerignore:28](../../.dockerignore#L28) · [Dockerfile:22](../../Dockerfile#L22) · [Dockerfile:38](../../Dockerfile#L38) · [Dockerfile.nginx:22](../../Dockerfile.nginx#L22) · [docker-compose.yml:15](../../docker-compose.yml#L15) · [Docker 构建上下文](https://docs.docker.com/build/concepts/context/)

### R07 · 会话 · 多个请求同时过期时，部分页面会一直等待

**模拟实测**　两个并发请求同时收到 401，刷新失败后首个请求拒绝，另一个仍处于等待，过期事件派发两次。等待队列仅在刷新成功时清理。冷启动还观察到两次用户信息请求，入口和路由守卫分别发起初始化。

**建议与验收**　让调用方共享同一个初始化或刷新 Promise，失败时全部结束并清空等待者，只发一次过期事件。覆盖超时、刷新成功及失败，后续登录不应重放旧请求。

[src/services/http.js:144](../../src/services/http.js#L144) · [src/main.js:81](../../src/main.js#L81) · [src/router/index.js:213](../../src/router/index.js#L213) · [src/stores/auth.js:38](../../src/stores/auth.js#L38)

### R08 · 招募 · 24 小时重复申请限制在并发时失效

**实测**　在一次性 MySQL 中对同一个虚拟邮箱并行调用两次提交服务，两个事务都成功，库内出现两条记录。事务内先查询后插入，邮箱只有普通索引。创建响应另有字段映射问题，实收只有 id、status，缺少约定的 createdAt。

**建议与验收**　按规范化邮箱串行判断滚动 24 小时窗口，配合提交幂等控制。并发只生成一条，窗口外允许再次申请。统一创建时间映射并验证真实响应。

[server/src/services/applicationService.ts:119](../../server/src/services/applicationService.ts#L119) · [server/src/routes/applications.ts:102](../../server/src/routes/applications.ts#L102) · [server/src/database/schema.ts:88](../../server/src/database/schema.ts#L88) · [server/migrations/20240101000005_create_applications_table.js:21](../../server/migrations/20240101000005_create_applications_table.js#L21)

### R09 · 后台 · 申请翻页回到第一页，加载失败显示成没有记录

**组合实测**　用 22 条模拟记录和真实分页中间件测试。页面发送 offset，后端只读取 page，点下一页仍为 1–20 / 22。搜索和状态筛选只作用于当前页。列表请求返回 503 时，服务包装成成功空数组，页面显示“暂无申请记录”。

**建议与验收**　统一页码和筛选参数，由服务端筛选后计数，按时间和 ID 稳定排序。第二页只显示余下两条，跨页搜索可找到末条。故障时给出重试提示并保留上次结果。

[src/views/admin/ApplicationsAdmin.vue:219](../../src/views/admin/ApplicationsAdmin.vue#L219) · [src/views/admin/ApplicationsAdmin.vue:245](../../src/views/admin/ApplicationsAdmin.vue#L245) · [src/services/dataService.js:273](../../src/services/dataService.js#L273) · [server/src/middleware/pagination.ts:29](../../server/src/middleware/pagination.ts#L29) · [server/src/routes/applications.ts:24](../../server/src/routes/applications.ts#L24)

### R10 · 后台 · 仪表盘始终显示四个零，站点设置保存后不回读

**模拟实测**　统计服务返回 stats 和 summary，仪表盘却检查已被移除的 success 字段。模拟有 8 名成员和 22 份待审申请，卡片全为 0，最近申请有 5 条。待审数还取了这一页的长度，趋势是常量。保存站点名称后重载未请求设置，开关也没有对应运行逻辑。

**建议与验收**　统一返回结构，待审数取筛选后的总数，无来源的趋势隐藏。设置需回读并验证实际行为，尚未生效的开关应明确标示。

[src/services/dataService.js:31](../../src/services/dataService.js#L31) · [src/views/admin/Dashboard.vue:143](../../src/views/admin/Dashboard.vue#L143) · [src/views/admin/Settings.vue:151](../../src/views/admin/Settings.vue#L151) · [server/src/services/settingsService.ts:4](../../server/src/services/settingsService.ts#L4) · [src/config/site.config.js:192](../../src/config/site.config.js#L192)

### R11 · 数据 · 容器中新申请的时间比实际早 8 小时

**实测**　默认 MySQL 8 容器的会话使用 UTC，连接池按 +08:00 解读时间。刚提交的申请查询结果相差 480 分钟。该结论只适用于验证过的时区组合，不能据此批量修正历史数据。

**建议与验收**　统一数据库会话、驱动与 API 的时区，界面负责本地化。对同一已知时刻在 UTC 和上海时区环境做写入、查询、渲染往返测试。

[server/src/config/index.ts:133](../../server/src/config/index.ts#L133) · [server/src/database/pool.ts:36](../../server/src/database/pool.ts#L36) · [server/src/database/schema.ts:100](../../server/src/database/schema.ts#L100) · [server/src/services/applicationService.ts:96](../../server/src/services/applicationService.ts#L96) · [src/views/ApplicationStatus.vue:175](../../src/views/ApplicationStatus.vue#L175)

### R12 · 日历 · 创建活动能成功，同一格式编辑时间却失败

**实测**　页面把时间转成 ISO 字符串。创建经过公共参数转换，编辑直接交给事务连接执行。相同格式在 MySQL 8 上创建后可读，编辑报 ER_TRUNCATED_WRONG_VALUE。另有创建时校验了 status 却固定保存 upcoming 的问题。

**建议与验收**　创建和更新共用时间转换与校验，检查结束时间晚于开始时间。以带毫秒和时区的输入完成新建、改期、清空结束时间及状态回读。

[src/views/Calendar.vue:561](../../src/views/Calendar.vue#L561) · [src/services/calendarService.js:152](../../src/services/calendarService.js#L152) · [server/src/database/pool.ts:63](../../server/src/database/pool.ts#L63) · [server/src/services/eventService.ts:133](../../server/src/services/eventService.ts#L133) · [server/src/services/eventService.ts:162](../../server/src/services/eventService.ts#L162)

### R13 · 日历 · 取消编辑后新建会带入旧活动，删除确认框打不开

**模拟实测**　取消只隐藏表单，创建按钮只打开它，实测重新打开仍显示“编辑任务”和旧标题。删除确认传入 show，而组件读取 modelValue，点击后确认框数量为 0。报名后列表已变为取消报名，详情仍显示报名参加。

**建议与验收**　创建、取消和关闭都重置编辑标识，统一弹窗绑定，详情按 ID 读取最新记录。用真实组件验证取消后创建走新增、确认前无删除、报名状态在两处同步。

[src/views/Calendar.vue:57](../../src/views/Calendar.vue#L57) · [src/views/Calendar.vue:245](../../src/views/Calendar.vue#L245) · [src/views/Calendar.vue:331](../../src/views/Calendar.vue#L331) · [src/views/Calendar.vue:522](../../src/views/Calendar.vue#L522) · [src/components/common/BaseModal.vue:10](../../src/components/common/BaseModal.vue#L10) · [src/stores/calendar.js:145](../../src/stores/calendar.js#L145)

### R14 · 缓存 · 兼容接口可能把 404 缓存成下一次的 200

**实测**　隔离后端连续读取同一条不存在的测试活动，兼容接口先为 404，第二次为 200 且正文仍表示失败。v1 两次都是 404。统计接口也只有兼容路径命中缓存。缓存写入未筛选状态，失效操作发生在写请求完成前。

**建议与验收**　只缓存明确公开的成功读取，统一版本路径和缓存键，在事务提交后失效。重复读取缺失资源始终是 404，成功修改后两套路径立即读到相同数据。

[server/src/index.ts:221](../../server/src/index.ts#L221) · [server/src/middleware/cache.ts:38](../../server/src/middleware/cache.ts#L38) · [server/src/middleware/cache.ts:210](../../server/src/middleware/cache.ts#L210) · [server/src/middleware/cache.ts:244](../../server/src/middleware/cache.ts#L244) · [server/src/middleware/cache.ts:273](../../server/src/middleware/cache.ts#L273)

### R15 · 监控 · 连接池有实际连接时，监控仍返回全零

**实测**　在 mysql2 3.18.2 取出 1 个连接并成功 ping，实际池有 1 个连接，getPoolStatus 报总数、活跃数均为 0，释放后空闲也为 0。统计读错了 Promise 包装层，等待数告警同样依赖它。启动还提示 maxIdleTime 无效。

**建议与验收**　使用可靠的连接池指标来源，无法读取须标为未知。分别覆盖借出、排队、归还和连接探测失败时的释放路径，并核验管理面板和指标端点。

[server/src/database/pool.ts:32](../../server/src/database/pool.ts#L32) · [server/src/database/pool.ts:200](../../server/src/database/pool.ts#L200) · [server/src/database/pool.ts:242](../../server/src/database/pool.ts#L242) · [server/src/monitoring/collector.ts:282](../../server/src/monitoring/collector.ts#L282) · [server/src/monitoring/alertEngine.ts:75](../../server/src/monitoring/alertEngine.ts#L75)

### R16 · 监控 · 告警筛选、回报翻页和审计筛选结果不可靠

**实测**　浏览器把筛选项都序列化成单个 params 字段，服务端读取顶层参数，告警状态、请求 ID 和偏移量不生效。另测真实 MySQL，审计日志无筛选可读，加 action 后计数 SQL 报 Unknown column 'a.action'，因为计数查询缺少表别名。

**建议与验收**　直接传平铺查询参数，共用列表和计数查询的表别名。核对实际 URL、跨页记录不重复、按操作和用户筛选时的总数。

[src/services/monitorService.js:54](../../src/services/monitorService.js#L54) · [src/services/http.js:200](../../src/services/http.js#L200) · [src/views/admin/Monitor.vue:436](../../src/views/admin/Monitor.vue#L436) · [server/src/routes/monitor.ts:175](../../server/src/routes/monitor.ts#L175) · [server/src/routes/monitor.ts:282](../../server/src/routes/monitor.ts#L282) · [server/src/services/activityLogService.ts:77](../../server/src/services/activityLogService.ts#L77)

### R17 · AI · 招募官在服务故障时丢掉输入，Agent 偶尔丢回答

**模拟实测**　模拟建会话 503，用户发送后输入被清空，实际聊天请求为 0，页面没有错误提示。普通对话收到 SSE error 事件也无提示。Agent 把事件类型存在单次读取循环内，同一事件整块到达能显示，拆成两块后文本消失。

**建议与验收**　会话就绪前保留草稿，检查 HTTP 状态与会话返回值，显式处理错误。按完整 SSE 事件解析，测试任意分片、重试、断开、取消和结束。

[src/composables/useAiRecruiter.js:37](../../src/composables/useAiRecruiter.js#L37) · [src/composables/useAiRecruiter.js:89](../../src/composables/useAiRecruiter.js#L89) · [src/composables/useMcpAgent.js:86](../../src/composables/useMcpAgent.js#L86) · [src/components/ai/RecruiterTerminal.vue:175](../../src/components/ai/RecruiterTerminal.vue#L175) · [src/components/ai/RecruiterTerminal.vue:204](../../src/components/ai/RecruiterTerminal.vue#L204) · [MDN 事件流格式](https://developer.mozilla.org/en-US/docs/Web/API/Server-sent_events/Using_server-sent_events)

### R18 · AI · 模型配置、超时和流式降级未贯通

**模拟实测＋审阅**　Compose 仍转发旧供应商变量，后端通用槽位读取 LLM_CHAT、LLM_EMBED 和 LLM_FALLBACK 相关变量。超时配置未传入实际调用。模拟主服务首次迭代报可重试错误，只访问了主服务，因为降级逻辑在拿到生成器后已返回。

**建议与验收**　对齐配置并在启动时只报告各槽位是否启用。将超时、断连取消传到模型调用，首段输出前可切换服务，已输出后明确提示中断。用本地替身验证。

[docker-compose.yml:85](../../docker-compose.yml#L85) · [server/src/config/ai.ts:45](../../server/src/config/ai.ts#L45) · [server/src/config/ai.ts:95](../../server/src/config/ai.ts#L95) · [server/src/services/ai/llmService.ts:41](../../server/src/services/ai/llmService.ts#L41) · [server/src/services/ai/providers/index.ts:47](../../server/src/services/ai/providers/index.ts#L47) · [server/src/routes/ai.ts:143](../../server/src/routes/ai.ts#L143)

## P2 · 后续修正（12 项）

### R19 · 账号 · 改用户名被空头像拦住，注册后的登录状态不同步

**实测＋审阅**　新注册用户仅改名，页面把空头像一并提交，接口返回 400 并指出 avatar，页面没有错误提示。页面直接调用服务，也没更新 Pinia。注册返回 201 并设置 Cookie，但注册动作没有像登录一样更新用户状态。首页主导航和页脚缺少账号入口。

**建议与验收**　未填写的头像不发送，明确清除头像的语义。资料和改密失败时显示可执行提示。注册成功即同步登录态，验证无需刷新也能进入个人中心。

[src/views/Profile.vue:172](../../src/views/Profile.vue#L172) · [src/views/Profile.vue:187](../../src/views/Profile.vue#L187) · [src/views/Profile.vue:216](../../src/views/Profile.vue#L216) · [server/src/routes/auth.ts:85](../../server/src/routes/auth.ts#L85) · [src/stores/auth.js:64](../../src/stores/auth.js#L64) · [src/components/layout/SiteHeader.vue:87](../../src/components/layout/SiteHeader.vue#L87)

### R20 · 后台 · 设置页承诺的数据库重置和清缓存范围不准确

**审阅**　界面声称会清空数据，后端实际调用建表和条件填充逻辑，已有成员时会跳过。清缓存只清本进程 HTTP 缓存。启动按成员表判定是否填充，独立种子脚本按用户表判定，CI 用 Knex，Compose 走另一份建表逻辑。

**建议与验收**　先下线或准确重命名误导性操作，避免直接补成清库。统一迁移入口和初始化判据，在空库、旧库和重复运行时核对结构及数据不变。

[src/views/admin/Settings.vue:105](../../src/views/admin/Settings.vue#L105) · [server/src/routes/admin.ts:23](../../server/src/routes/admin.ts#L23) · [server/src/database/init.ts:59](../../server/src/database/init.ts#L59) · [server/src/database/init.ts:175](../../server/src/database/init.ts#L175) · [server/src/database/seed.ts:59](../../server/src/database/seed.ts#L59) · [docker-compose.yml:34](../../docker-compose.yml#L34) · [.github/workflows/ci.yml:218](../../.github/workflows/ci.yml#L218)

### R21 · 内容 · 后台维护的数据与公开页面有两套来源

**实测＋审阅**　活动展示读静态 projectCatalog，舰船详情与列表读本地 shipDatabase。后台项目写数据库，MCP 从服务读取，内容可能不同。另在 MySQL 实测新增成员和飞行员传入 inactive，均落为 active。

**建议与验收**　确认哪些内容是独立编辑的精选资料，并在后台标明影响范围。可编辑内容应可回读，创建和更新使用同一套状态枚举，非活跃记录按业务约定展示。

[src/views/Projects.vue:53](../../src/views/Projects.vue#L53) · [src/views/Fleet.vue:63](../../src/views/Fleet.vue#L63) · [src/views/admin/ProjectsAdmin.vue:126](../../src/views/admin/ProjectsAdmin.vue#L126) · [server/src/mcp/tools.ts:62](../../server/src/mcp/tools.ts#L62) · [server/src/services/memberService.ts:78](../../server/src/services/memberService.ts#L78) · [server/src/services/pilotService.ts:79](../../server/src/services/pilotService.ts#L79)

### R22 · 日历 · 日历只取最早一页，导出路径也不兼容

**实测＋审阅**　页面不带范围取活动，默认 50 条按开始时间升序，切月不重新取数。导出服务把 responseType 当成 URL 参数，收到模拟的 200 日历文本后仍按 JSON 解析并报错。达到 100 条时，截断提示包含 Node 拒绝的响应头字符，实测 ERR_INVALID_CHAR。

**建议与验收**　按可见日期范围取全数据，按需翻页。提供文本或 Blob 下载方法，改用可编码的截断标记。覆盖第 51 条、跨月和 100 条导出。

[src/views/Calendar.vue:480](../../src/views/Calendar.vue#L480) · [src/stores/calendar.js:89](../../src/stores/calendar.js#L89) · [server/src/routes/events.ts:48](../../server/src/routes/events.ts#L48) · [server/src/routes/events.ts:63](../../server/src/routes/events.ts#L63) · [server/src/services/eventService.ts:70](../../server/src/services/eventService.ts#L70) · [src/services/calendarService.js:219](../../src/services/calendarService.js#L219) · [src/services/http.js:87](../../src/services/http.js#L87)

### R23 · 隐私 · 公开日历和设置接口缺少清晰的公开字段清单

**审阅**　活动返回创建人和参与者标识，详情还逐个显示参与者 ID。设置读接口返回整张键值表。没有证据表明当前表中存放了密钥。哪些身份信息应公开仍需按业务用途确定。

**建议与验收**　公开日历优先只返回参与人数和必要的本人状态。公开设置用固定字段清单，内部配置分离。分别验收访客、成员和管理员的返回字段。

[server/src/services/eventService.ts:70](../../server/src/services/eventService.ts#L70) · [server/src/routes/events.ts:63](../../server/src/routes/events.ts#L63) · [src/views/Calendar.vue:286](../../src/views/Calendar.vue#L286) · [server/src/routes/settings.ts:15](../../server/src/routes/settings.ts#L15) · [server/src/services/settingsService.ts:4](../../server/src/services/settingsService.ts#L4)

### R24 · 审计 · 写入已恢复，关键操作和新建对象仍难追溯

**实测＋审阅**　隔离库查到了注册、资料更新和申请创建日志，已排除旧报告的“零写入”。但新建申请记录的 entity_id 为空。当前映射未覆盖设置、活动、舰船及管理操作，通用 POST 分类也不能准确描述登录和退出。

**建议与验收**　为关键操作定义事件名称和结果。只提取成功响应中的必要对象 ID，失败保留分类，避免写入请求正文。验收两套路由各写一次且可定位对象。

[server/src/index.ts:317](../../server/src/index.ts#L317) · [server/src/middleware/auditLogger.ts:16](../../server/src/middleware/auditLogger.ts#L16) · [server/src/middleware/auditLogger.ts:36](../../server/src/middleware/auditLogger.ts#L36) · [server/src/middleware/auditLogger.ts:123](../../server/src/middleware/auditLogger.ts#L123)

### R25 · AI · 并发会话丢一轮消息，首轮问题被重复发送

**实测**　Redis 7 中两个并发追加均返回成功，最终只留下 1 个用户轮次。会话读改写缺少串行保障。用本地模型替身检查首轮上下文，收到 2 条相同用户问题，历史已含当前消息，拼装时又追加一次。

**建议与验收**　按会话串行或做原子更新，明确历史不含当前提问。并发两轮都应留存，首轮只出现一次问题，取消不写入未完成的回答。

[server/src/services/ai/sessionStore.ts:68](../../server/src/services/ai/sessionStore.ts#L68) · [server/src/services/ai/recruiterService.ts:82](../../server/src/services/ai/recruiterService.ts#L82) · [server/src/services/ai/ragService.ts:70](../../server/src/services/ai/ragService.ts#L70) · [server/src/services/ai/rag/promptBuilder.ts:61](../../server/src/services/ai/rag/promptBuilder.ts#L61)

### R26 · AI · Agent 对话埋点被后端拒绝

**实测**　本地浏览器对照中，页面事件返回 204，Agent 轮次事件返回 400。前端发送 agent_chat_turn，后端允许列表没有对应项。普通对话在未真正发送时也会上报轮次。

**建议与验收**　共享事件定义，区分尝试、成功与失败。验收两种模式各发一轮，核对真实接收端的状态和日志计数。

[src/components/ai/RecruiterTerminal.vue:204](../../src/components/ai/RecruiterTerminal.vue#L204) · [src/services/analyticsService.js:35](../../src/services/analyticsService.js#L35) · [server/src/routes/analytics.ts:17](../../server/src/routes/analytics.ts#L17) · [server/src/routes/analytics.ts:91](../../server/src/routes/analytics.ts#L91)

### R27 · 交付 · 首页失败用例拦截了旧地址，CI 验证范围也不完整

**实测＋审阅**　原用例拦截兼容地址，匹配 0 次，有真实后端时页面出现 3 个统计项。改为拦截实际 v1 地址的独立对照命中 1 次，503 时页面显示 0 项。CI 后端普通测试后上传覆盖率，未运行覆盖率命令。汇总任务不依赖 E2E，真实读接口用例在后端不可用时可跳过。

**建议与验收**　拦截实际请求并等待请求完成后再断言。让 E2E 验证交付产物，在 CI 中要求真实服务用例运行。补类型检查、覆盖率任务和结果汇总依赖。

[e2e/home.spec.js:84](../../e2e/home.spec.js#L84) · [src/services/http.js:22](../../src/services/http.js#L22) · [e2e/real-backend.spec.js:30](../../e2e/real-backend.spec.js#L30) · [.github/workflows/ci.yml:119](../../.github/workflows/ci.yml#L119) · [.github/workflows/ci.yml:255](../../.github/workflows/ci.yml#L255) · [.github/workflows/ci.yml:325](../../.github/workflows/ci.yml#L325)

### R28 · 运维 · 证书续期、前端缓存和监控配置缺少部署验证

**审阅**　证书续期目录与 Nginx 实际证书目录不同，编排里未见自动同步和重载。普通页面的 nosniff 值拼写有误。静态资源一年 immutable 也覆盖不带版本号的脚本和样式。告警通知读取的 MONITOR_WEBHOOK_URL 未由后端服务透传。

**建议与验收**　在预发布环境演练续期与重载、静态资源升级、告警投递、备份恢复。仅对带内容哈希的资源长期缓存，入口和更新脚本允许重新验证。

[nginx.conf.tmpl:83](../../nginx.conf.tmpl#L83) · [nginx.conf.tmpl:103](../../nginx.conf.tmpl#L103) · [nginx.conf.tmpl:173](../../nginx.conf.tmpl#L173) · [docker-compose.yml:85](../../docker-compose.yml#L85) · [docker-compose.yml:207](../../docker-compose.yml#L207) · [docker-compose.yml:259](../../docker-compose.yml#L259) · [server/src/index.ts:158](../../server/src/index.ts#L158)

### R29 · 体验 · 首次离线安装偏重，通用对话框缺少焦点管理

**实测＋审阅**　生产构建列出 117 个预缓存条目，约 17.97 MiB。单个 F8C.png 为 10,285,698 字节，占约 55%。真实 Chromium 缓存中确认包含它。通用弹窗只有关闭键监听，未见初始焦点、Tab 边界、关闭后焦点恢复及完整对话框语义。

**建议与验收**　大图按需缓存或换成压缩版本，按弱网首次安装衡量。弹窗补语义和焦点管理，键盘验证打开、循环、关闭和返回触发按钮。

[vite.config.js:79](../../vite.config.js#L79) · [src/components/common/BaseModal.vue:10](../../src/components/common/BaseModal.vue#L10) · [src/components/common/BaseModal.vue:221](../../src/components/common/BaseModal.vue#L221)

### R30 · 交付 · 本次通过构建的文件尚未全部纳入版本控制

**实测**　src、public、tests 有 44 个未跟踪文件，包含首页组件、样式、项目目录、图片、PWA 清理脚本和测试。本次构建包含这些文件，仅传递已跟踪文件的差异会漏项。

**建议与验收**　交付时逐项核对新增文件，排除本机配置与备份。用候选提交的干净检出重跑构建与验收。本次未暂存、提交或推送。

[src/views/Home.vue:79](../../src/views/Home.vue#L79) · [src/views/Projects.vue:53](../../src/views/Projects.vue#L53) · [src/main.js:25](../../src/main.js#L25) · [src/views/Join.vue:196](../../src/views/Join.vue#L196)

## 依赖审计明细

2026-12-12 使用 npm 官方 registry 对两份锁文件分别审计。表内是受影响包条目，包含传递影响，同一条公告可能对应多个包，生产行已包含在全量行内。没有验证线上可利用性。前端为静态 SPA，服务端渲染相关告警还需区分实际使用范围。

| 范围 | 严重 | 高危 | 中危 | 低危 | 合计 |
|---|---|---|---|---|---|
| 前端生产 | 0 | 3 | 0 | 0 | 3 |
| 后端生产 | 2 | 8 | 6 | 0 | 16 |
| 前端含开发 | 1 | 22 | 35 | 1 | 59 |
| 后端含开发 | 3 | 15 | 30 | 0 | 48 |

前端生产条目为 vue 3.5.29、@vue/server-renderer 3.5.29、source-map-js 1.2.1。后端严重条目为 Express 引入的 proxy-addr 2.0.7 和 swagger-jsdoc 依赖链上的 cross-spawn 7.0.6。高危条目为 ajv、body-parser、brace-expansion、compression、fast-uri、js-yaml、mysql2、ws。先核查直接运行的包，并复查被 overrides 固定的版本。未自动升级依赖。

## 复核条件与命令

Windows，Node 24.15.0，npm 12.2.1。隔离副本复用已安装依赖，未复制本机 .env 文件、数据库或证书。未执行全新 npm ci、远程 CI、外部模型或真实向量库验证、生产探测、攻击性测试、压力测试、跨浏览器和真机验收。使用的账号、申请、数据库与证书均为临时测试数据。

命令用于复核各自的门槛。先在不含本机配置的隔离副本准备依赖、临时数据库及测试服务。比较默认构建和显式启用 VITE_USE_API=true 的构建时分开输出目录。浏览器套件使用后者，预览端口 4173，代理指向隔离服务。只运行单测无法覆盖上述组合问题。

```powershell
npm run test:coverage
npm run typecheck
npm run lint
npm run build
npm audit --omit=dev --audit-level=high
npm audit --audit-level=high
npm --prefix server run test:coverage -- --runInBand --silent --verbose=false
npm --prefix server run typecheck
npm --prefix server run lint
npm --prefix server run build
npm --prefix server audit --omit=dev --audit-level=high
npm --prefix server audit --audit-level=high
npm run test:e2e -- --project=chromium --workers=2 --reporter=list
```
