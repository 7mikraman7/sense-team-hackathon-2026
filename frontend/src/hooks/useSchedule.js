import { useCallback, useEffect, useRef, useState } from 'react'
import { EVENT_ID } from '../services/api.js'
import { loadSchedule } from '../services/schedule.js'

/**
 * Спільне завантаження розкладу. Використовується сторінкою Agenda
 * і може використовуватись головною сторінкою.
 *
 * @param {number} [eventId]
 * @returns {{schedule: object|null, error: Error|null, isLoading: boolean, refresh: () => void}}
 */
export function useSchedule(eventId = EVENT_ID) {
  const [schedule, setSchedule] = useState(null)
  const [error, setError] = useState(null)
  const [isLoading, setIsLoading] = useState(true)
  const [reloadToken, setReloadToken] = useState(0)
  const controllerRef = useRef(null)

  useEffect(() => {
    const controller = new AbortController()
    controllerRef.current = controller

    loadSchedule(eventId, { signal: controller.signal })
      .then((data) => {
        if (controller.signal.aborted) return
        setSchedule(data)
        setError(null)
      })
      .catch((err) => {
        if (err.name === 'AbortError' || controller.signal.aborted) return
        setError(err)
      })
      .finally(() => {
        if (!controller.signal.aborted) setIsLoading(false)
      })

    return () => controller.abort()
  }, [eventId, reloadToken])

  const refresh = useCallback(() => {
    setIsLoading(true)
    setReloadToken((token) => token + 1)
  }, [])

  return { schedule, error, isLoading, refresh }
}

export default useSchedule
