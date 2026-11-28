/**
 * Тема публічного сайту (світла / темна).
 * Вибір зберігається в localStorage, тому не скидається після перезавантаження
 * чи переходу між сторінками. Стан спільний для всіх компонентів (простий стор),
 * а між вкладками синхронізується через подію `storage`.
 */
export const THEME_KEY = 'tech-forward-theme'
export const THEMES = ['light', 'dark']

const listeners = new Set()

function readStored() {
  try {
    return localStorage.getItem(THEME_KEY) === 'dark' ? 'dark' : 'light'
  } catch {
    // localStorage недоступний (приватний режим): працюємо без збереження.
    return 'light'
  }
}

let current = readStored()

function notify() {
  listeners.forEach((listener) => listener())
}

export function getTheme() {
  return current
}

export function setTheme(next) {
  if (!THEMES.includes(next) || next === current) return
  current = next
  try {
    localStorage.setItem(THEME_KEY, next)
  } catch {
    // Не критично: тема просто не збережеться.
  }
  notify()
}

export function subscribe(listener) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

/** Атрибут на <html>: на ньому тримаються CSS-змінні з index.css. */
export function applyTheme(theme, root = document.documentElement) {
  if (theme === 'dark') root.setAttribute('data-theme', 'dark')
  else root.removeAttribute('data-theme')
}

if (typeof window !== 'undefined') {
  window.addEventListener('storage', (event) => {
    if (event.key !== THEME_KEY) return
    const next = readStored()
    if (next === current) return
    current = next
    notify()
  })
}
