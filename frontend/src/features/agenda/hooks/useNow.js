import { useEffect, useState } from 'react'

const TICK_MS = 30000

export function useNow(intervalMs = TICK_MS) {
  const [now, setNow] = useState(() => new Date())

  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), intervalMs)
    return () => clearInterval(id)
  }, [intervalMs])

  return now
}

export default useNow
