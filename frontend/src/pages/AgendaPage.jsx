import { usePublicCopy } from '../i18n/language.js'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, CalendarDays, MapPin, RefreshCw, SearchX, TriangleAlert } from 'lucide-react'
import BrandMark from '../components/BrandMark.jsx'
import { useSchedule } from '../hooks/useSchedule.js'
import { formatDateRange, isLive } from '../services/datetime.js'
import { favoritesExportUrl } from '../services/favorites.js'
import AgendaFilters from '../features/agenda/components/AgendaFilters.jsx'
import ConflictBanner from '../features/agenda/components/ConflictBanner.jsx'
import ExportToCalendar from '../features/agenda/components/ExportToCalendar.jsx'
import ThemeToggle from '../features/theme/ThemeToggle.jsx'
import { usePublicTheme } from '../features/theme/useTheme.js'
import HappeningNow from '../features/agenda/components/HappeningNow.jsx'
import SessionDetails from '../features/agenda/components/SessionDetails.jsx'
import SessionList from '../features/agenda/components/SessionList.jsx'
import { useAgendaFilters } from '../features/agenda/hooks/useAgendaFilters.js'
import { useFavorites } from '../features/agenda/hooks/useFavorites.js'
import { useHappeningNow } from '../features/agenda/hooks/useHappeningNow.js'
import { useNow } from '../features/agenda/hooks/useNow.js'
import { conflictSessionIds, conflictsFor, findConflicts } from '../features/agenda/lib/conflicts.js'
import { liveOrNext } from '../features/agenda/lib/sessions.js'
import LanguageSelect from '../i18n/LanguageSelect.jsx'
import { useLanguage } from '../i18n/language.js'
import { formatCount } from '../i18n/counts.js'
import styles from '../features/agenda/agenda.module.css'

const EMPTY = []

function ScheduleSkeleton() {
  return (
    <div className={styles.skeleton} aria-hidden="true">
      {Array.from({ length: 4 }, (_, index) => (
        <div key={index} className={styles.skeletonRow} />
      ))}
    </div>
  )
}

function ErrorBanner({ error, onRetry }) {
  const copy = usePublicCopy()
  const offline = error?.code === 'network_error'
  return (
    <div className={styles.banner} role="alert">
      <div className={styles.bannerBody}>
        <TriangleAlert size={19} aria-hidden="true" />
        <div>
          <p className={styles.bannerTitle}>
            {offline ? copy("Cannot reach the schedule service") : copy("Could not load the agenda")}
          </p>
          <p className={styles.bannerText}>
            {offline
              ? copy("The API at the configured address is not responding. Check that the backend is running and try again.")
              : copy(error?.message) || copy("Unexpected error.")}
          </p>
        </div>
      </div>
      <button type="button" className={styles.retry} onClick={onRetry}>
        <RefreshCw size={15} aria-hidden="true" /> {copy("Try again")}
      </button>
    </div>
  )
}

export default function AgendaPage() {
  const copy = usePublicCopy()
  const { labels, language } = useLanguage()
  const { schedule, error, isLoading, refresh } = useSchedule()
  const { sessions: nowFromServer } = useHappeningNow()
  const { favoriteIds, isFavorite, toggle, isSaving: isSavingFavorites, error: favoriteError } = useFavorites()
  const now = useNow()
  usePublicTheme()

  // Стабільні значення для залежностей хуків (schedule спочатку null).
  const sessions = schedule?.sessions ?? EMPTY
  const rooms = schedule?.rooms ?? EMPTY
  const roomsById = schedule?.roomsById
  const speakersById = schedule?.speakersById
  const timezone = schedule?.timezone || 'UTC'
  const event = schedule?.event

  const filters = useAgendaFilters(sessions, { roomsById, speakersById, favoriteIds })
  const [selectedId, setSelectedId] = useState(null)

  const favoriteSessions = useMemo(
    () => sessions.filter((session) => favoriteIds.has(session.id)),
    [sessions, favoriteIds],
  )

  // Конфлікти рахуємо локально тим самим правилом, що й сервер.
  const conflictPairs = useMemo(() => findConflicts(favoriteSessions), [favoriteSessions])
  const clashIds = useMemo(() => conflictSessionIds(favoriteSessions), [favoriteSessions])

  const visibleSessions = filters.visibleSessions
  const totalCount = sessions.length

  const liveIds = useMemo(() => {
    const ids = new Set(nowFromServer.map((session) => session.id))
    for (const session of sessions) {
      if (isLive(session, now)) ids.add(session.id)
    }
    return ids
  }, [nowFromServer, sessions, now])

  const happeningNow = useMemo(
    () => liveOrNext(nowFromServer.length ? nowFromServer : sessions, now),
    [nowFromServer, sessions, now],
  )

  const selectedSession = selectedId ? schedule?.sessionsById?.get(selectedId) ?? null : null

  const closeDetails = useCallback(() => setSelectedId(null), [])

  useEffect(() => {
    if (!selectedSession) return
    const onKey = (event) => {
      if (event.key === 'Escape') setSelectedId(null)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [selectedSession])

  useEffect(() => {
    const previous = document.title
    document.title = `${labels.agenda} · Tech Forward`
    return () => { document.title = previous }
  }, [labels.agenda])

  const eventTitle = event?.name || 'TECH FORWARD'
  const dateLabel = event ? formatDateRange(event.start_date, event.end_date, timezone) : ''

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <Link to="/" className={styles.brand}>
          <BrandMark size={28} /> Tech Forward
        </Link>
        <div className={styles.headerActions}>
          <LanguageSelect />
          <ThemeToggle />
        </div>
      </header>

      <section className={styles.hero}>
        <Link to="/" className={styles.backLink}>
          <ArrowLeft size={15} aria-hidden="true" /> {labels.backHome}
        </Link>
        <p className={styles.eyebrow}>{eventTitle} {labels.agenda}</p>
        <h1 className={styles.title}>{labels.agenda}</h1>
        <p className={styles.subtitle}>
          {copy("Browse every session, filter by room, search by speaker or topic, and save the talks you want to attend.")}
        </p>
        <div className={styles.meta}>
          {dateLabel && (
            <span>
              <CalendarDays size={15} aria-hidden="true" /> {dateLabel}
            </span>
          )}
          {event?.location && (
            <span>
              <MapPin size={15} aria-hidden="true" /> {copy(event.location)}
            </span>
          )}
          {schedule && (
            <span>
              <CalendarDays size={15} aria-hidden="true" /> {formatCount('sessions', schedule.sessionCount, language)} ·{' '}
              {formatCount('rooms', rooms.length, language)}
            </span>
          )}
        </div>
      </section>

      {error && <ErrorBanner error={error} onRetry={refresh} />}
      {favoriteError && (
        <div className={styles.banner} role="alert">
          <div className={styles.bannerBody}>
            <TriangleAlert size={19} aria-hidden="true" />
            <div>
              <p className={styles.bannerTitle}>{copy("Your saved sessions could not be updated")}</p>
              <p className={styles.bannerText}>{copy(favoriteError.message)}</p>
            </div>
          </div>
        </div>
      )}

      {!isLoading && happeningNow.sessions.length > 0 && !filters.favoritesOnly && (
        <section className={styles.section} aria-label={happeningNow.mode === 'live' ? copy("Happening now") : copy("Up next")}>
          <HappeningNow
            mode={happeningNow.mode}
            sessions={happeningNow.sessions}
            roomsById={roomsById}
            timezone={timezone}
            onOpen={(session) => setSelectedId(session.id)}
            onToggleFavorite={toggle}
            isFavorite={isFavorite}
          />
        </section>
      )}

      {conflictPairs.length > 0 && (
        <section className={styles.section} aria-label={copy("Schedule conflicts")}>
          <ConflictBanner pairs={conflictPairs} timezone={timezone} />
        </section>
      )}

      {!error && (
        <AgendaFilters
          rooms={rooms}
          roomId={filters.roomId}
          allRooms={filters.allRooms}
          query={filters.query}
          favoritesOnly={filters.favoritesOnly}
          calendarUrl={
            filters.favoritesOnly && favoriteSessions.length > 0 ? favoritesExportUrl() : null
          }
          calendarBusy={isSavingFavorites}
          roomCounts={filters.roomCounts}
          visibleCount={visibleSessions.length}
          totalCount={filters.favoritesOnly ? favoriteSessions.length : totalCount}
          isFiltered={filters.isFiltered}
          onSelectRoom={filters.setRoomId}
          onSelectAllRooms={filters.setAllRooms}
          onQueryChange={filters.setQuery}
          onToggleFavoritesOnly={filters.toggleFavoritesOnly}
          onReset={filters.clear}
        />
      )}

      <section className={styles.section} aria-label={copy("Sessions")}>
        {filters.favoritesOnly && (
          <ExportToCalendar count={favoriteSessions.length} className={styles.exportCal} />
        )}
        {isLoading && !schedule ? (
          <ScheduleSkeleton />
        ) : visibleSessions.length > 0 ? (
          <SessionList
            sessions={visibleSessions}
            timezone={timezone}
            rooms={rooms}
            roomsById={roomsById}
            speakersById={speakersById}
            favoriteIds={favoriteIds}
            liveIds={liveIds}
            clashIds={clashIds}
            onOpen={(session) => setSelectedId(session.id)}
            onToggleFavorite={toggle}
          />
        ) : (
          <div className={styles.empty}>
            <SearchX size={26} aria-hidden="true" />
            <p className={styles.emptyTitle}>
              {filters.favoritesOnly
                ? copy("Nothing saved yet")
                : error
                  ? copy("The agenda is unavailable")
                  : copy("No sessions match these filters")}
            </p>
            <p className={styles.emptyText}>
              {filters.favoritesOnly
                ? copy("Use the Save button on any session to build your personal agenda.")
                : error
                  ? copy("Fix the connection and reload the schedule to see the programme.")
                  : copy("Try another room, a different search term, or clear the filters.")}
            </p>
            {filters.isFiltered && (
              <button type="button" className={styles.favToggle} onClick={filters.clear}>
                {copy("Reset filters")}
              </button>
            )}
          </div>
        )}
      </section>

      {selectedSession && (
        <SessionDetails
          session={selectedSession}
          room={roomsById?.get(selectedSession.room_id)}
          speaker={
            selectedSession.speaker_id ? speakersById?.get(selectedSession.speaker_id) : null
          }
          clashes={conflictsFor(selectedSession, favoriteSessions)}
          timezone={timezone}
          rooms={rooms}
          isFavorite={isFavorite}
          onClose={closeDetails}
          onToggleFavorite={toggle}
        />
      )}
    </div>
  )
}
