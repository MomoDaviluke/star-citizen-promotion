/**
 * @file 站点设置路由
 * @description 站点配置的读取与更新
 * @module server/routes/settings
 */

import { Router, Request, Response, NextFunction } from 'express'
import { body } from 'express-validator'
import { authenticate, requirePermission, AuthenticatedRequest } from '../middleware/auth.js'
import { validate } from '../middleware/validator.js'
import { getAllSettings, updateSettings } from '../services/settingsService.js'

const router = Router()
const publicKeys = ['siteName', 'siteDescription', 'contactEmail']

function publicSettings(settings: Record<string, string>) {
  return Object.fromEntries(Object.entries(settings).filter(([key]) => publicKeys.includes(key)))
}

router.get('/', async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const settings = await getAllSettings()
    res.json({ success: true, data: publicSettings(settings) })
  } catch (error) {
    next(error)
  }
})

router.put(
  '/',
  authenticate,
  requirePermission('settings:write'),
  validate([
    body().isObject().bail().custom(data =>
      Object.keys(data).length > 0 && Object.entries(data).every(([key, value]) =>
        publicKeys.includes(key) && typeof value === 'string' && value.length <= 1000)
    ).withMessage('仅允许更新站点名称、描述和联系邮箱'),
    body('contactEmail').optional({ values: 'falsy' }).isEmail().withMessage('请输入有效邮箱')
  ]),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const updatedSettings = await updateSettings(req.body)
      res.json({ success: true, message: '站点设置更新成功', data: publicSettings(updatedSettings) })
    } catch (error) {
      next(error)
    }
  }
)

export default router
