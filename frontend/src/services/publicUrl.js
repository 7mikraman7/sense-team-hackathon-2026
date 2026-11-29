export const APPROVED_PUBLIC_EVENT_URL = 'https://luminous-perfection-production-c60f74d6.up.railway.app/'

const NON_PUBLIC_PATHS = ['/admin', '/display']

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

  return { url: `${parsed.origin}${parsed.pathname}`, error: null }
}

const resolved = resolvePublicEventUrl(import.meta.env.VITE_PUBLIC_EVENT_URL)

export const PUBLIC_EVENT_URL = resolved.url

export const PUBLIC_EVENT_URL_ERROR = resolved.error
