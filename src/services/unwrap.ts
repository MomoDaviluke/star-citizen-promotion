// 旧调用方和本地数据可能直接返回实体，API 响应则包装在 data 中。
export function unwrap<T extends object>(response: T | { data: T }): T {
  return (response as { data?: T })?.data ?? (response as T)
}
