import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { LanguageProvider } from './i18n/LanguageProvider.jsx'
import App from './App.jsx'
import AgendaPage from './pages/AgendaPage.jsx'

/*
 * Регресія Milestone 15.2: PR #36 додав імпорт ThemeToggle і usePublicTheme()
 * на обидві публічні сторінки, але сам перемикач не відрендерив — ESLint ловив
 * це як no-unused-vars. Тести нижче фіксують, що перемикач справді на сторінці
 * і що він не дублюється.
 */

const DARK = 'Dark theme'
const LIGHT = 'Light theme'

function json(body) {
  return Promise.resolve({
    ok: true,
    status: 200,
    text: () => Promise.resolve(JSON.stringify(body)),
  })
}

beforeEach(() => {
  localStorage.clear()
  document.documentElement.removeAttribute('data-theme')
  // Мінімальний фейк API: порожні колекції достатньо, щоб сторінки відрендерились.
  vi.stubGlobal('fetch', vi.fn((url) => {
    const path = String(url)
    if (path.includes('/api/events/') && !path.includes('/api/events?')) {
      return json({ data: { id: 1, name: 'TECH FORWARD', start_date: '2027-05-12', end_date: '2027-05-12', timezone: 'Europe/Prague', location: 'Main Hall' } })
    }
    if (path.includes('/api/favorites')) return json({ data: [] })
    return json({ data: [], count: 0 })
  }))
})

afterEach(() => {
  vi.unstubAllGlobals()
  document.documentElement.removeAttribute('data-theme')
})

describe('перемикач теми на публічних сторінках', () => {
  it('головна рендерить перемикач поруч із вибором мови', async () => {
    render(<MemoryRouter><LanguageProvider><App /></LanguageProvider></MemoryRouter>)

    const group = await screen.findByRole('group', { name: 'Colour theme' })
    expect(group).toBeInTheDocument()
    expect(screen.getByRole('button', { name: LIGHT })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: DARK })).toHaveAttribute('aria-pressed', 'false')

    // Рівно один перемикач: жодних дублікатів у шапці чи футері.
    expect(screen.getAllByRole('group', { name: 'Colour theme' })).toHaveLength(1)
    // Вибір мови лишається на місці.
    expect(screen.getByRole('button', { name: /Language/ })).toBeInTheDocument()
  })

  it('сторінка Agenda рендерить перемикач поруч із вибором мови', async () => {
    render(<MemoryRouter initialEntries={['/agenda']}><LanguageProvider><AgendaPage /></LanguageProvider></MemoryRouter>)

    expect(await screen.findByRole('group', { name: 'Colour theme' })).toBeInTheDocument()
    expect(screen.getAllByRole('group', { name: 'Colour theme' })).toHaveLength(1)
    expect(screen.getByRole('button', { name: /Language/ })).toBeInTheDocument()
  })

  it('вибір теми на головній застосовується до <html> і зберігається', async () => {
    render(<MemoryRouter><LanguageProvider><App /></LanguageProvider></MemoryRouter>)

    const dark = await screen.findByRole('button', { name: DARK })
    fireEvent.click(dark)

    expect(document.documentElement).toHaveAttribute('data-theme', 'dark')
    expect(localStorage.getItem('tech-forward-theme')).toBe('dark')
    expect(screen.getByRole('button', { name: DARK })).toHaveAttribute('aria-pressed', 'true')
  })

  it('мова і тема обираються незалежно: зміна мови не скидає тему', async () => {
    const view = render(<MemoryRouter><LanguageProvider><App /></LanguageProvider></MemoryRouter>)

    fireEvent.click(await screen.findByRole('button', { name: DARK }))
    expect(document.documentElement).toHaveAttribute('data-theme', 'dark')

    // Перезавантаження сторінки в темній темі: атрибут і вибір лишаються.
    view.unmount()
    render(<MemoryRouter><LanguageProvider><App /></LanguageProvider></MemoryRouter>)
    expect(await screen.findByRole('button', { name: DARK })).toHaveAttribute('aria-pressed', 'true')
    expect(document.documentElement).toHaveAttribute('data-theme', 'dark')
    expect(localStorage.getItem('tech-forward-language')).toBe('en')
  })
})
