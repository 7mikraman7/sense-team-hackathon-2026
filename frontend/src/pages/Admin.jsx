import { useCallback, useEffect, useState } from 'react'
import {
  CalendarDays,
  ChevronRight,
  DoorOpen,
  FolderOpen,
  LayoutDashboard,
  LogOut,
  Megaphone,
  Menu,
  Mic,
  Presentation,
  ShieldCheck,
} from 'lucide-react'
import AdminSidebar from '../features/admin/AdminSidebar'
import AdminDashboard from '../features/admin/AdminDashboard'
import EventManager from '../features/admin/EventManager'
import RoomManager from '../features/admin/RoomManager'
import SpeakerManager from '../features/admin/SpeakerManager'
import SessionManager from '../features/admin/SessionManager'
import MaterialsManager from '../features/admin/MaterialsManager'
import AnnouncementsManager from '../features/admin/AnnouncementsManager'
import AdminLogin from '../features/admin/AdminLogin'
import useAdminDashboard from '../features/admin/useAdminDashboard'
import { clearToken, getToken, onAdminUnauthorized } from '../features/admin/adminApi'

// Largest delay setTimeout accepts without overflowing to an immediate fire.
const MAX_TIMEOUT_MS = 2147483647

const ADMIN_SECTIONS = [
  {
    id: 'dashboard',
    label: 'Dashboard',
    icon: LayoutDashboard,
    description: 'Overview of event health, statistics and upcoming activity.',
  },
  {
    id: 'events',
    label: 'Events',
    icon: CalendarDays,
    description: 'Manage event details such as name, dates, timezone and venue.',
  },
  {
    id: 'sessions',
    label: 'Sessions',
    icon: Presentation,
    description: 'Schedule sessions with rooms, speakers and materials for the selected event.',
  },
  {
    id: 'rooms',
    label: 'Rooms',
    icon: DoorOpen,
    description: 'Catalogue rooms, buildings and floor locations used by the agenda.',
  },
  {
    id: 'speakers',
    label: 'Speakers',
    icon: Mic,
    description: 'Manage speaker profiles shared across events and linked to sessions.',
  },
  {
    id: 'materials',
    label: 'Materials',
    icon: FolderOpen,
    description: 'Attach presentation and photo gallery links to the sessions of the selected event.',
  },
  {
    id: 'announcements',
    label: 'Announcements',
    icon: Megaphone,
    description: 'Publish short updates and set their priority for the selected event.',
  },
  {
    id: 'logout',
    label: 'Logout',
    icon: LogOut,
    description: 'End the admin session for this browser tab.',
  },
]

/**
 * Placeholder shown before `GET /api/events` answers and on the sign-in screen.
 * It is never the source of truth for the console: the selected event always comes
 * from the API once the event list has loaded.
 */
const PLACEHOLDER_EVENT = {
  id: null,
  name: 'SenseEvent',
  start_date: null,
  end_date: null,
  timezone: null,
  location: null,
}

const dateFormatter = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
})

function parseEventDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null
  const [year, month, day] = value.split('-').map(Number)
  const parsed = new Date(Date.UTC(year, month - 1, day))
  return Number.isNaN(parsed.getTime()) ? null : parsed
}

function formatEventDates(startDate, endDate) {
  const start = parseEventDate(startDate)
  if (!start) return 'Date to be confirmed'

  const end = parseEventDate(endDate)
  if (!end || endDate === startDate) return dateFormatter.format(start)

  return `${dateFormatter.format(start)} – ${dateFormatter.format(end)}`
}

function decodeBase64Url(segment) {
  const base64 = segment.replace(/-/g, '+').replace(/_/g, '/')
  const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), '=')
  const binary = atob(padded)
  const bytes = Uint8Array.from(binary, (character) => character.charCodeAt(0))
  return new TextDecoder().decode(bytes)
}

/**
 * Reads the `exp` claim of a JWT so the UI can show the sign-in screen before a
 * request fails. This is a UI convenience only: the signature is never verified and
 * the backend remains the authority on whether a token is valid.
 *
 * @returns {'valid'|'expired'|'malformed'} 'malformed' when the token is unreadable
 * or its `exp` claim is missing, non-numeric or not a usable timestamp.
 */
function inspectToken(token) {
  const segments = typeof token === 'string' ? token.split('.') : []
  if (segments.length !== 3 || !segments[1]) return 'malformed'

  let payload
  try {
    payload = JSON.parse(decodeBase64Url(segments[1]))
  } catch {
    return 'malformed'
  }

  if (!payload || typeof payload !== 'object') return 'malformed'

  const { exp } = payload
  if (typeof exp !== 'number' || !Number.isFinite(exp)) return 'malformed'

  return exp * 1000 <= Date.now() ? 'expired' : 'valid'
}

/** Precondition: `inspectToken(token) === 'valid'`. */
function readTokenExpiry(token) {
  return JSON.parse(decodeBase64Url(token.split('.')[1])).exp * 1000
}

/**
 * Resolves the starting auth state from sessionStorage. A token that is expired or
 * unreadable is discarded and the sign-in screen explains why.
 */
function readInitialSession() {
  const token = getToken()
  if (!token) return { token: null, notice: null }

  const status = inspectToken(token)

  if (status === 'expired' || status === 'malformed') {
    clearToken()
    return { token: null, notice: status }
  }

  return { token, notice: null }
}

export default function Admin({ initialSection = 'dashboard' }) {
  const [session, setSession] = useState(readInitialSession)
  const [activeSectionId, setActiveSectionId] = useState(initialSection)
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [isDesktop, setIsDesktop] = useState(() =>
    typeof window !== 'undefined' ? window.matchMedia('(min-width: 1024px)').matches : false,
  )

  const isAuthenticated = session.token !== null

  // The event list is public, so it also brands the sign-in screen. Per-event
  // resources are only fetched once the admin is signed in.
  const dashboard = useAdminDashboard({ enabled: isAuthenticated })
  const activeEvent = dashboard.selectedEvent ?? dashboard.events[0] ?? PLACEHOLDER_EVENT
  const eventDateLabel = formatEventDates(activeEvent.start_date, activeEvent.end_date)

  useEffect(() => {
    const query = window.matchMedia('(min-width: 1024px)')
    const handleChange = (changeEvent) => setIsDesktop(changeEvent.matches)

    query.addEventListener('change', handleChange)
    return () => query.removeEventListener('change', handleChange)
  }, [])

  useEffect(() => {
    if (!sidebarOpen) return undefined

    const handleKeyDown = (keyboardEvent) => {
      if (keyboardEvent.key === 'Escape') setSidebarOpen(false)
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [sidebarOpen])

  const endSession = useCallback(
    (notice) => {
      clearToken()
      setSession({ token: null, notice })
      setActiveSectionId(initialSection)
      setSidebarOpen(false)
      window.scrollTo({ top: 0 })
    },
    [initialSection],
  )

  // A protected request answered 401. adminApi already cleared the token, so only
  // local UI state has to follow. The public event app is never redirected.
  useEffect(() => onAdminUnauthorized(() => endSession('expired')), [endSession])

  // Drop the session the moment the locally decoded `exp` passes, instead of
  // waiting for the next request to fail.
  useEffect(() => {
    if (!isAuthenticated) return undefined

    let timeoutId
    let cancelled = false

    const scheduleExpiryCheck = () => {
      if (cancelled) return

      const token = getToken()
      const status = token ? inspectToken(token) : 'expired'

      if (status === 'valid') {
        const expiresAt = readTokenExpiry(token)
        timeoutId = window.setTimeout(scheduleExpiryCheck, Math.min(expiresAt - Date.now(), MAX_TIMEOUT_MS))
        return
      }

      endSession(status === 'malformed' ? 'malformed' : 'expired')
    }

    scheduleExpiryCheck()

    return () => {
      cancelled = true
      window.clearTimeout(timeoutId)
    }
  }, [endSession, isAuthenticated, session.token])

  const handleAuthenticated = useCallback(() => {
    const token = getToken()
    if (!token) return

    setSession({ token, notice: null })
    setActiveSectionId(initialSection)
    window.scrollTo({ top: 0 })
  }, [initialSection])

  const handleLogout = useCallback(() => endSession('signed_out'), [endSession])

  function handleNavigate(sectionId) {
    if (sectionId === 'logout') {
      handleLogout()
      return
    }

    setActiveSectionId(sectionId)
    setSidebarOpen(false)
    window.scrollTo({ top: 0 })
  }

  if (!isAuthenticated) {
    return (
      <AdminLogin
        event={activeEvent}
        eventDateLabel={eventDateLabel}
        notice={session.notice}
        onAuthenticated={handleAuthenticated}
      />
    )
  }

  const activeSection = ADMIN_SECTIONS.find((section) => section.id === activeSectionId) ?? ADMIN_SECTIONS[0]

  return (
    <div className="flex min-h-screen bg-[#F5F6FA] text-slate-900 antialiased">
      <AdminSidebar
        sections={ADMIN_SECTIONS}
        activeSectionId={activeSectionId}
        onNavigate={handleNavigate}
        event={activeEvent}
        eventDateLabel={eventDateLabel}
        open={sidebarOpen}
        isDrawerHidden={!sidebarOpen && !isDesktop}
        onClose={() => setSidebarOpen(false)}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 border-b border-slate-200/80 bg-white/85 backdrop-blur">
          <div className="flex h-16 items-center gap-3 px-4 sm:px-6 lg:px-8">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open navigation"
              aria-controls="admin-sidebar"
              aria-expanded={sidebarOpen}
              className="grid size-10 shrink-0 place-items-center rounded-xl border border-slate-200 text-slate-600 transition-colors hover:bg-slate-100 lg:hidden"
            >
              <Menu size={18} aria-hidden="true" />
            </button>

            <nav aria-label="Breadcrumb" className="min-w-0">
              <ol className="flex items-center gap-1.5 text-sm">
                <li className="hidden text-slate-400 sm:block">Admin</li>
                <li aria-hidden="true" className="hidden text-slate-300 sm:block">
                  <ChevronRight size={14} />
                </li>
                <li className="truncate font-medium text-slate-700" aria-current="page">
                  {activeSection.label}
                </li>
              </ol>
            </nav>

            <div className="ml-auto flex min-w-0 items-center gap-2">
              <span
                className="hidden min-w-0 items-center gap-2 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 sm:flex"
                title={activeEvent.name}
              >
                <CalendarDays size={14} className="shrink-0 text-[#E20074]" aria-hidden="true" />
                <span className="truncate">{activeEvent.name}</span>
              </span>
              <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-emerald-500/10 px-2.5 py-1.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-emerald-700">
                <ShieldCheck size={13} aria-hidden="true" />
                Signed in
              </span>
              <button
                type="button"
                onClick={handleLogout}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 transition-colors hover:border-[#E20074]/40 hover:text-[#E20074] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E20074]"
              >
                <LogOut size={14} aria-hidden="true" />
                <span className="hidden sm:inline">Logout</span>
              </button>
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
          <div className="mb-6">
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#E20074]">
              {activeSectionId === 'dashboard' ? 'Overview' : 'Module'}
            </p>
            <h1 className="mt-1.5 text-2xl font-semibold tracking-tight text-slate-900">{activeSection.label}</h1>
            <p className="mt-1 max-w-2xl text-sm leading-relaxed text-slate-500">{activeSection.description}</p>
          </div>

          {activeSectionId === 'dashboard' ? (
            <AdminDashboard
              event={activeEvent}
              eventDateLabel={eventDateLabel}
              dashboard={dashboard}
              onNavigate={handleNavigate}
            />
          ) : activeSectionId === 'events' ? (
            <EventManager
              events={dashboard.events}
              eventsError={dashboard.eventsError}
              isLoading={dashboard.isLoadingEvents}
              isRefreshing={dashboard.isRefreshingEvents}
              selectedEventId={dashboard.selectedEventId}
              onSelectEvent={dashboard.selectEvent}
              onRefresh={dashboard.refresh}
            />
          ) : activeSectionId === 'rooms' ? (
            <RoomManager
              event={dashboard.selectedEvent}
              rooms={dashboard.rooms}
              roomError={dashboard.failures.find((failure) => failure.resource === 'rooms')?.message ?? null}
              isLoading={dashboard.isLoading}
              isRefreshing={dashboard.isRefreshing}
              onRefresh={dashboard.refresh}
              onNavigate={handleNavigate}
            />
          ) : activeSectionId === 'speakers' ? (
            <SpeakerManager
              speakers={dashboard.speakers}
              speakersError={dashboard.failures.find((failure) => failure.resource === 'speakers')?.message ?? null}
              isLoading={dashboard.isLoading}
              isRefreshing={dashboard.isRefreshing}
              onRefresh={dashboard.refresh}
            />
          ) : activeSectionId === 'sessions' ? (
            <SessionManager
              event={dashboard.selectedEvent}
              sessions={dashboard.sessions}
              rooms={dashboard.rooms}
              speakers={dashboard.speakers}
              sessionsError={dashboard.failures.find((failure) => failure.resource === 'sessions')?.message ?? null}
              roomsError={dashboard.failures.find((failure) => failure.resource === 'rooms')?.message ?? null}
              speakersError={dashboard.failures.find((failure) => failure.resource === 'speakers')?.message ?? null}
              isLoading={dashboard.isLoading}
              isRefreshing={dashboard.isRefreshing}
              onRefresh={dashboard.refresh}
              onNavigate={handleNavigate}
            />
          ) : activeSectionId === 'materials' ? (
            <MaterialsManager
              key={dashboard.selectedEventId ?? 'none'}
              event={dashboard.selectedEvent}
              sessions={dashboard.sessions}
              sessionsError={dashboard.failures.find((failure) => failure.resource === 'sessions')?.message ?? null}
              isLoading={dashboard.isLoading}
              isRefreshing={dashboard.isRefreshing}
              onRefresh={dashboard.refresh}
              onNavigate={handleNavigate}
            />
          ) : activeSectionId === 'announcements' ? (
            <AnnouncementsManager
              key={dashboard.selectedEventId ?? 'none'}
              event={dashboard.selectedEvent}
              announcements={dashboard.announcements}
              announcementsError={
                dashboard.failures.find((failure) => failure.resource === 'announcements')?.message ?? null
              }
              isLoading={dashboard.isLoading}
              isRefreshing={dashboard.isRefreshing}
              onRefresh={dashboard.refresh}
              onNavigate={handleNavigate}
            />
          ) : null}

          <p className="mt-8 border-t border-slate-200 pt-5 text-xs leading-relaxed text-slate-400">
            SenseEvent admin · dashboard data is read live from the public event API. Events, sessions, rooms,
            speakers, materials and announcements can all be managed here.
          </p>
        </main>
      </div>
    </div>
  )
}
