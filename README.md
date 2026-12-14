<div align="center">

<img src="./docs/assets/readme-hero.svg" alt="第四舰队 · STELLAR NEXUS — Star Citizen 全栈门户" width="100%" />

<br />
<br />

[![CI Pipeline](https://github.com/MomoDaviluke/star-citizen-promotion/actions/workflows/ci.yml/badge.svg)](https://github.com/MomoDaviluke/star-citizen-promotion/actions/workflows/ci.yml)
[![Vue 3.5 + Vite 8](https://img.shields.io/badge/Frontend-Vue_3.5_%2B_Vite_8-4FC08D?style=flat-square&logo=vue.js&logoColor=white)](https://vuejs.org/)
[![Express 4 + TS](https://img.shields.io/badge/Backend-Express_4_%2B_TS_5-3178C6?style=flat-square&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![MCP 2024-11-05](https://img.shields.io/badge/MCP-JSON--RPC_2.0-f59e0b?style=flat-square)](./docs/guides/MCP_CLIENT_SETUP.md)
[![Tests](https://img.shields.io/badge/Tests-1,660_Unit_%2B_111_E2E-10b981?style=flat-square)](#-质量门禁与性能实证)
[![Prod Audit](https://img.shields.io/badge/Prod_Audit-0_High_CVE-0ea5e9?style=flat-square)](#-安全与生产运维闭环)
[![License: MIT](https://img.shields.io/badge/License-MIT-64748b?style=flat-square)](./LICENSE)

<p>
  <strong>第四舰队（Stellar Nexus）</strong> — 面向《星际公民》玩家组织的生产级全栈门户与 AI 招募平台。<br />
  将 <strong>V6 电影级舷窗交互</strong>、<strong>pgvector RAG + MCP Agent 工具协议</strong>、<strong>服务端即时会话撤销</strong> 与 <strong>全栈可观测运维</strong> 融为一体。
</p>

<p>
  <a href="#-界面预览">界面预览</a> ·
  <a href="#-核心架构">核心架构</a> ·
  <a href="#-ai-招募官与-mcp-协议">AI 与 MCP</a> ·
  <a href="#-安全与生产运维闭环">安全闭环</a> ·
  <a href="#-质量门禁与性能实证">性能与测试</a> ·
  <a href="#-快速开始">快速开始</a> ·
  <a href="#-文档与折叠参考">文档参考</a>
</p>

</div>

---

## ✨ 界面预览

<table>
  <tr>
    <td width="50%">
      <img src="./docs/assets/preview-hero.png" alt="V6 首屏穿过舷窗与航道光轨" />
      <p align="center"><strong>V6 首屏「穿过舷窗」</strong> · 分层视差、航道导航光轨与章节标尺</p>
    </td>
    <td width="50%">
      <img src="./docs/assets/preview-fleet.png" alt="04 号机库舰队展厅" />
      <p align="center"><strong>04 号机库舰队展厅</strong> · 深空与蓝图白纸双层节奏、多维舰型筛选</p>
    </td>
  </tr>
  <tr>
    <td width="50%">
      <img src="./docs/assets/preview-ai-agent.png" alt="AI 招募官与 MCP Agent 工具轨迹" />
      <p align="center"><strong>AI 指挥官 · AGENT 模式</strong> · SSE 流式输出 + MCP 实时工具调用轨迹 HUD</p>
    </td>
    <td width="50%">
      <img src="./docs/assets/preview-admin-monitor.png" alt="自研系统资源监控与告警面板" />
      <p align="center"><strong>自研系统监控面板</strong> · 5s 资源采样曲线、依赖健康、告警认领与 <code>requestId</code> 链路追踪</p>
    </td>
  </tr>
</table>

---

## 🎯 核心技术亮点

| 维度 | 核心能力与工程实现 |
|---|---|
| **🎬 V6 视觉与动效工程** | 首屏「穿过舷窗」运镜、**航道跃迁 2.0**（方向光幕、斜切光刃、导航色温光轨、首屏分拍揭幕）、`prefers-reduced-motion` 无障碍降级、模块级弹窗焦点栈（嵌套弹窗 `inert` + 引用计数滚动锁 + Safari 15 回退）。 |
| **🤖 AI 招募官 + MCP 协议** | 基于 **pgvector** 的 RAG 语义检索、**AI-SLOT 通用槽位制**（OpenAI 兼容端点自由接入 DeepSeek / 豆包 / Ollama / vLLM + Anthropic 降级链）、标准 **MCP 2024-11-05（JSON-RPC 2.0）** ReAct Agent 与外部客户端直连端点（Claude Desktop / Cursor）。 |
| **🔐 生产级安全闭环** | `HttpOnly Cookie` 认证（JSON 响应体零明文 Token）、`users.token_version` 服务端即时撤销（登出/改密同步踢出旧 HTTP 与 WebSocket `4001` 会话并消除并发竞态）、64 位私密回执（库内仅存 SHA-256 摘要，停用邮箱枚举查询返回 `410`）、独立 `/privacy` 隐私页。 |
| **📊 自研观测与运维闭环** | 5 秒采集 CPU / RSS / 事件循环 P95 / MySQL 连接池 / Redis 延迟 + 分级冷却告警 + 企微/钉钉/飞书 Webhook；Docker 多阶段非 root 镜像 + 命名卷持久化 + 固定内网 `TRUSTED_PROXIES` + MySQL/PG 双库自动备份 + Certbot 自动同步与安全重载脚本。 |

---

## 🏗️ 核心架构

```mermaid
flowchart TB
    Client["浏览器 / PWA / MCP 外部客户端"]

    subgraph Edge["边缘代理层 · Nginx 1.27 (TLS 1.2/1.3)"]
        NGX["统一 6 项安全响应头 · 静态资源长缓存<br/>/api/v1/ai/ 无缓冲 SSE 180s · 公网仅暴露 /health/live"]
    end

    subgraph App["应用服务层 (固定内网子网 172.30.0.0/24)"]
        FE["Vue 3.5 + Vite 8 SPA<br/>Pinia · Vue Router 5 · GSAP · Workbox PWA"]
        BE["Express 4 + TypeScript 5 三层架构<br/>Routes → Services → DB"]
        MON["自研监控与告警引擎<br/>MetricsCollector · AlertEngine · WebhookNotifier"]
        WS["WebSocket (/ws)<br/>token_version 鉴权 · 撤销即时 4001 断开"]
    end

    subgraph AI["AI 与 MCP 协议层"]
        MCP["MCP Server / InProcessTransport<br/>query_fleet · get_fleet_stats · query_events"]
        AGENT["ReAct Agent & RAG Service<br/>AI-SLOT 槽位制 + 多 Provider 降级链"]
    end

    subgraph Data["持久化与缓存层"]
        MYSQL[("MySQL 8.0<br/>15 条 forward-only Knex 迁移")]
        PG[("PostgreSQL 16 + pgvector<br/>1024 维知识向量库")]
        REDIS[("Redis 7<br/>原子会话存储 + LLM 缓存")]
    end

    Client --> NGX
    NGX --> FE
    NGX -->|"反向代理 (Trusted IP 172.30.0.10)"| BE
    NGX -->|"Upgrade /ws"| WS
    BE <--> MYSQL
    BE <--> REDIS
    BE --> MON
    BE --> AGENT
    AGENT <--> MCP
    MCP --> BE
    AGENT <--> PG
    AGENT <--> REDIS
```

---

## 🤖 AI 招募官与 MCP 协议

项目实现了 **Model Context Protocol（2024-11-05）** 核心协议栈与 **ReAct Agent 循环**，既在前端全息终端实时可视化工具调用轨迹，也通过 `POST /api/v1/mcp` 对外暴露标准 JSON-RPC 2.0 端点：

```mermaid
sequenceDiagram
    actor User as 玩家 / 外部 MCP 客户端
    participant UI as RecruiterTerminal (SSE)
    participant Agent as McpAgentService (ReAct)
    participant LLM as AI-SLOT LLM 降级链
    participant MCP as McpServer (JSON-RPC 2.0)
    participant SVC as Fleet / Event Service

    User->>UI: 提问（如“第四舰队目前有哪些主力护航舰？”）
    UI->>Agent: POST /api/v1/ai/agent/chat (SSE)
    Agent->>LLM: 决策轮（非流式 · maxTokens=300 控延迟）
    LLM-->>Agent: <tool_call> query_fleet / get_fleet_stats
    Agent->>MCP: InProcessTransport → tools/call
    MCP->>SVC: 参数钳制查询（零直接触库）
    SVC-->>MCP: 结构化结果 / 工具级 isError 兜底
    MCP-->>Agent: <tool_result> 回填上下文
    Agent-->>UI: event: tool_call（前端渲染 HUD 轨迹气泡）
    Agent->>LLM: 最终轮（流式生成 + 首段前故障自动切备用槽位）
    LLM-->>UI: event: token → metadata → done
```

- **AI-SLOT 通用槽位制**：聊天（`LLM_CHAT_*`）、嵌入（`LLM_EMBED_*`）、备用（`LLM_FALLBACK_*`）三槽位全部兼容 OpenAI 协议，并支持 Anthropic 原生降级；**未配置任何 API Key 时服务正常启动并优雅降级**，不阻断主站运行。
- **双层错误模型**：协议级错误走 JSON-RPC `error`，业务级失败收敛为 `result.isError` 回填 LLM 解释，对话不中断。
- **外部客户端直连**：Claude Desktop / Cursor 接入方式见 [MCP 客户端接入指南](./docs/guides/MCP_CLIENT_SETUP.md)。

---

## 🔐 安全与生产运维闭环

| 防线领域 | 已落地机制 |
|---|---|
| **会话与认证撤销** | JWT 仅存 `HttpOnly` + `SameSite=Strict` + `Secure(prod)` Cookie，登录/注册/刷新 JSON 响应体不回传明文 Token；登出与改密递增 `users.token_version`，同步校验 HTTP 与 WebSocket，已连 WS 立即收到 `4001` 断开并消除认证并发竞态；统一 7 天生命周期。 |
| **入队隐私与防枚举** | 入队成功仅一次返回 64 位随机十六进制回执，数据库仅存 SHA-256 摘要；公开查询改用 `POST /api/v1/applications/status`，旧按邮箱查询端点统一返回 `410 Gone`；AI 会话 ID 移出 URL；前端提供独立 `/privacy` 隐私说明页。 |
| **分级限流与边界防护** | 全局 API、认证（10次/15m）、刷新、AI 招募官（10次/m）、MCP Agent（6次/m）、RAG 检索（10次/m）、申请提交与管理端均设独立限流；Compose 自定义内网将 Nginx 固定在 `172.30.0.10`，默认 `TRUSTED_PROXIES=loopback,172.30.0.10`；Nginx 统一管控 6 项安全响应头并移除公网 `/health` 与 `/health/ready`。 |
| **数据安全与零脚本故障** | 15 条 forward-only Knex 迁移 + 启动只读结构门禁（绝不自动建表或向生产灌入样例）；首位管理员通过 `npm run admin:bootstrap` 命名锁安全引导；PG 连接采用分离参数避免特殊字符密码破坏 URL；Docker 命名卷持久化日志/数据并配套双层 logger 容错；MySQL + PG 双库自动备份与 Certbot 自动同步重载闭环。 |
| **前端隐私与监控脱敏** | Sentry 独立拆分为懒加载 `vendor-sentry` chunk 且 **0 预缓存**；Replay 强制 `maskAllText: true`、`blockAllMedia: true`、`sendDefaultPii: false`，`beforeSend` 清洗 URL query/hash 与敏感面包屑。 |

---

## 📊 质量门禁与性能实证

| 指标 | 优化前基线 | 当前实测（2026-12-14） | 变化 / 状态 |
|---|---:|---:|---|
| 前端构建产物（`dist/`） | 34.08 MB | **11.22 MB**（167 文件） | **-67.1%**（清除演示页与冗余巨图） |
| PWA 预缓存清单 | 1,432.96 KiB（含 438 KB Sentry） | **1,011.25 KiB**（84 项） | **-29.4% · Sentry/Replay 0 命中** |
| 单元测试总数 | 1,359 项 | **1,660 项**（前端 795 + 后端 865） | **100% 通过**（Vitest + Jest） |
| 端到端回归（Playwright） | 9 spec | **111 / 111 通过**（含 MySQL 8 15 迁移 + Redis 7） | **0 失败** |
| 静态与供应链门禁 | — | TypeCheck / ESLint / CSS 变量 lint / 双端生产 Audit | **0 错误 · 0 高危漏洞** |
| 运维配置校验 | — | Compose 默认 & `production` profile · 容器 `nginx -t` | **全部通过** |

---

## 🚀 快速开始

### 方式一：Docker Compose 生产编排（推荐）

```bash
# 1. 克隆仓库并准备生产环境变量
git clone https://github.com/MomoDaviluke/star-citizen-promotion.git
cd star-citizen-promotion
cp .env.production.example .env
# 编辑 .env，填入 JWT_SECRET(>=32位)、DB_PASSWORD、PG_PASSWORD、SERVER_NAME 等必填项

# 2. 一键构建并启动完整生产栈（MySQL 8 + 自动迁移 + pgvector + Redis 7 + Backend + Nginx + Backup + Certbot）
docker compose --profile production up -d --build

# 3. 首次空库安全引导首位管理员（支持 --create 或 --promote <email>）
docker compose exec backend node server/dist/scripts/bootstrapAdmin.js --promote your@email.com
```

### 方式二：本地开发环境

> 环境要求：Node.js `>=20.19`（推荐 `22.x`）、MySQL `8.0+`；如需启用 AI 招募官另需 Redis `7+` 与 PostgreSQL `16 (pgvector)`。

```bash
# 1. 安装前后端依赖
npm ci && npm --prefix server ci

# 2. 配置后端环境变量（参考 server/.env.example）
cp server/.env.example server/.env.development

# 3. 执行数据库迁移与开发种子数据（生产环境自动禁用 seed）
npm --prefix server run db:migrate
npm --prefix server run db:seed

# 4. 启动后端 (3001) 与前端 Vite Dev (3000/5173，自动代理 /api)
npm --prefix server run dev
npm run dev
```

---

## 📚 文档与折叠参考

<details>
<summary><strong>📦 完整技术栈清单</strong></summary>

| 层级 | 技术与版本 |
|---|---|
| **前端核心** | Vue 3.5 · Vue Router 5 · Pinia 3 · Vite 8 · GSAP 3.15 · vite-plugin-pwa 1.3 · web-vitals 5 · @sentry/vue 10（懒加载） |
| **后端核心** | Express 4.21 · TypeScript 5.8 · mysql2 3.12 · Knex 3.3 · pg 8.22 (pgvector) · ioredis 6 · ws 8.18 · Helmet 8 · Winston 3.19 · prom-client 15 |
| **测试与门禁** | Vitest 4 · @vue/test-utils 2.4 · Jest 29 · Supertest 7 · Playwright 1.58 · ESLint 9 · GitHub Actions CI + CodeQL |
| **基础设施** | Docker 多阶段构建 (`node:22-alpine`) · Nginx 1.27 Alpine · MySQL 8.0 · PostgreSQL 16 (pgvector) · Redis 7 · Certbot |

</details>

<details>
<summary><strong>🔌 AI-SLOT 配置与 MCP 协议快速验证</strong></summary>

```bash
# AI-SLOT 环境变量示例（放入 server/.env 或根目录 .env）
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

# 验证 MCP JSON-RPC 2.0 端点
curl -s -X POST http://localhost:3001/api/v1/mcp \
  -H 'Content-Type: application/json' \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/list"}'
```

</details>

<details>
<summary><strong>🧪 常用验证与测试命令</strong></summary>

```bash
# 前端：类型检查 / Lint / CSS 变量门禁 / 单元测试 / 生产构建 / 生产依赖审计
npm run typecheck
npm run lint
node scripts/css-var-lint.mjs
npm run test
npm run build
npm audit --omit=dev --audit-level=high

# 后端：类型检查 / Lint / 单元测试 / 编译 / 生产依赖审计
npm --prefix server run typecheck
npm --prefix server run lint
npm --prefix server test -- --runInBand --forceExit
npm --prefix server run build
npm --prefix server audit --omit=dev --audit-level=high

# E2E 与编排校验
npx playwright test --project=chromium
docker compose --profile production config --quiet
```

</details>

<details>
<summary><strong>🗂️ 项目目录与完整工程文档导航</strong></summary>

```text
star-citizen-promotion/
├── src/                      # Vue 3 前端（V6 穿过舷窗、航道跃迁 2.0、AI 终端、管理后台）
├── server/                   # Express + TS 后端（Routes → Services → DB、MCP、AI RAG、监控引擎）
│   ├── migrations/           # 15 条 forward-only Knex 数据库迁移
│   └── src/scripts/          # bootstrapAdmin / ai:migrate / ai:ingest
├── backup/                   # MySQL + PostgreSQL 双库每日自动备份容器
├── scripts/                  # CSS 变量门禁、Certbot 证书同步与安全重载脚本
├── tests/ & e2e/             # 795 前端单测 + 111 项 Playwright E2E
├── docs/                     # 工程指南、全栈评审档案、架构与运维手册
├── Dockerfile / Dockerfile.nginx / docker-compose.yml / nginx.conf.tmpl
└── RELEASE-CANDIDATE.md      # 上线前发布与演练清单
```

| 文档 | 说明 |
|---|---|
| [发布候选说明](./RELEASE-CANDIDATE.md) / [服务端升级说明](./server/RELEASE.md) | 数据库迁移门禁、管理员引导与上线前演练步骤 |
| [部署指南](./docs/guides/DEPLOYMENT.md) | Docker Compose、HTTPS 证书自动续期重载与备份恢复 |
| [MCP 客户端接入指南](./docs/guides/MCP_CLIENT_SETUP.md) | Claude Desktop / Cursor 接入 `/api/v1/mcp` |
| [安全指南](./docs/guides/SECURITY.md) / [监控与告警](./docs/guides/MONITORING.md) | 会话撤销、限流分层、Prometheus 与 Webhook 告警 |
| [API 文档](./docs/guides/API.md) / [配置指南](./docs/guides/CONFIG.md) | 全量接口规范与前后端环境变量说明 |
| [开发指南](./docs/guides/DEVELOPMENT.md) / [技术栈](./docs/guides/TECH_STACK.md) | 本地开发规范、三层架构与目录约定 |
| [变更日志](./CHANGELOG.md) | 完整版本演进与根因记录 |

</details>

---

<div align="center">

<sub>非官方《星际公民》玩家组织项目，与 Cloud Imperium Games 无关联 · 基于 <a href="./LICENSE">MIT License</a> 开源</sub>

</div>
