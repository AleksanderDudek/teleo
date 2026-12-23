import { useEffect } from 'react'
import { useLocation } from 'react-router'
import { cloudAvailable } from '@/config/google'
import { autoBackUpToCloud } from '@/services/cloudBackup'

/** While signed in to Drive, a copy follows the practice by itself (DECISIONS #172) — between screens, never in the player. */
export function CloudBackupEffects() {
  const { pathname } = useLocation()
  const playing = /^\/play\/[^/]+$/.test(pathname)
  useEffect(() => {
    if (!cloudAvailable || playing) return
    autoBackUpToCloud().catch((error: unknown) => console.warn('[teleo] cloud copy not written; Today offers it', error))
  }, [pathname, playing])
  return null
}
