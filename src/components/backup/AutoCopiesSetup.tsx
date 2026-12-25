import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/Button'
import { Switch } from '@/components/ui/Switch'
import { protectionChanged } from '@/hooks/useProtection'
import { folderPath, listFolder, pickFolder } from '@/lib/backupFolder'
import { NewPassword } from '@/screens/Data/NewPassword'
import { passwordReady } from '@/screens/Data/password'
import { useFolder } from '@/screens/Data/useFolder'
import { enableDeviceBackup } from '@/services/deviceBackup'
import { toast } from '@/stores/ui'

/**
 * Switching on the copies that make themselves (DECISIONS #174, #177): a folder chosen once (Chrome, Edge, Android), or
 * the weekly downloads (Firefox, Safari on a Mac). One component for the ribbon's window and for *Your data*, so the two
 * cannot drift. The password is optional and folded: most people want the copies, not a decision.
 */
export function AutoCopiesSetup({
  mode,
  lit,
  onEnabled,
  onBusy,
}: {
  mode: 'folder' | 'downloads'
  lit: boolean
  onEnabled?: () => void
  /** Told while folder work runs, so a window around it can stay open. */
  onBusy?: (busy: boolean) => void
}) {
  const { t } = useTranslation()
  const [chosen, setChosen] = useState<{ folder: FileSystemDirectoryHandle; copies: number } | null>(null)
  const [protect, setProtect] = useState(false)
  const [password, setPassword] = useState('')
  const [repeat, setRepeat] = useState('')
  const { busy, run } = useFolder()
  useEffect(() => onBusy?.(busy), [busy, onBusy])
  // Unmounted mid-work (the window closed after a success): the window must not stay locked.
  useEffect(() => () => onBusy?.(false), [onBusy])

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
    protectionChanged()
    onEnabled?.()
  }
  const ready = mode === 'downloads' || !!chosen

  return (
    <div className="space-y-3">
      {mode === 'folder' && (
        <Button variant={lit && !chosen ? 'primary' : 'secondary'} icon="hard-drives" disabled={busy} onClick={choose}>
          {t(chosen ? 'data.auto.chooseOther' : 'data.auto.choose')}
        </Button>
      )}
      {ready && (
        <form
          className="space-y-3"
          onSubmit={(event) => {
            event.preventDefault()
            if (!busy && (!protect || passwordReady(password, repeat))) void enable()
          }}
        >
          {chosen && <p className="text-sm font-medium break-words">{t('data.auto.path', { folder: folderPath(chosen.folder) })}</p>}
          {chosen && chosen.copies > 0 && <p className="text-sm font-medium text-near">{t('data.auto.found')}</p>}
          <details className="group" open={protect || undefined}>
            <summary className="flex min-h-11 cursor-pointer items-center text-sm font-semibold text-gold-ink">{t('protect.passwordOption')}</summary>
            <div className="space-y-3 pt-1">
              <Switch checked={protect} onChange={setProtect} label={t('data.auto.protect')} description={t('data.auto.protectHint')} disabled={busy} />
              {protect && <NewPassword password={password} repeat={repeat} disabled={busy} onPassword={setPassword} onRepeat={setRepeat} />}
            </div>
          </details>
          <Button type="submit" variant={lit ? 'primary' : 'secondary'} icon="shield-check" disabled={busy || (protect && !passwordReady(password, repeat))}>
            {t('data.auto.enable')}
          </Button>
        </form>
      )}
    </div>
  )
}
