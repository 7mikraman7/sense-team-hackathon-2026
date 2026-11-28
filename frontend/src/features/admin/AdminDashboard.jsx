import {
  ArrowRight,
  CalendarClock,
  CalendarDays,
  ChevronDown,
  CircleX,
  Clock,
  DoorOpen,
  FolderOpen,
  Image,
  Inbox,
  Layers,
  LoaderCircle,
  MapPin,
  Megaphone,
  Mic,
  Presentation,
  Radio,
  RefreshCw,
} from 'lucide-react'

import { dayKey, formatDate, formatTime } from '../../services/datetime.js'

const MODULES = [
  {
    id: 'events',
    label: 'Events',
    icon: CalendarDays,
    description: 'Event profile, dates and venue.',
  },
  {
    id: 'sessions',
    label: 'Sessions',
    icon: Presentation,
    description: 'Agenda, timing and room clashes.',
  },
  {
    id: 'rooms',
    label: 'Rooms',
    icon: DoorOpen,
    description: 'Venue rooms and floor locations.',
  },
  {
    id: 'speakers',
    label: 'Speakers',
    icon: Mic,
    description: 'Speaker directory and bios.',
  },
  {
    id: 'materials',
    label: 'Materials',
    icon: FolderOpen,
    description: 'Slides and photo galleries.',
  },
  {
    id: 'announcements',
    label: 'Announcements',
    icon: Megaphone,
    description: 'Live updates for attendees.',
  },
]

const PRIORITY_STYLES = {
  normal: 'bg-slate-100 text-slate-600',
  important: 'bg-amber-100 text-amber-700',
  urgent: 'bg-rose-100 text-rose-700',
}

// formatDate merges over defaults that include weekday: 'long', so the weekday
// has to be cleared explicitly for compact timestamps.
const ANNOUNCEMENT_DATE_OPTIONS = { weekday: undefined, day: 'numeric', month: 'short' }

const CARD = 'rounded-2xl border border-slate-200/80 bg-white shadow-sm shadow-slate-200/50'

function groupSessionsByDay(sessions, timezone) {
  const groups = []

  for (const session of sessions) {
    const key = dayKey(session.start_time, timezone) || 'unknown'
    const label = formatDate(session.start_time, timezone) || 'Schedule to be confirmed'
    const current = groups[groups.length - 1]

    if (current && current.key === key) current.sessions.push(session)
    else groups.push({ key, label, sessions: [session] })
  }

  return groups
}

function StatCard({ label, value, hint, icon: Icon, accent, isLoading }) {
  return (
    <div className="min-w-0 rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm shadow-slate-200/50">
      <span className={`grid size-10 place-items-center rounded-xl ${accent}`}>
        <Icon size={18} aria-hidden="true" />
      </span>
      {isLoading ? (
        <div className="mt-4 space-y-2" aria-hidden="true">
          <div className="h-8 w-16 animate-pulse rounded-lg bg-slate-200" />
          <div className="h-3 w-28 animate-pulse rounded bg-slate-100" />
        </div>
      ) : (
        <p className="mt-4 text-3xl font-semibold tracking-tight text-slate-900 tabular-nums">{value}</p>
      )}
      <p className="mt-1 text-sm font-medium text-slate-700">{label}</p>
      {isLoading ? (
        <div className="mt-1.5 h-2.5 w-3/4 animate-pulse rounded bg-slate-100" aria-hidden="true" />
      ) : (
        <p className="mt-0.5 text-xs leading-relaxed text-slate-400">{hint}</p>
      )}
    </div>
  )
}

function EmptyState({ icon: Icon, title, description }) {
  return (
    <div className="rounded-xl border border-dashed border-slate-300 bg-[#F5F6FA] px-5 py-8 text-center">
      <span className="mx-auto grid size-10 place-items-center rounded-xl bg-white text-slate-400 shadow-sm">
        <Icon size={18} aria-hidden="true" />
      </span>
      <p className="mt-3 text-sm font-medium text-slate-700">{title}</p>
      <p className="mx-auto mt-1 max-w-sm text-xs leading-relaxed text-slate-400">{description}</p>
    </div>
  )
}

function LoadingRows({ rows = 3 }) {
  return (
    <div className="space-y-2.5" aria-hidden="true">
      {Array.from({ length: rows }, (_, index) => (
        <div key={index} className="flex gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3">
          <div className="h-9 w-14 shrink-0 animate-pulse rounded bg-slate-100" />
          <div className="min-w-0 flex-1 space-y-2 py-1">
            <div className="h-3 w-2/3 animate-pulse rounded bg-slate-200" />
            <div className="h-2.5 w-1/3 animate-pulse rounded bg-slate-100" />
          </div>
        </div>
      ))}
    </div>
  )
}

function ErrorBanner({ title, messages, onRetry, isRetrying }) {
  return (
    <div role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 p-4 sm:p-5">
      <div className="flex items-start gap-3">
        <CircleX size={18} className="mt-0.5 shrink-0 text-rose-600" aria-hidden="true" />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-rose-900">{title}</p>
          <ul className="mt-1.5 space-y-1 text-xs leading-relaxed text-rose-700">
            {messages.map((message) => (
              <li key={message} className="flex items-start gap-1.5">
                <span className="mt-1.5 size-1 shrink-0 rounded-full bg-rose-400" aria-hidden="true" />
                <span className="break-words">{message}</span>
              </li>
            ))}
          </ul>
          {onRetry ? (
            <button
              type="button"
              onClick={onRetry}
              disabled={isRetrying}
              className="mt-3 inline-flex items-center gap-2 rounded-lg border border-rose-300 bg-white px-3 py-1.5 text-xs font-medium text-rose-700 transition-colors hover:bg-rose-100 disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-500"
            >
              {isRetrying ? (
                <LoaderCircle size={13} className="animate-spin" aria-hidden="true" />
              ) : (
                <RefreshCw size={13} aria-hidden="true" />
              )}
              Try again
            </button>
          ) : null}
        </div>
      </div>
    </div>
  )
}

function SessionRow({ session, timezone }) {
  const roomName = session.room?.name
  const speakerName = session.speaker?.name
  const hasPresentation = Boolean(session.presentation_url)
  const hasPhotos = Boolean(session.photos_url)

  return (
    <li className="flex gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3">
      <div className="w-14 shrink-0 pt-0.5 text-xs font-semibold text-slate-600 tabular-nums sm:w-16">
        <span className="block">{formatTime(session.start_time, timezone) || '—'}</span>
        <span className="block text-[11px] font-normal text-slate-400">
          {formatTime(session.end_time, timezone) || '—'}
        </span>
      </div>

      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium break-words text-slate-800">{session.title}</p>
        <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
          <span className="inline-flex min-w-0 items-center gap-1.5">
            <DoorOpen size={12} className="shrink-0 text-slate-400" aria-hidden="true" />
            <span className="truncate">{roomName || 'Room not assigned'}</span>
          </span>
          <span className="inline-flex min-w-0 items-center gap-1.5">
            <Mic size={12} className="shrink-0 text-slate-400" aria-hidden="true" />
            <span className="truncate">{speakerName || 'Speaker to be announced'}</span>
          </span>
        </div>
      </div>

      {hasPresentation || hasPhotos ? (
        <div className="flex shrink-0 items-start gap-1.5 pt-0.5">
          {hasPresentation ? (
            <span
              className="grid size-6 place-items-center rounded-md bg-[#E20074]/10 text-[#E20074]"
              title="Presentation link attached"
            >
              <Presentation size={12} aria-hidden="true" />
              <span className="sr-only">Presentation link attached</span>
            </span>
          ) : null}
          {hasPhotos ? (
            <span
              className="grid size-6 place-items-center rounded-md bg-teal-500/10 text-teal-600"
              title="Photo gallery attached"
            >
              <Image size={12} aria-hidden="true" />
              <span className="sr-only">Photo gallery attached</span>
            </span>
          ) : null}
        </div>
      ) : null}
    </li>
  )
}

export default function AdminDashboard({ event, eventDateLabel, dashboard, onNavigate }) {
  const {
    events,
    eventsError,
    isLoadingEvents,
    isRefreshingEvents,
    selectedEventId,
    selectEvent,
    sessions,
    rooms,
    announcements,
    counts,
    failures,
    isLoading,
    isRefreshing,
    lastUpdated,
    refresh,
  } = dashboard

  const timezone = event?.timezone || undefined
  const hasEvent = Boolean(event?.id)
  const isBusy = isLoading || isRefreshing
  const isRetrying = isRefreshingEvents || isRefreshing

  // While the first load is in flight there is no data yet; after a refresh the
  // previous numbers stay on screen and the button shows the progress instead.
  const showStatsSkeleton = isLoading && !isRefreshing
  const showSessionsSkeleton = isLoading && sessions.length === 0
  const showAnnouncementsSkeleton = isLoading && announcements.length === 0
  const showRoomsSkeleton = isLoading && rooms.length === 0

  const dayGroups = groupSessionsByDay(sessions, timezone)
  const updatedLabel = lastUpdated
    ? lastUpdated.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })
    : null

  const failureMessages = failures.map((failure) => failure.message)

  return (
    <div className="space-y-6">
      <section className={`overflow-hidden ${CARD}`}>
        <div className="flex flex-col gap-6 p-6 sm:p-8 lg:flex-row lg:items-start lg:justify-between">
          <div className="min-w-0">
            <span className="inline-flex items-center gap-2 rounded-full bg-[#E20074]/10 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.12em] text-[#E20074]">
              <Radio size={13} aria-hidden="true" />
              Admin overview
            </span>

            {isLoadingEvents && !hasEvent ? (
              <div className="mt-4 space-y-2" aria-hidden="true">
                <div className="h-8 w-56 animate-pulse rounded-lg bg-slate-200 sm:w-72" />
                <div className="h-3 w-64 animate-pulse rounded bg-slate-100" />
              </div>
            ) : (
              <h2 className="mt-4 text-2xl font-semibold tracking-tight break-words text-slate-900 sm:text-3xl">
                {hasEvent ? event.name : 'No event available'}
              </h2>
            )}

            <p className="mt-2 max-w-xl text-sm leading-relaxed text-slate-500">
              {hasEvent
                ? 'Live overview of the agenda, venue and communication for this event.'
                : events.length === 0 && !isLoadingEvents && !eventsError
                  ? 'The API has no events yet. Create one through the admin API and refresh.'
                  : 'Pick an event to see its schedule, rooms, speakers and announcements.'}
            </p>

            {hasEvent ? (
              <dl className="mt-5 flex flex-wrap items-center gap-x-6 gap-y-2 text-sm text-slate-600">
                <div className="flex items-center gap-2">
                  <CalendarDays size={16} className="shrink-0 text-slate-400" aria-hidden="true" />
                  <dt className="sr-only">Event date</dt>
                  <dd>{eventDateLabel}</dd>
                </div>
                <div className="flex min-w-0 items-center gap-2">
                  <MapPin size={16} className="shrink-0 text-slate-400" aria-hidden="true" />
                  <dt className="sr-only">Venue</dt>
                  <dd className="truncate">{event.location || 'Venue to be confirmed'}</dd>
                </div>
                <div className="flex items-center gap-2">
                  <CalendarClock size={16} className="shrink-0 text-slate-400" aria-hidden="true" />
                  <dt className="sr-only">Timezone</dt>
                  <dd>{event.timezone || 'Timezone to be confirmed'}</dd>
                </div>
              </dl>
            ) : null}
          </div>

          <div className="shrink-0 rounded-2xl border border-slate-200 bg-[#F5F6FA] p-4 lg:w-72">
            <label
              htmlFor="dashboard-event"
              className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-500"
            >
              Selected event
            </label>
            <div className="relative mt-1.5">
              <select
                id="dashboard-event"
                value={selectedEventId ?? ''}
                onChange={(changeEvent) => selectEvent(changeEvent.target.value)}
                disabled={events.length === 0}
                className="w-full appearance-none rounded-xl border border-slate-200 bg-white py-2 pl-3 pr-9 text-sm font-medium text-slate-800 transition-colors hover:border-[#E20074]/40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E20074] disabled:cursor-not-allowed disabled:text-slate-400"
              >
                {events.length === 0 ? <option value="">No events loaded</option> : null}
                {events.map((option) => (
                  <option key={option.id} value={option.id}>
                    {option.name}
                  </option>
                ))}
              </select>
              <ChevronDown
                size={15}
                aria-hidden="true"
                className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-slate-400"
              />
            </div>

            <button
              type="button"
              onClick={refresh}
              disabled={isBusy}
              className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#E20074] px-3 py-2 text-sm font-medium text-white transition-colors hover:bg-[#C40064] disabled:cursor-not-allowed disabled:opacity-70 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E20074]"
            >
              <RefreshCw size={15} className={isBusy ? 'animate-spin' : undefined} aria-hidden="true" />
              {isBusy ? 'Refreshing…' : 'Refresh'}
            </button>

            <p aria-live="polite" className="mt-2 flex items-center justify-center gap-1.5 text-[11px] text-slate-400">
              <Clock size={11} aria-hidden="true" />
              {updatedLabel ? `Updated at ${updatedLabel}` : 'Not loaded yet'}
            </p>
          </div>
        </div>
      </section>

      {eventsError ? (
        <ErrorBanner
          title="Events could not be loaded"
          messages={[eventsError]}
          onRetry={refresh}
          isRetrying={isLoadingEvents}
        />
      ) : null}

      {failureMessages.length > 0 ? (
        <ErrorBanner
          title="Some dashboard data could not be loaded"
          messages={failureMessages}
          onRetry={refresh}
          isRetrying={isRetrying}
        />
      ) : null}

      <section aria-labelledby="stats-heading">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h3 id="stats-heading" className="text-base font-semibold tracking-tight text-slate-900">
            Event statistics
          </h3>
          <p className="text-xs text-slate-400">
            {hasEvent ? `Live counts for ${event.name}` : 'Counts appear once an event is selected'}
          </p>
        </div>
        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard
            label="Sessions scheduled"
            value={counts.sessions}
            hint={
              counts.sessions === 0
                ? 'No sessions on the agenda yet'
                : `${counts.materials} of ${counts.sessions} with materials linked`
            }
            icon={Presentation}
            accent="bg-[#E20074]/10 text-[#E20074]"
            isLoading={showStatsSkeleton}
          />
          <StatCard
            label="Rooms configured"
            value={counts.rooms}
            hint={counts.rooms === 0 ? 'No rooms for this event yet' : 'Venue rooms available to the agenda'}
            icon={DoorOpen}
            accent="bg-indigo-500/10 text-indigo-600"
            isLoading={showStatsSkeleton}
          />
          <StatCard
            label="Speakers on the agenda"
            value={counts.speakers}
            hint={counts.speakers === 0 ? 'No speakers linked to sessions' : 'Speakers referenced by this event'}
            icon={Mic}
            accent="bg-teal-500/10 text-teal-600"
            isLoading={showStatsSkeleton}
          />
          <StatCard
            label="Announcements"
            value={counts.announcements}
            hint={counts.announcements === 0 ? 'Nothing published yet' : 'Messages visible in the attendee app'}
            icon={Megaphone}
            accent="bg-amber-500/10 text-amber-600"
            isLoading={showStatsSkeleton}
          />
        </div>
      </section>

      <div className="grid min-w-0 grid-cols-1 gap-6 xl:grid-cols-3">
        <div className="min-w-0 space-y-6 xl:col-span-2">
          <section aria-labelledby="agenda-heading" className={`${CARD} p-6`}>
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h3 id="agenda-heading" className="text-base font-semibold tracking-tight text-slate-900">
                Agenda
              </h3>
              <p className="text-xs text-slate-400">
                {timezone ? `Chronological · times in ${timezone}` : 'Chronological order'}
              </p>
            </div>

            <div className="mt-4">
              {showSessionsSkeleton ? (
                <LoadingRows rows={4} />
              ) : dayGroups.length === 0 ? (
                <EmptyState
                  icon={CalendarDays}
                  title="No sessions scheduled yet"
                  description={
                    hasEvent
                      ? 'Sessions created for this event through the admin API will be listed here.'
                      : 'Select an event to see its agenda.'
                  }
                />
              ) : (
                <div className="space-y-5">
                  {dayGroups.map((group) => (
                    <div key={group.key}>
                      <p className="mb-2 flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-400">
                        <CalendarDays size={12} aria-hidden="true" />
                        {group.label}
                      </p>
                      <ol className="space-y-2.5">
                        {group.sessions.map((session) => (
                          <SessionRow key={session.id} session={session} timezone={timezone} />
                        ))}
                      </ol>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>

          <section aria-labelledby="modules-heading" className={`${CARD} p-6`}>
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h3 id="modules-heading" className="text-base font-semibold tracking-tight text-slate-900">
                Console modules
              </h3>
              <p className="text-xs text-slate-400">Each module opens its own workspace view</p>
            </div>
            <ul className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
              {MODULES.map((module) => {
                const Icon = module.icon

                return (
                  <li key={module.id}>
                    <button
                      type="button"
                      onClick={() => onNavigate(module.id)}
                      className="group flex w-full items-center gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 text-left transition-colors hover:border-[#E20074]/40 hover:bg-[#E20074]/5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E20074]"
                    >
                      <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-slate-100 text-slate-500 transition-colors group-hover:bg-[#E20074]/10 group-hover:text-[#E20074]">
                        <Icon size={17} aria-hidden="true" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-medium text-slate-800">{module.label}</span>
                        <span className="block truncate text-xs text-slate-400">{module.description}</span>
                      </span>
                      {module.id !== 'events' &&
                      module.id !== 'rooms' &&
                      module.id !== 'speakers' &&
                      module.id !== 'sessions' &&
                      module.id !== 'materials' ? (
                        <span className="shrink-0 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                          Soon
                        </span>
                      ) : null}
                      <ArrowRight
                        size={15}
                        aria-hidden="true"
                        className="shrink-0 text-slate-300 transition-transform group-hover:translate-x-0.5 group-hover:text-[#E20074]"
                      />
                    </button>
                  </li>
                )
              })}
            </ul>
          </section>
        </div>

        <div className="min-w-0 space-y-6">
          <section aria-labelledby="announcements-heading" className={`${CARD} p-6`}>
            <div className="flex items-baseline justify-between gap-2">
              <h3 id="announcements-heading" className="text-base font-semibold tracking-tight text-slate-900">
                Latest announcements
              </h3>
              <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-slate-500 tabular-nums">
                {counts.announcements}
              </span>
            </div>

            <div className="mt-4">
              {showAnnouncementsSkeleton ? (
                <div className="space-y-3" aria-hidden="true">
                  {Array.from({ length: 2 }, (_, index) => (
                    <div key={index} className="space-y-2 rounded-xl border border-slate-200 px-4 py-3">
                      <div className="h-3 w-2/3 animate-pulse rounded bg-slate-200" />
                      <div className="h-2.5 w-full animate-pulse rounded bg-slate-100" />
                    </div>
                  ))}
                </div>
              ) : announcements.length === 0 ? (
                <EmptyState
                  icon={Inbox}
                  title="No announcements yet"
                  description="Published updates for this event will appear here, newest first."
                />
              ) : (
                <ul className="space-y-3">
                  {announcements.slice(0, 4).map((announcement) => (
                    <li key={announcement.id} className="rounded-xl border border-slate-200 px-4 py-3">
                      <div className="flex items-start justify-between gap-2">
                        <p className="min-w-0 text-sm font-medium break-words text-slate-800">
                          {announcement.title}
                        </p>
                        <span
                          className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${
                            PRIORITY_STYLES[announcement.priority] || PRIORITY_STYLES.normal
                          }`}
                        >
                          {announcement.priority || 'normal'}
                        </span>
                      </div>
                      <p className="mt-1 line-clamp-2 text-xs leading-relaxed break-words text-slate-500">
                        {announcement.message}
                      </p>
                      {announcement.created_at ? (
                        <p className="mt-2 text-[11px] text-slate-400">
                          {formatDate(announcement.created_at, timezone, ANNOUNCEMENT_DATE_OPTIONS)}
                        </p>
                      ) : null}
                    </li>
                  ))}
                </ul>
              )}
              {announcements.length > 4 ? (
                <p className="mt-3 text-xs text-slate-400">
                  Showing the 4 most recent of {announcements.length}.
                </p>
              ) : null}
            </div>
          </section>

          <section aria-labelledby="rooms-heading" className={`${CARD} p-6`}>
            <div className="flex items-baseline justify-between gap-2">
              <h3 id="rooms-heading" className="text-base font-semibold tracking-tight text-slate-900">
                Rooms
              </h3>
              <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-slate-500 tabular-nums">
                {counts.rooms}
              </span>
            </div>

            <div className="mt-4">
              {showRoomsSkeleton ? (
                <div className="space-y-2" aria-hidden="true">
                  {Array.from({ length: 3 }, (_, index) => (
                    <div key={index} className="h-10 animate-pulse rounded-lg bg-slate-100" />
                  ))}
                </div>
              ) : rooms.length === 0 ? (
                <EmptyState
                  icon={DoorOpen}
                  title="No rooms configured"
                  description="Rooms added to this event will be listed here."
                />
              ) : (
                <ul className="space-y-2">
                  {rooms.map((room) => (
                    <li
                      key={room.id}
                      className="flex items-center gap-3 rounded-lg border border-slate-200 px-3 py-2"
                    >
                      <span className="grid size-7 shrink-0 place-items-center rounded-md bg-slate-100 text-slate-500">
                        <DoorOpen size={13} aria-hidden="true" />
                      </span>
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-medium text-slate-800">{room.name}</span>
                        <span className="block truncate text-xs text-slate-400">
                          {room.location || 'Location not set'}
                        </span>
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <p className="mt-4 flex items-start gap-2 border-t border-dashed border-slate-200 pt-4 text-xs leading-relaxed text-slate-400">
              <Layers size={14} className="mt-0.5 shrink-0" aria-hidden="true" />
              Counts and schedules come from the public event API; the refresh button reloads all of them.
            </p>
          </section>
        </div>
      </div>

    </div>
  )
}
