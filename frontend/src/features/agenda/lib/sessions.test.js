import { describe, expect, it } from 'vitest'
import { getNextSlot, liveOrNext, withNextUp } from './sessions.js'

/** Сесія у форматі API, відсортована за start_time, як віддає бекенд. */
function session(id, start, end) {
  return {
    id,
    title: `Session ${id}`,
    start_time: `2027-05-12T${start}:00+02:00`,
    end_time: `2027-05-12T${end}:00+02:00`,
  }
}

const at = (iso) => new Date(iso)

// Розклад як у seed-файлі: паралельні 10:00, далі 13:00 і 13:30.
const schedule = [
  session(1, '09:00', '09:45'),
  session(2, '10:00', '10:45'),
  session(3, '10:00', '10:45'),
  session(7, '13:00', '14:15'),
  session(8, '13:30', '14:15'),
  session(9, '15:00', '15:30'),
]

describe('getNextSlot', () => {
  it('повертає першу сесію, що ще не почалася', () => {
    expect(getNextSlot(schedule, at('2027-05-12T09:20:00+02:00')).id).toBe(2)
  })

  it('пропускає сесії, що вже почалися', () => {
    expect(getNextSlot(schedule, at('2027-05-12T10:10:00+02:00')).id).toBe(7)
  })

  it('повертає null після останньої сесії', () => {
    expect(getNextSlot(schedule, at('2027-05-12T16:00:00+02:00'))).toBeNull()
  })
})

describe('liveOrNext', () => {
  it('режим live, коли щось іде зараз — і без "наступної"', () => {
    const result = liveOrNext(schedule, at('2027-05-12T10:10:00+02:00'))
    expect(result.mode).toBe('live')
    expect(result.sessions.map((s) => s.id)).toEqual([2, 3])
  })

  it('режим next, коли нічого не йде', () => {
    const result = liveOrNext(schedule, at('2027-05-12T09:50:00+02:00'))
    expect(result.mode).toBe('next')
    expect(result.sessions.map((s) => s.id)).toEqual([2])
  })

  it('режим none після завершення програми', () => {
    const result = liveOrNext(schedule, at('2027-05-12T20:00:00+02:00'))
    expect(result.mode).toBe('none')
    expect(result.sessions).toEqual([])
  })
})

describe('withNextUp', () => {
  it('повертає і поточні, і найближчу наступну одночасно', () => {
    const { live, next } = withNextUp(schedule, at('2027-05-12T09:20:00+02:00'))
    expect(live.map((s) => s.id)).toEqual([1])
    expect(next.id).toBe(2)
  })

  it('бере найближчу наступну, а не першу в списку', () => {
    // 13:00-14:15 і 13:30-14:15: о 13:10 іде лише 7, наступна — 8.
    const { live, next } = withNextUp(schedule, at('2027-05-12T13:10:00+02:00'))
    expect(live.map((s) => s.id)).toEqual([7])
    expect(next.id).toBe(8)
  })

  it('ніколи не повторює сесію, що вже йде', () => {
    const { live, next } = withNextUp(schedule, at('2027-05-12T10:10:00+02:00'))
    const liveIds = live.map((s) => s.id)
    expect(liveIds).toEqual([2, 3])
    expect(liveIds).not.toContain(next.id)
  })

  it('next = null, коли більше нічого не буде', () => {
    const { live, next } = withNextUp(schedule, at('2027-05-12T15:10:00+02:00'))
    expect(live.map((s) => s.id)).toEqual([9])
    expect(next).toBeNull()
  })

  it('працює, коли нічого не йде: live порожній, next заповнений', () => {
    const { live, next } = withNextUp(schedule, at('2027-05-12T09:50:00+02:00'))
    expect(live).toEqual([])
    expect(next.id).toBe(2)
  })

  it('усе порожньо до початку й після кінця програми', () => {
    const before = withNextUp(schedule, at('2027-05-11T12:00:00+02:00'))
    expect(before.live).toEqual([])
    expect(before.next.id).toBe(1)

    const after = withNextUp(schedule, at('2027-05-12T23:00:00+02:00'))
    expect(after.live).toEqual([])
    expect(after.next).toBeNull()
  })

  it('не падає на порожньому розкладі', () => {
    expect(withNextUp([], new Date())).toEqual({ live: [], next: null })
  })
})
