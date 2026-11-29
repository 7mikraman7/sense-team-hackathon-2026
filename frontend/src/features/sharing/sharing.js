/**
 * Чисті помічники для публічного вікна «Поділитися».
 *
 * Винесені окремо, щоб їх можна було перевірити без рендера React: ім'я файлу
 * для PNG і payload для Web Share не мають залежати від DOM.
 */

/** Максимальна довжина основи імені файлу — щоб система не обрізала розширення. */
const FILENAME_LIMIT = 60

/**
 * `TECH FORWARD` -> `tech-forward-qr.png`.
 *
 * Лишаємо тільки `[a-z0-9-]`, тож у імені не може бути ані шляхів (`../`),
 * ані лапок, ані керівних символів.
 */
export function buildQrFileName(eventName) {
  const base = String(eventName ?? '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+/, '')
    .slice(0, FILENAME_LIMIT)
    .replace(/-+$/, '')

  return `${base || 'senseevent'}-qr.png`
}

/** Чи можна показати кнопку нативного «Поділитися». */
export function canUseNativeShare(scope = globalThis) {
  const nav = scope?.navigator
  return typeof nav?.share === 'function'
}

/**
 * Дані для `navigator.share`.
 * Сама адреса завжди дорівнює тій, що в QR-коді.
 */
export function buildSharePayload({ title, text, url }) {
  return { title, text, url }
}

/** Скасування користувачем — не помилка, а звичайна дія. */
export function isShareCanceled(error) {
  return error?.name === 'AbortError'
}

/**
 * Завантажує готовий data-URL як файл.
 * Виділено в помічник, щоб тест міг перевірити `download` і тип вмісту.
 */
export function downloadDataUrl(dataUrl, fileName, doc = document) {
  const link = doc.createElement('a')
  link.href = dataUrl
  link.download = fileName
  link.rel = 'noopener'
  doc.body.append(link)
  link.click()
  link.remove()
}
