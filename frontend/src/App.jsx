import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowDown, ArrowUpRight, Check, MapPin, Plus } from 'lucide-react'
import { conflictSessionIds, overlaps } from './features/agenda/lib/conflicts.js'
import { useSchedule } from './hooks/useSchedule.js'
import { EVENT_ID, request, unwrapList } from './services/api.js'
import { formatDateRange, formatTimeRange } from './services/datetime.js'
import { getSessionsNow } from './services/schedule.js'
import './App.css'

const demoTime = import.meta.env.VITE_DEMO_TIME || undefined
const storageKey = `tech-forward-home-sessions-${EVENT_ID}`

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

function readChoices() {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey))
    return Array.isArray(saved) ? saved.filter(Number.isInteger) : []
  } catch {
    return []
  }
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
  const [choices, setChoices] = useState(readChoices)
  const [personal, setPersonal] = useState(false)

  const event = schedule?.event
  const eventName = event?.name || 'TECH FORWARD'
  const eventDate = formatDateRange(event?.start_date, event?.end_date, schedule?.timezone)
  const sessions = schedule?.sessions || []
  const parallelIds = conflictSessionIds(sessions)
  const visibleSessions = personal
    ? sessions.filter(session => !parallelIds.has(session.id) || choices.includes(session.id))
    : sessions

  function select(session) {
    const next = choices.includes(session.id)
      ? choices.filter(id => id !== session.id)
      : [
          ...choices.filter(id => {
            const chosen = schedule.sessionsById.get(id)
            return chosen && !overlaps(chosen, session)
          }),
          session.id,
        ]
    setChoices(next)
    try { localStorage.setItem(storageKey, JSON.stringify(next)) } catch { /* Keep the selection for this visit. */ }
  }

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
          label="the agenda" emptyMessage={sessions.length ? 'No sessions selected.' : 'No sessions have been scheduled.'} retry={refresh}
        />
        {!isLoading && !error && visibleSessions.length > 0 && (
          <>
            {parallelIds.size > 0 && (
              <p className="hint">{personal ? 'Your shared and selected sessions. Selections are saved on this device.' : 'Choose which parallel sessions to include in My agenda.'}</p>
            )}
            <ul>
              {visibleSessions.map(session => (
                <SessionRow key={session.id} session={session} schedule={schedule}>
                  {parallelIds.has(session.id) && (
                    <button className="pick" aria-label={`Select ${session.title}`} aria-pressed={choices.includes(session.id)} onClick={() => select(session)}>
                      {choices.includes(session.id) ? <><Check size={16} /> Selected</> : <><Plus size={16} /> Select</>}
                    </button>
                  )}
                </SessionRow>
              ))}
            </ul>
          </>
        )}
        {!isLoading && !error && personal && parallelIds.size > 0 && !choices.some(id => parallelIds.has(id)) && (
          <button className="choose" onClick={() => setPersonal(false)}>Choose a parallel session →</button>
        )}
      </section>
    </main>
  )
}
