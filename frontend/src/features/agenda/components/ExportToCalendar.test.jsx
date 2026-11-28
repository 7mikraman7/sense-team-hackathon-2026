import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import ExportToCalendar from './ExportToCalendar.jsx'

describe('ExportToCalendar', () => {
  it('renders nothing when no sessions are saved', () => {
    const { container } = render(<ExportToCalendar count={0} />)
    expect(container).toBeEmptyDOMElement()
  })

  it('links to the backend .ics export with the anonymous user id', () => {
    render(<ExportToCalendar count={2} className="x" />)
    const link = screen.getByRole('link', { name: /export to calendar/i })
    const url = new URL(link.getAttribute('href'))
    expect(url.pathname).toBe('/api/favorites/export.ics')
    expect(url.searchParams.get('user_id')).toBeTruthy()
    expect(link).toHaveAttribute('download', 'my-agenda.ics')
  })
})
