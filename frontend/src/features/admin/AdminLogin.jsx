import { useId, useRef, useState } from 'react'
import {
  ArrowRight,
  CalendarClock,
  CalendarDays,
  CircleX,
  Eye,
  EyeOff,
  Info,
  LoaderCircle,
  Lock,
  MapPin,
  ShieldCheck,
  Sparkles,
  User,
} from 'lucide-react'
import { login } from './adminApi'

const NOTICES = {
  expired: 'Your admin session has ended. Sign in again to continue.',
  malformed: 'Your saved admin session could not be read. Please sign in again.',
  signed_out: 'You have been signed out.',
}

/**
 * Turns an ApiError into copy that is useful to an admin and never echoes server
 * internals, the submitted password or the issued token.
 */
function describeLoginError(error) {
  const code = typeof error?.code === 'string' ? error.code : ''
  const status = Number.isFinite(error?.status) ? error.status : 0

  if (status === 429) {
    return 'Too many login attempts. Please try again later.'
  }
  if (status === 401 || code === 'unauthorized') {
    return 'Incorrect username or password. Check your details and try again.'
  }
  if (code === 'network_error') {
    return 'We cannot reach the SenseEvent server. Check your connection and try again.'
  }
  if (code === 'invalid_response') {
    return 'The server sent an unexpected response. Please try again.'
  }
  if (status >= 500) {
    return 'The admin service is having trouble right now. Please try again in a moment.'
  }
  if (code === 'validation_error' || code === 'invalid_request') {
    return 'Those details were not accepted. Check the username and password and try again.'
  }

  return 'We could not sign you in. Please try again.'
}

export default function AdminLogin({ event, eventDateLabel, notice, onAuthenticated }) {
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')

  const usernameId = useId()
  const passwordId = useId()
  const errorId = useId()
  const usernameRef = useRef(null)

  const noticeMessage = notice ? NOTICES[notice] ?? null : null
  const noticeTone =
    notice === 'signed_out'
      ? 'border-slate-200 bg-slate-50 text-slate-600'
      : 'border-amber-200 bg-amber-50 text-amber-800'

  async function handleSubmit(formEvent) {
    formEvent.preventDefault()
    if (submitting) return

    const identifier = username.trim()

    if (!identifier || !password) {
      setError('Enter both your username and password to continue.')
      if (!identifier) usernameRef.current?.focus()
      return
    }

    setSubmitting(true)
    setError('')

    try {
      await login(identifier, password)
      setPassword('')
      onAuthenticated?.()
    } catch (loginError) {
      setError(describeLoginError(loginError))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="flex min-h-screen flex-col bg-[#F5F6FA] text-slate-900 antialiased">
      <main className="flex flex-1 items-center justify-center px-4 py-8 sm:px-6 sm:py-12">
        <div className="w-full max-w-5xl overflow-hidden rounded-3xl border border-slate-200/80 bg-white shadow-xl shadow-slate-300/30 lg:grid lg:grid-cols-[1.02fr_1fr]">
          <aside className="relative overflow-hidden bg-[#16131F] px-6 py-7 text-white sm:px-8 sm:py-9 lg:flex lg:flex-col lg:justify-between lg:px-10 lg:py-12">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -right-20 -top-20 size-64 rounded-full bg-[#E20074]/25 blur-3xl"
            />

            <div className="relative min-w-0">
              <div className="flex items-center gap-3">
                <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-[#E20074] shadow-lg shadow-[#E20074]/30">
                  <Sparkles size={20} aria-hidden="true" />
                </span>
                <span className="min-w-0">
                  <span className="block truncate text-sm font-semibold tracking-tight">SenseEvent</span>
                  <span className="block text-xs text-white/45">Admin console</span>
                </span>
              </div>

              <p className="mt-6 max-w-sm text-lg font-semibold leading-snug tracking-tight sm:text-xl">
                Prepare the agenda, venue and announcements for {event.name}.
              </p>
              <p className="mt-2 max-w-sm text-sm leading-relaxed text-white/50">
                One workspace for the event team. Sign in to continue where you left off.
              </p>
            </div>

            <div className="relative mt-8 hidden lg:block">
              <div className="rounded-2xl border border-white/10 bg-white/5 px-4 py-3.5">
                <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-white/35">Current event</p>
                <p className="mt-1.5 truncate text-sm font-semibold">{event.name}</p>
                <ul className="mt-3 space-y-2 text-xs text-white/50">
                  <li className="flex items-center gap-2">
                    <CalendarDays size={13} className="shrink-0" aria-hidden="true" />
                    <span className="truncate">{eventDateLabel}</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <MapPin size={13} className="shrink-0" aria-hidden="true" />
                    <span className="truncate">{event.location}</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <CalendarClock size={13} className="shrink-0" aria-hidden="true" />
                    <span className="truncate">{event.timezone}</span>
                  </li>
                </ul>
              </div>

              <p className="mt-4 flex items-start gap-2 text-[11px] leading-relaxed text-white/35">
                <ShieldCheck size={13} className="mt-0.5 shrink-0" aria-hidden="true" />
                Authorised event staff only. An admin session lasts up to 12 hours.
              </p>
            </div>
          </aside>

          <section aria-labelledby="admin-login-heading" className="px-6 py-8 sm:px-8 sm:py-10 lg:px-10 lg:py-12">
            <div className="mx-auto w-full max-w-sm">
              <span className="inline-flex items-center gap-2 rounded-full bg-[#E20074]/10 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.12em] text-[#E20074]">
                <ShieldCheck size={13} aria-hidden="true" />
                Admin access
              </span>

              <h1
                id="admin-login-heading"
                className="mt-4 text-xl font-semibold tracking-tight text-slate-900 sm:text-2xl"
              >
                Sign in to the admin console
              </h1>
              <p className="mt-1.5 text-sm leading-relaxed text-slate-500">
                Use the credentials issued for your event team.
              </p>

              {noticeMessage && !error ? (
                <div
                  className={`mt-5 flex items-start gap-2.5 rounded-xl border px-3.5 py-3 text-sm ${noticeTone}`}
                >
                  <Info size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
                  <span className="min-w-0 leading-relaxed">{noticeMessage}</span>
                </div>
              ) : null}

              {error ? (
                <div
                  id={errorId}
                  role="alert"
                  className="mt-5 flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-3 text-sm text-rose-700"
                >
                  <CircleX size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
                  <span className="min-w-0 leading-relaxed">{error}</span>
                </div>
              ) : null}

              <form onSubmit={handleSubmit} noValidate className="mt-6 space-y-4">
                <div>
                  <label htmlFor={usernameId} className="block text-sm font-medium text-slate-700">
                    Username
                  </label>
                  <div className="relative mt-1.5">
                    <User
                      size={16}
                      aria-hidden="true"
                      className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                    />
                    <input
                      ref={usernameRef}
                      id={usernameId}
                      name="username"
                      type="text"
                      autoComplete="username"
                      autoCapitalize="none"
                      autoCorrect="off"
                      spellCheck={false}
                      required
                      autoFocus
                      disabled={submitting}
                      value={username}
                      onChange={(changeEvent) => setUsername(changeEvent.target.value)}
                      aria-invalid={error ? true : undefined}
                      aria-describedby={error ? errorId : undefined}
                      placeholder="Enter your username"
                      className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-9 pr-3 text-sm text-slate-900 shadow-sm outline-none transition-colors placeholder:text-slate-400 focus:border-[#E20074] focus:ring-4 focus:ring-[#E20074]/15 disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-500"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor={passwordId} className="block text-sm font-medium text-slate-700">
                    Password
                  </label>
                  <div className="relative mt-1.5">
                    <Lock
                      size={16}
                      aria-hidden="true"
                      className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                    />
                    <input
                      id={passwordId}
                      name="password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="current-password"
                      required
                      disabled={submitting}
                      value={password}
                      onChange={(changeEvent) => setPassword(changeEvent.target.value)}
                      aria-invalid={error ? true : undefined}
                      aria-describedby={error ? errorId : undefined}
                      placeholder="Enter your password"
                      className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-9 pr-11 text-sm text-slate-900 shadow-sm outline-none transition-colors placeholder:text-slate-400 focus:border-[#E20074] focus:ring-4 focus:ring-[#E20074]/15 disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-500"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((current) => !current)}
                      disabled={submitting}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      aria-pressed={showPassword}
                      title={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-1.5 top-1/2 grid size-8 -translate-y-1/2 place-items-center rounded-lg text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E20074] disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {showPassword ? <EyeOff size={16} aria-hidden="true" /> : <Eye size={16} aria-hidden="true" />}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  aria-busy={submitting ? true : undefined}
                  className="!mt-6 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#E20074] px-4 py-2.5 text-sm font-semibold text-white shadow-lg shadow-[#E20074]/25 transition-colors hover:bg-[#C40064] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E20074] disabled:cursor-not-allowed disabled:opacity-70"
                >
                  {submitting ? (
                    <>
                      <LoaderCircle size={16} className="animate-spin" aria-hidden="true" />
                      Signing in…
                    </>
                  ) : (
                    <>
                      Sign in
                      <ArrowRight size={16} aria-hidden="true" />
                    </>
                  )}
                </button>
              </form>

              <p className="mt-5 flex items-start gap-2 text-[11px] leading-relaxed text-slate-400">
                <Info size={13} className="mt-0.5 shrink-0" aria-hidden="true" />
                Your session is kept in this browser tab only and ends when you sign out or close the tab.
              </p>
            </div>
          </section>
        </div>
      </main>

      <footer className="px-4 pb-6 text-center text-[11px] text-slate-400">
        SenseEvent · event administration
      </footer>
    </div>
  )
}
