import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/Button'
import type { CloudCopy } from '@/domain/cloud/retention'
import { formatBytes } from './format'

/** The copies on the user's Drive, newest first, each with its way back. */
export function CloudCopies({ copies, disabled, onRestore }: { copies: readonly CloudCopy[]; disabled: boolean; onRestore: (copy: CloudCopy) => void }) {
  const { t, i18n } = useTranslation()
  const date = new Intl.DateTimeFormat(i18n.language, { dateStyle: 'medium', timeStyle: 'short' })
  if (copies.length === 0) return <p className="text-sm text-ink-soft">{t('data.cloud.noCopies')}</p>
  return (
    <ul aria-label={t('data.cloud.copies')} className="divide-y divide-line rounded-2xl bg-sunk px-4">
      {copies.map((copy) => (
        <li key={copy.id} className="flex items-center gap-3 py-3">
          <span className="min-w-0 flex-1">
            <span className="block font-semibold">{date.format(copy.createdAt)}</span>
            <span className="block text-sm text-ink-soft">{formatBytes(copy.size, i18n.language)}</span>
          </span>
          <Button size="sm" variant="secondary" disabled={disabled} aria-label={t('data.cloud.restoreOf', { date: date.format(copy.createdAt) })} onClick={() => onRestore(copy)}>
            {t('data.cloud.restore')}
          </Button>
        </li>
      ))}
    </ul>
  )
}
