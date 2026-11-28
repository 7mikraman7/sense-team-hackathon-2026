import { useEffect, useState } from 'react'
import { QrCode, ScanLine, TriangleAlert } from 'lucide-react'
import QRCode from 'qrcode'
import { PUBLIC_EVENT_URL, PUBLIC_EVENT_URL_ERROR } from '../../services/publicUrl.js'
import { qrOptions } from '../../services/qr.js'
import styles from './display.module.css'

/** Рендер удвічі більший за відображення, щоб код лишався чітким на проєкторі. */
const RENDER_WIDTH = 512
const DISPLAY_WIDTH = 168

/**
 * QR-код публічного сайту для екрана. Генерується локально в браузері —
 * жодних зовнішніх сервісів, тож код працює навіть у закритій мережі заходу.
 */
export default function DisplayQr() {
  const [state, setState] = useState(() =>
    PUBLIC_EVENT_URL
      ? { status: 'loading', dataUrl: null, message: null }
      : { status: 'error', dataUrl: null, message: PUBLIC_EVENT_URL_ERROR },
  )

  useEffect(() => {
    if (!PUBLIC_EVENT_URL) return undefined

    let active = true

    QRCode.toDataURL(PUBLIC_EVENT_URL, qrOptions(RENDER_WIDTH))
      .then((dataUrl) => {
        if (active) setState({ status: 'ready', dataUrl, message: null })
      })
      .catch(() => {
        if (!active) return
        setState({
          status: 'error',
          dataUrl: null,
          message: 'The QR code could not be generated.',
        })
      })

    return () => {
      active = false
    }
  }, [])

  return (
    <aside className={styles.qrPanel} aria-labelledby="display-qr-heading">
      <div className={styles.qrFrame}>
        {state.status === 'ready' ? (
          <img
            className={styles.qrImage}
            src={state.dataUrl}
            width={DISPLAY_WIDTH}
            height={DISPLAY_WIDTH}
            alt={`QR code that opens the public event site at ${PUBLIC_EVENT_URL}`}
          />
        ) : state.status === 'loading' ? (
          <span className={styles.qrPlaceholder}>
            <QrCode size={28} aria-hidden="true" />
            <span>Generating QR code…</span>
          </span>
        ) : (
          <span className={styles.qrPlaceholder}>
            <TriangleAlert size={24} aria-hidden="true" />
            <span>{state.message}</span>
          </span>
        )}
      </div>

      <div className={styles.qrCopy}>
        <h2 id="display-qr-heading" className={styles.qrTitle}>
          Scan to open the event
        </h2>
        <p className={styles.qrHint}>
          <ScanLine size={12} aria-hidden="true" />
          <span>Point your phone camera at the code.</span>
        </p>
        {PUBLIC_EVENT_URL ? (
          <p className={styles.qrHint}>{PUBLIC_EVENT_URL.replace(/^https?:\/\//, '')}</p>
        ) : null}
      </div>
    </aside>
  )
}
