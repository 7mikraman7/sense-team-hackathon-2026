import { describe, expect, it } from 'vitest'
import { formatClashes, formatCount, formatFiltered } from './counts.js'

describe('formatCount', () => {
  it('англійська: однина і множина', () => {
    expect(formatCount('sessions', 1)).toBe('1 session')
    expect(formatCount('sessions', 9)).toBe('9 sessions')
    expect(formatCount('rooms', 3)).toBe('3 rooms')
  })

  it('українська: три форми множини', () => {
    expect(formatCount('sessions', 1, 'uk')).toBe('1 сесія')
    expect(formatCount('sessions', 3, 'uk')).toBe('3 сесії')
    expect(formatCount('sessions', 9, 'uk')).toBe('9 сесій')
    expect(formatCount('sessions', 21, 'uk')).toBe('21 сесія')
    expect(formatCount('rooms', 3, 'uk')).toBe('3 зали')
    expect(formatCount('rooms', 5, 'uk')).toBe('5 залів')
  })

  it('польська, чеська, словацька, російська', () => {
    expect(formatCount('sessions', 9, 'pl')).toBe('9 sesji')
    expect(formatCount('sessions', 3, 'pl')).toBe('3 sesje')
    expect(formatCount('rooms', 3, 'cs')).toBe('3 sály')
    expect(formatCount('rooms', 5, 'cs')).toBe('5 sálů')
    expect(formatCount('sessions', 9, 'sk')).toBe('9 prednášok')
    expect(formatCount('rooms', 3, 'ru')).toBe('3 зала')
  })

  it('невідома мова — англійська', () => {
    expect(formatCount('sessions', 2, 'xx')).toBe('2 sessions')
  })
})

describe('formatFiltered / formatClashes', () => {
  it('зберігає англійський формат і не потребує родового відмінка в інших мовах', () => {
    expect(formatFiltered(5, 9)).toBe('5 of 9 sessions')
    expect(formatFiltered(5, 9, 'uk')).toBe('Сесії: 5 з 9')
    expect(formatFiltered(5, 9, 'de')).toBe('Sessions: 5 von 9')
  })

  it('повідомлення про перетини', () => {
    expect(formatClashes(2)).toBe('2 clashes in your agenda')
    expect(formatClashes(2, 'uk')).toBe('Збігів у вашій програмі: 2')
  })
})
