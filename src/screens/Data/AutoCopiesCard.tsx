import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Icon } from '@/components/icons/Icon'
import { Button } from '@/components/ui/Button'
import { Switch } from '@/components/ui/Switch'
import type { BackupSummary } from '@/domain/backup'
import { folderPath, listFolder, pickFolder } from '@/lib/backupFolder'
import { currentDeviceMode } from '@/lib/deviceMode'
import { backUpToDevice, disableDeviceBackup, enableDeviceBackup, readDeviceBackup } from '@/services/deviceBackup'
import { toast } from '@/stores/ui'
import { BrowserCopies } from './BrowserCopies'
import { NewPassword } from './NewPassword'
import { passwordReady } from './password'
import { useFolder } from './useFolder'

/**
 * Copies that make themselves (DECISIONS #173–#174). First the ones that survive the browser: a folder on this device
 * (Chrome, Edge), the downloads (Firefox, Safari on a Mac), or — where neither is possible — what to do instead. Then
 * the ones kept inside the browser.
 */
export function AutoCopiesCard({ device }: { device?: BackupSummary }) {
  const { t, i18n } = useTranslation()
  const [mode] = useState(currentDeviceMode)
  // null = switched off; undefined = still reading.
  const row = useLiveQuery(async () => (await readDeviceBackup()) ?? null)
  const [chosen, setChosen] = useState<{ folder: FileSystemDirectoryHandle; copies: number } | null>(null)
  const [protect, setProtect] = useState(false)
  const [password, setPassword] = useState('')
  const [repeat, setRepeat] = useState('')
  const { busy, run } = useFolder()
  const date = (ms: number) => new Intl.DateTimeFormat(i18n.language, { dateStyle: 'medium', timeStyle: 'short' }).format(ms)
  if (row === undefined) return null

  const choose = () =>
    void run(async () => {
      const folder = await pickFolder()
      if (folder) setChosen({ folder, copies: (await listFolder(folder)).length })
    })
  const enable = async () => {
    const target = mode === 'folder' ? chosen : 'downloads'
    if (!target || !(await run(() => enableDeviceBackup(target, { password: protect ? password : undefined })))) return
    setChosen(null)
    setProtect(false)
    setPassword('')
    setRepeat('')
    toast({ kind: 'success', title: t('data.auto.enabled') })
  }
  const saveNow = async () => {
    if (await run(() => backUpToDevice())) toast({ kind: 'success', title: t('data.saved') })
  }

  return (
    <>
      {row && (
        <>
          <p className="flex gap-2 text-sm font-medium">
            <Icon name={row.problem ? 'warning' : 'shield-check'} size={18} tone="plain" className={`mt-0.5 shrink-0 ${row.problem ? 'text-near' : 'text-ok'}`} />
            <span className="min-w-0 break-words">
              {row.folder ? t('data.auto.onFolder', { folder: folderPath(row.folder) }) : t('data.auto.onDownloads')}
              {row.lastBackupAt && ` ${t('data.auto.savedAt', { date: date(row.lastBackupAt) })}`}
            </span>
          </p>
          <p className={row.problem ? 'text-sm font-medium text-near' : 'text-sm text-ink-soft'}>
            {row.problem ? t(`data.auto.errors.${row.problem}`) : t(row.folder ? 'data.auto.howFolder' : 'data.auto.howDownloads')}
          </p>
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" icon="download-simple" disabled={busy} onClick={() => void saveNow()}>
              {t('data.auto.saveNow')}
            </Button>
            <Button variant="ghost" disabled={busy} onClick={() => void disableDeviceBackup().then(() => toast({ kind: 'success', title: t('data.auto.disabled') }))}>
              {t('data.auto.disable')}
            </Button>
          </div>
        </>
      )}

      {!row && <p className="text-sm text-ink-soft">{t(`data.auto.hint.${mode}`)}</p>}
      {!row && mode === 'folder' && (
        <Button variant="secondary" icon="hard-drives" disabled={busy} onClick={choose}>
          {t(chosen ? 'data.auto.chooseOther' : 'data.auto.choose')}
        </Button>
      )}
      {!row && (mode === 'downloads' || chosen) && (
        <form
          className="space-y-3"
          onSubmit={(event) => {
            event.preventDefault()
            if (!busy && (!protect || passwordReady(password, repeat))) void enable()
          }}
        >
          {chosen && <p className="text-sm font-medium break-words">{t('data.auto.path', { folder: folderPath(chosen.folder) })}</p>}
          {chosen && chosen.copies > 0 && <p className="text-sm font-medium text-near">{t('data.auto.found')}</p>}
          <Switch checked={protect} onChange={setProtect} label={t('data.auto.protect')} description={t('data.auto.protectHint')} disabled={busy} />
          {protect && <NewPassword password={password} repeat={repeat} disabled={busy} onPassword={setPassword} onRepeat={setRepeat} />}
          <Button type="submit" variant="secondary" icon="shield-check" disabled={busy || (protect && !passwordReady(password, repeat))}>
            {t('data.auto.enable')}
          </Button>
        </form>
      )}

      <div className="space-y-3 border-t border-line pt-4">
        <p className="font-medium">{t('data.auto.inBrowserTitle')}</p>
        <p className="text-sm text-ink-soft">{t('data.auto.inBrowserHint')}</p>
        <BrowserCopies device={device} />
      </div>
    </>
  )
}
