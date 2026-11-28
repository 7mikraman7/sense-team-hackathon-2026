import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import ConflictBanner from './ConflictBanner.jsx'

function session(id, title, start, end) {
  return {
    id,
    title,
    start_time: `2027-05-12T${start}:00+02:00`,
    end_time: `2027-05-12T${end}:00+02:00`,
  }
}

describe('ConflictBanner', () => {
  it('нічого не рендерить без конфліктів', () => {
    const { container } = render(<ConflictBanner pairs={[]} timezone="Europe/Berlin" />)
    expect(container).toBeEmptyDOMElement()
  })

  it('показує кожну сесію з її власним часом, а не один спільний', () => {
    // Регресія: баннер друкував "both 13:00 — 14:15" для пари,
    // де друга сесія починається о 13:30.
    const a = session(7, 'Workshop: Prototype a Session Finder', '13:00', '14:15')
    const b = session(8, 'Designing for International Audiences', '13:30', '14:15')
    render(
      <ConflictBanner pairs={[{ session_a: a, session_b: b }]} timezone="Europe/Berlin" />,
    )

    expect(screen.getByText('Workshop: Prototype a Session Finder')).toBeInTheDocument()
    expect(screen.getByText('Designing for International Audiences')).toBeInTheDocument()
    // Обидва часові проміжки присутні окремо.
    expect(screen.getByText(/13:00 — 14:15/)).toBeInTheDocument()
    expect(screen.getByText(/13:30 — 14:15/)).toBeInTheDocument()
    // Слова "both" із хибним єдиним часом більше немає.
    expect(screen.queryByText(/both/)).not.toBeInTheDocument()
  })

  it('використовує однину для одного конфлікту', () => {
    const a = session(7, 'A', '13:00', '14:15')
    const b = session(8, 'B', '13:30', '14:15')
    render(<ConflictBanner pairs={[{ session_a: a, session_b: b }]} timezone="Europe/Berlin" />)
    expect(screen.getByText('One clash in your agenda')).toBeInTheDocument()
  })

  it('використовує множину й показує всі пари', () => {
    const pairs = [
      { session_a: session(1, 'A', '10:00', '11:00'), session_b: session(2, 'B', '10:15', '11:15') },
      { session_a: session(3, 'C', '13:00', '14:15'), session_b: session(4, 'D', '13:30', '14:15') },
    ]
    render(<ConflictBanner pairs={pairs} timezone="Europe/Berlin" />)
    expect(screen.getByText('2 clashes in your agenda')).toBeInTheDocument()
    expect(screen.getAllByRole('listitem')).toHaveLength(2)
  })

  it('доступний як живий регіон (role=status)', () => {
    const a = session(7, 'A', '13:00', '14:15')
    const b = session(8, 'B', '13:30', '14:15')
    render(<ConflictBanner pairs={[{ session_a: a, session_b: b }]} timezone="Europe/Berlin" />)
    expect(screen.getByRole('status')).toBeInTheDocument()
  })
})
