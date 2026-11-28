import { CalendarDays, Sparkles, X } from 'lucide-react'

const STATUS_DOT = 'after:absolute after:right-3 after:top-1/2 after:size-1.5 after:-translate-y-1/2 after:rounded-full after:bg-amber-300/80'

export default function AdminSidebar({
  sections,
  activeSectionId,
  onNavigate,
  event,
  eventDateLabel,
  open = false,
  isDrawerHidden = false,
  onClose,
}) {
  const workspaceSections = sections.filter((section) => section.id !== 'logout')
  const accountSections = sections.filter((section) => section.id === 'logout')

  function renderSection(section, variant) {
    const Icon = section.icon
    const isActive = section.id === activeSectionId
    const isAccount = variant === 'account'

    if (isAccount) {
      return (
        <li key={section.id}>
          <button
            type="button"
            onClick={() => onNavigate(section.id)}
            className="group flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm font-medium text-white/65 transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E20074]"
          >
            <Icon size={18} aria-hidden="true" className="text-white/45 group-hover:text-white/80" />
            <span className="flex-1 truncate">{section.label}</span>
          </button>
        </li>
      )
    }

    return (
      <li key={section.id}>
        <button
          type="button"
          onClick={() => onNavigate(section.id)}
          aria-current={isActive ? 'page' : undefined}
          className={[
            'group relative flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm font-medium transition-colors',
            isActive
              ? 'bg-[#E20074] text-white shadow-lg shadow-[#E20074]/25'
              : 'text-white/65 hover:bg-white/10 hover:text-white',
            !isActive && section.status !== 'ready' ? STATUS_DOT : '',
          ].join(' ')}
        >
          <Icon
            size={18}
            aria-hidden="true"
            className={isActive ? 'text-white' : 'text-white/45 group-hover:text-white/80'}
          />
          <span className="flex-1 truncate">{section.label}</span>
          {!isActive && section.status !== 'ready' ? <span className="sr-only">(coming soon)</span> : null}
          {isActive && section.status !== 'ready' ? (
            <span className="rounded-md bg-white/20 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide">
              Soon
            </span>
          ) : null}
        </button>
      </li>
    )
  }

  return (
    <>
      <div
        aria-hidden="true"
        onClick={onClose}
        className={[
          'fixed inset-0 z-30 bg-[#16131F]/50 backdrop-blur-sm transition-opacity duration-300 lg:hidden',
          open ? 'opacity-100' : 'pointer-events-none opacity-0',
        ].join(' ')}
      />

      <aside
        id="admin-sidebar"
        aria-label="Admin navigation"
        inert={isDrawerHidden || undefined}
        aria-hidden={isDrawerHidden || undefined}
        className={[
          'fixed inset-y-0 left-0 z-40 flex w-72 max-w-[85vw] flex-col bg-[#16131F] text-white shadow-2xl shadow-[#16131F]/20 transition-transform duration-300 ease-out',
          'lg:sticky lg:top-0 lg:z-auto lg:h-screen lg:w-72 lg:max-w-none lg:translate-x-0 lg:shadow-none',
          open ? 'translate-x-0' : '-translate-x-full',
        ].join(' ')}
      >
        <div className="flex items-center justify-between gap-3 px-5 pb-5 pt-6">
          <div className="flex min-w-0 items-center gap-3">
            <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-[#E20074] shadow-lg shadow-[#E20074]/30">
              <Sparkles size={20} aria-hidden="true" />
            </span>
            <span className="min-w-0">
              <span className="block truncate text-sm font-semibold tracking-tight">SenseEvent</span>
              <span className="block text-xs text-white/45">Admin console</span>
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close navigation"
            className="grid size-9 shrink-0 place-items-center rounded-lg text-white/60 transition-colors hover:bg-white/10 hover:text-white lg:hidden"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        <div className="mx-4 mb-5 rounded-2xl border border-white/10 bg-white/5 px-3.5 py-3">
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-white/35">Current event</p>
          <p className="mt-1.5 truncate text-sm font-semibold">{event.name}</p>
          <p className="mt-1 flex items-center gap-1.5 text-xs text-white/50">
            <CalendarDays size={13} aria-hidden="true" />
            <span className="truncate">{eventDateLabel}</span>
          </p>
        </div>

        <nav aria-label="Sections" className="flex-1 overflow-y-auto px-3 pb-4">
          <p className="px-3 pb-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-white/30">Workspace</p>
          <ul className="space-y-1">{workspaceSections.map((section) => renderSection(section, 'workspace'))}</ul>
        </nav>

        <div className="border-t border-white/10 p-3">
          <p className="px-3 pb-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-white/30">Account</p>
          <ul>{accountSections.map((section) => renderSection(section, 'account'))}</ul>
          <p className="px-3 pt-3 text-[11px] leading-relaxed text-white/30">
            Signed in for this browser tab · session ends on logout
          </p>
        </div>
      </aside>
    </>
  )
}
