import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button, ButtonLink } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { cloudAvailable } from '@/config/google'
import { backupNotice } from '@/domain/backup/notice'
import { useDrive } from '@/screens/Data/useDrive'
import { storageStatus } from '@/services/backup'
import { backUpToCloud, changedSince, readCloudBackup, snoozeCloudBackup } from '@/services/cloudBackup'
import { updateMeta } from '@/services/settings'
import { useSettingsStore } from '@/stores/settings'
import { toast } from '@/stores/ui'

/** Today's word about the data (DECISIONS #171–#172): the cloud copy in one tap, an unprotected browser, or time for a backup. */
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
  const notice =
    cloud === undefined
      ? null
      : backupNotice({
          now,
          hasActivity,
          installedAt: meta.installedAt,
          lastBackupAt: meta.lastBackupAt,
          snoozedAt: meta.backupReminderSnoozedAt,
          persisted,
          cloud: cloud ? { lastBackupAt: cloud.row.lastBackupAt, snoozedAt: cloud.row.snoozedAt, changed: cloud.changed } : undefined,
        })
  const drive = useDrive(notice === 'cloud')
  if (!notice) return null

  const save = async () => {
    if (await drive.run(() => backUpToCloud(), cloud?.row.email)) toast({ kind: 'success', title: t('data.saved') })
  }

  return (
    <Card className="mt-6 border-gold/50">
      <p className="font-serif text-xl font-semibold">{t(`today.backup.${notice}.title`)}</p>
      <p className="mt-1 text-sm text-ink-soft">{t(`today.backup.${notice}.body`)}</p>
      <div className="mt-3 flex flex-wrap gap-2">
        {notice === 'cloud' ? (
          <Button size="sm" variant="secondary" icon="cloud-arrow-up" disabled={!drive.loaded || drive.busy} onClick={() => void save()}>
            {t(drive.busy ? 'data.cloud.working' : 'data.cloud.backUpNow')}
          </Button>
        ) : (
          <ButtonLink size="sm" variant="secondary" to="/settings/data">
            {t('today.backup.action')}
          </ButtonLink>
        )}
        <Button size="sm" variant="ghost" onClick={() => void (notice === 'cloud' ? snoozeCloudBackup() : updateMeta({ backupReminderSnoozedAt: Date.now() }))}>
          {t('today.later')}
        </Button>
      </div>
    </Card>
  )
}
