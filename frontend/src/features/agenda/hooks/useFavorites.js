import { useCallback, useEffect, useRef, useState } from 'react'
import { addFavorite, getFavorites, removeFavorite } from '../../../services/favorites.js'

/**
 * Обрані сесії з оптимістичним оновленням: UI реагує одразу,
 * а при помилці стан відкочується до попереднього.
 */
export function useFavorites() {
  const [favoriteIds, setFavoriteIds] = useState(() => new Set())
  const [isLoading, setIsLoading] = useState(true)
  const [isSaving, setIsSaving] = useState(false)
  const [error, setError] = useState(null)
  // Дзеркало стану для рішень у toggle (не залежить від застарілих замикань).
  const idsRef = useRef(favoriteIds)
  const pendingRef = useRef(new Set())

  const commit = useCallback((ids) => {
    idsRef.current = ids
    setFavoriteIds(ids)
  }, [])

  useEffect(() => {
    const controller = new AbortController()

    getFavorites(undefined, { signal: controller.signal })
      .then((sessions) => {
        if (controller.signal.aborted) return
        commit(new Set(sessions.map((session) => session.id)))
      })
      .catch((err) => {
        if (err.name === 'AbortError' || controller.signal.aborted) return
        setError(err)
      })
      .finally(() => {
        if (!controller.signal.aborted) setIsLoading(false)
      })

    return () => controller.abort()
  }, [commit])

  const toggle = useCallback((sessionId) => {
    if (pendingRef.current.has(sessionId)) return
    pendingRef.current.add(sessionId)
    setIsSaving(true)

    const wasFavorite = idsRef.current.has(sessionId)
    const apply = (favorite) => {
      const next = new Set(idsRef.current)
      if (favorite) next.add(sessionId)
      else next.delete(sessionId)
      commit(next)
    }

    apply(!wasFavorite)

    const action = wasFavorite ? removeFavorite : addFavorite
    action(sessionId)
      .then(() => setError(null))
      .catch((err) => {
        apply(wasFavorite)
        setError(err)
      })
      .finally(() => {
        pendingRef.current.delete(sessionId)
        setIsSaving(pendingRef.current.size > 0)
      })
  }, [commit])

  const isFavorite = useCallback((sessionId) => favoriteIds.has(sessionId), [favoriteIds])

  return { favoriteIds, isFavorite, toggle, isLoading, isSaving, error }
}

export default useFavorites
