import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import ThemeToggle from './ThemeToggle.jsx'
import { THEME_KEY, getTheme, setTheme } from './theme.js'
import { usePublicTheme } from './useTheme.js'

function Page() {
  usePublicTheme()
  return <ThemeToggle />
}

const root = document.documentElement

beforeEach(() => {
  localStorage.clear()
  setTheme('light')
  localStorage.clear()
  root.removeAttribute('data-theme')
})

afterEach(() => {
  root.removeAttribute('data-theme')
})

describe('ThemeToggle', () => {
  it('за замовчуванням світла тема: атрибута на <html> немає', () => {
    render(<Page />)
    expect(screen.getByRole('button', { name: 'Light theme' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: 'Dark theme' })).toHaveAttribute('aria-pressed', 'false')
    expect(root).not.toHaveAttribute('data-theme')
  })

  it('перемикає на темну, ставить data-theme і зберігає вибір у localStorage', () => {
    render(<Page />)
    fireEvent.click(screen.getByRole('button', { name: 'Dark theme' }))
    expect(root).toHaveAttribute('data-theme', 'dark')
    expect(localStorage.getItem(THEME_KEY)).toBe('dark')
    expect(screen.getByRole('button', { name: 'Dark theme' })).toHaveAttribute('aria-pressed', 'true')

    fireEvent.click(screen.getByRole('button', { name: 'Light theme' }))
    expect(root).not.toHaveAttribute('data-theme')
    expect(localStorage.getItem(THEME_KEY)).toBe('light')
  })

  it('після «перезавантаження» (новий рендер) тема лишається вибраною', () => {
    const first = render(<Page />)
    fireEvent.click(screen.getByRole('button', { name: 'Dark theme' }))
    first.unmount()
    // Перехід на іншу публічну сторінку: стор і localStorage зберегли вибір.
    render(<Page />)
    expect(root).toHaveAttribute('data-theme', 'dark')
    expect(getTheme()).toBe('dark')
  })

  it('при виході з публічної сторінки (адмінка, /display) тема знімається', () => {
    const view = render(<Page />)
    fireEvent.click(screen.getByRole('button', { name: 'Dark theme' }))
    expect(root).toHaveAttribute('data-theme', 'dark')
    view.unmount()
    expect(root).not.toHaveAttribute('data-theme')
  })

  it('синхронізується між вкладками через подію storage', () => {
    render(<Page />)
    act(() => {
      localStorage.setItem(THEME_KEY, 'dark')
      window.dispatchEvent(new StorageEvent('storage', { key: THEME_KEY, newValue: 'dark' }))
    })
    expect(root).toHaveAttribute('data-theme', 'dark')
    expect(screen.getByRole('button', { name: 'Dark theme' })).toHaveAttribute('aria-pressed', 'true')
  })
})
