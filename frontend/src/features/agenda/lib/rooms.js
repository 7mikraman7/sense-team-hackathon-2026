/** Детермінований колір-акцент для залу (палітра головної сторінки). */
const ACCENTS = ['#e20074', '#5b2ea6', '#0b7d6e', '#b35c00', '#1f5fa8', '#8a1c3f']

export function roomAccent(roomId, rooms) {
  const index = rooms.findIndex((room) => room.id === roomId)
  const slot = index >= 0 ? index : Math.abs(Number(roomId) || 0)
  return ACCENTS[slot % ACCENTS.length]
}

/** Ініціали для аватара спікера. */
export function initials(name) {
  if (!name) return ''
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join('')
}
