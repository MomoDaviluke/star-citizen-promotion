# 记忆知识库构建 · 完成记录（2026-10-20）

## 交付物

**Mnemon Documents 记忆层 = 与本项目一一对应、可跨会话复用的知识库**（7 分册，219 KB，磁盘已核验落盘）：

| 分册 | 文档 id | 大小 | 覆盖仓库 doc |
|:--|:--|:--|:--|
| 00 总览·权威口径·缺陷表 D-1~D-25 | a004756b-a93b-4ab6-affb-38736e3a67a2 | 29.4 KB（rev 3） | 00-overview |
| 01 后端与数据层契约 | a138d1c8-2527-430a-aba1-5c08ddcdd1ca | 19.3 KB | 02 + 02b + 01 |
| 02 AI/RAG/MCP/Agent 契约（§1–7） | b2336e53-3b23-47ba-ae4b-9b137748008e | 25.3 KB | 03 + 03b |
| 02b AI/MCP 补全（§8–15） | 144da490-55e8-45ec-8dc7-133d1607f82d | 24.7 KB | 03 + 03b |
| 03 前端架构与契约 | 4142b83a-c9d8-4a12-b365-9ed795cda32f | 27.9 KB | 04 + 01 |
| 04 测试与运维 | 627be018-b063-4699-8d1b-7bf4ed8adfbc | 41.3 KB | 05 |
| 05 决策与教训档案 | 85c318a6-96f7-46b0-93c1-4d3f5e953975 | 22.0 KB | 06 + project_memory + user_profile |

> 02 与 02b 是**同一主题的两半**（主册正文止于 §7，补全册自 §8 起），两册并读才完整——与仓库 03/03b 的双文档策略同构。
> 记忆空间（Mnemon Provider/Memory Space）当前未就绪（`mnemon_status`: total 0，需装 Mnemon CLI），故持久载体为三层：**Mnemon Documents（跨会话检索）+ 运行时 MEMORY.md（每轮注入）+ 仓库 docs/knowledge/（行号级证据）**。

## 二次深度复核（写入前多源交叉校对，回代码实测）

- **D-1~D-19 全部成立**；6 条表述经复核修正：
  - D-1 限定为"生产实际流量 100% 未缓存"（兼容前缀 `/api/*` 链路本身正常）
  - D-6 改为"幂等判据三分裂 + `db:seed` 撞 PK **硬失败退出**"（非"静默膨胀"）
  - D-9 改为"**AGENT 模式零有效埋点**"（:204 return 导致 :210 合法事件永不执行）
  - D-14 定性升级：`WS_PORT` **整体死配置**（`websocket.ts:93-97` 实证 WS 恒挂主 HTTP 端口 3001/ws，`config.websocket.port` 零消费）
  - D-18 方向修正：**不是"前端漏订阅 FID"，而是 `web-vitals@5.3.0` 已不导出 `onFID`** ⇒ 服务端 FID 是死枚举；另 `Offline.vue` 是零引用孤儿
  - D-19 实测 **5 键**（非 4）；并补 `.dockerignore` 连带事实：生产前端构建拿不到 VITE_* ⇒ 全部回退代码默认值
- **新增 D-20~D-25**（三源一致：两独立子代理 + lead 复核）：
  - **D-20 / TD-39（P0）** `/api/v1/auth/*` 严格限流全失效——限流挂载点写死 `/api/auth/login` 等，Express 前缀匹配逐字相等，v1 路径不命中 ⇒ 登录爆破防护从未生效
  - **D-21** 伪造 `X-Forwarded-For: 127.0.0.1` 可绕 `/metrics` IP 白名单（`getClientIp` 无条件优先读 XFF + nginx `$proxy_add_x_forwarded_for` 追加语义）
  - **D-22** 未配 `trust proxy` ⇒ 全站用户共享同一限流桶（`req.ip` = nginx 容器 IP）+ 审计/埋点 IP 无溯源价值
  - **D-23** `activity_logs` 运行时零写入者（`logActivity` 零调用点）+ 空表仍被每日 DELETE
  - **D-24** DDL 双轨**索引名已实际分叉**（`idx_status` vs `idx_members_status`）+ `knexfile.seeds.directory='./seeds'` 目录不存在
  - **D-25** `config/index.ts:128` 死三元 + `NODE_ENV=test` 双重后门（关 JWT 强校验与 DB 密码校验）
- **数字复核**：后端 721 为**精确值且零 `it.each`**；前端 617 + 5 处 `it.each` 展开 21 = **638**（`vitest list` 实测）；**E2E 三口径 47（声明）/ 61（chromium `--list`）/ 183（三 project），README"60"两头都对不上**；jest 阈值 **70 属 functions**（非 branches）；vitest 四项 65；13 表主键口径修正（settings 用 `key` VARCHAR(100)、event_participants 复合 PK）；**rum/analytics 文件内 0 处 rateLimit**（记载的 inline 限流不存在）；`VITE_SERVER_PORT` 属**根目录** .env* 而非 server/.env.development。
- 修正已回写：`docs/knowledge/00/01/02/05` + `project_memory.md`（头部/知识库入口/变更日志）+ 本文件 + 记忆分册 00。

## ⚠️ 待办（本次未擅自执行）

1. **`docs/knowledge/`（9 份 2830 行）整目录未 git 跟踪**（`?? docs/knowledge/`），`user_profile.md` 同样未跟踪 ⇒ 建议提交入库，防止深度勘察成果随工作区丢失。
2. **README.md 三处失真待修**：结构树 + `:457`/`:488` 引用 7 个不存在的前端文件（`AIService.js`/`PriorityQueue.js`/`ResourceMonitor.js`/`wsService.js`/`useAI.js`/`useWebSocket.js`/`useEffectQuality.js`）、`:239`/`:855` 的"E2E 9 spec / 60 用例"（三口径 47/61/183）、"可用脚本"表残留"前端 → 3000"。
3. **git hooks 未安装**（`core.hooksPath` 实测为空）⇒ 整套 pre-commit/pre-push 门禁在本副本未运行，需 `npm run hooks:setup`。
4. 修复建议优先级：TD-39（P0）→ TD-40 → TD-31 → TD-32 → TD-33~38/41~44；修复基准见记忆分册 00 §9b 末段。
