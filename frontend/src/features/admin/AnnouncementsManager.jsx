import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  AlertCircle,
  AlertOctagon,
  AlertTriangle,
  Bell,
  CalendarDays,
  Check,
  Clock,
  Megaphone,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  X,
} from 'lucide-react'

import {
  ANNOUNCEMENT_PRIORITIES,
  createAnnouncement,
  deleteAnnouncement,
  updateAnnouncement,
} from './adminApi.js'
import { formatDate, formatTime } from '../../services/datetime.js'

const CARD = 'rounded-2xl border border-slate-200/80 bg-white shadow-sm shadow-slate-200/50'
const FIELD =
  'mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-800 outline-none transition focus:border-[#E20074] focus:ring-2 focus:ring-[#E20074]/15'
const BUTTON =
  'inline-flex min-h-10 items-center justify-center gap-2 rounded-xl px-3.5 py-2 text-sm font-medium transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E20074] disabled:cursor-not-allowed disabled:opacity-55'

const TITLE_MAX_LENGTH = 200

/**
 * Priority stays recognisable without colour: each level always renders its own
 * icon and a text label, so the badge is readable in grayscale and by screen readers.
 */
const PRIORITY_META = {
  normal: {
    label: 'Normal',
    description: 'Routine update for attendees.',
    icon: Bell,
    badge: 'border-slate-200 bg-slate-100 text-slate-700',
    dot: 'text-slate-500',
  },
  important: {
    label: 'Important',
    description: 'Attendees should notice this soon.',
    icon: AlertTriangle,
    badge: 'border-amber-200 bg-amber-50 text-amber-800',
    dot: 'text-amber-600',
  },
  urgent: {
    label: 'Urgent',
    description: 'Immediate action or awareness needed.',
    icon: AlertOctagon,
    badge: 'border-rose-200 bg-rose-50 text-rose-800',
    dot: 'text-rose-600',
  },
}

function priorityMeta(priority) {
  return PRIORITY_META[priority] ?? PRIORITY_META.normal
}

function compareNewestFirst(a, b) {
  const createdA = new Date(a?.created_at).getTime()
  const createdB = new Date(b?.created_at).getTime()

  if (Number.isFinite(createdA) && Number.isFinite(createdB) && createdA !== createdB) return createdB - createdA

  return (Number(b?.id) || 0) - (Number(a?.id) || 0)
}

function validateAnnouncement(values) {
  const errors = {}
  const title = values.title.trim()
  const message = values.message.trim()

  if (!title) errors.title = 'Enter an announcement title.'
  else if (title.length > TITLE_MAX_LENGTH) {
    errors.title = `Announcement titles must be ${TITLE_MAX_LENGTH} characters or fewer.`
  }
  if (!message) errors.message = 'Enter the announcement message.'
  if (!ANNOUNCEMENT_PRIORITIES.includes(values.priority)) errors.priority = 'Choose a valid priority.'

  return errors
}

function describeMutationError(error, action) {
  if (error?.status === 401 || error?.code === 'unauthorized') {
    return 'Your admin session has ended. Sign in again to continue.'
  }
  if (error?.status === 404 || error?.code === 'not_found') {
    return 'This announcement no longer exists. Refresh the list and try again.'
  }
  if (error?.status === 409) {
    return 'This change conflicts with other event data. Refresh the list and try again.'
  }
  if (error?.status === 422 || error?.code === 'validation_error') {
    return error.message || 'The API rejected this announcement. Review the fields and try again.'
  }
  if (error?.code === 'network_error') {
    return 'We could not reach the SenseEvent server. Check your connection and try again.'
  }
  return error?.message || `The announcement could not be ${action}. Please try again.`
}

function PriorityBadge({ priority }) {
  const meta = priorityMeta(priority)
  const Icon = meta.icon

  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${meta.badge}`}
    >
      <Icon size={11} aria-hidden="true" />
      {meta.label}
    </span>
  )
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

function AnnouncementForm({ announcement, event, saving, error, onCancel, onSubmit }) {
  const [values, setValues] = useState(() => ({
    title: announcement?.title ?? '',
    message: announcement?.message ?? '',
    priority: ANNOUNCEMENT_PRIORITIES.includes(announcement?.priority) ? announcement.priority : 'normal',
  }))
  const [fieldErrors, setFieldErrors] = useState({})

  function updateField(name, value) {
    setValues((current) => ({ ...current, [name]: value }))
    setFieldErrors((current) => ({ ...current, [name]: undefined }))
  }

  function submitForm(submitEvent) {
    submitEvent.preventDefault()
    const errors = validateAnnouncement(values)
    setFieldErrors(errors)
    if (Object.keys(errors).length > 0) return

    onSubmit({
      event_id: event.id,
      title: values.title.trim(),
      message: values.message.trim(),
      priority: values.priority,
    })
  }

  return (
    <section
      aria-labelledby="announcement-form-heading"
      className={`${CARD} border-[#E20074]/20 p-4 ring-1 ring-[#E20074]/5 sm:p-5`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#E20074]">
            {announcement ? 'Update announcement' : 'New announcement'}
          </p>
          <h3 id="announcement-form-heading" className="mt-1 break-words text-base font-semibold text-slate-900">
            {announcement ? `Edit ${announcement.title}` : `Publish an announcement for ${event.name}`}
          </h3>
        </div>
        <button
          type="button"
          onClick={onCancel}
          disabled={saving}
          aria-label="Close announcement editor"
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

      <form className="mt-4 space-y-4" onSubmit={submitForm} noValidate>
        <div>
          <div className="flex items-baseline justify-between gap-2">
            <label htmlFor="announcement-title" className="text-sm font-medium text-slate-700">
              Title <span className="text-rose-600" aria-hidden="true">*</span>
            </label>
            <span className="text-xs text-slate-400 tabular-nums">
              {values.title.length}/{TITLE_MAX_LENGTH}
            </span>
          </div>
          <input
            id="announcement-title"
            name="title"
            value={values.title}
            onChange={(changeEvent) => updateField('title', changeEvent.target.value)}
            required
            maxLength={TITLE_MAX_LENGTH}
            aria-invalid={Boolean(fieldErrors.title)}
            aria-describedby={fieldErrors.title ? 'announcement-title-error' : undefined}
            className={FIELD}
            placeholder="Enter a short headline"
          />
          {fieldErrors.title ? (
            <p id="announcement-title-error" className="mt-1.5 text-xs text-rose-700">
              {fieldErrors.title}
            </p>
          ) : null}
        </div>

        <div>
          <label htmlFor="announcement-message" className="text-sm font-medium text-slate-700">
            Message <span className="text-rose-600" aria-hidden="true">*</span>
          </label>
          <textarea
            id="announcement-message"
            name="message"
            value={values.message}
            onChange={(changeEvent) => updateField('message', changeEvent.target.value)}
            required
            rows={4}
            aria-invalid={Boolean(fieldErrors.message)}
            aria-describedby={fieldErrors.message ? 'announcement-message-error' : 'announcement-message-help'}
            className={FIELD}
            placeholder="What should attendees know?"
          />
          {fieldErrors.message ? (
            <p id="announcement-message-error" className="mt-1.5 text-xs text-rose-700">
              {fieldErrors.message}
            </p>
          ) : (
            <p id="announcement-message-help" className="mt-1 text-xs text-slate-400">
              Shown to attendees as plain text.
            </p>
          )}
        </div>

        <fieldset aria-describedby={fieldErrors.priority ? 'announcement-priority-error' : undefined}>
          <legend className="text-sm font-medium text-slate-700">Priority</legend>
          <div className="mt-2 grid gap-2 sm:grid-cols-3">
            {ANNOUNCEMENT_PRIORITIES.map((priority) => {
              const meta = priorityMeta(priority)
              const Icon = meta.icon
              const isSelected = values.priority === priority

              return (
                <label
                  key={priority}
                  className={`flex cursor-pointer items-start gap-2.5 rounded-xl border p-3 transition-colors ${
                    isSelected
                      ? 'border-[#E20074] bg-[#E20074]/5 ring-1 ring-[#E20074]/20'
                      : 'border-slate-200 bg-white hover:border-slate-300'
                  }`}
                >
                  <input
                    type="radio"
                    name="priority"
                    value={priority}
                    checked={isSelected}
                    onChange={() => updateField('priority', priority)}
                    className="mt-0.5 size-4 shrink-0 accent-[#E20074]"
                  />
                  <span className="min-w-0">
                    <span className="flex items-center gap-1.5 text-sm font-medium text-slate-800">
                      <Icon size={14} className={`shrink-0 ${meta.dot}`} aria-hidden="true" />
                      {meta.label}
                    </span>
                    <span className="mt-0.5 block text-xs leading-relaxed text-slate-400">
                      {meta.description}
                    </span>
                  </span>
                </label>
              )
            })}
          </div>
          {fieldErrors.priority ? (
            <p id="announcement-priority-error" className="mt-1.5 text-xs text-rose-700">
              {fieldErrors.priority}
            </p>
          ) : null}
        </fieldset>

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
            {saving ? 'Saving…' : announcement ? 'Save changes' : 'Publish announcement'}
          </button>
        </div>
      </form>
    </section>
  )
}

function DeleteConfirmation({ announcement, deleting, error, onCancel, onConfirm }) {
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
        aria-labelledby="delete-announcement-heading"
        aria-describedby="delete-announcement-description"
        className={`${CARD} my-auto w-full max-w-md p-5 sm:p-6`}
      >
        <span className="grid size-11 place-items-center rounded-xl bg-rose-50 text-rose-700">
          <Trash2 size={20} aria-hidden="true" />
        </span>
        <h2 id="delete-announcement-heading" className="mt-4 break-words text-lg font-semibold text-slate-900">
          Delete “{announcement.title}”?
        </h2>
        <p id="delete-announcement-description" className="mt-2 text-sm leading-relaxed text-slate-500">
          This permanently removes the announcement from the attendee application.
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
            Keep announcement
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={deleting}
            className={`${BUTTON} bg-rose-600 text-white hover:bg-rose-700`}
          >
            {deleting ? (
              <RefreshCw size={16} className="animate-spin" aria-hidden="true" />
            ) : (
              <Trash2 size={16} aria-hidden="true" />
            )}
            {deleting ? 'Deleting…' : 'Delete announcement'}
          </button>
        </div>
      </section>
    </div>
  )
}

export default function AnnouncementsManager({
  event = null,
  announcements = [],
  announcementsError = null,
  isLoading = false,
  isRefreshing = false,
  onRefresh,
  onNavigate,
}) {
  const [search, setSearch] = useState('')
  const [priorityFilter, setPriorityFilter] = useState('all')
  const [isCreating, setIsCreating] = useState(false)
  const [editingAnnouncement, setEditingAnnouncement] = useState(null)
  const [isSaving, setIsSaving] = useState(false)
  const [formError, setFormError] = useState(null)
  const [deleteTarget, setDeleteTarget] = useState(null)
  const [isDeleting, setIsDeleting] = useState(false)
  const [deleteError, setDeleteError] = useState(null)
  const [successMessage, setSuccessMessage] = useState(null)
  const saveInProgress = useRef(false)
  const deleteInProgress = useRef(false)
  const timeZone = event?.timezone ?? ''

  const sortedAnnouncements = useMemo(() => announcements.slice().sort(compareNewestFirst), [announcements])

  const statistics = useMemo(() => {
    const byPriority = { normal: 0, important: 0, urgent: 0 }
    for (const announcement of sortedAnnouncements) {
      const priority = priorityMeta(announcement.priority).label.toLowerCase()
      if (Object.hasOwn(byPriority, priority)) byPriority[priority] += 1
    }
    return { total: sortedAnnouncements.length, ...byPriority }
  }, [sortedAnnouncements])

  const visibleAnnouncements = useMemo(() => {
    const term = search.trim().toLocaleLowerCase()
    return sortedAnnouncements.filter((announcement) => {
      if (priorityFilter !== 'all' && priorityMeta(announcement.priority).label.toLowerCase() !== priorityFilter) {
        return false
      }
      if (!term) return true
      return [announcement.title, announcement.message].some((value) =>
        String(value ?? '').toLocaleLowerCase().includes(term),
      )
    })
  }, [priorityFilter, search, sortedAnnouncements])

  const isBusy = isSaving || isDeleting
  const showSkeletons = isLoading && sortedAnnouncements.length === 0
  const filtersActive = priorityFilter !== 'all' || search.trim().length > 0

  function resetEditor() {
    setIsCreating(false)
    setEditingAnnouncement(null)
    setFormError(null)
  }

  function startCreate() {
    setEditingAnnouncement(null)
    setFormError(null)
    setDeleteError(null)
    setSuccessMessage(null)
    setIsCreating(true)
  }

  function startEdit(announcement) {
    setIsCreating(false)
    setFormError(null)
    setDeleteError(null)
    setSuccessMessage(null)
    setEditingAnnouncement(announcement)
  }

  const saveAnnouncement = useCallback(
    async (payload) => {
      if (saveInProgress.current || !event) return
      saveInProgress.current = true
      setIsSaving(true)
      setFormError(null)
      setSuccessMessage(null)

      try {
        if (editingAnnouncement) {
          // Full PUT: the writable fields only. `id` and `created_at` stay server-owned.
          await updateAnnouncement(editingAnnouncement.id, payload)
          setSuccessMessage(`“${payload.title}” was updated.`)
        } else {
          await createAnnouncement(payload)
          setSuccessMessage(`“${payload.title}” was published.`)
        }

        resetEditor()
        onRefresh?.()
      } catch (error) {
        setFormError(describeMutationError(error, editingAnnouncement ? 'updated' : 'published'))
      } finally {
        saveInProgress.current = false
        setIsSaving(false)
      }
    },
    [editingAnnouncement, event, onRefresh],
  )

  async function confirmDelete() {
    if (!deleteTarget || deleteInProgress.current) return
    deleteInProgress.current = true
    setIsDeleting(true)
    setDeleteError(null)
    setSuccessMessage(null)

    try {
      await deleteAnnouncement(deleteTarget.id)
      setSuccessMessage(`“${deleteTarget.title}” was deleted.`)
      setDeleteTarget(null)
      if (editingAnnouncement?.id === deleteTarget.id) resetEditor()
      onRefresh?.()
    } catch (error) {
      setDeleteError(describeMutationError(error, 'deleted'))
    } finally {
      deleteInProgress.current = false
      setIsDeleting(false)
    }
  }

  // Keep the keyboard accessible: Escape closes the editor or the confirmation.
  useEffect(() => {
    if (!deleteTarget && !isCreating && !editingAnnouncement) return undefined

    const handleKeyDown = (keyboardEvent) => {
      if (keyboardEvent.key !== 'Escape' || saveInProgress.current || deleteInProgress.current) return
      if (deleteTarget) {
        setDeleteTarget(null)
        setDeleteError(null)
        return
      }
      resetEditor()
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [deleteTarget, editingAnnouncement, isCreating])

  return (
    <section aria-labelledby="announcements-manager-heading" className="space-y-5">
      <div className={`${CARD} flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6`}>
        <div className="flex items-start gap-3.5">
          <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-[#E20074]/10 text-[#E20074]">
            <Megaphone size={20} aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#E20074]">
              Communication workspace
            </p>
            <h2 id="announcements-manager-heading" className="mt-1 text-xl font-semibold tracking-tight text-slate-900">
              Announcements
            </h2>
            <p className="mt-1 text-sm leading-relaxed text-slate-500">
              {event ? `Updates shown to attendees of ${event.name}.` : 'Select an event before publishing updates.'}
            </p>
          </div>
        </div>
        <div className="flex shrink-0 gap-2">
          <button
            type="button"
            onClick={onRefresh}
            disabled={isLoading || isRefreshing || isBusy}
            className={`${BUTTON} border border-slate-200 bg-white text-slate-600 hover:bg-slate-50`}
          >
            <RefreshCw size={15} className={isRefreshing ? 'animate-spin' : ''} aria-hidden="true" />
            <span className="hidden sm:inline">{isRefreshing ? 'Refreshing…' : 'Refresh'}</span>
          </button>
          <button
            type="button"
            onClick={startCreate}
            disabled={!event || isLoading || isBusy || isCreating || Boolean(editingAnnouncement) || Boolean(deleteTarget)}
            className={`${BUTTON} bg-[#E20074] text-white shadow-sm shadow-[#E20074]/20 hover:bg-[#C40064]`}
          >
            <Plus size={16} aria-hidden="true" />
            Create announcement
          </button>
        </div>
      </div>

      {announcementsError ? (
        <div
          role="alert"
          className="flex flex-col gap-3 rounded-2xl border border-rose-200 bg-rose-50 p-4 sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex items-start gap-2.5">
            <AlertCircle size={17} className="mt-0.5 shrink-0 text-rose-700" aria-hidden="true" />
            <p className="text-sm leading-relaxed text-rose-800">
              <span className="font-semibold">Announcements could not be loaded:</span> {announcementsError}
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
            Choose an event on the Dashboard before publishing announcements.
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
              label="Total announcements"
              value={statistics.total}
              icon={Megaphone}
              accent="bg-[#E20074]/10 text-[#E20074]"
              isLoading={showSkeletons}
              hint="Updates published for this event"
            />
            <StatTile
              label="Normal"
              value={statistics.normal}
              icon={Bell}
              accent="bg-slate-100 text-slate-500"
              isLoading={showSkeletons}
              hint="Routine updates"
            />
            <StatTile
              label="Important"
              value={statistics.important}
              icon={AlertTriangle}
              accent="bg-amber-500/10 text-amber-600"
              isLoading={showSkeletons}
              hint="Should be noticed soon"
            />
            <StatTile
              label="Urgent"
              value={statistics.urgent}
              icon={AlertOctagon}
              accent="bg-rose-500/10 text-rose-600"
              isLoading={showSkeletons}
              hint="Needs immediate attention"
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

          {isCreating || editingAnnouncement ? (
            <AnnouncementForm
              key={editingAnnouncement?.id ?? 'new'}
              announcement={editingAnnouncement}
              event={event}
              saving={isSaving}
              error={formError}
              onCancel={() => {
                if (!saveInProgress.current) resetEditor()
              }}
              onSubmit={saveAnnouncement}
            />
          ) : null}

          {!showSkeletons && !announcementsError && sortedAnnouncements.length === 0 && !isBusy && !isCreating && !editingAnnouncement ? (
            <div className={`${CARD} flex flex-col items-center px-6 py-12 text-center sm:py-16`}>
              <span className="grid size-14 place-items-center rounded-2xl bg-slate-100 text-slate-400">
                <Megaphone size={25} aria-hidden="true" />
              </span>
              <h3 className="mt-4 text-base font-semibold text-slate-800">No announcements yet</h3>
              <p className="mt-1.5 max-w-sm text-sm leading-relaxed text-slate-500">
                Publish the first update for {event.name}. Attendees see announcements newest first in the event app.
              </p>
              <button
                type="button"
                onClick={startCreate}
                disabled={isBusy}
                className={`${BUTTON} mt-5 bg-[#E20074] text-white hover:bg-[#C40064]`}
              >
                <Plus size={16} aria-hidden="true" />
                Create announcement
              </button>
            </div>
          ) : null}

          {!showSkeletons && sortedAnnouncements.length > 0 ? (
            <>
              <div className={`${CARD} grid gap-3 p-4 sm:grid-cols-[minmax(0,1fr)_minmax(11rem,0.5fr)] sm:p-5`}>
                <div>
                  <label
                    htmlFor="announcement-search"
                    className="text-xs font-semibold uppercase tracking-wide text-slate-500"
                  >
                    Search announcements
                  </label>
                  <div className="relative">
                    <Search
                      size={16}
                      className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
                      aria-hidden="true"
                    />
                    <input
                      id="announcement-search"
                      type="search"
                      value={search}
                      onChange={(changeEvent) => setSearch(changeEvent.target.value)}
                      className={`${FIELD} pl-10`}
                      placeholder="Search title or message"
                    />
                  </div>
                </div>
                <div>
                  <label
                    htmlFor="announcement-priority-filter"
                    className="text-xs font-semibold uppercase tracking-wide text-slate-500"
                  >
                    Filter by priority
                  </label>
                  <select
                    id="announcement-priority-filter"
                    value={priorityFilter}
                    onChange={(changeEvent) => setPriorityFilter(changeEvent.target.value)}
                    className={FIELD}
                  >
                    <option value="all">All priorities</option>
                    {ANNOUNCEMENT_PRIORITIES.map((priority) => (
                      <option key={priority} value={priority}>
                        {priorityMeta(priority).label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {visibleAnnouncements.length === 0 ? (
                <div className={`${CARD} flex flex-col items-center px-6 py-10 text-center`}>
                  <Search size={22} className="text-slate-400" aria-hidden="true" />
                  <h3 className="mt-3 text-base font-semibold text-slate-800">No matching announcements</h3>
                  <p className="mt-1 text-sm text-slate-500">Adjust or clear the search and priority filter.</p>
                  <button
                    type="button"
                    onClick={() => {
                      setSearch('')
                      setPriorityFilter('all')
                    }}
                    className={`${BUTTON} mt-4 border border-slate-200 bg-white text-slate-600 hover:bg-slate-50`}
                  >
                    Clear filters
                  </button>
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-baseline justify-between gap-2 px-1">
                    <h3 className="text-sm font-semibold text-slate-700">Announcements for {event.name}</h3>
                    <span className="text-xs text-slate-400">
                      {filtersActive
                        ? `${visibleAnnouncements.length} of ${sortedAnnouncements.length}`
                        : `${sortedAnnouncements.length} total · newest first`}
                    </span>
                  </div>
                  <ul className="space-y-3">
                    {visibleAnnouncements.map((announcement) => {
                      const meta = priorityMeta(announcement.priority)
                      const Icon = meta.icon
                      const createdDate = announcement.created_at
                        ? formatDate(announcement.created_at, timeZone, {
                            weekday: 'short',
                            day: 'numeric',
                            month: 'short',
                            year: 'numeric',
                          })
                        : ''
                      const createdTime = announcement.created_at ? formatTime(announcement.created_at, timeZone) : ''
                      const isEditing = editingAnnouncement?.id === announcement.id

                      return (
                        <li key={announcement.id}>
                          <article className={`${CARD} p-4 sm:p-5`}>
                            <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                              <div className="flex min-w-0 flex-1 gap-3.5">
                                <span className={`grid size-11 shrink-0 place-items-center rounded-xl bg-slate-50 ${meta.dot}`}>
                                  <Icon size={19} aria-hidden="true" />
                                </span>
                                <div className="min-w-0 flex-1">
                                  <div className="flex flex-wrap items-center gap-2">
                                    <PriorityBadge priority={announcement.priority} />
                                    {announcement.created_at ? (
                                      <span className="inline-flex items-center gap-1.5 text-xs text-slate-400">
                                        <Clock size={12} aria-hidden="true" />
                                        <span>
                                          {createdDate}
                                          {createdTime ? ` · ${createdTime}` : ''}
                                          {timeZone ? ` (${timeZone})` : ''}
                                        </span>
                                      </span>
                                    ) : null}
                                  </div>
                                  <h4 className="mt-1.5 break-words text-base font-semibold text-slate-900">
                                    {announcement.title}
                                  </h4>
                                  <p className="mt-1.5 whitespace-pre-wrap break-words text-sm leading-relaxed text-slate-500">
                                    {announcement.message}
                                  </p>
                                </div>
                              </div>
                              <div className="flex shrink-0 gap-2 border-t border-slate-100 pt-3 lg:border-0 lg:pt-0">
                                <button
                                  type="button"
                                  onClick={() => startEdit(announcement)}
                                  disabled={isBusy || isEditing || isCreating || Boolean(deleteTarget)}
                                  aria-label={`Edit ${announcement.title}`}
                                  className={`${BUTTON} border border-slate-200 bg-white px-3 text-slate-600 hover:bg-slate-50`}
                                >
                                  <Pencil size={15} aria-hidden="true" />
                                  Edit
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setDeleteError(null)
                                    setSuccessMessage(null)
                                    setDeleteTarget(announcement)
                                  }}
                                  disabled={isBusy || isEditing || isCreating || Boolean(deleteTarget)}
                                  aria-label={`Delete ${announcement.title}`}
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
                  </ul>
                </div>
              )}
            </>
          ) : null}
        </>
      )}

      {deleteTarget ? (
        <DeleteConfirmation
          announcement={deleteTarget}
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
