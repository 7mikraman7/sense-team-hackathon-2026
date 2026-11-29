import { publicCopy } from './public-copy.js'
import { publicCopyMore } from './public-copy-more.js'
import { createContext, useContext } from 'react'
import { dictionaries } from './dictionaries.js'

// Без LanguageProvider (тести, ізольовані компоненти) працює англійська.
export const LanguageContext = createContext({ language: 'en', setLanguage: () => {}, labels: dictionaries.en })

export function useLanguage() {
  return useContext(LanguageContext)
}

const allCopy = { ...publicCopy, ...publicCopyMore }
const ORDER = ['sk', 'uk', 'ru', 'cs', 'de', 'fr', 'pl']

export function usePublicCopy() {
  const language = useLanguage()?.language ?? 'en'
  const index = ORDER.indexOf(language)
  // Невідомий текст (наприклад, назва сесії, введена в адмінці) лишається як є.
  return (text) => allCopy[text]?.[index] ?? text
}
