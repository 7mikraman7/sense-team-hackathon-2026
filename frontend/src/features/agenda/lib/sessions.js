import { dayKey, formatDate, isLive, parseDate } from '../../../services/datetime.js'

export { isLive }

export function groupByDay(sessions, timezone) {
  const groups = []
  const byKey = new Map()
  for (const session of sessions) {
    const key = dayKey(session.start_time, timezone)
    let group = byKey.get(key)
    if (!group) {
      group = { key, label: formatDate(session.start_time, timezone), sessions: [] }
      byKey.set(key, group)
      groups.push(group)
    }
    group.sessions.push(session)
  }
  return groups
}

export function getNextSlot(sessions, now = new Date()) {
  return (
    sessions.find((session) => {
      const start = parseDate(session.start_time)
      return start && start > now
    }) || null
  )
}

export function liveOrNext(sessions, now = new Date()) {
  const live = sessions.filter((session) => isLive(session, now))
  if (live.length) return { mode: 'live', sessions: live }
  const next = getNextSlot(sessions, now)
  return { mode: next ? 'next' : 'none', sessions: next ? [next] : [] }
}

export function withNextUp(sessions, now = new Date()) {
  const live = sessions.filter((session) => isLive(session, now))
  const liveIds = new Set(live.map((session) => session.id))
  const next = sessions.find((session) => {
    if (liveIds.has(session.id)) return false
    const start = parseDate(session.start_time)
    return start && start > now
  })
  return { live, next: next || null }
}
