import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Check, Copy, Download, LoaderCircle, ScanLine, Share2, TriangleAlert, X } from 'lucide-react'
import QRCode from 'qrcode'
import { useLanguage } from '../../i18n/language.js'
import { formatDateRange } from '../../services/datetime.js'
import { PUBLIC_EVENT_URL, PUBLIC_EVENT_URL_ERROR } from '../../services/publicUrl.js'
import { qrOptions } from '../../services/qr.js'
import { getSharingCopy, interpolate } from './sharingCopy.js'
import {
  buildQrFileName,
  buildSharePayload,
  canUseNativeShare,
  downloadDataUrl,
  isShareCanceled,
} from './sharing.js'
import styles from './sharing.module.css'

/** Смуга фокусу всередині вікна — та сама, що в деталях сесії. */
const FOCUSABLE =
  'a[href], button:not([disabled]), input, select, textarea, [tabindex]:not([tabindex="-1"])'

/** Прев'ю приблизно 200–240 px видимої площі, рендер удвічі більший — для чіткості. */
const PREVIEW_RENDER_WIDTH = 480
/** Експорт: 1024 × 1024 px, як вимагає завдання. */
const EXPORT_RENDER_WIDTH = 1024

const FEEDBACK_TIMEOUT_MS = 6000

/**
 * Вікно «Поділитися конференцією».
 *
 * QR-код і копійована адреса беруться з того самого PUBLIC_EVENT_URL, що й у
 * адмінці та на /display, тож усі три місця ведуть на одну сторінку.
 */
export default function ShareEventDialog({ event, eventDateLabel, onClose }) {
  const { language } = useLanguage() ?? {}
  const copy = useMemo(() => getSharingCopy(language), [language])

  const dialogRef = useRef(null)
  const closeRef = useRef(null)

  const [qrKey, setQrKey] = useState(0)
  const [qr, setQr] = useState(() =>
    PUBLIC_EVENT_URL
      ? { status: 'loading', dataUrl: null }
      : { status: 'error', dataUrl: null },
  )
  const [feedback, setFeedback] = useState(null)
  const [isDownloading, setIsDownloading] = useState(false)

  const eventName = event?.name?.trim() || 'TECH FORWARD'
  const dateLabel =
    eventDateLabel || formatDateRange(event?.start_date, event?.end_date, event?.timezone)

  /* ── QR-код ───────────────────────────────────────────────────────── */

  useEffect(() => {
    if (!PUBLIC_EVENT_URL) return undefined

    let active = true

    QRCode.toDataURL(PUBLIC_EVENT_URL, qrOptions(PREVIEW_RENDER_WIDTH))
      .then((dataUrl) => {
        if (active) setQr({ status: 'ready', dataUrl })
      })
      .catch(() => {
        if (active) setQr({ status: 'error', dataUrl: null })
      })

    return () => {
      active = false
    }
  }, [qrKey])

  /* ── Фокус, Escape, блокування скролу ─────────────────────────────── */

  useEffect(() => {
    closeRef.current?.focus()

    const { overflow, paddingRight } = document.body.style
    // Компенсуємо зниклий скролбар, щоб сторінка не «стрибала» під вікном.
    const scrollbar = window.innerWidth - document.documentElement.clientWidth
    document.body.style.overflow = 'hidden'
    if (scrollbar > 0) document.body.style.paddingRight = `${scrollbar}px`

    return () => {
      document.body.style.overflow = overflow
      document.body.style.paddingRight = paddingRight
      // Повернення фокуса на кнопку «Поділитися» робить її власник (onClose).
    }
  }, [])

  const handleKeyDown = useCallback(
    (event) => {
      if (event.key === 'Escape') {
        event.stopPropagation()
        onClose()
        return
      }
      if (event.key !== 'Tab' || !dialogRef.current) return

      // Фільтруємо за реальною «схованістю», а не за offsetParent: у jsdom
      // він завжди null, а в браузері буває null у контейнерах із transform.
      const nodes = Array.from(dialogRef.current.querySelectorAll(FOCUSABLE)).filter(
        (node) =>
          !node.hasAttribute('hidden') &&
          node.getAttribute('aria-hidden') !== 'true' &&
          getComputedStyle(node).display !== 'none',
      )
      if (!nodes.length) return

      const first = nodes[0]
      const last = nodes[nodes.length - 1]
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault()
        first.focus()
      }
    },
    [onClose],
  )

  /* ── Автозникнення підказки про успіх/помилку ─────────────────────── */

  useEffect(() => {
    if (!feedback) return undefined
    const timeoutId = window.setTimeout(() => setFeedback(null), FEEDBACK_TIMEOUT_MS)
    return () => window.clearTimeout(timeoutId)
  }, [feedback])

  /* ── Дії ──────────────────────────────────────────────────────────── */

  const handleCopy = useCallback(async () => {
    if (!PUBLIC_EVENT_URL) return
    setFeedback(null)

    try {
      const clipboard = typeof navigator === 'undefined' ? null : navigator.clipboard
      if (!clipboard || typeof clipboard.writeText !== 'function') {
        throw new Error('Clipboard API unavailable')
      }
      await clipboard.writeText(PUBLIC_EVENT_URL)
      setFeedback({ tone: 'success', message: copy.copied })
    } catch {
      // Адреса лишається виділюваною вручну — тому це не глухий кут.
      setFeedback({ tone: 'error', message: copy.copyFailed })
    }
  }, [copy])

  const handleDownload = useCallback(async () => {
    if (!PUBLIC_EVENT_URL) return
    setFeedback(null)
    setIsDownloading(true)

    try {
      const dataUrl = await QRCode.toDataURL(PUBLIC_EVENT_URL, qrOptions(EXPORT_RENDER_WIDTH))
      downloadDataUrl(dataUrl, buildQrFileName(eventName))
      setFeedback({ tone: 'success', message: copy.downloaded })
    } catch {
      setFeedback({ tone: 'error', message: copy.downloadFailed })
    } finally {
      setIsDownloading(false)
    }
  }, [copy, eventName])

  const handleNativeShare = useCallback(async () => {
    if (!PUBLIC_EVENT_URL) return
    setFeedback(null)

    try {
      await navigator.share(
        buildSharePayload({
          title: eventName,
          text: interpolate(copy.shareInvite, { name: eventName }),
          url: PUBLIC_EVENT_URL,
        }),
      )
    } catch (error) {
      // Скасування користувачем — не помилка, підказку не показуємо.
      if (isShareCanceled(error)) return
      setFeedback({ tone: 'error', message: copy.nativeShareFailed })
    }
  }, [copy, eventName])

  const retryQr = useCallback(() => {
    setQr({ status: 'loading', dataUrl: null })
    setQrKey((key) => key + 1)
  }, [])

  /* ── Розмітка ─────────────────────────────────────────────────────── */

  const nativeShare = canUseNativeShare()
  const feedbackClass =
    feedback?.tone === 'success'
      ? styles.feedbackSuccess
      : feedback?.tone === 'error'
        ? styles.feedbackError
        : styles.feedbackMuted

  return (
    <div
      className={styles.backdrop}
      onMouseDown={(pointerEvent) => {
        // Закриття кліком по фону — лише якщо натиснули саме на нього.
        if (pointerEvent.target === pointerEvent.currentTarget) onClose()
      }}
    >
      <div
        ref={dialogRef}
        className={styles.dialog}
        role="dialog"
        aria-modal="true"
        aria-labelledby="share-event-title"
        aria-describedby="share-event-description"
        onKeyDown={handleKeyDown}
      >
        <button
          ref={closeRef}
          type="button"
          className={styles.close}
          onClick={onClose}
          aria-label={copy.close}
        >
          <X size={18} aria-hidden="true" />
        </button>

        <span className={styles.eyebrow}>
          <Share2 size={13} aria-hidden="true" /> {copy.shareEvent}
        </span>

        <h2 id="share-event-title" className={styles.title}>
          {copy.title}
        </h2>
        <p id="share-event-description" className={styles.description}>
          {copy.description}
        </p>

        <p className={styles.eventName}>{eventName}</p>
        {dateLabel ? (
          <p className={styles.eventDate}>
            <span>{copy.whenLabel}:</span> {dateLabel}
          </p>
        ) : null}

        {PUBLIC_EVENT_URL ? (
          <>
            <div className={styles.qrRow}>
              <div className={styles.qrFrame}>
                {qr.status === 'ready' ? (
                  <img
                    className={styles.qrImage}
                    src={qr.dataUrl}
                    width={156}
                    height={156}
                    alt={interpolate(copy.qrAlt, { url: PUBLIC_EVENT_URL })}
                  />
                ) : qr.status === 'loading' ? (
                  <span className={styles.qrPlaceholder} role="status">
                    <LoaderCircle size={22} aria-hidden="true" />
                    {copy.loading}
                  </span>
                ) : (
                  <span className={styles.qrPlaceholder}>
                    <TriangleAlert size={22} aria-hidden="true" />
                    {copy.qrFailed}
                  </span>
                )}
              </div>

              <div className={styles.qrSide}>
                <p className={styles.urlLabel}>{copy.urlLabel}</p>
                {/* readOnly, щоб адресу можна було виділити й скопіювати вручну. */}
                <input
                  className={styles.url}
                  type="text"
                  readOnly
                  value={PUBLIC_EVENT_URL}
                  aria-label={copy.urlLabel}
                  onFocus={(focusEvent) => focusEvent.target.select()}
                />
                <p className={styles.scanHint}>
                  <ScanLine size={13} aria-hidden="true" />
                  {copy.scanHint}
                </p>
              </div>
            </div>

            <div className={styles.actions}>
              <button
                type="button"
                className={`${styles.button} ${styles.primary}`}
                onClick={handleCopy}
              >
                {feedback?.tone === 'success' ? (
                  <Check size={15} aria-hidden="true" />
                ) : (
                  <Copy size={15} aria-hidden="true" />
                )}
                {copy.copy}
              </button>

              <button
                type="button"
                className={styles.button}
                onClick={handleDownload}
                disabled={isDownloading}
              >
                {isDownloading ? (
                  <LoaderCircle size={15} className={styles.spin} aria-hidden="true" />
                ) : (
                  <Download size={15} aria-hidden="true" />
                )}
                {isDownloading ? copy.downloading : copy.download}
              </button>

              {nativeShare ? (
                <button type="button" className={styles.button} onClick={handleNativeShare}>
                  <Share2 size={15} aria-hidden="true" />
                  {copy.nativeShare}
                </button>
              ) : null}
            </div>

            {qr.status === 'error' ? (
              <button type="button" className={styles.button} onClick={retryQr}>
                <LoaderCircle size={15} aria-hidden="true" />
                {copy.retry}
              </button>
            ) : null}

            <p className={`${styles.feedback} ${feedbackClass}`} aria-live="polite">
              {feedback?.message ?? ''}
            </p>
          </>
        ) : (
          <p className={styles.feedback} role="alert">
            <TriangleAlert size={14} aria-hidden="true" /> {PUBLIC_EVENT_URL_ERROR}{' '}
            {copy.sharingUnavailable}
          </p>
        )}
      </div>
    </div>
  )
}
