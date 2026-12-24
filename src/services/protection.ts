import { cloudAvailable } from '@/config/google'
import type { DeviceBackupRow } from '@/db/types'
import { protection, type Protection } from '@/domain/backup/protection'
import { inAppBrowser } from '@/domain/install/platform'
import { currentDeviceMode } from '@/lib/deviceMode'
import { changedSince, hasOwnData } from './backup'
import { readCloudBackup } from './cloudBackup'
import { readDeviceBackup } from './deviceBackup'
import { readSettings } from './settings'

export interface ProtectionReading {
  state: Protection
  /** The switched-on copies on this device, for the words that say where they go. */
  device?: DeviceBackupRow
  lastBackupAt?: number
}

/**
 * Reads what `protection` needs (DECISIONS #177). Dexie reads only, so `useLiveQuery` can follow it; the mode and the
 * browser come from the user agent.
 */
export async function readProtection(now = Date.now()): Promise<ProtectionReading> {
  const [{ meta }, device, cloud] = await Promise.all([readSettings(), readDeviceBackup(), cloudAvailable ? readCloudBackup() : undefined])
  const lastBackupAt = Math.max(meta.lastBackupAt ?? 0, device?.lastBackupAt ?? 0) || undefined
  const hasData = await hasOwnData()
  // Since the last copy; with none yet, everything of the user's own is new (the seeded library is not theirs).
  const changed = hasData && (lastBackupAt === undefined || (await changedSince(lastBackupAt)))
  const state = protection({
    now,
    mode: currentDeviceMode(),
    inApp: inAppBrowser(navigator.userAgent) !== undefined,
    hasData,
    changed,
    lastBackupAt,
    device: device ? { problem: device.problem, lastBackupAt: device.lastBackupAt } : undefined,
    cloud: !!cloud,
  })
  return { state, device, lastBackupAt }
}
