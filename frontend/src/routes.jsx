import { Route, Routes } from 'react-router-dom'
import { LanguageProvider } from './i18n/LanguageProvider.jsx'
import App from './App.jsx'
import Admin from './pages/Admin.jsx'
import AgendaPage from './pages/AgendaPage.jsx'
import LiveDisplay from './pages/LiveDisplay.jsx'

/**
 * Таблиця маршрутів застосунку.
 * Нові сторінки додаються тут, а не в main.jsx.
 */
export default function AppRoutes() {
  return (
    <Routes>
      <Route path="/" element={<LanguageProvider><App /></LanguageProvider>} />
      <Route path="/agenda" element={<LanguageProvider><AgendaPage /></LanguageProvider>} />
      <Route path="/admin" element={<Admin />} />
      {/* Публічний екран для зали/проєктора: без авторизації й без навігації. */}
      <Route path="/display" element={<LiveDisplay />} />
      <Route
        path="*"
        element={
          <main style={{ maxWidth: 720, margin: '0 auto', padding: '80px 24px' }}>
            <h1 style={{ fontSize: 32, letterSpacing: '-0.04em' }}>Page not found</h1>
            <p style={{ color: '#585461' }}>
              The page you are looking for does not exist. <a href="/">Back to home</a>
            </p>
          </main>
        }
      />
    </Routes>
  )
}
