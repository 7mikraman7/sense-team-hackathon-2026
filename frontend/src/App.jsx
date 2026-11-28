import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowDown, ArrowUpRight, CalendarPlus, Check, MapPin } from 'lucide-react'
import ConflictBanner from './features/agenda/components/ConflictBanner.jsx'
import { useFavorites } from './features/agenda/hooks/useFavorites.js'
import { findConflicts } from './features/agenda/lib/conflicts.js'
import { useSchedule } from './hooks/useSchedule.js'
import { EVENT_ID, request, unwrapList } from './services/api.js'
import { formatDateRange, formatTimeRange } from './services/datetime.js'
import { getSessionsNow } from './services/schedule.js'
import './App.css'

const demoTime = import.meta.env.VITE_DEMO_TIME || undefined

/** Стабільна порожня колекція: інакше кожен рендер створює новий масив і ламає useMemo. */
const EMPTY = []

function loadLiveSessions(signal) {
  return getSessionsNow(EVENT_ID, { signal, at: demoTime })
}

function loadAnnouncements(signal) {
  return request('/api/announcements', {
    params: { event_id: EVENT_ID },
    signal,
  }).then(unwrapList)
}

function useHomeFeed(load, interval) {
  const [state, setState] = useState({ items: [], error: null, isLoading: true })
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    let timer

    async function refresh() {
      try {
        const items = await load(controller.signal)
        if (!controller.signal.aborted) setState({ items, error: null, isLoading: false })
      } catch (error) {
        if (!controller.signal.aborted) setState({ items: [], error, isLoading: false })
      } finally {
        if (interval && !controller.signal.aborted) timer = setTimeout(refresh, interval)
      }
    }

    refresh()
    return () => {
      controller.abort()
      clearTimeout(timer)
    }
  }, [load, interval, attempt])

  function retry() {
    setState({ items: [], error: null, isLoading: true })
    setAttempt(value => value + 1)
  }

  return { ...state, retry }
}

function SectionStatus({ isLoading, error, empty, label, emptyMessage, retry }) {
  if (isLoading) return <p className="hint" role="status">Loading {label}…</p>
  if (error) {
    return (
      <div className="hint">
        <p role="alert">Could not load {label}. {error.message}</p>
        <button type="button" className="choose" onClick={retry}>Try again</button>
      </div>
    )
  }
  return empty ? <p className="hint">{emptyMessage}</p> : null
}

function SessionRow({ session, schedule, children }) {
  const room = schedule?.roomsById.get(session.room_id)?.name
  const speaker = schedule?.speakersById.get(session.speaker_id)?.name
  const timezone = schedule?.event?.timezone
  // Session timestamps already carry the event's local time and offset.
  const time = timezone
    ? formatTimeRange(session.start_time, session.end_time, timezone)
    : `${session.start_time.slice(11, 16)} - ${session.end_time.slice(11, 16)}`

  return (
    <li>
      <span className="time">{time}</span>
      <div className="detail">
        <h3>{session.title}</h3>
        {room && <span className="room"><MapPin size={15} aria-hidden="true" /> {room}</span>}
        {speaker && <p className="room">{speaker}</p>}
      </div>
      {children}
    </li>
  )
}

export default function App() {
  const { schedule, error, isLoading, refresh } = useSchedule()
  const live = useHomeFeed(loadLiveSessions, demoTime ? undefined : 60000)
  const announcements = useHomeFeed(loadAnnouncements, 60000)
  // Той самий серверний список обраного, що й на /agenda (services/favorites.js),
  // інакше «Мій день» на головній і на /agenda показував різні набори.
  const { favoriteIds, toggle, error: favoriteError } = useFavorites()
  const [personal, setPersonal] = useState(false)

  const event = schedule?.event
  const eventName = event?.name || 'TECH FORWARD'
  const eventDate = formatDateRange(event?.start_date, event?.end_date, schedule?.timezone)
  const sessions = schedule?.sessions ?? EMPTY

  const favoriteSessions = useMemo(
    () => sessions.filter(session => favoriteIds.has(session.id)),
    [sessions, favoriteIds],
  )
  // Конфлікти показуємо, а не приховуємо: те саме правило, що на /agenda.
  const conflictPairs = useMemo(() => findConflicts(favoriteSessions), [favoriteSessions])
  const timezone = schedule?.timezone || 'UTC'
  const visibleSessions = personal ? favoriteSessions : sessions

  return (
    <main className="event">
      <header>
        <a href="#top" className="brand"><ArrowUpRight aria-hidden="true" /> {event?.name || 'Tech Forward'}</a>
        <a href="#agenda">Agenda ↓</a>
      </header>

      <section className="poster" id="top">
        <div className="waves" aria-hidden="true">
          {Array.from({ length: 18 }, (_, i) => <i key={i} style={{ '--i': i }} />)}
        </div>
        <div className="poster-copy">
          <h1>{eventName === 'TECH FORWARD' ? <>TECH<br />FORWARD</> : eventName}</h1>
          {(eventDate || event?.location) && (
            <p className="event-meta">{[eventDate, event.location].filter(Boolean).join(' · ')}</p>
          )}
          <Link className="action" to="/agenda">View agenda <ArrowDown size={17} /></Link>
        </div>
      </section>
      {!isLoading && schedule?.eventError && (
        <SectionStatus error={schedule.eventError} label="event details" retry={refresh} />
      )}

      <section className="schedule" aria-labelledby="home-live-title">
        <div className="heading"><h2 id="home-live-title">Happening Now</h2></div>
        {demoTime && <p className="hint">Demo time: {demoTime}</p>}
        <SectionStatus {...live} empty={!live.items.length} label="live sessions" emptyMessage="No sessions are happening right now." />
        {live.items.length > 0 && (
          <ul aria-busy={isLoading}>
            {live.items.map(session => <SessionRow key={session.id} session={session} schedule={schedule} />)}
          </ul>
        )}
      </section>

      <section className="schedule" aria-labelledby="home-announcements-title">
        <div className="heading"><h2 id="home-announcements-title">Announcements</h2></div>
        <SectionStatus {...announcements} empty={!announcements.items.length} label="announcements" emptyMessage="No announcements yet." />
        {announcements.items.length > 0 && (
          <ul>
            {announcements.items.map(announcement => (
              <li key={announcement.id}>
                <span className="time announcement-priority">{announcement.priority}</span>
                <div className="detail">
                  <h3>{announcement.title}</h3>
                  <p>{announcement.message}</p>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section id="agenda" className="schedule" aria-labelledby="home-agenda-title">
        <div className="heading">
          <h2 id="home-agenda-title">Agenda</h2>
          <div className="switch" aria-label="Agenda view" role="group">
            <button aria-pressed={!personal} onClick={() => setPersonal(false)}>All sessions</button>
            <button aria-pressed={personal} onClick={() => setPersonal(true)}>My agenda</button>
          </div>
        </div>
        <SectionStatus
          isLoading={isLoading} error={error} empty={!visibleSessions.length}
          label="the agenda"
          emptyMessage={sessions.length ? 'No sessions saved yet. Use Save to build your agenda.' : 'No sessions have been scheduled.'}
          retry={refresh}
        />
        {favoriteError && (
          <p className="hint" role="alert">Your saved sessions could not be updated. {favoriteError.message}</p>
        )}
        {!isLoading && !error && conflictPairs.length > 0 && !personal && (
          <ConflictBanner pairs={conflictPairs} timezone={timezone} />
        )}
        {!isLoading && !error && visibleSessions.length > 0 && (
          <>
            <p className="hint">
              {personal
                ? 'Your saved sessions, shared with the full agenda.'
                : 'Pick the parallel sessions you want. Saved sessions sync with the agenda page.'}
            </p>
            <ul>
              {visibleSessions.map(session => (
                <SessionRow key={session.id} session={session} schedule={schedule}>
                  <button
                    className="pick"
                    aria-pressed={favoriteIds.has(session.id)}
                    aria-label={`${favoriteIds.has(session.id) ? 'Remove from' : 'Add to'} my agenda: ${session.title}`}
                    onClick={() => toggle(session.id)}
                  >
                    {favoriteIds.has(session.id)
                      ? <><Check size={16} aria-hidden="true" /> Saved</>
                      : <><CalendarPlus size={16} aria-hidden="true" /> Save</>}
                  </button>
                </SessionRow>
              ))}
            </ul>
          </>
        )}
        {!isLoading && !error && personal && !favoriteSessions.length && (
          <button className="choose" onClick={() => setPersonal(false)}>Choose sessions →</button>
        )}
        <p className="hint"><Link to="/agenda">Open the full agenda →</Link></p>
      </section>
    </main>
  )
}
