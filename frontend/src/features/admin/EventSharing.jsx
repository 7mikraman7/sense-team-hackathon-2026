import { useCallback, useEffect, useState } from 'react'
import { Check, Copy, Download, LoaderCircle, QrCode, ScanLine, TriangleAlert } from 'lucide-react'
import QRCode from 'qrcode'

const CARD = 'rounded-2xl border border-slate-200/80 bg-white shadow-sm shadow-slate-200/50'
const BUTTON =
  'inline-flex min-h-10 items-center justify-center gap-2 rounded-xl px-3.5 py-2 text-sm font-medium transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E20074] disabled:cursor-not-allowed disabled:opacity-55'

/** Deployed public site; used whenever `VITE_PUBLIC_EVENT_URL` is not configured. */
const APPROVED_PUBLIC_EVENT_URL = 'https://luminous-perfection-production-c60f74d6.up.railway.app/'

const PREVIEW_SIZE = 224
const PREVIEW_RENDER_WIDTH = 512
const EXPORT_RENDER_WIDTH = 1024

// Standard quiet zone (4 modules) and level M keep the symbol reliable when scanned
// from a screen or a printed badge. Colour stays pure black on white on purpose.
const QR_MARGIN = 4
const QR_ERROR_CORRECTION = 'M'
const QR_COLORS = { dark: '#000000', light: '#FFFFFF' }

const FEEDBACK_TIMEOUT_MS = 6000

function qrOptions(width) {
  return {
    width,
    margin: QR_MARGIN,
    errorCorrectionLevel: QR_ERROR_CORRECTION,
    color: QR_COLORS,
  }
}

/**
 * Resolves the address the QR code encodes. The public site is the same page for
 * every selected event, so nothing event-specific is appended to it. Query strings
 * and fragments are dropped so a share link can never carry tracking parameters.
 *
 * @param {unknown} rawValue `VITE_PUBLIC_EVENT_URL`
 * @returns {{ url: string|null, error: string|null }}
 */
function resolvePublicEventUrl(rawValue) {
  const value = typeof rawValue === 'string' ? rawValue.trim() : ''
  if (!value) return { url: APPROVED_PUBLIC_EVENT_URL, error: null }

  let parsed
  try {
    parsed = new URL(value)
  } catch {
    return { url: null, error: 'VITE_PUBLIC_EVENT_URL is not a valid absolute URL.' }
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return { url: null, error: 'VITE_PUBLIC_EVENT_URL must use http:// or https://.' }
  }

  if (parsed.username || parsed.password) {
    return { url: null, error: 'VITE_PUBLIC_EVENT_URL must not contain credentials.' }
  }

  if (/^\/admin(\/|$)/i.test(parsed.pathname)) {
    return { url: null, error: 'VITE_PUBLIC_EVENT_URL must point to the public site, not the admin console.' }
  }

  return { url: `${parsed.origin}${parsed.pathname}`, error: null }
}

const { url: PUBLIC_EVENT_URL, error: PUBLIC_EVENT_URL_ERROR } = resolvePublicEventUrl(
  import.meta.env.VITE_PUBLIC_EVENT_URL,
)

/** `TECH FORWARD` -> `tech-forward-qr.png`; falls back to a generic, safe name. */
function buildQrFileName(eventName) {
  const base = String(eventName ?? '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+/, '')
    .slice(0, 60)
    .replace(/-+$/, '')

  return `${base || 'senseevent'}-qr.png`
}

/**
 * Event sharing card for the admin dashboard: a scannable QR code for the public
 * conference site plus copy and PNG export actions. The preview, the exported PNG
 * and the copy action all use the same resolved URL.
 */
export default function EventSharing({ event, eventDateLabel }) {
  const [qrRequestKey, setQrRequestKey] = useState(0)
  const [qr, setQr] = useState(() =>
    PUBLIC_EVENT_URL
      ? { status: 'loading', dataUrl: null, message: null }
      : { status: 'error', dataUrl: null, message: PUBLIC_EVENT_URL_ERROR },
  )
  const [copyFeedback, setCopyFeedback] = useState(null)
  const [download, setDownload] = useState({ status: 'idle', message: null })

  useEffect(() => {
    if (!PUBLIC_EVENT_URL) return undefined

    let active = true

    QRCode.toDataURL(PUBLIC_EVENT_URL, qrOptions(PREVIEW_RENDER_WIDTH))
      .then((dataUrl) => {
        if (active) setQr({ status: 'ready', dataUrl, message: null })
      })
      .catch(() => {
        if (!active) return
        setQr({
          status: 'error',
          dataUrl: null,
          message: 'The QR code could not be generated. Try again.',
        })
      })

    return () => {
      active = false
    }
  }, [qrRequestKey])

  useEffect(() => {
    if (!copyFeedback) return undefined
    const timeoutId = window.setTimeout(() => setCopyFeedback(null), FEEDBACK_TIMEOUT_MS)
    return () => window.clearTimeout(timeoutId)
  }, [copyFeedback])

  useEffect(() => {
    if (download.status !== 'done' && download.status !== 'error') return undefined
    const timeoutId = window.setTimeout(
      () => setDownload({ status: 'idle', message: null }),
      FEEDBACK_TIMEOUT_MS,
    )
    return () => window.clearTimeout(timeoutId)
  }, [download])

  const retryQrGeneration = useCallback(() => {
    setQr({ status: 'loading', dataUrl: null, message: null })
    setQrRequestKey((key) => key + 1)
  }, [])

  const handleCopy = useCallback(async () => {
    if (!PUBLIC_EVENT_URL) return

    setCopyFeedback(null)

    try {
      const clipboard = typeof navigator === 'undefined' ? null : navigator.clipboard
      if (!clipboard || typeof clipboard.writeText !== 'function') {
        throw new Error('Clipboard API unavailable')
      }

      await clipboard.writeText(PUBLIC_EVENT_URL)
      setCopyFeedback({ tone: 'success', message: 'Link copied.' })
    } catch {
      setCopyFeedback({
        tone: 'error',
        message: 'Could not copy automatically. Select the link above to copy it manually.',
      })
    }
  }, [])

  const handleDownload = useCallback(async () => {
    if (!PUBLIC_EVENT_URL) return

    setCopyFeedback(null)
    setDownload({ status: 'working', message: null })

    try {
      const dataUrl = await QRCode.toDataURL(PUBLIC_EVENT_URL, qrOptions(EXPORT_RENDER_WIDTH))

      const link = document.createElement('a')
      link.href = dataUrl
      link.download = buildQrFileName(event?.name)
      link.rel = 'noopener'
      document.body.append(link)
      link.click()
      link.remove()

      setDownload({ status: 'done', message: 'PNG downloaded.' })
    } catch {
      setDownload({
        status: 'error',
        message: 'The PNG could not be generated. Try again.',
      })
    }
  }, [event])

  const hasEvent = Boolean(event?.id)
  const isDownloading = download.status === 'working'
  const isQrReady = qr.status === 'ready'
  const canDownload = Boolean(PUBLIC_EVENT_URL) && !isDownloading
  const statusMessage = copyFeedback?.message ?? download.message
  const statusTone = copyFeedback?.tone === 'error' || download.status === 'error' ? 'text-rose-700' : 'text-emerald-700'

  return (
    <section aria-labelledby="event-sharing-heading" className={`${CARD} min-w-0 p-6`}>
      <div className="flex items-start gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-[#E20074]/10 text-[#E20074]">
          <QrCode size={18} aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#E20074]">Event sharing</p>
          <h3 id="event-sharing-heading" className="mt-1 text-base font-semibold tracking-tight text-slate-900">
            Share your event.
          </h3>
          <p className="mt-1 max-w-xl text-sm leading-relaxed text-slate-500">
            Help attendees access the conference instantly.
          </p>
        </div>
      </div>

      <div className="mt-5 flex min-w-0 flex-wrap items-start gap-6">
        <div className="min-w-0">
          <div className="inline-flex rounded-2xl border border-slate-200 bg-white p-3">
            {isQrReady ? (
              <img
                src={qr.dataUrl}
                alt={`QR code that opens the public event site at ${PUBLIC_EVENT_URL}`}
                width={PREVIEW_SIZE}
                height={PREVIEW_SIZE}
                className="block size-56 max-w-full"
              />
            ) : qr.status === 'loading' ? (
              <span
                role="status"
                className="flex size-56 max-w-full flex-col items-center justify-center gap-2 rounded-xl bg-[#F5F6FA] px-4 text-center text-xs text-slate-500"
              >
                <LoaderCircle size={20} className="animate-spin text-[#E20074]" aria-hidden="true" />
                Generating QR code…
              </span>
            ) : (
              <span className="flex size-56 max-w-full flex-col items-center justify-center gap-2 rounded-xl bg-[#F5F6FA] px-4 text-center text-xs leading-relaxed text-slate-500">
                <TriangleAlert size={20} className="text-amber-500" aria-hidden="true" />
                {qr.message}
              </span>
            )}
          </div>

          {qr.status === 'error' && PUBLIC_EVENT_URL ? (
            <button
              type="button"
              onClick={retryQrGeneration}
              className="mt-2 block text-xs font-medium text-[#E20074] underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E20074]"
            >
              Try again
            </button>
          ) : null}
        </div>

        <div className="min-w-0 flex-1 basis-64 space-y-4">
          <dl className="min-w-0 space-y-1.5">
            <div className="flex min-w-0 flex-wrap items-baseline gap-x-2">
              <dt className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-400">Event</dt>
              <dd className="min-w-0 text-sm font-medium break-words text-slate-800">
                {hasEvent ? event.name?.trim() || 'Untitled event' : 'No event selected'}
              </dd>
            </div>
            <div className="flex min-w-0 flex-wrap items-baseline gap-x-2">
              <dt className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-400">Date</dt>
              <dd className="min-w-0 text-sm break-words text-slate-600">
                {hasEvent ? eventDateLabel || 'Date to be confirmed' : 'Select an event to show its dates'}
              </dd>
            </div>
          </dl>

          {PUBLIC_EVENT_URL ? (
            <div className="min-w-0">
              <p id="event-sharing-url-label" className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-400">
                Public event URL
              </p>
              <p
                aria-labelledby="event-sharing-url-label"
                className="mt-1.5 max-w-full select-all rounded-xl border border-slate-200 bg-[#F5F6FA] px-3 py-2 font-mono text-xs leading-relaxed break-all text-slate-700"
              >
                {PUBLIC_EVENT_URL}
              </p>
            </div>
          ) : (
            <p
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs leading-relaxed text-amber-800"
            >
              <TriangleAlert size={14} className="mt-0.5 shrink-0" aria-hidden="true" />
              <span className="min-w-0 break-words">
                {PUBLIC_EVENT_URL_ERROR} Sharing is disabled until the public URL is fixed.
              </span>
            </p>
          )}

          <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
            <button
              type="button"
              onClick={handleCopy}
              disabled={!PUBLIC_EVENT_URL}
              className={`${BUTTON} bg-[#E20074] text-white hover:bg-[#C40064]`}
            >
              {copyFeedback?.tone === 'success' ? (
                <Check size={15} aria-hidden="true" />
              ) : (
                <Copy size={15} aria-hidden="true" />
              )}
              Copy link
            </button>
            <button
              type="button"
              onClick={handleDownload}
              disabled={!canDownload}
              className={`${BUTTON} border border-slate-200 bg-white text-slate-700 hover:border-[#E20074]/40 hover:text-[#E20074]`}
            >
              {isDownloading ? (
                <LoaderCircle size={15} className="animate-spin" aria-hidden="true" />
              ) : (
                <Download size={15} aria-hidden="true" />
              )}
              {isDownloading ? 'Preparing PNG…' : 'Download PNG'}
            </button>
          </div>

          <p aria-live="polite" className={`min-h-5 text-xs leading-relaxed ${statusMessage ? statusTone : 'text-slate-400'}`}>
            {statusMessage || 'PNG exports at 1024 × 1024 px with a white background.'}
          </p>

          <div className="space-y-1 border-t border-dashed border-slate-200 pt-3 text-xs leading-relaxed text-slate-400">
            <p className="flex items-start gap-1.5">
              <ScanLine size={13} className="mt-0.5 shrink-0" aria-hidden="true" />
              Scan to open the event.
            </p>
            <p className="break-words">
              The code opens the public conference site at the address above; every event shares that same page.
            </p>
          </div>
        </div>
      </div>
    </section>
  )
}
