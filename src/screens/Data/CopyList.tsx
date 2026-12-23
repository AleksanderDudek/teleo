import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/Button'
import { formatBytes } from './format'

interface CopyListProps<T> {
  copies: readonly T[]
  label: string
  /** Said when there are none. */
  empty: string
  disabled?: boolean
  onRestore: (copy: T) => void
}

/** Copies kept somewhere — this browser, a folder, the user's Drive — newest first, each with its way back. */
export function CopyList<T extends { id: string; createdAt: number; size: number }>({ copies, label, empty, disabled = false, onRestore }: CopyListProps<T>) {
  const { t, i18n } = useTranslation()
  const date = new Intl.DateTimeFormat(i18n.language, { dateStyle: 'medium', timeStyle: 'short' })
  if (copies.length === 0) return <p className="text-sm text-ink-soft">{empty}</p>
  return (
    <ul aria-label={label} className="divide-y divide-line rounded-2xl bg-sunk px-4">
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
