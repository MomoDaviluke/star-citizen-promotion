/**
 * @file 数据服务测试
 * @description 测试数据服务层功能
 */

import { describe, it, expect, vi } from 'vitest'

// .env 文件设了 VITE_USE_API=true，vitest 会加载它。
// vi.stubEnv 必须在 dataService 模块加载前调用，但 ESM 静态 import 会被提升，
// 导致 stubEnv 晚于模块加载。改用动态 import 确保 stub 先生效。
vi.stubEnv('VITE_USE_API', 'false')

vi.mock('@/services/http.js', () => ({
  default: {
    get: vi.fn(),
    post: vi.fn(),
    put: vi.fn(),
    delete: vi.fn(),
    getStoredToken: vi.fn(() => null),
    setStoredToken: vi.fn(),
    clearStoredToken: vi.fn(),
    getStoredUser: vi.fn(() => null),
    setStoredUser: vi.fn()
  }
}))

const { dataService } = await import('@/services/dataService.js')
const { default: http } = await import('@/services/http.js')

describe('数据服务', () => {
  it.each(['members', 'pilots', 'projects'])('管理端读取 %s 始终向 API 请求且不回退示例数据', async resource => {
    const method = 'get' + resource[0].toUpperCase() + resource.slice(1)
    http.get.mockRejectedValueOnce(new Error('offline'))
    await expect(dataService[method]({ page: 2 }, { managed: true })).rejects.toThrow('offline')
    expect(http.get).toHaveBeenCalledWith('/' + resource, { page: 2 })
  })

  describe('getNavItems', () => {
    it('应返回导航菜单项', async () => {
      const result = await dataService.getNavItems()
      expect(Array.isArray(result)).toBe(true)
      expect(result.length).toBeGreaterThan(0)
      expect(result[0]).toHaveProperty('label')
      expect(result[0]).toHaveProperty('to')
    })
  })

  describe('getStats', () => {
    it('应返回统计数据', async () => {
      const result = await dataService.getStats()
      expect(result).toHaveProperty('stats')
      expect(Array.isArray(result.stats)).toBe(true)
    })
  })

  describe('getPilots', () => {
    it('应返回飞行员列表', async () => {
      const result = await dataService.getPilots()
      expect(result).toHaveProperty('success')
      expect(result).toHaveProperty('data')
      expect(Array.isArray(result.data)).toBe(true)
    })
  })

  describe('getMembers', () => {
    it('应返回成员列表', async () => {
      const result = await dataService.getMembers()
      expect(result).toHaveProperty('success')
      expect(result).toHaveProperty('data')
      expect(Array.isArray(result.data)).toBe(true)
    })
  })

  describe('getProjects', () => {
    it('应返回项目列表', async () => {
      const result = await dataService.getProjects()
      expect(result).toHaveProperty('success')
      expect(result).toHaveProperty('data')
      expect(Array.isArray(result.data)).toBe(true)
    })
  })

  describe('submitApplication', () => {
    it('静态读取模式也必须真实提交申请', async () => {
      const form = { name: '测试用户', email: 'test@example.com' }
      const saved = { success: true, data: { id: 'f661c393-1f44-44ee-9321-d74a820580b0', status: 'pending', receipt: 'a'.repeat(64) } }
      http.post.mockResolvedValueOnce(saved)
      expect(await dataService.submitApplication(form)).toEqual(saved)
      expect(http.post).toHaveBeenCalledWith('/applications', form)
    })

    it.each([{ success: false, data: { id: 'a1' } }, { success: true }, { success: true, data: { id: ' ' } }])('未确认写入时拒绝成功响应 %j', async response => {
      http.post.mockResolvedValueOnce(response)
      await expect(dataService.submitApplication({})).rejects.toThrow()
    })
  })
})
