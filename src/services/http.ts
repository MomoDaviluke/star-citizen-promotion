type Options = Omit<RequestInit, 'headers'> & { headers?: Record<string, string>; _isRetry?: boolean; _blob?: boolean }
type ApiError = Error & { status?: number; data?: unknown; requestId?: string | null; traceId?: string | null; isApiError?: boolean }
export type Query = Record<string, unknown>

/**
 * @file HTTP 客户端
 * @description 封装 fetch API，提供统一的请求处理、错误处理和认证支持
 *              认证采用 httpOnly cookie 机制，Token 由浏览器自动携带，前端无法读取
 *              实现请求拦截、响应拦截、令牌刷新和自动重试机制
 * @module services/http
 */

/**
 * API 基础 URL
 * @description 所有 API 请求的前缀路径
 *              在生产环境由反向代理转发到后端服务
 * @type {string}
 */
const API_BASE_URL = '/api/v1'

let refreshState: {promise: Promise<boolean>; notified: boolean} | null = null

// Keep only correlation IDs, never API payloads or credentials.
let lastFailure: { requestId?: string | null; traceId?: string | null; at: number } | undefined
function correlate(error: ApiError, response: Response) {
  const requestId = response.headers?.get?.('X-Request-ID')
  const traceId = response.headers?.get?.('X-Trace-Id')
  if (requestId) error.requestId = requestId
  if (traceId) error.traceId = traceId
  error.isApiError = true
  lastFailure = { requestId, traceId, at: Date.now() }
  return error
}

/**
 * HTTP 请求客户端
 * @description 封装 fetch API 的核心请求函数，处理请求配置和错误处理
 *              认证通过 httpOnly cookie 自动携带，无需手动设置 Authorization header
 * @param {string} endpoint - API 端点路径（如 '/auth/login'）
 * @param {RequestInit & { _isRetry?: boolean, _blob?: boolean }} [options] - 请求选项，与 fetch API 的 options 参数兼容
 * @returns {Promise<Object>} 解析后的 JSON 响应数据
 * @throws {ApiError} 请求失败时抛出包含状态码和错误信息的异常
 */
async function http(endpoint: string, options: Options = {}): Promise<unknown> {
  const url = `${API_BASE_URL}${endpoint}`

  const headers = {
    'Content-Type': 'application/json',
    ...options.headers
  }

  // credentials: 'include' 确保 httpOnly cookie 随请求自动发送
  const config: Options = {
    credentials: 'include',
    ...options,
    headers
  }

  let response
  try {
    response = await fetch(url, config)
    if (response.ok && options._blob) return response.blob()

    // 先读取响应文本，避免空响应体导致 JSON 解析崩溃
    const text = await response.text()

    // 解析 JSON：空响应体或解析失败均做友好降级
    let data = null
    if (text) {
      try {
        data = JSON.parse(text)
      } catch {
        const error: ApiError = new Error('服务响应格式异常，请确认后端服务是否正常运行')
        error.status = response.status || 502
        error.isApiError = true
        throw error
      }
    }

    // 空响应体且状态码非 2xx，说明后端服务不可达
    if (!text && !response.ok) {
      const error: ApiError = new Error('后端服务暂不可用，请确认服务已启动')
      error.status = response.status || 503
      error.isApiError = true
      throw error
    }

    if (!response.ok) {
      // 处理 401 未授权错误，尝试自动刷新令牌（仅限首次，防止无限递归）
      if (response.status === 401 && !/^\/auth\/(login|register|refresh|logout|password-reset)(?:[/?]|$)/.test(endpoint) && !options._isRetry) {
        return handleTokenRefresh(endpoint, { ...options, _isRetry: true })
      }

      const error: ApiError = new Error(data?.error || data?.message || '请求失败')
      error.status = response.status
      error.data = data
      throw error
    }

    return data
  } catch (err) {
    // 将 unknown 类型的 err 断言为 ApiError，确保可以安全访问 message 和 instanceof
    const error: ApiError = (err instanceof Error ? err : new Error(String(err)))
    if (response) correlate(error, response)
    // 跳过已标记的 API 错误（避免重复包装）
    if (!error.isApiError && error instanceof TypeError) {
      error.message = '网络连接失败，请检查网络设置'
    }
    throw error
  }
}

async function handleTokenRefresh(endpoint: string, options: Options): Promise<unknown> {
  if (!refreshState) {
    const locks = globalThis.navigator?.locks
    const pending = locks ? Promise.resolve(locks.request('stellar-auth-refresh', refreshSession)) : refreshSession()
    refreshState = { promise: pending.finally(() => { refreshState = null }), notified: false }
  }
  const pending = refreshState
  let timedOut
  try {
    timedOut = await pending.promise
  } catch (error) {
    if (endpoint !== '/auth/me' && !pending.notified) {
      pending.notified = true
      window.dispatchEvent(new CustomEvent('auth:session-expired'))
    }
    throw error
  }
  try {
    return await http(endpoint, options)
  } catch (error) {
    if (!timedOut || (error as ApiError).status !== 401) throw error
    await new Promise(resolve => setTimeout(resolve, 950))
    return http(endpoint, options)
  }
}

async function refreshSession() {
  let channel
  let notify: (result: string) => void
  const winner = new Promise(resolve => { notify = resolve })
  try {
    channel = new BroadcastChannel('stellar-auth-refresh')
    channel.onmessage = ({ data }) => {
      if (data === 'success' || data === 'failed') notify(data)
    }
  } catch { /* Restricted browsers rely on bounded retries. */ }
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 10000)
  try {
    const response = await fetch(`${API_BASE_URL}/auth/refresh`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal
    })
    if (response.status === 409 && (await response.json()).code === 'CONCURRENT_REFRESH') {
      let timeout: ReturnType<typeof setTimeout> | undefined
      const result = await Promise.race([winner, new Promise(resolve => {
        timeout = setTimeout(() => resolve('timeout'), 500)
      })])
      clearTimeout(timeout)
      if (result === 'failed') throw correlate(new Error('登录已过期，请重新登录'), response)
      return result === 'timeout'
    }
    if (!response.ok) throw correlate(new Error('登录已过期，请重新登录'), response)
    channel?.postMessage('success')
    return false
  } catch (error) {
    channel?.postMessage('failed')
    throw error
  } finally {
    channel?.close()
    clearTimeout(timer)
  }
}

/**
 * HTTP 客户端对象
 * @description 提供便捷的 HTTP 方法封装
 *              这是前端与后端通信的唯一入口，集中管理所有 API 调用
 *              认证完全依赖 httpOnly cookie，前端不存储 Token
 */
export const httpClient = {
  recentFailure() {
    return lastFailure && Date.now() - lastFailure.at < 300000 ? lastFailure : null
  },
  getBlob(endpoint: string) {
    return http(endpoint, { method: 'GET', _blob: true }) as Promise<Blob>
  },

  /**
   * 发送 GET 请求
   * @param {string} endpoint - API 端点
   * @param {Object} params - URL 查询参数（自动过滤 undefined/null 值，支持嵌套对象序列化）
   * @returns {Promise<Object>} 响应数据
   */
  get<T = unknown>(endpoint: string, params: Query = {}) {
    const filteredParams = Object.entries(params).reduce<Record<string, string>>((acc, [key, value]) => {
      if (value !== undefined && value !== null) {
        // 嵌套对象序列化为 JSON 字符串，后端需 JSON.parse 解析
        acc[key] = typeof value === 'object' ? JSON.stringify(value) : String(value)
      }
      return acc
    }, {})

    const queryString = new URLSearchParams(filteredParams).toString()
    const url = queryString ? `${endpoint}?${queryString}` : endpoint
    return http(url, { method: 'GET' }) as Promise<T>
  },

  /**
   * 发送 POST 请求
   * @param {string} endpoint - API 端点
   * @param {Object} [data] - 请求体数据
   * @returns {Promise<Object>} 响应数据
   */
  post<T = unknown>(endpoint: string, data?: unknown) {
    return http(endpoint, {
      method: 'POST',
      body: JSON.stringify(data)
    }) as Promise<T>
  },

  /**
   * 发送 PUT 请求
   * @param {string} endpoint - API 端点
   * @param {Object} [data] - 请求体数据
   * @returns {Promise<Object>} 响应数据
   */
  put<T = unknown>(endpoint: string, data?: unknown) {
    return http(endpoint, {
      method: 'PUT',
      body: JSON.stringify(data)
    }) as Promise<T>
  },

  /**
   * 发送 PATCH 请求
   * @param {string} endpoint - API 端点
   * @param {Object} [data] - 请求体数据
   * @returns {Promise<Object>} 响应数据
   */
  patch<T = unknown>(endpoint: string, data?: unknown) {
    return http(endpoint, {
      method: 'PATCH',
      body: JSON.stringify(data)
    }) as Promise<T>
  },

  /**
   * 发送 DELETE 请求
   * @param {string} endpoint - API 端点
   * @returns {Promise<Object>} 响应数据
   */
  delete<T = unknown>(endpoint: string) {
    return http(endpoint, { method: 'DELETE' }) as Promise<T>
  }
}

export default httpClient
