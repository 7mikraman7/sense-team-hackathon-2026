import { useEffect, useMemo, useRef } from 'react'
import { useSearchParams } from 'react-router-dom'
import {
  CalendarClock,
  CalendarDays,
  LoaderCircle,
  MapPin,
  Maximize,
  Minimize,
  MonitorPlay,
  RefreshCw,
  TriangleAlert,
  Wifi,
  WifiOff,
} from 'lucide-react'
import useNow from '../features/agenda/hooks/useNow.js'
import DisplayClock from '../features/display/DisplayClock.jsx'
import DisplayQr from '../features/display/DisplayQr.jsx'
import LatestAnnouncement from '../features/display/LatestAnnouncement.jsx'
import RoomBoard from '../features/display/RoomBoard.jsx'
import {
  buildRoomBoard,
  getEventPhase,
  getFirstUpcomingSession,
  getLatestAnnouncement,
  normalizeTimeZone,
} from '../features/display/displaySchedule.js'
import { parseEventId, useDisplayData } from '../features/display/useDisplayData.js'
import { useFullscreen } from '../features/display/useFullscreen.js'
import { EVENT_ID } from '../services/api.js'
import { formatDate, formatDateRange, formatTime } from '../services/datetime.js'
import styles from '../features/display/display.module.css'

const CLOCK_TICK_MS = 1000

/** Фаза заходу одним рядком — щоб порожній розклад не виглядав як збій. */
function phaseMessage(phase, event, sessions, timeZone, now) {
  if (phase === 'before') {
    const first = getFirstUpcomingSession(sessions, now)
    if (!first) return 'The programme has not been published yet.'
    const day = formatDate(first.start_time, timeZone, { weekday: undefined })
    const time = formatTime(first.start_time, timeZone)
    const title = first.title?.trim() || 'Untitled session'
    return `The programme has not started yet. First session: ${title}${day ? ` — ${day}` : ''}${time ? `, ${time}` : ''}.`
  }
  if (phase === 'after') return 'The programme for this event has finished.'
  if (phase === 'unknown') {
    return `Programme dates are not published yet for ${event.name?.trim() || 'this event'}.`
  }
  return null
}

export default function LiveDisplay() {
  const [searchParams] = useSearchParams()
  const requestedEventId = parseEventId(searchParams.get('event'))
  const eventId = requestedEventId ?? EVENT_ID

  const now = useNow(CLOCK_TICK_MS)
  const pageRef = useRef(null)
  const { isFullscreen, isSupported: canFullscreen, toggle: toggleFullscreen } = useFullscreen(pageRef)
  const { data, isLoading, isRefreshing, error, isConnected, refresh } = useDisplayData(eventId)

  const event = data?.event ?? null
  const timeZone = normalizeTimeZone(event?.timezone)

  const board = useMemo(() => {
    if (!data) return []
    return buildRoomBoard(data.rooms, data.sessions, now)
  }, [data, now])

  const announcement = useMemo(() => getLatestAnnouncement(data?.announcements), [data])

  useEffect(() => {
    const name = event?.name?.trim()
    document.title = name ? `${name} — Live display` : 'Live display — SenseEvent'
    return () => {
      document.title = 'SenseEvent'
    }
  }, [event])

  const eventDateLabel = event ? formatDateRange(event.start_date, event.end_date, timeZone) : ''
  const phase = event ? getEventPhase(event, now, timeZone).phase : 'unknown'
  const notice = event ? phaseMessage(phase, event, data?.sessions ?? [], timeZone, now) : null
  const updatedLabel = data?.fetchedAt ? formatTime(data.fetchedAt, timeZone) : ''
  const failedResources = data?.errors?.map((entry) => entry.resource) ?? []

  const renderBody = () => {
    if (!data && isLoading) {
      return (
        <div className={styles.state} role="status">
          <LoaderCircle
            size={34}
            className={`${styles.stateIcon} ${styles.spin}`}
            aria-hidden="true"
          />
          <p className={styles.stateTitle}>Loading the live programme…</p>
          <p className={styles.stateText}>
            Event, rooms, sessions and announcements are fetched from the public API.
          </p>
        </div>
      )
    }

    if (!data || data.eventError || !event) {
      const message =
        error?.status === 404
          ? 'This event does not exist or has been removed.'
          : (error?.message ??
            'The event could not be loaded. Check that the API is reachable from this screen.')
      return (
        <div className={styles.state} role="alert">
          <TriangleAlert size={34} className={styles.stateIcon} aria-hidden="true" />
          <p className={styles.stateTitle}>The live programme is unavailable</p>
          <p className={styles.stateText}>{message}</p>
          <button type="button" className={styles.controlButton} onClick={refresh}>
            <RefreshCw size={14} aria-hidden="true" />
            Try again
          </button>
        </div>
      )
    }

    if (board.length === 0) {
      return (
        <div className={styles.state}>
          <CalendarDays size={32} className={styles.stateIcon} aria-hidden="true" />
          <p className={styles.stateTitle}>No rooms configured for this event</p>
          <p className={styles.stateText}>
            Sessions appear here once rooms and agenda items are added in the admin console.
          </p>
        </div>
      )
    }

    return (
      <RoomBoard board={board} speakersById={data.speakersById} timeZone={timeZone} now={now} />
    )
  }

  const hasInvalidEventParam = searchParams.has('event') && requestedEventId === null

  return (
    <div className={styles.page} ref={pageRef}>
      <header className={styles.header}>
        <div className={styles.headerMain}>
          <p className={styles.brand}>
            <span className={styles.brandMark}>
              <MonitorPlay size={14} aria-hidden="true" />
            </span>
            SenseEvent · Live display
          </p>
          <h1 className={styles.eventName}>{event?.name?.trim() || 'Conference programme'}</h1>
          <p className={styles.eventMeta}>
            {eventDateLabel ? (
              <span>
                <CalendarDays size={14} aria-hidden="true" />
                <span>{eventDateLabel}</span>
              </span>
            ) : null}
            {event?.location ? (
              <span>
                <MapPin size={14} aria-hidden="true" />
                <span>{event.location}</span>
              </span>
            ) : null}
            <span>
              <CalendarClock size={14} aria-hidden="true" />
              <span>{timeZone.replace(/_/g, ' ')}</span>
            </span>
          </p>
        </div>
        <DisplayClock now={now} timeZone={timeZone} />
      </header>

      <main className={styles.main} aria-label="Live programme">
        {hasInvalidEventParam ? (
          <p className={styles.banner} role="status">
            <TriangleAlert size={14} aria-hidden="true" />
            <span className={styles.bannerText}>
              The event link is not valid, so the default event is shown.
            </span>
          </p>
        ) : null}

        {!isConnected && data ? (
          <p className={styles.banner} role="status">
            <WifiOff size={14} aria-hidden="true" />
            <span className={styles.bannerText}>
              Connection lost. Showing the last programme from {updatedLabel || 'an earlier update'} and
              retrying every 15 seconds.
            </span>
          </p>
        ) : null}

        {isConnected && event && failedResources.length > 0 ? (
          <p className={styles.banner} role="status">
            <TriangleAlert size={14} aria-hidden="true" />
            <span className={styles.bannerText}>
              Some data could not be refreshed ({failedResources.join(', ')}). Showing the last known
              values.
            </span>
          </p>
        ) : null}

        {event && notice ? (
          <p className={styles.banner} role="status">
            <CalendarClock size={14} aria-hidden="true" />
            <span className={styles.bannerText}>{notice}</span>
          </p>
        ) : null}

        {renderBody()}

        {data && event ? (
          <div className={styles.bottom}>
            <LatestAnnouncement announcement={announcement} timeZone={timeZone} />
            <DisplayQr />
          </div>
        ) : null}
      </main>

      <footer className={styles.footer}>
        <div className={styles.footerStatus}>
          <span className={styles.statusItem}>
            {isConnected ? <Wifi size={13} aria-hidden="true" /> : <WifiOff size={13} aria-hidden="true" />}
            <span aria-live="polite">
              {isConnected
                ? `Live · updated ${updatedLabel || '—'} · refreshes every 15 s`
                : 'Reconnecting · refreshes every 15 s'}
            </span>
          </span>
          {event?.timezone && event.timezone !== timeZone ? (
            <span className={styles.connectionWarning}>
              <TriangleAlert size={13} aria-hidden="true" />
              Unknown timezone “{event.timezone}”, showing UTC.
            </span>
          ) : null}
        </div>

        <div className={styles.controls}>
          <button
            type="button"
            className={styles.controlButton}
            onClick={refresh}
            disabled={isRefreshing}
          >
            <RefreshCw
              size={14}
              className={isRefreshing ? styles.spin : undefined}
              aria-hidden="true"
            />
            {isRefreshing ? 'Refreshing…' : 'Refresh now'}
          </button>
          {canFullscreen ? (
            <button type="button" className={styles.controlButton} onClick={toggleFullscreen}>
              {isFullscreen ? (
                <Minimize size={14} aria-hidden="true" />
              ) : (
                <Maximize size={14} aria-hidden="true" />
              )}
              {isFullscreen ? 'Exit fullscreen' : 'Fullscreen'}
            </button>
          ) : null}
        </div>
      </footer>
    </div>
  )
}
