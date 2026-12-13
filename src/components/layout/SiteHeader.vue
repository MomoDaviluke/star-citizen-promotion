<template>
  <header ref="header" class="site-header" @keydown.esc="closeAndFocus" @focusout="onFocusOut">
    <div class="site-header__bar">
      <RouterLink to="/" class="site-header__logo" aria-label="Stellar Nexus 首页" @click="close">
        <svg class="site-header__mark" viewBox="0 0 42 36" fill="none" aria-hidden="true">
          <path d="M3 29 20 5h7L10 29H3Zm13 0 11-15 11 15h-8l-4-6-4 6h-6Z" fill="currentColor" />
          <path d="m3 33 30-4" stroke="currentColor" stroke-width="1.4" />
        </svg>
        <span class="site-header__wordmark">
          Stellar
          <b>Nexus</b>
        </span>
      </RouterLink>
      <div class="site-header__actions">
        <button
          type="button"
          class="site-header__theme-btn"
          :aria-label="isDark ? '切换亮色主题' : '切换暗色主题'"
          @click="toggle"
        >
          <svg
            width="20"
            height="20"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="1.65"
            aria-hidden="true"
          >
            <g v-if="isDark">
              <circle cx="12" cy="12" r="4" />
              <path d="M12 2v3m0 14v3M2 12h3m14 0h3M5 5l2 2m10 10 2 2M5 19l2-2M17 7l2-2" />
            </g>
            <path v-else d="M20.5 14.2a8.6 8.6 0 0 1-10.7-10.7A8.6 8.6 0 1 0 20.5 14.2Z" />
          </svg>
        </button>
        <button
          ref="menuButton"
          type="button"
          class="site-header__menu-btn"
          aria-controls="site-nav"
          :aria-expanded="open"
          :aria-label="open ? '关闭导航菜单' : '打开导航菜单'"
          @click="toggleMenu"
        >
          <svg
            width="21"
            height="21"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="1.7"
            aria-hidden="true"
          >
            <path :d="open ? 'M6 6l12 12M18 6L6 18' : 'M3 7h18M3 12h18M3 17h18'" />
          </svg>
        </button>
      </div>
      <div v-if="open" class="site-header__scrim" aria-hidden="true" @click="closeAndFocus"></div>
      <nav
        id="site-nav"
        ref="navEl"
        aria-label="主导航"
        class="site-header__nav"
        :class="{ 'site-header__nav--open': open }"
      >
        <span class="site-header__rail" aria-hidden="true"
          :data-tone="railTone" :data-gliding="gliding"
          :data-ready="rail.visible ? 'true' : 'false'"
          :style="{ '--rail-x': rail.x + 'px', '--rail-w': rail.w + 'px' }"></span>
        <RouterLink
          v-for="[path, label, icon] in links"
          :key="path"
          :to="path"
          class="site-header__link"
          :class="{ 'site-header__link--active': active(path) }"
          :aria-current="active(path) ? 'page' : undefined"
          @click="closeAndFocus"
        >
          <svg v-if="open" class="site-header__icon" viewBox="0 0 24 24" aria-hidden="true">
            <path :d="icon" />
          </svg>
          {{ label }}
        </RouterLink>
        <button v-if="open" class="site-header__dismiss" type="button" @click="closeAndFocus">
          <svg class="site-header__icon" viewBox="0 0 24 24" aria-hidden="true">
            <path d="m5 9 7 7 7-7" />
          </svg>
          收起导航
        </button>
      </nav>
    </div>
  </header>
</template>

<script setup>
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { resolveRouteTransition } from '@/motion/routeTransition'
import { useRoute } from 'vue-router'
import { useTheme } from '@/composables/useTheme'
import { useAuthStore } from '@/stores/auth'

const authStore = useAuthStore()
const links = computed(() => [
  ['/', '首页', 'M3 11 12 3l9 8M5 10v10h5v-6h4v6h5V10'],
  ['/about', '关于', 'M12 3a9 9 0 1 0 0 18 9 9 0 1 0 0-18Zm0 8v5m0-9v.4'],
  ['/fleet', '舰队', 'M12 2 3 19l9-4 9 4-9-17Zm0 13v-5m0 9v2'],
  ['/members', '成员', 'M9 4a3.5 3.5 0 1 0 0 7 3.5 3.5 0 1 0 0-7ZM2 20a7 6 0 0 1 14 0m0-16a3.5 3.5 0 0 1 0 7m2 3a6 6 0 0 1 4 6'],
  ['/join', '加入', 'M12 3a9 9 0 1 0 0 18 9 9 0 1 0 0-18Zm0 5v8m-4-4h8'],
  ['/contact', '联系', 'M3 5h18v14H3zM3 6l9 7 9-7'],
  authStore.isAuthenticated
    ? ['/profile', '个人中心', 'M12 3a4 4 0 1 0 0 8 4 4 0 1 0 0-8ZM4 21a8 7 0 0 1 16 0']
    : ['/login', '登录', 'M14 4h6v16h-6M3 12h12m-5-5 5 5-5 5']
])
const route = useRoute()
const { isDark: getIsDark, toggle } = useTheme()
const isDark = computed(getIsDark)
const header = ref(null)
const menuButton = ref(null)
const open = ref(false)
let mobile, observer
const navEl = ref(null)
const rail = ref({ visible: false, x: 0, w: 0 })
function syncRail() {
  const link = navEl.value?.querySelector('.site-header__link--active')
  const w = link?.offsetWidth || 0
  rail.value = { visible: w > 0, x: link?.offsetLeft || 0, w }
}
const railTone = computed(() => resolveRouteTransition(null, route.path).tone)
const gliding = ref(null)
const preference = window.matchMedia?.('(prefers-reduced-motion: reduce)')
const reduced = () => preference?.matches || document.body.classList.contains('reduce-motion')
let glideTimer, classes
function stopGlide() {
  clearTimeout(glideTimer)
  gliding.value = null
}
function syncMotion() {
  if (reduced()) stopGlide()
}
watch(links, syncRail, { flush: 'post' })
watch(() => route.path, () => {
  const prev = rail.value
  stopGlide()
  syncRail()
  if (!prev.visible || !rail.value.visible || prev.x === rail.value.x || reduced() || mobile?.matches) return
  gliding.value = rail.value.x > prev.x ? 'forward' : 'backward'
  glideTimer = setTimeout(stopGlide, 320)
}, { flush: 'post' })

function active(path) {
  return route.path === path || (path !== '/' && route.path.startsWith(path + '/'))
}
function toggleMenu() {
  open.value = !open.value
  // Safari 触屏点击不一定聚焦按钮；让 Escape 与紧接着的 Tab 都有明确起点。
  menuButton.value?.focus({ preventScroll: true })
}
function close() {
  open.value = false
}
function closeAndFocus() {
  if (open.value) {
    close()
    menuButton.value?.focus({ preventScroll: true })
  }
}
function onOutside(event) {
  if (!header.value?.contains(event.target)) close()
}
function onFocusOut(event) {
  if (event.relatedTarget && !header.value?.contains(event.relatedTarget)) close()
}
watch(() => route.fullPath, closeAndFocus)
onMounted(() => {
  preference?.addEventListener?.('change', syncMotion)
  classes = new MutationObserver(syncMotion)
  classes.observe(document.body, { attributes: true, attributeFilter: ['class'] })
  syncRail()
  window.addEventListener('resize', syncRail)
  if (typeof ResizeObserver === 'function') {
    observer = new ResizeObserver(syncRail)
    observer.observe(navEl.value)
  }
  document.addEventListener('pointerdown', onOutside)
  mobile = window.matchMedia?.('(max-width: 880px), (max-width: 1024px) and (max-height: 500px)')
  mobile?.addEventListener?.('change', close)
})
onUnmounted(() => {
  stopGlide()
  classes?.disconnect()
  preference?.removeEventListener?.('change', syncMotion)
  observer?.disconnect()
  window.removeEventListener('resize', syncRail)
  document.removeEventListener('pointerdown', onOutside)
  mobile?.removeEventListener?.('change', close)
})
</script>

<style scoped>
.site-header {
  position: fixed;
  inset: 0 0 auto;
  z-index: var(--z-header);
  background: linear-gradient(105deg, #08141df7, #13232cf7 64%, #09151df7);
  border-bottom: 1px solid #3c505a;
  color: #deedf3;
  --exp-ink: #e7f2f8;
  --exp-muted: #b2c5cf;
  --exp-accent: #acd6e5;
  --exp-surface: #253844;
  font-family: var(--exp-sans);
}
.site-header__bar {
  width: min(calc(100% - 2 * var(--exp-gutter)), var(--exp-width));
  margin-inline: auto;
  height: var(--header-h);
  padding-top: env(safe-area-inset-top, 0px);
  box-sizing: border-box;
  display: grid;
  grid-template: 'brand nav actions' 1fr / 1fr auto auto;
  align-items: center;
  gap: clamp(0.7rem, 3vw, 3.5rem);
  position: relative;
}
.site-header__logo {
  grid-area: brand;
  display: inline-flex;
  align-items: center;
  gap: 0.55rem;
  width: fit-content;
  color: var(--exp-ink);
  text-decoration: none;
}
.site-header__mark {
  width: 29px;
  height: 28px;
  color: var(--exp-accent);
}
.site-header__wordmark {
  font: 580 clamp(1.05rem, 1.5vw, 1.25rem)/1 var(--exp-sans);
  letter-spacing: -0.045em;
}
.site-header__wordmark b {
  font-weight: 730;
}
.site-header__nav {
  position: relative;
  grid-area: nav;
  display: flex;
  align-items: center;
  gap: clamp(0.8rem, 2.05vw, 2.5rem);
}
.site-header__link {
  position: relative;
  color: var(--exp-muted);
  text-decoration: none;
  padding: 0.7rem 0.2rem;
  font-size: 0.9rem;
  font-weight: 540;
}
.site-header__link--active,
.site-header__link:hover {
  color: var(--exp-ink);
}
.site-header__link--active::after {
  content: '';
  position: absolute;
  inset: auto 0.2rem 0.3rem;
  height: 1px;
  --ice: #96eaff;
  --steel: #abc8ff;
  --warm: #ffc587;
  --calm: #bccbd2;
  color: var(--ice);
  background: currentColor;
}
.site-header__rail {
  display: none;
  position: absolute;
  left: 0;
  bottom: 0.3rem;
  width: var(--rail-w);
  transform: translateX(var(--rail-x));
  height: 2px;
  background: linear-gradient(90deg, transparent, #c0e7f3 30%, #73adbf);
  pointer-events: none;
}
[data-theme='light'] .site-header__rail {
  --ice: #006585;
  --steel: #304e92;
  --warm: #9b450d;
  --calm: #445561;
}
.site-header__rail[data-tone='warm'] { color: var(--warm); }
.site-header__rail[data-tone='steel'] { color: var(--steel); }
.site-header__rail[data-tone='calm'] { color: var(--calm); }
@media (min-width: 881px) and (min-height: 501px), (min-width: 1025px) {
  .site-header__rail[data-ready='true'] { display: block; }
  .site-header__nav:has(.site-header__rail[data-ready='true']) .site-header__link--active::after {
    opacity: 0;
  }
}
@media (prefers-reduced-motion: no-preference) {
  body:not(.reduce-motion) .site-header__rail {
    transition: transform 310ms cubic-bezier(.22,1.18,.32,1), width 260ms cubic-bezier(.22,1.08,.32,1);
  }
  body:not(.reduce-motion) .site-header__rail[data-gliding]::after {
    content: '';
    position: absolute;
    inset: 0;
    background: linear-gradient(to right, transparent, currentColor 75%, white);
    transform-origin: right;
    box-shadow: 0 0 7px currentColor;
    animation: rail-flare 320ms ease-out both;
  }
  body:not(.reduce-motion) .site-header__rail[data-gliding='backward']::after {
    transform-origin: left;
    background: linear-gradient(to left, transparent, currentColor 75%, white);
  }
}
@keyframes rail-flare {
  from { transform: scaleX(1); opacity: 0; }
  32% { transform: scaleX(1.65); opacity: 1; }
  to { transform: scaleX(1); opacity: 0; }
}
.site-header__actions {
  grid-area: actions;
  display: flex;
  justify-self: end;
  gap: 0.2rem;
}
.site-header__actions button {
  display: grid;
  place-items: center;
  width: 44px;
  height: 44px;
  color: var(--exp-ink);
  background: transparent;
  border: none;
  border-radius: 50%;
  cursor: pointer;
}
.site-header__actions button:hover {
  background: var(--exp-surface);
}
.site-header__actions .site-header__menu-btn {
  display: none;
}
.site-header :is(button, a):focus-visible {
  outline: 2px solid var(--exp-accent);
  outline-offset: 2px;
}
.site-header::after {
  content: '';
  position: absolute;
  pointer-events: none;
  bottom: -1px;
  left: 0;
  width: 100%;
  height: 1px;
  background: linear-gradient(90deg, transparent 5%, #b4dff35c 29%, transparent 69%);
}
[data-theme='light'] .site-header {
  background: linear-gradient(110deg, #eaf1f4fa, #dce6ebf7);
  border-bottom-color: #b3c3cb;
  --exp-ink: #142a37;
  --exp-muted: #375565;
  --exp-accent: #276476;
  --exp-surface: #ccdde4;
}
/* 手机和平板的导航停在拇指可及的下沿。它仍是展开式导航，不锁住键盘焦点。 */
@media (max-width: 880px), (max-width: 1024px) and (max-height: 500px) {
  :global(html:has(.site-header__nav--open)) {
    overflow: hidden;
  }
  .site-header {
    --nav-panel: #0b1928;
    --nav-line: #294254;
    --nav-active: #ffbc69;
    --exp-ink: #eaf7ff;
    --exp-accent: #77edff;
    --exp-surface: #143246;
    background: #060f1afa;
    border-bottom-color: var(--nav-line);
  }
  [data-theme='light'] .site-header {
    --nav-panel: #eef6fa;
    --nav-line: #b8cfd9;
    --nav-active: #9a5100;
  }
  .site-header__bar {
    grid-template: 'brand actions' 1fr / 1fr auto;
    padding-inline: env(safe-area-inset-left, 0px) env(safe-area-inset-right, 0px);
  }
  .site-header__logo {
    min-height: 44px;
  }
  .site-header__actions .site-header__menu-btn {
    display: grid;
    border: 1px solid var(--nav-line);
    border-radius: 12px;
  }
  .site-header__menu-btn[aria-expanded='true'] {
    color: var(--exp-accent);
    background: var(--exp-surface);
  }
  .site-header__scrim {
    position: fixed;
    inset: var(--header-h) 0 0;
    background: rgb(2 8 16 / 64%);
    touch-action: none;
  }
  .site-header__nav {
    display: none;
  }
  .site-header__nav--open {
    position: fixed;
    inset: auto 0 0;
    width: min(100%, 34rem);
    margin-inline: auto;
    max-height: calc(100vh - var(--header-h) - 8px);
    max-height: calc(100dvh - var(--header-h) - 8px);
    overflow-y: auto;
    overscroll-behavior: contain;
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 6px 8px;
    padding: 16px max(16px, env(safe-area-inset-right)) max(16px, env(safe-area-inset-bottom))
      max(16px, env(safe-area-inset-left));
    background: var(--nav-panel);
    border: 1px solid var(--nav-line);
    border-bottom: 0;
    border-radius: 20px 20px 0 0;
    box-shadow: 0 -12px 40px rgb(0 0 0 / 24%);
  }
  .site-header__link,
  .site-header__dismiss {
    min-height: 56px;
    padding: 0.75rem;
    display: flex;
    align-items: center;
    gap: 0.75rem;
    color: var(--exp-ink);
    border: 0;
    border-radius: 10px;
    background: transparent;
    font: 560 1rem/1.4 var(--exp-sans);
    cursor: pointer;
  }
  .site-header__icon {
    width: 20px;
    height: 20px;
    flex: none;
    fill: none;
    stroke: var(--exp-muted);
    stroke-width: 1.7;
    stroke-linejoin: round;
    stroke-linecap: round;
  }
  .site-header__link--active,
  .site-header__link:active,
  .site-header__dismiss:active {
    color: var(--exp-accent);
    background: var(--exp-surface);
  }
  .site-header__link--active .site-header__icon {
    stroke: currentColor;
  }
  .site-header__link--active::after {
    inset: 50% 12px auto auto;
    margin-top: -3px;
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: var(--nav-active);
  }
  .site-header__dismiss {
    justify-content: center;
    gap: 0.45rem;
    border: 1px solid var(--nav-line);
    color: var(--exp-muted);
  }
}

@media (min-width: 560px) and (max-width: 1024px) and (max-height: 500px) {
  .site-header__nav--open {
    width: min(100%, 45rem);
    grid-template-columns: repeat(4, minmax(0, 1fr));
  }
}

@media (prefers-reduced-motion: no-preference) {
  .site-header .site-header__nav--open {
    animation: nav-arrive 180ms ease-out;
  }
}
@keyframes nav-arrive {
  from { transform: translateY(16px); opacity: 0.86; }
  to { transform: translateY(0); opacity: 1; }
}
</style>
