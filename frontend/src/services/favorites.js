/**
 * Обрані сесії. Перегляд без входу: браузер один раз генерує анонімний UUID,
 * зберігає його в localStorage і передає як user_id (docs/api.md).
 */
import { buildUrl, request, unwrap, unwrapList } from './api.js'

const USER_KEY = 'tech-forward-user-id'

function createId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  // Fallback для браузерів без crypto.randomUUID (не захищене, лише ідентифікатор).
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (char) => {
    const random = (Math.random() * 16) | 0
    const value = char === 'x' ? random : (random & 0x3) | 0x8
    return value.toString(16)
  })
}

export function getUserId() {
  try {
    const stored = localStorage.getItem(USER_KEY)
    if (stored) return stored
    const created = createId()
    localStorage.setItem(USER_KEY, created)
    return created
  } catch {
    // localStorage недоступний (приватний режим) — сесія без збереження.
    return 'guest'
  }
}

export function getFavorites(userId = getUserId(), { signal } = {}) {
  return request('/api/favorites', { params: { user_id: userId }, signal }).then(unwrapList)
}

/** Повертає збережену сесію; перше додавання 201, повторне 200. */
export function addFavorite(sessionId, userId = getUserId(), { signal } = {}) {
  return request('/api/favorites', {
    method: 'POST',
    body: { user_id: userId, session_id: sessionId },
    signal,
  }).then(unwrap)
}

/** 204, ідемпотентно. */
export function removeFavorite(sessionId, userId = getUserId(), { signal } = {}) {
  return request(`/api/favorites/${sessionId}`, {
    method: 'DELETE',
    params: { user_id: userId },
    signal,
  })
}

/** Пари обраних сесій, що перетинаються: {session_a, session_b}. */
export function getConflicts(userId = getUserId(), { signal } = {}) {
  return request('/api/favorites/conflicts', { params: { user_id: userId }, signal }).then(
    unwrapList,
  )
}

/** Посилання на .ics з обраними сесіями (бекенд: GET /api/favorites/export.ics). */
export function favoritesCalendarUrl(userId = getUserId()) {
  return buildUrl('/api/favorites/export.ics', { user_id: userId })
}

/** URL для адмін-перевірки у консолі (не використовується в UI). */
export function favoritesUrl(userId = getUserId()) {
  return buildUrl('/api/favorites', { user_id: userId })
}

export function favoritesExportUrl(userId = getUserId()) {
  return buildUrl('/api/favorites/export.ics', { user_id: userId })
}
