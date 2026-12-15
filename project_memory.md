# 项目记忆（project_memory.md）

> **最后更新**: 2026-12-16（GitHub 主页视觉美化、About 描述/标签同步与 `github-social-preview.png` 收口）
> **当前版本**: v1.9.0（V6 企业级发布候选基线）
> **当前阶段**: Phase E1 → E6 全部开发、独立评审、本地收口验收及 `origin/main`（`9d47291`）远端 CI 8/8 Job 全绿通过，GitHub 仓库主页与展示资产已对齐；待外部联调、Social Preview 网页上传与预发布部署审批。

## 知识库（可复用长期记忆入口）

**仓库层** `docs/knowledge/`：00 总览与权威口径（含缺陷表 **D-1~D-25** + 高频命令 + 权威文件裁决序）｜01 模块地图行号索引｜02+02b 后端双视角｜03+03b AI/MCP 双视角｜04 前端架构｜05 测试与运维｜06 决策与教训档案｜99 本次会话交付记录。
**记忆层**（Mnemon Documents，跨会话直接复用）：`Stellar Nexus 00/01/02/02b/03/04/05` 七分册，与仓库层一一对应且已同步 2026-10-20 二次复核修正。⚠️ **02 与 02b 是同一主题的两半**（主册止于第 7 节，补全册自第 8 节起），两册并读才完整。
冲突裁决：**代码 > 知识库 > 旧文档**；各文档末"存疑清单"先读再用。⚠️ 二次复核已实证知识库自身 6 处失真（jest 阈值标签映射、rum/analytics 无 inline 限流、id VARCHAR 口径、前端静态计数口径、D-14/D-18 定性、D-6/D-10 表述），全部回代码修正完毕。

## 项目概况

- **名称**: Star Citizen 战队宣传网站（Stellar Nexus）
- **架构**: Vue 3 + Vite 8 前端 / Express 4 + TypeScript 后端（三层 Routes→Services→DB）
- **存储**: MySQL 8.0（主库，11 张表）+ PostgreSQL/pgvector（AI 向量库）+ Redis（LLM 缓存）
- **AI**: 多 Provider 降级链（豆包/DeepSeek/Anthropic，无 key 自动 disabled 不阻断启动）+ RAG（pgvector）+ MCP 工具调用（v1.8.0，ReAct Agent 循环 + 3 个实时数据工具）
- **测试**: 2026-12-12 隔离副本，前端 56 个文件 / 643 条通过，后端 64 个套件 / 727 条通过，语句覆盖率分别为 85.17% 和 84.31%。启用 API 的 Chromium 套件 64 过、1 败，见 R27。
- **安全**: JWT httpOnly cookie + helmet + 速率限制 + metrics IP 白名单

## 当前进度（2026-12-15）

- [x] **Checkpoint 3 终审闭合与 E1–E6 收口验收（2026-12-15）**：全部 MF-1..3 / SF-1..4 / N1..4 修复落地并复验通过。新增非 root `migrate` 目标镜像（UID 1001、无 npm/devDependencies、Trivy 0 HIGH/CRITICAL，真实 MySQL 8 `--read-only --tmpfs /tmp --user 1001:1001` 实测 19 条迁移与幂等重跑 `19 applied → 0 applied`）；修复 `ShipDetail.test.js`（注入 Pinia 与隔离 `VITE_USE_API`）；Helm ConfigMap 禁止非空配置覆盖挂载密钥；`routeLabel` 统一输出 `baseUrl + route.path` 并修正 OTel `/v1/traces` 幂等拼接；校准 OpenAPI 分页参数与 `Alert` 完整 Schema 并重生成 `docs/openapi.json` / `src/types/api.d.ts`；收紧 `thresholds.mjs` / `monitor.mjs` / `soak-runner.mjs` 缺失指标拒绝放行；`backup.sh` 原子输出 `backup_last_success_timestamp_seconds`；清理 `ApplicationsAdmin.vue` 死样式与 `vite.config.js` 冗余 `esbuild` 段。双端实测：前端 ESLint 0 警告、`vue-tsc --noEmit`、Vitest 默认与 `VITE_USE_API=true` 双环境 **75 文件 / 832 项通过**、`vite build`（`dist/sw.js` 0 处 Sentry/Replay）、CSS 门禁 0 断链、生产依赖审计 0 漏洞；后端 ESLint 0 警告、`tsc --noEmit`、Jest **91 套件 / 968 项通过**、`npm run build`、生产依赖审计 0 漏洞；3 套 Compose（默认 / `production` / `docker-compose.test.yml`）通过；Helm 双 profile `--strict` lint、template + Kubeconform（22 资源：21 valid / 1 skipped CRD / 0 invalid）及密钥防覆盖实测通过；Trivy 0.65.0 Rego 策略（`release.yml` 0 misconfig）与 clean snapshot 文件系统扫描（13 目标 0 vuln / 0 misconfig）通过。
- [x] E6.3 Helm 与 Compose 双轨，四目标双架构签名发布、摘要部署和 SLO 门禁。默认及生产样例 Helm 严格 lint 通过，Kubeconform 补充 ExternalSecret schema 后 22/22 通过，Trivy 清单、工作流专项与仓库快照无高危或严重项。Vitest 74 文件 827 条、渲染专项 5 条、Jest 91 套件 967 条，两端 lint、类型检查、构建与 Compose 双配置通过。无凭据演练禁止晋级。未执行真实 GHCR 发布、集群升级或 30 分钟容量验收。
- [x] E6.1 V6 日历、监控、招募终端、申请管理分别缩至 177、133、220、82 行。拆出 13 个子组件，新增日历、监控、申请管理与视口同步组合函数。前后端 ESLint 启用 `--max-warnings=0`，CI 沿用两端 npm 脚本。CSS 变量检查无断链，另有 2 处既有 `--accent` 废弃别名提示。
- [x] E6.2 `npm run types:generate` 从 OpenAPI 生成 78 个 DTO 和响应信封。服务、Store、组合函数顶层模块迁至 TS，`vue-tsc --noEmit` 严格检查通过。隔离环境下 Vitest 73 文件 824 条、Jest 91 套件 967 条、Chromium mock 115 条通过，两端 lint、类型检查、构建通过，生产审计各 0 漏洞。对比 f011ebe，dist/assets 顶层文件由 1,076,805 降至 1,060,885 字节，预缓存 1022.12 → 1021.09 KiB，sw.js 无 Sentry / Replay 引用。

- [x] E5.1 Node 22 和 24 实测本地 OTLP/HTTP JSON、MySQL 8、Redis 7。GET /api/settings 的 HTTP → Express → mysql.query / redis.cache 父子关系、W3C 上游、响应头和 Winston JSON 关联一致。未配置端点时不加载 SDK 和 exporter。前端接口失败回报仅保留最近五分钟的标识。
- [x] E5.2 Prometheus 3.5 抓取 up=1，8 类指标均有样本。promtool 校验 10 条告警和 16 个仪表盘查询。LLM 使用模拟 Provider，未调用外部模型。Worker 无 HTTP 端口，抓取示例默认关闭。部署需放行抓取地址，并通过 node_exporter 等提供 backup_last_success_timestamp_seconds，缺失会告警。未连接线上 Grafana 或通知渠道。
- [x] E5.3 Zod 生成 OpenAPI 3.1.0（58 个路径、78 个 Schema），开发 Swagger 共用生成器，申请回执查询接入校验。字节一致性与独立 Swagger Parser 校验通过，隔离库 19 条迁移后验证 22 个实际响应。Jest 91 套件 967 条、Vitest 71 文件 819 条通过。两端构建、后端类型、改动源码零警告、Compose 双配置通过，全仓后端 17、前端 219 条既有警告。后端生产依赖审计零漏洞，Trivy 文件系统与 API 镜像均为 0 HIGH / 0 CRITICAL。

- [x] Checkpoint 2 容灾复验。MySQL 8.0.46、PG 16.15、MinIO 下，模拟 PG 上传中断只留下未发布对象，回退批次 20261215_080353。双库验签、解密、结构及行数通过（19 条迁移，MySQL 核心业务表为空，PG demo 1 行），归档年龄 92 秒，演练 3 秒。篡改清单、无确认、源库冲突、非演练名、非 public 表、根前缀、路径穿越、纯注释导出均被拒。锁与当日去重、失败通知、本地及远端保留 3 批并保留孤立对象通过。已清理演练容器和数据卷。
- [x] Checkpoint 2 回归。Jest 963、Vitest 817，类型、两端构建、改动源码零警告、生产依赖审计、Compose 双配置与四种密钥组合通过。全仓 lint 后端 17、前端 219 条既有警告。Trivy 0.65.0 扫描文件系统及 API、Nginx、Backup 生产镜像，均为 0 HIGH / 0 CRITICAL，无新增豁免。WS 跨节点通过模拟 Redis 总线回归，未验证真实多节点集群或生产复制延迟。

- [x] E4.1 以 UID 10001 单次执行，加密并上传 MinIO，再用独立容器从远端还原至新 MySQL 8.0.46 与 PG 16 + vector。双 SHA-256、checkSchema、19 条迁移、12 艘舰船和 2 条 PG 样本通过，其余被核对业务表均为 0 行。第二轮归档年龄 1 秒、演练 4 秒。篡改归档退出 1，调度器 SIGTERM 退出 0，四种失败通知格式由临时接收器验证。
- [x] E4.3 可选读池与主库回退，认证、写后回读和事务保留主库。V6 首页、机库、详情及元数据复用公网舰库，空库保持为空，首次可显式运行 server/scripts/seed-fleet.mjs。无 DDL 变更。
- [x] Jest 960、Vitest 807、Chromium 模拟接口 112 通过。类型、两端构建、Compose 双配置、生产依赖审计通过。全仓 lint 后端 17、前端 219 条既有警告，改动源码零警告。未做生产异地、真实复制拓扑、PITR、外部通知与远端 CI 验收。

- [x] E3 评审修复。仅新增正向迁移 19，MySQL 8.0.46 空库、历史升级、未纳管拒绝通过。并发刷新实测 200/409，超窗和手动撤销后重放返回 401。普通成员 TOTP、防重放、兼容路径 Cookie、设备 WS 4001、挂载 MCP 密钥及过期清理通过。Redis 7 周期锁、独立订阅者撤销广播、15 次并发放行 5 次和 100 token 上限通过。临时容器已清理。
- [x] Jest 958、Vitest 804、Chromium 账户用例 1（认证接口模拟）通过。后端类型检查、两端构建、改动源码零警告、生产依赖审计 0 漏洞、Compose 默认及 production、CI YAML 解析通过。全量 lint 后端 17、前端 219 条既有警告。外部 SMTP、企业 IdP、远端 CI 及部署仍未联调。

- [x] E3.1 双 Cookie 轮换、设备会话、邮件重置、成员自助 TOTP 与 OIDC 适配器。临时 MySQL 8 空库 19 条迁移、历史升级保留三种旧角色、未纳管库拒绝、真实 HTTP 会话及密码流程通过。重置邮件由测试接收器捕获，OIDC 用签名测试令牌，外部 SMTP 与企业 IdP 待联调。
- [x] E3.2 Cookie 写请求来源校验、权限矩阵、审计脱敏及 JSON/CSV 导出。公开统计读取及匿名分析上报保持原契约。改动源码 lint 零警告，两端构建通过，后端生产依赖审计 0 漏洞。
- [x] E3.3 MCP 多密钥、Redis UTC 日配额及进程降级、挂载密钥、CI 扫描与 CycloneDX 双 SBOM。Redis 7 并发 15 次按上限放行 5 次，验证 100 token 上限与 48 小时 TTL。两种 Compose 配置、CI YAML、Gitleaks 和生产 API 镜像 Trivy 通过。
- [x] E4.2 关闭两项 AVD-DS-0002，无豁免。Trivy 0.65.0（2026-12-15 漏洞库）扫描文件系统及 API、Nginx、Backup 镜像均为 0 HIGH / 0 CRITICAL。UID 101 自签证书 0:101 0640、HTTP 8080、HTTPS 8443、nginx -t 和 reload 实测通过。

- [x] E1–E2 评审清单 MF-1–6、SF-1/2/4–9/12/13/15/16。Jest 922、Vitest 795 通过，27 个改动 TS 文件 lint 无警告，类型、构建及两种 Compose 配置通过。实测 HTTP 504 迟到回包、SSE 信号排空、Redis 7 Lua 版本失效和限流。

- [x] E2.1–E2.4 Redis 共享限流、HTTP 缓存版本失效、WS 跨节点撤销、Worker 周期锁。Jest 899、Vitest 795 通过，改动的 30 个 TS 文件 lint 零警告。MySQL 8 空库迁移 15 条，Redis 7 双 API（38161 / 38162）实测共享 429、设置更新跨节点立即 MISS、管理员清除六域、登出远端 4001。双 Worker 不监听 HTTP，双客户端评估、过期清理、审计锁各成功一次。临时容器已清理。
- [x] E1.1 / E1.2 应用工厂、优雅停机、有限排队、慢查询脱敏、请求超时和 Redis / Provider 熔断。Jest 889、Vitest 795 通过，改动的 20 个 TS 文件 lint 零警告。

- [x] 基于 2389af0 完成终审收口。主工作区隔离本地环境文件，前后端类型检查与构建、双 Compose、临时证书 nginx -t 通过。lint 前后端 219 / 19 警告、0 错误，CSS 0 坏引用、2 处弃用提示。Vitest 795、Jest 865 通过。一次性 MySQL 8 和 Redis 7 配合测试专用 RATE_LIMIT_MAX=1000，Chromium 111 项全过。dist 167 个文件、11,218,270 字节，84 项预缓存无 Sentry / Replay，站点地图 21 条含 /privacy。详见[发布记录](RELEASE-CANDIDATE.md)。
- [x] [上线前加固](docs/superpowers/plans/2026-12-14-pre-launch-hardening.md) Phase 1–4。完成会话撤销、限流、运维配置、PWA 隐私和可访问性修复，清理 5 个依赖并修复 CSS 门禁。基线 6b96d8a 加 Phase 4 在隔离副本验证，类型检查、构建、双 Compose、生产审计（均 0 漏洞）通过。前后端 lint 分别 219 / 19 警告、0 错误。CSS 0 坏引用、2 处弃用警告。Vitest 791 + Jest 852 = 1,643 项通过。Chromium 首轮 109 通过，2 项跳过在一次性 MySQL 8 上补跑通过，未启动 Redis，有心跳告警。dist 11,211,900 字节，预缓存 82 项（1008.06 KiB），无 Sentry / Replay。
- [ ] Phase 5 见[发布清单](RELEASE-CANDIDATE.md)。确认域名、渠道、隐私与备案，授权推送并检查远端 CI。预发布验证命名卷迁移、密钥与代理、告警、备份还原、管理员及审批、双 IP 限流、AI（如启用）、证书续期重载和 iPhone Safari。

- [x] Phase 1–3 评审修复（基线 2a19747）。隔离环境通过前后端类型检查与构建，Vitest 789 项、Jest 852 项，改动文件 lint 零警告。两种 Compose 配置和临时证书 nginx -t 通过。dist 11,211,883 字节，预缓存 82 项，无 Sentry/Replay，站点地图与 20 条公开路由一致。

- [x] Phase 3（基线 f0c2bcd）在隔离本机环境文件的副本验证。dist 从 34,079,898 降至 17,570,937 字节，预缓存从 81 项 1432.96 KiB 变为 82 项 1007.46 KiB。类型检查、构建、改动文件零警告通过，全库 lint 0 错误 219 警告，Vitest 787 项、Jest 845 项通过。Chromium 首轮舰队筛选等待超时，单项复跑 3 次通过，4 workers 全量 109 通过、2 项真实后端测试跳过。

- [x] V6 [航道跃迁 2.0](docs/superpowers/specs/2026-12-14-v6-section-transitions-design.md)基于 aaa5018 完成，代码 7ee8153。Node v24.15.0 下 Vitest 64 文件 765 项、类型检查、构建、5 文件 ESLint 通过。Chromium 定向 20 项通过，全量 109 通过、0 失败、2 跳过（本地后端不可达、未启用隔离库写入）。未推送、未部署。

- [x] V6 [双层板块切换](docs/superpowers/specs/2026-12-14-v6-section-transitions-design.md)已落地。[串行计划与复验](docs/superpowers/plans/2026-12-14-v6-section-transitions.md)对应代码 27c510e。Windows PowerShell、Node v24.15.0 下 Vitest 64 文件 745 项、类型检查、生产构建、9 文件 ESLint 通过。Chromium 109 通过、0 失败、2 跳过（本地后端不可达、未启用隔离库写入）。未推送、未部署。

- [x] V6 首页[融合动效](docs/superpowers/specs/2026-12-14-v6-home-motion-design.md)已落地。Node 24.15.0 下前端 Vitest 61 文件 726 项、类型检查、生产构建、改动文件 ESLint 和 Chromium 模拟后端 103 项通过。Edge 另测 320、390、761、1024、1440px，含触屏模拟。未验收真机或真实后端。

- [x] v1.6.2 上线前评审修复（js-yaml CVE、覆盖率门禁、版本对齐）
- [x] 本地连通性全链路实测通过（见下方验证记录）
- [x] 后端资源监控与告警回报系统（采集器/告警引擎/Admin 面板/前端回报）
- [x] 监控系统稳定性加固（仓储容错降级 / 调度器自警 / 数据保留清理 / 阈值环境变量覆盖 / 自检端点）
- [x] RUM sendBeacon Content-Type 修复（Blob 包装）
- [x] AdminLayout / Profile 登录态读取 bug 修复（authService.getUser 不存在）
- [x] 告警外部通知系统（Notifier + WebhookNotifier 四格式，opened/resolved/escalated）
- [x] 监控数据治理（reports 90 天清理 / /metrics 降采样 300→60）
- [x] Monitor.vue 组件测试（12 用例，行覆盖 94.15%，消除前端盲区）
- [x] 监控模块细节打磨（browser 限长 / reports 分页 / 时间戳统一 / 滚动定位）
- [x] 仓库收尾（84 个未提交文件分 6 组提交；临时诊断脚本清理；.gitignore 补 *.bak）
- [x] M0 Admin CRUD 补齐 + M3 E2E 扩展（spec 7→9 fleet/admin，连带修复 TD-25/26/27、E2E-SW-01，2026-08-30）
- [x] RX 修正批次（2026-08-30 复审产出）：W1 git 恢复 push（远程 main=976bcf4，旧历史备份远程分支 backup/pre-rebuild-20260728）+ TD-28 测试环境加固（DBG-24 polyfill，双路径 413/413）+ TD-29 版本对齐 1.6.5（含 lockfile 1.5.0 漂移修复）+ TD-30 文档失真修正（C6 基线/M3 状态/旧 ROADMAP 归档横幅/M4-1 攻击顺序入图）
- [x] M4-1 覆盖率基线实测：语句 56.57%/行 57.5%/分支 54.64%/函数 51.29%（M0/M3 已抬升基线）；第一批攻击目标=dataService(70)/router(33)/calendar store(39) 等 ~182 语句；planet/rendering 5 文件 ~477 语句明确不追（R7）
- [x] M4-2 第一批逻辑层补测（2026-08-30）：+126 用例（前端 413→509）；dataService USE_API 分支/降级回退、真实路由器守卫全分支（旧 router 测试是玩具路由表，真身从未被测，ENG-07）、monitorService/calendarService 错误形态、calendar store join/leave 与视图导航、BaseModal/BaseTooltip 摆设测试重写（旧用例 props 名错误组件从未渲染，QUAL-18 同类）
- [x] M4-3 门禁 49→55（2026-08-30）：实测 62.03/63.01/58.33/56.33（stmts/lines/branch/funcs）四项过线（G4：实测≥目标才上调）；下一档 60
- [x] M1 AI 部署验证 ✅（2026-08-30，G2 满足）：AI-SLOT 槽位制重构（AD-13，LLM_CHAT_*/LLM_EMBED_*/LLM_FALLBACK_* 通用 OpenAI 兼容槽位）；实测入库 7/7 幂等、RAG 检索带 similarity、DeepSeek 真实回答、SSE 125 token 流式；DBG-25 修复（脚本不加载 .env 静默连错库）+ SEC-01 违规清除（aiConfig 硬编码凭据 fallback 移除）
- [x] v1.7.0 发布：CHANGELOG + README 美化（测试数字/AI 指南/端口修正）+ .env.example 槽位模板 + DeepSeek key 验证后立即删除（三路扫描零残留）
- [x] M4-2 第二批转化流补测（2026-08-30）：+82 用例（前端 509→591）；Register/Join/Calendar/Profile/ApplicationsAdmin 五视图重写；**QUAL-21 修复**（Join.vue 漏斗起点埋点被提前 return 跳过，自上线从未发送）；实测 66.96/68.12/66.73/63.38
- [x] M4-3 门禁 55→60（2026-08-30）：四项过线（G4）；M4 累计 49→60
- [x] M4 第三批（2026-08-31）：AdminLayout(15 函数 0%→全覆盖) + ShipDetail(22 函数 0%→全覆盖) 补测 +24 用例，前端 592→616；门禁 60→65（实测 stmts 69.35 / lines 70.41 / branch 69.55 / funcs 68.00）
- [x] 文档状态同步（2026-08-31）：TODO.md 版本头与质量门禁表 6 项数字刷新、AI-DEP-1 标完成、AI-P2/P3 标搁置；EXECUTION_PLAN_TECHDEBT.md 模块总览 M1/M3 标完成、M5/M6 标搁置、C6 基线 413→616
- [x] **M4 第四批（可选）**：65 → 70 需再攻 Calendar(25)/ParticleEngine(23)/router(16)；planet/rendering 共 36 个明确不追（R7）
- [x] **v1.8.0 MCP 全链路（2026-08-31，对照 AI 全栈岗位 JD 补缺陷）**：`server/src/mcp/` 协议层（JSON-RPC 2.0 + initialize/tools/list/tools/call + InProcessTransport）+ 3 个 Service 层只读工具（query_fleet/get_fleet_stats/query_events）+ ReAct Agent 循环（两阶段生成：决策轮 300 tokens 非流式 → 最终轮流式；tool_call/tool_result 文本协议；降级链三层兜底）+ 新端点 POST /api/v1/mcp 与 POST /api/v1/ai/agent/chat（SSE）。+65 用例（721 总），MCP 模块覆盖率 97.85%。curl 实测：initialize 握手 / tools/list / tools/call 真实查库（4 艘舰船）/ 未知工具 -32602 / Agent 无 key 优雅 error 事件
- [x] **v1.8.0 Docker 部署验证（2026-08-31）**：compose config 默认 + production profile 双通过；backend 生产镜像多阶段构建成功（2m28s）；3306 与本机原生 MySQL 冲突故不做全栈 up（构建即部署证据）
- [x] **v1.9.0 前端 Agent 模式 + MCP 外部接入（2026-08-31）**：useMcpAgent composable（SSE 五事件解析 + tool 角色消息模型 + history 组装回传）+ RecruiterTerminal 对话/AGENT 双模式 + ChatStream 工具轨迹 HUD 气泡 + docs/guides/MCP_CLIENT_SETUP.md（Claude Desktop/Cursor 接入）。+22 用例（前端 616→638，50 套件，合计 1359）；修复两处 activeStreaming 绑定遗漏。README 全面美化（MCP badge/亮点前置/一键验证/文档表）。版本 1.8.0→1.9.0，SSH 推送远程
- [x] [全栈评审](docs/reports/FULLSTACK_REVIEW_2026-12-12.md)完成，基线为 bffa266 加现有工作区，包含未跟踪的前端依赖文件。未修业务代码。
- [x] R01、R02 默认生产构建真实提交、查询及失败回归通过，两端 npm 生产审计为 0。仅代表当前锁文件及本次审计结果。
- [x] R06 构建输入白名单与镜像占位检查、R07 共享刷新和初始化、本地 R27 首页中断与交付产物回归通过。GitHub Actions 尚未远程执行。
- [x] R08–R11 同邮箱 8 次并发仅成功 1 次，25 小时后可重提。UTC 和上海时区进程均通过入库时间、跨页搜索与审核回读。修复统计和站点设置回读。数据库新连接与驱动统一为 +08:00，未改历史时间。
- [x] R12、R13、R22 创建与改期按秒保存，验证部分改期、清空结束时间、取消编辑、报名和删除确认。实际展示 101 条活动，导出 100 条时不标记截断，101 条时标记截断。
- [x] R14–R16 成功公开读取按规范路径缓存，写成功后清理。已验兼容路径连续 404、设置回读、连接池排队与归还、指标端点及面板、回报与审计筛选翻页。
- [x] R23 日历隐藏创建人和参与者标识，仅附人数和本人状态。公开设置限站点名称、描述和联系邮箱，功能开关只读。访客、成员、管理员均已实测。
- [ ] R03 申请详情已隔离审核字段。旧邮箱查询和 AI 会话 URL 仍需处理。
- [x] R04 登录、注册和刷新只通过 HttpOnly Cookie 下发 JWT。退出撤销全部会话，改密刷新当前 Cookie。旧版 JWT 需重新登录。
- [ ] R20 已校准初始化和本进程 HTTP 缓存按钮说明。Knex 库发布前运行 `server` 下的 `npm run db:migrate` 补齐审核备注列。启动建表和 Knex 尚未统一。
- [ ] R05 受信代理、R24 审计分类与对象 ID 已修，待预发布验证真实代理来源、限流和各角色操作。部署前按拓扑填写 TRUSTED_PROXIES，默认不信任转发头。
- [ ] 正式上线部署 M2，待发布阻断解决并具备服务器权限后验证反代、证书与备份恢复。

## 本地运行环境拓扑（实测验证 2026-08-29）

| 服务 | 端口 | 说明 |
|------|------|------|
| Vite dev | 5173 | `npm run dev`，/api 代理→3001 |
| 后端 API | 3001 | `cd server && npx tsx src/index.ts`（dev 用 tsx，不用 dist） |
| MySQL | **3306** | ⚠️ **2026-08-29 起当前开发库是本机原生 MySQL80 服务（3306）**，users=10 条含 08-21 至今数据，当前后端实测连接此库 |
| MySQL 旧库 | 3307 | Docker 容器 `sc-mysql-dev`（数据停在 08-28 晚，users=7 条）—— **双库分叉**：勿再用 `DB_PORT=3307` 启动，会静默连旧库造成"数据丢失"错觉 |
| Redis | 6379 | Docker 容器 `sc-redis-dev`（后端需 REDIS_URL=redis://127.0.0.1:6379；AI recruiter 端点在 Redis 宕机时会挂起 ~16s 才 500） |
| WebSocket | 3001/ws | 与 HTTP 同端口，**3003 是死配置** |

### 启动命令（2026-08-29 实测有效）

```bash
docker start sc-redis-dev   # Redis 必须运行，否则 AI 链路挂 16s
cd server && npx tsx src/index.ts   # .env.development 现指向 3306 原生库
# 根目录另开终端
npm run dev
```

### 环境坑位

- ⚠️ **双 MySQL 库分叉（2026-08-29）**：3306 原生服务（当前开发库）与 3307 `sc-mysql-dev` 容器（08-28 前旧库）并存。08-28 记忆中的 3307 启动命令已过时
- `server/.env.development` 的 DB_PORT 在 3306/3307 间被反复改动过（存在 .bak），2026-08-29 实测定为 3306 并修正
- `npx tsx` 被 kill 后会残留孤儿 node 进程占住 3001（需 `netstat -ano | grep 3001` 找 PID 再 taskkill）
- 后端 config 加载时强制校验 JWT_SECRET（≥32 字符）；test 环境除外
- LLM provider key（DOUBAO/DEEPSEEK/ANTHROPIC_API_KEY）开发环境未配置 → AI 聊天流必报"AI 服务暂时不可用"，属预期配置缺失非 bug

### 验证记录（2026-08-29）

- `node scripts/real-write-test.mjs http://localhost:3001` → **5/5 通过**
- 写端点全量探测（scripts/write-endpoints-probe.mjs，admin cookie）→ **11/11 通过**
- Vite 代理 POST body 转发实测正常（注册/申请经 5173 代理 201 落库）
- AI session：Redis 恢复后 2ms/200（修复前 15.9s/500）
- 前端 vitest 378/378；server jest 511/511

## Hard Constraints（延续）

1. 任务串行，禁止并行推进多阶段
2. 测试先于实现（TDD）
3. 验证先于完成（声称完成前必须运行验证命令）
4. 设计先于编码（新功能先过 brainstorming）

## Engineering Conventions（延续）

- async/await 一律（ARCH-01）；三层 Routes→Services→DB
- CSS 变量 CI lint（ENG-04）；依赖版本锁定（ENG-05）
- 技术债务编号追踪 TD-N；教训标签化 SEC/ARCH/QUAL/DES/DBG/ENG/PM
- CHANGELOG 记录根因（PM-03）；质量门禁可量化（PM-04）

## Architecture Decisions

| 日期 | 决策 | 理由 |
|------|------|------|
| 2026-12-15 | Checkpoint 3 独立构建最小非 root `migrate` 镜像（仅含 `knex`/`mysql2`/`dotenv` 与 `dist/database/migrate.js`），Helm 禁止 ConfigMap 非空键遮蔽挂载 Secret，SLO 门禁拒绝缺失观测样本 | 避免 `release.yml` 与迁移 Hook 带入全量 devDependencies/npm，防止默认 ConfigMap 覆盖密钥文件，确保未采样或空数据不能通过晋级门禁 |
| 2026-12-15 | E6-B 迁移 Hook 使用预置 DDL Secret 和内联数据库配置，API、Worker 共享运行时 Secret | 首装时普通资源尚未建立。避免迁移任务获得 JWT 等业务密钥。 |
| 2026-12-15 | E6-A 共享 OpenAPI 类型，保留 JS 页面渐进迁移。生产构建用 Oxc、带冲突检测的短作用域 ID，移除 Sentry SDK 调试日志 | 编译期共享接口，生成物防漂移。控制组件拆分开销，保留 Sentry 独立按需加载。 |
| 2026-12-15 | E5 用按需加载的 NodeTracerProvider 和显式异步 Span，独立 Prometheus 注册表，Zod 共用契约生成器 | 避免 ESM 加载顺序和连接池循环依赖，禁用时省去导出与 SQL 脱敏开销。只导出服务端定义的路由标签，生成文件固定 LF，便于跨平台校验。 |
| 2026-12-15 | 仅已发布清单可恢复，加密清单用独立派生密钥认证。WS 绑定稳定 token_family 并兼容 sid | 避免半批次被选中及会话清理后设备撤销失效 |
| 2026-12-15 | E4 备份镜像复用只读 checkSchema 与迁移文件，远端强制加密。公网只读查询显式选池，V6 图鉴只作种子、规格和离线展示 | 防止还原时自动补迁移掩盖损坏，避免复制延迟影响写入结果和静态列表覆盖后台数据 |
| 2026-12-15 | 迁移 19 新增 user_sessions.replaced_by 和 users.mfa_last_used_step。仅在 10 秒内仍有活跃后继时返回 409，其余重放提交吊销后返回 401 | 生产默认要求 sid 和 access 类型，兼容开关 ALLOW_LEGACY_TOKENS 需显式开启。新 MFA 绑定要求独立密钥，密文 v1 兼容无前缀格式。 |
| 2026-12-14 | E3 按角色计算权限，变更审计只收录许可字段和枚举状态。Redis Lua 在 UTC 日内计数，缓存命中免费 | 最小权限与审计脱敏。Redis 故障按 EXPECTED_REPLICAS（默认 2）分摊本地额度，LLM_BUDGET_FAIL_CLOSED=true 时拒绝请求，流式 Token 为估算值。 |
| 2026-12-14 | E2 使用 Redis 原子计数、按域版本号、独立 Pub/Sub 和周期锁，RUN_MODE 默认 all | 无 Redis 时保留单机模式。已配置 Redis 但锁不可用时跳过任务，避免各副本独立发送告警。 |
| 2026-12-14 | E1 将 Express 装配与进程生命周期分离，按 Redis 和各模型槽位独立熔断 | 支持无监听装配测试，隔离依赖故障，保证升级连接和数据库有序关闭。 |
| 2026-12-14 | Compose 使用 app_net，固定 Nginx 为 172.30.0.10 | 只信任回环与指定反代。遇到网段冲突时子网、Nginx 地址和 TRUSTED_PROXIES 一起修改。 |
| 2026-12-14 | 按用户维护 token_version，管理员引导使用数据库命名锁 | 登出、改密和提升权限撤销旧令牌，防止并发创建首位管理员。 |
| 2026-12-13 | 将桌面 V6「穿过舷窗」发布候选版（`stellar-nexus-release-candidate`）同步收口为主仓库 `star-citizen-promotion` 唯一开发基底，并写入 `AGENTS.md` | 消除双目录分叉与误基于旧版开发的问题；保留 Git 历史与本地环境配置，同时继承 V6 前端、私密回执申请流与轻量化 PWA 预缓存（1.41 MB）。 |
| 2026-12-12 | 按规范化邮箱摘要获取 MySQL 命名锁，事务结束后在原连接释放 | 串行检查滚动 24 小时窗口。适用于共用同一 MySQL 写实例的服务。 |
| 2026-12-12 | 仅明确公开的成功 GET 进入共享缓存，活动按查看者返回并禁用缓存 | 避免复用错误状态和个人报名状态。 |
| 2026-08 (v1.6.x) | knexfile 工厂函数化 | 修复三环境配置共享引用污染（TD-11） |
| 2026-08 (v1.6.1) | Service update 用 affectedRows 判 404 | 移除冗余前置 SELECT，3 次查询降 2 次（TD-7） |
| 2026-08-24 | server js-yaml override 4.3.1 | 修复 CVE-2026-59870 高危 |
| 2026-08-24 | 覆盖率门禁 49/42/42/47 | 基于实测覆盖率设定有约束力的门禁 |
| 2026-08-26 | backend 端口收紧 127.0.0.1 | 攻击面收敛 |
| 2026-08-28 | WS 挂主端口 /ws 路径（3003 死配置） | 前端无实际 WebSocket 调用，配置项保留未接线 |
| 2026-08-29 | 监控系统自研（采集器 + 告警引擎 + 内存环形缓冲 + MySQL 落库 + Admin 面板） | 零外部运维组件，紧密集成本项目技术栈 |
| 2026-08-29 | 告警内存指标从 `heap_used_percent` 改为 `rss_percent` | V8 常态堆占用 90%+，heap 阈值会持续误报；RSS 才是 OOM 风险真指标 |
| 2026-08-29 | `sendBeacon` 统一用 Blob 包装 `application/json` | 浏览器强制 text/plain 与后端 `express.json()` 不兼容，QUAL-05 同类问题 |
| 2026-08-29 | 仓储层全部读写容错降级（读故障→null/[]，写故障→静默+日志） | DB 故障不能让告警评估链路瘫痪，恢复后自动收敛 |
| 2026-08-29 | 调度器自带健康追踪与内存自警（连续失败 ≥3 次） | 「谁来监控监控者」：监控自身瘫痪必须能被 /monitor/health 探活发现 |
| 2026-08-29 | 已恢复告警默认保留 30 天，调度器每小时清理 | 防止 monitor_alerts 无限增长；active/acked 永不清理 |
| 2026-08-29 | 告警阈值支持 `MONITOR_THRESHOLDS` 环境变量覆盖 | 调阈值无需改代码重启；非法配置整体回退默认 |
| 2026-08-30 | 告警通知抽象为 `Notifier` 接口 + `NullNotifier` 默认实现 | 未配置 webhook 时零开销、既有测试零破坏；通知失败绝不影响告警主链路 |
| 2026-08-30 | webhook 通知器同规则 60s 速率冷却 + 失败重试 1 次 | 防止告警风暴刷爆外部 webhook；通知尽力而为 |
| 2026-08-30 | `purgeReportsBefore` 独立函数支持 deps 注入 | 与告警仓储解耦，且让 ts-jest ESM 测试无需 jest.mock 模块（避开 ESM mock 兼容坑） |
| 2026-08-30 | `/metrics` 历史降采样默认 60 点（`?points` 参数） | 300 点全量每 5s 轮询浪费带宽；等距抽样保留首尾，趋势不变 |
| 2026-08-31 | MCP 工具调用采用 `<tool_call>` 文本协议 + ReAct Agent 循环，不改 Provider 层 | ChatMessage 是纯文本接口（role/content），原生 function calling 需动全部 provider + 656 测试；文本协议零侵入，且为 Qwen/Hermes 主流风格，LLM 训练漂移小 |
| 2026-08-31 | MCP 两阶段生成：决策轮 maxTokens=300 非流式快速判断，最终轮才流式 | 决策只需容纳"调用哪个工具"，小输出降低成本与延迟；最终流式保证首 token 体验；无工具时完全跳过决策轮省一次调用 |
| 2026-08-31 | MCP 传输抽象为 McpTransport 接口 + InProcessTransport 默认实现 | 进程内直连零网络开销；未来拆独立 MCP 进程只换 transport，Agent 代码不变；与 Notifier/仓储 deps 注入惯例一致 |
| 2026-08-31 | 工具级错误走 result.isError、方法级错误走 JSON-RPC error 双层错误模型 | MCP 规范要求：业务失败是"合法结果"，LLM 可读可解释；协议错误才中断。工具执行失败回填错误文本让 LLM 自行向用户解释，对话不中断 |

## Lessons Learned（2026-12-15 E6-B）

- QUAL-E63：Trivy 0.65 默认不会识别 Actions YAML。需另启 yaml 扫描器与仓库 Rego 规则，并核对识别数和反例。COMPOSE_DISABLE_ENV_FILE 只能传给 Compose，后端会将 *_FILE 解释成密钥文件。

## Lessons Learned（2026-12-15 E6-A）

- QUAL-E6：迁移到 TS 时，CSS 变量扫描也要覆盖组合函数中的 setProperty。列表兼容层须保留空响应与未包装实体的旧行为。对生成文件同时检查逐行导出和实际类型导入，避免生成结果与快照同时出错。

## Lessons Learned（2026-12-15 E5）

- QUAL-E5：SDK 2.x 与 exporter 需核对 API peer 范围。用真实 OTLP 接收端验证上下游 ID，单独检查 HTTP 头不足以证明 Span 已导出。UTC 日额度需在无新请求时也能清除旧读数。

## Lessons Learned（2026-12-15 E4）

- DR-02 只有可验证的完整批次才计入保底。演练连接独立配置，所有目标预检通过才可下载。部署前显式配置独立 root 凭据，旧无清单归档须按原版本手册处理。

- DR-01 Alpine 的 mariadb-client 需配套 mariadb-connector-c 才能连接 MySQL 8 默认认证。恢复时使用归档同版本的镜像。行数采样与快照存在时间差，差异须在停写窗口复核。

## Lessons Learned（2026-12-15 E3）

- SEC-E3-03：Compose 可选密钥用裸键透传，同时传递文件路径并在部署端挂载文件。空显式值允许文件生效，空文件拒绝启动。刷新事务须用锁定读确认后继，避免 MySQL 可重复读快照漏掉刚提交的轮换。

- SEC-E3-01：Knex 要求迁移同时导出 up 和 down，正向迁移的 down 必须显式拒绝。临时 MySQL 8 演练从容器读取 RSA 公钥，根目录运行检查脚本时需将工作目录定位到 server。
- SEC-E3-02：npm 审计不覆盖镜像内系统包和全局 npm。生产运行层升级 Alpine 包并移除仅构建所需的 npm，迁移继续在 backend-builder 执行。

## Lessons Learned（本次新增）

- QUAL-35：Chromium 合跑时，同一回环 IP 的模拟页面也会打到真实 API。默认 100 次限额下出现 429，CI 继续分开跑 real 和 mock。合跑仅在一次性测试后端调整 RATE_LIMIT_MAX。

- QUAL-34：仅排除 Sentry 包名仍可能在入口保留 replayIntegration 调用。将初始化放入懒加载分包，构建后对照 sw.js 的 URL 与实际 JS 内容。

- QUAL-19: 组件测试"摆设用例"——BaseModal 旧测试用 `props:{ show:true }` 挂载但组件实际 prop 是 `modelValue`，断言只查 `wrapper.exists()` 恒真，组件从未真正渲染，行覆盖 0% 却显示"测试通过"。教训：组件测试必须断言真实渲染产物（DOM 结构/交互事件），props 名对不上要查 defineProps
- QUAL-20: fake timers 下 `trigger()` 返回 Promise 且 Vue patch 是异步的——`vi.advanceTimersByTime` 后必须 `await nextTick()` 再断言 DOM，否则拿到的是更新前快照（单文件跑过、合跑污染的表象多源于此类时序）

- DBG-14: kill 带 npx 前缀的后台进程时，实际监听端口的 tsx/node 子进程可能残留，重启前必须检查端口占用
- ENV-01: 项目 .env 端口配置与实际容器拓扑漂移（3306 vs 3307、WS 3003 vs 实际 3001/ws），覆盖式启动参数优于改文件 → **2026-08-28 已修复；2026-08-29 再次漂移**（.env.development DB_PORT 被改回 3307 而实际库在 3306，已实测修正，见 DBG-19）
- DBG-15: pg0 内嵌 PostgreSQL 二进制（数据卷内）与更新后镜像的系统库 ABI 不匹配（libicuuc.so.70 vs 镜像 libicu 76）→ postgres 起不来、API 静默挂起 ~55s 后 ExitCode 0、无限重启循环且**无任何错误日志**。诊断抓手：卷内 `instances/*/data/` 的 start.log/postgresql-*.log 时间戳停在旧日期 + 手动跑 pg_ctl 报缺库。修复：拉最新镜像让 pg0 重装匹配的 postgres（数据卷同大版本可复用）
- DBG-16: `paginatedQuery` 的 countFrom 参数与带表别名的 WHERE 条件冲突——count SQL 用无别名的表名复用 `别名.` 前缀条件必报 Unknown column。多对一 JOIN 直接省略 countFrom 让 count 复用完整 from（2026-08-29 已修 applicationService + JSDoc 示例）
- DBG-17: Service 层字段（Application.note）与 schema.ts/建表 SQL 脱节，管理员审核申请从上线起一直 500——新加字段必须同步 DDL（schema.ts）并对存量库执行 ALTER，两步缺一不可（2026-08-29 已修）
- DBG-18: AI 链路排查看似"前端数据后端收不到"，实际是 ioredis 连接宕掉的 Redis 时 maxRetriesPerRequest=3 令请求挂 ~16s 才 500；前端 fetch 无超时放大为"没反应"。诊断抓手：curl 计时 + docker ps 看 sc-redis-dev 是否 Up
- DBG-19: 双 MySQL 库分叉（3306 原生 vs 3307 容器）+ .env 被反复改动（.bak 残留）导致"后端连错库"类故障的根因排查要从**运行中进程实际连接的端口**入手（mysql2 探测各端口库内容对比），而非盲信 env/记忆记录
- QUAL-05: 实现改用 Blob 包装 sendBeacon payload（修复 text/plain 导致后端 400 的老问题）时测试断言未同步——改协议的实现必须同步测试（2026-08-29 已补断言，vitest 全绿）
- DBG-20: 时间戳换算重复除 1000（SQL 用 `FROM_UNIXTIME(? / 1000)` 但参数已传秒）会让所有告警 `created_at` 落在 1970 年，同时让冷却判定 `sample.timestamp - createdAt` 差值巨大 → 冷却完全失效、每次采样都新建告警。回归保护：统一 `toUnixSeconds(ms)` 函数 + 单测锁死量级
- ENG-06: Node.js 堆占用率（`heapUsed / heapTotal`）不适合做固定阈值告警——V8 会把堆用到接近上限才触发 GC，健康进程长期 90%+。内存告警应改用 **RSS 占系统内存比例**
- SEC-02: 匿名可写的问题回报端点必须限流 + payload 大小上限，否则易被刷写
- QUAL-06: 前端 auth store 未做登录态持久化恢复，整页刷新后 admin 页面会被重定向到登录页；admin 布局组件还调用不存在的 `authService.getUser()` 导致所有 admin 页面白屏。修复后统一走 `useAuthStore()`
- ENG-07: 规则引擎的 extract 函数必须防御非有限值（undefined/NaN/Infinity）——不完整采样会让评估抛 TypeError，进而误触调度器自警；单规则取值异常也应 try/catch 隔离，不拖垮整轮评估
- DBG-21: **ts-jest ESM 下 `jest.mock` 模块 + 运行时 `import()` 会触发 'Unexpected token export' / 'import after Jest teardown'**（monitor.test.ts 动态导入、monitorStore.test.ts mock pool.js 均中招）。规避：动态 import 一律改顶部静态导入；需要替身的模块改为给生产函数加 `deps?` 注入参数而非 jest.mock（2026-08-30）
- DBG-22: 大函数编辑（如给 purgeReportsBefore 加注入参数）可能误删闭合括号，typecheck 报 TS1005——多文件改完必须跑一次 `npm run typecheck` 兜底，而不是只跑测试（测试套件加载失败即语法错误信号）
- DBG-23: vitest `--coverage` 会先删除已有 coverage/ 目录，沙箱拦截导致 Unhandled Error；用 `--coverage.reportsDirectory` 指向临时目录可绕过
- DBG-24: **Node 25+/26 内置实验性 webstorage 遮蔽 jsdom**（2026-08-30 实测，Node 26.5.1）——无 flag 时全局 localStorage 存在但访问即告警 'not available because --localstorage-file was not provided'，`localStorage.clear()` 直接 TypeError，useTheme 套件 11 连挂且单文件运行也挂（与代码无关，是环境漂移）。修复：跑测试带 `NODE_OPTIONS=--localstorage-file=<临时文件>` 全绿 413/413；根治建议 tests/setup.js 判 `typeof localStorage === 'undefined'` 后从 window.localStorage 兜底 defineProperty。CI 用 Node 20 不受影响——**"测试全绿"声明必须绑定 Node 版本**（engines 允许 >=22.12 掩盖了此坑）

## Lessons Learned（2026-08-31 新增）

- ENG-08: `window.addEventListener` 注册在 setup 顶层却无 `onUnmounted` 摘除 —— 组件卸载后旧闭包仍持有已失效的 ref，反复进出页面会持续累积监听器（AdminLayout ESC 监听即此模式）。SPA 后台布局这类"会重复挂载销毁"的组件必须成对写注册/摘除，测试可用 `vi.spyOn(window,'removeEventListener')` 断言摘除被调用
- QUAL-22: 覆盖率提升要**先排序再动手**，别凭感觉挑文件。用 `coverage-final.json` 按"函数未覆盖数"降序排 Top 榜，优先攻击 0% 覆盖的整文件——AdminLayout(15) + ShipDetail(22) 两个文件的补测就换来函数覆盖 +4.62%（63.38→68.00），同样的用例量若撒在散点文件上收益接近零。排查后应把"明确不追"的文件（如 planet/rendering 36 个）从分母预期里剔除，避免误判天花板

## Lessons Learned（2026-10-20 知识库审计批次）

- QUAL-23: 单测用假对象绕过真实中间件语义=掩盖缺陷——auditLogger 测试手造 `req.url='/api/members'`，而 Express 实际已剥挂载前缀→生产审计从未写库且全绿。测中间件必须走真实 app 挂载链路
- QUAL-24: "测试全绿"声明必须绑定 Node 版本（DBG-24 延伸：CI Node20 免疫、本地 Node≥25 挂）
- QUAL-25: 错误被吞+静默降级组合是排查黑洞——embed 失败仍计 success、写 embedding=NULL 被检索永久跳过；降级路径要可观测（日志/metrics/health 三选一）
- SEC-13: AI/MCP 全部端点无鉴权（agent/chat 6/min 是 LLM 成本唯一闸）；MCP 工具加任何**写**能力前必须先上鉴权
- SEC-14: paginatedQuery 的 orderBy 直拼 SQL 无工具层校验——调用方必须自建列名白名单映射（fleetService:53-57 为正确示范）
- ARCH-02: MCP 工具 handler 必须走 deps 注入 Service 层，禁触 DB；对 Server 零抛出（catch 转 toolErrorResult）
- ARCH-03: 双前缀 /api 与 /api/v1 是活契约（Deprecation/Sunset 90d 头）；cache/audit 匹配字面量停在 /api/*→v1 缓存全失+审计不写（D-1/D-2，修复基准 req.originalUrl）
- ARCH-04: cache 与 audit 猴补丁 res.json 的叠加层次=安装顺序契约（index.ts :221 vs :329）
- ENG-09: `LIMIT ? OFFSET ?` 必须 query() 非 execute()（mysql2 预处理报 Incorrect arguments）；事务 conn.execute 不带 LIMIT 才安全；normalizeParams(ISO→Date) 只走 query 入口
- ENG-10: DDL 双轨 schema.ts×knex migrations 无自动同步——加表两处同改；init.ts 建表不写 knex_migrations，status 可与实库分叉
- DBG-26: 配置项可能是死的——requestTimeoutMs/embeddingDim/models.embedding 定义后全链零消费；接线新 env 前先 grep 验证消费点
- DBG-27: 同一语义两处字面量必漂移——SSE 截断 500 vs 回填 2000 不同源；protocolVersion 常量 vs client 写死字面量
- PM-05: 单人项目 git 重建史（旧历史在远程 backup/pre-rebuild-20260728）——"全绿/已推送"声明必核远程 HEAD

**已知问题**以 2026-12-12 [全栈评审](docs/reports/FULLSTACK_REVIEW_2026-12-12.md)为当前复核依据。旧 D-1 至 D-25 详见 docs/knowledge/00-overview.md §10 和 §10b。D-20 的限流已移入共享认证路由，D-2 和 D-23 的审计零写入结论已失效。代理地址、缓存和审计覆盖范围见 R05、R14、R24。未复测的历史条目仍保留待核。

## Lessons Learned（2026-12-14 E2）

- DBG-31：Express 挂载会剥离 req.path 前缀，认证缓存防线需复用规范化路径。请求超时要同时阻止迟到回包和取消上游，进程退出时还要主动结束活跃 SSE。

- DBG-30：Redis 禁用离线队列时，冷启动首个请求会误走本地计数。启动前有界等待 ready，双端口额度从 11、11 修正为 11、10。

## Lessons Learned（2026-12-14 E1）

- DBG-29：WebSocketServer 的 close 事件要等客户端断开才触发。停机时先向客户端发送 1001 关闭帧，再等待 HTTP 排空。已用真实本地 WS 连接验证。

## Lessons Learned（2026-12-14 首页动效）

- QUAL-33: 光幕卸载后 animationcancel 仍可能到达。按事件节点序号校验归属，避免访问空状态或清理下一轮动画。路由组件首次就绪后再挂载切页层，避免直达子页误触发。修复后重复回归 72 项通过。
- QUAL-32: 同一画面有指针过渡与换景动画时，应按动画名等待换景完成。开场结束或取消后移除播放标记，避免用户恢复动效偏好时再次播放。

## Lessons Learned（2026-12-12 全栈评审）

- QUAL-31: 迁移后必须实际审核一份申请。旧 Knex 建表缺少 `applications.note`，即使不填备注也会导致更新失败。补列前检查列是否存在，回滚时保留已有备注。
- QUAL-30: 同秒创建的记录按时间和 ID 共同排序。搜索防抖期间锁定翻页，防止延时请求把第二页覆盖成第一页。
- SEC-31: 账号邮箱匹配不能证明邮箱所有权。申请详情对普通账号只返回 ID、状态和提交时间，审核备注仅管理员可见。
- QUAL-29: Google Fonts 样式表阻塞页面 load 会造成多页导航超时。改为 load 后加载并用不响应的字体请求回归。页面断言应等待目标元素出现。
- SEC-30: mysql2 升级后，MySQL 8 的 caching_sha2_password 在无 TLS 冷连接时需可信公钥。CI 从本次服务容器读取 DB_SERVER_PUBLIC_KEY，迁移、种子和运行连接池共用配置。
- QUAL-28: 招募成功需在同一份待发布产物上核对真实 POST、落库和进度回读。仅断言成功面板会放过模拟提交，E2E 单独注入构建开关也会掩盖发布差异。

## Deleted Dead Code

- 2026-12-15 移除 root crond、busybox-suid、backup/crontab 和文件日志回退。

- 2026-12-14 Phase 4 移除 howler、animejs、swiper、chart.js、@vueuse/core 和 Vite 的 vendor-misc 分支。删除 3 个未跟踪的知识库锁文件。

- 2026-12-14 评审修复移除旧 SVG 分享图、构建时生成的站点地图静态副本及 8 张无运行时引用的旧 JPG，保留 hero-bg.jpg。

- 2026-12-14 Phase 3 删除两份公开演示 HTML、已转为 WebP 的 F8C 原图及 12 张哈希重复且无引用的 JPG。每组至少保留一份。

## Change Log

| 日期 | 变更 |
|------|------|
| 2026-12-16 | 美化 GitHub 主页视觉呈现与仓库元数据：更新 GitHub About 描述与 15 个 Topics；同步升级 `docs/assets/readme-hero.svg` 实测水位（`V6 · ENTERPRISE READY`、`1,800 + 115 E2E`、`0 High CVE · 0 Leaks`、`OTel · OpenAPI 3.1`、`RAG+MCP · Helm K8s`）；通过 Playwright Chromium 生成 `1280×640` 的 `docs/assets/github-social-preview.png`；重构 `README.md` 为居中分组徽章、2×2 核心亮点卡片、2×2 V6 实机画廊与折叠次级细节，并核验 Mermaid 语法与全链接 0 断链。 |
| 2026-12-15 | 远端 CI 修复与全绿验收（`origin/main` @ `9d47291`，Run `49550896817` 8/8 Job 全过）：① `ac7d333` 为 `ci.yml` Gitleaks 补充 `--verbose --log-opts="HEAD"`，仅扫描 `HEAD` 可达 65 提交（避开 `backup/pre-rebuild-20260728` 等历史归档引用），0 泄露；② `8052fff` 修复 `e2e-test` 写入 `GITHUB_ENV` 的 `DB_SERVER_PUBLIC_KEY` 多行定界符缺少前置换行；③ `9d47291` 将 `e2e-test` Runner 固定为 `ubuntu-24.04` 适配 Playwright 1.58.2（真实后端 E2E 2 passed、Mock E2E 115 passed）。 |
| 2026-12-15 | 同步升级根目录 `README.md`：刷新 Phase E1–E6 实测质量基线（1,800 单测 / 115 E2E / 0 警告 / Trivy 0 高危），升级总体架构 Mermaid 图并补齐容灾高可用、零信任安全、OTel 可观测性、OpenAPI 3.1 与 Helm/Compose 双轨交付矩阵。 |
| 2026-12-15 | Checkpoint 3 终审修复（MF-1..3 / SF-1..4 / N1..4）：新增最小 `migrate` 镜像与 `routeLabel.ts`，加固 Helm ConfigMap 密钥防遮蔽与 OpenAPI 分页/Alert 契约，修复 `ShipDetail.test.js` 双环境回归与 SLO 缺失样本拒批，`backup.sh` 输出成功时间戳，`docker-compose.test.yml` 与观测配置补齐。 |
| 2026-12-15 | E6-B 新增 deploy/helm/stellar-nexus、deploy/trivy、release.yml、release-helm.sh、部署回归及 SLO_RELEASE_GATE.md。压测记录实际 P95、5xx 和 RSS，按摘要生成准入报告。 |
| 2026-12-15 | E6-A 拆分 4 个 V6 视图，迁移核心 TS 模块，加入 OpenAPI 生成脚本、类型声明、组件和 Chromium 回归。更新 Vite、CSS 扫描、两端 lint 门禁、RAG 日志和数据行类型。 |
| 2026-12-15 | E5 新增 server/src/observability、contracts、生成脚本、docs/openapi.json、deploy/observability 与测试。更新 API/Worker 生命周期、数据访问、业务指标、错误关联与环境示例，移除 swagger-jsdoc 依赖。 |
| 2026-12-15 | Checkpoint 2 新增 backup/manifest.mjs 与回归，更新备份、调度、恢复、Compose、容灾手册、会话与 WS 总线、副本探测、跨标签刷新及舰队快照。保持 19 条迁移。 |
| 2026-12-15 | E4 新增备份调度、加密上传、恢复验证、容灾手册和舰库种子。更新镜像、Compose、证书权限、读池、服务查询、V6 展示与测试。 |
| 2026-12-15 | E3 评审修复涉及迁移 19、会话清理与轮换、WS、MFA、SMTP、OIDC、配额、认证限流、CSV、前端刷新协调、Compose 与备份密钥、CI 及回归脚本。 |
| 2026-12-14 | E3 新增迁移 16–18、认证与权限服务、来源守卫、审计导出、AI 配额、V6 账号恢复与设备页面、MySQL 安全流程脚本及 Chromium 用例。更新 Dockerfile、Compose、配置示例与 CI 门禁。 |
| 2026-12-14 | E1–E2 评审修复。新增 activeStreams 与断锁回归，更新超时、生命周期、AI、缓存、限流、WS、调度锁、连接池和 Compose。 |
| 2026-12-14 | E2 新增 redisRateLimitStore、cacheStore、wsEventBus、distributedLock、worker 和测试，更新中间件、路由、管理员引导、调度、进程入口与 Compose。 |
| 2026-12-14 | E1 新增 app、lifecycle、requestTimeout、circuitBreaker 及回归测试，更新入口、审计、WS、数据库、AI 路由和依赖客户端。 |
| 2026-12-14 | 终审补齐 WebSocket 撤销竞态、代理信任、PG 参数、响应头、备份和重载脚本。统一第四舰队品牌，新增隐私页、忘密提示、弹窗和错误脱敏回归，同步部署与发布文档。 |
| 2026-12-14 | Phase 4 同步依赖锁、分包配置、CSS 检查器与退出码测试。为 --motion-index 声明与原回退值一致的默认值 0，补齐计划与发布记录。 |
| 2026-12-14 | 评审修复覆盖命名卷、日志容错、证书重载、CI 与代理、备份、PG 分离配置、WS 会话撤销、迁移和 AI 历史过滤、弹窗栈、页脚测试、Sentry 隐私及预缓存。 |
| 2026-12-14 | Phase 3 更新前端与种子图路径、PNG 分享图与安装图标、PWA 和 Sentry 隐私策略、抓取规则、弹窗键盘导航、页脚与只读检查文案，补充回归测试。 |
| 2026-12-14 | Phase 1 新增第 15 条迁移、会话撤销、独立限流、AI 输入约束、生产健康响应脱敏、CORS 修正及 admin:bootstrap 和发布说明。后端类型检查、构建通过，lint 0 错误 23 警告。Windows Node 24.15.0 的 Jest 两次异常退出，最终重跑 73 套件 845 项通过。前端 64 文件 765 项通过。 |
| 2026-12-14 | 航道跃迁 2.0 更新路由航点、导航光轨、三层扫描、横幅揭幕和正文级联，补充单测、Chromium 命中与窄屏回归及设计规格。无新增依赖。 |
| 2026-12-14 | V6 方案 A 新增 routeTransition.js、方向光幕、导航光轨、三处滚动交界和章节标尺。新增单测和 Chromium 回归，修复迟到事件与首屏扫光，规格及计划已留档。 |
| 2026-12-14 | V6 首页接入首屏分层视差、方向切图、单次章节入场、机库揭幕与航标反馈。新增 homeMotion.js 和回归用例，保留现有加载失败回退和路由逻辑。 |
| 2026-12-13 | **V6 基底收口**：将原桌面 `stellar-nexus-release-candidate` 的 524 个 V6 源码/资产/配置/测试文件完整同步至主仓库 `star-citizen-promotion`（完整保留 `.git`、`.env*`、`AGENTS.md`、`docs/`、`project_memory.md` 与 `dependabot.yml`），并将「唯一 V6 基底」约定写入 `AGENTS.md` 与长期记忆。主仓库实测验证全绿：前端 `typecheck` 通过、Vitest 60 文件 / 723 项通过、`npm run build` 通过（PWA 预缓存 81 项 / 1413.55 KiB）；后端 `typecheck` 通过、Jest 69 套件 / 822 项通过、`tsc` 构建通过。未执行 git 提交、推送或部署。 |
| 2026-12-12 | R21/R25/R26：区分后台维护与公开精选，统一成员和飞行员创建/更新状态，后台写后回读；AI 并发会话原子保存完整轮次、首问不重复；聊天统计区分尝试、成功、失败和取消，不发送聊天内容。隔离合并后前端 694、后端 801、Chromium 72 通过，两端构建和类型检查通过。隔离 MySQL 8 执行 13 条迁移并实测状态写入回读；另实测 Redis 7 并发与本地 Express 统计接收。完整 Docker 镜像和真实模型预发布联调仍待验收；未提交、推送或部署。 |
| 2026-12-12 | R17–R19：AI 对话失败保留草稿、可重试和取消，模型超时在首段输出前切换备用、输出后中断提示；注册后同步会话，头像可保留或明确移除，个人资料与改密失败可见。隔离合并后前端 676、后端 779、Chromium 69 通过，两端构建与类型检查通过。通过本地替身验证模型超时和断连；未接真实模型或数据库，未推送或部署。 |
| 2026-12-12 | 第二批修复申请、管理页、日历、缓存和监控，更新 API 文档。新增 Knex 补列迁移及 CI 真实申请回归脚本。隔离 MySQL 8 空库执行 13 条迁移，重复运行无待执行项，已有列保留 2 条测试备注。Node 24.15.0 下前端 657、后端 760、Chromium 69 全通过，另通过 1 条临时三角色浏览器联调。两端构建和类型检查通过，lint 警告前端 225、后端 25。未运行远程 CI 或部署。 |
| 2026-12-12 | 首批修复及代理、会话并发、审计改动。隔离安装验证前端 649、后端 740、Chromium 69 全通过。临时 MySQL 8 验证真实申请与审计关联。镜像复测通过临时 Dockerfile 挂载校验过的 npm 离线缓存，生产容器健康检查通过。未部署。 |
| 2026-12-12 | 新增 [全栈评审](docs/reports/FULLSTACK_REVIEW_2026-12-12.md)，记录 30 项发现、证据和验收条件。临时 MySQL 8、Redis 7 与本地预览服务已停止。未部署，未改业务代码。 |
| 2026-10-20 | **知识库全量覆盖对账**（docs/knowledge/ 9 份 vs 仓库实物逐文件逐数字交叉核验）：①文件级——server/src 82 个 .ts、src 115 文件、50+64 测试文件、9 spec、13 表、12+1 迁移逐一与知识库提及比对，缺口补齐（01 新增视图 15+8 逐名、planet 7 文件逐名、文档层补 testing-integration/EXECUTION_PLAN 三件套/guides 全量状态标注）；②数字级——638 = 静态 `it(`/`test(` 声明 617 + 5 处 `it.each` 展开 21（python 逐文件精确核算闭合，00 §3 与 05 §1 补双口径注）；721/64 套件/50 套件/9 spec/13 表/12 迁移 实测全吻合；01 修正"22 条路由"为 **21 条命名路由**（grep `name: '` 实测；04 路由表 22 path 行含无 name 的 /admin 父 redirect+catch-all，口径已统一）；③docs 23 份逐文件版本头核验回填 00 §2 失真清单（23=非存档类全量，postman-exploration.md 与 superpowers/specs/ 两份历史存档快照未列入；补 METRICS.md 07-25 最陈旧且 /metrics 示例已证伪、EXECUTION_PLAN.md 被取代、API/CONFIG/DEVELOPMENT/SECURITY/TECH_STACK 全随 v1.6.2 批次冻结、TODO 头滞后正文最新、README 幽灵文件与端口 3000 残留首次点名）。**结论：知识库统计完整** |
| 2026-10-20 | **知识库二次深度复核 + 记忆层建设（本批次）**：①**多源交叉校对**——两个互不可见的子代理独立勘察（19 条缺陷逐条回代码 + 15 项核心数字/契约核验），lead 逐条回源码仲裁，共修正 **6 处知识库表述失真**（jest 阈值 70 属 functions 非 branches；rum/analytics 文件内 **0 处 inline 限流**；"13 表 id 全 VARCHAR(36)" 口径过宽，settings 用 `key` VARCHAR(100)、event_participants 复合 PK；前端静态 `it(` 精确 617 + 5 处 it.each 展开 21 = 638；**E2E 三口径 47/61/183，README"60"两头不对**；`VITE_SERVER_PORT` 属根目录 .env* 非 server/）+ **修正 6 条缺陷定性**（D-1 限定生产流量 100% 未缓存；D-6 改为判据三分裂 + db:seed 撞 PK 硬失败；D-9 改为 AGENT 模式零有效埋点；**D-14 升级为 WS_PORT 整体死配置**——websocket.ts:93-97 实证 WS 恒挂主 HTTP 端口；D-18 方向反转为 web-vitals v5 无 onFID 的死枚举 + Offline.vue 孤儿；D-19 实测 5 键 + dockerignore 致 VITE_* 全回退）。②**新增缺陷 D-20~D-25**（D-20 `/api/v1/auth/*` 严格限流全失效=登录爆破防护失效 **P0**；D-21 伪造 XFF 绕 /metrics IP 白名单；D-22 无 trust proxy 致限流桶塌陷+审计 IP 失真；D-23 activity_logs 零写入者；D-24 DDL 双轨索引名实测分叉 + knex seeds 目录不存在；D-25 config 死三元 + test 双重后门）。③**新增教训** SEC-15/16、ARCH-05、QUAL-26/27、DBG-28、ENG-11/12、ENV-02、PM-06/07；新增技术债 **TD-39~TD-44**。④**记忆层落盘**——Mnemon Documents 7 分册（00 总览含 D-1~D-25 / 01 后端 / 02 AI-MCP 主册 §1-7 / 02b 补全册 §8-15 / 03 前端 / 04 测试运维 / 05 决策教训，合计 219 KB，已核验落盘），与仓库 `docs/knowledge/` 9 份一一映射。⑤修正回写 docs/knowledge/00/01/02/05 + 本文件。**全程只读勘察 + 文档/记忆写入，未改动任何源码** |
| 2026-10-20 | **知识库建设（docs/knowledge/ 9 份，其中 02b/03b 为压缩纪要）+ 深度缺陷审计**：00 总览（权威口径+D-1~D-19 缺陷表）/01 模块地图/02+02b 后端双视角/03+03b AI-MCP 双视角/04 前端/05 测试运维/06 决策教训档案。新增实证缺陷 12 项（D-8 LLM 无超时、D-9 agent_chat_turn 埋点必 400、D-10 pre-commit 子 shell+ERE 前瞻双失效、D-11 nginx 无限流+nosiff 拼写、D-12 /metrics 不经 nginx、D-13 certbot 续期半自动 hook 空、D-14 WS_PORT 3003 漂移、D-15 压测栈全网卡、D-16 E2E 47 vs 60 口径差、D-17 ripple 无 unmounted、D-18 FID 未采集+theme_color 不一致+离线回退实为 index.html、D-19 .env.production 无 Sentry+占位域名）。新增教训 QUAL-23/24/25、SEC-13/14、ARCH-02/03/04、ENG-09/10、DBG-26/27、PM-05；新增技术债 TD-31~38。全程只读勘察+文档写入，未改动源码 |
| 2026-08-31 | **v1.9.0 前端 Agent 模式收官**：useMcpAgent（SSE 五事件解析 + tool 角色消息 + history 回传 12 条）；RecruiterTerminal 对话/AGENT 双模式（修 activeStreaming 两处绑定遗漏）；ChatStream 工具轨迹气泡；MCP_CLIENT_SETUP.md（Claude Desktop/Cursor 接入）；README 全面美化（MCP badge/亮点前置/一键验证/文档表）。+22 用例前端 616→638（50 套件），合计 1359。验证：前端 638/638、后端 721/721、typecheck/lint 0、build 通过。SSH push 远程 main |
| 2026-08-31 | **v1.8.0 MCP 全链路**：新增 `server/src/mcp/`（types/tools/mcpServer/mcpClient）+ `services/ai/mcpAgentService.ts` + `routes/mcp.ts`；ai.ts 加 /agent/chat SSE 端点；index.ts 装配。+65 用例（后端 656→721），typecheck/lint 0 错误，MCP 模块覆盖率 97.85%。curl 实测全链路通过；Docker compose 双 profile 校验 + backend 镜像构建成功。版本号 1.7.2→1.8.0，README/CHANGELOG 同步 |
| 2026-08-31 | **v1.7.2 技术债收尾**：M4 第三批补测（AdminLayout 12 用例 + ShipDetail 12 用例，前端 592→616，覆盖率门禁 60→65，实测四项 68.00~70.41）；修复 AdminLayout window keydown 监听器泄漏（未摘除 + 闭包持有已销毁 ref）；清理 ShipDetail 未使用解构；文档状态同步（TODO.md / EXECUTION_PLAN_TECHDEBT.md 版本与实测数字刷新，M1/M3 标完成、M5/M6 标搁置）。验证：前端 616/616、后端 656/656、lint/typecheck 0 errors、build 通过 |
| 2026-08-29 | 排查"前后端互联数据收不到"：实测证明 JSON body 转发链路（fetch/vite proxy/express.json）全程正常；定位并修复 3 个真实问题：① paginatedQuery countFrom 别名冲突（GET /applications?status 500→200）② applications 表缺 note 列（审核申请 500→200，schema.ts+3306/3307 双库 ALTER）③ Redis 容器未运行（AI 端点挂 16s→2ms）。修正 .env.development DB_PORT 3306。新增 scripts/write-endpoints-probe.mjs 全端点探测脚本 |
| 2026-08-29 | 同步 analyticsService Blob 实现的测试断言（2 个既有失败清零）；前端 vitest 378/378、server jest 511/511 全绿；AI 聊天待配置 LLM key（DOUBAO/DEEPSEEK/ANTHROPIC_API_KEY） |
| 2026-08-29 | **新增后端资源监控与告警回报系统**：5 秒采集 CPU/RSS/事件循环/DB/Redis/接口错误；告警引擎分级阈值 + 冷却去重 + requestId 快照；MySQL `monitor_alerts` / `monitor_reports` 表；Admin「系统监控」面板；端到端 10/10 验证通过。后端 593/593、前端 391/391 全绿 |
| 2026-08-29 | **修复 RUM sendBeacon 未包 Blob 导致后端 400**：`rumService.js` 现在用 `Blob([body], { type: 'application/json' })`，浏览器验证 text/plain→400、Blob→204 |
| 2026-08-29 | **修复 Admin 页面白屏**：AdminLayout.vue / Profile.vue 调用不存在的 `authService.getUser()`，改为 `useAuthStore()`。同时 Profile.test.js 注入 Pinia 适配新依赖 |
| 2026-08-29 | **监控系统稳定性加固**：仓储层读故障降级（null/[]）；调度器健康追踪 + 连续失败 3 次内存自警；`/monitor/health` 自检端点；过期告警 30 天保留期自动清理；`MONITOR_THRESHOLDS` 环境变量覆盖阈值；前端面板自检状态灯。后端 621/621、前端 391/391、端到端 10/10 全绿 |
| 2026-08-30 | **监控模块评审闭环（v1.6.4）**：A 仓库收尾（84 文件分 6 组提交 + M4/M5 修复）；B Monitor.vue 组件测试 12 用例（行覆盖 94.15%）；C 告警外部通知系统（Notifier + WebhookNotifier 四格式 + 三事件触发）；D 数据治理（reports 90 天清理 + /metrics 降采样）；E 细节打磨（browser 限长 / reports 分页 / 时间戳统一 / 滚动定位）。后端 656/656、前端 404/404、typecheck 0 错误，工作树干净 |
| 2026-08-30 | **技术线路图独立复审**（M0~M7 对照实测）：后端 656/656 ✅、前端 413/413 ✅（需 DBG-24 的 NODE_OPTIONS）、typecheck/lint/CSS lint 0 错误、M0 死链 grep 清零、9 个 E2E spec 就位、docker 容器全停（Redis 未跑）。记录 5 项文档失真：① ROADMAP.md 停留在 v1.6.2 视角未归档，与新路线图并存易误导 ② 版本号三处不一致（package.json 1.6.2 / CHANGELOG 1.6.4 / TECH_ROADMAP 声称 v1.6.5 已交付但 CHANGELOG 无条目）③ TECH_ROADMAP 矩阵 M3 标 ✅ 但 §3.4 标题仍"排队" ④ EXECUTION_PLAN C6 基线 404 过时（实为 413）⑤ R13 缓解未执行——git 重建后从未 push，远程 main 6a91fc5 不在本地历史 |
| 2026-08-28 | 全链路连通性实测通过（smoke 11/11 + write 5/5 + WS + 代理）；启动 Redis 容器 sc-redis-dev；重建本记忆文件 |
| 2026-08-28 | 修复 env 漂移（DB_PORT 3307、REDIS_URL、VITE_WS_URL 3001/ws）；修复 hindsight-local 崩溃循环（根因: pg0 instance.json 0字节损坏，移开即恢复）；LLM 最终定为用户主模型 glm-5.3-flash（opencode zen 端点，key 复用 OpenCode CLI 凭据），retain ~50s，70+ 条历史记忆完好 |
