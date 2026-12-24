import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { AutoCopiesSetup } from '@/components/backup/AutoCopiesSetup'
import { Icon } from '@/components/icons/Icon'
import { Button } from '@/components/ui/Button'
import { protectionChanged } from '@/hooks/useProtection'
import { folderPath, pickFolder } from '@/lib/backupFolder'
import { currentDeviceMode } from '@/lib/deviceMode'
import { backUpToDevice, disableDeviceBackup, readDeviceBackup, replaceDeviceFolder } from '@/services/deviceBackup'
import { toast } from '@/stores/ui'
import { useFolder } from './useFolder'

/**
 * Copies that make themselves (DECISIONS #173–#174, #177): a folder on this device (Chrome, Edge, Android), the
 * downloads (Firefox, Safari on a Mac), or — where neither is possible — one sentence saying so. `lit`: this is the
 * screen's one action (the copies are off, or stopped).
 */
export function AutoCopiesCard({ lit }: { lit: boolean }) {
  const { t, i18n } = useTranslation()
  const [mode] = useState(currentDeviceMode)
  // null = switched off; undefined = still reading.
  const row = useLiveQuery(async () => (await readDeviceBackup()) ?? null)
  const { busy, run } = useFolder()
  const date = (ms: number) => new Intl.DateTimeFormat(i18n.language, { dateStyle: 'medium', timeStyle: 'short' }).format(ms)
  if (row === undefined) return null

  const saveNow = async () => {
    if (await run(() => backUpToDevice())) {
      toast({ kind: 'success', title: t('data.saved') })
      protectionChanged()
    }
  }
  const chooseAgain = () =>
    void run(async () => {
      const folder = await pickFolder()
      if (!folder) return
      await replaceDeviceFolder(folder)
      toast({ kind: 'success', title: t('data.saved') })
      protectionChanged()
    })

  if (!row) {
    return (
      <>
        <p className="text-sm text-ink-soft">{t(`data.auto.hint.${mode}`)}</p>
        {mode !== 'manual' && <AutoCopiesSetup mode={mode} lit={lit} />}
      </>
    )
  }

  const { problem } = row
  return (
    <>
      <p className="flex gap-2 text-sm font-medium">
        <Icon name={problem ? 'warning' : 'shield-check'} size={18} tone="plain" className={`mt-0.5 shrink-0 ${problem ? 'text-near' : 'text-ok'}`} />
        <span className="min-w-0 break-words">
          {row.folder ? t('data.auto.onFolder', { folder: folderPath(row.folder) }) : t('data.auto.onDownloads')}
          {row.lastBackupAt && ` ${t('data.auto.savedAt', { date: date(row.lastBackupAt) })}`}
        </span>
      </p>
      <p className={problem ? 'text-sm font-medium text-near' : 'text-sm text-ink-soft'}>
        {problem ? t(`data.auto.errors.${problem}`) : t(row.folder ? 'data.auto.howFolder' : 'data.auto.howDownloads')}
      </p>
      {problem === 'permission' && <p className="text-sm text-ink-soft">{t('protect.permissionTip')}</p>}
      <div className="flex flex-wrap gap-2">
        {problem !== 'missing' && (
          <Button variant={lit && problem ? 'primary' : 'secondary'} icon="download-simple" disabled={busy} onClick={() => void saveNow()}>
            {t(problem === 'permission' ? 'today.backup.allow' : 'data.auto.saveNow')}
          </Button>
        )}
        {row.kind === 'folder' && problem && problem !== 'permission' && (
          <Button variant={lit && problem === 'missing' ? 'primary' : 'secondary'} icon="hard-drives" disabled={busy} onClick={chooseAgain}>
            {t('protect.chooseAgain')}
          </Button>
        )}
        <Button
          variant="ghost"
          disabled={busy}
          onClick={() =>
            void disableDeviceBackup().then(() => {
              toast({ kind: 'success', title: t('data.auto.disabled') })
              protectionChanged()
            })
          }
        >
          {t('data.auto.disable')}
        </Button>
      </div>
    </>
  )
}
