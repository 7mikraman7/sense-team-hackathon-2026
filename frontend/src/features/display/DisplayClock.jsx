import { CalendarDays } from 'lucide-react'
import { formatDate } from '../../services/datetime.js'
import styles from './display.module.css'

const CLOCK_FORMAT = {
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23',
}

function formatClockTime(now, timeZone) {
  return new Intl.DateTimeFormat('en-GB', { ...CLOCK_FORMAT, timeZone }).format(now)
}

export default function DisplayClock({ now, timeZone }) {
  const date = formatDate(now, timeZone)

  return (
    <div className={styles.clock}>
      <p className={styles.clockTime}>
        <time dateTime={now.toISOString()}>{formatClockTime(now, timeZone)}</time>
      </p>
      <p className={styles.clockDate}>
        <CalendarDays size={14} aria-hidden="true" />
        <span>{date}</span>
      </p>
      <p className={styles.clockZone}>{timeZone.replace(/_/g, ' ')}</p>
    </div>
  )
}
