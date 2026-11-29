import { usePublicCopy } from '../../../i18n/language.js'
import { useCallback, useEffect, useRef } from 'react'
import {
  AlertTriangle,
  CalendarPlus,
  Check,
  Clock,
  ExternalLink,
  Images,
  MapPin,
  User,
  X,
} from 'lucide-react'
import { formatDuration, formatTimeRange } from '../../../services/datetime.js'
import { initials, roomAccent } from '../lib/rooms.js'
import styles from '../agenda.module.css'

const FOCUSABLE =
  'a[href], button:not([disabled]), input, select, textarea, [tabindex]:not([tabindex="-1"])'

export function SessionDetails({ session, room, speaker, clashes, timezone, rooms, isFavorite, onClose, onToggleFavorite }) {
  const copy = usePublicCopy()
  const dialogRef = useRef(null)
  const closeRef = useRef(null)
  const returnFocusRef = useRef(null)

  const handleKeyDown = useCallback(
    (event) => {
      if (event.key === 'Escape') {
        event.stopPropagation()
        onClose()
        return
      }
      if (event.key !== 'Tab' || !dialogRef.current) return
      const nodes = Array.from(dialogRef.current.querySelectorAll(FOCUSABLE)).filter(
        (node) => node.offsetParent !== null,
      )
      if (!nodes.length) return
      const first = nodes[0]
      const last = nodes[nodes.length - 1]
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault()
        first.focus()
      }
    },
    [onClose],
  )

  useEffect(() => {
    returnFocusRef.current = document.activeElement
    closeRef.current?.focus()
    const { overflow } = document.body.style
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = overflow
      const target = returnFocusRef.current
      if (target && typeof target.focus === 'function') target.focus()
    }
  }, [])

  const favorite = isFavorite(session.id)

  return (
    <div
      className={styles.backdrop}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <div
        ref={dialogRef}
        className={styles.dialog}
        role="dialog"
        aria-modal="true"
        aria-labelledby="session-details-title"
        onKeyDown={handleKeyDown}
      >
        <button ref={closeRef} type="button" className={styles.close} onClick={onClose} aria-label={copy("Close session details")}>
          <X size={18} aria-hidden="true" />
        </button>

        <span className={styles.dialogEyebrow} style={{ '--accent': roomAccent(session.room_id, rooms) }}>
          <span
            className={styles.roomDots}
            style={{ background: roomAccent(session.room_id, rooms) }}
            aria-hidden="true"
          />
          {room ? copy(room.name) : copy('Room TBA')}
        </span>

        <h2 id="session-details-title" className={styles.dialogTitle}>
          {copy(session.title)}
        </h2>

        <div className={styles.dialogMeta}>
          <div className={styles.dialogMetaRow}>
            <Clock size={16} aria-hidden="true" />
            <span>
              <span className={styles.dialogMetaLabel}>{copy("Time")}</span>
              {formatTimeRange(session.start_time, session.end_time, timezone)} ·{' '}
              {formatDuration(session.start_time, session.end_time)}
            </span>
          </div>
          {room && (
            <div className={styles.dialogMetaRow}>
              <MapPin size={16} aria-hidden="true" />
              <span>
                <span className={styles.dialogMetaLabel}>{copy("Room")}</span>
                {copy(room.name)}
                {room.location ? ` — ${copy(room.location)}` : ''}
              </span>
            </div>
          )}
        </div>

        {session.description && <p className={styles.dialogDescription}>{copy(session.description)}</p>}

        {speaker && (
          <div className={styles.dialogSpeaker}>
            {speaker.photo_url ? (
              <img className={styles.avatarImage} src={speaker.photo_url} alt="" />
            ) : (
              <span className={styles.avatar} aria-hidden="true">
                {initials(speaker.name)}
              </span>
            )}
            <div>
              <p className={styles.dialogSpeakerName}>
                <User size={13} aria-hidden="true" /> {speaker.name}
              </p>
              {speaker.bio && <p className={styles.dialogSpeakerBio}>{copy(speaker.bio)}</p>}
            </div>
          </div>
        )}

        {clashes.length > 0 && (
          <div className={styles.clash} role="note">
            <AlertTriangle size={18} className={styles.clashIcon} aria-hidden="true" />
            <div>
              <p className={styles.clashTitle}>{copy("Overlaps another saved session")}</p>
              <p className={styles.clashText}>
                {clashes.map((item) => copy(item.title)).join(', ')}
              </p>
            </div>
          </div>
        )}

        {(session.presentation_url || session.photos_url) && (
          <div className={styles.dialogLinks}>
            {session.presentation_url && (
              <a
                className={styles.dialogLink}
                href={session.presentation_url}
                target="_blank"
                rel="noreferrer noopener"
              >
                <ExternalLink size={15} aria-hidden="true" /> {copy("Presentation")}
              </a>
            )}
            {session.photos_url && (
              <a
                className={styles.dialogLink}
                href={session.photos_url}
                target="_blank"
                rel="noreferrer noopener"
              >
                <Images size={15} aria-hidden="true" /> {copy("Photos")}
              </a>
            )}
          </div>
        )}

        <div className={styles.dialogActions}>
          <button
            type="button"
            className={styles.primary}
            aria-pressed={favorite}
            onClick={() => onToggleFavorite(session.id)}
          >
            {favorite ? <Check size={16} aria-hidden="true" /> : <CalendarPlus size={16} aria-hidden="true" />}
            {favorite ? copy('In my agenda') : copy('Add to my agenda')}
          </button>
        </div>
      </div>
    </div>
  )
}

export default SessionDetails
