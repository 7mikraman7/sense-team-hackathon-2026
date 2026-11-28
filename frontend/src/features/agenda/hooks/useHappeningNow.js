import { useCallback, useEffect, useState } from 'react'
import { EVENT_ID } from '../../../services/api.js'
import { getSessionsNow } from '../../../services/schedule.js'

const POLL_MS = 60000

/**
 * Happening Now із серверного ендпоінту /api/sessions/now.
 * Час "зараз" визначає сервер; повторний запит — раз на хвилину.
 */
export function useHappeningNow(eventId = EVENT_ID) {
  const [sessions, setSessions] = useState([])
  const [isLoading, setIsLoading] = useState(true)
  const [reloadToken, setReloadToken] = useState(0)

  useEffect(() => {
    const controller = new AbortController()

    getSessionsNow(eventId, { signal: controller.signal })
      .then((list) => {
        if (controller.signal.aborted) return
        setSessions(list)
      })
      .catch((error) => {
        // Помилку тут не показуємо: основний розклад уже має власний стан,
        // а блок "Up next" однаково працює з локальних даних.
        if (error.name === 'AbortError' || controller.signal.aborted) return
        setSessions([])
      })
      .finally(() => {
        if (!controller.signal.aborted) setIsLoading(false)
      })

    const timer = setInterval(() => setReloadToken((token) => token + 1), POLL_MS)

    return () => {
      controller.abort()
      clearInterval(timer)
    }
  }, [eventId, reloadToken])

  const refresh = useCallback(() => setReloadToken((token) => token + 1), [])

  return { sessions, isLoading, refresh }
}

export default useHappeningNow
