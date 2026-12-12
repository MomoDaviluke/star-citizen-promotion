<template>
  <div class="calendar-page">
    <RouteScene
      heading-id="calendar-title"
      title="活动日历"
      eyebrow="飞行计划"
      code="FLIGHT SCHEDULE"
      tone="steel"
      summary="按月查看舰队日程，打开活动详情了解集合时间、地点和报名情况。"
      image="/images/voyage/port-wide.webp"
      mobile-image="/images/voyage/port-mobile.webp"
    />
    <section class="explore-sheet" aria-labelledby="month-title">
      <div class="sheet-wrap">
        <div class="calendar-controls">
          <h2 id="month-title" class="current-date" aria-live="polite">{{ formattedDate }}</h2>
          <div class="nav-group sheet-tools" role="group" aria-label="切换月份">
            <button type="button" @click="goPrev">
              <span aria-hidden="true">←</span>
              上一月
            </button>
            <button type="button" @click="goToday">今天</button>
            <button type="button" @click="goNext">
              下一月
              <span aria-hidden="true">→</span>
            </button>
          </div>
          <div class="view-group sheet-tools" role="group" aria-label="日历视图">
            <button
              v-for="mode in viewModes"
              :key="mode.value"
              type="button"
              :aria-pressed="viewMode === mode.value"
              @click="setViewMode(mode.value)"
            >
              {{ mode.label }}
            </button>
            <button
              v-if="isAdmin"
              type="button"
              @click="openCreateDialog"
            >
              + 创建任务
            </button>
          </div>
        </div>
        <div v-if="loading" class="state-sheet" role="status">正在读取活动日程…</div>
        <div v-else-if="error" class="state-sheet" role="alert">
          <p>{{ error }}</p>
          <button type="button" class="sheet-button" @click="loadData">重试</button>
        </div>
        <template v-else>
          <div v-if="viewMode === 'month'" class="month-view">
            <div class="month-header">
              <div v-for="day in weekDays" :key="day" class="week-day">{{ day }}</div>
            </div>
            <div class="month-grid">
              <div
                v-for="day in calendarDays"
                :key="day.date.toDateString()"
                class="day-cell"
                :class="{
                  'other-month': !day.isCurrentMonth,
                  'has-events': day.events.length,
                  'is-today': day.isToday
                }"
              >
                <span class="day-number" :aria-current="day.isToday ? 'date' : undefined">
                  {{ day.date.getDate() }}
                </span>
                <button
                  v-for="event in day.events"
                  :key="event.id"
                  type="button"
                  class="event-dot"
                  :class="'event-' + (event.status || 'upcoming')"
                  :title="event.title"
                  :aria-label="formatTime(event.startTime) + ' ' + event.title"
                  @click="selectEvent(event)"
                >
                  <span>{{ event.title }}</span>
                  <time :datetime="event.startTime">
                    {{ formatTime(event.startTime).split(' ')[1] }}
                  </time>
                </button>
              </div>
            </div>
          </div>
          <div v-else class="list-view">
            <h3>任务列表</h3>
            <article v-for="event in filteredEvents" :key="event.id" class="event-profile">
              <div class="event-time">
                <time :datetime="event.startTime">{{ formatTime(event.startTime) }}</time>
                <span :class="'event-' + getStatusVariant(event.status)">
                  {{ getStatusText(event.status) }}
                </span>
              </div>
              <div class="event-summary">
                <h4>
                  <button type="button" @click="selectEvent(event)">
                    {{ event.title.toUpperCase() }}
                    <span aria-hidden="true">↗</span>
                  </button>
                </h4>
                <p>{{ event.description }}</p>
                <div class="event-meta-row">
                  <span>{{ event.location || '未指定' }}</span>
                  <span>
                    {{ event.participantCount ?? event.participants?.length ?? 0 }} 人参与
                  </span>
                </div>
              </div>
              <div class="event-actions">
                <span v-if="signupClosed(event)" class="signup-closed" role="status">报名已截止</span>
                <button
                  type="button"
                  class="sheet-button"
                  v-else-if="!isParticipating(event)"
                  @click="joinEvent(event.id)"
                >
                  报名参加
                </button>
                <button type="button" class="sheet-button" v-else @click="leaveEvent(event.id)">
                  取消报名
                </button>
              </div>
            </article>
          </div>
          <p v-if="!filteredEvents.length" class="calendar-note" role="status">
            本月暂无活动任务，可以切换月份查看其他日程。
          </p>
          <p v-else-if="viewMode === 'month'" class="calendar-note">
            本月 {{ filteredEvents.length }} 项活动。选择日历上的活动查看详情，或切换到列表浏览。
          </p>
        </template>
      </div>
    </section>
    <!-- 添加/编辑弹窗 -->
    <BaseModal v-model="showAddDialog" :title="editingEvent ? '编辑任务' : '创建任务'" size="lg">
      <form @submit.prevent="saveEvent" class="event-form">
        <p v-if="error" role="alert">{{ error }}</p>
        <div class="form-group">
          <label class="form-label font-data" for="event-title">任务标题 *</label>
          <input
            id="event-title"
            v-model="eventForm.title"
            type="text"
            required
            class="form-input"
          />
        </div>

        <div class="form-group">
          <label class="form-label font-data" for="event-description">任务描述</label>
          <textarea
            id="event-description"
            v-model="eventForm.description"
            rows="3"
            class="form-input"
          ></textarea>
        </div>

        <div class="form-row">
          <div class="form-group">
            <label class="form-label font-data" for="event-startTime">开始时间 *</label>
            <input
              id="event-startTime"
              v-model="eventForm.startTime"
              type="datetime-local"
              required
              class="form-input"
            />
          </div>
          <div class="form-group">
            <label class="form-label font-data" for="event-endTime">结束时间</label>
            <input
              id="event-endTime"
              v-model="eventForm.endTime"
              type="datetime-local"
              class="form-input"
            />
          </div>
        </div>

        <div class="form-group">
          <label class="form-label font-data" for="event-location">任务地点</label>
          <input id="event-location" v-model="eventForm.location" type="text" class="form-input" />
        </div>

        <div class="form-actions">
          <TechButton type="button" variant="outline" @click="showAddDialog = false">
            取消
          </TechButton>
          <TechButton type="submit" variant="primary">
            {{ editingEvent ? '更新' : '创建' }}
          </TechButton>
        </div>
      </form>
    </BaseModal>

    <!-- 详情弹窗 -->
    <BaseModal v-model="showDetailDialog" :title="selectedEvent?.title || '任务详情'" size="lg">
      <div v-if="selectedEvent" class="event-detail">
        <div class="detail-header">
          <StatusIndicator
            :type="getStatusType(selectedEvent.status)"
            :label="getStatusText(selectedEvent.status).toUpperCase()"
            size="small"
          />
          <span class="detail-time font-data">{{ formatDateTime(selectedEvent.startTime) }}</span>
        </div>

        <div class="detail-body">
          <p class="detail-description">{{ selectedEvent.description }}</p>

          <div class="detail-info">
            <div class="info-item">
              <span class="info-label font-data">LOCATION</span>
              <span class="info-value">{{ selectedEvent.location || '未指定' }}</span>
            </div>
            <div class="info-item">
              <span class="info-label font-data">PARTICIPANTS</span>
              <span class="info-value font-data">
                {{ selectedEvent.participantCount ?? selectedEvent.participants?.length ?? 0 }}
              </span>
            </div>
          </div>
        </div>

        <div class="detail-actions">
          <span v-if="signupClosed(selectedEvent)" class="signup-closed" role="status">报名已截止</span>
          <TechButton
            v-else-if="!isParticipating(selectedEvent)"
            variant="primary"
            @click="joinEvent(selectedEvent.id)"
          >
            报名参加
          </TechButton>
          <TechButton v-else variant="outline" @click="leaveEvent(selectedEvent.id)">
            取消报名
          </TechButton>
          <TechButton v-if="isAdmin" variant="outline" @click="editEvent(selectedEvent)">
            编辑
          </TechButton>
          <TechButton
            v-if="isAdmin"
            variant="outline"
            class="danger"
            @click="deleteEvent(selectedEvent.id)"
          >
            删除
          </TechButton>
        </div>
      </div>
    </BaseModal>

    <!-- 删除确认弹窗 -->
    <BaseModal v-model="showDeleteConfirm" title="确认删除">
      <div class="confirm-dialog">
        <div class="confirm-dialog__icon" aria-hidden="true">
          <svg
            width="48"
            height="48"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="1.5"
            stroke-linecap="round"
          >
            <path d="M12 9v4M12 17h.01" />
            <path
              d="M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z"
            />
          </svg>
        </div>
        <p class="confirm-dialog__text">确定删除此任务？此操作不可撤销。</p>
        <div class="confirm-dialog__actions">
          <button class="btn btn--ghost" @click="showDeleteConfirm = false">取消</button>
          <button class="btn btn--danger" @click="confirmDelete">确认删除</button>
        </div>
      </div>
    </BaseModal>
  </div>
</template>

<script setup>
/**
 * 活动日历视图组件 - Stellar Nexus 星渊枢纽风格
 * @description 展示战队活动日历，采用Stellar Nexus视觉系统
 * @version 3.0
 */

import { ref, computed, watch } from 'vue'
import { useCalendarStore } from '@/stores/calendar'
import { useAuthStore } from '@/stores/auth'
import { createLogger } from '../utils/logger.js'
import '@/styles/exploration.css'
import StatusIndicator from '@/components/ui/StatusIndicator.vue'
import RouteScene from '@/components/common/RouteScene.vue'
import TechButton from '@/components/ui/TechButton.vue'
import BaseModal from '@/components/common/BaseModal.vue'

const logger = createLogger('Calendar')
const calendarStore = useCalendarStore()
const authStore = useAuthStore()

// 弹窗状态
const showAddDialog = ref(false)
const showDetailDialog = ref(false)
const showDeleteConfirm = ref(false)
const pendingDeleteId = ref(null)
const editingEvent = ref(null)
const detail = ref(null)
const closedSignups = ref(new Set())

function signupClosed(event) {
  return closedSignups.value.has(event.id) ||
    (event.status && !['upcoming', 'ongoing'].includes(event.status)) ||
    (event.endTime && Date.parse(event.endTime) <= Date.now())
}
const selectedEvent = computed(
  () => calendarStore.events.find(event => event.id === detail.value?.id) ?? detail.value
)
watch(showAddDialog, open => {
  if (!open) resetForm()
})
watch(showDeleteConfirm, open => {
  if (!open) pendingDeleteId.value = null
})

// 表单数据
const eventForm = ref({
  title: '',
  description: '',
  startTime: '',
  endTime: '',
  location: ''
})

// 视图模式
const viewMode = computed(() => calendarStore.viewMode)
const viewModes = [
  { label: '月历', value: 'month' },
  { label: '列表', value: 'list' }
]

// 星期标题
const weekDays = ['日', '一', '二', '三', '四', '五', '六']

// 计算属性
const loading = computed(() => calendarStore.loading)
const error = computed(() => calendarStore.error)
const filteredEvents = computed(() =>
  calendarStore.filteredEvents.filter(event => {
    const date = new Date(event.startTime)
    const month = calendarStore.currentDate
    return date.getFullYear() === month.getFullYear() && date.getMonth() === month.getMonth()
  })
)
const isAdmin = computed(() => authStore.isAdmin)

const formattedDate = computed(() => {
  const date = calendarStore.currentDate
  return `${date.getFullYear()}年${date.getMonth() + 1}月`
})

const calendarDays = computed(() => {
  const date = calendarStore.currentDate
  const year = date.getFullYear()
  const month = date.getMonth()

  const firstDay = new Date(year, month, 1).getDay()
  const daysInMonth = new Date(year, month + 1, 0).getDate()
  const daysInPrevMonth = new Date(year, month, 0).getDate()

  const days = []

  // 上月补充
  for (let i = firstDay - 1; i >= 0; i--) {
    const d = new Date(year, month - 1, daysInPrevMonth - i)
    days.push({
      date: d,
      isCurrentMonth: false,
      isToday: isSameDay(d, new Date()),
      events: getEventsForDate(d)
    })
  }

  // 当月
  for (let i = 1; i <= daysInMonth; i++) {
    const d = new Date(year, month, i)
    days.push({
      date: d,
      isCurrentMonth: true,
      isToday: isSameDay(d, new Date()),
      events: getEventsForDate(d)
    })
  }

  // 下月补充
  const remaining = 42 - days.length
  for (let i = 1; i <= remaining; i++) {
    const d = new Date(year, month + 1, i)
    days.push({
      date: d,
      isCurrentMonth: false,
      isToday: isSameDay(d, new Date()),
      events: getEventsForDate(d)
    })
  }

  return days
})

/**
 * 判断是否为同一天
 * @param {Date} d1 - 日期1
 * @param {Date} d2 - 日期2
 * @returns {boolean}
 */
function isSameDay(d1, d2) {
  return (
    d1.getFullYear() === d2.getFullYear() &&
    d1.getMonth() === d2.getMonth() &&
    d1.getDate() === d2.getDate()
  )
}

/**
 * 获取指定日期的活动
 * @param {Date} date - 日期
 * @returns {Array} 活动列表
 */
function getEventsForDate(date) {
  const dateStr = date.toDateString()
  return calendarStore.eventsByDate[dateStr] || []
}

/**
 * 加载活动数据
 * @description 调用 store 获取活动列表，错误由 store 内部捕获并设置到 error 状态
 *              此处仅做静默兜底，防止异步错误冒泡到 ErrorBoundary 组件
 */
async function loadData() {
  try {
    const days = calendarDays.value
    const end = new Date(days[days.length - 1].date)
    end.setHours(23, 59, 59, 0)
    const refreshed = await calendarStore.fetchEvents({
      startDate: days[0].date.toISOString(),
      endDate: end.toISOString()
    })
    if (Array.isArray(refreshed)) closedSignups.value.clear()
  } catch {
    // store 已将错误信息写入 calendarStore.error，页面模板自动展示错误状态
    // 此处不重新抛出，避免触发上层 ErrorBoundary 导致整页白屏
  }
}

/**
 * 设置视图模式
 * @param {string} mode - 视图模式
 */
function setViewMode(mode) {
  calendarStore.setViewMode(mode)
}

/**
 * 跳转到今天
 */
function goToday() {
  calendarStore.goToday()
}

/**
 * 跳转到下一页
 */
function goNext() {
  calendarStore.goNext()
}

/**
 * 跳转到上一页
 */
function goPrev() {
  calendarStore.goPrev()
}

/**
 * 选择活动
 * @param {Object} event - 活动对象
 */
function selectEvent(event) {
  detail.value = event
  showDetailDialog.value = true
}

/**
 * 编辑活动
 * @param {Object} event - 活动对象
 */
function editEvent(event) {
  editingEvent.value = event.id
  eventForm.value = {
    title: event.title,
    description: event.description || '',
    startTime: formatDateTimeLocal(event.startTime),
    endTime: formatDateTimeLocal(event.endTime),
    location: event.location || ''
  }
  showDetailDialog.value = false
  showAddDialog.value = true
}

/**
 * 重置表单
 */
function openCreateDialog() {
  resetForm()
  showAddDialog.value = true
}

function resetForm() {
  editingEvent.value = null
  eventForm.value = {
    title: '',
    description: '',
    startTime: '',
    endTime: '',
    location: ''
  }
}

/**
 * 保存活动
 */
async function saveEvent() {
  try {
    const formData = {
      ...eventForm.value,
      startTime: new Date(eventForm.value.startTime).toISOString(),
      endTime: eventForm.value.endTime ? new Date(eventForm.value.endTime).toISOString() : null
    }

    if (editingEvent.value) {
      await calendarStore.updateEvent(editingEvent.value, formData)
    } else {
      await calendarStore.createEvent(formData)
    }
    showAddDialog.value = false
    resetForm()
  } catch (err) {
    logger.error('保存失败:', err)
  }
}

/**
 * 报名参加活动
 * @param {string} eventId - 活动ID
 */
async function joinEvent(eventId) {
  const event = calendarStore.events.find(item => item.id === eventId) ||
    (detail.value?.id === eventId ? detail.value : null)
  if (event && signupClosed(event)) return
  try {
    const updated = await calendarStore.joinEvent(eventId)
    if (detail.value?.id === eventId && updated) detail.value = updated
  } catch (err) {
    if (err?.status === 409) {
      closedSignups.value.add(eventId)
      calendarStore.clearError?.()
      return
    }
    logger.error('报名失败:', err)
  }
}

/**
 * 取消报名
 * @param {string} eventId - 活动ID
 */
async function leaveEvent(eventId) {
  try {
    const updated = await calendarStore.leaveEvent(eventId)
    if (detail.value?.id === eventId && updated) detail.value = updated
  } catch (err) {
    logger.error('取消报名失败:', err)
  }
}

/**
 * 删除活动
 * @param {string} eventId - 活动ID
 */
async function deleteEvent(eventId) {
  pendingDeleteId.value = eventId
  showDeleteConfirm.value = true
}

async function confirmDelete() {
  if (!pendingDeleteId.value) return
  try {
    await calendarStore.deleteEvent(pendingDeleteId.value)
    showDetailDialog.value = false
    showDeleteConfirm.value = false
    pendingDeleteId.value = null
  } catch (err) {
    logger.error('删除失败:', err)
  }
}

/**
 * 检查是否已报名
 * @param {Object} event - 活动对象
 * @returns {boolean}
 */
function isParticipating(event) {
  const userId = authStore.user?.id
  return userId && (event.joined ?? event.participants?.includes(userId))
}

/**
 * 获取状态变体
 * @param {string} status - 状态
 * @returns {string}
 */
function getStatusVariant(status) {
  const map = {
    upcoming: 'primary',
    ongoing: 'success',
    completed: 'default',
    cancelled: 'danger'
  }
  return map[status] || 'default'
}

/**
 * 获取状态文本
 * @param {string} status - 状态
 * @returns {string}
 */
function getStatusText(status) {
  const map = {
    upcoming: '即将开始',
    ongoing: '进行中',
    completed: '已结束',
    cancelled: '已取消'
  }
  return map[status] || '未知'
}

/**
 * 获取状态类型
 * @param {string} status - 状态
 * @returns {string}
 */
function getStatusType(status) {
  const map = {
    upcoming: 'warning',
    ongoing: 'online',
    completed: 'offline',
    cancelled: 'danger'
  }
  return map[status] || 'offline'
}

/**
 * 格式化时间
 * @param {string} isoString - ISO时间字符串
 * @returns {string}
 */
function formatTime(isoString) {
  const date = new Date(isoString)
  return `${date.getMonth() + 1}/${date.getDate()} ${date.getHours()}:${String(date.getMinutes()).padStart(2, '0')}`
}

/**
 * 格式化日期时间
 * @param {string} isoString - ISO时间字符串
 * @returns {string}
 */
function formatDateTime(isoString) {
  const date = new Date(isoString)
  return `${date.getFullYear()}年${date.getMonth() + 1}月${date.getDate()}日 ${date.getHours()}:${String(date.getMinutes()).padStart(2, '0')}`
}

/**
 * 格式化为本地日期时间
 * @param {string} isoString - ISO时间字符串
 * @returns {string}
 */
function formatDateTimeLocal(isoString) {
  if (!isoString) return ''
  const date = new Date(isoString)
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}T${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`
}

// 生命周期
watch([formattedDate, () => authStore.user?.id], loadData, { immediate: true })
</script>

<style scoped>
.calendar-controls {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 1rem 1.5rem;
  margin-bottom: 1.5rem;
}
.calendar-controls h2 {
  font-size: clamp(1.5rem, 2.35vw, 2.3rem);
  font-variant-numeric: tabular-nums;
}
.view-group {
  margin-left: auto;
}
.calendar-controls .sheet-tools {
  gap: 0;
}
.calendar-controls .sheet-tools button {
  gap: 0.55rem;
}
.calendar-controls .sheet-tools button + button {
  margin-left: -1px;
}
.calendar-controls .sheet-tools button:focus-visible {
  z-index: 1;
}
.state-sheet {
  display: grid;
  justify-items: center;
  gap: 1rem;
  padding: clamp(2rem, 7vw, 7rem) 1.5rem;
  background: white;
  text-align: center;
  overflow-wrap: anywhere;
}
.month-grid,
.month-header {
  display: grid;
  grid-template-columns: repeat(7, minmax(0, 1fr));
}
.month-header {
  background: #284b6e;
  color: #f0faff;
  padding-block: 0.68rem;
}
.week-day {
  text-align: center;
  font-weight: 600;
  font-size: 0.85rem;
}
.week-day:first-child,
.week-day:last-child {
  color: #ffdb9f;
}
.month-grid {
  background: #c9dce3;
  gap: 1px;
  padding: 1px;
}
.day-cell {
  padding: 0.45rem;
  display: flex;
  flex-direction: column;
  align-items: stretch;
  gap: 0.35rem;
  min-height: clamp(5rem, 7.2vw, 7.2rem);
  background: white;
}
.day-cell.other-month {
  color: #5c7180;
  background: #eff5f7;
}
.is-today {
  box-shadow: inset 0 0 0 2px var(--signal);
}
.day-number {
  display: grid;
  place-items: center;
  width: 1.8rem;
  height: 1.8rem;
  font: 500 0.87rem/1.2 var(--font-mono);
}
.is-today .day-number {
  background: var(--signal);
  color: white;
  border-radius: 50%;
}
.event-dot {
  display: block;
  text-align: left;
  padding: 0.4rem 0.45rem;
  width: 100%;
  min-height: 44px;
  overflow: hidden;
  font-size: 0.77rem;
  font-weight: 560;
  color: #164e79;
  background: #dfedff;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.event-dot time {
  display: none;
}
.event-ongoing,
.event-success {
  background: #d6f7ed;
  color: #126052;
}
.event-completed,
.event-default {
  background: #e8edf3;
  color: #445563;
}
.event-cancelled,
.event-danger {
  background: #ffebea;
  color: #993b32;
}
.event-dot:hover {
  box-shadow: inset 0 0 0 1px currentColor;
}
.calendar-note {
  color: var(--secondary);
  font-size: 0.9rem;
  margin-top: 1rem;
}
.list-view h3 {
  margin: 0 0 1rem;
}
.event-profile {
  display: grid;
  grid-template-columns: 0.48fr minmax(0, 2fr) auto;
  align-items: center;
  padding: 1.4rem;
  background: white;
  gap: 1.4rem;
}
.event-profile + .event-profile {
  border-top: 1px dashed var(--rule);
}
.event-time,
.event-summary {
  overflow-wrap: anywhere;
}
.event-time {
  display: grid;
  gap: 0.4rem;
  justify-items: start;
}
.event-time time {
  font: 600 0.95rem/1.5 var(--font-mono);
}
.event-time span {
  font-size: 0.8rem;
  padding: 0.17rem 0.45rem;
}
.event-time .event-primary {
  color: #17456f;
  background: #e0eefb;
}
.event-summary h4 button {
  text-align: left;
  min-height: 44px;
  font-size: 1.12rem;
  font-weight: 640;
}
.event-summary h4 button:hover {
  color: var(--signal);
  text-decoration: underline;
}
.event-summary p {
  font-size: 0.94rem;
  color: var(--secondary);
}
.event-meta-row {
  display: flex;
  gap: 1rem;
  flex-wrap: wrap;
  color: var(--signal);
  font-size: 0.85rem;
  margin-top: 0.7rem;
}
@media (max-width: 800px) {
  .calendar-controls {
    display: grid;
    grid-template-columns: 1fr auto;
    gap: 0.85rem 0.5rem;
    margin-bottom: 1rem;
  }
  .calendar-controls h2 {
    font-size: 1.45rem;
  }
  .view-group {
    grid-row: 1;
    grid-column: 2;
    justify-content: flex-end;
  }
  .nav-group {
    grid-column: 1/-1;
    grid-row: 2;
  }
  .nav-group button {
    flex: 1;
  }
  .day-cell {
    min-height: 3.8rem;
    padding: 0.3rem 0.2rem;
    align-items: center;
  }
  .event-dot {
    text-align: center;
    padding-inline: 0;
    font-size: 0.68rem;
  }
  .event-dot span {
    display: none;
  }
  .event-dot time {
    display: block;
    font-family: var(--font-mono);
  }
  .event-profile {
    grid-template-columns: minmax(0, 1fr);
    gap: 0.8rem;
  }
  .event-time {
    display: flex;
    justify-content: space-between;
  }
  .event-actions {
    justify-self: start;
  }
}
@media (max-width: 410px) {
  .view-group {
    max-width: 8rem;
  }
  .view-group button:last-child:nth-child(3) {
    margin-top: 0.4rem;
  }
  .event-dot {
    font-size: 0.63rem;
  }
}
/* 详情弹窗 */
.event-detail {
  display: flex;
  flex-direction: column;
  gap: 1.5rem;
}

.detail-header {
  display: flex;
  align-items: center;
  gap: 1rem;
  padding-bottom: 1rem;
  border-bottom: 1px solid var(--color-border-subtle);
}

.detail-time {
  font-size: 0.85rem;
  color: var(--color-text-dim);
  letter-spacing: 0.05em;
}

.detail-body {
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

.detail-description {
  margin: 0;
  color: var(--color-text-label);
  line-height: 1.6;
}

.detail-info {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 1rem;
  padding: 1rem;
  background: var(--color-bg-deep);
  border: 1px solid var(--color-border-subtle);
}

.info-item {
  display: flex;
  flex-direction: column;
  gap: 0.35rem;
}

.info-label {
  font-size: 0.65rem;
  color: var(--color-text-dim);
  letter-spacing: 0.1em;
}

.info-value {
  font-size: 0.9rem;
  color: var(--color-text-heading);
  font-weight: 500;
}

.detail-actions {
  display: flex;
  gap: 0.5rem;
  justify-content: flex-end;
  padding-top: 1rem;
  border-top: 1px solid var(--color-border-subtle);
}

/* 表单样式 */
.event-form {
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

.form-row {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 1rem;
}

.form-group {
  display: flex;
  flex-direction: column;
  gap: 0.35rem;
}

.form-label {
  font-size: 0.7rem;
  color: var(--color-text-dim);
  letter-spacing: 0.1em;
}

.form-input {
  padding: 0.625rem 1rem;
  background: rgba(17, 24, 39, 0.5);
  border: 1px solid var(--color-border-subtle);
  border-radius: 2px;
  color: var(--color-text-heading);
  font-size: 0.9rem;
  transition: all 0.3s ease;
}

.form-input:focus {
  outline: none;
  border-color: var(--color-accent);
  box-shadow:
    0 0 0 2px rgba(124, 58, 237, 0.2),
    0 0 20px rgba(124, 58, 237, 0.08);
}

textarea.form-input {
  resize: vertical;
}

.form-actions {
  display: flex;
  justify-content: flex-end;
  gap: 0.5rem;
  margin-top: 1rem;
  padding-top: 1rem;
  border-top: 1px solid var(--color-border-subtle);
}

@media (max-width: 700px) {
  .form-row,
  .detail-info {
    grid-template-columns: minmax(0, 1fr);
  }
  .detail-header,
  .detail-actions,
  .form-actions,
  .confirm-dialog__actions {
    flex-wrap: wrap;
  }
  .form-input {
    width: 100%;
    min-width: 0;
    font-size: 1rem;
  }
}
/* 删除确认弹窗 */
.confirm-dialog {
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  padding: var(--space-4);
  gap: var(--space-4);
}

.confirm-dialog__icon {
  color: var(--color-status-warning);
}

.confirm-dialog__text {
  font-size: var(--text-md);
  color: var(--color-text-body);
  line-height: 1.6;
}

.confirm-dialog__actions {
  display: flex;
  gap: var(--space-3);
}

.confirm-dialog .btn {
  padding: var(--space-2) var(--space-5);
  border-radius: var(--radius-md);
  font-size: var(--text-sm);
  cursor: pointer;
  transition: all var(--motion-duration-normal) var(--motion-ease-smooth);
}

.confirm-dialog .btn--ghost {
  background: transparent;
  border: 1px solid var(--color-border-hover);
  color: var(--color-text-heading);
}

.confirm-dialog .btn--ghost:hover {
  border-color: var(--color-accent);
}

.confirm-dialog .btn--danger {
  background: var(--color-status-danger);
  border: 1px solid var(--color-status-danger);
  color: #fff;
}

.confirm-dialog .btn--danger:hover {
  opacity: 0.85;
}
</style>
