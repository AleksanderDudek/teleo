import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { InstallGuide } from '@/components/install/InstallGuide'
import { Button, ButtonLink } from '@/components/ui/Button'
import { Dialog } from '@/components/ui/Dialog'
import { isInstallable } from '@/domain/install/platform'
import { protectionChanged } from '@/hooks/useProtection'
import { pickFolder } from '@/lib/backupFolder'
import { currentDeviceMode } from '@/lib/deviceMode'
import { useInstallPlatform } from '@/lib/install'
import { useFolder } from '@/screens/Data/useFolder'
import { storageStatus } from '@/services/backup'
import { backUpToDevice, replaceDeviceFolder } from '@/services/deviceBackup'
import type { ProtectionReading } from '@/services/protection'
import { toast } from '@/stores/ui'
import { AutoCopiesSetup } from './AutoCopiesSetup'
import { QuickBackup } from './QuickBackup'

/** After the user's own success the ribbon goes away; focus goes to the screen, not to a button that is gone. */
const focusScreen = () => window.setTimeout(() => document.getElementById('main')?.focus({ preventScroll: true }), 60)

/**
 * What the ribbon opens (DECISIONS #177): why, in one sentence, then the one thing that protects the data on this
 * device — copies that make themselves where the browser allows, a file in one tap on an iPhone, the way out of a
 * browser inside another app, or the repair of copies that stopped. Every other option is on *Your data*.
 */
export function ProtectDialog({ open, onClose, reading }: { open: boolean; onClose: () => void; reading: ProtectionReading }) {
  const { t } = useTranslation()
  const { platform } = useInstallPlatform()
  const [mode] = useState(currentDeviceMode)
  const [persisted, setPersisted] = useState<boolean>()
  // The setup has its own folder work; while it runs, the window must not close under it.
  const [setupBusy, setSetupBusy] = useState(false)
  const folder = useFolder()
  useEffect(() => {
    if (open) void storageStatus().then((status) => setPersisted(status.persisted))
  }, [open])

  const done = (message: 'data.saved' | 'data.auto.enabled') => {
    toast({ kind: 'success', title: t(message) })
    protectionChanged()
    onClose()
    focusScreen()
  }
  const saveAgain = async () => {
    if (await folder.run(() => backUpToDevice())) done('data.saved')
  }
  const chooseAgain = () =>
    void folder.run(async () => {
      const chosen = await pickFolder()
      if (!chosen) return
      await replaceDeviceFolder(chosen)
      done('data.saved')
    })

  const { state, device } = reading
  const stopped = state === 'stopped'
  const problem = device?.problem
  const reason = `${t('protect.reason')}${persisted === false ? ` ${t('protect.reasonUnpersisted')}` : ''}`
  const installable = isInstallable(platform) && platform.kind !== 'in-app'

  return (
    <Dialog
      open={open}
      onClose={onClose}
      locked={folder.busy || setupBusy}
      title={t(stopped ? 'protect.stoppedTitle' : 'protect.title')}
      description={stopped && problem ? t(`data.auto.errors.${problem}`) : reason}
    >
      {/* Only while open: the iPhone's file is made when the window opens, from the data as it is then. */}
      {open && (
      <div className="space-y-4">
        {state === 'setup' && mode !== 'manual' && (
          <>
            <p className="text-sm text-ink-soft">{t(mode === 'folder' ? 'protect.howFolder' : 'protect.howDownloads')}</p>
            <AutoCopiesSetup mode={mode} lit onBusy={setSetupBusy} onEnabled={() => (onClose(), focusScreen())} />
          </>
        )}

        {state === 'manual' && (
          <>
            <p className="text-sm text-ink-soft">{t('protect.howManual')}</p>
            <QuickBackup lit onSaved={() => (onClose(), focusScreen())} />
          </>
        )}

        {state === 'inApp' && (
          <>
            <p className="text-sm text-ink-soft">{t('protect.howInApp')}</p>
            <InstallGuide platform={platform} />
          </>
        )}

        {stopped && (
          <>
            {problem === 'permission' && <p className="text-sm text-ink-soft">{t('protect.permissionTip')}</p>}
            <div className="flex flex-wrap gap-2">
              {problem !== 'missing' && (
                <Button icon="shield-check" disabled={folder.busy} onClick={() => void saveAgain()}>
                  {t(problem === 'permission' ? 'today.backup.allow' : 'common.retry')}
                </Button>
              )}
              {device?.kind === 'folder' && problem !== 'permission' && (
                <Button variant={problem === 'missing' ? 'primary' : 'secondary'} icon="hard-drives" disabled={folder.busy} onClick={chooseAgain}>
                  {t('protect.chooseAgain')}
                </Button>
              )}
            </div>
          </>
        )}

        {/* Safari deletes a site's data after 7 days without a visit; a Home Screen app is exempt. */}
        {(state === 'manual' || (stopped && problem === 'permission')) && installable && (
          <details>
            <summary className="flex min-h-11 cursor-pointer items-center text-sm font-semibold text-gold-ink">{t('protect.install')}</summary>
            <InstallGuide platform={platform} />
          </details>
        )}

        <ButtonLink variant="ghost" size="sm" to="/settings/data" onClick={onClose}>
          {t('protect.allOptions')}
        </ButtonLink>
      </div>
      )}
    </Dialog>
  )
}
