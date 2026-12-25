import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Icon } from '@/components/icons/Icon'
import { needsProtection } from '@/domain/backup/protection'
import { useLatchedProtection } from '@/hooks/useProtection'
import { ProtectDialog } from './ProtectDialog'

/**
 * The protection ribbon (DECISIONS #177): under the support and share ribbons while the data lives only in this browser,
 * or while the copies that make themselves have stopped. It scrolls away with the page — three bands stuck over a phone's
 * screen would be a quarter of it — and goes once the copies are on. Nothing to dismiss: the way to make it go is to
 * protect the data. Its reading is taken when a screen opens, never in the middle of one.
 */
export function BackupStrip() {
  const { t } = useTranslation()
  const reading = useLatchedProtection()
  const [open, setOpen] = useState(false)
  const describedBy = useId()
  if (!reading || !needsProtection(reading.state)) return null
  const stopped = reading.state === 'stopped'
  return (
    <div className="backup-strip relative select-none">
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        aria-describedby={describedBy}
        className="mx-auto flex h-11 w-full max-w-2xl items-center justify-center gap-2.5 px-4 font-semibold text-ink"
      >
        <Icon name={stopped ? 'warning' : 'shield-check'} size={20} tone="plain" className={stopped ? 'shrink-0 text-near' : 'shrink-0 text-frost'} />
        <span className="truncate">{t(stopped ? 'protect.stoppedTitle' : 'protect.strip')}</span>
        <Icon name="caret-right" size={16} className="shrink-0 opacity-70" />
      </button>
      <span id={describedBy} className="sr-only">
        {t(stopped ? 'protect.stripStoppedStatus' : 'protect.stripStatus')}
      </span>
      <ProtectDialog open={open} onClose={() => setOpen(false)} reading={reading} />
    </div>
  )
}
