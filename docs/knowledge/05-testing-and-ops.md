# 知识库 05 · 测试与运维（Testing & Ops）

> 生成：2026-10-20 ｜ 基线：Stellar Nexus v1.9.0（工作树只读核查，未跑任何测试/构建/docker 命令）
> 范围：测试金字塔与门禁、E2E、CI、git hooks、本地拓扑、compose/Dockerfile/nginx/TLS、备份恢复、监控告警、压测、诊断脚本、文档失真、坑速查。
> 冲突时以代码为准；本文所有行号均为本次实测读取的 `文件:行号`。

---

## 1. 测试金字塔与门禁表（实测数字 + 阈值来源）

| 层 | 规模 | 框架/环境 | 门禁（阈值） | 权威配置文件 |
|:--|:--|:--|:--|:--|
| 后端单元/接口 | 64 套件 / 721 用例 | Jest + ts-jest ESM preset + Supertest，`testEnvironment: node` | branches 60 / functions 70 / lines 60 / statements 60 | `server/jest.config.js:8`（env）、`:9`（testMatch `**/tests/**/*.test.ts`）、`:10-13`（collectCoverageFrom 排除 `src/index.ts`、v8 provider）、`:14-21`（阈值） |
| 前端单元/组件 | 638 用例 / 50 套件 | Vitest + jsdom + `globals: true` | **四项统一 65**：lines 65 / functions 65 / branches 65 / statements 65（vitest.config.js:38-43；注意 :36 注释写"下一档→70"但实值仍 65） | `vitest.config.js:20`（jsdom）、`:25`（include）、`:38-43`（thresholds 65） |
| E2E | 9 spec（`test()` 声明实测 47 个，见 §4） | Playwright，chromium/firefox/webkit 三 project | 无覆盖率门禁，作为发布行为门禁 | `playwright.config.js:53`（testDir ./e2e）、`:77-96`（projects） |
| 静态检查 | — | ESLint 9 flat config + `tsc --noEmit` | 0 错误（lint job / `typecheck` script） | `.github/workflows/ci.yml` lint job；`server/package.json:30-32` |
| 依赖漏洞 | — | `npm audit --omit=dev --audit-level=high` | high 即失败（前后端各一次） | `ci.yml:301`、`:310`；可选 Snyk `ci.yml:313` |
| 静态安全分析 | — | CodeQL `security-extended,security-and-quality` | 结果进 Security 面板（不阻断 build） | `.github/workflows/codeql.yml:36,46` |

**关键口径**
- 前端 638 是 **runner 计数**；静态 `it(`/`test(` 声明=617，差 21 来自 4 文件 5 处 `it.each` 数组展开（BaseTooltip/calendarService×2/dataService/monitorService）。引用"用例数"务必注明口径。
- 前端门禁演进：8 → 49 → 55 → 60 → 65，规则 **G4：只有实测 ≥ 目标才上调**（`docs/TECH_ROADMAP_2026-08-30.md:71`）。
- 后端实测（README 口径）：语句 84.22 / 分支 81.33 / 函数 89.44，远高于 60/70 门禁 —— 门禁是「地板」，不是目标。
- `npm test`（根）= `vitest run`（`package.json:17`）；`npm run test:coverage` = `vitest run --coverage`（`package.json:19`，坑见 §16 DBG-23）。
- 后端测试命令（必须带 ESM 开关）：`node --import tsx --experimental-vm-modules node_modules/jest/bin/jest.js`（`server/package.json:28`）；coverage 版 `:29`。
- CI 后端额外 `--runInBand --forceExit`（`ci.yml:119`）：本地默认并行 + 不强制退出，二者结论不完全等价（连接池/定时器残留只在 CI 被 forceExit 掩盖）。
- `ts-jest` 配置 `diagnostics: false`（`server/jest.config.js:25`）：**类型错误不会让测试失败**，必须单独跑 `npm run typecheck`（`server/package.json:32`）。同段还放宽了 `strict/noImplicitAny/noUnusedLocals/noUnusedParameters/noImplicitReturns`（`:28-32`），并固定 `module: esnext` + `moduleResolution: bundler`（`:33-34`）—— 即**测试期的类型口径比 `npm run typecheck` 松**，两套结论可能不同。
- 其余 ESM 必需项：`extensionsToTreatAsEsm: ['.ts']`（`:41`）、`moduleNameMapper: {'^(\\.{1,2}/.*)\\.js$' → '$1'}`（`:42-44`，吃掉 TS 源码里带 `.js` 后缀的相对导入）、`moduleFileExtensions: ['ts','js','json']`（`:38`）、`verbose: true`（`:39`）、`testTimeout: 15000`（`:40`）。**没有 `clearMocks`/`resetMocks`** → mock 调用记录跨用例累积，断言 `toHaveBeenCalledTimes` 前需手动 `jest.clearAllMocks()`。

---

## 2. 前端测试（Vitest）机制与反模式

- 全局 setup：`tests/setup.js`（`vitest.config.js:26`）
  - `localStorage` / `sessionStorage` **坏态兜底**（DBG-24）：`tests/setup.js:16-24` 用 `Object.getOwnPropertyDescriptor` 探测「getter 存在但返回 null/抛错」的 Node 25/26 内置 webstorage 坏态，命中则覆盖为内存 polyfill（`:25-49`）。jsdom 正常注入（Node 20/CI）时不触碰 → 行为零变化。
  - 其余全局替身：`IntersectionObserver`（`:52-60`）、`ResizeObserver`（`:63-71`）、`matchMedia`（`:74-85`）、`requestAnimationFrame`（`:88-91`）。
  - PWA 替身：`virtual:pwa-register/vue` 通过 alias 指向 `tests/__mocks__/pwa-register.js`（`vitest.config.js:49`），并把 `vite-plugin-pwa` 加入 `server.deps.inline`（`:27-31`）。
- 执行模型：`pool: 'threads'` + **`fileParallelism: false`**（`vitest.config.js:23-24`）—— 文件串行，牺牲速度换稳定（共享 jsdom 全局/存储状态时的常见收敛手段）；新写测试不要假设跨文件并行。
- 覆盖率：provider v8，reporter `text/json/html/lcov`，exclude 覆盖 `tests/ src/main.js server/ dist/ coverage/ e2e/ playwright-report/ test-results/ patches/ .reasonix/ .codegraph/`（`vitest.config.js:32-35`）。
- 反模式提醒（写测时自查）：
  1. **摆设测试**：只 `mount()` 不断言、或断言 `exists` 即结束 —— 不计入真实覆盖，G4 上调时会暴露。
  2. 直接 `window.localStorage` 而不走 setup 兜底假设 —— Node 版本漂移下 11 连挂的历史根因。
  3. 依赖并行执行顺序（`fileParallelism:false` 是保护网，不是语义保证）。
  4. 断言 CSS 变量名而不是计算值（项目是手写 CSS 变量体系，无 Tailwind）。

---

## 3. 后端测试（Jest ESM）双替身写法

- **写法 A：模块级 mock（ESM 唯一合法姿势）**
  `jest.unstable_mockModule('...', () => ({...}))` + **顶层 `await import()`** 被测模块（示例 `server/tests/services/memberService.test.ts:5-20`）。
  禁止 CJS 版 `jest.mock()` —— ESM 下静默失效（DBG-21）。moduleNameMapper `'^(\.{1,2}/.*)\.js$' → '$1'` 用来吃掉 TS 源码里 `.js` 后缀的相对导入（`server/jest.config.js`）。
- **写法 B：deps 注入（推荐给新路由）**
  路由工厂接受替身集合：`server/src/routes/monitor.ts:59-69`（`MonitorRouterDeps`）+ 消费方 `server/tests/routes/monitor.test.ts`。无模块 mock、无 hoisting 约束、可控性最强。
- `testTimeout: 15000`（`server/jest.config.js`）：超过 15s 的挂接（真实 LLM/DB）必然超时，别把外网调用塞进单测。
- 目录约定：`server/tests/{api,auth,routes,services,middleware,database,monitoring,mcp,config,utils}`（实测 ls），文件名 `*.test.ts` 才能被 testMatch 命中。

---

## 4. E2E（9 spec 矩阵）

`test()` 声明计数（grep 实测，循环生成的用例可能更多 → 见 §17 未核实）：

| spec | 顶层 describe | test() 数 | 是否 `page.route` mock | 备注 |
|:--|:--|:--|:--|:--|
| `navigation.spec.js` | 公开页面加载 / 导航功能 / 响应式布局 / 404 处理（`:19,:49,:75,:118`） | 7 | 否 | 纯静态渲染 + DOM |
| `home.spec.js` | 首页内容渲染 / 首页布局完整性（`:9,:101`） | 8 | 否 | 布局断言为主 |
| `fleet.spec.js` | 舰队列表渲染 / 分类筛选 / 舰船详情跳转（`:35,:81,:160`） | 7 | 否 | 数据来自构建期产物 |
| `join.spec.js` | 页面结构 / 提交流程 / 申请状态页（`:10,:46,:92`） | 5 | 是（`**/api/v1/applications`，`:49,:71`） | |
| `apply.spec.js` | 加入申请提交流程 / 申请状态查询（`:8,:54`） | 4 | 是（`:20`） | |
| `auth.spec.js` | 注册 / 登录 / 登出（`:77,:130,:174`） | 7 | 是（me/register/login/logout，`:18-68,:180`） | |
| `admin.spec.js` | 后台守卫 / 成员管理 CRUD（`:154,:183`） | 5 | 是（auth/me、members 正则、login，`:41,:72,:132`） | M3 验收项（roadmap `:140`） |
| `recruiter.spec.js` | AI 招募官完整链路（`:25`） | 3 | 是（session/suggest/chat/analytics，`:35-45`） | 不依赖真实 LLM key |
| `real-backend.spec.js` | 真实后端往返（非 mock）（`:29`） | 1 | **否** | `isBackendUp()` 探测失败即 `test.skip()`（`:18-34`） |

- `real-backend` 机制：走**前端同源 `/api` 代理**（vite preview），先 `page.request.get('/api/v1/stats')` 探活，再循环断言 `/api/v1/{stats,events,fleet}` 返回 2xx 且 `success:true`（`e2e/real-backend.spec.js:12,36-41`）。本地未起后端 → 自动 skip，CI e2e job 起了真实后端 → 该 spec 生效，构成「真实发布门禁」（`:3-6` 注释）。
- `serviceWorkers: 'block'`（`playwright.config.js:70`）：SW 会拦截请求并绕过 `page.route`，使「保存后重新拉取列表」直连后端返回 502（E2E-SW-01）。**不要**为了测 PWA 去掉这行，应另开 spec 显式处理。
- 端口/服务器：`baseURL http://localhost:4173`（`:67`，vite preview），`webServer.command: 'npm run preview'`、`reuseExistingServer: !CI`（`:97-101`）—— 本地若已有 4173 进程会被复用（可能带你看不见的旧构建），改动后建议手动杀掉 preview。
- **本地跑 E2E 前置**：只需 `npm run build`（preview 需要 dist）；`real-backend` 需要手动起后端 `3001`，否则该用例 skip。`webServer.env` 固定注入 `VITE_BACKEND_URL=http://localhost:3001`、`VITE_AI_SERVICE_URL=http://localhost:3002`，覆盖 `.env.production` 的占位域名 `api.yourdomain.com`，避免 `ERR_TLS_CERT_ALTNAME_INVALID`（`:104-110`）。
- CI 差异：`retries: 1`、`workers: 1`（`:56-57`）、firefox/webkit `testIgnore: ['**/*.spec.js']`（`:89,:94`）—— 只有 chromium 进 CI，本地三内核都能跑。
- FE-03 缓存回退：`findCachedChromium()`（`:13-47`）在 **本机** 从 `%LOCALAPPDATA%\ms-playwright` 找 `chromium-*/chrome-win64/chrome.exe` 或 `chromium_headless_shell-*/chrome-headless-shell.exe` 兜底（playwright 1.58 的 CFT CDN 在 npmmirror 未同步会 404）；**只在 `CI && GITHUB_ACTIONS` 同时成立时短路**（`:16`，注释说明：IDE/agent 会注入 `CI=true`，若只看 CI 会误关本地回退）。可用 `PLAYWRIGHT_CHROMIUM_PATH` 显式指定，`PW_DEBUG_CONFIG=1` 打印解析过程（`:38-50`）。
- 产物：`playwright-report/`（html，`:64`）、trace on-first-retry / screenshot only-on-failure / video retain-on-failure（`:71-73`），actionTimeout 10s、navigationTimeout 30s（`:74-75`）。

---

## 5. CI 依赖图与关键 env

```
push/PR
  ├─ lint
  ├─ test-frontend
  ├─ test-backend      (services: mysql:8.0, test_password/test_db)
  ├─ security-scan     (npm audit --omit=dev --audit-level=high × 前后端 + 可选 Snyk)
  └─ build             needs: [lint, test-frontend, test-backend, security-scan]   ci.yml:131
       └─ e2e-test     needs: build   ci.yml:160
            └─ notify  needs: [lint, test-frontend, test-backend, build, security-scan]  ci.yml:325
```

- Node 版本统一 `env.NODE_VERSION`（ci.yml `:23,:50,:90,:141,:196,:292` 各处 setup-node 引用）= 20。**「测试全绿」的声明绑定 Node 20**（见 §16 DBG-24）。
- `build` 的 `needs` 含 `security-scan` → **高危漏洞会阻断构建/发布**，不只是告警。
- `notify` 不在 `e2e-test` 的下游 → E2E 失败不触发通知链（潜在盲点，值得复核意图）。
- 后端 job：`npm test -- --runInBand --forceExit`（`:119`），MySQL 就绪用 `mysqladmin ping -h 127.0.0.1 -P 3306 -u root -ptest_password --silent` 轮询（`:100`）—— 显式走 TCP，避开 socket ping 假就绪（与 `docker-compose.test.yml:93-96` 同一教训）。
- E2E job 关键 env（务必保留）：
  - 第二个 MySQL service，密码 `e2e_password`（`:163-171`）。
  - `db:migrate` → `nohup npm start > backend.log 2>&1 &`（`:227`）→ 轮询 `curl -sf http://localhost:3001/health/live`（`:236`）。
  - **`VITE_USE_API: 'true'` 显式注入（`:188`）**：注释 `:184-187`（E2E-CI-01）说明本地 `.env` 有 `VITE_USE_API=true` 但该文件被 gitignore，CI checkout 后不存在 → 前端构建回退静态模式 → 所有 `page.route` mock 失效（表现为「mock 明明注册了却没生效」）。
  - `playwright install chromium --with-deps`。
- `security-scan` 用 `--omit=dev`：理由（ci.yml 注释）是 devDependencies 不进生产镜像（`Dockerfile:53-57` 印证生产只 `npm ci --omit=dev`）。

---

## 6. Git hooks（`.githooks/`，`npm run hooks:setup` 安装）

- 安装：`git config core.hooksPath .githooks` + chmod（`.githooks/setup.sh:11-12`）；卸载 `git config --unset core.hooksPath`（`:18`）。**hooksPath 不在 clone 后自动生效，每台新机器要手动跑一次。**
- `pre-commit`：
  1. 逐暂存 `.js/.vue` 文件 `npx eslint --quiet`（`:20-32`，排除 node_modules 与 `.worktrees/`）。
  2. 敏感信息正则（`:36-42`）：`AKIA[0-9A-Z]{16}`（AWS）、`ghp_[0-9a-zA-Z]{36}`（GitHub PAT）、`sk-[0-9a-zA-Z]{32,}`（OpenAI）、`-----BEGIN ... PRIVATE KEY-----`、`password\s*=\s*['"][^'"]{6,}`。
  3. `.env` 拦截（`:59`）。
  - ⚠️ 实测两处缺陷（见 §15 D 组）：`FAILED=1` 发生在 `echo ... | while read` 的子 shell 里（`:24-29`、`:45-53`），赋值不回传主 shell；`:59` 的 `grep -E '\.env$|\.env\.(?!example)'` 用了 PCRE 前瞻，ERE 不支持 → 该分支可能永不命中。
- `pre-push`：
  1. 后端测试 `node --experimental-vm-modules node_modules/jest/bin/jest.js --runInBand --cacheDirectory=.jest-cache --passWithNoTests`（`:22`）—— 注意**没有 `--import tsx`**，靠 ts-jest transform；`--passWithNoTests` 会掩盖「测试目录没被匹配到」这类问题。
  2. `npm audit --audit-level=high`（根 `:35` + `server/:45`）—— 本地**未加 `--omit=dev`**，比 CI 更严，devDeps 告警会挡推送（与 CI 判定口径不同，出现「本地推不动但 CI 绿」是正常的）。

---

## 7. 本地启动 checklist（原生拓扑）

| 端口 | 用途 | 注意 |
|:--|:--|:--|
| 5173 | vite dev | 不是 3000（旧文档口径，见 §15） |
| 3001 | 后端 API + WS `/ws` | `config/index.ts:147` WS 默认 = 3001 |
| 3306 | 原生 MySQL = **当前真库** | 唯一可信数据源 |
| 3307 | 旧容器残留 | **DBG-19：已分叉，勿连** |
| 6379 | `sc-redis-dev` | **DBG-18：未启动时 AI 链路挂 16s 才降级** → 跑 AI 相关前先 `docker start sc-redis-dev` |
| 5432 | pgvector | AI/RAG |
| 4173 | vite preview（E2E 用） | `reuseExistingServer` 会复用旧进程 |
| 3002 | AI 服务 URL | 由 playwright `webServer.env` 注入占位 |
| 3101 / 13306 | `docker-compose.test.yml` 隔离栈 | 需空闲，`test-integration.mjs:10` |

启动顺序（原生）：确认 3306 原生 MySQL 在跑 → `docker start sc-redis-dev`（AI 需要）→ `cd server && npm run dev`（`server/package.json:27` = `tsx watch src/index.ts`）→ 根 `npm run dev`。
DB 相关：`npm run db:init` / `db:seed` / `db:reset` / `db:migrate` / `db:migrate:status`（`server/package.json:33-39`）；AI：`ai:ingest`、`ai:migrate`（`:41-42`）。
生产校验：`NODE_ENV=production` 且 `DB_PASSWORD` 为空即 throw（`server/src/config/index.ts:191-193`）；`JWT_SECRET` 亦在 config 加载期校验 ≥32。
DBG-14：`npx tsx` 会留孤儿进程占端口 —— 改代码前 `netstat -ano | findstr :3001` 并杀干净。

---

## 8. docker-compose.yml 服务矩阵与 profile

| 服务 | 镜像/构建 | profile | 宿主端口绑定 | healthcheck | depends_on 条件 |
|:--|:--|:--|:--|:--|:--|
| `migrate` | `Dockerfile` target **backend-builder**（`:19`） | 默认 | — | — | `mysql: service_healthy`（`:20-22`） |
| `backend` | `Dockerfile` production 阶段（`:49` 注释） | 默认 | **`127.0.0.1:3001:3001`**（`:52`） | wget `/health/live` 15s/5s/3/**start 30s**（`:102-107`） | mysql healthy + **migrate `service_completed_successfully`** + postgres healthy + redis healthy（`:53-61`） |
| `mysql` | `mysql:8.0` + `--default-authentication-plugin=mysql_native_password`（`:122`，理由 `:120-121`：alpine mysql-client 实为 mariadb-client，不支持 `caching_sha2_password`） | 默认 | `127.0.0.1:3306`（`:129`） | `mysqladmin ping -h localhost` 10s/5s/5/20s（`:133`） | — |
| `postgres` | `pgvector/pgvector:pg16`（`:148`） | 默认 | `127.0.0.1:5432`（`:155`） | `pg_isready`（`:159`） | — |
| `redis` | `redis:7-alpine` + `--maxmemory 256mb --maxmemory-policy allkeys-lru`（`:176`） | 默认 | `127.0.0.1:6379`（`:178`） | `redis-cli ping`（`:182`） | — |
| `nginx` | `Dockerfile.nginx`（`:198`） | **production**（`:215`） | **`80:80`、`443:443`（公开，唯一非 loopback）**（`:201-202`） | 见 Dockerfile.nginx | `backend: service_healthy`（`:212-214`） |
| `backup` | `build: ./backup`（`:227`） | production（`:242`） | 不发布端口 | — | `mysql: service_healthy` |
| `certbot` | `certbot/certbot:v2.6.0`（`:253`） | production（`:260`） | 不发布端口 | — | — |

- **默认 up = backend+mysql+migrate+postgres+redis**（后三个无 profile）：意味着「只想起后端调试」也会把 pgvector/redis 一起拉起，AI 依赖常驻。
- 生产 `docker compose --profile production up -d` 再加 nginx/backup/certbot（`:6-8`）。
- 端口收紧策略正确：DB/cache 一律 `127.0.0.1:` 前缀，只有 nginx 暴露 80/443。M2-1 验收「保留 127.0.0.1 收紧」（roadmap `:122`）。
- **必填 env（`${VAR:?}` 硬校验，缺失即 compose 报错）**：`JWT_SECRET`（`:27,:65`）、`DB_PASSWORD`（`:31,:70,:127,:233`）、`PG_PASSWORD`（`:152`）；其余用 `${VAR:-默认}`。`MYSQL_ROOT_PASSWORD: ${DB_ROOT_PASSWORD:-${DB_PASSWORD:?...}}`（`:124`）—— 未设 `DB_ROOT_PASSWORD` 时 root 密码 = 应用密码。
- backend 透传清单（`:62-99`）：NODE_ENV/PORT/JWT_*/DB_*(含 `DB_CONNECTION_LIMIT=20`)/BCRYPT_SALT_ROUNDS=12/RATE_LIMIT_WINDOW_MS=900000/RATE_LIMIT_MAX=100/ALLOWED_ORIGINS+FRONTEND_URL（默认 `https://localhost`）/METRICS_ENABLED=true/`METRICS_ALLOWED_IPS=127.0.0.1,::1`/WS_PORT/LOG_*/AI 全套（DOUBAO/DEEPSEEK/ANTHROPIC key+BASE_URL、`LLM_CHAT_MODEL=doubao-pro-32k-241215`、`LLM_CHAT_STREAM_MODEL=deepseek-chat`、`LLM_EMBEDDING_MODEL=doubao-embedding-text-240715`、`EMBEDDING_DIM=1024`、`PGVECTOR_URL=postgres://...@postgres:5432/...`、`REDIS_URL=redis://redis:6379`、`LLM_CACHE_TTL=86400`、`LLM_REQUEST_TIMEOUT_MS=30000`）。
  - ⚠️ `WS_PORT=${WS_PORT:-3003}`（`:80`）与代码默认 3001（`config/index.ts:147`）、DEPLOYMENT.md `:197`（写 3001）三处不一致，且 3003 未在 compose 暴露、nginx `/ws` 代理到 `backend:3001`（`nginx.conf.tmpl:145`）→ 生产 WS 需实测确认（§17）。
  - AI key 用 `${KEY:-}`（空值合法）：未配 key 时降级链 disabled，不阻断启动（roadmap `:109`）。
- volumes：named `mysql_data`/`postgres_data`/`redis_data`（`:267-270`）+ bind `./server/data:/app/server/data`（`:101`）；nginx bind `./ssl:/etc/nginx/ssl:ro`、`./certbot/www:/var/www/certbot:ro`、`./certbot/conf:/etc/letsencrypt:ro`（`:207-211`）；backup bind `./backups:/backups`（`:238`，可写）。
- 所有服务统一 `logging: json-file max-size 10m max-file 3`（`:36-40` 等）→ 容器日志自带轮转，磁盘不会因日志爆掉。

---

## 9. Dockerfile 多阶段（主镜像）

三阶段（`:1-7` 注释自述目标）：
1. `frontend-builder`：`node:22-alpine`，`npm ci --ignore-scripts`（**含 devDeps**，理由 `:18`：vite 等构建依赖）→ `COPY . .` → `npm run build`。
2. `backend-builder`：`node:22-alpine`，`WORKDIR /app/server`，同样 `npm ci --ignore-scripts` 后 `npm run build`（tsc）。
3. `production`：`node:22-alpine`
   - `apk add wget ca-certificates` + `addgroup/adduser nodejs 1001`（`:49-51`）→ **`USER nodejs` 非 root 运行**（`:73`）。
   - **不复制 builder 的 `node_modules`**，而是重新 `npm ci --omit=dev && npm cache clean --force`（`:53-57`，注释明确：否则会带入 typescript/jest 等 dev 依赖 —— 也是 CI `--omit=dev` audit 口径成立的前提）。
   - 只拷 `server/dist`、`server/migrations`、`server/knexfile.js`（`:60-63`，后两者让 `migrate` 服务能复用同一镜像）+ 前端 `dist` → `/app/dist`（`:65-66`，作为 backend 直接 serve 的兜底）。
   - `mkdir -p /app/server/data /app/logs && chown -R nodejs`（`:69-70`）—— bind mount 宿主机目录权限要匹配 uid 1001，否则写日志失败。
   - `ENV NODE_ENV=production PORT=3001 STATIC_FILES_PATH=/app/dist LOG_FILE_ENABLED=true LOG_FILE_ERROR=/app/logs/error.log LOG_FILE_COMBINED=/app/logs/combined.log`（`:76-81`）。
   - `EXPOSE 3001`（`:84`）；`HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 CMD wget -q -O /dev/null http://localhost:3001/health/live`（`:87-88`）；`CMD ["node","server/dist/index.js"]`（`:91`）。
- `.dockerignore`：排除 `.git .githooks .github`、`node_modules dist server/dist coverage`、`tests server/tests e2e load-tests playwright-report test-results docs screenshots *.md`（保留 `!server/README.md`）、`.env*`（`:1-30`）。**含义：生产镜像里根本没有测试与文档** → CodeQL `paths-ignore` 与 audit `--omit=dev` 的判断都以此为据。
- `Dockerfile.nginx`：两阶段（自包含，不依赖主 Dockerfile，`:3-6`）。阶段 2 = `nginx:1.27-alpine` + `COPY --from=frontend /app/dist /usr/share/nginx/html`（`:34`）+ 模板放 `/etc/nginx/templates/nginx.conf.tmpl`、渲染脚本放 `/docker-entrypoint.d/40-render-nginx-conf.sh`（`:39-40`，官方 entrypoint 自动执行）+ `rm -f /etc/nginx/conf.d/default.conf`（`:43`）。`HEALTHCHECK` 打 **80 端口 + 127.0.0.1**：注释 `:46-52` 给了三条理由（避开 `localhost→::1` IPv6 解析、命中 nginx 自身 `return 200 'ok'` 不暴露后端、`--spider` 只发 HEAD 减日志噪音）。`EXPOSE 80 443`（`:54`）。无 `USER`（nginx 官方镜像 master 以 root 起、worker 以 nginx 用户）。

---

## 10. nginx + TLS + certbot 运维链

- 渲染：`nginx-entrypoint.sh:12-14` **显式列出替换变量** `envsubst '${SERVER_NAME}'` —— 注释 `:10-11` 说明不指定列表会把 `$host/$remote_addr` 等 nginx 内置变量替换成空（典型踩坑）。
- `nginx.conf.tmpl` 要点：
  - 全局：`worker_processes auto` + `worker_rlimit_nofile 65535`（`:7-8`）、`worker_connections 4096`（`:11`）、`server_tokens off`（`:19`）、`client_max_body_size 16m`（`:21`，头像/附件上限）、gzip level 6 + 类型清单含 `application/wasm`（`:30-34`）、access log 带 `rt=$request_time`（`:37-40`）。
  - `upstream backend { server backend:3001; keepalive 32 }`（`:44-47`）。
  - 80 端口：`/.well-known/acme-challenge/ → /var/www/certbot`（`:57-59`）、`= /health/live → return 200 'ok'`（`:63-67`，不经后端）、其余 `301 https://$host$request_uri`（`:70-72`）。
  - 443：`listen 443 ssl http2`（`:79`）、证书 `/etc/nginx/ssl/{fullchain,privkey}.pem`（`:83-84`）、`TLSv1.2/1.3` + 显式 cipher 串 + `ssl_prefer_server_ciphers off` + `X25519:secp384r1` + session cache 10m/1d + tickets off（`:87-93`）、`ssl_stapling on/verify on`（`:96-97`）。
  - 安全头（`:102-109`）：X-Frame-Options SAMEORIGIN、`X-Content-Type-Options "nosiff"`（**拼写错误，应为 nosniff**，`:103`）、X-XSS-Protection、Referrer-Policy、HSTS `max-age=31536000; includeSubDomains; preload`、CSP `default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; connect-src 'self' ws: wss:; frame-src 'none'; object-src 'none'`。
  - SPA：`root` 必须在 **server 级**定义（`:112-116` 注释：否则正则 location 走默认 root 404）、`location / { try_files $uri $uri/ /index.html }`（`:121-124`）。
  - `/api/` 代理：`proxy_pass http://backend` + `proxy_http_version 1.1` + `Connection ""`（启用 keepalive，`:133`）+ Host/X-Real-IP/X-Forwarded-For/X-Forwarded-Proto + `proxy_cache_bypass $http_upgrade`（`:129-139`）。
  - `/ws` 代理：Upgrade/Connection "upgrade" + `proxy_{read,send}_timeout 86400s`（`:144-155`，24h 长连接）。
  - `/health`、`/health/live`、`/health/ready` 精确匹配代理到后端（`:160-168`）。
  - 静态资源正则 location `expires 1y` + `Cache-Control "public, immutable"`，并**逐个重复安全头**（`:173-183`，注释：防 `add_header` 继承规则丢头；此处 `:178` 的 nosniff 拼写正确 → 与 `:103` 不一致）。
  - **没有 `limit_req`/`limit_conn`**：nginx 层不限流，限流全在应用（`RATE_LIMIT_*` + `apiLimiter`）—— 反向代理被打时没有第二道闸。
- TLS 获取（`docs/guides/DEPLOYMENT.md:88-122`）：方案 A 自签名 `./scripts/generate-self-signed-cert.sh [domain]`（`openssl req -x509 -nodes -days 365 -newkey rsa:2048`，SAN = `DNS:$DOMAIN,DNS:*.$DOMAIN,IP:127.0.0.1`，subj `O=Stellar Nexus Dev`，输出到 `./ssl/`，脚本 `:20-24`，末尾警告仅供本地、`curl -k`）；方案 B Let's Encrypt：建 `certbot/{conf,www}` → 改 `SERVER_NAME` → HTTP-only 起 nginx → `certbot certonly --webroot` → `sync-letsencrypt-certs.sh <domain>` → `nginx -s reload`。
- 续期：`certbot` 服务 entrypoint 循环 `certbot renew --quiet; sleep 12h`（`docker-compose.yml:259`，`trap exit TERM` 保证优雅停止）。证书 90 天有效（DEPLOYMENT `:295`）。
- 同步：`scripts/sync-letsencrypt-certs.sh` 参数 `${1:?用法}`（`:11`），`LIVE_DIR=$CERTBOT_CONF/live/$DOMAIN` 不存在则 exit 1（`:17-21`），**用 `cp` 而非 `ln`**（`:27` 注释：Docker 挂载软链跨文件系统失效），权限 `fullchain 644 / privkey 600`（`:32-33`），结尾提示 `docker compose exec nginx nginx -s reload`（`:39-40`）。
- ⚠️ 实测 `certbot/conf/renewal-hooks/{pre,post,deploy}` **三个目录全为空** → 没有自动 `--deploy-hook`，续期后证书同步 + reload 仍需人工（或按 DEPLOYMENT `:306` 提示补配）。`certbot/conf`、`certbot/www` 亦为空目录。
- 现状产物：`ssl/{fullchain,privkey}.pem`（存在，时间戳与自签名一致）、`backups/backup_20260725_171846.sql.gz`（3039B，单次手动/演练备份）。

---

## 11. 备份与恢复

- 实现：`backup/Dockerfile` = `alpine:3.19` + `mysql-client`(实为 mariadb-client) + `busybox-suid`(crond 需 suid 切用户) + `gzip` + `findutils`(`-mtime`) + `tzdata`（`:18-23`）；`ENV TZ=Asia/Shanghai` 可覆盖（`:26`）；`COPY backup.sh /backup/backup.sh` + `COPY crontab /etc/crontabs/root`（`:30-31`）；`chmod 600` crontab（`:36`）；`CMD ["crond","-f","-l","8"]` 前台 + INFO 日志到 stderr（`:39`）。
- 排程：`backup/crontab:3` = `0 3 * * * /backup/backup.sh >> /var/log/backup.log 2>&1`（每天 03:00，容器时区 Asia/Shanghai）。
- 命令：`backup/backup.sh:32-40` → `mysqldump --host --port --user --password --single-transaction --routines --triggers $DB_NAME | gzip > $BACKUP_DIR/backup_YYYYmmdd_HHMMSS.sql.gz`。
  - `set -e` + `set -o pipefail`（`:8-9`）—— **pipefail 关键**：mysqldump 失败而 gzip 成功时不会误报成功。
  - `:31` 注释：不加 `--set-gtid-purged=OFF`（mariadb-client 不支持该参数）。
  - 失败路径：打印 `/tmp/mysqldump_error.log` 到 stderr、删除半成品文件、`exit 1`（`:43-48`）。
  - 保留策略：`find ... -mtime +$RETENTION_DAYS -delete`（`:52`），`RETENTION_DAYS` 由 compose 固定 30（`docker-compose.yml:235`），并回显剩余文件数（`:53-54`）。
- 备份身份：compose 里 backup 用 `DB_USER=root` + `DB_ROOT_PASSWORD`（`:232-233`）→ root 密码变更会静默打断备份（只有日志可见），运维上要把备份日志纳入巡检。
- 恢复（DEPLOYMENT `:281-289`）：`gunzip -c backups/backup_xxx.sql.gz | docker compose exec -T mysql mysql -u root -p"$DB_ROOT_PASSWORD" "$DB_NAME"`，随后 `/health` + 业务抽查。手动备份：`docker compose exec backup /backup/backup.sh`（`:274`）。
- **OPS-1 已演练通过**：`mysqldump → 恢复 → COUNT(*) 一致`（`docs/TODO.md` 记录；roadmap G3 第③项即「备份恢复演练通过」，`:70`，M2-4 要求上线前**复演**，`:125`）。

---

## 12. 监控与告警（运维视角）

- 端点（`docs/guides/MONITORING.md:28-34`）：`/health/live` 恒 `{status:"ok"}`；`/health/ready` 与 `/health` 在**生产只返回状态码、不暴露内部详情**；`/metrics` IP 白名单，未启用返回 404；`/api/v1/ai/health` 返回已启用 Provider 列表（未配置为空）。
- Prometheus（`docs/observability/METRICS.md:66-93`）：`scrape_interval 15s`、`scrape_timeout 10s`、`metrics_path /metrics`、`targets: ['backend:3001']`（容器网络外则 `host.docker.internal:3001`）；文档给了 production profile 下 `prom/prometheus` 的 compose 片段 —— **实际 docker-compose.yml 里没有 prometheus/grafana 服务**，需要时自行加。
- 访问控制：`METRICS_ALLOWED_IPS` 支持 CIDR 逗号分隔（`METRICS.md:25`；实现 `server/src/**/metrics.ts` 的 `isIpAllowed`），生产默认 `127.0.0.1,::1`；远程抓取需显式加网段（`:32` 示例 `10.0.0.0/8,172.16.0.0/12`）。
  - ⚠️ `METRICS.md:99` 说「通过 nginx 访问 `curl -k https://localhost/metrics`」，但 `nginx.conf.tmpl` **没有 `/metrics` location**（只有 /api、/ws、/health*）→ 该请求会落进 SPA `try_files` 返回 index.html。抓取必须走后端 `3001`（loopback 或容器网络）。
- 告警规则（`DEFAULT_RULES`，双确认点数）：cpu 70/90（2 点）、rss 70/85（2）、事件循环 p95 100/300ms（1）、5xx 比率 .05/.15（1）、DB 等待 3/8s（2）、redis_down（2）。`MONITOR_THRESHOLDS` 环境变量可覆盖，**非法值回退默认**。冷却 5min；告警系统自身连续 3 次失败才自警；告警留 30 天、reports 留 90 天，每小时清理。webhook：60s 冷却 + 重试 1 次 + 四种载荷格式（详见知识库 02 全表）。
- 慢查询 / 结构化日志 / 关联 ID：见 `MONITORING.md:125-218`（Winston 配置、级别、环境变量、轮转策略、请求日志格式、请求关联 ID、慢查询监控、Sentry 前端错误监控 `:243-259`）。
- 优雅关闭顺序（DEPLOYMENT `:333-339`）：停止接受新连接 → 关闭 WebSocket → 等待进行中请求（**最多 30s**）→ 关闭连接池 → 退出。运维含义：`stop_grace_period` / orchestrator 超时须 > 30s，否则被 SIGKILL 截断。
- 部署后验证清单（DEPLOYMENT `:142-162`）：`docker compose ps`（应全 `Up (healthy)`，**migrate 应 `exited (0)`**）→ `curl -k https://localhost/health` 期望 `{"status":"ok"}` → `/health/ready` 期望 `checks.database:true` → API 冒烟 → HTTP 期望 301 → 首页期望 200 HTML。
- 迁移语义：`dist/database/migrate.js` 会「库不存在则建 + `CREATE TABLE IF NOT EXISTS`」**幂等**（DEPLOYMENT `:244-245`）。

---

## 13. 负载测试（L1~L5）

编排 `load-tests/scenarios/run-all.mjs`：顺序 **L1(3)→L2→L4(2)→L3→L5(3)**，注释 `:11` 给出两个理由：L3 需要 L1/L2 基线、L4 放在 L3 前避免限流污染长跑；`:81-84` L4 后固定等 **90s** 让限流窗口恢复；单场景失败只 warn 继续（`:76-78`），最终 `exit failed>0?1:0`（`:102`）；前置 `probeAll()` 不可达直接 `exit 1` 并提示 `npm run load:up`（`:54-57`），再 `seedTestData()` + `verifySeedData()`（`:60-64`）。

| 层 | 场景 | 参数 | 阈值（`load-tests/config/thresholds.mjs`） |
|:--|:--|:--|:--|
| L1 | `l1-baseline/readme-endpoints.mjs` | 并发档 `[1,10,50,100]`（`:23`，`--smoke` 时仅 1），逐端点跑 | p95 < 200ms、错误率 < 1%、QPS ≥ 50（`:9-13`） |
| L1 | `auth-flow.mjs` | 认证链路 | p95 < 500ms、错误率 < 5%（bcrypt 12 轮，`:15-18`） |
| L1 | `write-endpoints.mjs` | 写端点 | 同上分类判定 |
| L2 | `l2-mixed/80-20-mixed.mjs` | 10 并发 / 60s（smoke 2/5s，`:16-17`），读写 8:2 | p95 < 300ms、缓存命中率 ≥ 0.7（`:21-23`） |
| L3 | `l3-soak/soak-runner.mjs` | 1800s 长跑（smoke 10s，`:62`），并发由 L1 基线推导（`deriveConcurrencyFromL1`，`:31-32`） | heap 增长 < 30%、事件循环 lag p95 < 50ms、错误率 < 0.1%（`:25-29`）；伴生 `l3-soak/monitor.mjs` |
| L4 | `l4-policy/rate-limit-verify.mjs` | 登录 20 并发/15s，API 200 并发/15s（`:170-196`） | 见下 |
| L4 | `l4-policy/cache-hit-miss.mjs` | 缓存命中/穿透 | 同上策略族 |
| L5 | `l5-e2e/ws-burst.mjs` | 50 连接/60s（smoke 5/5s，`:14-15`） | **WS 限流 10/min/IP**：预期 ~10 成功 + ~40 拒绝（`:19`） |
| L5 | `l5-e2e/through-nginx.mjs` | 走 nginx 对比直连 | 差值即代理开销 |
| L5 | `l5-e2e/frontend-perf.mjs` | Lighthouse + `measureAnimationFPS` 5s（`:29`），页面 `/ /fleet /members /join`（`:16-21`），拦截 `/api/rum` 取 useWebVitals 上报 | LCP 2500 / CLS 0.1 / INP 200 / FPS 50（`:31-36`）；底层 `lighthouse-runner.mjs` |

- L4 的三段断言（`rate-limit-verify.mjs:73-95`）：① 必须产生 429（`expect429=false` 时跳过，用于缓存端点）② 429 body 含预期中文文案（`登录尝试过于频繁` / `请求过于频繁`，`:170,:193`）③ 429 响应必须带 `RateLimit-Remaining`/`RateLimit-Reset` 头（`:58,:91-95`）。`:177-180` 记录一个非直觉事实：**`/api/stats` 命中缓存会绕过 `apiLimiter`，因此不产生 429**（缓存中间件在限流之前的顺序证据），该用例只做配置探测不断言 429。
- 目标与账号（`load-tests/config/targets.mjs`）：`LOADTEST_TARGET`(3001)/`LOADTEST_NGINX`(80)/`LOADTEST_FRONTEND`(**3000**，`:10`，与前端实际 5173/4173 不符，压前端需显式覆盖)/`LOADTEST_WS`(ws://localhost:3001/ws)；固定测试账号 `loadtest-admin@test.local` / `loadtest-member@test.local`（`:15-26`，由 `lib/seeds.mjs` 创建）。
- 独立栈 `load-tests/docker-compose.loadtest.yml`：backend 用 **target backend-builder**（`:6`）跑最新源码，`ports "3001:3001"`（**无 127.0.0.1 前缀，监听所有网卡**，与主 compose 收紧口径不同，压测完别忘 `load:down`）、mysql `13306:3306`、库名 `star_citizen_loadtest`、JWT/DB 口令硬编码（`:13-18`）、`RATE_LIMIT_MAX=100`/窗口 900000（`:20-21`）、无 redis/postgres（AI 不参与压测）。
- npm 入口（根 package.json `:31-40`）：`test:load`、`test:load:l1..l5`、`load:up`、`load:down`。另有 `load-tests/verify-auth-limit.mjs`（独立限流核对脚本）。
- 报告：`load-tests/reports/{l1..l5}/*.json` + `reports/summary.md` 表格（层级|场景|P50|P95|P99|QPS|错误率|429|达标|备注，`summary.md:3`）。现存 summary 里的数值来自 Docker 内 backend-builder（`L1-stats-100c` P95 51ms、QPS≈2098），是**参照基线**，不是本机保证。

---

## 14. 诊断脚本工具箱（只读核查用法）

| 脚本 | 用法 | 默认目标 | 关键点 |
|:--|:--|:--|:--|
| `scripts/connectivity-smoke.mjs` | `node scripts/connectivity-smoke.mjs [baseUrl]`（`:5-6`） | `http://localhost:3001`（`:9`） | 先 `/health`+`/health/live`+`/health/ready`，断言 `health.body.checks.database === true`（`:35-38`），再跑公开读端点（`/api/v1/stats` 等，`:44-45`）。**非 mock 的真链路证明**。npm 入口 `test:connect`（`package.json:33`） |
| `scripts/real-write-test.mjs` | `node scripts/real-write-test.mjs [baseUrl]`（`:6-7`） | `http://localhost:3101`（`:10`） | 闭环：注册→登录→鉴权读回→提交申请→状态读回→埋点→登出（`:3-5`）；认证走 **httpOnly cookie**，从 `Set-Cookie` 提取 `auth_token=`（`:30-34`）；任一失败非零退出（`:5`）；用户名/邮箱按时间戳唯一（`:39-42`）→ 会在真库留脏数据，别指到 3306 生产库 |
| `scripts/test-integration.mjs` | `node scripts/test-integration.mjs [--keep]`（`:8-9`） | compose 栈 3101 | 一键起 `docker-compose.test.yml`（mysql→migrate→backend）→ `waitHealthy` 轮询 `/health/live` 最长 90s（`:38-46`）→ 串跑 smoke + write-test → 默认 `down -v`，`--keep` 保留（`:9`）；有 `.env.test` 则 `--env-file` 注入（`:19-30`）；**前置：docker 可用 + 本机 3101/13306 空闲**（`:10`）。npm 入口 `test:integration`（`package.json:34`） |
| `scripts/layout-audit.mjs` | `node scripts/layout-audit.mjs [--quick]`（`:10-11`） | `BASE_URL` 默认 5173（`:13`） | 路由 × 视口 × 内核（chromium + msedge）矩阵，硬断言「无横向溢出 / 无出界元素 / 关键元素探针 / 控制台致命错误」，视口含 DPI 等效档 1536(1920@125%)、1706(2560@150%)（`:4-6`）；`AUDIT_TEST_USER/PASS` 启用受保护/admin 路由登录态（`:14-15`）；产物 `docs/superpowers/audits/<date>-run/`（`:29-30`） |
| `scripts/prerender.mjs` | `node scripts/prerender.mjs [distDir]`（`:6`）；npm `build:prerender`（`package.json:12`） | `dist/`（`:31`） | 对 8 个公开路由（`/ /about /members /projects /fleet /calendar /join /contact`，`:19-28`）用 Playwright 抓渲染后 HTML，让爬虫免执行 JS；自起 preview 于 4173（`:32`）；`PRERENDER_CHROMIUM_PATH` 或探测 ms-playwright 缓存（`:35-40`） |
| `scripts/css-var-lint.mjs` | 校验 CSS 变量引用（未展开细读） | — | 项目手写 CSS 变量体系的守卫脚本 |
| `scripts/sync-letsencrypt-certs.sh` | `sync-letsencrypt-certs.sh <domain>` | `./certbot/conf` → `./ssl` | 见 §10 |
| `scripts/generate-self-signed-cert.sh` | `generate-self-signed-cert.sh [domain]`（默认 localhost） | `./ssl/` | 见 §10 |

调试链路推荐顺序：`test:connect`（链路通不通）→ `test:integration`（隔离栈真写入）→ `npm run test:e2e -- real-backend`（浏览器经同源代理）→ `layout-audit --quick`（视觉回归）。

---

## 15. 文档失真清单（旧文档不可直接采信，2026-10-20 实测比对）

| 文档 | 声称 | 实际 | 证据 |
|:--|:--|:--|:--|
| `docs/ARCHITECTURE.md`（头标 v1.6.2） | Axios / TailwindCSS / Pinia 2 / 前端端口 3000 / E2E 5 spec | `fetch` 封装 `http.js` / 手写 CSS 变量 / Pinia 3 / dev 5173（E2E preview 4173）/ 9 spec | `docs/knowledge/00-overview.md:24` |
| `docs/TESTING.md` | 469 用例、覆盖率 75.35%、5 spec | 721 后端 + 638 前端、后端 84.22%、9 spec | `00-overview.md:25` |
| `docs/guides/CONTRIBUTING.md` | develop 分支流 + 前端 3000 端口 | 单人直推 main（Hard Constraint），5173 | `00-overview.md:26` |
| `docs/ROADMAP.md` | 活跃路线 | 已挂 2026-08-30 归档横幅 | `00-overview.md:27` |
| `docs/TODO.md` | 头部标 v1.7.1 | 正文条目为最新，版本头滞后 | `00-overview.md:20` |
| `docs/guides/DEPLOYMENT.md:197` | `WS_PORT` 默认 3001 | compose 用 `:-3003` | `docker-compose.yml:80` vs `server/src/config/index.ts:147` |
| `docs/guides/DEPLOYMENT.md:183` | `USE_HTTPS=true` 可选开关 | 全仓 grep 仅该行提及 `USE_HTTPS`，compose/nginx 模板/代码无任何消费点；443 无条件启用 | `nginx.conf.tmpl:79,83-84`；grep 结果仅此一处 |
| `docs/observability/METRICS.md:99` | 可经 nginx `https://localhost/metrics` 抓取 | 模板无 `/metrics` location，会命中 SPA | `nginx.conf.tmpl:129-168` |
| `docs/observability/METRICS.md:78-93` | compose 内加 prometheus | 实际 compose 无 prometheus/grafana | `docker-compose.yml` 服务清单（§8） |
| `load-tests/config/targets.mjs:10` + `docker-compose.loadtest.yml:19` | 前端 `http://localhost:3000` | 前端 5173 / preview 4173 | §7 |
| **`README.md` 自身（2026-10-20 二次复核补登）** | 结构树 :316/:317/:319/:329/:330/:331/:334 列 `useAI.js`/`useWebSocket.js`/`useEffectQuality.js`/`AIService.js`/`PriorityQueue.js`/`ResourceMonitor.js`/`wsService.js`；:457/:488 还有**可复制 import 示例** | **7 个路径盘上全部不存在**（find + git ls-files 零命中）；:457 示例不可运行。真实 composables 仅 6 个（useAiRecruiter/useGSAPReveal/useMcpAgent/usePwa/useTheme/useWebVitals）、services 11 项均不含；而 useMcpAgent/useWebVitals/analyticsService/monitorService/calendarService/fleetService/statsService/planet/ 在 README 中 **0 次提及** | `test -e` 逐一 + find |
| **`README.md:239` / `:855`** | E2E "9 spec / **60 用例**" | 声明 47 / chromium `--list` **61** / 三 project 183——60 无对应口径 | `npx playwright test --list`（§17-1 已裁决） |
| 现行权威 | — | `README.md` / `project_memory.md` / `CHANGELOG.md` / `docs/TECH_ROADMAP_2026-08-30.md` | `00-overview.md:12-21` |

---

## 16. 坑速查表（现象 → 根因 → 抓手 → 修复）

| 标签 | 现象 | 根因 | 抓手 | 修复 |
|:--|:--|:--|:--|:--|
| DBG-21 | 后端 `jest.mock()` 无效 / 拿到真模块 | ESM 下 CJS mock 静默失效 | `server/tests/services/memberService.test.ts:5-20` 对照 | `jest.unstable_mockModule` + 顶层 `await import()`，或改 deps 注入（§3） |
| DBG-23 | `vitest --coverage` 报找不到目录/被删 | 默认输出目录被清理流程删除 | `vitest.config.js:31-35` | `--coverage.reportsDirectory=<path>` 显式指定 |
| DBG-24 | 本机 Node≥25 时 `localStorage.clear()` 抛 TypeError（useTheme 11 连挂） | Node 25/26 内置 experimental webstorage：无 `--localstorage-file` 时 getter「存在但返回 undefined」，覆盖 jsdom 注入（`window === globalThis`） | `tests/setup.js:16-24` 坏态探测 | setup 已 polyfill；若仍需原生语义加 `NODE_OPTIONS=--localstorage-file=<path>`。**CI 固定 Node 20 → 免疫，故「全绿」声明必须写版本号** |
| E2E-SW-01 | E2E 里 mock 已注册却打真后端返回 502 | PWA Service Worker 拦截请求、绕过 `page.route` | `playwright.config.js:68-70` | 保持 `serviceWorkers: 'block'` |
| E2E-CI-01 | 本地 E2E 绿、CI 上所有 `page.route` 失效 | `.env`（含 `VITE_USE_API=true`）被 gitignore，CI 构建回退静态模式 | `ci.yml:184-188` | 在 e2e job 显式注入 `VITE_USE_API: 'true'`（已在 CI 落地，改 CI 时别删） |
| FE-03 | `playwright install` 404（npmmirror 未同步 CFT） | playwright 1.58 chromium 走新版 Chrome-for-Testing CDN | `playwright.config.js:13-49` | 本地自动回退缓存浏览器；`PLAYWRIGHT_CHROMIUM_PATH` 手动指定；调试看 `PW_DEBUG_CONFIG` |
| DBG-13 | 容器里新路由 404 | 生产镜像 `dist` 缓存过期（旧构建产物） | `docker-compose.test.yml:7`、`:20`、`:45` 注释 | 集成/压测栈统一 build `target: backend-builder` 强制编译最新源码 |
| DBG-14 | 端口被占、改了没生效 | `npx tsx` 留下孤儿进程 | `netstat -ano \| findstr :3001` | 杀干净再启；不要重复 `npm run dev` |
| DBG-18 | AI 问答首响应挂 ~16s 才降级 | Redis `sc-redis-dev` 未启动，连接超时后才走降级链 | 本地拓扑 6379 | 启动前 `docker start sc-redis-dev`（或 compose 起 redis 服务） |
| DBG-19 | 数据莫名对不上 | 3307 旧容器库已与原生 3306 分叉 | 连的端口 | 只认原生 3306 |
| ENG/CI | 「本地推不动但 CI 绿」 | pre-push 用 `npm audit --audit-level=high`（含 devDeps），CI 用 `--omit=dev` | `.githooks/pre-push:35,45` vs `ci.yml:301,310` | 统一加 `--omit=dev`，或按本地口径先修 devDeps |
| CI | `--passWithNoTests` 下「测试数为 0 也算过」 | 通配没匹配到文件时静默通过 | `.githooks/pre-push:22` | 推送前跑一次带汇总的 `npm test`，别只看 hook 的 tail -5 |
| nginx | `X-Content-Type-Options` 未生效 | server 级值拼成 `"nosiff"` | `nginx.conf.tmpl:103`（对照 `:178` 正确写法） | 改为 `nosniff`（本次只读，未改） |
| nginx | 正则 location 静态资源 404 | `root` 只在 `location /` 内定义 | `nginx.conf.tmpl:112-116` | `root` 留在 server 级（现方案正确，改动时勿下沉） |
| nginx | 静态资源响应丢了安全头 | `add_header` 不跨 location 继承 | `nginx.conf.tmpl:176-182` | 需要时在 location 内重复声明（现方案如此） |
| nginx | `envsubst` 把 `$host` 替换成空 | 未限定替换变量列表 | `nginx-entrypoint.sh:10-14` | 永远显式传 `'${SERVER_NAME}'` |
| compose | mysql 健康检查过了但 migrate 连不上 | `mysqladmin ping -h localhost` 走 unix socket，TCP 未绑也能成功 | `docker-compose.test.yml:93-96` | 健康检查显式 `-h 127.0.0.1 -P 3306` + 带 root 口令 |
| compose | 备份/客户端认证失败 | alpine `mysql-client` = mariadb，不支持 `caching_sha2_password` | `docker-compose.yml:120-122`、`backup/backup.sh:31` | `--default-authentication-plugin=mysql_native_password`；勿加 `--set-gtid-purged=OFF` |
| compose | 容器起不来：`JWT_SECRET must be set` | `${VAR:?}` 硬校验（migrate 也需透传） | `docker-compose.yml:25-27,31,65,70,152` | `.env` 必填 4 项：`JWT_SECRET`(≥32)/`DB_PASSWORD`/`DB_ROOT_PASSWORD`/`PG_PASSWORD`（DEPLOYMENT `:169-176`） |
| hooks | 有 lint 错却提交成功 | `FAILED=1` 在管道子 shell 内赋值丢失 | `.githooks/pre-commit:24-29,45-53` | 改 `while read ... done <<< "$STAGED_JS"`（here-string，无子 shell）或收集后统一判定 |
| hooks | `.env` 被暂存却未拦截 | `grep -E` 不支持 `(?!example)` 前瞻 | `.githooks/pre-commit:59` | 改 `grep -E '(^|/)\.env(\.[^ ]+)?$' \| grep -v '\.env\.example'` 或 `grep -P` |
| L4 压测 | `/api/stats` 冲不出 429 | 缓存命中在限流之前绕过 `apiLimiter` | `rate-limit-verify.mjs:177-180`；`summary.md:6` 实证 | 属预期设计，断言已降级为配置探测 |
| L3 压测 | 长跑被限流污染 | 顺序排错 | `run-all.mjs:11,81-84` | 保持 L4 前置 + 90s 窗口恢复等待 |
| 压测 | 压测栈端口对外暴露 | `loadtest.yml:9` 是 `3001:3001`（无 loopback 前缀） | 见 §13 | 用完 `npm run load:down`；不要在共享宿主机久留 |

---

## 17. 未核实清单（本次只读核查未确认，需实测/补充）

1. ~~**E2E 用例总数**~~ **已裁决（2026-10-20 补测 `npx playwright test --list`）**：三口径互不相等——`test(`/`it(` 字面声明 **47** ｜ chromium 单 project **61**（循环生成被展开，如 navigation 的 `for (const p of PUBLIC_PAGES)`）｜ 三 project 合计 **183**。README:239/:855 的"60 用例"与任何口径都不符（陈旧）→ **引用必须声明口径**，README 待同步。
2. **生产 WS 端口**：`WS_PORT` 在 compose 默认 **3003**（`docker-compose.yml:80`）、代码默认 **3001**（`server/src/config/index.ts:147`）、DEPLOYMENT 文档写 3001（`:197`），且 3003 未在 compose 端口表暴露、nginx `/ws` 固定代理 `backend:3001` → 三处口径互相冲突，真实 `--profile production` 下 WS 是否连通未验证。**若代码里 WS 是挂在 HTTP server 上（`/ws` 同端口），3003 这个 env 可能整体无效**，需读 `server/src/index.ts` 的 WS 初始化确认。
3. ~~`USE_HTTPS` 变量~~ **已核实为文档单侧遗留**：全仓（yml/tmpl/sh/ts/js/md，排除 node_modules）grep 只命中 `DEPLOYMENT.md:183`，无实现 → 该开关不存在，HTTPS 恒开（HTTP 80 只做 ACME + `/health/live` + 301，`nginx.conf.tmpl:52-73`）。
4. **certbot 首次签发链路**：`certbot/conf` 为空、renewal-hooks 三个目录空，首次 `certonly --webroot` 从未在本机实测（roadmap R4 亦标注「已有配置，未实测」`:129`）。
5. **backup 服务真实首跑**：`backups/` 只有 1 个 2026-07-25 文件，每日 crontab 是否在生产容器长期跑过、`/var/log/backup.log` 轮转如何（无 max-size）未核实。
6. **CI 通知 job 覆盖范围**：`notify` 的 `needs` 不含 `e2e-test`（`ci.yml:325`）是否为有意设计未确认。
7. **CodeQL 实际告警**：只读了工作流定义，未查询 Security 面板历史。
8. ~~jest.config 尾部~~ **已补读**：`server/jest.config.js:30-45`（见 §1 关键口径）。仍未核实的是各阈值在**当前工作树**的实测覆盖率（只读，未跑 `test:coverage`）。
9. **`load-tests/lib/*` 实现细节**（`probe.mjs` 探测项、`seeds.mjs` 播种数据量、`monitor.mjs` 采样指标、`report.mjs` 的 `formatResult` p95 插值规则）只按调用点推断，未读源码。
10. **`docs/guides/CONFIG.md` 前端 env 全表**（`:44-90` 段落）与 `.env.production.example` 逐条一致性未核对；只引用了 DEPLOYMENT 的 env 清单。
11. **真实执行结果**：本文所有阈值/规模来自配置与既有报告（如 `load-tests/reports/summary.md`），本次**未运行任何测试/构建/docker 命令**，不能据此声称「当前工作树可复现绿」。
12. **`docker compose config` 校验、`--profile production` 起栈、nginx reload 后证书生效**：属 M2 卡点，需服务器 + 域名 + SSL 权限（roadmap `:118`、R3 `:128`），本地沙箱无法完成。
