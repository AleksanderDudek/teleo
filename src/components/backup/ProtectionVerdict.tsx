import { useTranslation } from 'react-i18next'
import { Icon } from '@/components/icons/Icon'
import { folderPath } from '@/lib/backupFolder'
import { cn } from '@/lib/cn'
import { currentDeviceMode } from '@/lib/deviceMode'
import type { ProtectionReading } from '@/services/protection'

/**
 * The one sentence about whether the data is safe outside this browser (DECISIONS #177), from the same rule as the
 * ribbon: at the top of *Your data* and in Settings.
 */
export function ProtectionVerdict({ reading, className }: { reading: ProtectionReading; className?: string }) {
  const { t, i18n } = useTranslation()
  const date = (ms: number) => new Intl.DateTimeFormat(i18n.language, { dateStyle: 'medium', timeStyle: 'short' }).format(ms)
  const { state, device, lastBackupAt } = reading
  let tone: 'ok' | 'warn' | 'quiet' = 'warn'
  let title: string
  let detail: string | undefined
  // The same rule as the ribbon: a lapsed permission with nothing unsaved is not yet "stopped" (the card below says it).
  if (state === 'nothing') {
    tone = 'quiet'
    title = t('protect.verdict.nothing')
  } else if (state === 'stopped' && device?.problem) {
    title = t('protect.stoppedTitle')
    detail = t(`data.auto.errors.${device.problem}`)
  } else if (state === 'auto' && device?.kind === 'folder' && device.folder) {
    tone = 'ok'
    title = t('protect.verdict.folder', { folder: folderPath(device.folder) })
    detail = device.lastBackupAt ? t('protect.verdict.last', { date: date(device.lastBackupAt) }) : undefined
  } else if (state === 'auto' && device?.kind === 'downloads') {
    tone = 'ok'
    title = t('protect.verdict.downloads')
    detail = t('protect.verdict.downloadsCheck')
  } else if (state === 'auto') {
    tone = 'ok'
    title = t('protect.verdict.cloud')
  } else if (state === 'fresh' && lastBackupAt) {
    tone = 'ok'
    title = t('protect.verdict.fresh', { date: date(lastBackupAt) })
    detail = t(currentDeviceMode() === 'manual' ? 'protect.verdict.freshHintManual' : 'protect.verdict.freshHint')
  } else {
    title = t('protect.verdict.unprotected')
  }
  return (
    <div className={cn('flex gap-3', className)} role="status">
      <Icon
        name={tone === 'ok' ? 'shield-check' : tone === 'quiet' ? 'info' : 'warning'}
        size={24}
        tone="plain"
        className={cn('mt-0.5 shrink-0', tone === 'ok' ? 'text-ok' : tone === 'quiet' ? 'text-ink-faint' : 'text-near')}
      />
      <div className="min-w-0 space-y-1">
        <p className="font-semibold break-words">{title}</p>
        {detail && <p className="text-sm text-ink-soft break-words">{detail}</p>}
      </div>
    </div>
  )
}
