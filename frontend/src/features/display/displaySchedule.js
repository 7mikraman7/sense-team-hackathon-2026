import { dayKey, isLive, parseDate } from '../../services/datetime.js'

export function normalizeTimeZone(value) {
  if (typeof value !== 'string' || !value.trim()) return 'UTC'
  try {
    new Intl.DateTimeFormat('en-GB', { timeZone: value }).format(new Date())
    return value
  } catch {
    return 'UTC'
  }
}

export function isValidTimeZone(value) {
  if (typeof value !== 'string' || !value.trim()) return false
  return normalizeTimeZone(value) === value
}

export function getEventPhase(event, now = new Date(), timeZone = 'UTC') {
  const startDate = typeof event?.start_date === 'string' ? event.start_date : ''
  const endDate = typeof event?.end_date === 'string' ? event.end_date : startDate
  const today = dayKey(now, normalizeTimeZone(timeZone))

  if (!startDate || !today) return { phase: 'unknown', today }

  if (today < startDate) return { phase: 'before', today }
  if (today > (endDate || startDate)) return { phase: 'after', today }
  return { phase: 'during', today }
}

function byStart(a, b) {
  if (a.start_time !== b.start_time) return a.start_time < b.start_time ? -1 : 1
  return a.id - b.id
}

export function buildRoomBoard(rooms, sessions, now = new Date()) {
  const byRoom = new Map()
  for (const session of sessions) {
    const list = byRoom.get(session.room_id)
    if (list) list.push(session)
    else byRoom.set(session.room_id, [session])
  }

  return rooms.map((room) => {
    const roomSessions = (byRoom.get(room.id) ?? []).slice().sort(byStart)
    const current = roomSessions.filter((session) => isLive(session, now))
    const currentIds = new Set(current.map((session) => session.id))
    const next =
      roomSessions.find((session) => {
        if (currentIds.has(session.id)) return false
        const start = parseDate(session.start_time)
        return Boolean(start) && start > now
      }) ?? null

    return { room, current, next }
  })
}

export const ANNOUNCEMENT_PRIORITY = {
  urgent: { label: 'Urgent', hint: 'Needs attention now' },
  important: { label: 'Important', hint: 'Please read' },
  normal: { label: 'Info', hint: 'Information' },
}

export function getPriorityMeta(priority) {
  return ANNOUNCEMENT_PRIORITY[priority] ?? ANNOUNCEMENT_PRIORITY.normal
}

export function getLatestAnnouncement(announcements) {
  if (!Array.isArray(announcements) || announcements.length === 0) return null

  const scored = announcements.map((announcement) => {
    const created = parseDate(announcement?.created_at)
    return {
      announcement,
      time: created ? created.getTime() : Number.NEGATIVE_INFINITY,
      id: Number.isFinite(announcement?.id) ? announcement.id : 0,
    }
  })

  scored.sort((a, b) => b.time - a.time || b.id - a.id)
  return scored[0].announcement
}

export function getFirstUpcomingSession(sessions, now = new Date()) {
  return (
    sessions
      .slice()
      .sort(byStart)
      .find((session) => {
        const start = parseDate(session.start_time)
        return Boolean(start) && start > now
      }) ?? null
  )
}
