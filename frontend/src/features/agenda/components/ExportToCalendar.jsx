import { usePublicCopy } from '../../../i18n/language.js'
import { CalendarPlus } from 'lucide-react'
import { favoritesCalendarUrl } from '../../../services/favorites.js'

/**
 * Експорт обраних сесій у календар (Google / Apple / Outlook) через файл .ics.
 * Бекенд сам формує файл, тому це звичайне посилання без fetch.
 * Без збережених сесій кнопку не показуємо.
 */
export default function ExportToCalendar({ count, className }) {
  const copy = usePublicCopy()
  if (!count) return null
  return (
    <a className={className} href={favoritesCalendarUrl()} download="my-agenda.ics">
      <CalendarPlus size={16} aria-hidden="true" /> {copy("Export to Calendar")}
    </a>
  )
}
