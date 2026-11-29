/**
 * Знак Tech Forward: рожевий квадрат із подвійним шевроном «вперед».
 * Той самий малюнок, що й у public/favicon.svg.
 */
export default function BrandMark({ size = 28, className }) {
  return (
    <svg className={className} width={size} height={size} viewBox="0 0 32 32" aria-hidden="true" focusable="false">
      <rect width="32" height="32" rx="8" fill="#e20074" />
      <path d="M9.5 9.5 16 16l-6.5 6.5M16.5 9.5 23 16l-6.5 6.5" fill="none" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}
