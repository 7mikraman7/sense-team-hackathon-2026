import { usePublicCopy } from './i18n/language.js'
import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowDown, ArrowRight, CalendarPlus, Check, MapPin } from 'lucide-react'
import BrandMark from './components/BrandMark.jsx'
import ConflictBanner from './features/agenda/components/ConflictBanner.jsx'
import ExportToCalendar from './features/agenda/components/ExportToCalendar.jsx'
import ThemeToggle from './features/theme/ThemeToggle.jsx'
import { usePublicTheme } from './features/theme/useTheme.js'
import { useFavorites } from './features/agenda/hooks/useFavorites.js'
import { findConflicts } from './features/agenda/lib/conflicts.js'
import { useSchedule } from './hooks/useSchedule.js'
import { EVENT_ID, request, unwrapList } from './services/api.js'
import { countdown, formatDateRange, formatTimeRange } from './services/datetime.js'
import { getSessionsNow } from './services/schedule.js'
import { withNextUp } from './features/agenda/lib/sessions.js'
import { useNow } from './features/agenda/hooks/useNow.js'
import AssistantWidget from './features/assistant/AssistantWidget.jsx'
import ConferenceCountdown from './features/countdown/ConferenceCountdown.jsx'
import ShareEventButton from './features/sharing/ShareEventButton.jsx'
import shareStyles from './features/sharing/sharing.module.css'
import LanguageSelect from './i18n/LanguageSelect.jsx'
import { useLanguage } from './i18n/language.js'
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
  const { labels, language } = useLanguage()
  const copy = usePublicCopy()
  // Англійською лишаємо точну назву розділу, в інших мовах — загальне повідомлення.
  const english = language === 'en'
  if (isLoading) return <p className="hint" role="status">{english ? `Loading ${label}…` : copy('Loading…')}</p>
  if (error) {
    return (
      <div className="hint">
        <p role="alert">{english ? `Could not load ${label}.` : copy('Could not load this section.')} {copy(error.message)}</p>
        <button type="button" className="choose" onClick={retry}>{labels.retry}</button>
      </div>
    )
  }
  return empty ? <p className="hint">{emptyMessage}</p> : null
}

function SessionRow({ session, schedule, children }) {
  const copy = usePublicCopy()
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
        <h3>{copy(session.title)}</h3>
        {room && <span className="room"><MapPin size={15} aria-hidden="true" /> {copy(room)}</span>}
        {speaker && <p className="room">{speaker}</p>}
      </div>
      {children}
    </li>
  )
}

/** Найближча наступна сесія: зал, час і скільки лишилося до початку. */
function NextUpRow({ session, schedule, now }) {
  const copy = usePublicCopy()
  const { labels } = useLanguage()
  const room = schedule?.roomsById.get(session.room_id)?.name
  const speaker = schedule?.speakersById.get(session.speaker_id)?.name
  const timezone = schedule?.timezone || 'UTC'
  const remaining = countdown(session.start_time, now)

  return (
    <li className="upnext">
      <span className="time">
        <span className="tag">{labels.next}</span>
        {formatTimeRange(session.start_time, session.end_time, timezone)}
      </span>
      <div className="detail">
        <h3>{copy(session.title)}</h3>
        {room && <span className="room"><MapPin size={15} aria-hidden="true" /> {copy(room)}</span>}
        {speaker && <p className="room">{speaker}</p>}
      </div>
      {remaining && <strong className="countdown">{remaining}</strong>}
    </li>
  )
}

export default function App() {
  const copy = usePublicCopy()
  const { labels } = useLanguage()
  const { schedule, error, isLoading, refresh } = useSchedule()
  const live = useHomeFeed(loadLiveSessions, demoTime ? undefined : 60000)
  const announcements = useHomeFeed(loadAnnouncements, 60000)
  // Той самий серверний список обраного, що й на /agenda (services/favorites.js),
  // інакше «Мій день» на головній і на /agenda показував різні набори.
  const { favoriteIds, toggle, error: favoriteError } = useFavorites()
  const [personal, setPersonal] = useState(false)
  usePublicTheme()
  const now = useNow()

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

  // "Happening Now" = те, що триває зараз (з сервера) + найближча наступна.
  // У демо-режимі "зараз" беремо з VITE_DEMO_TIME, інакше відлік і вибір
  // наступної сесії рахувалися б від реальної дати, а не від часу демо.
  const nextUp = useMemo(() => {
    const moment = demoTime ? new Date(demoTime) : now
    const liveIds = new Set(live.items.map(session => session.id))
    const { next } = withNextUp(sessions, moment)
    return next && !liveIds.has(next.id) ? next : null
  }, [live.items, sessions, now])

  return (
    <main className="event">
      <header>
        <div className="event-header-brand">
          <a href="#top" className="brand"><BrandMark size={28} /> Tech Forward</a>
          <LanguageSelect />
          <ThemeToggle />
        </div>
        <a href="#agenda" className="header-link">{labels.agenda} <ArrowDown size={15} aria-hidden="true" /></a>
      </header>

      <section className="poster" id="top">
        <div className="waves" aria-hidden="true">
          {Array.from({ length: 18 }, (_, i) => <i key={i} style={{ '--i': i }} />)}
        </div>
        <div className="poster-copy">
          <h1>{eventName === 'TECH FORWARD' ? <>TECH<br />FORWARD</> : eventName}</h1>
          {(eventDate || event?.location) && (
            <p className="event-meta">{[eventDate, copy(event.location)].filter(Boolean).join(' · ')}</p>
          )}
          <div className={shareStyles.heroActions}>
            <Link className="action" to="/agenda">{labels.viewAgenda} <ArrowDown size={17} /></Link>
            <ShareEventButton event={event} eventDateLabel={eventDate} />
          </div>
          <ConferenceCountdown
            event={event}
            sessions={sessions}
            isLoading={isLoading}
            now={demoTime ? new Date(demoTime) : undefined}
          />
        </div>
      </section>
      {!isLoading && schedule?.eventError && (
        <SectionStatus error={schedule.eventError} label="event details" retry={refresh} />
      )}

      <section className="schedule" aria-labelledby="home-live-title">
        <div className="heading"><h2 id="home-live-title">{labels.live}</h2></div>
        {demoTime && <p className="hint">Demo time: {demoTime}</p>}
        <SectionStatus
          isLoading={live.isLoading}
          error={live.error}
          empty={!live.items.length && !nextUp}
          label="live sessions"
          emptyMessage={copy("No sessions are happening right now.")}
          retry={live.retry}
        />
        {(live.items.length > 0 || nextUp) && (
          <ul aria-busy={isLoading || live.isLoading}>
            {live.items.map(session => <SessionRow key={session.id} session={session} schedule={schedule} />)}
            {nextUp && (
              <NextUpRow
                key={`next-${nextUp.id}`}
                session={nextUp}
                schedule={schedule}
                now={demoTime ? new Date(demoTime) : now}
              />
            )}
          </ul>
        )}
      </section>

      <section className="schedule" aria-labelledby="home-announcements-title">
        <div className="heading"><h2 id="home-announcements-title">{labels.announcements}</h2></div>
        <SectionStatus {...announcements} empty={!announcements.items.length} label="announcements" emptyMessage={copy("No announcements yet.")} />
        {announcements.items.length > 0 && (
          <ul>
            {announcements.items.map(announcement => (
              <li key={announcement.id}>
                <span className="time announcement-priority">{copy(announcement.priority)}</span>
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
          <h2 id="home-agenda-title">{labels.agenda}</h2>
          <div className="switch" aria-label={copy("Agenda view")} role="group">
            <button aria-pressed={!personal} onClick={() => setPersonal(false)}>{labels.all}</button>
            <button aria-pressed={personal} onClick={() => setPersonal(true)}>{labels.personal}</button>
          </div>
        </div>
        <SectionStatus
          isLoading={isLoading} error={error} empty={!visibleSessions.length}
          label="the agenda"
          emptyMessage={sessions.length ? copy("No sessions saved yet. Use Save to build your agenda.") : copy("No sessions have been scheduled.")}
          retry={refresh}
        />
        {favoriteError && (
          <p className="hint" role="alert">{copy('Your saved sessions could not be updated')}. {copy(favoriteError.message)}</p>
        )}
        {!isLoading && !error && conflictPairs.length > 0 && !personal && (
          <ConflictBanner pairs={conflictPairs} timezone={timezone} />
        )}
        {!isLoading && !error && visibleSessions.length > 0 && (
          <>
            <p className="hint">
              {personal
                ? copy("Your saved sessions, shared with the full agenda.")
                : copy("Pick the parallel sessions you want. Saved sessions sync with the agenda page.")}
            </p>
            {personal && <ExportToCalendar count={favoriteSessions.length} className="export-cal" />}
            <ul>
              {visibleSessions.map(session => (
                <SessionRow key={session.id} session={session} schedule={schedule}>
                  <button
                    className="pick"
                    aria-pressed={favoriteIds.has(session.id)}
                    aria-label={`${favoriteIds.has(session.id) ? copy('Remove from my agenda') : copy('Add to my agenda')}: ${copy(session.title)}`}
                    onClick={() => toggle(session.id)}
                  >
                    {favoriteIds.has(session.id)
                      ? <><Check size={16} aria-hidden="true" /> {labels.saved}</>
                      : <><CalendarPlus size={16} aria-hidden="true" /> {labels.save}</>}
                  </button>
                </SessionRow>
              ))}
            </ul>
          </>
        )}
        {!isLoading && !error && personal && !favoriteSessions.length && (
          <button className="choose link-arrow" onClick={() => setPersonal(false)}>{labels.choose} <ArrowRight size={16} aria-hidden="true" /></button>
        )}
        <p className="hint"><Link to="/agenda" className="full-link link-arrow">{labels.full} <ArrowRight size={16} aria-hidden="true" /></Link></p>
      </section>
      <AssistantWidget />
    </main>
  )
}