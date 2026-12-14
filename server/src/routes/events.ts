import { permissionsFor } from '../config/permissions.js'
/**
 * @file 活动路由
 * @description 活动 CRUD、报名/取消、日历导出
 * @module server/routes/events
 */

import { Router, Request, Response, NextFunction } from 'express'
import { body, param } from 'express-validator'
import { ApiError } from '../middleware/errorHandler.js'
import { authenticate, optionalAuth, requirePermission, AuthenticatedRequest } from '../middleware/auth.js'
import { paginate, PaginatedRequest } from '../middleware/pagination.js'
import { validate } from '../middleware/validator.js'
import {
  type CalendarEvent,
  getEvents,
  getEventById,
  createEvent,
  updateEvent,
  deleteEvent,
  joinEvent,
  leaveEvent,
  generateICS
} from '../services/eventService.js'

const router = Router()

function eventForViewer(event: CalendarEvent, userId?: string) {
  const { id, title, description, location, status, start_time, end_time, participants = [] } = event
  return {
    id, title, description, location, status, start_time, end_time,
    participantCount: participants.length,
    joined: !!userId && participants.includes(userId),
    isCreator: !!userId && event.creator_id === userId
  }
}

router.get('/export', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { startDate, endDate, status } = req.query as { startDate?: string; endDate?: string; status?: string }

    let effectiveStartDate = startDate
    let effectiveEndDate = endDate
    if (!effectiveStartDate || !effectiveEndDate) {
      const now = new Date()
      effectiveEndDate = effectiveEndDate || now.toISOString().split('T')[0]
      const start = new Date(now)
      start.setDate(start.getDate() - 90)
      effectiveStartDate = effectiveStartDate || start.toISOString().split('T')[0]
    }

    const result = await getEvents({
      startDate: effectiveStartDate,
      endDate: effectiveEndDate,
      status,
      limit: 100,
      offset: 0
    })

    if (result.pagination.hasMore) {
      res.setHeader('X-Export-Limit', '100')
      res.setHeader('X-Export-Note', 'truncated')
    }

    const icsContent = generateICS(result.events)

    res.setHeader('Content-Type', 'text/calendar; charset=utf-8')
    res.setHeader('Content-Disposition', 'attachment; filename="events.ics"')
    res.send(icsContent)
  } catch (error) {
    next(error)
  }
})

router.get('/', optionalAuth, paginate(50, 200), async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const { startDate, endDate, status, creatorId } = req.query as {
      startDate?: string; endDate?: string; status?: string; creatorId?: string
    }
    const { limit, offset } = (req as PaginatedRequest).pagination

    if (creatorId && !permissionsFor(req.user?.role).includes('events:write') && creatorId !== req.user?.id) {
      throw ApiError.forbidden('只能筛选本人创建的活动')
    }
    const result = await getEvents({ startDate, endDate, status, creatorId, limit, offset })

    res.set('Cache-Control', 'private, no-store')
    res.json({
      success: true,
      data: result.events.map(event => eventForViewer(event, req.user?.id)),
      pagination: result.pagination
    })
  } catch (error) {
    next(error)
  }
})

router.get(
  '/:id/ics',
  validate([param('id').notEmpty().withMessage('活动 ID 不能为空')]),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const event = await getEventById(req.params.id as string)
      if (!event) throw ApiError.notFound('活动不存在')

      const icsContent = generateICS(event)
      res.setHeader('Content-Type', 'text/calendar; charset=utf-8')
      res.setHeader('Content-Disposition', `attachment; filename="event-${event.id}.ics"`)
      res.send(icsContent)
    } catch (error) {
      next(error)
    }
  }
)

router.get(
  '/:id',
  optionalAuth,
  validate([param('id').notEmpty().withMessage('活动 ID 不能为空')]),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const event = await getEventById(req.params.id as string)
      if (!event) throw ApiError.notFound('活动不存在')
      res.set('Cache-Control', 'private, no-store').json({ success: true, data: eventForViewer(event, req.user?.id) })
    } catch (error) {
      next(error)
    }
  }
)

router.post(
  '/',
  authenticate,
  requirePermission('events:write'),
  validate([
    body('title').trim().notEmpty().withMessage('活动标题不能为空'),
    body('start_time').isISO8601({ strict: true }).withMessage('开始时间无效'),
    body('description').optional().trim(),
    body('end_time').optional({ nullable: true }).isISO8601({ strict: true }).withMessage('结束时间无效'),
    body('location').optional().trim(),
    body('status').optional().isIn(['upcoming', 'ongoing', 'completed', 'cancelled']).withMessage('状态值无效')
  ]),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const newEvent = await createEvent({ ...req.body, creatorId: req.user!.id })
      if (!newEvent) throw ApiError.internal('未能回读新活动')
      res.status(201).json({ success: true, message: '活动创建成功', data: eventForViewer(newEvent, req.user!.id) })
    } catch (error) {
      next(error)
    }
  }
)

router.patch(
  '/:id',
  authenticate,
  requirePermission('events:write'),
  validate([
    param('id').notEmpty().withMessage('活动 ID 不能为空'),
    body('title').optional().trim().notEmpty().withMessage('活动标题不能为空'),
    body('description').optional().trim(),
    body('start_time').optional().isISO8601({ strict: true }).withMessage('开始时间无效'),
    body('end_time').optional({ nullable: true }).isISO8601({ strict: true }).withMessage('结束时间无效'),
    body('location').optional().trim(),
    body('status').optional().isIn(['upcoming', 'ongoing', 'completed', 'cancelled']).withMessage('状态值无效')
  ]),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const updatedEvent = await updateEvent(req.params.id as string, req.body)
      res.json({ success: true, message: '活动信息更新成功', data: eventForViewer(updatedEvent, req.user!.id) })
    } catch (error) {
      next(error)
    }
  }
)

router.delete(
  '/:id',
  authenticate,
  requirePermission('events:write'),
  validate([param('id').notEmpty().withMessage('活动 ID 不能为空')]),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      await deleteEvent(req.params.id as string)
      res.json({ success: true, message: '活动删除成功' })
    } catch (error) {
      next(error)
    }
  }
)

router.post(
  '/:id/join',
  authenticate,
  validate([param('id').notEmpty().withMessage('活动 ID 不能为空')]),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const updatedEvent = await joinEvent(req.params.id as string, req.user!.id)
      res.json({ success: true, message: '报名成功', data: eventForViewer(updatedEvent, req.user!.id) })
    } catch (error) {
      next(error)
    }
  }
)

router.post(
  '/:id/leave',
  authenticate,
  validate([param('id').notEmpty().withMessage('活动 ID 不能为空')]),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const updatedEvent = await leaveEvent(req.params.id as string, req.user!.id)
      res.json({ success: true, message: '取消报名成功', data: eventForViewer(updatedEvent, req.user!.id) })
    } catch (error) {
      next(error)
    }
  }
)

export default router
