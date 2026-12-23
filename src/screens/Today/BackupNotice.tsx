import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button, ButtonLink } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { cloudAvailable } from '@/config/google'
import { backupNotice } from '@/domain/backup/notice'
import { useDrive } from '@/screens/Data/useDrive'
import { useFolder } from '@/screens/Data/useFolder'
import { currentDeviceMode } from '@/lib/deviceMode'
import { changedSince, storageStatus } from '@/services/backup'
import { backUpToDevice, readDeviceBackup, snoozeDeviceBackup } from '@/services/deviceBackup'
import { backUpToCloud, readCloudBackup, snoozeCloudBackup } from '@/services/cloudBackup'
import { updateMeta } from '@/services/settings'
import { useSettingsStore } from '@/stores/settings'
import { toast } from '@/stores/ui'
import { QuickBackup } from './QuickBackup'

/**
 * Today's word about the data (DECISIONS #171–#174): the cloud copy in one tap, copies on the device that stopped, an
 * unprotected browser, or time for a backup.
 */
export function BackupNotice({ now, hasActivity }: { now: number; hasActivity: boolean }) {
  const { t } = useTranslation()
  const meta = useSettingsStore((s) => s.meta)
  const [persisted, setPersisted] = useState<boolean>()
  useEffect(() => {
    void storageStatus().then((status) => setPersisted(status.persisted))
  }, [])
  const cloud = useLiveQuery(async () => {
    const row = cloudAvailable ? await readCloudBackup() : undefined
    return row ? { row, changed: await changedSince(row.lastBackupAt) } : null
  })
  const device = useLiveQuery(async () => {
    const row = await readDeviceBackup()
    return row ? { row, changed: await changedSince(row.lastBackupAt) } : null
  })
  const [mode] = useState(currentDeviceMode)
  const notice =
    cloud === undefined || device === undefined
      ? null
      : backupNotice({
          now,
          hasActivity,
          installedAt: meta.installedAt,
          lastBackupAt: meta.lastBackupAt,
          snoozedAt: meta.backupReminderSnoozedAt,
          persisted,
          cloud: cloud ? { lastBackupAt: cloud.row.lastBackupAt, snoozedAt: cloud.row.snoozedAt, changed: cloud.changed } : undefined,
          device: device ? { problem: !!device.row.problem, snoozedAt: device.row.snoozedAt, changed: device.changed } : undefined,
        })
  const drive = useDrive(notice === 'cloud')
  const folder = useFolder()
  if (!notice) return null

  const save = async () => {
    if (await drive.run(() => backUpToCloud(), cloud?.row.email)) toast({ kind: 'success', title: t('data.saved') })
  }
  const saveToFolder = async () => {
    if (await folder.run(() => backUpToDevice())) toast({ kind: 'success', title: t('data.saved') })
  }
  const later = () =>
    notice === 'cloud' ? snoozeCloudBackup() : notice === 'folder' ? snoozeDeviceBackup() : updateMeta({ backupReminderSnoozedAt: Date.now() })
  // Where copies can make themselves, that is the thing to offer; elsewhere the backup itself, in one tap.
  const body =
    notice === 'cloud'
      ? 'today.backup.cloud.body'
      : notice === 'folder'
        ? (`data.auto.errors.${device?.row.problem ?? 'failed'}` as const)
        : (`today.backup.${notice}.${mode === 'manual' ? 'manual' : 'auto'}` as const)

  return (
    <Card className="mt-6 border-gold/50">
      <p className="font-serif text-xl font-semibold">{t(`today.backup.${notice}.title`)}</p>
      <p className="mt-1 text-sm text-ink-soft">{t(body)}</p>
      <div className="mt-3 flex flex-wrap gap-2">
        {notice === 'cloud' ? (
          <Button size="sm" variant="secondary" icon="cloud-arrow-up" disabled={!drive.loaded || drive.busy} onClick={() => void save()}>
            {t(drive.busy ? 'data.cloud.working' : 'data.cloud.backUpNow')}
          </Button>
        ) : notice === 'folder' && device?.row.problem === 'permission' ? (
          <Button size="sm" variant="secondary" icon="shield-check" disabled={folder.busy} onClick={() => void saveToFolder()}>
            {t('today.backup.allow')}
          </Button>
        ) : notice !== 'folder' && mode === 'manual' ? (
          <QuickBackup />
        ) : (
          <ButtonLink size="sm" variant="secondary" to="/settings/data">
            {t(notice === 'folder' ? 'today.backup.check' : 'today.backup.action')}
          </ButtonLink>
        )}
        <Button size="sm" variant="ghost" onClick={() => void later()}>
          {t('today.later')}
        </Button>
      </div>
    </Card>
  )
}
