import { useLanguage, usePublicCopy } from '../../../i18n/language.js'
import { formatCount, formatFiltered } from '../../../i18n/counts.js'
import { CalendarCheck, CalendarPlus, Search, X } from 'lucide-react'
import { roomAccent } from '../lib/rooms.js'
import styles from '../agenda.module.css'

export function AgendaFilters({
  rooms,
  roomId,
  allRooms,
  query,
  favoritesOnly,
  calendarUrl,
  calendarBusy = false,
  roomCounts,
  visibleCount,
  totalCount,
  isFiltered,
  onSelectRoom,
  onSelectAllRooms,
  onQueryChange,
  onToggleFavoritesOnly,
  onReset,
}) {
  const copy = usePublicCopy()
  const { language } = useLanguage()
  return (
    <section className={styles.filters} aria-label={copy("Filter sessions")}>
      <div className={styles.filterTop}>
        <div className={styles.searchWrap}>
          <Search size={16} className={styles.searchIcon} aria-hidden="true" />
          <label className={styles.srOnly} htmlFor="agenda-search">
            {copy("Search sessions")}
          </label>
          <input
            id="agenda-search"
            type="search"
            className={styles.search}
            placeholder={copy("Search sessions, speakers or rooms")}
            value={query}
            onChange={(event) => onQueryChange(event.target.value)}
          />
          {query && (
            <button
              type="button"
              className={styles.clearSearch}
              aria-label={copy("Clear search")}
              onClick={() => onQueryChange('')}
            >
              <X size={15} aria-hidden="true" />
            </button>
          )}
        </div>
        <button
          type="button"
          className={styles.favToggle}
          aria-pressed={favoritesOnly}
          onClick={onToggleFavoritesOnly}
        >
          <CalendarCheck size={16} aria-hidden="true" />
          {copy("My agenda")}
        </button>
        {calendarUrl && (
          <a
            className={`${styles.favToggle} ${calendarBusy ? styles.favToggleBusy : ''}`}
            href={calendarUrl}
            aria-disabled={calendarBusy || undefined}
            tabIndex={calendarBusy ? -1 : undefined}
            onClick={calendarBusy ? (event) => event.preventDefault() : undefined}
          >
            <CalendarPlus size={16} aria-hidden="true" />
            {copy("Add to calendar")}
          </a>
        )}
      </div>

      <div className={styles.rooms} role="group" aria-label={copy("Filter by room")}>
        <button
          type="button"
          className={styles.roomChip}
          aria-pressed={roomId === allRooms}
          onClick={onSelectAllRooms}
        >
          {copy("All rooms")}
          <span className={styles.roomCount}>{totalCount}</span>
        </button>
        {rooms.map((room) => (
          <button
            key={room.id}
            type="button"
            className={styles.roomChip}
            aria-pressed={roomId === room.id}
            onClick={() => onSelectRoom(room.id)}
          >
            <span
              className={styles.roomDots}
              style={{ background: roomAccent(room.id, rooms) }}
              aria-hidden="true"
            />
            {copy(room.name)}
            <span className={styles.roomCount}>{roomCounts.get(room.id) || 0}</span>
          </button>
        ))}
      </div>

      <div className={styles.filterFoot}>
        <span aria-live="polite">
          {isFiltered
            ? formatFiltered(visibleCount, totalCount, language)
            : formatCount('sessions', totalCount, language)}
        </span>
        {isFiltered && (
          <button type="button" className={styles.reset} onClick={onReset}>
            {copy("Reset filters")}
          </button>
        )}
      </div>
    </section>
  )
}

export default AgendaFilters
