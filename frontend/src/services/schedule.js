/**
 * Завантаження розкладу через публічні ендпоінти (docs/api.md).
 * Один виклик loadSchedule() збирає все, що потрібно сторінці:
 * подію, зали, спікерів і сесії — без дублювання запитів на сторінках.
 */
import { EVENT_ID, request, unwrap, unwrapList } from './api.js'
import { dayKey } from './datetime.js'

export function getEvent(eventId = EVENT_ID, { signal } = {}) {
  return request(`/api/events/${eventId}`, { signal }).then(unwrap)
}

export function getRooms(eventId = EVENT_ID, { signal } = {}) {
  return request('/api/rooms', { params: { event_id: eventId }, signal }).then(unwrapList)
}

export function getSpeakers({ signal } = {}) {
  return request('/api/speakers', { signal }).then(unwrapList)
}

export function getSessions(eventId = EVENT_ID, { signal, roomId, date } = {}) {
  return request('/api/sessions', {
    params: { event_id: eventId, room_id: roomId, date },
    signal,
  }).then(unwrapList)
}

/** Happening Now: сесії, де start_time <= now < end_time (час визначає сервер). */
export function getSessionsNow(eventId = EVENT_ID, { signal, at } = {}) {
  return request('/api/sessions/now', { params: { event_id: eventId, at }, signal }).then(
    unwrapList,
  )
}

/** Порядок як у бекенді: start_time, потім room_id, потім id. */
function bySchedule(a, b) {
  if (a.start_time !== b.start_time) return a.start_time < b.start_time ? -1 : 1
  if (a.room_id !== b.room_id) return a.room_id - b.room_id
  return a.id - b.id
}

function indexById(items) {
  return new Map(items.map((item) => [item.id, item]))
}

/**
 * Завантажує повний розклад заходу.
 * @param {number} [eventId]
 * @param {{signal?: AbortSignal}} [options]
 * @returns {Promise<object>} schedule
 */
export async function loadSchedule(eventId = EVENT_ID, { signal } = {}) {
  const [eventResult, rooms, speakers, sessions] = await Promise.all([
    // Подія потрібна лише для назви й часового поясу — її відсутність не має
    // валити весь розклад, тому помилку зберігаємо окремо.
    getEvent(eventId, { signal }).then(
      (event) => ({ event, error: null }),
      (error) => {
        if (error.name === 'AbortError') throw error
        return { event: null, error }
      },
    ),
    getRooms(eventId, { signal }),
    getSpeakers({ signal }),
    getSessions(eventId, { signal }),
  ])

  const sortedSessions = [...sessions].sort(bySchedule)
  const roomsById = indexById(rooms)
  const speakersById = indexById(speakers)
  const sessionsById = indexById(sortedSessions)

  const sessionsByRoom = new Map()
  for (const session of sortedSessions) {
    const list = sessionsByRoom.get(session.room_id)
    if (list) list.push(session)
    else sessionsByRoom.set(session.room_id, [session])
  }

  const timezone = eventResult.event?.timezone || 'UTC'
  const days = []
  for (const session of sortedSessions) {
    const key = dayKey(session.start_time, timezone)
    if (key && !days.includes(key)) days.push(key)
  }

  return {
    eventId,
    event: eventResult.event,
    eventError: eventResult.error,
    timezone,
    rooms,
    speakers,
    sessions: sortedSessions,
    sessionCount: sortedSessions.length,
    roomsById,
    speakersById,
    sessionsById,
    sessionsByRoom,
    days,
  }
}
