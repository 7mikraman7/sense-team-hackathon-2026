import { useLanguage, usePublicCopy } from '../../../i18n/language.js'
import { CalendarPlus, Clock, MapPin } from 'lucide-react'
import { formatDuration, formatTimeRange } from '../../../services/datetime.js'
import styles from '../agenda.module.css'

/** Happening Now / Up next. Дані бере з серверного /api/sessions/now. */
export function HappeningNow({ mode, sessions, roomsById, timezone, onOpen, onToggleFavorite, isFavorite }) {
  const copy = usePublicCopy()
  const { labels } = useLanguage()
  if (!sessions.length) return null

  const isLiveMode = mode === 'live'

  return (
    <section className={`${styles.now} ${isLiveMode ? styles.nowLive : ''}`} aria-live="polite">
      <div className={styles.nowHead}>
        {isLiveMode && <span className={styles.liveDot} aria-hidden="true" />}
        <h2 className={styles.nowTitle}>
          {isLiveMode ? copy("Happening now") : copy("Up next")}
          <span className={styles.srOnly}> — {isLiveMode ? copy("Sessions live right now") : copy("Next session")}</span>
        </h2>
      </div>
      <ul className={styles.nowList}>
        {sessions.map((session) => {
          const room = roomsById?.get(session.room_id)
          const favorite = isFavorite(session.id)
          return (
            <li key={session.id} className={styles.nowItem}>
              <div className={styles.nowItemMain}>
                <h3 className={styles.nowItemTitle}>
                  <button type="button" className={styles.cardButton} onClick={() => onOpen(session)}>
                    {copy(session.title)}
                  </button>
                </h3>
                <div className={styles.nowItemMeta}>
                  <span>
                    <Clock size={13} aria-hidden="true" />{' '}
                    {formatTimeRange(session.start_time, session.end_time, timezone)}
                  </span>
                  {room && (
                    <span>
                      <MapPin size={13} aria-hidden="true" /> {copy(room.name)}
                    </span>
                  )}
                  <span>{formatDuration(session.start_time, session.end_time)}</span>
                </div>
              </div>
              <button
                type="button"
                className={styles.favButton}
                aria-pressed={favorite}
                aria-label={`${favorite ? copy('Remove from my agenda') : copy('Add to my agenda')}: ${copy(session.title)}`}
                onClick={() => onToggleFavorite(session.id)}
              >
                <CalendarPlus size={15} aria-hidden="true" />
                {favorite ? labels.saved : labels.save}
              </button>
            </li>
          )
        })}
      </ul>
    </section>
  )
}

export default HappeningNow
