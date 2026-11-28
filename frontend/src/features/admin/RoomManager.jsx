import { useState } from 'react'
import { AlertCircle, Check, DoorOpen, MapPin, Pencil, Plus, RefreshCw, Trash2 } from 'lucide-react'

import { createRoom, deleteRoom, updateRoom } from './adminApi.js'

const CARD = 'rounded-2xl border border-slate-200/80 bg-white shadow-sm shadow-slate-200/50'
const FIELD =
  'mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-800 outline-none transition focus:border-[#E20074] focus:ring-2 focus:ring-[#E20074]/15'
const BUTTON =
  'inline-flex min-h-10 items-center justify-center gap-2 rounded-xl px-3.5 py-2 text-sm font-medium transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E20074] disabled:cursor-not-allowed disabled:opacity-55'

function describeMutationError(error, action) {
  if (error?.status === 409 && error?.code === 'in_use') {
    return 'This room is referenced by existing sessions. Move or delete those sessions before deleting the room.'
  }
  if (error?.status === 401 || error?.code === 'unauthorized') {
    return 'Your admin session has ended. Sign in again to continue.'
  }
  if (error?.status === 404 || error?.code === 'not_found') {
    return 'This room no longer exists. Refresh the room list and try again.'
  }
  if (error?.status === 422 || error?.code === 'validation_error') {
    return error.message || 'Some room details are invalid. Review the fields and try again.'
  }
  if (error?.code === 'network_error') {
    return 'We could not reach the SenseEvent server. Check your connection and try again.'
  }
  return error?.message || `The room could not be ${action}. Please try again.`
}

function RoomForm({ room, eventId, eventName, saving, error, onCancel, onSubmit }) {
  const [name, setName] = useState(room?.name ?? '')
  const [location, setLocation] = useState(room?.location ?? '')
  const [nameError, setNameError] = useState('')

  function submitForm(submitEvent) {
    submitEvent.preventDefault()
    const trimmedName = name.trim()

    if (!trimmedName) {
      setNameError('Enter a room name.')
      return
    }

    setNameError('')
    onSubmit({
      name: trimmedName,
      location: location.trim() || null,
      event_id: eventId,
    })
  }

  return (
    <section
      aria-labelledby="room-form-heading"
      className={`${CARD} border-[#E20074]/20 p-5 ring-1 ring-[#E20074]/5 sm:p-6`}
    >
      <div className="flex flex-col gap-1 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#E20074]">
            {room ? 'Update room details' : 'New room'}
          </p>
          <h2 id="room-form-heading" className="mt-1 text-lg font-semibold tracking-tight text-slate-900">
            {room ? `Edit ${room.name}` : 'Create a room'}
          </h2>
        </div>
        <p className="text-xs text-slate-400">For {eventName}</p>
      </div>

      {error ? (
        <div role="alert" className="mt-4 flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 p-3.5">
          <AlertCircle size={17} className="mt-0.5 shrink-0 text-rose-700" aria-hidden="true" />
          <p className="text-sm leading-relaxed text-rose-800">{error}</p>
        </div>
      ) : null}

      <form className="mt-5 grid gap-4 sm:grid-cols-2" onSubmit={submitForm} noValidate>
        <div>
          <label htmlFor="room-name" className="text-sm font-medium text-slate-700">
            Room name <span className="text-rose-600" aria-hidden="true">*</span>
          </label>
          <input
            id="room-name"
            name="name"
            value={name}
            onChange={(event) => {
              setName(event.target.value)
              setNameError('')
            }}
            autoComplete="off"
            maxLength={200}
            required
            aria-invalid={Boolean(nameError)}
            aria-describedby={nameError ? 'room-name-error' : undefined}
            className={FIELD}
            placeholder="Enter a room name"
          />
          {nameError ? (
            <p id="room-name-error" className="mt-1.5 text-xs text-rose-700">
              {nameError}
            </p>
          ) : null}
        </div>

        <div>
          <label htmlFor="room-location" className="text-sm font-medium text-slate-700">
            Location <span className="text-xs font-normal text-slate-400">(optional)</span>
          </label>
          <input
            id="room-location"
            name="location"
            value={location}
            onChange={(event) => setLocation(event.target.value)}
            autoComplete="off"
            maxLength={300}
            className={FIELD}
            placeholder="Building, floor or area"
          />
        </div>

        <p className="text-xs leading-relaxed text-slate-400 sm:col-span-2">
          This room will be assigned to {eventName}. To manage rooms for another event, change the selected event on the
          Dashboard first.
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
            {saving ? 'Saving…' : room ? 'Save changes' : 'Create room'}
          </button>
        </div>
      </form>
    </section>
  )
}

function DeleteConfirmation({ room, deleting, error, onCancel, onConfirm }) {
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
        aria-labelledby="delete-room-heading"
        aria-describedby="delete-room-description"
        className={`${CARD} my-auto w-full max-w-md p-5 sm:p-6`}
      >
        <span className="grid size-11 place-items-center rounded-xl bg-rose-50 text-rose-700">
          <Trash2 size={20} aria-hidden="true" />
        </span>
        <h2 id="delete-room-heading" className="mt-4 text-lg font-semibold text-slate-900">
          Delete {room.name}?
        </h2>
        <p id="delete-room-description" className="mt-2 text-sm leading-relaxed text-slate-500">
          This permanently removes the room. A room referenced by existing sessions cannot be deleted.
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
            Keep room
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={deleting}
            className={`${BUTTON} bg-rose-600 text-white hover:bg-rose-700`}
          >
            {deleting ? <RefreshCw size={16} className="animate-spin" aria-hidden="true" /> : <Trash2 size={16} aria-hidden="true" />}
            {deleting ? 'Deleting…' : 'Delete room'}
          </button>
        </div>
      </section>
    </div>
  )
}

export default function RoomManager({
  event = null,
  rooms = [],
  roomError = null,
  isLoading = false,
  isRefreshing = false,
  onRefresh,
  onNavigate,
}) {
  const [editingRoom, setEditingRoom] = useState(null)
  const [isCreating, setIsCreating] = useState(false)
  const [isSaving, setIsSaving] = useState(false)
  const [formError, setFormError] = useState(null)
  const [successMessage, setSuccessMessage] = useState(null)
  const [deleteTarget, setDeleteTarget] = useState(null)
  const [isDeleting, setIsDeleting] = useState(false)
  const [deleteError, setDeleteError] = useState(null)

  const eventId = event?.id ?? null
  const eventName = event?.name || 'the selected event'

  function startCreate() {
    setEditingRoom(null)
    setFormError(null)
    setSuccessMessage(null)
    setIsCreating(true)
  }

  function startEdit(room) {
    setIsCreating(false)
    setFormError(null)
    setSuccessMessage(null)
    setEditingRoom(room)
  }

  function closeForm() {
    if (isSaving) return
    setIsCreating(false)
    setEditingRoom(null)
    setFormError(null)
  }

  async function saveRoom(payload) {
    setIsSaving(true)
    setFormError(null)
    setSuccessMessage(null)

    try {
      if (editingRoom) {
        await updateRoom(editingRoom.id, payload)
        setSuccessMessage(`${payload.name} was updated.`)
      } else {
        await createRoom(payload)
        setSuccessMessage(`${payload.name} was created.`)
      }

      setEditingRoom(null)
      setIsCreating(false)
      onRefresh?.()
    } catch (error) {
      setFormError(describeMutationError(error, editingRoom ? 'updated' : 'created'))
    } finally {
      setIsSaving(false)
    }
  }

  async function confirmDelete() {
    if (!deleteTarget || isDeleting) return
    setIsDeleting(true)
    setDeleteError(null)
    setSuccessMessage(null)

    try {
      await deleteRoom(deleteTarget.id)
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
    <section aria-labelledby="rooms-manager-heading" className="space-y-5">
      <div className={`${CARD} flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6`}>
        <div className="flex items-start gap-3.5">
          <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-[#E20074]/10 text-[#E20074]">
            <DoorOpen size={20} aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#E20074]">Venue workspace</p>
            <h2 id="rooms-manager-heading" className="mt-1 text-xl font-semibold tracking-tight text-slate-900">
              Rooms
            </h2>
            <p className="mt-1 text-sm leading-relaxed text-slate-500">
              {event ? `Manage venue rooms for ${eventName}.` : 'Select an event to manage its rooms.'}
            </p>
          </div>
        </div>
        <div className="flex shrink-0 gap-2">
          <button
            type="button"
            onClick={onRefresh}
            disabled={!event || isLoading || isRefreshing}
            className={`${BUTTON} border border-slate-200 bg-white text-slate-600 hover:bg-slate-50`}
          >
            <RefreshCw size={15} className={isRefreshing ? 'animate-spin' : ''} aria-hidden="true" />
            <span className="hidden sm:inline">{isRefreshing ? 'Refreshing…' : 'Refresh'}</span>
          </button>
          <button
            type="button"
            onClick={startCreate}
            disabled={!event || isCreating || Boolean(editingRoom) || Boolean(deleteTarget)}
            className={`${BUTTON} bg-[#E20074] text-white shadow-sm shadow-[#E20074]/20 hover:bg-[#C40064]`}
          >
            <Plus size={16} aria-hidden="true" />
            Create room
          </button>
        </div>
      </div>

      {roomError ? (
        <div role="alert" className="flex flex-col gap-3 rounded-2xl border border-rose-200 bg-rose-50 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-2.5">
            <AlertCircle size={17} className="mt-0.5 shrink-0 text-rose-700" aria-hidden="true" />
            <div>
              <p className="text-sm font-semibold text-rose-900">Rooms could not be loaded</p>
              <p className="mt-1 text-sm text-rose-800">{roomError}</p>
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

      {isCreating || editingRoom ? (
        <RoomForm
          key={editingRoom?.id ?? 'new'}
          room={editingRoom}
          eventId={eventId}
          eventName={eventName}
          saving={isSaving}
          error={formError}
          onCancel={closeForm}
          onSubmit={saveRoom}
        />
      ) : null}

      {isLoading && event && rooms.length === 0 ? (
        <div className={`${CARD} p-6`} aria-label="Loading rooms">
          <div className="h-5 w-36 animate-pulse rounded bg-slate-100" />
          <div className="mt-5 space-y-3">
            {[0, 1, 2].map((item) => (
              <div key={item} className="h-24 animate-pulse rounded-xl bg-slate-100" />
            ))}
          </div>
        </div>
      ) : null}

      {!event ? (
        <div className={`${CARD} flex flex-col items-center px-6 py-12 text-center sm:py-16`}>
          <span className="grid size-14 place-items-center rounded-2xl bg-slate-100 text-slate-400">
            <DoorOpen size={25} aria-hidden="true" />
          </span>
          <h3 className="mt-4 text-base font-semibold text-slate-800">No event selected</h3>
          <p className="mt-1.5 max-w-sm text-sm leading-relaxed text-slate-500">
            Create an event or choose one from the Dashboard before adding rooms.
          </p>
          <button
            type="button"
            onClick={() => onNavigate?.('events')}
            className={`${BUTTON} mt-5 bg-[#E20074] text-white hover:bg-[#C40064]`}
          >
            View events
          </button>
        </div>
      ) : null}

      {event && !isLoading && !roomError && rooms.length === 0 ? (
        <div className={`${CARD} flex flex-col items-center px-6 py-12 text-center sm:py-16`}>
          <span className="grid size-14 place-items-center rounded-2xl bg-slate-100 text-slate-400">
            <DoorOpen size={25} aria-hidden="true" />
          </span>
          <h3 className="mt-4 text-base font-semibold text-slate-800">No rooms configured</h3>
          <p className="mt-1.5 max-w-sm text-sm leading-relaxed text-slate-500">
            Add the first room for {eventName} to make it available to the event agenda.
          </p>
          {!isCreating ? (
            <button
              type="button"
              onClick={startCreate}
              className={`${BUTTON} mt-5 bg-[#E20074] text-white hover:bg-[#C40064]`}
            >
              <Plus size={16} aria-hidden="true" />
              Create room
            </button>
          ) : null}
        </div>
      ) : null}

      {event && rooms.length > 0 ? (
        <div className="space-y-3">
          <div className="flex items-center justify-between px-1">
            <h3 className="text-sm font-semibold text-slate-700">Rooms for {eventName}</h3>
            <span className="text-xs text-slate-400">{rooms.length} total</span>
          </div>
          <ul className="space-y-3">
            {rooms.map((room) => (
              <li key={room.id}>
                <article className={`${CARD} p-4 transition-colors sm:p-5`}>
                  <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex min-w-0 items-start gap-3.5">
                      <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-slate-100 text-slate-500">
                        <DoorOpen size={19} aria-hidden="true" />
                      </span>
                      <div className="min-w-0">
                        <h4 className="break-words text-base font-semibold text-slate-900">{room.name}</h4>
                        <p className="mt-1 inline-flex min-w-0 items-start gap-2 text-sm text-slate-500">
                          <MapPin size={15} className="mt-0.5 shrink-0 text-slate-400" aria-hidden="true" />
                          <span className="break-words">{room.location || 'Location not set'}</span>
                        </p>
                      </div>
                    </div>
                    <div className="flex shrink-0 flex-wrap gap-2 sm:justify-end">
                      <button
                        type="button"
                        onClick={() => startEdit(room)}
                        disabled={isSaving || isDeleting || isCreating || Boolean(editingRoom) || Boolean(deleteTarget)}
                        aria-label={`Edit ${room.name}`}
                        className={`${BUTTON} border border-slate-200 bg-white px-3 text-slate-600 hover:bg-slate-50`}
                      >
                        <Pencil size={15} aria-hidden="true" />
                        <span className="sm:hidden">Edit</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setDeleteError(null)
                          setDeleteTarget(room)
                          setSuccessMessage(null)
                        }}
                        disabled={isSaving || isDeleting || isCreating || Boolean(editingRoom) || Boolean(deleteTarget)}
                        aria-label={`Delete ${room.name}`}
                        className={`${BUTTON} border border-rose-200 bg-white px-3 text-rose-700 hover:bg-rose-50`}
                      >
                        <Trash2 size={15} aria-hidden="true" />
                        <span className="sm:hidden">Delete</span>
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
          room={deleteTarget}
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
