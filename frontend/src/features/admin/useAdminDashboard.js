/**
 * Loads the data the admin dashboard shows for the selected event.
 *
 * Contract: docs/api.md. Events come from the public `GET /api/events`; rooms,
 * sessions and announcements are filtered by `event_id`; speakers are a global
 * resource, so the speakers of an event are the ones referenced by its sessions.
 *
 * Each load stores a snapshot tagged with the request it belongs to, and the
 * exposed values are derived by comparing that tag with the current selection.
 * A response that arrives after the admin switched events therefore lands on a
 * stale tag and is never shown; aborts stop work that is still in flight.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

import { listAnnouncements, listEvents, listRooms, listSessions, listSpeakers } from './adminApi.js'

const EMPTY_COLLECTIONS = Object.freeze({
  sessions: [],
  rooms: [],
  speakers: [],
  announcements: [],
})

const RESOURCE_LABELS = Object.freeze({
  sessions: 'sessions',
  rooms: 'rooms',
  speakers: 'speakers',
  announcements: 'announcements',
})

function toList(value) {
  return Array.isArray(value) ? value : []
}

function describeError(error, fallback) {
  const message = typeof error?.message === 'string' ? error.message.trim() : ''
  return message || fallback
}

function compareSessions(a, b) {
  const startA = new Date(a?.start_time).getTime()
  const startB = new Date(b?.start_time).getTime()

  if (Number.isFinite(startA) && Number.isFinite(startB) && startA !== startB) return startA - startB

  return (Number(a?.id) || 0) - (Number(b?.id) || 0)
}

/**
 * @param {{ enabled?: boolean }} [options] `enabled` gates the per-event requests so
 *   the sign-in screen only loads the public event list it displays.
 */
export default function useAdminDashboard({ enabled = true } = {}) {
  const [refreshKey, setRefreshKey] = useState(0)
  const [eventsSnapshot, setEventsSnapshot] = useState({ requestKey: -1, items: [], error: null })
  const [resourceSnapshot, setResourceSnapshot] = useState({
    requestKey: null,
    eventId: null,
    collections: EMPTY_COLLECTIONS,
    failures: [],
    updatedAt: null,
  })
  const [selectedEventId, setSelectedEventId] = useState(null)

  const resourceSeq = useRef(0)

  useEffect(() => {
    const controller = new AbortController()
    let active = true

    listEvents(undefined, { signal: controller.signal })
      .then((list) => {
        if (!active) return

        const items = toList(list)
        setEventsSnapshot({ requestKey: refreshKey, items, error: null })
        setSelectedEventId((current) => {
          if (current !== null && items.some((event) => event?.id === current)) return current
          return items.length > 0 ? items[0].id : null
        })
      })
      .catch((error) => {
        if (!active || error?.name === 'AbortError') return
        const message = describeError(error, 'Could not load events from the admin API.')
        // Keep the last successful list on screen; the banner explains the failure.
        setEventsSnapshot((previous) => ({ requestKey: refreshKey, items: previous.items, error: message }))
      })

    return () => {
      active = false
      controller.abort()
    }
  }, [refreshKey])

  useEffect(() => {
    if (!enabled || selectedEventId === null) return undefined

    const seq = resourceSeq.current + 1
    resourceSeq.current = seq

    const eventId = selectedEventId
    const controller = new AbortController()
    const isCurrent = () => resourceSeq.current === seq && !controller.signal.aborted

    const query = { event_id: eventId }
    const options = { signal: controller.signal }
    const requests = {
      sessions: () => listSessions(query, options),
      rooms: () => listRooms(query, options),
      announcements: () => listAnnouncements(query, options),
      speakers: () => listSpeakers(undefined, options),
    }
    const resources = Object.keys(requests)

    // Independent endpoints load in parallel; one failure must not blank the rest.
    Promise.allSettled(resources.map((resource) => requests[resource]())).then((results) => {
      if (!isCurrent()) return

      const collections = { sessions: [], rooms: [], speakers: [], announcements: [] }
      const failures = []

      results.forEach((result, index) => {
        const resource = resources[index]

        if (result.status === 'fulfilled') {
          collections[resource] = toList(result.value)
          return
        }

        if (result.reason?.name === 'AbortError') return

        failures.push({
          resource,
          label: RESOURCE_LABELS[resource],
          message: describeError(result.reason, `Could not load ${RESOURCE_LABELS[resource]}.`),
        })
      })

      setResourceSnapshot({
        requestKey: `${refreshKey}:${eventId}`,
        eventId,
        collections,
        failures,
        updatedAt: new Date(),
      })
    })

    return () => controller.abort()
  }, [enabled, refreshKey, selectedEventId])

  const resourceRequestKey = `${refreshKey}:${selectedEventId}`

  const events = eventsSnapshot.items
  const eventsError = eventsSnapshot.requestKey === refreshKey ? eventsSnapshot.error : null
  const isLoadingEvents = eventsSnapshot.requestKey !== refreshKey
  const isRefreshingEvents = isLoadingEvents && events.length > 0

  const isResourceSnapshotCurrent = resourceSnapshot.requestKey === resourceRequestKey
  const collections = isResourceSnapshotCurrent ? resourceSnapshot.collections : EMPTY_COLLECTIONS
  const failures = isResourceSnapshotCurrent ? resourceSnapshot.failures : []
  const lastUpdated = isResourceSnapshotCurrent ? resourceSnapshot.updatedAt : null

  const isLoadingResources = enabled && selectedEventId !== null && !isResourceSnapshotCurrent
  // A refresh keeps the previous snapshot visible until the new one lands.
  const isRefreshing =
    isLoadingResources && resourceSnapshot.eventId === selectedEventId && resourceSnapshot.requestKey !== null

  const selectedEvent = useMemo(
    () => events.find((event) => event?.id === selectedEventId) ?? null,
    [events, selectedEventId],
  )

  const speakersById = useMemo(
    () => new Map(collections.speakers.map((speaker) => [speaker.id, speaker])),
    [collections.speakers],
  )

  const roomsById = useMemo(
    () => new Map(collections.rooms.map((room) => [room.id, room])),
    [collections.rooms],
  )

  const sessions = useMemo(
    () =>
      collections.sessions
        .filter((session) => session.event_id === selectedEventId)
        .slice()
        .sort(compareSessions)
        .map((session) => ({
          ...session,
          room: roomsById.get(session.room_id) ?? null,
          speaker:
            session.speaker_id === null || session.speaker_id === undefined
              ? null
              : (speakersById.get(session.speaker_id) ?? null),
        })),
    [collections.sessions, roomsById, selectedEventId, speakersById],
  )

  // Speakers are global; an event only "has" the speakers its sessions reference.
  const eventSpeakers = useMemo(() => {
    const used = new Set()
    for (const session of sessions) {
      if (session.speaker_id !== null && session.speaker_id !== undefined) used.add(session.speaker_id)
    }
    return collections.speakers.filter((speaker) => used.has(speaker.id))
  }, [collections.speakers, sessions])

  const counts = useMemo(
    () => ({
      sessions: sessions.length,
      rooms: collections.rooms.length,
      speakers: eventSpeakers.length,
      announcements: collections.announcements.length,
      materials: sessions.filter((session) => Boolean(session.presentation_url || session.photos_url)).length,
    }),
    [collections.announcements.length, collections.rooms.length, eventSpeakers.length, sessions],
  )

  const refresh = useCallback(() => setRefreshKey((key) => key + 1), [])

  const selectEvent = useCallback((eventId) => {
    if (eventId === null || eventId === undefined || eventId === '') {
      setSelectedEventId(null)
      return
    }

    const next = Number(eventId)
    if (Number.isFinite(next)) setSelectedEventId(next)
  }, [])

  return {
    events,
    eventsError,
    isLoadingEvents,
    isRefreshingEvents,
    selectedEventId,
    selectedEvent,
    selectEvent,
    sessions,
    rooms: collections.rooms,
    speakers: collections.speakers,
    eventSpeakers,
    announcements: collections.announcements,
    counts,
    failures,
    isLoading: isLoadingEvents || isLoadingResources,
    isRefreshing,
    lastUpdated,
    refresh,
  }
}
