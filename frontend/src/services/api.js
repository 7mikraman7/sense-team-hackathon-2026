/**
 * Єдина точка HTTP для всього фронтенду.
 * Контракт: docs/api.md — {"data": ...}, {"data": [...], "count": N}, {"error": {code, message}}.
 */

const RAW_BASE = import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000'

/** Базова адреса API без хвостового слеша. */
export const API_BASE_URL = RAW_BASE.replace(/\/+$/, '')

/** id заходу за замовчуванням (спільний датасет: TECH FORWARD = 1). */
export const EVENT_ID = Number(import.meta.env.VITE_EVENT_ID || 1)

export class ApiError extends Error {
  constructor(message, { status = 0, code = 'error', details = null } = {}) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
    this.details = details
  }
}

export function buildUrl(path, params) {
  const url = new URL(`${API_BASE_URL}${path}`)
  if (params) {
    for (const [key, value] of Object.entries(params)) {
      if (value === undefined || value === null || value === '') continue
      url.searchParams.set(key, String(value))
    }
  }
  return url.toString()
}

/**
 * Виконує запит і повертає розібране тіло (або null для 204).
 * Мережеві збої перетворюються на ApiError(code: 'network_error'),
 * скасування (AbortError) пробрасывается як є, щоб його можна було відрізнити.
 */
export async function request(path, { method = 'GET', params, body, signal, headers } = {}) {
  const init = { method, signal, headers: { Accept: 'application/json', ...headers } }
  if (body !== undefined) {
    init.headers['Content-Type'] = 'application/json'
    init.body = JSON.stringify(body)
  }

  let response
  try {
    response = await fetch(buildUrl(path, params), init)
  } catch (error) {
    if (error.name === 'AbortError') throw error
    throw new ApiError('Cannot reach the server. Check that the backend is running.', {
      code: 'network_error',
    })
  }

  if (response.status === 204) return null

  const text = await response.text()
  let payload = null
  if (text) {
    try {
      payload = JSON.parse(text)
    } catch {
      payload = null
    }
  }

  if (!response.ok) {
    const info = payload && payload.error ? payload.error : {}
    throw new ApiError(info.message || `Request failed with status ${response.status}`, {
      status: response.status,
      code: info.code || 'error',
      details: payload,
    })
  }

  return payload
}

/** Один запис: {data: {...}} -> {...}. */
export function unwrap(payload) {
  return payload && 'data' in payload ? payload.data : null
}

/** Список: {data: [...], count: N} -> [...]. */
export function unwrapList(payload) {
  if (!payload || !Array.isArray(payload.data)) return []
  return payload.data
}
