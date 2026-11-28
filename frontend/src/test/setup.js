// Підключає matchers на кшталт toBeInTheDocument() до expect у vitest.
import '@testing-library/jest-dom/vitest'

/*
 * jsdom у цьому проєкті відкриває opaque origin, тому window.localStorage
 * недоступний (Node: "localStorage is not available because --localstorage-file
 * was not provided"). Підставляємо простий у пам'яті, щоб тести тем і мови
 * могли читати та писати сховище так само, як це робить браузер.
 */
function installMemoryStorage() {
  const store = new Map()
  const storage = {
    getItem: key => (store.has(String(key)) ? store.get(String(key)) : null),
    setItem: (key, value) => { store.set(String(key), String(value)) },
    removeItem: key => { store.delete(String(key)) },
    clear: () => { store.clear() },
    key: index => [...store.keys()][index] ?? null,
    get length() { return store.size },
  }
  Object.defineProperty(window, 'localStorage', {
    configurable: true,
    writable: true,
    value: storage,
  })
}

if (typeof window !== 'undefined' && !window.localStorage) {
  installMemoryStorage()
}
