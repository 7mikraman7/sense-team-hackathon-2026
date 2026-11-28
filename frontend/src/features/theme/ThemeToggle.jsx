import { Moon, Sun } from 'lucide-react'
import { useTheme } from './useTheme.js'
import styles from './theme.module.css'

/** Перемикач світлої/темної теми: два кнопки-іконки (сонце, місяць). */
export default function ThemeToggle() {
  const [theme, setTheme] = useTheme()

  return (
    <div className={styles.toggle} role="group" aria-label="Colour theme">
      <button
        type="button"
        className={styles.option}
        aria-pressed={theme === 'light'}
        aria-label="Light theme"
        title="Light theme"
        onClick={() => setTheme('light')}
      >
        <Sun size={17} aria-hidden="true" />
      </button>
      <button
        type="button"
        className={styles.option}
        aria-pressed={theme === 'dark'}
        aria-label="Dark theme"
        title="Dark theme"
        onClick={() => setTheme('dark')}
      >
        <Moon size={17} aria-hidden="true" />
      </button>
    </div>
  )
}
