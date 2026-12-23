import { useEffect } from 'react'
import { useLocation } from 'react-router'
import { autoCopyInBrowser } from '@/services/browserCopies'
import { autoBackUpToDevice } from '@/services/deviceBackup'

/** The screen shows itself first; reading everything takes a moment on a phone. */
const DELAY_MS = 2500

/** Copies that make themselves (DECISIONS #173–#174): a while after a screen opens, never in the player. */
export function DeviceBackupEffects() {
  const { pathname } = useLocation()
  const playing = /^\/play\/[^/]+$/.test(pathname)
  useEffect(() => {
    if (playing) return
    const timer = window.setTimeout(() => {
      // While the library is still being written there is nothing new to keep, and the phone is busy.
      if (document.documentElement.dataset.library !== 'ready') return
      void (async () => {
        await autoCopyInBrowser().catch((error: unknown) => console.warn('[teleo] copy in the browser not made', error))
        await autoBackUpToDevice().catch((error: unknown) => console.warn('[teleo] copy on the device not made', error))
      })()
    }, DELAY_MS)
    return () => window.clearTimeout(timer)
  }, [pathname, playing])
  return null
}
