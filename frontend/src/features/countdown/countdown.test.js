import { describe, expect, it } from 'vitest'
import {
  COUNTDOWN_STRINGS,
  describeRemaining,
  endOfDayInZone,
  getCountdownState,
  getCountdownView,
  resolveEventWindow,
  splitRemaining,
  startOfDayInZone,
} from './countdown.js'

// Реальні дані сіду: 12 травня 2027, Europe/Prague, відкриття о 09:00.
const EVENT = {
  id: 1,
  name: 'TECH FORWARD',
  start_date: '2027-05-12',
  end_date: '2027-05-12',
  timezone: 'Europe/Prague',
  location: 'Tech Forward Conference Centre',
}

const SESSIONS = [
  { id: 1, event_id: 1, start_time: '2027-05-12T09:00:00+02:00', end_time: '2027-05-12T10:00:00+02:00' },
  { id: 2, event_id: 1, start_time: '2027-05-12T10:15:00+02:00', end_time: '2027-05-12T11:00:00+02:00' },
  { id: 3, event_id: 1, start_time: '2027-05-12T14:30:00+02:00', end_time: '2027-05-12T15:30:00+02:00' },
]

// 2027-05-12T09:00:00+02:00 == 07:00Z
const REAL_START = '2027-05-12T07:00:00.000Z'
const REAL_END = '2027-05-12T13:30:00.000Z'

const at = (iso) => new Date(iso)

describe('resolveEventWindow', () => {
  it('бере точні межі з сесій, а не з календарних дат', () => {
    const plan = resolveEventWindow(EVENT, SESSIONS)

    expect(plan.ok).toBe(true)
    expect(plan.source).toBe('sessions')
    expect(plan.timeZone).toBe('Europe/Prague')
    expect(plan.start.toISOString()).toBe(REAL_START)
    expect(plan.end.toISOString()).toBe(REAL_END)
  })

  it('падає назад на добу заходу, коли сесій немає', () => {
    const plan = resolveEventWindow(EVENT, [])

    expect(plan.ok).toBe(true)
    expect(plan.source).toBe('dates')
    // 2027-05-12T00:00 Europe/Prague (CEST, +02:00) == 2027-05-11T22:00Z
    expect(plan.start.toISOString()).toBe('2027-05-11T22:00:00.000Z')
    expect(plan.end.toISOString()).toBe('2027-05-12T21:59:59.999Z')
  })

  it('ігнорує сесії іншого заходу та сесії поза календарними датами', () => {
    const plan = resolveEventWindow(EVENT, [
      { id: 9, event_id: 2, start_time: '2027-05-12T05:00:00+02:00', end_time: '2027-05-12T06:00:00+02:00' },
      { id: 8, event_id: 1, start_time: '2027-06-01T09:00:00+02:00', end_time: '2027-06-01T10:00:00+02:00' },
      ...SESSIONS,
    ])

    expect(plan.start.toISOString()).toBe(REAL_START)
    expect(plan.end.toISOString()).toBe(REAL_END)
  })

  it('підтримує багатоденний захід', () => {
    const multi = { ...EVENT, end_date: '2027-05-14' }
    const sessions = [
      ...SESSIONS,
      { id: 4, event_id: 1, start_time: '2027-05-14T11:00:00+02:00', end_time: '2027-05-14T17:00:00+02:00' },
    ]
    const plan = resolveEventWindow(multi, sessions)

    expect(plan.start.toISOString()).toBe(REAL_START)
    expect(plan.end.toISOString()).toBe('2027-05-14T15:00:00.000Z')
  })

  it('без start_date повертає unknown, а не вигадану дату', () => {
    const plan = resolveEventWindow({ ...EVENT, start_date: undefined }, SESSIONS)

    expect(plan.ok).toBe(false)
    expect(plan.reason).toBe('missing_start_date')
    expect(plan.start).toBeNull()
    expect(plan.end).toBeNull()
  })

  it('відкидає неіснуючу календарну дату', () => {
    const plan = resolveEventWindow({ ...EVENT, start_date: '2027-02-30' }, [])

    expect(plan.ok).toBe(false)
    expect(plan.reason).toBe('invalid_start_date')
  })

  it('відкидає сміття замість дати', () => {
    expect(resolveEventWindow({ ...EVENT, start_date: 'next spring' }, []).reason).toBe(
      'invalid_start_date',
    )
    expect(resolveEventWindow({ ...EVENT, start_date: null }, []).reason).toBe('missing_start_date')
  })

  it('відкидає перевернутий діапазон дат', () => {
    const plan = resolveEventWindow(
      { ...EVENT, start_date: '2027-05-14', end_date: '2027-05-12' },
      [],
    )

    expect(plan.ok).toBe(false)
    expect(plan.reason).toBe('invalid_range')
  })

  it('end_date необов\'язковий: береться start_date', () => {
    const plan = resolveEventWindow({ ...EVENT, end_date: undefined }, [])

    expect(plan.ok).toBe(true)
    expect(plan.end.toISOString()).toBe('2027-05-12T21:59:59.999Z')
  })
})

describe('межі доби в поясі заходу', () => {
  it('startOfDayInZone враховує літній час', () => {
    expect(startOfDayInZone('2027-05-12', 'Europe/Prague').toISOString()).toBe(
      '2027-05-11T22:00:00.000Z',
    )
    expect(startOfDayInZone('2027-01-12', 'Europe/Prague').toISOString()).toBe(
      '2027-01-11T23:00:00.000Z',
    )
  })

  it('endOfDayInZone — остання мілісекунда доби', () => {
    expect(endOfDayInZone('2027-05-12', 'Europe/Prague').toISOString()).toBe(
      '2027-05-12T21:59:59.999Z',
    )
  })

  it('некоректний пояс не ламає розрахунок', () => {
    const plan = resolveEventWindow({ ...EVENT, timezone: 'Mars/Olympus' }, [])

    expect(plan.timeZone).toBe('UTC')
    expect(plan.ok).toBe(true)
    expect(plan.start.toISOString()).toBe('2027-05-12T00:00:00.000Z')
  })
})

describe('getCountdownState', () => {
  const plan = resolveEventWindow(EVENT, SESSIONS)

  it('до початку повертає залишок і статус before', () => {
    const state = getCountdownState(plan, at('2027-05-01T07:00:00.000Z'))

    expect(state.status).toBe('before')
    expect(state.remainingMs).toBe(11 * 24 * 60 * 60 * 1000)
  })

  it('рівно в момент старту — уже live', () => {
    expect(getCountdownState(plan, at(REAL_START)).status).toBe('live')
  })

  it('посередині заходу — live', () => {
    expect(getCountdownState(plan, at('2027-05-12T09:00:00.000Z')).status).toBe('live')
  })

  it('рівно в момент завершення — уже ended', () => {
    expect(getCountdownState(plan, at(REAL_END)).status).toBe('ended')
  })

  it('після заходу — ended', () => {
    const state = getCountdownState(plan, at('2028-01-01T00:00:00.000Z'))

    expect(state.status).toBe('ended')
    expect(state.remainingMs).toBe(0)
  })

  it('некоректний now дає unknown', () => {
    expect(getCountdownState(plan, 'не дата').status).toBe('unknown')
    expect(getCountdownState(plan, new Date('nope')).reason).toBe('invalid_now')
  })

  it('невалідний план дає unknown із причиною', () => {
    expect(getCountdownState(null, at(REAL_START)).reason).toBe('unknown_window')
    expect(getCountdownState({ ok: false, reason: 'missing_start_date' }).reason).toBe(
      'missing_start_date',
    )
  })
})

describe('splitRemaining', () => {
  it('розкладає залишок на доби/години/хвилини/секунди', () => {
    const ms = ((2 * 24 + 3) * 3600 + 4 * 60 + 5) * 1000
    const parts = splitRemaining(ms)

    expect(parts).toMatchObject({ days: 2, hours: 3, minutes: 4, seconds: 5 })
  })

  it('ніколи не показує від\'ємних значень', () => {
    expect(splitRemaining(-5000)).toMatchObject({ days: 0, hours: 0, minutes: 0, seconds: 0 })
    expect(splitRemaining(Number.NaN)).toMatchObject({ days: 0, hours: 0, minutes: 0, seconds: 0 })
    expect(splitRemaining(Number.NEGATIVE_INFINITY).totalSeconds).toBe(0)
  })

  it('остання неповна секунда читається як 1 і нулі з\'являються рівно на старті', () => {
    expect(splitRemaining(999).seconds).toBe(1)
    expect(splitRemaining(1).seconds).toBe(1)
    expect(splitRemaining(0).seconds).toBe(0)
  })

  it('переходить через межу одиниць виміру', () => {
    expect(splitRemaining(60 * 1000)).toMatchObject({ minutes: 1, seconds: 0 })
    expect(splitRemaining(59 * 1000)).toMatchObject({ minutes: 0, seconds: 59 })
    expect(splitRemaining(3600 * 1000)).toMatchObject({ hours: 1, minutes: 0, seconds: 0 })
    expect(splitRemaining(86400 * 1000)).toMatchObject({ days: 1, hours: 0, minutes: 0, seconds: 0 })
  })
})

describe('describeRemaining', () => {
  it('не озвучує нульові доби', () => {
    const text = describeRemaining({ days: 0, hours: 5, minutes: 7, seconds: 9 })

    expect(text).toBe('Conference starts in 5 hours, 7 minutes and 9 seconds.')
    expect(text).not.toContain('0 days')
  })

  it('використовує однину для одиниці', () => {
    expect(describeRemaining({ days: 1, hours: 1, minutes: 1, seconds: 1 })).toBe(
      'Conference starts in 1 day, 1 hour, 1 minute and 1 second.',
    )
  })
})

describe('getCountdownView', () => {
  it('показує реальний залишок до відкриття 12 травня 2027, 09:00 Europe/Prague', () => {
    const view = getCountdownView({
      event: EVENT,
      sessions: SESSIONS,
      now: at('2027-05-11T07:00:00.000Z'),
    })

    expect(view.status).toBe('before')
    expect(view.source).toBe('sessions')
    expect(view.timeZone).toBe('Europe/Prague')
    expect(view.start.toISOString()).toBe(REAL_START)
    expect(view.parts).toMatchObject({ days: 1, hours: 0, minutes: 0, seconds: 0 })
    expect(view.description).toBe('Conference starts in 1 day, 0 hours, 0 minutes and 0 seconds.')
  })

  it('переходить у live на межі старту', () => {
    const view = getCountdownView({ event: EVENT, sessions: SESSIONS, now: at(REAL_START) })

    expect(view.status).toBe('live')
    expect(view.description).toBe('')
  })

  it('без події не вигадує час', () => {
    const view = getCountdownView({ event: null, sessions: SESSIONS, now: at(REAL_START) })

    expect(view.status).toBe('unknown')
    expect(view.reason).toBe('missing_start_date')
    expect(view.start).toBeNull()
    expect(view.description).toBe('')
  })

  it('порожній виклик не кидає виняток', () => {
    expect(getCountdownView().status).toBe('unknown')
  })

  it('усі рядки інтерфейсу зібрані для майбутнього перекладу', () => {
    expect(Object.keys(COUNTDOWN_STRINGS.unit)).toEqual(['days', 'hours', 'minutes', 'seconds'])
    expect(COUNTDOWN_STRINGS.beforeLabel).toBe('Conference starts in')
  })
})