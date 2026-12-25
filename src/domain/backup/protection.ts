import type { FolderProblem } from '@/db/types'
import type { DeviceBackupMode } from './deviceCopies'

/*
 * Is the data safe outside this browser (DECISIONS #177)? One answer for the ribbon under the share ribbon, the verdict
 * at the top of *Your data* and the line in Settings — three places, one rule. Pure.
 */

/** A copy outside the browser younger than this hides the ribbon, wherever the copy came from. */
export const FRESH_COPY_MS = 7 * 86_400_000
/** Copies that stopped are named only once the last good one is older than this: a lapsed permission is common. */
export const STOPPED_AFTER_MS = 86_400_000

/**
 * `nothing` — nothing to protect yet; `auto` — copies outside the browser make themselves (a working folder, the weekly
 * downloads, the Drive copy); `fresh` — a recent copy, or nothing changed since the last one; `setup` — this browser
 * could save copies by itself and they are off; `manual` — it saves only from a tap (iPhone, iPad) and one is due;
 * `inApp` — a browser inside another app, which keeps data briefly: the way out is a real browser; `stopped` — the
 * copies were switched on and stopped, with something unsaved.
 */
export type Protection = 'nothing' | 'auto' | 'fresh' | 'setup' | 'manual' | 'inApp' | 'stopped'

export interface ProtectionInput {
  now: number
  mode: DeviceBackupMode
  /** A browser built into another app (Instagram, Facebook…). */
  inApp: boolean
  /** Anything said, written or set aside, ever. */
  hasData: boolean
  /** Anything new since the last copy outside the browser. */
  changed: boolean
  /** The last copy that left the browser: a saved file, a folder copy, a download (`meta.lastBackupAt`). */
  lastBackupAt?: number
  /** The switched-on copies on this device (DECISIONS #174). */
  device?: { problem?: FolderProblem; lastBackupAt?: number }
  /** The Drive copy is switched on (DECISIONS #172). */
  cloud?: boolean
}

export function protection({ now, mode, inApp, hasData, changed, lastBackupAt, device, cloud }: ProtectionInput): Protection {
  if (!hasData) return 'nothing'
  if (cloud) return 'auto'
  const within = (at: number | undefined, ms: number) => at !== undefined && now - at < ms
  if (device) {
    // Permission lapses between visits where the app is not installed: only unsaved work, a day on, is worth a word.
    const lastGood = device.lastBackupAt ?? lastBackupAt
    return device.problem && changed && !within(lastGood, STOPPED_AFTER_MS) ? 'stopped' : 'auto'
  }
  if (!changed || within(lastBackupAt, FRESH_COPY_MS)) return 'fresh'
  if (inApp) return 'inApp'
  return mode === 'manual' ? 'manual' : 'setup'
}

/** Whether the ribbon under the share ribbon is shown. */
export const needsProtection = (state: Protection | null | undefined): state is 'setup' | 'manual' | 'inApp' | 'stopped' =>
  state === 'setup' || state === 'manual' || state === 'inApp' || state === 'stopped'
