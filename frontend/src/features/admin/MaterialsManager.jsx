import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  AlertCircle,
  CalendarDays,
  Check,
  DoorOpen,
  ExternalLink,
  FileImage,
  FolderOpen,
  ImageOff,
  Link2,
  Link2Off,
  Mic,
  Pencil,
  Presentation,
  RefreshCw,
  Search,
  Trash2,
  X,
} from 'lucide-react'

import { getSession, updateSession } from './adminApi.js'
import { formatDate, formatTimeRange } from '../../services/datetime.js'

const CARD = 'rounded-2xl border border-slate-200/80 bg-white shadow-sm shadow-slate-200/50'
const FIELD =
  'mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-800 outline-none transition focus:border-[#E20074] focus:ring-2 focus:ring-[#E20074]/15'
const BUTTON =
  'inline-flex min-h-10 items-center justify-center gap-2 rounded-xl px-3.5 py-2 text-sm font-medium transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E20074] disabled:cursor-not-allowed disabled:opacity-55'

const MAX_URL_LENGTH = 500

/**
 * Materials are not a separate API resource: they are the nullable session fields
 * `presentation_url` and `photos_url`. Every edit is therefore a full session PUT
 * built from the freshly fetched session so no unrelated field is overwritten.
 */
const MATERIAL_FIELDS = [
  {
    field: 'presentation_url',
    label: 'Presentation',
    description: 'Slides or recording for this session.',
    placeholder: 'https://example.com/slides',
    icon: Presentation,
  },
  {
    field: 'photos_url',
    label: 'Photo gallery',
    description: 'Photos taken during this session.',
    placeholder: 'https://example.com/photos',
    icon: FileImage,
  },
]

const FILTERS = [
  { id: 'all', label: 'All sessions' },
  { id: 'with_materials', label: 'With materials' },
  { id: 'without_materials', label: 'Without materials' },
  { id: 'with_presentation', label: 'With presentation' },
  { id: 'with_photos', label: 'With photos' },
]

function isHttpUrl(value) {
  if (!value) return false
  try {
    const parsed = new URL(value)
    return ['http:', 'https:'].includes(parsed.protocol) && Boolean(parsed.hostname)
  } catch {
    return false
  }
}

/** Only http(s) links are ever rendered or saved; anything else is treated as absent. */
function usableUrl(value) {
  return typeof value === 'string' && isHttpUrl(value) ? value : null
}

function validateUrl(value, label) {
  const text = value.trim()
  if (!text) return null
  if (text.length > MAX_URL_LENGTH) return `${label} must be ${MAX_URL_LENGTH} characters or fewer.`
  if (!isHttpUrl(text)) return `${label} must be a valid HTTP or HTTPS URL.`
  return null
}

function hasMaterials(session) {
  return Boolean(usableUrl(session?.presentation_url) || usableUrl(session?.photos_url))
}

function matchesFilter(session, filter) {
  switch (filter) {
    case 'with_materials':
      return hasMaterials(session)
    case 'without_materials':
      return !hasMaterials(session)
    case 'with_presentation':
      return Boolean(usableUrl(session?.presentation_url))
    case 'with_photos':
      return Boolean(usableUrl(session?.photos_url))
    default:
      return true
  }
}

function describeError(error, action) {
  if (error?.code === 'event_changed') {
    return 'This session no longer belongs to the selected event. Refresh the list and try again.'
  }
  if (error?.status === 401 || error?.code === 'unauthorized') {
    return 'Your admin session has ended. Sign in again to continue.'
  }
  if (error?.status === 404 || error?.code === 'not_found') {
    return 'This session no longer exists. Refresh the list and try again.'
  }
  if (error?.status === 409 && error?.code === 'room_conflict') {
    return 'Saving would place this session in a room that is already booked at that time. Open the Sessions manager to resolve the schedule conflict.'
  }
  if (error?.status === 409 || error?.code === 'in_use' || error?.code === 'conflict') {
    return 'This change conflicts with other event data. Refresh the list and try again.'
  }
  if (error?.status === 422 || error?.code === 'validation_error') {
    return error.message || 'The API rejected these material links. Check the URLs and try again.'
  }
  if (error?.code === 'network_error') {
    return 'We could not reach the SenseEvent server. Check your connection and try again.'
  }
  return error?.message || `The materials could not be ${action}. Please try again.`
}

function StatTile({ label, value, icon: Icon, accent, isLoading, hint }) {
  return (
    <div className={`${CARD} min-w-0 p-4 sm:p-5`}>
      <span className={`grid size-9 place-items-center rounded-lg ${accent}`}>
        <Icon size={16} aria-hidden="true" />
      </span>
      {isLoading ? (
        <div className="mt-3 space-y-2" aria-hidden="true">
          <div className="h-7 w-12 animate-pulse rounded-lg bg-slate-200" />
          <div className="h-2.5 w-24 animate-pulse rounded bg-slate-100" />
        </div>
      ) : (
        <>
          <p className="mt-3 text-2xl font-semibold tracking-tight text-slate-900 tabular-nums">{value}</p>
          <p className="mt-0.5 text-sm font-medium text-slate-700">{label}</p>
          <p className="mt-0.5 text-xs leading-relaxed text-slate-400">{hint}</p>
        </>
      )}
    </div>
  )
}

function MaterialLink({ href, label, icon: Icon }) {
  let host
  try {
    host = new URL(href).host
  } catch {
    return null
  }

  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      title={href}
      aria-label={`Open ${label.toLowerCase()} for this session in a new tab`}
      className="inline-flex max-w-full items-center gap-1.5 rounded-lg bg-[#E20074]/5 px-2.5 py-1.5 text-xs font-medium text-[#B90060] transition-colors hover:bg-[#E20074]/10"
    >
      <Icon size={13} className="shrink-0" aria-hidden="true" />
      <span className="max-w-[11rem] truncate">{host}</span>
      <ExternalLink size={12} className="shrink-0" aria-hidden="true" />
    </a>
  )
}

function MaterialEditor({ session, saving, error, onCancel, onSubmit }) {
  const [values, setValues] = useState(() => ({
    presentation_url: session.presentation_url ?? '',
    photos_url: session.photos_url ?? '',
  }))
  const [fieldErrors, setFieldErrors] = useState({})

  function updateField(name, value) {
    setValues((current) => ({ ...current, [name]: value }))
    setFieldErrors((current) => ({ ...current, [name]: undefined }))
  }

  function submitForm(submitEvent) {
    submitEvent.preventDefault()
    const errors = {}
    const presentationError = validateUrl(values.presentation_url, 'Presentation URL')
    if (presentationError) errors.presentation_url = presentationError
    const photosError = validateUrl(values.photos_url, 'Photos URL')
    if (photosError) errors.photos_url = photosError

    setFieldErrors(errors)
    if (Object.keys(errors).length > 0) return

    onSubmit({
      presentation_url: values.presentation_url.trim() || null,
      photos_url: values.photos_url.trim() || null,
    })
  }

  return (
    <section
      aria-labelledby="materials-form-heading"
      className={`${CARD} border-[#E20074]/20 p-4 ring-1 ring-[#E20074]/5 sm:p-5`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#E20074]">Material links</p>
          <h3 id="materials-form-heading" className="mt-1 break-words text-base font-semibold text-slate-900">
            {session.title}
          </h3>
        </div>
        <button
          type="button"
          onClick={onCancel}
          disabled={saving}
          aria-label="Close material editor"
          className="grid size-8 shrink-0 place-items-center rounded-lg text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-600"
        >
          <X size={16} aria-hidden="true" />
        </button>
      </div>

      {error ? (
        <div role="alert" className="mt-3 flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 p-3">
          <AlertCircle size={16} className="mt-0.5 shrink-0 text-rose-700" aria-hidden="true" />
          <p className="text-sm leading-relaxed text-rose-800">{error}</p>
        </div>
      ) : null}

      <form className="mt-4 space-y-3.5" onSubmit={submitForm} noValidate>
        {MATERIAL_FIELDS.map(({ field, label, description, placeholder }) => (
          <div key={field}>
            <label htmlFor={`materials-${field}`} className="text-sm font-medium text-slate-700">
              {label} <span className="text-xs font-normal text-slate-400">(optional)</span>
            </label>
            <input
              id={`materials-${field}`}
              name={field}
              type="url"
              inputMode="url"
              value={values[field]}
              onChange={(changeEvent) => updateField(field, changeEvent.target.value)}
              aria-invalid={Boolean(fieldErrors[field])}
              aria-describedby={fieldErrors[field] ? `materials-${field}-error` : `materials-${field}-help`}
              maxLength={MAX_URL_LENGTH}
              className={FIELD}
              placeholder={placeholder}
            />
            {fieldErrors[field] ? (
              <p id={`materials-${field}-error`} className="mt-1.5 text-xs text-rose-700">
                {fieldErrors[field]}
              </p>
            ) : (
              <p id={`materials-${field}-help`} className="mt-1 text-xs text-slate-400">
                {description} Leave empty for no link.
              </p>
            )}
          </div>
        ))}

        <div className="flex flex-col-reverse gap-2 border-t border-slate-100 pt-3.5 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={onCancel}
            disabled={saving}
            className={`${BUTTON} border border-slate-200 bg-white text-slate-600 hover:bg-slate-50`}
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving}
            className={`${BUTTON} bg-[#E20074] text-white shadow-sm shadow-[#E20074]/20 hover:bg-[#C40064]`}
          >
            {saving ? (
              <RefreshCw size={16} className="animate-spin" aria-hidden="true" />
            ) : (
              <Check size={16} aria-hidden="true" />
            )}
            {saving ? 'Saving…' : 'Save materials'}
          </button>
        </div>
      </form>
    </section>
  )
}

function RemoveConfirmation({ session, field, label, removing, error, onCancel, onConfirm }) {
  return (
    <div
      className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-[#16131F]/55 p-4 backdrop-blur-sm"
      onMouseDown={(mouseEvent) => {
        if (mouseEvent.target === mouseEvent.currentTarget && !removing) onCancel()
      }}
    >
      <section
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="remove-material-heading"
        aria-describedby="remove-material-description"
        className={`${CARD} my-auto w-full max-w-md p-5 sm:p-6`}
      >
        <span className="grid size-11 place-items-center rounded-xl bg-rose-50 text-rose-700">
          <Link2Off size={20} aria-hidden="true" />
        </span>
        <h2 id="remove-material-heading" className="mt-4 text-lg font-semibold text-slate-900">
          Remove the {label.toLowerCase()} link?
        </h2>
        <p id="remove-material-description" className="mt-2 text-sm leading-relaxed text-slate-500">
          The link is cleared from <span className="font-medium text-slate-700">{session.title}</span>. The session
          itself stays on the agenda, and its other details are not changed.
        </p>
        {error ? (
          <div role="alert" className="mt-4 rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-sm leading-relaxed text-rose-800">
            {error}
          </div>
        ) : null}
        <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={onCancel}
            disabled={removing}
            className={`${BUTTON} border border-slate-200 bg-white text-slate-600 hover:bg-slate-50`}
          >
            Keep link
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={removing}
            data-field={field}
            className={`${BUTTON} bg-rose-600 text-white hover:bg-rose-700`}
          >
            {removing ? (
              <RefreshCw size={16} className="animate-spin" aria-hidden="true" />
            ) : (
              <Link2Off size={16} aria-hidden="true" />
            )}
            {removing ? 'Removing…' : 'Remove link'}
          </button>
        </div>
      </section>
    </div>
  )
}

export default function MaterialsManager({
  event = null,
  sessions = [],
  sessionsError = null,
  isLoading = false,
  isRefreshing = false,
  onRefresh,
  onNavigate,
}) {
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState('all')
  const [editingSession, setEditingSession] = useState(null)
  const [formError, setFormError] = useState(null)
  const [removeTarget, setRemoveTarget] = useState(null)
  const [removeError, setRemoveError] = useState(null)
  const [successMessage, setSuccessMessage] = useState(null)
  const [pendingSessionId, setPendingSessionId] = useState(null)
  const inFlight = useRef(false)
  const isMounted = useRef(true)
  const timeZone = event?.timezone ?? ''

  useEffect(() => {
    isMounted.current = true
    return () => {
      // A response that lands after the admin left this event is dropped instead of
      // surfacing a success or error message for data that is no longer on screen.
      isMounted.current = false
    }
  }, [])

  // The manager is mounted per event (`key` in Admin.jsx), so switching events starts
  // from clean state and can never show another event's editor, dialog or messages.

  const sortedSessions = useMemo(
    () =>
      sessions
        .slice()
        .sort((a, b) => (new Date(a.start_time).getTime() || 0) - (new Date(b.start_time).getTime() || 0)),
    [sessions],
  )

  const statistics = useMemo(
    () => ({
      total: sortedSessions.length,
      withMaterials: sortedSessions.filter(hasMaterials).length,
      presentations: sortedSessions.filter((session) => Boolean(usableUrl(session.presentation_url))).length,
      galleries: sortedSessions.filter((session) => Boolean(usableUrl(session.photos_url))).length,
    }),
    [sortedSessions],
  )

  const visibleSessions = useMemo(() => {
    const term = search.trim().toLocaleLowerCase()
    return sortedSessions.filter((session) => {
      if (term && !String(session.title ?? '').toLocaleLowerCase().includes(term)) return false
      return matchesFilter(session, filter)
    })
  }, [filter, search, sortedSessions])

  const filtersActive = filter !== 'all' || search.trim().length > 0
  const showSkeletons = isLoading && sortedSessions.length === 0
  const isBusy = Boolean(pendingSessionId)

  /**
   * Fetches the session first so the PUT carries the current server values for every
   * field the editor does not touch, then applies only the material patch.
   */
  const applyMaterials = useCallback(
    async (target, patch) => {
      if (inFlight.current || !event) return false
      const eventId = event.id
      inFlight.current = true
      setPendingSessionId(target.id)

      try {
        const latest = await getSession(target.id)

        if (!latest || typeof latest !== 'object') {
          throw Object.assign(new Error('The API returned an unexpected session.'), { code: 'invalid_response' })
        }
        if (latest.event_id !== eventId) {
          throw Object.assign(new Error('Session moved to another event.'), { code: 'event_changed' })
        }

        const payload = {
          title: latest.title,
          description: latest.description ?? null,
          start_time: latest.start_time,
          end_time: latest.end_time,
          room_id: latest.room_id,
          speaker_id: latest.speaker_id ?? null,
          event_id: latest.event_id,
          presentation_url: Object.hasOwn(patch, 'presentation_url')
            ? patch.presentation_url
            : (latest.presentation_url ?? null),
          photos_url: Object.hasOwn(patch, 'photos_url') ? patch.photos_url : (latest.photos_url ?? null),
        }

        await updateSession(latest.id, payload)

        if (isMounted.current) {
          setSuccessMessage(patch.message ?? `${latest.title} was updated.`)
          setEditingSession(null)
          setRemoveTarget(null)
          onRefresh?.()
        }
        return true
      } catch (error) {
        if (isMounted.current) {
          const message = describeError(error, patch.action ?? 'saved')
          if (patch.mode === 'remove') setRemoveError(message)
          else setFormError(message)
        }
        return false
      } finally {
        inFlight.current = false
        if (isMounted.current) setPendingSessionId(null)
      }
    },
    [event, onRefresh],
  )

  function startEdit(session) {
    setFormError(null)
    setRemoveTarget(null)
    setRemoveError(null)
    setSuccessMessage(null)
    setEditingSession(session)
  }

  function confirmRemove() {
    if (!removeTarget || inFlight.current) return
    const { session, field, label } = removeTarget
    setRemoveError(null)
    setSuccessMessage(null)
    applyMaterials(session, {
      [field]: null,
      mode: 'remove',
      action: 'removed',
      message: `The ${label.toLowerCase()} link was removed from ${session.title}.`,
    })
  }

  const savingId = pendingSessionId

  return (
    <section aria-labelledby="materials-manager-heading" className="space-y-5">
      <div className={`${CARD} flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6`}>
        <div className="flex items-start gap-3.5">
          <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-[#E20074]/10 text-[#E20074]">
            <FolderOpen size={20} aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#E20074]">Materials workspace</p>
            <h2 id="materials-manager-heading" className="mt-1 text-xl font-semibold tracking-tight text-slate-900">
              Materials
            </h2>
            <p className="mt-1 text-sm leading-relaxed text-slate-500">
              {event
                ? `Presentation and photo links for ${event.name}.`
                : 'Select an event before managing materials.'}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onRefresh}
          disabled={isLoading || isRefreshing || isBusy}
          className={`${BUTTON} shrink-0 border border-slate-200 bg-white text-slate-600 hover:bg-slate-50`}
        >
          <RefreshCw size={15} className={isRefreshing ? 'animate-spin' : ''} aria-hidden="true" />
          <span className="hidden sm:inline">{isRefreshing ? 'Refreshing…' : 'Refresh'}</span>
        </button>
      </div>

      {sessionsError ? (
        <div
          role="alert"
          className="flex flex-col gap-3 rounded-2xl border border-rose-200 bg-rose-50 p-4 sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex items-start gap-2.5">
            <AlertCircle size={17} className="mt-0.5 shrink-0 text-rose-700" aria-hidden="true" />
            <p className="text-sm leading-relaxed text-rose-800">
              <span className="font-semibold">Sessions could not be loaded:</span> {sessionsError}
            </p>
          </div>
          <button
            type="button"
            onClick={onRefresh}
            disabled={isLoading || isRefreshing}
            className={`${BUTTON} shrink-0 border border-rose-200 bg-white text-rose-800 hover:bg-rose-100`}
          >
            Try again
          </button>
        </div>
      ) : null}

      {successMessage ? (
        <div role="status" className="flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 p-3.5">
          <Check size={17} className="mt-0.5 shrink-0 text-emerald-700" aria-hidden="true" />
          <p className="text-sm leading-relaxed text-emerald-800">{successMessage}</p>
        </div>
      ) : null}

      {!event ? (
        <div className={`${CARD} flex flex-col items-center px-6 py-12 text-center sm:py-16`}>
          <span className="grid size-14 place-items-center rounded-2xl bg-slate-100 text-slate-400">
            <CalendarDays size={25} aria-hidden="true" />
          </span>
          <h3 className="mt-4 text-base font-semibold text-slate-800">No event selected</h3>
          <p className="mt-1.5 max-w-sm text-sm leading-relaxed text-slate-500">
            Choose an event on the Dashboard before managing its session materials.
          </p>
          <button
            type="button"
            onClick={() => onNavigate?.('dashboard')}
            className={`${BUTTON} mt-5 bg-[#E20074] text-white hover:bg-[#C40064]`}
          >
            Go to dashboard
          </button>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
            <StatTile
              label="Total sessions"
              value={statistics.total}
              icon={CalendarDays}
              accent="bg-slate-100 text-slate-500"
              isLoading={showSkeletons}
              hint="Sessions on this event's agenda"
            />
            <StatTile
              label="Sessions with materials"
              value={statistics.withMaterials}
              icon={FolderOpen}
              accent="bg-[#E20074]/10 text-[#E20074]"
              isLoading={showSkeletons}
              hint={
                statistics.total === 0
                  ? 'Nothing scheduled yet'
                  : `${statistics.total - statistics.withMaterials} still missing links`
              }
            />
            <StatTile
              label="Presentations available"
              value={statistics.presentations}
              icon={Presentation}
              accent="bg-indigo-500/10 text-indigo-600"
              isLoading={showSkeletons}
              hint="Session decks and recordings"
            />
            <StatTile
              label="Photo galleries available"
              value={statistics.galleries}
              icon={FileImage}
              accent="bg-teal-500/10 text-teal-600"
              isLoading={showSkeletons}
              hint="Session photo albums"
            />
          </div>

          {showSkeletons ? (
            <div className={`${CARD} space-y-3 p-5`} aria-hidden="true">
              {Array.from({ length: 3 }, (_, index) => (
                <div key={index} className="space-y-2">
                  <div className="h-4 w-1/3 animate-pulse rounded bg-slate-200" />
                  <div className="h-3 w-2/3 animate-pulse rounded bg-slate-100" />
                </div>
              ))}
            </div>
          ) : null}

          {!showSkeletons && !sessionsError && sortedSessions.length === 0 ? (
            <div className={`${CARD} flex flex-col items-center px-6 py-12 text-center sm:py-16`}>
              <span className="grid size-14 place-items-center rounded-2xl bg-slate-100 text-slate-400">
                <Presentation size={25} aria-hidden="true" />
              </span>
              <h3 className="mt-4 text-base font-semibold text-slate-800">No sessions to attach materials to</h3>
              <p className="mt-1.5 max-w-sm text-sm leading-relaxed text-slate-500">
                Materials live on sessions. Schedule the first session for {event.name}, then add its presentation and
                photo links here.
              </p>
              <button
                type="button"
                onClick={() => onNavigate?.('sessions')}
                className={`${BUTTON} mt-5 bg-[#E20074] text-white hover:bg-[#C40064]`}
              >
                Manage sessions
              </button>
            </div>
          ) : null}

          {!showSkeletons && sortedSessions.length > 0 ? (
            <>
              <div className={`${CARD} grid gap-3 p-4 sm:grid-cols-[minmax(0,1fr)_minmax(11rem,0.5fr)] sm:p-5`}>
                <div>
                  <label
                    htmlFor="materials-search"
                    className="text-xs font-semibold uppercase tracking-wide text-slate-500"
                  >
                    Search sessions
                  </label>
                  <div className="relative">
                    <Search
                      size={16}
                      className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
                      aria-hidden="true"
                    />
                    <input
                      id="materials-search"
                      type="search"
                      value={search}
                      onChange={(changeEvent) => setSearch(changeEvent.target.value)}
                      className={`${FIELD} pl-10`}
                      placeholder="Search by session title"
                    />
                  </div>
                </div>
                <div>
                  <label
                    htmlFor="materials-filter"
                    className="text-xs font-semibold uppercase tracking-wide text-slate-500"
                  >
                    Filter by materials
                  </label>
                  <select
                    id="materials-filter"
                    value={filter}
                    onChange={(changeEvent) => setFilter(changeEvent.target.value)}
                    className={FIELD}
                  >
                    {FILTERS.map((option) => (
                      <option key={option.id} value={option.id}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {editingSession ? (
                <MaterialEditor
                  key={editingSession.id}
                  session={editingSession}
                  saving={savingId === editingSession.id}
                  error={formError}
                  onCancel={() => {
                    if (!inFlight.current) {
                      setEditingSession(null)
                      setFormError(null)
                    }
                  }}
                  onSubmit={(patch) => {
                    setFormError(null)
                    setSuccessMessage(null)
                    applyMaterials(editingSession, patch)
                  }}
                />
              ) : null}

              {visibleSessions.length === 0 ? (
                <div className={`${CARD} flex flex-col items-center px-6 py-10 text-center`}>
                  <Search size={22} className="text-slate-400" aria-hidden="true" />
                  <h3 className="mt-3 text-base font-semibold text-slate-800">No matching sessions</h3>
                  <p className="mt-1 text-sm text-slate-500">Adjust or clear the search and filter.</p>
                  <button
                    type="button"
                    onClick={() => {
                      setSearch('')
                      setFilter('all')
                    }}
                    className={`${BUTTON} mt-4 border border-slate-200 bg-white text-slate-600 hover:bg-slate-50`}
                  >
                    Clear filters
                  </button>
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-baseline justify-between gap-2 px-1">
                    <h3 className="text-sm font-semibold text-slate-700">Session materials for {event.name}</h3>
                    <span className="text-xs text-slate-400">
                      {filtersActive
                        ? `${visibleSessions.length} of ${sortedSessions.length}`
                        : `${sortedSessions.length} total`}
                    </span>
                  </div>
                  <ul className="space-y-3">
                    {visibleSessions.map((session) => {
                      const dateLabel =
                        formatDate(session.start_time, timeZone, {
                          weekday: 'short',
                          day: 'numeric',
                          month: 'short',
                          year: 'numeric',
                        }) || 'Date to be confirmed'
                      const isEditing = editingSession?.id === session.id
                      const isPending = savingId === session.id

                      return (
                        <li key={session.id}>
                          <article className={`${CARD} p-4 sm:p-5`}>
                            <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                              <div className="min-w-0 flex-1">
                                <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-medium text-slate-500">
                                  <span className="inline-flex items-center gap-1.5">
                                    <CalendarDays size={13} aria-hidden="true" />
                                    {dateLabel}
                                  </span>
                                  <span aria-hidden="true">·</span>
                                  <span className="tabular-nums">
                                    {formatTimeRange(session.start_time, session.end_time, timeZone)}
                                  </span>
                                  {timeZone ? <span>({timeZone})</span> : null}
                                </p>
                                <h4 className="mt-1.5 break-words text-base font-semibold text-slate-900">
                                  {session.title}
                                </h4>
                                <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-slate-500">
                                  <span className="inline-flex min-w-0 items-center gap-1.5">
                                    <DoorOpen size={13} className="shrink-0 text-slate-400" aria-hidden="true" />
                                    <span className="break-words">{session.room?.name || 'Room unavailable'}</span>
                                  </span>
                                  <span className="inline-flex min-w-0 items-center gap-1.5">
                                    <Mic size={13} className="shrink-0 text-slate-400" aria-hidden="true" />
                                    <span className="break-words">{session.speaker?.name || 'No speaker assigned'}</span>
                                  </span>
                                </div>

                                <dl className="mt-3 space-y-2">
                                  {MATERIAL_FIELDS.map(({ field, label, icon: Icon }) => {
                                    const href = usableUrl(session[field])
                                    const isRemovalTarget =
                                      removeTarget?.session.id === session.id && removeTarget?.field === field

                                    return (
                                      <div
                                        key={field}
                                        className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-100 bg-slate-50/60 px-3 py-2"
                                      >
                                        <dt className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500">
                                          <Icon size={13} className="shrink-0 text-slate-400" aria-hidden="true" />
                                          {label}
                                        </dt>
                                        <dd className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
                                          {href ? (
                                            <>
                                              <MaterialLink href={href} label={label} icon={Link2} />
                                              <button
                                                type="button"
                                                onClick={() => {
                                                  setFormError(null)
                                                  setRemoveError(null)
                                                  setSuccessMessage(null)
                                                  setRemoveTarget({ session, field, label })
                                                }}
                                                disabled={isBusy || isEditing}
                                                aria-label={`Remove ${label.toLowerCase()} link from ${session.title}`}
                                                className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-slate-500 transition-colors hover:bg-rose-50 hover:text-rose-700 disabled:cursor-not-allowed disabled:opacity-50"
                                              >
                                                <Trash2 size={12} aria-hidden="true" />
                                                Remove
                                              </button>
                                              {isRemovalTarget ? (
                                                <span className="text-xs font-medium text-rose-700">Removing…</span>
                                              ) : null}
                                            </>
                                          ) : (
                                            <span className="inline-flex items-center gap-1.5 text-xs text-slate-400">
                                              <ImageOff size={12} aria-hidden="true" />
                                              Not linked yet
                                            </span>
                                          )}
                                        </dd>
                                      </div>
                                    )
                                  })}
                                </dl>
                              </div>

                              <div className="flex shrink-0 border-t border-slate-100 pt-3 lg:border-0 lg:pt-0">
                                <button
                                  type="button"
                                  onClick={() => startEdit(session)}
                                  disabled={isBusy || isEditing || Boolean(removeTarget)}
                                  aria-label={`Edit material links for ${session.title}`}
                                  className={`${BUTTON} border border-slate-200 bg-white px-3 text-slate-600 hover:bg-slate-50`}
                                >
                                  {isPending ? (
                                    <RefreshCw size={15} className="animate-spin" aria-hidden="true" />
                                  ) : (
                                    <Pencil size={15} aria-hidden="true" />
                                  )}
                                  {hasMaterials(session) ? 'Edit links' : 'Add links'}
                                </button>
                              </div>
                            </div>
                          </article>
                        </li>
                      )
                    })}
                  </ul>
                </div>
              )}
            </>
          ) : null}
        </>
      )}

      {removeTarget ? (
        <RemoveConfirmation
          session={removeTarget.session}
          field={removeTarget.field}
          label={removeTarget.label}
          removing={pendingSessionId === removeTarget.session.id}
          error={removeError}
          onCancel={() => {
            if (!inFlight.current) {
              setRemoveTarget(null)
              setRemoveError(null)
            }
          }}
          onConfirm={confirmRemove}
        />
      ) : null}
    </section>
  )
}
