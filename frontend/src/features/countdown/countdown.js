/**
 * Логіка відліку до початку конференції.
 *
 * Модуль чистий (без React і DOM), тому кожне правило перевіряється
 * детермінованими тестами з керованим «зараз».
 *
 * Джерело часу:
 * - `event.start_date` / `event.end_date` — календарні дати (`YYYY-MM-DD`)
 *   у поясі `event.timezone`, без часу доби;
 * - `sessions[].start_time` / `end_time` — точні моменти з offset.
 * Точні межі беруться з сесій, а дати заходу обмежують їх і слугують запасним
 * варіантом, коли сесій немає. Нічого не вигадується: якщо межі визначити
 * неможливо, стан буде `unknown` і відлік не показується.
 */
import { dayKey, isDateOnly, parseDate } from '../../services/datetime.js'
import { normalizeTimeZone } from '../display/displaySchedule.js'

/**
 * Рядки інтерфейсу зібрані в одному місці, щоб їх було легко перекласти.
 * Ключі для майбутньої i18n: `countdown.beforeLabel`, `countdown.liveTitle`,
 * `countdown.liveMessage`, `countdown.endedTitle`, `countdown.endedMessage`,
 * `countdown.unavailable`, `countdown.unit.days|hours|minutes|seconds`.
 */
export const COUNTDOWN_STRINGS = {
  beforeLabel: 'Conference starts in',
  liveTitle: 'Conference is live',
  liveMessage: 'The programme is running — check the agenda for rooms and times.',
  endedTitle: 'Conference has ended',
  endedMessage: 'Thank you for joining us. See you next time!',
  unavailable: 'Countdown unavailable',
  unit: { days: 'Days', hours: 'Hours', minutes: 'Minutes', seconds: 'Seconds' },
}

const DATE_ONLY_PARTS = /^(\d{4})-(\d{2})-(\d{2})$/
const SECOND_MS = 1000
const MINUTE_S = 60
const HOUR_S = 60 * MINUTE_S
const DAY_S = 24 * HOUR_S

/**
 * Зсув поясу відносно UTC на конкретний момент. `hourCycle: 'h23'` потрібен,
 * бо інакше опівночі Intl повертає «24» і дата з'їжджає на добу.
 */
function zonedOffsetMs(instant, timeZone) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).formatToParts(instant)

  const pick = (type) => Number(parts.find((part) => part.type === type)?.value)
  const asUtc = Date.UTC(
    pick('year'),
    pick('month') - 1,
    pick('day'),
    pick('hour'),
    pick('minute'),
    pick('second'),
  )
  // Відкидаємо мілісекунди, яких немає у форматованих частинах.
  return asUtc - Math.floor(instant.getTime() / SECOND_MS) * SECOND_MS
}

/**
 * Місцевий настінний час у заданому поясі -> абсолютний момент.
 * Другий прохід потрібен на переході літнього часу, коли зсув на початковому
 * припущенні й на уточненому моменті відрізняється.
 */
function zonedWallToInstant(year, month, day, hour, minute, second, timeZone) {
  const naive = Date.UTC(year, month - 1, day, hour, minute, second)
  const firstGuess = naive - zonedOffsetMs(new Date(naive), timeZone)
  return new Date(naive - zonedOffsetMs(new Date(firstGuess), timeZone))
}

function pad2(value) {
  return String(value).padStart(2, '0')
}

/** Календарна дата `YYYY-MM-DD` у поясі -> момент початку цієї доби. */
export function startOfDayInZone(dateOnly, timeZone) {
  const match = DATE_ONLY_PARTS.exec(typeof dateOnly === 'string' ? dateOnly.trim() : '')
  if (!match) return null

  const zone = normalizeTimeZone(timeZone)
  const date = zonedWallToInstant(
    Number(match[1]),
    Number(match[2]),
    Number(match[3]),
    0,
    0,
    0,
    zone,
  )

  // Неіснуючі дати (2027-02-30) прокручуються в наступний місяць — відкидаємо.
  return dayKey(date, zone) === match[0] ? date : null
}

/** Календарна дата `YYYY-MM-DD` у поясі -> остання мілісекунда цієї доби. */
export function endOfDayInZone(dateOnly, timeZone) {
  const match = DATE_ONLY_PARTS.exec(typeof dateOnly === 'string' ? dateOnly.trim() : '')
  if (!match) return null

  const nextDay = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]) + 1))
  const nextDateOnly = `${nextDay.getUTCFullYear()}-${pad2(nextDay.getUTCMonth() + 1)}-${pad2(
    nextDay.getUTCDate(),
  )}`
  const nextStart = startOfDayInZone(nextDateOnly, normalizeTimeZone(timeZone))
  return nextStart ? new Date(nextStart.getTime() - 1) : null
}

function boundaryStart(value, timeZone) {
  if (isDateOnly(value)) return startOfDayInZone(value, timeZone)
  // Повний ISO з offset теж приймаємо: це вже точний момент.
  return parseDate(value)
}

function boundaryEnd(value, timeZone) {
  if (isDateOnly(value)) return endOfDayInZone(value, timeZone)
  return parseDate(value)
}

function unknown(reason, timeZone) {
  return { ok: false, reason, start: null, end: null, timeZone, source: null }
}

/**
 * Межі заходу: початок — найраніша сесія, кінець — найпізніше завершення сесії
 * в межах календарних дат заходу. Якщо сесій немає (або всі поза межами дат),
 * беремо добу початку й добу завершення в поясі заходу.
 *
 * @returns {{ok: boolean, reason: string|null, start: Date|null, end: Date|null,
 *   timeZone: string, source: 'sessions'|'dates'|null}}
 */
export function resolveEventWindow(event, sessions = []) {
  const timeZone = normalizeTimeZone(event?.timezone)
  const rawStart = event?.start_date
  const rawEnd = event?.end_date ?? rawStart

  if (!rawStart) return unknown('missing_start_date', timeZone)

  const start = boundaryStart(rawStart, timeZone)
  if (!start) return unknown('invalid_start_date', timeZone)

  const end = boundaryEnd(rawEnd, timeZone)
  if (!end) return unknown('invalid_end_date', timeZone)
  if (end.getTime() <= start.getTime()) return unknown('invalid_range', timeZone)

  const list = Array.isArray(sessions) ? sessions : []
  const eventId = Number.isFinite(event?.id) ? event.id : null

  let firstStart = null
  let lastEnd = null

  for (const session of list) {
    // Чужі заходи не мають впливати на межі цього.
    if (eventId !== null && Number.isFinite(session?.event_id) && session.event_id !== eventId) {
      continue
    }

    const sessionStart = parseDate(session?.start_time)
    const sessionEnd = parseDate(session?.end_time)
    if (!sessionStart || !sessionEnd) continue
    // Сесія поза календарними датами заходу — це помилка даних, не межа.
    if (sessionStart < start || sessionStart > end) continue

    if (!firstStart || sessionStart < firstStart) firstStart = sessionStart
    if (!lastEnd || sessionEnd > lastEnd) lastEnd = sessionEnd
  }

  if (!firstStart) {
    return { ok: true, reason: null, start, end, timeZone, source: 'dates' }
  }

  const resolvedEnd = lastEnd && lastEnd > firstStart ? lastEnd : end
  return { ok: true, reason: null, start: firstStart, end: resolvedEnd, timeZone, source: 'sessions' }
}

/**
 * Стан заходу на момент `now`.
 * Межі включні так: `now < start` — до початку, `start <= now < end` — триває,
 * `now >= end` — завершився.
 */
export function getCountdownState(plan, now = new Date()) {
  const moment = now instanceof Date ? now : parseDate(now)
  if (!moment || Number.isNaN(moment.getTime())) {
    return { status: 'unknown', reason: 'invalid_now', remainingMs: 0 }
  }
  if (!plan || !plan.ok) {
    return { status: 'unknown', reason: plan?.reason ?? 'unknown_window', remainingMs: 0 }
  }

  const momentMs = moment.getTime()
  const startMs = plan.start.getTime()
  const endMs = plan.end.getTime()

  if (momentMs < startMs) {
    return { status: 'before', reason: null, remainingMs: startMs - momentMs }
  }
  if (momentMs < endMs) {
    return { status: 'live', reason: null, remainingMs: 0 }
  }
  return { status: 'ended', reason: null, remainingMs: 0 }
}

/**
 * Розбиття залишку на доби/години/хвилини/секунди.
 * Округлення вгору, як і в наявному `countdown()` у services/datetime.js:
 * остання неповна секунда читається як «1», а нулі з'являються рівно в момент
 * старту. Від'ємні значення затискаються до нуля.
 */
export function splitRemaining(remainingMs) {
  const safe = Number.isFinite(remainingMs) ? Math.max(0, remainingMs) : 0
  const totalSeconds = Math.ceil(safe / SECOND_MS)

  return {
    days: Math.floor(totalSeconds / DAY_S),
    hours: Math.floor((totalSeconds % DAY_S) / HOUR_S),
    minutes: Math.floor((totalSeconds % HOUR_S) / MINUTE_S),
    seconds: totalSeconds % MINUTE_S,
    totalSeconds,
  }
}

function plural(value, singular, pluralForm) {
  return `${value} ${value === 1 ? singular : pluralForm}`
}

/** Опис для скрінрідера: озвучується за запитом, а не щосекунди. */
export function describeRemaining(parts) {
  const pieces = []
  if (parts.days > 0) pieces.push(plural(parts.days, 'day', 'days'))
  pieces.push(plural(parts.hours, 'hour', 'hours'))
  pieces.push(plural(parts.minutes, 'minute', 'minutes'))
  pieces.push(plural(parts.seconds, 'second', 'seconds'))

  const last = pieces.pop()
  const tail = pieces.length ? `${pieces.join(', ')} and ${last}` : last
  return `${COUNTDOWN_STRINGS.beforeLabel} ${tail}.`
}

/**
 * Повний знімок для рендера: межі, стан і готові значення плиток.
 */
export function getCountdownView({ event, sessions, now = new Date() } = {}) {
  const timeZone = normalizeTimeZone(event?.timezone)
  const plan = resolveEventWindow(event, sessions)
  const state = getCountdownState(plan, now)
  const parts = splitRemaining(state.remainingMs)

  return {
    status: state.status,
    reason: state.reason,
    start: plan.ok ? plan.start : null,
    end: plan.ok ? plan.end : null,
    source: plan.ok ? plan.source : null,
    timeZone,
    remainingMs: state.remainingMs,
    parts,
    description: state.status === 'before' ? describeRemaining(parts) : '',
  }
}
