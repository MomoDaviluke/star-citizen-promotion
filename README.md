<div align="center">

<img src="./docs/assets/readme-hero.svg" alt="第四舰队 · STELLAR NEXUS — 企业级全栈星际公民舰队门户" width="100%" />

<br />
<br />

<p>
  <strong>Stellar Nexus（第四舰队）</strong> — 面向《星际公民》玩家组织的云原生全栈舰队门户与 AI 招募平台<br />
  <sub>V6 穿过舷窗电影级前端 · pgvector RAG + MCP 2.0 ReAct Agent · 零信任 RBAC 与 S3 容灾 · OpenTelemetry · Compose &amp; Helm K8s 双轨交付</sub>
</p>

<!-- 分组徽章：第一行 CI / 质量 / 安全 / 协议 -->
<p>
  <a href="https://github.com/MomoDaviluke/star-citizen-promotion/actions/workflows/ci.yml"><img src="https://img.shields.io/github/actions/workflow/status/MomoDaviluke/star-citizen-promotion/ci.yml?branch=main&style=flat-square&logo=githubactions&logoColor=white&label=CI%20Pipeline" alt="CI Pipeline" /></a>
  <a href="https://github.com/MomoDaviluke/star-citizen-promotion/actions/workflows/release.yml"><img src="https://img.shields.io/github/actions/workflow/status/MomoDaviluke/star-citizen-promotion/release.yml?style=flat-square&logo=githubactions&logoColor=white&label=Signed%20Release" alt="Signed Release" /></a>
  <a href="#-质量门禁与实测基线"><img src="https://img.shields.io/badge/Tests-1%2C800_Unit_%2B_115_E2E-10b981?style=flat-square" alt="Tests: 1,800 Unit + 115 E2E" /></a>
  <a href="#-质量门禁与实测基线"><img src="https://img.shields.io/badge/Trivy_%26_Gitleaks-0_High%2FCrit_%C2%B7_0_Leaks-0ea5e9?style=flat-square" alt="Trivy and Gitleaks: 0 High/Crit, 0 Leaks" /></a>
  <a href="./LICENSE"><img src="https://img.shields.io/badge/License-MIT-64748b?style=flat-square" alt="License: MIT" /></a>
</p>

<!-- 分组徽章：第二行 核心技术栈与交付契约 -->
<p>
  <a href="https://vuejs.org/"><img src="https://img.shields.io/badge/Frontend-Vue_3.5_%2B_Vite_8-4FC08D?style=flat-square&logo=vue.js&logoColor=white" alt="Vue 3.5 + Vite 8" /></a>
  <a href="https://www.typescriptlang.org/"><img src="https://img.shields.io/badge/Backend-Express_4_%2B_TS_5-3178C6?style=flat-square&logo=typescript&logoColor=white" alt="Express 4 + TS 5" /></a>
  <a href="./docs/guides/MCP_CLIENT_SETUP.md"><img src="https://img.shields.io/badge/MCP_2024--11--05-JSON--RPC_2.0-f59e0b?style=flat-square" alt="MCP 2024-11-05 JSON-RPC 2.0" /></a>
  <a href="./docs/openapi.json"><img src="https://img.shields.io/badge/OpenAPI-3.1.0_(78_DTOs)-85EA2D?style=flat-square&logo=openapiinitiative&logoColor=black" alt="OpenAPI 3.1.0 (78 DTOs)" /></a>
  <a href="./deploy/helm/stellar-nexus"><img src="https://img.shields.io/badge/Delivery-Compose_%2B_K8s_Helm-326CE5?style=flat-square&logo=kubernetes&logoColor=white" alt="Compose + K8s Helm" /></a>
</p>

<p>
  <a href="#-核心技术亮点">核心亮点</a> ·
  <a href="#-界面预览">实机画廊</a> ·
  <a href="#-企业级总体架构">总体架构</a> ·
  <a href="#-ai-招募官与-mcp-协议">AI 与 MCP</a> ·
  <a href="#-企业级平台能力矩阵">企业能力</a> ·
  <a href="#-质量门禁与实测基线">质量基线</a> ·
  <a href="#-快速开始与双轨交付">快速开始</a> ·
  <a href="#-文档与折叠参考">文档导航</a>
</p>

</div>

---

## 🎯 核心技术亮点

<table>
  <tr>
    <td width="50%" valign="top">
      <h3>🎬 V6「穿过舷窗」与强类型前端</h3>
      <ul>
        <li><strong>沉浸式视觉引擎</strong>：首屏「穿过舷窗」分层视差、<strong>航道跃迁 2.0</strong>（方向光幕 / 斜切光刃 / 色温光轨）、<code>prefers-reduced-motion</code> 无障碍降级与模块级弹窗焦点栈。</li>
        <li><strong>极致工程收敛</strong>：4 个核心大视图拆至 <code>≤ 220</code> 行，基于 <code>docs/openapi.json</code> 自动生成 <strong>78 个 DTO</strong>（<code>src/types/api.d.ts</code>）。</li>
        <li><strong>零容忍门禁</strong>：核心模块完成 TypeScript 迁移，全量通过 <code>vue-tsc --noEmit</code>、ESLint <code>--max-warnings=0</code> 与 CSS 变量断链扫描。</li>
      </ul>
    </td>
    <td width="50%" valign="top">
      <h3>🤖 RAG + MCP 双模式 AI 招募官</h3>
      <ul>
        <li><strong>pgvector 语义检索</strong>：基于 PostgreSQL 16（1024 维向量）实现舰队知识库幂等入库与相似度检索。</li>
        <li><strong>AI-SLOT 通用槽位制</strong>：聊天 / 嵌入 / 备用三槽位兼容 OpenAI 协议（DeepSeek / 豆包 / Ollama / vLLM）并支持 Anthropic 降级，无 Key 时优雅降级不阻断主站。</li>
        <li><strong>标准 MCP 2.0 ReAct Agent</strong>：SSE 流式输出 + HUD 工具调用轨迹可视化，对外暴露 <code>POST /api/v1/mcp</code>（<code>MCP_API_KEYS</code> 多密钥）并配 Redis Lua UTC 日配额闸门。</li>
      </ul>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <h3>🔐 零信任安全与 3-2-1 容灾基座</h3>
      <ul>
        <li><strong>零信任认证与 RBAC</strong>：15m Access + 7d 轮换 Refresh Cookie（家族防重放 + 10s 并发宽限）、设备会话精准下线、5 角色 RBAC、CSRF Origin 守卫、TOTP MFA 与 OIDC 适配器。</li>
        <li><strong>高可用与只读分流</strong>：<code>createApp()</code> 解耦、HTTP/WS/SSE/DB 优雅停机、3 态熔断、Redis 共享限流 / O(1) 缓存 / WS PubSub 与可选 <code>DB_READ_HOST</code> 只读副本。</li>
        <li><strong>S3 加密容灾与供应链</strong>：19 条正向迁移、UID <code>10001</code> S3 加密备份 + HMAC 自动还原演练；全非 root 只读容器 + Gitleaks / Trivy / CycloneDX / Cosign 门禁。</li>
      </ul>
    </td>
    <td width="50%" valign="top">
      <h3>🔭 全链路可观测与双轨云原生交付</h3>
      <ul>
        <li><strong>OpenTelemetry 按需追踪</strong>：接入 <code>OTEL_EXPORTER_OTLP_ENDPOINT</code> 自动关联 Express / HTTP / MySQL2 / PG / Redis Span、<code>X-Trace-Id</code> 与 Winston JSON <code>traceId</code>。</li>
        <li><strong>Prometheus &amp; Grafana</strong>：独立注册表输出 8 类核心指标，配套 <code>deploy/observability/</code>（10 条 SLO 告警规则 + 16 面板 Grafana 看板）。</li>
        <li><strong>Compose + Helm K8s 双轨</strong>：Docker Compose 双 Profile 一键生产编排；Helm Chart 含 API/Worker 分离、Migrate Hook、HPA/PDB/NetworkPolicy/ExternalSecret 与 <code>release.yml</code> 签名晋级。</li>
      </ul>
    </td>
  </tr>
</table>

---

## ✨ 界面预览

<table>
  <tr>
    <td width="50%" align="center">
      <img src="./docs/assets/preview-hero.png" alt="V6 首屏穿过舷窗与航道光轨" />
      <br />
      <strong>V6 首屏「穿过舷窗」</strong>
      <br />
      <sub>分层视差、航道导航光轨与章节标尺</sub>
    </td>
    <td width="50%" align="center">
      <img src="./docs/assets/preview-fleet.png" alt="04 号机库舰队展厅" />
      <br />
      <strong>04 号机库舰队展厅</strong>
      <br />
      <sub>深空与蓝图白纸双层节奏、多维舰型筛选</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center">
      <img src="./docs/assets/preview-ai-agent.png" alt="AI 招募官与 MCP Agent 工具轨迹" />
      <br />
      <strong>AI 指挥官 · AGENT 模式</strong>
      <br />
      <sub>SSE 流式输出 + MCP 实时工具调用轨迹 HUD</sub>
    </td>
    <td width="50%" align="center">
      <img src="./docs/assets/preview-admin-monitor.png" alt="自研系统资源监控与告警面板" />
      <br />
      <strong>自研系统监控面板</strong>
      <br />
      <sub>5s 资源采样曲线、依赖健康、告警认领与 <code>traceId</code> 链路追踪</sub>
    </td>
  </tr>
</table>

---

## 🧭 企业级总体架构

```mermaid
flowchart TB
    Client["浏览器 / PWA / 外部 MCP 客户端"]

    subgraph Edge["边缘代理与网关层 · Nginx 1.27 非 root (UID 101 · 8080/8443) / K8s Ingress"]
        NGX["TLS 1.2/1.3 · 6 项安全响应头 · 静态资产长缓存<br/>/api/v1/ai/ 无缓冲 SSE 180s · 公网仅暴露 /health/live"]
    end

    subgraph Compute["无状态应用与独立调度层 (RUN_MODE = api / worker / all)"]
        FE["Vue 3.5 + Vite 8 + TypeScript SPA<br/>Pinia · Vue Router 5 · GSAP · OpenAPI DTOs · Workbox PWA"]
        API["API 多副本集群 (Express 4 + TS 5 · UID 1001)<br/>createApp() · 3 态熔断 · 分层超时 · 5 角色 RBAC · WS (/ws)"]
        WRK["独立 Worker 节点 (无 HTTP 端口)<br/>Redis 分布式锁调度：5s 采样 · 告警评估 · 过期会话清理"]
        AGENT["AI & MCP 协议引擎<br/>MCP JSON-RPC 2.0 · ReAct Agent · AI-SLOT 降级链"]
    end

    subgraph Data["数据持久化 · 缓存与异地容灾层"]
        REDIS[("Redis 7<br/>Lua 共享限流 · O(1) 域版本缓存<br/>WS Pub/Sub · 分布锁 · LLM 日配额")]
        MYSQL[("MySQL 8.0 主库<br/>19 条 forward-only Knex 迁移<br/>有限排队与慢查询脱敏")]
        MYSQL_RO[("MySQL 只读副本 (可选)<br/>DB_READ_HOST 公网只读分流")]
        PG[("PostgreSQL 16 + pgvector<br/>1024 维知识向量检索")]
        S3[("S3 兼容 3-2-1 加密容灾<br/>backup.sh (UID 10001) + HMAC 清单<br/>verify-restore.sh 自动还原演练")]
    end

    subgraph Obs["全链路可观测 · 契约与双轨交付"]
        OTEL["OpenTelemetry (OTLP HTTP)<br/>X-Trace-Id + Winston traceId 关联"]
        PROM["Prometheus + Alertmanager + Grafana<br/>8 类指标 · 10 条 SLO 告警 · deploy/observability/"]
        DELIVERY["双轨交付与供应链门禁<br/>Compose 双 profile · Helm Chart (HPA / PDB / NetworkPolicy / ExternalSecret)<br/>release.yml 多架构镜像 · Trivy · CycloneDX SBOM · Cosign"]
    end

    Client --> NGX
    NGX --> FE
    NGX -->|"反向代理 / Upgrade /ws"| API
    API --> AGENT
    API <--> REDIS
    WRK <--> REDIS
    API <--> MYSQL
    API -.->|"可选只读查询"| MYSQL_RO
    WRK --> MYSQL
    AGENT <--> PG
    AGENT <--> REDIS
    MYSQL -->|"AES 加密 + HMAC 清单"| S3
    PG -->|"AES 加密 + HMAC 清单"| S3
    API --> OTEL
    WRK --> OTEL
    API --> PROM
    S3 -.->|"node_exporter textfile 备份心跳"| PROM
    Obs -.->|"契约校验 & 签名发布"| Compute
```

---

## 🤖 AI 招募官与 MCP 协议

项目实现了 **Model Context Protocol（2024-11-05）** 核心协议栈与 **ReAct Agent 循环**，既在前端全息终端实时可视化工具调用轨迹，也通过 `POST /api/v1/mcp` 对外暴露标准 JSON-RPC 2.0 端点（支持 `MCP_API_KEYS` 多密钥认证）：

```mermaid
sequenceDiagram
    actor User as 玩家 / 外部 MCP 客户端
    participant UI as "RecruiterTerminal (SSE)"
    participant Agent as "McpAgentService (ReAct)"
    participant LLM as AI-SLOT LLM 降级链
    participant MCP as "McpServer (JSON-RPC 2.0)"
    participant SVC as Fleet / Event Service

    User->>UI: 提问（如“第四舰队目前有哪些主力护航舰？”）
    UI->>Agent: POST /api/v1/ai/agent/chat (SSE)
    Agent->>LLM: 决策轮（非流式 · maxTokens=300 控延迟）
    LLM-->>Agent: "[tool_call] query_fleet / get_fleet_stats"
    Agent->>MCP: InProcessTransport → tools/call
    MCP->>SVC: 参数钳制查询（零直接触库）
    SVC-->>MCP: 结构化结果 / 工具级 isError 兜底
    MCP-->>Agent: "[tool_result] 回填上下文"
    Agent-->>UI: event: tool_call（前端渲染 HUD 轨迹气泡）
    Agent->>LLM: 最终轮（流式生成 + 首段前故障自动切备用槽位）
    LLM-->>UI: event: token → metadata → done
```

- **AI-SLOT 通用槽位制**：聊天（`LLM_CHAT_*`）、嵌入（`LLM_EMBED_*`）、备用（`LLM_FALLBACK_*`）三槽位全部兼容 OpenAI 协议，并支持 Anthropic 原生降级；**未配置任何 API Key 时服务正常启动并优雅降级**，不阻断主站运行。
- **双层错误模型**：协议级错误走 JSON-RPC `error`，业务级失败收敛为 `result.isError` 回填 LLM 解释，对话不中断。
- **外部客户端直连**：Claude Desktop / Cursor 接入方式见 [MCP 客户端接入指南](./docs/guides/MCP_CLIENT_SETUP.md)。

---

## 🔐 企业级平台能力矩阵

| 能力域 | 核心落地机制 | 源码 / 手册锚点 |
|---|---|---|
| **容灾与高可用（HA）** | `createApp()` 解耦与 HTTP/WS/SSE/DB 优雅停机；3 态熔断器 + 分层超时抑制 `504`；`RUN_MODE=api\|worker\|all` + Redis 共享限流 / O(1) 缓存 / WS PubSub / 分布锁；`DB_READ_HOST` 可选读副本；UID `10001` S3 加密备份 + HMAC 自动还原演练 | [app.ts](./server/src/app.ts) · [lifecycle.ts](./server/src/bootstrap/lifecycle.ts) · [DISASTER_RECOVERY.md](./docs/guides/DISASTER_RECOVERY.md) |
| **零信任安全与合规** | 15m Access + 7d 轮换 Refresh Cookie（家族防重放 + 10s 并发宽限）；设备会话管理；5 角色 RBAC；CSRF Origin 守卫；SMTP 重置 + TOTP MFA + OIDC 适配器；审计脱敏 CSV 防注入；非 root 只读容器 + `*_FILE` Secrets + Trivy/Gitleaks/Cosign | [sessionService.ts](./server/src/services/sessionService.ts) · [permissions.ts](./server/src/config/permissions.ts) · [SECURITY.md](./docs/guides/SECURITY.md) |
| **可观测性与权威契约** | 按需 OpenTelemetry（`X-Trace-Id` + Winston `traceId` 关联）；Prometheus 8 类指标 + 10 条 SLO 告警 + 16 面板 Grafana 看板；Zod Schema-first 生成 OpenAPI 3.1.0（58 路径 / 78 Schema）与 `src/types/api.d.ts`（78 DTO），CI 零漂移校验 | [schemas.ts](./server/src/contracts/schemas.ts) · [openapi.json](./docs/openapi.json) · [deploy/observability/](./deploy/observability) |
| **Compose & Helm 双轨交付** | Docker Compose 双 Profile（默认开发集成 / `--profile production` 全栈生产）；K8s Helm Chart（API & Worker 分离、Pre-Upgrade Migrate Hook、HPA/PDB/NetworkPolicy/ExternalSecret）；`release.yml` 双架构构建、SBOM、Cosign 签名与 SLO 晋级门禁 | [deploy/helm/stellar-nexus/](./deploy/helm/stellar-nexus) · [release.yml](./.github/workflows/release.yml) · [SLO_RELEASE_GATE.md](./docs/guides/SLO_RELEASE_GATE.md) |

<details>
<summary><strong>🔍 展开查看四大能力域源码锚点与详细机制清单</strong></summary>

#### 1. 容灾与高可用（Resilience & HA）

| 能力域 | 落地机制与关键实现 | 源码 / 手册锚点 |
|---|---|---|
| **无监听工厂与优雅生命周期** | `createApp()` 与进程生命周期彻底解耦；收到 `SIGTERM` 后依次发送 WS `1001` 关闭帧、排空活跃 HTTP/SSE 连接、关闭调度器并回收双库/Redis 连接池。 | [app.ts](./server/src/app.ts) · [lifecycle.ts](./server/src/bootstrap/lifecycle.ts) |
| **故障隔离与连接池护栏** | 3 态熔断器（Closed / Half-Open / Open）独立保护 Redis 与各 LLM 槽位；MySQL 连接池设有限排队上限与慢查询参数脱敏；Redis 设 `≤ 50ms` 快速降级；API/AI 分层超时并抑制 `504` 迟到回包。 | [circuitBreaker.ts](./server/src/utils/circuitBreaker.ts) · [requestTimeout.ts](./server/src/middleware/requestTimeout.ts) |
| **多副本水平扩展（E2）** | `RUN_MODE=api\|worker\|all` 解耦无状态 API 与后台调度；Redis Lua 共享限流（含 IPv6 `/64` 归一化）、O(1) 域版本号 HTTP 缓存失效、WS Redis Pub/Sub 跨节点实时会话撤销（`4001`）、Redis 分布式周期锁防重复告警。 | [worker.ts](./server/src/worker.ts) · [wsEventBus.ts](./server/src/services/wsEventBus.ts) · [distributedLock.ts](./server/src/utils/distributedLock.ts) |
| **3-2-1 加密容灾与自动还原演练** | UID `10001` 最小化备份容器每日加密打包 MySQL + PG 并上传 S3 兼容存储；HMAC 独立派生密钥签名批次清单（严格隔离未发布残余批次）；`verify-restore.sh` 在独立容器自动验签解密、校验只读 `checkSchema` 与行数并输出 `backup_last_success_timestamp_seconds`。 | [DISASTER_RECOVERY.md](./docs/guides/DISASTER_RECOVERY.md) · [backup.sh](./backup/backup.sh) · [verify-restore.sh](./backup/verify-restore.sh) |
| **可选只读副本分流** | 支持配置 `DB_READ_HOST` 将公网舰库等高频只读查询显式路由至只读副本，主库故障自动回退；认证、事务与写后回读严格锁定主库；提供 `seed-fleet.mjs` 单一事实源舰库种子。 | [pool.ts](./server/src/database/pool.ts) · [seed-fleet.mjs](./server/scripts/seed-fleet.mjs) |

#### 2. 零信任安全与合规（Zero-Trust & Compliance）

| 防线维度 | 已落地机制 | 源码 / 配置锚点 |
|---|---|---|
| **双 Token 轮换与设备会话** | **15 分钟 Access JWT** + **7 天不透明轮换 Refresh Token**（库内仅存 SHA-256 摘要，全部走 `HttpOnly` + `SameSite=Strict` + `Secure(prod)` Cookie）；检测重放立即吊销整条 `token_family` 并保留 10s 并发宽限（`200`/`409`/`401`）；支持前后端设备会话列表与单设备精准下线。 | [sessionService.ts](./server/src/services/sessionService.ts) · [auth.ts](./server/src/middleware/auth.ts) |
| **账号恢复 · MFA · OIDC** | 标准 SMTP / DevConsole 密码重置令牌（SHA-256 落库、单次失效）；全员/管理员自助 **TOTP MFA**（防时间步重放 + HKDF/AES-GCM 密钥加密）；可插拔 **OIDC 身份提供者适配器**（Discovery + PKCE + JWKS 验签）。 | [mfaService.ts](./server/src/services/mfaService.ts) · [oidcAdapter.ts](./server/src/services/oidcAdapter.ts) · [mailService.ts](./server/src/services/mailService.ts) |
| **5 角色 RBAC 与来源守卫** | 收敛 `super_admin` / `admin` / `recruiter` / `operator` / `member` 5 角色细粒度权限矩阵；Cookie 写请求强制 **CSRF Origin/Referer 守卫**；入队私密 64 位回执仅返回一次，旧邮箱枚举查询统一 `410 Gone`；独立 `/privacy` 隐私页面。 | [permissions.ts](./server/src/config/permissions.ts) · [csrfOriginGuard.ts](./server/src/middleware/csrfOriginGuard.ts) |
| **审计合规 · MCP 鉴权与配额** | 变更审计严格脱敏（仅收录许可字段与枚举状态），支持 JSON 与 **防公式注入（`= + - @` 转义）CSV** 导出；MCP 端点支持多密钥轮换鉴权（`MCP_API_KEYS`）；Redis Lua 原子化执行 UTC 每日 LLM 请求与 Token 配额（缓存命中免费，支持 Fail-Closed）。 | [tokenBudget.ts](./server/src/services/ai/tokenBudget.ts) · [mcp.ts](./server/src/routes/mcp.ts) · [SECURITY.md](./docs/guides/SECURITY.md) |
| **容器最小特权与供应链安全** | API 与独立 Migrate 镜像运行于 UID `1001`、Nginx 运行于 UID `101`、Backup 运行于 UID `10001` 且兼容只读根文件系统；全敏感变量支持 `*_FILE` Docker/K8s Secret 挂载；CI & 发布流水线集成 **Gitleaks**、**Trivy（FS/镜像/Rego）**、**CycloneDX 双 SBOM** 与 **Cosign 无密钥签名**。 | [Dockerfile](./Dockerfile) · [Dockerfile.nginx](./Dockerfile.nginx) · [release.rego](./deploy/trivy/release.rego) |

#### 3. 全链路可观测性与权威契约（Observability & OpenAPI Contracts）

- **OpenTelemetry 全链路追踪（按需加载）**：通过 `OTEL_EXPORTER_OTLP_ENDPOINT` 按需挂载 `NodeTracerProvider`，自动/显式追踪 Express、HTTP、MySQL2、PostgreSQL 与 Redis Span；支持 W3C `traceparent` 上游传播、全响应注入 `X-Trace-Id` 与 Winston JSON 结构化日志 `traceId` 自动关联；未配置端点时零导出与脱敏开销。
- **8 类 Prometheus 指标与 SLO 告警看板**：独立 `prom-client` 注册表输出 `db_slow_queries_total`、`circuit_breaker_state`、`cache_requests_total`、`llm_requests_total`、`llm_first_token_duration_seconds`、`llm_daily_quota_ratio`、`ws_active_connections`、`applications_submitted_total`、`deprecated_api_requests_total`、`mcp_requests_total`；配套 [deploy/observability/](./deploy/observability) 中的 `prometheus.yml`、`alerts.yml`（10 条 SLO 告警规则）与 `grafana-dashboard.json`（16 个可视化查询面板）。
- **Zod Schema-first OpenAPI 3.1.0 权威契约**：以 [server/src/contracts/schemas.ts](./server/src/contracts/schemas.ts) 为单一事实源生成 [docs/openapi.json](./docs/openapi.json)（58 条路径 / 78 个 Schema），再由 `npm run types:generate` 自动同步前端强类型契约 [src/types/api.d.ts](./src/types/api.d.ts)（78 个 DTO/信封），并在 CI/发布流水线强制 `git diff --exit-code` 校验零漂移。

#### 4. 双轨交付与签名多架构发布

- **Docker Compose 双 Profile**：默认 profile（`migrate` + `backend` + `mysql` + `postgres` + `redis`）满足开发与集成测试；`--profile production` 一键拉起含非 root Nginx 边缘代理、3-2-1 加密 `backup` 与 Certbot 自动续期的完整生产栈。
- **Kubernetes Helm Chart（[deploy/helm/stellar-nexus/](./deploy/helm/stellar-nexus)）**：内置 API & Worker 分离部署、Pre-Upgrade `job-migrate` Hook（仅挂载 DDL 凭据）、`HPA` 自动弹性、`PDB` 最小可用保障、精细 `NetworkPolicy`、`ExternalSecret` 集成、非 root 只读 FS 安全上下文与 ConfigMap 密钥防遮蔽校验。
- **签名多架构发布流水线（[.github/workflows/release.yml](./.github/workflows/release.yml)）**：打标 `v*.*.*` 自动执行全套质量与 Helm/Kubeconform/Trivy Rego 门禁 → 构建推送 `linux/amd64,linux/arm64` 四镜像（`api` / `migrate` / `nginx` / `backup`）→ 双架构 Trivy 扫描与 CycloneDX SBOM 证明 → **Cosign** 无密钥签名 → 经 [scripts/release-helm.sh](./scripts/release-helm.sh) 按不可变摘要部署 `staging` 并结合 30 分钟容量压测与 [SLO_RELEASE_GATE.md](./docs/guides/SLO_RELEASE_GATE.md) 人工审批晋级 `production`。

</details>

---

## 📊 质量门禁与实测基线

> 下表数据全部来源于 Phase E1 → E6 完结收口、Checkpoint 3 终审与 `origin/main` 远端 GitHub Actions CI（8/8 Job 全绿）实测记录（见 [RELEASE-CANDIDATE.md](./RELEASE-CANDIDATE.md) 与 [E6 完结交接报告](./docs/superpowers/handoffs/2026-12-15-enterprise-e6-final-handoff.md)）：

| 验收维度 | 实测命令 / 工具链 | 实测结果 |
|---|---|---|
| **单元测试总数** | 前端 Vitest（默认 + `VITE_USE_API=true` 双环境）+ 后端 Jest | **1,800 项 100% 通过**（前端 75 文件 **832** + 后端 91 套件 **968**） |
| **Chromium E2E 回归** | Playwright 1.58.2 Chromium（`ubuntu-24.04` CI + 本地） | **Mock 115 项 + 真实后端 2 项全部通过** |
| **严格代码与类型门禁** | `eslint --max-warnings=0` + `vue-tsc --noEmit` + `tsc --noEmit` + `css-var-lint.mjs` | **双端 0 错误 / 0 警告**；CSS 变量 0 断链 |
| **安全与容器扫描** | Trivy 0.65.0（FS + Rego + 4 镜像）+ Gitleaks + `npm audit --omit=dev` | **Trivy 全仓与 API/Migrate/Nginx/Backup 四镜像 0 HIGH / 0 CRITICAL** · **Gitleaks 0 泄露** · **双端生产依赖 0 漏洞** |
| **OpenAPI 契约一致性** | `openapi:generate` + `types:generate` + Swagger Parser | **58 路径 / 78 Schema** 与 `src/types/api.d.ts` **0 漂移** |
| **K8s Helm & Compose** | `helm lint --strict` + `helm template` + `kubeconform` + `docker compose config` | **Helm 22 资源 0 错误 0 警告**（21 valid / 1 CRD skipped）；**3 套 Compose 配置全过** |
| **容灾与可观测演练** | `stellar-migrate`（UID `1001` 只读 FS）+ MinIO S3 还原演练 + OTLP/Promtool | **19 条正向迁移幂等通过**（`19→0`）、S3 加密验签还原通过、**10 告警 + 16 看板查询**通过 |

---

## 🚀 快速开始与双轨交付

### 方式一：Docker Compose 生产编排（单机 / 轻量集群）

```bash
git clone https://github.com/MomoDaviluke/star-citizen-promotion.git
cd star-citizen-promotion
cp .env.production.example .env
# 编辑 .env，填入 JWT_SECRET(>=32位)、DB_PASSWORD、PG_PASSWORD、SERVER_NAME 等必填项（生产推荐挂载 *_FILE 密钥）

docker compose --profile production up -d --build
docker compose exec backend node dist/scripts/bootstrapAdmin.js --promote your@email.com
```

### 方式二：Kubernetes Helm Chart 交付（多副本云原生集群）

```bash
helm lint --strict deploy/helm/stellar-nexus -f deploy/helm/stellar-nexus/values-prod.example.yaml
helm upgrade --install stellar-nexus deploy/helm/stellar-nexus \
  -f deploy/helm/stellar-nexus/values-prod.example.yaml \
  --namespace stellar-nexus --create-namespace
```

> 完整的摘要部署、SLO 容量门禁与 `staging → production` 晋级流程请见 [SLO 发布门禁指南](./docs/guides/SLO_RELEASE_GATE.md) 与 [release-helm.sh](./scripts/release-helm.sh)。

### 方式三：本地开发环境

> 环境要求：Node.js `>=20.19`（推荐 `22.x`）、MySQL `8.0+`；如需启用 AI 招募官或分布式能力，另需 Redis `7+` 与 PostgreSQL `16 (pgvector)`。

```bash
npm ci && npm --prefix server ci
cp server/.env.example server/.env.development
npm --prefix server run db:migrate && npm --prefix server run db:seed

# 分别启动后端 (3001) 与前端 Vite Dev (5173，自动代理 /api)
npm --prefix server run dev
npm run dev
```

---

## 📚 文档与折叠参考

<details>
<summary><strong>📦 完整技术栈清单</strong></summary>

| 层级 | 技术与版本 |
|---|---|
| **前端核心** | Vue 3.5 · Vue Router 5 · Pinia 3 · TypeScript 5.8 · Vite 8 · GSAP 3.15 · vite-plugin-pwa 1.3 · web-vitals 5 · @sentry/vue 10（懒加载） |
| **后端核心** | Express 4.21 · TypeScript 5.8 · Zod 4.6 · mysql2 3.12 · Knex 3.3 · pg 8.22 (pgvector) · ioredis 6 · ws 8.18 · jose 6.3 · nodemailer 10.6 · Helmet 8 · Winston 3.19 |
| **可观测与契约** | OpenTelemetry SDK/OTLP HTTP · prom-client 15 · Prometheus · Alertmanager · Grafana · OpenAPI 3.1.0 (`docs/openapi.json` → `src/types/api.d.ts`) |
| **测试与安全门禁** | Vitest 4 · @vue/test-utils 2.4 · Jest 29 · Supertest 7 · Playwright 1.58 · ESLint 9 (`--max-warnings=0`) · `vue-tsc` · Gitleaks · Trivy · Kubeconform · Cosign · CycloneDX |
| **基础设施与交付** | Docker 多阶段非 root 构建 (`node:22-alpine`) · Nginx 1.27 Alpine (UID `101`) · MySQL 8.0 · PostgreSQL 16 (pgvector) · Redis 7 · Kubernetes Helm Chart · GitHub Actions CI & Signed Release |

</details>

<details>
<summary><strong>🔌 AI-SLOT 配置与 MCP 协议快速验证</strong></summary>

```bash
# AI-SLOT 环境变量示例（放入 server/.env.development 或挂载 *_FILE Secret）
LLM_CHAT_API_KEY=sk-xxx
LLM_CHAT_BASE_URL=https://api.deepseek.com/v1
LLM_CHAT_MODEL=deepseek-chat

# 本地 Ollama 零成本嵌入（1024 维，与 pgvector schema 一致）
LLM_EMBED_API_KEY=ollama
LLM_EMBED_BASE_URL=http://localhost:11434/v1
LLM_EMBEDDING_MODEL=bge-m3

# 向量库建表 + 幂等知识入库
npm --prefix server run ai:migrate
npm --prefix server run ai:ingest

# 验证 MCP JSON-RPC 2.0 端点（若配置了 MCP_API_KEYS 请附带 Authorization: Bearer <key>）
curl -s -X POST http://localhost:3001/api/v1/mcp \
  -H 'Content-Type: application/json' \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/list"}'
```

</details>

<details>
<summary><strong>🧪 常用验证与测试命令</strong></summary>

```bash
# 前端：类型检查 / 零警告 Lint / CSS 变量门禁 / 单元测试 / 生产构建 / 生产依赖审计
npm run typecheck
npm run lint
node scripts/css-var-lint.mjs
npm run test:run
npm run build
npm audit --omit=dev --audit-level=high

# 后端：类型检查 / 零警告 Lint / 单元测试 / OpenAPI 校验 / 编译 / 生产依赖审计
npm --prefix server run typecheck
npm --prefix server run lint
npm --prefix server test -- --runInBand --forceExit
npm --prefix server run openapi:generate
npm run types:generate
npm --prefix server run build
npm --prefix server audit --omit=dev --audit-level=high

# E2E、Compose 与 Helm 校验
npx playwright test --project=chromium
docker compose --profile production config --quiet
helm lint --strict deploy/helm/stellar-nexus -f deploy/helm/stellar-nexus/values-prod.example.yaml
```

</details>

<details>
<summary><strong>🗂️ 项目目录与完整工程文档导航</strong></summary>

```text
star-citizen-promotion/
├── src/                      # Vue 3 + TS 前端（V6 穿过舷窗、航道跃迁 2.0、AI 终端、设备管理与后台）
│   └── types/api.d.ts        # 从 docs/openapi.json 自动生成的 78 个强类型 DTO
├── server/                   # Express + TS 后端（createApp、Worker、MCP、RAG、OTel、RBAC/MFA/OIDC）
│   ├── migrations/           # 19 条 forward-only Knex 数据库迁移 + pg/ 向量迁移
│   ├── src/contracts/        # Zod Schema-first 契约与 OpenAPI 3.1.0 生成器
│   ├── src/observability/    # OpenTelemetry Tracing 与 Prometheus Metrics 注册表
│   ├── scripts/              # seed-fleet / generate-openapi / 迁移与安全演练脚本
│   └── src/scripts/          # bootstrapAdmin / ai:migrate / ai:ingest
├── backup/                   # UID 10001 非 root S3 加密备份、HMAC 清单与自动还原演练容器
├── deploy/
│   ├── helm/stellar-nexus/   # K8s 生产 Helm Chart（HPA / PDB / NetworkPolicy / ExternalSecret / Migrate Hook）
│   ├── observability/        # Prometheus 配置、10 条 SLO 告警规则与 Grafana 看板
│   └── trivy/release.rego    # CI/CD 工作流供应链合规 Rego 策略
├── load-tests/               # L1–L5 容量压测套件与 SLO 准入报告生成器
├── scripts/                  # Helm 发布脚本、CSS 门禁、Certbot 证书同步与安全重载脚本
├── tests/ & e2e/             # 832 前端单测（含 Helm 渲染与配置契约）+ Chromium E2E
├── docs/
│   ├── openapi.json          # 权威 OpenAPI 3.1.0 契约规范（58 路径 / 78 Schema）
│   └── guides/               # 架构、容灾、SLO 门禁、安全、观测、MCP 与部署运维手册
├── .github/workflows/        # ci.yml（全门禁 CI）与 release.yml（多架构签名发布）
├── Dockerfile / Dockerfile.nginx / docker-compose.yml / docker-compose.test.yml / nginx.conf.tmpl
└── RELEASE-CANDIDATE.md      # 上线前发布与演练清单
```

| 文档 / 工程资产 | 说明 |
|---|---|
| [发布候选说明](./RELEASE-CANDIDATE.md) / [服务端升级说明](./server/RELEASE.md) | 数据库迁移门禁、管理员引导与上线前演练步骤 |
| [容灾与备份恢复手册](./docs/guides/DISASTER_RECOVERY.md) | S3 3-2-1 加密备份、HMAC 批次清单、异地自动还原演练与 RPO/RTO SOP |
| [SLO 发布门禁指南](./docs/guides/SLO_RELEASE_GATE.md) | L1–L5 容量压测准入指标、摘要部署与 `staging → production` 审批门禁 |
| [部署指南](./docs/guides/DEPLOYMENT.md) / [Kubernetes Helm Chart](./deploy/helm/stellar-nexus) | Docker Compose 双 profile、Helm 生产编排、HTTPS 自动续期与重载 |
| [OpenAPI 3.1 权威规范](./docs/openapi.json) / [API 文档](./docs/guides/API.md) | Zod Schema-first 契约与全量接口说明 |
| [安全指南](./docs/guides/SECURITY.md) / [监控与告警](./docs/guides/MONITORING.md) | 零信任双 Token、MFA/OIDC、RBAC、OTel 追踪与 [Prometheus/Grafana 配置](./deploy/observability) |
| [MCP 客户端接入指南](./docs/guides/MCP_CLIENT_SETUP.md) / [配置指南](./docs/guides/CONFIG.md) | Claude Desktop / Cursor 接入 `/api/v1/mcp` 与前后端环境变量说明 |
| [开发指南](./docs/guides/DEVELOPMENT.md) / [技术栈](./docs/guides/TECH_STACK.md) | 本地开发规范、三层架构与目录约定 |
| [企业级演进完结交接报告](./docs/superpowers/handoffs/2026-12-15-enterprise-e6-final-handoff.md) / [变更日志](./CHANGELOG.md) | Phase E1 → E6 演进谱系、评审闭合记录与版本变更史 |

</details>

---

<div align="center">

<sub>非官方《星际公民》玩家组织项目，与 Cloud Imperium Games 无关联 · 基于 <a href="./LICENSE">MIT License</a> 开源</sub>

</div>
