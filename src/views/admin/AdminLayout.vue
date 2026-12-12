<!--
  @file 管理后台布局组件
  @description 提供管理后台的整体布局结构
  @module views/admin/AdminLayout
-->

<template>
  <div class="admin-layout admin-surface">
    <!-- 移动端遮罩层 -->
    <Transition name="overlay-fade">
      <div
        v-if="sidebarOpen"
        class="sidebar-overlay"
        @click="closeSidebar"
        aria-hidden="true"
      ></div>
    </Transition>

    <aside
      id="admin-sidebar"
      ref="sidebar"
      class="admin-sidebar"
      :class="{ 'is-open': sidebarOpen }"
      :role="sidebarOpen ? 'dialog' : undefined"
      :aria-modal="sidebarOpen || undefined"
      aria-label="后台导航"
      @keydown.tab="keepFocusInSidebar"
    >
      <div class="sidebar-header">
        <AdminIcon name="console" class="sidebar-icon" />
        <span class="sidebar-title">管理后台</span>
        <button ref="closeButton" type="button" class="sidebar-close" aria-label="关闭后台导航" @click="closeSidebar">
          <AdminIcon name="close" />
        </button>
      </div>

      <nav aria-label="管理后台" class="sidebar-nav" @click="handleNavClick">
        <RouterLink
          v-for="item in menuItems"
          :key="item.to"
          :to="item.to"
          class="nav-item"
        >
          <AdminIcon class="nav-icon" :name="item.icon" />
          <span class="nav-label">{{ item.label }}</span>
        </RouterLink>
      </nav>

      <div class="sidebar-footer">
        <RouterLink to="/" class="back-link" @click="closeSidebar">
          <AdminIcon name="back" />
          <span>返回前台</span>
        </RouterLink>
      </div>
    </aside>

    <div class="admin-main" :inert="sidebarOpen">
      <header class="admin-header">
        <div class="header-left">
          <button
            ref="toggleButton"
            class="sidebar-toggle"
            aria-controls="admin-sidebar"
            type="button"
            :aria-expanded="sidebarOpen"
            aria-label="切换导航菜单"
            @click="toggleSidebar"
          >
            <span class="sidebar-toggle-bar"></span>
            <span class="sidebar-toggle-bar"></span>
            <span class="sidebar-toggle-bar"></span>
          </button>
          <h1 class="page-title">{{ pageTitle }}</h1>
        </div>
        <div class="header-actions">
          <span class="user-info">
            <span class="user-name">{{ user?.username }}</span>
            <span class="user-role">{{ roleLabel }}</span>
          </span>
          <button class="btn btn-outline" @click="handleLogout">
            退出登录
          </button>
        </div>
      </header>

      <div class="admin-content">
        <router-view />
      </div>
    </div>
  </div>
</template>

<script setup>
/**
 * 管理后台布局组件逻辑
 * @description 提供管理后台的整体布局结构，包括侧边栏导航、顶部栏和用户操作
 * @summary 作为所有管理后台页面的父布局组件，提供统一的导航和用户信息展示
 */

import { ref, computed, watch, nextTick, onUnmounted } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import { authService } from '@/services'
import { useAuthStore } from '@/stores/auth'
import AdminIcon from '@/components/admin/AdminIcon.vue'
import './admin-surface.css'
import { getUserRoleLabel } from '@/utils/labelMaps'

/** 认证状态仓库 */
const authStore = useAuthStore()

/** Vue Router 实例，用于页面导航 */
const router = useRouter()
/** 当前路由对象，用于获取当前路径 */
const route = useRoute()

/** 移动端侧边栏展开状态 */
const sidebarOpen = ref(false)
const sidebar = ref(null)
const closeButton = ref(null)
const toggleButton = ref(null)

/**
 * 侧边栏菜单项配置
 * @description 定义管理后台的导航菜单结构
 * @property {string} label - 菜单项显示名称
 * @property {string} to - 路由路径
 * @property {string} icon - 后台图标名称
 */
const menuItems = [
  { label: '数据概览', to: '/admin/dashboard', icon: 'dashboard' },
  { label: '成员管理', to: '/admin/members', icon: 'members' },
  { label: '项目管理', to: '/admin/projects', icon: 'projects' },
  { label: '申请审核', to: '/admin/applications', icon: 'applications' },
  { label: '飞行员管理', to: '/admin/pilots', icon: 'pilots' },
  { label: '站点设置', to: '/admin/settings', icon: 'settings' },
  { label: '系统监控', to: '/admin/monitor', icon: 'monitor' }
]

/**
 * 当前登录用户信息
 * @description 从认证仓库读取。此前直接调用 authService.getUser()，
 *              该方法并不存在，会在渲染期抛错并让整个后台布局白屏。
 */
const user = computed(() => authStore.user)

const roleLabel = computed(() => getUserRoleLabel(user.value?.role))

/**
 * 当前页面标题计算属性
 * @description 根据当前路由路径匹配对应的菜单项标题
 * @returns {string} 当前页面标题
 */
const pageTitle = computed(() => {
  const item = menuItems.find(m => m.to === route.path)
  return item?.label || '管理后台'
})

/**
 * 切换侧边栏展开状态
 */
function toggleSidebar() {
  if (sidebarOpen.value) return closeSidebar()
  sidebarOpen.value = true
  nextTick(() => closeButton.value?.focus())
}

/**
 * 关闭侧边栏
 */
function closeSidebar() {
  if (!sidebarOpen.value) return
  sidebarOpen.value = false
  nextTick(() => toggleButton.value?.focus({ preventScroll: true }))
}

// 移动抽屉覆盖前台页头和页脚，键盘焦点也应留在抽屉内。
function keepFocusInSidebar(event) {
  if (!sidebarOpen.value) return
  const last = sidebar.value.querySelector('.back-link')
  if (event.shiftKey && event.target === closeButton.value) {
    event.preventDefault()
    last.focus()
  } else if (!event.shiftKey && event.target === last) {
    event.preventDefault()
    closeButton.value.focus()
  }
}

function handleResize() {
  if (window.innerWidth > 860) closeSidebar()
}

/**
 * 处理侧边栏导航点击事件
 * @description 仅当点击 RouterLink 时关闭侧边栏
 * @param {MouseEvent} event - 点击事件
 */
function handleNavClick(event) {
  if (event.target.closest('.nav-item')) {
    closeSidebar()
  }
}

/**
 * 处理用户登出
 * @description 清除认证状态并跳转到首页
 */
function handleLogout() {
  authService.logout()
  router.push('/')
}

// 路由切换时关闭侧边栏（保险机制）
watch(() => route.path, () => {
  closeSidebar()
})

/**
 * ESC 键关闭侧边栏
 * @description 挂载期注册 window 级监听，必须在卸载时摘除：
 *              否则组件销毁后旧闭包仍持有已失效的 sidebarOpen ref，
 *              每次按键都会执行无意义的写操作并泄漏监听（面板反复进出时累积）。
 * @param {KeyboardEvent} e - 键盘事件
 */
function handleKeydown(e) {
  if (e.key === 'Escape' && sidebarOpen.value) {
    closeSidebar()
  }
}

if (typeof window !== 'undefined') {
  window.addEventListener('keydown', handleKeydown)
  window.addEventListener('resize', handleResize)
  onUnmounted(() => {
    window.removeEventListener('keydown', handleKeydown)
    window.removeEventListener('resize', handleResize)
  })
}
</script>

<style scoped>
.admin-layout {
  display: grid;
  grid-template-columns: 240px minmax(0, 1fr);
  min-height: calc(100vh - var(--header-h));
  min-height: calc(100dvh - var(--header-h));
  background: var(--color-bg);
}

.admin-sidebar {
  display: flex;
  flex-direction: column;
  border-right: 1px solid var(--color-border);
  background: var(--exp-surface);
  position: sticky;
  top: var(--header-h);
  height: calc(100vh - var(--header-h));
  height: calc(100dvh - var(--header-h));
  overflow-y: auto;
  overscroll-behavior: contain;
}

.sidebar-header {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  min-height: 5rem;
  padding: 1rem 1.5rem;
  border-bottom: 1px solid var(--color-border);
}

.sidebar-icon {
  color: var(--exp-accent);
}

.sidebar-close {
  display: none;
  margin-left: auto;
  width: 44px;
  height: 44px;
  place-items: center;
  color: var(--exp-ink);
  border: 1px solid var(--exp-line);
  border-radius: var(--radius-md);
}

.sidebar-title {
  font-size: 0.9rem;
  font-weight: 600;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}

.sidebar-nav {
  flex: 1;
  padding: 1rem 0;
}

.nav-item {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  padding: 0.75rem 1.5rem;
  min-height: 44px;
  color: var(--color-text-dim);
  font-size: 0.85rem;
  transition: color var(--duration-fast), background var(--duration-fast);
}

.nav-item:hover {
  background: rgba(95, 169, 255, 0.08);
  color: var(--color-text-body);
}

.nav-item.router-link-exact-active {
  background: rgba(95, 169, 255, 0.12);
  color: var(--color-highlight);
  box-shadow: inset 3px 0 var(--exp-accent);
  font-weight: 600;
}

.nav-icon {
  font-size: 1rem;
}

.sidebar-footer {
  padding: 1rem 1.5rem;
  border-top: 1px solid var(--color-border);
}

.back-link {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  min-height: 44px;
  color: var(--color-text-dim);
  font-size: 0.8rem;
  transition: color var(--duration-fast);
}

.back-link:hover {
  color: var(--color-highlight);
}

.admin-main {
  display: flex;
  flex-direction: column;
  min-width: 0;
}

.admin-header {
  min-height: 5rem;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  padding: 1rem 1.5rem;
  border-bottom: 1px solid var(--color-border);
  background: var(--exp-surface);
}

.header-left {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  min-width: 0;
}

.sidebar-toggle {
  display: none;
  flex-direction: column;
  justify-content: center;
  gap: 5px;
  width: 44px;
  height: 44px;
  padding: 0 10px;
  background: transparent;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-sm, 4px);
  cursor: pointer;
  transition: background var(--duration-fast);
}

.sidebar-toggle:hover {
  background: rgba(95, 169, 255, 0.08);
}

.sidebar-toggle-bar {
  display: block;
  width: 22px;
  height: 2px;
  background: var(--color-text-body);
  border-radius: 1px;
}

.page-title {
  margin: 0;
  font-size: 1.25rem;
  font-weight: 600;
  letter-spacing: 0.04em;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.header-actions {
  display: flex;
  align-items: center;
  gap: 1rem;
}

.user-info {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 0.15rem;
}

.user-name {
  max-width: 22vw;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 0.9rem;
  font-weight: 500;
}

.user-role {
  font-size: 0.7rem;
  color: var(--color-highlight);
  text-transform: uppercase;
  letter-spacing: 0.1em;
}

.btn-outline {
  padding: 0.5rem 1rem;
  min-height: 44px;
  font-size: 0.75rem;
}

.admin-content {
  flex: 1;
  padding: 1.5rem;
  padding-bottom: calc(1.5rem + env(safe-area-inset-bottom, 0px));
  min-width: 0;
}

/* 移动端遮罩层 */
.sidebar-overlay {
  position: fixed;
  inset: 0;
  background: rgba(0, 0, 0, 0.6);
  backdrop-filter: blur(4px);
  z-index: 999;
}

.overlay-fade-enter-active,
.overlay-fade-leave-active {
  transition: opacity var(--motion-duration-fast, 0.2s);
}

.overlay-fade-enter-from,
.overlay-fade-leave-to {
  opacity: 0;
}

@media (max-width: 860px) {
  .admin-layout {
    grid-template-columns: minmax(0, 1fr);
  }

  .sidebar-toggle {
    display: flex;
    flex-shrink: 0;
  }

  .sidebar-close {
    display: grid;
  }

  .sidebar-header,
  .admin-header {
    min-height: calc(44px + 1.5rem + 1px);
    padding: 0.75rem 1rem;
  }

  .admin-sidebar {
    position: fixed;
    left: 0;
    top: 0;
    bottom: 0;
    height: auto;
    visibility: hidden;
    padding-bottom: env(safe-area-inset-bottom, 0px);
    width: min(280px, 80vw);
    padding-top: env(safe-area-inset-top, 0px);
    transform: translateX(-100%);
    transition: transform var(--motion-duration-normal, 0.3s) var(--motion-ease-out, ease-out);
    z-index: 1000;
  }

  .admin-sidebar.is-open {
    visibility: visible;
    transform: translateX(0);
  }

  .header-actions {
    gap: 0.5rem;
  }

  .user-info {
    display: none;
  }

  .admin-content {
    padding: 1rem;
    padding-bottom: calc(1rem + env(safe-area-inset-bottom, 0px));
  }
}

@media (max-width: 480px) {
  .page-title {
    font-size: 1rem;
  }

  .btn-outline {
    padding: 0.5rem 0.75rem;
    font-size: 0.7rem;
  }
}
</style>
