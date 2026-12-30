import { useEffect, useState } from 'react'

/**
 * Returns current epoch milliseconds, updating on a calm interval so
 * ongoing "Duration of Stay" values stay fresh without extra noise.
 */
export function useNow(intervalMs = 30000) {
  const [nowMs, setNowMs] = useState(() => Date.now())

  useEffect(() => {
    const timer = window.setInterval(() => {
      setNowMs(Date.now())
    }, intervalMs)
    return () => window.clearInterval(timer)
  }, [intervalMs])

  return nowMs
}
