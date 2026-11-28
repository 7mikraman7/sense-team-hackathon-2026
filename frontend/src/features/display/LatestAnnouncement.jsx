import { Megaphone } from 'lucide-react'
import { formatTime } from '../../services/datetime.js'
import { getPriorityMeta } from './displaySchedule.js'
import styles from './display.module.css'

const TONE_CLASS = {
  urgent: styles.announcementUrgent,
  important: styles.announcementImportant,
}

const BADGE_CLASS = {
  urgent: styles.badgeUrgent,
  important: styles.badgeImportant,
}

/** Останнє оголошення. Пріоритет показано і кольором, і текстом. */
export default function LatestAnnouncement({ announcement, timeZone }) {
  if (!announcement) {
    return (
      <section className={styles.announcement} aria-labelledby="display-announcement-heading">
        <h2 id="display-announcement-heading" className={styles.announcementLabel}>
          Announcements
        </h2>
        <p className={styles.emptyAnnouncement}>
          <Megaphone size={18} aria-hidden="true" />
          No announcements yet. Updates from the organisers appear here.
        </p>
      </section>
    )
  }

  const priority = getPriorityMeta(announcement.priority).label.toLowerCase()
  const toneClass = TONE_CLASS[announcement.priority] ?? ''
  const postedAt = formatTime(announcement.created_at, timeZone)

  return (
    <section
      className={`${styles.announcement} ${toneClass}`}
      aria-labelledby="display-announcement-heading"
    >
      <div className={styles.announcementHead}>
        <h2 id="display-announcement-heading" className={styles.announcementLabel}>
          Latest announcement
        </h2>
        <span className={`${styles.badge} ${BADGE_CLASS[announcement.priority] ?? ''}`}>
          <Megaphone size={12} aria-hidden="true" />
          {priority}
        </span>
      </div>
      <p className={styles.announcementTitle}>
        {announcement.title?.trim() || 'Announcement'}
      </p>
      {announcement.message?.trim() ? (
        <p className={styles.announcementMessage}>{announcement.message.trim()}</p>
      ) : null}
      {postedAt ? (
        <p className={styles.announcementTime}>
          <time dateTime={announcement.created_at}>{postedAt}</time>
        </p>
      ) : null}
    </section>
  )
}
