import { fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { LanguageProvider } from '../../i18n/LanguageProvider.jsx'
import { useLanguage } from '../../i18n/language.js'
import ConferenceCountdown from './ConferenceCountdown.jsx'
import { describeRemaining } from './countdown.js'
import { pluralForm } from './countdownCopy.js'

// Реальні дані сіду: 12 травня 2027, Europe/Prague, відкриття о 09:00.
const EVENT = {
  id: 1,
  name: 'TECH FORWARD',
  start_date: '2027-05-12',
  end_date: '2027-05-12',
  timezone: 'Europe/Prague',
}

const SESSIONS = [
  { id: 1, event_id: 1, start_time: '2027-05-12T09:00:00+02:00', end_time: '2027-05-12T10:00:00+02:00' },
  { id: 2, event_id: 1, start_time: '2027-05-12T10:15:00+02:00', end_time: '2027-05-12T11:00:00+02:00' },
  { id: 3, event_id: 1, start_time: '2027-05-12T14:30:00+02:00', end_time: '2027-05-12T15:30:00+02:00' },
]

// Точні межі з сесій.
const START = '2027-05-12T07:00:00.000Z'
const END = '2027-05-12T13:30:00.000Z'

const at = (iso) => new Date(iso)

const EXPECTED = {
  en: { label: 'Conference starts in', units: ['Days', 'Hours', 'Minutes', 'Seconds'] },
  sk: { label: 'Do štartu zostáva', units: ['Dni', 'Hodiny', 'Minúty', 'Sekundy'] },
  uk: { label: 'До старту залишилося', units: ['Дні', 'Години', 'Хвилини', 'Секунди'] },
  ru: { label: 'До старта осталось', units: ['Дни', 'Часы', 'Минуты', 'Секунды'] },
}

/** Провайдер + важіль перемикання мови, як у LanguageSelect на сторінці. */
function LanguageHarness({ children }) {
  return <LanguageProvider>{children}</LanguageProvider>
}

/**
 * jsdom у цьому проєкті не має робочого localStorage (сторінка без origin),
 * а LanguageProvider свідомо обгортає доступ у try/catch. Для тестів мови
 * підставляємо сховище в пам'яті, щоб перевірити наявний механізм збереження.
 */
function installMemoryStorage() {
  const store = new Map()
  const storage = {
    getItem: (key) => (store.has(key) ? store.get(key) : null),
    setItem: (key, value) => store.set(key, String(value)),
    removeItem: (key) => store.delete(key),
    clear: () => store.clear(),
    key: (index) => [...store.keys()][index] ?? null,
    get length() {
      return store.size
    },
  }

  Object.defineProperty(window, 'localStorage', {
    configurable: true,
    writable: true,
    value: storage,
  })
  return storage
}

beforeEach(() => {
  installMemoryStorage()
})

afterEach(() => {
  window.localStorage.clear()
  document.documentElement.lang = 'en'
})

function renderCountdown(props = {}) {
  return render(
    <LanguageHarness>
      <ConferenceCountdown
        event={EVENT}
        sessions={SESSIONS}
        now={at('2027-05-11T07:00:00.000Z')}
        {...props}
      />
    </LanguageHarness>,
  )
}

describe('ConferenceCountdown — мови', () => {
  it('англійська за замовчуванням', () => {
    const { container } = renderCountdown()

    expect(container.querySelector('[data-countdown-state]')).toHaveAttribute(
      'data-countdown-state',
      'before',
    )
    expect(screen.getByText(EXPECTED.en.label)).toBeInTheDocument()
    for (const unit of EXPECTED.en.units) {
      expect(within(container).getByText(unit)).toBeInTheDocument()
    }
  })

  for (const language of ['sk', 'uk', 'ru']) {
    it('перекладає всі рядки для ' + language, () => {
      window.localStorage.setItem('tech-forward-language', language)
      const { container } = renderCountdown()

      expect(screen.getByText(EXPECTED[language].label)).toBeInTheDocument()
      for (const unit of EXPECTED[language].units) {
        expect(within(container).getByText(unit)).toBeInTheDocument()
      }
      // Жоден словник не повинен давати undefined/NaN у розмітці.
      expect(container.textContent).not.toMatch(/undefined|NaN/)
    })
  }

  it('невідомий код мови показує англійський відлік, а не порожнечу', () => {
    window.localStorage.setItem('tech-forward-language', 'zz')
    const { container } = renderCountdown()

    expect(screen.getByText(EXPECTED.en.label)).toBeInTheDocument()
    expect(container.textContent).not.toMatch(/undefined|NaN/)
  })

  it('решту мов інтерфейсу теж перекладено', () => {
    const extra = {
      cs: { label: 'Do startu zbývá', unit: 'Dny' },
      de: { label: 'Die Konferenz beginnt in', unit: 'Tage' },
      fr: { label: 'La conférence commence dans', unit: 'Jours' },
      pl: { label: 'Do startu pozostało', unit: 'Dni' },
    }

    for (const [language, expected] of Object.entries(extra)) {
      window.localStorage.setItem('tech-forward-language', language)
      const { container, unmount } = renderCountdown()

      expect(screen.getByText(expected.label)).toBeInTheDocument()
      expect(within(container).getByText(expected.unit)).toBeInTheDocument()
      expect(container.textContent).not.toMatch(/undefined|NaN/)
      unmount()
    }
  })

  it('без провайдера не падає й бере англійську', () => {
    const { container } = render(
      <ConferenceCountdown
        event={EVENT}
        sessions={SESSIONS}
        now={at('2027-05-11T07:00:00.000Z')}
      />,
    )

    expect(container.querySelector('[data-countdown-state]')).toHaveAttribute(
      'data-countdown-state',
      'before',
    )
    expect(screen.getByText(EXPECTED.en.label)).toBeInTheDocument()
  })

  it('перемикання мови оновлює текст і не перезапускає таймер', () => {
    // Справжній контекст провайдера + кнопка, як у LanguageSelect.
    function Switcher() {
      const { setLanguage } = useLanguage()
      return (
        <button type="button" onClick={() => setLanguage('uk')}>
          switch to uk
        </button>
      )
    }

    const { container } = render(
      <LanguageHarness>
        <Switcher />
        <ConferenceCountdown
          event={EVENT}
          sessions={SESSIONS}
          now={at('2027-05-11T07:00:00.000Z')}
        />
      </LanguageHarness>,
    )

    const root = container.querySelector('[data-countdown-state]')
    expect(screen.getByText(EXPECTED.en.label)).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'switch to uk' }))

    expect(screen.getByText(EXPECTED.uk.label)).toBeInTheDocument()
    expect(screen.queryByText(EXPECTED.en.label)).not.toBeInTheDocument()
    // Той самий вузол і та сама ціль старту — компонент не перемонтовувався.
    expect(container.querySelector('[data-countdown-state]')).toBe(root)
    expect(container.querySelector('[data-countdown-start]')).toHaveAttribute(
      'data-countdown-start',
      START,
    )
  })

  it('вибір мови зберігається наявним механізмом провайдера', () => {
    function Switcher() {
      const { setLanguage } = useLanguage()
      return (
        <button type="button" onClick={() => setLanguage('sk')}>
          switch to sk
        </button>
      )
    }

    render(
      <LanguageHarness>
        <Switcher />
        <ConferenceCountdown event={EVENT} sessions={SESSIONS} now={at(START)} />
      </LanguageHarness>,
    )

    fireEvent.click(screen.getByRole('button', { name: 'switch to sk' }))

    expect(window.localStorage.getItem('tech-forward-language')).toBe('sk')
    expect(document.documentElement.lang).toBe('sk')
  })
})

describe('форми множини в описі для скрінрідера', () => {
  it('англійська: одна й багато', () => {
    expect(pluralForm('en', 1)).toBe('one')
    expect(pluralForm('en', 0)).toBe('many')
    expect(pluralForm('en', 2)).toBe('many')
  })

  it('слов\'янські мови: одна, кілька, багато', () => {
    for (const language of ['uk', 'ru', 'pl']) {
      expect(pluralForm(language, 1)).toBe('one')
      expect(pluralForm(language, 2)).toBe('few')
      expect(pluralForm(language, 4)).toBe('few')
      expect(pluralForm(language, 5)).toBe('many')
      expect(pluralForm(language, 0)).toBe('many')
      expect(pluralForm(language, 11)).toBe('many')
      expect(pluralForm(language, 21)).toBe('one')
      expect(pluralForm(language, 22)).toBe('few')
    }
  })

  it('словацька й чеська: складені числівники беруть родовий множини', () => {
    for (const language of ['sk', 'cs']) {
      expect(pluralForm(language, 1)).toBe('one')
      expect(pluralForm(language, 3)).toBe('few')
      expect(pluralForm(language, 5)).toBe('many')
      expect(pluralForm(language, 24)).toBe('many')
      expect(pluralForm(language, 21)).toBe('many')
    }
  })

  it('французька вважає нуль одниною', () => {
    expect(pluralForm('fr', 0)).toBe('one')
    expect(pluralForm('fr', 1)).toBe('one')
    expect(pluralForm('fr', 2)).toBe('many')
    expect(pluralForm('de', 0)).toBe('many')
  })

  it('українська: узгодження числа й іменника', () => {
    expect(describeRemaining({ days: 1, hours: 1, minutes: 1, seconds: 1 }, 'uk')).toBe(
      'До старту залишилося 1 день, 1 година, 1 хвилина і 1 секунда.',
    )
    expect(describeRemaining({ days: 3, hours: 3, minutes: 3, seconds: 3 }, 'uk')).toBe(
      'До старту залишилося 3 дні, 3 години, 3 хвилини і 3 секунди.',
    )
    expect(describeRemaining({ days: 5, hours: 5, minutes: 5, seconds: 5 }, 'uk')).toBe(
      'До старту залишилося 5 днів, 5 годин, 5 хвилин і 5 секунд.',
    )
  })

  it('російська й словацька мають власні форми', () => {
    expect(describeRemaining({ days: 2, hours: 4, minutes: 5, seconds: 11 }, 'ru')).toBe(
      'До старта осталось 2 дня, 4 часа, 5 минут и 11 секунд.',
    )
    expect(describeRemaining({ days: 2, hours: 4, minutes: 5, seconds: 11 }, 'sk')).toBe(
      'Do štartu zostáva 2 dni, 4 hodiny, 5 minút a 11 sekúnd.',
    )
  })

  it('словацька для складеного числівника бере родовий множини', () => {
    expect(describeRemaining({ days: 24, hours: 5, minutes: 5, seconds: 5 }, 'sk')).toBe(
      'Do štartu zostáva 24 dní, 5 hodín, 5 minút a 5 sekúnd.',
    )
  })

  it('нульові доби не озвучуються в жодній мові', () => {
    const zeroDay = { days: 0, hours: 5, minutes: 7, seconds: 9 }
    for (const language of ['en', 'sk', 'uk', 'ru']) {
      expect(describeRemaining(zeroDay, language)).not.toMatch(/\b0\b/)
    }
  })
})

describe('ConferenceCountdown — стани', () => {
  it('live перекладено', () => {
    window.localStorage.setItem('tech-forward-language', 'uk')
    const { container } = renderCountdown({ now: at(START) })

    expect(container.querySelector('[data-countdown-state]')).toHaveAttribute(
      'data-countdown-state',
      'live',
    )
    expect(screen.getByText('Конференція триває')).toBeInTheDocument()
  })

  it('ended перекладено', () => {
    window.localStorage.setItem('tech-forward-language', 'ru')
    const { container } = renderCountdown({ now: at(END) })

    expect(container.querySelector('[data-countdown-state]')).toHaveAttribute(
      'data-countdown-state',
      'ended',
    )
    expect(screen.getByText('Конференция завершилась')).toBeInTheDocument()
    expect(screen.getByText(/Спасибо/)).toBeInTheDocument()
  })

  it('без події показує нейтральний стан, а не вигадану дату', () => {
    window.localStorage.setItem('tech-forward-language', 'sk')
    const { container } = renderCountdown({ event: null })

    expect(container.querySelector('[data-countdown-state]')).toHaveAttribute(
      'data-countdown-state',
      'unknown',
    )
    expect(screen.getByText('Odpočítavanie nie je dostupné')).toBeInTheDocument()
  })

  it('поки розклад вантажиться, точний відлік за самими датами не показується', () => {
    const { container } = renderCountdown({ sessions: [], isLoading: true })

    expect(container.querySelector('[data-countdown-state]')).toHaveAttribute(
      'data-countdown-state',
      'pending',
    )
    expect(screen.getByText('Loading the schedule…')).toBeInTheDocument()
    expect(container.querySelector('[data-countdown-start]')).toBeNull()
  })

  it('після завантаження відлік іде від реального часу відкриття', () => {
    const { container, rerender } = renderCountdown({ sessions: [], isLoading: true })

    rerender(
      <LanguageHarness>
        <ConferenceCountdown
          event={EVENT}
          sessions={SESSIONS}
          isLoading={false}
          now={at('2027-05-11T07:00:00.000Z')}
        />
      </LanguageHarness>,
    )

    expect(container.querySelector('[data-countdown-state]')).toHaveAttribute(
      'data-countdown-state',
      'before',
    )
    expect(container.querySelector('[data-countdown-start]')).toHaveAttribute(
      'data-countdown-start',
      START,
    )
  })

  it('опис для скрінрідера не озвучується щосекунди', () => {
    const { container } = renderCountdown()
    const description = container.querySelector('[aria-live="off"]')

    expect(description).toHaveClass('sr-only')
    expect(description.textContent).toBe(
      'Conference starts in 1 day, 0 hours, 0 minutes and 0 seconds.',
    )
  })
})