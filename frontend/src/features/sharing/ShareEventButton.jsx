import { useCallback, useMemo, useRef, useState } from 'react'
import { Share2 } from 'lucide-react'
import { useLanguage } from '../../i18n/language.js'
import ShareEventDialog from './ShareEventDialog.jsx'
import { getSharingCopy } from './sharingCopy.js'
import styles from './sharing.module.css'

/**
 * Кнопка «Поділитися» для hero публічної головної.
 *
 * Стан відкриття живе тут, а не в App: головна не мусить знати про вікно,
 * а кнопку можна поставити будь-де на публічних сторінках.
 *
 * Фокус після закриття повертає саме кнопка: у Safari клік мишею не фокусує
 * <button>, тому покладатися на «елемент, активний до відкриття» не можна.
 */
export default function ShareEventButton({ event, eventDateLabel, className = '' }) {
  const { language } = useLanguage() ?? {}
  const copy = useMemo(() => getSharingCopy(language), [language])
  const [isOpen, setIsOpen] = useState(false)
  const triggerRef = useRef(null)

  const open = useCallback(() => setIsOpen(true), [])
  const close = useCallback(() => {
    setIsOpen(false)
    triggerRef.current?.focus()
  }, [])

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        className={`${styles.trigger} ${className}`.trim()}
        onClick={open}
        aria-haspopup="dialog"
        aria-expanded={isOpen}
      >
        <Share2 size={17} aria-hidden="true" />
        {copy.shareEvent}
      </button>

      {isOpen ? (
        <ShareEventDialog event={event} eventDateLabel={eventDateLabel} onClose={close} />
      ) : null}
    </>
  )
}