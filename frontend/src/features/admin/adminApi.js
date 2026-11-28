/**
 * SenseEvent admin API service.
 *
 * Native fetch only. This module is framework-agnostic: it never renders, never
 * redirects and never touches React state. A protected request that answers 401
 * clears the stored token and dispatches ADMIN_UNAUTHORIZED_EVENT on window so
 * the admin UI can show its own sign-in screen.
 *
 * Contract: docs/api.md and backend/README.md.
 */

const FALLBACK_API_URL = 'http://localhost:8000'

/** sessionStorage key for the admin JWT. Session-scoped on purpose: closing the tab signs out. */
export const ADMIN_TOKEN_STORAGE_KEY = 'senseevent.admin.token'

/** Window event dispatched after a protected request answers 401. `event.detail` is `{ status, code }`. */
export const ADMIN_UNAUTHORIZED_EVENT = 'senseevent:admin:unauthorized'

/**
 * Fields accepted by the API for create/update. Everything else (id, created_at,
 * unknown keys) is dropped before the request body is sent.
 */
export const WRITABLE_FIELDS = Object.freeze({
  events: Object.freeze(['name', 'start_date', 'end_date', 'timezone', 'location']),
  sessions: Object.freeze([
    'title',
    'description',
    'start_time',
    'end_time',
    'room_id',
    'speaker_id',
    'event_id',
    'presentation_url',
    'photos_url',
  ]),
  rooms: Object.freeze(['name', 'location', 'event_id']),
  speakers: Object.freeze(['name', 'bio', 'photo_url']),
  announcements: Object.freeze(['event_id', 'title', 'message', 'priority']),
})

export const ANNOUNCEMENT_PRIORITIES = Object.freeze(['normal', 'important', 'urgent'])

const HTTP_FALLBACK_ERRORS = {
  400: { code: 'bad_request', message: 'The API rejected the request.' },
  401: { code: 'unauthorized', message: 'Your admin session is missing or has expired. Sign in again.' },
  403: { code: 'forbidden', message: 'You do not have access to this action.' },
  404: { code: 'not_found', message: 'The requested record was not found.' },
  409: { code: 'conflict', message: 'The change conflicts with existing data.' },
  422: { code: 'validation_error', message: 'Some fields are invalid or missing.' },
  500: { code: 'server_error', message: 'The API ran into a problem. Try again in a moment.' },
}

/**
 * Error thrown by every call in this module.
 * `code` keeps the documented API codes (unauthorized, not_found, validation_error,
 * room_conflict, in_use) and adds client-side ones (network_error, invalid_response,
 * invalid_request, http_error).
 */
export class ApiError extends Error {
  constructor(message, { status = 0, code = 'unknown_error', details = null, cause } = {}) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
    this.details = details
    if (cause !== undefined) this.cause = cause
  }

  get isUnauthorized() {
    return this.status === 401 || this.code === 'unauthorized'
  }
}

function normalizeBaseUrl(value) {
  const trimmed = typeof value === 'string' ? value.trim().replace(/\/+$/, '') : ''
  return trimmed || FALLBACK_API_URL
}

const configuredBaseUrl =
  typeof import.meta.env !== 'undefined' && typeof import.meta.env.VITE_API_URL === 'string'
    ? import.meta.env.VITE_API_URL
    : ''

/** Resolved API origin, e.g. `http://localhost:8000`. */
export const API_BASE_URL = normalizeBaseUrl(configuredBaseUrl)

function getSessionStorage() {
  try {
    if (typeof window === 'undefined' || !window.sessionStorage) return null
    return window.sessionStorage
  } catch {
    return null
  }
}

/** @returns {string|null} the stored admin JWT, or null when absent/unavailable. */
export function getToken() {
  const storage = getSessionStorage()
  if (!storage) return null

  try {
    const token = storage.getItem(ADMIN_TOKEN_STORAGE_KEY)
    return token && token.trim() ? token : null
  } catch {
    return null
  }
}

/** Stores the admin JWT. An empty value clears the token instead. @returns {boolean} */
export function setToken(token) {
  const storage = getSessionStorage()
  const value = typeof token === 'string' ? token.trim() : ''

  if (!storage || !value) {
    clearToken()
    return false
  }

  try {
    storage.setItem(ADMIN_TOKEN_STORAGE_KEY, value)
    return true
  } catch {
    return false
  }
}

/** Removes the stored admin JWT. @returns {boolean} */
export function clearToken() {
  const storage = getSessionStorage()
  if (!storage) return false

  try {
    storage.removeItem(ADMIN_TOKEN_STORAGE_KEY)
    return true
  } catch {
    return false
  }
}

function notifyUnauthorized(detail) {
  clearToken()

  if (typeof window === 'undefined' || typeof window.dispatchEvent !== 'function') return

  window.dispatchEvent(new CustomEvent(ADMIN_UNAUTHORIZED_EVENT, { detail }))
}

/**
 * Subscribes to session-expiry notifications. Use it from a useEffect and call the
 * returned function on cleanup.
 *
 * @param {(detail: { status?: number, code?: string }) => void} handler
 * @returns {() => void} unsubscribe
 */
export function onAdminUnauthorized(handler) {
  if (typeof window === 'undefined' || typeof handler !== 'function') return () => {}

  const listener = (event) => handler(event.detail ?? {})
  window.addEventListener(ADMIN_UNAUTHORIZED_EVENT, listener)

  return () => window.removeEventListener(ADMIN_UNAUTHORIZED_EVENT, listener)
}

function buildQueryString(query) {
  if (!query || typeof query !== 'object') return ''

  const search = new URLSearchParams()

  for (const [key, value] of Object.entries(query)) {
    if (value === undefined || value === null || value === '') continue
    if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
      search.append(key, String(value))
    }
  }

  const serialized = search.toString()
  return serialized ? `?${serialized}` : ''
}

function assertId(id, resource) {
  if (id === undefined || id === null || id === '') {
    throw new ApiError(`An id is required to continue with ${resource}.`, { code: 'invalid_request' })
  }

  return encodeURIComponent(String(id))
}

function parseJson(text) {
  try {
    return JSON.parse(text)
  } catch {
    return null
  }
}

function readApiError(payload) {
  if (!payload || typeof payload !== 'object') return null

  const error = payload.error
  if (!error || typeof error !== 'object') return null

  const code = typeof error.code === 'string' && error.code.trim() ? error.code.trim() : null
  const message = typeof error.message === 'string' && error.message.trim() ? error.message.trim() : null
  if (!code && !message) return null

  return { code, message, details: error }
}

function pickWritable(fields, payload) {
  if (!payload || typeof payload !== 'object') {
    throw new ApiError('A request body object is required.', { code: 'invalid_request' })
  }

  const body = {}
  for (const field of fields) {
    if (Object.hasOwn(payload, field) && payload[field] !== undefined) body[field] = payload[field]
  }

  return body
}

async function request(path, { method = 'GET', body, query, auth = false, signal } = {}) {
  const headers = { Accept: 'application/json' }
  if (body !== undefined) headers['Content-Type'] = 'application/json'

  if (auth) {
    const token = getToken()
    if (!token) {
      throw new ApiError('No admin session found. Sign in to continue.', {
        status: 401,
        code: 'unauthorized',
      })
    }
    headers.Authorization = `Bearer ${token}`
  }

  let response
  try {
    response = await fetch(`${API_BASE_URL}${path}${buildQueryString(query)}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      credentials: 'omit',
      signal,
    })
  } catch (error) {
    // Let callers cancel cleanly instead of dressing aborts up as network failures.
    if (error && error.name === 'AbortError') throw error

    throw new ApiError('Could not reach the SenseEvent API. Check the connection and try again.', {
      code: 'network_error',
      cause: error,
    })
  }

  if (response.status === 204) return null

  const rawBody = await response.text()
  const payload = rawBody ? parseJson(rawBody) : null

  if (!response.ok) {
    const apiError = readApiError(payload)
    const fallback = HTTP_FALLBACK_ERRORS[response.status] ?? {
      code: 'http_error',
      message: `The API responded with status ${response.status}.`,
    }
    const error = new ApiError(apiError?.message || fallback.message, {
      status: response.status,
      code: apiError?.code || fallback.code,
      details: apiError?.details ?? null,
    })

    if (auth && response.status === 401) notifyUnauthorized({ status: 401, code: error.code })
    throw error
  }

  if (!payload || typeof payload !== 'object' || !Object.hasOwn(payload, 'data')) {
    throw new ApiError('The API returned an unexpected response.', {
      status: response.status,
      code: 'invalid_response',
    })
  }

  return payload.data
}

// These stay async so validation failures reject like any other call instead of
// throwing synchronously at the call site.
async function listResource(resource, query, options = {}) {
  return request(`/api/${resource}`, { query, signal: options.signal })
}

async function readResource(resource, id, options = {}) {
  return request(`/api/${resource}/${assertId(id, resource)}`, { signal: options.signal })
}

async function createResource(resource, fields, payload, options = {}) {
  return request(`/api/admin/${resource}`, {
    method: 'POST',
    body: pickWritable(fields, payload),
    auth: true,
    signal: options.signal,
  })
}

async function updateResource(resource, fields, id, payload, options = {}) {
  return request(`/api/admin/${resource}/${assertId(id, resource)}`, {
    method: 'PUT',
    body: pickWritable(fields, payload),
    auth: true,
    signal: options.signal,
  })
}

async function deleteResource(resource, id, options = {}) {
  return request(`/api/admin/${resource}/${assertId(id, resource)}`, {
    method: 'DELETE',
    auth: true,
    signal: options.signal,
  })
}

/**
 * Signs in an admin and stores the returned JWT in sessionStorage.
 * A wrong username or password rejects with an ApiError where `code === 'unauthorized'`;
 * it does not clear an existing token or dispatch the session-expiry event.
 *
 * @returns {Promise<{ access_token: string, token_type: string, expires_in: number|null }>}
 */
export async function login(username, password) {
  const data = await request('/api/admin/login', { method: 'POST', body: { username, password } })

  const accessToken = typeof data?.access_token === 'string' ? data.access_token.trim() : ''
  if (!accessToken) {
    throw new ApiError('The API accepted the request but returned no access token.', {
      code: 'invalid_response',
    })
  }

  setToken(accessToken)

  return {
    access_token: accessToken,
    token_type: typeof data.token_type === 'string' && data.token_type ? data.token_type : 'bearer',
    expires_in: Number.isFinite(data.expires_in) ? data.expires_in : null,
  }
}

/* -------------------------------------------------------------------------- */
/* Events                                                                      */
/* -------------------------------------------------------------------------- */

// No documented filters; `query` is accepted so callers can pass one uniformly.
export function listEvents(query, options) {
  return listResource('events', query, options)
}

export function getEvent(id, options) {
  return readResource('events', id, options)
}

export function createEvent(payload, options) {
  return createResource('events', WRITABLE_FIELDS.events, payload, options)
}

/** PUT replaces the record: pass the complete writable object. */
export function updateEvent(id, payload, options) {
  return updateResource('events', WRITABLE_FIELDS.events, id, payload, options)
}

export function deleteEvent(id, options) {
  return deleteResource('events', id, options)
}

/* -------------------------------------------------------------------------- */
/* Sessions                                                                    */
/* -------------------------------------------------------------------------- */

/**
 * @param {{ event_id?: number|string, room_id?: number|string, date?: string }} [query]
 *   `date` is `YYYY-MM-DD` and matches the session start date in the event timezone.
 */
export function listSessions(query, options) {
  return listResource('sessions', query, options)
}

export function getSession(id, options) {
  return readResource('sessions', id, options)
}

export function createSession(payload, options) {
  return createResource('sessions', WRITABLE_FIELDS.sessions, payload, options)
}

/** PUT replaces the record: pass the complete writable object. */
export function updateSession(id, payload, options) {
  return updateResource('sessions', WRITABLE_FIELDS.sessions, id, payload, options)
}

export function deleteSession(id, options) {
  return deleteResource('sessions', id, options)
}

/* -------------------------------------------------------------------------- */
/* Rooms                                                                       */
/* -------------------------------------------------------------------------- */

/** @param {{ event_id?: number|string }} [query] */
export function listRooms(query, options) {
  return listResource('rooms', query, options)
}

export function getRoom(id, options) {
  return readResource('rooms', id, options)
}

export function createRoom(payload, options) {
  return createResource('rooms', WRITABLE_FIELDS.rooms, payload, options)
}

/** PUT replaces the record: pass the complete writable object. */
export function updateRoom(id, payload, options) {
  return updateResource('rooms', WRITABLE_FIELDS.rooms, id, payload, options)
}

export function deleteRoom(id, options) {
  return deleteResource('rooms', id, options)
}

/* -------------------------------------------------------------------------- */
/* Speakers                                                                    */
/* -------------------------------------------------------------------------- */

export function listSpeakers(query, options) {
  return listResource('speakers', query, options)
}

export function getSpeaker(id, options) {
  return readResource('speakers', id, options)
}

export function createSpeaker(payload, options) {
  return createResource('speakers', WRITABLE_FIELDS.speakers, payload, options)
}

/** PUT replaces the record: pass the complete writable object. */
export function updateSpeaker(id, payload, options) {
  return updateResource('speakers', WRITABLE_FIELDS.speakers, id, payload, options)
}

export function deleteSpeaker(id, options) {
  return deleteResource('speakers', id, options)
}

/* -------------------------------------------------------------------------- */
/* Announcements                                                               */
/* -------------------------------------------------------------------------- */

// The API documents a collection GET only; there is no GET /api/announcements/{id}.
// `created_at` is server-generated and never sent. `priority`: see ANNOUNCEMENT_PRIORITIES.
/** @param {{ event_id?: number|string }} [query] */
export function listAnnouncements(query, options) {
  return listResource('announcements', query, options)
}

export function createAnnouncement(payload, options) {
  return createResource('announcements', WRITABLE_FIELDS.announcements, payload, options)
}

/** PUT replaces the record: pass the complete writable object. */
export function updateAnnouncement(id, payload, options) {
  return updateResource('announcements', WRITABLE_FIELDS.announcements, id, payload, options)
}

export function deleteAnnouncement(id, options) {
  return deleteResource('announcements', id, options)
}

/*
 * Materials are not a resource: they are the session fields `presentation_url` and
 * `photos_url`, both nullable. Update them with updateSession(id, { ...session, presentation_url }).
 */
