import { useEffect, useState } from 'react'
import { setDateLocale } from '../services/datetime.js'
import { localeFor } from './counts.js'
import { LanguageContext } from './language.js'
import { dictionaries } from './dictionaries.js'

const storageKey = 'tech-forward-language'

function readLanguage() {
  try {
    const saved = localStorage.getItem(storageKey)
    if (Object.hasOwn(dictionaries, saved)) return saved
  } catch {
    // Storage may be disabled.
  }
  return 'en'
}

export function LanguageProvider({ children }) {
  const [language, setLanguage] = useState(readLanguage)
  // Дати/час форматуються під мову ще до рендеру дочірніх компонентів.
  setDateLocale(localeFor(language))

  useEffect(() => () => setDateLocale('en-GB'), [])

  useEffect(() => {
    const previous = document.documentElement.lang
    document.documentElement.lang = language
    try {
      localStorage.setItem(storageKey, language)
    } catch {
      // The selected language still applies to the current page.
    }
    return () => { document.documentElement.lang = previous }
  }, [language])

  return (
    <LanguageContext.Provider value={{ language, setLanguage, labels: dictionaries[language] }}>
      {children}
    </LanguageContext.Provider>
  )
}
