import { useMemo, useRef, useState } from 'react'
import {
  AlertCircle,
  CalendarDays,
  Check,
  Clock3,
  DoorOpen,
  ExternalLink,
  FileImage,
  Mic,
  Pencil,
  Plus,
  Presentation,
  RefreshCw,
  Search,
  Trash2,
} from 'lucide-react'

import { createSession, deleteSession, updateSession } from './adminApi.js'
import { dayKey, formatDate, formatTimeRange } from '../../services/datetime.js'

const CARD = 'rounded-2xl border border-slate-200/80 bg-white shadow-sm shadow-slate-200/50'
const FIELD =
  'mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-800 outline-none transition focus:border-[#E20074] focus:ring-2 focus:ring-[#E20074]/15'
const BUTTON =
  'inline-flex min-h-10 items-center justify-center gap-2 rounded-xl px-3.5 py-2 text-sm font-medium transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E20074] disabled:cursor-not-allowed disabled:opacity-55'
const HOUR_MS = 60 * 60 * 1000
const zonedPartsFormatters = new Map()

function getZonedPartsFormatter(timeZone) {
  let formatter = zonedPartsFormatters.get(timeZone)
  if (!formatter) {
    formatter = new Intl.DateTimeFormat('en-GB', {
      timeZone,
      calendar: 'gregory',
      numberingSystem: 'latn',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hourCycle: 'h23',
    })
    zonedPartsFormatters.set(timeZone, formatter)
  }
  return formatter
}

function zonedPartsAt(epochMs, timeZone) {
  const date = new Date(epochMs)
  if (Number.isNaN(date.getTime())) throw new Error('Enter a valid date and time.')

  const parts = getZonedPartsFormatter(timeZone).formatToParts(date)
  const get = (type) => Number(parts.find((part) => part.type === type)?.value)

  return {
    year: get('year'),
    month: get('month'),
    day: get('day'),
    hour: get('hour'),
    minute: get('minute'),
    second: get('second'),
  }
}

function getOffsetAt(epochMs, timeZone) {
  const wholeSecond = Math.floor(epochMs / 1000) * 1000
  const parts = zonedPartsAt(wholeSecond, timeZone)
  const localAsUtc = Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute, parts.second)
  return localAsUtc - wholeSecond
}

function formatInputDateTime(value, timeZone) {
  if (!value) return ''

  try {
    const instant = new Date(value)
    if (Number.isNaN(instant.getTime())) return ''
    const { year, month, day, hour, minute } = zonedPartsAt(instant.getTime(), timeZone)
    return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}T${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`
  } catch {
    return ''
  }
}

function parseLocalDateTime(value) {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(value)
  if (!match) throw new Error('Enter a valid date and time.')

  const [, yearText, monthText, dayText, hourText, minuteText] = match
  const parts = {
    year: Number(yearText),
    month: Number(monthText),
    day: Number(dayText),
    hour: Number(hourText),
    minute: Number(minuteText),
    second: 0,
  }
  const normalized = new Date(Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute))
  if (
    normalized.getUTCFullYear() !== parts.year ||
    normalized.getUTCMonth() !== parts.month - 1 ||
    normalized.getUTCDate() !== parts.day ||
    parts.hour > 23 ||
    parts.minute > 59
  ) {
    throw new Error('Enter a valid date and time.')
  }

  return parts
}

function sameWallTime(a, b) {
  return (
    a.year === b.year &&
    a.month === b.month &&
    a.day === b.day &&
    a.hour === b.hour &&
    a.minute === b.minute &&
    a.second === b.second
  )
}

function localDateTimeToIso(value, timeZone) {
  const local = parseLocalDateTime(value)
  const localAsUtc = Date.UTC(local.year, local.month - 1, local.day, local.hour, local.minute)
  const offsets = new Set(
    [-36, 0, 36].map((hours) => getOffsetAt(localAsUtc + hours * HOUR_MS, timeZone)),
  )
  const candidates = [...offsets]
    .map((offset) => localAsUtc - offset)
    .filter((candidate) => sameWallTime(zonedPartsAt(candidate, timeZone), local))
    .sort((a, b) => a - b)

  if (candidates.length === 0) {
    throw new Error('That local time does not exist in the event timezone because of a daylight-saving change.')
  }

  // During a repeated hour, choose the earlier occurrence, matching the backend's
  // interpretation of an offset-free local datetime.
  const instant = candidates[0]
  const offsetMinutes = Math.round(getOffsetAt(instant, timeZone) / 60000)
  const sign = offsetMinutes >= 0 ? '+' : '-'
  const absoluteOffset = Math.abs(offsetMinutes)
  const offset = `${sign}${String(Math.floor(absoluteOffset / 60)).padStart(2, '0')}:${String(absoluteOffset % 60).padStart(2, '0')}`
  const { year, month, day, hour, minute, second } = zonedPartsAt(instant, timeZone)

  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}T${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}:${String(second).padStart(2, '0')}${offset}`
}

function validateHttpUrl(value, label) {
  const url = value.trim()
  if (!url) return null

  try {
    const parsed = new URL(url)
    if (!['http:', 'https:'].includes(parsed.protocol) || !parsed.hostname) {
      return `${label} must be a valid HTTP or HTTPS URL.`
    }
  } catch {
    return `${label} must be a valid HTTP or HTTPS URL.`
  }

  if (url.length > 500) return `${label} must be 500 characters or fewer.`
  return null
}

function validateSession(values, timeZone, rooms) {
  const errors = {}
  const title = values.title.trim()

  if (!title) errors.title = 'Enter a session title.'
  else if (title.length > 300) errors.title = 'Session titles must be 300 characters or fewer.'
  if (!values.room_id || !rooms.some((room) => String(room.id) === values.room_id)) {
    errors.room_id = 'Select a room for this session.'
  }
  if (!values.start_time) errors.start_time = 'Enter a start date and time.'
  if (!values.end_time) errors.end_time = 'Enter an end date and time.'

  let startTime = null
  let endTime = null
  if (values.start_time && timeZone) {
    try {
      startTime = localDateTimeToIso(values.start_time, timeZone)
    } catch (error) {
      errors.start_time = error.message || 'Enter a valid start date and time.'
    }
  }
  if (values.end_time && timeZone) {
    try {
      endTime = localDateTimeToIso(values.end_time, timeZone)
    } catch (error) {
      errors.end_time = error.message || 'Enter a valid end date and time.'
    }
  }
  if (startTime && endTime && new Date(endTime) <= new Date(startTime)) {
    errors.end_time = 'The end date and time must be later than the start.'
  }

  const presentationError = validateHttpUrl(values.presentation_url, 'Presentation URL')
  if (presentationError) errors.presentation_url = presentationError
  const photosError = validateHttpUrl(values.photos_url, 'Photos URL')
  if (photosError) errors.photos_url = photosError

  return { errors, startTime, endTime }
}

function describeMutationError(error, action) {
  if (error?.status === 409 && error?.code === 'room_conflict') {
    return 'That room is already booked for an overlapping session. Choose another room or adjust the session time.'
  }
  if (error?.status === 401 || error?.code === 'unauthorized') {
    return 'Your admin session has ended. Sign in again to continue.'
  }
  if (error?.status === 404 || error?.code === 'not_found') {
    return 'This session, room, speaker, or event no longer exists. Refresh the data and try again.'
  }
  if (error?.status === 422 || error?.code === 'validation_error') {
    return error.message || 'Some session details are invalid. Review the fields and try again.'
  }
  if (error?.code === 'network_error') {
    return 'We could not reach the SenseEvent server. Check your connection and try again.'
  }
  return error?.message || `The session could not be ${action}. Please try again.`
}

function initialValues(session, timeZone) {
  return {
    title: session?.title ?? '',
    description: session?.description ?? '',
    start_time: formatInputDateTime(session?.start_time, timeZone),
    end_time: formatInputDateTime(session?.end_time, timeZone),
    room_id: session?.room_id === null || session?.room_id === undefined ? '' : String(session.room_id),
    speaker_id:
      session?.speaker_id === null || session?.speaker_id === undefined ? '' : String(session.speaker_id),
    presentation_url: session?.presentation_url ?? '',
    photos_url: session?.photos_url ?? '',
  }
}

function SessionForm({ session, event, rooms, speakers, saving, error, onCancel, onSubmit }) {
  const timeZone = event?.timezone ?? ''
  const [values, setValues] = useState(() => initialValues(session, timeZone))
  const [fieldErrors, setFieldErrors] = useState({})
  const originalStart = formatInputDateTime(session?.start_time, timeZone)
  const originalEnd = formatInputDateTime(session?.end_time, timeZone)

  function updateField(name, value) {
    setValues((current) => ({ ...current, [name]: value }))
    setFieldErrors((current) => ({
      ...current,
      [name]: undefined,
      ...(name === 'start_time' ? { end_time: undefined } : {}),
    }))
  }

  function submitForm(submitEvent) {
    submitEvent.preventDefault()
    const { errors, startTime, endTime } = validateSession(values, timeZone, rooms)
    if (!timeZone) errors.start_time = 'The selected event does not have a valid IANA timezone.'
    setFieldErrors(errors)
    if (Object.keys(errors).length > 0) return

    onSubmit({
      title: values.title.trim(),
      description: values.description.trim() || null,
      start_time: session && values.start_time === originalStart ? session.start_time : startTime,
      end_time: session && values.end_time === originalEnd ? session.end_time : endTime,
      room_id: Number(values.room_id),
      speaker_id: values.speaker_id ? Number(values.speaker_id) : null,
      event_id: event.id,
      presentation_url: values.presentation_url.trim() || null,
      photos_url: values.photos_url.trim() || null,
    })
  }

  const fieldError = (name) =>
    fieldErrors[name] ? (
      <p id={`${name}-error`} className="mt-1.5 text-xs text-rose-700">
        {fieldErrors[name]}
      </p>
    ) : null

  return (
    <section
      aria-labelledby="session-form-heading"
      className={`${CARD} border-[#E20074]/20 p-5 ring-1 ring-[#E20074]/5 sm:p-6`}
    >
      <div className="flex flex-col gap-1 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#E20074]">
            {session ? 'Update session details' : 'New session'}
          </p>
          <h2 id="session-form-heading" className="mt-1 text-lg font-semibold tracking-tight text-slate-900">
            {session ? `Edit ${session.title}` : 'Create a session'}
          </h2>
        </div>
        <p className="text-xs text-slate-400">For {event.name}</p>
      </div>

      {error ? (
        <div role="alert" className="mt-4 flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 p-3.5">
          <AlertCircle size={17} className="mt-0.5 shrink-0 text-rose-700" aria-hidden="true" />
          <p className="text-sm leading-relaxed text-rose-800">{error}</p>
        </div>
      ) : null}

      <form className="mt-5 grid gap-4 sm:grid-cols-2" onSubmit={submitForm} noValidate>
        <div className="sm:col-span-2">
          <label htmlFor="session-title" className="text-sm font-medium text-slate-700">
            Title <span className="text-rose-600" aria-hidden="true">*</span>
          </label>
          <input
            id="session-title"
            name="title"
            value={values.title}
            onChange={(eventChange) => updateField('title', eventChange.target.value)}
            required
            maxLength={300}
            aria-invalid={Boolean(fieldErrors.title)}
            aria-describedby={fieldErrors.title ? 'title-error' : undefined}
            className={FIELD}
            placeholder="Enter a session title"
          />
          {fieldError('title')}
        </div>

        <div>
          <label htmlFor="session-start" className="text-sm font-medium text-slate-700">
            Start date and time ({timeZone || 'event timezone'}) <span className="text-rose-600" aria-hidden="true">*</span>
          </label>
          <input
            id="session-start"
            name="start_time"
            type="datetime-local"
            step="60"
            value={values.start_time}
            onChange={(eventChange) => updateField('start_time', eventChange.target.value)}
            required
            aria-invalid={Boolean(fieldErrors.start_time)}
            aria-describedby={fieldErrors.start_time ? 'start_time-error' : 'session-time-help'}
            className={FIELD}
          />
          {fieldError('start_time')}
        </div>

        <div>
          <label htmlFor="session-end" className="text-sm font-medium text-slate-700">
            End date and time ({timeZone || 'event timezone'}) <span className="text-rose-600" aria-hidden="true">*</span>
          </label>
          <input
            id="session-end"
            name="end_time"
            type="datetime-local"
            step="60"
            value={values.end_time}
            onChange={(eventChange) => updateField('end_time', eventChange.target.value)}
            required
            aria-invalid={Boolean(fieldErrors.end_time)}
            aria-describedby={fieldErrors.end_time ? 'end_time-error' : 'session-time-help'}
            className={FIELD}
          />
          {fieldError('end_time')}
        </div>

        <p id="session-time-help" className="-mt-2 text-xs leading-relaxed text-slate-400 sm:col-span-2">
          Times use {timeZone || 'the event timezone'}, regardless of your browser timezone.
        </p>

        <div>
          <label htmlFor="session-room" className="text-sm font-medium text-slate-700">
            Room <span className="text-rose-600" aria-hidden="true">*</span>
          </label>
          <select
            id="session-room"
            name="room_id"
            value={values.room_id}
            onChange={(eventChange) => updateField('room_id', eventChange.target.value)}
            required
            aria-invalid={Boolean(fieldErrors.room_id)}
            aria-describedby={fieldErrors.room_id ? 'room_id-error' : undefined}
            className={FIELD}
          >
            <option value="">Select a room</option>
            {rooms.map((room) => (
              <option key={room.id} value={room.id}>
                {room.name}{room.location ? ` — ${room.location}` : ''}
              </option>
            ))}
          </select>
          {fieldError('room_id')}
        </div>

        <div>
          <label htmlFor="session-speaker" className="text-sm font-medium text-slate-700">
            Speaker <span className="text-xs font-normal text-slate-400">(optional)</span>
          </label>
          <select
            id="session-speaker"
            name="speaker_id"
            value={values.speaker_id}
            onChange={(eventChange) => updateField('speaker_id', eventChange.target.value)}
            className={FIELD}
          >
            <option value="">No speaker assigned</option>
            {speakers.map((speaker) => (
              <option key={speaker.id} value={speaker.id}>
                {speaker.name}
              </option>
            ))}
          </select>
        </div>

        <div className="sm:col-span-2">
          <label htmlFor="session-description" className="text-sm font-medium text-slate-700">
            Description <span className="text-xs font-normal text-slate-400">(optional)</span>
          </label>
          <textarea
            id="session-description"
            name="description"
            value={values.description}
            onChange={(eventChange) => updateField('description', eventChange.target.value)}
            rows={3}
            className={FIELD}
            placeholder="Add a session description"
          />
        </div>

        <div className="sm:col-span-2">
          <p className="text-sm font-medium text-slate-700">Session materials</p>
          <p className="mt-1 text-xs leading-relaxed text-slate-400">
            Optional links are saved on this session. Existing links remain filled in when editing.
          </p>
        </div>

        <div>
          <label htmlFor="session-presentation-url" className="text-sm font-medium text-slate-700">
            Presentation URL <span className="text-xs font-normal text-slate-400">(optional)</span>
          </label>
          <input
            id="session-presentation-url"
            name="presentation_url"
            type="url"
            inputMode="url"
            value={values.presentation_url}
            onChange={(eventChange) => updateField('presentation_url', eventChange.target.value)}
            maxLength={500}
            aria-invalid={Boolean(fieldErrors.presentation_url)}
            aria-describedby={fieldErrors.presentation_url ? 'presentation_url-error' : undefined}
            className={FIELD}
            placeholder="https://example.com/slides"
          />
          {fieldError('presentation_url')}
        </div>

        <div>
          <label htmlFor="session-photos-url" className="text-sm font-medium text-slate-700">
            Photos URL <span className="text-xs font-normal text-slate-400">(optional)</span>
          </label>
          <input
            id="session-photos-url"
            name="photos_url"
            type="url"
            inputMode="url"
            value={values.photos_url}
            onChange={(eventChange) => updateField('photos_url', eventChange.target.value)}
            maxLength={500}
            aria-invalid={Boolean(fieldErrors.photos_url)}
            aria-describedby={fieldErrors.photos_url ? 'photos_url-error' : undefined}
            className={FIELD}
            placeholder="https://example.com/photos"
          />
          {fieldError('photos_url')}
        </div>

        <p className="text-xs leading-relaxed text-slate-400 sm:col-span-2">
          Sessions belong to {event.name}. Room scheduling conflicts are checked by the API when you save.
        </p>

        <div className="flex flex-col-reverse gap-2 border-t border-slate-100 pt-4 sm:col-span-2 sm:flex-row sm:justify-end">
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
            disabled={saving || rooms.length === 0}
            className={`${BUTTON} bg-[#E20074] text-white shadow-sm shadow-[#E20074]/20 hover:bg-[#C40064]`}
          >
            {saving ? <RefreshCw size={16} className="animate-spin" aria-hidden="true" /> : <Check size={16} aria-hidden="true" />}
            {saving ? 'Saving…' : session ? 'Save changes' : 'Create session'}
          </button>
        </div>
      </form>
    </section>
  )
}

function DeleteConfirmation({ session, deleting, error, onCancel, onConfirm }) {
  return (
    <div
      className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-[#16131F]/55 p-4 backdrop-blur-sm"
      onMouseDown={(mouseEvent) => {
        if (mouseEvent.target === mouseEvent.currentTarget && !deleting) onCancel()
      }}
    >
      <section
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="delete-session-heading"
        aria-describedby="delete-session-description"
        className={`${CARD} my-auto w-full max-w-md p-5 sm:p-6`}
      >
        <span className="grid size-11 place-items-center rounded-xl bg-rose-50 text-rose-700">
          <Trash2 size={20} aria-hidden="true" />
        </span>
        <h2 id="delete-session-heading" className="mt-4 text-lg font-semibold text-slate-900">
          Delete {session.title}?
        </h2>
        <p id="delete-session-description" className="mt-2 text-sm leading-relaxed text-slate-500">
          This permanently removes the session from the event agenda.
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
            disabled={deleting}
            className={`${BUTTON} border border-slate-200 bg-white text-slate-600 hover:bg-slate-50`}
          >
            Keep session
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={deleting}
            className={`${BUTTON} bg-rose-600 text-white hover:bg-rose-700`}
          >
            {deleting ? <RefreshCw size={16} className="animate-spin" aria-hidden="true" /> : <Trash2 size={16} aria-hidden="true" />}
            {deleting ? 'Deleting…' : 'Delete session'}
          </button>
        </div>
      </section>
    </div>
  )
}

function SessionMaterials({ session }) {
  const links = [
    { value: session.presentation_url, label: 'Presentation', icon: Presentation },
    { value: session.photos_url, label: 'Photos', icon: FileImage },
  ].filter(({ value }) => {
    if (!value) return false
    try {
      return ['http:', 'https:'].includes(new URL(value).protocol)
    } catch {
      return false
    }
  })

  if (links.length === 0) return null

  return (
    <div className="mt-3 flex flex-wrap gap-2">
      {links.map(({ value, label, icon: Icon }) => (
        <a
          key={label}
          href={value}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex max-w-full items-center gap-1.5 rounded-lg bg-[#E20074]/5 px-2.5 py-1.5 text-xs font-medium text-[#B90060] transition-colors hover:bg-[#E20074]/10"
        >
          <Icon size={13} className="shrink-0" aria-hidden="true" />
          <span className="truncate">{label}</span>
          <ExternalLink size={12} className="shrink-0" aria-hidden="true" />
        </a>
      ))}
    </div>
  )
}

export default function SessionManager({
  event = null,
  sessions = [],
  rooms = [],
  speakers = [],
  sessionsError = null,
  roomsError = null,
  speakersError = null,
  isLoading = false,
  isRefreshing = false,
  onRefresh,
  onNavigate,
}) {
  const [search, setSearch] = useState('')
  const [roomFilter, setRoomFilter] = useState('')
  const [dateFilter, setDateFilter] = useState('')
  const [editingSession, setEditingSession] = useState(null)
  const [isCreating, setIsCreating] = useState(false)
  const [isSaving, setIsSaving] = useState(false)
  const [formError, setFormError] = useState(null)
  const [successMessage, setSuccessMessage] = useState(null)
  const [deleteTarget, setDeleteTarget] = useState(null)
  const [isDeleting, setIsDeleting] = useState(false)
  const [deleteError, setDeleteError] = useState(null)
  const saveInProgress = useRef(false)
  const deleteInProgress = useRef(false)
  const timeZone = event?.timezone ?? ''

  const sortedSessions = useMemo(
    () =>
      sessions
        .slice()
        .sort((a, b) => (new Date(a.start_time).getTime() || 0) - (new Date(b.start_time).getTime() || 0)),
    [sessions],
  )

  const filteredSessions = useMemo(() => {
    const term = search.trim().toLocaleLowerCase()
    return sortedSessions.filter((session) => {
      if (term && !session.title.toLocaleLowerCase().includes(term)) return false
      if (roomFilter && String(session.room_id) !== roomFilter) return false
      if (dateFilter && dayKey(session.start_time, timeZone) !== dateFilter) return false
      return true
    })
  }, [dateFilter, roomFilter, search, sortedSessions, timeZone])

  const loadErrors = [
    sessionsError ? { resource: 'Sessions', message: sessionsError } : null,
    roomsError ? { resource: 'Rooms', message: roomsError } : null,
    speakersError ? { resource: 'Speakers', message: speakersError } : null,
  ].filter(Boolean)
  const canManage = Boolean(event) && !isLoading && loadErrors.length === 0

  function startCreate() {
    setEditingSession(null)
    setFormError(null)
    setSuccessMessage(null)
    setIsCreating(true)
  }

  function startEdit(session) {
    setIsCreating(false)
    setFormError(null)
    setSuccessMessage(null)
    setEditingSession(session)
  }

  function closeForm() {
    if (saveInProgress.current) return
    setIsCreating(false)
    setEditingSession(null)
    setFormError(null)
  }

  async function saveSession(payload) {
    if (saveInProgress.current) return
    saveInProgress.current = true
    setIsSaving(true)
    setFormError(null)
    setSuccessMessage(null)

    try {
      if (editingSession) {
        await updateSession(editingSession.id, payload)
        setSuccessMessage(`${payload.title} was updated.`)
      } else {
        await createSession(payload)
        setSuccessMessage(`${payload.title} was created.`)
      }

      setEditingSession(null)
      setIsCreating(false)
      onRefresh?.()
    } catch (error) {
      setFormError(describeMutationError(error, editingSession ? 'updated' : 'created'))
    } finally {
      saveInProgress.current = false
      setIsSaving(false)
    }
  }

  async function confirmDelete() {
    if (!deleteTarget || deleteInProgress.current) return
    deleteInProgress.current = true
    setIsDeleting(true)
    setDeleteError(null)
    setSuccessMessage(null)

    try {
      await deleteSession(deleteTarget.id)
      setSuccessMessage(`${deleteTarget.title} was deleted.`)
      setDeleteTarget(null)
      onRefresh?.()
    } catch (error) {
      setDeleteError(describeMutationError(error, 'deleted'))
    } finally {
      deleteInProgress.current = false
      setIsDeleting(false)
    }
  }

  return (
    <section aria-labelledby="sessions-manager-heading" className="space-y-5">
      <div className={`${CARD} flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6`}>
        <div className="flex items-start gap-3.5">
          <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-[#E20074]/10 text-[#E20074]">
            <Presentation size={20} aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#E20074]">Agenda workspace</p>
            <h2 id="sessions-manager-heading" className="mt-1 text-xl font-semibold tracking-tight text-slate-900">
              Sessions
            </h2>
            <p className="mt-1 text-sm leading-relaxed text-slate-500">
              {event
                ? `Schedule sessions for ${event.name} using ${timeZone || 'the event timezone'}.`
                : 'Select an event before managing sessions.'}
            </p>
          </div>
        </div>
        <div className="flex shrink-0 gap-2">
          <button
            type="button"
            onClick={onRefresh}
            disabled={isLoading || isRefreshing}
            className={`${BUTTON} border border-slate-200 bg-white text-slate-600 hover:bg-slate-50`}
          >
            <RefreshCw size={15} className={isRefreshing ? 'animate-spin' : ''} aria-hidden="true" />
            <span className="hidden sm:inline">{isRefreshing ? 'Refreshing…' : 'Refresh'}</span>
          </button>
          <button
            type="button"
            onClick={startCreate}
            disabled={!canManage || rooms.length === 0 || isCreating || Boolean(editingSession) || Boolean(deleteTarget)}
            className={`${BUTTON} bg-[#E20074] text-white shadow-sm shadow-[#E20074]/20 hover:bg-[#C40064]`}
          >
            <Plus size={16} aria-hidden="true" />
            Create session
          </button>
        </div>
      </div>

      {loadErrors.length > 0 ? (
        <div role="alert" className="flex flex-col gap-3 rounded-2xl border border-rose-200 bg-rose-50 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-2.5">
            <AlertCircle size={17} className="mt-0.5 shrink-0 text-rose-700" aria-hidden="true" />
            <div className="space-y-1">
              {loadErrors.map(({ resource, message }) => (
                <p key={resource} className="text-sm leading-relaxed text-rose-800">
                  <span className="font-semibold">{resource} could not be loaded:</span> {message}
                </p>
              ))}
            </div>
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

      {isCreating || editingSession ? (
        <SessionForm
          key={editingSession?.id ?? 'new'}
          session={editingSession}
          event={event}
          rooms={rooms}
          speakers={speakers}
          saving={isSaving}
          error={formError}
          onCancel={closeForm}
          onSubmit={saveSession}
        />
      ) : null}

      {!event ? (
        <div className={`${CARD} flex flex-col items-center px-6 py-12 text-center sm:py-16`}>
          <span className="grid size-14 place-items-center rounded-2xl bg-slate-100 text-slate-400">
            <CalendarDays size={25} aria-hidden="true" />
          </span>
          <h3 className="mt-4 text-base font-semibold text-slate-800">No event selected</h3>
          <p className="mt-1.5 max-w-sm text-sm leading-relaxed text-slate-500">
            Choose an event on the Dashboard before scheduling sessions.
          </p>
          <button
            type="button"
            onClick={() => onNavigate?.('dashboard')}
            className={`${BUTTON} mt-5 bg-[#E20074] text-white hover:bg-[#C40064]`}
          >
            Go to dashboard
          </button>
        </div>
      ) : null}

      {event && !isLoading && !sessionsError && sessions.length === 0 && !isCreating ? (
        <div className={`${CARD} flex flex-col items-center px-6 py-12 text-center sm:py-16`}>
          <span className="grid size-14 place-items-center rounded-2xl bg-slate-100 text-slate-400">
            <Presentation size={25} aria-hidden="true" />
          </span>
          <h3 className="mt-4 text-base font-semibold text-slate-800">No sessions scheduled</h3>
          <p className="mt-1.5 max-w-sm text-sm leading-relaxed text-slate-500">
            {rooms.length === 0
              ? `Add a room for ${event.name} before scheduling its first session.`
              : `Create the first session for ${event.name} to begin building the agenda.`}
          </p>
          {rooms.length === 0 ? (
            <button
              type="button"
              onClick={() => onNavigate?.('rooms')}
              className={`${BUTTON} mt-5 bg-[#E20074] text-white hover:bg-[#C40064]`}
            >
              Manage rooms
            </button>
          ) : (
            <button
              type="button"
              onClick={startCreate}
              disabled={!canManage}
              className={`${BUTTON} mt-5 bg-[#E20074] text-white hover:bg-[#C40064]`}
            >
              <Plus size={16} aria-hidden="true" />
              Create session
            </button>
          )}
        </div>
      ) : null}

      {event && sessions.length > 0 ? (
        <>
          <div className={`${CARD} grid gap-3 p-4 sm:grid-cols-[minmax(0,1fr)_minmax(12rem,0.65fr)_minmax(11rem,0.55fr)] sm:p-5`}>
            <div>
              <label htmlFor="session-search" className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Search sessions
              </label>
              <div className="relative">
                <Search size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" aria-hidden="true" />
                <input
                  id="session-search"
                  type="search"
                  value={search}
                  onChange={(eventChange) => setSearch(eventChange.target.value)}
                  className={`${FIELD} pl-10`}
                  placeholder="Search by title"
                />
              </div>
            </div>
            <div>
              <label htmlFor="session-room-filter" className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Filter by room
              </label>
              <select
                id="session-room-filter"
                value={roomFilter}
                onChange={(eventChange) => setRoomFilter(eventChange.target.value)}
                className={FIELD}
              >
                <option value="">All rooms</option>
                {rooms.map((room) => (
                  <option key={room.id} value={room.id}>
                    {room.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="session-date-filter" className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Filter by date
              </label>
              <input
                id="session-date-filter"
                type="date"
                value={dateFilter}
                onChange={(eventChange) => setDateFilter(eventChange.target.value)}
                className={FIELD}
              />
            </div>
          </div>

          {filteredSessions.length === 0 ? (
            <div className={`${CARD} flex flex-col items-center px-6 py-10 text-center`}>
              <Search size={22} className="text-slate-400" aria-hidden="true" />
              <h3 className="mt-3 text-base font-semibold text-slate-800">No matching sessions</h3>
              <p className="mt-1 text-sm text-slate-500">Adjust or clear the search and filters.</p>
              <button
                type="button"
                onClick={() => {
                  setSearch('')
                  setRoomFilter('')
                  setDateFilter('')
                }}
                className={`${BUTTON} mt-4 border border-slate-200 bg-white text-slate-600 hover:bg-slate-50`}
              >
                Clear filters
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="flex items-center justify-between px-1">
                <h3 className="text-sm font-semibold text-slate-700">Sessions for {event.name}</h3>
                <span className="text-xs text-slate-400">
                  {filteredSessions.length === sortedSessions.length
                    ? `${sortedSessions.length} total`
                    : `${filteredSessions.length} of ${sortedSessions.length}`}
                </span>
              </div>
              <ol className="space-y-3">
                {filteredSessions.map((session) => {
                  const dateLabel =
                    formatDate(session.start_time, timeZone, {
                      weekday: 'short',
                      day: 'numeric',
                      month: 'short',
                      year: 'numeric',
                    }) || 'Date to be confirmed'

                  return (
                    <li key={session.id}>
                      <article className={`${CARD} p-4 transition-colors sm:p-5`}>
                        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                          <div className="flex min-w-0 flex-1 gap-3.5">
                            <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-[#E20074]/10 text-[#E20074]">
                              <Clock3 size={19} aria-hidden="true" />
                            </span>
                            <div className="min-w-0 flex-1">
                              <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-medium text-slate-500">
                                <span className="inline-flex items-center gap-1.5">
                                  <CalendarDays size={13} aria-hidden="true" />
                                  {dateLabel}
                                </span>
                                <span aria-hidden="true">·</span>
                                <span className="tabular-nums">{formatTimeRange(session.start_time, session.end_time, timeZone)}</span>
                                <span>({timeZone})</span>
                              </p>
                              <h4 className="mt-1.5 break-words text-base font-semibold text-slate-900">{session.title}</h4>
                              <p className="mt-1.5 whitespace-pre-wrap break-words text-sm leading-relaxed text-slate-500">
                                {session.description || 'No description provided.'}
                              </p>
                              <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-slate-500">
                                <span className="inline-flex min-w-0 items-center gap-1.5">
                                  <DoorOpen size={13} className="shrink-0 text-slate-400" aria-hidden="true" />
                                  <span className="break-words">{session.room?.name || 'Room unavailable'}</span>
                                </span>
                                <span className="inline-flex min-w-0 items-center gap-1.5">
                                  <Mic size={13} className="shrink-0 text-slate-400" aria-hidden="true" />
                                  <span className="break-words">{session.speaker?.name || 'No speaker assigned'}</span>
                                </span>
                              </div>
                              <SessionMaterials session={session} />
                            </div>
                          </div>
                          <div className="flex shrink-0 gap-2 border-t border-slate-100 pt-3 lg:border-0 lg:pt-0">
                            <button
                              type="button"
                              onClick={() => startEdit(session)}
                              disabled={!canManage || isSaving || isDeleting || isCreating || Boolean(editingSession) || Boolean(deleteTarget)}
                              aria-label={`Edit ${session.title}`}
                              className={`${BUTTON} border border-slate-200 bg-white px-3 text-slate-600 hover:bg-slate-50`}
                            >
                              <Pencil size={15} aria-hidden="true" />
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setDeleteError(null)
                                setDeleteTarget(session)
                                setSuccessMessage(null)
                              }}
                              disabled={!canManage || isSaving || isDeleting || isCreating || Boolean(editingSession) || Boolean(deleteTarget)}
                              aria-label={`Delete ${session.title}`}
                              className={`${BUTTON} border border-rose-200 bg-white px-3 text-rose-700 hover:bg-rose-50`}
                            >
                              <Trash2 size={15} aria-hidden="true" />
                              Delete
                            </button>
                          </div>
                        </div>
                      </article>
                    </li>
                  )
                })}
              </ol>
            </div>
          )}
        </>
      ) : null}

      {deleteTarget ? (
        <DeleteConfirmation
          session={deleteTarget}
          deleting={isDeleting}
          error={deleteError}
          onCancel={() => {
            if (!deleteInProgress.current) {
              setDeleteTarget(null)
              setDeleteError(null)
            }
          }}
          onConfirm={confirmDelete}
        />
      ) : null}
    </section>
  )
}
