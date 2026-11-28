import { publicCopy } from './public-copy.js'
import { createContext, useContext } from 'react'

export const LanguageContext = createContext(null)

export function useLanguage() {
  return useContext(LanguageContext)
}

export function usePublicCopy() {
  const language = useLanguage()?.language ?? 'en'
  const index = ['sk', 'uk', 'ru', 'cs', 'de', 'fr', 'pl'].indexOf(language)
  return (text) => publicCopy[text]?.[index] ?? text
}
