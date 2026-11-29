import { parseDate } from '../../../services/datetime.js'

export function overlaps(a, b) {
  const aStart = parseDate(a.start_time)
  const aEnd = parseDate(a.end_time)
  const bStart = parseDate(b.start_time)
  const bEnd = parseDate(b.end_time)
  if (!aStart || !aEnd || !bStart || !bEnd) return false
  return aStart < bEnd && bStart < aEnd
}

export function findConflicts(sessions) {
  const sorted = [...sessions].sort((x, y) => x.id - y.id)
  const pairs = []
  for (let i = 0; i < sorted.length; i += 1) {
    for (let j = i + 1; j < sorted.length; j += 1) {
      if (overlaps(sorted[i], sorted[j])) {
        pairs.push({ session_a: sorted[i], session_b: sorted[j] })
      }
    }
  }
  return pairs
}

export function conflictSessionIds(sessions) {
  const ids = new Set()
  for (const pair of findConflicts(sessions)) {
    ids.add(pair.session_a.id)
    ids.add(pair.session_b.id)
  }
  return ids
}

export function conflictsFor(session, sessions) {
  if (!session) return []
  return sessions.filter((other) => other.id !== session.id && overlaps(session, other))
}
