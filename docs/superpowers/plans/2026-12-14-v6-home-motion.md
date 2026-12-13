# V6 首页动效融合实现计划

> 依项目串行约定在当前主仓库执行，按用户批准的[设计](../specs/2026-12-14-v6-home-motion-design.md)逐项验证。

**目标**　让首屏和机库有空间感，保持入口稳定和文字可读。

**架构**　Home.vue 挂载和释放首页专用观察器，复用全站入场控制器的偏好与清理机制。HeroSection.vue 保留现有加载状态机。CSS 控制界面反馈。

**技术栈**　Vue 3、IntersectionObserver、Web Animations、Vitest、Playwright。

### 1. 首页入场和视差

- [x] 在 `tests/motion/flightArrival.test.js` 覆盖单次入场、减少动态和清理。在 `e2e/flight-window.spec.js` 覆盖指针、滚动和窄屏。运行 `npm test -- tests/motion/flightArrival.test.js` 与 Chromium 用例，验证旧页面缺失对应效果。
- [x] 在 `src/motion/flightArrival.js` 为标记的目标选择关键帧。由 `src/views/Home.vue` 调用 `src/motion/homeMotion.js`，离页释放事件。更新 `src/components/home/VoyageActivity.vue`、`src/components/home/DockyardShowcase.vue` 的目标标记，避免重复处理 h2。

```js
const home = ref(null)
let release
onMounted(() => { release = installHomeMotion(home.value) })
onBeforeUnmount(() => release?.())
```

### 2. 场景与操作

- [x] 在 `tests/components/home/FlightHero.test.js` 验证切图方向与完成时机，连同已有失败、抢先切换用例运行 `npm test -- tests/components/home/FlightHero.test.js`。浏览器检查航标与按压状态。
- [x] 修改 `src/components/home/HeroSection.vue` 的入场层，保留已解码的旧图。更新 `src/components/home/FlightJourneyNav.vue` 和 `src/styles/voyage-journal.css` 的航标、按压与展卡规则。仅在两种动效偏好均允许时生效。

```js
const fade = image.parentElement.getAnimations?.().find(animation => animation.animationName?.includes('dissolve'))
if (fade) await fade.finished.catch(() => {})
```

### 3. 验收

- [x] 运行 `npm test`、`npm run typecheck`、`npm run build` 和 `npx playwright test --project=chromium e2e/flight-window.spec.js`，预期全部通过。检查 320、390、1440px 的画面与键盘焦点，确认离页后无残留，记录结果至 `project_memory.md`，仅提交本次相关文件。
