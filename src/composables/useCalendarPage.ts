import { getStatusVariant, getStatusText, getStatusType, formatTime, formatDateTime, formatDateTimeLocal } from '@/utils/calendarFormat'
import type { CalendarEvent } from '@/services/calendarService'
import { ref, computed, watch } from 'vue'
import { useCalendarStore } from '@/stores/calendar'
import { useAuthStore } from '@/stores/auth'
import { createLogger } from '../utils/logger.js'

export function useCalendarPage() {
  const logger = createLogger('Calendar')
  const calendarStore = useCalendarStore()
  const authStore = useAuthStore()

  // 弹窗状态
  const showAddDialog = ref(false)
  const showDetailDialog = ref(false)
  const showDeleteConfirm = ref(false)
  const pendingDeleteId = ref<string | null>(null)
  const editingEvent = ref<string | null>(null)
  const detail = ref<CalendarEvent | null>(null)
  const closedSignups = ref(new Set<string>())

  function signupClosed(event: CalendarEvent) {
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

  function isSameDay(d1: Date, d2: Date) {
    return (
      d1.getFullYear() === d2.getFullYear() &&
      d1.getMonth() === d2.getMonth() &&
      d1.getDate() === d2.getDate()
    )
  }

  function getEventsForDate(date: Date) {
    const dateStr = date.toDateString()
    return calendarStore.eventsByDate[dateStr] || []
  }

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

  function setViewMode(mode: string) {
    calendarStore.setViewMode(mode)
  }

  function goToday() {
    calendarStore.goToday()
  }

  function goNext() {
    calendarStore.goNext()
  }

  function goPrev() {
    calendarStore.goPrev()
  }

  function selectEvent(event: CalendarEvent) {
    detail.value = event
    showDetailDialog.value = true
  }

  function editEvent(event: CalendarEvent) {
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

  async function joinEvent(eventId: string) {
    const event = calendarStore.events.find(item => item.id === eventId) ||
      (detail.value?.id === eventId ? detail.value : null)
    if (event && signupClosed(event)) return
    try {
      const updated = await calendarStore.joinEvent(eventId)
      if (detail.value?.id === eventId && updated) detail.value = updated
    } catch (err) {
      if ((err as {status?: number} | null)?.status === 409) {
        closedSignups.value.add(eventId)
        calendarStore.clearError?.()
        return
      }
      logger.error('报名失败:', err)
    }
  }

  async function leaveEvent(eventId: string) {
    try {
      const updated = await calendarStore.leaveEvent(eventId)
      if (detail.value?.id === eventId && updated) detail.value = updated
    } catch (err) {
      logger.error('取消报名失败:', err)
    }
  }

  async function deleteEvent(eventId: string) {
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

  function isParticipating(event: CalendarEvent) {
    const userId = authStore.user?.id
    return userId && (event.joined ?? event.participants?.includes(userId))
  }

  // 生命周期
  watch([formattedDate, () => authStore.user?.id], loadData, { immediate: true })
  return {
    pendingDeleteId, formatDateTimeLocal, showAddDialog, showDetailDialog, showDeleteConfirm,
    editingEvent, signupClosed, selectedEvent, eventForm, viewMode, viewModes, weekDays, loading,
    error, filteredEvents, isAdmin, formattedDate, calendarDays, loadData, setViewMode, goToday,
    goNext, goPrev, selectEvent, editEvent, openCreateDialog, saveEvent, joinEvent, leaveEvent,
    deleteEvent, confirmDelete, isParticipating, getStatusVariant, getStatusText, getStatusType,
    formatTime, formatDateTime
  }
}
