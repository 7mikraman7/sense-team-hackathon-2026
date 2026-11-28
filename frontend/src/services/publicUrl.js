/**
 * Адреса публічного сайту конференції — спільна для адмінки (QR у картці
 * Event Sharing) і для публічного екрана /display, щоб обидва QR-коди вели
 * в одне й те саме місце.
 *
 * Контракт: у QR ніколи не потрапляють /admin, /display, облікові дані,
 * токени, query-параметри чи хеш.
 */

/** Розгорнутий публічний сайт. Використовується, якщо `VITE_PUBLIC_EVENT_URL` не задано. */
export const APPROVED_PUBLIC_EVENT_URL = 'https://luminous-perfection-production-c60f74d6.up.railway.app/'

/** Службові розділи, які не можна відкривати з екрана для відвідувачів. */
const NON_PUBLIC_PATHS = ['/admin', '/display']

/**
 * Перевіряє й нормалізує адресу публічного сайту.
 *
 * @param {unknown} rawValue значення `VITE_PUBLIC_EVENT_URL`
 * @returns {{ url: string|null, error: string|null }}
 */
export function resolvePublicEventUrl(rawValue) {
  const value = typeof rawValue === 'string' ? rawValue.trim() : ''
  if (!value) return { url: APPROVED_PUBLIC_EVENT_URL, error: null }

  let parsed
  try {
    parsed = new URL(value)
  } catch {
    return { url: null, error: 'VITE_PUBLIC_EVENT_URL is not a valid absolute URL.' }
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return { url: null, error: 'VITE_PUBLIC_EVENT_URL must use http:// or https://.' }
  }

  if (parsed.username || parsed.password) {
    return { url: null, error: 'VITE_PUBLIC_EVENT_URL must not contain credentials.' }
  }

  const blocked = NON_PUBLIC_PATHS.some((path) => new RegExp(`^${path}(/|$)`, 'i').test(parsed.pathname))
  if (blocked) {
    return {
      url: null,
      error: 'VITE_PUBLIC_EVENT_URL must point to the public site, not the admin console.',
    }
  }

  // origin + pathname: query і хеш відкидаємо, щоб QR не ніс трекінг-параметрів.
  return { url: `${parsed.origin}${parsed.pathname}`, error: null }
}

const resolved = resolvePublicEventUrl(import.meta.env.VITE_PUBLIC_EVENT_URL)

/** Готова адреса для QR або `null`, якщо конфігурація некоректна. */
export const PUBLIC_EVENT_URL = resolved.url

/** Пояснення, чому адреса недоступна (для стану помилки). */
export const PUBLIC_EVENT_URL_ERROR = resolved.error
