import {
  ArrowRight,
  CalendarDays,
  CalendarClock,
  DoorOpen,
  FolderOpen,
  Layers,
  MapPin,
  Megaphone,
  Mic,
  Plug,
  Presentation,
  Radio,
} from 'lucide-react'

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

const STATS = [
  {
    id: 'sessions',
    label: 'Sessions scheduled',
    hint: 'Agenda coverage for this event',
    icon: Presentation,
    source: 'GET /api/sessions?event_id=',
    accent: 'bg-[#E20074]/10 text-[#E20074]',
  },
  {
    id: 'rooms',
    label: 'Rooms in use',
    hint: 'Rooms configured on the venue map',
    icon: DoorOpen,
    source: 'GET /api/rooms?event_id=',
    accent: 'bg-indigo-500/10 text-indigo-600',
  },
  {
    id: 'speakers',
    label: 'Speakers listed',
    hint: 'Speaker profiles linked to sessions',
    icon: Mic,
    source: 'GET /api/speakers',
    accent: 'bg-teal-500/10 text-teal-600',
  },
  {
    id: 'announcements',
    label: 'Announcements published',
    hint: 'Messages visible in the attendee app',
    icon: Megaphone,
    source: 'GET /api/announcements?event_id=',
    accent: 'bg-amber-500/10 text-amber-600',
  },
]

const CHECKLIST = [
  { id: 'profile', label: 'Event profile', detail: 'Name, dates, timezone, venue' },
  { id: 'venue', label: 'Rooms and speakers', detail: 'Directories sessions depend on' },
  { id: 'agenda', label: 'Agenda', detail: 'Sessions with room and speaker' },
  { id: 'comms', label: 'Announcements', detail: 'Updates shown to attendees' },
]

function StatCard({ stat }) {
  const Icon = stat.icon

  return (
    <div className="min-w-0 rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm shadow-slate-200/50">
      <div className="flex items-start justify-between gap-3">
        <span className={`grid size-10 place-items-center rounded-xl ${stat.accent}`}>
          <Icon size={18} aria-hidden="true" />
        </span>
        <span className="rounded-full bg-slate-100 px-2 py-1 text-[10px] font-semibold uppercase tracking-wide text-slate-500">
          Awaiting API
        </span>
      </div>
      <p className="mt-4 text-3xl font-semibold tracking-tight text-slate-900" aria-label="Statistic not loaded yet">
        —
      </p>
      <p className="mt-1 text-sm font-medium text-slate-700">{stat.label}</p>
      <p className="mt-0.5 text-xs leading-relaxed text-slate-400">{stat.hint}</p>
      <p className="mt-3 border-t border-dashed border-slate-200 pt-3 font-mono text-[10px] break-all text-slate-400">
        {stat.source}
      </p>
    </div>
  )
}

export default function AdminDashboard({ event, eventDateLabel, onNavigate }) {
  return (
    <div className="space-y-6">
      <section className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm shadow-slate-200/50">
        <div className="flex flex-col gap-6 p-6 sm:p-8 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0">
            <span className="inline-flex items-center gap-2 rounded-full bg-[#E20074]/10 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.12em] text-[#E20074]">
              <Radio size={13} aria-hidden="true" />
              Admin overview
            </span>
            <h2 className="mt-4 text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl">
              {event.name}
            </h2>
            <p className="mt-2 max-w-xl text-sm leading-relaxed text-slate-500">
              A single place to prepare the agenda, venue and communication for this event. Statistics and editing
              actions appear here once the admin API is connected.
            </p>
            <dl className="mt-5 flex flex-wrap items-center gap-x-6 gap-y-2 text-sm text-slate-600">
              <div className="flex items-center gap-2">
                <CalendarDays size={16} className="text-slate-400" aria-hidden="true" />
                <dt className="sr-only">Event date</dt>
                <dd>{eventDateLabel}</dd>
              </div>
              <div className="flex items-center gap-2">
                <MapPin size={16} className="text-slate-400" aria-hidden="true" />
                <dt className="sr-only">Venue</dt>
                <dd className="truncate">{event.location}</dd>
              </div>
              <div className="flex items-center gap-2">
                <CalendarClock size={16} className="text-slate-400" aria-hidden="true" />
                <dt className="sr-only">Timezone</dt>
                <dd>{event.timezone}</dd>
              </div>
            </dl>
          </div>

          <div className="shrink-0 rounded-2xl border border-dashed border-slate-300 bg-[#F5F6FA] p-5 lg:max-w-64">
            <div className="flex items-center gap-2 text-slate-500">
              <Plug size={16} aria-hidden="true" />
              <p className="text-xs font-semibold uppercase tracking-[0.12em]">Integration pending</p>
            </div>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              Dashboard data is intentionally shown as placeholders. No API calls, CRUD or sign-in are active in this
              milestone.
            </p>
          </div>
        </div>
      </section>

      <div className="grid grid-cols-1 min-w-0 gap-6 xl:grid-cols-3">
        <div className="min-w-0 space-y-6 xl:col-span-2">
          <section aria-labelledby="stats-heading">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h3 id="stats-heading" className="text-base font-semibold tracking-tight text-slate-900">
                Event statistics
              </h3>
              <p className="text-xs text-slate-400">Values load from the admin API in a later step</p>
            </div>
            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
              {STATS.map((stat) => (
                <StatCard key={stat.id} stat={stat} />
              ))}
            </div>
          </section>

          <section
            aria-labelledby="modules-heading"
            className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm shadow-slate-200/50"
          >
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
                      className="group flex w-full items-center gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 text-left transition-colors hover:border-[#E20074]/40 hover:bg-[#E20074]/5"
                    >
                      <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-slate-100 text-slate-500 transition-colors group-hover:bg-[#E20074]/10 group-hover:text-[#E20074]">
                        <Icon size={17} aria-hidden="true" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-medium text-slate-800">{module.label}</span>
                        <span className="block truncate text-xs text-slate-400">{module.description}</span>
                      </span>
                      <span className="shrink-0 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                        Soon
                      </span>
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
          <section
            aria-labelledby="checklist-heading"
            className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm shadow-slate-200/50"
          >
            <h3 id="checklist-heading" className="text-base font-semibold tracking-tight text-slate-900">
              Setup checklist
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-slate-400">
              The order the admin flow will follow once editing is available.
            </p>
            <ol className="mt-4 space-y-3">
              {CHECKLIST.map((item, index) => (
                <li key={item.id} className="flex items-start gap-3">
                  <span className="grid size-6 shrink-0 place-items-center rounded-full border border-slate-200 bg-[#F5F6FA] text-[11px] font-semibold text-slate-500">
                    {index + 1}
                  </span>
                  <span className="min-w-0">
                    <span className="block text-sm font-medium text-slate-700">{item.label}</span>
                    <span className="block text-xs text-slate-400">{item.detail}</span>
                  </span>
                </li>
              ))}
            </ol>
          </section>

          <section
            aria-labelledby="event-ref-heading"
            className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm shadow-slate-200/50"
          >
            <div className="flex items-center justify-between gap-3">
              <h3 id="event-ref-heading" className="text-base font-semibold tracking-tight text-slate-900">
                Event reference
              </h3>
              <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                Demo
              </span>
            </div>
            <dl className="mt-4 space-y-3 text-sm">
              <div className="flex items-baseline justify-between gap-4">
                <dt className="text-slate-400">Event name</dt>
                <dd className="truncate font-medium text-slate-800">{event.name}</dd>
              </div>
              <div className="flex items-baseline justify-between gap-4">
                <dt className="text-slate-400">Date</dt>
                <dd className="font-medium text-slate-800">{eventDateLabel}</dd>
              </div>
              <div className="flex items-baseline justify-between gap-4">
                <dt className="text-slate-400">Timezone</dt>
                <dd className="font-medium text-slate-800">{event.timezone}</dd>
              </div>
              <div className="flex items-baseline justify-between gap-4">
                <dt className="text-slate-400">Venue</dt>
                <dd className="text-right font-medium text-slate-800">{event.location}</dd>
              </div>
            </dl>
            <p className="mt-4 flex items-start gap-2 border-t border-dashed border-slate-200 pt-4 text-xs leading-relaxed text-slate-400">
              <Layers size={14} className="mt-0.5 shrink-0" aria-hidden="true" />
              Event data lives in this page as demo configuration and is passed to every admin module.
            </p>
          </section>
        </div>
      </div>
    </div>
  )
}
