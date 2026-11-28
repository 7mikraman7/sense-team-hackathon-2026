import { useCallback, useEffect, useRef, useState } from 'react'
import { request, unwrap, unwrapList } from '../../services/api.js'
import { getRooms, getSessions, getSpeakers } from '../../services/schedule.js'

/** Період автоматичного оновлення даних екрана. */
export const REFRESH_INTERVAL_MS = 15000

const EMPTY = []

/** `?event=` приймає лише додатні цілі id; усе інше — як у публічного застосунку. */
export function parseEventId(raw) {
  if (typeof raw !== 'string' || !/^\d{1,9}$/.test(raw.trim())) return null
  const id = Number(raw.trim())
  return Number.isSafeInteger(id) && id > 0 ? id : null
}

function getEvent(eventId, { signal } = {}) {
  return request(`/api/events/${eventId}`, { signal }).then(unwrap)
}

function getAnnouncements(eventId, { signal } = {}) {
  return request('/api/announcements', { params: { event_id: eventId }, signal }).then(unwrapList)
}

/**
 * Один знімок даних екрана. Помилка окремого ресурсу не валить решту:
 * екран має лишатися корисним навіть коли частина API недоступна.
 */
async function fetchDisplayData(eventId, { signal }) {
  const [eventResult, rooms, speakers, sessions, announcements] = await Promise.all([
    getEvent(eventId, { signal }).then(
      (event) => ({ event, error: null }),
      (error) => {
        if (error.name === 'AbortError') throw error
        return { event: null, error }
      },
    ),
    getRooms(eventId, { signal }).catch((error) => {
      if (error.name === 'AbortError') throw error
      return { error }
    }),
    getSpeakers({ signal }).catch((error) => {
      if (error.name === 'AbortError') throw error
      return { error }
    }),
    getSessions(eventId, { signal }).catch((error) => {
      if (error.name === 'AbortError') throw error
      return { error }
    }),
    getAnnouncements(eventId, { signal }).catch((error) => {
      if (error.name === 'AbortError') throw error
      return { error }
    }),
  ])

  const roomsList = Array.isArray(rooms) ? rooms : EMPTY
  const sessionsList = Array.isArray(sessions) ? sessions : EMPTY
  const speakersList = Array.isArray(speakers) ? speakers : EMPTY
  const announcementsList = Array.isArray(announcements) ? announcements : EMPTY

  const failures = [
    eventResult.error && { resource: 'event', error: eventResult.error },
    rooms.error && { resource: 'rooms', error: rooms.error },
    sessions.error && { resource: 'sessions', error: sessions.error },
    announcements.error && { resource: 'announcements', error: announcements.error },
  ].filter(Boolean)

  // Мережа впала, якщо не відповів жоден ресурс (частковий збій — інша ситуація).
  const offline = Boolean(
    eventResult.error && rooms.error && sessions.error && announcements.error,
  )

  return {
    event: eventResult.event,
    eventError: eventResult.error,
    rooms: roomsList,
    sessions: sessionsList,
    speakers: speakersList,
    announcements: announcementsList,
    roomsById: new Map(roomsList.map((room) => [room.id, room])),
    speakersById: new Map(speakersList.map((speaker) => [speaker.id, speaker])),
    errors: failures,
    partial: failures.length > 0 && !offline,
    offline,
    fetchedAt: new Date(),
  }
}

/**
 * Дані екрана з оновленням кожні 15 секунд.
 *
 * Гарантії:
 * - одночасно виконується щонайбільше один запит (перекриття неможливе);
 * - відповідь застарілого запуску не перезаписує новішу (перевірка покоління);
 * - останні успішні дані лишаються на екрані, якщо мережа тимчасово впала;
 * - таймер і запити скасовуються при виході зі сторінки.
 */
export function useDisplayData(eventId) {
  const [snapshot, setSnapshot] = useState(null)
  const [status, setStatus] = useState({
    isLoading: true,
    isRefreshing: false,
    error: null,
    isConnected: true,
  })

  const generationRef = useRef(0)
  const inFlightRef = useRef(false)
  const mountedRef = useRef(true)
  const controllerRef = useRef(null)

  const load = useCallback(
    async ({ isInitial = false } = {}) => {
      if (inFlightRef.current) return
      inFlightRef.current = true

      const generation = generationRef.current + 1
      generationRef.current = generation
      controllerRef.current?.abort()
      const controller = new AbortController()
      controllerRef.current = controller

      if (isInitial) {
        setStatus((current) => ({ ...current, isLoading: true, isRefreshing: false, error: null }))
      } else {
        setStatus((current) => ({ ...current, isRefreshing: true }))
      }

      try {
        const data = await fetchDisplayData(eventId, { signal: controller.signal })
        if (!mountedRef.current || generation !== generationRef.current) return

        setSnapshot((previous) => {
          // Частковий або повний збій не має затирати вже показані дані.
          const keepPrevious = (data.partial || data.offline) && previous
          if (!keepPrevious) return data
          const merged = {
            ...data,
            rooms: data.rooms.length ? data.rooms : previous.rooms,
            sessions: data.sessions.length ? data.sessions : previous.sessions,
            speakers: data.speakers.length ? data.speakers : previous.speakers,
            announcements: data.announcements.length ? data.announcements : previous.announcements,
            event: data.event ?? previous.event,
            eventError: data.event ?? previous.eventError,
          }
          return {
            ...merged,
            roomsById: new Map(merged.rooms.map((room) => [room.id, room])),
            speakersById: new Map(merged.speakers.map((speaker) => [speaker.id, speaker])),
          }
        })
        setStatus({
          isLoading: false,
          isRefreshing: false,
          error: data.offline ? (data.eventError ?? null) : null,
          isConnected: !data.offline,
        })
      } catch (error) {
        if (error.name === 'AbortError' || !mountedRef.current) return
        if (generation !== generationRef.current) return
        // Дані не обнуляємо: екран продовжує працювати на останньому успішному знімку.
        setStatus((current) => ({
          isLoading: false,
          isRefreshing: false,
          error: current.error ?? error,
          isConnected: false,
        }))
      } finally {
        inFlightRef.current = false
        if (controllerRef.current === controller) controllerRef.current = null
      }
    },
    [eventId],
  )

  useEffect(() => {
    mountedRef.current = true
    setSnapshot(null)
    setStatus({ isLoading: true, isRefreshing: false, error: null, isConnected: true })
    generationRef.current += 1
    inFlightRef.current = false

    load({ isInitial: true })

    const timer = window.setInterval(() => load(), REFRESH_INTERVAL_MS)

    return () => {
      mountedRef.current = false
      generationRef.current += 1
      inFlightRef.current = false
      window.clearInterval(timer)
      controllerRef.current?.abort()
      controllerRef.current = null
    }
  }, [load])

  const refresh = useCallback(() => load(), [load])

  return { ...status, data: snapshot, refresh }
}
