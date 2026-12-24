import { useLiveQuery } from 'dexie-react-hooks'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { cloudAvailable } from '@/config/google'
import { backupNotice } from '@/domain/backup/notice'
import { useDrive } from '@/screens/Data/useDrive'
import { changedSince } from '@/services/backup'
import { backUpToCloud, readCloudBackup, snoozeCloudBackup } from '@/services/cloudBackup'
import { toast } from '@/stores/ui'

/**
 * Today's word about the Drive copy (DECISIONS #172): one tap brings it up to date. Everything else about protecting
 * the data is the ribbon under the share ribbon (DECISIONS #177).
 */
export function BackupNotice({ now, hasActivity }: { now: number; hasActivity: boolean }) {
  const { t } = useTranslation()
  const cloud = useLiveQuery(async () => {
    const row = cloudAvailable ? await readCloudBackup() : undefined
    return row ? { row, changed: await changedSince(row.lastBackupAt) } : null
  })
  const notice = cloud
    ? backupNotice({ now, hasActivity, cloud: { lastBackupAt: cloud.row.lastBackupAt, snoozedAt: cloud.row.snoozedAt, changed: cloud.changed } })
    : null
  const drive = useDrive(notice === 'cloud')
  if (!notice || !cloud) return null

  const save = async () => {
    if (await drive.run(() => backUpToCloud(), cloud.row.email)) toast({ kind: 'success', title: t('data.saved') })
  }

  return (
    <Card className="mt-6 border-gold/50">
      <p className="font-serif text-xl font-semibold">{t('today.backup.cloud.title')}</p>
      <p className="mt-1 text-sm text-ink-soft">{t('today.backup.cloud.body')}</p>
      <div className="mt-3 flex flex-wrap gap-2">
        <Button size="sm" variant="secondary" icon="cloud-arrow-up" disabled={!drive.loaded || drive.busy} onClick={() => void save()}>
          {t(drive.busy ? 'data.cloud.working' : 'data.cloud.backUpNow')}
        </Button>
        <Button size="sm" variant="ghost" onClick={() => void snoozeCloudBackup()}>
          {t('today.later')}
        </Button>
      </div>
    </Card>
  )
}
