import { ExternalLink, MonitorPlay } from 'lucide-react'

const CARD = 'rounded-2xl border border-slate-200/80 bg-white shadow-sm shadow-slate-200/50'
const BUTTON =
  'inline-flex min-h-10 items-center justify-center gap-2 rounded-xl bg-[#E20074] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#C40064] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E20074]'

/** Лише додатні цілі id: у публічний URL не потрапляє нічого, крім номера заходу. */
function toPublicEventParam(eventId) {
  const id = Number(eventId)
  return Number.isSafeInteger(id) && id > 0 ? String(id) : null
}

/**
 * Посилання на публічний екран `/display` для телевізора чи проєктора.
 *
 * Відкривається в новій вкладці й не передає жодних даних авторизації: токен
 * адмінки лежить у sessionStorage, а в адресу потрапляє максимум `?event=<id>`.
 */
export default function OpenLiveDisplay({ event, selectedEventId }) {
  const requestedId = toPublicEventParam(selectedEventId ?? event?.id)
  const href = requestedId ? `/display?event=${requestedId}` : '/display'
  const eventName = event?.name?.trim() || null

  return (
    <section className={`${CARD} min-w-0 p-6`} aria-labelledby="live-display-heading">
      <div className="flex min-w-0 flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 items-start gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-[#E20074]/10 text-[#E20074]">
            <MonitorPlay size={18} aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#E20074]">
              Live event display
            </p>
            <h3
              id="live-display-heading"
              className="mt-1 text-base font-semibold tracking-tight text-slate-900"
            >
              Show the programme on a big screen.
            </h3>
            <p className="mt-1 max-w-xl text-sm leading-relaxed text-slate-500">
              Room-by-room sessions, a live clock in the event timezone, the latest announcement and a
              QR code for attendees. Refreshes automatically, no sign-in required.
            </p>
            <p className="mt-2 text-xs break-words text-slate-400">
              {eventName
                ? `Opens the public display for ${eventName}.`
                : 'Opens the public display for the default event.'}
            </p>
          </div>
        </div>

        <a
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          className={`${BUTTON} w-full shrink-0 sm:w-auto`}
        >
          <MonitorPlay size={15} aria-hidden="true" />
          Open Live Display
          <ExternalLink size={13} aria-hidden="true" />
          <span className="sr-only">(opens in a new tab)</span>
        </a>
      </div>
    </section>
  )
}
