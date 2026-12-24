import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Icon } from '@/components/icons/Icon'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { Dialog } from '@/components/ui/Dialog'
import { PageHeader } from '@/components/ui/PageHeader'
import { InstallGuide } from '@/components/install/InstallGuide'
import { isInstallable } from '@/domain/install/platform'
import { cn } from '@/lib/cn'
import { useInstallPlatform } from '@/lib/install'
import { deviceSummary, readRestorePoint, requestPersistentStorage, storageStatus, switchToRestorePoint, wipeAllData, type StorageStatus } from '@/services/backup'
import { useSettingsStore } from '@/stores/settings'
import { toast } from '@/stores/ui'
import { cloudAvailable } from '@/config/google'
import { ProtectionVerdict } from '@/components/backup/ProtectionVerdict'
import { canPickFolder } from '@/lib/backupFolder'
import { currentDeviceMode } from '@/lib/deviceMode'
import { readProtection } from '@/services/protection'
import { AutoCopiesCard } from './AutoCopiesCard'
import { BackupCard } from './BackupCard'
import { BrowserCopies } from './BrowserCopies'
import { CloudCard } from './CloudCard'
import { FolderRestore } from './FolderRestore'
import { formatBytes } from './format'
import { RestoreCard } from './RestoreCard'
import { restartApp } from './restart'
import { SummaryTable } from './SummaryTable'

function Section({
  id,
  title,
  icon,
  children,
  framed,
  badge,
}: {
  id: string
  title: string
  icon: Parameters<typeof Icon>[0]['name']
  children: ReactNode
  framed?: boolean
  /** A word beside the title, e.g. *Recommended*. */
  badge?: string
}) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className="scroll-mt-6">
      <h2 id={`${id}-title`} className="mb-3 flex flex-wrap items-center gap-2 text-2xl font-semibold">
        <Icon name={icon} size={24} className="text-gold-ink" />
        {title}
        {badge && <span className="rounded-full bg-frost-soft px-2.5 py-0.5 font-sans text-xs font-semibold tracking-wide text-ink">{badge}</span>}
      </h2>
      <Card className={cn('space-y-4', framed && 'card-framed')}>{children}</Card>
    </section>
  )
}

/** Whether the browser promised to keep the data, and how much room Teleo takes (spec §10, DECISIONS #115). */
function StorageLine() {
  const { t, i18n } = useTranslation()
  const { platform } = useInstallPlatform()
  const [status, setStatus] = useState<StorageStatus | null>(null)
  useEffect(() => {
    void storageStatus().then(setStatus)
  }, [])
  if (!status) return null
  const ask = async () => {
    const granted = await requestPersistentStorage()
    setStatus(await storageStatus())
    toast({ kind: granted ? 'success' : 'info', title: t(granted ? 'data.storageGranted' : 'data.storageRefused') })
  }
  return (
    <div className="space-y-2 pt-1 text-sm">
      <p className="flex gap-2">
        <Icon
          name={status.persisted ? 'shield-check' : 'warning'}
          size={18}
          tone="plain"
          className={cn('mt-0.5 shrink-0', status.persisted ? 'text-ok' : 'text-near')}
        />
        <span className="text-ink-soft">{t(status.persisted === undefined ? 'data.storageUnknown' : status.persisted ? 'data.storageOn' : 'data.storageOff')}</span>
      </p>
      {status.usage !== undefined && <p className="text-ink-faint">{t('data.storageUsage', { size: formatBytes(status.usage, i18n.language) })}</p>}
      {status.persisted === false && (
        <Button size="sm" variant="secondary" icon="shield-check" onClick={() => void ask()}>
          {t('data.storageAsk')}
        </Button>
      )}
      {status.persisted === false && isInstallable(platform) && (
        <details>
          <summary className="flex min-h-11 cursor-pointer items-center font-semibold text-gold-ink">{t('data.storageInstall')}</summary>
          <InstallGuide platform={platform} />
        </details>
      )}
    </div>
  )
}

/**
 * Your data (owner request 2026-10-01; reorganised 2026-12-24, DECISIONS #179): first the verdict — is it safe outside
 * this browser — then the one way that protects it on this device (copies that make themselves; on an iPhone, a file),
 * the other ways, every way back in one place, and deleting last.
 */
export default function Data() {
  const { t, i18n } = useTranslation()
  const meta = useSettingsStore((s) => s.meta)
  const device = useLiveQuery(deviceSummary)
  const reading = useLiveQuery(() => readProtection())
  const restorePoint = useLiveQuery(readRestorePoint)
  const [mode] = useState(currentDeviceMode)
  const [undoing, setUndoing] = useState<'ask' | 'busy' | null>(null)
  const [deleting, setDeleting] = useState(false)
  const [deleteWord, setDeleteWord] = useState('')
  // After switching back, the kept data is the restored backup (with what was done since): offered as "redo".
  const redo = restorePoint?.kind === 'beforeUndo'
  const number = new Intl.NumberFormat(i18n.language)
  const date = (ms: number) => new Intl.DateTimeFormat(i18n.language, { dateStyle: 'medium', timeStyle: 'short' }).format(ms)
  const state = reading?.state
  // One lit button, and only where something needs doing (DECISIONS #161).
  const autoLit = state === 'setup' || state === 'stopped'
  const fileLit = state === 'manual'
  const manual = mode === 'manual'

  const undo = async () => {
    setUndoing('busy')
    const kind = restorePoint?.kind
    const result = await switchToRestorePoint()
    if (!result.ok) {
      setUndoing(null)
      return toast({ kind: 'error', title: t(`data.errors.${result.code}`) })
    }
    toast({ kind: 'success', title: t(kind === 'beforeUndo' ? 'data.redone' : 'data.undone') })
    restartApp()
  }

  const auto = (
    <Section key="auto" id="auto" title={t('data.auto.title')} icon="shield-check" badge={manual ? undefined : t('protect.recommended')}>
      <AutoCopiesCard lit={autoLit} />
    </Section>
  )
  const file = (
    <Section key="backup" id="backup" title={t('data.backupTitle')} icon="cloud-arrow-up" framed={manual} badge={manual ? t('protect.recommended') : undefined}>
      <BackupCard lastBackupAt={meta.lastBackupAt} lit={fileLit} />
    </Section>
  )
  const cloud = cloudAvailable && (
    <Section key="cloud" id="cloud" title={t('data.cloud.title')} icon="lock-simple">
      <CloudCard device={device} />
    </Section>
  )

  return (
    <>
      <PageHeader backTo="/settings" rubric={t('data.rubric')} title={t('data.title')} subtitle={t('data.lead')} />
      <div className="space-y-10">
        <Section id="protection" title={t('protect.sectionTitle')} icon="hard-drives">
          {reading && <ProtectionVerdict reading={reading} />}
          {restorePoint && (
            <a href="#restore" className="inline-flex min-h-11 items-center text-sm font-semibold text-gold-ink underline-offset-4 hover:underline">
              {t(redo ? 'data.redoTitle' : 'data.undoTitle')}
            </a>
          )}
          {device && (
            <p className="text-sm text-ink-soft">
              {[
                [t('data.stats.sentences'), device.sentences],
                [t('data.stats.activeDays'), device.activeDays],
                [t('data.stats.xp'), device.xp],
                [t('data.stats.ownTexts'), device.ownTexts],
              ]
                .map(([label, value]) => `${label}: ${number.format(Number(value))}`)
                .join(' · ')}
            </p>
          )}
          <details className="border-t border-line pt-2">
            <summary className="flex min-h-11 cursor-pointer items-center text-sm font-semibold text-gold-ink">{t('protect.storageDetails')}</summary>
            <StorageLine />
          </details>
        </Section>

        {/* Where nothing saves by itself, the file is the protection and goes first (DECISIONS #179). */}
        {manual ? [file, auto, cloud] : [auto, cloud, file]}

        <Section id="restore" title={t('data.restoreTitle')} icon="upload-simple">
          {restorePoint && (
            <div className="space-y-3 border-b border-line pb-4">
              <h3 className="text-lg font-semibold">{t(redo ? 'data.redoTitle' : 'data.undoTitle')}</h3>
              <p className="text-sm text-ink-soft">{t(redo ? 'data.redoBody' : 'data.undoBody', { date: date(restorePoint.createdAt) })}</p>
              <SummaryTable file={restorePoint.summary} device={device} fileLabel={t('data.kept')} />
              <Button variant="secondary" icon="arrow-counter-clockwise" onClick={() => setUndoing('ask')}>
                {t(redo ? 'data.redo' : 'data.undo')}
              </Button>
            </div>
          )}
          <RestoreCard device={device} />
          {canPickFolder() && (
            <div className="space-y-3 border-t border-line pt-4">
              <h3 className="font-semibold">{t('restore.folderTitle')}</h3>
              <FolderRestore device={device} />
            </div>
          )}
          <div className="space-y-3 border-t border-line pt-4">
            <h3 className="font-semibold">{t('data.auto.inBrowserTitle')}</h3>
            <p className="text-sm text-ink-soft">{t('data.auto.inBrowserHint')}</p>
            <BrowserCopies device={device} />
          </div>
        </Section>

        <Section id="delete" title={t('data.deleteTitle')} icon="trash">
          <p className="text-sm text-ink-soft">{t('data.deleteHint')}</p>
          <Button variant="danger" onClick={() => setDeleting(true)} icon="trash">
            {t('data.deleteAll')}
          </Button>
        </Section>
      </div>

      <Dialog
        open={undoing !== null}
        onClose={() => setUndoing(null)}
        locked={undoing === 'busy'}
        title={t(redo ? 'data.redoConfirmTitle' : 'data.undoConfirmTitle')}
        description={t('data.undoConfirmBody')}
        actions={
          <>
            <Button variant="ghost" onClick={() => setUndoing(null)} disabled={undoing === 'busy'}>
              {t('common.cancel')}
            </Button>
            <Button variant="danger" onClick={() => void undo()} disabled={undoing === 'busy'}>
              {t(redo ? 'data.redo' : 'data.undo')}
            </Button>
          </>
        }
      />
      <Dialog
        open={deleting}
        onClose={() => {
          setDeleting(false)
          setDeleteWord('')
        }}
        title={t('data.deleteConfirmTitle')}
        description={t('data.deleteBody', { word: t('data.deleteWord') })}
        actions={
          <>
            <Button variant="ghost" onClick={() => setDeleting(false)}>
              {t('common.cancel')}
            </Button>
            <Button
              variant="danger"
              disabled={deleteWord.trim().toLocaleUpperCase(i18n.language) !== t('data.deleteWord')}
              onClick={async () => {
                await wipeAllData()
                restartApp(0)
              }}
            >
              {t('data.deleteConfirm')}
            </Button>
          </>
        }
      >
        <label className="block">
          <span className="sr-only">{t('data.deleteWord')}</span>
          <input
            value={deleteWord}
            onChange={(e) => setDeleteWord(e.target.value)}
            autoComplete="off"
            className="h-11 w-full rounded-xl border border-line-strong bg-paper px-4 font-semibold tracking-widest uppercase focus:outline-2 focus:outline-gold"
          />
        </label>
      </Dialog>
    </>
  )
}
