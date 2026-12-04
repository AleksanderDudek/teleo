import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { Icon } from '@/components/icons/Icon'
import { IconHalo } from '@/components/ui/IconHalo'
import { ProgressBar } from '@/components/ui/Progress'
import { mainNeed } from '@/domain/text/needs'
import { continuePart, partTopic, type SetSummary } from '@/domain/text/sets'
import type { LibraryEntry } from '@/hooks/useLibrary'
import { cn } from '@/lib/cn'

interface SetCardProps {
  set: SetSummary
  /** Every part of the set in this language, in part order. */
  parts: readonly LibraryEntry[]
  /** The parts that answer the search or the filters; with `narrowed`, only these are listed (open when not all). */
  matching: readonly LibraryEntry[]
  narrowed: boolean
  /** Where a part's back arrow returns (the filtered library). */
  backTo?: string
}

/**
 * A prayer split into parts, as one card of the library (DECISIONS #144): its name, how many parts and how many said,
 * the part to say next, and its parts in order — the ones that answer a search or filter, open, when they are not all.
 */
export function SetCard({ set, parts, matching, narrowed, backTo }: SetCardProps) {
  const { t } = useTranslation()
  const said = parts.filter(({ stats }) => (stats?.repetitions ?? 0) > 0).length
  const next = continuePart(parts, ({ stats }) => ((stats?.repetitions ?? 0) > 0 ? (stats?.lastPracticedAt ?? 0) : undefined))
  const first = parts[0]?.text
  const need = first && mainNeed(first)
  const listed = narrowed ? matching : parts
  // Open when a search or filter picked some of its parts; every part of a long set would push the other results away.
  const open = narrowed && matching.length < parts.length
  const state = backTo ? { backTo } : undefined
  const meta = [first && t(`textTypes.${first.type}`), need && t(`needs.items.${need}`), t('sets.parts', { count: set.parts })].filter(
    (item): item is string => typeof item === 'string',
  )

  return (
    <div className="card p-4" data-set={set.key}>
      <div className="flex items-start gap-4">
        <IconHalo tone="gold" size={44} className="mt-0.5">
          <Icon name="stack" size={22} />
        </IconHalo>
        <span className="min-w-0 flex-1">
          <span className="block font-serif text-xl leading-tight font-semibold text-ink">{set.title}</span>
          <span className="mt-0.5 block text-[0.8rem] font-medium text-ink-soft">{meta.join(' · ')}</span>
          {said > 0 && (
            <span className="mt-2 flex items-center gap-3">
              <ProgressBar value={said} max={parts.length} label={t('sets.said', { done: said, total: parts.length })} tone="gold" className="flex-1" />
              <span className="tabular shrink-0 text-xs font-semibold text-gold-ink">{t('sets.said', { done: said, total: parts.length })}</span>
            </span>
          )}
        </span>
      </div>

      {next?.text.set && (
        <Link
          to={`/library/${encodeURIComponent(next.text.id)}`}
          state={state}
          className="mt-3 flex min-h-11 items-center gap-2 rounded-2xl bg-gold-soft px-4 py-2 text-sm font-semibold text-gold-ink"
        >
          <Icon name="play" size={16} />
          <span className="min-w-0 flex-1 truncate">{t('sets.next', { part: next.text.set.part, title: partTopic(next.text.title, set) })}</span>
          <Icon name="caret-right" size={16} />
        </Link>
      )}

      <details open={open} className="group mt-2">
        <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 text-sm font-semibold text-primary [&::-webkit-details-marker]:hidden">
          {narrowed && matching.length < parts.length ? t('sets.matchingParts', { count: matching.length }) : t('sets.allParts')}
          <Icon name="caret-down" size={16} className="transition-transform group-open:rotate-180" />
        </summary>
        <ol className="mt-1 divide-y divide-line rounded-2xl border border-line">
          {listed.map(({ text, stats }) => (
            <li key={text.id}>
              <Link
                to={`/library/${encodeURIComponent(text.id)}`}
                state={state}
                className={cn('flex min-h-11 items-center gap-3 px-3 py-2 hover:bg-sunk', text.archived && 'opacity-60')}
              >
                <span className="tabular w-6 shrink-0 text-right text-sm font-bold text-gold-ink">{text.set?.part}</span>
                <span className="min-w-0 flex-1 font-serif text-lg leading-snug text-ink">{partTopic(text.title, set)}</span>
                {(stats?.repetitions ?? 0) > 0 && <Icon name="check-circle" size={18} label={t('sets.saidMark')} className="shrink-0 text-ok" />}
              </Link>
            </li>
          ))}
        </ol>
      </details>
    </div>
  )
}
