import type * as Api from '@/types/api'
import { createLogger } from '../utils/logger.js'
import { ref, watch, onMounted } from 'vue'
import { dataService } from '@/services'

export function useApplicationsAdmin() {
  const logger = createLogger('ApplicationsAdmin')

  const applications = ref<Api.Applications['data']>([])
  const statusFilter = ref<Api.Review['status'] | ''>('')
  const searchQuery = ref('')
  const selectedApplication = ref<Api.Application['data'] | null>(null)
  const pagination = ref({
    total: 0,
    limit: 20,
    offset: 0,
    hasMore: false
  })

  const loadError = ref(false)
  const reviewError = ref(false)
  const failedOffset = ref(0)
  const loading = ref(false)
  let requestId = 0

  watch([statusFilter, searchQuery], ([, search], [, previous], onCleanup) => {
    // 输入防抖等待期间，上一轮请求也不能覆盖新筛选。
    requestId++
    loading.value = true
    loadError.value = false
    const timer = setTimeout(() => loadApplications(), search === previous ? 0 : 250)
    onCleanup(() => clearTimeout(timer))
  })

  async function loadApplications(offset = 0) {
    const id = ++requestId
    const { limit } = pagination.value
    loading.value = true
    loadError.value = false
    try {
      const response = await dataService.getApplications({
        limit, page: Math.floor(offset / limit) + 1,
        ...(statusFilter.value && { status: statusFilter.value }),
        ...(searchQuery.value.trim() && { search: searchQuery.value.trim() })
      })
      if (id !== requestId) return
      applications.value = response.data
      if (response.pagination) pagination.value = { ...pagination.value, ...response.pagination }
    } catch (error) {
      if (id !== requestId) return
      failedOffset.value = offset
      loadError.value = true
      logger.error('加载申请列表失败:', error)
    } finally {
      if (id === requestId) loading.value = false
    }
  }

  async function updateStatus(id: string, status: Api.Review['status']) {
    reviewError.value = false
    try {
      const response = await dataService.updateApplicationStatus(id, status)
      if (!response.success) throw new Error('审核失败')
      const index = applications.value.findIndex(app => app.id === id)
      if (index > -1) applications.value[index] = response.data
      if (selectedApplication.value?.id === id) selectedApplication.value = response.data
      if (statusFilter.value) {
        const { offset, limit } = pagination.value
        await loadApplications(applications.value.length === 1 ? Math.max(0, offset - limit) : offset)
      }
    } catch (error) {
      reviewError.value = true
      logger.error('更新状态失败:', error)
    }
  }

  function loadPage(offset: number) {
    loadApplications(offset)
  }

  function viewApplication(app: Api.Application['data']) {
    selectedApplication.value = app
  }

  function closeModal() {
    selectedApplication.value = null
  }

  function formatDate(dateStr: string) {
    if (!dateStr) return ''
    return new Date(dateStr).toLocaleString('zh-CN', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    })
  }

  function truncate(text: string, length: number) {
    if (!text) return ''
    return text.length > length ? text.slice(0, length) + '...' : text
  }

  onMounted(() => {
    loadApplications()
  })
  return {
    applications, statusFilter, searchQuery, selectedApplication, pagination, loadError,
    reviewError, failedOffset, loading, loadApplications, updateStatus, loadPage, viewApplication,
    closeModal, formatDate, truncate
  }
}
