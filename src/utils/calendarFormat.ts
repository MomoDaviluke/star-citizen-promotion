export function getStatusVariant(status = '') {
  const map: Record<string, string> = {
    upcoming: 'primary',
    ongoing: 'success',
    completed: 'default',
    cancelled: 'danger'
  }
  return map[status] || 'default'
}

export function getStatusText(status = '') {
  const map: Record<string, string> = {
    upcoming: '即将开始',
    ongoing: '进行中',
    completed: '已结束',
    cancelled: '已取消'
  }
  return map[status] || '未知'
}

export function getStatusType(status = '') {
  const map: Record<string, string> = {
    upcoming: 'warning',
    ongoing: 'online',
    completed: 'offline',
    cancelled: 'danger'
  }
  return map[status] || 'offline'
}

export function formatTime(isoString: string) {
  const date = new Date(isoString)
  return `${date.getMonth() + 1}/${date.getDate()} ${date.getHours()}:${String(date.getMinutes()).padStart(2, '0')}`
}

export function formatDateTime(isoString: string) {
  const date = new Date(isoString)
  return `${date.getFullYear()}年${date.getMonth() + 1}月${date.getDate()}日 ${date.getHours()}:${String(date.getMinutes()).padStart(2, '0')}`
}

export function formatDateTimeLocal(isoString?: string | null) {
  if (!isoString) return ''
  const date = new Date(isoString)
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}T${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`
}
