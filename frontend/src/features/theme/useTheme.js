import { useLayoutEffect, useSyncExternalStore } from 'react'
import { applyTheme, getTheme, setTheme, subscribe } from './theme.js'

/** Поточна тема і її зміна. Нічого не чіпає в DOM. */
export function useTheme() {
  const theme = useSyncExternalStore(subscribe, getTheme, () => 'light')
  return [theme, setTheme]
}

/**
 * Застосовує тему до <html> лише поки змонтована публічна сторінка.
 * Адмінка та /display не викликають цей хук, тож лишаються зі своїм дизайном:
 * при виході з публічної сторінки атрибут знімається.
 */
export function usePublicTheme() {
  const [theme] = useTheme()

  // Layout-ефект: тема застосовується до малювання, без миготіння при переході між сторінками.
  useLayoutEffect(() => {
    applyTheme(theme)
  }, [theme])

  useLayoutEffect(() => () => applyTheme('light'), [])
}
