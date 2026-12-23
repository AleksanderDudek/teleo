import { deviceBackupMode, type DeviceBackupMode } from '@/domain/backup/deviceCopies'
import { inAppBrowser, isIosDevice } from '@/domain/install/platform'
import { canPickFolder } from './backupFolder'

/** How this browser can save copies outside itself (DECISIONS #174). */
export function currentDeviceMode(): DeviceBackupMode {
  const { userAgent, maxTouchPoints = 0 } = navigator
  return deviceBackupMode({ picker: canPickFolder(), ios: isIosDevice(userAgent, maxTouchPoints), inApp: inAppBrowser(userAgent) !== undefined })
}
