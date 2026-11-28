import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { AgendaFilters } from './AgendaFilters.jsx'

const baseProps = {
  rooms: [],
  roomId: null,
  allRooms: null,
  query: '',
  favoritesOnly: true,
  calendarUrl: 'https://api.example.org/api/favorites/export.ics?user_id=abc',
  roomCounts: {},
  visibleCount: 2,
  totalCount: 2,
  isFiltered: false,
  onSelectRoom: vi.fn(),
  onSelectAllRooms: vi.fn(),
  onQueryChange: vi.fn(),
  onToggleFavoritesOnly: vi.fn(),
  onReset: vi.fn(),
}

function renderFilters(overrides = {}) {
  return render(<AgendaFilters {...baseProps} {...overrides} />)
}

describe('AgendaFilters — Add to calendar', () => {
  it('не рендерить посилання без calendarUrl', () => {
    renderFilters({ calendarUrl: null })
    expect(screen.queryByRole('link', { name: /add to calendar/i })).not.toBeInTheDocument()
  })

  it('рендерить посилання з переданим href', () => {
    renderFilters()
    const link = screen.getByRole('link', { name: /add to calendar/i })
    expect(link).toHaveAttribute('href', baseProps.calendarUrl)
    expect(link).not.toHaveAttribute('aria-disabled')
  })

  it('лишає посилання в DOM під час збереження (регресія: не мигає)', () => {
    // Доти AgendaPage передавав calendarUrl=null на час запиту, через що
    // посилання розмонтовувалось на ~250 мс і поверталось під курсором.
    const { rerender } = renderFilters({ calendarBusy: false })
    expect(screen.getByRole('link', { name: /add to calendar/i })).toBeInTheDocument()

    rerender(<AgendaFilters {...baseProps} calendarBusy />)
    expect(screen.getByRole('link', { name: /add to calendar/i })).toBeInTheDocument()
  })

  it('блокує клік і прибирає з tab-порядку, поки триває збереження', () => {
    renderFilters({ calendarBusy: true })
    const link = screen.getByRole('link', { name: /add to calendar/i })

    expect(link).toHaveAttribute('aria-disabled', 'true')
    expect(link).toHaveAttribute('tabindex', '-1')

    // Клік не має доходити до навігації.
    const event = new MouseEvent('click', { bubbles: true, cancelable: true })
    link.dispatchEvent(event)
    expect(event.defaultPrevented).toBe(true)
  })
})
