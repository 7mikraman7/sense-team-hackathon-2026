import { describe, expect, it } from 'vitest'
import { conflictSessionIds, conflictsFor, findConflicts, overlaps } from './conflicts.js'

/** Сесія у форматі API: ISO-8601 з офсетом заходу. */
function session(id, start, end) {
  return {
    id,
    title: `Session ${id}`,
    start_time: `2027-05-12T${start}:00+02:00`,
    end_time: `2027-05-12T${end}:00+02:00`,
  }
}

describe('overlaps', () => {
  it('вважає перетином частковий збіг', () => {
    // 10:00-10:45 і 10:30-11:15
    expect(overlaps(session(1, '10:00', '10:45'), session(2, '10:30', '11:15'))).toBe(true)
  })

  it('вважає перетином повне входження', () => {
    // 10:00-12:00 містить 10:30-11:00
    expect(overlaps(session(1, '10:00', '12:00'), session(2, '10:30', '11:00'))).toBe(true)
    expect(overlaps(session(2, '10:30', '11:00'), session(1, '10:00', '12:00'))).toBe(true)
  })

  it('не вважає перетином дотик: кінець однієї = початок іншої', () => {
    // Правило docs/api.md: a.start < b.end && b.start < a.end
    expect(overlaps(session(1, '10:00', '10:45'), session(2, '10:45', '11:30'))).toBe(false)
  })

  it('не вважає перетином сесії, рознесені в часі', () => {
    expect(overlaps(session(1, '09:00', '09:45'), session(2, '15:00', '15:30'))).toBe(false)
  })

  it('не падає на відсутніх або некоректних часах', () => {
    expect(overlaps({ id: 1 }, session(2, '10:00', '11:00'))).toBe(false)
    expect(overlaps({ id: 1, start_time: 'не дата', end_time: '' }, session(2, '10:00', '11:00'))).toBe(
      false,
    )
  })
})

describe('findConflicts', () => {
  it('повертає кожну пару один раз і впорядковує за id', () => {
    // 7 (13:00-14:15) і 8 (13:30-14:15) перетинаються; 9 не перетинається ні з чим.
    const sessions = [session(8, '13:30', '14:15'), session(7, '13:00', '14:15'), session(9, '15:00', '15:30')]
    const pairs = findConflicts(sessions)
    expect(pairs).toHaveLength(1)
    expect([pairs[0].session_a.id, pairs[0].session_b.id]).toEqual([7, 8])
  })

  it('знаходить усі три пари, коли три сесії накладаються', () => {
    const sessions = [
      session(1, '10:00', '11:00'),
      session(2, '10:15', '11:15'),
      session(3, '10:30', '11:30'),
    ]
    const pairs = findConflicts(sessions).map((p) => [p.session_a.id, p.session_b.id])
    expect(pairs).toEqual([
      [1, 2],
      [1, 3],
      [2, 3],
    ])
  })

  it('повертає порожній масив, коли конфліктів немає', () => {
    expect(findConflicts([session(1, '09:00', '09:45'), session(2, '10:00', '10:45')])).toEqual([])
    expect(findConflicts([])).toEqual([])
  })

  it('не змінює вхідний масив', () => {
    const sessions = [session(8, '13:30', '14:15'), session(7, '13:00', '14:15')]
    const snapshot = sessions.map((s) => s.id)
    findConflicts(sessions)
    expect(sessions.map((s) => s.id)).toEqual(snapshot)
  })
})

describe('conflictSessionIds', () => {
  it('повертає id лише тих сесій, що конфліктують', () => {
    const sessions = [
      session(7, '13:00', '14:15'),
      session(8, '13:30', '14:15'),
      session(9, '15:00', '15:30'),
    ]
    expect([...conflictSessionIds(sessions)].sort()).toEqual([7, 8])
  })
})

describe('conflictsFor', () => {
  it('повертає сесії, що перетинаються з заданою, без неї самої', () => {
    const target = session(7, '13:00', '14:15')
    const sessions = [target, session(8, '13:30', '14:15'), session(9, '15:00', '15:30')]
    expect(conflictsFor(target, sessions).map((s) => s.id)).toEqual([8])
  })

  it('повертає порожній масив для null', () => {
    expect(conflictsFor(null, [])).toEqual([])
  })
})
