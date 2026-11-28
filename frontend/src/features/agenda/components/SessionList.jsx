import { groupByDay } from '../lib/sessions.js'
import SessionCard from './SessionCard.jsx'
import styles from '../agenda.module.css'

export function SessionList({
  sessions,
  timezone,
  rooms,
  roomsById,
  speakersById,
  favoriteIds,
  liveIds,
  clashIds,
  onOpen,
  onToggleFavorite,
}) {
  const groups = groupByDay(sessions, timezone)
  const showDayLabels = groups.length > 1

  return (
    <>
      {groups.map((group) => (
        <div key={group.key} className={styles.dayGroup}>
          {showDayLabels && <h3 className={styles.dayLabel}>{group.label}</h3>}
          <ul className={styles.list}>
            {group.sessions.map((session) => (
              <SessionCard
                key={session.id}
                session={session}
                room={roomsById?.get(session.room_id)}
                speaker={session.speaker_id ? speakersById?.get(session.speaker_id) : null}
                timezone={timezone}
                rooms={rooms}
                isFavorite={favoriteIds.has(session.id)}
                isLive={liveIds.has(session.id)}
                hasClash={clashIds.has(session.id)}
                onOpen={onOpen}
                onToggleFavorite={onToggleFavorite}
              />
            ))}
          </ul>
        </div>
      ))}
    </>
  )
}

export default SessionList
