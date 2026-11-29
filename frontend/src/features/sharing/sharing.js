const FILENAME_LIMIT = 60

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

export function canUseNativeShare(scope = globalThis) {
  const nav = scope?.navigator
  return typeof nav?.share === 'function'
}

export function buildSharePayload({ title, text, url }) {
  return { title, text, url }
}

export function isShareCanceled(error) {
  return error?.name === 'AbortError'
}

export function downloadDataUrl(dataUrl, fileName, doc = document) {
  const link = doc.createElement('a')
  link.href = dataUrl
  link.download = fileName
  link.rel = 'noopener'
  doc.body.append(link)
  link.click()
  link.remove()
}
