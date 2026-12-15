import type * as Api from '@/types/api'
import type { Query } from './http'
/**
 * @file 数据服务
 * @description 统一的数据获取 API，支持从后端或静态数据源获取数据
 * @module services/dataService
 */

import httpClient from './http'
import { isReceipt, requirePendingReceipt } from './applicationReceipt'
import { navItems, teamStats, acePilots, members, projects } from '@/data/siteContent.js'
import { createLogger } from '../utils/logger.js'
const logger = createLogger('DataService')


// 发布构建默认读取 API，显式关闭仅切换读取来源。
const USE_API = (import.meta.env.VITE_USE_API ?? String(import.meta.env.PROD)) === 'true'

/**
 * 数据服务 API
 */
export const dataService = {
  /**
   * 获取导航菜单
   * @returns {Promise<Array>} 导航菜单项
   */
  async getNavItems() {
    return navItems
  },

  /**
   * 获取团队统计数据
   * @returns {Promise<Object>} 统计数据
   */
  async getStats() {
    if (USE_API) {
      try {
        const response = await httpClient.get<Api.Stats>('/stats')
        if (response.success) {
          return {
            stats: response.data.stats,
            summary: response.data.summary
          }
        }
      } catch (error) {
        logger.warn('从 API 获取统计数据失败，使用静态数据:', error)
      }
    }
    return { stats: teamStats, summary: null }
  },

  /**
   * 获取王牌飞行员列表
   * @param {Object} params - 查询参数
   * @returns {Promise<Object>} 飞行员列表和分页信息
   */
  async getPilots(params: Query = {}, { managed = false } = {}) {
    if (managed) return httpClient.get<Api.Pilots>('/pilots', params)
    if (USE_API) {
      try {
        const response = await httpClient.get<Api.Pilots>('/pilots', params)
        if (response.success) {
          return response
        }
      } catch (error) {
        logger.warn('从 API 获取飞行员数据失败，使用静态数据:', error)
      }
    }
    return {
      success: true,
      data: acePilots,
      pagination: { total: acePilots.length, limit: 50, offset: 0, hasMore: false }
    }
  },

  /**
   * 获取单个飞行员详情
   * @param {string} id - 飞行员 ID
   * @returns {Promise<Object>} 飞行员详情
   */
  async getPilot(id: string) {
    if (USE_API) {
      try {
        return await httpClient.get<Api.Pilot>(`/pilots/${id}`)
      } catch (error) {
        logger.warn('从 API 获取飞行员详情失败:', error)
      }
    }
    const pilot = acePilots.find(p => (p as { id?: string }).id === id)
    return { success: !!pilot, data: pilot, error: pilot ? null : '飞行员不存在' }
  },

  /**
   * 获取成员列表
   * @param {Object} params - 查询参数
   * @returns {Promise<Object>} 成员列表和分页信息
   */
  async getMembers(params: Query = {}, { managed = false } = {}) {
    if (managed) return httpClient.get<Api.Members>('/members', params)
    if (USE_API) {
      try {
        const response = await httpClient.get<Api.Members>('/members', params)
        if (response.success) {
          return response
        }
      } catch (error) {
        logger.warn('从 API 获取成员数据失败，使用静态数据:', error)
      }
    }
    return {
      success: true,
      source: USE_API ? 'fallback' : 'static',
      data: members,
      pagination: { total: members.length, limit: 50, offset: 0, hasMore: false }
    }
  },

  /**
   * 获取单个成员详情
   * @param {string} id - 成员 ID
   * @returns {Promise<Object>} 成员详情
   */
  async getMember(id: string) {
    if (USE_API) {
      try {
        return await httpClient.get<Api.Member>(`/members/${id}`)
      } catch (error) {
        logger.warn('从 API 获取成员详情失败:', error)
      }
    }
    const member = members.find(m => (m as { id?: string }).id === id)
    return { success: !!member, data: member, error: member ? null : '成员不存在' }
  },

  /**
   * 获取项目列表
   * @param {Object} params - 查询参数
   * @returns {Promise<Object>} 项目列表和分页信息
   */
  async getProjects(params: Query = {}, { managed = false } = {}) {
    if (managed) return httpClient.get<Api.Projects>('/projects', params)
    if (USE_API) {
      try {
        const response = await httpClient.get<Api.Projects>('/projects', params)
        if (response.success) {
          return response
        }
      } catch (error) {
        logger.warn('从 API 获取项目数据失败，使用静态数据:', error)
      }
    }
    return {
      success: true,
      data: projects,
      pagination: { total: projects.length, limit: 50, offset: 0, hasMore: false }
    }
  },

  /**
   * 获取单个项目详情
   * @param {string} id - 项目 ID
   * @returns {Promise<Object>} 项目详情
   */
  async getProject(id: string) {
    if (USE_API) {
      try {
        return await httpClient.get<Api.Project>(`/projects/${id}`)
      } catch (error) {
        logger.warn('从 API 获取项目详情失败:', error)
      }
    }
    const project = projects.find(p => (p as { id?: string }).id === id)
    return { success: !!project, data: project, error: project ? null : '项目不存在' }
  },

  /**
   * 提交入队申请
   * @param {Object} data - 申请数据
   * @returns {Promise<Object>} 提交结果
   */
  async submitApplication(data: Api.Apply) {
    const response = await httpClient.post<Api.Submitted>('/applications', data)
    requirePendingReceipt(response)
    return response
  },

  /**
   * 创建成员（管理员）
   * @param {Object} data - 成员数据
   * @returns {Promise<Object>} 创建结果
   */
  async createMember(data: Api.MemberCreate) {
    return httpClient.post<Api.Member>('/members', data)
  },

  /**
   * 更新成员（管理员）
   * @param {string} id - 成员 ID
   * @param {Object} data - 更新数据
   * @returns {Promise<Object>} 更新结果
   */
  async updateMember(id: string, data: Api.MemberUpdate) {
    return httpClient.put<Api.Member>(`/members/${id}`, data)
  },

  /**
   * 删除成员（管理员）
   * @param {string} id - 成员 ID
   * @returns {Promise<Object>} 删除结果
   */
  async deleteMember(id: string) {
    return httpClient.delete<Api.Success>(`/members/${id}`)
  },

  /**
   * 创建项目（管理员）
   * @param {Object} data - 项目数据
   * @returns {Promise<Object>} 创建结果
   */
  async createProject(data: Api.ProjectCreate) {
    return httpClient.post<Api.Project>('/projects', data)
  },

  /**
   * 更新项目（管理员）
   * @param {string} id - 项目 ID
   * @param {Object} data - 更新数据
   * @returns {Promise<Object>} 更新结果
   */
  async updateProject(id: string, data: Api.ProjectUpdate) {
    return httpClient.put<Api.Project>(`/projects/${id}`, data)
  },

  /**
   * 删除项目（管理员）
   * @param {string} id - 项目 ID
   * @returns {Promise<Object>} 删除结果
   */
  async deleteProject(id: string) {
    return httpClient.delete<Api.Success>(`/projects/${id}`)
  },

  /**
   * 创建飞行员（管理员）
   * @param {Object} data - 飞行员数据
   * @returns {Promise<Object>} 创建结果
   */
  async createPilot(data: Api.PilotCreate) {
    return httpClient.post<Api.Pilot>('/pilots', data)
  },

  /**
   * 更新飞行员（管理员）
   * @param {string} id - 飞行员 ID
   * @param {Object} data - 更新数据
   * @returns {Promise<Object>} 更新结果
   */
  async updatePilot(id: string, data: Api.PilotUpdate) {
    return httpClient.put<Api.Pilot>(`/pilots/${id}`, data)
  },

  /**
   * 删除飞行员（管理员）
   * @param {string} id - 飞行员 ID
   * @returns {Promise<Object>} 删除结果
   */
  async deletePilot(id: string) {
    return httpClient.delete<Api.Success>(`/pilots/${id}`)
  },

  /**
   * 获取申请列表（管理员）
   * @param {Object} params - 查询参数
   * @returns {Promise<Object>} 申请列表和分页信息
   */
  async getApplications(params: Api.Search & { page?: number } = {}) {
    const response = params.search
      ? await httpClient.post<Api.Applications>('/applications/search', params)
      : await httpClient.get<Api.Applications>('/applications', params)
    if (!response?.success || !Array.isArray(response.data)) throw new Error('申请列表响应异常')
    return response
  },

  /**
   * 更新申请状态（管理员）
   * @param {string} id - 申请 ID
   * @param {string} status - 新状态
   * @param {string} [note] - 备注
   * @returns {Promise<Object>} 更新结果
   */
  async updateApplicationStatus(id: string, status: Api.Review['status'], note?: string) {
    return httpClient.put<Api.Application>(`/applications/${id}/status`, { status, note })
  },

  /**
   * 获取活动日志
   * @param {Object} params - 查询参数
   * @returns {Promise<Object>} 日志列表
   */
  async getActivityLogs(params: Query = {}) {
    return httpClient.get<Api.ActivityLogs>('/activity-logs', params)
  },

  /** 不用邮箱查找申请，回执不进入 URL 或客户端缓存。 */
  async getApplicationStatus(receipt: string) {
    if (!isReceipt(receipt)) throw new Error('请填写完整的申请回执')
    return httpClient.post<Api.ApplicationStatus>('/applications/status', { receipt })
  },

  async getSiteSettings() {
    return httpClient.get<Api.Settings>('/settings')
  },

  async updateSiteSettings(data: Api.SettingsUpdate) {
    return httpClient.put<Api.Settings>('/settings', data)
  },

  /**
   * 重置数据库（高危操作，需管理员确认密码）
   * @param {string} confirmPassword - 管理员确认密码
   * @returns {Promise<Object>} 操作结果
   */
  async resetDatabase(confirmPassword: string) {
    if (!confirmPassword) throw new Error('请提供确认密码以执行此操作')
    return httpClient.post<Api.Success>('/admin/reset-db', { confirmPassword })
  },

  /**
   * 清除缓存（高危操作，需管理员确认密码）
   * @param {string} confirmPassword - 管理员确认密码
   * @returns {Promise<Object>} 操作结果
   */
  async clearCache(confirmPassword: string) {
    if (!confirmPassword) throw new Error('请提供确认密码以执行此操作')
    return httpClient.post<Api.CacheCleared>('/admin/clear-cache', { confirmPassword })
  }
}

export default dataService
