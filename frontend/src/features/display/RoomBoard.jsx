import { Mic } from 'lucide-react'
import { countdown, formatTimeRange } from '../../services/datetime.js'
import styles from './display.module.css'

function TimeRange({ session, timeZone }) {
  return (
    <span className={styles.sessionTime}>
      {formatTimeRange(session.start_time, session.end_time, timeZone)}
    </span>
  )
}

function SessionItem({ session, speaker, timeZone, isCurrent, now }) {
  const startsIn = isCurrent ? '' : countdown(session.start_time, now)

  return (
    <li className={`${styles.session} ${isCurrent ? styles.sessionCurrent : styles.sessionNext}`}>
      <TimeRange session={session} timeZone={timeZone} />
      <p className={styles.sessionTitle}>{session.title?.trim() || 'Untitled session'}</p>
      {speaker ? (
        <p className={styles.speaker}>
          <Mic size={13} aria-hidden="true" />
          <span>{speaker.name}</span>
        </p>
      ) : null}
      {startsIn ? <p className={styles.speaker}>{startsIn}</p> : null}
    </li>
  )
}

/**
 * Один зал: спершу те, що відбувається зараз, потім найближча наступна сесія.
 * Порожній зал не приховується — відвідувач має бачити, що там нічого не йде.
 */
function RoomCard({ entry, speakersById, timeZone, now }) {
  const { room, current, next } = entry
  const isRoomLive = current.length > 0

  return (
    <section className={`${styles.room} ${isRoomLive ? styles.roomLive : ''}`}>
      <header className={styles.roomHead}>
        <h2 className={styles.roomName}>{room.name?.trim() || 'Room'}</h2>
        {room.location ? <p className={styles.roomLocation}>{room.location}</p> : null}
      </header>

      <div className={styles.block}>
        <h3 className={`${styles.blockLabel} ${isRoomLive ? styles.blockLabelLive : ''}`}>
          {isRoomLive ? <span className={styles.liveDot} aria-hidden="true" /> : null}
          Happening now
        </h3>
        {isRoomLive ? (
          <ul className={styles.sessionList}>
            {current.map((session) => (
              <SessionItem
                key={session.id}
                session={session}
                speaker={speakersById.get(session.speaker_id)}
                timeZone={timeZone}
                now={now}
                isCurrent
              />
            ))}
          </ul>
        ) : (
          <p className={styles.emptySlot}>No session running right now.</p>
        )}
      </div>

      <div className={styles.block}>
        <h3 className={styles.blockLabel}>Up next</h3>
        {next ? (
          <ul className={styles.sessionList}>
            <SessionItem
              session={next}
              speaker={speakersById.get(next.speaker_id)}
              timeZone={timeZone}
              now={now}
              isCurrent={false}
            />
          </ul>
        ) : (
          <p className={styles.emptySlot}>
            {isRoomLive ? 'Last session of the day in this room.' : 'Nothing else scheduled here.'}
          </p>
        )}
      </div>
    </section>
  )
}

/**
 * Сітка залів. Кількість колонок визначається кількістю залів, щоб один зал
 * не розтягувався на весь екран, а шість залів не тиснулися в один рядок.
 */
export default function RoomBoard({ board, speakersById, timeZone, now }) {
  return (
    <div
      className={styles.board}
      style={{ '--display-rooms': Math.min(Math.max(board.length, 1), 4) }}
      role="region"
      aria-label="Sessions by room"
    >
      {board.map((entry) => (
        <RoomCard
          key={entry.room.id}
          entry={entry}
          speakersById={speakersById}
          timeZone={timeZone}
          now={now}
        />
      ))}
    </div>
  )
}
