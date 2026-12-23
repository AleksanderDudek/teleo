import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Icon } from '@/components/icons/Icon'
import { Button } from '@/components/ui/Button'
import { Dialog } from '@/components/ui/Dialog'
import type { BackupSummary } from '@/domain/backup'
import type { CloudCopy } from '@/domain/cloud/retention'
import { downloadCopy, listCopies } from '@/lib/googleDrive'
import { backUpToCloud, disableCloudBackup, enableCloudBackup, readCloudBackup } from '@/services/cloudBackup'
import { toast } from '@/stores/ui'
import { CopyList } from './CopyList'
import { NewPassword } from './NewPassword'
import { passwordReady } from './password'
import { useDrive } from './useDrive'
import { useRestore } from './useRestore'

/**
 * The cloud copy on the user's own Google Drive (DECISIONS #172). Off: turn to it (only then Google's script loads), sign
 * in, see the copies already there — a new phone restores one — or set the password that seals new ones. On: the last
 * copy, one more now, the copies, and switching off. `restoreOnly` is the first screen's "I have a backup".
 */
export function CloudCard({ device, restoreOnly = false }: { device?: BackupSummary; restoreOnly?: boolean }) {
  const { t, i18n } = useTranslation()
  // null = switched off; undefined = still reading.
  const row = useLiveQuery(async () => (await readCloudBackup()) ?? null)
  const [opened, setOpened] = useState(false)
  const [copies, setCopies] = useState<CloudCopy[] | null>(null)
  const [password, setPassword] = useState('')
  const [repeat, setRepeat] = useState('')
  const [leaving, setLeaving] = useState(false)
  const drive = useDrive(opened || !!row)
  // The same password goes on sealing the copies of this device: restoring must not leave it without them.
  const restore = useRestore(device, { onRestored: async (used) => (used && !row ? enableCloudBackup(used) : undefined) })
  const date = (ms: number) => new Intl.DateTimeFormat(i18n.language, { dateStyle: 'medium', timeStyle: 'short' }).format(ms)

  if (row === undefined) return null
  const email = row?.email
  const unavailable = !drive.loaded || drive.busy

  const show = () => drive.run(async () => setCopies(await listCopies()), email)
  const bringBack = (copy: CloudCopy) => void drive.run(async () => restore.choose(await downloadCopy(copy.id)), email)
  const enable = async () => {
    const done = await drive.run(async () => {
      await enableCloudBackup(password)
      setCopies(await listCopies())
    })
    if (!done) return
    setPassword('')
    setRepeat('')
    toast({ kind: 'success', title: t('data.cloud.enabled') })
  }
  const backUp = async () => {
    const done = await drive.run(async () => {
      await backUpToCloud()
      if (copies) setCopies(await listCopies())
    }, email)
    if (done) toast({ kind: 'success', title: t('data.saved') })
  }
  const leave = async (deleteCopies: boolean) => {
    if (!deleteCopies) await disableCloudBackup()
    else if (!(await drive.run(() => disableCloudBackup({ deleteCopies: true }), email))) return
    setLeaving(false)
    setCopies(null)
    setOpened(false)
    toast({ kind: 'success', title: t(deleteCopies ? 'data.cloud.disabledDeleted' : 'data.cloud.disabled') })
  }

  const offline = drive.offline && <p className="text-sm font-medium text-near">{t('data.cloud.errors.offline')}</p>

  return (
    <>
      <p className="text-sm text-ink-soft">{t(restoreOnly ? 'data.cloud.restoreHint' : 'data.cloud.hint')}</p>

      {row && (
        <>
          <p className="flex gap-2 text-sm font-medium">
            <Icon name="shield-check" size={18} tone="plain" className="mt-0.5 shrink-0 text-ok" />
            <span className="min-w-0 break-words">
              {row.lastBackupAt ? t('data.lastBackup', { date: date(row.lastBackupAt) }) : t('data.neverBackedUp')}
              {email && ` · ${email}`}
            </span>
          </p>
          <p className="text-sm text-ink-soft">{t('data.cloud.how')}</p>
          {offline}
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" icon="cloud-arrow-up" disabled={unavailable} onClick={() => void backUp()}>
              {t(drive.busy ? 'data.cloud.working' : 'data.cloud.backUpNow')}
            </Button>
            {!copies && (
              <Button variant="ghost" disabled={unavailable} onClick={() => void show()}>
                {t('data.cloud.show')}
              </Button>
            )}
            <Button variant="ghost" disabled={drive.busy} onClick={() => setLeaving(true)}>
              {t('data.cloud.disable')}
            </Button>
          </div>
        </>
      )}

      {!row && !opened && (
        <Button variant="secondary" icon="cloud-arrow-up" onClick={() => setOpened(true)}>
          {t(restoreOnly ? 'data.cloud.find' : 'data.cloud.open')}
        </Button>
      )}
      {!row && opened && !copies && (
        <>
          <p className="text-sm text-ink-soft">{t('data.cloud.consent')}</p>
          {offline}
          <Button variant="secondary" disabled={unavailable} onClick={() => void show()}>
            {t(drive.busy ? 'data.cloud.working' : 'data.cloud.signIn')}
          </Button>
        </>
      )}

      {copies && (row || restoreOnly || copies.length > 0) && (
        <>
          {!row && !restoreOnly && <p className="text-sm font-medium">{t('data.cloud.found')}</p>}
          <CopyList copies={copies} label={t('data.cloud.copies')} empty={t('data.cloud.noCopies')} disabled={unavailable} onRestore={bringBack} />
        </>
      )}

      {!row && copies && !restoreOnly && (
        <form
          className="space-y-3 border-t border-line pt-4"
          onSubmit={(event) => {
            event.preventDefault()
            if (passwordReady(password, repeat) && !unavailable) void enable()
          }}
        >
          <p className="font-medium">{t('data.cloud.setPassword')}</p>
          <NewPassword password={password} repeat={repeat} disabled={drive.busy} onPassword={setPassword} onRepeat={setRepeat} />
          <Button type="submit" variant="secondary" icon="lock-simple" disabled={!passwordReady(password, repeat) || unavailable}>
            {t(drive.busy ? 'data.cloud.working' : 'data.cloud.enable')}
          </Button>
        </form>
      )}

      {restore.dialogs}
      <Dialog
        open={leaving}
        onClose={() => setLeaving(false)}
        locked={drive.busy}
        title={t('data.cloud.disableTitle')}
        description={t('data.cloud.disableBody')}
        actions={
          <>
            <Button variant="danger" disabled={unavailable} onClick={() => void leave(true)}>
              {t('data.cloud.disableDelete')}
            </Button>
            <Button variant="secondary" disabled={drive.busy} onClick={() => void leave(false)}>
              {t('data.cloud.disableKeep')}
            </Button>
          </>
        }
      />
    </>
  )
}
