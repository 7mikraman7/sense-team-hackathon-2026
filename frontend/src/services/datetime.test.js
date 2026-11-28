import { describe, expect, it } from 'vitest'
import { countdown, formatDuration, formatTimeRange, isLive } from './datetime.js'

const at = (iso) => new Date(iso)

describe('countdown', () => {
  it('показує хвилини, коли до початку менше години', () => {
    expect(countdown('2027-05-12T09:20:00+02:00', at('2027-05-12T09:00:00+02:00'))).toBe(
      'Starts in 20 min',
    )
  })

  it('показує години й хвилини для довшого проміжку', () => {
    expect(countdown('2027-05-12T11:05:00+02:00', at('2027-05-12T09:00:00+02:00'))).toBe(
      'Starts in 2 h 5 min',
    )
  })

  it('не показує хвостові "0 min", коли рівно ціла година', () => {
    expect(countdown('2027-05-12T11:00:00+02:00', at('2027-05-12T09:00:00+02:00'))).toBe(
      'Starts in 2 h',
    )
  })

  it('округляє вгору, щоб не показувати "0 min" за мить до початку', () => {
    expect(countdown('2027-05-12T10:00:00+02:00', at('2027-05-12T09:59:31+02:00'))).toBe(
      'Starts in 1 min',
    )
  })

  it('порожній рядок, коли сесія вже почалася', () => {
    expect(countdown('2027-05-12T09:00:00+02:00', at('2027-05-12T09:20:00+02:00'))).toBe('')
    expect(countdown('2027-05-12T09:00:00+02:00', at('2027-05-12T09:00:00+02:00'))).toBe('')
  })

  it('порожній рядок далі ніж за добу — сирі години не мають сенсу', () => {
    // Захід у травні 2027, а "зараз" — листопад 2026: інакше було б "Starts in 6600 h".
    expect(countdown('2027-05-12T09:00:00+02:00', at('2026-11-28T18:00:00+01:00'))).toBe('')
    // Рівно на межі 24 год відлік ще показуємо.
    expect(countdown('2027-05-12T10:00:00+02:00', at('2027-05-11T10:00:00+02:00'))).toBe(
      'Starts in 24 h',
    )
  })

  it('порожній рядок для відсутнього або некоректного часу', () => {
    expect(countdown(undefined)).toBe('')
    expect(countdown('')).toBe('')
    expect(countdown('не дата')).toBe('')
  })
})

describe('isLive', () => {
  const session = {
    start_time: '2027-05-12T09:00:00+02:00',
    end_time: '2027-05-12T09:45:00+02:00',
  }

  it('true всередині проміжку', () => {
    expect(isLive(session, at('2027-05-12T09:20:00+02:00'))).toBe(true)
  })

  it('true на самому початку', () => {
    expect(isLive(session, at('2027-05-12T09:00:00+02:00'))).toBe(true)
  })

  it('false на самому кінці — сесія вже завершилась', () => {
    expect(isLive(session, at('2027-05-12T09:45:00+02:00'))).toBe(false)
  })

  it('false до початку й після завершення', () => {
    expect(isLive(session, at('2027-05-12T08:59:00+02:00'))).toBe(false)
    expect(isLive(session, at('2027-05-12T10:00:00+02:00'))).toBe(false)
  })

  it('false для некоректних даних', () => {
    expect(isLive({}, new Date())).toBe(false)
    expect(isLive(null, new Date())).toBe(false)
  })
})

describe('formatDuration', () => {
  it('форматує хвилини, години та комбінацію', () => {
    expect(formatDuration('2027-05-12T09:00:00+02:00', '2027-05-12T09:45:00+02:00')).toBe('45 min')
    expect(formatDuration('2027-05-12T12:00:00+02:00', '2027-05-12T13:00:00+02:00')).toBe('1 h')
    expect(formatDuration('2027-05-12T13:00:00+02:00', '2027-05-12T14:15:00+02:00')).toBe('1 h 15 min')
  })

  it('порожній рядок для нульової або від\'ємної тривалості', () => {
    expect(formatDuration('2027-05-12T09:00:00+02:00', '2027-05-12T09:00:00+02:00')).toBe('')
    expect(formatDuration('2027-05-12T10:00:00+02:00', '2027-05-12T09:00:00+02:00')).toBe('')
  })
})

describe('formatTimeRange', () => {
  it('показує початок і кінець через тире', () => {
    expect(formatTimeRange('2027-05-12T09:00:00+02:00', '2027-05-12T09:45:00+02:00', 'Europe/Berlin')).toBe(
      '09:00 — 09:45',
    )
  })

  it('не дублює однаковий час', () => {
    expect(formatTimeRange('2027-05-12T09:00:00+02:00', '2027-05-12T09:00:00+02:00', 'Europe/Berlin')).toBe(
      '09:00',
    )
  })
})
