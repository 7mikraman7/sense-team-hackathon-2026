import { useMemo, useRef, useState } from 'react'
import {
  AlertCircle,
  Check,
  Mic,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  UserRound,
  X,
} from 'lucide-react'

import { createSpeaker, deleteSpeaker, updateSpeaker } from './adminApi.js'

const CARD = 'rounded-2xl border border-slate-200/80 bg-white shadow-sm shadow-slate-200/50'
const FIELD =
  'mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-800 outline-none transition focus:border-[#E20074] focus:ring-2 focus:ring-[#E20074]/15'
const BUTTON =
  'inline-flex min-h-10 items-center justify-center gap-2 rounded-xl px-3.5 py-2 text-sm font-medium transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E20074] disabled:cursor-not-allowed disabled:opacity-55'

function validate(values) {
  const errors = {}
  const name = values.name.trim()
  const photoUrl = values.photo_url.trim()

  if (!name) errors.name = 'Enter a speaker name.'
  else if (name.length > 200) errors.name = 'Speaker names must be 200 characters or fewer.'

  if (photoUrl) {
    try {
      const parsed = new URL(photoUrl)
      if (!['http:', 'https:'].includes(parsed.protocol) || !parsed.hostname) {
        errors.photo_url = 'Enter a valid HTTP or HTTPS URL.'
      } else if (photoUrl.length > 500) {
        errors.photo_url = 'Photo URLs must be 500 characters or fewer.'
      }
    } catch {
      errors.photo_url = 'Enter a valid HTTP or HTTPS URL.'
    }
  }

  return errors
}

function describeMutationError(error, action) {
  if (error?.status === 409 && error?.code === 'in_use') {
    return 'This speaker is linked to existing sessions. Reassign or remove the speaker from those sessions before deleting.'
  }
  if (error?.status === 401 || error?.code === 'unauthorized') {
    return 'Your admin session has ended. Sign in again to continue.'
  }
  if (error?.status === 404 || error?.code === 'not_found') {
    return 'This speaker no longer exists. Refresh the speaker list and try again.'
  }
  if (error?.status === 422 || error?.code === 'validation_error') {
    return error.message || 'Some speaker details are invalid. Review the fields and try again.'
  }
  if (error?.code === 'network_error') {
    return 'We could not reach the SenseEvent server. Check your connection and try again.'
  }
  return error?.message || `The speaker could not be ${action}. Please try again.`
}

function SpeakerForm({ speaker, saving, error, onCancel, onSubmit }) {
  const [values, setValues] = useState(() => ({
    name: speaker?.name ?? '',
    bio: speaker?.bio ?? '',
    photo_url: speaker?.photo_url ?? '',
  }))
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
      bio: values.bio.trim() || null,
      photo_url: values.photo_url.trim() || null,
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
      aria-labelledby="speaker-form-heading"
      className={`${CARD} border-[#E20074]/20 p-5 ring-1 ring-[#E20074]/5 sm:p-6`}
    >
      <div className="flex flex-col gap-1 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#E20074]">
            {speaker ? 'Update speaker details' : 'New speaker'}
          </p>
          <h2 id="speaker-form-heading" className="mt-1 text-lg font-semibold tracking-tight text-slate-900">
            {speaker ? `Edit ${speaker.name}` : 'Create a speaker'}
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
        <div>
          <label htmlFor="speaker-name" className="text-sm font-medium text-slate-700">
            Name <span className="text-rose-600" aria-hidden="true">*</span>
          </label>
          <input
            id="speaker-name"
            name="name"
            value={values.name}
            onChange={(event) => updateField('name', event.target.value)}
            autoComplete="name"
            required
            maxLength={200}
            aria-invalid={Boolean(fieldErrors.name)}
            aria-describedby={fieldErrors.name ? 'name-error' : undefined}
            className={FIELD}
            placeholder="Enter a speaker name"
          />
          {fieldError('name')}
        </div>

        <div>
          <label htmlFor="speaker-photo-url" className="text-sm font-medium text-slate-700">
            Photo URL <span className="text-xs font-normal text-slate-400">(optional)</span>
          </label>
          <input
            id="speaker-photo-url"
            name="photo_url"
            type="url"
            inputMode="url"
            value={values.photo_url}
            onChange={(event) => updateField('photo_url', event.target.value)}
            autoComplete="url"
            maxLength={500}
            aria-invalid={Boolean(fieldErrors.photo_url)}
            aria-describedby={fieldErrors.photo_url ? 'photo_url-error' : 'photo-url-help'}
            className={FIELD}
            placeholder="https://example.com/photo.jpg"
          />
          {fieldError('photo_url')}
          <p id="photo-url-help" className="mt-1.5 text-xs text-slate-400">
            Use an HTTP or HTTPS image link. File uploads are not supported.
          </p>
        </div>

        <div className="sm:col-span-2">
          <label htmlFor="speaker-bio" className="text-sm font-medium text-slate-700">
            Bio <span className="text-xs font-normal text-slate-400">(optional)</span>
          </label>
          <textarea
            id="speaker-bio"
            name="bio"
            value={values.bio}
            onChange={(event) => updateField('bio', event.target.value)}
            rows={4}
            className={FIELD}
            placeholder="Add a short speaker biography"
          />
        </div>

        <p className="text-xs leading-relaxed text-slate-400 sm:col-span-2">
          Speakers are shared across events and can be linked to sessions in the agenda.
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
            disabled={saving}
            className={`${BUTTON} bg-[#E20074] text-white shadow-sm shadow-[#E20074]/20 hover:bg-[#C40064]`}
          >
            {saving ? <RefreshCw size={16} className="animate-spin" aria-hidden="true" /> : <Check size={16} aria-hidden="true" />}
            {saving ? 'Saving…' : speaker ? 'Save changes' : 'Create speaker'}
          </button>
        </div>
      </form>
    </section>
  )
}

function SpeakerAvatar({ speaker }) {
  const initials = speaker.name
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join('')
  const [imageFailed, setImageFailed] = useState(false)

  if (speaker.photo_url && !imageFailed) {
    return (
      <img
        src={speaker.photo_url}
        alt={`${speaker.name}`}
        className="size-14 shrink-0 rounded-2xl border border-slate-200 object-cover"
        onError={() => setImageFailed(true)}
      />
    )
  }

  return (
    <span
      aria-label={`No photo available for ${speaker.name}`}
      className="grid size-14 shrink-0 place-items-center rounded-2xl bg-[#E20074]/10 text-sm font-semibold text-[#E20074]"
    >
      {initials || <UserRound size={20} aria-hidden="true" />}
    </span>
  )
}

function DeleteConfirmation({ speaker, deleting, error, onCancel, onConfirm }) {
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
        aria-labelledby="delete-speaker-heading"
        aria-describedby="delete-speaker-description"
        className={`${CARD} my-auto w-full max-w-md p-5 sm:p-6`}
      >
        <span className="grid size-11 place-items-center rounded-xl bg-rose-50 text-rose-700">
          <Trash2 size={20} aria-hidden="true" />
        </span>
        <h2 id="delete-speaker-heading" className="mt-4 text-lg font-semibold text-slate-900">
          Delete {speaker.name}?
        </h2>
        <p id="delete-speaker-description" className="mt-2 text-sm leading-relaxed text-slate-500">
          This permanently removes the speaker. Speakers linked to existing sessions cannot be deleted.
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
            Keep speaker
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={deleting}
            className={`${BUTTON} bg-rose-600 text-white hover:bg-rose-700`}
          >
            {deleting ? <RefreshCw size={16} className="animate-spin" aria-hidden="true" /> : <Trash2 size={16} aria-hidden="true" />}
            {deleting ? 'Deleting…' : 'Delete speaker'}
          </button>
        </div>
      </section>
    </div>
  )
}

export default function SpeakerManager({
  speakers = [],
  speakersError = null,
  isLoading = false,
  isRefreshing = false,
  onRefresh,
}) {
  const [search, setSearch] = useState('')
  const [editingSpeaker, setEditingSpeaker] = useState(null)
  const [isCreating, setIsCreating] = useState(false)
  const [isSaving, setIsSaving] = useState(false)
  const [formError, setFormError] = useState(null)
  const [successMessage, setSuccessMessage] = useState(null)
  const [deleteTarget, setDeleteTarget] = useState(null)
  const [isDeleting, setIsDeleting] = useState(false)
  const [deleteError, setDeleteError] = useState(null)
  const saveInProgress = useRef(false)
  const deleteInProgress = useRef(false)

  const filteredSpeakers = useMemo(() => {
    const term = search.trim().toLocaleLowerCase()
    if (!term) return speakers
    return speakers.filter((speaker) => speaker.name.toLocaleLowerCase().includes(term))
  }, [search, speakers])

  function startCreate() {
    setEditingSpeaker(null)
    setFormError(null)
    setSuccessMessage(null)
    setIsCreating(true)
  }

  function startEdit(speaker) {
    setIsCreating(false)
    setFormError(null)
    setSuccessMessage(null)
    setEditingSpeaker(speaker)
  }

  function closeForm() {
    if (saveInProgress.current) return
    setIsCreating(false)
    setEditingSpeaker(null)
    setFormError(null)
  }

  async function saveSpeaker(payload) {
    if (saveInProgress.current) return
    saveInProgress.current = true
    setIsSaving(true)
    setFormError(null)
    setSuccessMessage(null)

    try {
      if (editingSpeaker) {
        await updateSpeaker(editingSpeaker.id, payload)
        setSuccessMessage(`${payload.name} was updated.`)
      } else {
        await createSpeaker(payload)
        setSuccessMessage(`${payload.name} was created.`)
      }

      setEditingSpeaker(null)
      setIsCreating(false)
      onRefresh?.()
    } catch (error) {
      setFormError(describeMutationError(error, editingSpeaker ? 'updated' : 'created'))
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
      await deleteSpeaker(deleteTarget.id)
      setSuccessMessage(`${deleteTarget.name} was deleted.`)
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
    <section aria-labelledby="speakers-manager-heading" className="space-y-5">
      <div className={`${CARD} flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6`}>
        <div className="flex items-start gap-3.5">
          <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-[#E20074]/10 text-[#E20074]">
            <Mic size={20} aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#E20074]">People workspace</p>
            <h2 id="speakers-manager-heading" className="mt-1 text-xl font-semibold tracking-tight text-slate-900">
              Speakers
            </h2>
            <p className="mt-1 text-sm leading-relaxed text-slate-500">
              Manage the global speaker directory used by sessions across events.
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
            disabled={isCreating || Boolean(editingSpeaker) || Boolean(deleteTarget)}
            className={`${BUTTON} bg-[#E20074] text-white shadow-sm shadow-[#E20074]/20 hover:bg-[#C40064]`}
          >
            <Plus size={16} aria-hidden="true" />
            Create speaker
          </button>
        </div>
      </div>

      {speakersError ? (
        <div role="alert" className="flex flex-col gap-3 rounded-2xl border border-rose-200 bg-rose-50 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-2.5">
            <AlertCircle size={17} className="mt-0.5 shrink-0 text-rose-700" aria-hidden="true" />
            <div>
              <p className="text-sm font-semibold text-rose-900">Speakers could not be loaded</p>
              <p className="mt-1 text-sm text-rose-800">{speakersError}</p>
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

      {isCreating || editingSpeaker ? (
        <SpeakerForm
          key={editingSpeaker?.id ?? 'new'}
          speaker={editingSpeaker}
          saving={isSaving}
          error={formError}
          onCancel={closeForm}
          onSubmit={saveSpeaker}
        />
      ) : null}

      <div className={`${CARD} p-4 sm:p-5`}>
        <label htmlFor="speaker-search" className="sr-only">
          Search speakers by name
        </label>
        <div className="relative">
          <Search size={17} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" aria-hidden="true" />
          <input
            id="speaker-search"
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            className={`${FIELD} mt-0 pl-10 pr-10`}
            placeholder="Search speakers by name"
          />
          {search ? (
            <button
              type="button"
              onClick={() => setSearch('')}
              aria-label="Clear speaker search"
              className="absolute right-2 top-1/2 grid size-8 -translate-y-1/2 place-items-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            >
              <X size={16} aria-hidden="true" />
            </button>
          ) : null}
        </div>
      </div>

      {isLoading && speakers.length === 0 ? (
        <div className={`${CARD} p-6`} aria-label="Loading speakers">
          <div className="h-5 w-36 animate-pulse rounded bg-slate-100" />
          <div className="mt-5 grid gap-3 sm:grid-cols-2">
            {[0, 1, 2, 3].map((item) => (
              <div key={item} className="h-28 rounded-xl bg-slate-100" />
            ))}
          </div>
        </div>
      ) : null}

      {!isLoading && !speakersError && speakers.length === 0 ? (
        <div className={`${CARD} flex flex-col items-center px-6 py-12 text-center sm:py-16`}>
          <span className="grid size-14 place-items-center rounded-2xl bg-slate-100 text-slate-400">
            <Mic size={25} aria-hidden="true" />
          </span>
          <h3 className="mt-4 text-base font-semibold text-slate-800">No speakers yet</h3>
          <p className="mt-1.5 max-w-sm text-sm leading-relaxed text-slate-500">
            Create a speaker profile to make it available to sessions across your events.
          </p>
          {!isCreating ? (
            <button
              type="button"
              onClick={startCreate}
              className={`${BUTTON} mt-5 bg-[#E20074] text-white hover:bg-[#C40064]`}
            >
              <Plus size={16} aria-hidden="true" />
              Create speaker
            </button>
          ) : null}
        </div>
      ) : null}

      {!isLoading && !speakersError && speakers.length > 0 && filteredSpeakers.length === 0 ? (
        <div className={`${CARD} flex flex-col items-center px-6 py-12 text-center`}>
          <span className="grid size-12 place-items-center rounded-xl bg-slate-100 text-slate-400">
            <Search size={21} aria-hidden="true" />
          </span>
          <h3 className="mt-4 text-base font-semibold text-slate-800">No matching speakers</h3>
          <p className="mt-1.5 text-sm text-slate-500">Try another name or clear the search.</p>
          <button
            type="button"
            onClick={() => setSearch('')}
            className={`${BUTTON} mt-4 border border-slate-200 bg-white text-slate-600 hover:bg-slate-50`}
          >
            Clear search
          </button>
        </div>
      ) : null}

      {speakers.length > 0 && filteredSpeakers.length > 0 ? (
        <div className="space-y-3">
          <div className="flex items-center justify-between px-1">
            <h3 className="text-sm font-semibold text-slate-700">Speaker directory</h3>
            <span className="text-xs text-slate-400">
              {filteredSpeakers.length === speakers.length
                ? `${speakers.length} total`
                : `${filteredSpeakers.length} of ${speakers.length}`}
            </span>
          </div>
          <ul className="grid gap-3 sm:grid-cols-2">
            {filteredSpeakers.map((speaker) => (
              <li key={speaker.id}>
                <article className={`${CARD} h-full p-4 transition-colors sm:p-5`}>
                  <div className="flex h-full flex-col gap-4">
                    <div className="flex min-w-0 items-start gap-3.5">
                      <SpeakerAvatar key={`${speaker.id}-${speaker.photo_url ?? ''}`} speaker={speaker} />
                      <div className="min-w-0 flex-1">
                        <h4 className="break-words text-base font-semibold text-slate-900">{speaker.name}</h4>
                        <p className="mt-1 line-clamp-4 break-words text-sm leading-relaxed text-slate-500">
                          {speaker.bio || 'No biography provided.'}
                        </p>
                      </div>
                    </div>
                    <div className="mt-auto flex flex-wrap gap-2 border-t border-slate-100 pt-3 sm:justify-end">
                      <button
                        type="button"
                        onClick={() => startEdit(speaker)}
                        disabled={isSaving || isDeleting || isCreating || Boolean(editingSpeaker) || Boolean(deleteTarget)}
                        aria-label={`Edit ${speaker.name}`}
                        className={`${BUTTON} border border-slate-200 bg-white px-3 text-slate-600 hover:bg-slate-50`}
                      >
                        <Pencil size={15} aria-hidden="true" />
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setDeleteError(null)
                          setDeleteTarget(speaker)
                          setSuccessMessage(null)
                        }}
                        disabled={isSaving || isDeleting || isCreating || Boolean(editingSpeaker) || Boolean(deleteTarget)}
                        aria-label={`Delete ${speaker.name}`}
                        className={`${BUTTON} border border-rose-200 bg-white px-3 text-rose-700 hover:bg-rose-50`}
                      >
                        <Trash2 size={15} aria-hidden="true" />
                        Delete
                      </button>
                    </div>
                  </div>
                </article>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {deleteTarget ? (
        <DeleteConfirmation
          speaker={deleteTarget}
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
