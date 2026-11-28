/**
 * Спільні параметри генерації QR-кодів (адмінка та екран /display).
 *
 * Стандартна «тиха зона» у 4 модулі й рівень корекції M встановлені навмисно:
 * саме вони дають змогу сканувати код із екрана й з друкованого бейджа.
 * Кольори — чисто чорний на чисто білому, без логотипів і декору.
 */

/** Мінімальна «тиха зона» навколо символу — 4 модулі за стандартом. */
export const QR_MARGIN = 4

/** Рівень корекції помилок; M і вище зберігає читабельність на екрані. */
export const QR_ERROR_CORRECTION = 'M'

export const QR_COLORS = { dark: '#000000', light: '#FFFFFF' }

/**
 * @param {number} width сторона зображення в пікселях
 * @returns {import('qrcode').QRCodeToDataURLOptions}
 */
export function qrOptions(width) {
  return {
    width,
    margin: QR_MARGIN,
    errorCorrectionLevel: QR_ERROR_CORRECTION,
    color: QR_COLORS,
  }
}
