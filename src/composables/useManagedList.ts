import type * as Api from '@/types/api'
import { onMounted, ref } from 'vue'

/**
 * 编辑页不能把离线样例当作可写记录。三类名册均在前端筛选，按页回读完整列表，
 * 所有页成功后再显示；写入成功但刷新失败时，只让管理员重试查询。
 */
export function useManagedList<T>(readPage: (
  params: { page: number; limit: number }, options: { managed: true }
) => Promise<{ success: boolean; data: T[]; pagination?: Api.Members['pagination'] }>) {
  /** @type {import('vue').Ref<Record<string, unknown>[]>} */
  const items = ref<T[]>([])
  const loading = ref(false)
  const listError = ref('')

  async function reload(saved = false) {
    if (loading.value) return
    loading.value = true
    listError.value = ''
    items.value = []
    try {
      const rows: T[] = []
      for (let page = 1; ; page++) {
        const response = await readPage({ page, limit: 200 }, { managed: true })
        if (!response?.success || !Array.isArray(response.data)) throw new Error('列表响应异常')
        const { data, pagination } = response
        if (pagination?.offset !== undefined && pagination.offset !== rows.length) {
          throw new Error('分页位置不一致')
        }
        rows.push(...data)
        if (!pagination?.hasMore) break
        if (!data.length || !(rows.length < pagination.total)) throw new Error('分页响应异常')
      }
      items.value = rows
    } catch {
      listError.value = saved ? '已保存，但列表刷新失败。请重新加载，无需重复提交。' : '列表加载失败，请重试。'
    } finally {
      loading.value = false
    }
  }

  onMounted(() => reload())
  return { items, loading, listError, reload }
}
