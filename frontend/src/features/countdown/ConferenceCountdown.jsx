import { useEffect, useState } from 'react'
import { CalendarClock, CircleCheck, Radio } from 'lucide-react'
import { useLanguage } from '../../i18n/language.js'
import { DEFAULT_COUNTDOWN_LANGUAGE, getCountdownCopy } from './countdownCopy.js'
import { getCountdownView } from './countdown.js'
import styles from './countdown.module.css'

const TICK_MS = 1000
const UNITS = ['days', 'hours', 'minutes', 'seconds']

const pad2 = (value) => String(value).padStart(2, '0')

function useCountdownNow(active) {
  const [now, setNow] = useState(() => new Date())

  useEffect(() => {
    if (!active) return undefined

    let timer
    let cancelled = false

    function schedule() {
      timer = window.setTimeout(tick, TICK_MS - (Date.now() % TICK_MS))
    }

    function tick() {
      if (cancelled) return
      setNow(new Date())
      schedule()
    }

    function resync() {
      if (cancelled) return
      window.clearTimeout(timer)
      setNow(new Date())
      schedule()
    }

    schedule()
    document.addEventListener('visibilitychange', resync)
    window.addEventListener('focus', resync)
    window.addEventListener('pageshow', resync)

    return () => {
      cancelled = true
      window.clearTimeout(timer)
      document.removeEventListener('visibilitychange', resync)
      window.removeEventListener('focus', resync)
      window.removeEventListener('pageshow', resync)
    }
  }, [active])

  return now
}

function Tiles({ parts, unitLabels }) {
  return (
    <ul className={styles.tiles} aria-hidden="true">
      {UNITS.map((unit) => (
        <li key={unit} className={styles.tile}>
          <span className={styles.value}>
            {unit === 'days' ? String(parts.days) : pad2(parts[unit])}
          </span>
          <span className={styles.unit}>{unitLabels[unit]}</span>
        </li>
      ))}
    </ul>
  )
}

export default function ConferenceCountdown({
  event,
  sessions,
  labels,
  className,
  isLoading = false,
  now: fixedNow,
}) {
  const language = useLanguage()?.language ?? DEFAULT_COUNTDOWN_LANGUAGE
  const copy = { ...getCountdownCopy(language), ...labels }

  const liveNow = useCountdownNow(Boolean(event?.start_date) && !fixedNow)
  const view = getCountdownView({ event, sessions, now: fixedNow ?? liveNow, language })
  const root = [styles.countdown, className].filter(Boolean).join(' ')

  if (isLoading && view.source !== 'sessions') {
    return (
      <div className={root} data-countdown-state="pending">
        <p className={styles.label}>
          <CalendarClock size={13} aria-hidden="true" />
          {copy.beforeLabel}
        </p>
        <p className={styles.message} role="status">{copy.loading}</p>
      </div>
    )
  }

  if (view.status === 'unknown') {
    return (
      <div className={root} data-countdown-state="unknown">
        <p className={styles.label}>
          <CalendarClock size={13} aria-hidden="true" />
          {copy.unavailable}
        </p>
        <p className={styles.message}>{copy.missingSchedule}</p>
      </div>
    )
  }

  if (view.status === 'live') {
    return (
      <div className={root} data-countdown-state="live">
        <p className={`${styles.status} ${styles.statusLive}`} role="status">
          <Radio size={16} aria-hidden="true" />
          <span className={styles.statusText}>
            <strong>{copy.liveTitle}</strong>
            <span className={styles.message}>{copy.liveMessage}</span>
          </span>
        </p>
      </div>
    )
  }

  if (view.status === 'ended') {
    return (
      <div className={root} data-countdown-state="ended">
        <p className={styles.status} role="status">
          <CircleCheck size={16} aria-hidden="true" />
          <span className={styles.statusText}>
            <strong>{copy.endedTitle}</strong>
            <span className={styles.message}>{copy.endedMessage}</span>
          </span>
        </p>
      </div>
    )
  }

  return (
    <div
      className={root}
      data-countdown-state="before"
      data-countdown-start={view.start.toISOString()}
    >
      <p className={styles.label}>
        <CalendarClock size={13} aria-hidden="true" />
        {copy.beforeLabel}
      </p>
      <Tiles parts={view.parts} unitLabels={copy.unit} />
      <span className="sr-only" aria-live="off">
        {view.description}
      </span>
    </div>
  )
}