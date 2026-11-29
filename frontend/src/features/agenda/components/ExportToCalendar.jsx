import { usePublicCopy } from '../../../i18n/language.js'
import { CalendarPlus } from 'lucide-react'
import { favoritesCalendarUrl } from '../../../services/favorites.js'

export default function ExportToCalendar({ count, className }) {
  const copy = usePublicCopy()
  if (!count) return null
  return (
    <a className={className} href={favoritesCalendarUrl()} download="my-agenda.ics">
      <CalendarPlus size={16} aria-hidden="true" /> {copy("Export to Calendar")}
    </a>
  )
}
