import { useMemo, useState } from 'react'
import { AlertCircle, CalendarDays, Check, Clock3, MapPin, Pencil, Plus, RefreshCw, Trash2 } from 'lucide-react'

import { createEvent, deleteEvent, updateEvent } from './adminApi.js'
import { formatDateRange } from '../../services/datetime.js'

const CARD = 'rounded-2xl border border-slate-200/80 bg-white shadow-sm shadow-slate-200/50'
const FIELD =
  'mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-800 outline-none transition focus:border-[#E20074] focus:ring-2 focus:ring-[#E20074]/15'
const BUTTON =
  'inline-flex min-h-10 items-center justify-center gap-2 rounded-xl px-3.5 py-2 text-sm font-medium transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E20074] disabled:cursor-not-allowed disabled:opacity-55'

const TIME_ZONES = (() => {
  const supported = typeof Intl.supportedValuesOf === 'function' ? Intl.supportedValuesOf('timeZone') : []
  return ['UTC', ...supported]
})()

function localDateToday() {
  const now = new Date()
  const year = now.getFullYear()
  const month = String(now.getMonth() + 1).padStart(2, '0')
  const day = String(now.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function isValidDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const [year, month, day] = value.split('-').map(Number)
  const date = new Date(Date.UTC(year, month - 1, day))
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
}

function isValidTimeZone(value) {
  try {
    new Intl.DateTimeFormat('en', { timeZone: value }).format()
    return true
  } catch {
    return false
  }
}

function makeInitialValues(event = null) {
  const today = localDateToday()
  const browserTimeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'
  return {
    name: event?.name ?? '',
    start_date: event?.start_date ?? today,
    end_date: event?.end_date ?? today,
    timezone: event?.timezone ?? browserTimeZone,
    location: event?.location ?? '',
  }
}

function validate(values) {
  const errors = {}
  const name = values.name.trim()
  const startDate = values.start_date
  const endDate = values.end_date
  const timezone = values.timezone.trim()

  if (!name) errors.name = 'Enter an event name.'
  if (!isValidDate(startDate)) errors.start_date = 'Enter a valid start date.'
  if (!isValidDate(endDate)) errors.end_date = 'Enter a valid end date.'
  if (isValidDate(startDate) && isValidDate(endDate) && endDate < startDate) {
    errors.end_date = 'The end date must be on or after the start date.'
  }
  if (!timezone) errors.timezone = 'Enter an IANA timezone.'
  else if (!isValidTimeZone(timezone)) errors.timezone = 'Enter a valid IANA timezone, such as Europe/Prague.'

  return errors
}

function describeMutationError(error, action) {
  if (error?.status === 409 && error?.code === 'in_use') {
    return 'This event still has linked sessions, rooms, or announcements. Remove or move those records before deleting the event.'
  }
  if (error?.status === 401 || error?.code === 'unauthorized') {
    return 'Your admin session has ended. Sign in again to continue.'
  }
  if (error?.status === 422 || error?.code === 'validation_error') {
    return error.message || 'Some event details are invalid. Review the fields and try again.'
  }
  if (error?.code === 'network_error') {
    return 'We could not reach the SenseEvent server. Check your connection and try again.'
  }
  return error?.message || `The event could not be ${action}. Please try again.`
}

function EventForm({ event, saving, error, onCancel, onSubmit }) {
  const [values, setValues] = useState(() => makeInitialValues(event))
  const [fieldErrors, setFieldErrors] = useState({})

  function updateField(name, value) {
    setValues((current) => ({ ...current, [name]: value }))
    setFieldErrors((current) => ({ ...current, [name]: undefined }))
  }

  function submitForm(submitEvent) {
    submitEvent.preventDefault()
    const errors = validate(values)
    setFieldErrors(errors)
    if (Object.keys(errors).length > 0) return

    onSubmit({
      name: values.name.trim(),
      start_date: values.start_date,
      end_date: values.end_date,
      timezone: values.timezone.trim(),
      location: values.location.trim() || null,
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
      aria-labelledby="event-form-heading"
      className={`${CARD} border-[#E20074]/20 p-5 ring-1 ring-[#E20074]/5 sm:p-6`}
    >
      <div className="flex flex-col gap-1 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#E20074]">
            {event ? 'Update event details' : 'New event'}
          </p>
          <h2 id="event-form-heading" className="mt-1 text-lg font-semibold tracking-tight text-slate-900">
            {event ? `Edit ${event.name}` : 'Create an event'}
          </h2>
        </div>
        <p className="text-xs text-slate-400">Fields marked required must be completed.</p>
      </div>

      {error ? (
        <div role="alert" className="mt-4 flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 p-3.5">
          <AlertCircle size={17} className="mt-0.5 shrink-0 text-rose-700" aria-hidden="true" />
          <p className="text-sm leading-relaxed text-rose-800">{error}</p>
        </div>
      ) : null}

      <form className="mt-5 grid gap-4 sm:grid-cols-2" onSubmit={submitForm} noValidate>
        <div className="sm:col-span-2">
          <label htmlFor="event-name" className="text-sm font-medium text-slate-700">
            Event name <span className="text-rose-600" aria-hidden="true">*</span>
          </label>
          <input
            id="event-name"
            name="name"
            value={values.name}
            onChange={(eventChange) => updateField('name', eventChange.target.value)}
            autoComplete="off"
            required
            maxLength={200}
            aria-invalid={Boolean(fieldErrors.name)}
            aria-describedby={fieldErrors.name ? 'name-error' : undefined}
            className={FIELD}
            placeholder="Enter an event name"
          />
          {fieldError('name')}
        </div>

        <div>
          <label htmlFor="event-start-date" className="text-sm font-medium text-slate-700">
            Start date <span className="text-rose-600" aria-hidden="true">*</span>
          </label>
          <input
            id="event-start-date"
            name="start_date"
            type="date"
            value={values.start_date}
            onChange={(eventChange) => updateField('start_date', eventChange.target.value)}
            required
            aria-invalid={Boolean(fieldErrors.start_date)}
            aria-describedby={fieldErrors.start_date ? 'start_date-error' : undefined}
            className={FIELD}
          />
          {fieldError('start_date')}
        </div>

        <div>
          <label htmlFor="event-end-date" className="text-sm font-medium text-slate-700">
            End date <span className="text-rose-600" aria-hidden="true">*</span>
          </label>
          <input
            id="event-end-date"
            name="end_date"
            type="date"
            value={values.end_date}
            onChange={(eventChange) => updateField('end_date', eventChange.target.value)}
            required
            aria-invalid={Boolean(fieldErrors.end_date)}
            aria-describedby={fieldErrors.end_date ? 'end_date-error' : undefined}
            className={FIELD}
          />
          {fieldError('end_date')}
        </div>

        <div>
          <label htmlFor="event-timezone" className="text-sm font-medium text-slate-700">
            Timezone <span className="text-rose-600" aria-hidden="true">*</span>
          </label>
          <input
            id="event-timezone"
            name="timezone"
            value={values.timezone}
            onChange={(eventChange) => updateField('timezone', eventChange.target.value)}
            list="event-timezones"
            required
            maxLength={64}
            aria-invalid={Boolean(fieldErrors.timezone)}
            aria-describedby={fieldErrors.timezone ? 'timezone-error' : 'timezone-help'}
            className={FIELD}
            placeholder="e.g. Europe/Prague"
          />
          <datalist id="event-timezones">
            {TIME_ZONES.map((timezone) => (
              <option key={timezone} value={timezone} />
            ))}
          </datalist>
          {fieldError('timezone')}
          <p id="timezone-help" className="mt-1.5 text-xs text-slate-400">
            Choose a suggestion or enter any valid IANA timezone.
          </p>
        </div>

        <div>
          <label htmlFor="event-location" className="text-sm font-medium text-slate-700">
            Location <span className="text-xs font-normal text-slate-400">(optional)</span>
          </label>
          <input
            id="event-location"
            name="location"
            value={values.location}
            onChange={(eventChange) => updateField('location', eventChange.target.value)}
            autoComplete="street-address"
            maxLength={300}
            className={FIELD}
            placeholder="Venue or location"
          />
        </div>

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
            disabled={saving}
            className={`${BUTTON} bg-[#E20074] text-white shadow-sm shadow-[#E20074]/20 hover:bg-[#C40064]`}
          >
            {saving ? <RefreshCw size={16} className="animate-spin" aria-hidden="true" /> : <Check size={16} aria-hidden="true" />}
            {saving ? 'Saving…' : event ? 'Save changes' : 'Create event'}
          </button>
        </div>
      </form>
    </section>
  )
}

function DeleteConfirmation({ event, deleting, error, onCancel, onConfirm }) {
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
        aria-labelledby="delete-event-heading"
        aria-describedby="delete-event-description"
        className={`${CARD} my-auto w-full max-w-md p-5 sm:p-6`}
      >
        <span className="grid size-11 place-items-center rounded-xl bg-rose-50 text-rose-700">
          <Trash2 size={20} aria-hidden="true" />
        </span>
        <h2 id="delete-event-heading" className="mt-4 text-lg font-semibold text-slate-900">
          Delete {event.name}?
        </h2>
        <p id="delete-event-description" className="mt-2 text-sm leading-relaxed text-slate-500">
          This permanently removes the event. Events with linked sessions, rooms, or announcements cannot be deleted.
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
            Keep event
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={deleting}
            className={`${BUTTON} bg-rose-600 text-white hover:bg-rose-700`}
          >
            {deleting ? <RefreshCw size={16} className="animate-spin" aria-hidden="true" /> : <Trash2 size={16} aria-hidden="true" />}
            {deleting ? 'Deleting…' : 'Delete event'}
          </button>
        </div>
      </section>
    </div>
  )
}

export default function EventManager({
  events = [],
  eventsError = null,
  isLoading = false,
  isRefreshing = false,
  selectedEventId = null,
  onSelectEvent,
  onRefresh,
}) {
  const [editingEvent, setEditingEvent] = useState(null)
  const [isCreating, setIsCreating] = useState(false)
  const [isSaving, setIsSaving] = useState(false)
  const [formError, setFormError] = useState(null)
  const [mutationError, setMutationError] = useState(null)
  const [successMessage, setSuccessMessage] = useState(null)
  const [deleteTarget, setDeleteTarget] = useState(null)
  const [isDeleting, setIsDeleting] = useState(false)
  const [deleteError, setDeleteError] = useState(null)

  const sortedEvents = useMemo(
    () => events.slice().sort((a, b) => String(a?.start_date ?? '').localeCompare(String(b?.start_date ?? '')) || String(a?.name ?? '').localeCompare(String(b?.name ?? ''))),
    [events],
  )

  function startCreate() {
    setEditingEvent(null)
    setFormError(null)
    setMutationError(null)
    setSuccessMessage(null)
    setIsCreating(true)
  }

  function startEdit(event) {
    setIsCreating(false)
    setFormError(null)
    setMutationError(null)
    setSuccessMessage(null)
    setEditingEvent(event)
  }

  function closeForm() {
    if (isSaving) return
    setIsCreating(false)
    setEditingEvent(null)
    setFormError(null)
  }

  async function saveEvent(payload) {
    setIsSaving(true)
    setFormError(null)
    setMutationError(null)
    setSuccessMessage(null)

    try {
      if (editingEvent) {
        await updateEvent(editingEvent.id, payload)
        setSuccessMessage(`${payload.name} was updated.`)
      } else {
        const created = await createEvent(payload)
        if (created?.id !== undefined && created?.id !== null) onSelectEvent?.(created.id)
        setSuccessMessage(`${payload.name} was created.`)
      }

      setEditingEvent(null)
      setIsCreating(false)
      onRefresh?.()
    } catch (error) {
      setFormError(describeMutationError(error, editingEvent ? 'updated' : 'created'))
    } finally {
      setIsSaving(false)
    }
  }

  async function confirmDelete() {
    if (!deleteTarget || isDeleting) return
    setIsDeleting(true)
    setDeleteError(null)
    setMutationError(null)
    setSuccessMessage(null)

    try {
      await deleteEvent(deleteTarget.id)
      setSuccessMessage(`${deleteTarget.name} was deleted.`)
      setDeleteTarget(null)
      onRefresh?.()
    } catch (error) {
      setDeleteError(describeMutationError(error, 'deleted'))
    } finally {
      setIsDeleting(false)
    }
  }

  return (
    <section aria-labelledby="events-manager-heading" className="space-y-5">
      <div className={`${CARD} flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6`}>
        <div className="flex items-start gap-3.5">
          <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-[#E20074]/10 text-[#E20074]">
            <CalendarDays size={20} aria-hidden="true" />
          </span>
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#E20074]">Event workspace</p>
            <h2 id="events-manager-heading" className="mt-1 text-xl font-semibold tracking-tight text-slate-900">
              Events
            </h2>
            <p className="mt-1 text-sm leading-relaxed text-slate-500">
              Create and maintain event details. Select an event to update the dashboard context.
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
            disabled={isCreating || Boolean(editingEvent) || Boolean(deleteTarget)}
            className={`${BUTTON} bg-[#E20074] text-white shadow-sm shadow-[#E20074]/20 hover:bg-[#C40064]`}
          >
            <Plus size={16} aria-hidden="true" />
            Create event
          </button>
        </div>
      </div>

      {eventsError ? (
        <div role="alert" className="flex flex-col gap-3 rounded-2xl border border-rose-200 bg-rose-50 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-2.5">
            <AlertCircle size={17} className="mt-0.5 shrink-0 text-rose-700" aria-hidden="true" />
            <div>
              <p className="text-sm font-semibold text-rose-900">Events could not be loaded</p>
              <p className="mt-1 text-sm text-rose-800">{eventsError}</p>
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

      {mutationError ? (
        <div role="alert" className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 p-3.5">
          <AlertCircle size={17} className="mt-0.5 shrink-0 text-rose-700" aria-hidden="true" />
          <p className="text-sm leading-relaxed text-rose-800">{mutationError}</p>
        </div>
      ) : null}

      {successMessage ? (
        <div role="status" className="flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 p-3.5">
          <Check size={17} className="mt-0.5 shrink-0 text-emerald-700" aria-hidden="true" />
          <p className="text-sm leading-relaxed text-emerald-800">{successMessage}</p>
        </div>
      ) : null}

      {isCreating || editingEvent ? (
        <EventForm
          key={editingEvent?.id ?? 'new'}
          event={editingEvent}
          saving={isSaving}
          error={formError}
          onCancel={closeForm}
          onSubmit={saveEvent}
        />
      ) : null}

      {isLoading && events.length === 0 ? (
        <div className={`${CARD} p-6`} aria-label="Loading events">
          <div className="h-5 w-36 animate-pulse rounded bg-slate-100" />
          <div className="mt-5 space-y-3">
            {[0, 1, 2].map((item) => (
              <div key={item} className="h-24 animate-pulse rounded-xl bg-slate-100" />
            ))}
          </div>
        </div>
      ) : null}

      {!isLoading && sortedEvents.length === 0 ? (
        <div className={`${CARD} flex flex-col items-center px-6 py-12 text-center sm:py-16`}>
          <span className="grid size-14 place-items-center rounded-2xl bg-slate-100 text-slate-400">
            <CalendarDays size={25} aria-hidden="true" />
          </span>
          <h3 className="mt-4 text-base font-semibold text-slate-800">No events yet</h3>
          <p className="mt-1.5 max-w-sm text-sm leading-relaxed text-slate-500">
            Create an event to start organizing its schedule, venue and announcements.
          </p>
          {!isCreating ? (
            <button
              type="button"
              onClick={startCreate}
              className={`${BUTTON} mt-5 bg-[#E20074] text-white hover:bg-[#C40064]`}
            >
              <Plus size={16} aria-hidden="true" />
              Create event
            </button>
          ) : null}
        </div>
      ) : null}

      {sortedEvents.length > 0 ? (
        <div className="space-y-3">
          <div className="flex items-center justify-between px-1">
            <h3 className="text-sm font-semibold text-slate-700">All events</h3>
            <span className="text-xs text-slate-400">{sortedEvents.length} total</span>
          </div>
          <ul className="space-y-3">
            {sortedEvents.map((event) => {
              const isSelected = String(event.id) === String(selectedEventId)
              return (
                <li key={event.id}>
                  <article
                    className={`${CARD} p-4 transition-colors sm:p-5 ${
                      isSelected ? 'border-[#E20074]/35 ring-1 ring-[#E20074]/10' : ''
                    }`}
                  >
                    <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h4 className="break-words text-base font-semibold text-slate-900">{event.name}</h4>
                          {isSelected ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-[#E20074]/10 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.1em] text-[#B90060]">
                              <Check size={12} aria-hidden="true" />
                              Current event
                            </span>
                          ) : null}
                        </div>
                        <div className="mt-3 flex flex-col gap-2 text-sm text-slate-500 sm:flex-row sm:flex-wrap sm:gap-x-5">
                          <span className="inline-flex items-center gap-2">
                            <CalendarDays size={15} className="shrink-0 text-slate-400" aria-hidden="true" />
                            <span>{formatDateRange(event.start_date, event.end_date, event.timezone) || 'Dates to be confirmed'}</span>
                          </span>
                          <span className="inline-flex min-w-0 items-center gap-2">
                            <MapPin size={15} className="shrink-0 text-slate-400" aria-hidden="true" />
                            <span className="break-words">{event.location || 'Location to be confirmed'}</span>
                          </span>
                          <span className="inline-flex items-center gap-2">
                            <Clock3 size={15} className="shrink-0 text-slate-400" aria-hidden="true" />
                            <span>{event.timezone}</span>
                          </span>
                        </div>
                      </div>
                      <div className="flex shrink-0 flex-wrap gap-2 sm:justify-end">
                        {!isSelected ? (
                          <button
                            type="button"
                            onClick={() => onSelectEvent?.(event.id)}
                            className={`${BUTTON} border border-slate-200 bg-white text-slate-600 hover:border-[#E20074]/35 hover:text-[#C40064]`}
                          >
                            Use this event
                          </button>
                        ) : null}
                        <button
                          type="button"
                          onClick={() => startEdit(event)}
                          disabled={isSaving || isDeleting || isCreating || Boolean(editingEvent) || Boolean(deleteTarget)}
                          aria-label={`Edit ${event.name}`}
                          className={`${BUTTON} border border-slate-200 bg-white px-3 text-slate-600 hover:bg-slate-50`}
                        >
                          <Pencil size={15} aria-hidden="true" />
                          <span className="sm:hidden">Edit</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setDeleteError(null)
                            setDeleteTarget(event)
                            setMutationError(null)
                            setSuccessMessage(null)
                          }}
                          disabled={isSaving || isDeleting || isCreating || Boolean(editingEvent) || Boolean(deleteTarget)}
                          aria-label={`Delete ${event.name}`}
                          className={`${BUTTON} border border-rose-200 bg-white px-3 text-rose-700 hover:bg-rose-50`}
                        >
                          <Trash2 size={15} aria-hidden="true" />
                          <span className="sm:hidden">Delete</span>
                        </button>
                      </div>
                    </div>
                  </article>
                </li>
              )
            })}
          </ul>
        </div>
      ) : null}

      {deleteTarget ? (
        <DeleteConfirmation
          event={deleteTarget}
          deleting={isDeleting}
          error={deleteError}
          onCancel={() => {
            if (!isDeleting) {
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
