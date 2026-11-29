export const QR_MARGIN = 4

export const QR_ERROR_CORRECTION = 'M'

export const QR_COLORS = { dark: '#000000', light: '#FFFFFF' }

export function qrOptions(width) {
  return {
    width,
    margin: QR_MARGIN,
    errorCorrectionLevel: QR_ERROR_CORRECTION,
    color: QR_COLORS,
  }
}
