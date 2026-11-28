import { describe, expect, it } from 'vitest'
import {
  buildRoomBoard,
  getEventPhase,
  getFirstUpcomingSession,
  getLatestAnnouncement,
  getPriorityMeta,
  isValidTimeZone,
  normalizeTimeZone,
} from './displaySchedule.js'

const EVENT = {
  id: 1,
  name: 'TECH FORWARD',
  start_date: '2027-05-12',
  end_date: '2027-05-12',
  timezone: 'Europe/Prague',
}

const ROOMS = [
  { id: 1, name: 'Main Stage' },
  { id: 2, name: 'Innovation Lab' },
  { id: 3, name: 'Workshop Studio' },
]

function session(id, roomId, start, end, title = `Session ${id}`) {
  return { id, room_id: roomId, start_time: start, end_time: end, title }
}

describe('normalizeTimeZone', () => {
  it('keeps a valid IANA timezone', () => {
    expect(normalizeTimeZone('Europe/Prague')).toBe('Europe/Prague')
  })

  it('falls back to UTC for an unknown zone instead of throwing', () => {
    expect(normalizeTimeZone('Europe/Nowhere')).toBe('UTC')
    expect(normalizeTimeZone('')).toBe('UTC')
    expect(normalizeTimeZone(null)).toBe('UTC')
  })

  it('reports whether a zone is valid', () => {
    expect(isValidTimeZone('Europe/Prague')).toBe(true)
    expect(isValidTimeZone('Europe/Nowhere')).toBe(false)
    expect(isValidTimeZone(undefined)).toBe(false)
  })
})

describe('getEventPhase', () => {
  it('is "before" on an earlier calendar day in the event timezone', () => {
    const now = new Date('2027-05-11T10:00:00+02:00')
    expect(getEventPhase(EVENT, now, EVENT.timezone)).toEqual({
      phase: 'before',
      today: '2027-05-11',
    })
  })

  it('is "during" on the event day', () => {
    const now = new Date('2027-05-12T10:00:00+02:00')
    expect(getEventPhase(EVENT, now, EVENT.timezone).phase).toBe('during')
  })

  it('is "after" on a later calendar day', () => {
    const now = new Date('2027-05-13T00:30:00+02:00')
    expect(getEventPhase(EVENT, now, EVENT.timezone).phase).toBe('after')
  })

  it('uses the event timezone, not the browser one, at a day boundary', () => {
    // 23:30 UTC on 11 May is already 01:30 on 12 May in Prague.
    const now = new Date('2027-05-11T23:30:00Z')
    expect(getEventPhase(EVENT, now, EVENT.timezone)).toEqual({
      phase: 'during',
      today: '2027-05-12',
    })
    expect(getEventPhase(EVENT, now, 'UTC').phase).toBe('before')
  })

  it('is "unknown" when the event has no start date', () => {
    expect(getEventPhase({ id: 1 }, new Date(), 'UTC').phase).toBe('unknown')
  })

  it('treats a missing end date as a single-day event', () => {
    const singleDay = { ...EVENT, end_date: null }
    const now = new Date('2027-05-12T18:00:00+02:00')
    expect(getEventPhase(singleDay, now, EVENT.timezone).phase).toBe('during')
  })
})

describe('buildRoomBoard', () => {
  const sessions = [
    session(1, 1, '2027-05-12T09:00:00+02:00', '2027-05-12T09:45:00+02:00'),
    session(2, 1, '2027-05-12T10:00:00+02:00', '2027-05-12T10:45:00+02:00'),
    session(3, 1, '2027-05-12T11:00:00+02:00', '2027-05-12T11:45:00+02:00'),
    session(4, 2, '2027-05-12T10:00:00+02:00', '2027-05-12T10:45:00+02:00'),
    session(5, 2, '2027-05-12T13:00:00+02:00', '2027-05-12T14:00:00+02:00'),
  ]

  it('keeps rooms in their original order, including rooms with no sessions', () => {
    const board = buildRoomBoard(ROOMS, sessions, new Date('2027-05-12T10:10:00+02:00'))
    expect(board.map((entry) => entry.room.name)).toEqual([
      'Main Stage',
      'Innovation Lab',
      'Workshop Studio',
    ])
    expect(board[2]).toMatchObject({ current: [], next: null })
  })

  it('reports parallel sessions in different rooms independently', () => {
    const board = buildRoomBoard(ROOMS, sessions, new Date('2027-05-12T10:10:00+02:00'))
    expect(board[0].current.map((item) => item.id)).toEqual([2])
    expect(board[0].next.id).toBe(3)
    expect(board[1].current.map((item) => item.id)).toEqual([4])
    expect(board[1].next.id).toBe(5)
  })

  it('treats the start instant as current and the end instant as finished', () => {
    const atStart = buildRoomBoard(ROOMS, sessions, new Date('2027-05-12T10:00:00+02:00'))
    expect(atStart[0].current.map((item) => item.id)).toEqual([2])

    const atEnd = buildRoomBoard(ROOMS, sessions, new Date('2027-05-12T10:45:00+02:00'))
    expect(atEnd[0].current).toEqual([])
    expect(atEnd[0].next.id).toBe(3)
  })

  it('shows no upcoming session once the last one of the day has ended', () => {
    const board = buildRoomBoard(ROOMS, sessions, new Date('2027-05-12T23:00:00+02:00'))
    expect(board[0]).toMatchObject({ current: [], next: null })
    expect(board[1]).toMatchObject({ current: [], next: null })
  })

  it('ignores sessions whose room is not part of the board', () => {
    const extra = [...sessions, session(99, 42, '2027-05-12T10:00:00+02:00', '2027-05-12T11:00:00+02:00')]
    const board = buildRoomBoard(ROOMS, extra, new Date('2027-05-12T10:10:00+02:00'))
    expect(board.flatMap((entry) => [...entry.current, entry.next].filter(Boolean))).toHaveLength(4)
  })

  it('handles sessions that run past midnight', () => {
    const overnight = [
      session(1, 1, '2027-05-12T23:00:00+02:00', '2027-05-13T01:00:00+02:00'),
      session(2, 1, '2027-05-13T01:00:00+02:00', '2027-05-13T02:00:00+02:00'),
    ]
    const board = buildRoomBoard(ROOMS, overnight, new Date('2027-05-13T00:30:00+02:00'))
    expect(board[0].current.map((item) => item.id)).toEqual([1])
    expect(board[0].next.id).toBe(2)
  })

  it('survives malformed timestamps without throwing', () => {
    const broken = [session(1, 1, 'not-a-date', '2027-05-12T10:45:00+02:00'), session(2, 1, '', '')]
    expect(() => buildRoomBoard(ROOMS, broken, new Date())).not.toThrow()
    expect(buildRoomBoard(ROOMS, broken, new Date())[0]).toMatchObject({ current: [], next: null })
  })

  it('accepts empty input', () => {
    expect(buildRoomBoard([], [], new Date())).toEqual([])
  })
})

describe('getLatestAnnouncement', () => {
  it('returns null when there are no announcements', () => {
    expect(getLatestAnnouncement([])).toBeNull()
    expect(getLatestAnnouncement(null)).toBeNull()
  })

  it('picks the newest announcement by created_at regardless of order', () => {
    const list = [
      { id: 1, created_at: '2026-11-28T09:00:00+01:00', title: 'Old' },
      { id: 2, created_at: '2026-11-28T19:14:11+01:00', title: 'Newest' },
      { id: 3, created_at: '2026-11-28T12:00:00+01:00', title: 'Middle' },
    ]
    expect(getLatestAnnouncement(list).title).toBe('Newest')
  })

  it('breaks ties with the higher id', () => {
    const list = [
      { id: 4, created_at: '2026-11-28T09:00:00+01:00' },
      { id: 7, created_at: '2026-11-28T09:00:00+01:00' },
    ]
    expect(getLatestAnnouncement(list).id).toBe(7)
  })

  it('falls back to the highest id when timestamps are missing', () => {
    const list = [{ id: 2 }, { id: 5, created_at: null }]
    expect(getLatestAnnouncement(list).id).toBe(5)
  })
})

describe('getFirstUpcomingSession', () => {
  it('returns the earliest session that has not started', () => {
    const list = [
      session(3, 1, '2027-05-12T11:00:00+02:00', '2027-05-12T12:00:00+02:00'),
      session(1, 2, '2027-05-12T09:00:00+02:00', '2027-05-12T09:45:00+02:00'),
      session(2, 1, '2027-05-12T10:00:00+02:00', '2027-05-12T10:45:00+02:00'),
    ]
    const next = getFirstUpcomingSession(list, new Date('2027-05-12T10:10:00+02:00'))
    expect(next.id).toBe(3)
  })

  it('returns null when everything has already started', () => {
    const list = [session(1, 1, '2027-05-12T09:00:00+02:00', '2027-05-12T09:45:00+02:00')]
    expect(getFirstUpcomingSession(list, new Date('2027-05-12T10:00:00+02:00'))).toBeNull()
  })
})

describe('getPriorityMeta', () => {
  it('labels each priority and never relies on colour alone', () => {
    expect(getPriorityMeta('urgent').label).toBe('Urgent')
    expect(getPriorityMeta('important').label).toBe('Important')
    expect(getPriorityMeta('normal').label).toBe('Info')
    expect(getPriorityMeta('unexpected').label).toBe('Info')
    expect(getPriorityMeta(undefined).label).toBe('Info')
  })
})
