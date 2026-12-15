import type * as Api from '@/types/api'
// The public status capability is the private 64-character receipt, not the record ID.
export function isReceipt(value: unknown) {
  return typeof value === 'string' && /^[0-9a-f]{64}$/.test(value)
}

export function requirePendingReceipt(response: Api.Submitted) {
  const data = response?.data
  if (response?.success !== true || typeof data?.id !== 'string' ||
      !data.id.trim() || data.id.trim() === 'mock-id' || data.status !== 'pending' ||
      !isReceipt(data.receipt)) {
    throw new Error('暂时无法确认申请是否送达。填写的内容已保留，请先联系招募组核实，避免重复提交。')
  }
  return data.receipt
}
