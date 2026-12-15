/**
 * @file 活动业务服务层
 * @description 封装活动 CRUD、参与者管理和 ICS 日历生成等业务逻辑，支持事务保护
 * @module server/services/eventService
 */

import { v4 as uuidv4 } from 'uuid'
import { PoolConnection, RowDataPacket, ResultSetHeader } from 'mysql2/promise'
import { query, queryOne, queryRead, queryOneRead, transaction } from '../database/pool.js'
import { ApiError } from '../middleware/errorHandler.js'

export interface CalendarEvent {
  id: string
  title: string
  description: string | null
  start_time: string
  end_time: string | null
  location: string | null
  status: string
  creator_id: string | null
  participants?: string[]
  createdAt?: string
}

export interface GetEventsOptions {
  startDate?: string
  endDate?: string
  status?: string
  creatorId?: string
  limit: number
  offset: number
}

export interface PaginatedEvents {
  events: CalendarEvent[]
  pagination: {
    total: number
    limit: number
    offset: number
    hasMore: boolean
  }
}

export async function getEvents({ startDate, endDate, status, creatorId, limit, offset }: GetEventsOptions): Promise<PaginatedEvents> {
  const conditions: string[] = []
  const params: unknown[] = []

  if (startDate) {
    conditions.push('start_time >= ?')
    params.push(startDate)
  }

  if (endDate) {
    conditions.push('start_time <= ?')
    params.push(endDate)
  }

  if (status) {
    conditions.push('status = ?')
    params.push(status)
  }

  if (creatorId) {
    conditions.push('creator_id = ?')
    params.push(creatorId)
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : ''

  const sql = `SELECT * FROM events ${whereClause} ORDER BY start_time ASC, id ASC LIMIT ? OFFSET ?`
  params.push(limit, offset)

  const events = await queryRead<CalendarEvent[]>(sql, params)

  // 批量查询参与者，避免 N+1 查询问题
  if (events.length > 0) {
    const eventIds = events.map(e => e.id)
    const placeholders = eventIds.map(() => '?').join(',')
    const participantsResult = await queryRead<RowDataPacket[]>(
      `SELECT event_id, user_id FROM event_participants WHERE event_id IN (${placeholders})`,
      eventIds
    )

    // 将参与者映射到对应事件
    const participantMap = new Map<string, string[]>()
    for (const row of participantsResult) {
      const eventId = row.event_id as string
      if (!participantMap.has(eventId)) {
        participantMap.set(eventId, [])
      }
      participantMap.get(eventId)!.push(row.user_id as string)
    }

    for (const event of events) {
      event.participants = participantMap.get(event.id) || []
    }
  }

  const countSql = conditions.length > 0
    ? `SELECT COUNT(*) as total FROM events WHERE ${conditions.join(' AND ')}`
    : 'SELECT COUNT(*) as total FROM events'
  const countParams = conditions.length > 0 ? params.slice(0, -2) : []
  const result = await queryOneRead<{ total: number }>(countSql, countParams)
  const total = result?.total ?? 0

  return {
    events,
    pagination: { total, limit, offset, hasMore: offset + events.length < total }
  }
}

export async function getEventById(id: string, primary = false): Promise<CalendarEvent | null> {
  const readOne = primary ? queryOne : queryOneRead
  const read = primary ? query : queryRead
  const event = await readOne<CalendarEvent>('SELECT * FROM events WHERE id = ?', [id])

  if (event) {
    const participants = await read<RowDataPacket[]>(
      'SELECT user_id FROM event_participants WHERE event_id = ?',
      [id]
    )
    event.participants = participants.map((p) => p.user_id)
  }

  return event
}

function eventTimes(start: unknown, end: unknown) {
  function parse(value: unknown) {
    if (value instanceof Date) return value
    if (typeof value !== 'string' || !/(Z|[+-]\d\d:\d\d)$/.test(value) || !Number.isFinite(Date.parse(value))) {
      throw ApiError.badRequest('活动时间必须包含有效日期、时间和时区')
    }
    // 对齐 DATETIME 的秒精度，避免两种写入路径出现不同的毫秒舍入结果。
    return new Date(Math.floor(Date.parse(value) / 1000) * 1000)
  }
  const startTime = parse(start)
  const endTime = end == null ? null : parse(end)
  if (endTime && endTime <= startTime) {
    throw ApiError.badRequest('结束时间必须晚于开始时间')
  }
  return { startTime, endTime }
}

export async function createEvent(data: Partial<CalendarEvent> & { creatorId?: string }): Promise<CalendarEvent | null> {
  const { title, description, start_time, end_time, location, creatorId } = data
  const { startTime, endTime } = eventTimes(start_time, end_time)
  const id = uuidv4()

  await query(
    `INSERT INTO events (id, title, description, start_time, end_time, location, status, creator_id)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [id, title, description ?? null, startTime, endTime, location ?? null, data.status ?? 'upcoming', creatorId ?? null]
  )

  return getEventById(id, true)
}

export async function updateEvent(id: string, data: Partial<CalendarEvent>): Promise<CalendarEvent> {
  return transaction<CalendarEvent>(async (conn: PoolConnection) => {
    const { title, description, start_time, end_time, location, status } = data
    const updates: string[] = []
    const values: unknown[] = []

    const columnMap: Record<string, unknown> = { title, description, start_time, end_time, location, status }
    if (start_time !== undefined || end_time !== undefined) {
      const [current] = await conn.execute<RowDataPacket[]>('SELECT start_time, end_time FROM events WHERE id = ? FOR UPDATE', [id])
      if (!current[0]) throw ApiError.notFound('活动不存在')
      const times = eventTimes(start_time === undefined ? current[0].start_time : start_time,
        end_time === undefined ? current[0].end_time : end_time)
      if (start_time !== undefined) columnMap.start_time = times.startTime
      if (end_time !== undefined) columnMap.end_time = times.endTime
    }
    const allowedColumns = ['title', 'description', 'start_time', 'end_time', 'location', 'status']

    for (const col of allowedColumns) {
      if (columnMap[col] !== undefined) {
        updates.push(col)
        values.push(columnMap[col])
      }
    }

    if (updates.length === 0) {
      throw ApiError.badRequest('没有要更新的内容')
    }

    values.push(id)
    const setClause = updates.map((col) => `${col} = ?`).join(', ')

    const [result] = await conn.execute<ResultSetHeader>('UPDATE events SET ' + setClause + ' WHERE id = ?', values as never)
    if (result.affectedRows === 0) {
      throw ApiError.notFound('活动不存在')
    }

    const [rows] = await conn.execute<RowDataPacket[]>('SELECT * FROM events WHERE id = ?', [id])
    const event = rows[0] as CalendarEvent

    const [participants] = await conn.execute<RowDataPacket[]>(
      'SELECT user_id FROM event_participants WHERE event_id = ?',
      [id]
    )
    event.participants = participants.map((p: RowDataPacket) => p.user_id)

    return event
  })
}

export async function deleteEvent(id: string): Promise<void> {
  const existingEvent = await queryOne<CalendarEvent>('SELECT * FROM events WHERE id = ?', [id])

  if (!existingEvent) {
    throw ApiError.notFound('活动不存在')
  }

  await query('DELETE FROM events WHERE id = ?', [id])
}

export async function joinEvent(eventId: string, userId: string): Promise<CalendarEvent> {
  // Serialize signups with edits/cancellations on the same event. A duplicate
  // submission is a no-op on the existing composite primary key, not a new RSVP.
  return transaction<CalendarEvent>(async (conn: PoolConnection) => {
    const [rows] = await conn.execute<RowDataPacket[]>('SELECT * FROM events WHERE id = ? FOR UPDATE', [eventId])
    if (!rows.length) throw ApiError.notFound('活动不存在')
    const event = rows[0] as CalendarEvent
    if (!['upcoming', 'ongoing'].includes(event.status) ||
        (event.end_time && new Date(event.end_time).getTime() <= Date.now())) {
      throw ApiError.conflict('活动已结束或取消，不能再报名')
    }
    await conn.execute(
      'INSERT INTO event_participants (event_id, user_id) VALUES (?, ?) ON DUPLICATE KEY UPDATE user_id = user_id',
      [eventId, userId]
    )
    const [participants] = await conn.execute<RowDataPacket[]>(
      'SELECT user_id FROM event_participants WHERE event_id = ?', [eventId]
    )
    return { ...event, participants: participants.map(row => row.user_id) }
  })
}

export async function leaveEvent(eventId: string, userId: string): Promise<CalendarEvent> {
  const existingEvent = await queryOne<CalendarEvent>('SELECT * FROM events WHERE id = ?', [eventId])

  if (!existingEvent) {
    throw ApiError.notFound('活动不存在')
  }

  await query(
    'DELETE FROM event_participants WHERE event_id = ? AND user_id = ?',
    [eventId, userId]
  )

  return (await getEventById(eventId, true))!
}

/**
 * 转义 ICS 文本字段
 * @description RFC 5545 规定反斜杠、分号、逗号需转义（前缀 `\`），
 *              换行符需转为 `\n` 字面量。未转义会导致日历解析器误读字段结构。
 * @param {string} value - 原始文本
 * @returns {string} 转义后的文本
 */
function escapeICS(value: string): string {
  return value
    .replace(/\\/g, '\\\\')   // 反斜杠优先（否则会破坏后续转义）
    .replace(/;/g, '\\;')     // 分号（属性参数分隔符）
    .replace(/,/g, '\\,')     // 逗号（值列表分隔符）
    .replace(/\n/g, '\\n')    // 换行 → 字面量 \n
}

export function generateICS(input: CalendarEvent | CalendarEvent[]): string {
  const formatDate = (d: string) => new Date(d).toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z'

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Star Citizen Promotion//Events//CN',
    ...(Array.isArray(input) ? input : [input]).flatMap(event => [
      'BEGIN:VEVENT',
      `UID:${event.id}`,
      `DTSTART:${formatDate(event.start_time)}`,
      event.end_time ? `DTEND:${formatDate(event.end_time)}` : '',
      `SUMMARY:${escapeICS(event.title)}`,
      event.description ? `DESCRIPTION:${escapeICS(event.description)}` : '',
      event.location ? `LOCATION:${escapeICS(event.location)}` : '',
      'END:VEVENT'
    ]),
    'END:VCALENDAR'
  ].filter(Boolean)

  return lines.join('\r\n')
}
