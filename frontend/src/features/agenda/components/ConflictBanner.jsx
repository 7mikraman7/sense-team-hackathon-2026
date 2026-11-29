import { useLanguage, usePublicCopy } from '../../../i18n/language.js'
import { formatClashes } from '../../../i18n/counts.js'
import { AlertTriangle } from 'lucide-react'
import { formatTimeRange } from '../../../services/datetime.js'
import styles from '../agenda.module.css'

/** Попередження про перетин у часі серед обраних сесій (docs/api.md). */
export function ConflictBanner({ pairs, timezone }) {
  const copy = usePublicCopy()
  const { language } = useLanguage()
  if (!pairs.length) return null

  return (
    <div className={styles.clash} role="status">
      <AlertTriangle size={19} className={styles.clashIcon} aria-hidden="true" />
      <div>
        <p className={styles.clashTitle}>
          {pairs.length === 1
            ? copy("One clash in your agenda")
            : formatClashes(pairs.length, language)}
        </p>
        <ul className={styles.clashText} style={{ paddingLeft: 18, margin: 0 }}>
          {pairs.map(({ session_a: a, session_b: b }) => (
            <li key={`${a.id}-${b.id}`}>
              <strong>{copy(a.title)}</strong> ({formatTimeRange(a.start_time, a.end_time, timezone)})
              {' '}{copy("overlaps")} <strong>{copy(b.title)}</strong> (
              {formatTimeRange(b.start_time, b.end_time, timezone)})
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}

export default ConflictBanner
