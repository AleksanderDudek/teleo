import { useEffect, useState } from 'react'
import { useLocation } from 'react-router'
import { readProtection, type ProtectionReading } from '@/services/protection'

const CHANGED = 'teleo:protection-changed'

/** Tells the ribbon to look again now: the user just protected the data (or changed how). */
export const protectionChanged = () => window.dispatchEvent(new Event(CHANGED))

/**
 * The ribbon's reading, taken when a screen opens and when the user changes the copies — never in the middle of a
 * screen (DECISIONS #177): the automatic copy that runs a moment after a screen opens may record a problem, and a band
 * appearing then would push the page down under a thumb aimed at *Start*. A change shows on the next screen.
 */
export function useLatchedProtection(): ProtectionReading | null {
  const { pathname } = useLocation()
  const [reading, setReading] = useState<ProtectionReading | null>(null)
  const [asked, setAsked] = useState(0)
  useEffect(() => {
    const again = () => setAsked((n) => n + 1)
    window.addEventListener(CHANGED, again)
    return () => window.removeEventListener(CHANGED, again)
  }, [])
  useEffect(() => {
    let current = true
    readProtection().then(
      (next) => current && setReading(next),
      (error: unknown) => console.warn('[teleo] protection unread', error),
    )
    return () => {
      current = false
    }
  }, [pathname, asked])
  return reading
}
