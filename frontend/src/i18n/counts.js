export const LOCALES = {
  en: 'en-GB',
  sk: 'sk-SK',
  uk: 'uk-UA',
  ru: 'ru-RU',
  cs: 'cs-CZ',
  de: 'de-DE',
  fr: 'fr-FR',
  pl: 'pl-PL',
}

export function localeFor(language) {
  return LOCALES[language] ?? LOCALES.en
}

const WORDS = {
  sessions: {
    en: { one: 'session', other: 'sessions' },
    sk: { one: 'prednáška', few: 'prednášky', other: 'prednášok' },
    uk: { one: 'сесія', few: 'сесії', many: 'сесій', other: 'сесії' },
    ru: { one: 'сессия', few: 'сессии', many: 'сессий', other: 'сессии' },
    cs: { one: 'přednáška', few: 'přednášky', other: 'přednášek' },
    de: { one: 'Session', other: 'Sessions' },
    fr: { one: 'session', other: 'sessions' },
    pl: { one: 'sesja', few: 'sesje', many: 'sesji', other: 'sesji' },
  },
  rooms: {
    en: { one: 'room', other: 'rooms' },
    sk: { one: 'sála', few: 'sály', other: 'sál' },
    uk: { one: 'зала', few: 'зали', many: 'залів', other: 'зали' },
    ru: { one: 'зал', few: 'зала', many: 'залов', other: 'зала' },
    cs: { one: 'sál', few: 'sály', other: 'sálů' },
    de: { one: 'Raum', other: 'Räume' },
    fr: { one: 'salle', other: 'salles' },
    pl: { one: 'sala', few: 'sale', many: 'sal', other: 'sali' },
  },
}

export function countWord(kind, count, language = 'en') {
  const forms = WORDS[kind][language] ?? WORDS[kind].en
  const category = new Intl.PluralRules(localeFor(language)).select(count)
  return forms[category] ?? forms.other
}

export function formatCount(kind, count, language = 'en') {
  return `${count} ${countWord(kind, count, language)}`
}

const OF = { sk: 'z', uk: 'з', ru: 'из', cs: 'z', de: 'von', fr: 'sur', pl: 'z' }

export function formatFiltered(visible, total, language = 'en') {
  if (language === 'en' || !OF[language]) return `${visible} of ${total} ${countWord('sessions', total)}`
  const noun = countWord('sessions', 2, language)
  const label = noun.charAt(0).toLocaleUpperCase(localeFor(language)) + noun.slice(1)
  return `${label}: ${visible} ${OF[language]} ${total}`
}

const CLASHES = {
  en: n => `${n} clashes in your agenda`,
  sk: n => `Prekrytia vo vašom programe: ${n}`,
  uk: n => `Збігів у вашій програмі: ${n}`,
  ru: n => `Пересечений в вашей программе: ${n}`,
  cs: n => `Překryvy ve vašem programu: ${n}`,
  de: n => `Überschneidungen in Ihrem Programm: ${n}`,
  fr: n => `Conflits dans votre programme : ${n}`,
  pl: n => `Kolizje w Twoim programie: ${n}`,
}

export function formatClashes(count, language = 'en') {
  return (CLASHES[language] ?? CLASHES.en)(count)
}
