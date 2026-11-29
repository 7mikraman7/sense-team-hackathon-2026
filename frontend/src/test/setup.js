import '@testing-library/jest-dom/vitest'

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
