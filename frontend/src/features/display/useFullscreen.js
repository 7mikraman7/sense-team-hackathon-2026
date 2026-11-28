import { useCallback, useEffect, useState } from 'react'

function getFullscreenElement() {
  if (typeof document === 'undefined') return null
  return document.fullscreenElement ?? null
}

/**
 * Повноекранний режим для екрана на проєкторі.
 *
 * Браузер дозволяє `requestFullscreen` лише з обробника події користувача й може
 * відмовити (політика iframe, kiosk-режим). Відмова не є помилкою застосунку:
 * екран і далі працює у звичайному вікні, тож жодних повідомлень не показуємо.
 */
export function useFullscreen(ref) {
  const [isFullscreen, setIsFullscreen] = useState(() => Boolean(getFullscreenElement()))
  const [isSupported, setIsSupported] = useState(false)

  useEffect(() => {
    const element = ref.current
    setIsSupported(Boolean(element && typeof element.requestFullscreen === 'function'))

    const handleChange = () => setIsFullscreen(Boolean(getFullscreenElement()))
    document.addEventListener('fullscreenchange', handleChange)
    return () => document.removeEventListener('fullscreenchange', handleChange)
  }, [ref])

  const toggle = useCallback(async () => {
    const element = ref.current
    if (!element) return

    try {
      if (getFullscreenElement()) await document.exitFullscreen()
      else await element.requestFullscreen()
    } catch {
      // Відмова браузера лишає сторінку в поточному режимі — нічого не ламаємо.
    }
  }, [ref])

  return { isFullscreen, isSupported, toggle }
}

export default useFullscreen
