import { useId, useRef, useState } from 'react'
import { Check, ChevronDown, Globe2 } from 'lucide-react'
import { useLanguage } from './language.js'
import styles from './language-select.module.css'

const options = { en: 'English', sk: 'Slovenčina', uk: 'Українська', ru: 'Русский', cs: 'Čeština', de: 'Deutsch', fr: 'Français', pl: 'Polski' }

export default function LanguageSelect() {
  const { language, setLanguage, labels } = useLanguage()
  const [open, setOpen] = useState(false)
  const trigger = useRef(null)
  const id = useId()

  function close() {
    trigger.current?.focus()
    setOpen(false)
  }

  return (
    <div
      className={styles.root}
      onPointerEnter={event => { if (event.pointerType === 'mouse') setOpen(true) }}
      onPointerLeave={event => {
        if (event.pointerType === 'mouse' && !event.currentTarget.querySelector('ul')?.contains(document.activeElement)) setOpen(false)
      }}
      onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false) }}
      onKeyDown={event => { if (event.key === 'Escape' && open) close() }}
    >
      <button ref={trigger} type="button" className={styles.trigger} aria-label={labels.language + ': ' + options[language]} aria-expanded={open} aria-controls={id} onClick={() => setOpen(true)}>
        <Globe2 size={16} aria-hidden="true" /> <span className={styles.name}>{options[language]}</span><span className={styles.code} aria-hidden="true">{language.toUpperCase()}</span> <ChevronDown size={15} aria-hidden="true" />
      </button>
      <div className={styles.panel} hidden={!open}>
        <ul id={id} className={styles.list}>
          {Object.entries(options).map(([code, name]) => (
            <li key={code}>
              <button type="button" lang={code} aria-pressed={language === code} onClick={() => { setLanguage(code); close() }}>
                <span>{name}</span>{language === code && <Check size={16} aria-hidden="true" />}
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}
