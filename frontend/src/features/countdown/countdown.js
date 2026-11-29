import { dayKey, isDateOnly, parseDate } from '../../services/datetime.js'
import { normalizeTimeZone } from '../display/displaySchedule.js'
import {
  DEFAULT_COUNTDOWN_LANGUAGE,
  countdownCopy,
  getCountdownCopy,
  pluralForm,
} from './countdownCopy.js'

export const COUNTDOWN_STRINGS = countdownCopy[DEFAULT_COUNTDOWN_LANGUAGE]

const DATE_ONLY_PARTS = /^(\d{4})-(\d{2})-(\d{2})$/
const SECOND_MS = 1000
const MINUTE_S = 60
const HOUR_S = 60 * MINUTE_S
const DAY_S = 24 * HOUR_S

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
  return asUtc - Math.floor(instant.getTime() / SECOND_MS) * SECOND_MS
}

function zonedWallToInstant(year, month, day, hour, minute, second, timeZone) {
  const naive = Date.UTC(year, month - 1, day, hour, minute, second)
  const firstGuess = naive - zonedOffsetMs(new Date(naive), timeZone)
  return new Date(naive - zonedOffsetMs(new Date(firstGuess), timeZone))
}

function pad2(value) {
  return String(value).padStart(2, '0')
}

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

  return dayKey(date, zone) === match[0] ? date : null
}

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
  return parseDate(value)
}

function boundaryEnd(value, timeZone) {
  if (isDateOnly(value)) return endOfDayInZone(value, timeZone)
  return parseDate(value)
}

function unknown(reason, timeZone) {
  return { ok: false, reason, start: null, end: null, timeZone, source: null }
}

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
    if (eventId !== null && Number.isFinite(session?.event_id) && session.event_id !== eventId) {
      continue
    }

    const sessionStart = parseDate(session?.start_time)
    const sessionEnd = parseDate(session?.end_time)
    if (!sessionStart || !sessionEnd) continue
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

function unitText(language, unit, count, copy) {
  const forms = copy.unitForms?.[unit]
  if (!forms) return String(count)
  return `${count} ${forms[pluralForm(language, count)] ?? forms.many}`
}

export function describeRemaining(parts, language = DEFAULT_COUNTDOWN_LANGUAGE) {
  const copy = getCountdownCopy(language)
  const pieces = []
  if (parts.days > 0) pieces.push(unitText(language, 'days', parts.days, copy))
  pieces.push(unitText(language, 'hours', parts.hours, copy))
  pieces.push(unitText(language, 'minutes', parts.minutes, copy))
  pieces.push(unitText(language, 'seconds', parts.seconds, copy))

  const last = pieces.pop()
  const tail = pieces.length ? `${pieces.join(', ')} ${copy.conjunction} ${last}` : last
  return `${copy.beforeLabel} ${tail}.`
}

export function getCountdownView({
  event,
  sessions,
  now = new Date(),
  language = DEFAULT_COUNTDOWN_LANGUAGE,
} = {}) {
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
    language,
    remainingMs: state.remainingMs,
    parts,
    description: state.status === 'before' ? describeRemaining(parts, language) : '',
  }
}
