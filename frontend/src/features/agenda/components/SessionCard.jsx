import { usePublicCopy } from '../../../i18n/language.js'
import { AlertTriangle, CalendarPlus, Check, Clock, MapPin, User } from 'lucide-react'
import { formatDuration, formatTimeRange } from '../../../services/datetime.js'
import { roomAccent } from '../lib/rooms.js'
import styles from '../agenda.module.css'

export function SessionCard({ session, room, speaker, timezone, rooms, isFavorite, isLive, hasClash, onOpen, onToggleFavorite }) {
  const copy = usePublicCopy()
  const cardClass = [
    styles.card,
    isLive ? styles.cardLive : '',
    hasClash ? styles.cardClash : '',
  ]
    .filter(Boolean)
    .join(' ')

  return (
    <li
      className={cardClass}
      style={{ '--accent': roomAccent(session.room_id, rooms) }}
    >
      <div className={styles.cardTime}>
        <span className={styles.cardTimeMain}>
          {formatTimeRange(session.start_time, session.end_time, timezone)}
        </span>
        <span className={styles.cardDuration}>
          {formatDuration(session.start_time, session.end_time)}
        </span>
      </div>

      <div className={styles.cardBody}>
        <h3 className={styles.cardTitle}>
          <button type="button" className={styles.cardButton} onClick={() => onOpen(session)}>
            {session.title}
          </button>
        </h3>

        <div className={styles.cardMeta}>
          {room && (
            <span>
              <MapPin size={14} aria-hidden="true" /> {room.name}
            </span>
          )}
          {speaker ? (
            <span>
              <User size={14} aria-hidden="true" /> {speaker.name}
            </span>
          ) : (
            <span>{copy("No speaker")}</span>
          )}
          <span>
            <Clock size={14} aria-hidden="true" /> {formatTimeRange(session.start_time, session.end_time, timezone)}
          </span>
        </div>

        {session.description && <p className={styles.cardDescription}>{session.description}</p>}

        {(isLive || hasClash) && (
          <div className={styles.badges}>
            {isLive && (
              <span className={`${styles.badge} ${styles.badgeLive}`}>
                <span className={styles.liveDot} aria-hidden="true" /> Live now
              </span>
            )}
            {hasClash && (
              <span className={`${styles.badge} ${styles.badgeClash}`}>
                <AlertTriangle size={12} aria-hidden="true" /> Overlaps another pick
              </span>
            )}
          </div>
        )}
      </div>

      <div className={styles.cardAside}>
        <button
          type="button"
          className={styles.favButton}
          aria-pressed={isFavorite}
          aria-label={`${isFavorite ? 'Remove from' : 'Add to'} my agenda: ${session.title}`}
          onClick={() => onToggleFavorite(session.id)}
        >
          {isFavorite ? (
            <Check size={15} aria-hidden="true" />
          ) : (
            <CalendarPlus size={15} aria-hidden="true" />
          )}
          {isFavorite ? 'Saved' : 'Save'}
        </button>
        <button type="button" className={styles.detailsButton} onClick={() => onOpen(session)}>
          Details
        </button>
      </div>
    </li>
  )
}

export default SessionCard
