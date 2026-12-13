# V6 双层板块切换动效实现计划

**目标**　在 V6 现有导航和四章内容上加入方向反馈，保留可读性、交互与无障碍语义。

**架构**　路由解析器统一提供方向、色调和表面类型。页头测量光轨，页面负责光幕及地标，首页复用动画帧并单独观察阅读位置。

**技术栈**　Vue 3、Web Animations、CSS 自定义属性、原生观察器、Vitest、Playwright。

## 串行实施与复验

每步先运行对应新增测试确认失败，再实现并复跑。以下提交均基于 2b99b75。

- [x] 0648dfb　先确认路由模块缺失，再实现路径规范化、排序、详情深度与表面复用，11 项通过。
- [x] 2eccd37　先复现 3 个方向偏移错误及光幕缺失，再实现独立扫描层、计时与减弱动态清理，9 项通过。
- [x] a9342b7　先复现页头无滑轨，再按激活项测量并监听尺寸，5 项通过。
- [x] 378d4ad　先复现三个交界变量为空，再在同一帧读位置并写入进度，8 项通过。
- [x] 02f87e8　先复现标尺缺失，再接入阅读观察、真实链接和锁定反馈，7 项通过。两组首页测试均含 Home 套件。
- [x] 6ef6b6f　构建后运行四个 Chromium 文件。首轮 18 通过，1440px 舰队筛选进入错误页，卡片数为 0，预期 2。未修改代码原命令复跑 19 项通过，后续追踪见下。
- [x] 27c510e　全量首轮 106 通过、2 失败、2 跳过。下列重复命令首次 68 通过、4 失败，追踪显示迟到的 animationcancel 读取空对象的 finish。先用组件测试复现旧事件误关新光幕，再用 Chromium 复现直达舰队时错误扫光。改为按事件所属节点的序号清理，App.vue 等首个路由组件就绪再挂载。切页单测 10 项、四文件 Chromium 20 项、相同重复测试 72 项均通过。

```powershell
npm test -- tests/motion/routeTransition.test.js
npm test -- tests/motion/flightArrival.test.js tests/components/common/PageTransition.test.js
npm test -- tests/components/layout/SiteHeader.test.js
npm test -- tests/motion/homeMotion.test.js tests/views/Home.test.js
npm test -- tests/components/home/FlightJourneyNav.test.js tests/views/Home.test.js
npm run build
npx playwright test --project=chromium e2e/section-transitions.spec.js e2e/flight-window.spec.js e2e/motion.spec.js e2e/interaction-finish.spec.js
npx playwright test --project=chromium --trace retain-on-failure --repeat-each=4 e2e/fleet.spec.js e2e/crew-training-path.spec.js e2e/interaction-finish.spec.js
```

## 全量门禁

```powershell
node -v
npm test
npm run typecheck
npm run build
npx eslint src/motion/routeTransition.js src/motion/flightArrival.js src/motion/homeMotion.js src/components/common/PageTransition.vue src/components/layout/SiteHeader.vue src/components/home/FlightJourneyNav.vue src/components/home/DockyardShowcase.vue src/views/Home.vue
npx eslint src/App.vue
npx playwright test --project=chromium
```

- [x] Windows PowerShell，Node v24.15.0，代码快照 27c510e。Vitest 64 文件 745 项全部通过，typecheck 退出 0，构建转换 519 模块、PWA 预缓存 81 项（1427.33 KiB），指定 8 文件及 App.vue 的 ESLint 均退出 0。构建提示 usePwa 混合导入和 Browserslist 数据陈旧，Vitest 有 jsdom scrollTo 提示。
- [x] Chromium 全量 111 项中 109 通过、0 失败、2 跳过（26.8s）。本地 3001 后端不可达，未启用隔离库写入，跳过真实公开读接口和申请回执链路。仅本地提交，未推送、未部署。
