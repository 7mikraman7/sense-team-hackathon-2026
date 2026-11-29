/**
 * Форматування дат/часу в часовому поясі заходу.
 * Час із бекенду приходить як ISO 8601 з offset (2027-05-12T09:00:00+02:00),
 * тому момент часу однозначний. Дати без часу (start_date/end_date) не можна
 * парсити як UTC-опівніч — інакше в західних поясах з'їжджає день.
 */

const formatterCache = new Map()

/**
 * Мова відображення дат. Адмінка та /display її не чіпають і лишаються 'en-GB';
 * публічні сторінки виставляють її через LanguageProvider (setDateLocale).
 */
const DEFAULT_LOCALE = 'en-GB'
let activeLocale = DEFAULT_LOCALE

export function setDateLocale(locale) {
  activeLocale = locale || DEFAULT_LOCALE
}

export function getDateLocale() {
  return activeLocale
}

function getFormatter(options) {
  const key = `${activeLocale}|${JSON.stringify(options)}`
  let formatter = formatterCache.get(key)
  if (!formatter) {
    formatter = new Intl.DateTimeFormat(activeLocale, options)
    formatterCache.set(key, formatter)
  }
  return formatter
}

/** Одиниці часу та «Starts in» для кожної мови (за першими двома літерами локалі). */
const UNITS = {
  en: { min: 'min', hour: 'h', startsIn: 'Starts in' },
  sk: { min: 'min', hour: 'h', startsIn: 'Začína o' },
  uk: { min: 'хв', hour: 'год', startsIn: 'Початок через' },
  ru: { min: 'мин', hour: 'ч', startsIn: 'Начало через' },
  cs: { min: 'min', hour: 'h', startsIn: 'Začíná za' },
  de: { min: 'Min.', hour: 'Std.', startsIn: 'Beginnt in' },
  fr: { min: 'min', hour: 'h', startsIn: 'Commence dans' },
  pl: { min: 'min', hour: 'godz.', startsIn: 'Start za' },
}

function units() {
  return UNITS[activeLocale.slice(0, 2)] ?? UNITS.en
}

function capitalize(text) {
  return text ? text.charAt(0).toLocaleUpperCase(activeLocale) + text.slice(1) : text
}

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/

export function isDateOnly(value) {
  return typeof value === 'string' && DATE_ONLY.test(value)
}

export function parseDate(value) {
  if (!value) return null
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value
  // Дата без часу: фіксуємо полудень UTC і форматуємо з timeZone: 'UTC',
  // щоб календарна дата не залежала від поясу браузера.
  const source = isDateOnly(value) ? `${value}T12:00:00Z` : value
  const date = new Date(source)
  return Number.isNaN(date.getTime()) ? null : date
}

function optionsFor(value, options) {
  return isDateOnly(value) ? { ...options, timeZone: 'UTC' } : options
}

export function formatTime(value, timeZone) {
  const date = parseDate(value)
  if (!date) return ''
  return getFormatter(
    optionsFor(value, { hour: '2-digit', minute: '2-digit', hour12: false, timeZone }),
  ).format(date)
}

export function formatTimeRange(startValue, endValue, timeZone) {
  const start = formatTime(startValue, timeZone)
  const end = formatTime(endValue, timeZone)
  if (!start) return end
  if (!end || end === start) return start
  return `${start} — ${end}`
}

export function formatDate(value, timeZone, options = {}) {
  const date = parseDate(value)
  if (!date) return ''
  return capitalize(
    getFormatter(
      optionsFor(value, {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
        timeZone,
        ...options,
      }),
    ).format(date),
  )
}

export function formatDateRange(startValue, endValue, timeZone) {
  const start = formatDate(startValue, timeZone)
  if (!start) return ''
  const end = formatDate(endValue, timeZone)
  if (!end || end === start) return start
  return `${start} — ${end}`
}

/** Ключ для групування за календарним днем у поясі заходу (YYYY-MM-DD). */
export function dayKey(value, timeZone) {
  const date = parseDate(value)
  if (!date) return ''
  const parts = getFormatter(
    optionsFor(value, { year: 'numeric', month: '2-digit', day: '2-digit', timeZone }),
  ).formatToParts(date)
  const pick = (type) => parts.find((part) => part.type === type)?.value || ''
  return `${pick('year')}-${pick('month')}-${pick('day')}`
}

export function formatDuration(startValue, endValue) {
  const start = parseDate(startValue)
  const end = parseDate(endValue)
  if (!start || !end) return ''
  const minutes = Math.round((end - start) / 60000)
  if (minutes <= 0) return ''
  const { min, hour } = units()
  if (minutes < 60) return `${minutes} ${min}`
  const hours = Math.floor(minutes / 60)
  const rest = minutes % 60
  return rest ? `${hours} ${hour} ${rest} ${min}` : `${hours} ${hour}`
}

export function isLive(session, now = new Date()) {
  const start = parseDate(session?.start_time)
  const end = parseDate(session?.end_time)
  if (!start || !end) return false
  return start <= now && now < end
}

/**
 * Відлік до початку: "Starts in 12 min", "Starts in 2 h 5 min".
 * Округлення вгору, щоб за 30 секунд до початку не показувати "0 min".
 * Далі ніж за добу відлік не має сенсу — краще показати дату, тому '' .
 * Для сесії, що вже почалася (або без часу), теж '' .
 */
export function countdown(startValue, now = new Date()) {
  const start = parseDate(startValue)
  if (!start) return ''
  const minutes = Math.ceil((start - now) / 60000)
  if (!Number.isFinite(minutes) || minutes <= 0) return ''
  if (minutes > 24 * 60) return ''
  const { min, hour, startsIn } = units()
  if (minutes < 60) return `${startsIn} ${minutes} ${min}`
  const hours = Math.floor(minutes / 60)
  const rest = minutes % 60
  return rest ? `${startsIn} ${hours} ${hour} ${rest} ${min}` : `${startsIn} ${hours} ${hour}`
}
