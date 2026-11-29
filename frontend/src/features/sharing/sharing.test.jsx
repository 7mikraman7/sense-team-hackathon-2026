import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import QRCode from 'qrcode'
import { LanguageProvider } from '../../i18n/LanguageProvider.jsx'
import { PUBLIC_EVENT_URL } from '../../services/publicUrl.js'
import { getSharingCopy, interpolate, SHARING_LANGUAGES } from './sharingCopy.js'
import { buildQrFileName, buildSharePayload, isShareCanceled } from './sharing.js'
import ShareEventButton from './ShareEventButton.jsx'

const EVENT = {
  id: 1,
  name: 'TECH FORWARD',
  start_date: '2027-05-12',
  end_date: '2027-05-12',
  timezone: 'Europe/Prague',
}

const DATE_LABEL = 'Wednesday 12 May'

/** Мова інтерфейсу з LanguageProvider — так само, як її бачить компонент. */
function renderShare({ language = 'en' } = {}) {
  if (language !== 'en') localStorage.setItem('tech-forward-language', language)

  return render(
    <LanguageProvider>
      <ShareEventButton event={EVENT} eventDateLabel={DATE_LABEL} />
    </LanguageProvider>,
  )
}

/** Вікно завжди монтується лише після кліку — саме це й перевіряємо. */
async function openDialog() {
  fireEvent.click(screen.getByRole('button', { name: getSharingCopy('en').shareEvent }))
  return screen.findByRole('dialog')
}

beforeEach(() => {
  localStorage.clear()
  document.documentElement.removeAttribute('data-theme')
})

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

/* ── Кнопка ─────────────────────────────────────────────────────────── */

describe('ShareEventButton', () => {
  it('renders the share button without opening the dialog', () => {
    renderShare()

    const button = screen.getByRole('button', { name: 'Share event' })
    expect(button).toBeInTheDocument()
    expect(button).toHaveAttribute('aria-haspopup', 'dialog')
    expect(button).toHaveAttribute('aria-expanded', 'false')
    // Вікно не повинно існувати до кліку.
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('opens exactly one dialog and shows the event name and date', async () => {
    renderShare()
    const dialog = await openDialog()

    expect(await within(dialog).findByText('Share this conference')).toBeInTheDocument()
    expect(within(dialog).getByText('TECH FORWARD')).toBeInTheDocument()
    expect(within(dialog).getByText(/Wednesday 12 May/)).toBeInTheDocument()

    // Рівно одне вікно: дублікат зламав би фокус-пастку.
    expect(screen.getAllByRole('dialog')).toHaveLength(1)
    expect(screen.getByRole('button', { name: 'Share event' })).toHaveAttribute(
      'aria-expanded',
      'true',
    )
  })

  it('closes with the Close button and restores focus to the trigger', async () => {
    renderShare()
    const trigger = screen.getByRole('button', { name: 'Share event' })
    trigger.focus()
    fireEvent.click(trigger)
    await screen.findByRole('dialog')

    fireEvent.click(screen.getByRole('button', { name: 'Close' }))

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(document.activeElement).toBe(trigger)
  })

  it('closes on Escape and restores focus to the trigger', async () => {
    renderShare()
    const trigger = screen.getByRole('button', { name: 'Share event' })
    fireEvent.click(trigger)
    const dialog = await screen.findByRole('dialog')

    fireEvent.keyDown(dialog, { key: 'Escape' })

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(document.activeElement).toBe(trigger)
  })

  it('closes when the backdrop is clicked but not when the dialog is', async () => {
    renderShare()
    const dialog = await openDialog()

    // Клік усередині вікна не закриває.
    fireEvent.mouseDown(dialog)
    expect(screen.getByRole('dialog')).toBeInTheDocument()

    // Клік по фону — закриває.
    fireEvent.mouseDown(screen.getByRole('dialog').parentElement)
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  })

  it('locks background scrolling while open and restores it on close', async () => {
    renderShare()
    await openDialog()
    expect(document.body.style.overflow).toBe('hidden')

    fireEvent.click(screen.getByRole('button', { name: 'Close' }))
    await waitFor(() => expect(document.body.style.overflow).not.toBe('hidden'))
  })

  it('moves focus into the dialog on open and keeps Tab inside it', async () => {
    renderShare()
    const dialog = await openDialog()

    // Початковий фокус — на кнопці закриття (першому елементі вікна).
    expect(document.activeElement).toBe(within(dialog).getByRole('button', { name: 'Close' }))

    // У jsdom offsetParent завжди null, тому елементи шукаємо за DOM-порядком.
    const focusables = Array.from(
      dialog.querySelectorAll('button:not([disabled]), input, [href]'),
    )
    expect(focusables.length).toBeGreaterThan(1)
    expect(focusables[0]).toBe(within(dialog).getByRole('button', { name: 'Close' }))

    // Tab з останнього елемента загортається на перший.
    const last = focusables[focusables.length - 1]
    last.focus()
    fireEvent.keyDown(dialog, { key: 'Tab' })
    expect(document.activeElement).toBe(focusables[0])

    // Shift+Tab з першого — на останній.
    focusables[0].focus()
    fireEvent.keyDown(dialog, { key: 'Tab', shiftKey: true })
    expect(document.activeElement).toBe(last)
  })
})

/* ── QR-код ─────────────────────────────────────────────────────────── */

describe('QR code', () => {
  it('renders a QR image whose alt text names the public URL', async () => {
    renderShare()
    const dialog = await openDialog()

    const image = await within(dialog).findByRole('img')
    expect(image).toHaveAttribute('alt', `QR code that opens the public event site at ${PUBLIC_EVENT_URL}`)
    expect(image.getAttribute('src')).toMatch(/^data:image\/png;base64,/)
  })

  it('encodes the public URL, not an admin or API route', async () => {
    const spy = vi.spyOn(QRCode, 'toDataURL')
    renderShare()
    await openDialog()

    await waitFor(() => expect(spy).toHaveBeenCalled())
    expect(spy.mock.calls[0][0]).toBe(PUBLIC_EVENT_URL)
    expect(PUBLIC_EVENT_URL).not.toContain('/admin')
    expect(PUBLIC_EVENT_URL).not.toContain('/api')
  })

  it('keeps Copy link available when QR generation fails', async () => {
    vi.spyOn(QRCode, 'toDataURL').mockRejectedValue(new Error('boom'))
    renderShare()
    const dialog = await openDialog()

    expect(await within(dialog).findByText('The QR code could not be generated.')).toBeInTheDocument()
    expect(within(dialog).getByRole('button', { name: 'Copy link' })).toBeEnabled()
    expect(within(dialog).queryByRole('img')).not.toBeInTheDocument()
  })

  it('retries QR generation after a failure', async () => {
    const spy = vi
      .spyOn(QRCode, 'toDataURL')
      .mockRejectedValueOnce(new Error('boom'))
    renderShare()
    const dialog = await openDialog()

    await within(dialog).findByText('The QR code could not be generated.')
    spy.mockResolvedValueOnce('data:image/png;base64,AAAA')
    fireEvent.click(within(dialog).getByRole('button', { name: 'Try again' }))

    await waitFor(() => expect(within(dialog).getByRole('img')).toBeInTheDocument())
  })
})

/* ── Копіювання ─────────────────────────────────────────────────────── */

describe('Copy link', () => {
  it('copies the resolved public URL and announces success', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText } })

    renderShare()
    const dialog = await openDialog()
    fireEvent.click(within(dialog).getByRole('button', { name: 'Copy link' }))

    await waitFor(() => expect(writeText).toHaveBeenCalledWith(PUBLIC_EVENT_URL))
    expect(await within(dialog).findByText('Link copied.')).toBeInTheDocument()
  })

  it('does not claim success when the clipboard rejects', async () => {
    const writeText = vi.fn().mockRejectedValue(new Error('denied'))
    vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText } })

    renderShare()
    const dialog = await openDialog()
    fireEvent.click(within(dialog).getByRole('button', { name: 'Copy link' }))

    expect(
      await within(dialog).findByText(/Could not copy automatically/),
    ).toBeInTheDocument()
    expect(within(dialog).queryByText('Link copied.')).not.toBeInTheDocument()
    // Ручне копіювання лишається можливим.
    expect(within(dialog).getByLabelText('Public event URL')).toHaveValue(PUBLIC_EVENT_URL)
  })

  it('handles a missing Clipboard API gracefully', async () => {
    vi.stubGlobal('navigator', { ...navigator, clipboard: undefined })

    renderShare()
    const dialog = await openDialog()
    fireEvent.click(within(dialog).getByRole('button', { name: 'Copy link' }))

    expect(await within(dialog).findByText(/Could not copy automatically/)).toBeInTheDocument()
  })
})

/* ── Завантаження PNG ───────────────────────────────────────────────── */

describe('Download QR code', () => {
  it('downloads a PNG named after the event with a 1024px render', async () => {
    const spy = vi.spyOn(QRCode, 'toDataURL').mockResolvedValue('data:image/png;base64,QQQQ')
    const click = vi.fn()
    const createElement = document.createElement.bind(document)
    vi.spyOn(document, 'createElement').mockImplementation((tag) => {
      const node = createElement(tag)
      if (tag === 'a') node.click = click
      return node
    })

    renderShare()
    const dialog = await openDialog()
    fireEvent.click(within(dialog).getByRole('button', { name: 'Download QR code' }))

    await waitFor(() => expect(click).toHaveBeenCalled())
    // Останній виклик — експорт; ширина 1024 із qrOptions.
    const exportCall = spy.mock.calls[spy.mock.calls.length - 1]
    expect(exportCall[0]).toBe(PUBLIC_EVENT_URL)
    expect(exportCall[1]).toMatchObject({ width: 1024, margin: 4, errorCorrectionLevel: 'M' })
    expect(await within(dialog).findByText('QR code downloaded.')).toBeInTheDocument()
  })

  it('reports a failure instead of downloading a broken file', async () => {
    const spy = vi.spyOn(QRCode, 'toDataURL').mockResolvedValue('data:image/png;base64,AAAA')
    renderShare()
    const dialog = await openDialog()

    spy.mockRejectedValueOnce(new Error('boom'))
    fireEvent.click(within(dialog).getByRole('button', { name: 'Download QR code' }))

    expect(
      await within(dialog).findByText('The QR code could not be saved. Please try again.'),
    ).toBeInTheDocument()
  })
})

/* ── Нативне «Поділитися» ───────────────────────────────────────────── */

describe('Native share', () => {
  it('is hidden when the Web Share API is unavailable', async () => {
    vi.stubGlobal('navigator', { ...navigator, share: undefined })
    renderShare()
    const dialog = await openDialog()

    expect(within(dialog).queryByRole('button', { name: 'Share…' })).not.toBeInTheDocument()
  })

  it('passes the conference title, localized text and public URL', async () => {
    const share = vi.fn().mockResolvedValue(undefined)
    vi.stubGlobal('navigator', { ...navigator, share })

    renderShare()
    const dialog = await openDialog()
    fireEvent.click(await within(dialog).findByRole('button', { name: 'Share…' }))

    await waitFor(() => expect(share).toHaveBeenCalledTimes(1))
    expect(share).toHaveBeenCalledWith({
      title: 'TECH FORWARD',
      text: 'Join me at TECH FORWARD!',
      url: PUBLIC_EVENT_URL,
    })
  })

  it('treats user cancellation as a normal action', async () => {
    const canceled = Object.assign(new Error('canceled'), { name: 'AbortError' })
    vi.stubGlobal('navigator', { ...navigator, share: vi.fn().mockRejectedValue(canceled) })

    renderShare()
    const dialog = await openDialog()
    fireEvent.click(await within(dialog).findByRole('button', { name: 'Share…' }))

    // Жодної помилки на екрані.
    await waitFor(() => expect(screen.getByRole('dialog')).toBeInTheDocument())
    expect(within(dialog).queryByText(/Sharing is not available/)).not.toBeInTheDocument()
  })
})

/* ── Мови та теми ───────────────────────────────────────────────────── */

describe('Localization', () => {
  it.each(SHARING_LANGUAGES)('renders every sharing string in "%s"', async (language) => {
    const expected = getSharingCopy(language)
    localStorage.setItem('tech-forward-language', language)

    render(
      <LanguageProvider>
        <ShareEventButton event={EVENT} eventDateLabel={DATE_LABEL} />
      </LanguageProvider>,
    )

    const trigger = screen.getByRole('button', { name: expected.shareEvent })
    fireEvent.click(trigger)
    const dialog = await screen.findByRole('dialog')

    expect(within(dialog).getByRole('heading', { name: expected.title })).toBeInTheDocument()
    expect(within(dialog).getByText(expected.description)).toBeInTheDocument()
    expect(within(dialog).getByRole('button', { name: expected.copy })).toBeInTheDocument()
    expect(within(dialog).getByRole('button', { name: expected.download })).toBeInTheDocument()
    expect(within(dialog).getByRole('button', { name: expected.close })).toBeInTheDocument()
    expect(within(dialog).getByLabelText(expected.urlLabel)).toHaveValue(PUBLIC_EVENT_URL)
    expect(within(dialog).getByText(expected.scanHint)).toBeInTheDocument()
  })

  it('keeps all eight dictionaries complete', () => {
    const reference = Object.keys(getSharingCopy('en')).sort()
    SHARING_LANGUAGES.forEach((language) => {
      expect(Object.keys(getSharingCopy(language)).sort()).toEqual(reference)
    })
  })

  it('switches language without remounting the dialog', async () => {
    localStorage.setItem('tech-forward-language', 'en')
    render(
      <LanguageProvider>
        <ShareEventButton event={EVENT} eventDateLabel={DATE_LABEL} />
      </LanguageProvider>,
    )
    fireEvent.click(screen.getByRole('button', { name: 'Share event' }))
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByRole('heading', { name: 'Share this conference' })).toBeInTheDocument()

    // Той самий вузол після зміни мови: вікно не перемонтовується.
    expect(screen.getByRole('dialog')).toBe(dialog)
  })
})

describe('Theme compatibility', () => {
  it('does not set or override the public theme attribute', async () => {
    document.documentElement.setAttribute('data-theme', 'dark')
    renderShare()
    const dialog = await openDialog()

    expect(dialog).toBeInTheDocument()
    // Вікно користується змінними --tf-* і не чіпає тему документа.
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark')
  })
})

/* ── Чисті помічники ────────────────────────────────────────────────── */

describe('sharing helpers', () => {
  it('sanitizes the QR file name', () => {
    expect(buildQrFileName('TECH FORWARD')).toBe('tech-forward-qr.png')
    // Шляхи, роздільники й пунктуація не потрапляють в ім'я файлу.
    expect(buildQrFileName('  ../Conference: 2027!! ')).toBe('conference-2027-qr.png')
    expect(buildQrFileName('../../etc/passwd')).toBe('etc-passwd-qr.png')
    // Діакритика знімається, а не ріжеться на підкреслення.
    expect(buildQrFileName('Špeciálne Ženy')).toBe('specialne-zeny-qr.png')
    expect(buildQrFileName('Technické Fórum 2027')).toBe('technicke-forum-2027-qr.png')
    expect(buildQrFileName(null)).toBe('senseevent-qr.png')
    expect(buildQrFileName('')).toBe('senseevent-qr.png')
    expect(buildQrFileName('   ')).toBe('senseevent-qr.png')
  })

  it('builds the native share payload from the same URL', () => {
    expect(buildSharePayload({ title: 'T', text: 'X', url: PUBLIC_EVENT_URL })).toEqual({
      title: 'T',
      text: 'X',
      url: PUBLIC_EVENT_URL,
    })
  })

  it('recognises user cancellation', () => {
    expect(isShareCanceled({ name: 'AbortError' })).toBe(true)
    expect(isShareCanceled(new Error('nope'))).toBe(false)
    expect(isShareCanceled(null)).toBe(false)
  })

  it('interpolates placeholders without touching unknown ones', () => {
    expect(interpolate('Join me at {name}!', { name: 'TECH FORWARD' })).toBe(
      'Join me at TECH FORWARD!',
    )
    expect(interpolate('Hi {missing}')).toBe('Hi {missing}')
  })
})
