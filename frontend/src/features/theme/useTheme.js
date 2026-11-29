import { useLayoutEffect, useSyncExternalStore } from 'react'
import { applyTheme, getTheme, setTheme, subscribe } from './theme.js'

export function useTheme() {
  const theme = useSyncExternalStore(subscribe, getTheme, () => 'light')
  return [theme, setTheme]
}

export function usePublicTheme() {
  const [theme] = useTheme()

  useLayoutEffect(() => {
    applyTheme(theme)
  }, [theme])

  useLayoutEffect(() => () => applyTheme('light'), [])
}
