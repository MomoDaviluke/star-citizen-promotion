# 04 · 前端架构（Stellar Nexus / Vue 3.5 + Vite 8 SPA）

> 纯 JS + JSDoc（无 TS 源文件，`npm run typecheck` = `tsc --noEmit -p jsconfig.json`），无 axios、无 Tailwind。
> 本文件是前端侧的**唯一权威索引**：启动顺序、路由守卫、store/服务契约、设计系统 token、动效、PWA、构建、测试、checklist、坑表。
> 行号基于当前工作副本，改动后请用文末「复核命令」重定位。

---

## 1. 启动链路 —— 顺序红线（`src/main.js`，221 行）

顺序**不是风格问题**，每一项都依赖前一项的产物。重排会静默破坏防 FOUC / 首屏守卫 / 错误上报。

| # | 动作 | 位置 | 为什么不能挪 |
|---|---|---|---|
| 1 | 主题初始化：读 `localStorage['star-citizen-theme']`（默认 `dark`），在 `createApp` 之前给 `<html>` 写 `data-theme` | `main.js:31-41` | **防 FOUC**：首帧必须带主题，晚一步会闪一下亮底 |
| 2 | `createApp(App)` + `app.use(pinia)` | `main.js:70-71` | store 必须在任何 `useAuthStore()` 之前激活 |
| 3 | `await initializeAuth()` | `main.js:80-81` | **必须先于 `use(router)`**：否则第一个 `beforeEach` 看到未水合的登录态，受保护页会把已登录用户踢到 `/login`（TD-25 同源问题） |
| 4 | `window.addEventListener('auth:session-expired', …)` | `main.js:89-92` | 在 router 之前挂，保证注册守卫期间的过期事件不丢 |
| 5 | `app.use(router)` | `main.js:99` | 依赖 2、3 |
| 6 | 全局注册 `BaseButton/BaseCard/BaseModal/BaseBadge/BaseTooltip` | `main.js:106-110` | 这 5 个免 import 直接用；其余组件必须显式 import |
| 7 | 指令 `v-scroll-reveal` / `v-ripple` | `main.js:117`、`:124` | 模板里用指令名（kebab），不是导出名 |
| 8 | `initErrorReporting(app, router)` | `main.js:133` | Sentry 需要在 errorHandler 安装前就绪 |
| 9 | `app.config.errorHandler` | `main.js:144-177` | 生产 → Sentry `captureException`；同时派发 `window` 事件 `'app:error'`（供 Monitor 页 / monitorService 消费） |
| 10 | `app.config.warnHandler` | `main.js:184-189` | **生产静默**，仅 DEV 打印。别指望 console 有 Vue 警告 |
| 11 | `app.mount('#app')` | `main.js:196` | — |
| 12 | 生产 `usePwa().registerPWA()` | `main.js:203-207` | mount 后注册，避免 SW 拦截首屏 HTML |
| 13 | 生产 `useWebVitals({ sampleRate })` | `main.js:214-221` | `VITE_RUM_SAMPLE_RATE` 默认 `'1'`，NaN/越界被 clamp 到 `[0,1]`（`:215-218`） |

---

## 2. 路由全表 + 守卫（`src/router/index.js`，271 行）

**约定**：`name` 一律**中文**（如 `'舰船详情'`）——`router.push({name})` 必须逐字匹配；`meta` 形状 `{ title, preload, requiresAuth, requiresAdmin, guestOnly }`；**全部懒加载**（`() => import()`）。

| path | name | meta 要点 | 行 |
|---|---|---|---|
| `/` | 首页 | `preload: true` | :22-26 |
| `/about` | 团队介绍 | `preload: true` | :31-35 |
| `/members` | 核心成员 | — | :40 |
| `/projects` | 活动项目 | — | :46 |
| `/fleet` | 舰队展示 | `preload: true` | :52-55 |
| `/fleet/:slug` | 舰船详情 | `preload: false` | :58-61 |
| `/calendar` | 活动日历 | `preload: false` | :64-67 |
| `/join` | 加入我们 | `preload: true` | :70-73 |
| `/contact` | 联系我们 | `preload: true` | :76-79 |
| `/login` | 登录 | `guestOnly: true` | :82-86 |
| `/register` | 注册 | `guestOnly: true` | :91-95 |
| `/profile` | 个人中心 | `requiresAuth: true` | :100-104 |
| `/application-status` | 申请状态 | 公开 | :109 |
| `/admin` → 子路由 | （父无 name） | `requiresAuth + requiresAdmin` | :115-119 |
| `/admin/dashboard` | 管理仪表盘 | | :127-128 |
| `/admin/members` | 成员管理 | | :133-134 |
| `/admin/projects` | 项目管理 | | :139-140 |
| `/admin/pilots` | 飞行员管理 | | :145-146 |
| `/admin/applications` | 申请管理 | | :151-152 |
| `/admin/settings` | 系统设置 | | :157-158 |
| `/admin/monitor` | 系统监控 | | :163-164 |
| `/:pathMatch(.*)*` | 404 | `NotFound.vue` | :171-172 |

其余 view：`ShipDetail.vue`、`Offline.vue`；`views/` 共 15 个 + `views/admin/` 8 个（含 `AdminLayout.vue`）。
**注意**：`router/index.js` 里 **grep 不到任何 `/offline` 路由**（离线导航由 SW 的 `navigateFallback: '/index.html'` 兜，`vite.config.js:106`，`navigateFallbackDenylist: [/^\/api\//]`:107）。`views/Offline.vue` 文件存在但接线状态未确认（见「未核实项」），别假设访问 `/offline` 就能打开它。

### 2.1 守卫语义（`beforeEach`，async）

1. 先 `await initializeAuth()`（幂等，兜住直接输入 URL 冷启动；与 `main.js:80` 形成 TD-25 双重保险）。
2. `requiresAuth && !isAuthenticated` → `{ path: '/login', query: { redirect: to.fullPath } }`（:218-219）。
3. `requiresAdmin && !isAdmin` → `{ path: '/' }`（:223-224，**不提示 403**，直接回首页）。
4. `guestOnly && isAuthenticated` → `{ path: '/profile' }`（:228-229，已登录访问 /login 会被顶走）。
5. `afterEach` → `trackEvent('page_view', { path, name })`（:237-240）。

### 2.2 空闲预取（:248-271）

`router.isReady()` 之后 `requestIdleCallback`（`timeout: 3000`，无支持时回退 `setTimeout`）遍历 `routes.filter(r => r.meta?.preload)` 触发对应 chunk 预加载。**新增营销页若希望秒开，就把 `preload: true` 打开**；admin/详情页保持 `false`，别把预算花在登录后的 chunk 上。

---

## 3. Store API 面（Pinia，`src/stores/*.js`）

所有 store 的 loading/error 编排来自 `createStoreHelpers(loading, error)` → `{ withLoading }`（`src/utils/storeHelpers.js:25`）；响应统一 `unwrap = (res) => res?.data ?? res`。

### 3.1 `auth.js`（109 行）
- `isAdmin` = `role === 'admin'`（:26）；`userRole` 默认 `'user'`（:28）；`hasRole(role)`（:100）；`initializeAuth()` 幂等水合。
- **QUAL-06**：`authService.getUser` 不存在。前端一律 `useAuthStore()` 取用户，不要试图调服务层同名方法。

### 3.2 `calendar.js`（225 行，setup store）
state：`events, loading, error, currentDate, viewMode('month'|'week'|'list'), selectedEvent, filter('all'|'upcoming'|'past'|'mine')`（:16-25）。
getters：`upcomingEvents, pastEvents, myEvents, filteredEvents, eventsByDate, currentMonthEvents`（:36-77）。
actions：`fetchEvents, fetchEvent, createEvent, updateEvent, deleteEvent, joinEvent, leaveEvent, setViewMode, setFilter, goToDate, goNext, goPrev, goToday, clearError, resetState`（:218-223）。
视图导航 = 只动 `currentDate`，由 getter 派生区间；`goNext/goPrev` 按 `viewMode` 步进（:180-201）。

### 3.3 `fleet.js`（185 行）
state：`ships, loading, error, filter('all'|'combat'|'transport'|'explore'), searchQuery, sortBy('name'|'value'|'added'), sortOrder('asc'|'desc')`（:15-21）。
getters：`filteredShips, totalValue, shipCategories, shipsByStatus`（:34-87）。
actions：`fetchShips, fetchShip, addShip, updateShip, deleteShip, setFilter, setSearchQuery, setSorting, clearError, resetState`（:179-184）。

### 3.4 `homeStore.js`（86 行）
`stats/loading/error` + `summary, statsList, heroDataPanelItems, keyNumbers, planetData`；后两者**始终回退** `homeFallback.js`（:29-49），所以首页在无后端时也有完整数值。actions：`fetchHomeData, clearError`（:83-84）。

---

## 4. 服务层契约（`src/services/*.js`）

### 4.1 `http.js`（263 行）
`API_BASE_URL = '/api/v1'`（:21）；`credentials: 'include'`（Cookie 会话，**不要**自己塞 Authorization）。
401 处理：**`isRefreshing` 单飞 + `refreshSubscribers` 队列**——并发 401 只发一次 `/auth/refresh`，其余请求挂队列等新 token 重放。跳过刷新的条件：URL 含 `/auth/`，或该请求已是重试（防死循环）。
错误归一化：JSON 解析失败 → `502` 文案；空 body → `503`；`TypeError`（fetch 抛出）→ 网络不可用文案。`httpClient` 导出在 :193。

### 4.2 `dataService.js`（346 行）双模
`USE_API = import.meta.env.VITE_USE_API === 'true'`（:13，**字符串比较**，不是布尔）。每个方法 `try(API) → catch → warn → 回退静态数据`（:18 起的对象方法面：`getNavItems`、团队统计、成员、项目、内容等）。
`services/index.js`（11 行）聚合导出 5 个：`httpClient, authService, dataService, fleetService, calendarService`。**monitor/rum/analytics/stats/errorReporting 不在 index 里**，按需深路径 import（如 `Monitor.vue:252` 的 `import { monitorService } from '@/services/monitorService.js'`）。

### 4.3 端点面（各服务 `BASE_URL`）
| 服务 | 前缀 | 方法面 |
|---|---|---|
| `fleetService`(149) | `/fleet`（:13） | `getFleet, getShip, createShip, updateShip, deleteShip, getFleetStats`（:132-147）；`shipId` 缺失抛错（:41/:88/:106）；`createShip` 要求 `name && ship`（:67） |
| `calendarService`(254) | `/events`（:13） | `getEvents, getEvent, createEvent, updateEvent, deleteEvent, joinEvent, leaveEvent, exportCalendar`（:233-252）；**snake_case ↔ camelCase 双向映射** `SNAKE_TO_CAMEL`/`CAMEL_TO_SNAKE`（:21-31），进出都要过 `toCamelEvent` |
| `statsService`(30) | `/stats`（:11） | 只有 `getStats`（:28） |
| `monitorService`(188) | `/monitor`（:14） | `getMetrics, getAlerts, ackAlert, getReports, reportIssue`（:180-185）；上报端点 `/monitor/reports`（:17）；类别白名单 `frontend_error|slow_page|api_failure|manual`（:19）；`sendBeacon(blob)` 优先、失败退 fetch（:157-175） |
| `rumService`(59) | `/api/v1/rum`（:14） | `sendRumBeacon(payload)`（:22）：`sendBeacon` + `Blob`，非 2xx 仅 DEV 打日志（:49-52） |
| `analyticsService`(124) | `/api/v1/analytics`（:16） | `trackEvent(event, properties)`（:25）、`trackEvents(events)`（:80）；开关 `siteConfig.features.enableAnalytics`（:27/:85） |
| `errorReporting.js`(106) | Sentry | `SENTRY_ENABLED = import.meta.env.PROD && Boolean(VITE_SENTRY_DSN)`（:10）——**dev 永不启用**；`initErrorReporting(app, router)`（:32）、`captureException/captureMessage/setUser`；DSN 见 :40，懒加载单例 `sentryPromise`（:20） |

### 4.4 埋点白名单（**服务端校验，前端不得自造事件名**）
- analytics 合法 8 事件（`server/src/routes/analytics.ts:17-26`）：`page_view, login_success, application_form_start, application_submit_success, application_submit_fail, recruiter_chat_turn, recruiter_profile_prefill, external_link_click`。
- RUM 合法 6 指标（`rum.ts:17-24`）：`LCP, CLS, INP, FCP, TTFB, FID`。
- **QUAL-05/AD**：`navigator.sendBeacon(url, data)` 传裸字符串会被服务端按 MIME 拒收，**必须** `new Blob([json], { type: 'application/json' })` 包装 —— `rumService.js:29`、`analyticsService.js:42`、`monitorService.js:157` 三处都已照做，新代码沿用。
- 前端存在一个**非白名单**调用：`RecruiterTerminal.vue:203` 的 `trackEvent('agent_chat_turn', …)`（与 :210 的 `recruiter_chat_turn` 同时打）。服务端会拒 / 丢弃，等于噪声与双倍流量 —— 见 §12。
- 漏斗起点（QUAL-21）已补齐：`Home.vue:177`（`application_form_start`，`source: 'home_cta'`）、`Join.vue:249` 表单开始、`:278` AI 预填（带 `fields`）、`:351` 成功（带 `experience, aiPrefilled`）、`:357` 失败（带 `reason`）、`Login.vue:181` 登录成功、`SiteFooter.vue:73` 外链（带 `channel`）。新增入口请复用这 8 个名字之一，并在 `properties` 里带 `source` 以区分渠道。

---

## 5. 组件体系与 props 约定

**全局免 import（`main.js:106-110`）**：`BaseButton / BaseCard / BaseModal / BaseBadge / BaseTooltip`。

目录清单（文件名已核实）：
- `ai/`：`RecruiterTerminal, ChatStream, HoloAvatar, ProfilePanel, QuickSuggestions`
- `common/`：`Base*`, `ErrorBoundary, LoadingIndicator, PageHeader, PageTitle, PageTransition, RouteProgress`
- `cosmic/`：`CosmicPlanet, HudPanel, OrbitalRing`
- `effects/`：`StarfieldBg`（145 行，canvas 星空）
- `fleet/`：`ShipCard`；`home/`：`HeroSection, HeroDataPanel, HeroTicker, HomeWorldsSection`
- `hud/`：`DataTicker, HudCorner, Scanline, ShipCategoryBadge, StarMapGrid, StatusPulse, TechDivider` + `index.js` 桶导出 7 个（`hud/index.js:6-12`）
- `layout/`：`SiteHeader, SiteFooter`；`ui/`：`MFDPanel, StatusIndicator, TechButton`
- 根：`PwaUpdateToast.vue`, `ThemeToggle.vue`
- `src/services/planet/PlanetRenderer.js`（行星渲染，非组件；`src/components/planet/` **不存在**，行星实体在 `cosmic/CosmicPlanet.vue`）

**App.vue（398 行）组装**：`SiteHeader`（:10）→ `ErrorBoundary @error="handleGlobalError"`（:17）内套 `PageTransition :key="route.path">…<RouterView/>`（:19-23）→ `SiteFooter`（:27）→ `RouteProgress ref="routeProgress"`（:33，由路由钩子驱动进度条）→ `PwaUpdateToast`（:36）→ `TransitionGroup name="notification"` 通知容器（:40）。`onMounted` 注册 `window 'auth:logout'`、`onUnmounted` 摘除（:229-248）——ENG-08 的正面样板。

**prop 约定红线**
- **QUAL-19**：`BaseModal` 的 v-model prop 名是 **`modelValue`**（配 `update:modelValue`）。写 `v-model="x"` 正常；写成 `:visible` / `:show` 弹窗永远不出现，且**不会报错**——这是"摆设测试"高危区。
- `v-ripple` 依赖宿主元素 `position` + `overflow:hidden`，指令在 `mounted` 自行补齐（`ripple.js:67-69`）；reduced-motion 下 `mounted` 直接 return（:66），不注册监听。
- `v-scroll-reveal` 的 `binding.value` 可为字符串（动画名）或对象（`{ animation, … }`），见 `scrollReveal.js:30-33`；动画名取自 `ANIMATION_CONFIGS`（:58）。
- 标签/文案统一走 `utils/labelMaps.js`（`PROJECT_STATUS_MAP` 等，:11 起），不要在组件里再写一份 map。
- 日志统一 `createLogger(module)`（`utils/logger.js:13`），别裸 `console.log`。

---

## 6. 设计系统 —— token 族谱（`src/styles/variables.css`，375 行）

**三层结构，只能从上往下引用：**

```
原始值 raw（不可再派生）  →  语义 token（组件只用这层）  →  别名（deprecated，只读）
--raw-*                      --color-* / --space-* / …      /* @deprecated-aliases */ 区间
```

| 族 | 代表 | 位置 |
|---|---|---|
| 原始色板 | `--raw-void-1..5`（OLED 黑阶）、`--raw-cyan: #4a9eff`（:21）、`--raw-cyan-rgb/_bright/_dim/_muted`、`--raw-amber:#ffb300`、`--nebula-purple:#a78bfa`（:36）、`--raw-text-1..4`、`--raw-online/warning/danger/offline`（:50-53） | :8-59 |
| 背景 | `--color-bg / -deep / -mid / -surface / -elevated`（映射 void-1..5，:66-70）、`--color-bg-card/-card-hover/-glass/-overlay` | :65-74 |
| 强调色 | `--color-accent / -bright / -dim / -muted` ← cyan（:77-80）；`--color-highlight*` ← amber（:83-86）；`--color-accent-secondary` 是 accent 的别名（:87） | :76-87 |
| 文字四级 | `--color-text-heading / -body / -label / -dim` ← `--raw-text-1..4`（:166-169），另有 `-hint / -accent / -highlight` | :165-172 |
| 边框 | `--color-border / -hover / -subtle / -strong / -accent / -amber`（:90-95），另有 `-steel`（:113） | :89-95 |
| 状态 | `--color-status-online/warning/danger/offline` | :174-178 |
| 阴影 | `--shadow-sm/md/lg/card/card-hover/inset`（:185-190）、`--shadow-accent` | :184-196 |
| 发光 | `--glow-accent / -amber / -card-hover / -status-danger / -status-success / -hud / -hud-strong` | :192-198、:332-333 |
| 模糊 | `--blur-card: 16px`、`--blur-header: 20px`（亮色降到 8/12） | :203-205、:367-368 |
| **motion** | `--motion-duration-instant/micro/fast/normal/slow/emphasis/ambient`（0/80/150/250/400/600/20000ms，:215-221）、`--motion-ease-linear/out/in-out/spring/smooth/dramatic`（:224-229）、`--motion-stagger-tight/normal/loose`（40/80/120ms）、`--motion-distance-sm/md/lg`（8/24/48px） | :214-239 |
| 字体 | `--font-display`(Rajdhani+Noto Sans SC)、`--font-body`、`--font-data/-mono/-tech`(JetBrains Mono) | :253-258 |
| 字号 | `--text-xs..5xl`（1.25 模数比例，:261-270）+ `--text-hero: clamp(2.5rem,6vw,5rem)`（:271） | :260-271 |
| 间距 | `--space-1..10, 12, 16, 20`（0.25rem 起步，非严格等比：`--space-5=1.5rem`、`--space-6=2rem`） | :277-289 |
| 布局 | `--header-h: calc(72px + env(safe-area-inset-top,0))`（:296）、`--container-max: 1320px`、`--container-wide-max: 1560px` | :291-299 |
| 圆角 | `--radius-sm/md/lg/xl` = 4/8/12/16px | :305-308 |
| 层级 | `--z-bg:-1 / -content:1 / -overlay:10 / -header:100 / -modal:1000` | :323-327 |

**亮色覆盖策略（`[data-theme="light"]`，:339-369）**：只覆盖**语义层**——bg 8 项、text 5 项、border 6 项、`--shadow-card/-card-hover/-accent`、`--blur-*`。**accent / status / motion / space / radius / font / z 一律不动**，因此新增样式只要引用语义 token，亮色自动正确；一旦引用 `--raw-*`，亮色下必错，这是最常见的视觉 bug。

**兼容别名（红线）**：`/* @deprecated-aliases */` … `/* @end-deprecated */` = **:115-163**。区间内是旧名（`--text-primary`、`--accent`、`--bg-card`、`--glow-cyan`、`--duration-fast`、`--ease-out`、`--transition-normal`、`--status-danger`、`--gold*`/`--steel*` ← amber/cyan 等），**只允许被消费，禁止新增、禁止在新代码里引用**。
`scripts/css-var-lint.mjs` 行为：默认扫描**未定义 `var()` 引用** → 有则 `exit 1`；`--strict` 追加检查"是否用了 deprecated 区间变量" → 有则 `exit 1`；配置错误 `exit 2`；区间识别靠 `:7-10` 的注释标记（`@deprecated-aliases` / `@end-deprecated`，匹配逻辑 `:55-63`）。

---

## 7. 动效体系

### 7.1 GSAP 封装（`src/composables/useGSAPReveal.js`，332 行）
- `gsap.registerPlugin(ScrollTrigger)`（:14）；模块级 `prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches`（:20）——命中即各 init 函数不创建 ScrollTrigger，直接返回 `null`。
- `ANIMATION_CONFIGS`（:27-34）**7 种**：`fadeUp {y:50}`、`fadeDown {y:-50}`、`fadeLeft {x:-50}`、`fadeRight {x:50}`、`scaleIn {scale:0.8, ease:'back.out(1.4)'}`、`fadeIn`、`glitch {ease:'steps(3)', duration:0.6}`；默认 duration 0.7–0.8、`power2.out`。
- 单元素 `initScrollReveal(el, {start:'top 85%'})`（:48）；组级 `initStaggerReveal(container, selector, {start:'top 80%'})`（:95）；数字滚动 `initCountUp`（:145）；进度条 `initBarFill`（:188）；视差 `initParallax`（:230，trigger 默认为父级）。每个都返回 `ScrollTrigger|null`。
- `useGSAPReveal(setupFn)`（:278）：`onMounted` 执行 setup 并把创建的 trigger 收进数组（:314），**`onUnmounted` 统一 `st.kill()`**（:318-321）；额外暴露 `refresh()`（布局变化后调 `ScrollTrigger.refresh()`）与 `kill()`（:324-329）。**手工 `ScrollTrigger.create` 不走这个 hook，就是内存泄漏。**

### 7.2 指令
- `v-scroll-reveal`（`directives/scrollReveal.js`，115 行）：复用 `ANIMATION_CONFIGS`（:13），`mounted` 建 trigger 挂到 `el._scrollRevealTrigger`（:46-85），`updated` 复用 mounted 重建（:86-98），`unmounted` `kill()` 并置 `null`（:104-109）——成对清理，符合 ENG-08。
- `v-ripple`（`directives/ripple.js`，80 行）：`mounted` 补 `position/overflow`（:67-69）并注册 `click`（:71），用 `el.animate()` 播放 `.v-ripple__wave`（:25-56），动画结束 `ripple.remove()`（:56）；坐标经 `--ripple-x/--ripple-y` 定位。**注意**：这里 `addEventListener('click')` 没有对应的 `unmounted` 摘除（文件无 `unmounted`），ENG-08 视角属已知不对称实现，靠元素整体销毁兜底；不要把该指令用在会被复用的长生命周期节点上。

### 7.3 CSS 侧（`src/styles/motion.css`，82 行）
工具类：`.motion-fade-up` / `.motion-scale-in`（配 `.is-visible` 状态位，:7-33）、`.motion-lift`（hover，:35-41）、`.motion-pulse`（2s 无限，:51-52）、`.motion-drift`（6s，:61-62）、`.motion-stagger > *`（`transition-delay: calc(var(--motion-index,0) * var(--motion-stagger-normal))`，:66-68，需逐项设 `--motion-index`）。
**`@media (prefers-reduced-motion: reduce)`（:71-79）：`animation: none !important` + `transition: opacity 0.01ms linear !important`** —— 全站硬关，自研动画要接受被这条规则覆盖。

### 7.4 RUM 采集（`composables/useWebVitals.js`，143 行）
`onLCP/onCLS/onINP/onFCP/onTTFB` 注册（:125-129，来自 `web-vitals`，:9）；`shouldReport` 按 `sampleRate` 掷骰（:47-49）；payload 带 `navigationType`（:63）；交给 `sendRumBeacon(payload)`（:102）。注意：**代码只订阅 5 个指标，FID 由白名单允许但未采集**（现代库以 INP 取代 FID）。

---

## 8. PWA 全链路

1. **配置**（`vite.config.js`）：`registerType: 'autoUpdate'`（:42）；`manifest` `name '星际公民战队 · Star Citizen Squadron'` / `short_name 'SC Squadron'` / `theme_color '#0c1424'`（:44-54，注意与 `index.html` 的 `theme-color #030810` **不同**）；runtimeCaching 三条：`/^https?:\/\/.*\/api\/.*/i` → `NetworkFirst` + `expiration {maxEntries:50, maxAgeSeconds:300}`（:81-90，超时 5s）、图片正则 `png|jpg|jpeg|svg|webp|gif` → `maxEntries 100 / 86400*30`（:90-94）、字体 `woff2?|ttf|otf|eot` → `maxEntries 20 / 86400*180`（:98-102）；`navigateFallback: '/index.html'` + `navigateFallbackDenylist: [/^\/api\//]`（:106-107）——**导航回退到 index.html，不是离线页**。
2. **注册**（`main.js:203-207` 生产）→ `composables/usePwa.js`：`registerPWA()` 内 `await import('virtual:pwa-register/vue')`（:38，**动态导入**，dev 无该模块时 catch 静默，:72-78），`useRegisterSW({ immediate: true })`（:40）；`onRegisteredSW` 里起 **每小时 `registration.update()`**（:44-49）；`onRegisterError` 用 `createLogger('PWA')` 打 error（:51-53）。前置守卫：`typeof window`、`'serviceWorker' in navigator`（:32-33）。
3. **状态同步**：把插件的 `needRefresh/offlineReady` ref `watch` 进本模块全局 ref（:59-71），并维护 `swRegistered`（:20）。
4. **UI**：`PwaUpdateToast.vue`（挂在 `App.vue:36`）消费 `usePwa()`，用户点更新 → `applyUpdate()` → `updateSWHandler(true)`（:85-92，无 handler 时回退 `location.reload()`）；`dismissUpdate()`/`dismissOfflineReady()` 只关提示（:97-106）。
5. **测试**：`virtual:pwa-register/vue` 在 `vitest.config.js` 里 alias 到 `tests/__mocks__/pwa-register.js`，其 `useRegisterSW` 返回 `needRefresh=false/offlineReady=false` + 空 `updateServiceWorker`，并回调 `onRegisteredSW('/sw.js', null)`。
6. **E2E**：`playwright.config.js` 用 `serviceWorkers: 'block'`（**E2E-SW-01**）——否则旧 SW 会吃掉 `preview` 的新资源，测试跑在过期版本上而全绿。

---

## 9. 构建 / 预览 / env

`vite.config.js`：dev 端口取 `env.VITE_SERVER_PORT || '3000'`，**但 `.env.development` 实际写 `VITE_SERVER_PORT=5173`**（别按 3000 连）；proxy `/api → http://localhost:3001`、`/ai → http://localhost:3002`；`preview.port 4173`；生产 `drop console`；`manualChunks`: `vendor-vue` / `gsap` / `misc`。

npm scripts：`dev` / `build`(`vite build`) / **`build:prerender`**(`vite build && node scripts/prerender.mjs`) / `preview` / `lint` / `lint:fix` / `format` / `test` / `test:watch` / `test:coverage` / `test:e2e`(+`:ui`/`:debug`) / `test:all` / `typecheck` / `hooks:setup` / `security:audit` / `security:audit-all` / `security:fix` / `security:snyk`。

`scripts/prerender.mjs`（148 行）**不是 sitemap 生成器**：用 headless 浏览器逐路由渲染，把 8 个公开页写成静态 HTML —— `ROUTES`（:20-27）`/ → index.html`、`/about → about/index.html`、`/members`、`/projects`、`/fleet`、`/calendar`、`/join`、`/contact`；目标目录 `process.argv[2] ?? <root>/dist`（:31）；每页 `page.content()` 后 `writeFile`（:116-129），失败单页 catch 并计数，汇总 `成功/总数`（:139）。**新增公开页要同步加进 `ROUTES`**，否则搜索引擎/AI 爬虫看不到。

`index.html`（29 行）：`lang="zh-CN"`、`viewport-fit=cover`、description、`og:title/description/type/image/url/locale`、`twitter:card=summary_large_image` + 三个 twitter 标签、`rel=canonical https://star-citizen-team.cn/`、`theme-color #030810`、Google Fonts `preconnect` ×2 + `Space Grotesk/Noto Sans SC/JetBrains Mono` 一条 CSS 请求。**没有 JSON-LD、没有 robots/sitemap 标签**；字体走外网 CDN，离线/受限网络首屏会退到 `system-ui`。

`config/index.js`（104 行，默认导出 `CONFIG`）聚合 env：`server.port/host/apiPrefix`（:26-29）、`ai.timeout/maxRetries/maxConcurrent`（:32-36）、`services.backend{port,host,baseUrl}`（:39-43）、`services.ai{…}`（:44-48）、`services.websocket{port,host,url}`（:49-53）、`app{name,version,environment}`（:56-59）；helper `getApiUrl(endpoint)`（:72）、`getWsUrl()`（:86）、`getAiServiceUrl(endpoint)`（:99）。

**VITE_* 清单（默认值来自 config/index.js）**
| key | 默认 | 备注 |
|---|---|---|
| `VITE_APP_ENV` | `development` | `.env.production=production` |
| `VITE_APP_NAME` | — | `.env` 有 |
| `VITE_SERVER_PORT` / `HOST` | `3000` / `localhost` | `.env`、`.env.development` 实为 `5173` |
| `VITE_API_PREFIX` | `/api/v1` | `.env` 实际写 `/api`（**与 `http.js:21` 硬编码 `/api/v1` 不一致，走 http.js 的请求不受此值影响**） |
| `VITE_USE_API` | — | `.env` 系列均 `true`；`=== 'true'` 才双模开 API |
| `VITE_BACKEND_PORT/HOST/URL` | `3001/localhost/http://localhost:3001` | |
| `VITE_AI_SERVICE_PORT/HOST/URL` | `3002/localhost/http://localhost:3002` | |
| `VITE_AI_TIMEOUT` / `MAX_RETRIES` / `MAX_CONCURRENT` | `30000/3/3` | |
| `VITE_WS_PORT/HOST/URL` | `3001/localhost/ws://localhost:3001/ws` | prod `wss://ws.yourdomain.com` |
| `VITE_SENTRY_DSN` | 无 | **缺失即完全关闭 Sentry**（`errorReporting.js:10`），且仅 PROD 生效 |
| `VITE_RUM_SAMPLE_RATE` | `1` | NaN→1，越界 clamp（`main.js:215-218`） |
| `.env.production` 另有 | `VITE_SERVER_PORT=80`、`VITE_BACKEND_URL=https://api.yourdomain.com`、`VITE_AI_SERVICE_URL`、`VITE_WS_URL` | 占位域名，上线必改 |

> 仓库存在 `.env`、`.env.development`、`.env.prod`、`.env.production`、`.env.example`、`.env.production.example`、`.env.test.example` 及若干 `.bak`。**实际生效优先 `.env.production` / `.env.development`，`.env` 作基线**；`.bak` 是历史残留，别当配置源。`site.config.js`（210 行）静态站点配置分区：`siteInfo(:17) / navigation(:37) / home(:49) / about(:80) / join(:106) / contact(:130) / footer(:150) / theme(:163) / features(:191) / api(:203)`。`data/` 三块静态源：
- `shipDatabase.js`（884 行）：`const shipDatabase = { arrow: {…}(:11) … ballista: {…}(:781) }`，**以 slug 为 key 的 12 条舰船**（:9）。导出 `shipList = Object.keys(shipDatabase)`（:856）、`recommendedShips`（:862，6 个 slug：`arrow, 400i, avenger-stalker, 350r, avenger-titan, ballista`）、`getCategories()`（:868）、`getShipBySlug(slug)`（:879）、default（:883）。这是 `/fleet` 与 `/fleet/:slug` 在无后端时的数据源。
- `siteContent.js`（112 行）：`navItems(:14) / teamStats(:31) / acePilots(:47) / members(:81) / projects(:95)` —— `dataService` 回退用的就是这些。
- `homeFallback.js`（35 行）：`fallbackSummary(:8) / fallbackStatsList(:16) / fallbackPlanetMeta(:23)` —— `homeStore` 的三个 getter 兜底。

---

## 10. 测试

**`vitest.config.js`**：`environment: 'jsdom'`、`globals: true`、`threads: false` + `fileParallelism: false`（**串行，套件间不得共享模块级单例状态**）；`setupFiles: tests/setup.js`；coverage `thresholds` 四项 **65%**；`resolve.alias` 把 `virtual:pwa-register/vue` → `tests/__mocks__/pwa-register.js`；自定义 `publicAssetPlugin` 把 `/images|favicon|pwa-*` 解析到 **绝对 Windows 路径 `C:/…`**（Windows + Vite 8 下相对 public 解析会挂，别"顺手清理"成相对路径）。

**`tests/setup.js`（91 行）全局垫片**：
- **DBG-24 兜底已实现**：Node ≥25 环境下 `localStorage/sessionStorage` 是返回空的内建坏 getter，`localStorage.clear()` 直接 `TypeError`（useTheme 曾 11 连挂，见文件注释 :8-9）。setup 用 `Object.getOwnPropertyDescriptor` 探测 getter 是否返回空（:17-24），对 `localStorage`/`sessionStorage` 重新 `defineProperty` 成内存实现（:25-49）。跑构建/测试脚本时**仍建议** `NODE_OPTIONS=--localstorage-file=<path>` 以避免其他入口踩坑。
- `IntersectionObserverMock`（:51-60）、`ResizeObserverMock`（:62-71）、`matchMedia`（:73-85，**没有 `addListener`/`addEventListener`，reduced-motion 相关分支测不到**）、`requestAnimationFrame/cancelAnimationFrame`（:87-90）。

**`playwright.config.js`**：baseURL `4173`，`webServer` 跑 `vite preview`，env 覆盖 `3001/3002`；`serviceWorkers: 'block'`（E2E-SW-01）；CI 仅 `chromium`，本地回退到缓存浏览器可执行文件（FE-03）。

**反模式（会写出"看起来在测"的摆设测试）**
- **QUAL-19**：只断言 `BaseModal` 存在 / `props` 里传了 `visible`，而真 prop 是 `modelValue` → 永远绿、永远没测到弹窗。断言前先读组件 props 定义。
- **QUAL-20**：`vi.useFakeTimers()` + `await nextTick()` 混用会死锁（microtask 被 fake timer 接管）。要么 `vi.advanceTimersByTimeAsync()`，要么先 `vi.useRealTimers()` 再 nextTick。
- **QUAL-22（覆盖率策略）**：先按文件覆盖率排序再攻——`AdminLayout.vue` / `ShipDetail.vue` **0%** 收益最大；`src/services/planet/*`（约 477 语句 / 36%）**不追**，渲染层靠 E2E 兜。
- **ENG-08**：`addEventListener` 与 `removeEventListener` 必须成对（跨文件审查项，见 §12 ripple）。

---

## 11. 新增页面 checklist

1. `src/views/Xxx.vue` —— `<script setup>` + JSDoc 文件头（`@file/@description/@module`）。
2. `src/router/index.js` 加路由：`path` / **中文 `name`** / `component: () => import()` / `meta{ title, preload }`。受保护页加 `requiresAuth`，管理页放 `/admin` children 下。
3. 需要数据 → 先看对应 service 有无方法；新端点写进 service（`/api/v1` 前缀交给 `http.js`，service 内只写 `/xxx`），**snake_case 出入参记得做映射**（参照 `calendarService.js:21-31`）。
4. 新 store 用 setup store + `createStoreHelpers(loading, error)`（`utils/storeHelpers.js:25`），并暴露 `clearError`/`resetState`。
5. 样式**只用 `--color-*` / `--space-*` / `--radius-*` / `--shadow-*` / `--motion-*` / `--z-*` 语义层**；引用 `--raw-*` 或 `@deprecated-aliases` 区间内变量会被 `css-var-lint --strict` 拒绝（`exit 1`）。
6. 滚动动画：优先 `v-scroll-reveal="'fadeUp'"`；需要 timeline/countup/parallax 用 `useGSAPReveal(setupFn)`（自动 `onUnmounted` kill）。别手写 `ScrollTrigger.create`。
7. 埋点：只能用 §4.4 的 8 个事件名之一，转化入口带 `properties.source`。
8. 若是公开落地页：**加进 `scripts/prerender.mjs` 的 `ROUTES`（:20-27）**，并按需更新 `index.html` meta / `site.config.js` 的 `navigation`。
9. 事件监听：`onMounted`/`onUnmounted` 成对（ENG-08），照 `App.vue:229-248` 抄。
10. 测试：单测放 `tests/`，注意串行 + setup.js 已有垫片；涉及弹窗先核对 `modelValue`；跑 `npm run lint` + `npm run typecheck`。

**复核命令**（定位行号用）：`node scripts/css-var-lint.mjs --strict`、`npm run typecheck`、`npm run test:coverage`、`npx playwright test`、`npm run build:prerender`。

---

## 12. 易踩坑表

| ID | 症状 | 根因 / 处置 |
|---|---|---|
| TD-25 | 冷启动访问受保护页被踢到 `/login` | 登录态未水合就跑守卫。`main.js:80-81` + `router beforeEach` 两处 `await initializeAuth()`，顺序不可调 |
| TD-26 | admin 子页面白屏 / 内容不渲染 | 子页面自带 `AdminLayout`，路由又在 `/admin` 处再包一层 → **双重 AdminLayout 嵌套**（`<router-view>` 被吃掉）。删子页的 layout 包裹 |
| TD-27 | 申请管理翻页后空白/报错 | `ApplicationsAdmin.vue` pagination 兜底缺失：接口返回无 `total/page` 时按 0 处理导致越界，需补默认值 |
| QUAL-05 | RUM/analytics POST 被服务端 400 | `sendBeacon` 必须 `Blob(…, {type:'application/json'})` 包装，裸字符串 MIME 不符 |
| QUAL-06 | `authService.getUser is not a function` | 该方法不存在，前端统一 `useAuthStore()` |
| QUAL-19 | 弹窗不出现但测试全绿 | `BaseModal` prop 是 `modelValue`，不是 `visible` |
| QUAL-20 | 测试挂死 / 超时 | fake timers + `await nextTick()` 死锁，改用 `advanceTimersByTimeAsync` 或先 `useRealTimers` |
| QUAL-21 | 漏斗无起点 | 已修：`Home.vue:177` / `Join.vue:249,278,351,357` / `Login.vue:181` / `SiteFooter.vue:73` 埋点齐全，新增入口需带 `source` |
| QUAL-22 | 覆盖率乱追 | 先排序再攻：`AdminLayout`/`ShipDetail` 0% 优先；`planet/*` 36%/477 语句不追 |
| ENG-08 | 内存/重复监听 | 监听器必须成对注册/摘除。`scrollReveal` 合规（`mounted` 建 / `unmounted` kill，:46-109）；**`ripple.js:71` 的 click 监听无 `unmounted` 摘除**，属已知不对称；`App.vue:229-248` 为正面样板 |
| E2E-SW-01 | E2E 跑在旧构建上且全绿 | `playwright.config.js` `serviceWorkers:'block'` 必须在，SW 会缓存 preview 资源 |
| FE-03 | CI 绿、本地红（或反之） | CI 仅 chromium，本地回退缓存浏览器；二进制版本不一致 → 先确认实际用的 browser 路径 |
| DBG-24 | `localStorage.clear() TypeError`，useTheme 套件整片挂 | Node ≥25 内置 storage getter 返回空。`tests/setup.js:17-49` 已重定义；外部脚本仍建议 `NODE_OPTIONS=--localstorage-file=…` |
| DBG-23 | 生产看不到任何日志 | `vite.config` drop console + `warnHandler` 生产静默（`main.js:184-189`）。诊断信息必须走 `captureException` / `monitorService.reportIssue`（`Monitor.vue:537` 有手工上报样例） |
| ENV-坑1 | dev 连 `localhost:3000` 不通 | `.env.development` 实为 `VITE_SERVER_PORT=5173`，`config/index.js:27` 的 `'3000'` 只是缺省 |
| ENV-坑2 | 改了 `VITE_API_PREFIX` 不生效 | `http.js:21` 硬编码 `/api/v1`；且 `.env` 写的是 `/api`（proxy 用 `/api` 前缀转发）。改前同时核对 `vite.config` proxy |
| ENV-坑3 | Sentry 一直不上报 | `SENTRY_ENABLED = PROD && Boolean(VITE_SENTRY_DSN)`（`errorReporting.js:10`），dev 永远关；`.env.production` 里没有 DSN，需注入 |
| 埋点噪声 | `agent_chat_turn` 不在服务端白名单 | `RecruiterTerminal.vue:203` 与 `:210` 同时打两个事件，前者非法（analytics 只认 8 个）。清理属 03/AI 侧改动 |
| RUM-坑 | 以为 FID 会上报 | `useWebVitals.js:125-129` 只订阅 LCP/CLS/INP/FCP/TTFB 五个；白名单含 FID 但未采集 |
| 主题 | 亮色下某些组件颜色不对 | 组件直接引用了 `--raw-*`；`[data-theme="light"]`（:339-369）只覆盖语义层。另注意 `useTheme.applyTheme` 在暗色时把属性写成空串 `data-theme=""`（`useTheme.js:33`），CSS 选择器要按 `[data-theme="light"]` 匹配，别写 `[data-theme="dark"]` |
| 预渲染 | 新页面上线但搜索抓不到 | 没加进 `scripts/prerender.mjs` 的 `ROUTES`（:20-27，只 8 个公开页） |

---

## 13. AI 前端索引（细节见 03 文档，此处只给入口）

`composables/useMcpAgent.js`（149 行，五事件 + 12 条 history + `role:'tool'`）→ `composables/useAiRecruiter.js`（169 行）；`components/ai/RecruiterTerminal.vue` 双模式 :153-171、`?ai_profile=` 预填 :218-225；`components/ai/ChatStream.vue` tool 气泡 :28-47；`HoloAvatar / ProfilePanel / QuickSuggestions`。前端 `ai.timeout/maxRetries/maxConcurrent` 取自 `config/index.js:32-36`，AI 服务基址 `3002`（vite proxy `/ai`）。

---

## 附：本文件核实方式与未核实项

- 核实手段：`grep` 定位 + 分片 `read`（未整读任何 >400 行文件）；`variables.css` / `useTheme.js` / `usePwa.js` 全文分片核过；服务层、store、指令、composables、config、prerender、setup、index.html、router 以方法名/常量/行号级 grep 核过。
- **未逐项核实（按现状描述，勿当契约）**：`main.js` / `router/index.js` 正文（本轮依赖任务给出的已核实事实 + 行号级 grep，未逐行重读）；`BaseModal/BaseCard/BaseButton` 的完整 props 表（`modelValue` 结论来自 QUAL-19 事实）；`useGSAPReveal` 各 init 的完整默认参数与 reduced-motion 分支的确切写法；`vite.config.js` `manualChunks` 具体归属清单与 manifest `icons/start_url` 等剩余字段；`tests/` 下用例文件清单（未列目录）；`SiteHeader/SiteFooter`、`home/*`、`ai/*` 组件内部结构；`services/planet/PlanetRenderer.js` 的 API 面与语句数（477/36% 来自既有事实）；`monitorService.getMetrics` 的参数契约（仅见 `Monitor.vue:436` 传 `{ points: 60 }`）；`views/Offline.vue` 的接线方式（router 中无 `/offline` 命中，可能经 `PwaUpdateToast.vue` 或手动导航使用）；`analyticsService.trackEvents` 的调用方是否存在（未见调用点）；`useMcpAgent/useAiRecruiter` 正文（仅索引，细节属 03 文档）。
