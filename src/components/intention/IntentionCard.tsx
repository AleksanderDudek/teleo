import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Icon } from '@/components/icons/Icon'
import type { IntentionRow } from '@/db/types'
import { intentionText, intentionTitle } from '@/domain/intention/rules'
import { cn } from '@/lib/cn'

/** An intention as the gallery shows it: its cover (or a quiet panel of its words), its name, whether it was answered. */
export function IntentionCard({ intention, row, end }: { intention: IntentionRow; /** A flat row (a picker) instead of a tile. */ row?: boolean; end?: ReactNode }) {
  const { t } = useTranslation()
  const title = intentionTitle(intention) || t('dreams.untitled')
  const text = intentionText(intention)
  const answered = intention.answeredAt !== undefined
  if (row) {
    return (
      <span className="flex min-h-14 items-center gap-3 text-left">
        <Cover intention={intention} className="size-14 shrink-0 rounded-xl" />
        <span className="min-w-0 flex-1">
          <span className="line-clamp-1 font-serif text-lg leading-snug font-semibold">{title}</span>
          {text && <span className="line-clamp-1 text-sm text-ink-soft">{text}</span>}
        </span>
        {end}
      </span>
    )
  }
  return (
    <span className="flex h-full flex-col text-left">
      <span className="relative block">
        <Cover intention={intention} className="aspect-[4/3] w-full rounded-t-[inherit]" words />
        {answered && (
          <span className="absolute top-2 left-2 inline-flex items-center gap-1 rounded-full bg-surface/95 px-2.5 py-1 text-xs font-semibold text-ok shadow-sm">
            <Icon name="seal-check" size={14} tone="plain" />
            {t('dreams.answered')}
          </span>
        )}
        {intention.photoCount > 1 && (
          <span className="tabular absolute right-2 bottom-2 inline-flex items-center gap-1 rounded-full bg-black/55 px-2 py-0.5 text-xs font-semibold text-white">
            <Icon name="image" size={13} tone="plain" />
            {intention.photoCount}
          </span>
        )}
      </span>
      <span className="block p-3">
        <span className="line-clamp-2 font-serif text-base leading-snug font-semibold">{title}</span>
        {intention.cover && text && <span className="mt-0.5 line-clamp-2 text-sm text-ink-soft">{text}</span>}
      </span>
    </span>
  )
}

function Cover({ intention, className, words }: { intention: IntentionRow; className?: string; words?: boolean }) {
  if (intention.cover) return <img src={intention.cover} alt="" loading="lazy" decoding="async" className={cn('block bg-sunk object-cover', className)} />
  const text = words ? intentionText(intention) : ''
  return (
    <span aria-hidden className={cn('flex items-center justify-center overflow-hidden bg-gold-soft text-gold-ink', className)}>
      {text ? <span className="line-clamp-5 px-3 font-serif text-sm leading-snug whitespace-pre-wrap text-ink-soft">{text}</span> : <Icon name="sparkle" size={words ? 34 : 24} />}
    </span>
  )
}
