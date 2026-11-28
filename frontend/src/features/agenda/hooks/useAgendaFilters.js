import { useCallback, useMemo, useState } from 'react'

const ALL_ROOMS = 'all'

/**
 * Стан фільтрів Agenda: зал, пошук, "лише обрані".
 * Фільтрація виконується на клієнті — розклад уже завантажений цілком,
 * тому перемикання залів не створює додаткових запитів до API.
 */
export function useAgendaFilters(sessions, { roomsById, speakersById, favoriteIds } = {}) {
  const [roomId, setRoomId] = useState(ALL_ROOMS)
  const [query, setQuery] = useState('')
  const [favoritesOnly, setFavoritesOnly] = useState(false)

  const searchIndex = useMemo(() => {
    const index = new Map()
    for (const session of sessions) {
      const room = roomsById?.get(session.room_id)
      const speaker = session.speaker_id ? speakersById?.get(session.speaker_id) : null
      index.set(
        session.id,
        [session.title, session.description, room?.name, room?.location, speaker?.name]
          .filter(Boolean)
          .join(' ')
          .toLowerCase(),
      )
    }
    return index
  }, [sessions, roomsById, speakersById])

  // Основа для підрахунку: усі сесії або лише обрані.
  const pool = useMemo(
    () => (favoritesOnly && favoriteIds ? sessions.filter((s) => favoriteIds.has(s.id)) : sessions),
    [sessions, favoritesOnly, favoriteIds],
  )

  const visibleSessions = useMemo(() => {
    const needle = query.trim().toLowerCase()
    return pool.filter((session) => {
      if (roomId !== ALL_ROOMS && session.room_id !== Number(roomId)) return false
      if (needle && !(searchIndex.get(session.id) || '').includes(needle)) return false
      return true
    })
  }, [pool, roomId, query, searchIndex])

  const roomCounts = useMemo(() => {
    const counts = new Map()
    for (const session of pool) {
      counts.set(session.room_id, (counts.get(session.room_id) || 0) + 1)
    }
    return counts
  }, [pool])

  const setAllRooms = useCallback(() => setRoomId(ALL_ROOMS), [])
  const toggleFavoritesOnly = useCallback(() => setFavoritesOnly((value) => !value), [])
  const clear = useCallback(() => {
    setRoomId(ALL_ROOMS)
    setQuery('')
    setFavoritesOnly(false)
  }, [])

  return {
    allRooms: ALL_ROOMS,
    roomId,
    query,
    favoritesOnly,
    visibleSessions,
    roomCounts,
    setRoomId,
    setAllRooms,
    setQuery,
    setFavoritesOnly,
    toggleFavoritesOnly,
    clear,
    isFiltered: roomId !== ALL_ROOMS || query.trim() !== '' || favoritesOnly,
  }
}

export default useAgendaFilters
