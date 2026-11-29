import { afterEach, describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import { LanguageProvider } from './LanguageProvider.jsx'
import SessionCard from '../features/agenda/components/SessionCard.jsx'
import { formatDate, formatDuration, getDateLocale, setDateLocale } from '../services/datetime.js'
import { publicCopyMore } from './public-copy-more.js'
import { publicCopy } from './public-copy.js'

const session = {
  id: 1,
  title: 'Opening Keynote',
  description: 'Welcome to TECH FORWARD and an overview of the day.',
  start_time: '2027-05-12T09:00:00+02:00',
  end_time: '2027-05-12T09:45:00+02:00',
  room_id: 1,
}
const room = { id: 1, name: 'Main Stage' }

function renderCard(language) {
  localStorage.setItem('tech-forward-language', language)
  return render(
    <LanguageProvider>
      <ul>
        <SessionCard
          session={session}
          room={room}
          speaker={null}
          timezone="Europe/Prague"
          rooms={[room]}
          isFavorite={false}
          isLive
          hasClash
          onOpen={() => {}}
          onToggleFavorite={() => {}}
        />
      </ul>
    </LanguageProvider>,
  )
}

afterEach(() => {
  localStorage.clear()
  setDateLocale('en-GB')
})

describe('локалізація картки сесії', () => {
  it('українською перекладає кнопки, бейджі, тривалість і демо-контент', () => {
    renderCard('uk')
    expect(screen.getByText('Вступна доповідь')).toBeTruthy()
    expect(screen.getByText('Головна сцена')).toBeTruthy()
    expect(screen.getByText('Зберегти')).toBeTruthy()
    expect(screen.getByText('Деталі')).toBeTruthy()
    expect(screen.getByText('45 хв')).toBeTruthy()
    expect(screen.getByText('Зараз триває')).toBeTruthy()
    expect(screen.getByText('Збігається за часом з іншою сесією')).toBeTruthy()
  })

  it('англійською нічого не змінюється', () => {
    renderCard('en')
    expect(screen.getByText('Opening Keynote')).toBeTruthy()
    expect(screen.getByText('Save')).toBeTruthy()
    expect(screen.getByText('45 min')).toBeTruthy()
  })
})

describe('дати за мовою', () => {
  it('день тижня і місяць перекладаються, перша літера велика', () => {
    setDateLocale('uk-UA')
    expect(formatDate('2027-05-12', 'Europe/Prague')).toBe('Середа, 12 травня')
    setDateLocale('de-DE')
    expect(formatDate('2027-05-12', 'Europe/Prague')).toBe('Mittwoch, 12. Mai')
    setDateLocale('en-GB')
    expect(formatDate('2027-05-12', 'Europe/Prague')).toBe('Wednesday 12 May')
  })

  it('одиниці тривалості залежать від мови', () => {
    setDateLocale('uk-UA')
    expect(formatDuration('2027-05-12T13:00:00+02:00', '2027-05-12T14:15:00+02:00')).toBe('1 год 15 хв')
    setDateLocale('pl-PL')
    expect(formatDuration('2027-05-12T13:00:00+02:00', '2027-05-12T14:15:00+02:00')).toBe('1 godz. 15 min')
  })

  it('після виходу з провайдера мова дат повертається до en-GB', () => {
    const view = renderCard('uk')
    expect(getDateLocale()).toBe('uk-UA')
    view.unmount()
    expect(getDateLocale()).toBe('en-GB')
  })
})

describe('словники', () => {
  it('кожен додатковий переклад має 7 мов і жодного порожнього рядка', () => {
    for (const [key, values] of Object.entries({ ...publicCopy, ...publicCopyMore })) {
      expect(values, key).toHaveLength(7)
      for (const value of values) expect(value.trim(), key).not.toBe('')
    }
  })
})
